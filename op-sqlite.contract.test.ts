import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const root = import.meta.dir;

const firstPackageJsonAbove = (directory: string): string => {
  const candidate = path.join(directory, "package.json");

  if (existsSync(candidate)) {
    return candidate;
  }

  const parent = path.dirname(directory);

  if (parent === directory) {
    throw new Error("package.json not found");
  }

  return firstPackageJsonAbove(parent);
};

describe("op-sqlite build config", () => {
  test("the podspec reads the root package.json, which enables fts5", () => {
    const appRequire = createRequire(path.join(root, "apps/app/package.json"));

    const opSqliteDir = realpathSync(
      path.dirname(appRequire.resolve("@op-engineering/op-sqlite/package.json"))
    );

    expect(
      readFileSync(path.join(opSqliteDir, "op-sqlite.podspec"), "utf-8")
    ).toContain('fts5 = op_sqlite_config["fts5"] == true');

    const found = firstPackageJsonAbove(path.dirname(opSqliteDir));

    expect(found).toBe(path.join(root, "package.json"));

    expect(JSON.parse(readFileSync(found, "utf-8"))["op-sqlite"]).toEqual({
      fts5: true,
    });
  });
});
