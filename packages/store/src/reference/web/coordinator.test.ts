import { describe, expect, test } from "bun:test";

import {
  ReferenceCoordinator,
  ReferenceQueryError,
  ReferenceTimeoutError,
} from "./coordinator";
import type { ChannelLike, LockManagerLike, OpenedDb } from "./coordinator";
import type { PeerMessage } from "./protocol";

const ignore = () => {};

/** Web Locks, in memory: one holder per name, waiters served in order. */
class FakeLocks implements LockManagerLike {
  readonly #held = new Map<string, Promise<void>>();

  request(name: string, task: () => Promise<void>) {
    const previous = this.#held.get(name) ?? Promise.resolve();
    const run = previous.then(task).catch(ignore);
    this.#held.set(name, run);

    return run;
  }
}

type Listener = (event: { data: PeerMessage }) => void;

/** BroadcastChannel, in memory: async delivery to every other endpoint, never to the sender. */
class FakeChannel implements ChannelLike {
  readonly listeners = new Set<Listener>();
  readonly #bus: FakeBus;

  constructor(bus: FakeBus) {
    this.#bus = bus;
  }

  postMessage(message: PeerMessage) {
    for (const endpoint of this.#bus.endpoints) {
      if (endpoint !== this) {
        setTimeout(() => {
          for (const listener of endpoint.listeners) {
            listener({ data: structuredClone(message) });
          }
        }, 0);
      }
    }
  }

  addEventListener(_type: "message", listener: Listener) {
    this.listeners.add(listener);
  }

  removeEventListener(_type: "message", listener: Listener) {
    this.listeners.delete(listener);
  }
}

class FakeBus {
  readonly endpoints = new Set<FakeChannel>();
  dropQueriesTo = new Set<string>();

  channel() {
    const channel = new FakeChannel(this);
    this.endpoints.add(channel);

    return channel;
  }
}

/** A database that answers `SELECT '<tag>'`-style queries with the opener's name. */
const fakeDb = (owner: string, log: string[] = []): OpenedDb => ({
  query: (sql) => {
    log.push(`${owner}:${sql}`);

    if (sql === "FAIL") {
      throw new Error("no such table: nope");
    }

    return [{ owner, sql }];
  },
  close: () => log.push(`${owner}:close`),
});

/** An owner that goes away before answering. */
const ownerThatNeverAnswers = (): OpenedDb => ({
  query: () => new Promise(() => {}),
  close: () => {},
});

const setup = () => {
  const locks = new FakeLocks();
  const bus = new FakeBus();
  const make = (
    name: string,
    open: () => Promise<OpenedDb> = () => Promise.resolve(fakeDb(name)),
    extra: Partial<ConstructorParameters<typeof ReferenceCoordinator>[0]> = {}
  ) =>
    new ReferenceCoordinator({
      locks,
      channel: bus.channel(),
      open,
      instanceId: name,
      requestTimeoutMs: 50,
      maxAttempts: 4,
      openRetryDelayMs: 1,
      ...extra,
    });

  return { bus, locks, make };
};

describe("ReferenceCoordinator", () => {
  test("the first instance takes the lock and queries locally", async () => {
    const { make } = setup();
    const a = make("a");
    await a.start();

    expect(a.role).toBe("owner");
    expect(await a.query("SELECT 1")).toEqual([
      { owner: "a", sql: "SELECT 1" },
    ]);
  });

  test("a second instance waits on the lock and forwards to the owner", async () => {
    const { make } = setup();
    const a = make("a");
    const b = make("b");
    await a.start();
    void b.start();

    expect(b.role).toBe("peer");

    const [first, second] = await Promise.all([
      b.query("SELECT 1"),
      b.query("SELECT 2"),
    ]);

    expect(first).toEqual([{ owner: "a", sql: "SELECT 1" }]);
    expect(second).toEqual([{ owner: "a", sql: "SELECT 2" }]);
  });

  test("a SQL error from the owner reaches the caller without a retry", async () => {
    const { make } = setup();
    const log: string[] = [];
    const a = make("a", () => Promise.resolve(fakeDb("a", log)));
    const b = make("b");
    await a.start();
    void b.start();

    await expect(b.query("FAIL")).rejects.toBeInstanceOf(ReferenceQueryError);
    expect(log.filter((line) => line === "a:FAIL")).toHaveLength(1);
  });

  test("a query in flight when the owner closes is retried and answered by the next owner", async () => {
    const { make } = setup();
    const a = make("a", () => Promise.resolve(ownerThatNeverAnswers()));

    const b = make("b");
    const c = make("c");
    await a.start();
    const bOwns = b.start();
    void c.start();

    const pending = c.query("SELECT 'during handover'");
    await Bun.sleep(10);
    a.close();
    await bOwns;

    expect(b.role).toBe("owner");
    expect(await pending).toEqual([
      { owner: "b", sql: "SELECT 'during handover'" },
    ]);
  });

  test("a waiting query runs locally when its own instance becomes the owner", async () => {
    const { make } = setup();
    const a = make("a", () => Promise.resolve(ownerThatNeverAnswers()));

    const b = make("b");
    await a.start();
    const bOwns = b.start();
    const pending = b.query("SELECT 'mine'");
    await Bun.sleep(10);
    a.close();
    await bOwns;

    expect(await pending).toEqual([{ owner: "b", sql: "SELECT 'mine'" }]);
  });

  test("a late answer to an earlier attempt is ignored", async () => {
    const { make } = setup();
    let calls = 0;
    /** The first answer arrives after the requester has timed out and resent. */
    const slowFirstAnswer: OpenedDb = {
      query: async (sql) => {
        calls += 1;
        await Bun.sleep(calls === 1 ? 80 : 0);

        return [{ attempt: calls, sql }];
      },
      close: () => {},
    };

    const a = make("a", () => Promise.resolve(slowFirstAnswer));

    const b = make("b");
    await a.start();
    void b.start();

    expect(await b.query("SELECT 1")).toEqual([
      { attempt: 2, sql: "SELECT 1" },
    ]);
  });

  test("with no owner answering, a query fails after the last attempt", async () => {
    const { make } = setup();
    const a = make("a", () => Promise.resolve(ownerThatNeverAnswers()));

    const b = make("b");
    await a.start();
    void b.start();
    const started = Date.now();

    await expect(b.query("SELECT 1")).rejects.toBeInstanceOf(
      ReferenceTimeoutError
    );

    expect(Date.now() - started).toBeGreaterThanOrEqual(4 * 50 - 5);
  });

  test("opening is retried while the previous owner's handles are still held", async () => {
    const { make } = setup();
    let tries = 0;
    const a = make("a", () => {
      tries += 1;

      if (tries < 3) {
        return Promise.reject(
          new Error("NoModificationAllowedError: access handle is taken")
        );
      }

      return Promise.resolve(fakeDb("a"));
    });

    await a.start();

    expect(tries).toBe(3);
    expect(await a.query("SELECT 1")).toEqual([
      { owner: "a", sql: "SELECT 1" },
    ]);
  });

  test("closing releases the lock and the database", async () => {
    const { make } = setup();
    const log: string[] = [];
    const a = make("a", () => Promise.resolve(fakeDb("a", log)));
    const b = make("b");
    await a.start();
    const bOwns = b.start();
    a.close();
    await bOwns;
    await Bun.sleep(0);

    expect(log).toContain("a:close");
    expect(b.role).toBe("owner");
  });
});
