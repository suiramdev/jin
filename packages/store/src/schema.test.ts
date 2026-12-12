import { describe, expect, test } from "bun:test";

import { syncedTables } from "@jin/sync";

import { AppSchema, createSchema } from "./schema";

const powersyncTypeFor = {
  text: "TEXT",
  uuid: "TEXT",
  integer: "INTEGER",
  timestamp: "TEXT",
  json: "TEXT",
} as const;

const localSchema = createSchema({ localOnly: true });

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

      expect(table?.trackMetadata).toBe(true);
    });

    test(`${synced.name}: the local-only variant has the same columns and never uploads`, () => {
      const local = localSchema.tables.find(
        (candidate) => candidate.name === synced.name
      );

      const synchronized = AppSchema.tables.find(
        (candidate) => candidate.name === synced.name
      );

      expect(local?.columns).toEqual(synchronized?.columns ?? []);
      expect(local?.localOnly).toBe(true);
      expect(local?.trackMetadata).toBe(false);
    });
  }
});
