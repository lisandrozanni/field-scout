import type { Field } from '../fields/field-catalog';

export const PRECACHE_MESSAGE_TYPE = 'PRECACHE_FIELD_TILES';
export const PREFETCH_ZOOMS = [14, 15, 16, 17] as const;
export const MIN_PREFETCH_ZOOM = PREFETCH_ZOOMS[0];

const publicTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const configuredTiles = process.env.NEXT_PUBLIC_OFFLINE_TILE_URL?.trim();

function offlineSource(template: string | undefined) {
  if (!template || !['{z}', '{x}', '{y}'].every((part) => template.includes(part))) return;
  try {
    const url = new URL(template);
    if (url.protocol === 'https:' && !/(^|\.)openstreetmap\.org$/i.test(url.hostname.replace(/\.$/, ''))) {
      return template;
    }
  } catch {
    return;
  }
}

export const offlineTileUrl = offlineSource(configuredTiles);
export const tileUrl = offlineTileUrl ?? publicTiles;
export const tileCacheLimit = 1200;

export type TileRange = { zoom: number; left: number; right: number; top: number; bottom: number };

export function tileRanges(fields: Field[]): TileRange[] {
  const margin = 0.0015;
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const { geometry } of fields) {
    for (const ring of geometry.coordinates) {
      for (const [longitude, latitude] of ring) {
        west = Math.min(west, longitude);
        east = Math.max(east, longitude);
        south = Math.min(south, latitude);
        north = Math.max(north, latitude);
      }
    }
  }
  if (![west, east, south, north].every(Number.isFinite)) return [];

  return PREFETCH_ZOOMS.map((zoom) => {
    const scale = 2 ** zoom;
    const index = (fraction: number) => Math.max(0, Math.min(scale - 1, Math.floor(fraction * scale)));
    const x = (longitude: number) => index((longitude + 180) / 360);
    const y = (latitude: number) => {
      const radians = Math.max(-85.05112878, Math.min(85.05112878, latitude)) * Math.PI / 180;
      return index((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2);
    };
    return { zoom, left: x(west - margin), right: x(east + margin), top: y(north + margin), bottom: y(south - margin) };
  });
}

export function tileAddress(template: string, zoom: number, x: number, y: number) {
  return template.replaceAll('{z}', String(zoom)).replaceAll('{x}', String(x)).replaceAll('{y}', String(y));
}
