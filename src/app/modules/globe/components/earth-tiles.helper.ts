import * as THREE from 'three';
import { cartesianToLatLon } from '../../../core/helpers/geo-math.helper';
import { environment } from '../../../environments/environment';
import { EARTH_TILE_FRAGMENT_SHADER, EARTH_TILE_VERTEX_SHADER } from './earth-shaders';
import {
  buildTilePatchBuffers,
  DEG_TO_RAD,
  lonLatToTileXY,
  MAX_MERCATOR_LAT,
  RAD_TO_DEG,
  TilePatchBuffers,
} from './earth-tile-patch.helper';

export type EarthMapStyle = 'satellite' | 'terrain';

interface TileEntry {
  key: string;
  z: number;
  tx: number;
  ty: number;
  mesh?: THREE.Mesh;
  material?: THREE.ShaderMaterial;
  texture?: THREE.Texture;
  loaded: boolean;
  hdRequested: boolean;
  hdLoaded: boolean;
  wanted: boolean;
  lastUsedMs: number;
}

type TileWorkerResponse =
  | {
      type: 'loaded';
      epoch: number;
      key: string;
      bitmap: ImageBitmap;
      positions?: Float32Array;
      normals?: Float32Array;
      uvs?: Float32Array;
      indices?: Uint16Array;
      centerPt?: { x: number; y: number; z: number };
    }
  | { type: 'error'; epoch: number; key: string };

const MAX_CACHED_TILES = 160;
const MAX_ACTIVE_VIEW_TILES = 30;
const MAX_FAILED_KEYS = 240;
const TILE_WORKER_POOL_SIZE = 3;
const HD_SUFFIX = '@2x';

/**
 * Streams Mapbox Satellite Streets / Terrain tiles across a multi-worker HTTP/2 pool
 * with off-thread ImageBitmap decoding + RTE geometry construction and progressive @1x -> @2x HD upgrades.
 */
export class EarthTileOverlay {
  readonly group = new THREE.Group();
  readonly usesMapbox: boolean;

  private readonly tiles = new Map<string, TileEntry>();
  private readonly pendingWorkerByKey = new Map<string, number>();
  private readonly failedKeys = new Set<string>();
  private readonly mapboxToken: string;
  private readonly useRetina: boolean;
  private readonly maxAniso: number;
  private readonly baseRadius: number;
  private readonly latestSunDir = new THREE.Vector3(1, 0, 0);
  private readonly neutralNormalTex: THREE.DataTexture;

