import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";

import { buildReferenceDb } from "./build";
import { CEDICT_SAMPLE } from "./sample";

const source = { text: CEDICT_SAMPLE, sha256: "sample", url: "sample" };

const sha256 = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

describe("buildReferenceDb", () => {
  test("the same source gives the same bytes", async () => {
    const first = await buildReferenceDb(source);

    const second = await buildReferenceDb(source);

    first.db.close();

    second.db.close();

    expect(sha256(first.bytes)).toBe(sha256(second.bytes));
  });

  test("records the source and its licence", async () => {
    const { db } = await buildReferenceDb(source);

    const meta = Object.fromEntries(
      db
        .selectArrays("SELECT key, value FROM meta")
        .map(([key, value]) => [String(key), String(value)])
    );

    db.close();

    expect(meta).toMatchObject({
      source: "CC-CEDICT",
      source_date: "2026-11-09T04:23:50Z",
      license: expect.stringContaining("CC BY-SA 4.0"),
    });
  });

  test("keeps every reading as its own entry, and both readings of 垃圾 searchable", async () => {
    const { db, entries } = await buildReferenceDb(source);

    const readings = db.selectArrays(
      "SELECT e.reading, r.key FROM reading r JOIN entry e ON e.id = r.entry_id WHERE e.traditional IN ('長', '垃圾') ORDER BY e.id, r.key"
    );

    const rows = Number(db.selectValue("SELECT count(*) FROM entry"));

    db.close();

    expect(entries).toBe(rows);

    expect(readings).toEqual([
      ["le4 se4", "laji"],
      ["le4 se4", "lese"],
      ["chang2", "chang"],
      ["zhang3", "zhang"],
    ]);
  });
});
