import { open } from "@op-engineering/op-sqlite";

import { assertFts5 } from "./port";
import type { ReferenceDb } from "./port";

/**
 * iOS: op-sqlite, which PowerSync already pulls in, so there is no second SQLite build. FTS5 comes
 * from the `op-sqlite` flag in the root package.json, which is the package.json op-sqlite's podspec
 * finds by walking up from node_modules.
 */
export const openReferenceDb = async () => {
  const connection = open({ name: "reference.sqlite" });

  const db = {
    query: async (sql, params) => {
      // SAFETY: the parameters come unchanged from the caller's query; SQLite rejects unbindable values.
      const bindings = [...params] as never[];

      const executed = await connection.execute(sql, bindings);

      return executed.rows;
    },
  } satisfies ReferenceDb;

  await assertFts5(db);

  return db;
};

/** On iOS each app has its own database file, so there is no owner to elect. */
export const referenceRole = () => Promise.resolve("native");
