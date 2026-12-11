import { centroid } from '@turf/centroid';
import type { FeatureCollection, Polygon } from 'geojson';
import type { Field } from './field-catalog';

type Coordinate = [longitude: number, latitude: number];
type Vector = [number, number, number];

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

function localBasis([longitude, latitude]: Coordinate): [Vector, Vector, Vector] {
  const lon = longitude * radiansPerDegree;
  const lat = latitude * radiansPerDegree;
  return [
    [-Math.sin(lon), Math.cos(lon), 0],
    [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)],
    [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)],
  ];
}

function dot(left: Vector, right: Vector) {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

export function translateFields(fields: Field[], { from, to }: FieldTranslation): Field[] {
  const [sourceEast, sourceNorth, sourceUp] = localBasis(from);
  const [targetEast, targetNorth, targetUp] = localBasis(to);

  return fields.map((field) => ({
    ...field,
    geometry: {
      type: 'Polygon',
      coordinates: field.geometry.coordinates.map((ring) => ring.map(([longitude, latitude, ...rest]) => {
        const [, , vector] = localBasis([longitude, latitude]);
        const east = dot(vector, sourceEast);
        const north = dot(vector, sourceNorth);
        const up = dot(vector, sourceUp);
        const x = east * targetEast[0] + north * targetNorth[0] + up * targetUp[0];
        const y = east * targetEast[1] + north * targetNorth[1] + up * targetUp[1];
        const z = east * targetEast[2] + north * targetNorth[2] + up * targetUp[2];
        return [Math.atan2(y, x) / radiansPerDegree, Math.atan2(z, Math.hypot(x, y)) / radiansPerDegree, ...rest];
      })),
    },
  }));
}
