import { booleanIntersects } from '@turf/boolean-intersects';
import { circle } from '@turf/circle';
import { difference } from '@turf/difference';
import { pointToPolygonDistance } from '@turf/point-to-polygon-distance';
import type { Polygon } from 'geojson';
import { longitudeNear } from './field-position';
import type { Field } from './field-catalog';

export type DetectionResult =
  | { status: 'assigned'; fieldId: number; candidates: number[] }
  | { status: 'ambiguous' | 'outside'; fieldId?: never; candidates: number[] };

type Position = { lat: number; lon: number; accuracy: number };

function unwrapPolygon(polygon: Polygon, reference: number): Polygon {
  return {
    type: 'Polygon',
    coordinates: polygon.coordinates.map((ring) => ring.map(([longitude, ...rest]) =>
      [longitudeNear(longitude, reference), ...rest])),
  };
}

export function detectField({ lat, lon, accuracy }: Position, fields: readonly Pick<Field, 'id' | 'geometry'>[]): DetectionResult {
  const center = [lon, lat];
  const uncertainty = circle(center, accuracy, { steps: 64, units: 'meters' });
  uncertainty.geometry = unwrapPolygon(uncertainty.geometry, lon);

  const matches = fields.flatMap(({ id, geometry }) => {
    const reference = longitudeNear(geometry.coordinates[0][0][0], lon);
    const polygon = unwrapPolygon(geometry, reference);
    return booleanIntersects(uncertainty, polygon) ? [{ id, polygon }] : [];
  });

  if (!matches.length) return { status: 'outside', candidates: [] };

  if (matches.length === 1) {
    const [{ id, polygon }] = matches;
    const outside = difference({
      type: 'FeatureCollection',
      features: [uncertainty, { type: 'Feature', geometry: polygon, properties: {} }],
    });
    if (!outside) return { status: 'assigned', fieldId: id, candidates: [id] };
    return { status: 'ambiguous', candidates: [id] };
  }

  const candidates = matches
    .map(({ id, polygon }) => ({ id, distance: Math.max(0, pointToPolygonDistance(center, polygon, { units: 'meters' })) }))
    .sort((left, right) => left.distance - right.distance || left.id - right.id)
    .map(({ id }) => id);
  return { status: 'ambiguous', candidates };
}
