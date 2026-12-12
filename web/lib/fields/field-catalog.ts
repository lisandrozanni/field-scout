'use client';

import { useEffect, useState } from 'react';
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import { db } from '../db';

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

type FieldFeature = Feature<Polygon, Omit<Field, 'geometry'>>;

function isValidRing(ring: unknown) {
  return Array.isArray(ring) && ring.length >= 4 &&
    ring.every((point) => Array.isArray(point) && point.length >= 2 && point.every(Number.isFinite));
}

function toField({ properties, geometry }: FieldFeature): Field {
  const validProperties = Number.isInteger(properties?.id) &&
    typeof properties.name === 'string' && typeof properties.crop === 'string';
  const validGeometry = geometry?.type === 'Polygon' &&
    Array.isArray(geometry.coordinates) && geometry.coordinates.length > 0 &&
    geometry.coordinates.every(isValidRing);

  if (!validProperties || !validGeometry) throw new Error('Lote inválido');
  return { id: properties.id, name: properties.name, crop: properties.crop, geometry };
}

async function synchronizeFields(signal: AbortSignal) {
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
  const fields = collection.features.map(toField);
  const meta: FieldSync = {
    id: 'fields',
    etag: response.headers.get('ETag'),
    syncedAt: new Date().toISOString(),
  };
  if (signal.aborted) return;
  await db.transaction('rw', db.fields, db.meta, async () => {
    if ((await db.meta.get('fields'))?.syncedAt !== previous?.syncedAt) return;
    await db.fields.clear();
    await db.fields.bulkPut(fields);
    await db.meta.put(meta);
  });
  return db.fields.toArray();
}

const FIELDS_SYNC_TIMEOUT_MS = 8000;

export function useFieldsSync() {
  const [online, setOnline] = useState<boolean>();
  const [fields, setFields] = useState<Field[]>([]);

  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;

    const show = (fields: Field[]) => {
      if (active) setFields(fields);
    };

    let queue = db.fields.toArray()
      .then(show)
      .catch(() => undefined);

    const refresh = () => {
      setOnline(navigator.onLine);

      if (!navigator.onLine) {
        request?.abort();
        return;
      }

      queue = queue.then(async () => {
        if (!active || !navigator.onLine) return;

        const controller = new AbortController();
        request = controller;
        const timeout = window.setTimeout(() => controller.abort(), FIELDS_SYNC_TIMEOUT_MS);
        try {
          const result = await synchronizeFields(controller.signal);
          if (result) show(result);
        } catch {
          return;
        } finally {
          window.clearTimeout(timeout);
          request = undefined;
        }
      });
    };

    navigator.storage?.persist?.().catch(() => undefined);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    refresh();

    return () => {
      active = false;
      request?.abort();
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);

  return { online, fields };
}
