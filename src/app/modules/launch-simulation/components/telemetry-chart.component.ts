import { Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface ChartPoint {
  x: number;
  y: number;
}

export interface StageMarker {
  x: number;
  label: string;
}

@Component({
  selector: 'app-telemetry-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <h3>{{ title() }}</h3>
          <span class="chart-subtitle">{{ subtitle() }}</span>
        </div>
        @if (hoveredPoint(); as pt) {
          <div class="hover-readout">
            <span>{{ xLabel() }}: <strong>{{ pt.x | number: '1.0-2' }} {{ xUnit() }}</strong></span>
            <span>{{ yLabel() }}: <strong>{{ pt.y | number: '1.0-2' }} {{ yUnit() }}</strong></span>
          </div>
        } @else {
          @if (latestPoint(); as last) {
            <div class="hover-readout muted">
              <span>Final: <strong>{{ last.y | number: '1.0-2' }} {{ yUnit() }}</strong></span>
            </div>
          }
        }
      </div>

      <div class="chart-body">
        @if (data().length === 0) {
          <div class="chart-empty">
            Select a launch vehicle and run stimulation to plot {{ title() }}.
          </div>
        } @else {
          <svg
            [attr.viewBox]="'0 0 ' + width + ' ' + height"
            class="chart-svg"
            preserveAspectRatio="none"
            (mousemove)="onMouseMove($event)"
            (mouseleave)="hoveredIndex.set(null)"
            (touchstart)="onTouchMove($event)"
            (touchmove)="onTouchMove($event)"
            (touchend)="hoveredIndex.set(null)"
          >
            <defs>
              <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" [attr.stop-color]="accentColor()" stop-opacity="0.32" />
                <stop offset="100%" [attr.stop-color]="accentColor()" stop-opacity="0.01" />
              </linearGradient>
            </defs>

            <!-- Horizontal grid lines & Y ticks -->
            @for (tick of yTicks(); track tick.value) {
              <line
                [attr.x1]="padLeft"
                [attr.x2]="width - padRight"
                [attr.y1]="tick.pos"
                [attr.y2]="tick.pos"
                class="grid-line"
              />
              <text
                [attr.x]="padLeft - 8"
                [attr.y]="tick.pos + 4"
                text-anchor="end"
                class="axis-tick"
              >
                {{ tick.label }}
              </text>
            }

            <!-- Vertical grid lines & X ticks -->
            @for (tick of xTicks(); track tick.value) {
              <line
                [attr.x1]="tick.pos"
                [attr.x2]="tick.pos"
                [attr.y1]="padTop"
                [attr.y2]="height - padBottom"
                class="grid-line"
              />
              <text
                [attr.x]="tick.pos"
                [attr.y]="height - padBottom + 18"
                text-anchor="middle"
                class="axis-tick"
              >
                {{ tick.label }}
              </text>
            }

            <!-- Stage separation markers -->
            @for (marker of mappedMarkers(); track marker.label) {
              <line
                [attr.x1]="marker.px"
                [attr.x2]="marker.px"
                [attr.y1]="padTop"
                [attr.y2]="height - padBottom"
                class="stage-line"
              />
              <text
                [attr.x]="marker.alignEnd ? marker.px - 4 : marker.px + 4"
                [attr.y]="padTop + 12"
                [attr.text-anchor]="marker.alignEnd ? 'end' : 'start'"
                class="stage-label"
              >
                {{ marker.label }}
              </text>
            }

            <!-- Axes -->
            <line
              [attr.x1]="padLeft"
              [attr.x2]="width - padRight"
              [attr.y1]="height - padBottom"
              [attr.y2]="height - padBottom"
              class="axis-line"
            />
            <line
              [attr.x1]="padLeft"
              [attr.x2]="padLeft"
              [attr.y1]="padTop"
              [attr.y2]="height - padBottom"
              class="axis-line"
            />

            <!-- Area & Curve -->
            <path [attr.d]="areaPath()" [attr.fill]="'url(#' + gradientId + ')'" />
            <path
              [attr.d]="linePath()"
              fill="none"
              [attr.stroke]="accentColor()"
              stroke-width="2.2"
              stroke-linejoin="round"
              stroke-linecap="round"
            />

            <!-- Hover crosshair -->
            @if (hoveredSvgPoint(); as h) {
              <line
                [attr.x1]="h.px"
                [attr.x2]="h.px"
                [attr.y1]="padTop"
                [attr.y2]="height - padBottom"
                class="crosshair"
              />
              <circle
                [attr.cx]="h.px"
                [attr.cy]="h.py"
                r="4.5"
                [attr.fill]="accentColor()"
                stroke="#090b0f"
                stroke-width="2"
              />
            }

            <!-- Axis titles -->
            <text
              [attr.x]="padLeft + plotWidth / 2"
              [attr.y]="height - 4"
              text-anchor="middle"
              class="axis-title"
            >
              {{ xLabel() }} ({{ xUnit() }})
            </text>
          </svg>
        }
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        min-width: 0;
      }

      .chart-card {
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px;
        padding: 1.1rem 1.25rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }

      .chart-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .chart-header h3 {
        margin: 0;
        font-size: 0.98rem;
        font-weight: 600;
        color: #f4f4f5;
      }

      .chart-subtitle {
        font-size: 0.78rem;
        color: #8b92a1;
      }

      .hover-readout {
        display: flex;
        gap: 0.85rem;
        font-size: 0.78rem;
        color: #d4d4d8;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.08);
        padding: 0.3rem 0.65rem;
        border-radius: 8px;
      }

      .hover-readout.muted {
        color: #8b92a1;
      }

      .hover-readout strong {
        color: #f4f4f5;
        font-variant-numeric: tabular-nums;
      }

      .chart-body {
        position: relative;
        width: 100%;
        height: 250px;
      }

      .chart-empty {
        height: 100%;
        display: grid;
        place-items: center;
        text-align: center;
        color: #6b7280;
        font-size: 0.86rem;
        border: 1px dashed rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 1rem;
      }

      .chart-svg {
        width: 100%;
        height: 100%;
        display: block;
        cursor: crosshair;
        touch-action: pan-y;
      }

      @media (max-width: 640px) {
        .chart-card {
          padding: 0.7rem 0.35rem 0.8rem;
          border-radius: 10px;
          gap: 0.55rem;
        }

        .chart-header {
          padding: 0 0.35rem;
        }

        .chart-body {
          height: 220px;
        }
      }

      .grid-line {
        stroke: rgba(255, 255, 255, 0.06);
        stroke-width: 1;
      }

      .axis-line {
        stroke: rgba(255, 255, 255, 0.22);
        stroke-width: 1;
      }

      .axis-tick {
        fill: #8b92a1;
        font-size: 10px;
        font-variant-numeric: tabular-nums;
      }

      .axis-title {
        fill: #8b92a1;
        font-size: 11px;
        font-weight: 500;
      }

      .stage-line {
        stroke: rgba(245, 158, 11, 0.55);
        stroke-width: 1.2;
        stroke-dasharray: 4 4;
      }

      .stage-label {
        fill: #f59e0b;
        font-size: 9.5px;
        font-weight: 600;
      }

      .crosshair {
        stroke: rgba(255, 255, 255, 0.35);
        stroke-width: 1;
        stroke-dasharray: 3 3;
      }
    `,
  ],
})
export class TelemetryChartComponent {
  title = input.required<string>();
  subtitle = input<string>('');
  xLabel = input<string>('Time');
  yLabel = input<string>('Value');
  xUnit = input<string>('s');
  yUnit = input<string>('');
  accentColor = input<string>('#10b981');
  data = input<ChartPoint[]>([]);
  stageMarkers = input<StageMarker[]>([]);

  readonly width = 620;
  readonly height = 250;
  readonly padLeft = 50;
  readonly padRight = 10;
  readonly padTop = 16;
  readonly padBottom = 36;
  readonly plotWidth = this.width - this.padLeft - this.padRight;
  readonly plotHeight = this.height - this.padTop - this.padBottom;
  readonly gradientId = 'grad-' + Math.random().toString(36).slice(2, 9);

  readonly hoveredIndex = signal<number | null>(null);

  readonly bounds = computed(() => {
    const pts = this.data();
    if (pts.length === 0) {
      return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    }
    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if (maxX === minX) maxX = minX + 1;
    if (maxY === minY) maxY = minY + 1;
    const yPad = (maxY - minY) * 0.08;
    return {
      minX,
      maxX,
      minY: minY >= 0 && minY < maxY * 0.1 ? 0 : minY - yPad,
      maxY: maxY + yPad,
    };
  });

  readonly mappedPoints = computed(() => {
    const pts = this.data();
    const { minX, maxX, minY, maxY } = this.bounds();
    return pts.map((p) => ({
      px: this.padLeft + ((p.x - minX) / (maxX - minX)) * this.plotWidth,
      py: this.padTop + (1 - (p.y - minY) / (maxY - minY)) * this.plotHeight,
      raw: p,
    }));
  });

  readonly linePath = computed(() => {
    const pts = this.mappedPoints();
    if (pts.length === 0) return '';
    return pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.px.toFixed(1)},${p.py.toFixed(1)}`)
      .join(' ');
  });

  readonly areaPath = computed(() => {
    const pts = this.mappedPoints();
    if (pts.length === 0) return '';
    const baseY = this.height - this.padBottom;
    const line = this.linePath();
    return `${line} L${pts[pts.length - 1].px.toFixed(1)},${baseY} L${pts[0].px.toFixed(1)},${baseY} Z`;
  });

  readonly xTicks = computed(() => {
    const { minX, maxX } = this.bounds();
    const count = 5;
    return Array.from({ length: count + 1 }, (_, i) => {
      const value = minX + ((maxX - minX) * i) / count;
      const pos = this.padLeft + (this.plotWidth * i) / count;
      return { value, pos, label: this.formatTick(value) };
    });
  });

  readonly yTicks = computed(() => {
    const { minY, maxY } = this.bounds();
    const count = 4;
    return Array.from({ length: count + 1 }, (_, i) => {
      const value = minY + ((maxY - minY) * i) / count;
      const pos = this.padTop + (1 - i / count) * this.plotHeight;
      return { value, pos, label: this.formatTick(value) };
    });
  });

  readonly mappedMarkers = computed(() => {
    const { minX, maxX } = this.bounds();
    const rightEdge = this.padLeft + this.plotWidth;
    return this.stageMarkers()
      .filter((m) => m.x > minX && m.x <= maxX)
      .map((m) => {
        const px = this.padLeft + ((m.x - minX) / (maxX - minX)) * this.plotWidth;
        return {
          label: m.label,
          px,
          alignEnd: px > rightEdge - 56,
        };
      });
  });

  readonly latestPoint = computed(() => {
    const pts = this.data();
    return pts.length > 0 ? pts[pts.length - 1] : null;
  });

  readonly hoveredPoint = computed(() => {
    const idx = this.hoveredIndex();
    const pts = this.data();
    if (idx === null || idx < 0 || idx >= pts.length) return null;
    return pts[idx];
  });

  readonly hoveredSvgPoint = computed(() => {
    const idx = this.hoveredIndex();
    const pts = this.mappedPoints();
    if (idx === null || idx < 0 || idx >= pts.length) return null;
    return pts[idx];
  });

  onMouseMove(event: MouseEvent): void {
    const svg = event.currentTarget as SVGSVGElement;
    this.updateHoverFromClientX(svg, event.clientX);
  }

  onTouchMove(event: TouchEvent): void {
    if (event.touches.length === 0) return;
    const svg = event.currentTarget as SVGSVGElement;
    this.updateHoverFromClientX(svg, event.touches[0].clientX);
  }

  private updateHoverFromClientX(svg: SVGSVGElement, clientX: number): void {
    const pts = this.mappedPoints();
    if (pts.length === 0) return;

    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * this.width;

    let closestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.abs(pts[i].px - relX);
      if (d < minDist) {
        minDist = d;
        closestIdx = i;
      }
    }
    this.hoveredIndex.set(closestIdx);
  }

  private formatTick(val: number): string {
    if (Math.abs(val) >= 1000) return (val / 1000).toFixed(1) + 'k';
    if (Math.abs(val) >= 100) return val.toFixed(0);
    if (Math.abs(val) >= 10) return val.toFixed(1);
    return val.toFixed(2);
  }
}
