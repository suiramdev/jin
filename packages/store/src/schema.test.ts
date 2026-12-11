import { describe, expect, test } from "bun:test";

import { syncedTables } from "@jin/sync";
import type { LogicalType } from "@jin/sync";
import { getTableConfig } from "drizzle-orm/sqlite-core";

import { AppSchema, drizzleSchema } from "./schema";

/** PowerSync keeps timestamps as ISO text on the client. */
const sqliteTypeFor: Record<LogicalType, string> = {
  text: "text",
  integer: "integer",
  timestamp: "text",
};

describe("client schema matches the synced field list", () => {
  for (const synced of syncedTables) {
    test(synced.name, () => {
      const config = getTableConfig(drizzleSchema[synced.name]);
      const columns = Object.fromEntries(
        config.columns.map((column) => [column.name, column])
      );

      expect(Object.keys(columns).toSorted()).toEqual(
        ["id", ...synced.fields.map((field) => field.name)].toSorted()
      );

      for (const field of synced.fields) {
        expect({
          name: field.name,
          type: columns[field.name]?.getSQLType(),
        }).toEqual({
          name: field.name,
          type: sqliteTypeFor[field.type],
        });
      }

      const powersyncTable = AppSchema.tables.find(
        (table) => table.name === synced.name
      );

      expect(
        powersyncTable?.columns.map((column) => column.name).toSorted()
      ).toEqual(synced.fields.map((field) => field.name).toSorted());
    });
  }
});
