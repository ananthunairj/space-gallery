import * as THREE from 'three';

let solarCellTex: THREE.CanvasTexture | null = null;
let issSolarTex: THREE.CanvasTexture | null = null;
let kaptonFoilTex: THREE.CanvasTexture | null = null;

function buildSolarTexture(cellColor: string, gridColor: string, fingerColor: string): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    return new THREE.CanvasTexture(new Image() as unknown as HTMLCanvasElement);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = cellColor;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle photovoltaic wafer cell grid
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  for (let j = 0; j <= 128; j += 32) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(128, j);
    ctx.stroke();
  }

  // Fine horizontal busbar shimmer lines
  ctx.strokeStyle = fingerColor;
  ctx.lineWidth = 1;
  for (let j = 8; j < 128; j += 16) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(128, j);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function getSolarCellTexture(): THREE.CanvasTexture {
  if (!solarCellTex) {
    solarCellTex = buildSolarTexture('#1d4ed8', '#cbd5e1', 'rgba(191, 219, 254, 0.35)');
  }
  return solarCellTex;
}

function getIssSolarTexture(): THREE.CanvasTexture {
  if (!issSolarTex) {
    issSolarTex = buildSolarTexture('#b45309', '#fde047', 'rgba(254, 240, 138, 0.42)');
  }
  return issSolarTex;
}

