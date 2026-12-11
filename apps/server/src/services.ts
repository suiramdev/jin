import { createAuth } from "@jin/auth";
import { createDb } from "@jin/db";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db);
