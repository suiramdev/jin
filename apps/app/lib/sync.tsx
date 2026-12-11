import { Connector } from "@jin/store/connector";
import { openDatabase } from "@jin/store/database";
import { waitUntilReady } from "@jin/store/ready";
import { PowerSyncContext } from "@powersync/react";
import { useCallback, useEffect, useState } from "react";
import type { ComponentType, ReactNode } from "react";

import { api } from "./api";
import { fetchPowerSyncToken } from "./auth-client";
import { powersyncUrl } from "./env";

const OPEN_TIMEOUT_MS = 15_000;

type Opened = { accountId: string; attempt: number } & (
  | { kind: "ready"; database: ReturnType<typeof openDatabase> }
  | { kind: "failed" }
);

/**
 * Opens this account's database and keeps it syncing for as long as the account is signed in. The
 * database opens in an effect, not during render: `opening` shows until it is ready, and `failed`
 * when it errors or does not open within 15 s, with a retry that opens it again. Signing out keeps
 * the account's database, and its upload queue, on the device (ADR 0003). The sync stream is
 * stopped before the database closes, so a session revoked mid-sync never leaves the sync worker
 * talking to a closed database. In development the database is on `globalThis.jinPowerSync`, so
 * the console and browser checks can read sync state.
 */
export const SyncProvider = ({
  accountId,
  opening,
  failed: Failed,
  children,
}: {
  accountId: string;
  opening: ReactNode;
  failed: ComponentType<{ onRetry: () => void }>;
  children: ReactNode;
}) => {
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<Opened | null>(null);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    const database = openDatabase(accountId);

    const connector = new Connector({
      upload: api.sync.upload,
      powersyncUrl,
      fetchToken: fetchPowerSyncToken,
    });

    if (__DEV__) {
      Object.assign(globalThis, { jinPowerSync: database });
    }

    const closing = new AbortController();

    const showWhenReady = async () => {
      try {
        await waitUntilReady(database, OPEN_TIMEOUT_MS);

        if (!closing.signal.aborted) {
          setOpened({ accountId, attempt, kind: "ready", database });
        }
      } catch {
        if (!closing.signal.aborted) {
          setOpened({ accountId, attempt, kind: "failed" });
        }
      }
    };

    void showWhenReady();

    void database.connect(connector);

    return () => {
      closing.abort();

      void database.disconnect().then(() => database.close());
    };
  }, [accountId, attempt]);

  if (opened?.accountId !== accountId || opened.attempt !== attempt) {
    return opening;
  }

  if (opened.kind === "failed") {
    return <Failed onRetry={retry} />;
  }

  return (
    <PowerSyncContext value={opened.database}>{children}</PowerSyncContext>
  );
};
