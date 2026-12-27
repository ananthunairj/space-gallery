import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createSatelliteMesh } from './satellite-mesh.helper';
import { EarthTileOverlay } from './earth-tiles.helper';
import { EARTH_MICRO_DAY_URI, EARTH_MICRO_NIGHT_URI } from './earth-micro-textures';

export {
  THREE,
  OrbitControls,
  createSatelliteMesh,
  EarthTileOverlay,
  EARTH_MICRO_DAY_URI,
  EARTH_MICRO_NIGHT_URI,
};

export type GlobeRuntime = {
  THREE: typeof THREE;
  OrbitControls: typeof OrbitControls;
  createSatelliteMesh: typeof createSatelliteMesh;
  EarthTileOverlay: typeof EarthTileOverlay;
  EARTH_MICRO_DAY_URI: string;
  EARTH_MICRO_NIGHT_URI: string;
};
