import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { Temporal } from "temporal-polyfill";
import { uuidv7 } from "uuidv7";

import { insertRow } from "./write";

/** Newest first. Timestamps have a fixed width, so text order is time order. */
export const NOTES_QUERY = "SELECT * FROM notes ORDER BY created_at DESC";

/** Writes go through PowerSync, so they queue for upload while offline. */
export const addNote = async (
  db: AbstractPowerSyncDatabase,
  userId: string,
  body: string
) => {
  const id = uuidv7();

  await insertRow(db, "notes", id, {
    user_id: userId,
    body,
    created_at: Temporal.Now.instant().toString({ fractionalSecondDigits: 3 }),
  });

  return id;
};
