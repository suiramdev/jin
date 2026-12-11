import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { MissingFts5Error, assertFts5 } from "./port";
import type { ReferenceDb } from "./port";

const root = path.resolve(import.meta.dir, "../../../..");
const appDir = path.join(root, "apps/app");

/** The same search as op-sqlite.podspec: from its own directory's parent, up to the first package.json. */
const packageJsonOpSqliteReads = (opSqliteDir: string) => {
  let current = path.dirname(opSqliteDir);

  while (true) {
    const candidate = path.join(current, "package.json");

    if (existsSync(candidate)) {
      return candidate;
    }

    const parent = path.dirname(current);

    if (parent === current) {
      throw new Error("package.json not found");
    }

    current = parent;
  }
};

describe("op-sqlite build config", () => {
  test("the podspec reads the root package.json, which enables fts5", () => {
    const require = createRequire(path.join(appDir, "package.json"));
    const opSqliteDir = realpathSync(
      path.dirname(require.resolve("@op-engineering/op-sqlite/package.json"))
    );

    expect(
      readFileSync(path.join(opSqliteDir, "op-sqlite.podspec"), "utf-8")
    ).toContain('fts5 = op_sqlite_config["fts5"] == true');

    const found = packageJsonOpSqliteReads(opSqliteDir);

    expect(found).toBe(path.join(root, "package.json"));

    const config = JSON.parse(readFileSync(found, "utf-8"))["op-sqlite"];

    expect(config).toEqual({ fts5: true });
  });
});

const withOptions =
  (options: string[]): ReferenceDb["query"] =>
  (sql) => {
    expect(sql).toBe("PRAGMA compile_options");

    return Promise.resolve(
      options.map((option) => ({ compile_options: option }))
    );
  };

describe("assertFts5", () => {
  test("passes when SQLite was compiled with ENABLE_FTS5", async () => {
    await expect(
      assertFts5({ query: withOptions(["THREADSAFE=2", "ENABLE_FTS5"]) })
    ).resolves.toContain("ENABLE_FTS5");
  });

  test("fails loudly when it was not", async () => {
    await expect(
      assertFts5({ query: withOptions(["THREADSAFE=2"]) })
    ).rejects.toBeInstanceOf(MissingFts5Error);
  });
});
