import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { expo } from "@better-auth/expo";
import type { Database } from "@jin/db";
import { schema } from "@jin/db";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";

export interface AuthConfig {
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  /** Web app origins, comma-separated. */
  CORS_ORIGIN: string;
  POWERSYNC_AUDIENCE: string;
}

/** The JWT PowerSync checks lives this long; the client fetches a new one before it expires. */
const POWERSYNC_TOKEN_TTL = "5m";

export const webOrigins = (env: Pick<AuthConfig, "CORS_ORIGIN">) =>
  env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

/**
 * The jwt plugin publishes /api/auth/jwks and issues the token PowerSync checks. Its payload is
 * only `sub` (the user id), which sync streams read as auth.user_id(): no profile data.
 */
export const createAuth = (env: AuthConfig, database: Database) =>
  betterAuth({
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
    trustedOrigins: [...webOrigins(env), "jin://", "exp://"],
    emailAndPassword: { enabled: true },
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    advanced: {
      defaultCookieAttributes: {
        sameSite: "none",
        secure: true,
        httpOnly: true,
      },
    },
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
