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
import { FormsModule } from '@angular/forms';
import type * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  SatelliteAgency,
  SatelliteCatalogEntry,
} from '../../../core/models/satellite.model';
import {
  CountryGeoRecord,
  RealTimeWeatherTelemetry,
} from '../../../core/models/earth-geo.model';
import { SatelliteTrackerService } from '../../../core/services/satellite-tracker.service';
import { EarthGeographyService } from '../../../core/services/earth-geography.service';
import {
  cartesianToLatLon,
  computeLocalSolarTime,
  formatLatLon,
  latLonToCartesian,
} from '../../../core/helpers/geo-math.helper';
import { resolveAssetUrl } from '../../../core/helpers/cdn-asset.helper';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  EARTH_CLOUD_FRAGMENT_SHADER,
  EARTH_CLOUD_VERTEX_SHADER,
  EARTH_DAY_NIGHT_FRAGMENT_SHADER,
  EARTH_DAY_NIGHT_VERTEX_SHADER,
} from './earth-shaders';
import type { EarthTileOverlay } from './earth-tiles.helper';
import type { GlobeRuntime } from './globe-runtime';

const UTC_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const UTC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

interface NetworkConnectionInfo {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

interface SatelliteRuntimeState {
  entry: SatelliteCatalogEntry;
  latDeg: number;
  lonDeg: number;
  altKm: number;
  velocityKmS: number;
}

interface SatelliteSceneNode {
  state: SatelliteRuntimeState;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  orbitLine: THREE.Line;
  orbitMaterial: THREE.LineBasicMaterial;
}

type GlobeWorkerResponse =
  | { type: 'satInit'; satData: Float32Array; orbits: Float32Array[] }
  | { type: 'satTick'; satData: Float32Array; orbits?: Float32Array[] }
  | { type: 'issOrbitUpdated'; index: number; orbit: Float32Array }
  | { type: 'geoReady'; countries: CountryGeoRecord[]; borderVertices: Float32Array };

interface HoveredSatelliteInfo {
  name: string;
  agency: SatelliteAgency;
  mission: string;
  orbitType: string;
  noradId: string;
  altKm: string;
  velocityKmS: string;
  latLon: string;
  x: number;
  y: number;
  pinned?: boolean;
}

interface GlobeLocationInfo {
  locationName: string;
  latDeg: number;
  lonDeg: number;
  latLonLabel: string;
  solarPhase: 'Daylight' | 'Twilight' | 'Night · City Lights On';
  isNight: boolean;
  localSolarTime: string;
  pinned: boolean;
  weatherLoading?: boolean;
  weather?: RealTimeWeatherTelemetry | null;
}

interface CountryLabelMarker {
  name: string;
  x: number;
  y: number;
  isCity?: boolean;
}

interface CityLandmark {
  name: string;
  unitX: number;
  unitY: number;
  unitZ: number;
}

const CITY_LANDMARKS: CityLandmark[] = (
  [
    ['New Delhi', 28.61, 77.21],
    ['Mumbai', 19.08, 72.88],
    ['Bengaluru', 12.97, 77.59],
    ['Sriharikota', 13.72, 80.23],
    ['Thiruvananthapuram', 8.52, 76.94],
    ['Chennai', 13.08, 80.27],
    ['Kolkata', 22.57, 88.36],
    ['Tokyo', 35.68, 139.77],
    ['Singapore', 1.35, 103.82],
    ['Beijing', 39.9, 116.4],
    ['Dubai', 25.2, 55.27],
    ['Cairo', 30.04, 31.24],
    ['London', 51.51, -0.13],
    ['Paris', 48.86, 2.35],
    ['Berlin', 52.52, 13.4],
    ['Moscow', 55.76, 37.62],
    ['New York', 40.71, -74.01],
    ['Cape Canaveral', 28.39, -80.6],
    ['Houston', 29.76, -95.37],
    ['Los Angeles', 34.05, -118.24],
    ['Kourou', 5.16, -52.65],
    ['Baikonur', 45.96, 63.31],
    ['Rio de Janeiro', -22.91, -43.17],
    ['Sydney', -33.87, 151.21],
    ['Cape Town', -33.92, 18.42],
  ] as const
).map(([name, lat, lon]) => {
  const pt = latLonToCartesian(lat, lon, 1);
  return { name, unitX: pt.x, unitY: pt.y, unitZ: pt.z };
});

type AgencyFilter = 'ALL' | 'ISRO' | 'GLOBAL';

@Component({
  selector: 'app-space-globe',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div
      class="globe-shell"
      #globeContainer
      [class.hovering-sat]="hoveredSat() !== null"
      aria-label="Interactive 3D Earth globe with real-time day/night illumination, country borders, and satellites"
    >
      @if (webglUnavailable()) {
        <div class="globe-fallback" role="alert">
          <p class="fallback-title">3D WebGL Globe Unavailable</p>
          <p class="fallback-sub">
            Hardware acceleration or WebGL is disabled on this browser. Enable WebGL or reload to view the 3D globe.
          </p>
        </div>
      } @else if (!canvasReady()) {
        <div class="globe-loading-chip" aria-live="polite">
          <span class="boot-spinner"></span>
          <span>Loading Home...</span>
        </div>
      }

      <div class="globe-top-hud">
        <div class="hud-left-controls">
          <div class="hud-pills">
            <button
              type="button"
              class="hud-pill"
              [class.active]="agencyFilter() === 'ALL'"
              (click)="setAgencyFilter('ALL')"
            >
              All ({{ totalCount() }})
            </button>
            <button
              type="button"
              class="hud-pill isro"
              [class.active]="agencyFilter() === 'ISRO'"
              (click)="setAgencyFilter('ISRO')"
            >
              <span class="dot isro-dot"></span> ISRO
            </button>
            <button
              type="button"
              class="hud-pill global"
              [class.active]="agencyFilter() === 'GLOBAL'"
              (click)="setAgencyFilter('GLOBAL')"
            >
              <span class="dot global-dot"></span> NASA &amp; Global
            </button>
          </div>

          <div class="country-finder-wrap">
            <div class="country-finder">
              <svg
                class="finder-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                [(ngModel)]="countryQuery"
                (focus)="onCountryInputFocus()"
                (blur)="onCountryInputBlur()"
                (ngModelChange)="onCountryQueryChange($event)"
                (keydown.enter)="flyToCountry()"
                placeholder="Locate country (e.g. India)..."
                aria-label="Locate country on globe"
                autocomplete="off"
              />
              <button type="button" class="finder-btn" (click)="flyToCountry()">Search</button>
            </div>

            @if (countryDropdownOpen() && filteredCountryNames().length > 0) {
              <ul class="country-dropdown" role="listbox" aria-label="Matching countries">
                @for (name of filteredCountryNames(); track name) {
                  <li>
                    <button
                      type="button"
                      class="country-option"
                      (mousedown)="selectCountryOption(name, $event)"
                      (click)="selectCountryOption(name)"
                    >
                      <span>{{ name }}</span>
                      <span class="option-arrow" aria-hidden="true">↗</span>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        </div>

        <div class="hud-right-controls">
          <div
            class="solar-status-pill"
            title="Live UTC date & time (network-calibrated against device clock) and Sun zenith (solar noon) coordinates"
          >
            <span class="utc-clock">{{ utcClockLabel() }}</span>
            <span class="divider-dot">·</span>
            <span>☀ Noon: {{ subsolarLabel() }}</span>
          </div>

          <button
            type="button"
            class="hud-pill speed-pill"
            (click)="toggleTimeScale()"
            title="Toggle orbital & solar simulation speed"
          >
            {{ timeScale() === 1 ? '1× Real-Time' : '60× Sim' }}
          </button>
        </div>
      </div>

      <div class="country-labels-layer" aria-hidden="true">
        @for (label of visibleLabels(); track label.name) {
          <span
            class="country-label"
            [class.city-label]="label.isCity"
            [style.left.px]="label.x"
            [style.top.px]="label.y"
          >
            @if (label.isCity) {
              <span class="city-pin"></span>
            }
            {{ label.name }}
          </span>
        }
      </div>

      @if (hoveredSat(); as sat) {
        <div
          class="sat-tooltip"
          [class.sat-pinned]="sat.pinned"
          [style.left.px]="sat.x"
          [style.top.px]="sat.y"
          role="status"
        >
          <div class="tooltip-header">
            <span class="agency-tag" [class.isro-tag]="sat.agency === 'ISRO'">
              {{ sat.agency }} · {{ sat.orbitType }}
            </span>
            <div class="tooltip-head-right">
              <span class="norad-id">NORAD #{{ sat.noradId }}</span>
              @if (sat.pinned) {
                <button
                  type="button"
                  class="sat-close"
                  aria-label="Close satellite info"
                  (click)="clearPinnedSatellite()"
                >
                  ✕
                </button>
              }
            </div>
          </div>
          <div class="tooltip-name">{{ sat.name }}</div>
          <div class="tooltip-mission">{{ sat.mission }}</div>
          <div class="tooltip-metrics">
            <div><span>ALT</span><strong>{{ sat.altKm }} km</strong></div>
            <div><span>VEL</span><strong>{{ sat.velocityKmS }} km/s</strong></div>
            <div><span>POS</span><strong>{{ sat.latLon }}</strong></div>
          </div>
        </div>
      }

      @if (locationInfo(); as loc) {
        <div class="location-card" role="status">
          <div class="loc-header">
            <div>
              <span class="loc-phase" [class.night]="loc.isNight">
                {{ loc.isNight ? '🌙 ' : '☀ ' }}{{ loc.solarPhase }}
              </span>
              <h3>{{ loc.locationName }}</h3>
            </div>
            @if (loc.pinned) {
              <button
                type="button"
                class="loc-close"
                aria-label="Unpin location"
                (click)="clearPinnedLocation()"
              >
                ✕
              </button>
            }
          </div>

          <div class="loc-coords">
            <span>{{ loc.latLonLabel }}</span>
            <span>Solar Time ~{{ loc.localSolarTime }}</span>
          </div>

          @if (loc.weatherLoading) {
            <div class="loc-weather-note">Fetching live local telemetry...</div>
          } @else if (loc.weather) {
            <div class="loc-weather-grid">
              <div>
                <span>LOCAL TIME</span>
                <strong>{{ loc.weather.localTimeLabel }} {{ loc.weather.timezoneAbbr }}</strong>
              </div>
              <div>
                <span>TEMP</span>
                <strong>{{ loc.weather.temperatureC }}°C</strong>
              </div>
              <div>
                <span>CLOUDS</span>
                <strong>{{ loc.weather.cloudCoverPct }}%</strong>
              </div>
              <div>
                <span>WIND</span>
                <strong>{{ loc.weather.windSpeedKmh }} km/h</strong>
              </div>
            </div>
          } @else if (!loc.pinned) {
            <div class="loc-weather-note">Click anywhere on Earth for live weather &amp; telemetry</div>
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

      .globe-shell {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 100%;
        cursor: grab;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
        outline: none;
        border-radius: 0;
        overflow: hidden;
        background: radial-gradient(circle at 50% 45%, #111520 0%, #050608 75%);
      }

      .globe-shell:active {
        cursor: grabbing;
      }

      .globe-shell.hovering-sat {
        cursor: pointer;
      }

      .globe-loading-chip {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        z-index: 5;
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        padding: 0.48rem 0.95rem;
        border-radius: 999px;
        background: rgba(11, 13, 18, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(12px);
        color: #d4d4d8;
        font-size: 0.76rem;
        font-weight: 500;
        pointer-events: none;
      }

      .globe-fallback {
        position: absolute;
        inset: 0;
        z-index: 5;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.65rem;
        padding: 1.5rem;
        text-align: center;
        background: radial-gradient(circle at 50% 45%, #111624 0%, #050608 75%);
      }

      .boot-spinner {
        width: 13px;
        height: 13px;
        border-radius: 50%;
        border: 2px solid rgba(56, 189, 248, 0.25);
        border-top-color: #38bdf8;
        animation: bootSpin 0.85s linear infinite;
      }

      .fallback-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 600;
        color: #f4f4f5;
      }

      .fallback-sub {
        margin: 0;
        max-width: 320px;
        font-size: 0.8rem;
        line-height: 1.45;
        color: #a1a1aa;
      }

      @keyframes bootSpin {
        to {
          transform: rotate(360deg);
        }
      }

      .globe-top-hud {
        position: absolute;
        top: 1rem;
        left: 1rem;
        right: 1rem;
        z-index: 12;
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 0.65rem;
        pointer-events: none;
      }

      .hud-left-controls,
      .hud-right-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
        pointer-events: none;
      }

      .hud-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        pointer-events: auto;
      }

      .hud-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.38rem;
        padding: 0.38rem 0.78rem;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(11, 13, 18, 0.84);
        backdrop-filter: blur(12px);
        color: #a1a1aa;
        font: inherit;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
        pointer-events: auto;
        transition: all 0.18s ease;
      }

      .hud-pill:hover {
        color: #f4f4f5;
        border-color: rgba(255, 255, 255, 0.28);
      }

      .hud-pill.active {
        color: #090b0f;
        background: #f4f4f5;
        border-color: #f4f4f5;
      }

      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
      }

      .isro-dot {
        background: #f59e0b;
        box-shadow: 0 0 8px #f59e0b;
      }

      .global-dot {
        background: #10b981;
        box-shadow: 0 0 8px #10b981;
      }

      .country-finder-wrap {
        position: relative;
        pointer-events: auto;
      }

      .country-finder {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.22rem 0.24rem 0.22rem 0.65rem;
        border-radius: 9px;
        background: rgba(11, 13, 18, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(14px);
        transition: border-color 0.18s ease, box-shadow 0.18s ease;
      }

      .country-finder:focus-within {
        border-color: rgba(255, 255, 255, 0.34);
        box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.08);
      }

      .finder-icon {
        width: 14px;
        height: 14px;
        color: #8b92a1;
        flex-shrink: 0;
      }

      .country-finder input {
        width: 175px;
        background: transparent;
        border: none;
        outline: none;
        color: #f4f4f5;
        font: inherit;
        font-size: 0.78rem;
      }

      .country-finder input::placeholder {
        color: #71717a;
      }

      .finder-btn {
        border: none;
        border-radius: 6px;
        padding: 0.34rem 0.78rem;
        background: #f4f4f5;
        color: #090b0f;
        font: inherit;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
        transition: background 0.16s ease, transform 0.16s ease;
      }

      .finder-btn:hover {
        background: #ffffff;
      }

      .finder-btn:active {
        transform: scale(0.97);
      }

      .country-dropdown {
        position: absolute;
        top: calc(100% + 0.35rem);
        left: 0;
        right: 0;
        z-index: 30;
        margin: 0;
        padding: 0.3rem;
        list-style: none;
        max-height: 220px;
        overflow-y: auto;
        border-radius: 10px;
        background: rgba(11, 13, 18, 0.96);
        border: 1px solid rgba(255, 255, 255, 0.16);
        backdrop-filter: blur(16px);
        box-shadow: 0 16px 36px rgba(0, 0, 0, 0.78);
      }

      .country-option {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.5rem 0.65rem;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: #e4e4e7;
        font: inherit;
        font-size: 0.78rem;
        text-align: left;
        cursor: pointer;
        transition: background 0.14s ease, color 0.14s ease;
      }

      .country-option:hover {
        background: rgba(255, 255, 255, 0.08);
        color: #ffffff;
      }

      .option-arrow {
        color: #71717a;
        font-size: 0.72rem;
      }

      .solar-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.38rem 0.78rem;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(11, 13, 18, 0.84);
        backdrop-filter: blur(12px);
        color: #d4d4d8;
        font-size: 0.73rem;
        font-weight: 500;
        pointer-events: auto;
      }

      .utc-clock {
        font-variant-numeric: tabular-nums;
        color: #10b981;
        font-weight: 600;
      }

      .divider-dot {
        color: #52525b;
      }

      .country-labels-layer {
        position: absolute;
        inset: 0;
        z-index: 6;
        pointer-events: none;
        overflow: hidden;
      }

      .country-label {
        position: absolute;
        transform: translate(-50%, -50%);
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.12rem 0.38rem;
        border-radius: 4px;
        background: rgba(6, 7, 9, 0.58);
        color: rgba(244, 244, 245, 0.88);
        font-size: 0.66rem;
        font-weight: 500;
        letter-spacing: 0.04em;
        white-space: nowrap;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
      }

      .country-label.city-label {
        background: rgba(8, 13, 22, 0.72);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #e0f2fe;
        font-size: 0.63rem;
      }

      .city-pin {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #38bdf8;
        box-shadow: 0 0 6px #38bdf8;
      }

      .sat-tooltip {
        position: absolute;
        z-index: 22;
        min-width: 230px;
        max-width: 280px;
        padding: 0.75rem 0.9rem;
        border-radius: 12px;
        background: rgba(11, 13, 18, 0.94);
        border: 1px solid rgba(255, 255, 255, 0.22);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.78);
        backdrop-filter: blur(14px);
        pointer-events: none;
        transform: translate(14px, -50%);
      }

      .sat-tooltip.sat-pinned {
        pointer-events: auto;
      }

      .tooltip-head-right {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
      }

      .sat-close {
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: transparent;
        color: #a1a1aa;
        border-radius: 6px;
        width: 22px;
        height: 22px;
        padding: 0;
        cursor: pointer;
        font-size: 0.68rem;
        line-height: 1;
      }

      .tooltip-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.3rem;
      }

      .agency-tag {
        padding: 0.14rem 0.48rem;
        border-radius: 6px;
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
        font-size: 0.65rem;
        font-weight: 700;
        letter-spacing: 0.08em;
      }

      .agency-tag.isro-tag {
        background: rgba(245, 158, 11, 0.18);
        color: #fcd34d;
      }

      .norad-id {
        font-size: 0.66rem;
        color: #71717a;
      }

      .tooltip-name {
        font-size: 0.94rem;
        font-weight: 700;
        color: #f4f4f5;
      }

      .tooltip-mission {
        font-size: 0.75rem;
        color: #a1a1aa;
        margin: 0.18rem 0 0.55rem;
      }

      .tooltip-metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.4rem;
        padding-top: 0.5rem;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
      }

