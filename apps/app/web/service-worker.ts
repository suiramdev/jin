/// <reference lib="webworker" />
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import type { PrecacheEntry } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst } from "workbox-strategies";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: (PrecacheEntry | string)[];
};

const CANVASKIT = "/canvaskit.wasm";
const CANVASKIT_CACHE = "jin-canvaskit";

cleanupOutdatedCaches();

precacheAndRoute(self.__WB_MANIFEST);

registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html")));

registerRoute(
  ({ url }) => url.pathname === CANVASKIT,
  new CacheFirst({ cacheName: CANVASKIT_CACHE })
);

self.addEventListener("activate", (event: ExtendableEvent) => {
  event.waitUntil(
    caches.open(CANVASKIT_CACHE).then((cache) => cache.add(CANVASKIT))
  );
});

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  if (event.data === "jin:update") {
    void self.skipWaiting();
  }
});
