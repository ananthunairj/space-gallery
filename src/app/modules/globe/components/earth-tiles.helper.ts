import * as THREE from 'three';
import { cartesianToLatLon, latLonToCartesian } from '../../../core/helpers/geo-math.helper';
import { environment } from '../../../environments/environment';
import { EARTH_TILE_FRAGMENT_SHADER, EARTH_TILE_VERTEX_SHADER } from './earth-shaders';

export type EarthMapStyle = 'satellite' | 'terrain';

interface TileEntry {
  key: string;
  z: number;
  mesh?: THREE.Mesh;
  material?: THREE.ShaderMaterial;
  texture?: THREE.Texture;
  loaded: boolean;
  wanted: boolean;
  lastUsedMs: number;
}

type TileWorkerResponse =
  | { type: 'loaded'; key: string; bitmap: ImageBitmap }
  | { type: 'error'; key: string };

const MAX_CACHED_TILES = 160;
const MAX_ACTIVE_VIEW_TILES = 30;
const MAX_FAILED_KEYS = 240;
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

/**
 * Builds an origin-relative (RTE) spherical Mercator tile patch where vertices are stored
 * as small deltas around the double-precision tile center to eliminate float32 jitter at z=17.
 */
function buildOriginRelativeMercatorPatch(
  z: number,
  tx: number,
  ty: number,
  radius: number,
  segs: number
): { geometry: THREE.BufferGeometry; centerPt: { x: number; y: number; z: number } } {
  const n = 1 << z;
  const centerMercY = (ty + 0.5) / n;
  const centerLatDeg = Math.atan(Math.sinh(Math.PI * (1 - 2 * centerMercY))) * RAD_TO_DEG;
  const centerLonDeg = ((tx + 0.5) / n) * 360 - 180;
  const centerPt = latLonToCartesian(centerLatDeg, centerLonDeg, radius);

  const cols = segs + 1;
  const positions = new Float32Array(cols * cols * 3);
  const normals = new Float32Array(cols * cols * 3);
  const uvs = new Float32Array(cols * cols * 2);
  const indices: number[] = [];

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

  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return { geometry, centerPt };
}

/**
 * Streams high-resolution Mapbox Satellite Streets / Terrain tiles lazily via a Web Worker
 * covering 100% of the visible camera frustum without rectangular gaps or twilight washout.
 */
export class EarthTileOverlay {
  readonly group = new THREE.Group();
  readonly usesMapbox: boolean;

  private readonly tiles = new Map<string, TileEntry>();
  private readonly failedKeys = new Set<string>();
  private readonly mapboxToken: string;
  private readonly useRetina: boolean;
  private readonly maxAniso: number;
  private readonly baseRadius: number;
  private readonly latestSunDir = new THREE.Vector3(1, 0, 0);
  private readonly neutralNormalTex: THREE.DataTexture;

  private activeNormalMap: THREE.Texture;
  private mapStyle: EarthMapStyle = 'satellite';
  private tileWorker?: Worker;
  private fallbackLoader?: THREE.TextureLoader;
  private lastUpdateMs = 0;
  private currentTargetZoom = 0;
  private currentMapClarity = 0;
  private currentTerrainStrength = 0.35;
  private disposed = false;

  constructor(baseRadius: number, maxAniso: number) {
    this.baseRadius = baseRadius;
    this.maxAniso = maxAniso;
    this.mapboxToken =
      (environment.tokens as { mapBox?: string } | undefined)?.mapBox?.trim() ?? '';
    this.usesMapbox = Boolean(this.mapboxToken);

    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & {
            connection?: { saveData?: boolean; effectiveType?: string };
          }).connection
        : undefined;
    const isSlowNet = Boolean(
      conn &&
        (conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g')
    );
    // Clamp retina flag without restricting @2x to extreme zoom so z=4..17 stay HD on screen
    this.useRetina = !isSlowNet;

    this.neutralNormalTex = new THREE.DataTexture(
      new Uint8Array([128, 128, 255, 255]),
      1,
      1,
      THREE.RGBAFormat
    );
    this.neutralNormalTex.needsUpdate = true;
    this.activeNormalMap = this.neutralNormalTex;
  }

