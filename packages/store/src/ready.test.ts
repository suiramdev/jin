import { describe, expect, test } from "bun:test";

import { DatabaseOpenTimeoutError, waitUntilReady } from "./ready";

const opening = (ready: Promise<undefined>) => ({ waitForReady: () => ready });

describe("waitUntilReady", () => {
  test("resolves when the database is ready", async () => {
    await expect(
      waitUntilReady(opening(Promise.resolve(undefined)), 60_000)
    ).resolves.toBeUndefined();
  });

  test("rejects with the open's own error", async () => {
    const refused = new Error("OPFS is not available");

    await expect(
      waitUntilReady(opening(Promise.reject(refused)), 60_000)
    ).rejects.toBe(refused);
  });

  test("rejects when the open never settles", async () => {
    const { promise: never } = Promise.withResolvers<undefined>();

    await expect(waitUntilReady(opening(never), 1)).rejects.toBeInstanceOf(
      DatabaseOpenTimeoutError
    );
  });
});
