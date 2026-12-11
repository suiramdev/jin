import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

import type { ApiClient } from "@jin/api/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { PowerSyncDatabase } from "@powersync/node";
import { Temporal } from "temporal-polyfill";
import { z } from "zod";

import { Connector } from "../src/connector";
import { NOTES_QUERY, addNote } from "../src/notes";
import { AppSchema } from "../src/schema";
import type { Note } from "../src/schema";

const SERVER_URL = process.env.E2E_SERVER_URL ?? "http://localhost:3000";
const POWERSYNC_URL = process.env.E2E_POWERSYNC_URL ?? "http://localhost:8090";
const ORIGIN = process.env.E2E_ORIGIN ?? "http://localhost:8081";
const dataDir = mkdtempSync(path.join(tmpdir(), "jin-e2e-"));
const opened: PowerSyncDatabase[] = [];

const signUpResponse = z.object({ user: z.object({ id: z.string() }) });
const tokenResponse = z.object({ token: z.string().optional() });

interface Account {
  id: string;
  cookie: string;
}

const signUp = async () => {
  const email = `e2e-${crypto.randomUUID()}@example.com`;

  const response = await fetch(`${SERVER_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({
      email,
      password: "correct horse battery",
      name: "e2e",
    }),
  });

  assert.equal(response.status, 200, await response.clone().text());

  const { user } = signUpResponse.parse(await response.json());

  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");

  return { id: user.id, cookie } satisfies Account;
};

const apiFor = (account: Account) => {
  const client: ApiClient = createORPCClient(
    new RPCLink({
      url: `${SERVER_URL}/rpc`,
      headers: { cookie: account.cookie, origin: ORIGIN },
    })
  );

  return client;
};

const tokenFor = (account: Account) => async () => {
  const response = await fetch(`${SERVER_URL}/api/auth/token`, {
    headers: { cookie: account.cookie, origin: ORIGIN },
  });

  return tokenResponse.parse(await response.json()).token ?? null;
};

const pendingUploads = async (powersync: PowerSyncDatabase) => {
  const row = await powersync.get<{ count: number }>(
    "SELECT count(*) AS count FROM ps_crud"
  );

  return Number(row.count);
};

const uploaded = (powersync: PowerSyncDatabase) => {
  const done = Promise.withResolvers<undefined>();

  const check = async () => {
    if ((await pendingUploads(powersync)) === 0) {
      stopListening();

      done.resolve(undefined);
    }
  };

  const stopListening = powersync.registerListener({
    statusChanged: () => {
      check().catch(done.reject);
    },
  });

  check().catch(done.reject);

  return done.promise;
};

const notesWhen = (
  powersync: PowerSyncDatabase,
  ready: (notes: Note[]) => boolean
) => {
  const seen = Promise.withResolvers<Note[]>();
  const watching = new AbortController();

  powersync.watch(
    NOTES_QUERY,
    [],
    {
      onResult: (results) => {
        const notes: Note[] = results.rows?._array ?? [];

        if (ready(notes)) {
          watching.abort();

          seen.resolve(notes);
        }
      },
      onError: seen.reject,
    },
    { signal: watching.signal }
  );

  return seen.promise;
};

const device = async (account: Account, name: string) => {
  const powersync = new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: `${name}.sqlite`,
      dbLocation: dataDir,
      implementation: { type: "node:sqlite" },
    },
  });

  opened.push(powersync);

  const connector = new Connector({
    upload: apiFor(account).sync.upload,
    powersyncUrl: POWERSYNC_URL,
    fetchToken: tokenFor(account),
  });

  const goOnline = async () => {
    await powersync.connect(connector);

    await powersync.waitForFirstSync();
  };

  await goOnline();

  return {
    powersync,
    goOnline,
    goOffline: () => powersync.disconnect(),
    notes: () => powersync.getAll<Note>(NOTES_QUERY),
  };
};

after(async () => {
  await Promise.all(opened.map((database) => database.close()));
});

describe("sync, end to end", () => {
  test("a note written offline on one device reaches the other after reconnecting", async () => {
    const learner = await signUp();

    const phone = await device(learner, "phone");

    const laptop = await device(learner, "laptop");

    await phone.goOffline();

    const id = await addNote(phone.powersync, learner.id, "written offline");

    assert.equal(
      await pendingUploads(phone.powersync),
      1,
      "the write is queued"
    );

    assert.equal(
      phone.powersync.currentStatus.connected,
      false,
      "and cannot leave the phone"
    );

    const local = await phone.notes();

    assert.deepEqual(
      local.map((note) => note.body),
      ["written offline"],
      "the write is readable locally at once"
    );

    assert.deepEqual(await laptop.notes(), [], "the laptop has nothing yet");

    await phone.goOnline();

    await uploaded(phone.powersync);

    const [seen] = await notesWhen(
      laptop.powersync,
      (notes) => notes.length === 1
    );

    assert.equal(seen?.id, id);

    assert.equal(seen?.body, "written offline");

    assert.equal(seen?.user_id, learner.id);
  });

  test("another learner never receives the note and cannot overwrite it", async () => {
    const owner = await signUp();

    const ownerDevice = await device(owner, "owner");

    const id = await addNote(ownerDevice.powersync, owner.id, "mine");

    await uploaded(ownerDevice.powersync);

    const stranger = await signUp();

    const strangerDevice = await device(stranger, "stranger");

    assert.deepEqual(await strangerDevice.notes(), []);

    const overwrite = await apiFor(stranger).sync.upload({
      ops: [
        {
          op: "PUT",
          table: "notes",
          id,
          data: {
            body: "overwritten",
            created_at: Temporal.Now.instant().toString(),
          },
        },
      ],
    });

    assert.deepEqual(overwrite, { applied: 0, rejected: [] });

    const second = await device(owner, "owner-second");

    const [note] = await notesWhen(
      second.powersync,
      (notes) => notes.length === 1
    );

    assert.equal(note?.body, "mine");
  });

  test("an invalid write is rejected, not retried forever", async () => {
    const learner = await signUp();

    const invalid = await apiFor(learner).sync.upload({
      ops: [
        {
          op: "PUT",
          table: "notes",
          id: crypto.randomUUID(),
          data: { body: 42 },
        },
      ],
    });

    assert.equal(invalid.applied, 0);

    assert.equal(invalid.rejected.length, 1);
  });

  test("uploads need a session", async () => {
    const anonymous: ApiClient = createORPCClient(
      new RPCLink({ url: `${SERVER_URL}/rpc` })
    );

    await assert.rejects(
      anonymous.sync.upload({ ops: [] }),
      /UNAUTHORIZED|Unauthorized/u
    );
  });
});
