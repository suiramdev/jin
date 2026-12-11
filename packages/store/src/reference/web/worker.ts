/// <reference lib="webworker" />
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { BindingSpec } from "@sqlite.org/sqlite-wasm";

import { ReferenceCoordinator } from "./coordinator";
import type { ChannelLike, OpenedDb } from "./coordinator";
import { messageOf } from "./errors";
import { REFERENCE_CHANNEL } from "./protocol";
import type { TabRequest, TabResponse } from "./protocol";

declare const self: DedicatedWorkerGlobalScope;

const sqlite3 = sqlite3InitModule();

const poolOptions = {
  name: "jin-reference",
  preserveOnInitFailure: true,
  forceReinitIfPreviouslyFailed: true,
};

const open = async () => {
  const sqlite = await sqlite3;

  const pool = await sqlite.installOpfsSAHPoolVfs(poolOptions);

  const db = new pool.OpfsSAHPoolDb("/reference.sqlite3");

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
  } satisfies OpenedDb;
};

const channel: ChannelLike = new BroadcastChannel(REFERENCE_CHANNEL);

const coordinator = new ReferenceCoordinator({
  locks: navigator.locks,
  channel,
  open,
});

void coordinator.start();

const reply = (response: TabResponse) => {
  self.postMessage(response, []);
};

self.addEventListener(
  "message",
  async ({ data: request }: MessageEvent<TabRequest>) => {
    if (request.type === "status") {
      reply({ id: request.id, ok: true, status: { role: coordinator.role } });

      return;
    }

    try {
      reply({
        id: request.id,
        ok: true,
        rows: await coordinator.query(request.sql, request.params),
      });
    } catch (error) {
      reply({ id: request.id, ok: false, message: messageOf(error) });
    }
  }
);
