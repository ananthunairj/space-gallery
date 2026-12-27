export type Canvas2DLike = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function paintKaptonColorMap(ctx: Canvas2DLike, logicalSize = 1024): void {
  const grad = ctx.createLinearGradient(0, 0, logicalSize, logicalSize);
  grad.addColorStop(0, '#facc15');
  grad.addColorStop(0.35, '#d97706');
  grad.addColorStop(0.7, '#fbbf24');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, logicalSize, logicalSize);

  for (let i = 0; i < 650; i++) {
    const x = (i * 197) % logicalSize;
    const y = (i * 313) % logicalSize;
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

  ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
  ctx.lineWidth = 3;
  for (let p = 128; p < logicalSize; p += 256) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(logicalSize, p);
    ctx.stroke();
  }
}

export function paintKaptonBumpMap(ctx: Canvas2DLike, logicalSize = 1024): void {
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, logicalSize, logicalSize);

  for (let i = 0; i < 900; i++) {
    const x = (i * 173) % logicalSize;
    const y = (i * 251) % logicalSize;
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
}

export function paintGslvBoosterMap(ctx: Canvas2DLike, w = 1024, h = 1024): void {
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 64; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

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

  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, h - 75, w, 24);
}

export function paintGslvFairingMap(ctx: Canvas2DLike, w = 1024, h = 1024): void {
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, w, h);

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

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, h * 0.72, w, 14);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, h * 0.75, w, 8);
}

export function paintHullPanelBumpMap(ctx: Canvas2DLike, size = 1024): void {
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

  ctx.fillStyle = '#b8b8b8';
  for (let y = 64; y < size; y += 128) {
    for (let x = 16; x < size; x += 32) {
      ctx.fillRect(x, y - 6, 3, 3);
      ctx.fillRect(x, y + 4, 3, 3);
    }
  }
}

export function paintSolarArrayColorMap(ctx: Canvas2DLike, w = 1024, h = 512): void {
  ctx.fillStyle = '#0c1d44';
  ctx.fillRect(0, 0, w, h);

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

      ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.fillRect(x + (cw - 6) * 0.5, y, 1.5, ch - 6);
    }
  }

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
}

export function paintSolarArrayBumpMap(ctx: Canvas2DLike, w = 1024, h = 512): void {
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
}
