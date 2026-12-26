import {
  Component,
  computed,
  Inject,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  LaunchVehicleConfig,
  RocketPositionResult,
} from '../../../core/models/launch-simulation.model';
import { LaunchSimulationService } from '../../../core/services/launch-simulation.service';
import {
  ChartPoint,
  StageMarker,
  TelemetryChartComponent,
} from '../components/telemetry-chart.component';

@Component({
  selector: 'app-launch-simulation',
  standalone: true,
  imports: [CommonModule, TelemetryChartComponent],
  template: `
    <main class="sim-page">
      <header class="sim-header">
        <div>
          <div class="eyebrow">
            <span class="pulse" [class.online]="serviceOnline() === true"></span>
            EARTH-TO-ORBIT TRAJECTORY PREDICTOR
          </div>
          <h1>Launch Stimulation</h1>
          <p>
            Select a launch vehicle to simulate stage-by-stage ascent physics and plot
            velocity, pitch angle, altitude, and downrange trajectory.
          </p>
        </div>

        <div class="header-actions">
          <div
            class="service-pill"
            [class.online]="serviceOnline() === true"
            [class.offline]="serviceOnline() === false"
            [class.connecting]="serviceOnline() === null"
            role="status"
            aria-live="polite"
          >
            <span class="status-dot" aria-hidden="true"></span>
            <span class="status-label">
              @if (serviceOnline() === true) {
                Engine Connected
              } @else if (serviceOnline() === false) {
                Engine Offline
              } @else {
                Connecting Engine
              }
            </span>
          </div>
        </div>
      </header>

      @if (errorMessage()) {
        <div class="error-banner" role="alert">
          <div>
            <strong>Simulation Unavailable:</strong> {{ errorMessage() }}
          </div>
          <button type="button" class="retry-btn" (click)="startSimulation()">Retry</button>
        </div>
      }

      <!-- Vehicle Selector (uniform cards, no box stretching) -->
      <section class="vehicle-section" aria-label="Launch vehicle selection">
        <div class="section-title-row">
          <h2>Select Launch Vehicle</h2>
          <span class="section-note">{{ vehicles().length }} vehicles available</span>
        </div>

        <div class="vehicle-grid">
          @for (vehicle of vehicles(); track vehicle.id) {
            <button
              type="button"
              class="vehicle-card"
              [class.selected]="selectedVehicleId() === vehicle.id"
              [disabled]="running()"
              (click)="selectVehicle(vehicle.id)"
            >
              <div class="vehicle-top">
                <span class="agency-badge">{{ vehicle.agency }}</span>
                <span class="orbit-badge">{{ vehicle.targetOrbit }}</span>
              </div>
              <div class="vehicle-name">{{ vehicle.name }}</div>
            </button>
          }
        </div>
      </section>

      <!-- Selected Vehicle Simulation Workspace -->
      @if (selectedVehicle(); as vehicle) {
        <section class="active-vehicle-panel" aria-label="Selected vehicle simulation">
          <div class="active-panel-head">
            <div class="active-vehicle-info">
              <div class="vehicle-top">
                <span class="agency-badge">{{ vehicle.agency }}</span>
                <span class="orbit-badge">{{ vehicle.targetOrbit }}</span>
              </div>
              <h2>{{ vehicle.name }}</h2>
            </div>

            <div class="active-panel-actions">
              @if (hasRun() && !errorMessage() && (running() || telemetry().length > 0)) {
                <button
                  type="button"
                  class="minimize-btn"
                  (click)="toggleMinimized()"
                >
                  {{ isMinimized() ? 'Show Graphs ▾' : 'Minimize Graphs ▴' }}
                </button>
              }

              <button
                type="button"
                class="run-btn"
                [disabled]="running()"
                (click)="startSimulation()"
              >
                @if (running()) {
                  Simulating ({{ packetCount() }} pts)...
                } @else {
                  Run Launch Stimulation
                }
              </button>
            </div>
          </div>

          @if (
            hasRun() &&
            !isMinimized() &&
            !errorMessage() &&
            (running() || telemetry().length > 0)
          ) {
            <div class="vehicle-results">
              <!-- KPI Summary -->
              <section class="kpi-strip" aria-label="Orbital prediction summary">
                <div class="kpi-card">
                  <label>Time to Orbit / Burn</label>
                  <strong>{{ formattedTotalTime() }}</strong>
                  <span>{{ totalTimeSeconds() }} s simulated</span>
                </div>
                <div class="kpi-card">
                  <label>Final / Peak Velocity</label>
                  <strong>{{ peakVelocityKmS() | number: '1.2-2' }} km/s</strong>
                  <span>{{ peakVelocity() | number: '1.0-0' }} m/s</span>
                </div>
                <div class="kpi-card">
                  <label>Peak Altitude</label>
                  <strong>{{ peakAltitude() | number: '1.0-0' }} m</strong>
                  <span>Vertical apogee</span>
                </div>
                <div class="kpi-card">
                  <label>Final Pitch Angle</label>
                  <strong>{{ finalAngle() | number: '1.1-1' }}°</strong>
                  <span>{{ packetCount() }} telemetry packets</span>
                </div>
              </section>

              <!-- Telemetry Charts -->
              <section class="charts-grid" aria-label="Launch telemetry charts">
                <app-telemetry-chart
                  title="Velocity vs Time"
                  subtitle="Ascent velocity profile (km/s)"
                  xLabel="Time"
                  yLabel="Velocity"
                  xUnit="s"
                  yUnit="km/s"
                  accentColor="#10b981"
                  [data]="velocitySeries()"
                  [stageMarkers]="stageMarkers()"
                />

                <app-telemetry-chart
                  title="Pitch Angle vs Time"
                  subtitle="Gravity turn pitch program (90° vertical → orbital)"
                  xLabel="Time"
                  yLabel="Angle"
                  xUnit="s"
                  yUnit="°"
                  accentColor="#f59e0b"
                  [data]="angleSeries()"
                  [stageMarkers]="stageMarkers()"
                />

                <app-telemetry-chart
                  title="Altitude vs Time"
                  subtitle="Vertical ascent above launch pad"
                  xLabel="Time"
                  yLabel="Altitude"
                  xUnit="s"
                  yUnit="m"
                  accentColor="#38bdf8"
                  [data]="altitudeSeries()"
                  [stageMarkers]="stageMarkers()"
                />

                <app-telemetry-chart
                  title="Flight Trajectory (Altitude vs Downrange)"
                  subtitle="2D Earth-to-orbit flight path"
                  xLabel="Downrange"
                  yLabel="Altitude"
                  xUnit="m"
                  yUnit="m"
                  accentColor="#a855f7"
                  [data]="trajectorySeries()"
                />
              </section>
            </div>
          }
        </section>
      }
    </main>
  `,
  styles: [
    `
      .sim-page {
        max-width: 1320px;
        width: 100%;
        margin: 0 auto;
        padding: 1.75rem 2rem 4rem;
        display: flex;
        flex-direction: column;
        gap: 1.75rem;
      }

      .sim-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 1.5rem;
        flex-wrap: wrap;
      }

      .eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.72rem;
        letter-spacing: 0.14em;
        color: #8b92a1;
        font-weight: 600;
        margin-bottom: 0.45rem;
      }

      .pulse {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #f59e0b;
        box-shadow: 0 0 8px #f59e0b;
      }

      .pulse.online {
        background: #10b981;
        box-shadow: 0 0 10px #10b981;
      }

      .sim-header h1 {
        margin: 0;
        font-family: 'Orbitron', sans-serif;
        font-size: clamp(1.65rem, 2.5vw, 2.25rem);
        letter-spacing: 0.03em;
        color: #f4f4f5;
      }

      .sim-header p {
        margin: 0.45rem 0 0;
        color: #8b92a1;
        font-size: 0.92rem;
        max-width: 680px;
        line-height: 1.5;
      }

      .sim-header code,
      .section-note code,
      .error-banner code {
        background: rgba(255, 255, 255, 0.08);
        padding: 0.12rem 0.4rem;
        border-radius: 5px;
        font-size: 0.82em;
        color: #e4e4e7;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 0.85rem;
        flex-wrap: wrap;
      }

      .service-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        font-size: 0.8rem;
        font-weight: 500;
        letter-spacing: 0.02em;
        padding: 0.5rem 0.9rem;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(19, 23, 34, 0.72);
        backdrop-filter: blur(8px);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
        color: #a1a1aa;
        transition: border-color 0.25s ease, background 0.25s ease, color 0.25s ease;
      }

      .status-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #a1a1aa;
        flex-shrink: 0;
      }

      .service-pill.online {
        border-color: rgba(16, 185, 129, 0.35);
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(16, 185, 129, 0.04));
        color: #6ee7b7;
      }

      .service-pill.online .status-dot {
        background: #10b981;
        box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22), 0 0 10px #10b981;
        animation: statusPulse 2.2s ease-in-out infinite;
      }

      .service-pill.offline {
        border-color: rgba(245, 158, 11, 0.35);
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(245, 158, 11, 0.04));
        color: #fcd34d;
      }

      .service-pill.offline .status-dot {
        background: #f59e0b;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.18);
      }

      .service-pill.connecting .status-dot {
        background: #38bdf8;
        box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.2);
        animation: statusPulse 1.2s ease-in-out infinite;
      }

      @keyframes statusPulse {
        0%, 100% {
          opacity: 1;
          transform: scale(1);
        }
        50% {
          opacity: 0.65;
          transform: scale(0.88);
        }
      }

      .run-btn {
        background: #f4f4f5;
        color: #090b0f;
        border: none;
        border-radius: 10px;
        padding: 0.68rem 1.25rem;
        font-weight: 600;
        font-size: 0.9rem;
        cursor: pointer;
        transition: transform 0.15s ease, opacity 0.15s ease;
      }

      .run-btn:hover:not(:disabled) {
        transform: translateY(-1px);
      }

      .run-btn:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }

      .error-banner {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        padding: 0.9rem 1.15rem;
        border-radius: 12px;
        background: rgba(239, 68, 68, 0.12);
        border: 1px solid rgba(239, 68, 68, 0.35);
        color: #fecaca;
        font-size: 0.88rem;
      }

      .error-banner .hint {
        display: block;
        margin-top: 0.25rem;
        color: #fca5a5;
        font-size: 0.82rem;
      }

      .retry-btn {
        background: rgba(255, 255, 255, 0.12);
        color: #fff;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 8px;
        padding: 0.45rem 0.9rem;
        cursor: pointer;
        flex-shrink: 0;
      }

      .section-title-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 1rem;
        margin-bottom: 0.85rem;
        flex-wrap: wrap;
      }

      .section-title-row h2 {
        margin: 0;
        font-size: 1rem;
        font-weight: 600;
        color: #f4f4f5;
      }

      .section-note {
        font-size: 0.8rem;
        color: #8b92a1;
      }

      .vehicle-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 0.75rem;
      }

      .vehicle-card {
        text-align: left;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 0.9rem 1rem;
        color: #f4f4f5;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 0.42rem;
        transition: border-color 0.16s ease, background 0.16s ease;
      }

      .vehicle-card:hover:not(:disabled) {
        border-color: rgba(255, 255, 255, 0.24);
        background: #131722;
      }

      .vehicle-card.selected {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.1);
      }

      .vehicle-card:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }

      .active-vehicle-panel {
        background: linear-gradient(180deg, rgba(16, 185, 129, 0.08) 0%, #0b0d12 110px);
        border: 1px solid rgba(16, 185, 129, 0.45);
        border-radius: 14px;
        overflow: hidden;
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.42);
      }

      .active-panel-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.85rem;
        padding: 1rem 1.15rem;
        flex-wrap: wrap;
      }

      .active-vehicle-info {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
      }

      .active-vehicle-info h2 {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 700;
        color: #f4f4f5;
      }

      .active-panel-actions {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        flex-wrap: wrap;
      }

      .minimize-btn {
        background: rgba(255, 255, 255, 0.06);
        color: #e4e4e7;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 10px;
        padding: 0.62rem 1rem;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease;
      }

      .minimize-btn:hover {
        border-color: rgba(255, 255, 255, 0.35);
        background: rgba(255, 255, 255, 0.12);
      }

      .vehicle-results {
        display: flex;
        flex-direction: column;
        gap: 1.1rem;
        padding: 1rem 1.15rem 1.2rem;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }

      .vehicle-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.72rem;
      }

      .agency-badge {
        color: #10b981;
        font-weight: 600;
        letter-spacing: 0.04em;
      }

      .orbit-badge {
        color: #8b92a1;
        background: rgba(255, 255, 255, 0.05);
        padding: 0.14rem 0.45rem;
        border-radius: 6px;
      }

      .vehicle-name {
        font-size: 0.98rem;
        font-weight: 600;
      }

      .vehicle-meta {
        display: flex;
        justify-content: space-between;
        font-size: 0.76rem;
        color: #8b92a1;
        font-variant-numeric: tabular-nums;
      }

      .stages-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 0.85rem;
      }

      .stage-card {
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 0.95rem 1.05rem;
      }

      .stage-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.75rem;
        padding-bottom: 0.5rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
      }

      .stage-index {
        font-size: 0.86rem;
        font-weight: 600;
        color: #f4f4f5;
      }

      .stage-type {
        font-size: 0.7rem;
        letter-spacing: 0.08em;
        color: #f59e0b;
        font-weight: 600;
      }

      .stage-stats {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 0.6rem;
      }

      .stage-stats label {
        display: block;
        font-size: 0.7rem;
        color: #8b92a1;
      }

      .stage-stats span {
        font-size: 0.84rem;
        font-weight: 600;
        color: #e4e4e7;
        font-variant-numeric: tabular-nums;
      }

      .kpi-strip {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 0.85rem;
      }

      .kpi-card {
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 0.9rem 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }

      .kpi-card label {
        font-size: 0.74rem;
        color: #8b92a1;
      }

      .kpi-card strong {
        font-size: 1.25rem;
        font-weight: 700;
        color: #f4f4f5;
        font-variant-numeric: tabular-nums;
      }

      .kpi-card span {
        font-size: 0.74rem;
        color: #6b7280;
        font-variant-numeric: tabular-nums;
      }

      .charts-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
      }

      @media (max-width: 960px) {
        .charts-grid {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 640px) {
        .sim-page {
          padding: 1.25rem 1rem 3rem;
          gap: 1.25rem;
        }

        .header-actions {
          width: 100%;
          justify-content: space-between;
        }

        .run-btn {
          width: 100%;
        }

        .vehicle-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.6rem;
        }

        .vehicle-card {
          padding: 0.78rem 0.85rem;
        }

        .active-panel-head {
          padding: 0.85rem 0.9rem;
        }

        .active-panel-actions {
          width: 100%;
        }

        .active-panel-actions .minimize-btn,
        .active-panel-actions .run-btn {
          flex: 1;
          min-width: 130px;
        }

        .vehicle-results {
          padding: 0.85rem;
        }

        .kpi-strip {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.65rem;
        }
      }

      @media (max-width: 400px) {
        .vehicle-grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class LaunchSimulationComponent implements OnInit, OnDestroy {
  readonly vehicles = signal<LaunchVehicleConfig[]>([]);
  readonly selectedVehicleId = signal<string>('gslv-mk3');
  readonly telemetry = signal<RocketPositionResult[]>([]);
  readonly packetCount = signal<number>(0);
  readonly running = signal<boolean>(false);
  readonly hasRun = signal<boolean>(false);
  readonly isMinimized = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly serviceOnline = this.simulationService.serviceOnline;

  readonly selectedVehicle = computed(() => {
    const id = this.selectedVehicleId();
    return this.vehicles().find((v) => v.id === id) ?? null;
  });

  readonly stageMarkers = computed<StageMarker[]>(() => {
    const v = this.selectedVehicle();
    if (!v) return [];
    const markers: StageMarker[] = [];
    let cumulative = 0;
    for (let i = 0; i < v.stages.length; i++) {
      const s = v.stages[i];
      if (s.burnTimeS > 0) {
        cumulative += s.burnTimeS;
        markers.push({ x: cumulative, label: `S${i + 1} MECO` });
      }
    }
    return markers;
  });

  readonly velocitySeries = computed<ChartPoint[]>(() =>
    this.telemetry().map((d) => ({ x: d.Time, y: d.Velocity / 1000 }))
  );

  readonly angleSeries = computed<ChartPoint[]>(() =>
    this.telemetry().map((d) => ({ x: d.Time, y: d.Angle }))
  );

  readonly altitudeSeries = computed<ChartPoint[]>(() =>
    this.telemetry().map((d) => ({ x: d.Time, y: d.PositionY }))
  );

  readonly trajectorySeries = computed<ChartPoint[]>(() =>
    this.telemetry().map((d) => ({ x: d.PositionX, y: d.PositionY }))
  );

  readonly totalTimeSeconds = computed(() => {
    const pts = this.telemetry();
    return pts.length > 0 ? pts[pts.length - 1].Time : 0;
  });

  readonly formattedTotalTime = computed(() => {
    const total = this.totalTimeSeconds();
    if (total <= 0) return '—';
    const mins = Math.floor(total / 60);
    const secs = Math.round(total % 60);
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  });

  readonly peakVelocity = computed(() => {
    const pts = this.telemetry();
    if (pts.length === 0) return 0;
    return pts.reduce((max, p) => (p.Velocity > max ? p.Velocity : max), 0);
  });

  readonly peakVelocityKmS = computed(() => this.peakVelocity() / 1000);

  readonly peakAltitude = computed(() => {
    const pts = this.telemetry();
    if (pts.length === 0) return 0;
    return pts.reduce((max, p) => (p.PositionY > max ? p.PositionY : max), 0);
  });

  readonly finalAngle = computed(() => {
    const pts = this.telemetry();
    return pts.length > 0 ? pts[pts.length - 1].Angle : 0;
  });

  private simSub?: Subscription;
  private vehiclesSub?: Subscription;

  constructor(
    private simulationService: LaunchSimulationService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  ngOnInit(): void {
    this.vehiclesSub = this.simulationService.fetchVehicles().subscribe((list) => {
      this.vehicles.set(list);
      if (list.length > 0 && !list.some((v) => v.id === this.selectedVehicleId())) {
        this.selectedVehicleId.set(list[0].id);
      }
    });
  }

  ngOnDestroy(): void {
    this.simSub?.unsubscribe();
    this.vehiclesSub?.unsubscribe();
  }

  selectVehicle(vehicleId: string): void {
    if (this.running()) return;
    this.selectedVehicleId.set(vehicleId);
    this.hasRun.set(false);
    this.isMinimized.set(false);
    this.telemetry.set([]);
    this.packetCount.set(0);
    this.errorMessage.set(null);
  }

  toggleMinimized(): void {
    this.isMinimized.update((v) => !v);
  }

  startSimulation(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.simSub?.unsubscribe();
    this.errorMessage.set(null);
    this.telemetry.set([]);
    this.packetCount.set(0);
    this.hasRun.set(true);
    this.isMinimized.set(false);
    this.running.set(true);

    const buffer: RocketPositionResult[] = [];
    this.simSub = this.simulationService
      .runSimulation(this.selectedVehicleId())
      .subscribe({
        next: (event) => {
          if (event.type === 'packet' && event.packet) {
            buffer.push(event.packet);
            this.packetCount.set(event.count ?? buffer.length);
            if (buffer.length % 25 === 0) {
              this.telemetry.set([...buffer]);
            }
          } else if (event.type === 'complete') {
            this.telemetry.set([...buffer]);
            this.running.set(false);
          }
        },
        error: (err: Error) => {
          this.telemetry.set([...buffer]);
          this.running.set(false);
          if (buffer.length === 0) {
            this.hasRun.set(false);
          }
          this.errorMessage.set(err.message);
        },
        complete: () => {
          this.telemetry.set([...buffer]);
          this.running.set(false);
        },
      });
  }

  activeStages(vehicle: LaunchVehicleConfig) {
    return vehicle.stages.filter((s) => s.burnTimeS > 0);
  }

  totalLiftOffMassTonnes(vehicle: LaunchVehicleConfig): number {
    return (
      vehicle.stages.reduce((sum, s) => sum + s.dryMassKg + s.fuelMassKg, 0) / 1000
    );
  }

  totalBurnTime(vehicle: LaunchVehicleConfig): number {
    return vehicle.stages.reduce((sum, s) => sum + s.burnTimeS, 0);
  }
}
