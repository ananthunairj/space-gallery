import * as THREE from 'three';

export interface VehiclePbrMaps {
  kaptonColor: THREE.CanvasTexture;
  kaptonBump: THREE.CanvasTexture;
  gslvBoosterMap: THREE.CanvasTexture;
  gslvFairingMap: THREE.CanvasTexture;
  hullBump: THREE.CanvasTexture;
  solarMap: THREE.CanvasTexture;
  solarBump: THREE.CanvasTexture;
}

export function createVehiclePbrMaps(registry: THREE.Texture[]): VehiclePbrMaps {
  const kaptonColor = buildKaptonColorMap();
  const kaptonBump = buildKaptonBumpMap();
  const gslvBoosterMap = buildGslvBoosterMap();
  const gslvFairingMap = buildGslvFairingMap();
  const hullBump = buildHullPanelBumpMap();
  const solarMap = buildSolarArrayColorMap();
  const solarBump = buildSolarArrayBumpMap();

  registry.push(
    kaptonColor,
    kaptonBump,
    gslvBoosterMap,
    gslvFairingMap,
    hullBump,
    solarMap,
    solarBump
  );

  return {
    kaptonColor,
    kaptonBump,
    gslvBoosterMap,
    gslvFairingMap,
    hullBump,
    solarMap,
    solarBump,
  };
}

function buildKaptonColorMap(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#facc15');
  grad.addColorStop(0.35, '#d97706');
  grad.addColorStop(0.7, '#fbbf24');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Realistic crinkled diamond foil facets matching Oceansat-3 cleanroom MLI
  for (let i = 0; i < 650; i++) {
    const x = ((i * 197) % size);
    const y = ((i * 313) % size);
    const w = 18 + (i % 46);
    const h = 14 + ((i * 7) % 38);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(254, 240, 138, 0.28)'
        : i % 3 === 1
          ? 'rgba(146, 64, 14, 0.24)'
          : 'rgba(245, 158, 11, 0.22)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + (i % 19) - 9);
    ctx.lineTo(x + w * 0.6, y + h);
    ctx.closePath();
    ctx.fill();
  }

  // Kapton tape seam strips
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
  ctx.lineWidth = 3;
  for (let p = 128; p < size; p += 256) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildKaptonBumpMap(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = (i * 173) % size;
    const y = (i * 251) % size;
    const rx = 14 + (i % 36);
    const ry = 8 + ((i * 11) % 24);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rx, y + (i % 15) - 7);
    ctx.lineTo(x + rx * 0.5, y + ry);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildGslvBoosterMap(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, w, h);

  // Subtle welded aluminum-alloy panel bands
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 64; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Vertical "I S R O" / "I N D I A" stenciling matching GSLV-F17 photo
  ctx.fillStyle = '#18181b';
  ctx.font = '700 38px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  const letters = ['I', 'S', 'R', 'O'];
  letters.forEach((ch, idx) => {
    ctx.fillText(ch, w * 0.25, 360 + idx * 54);
  });
  const india = ['I', 'N', 'D', 'I', 'A'];
  india.forEach((ch, idx) => {
    ctx.fillText(ch, w * 0.75, 340 + idx * 52);
  });

  // Lower black telemetry roll block
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, h - 75, w, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGslvFairingMap(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, w, h);

  // Acoustic fairing panel seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 2;
  for (let y = 96; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();

  // Indian Tricolor Flag & ISRO insignia bands matching GSLV-F17 fairing
  const drawFlag = (cx: number, cy: number) => {
    ctx.fillStyle = '#ff9933';
    ctx.fillRect(cx - 46, cy - 28, 92, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 46, cy - 10, 92, 18);
    ctx.fillStyle = '#138808';
    ctx.fillRect(cx - 46, cy + 8, 92, 18);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 7, 0, Math.PI * 2);
    ctx.stroke();
  };
  drawFlag(w * 0.25, h * 0.52);
  drawFlag(w * 0.75, h * 0.52);

  // Orange/blue ISRO stripes
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, h * 0.72, w, 14);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, h * 0.75, w, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHullPanelBumpMap(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#525252';
  ctx.lineWidth = 3;
  for (let y = 64; y < size; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  for (let x = 128; x < size; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  // Rivet dots along panel seams
  ctx.fillStyle = '#b8b8b8';
  for (let y = 64; y < size; y += 128) {
    for (let x = 16; x < size; x += 32) {
      ctx.fillRect(x, y - 6, 3, 3);
      ctx.fillRect(x, y + 4, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildSolarArrayColorMap(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1d44';
  ctx.fillRect(0, 0, w, h);

  // Individual GaAs photovoltaic cells with silver interconnects & corner chamfers
  const cols = 16;
  const rows = 8;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 3;
      const y = r * ch + 3;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#162f6b' : '#12285c';
      ctx.fillRect(x, y, cw - 6, ch - 6);

      // Fine silver current collection fingers
      ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.fillRect(x + (cw - 6) * 0.5, y, 1.5, ch - 6);
    }
  }

  // Outer metallic grid lines
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)';
  ctx.lineWidth = 2;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, h);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * ch);
    ctx.lineTo(w, r * ch);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSolarArrayBumpMap(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#303030';
  ctx.lineWidth = 4;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  return new THREE.CanvasTexture(canvas);
}
