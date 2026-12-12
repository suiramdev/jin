import { clientWritable } from "@jin/sync";
import type { WritableTableName } from "@jin/sync";
import { latestHlc, nextHlc } from "@jin/sync/hlc";
import { identityOf } from "@jin/sync/identity";
import { isAppendOnly, stamp } from "@jin/sync/merge";
import type { Versions } from "@jin/sync/merge";
import type { FieldValue, Fields } from "@jin/sync/types";
import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { Temporal } from "temporal-polyfill";
import { uuidv7 } from "uuidv7";
import { z } from "zod";

const node = uuidv7().replaceAll("-", "").slice(-12);

const storedVersions = z.record(z.string(), z.string()).catch({});

const parseVersions = (text: FieldValue | undefined) =>
  storedVersions.parse(JSON.parse(String(text ?? "{}")));

const writableOf = (table: WritableTableName, fields: Fields) => {
  const writable: readonly string[] = clientWritable[table];

  return Object.fromEntries(
    Object.entries(fields).filter(([name]) => writable.includes(name))
  );
};

const definedOf = (fields: Fields) =>
  Object.entries(fields).flatMap(([name, value]) =>
    value === undefined ? [] : [[name, value] as const]
  );

const columnsOf = (
  db: AbstractPowerSyncDatabase,
  table: WritableTableName,
  fields: Fields,
  { versions, hlc }: { versions: Versions; hlc: string }
) => {
  const tracked = db.schema.tables.find(
    (candidate) => candidate.name === table
  )?.trackMetadata;

  return [
    ...definedOf(fields),
    ...(isAppendOnly(table)
      ? []
      : [["versions", JSON.stringify(versions)] as const]),
    ...(tracked ? [["_metadata", JSON.stringify({ hlc })] as const] : []),
  ];
};

const now = () => Temporal.Now.instant().epochMilliseconds;

/** An instant as ISO text with milliseconds, a fixed width, so text order is time order. */
export const isoOf = (instant: Temporal.Instant) =>
  instant.toString({ fractionalSecondDigits: 3 });

/** The current time as `isoOf` text. */
export const isoNow = () => isoOf(Temporal.Now.instant());

/**
 * Inserts a row, stamping its client-writable fields with a new HLC: in `versions` (except in an
 * append-only table, which has none), and in the write's metadata, which the upload sends. Derived
 * columns, such as a word's `natural_key`, are filled in.
 */
export const insertRow = async (
  db: AbstractPowerSyncDatabase,
  table: WritableTableName,
  id: string,
  fields: Fields
) => {
  const hlc = nextHlc({ now: now(), node, after: undefined });
  const row = { ...fields, ...identityOf[table]?.(fields) };

  const columns = columnsOf(db, table, row, {
    versions: stamp(writableOf(table, fields), hlc),
    hlc,
  });

  await db.execute(
    `INSERT INTO ${table} (id, ${columns.map(([name]) => name).join(", ")}) VALUES (?, ${columns.map(() => "?").join(", ")})`,
    [id, ...columns.map(([, value]) => value)]
  );
};

/**
 * Updates some fields of a row, with an HLC later than every version the row holds, so this write
 * wins over any write this device has seen, whatever its clock says. Returns false when the row is
 * not here.
 */
export const updateRow = (
  db: AbstractPowerSyncDatabase,
  table: WritableTableName,
  id: string,
  changes: Fields
) =>
  db.writeTransaction(async (tx) => {
    const current = await tx.getOptional<Record<string, FieldValue>>(
      `SELECT * FROM ${table} WHERE id = ?`,
      [id]
    );

    if (!current) {
      return false;
    }

    const versions = parseVersions(current.versions);

    const hlc = nextHlc({
      now: now(),
      node,
      after: latestHlc(Object.values(versions)),
    });

    const row = {
      ...changes,
      ...identityOf[table]?.({ ...current, ...changes }),
    };

    const columns = columnsOf(db, table, row, {
      versions: { ...versions, ...stamp(writableOf(table, changes), hlc) },
      hlc,
    });

    await tx.execute(
      `UPDATE ${table} SET ${columns.map(([name]) => `${name} = ?`).join(", ")} WHERE id = ?`,
      [...columns.map(([, value]) => value), id]
    );

    return true;
  });
