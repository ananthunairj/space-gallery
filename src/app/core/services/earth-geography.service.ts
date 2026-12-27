import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import {
  CountryGeoRecord,
  RealTimeWeatherTelemetry,
} from '../models/earth-geo.model';
import {
  CartesianPoint,
  computeSubsolarLatLon,
  latLonToCartesian,
} from '../helpers/geo-math.helper';
import { resolveAssetUrl } from '../helpers/cdn-asset.helper';

interface OpenMeteoCurrentResponse {
  timezone_abbreviation?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    is_day?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
  };
}

@Injectable({
  providedIn: 'root',
})
export class EarthGeographyService {
  readonly countriesAssetPath = resolveAssetUrl('assets/geo/countries-50m.json');
  private readonly openMeteoUrl = 'https://api.open-meteo.com/v1/forecast';

  constructor(private _http: HttpClient) {}

  getSubsolarPoint(date: Date): {
    latDeg: number;
    lonDeg: number;
    direction: CartesianPoint;
  } {
    const { latDeg, lonDeg } = computeSubsolarLatLon(date);
    return {
      latDeg,
      lonDeg,
      direction: latLonToCartesian(latDeg, lonDeg, 1),
    };
  }

  findCountryAt(
    countries: CountryGeoRecord[],
    latDeg: number,
    lonDeg: number
  ): CountryGeoRecord | null {
    for (const country of countries) {
      const [minLon, minLat, maxLon, maxLat] = country.bbox;
      if (lonDeg < minLon || lonDeg > maxLon || latDeg < minLat || latDeg > maxLat) {
        continue;
      }

      for (const poly of country.polygons) {
        const [pMinLon, pMinLat, pMaxLon, pMaxLat] = poly.bbox;
        if (lonDeg < pMinLon || lonDeg > pMaxLon || latDeg < pMinLat || latDeg > pMaxLat) {
          continue;
        }

        if (poly.rings.length > 0 && this.pointInRing(lonDeg, latDeg, poly.rings[0])) {
          let inHole = false;
          for (let h = 1; h < poly.rings.length; h++) {
            if (this.pointInRing(lonDeg, latDeg, poly.rings[h])) {
              inHole = true;
              break;
            }
          }
          if (!inHole) return country;
        }
      }
    }
    return null;
  }

  fetchRealTimeWeather(
    latDeg: number,
    lonDeg: number
  ): Observable<RealTimeWeatherTelemetry | null> {
    const params = new HttpParams()
      .set('latitude', latDeg.toFixed(3))
      .set('longitude', lonDeg.toFixed(3))
      .set('current', 'temperature_2m,is_day,cloud_cover,wind_speed_10m')
      .set('timezone', 'auto');

    return this._http.get<OpenMeteoCurrentResponse>(this.openMeteoUrl, { params }).pipe(
      timeout(4000),
      map((res) => {
        if (!res.current) return null;
        const isoTime = res.current.time ?? '';
        const hhmm = isoTime.includes('T') ? isoTime.split('T')[1].slice(0, 5) : isoTime;
        return {
          temperatureC: res.current.temperature_2m ?? 0,
          cloudCoverPct: res.current.cloud_cover ?? 0,
          windSpeedKmh: res.current.wind_speed_10m ?? 0,
          isDayApi: (res.current.is_day ?? 0) === 1,
          localTimeLabel: hhmm || 'Live',
          timezoneAbbr: res.timezone_abbreviation ?? 'LOCAL',
        };
      }),
      catchError(() => of(null))
    );
  }

  private pointInRing(x: number, y: number, ring: number[][]): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];

      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }
}
