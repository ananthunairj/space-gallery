/// <reference lib="webworker" />

import {
  paintGslvBoosterMap,
  paintGslvFairingMap,
  paintHullPanelBumpMap,
  paintKaptonBumpMap,
  paintKaptonColorMap,
  paintSolarArrayBumpMap,
  paintSolarArrayColorMap,
} from '../components/vehicle-texture-painter';

async function renderToFlippedBitmap(
  logicalW: number,
  logicalH: number,
  targetW: number,
  targetH: number,
  paint: (ctx: OffscreenCanvasRenderingContext2D) => void
): Promise<ImageBitmap> {
  const canvas = new OffscreenCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D context unavailable in worker OffscreenCanvas');
  }
  ctx.scale(targetW / logicalW, targetH / logicalH);
  paint(ctx);
  return createImageBitmap(canvas, { imageOrientation: 'flipY' });
}

addEventListener('message', async () => {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    postMessage({ supported: false });
    return;
  }

  try {
    const [kaptonColor, kaptonBump, gslvBoosterMap, gslvFairingMap, hullBump, solarMap, solarBump] =
      await Promise.all([
        renderToFlippedBitmap(1024, 1024, 512, 512, (ctx) => paintKaptonColorMap(ctx, 1024)),
        renderToFlippedBitmap(1024, 1024, 512, 512, (ctx) => paintKaptonBumpMap(ctx, 1024)),
        renderToFlippedBitmap(1024, 1024, 512, 512, (ctx) => paintGslvBoosterMap(ctx, 1024, 1024)),
        renderToFlippedBitmap(1024, 1024, 512, 512, (ctx) => paintGslvFairingMap(ctx, 1024, 1024)),
        renderToFlippedBitmap(1024, 1024, 512, 512, (ctx) => paintHullPanelBumpMap(ctx, 1024)),
        renderToFlippedBitmap(1024, 512, 512, 256, (ctx) => paintSolarArrayColorMap(ctx, 1024, 512)),
        renderToFlippedBitmap(1024, 512, 512, 256, (ctx) => paintSolarArrayBumpMap(ctx, 1024, 512)),
      ]);

    const bitmaps = {
      kaptonColor,
      kaptonBump,
      gslvBoosterMap,
      gslvFairingMap,
      hullBump,
      solarMap,
      solarBump,
    };

    postMessage({ supported: true, bitmaps }, Object.values(bitmaps));
  } catch {
    postMessage({ supported: false });
  }
});
