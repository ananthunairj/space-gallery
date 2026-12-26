import {
  AfterViewInit,
  Component,
  ElementRef,
  Inject,
  Input,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  ConstellationAmbientService,
  ConstellationBurstEvent,
  ConstellationZone,
} from '../../../core/services/constellation-ambient.service';

interface ConstellationPattern {
  stars: Array<[number, number]>;
  edges: Array<[number, number]>;
}

interface ActiveBurst {
  event: ConstellationBurstEvent;
  startMs: number;
  phaseOffset: number;
}

const CONSTELLATIONS: ConstellationPattern[] = [
  // Big Dipper / Ursa Major
  {
    stars: [
      [0.05, 0.35],
      [0.24, 0.25],
      [0.42, 0.38],
      [0.58, 0.52],
      [0.62, 0.82],
      [0.9, 0.76],
      [0.92, 0.45],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  // Cassiopeia
  {
    stars: [
      [0.08, 0.32],
      [0.28, 0.76],
      [0.5, 0.36],
      [0.72, 0.78],
      [0.92, 0.24],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  // Orion
  {
    stars: [
      [0.22, 0.14],
      [0.76, 0.18],
      [0.38, 0.5],
      [0.5, 0.47],
      [0.62, 0.44],
      [0.26, 0.86],
      [0.78, 0.84],
    ],
    edges: [
      [0, 2],
      [1, 4],
      [2, 3],
      [3, 4],
      [2, 5],
      [4, 6],
      [0, 1],
      [5, 6],
    ],
  },
  // Cygnus
  {
    stars: [
      [0.5, 0.12],
      [0.5, 0.46],
      [0.5, 0.88],
      [0.14, 0.42],
      [0.86, 0.48],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [3, 1],
      [1, 4],
    ],
  },
  // Lyra
  {
    stars: [
      [0.24, 0.22],
      [0.44, 0.44],
      [0.74, 0.42],
      [0.78, 0.8],
      [0.48, 0.82],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  // Leo
  {
    stars: [
      [0.18, 0.36],
      [0.28, 0.16],
      [0.44, 0.24],
      [0.34, 0.5],
      [0.32, 0.78],
      [0.68, 0.56],
      [0.88, 0.72],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [3, 5],
      [5, 6],
      [4, 6],
    ],
  },
  // Scorpius
  {
    stars: [
      [0.16, 0.2],
      [0.26, 0.38],
      [0.42, 0.48],
      [0.52, 0.68],
      [0.68, 0.82],
      [0.84, 0.74],
      [0.8, 0.56],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ],
  },
];

@Component({
  selector: 'app-constellation-wave',
  standalone: true,
  template: `<canvas #waveCanvas class="wave-canvas" aria-hidden="true"></canvas>`,
  styles: [
    `
      :host {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        overflow: hidden;
      }

      .wave-canvas {
        display: block;
        width: 100%;
        height: 100%;
      }
    `,
  ],
})
export class ConstellationWaveComponent implements AfterViewInit, OnDestroy {
  @ViewChild('waveCanvas', { static: true })
  private canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input({ required: true }) zone!: ConstellationZone;

  private readonly isBrowser: boolean;
  private ctx?: CanvasRenderingContext2D | null;
  private sub?: Subscription;
  private resizeObserver?: ResizeObserver;
  private rafId?: number;
  private activeBursts: ActiveBurst[] = [];

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    private _ngZone: NgZone,
    private _ambientService: ConstellationAmbientService
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) return;
    if (this.zone === 'sidebar' && window.innerWidth <= 820) return;

    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    this.syncCanvasSize();

    this._ngZone.runOutsideAngular(() => {
      this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
      this.resizeObserver.observe(canvas);

      this.sub = this._ambientService.bursts$.subscribe((event) => {
        if (event.zone !== this.zone || document.hidden) return;
        if (this.activeBursts.length >= 2) return;
        this.activeBursts.push({
          event,
          startMs: performance.now(),
          phaseOffset: Math.random() * Math.PI * 2,
        });
        this.startFrameLoop();
      });
    });

    this._ambientService.ensureStarted();
  }

  private syncCanvasSize(): void {
    const canvas = this.canvasRef.nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = canvas.clientWidth || 300;
    const height = canvas.clientHeight || 68;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private startFrameLoop(): void {
    if (this.rafId !== undefined) return;
    this.rafId = requestAnimationFrame(this.drawFrame);
  }

  private drawFrame = (nowMs: number): void => {
    this.rafId = undefined;
    const canvas = this.canvasRef.nativeElement;
    const ctx = this.ctx;
    if (!ctx) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    ctx.clearRect(0, 0, width, height);

    if (!width || !height) {
      this.activeBursts = [];
      return;
    }

    const remaining: ActiveBurst[] = [];

    for (const burst of this.activeBursts) {
      const progress = (nowMs - burst.startMs) / burst.event.durationMs;
      if (progress >= 1) continue;
      remaining.push(burst);
      this.drawConstellation(ctx, burst, progress, width, height);
    }

    this.activeBursts = remaining;
    if (this.activeBursts.length > 0) {
      this.rafId = requestAnimationFrame(this.drawFrame);
    }
  };

  private drawConstellation(
    ctx: CanvasRenderingContext2D,
    burst: ActiveBurst,
    progress: number,
    width: number,
    height: number
  ): void {
    const { event, phaseOffset } = burst;
    const fadeIn = Math.min(1, progress / 0.22);
    const fadeOut = progress > 0.62 ? Math.max(0, 1 - (progress - 0.62) / 0.38) : 1;
    const envelope = fadeIn * fadeOut;

    const pattern = CONSTELLATIONS[event.constellationIndex % CONSTELLATIONS.length];
    const spanW = this.zone === 'header' ? 116 * event.scale : 128 * event.scale;
    const spanH = this.zone === 'header' ? 44 * event.scale : 94 * event.scale;

    const cx = event.xRatio * width;
    const cy = event.yRatio * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(event.rotationRad);

    const pts = pattern.stars.map(([nx, ny]) => [
      (nx - 0.5) * spanW,
      (ny - 0.5) * spanH,
    ]);

    // Delicate golden constellation links
    ctx.lineWidth = 0.85;
    for (let e = 0; e < pattern.edges.length; e++) {
      const [a, b] = pattern.edges[e];
      const [x1, y1] = pts[a];
      const [x2, y2] = pts[b];
      const pulse = 0.72 + 0.28 * Math.sin(progress * 8 + phaseOffset + e * 0.7);
      const edgeAlpha = 0.24 * pulse * envelope;

      ctx.strokeStyle = `rgba(250, 204, 21, ${edgeAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Shiny twinkling constellation stars
    for (let i = 0; i < pts.length; i++) {
      const [sx, sy] = pts[i];
      const shimmer = 0.62 + 0.38 * Math.sin(progress * 10 + phaseOffset + i * 1.4);
      const starAlpha = 0.65 * shimmer * envelope;
      const radius = 1.2 + shimmer * 0.9;

      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 6.5 + shimmer * 3.5);
      halo.addColorStop(0, `rgba(254, 249, 195, ${(starAlpha * 0.9).toFixed(3)})`);
      halo.addColorStop(0.45, `rgba(250, 204, 21, ${(starAlpha * 0.34).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, 6.5 + shimmer * 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Subtle 4-point star glint
      ctx.strokeStyle = `rgba(254, 249, 195, ${(starAlpha * 0.92).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      const flare = 2.8 + shimmer * 2.4;
      ctx.beginPath();
      ctx.moveTo(sx - flare, sy);
      ctx.lineTo(sx + flare, sy);
      ctx.moveTo(sx, sy - flare);
      ctx.lineTo(sx, sy + flare);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 251, 235, ${starAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  ngOnDestroy(): void {
    if (this.rafId !== undefined) {
      cancelAnimationFrame(this.rafId);
    }
    this.sub?.unsubscribe();
    this.resizeObserver?.disconnect();
  }
}
