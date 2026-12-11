'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Field } from './field-catalog';
import { CURRENT_GPS_OPTIONS, GPS_UNAVAILABLE, locationMessage, readFieldPosition, type FieldPosition } from './field-position';
import { detectField } from './detect-field';
import { fieldTranslation, translateFields, type FieldTranslation } from './field-translation';

export function useFieldContext(originalFields: Field[]) {
  const [realPosition, setRealPosition] = useState<FieldPosition | null>(null);
  const [simulatedPosition, setSimulatedPosition] = useState<FieldPosition | null>(null);
  const [locationStatus, setLocationStatus] = useState('');
  const [translation, setTranslation] = useState<FieldTranslation | null>(null);
  const [translationStatus, setTranslationStatus] = useState('');
  const [locating, setLocating] = useState(false);
  const simulationActive = simulatedPosition !== null;
  const position = simulatedPosition ?? realPosition;
  const fields = useMemo(
    () => translation ? translateFields(originalFields, translation) : originalFields,
    [originalFields, translation],
  );
  const detection = useMemo(() => {
    if (!position) return null;
    const { latitude, longitude, accuracy } = position;
    return detectField({ lat: latitude, lon: longitude, accuracy }, fields);
  }, [position, fields]);

  useEffect(() => {
    setRealPosition(null);
    if (simulationActive) return;

    setLocationStatus('');
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      setLocationStatus(GPS_UNAVAILABLE);
      return;
    }

    let active = true;
    const watch = geolocation.watchPosition(
      (reading) => {
        if (!active) return;
        setRealPosition(readFieldPosition(reading));
        setLocationStatus('');
      },
      (error) => {
        if (active) setLocationStatus(locationMessage(error));
      },
      { enableHighAccuracy: true },
    );

    return () => {
      active = false;
      geolocation.clearWatch(watch);
    };
  }, [simulationActive]);

  function translateToGps() {
    if (!originalFields.length || locating || translation) return;
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      setTranslationStatus(GPS_UNAVAILABLE);
      return;
    }

    setLocating(true);
    setTranslationStatus('Buscando ubicación GPS…');
    geolocation.getCurrentPosition(
      ({ coords }) => {
        setTranslation(fieldTranslation(originalFields, [coords.longitude, coords.latitude]));
        setLocating(false);
        setTranslationStatus('');
      },
      (error) => {
        setLocating(false);
        setTranslationStatus(locationMessage(error));
      },
      CURRENT_GPS_OPTIONS,
    );
  }

  function resetTranslation() {
    setTranslation(null);
    setTranslationStatus('');
  }

  return {
    fields,
    translationActive: translation !== null,
    translationStatus,
    locating,
    translateToGps,
    resetTranslation,
    detectionStatus: detection?.status ?? null,
    candidates: detection?.candidates ?? [],
    detectedFieldId: detection?.fieldId,
    position,
    locationStatus: simulationActive ? '' : locationStatus,
    simulationActive,
    setSimulatedPosition,
  };
}
