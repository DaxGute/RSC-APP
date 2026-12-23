/** Great-circle distance helpers for sensor lookup and kriging. */

const KM_TO_MI = 0.621371192237334;

/** Great-circle distance between two WGS84 points, in kilometers. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rKm = 6371.0088;
  const lat1r = (lat1 * Math.PI) / 180;
  const lon1r = (lon1 * Math.PI) / 180;
  const lat2r = (lat2 * Math.PI) / 180;
  const lon2r = (lon2 * Math.PI) / 180;
  const dlat = lat2r - lat1r;
  const dlon = lon2r - lon1r;
  const a =
    Math.sin(dlat / 2) ** 2 + Math.cos(lat1r) * Math.cos(lat2r) * Math.sin(dlon / 2) ** 2;
  const c = 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  return rKm * c;
}

/** Converts km to statute miles. */
export function milesBetweenKm(km: number): number {
  return km * KM_TO_MI;
}
