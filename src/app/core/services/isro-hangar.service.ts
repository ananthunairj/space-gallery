import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, map, Observable, of, shareReplay, timeout } from 'rxjs';
import { IsroLaunchRecord, IsroVehicleSpec } from '../models/isro-vehicle.model';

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

const ISRO_VEHICLES: IsroVehicleSpec[] = [
  {
    id: 'gslv-mk2',
    name: 'GSLV Mk-II',
    designationCode: 'LVM-GSLV / F-SERIES',
    category: 'Launch Vehicle',
    subtitle: '3-Stage Geosynchronous Satellite Launch Vehicle with Cryogenic Upper Stage',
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
  },
  {
    id: 'cartosat-3',
    name: 'CARTOSAT-3',
    designationCode: 'IRS-CARTOSAT / #44804',
    category: 'ISRO Satellite',
    noradId: '44804',
    subtitle: 'Third-Generation Agile Sub-Meter Earth Imaging Spacecraft',
    referenceImageUrl: 'assets/vehicles/cartosat-3.png',
    referenceCaption: 'Cartosat-3 deployed orbital configuration showing optical shroud & solar array',
    summarySpecs: [
      { label: 'NORAD ID', value: '#44804' },
      { label: 'Orbit', value: '509 km SSO' },
      { label: 'GSD', value: '0.25 m Pan' },
    ],
    parts: [
      {
        partNumber: 1,
        name: 'Propulsion & Bus Core Module',
        shortLabel: '1 · Propulsion & Bus Core',
        role: 'Spacecraft Structure, Reaction Wheels & Thrusters',
        accentHex: '#f59e0b',
        allocationPct: 42,
        allocationLabel: '42% Bus Mass',
        description:
          'Kapton MLI-wrapped hexagonal bus containing hydrazine RCS thrusters, dual control moment gyroscopes for rapid agile slew maneuvers, and thermal radiators.',
        specs: [
          { label: 'Launch Mass', value: '1,625 kg' },
          { label: 'Attitude Control', value: 'CMG Agile Body-Pointing' },
          { label: 'Propulsion', value: 'Hydrazine Monopropellant RCS' },
          { label: 'Mission Life', value: '5+ Years' },
        ],
      },
      {
        partNumber: 2,
        name: 'High-Res Optical Telescope Deck',
        shortLabel: '2 · Optical Telescope Deck',
        role: 'Sub-Meter Korsch Imaging Optics & Ka-Band Downlink',
        accentHex: '#ef4444',
        allocationPct: 38,
        allocationLabel: '38% Payload',
        description:
          'Carbon-composite optical telescope shroud delivering 25 cm panchromatic and 1.13 m 4-band multispectral Earth imagery via high-rate Ka-band antenna.',
        specs: [
          { label: 'Panchromatic', value: '0.25 m GSD' },
          { label: 'Multispectral', value: '1.13 m (4-Band VNIR)' },
          { label: 'Swath Width', value: '16.5 km' },
          { label: 'Data Link', value: 'Dual-Gimbal Ka-Band Phased Array' },
        ],
      },
      {
        partNumber: 3,
        name: 'Dual Solar Array Wing Assembly',
        shortLabel: '3 · Solar Power Wings',
        role: 'Triple-Junction Photovoltaic Power Generation',
        accentHex: '#10b981',
        allocationPct: 20,
        allocationLabel: '20% Power Span',
        description:
          'Twin deployable triple-junction GaAs solar array wings driven by sun-tracking solar array drive assemblies (SADA) and Li-ion battery storage.',
        specs: [
          { label: 'Generated Power', value: '2,000 W' },
          { label: 'Solar Cells', value: 'Triple-Junction GaAs' },
          { label: 'Storage', value: 'Li-Ion Battery Pack' },
          { label: 'Drive', value: 'Dual SADA Sun Trackers' },
        ],
      },
    ],
  },
  {
    id: 'eos-06',
    name: 'EOS-06 (Oceansat-3)',
    designationCode: 'ISRO-EOS-06 / #54361',
    category: 'ISRO Satellite',
    noradId: '54361',
    subtitle: 'Ocean Color, Surface Wind & Sea-Surface Temperature Observatory',
    referenceImageUrl: 'assets/vehicles/oceansat-3.webp',
    referenceCaption: 'EOS-06 (Oceansat-3) flight hardware integration showing Ku-band dish & Kapton MLI',
    summarySpecs: [
      { label: 'NORAD ID', value: '#54361' },
      { label: 'Orbit', value: '742 km SSO' },
      { label: 'Mass', value: '1,117 kg' },
    ],
    parts: [
      {
        partNumber: 1,
        name: 'Bus Core & Orbit Maintenance Engine',
        shortLabel: '1 · Core & RCS Thrusters',
        role: 'IMS-2 Derived Platform & Attitude Stabilization',
        accentHex: '#f59e0b',
        allocationPct: 45,
        allocationLabel: '45% Bus Mass',
        description:
          'Gold Kapton MLI-wrapped bus housing star trackers, OSR thermal radiators, reaction wheels, and hydrazine thrusters maintaining strict sun-synchronous orbit.',
        specs: [
          { label: 'Spacecraft Mass', value: '1,117 kg' },
          { label: 'Platform', value: 'ISRO IMS-2 Class Bus' },
          { label: 'Thrusters', value: 'Hydrazine Monopropellant' },
          { label: 'Telemetry', value: 'S-Band TTC + X-Band Data' },
        ],
      },
      {
        partNumber: 2,
        name: 'OCM-3 & Ku-Band Scatterometer Deck',
        shortLabel: '2 · OCM-3 & Scatterometer',
        role: 'Ocean Chlorophyll, SST & Wind Vector Sensors',
        accentHex: '#ef4444',
        allocationPct: 37,
        allocationLabel: '37% Sensors',
        description:
          'Carries the 13-spectral-band Ocean Color Monitor (OCM-3), rotating Ku-band pencil-beam wind scatterometer dish with 4-strut feed horn, and thermal IR SSTM.',
        specs: [
          { label: 'OCM-3 Bands', value: '13 VNIR Channels (360 m)' },
          { label: 'Scatterometer', value: 'Ku-Band 13.5 GHz Rotating Dish' },
          { label: 'SSTM', value: 'Thermal IR (10.8 & 12 μm)' },
          { label: 'Data Relay', value: 'ARGOS-4 Payload' },
        ],
      },
      {
        partNumber: 3,
        name: 'Deployable Solar Power Assembly',
        shortLabel: '3 · Solar Power Array',
        role: 'Orbital Power Generation & Conditioning',
        accentHex: '#10b981',
        allocationPct: 18,
        allocationLabel: '18% Power Array',
        description:
          'Cantilevered multi-panel solar wing aligned to the sun-synchronous orbit geometry to power continuous radar and optical payloads.',
        specs: [
          { label: 'Power Output', value: '1,360 W' },
          { label: 'Cell Chemistry', value: 'High-Efficiency GaAs' },
          { label: 'Bus Voltage', value: '42 V Regulated' },
          { label: 'Battery', value: '40 Ah Li-Ion' },
        ],
      },
    ],
  },
  {
    id: 'astrosat',
    name: 'ASTROSAT',
    designationCode: 'ISRO-ASTROSAT / #40930',
    category: 'ISRO Satellite',
    noradId: '40930',
    subtitle: 'India’s First Dedicated Multi-Wavelength Space Astronomy Observatory',
    referenceImageUrl: 'assets/vehicles/astrosat.png',
    referenceCaption: 'AstroSat deployed configuration with co-aligned UVIT & LAXPC X-ray detectors',
    summarySpecs: [
      { label: 'NORAD ID', value: '#40930' },
      { label: 'Orbit', value: '650 km LEO' },
      { label: 'Mass', value: '1,513 kg' },
    ],
    parts: [
      {
        partNumber: 1,
        name: 'IRS Bus & Precision Pointing Module',
        shortLabel: '1 · Bus & Star-Pointing Core',
        role: 'Sub-Arcsecond Target Slewing & Propulsion',
        accentHex: '#f59e0b',
        allocationPct: 40,
        allocationLabel: '40% Bus Mass',
        description:
          'Modified IRS spacecraft platform with precision star sensors, gyroscopes, and reaction wheels stabilizing astronomical targets during long exposures.',
        specs: [
          { label: 'Lift-off Mass', value: '1,513 kg' },
          { label: 'Pointing Stability', value: '0.05° / Sub-Arcsec Drift' },
          { label: 'Propellant', value: 'Hydrazine Monopropellant' },
          { label: 'Inclination', value: '6° Near-Equatorial' },
        ],
      },
      {
        partNumber: 2,
        name: 'UVIT & X-Ray Telescope Instrument Cluster',
        shortLabel: '2 · UV & X-Ray Telescopes',
        role: 'Co-Aligned Astronomical Detectors',
        accentHex: '#ef4444',
        allocationPct: 42,
        allocationLabel: '42% Instruments',
        description:
          'Integrates twin 38 cm Ultra-Violet Imaging Telescopes (UVIT), three Large Area X-Ray Proportional Counters (LAXPC), Soft X-Ray Telescope (SXT), and CZTI imager.',
        specs: [
          { label: 'UVIT', value: '130–550 nm (1.8" Resolution)' },
          { label: 'SXT', value: '0.3–8 keV Grazing Optics' },
          { label: 'LAXPC', value: '3–80 keV High Timing' },
          { label: 'CZTI', value: '10–100 keV Coded Mask' },
        ],
      },
      {
        partNumber: 3,
        name: 'Twin Solar Wing Power Array',
        shortLabel: '3 · Twin Solar Wings',
        role: 'Continuous Observatory Power Bus',
        accentHex: '#10b981',
        allocationPct: 18,
        allocationLabel: '18% Power Span',
        description:
          'Symmetrical dual solar wings feeding regulated power across four high-voltage scientific instrument suites and onboard solid-state recorders.',
        specs: [
          { label: 'Solar Power', value: '2,200 W' },
          { label: 'Batteries', value: '2× 36 Ah NiCd / Li-Ion' },
          { label: 'Downlink', value: 'X-Band 105 Mbps' },
          { label: 'Operated By', value: 'ISRO / ISTRAC Bengaluru' },
        ],
      },
    ],
  },
  {
    id: 'gsat-30',
    name: 'GSAT-30',
    designationCode: 'ISRO-I3K / #45026',
    category: 'ISRO Satellite',
    noradId: '45026',
    subtitle: 'High-Power Geostationary Ku & C-Band Telecommunications Relay',
    referenceImageUrl: 'assets/vehicles/gsat-30.png',
    referenceCaption: 'GSAT-30 deployed I-3K bus with dual curved parabolic Ku/C-band reflectors',
    summarySpecs: [
      { label: 'NORAD ID', value: '#45026' },
      { label: 'Orbit', value: '35,786 km GEO' },
      { label: 'Power', value: '6,000+ W' },
    ],
    parts: [
      {
        partNumber: 1,
        name: 'I-3K Bus & 440 N Apogee Engine',
        shortLabel: '1 · I-3K Bus & 440N LAM',
        role: 'GTO-to-GEO Orbit Raising & Station Keeping',
        accentHex: '#f59e0b',
        allocationPct: 48,
        allocationLabel: '48% Bus & Fuel',
        description:
          'Heavy-duty I-3K spacecraft core housing bipropellant tanks (MMH + MON-3) feeding the 440 N Liquid Apogee Motor (LAM) and North-South station-keeping thrusters.',
        specs: [
          { label: 'Lift-off Mass', value: '3,357 kg' },
          { label: 'Main Engine', value: '440 N Bipropellant LAM' },
          { label: 'Orbit Slot', value: '83° East Geostationary' },
          { label: 'Design Life', value: '15+ Years' },
        ],
      },
      {
        partNumber: 2,
        name: 'Dual Parabolic Ku/C-Band Antenna Deck',
        shortLabel: '2 · Ku/C-Band Dish Deck',
        role: 'DTH Broadcast, VSAT & Telecom Beamforming',
        accentHex: '#ef4444',
        allocationPct: 28,
        allocationLabel: '28% RF Payload',
        description:
          'Deployable East-West dual offset parabolic reflectors coupled to high-power Travelling Wave Tube Amplifiers covering the Indian mainland, islands, and Gulf/Asia.',
        specs: [
          { label: 'Ku-Band', value: '12 Transponders (Indian Coverage)' },
          { label: 'C-Band', value: '12 Extended C-Band (Asian Beam)' },
          { label: 'Reflectors', value: 'Dual Deployable Carbon Dishes' },
          { label: 'Services', value: 'DTH, ATM, VSAT & Tele-Education' },
        ],
      },
      {
        partNumber: 3,
        name: 'High-Power Multi-Panel Solar Span',
        shortLabel: '3 · Multi-Panel Solar Span',
        role: '6+ kW Geostationary Electrical Power',
        accentHex: '#10b981',
        allocationPct: 24,
        allocationLabel: '24% Solar Span',
        description:
          'Extended twin 3-panel solar wings generating continuous kilowatt-class RF transmission power throughout eclipse seasons.',
        specs: [
          { label: 'DC Power', value: '6,000+ W' },
          { label: 'Array Span', value: 'Dual 3-Panel Wings' },
          { label: 'Eclipse Backup', value: 'High-Capacity Li-Ion Cells' },
          { label: 'Thermal Control', value: 'Heat Pipes & OSR Radiators' },
        ],
      },
    ],
  },
];

@Injectable({
  providedIn: 'root',
})
export class IsroHangarService {
  private readonly primaryLaunchUrl =
    'https://ll.thespacedevs.com/2.2.0/launch/?lsp__id=31&ordering=-net&limit=5';
  private launchesCache$?: Observable<IsroLaunchRecord[]>;

  constructor(private _http: HttpClient) {}

  getVehicles(): IsroVehicleSpec[] {
    return ISRO_VEHICLES;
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
