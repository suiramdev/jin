import type { PowerSyncLogger } from "@powersync/common";
import { PowerSyncDatabase, WASQLiteVFS } from "@powersync/web";

import { AppSchema } from "./schema";

const POWERSYNC_WORKER = "/@powersync/worker.js";

/**
 * One database file per account (ADR 0003). Web: wa-sqlite on OPFS. The default VFS is IndexedDB,
 * so OPFSCoopSyncVFS is set explicitly; it needs no COOP/COEP headers. The worker is copied into
 * apps/app/public by `powersync-web copy-assets`, because Metro cannot bundle workers.
 */
export const openDatabase = (accountId: string, logger: PowerSyncLogger) => {
  void navigator.storage?.persist?.();

  return new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename: `jin-${accountId}.sqlite`,
      vfs: WASQLiteVFS.OPFSCoopSyncVFS,
      worker: POWERSYNC_WORKER,
    },
    sync: { worker: POWERSYNC_WORKER },
    logger,
  });
};
