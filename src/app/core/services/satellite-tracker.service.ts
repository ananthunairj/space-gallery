import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import * as satellite from 'satellite.js';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { SatelliteCatalogEntry, SatelliteLiveState } from '../models/satellite.model';
import {
  CartesianPoint,
  latLonToCartesian,
  scaleSatelliteRadius,
} from '../helpers/geo-math.helper';

interface WhereTheIssTleResponse {
  line1?: string;
  line2?: string;
}

const CURATED_SATELLITES: SatelliteCatalogEntry[] = [
  {
    noradId: '44804',
    name: 'CARTOSAT-3 (ISRO)',
    agency: 'ISRO',
    mission: 'High-Resolution Earth Imaging',
    orbitType: 'SSO',
    colorHex: 0xf59e0b,
    tle1: '1 44804U 19081A   26357.51471248  .00000891  00000+0  45469-4 0  9993',
    tle2: '2 44804  97.4082  56.0506 0010629 208.6168 151.4485 15.19252322392210',
  },
  {
    noradId: '54361',
    name: 'EOS-06 / OCEANSAT-3 (ISRO)',
    agency: 'ISRO',
    mission: 'Ocean Color & Wind Telemetry',
    orbitType: 'SSO',
    colorHex: 0xf59e0b,
    tle1: '1 54361U 22158A   26357.56235831  .00000068  00000+0  30588-4 0  9994',
    tle2: '2 54361  98.3555  93.2631 0002287 115.3867 244.7562 14.46988951215227',
  },
  {
    noradId: '41877',
    name: 'RESOURCESAT-2A (ISRO)',
    agency: 'ISRO',
    mission: 'Multispectral Land & Water Survey',
    orbitType: 'SSO',
    colorHex: 0xf59e0b,
    tle1: '1 41877U 16074A   26357.46953961  .00000408  00000+0  20594-3 0  9995',
    tle2: '2 41877  98.7362  69.2398 0001286 235.6834 124.4221 14.21622625521194',
  },
  {
    noradId: '40930',
    name: 'ASTROSAT (ISRO)',
    agency: 'ISRO',
    mission: 'Multi-Wavelength Space Observatory',
    orbitType: 'LEO',
    colorHex: 0xf59e0b,
    tle1: '1 40930U 15052A   26356.30442110  .00000939  00000+0  32336-4 0  9997',
    tle2: '2 40930   5.9965 240.9602 0008372 205.9315 154.0393 14.82790069607790',
  },
  {
    noradId: '45026',
    name: 'GSAT-30 (ISRO)',
    agency: 'ISRO',
    mission: 'Geostationary Communications Relay',
    orbitType: 'GEO',
    colorHex: 0xf59e0b,
    tle1: '1 45026U 20005A   26355.53119583 -.00000142  00000+0  00000+0 0  9996',
    tle2: '2 45026   0.0208  80.6360 0001687 147.7342 136.0033  1.00270795 25387',
  },
  {
    noradId: '25544',
    name: 'ISS (ZARYA)',
    agency: 'NASA',
    mission: 'Crewed Orbital Research Station',
    orbitType: 'LEO',
    colorHex: 0x10b981,
    tle1: '1 25544U 98067A   26357.51045748  .00004187  00000+0  81399-4 0  9990',
    tle2: '2 25544  51.6328  83.0428 0006747 159.0065 201.1202 15.49964450601105',
  },
  {
    noradId: '20580',
    name: 'HUBBLE SPACE TELESCOPE',
    agency: 'NASA',
    mission: 'Optical & UV Deep Space Telescope',
    orbitType: 'LEO',
    colorHex: 0x10b981,
    tle1: '1 20580U 90037B   26357.02635352  .00002228  00000+0  61436-4 0  9990',
    tle2: '2 20580  28.4716 228.0377 0002373  83.4559 276.6308 15.32674273817551',
  },
  {
    noradId: '25994',
    name: 'TERRA (EOS AM-1)',
    agency: 'NASA',
    mission: 'Global Climate & Land Observation',
    orbitType: 'SSO',
    colorHex: 0x10b981,
    tle1: '1 25994U 99068A   26357.49454049  .00000145  00000+0  37138-4 0  9998',
    tle2: '2 25994  97.9210  39.3215 0005470 141.3614 341.8217 14.62735480437255',
  },
  {
    noradId: '49260',
    name: 'LANDSAT 9',
    agency: 'NASA',
    mission: 'Multispectral Earth Surface Mapping',
    orbitType: 'SSO',
    colorHex: 0x10b981,
    tle1: '1 49260U 21088A   26357.17565254  .00000106  00000+0  33518-4 0  9998',
    tle2: '2 49260  98.2083  64.8462 0001195 103.0026 257.1306 14.57114714278524',
  },
  {
    noradId: '27424',
    name: 'AQUA (EOS PM-1)',
    agency: 'NASA',
    mission: 'Water Cycle & Atmospheric Sensing',
    orbitType: 'SSO',
    colorHex: 0x10b981,
    tle1: '1 27424U 02022A   26357.47511722  .00000248  00000+0  59014-4 0  9993',
    tle2: '2 27424  98.4535 330.8157 0001425  92.7210   5.6124 14.62236134310931',
  },
  {
    noradId: '43013',
    name: 'NOAA-20 (JPSS-1)',
    agency: 'NOAA',
    mission: 'Polar Weather & Atmospheric Sounding',
    orbitType: 'SSO',
    colorHex: 0x34d399,
    tle1: '1 43013U 17073A   26357.25490050  .00000003  00000+0  22118-4 0  9997',
    tle2: '2 43013  98.7400 294.9964 0001912  84.5143 275.6251 14.19555970471299',
  },
  {
    noradId: '40697',
    name: 'SENTINEL-2A',
    agency: 'ESA',
    mission: 'Copernicus High-Res Land Monitoring',
    orbitType: 'SSO',
    colorHex: 0xe4e4e7,
    tle1: '1 40697U 15028A   26357.51518904  .00000245  00000+0  11027-3 0  9992',
    tle2: '2 40697  98.5637  69.5841 0001207  87.5221 272.6100 14.30820348600809',
  },
];

