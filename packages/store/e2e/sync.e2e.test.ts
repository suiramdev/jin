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
import { REVIEWS_QUERY, logReview, readPractice } from "../src/reviews";
import { AppSchema, createSchema } from "../src/schema";
import type { Note, Word } from "../src/schema";
import { WORDS_QUERY, addWord, editWord } from "../src/words";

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

const rowsWhen = <Row>(
  powersync: PowerSyncDatabase,
  query: string,
  ready: (rows: Row[]) => boolean
) => {
  const seen = Promise.withResolvers<Row[]>();
  const watching = new AbortController();

  powersync.watch(
    query,
    [],
    {
      onResult: (results) => {
        const rows: Row[] = results.rows?._array ?? [];

        if (ready(rows)) {
          watching.abort();

          seen.resolve(rows);
        }
      },
      onError: seen.reject,
    },
    { signal: watching.signal }
  );

  return seen.promise;
};

const notesWhen = (
  powersync: PowerSyncDatabase,
  ready: (notes: Note[]) => boolean
) => rowsWhen(powersync, NOTES_QUERY, ready);

const wordsWhen = (
  powersync: PowerSyncDatabase,
  ready: (words: Word[]) => boolean
) => rowsWhen(powersync, WORDS_QUERY, ready);

const bothEdits = (words: Word[]) =>
  words.length === 1 &&
  words[0]?.reading === "zhǎng" &&
  words[0]?.meaning === "to grow";

