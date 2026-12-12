import type { SyncedTable } from "./types";

const owner = { name: "user_id", type: "text", nullable: false } as const;

const tombstone = {
  name: "deleted_at",
  type: "timestamp",
  nullable: true,
} as const;

const versions = { name: "versions", type: "json", nullable: false } as const;

/** The scaffold's sample table, until the app stops using it. */
export const notes = {
  name: "notes",
  fields: [
    owner,
    { name: "body", type: "text", nullable: false },
    { name: "created_at", type: "timestamp", nullable: false },
    tombstone,
    versions,
  ],
} as const satisfies SyncedTable;

/**
 * The learner's vocabulary bank: one flat list of words. A word is its characters plus its reading;
 * `natural_key` is that pair normalised (`wordKey` in @jin/core), and two live words never share
 * it: the server merges them into one.
 */
export const words = {
  name: "words",
  fields: [
    owner,
    { name: "characters", type: "text", nullable: false },
    { name: "reading", type: "text", nullable: false },
    { name: "meaning", type: "text", nullable: false },
    { name: "origin", type: "text", nullable: false },
    { name: "import_id", type: "uuid", nullable: true },
    { name: "natural_key", type: "text", nullable: false },
    { name: "created_at", type: "timestamp", nullable: false },
    { name: "updated_at", type: "timestamp", nullable: false },
    tombstone,
    versions,
  ],
} as const satisfies SyncedTable;

/** Past imports, shown as a history list. They do not group words; a word points at its import. */
export const imports = {
  name: "imports",
  fields: [
    owner,
    { name: "kind", type: "text", nullable: false },
    { name: "created_at", type: "timestamp", nullable: false },
    tombstone,
    versions,
  ],
} as const satisfies SyncedTable;

/**
 * The learner's settings: one live row per learner, which the server keeps by merging any second
 * row into the first. A null field means the app's default.
 */
export const settings = {
  name: "settings",
  fields: [
    owner,
    { name: "script", type: "text", nullable: true },
    { name: "romanization", type: "text", nullable: true },
    { name: "app_language", type: "text", nullable: true },
    { name: "meaning_language", type: "text", nullable: true },
    { name: "daily_goal", type: "integer", nullable: true },
    { name: "reminder_time", type: "text", nullable: true },
    { name: "time_zone", type: "text", nullable: true },
    tombstone,
    versions,
  ],
} as const satisfies SyncedTable;

/**
 * Written by the server when it merges a duplicate into a survivor: the row's `id` is the merged
 * row's id. Reads and review replays resolve ids through it.
 */
export const aliases = {
  name: "aliases",
  fields: [owner, { name: "survivor_id", type: "uuid", nullable: false }],
} as const satisfies SyncedTable;

/**
 * The review log: one row per answer, for one (word, skill) item. Rows are only ever inserted, so
 * reviews from several devices merge by union (ADR 0003); FSRS cards are replayed from them
 * (@jin/core/fsrs). `word_id` may name a word the server later merged: reads resolve it through
 * `aliases`. Deleting a word keeps its reviews.
 */
export const reviews = {
  name: "reviews",
  appendOnly: true,
  fields: [
    owner,
    { name: "word_id", type: "uuid", nullable: false },
    { name: "skill", type: "text", nullable: false },
    { name: "rating", type: "text", nullable: false },
    { name: "exercise", type: "text", nullable: false },
    { name: "reviewed_at", type: "timestamp", nullable: false },
  ],
} as const satisfies SyncedTable;