function getKaptonFoilTexture(): THREE.CanvasTexture {
  if (kaptonFoilTex) return kaptonFoilTex;
  if (typeof document === 'undefined') {
    return new THREE.CanvasTexture(new Image() as unknown as HTMLCanvasElement);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 64, 64);

  // Crinkled MLI gold blanket facets
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const shade = ((x * 17 + y * 31) % 5) * 10;
      ctx.fillStyle = `rgb(${205 + shade}, ${125 + Math.floor(shade * 0.7)}, 16)`;
      ctx.fillRect(x, y, 7, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kaptonFoilTex = tex;
  return tex;
}

// Lazily initialized shared geometries (never allocated until after Frame-1 Earth paints)
let OCT_BUS_GEO: THREE.CylinderGeometry | null = null;
let AVIONICS_BOX_GEO: THREE.BoxGeometry | null = null;
let RADIATOR_GEO: THREE.BoxGeometry | null = null;
let SOLAR_SEGMENT_GEO: THREE.BoxGeometry | null = null;
let SOLAR_BACKBAR_GEO: THREE.BoxGeometry | null = null;
let YOKE_STRUT_GEO: THREE.CylinderGeometry | null = null;
let OPTIC_BARREL_GEO: THREE.CylinderGeometry | null = null;
let OPTIC_LENS_GEO: THREE.CircleGeometry | null = null;
let THRUSTER_NOZZLE_GEO: THREE.ConeGeometry | null = null;
let STAR_TRACKER_GEO: THREE.CylinderGeometry | null = null;
let BEACON_GEO: THREE.SphereGeometry | null = null;
let BEACON_HALO_GEO: THREE.RingGeometry | null = null;
let HIT_GEO: THREE.SphereGeometry | null = null;
let DISH_GEO: THREE.LatheGeometry | null = null;
let DISH_BOOM_GEO: THREE.CylinderGeometry | null = null;

// Materials
let kaptonMat: THREE.MeshStandardMaterial | null = null;
let aluMat: THREE.MeshStandardMaterial | null = null;
let darkMetalMat: THREE.MeshStandardMaterial | null = null;
let solarMat: THREE.MeshStandardMaterial | null = null;
let issWingMat: THREE.MeshStandardMaterial | null = null;
let lensMat: THREE.MeshStandardMaterial | null = null;
let radiatorMat: THREE.MeshStandardMaterial | null = null;
let HIT_MAT: THREE.MeshBasicMaterial | null = null;

function ensureMaterials() {
  if (!OCT_BUS_GEO) {
    OCT_BUS_GEO = new THREE.CylinderGeometry(0.014, 0.014, 0.026, 8);
    AVIONICS_BOX_GEO = new THREE.BoxGeometry(0.02, 0.016, 0.014);
    RADIATOR_GEO = new THREE.BoxGeometry(0.018, 0.002, 0.02);
    SOLAR_SEGMENT_GEO = new THREE.BoxGeometry(0.021, 0.0018, 0.02);
    SOLAR_BACKBAR_GEO = new THREE.BoxGeometry(0.068, 0.0024, 0.0022);
    YOKE_STRUT_GEO = new THREE.CylinderGeometry(0.0012, 0.0012, 0.018, 6);
    OPTIC_BARREL_GEO = new THREE.CylinderGeometry(0.0068, 0.0082, 0.014, 12);
    OPTIC_LENS_GEO = new THREE.CircleGeometry(0.0056, 12);
    THRUSTER_NOZZLE_GEO = new THREE.ConeGeometry(0.0055, 0.009, 10, 1, true);
    STAR_TRACKER_GEO = new THREE.CylinderGeometry(0.0026, 0.0018, 0.007, 8);
    BEACON_GEO = new THREE.SphereGeometry(0.0085, 10, 10);
    BEACON_HALO_GEO = new THREE.RingGeometry(0.017, 0.024, 20);
    HIT_GEO = new THREE.SphereGeometry(0.135, 12, 12);
    const dishPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.004, 0.0008),
      new THREE.Vector2(0.008, 0.0028),
      new THREE.Vector2(0.011, 0.0058),
    ];
    DISH_GEO = new THREE.LatheGeometry(dishPoints, 14);
    DISH_BOOM_GEO = new THREE.CylinderGeometry(0.001, 0.001, 0.014, 6);
    HIT_MAT = new THREE.MeshBasicMaterial({ visible: false });
  }
  if (!kaptonMat) {
    const foil = getKaptonFoilTexture();
    kaptonMat = new THREE.MeshStandardMaterial({
      map: foil,
      color: 0xfcd34d,
      emissive: 0x92400e,
      emissiveIntensity: 0.36,
      metalness: 0.4,
      roughness: 0.3,
    });
  }
  if (!aluMat) {
    aluMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x64748b,
      emissiveIntensity: 0.32,
      metalness: 0.34,
      roughness: 0.28,
    });
  }
  if (!darkMetalMat) {
    darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x334155,
      emissiveIntensity: 0.28,
      metalness: 0.38,
      roughness: 0.35,
    });
  }
  if (!solarMat) {
    solarMat = new THREE.MeshStandardMaterial({
      map: getSolarCellTexture(),
      color: 0xffffff,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.45,
      metalness: 0.25,
      roughness: 0.25,
    });
  }
  if (!issWingMat) {
    issWingMat = new THREE.MeshStandardMaterial({
      map: getIssSolarTexture(),
      color: 0xffffff,
      emissive: 0xb45309,
      emissiveIntensity: 0.48,
      metalness: 0.25,
      roughness: 0.28,
    });
  }
  if (!lensMat) {
    lensMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.25,
      metalness: 0.65,
      roughness: 0.15,
    });
  }
  if (!radiatorMat) {
    radiatorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.35,
      metalness: 0.2,
      roughness: 0.4,
    });
  }
}

function addSegmentedSolarWing(
  parent: THREE.Group,
  side: -1 | 1,
  mat: THREE.MeshStandardMaterial
): void {
  const wingGroup = new THREE.Group();

  // Triangular deployment yoke struts
  const strutA = new THREE.Mesh(YOKE_STRUT_GEO!, aluMat!);
  strutA.rotation.z = Math.PI / 2 + side * 0.28;
  strutA.position.set(side * 0.019, 0, 0.004);
  const strutB = new THREE.Mesh(YOKE_STRUT_GEO!, aluMat!);
  strutB.rotation.z = Math.PI / 2 - side * 0.28;
  strutB.position.set(side * 0.019, 0, -0.004);
  wingGroup.add(strutA, strutB);

  // Spine support bar behind solar panels
  const spine = new THREE.Mesh(SOLAR_BACKBAR_GEO!, aluMat!);
  spine.position.set(side * 0.06, -0.0008, 0);
  wingGroup.add(spine);

  // Three hinged photovoltaic panel segments
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(SOLAR_SEGMENT_GEO!, mat);
    seg.position.set(side * (0.036 + i * 0.023), 0, 0);
    wingGroup.add(seg);
  }

  parent.add(wingGroup);
}

