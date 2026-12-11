import { expoClient } from "@better-auth/expo/client";
import { jwtClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

import { serverUrl } from "./env";

// SAFETY: app.json sets `scheme` to a single string.
const scheme = Constants.expoConfig?.scheme as string;

/** On iOS the session lives in SecureStore and is sent as a header; on the web it is a cookie (ADR 0002). */
export const authClient = createAuthClient({
  baseURL: serverUrl,
  plugins: [
    expoClient({ scheme, storagePrefix: scheme, storage: SecureStore }),
    jwtClient(),
  ],
});

/** A short-lived JWT for the PowerSync service. Throws when the server is unreachable. */
export const fetchPowerSyncToken = async () => {
  const { data: issued, error } = await authClient.token();

  if (error) {
    if (error.status === 401) {
      return null;
    }

    throw new Error(error.message ?? `Token request failed (${error.status})`);
  }

  return issued?.token ?? null;
};
