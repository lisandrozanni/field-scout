import { CacheableResponsePlugin, CacheFirst, ExpirationPlugin, Serwist, type PrecacheEntry } from 'serwist';

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: (PrecacheEntry | string)[] };

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, url }) =>
        request.destination === 'image' && url.origin === 'https://tile.openstreetmap.org',
      handler: new CacheFirst({
        cacheName: 'field-scout-tiles-v1',
        plugins: [
          new CacheableResponsePlugin({ statuses: [0, 200] }),
          new ExpirationPlugin({ maxEntries: 1200, maxAgeSeconds: 7 * 24 * 60 * 60 }),
        ],
      }),
    },
  ],
});

serwist.addEventListeners();
