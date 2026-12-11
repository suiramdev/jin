import { DrizzleAppSchema } from "@powersync/drizzle-driver";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Client copy of the synced `notes` table. PowerSync stores synced rows as JSON
 * and exposes them through views, so timestamps are ISO strings here.
 */
export const notes = sqliteTable("notes", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull(),
  body: text("body").notNull(),
  created_at: text("created_at").notNull(),
  deleted_at: text("deleted_at"),
});

export const drizzleSchema = { notes };

export const AppSchema = new DrizzleAppSchema(drizzleSchema);

export type Note = typeof notes.$inferSelect;
