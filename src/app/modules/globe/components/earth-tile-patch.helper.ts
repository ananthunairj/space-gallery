import { latLonToCartesian } from '../../../core/helpers/geo-math.helper';

export const RAD_TO_DEG = 180 / Math.PI;
export const DEG_TO_RAD = Math.PI / 180;
export const MAX_MERCATOR_LAT = 85.05112878;

export interface TilePatchBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
  centerPt: { x: number; y: number; z: number };
}

export function lonLatToTileXY(lonDeg: number, latDeg: number, z: number): { x: number; y: number } {
  const n = 1 << z;
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latDeg));
  const x = Math.floor(((lonDeg + 180) / 360) * n);
  const latRad = clampedLat * DEG_TO_RAD;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return {
    x: ((x % n) + n) % n,
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

/**
 * Builds origin-relative (RTE) spherical Mercator tile TypedArrays off the main thread.
 * Vertices are stored as small deltas around centerPt to eliminate float32 jitter at z=17.
 */
export function buildTilePatchBuffers(
  z: number,
  tx: number,
  ty: number,
  radius: number,
  segs: number
): TilePatchBuffers {
  const n = 1 << z;
  const centerMercY = (ty + 0.5) / n;
  const centerLatDeg = Math.atan(Math.sinh(Math.PI * (1 - 2 * centerMercY))) * RAD_TO_DEG;
  const centerLonDeg = ((tx + 0.5) / n) * 360 - 180;
  const centerPt = latLonToCartesian(centerLatDeg, centerLonDeg, radius);

  const cols = segs + 1;
  const positions = new Float32Array(cols * cols * 3);
  const normals = new Float32Array(cols * cols * 3);
  const uvs = new Float32Array(cols * cols * 2);
  const indices = new Uint16Array(segs * segs * 6);

  let pIdx = 0;
  let uvIdx = 0;
  const invR = 1 / radius;

  for (let iy = 0; iy <= segs; iy++) {
    const t = iy / segs;
    const mercY = (ty + t) / n;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - 2 * mercY)));
    const latDeg = latRad * RAD_TO_DEG;

    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const lonDeg = ((tx + u) / n) * 360 - 180;
      const pt = latLonToCartesian(latDeg, lonDeg, radius);

      positions[pIdx] = pt.x - centerPt.x;
      positions[pIdx + 1] = pt.y - centerPt.y;
      positions[pIdx + 2] = pt.z - centerPt.z;

      normals[pIdx] = pt.x * invR;
      normals[pIdx + 1] = pt.y * invR;
      normals[pIdx + 2] = pt.z * invR;
      pIdx += 3;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = 1 - t;
    }
  }

  let idx = 0;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices[idx++] = a;
      indices[idx++] = c;
      indices[idx++] = b;
      indices[idx++] = b;
      indices[idx++] = c;
      indices[idx++] = d;
    }
  }

  return { positions, normals, uvs, indices, centerPt };
}
