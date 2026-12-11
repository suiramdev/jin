import type { Row } from "../port";
import { REFERENCE_LOCK } from "./protocol";
import type { PeerMessage, ReferenceRole } from "./protocol";

/** The part of `navigator.locks` the coordinator uses. */
export interface LockManagerLike {
  request: (name: string, callback: () => Promise<void>) => Promise<void>;
}

/** The part of `BroadcastChannel` the coordinator uses. */
export interface ChannelLike {
  postMessage: (message: PeerMessage) => void;
  addEventListener: (
    type: "message",
    listener: (event: { data: PeerMessage }) => void
  ) => void;
  removeEventListener: (
    type: "message",
    listener: (event: { data: PeerMessage }) => void
  ) => void;
}

export interface OpenedDb {
  query: (sql: string, params: readonly unknown[]) => Row[] | Promise<Row[]>;
  close: () => void;
}

export interface CoordinatorOptions {
  locks: LockManagerLike;
  channel: ChannelLike;
  /** Opens the database. Throws while the previous owner still holds the OPFS handles. */
  open: () => Promise<OpenedDb>;
  instanceId?: string;
  /** How long a forwarded query waits for the owner before it is sent again. */
  requestTimeoutMs?: number;
  /** How many times a forwarded query is sent before it fails. */
  maxAttempts?: number;
  /** How many times opening is tried after taking the lock, and the wait between tries. */
  openAttempts?: number;
  openRetryDelayMs?: number;
  lockName?: string;
}

export class ReferenceTimeoutError extends Error {
  constructor(attempts: number) {
    super(`No reference database owner answered after ${attempts} attempts.`);
    this.name = "ReferenceTimeoutError";
  }
}

export class ReferenceQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReferenceQueryError";
  }
}

type Outcome = { rows: Row[]; error?: undefined } | { error: Error };

interface Pending {
  sentAt: number;
  sql: string;
  params: readonly unknown[];
  resend: () => void;
  settle: (outcome: Outcome) => void;
}

const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * opfs-sahpool can be open in one tab at a time. The worker that holds the Web
 * Lock opens the database and answers the others over a BroadcastChannel. The
 * lock is taken inside the worker, so it is released exactly when the worker,
 * and with it the OPFS handles, goes away. A forwarded query carries a request
 * id, times out, and is sent again, so a query in flight during a handover
 * reaches the next owner (or runs locally if this worker becomes the owner).
 */
export class ReferenceCoordinator {
  readonly id: string;
  readonly #options: Required<Omit<CoordinatorOptions, "instanceId">>;
  readonly #pending = new Map<string, Pending>();
  #db: Promise<OpenedDb> | null = null;
  #opened = false;
  #release: (() => void) | null = null;
  #closed = false;
  #sequence = 0;

  constructor(options: CoordinatorOptions) {
    this.id = options.instanceId ?? crypto.randomUUID();
    this.#options = {
      requestTimeoutMs: 2000,
      maxAttempts: 5,
      openAttempts: 10,
      openRetryDelayMs: 100,
      lockName: REFERENCE_LOCK,
      ...options,
    };

