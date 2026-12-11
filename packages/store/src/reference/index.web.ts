import { assertFts5 } from "./port";
import type { ReferenceDb, Row } from "./port";
import type { ReferenceRole, TabRequest, TabResponse } from "./web/protocol";

export type { ReferenceRole } from "./web/protocol";

export { MissingFts5Error, assertFts5, compileOptions } from "./port";
export type { ReferenceDb, Row } from "./port";

/** Built by `bun run build:worker` in packages/store. */
const WORKER_URL = "/reference/worker.js";

type Waiter = (response: TabResponse) => void;

let worker: Worker | null = null;
const waiters = new Map<number, Waiter>();
let nextId = 0;

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

const hasRows = (
  response: TabResponse
): response is Extract<TabResponse, { rows: Row[] }> => "rows" in response;

const hasStatus = (
  response: TabResponse
): response is Extract<TabResponse, { status: unknown }> =>
  "status" in response;

const call = (request: WithoutId<TabRequest>) => {
  if (!worker) {
    worker = new Worker(WORKER_URL, { type: "module", name: "jin-reference" });
    worker.addEventListener(
      "message",
      ({ data }: MessageEvent<TabResponse>) => {
        waiters.get(data.id)?.(data);
        waiters.delete(data.id);
      }
    );
  }

  nextId += 1;
  const id = nextId;
  const target = worker;

  return new Promise<TabResponse>((resolve) => {
    waiters.set(id, resolve);
    // SAFETY: a request without its id, given back an id, is a TabRequest; TypeScript cannot see through the distributive Omit.
    target.postMessage({ ...request, id } as TabRequest);
  });
};

/**
 * Web: the official SQLite WASM build on opfs-sahpool, in a worker. One tab owns
 * the file; the others forward queries to it (see web/coordinator.ts).
 */
export const openReferenceDb = async (): Promise<ReferenceDb> => {
  const db: ReferenceDb = {
    query: async (sql, params = []) => {
      const response = await call({ type: "query", sql, params });

      if (!response.ok) {
        throw new Error(response.message);
      }

      return hasRows(response) ? response.rows : [];
    },
  };

  await assertFts5(db);

  return db;
};

export const referenceRole = async (): Promise<ReferenceRole | "native"> => {
  const response = await call({ type: "status" });

  return response.ok && hasStatus(response) ? response.status.role : "peer";
};
