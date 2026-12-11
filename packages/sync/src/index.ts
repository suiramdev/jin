import type { SyncedTable } from "./types";

/** Bumped whenever a synced field changes. The server accepts N and N-1 (ADR 0003). */
export const SCHEMA_VERSION = 1;

/** The scaffold's one synced table. */
export const notes = {
  name: "notes",
  fields: [
    { name: "user_id", type: "text", nullable: false },
    { name: "body", type: "text", nullable: false },
    { name: "created_at", type: "timestamp", nullable: false },
    { name: "deleted_at", type: "timestamp", nullable: true },
  ],
} as const satisfies SyncedTable;

/**
 * The synced tables, defined once. The client schema (packages/store) is generated from this list,
 * and the Postgres schema (packages/db) is checked against it.
 */
export const syncedTables = [notes] as const satisfies readonly SyncedTable[];

/** Columns the client may write. The server owns `user_id` and `deleted_at`. */
export const clientWritable = {
  notes: ["body", "created_at"],
} as const satisfies Record<
  (typeof syncedTables)[number]["name"],
  readonly string[]
>;
