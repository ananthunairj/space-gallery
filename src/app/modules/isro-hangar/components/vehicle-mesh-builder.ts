import * as THREE from 'three';
import { IsroVehicleKind } from '../../../core/models/isro-vehicle.model';
import {
  bindMaterialToPbrMaps,
  createVehiclePbrMaps,
  VehiclePbrMaps,
} from './vehicle-pbr-textures';

export interface BuiltVehiclePart {
  partNumber: 1 | 2 | 3;
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  assembledPos: THREE.Vector3;
  explodedPos: THREE.Vector3;
}

function tagPartMeshes(
  group: THREE.Group,
  partNumber: 1 | 2 | 3,
  hitMeshes: THREE.Mesh[]
): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData['partNumber'] = partNumber;
      hitMeshes.push(obj);
    }
  });
}

export function buildVehicleThreeParts(
  kind: IsroVehicleKind,
  extraTextures: THREE.Texture[]
): BuiltVehiclePart[] {
  const maps = createVehiclePbrMaps(extraTextures);
  if (kind === 'gslv-mk2') {
    return buildGslvMk2(maps);
  }
  return buildIsroSatellite(kind, maps);
}

function buildGslvMk2(maps: VehiclePbrMaps): BuiltVehiclePart[] {
  const whiteHull = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      bumpMap: maps.hullBump,
      bumpScale: 0.012,
      roughness: 0.42,
      metalness: 0.22,
    }),
    undefined,
    'hullBump'
  );
  const boosterHull = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      map: maps.gslvBoosterMap,
      bumpMap: maps.hullBump,
      bumpScale: 0.01,
      roughness: 0.4,
      metalness: 0.2,
    }),
    'gslvBoosterMap',
    'hullBump'
  );
  const fairingHull = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      map: maps.gslvFairingMap,
      bumpMap: maps.hullBump,
      bumpScale: 0.008,
      roughness: 0.36,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
    'gslvFairingMap',
    'hullBump'
  );
  const darkCarbon = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      bumpMap: maps.hullBump,
      bumpScale: 0.015,
      roughness: 0.38,
      metalness: 0.78,
    }),
    undefined,
    'hullBump'
  );
  const vikasCopper = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.24,
    metalness: 0.92,
  });
  const cryoSilver = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      bumpMap: maps.hullBump,
      bumpScale: 0.014,
      roughness: 0.28,
      metalness: 0.86,
    }),
    undefined,
    'hullBump'
  );
  const kaptonGold = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      map: maps.kaptonColor,
      bumpMap: maps.kaptonBump,
      bumpScale: 0.025,
      roughness: 0.24,
      metalness: 0.94,
    }),
    'kaptonColor',
    'kaptonBump'
  );
  const redStripe = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.4,
    metalness: 0.2,
  });

  // --- PART 1: Stage 1 (S139 Solid Core + 4x L40H Strap-Ons with real canted cones & fins) ---
  const p1 = new THREE.Group();
  const s139Core = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.85, 36), whiteHull);
  const s139Interstage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.275, 0.24, 36),
    darkCarbon
  );
  s139Interstage.position.y = 0.82;
  const s139BaseSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.3, 0.18, 36),
    darkCarbon
  );
  s139BaseSkirt.position.y = -0.84;
  const s139Nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.23, 0.34, 32),
    darkCarbon
  );
  s139Nozzle.position.y = -1.06;
  p1.add(s139Core, s139Interstage, s139BaseSkirt, s139Nozzle);

  // 4x L40H Liquid Strap-Ons matching GSLV-F17 pre-launch configuration
  const strapTankGeo = new THREE.CylinderGeometry(0.165, 0.165, 1.56, 28);
  const strapNoseGeo = new THREE.ConeGeometry(0.165, 0.38, 28);
  const vikasNozzleGeo = new THREE.CylinderGeometry(0.06, 0.135, 0.25, 24);
  const strutGeo = new THREE.BoxGeometry(0.22, 0.045, 0.055);
  const finGeo = new THREE.BoxGeometry(0.12, 0.18, 0.02);

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const booster = new THREE.Group();

    const tank = new THREE.Mesh(strapTankGeo, boosterHull);
    const nose = new THREE.Mesh(strapNoseGeo, whiteHull);
    nose.position.set(-0.025, 0.96, 0);
    nose.rotation.z = 0.08; // Real inward-canted GSLV strap-on nose cone

    const nozzle = new THREE.Mesh(vikasNozzleGeo, vikasCopper);
    nozzle.position.y = -0.9;
    const turbopumpPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.22, 12),
      darkCarbon
    );
    turbopumpPipe.position.set(0.09, -0.84, 0);

    const upperStrut = new THREE.Mesh(strutGeo, darkCarbon);
    upperStrut.position.set(-0.18, 0.56, 0);
    const lowerStrut = new THREE.Mesh(strutGeo, darkCarbon);
    lowerStrut.position.set(-0.18, -0.58, 0);

    const fin = new THREE.Mesh(finGeo, whiteHull);
    fin.position.set(0.18, -0.68, 0);

    booster.add(tank, nose, nozzle, turbopumpPipe, upperStrut, lowerStrut, fin);
    booster.position.set(Math.cos(angle) * 0.47, -0.1, Math.sin(angle) * 0.47);
    booster.rotation.y = -angle;
    p1.add(booster);
  }

  // --- PART 2: Stage 2 (GS2 Vikas Liquid Stage + Raceway + Red Roll Bands) ---
  const p2 = new THREE.Group();
  const gs2Skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.24, 36), darkCarbon);
  gs2Skirt.position.y = -0.34;
  const gs2Tank = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.92, 36), whiteHull);
  gs2Tank.position.y = 0.24;
  const gs2Stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.274, 0.274, 0.06, 36), redStripe);
  gs2Stripe.position.y = 0.02;
  const gs2Raceway = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, 0.05), whiteHull);
  gs2Raceway.position.set(0.275, 0.24, 0);
  const gs2Nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.21, 0.36, 32), vikasCopper);
  gs2Nozzle.position.y = -0.62;
  const gs2Bulkhead = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 32), cryoSilver);
  gs2Bulkhead.position.y = 0.7;
  p2.add(gs2Skirt, gs2Tank, gs2Stripe, gs2Raceway, gs2Nozzle, gs2Bulkhead);

  // --- PART 3: Stage 3 (CUS CE-7.5 Cryogenic + Bulbous Boat-Tail Fairing + Inner Satellite) ---
  const p3 = new THREE.Group();
  const cusAdapter = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.24, 36), darkCarbon);
  cusAdapter.position.y = -0.82;
  const cusTank = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.76, 36), cryoSilver);
  cusTank.position.y = -0.32;
  const ce75Nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.165, 0.32, 32), darkCarbon);
  ce75Nozzle.position.y = -1.08;

  // Real wider 3.4m hammerhead boat-tail fairing profile matching GSLV-F17
  const boatTail = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.24, 36), darkCarbon);
  boatTail.position.y = 0.18;
  const fairingCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.74, 36), fairingHull);
  fairingCyl.position.y = 0.67;
  const fairingNose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.64, 36), fairingHull);
  fairingNose.position.y = 1.36;

  // Inner Gold Satellite Payload visible through translucent fairing
  const payloadCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), kaptonGold);
  payloadCore.position.y = 0.64;
  const payloadDish = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 18, 12, 0, Math.PI * 2, 0, 1.05),
    cryoSilver
  );
  payloadDish.position.y = 0.88;

  p3.add(
    cusAdapter,
    cusTank,
    ce75Nozzle,
    boatTail,
    fairingCyl,
    fairingNose,
    payloadCore,
    payloadDish
  );

  const hit1: THREE.Mesh[] = [];
  const hit2: THREE.Mesh[] = [];
  const hit3: THREE.Mesh[] = [];
  tagPartMeshes(p1, 1, hit1);
  tagPartMeshes(p2, 2, hit2);
  tagPartMeshes(p3, 3, hit3);

  return [
    {
      partNumber: 1,
      group: p1,
      hitMeshes: hit1,
      assembledPos: new THREE.Vector3(0, -1.35, 0),
      explodedPos: new THREE.Vector3(0, -2.05, 0),
    },
    {
      partNumber: 2,
      group: p2,
      hitMeshes: hit2,
      assembledPos: new THREE.Vector3(0, 0.26, 0),
      explodedPos: new THREE.Vector3(0, 0.15, 0),
    },
    {
      partNumber: 3,
      group: p3,
      hitMeshes: hit3,
      assembledPos: new THREE.Vector3(0, 1.82, 0),
      explodedPos: new THREE.Vector3(0, 2.38, 0),
    },
  ];
}

