import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createCelMaterial, createOutlineMaterial } from './celEngine.js';
import { RIG_SPECS } from './storage.js';

const _tmpColor = new THREE.Color();

function bakePart(source, colorHex, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) {
  const g = source.index ? source.toNonIndexed() : source.clone();
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  if (tx !== 0 || ty !== 0 || tz !== 0) g.translate(tx, ty, tz);

  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  _tmpColor.set(colorHex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mergeBakedParts(parts) {
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function buildViaductSegmentGeometry(
  stonePrimary,
  stoneSecondary,
  accentColor,
  energyColor,
  withOverheadArch,
) {
  const parts = [];
  const segLen = 24;

  const deckGeo = new THREE.BoxGeometry(11.4, 0.7, segLen);
  parts.push(bakePart(deckGeo, stonePrimary, 0, -0.35, 0));
  deckGeo.dispose();

  const soffitGeo = new THREE.BoxGeometry(9.6, 0.9, segLen);
  parts.push(bakePart(soffitGeo, stoneSecondary, 0, -1.15, 0));
  soffitGeo.dispose();

  const guideGeo = new THREE.BoxGeometry(0.28, 0.08, segLen);
  for (const lx of [-3.2, 0, 3.2]) {
    parts.push(bakePart(guideGeo, energyColor, lx, 0.02, 0));
  }
  guideGeo.dispose();

  const curbGeo = new THREE.BoxGeometry(0.75, 0.85, segLen);
  parts.push(bakePart(curbGeo, stoneSecondary, -5.45, 0.35, 0));
  parts.push(bakePart(curbGeo, stoneSecondary, 5.45, 0.35, 0));
  curbGeo.dispose();

  const railGeo = new THREE.BoxGeometry(0.18, 0.22, segLen);
  parts.push(bakePart(railGeo, accentColor, -4.95, 0.42, 0));
  parts.push(bakePart(railGeo, accentColor, 4.95, 0.42, 0));
  railGeo.dispose();

  const buttressGeo = new THREE.BoxGeometry(1.15, 2.2, 1.35);
  const capGeo = new THREE.BoxGeometry(1.4, 0.35, 1.65);
  for (const zOff of [-8, 0, 8]) {
    for (const side of [-1, 1]) {
      parts.push(bakePart(buttressGeo, stonePrimary, side * 5.75, 0.25, zOff));
      parts.push(bakePart(capGeo, accentColor, side * 5.75, 1.48, zOff));
    }
  }
  buttressGeo.dispose();
  capGeo.dispose();

  const ribGeo = new THREE.BoxGeometry(0.65, 3.4, 0.9);
  for (const zOff of [-6, 6]) {
    for (const side of [-1, 1]) {
      parts.push(bakePart(ribGeo, stoneSecondary, side * 4.4, -2.5, zOff, 0, 0, side * 0.42));
    }
  }
  ribGeo.dispose();

  const pierGeo = new THREE.BoxGeometry(2.3, 24, 3.0);
  const pierCollar = new THREE.BoxGeometry(2.9, 1.2, 3.6);
  for (const side of [-1, 1]) {
    parts.push(bakePart(pierGeo, stoneSecondary, side * 3.8, -13.5, 0));
    parts.push(bakePart(pierCollar, stonePrimary, side * 3.8, -3.2, 0));
  }
  pierGeo.dispose();
  pierCollar.dispose();

  if (withOverheadArch) {
    const archShape = new THREE.Shape();
    archShape.moveTo(-6.2, 0);
    archShape.lineTo(-6.2, 6.2);
    archShape.lineTo(-2.8, 9.6);
    archShape.lineTo(2.8, 9.6);
    archShape.lineTo(6.2, 6.2);
    archShape.lineTo(6.2, 0);
    archShape.lineTo(4.9, 0);
    archShape.lineTo(4.9, 5.5);
    archShape.lineTo(2.2, 8.2);
    archShape.lineTo(-2.2, 8.2);
    archShape.lineTo(-4.9, 5.5);
    archShape.lineTo(-4.9, 0);
    archShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 1.5,
      bevelEnabled: false,
    });
    parts.push(bakePart(archGeo, stonePrimary, 0, 0, -0.75));
    archGeo.dispose();

    const crownGeo = new THREE.OctahedronGeometry(0.95, 0);
    parts.push(bakePart(crownGeo, energyColor, 0, 10.4, 0));
    crownGeo.dispose();
  }

  const solid = mergeBakedParts(parts);
  const edges = new THREE.EdgesGeometry(solid, 32);
  return { solid, edges };
}

export function buildCitadelTowerGeometry() {
  const parts = [];

  const baseGeo = new THREE.CylinderGeometry(5.2, 6.8, 7, 8);
  parts.push(bakePart(baseGeo, '#cbd5e1', 0, 3.5, 0));
  baseGeo.dispose();

  const keepGeo = new THREE.BoxGeometry(8.5, 16, 8.5);
  parts.push(bakePart(keepGeo, '#f8fafc', 0, 14, 0));
  keepGeo.dispose();

  const bastionGeo = new THREE.BoxGeometry(2.6, 20, 2.6);
  for (const sx of [-4.2, 4.2]) {
    for (const sz of [-4.2, 4.2]) {
      parts.push(bakePart(bastionGeo, '#94a3b8', sx, 13, sz));
    }
  }
  bastionGeo.dispose();

  const upperGeo = new THREE.CylinderGeometry(3.4, 4.3, 14, 8);
  parts.push(bakePart(upperGeo, '#e2e8f0', 0, 28, 0));
  upperGeo.dispose();

  const ringGeo = new THREE.CylinderGeometry(5.6, 4.5, 2.0, 8);
  parts.push(bakePart(ringGeo, '#64748b', 0, 35, 0));
  ringGeo.dispose();

  const t1 = new THREE.BoxGeometry(6.2, 3.0, 6.2);
  const t2 = new THREE.BoxGeometry(4.4, 3.2, 4.4);
  const t3 = new THREE.BoxGeometry(2.8, 3.5, 2.8);
  parts.push(bakePart(t1, '#f1f5f9', 0, 37.5, 0));
  parts.push(bakePart(t2, '#cbd5e1', 0, 40.5, 0));
  parts.push(bakePart(t3, '#94a3b8', 0, 43.8, 0));
  t1.dispose();
  t2.dispose();
  t3.dispose();

  const spireGeo = new THREE.ConeGeometry(1.5, 11, 6);
  parts.push(bakePart(spireGeo, '#f8fafc', 0, 51, 0));
  spireGeo.dispose();

  const haloGeo = new THREE.TorusGeometry(6.5, 0.45, 6, 16);
  parts.push(bakePart(haloGeo, '#fbbf24', 0, 38, 0, Math.PI * 0.42, 0.25, 0));
  haloGeo.dispose();

  return mergeBakedParts(parts);
}

export function buildFloatingIslandGeometry() {
  const parts = [];

  const bellyGeo = new THREE.ConeGeometry(6.8, 12, 7);
  parts.push(bakePart(bellyGeo, '#94a3b8', 0, -6, 0, Math.PI, 0, 0));
  bellyGeo.dispose();

  const subRock = new THREE.ConeGeometry(3.4, 8, 6);
  parts.push(bakePart(subRock, '#64748b', 3.4, -5.5, 1.8, Math.PI, 0.5, 0.1));
  parts.push(bakePart(subRock, '#64748b', -3.0, -5.2, -2.0, Math.PI, -0.4, -0.1));
  subRock.dispose();

  const capGeo = new THREE.CylinderGeometry(7.2, 6.8, 1.6, 7);
  parts.push(bakePart(capGeo, '#f8fafc', 0, 0.8, 0));
  capGeo.dispose();

  const plinthGeo = new THREE.BoxGeometry(5.2, 1.0, 5.2);
  parts.push(bakePart(plinthGeo, '#cbd5e1', 0, 2.0, 0));
  plinthGeo.dispose();

  const obeliskGeo = new THREE.CylinderGeometry(0.45, 0.9, 6.5, 4);
  parts.push(bakePart(obeliskGeo, '#e2e8f0', -1.8, 5.6, 0, 0, Math.PI / 4, 0));
  parts.push(bakePart(obeliskGeo, '#e2e8f0', 1.8, 5.6, 0, 0, Math.PI / 4, 0));
  obeliskGeo.dispose();

  const crystalGeo = new THREE.OctahedronGeometry(1.4, 0);
  parts.push(bakePart(crystalGeo, '#38bdf8', 0, 5.4, 0));
  crystalGeo.dispose();

  return mergeBakedParts(parts);
}

export function buildBackgroundAqueductGeometry() {
  const parts = [];

  const topDeck = new THREE.BoxGeometry(46, 2.4, 4.2);
  parts.push(bakePart(topDeck, '#f1f5f9', 0, 18, 0));
  topDeck.dispose();

  const midDeck = new THREE.BoxGeometry(42, 1.6, 3.6);
  parts.push(bakePart(midDeck, '#cbd5e1', 0, 10, 0));
  midDeck.dispose();

  const pierGeo = new THREE.BoxGeometry(3.2, 26, 4.0);
  for (const px of [-18, -6, 6, 18]) {
    parts.push(bakePart(pierGeo, '#94a3b8', px, 5, 0));
  }
  pierGeo.dispose();

  const braceGeo = new THREE.BoxGeometry(2.0, 5.4, 2.8);
  for (const cx of [-12, 0, 12]) {
    parts.push(bakePart(braceGeo, '#cbd5e1', cx - 3.0, 15.2, 0, 0, 0, -0.55));
    parts.push(bakePart(braceGeo, '#cbd5e1', cx + 3.0, 15.2, 0, 0, 0, 0.55));
  }
  braceGeo.dispose();

  return mergeBakedParts(parts);
}

function addOutlinedMesh(
  parent,
  geometry,
  material,
  outlineMat,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  outlineScale = 1.07,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);

  const outline = new THREE.Mesh(geometry, outlineMat);
  outline.scale.setScalar(outlineScale);
  mesh.add(outline);

  parent.add(mesh);
  return mesh;
}

