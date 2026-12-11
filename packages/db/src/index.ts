import { drizzle } from "drizzle-orm/node-postgres";

import type { DatabaseConfig } from "./config";
import * as schema from "./schema";

export const createDb = (env: DatabaseConfig) =>
  drizzle(env.DATABASE_URL, { schema });

export type Database = ReturnType<typeof createDb>;

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export * as schema from "./schema";
