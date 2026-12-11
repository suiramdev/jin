import { describe, expect, test } from "bun:test";

import { syncedTables } from "@jin/sync";

import { AppSchema } from "./schema";

const powersyncTypeFor = {
  text: "TEXT",
  integer: "INTEGER",
  timestamp: "TEXT",
} as const;

describe("client schema matches the synced field list", () => {
  for (const synced of syncedTables) {
    test(synced.name, () => {
      const table = AppSchema.tables.find(
        (candidate) => candidate.name === synced.name
      );

      const columns = table?.columns.map((column) => [
        column.name,
        column.type,
      ]);

      expect(columns?.toSorted()).toEqual(
        synced.fields
          .map((field) => [field.name, powersyncTypeFor[field.type]])
          .toSorted()
      );
    });
  }
});
