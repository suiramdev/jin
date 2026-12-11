/// <reference lib="webworker" />
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { BindingSpec } from "@sqlite.org/sqlite-wasm";

import { ReferenceCoordinator } from "./coordinator";
import type { OpenedDb } from "./coordinator";
import { REFERENCE_CHANNEL } from "./protocol";
import type { TabRequest, TabResponse } from "./protocol";

/**
 * One per tab. Built to apps/app/public/reference/worker.js (Metro cannot bundle
 * workers). The Web Lock is requested here, in the worker that opens
 * opfs-sahpool, so the lock and the OPFS handles are released together.
 */
declare const self: DedicatedWorkerGlobalScope;

const POOL_NAME = "jin-reference";
const DB_FILE = "/reference.sqlite3";

const sqlite3 = sqlite3InitModule();

/**
 * After a failed try (handles still held by the previous owner), the pool releases what it
 * acquired and allows a retry. `forceReinitIfPreviouslyFailed` is supported at runtime since
 * SQLite 3.54 but missing from the bundled types, so the options are not an inline literal.
 */
const POOL_OPTIONS = {
  name: POOL_NAME,
  preserveOnInitFailure: true,
  forceReinitIfPreviouslyFailed: true,
};

/** Reference data is imported with pool.importDb() once the build pipeline ships files. */
const open = async (): Promise<OpenedDb> => {
  const sqlite = await sqlite3;
  const pool = await sqlite.installOpfsSAHPoolVfs(POOL_OPTIONS);
  const db = new pool.OpfsSAHPoolDb(DB_FILE);

  return {
    query: (sql, params) => {
      // SAFETY: the parameters come unchanged from the tab's query call; SQLite rejects unbindable values.
      const bind = params.length > 0 ? (params as BindingSpec) : undefined;

      return db.exec({
        sql,
        bind,
        returnValue: "resultRows",
        rowMode: "object",
      });
    },
    close: () => {
      db.close();
      pool.pauseVfs();
    },
  };
};

const coordinator = new ReferenceCoordinator({
  locks: navigator.locks,
  channel: new BroadcastChannel(REFERENCE_CHANNEL),
  open,
});

void coordinator.start();

const reply = (response: TabResponse) => self.postMessage(response);

self.addEventListener("message", async ({ data }: MessageEvent<TabRequest>) => {
  if (data.type === "status") {
    reply({ id: data.id, ok: true, status: { role: coordinator.role } });

    return;
  }

  try {
    reply({
      id: data.id,
      ok: true,
      rows: await coordinator.query(data.sql, data.params),
    });
  } catch (error) {
    reply({
      id: data.id,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
});
