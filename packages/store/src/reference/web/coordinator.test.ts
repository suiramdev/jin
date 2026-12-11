import { describe, expect, test } from "bun:test";

import { ReferenceCoordinator } from "./coordinator";
import type {
  ChannelLike,
  CoordinatorOptions,
  LockManagerLike,
  OpenedDb,
} from "./coordinator";
import { ReferenceQueryError } from "./errors";
import type { PeerMessage } from "./protocol";

type Listener = (event: { data: PeerMessage }) => void;

const memoryLocks = () => {
  const held = new Map<string, Promise<void>>();

  return {
    request: (name, task) => {
      const previous = held.get(name) ?? Promise.resolve();
      const run = previous.then(task);

      held.set(
        name,
        run.catch(() => {})
      );

      return run;
    },
  } satisfies LockManagerLike;
};

const memoryBus = () => {
  const endpoints = new Set<Set<Listener>>();

  const channel = () => {
    const listeners = new Set<Listener>();

    endpoints.add(listeners);

    return {
      postMessage: (message) => {
        for (const other of endpoints) {
          if (other !== listeners) {
            queueMicrotask(() => {
              for (const listener of other) {
                listener({ data: structuredClone(message) });
              }
            });
          }
        }
      },
      addEventListener: (_type, listener) => {
        listeners.add(listener);
      },
      removeEventListener: (_type, listener) => {
        listeners.delete(listener);
      },
    } satisfies ChannelLike;
  };

  return { channel };
};

const memoryDb = (owner: string, log: string[]) =>
  ({
    query: (sql) => {
      log.push(`${owner}:${sql}`);

      if (sql === "FAIL") {
        throw new Error("no such table: nope");
      }

      return [{ owner, sql }];
    },
    close: () => {
      log.push(`${owner}:close`);
    },
  }) satisfies OpenedDb;

const ownerThatNeverAnswers = () => {
  const received = Promise.withResolvers<string>();

  const db = {
    query: (sql) => {
      received.resolve(sql);

      return Promise.withResolvers<[]>().promise;
    },
    close: () => {
      received.reject(new Error("closed before a query arrived"));
    },
  } satisfies OpenedDb;

  return { db, received: received.promise };
};

const setup = () => {
  const locks = memoryLocks();
  const bus = memoryBus();
  const log: string[] = [];

  const make = (name: string, overrides: Partial<CoordinatorOptions>) =>
    new ReferenceCoordinator({
      locks,
      channel: bus.channel(),
      open: () => Promise.resolve(memoryDb(name, log)),
      instanceId: name,
      requestTimeoutMs: 50,
      maxAttempts: 4,
      openRetryDelayMs: 1,
      ...overrides,
    });

  return { log, make };
};

