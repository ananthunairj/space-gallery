import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, map, Observable, of, shareReplay, timeout } from 'rxjs';
import { IsroLaunchRecord, IsroVehicleKind, IsroVehicleSpec } from '../models/isro-vehicle.model';
import { resolveAssetUrl } from '../helpers/cdn-asset.helper';

interface SpaceDevsLaunchResponse {
  results?: Array<{
    id?: string;
    name?: string;
    net?: string;
    status?: { abbrev?: string; name?: string };
    rocket?: { configuration?: { full_name?: string; name?: string } };
    pad?: { name?: string };
  }>;
}

export interface IsroVehicleTabStub {
  id: IsroVehicleKind;
  name: string;
  category: 'Launch Vehicle' | 'ISRO Satellite';
}

export const ISRO_VEHICLE_TABS: IsroVehicleTabStub[] = [
  { id: 'gslv-mk2', name: 'GSLV Mk-II', category: 'Launch Vehicle' },
  { id: 'cartosat-3', name: 'CARTOSAT-3', category: 'ISRO Satellite' },
  { id: 'eos-06', name: 'EOS-06 (Oceansat-3)', category: 'ISRO Satellite' },
  { id: 'astrosat', name: 'ASTROSAT', category: 'ISRO Satellite' },
  { id: 'gsat-30', name: 'GSAT-30', category: 'ISRO Satellite' },
];

// Default GSLV Mk-II dossier stays inline so SSR and initial LCP render with zero fetch wait;
// the full 5-vehicle catalog loads from static JSON (CDN-ready via cdnBaseUrl).
export const DEFAULT_ISRO_VEHICLE: IsroVehicleSpec = {
  id: 'gslv-mk2',
  name: 'GSLV Mk-II',
  designationCode: 'LVM-GSLV / F-SERIES',
  category: 'Launch Vehicle',
  subtitle: '3-Stage Geosynchronous Satellite Launch Vehicle with Cryogenic Upper Stage',
  thumbnailImageUrl: 'assets/vehicles/thumbs/gslv-mk2.jpg',
  referenceImageUrl: 'assets/vehicles/gslv-mk2.webp',
  referenceCaption: 'GSLV Mk-II vertical integration at Second Launch Pad, SDSC Sriharikota',
  summarySpecs: [
    { label: 'Height', value: '51.73 m' },
    { label: 'Lift-off Mass', value: '420 t' },
    { label: 'GTO / LEO', value: '2.25 t / 6.0 t' },
  ],
  parts: [
    {
      partNumber: 1,
      name: 'Stage 1 · S139 Core + 4× L40H Strap-ons',
      shortLabel: '1 · S139 + 4× L40H',
      role: 'First Stage Booster & Liquid Strap-On Array',
      accentHex: '#f59e0b',
      allocationPct: 78,
      allocationLabel: '78% Lift-off Mass',
      description:
        'Combines the 138-tonne HTPB solid-propellant S139 core with four hypergolic L40H Vikas liquid strap-on boosters for lift-off thrust and pitch/yaw control.',
      specs: [
        { label: 'Core Thrust', value: '4,847 kN (S139)' },
        { label: 'Strap-ons', value: '4× 760 kN (L40H Vikas)' },
        { label: 'Propellant', value: 'HTPB Solid + UH25/N₂O₄' },
        { label: 'Burn Time', value: '100 s (Core) / 155 s (L40H)' },
      ],
    },
    {
      partNumber: 2,
      name: 'Stage 2 · GS2 Vikas Liquid Stage',
      shortLabel: '2 · GS2 Vikas Engine',
      role: 'Second Stage Sustainer Propulsion',
      accentHex: '#ef4444',
      allocationPct: 14,
      allocationLabel: '14% Mass',
      description:
        'Hypergolic liquid stage powered by a vacuum-optimized regenerative-cooled Vikas engine with gimballed thrust vectoring.',
      specs: [
        { label: 'Engine', value: 'Vikas (Vacuum Optimized)' },
        { label: 'Max Thrust', value: '846.8 kN' },
        { label: 'Propellant Mass', value: '~40,000 kg (UH25/N₂O₄)' },
        { label: 'Burn Time', value: '~150 s' },
      ],
    },
    {
      partNumber: 3,
      name: 'Stage 3 · CUS Cryogenic (CE-7.5) & Fairing',
      shortLabel: '3 · CE-7.5 Cryogenic & Fairing',
      role: 'Indigenous Cryogenic Upper Stage & Payload Fairing',
      accentHex: '#10b981',
      allocationPct: 8,
      allocationLabel: '8% Cryo + Payload',
      description:
        'Indigenous staged-combustion cryogenic stage burning liquid hydrogen and liquid oxygen, capped by the 3.4 m ogive payload fairing protecting the spacecraft.',
      specs: [
        { label: 'Engine', value: 'CE-7.5 (Staged Combustion)' },
        { label: 'Vacuum Thrust', value: '75 kN (Isp 454 s)' },
        { label: 'Propellant', value: 'LH₂ / LOX (~14.9 t)' },
        { label: 'Burn Time', value: '~720–814 s' },
      ],
    },
  ],
};

