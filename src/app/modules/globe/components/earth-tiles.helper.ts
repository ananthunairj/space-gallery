import * as THREE from 'three';
import { cartesianToLatLon, latLonToCartesian } from '../../../core/helpers/geo-math.helper';
import { EARTH_TILE_FRAGMENT_SHADER, EARTH_TILE_VERTEX_SHADER } from './earth-shaders';

interface TileEntry {
  key: string;
  z: number;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  texture: THREE.Texture;
  loaded: boolean;
  lastUsedMs: number;
}

const MAX_CACHED_TILES = 84;
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;
const MAX_MERCATOR_LAT = 85.05112878;

function lonLatToTileXY(lonDeg: number, latDeg: number, z: number): { x: number; y: number } {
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

function buildSphericalMercatorPatch(
  z: number,
  tx: number,
  ty: number,
  radius: number,
  segs = 10
): THREE.BufferGeometry {
  const n = 1 << z;
  const cols = segs + 1;
  const positions = new Float32Array(cols * cols * 3);
  const normals = new Float32Array(cols * cols * 3);
  const uvs = new Float32Array(cols * cols * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uvIdx = 0;

  for (let iy = 0; iy <= segs; iy++) {
    const t = iy / segs;
    const mercY = (ty + t) / n;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - 2 * mercY)));
    const latDeg = latRad * RAD_TO_DEG;

    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const lonDeg = ((tx + u) / n) * 360 - 180;
      const pt = latLonToCartesian(latDeg, lonDeg, radius);

      positions[pIdx] = pt.x;
      positions[pIdx + 1] = pt.y;
      positions[pIdx + 2] = pt.z;

      const invR = 1 / radius;
      normals[pIdx] = pt.x * invR;
      normals[pIdx + 1] = pt.y * invR;
      normals[pIdx + 2] = pt.z * invR;
      pIdx += 3;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = 1 - t;
    }
  }

  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Streams ESRI World Imagery satellite tiles lazily when zooming close onto Earth.
 * Blends tiles smoothly onto exact spherical Mercator patches on the sunlit side.
 */
export class EarthTileOverlay {
  readonly group = new THREE.Group();

  private readonly tiles = new Map<string, TileEntry>();
  private readonly loader = new THREE.TextureLoader();
  private readonly maxAniso: number;
  private readonly baseRadius: number;

  private lastUpdateMs = 0;
  private currentTargetZoom = 0;
  private disposed = false;

  constructor(baseRadius: number, maxAniso: number) {
    this.baseRadius = baseRadius;
    this.maxAniso = maxAniso;
    this.loader.setCrossOrigin('anonymous');
  }

  update(camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3, nowMs: number): void {
    if (this.disposed) return;

    const camDist = camera.position.length();
    const targetZoom = this.pickZoomLevel(camDist);
    const layerOpacity =
      targetZoom > 0 ? THREE.MathUtils.clamp((2.82 - camDist) / 0.35, 0, 1.0) : 0;

    // Fade existing tiles smoothly toward active zoom level and sun direction
    for (const entry of this.tiles.values()) {
      entry.material.uniforms['uSunDirection'].value.copy(sunDir);
      if (entry.loaded) {
        const zoomMatch =
          entry.z === targetZoom ||
          (entry.z >= 4 && entry.z < targetZoom && entry.z >= targetZoom - 2);
        const goal = zoomMatch ? layerOpacity : 0;
        const cur = entry.material.uniforms['uOpacity'].value as number;
        entry.material.uniforms['uOpacity'].value = cur + (goal - cur) * 0.24;
      }
      entry.mesh.visible = (entry.material.uniforms['uOpacity'].value as number) > 0.01;
    }

    if (targetZoom === 0 || nowMs - this.lastUpdateMs < 110) {
      return;
    }
    this.lastUpdateMs = nowMs;
    this.currentTargetZoom = targetZoom;

    const { latDeg, lonDeg } = cartesianToLatLon(
      camera.position.x,
      camera.position.y,
      camera.position.z
    );
    const centerTile = lonLatToTileXY(lonDeg, latDeg, targetZoom);
    const n = 1 << targetZoom;
    const rad = 2;

    const offsets: Array<{ dx: number; dy: number; distSq: number }> = [];
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        offsets.push({ dx, dy, distSq: dx * dx + dy * dy });
      }
    }
    offsets.sort((a, b) => a.distSq - b.distSq);

    for (const { dx, dy } of offsets) {
      const ty = centerTile.y + dy;
      if (ty < 0 || ty >= n) continue;

      const tx = (((centerTile.x + dx) % n) + n) % n;
      const key = `${targetZoom}/${tx}/${ty}`;
      const existing = this.tiles.get(key);
      if (existing) {
        existing.lastUsedMs = nowMs;
      } else {
        this.requestTile(targetZoom, tx, ty, key, nowMs, sunDir);
      }
    }

    this.evictExcessTiles();
  }

  private pickZoomLevel(camDist: number): number {
    if (camDist < 1.455) return 10;
    if (camDist < 1.50) return 9;
    if (camDist < 1.58) return 8;
    if (camDist < 1.72) return 7;
    if (camDist < 1.95) return 6;
    if (camDist < 2.30) return 5;
    if (camDist < 2.78) return 4;
    return 0;
  }

  private requestTile(
    z: number,
    tx: number,
    ty: number,
    key: string,
    nowMs: number,
    sunDir: THREE.Vector3
  ): void {
    const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
    // Stack finer zoom levels cleanly slightly above coarser levels
    const patchRadius = this.baseRadius * (1.0005 + (z - 4) * 0.00014);

    const texture = this.loader.load(
      url,
      () => {
        if (this.disposed) return;
        const entry = this.tiles.get(key);
        if (entry) {
          entry.loaded = true;
          entry.lastUsedMs = Date.now();
        }
      },
      undefined,
      () => {
        // Silently remove failed/offline tile without blocking base globe
        const entry = this.tiles.get(key);
        if (entry) {
          this.removeEntry(entry);
        }
      }
    );
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAniso;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;

    const geometry = buildSphericalMercatorPatch(z, tx, ty, patchRadius, z <= 5 ? 14 : 10);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTileMap: { value: texture },
        uSunDirection: { value: sunDir.clone() },
        uOpacity: { value: 0 },
      },
      vertexShader: EARTH_TILE_VERTEX_SHADER,
      fragmentShader: EARTH_TILE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    this.group.add(mesh);

    this.tiles.set(key, {
      key,
      z,
      mesh,
      material,
      texture,
      loaded: false,
      lastUsedMs: nowMs,
    });
  }

  private evictExcessTiles(): void {
    if (this.tiles.size <= MAX_CACHED_TILES) return;

    const sorted = Array.from(this.tiles.values()).sort((a, b) => {
      const aKeep = a.z === this.currentTargetZoom ? 1 : 0;
      const bKeep = b.z === this.currentTargetZoom ? 1 : 0;
      if (aKeep !== bKeep) return aKeep - bKeep;
      return a.lastUsedMs - b.lastUsedMs;
    });

    const removeCount = this.tiles.size - MAX_CACHED_TILES;
    for (let i = 0; i < removeCount; i++) {
      this.removeEntry(sorted[i]);
    }
  }

  private removeEntry(entry: TileEntry): void {
    this.group.remove(entry.mesh);
    entry.mesh.geometry.dispose();
    entry.material.dispose();
    entry.texture.dispose();
    this.tiles.delete(entry.key);
  }

  dispose(): void {
    this.disposed = true;
    for (const entry of Array.from(this.tiles.values())) {
      this.removeEntry(entry);
    }
  }
}
