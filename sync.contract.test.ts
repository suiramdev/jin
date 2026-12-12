import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { syncedTables } from "@jin/sync";

const root = import.meta.dir;

const syncConfig = readFileSync(
  path.join(root, "docker/powersync/sync-config.yaml"),
  "utf-8"
);

const migrationsDir = path.join(root, "packages/db/prisma/migrations");

const migrations = readdirSync(migrationsDir, { withFileTypes: true })
  .flatMap((entry) =>
    entry.isDirectory()
      ? [
          readFileSync(
            path.join(migrationsDir, entry.name, "migration.sql"),
            "utf-8"
          ),
        ]
      : []
  )
  .join("\n");

describe("the backend config covers every synced table", () => {
  for (const table of syncedTables) {
    test(`${table.name}: the sync stream selects exactly its fields`, () => {
      const query = new RegExp(`SELECT (.+?) FROM ${table.name}\\b`, "iu").exec(
        syncConfig
      );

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
          `(?:CREATE PUBLICATION powersync FOR|ALTER PUBLICATION powersync ADD) TABLE [^;]*\\b${table.name}\\b`,
          "u"
        )
      );
    });
  }
});
