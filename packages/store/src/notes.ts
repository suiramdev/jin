import type { AbstractPowerSyncDatabase } from "@powersync/common";
import { wrapPowerSyncWithDrizzle } from "@powersync/drizzle-driver";
import { desc } from "drizzle-orm";
import { uuidv7 } from "uuidv7";

import { drizzleSchema, notes } from "./schema";

export const toDrizzle = (database: AbstractPowerSyncDatabase) =>
  wrapPowerSyncWithDrizzle(database, { schema: drizzleSchema });

export type Drizzle = ReturnType<typeof toDrizzle>;

/** Writes go through PowerSync's write transactions, so they queue for upload offline. */
export const addNote = async (db: Drizzle, userId: string, body: string) => {
  const id = uuidv7();
  await db.insert(notes).values({
    id,
    user_id: userId,
    body,
    created_at: new Date().toISOString(),
  });

  return id;
};

export const notesQuery = (db: Drizzle) =>
  db.select().from(notes).orderBy(desc(notes.created_at));
