import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FeatureCollection, Polygon } from 'geojson';
import dataSource from './data-source';

type SeedProperties = {
  id: number;
  nombre: string;
  cultivo: string;
};

async function seed(): Promise<void> {
  const path = resolve(__dirname, '../../data/lotes.geojson');
  const { features } = JSON.parse(await readFile(path, 'utf8')) as FeatureCollection<
    Polygon,
    SeedProperties
  >;
  const fields = features.map(({ properties, geometry }) => ({
    id: properties.id,
    name: properties.nombre,
    crop: properties.cultivo,
    geometry,
  }));

  await dataSource.initialize();
  try {
    await dataSource.query(
      `
        INSERT INTO fields (id, name, crop, geometry)
        SELECT id, name, crop, geometry
        FROM jsonb_to_recordset($1::jsonb) AS seed(id integer, name text, crop text, geometry jsonb)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          crop = EXCLUDED.crop,
          geometry = EXCLUDED.geometry,
          updated_at = CURRENT_TIMESTAMP
        WHERE (fields.name, fields.crop, fields.geometry)
          IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.crop, EXCLUDED.geometry)
      `,
      [JSON.stringify(fields)],
    );
  } finally {
    await dataSource.destroy();
  }
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
