'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Field } from './field-catalog';
import { CURRENT_GPS_OPTIONS, GPS_UNAVAILABLE, locationMessage } from './field-position';
import { fieldTranslation, translateFields, type FieldTranslation } from './field-translation';

const TRANSLATION_STORAGE_KEY = 'field-scout:field-translation';

function isCoordinate(value: unknown): value is FieldTranslation['from'] {
  return Array.isArray(value) && value.length === 2 &&
    value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

function savedTranslation(): FieldTranslation | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(TRANSLATION_STORAGE_KEY) ?? 'null');
    if (stored && typeof stored === 'object' && 'from' in stored && 'to' in stored &&
        isCoordinate(stored.from) && isCoordinate(stored.to)) {
      return { from: stored.from, to: stored.to };
    }
  } catch {
    return null;
  }
  return null;
}

export function useFieldTranslation(originalFields: Field[]) {
  const [translation, setTranslation] = useState<FieldTranslation | null>(null);
  const [translationStatus, setTranslationStatus] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const stored = savedTranslation();
    if (stored) setTranslation(stored);
  }, []);

  const fields = useMemo(
    () => translation ? translateFields(originalFields, translation) : originalFields,
    [originalFields, translation],
  );

  function translateToGps() {
    if (!originalFields.length || locating || translation) return;
    if (!navigator.geolocation) {
      setTranslationStatus(GPS_UNAVAILABLE);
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
          localStorage.setItem(TRANSLATION_STORAGE_KEY, JSON.stringify(next));
          setTranslationStatus('');
        } catch {
          setTranslationStatus('El traslado no se pudo guardar para la próxima visita');
        }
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
    try {
      localStorage.removeItem(TRANSLATION_STORAGE_KEY);
      setTranslationStatus('');
    } catch {
      setTranslationStatus('No se pudo borrar el traslado guardado');
    }
  }

  return { fields, translationActive: translation !== null, translationStatus, locating, translateToGps, resetTranslation };
}
