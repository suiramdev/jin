import type { PowerSyncLogger } from "@powersync/common";
import { PowerSyncDatabase } from "@powersync/react-native";

import { AppSchema } from "./schema";

/** One database file per account (ADR 0003). iOS: op-sqlite through the React Native SDK. */
export const openDatabase = (accountId: string, logger: PowerSyncLogger) =>
  new PowerSyncDatabase({
    schema: AppSchema,
    database: { dbFilename: `jin-${accountId}.sqlite` },
    logger,
  });
