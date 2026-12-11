import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { syncedTables } from "./index";

const root = path.resolve(import.meta.dir, "../../..");

describe("backend config covers every synced table", () => {
  const syncConfig = readFileSync(
    path.join(root, "docker/powersync/sync-config.yaml"),
    "utf-8"
  );

  const migrationsDir = path.join(root, "packages/db/src/migrations");
  const migrations = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .map((file) => readFileSync(path.join(migrationsDir, file), "utf-8"))
    .join("\n");

  for (const table of syncedTables) {
    test(`${table.name}: the sync stream selects exactly its fields`, () => {
      const query = new RegExp(`SELECT (.+?) FROM ${table.name}\\b`, "iu").exec(
        syncConfig
      );

      expect(query).not.toBeNull();

      const selected = (query?.[1] ?? "")
        .split(",")
        .map((column) => column.trim());

      expect(selected.toSorted()).toEqual(
        ["id", ...table.fields.map((field) => field.name)].toSorted()
      );
    });

    test(`${table.name}: it is in the powersync publication`, () => {
      expect(migrations).toMatch(
        new RegExp(
          `CREATE PUBLICATION powersync FOR TABLE [^;]*\\b${table.name}\\b`,
          "u"
        )
      );
    });
  }
});
