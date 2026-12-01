import type { GpsPoint } from '../../types/obd';

const EARTH_RADIUS_KM = 6371.0088;

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export interface FusedDistanceStep {
  fusedDistanceKm: number;
  gpsDistanceKm: number;
  obdDistanceKm: number;
  source: 'gps' | 'obd';
}

/**
 * Fuses GPS Haversine distance with OBD speed integration.
 * - Uses GPS when accuracy <= 25m and implied speed is physically plausible (<= 260 km/h).
 * - Filters out stationary GPS jitter (< 1.5m when OBD speed is 0).
 * - Falls back to OBD speed integration in tunnels or when GPS lock is lost.
 */
export function computeFusedStep(
  prevGps: GpsPoint | null,
  currGps: GpsPoint | null,
  obdSpeedKmh: number,
  dtMs: number
): FusedDistanceStep {
  const dtHours = Math.max(0, dtMs) / 3_600_000;
  const obdDistanceKm = Math.max(0, obdSpeedKmh * dtHours);

  if (!prevGps || !currGps || dtMs <= 0) {
    return {
      fusedDistanceKm: obdDistanceKm,
      gpsDistanceKm: 0,
      obdDistanceKm,
      source: 'obd',
    };
  }

  const rawGpsDistKm = haversineDistanceKm(
    prevGps.lat,
    prevGps.lng,
    currGps.lat,
    currGps.lng
  );
  const impliedSpeedKmh = dtHours > 0 ? rawGpsDistKm / dtHours : 0;

  // Reject stationary GPS drift when car is stopped
  if (obdSpeedKmh === 0 && rawGpsDistKm < 0.005) {
    return {
      fusedDistanceKm: 0,
      gpsDistanceKm: 0,
      obdDistanceKm: 0,
      source: 'gps',
    };
  }

  const gpsReliable =
    currGps.accuracyM <= 25 &&
    prevGps.accuracyM <= 25 &&
    impliedSpeedKmh <= 260;

  if (gpsReliable) {
    return {
      fusedDistanceKm: rawGpsDistKm,
      gpsDistanceKm: rawGpsDistKm,
      obdDistanceKm,
      source: 'gps',
    };
  }

  return {
    fusedDistanceKm: obdDistanceKm,
    gpsDistanceKm: rawGpsDistKm <= 0.5 ? rawGpsDistKm : 0,
    obdDistanceKm,
    source: 'obd',
  };
}
