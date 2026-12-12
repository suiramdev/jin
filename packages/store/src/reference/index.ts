import { open } from "@op-engineering/op-sqlite";
import { File, Paths } from "expo-file-system";

import { MissingReferenceDataError, REFERENCE_FILE } from "./data";
import { assertFts5 } from "./port";
import type { ReferenceDb } from "./port";

const openBundled = async () => {
  const bundled = new File(Paths.bundle, REFERENCE_FILE);

  if (!bundled.exists) {
    throw new MissingReferenceDataError(bundled.uri);
  }

  const connection = open({
    name: REFERENCE_FILE,
    location: decodeURI(Paths.bundle.uri.replace(/^file:\/\//u, "")),
    readOnly: true,
  });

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

let opening: Promise<ReferenceDb> | null = null;

const openOnce = async () => {
  try {
    return await openBundled();
  } catch (error) {
    opening = null;

    throw error;
  }
};

/**
 * iOS: op-sqlite, which PowerSync already pulls in, so there is no second SQLite build. The
 * database ships in the app bundle (the `expo-asset` plugin in app.json) and is opened there,
 * read-only, so an app update always brings its own data. FTS5 comes from the `op-sqlite` flag in
 * the root package.json, which is the package.json op-sqlite's podspec finds by walking up from
 * node_modules.
 */
export const openReferenceDb = () => {
  opening ??= openOnce();

  return opening;
};

/** On iOS each app has its own database file, so there is no owner to elect. */
export const referenceRole = () => Promise.resolve("native");