export function buildPlayerRigGroup(rigId, gradientMap) {
  const spec = RIG_SPECS[rigId];
  const root = new THREE.Group();
  const bodyMat = createCelMaterial(spec.primaryColor, gradientMap);
  const accentMat = createCelMaterial(spec.accentColor, gradientMap, {
    emissive: spec.accentColor,
    emissiveIntensity: 0.3,
  });
  const trimMat = createCelMaterial(spec.trimColor, gradientMap);
  const darkMat = createCelMaterial(0x1e293b, gradientMap);
  const outlineMat = createOutlineMaterial(0x090d16);

  const glassMat = createCelMaterial(0x0f172a, gradientMap, {
    emissive: 0x38bdf8,
    emissiveIntensity: 0.25,
  });

  const thrusterMat = new THREE.MeshBasicMaterial({ color: spec.accentColor });
  const thrusters = [];
  let gyroRing = null;

  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.3);
  hullShape.lineTo(0.45, 0.2);
  hullShape.lineTo(0.55, -1.1);
  hullShape.lineTo(-0.55, -1.1);
  hullShape.lineTo(-0.45, 0.2);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.42,
    bevelEnabled: false,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.center();

  addOutlinedMesh(root, hullGeo, bodyMat, outlineMat, [0, 0.55, 0]);

  const canopyGeo = new THREE.CapsuleGeometry(0.24, 0.55, 4, 8);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 0.88, -0.05);
  canopy.rotation.x = Math.PI * 0.42;
  root.add(canopy);

  if (rigId === 'sparrow') {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.35, 0.2);
    wingShape.lineTo(1.75, -0.7);
    wingShape.lineTo(1.55, -1.05);
    wingShape.lineTo(0.35, -0.8);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.1,
      bevelEnabled: false,
    });
    wingGeo.rotateX(Math.PI / 2);
    addOutlinedMesh(root, wingGeo, trimMat, outlineMat, [0, 0.52, 0.1]);
    const leftWingGeo = wingGeo.clone();
    leftWingGeo.scale(-1, 1, 1);
    addOutlinedMesh(root, leftWingGeo, trimMat, outlineMat, [0, 0.52, 0.1]);

    const vaneGeo = new THREE.BoxGeometry(0.14, 0.48, 0.72);
    addOutlinedMesh(root, vaneGeo, accentMat, outlineMat, [1.65, 0.65, 0.85], [0, 0, -0.2]);
    addOutlinedMesh(root, vaneGeo, accentMat, outlineMat, [-1.65, 0.65, 0.85], [0, 0, 0.2]);

    const finGeo = new THREE.BoxGeometry(0.12, 0.68, 0.85);
    addOutlinedMesh(root, finGeo, accentMat, outlineMat, [0, 1.05, 0.75], [-0.3, 0, 0]);

    const podGeo = new THREE.CylinderGeometry(0.2, 0.24, 1.0, 8);
    const coneGeo = new THREE.ConeGeometry(0.18, 0.75, 8);
    coneGeo.rotateX(Math.PI / 2);
    for (const sx of [-0.52, 0.52]) {
      addOutlinedMesh(root, podGeo, darkMat, outlineMat, [sx, 0.55, 0.65], [Math.PI / 2, 0, 0]);
      const flame = new THREE.Mesh(coneGeo, thrusterMat);
      flame.position.set(sx, 0.55, 1.45);
      root.add(flame);
      thrusters.push(flame);
    }
  } else if (rigId === 'bastion') {
    const pontoonGeo = new THREE.BoxGeometry(0.58, 0.56, 2.35);
    addOutlinedMesh(root, pontoonGeo, trimMat, outlineMat, [-1.15, 0.48, 0.1]);
    addOutlinedMesh(root, pontoonGeo, trimMat, outlineMat, [1.15, 0.48, 0.1]);

    const bridgeGeo = new THREE.BoxGeometry(2.6, 0.24, 0.8);
    addOutlinedMesh(root, bridgeGeo, darkMat, outlineMat, [0, 0.52, 0.15]);

    const shieldGeo = new THREE.BoxGeometry(0.18, 0.72, 1.25);
    addOutlinedMesh(root, shieldGeo, accentMat, outlineMat, [-1.52, 0.72, 0.0], [0, 0, 0.24]);
    addOutlinedMesh(root, shieldGeo, accentMat, outlineMat, [1.52, 0.72, 0.0], [0, 0, -0.24]);

    const barrelGeo = new THREE.CylinderGeometry(0.1, 0.12, 1.1, 8);
    addOutlinedMesh(root, barrelGeo, accentMat, outlineMat, [-0.45, 0.96, -0.3], [Math.PI / 2, 0, 0]);
    addOutlinedMesh(root, barrelGeo, accentMat, outlineMat, [0.45, 0.96, -0.3], [Math.PI / 2, 0, 0]);

    const coneGeo = new THREE.ConeGeometry(0.22, 0.85, 8);
    coneGeo.rotateX(Math.PI / 2);
    for (const sx of [-1.15, 0, 1.15]) {
      const flame = new THREE.Mesh(coneGeo, thrusterMat);
      flame.position.set(sx, 0.48, 1.55);
      root.add(flame);
      thrusters.push(flame);
    }
  } else {
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.3, -0.5);
    bladeShape.lineTo(1.85, 0.75);
    bladeShape.lineTo(1.55, 1.05);
    bladeShape.lineTo(0.3, 0.15);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.1,
      bevelEnabled: false,
    });
    bladeGeo.rotateX(Math.PI / 2);
    addOutlinedMesh(root, bladeGeo, trimMat, outlineMat, [0, 0.54, 0.0]);
    const leftBladeGeo = bladeGeo.clone();
    leftBladeGeo.scale(-1, 1, 1);
    addOutlinedMesh(root, leftBladeGeo, trimMat, outlineMat, [0, 0.54, 0.0]);

    const ringGeo = new THREE.TorusGeometry(0.68, 0.075, 6, 18);
    gyroRing = addOutlinedMesh(root, ringGeo, accentMat, outlineMat, [0, 0.78, 0.55], [0.2, 0, 0]);

    const coneGeo = new THREE.ConeGeometry(0.16, 0.8, 8);
    coneGeo.rotateX(Math.PI / 2);
    for (const [sx, sy] of [[-0.45, 0.52], [0, 0.68], [0.45, 0.52]]) {
      const flame = new THREE.Mesh(coneGeo, thrusterMat);
      flame.position.set(sx, sy, 1.48);
      root.add(flame);
      thrusters.push(flame);
    }
  }

  const bubbleGeo = new THREE.IcosahedronGeometry(2.1, 1);
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: spec.accentColor,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
  });
  const shieldBubble = new THREE.Mesh(bubbleGeo, bubbleMat);
  shieldBubble.position.set(0, 0.65, 0);
  shieldBubble.visible = false;
  root.add(shieldBubble);

  return { root, thrusters, gyroRing, shieldBubble };
}

