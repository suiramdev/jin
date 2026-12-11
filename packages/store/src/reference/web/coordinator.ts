import type { Row } from "../port";
import { ReferenceQueryError, messageOf } from "./errors";
import { REFERENCE_LOCK } from "./protocol";
import type { PeerMessage, ReferenceRole } from "./protocol";

/** The part of `navigator.locks` the coordinator uses. */
export interface LockManagerLike {
  request: (name: string, callback: () => Promise<void>) => Promise<void>;
}

/**
 * The part of `BroadcastChannel` the coordinator uses. Messages are structured-cloned, never
 * transferred, so every call passes an empty transfer list.
 */
export interface ChannelLike {
  postMessage: (message: PeerMessage, transfer: Transferable[]) => void;
  addEventListener: (
    type: "message",
    listener: (event: { data: PeerMessage }) => void
  ) => void;
  removeEventListener: (
    type: "message",
    listener: (event: { data: PeerMessage }) => void
  ) => void;
}

/** A database opened by the owner. */
export interface OpenedDb {
  query: (sql: string, params: readonly unknown[]) => Row[] | Promise<Row[]>;
  close: () => void;
}

/** Everything the coordinator talks to, injectable so tests run it in memory. */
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
  /** How many times opening is tried after taking the lock. */
  openAttempts?: number;
  /** The wait before the second try to open; it grows linearly after that. */
  openRetryDelayMs?: number;
  lockName?: string;
}

type Outcome =
  | { rows: Row[]; error?: undefined }
  | { error: ReferenceQueryError };

interface Pending {
  sentAt: number;
  resend: () => void;
  settle: (outcome: Outcome) => void;
}

const closedError = () =>
  new ReferenceQueryError("closed", "The reference database was closed.");

const delay = (ms: number) => {
  const { promise, resolve } = Promise.withResolvers<undefined>();

  setTimeout(resolve, ms);

  return promise;
};

const asQueryError = (cause: unknown) =>
  cause instanceof ReferenceQueryError
    ? cause
    : new ReferenceQueryError("sql", messageOf(cause));

/**
 * opfs-sahpool can be open in one tab at a time. The worker that holds the Web Lock opens the
 * database and answers the others over a BroadcastChannel. The lock is taken inside the worker, so
 * it is released exactly when the worker, and with it the OPFS handles, goes away. A forwarded
 * query carries a request id, times out, and is sent again, so a query in flight during a handover
 * reaches the next owner, or runs locally if this worker becomes the owner.
 */
export class ReferenceCoordinator {
  readonly id: string;
  readonly #options: Required<Omit<CoordinatorOptions, "instanceId">>;
  readonly #pending = new Map<string, Pending>();
  readonly #released = Promise.withResolvers<undefined>();
  #db: Promise<OpenedDb> | null = null;
  #opened = false;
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

  get role() {
    const roles = {
      closed: "peer",
      opening: "opening",
      open: "owner",
    } as const satisfies Record<string, ReferenceRole>;

    if (this.#db === null) {
      return roles.closed;
    }

    return this.#opened ? roles.open : roles.opening;
  }

  /**
   * Queues for the lock. Resolves once this instance is the owner, or never if it stays a peer. If
   * the database cannot be opened, the lock goes to the next tab rather than being held uselessly,
   * and this instance queues for it again behind that tab.
   */
  start() {
    const owned = Promise.withResolvers<undefined>();

    this.#queueForLock(owned.resolve);

    return owned.promise;
  }

  #queueForLock(becameOwner: (value: undefined) => void) {
    void this.#options.locks.request(this.#options.lockName, async () => {
      if (this.#closed) {
        return;
      }

      this.#db = this.#openWithRetry();

      try {
        await this.#db;
      } catch {
        this.#db = null;

        this.#queueForLock(becameOwner);

        return;
      }

      this.#opened = true;

