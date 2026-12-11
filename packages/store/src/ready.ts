/** A database still opening has not answered within the timeout. */
export class DatabaseOpenTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`The local database did not open within ${timeoutMs} ms.`);

    this.name = "DatabaseOpenTimeoutError";
  }
}

interface Opening {
  waitForReady: () => Promise<void>;
}

const rejectAfter = (timeoutMs: number, settled: AbortSignal) => {
  const { promise, reject } = Promise.withResolvers<never>();

  const timer = setTimeout(
    () => reject(new DatabaseOpenTimeoutError(timeoutMs)),
    timeoutMs
  );

  settled.addEventListener("abort", () => clearTimeout(timer));

  return promise;
};

/**
 * Resolves once the database is ready. Rejects with the open's own error, or with
 * `DatabaseOpenTimeoutError` after `timeoutMs`: when PowerSync's worker cannot load (OPFS refused,
 * private browsing, a full disk), `waitForReady()` never settles on its own.
 */
export const waitUntilReady = async (database: Opening, timeoutMs: number) => {
  const settled = new AbortController();

  try {
    await Promise.race([
      database.waitForReady(),
      rejectAfter(timeoutMs, settled.signal),
    ]);
  } finally {
    settled.abort();
  }
};
