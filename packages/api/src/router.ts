import { ORPCError, implement } from "@orpc/server";

import type { Context } from "./context";
import { contract } from "./contract";
import { applyUpload, isSupportedSchemaVersion } from "./upload";

const os = implement(contract).$context<Context>();

const requireAuth = os.middleware(({ context, next }) => {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }

  return next({ context: { session: context.session } });
});

export const router = os.router({
  healthCheck: os.healthCheck.handler(() => "OK" as const),
  sync: {
    upload: os.sync.upload.use(requireAuth).handler(({ context, input }) => {
      if (!isSupportedSchemaVersion(input.schemaVersion)) {
        throw new ORPCError("PRECONDITION_FAILED", {
          message: `Schema version ${input.schemaVersion} is no longer supported. Update the app.`,
        });
      }

      return applyUpload(context.db, context.session.user.id, input.ops);
    }),
  },
});

export type Router = typeof router;
