import { join, raw, sql } from "@jin/db/sql";
import type { Sql, Transaction } from "@jin/db/sql";
import { clientWritable, syncedTables } from "@jin/sync";
import type { WritableTableName } from "@jin/sync";
import type { FieldValue, LogicalType } from "@jin/sync/types";
import { z } from "zod";

import type { Rows } from "./apply";

const castFor = {
  text: "text",
  uuid: "uuid",
  integer: "integer",
  timestamp: "timestamptz",
  json: "jsonb",
} as const satisfies Record<LogicalType, string>;

const storedRow = z.object({
  id: z.string(),
  user_id: z.string(),
  deleted_at: z.string().nullable(),
  versions: z.record(z.string(), z.string()),
});

const fieldValue = z.union([z.string(), z.number(), z.null()]);

const identifier = (name: string) => raw(`"${name}"`);

const casts = new Map<string, string>(
  syncedTables.flatMap((table) =>
    table.fields.map(
      (field) => [`${table.name}.${field.name}`, castFor[field.type]] as const
    )
  )
);

const castOf = (table: WritableTableName, column: string) => {
  const cast = casts.get(`${table}.${column}`);

  if (!cast) {
    throw new Error(`${table}.${column} is not a synced column`);
  }

  return raw(cast);
};

const valueOf = (
  table: WritableTableName,
  column: string,
  value: FieldValue | undefined
) => sql`${value ?? null}::${castOf(table, column)}`;

const parseRow = (table: WritableTableName, text: string) => {
  const row: unknown = JSON.parse(text);
  const stored = storedRow.parse(row);
  const columns = z.record(z.string(), z.json()).parse(row);

  const fields = Object.fromEntries(
    clientWritable[table].map((name) => [
      name,
      fieldValue.parse(columns[name] ?? null),
    ])
  );

  return {
    id: stored.id,
    userId: stored.user_id,
    deleted: stored.deleted_at !== null,
    fields,
    versions: stored.versions,
  };
};

const rowsAs = z.array(z.object({ row: z.string() }));

/**
 * The merge rules' storage, in Postgres. Table and column names come from the field list in
 * `@jin/sync`, never from the client; values are bound parameters, cast to the column's type.
 */
export const postgresRows = (tx: Transaction) => {
  const selectOne = async (table: WritableTableName, where: Sql) => {
    const [found] = rowsAs.parse(
      await tx.$queryRaw`SELECT to_jsonb(t)::text AS row FROM ${identifier(table)} t WHERE ${where} ORDER BY id LIMIT 1`
    );

    return found && parseRow(table, found.row);
  };

  const rows = {
    load: (table, id) => selectOne(table, sql`id = ${id}::uuid`),

    loadTwin: (table, userId, id, match) =>
      selectOne(
        table,
        join(
          [
            sql`user_id = ${userId}`,
            sql`deleted_at IS NULL`,
            sql`id <> ${id}::uuid`,
            ...Object.entries(match).map(
              ([column, value]) =>
                sql`${identifier(column)} = ${valueOf(table, column, value)}`
            ),
          ],
          " AND "
        )
      ),

    survivorOf: async (userId, id) => {
      const [alias] = z
        .array(z.object({ survivor_id: z.string() }))
        .parse(
          await tx.$queryRaw`SELECT survivor_id::text FROM aliases WHERE id = ${id}::uuid AND user_id = ${userId}`
        );

      return alias?.survivor_id;
    },

    insert: async (table, { id, userId, columns, versions }) => {
      const entries = Object.entries(columns);

      await tx.$executeRaw`INSERT INTO ${identifier(table)} (${join([
        raw("id, user_id, versions"),
        ...entries.map(([column]) => identifier(column)),
      ])}) VALUES (${join([
        sql`${id}::uuid, ${userId}, ${JSON.stringify(versions)}::jsonb`,
        ...entries.map(([column, value]) => valueOf(table, column, value)),
      ])})`;
    },

    update: async (table, id, columns, versions) => {
      const assignments = Object.entries(columns).map(
        ([column, value]) =>
          sql`${identifier(column)} = ${valueOf(table, column, value)}`
      );

      await tx.$executeRaw`UPDATE ${identifier(table)} SET ${join([
        sql`versions = ${JSON.stringify(versions)}::jsonb`,
        ...assignments,
      ])} WHERE id = ${id}::uuid`;
    },

    tombstone: async (table, id) => {
      await tx.$executeRaw`UPDATE ${identifier(table)} SET deleted_at = now() WHERE id = ${id}::uuid AND deleted_at IS NULL`;
    },

    append: async (table, { id, userId, columns }) => {
      const entries = Object.entries(columns);

      const inserted =
        await tx.$executeRaw`INSERT INTO ${identifier(table)} (${join([
          raw("id, user_id"),
          ...entries.map(([column]) => identifier(column)),
        ])}) VALUES (${join([
          sql`${id}::uuid, ${userId}`,
          ...entries.map(([column, value]) => valueOf(table, column, value)),
        ])}) ON CONFLICT (id) DO NOTHING`;

      return inserted > 0;
    },

    alias: async (userId, from, survivor) => {
      await tx.$executeRaw`INSERT INTO aliases (id, user_id, survivor_id) VALUES (${from}::uuid, ${userId}, ${survivor}::uuid) ON CONFLICT (id) DO UPDATE SET survivor_id = excluded.survivor_id`;

      await tx.$executeRaw`UPDATE aliases SET survivor_id = ${survivor}::uuid WHERE survivor_id = ${from}::uuid AND user_id = ${userId}`;
    },
  } satisfies Rows;

  return rows;
};
