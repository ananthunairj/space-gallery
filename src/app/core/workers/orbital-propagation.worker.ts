/// <reference lib="webworker" />

import * as satellite from 'satellite.js';

interface OrbitalRequestMessage {
  requestId: number;
  noradId: string;
  tle1: string;
  tle2: string;
  timestampMs: number;
}

interface CachedSatRec {
  tle1: string;
  tle2: string;
  satrec: satellite.SatRec;
  periodMinutes: number;
}

const satCache = new Map<string, CachedSatRec>();

addEventListener('message', ({ data }: MessageEvent<OrbitalRequestMessage>) => {
  const { requestId, noradId, tle1, tle2, timestampMs } = data;
  let cached = satCache.get(noradId);
  if (!cached || cached.tle1 !== tle1 || cached.tle2 !== tle2) {
    const satrec = satellite.twoline2satrec(tle1, tle2);
    const meanMotionRevPerDay = parseFloat(tle2.substring(52, 63)) || 15;
    cached = {
      tle1,
      tle2,
      satrec,
      periodMinutes: 1440 / meanMotionRevPerDay,
    };
    satCache.set(noradId, cached);
  }

  const date = new Date(timestampMs);
  const gmst = satellite.gstime(date);
  const pv = satellite.propagate(cached.satrec, date);
  if (!pv || !pv.position || typeof pv.position === 'boolean') {
    postMessage({ requestId, noradId, ok: false });
    return;
  }

  const geodetic = satellite.eciToGeodetic(pv.position, gmst);
  const latDeg = satellite.radiansToDegrees(geodetic.latitude);
  const lonDeg = satellite.radiansToDegrees(geodetic.longitude);
  const altKm = geodetic.height;

  let velocityKmS = 7.6;
  if (pv.velocity && typeof pv.velocity !== 'boolean') {
    const { x, y, z } = pv.velocity;
    velocityKmS = Math.sqrt(x * x + y * y + z * z);
  }

  postMessage({
    requestId,
    noradId,
    ok: true,
    latDeg,
    lonDeg,
    altKm,
    velocityKmS,
    periodMinutes: cached.periodMinutes,
  });
});
