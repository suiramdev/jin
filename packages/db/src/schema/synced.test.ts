import { describe, expect, test } from "bun:test";

import { syncedTables } from "@jin/sync";
import type { LogicalType } from "@jin/sync";
import { getTableConfig } from "drizzle-orm/pg-core";
import type { PgTable } from "drizzle-orm/pg-core";

import { notes } from "./notes";

const pgTables: Record<(typeof syncedTables)[number]["name"], PgTable> = {
  notes,
};

const pgTypeFor: Record<LogicalType, string> = {
  text: "text",
  integer: "integer",
  timestamp: "timestamp with time zone",
};

describe("Postgres schema matches the synced field list", () => {
  for (const synced of syncedTables) {
    test(synced.name, () => {
      const config = getTableConfig(pgTables[synced.name]);

      expect(config.name).toBe(synced.name);

      const columns = Object.fromEntries(
        config.columns.map((column) => [column.name, column])
      );

      expect(columns.id?.getSQLType()).toBe("uuid");
      expect(columns.id?.primary).toBe(true);
      expect(Object.keys(columns).toSorted()).toEqual(
        ["id", ...synced.fields.map((field) => field.name)].toSorted()
      );

      for (const field of synced.fields) {
        expect({
          name: field.name,
          type: columns[field.name]?.getSQLType(),
        }).toEqual({
          name: field.name,
          type: pgTypeFor[field.type],
        });

        expect({
          name: field.name,
          nullable: !columns[field.name]?.notNull,
        }).toEqual({
          name: field.name,
          nullable: field.nullable,
        });
      }
    });
  }
});
