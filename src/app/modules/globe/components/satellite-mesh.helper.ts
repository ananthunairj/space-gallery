import * as THREE from 'three';

const BUS_GEO = new THREE.BoxGeometry(0.02, 0.02, 0.028);
const FOIL_GEO = new THREE.BoxGeometry(0.022, 0.014, 0.016);
const WING_GEO = new THREE.BoxGeometry(0.06, 0.003, 0.02);
const BEACON_GEO = new THREE.SphereGeometry(0.019, 12, 12);
const HIT_GEO = new THREE.SphereGeometry(0.088, 12, 12);

const BUS_MAT = new THREE.MeshStandardMaterial({
  color: 0xe4e4e7,
  metalness: 0.85,
  roughness: 0.25,
});
const FOIL_MAT = new THREE.MeshStandardMaterial({
  color: 0xf59e0b,
  metalness: 0.9,
  roughness: 0.22,
});
const WING_MAT = new THREE.MeshStandardMaterial({
  color: 0x2563eb,
  metalness: 0.65,
  roughness: 0.25,
});
const HIT_MAT = new THREE.MeshBasicMaterial({ visible: false });

export function createSatelliteMesh(accentColor: number): THREE.Group {
  const group = new THREE.Group();

  const bus = new THREE.Mesh(BUS_GEO, BUS_MAT);
  const foil = new THREE.Mesh(FOIL_GEO, FOIL_MAT);

  const leftWing = new THREE.Mesh(WING_GEO, WING_MAT);
  leftWing.position.x = -0.045;
  const rightWing = new THREE.Mesh(WING_GEO, WING_MAT);
  rightWing.position.x = 0.045;

  const beacon = new THREE.Mesh(
    BEACON_GEO,
    new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.95 })
  );
  beacon.position.y = 0.02;

  const hitCollider = new THREE.Mesh(HIT_GEO, HIT_MAT);
  hitCollider.name = 'hitCollider';

  group.add(bus, foil, leftWing, rightWing, beacon, hitCollider);
  return group;
}
