import type * as satellite from 'satellite.js';

export type SatelliteAgency = 'ISRO' | 'NASA' | 'NOAA' | 'ESA';

export interface SatelliteCatalogEntry {
  noradId: string;
  name: string;
  agency: SatelliteAgency;
  mission: string;
  orbitType: 'LEO' | 'SSO' | 'GEO';
  colorHex: number;
  tle1: string;
  tle2: string;
}

export interface SatelliteLiveState {
  entry: SatelliteCatalogEntry;
  satrec: satellite.SatRec;
  latDeg: number;
  lonDeg: number;
  altKm: number;
  velocityKmS: number;
  periodMinutes: number;
}
