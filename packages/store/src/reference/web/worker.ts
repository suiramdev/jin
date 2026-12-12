/// <reference lib="webworker" />
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { BindingSpec, SAHPoolUtil } from "@sqlite.org/sqlite-wasm";
import { z } from "zod";

import { MissingReferenceDataError, REFERENCE_FILE } from "../data";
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

const MANIFEST_URL = "/reference/reference.json";
const STORED = /^\/reference-[0-9a-f]+\.sqlite3$/u;

const Manifest = z.object({
  version: z.string().regex(/^[0-9a-f]+$/u),
  sha256: z.string(),
});

const latestManifest = async () => {
  try {
    const response = await fetch(MANIFEST_URL, { cache: "no-cache" });

    return response.ok ? Manifest.parse(await response.json()) : null;
  } catch {
    return null;
  }
};

const download = async (sha256: string) => {
  const response = await fetch(`/reference/${REFERENCE_FILE}`, {
    cache: "no-cache",
  });

  if (!response.ok) {
    throw new MissingReferenceDataError(response.url);
  }

  const bytes = await response.arrayBuffer();

  const actual = new Uint8Array(
    await crypto.subtle.digest("SHA-256", bytes)
  ).toHex();

  if (actual !== sha256) {
    throw new Error(
      `The reference database download is damaged: expected sha256 ${sha256}, got ${actual}.`
    );
  }

  return bytes;
};

const importedFile = async (pool: SAHPoolUtil) => {
  const stored = pool.getFileNames().filter((name) => STORED.test(name));

  const manifest = await latestManifest();

  const name = manifest ? `/reference-${manifest.version}.sqlite3` : stored[0];

  if (name === undefined) {
    throw new MissingReferenceDataError(MANIFEST_URL);
  }

  if (manifest && !stored.includes(name)) {
    await pool.importDb(name, await download(manifest.sha256));
  }

  for (const old of pool.getFileNames().filter((file) => file !== name)) {
    pool.unlink(old);
  }

  return name;
};

const open = async () => {
  const sqlite = await sqlite3;

  const pool = await sqlite.installOpfsSAHPoolVfs(poolOptions);

  const db = new pool.OpfsSAHPoolDb(await importedFile(pool));

  db.exec("PRAGMA query_only = 1");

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
