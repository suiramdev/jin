import { Connector, openDatabase, toDrizzle } from "@jin/store";
import type { Drizzle } from "@jin/store";
import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { PowerSyncContext } from "@powersync/react";
import { createContext, use, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { api } from "./api";
import { fetchPowerSyncToken } from "./auth-client";
import { powersyncUrl } from "./env";

const DrizzleContext = createContext<Drizzle | null>(null);

/**
 * Opens this account's database and keeps it syncing for as long as the account is signed in.
 * Signing out keeps the account's database, and its upload queue, on the device (ADR 0003).
 * In development the database is on `globalThis.jinPowerSync`, so the console and browser checks
 * can read sync state.
 */
export const SyncProvider = ({
  accountId,
  children,
}: {
  accountId: string;
  children: ReactNode;
}) => {
  const [database, setDatabase] = useState<{
    powersync: AbstractPowerSyncDatabase;
    drizzle: Drizzle;
  } | null>(null);

  useEffect(() => {
    const powersync: AbstractPowerSyncDatabase = openDatabase(accountId);

    const connector = new Connector({
      api,
      powersyncUrl,
      fetchToken: fetchPowerSyncToken,
    });

    setDatabase({ powersync, drizzle: toDrizzle(powersync) });

    if (__DEV__) {
      Object.assign(globalThis, { jinPowerSync: powersync });
    }

    void powersync.connect(connector);

    return () => {
      setDatabase(null);
      void powersync.close();
    };
  }, [accountId]);

  if (!database) {
    return null;
  }

  return (
    <PowerSyncContext value={database.powersync}>
      <DrizzleContext value={database.drizzle}>{children}</DrizzleContext>
    </PowerSyncContext>
  );
};

export const useDrizzle = () => {
  const drizzle = use(DrizzleContext);

  if (!drizzle) {
    throw new Error("useDrizzle needs a SyncProvider");
  }

  return drizzle;
};
