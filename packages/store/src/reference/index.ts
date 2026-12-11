import { open } from "@op-engineering/op-sqlite";

import { assertFts5 } from "./port";
import type { ReferenceDb } from "./port";
import type { ReferenceRole } from "./web/protocol";

export { MissingFts5Error, assertFts5, compileOptions } from "./port";
export type { ReferenceDb, Row } from "./port";

/**
 * iOS: op-sqlite, which PowerSync already pulls in, so there is no second SQLite
 * build. FTS5 comes from the `op-sqlite` flag in the root package.json, which is
 * the package.json op-sqlite's podspec finds by walking up from node_modules.
 */
export const openReferenceDb = async (
  name = "reference.sqlite"
): Promise<ReferenceDb> => {
  const connection = open({ name });
  const db: ReferenceDb = {
    query: async (sql, params = []) => {
      // SAFETY: the parameters come unchanged from the caller's query; SQLite rejects unbindable values.
      const result = await connection.execute(sql, [...params] as never[]);

      return result.rows;
    },
  };

  await assertFts5(db);

  return db;
};

export type { ReferenceRole } from "./web/protocol";

export const referenceRole = (): Promise<ReferenceRole | "native"> =>
  Promise.resolve("native");