@Injectable({
  providedIn: 'root',
})
export class IsroHangarService {
  private readonly primaryLaunchUrl =
    'https://ll.thespacedevs.com/2.2.0/launch/?lsp__id=31&ordering=-net&limit=5';
  private readonly catalogUrl = resolveAssetUrl('assets/data/isro-vehicles.json');
  private catalogCache$?: Observable<IsroVehicleSpec[]>;
  private launchesCache$?: Observable<IsroLaunchRecord[]>;

  constructor(private _http: HttpClient) {}

  getInitialVehicle(): IsroVehicleSpec {
    return this.withResolvedAssetUrls(DEFAULT_ISRO_VEHICLE);
  }

  getVehicleTabs(): IsroVehicleTabStub[] {
    return ISRO_VEHICLE_TABS;
  }

  getVehicleCatalog(): Observable<IsroVehicleSpec[]> {
    if (!this.catalogCache$) {
      this.catalogCache$ = this._http.get<IsroVehicleSpec[]>(this.catalogUrl).pipe(
        timeout(6000),
        map((list) =>
          Array.isArray(list) && list.length > 0
            ? list.map((v) => this.withResolvedAssetUrls(v))
            : [this.getInitialVehicle()]
        ),
        catchError(() => of([this.getInitialVehicle()])),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.catalogCache$;
  }

  private withResolvedAssetUrls(vehicle: IsroVehicleSpec): IsroVehicleSpec {
    return {
      ...vehicle,
      thumbnailImageUrl: vehicle.thumbnailImageUrl
        ? resolveAssetUrl(vehicle.thumbnailImageUrl)
        : undefined,
      referenceImageUrl: resolveAssetUrl(vehicle.referenceImageUrl),
    };
  }

  getRecentIsroLaunches(): Observable<IsroLaunchRecord[]> {
    if (!this.launchesCache$) {
      this.launchesCache$ = this._http
        .get<SpaceDevsLaunchResponse>(this.primaryLaunchUrl)
        .pipe(
          timeout(4500),
          map((res) =>
            (res.results ?? []).map((item, idx) => ({
              id: item.id ?? `launch-${idx}`,
              name: item.name ?? 'ISRO Mission',
              netDate: (item.net ?? '').split('T')[0] || 'TBD',
              status: item.status?.abbrev ?? item.status?.name ?? 'Scheduled',
              rocketName:
                item.rocket?.configuration?.full_name ??
                item.rocket?.configuration?.name ??
                'ISRO Launch Vehicle',
              padName: item.pad?.name ?? 'Satish Dhawan Space Centre',
            }))
          ),
          catchError(() => of([])),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }
    return this.launchesCache$;
  }
}
