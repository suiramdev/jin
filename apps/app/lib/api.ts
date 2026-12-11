import type { ApiClient } from "@jin/api/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { Platform } from "react-native";

import { authClient } from "./auth-client";
import { serverUrl } from "./env";

const link = new RPCLink({
  url: `${serverUrl}/rpc`,
  fetch: (request, init) =>
    fetch(request, {
      ...init,
      credentials: Platform.OS === "web" ? "include" : "omit",
    }),
  headers: async () => {
    const cookie = Platform.OS === "web" ? "" : await authClient.getCookie();

    return cookie ? { Cookie: cookie } : {};
  },
});

/**
 * Typed from the shared contract only: the client never imports server routers (ADR 0002). On the
 * web the session is a cookie; on iOS better-auth's Expo plugin sends it as a Cookie header, so
 * fetch omits credentials there.
 */
export const api: ApiClient = createORPCClient(link);
