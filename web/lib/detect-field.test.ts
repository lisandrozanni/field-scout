import { readFileSync } from 'node:fs';
import { circle } from '@turf/circle';
import type { FeatureCollection, Polygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { detectField } from './detect-field';
import { fieldTranslation, translateFields } from './field-translation';
import type { Field } from './fields';

const collection = JSON.parse(readFileSync(new URL('../../api/data/lotes.geojson', import.meta.url), 'utf8')) as
  FeatureCollection<Polygon, { id: number; nombre: string; cultivo: string }>;

const fields = collection.features.map(({ properties, geometry }) => ({
  id: properties.id, name: properties.nombre, crop: properties.cultivo, geometry,
}));

const center = { lat: -27.2064, lon: -61.1850, accuracy: 10 };
const border = { lat: -27.2064, lon: -61.1799, accuracy: 30 };
const narrowField = { lat: -27.2060, lon: -61.1700, accuracy: 10 };
const lowAccuracy = { ...narrowField, accuracy: 100 };
const road = { lat: -27.2104, lon: -61.1750, accuracy: 10 };

function polygon(id: number, coordinates: Polygon['coordinates']): Field {
  return { id, name: String(id), crop: 'Soja', geometry: { type: 'Polygon', coordinates } };
}

describe('detectField', () => {
  it('asigna La Loma 1 en su centro', () => {
    expect(detectField(center, fields)).toEqual({ status: 'assigned', fieldId: 1, candidates: [1] });
  });

  it('encuentra ambos lotes junto al borde de La Loma 1 y La Loma 2', () => {
    expect(detectField(border, fields)).toEqual({ status: 'ambiguous', candidates: [1, 2] });
  });

  it('asigna Callejón con buena precisión', () => {
    expect(detectField(narrowField, fields)).toEqual({ status: 'assigned', fieldId: 4, candidates: [4] });
  });

  it('ordena Callejón antes de La Loma 2 con GPS de baja precisión', () => {
    expect(detectField(lowAccuracy, fields)).toEqual({ status: 'ambiguous', candidates: [4, 2] });
  });

  it('queda fuera de los lotes en el camino', () => {
    expect(detectField(road, fields)).toEqual({ status: 'outside', candidates: [] });
  });

  it('devuelve ambigüedad si el círculo sale del único lote candidato', () => {
    expect(detectField(lowAccuracy, fields.filter(({ id }) => id === 4)))
      .toEqual({ status: 'ambiguous', candidates: [4] });
  });

  it('devuelve ambigüedad si el círculo cubre un hueco del polígono', () => {
    const square = [[-0.01, -0.01], [0.01, -0.01], [0.01, 0.01], [-0.01, 0.01], [-0.01, -0.01]];
    const hole = [[0.0002, 0.0003], [0.0003, 0.0003], [0.0003, 0.0002], [0.0002, 0.0002], [0.0002, 0.0003]];
    expect(detectField({ lat: 0, lon: 0, accuracy: 100 }, [polygon(1, [square, hole])]))
      .toEqual({ status: 'ambiguous', candidates: [1] });
  });

  it('cuenta un lote que solo toca el círculo', () => {
    const position = { lat: 0, lon: 0, accuracy: 100 };
    const [northX, northY] = circle([0, 0], 100, { steps: 64, units: 'meters' }).geometry.coordinates[0][0];
    const coveringField = polygon(1, [[[-0.01, -0.01], [0.01, -0.01], [0.01, 0.01], [-0.01, 0.01], [-0.01, -0.01]]]);
    const touchingField = polygon(2, [[[northX, northY], [northX + 0.001, northY], [northX, northY + 0.001], [northX, northY]]]);
    expect(detectField(position, [coveringField, touchingField]))
      .toEqual({ status: 'ambiguous', candidates: [1, 2] });
  });

  it.each([[-64.18, -31.42], [179.999, 50]] as const)(
    'conserva el resultado al trasladar los lotes y el punto a %s, %s',
    (longitude, latitude) => {
      const movement = fieldTranslation(fields, [longitude, latitude]);
      const { lon: originalLon, lat: originalLat } = center;
      const corner = [originalLon, originalLat];
      const marker = polygon(99, [[corner, [originalLon + 0.00001, originalLat], [originalLon, originalLat + 0.00001], corner]]);
      const [{ geometry }] = translateFields([marker], movement);
      const [lon, lat] = geometry.coordinates[0][0];

      expect(detectField({ lon, lat, accuracy: center.accuracy }, translateFields(fields, movement)))
        .toEqual(detectField(center, fields));
    },
  );
});
