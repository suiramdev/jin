/**
 * End to end, against the running backend (`bun run services:up` and the server):
 * two devices of one learner, built on the same Connector and schema as the app,
 * with PowerSync's Node SDK standing in for the iOS and web SQLite.
 *
 * Run with `bun run test:e2e` from packages/store. Needs Node 24 (node:sqlite).
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

import type { ApiClient } from "@jin/api/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { PowerSyncDatabase } from "@powersync/node";

import { Connector } from "../src/connector";
import { addNote, notesQuery, toDrizzle } from "../src/notes";
import { AppSchema } from "../src/schema";

const SERVER_URL = process.env.E2E_SERVER_URL ?? "http://localhost:3000";
const POWERSYNC_URL = process.env.E2E_POWERSYNC_URL ?? "http://localhost:8090";
const ORIGIN = process.env.E2E_ORIGIN ?? "http://localhost:8081";
const dataDir = mkdtempSync(path.join(tmpdir(), "jin-e2e-"));
const opened: PowerSyncDatabase[] = [];

interface Account {
  id: string;
  cookie: string;
}

const signUp = async (): Promise<Account> => {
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
  const body = (await response.json()) as { user: { id: string } };
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");

  return { id: body.user.id, cookie };
};

const apiFor = (account: Account): ApiClient =>
  createORPCClient(
    new RPCLink({
      url: `${SERVER_URL}/rpc`,
      headers: { cookie: account.cookie, origin: ORIGIN },
    })
  );

const tokenFor = (account: Account) => async () => {
  const response = await fetch(`${SERVER_URL}/api/auth/token`, {
    headers: { cookie: account.cookie, origin: ORIGIN },
  });

  return ((await response.json()) as { token?: string }).token ?? null;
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
    api: apiFor(account),
    powersyncUrl: POWERSYNC_URL,
    fetchToken: tokenFor(account),
  });

  const goOnline = async () => {
    await powersync.connect(connector);
    await powersync.waitForFirstSync();
  };

  await goOnline();
  const drizzle = toDrizzle(powersync);

  return {
    drizzle,
    goOnline,
    goOffline: () => powersync.disconnect(),
    notes: () => notesQuery(drizzle),
    pendingUploads: async () => {
      const row = await powersync.get<{ count: number }>(
        "SELECT count(*) AS count FROM ps_crud"
      );

      return Number(row.count);
    },
  };
};

const eventually = async <T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs = 15_000
) => {
  const deadline = Date.now() + timeoutMs;
  let value = await read();

  while (!done(value)) {
    if (Date.now() > deadline) {
      assert.fail(`Timed out waiting; last value: ${JSON.stringify(value)}`);
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });

    value = await read();
  }

  return value;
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
    const id = await addNote(phone.drizzle, learner.id, "written offline");
    assert.equal(await phone.pendingUploads(), 1);
    const written = await phone.notes();
    assert.deepEqual(
      written.map((note) => note.body),
      ["written offline"],
      "the write is readable locally at once"
    );

    await new Promise((resolve) => {
      setTimeout(resolve, 1000);
    });

    assert.deepEqual(
      await laptop.notes(),
      [],
      "nothing leaves the phone while it is offline"
    );

    await phone.goOnline();
    await eventually(phone.pendingUploads, (count) => count === 0);
    const seen = await eventually(laptop.notes, (notes) => notes.length === 1);
    assert.equal(seen[0]?.id, id);
    assert.equal(seen[0]?.body, "written offline");
    assert.equal(seen[0]?.user_id, learner.id);
  });

  test("another learner never receives the note and cannot overwrite it", async () => {
    const owner = await signUp();
    const ownerDevice = await device(owner, "owner");
    const id = await addNote(ownerDevice.drizzle, owner.id, "mine");
    await eventually(ownerDevice.pendingUploads, (count) => count === 0);

    const stranger = await signUp();
    const strangerDevice = await device(stranger, "stranger");
    assert.deepEqual(await strangerDevice.notes(), []);

    const result = await apiFor(stranger).sync.upload({
      ops: [
        {
          op: "PUT",
          table: "notes",
          id,
          data: { body: "overwritten", created_at: new Date().toISOString() },
        },
      ],
    });

    assert.deepEqual(result.rejected, []);

    const second = await device(owner, "owner-second");
    const notes = await eventually(second.notes, (rows) => rows.length === 1);
    assert.equal(notes[0]?.body, "mine");
  });

  test("an invalid write is rejected, not retried forever", async () => {
    const learner = await signUp();
    const result = await apiFor(learner).sync.upload({
      ops: [
        {
          op: "PUT",
          table: "notes",
          id: crypto.randomUUID(),
          data: { body: 42 },
        },
      ],
    });

    assert.equal(result.applied, 0);
    assert.equal(result.rejected.length, 1);
  });

  test("uploads need a session", async () => {
    const anonymous = createORPCClient(
      new RPCLink({ url: `${SERVER_URL}/rpc` })
    ) as ApiClient;

    await assert.rejects(
      anonymous.sync.upload({ ops: [] }),
      /UNAUTHORIZED|Unauthorized/u
    );
  });
});
