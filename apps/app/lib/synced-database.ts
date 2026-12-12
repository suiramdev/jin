import { Connector } from "@jin/store/connector";
import { openDatabase } from "@jin/store/database";
import { LogLevels } from "@powersync/common";
import type { PowerSyncLogger } from "@powersync/common";

import { api } from "./api";
import { fetchPowerSyncToken } from "./auth-client";
import { powersyncUrl } from "./env";

/** Opens this account's database and starts syncing it, uploads through `sync.upload`. */
export const openSyncedDatabase = (
  accountId: string,
  logger: PowerSyncLogger
) => {
  const opening = openDatabase(accountId, logger);

  const connector = new Connector({
    upload: api.sync.upload,
    powersyncUrl,
    fetchToken: fetchPowerSyncToken,
  });

  const connect = async () => {
    try {
      await opening.database.connect(connector);
    } catch (error) {
      logger.log({
        level: LogLevels.error,
        message: "Sync did not connect",
        error,
      });
    }
  };

  void connect();

  return opening;
};
