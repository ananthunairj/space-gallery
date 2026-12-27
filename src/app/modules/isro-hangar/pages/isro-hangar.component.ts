import {
  Component,
  computed,
  Inject,
  NgZone,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  IsroLaunchRecord,
  IsroVehicleKind,
  IsroVehiclePartSpec,
  IsroVehicleSpec,
} from '../../../core/models/isro-vehicle.model';
import {
  IsroHangarService,
  IsroVehicleTabStub,
} from '../../../core/services/isro-hangar.service';
import { SatelliteTrackerService } from '../../../core/services/satellite-tracker.service';
import { formatLatLon } from '../../../core/helpers/geo-math.helper';
import { Vehicle3dViewerComponent } from '../components/vehicle-3d-viewer.component';

interface LiveOrbitalReadout {
  latLon: string;
  altKm: string;
  velocityKmS: string;
  periodMin: string;
}

@Component({
  selector: 'app-isro-hangar',
  standalone: true,
  imports: [Vehicle3dViewerComponent],
  template: `
    <main class="hangar-page">
      <header class="selector-strip">
        <div class="strip-brand">
          <span class="agency-mark">ISRO</span>
          <span class="strip-code">{{ selectedVehicle().designationCode }}</span>
        </div>

        <nav class="vehicle-tabs" role="tablist" aria-label="ISRO vehicles and satellites">
          @for (tab of vehicleTabs; track tab.id) {
            <button
              type="button"
              class="vehicle-tab"
              [class.active]="activeTabId() === tab.id"
              [class.is-satellite]="tab.category === 'ISRO Satellite'"
              (click)="selectVehicleById(tab.id)"
            >
              <span class="tab-dot" aria-hidden="true"></span>
              <span>{{ tab.name }}</span>
            </button>
          }
        </nav>
      </header>

      <div class="hangar-layout" [class.minimized-layout]="isViewportMinimized()">
        <section class="viewport-pane" [class.minimized-pane]="isViewportMinimized()">
          <app-vehicle-3d-viewer
            [vehicle]="selectedVehicle()"
            [externalSelectedPartNumber]="selectedPart()?.partNumber ?? null"
            [isMinimized]="isViewportMinimized()"
            (partSelected)="selectedPart.set($event)"
            (toggleMinimized)="isViewportMinimized.set(!isViewportMinimized())"
          />
        </section>

        <aside class="dossier-console">
          <section class="dossier-header">
            <div class="header-meta">
              <span>{{ selectedVehicle().category }}</span>
              <button
                type="button"
                class="ref-trigger"
                (click)="showRefPhoto.set(true)"
              >
                View Flight Reference Photo ↗
              </button>
            </div>
            <h1>{{ selectedVehicle().name }}</h1>
            <p class="dossier-sub">{{ selectedVehicle().subtitle }}</p>

            <div class="metric-strip">
              @for (item of selectedVehicle().summarySpecs; track item.label) {
                <div class="metric-cell">
                  <span class="metric-label">{{ item.label }}</span>
                  <span class="metric-val">{{ item.value }}</span>
                </div>
              }
            </div>
          </section>

          @if (liveTelemetry(); as orb) {
            <section class="telemetry-strip">
              <div class="telemetry-title">
                <span class="live-dot"></span>
                <span>LIVE SGP4 ORBITAL TRACK</span>
              </div>
              <div class="telemetry-readout">
                <div><span>COORD</span><strong>{{ orb.latLon }}</strong></div>
                <div><span>ALT</span><strong>{{ orb.altKm }} km</strong></div>
                <div><span>VEL</span><strong>{{ orb.velocityKmS }} km/s</strong></div>
                <div><span>PERIOD</span><strong>{{ orb.periodMin }} m</strong></div>
              </div>
            </section>
          }

          <section class="subsystem-section">
            <div class="section-heading">
              <span>STAGE &amp; SUBSYSTEM ARCHITECTURE</span>
              <span>CLICK TO ISOLATE IN 3D</span>
            </div>

            <div class="allocation-bar" aria-label="Subsystem proportion">
              @for (p of selectedVehicle().parts; track p.partNumber) {
                <button
                  type="button"
                  class="alloc-segment"
                  [style.width.%]="p.allocationPct"
                  [style.background]="p.accentHex"
                  [class.selected-seg]="selectedPart()?.partNumber === p.partNumber"
                  [title]="p.name + ' (' + p.allocationLabel + ')'"
                  (click)="selectedPart.set(p)"
                ></button>
              }
            </div>

            <div class="stage-tabs">
              @for (p of selectedVehicle().parts; track p.partNumber) {
                <button
                  type="button"
                  class="stage-tab"
                  [class.active]="activePart().partNumber === p.partNumber"
                  (click)="selectedPart.set(p)"
                >
                  <span class="stage-index" [style.color]="p.accentHex">0{{ p.partNumber }}</span>
                  <span class="stage-name">{{ p.role }}</span>
                  <span class="stage-share">{{ p.allocationLabel }}</span>
                </button>
              }
            </div>

            @if (activePart(); as part) {
              <div class="spec-dossier">
                <div class="spec-dossier-head">
                  <span class="part-tag" [style.color]="part.accentHex">
                    PART 0{{ part.partNumber }}
                  </span>
                  <h3>{{ part.name }}</h3>
                </div>
                <p>{{ part.description }}</p>

                <table class="spec-matrix">
                  <tbody>
                    @for (s of part.specs; track s.label) {
                      <tr>
                        <th>{{ s.label }}</th>
                        <td>{{ s.value }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>

          <section class="reference-strip">
            <div class="section-heading">
              <span>FLIGHT HARDWARE REFERENCE</span>
              <button type="button" class="inline-link" (click)="showRefPhoto.set(true)">
                Expand HD
              </button>
            </div>
            <div class="ref-preview" (click)="showRefPhoto.set(true)">
              <img
                [src]="selectedVehicle().thumbnailImageUrl ?? selectedVehicle().referenceImageUrl"
                [alt]="selectedVehicle().name"
                width="92"
                height="64"
                loading="lazy"
                decoding="async"
              />
              <span>{{ selectedVehicle().referenceCaption }}</span>
            </div>
          </section>

          @if (recentLaunches().length > 0) {
            <section class="manifest-section">
              <div class="section-heading">
                <span>ISRO LAUNCH MANIFEST</span>
                <span>LIVE FEED</span>
              </div>
              <div class="timeline-rail">
                @for (launch of recentLaunches(); track launch.id) {
                  <div class="timeline-item">
                    <span class="timeline-node"></span>
                    <div class="timeline-body">
                      <div class="timeline-top">
                        <strong>{{ launch.name }}</strong>
                        <span class="status-code">{{ launch.status }}</span>
                      </div>
                      <small>{{ launch.netDate }} · {{ launch.rocketName }}</small>
                    </div>
                  </div>
                }
              </div>
            </section>
          }
        </aside>
      </div>

      @if (showRefPhoto()) {
        <div class="photo-modal" (click)="showRefPhoto.set(false)">
          <div class="photo-frame" (click)="$event.stopPropagation()">
            <button
              type="button"
              class="close-modal"
              aria-label="Close reference photo"
              (click)="showRefPhoto.set(false)"
            >
              ✕
            </button>
            <img [src]="selectedVehicle().referenceImageUrl" [alt]="selectedVehicle().name" />
            <div class="photo-caption">
              <strong>{{ selectedVehicle().name }}</strong>
              <span>{{ selectedVehicle().referenceCaption }}</span>
            </div>
          </div>
        </div>
      }
    </main>
  `,
  styles: [
    `
      :host {
        flex: 1;
        display: flex;
        min-height: 0;
      }

      .hangar-page {
        flex: 1;
        display: flex;
        flex-direction: column;
        width: 100%;
        min-height: calc(100vh - 68px);
        background: #060709;
      }

      .selector-strip {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        padding: 0.65rem 1.25rem;
        background: #090b0f;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }

      .strip-brand {
        display: inline-flex;
        align-items: center;
        gap: 0.65rem;
      }

      .agency-mark {
        padding: 0.16rem 0.5rem;
        border-radius: 3px;
        background: #f59e0b;
        color: #090b0f;
        font-size: 0.7rem;
        font-weight: 800;
        letter-spacing: 0.1em;
      }

      .strip-code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.76rem;
        color: #a1a1aa;
        letter-spacing: 0.08em;
      }

      .vehicle-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
      }

      .vehicle-tab {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.44rem 0.92rem;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.06);
        color: #e4e4e7;
        font-family: 'Orbitron', 'Inter', sans-serif;
        font-size: 0.74rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        cursor: pointer;
        transition: all 0.16s ease;
      }

      .tab-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #f59e0b;
        box-shadow: 0 0 8px rgba(245, 158, 11, 0.65);
        flex-shrink: 0;
      }

      .vehicle-tab.is-satellite .tab-dot {
        background: #38bdf8;
        box-shadow: 0 0 8px rgba(56, 189, 248, 0.65);
      }

      .vehicle-tab:hover {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.12);
        border-color: rgba(255, 255, 255, 0.42);
      }

      .vehicle-tab.active {
        background: #f4f4f5;
        border-color: #f4f4f5;
        color: #090b0f;
        box-shadow: 0 0 18px rgba(244, 244, 245, 0.22);
      }

      .vehicle-tab.active .tab-dot {
        background: #090b0f;
        box-shadow: none;
      }

      .hangar-layout {
        flex: 1;
        display: grid;
        grid-template-columns: 1.42fr 1fr;
        min-height: 0;
      }

      .hangar-layout.minimized-layout {
        grid-template-columns: 1fr;
        grid-template-rows: 260px auto;
      }

      .viewport-pane {
        position: relative;
        min-height: 540px;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }

      .viewport-pane.minimized-pane {
        min-height: 260px;
        height: 260px;
        border-right: none;
        border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      }

      .dossier-console {
        overflow-y: auto;
        background: #08090d;
        display: flex;
        flex-direction: column;
      }

      .dossier-header,
      .telemetry-strip,
      .subsystem-section,
      .reference-strip,
      .manifest-section {
        padding: 1.15rem 1.35rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }

      .header-meta,
      .section-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.68rem;
        letter-spacing: 0.1em;
        color: #71717a;
        text-transform: uppercase;
      }

      .ref-trigger,
      .inline-link {
        background: none;
        border: none;
        padding: 0;
        color: #ef4444;
        font: inherit;
        font-size: 0.7rem;
        font-weight: 600;
        cursor: pointer;
      }

      h1 {
        margin: 0.45rem 0 0.25rem;
        font-size: 1.65rem;
        font-weight: 700;
        letter-spacing: -0.02em;
      }

      .dossier-sub {
        margin: 0 0 1rem;
        color: #9ca3af;
        font-size: 0.84rem;
        line-height: 1.45;
      }

      .metric-strip {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        border-left: 1px solid rgba(255, 255, 255, 0.08);
      }

      .metric-cell {
        padding: 0.6rem 0.75rem;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }

      .metric-label {
        display: block;
        font-size: 0.62rem;
        color: #71717a;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .metric-val {
        display: block;
        margin-top: 0.18rem;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.86rem;
        font-weight: 700;
        color: #f4f4f5;
      }

      .telemetry-strip {
        background: rgba(16, 185, 129, 0.04);
      }

      .telemetry-title {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        margin-bottom: 0.6rem;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.68rem;
        letter-spacing: 0.1em;
        color: #10b981;
      }

      .live-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #10b981;
        box-shadow: 0 0 10px #10b981;
      }

      .telemetry-readout {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.55rem 1rem;
      }

      .telemetry-readout span {
        display: block;
        font-size: 0.6rem;
        color: #71717a;
        letter-spacing: 0.08em;
      }

      .telemetry-readout strong {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.82rem;
        color: #f4f4f5;
      }

      .allocation-bar {
        display: flex;
        height: 6px;
        gap: 3px;
        margin: 0.85rem 0;
        background: #14171f;
      }

      .alloc-segment {
        border: none;
        padding: 0;
        height: 100%;
        cursor: pointer;
        opacity: 0.6;
        transition: opacity 0.16s ease, transform 0.16s ease;
      }

      .alloc-segment.selected-seg,
      .alloc-segment:hover {
        opacity: 1;
        transform: scaleY(1.45);
      }

      .stage-tabs {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        border: 1px solid rgba(255, 255, 255, 0.08);
        margin-bottom: 1rem;
      }

      .stage-tab {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.18rem;
        padding: 0.65rem 0.7rem;
        background: transparent;
        border: none;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
        color: #8b92a1;
        text-align: left;
        font: inherit;
        cursor: pointer;
      }

      .stage-tab:last-child {
        border-right: none;
      }

      .stage-tab.active {
        background: rgba(255, 255, 255, 0.05);
        color: #f4f4f5;
      }

      .stage-index {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.76rem;
        font-weight: 700;
      }

      .stage-name {
        font-size: 0.72rem;
        font-weight: 600;
        line-height: 1.25;
      }

      .stage-share {
        font-size: 0.64rem;
        color: #71717a;
      }

      .spec-dossier-head {
        display: flex;
        align-items: baseline;
        gap: 0.6rem;
      }

      .part-tag {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.7rem;
        font-weight: 700;
      }

      .spec-dossier h3 {
        margin: 0;
        font-size: 1rem;
        color: #f4f4f5;
      }

      .spec-dossier p {
        margin: 0.45rem 0 0.85rem;
        font-size: 0.82rem;
        color: #9ca3af;
        line-height: 1.5;
      }

      .spec-matrix {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8rem;
      }

      .spec-matrix tr {
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }

      .spec-matrix th {
        padding: 0.5rem 0;
        text-align: left;
        font-weight: 500;
        color: #8b92a1;
      }

      .spec-matrix td {
        padding: 0.5rem 0;
        text-align: right;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-weight: 600;
        color: #f4f4f5;
      }

      .ref-preview {
        margin-top: 0.75rem;
        display: grid;
        grid-template-columns: 92px 1fr;
        gap: 0.85rem;
        align-items: center;
        cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.08);
        padding: 0.5rem;
        background: #0c0e13;
      }

      .ref-preview img {
        width: 92px;
        height: 64px;
        object-fit: cover;
        display: block;
        background: #050608;
      }

      .ref-preview span {
        font-size: 0.76rem;
        color: #a1a1aa;
        line-height: 1.4;
      }

      .timeline-rail {
        margin-top: 0.85rem;
        border-left: 1px solid rgba(255, 255, 255, 0.14);
        padding-left: 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.8rem;
      }

      .timeline-item {
        position: relative;
      }

      .timeline-node {
        position: absolute;
        left: -1.24rem;
        top: 0.3rem;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #ef4444;
      }

      .timeline-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
      }

      .timeline-top strong {
        font-size: 0.8rem;
        color: #f4f4f5;
      }

      .status-code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.66rem;
        color: #10b981;
      }

      .timeline-body small {
        display: block;
        margin-top: 0.15rem;
        font-size: 0.72rem;
        color: #71717a;
      }

      .photo-modal {
        position: fixed;
        inset: 0;
        z-index: 90;
        display: grid;
        place-items: center;
        padding: 1.5rem;
        background: rgba(5, 6, 8, 0.9);
        backdrop-filter: blur(12px);
      }

      .photo-frame {
        position: relative;
        max-width: 860px;
        width: 100%;
        background: #0c0e13;
        border: 1px solid rgba(255, 255, 255, 0.16);
      }

      .photo-frame img {
        display: block;
        width: 100%;
        max-height: 72vh;
        object-fit: contain;
        background: #050608;
      }

      .photo-caption {
        padding: 0.85rem 1.15rem;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }

      .photo-caption span {
        font-size: 0.8rem;
        color: #9ca3af;
      }

      .close-modal {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
        width: 32px;
        height: 32px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(9, 11, 15, 0.85);
        color: #f4f4f5;
        cursor: pointer;
      }

      @media (max-width: 1024px) {
        .hangar-layout {
          grid-template-columns: 1fr;
        }

        .viewport-pane {
          min-height: 440px;
          height: 54dvh;
          border-right: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }

        .viewport-pane.minimized-pane {
          min-height: 220px;
          height: 220px;
        }

        .dossier-console {
          overflow-y: visible;
        }
      }

      @media (max-width: 640px) {
        .selector-strip {
          padding: 0.6rem 0.85rem;
          gap: 0.55rem;
        }

        .vehicle-tabs {
          width: 100%;
          flex-wrap: nowrap;
          overflow-x: auto;
          padding-bottom: 0.2rem;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }

        .vehicle-tabs::-webkit-scrollbar {
          display: none;
        }

        .vehicle-tab {
          white-space: nowrap;
          flex-shrink: 0;
          padding: 0.36rem 0.72rem;
          font-size: 0.74rem;
        }

        .viewport-pane {
          min-height: 390px;
          height: 56dvh;
        }

        .dossier-header,
        .telemetry-strip,
        .subsystem-section,
        .reference-strip,
        .manifest-section {
          padding: 0.95rem 1rem;
        }

        .metric-strip {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .stage-tabs {
          grid-template-columns: 1fr;
        }

        .stage-tab {
          border-right: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
        }

        .stage-tab:last-child {
          border-bottom: none;
        }

        .stage-name {
          flex: 1;
        }

        .ref-preview {
          grid-template-columns: 76px 1fr;
          gap: 0.65rem;
        }

        .ref-preview img {
          width: 76px;
          height: 56px;
        }

        .photo-modal {
          padding: 0.75rem;
        }
      }
    `,
  ],
})
export class IsroHangarComponent implements OnInit, OnDestroy {
  readonly vehicleTabs: IsroVehicleTabStub[];
  readonly activeTabId = signal<IsroVehicleKind>('gslv-mk2');
  readonly selectedVehicle = signal<IsroVehicleSpec>({} as IsroVehicleSpec);
  readonly selectedPart = signal<IsroVehiclePartSpec | null>(null);
  readonly recentLaunches = signal<IsroLaunchRecord[]>([]);
  readonly isViewportMinimized = signal<boolean>(false);
  readonly showRefPhoto = signal<boolean>(false);
  readonly liveTelemetry = signal<LiveOrbitalReadout | null>(null);

