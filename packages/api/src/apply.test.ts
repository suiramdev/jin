import { describe, expect, test } from "bun:test";

import { clientWritable } from "@jin/sync";
import type { WritableTableName } from "@jin/sync";
import { nextHlc } from "@jin/sync/hlc";
import type { Versions } from "@jin/sync/merge";
import type { Fields } from "@jin/sync/types";
import { Temporal } from "temporal-polyfill";
import { z } from "zod";

import { applyWrite } from "./apply";
import type { Rows, Write } from "./apply";
import { applyOps } from "./upload";

interface Stored {
  userId: string;
  deleted: boolean;
  columns: Fields;
  versions: Versions;
}

const memoryRows = () => {
  const tables = new Map<WritableTableName, Map<string, Stored>>();
  const aliases = new Map<string, { userId: string; survivor: string }>();

  const tableOf = (table: WritableTableName) => {
    const rows = tables.get(table) ?? new Map<string, Stored>();

    tables.set(table, rows);

    return rows;
  };

  const view = (table: WritableTableName, id: string, stored: Stored) => ({
    id,
    userId: stored.userId,
    deleted: stored.deleted,
    fields: Object.fromEntries(
      clientWritable[table].map((name) => [name, stored.columns[name] ?? null])
    ),
    versions: stored.versions,
  });

  const rows = {
    load: (table, id) => {
      const stored = tableOf(table).get(id);

      return Promise.resolve(stored && view(table, id, stored));
    },
    loadTwin: (table, userId, id, match) => {
      const [twin] = [...tableOf(table)]
        .filter(
          ([otherId, stored]) =>
            otherId !== id &&
            stored.userId === userId &&
            !stored.deleted &&
            Object.entries(match).every(
              ([column, value]) => stored.columns[column] === value
            )
        )
        .toSorted(([a], [b]) => a.localeCompare(b));

      return Promise.resolve(twin && view(table, twin[0], twin[1]));
    },
    survivorOf: (userId, id) => {
      const alias = aliases.get(id);

      return Promise.resolve(
        alias?.userId === userId ? alias.survivor : undefined
      );
    },
    insert: (table, { id, userId, columns, versions }) => {
      tableOf(table).set(id, { userId, deleted: false, columns, versions });

      return Promise.resolve();
    },
    update: (table, id, columns, versions) => {
      const stored = tableOf(table).get(id);

      if (stored) {
        stored.columns = { ...stored.columns, ...columns };
        stored.versions = versions;
      }

      return Promise.resolve();
    },
    tombstone: (table, id) => {
      const stored = tableOf(table).get(id);

      if (stored) {
        stored.deleted = true;
      }

      return Promise.resolve();
    },
    append: (table, { id, userId, columns }) => {
      const appended = !tableOf(table).has(id);

      if (appended) {
        tableOf(table).set(id, {
          userId,
          deleted: false,
          columns,
          versions: {},
        });
      }

      return Promise.resolve(appended);
    },
    alias: (userId, from, survivor) => {
      aliases.set(from, { userId, survivor });

      for (const alias of aliases.values()) {
        if (alias.survivor === from) {
          alias.survivor = survivor;
        }
      }

      return Promise.resolve();
    },
  } satisfies Rows;

  const live = (table: WritableTableName) =>
    [...tableOf(table)].flatMap(([id, stored]) =>
      stored.deleted ? [] : [{ id, ...stored.columns }]
    );

  return { rows, live, aliases };
};

const learner = "learner";
const first = "01a26554-0000-7000-8000-000000000001";
const second = "01a26554-0000-7000-8000-000000000002";
const third = "01a26554-0000-7000-8000-000000000003";

let clock = 0;

const hlcOn = (node: string) => {
  clock += 1;

  return nextHlc({ now: 1_765_000_000_000 + clock, node, after: undefined });
};

const word = (characters: string, reading: string, meaning: string) => ({
  characters,
  reading,
  meaning,
  origin: "manual",
  import_id: null,
  created_at: "2026-12-12T10:00:00.000Z",
  updated_at: "2026-12-12T10:00:00.000Z",
});

const put = (fields: Fields) => ({ write: "put", fields }) satisfies Write;

const patch = (fields: Fields) => ({ write: "patch", fields }) satisfies Write;

const remove: Write = { write: "delete" };

const writeWord = (
  rows: Rows,
  id: string,
  write: Write,
  {
    hlc = hlcOn("phone"),
    userId = learner,
    now = 0,
    serverStamped = false,
  } = {}
) =>
  applyWrite(rows, {
    userId,
    table: "words",
    id,
    hlc: serverStamped ? undefined : hlc,
    now,
    write,
  });