@Injectable({
  providedIn: 'root',
})
export class SatelliteTrackerService {
  private readonly liveIssTleUrl = 'https://api.wheretheiss.at/v1/satellites/25544/tles';

  constructor(private _http: HttpClient) {}

  getSatelliteCount(): number {
    return CURATED_SATELLITES.length;
  }

  getCuratedTleByNorad(noradId: string): { tle1: string; tle2: string } | null {
    const entry = CURATED_SATELLITES.find((s) => s.noradId === noradId);
    return entry ? { tle1: entry.tle1, tle2: entry.tle2 } : null;
  }

  getInitialSatellites(): SatelliteLiveState[] {
    return CURATED_SATELLITES.map((entry) => this.buildState(entry));
  }

  refreshLiveIssTle(): Observable<{ line1: string; line2: string } | null> {
    return this._http.get<WhereTheIssTleResponse>(this.liveIssTleUrl).pipe(
      timeout(4000),
      map((res) => (res.line1 && res.line2 ? { line1: res.line1, line2: res.line2 } : null)),
      catchError(() => of(null))
    );
  }

  buildState(entry: SatelliteCatalogEntry): SatelliteLiveState {
    const satrec = satellite.twoline2satrec(entry.tle1, entry.tle2);
    const meanMotionRevPerDay = parseFloat(entry.tle2.substring(52, 63)) || 15;
    const periodMinutes = 1440 / meanMotionRevPerDay;

    const state: SatelliteLiveState = {
      entry,
      satrec,
      latDeg: 0,
      lonDeg: 0,
      altKm: 500,
      velocityKmS: 7.6,
      periodMinutes,
    };

    this.propagateAt(state, new Date(), satellite.gstime(new Date()));
    return state;
  }

  propagateAt(state: SatelliteLiveState, date: Date, gmst: number): boolean {
    const pv = satellite.propagate(state.satrec, date);
    if (!pv || !pv.position || typeof pv.position === 'boolean') {
      return false;
    }

    const geodetic = satellite.eciToGeodetic(pv.position, gmst);
    state.latDeg = satellite.radiansToDegrees(geodetic.latitude);
    state.lonDeg = satellite.radiansToDegrees(geodetic.longitude);
    state.altKm = geodetic.height;

    if (pv.velocity && typeof pv.velocity !== 'boolean') {
      const { x, y, z } = pv.velocity;
      state.velocityKmS = Math.sqrt(x * x + y * y + z * z);
    }

    return true;
  }

  computeOrbitPoints(
    state: SatelliteLiveState,
    centerDate: Date,
    earthRadius: number,
    segments = 96
  ): CartesianPoint[] {
    const points: CartesianPoint[] = [];
    const periodMs = state.periodMinutes * 60 * 1000;

    for (let i = 0; i < segments; i++) {
      const sampleDate = new Date(centerDate.getTime() + (i / segments) * periodMs);
      const pv = satellite.propagate(state.satrec, sampleDate);
      if (!pv || !pv.position || typeof pv.position === 'boolean') continue;

      const gmst = satellite.gstime(sampleDate);
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const latDeg = satellite.radiansToDegrees(geo.latitude);
      const lonDeg = satellite.radiansToDegrees(geo.longitude);
      points.push(latLonToCartesian(latDeg, lonDeg, scaleSatelliteRadius(geo.height, earthRadius)));
    }

    return points;
  }

  geodeticToCartesian(
    latDeg: number,
    lonDeg: number,
    altKm: number,
    earthRadius: number
  ): CartesianPoint {
    return latLonToCartesian(latDeg, lonDeg, scaleSatelliteRadius(altKm, earthRadius));
  }
}
