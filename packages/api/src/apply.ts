import { wordKey } from "@jin/core/word";
import type { WritableTableName } from "@jin/sync";
import { mergeFields, stamp } from "@jin/sync/merge";
import type { Versions } from "@jin/sync/merge";
import type { Fields } from "@jin/sync/types";

/** A client-writable row as the server stores it. `fields` holds the client-writable columns. */
export interface StoredRow {
  id: string;
  userId: string;
  deleted: boolean;
  fields: Fields;
  versions: Versions;
}

/**
 * The storage the merge rules need, inside the upload's transaction. `columns` are written as
 * given: client fields plus the columns the server derives, such as `natural_key`.
 */
export interface Rows {
  load: (
    table: WritableTableName,
    id: string
  ) => Promise<StoredRow | undefined>;
  /** The live row of this learner, other than `id`, whose `match` columns hold these values. */
  loadTwin: (
    table: WritableTableName,
    userId: string,
    id: string,
    match: Readonly<Record<string, string>>
  ) => Promise<StoredRow | undefined>;
  survivorOf: (userId: string, id: string) => Promise<string | undefined>;
  insert: (
    table: WritableTableName,
    row: {
      id: string;
      userId: string;
      columns: Fields;
      versions: Versions;
    }
  ) => Promise<void>;
  update: (
    table: WritableTableName,
    id: string,
    columns: Fields,
    versions: Versions
  ) => Promise<void>;
  tombstone: (table: WritableTableName, id: string) => Promise<void>;
  /** Points `from` at `survivor`, and every alias that pointed at `from` too. */
  alias: (userId: string, from: string, survivor: string) => Promise<void>;
}

/** A validated write: a delete, or the client-writable fields of a put or patch. */
export type Write =
  | { write: "delete" }
  | { write: "put" | "patch"; fields: Fields };

const identity: Partial<
  Record<WritableTableName, (fields: Fields) => Record<string, string>>
> = {
  words: (fields) => ({
    natural_key: wordKey({
      characters: String(fields.characters ?? ""),
      reading: String(fields.reading ?? ""),
    }),
  }),
  settings: () => ({}),
};

const derivedColumns = (table: WritableTableName, fields: Fields) =>
  identity[table]?.(fields) ?? {};

const mergeDuplicate = async (
  rows: Rows,
  table: WritableTableName,
  row: StoredRow
) => {
  const match = identity[table]?.(row.fields);

  if (!match) {
    return;
  }

  const twin = await rows.loadTwin(table, row.userId, row.id, match);

  if (!twin) {
    return;
  }

  const [survivor, merged] = row.id < twin.id ? [row, twin] : [twin, row];

  const { changes, versions } = mergeFields(
    survivor.versions,
    merged.fields,
    merged.versions
  );

  if (Object.keys(changes).length > 0) {
    await rows.update(table, survivor.id, changes, versions);
  }

  await rows.tombstone(table, merged.id);

  await rows.alias(row.userId, merged.id, survivor.id);
};

/**
 * Applies one write under the merge rules of ADR 0003, and says whether it changed anything.
 *
 * - An id the server merged into another row is resolved through its alias first.
 * - Deletes are soft and win: a write to a deleted row, or to another learner's, is dropped.
 * - A put inserts a new row. A put or patch on an existing row keeps, field by field, the value
 *   with the later HLC, so edits to different fields on two devices both survive.
 * - When a write leaves two live rows that are one record, the one with the lower UUIDv7 survives
 *   with both rows' fields merged by HLC, and the other becomes a tombstone and an alias. Two words
 *   are one when their characters and reading normalise alike (`wordKey`); a learner has one
 *   settings row; other tables never merge. Every device sees the same outcome, because the server
 *   decides alone.
 */
export const applyWrite = async (
  rows: Rows,
  {
    userId,
    table,
    id,
    hlc,
    write,
  }: {
    userId: string;
    table: WritableTableName;
    id: string;
    hlc: string;
    write: Write;
  }
) => {
  const target = (await rows.survivorOf(userId, id)) ?? id;

  const existing = await rows.load(table, target);

  if (existing && (existing.userId !== userId || existing.deleted)) {
    return false;
  }

  if (write.write === "delete") {
    if (existing) {
      await rows.tombstone(table, target);
    }

    return existing !== undefined;
  }

  if (!existing) {
    if (write.write === "patch") {
      return false;
    }

    const versions = stamp(write.fields, hlc);

    await rows.insert(table, {
      id: target,
      userId,
      columns: { ...write.fields, ...derivedColumns(table, write.fields) },
      versions,
    });

    await mergeDuplicate(rows, table, {
      id: target,
      userId,
      deleted: false,
      fields: write.fields,
      versions,
    });

    return true;
  }

  const { changes, versions } = mergeFields(
    existing.versions,
    write.fields,
    stamp(write.fields, hlc)
  );

  if (Object.keys(changes).length === 0) {
    return false;
  }

  const fields = { ...existing.fields, ...changes };

  await rows.update(
    table,
    target,
    { ...changes, ...derivedColumns(table, fields) },
    versions
  );

  await mergeDuplicate(rows, table, { ...existing, fields, versions });

  return true;
};