function addParabolicDish(parent: THREE.Group, pos: [number, number, number], rotX: number, rotZ: number): void {
  const dishWrap = new THREE.Group();
  dishWrap.position.set(pos[0], pos[1], pos[2]);
  dishWrap.rotation.set(rotX, 0, rotZ);

  const boom = new THREE.Mesh(DISH_BOOM_GEO!, aluMat!);
  boom.position.y = -0.005;
  const dish = new THREE.Mesh(DISH_GEO!, aluMat!);
  dish.material.side = THREE.DoubleSide;
  const feed = new THREE.Mesh(STAR_TRACKER_GEO!, darkMetalMat!);
  feed.scale.setScalar(0.55);
  feed.position.y = 0.005;

  dishWrap.add(boom, dish, feed);
  parent.add(dishWrap);
}

function buildIssModel(group: THREE.Group): void {
  // Long integrated backbone truss along X
  const truss = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.0055, 0.006), aluMat!);
  group.add(truss);

  // Pressurized habitable modules running perpendicular along Z (Earth-pointing axis)
  const coreModule = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.064, 12), aluMat!);
  coreModule.rotation.x = Math.PI / 2;
  const forwardNode = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.028, 10), radiatorMat!);
  forwardNode.rotation.z = Math.PI / 2;
  forwardNode.position.z = 0.012;
  const dockingSphere = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 10), aluMat!);
  dockingSphere.position.z = 0.012;
  group.add(coreModule, forwardNode, dockingSphere);

  // Four pairs of large golden-amber ISS solar array wings
  const arrayX = [-0.064, -0.048, 0.048, 0.064];
  const panelGeo = new THREE.BoxGeometry(0.012, 0.0014, 0.048);
  for (const x of arrayX) {
    const northWing = new THREE.Mesh(panelGeo, issWingMat!);
    northWing.position.set(x, 0, -0.03);
    const southWing = new THREE.Mesh(panelGeo, issWingMat!);
    southWing.position.set(x, 0, 0.03);
    group.add(northWing, southWing);
  }

  // White thermal radiator panels near center truss
  const radGeo = new THREE.BoxGeometry(0.009, 0.0012, 0.024);
  for (const x of [-0.022, 0.022]) {
    const rad = new THREE.Mesh(radGeo, radiatorMat!);
    rad.position.set(x, 0.004, -0.018);
    group.add(rad);
  }
}

function buildHubbleModel(group: THREE.Group): void {
  // Iconic silver optical telescope cylinder oriented along Z
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.052, 16), aluMat!);
  tube.rotation.x = Math.PI / 2;
  group.add(tube);

  // Aft equipment shroud with subtle gold thermal blanket trim
  const aftShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.0125, 0.02, 16), kaptonMat!);
  aftShroud.rotation.x = Math.PI / 2;
  aftShroud.position.z = -0.022;
  group.add(aftShroud);

  // Dark optical aperture & open sunshade flap at +Z end
  const aperture = new THREE.Mesh(OPTIC_LENS_GEO!, lensMat!);
  aperture.scale.setScalar(1.65);
  aperture.position.z = 0.0265;
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.002), aluMat!);
  flap.position.set(0, 0.012, 0.029);
  flap.rotation.x = -0.55;
  group.add(aperture, flap);

  addSegmentedSolarWing(group, -1, solarMat!);
  addSegmentedSolarWing(group, 1, solarMat!);
}

