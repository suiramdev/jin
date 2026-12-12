import { syncedTables } from ".";
import type { WritableTableName } from ".";
import type { Fields, SyncedTable } from "./types";

/** The HLC of the last write to each field of a row. */
export type Versions = Readonly<Record<string, string>>;

/** Every field of a write, versioned with the write's one HLC. */
export const stamp = (fields: Fields, hlc: string) =>
  Object.fromEntries(Object.keys(fields).map((name) => [name, hlc]));

/**
 * Last writer wins per field (ADR 0003): an incoming field replaces the current one only when its
 * HLC is later. Replaying a write changes nothing. Returns the fields to write and the row's new
 * versions.
 */
export const mergeFields = (
  current: Versions,
  fields: Fields,
  incoming: Versions
) => {
  const winners = Object.keys(fields).flatMap((name) => {
    const version = incoming[name];
    const was = current[name];

    return version !== undefined && (was === undefined || version > was)
      ? [[name, version] as const]
      : [];
  });

  return {
    changes: Object.fromEntries(winners.map(([name]) => [name, fields[name]])),
    versions: { ...current, ...Object.fromEntries(winners) },
  };
};

const tables: readonly SyncedTable[] = syncedTables;

const appendOnly = new Set(
  tables.flatMap((table) => (table.appendOnly ? [table.name] : []))
);

/** Whether a table's rows are only ever inserted (`appendOnly` in its definition). */
export const isAppendOnly = (table: WritableTableName) => appendOnly.has(table);
