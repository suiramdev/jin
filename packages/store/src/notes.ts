import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { Temporal } from "temporal-polyfill";
import { uuidv7 } from "uuidv7";

/** Newest first. Timestamps have a fixed width, so text order is time order. */
export const NOTES_QUERY = "SELECT * FROM notes ORDER BY created_at DESC";

/** Writes go through PowerSync, so they queue for upload while offline. */
export const addNote = async (
  db: AbstractPowerSyncDatabase,
  userId: string,
  body: string
) => {
  const id = uuidv7();

  const createdAt = Temporal.Now.instant().toString({
    fractionalSecondDigits: 3,
  });

  await db.execute(
    "INSERT INTO notes (id, user_id, body, created_at) VALUES (?, ?, ?, ?)",
    [id, userId, body, createdAt]
  );

  return id;
};
