export interface CountryPolygonBox {
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  rings: number[][][];
}

export interface CountryGeoRecord {
  name: string;
  displayName: string;
  centroidLat: number;
  centroidLon: number;
  unitX: number;
  unitY: number;
  unitZ: number;
  isMajor: boolean;
  areaScore: number;
  bbox: [number, number, number, number];
  polygons: CountryPolygonBox[];
}

export interface RealTimeWeatherTelemetry {
  temperatureC: number;
  cloudCoverPct: number;
  windSpeedKmh: number;
  isDayApi: boolean;
  localTimeLabel: string;
  timezoneAbbr: string;
}
