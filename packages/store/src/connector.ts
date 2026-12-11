import type { ApiClient, UploadOp } from "@jin/api/contract";
import { MAX_UPLOAD_OPS } from "@jin/api/contract";
import { SCHEMA_VERSION } from "@jin/sync";
import type {
  CommonPowerSyncDatabase,
  PowerSyncBackendConnector,
  PowerSyncCredentials,
} from "@powersync/common";

export interface ConnectorOptions {
  api: ApiClient;
  powersyncUrl: string;
  /** A fresh PowerSync JWT from the server, or null when signed out. Throws when offline. */
  fetchToken: () => Promise<string | null>;
}

/** PowerSync columns are text, integer or real. */
type ColumnValue = string | number | null;

export const toUploadOp = (entry: {
  op: string;
  table: string;
  id: string;
  opData?: Record<string, ColumnValue>;
}): UploadOp => {
  // SAFETY: PowerSync only queues PUT, PATCH and DELETE, on the synced tables of the client schema; the server validates both again.
  const upload: UploadOp = {
    op: entry.op as UploadOp["op"],
    table: entry.table as UploadOp["table"],
    id: entry.id,
  };

  if (entry.opData) {
    upload.data = entry.opData;
  }

  return upload;
};

/**
 * Downloads come from the PowerSync service; uploads go to our server's
 * `sync.upload`, never straight to Postgres (ADR 0003).
 */
export class Connector implements PowerSyncBackendConnector {
  readonly #options: ConnectorOptions;

  constructor(options: ConnectorOptions) {
    this.#options = options;
  }

  async fetchCredentials(): Promise<PowerSyncCredentials | null> {
    const token = await this.#options.fetchToken();

    return token ? { endpoint: this.#options.powersyncUrl, token } : null;
  }

  /** Rejected writes are dropped rather than retried forever; the next download restores the server's copy. */
  async uploadData(database: CommonPowerSyncDatabase): Promise<void> {
    const batch = await database.getCrudBatch(MAX_UPLOAD_OPS);

    if (!batch) {
      return;
    }

    const result = await this.#options.api.sync.upload({
      schemaVersion: SCHEMA_VERSION,
      ops: batch.crud.map(toUploadOp),
    });

    for (const rejected of result.rejected) {
      console.warn(
        `sync: the server rejected ${rejected.id}: ${rejected.reason}`
      );
    }

    await batch.complete();
  }
}
