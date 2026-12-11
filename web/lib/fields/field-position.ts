export type FieldPosition = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

export const GPS_UNAVAILABLE = 'Ubicación GPS no disponible';
export const CURRENT_GPS_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 15_000,
};

export function locationMessage(error: GeolocationPositionError) {
  return error.code === error.PERMISSION_DENIED ? 'Permiso de ubicación denegado' : GPS_UNAVAILABLE;
}

export function readFieldPosition({ coords }: GeolocationPosition): FieldPosition {
  const { latitude, longitude, accuracy } = coords;
  return { latitude, longitude, accuracy };
}

export function longitudeNear(longitude: number, reference: number) {
  return longitude + 360 * Math.round((reference - longitude) / 360);
}
