'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { longitudeNear } from '../../../lib/coordinates';
import type { Field } from '../../../lib/fields/field-catalog';
import type { FieldPosition } from '../../../lib/fields/field-position';
import { offlineTileUrl, tileUrl } from '../../../lib/map/tiles';

type Props = {
  fields: readonly Field[];
  position: FieldPosition | null;
  locationStatus: string;
  selectedFieldId?: number;
  onFieldClick: (id: number) => void;
};

const INITIAL_CENTER: L.LatLngTuple = [-27.21, -61.18];
const INITIAL_ZOOM = 14;
const MAX_ZOOM = 19;
const FIT_MAX_ZOOM = 17;
const FIT_PADDING: L.PointTuple = [24, 24];
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const DEFAULT_CROP_COLOR = '#405a87';
const SELECTED_COLOR = '#682292';
const POSITION_COLOR = '#175da2';

const CROP_COLORS: Record<string, string> = {
  soja: '#2d7544',
  maíz: '#a1680b',
  trigo: '#8b5470',
  girasol: '#b64c28',
};

function getReferenceLongitude(fields: readonly Field[]): number | undefined {
  return fields[0]?.geometry.coordinates[0]?.[0]?.[0];
}

function getFieldStyle(crop: string, selected: boolean): L.PathOptions {
  const fillColor = CROP_COLORS[crop.toLowerCase()] ?? DEFAULT_CROP_COLOR;
  return {
    color: selected ? SELECTED_COLOR : fillColor,
    weight: selected ? 5 : 2,
    fillColor,
    fillOpacity: selected ? 0.45 : 0.28,
  };
}

function toLatLng(latitude: number, longitude: number, referenceLongitude: number | undefined, altitude?: number) {
  return L.latLng(latitude, longitudeNear(longitude, referenceLongitude ?? longitude), altitude);
}

function createFieldLayer(field: Field, referenceLongitude: number | undefined, onClick: () => void): L.GeoJSON {
  const label = document.createElement('span');
  label.textContent = field.name;

  return L.geoJSON(field.geometry, {
    coordsToLatLng: ([longitude, latitude, altitude]) => toLatLng(latitude, longitude, referenceLongitude, altitude),
  })
    .bindTooltip(label)
    .on('click', onClick);
}

function addPositionLayers(group: L.LayerGroup, position: FieldPosition, referenceLongitude: number | undefined) {
  const center = toLatLng(position.latitude, position.longitude, referenceLongitude);

  L.circle(center, {
    radius: position.accuracy,
    color: POSITION_COLOR,
    fillOpacity: 0.12,
    interactive: false,
  }).addTo(group);

  L.circleMarker(center, {
    radius: 7,
    fillColor: POSITION_COLOR,
    fillOpacity: 1,
    color: '#fff',
    weight: 2,
  })
    .bindTooltip('Tu ubicación')
    .addTo(group);
}

export default function FieldMap({ fields, position, locationStatus, selectedFieldId, onFieldClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const fieldsGroupRef = useRef<L.GeoJSON | null>(null);
  const positionGroupRef = useRef<L.LayerGroup | null>(null);
  const fieldLayersRef = useRef(new Map<number, L.GeoJSON>());
  const onFieldClickRef = useRef(onFieldClick);

  const referenceLongitude = getReferenceLongitude(fields);

  useEffect(() => {
    onFieldClickRef.current = onFieldClick;
  }, [onFieldClick]);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current).setView(INITIAL_CENTER, INITIAL_ZOOM);
    mapRef.current = map;

    L.tileLayer(tileUrl, {
      maxZoom: MAX_ZOOM,
      crossOrigin: Boolean(offlineTileUrl),
      attribution: ATTRIBUTION,
    }).addTo(map);

    fieldsGroupRef.current = L.geoJSON().addTo(map);
    positionGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      positionGroupRef.current = null;
      fieldsGroupRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const group = fieldsGroupRef.current;
    if (!group) return;

    group.clearLayers();
    fieldLayersRef.current.clear();

    for (const field of fields) {
      const layer = createFieldLayer(field, referenceLongitude, () => onFieldClickRef.current(field.id));
      layer.addTo(group);
      fieldLayersRef.current.set(field.id, layer);
    }

    const bounds = group.getBounds();
    if (bounds.isValid()) mapRef.current?.fitBounds(bounds, { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM });
  }, [fields, referenceLongitude]);

  useEffect(() => {
    for (const { id, crop } of fields) {
      fieldLayersRef.current.get(id)?.setStyle(getFieldStyle(crop, id === selectedFieldId));
    }
  }, [fields, selectedFieldId]);

  useEffect(() => {
    const group = positionGroupRef.current;
    if (!group) return;

    group.clearLayers();
    if (position) addPositionLayers(group, position, referenceLongitude);
  }, [position, referenceLongitude]);

  return (
    <>
      <div ref={containerRef} className="field-map absolute inset-0" role="region" aria-label="Mapa de lotes" />
      {locationStatus && (
        <p
          role="status"
          className="pointer-events-none absolute top-3 right-3 z-[500] max-w-[65%] rounded-md bg-white/95 px-3 py-2 text-xs shadow"
        >
          {locationStatus}
        </p>
      )}
    </>
  );
}