export function buildBossGuardianGroup(gradientMap) {
  const root = new THREE.Group();
  const hullMat = createCelMaterial(0x334155, gradientMap);
  const armorMat = createCelMaterial(0xcbd5e1, gradientMap);
  const outlineMat = createOutlineMaterial(0x090d16);
  const coreMaterial = createCelMaterial(0xf43f5e, gradientMap, {
    emissive: 0xf43f5e,
    emissiveIntensity: 0.55,
  });

  const coreGeo = new THREE.IcosahedronGeometry(2.3, 0);
  const coreMesh = addOutlinedMesh(root, coreGeo, coreMaterial, outlineMat, [0, 3.6, 0], [0, 0, 0], 1.05);

  const crownGeo = new THREE.CylinderGeometry(1.6, 3.4, 2.2, 6);
  addOutlinedMesh(root, crownGeo, hullMat, outlineMat, [0, 6.2, 0], [0, 0, 0], 1.04);
  const lowerGeo = new THREE.CylinderGeometry(3.2, 1.2, 2.4, 6);
  addOutlinedMesh(root, lowerGeo, hullMat, outlineMat, [0, 1.0, 0], [0, 0, 0], 1.04);

  const shieldRing = new THREE.Group();
  shieldRing.position.set(0, 3.6, 0);
  const petalGeo = new THREE.BoxGeometry(1.6, 2.4, 0.42);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const petal = addOutlinedMesh(
      shieldRing,
      petalGeo,
      armorMat,
      outlineMat,
      [Math.cos(angle) * 4.1, Math.sin(angle) * 4.1, 0.4],
      [0, 0, angle + Math.PI / 2],
      1.06,
    );
    petal.lookAt(0, 0, 0);
  }
  root.add(shieldRing);

  const wingLeft = new THREE.Group();
  const wingRight = new THREE.Group();
  const wingHullGeo = new THREE.BoxGeometry(2.8, 3.8, 1.6);
  const cannonGeo = new THREE.CylinderGeometry(0.32, 0.45, 2.8, 8);
  const gyroGeo = new THREE.TorusGeometry(1.5, 0.18, 6, 16);

  addOutlinedMesh(wingLeft, wingHullGeo, hullMat, outlineMat, [-4.8, 3.6, 0], [0, 0, 0.18], 1.04);
  addOutlinedMesh(wingLeft, cannonGeo, armorMat, outlineMat, [-4.8, 2.2, 1.2], [Math.PI / 2, 0, 0], 1.06);
  addOutlinedMesh(wingLeft, gyroGeo, armorMat, outlineMat, [-5.4, 4.4, 0], [0, Math.PI / 4, 0], 1.06);

  addOutlinedMesh(wingRight, wingHullGeo, hullMat, outlineMat, [4.8, 3.6, 0], [0, 0, -0.18], 1.04);
  addOutlinedMesh(wingRight, cannonGeo, armorMat, outlineMat, [4.8, 2.2, 1.2], [Math.PI / 2, 0, 0], 1.06);
  addOutlinedMesh(wingRight, gyroGeo, armorMat, outlineMat, [5.4, 4.4, 0], [0, -Math.PI / 4, 0], 1.06);

  root.add(wingLeft);
  root.add(wingRight);

  const pylons = [];
  const pylonMaterials = [];
  const pylonGeo = new THREE.OctahedronGeometry(0.95, 0);

  for (const lx of [-3.2, 0, 3.2]) {
    const pMat = createCelMaterial(0x22d3ee, gradientMap, {
      emissive: 0x06b6d4,
      emissiveIntensity: 0.5,
    });
    const pylon = addOutlinedMesh(root, pylonGeo, pMat, outlineMat, [lx, 1.3, 2.4], [0, 0, 0], 1.08);
    pylons.push(pylon);
    pylonMaterials.push(pMat);
  }

  return {
    root,
    coreMesh,
    shieldRing,
    pylons,
    pylonMaterials,
    coreMaterial,
    wingLeft,
    wingRight,
  };
}
