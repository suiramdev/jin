/** How a synced field is stored: Postgres and the client each map it to their own column type. */
export type LogicalType = "text" | "integer" | "timestamp";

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
