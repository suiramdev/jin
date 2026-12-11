import { notes as syncedNotes } from "@jin/sync";
import type { LogicalType, SyncedField } from "@jin/sync/types";
import { Schema, Table, column } from "@powersync/common";

const columnFor = {
  text: column.text,
  integer: column.integer,
  timestamp: column.text,
} as const satisfies Record<
  LogicalType,
  typeof column.text | typeof column.integer
>;

type Columns<Fields extends readonly SyncedField[]> = {
  [Field in Fields[number] as Field["name"]]: (typeof columnFor)[Field["type"]];
};

const tableOf = <Fields extends readonly SyncedField[]>(fields: Fields) => {
  // SAFETY: the entries are built from `fields`, one column per field name, as Columns states.
  const columns = Object.fromEntries(
    fields.map((field) => [field.name, columnFor[field.type]])
  ) as Columns<Fields>;

  return new Table(columns);
};

/**
 * The client schema, generated from the synced field list in packages/sync. PowerSync stores synced
 * rows as JSON behind views, so timestamps are ISO text on the client.
 */
export const AppSchema = new Schema({ notes: tableOf(syncedNotes.fields) });

export type Note = (typeof AppSchema)["types"]["notes"];
