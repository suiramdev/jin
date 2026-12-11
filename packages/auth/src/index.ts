import { expo } from "@better-auth/expo";
import type { Database } from "@jin/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { jwt } from "better-auth/plugins";

/** The server environment better-auth reads. */
export interface AuthConfig {
  NODE_ENV: "development" | "production" | "test";
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  /** Web app origins, comma-separated. */
  CORS_ORIGIN: string;
  POWERSYNC_AUDIENCE: string;
}

const POWERSYNC_TOKEN_TTL = "5m";

/** The web app origins from CORS_ORIGIN, for CORS and better-auth's trusted origins. */
export const webOrigins = (env: Pick<AuthConfig, "CORS_ORIGIN">) =>
  env.CORS_ORIGIN.split(",").flatMap((origin) =>
    origin.trim() ? [origin.trim()] : []
  );

const nativeOrigins = (env: Pick<AuthConfig, "NODE_ENV">) =>
  env.NODE_ENV === "production" ? ["jin://"] : ["jin://", "exp://"];

/**
 * The jwt plugin publishes /api/auth/jwks and issues the token PowerSync checks, valid for five
 * minutes; the client fetches a new one before it expires. Its payload is only `sub` (the user
 * id), which sync streams read as auth.user_id(): no profile data. Cookies keep better-auth's
 * defaults (SameSite=Lax, Secure over HTTPS): the web app and the server share a site, and the iOS
 * app sends the session as a header. Expo Go's `exp://` is trusted in development only.
 */
export const createAuth = (env: AuthConfig, database: Database) =>
  betterAuth({
    database: prismaAdapter(database, { provider: "postgresql" }),
    trustedOrigins: [...webOrigins(env), ...nativeOrigins(env)],
    emailAndPassword: { enabled: true },
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    plugins: [
      expo(),
      jwt({
        jwt: {
          audience: env.POWERSYNC_AUDIENCE,
          issuer: env.BETTER_AUTH_URL,
          expirationTime: POWERSYNC_TOKEN_TTL,
          definePayload: () => ({}),
        },
      }),
    ],
  });

export type Auth = ReturnType<typeof createAuth>;

export type Session = Auth["$Infer"]["Session"];
