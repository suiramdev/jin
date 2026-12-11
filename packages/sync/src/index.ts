/**
 * The synced tables, defined once. The client schema (packages/store) and the
 * Postgres schema (packages/db) are both checked against this list.
 */
export type LogicalType = "text" | "integer" | "timestamp";

export interface SyncedField {
  readonly name: string;
  readonly type: LogicalType;
  readonly nullable: boolean;
}

export interface SyncedTable {
  readonly name: string;
  /** Fields besides `id`, which every synced table has as a client-generated UUIDv7. */
  readonly fields: readonly SyncedField[];
}

/** Bumped whenever a synced field changes. The server accepts N and N-1 (ADR 0003). */
export const SCHEMA_VERSION = 1;

export const notes = {
  name: "notes",
  fields: [
    { name: "user_id", type: "text", nullable: false },
    { name: "body", type: "text", nullable: false },
    { name: "created_at", type: "timestamp", nullable: false },
    { name: "deleted_at", type: "timestamp", nullable: true },
  ],
} as const satisfies SyncedTable;

export const syncedTables = [notes] as const satisfies readonly SyncedTable[];

/** Columns the client may write. The server owns `user_id` and `deleted_at`. */
export const clientWritable = {
  notes: ["body", "created_at"],
} as const satisfies Record<
  (typeof syncedTables)[number]["name"],
  readonly string[]
>;