  private activeNormalMap: THREE.Texture;
  private mapStyle: EarthMapStyle = 'satellite';
  private styleEpoch = 0;
  private workerPool: Worker[] = [];
  private workersFailed = false;
  private nextWorkerIdx = 0;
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
    this.styleEpoch++;
    this.failedKeys.clear();
    this.pendingWorkerByKey.clear();
    for (const w of this.workerPool) {
      w.postMessage({ type: 'cancelAll' });
    }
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
      // Fast 0.48 transition avoids sluggish block-by-block pop-in
      const next = Math.abs(goal - cur) < 0.02 ? goal : cur + (goal - cur) * 0.48;
      entry.material.uniforms['uOpacity'].value = next;
      entry.mesh.visible = next > 0.01;
    }

    const zoomChanged = targetZoom !== this.currentTargetZoom;
    if (!zoomChanged && alt > 0.0001 && nowMs - this.lastUpdateMs < 55) {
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

    // Cancel stale fast fetches & stale HD upgrades immediately across worker pool
    const cancelKeys: string[] = [];
    for (const entry of this.tiles.values()) {
      entry.wanted = wantedKeys.has(entry.key);
      if (!entry.wanted) {
        if (!entry.loaded) {
          cancelKeys.push(entry.key);
          this.tiles.delete(entry.key);
        }
        if (entry.hdRequested && !entry.hdLoaded) {
          entry.hdRequested = false;
          cancelKeys.push(`${entry.key}${HD_SUFFIX}`);
        }
      }
    }
    this.dispatchCancelKeys(cancelKeys);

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

      this.requestFastTile(targetZoom, tx, ty, key, nowMs);
    }

    // Stage 2: Once fast 512px viewport tiles fill 100% of screen, silently upgrade to @2x Retina HD
    if (this.useRetina && this.mapboxToken && allTargetLoaded) {
      for (const { dx, dy } of offsets) {
        const ty = centerTile.y + dy;
        const tx = (((centerTile.x + dx) % n) + n) % n;
        const key = `${targetZoom}/${tx}/${ty}`;
        const entry = this.tiles.get(key);
        if (entry && entry.loaded && !entry.hdRequested && !entry.hdLoaded) {
          this.requestHdUpgrade(entry);
        }
      }
    }

    this.evictExcessTiles();
  }

  /**
   * Computes exact zoom level and asymmetric sub-tile grid bounds (dxMin..dxMax, dyMin..dyMax)
   * so tiles cover 100% of the viewport cleanly while bounding concurrent requests.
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

  private ensureWorkerPool(): Worker[] | null {
    if (this.workerPool.length > 0) return this.workerPool;
    if (
      this.workersFailed ||
      typeof Worker === 'undefined' ||
      typeof createImageBitmap === 'undefined'
    ) {
      return null;
    }

    try {
      const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
      const poolSize = Math.min(TILE_WORKER_POOL_SIZE, Math.max(2, Math.floor(cores / 2)));

      for (let idx = 0; idx < poolSize; idx++) {
        const worker = new Worker(new URL('../workers/earth-tile.worker', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = (event: MessageEvent<TileWorkerResponse>) => {
          const msg = event.data;
          if (!msg) return;
          if (msg.epoch !== this.styleEpoch) {
            if (msg.type === 'loaded') msg.bitmap.close();
            return;
          }
          this.pendingWorkerByKey.delete(msg.key);

          if (msg.type === 'loaded') {
            this.handleWorkerResponse(msg);
          } else if (msg.type === 'error') {
            this.handleWorkerError(msg.key);
          }
        };
        worker.onerror = () => {
          this.workersFailed = true;
          this.terminateWorkers();
        };
        this.workerPool.push(worker);
      }
      return this.workerPool;
    } catch {
      this.workersFailed = true;
      this.terminateWorkers();
      return null;
    }
  }

  private dispatchCancelKeys(keys: string[]): void {
    if (keys.length === 0 || this.workerPool.length === 0) return;

    const buckets = new Map<number, string[]>();
    for (const key of keys) {
      const workerIdx = this.pendingWorkerByKey.get(key);
      if (workerIdx === undefined) continue;
      this.pendingWorkerByKey.delete(key);
      let bucket = buckets.get(workerIdx);
      if (!bucket) {
        bucket = [];
        buckets.set(workerIdx, bucket);
      }
      bucket.push(key);
    }

    for (const [workerIdx, workerKeys] of buckets.entries()) {
      this.workerPool[workerIdx]?.postMessage({ type: 'cancel', keys: workerKeys });
    }
  }

  private buildTileUrls(
    z: number,
    tx: number,
    ty: number,
    hdRetina: boolean
  ): { url: string; fallbackUrl?: string } {
    const esriUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
    if (!this.mapboxToken) {
      return { url: esriUrl };
    }
    const styleId = this.mapStyle === 'terrain' ? 'outdoors-v12' : 'satellite-streets-v12';
    const scaleSuffix = hdRetina ? '@2x' : '';
    const mapboxUrl = `https://api.mapbox.com/styles/v1/mapbox/${styleId}/tiles/512/${z}/${tx}/${ty}${scaleSuffix}?access_token=${encodeURIComponent(
      this.mapboxToken
    )}`;
    return { url: mapboxUrl, fallbackUrl: hdRetina ? undefined : esriUrl };
  }

  private getPatchParams(z: number): { radius: number; segs: number } {
    const radius = this.baseRadius + (z <= 5 ? 0.00038 : 0.00016) + z * 0.000005;
    const segs = z <= 4 ? 22 : z <= 6 ? 16 : z <= 9 ? 10 : 6;
    return { radius, segs };
  }

  private requestFastTile(z: number, tx: number, ty: number, key: string, nowMs: number): void {
    const { url, fallbackUrl } = this.buildTileUrls(z, tx, ty, false);
    this.tiles.set(key, {
      key,
      z,
      tx,
      ty,
      loaded: false,
      hdRequested: false,
      hdLoaded: !this.useRetina || !this.mapboxToken,
      wanted: true,
      lastUsedMs: nowMs,
    });

    const pool = this.ensureWorkerPool();
    if (pool && pool.length > 0) {
      const workerIdx = this.nextWorkerIdx % pool.length;
      this.nextWorkerIdx++;
      const { radius, segs } = this.getPatchParams(z);
      this.pendingWorkerByKey.set(key, workerIdx);
      pool[workerIdx].postMessage({
        type: 'request',
        epoch: this.styleEpoch,
        key,
        url,
        fallbackUrl,
        z,
        tx,
        ty,
        radius,
        segs,
        buildGeometry: true,
      });
      return;
    }

    this.loadTileMainThreadFallback(z, tx, ty, key, url, fallbackUrl);
  }

  private requestHdUpgrade(entry: TileEntry): void {
    const pool = this.ensureWorkerPool();
    if (!pool || pool.length === 0) return;

    entry.hdRequested = true;
    const hdKey = `${entry.key}${HD_SUFFIX}`;
    const { url } = this.buildTileUrls(entry.z, entry.tx, entry.ty, true);
    const workerIdx = this.nextWorkerIdx % pool.length;
    this.nextWorkerIdx++;
    this.pendingWorkerByKey.set(hdKey, workerIdx);

    pool[workerIdx].postMessage({
      type: 'request',
      epoch: this.styleEpoch,
      key: hdKey,
      url,
      z: entry.z,
      tx: entry.tx,
      ty: entry.ty,
      radius: this.baseRadius,
      segs: 1,
      buildGeometry: false,
    });
  }

  private handleWorkerResponse(
    msg: Extract<TileWorkerResponse, { type: 'loaded' }>
  ): void {
    if (msg.key.endsWith(HD_SUFFIX)) {
      const baseKey = msg.key.slice(0, -HD_SUFFIX.length);
      const entry = this.tiles.get(baseKey);
      if (this.disposed || !entry || !entry.material || !entry.loaded) {
        msg.bitmap.close();
        return;
      }

      const oldTex = entry.texture;
      const hiTex = new THREE.Texture(msg.bitmap);
      this.configureTexture(hiTex);
      entry.material.uniforms['uTileMap'].value = hiTex;
      entry.texture = hiTex;
      entry.hdLoaded = true;
      entry.lastUsedMs = Date.now();

      if (oldTex) {
        const oldImg = oldTex.image;
        oldTex.dispose();
        if (typeof ImageBitmap !== 'undefined' && oldImg instanceof ImageBitmap) {
          oldImg.close();
        }
      }
      return;
    }

    const entry = this.tiles.get(msg.key);
    if (this.disposed || !entry) {
      msg.bitmap.close();
      return;
    }

    const texture = new THREE.Texture(msg.bitmap);
    this.configureTexture(texture);

    if (msg.positions && msg.normals && msg.uvs && msg.indices && msg.centerPt) {
      this.mountTileFromWorkerBuffers(entry, texture, {
        positions: msg.positions,
        normals: msg.normals,
        uvs: msg.uvs,
        indices: msg.indices,
        centerPt: msg.centerPt,
      });
    } else {
      const { radius, segs } = this.getPatchParams(entry.z);
      const patch = buildTilePatchBuffers(entry.z, entry.tx, entry.ty, radius, segs);
      this.mountTileFromWorkerBuffers(entry, texture, patch);
    }
  }

  private handleWorkerError(key: string): void {
    if (key.endsWith(HD_SUFFIX)) {
      const baseKey = key.slice(0, -HD_SUFFIX.length);
      const entry = this.tiles.get(baseKey);
      if (entry) {
        entry.hdLoaded = true;
      }
      return;
    }
    this.recordTileError(key);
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
        const { radius, segs } = this.getPatchParams(z);
        const patch = buildTilePatchBuffers(z, tx, ty, radius, segs);
        this.mountTileFromWorkerBuffers(entry, texture, patch);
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

  private mountTileFromWorkerBuffers(
    entry: TileEntry,
    texture: THREE.Texture,
    patch: TilePatchBuffers
  ): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(patch.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(patch.normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(patch.uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(patch.indices, 1));
    geometry.computeBoundingSphere();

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
    mesh.position.set(patch.centerPt.x, patch.centerPt.y, patch.centerPt.z);
    mesh.renderOrder = entry.z;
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
      if (entry.hdRequested && !entry.hdLoaded) {
        entry.hdRequested = false;
        cancelKeys.push(`${entry.key}${HD_SUFFIX}`);
      }
    }
    this.dispatchCancelKeys(cancelKeys);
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
    const cancelKeys: string[] = [];
    for (let i = 0; i < removeCount; i++) {
      const entry = sorted[i];
      if (!entry.loaded) {
        cancelKeys.push(entry.key);
      }
      if (entry.hdRequested && !entry.hdLoaded) {
        cancelKeys.push(`${entry.key}${HD_SUFFIX}`);
      }
      this.removeEntry(entry);
    }
    this.dispatchCancelKeys(cancelKeys);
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

  private terminateWorkers(): void {
    this.pendingWorkerByKey.clear();
    for (const w of this.workerPool) {
      w.postMessage({ type: 'cancelAll' });
      w.terminate();
    }
    this.workerPool = [];
  }

  dispose(): void {
    this.disposed = true;
    this.terminateWorkers();
    this.neutralNormalTex.dispose();

    for (const entry of Array.from(this.tiles.values())) {
      this.removeEntry(entry);
    }
  }
}
