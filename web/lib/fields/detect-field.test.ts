import { readFileSync } from 'node:fs';
import type { FeatureCollection, Polygon } from 'geojson';
import { expect, it } from 'vitest';
import { detectField } from './detect-field';
import { translateFields, type FieldTranslation } from './field-translation';

const source = new URL('../../../api/data/lotes.geojson', import.meta.url);
const { features } = JSON.parse(readFileSync(source, 'utf8')) as
  FeatureCollection<Polygon, { id: number; nombre: string; cultivo: string }>;
const fields = features.map(({ properties, geometry }) => ({
  id: properties.id, name: properties.nombre, crop: properties.cultivo, geometry,
}));

const center = { lat: -27.2064, lon: -61.1850, accuracy: 10 };
const narrow = { lat: -27.2060, lon: -61.1700, accuracy: 10 };

it.each([
  { name: 'centro de La Loma 1', position: center, result: { status: 'assigned', fieldId: 1, candidates: [1] } },
  { name: 'borde de La Loma 1 y 2', position: { ...center, lon: -61.1799, accuracy: 30 }, result: { status: 'ambiguous', candidates: [1, 2] } },
  { name: 'centro de Callejón', position: narrow, result: { status: 'assigned', fieldId: 4, candidates: [4] } },
  { name: 'Callejón con GPS impreciso', position: { ...narrow, accuracy: 100 }, result: { status: 'ambiguous', candidates: [4, 2] } },
  { name: 'camino entre lotes', position: { lat: -27.2104, lon: -61.1750, accuracy: 10 }, result: { status: 'outside', candidates: [] } },
])('$name', ({ position, result }) => {
  expect(detectField(position, fields)).toEqual(result);
});

it('no asigna si el círculo sale del único lote candidato', () => {
  expect(detectField({ ...narrow, accuracy: 100 }, fields.filter(({ id }) => id === 4)))
    .toEqual({ status: 'ambiguous', candidates: [4] });
});

it('conserva la asignación al trasladar los lotes y la posición', () => {
  const { lon, lat, accuracy } = center;
  const target = { lon: -64.18, lat: -31.42, accuracy };
  const movement: FieldTranslation = { from: [lon, lat], to: [target.lon, target.lat] };

  expect(detectField(target, translateFields(fields, movement))).toEqual(detectField(center, fields));
});
