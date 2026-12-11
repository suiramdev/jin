/** A column value as op-sqlite (`Scalar`) and the SQLite WASM build (`SqlValue`) return it. */
export type SqlValue =
  | string
  | number
  | bigint
  | boolean
  | null
  | ArrayBuffer
  | ArrayBufferView;

export type Row = Record<string, SqlValue>;

/** Read-only access to the reference data (dictionary, conversion, strokes), ADR 0003. */
export interface ReferenceDb {
  query: (sql: string, params: readonly unknown[]) => Promise<Row[]>;
}

export class MissingFts5Error extends Error {
  constructor(options: readonly string[]) {
    super(
      `SQLite was built without FTS5 (compile options: ${options.join(", ") || "none"}). ` +
        'On iOS, set "op-sqlite": { "fts5": true } in the root package.json and rebuild the app.'
    );

    this.name = "MissingFts5Error";
  }
}

export const compileOptions = async (db: ReferenceDb) => {
  const rows = await db.query("PRAGMA compile_options", []);

  return rows.map((row) => String(Object.values(row)[0]));
};

/** Meaning search runs on FTS5 tables built in CI, so a build without it must fail loudly. */
export const assertFts5 = async (db: ReferenceDb) => {
  const options = await compileOptions(db);

  if (!options.includes("ENABLE_FTS5")) {
    throw new MissingFts5Error(options);
  }

  return options;
};
