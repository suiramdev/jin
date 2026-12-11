import type { Session } from "@jin/auth";
import type { Database } from "@jin/db";

export interface Context {
  session: Session | null;
  db: Database;
}
