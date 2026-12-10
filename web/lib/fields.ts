import Dexie, { type EntityTable } from 'dexie';
import type { FeatureCollection, Polygon } from 'geojson';

export type Field = {
  id: number;
  name: string;
  crop: string;
  geometry: Polygon;
};

export type FieldSync = {
  id: 'fields';
  etag: string | null;
  syncedAt: string;
};

const db = new Dexie('field-scout') as Dexie & {
  fields: EntityTable<Field, 'id'>;
  meta: EntityTable<FieldSync, 'id'>;
};

db.version(1).stores({ fields: 'id', meta: 'id' });

export function storedFields() {
  return db.transaction('r', db.fields, db.meta, async () => ({
    fields: await db.fields.toArray(),
    meta: await db.meta.get('fields'),
  }));
}

export async function synchronizeFields(signal: AbortSignal) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return;

  const previous = await db.meta.get('fields');
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/fields`, {
    headers: previous?.etag ? { 'If-None-Match': previous.etag } : {},
    cache: 'no-store',
    signal,
  });
  if (response.status === 304) return;
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);

  const collection: FeatureCollection<Polygon, Omit<Field, 'geometry'>> = await response.json();
  if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
    throw new Error('GeoJSON inválido');
  }
  const fields: Field[] = collection.features.map(({ properties, geometry }) => {
    if (!Number.isInteger(properties?.id) || typeof properties.name !== 'string' ||
        typeof properties.crop !== 'string' || geometry?.type !== 'Polygon' ||
        !Array.isArray(geometry.coordinates) || !geometry.coordinates.length ||
        !geometry.coordinates.every((ring) => Array.isArray(ring) && ring.length >= 4 &&
          ring.every((point) => Array.isArray(point) && point.length >= 2 && point.every(Number.isFinite)))) {
      throw new Error('Lote inválido');
    }
    return { id: properties.id, name: properties.name, crop: properties.crop, geometry };
  });
  const meta: FieldSync = {
    id: 'fields',
    etag: response.headers.get('ETag'),
    syncedAt: new Date().toISOString(),
  };
  signal.throwIfAborted();
  await db.transaction('rw', db.fields, db.meta, async () => {
    if ((await db.meta.get('fields'))?.syncedAt !== previous?.syncedAt) return;
    await db.fields.clear();
    await db.fields.bulkPut(fields);
    await db.meta.put(meta);
  });
  return storedFields();
}
