/// <reference lib="webworker" />

import * as satellite from 'satellite.js';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, GeoJsonProperties, MultiPolygon, Polygon } from 'geojson';
import type { CountryGeoRecord, CountryPolygonBox } from '../../../core/models/earth-geo.model';
import type { SatelliteCatalogEntry } from '../../../core/models/satellite.model';
import { latLonToCartesian, scaleSatelliteRadius } from '../../../core/helpers/geo-math.helper';

interface CompiledSatellite {
  noradId: string;
  satrec: satellite.SatRec;
  periodMinutes: number;
}

type GlobeSceneWorkerIncoming =
  | {
      type: 'initSatellites';
      catalog: SatelliteCatalogEntry[];
      earthRadius: number;
      simEpochMs: number;
      orbitSegments: number;
    }
  | {
      type: 'tickSatellites';
      earthRadius: number;
      simEpochMs: number;
      includeOrbits: boolean;
      orbitSegments: number;
    }
  | {
      type: 'updateIssTle';
      line1: string;
      line2: string;
      earthRadius: number;
      simEpochMs: number;
      orbitSegments: number;
    }
  | {
      type: 'loadGeo';
      countriesUrl: string;
      borderRadius: number;
    };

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

let compiledSats: CompiledSatellite[] = [];

function compileCatalog(catalog: SatelliteCatalogEntry[]): void {
  compiledSats = catalog.map((entry) => {
    const satrec = satellite.twoline2satrec(entry.tle1, entry.tle2);
    const meanMotion = parseFloat(entry.tle2.substring(52, 63)) || 15;
    return {
      noradId: entry.noradId,
      satrec,
      periodMinutes: 1440 / meanMotion,
    };
  });
}

// Packs [x, y, z, latDeg, lonDeg, altKm, velocityKmS] * count
function propagateAllSatellites(simEpochMs: number, earthRadius: number): Float32Array {
  const date = new Date(simEpochMs);
  const gmst = satellite.gstime(date);
  const stride = 7;
  const out = new Float32Array(compiledSats.length * stride);

  for (let i = 0; i < compiledSats.length; i++) {
    const sat = compiledSats[i];
    const pv = satellite.propagate(sat.satrec, date);
    if (!pv || !pv.position || typeof pv.position === 'boolean') {
      continue;
    }

    const geo = satellite.eciToGeodetic(pv.position, gmst);
    const latDeg = satellite.radiansToDegrees(geo.latitude);
    const lonDeg = satellite.radiansToDegrees(geo.longitude);
    const altKm = geo.height;

    let velocityKmS = 7.6;
    if (pv.velocity && typeof pv.velocity !== 'boolean') {
      const { x, y, z } = pv.velocity;
      velocityKmS = Math.sqrt(x * x + y * y + z * z);
    }

    const pt = latLonToCartesian(latDeg, lonDeg, scaleSatelliteRadius(altKm, earthRadius));
    const base = i * stride;
    out[base] = pt.x;
    out[base + 1] = pt.y;
    out[base + 2] = pt.z;
    out[base + 3] = latDeg;
    out[base + 4] = lonDeg;
    out[base + 5] = altKm;
    out[base + 6] = velocityKmS;
  }

  return out;
}

function buildOrbitBuffer(
  sat: CompiledSatellite,
  simEpochMs: number,
  earthRadius: number,
  segments: number
): Float32Array {
  const periodMs = sat.periodMinutes * 60 * 1000;
  const coords: number[] = [];

  for (let i = 0; i < segments; i++) {
    const sampleDate = new Date(simEpochMs + (i / segments) * periodMs);
    const pv = satellite.propagate(sat.satrec, sampleDate);
    if (!pv || !pv.position || typeof pv.position === 'boolean') continue;

    const gmst = satellite.gstime(sampleDate);
    const geo = satellite.eciToGeodetic(pv.position, gmst);
    const latDeg = satellite.radiansToDegrees(geo.latitude);
    const lonDeg = satellite.radiansToDegrees(geo.longitude);
    const pt = latLonToCartesian(latDeg, lonDeg, scaleSatelliteRadius(geo.height, earthRadius));
    coords.push(pt.x, pt.y, pt.z);
  }

  if (coords.length >= 3) {
    coords.push(coords[0], coords[1], coords[2]);
  }
  return new Float32Array(coords);
}