function buildGeoCommsModel(group: THREE.Group): void {
  // Box/octagonal Kapton-gold bus
  const bus = new THREE.Mesh(AVIONICS_BOX_GEO!, kaptonMat!);
  bus.scale.set(1.15, 1.35, 1.65);
  group.add(bus);

  // Side radiator panels
  const topRad = new THREE.Mesh(RADIATOR_GEO!, radiatorMat!);
  topRad.position.y = 0.012;
  const botRad = new THREE.Mesh(RADIATOR_GEO!, radiatorMat!);
  botRad.position.y = -0.012;
  group.add(topRad, botRad);

  // Twin large Earth-facing parabolic reflector dishes
  addParabolicDish(group, [0, 0.015, 0.015], Math.PI * 0.42, 0);
  addParabolicDish(group, [0, -0.015, 0.015], Math.PI * 0.58, Math.PI);

  // Space-facing apogee thruster nozzle (-Z)
  const nozzle = new THREE.Mesh(THRUSTER_NOZZLE_GEO!, darkMetalMat!);
  nozzle.rotation.x = -Math.PI / 2;
  nozzle.position.z = -0.016;
  group.add(nozzle);

  addSegmentedSolarWing(group, -1, solarMat!);
  addSegmentedSolarWing(group, 1, solarMat!);
}

function buildEarthObsModel(group: THREE.Group): void {
  // Gold Kapton MLI core cylinder oriented along nadir Z axis
  const core = new THREE.Mesh(OCT_BUS_GEO!, kaptonMat!);
  core.rotation.x = Math.PI / 2;
  group.add(core);

  // Brushed aluminum upper avionics bay + radiator deck
  const avionics = new THREE.Mesh(AVIONICS_BOX_GEO!, aluMat!);
  avionics.position.z = -0.005;
  const radiator = new THREE.Mesh(RADIATOR_GEO!, radiatorMat!);
  radiator.position.y = 0.0095;
  group.add(avionics, radiator);

  // Nadir Earth-pointing (+Z) optical camera telescope barrel & lens
  const barrel = new THREE.Mesh(OPTIC_BARREL_GEO!, darkMetalMat!);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.018;
  const lens = new THREE.Mesh(OPTIC_LENS_GEO!, lensMat!);
  lens.position.z = 0.0252;
  group.add(barrel, lens);

  // Nadir Ka-band communications dish offset beneath payload
  addParabolicDish(group, [0.008, -0.01, 0.012], Math.PI * 0.52, -0.2);

  // Space-facing (-Z) thruster bell & twin star tracker optical baffles
  const nozzle = new THREE.Mesh(THRUSTER_NOZZLE_GEO!, darkMetalMat!);
  nozzle.rotation.x = -Math.PI / 2;
  nozzle.position.z = -0.017;
  const trackerA = new THREE.Mesh(STAR_TRACKER_GEO!, darkMetalMat!);
  trackerA.position.set(-0.006, 0.011, -0.012);
  trackerA.rotation.x = -0.5;
  const trackerB = new THREE.Mesh(STAR_TRACKER_GEO!, darkMetalMat!);
  trackerB.position.set(0.006, 0.011, -0.012);
  trackerB.rotation.x = -0.5;
  group.add(nozzle, trackerA, trackerB);

  // Articulated solar array wings
  addSegmentedSolarWing(group, -1, solarMat!);
  addSegmentedSolarWing(group, 1, solarMat!);
}

export function createSatelliteMesh(
  accentColor: number,
  noradId?: string,
  orbitType?: string
): THREE.Group {
  ensureMaterials();
  const group = new THREE.Group();

  if (noradId === '25544') {
    buildIssModel(group);
  } else if (noradId === '20580') {
    buildHubbleModel(group);
  } else if (orbitType === 'GEO') {
    buildGeoCommsModel(group);
  } else {
    buildEarthObsModel(group);
  }

  // Crisp agency beacon + identification ring so each satellite is clearly identifiable in orbit
  const beacon = new THREE.Mesh(
    BEACON_GEO!,
    new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.98 })
  );
  beacon.position.set(0, 0.02, -0.004);

  const beaconHalo = new THREE.Mesh(
    BEACON_HALO_GEO!,
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
  );
  beaconHalo.position.set(0, 0.02, -0.004);
  beaconHalo.rotation.x = Math.PI / 2;

  const hitCollider = new THREE.Mesh(HIT_GEO!, HIT_MAT!);
  hitCollider.name = 'hitCollider';

  group.add(beacon, beaconHalo, hitCollider);
  return group;
}
