'use client';

import { useEffect, useMemo, useState } from 'react';
import { fieldTranslation, translateFields, type FieldTranslation } from './field-translation';
import type { Field } from './fields';
import { useDetectedField } from './use-detected-field';

export type FieldPosition = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

const translationKey = 'field-scout:field-translation';
const gpsOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 };

function validCoordinate(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 &&
    value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

function locationMessage(error: GeolocationPositionError) {
  return error.code === error.PERMISSION_DENIED ? 'Permiso de ubicación denegado' : 'Ubicación GPS no disponible';
}

export function useFieldContext(originalFields: Field[]) {
  const [realPosition, setRealPosition] = useState<FieldPosition | null>(null);
  const [simulatedPosition, setSimulatedPosition] = useState<FieldPosition | null>(null);
  const [locationStatus, setLocationStatus] = useState('');
  const [translation, setTranslation] = useState<FieldTranslation | null>(null);
  const [translationStatus, setTranslationStatus] = useState('');
  const [locating, setLocating] = useState(false);
  const simulationActive = simulatedPosition !== null;

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(translationKey) ?? 'null');
      if (stored && typeof stored === 'object' && 'from' in stored && 'to' in stored &&
          validCoordinate(stored.from) && validCoordinate(stored.to)) {
        setTranslation(stored as FieldTranslation);
      }
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    setRealPosition(null);
    if (simulationActive) return;
    setLocationStatus('');
    if (!navigator.geolocation) {
      setLocationStatus('Ubicación GPS no disponible');
      return;
    }
    let active = true;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!active) return;
        setRealPosition({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });
        setLocationStatus('');
      },
      (error) => {
        if (active) setLocationStatus(locationMessage(error));
      },
      { enableHighAccuracy: true },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
    };
  }, [simulationActive]);

  const fields = useMemo(() => translation ? translateFields(originalFields, translation) : originalFields,
    [originalFields, translation]);

  const position = simulatedPosition ?? realPosition;
  const { awaitingConfirmation, ...detection } = useDetectedField(position, fields);

  useEffect(() => {
    if (!awaitingConfirmation || !position) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      if (simulationActive) {
        setSimulatedPosition((current) => current === position ? { ...current } : current);
      } else {
        navigator.geolocation?.getCurrentPosition(({ coords }) => {
          if (!active) return;
          setRealPosition({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });
          setLocationStatus('');
        }, undefined, gpsOptions);
      }
    }, 600);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [awaitingConfirmation, fields, position, simulationActive]);

  function translateToGps() {
    if (!originalFields.length || locating || translation) return;
    if (!navigator.geolocation) {
      setTranslationStatus('Ubicación GPS no disponible');
      return;
    }

    setLocating(true);
    setTranslationStatus('Buscando ubicación GPS…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const next = fieldTranslation(originalFields, [coords.longitude, coords.latitude]);
        setTranslation(next);
        setLocating(false);
        try {
          localStorage.setItem(translationKey, JSON.stringify(next));
          setTranslationStatus('');
        } catch {
          setTranslationStatus('El traslado no se pudo guardar para la próxima visita');
        }
      },
      (error) => {
        setLocating(false);
        setTranslationStatus(locationMessage(error));
      },
      gpsOptions,
    );
  }

  function resetTranslation() {
    setTranslation(null);
    try {
      localStorage.removeItem(translationKey);
      setTranslationStatus('');
    } catch {
      setTranslationStatus('No se pudo borrar el traslado guardado');
    }
  }

  return {
    fields,
    position,
    ...detection,
    locationStatus: simulationActive ? '' : locationStatus,
    simulationActive,
    setSimulatedPosition,
    translationActive: translation !== null,
    translationStatus,
    locating,
    translateToGps,
    resetTranslation,
  };
}
