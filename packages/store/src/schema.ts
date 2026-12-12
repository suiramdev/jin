import {
  aliases,
  imports,
  notes,
  reviews,
  settings,
  words,
} from "@jin/sync/tables";
import type { LogicalType, SyncedField } from "@jin/sync/types";
import { Schema, Table, column } from "@powersync/common";

const columnFor = {
  text: column.text,
  uuid: column.text,
  integer: column.integer,
  timestamp: column.text,
  json: column.text,
} as const satisfies Record<
  LogicalType,
  typeof column.text | typeof column.integer
>;

type Columns<Fields extends readonly SyncedField[]> = {
  [Field in Fields[number] as Field["name"]]: (typeof columnFor)[Field["type"]];
};

const tableOf = <Fields extends readonly SyncedField[]>(
  fields: Fields,
  { localOnly }: { localOnly: boolean }
) => {
  // SAFETY: the entries are built from `fields`, one column per field name, as Columns states.
  const columns = Object.fromEntries(
    fields.map((field) => [field.name, columnFor[field.type]])
  ) as Columns<Fields>;

  return new Table(columns, { localOnly, trackMetadata: !localOnly });
};

/**
 * The client schema, generated from the synced field list in packages/sync. PowerSync stores synced
 * rows as JSON behind views, so timestamps, UUIDs and JSON are text on the client. Synced tables
 * track write metadata, which carries each write's HLC. With `localOnly`, the same tables never
 * queue uploads: the all-in-one database (ADR 0003).
 */
export const createSchema = (options: { localOnly: boolean }) =>
  new Schema({
    notes: tableOf(notes.fields, options),
    words: tableOf(words.fields, options),
    imports: tableOf(imports.fields, options),
    settings: tableOf(settings.fields, options),
    aliases: tableOf(aliases.fields, options),
    reviews: tableOf(reviews.fields, options),
  });

/** The schema of an account's database, which syncs. */
export const AppSchema = createSchema({ localOnly: false });

type Rows = (typeof AppSchema)["types"];

export type Note = Rows["notes"];

export type Word = Rows["words"];