function buildIsroSatellite(
  kind: Exclude<IsroVehicleKind, 'gslv-mk2'>,
  maps: VehiclePbrMaps
): BuiltVehiclePart[] {
  const kaptonGold = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      map: maps.kaptonColor,
      bumpMap: maps.kaptonBump,
      bumpScale: 0.032,
      roughness: 0.22,
      metalness: 0.94,
    }),
    'kaptonColor',
    'kaptonBump'
  );
  const titanium = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      bumpMap: maps.hullBump,
      bumpScale: 0.01,
      roughness: 0.28,
      metalness: 0.86,
    }),
    undefined,
    'hullBump'
  );
  const whiteRadiator = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.35,
    metalness: 0.15,
  });
  const carbon = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      bumpMap: maps.hullBump,
      bumpScale: 0.012,
      roughness: 0.36,
      metalness: 0.72,
    }),
    undefined,
    'hullBump'
  );
  const copper = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.24,
    metalness: 0.9,
  });
  const orangeBracket = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.34,
    metalness: 0.45,
  });
  const solarMat = bindMaterialToPbrMaps(
    new THREE.MeshStandardMaterial({
      map: maps.solarMap,
      bumpMap: maps.solarBump,
      bumpScale: 0.016,
      roughness: 0.22,
      metalness: 0.62,
    }),
    'solarMap',
    'solarBump'
  );

  // --- PART 1: Bus Core & Propulsion Module ---
  const p1 = new THREE.Group();
  const busSides = kind === 'eos-06' || kind === 'astrosat' ? 4 : 8;
  const busBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.9, busSides),
    kaptonGold
  );
  if (busSides === 4) busBody.rotation.y = Math.PI / 4;

  // Conical black payload adapter ring matching Oceansat-3 photo
  const adapterRing = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, 0.22, 24), carbon);
  adapterRing.position.y = -0.54;
  const radiatorTile = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.04), whiteRadiator);
  radiatorTile.position.set(0, 0.05, 0.41);
  const lamNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.21, 0.32, 24), copper);
  lamNozzle.position.y = -0.76;

  // Angled white star-tracker cone matching Oceansat-3 photo
  const starTracker = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.32, 16), whiteRadiator);
  starTracker.position.set(-0.22, 0.08, 0.46);
  starTracker.rotation.z = 0.22;

  p1.add(busBody, adapterRing, radiatorTile, lamNozzle, starTracker);

  // --- PART 2: Authentic Payload Deck matched to real ISRO spacecraft images ---
  const p2 = new THREE.Group();
  const opticalBench = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.1, 8), titanium);
  p2.add(opticalBench);

  if (kind === 'cartosat-3') {
    // Wide open cream/white telescope shroud + internal optics + orange A-frame bracket + Ka tower
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.62, 32, 1, true),
      whiteRadiator
    );
    shroud.position.set(0, 0.36, 0);
    const innerMirror = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 28), carbon);
    innerMirror.position.set(0, 0.22, 0);
    const orangeSpider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.06), orangeBracket);
    orangeSpider.position.set(0, 0.48, 0.34);
    const kaTower = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.24), titanium);
    kaTower.position.set(-0.36, 0.3, 0.14);
    const goldGimbalDish = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 20, 14, 0, Math.PI * 2, 0, 1.0),
      kaptonGold
    );
    goldGimbalDish.position.set(0.38, 0.44, -0.18);
    goldGimbalDish.rotation.z = -0.8;
    p2.add(shroud, innerMirror, orangeSpider, kaTower, goldGimbalDish);
  } else if (kind === 'eos-06') {
    // Gold MLI pedestal + huge matte-black parabolic scatterometer dish with 4 diagonal spider struts
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.34), kaptonGold);
    pedestal.position.y = 0.24;
    const dishMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.28,
      metalness: 0.78,
      side: THREE.DoubleSide,
    });
    const scatterDish = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 32, 20, 0, Math.PI * 2, 0, 1.05),
      dishMat
    );
    scatterDish.position.set(0, 0.78, 0.08);
    scatterDish.rotation.x = Math.PI * 0.76;

    // 4-strut feed horn spider
    const feedBox = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), kaptonGold);
    feedBox.position.set(0, 0.78, 0.35);
    const strutGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(strutGeo, titanium);
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      s.position.set(Math.cos(ang) * 0.16, 0.78 + Math.sin(ang) * 0.16, 0.25);
      s.rotation.z = ang + Math.PI / 2;
      s.rotation.y = 0.45;
      p2.add(s);
    }

    const ocmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.28), kaptonGold);
    ocmHousing.position.set(-0.26, 0.22, -0.18);
    p2.add(pedestal, scatterDish, feedBox, ocmHousing);
  } else if (kind === 'astrosat') {
    // Twin UVIT tubes + 3 rectangular LAXPC X-ray collimators matching AstroSat render
    const uvit1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.88, 24), titanium);
    uvit1.position.set(-0.18, 0.46, 0.18);
    const uvit2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.88, 24), titanium);
    uvit2.position.set(0.18, 0.46, 0.18);
    const laxpc1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.24), carbon);
    laxpc1.position.set(-0.2, 0.34, -0.2);
    const laxpc2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.24), carbon);
    laxpc2.position.set(0.2, 0.34, -0.2);
    p2.add(uvit1, uvit2, laxpc1, laxpc2);
  } else {
    // GSAT-30 dual large curved circular parabolic dishes + central feed tower
    const feedTower = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.32), carbon);
    feedTower.position.y = 0.32;
    const dishGeo = new THREE.SphereGeometry(0.5, 32, 20, 0, Math.PI * 2, 0, 0.86);
    const dishMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.32,
      metalness: 0.65,
      side: THREE.DoubleSide,
    });
    const dishEast = new THREE.Mesh(dishGeo, dishMat);
    dishEast.position.set(0.52, 0.42, 0);
    dishEast.rotation.z = -1.18;
    const dishWest = new THREE.Mesh(dishGeo, dishMat);
    dishWest.position.set(-0.52, 0.42, 0);
    dishWest.rotation.z = 1.18;
    p2.add(feedTower, dishEast, dishWest);
  }

  // --- PART 3: Multi-Panel Articulated Solar Power Assembly ---
  const p3 = new THREE.Group();
  const driveHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.92, 16), titanium);
  driveHub.rotation.z = Math.PI / 2;
  p3.add(driveHub);

  const panelCount = kind === 'gsat-30' ? 3 : 2;
  const panelGeo = new THREE.BoxGeometry(0.68, 0.025, 0.48);
  const frameGeo = new THREE.BoxGeometry(0.71, 0.02, 0.5);

  for (const side of [-1, 1]) {
    for (let seg = 0; seg < panelCount; seg++) {
      const xPos = side * (0.74 + seg * 0.74);
      const frame = new THREE.Mesh(frameGeo, titanium);
      const cells = new THREE.Mesh(panelGeo, solarMat);
      frame.position.x = xPos;
      cells.position.x = xPos;
      cells.position.y = 0.008;
      p3.add(frame, cells);
    }
  }

  const hit1: THREE.Mesh[] = [];
  const hit2: THREE.Mesh[] = [];
  const hit3: THREE.Mesh[] = [];
  tagPartMeshes(p1, 1, hit1);
  tagPartMeshes(p2, 2, hit2);
  tagPartMeshes(p3, 3, hit3);

  return [
    {
      partNumber: 1,
      group: p1,
      hitMeshes: hit1,
      assembledPos: new THREE.Vector3(0, 0, 0),
      explodedPos: new THREE.Vector3(0, -1.5, 0),
    },
    {
      partNumber: 2,
      group: p2,
      hitMeshes: hit2,
      assembledPos: new THREE.Vector3(0, 0.48, 0),
      explodedPos: new THREE.Vector3(0, 1.5, 0),
    },
    {
      partNumber: 3,
      group: p3,
      hitMeshes: hit3,
      assembledPos: new THREE.Vector3(0, 0.04, 0),
      explodedPos: new THREE.Vector3(0, 0.05, 1.8),
    },
  ];
}
