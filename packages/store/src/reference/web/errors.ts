/** Why a reference query failed: SQLite rejected it, no owner answered, or the database closed. */
export type ReferenceFailure = "sql" | "timeout" | "closed";

export class ReferenceQueryError extends Error {
  readonly reason: ReferenceFailure;

  constructor(reason: ReferenceFailure, message: string) {
    super(message);

    this.name = "ReferenceQueryError";
    this.reason = reason;
  }
}

/** The message of whatever a query threw, which may not be an Error. */
export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause);
