import { CacheableResponsePlugin, CacheFirst, ExpirationPlugin, Serwist, type PrecacheEntry } from 'serwist';
import { MIN_PREFETCH_ZOOM, offlineTileUrl, PRECACHE_MESSAGE_TYPE, PREFETCH_ZOOMS, tileAddress, tileCacheLimit, tileUrl, type TileRange } from '../lib/map/tiles';

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: (PrecacheEntry | string)[] };

const TILE_CACHE_NAME = 'field-scout-tiles-v1';
const REGIONS_CACHE_NAME = 'field-scout-tile-regions-v1';
const REGION_MARKER_PATH = '/__field-scout-tile-region';
const TILE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const PREFETCH_CONCURRENCY = 4;

const tilePrefix = tileUrl.split(/\{[zxy]\}/, 1)[0];

const tiles = new CacheFirst({
  cacheName: TILE_CACHE_NAME,
  plugins: [
    new CacheableResponsePlugin({ statuses: [0, 200] }),
    new ExpirationPlugin({ maxEntries: tileCacheLimit, maxAgeSeconds: TILE_MAX_AGE_SECONDS }),
  ],
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, url }) => request.destination === 'image' && url.href.startsWith(tilePrefix),
      handler: tiles,
    },
  ],
});
serwist.addEventListeners();

const pendingTasks = new Map<string, Promise<void>>();
let prefetchQueue: Promise<void> = Promise.resolve();

function isTileRange(value: unknown, index: number): value is TileRange {
  if (!value || typeof value !== 'object') return false;

  const { zoom, left, right, top, bottom } = value as TileRange;
  const lastIndex = 2 ** zoom - 1;

  return (
    zoom === MIN_PREFETCH_ZOOM + index &&
    [left, right, top, bottom].every(Number.isInteger) &&
    left >= 0 &&
    top >= 0 &&
    left <= right &&
    top <= bottom &&
    right <= lastIndex &&
    bottom <= lastIndex
  );
}

function isValidRanges(value: unknown): value is TileRange[] {
  return Array.isArray(value) && value.length === PREFETCH_ZOOMS.length && value.every(isTileRange);
}

function countTiles(ranges: TileRange[]): number {
  return ranges.reduce((total, { left, right, top, bottom }) => total + (right - left + 1) * (bottom - top + 1), 0);
}

function listTileUrls(template: string, ranges: TileRange[]): string[] {
  const urls: string[] = [];

  for (const { zoom, left, right, top, bottom } of ranges) {
    for (let x = left; x <= right; x++) {
      for (let y = top; y <= bottom; y++) urls.push(tileAddress(template, zoom, x, y));
    }
  }

  return urls;
}

function getRegionMarker(key: string): URL {
  const marker = new URL(REGION_MARKER_PATH, self.location.origin);
  marker.searchParams.set('key', key);
  return marker;
}

async function downloadTiles(urls: string[], event: ExtendableMessageEvent): Promise<boolean> {
  let next = 0;
  let failed = false;

  async function worker() {
    while (next < urls.length && !failed) {
      const request = new Request(urls[next++], { mode: 'cors' });
      try {
        const [response] = await Promise.all(tiles.handleAll({ event, request }));
        if (!response.ok) failed = true;
      } catch {
        failed = true;
      }
    }
  }

  await Promise.all(Array.from({ length: PREFETCH_CONCURRENCY }, () => worker()));
  return !failed;
}

async function prefetchRegion(template: string, ranges: TileRange[], key: string, event: ExtendableMessageEvent) {
  const regions = await caches.open(REGIONS_CACHE_NAME);
  const marker = getRegionMarker(key);
  if (await regions.match(marker)) return;

  const completed = await downloadTiles(listTileUrls(template, ranges), event);
  if (completed) await regions.put(marker, new Response('complete'));
}

function enqueuePrefetch(key: string, task: () => Promise<void>): Promise<void> {
  const existing = pendingTasks.get(key);
  if (existing) return existing;

  const queued = prefetchQueue
    .then(task)
    .catch(() => undefined)
    .finally(() => pendingTasks.delete(key));

  pendingTasks.set(key, queued);
  prefetchQueue = queued;
  return queued;
}

self.addEventListener('message', (event) => {
  const template = offlineTileUrl;
  if (!template || event.data?.type !== PRECACHE_MESSAGE_TYPE) return;

  const { ranges } = event.data;
  if (!isValidRanges(ranges) || countTiles(ranges) > tileCacheLimit) return;

  const key = JSON.stringify([template, ranges]);
  event.waitUntil(enqueuePrefetch(key, () => prefetchRegion(template, ranges, key, event)));
});