  get style(): EarthMapStyle {
    return this.mapStyle;
  }

  setNormalMap(normalMap: THREE.Texture | null): void {
    this.activeNormalMap = normalMap ?? this.neutralNormalTex;
    for (const entry of this.tiles.values()) {
      if (entry.material) {
        entry.material.uniforms['uNormalMap'].value = this.activeNormalMap;
      }
    }
  }

  setStyle(nextStyle: EarthMapStyle): void {
    if (this.mapStyle === nextStyle) return;
    this.mapStyle = nextStyle;
    this.failedKeys.clear();
    this.tileWorker?.postMessage({ type: 'cancelAll' });
    for (const entry of Array.from(this.tiles.values())) {
      this.removeEntry(entry);
    }
    this.lastUpdateMs = 0;
  }

  update(camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3, nowMs: number): void {
    if (this.disposed) return;

    this.latestSunDir.copy(sunDir);
    const camDist = camera.position.length();
    const alt = camDist - this.baseRadius;
    const { latDeg, lonDeg } = cartesianToLatLon(
      camera.position.x,
      camera.position.y,
      camera.position.z
    );

    const { targetZoom, dxMin, dxMax, dyMin, dyMax } = this.computeViewportCoverage(
      camera,
      camDist,
      latDeg,
      lonDeg
    );
    const layerOpacity =
      targetZoom > 0 ? THREE.MathUtils.clamp((2.82 - camDist) / 0.32, 0, 1.0) : 0;

    // Quickly brighten map clarity once zoomed in so HD tiles never look dark/muddy at dusk
    this.currentMapClarity =
      targetZoom > 0 ? THREE.MathUtils.clamp((2.72 - camDist) / 0.42, 0, 1.0) : 0;
    this.currentTerrainStrength =
      this.mapStyle === 'terrain'
        ? 0.14
        : targetZoom >= 13
          ? 0.16
          : 0.75;

    let targetWantedCount = 0;
    let targetReadyCount = 0;
    for (const entry of this.tiles.values()) {
      if (entry.z === targetZoom && entry.wanted) {
        targetWantedCount++;
        if (entry.loaded) {
          targetReadyCount++;
        }
      }
    }
    const allTargetLoaded = targetWantedCount > 0 && targetReadyCount === targetWantedCount;

    for (const entry of this.tiles.values()) {
      if (!entry.loaded || !entry.material || !entry.mesh) continue;

      entry.material.uniforms['uSunDirection'].value.copy(sunDir);
      entry.material.uniforms['uMapClarity'].value = this.currentMapClarity;
      entry.material.uniforms['uTerrainStrength'].value = this.currentTerrainStrength;

      let goal = 0;
      if (targetZoom > 0) {
        if (entry.z === targetZoom) {
          goal = layerOpacity;
        } else if (entry.z >= 3 && entry.z < targetZoom && entry.z >= targetZoom - 4) {
          goal = allTargetLoaded ? 0 : layerOpacity;
        } else if (entry.z > targetZoom && entry.z <= targetZoom + 2) {
          goal = allTargetLoaded ? 0 : layerOpacity * 0.55;
        }
      }

      const cur = entry.material.uniforms['uOpacity'].value as number;
      const next = cur + (goal - cur) * 0.28;
      entry.material.uniforms['uOpacity'].value = next;
      entry.mesh.visible = next > 0.01;
    }

    const zoomChanged = targetZoom !== this.currentTargetZoom;
    if (!zoomChanged && alt > 0.0001 && nowMs - this.lastUpdateMs < 85) {
      return;
    }
    this.lastUpdateMs = nowMs;
    this.currentTargetZoom = targetZoom;

    if (targetZoom === 0) {
      this.cancelAllPending();
      return;
    }

    const centerTile = lonLatToTileXY(lonDeg, latDeg, targetZoom);
    const n = 1 << targetZoom;

    const offsets: Array<{ dx: number; dy: number; distSq: number }> = [];
    const wantedKeys = new Set<string>();
    for (let dy = dyMin; dy <= dyMax; dy++) {
      const ty = centerTile.y + dy;
      if (ty < 0 || ty >= n) continue;
      for (let dx = dxMin; dx <= dxMax; dx++) {
        const tx = (((centerTile.x + dx) % n) + n) % n;
        const key = `${targetZoom}/${tx}/${ty}`;
        if (wantedKeys.has(key)) continue;
        wantedKeys.add(key);
        offsets.push({ dx, dy, distSq: dx * dx + dy * dy });
      }
    }

    // Cancel stale or skipped-zoom pending fetches immediately before queueing new tiles
    const cancelKeys: string[] = [];
    for (const entry of this.tiles.values()) {
      entry.wanted = wantedKeys.has(entry.key);
      if (!entry.loaded && !entry.wanted) {
        cancelKeys.push(entry.key);
        this.tiles.delete(entry.key);
      }
    }
    if (cancelKeys.length > 0 && this.tileWorker) {
      this.tileWorker.postMessage({ type: 'cancel', keys: cancelKeys });
    }

    // Queue farthest-first so LIFO worker queue pops center viewport tiles first
    offsets.sort((a, b) => b.distSq - a.distSq);

    for (const { dx, dy } of offsets) {
      const ty = centerTile.y + dy;
      const tx = (((centerTile.x + dx) % n) + n) % n;
      const key = `${targetZoom}/${tx}/${ty}`;

      const existing = this.tiles.get(key);
      if (existing) {
        existing.lastUsedMs = nowMs;
        continue;
      }
      if (this.failedKeys.has(key)) {
        continue;
      }

      this.requestTile(targetZoom, tx, ty, key, nowMs);
    }

    this.evictExcessTiles();
  }