describe("applyWrite", () => {
  test("edits of different fields on two devices both survive", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("長", "cháng", "long")));

    const phoneEdit = hlcOn("phone");
    const laptopEdit = hlcOn("laptop");

    await writeWord(store.rows, first, patch({ meaning: "to grow" }), {
      hlc: laptopEdit,
    });

    await writeWord(store.rows, first, patch({ reading: "zhǎng" }), {
      hlc: phoneEdit,
    });

    expect(store.live("words")).toMatchObject([
      { id: first, reading: "zhǎng", meaning: "to grow" },
    ]);
  });

  test("the later edit of one field wins, whichever arrives first", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("長", "cháng", "long")));

    const earlier = hlcOn("phone");
    const later = hlcOn("laptop");

    expect(
      await writeWord(store.rows, first, patch({ meaning: "length" }), {
        hlc: later,
      })
    ).toBe(true);

    expect(
      await writeWord(store.rows, first, patch({ meaning: "long (adj.)" }), {
        hlc: earlier,
      })
    ).toBe(false);

    expect(store.live("words")).toMatchObject([{ meaning: "length" }]);
  });

  test("replaying a write changes nothing", async () => {
    const store = memoryRows();
    const hlc = hlcOn("phone");
    const write = put(word("茶", "chá", "tea"));

    expect(await writeWord(store.rows, first, write, { hlc })).toBe(true);

    expect(await writeWord(store.rows, first, write, { hlc })).toBe(false);
  });

  test("the same word added on two devices becomes one, the lower id surviving", async () => {
    const store = memoryRows();

    await writeWord(store.rows, second, put(word("長", "cháng", "long")));

    await writeWord(store.rows, first, put(word("長", "chang2", "length")));

    expect(store.live("words")).toEqual([
      expect.objectContaining({
        id: first,
        meaning: "length",
        natural_key: "長 chang2",
      }),
    ]);

    expect(store.aliases.get(second)?.survivor).toBe(first);
  });

  test("a merge keeps, field by field, the later of the two rows' values", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("長", "cháng", "long")));

    await writeWord(store.rows, second, put(word("長", "cháng", "length")));

    expect(store.live("words")).toMatchObject([
      { id: first, meaning: "length" },
    ]);
  });

  test("the same characters with another reading stay two words", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("長", "cháng", "long")));

    await writeWord(store.rows, second, put(word("長", "zhǎng", "to grow")));

    expect(store.live("words")).toHaveLength(2);
  });

  test("a later write to a merged id reaches the survivor", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("長", "cháng", "long")));

    await writeWord(store.rows, second, put(word("長", "cháng", "long")));

    await writeWord(store.rows, second, patch({ meaning: "lengthy" }));

    expect(store.live("words")).toMatchObject([
      { id: first, meaning: "lengthy" },
    ]);
  });

  test("an edit that makes two words one merges them, and aliases follow the survivor", async () => {
    const store = memoryRows();

    await writeWord(store.rows, second, put(word("長", "cháng", "long")));

    await writeWord(store.rows, third, put(word("長", "cháng", "long")));

    await writeWord(store.rows, first, put(word("長", "zhǎng", "to grow")));

    await writeWord(store.rows, first, patch({ reading: "cháng" }));

    expect(store.live("words")).toMatchObject([{ id: first }]);
    expect(store.aliases.get(second)?.survivor).toBe(first);
    expect(store.aliases.get(third)?.survivor).toBe(first);
  });

  test("a delete wins over a later edit, and a put never revives the row", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("茶", "chá", "tea")));

    expect(await writeWord(store.rows, first, remove)).toBe(true);

    expect(await writeWord(store.rows, first, patch({ meaning: "x" }))).toBe(
      false
    );

    expect(
      await writeWord(store.rows, first, put(word("茶", "chá", "tea")))
    ).toBe(false);

    expect(store.live("words")).toEqual([]);
  });

  test("a deleted word does not absorb the same word added again", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("茶", "chá", "tea")));

    await writeWord(store.rows, first, remove);

    await writeWord(store.rows, second, put(word("茶", "chá", "tea")));

    expect(store.live("words")).toMatchObject([{ id: second }]);
  });

  test("another learner's row is never touched, nor merged into", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("茶", "chá", "tea")));

    expect(
      await writeWord(store.rows, first, patch({ meaning: "mine" }), {
        userId: "stranger",
      })
    ).toBe(false);

    await writeWord(store.rows, second, put(word("茶", "chá", "tea")), {
      userId: "stranger",
    });

    expect(store.live("words")).toHaveLength(2);
  });

  test("a write with no HLC lands after every version the row holds, whatever the server's clock", async () => {
    const store = memoryRows();

    await writeWord(store.rows, first, put(word("長", "cháng", "long")), {
      hlc: nextHlc({ now: 9_000_000_000_000, node: "phone", after: undefined }),
    });

    expect(
      await writeWord(store.rows, first, patch({ meaning: "length" }), {
        serverStamped: true,
        now: 1,
      })
    ).toBe(true);

    expect(store.live("words")).toMatchObject([{ meaning: "length" }]);
  });

  test("a patch for a row the server never saw writes nothing", async () => {
    const store = memoryRows();

    expect(await writeWord(store.rows, first, patch({ meaning: "x" }))).toBe(
      false
    );
  });

  test("a learner keeps one settings row, merged field by field", async () => {
    const store = memoryRows();

    await applyWrite(store.rows, {
      userId: learner,
      table: "settings",
      id: second,
      hlc: hlcOn("phone"),
      now: 0,
      write: put({ daily_goal: 30 }),
    });

    await applyWrite(store.rows, {
      userId: learner,
      table: "settings",
      id: first,
      hlc: hlcOn("laptop"),
      now: 0,
      write: put({ script: "simplified" }),
    });

    expect(store.live("settings")).toMatchObject([
      { id: first, daily_goal: 30, script: "simplified" },
    ]);
  });

  test("an HLC far ahead of the server's clock does not win later edits", async () => {
    const store = memoryRows();

    const future = nextHlc({
      now: 9_000_000_000_000,
      node: "x",
      after: undefined,
    });

    const soon = nextHlc({
      now: Date.now() + 1000,
      node: "laptop",
      after: undefined,
    });

    const outcome = await applyOps(store.rows, learner, [
      {
        op: "PUT",
        table: "words",
        id: first,
        hlc: future,
        data: word("茶", "chá", "tea"),
      },
      {
        op: "PATCH",
        table: "words",
        id: first,
        hlc: soon,
        data: { meaning: "the drink" },
      },
    ]);

    expect(outcome).toEqual({ applied: 2, rejected: [] });
    expect(store.live("words")).toMatchObject([{ meaning: "the drink" }]);
  });

  test("ids are compared in lower case, as Postgres returns them", async () => {
    const store = memoryRows();

    await applyOps(store.rows, learner, [
      { op: "PUT", table: "words", id: second, data: word("茶", "chá", "tea") },
      {
        op: "PUT",
        table: "words",
        id: first.toUpperCase(),
        data: word("茶", "chá", "tea"),
      },
    ]);

    expect(store.live("words")).toMatchObject([{ id: first }]);
  });

  test("a review is inserted once, and never changed, deleted or taken over", async () => {
    const store = memoryRows();

    const answer = {
      word_id: first,
      skill: "meaning",
      rating: "good",
      exercise: "recognition",
      reviewed_at: "2026-12-12T10:00:00.000Z",
    };

    const outcome = await applyOps(store.rows, learner, [
      { op: "PUT", table: "reviews", id: third, data: answer },
      { op: "PUT", table: "reviews", id: third, data: answer },
      {
        op: "PUT",
        table: "reviews",
        id: third,
        data: { ...answer, rating: "again" },
      },
      { op: "PATCH", table: "reviews", id: third, data: { rating: "easy" } },
      { op: "DELETE", table: "reviews", id: third },
    ]);

    expect(
      await applyOps(store.rows, "stranger", [
        { op: "PUT", table: "reviews", id: third, data: answer },
      ])
    ).toEqual({ applied: 0, rejected: [] });

    expect(outcome.applied).toBe(1);

    expect(outcome.rejected.map((rejection) => rejection.id)).toEqual([
      third,
      third,
    ]);

    expect(store.live("reviews")).toEqual([{ id: third, ...answer }]);
  });

  test("a review timed far ahead of the server's clock is logged at the server's time", async () => {
    const store = memoryRows();

    const before = Temporal.Instant.fromEpochMilliseconds(
      Temporal.Now.instant().epochMilliseconds
    );

    await applyOps(store.rows, learner, [
      {
        op: "PUT",
        table: "reviews",
        id: third,
        data: {
          word_id: first,
          skill: "sound",
          rating: "good",
          exercise: "tones",
          reviewed_at: "2099-01-01T00:00:00.000Z",
        },
      },
    ]);

    const [review] = z
      .array(z.object({ reviewed_at: z.string() }))
      .parse(store.live("reviews"));

    const loggedAt = Temporal.Instant.from(review?.reviewed_at ?? "");

    expect(Temporal.Instant.compare(loggedAt, before)).toBeGreaterThanOrEqual(
      0
    );

    expect(
      Temporal.Instant.compare(loggedAt, Temporal.Now.instant())
    ).toBeLessThanOrEqual(0);
  });
});
