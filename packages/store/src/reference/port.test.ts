import { describe, expect, test } from "bun:test";

import { MissingFts5Error, assertFts5 } from "./port";
import type { ReferenceDb } from "./port";

const withOptions = (options: string[]) =>
  ({
    query: (sql) => {
      expect(sql).toBe("PRAGMA compile_options");

      return Promise.resolve(
        options.map((option) => ({ compile_options: option }))
      );
    },
  }) satisfies ReferenceDb;

describe("assertFts5", () => {
  test("passes when SQLite was compiled with ENABLE_FTS5", async () => {
    await expect(
      assertFts5(withOptions(["THREADSAFE=2", "ENABLE_FTS5"]))
    ).resolves.toContain("ENABLE_FTS5");
  });

  test("fails loudly when it was not", async () => {
    await expect(
      assertFts5(withOptions(["THREADSAFE=2"]))
    ).rejects.toBeInstanceOf(MissingFts5Error);
  });
});
