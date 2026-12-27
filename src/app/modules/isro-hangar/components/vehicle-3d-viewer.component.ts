import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  PLATFORM_ID,
  signal,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  IsroVehiclePartSpec,
  IsroVehicleSpec,
} from '../../../core/models/isro-vehicle.model';
import type { BuiltVehiclePart } from './vehicle-mesh-builder';
import type { VehiclePbrBitmaps, VehicleViewerRuntime } from './vehicle-viewer-runtime';

interface ProjectedPartLabel {
  partNumber: 1 | 2 | 3;
  text: string;
  accentHex: string;
  x: number;
  y: number;
}

type DragActionMode = 'rotate' | 'move';

@Component({
  selector: 'app-vehicle-3d-viewer',
  standalone: true,
  template: `
    <div
      class="viewer-shell"
      #viewerContainer
      [class.dragging-part]="activeDragPart() !== null"
    >
      <div class="viewer-controls">
        <button
          type="button"
          class="ctrl-btn primary"
          (click)="toggleSeparate()"
        >
          {{ isSeparated() ? 'Assemble Vehicle' : 'Separate Parts' }}
        </button>

        @if (isSeparated()) {
          <div class="segmented-pill" role="group" aria-label="Part interaction mode">
            <button
              type="button"
              class="seg-btn"
              [class.active]="dragMode() === 'rotate'"
              (click)="dragMode.set('rotate')"
            >
              Rotate
            </button>
            <button
              type="button"
              class="seg-btn"
              [class.active]="dragMode() === 'move'"
              (click)="dragMode.set('move')"
            >
              Move
            </button>
          </div>

          <button type="button" class="ctrl-btn" (click)="resetPartPoses()">
            Reset
          </button>
        }
      </div>

      <button
        type="button"
        class="pane-toggle-btn"
        [class.active-dock]="isMinimized"
        [attr.title]="isMinimized ? 'Expand 3D viewport' : 'Minimize 3D viewport'"
        (click)="toggleMinimized.emit()"
      >
        {{ isMinimized ? 'Expand 3D ⤢' : 'Minimize 3D ⤡' }}
      </button>

      <div class="camera-dock" aria-label="3D camera and plane controls">
        <div class="dock-group" aria-label="Move plane vertically">
          <button
            type="button"
            class="dock-btn"
            title="Move plane up"
            aria-label="Move plane up"
            (click)="shiftPlaneY(0.65)"
          >
            ↑
          </button>
          <button
            type="button"
            class="dock-btn"
            title="Move plane down"
            aria-label="Move plane down"
            (click)="shiftPlaneY(-0.65)"
          >
            ↓
          </button>
        </div>

        <div class="dock-group" aria-label="Zoom and frame">
          <button
            type="button"
            class="dock-btn"
            title="Zoom out"
            aria-label="Zoom out"
            (click)="zoomStep(1.38)"
          >
            −
          </button>
          <button
            type="button"
            class="dock-btn"
            title="Zoom in"
            aria-label="Zoom in"
            (click)="zoomStep(0.72)"
          >
            +
          </button>
          <button
            type="button"
            class="dock-btn dock-text"
            title="Reset camera framing"
            (click)="resetCamera()"
          >
            Fit
          </button>
        </div>
      </div>

      @if (isSeparated()) {
        <div class="labels-overlay">
          @for (lbl of projectedLabels(); track lbl.partNumber) {
            <button
              type="button"
              class="part-badge"
              [class.selected]="selectedPartNumber() === lbl.partNumber"
              [style.left.px]="lbl.x"
              [style.top.px]="lbl.y"
              [style.border-color]="selectedPartNumber() === lbl.partNumber ? lbl.accentHex : null"
              (click)="selectPart(lbl.partNumber)"
            >
              <span class="badge-dot" [style.background]="lbl.accentHex"></span>
              {{ lbl.text }}
            </button>
          }
        </div>
      }

      @if (!isMinimized) {
        <div class="viewer-hint">
          @if (!isSeparated()) {
            Tap or click model to separate parts · Drag to orbit · Pinch or scroll to zoom
          } @else {
            Drag part to {{ dragMode() === 'rotate' ? 'rotate' : 'move' }} · Two-finger / right-drag to pan
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }

      .viewer-shell {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 240px;
        overflow: hidden;
        cursor: grab;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
        outline: none;
        background: radial-gradient(circle at 50% 42%, #14171f 0%, #06070a 80%);
      }

      .viewer-shell:active {
        cursor: grabbing;
      }

      .viewer-shell.dragging-part {
        cursor: move;
      }

      .viewer-controls {
        position: absolute;
        top: 0.85rem;
        left: 0.85rem;
        z-index: 15;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.45rem;
        max-width: calc(100% - 9.5rem);
      }

      .segmented-pill {
        display: inline-flex;
        padding: 0.18rem;
        gap: 0.15rem;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(11, 13, 18, 0.88);
        backdrop-filter: blur(12px);
      }

      .seg-btn {
        padding: 0.34rem 0.68rem;
        border-radius: 6px;
        border: none;
        background: transparent;
        color: #a1a1aa;
        font: inherit;
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .seg-btn:hover {
        color: #f4f4f5;
      }

      .seg-btn.active {
        background: #f4f4f5;
        color: #090b0f;
      }

      .ctrl-btn,
      .pane-toggle-btn {
        padding: 0.44rem 0.82rem;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(11, 13, 18, 0.88);
        backdrop-filter: blur(12px);
        color: #e4e4e7;
        font: inherit;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .ctrl-btn:hover,
      .pane-toggle-btn:hover {
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.34);
      }

      .ctrl-btn.primary {
        background: #ef4444;
        border-color: #ef4444;
        color: #ffffff;
      }

      .ctrl-btn.primary:hover {
        background: #dc2626;
      }

      .pane-toggle-btn {
        position: absolute;
        top: 0.85rem;
        right: 0.85rem;
        z-index: 15;
      }

      .pane-toggle-btn.active-dock {
        background: #f4f4f5;
        border-color: #f4f4f5;
        color: #090b0f;
      }

      .camera-dock {
        position: absolute;
        right: 0.85rem;
        bottom: 0.85rem;
        z-index: 15;
        display: flex;
        align-items: center;
        gap: 0.45rem;
      }

      .dock-group {
        display: inline-flex;
        align-items: center;
        padding: 0.2rem;
        gap: 0.15rem;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(11, 13, 18, 0.88);
        backdrop-filter: blur(12px);
      }

      .dock-btn {
        min-width: 30px;
        height: 28px;
        padding: 0 0.45rem;
        border-radius: 7px;
        border: none;
        background: transparent;
        color: #d4d4d8;
        font: inherit;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s ease, color 0.15s ease;
      }

      .dock-btn.dock-text {
        font-size: 0.72rem;
        padding-inline: 0.62rem;
      }

      .dock-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #ffffff;
      }

      .labels-overlay {
        position: absolute;
        inset: 0;
        z-index: 12;
        pointer-events: none;
      }

      .part-badge {
        position: absolute;
        transform: translate(-50%, -50%);
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 0.42rem;
        padding: 0.28rem 0.65rem;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(8, 10, 14, 0.92);
        backdrop-filter: blur(10px);
        color: #e4e4e7;
        font: inherit;
        font-size: 0.7rem;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
      }

      .part-badge.selected {
        background: rgba(24, 27, 36, 0.98);
        color: #ffffff;
      }

      .badge-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
      }

      .viewer-hint {
        position: absolute;
        left: 0.85rem;
        bottom: 0.85rem;
        z-index: 12;
        padding: 0.34rem 0.72rem;
        border-radius: 4px;
        background: rgba(9, 11, 15, 0.84);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #8b92a1;
        font-size: 0.7rem;
        pointer-events: none;
      }

      @media (max-width: 768px) {
        .viewer-controls {
          top: 0.6rem;
          left: 0.6rem;
          max-width: calc(100% - 7.5rem);
          gap: 0.35rem;
        }

        .pane-toggle-btn {
          top: 0.6rem;
          right: 0.6rem;
          padding: 0.4rem 0.62rem;
          font-size: 0.7rem;
        }

        .ctrl-btn,
        .seg-btn {
          padding: 0.38rem 0.62rem;
          font-size: 0.7rem;
        }

        .camera-dock {
          right: 0.6rem;
          bottom: 0.6rem;
          gap: 0.35rem;
        }

        .dock-btn {
          min-width: 32px;
          height: 30px;
        }

        .viewer-hint {
          display: none;
        }

        .part-badge {
          font-size: 0.64rem;
          padding: 0.22rem 0.5rem;
        }
      }
    `,
  ],
})
export class Vehicle3dViewerComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('viewerContainer', { static: true })
  private containerRef!: ElementRef<HTMLDivElement>;

  @Input({ required: true }) vehicle!: IsroVehicleSpec;
  @Input() externalSelectedPartNumber: 1 | 2 | 3 | null = null;
  @Input() isMinimized = false;
  @Output() partSelected = new EventEmitter<IsroVehiclePartSpec | null>();
  @Output() toggleMinimized = new EventEmitter<void>();

  readonly isSeparated = signal<boolean>(false);
  readonly selectedPartNumber = signal<1 | 2 | 3 | null>(null);
  readonly dragMode = signal<DragActionMode>('rotate');
  readonly activeDragPart = signal<1 | 2 | 3 | null>(null);
  readonly projectedLabels = signal<ProjectedPartLabel[]>([]);

  private readonly isBrowser: boolean;
  private isDestroyed = false;
  private runtime?: VehicleViewerRuntime;
  private three?: typeof THREE;
  private renderer?: THREE.WebGLRenderer;
  private envRenderTarget?: THREE.WebGLRenderTarget;
  private envIdleTimer?: ReturnType<typeof setTimeout>;
  private textureWorker?: Worker;
  private pendingBitmaps?: VehiclePbrBitmaps;
  private needsFallbackTextures = false;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private controls?: OrbitControls;
  private vehicleRoot?: THREE.Group;
  private axisGuideLine?: THREE.Line;
  private builtParts: BuiltVehiclePart[] = [];
  private allHitMeshes: THREE.Mesh[] = [];
  private readonly extraTextures: THREE.Texture[] = [];

  private raycaster!: THREE.Raycaster;
  private pointerNdc!: THREE.Vector2;
  private dragPlane!: THREE.Plane;
  private dragHitPoint!: THREE.Vector3;
  private dragPrevHit!: THREE.Vector3;
  private _projVec!: THREE.Vector3;
  private _camUp!: THREE.Vector3;
  private _camRight!: THREE.Vector3;
  private _offsetVec!: THREE.Vector3;
  private _lastCamPos!: THREE.Vector3;

  private pointerDownPos = { x: 0, y: 0 };
  private pointerPrevPos = { x: 0, y: 0 };
  private draggingPartRef: BuiltVehiclePart | null = null;
  private manualPartMoved = new Set<number>();

  private animationFrameId?: number;
  private initFrameId?: number;
  private idleFramesRemaining = 0;
  private resizeObserver?: ResizeObserver;
  private onDownRef?: (e: PointerEvent) => void;
  private onMoveRef?: (e: PointerEvent) => void;
  private onUpRef?: (e: PointerEvent) => void;
  private onCancelRef?: (e: PointerEvent) => void;
  private onVisibilityRef?: () => void;

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    private _ngZone: NgZone
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) return;

    this._ngZone.runOutsideAngular(() => {
      // Yield first paint so LCP (p.dossier-sub) commits before fetching Three.js chunk or spawning workers
      this.initFrameId = requestAnimationFrame(() => {
        this.initFrameId = undefined;
        if (this.isDestroyed) return;

        this.startTextureWorker();

        void import('./vehicle-viewer-runtime')
          .then((rt) => {
            if (this.isDestroyed) return;
            this.runtime = rt;
            this.three = rt.THREE;

            if (this.pendingBitmaps) {
              rt.hydrateVehiclePbrFromBitmaps(this.pendingBitmaps);
              this.pendingBitmaps = undefined;
            } else if (this.needsFallbackTextures) {
              this.needsFallbackTextures = false;
              rt.paintVehiclePbrFallback();
            }

            this.initScene(rt);
            this.loadVehicleIntoScene();
            this.bindPointerEvents();
            this.requestFrames(12);
          })
          .catch(() => {
            this.cleanupTextureWorker();
            if (this.pendingBitmaps) {
              Object.values(this.pendingBitmaps).forEach((b) => b.close());
              this.pendingBitmaps = undefined;
            }
          });
      });
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['vehicle'] && !changes['vehicle'].firstChange && this.scene) {
      this.isSeparated.set(false);
      this.selectedPartNumber.set(null);
      this.projectedLabels.set([]);
      this.partSelected.emit(null);
      this.manualPartMoved.clear();
      this.loadVehicleIntoScene();
    }

    if (
      changes['externalSelectedPartNumber'] &&
      this.externalSelectedPartNumber !== null &&
      this.externalSelectedPartNumber !== this.selectedPartNumber()
    ) {
      this.selectedPartNumber.set(this.externalSelectedPartNumber);
      if (!this.isSeparated()) {
        this.isSeparated.set(true);
        if (this.axisGuideLine) this.axisGuideLine.visible = true;
      }
      this._lastCamPos?.set(999, 999, 999);
      this.requestFrames(45);
    }
  }

  toggleSeparate(): void {
    const next = !this.isSeparated();
    this.isSeparated.set(next);
    this.manualPartMoved.clear();

    if (next) {
      this.selectPart(1);
      if (this.axisGuideLine) this.axisGuideLine.visible = true;
    } else {
      this.selectedPartNumber.set(null);
      this.projectedLabels.set([]);
      this.partSelected.emit(null);
      if (this.axisGuideLine) this.axisGuideLine.visible = false;
      for (const part of this.builtParts) {
        part.group.rotation.set(0, 0, 0);
      }
    }
    this._lastCamPos?.set(999, 999, 999);
    this.requestFrames(50);
  }

  resetPartPoses(): void {
    this.manualPartMoved.clear();
    for (const part of this.builtParts) {
      part.group.rotation.set(0, 0, 0);
      const target = this.isSeparated() ? part.explodedPos : part.assembledPos;
      part.group.position.copy(target);
    }
    this._lastCamPos?.set(999, 999, 999);
    this.requestFrames(10);
  }

  shiftPlaneY(deltaY: number): void {
    if (!this.camera || !this.controls) return;
    this.camera.position.y += deltaY;
    this.controls.target.y += deltaY;
    this.controls.update();
    this._lastCamPos.set(999, 999, 999);
    this.requestFrames(12);
  }

  zoomStep(factor: number): void {
    if (!this.three || !this.camera || !this.controls) return;
    this._offsetVec.copy(this.camera.position).sub(this.controls.target);
    const nextLength = this.three.MathUtils.clamp(
      this._offsetVec.length() * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    this._offsetVec.setLength(nextLength);
    this.camera.position.copy(this.controls.target).add(this._offsetVec);
    this.controls.update();
    this._lastCamPos.set(999, 999, 999);
    this.requestFrames(12);
  }

  minimizePlane(): void {
    if (!this.camera || !this.controls) return;
    this._offsetVec.copy(this.camera.position).sub(this.controls.target).setLength(18);
    this.camera.position.copy(this.controls.target).add(this._offsetVec);
    this.controls.update();
    this._lastCamPos.set(999, 999, 999);
    this.requestFrames(12);
  }

  resetCamera(): void {
    if (!this.camera || !this.controls) return;
    const isNarrow = this.camera.aspect < 1;
    const scale = isNarrow ? 1.25 : 1;
    if (this.vehicle.id === 'gslv-mk2') {
      this.camera.position.set(4.1 * scale, 0.9 * scale, 4.9 * scale);
      this.controls.target.set(0, 0.25, 0);
    } else {
      this.camera.position.set(3.2 * scale, 1.35 * scale, 3.8 * scale);
      this.controls.target.set(0, 0.2, 0);
    }
    this.controls.update();
    this._lastCamPos.set(999, 999, 999);
    this.requestFrames(12);
  }

  selectPart(partNumber: 1 | 2 | 3): void {
    this.selectedPartNumber.set(partNumber);
    const spec = this.vehicle.parts.find((p) => p.partNumber === partNumber) ?? null;
    this.partSelected.emit(spec);
  }

  private startTextureWorker(): void {
    if (typeof Worker === 'undefined') {
      this.needsFallbackTextures = true;
      return;
    }

    try {
      const worker = new Worker(new URL('../workers/vehicle-textures.worker', import.meta.url), {
        type: 'module',
      });
      this.textureWorker = worker;

      worker.onmessage = (
        event: MessageEvent<{ supported: boolean; bitmaps?: VehiclePbrBitmaps }>
      ) => {
        const { supported, bitmaps } = event.data ?? { supported: false };
        this.cleanupTextureWorker();

        if (this.isDestroyed) {
          if (bitmaps) {
            Object.values(bitmaps).forEach((b) => b.close());
          }
          return;
        }

        if (supported && bitmaps) {
          if (this.runtime) {
            this.runtime.hydrateVehiclePbrFromBitmaps(bitmaps);
            this.requestFrames(4);
          } else {
            this.pendingBitmaps = bitmaps;
          }
        } else if (this.runtime) {
          this.runtime.paintVehiclePbrFallback();
          this.requestFrames(4);
        } else {
          this.needsFallbackTextures = true;
        }
      };

      worker.onerror = () => {
        this.cleanupTextureWorker();
        if (this.isDestroyed) return;
        if (this.runtime) {
          this.runtime.paintVehiclePbrFallback();
          this.requestFrames(4);
        } else {
          this.needsFallbackTextures = true;
        }
      };

      worker.postMessage('generate');
    } catch {
      this.needsFallbackTextures = true;
    }
  }

  private cleanupTextureWorker(): void {
    if (this.textureWorker) {
      this.textureWorker.terminate();
      this.textureWorker = undefined;
    }
  }

  private initScene(rt: VehicleViewerRuntime): void {
    const T = rt.THREE;
    const container = this.containerRef.nativeElement;
    const width = container.clientWidth || 780;
    const height = container.clientHeight || 560;

    this.raycaster = new T.Raycaster();
    this.pointerNdc = new T.Vector2();
    this.dragPlane = new T.Plane();
    this.dragHitPoint = new T.Vector3();
    this.dragPrevHit = new T.Vector3();
    this._projVec = new T.Vector3();
    this._camUp = new T.Vector3();
    this._camRight = new T.Vector3();
    this._offsetVec = new T.Vector3();
    this._lastCamPos = new T.Vector3(999, 999, 999);

    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(42, width / height, 0.1, 150);
    this.camera.position.set(3.8, 1.45, 4.6);

    this.renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Defer PMREM environment convolution off Frame 1 so initial vehicle render avoids GPU/CPU spike
    this.envIdleTimer = setTimeout(() => {
      this.envIdleTimer = undefined;
      if (this.isDestroyed || !this.renderer || !this.scene) return;
      const pmrem = new T.PMREMGenerator(this.renderer);
      const roomEnv = new rt.RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
      this.requestFrames(4);
    }, 80);

    this.controls = new rt.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 1.4;
    this.controls.maxDistance = 28;
    this.controls.addEventListener('change', () => this.requestFrames(16));

    const ambient = new T.AmbientLight(0xd4d4d8, 0.85);
    const keyLight = new T.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 7, 6);
    const rimLight = new T.DirectionalLight(0xf59e0b, 0.9);
    rimLight.position.set(-5, -2, -4);
    const fillLight = new T.DirectionalLight(0x93c5fd, 0.7);
    fillLight.position.set(-4, 3, 5);
    this.scene.add(ambient, keyLight, rimLight, fillLight);

    const grid = new T.GridHelper(16, 28, 0x27272a, 0x16181f);
    grid.position.y = -3.1;
    this.scene.add(grid);

    this.vehicleRoot = new T.Group();
    this.scene.add(this.vehicleRoot);

    const guideGeo = new T.BufferGeometry().setFromPoints([
      new T.Vector3(0, -2.5, 0),
      new T.Vector3(0, 2.7, 0),
    ]);
    this.axisGuideLine = new T.Line(
      guideGeo,
      new T.LineBasicMaterial({ color: 0x52525b, transparent: true, opacity: 0.45 })
    );
    this.axisGuideLine.visible = false;
    this.vehicleRoot.add(this.axisGuideLine);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.onVisibilityRef = () => {
      if (!document.hidden) {
        this.requestFrames(4);
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityRef);
  }

  private loadVehicleIntoScene(): void {
    const rt = this.runtime;
    const T = this.three;
    if (!rt || !T || !this.vehicleRoot || !this.camera || !this.controls) return;

    const disposedMaterials = new Set<THREE.Material>();
    for (const part of this.builtParts) {
      this.vehicleRoot.remove(part.group);
      part.group.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => disposedMaterials.add(m));
          } else if (obj.material) {
            disposedMaterials.add(obj.material);
          }
        }
      });
    }
    for (const mat of disposedMaterials) {
      rt.untrackPbrMaterial(mat);
      mat.dispose();
    }

    this.builtParts = rt.buildVehicleThreeParts(this.vehicle.id, this.extraTextures);
    this.allHitMeshes = [];

    for (const part of this.builtParts) {
      part.group.position.copy(part.assembledPos);
      this.vehicleRoot.add(part.group);
      this.allHitMeshes.push(...part.hitMeshes);
    }

    this.resetCamera();
    if (this.axisGuideLine) this.axisGuideLine.visible = false;
    this.requestFrames(12);
  }

  private bindPointerEvents(): void {
    const el = this.containerRef.nativeElement;

    this.onDownRef = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!e.isPrimary) return;

      this.updateNdc(e);
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.pointerPrevPos = { x: e.clientX, y: e.clientY };

      if (this.isSeparated() && this.camera && this.three) {
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const hits = this.raycaster.intersectObjects(this.allHitMeshes, false);
        if (hits.length > 0) {
          const partNum = hits[0].object.userData['partNumber'] as 1 | 2 | 3;
          const part = this.builtParts.find((p) => p.partNumber === partNum) ?? null;
          if (part) {
            this.draggingPartRef = part;
            this.manualPartMoved.add(part.partNumber);
            if (this.controls) this.controls.enabled = false;
            try {
              el.setPointerCapture(e.pointerId);
            } catch {
              // Ignore if capture is unsupported
            }

            const camDir = new this.three.Vector3();
            this.camera.getWorldDirection(camDir);
            this.dragPlane.setFromNormalAndCoplanarPoint(camDir, hits[0].point);
            this.dragPrevHit.copy(hits[0].point);

            this._ngZone.run(() => {
              this.activeDragPart.set(partNum);
              this.selectPart(partNum);
            });
          }
        }
      }
    };

    this.onMoveRef = (e: PointerEvent) => {
      if (!this.draggingPartRef || !this.camera || !e.isPrimary) return;
      this.updateNdc(e);

      const dx = e.clientX - this.pointerPrevPos.x;
      const dy = e.clientY - this.pointerPrevPos.y;
      this.pointerPrevPos = { x: e.clientX, y: e.clientY };

      if (this.dragMode() === 'rotate') {
        this._camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();
        this._camRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();
        this.draggingPartRef.group.rotateOnWorldAxis(this._camUp, dx * 0.012);
        this.draggingPartRef.group.rotateOnWorldAxis(this._camRight, dy * 0.012);
      } else {
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
          const delta = this.dragHitPoint.clone().sub(this.dragPrevHit);
          this.draggingPartRef.group.position.add(delta);
          this.dragPrevHit.copy(this.dragHitPoint);
          this._lastCamPos.set(999, 999, 999);
        }
      }
      this.requestFrames(8);
    };

    const endPartDrag = (e: PointerEvent) => {
      if (this.draggingPartRef) {
        this.draggingPartRef = null;
        if (this.controls) this.controls.enabled = true;
        if (el.hasPointerCapture(e.pointerId)) {
          try {
            el.releasePointerCapture(e.pointerId);
          } catch {
            // Ignore
          }
        }
        this._ngZone.run(() => this.activeDragPart.set(null));
        return true;
      }
      return false;
    };

    this.onUpRef = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      const wasDraggingPart = endPartDrag(e);

      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved > 8 || !this.camera) return;

      this.updateNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.allHitMeshes, false);
      if (hits.length === 0) return;

      if (!this.isSeparated()) {
        this._ngZone.run(() => this.toggleSeparate());
      } else if (!wasDraggingPart) {
        const partNum = hits[0].object.userData['partNumber'] as 1 | 2 | 3;
        this._ngZone.run(() => this.selectPart(partNum));
      }
    };

    this.onCancelRef = (e: PointerEvent) => {
      endPartDrag(e);
    };

    el.addEventListener('pointerdown', this.onDownRef);
    el.addEventListener('pointermove', this.onMoveRef);
    el.addEventListener('pointerup', this.onUpRef);
    el.addEventListener('pointercancel', this.onCancelRef);
  }

  private updateNdc(e: PointerEvent): void {
    const rect = this.containerRef.nativeElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private updateProjectedLabels(): void {
    if (!this.isSeparated() || !this.camera) return;
    const el = this.containerRef.nativeElement;
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (!width || !height) return;

    const labels: ProjectedPartLabel[] = [];
    for (const part of this.builtParts) {
      const spec = this.vehicle.parts.find((p) => p.partNumber === part.partNumber);
      if (!spec) continue;

      this._projVec.copy(part.group.position).project(this.camera);
      if (this._projVec.z > 1) continue;

      const x = (this._projVec.x * 0.5 + 0.5) * width;
      const y = (-this._projVec.y * 0.5 + 0.5) * height;
      labels.push({
        partNumber: part.partNumber,
        text: spec.shortLabel,
        accentHex: spec.accentHex,
        x: Math.max(85, Math.min(width - 85, x)),
        y: Math.max(60, Math.min(height - 50, y)),
      });
    }

    this._ngZone.run(() => this.projectedLabels.set(labels));
  }

  private requestFrames(count = 12): void {
    if (count > this.idleFramesRemaining) {
      this.idleFramesRemaining = count;
    }
    if (this.animationFrameId === undefined && !document.hidden) {
      this.animationFrameId = requestAnimationFrame(this.animate);
    }
  }

  private animate = (): void => {
    this.animationFrameId = undefined;
    if (!this.renderer || !this.scene || !this.camera || document.hidden) return;

    const separated = this.isSeparated();
    let animatingParts = false;

    for (const part of this.builtParts) {
      if (this.manualPartMoved.has(part.partNumber)) continue;
      const target = separated ? part.explodedPos : part.assembledPos;
      if (part.group.position.distanceToSquared(target) > 1e-5) {
        part.group.position.lerp(target, 0.12);
        animatingParts = true;
      } else {
        part.group.position.copy(target);
      }
    }

    const controlsChanged = this.controls?.update() ?? false;

    if (
      separated &&
      (animatingParts ||
        this.draggingPartRef !== null ||
        this._lastCamPos.distanceToSquared(this.camera.position) > 1e-5)
    ) {
      this._lastCamPos.copy(this.camera.position);
      this.updateProjectedLabels();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.idleFramesRemaining > 0) {
      this.idleFramesRemaining--;
    }
    if (animatingParts || controlsChanged || this.draggingPartRef !== null || this.idleFramesRemaining > 0) {
      this.animationFrameId = requestAnimationFrame(this.animate);
    }
  };

  private handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const el = this.containerRef.nativeElement;
    const width = el.clientWidth || 780;
    const height = el.clientHeight || 560;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this._lastCamPos.set(999, 999, 999);
    this.requestFrames(4);
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.cleanupTextureWorker();

    if (this.pendingBitmaps) {
      Object.values(this.pendingBitmaps).forEach((b) => b.close());
      this.pendingBitmaps = undefined;
    }
    if (this.envIdleTimer !== undefined) {
      clearTimeout(this.envIdleTimer);
      this.envIdleTimer = undefined;
    }
    if (this.initFrameId !== undefined) {
      cancelAnimationFrame(this.initFrameId);
    }
    if (this.animationFrameId !== undefined) {
      cancelAnimationFrame(this.animationFrameId);
    }
    if (this.onVisibilityRef) {
      document.removeEventListener('visibilitychange', this.onVisibilityRef);
    }
    this.resizeObserver?.disconnect();

    const el = this.containerRef.nativeElement;
    if (this.onDownRef) el.removeEventListener('pointerdown', this.onDownRef);
    if (this.onMoveRef) el.removeEventListener('pointermove', this.onMoveRef);
    if (this.onUpRef) el.removeEventListener('pointerup', this.onUpRef);
    if (this.onCancelRef) el.removeEventListener('pointercancel', this.onCancelRef);

    this.controls?.dispose();
    this.envRenderTarget?.dispose();
    for (const tex of this.extraTextures) {
      tex.dispose();
    }
    const T = this.three;
    const rt = this.runtime;
    if (T) {
      this.scene?.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Line) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => {
              rt?.untrackPbrMaterial(m);
              m.dispose();
            });
          } else {
            rt?.untrackPbrMaterial(obj.material);
            obj.material.dispose();
          }
        }
      });
    }
    this.renderer?.dispose();
  }
}
