/** How a synced field is stored: Postgres and the client each map it to their own column type. */
export type LogicalType = "text" | "uuid" | "integer" | "timestamp" | "json";

/** One synced column besides `id`. */
export interface SyncedField {
  readonly name: string;
  readonly type: LogicalType;
  readonly nullable: boolean;
}

/** A synced table. Every one has an `id`: a client-generated UUIDv7. */
export interface SyncedTable {
  readonly name: string;
  readonly fields: readonly SyncedField[];
}

/** A column value as PowerSync carries it: text, a number, or null. */
export type FieldValue = string | number | null;

/** Some fields of a row, by name. An absent field and an undefined one are the same. */
export type Fields = Readonly<Record<string, FieldValue | undefined>>;
