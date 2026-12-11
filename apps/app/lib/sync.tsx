import { Connector } from "@jin/store/connector";
import { openDatabase } from "@jin/store/database";
import { PowerSyncContext } from "@powersync/react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { api } from "./api";
import { fetchPowerSyncToken } from "./auth-client";
import { powersyncUrl } from "./env";

/**
 * Opens this account's database and keeps it syncing for as long as the account is signed in. The
 * database opens in an effect, not during render, and children render once it is ready. Signing out
 * keeps the account's database, and its upload queue, on the device (ADR 0003). The
 * sync stream is stopped before the database closes, so a session revoked mid-sync never leaves
 * the sync worker talking to a closed database. In development the database is on
 * `globalThis.jinPowerSync`, so the console and browser checks can read sync state.
 */
export const SyncProvider = ({
  accountId,
  children,
}: {
  accountId: string;
  children: ReactNode;
}) => {
  const [opened, setOpened] = useState<{
    accountId: string;
    database: ReturnType<typeof openDatabase>;
  } | null>(null);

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
      await database.waitForReady();

      if (!closing.signal.aborted) {
        setOpened({ accountId, database });
      }
    };

    void showWhenReady();

    void database.connect(connector);

    return () => {
      closing.abort();

      void database.disconnect().then(() => database.close());
    };
  }, [accountId]);

  if (opened?.accountId !== accountId) {
    return null;
  }

  return (
    <PowerSyncContext value={opened.database}>{children}</PowerSyncContext>
  );
};
