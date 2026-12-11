import type { ApiClient } from "@jin/api/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { Platform } from "react-native";

import { authClient } from "./auth-client";
import { serverUrl } from "./env";

/** On iOS better-auth's Expo plugin sends the session as a Cookie header, so fetch omits credentials there. */
const link = new RPCLink({
  url: `${serverUrl}/rpc`,
  fetch: (request, init) =>
    fetch(request, {
      ...init,
      credentials: Platform.OS === "web" ? "include" : "omit",
    }),
  headers: async (): Promise<Record<string, string>> => {
    if (Platform.OS === "web") {
      return {};
    }

    const cookie = await authClient.getCookie();

    return cookie ? { Cookie: cookie } : {};
  },
});

/** Typed from the shared contract only: the client never imports server routers (ADR 0002). */
export const api: ApiClient = createORPCClient(link);