const threeReviews = (reviews: unknown[]) => reviews.length === 3;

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

  test("edits of different fields, made offline on two devices, both survive", async () => {
    const learner = await signUp();

    const phone = await device(learner, "phone-edits");

    const laptop = await device(learner, "laptop-edits");

    const id = await addWord(phone.powersync, learner.id, {
      characters: "長",
      reading: "cháng",
      meaning: "long",
      origin: "manual",
    });

    await uploaded(phone.powersync);

    await wordsWhen(laptop.powersync, (words) => words.length === 1);

    await Promise.all([phone.goOffline(), laptop.goOffline()]);

    assert.equal(
      await editWord(phone.powersync, id, { reading: "zhǎng" }),
      true
    );

    assert.equal(
      await editWord(laptop.powersync, id, { meaning: "to grow" }),
      true
    );

    await Promise.all([phone.goOnline(), laptop.goOnline()]);

    await Promise.all([uploaded(phone.powersync), uploaded(laptop.powersync)]);

    const [onPhone] = await wordsWhen(phone.powersync, bothEdits);

    const [onLaptop] = await wordsWhen(laptop.powersync, bothEdits);

    assert.equal(onPhone?.id, id);

    assert.equal(onLaptop?.natural_key, "長 zhang3");
  });

  test("the same word added offline on two devices merges into one", async () => {
    const learner = await signUp();

    const phone = await device(learner, "phone-duplicate");

    const laptop = await device(learner, "laptop-duplicate");

    await Promise.all([phone.goOffline(), laptop.goOffline()]);

    const fromPhone = await addWord(phone.powersync, learner.id, {
      characters: "長",
      reading: "cháng",
      meaning: "long",
      origin: "manual",
    });

    const fromLaptop = await addWord(laptop.powersync, learner.id, {
      characters: "長",
      reading: "chang2",
      meaning: "length",
      origin: "manual",
    });

    const [survivor, merged] = [fromPhone, fromLaptop].toSorted();

    await Promise.all([phone.goOnline(), laptop.goOnline()]);

    await Promise.all([uploaded(phone.powersync), uploaded(laptop.powersync)]);

    const one = (words: Word[]) =>
      words.length === 1 && words[0]?.id === survivor;

    await Promise.all([
      wordsWhen(phone.powersync, one),
      wordsWhen(laptop.powersync, one),
    ]);

    const [alias] = await rowsWhen<{ id: string; survivor_id: string }>(
      phone.powersync,
      "SELECT id, survivor_id FROM aliases",
      (aliases) => aliases.length === 1
    );

    assert.deepEqual(alias, { id: merged, survivor_id: survivor });
  });

  test("reviews logged offline on two devices merge, and both derive the same card", async () => {
    const learner = await signUp();

    const phone = await device(learner, "phone-reviews");

    const laptop = await device(learner, "laptop-reviews");

    const wordId = await addWord(phone.powersync, learner.id, {
      characters: "茶",
      reading: "chá",
      meaning: "tea",
      origin: "manual",
    });

    await uploaded(phone.powersync);

    await wordsWhen(laptop.powersync, (words) => words.length === 1);

    await Promise.all([phone.goOffline(), laptop.goOffline()]);

    const now = Temporal.Now.instant();

    await logReview(phone.powersync, learner.id, {
      wordId,
      exercise: "recognition",
      rating: "good",
      reviewedAt: now.subtract({ hours: 1 }),
    });

    await logReview(laptop.powersync, learner.id, {
      wordId,
      exercise: "translation",
      rating: "again",
      reviewedAt: now.subtract({ hours: 2 }),
    });

    await logReview(laptop.powersync, learner.id, {
      wordId,
      exercise: "tones",
      rating: "hard",
      reviewedAt: now.subtract({ hours: 3 }),
    });

    await Promise.all([phone.goOnline(), laptop.goOnline()]);

    await Promise.all([uploaded(phone.powersync), uploaded(laptop.powersync)]);

    await Promise.all([
      rowsWhen(phone.powersync, REVIEWS_QUERY, threeReviews),
      rowsWhen(laptop.powersync, REVIEWS_QUERY, threeReviews),
    ]);

    const at = { now, timeZone: "Asia/Taipei" };

    const [onPhone, onLaptop] = await Promise.all([
      readPractice(phone.powersync, at),
      readPractice(laptop.powersync, at),
    ]);

    assert.equal(JSON.stringify(onPhone), JSON.stringify(onLaptop));

    const [meaning, sound, writing] = onPhone.words[0]?.items ?? [];

    assert.equal(meaning?.card?.reps, 2);

    assert.equal(meaning?.card?.lapses, 0);

    assert.equal(sound?.card?.reps, 1);

    assert.equal(writing?.state, "new");

    assert.equal(onPhone.words[0]?.state, "learning");
  });

  test("reviews of a word added on two devices count for the merged word", async () => {
    const learner = await signUp();

    const phone = await device(learner, "phone-merged-reviews");

    const laptop = await device(learner, "laptop-merged-reviews");

    await Promise.all([phone.goOffline(), laptop.goOffline()]);

    const reviewOn = async (powersync: PowerSyncDatabase, hoursAgo: number) => {
      const id = await addWord(powersync, learner.id, {
        characters: "長",
        reading: "cháng",
        meaning: "long",
        origin: "manual",
      });

      await logReview(powersync, learner.id, {
        wordId: id,
        exercise: "recognition",
        rating: "good",
        reviewedAt: Temporal.Now.instant().subtract({ hours: hoursAgo }),
      });

      return id;
    };

    const ids = [
      await reviewOn(phone.powersync, 2),
      await reviewOn(laptop.powersync, 1),
    ];

    const [survivor] = ids.toSorted();

    await Promise.all([phone.goOnline(), laptop.goOnline()]);

    await Promise.all([uploaded(phone.powersync), uploaded(laptop.powersync)]);

    const merged = (reviews: { word_id: string }[]) =>
      reviews.length === 2 &&
      reviews.every((review) => review.word_id === survivor);

    await Promise.all([
      rowsWhen(phone.powersync, REVIEWS_QUERY, merged),
      rowsWhen(laptop.powersync, REVIEWS_QUERY, merged),
      wordsWhen(phone.powersync, (words) => words.length === 1),
    ]);

    const practice = await readPractice(phone.powersync, {
      now: Temporal.Now.instant(),
      timeZone: "UTC",
    });

    assert.equal(practice.words[0]?.wordId, survivor);

    assert.equal(practice.words[0]?.items[0]?.card?.reps, 2);
  });

  test("the local-only variant keeps words on the device and queues nothing", async () => {
    const local = new PowerSyncDatabase({
      schema: createSchema({ localOnly: true }),
      database: {
        dbFilename: "all-in-one.sqlite",
        dbLocation: dataDir,
        implementation: { type: "node:sqlite" },
      },
    });

    opened.push(local);

    const id = await addWord(local, "local", {
      characters: "茶",
      reading: "chá",
      meaning: "tea",
      origin: "manual",
    });

    await editWord(local, id, { meaning: "tea (the drink)" });

    const [word] = await local.getAll<Word>(WORDS_QUERY);

    assert.equal(word?.meaning, "tea (the drink)");

    assert.equal(word?.natural_key, "茶 cha2");

    assert.equal(await pendingUploads(local), 0);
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