  private readonly vehiclesById = new Map<IsroVehicleKind, IsroVehicleSpec>();
  private pendingVehicleId: IsroVehicleKind | null = null;
  private catalogSub?: Subscription;
  private launchesSub?: Subscription;
  private orbitalWorker?: Worker;
  private telemetryTimer?: ReturnType<typeof setInterval>;
  private nextTelemetryReqId = 1;
  private isDestroyed = false;

  readonly activePart = computed<IsroVehiclePartSpec>(
    () => this.selectedPart() ?? this.selectedVehicle().parts[0]
  );

  constructor(
    private _hangarService: IsroHangarService,
    private _satTracker: SatelliteTrackerService,
    private _ngZone: NgZone,
    @Inject(PLATFORM_ID) private _platformId: object
  ) {
    this.vehicleTabs = this._hangarService.getVehicleTabs();
    const initial = this._hangarService.getInitialVehicle();
    this.vehiclesById.set(initial.id, initial);
    this.selectedVehicle.set(initial);
    this.activeTabId.set(initial.id);
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this._platformId)) return;

    this.catalogSub = this._hangarService.getVehicleCatalog().subscribe((catalog) => {
      for (const vehicle of catalog) {
        this.vehiclesById.set(vehicle.id, vehicle);
      }
      if (this.pendingVehicleId) {
        const queued = this.vehiclesById.get(this.pendingVehicleId);
        this.pendingVehicleId = null;
        if (queued) {
          this.applySelectedVehicle(queued);
        }
      }
    });

    // Defer external launch manifest fetch until after initial browser paint
    requestAnimationFrame(() => {
      if (this.isDestroyed) return;
      this.launchesSub = this._hangarService.getRecentIsroLaunches().subscribe((launches) => {
        this.recentLaunches.set(launches);
      });
    });

    this._ngZone.runOutsideAngular(() => {
      this.telemetryTimer = setInterval(() => {
        if (!document.hidden && this.selectedVehicle().noradId) {
          this.requestTelemetryUpdate();
        }
      }, 1000);
    });
  }

  selectVehicleById(id: IsroVehicleKind): void {
    this.activeTabId.set(id);
    const vehicle = this.vehiclesById.get(id);
    if (vehicle) {
      this.pendingVehicleId = null;
      this.applySelectedVehicle(vehicle);
    } else {
      this.pendingVehicleId = id;
    }
  }

  private applySelectedVehicle(vehicle: IsroVehicleSpec): void {
    this.selectedVehicle.set(vehicle);
    this.selectedPart.set(null);

    if (!vehicle.noradId) {
      this.liveTelemetry.set(null);
      return;
    }

    if (isPlatformBrowser(this._platformId)) {
      this.requestTelemetryUpdate();
    }
  }

  private ensureOrbitalWorker(): Worker | null {
    if (this.orbitalWorker) return this.orbitalWorker;
    if (typeof Worker === 'undefined') return null;

    try {
      const worker = new Worker(
        new URL('../../../core/workers/orbital-propagation.worker', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (
        event: MessageEvent<{
          requestId: number;
          noradId: string;
          ok: boolean;
          latDeg?: number;
          lonDeg?: number;
          altKm?: number;
          velocityKmS?: number;
          periodMinutes?: number;
        }>
      ) => {
        if (this.isDestroyed) return;
        const msg = event.data;
        if (!msg || !msg.ok || msg.noradId !== this.selectedVehicle().noradId) return;
        if (msg.requestId !== this.nextTelemetryReqId - 1) return;

        const readout: LiveOrbitalReadout = {
          latLon: formatLatLon(msg.latDeg ?? 0, msg.lonDeg ?? 0, 2),
          altKm: Math.round(msg.altKm ?? 0).toLocaleString(),
          velocityKmS: (msg.velocityKmS ?? 0).toFixed(2),
          periodMin: (msg.periodMinutes ?? 0).toFixed(1),
        };
        this._ngZone.run(() => this.liveTelemetry.set(readout));
      };
      this.orbitalWorker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  private requestTelemetryUpdate(): void {
    const noradId = this.selectedVehicle().noradId;
    if (!noradId) {
      if (this.liveTelemetry() !== null) {
        this._ngZone.run(() => this.liveTelemetry.set(null));
      }
      return;
    }

    const tle = this._satTracker.getCuratedTleByNorad(noradId);
    if (!tle) return;

    const worker = this.ensureOrbitalWorker();
    if (!worker) return;

    worker.postMessage({
      requestId: this.nextTelemetryReqId++,
      noradId,
      tle1: tle.tle1,
      tle2: tle.tle2,
      timestampMs: Date.now(),
    });
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.catalogSub?.unsubscribe();
    this.launchesSub?.unsubscribe();
    if (this.telemetryTimer) {
      clearInterval(this.telemetryTimer);
    }
    this.orbitalWorker?.terminate();
    this.orbitalWorker = undefined;
  }
}
