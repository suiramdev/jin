import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { syncedTables } from "@jin/sync";

const schemaFor = {
  reviews: "reviews.prisma",
  notes: "notes.prisma",
  words: "words.prisma",
  imports: "imports.prisma",
  settings: "settings.prisma",
  aliases: "aliases.prisma",
} as const;

const postgresTypeFor = {
  text: "String",
  uuid: "String @db.Uuid",
  integer: "Int",
  timestamp: "DateTime @db.Timestamptz",
  json: "Json @db.JsonB",
} as const;

const columnPattern =
  /^\s+(?<field>\w+)\s+(?<type>\w+)(?<optional>\?)?(?<attributes>.*)$/u;

const columnOf = (line: string) => {
  const groups = columnPattern.exec(line)?.groups;
  const attributes = groups?.attributes ?? "";

  if (!groups || attributes.includes("@relation")) {
    return [];
  }

  const mapped = /@map\("(?<column>\w+)"\)/u.exec(attributes)?.groups?.column;
  const nativeType = /@db\.\w+/u.exec(attributes)?.[0];

  return [
    {
      name: mapped ?? groups.field,
      type: nativeType ? `${groups.type} ${nativeType}` : groups.type,
      nullable: groups.optional === "?",
      primary: attributes.includes("@id"),
    },
  ];
};

const columnsOf = (file: string) =>
  readFileSync(new URL(file, import.meta.url), "utf-8")
    .split("\n")
    .flatMap(columnOf);

const tableOf = (file: string) =>
  /@@map\("(?<table>\w+)"\)/u.exec(
    readFileSync(new URL(file, import.meta.url), "utf-8")
  )?.groups?.table;

describe("Postgres schema matches the synced field list", () => {
  for (const synced of syncedTables) {
    test(synced.name, () => {
      const file = schemaFor[synced.name];
      const columns = columnsOf(file);

      expect(tableOf(file)).toBe(synced.name);

      expect(columns.find((column) => column.primary)).toEqual({
        name: "id",
        type: "String @db.Uuid",
        nullable: false,
        primary: true,
      });

      expect(
        columns
          .filter((column) => !column.primary)
          .toSorted((a, b) => a.name?.localeCompare(b.name ?? "") ?? 0)
      ).toEqual(
        synced.fields
          .map((field) => ({
            name: field.name,
            type: postgresTypeFor[field.type],
            nullable: field.nullable,
            primary: false,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      );
    });
  }
});
