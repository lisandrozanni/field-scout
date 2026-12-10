'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { Field } from '../lib/fields';
import { offlineTileUrl, tileUrl } from '../lib/tiles';

const cropColors: Record<string, string> = {
  soja: '#2d7544',
  maíz: '#a1680b',
  trigo: '#8b5470',
  girasol: '#b64c28',
};

export default function FieldMap({ fields }: { fields: Field[] }) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polygons = useRef<L.GeoJSON | null>(null);
  const [locationStatus, setLocationStatus] = useState('');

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
    let marker: L.CircleMarker | undefined;
    let accuracy: L.Circle | undefined;
    let watchId: number | undefined;

    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        ({ coords }) => {
          const position = L.latLng(coords.latitude, coords.longitude);
          if (!accuracy || !marker) {
            accuracy = L.circle(position, { radius: coords.accuracy, color: '#175da2', fillOpacity: 0.12 }).addTo(map);
            marker = L.circleMarker(position, { radius: 7, fillColor: '#175da2', fillOpacity: 1, color: '#fff', weight: 2 })
              .bindTooltip('Tu ubicación').addTo(map);
          } else {
            accuracy.setLatLng(position).setRadius(coords.accuracy);
            marker.setLatLng(position);
          }
          setLocationStatus('');
        },
        (error) => {
          setLocationStatus(error.code === error.PERMISSION_DENIED ? 'Permiso de ubicación denegado' : 'Ubicación no disponible');
        },
        { enableHighAccuracy: true },
      );
    }
    return () => {
      if (watchId !== undefined) navigator.geolocation.clearWatch(watchId);
      polygons.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const layer = polygons.current;
    if (!layer) return;
    layer.clearLayers();
    for (const field of fields) {
      const color = cropColors[field.crop.toLowerCase()] ?? '#405a87';
      const label = document.createElement('span');
      label.textContent = field.name;
      L.geoJSON(field.geometry, { style: { color, weight: 2, fillOpacity: 0.28 } })
        .bindTooltip(label)
        .addTo(layer);
    }
    const bounds = layer.getBounds();
    if (bounds.isValid()) mapRef.current?.fitBounds(bounds, { padding: [24, 24], maxZoom: 17 });
  }, [fields]);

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
