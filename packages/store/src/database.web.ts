import { PowerSyncDatabase, WASQLiteVFS } from "@powersync/web";

import { AppSchema } from "./schema";

/** Copied into apps/app/public by `powersync-web copy-assets`: Metro cannot bundle workers. */
const POWERSYNC_WORKER = "/@powersync/worker.js";

/**
 * One database file per account (ADR 0003). Web: wa-sqlite on OPFS. The default VFS
 * is IndexedDB, so OPFSCoopSyncVFS is set explicitly; it needs no COOP/COEP headers.
 */
export const openDatabase = (accountId: string) => {
  void navigator.storage?.persist?.();

  return new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: `jin-${accountId}.sqlite`,
      vfs: WASQLiteVFS.OPFSCoopSyncVFS,
      worker: POWERSYNC_WORKER,
    },
    sync: { worker: POWERSYNC_WORKER },
  });
};
