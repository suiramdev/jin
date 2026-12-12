import { LogLevels } from "@powersync/common";
import type { PowerSyncLogger } from "@powersync/common";
import { PowerSyncDatabase } from "@powersync/react-native";

import { AppSchema } from "./schema";

/**
 * One database file per account (ADR 0003). iOS: op-sqlite through the React Native SDK.
 * `abandon` gives up on a database that has not opened: it closes it if it ever does.
 */
export const openDatabase = (accountId: string, logger: PowerSyncLogger) => {
  const database = new PowerSyncDatabase({
    schema: AppSchema,
    database: { dbFilename: `jin-${accountId}.sqlite` },
    logger,
  });

  const abandon = async () => {
    try {
      await database.close();
    } catch (error) {
      logger.log({
        level: LogLevels.error,
        message: "An abandoned database did not close",
        error,
      });
    }
  };

  return { database, abandon };
};
