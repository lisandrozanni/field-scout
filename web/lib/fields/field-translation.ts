import { centroid } from '@turf/centroid';
import type { FeatureCollection, Polygon } from 'geojson';
import type { Field } from './field-catalog';

type Coordinate = [longitude: number, latitude: number];
type Vector = [x: number, y: number, z: number];

export type FieldTranslation = { from: Coordinate; to: Coordinate };

export function fieldTranslation(fields: Field[], to: Coordinate): FieldTranslation {
  const collection: FeatureCollection<Polygon> = {
    type: 'FeatureCollection',
    features: fields.map(({ geometry }) => ({ type: 'Feature', geometry, properties: {} })),
  };
  const [longitude, latitude] = centroid(collection).geometry.coordinates;
  return { from: [longitude, latitude], to };
}

const radiansPerDegree = Math.PI / 180;

function localBasis([longitude, latitude]: Coordinate): { east: Vector; north: Vector; up: Vector } {
  const lon = longitude * radiansPerDegree;
  const lat = latitude * radiansPerDegree;
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);

  return {
    east: [-sinLon, cosLon, 0],
    north: [-sinLat * cosLon, -sinLat * sinLon, cosLat],
    up: [cosLat * cosLon, cosLat * sinLon, sinLat],
  };
}

function dot(left: Vector, right: Vector) {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

export function translateFields(fields: Field[], { from, to }: FieldTranslation): Field[] {
  const sourceBasis = localBasis(from);
  const targetBasis = localBasis(to);

  return fields.map((field) => ({
    ...field,
    geometry: {
      type: 'Polygon',
      coordinates: field.geometry.coordinates.map((ring) => ring.map(([longitude, latitude, ...rest]) => {
        const { up: radialVector } = localBasis([longitude, latitude]);
        const east = dot(radialVector, sourceBasis.east);
        const north = dot(radialVector, sourceBasis.north);
        const up = dot(radialVector, sourceBasis.up);
        const x = east * targetBasis.east[0] + north * targetBasis.north[0] + up * targetBasis.up[0];
        const y = east * targetBasis.east[1] + north * targetBasis.north[1] + up * targetBasis.up[1];
        const z = east * targetBasis.east[2] + north * targetBasis.north[2] + up * targetBasis.up[2];
        const translatedLongitude = Math.atan2(y, x) / radiansPerDegree;
        const translatedLatitude = Math.atan2(z, Math.hypot(x, y)) / radiansPerDegree;
        return [translatedLongitude, translatedLatitude, ...rest];
      })),
    },
  }));
}
