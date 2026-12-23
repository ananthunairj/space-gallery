const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export interface CartesianPoint {
  x: number;
  y: number;
  z: number;
}

export function latLonToCartesian(
  latDeg: number,
  lonDeg: number,
  radius: number
): CartesianPoint {
  const latRad = latDeg * DEG_TO_RAD;
  const lonRad = lonDeg * DEG_TO_RAD;
  const cosLat = Math.cos(latRad);
  return {
    x: radius * cosLat * Math.cos(lonRad),
    y: radius * Math.sin(latRad),
    z: -radius * cosLat * Math.sin(lonRad),
  };
}

export function cartesianToLatLon(
  x: number,
  y: number,
  z: number
): { latDeg: number; lonDeg: number } {
  const r = Math.sqrt(x * x + y * y + z * z) || 1;
  const clampedY = Math.max(-1, Math.min(1, y / r));
  return {
    latDeg: Math.asin(clampedY) * RAD_TO_DEG,
    lonDeg: Math.atan2(-z, x) * RAD_TO_DEG,
  };
}

export function scaleSatelliteRadius(altKm: number, earthRadius: number): number {
  const altitudeOffset = Math.min(0.95, 0.085 + Math.log1p(Math.max(0, altKm) / 350) * 0.175);
  return earthRadius + altitudeOffset;
}

export function formatLatLon(latDeg: number, lonDeg: number, decimals = 2): string {
  const latSuffix = latDeg >= 0 ? 'N' : 'S';
  const lonSuffix = lonDeg >= 0 ? 'E' : 'W';
  return `${Math.abs(latDeg).toFixed(decimals)}°${latSuffix}, ${Math.abs(lonDeg).toFixed(decimals)}°${lonSuffix}`;
}

export function computeLocalSolarTime(utcDate: Date, lonDeg: number): string {
  const utcHours =
    utcDate.getUTCHours() + utcDate.getUTCMinutes() / 60 + lonDeg / 15;
  const normalized = ((utcHours % 24) + 24) % 24;
  const hh = Math.floor(normalized);
  const mm = Math.floor((normalized - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
