import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVehicleThreeParts } from './vehicle-mesh-builder';
import {
  hydrateVehiclePbrFromBitmaps,
  isVehiclePbrHydrated,
  paintVehiclePbrFallback,
  untrackPbrMaterial,
  VehiclePbrBitmaps,
} from './vehicle-pbr-textures';

export {
  THREE,
  OrbitControls,
  RoomEnvironment,
  buildVehicleThreeParts,
  hydrateVehiclePbrFromBitmaps,
  isVehiclePbrHydrated,
  paintVehiclePbrFallback,
  untrackPbrMaterial,
};

export type { VehiclePbrBitmaps };

export type VehicleViewerRuntime = {
  THREE: typeof THREE;
  OrbitControls: typeof OrbitControls;
  RoomEnvironment: typeof RoomEnvironment;
  buildVehicleThreeParts: typeof buildVehicleThreeParts;
  hydrateVehiclePbrFromBitmaps: typeof hydrateVehiclePbrFromBitmaps;
  isVehiclePbrHydrated: typeof isVehiclePbrHydrated;
  paintVehiclePbrFallback: typeof paintVehiclePbrFallback;
  untrackPbrMaterial: typeof untrackPbrMaterial;
};
