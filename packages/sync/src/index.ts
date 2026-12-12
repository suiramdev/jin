import { aliases, imports, notes, reviews, settings, words } from "./tables";
import type { SyncedTable } from "./types";

/**
 * Bumped whenever a synced field changes. The server accepts N and N-1 (ADR 0003). Version 2 added
 * words, imports, settings, aliases and the per-field `versions`; version 3 added reviews.
 */
export const SCHEMA_VERSION = 3;

/**
 * The synced tables, defined once. The client schema (packages/store) is generated from this list,
 * and the Postgres schema (packages/db) is checked against it.
 */
export const syncedTables = [
  notes,
  words,
  imports,
  settings,
  aliases,
  reviews,
] as const satisfies readonly SyncedTable[];

export type SyncedTableName = (typeof syncedTables)[number]["name"];

/**
 * Columns the client may write. The upload accepts these and no others, so every synced field is
 * in exactly one of `clientWritable` and `serverOwned`.
 */
export const clientWritable = {
  notes: ["body", "created_at"],
  words: [
    "characters",
    "reading",
    "meaning",
    "origin",
    "import_id",
    "created_at",
    "updated_at",
  ],
  imports: ["kind", "created_at"],
  settings: [
    "script",
    "romanization",
    "app_language",
    "meaning_language",
    "daily_goal",
    "reminder_time",
    "time_zone",
  ],
  aliases: [],
  reviews: ["word_id", "skill", "rating", "exercise", "reviewed_at"],
} as const satisfies Record<SyncedTableName, readonly string[]>;

/**
 * Columns only the server decides: the owner, taken from the session, the soft-delete tombstone,
 * the field versions and the natural key. The client may keep its own copy of `versions` and
 * `natural_key` until the server's arrives.
 */
export const serverOwned = {
  notes: ["user_id", "deleted_at", "versions"],
  words: ["user_id", "deleted_at", "versions", "natural_key"],
  imports: ["user_id", "deleted_at", "versions"],
  settings: ["user_id", "deleted_at", "versions"],
  aliases: ["user_id", "survivor_id"],
  reviews: ["user_id"],
} as const satisfies Record<SyncedTableName, readonly string[]>;

/** The tables a client writes to. */
export type WritableTableName = {
  [Table in SyncedTableName]: (typeof clientWritable)[Table] extends readonly []
    ? never
    : Table;
}[SyncedTableName];