      .tooltip-metrics span {
        display: block;
        font-size: 0.6rem;
        color: #71717a;
        letter-spacing: 0.08em;
      }

      .tooltip-metrics strong {
        font-size: 0.74rem;
        color: #f4f4f5;
      }

      .location-card {
        position: absolute;
        left: 1.25rem;
        bottom: 1.25rem;
        z-index: 15;
        min-width: 270px;
        max-width: 340px;
        padding: 0.85rem 1rem;
        border-radius: 12px;
        background: rgba(11, 13, 18, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(14px);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.68);
      }

      .loc-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 0.5rem;
      }

      .loc-phase {
        display: inline-block;
        padding: 0.16rem 0.5rem;
        border-radius: 6px;
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        background: rgba(250, 204, 21, 0.14);
        color: #fde047;
      }

      .loc-phase.night {
        background: rgba(245, 158, 11, 0.16);
        color: #fbbf24;
      }

      .loc-header h3 {
        margin: 0.35rem 0 0;
        font-size: 1rem;
        color: #f4f4f5;
      }

      .loc-close {
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: transparent;
        color: #a1a1aa;
        border-radius: 6px;
        width: 24px;
        height: 24px;
        cursor: pointer;
        font-size: 0.72rem;
      }

      .loc-coords {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        margin-top: 0.45rem;
        font-size: 0.74rem;
        color: #a1a1aa;
        font-variant-numeric: tabular-nums;
      }

      .loc-weather-note {
        margin-top: 0.55rem;
        padding-top: 0.5rem;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        font-size: 0.72rem;
        color: #71717a;
      }

      .loc-weather-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.5rem 0.75rem;
        margin-top: 0.6rem;
        padding-top: 0.55rem;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
      }

      .loc-weather-grid span {
        display: block;
        font-size: 0.6rem;
        color: #71717a;
        letter-spacing: 0.07em;
      }

      .loc-weather-grid strong {
        font-size: 0.76rem;
        color: #f4f4f5;
      }

      @media (max-width: 768px) {
        .globe-top-hud {
          top: 0.55rem;
          left: 0.55rem;
          right: 0.55rem;
          gap: 0.4rem;
        }

        .hud-left-controls,
        .hud-right-controls {
          width: 100%;
          justify-content: space-between;
          gap: 0.4rem;
        }

        .hud-pills {
          width: 100%;
        }

        .hud-pill {
          padding: 0.34rem 0.62rem;
          font-size: 0.7rem;
        }

        .country-finder-wrap {
          width: 100%;
        }

        .country-finder {
          width: 100%;
          max-width: none;
          padding: 0.28rem 0.3rem 0.28rem 0.75rem;
          border-radius: 10px;
        }

        .country-finder input {
          flex: 1;
          width: 100%;
          min-width: 0;
          font-size: 0.82rem;
        }

        .finder-btn {
          padding: 0.4rem 0.9rem;
          font-size: 0.76rem;
        }

        .solar-status-pill {
          padding: 0.32rem 0.58rem;
          font-size: 0.66rem;
          flex: 1 1 auto;
          min-width: 0;
          max-width: none;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .location-card {
          left: 0.65rem;
          right: 0.65rem;
          bottom: 3.1rem;
          min-width: 0;
          max-width: none;
          padding: 0.68rem 0.85rem;
        }

        .loc-header h3 {
          font-size: 0.9rem;
        }

        .sat-tooltip {
          left: 0.65rem !important;
          right: 0.65rem !important;
          bottom: 3.1rem !important;
          top: auto !important;
          max-width: none;
          min-width: 0;
          padding: 0.75rem 0.9rem;
          transform: none;
        }
      }
    `,
  ],
})
export class SpaceGlobeComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('globeContainer', { static: true })
  private containerRef!: ElementRef<HTMLDivElement>;

  @Input() autoRotate = true;
  @Output() zoomedInChange = new EventEmitter<boolean>();

  readonly hoveredSat = signal<HoveredSatelliteInfo | null>(null);
  readonly locationInfo = signal<GlobeLocationInfo | null>(null);
  readonly visibleLabels = signal<CountryLabelMarker[]>([]);
  readonly countryNames = signal<string[]>([]);
  readonly filteredCountryNames = signal<string[]>([]);
  readonly countryDropdownOpen = signal<boolean>(false);
  readonly agencyFilter = signal<AgencyFilter>('ALL');
  readonly timeScale = signal<number>(1);
  readonly totalCount = signal<number>(this._satTracker.getSatelliteCount());
  readonly utcClockLabel = signal<string>('');
  readonly subsolarLabel = signal<string>('');
  readonly canvasReady = signal<boolean>(false);
  readonly webglUnavailable = signal<boolean>(false);

  countryQuery = '';

  private readonly earthRadius = 1.35;
  private readonly isBrowser: boolean;

  private three?: typeof THREE;
  private runtime?: GlobeRuntime;
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private controls?: OrbitControls;
  private earthMesh?: THREE.Mesh;
  private earthShaderMat?: THREE.ShaderMaterial;
  private atmosphereMat?: THREE.ShaderMaterial;
  private cloudShaderMat?: THREE.ShaderMaterial;
  private cloudsMesh?: THREE.Mesh;
  private tileOverlay?: EarthTileOverlay;
  private terminatorRing?: THREE.LineLoop;
  private subsolarBeacon?: THREE.Mesh;
  private starsPoints?: THREE.Points;
  private borderLines?: THREE.LineSegments;
  private borderMat?: THREE.LineBasicMaterial;
  private readonly texturesToDispose = new Set<THREE.Texture>();
  private dayTextureTier = 0;
  private nightTextureTier = 0;

  private countries: CountryGeoRecord[] = [];
  private satNodes: SatelliteSceneNode[] = [];
  private visibleHitMeshes: THREE.Mesh[] = [];
  private hoveredNode: SatelliteSceneNode | null = null;
  private pinnedSatNode: SatelliteSceneNode | null = null;
  private pinnedLocation: GlobeLocationInfo | null = null;
  private lastHoverLocKey = '';

  private raycaster?: THREE.Raycaster;
  private pointerNdc?: THREE.Vector2;
  private pointerPx = { x: 0, y: 0 };
  private pointerDownPx = { x: 0, y: 0 };
  private isPointerInside = false;
  private pointerDirty = false;

  // Reusable scratch objects initialized lazily with Three.js runtime
  private _sunVec?: THREE.Vector3;
  private _camDir?: THREE.Vector3;
  private _labelVec?: THREE.Vector3;
  private _zAxis?: THREE.Vector3;
  private _terminatorQuat?: THREE.Quaternion;
  private _lastLabelCamPos?: THREE.Vector3;

  private simBaseWallMs = Date.now();
  private simBaseEpochMs = Date.now();
  private networkUtcOffsetMs = 0;
  private lastDisplayedHudSec = -1;
  private lastSatUpdateMs = 0;
  private lastOrbitRefreshMs = 0;
  private lastSolarUpdateMs = 0;
  private lastHoverCheckMs = 0;

  private cameraFlyTarget?: THREE.Vector3;
  private animationFrameId?: number;
  private initFrameId?: number;
  private satMountRafId?: number;
  private hudClockInterval?: ReturnType<typeof setInterval>;
  private isMobileViewport = false;
  private currentPixelRatio = 1;
  private orbitSegments = 64;
  private globeWorker?: Worker;
  private satTickInFlight = false;
  private latestSatData?: Float32Array;
  private latestOrbits?: Float32Array[];
  private detailTexturesStarted = false;
  private geoRequested = false;
  private issTleRefreshed = false;
  private isZoomedState = false;
  private geoStartTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;
  private resizeObserver?: ResizeObserver;

  private onPointerDownRef?: (e: PointerEvent) => void;
  private onPointerMoveRef?: (e: PointerEvent) => void;
  private onPointerUpRef?: (e: PointerEvent) => void;
  private onPointerLeaveRef?: () => void;
  private onVisibilityRef?: () => void;

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    private _ngZone: NgZone,
    private _satTracker: SatelliteTrackerService,
    private _earthGeo: EarthGeographyService
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['autoRotate'] && this.controls) {
      this.controls.autoRotate = this.shouldAutoRotate();
    }
  }

  private getInitialCameraDistance(aspect: number): number {
    return aspect < 1 ? Math.min(7.6, Math.max(5.2, 4.6 / Math.max(0.55, aspect))) : 5.2;
  }

  private getMaxCameraDistance(aspect: number): number {
    return aspect < 1 ? 10.5 : 8.0;
  }

  private shouldAutoRotate(camDist?: number): boolean {
    const dist = camDist ?? this.camera?.position.length() ?? 5.2;
    // Automatically pause Earth rotation once user starts zooming in so map tiles load cleanly
    return this.autoRotate && !this.hoveredNode && !this.pinnedLocation && dist >= 2.72;
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) return;

    this.syncNetworkUtcClock();
    this.updateHudSolarSnapshot();
    this._ngZone.runOutsideAngular(() => {
      this.hudClockInterval = setInterval(() => {
        if (this.destroyed) {
          if (this.hudClockInterval) {
            clearInterval(this.hudClockInterval);
            this.hudClockInterval = undefined;
          }
          return;
        }
        const simSec = Math.floor(this.getSimulationDate().getTime() / 1000);
        if (simSec !== this.lastDisplayedHudSec) {
          this._ngZone.run(() => this.updateHudSolarSnapshot());
        }
      }, 250);
    });

    // On mobile & constrained links download crisp 512 (~26 KB total) instead of 1024; 4K waits for zoom
    const compactBoot = window.innerWidth < 768 || this.isUltraConstrainedNetwork();
    const bootRes = compactBoot ? '512' : '1024';
    const runtimePromise = import('./globe-runtime');
    const fastDayPromise = this.preloadImage(resolveAssetUrl(`assets/textures/earth_day_${bootRes}.jpg`));
    const fastNightPromise = this.preloadImage(
      resolveAssetUrl(`assets/textures/earth_night_${bootRes}.jpg`)
    );

    runtimePromise
      .then((rt) => {
        if (this.destroyed) return;
        this.runtime = rt;
        this.three = rt.THREE;

        this._ngZone.runOutsideAngular(() => {
          this.initFrameId = requestAnimationFrame(() => {
            this.initFrameId = undefined;
            if (this.destroyed) return;

            if (!this.initScene(rt)) {
              return;
            }
            this.bindPointerEvents();
            this.onVisibilityRef = () => {
              if (document.hidden) {
                if (this.animationFrameId !== undefined) {
                  cancelAnimationFrame(this.animationFrameId);
                  this.animationFrameId = undefined;
                }
              } else if (this.animationFrameId === undefined) {
                this.animationFrameId = requestAnimationFrame(this.animate);
              }
            };
            document.addEventListener('visibilitychange', this.onVisibilityRef);
            if (!document.hidden) {
              this.animate();
            }

            this.startStartupTexturePipeline(rt, fastDayPromise, fastNightPromise);
            this.startGlobeWorker(rt);

            // Stagger satellite mesh compilation AFTER Frame-1 Earth paints cleanly
            this.satMountRafId = requestAnimationFrame(() => {
              this.satMountRafId = undefined;
              this.mountSatellitesBatch(rt, 0);
            });
          });
        });
      })
      .catch(() => {
        if (!this.destroyed) {
          this.webglUnavailable.set(true);
        }
      });
  }

  private preloadImage(url: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(() => resolve(img), () => resolve(img));
        } else {
          resolve(img);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  private getRealUtcMs(): number {
    return Date.now() + this.networkUtcOffsetMs;
  }

  private formatUtcDateTimeLabel(utcDate: Date): string {
    const weekday = UTC_WEEKDAYS[utcDate.getUTCDay()];
    const day = String(utcDate.getUTCDate()).padStart(2, '0');
    const month = UTC_MONTHS[utcDate.getUTCMonth()];
    const hh = String(utcDate.getUTCHours()).padStart(2, '0');
    const mm = String(utcDate.getUTCMinutes()).padStart(2, '0');
    const ss = String(utcDate.getUTCSeconds()).padStart(2, '0');
    return `${weekday}, ${day} ${month} · ${hh}:${mm}:${ss} UTC`;
  }

  private applyServerUtcSkew(estimatedServerUtcMs: number, toleranceMs: number): void {
    if (!Number.isFinite(estimatedServerUtcMs) || this.destroyed) return;
    const skewMs = estimatedServerUtcMs - Date.now();
    if (Math.abs(skewMs) <= toleranceMs) return;

    const prevReal = this.simBaseEpochMs;
    this.networkUtcOffsetMs = skewMs;
    if (this.timeScale() === 1) {
      this.simBaseEpochMs = this.getRealUtcMs();
      this.simBaseWallMs = Date.now();
    } else {
      this.simBaseEpochMs = prevReal + skewMs;
    }
    this.lastDisplayedHudSec = -1;
    this.lastSolarUpdateMs = 0;
    this._ngZone.run(() => this.updateHudSolarSnapshot());
  }

  private syncNetworkUtcClock(): void {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const t0 = performance.now();

    fetch('https://timeapi.io/api/time/current/zone?timeZone=UTC', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status))))
      .then((data: { dateTime?: string }) => {
        clearTimeout(timer);
        if (!data?.dateTime || this.destroyed) return;
        const parsedMs = Date.parse(data.dateTime.slice(0, 23) + 'Z');
        if (!Number.isFinite(parsedMs)) return;
        const rttHalf = (performance.now() - t0) / 2;
        this.applyServerUtcSkew(parsedMs + rttHalf, 1500);
      })
      .catch(() => {
        clearTimeout(timer);
        if (this.destroyed) return;
        const fallbackT0 = performance.now();
        fetch('/', { method: 'HEAD', cache: 'no-store' })
          .then((res) => {
            const headerDate = res.headers.get('date');
            if (!headerDate) return;
            const parsedServerMs = Date.parse(headerDate);
            const rttHalf = (performance.now() - fallbackT0) / 2;
            this.applyServerUtcSkew(parsedServerMs + rttHalf, 2500);
          })
          .catch(() => {
            // Ignore offline/network probe errors and stay on device clock
          });
      });
  }

  private updateHudSolarSnapshot(): void {
    const simDate = this.getSimulationDate();
    this.lastDisplayedHudSec = Math.floor(simDate.getTime() / 1000);
    const sun = this._earthGeo.getSubsolarPoint(simDate);
    this.utcClockLabel.set(this.formatUtcDateTimeLabel(simDate));
    this.subsolarLabel.set(formatLatLon(sun.latDeg, sun.lonDeg, 1));
  }

  private getNetworkInfo(): NetworkConnectionInfo | undefined {
    return (navigator as Navigator & { connection?: NetworkConnectionInfo }).connection;
  }

  private isUltraConstrainedNetwork(): boolean {
    const conn = this.getNetworkInfo();
    if (!conn) return false;
    if (conn.saveData) return true;
    return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
  }

  setAgencyFilter(filter: AgencyFilter): void {
    this.agencyFilter.set(filter);
    this.visibleHitMeshes = [];

    for (const node of this.satNodes) {
      const visible =
        filter === 'ALL' ||
        (filter === 'ISRO' && node.state.entry.agency === 'ISRO') ||
        (filter === 'GLOBAL' && node.state.entry.agency !== 'ISRO');
      node.group.visible = visible;
      node.orbitLine.visible = visible;
      if (visible) {
        this.visibleHitMeshes.push(node.hitMesh);
      }
    }

    if (this.hoveredNode && !this.hoveredNode.group.visible) {
      this.clearHover();
    }
  }

  toggleTimeScale(): void {
    const nowWall = Date.now();
    const nextScale = this.timeScale() === 1 ? 60 : 1;
    // Returning to 1x Real-Time snaps cleanly back to real live UTC instead of keeping simulated drift
    this.simBaseEpochMs = nextScale === 1 ? this.getRealUtcMs() : this.getSimulationDate().getTime();
    this.simBaseWallMs = nowWall;
    this.lastDisplayedHudSec = -1;
    this.lastSolarUpdateMs = 0;
    this.timeScale.set(nextScale);
    this.updateHudSolarSnapshot();
  }

  onCountryInputFocus(): void {
    this.ensureGeographyRequested();
    this.updateFilteredCountries(this.countryQuery);
    this.countryDropdownOpen.set(true);
  }

  onCountryInputBlur(): void {
    setTimeout(() => this.countryDropdownOpen.set(false), 140);
  }

  onCountryQueryChange(query: string): void {
    this.updateFilteredCountries(query);
    this.countryDropdownOpen.set(true);
  }

  selectCountryOption(name: string, event?: Event): void {
    event?.preventDefault();
    this.countryQuery = name;
    this.countryDropdownOpen.set(false);
    this.flyToCountry();
  }

  private updateFilteredCountries(query: string): void {
    const q = query.trim().toLowerCase();
    const all = this.countryNames();
    const matches = q
      ? all.filter((n) => n.toLowerCase().includes(q)).slice(0, 8)
      : all.slice(0, 8);
    this.filteredCountryNames.set(matches);
  }

  flyToCountry(): void {
    this.countryDropdownOpen.set(false);
    this.ensureDetailTextures();
    this.ensureGeographyRequested();
    const query = this.countryQuery.trim().toLowerCase();
    if (!query || !this.camera || !this.controls || !this.three) return;

    const match =
      this.countries.find((c) => c.name.toLowerCase() === query) ??
      this.countries.find((c) => c.displayName.toLowerCase() === query) ??
      this.countries.find((c) => c.name.toLowerCase().includes(query));
    if (!match) return;

    const zoomDistance = match.areaScore > 250 ? 2.15 : 1.66;
    this.cameraFlyTarget = new this.three.Vector3(
      match.unitX * zoomDistance,
      match.unitY * zoomDistance,
      match.unitZ * zoomDistance
    );

    this.inspectEarthCoordinate(match.centroidLat, match.centroidLon, true, match.displayName);
  }

  clearPinnedLocation(): void {
    this.pinnedLocation = null;
    this.locationInfo.set(null);
    if (this.controls) {
      this.controls.autoRotate = this.shouldAutoRotate();
    }
  }

  clearPinnedSatellite(): void {
    if (this.pinnedSatNode) {
      this.pinnedSatNode.group.scale.setScalar(1);
      this.pinnedSatNode.orbitMaterial.opacity = 0.22;
      this.pinnedSatNode = null;
    }
    this.hoveredNode = null;
    this.hoveredSat.set(null);
    if (this.controls) {
      this.controls.autoRotate = this.shouldAutoRotate();
    }
  }

  private getSimulationDate(): Date {
    const elapsedWall = Date.now() - this.simBaseWallMs;
    return new Date(this.simBaseEpochMs + elapsedWall * this.timeScale());
  }

  private initScene(rt: GlobeRuntime): boolean {
    const THREE = rt.THREE;
    const container = this.containerRef.nativeElement;
    const width = container.clientWidth || 900;
    const height = container.clientHeight || 640;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      this._ngZone.run(() => this.webglUnavailable.set(true));
      return false;
    }

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2(-99, -99);
    this._sunVec = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._labelVec = new THREE.Vector3();
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._terminatorQuat = new THREE.Quaternion();
    this._lastLabelCamPos = new THREE.Vector3(999, 999, 999);

    const aspect = width / height;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.05, 140);

    const initialDir = latLonToCartesian(20, 72, 1);
    const initialDist = this.getInitialCameraDistance(aspect);
    this.camera.position.set(
      initialDir.x * initialDist,
      initialDir.y * initialDist,
      initialDir.z * initialDist
    );

    this.isMobileViewport = width < 768;
    this.orbitSegments = this.isMobileViewport ? 44 : 64;
    this.renderer = renderer;
    // Cap initial mobile pixelRatio at 1.35 for fast Frame-1 GPU rasterization; raises to 2x on zoom
    const dpr = window.devicePixelRatio || 1;
    this.currentPixelRatio = this.isMobileViewport ? Math.min(dpr, 1.35) : Math.min(dpr, 2);
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.controls = new rt.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.3506;
    this.controls.maxDistance = this.getMaxCameraDistance(aspect);
    this.controls.zoomSpeed = this.isMobileViewport ? 1.15 : 0.85;
    this.controls.rotateSpeed = 0.6;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = 0.25;

    const sunNow = this._earthGeo.getSubsolarPoint(new Date());
    this._sunVec.set(sunNow.direction.x, sunNow.direction.y, sunNow.direction.z).normalize();

    const ambientLight = new THREE.AmbientLight(0xf1f5f9, 1.15);
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x38bdf8, 0.95);
    const satSunLight = new THREE.DirectionalLight(0xffffff, 2.5);
    satSunLight.position.copy(this._sunVec).multiplyScalar(12);
    this.scene.add(ambientLight, hemiLight, satSunLight);

    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

    const makeSolidTex = (r: number, g: number, b: number): THREE.DataTexture => {
      const data = new Uint8Array([r, g, b, 255]);
      const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
      tex.needsUpdate = true;
      this.texturesToDispose.add(tex);
      return tex;
    };

    const dayPlaceholder = makeSolidTex(16, 48, 98);
    const nightPlaceholder = makeSolidTex(6, 12, 24);
    const specularPlaceholder = makeSolidTex(0, 0, 0);
    const normalPlaceholder = makeSolidTex(128, 128, 255);

    this.earthShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: dayPlaceholder },
        uNightMap: { value: nightPlaceholder },
        uSpecularMap: { value: specularPlaceholder },
        uNormalMap: { value: normalPlaceholder },
        uSunDirection: { value: this._sunVec.clone() },
      },
      vertexShader: EARTH_DAY_NIGHT_VERTEX_SHADER,
      fragmentShader: EARTH_DAY_NIGHT_FRAGMENT_SHADER,
    });

    const earthSegs = this.isMobileViewport ? 56 : 112;
    const secondarySegs = this.isMobileViewport ? 32 : 64;
    this.earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.earthRadius, earthSegs, earthSegs),
      this.earthShaderMat
    );
    this.scene.add(this.earthMesh);

    this.tileOverlay = new rt.EarthTileOverlay(this.earthRadius, maxAniso);
    this.scene.add(this.tileOverlay.group);

    this.atmosphereMat = new THREE.ShaderMaterial({
      uniforms: { uSunDirection: { value: this._sunVec.clone() } },
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    this.scene.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(this.earthRadius * 1.038, secondarySegs, secondarySegs),
        this.atmosphereMat
      )
    );

    this.terminatorRing = this.createTerminatorLine(THREE, this._sunVec);
    this.scene.add(this.terminatorRing);

    this.subsolarBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.subsolarBeacon.position.copy(this._sunVec).multiplyScalar(this.earthRadius * 1.015);
    this.scene.add(this.subsolarBeacon);

    this.starsPoints = this.createStarfield(THREE);
    this.scene.add(this.starsPoints);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    return true;
  }

  private markCanvasReady(): void {
    if (this.destroyed || this.canvasReady()) return;
    this._ngZone.run(() => this.canvasReady.set(true));

    // Schedule 738 KB countries-50m.json ONLY after initial Earth canvas has painted
    if (!this.geoRequested && !this.geoStartTimer) {
      const delayMs = this.isMobileViewport ? 1800 : 350;
      this.geoStartTimer = setTimeout(() => {
        this.geoStartTimer = undefined;
        this.ensureGeographyRequested();
      }, delayMs);
    }
  }

  private createTextureFromImage(
    rt: GlobeRuntime,
    img: HTMLImageElement,
    srgb: boolean,
    maxAniso: number
  ): THREE.Texture {
    const THREE = rt.THREE;
    const tex = new THREE.Texture(img);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.texturesToDispose.add(tex);
    return tex;
  }

  private swapEarthUniformTexture(
    uniformKey: 'uDayMap' | 'uNightMap' | 'uSpecularMap' | 'uNormalMap',
    nextTex: THREE.Texture
  ): void {
    if (!this.earthShaderMat || this.destroyed) {
      nextTex.dispose();
      this.texturesToDispose.delete(nextTex);
      return;
    }
    const prevTex = this.earthShaderMat.uniforms[uniformKey].value as THREE.Texture | undefined;
    this.earthShaderMat.uniforms[uniformKey].value = nextTex;
    if (prevTex && prevTex !== nextTex) {
      prevTex.dispose();
      this.texturesToDispose.delete(prevTex);
    }
  }

  private applyDayTexture(
    rt: GlobeRuntime,
    img: HTMLImageElement | null,
    tier: number,
    maxAniso: number
  ): void {
    if (!img || this.destroyed || tier <= this.dayTextureTier) return;
    this.dayTextureTier = tier;
    this.swapEarthUniformTexture('uDayMap', this.createTextureFromImage(rt, img, true, maxAniso));
    requestAnimationFrame(() => this.markCanvasReady());
  }

  private applyNightTexture(
    rt: GlobeRuntime,
    img: HTMLImageElement | null,
    tier: number,
    maxAniso: number
  ): void {
    if (!img || this.destroyed || tier <= this.nightTextureTier) return;
    this.nightTextureTier = tier;
    this.swapEarthUniformTexture('uNightMap', this.createTextureFromImage(rt, img, true, maxAniso));
  }

  private startStartupTexturePipeline(
    rt: GlobeRuntime,
    fastDayPromise: Promise<HTMLImageElement | null>,
    fastNightPromise: Promise<HTMLImageElement | null>
  ): void {
    if (!this.renderer || this.destroyed) return;
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    const revealFallback = setTimeout(() => this.markCanvasReady(), 100);

    // Reveal immediately from embedded micro texture, then upgrade cleanly to 1024 base Earth
    this.preloadImage(rt.EARTH_MICRO_DAY_URI).then((img) => {
      clearTimeout(revealFallback);
      this.applyDayTexture(rt, img, 1, Math.min(2, maxAniso));
    });
    this.preloadImage(rt.EARTH_MICRO_NIGHT_URI).then((img) => {
      this.applyNightTexture(rt, img, 1, Math.min(2, maxAniso));
    });

    fastDayPromise.then((img) => {
      clearTimeout(revealFallback);
      this.applyDayTexture(rt, img, 2, maxAniso);
    });
    fastNightPromise.then((img) => {
      this.applyNightTexture(rt, img, 2, maxAniso);
    });
  }

  /**
   * Loads 4K/2K textures and normal/specular/cloud maps ONLY on demand once the user zooms in,
   * eliminating heavy startup bandwidth and main-thread JPEG decodes at initial page load.
   */
  private ensureDetailTextures(): void {
    if (
      this.detailTexturesStarted ||
      this.destroyed ||
      !this.runtime ||
      !this.renderer ||
      !this.scene
    ) {
      return;
    }
    this.detailTexturesStarted = true;

    const rt = this.runtime;
    const THREE = rt.THREE;
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    const secondarySegs = this.isMobileViewport ? 48 : 64;
    const maxTexSize = this.renderer.capabilities.maxTextureSize || 4096;
    const ultraConstrained = this.isUltraConstrainedNetwork();
    const mainRes = ultraConstrained || maxTexSize < 4096 ? '2048' : '4096';
    const surfRes = ultraConstrained ? '1024' : '2048';
    const cloudRes = ultraConstrained ? '512' : '1024';

    this.preloadImage(resolveAssetUrl(`assets/textures/earth_day_${mainRes}.jpg`)).then((img) =>
      this.applyDayTexture(rt, img, 3, maxAniso)
    );
    this.preloadImage(resolveAssetUrl(`assets/textures/earth_night_${mainRes}.jpg`)).then((img) =>
      this.applyNightTexture(rt, img, 3, maxAniso)
    );
    this.preloadImage(resolveAssetUrl(`assets/textures/earth_specular_${surfRes}.jpg`)).then(
      (img) => {
        if (img && !this.destroyed) {
          this.swapEarthUniformTexture(
            'uSpecularMap',
            this.createTextureFromImage(rt, img, false, maxAniso)
          );
        }
      }
    );
    this.preloadImage(resolveAssetUrl(`assets/textures/earth_normal_${surfRes}.jpg`)).then((img) => {
      if (img && !this.destroyed) {
        const normalTex = this.createTextureFromImage(rt, img, false, maxAniso);
        this.swapEarthUniformTexture('uNormalMap', normalTex);
        this.tileOverlay?.setNormalMap(normalTex);
      }
    });
    this.preloadImage(resolveAssetUrl(`assets/textures/earth_clouds_${cloudRes}.png`)).then(
      (clouds) => {
        if (!clouds || this.destroyed || !this.scene || this.cloudsMesh) return;
        const cloudsMap = this.createTextureFromImage(rt, clouds, false, maxAniso);
        this.cloudShaderMat = new THREE.ShaderMaterial({
          uniforms: {
            uCloudMap: { value: cloudsMap },
            uSunDirection: { value: (this._sunVec ?? new THREE.Vector3(1, 0, 0)).clone() },
            uOpacity: { value: 0.36 },
          },
          vertexShader: EARTH_CLOUD_VERTEX_SHADER,
          fragmentShader: EARTH_CLOUD_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
        });
        this.cloudsMesh = new THREE.Mesh(
          new THREE.SphereGeometry(this.earthRadius * 1.008, secondarySegs, secondarySegs),
          this.cloudShaderMat
        );
        this.scene.add(this.cloudsMesh);
      }
    );
  }

  private startGlobeWorker(rt: GlobeRuntime): void {
    if (typeof Worker === 'undefined' || this.destroyed) return;

    try {
      const worker = new Worker(new URL('../workers/globe-scene.worker', import.meta.url), {
        type: 'module',
      });
      this.globeWorker = worker;

      worker.onmessage = (event: MessageEvent<GlobeWorkerResponse>) => {
        if (this.destroyed) return;
        const msg = event.data;
        if (!msg) return;

        if (msg.type === 'satInit') {
          this.applyWorkerSatellitePositions(msg.satData);
          this.applyWorkerOrbits(rt.THREE, msg.orbits);
        } else if (msg.type === 'satTick') {
          this.satTickInFlight = false;
          this.applyWorkerSatellitePositions(msg.satData);
          if (msg.orbits) {
            this.applyWorkerOrbits(rt.THREE, msg.orbits);
          }
        } else if (msg.type === 'issOrbitUpdated') {
          const issNode = this.satNodes[msg.index];
          if (issNode) {
            issNode.orbitLine.geometry.dispose();
            const geo = new rt.THREE.BufferGeometry();
            geo.setAttribute('position', new rt.THREE.BufferAttribute(msg.orbit, 3));
            issNode.orbitLine.geometry = geo;
          }
        } else if (msg.type === 'geoReady') {
          this.countries = msg.countries;
          this._ngZone.run(() =>
            this.countryNames.set(msg.countries.map((r) => r.name).sort((a, b) => a.localeCompare(b)))
          );
          if (this.scene && msg.borderVertices.length > 0) {
            const borderGeo = new rt.THREE.BufferGeometry();
            borderGeo.setAttribute('position', new rt.THREE.BufferAttribute(msg.borderVertices, 3));
            this.borderMat = new rt.THREE.LineBasicMaterial({
              color: 0xe4e4e7,
              transparent: true,
              opacity: 0.28,
            });
            this.borderLines = new rt.THREE.LineSegments(borderGeo, this.borderMat);
            this.scene.add(this.borderLines);
            this._lastLabelCamPos?.set(999, 999, 999);
          }
        }
      };

      worker.postMessage({
        type: 'initSatellites',
        catalog: this._satTracker.getSatelliteCatalog(),
        earthRadius: this.earthRadius,
        simEpochMs: this.getSimulationDate().getTime(),
        orbitSegments: this.orbitSegments,
      });
    } catch {
      // Ignore if Workers are unavailable
    }
  }

  private ensureGeographyRequested(): void {
    if (this.geoRequested || this.destroyed || !this.globeWorker) return;
    this.geoRequested = true;
    const resolvedUrl = new URL(this._earthGeo.countriesAssetPath, document.baseURI).href;
    this.globeWorker.postMessage({
      type: 'loadGeo',
      countriesUrl: resolvedUrl,
      borderRadius: this.earthRadius * 1.0022,
    });
  }

  private applyWorkerSatellitePositions(satData: Float32Array): void {
    this.latestSatData = satData;
    const stride = 7;
    const count = Math.min(this.satNodes.length, Math.floor(satData.length / stride));
    for (let i = 0; i < count; i++) {
      this.applySingleSatelliteData(i, satData);
    }
  }

  private applySingleSatelliteData(index: number, satData: Float32Array): void {
    const stride = 7;
    const base = index * stride;
    if (base + 6 >= satData.length) return;

    const x = satData[base];
    const y = satData[base + 1];
    const z = satData[base + 2];
    if (!x && !y && !z) return;

    const node = this.satNodes[index];
    if (!node) return;
    node.state.latDeg = satData[base + 3];
    node.state.lonDeg = satData[base + 4];
    node.state.altKm = satData[base + 5];
    node.state.velocityKmS = satData[base + 6];
    node.group.position.set(x, y, z);
    node.group.lookAt(0, 0, 0);
  }

  private applyWorkerOrbits(THREE: typeof import('three'), orbits: Float32Array[]): void {
    this.latestOrbits = orbits;
    for (let i = 0; i < this.satNodes.length && i < orbits.length; i++) {
      const node = this.satNodes[i];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(orbits[i], 3));
      node.orbitLine.geometry.dispose();
      node.orbitLine.geometry = geo;
    }
  }

  private refreshIssTleLazily(): void {
    if (this.issTleRefreshed || !this.globeWorker) return;
    this.issTleRefreshed = true;
    this._satTracker.refreshLiveIssTle().subscribe((tle) => {
      if (!tle || this.destroyed || !this.globeWorker) return;
      this.globeWorker.postMessage({
        type: 'updateIssTle',
        line1: tle.line1,
        line2: tle.line2,
        earthRadius: this.earthRadius,
        simEpochMs: this.getSimulationDate().getTime(),
        orbitSegments: this.orbitSegments,
      });
    });
  }

  // Mounts satellite 3D meshes in tiny 3-per-frame batches after Earth reveals so PBR shader compilation never blocks Frame 1
  private mountSatellitesBatch(rt: GlobeRuntime, startIndex: number): void {
    if (this.destroyed || !this.scene) return;
    const THREE = rt.THREE;
    const catalog = this._satTracker.getSatelliteCatalog();
    if (startIndex === 0) {
      this._ngZone.run(() => this.totalCount.set(catalog.length));
    }

    const filter = this.agencyFilter();
    const end = Math.min(startIndex + 3, catalog.length);
    for (let i = startIndex; i < end; i++) {
      const entry = catalog[i];
      const satGroup = rt.createSatelliteMesh(entry.colorHex, entry.noradId, entry.orbitType);
      const hitMesh = satGroup.getObjectByName('hitCollider') as THREE.Mesh;

      const orbitGeo = new THREE.BufferGeometry();
      if (this.latestOrbits?.[i]) {
        orbitGeo.setAttribute('position', new THREE.BufferAttribute(this.latestOrbits[i], 3));
      }
      const orbitMat = new THREE.LineBasicMaterial({
        color: entry.colorHex,
        transparent: true,
        opacity: 0.22,
      });
      const orbitLine = new THREE.Line(orbitGeo, orbitMat);

      const visible =
        filter === 'ALL' ||
        (filter === 'ISRO' && entry.agency === 'ISRO') ||
        (filter === 'GLOBAL' && entry.agency !== 'ISRO');
      satGroup.visible = visible;
      orbitLine.visible = visible;

      this.scene.add(orbitLine, satGroup);
      this.satNodes.push({
        state: {
          entry,
          latDeg: 0,
          lonDeg: 0,
          altKm: 500,
          velocityKmS: 7.6,
        },
        group: satGroup,
        hitMesh,
        orbitLine,
        orbitMaterial: orbitMat,
      });
      if (visible) {
        this.visibleHitMeshes.push(hitMesh);
      }
      if (this.latestSatData) {
        this.applySingleSatelliteData(i, this.latestSatData);
      }
    }

    if (end < catalog.length) {
      this.satMountRafId = requestAnimationFrame(() => {
        this.satMountRafId = undefined;
        this.mountSatellitesBatch(rt, end);
      });
    }
  }

  private createTerminatorLine(THREE: typeof import('three'), sunDir: THREE.Vector3): THREE.LineLoop {
    const segments = 128;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          Math.cos(angle) * this.earthRadius * 1.004,
          Math.sin(angle) * this.earthRadius * 1.004,
          0
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
    });
    const ring = new THREE.LineLoop(geo, mat);
    if (this._terminatorQuat && this._zAxis) {
      this._terminatorQuat.setFromUnitVectors(this._zAxis, sunDir);
      ring.quaternion.copy(this._terminatorQuat);
    }
    return ring;
  }

  private createStarfield(THREE: typeof import('three')): THREE.Points {
    const count = this.isMobileViewport ? 400 : 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const radius = 18 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xe4e4e7, size: 0.055, transparent: true, opacity: 0.8 })
    );
  }

  private bindPointerEvents(): void {
    const el = this.containerRef.nativeElement;

    this.onPointerDownRef = (e: PointerEvent) => {
      this.pointerDownPx = { x: e.clientX, y: e.clientY };
      this.cameraFlyTarget = undefined;
    };

    this.onPointerMoveRef = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !this.pointerNdc) return;
      const rect = el.getBoundingClientRect();
      this.pointerPx = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.isPointerInside = true;
      this.pointerDirty = true;
    };

    this.onPointerUpRef = (e: PointerEvent) => {
      const maxTapMove = e.pointerType === 'touch' ? 14 : 8;
      const moved = Math.hypot(e.clientX - this.pointerDownPx.x, e.clientY - this.pointerDownPx.y);
      if (moved > maxTapMove || !this.camera || !this.earthMesh || !this.raycaster || !this.pointerNdc) {
        return;
      }
      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') return;

      const rect = el.getBoundingClientRect();
      this.pointerPx = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      const satHits = this.raycaster.intersectObjects(this.visibleHitMeshes, false);
      if (satHits.length > 0) {
        const hitObj = satHits[0].object as THREE.Mesh;
        const matched = this.satNodes.find((n) => n.hitMesh === hitObj) ?? null;
        if (matched) {
          this._ngZone.run(() => this.pinSatelliteNode(matched));
          return;
        }
      }

      if (this.pinnedSatNode) {
        this._ngZone.run(() => this.clearPinnedSatellite());
      }

      const hits = this.raycaster.intersectObject(this.earthMesh, false);
      if (hits.length === 0) return;

      const p = hits[0].point;
      const { latDeg, lonDeg } = cartesianToLatLon(p.x, p.y, p.z);
      this._ngZone.run(() => this.inspectEarthCoordinate(latDeg, lonDeg, true));
    };

    this.onPointerLeaveRef = () => {
      this.isPointerInside = false;
      this.pointerDirty = false;
      this.lastHoverLocKey = '';
      if (!this.pinnedSatNode) {
        this.clearHover();
      }
      if (!this.pinnedLocation && this.locationInfo() !== null) {
        this._ngZone.run(() => this.locationInfo.set(null));
      }
    };

    el.addEventListener('pointerdown', this.onPointerDownRef);
    el.addEventListener('pointermove', this.onPointerMoveRef);
    el.addEventListener('pointerup', this.onPointerUpRef);
    el.addEventListener('pointerleave', this.onPointerLeaveRef);
  }

  private inspectEarthCoordinate(
    latDeg: number,
    lonDeg: number,
    pinAndFetchWeather: boolean,
    explicitName?: string
  ): void {
    const country = explicitName
      ? null
      : this._earthGeo.findCountryAt(this.countries, latDeg, lonDeg);
    const locationName = explicitName ?? country?.displayName ?? 'Open Ocean / International Waters';

    const simDate = this.getSimulationDate();
    const ptVec = latLonToCartesian(latDeg, lonDeg, 1);
    const sunDir = this._sunVec ?? this._earthGeo.getSubsolarPoint(simDate).direction;
    const sunDot = ptVec.x * sunDir.x + ptVec.y * sunDir.y + ptVec.z * sunDir.z;

    let solarPhase: GlobeLocationInfo['solarPhase'] = 'Daylight';
    let isNight = false;
    if (sunDot < -0.06) {
      solarPhase = 'Night · City Lights On';
      isNight = true;
    } else if (sunDot < 0.08) {
      solarPhase = 'Twilight';
      isNight = sunDot < 0;
    }

    const localSolarTime = computeLocalSolarTime(simDate, lonDeg);
    const latLonLabel = formatLatLon(latDeg, lonDeg, 2);

    if (!pinAndFetchWeather) {
      const hoverKey = `${locationName}|${solarPhase}|${localSolarTime}|${latDeg.toFixed(1)},${lonDeg.toFixed(1)}`;
      if (hoverKey === this.lastHoverLocKey) return;
      this.lastHoverLocKey = hoverKey;
    }

    const info: GlobeLocationInfo = {
      locationName,
      latDeg,
      lonDeg,
      latLonLabel,
      solarPhase,
      isNight,
      localSolarTime,
      pinned: pinAndFetchWeather,
      weatherLoading: pinAndFetchWeather,
      weather: null,
    };

    if (pinAndFetchWeather) {
      this.pinnedLocation = info;
      if (this.controls) this.controls.autoRotate = false;
      this.locationInfo.set(info);

      this._earthGeo.fetchRealTimeWeather(latDeg, lonDeg).subscribe((weather) => {
        if (this.pinnedLocation?.latDeg === latDeg && this.pinnedLocation?.lonDeg === lonDeg) {
          const updated: GlobeLocationInfo = { ...info, weatherLoading: false, weather };
          this.pinnedLocation = updated;
          this.locationInfo.set(updated);
        }
      });
    } else {
      this._ngZone.run(() => this.locationInfo.set(info));
    }
  }

  private pinSatelliteNode(matched: SatelliteSceneNode): void {
    if (this.pinnedSatNode && this.pinnedSatNode !== matched) {
      this.pinnedSatNode.group.scale.setScalar(1);
      this.pinnedSatNode.orbitMaterial.opacity = 0.22;
    }
    this.pinnedLocation = null;
    this.locationInfo.set(null);

    this.pinnedSatNode = matched;
    this.hoveredNode = matched;
    matched.group.scale.setScalar(1.6);
    matched.orbitMaterial.opacity = 0.92;
    if (this.controls) this.controls.autoRotate = false;

    const { entry, altKm, velocityKmS, latDeg, lonDeg } = matched.state;
    if (entry.noradId === '25544') {
      this.refreshIssTleLazily();
    }
    const containerWidth = this.containerRef.nativeElement.clientWidth || 900;

    this.hoveredSat.set({
      name: entry.name,
      agency: entry.agency,
      mission: entry.mission,
      orbitType: entry.orbitType,
      noradId: entry.noradId,
      altKm: Math.round(altKm).toLocaleString(),
      velocityKmS: velocityKmS.toFixed(2),
      latLon: formatLatLon(latDeg, lonDeg, 1),
      x: Math.min(this.pointerPx.x, Math.max(40, containerWidth - 275)),
      y: Math.max(90, this.pointerPx.y),
      pinned: true,
    });
  }

  private updateHoverRaycast(): void {
    if (!this.isPointerInside || !this.camera || this.pinnedSatNode || !this.raycaster || !this.pointerNdc) {
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const satHits = this.raycaster.intersectObjects(this.visibleHitMeshes, false);

    if (satHits.length > 0) {
      const hitObj = satHits[0].object as THREE.Mesh;
      const matched = this.satNodes.find((n) => n.hitMesh === hitObj) ?? null;
      if (matched) {
        if (this.hoveredNode && this.hoveredNode !== matched) {
          this.hoveredNode.group.scale.setScalar(1);
          this.hoveredNode.orbitMaterial.opacity = 0.22;
        }

        this.hoveredNode = matched;
        matched.group.scale.setScalar(1.6);
        matched.orbitMaterial.opacity = 0.92;
        if (this.controls) this.controls.autoRotate = false;

        const { entry, altKm, velocityKmS, latDeg, lonDeg } = matched.state;
    if (entry.noradId === '25544') {
      this.refreshIssTleLazily();
    }
        const containerWidth = this.containerRef.nativeElement.clientWidth || 900;

        this._ngZone.run(() =>
          this.hoveredSat.set({
            name: entry.name,
            agency: entry.agency,
            mission: entry.mission,
            orbitType: entry.orbitType,
            noradId: entry.noradId,
            altKm: Math.round(altKm).toLocaleString(),
            velocityKmS: velocityKmS.toFixed(2),
            latLon: formatLatLon(latDeg, lonDeg, 1),
            x: Math.min(this.pointerPx.x, Math.max(40, containerWidth - 275)),
            y: Math.max(90, this.pointerPx.y),
          })
        );
        return;
      }
    }

    this.clearHover();

    if (!this.pinnedLocation && this.earthMesh) {
      const earthHits = this.raycaster.intersectObject(this.earthMesh, false);
      if (earthHits.length > 0) {
        const p = earthHits[0].point;
        const { latDeg, lonDeg } = cartesianToLatLon(p.x, p.y, p.z);
        this.inspectEarthCoordinate(latDeg, lonDeg, false);
      } else if (this.locationInfo() !== null) {
        this.lastHoverLocKey = '';
        this._ngZone.run(() => this.locationInfo.set(null));
      }
    }
  }

  private clearHover(): void {
    if (this.pinnedSatNode) return;
    if (this.hoveredNode) {
      this.hoveredNode.group.scale.setScalar(1);
      this.hoveredNode.orbitMaterial.opacity = 0.22;
      this.hoveredNode = null;
    }
    if (this.controls) {
      this.controls.autoRotate = this.shouldAutoRotate();
    }
    if (this.hoveredSat() !== null) {
      this._ngZone.run(() => this.hoveredSat.set(null));
    }
  }

  private updateCountryLabels(): void {
    const cam = this.camera;
    const camDir = this._camDir;
    const labelVec = this._labelVec;
    if (!cam || this.countries.length === 0 || !camDir || !labelVec) return;

    const container = this.containerRef.nativeElement;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;

    const camPos = cam.position;
    const camDist = camPos.length();
    // Mapbox tiles already render sharp antialiased borders, cities, highways & local names across zoom
    if (this.tileOverlay?.usesMapbox && camDist < 2.42) {
      if (this.visibleLabels().length > 0) {
        this._ngZone.run(() => this.visibleLabels.set([]));
      }
      return;
    }

    camDir.copy(camPos).normalize();

    const zoomedIn = camDist < 2.7;
    const deepZoom = camDist < 2.05;
    const maxLabels = deepZoom ? 38 : zoomedIn ? 28 : 18;
    const labelRadius = this.earthRadius * 1.006;
    const labels: CountryLabelMarker[] = [];

    const tryPushLabel = (name: string, ux: number, uy: number, uz: number, isCity: boolean): void => {
      if (labels.length >= maxLabels) return;
      const dot = ux * camDir.x + uy * camDir.y + uz * camDir.z;
      if (dot < 0.28) return;

      labelVec.set(ux * labelRadius, uy * labelRadius, uz * labelRadius).project(cam);
      if (labelVec.z > 1) return;

      const sx = (labelVec.x * 0.5 + 0.5) * width;
      const sy = (-labelVec.y * 0.5 + 0.5) * height;
      if (sx < 40 || sx > width - 40 || sy < 56 || sy > height - 40) return;

      for (const existing of labels) {
        if (Math.abs(existing.x - sx) < 76 && Math.abs(existing.y - sy) < 22) {
          return;
        }
      }
      labels.push({ name, x: sx, y: sy, isCity });
    };

    if (camDist < 2.45) {
      for (const city of CITY_LANDMARKS) {
        tryPushLabel(city.name, city.unitX, city.unitY, city.unitZ, true);
      }
    }

    for (const country of this.countries) {
      if (!zoomedIn && !country.isMajor) continue;
      if (zoomedIn && !deepZoom && country.areaScore < 18 && !country.isMajor) continue;
      tryPushLabel(country.displayName, country.unitX, country.unitY, country.unitZ, false);
      if (labels.length >= maxLabels) break;
    }

    this._ngZone.run(() => this.visibleLabels.set(labels));
  }

  private animate = (): void => {
    this.animationFrameId = requestAnimationFrame(this.animate);
    if (
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.three ||
      !this._sunVec ||
      !this._zAxis ||
      !this._terminatorQuat ||
      !this._lastLabelCamPos
    ) {
      return;
    }
    const THREE = this.three;

    const nowWall = Date.now();
    const simDate = this.getSimulationDate();
    const accelerated = this.timeScale() > 1;

    // Update Sun direction every frame when fast-forwarding, or once per second in real-time
    if (accelerated || nowWall - this.lastSolarUpdateMs > 1000) {
      this.lastSolarUpdateMs = nowWall;
      const sun = this._earthGeo.getSubsolarPoint(simDate);
      this._sunVec.set(sun.direction.x, sun.direction.y, sun.direction.z).normalize();

      if (this.earthShaderMat) {
        this.earthShaderMat.uniforms['uSunDirection'].value.copy(this._sunVec);
      }
      if (this.atmosphereMat) {
        this.atmosphereMat.uniforms['uSunDirection'].value.copy(this._sunVec);
      }
      if (this.cloudShaderMat) {
        this.cloudShaderMat.uniforms['uSunDirection'].value.copy(this._sunVec);
      }
      if (this.terminatorRing) {
        this._terminatorQuat.setFromUnitVectors(this._zAxis, this._sunVec);
        this.terminatorRing.quaternion.copy(this._terminatorQuat);
      }
      if (this.subsolarBeacon) {
        this.subsolarBeacon.position.copy(this._sunVec).multiplyScalar(this.earthRadius * 1.015);
      }

      if (accelerated) {
        const simSec = Math.floor(simDate.getTime() / 1000);
        if (simSec !== this.lastDisplayedHudSec) {
          this.lastDisplayedHudSec = simSec;
          const clock = this.formatUtcDateTimeLabel(simDate);
          const subsolar = formatLatLon(sun.latDeg, sun.lonDeg, 1);
          this._ngZone.run(() => {
            this.utcClockLabel.set(clock);
            this.subsolarLabel.set(subsolar);
          });
        }
      }
    }

    if (this.cameraFlyTarget) {
      this.camera.position.lerp(this.cameraFlyTarget, 0.08);
      if (this.camera.position.distanceTo(this.cameraFlyTarget) < 0.03) {
        this.cameraFlyTarget = undefined;
      }
    }

    // Propagate satellites & orbital rings in Web Worker (off main thread)
    const tickInterval = accelerated ? 45 : 140;
    if (this.globeWorker && !this.satTickInFlight && nowWall - this.lastSatUpdateMs >= tickInterval) {
      this.lastSatUpdateMs = nowWall;
      const includeOrbits = accelerated && nowWall - this.lastOrbitRefreshMs > 2500;
      if (includeOrbits) {
        this.lastOrbitRefreshMs = nowWall;
      }
      this.satTickInFlight = true;
      this.globeWorker.postMessage({
        type: 'tickSatellites',
        earthRadius: this.earthRadius,
        simEpochMs: simDate.getTime(),
        includeOrbits,
        orbitSegments: this.orbitSegments,
      });
    }

    const camDist = this.camera.position.length();
    const alt = Math.max(0.0002, camDist - this.earthRadius);
    const zoomedNow = camDist < 2.72;
    if (zoomedNow !== this.isZoomedState) {
      this.isZoomedState = zoomedNow;
      this._ngZone.run(() => this.zoomedInChange.emit(zoomedNow));
    }

    // Load 4K/normal/specular/cloud textures and upgrade mobile pixelRatio only once user starts zooming in
    if (camDist < 2.75 && !this.detailTexturesStarted) {
      this.ensureDetailTextures();
      this.ensureGeographyRequested();
    }
    if (this.isMobileViewport) {
      const dpr = window.devicePixelRatio || 1;
      const desiredRatio = zoomedNow ? Math.min(dpr, 2) : Math.min(dpr, 1.35);
      if (Math.abs(desiredRatio - this.currentPixelRatio) > 0.05) {
        this.currentPixelRatio = desiredRatio;
        this.renderer.setPixelRatio(desiredRatio);
      }
    }

    const targetNear = Math.max(0.00008, Math.min(0.05, alt * 0.25));
    if (Math.abs(this.camera.near - targetNear) > this.camera.near * 0.1) {
      this.camera.near = targetNear;
      this.camera.updateProjectionMatrix();
    }

    if (this.cloudsMesh && this.cloudShaderMat) {
      this.cloudsMesh.rotation.y += 0.00018;
      const cloudT = THREE.MathUtils.clamp((camDist - 1.85) / 0.75, 0, 1);
      const cloudOpacity = cloudT * 0.38;
      this.cloudShaderMat.uniforms['uOpacity'].value = cloudOpacity;
      this.cloudsMesh.visible = cloudOpacity > 0.005;
    }

    if (this.controls) {
      const baseZoomSpeed = this.isMobileViewport ? 1.15 : 0.85;
      this.controls.zoomSpeed = THREE.MathUtils.clamp(3.6 * (alt / camDist), 0.0018, baseZoomSpeed);
      const rawRotateSpeed = alt < 0.15 ? alt * 0.14 : 0.021 + (alt - 0.15) * 0.38;
      this.controls.rotateSpeed = THREE.MathUtils.clamp(rawRotateSpeed, 0.00006, 0.62);
      this.controls.autoRotate = this.shouldAutoRotate(camDist);
      this.controls.autoRotateSpeed = alt < 0.05 ? 0 : Math.min(0.25, alt * 0.35);
      this.controls.update();
    }

    this.tileOverlay?.update(this.camera, this._sunVec, nowWall);

    if (this._lastLabelCamPos.distanceToSquared(this.camera.position) > 1e-8) {
      this._lastLabelCamPos.copy(this.camera.position);
      if (this.borderMat) {
        const borderOpacity = this.tileOverlay?.usesMapbox
          ? camDist < 2.42
            ? 0
            : 0.28
          : camDist < 2.2
            ? 0.48
            : 0.28;
        this.borderMat.opacity = borderOpacity;
        if (this.borderLines) {
          this.borderLines.visible = borderOpacity > 0.01;
        }
      }
      this.updateCountryLabels();
    }

    if (this.pointerDirty || (this.hoveredNode && nowWall - this.lastHoverCheckMs > 120)) {
      this.pointerDirty = false;
      this.lastHoverCheckMs = nowWall;
      this.updateHoverRaycast();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const container = this.containerRef.nativeElement;
    const width = container.clientWidth || 900;
    const height = container.clientHeight || 640;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.controls) {
      this.controls.maxDistance = this.getMaxCameraDistance(aspect);
      this.controls.zoomSpeed = width < 768 ? 1.15 : 0.85;
    }
    this.renderer.setSize(width, height);
    this._lastLabelCamPos?.set(999, 999, 999);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.latestSatData = undefined;
    this.latestOrbits = undefined;
    if (this.hudClockInterval) clearInterval(this.hudClockInterval);
    if (this.geoStartTimer) clearTimeout(this.geoStartTimer);
    if (this.initFrameId !== undefined) {
      cancelAnimationFrame(this.initFrameId);
    }
    if (this.satMountRafId !== undefined) {
      cancelAnimationFrame(this.satMountRafId);
    }
    if (this.animationFrameId !== undefined) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.globeWorker?.terminate();
    this.globeWorker = undefined;
    if (this.onVisibilityRef) {
      document.removeEventListener('visibilitychange', this.onVisibilityRef);
    }
    this.resizeObserver?.disconnect();

    const el = this.containerRef.nativeElement;
    if (this.onPointerDownRef) el.removeEventListener('pointerdown', this.onPointerDownRef);
    if (this.onPointerMoveRef) el.removeEventListener('pointermove', this.onPointerMoveRef);
    if (this.onPointerUpRef) el.removeEventListener('pointerup', this.onPointerUpRef);
    if (this.onPointerLeaveRef) el.removeEventListener('pointerleave', this.onPointerLeaveRef);

    this.controls?.dispose();
    this.tileOverlay?.dispose();
    for (const tex of this.texturesToDispose) {
      tex.dispose();
    }
    this.texturesToDispose.clear();
    const THREE = this.three;
    if (THREE) {
      this.scene?.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.LineSegments
        ) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
    this.renderer?.dispose();
  }
}