      this.#options.channel.postMessage(
        { type: "owner", from: this.id, at: Date.now() },
        []
      );

      this.#resendPending(Number.POSITIVE_INFINITY);

      becameOwner(undefined);

      await this.#released.promise;
    });
  }

  query(sql: string, params: readonly unknown[]) {
    if (this.#db) {
      return this.#queryLocally(sql, params);
    }

    return this.#forward(sql, params);
  }

  /** Releases the lock and the database, as a closing tab would. */
  async close() {
    this.#closed = true;

    this.#options.channel.removeEventListener("message", this.#onMessage);

    for (const pending of this.#pending.values()) {
      pending.settle({ error: closedError() });
    }

    this.#pending.clear();

    const db = this.#db;

    this.#db = null;
    this.#opened = false;

    this.#released.resolve(undefined);

    if (db) {
      const opened = await db;

      opened.close();
    }
  }

  #openWithRetry() {
    const { open, openAttempts, openRetryDelayMs } = this.#options;
    let attempt = open();

    for (let retry = 1; retry < openAttempts; retry += 1) {
      attempt = attempt.catch(async () => {
        await delay(openRetryDelayMs * retry);

        return open();
      });
    }

    return attempt;
  }

  async #queryLocally(sql: string, params: readonly unknown[]) {
    const db = this.#db;

    if (!db) {
      return this.#forward(sql, params);
    }

    const opened = await db;

    try {
      return await opened.query(sql, params);
    } catch (error) {
      throw asQueryError(error);
    }
  }

  async #settleLocally(
    sql: string,
    params: readonly unknown[],
    settle: Pending["settle"]
  ) {
    try {
      settle({ rows: await this.#queryLocally(sql, params) });
    } catch (error) {
      settle({ error: asQueryError(error) });
    }
  }

  #forward(sql: string, params: readonly unknown[]) {
    const answered = Promise.withResolvers<Row[]>();
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let requestId = "";

    const settle = (outcome: Outcome) => {
      clearTimeout(timer);

      this.#pending.delete(requestId);

      if (outcome.error === undefined) {
        answered.resolve(outcome.rows);
      } else {
        answered.reject(outcome.error);
      }
    };

    const send = () => {
      this.#pending.delete(requestId);

      clearTimeout(timer);

      if (this.#closed) {
        settle({ error: closedError() });

        return;
      }

      if (this.#db) {
        void this.#settleLocally(sql, params, settle);

        return;
      }

      if (attempts >= this.#options.maxAttempts) {
        settle({
          error: new ReferenceQueryError(
            "timeout",
            `No reference database owner answered after ${attempts} attempts.`
          ),
        });

        return;
      }

      attempts += 1;

      this.#sequence += 1;

      requestId = `${this.id}:${this.#sequence}`;

      this.#pending.set(requestId, {
        sentAt: Date.now(),
        resend: send,
        settle,
      });

      this.#options.channel.postMessage(
        { type: "query", id: requestId, from: this.id, sql, params },
        []
      );

      timer = setTimeout(send, this.#options.requestTimeoutMs);
    };

    send();

    return answered.promise;
  }

  #resendPending(before: number) {
    const sentBefore = [...this.#pending.values()].filter(
      (pending) => pending.sentAt < before
    );

    for (const pending of sentBefore) {
      pending.resend();
    }
  }

  readonly #onMessage = ({ data: message }: { data: PeerMessage }) => {
    switch (message.type) {
      case "query": {
        if (this.#db) {
          void this.#answer(message);
        }

        return;
      }
      case "result": {
        if (message.to === this.id) {
          this.#pending.get(message.id)?.settle({ rows: message.rows });
        }

        return;
      }
      case "error": {
        if (message.to === this.id) {
          this.#pending.get(message.id)?.settle({
            error: new ReferenceQueryError("sql", message.message),
          });
        }

        return;
      }
      case "owner": {
        this.#resendPending(message.at);

        break;
      }
      default:
    }
  };

  async #answer(request: Extract<PeerMessage, { type: "query" }>) {
    const { id, from: to } = request;

    try {
      const rows = await this.#queryLocally(request.sql, request.params);

      this.#options.channel.postMessage({ type: "result", id, to, rows }, []);
    } catch (error) {
      this.#options.channel.postMessage(
        { type: "error", id, to, message: messageOf(error) },
        []
      );
    }
  }
}
