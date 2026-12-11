import { Connector } from "@jin/store/connector";
import { openDatabase } from "@jin/store/database";
import { PowerSyncContext } from "@powersync/react";
import { useEffect, useMemo } from "react";
import type { ReactNode } from "react";

import { api } from "./api";
import { fetchPowerSyncToken } from "./auth-client";
import { powersyncUrl } from "./env";

/**
 * Opens this account's database and keeps it syncing for as long as the account is signed in.
 * Signing out keeps the account's database, and its upload queue, on the device (ADR 0003). The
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
  const database = useMemo(() => openDatabase(accountId), [accountId]);

  useEffect(() => {
    const connector = new Connector({
      upload: api.sync.upload,
      powersyncUrl,
      fetchToken: fetchPowerSyncToken,
    });

    if (__DEV__) {
      Object.assign(globalThis, { jinPowerSync: database });
    }

    void database.connect(connector);

    return () => {
      void database.disconnect().then(() => database.close());
    };
  }, [database]);

  return <PowerSyncContext value={database}>{children}</PowerSyncContext>;
};
