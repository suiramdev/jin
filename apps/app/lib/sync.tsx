import { createConsoleLogger, LogLevels } from "@powersync/common";
import type {
  CommonPowerSyncDatabase,
  PowerSyncLogger,
} from "@powersync/common";
import { PowerSyncContext } from "@powersync/react";
import { useEffect, useState } from "react";
import type { ComponentType, ReactNode } from "react";

const OPEN_TIMEOUT_MS = 15_000;

const consoleLogger = createConsoleLogger();

type Outcome =
  | { status: "ready"; database: CommonPowerSyncDatabase }
  | { status: "stalled" }
  | { status: "broken" };

type Settled = { accountId: string; generation: number } & Outcome;

const settle =
  (accountId: string, generation: number, outcome: Outcome | null) =>
  (settled: Settled | null) => {
    const unchanged =
      settled?.accountId === accountId &&
      settled.generation === generation &&
      (settled.status !== "stalled" || outcome?.status === "stalled");

    if (unchanged) {
      return settled;
    }

    return outcome && { accountId, generation, ...outcome };
  };

/**
 * Opens this account's database with `open` and keeps it syncing for as long as the account is signed in. The
 * database opens in an effect, not during render: `opening` shows until it is ready, and `failed`
 * when it errors, logs an error or does not open within 15 s. A database that opens after that
 * still lets the learner in. Try again reopens a database whose open failed, and waits again on one
 * still opening: PowerSync cannot close a database before it is ready, so a new one would leave the
 * hung worker behind. Signing out keeps the account's database, and its upload queue, on the device
 * (ADR 0003). The sync stream is stopped before the database closes, so a session revoked mid-sync
 * never leaves the sync worker talking to a closed database. In development the database is on
 * `globalThis.jinPowerSync`, so the console and browser checks can read sync state.
 */
export const SyncProvider = ({
  accountId,
  open,
  opening,
  failed: Failed,
  children,
}: {
  accountId: string;
  open: (accountId: string, logger: PowerSyncLogger) => CommonPowerSyncDatabase;
  opening: ReactNode;
  failed: ComponentType<{ onRetry: () => void }>;
  children: ReactNode;
}) => {
  const [generation, setGeneration] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);

  const current =
    settled?.accountId === accountId && settled.generation === generation
      ? settled
      : null;

  const waiting = current === null;

  useEffect(() => {
    const closing = new AbortController();

    const move = (outcome: Outcome) => {
      if (!closing.signal.aborted) {
        setSettled(settle(accountId, generation, outcome));
      }
    };

    const logger: PowerSyncLogger = {
      log: (record) => {
        consoleLogger.log(record);

        if (record.level >= LogLevels.error) {
          move({ status: "stalled" });
        }
      },
    };

    const database = open(accountId, logger);

    if (__DEV__) {
      Object.assign(globalThis, { jinPowerSync: database });
    }

    const showWhenReady = async () => {
      try {
        await database.waitForReady();

        move({ status: "ready", database });
      } catch (error) {
        logger.log({
          level: LogLevels.error,
          message: "The local database did not open",
          error,
        });

        move({ status: "broken" });
      }
    };

    void showWhenReady();

    const close = async () => {
      try {
        await database.disconnect();

        await database.close();
      } catch (error) {
        logger.log({
          level: LogLevels.error,
          message: "The local database did not close",
          error,
        });
      }
    };

    return () => {
      closing.abort();

      void close();
    };
  }, [accountId, generation, open]);

  useEffect(() => {
    if (!waiting) {
      return;
    }

    const timer = setTimeout(
      () => setSettled(settle(accountId, generation, { status: "stalled" })),
      OPEN_TIMEOUT_MS
    );

    return () => clearTimeout(timer);
  }, [waiting, accountId, generation]);

  const retry = () => {
    if (current?.status === "broken") {
      setGeneration((count) => count + 1);
    } else {
      setSettled(settle(accountId, generation, null));
    }
  };

  if (current?.status === "ready") {
    return (
      <PowerSyncContext value={current.database}>{children}</PowerSyncContext>
    );
  }

  if (current) {
    return <Failed onRetry={retry} />;
  }

  return opening;
};
