import type { PowerSyncLogger } from "@powersync/common";
import { PowerSyncDatabase, WASQLiteVFS } from "@powersync/web";

import { AppSchema } from "./schema";

const POWERSYNC_WORKER = "/@powersync/worker.js";

/**
 * One database file per account (ADR 0003). Web: wa-sqlite on OPFS. The default VFS is IndexedDB,
 * so OPFSCoopSyncVFS is set explicitly; it needs no COOP/COEP headers. The worker is copied into
 * apps/app/public by `powersync-web copy-assets`, because Metro cannot bundle workers.
 * PowerSync cannot close a database before it opens, so the database workers are created here and
 * `abandon` terminates them: a hung open does not leave its worker behind.
 */
export const openDatabase = (accountId: string, logger: PowerSyncLogger) => {
  void navigator.storage?.persist?.();

  const dbFilename = `jin-${accountId}.sqlite`;

  const workers: Worker[] = [];

  const database = new PowerSyncDatabase({
    schema: AppSchema,
    database: {
      dbFilename,
      vfs: WASQLiteVFS.OPFSCoopSyncVFS,
      worker: () => {
        const worker = new Worker(POWERSYNC_WORKER, {
          name: `powersync-${dbFilename}`,
          type: "module",
        });

        workers.push(worker);

        return worker;
      },
    },
    sync: { worker: POWERSYNC_WORKER },
    logger,
  });

  const abandon = () => {
    for (const worker of workers) {
      worker.terminate();
    }
  };

  return { database, abandon };
};
