import type { Context as ApiContext } from "@jin/api/context";
import type { Context as HonoContext } from "hono";

import { auth, db } from "./services";

export const createContext = async (context: HonoContext) =>
  ({
    db,
    session: await auth.api.getSession({ headers: context.req.raw.headers }),
  }) satisfies ApiContext;
