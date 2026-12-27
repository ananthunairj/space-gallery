import * as THREE from 'three';
import {
  paintGslvBoosterMap,
  paintGslvFairingMap,
  paintHullPanelBumpMap,
  paintKaptonBumpMap,
  paintKaptonColorMap,
  paintSolarArrayBumpMap,
  paintSolarArrayColorMap,
} from './vehicle-texture-painter';

export interface VehiclePbrMaps {
  kaptonColor: THREE.Texture;
  kaptonBump: THREE.Texture;
  gslvBoosterMap: THREE.Texture;
  gslvFairingMap: THREE.Texture;
  hullBump: THREE.Texture;
  solarMap: THREE.Texture;
  solarBump: THREE.Texture;
}

export interface VehiclePbrBitmaps {
  kaptonColor: ImageBitmap;
  kaptonBump: ImageBitmap;
  gslvBoosterMap: ImageBitmap;
  gslvFairingMap: ImageBitmap;
  hullBump: ImageBitmap;
  solarMap: ImageBitmap;
  solarBump: ImageBitmap;
}

let cachedVehicleMaps: VehiclePbrMaps | null = null;
let mapsAreHydrated = false;
const subscribedMaterials = new Set<THREE.MeshStandardMaterial>();
const materialBinding = new WeakMap<
  THREE.MeshStandardMaterial,
  { mapKey?: keyof VehiclePbrMaps; bumpKey?: keyof VehiclePbrMaps }
>();

function makeSolidTex(r: number, g: number, b: number, srgb = false, repeat = false): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeBitmapTex(
  bitmap: ImageBitmap,
  srgb = false,
  repeat = false
): THREE.Texture {
  const tex = new THREE.Texture(bitmap);
  tex.flipY = false;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createScaledCanvas(
  logicalW: number,
  logicalH: number,
  targetW: number,
  targetH: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(targetW / logicalW, targetH / logicalH);
  return { canvas, ctx };
}

function makeMainThreadCanvasTex(
  logicalW: number,
  logicalH: number,
  targetW: number,
  targetH: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  srgb = false,
  repeat = false
): THREE.CanvasTexture {
  const { canvas, ctx } = createScaledCanvas(logicalW, logicalH, targetW, targetH);
  paint(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function bindMaterialToPbrMaps(
  mat: THREE.MeshStandardMaterial,
  mapKey?: keyof VehiclePbrMaps,
  bumpKey?: keyof VehiclePbrMaps
): THREE.MeshStandardMaterial {
  subscribedMaterials.add(mat);
  materialBinding.set(mat, { mapKey, bumpKey });
  return mat;
}

export function untrackPbrMaterial(mat: THREE.Material): void {
  if (mat instanceof THREE.MeshStandardMaterial) {
    subscribedMaterials.delete(mat);
  }
}

export function isVehiclePbrHydrated(): boolean {
  return mapsAreHydrated;
}

export function createVehiclePbrMaps(_registry: THREE.Texture[]): VehiclePbrMaps {
  if (cachedVehicleMaps) {
    return cachedVehicleMaps;
  }

  // Ultra-fast 1x1 placeholders so initial 3D vehicle paints in <1ms while Web Worker generates PBR maps
  cachedVehicleMaps = {
    kaptonColor: makeSolidTex(217, 138, 16, true, true),
    kaptonBump: makeSolidTex(128, 128, 128, false, true),
    gslvBoosterMap: makeSolidTex(229, 231, 235, true, false),
    gslvFairingMap: makeSolidTex(241, 245, 249, true, false),
    hullBump: makeSolidTex(128, 128, 128, false, true),
    solarMap: makeSolidTex(20, 44, 102, true, false),
    solarBump: makeSolidTex(128, 128, 128, false, false),
  };

  return cachedVehicleMaps;
}

function applyHydratedMaps(nextMaps: VehiclePbrMaps): void {
  const prevMaps = cachedVehicleMaps;
  cachedVehicleMaps = nextMaps;
  mapsAreHydrated = true;

  for (const mat of subscribedMaterials) {
    const binding = materialBinding.get(mat);
    if (!binding) continue;
    if (binding.mapKey) {
      mat.map = nextMaps[binding.mapKey];
    }
    if (binding.bumpKey) {
      mat.bumpMap = nextMaps[binding.bumpKey];
    }
    mat.needsUpdate = true;
  }

  if (prevMaps) {
    Object.values(prevMaps).forEach((tex) => tex.dispose());
  }
}

export function hydrateVehiclePbrFromBitmaps(bitmaps: VehiclePbrBitmaps): void {
  if (mapsAreHydrated) {
    Object.values(bitmaps).forEach((b) => b.close());
    return;
  }
  applyHydratedMaps({
    kaptonColor: makeBitmapTex(bitmaps.kaptonColor, true, true),
    kaptonBump: makeBitmapTex(bitmaps.kaptonBump, false, true),
    gslvBoosterMap: makeBitmapTex(bitmaps.gslvBoosterMap, true, false),
    gslvFairingMap: makeBitmapTex(bitmaps.gslvFairingMap, true, false),
    hullBump: makeBitmapTex(bitmaps.hullBump, false, true),
    solarMap: makeBitmapTex(bitmaps.solarMap, true, false),
    solarBump: makeBitmapTex(bitmaps.solarBump, false, false),
  });
}

export function paintVehiclePbrFallback(): void {
  if (mapsAreHydrated) return;
  applyHydratedMaps({
    kaptonColor: makeMainThreadCanvasTex(1024, 1024, 512, 512, (ctx) => paintKaptonColorMap(ctx, 1024), true, true),
    kaptonBump: makeMainThreadCanvasTex(1024, 1024, 512, 512, (ctx) => paintKaptonBumpMap(ctx, 1024), false, true),
    gslvBoosterMap: makeMainThreadCanvasTex(1024, 1024, 512, 512, (ctx) => paintGslvBoosterMap(ctx, 1024, 1024), true, false),
    gslvFairingMap: makeMainThreadCanvasTex(1024, 1024, 512, 512, (ctx) => paintGslvFairingMap(ctx, 1024, 1024), true, false),
    hullBump: makeMainThreadCanvasTex(1024, 1024, 512, 512, (ctx) => paintHullPanelBumpMap(ctx, 1024), false, true),
    solarMap: makeMainThreadCanvasTex(1024, 512, 512, 256, (ctx) => paintSolarArrayColorMap(ctx, 1024, 512), true, false),
    solarBump: makeMainThreadCanvasTex(1024, 512, 512, 256, (ctx) => paintSolarArrayBumpMap(ctx, 1024, 512), false, false),
  });
}