describe("ReferenceCoordinator", () => {
  test("the first instance takes the lock and queries locally", async () => {
    const { make } = setup();
    const a = make("a", {});

    await a.start();

    expect(a.role).toBe("owner");

    expect(await a.query("SELECT 1", [])).toEqual([
      { owner: "a", sql: "SELECT 1" },
    ]);
  });

  test("a second instance waits on the lock and forwards to the owner", async () => {
    const { make } = setup();
    const a = make("a", {});
    const b = make("b", {});

    await a.start();

    void b.start();

    expect(b.role).toBe("peer");

    const [first, second] = await Promise.all([
      b.query("SELECT 1", []),
      b.query("SELECT 2", []),
    ]);

    expect(first).toEqual([{ owner: "a", sql: "SELECT 1" }]);
    expect(second).toEqual([{ owner: "a", sql: "SELECT 2" }]);
  });

  test("a SQL error from the owner reaches the caller without a retry", async () => {
    const { log, make } = setup();
    const a = make("a", {});
    const b = make("b", {});

    await a.start();

    void b.start();

    await expect(b.query("FAIL", [])).rejects.toMatchObject({ reason: "sql" });

    expect(log.filter((line) => line === "a:FAIL")).toHaveLength(1);
  });

  test("a query in flight when the owner closes is retried and answered by the next owner", async () => {
    const { make } = setup();
    const silent = ownerThatNeverAnswers();
    const a = make("a", { open: () => Promise.resolve(silent.db) });
    const b = make("b", {});
    const c = make("c", {});

    await a.start();

    const bOwns = b.start();

    void c.start();

    const pending = c.query("SELECT 'during handover'", []);

    expect(await silent.received).toBe("SELECT 'during handover'");

    await a.close();

    await bOwns;

    expect(b.role).toBe("owner");

    expect(await pending).toEqual([
      { owner: "b", sql: "SELECT 'during handover'" },
    ]);
  });

  test("a waiting query runs locally when its own instance becomes the owner", async () => {
    const { make } = setup();
    const silent = ownerThatNeverAnswers();
    const a = make("a", { open: () => Promise.resolve(silent.db) });
    const b = make("b", {});

    await a.start();

    const bOwns = b.start();
    const pending = b.query("SELECT 'mine'", []);

    expect(await silent.received).toBe("SELECT 'mine'");

    await a.close();

    await bOwns;

    expect(await pending).toEqual([{ owner: "b", sql: "SELECT 'mine'" }]);
  });

  test("a late answer to an earlier attempt is ignored", async () => {
    const { make } = setup();
    const secondAttempt = Promise.withResolvers<undefined>();
    let calls = 0;

    const firstAnswerArrivesLate = {
      query: async (sql) => {
        calls += 1;

        const attempt = calls;

        if (attempt === 1) {
          await secondAttempt.promise;
        } else {
          secondAttempt.resolve(undefined);
        }

        return [{ attempt, sql }];
      },
      close: () => {
        secondAttempt.resolve(undefined);
      },
    } satisfies OpenedDb;

    const a = make("a", {
      open: () => Promise.resolve(firstAnswerArrivesLate),
    });

    const b = make("b", {});

    await a.start();

    void b.start();

    expect(await b.query("SELECT 1", [])).toEqual([
      { attempt: 2, sql: "SELECT 1" },
    ]);
  });

  test("with no owner answering, a query fails after the last attempt", async () => {
    const { make } = setup();
    const silent = ownerThatNeverAnswers();
    const a = make("a", { open: () => Promise.resolve(silent.db) });
    const b = make("b", {});

    await a.start();

    void b.start();

    const failure = await b.query("SELECT 1", []).catch((error) => error);

    expect(failure).toBeInstanceOf(ReferenceQueryError);

    expect(failure).toMatchObject({ reason: "timeout" });

    expect(failure.message).toContain("after 4 attempts");
  });

  test("opening is retried while the previous owner's handles are still held", async () => {
    const { log, make } = setup();
    let tries = 0;

    const a = make("a", {
      open: () => {
        tries += 1;

        if (tries < 3) {
          return Promise.reject(
            new Error("NoModificationAllowedError: access handle is taken")
          );
        }

        return Promise.resolve(memoryDb("a", log));
      },
    });

    await a.start();

    expect(tries).toBe(3);

    expect(await a.query("SELECT 1", [])).toEqual([
      { owner: "a", sql: "SELECT 1" },
    ]);
  });

  test("after every try to open fails, the instance queues for the lock again", async () => {
    const { log, make } = setup();
    let tries = 0;

    const a = make("a", {
      openAttempts: 2,
      open: () => {
        tries += 1;

        if (tries <= 2) {
          return Promise.reject(
            new Error("NoModificationAllowedError: access handle is taken")
          );
        }

        return Promise.resolve(memoryDb("a", log));
      },
    });

    await a.start();

    expect(tries).toBe(3);

    expect(a.role).toBe("owner");
  });

  test("closing releases the lock and the database", async () => {
    const { log, make } = setup();
    const a = make("a", {});
    const b = make("b", {});

    await a.start();

    const bOwns = b.start();

    await a.close();

    await bOwns;

    expect(log).toContain("a:close");

    expect(b.role).toBe("owner");
  });
});
