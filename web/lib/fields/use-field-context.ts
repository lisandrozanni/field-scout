'use client';

import { useEffect, useState } from 'react';
import type { Field } from './field-catalog';
import { CURRENT_GPS_OPTIONS, GPS_UNAVAILABLE, locationMessage, readFieldPosition, type FieldPosition } from './field-position';
import { useDetectedField } from './use-detected-field';
import { useFieldTranslation } from './use-field-translation';

const CONFIRMATION_DELAY_MS = 600;

export function useFieldContext(originalFields: Field[]) {
  const [realPosition, setRealPosition] = useState<FieldPosition | null>(null);
  const [simulatedPosition, setSimulatedPosition] = useState<FieldPosition | null>(null);
  const [locationStatus, setLocationStatus] = useState('');
  const simulationActive = simulatedPosition !== null;
  const position = simulatedPosition ?? realPosition;
  const translation = useFieldTranslation(originalFields);
  const { fields } = translation;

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

  const { awaitingConfirmation, ...detection } = useDetectedField(position, fields);

  useEffect(() => {
    if (!awaitingConfirmation || !position) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      if (simulationActive) {
        setSimulatedPosition((current) => current === position ? { ...current } : current);
        return;
      }

      navigator.geolocation?.getCurrentPosition((reading) => {
        if (!active) return;
        setRealPosition(readFieldPosition(reading));
        setLocationStatus('');
      }, undefined, CURRENT_GPS_OPTIONS);
    }, CONFIRMATION_DELAY_MS);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [awaitingConfirmation, fields, position, simulationActive]);

  return {
    ...translation,
    ...detection,
    position,
    locationStatus: simulationActive ? '' : locationStatus,
    simulationActive,
    setSimulatedPosition,
  };
}
