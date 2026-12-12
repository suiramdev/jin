import type { ApiClient, UploadOp } from "@jin/api/contract";
import { MAX_UPLOAD_OPS } from "@jin/api/contract";
import { SCHEMA_VERSION } from "@jin/sync";
import { HLC_PATTERN } from "@jin/sync/hlc";
import type {
  CommonPowerSyncDatabase,
  PowerSyncBackendConnector,
} from "@powersync/common";
import { z } from "zod";

type Upload = ApiClient["sync"]["upload"];

/** PowerSync columns are text, integer or real. */
type ColumnValue = string | number | null;

/** One entry of PowerSync's upload queue, as `getCrudBatch` returns it. */
export interface QueuedOp {
  op: string;
  table: string;
  id: string;
  opData?: Record<string, ColumnValue>;
  /** The `_metadata` the write set, as JSON text: `{ "hlc": … }`. */
  metadata?: string;
}

/** The part of a PowerSync database the upload path reads. */
export interface UploadQueue {
  getCrudBatch: (limit: number) => Promise<{
    crud: readonly QueuedOp[];
    complete: () => Promise<void>;
  } | null>;
}

/** What the connector needs from the app. */
export interface ConnectorOptions {
  upload: Upload;
  powersyncUrl: string;
  /** A fresh PowerSync JWT from the server, or null when signed out. Throws when offline. */
  fetchToken: () => Promise<string | null>;
}

const writeMetadata = z.object({ hlc: z.string().regex(HLC_PATTERN) });

const parseJson = (text: string) => {
  try {
    const parsed: unknown = JSON.parse(text);

    return parsed;
  } catch {
    return null;
  }
};

const hlcOf = (metadata: string | undefined) =>
  writeMetadata.safeParse(parseJson(metadata ?? "null")).data?.hlc;

/** Turns a queued PowerSync write into the server's upload op, with the HLC from its metadata. */
export const toUploadOp = (entry: QueuedOp) => {
  // SAFETY: PowerSync only queues PUT, PATCH and DELETE, on the synced tables of the client schema; the server validates both again.
  const op = entry.op as UploadOp["op"];
  // SAFETY: as above, the table is one of the client schema's synced tables.
  const table = entry.table as UploadOp["table"];

  return {
    op,
    table,
    id: entry.id,
    data: entry.opData,
    hlc: hlcOf(entry.metadata),
  } satisfies UploadOp;
};

/**
 * Sends the next batch of queued writes to `sync.upload` and clears it. Rejected writes are dropped
 * rather than retried forever; the next download restores the server's copy. A failed request
 * leaves the batch queued, and PowerSync retries it.
 */
export const uploadQueued = async (queue: UploadQueue, upload: Upload) => {
  const batch = await queue.getCrudBatch(MAX_UPLOAD_OPS);

  if (!batch) {
    return;
  }

  const outcome = await upload({
    schemaVersion: SCHEMA_VERSION,
    ops: batch.crud.map(toUploadOp),
  });

  for (const rejected of outcome.rejected) {
    console.warn(
      `sync: the server rejected ${rejected.id}: ${rejected.reason}`
    );
  }

  await batch.complete();
};

/**
 * Downloads come from the PowerSync service; uploads go to our server's `sync.upload`, never
 * straight to Postgres (ADR 0003).
 */
export class Connector implements PowerSyncBackendConnector {
  readonly #options: ConnectorOptions;

  constructor(options: ConnectorOptions) {
    this.#options = options;
  }

  async fetchCredentials() {
    const token = await this.#options.fetchToken();

    return token ? { endpoint: this.#options.powersyncUrl, token } : null;
  }

  uploadData(database: CommonPowerSyncDatabase) {
    return uploadQueued(database, this.#options.upload);
  }
}
