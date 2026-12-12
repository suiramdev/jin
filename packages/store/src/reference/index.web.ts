import { assertFts5 } from "./port";
import type { ReferenceDb, Row } from "./port";
import type { TabRequest, TabResponse } from "./web/protocol";

const WORKER_URL = "/reference/worker.js";

type WithoutId<Request> = Request extends unknown ? Omit<Request, "id"> : never;

const waiters = new Map<number, (response: TabResponse) => void>();
let worker: Worker | null = null;
let nextId = 0;

const hasRows = (
  response: TabResponse
): response is Extract<TabResponse, { rows: Row[] }> => "rows" in response;

const hasStatus = (
  response: TabResponse
): response is Extract<TabResponse, { status: { role: string } }> =>
  "status" in response;

const referenceWorker = () => {
  if (worker) {
    return worker;
  }

  const started = new Worker(WORKER_URL, {
    type: "module",
    name: "jin-reference",
  });

  started.addEventListener(
    "message",
    ({ data: response }: MessageEvent<TabResponse>) => {
      waiters.get(response.id)?.(response);

      waiters.delete(response.id);
    }
  );

  worker = started;

  return started;
};

const call = (request: WithoutId<TabRequest>) => {
  const target = referenceWorker();
  const answered = Promise.withResolvers<TabResponse>();

  nextId += 1;

  waiters.set(nextId, answered.resolve);

  // SAFETY: a request without its id, given back an id, is a TabRequest; TypeScript cannot see through the distributive Omit.
  const withId = { ...request, id: nextId } as TabRequest;

  target.postMessage(withId, []);

  return answered.promise;
};

const openWorker = async () => {
  const db = {
    query: async (sql, params) => {
      const response = await call({ type: "query", sql, params });

      if (!response.ok) {
        throw new Error(response.message);
      }

      return hasRows(response) ? response.rows : [];
    },
  } satisfies ReferenceDb;

  await assertFts5(db);

  return db;
};

let opening: Promise<ReferenceDb> | null = null;

const openOnce = async () => {
  try {
    return await openWorker();
  } catch (error) {
    opening = null;

    throw error;
  }
};

/**
 * Web: the official SQLite WASM build on opfs-sahpool, in a worker. One tab owns the file; the
 * others forward queries to it (see web/coordinator.ts).
 */
export const openReferenceDb = () => {
  opening ??= openOnce();

  return opening;
};

/** Which tab owns the reference database: this one, another one, or none yet. */
export const referenceRole = async () => {
  const response = await call({ type: "status" });

  return response.ok && hasStatus(response) ? response.status.role : "peer";
};
