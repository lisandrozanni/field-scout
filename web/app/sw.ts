import { CacheableResponsePlugin, CacheFirst, ExpirationPlugin, Serwist, type PrecacheEntry } from 'serwist';
import { offlineTileUrl, tileAddress, tileCacheLimit, tileUrl, type TileRange } from '../lib/tiles';

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: (PrecacheEntry | string)[] };

const tilePrefix = tileUrl.split(/\{[zxy]\}/, 1)[0];
const tiles = new CacheFirst({
  cacheName: 'field-scout-tiles-v1',
  plugins: [
    new CacheableResponsePlugin({ statuses: [0, 200] }),
    new ExpirationPlugin({ maxEntries: tileCacheLimit, maxAgeSeconds: 7 * 24 * 60 * 60 }),
  ],
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    { matcher: ({ request, url }) => request.destination === 'image' && url.href.startsWith(tilePrefix), handler: tiles },
  ],
});
serwist.addEventListeners();

const pending = new Map<string, Promise<void>>();
let prefetchQueue = Promise.resolve();

function isTileRange(value: unknown, index: number): value is TileRange {
  if (!value || typeof value !== 'object') return false;
  const { zoom, left, right, top, bottom } = value as TileRange;
  return zoom === 14 + index && [left, right, top, bottom].every(Number.isInteger) &&
    left >= 0 && top >= 0 && left <= right && top <= bottom &&
    right < 2 ** zoom && bottom < 2 ** zoom;
}

async function prefetch(template: string, ranges: TileRange[], key: string, event: ExtendableMessageEvent) {
  const completed = await caches.open('field-scout-tile-regions-v1');
  const marker = new URL('/__field-scout-tile-region', self.location.origin);
  marker.searchParams.set('key', key);
  if (await completed.match(marker)) return;

  const urls = ranges.flatMap(({ zoom, left, right, top, bottom }) => {
    const addresses = [];
    for (let x = left; x <= right; x++) {
      for (let y = top; y <= bottom; y++) addresses.push(tileAddress(template, zoom, x, y));
    }
    return addresses;
  });

  let next = 0;
  let failed = false;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < urls.length && !failed) {
      const request = new Request(urls[next++], { mode: 'cors' });
      try {
        const [response] = await Promise.all(tiles.handleAll({ event, request }));
        if (!response.ok) failed = true;
      } catch {
        failed = true;
      }
    }
  }));
  if (!failed) await completed.put(marker, new Response('complete'));
}

self.addEventListener('message', (event) => {
  const template = offlineTileUrl;
  if (!template || event.data?.type !== 'PRECACHE_FIELD_TILES') return;
  const { ranges } = event.data;
  if (!Array.isArray(ranges) || ranges.length !== 4 || !ranges.every(isTileRange)) return;
  const size = ranges.reduce((total, { left, right, top, bottom }) =>
    total + (right - left + 1) * (bottom - top + 1), 0);
  if (size > tileCacheLimit) return;

  const key = JSON.stringify([template, ranges]);
  let task = pending.get(key);
  if (!task) {
    task = prefetchQueue.then(() => prefetch(template, ranges, key, event))
      .catch(() => undefined)
      .finally(() => pending.delete(key));
    pending.set(key, task);
    prefetchQueue = task;
  }
  event.waitUntil(task);
});
