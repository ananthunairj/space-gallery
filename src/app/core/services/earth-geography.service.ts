import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import * as satellite from 'satellite.js';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, GeoJsonProperties, MultiPolygon, Polygon } from 'geojson';
import { catchError, map, Observable, of, shareReplay, timeout } from 'rxjs';
import {
  CountryGeoRecord,
  CountryPolygonBox,
  RealTimeWeatherTelemetry,
} from '../models/earth-geo.model';
import { CartesianPoint, latLonToCartesian } from '../helpers/geo-math.helper';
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

const MAJOR_COUNTRY_NAMES = new Set([
  'India',
  'United States of America',
  'China',
  'Russia',
  'Brazil',
  'Australia',
  'Canada',
  'Japan',
  'United Kingdom',
  'France',
  'Germany',
  'Italy',
  'Spain',
  'South Africa',
  'Egypt',
  'Saudi Arabia',
  'Argentina',
  'Mexico',
  'Indonesia',
  'Nigeria',
  'Turkey',
  'Iran',
  'Kazakhstan',
  'Algeria',
  'Greenland',
]);

const CENTROID_OVERRIDES: Record<string, [number, number]> = {
  'United States of America': [39.8, -98.6],
  Russia: [61.5, 95.0],
  France: [46.6, 2.4],
  Canada: [58.0, -104.0],
  Indonesia: [-2.2, 117.0],
};

@Injectable({
  providedIn: 'root',
})
export class EarthGeographyService {
  private readonly countriesUrl = resolveAssetUrl('assets/geo/countries-50m.json');
  private readonly openMeteoUrl = 'https://api.open-meteo.com/v1/forecast';
  private countriesCache$?: Observable<CountryGeoRecord[]>;

  constructor(private _http: HttpClient) {}

  getCountries(): Observable<CountryGeoRecord[]> {
    if (!this.countriesCache$) {
      this.countriesCache$ = this._http
        .get<Topology<{ countries: GeometryCollection<GeoJsonProperties> }>>(this.countriesUrl)
        .pipe(
          map((topology) => this.parseTopology(topology)),
          catchError(() => of([])),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }
    return this.countriesCache$;
  }

  getSubsolarPoint(
    date: Date,
    gmst = satellite.gstime(date)
  ): {
    latDeg: number;
    lonDeg: number;
    direction: CartesianPoint;
  } {
    const sun = satellite.sunPos(satellite.jday(date));
    const latRad = sun.decl;
    let lonRad = sun.rtasc - gmst;
    while (lonRad > Math.PI) lonRad -= Math.PI * 2;
    while (lonRad < -Math.PI) lonRad += Math.PI * 2;

    const latDeg = (latRad * 180) / Math.PI;
    const lonDeg = (lonRad * 180) / Math.PI;
    return {
      latDeg,
      lonDeg,
      direction: latLonToCartesian(latDeg, lonDeg, 1),
    };
  }

  buildBorderVertices(countries: CountryGeoRecord[], radius: number): Float32Array {
    let segmentCount = 0;
    for (const country of countries) {
      for (const poly of country.polygons) {
        for (const ring of poly.rings) {
          for (let i = 0; i < ring.length - 1; i++) {
            if (Math.abs(ring[i][0] - ring[i + 1][0]) <= 180) {
              segmentCount++;
            }
          }
        }
      }
    }

    const buffer = new Float32Array(segmentCount * 6);
    let offset = 0;

    for (const country of countries) {
      for (const poly of country.polygons) {
        for (const ring of poly.rings) {
          for (let i = 0; i < ring.length - 1; i++) {
            const [lon1, lat1] = ring[i];
            const [lon2, lat2] = ring[i + 1];
            if (Math.abs(lon1 - lon2) > 180) continue;

            const p1 = latLonToCartesian(lat1, lon1, radius);
            const p2 = latLonToCartesian(lat2, lon2, radius);
            buffer[offset++] = p1.x;
            buffer[offset++] = p1.y;
            buffer[offset++] = p1.z;
            buffer[offset++] = p2.x;
            buffer[offset++] = p2.y;
            buffer[offset++] = p2.z;
          }
        }
      }
    }

    return buffer;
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

  private parseTopology(
    topology: Topology<{ countries: GeometryCollection<GeoJsonProperties> }>
  ): CountryGeoRecord[] {
    const geo = feature(topology, topology.objects.countries) as unknown as FeatureCollection<
      Polygon | MultiPolygon,
      { name?: string }
    >;

    const records: CountryGeoRecord[] = [];
    for (const feat of geo.features) {
      const name = feat.properties?.name;
      if (!name || !feat.geometry) continue;

      const rawPolygons =
        feat.geometry.type === 'Polygon'
          ? [feat.geometry.coordinates]
          : feat.geometry.coordinates;

      let minLon = 180;
      let minLat = 90;
      let maxLon = -180;
      let maxLat = -90;
      let bestArea = -1;
      let centroidLat = 0;
      let centroidLon = 0;
      const polygons: CountryPolygonBox[] = [];

      for (const poly of rawPolygons) {
        const outer = poly[0];
        if (!outer || outer.length === 0) continue;

        let pMinLon = 180;
        let pMinLat = 90;
        let pMaxLon = -180;
        let pMaxLat = -90;
        let sumLon = 0;
        let sumLat = 0;

        for (const [lon, lat] of outer) {
          if (lon < minLon) minLon = lon;
          if (lon > maxLon) maxLon = lon;
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;

          if (lon < pMinLon) pMinLon = lon;
          if (lon > pMaxLon) pMaxLon = lon;
          if (lat < pMinLat) pMinLat = lat;
          if (lat > pMaxLat) pMaxLat = lat;

          sumLon += lon;
          sumLat += lat;
        }

        polygons.push({
          bbox: [pMinLon, pMinLat, pMaxLon, pMaxLat],
          rings: poly,
        });

        const spanLon = pMaxLon - pMinLon;
        const area = (spanLon > 180 ? 360 - spanLon : spanLon) * (pMaxLat - pMinLat);
        if (area > bestArea) {
          bestArea = area;
          centroidLon = sumLon / outer.length;
          centroidLat = sumLat / outer.length;
        }
      }

      const override = CENTROID_OVERRIDES[name];
      if (override) {
        [centroidLat, centroidLon] = override;
      }

      const unitVec = latLonToCartesian(centroidLat, centroidLon, 1);
      records.push({
        name,
        displayName: name === 'United States of America' ? 'United States' : name,
        centroidLat,
        centroidLon,
        unitX: unitVec.x,
        unitY: unitVec.y,
        unitZ: unitVec.z,
        isMajor: MAJOR_COUNTRY_NAMES.has(name),
        areaScore: bestArea,
        bbox: [minLon, minLat, maxLon, maxLat],
        polygons,
      });
    }

    return records.sort((a, b) => b.areaScore - a.areaScore);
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