    this.#options.channel.addEventListener("message", this.#onMessage);
  }

  get role(): ReferenceRole {
    if (this.#db === null) {
      return "peer";
    }

    return this.#opened ? "owner" : "opening";
  }

  /**
   * Queues for the lock. Resolves once this instance is the owner, or never if it stays a peer.
   * If the database cannot be opened, the lock goes to the next tab rather than being held uselessly.
   */
  start(): Promise<void> {
    return new Promise((resolve) => {
      void this.#options.locks.request(this.#options.lockName, async () => {
        if (this.#closed) {
          return;
        }

        this.#db = this.#openWithRetry();
        const held = this.#holdLock();

        try {
          await this.#db;
          this.#opened = true;
          this.#options.channel.postMessage({
            type: "owner",
            from: this.id,
            at: Date.now(),
          });

          this.#resendPending(Number.POSITIVE_INFINITY);
          resolve();
        } catch {
          this.#db = null;

          return;
        }

        await held;
      });
    });
  }

  /** Settles when `close` releases it; the Web Lock is held until then. */
  #holdLock(): Promise<void> {
    return new Promise((resolve) => {
      this.#release = resolve;
    });
  }

  query(sql: string, params: readonly unknown[] = []): Promise<Row[]> {
    if (this.#db) {
      return this.#queryLocally(sql, params);
    }

    return this.#forward(sql, params);
  }

  /** Releases the lock and the database, as a closing tab would. */
  close() {
    this.#closed = true;
    this.#options.channel.removeEventListener("message", this.#onMessage);

    for (const pending of this.#pending.values()) {
      pending.settle({
        error: new ReferenceQueryError("The reference database was closed."),
      });
    }

    this.#pending.clear();
    const db = this.#db;
    this.#db = null;
    this.#opened = false;
    void db?.then((opened) => opened.close()).catch(() => null);
    this.#release?.();
  }

  /** Retries because the previous owner's handles may not be released yet right after a handover. */
  async #openWithRetry(): Promise<OpenedDb> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= this.#options.openAttempts; attempt += 1) {
      try {
        return await this.#options.open();
      } catch (error) {
        lastError = error;
        await sleep(this.#options.openRetryDelayMs * attempt);
      }
    }

    throw lastError;
  }

  async #queryLocally(sql: string, params: readonly unknown[]): Promise<Row[]> {
    const db = this.#db;

    if (!db) {
      return this.#forward(sql, params);
    }

    try {
      const opened = await db;

      return await opened.query(sql, params);
    } catch (error) {
      throw new ReferenceQueryError(errorMessage(error));
    }
  }

  /**
   * Sends the query to the owner with a fresh id per attempt, so a late answer to an earlier
   * attempt is ignored. Runs it locally instead if this worker became the owner while it waited.
   */
  #forward(sql: string, params: readonly unknown[]): Promise<Row[]> {
    return new Promise<Row[]>((resolve, reject) => {
      let attempts = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let requestId = "";

      const settle: Pending["settle"] = (outcome) => {
        clearTimeout(timer);
        this.#pending.delete(requestId);

        if (outcome.error === undefined) {
          resolve(outcome.rows);
        } else {
          reject(outcome.error);
        }
      };

      const send = () => {
        this.#pending.delete(requestId);
        clearTimeout(timer);

        if (this.#closed) {
          settle({
            error: new ReferenceQueryError(
              "The reference database was closed."
            ),
          });

          return;
        }

        if (this.#db) {
          void this.#settleLocally(sql, params, settle);

          return;
        }

        if (attempts >= this.#options.maxAttempts) {
          settle({ error: new ReferenceTimeoutError(attempts) });

          return;
        }

        attempts += 1;
        requestId = `${this.id}:${(this.#sequence += 1)}`;
        this.#pending.set(requestId, {
          sentAt: Date.now(),
          sql,
          params,
          resend: send,
          settle,
        });

        this.#options.channel.postMessage({
          type: "query",
          id: requestId,
          from: this.id,
          sql,
          params,
        });

        timer = setTimeout(send, this.#options.requestTimeoutMs);
      };

      send();
    });
  }

  async #settleLocally(
    sql: string,
    params: readonly unknown[],
    settle: Pending["settle"]
  ) {
    try {
      settle({ rows: await this.#queryLocally(sql, params) });
    } catch (error) {
      // SAFETY: #queryLocally only rejects with a ReferenceQueryError or a ReferenceTimeoutError.
      settle({ error: error as Error });
    }
  }

  /**
   * Resends the requests sent before `before`; later ones already reach the current owner.
   * Iterates over a copy because a resend replaces its entry in the map.
   */
  #resendPending(before: number) {
    const snapshot = [...this.#pending.values()];

    for (const pending of snapshot) {
      if (pending.sentAt < before) {
        pending.resend();
      }
    }
  }

  /** When a new owner is ready, what may have gone to the old one is resent now, not at its timeout. */
  readonly #onMessage = ({ data }: { data: PeerMessage }) => {
    switch (data.type) {
      case "query": {
        if (this.#db) {
          void this.#answer(data);
        }

        return;
      }
      case "result": {
        if (data.to === this.id) {
          this.#pending.get(data.id)?.settle({ rows: data.rows });
        }

        return;
      }
      case "error": {
        if (data.to === this.id) {
          this.#pending
            .get(data.id)
            ?.settle({ error: new ReferenceQueryError(data.message) });
        }

        return;
      }
      case "owner": {
        this.#resendPending(data.at);

        break;
      }
      default:
    }
  };

  async #answer(request: Extract<PeerMessage, { type: "query" }>) {
    try {
      const rows = await this.#queryLocally(request.sql, request.params);
      this.#options.channel.postMessage({
        type: "result",
        id: request.id,
        to: request.from,
        rows,
      });
    } catch (error) {
      this.#options.channel.postMessage({
        type: "error",
        id: request.id,
        to: request.from,
        message: errorMessage(error),
      });
    }
  }
}