function parseCountriesAndBorders(
  topology: Topology<{ countries: GeometryCollection<GeoJsonProperties> }>,
  borderRadius: number
): { countries: CountryGeoRecord[]; borderVertices: Float32Array } {
  const geo = feature(topology, topology.objects.countries) as unknown as FeatureCollection<
    Polygon | MultiPolygon,
    { name?: string }
  >;

  const records: CountryGeoRecord[] = [];
  let segmentCount = 0;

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

      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          if (Math.abs(ring[i][0] - ring[i + 1][0]) <= 180) {
            segmentCount++;
          }
        }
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

  records.sort((a, b) => b.areaScore - a.areaScore);

  const borderVertices = new Float32Array(segmentCount * 6);
  let offset = 0;
  for (const country of records) {
    for (const poly of country.polygons) {
      for (const ring of poly.rings) {
        for (let i = 0; i < ring.length - 1; i++) {
          const [lon1, lat1] = ring[i];
          const [lon2, lat2] = ring[i + 1];
          if (Math.abs(lon1 - lon2) > 180) continue;

          const p1 = latLonToCartesian(lat1, lon1, borderRadius);
          const p2 = latLonToCartesian(lat2, lon2, borderRadius);
          borderVertices[offset++] = p1.x;
          borderVertices[offset++] = p1.y;
          borderVertices[offset++] = p1.z;
          borderVertices[offset++] = p2.x;
          borderVertices[offset++] = p2.y;
          borderVertices[offset++] = p2.z;
        }
      }
    }
  }

  return { countries: records, borderVertices };
}

addEventListener('message', async (event: MessageEvent<GlobeSceneWorkerIncoming>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'initSatellites') {
    compileCatalog(msg.catalog);
    const satData = propagateAllSatellites(msg.simEpochMs, msg.earthRadius);
    const orbits = compiledSats.map((sat) =>
      buildOrbitBuffer(sat, msg.simEpochMs, msg.earthRadius, msg.orbitSegments)
    );
    const transferables: Transferable[] = [satData.buffer, ...orbits.map((o) => o.buffer)];
    postMessage({ type: 'satInit', satData, orbits }, transferables);
    return;
  }

  if (msg.type === 'tickSatellites') {
    if (compiledSats.length === 0) return;
    const satData = propagateAllSatellites(msg.simEpochMs, msg.earthRadius);
    const transferables: Transferable[] = [satData.buffer];
    let orbits: Float32Array[] | undefined;

    if (msg.includeOrbits) {
      orbits = compiledSats.map((sat) =>
        buildOrbitBuffer(sat, msg.simEpochMs, msg.earthRadius, msg.orbitSegments)
      );
      for (const orb of orbits) {
        transferables.push(orb.buffer);
      }
    }

    postMessage({ type: 'satTick', satData, orbits }, transferables);
    return;
  }

  if (msg.type === 'updateIssTle') {
    const issIdx = compiledSats.findIndex((s) => s.noradId === '25544');
    if (issIdx < 0) return;
    compiledSats[issIdx] = {
      noradId: '25544',
      satrec: satellite.twoline2satrec(msg.line1, msg.line2),
      periodMinutes: 1440 / (parseFloat(msg.line2.substring(52, 63)) || 15.5),
    };
    const issOrbit = buildOrbitBuffer(
      compiledSats[issIdx],
      msg.simEpochMs,
      msg.earthRadius,
      msg.orbitSegments
    );
    postMessage({ type: 'issOrbitUpdated', index: issIdx, orbit: issOrbit }, [issOrbit.buffer]);
    return;
  }

  if (msg.type === 'loadGeo') {
    try {
      const response = await fetch(msg.countriesUrl, { cache: 'force-cache' });
      if (!response.ok) return;
      const topology = (await response.json()) as Topology<{
        countries: GeometryCollection<GeoJsonProperties>;
      }>;
      const { countries, borderVertices } = parseCountriesAndBorders(topology, msg.borderRadius);
      postMessage(
        { type: 'geoReady', countries, borderVertices },
        [borderVertices.buffer]
      );
    } catch {
      // Ignore if offline; base Earth renders cleanly
    }
  }
});