  /**
   * Computes exact zoom level and asymmetric sub-tile grid bounds (dxMin..dxMax, dyMin..dyMax)
   * so tiles always cover 100% of the viewport without requesting extra off-screen rings.
   */
  private computeViewportCoverage(
    camera: THREE.PerspectiveCamera,
    camDist: number,
    latDeg: number,
    lonDeg: number
  ): { targetZoom: number; dxMin: number; dxMax: number; dyMin: number; dyMax: number } {
    let z = this.pickZoomLevel(camDist);
    if (z === 0) {
      return { targetZoom: 0, dxMin: 0, dxMax: 0, dyMin: 0, dyMax: 0 };
    }

    const r = Math.max(1.0001, camDist / this.baseRadius);
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const halfFovV = Math.atan(tanHalfV);
    const halfFovH = Math.atan(tanHalfV * Math.max(0.7, camera.aspect));
    const halfFovDiag = Math.atan(tanHalfV * Math.hypot(camera.aspect, 1));
    const horizonAngle = Math.acos(1 / r);

    const arcForRay = (alpha: number): number =>
      r * Math.sin(alpha) >= 1 ? horizonAngle : Math.asin(r * Math.sin(alpha)) - alpha;

    const arcV = Math.min(horizonAngle, arcForRay(halfFovV) * 0.78 + arcForRay(halfFovDiag) * 0.28);
    const arcH = Math.min(horizonAngle, arcForRay(halfFovH) * 0.78 + arcForRay(halfFovDiag) * 0.28);
    const cosLat = Math.max(0.24, Math.cos(latDeg * DEG_TO_RAD));

    const degSpanLat = arcV * RAD_TO_DEG;
    const degSpanLon = (arcH * RAD_TO_DEG) / cosLat;
    const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latDeg));
    const latRad = clampedLat * DEG_TO_RAD;

    while (z >= 3) {
      const n = 1 << z;
      const tileLonDeg = 360 / n;
      const tileLatDeg = tileLonDeg * cosLat;
      const fracX = (((lonDeg + 180) / 360) * n) % 1;
      const mercYNorm = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2;
      const fracY = (mercYNorm * n) % 1;

      const spanTilesX = degSpanLon / tileLonDeg;
      const spanTilesY = degSpanLat / tileLatDeg;
      const maxHalf = Math.max(1, n >> 1);

      const dxMin = -Math.min(maxHalf, Math.max(1, Math.ceil(Math.max(0, spanTilesX - fracX))));
      const dxMax = Math.min(maxHalf, Math.max(1, Math.ceil(Math.max(0, spanTilesX - (1 - fracX)))));
      const dyMin = -Math.min(maxHalf, Math.max(1, Math.ceil(Math.max(0, spanTilesY - fracY))));
      const dyMax = Math.min(maxHalf, Math.max(1, Math.ceil(Math.max(0, spanTilesY - (1 - fracY)))));

      const count = (dxMax - dxMin + 1) * (dyMax - dyMin + 1);
      if (count <= MAX_ACTIVE_VIEW_TILES || z === 3) {
        return { targetZoom: z, dxMin, dxMax, dyMin, dyMax };
      }
      z--;
    }

    return { targetZoom: 3, dxMin: -2, dxMax: 2, dyMin: -2, dyMax: 2 };
  }

  private pickZoomLevel(camDist: number): number {
    const alt = camDist - this.baseRadius;
    if (alt > 1.43) return 0;
    if (alt <= 0.00072) return 17;
    if (alt <= 0.00145) return 16;
    if (alt <= 0.0029) return 15;
    if (alt <= 0.0058) return 14;
    if (alt <= 0.0115) return 13;
    if (alt <= 0.023) return 12;
    if (alt <= 0.045) return 11;
    if (alt <= 0.088) return 10;
    if (alt <= 0.165) return 9;
    if (alt <= 0.30) return 8;
    if (alt <= 0.50) return 7;
    if (alt <= 0.78) return 6;
    if (alt <= 1.10) return 5;
    return 4;
  }

  private ensureWorker(): Worker | null {
    if (this.tileWorker) return this.tileWorker;
    if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') {
      return null;
    }

    try {
      const worker = new Worker(new URL('../workers/earth-tile.worker', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<TileWorkerResponse>) => {
        const msg = event.data;
        if (!msg) return;

        if (msg.type === 'loaded') {
          this.handleWorkerBitmap(msg.key, msg.bitmap);
        } else if (msg.type === 'error') {
          this.recordTileError(msg.key);
        }
      };
      worker.onerror = () => {
        this.tileWorker?.terminate();
        this.tileWorker = undefined;
      };
      this.tileWorker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  private buildTileUrls(
    z: number,
    tx: number,
    ty: number
  ): { url: string; fallbackUrl?: string } {
    const esriUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
    if (!this.mapboxToken) {
      return { url: esriUrl };
    }
    const styleId = this.mapStyle === 'terrain' ? 'outdoors-v12' : 'satellite-streets-v12';
    // Use HD @2x (1024px) tiles across all zooms when not on constrained 2G/Save-Data connections
    const scaleSuffix = this.useRetina ? '@2x' : '';
    const mapboxUrl = `https://api.mapbox.com/styles/v1/mapbox/${styleId}/tiles/512/${z}/${tx}/${ty}${scaleSuffix}?access_token=${encodeURIComponent(
      this.mapboxToken
    )}`;
    return { url: mapboxUrl, fallbackUrl: esriUrl };
  }

  private requestTile(z: number, tx: number, ty: number, key: string, nowMs: number): void {
    const { url, fallbackUrl } = this.buildTileUrls(z, tx, ty);
    this.tiles.set(key, {
      key,
      z,
      loaded: false,
      wanted: true,
      lastUsedMs: nowMs,
    });

    const worker = this.ensureWorker();
    if (worker) {
      worker.postMessage({ type: 'request', key, url, fallbackUrl });
      return;
    }

    this.loadTileMainThreadFallback(z, tx, ty, key, url, fallbackUrl);
  }

  private handleWorkerBitmap(key: string, bitmap: ImageBitmap): void {
    const entry = this.tiles.get(key);
    if (this.disposed || !entry) {
      bitmap.close();
      return;
    }

    const parts = key.split('/');
    const z = Number(parts[0]);
    const tx = Number(parts[1]);
    const ty = Number(parts[2]);

    const texture = new THREE.Texture(bitmap);
    this.configureTexture(texture);
    this.mountTileMesh(entry, z, tx, ty, texture);
  }

  private loadTileMainThreadFallback(
    z: number,
    tx: number,
    ty: number,
    key: string,
    url: string,
    fallbackUrl?: string
  ): void {
    if (!this.fallbackLoader) {
      this.fallbackLoader = new THREE.TextureLoader();
      this.fallbackLoader.setCrossOrigin('anonymous');
    }

    const texture = this.fallbackLoader.load(
      url,
      () => {
        const entry = this.tiles.get(key);
        if (this.disposed || !entry) {
          texture.dispose();
          return;
        }
        this.mountTileMesh(entry, z, tx, ty, texture);
      },
      undefined,
      () => {
        texture.dispose();
        if (fallbackUrl && !this.disposed && this.tiles.has(key)) {
          this.loadTileMainThreadFallback(z, tx, ty, key, fallbackUrl);
        } else {
          this.recordTileError(key);
        }
      }
    );
    this.configureTexture(texture);
  }

  private configureTexture(texture: THREE.Texture): void {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAniso;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }

  private mountTileMesh(
    entry: TileEntry,
    z: number,
    tx: number,
    ty: number,
    texture: THREE.Texture
  ): void {
    const patchRadius =
      this.baseRadius + (z <= 5 ? 0.00038 : 0.00016) + z * 0.000005;
    const segs = z <= 4 ? 22 : z <= 6 ? 16 : z <= 9 ? 10 : 6;
    const { geometry, centerPt } = buildOriginRelativeMercatorPatch(
      z,
      tx,
      ty,
      patchRadius,
      segs
    );

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTileMap: { value: texture },
        uNormalMap: { value: this.activeNormalMap },
        uSunDirection: { value: this.latestSunDir.clone() },
        uOpacity: { value: 0 },
        uMapClarity: { value: this.currentMapClarity },
        uTerrainStrength: { value: this.currentTerrainStrength },
      },
      vertexShader: EARTH_TILE_VERTEX_SHADER,
      fragmentShader: EARTH_TILE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(centerPt.x, centerPt.y, centerPt.z);
    mesh.renderOrder = z;
    mesh.visible = false;
    this.group.add(mesh);

    entry.mesh = mesh;
    entry.material = material;
    entry.texture = texture;
    entry.loaded = true;
    entry.lastUsedMs = Date.now();
  }

  private recordTileError(key: string): void {
    this.tiles.delete(key);
    if (this.failedKeys.size >= MAX_FAILED_KEYS) {
      this.failedKeys.clear();
    }
    this.failedKeys.add(key);
  }

  private cancelAllPending(): void {
    const cancelKeys: string[] = [];
    for (const entry of this.tiles.values()) {
      entry.wanted = false;
      if (!entry.loaded) {
        cancelKeys.push(entry.key);
        this.tiles.delete(entry.key);
      }
    }
    if (cancelKeys.length > 0 && this.tileWorker) {
      this.tileWorker.postMessage({ type: 'cancel', keys: cancelKeys });
    }
  }

  private evictExcessTiles(): void {
    if (this.tiles.size <= MAX_CACHED_TILES) return;

    const sorted = Array.from(this.tiles.values()).sort((a, b) => {
      const aPin = a.wanted || a.z === this.currentTargetZoom ? 1 : 0;
      const bPin = b.wanted || b.z === this.currentTargetZoom ? 1 : 0;
      if (aPin !== bPin) return aPin - bPin;
      return a.lastUsedMs - b.lastUsedMs;
    });

    const removeCount = this.tiles.size - MAX_CACHED_TILES;
    for (let i = 0; i < removeCount; i++) {
      const entry = sorted[i];
      if (!entry.loaded && this.tileWorker) {
        this.tileWorker.postMessage({ type: 'cancel', keys: [entry.key] });
      }
      this.removeEntry(entry);
    }
  }

  private removeEntry(entry: TileEntry): void {
    if (entry.mesh) {
      this.group.remove(entry.mesh);
      entry.mesh.geometry.dispose();
    }
    entry.material?.dispose();
    if (entry.texture) {
      const img = entry.texture.image;
      entry.texture.dispose();
      if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
        img.close();
      }
    }
    this.tiles.delete(entry.key);
  }

  dispose(): void {
    this.disposed = true;
    this.tileWorker?.postMessage({ type: 'cancelAll' });
    this.tileWorker?.terminate();
    this.tileWorker = undefined;
    this.neutralNormalTex.dispose();

    for (const entry of Array.from(this.tiles.values())) {
      this.removeEntry(entry);
    }
  }
}
