'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { longitudeNear } from '../lib/coordinates';
import type { Field } from '../lib/fields';
import type { FieldPosition } from '../lib/use-field-context';
import { offlineTileUrl, tileUrl } from '../lib/tiles';

const cropColors: Record<string, string> = {
  soja: '#2d7544',
  maíz: '#a1680b',
  trigo: '#8b5470',
  girasol: '#b64c28',
};

type Props = {
  fields: Field[];
  position: FieldPosition | null;
  locationStatus: string;
  selectedFieldId?: number;
  onFieldClick: (id: number) => void;
};

export default function FieldMap({ fields, position, locationStatus, selectedFieldId, onFieldClick }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polygons = useRef<L.GeoJSON | null>(null);
  const fieldLayers = useRef(new Map<number, L.GeoJSON>());
  const positionLayer = useRef<L.LayerGroup | null>(null);
  const referenceLongitude = fields[0]?.geometry.coordinates[0]?.[0]?.[0];

  useEffect(() => {
    if (!element.current) return;
    const map = L.map(element.current).setView([-27.21, -61.18], 14);
    mapRef.current = map;
    L.tileLayer(tileUrl, {
      maxZoom: 19,
      crossOrigin: Boolean(offlineTileUrl),
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    polygons.current = L.geoJSON().addTo(map);
    positionLayer.current = L.layerGroup().addTo(map);
    return () => {
      positionLayer.current = null;
      polygons.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const layer = polygons.current;
    if (!layer) return;
    layer.clearLayers();
    fieldLayers.current.clear();
    for (const field of fields) {
      const label = document.createElement('span');
      label.textContent = field.name;
      const polygon = L.geoJSON(field.geometry, {
        coordsToLatLng: ([longitude, latitude, altitude]) =>
          L.latLng(latitude, longitudeNear(longitude, referenceLongitude ?? longitude), altitude),
      })
        .bindTooltip(label)
        .on('click', () => onFieldClick(field.id))
        .addTo(layer);
      fieldLayers.current.set(field.id, polygon);
    }
    const bounds = layer.getBounds();
    if (bounds.isValid()) mapRef.current?.fitBounds(bounds, { padding: [24, 24], maxZoom: 17 });
  }, [fields, referenceLongitude, onFieldClick]);

  useEffect(() => {
    for (const { id, crop } of fields) {
      const selected = id === selectedFieldId;
      const fillColor = cropColors[crop.toLowerCase()] ?? '#405a87';
      fieldLayers.current.get(id)?.setStyle({
        color: selected ? '#682292' : fillColor,
        weight: selected ? 5 : 2,
        fillColor,
        fillOpacity: selected ? 0.45 : 0.28,
      });
    }
  }, [fields, selectedFieldId]);

  useEffect(() => {
    const layer = positionLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!position) return;
    const center = L.latLng(position.latitude, longitudeNear(position.longitude, referenceLongitude ?? position.longitude));
    L.circle(center, { radius: position.accuracy, color: '#175da2', fillOpacity: 0.12, interactive: false }).addTo(layer);
    L.circleMarker(center, { radius: 7, fillColor: '#175da2', fillOpacity: 1, color: '#fff', weight: 2 })
      .bindTooltip('Tu ubicación').addTo(layer);
  }, [position, referenceLongitude]);

  return (
    <>
      <div ref={element} className="field-map absolute inset-0" role="region" aria-label="Mapa de lotes" />
      {locationStatus && (
        <p role="status" className="pointer-events-none absolute top-3 right-3 z-[500] max-w-[65%] rounded-md bg-white/95 px-3 py-2 text-xs shadow">
          {locationStatus}
        </p>
      )}
    </>
  );
}
