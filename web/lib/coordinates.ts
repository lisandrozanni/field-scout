export function longitudeNear(longitude: number, reference: number) {
  return longitude + 360 * Math.round((reference - longitude) / 360);
}
