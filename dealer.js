import * as THREE from './vendor/three.module.min.js';

const TAU = Math.PI * 2;
const TORSO_DEPTH = 0.68;

const TORSO_PROFILE = [
  [0.58, 0.02],
  [0.59, 0.24],
  [0.65, 0.275],
  [0.78, 0.29],
  [0.92, 0.30],
  [1.04, 0.335],
  [1.14, 0.365],
  [1.24, 0.385],
  [1.31, 0.36],
  [1.36, 0.285],
  [1.39, 0.15],
];

function torsoRadiusAt(y) {
  if (y <= TORSO_PROFILE[0][0]) return TORSO_PROFILE[0][1];
  const last = TORSO_PROFILE[TORSO_PROFILE.length - 1];
  if (y >= last[0]) return last[1];
  for (let i = 1; i < TORSO_PROFILE.length; i += 1) {
    const [y0, r0] = TORSO_PROFILE[i - 1];
    const [y1, r1] = TORSO_PROFILE[i];
    if (y <= y1) {
      const k = (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * k;
    }
  }
  return last[1];
}

function torsoFrontZ(y) {
  return torsoRadiusAt(y) * TORSO_DEPTH;
}

function bendShapeToTorso(geometry, offset = 0.006) {
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    pos.setZ(i, torsoFrontZ(pos.getY(i)) + offset);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function makeFabricTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, 96, 96);
  for (let y = 0; y < 96; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 96, 1);
  }
  for (let x = 0; x < 96; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, 0, 1, 96);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeHeadGeometry() {
  const geometry = new THREE.SphereGeometry(0.145, 48, 36);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    x *= 0.91;
    y *= 1.11;
    z *= 0.96;

    const lower = Math.max(0, -y / 0.161);
    const jaw = 1 - 0.17 * (lower ** 1.55);
    x *= jaw;
    z *= 1 - 0.04 * lower;
    z += 0.012 * (lower ** 2.1);
    if (z < 0) z *= 0.93;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function addMesh(parent, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createHand(side, holding, handMat) {
  const hand = new THREE.Group();

  const palm = addMesh(
    hand,
    new THREE.SphereGeometry(0.060, 20, 16),
    handMat,
  );
  palm.position.y = -0.030;
  palm.scale.set(0.92, 1.12, 0.58);

  const fingerGeometry = new THREE.CapsuleGeometry(0.0125, 0.040, 5, 8);
  const fingerX = [-0.031, -0.010, 0.011, 0.032];
  for (let i = 0; i < fingerX.length; i += 1) {
    const finger = addMesh(hand, fingerGeometry, handMat);
    finger.position.set(
      fingerX[i],
      -0.092 - (i === 0 || i === 3 ? 0.008 : 0),
      0.004,
    );
    finger.rotation.x = holding ? -0.42 : -0.16;
    finger.rotation.z = (i - 1.5) * 0.055;
    finger.scale.set(0.9, 1.0 - (i === 0 || i === 3 ? 0.10 : 0), 0.9);
  }

  const thumb = addMesh(
    hand,
    new THREE.CapsuleGeometry(0.0145, 0.036, 5, 8),
    handMat,
  );
  thumb.position.set(side * 0.052, -0.052, 0.018);
  thumb.rotation.z = -side * 0.92;
  thumb.rotation.x = holding ? -0.52 : -0.20;

  return hand;
}

export function createGentlemanDealer() {
  const group = new THREE.Group();
  const cloth = makeFabricTexture();
  const suitMat = new THREE.MeshPhysicalMaterial({
    color: 0x3a1319,
    map: cloth,
    roughness: 0.66,
    metalness: 0.05,
    sheen: 0.28,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0x6b3337),
  });
  const satinMat = new THREE.MeshStandardMaterial({
    color: 0x110c11,
    roughness: 0.28,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xeee7d7,
    map: cloth,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xb77f5a,
    roughness: 0.57,
    sheen: 0.12,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(0xd9a37f),
  });
  const handMat = new THREE.MeshPhysicalMaterial({
    color: 0xa46e4c,
    roughness: 0.6,
    sheen: 0.10,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xc28a64),
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x24170f,
    roughness: 0.76,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x040405,
    roughness: 0.46,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x875146,
    roughness: 0.62,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xefe5d6,
    roughness: 0.35,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x3d2616,
    roughness: 0.3,
  });
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    roughness: 0.14,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd6a24d,
    roughness: 0.28,
    metalness: 0.9,
    envMapIntensity: 1.2,
  });

  // Tailored jacket body: rounded shoulders, chest and waist come from one smooth profile.
  const torsoPoints = TORSO_PROFILE.map(([y, r]) => new THREE.Vector2(r, y));
  const torso = addMesh(
    group,
    new THREE.LatheGeometry(torsoPoints, 44),
    suitMat,
  );
  torso.scale.z = TORSO_DEPTH;

  // White shirt front and collar.
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(-0.082, 1.345);
  shirtShape.lineTo(0.082, 1.345);
  shirtShape.lineTo(0.030, 1.035);
  shirtShape.lineTo(-0.030, 1.035);
  shirtShape.closePath();
  const shirtFront = addMesh(
    group,
    bendShapeToTorso(new THREE.ShapeGeometry(shirtShape), 0.007),
    shirtMat,
  );
  shirtFront.castShadow = false;

  const collar = addMesh(
    group,
    new THREE.CylinderGeometry(0.079, 0.094, 0.070, 32, 1, true),
    shirtMat,
  );
  collar.position.y = 1.385;

  // Satin peak lapels framing the shirt.
  for (const side of [-1, 1]) {
    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(side * 0.018, 1.355);
    lapelShape.lineTo(side * 0.205, 1.298);
    lapelShape.lineTo(side * 0.098, 1.015);
    lapelShape.lineTo(side * 0.024, 1.148);
    lapelShape.closePath();
    const lapel = addMesh(
      group,
      bendShapeToTorso(new THREE.ShapeGeometry(lapelShape), 0.012),
      satinMat,
    );
    lapel.castShadow = false;
  }

  // Bow tie built from two tapered wings and a small knot.
  for (const side of [-1, 1]) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.008, 0.0);
    wingShape.lineTo(0.090, 0.046);
    wingShape.lineTo(0.088, -0.042);
    wingShape.closePath();
    const wing = addMesh(
      group,
      new THREE.ShapeGeometry(wingShape),
      darkMat,
    );
    wing.position.set(side * 0.004, 1.325, torsoFrontZ(1.325) + 0.024);
    wing.scale.x = side;
    wing.castShadow = false;
  }
  const knot = addMesh(group, new THREE.SphereGeometry(0.026, 16, 12), darkMat);
  knot.position.set(0, 1.325, torsoFrontZ(1.325) + 0.029);
  knot.scale.z = 0.5;

  // Folded pocket square and jacket buttons.
  const square = addMesh(
    group,
    new THREE.BoxGeometry(0.060, 0.024, 0.012),
    shirtMat,
  );
  square.position.set(-0.205, 1.155, torsoFrontZ(1.155) + 0.010);
  square.rotation.z = 0.10;

  for (const y of [0.94, 0.84]) {
    const button = addMesh(group, new THREE.SphereGeometry(0.017, 14, 10), goldMat);
    button.position.set(0.013, y, torsoFrontZ(y) + 0.008);
    button.scale.z = 0.4;
  }

  // Neck and sculpted head.
  const neck = addMesh(group, new THREE.CylinderGeometry(0.066, 0.078, 0.15, 24), skinMat);
  neck.position.y = 1.435;

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.585, 0.012);
  group.add(headGroup);

  const head = addMesh(headGroup, makeHeadGeometry(), skinMat);

  for (const side of [-1, 1]) {
    const ear = addMesh(
      headGroup,
      new THREE.SphereGeometry(0.027, 16, 12),
      skinMat,
    );
    ear.position.set(side * 0.132, 0.002, -0.004);
    ear.scale.set(0.55, 1.12, 0.82);

    const sock = addMesh(
      headGroup,
      new THREE.SphereGeometry(0.024, 16, 12),
      eyeWhiteMat,
    );
    sock.position.set(side * 0.050, 0.030, 0.134);
    sock.scale.set(1.08, 0.66, 0.44);

    const iris = addMesh(
      headGroup,
      new THREE.SphereGeometry(0.0120, 14, 10),
      irisMat,
    );
    iris.position.set(side * 0.050, 0.029, 0.145);

    const pupil = addMesh(
      headGroup,
      new THREE.SphereGeometry(0.0054, 12, 8),
      darkMat,
    );
    pupil.position.set(side * 0.050, 0.029, 0.154);

    const brow = addMesh(
      headGroup,
      new THREE.CapsuleGeometry(0.0065, 0.040, 4, 8),
      hairMat,
    );
    brow.position.set(side * 0.052, 0.069, 0.143);
    brow.rotation.z = Math.PI / 2 + side * 0.10;
    brow.rotation.y = side * -0.10;
  }

  const noseBridge = addMesh(
    headGroup,
    new THREE.CylinderGeometry(0.0125, 0.020, 0.060, 16),
    skinMat,
  );
  noseBridge.position.set(0, 0.004, 0.146);

  const noseTip = addMesh(
    headGroup,
    new THREE.SphereGeometry(0.020, 16, 12),
    skinMat,
  );
  noseTip.position.set(0, -0.035, 0.158);
  noseTip.scale.set(0.95, 0.9, 1.12);

  const mouth = addMesh(
    headGroup,
    new THREE.CapsuleGeometry(0.0065, 0.036, 4, 8),
    lipMat,
  );
  mouth.position.set(0, -0.070, 0.137);
  mouth.rotation.z = Math.PI / 2;
  mouth.scale.z = 0.55;

  // Combed hair cap with a soft swept quiff.
  const hairCap = addMesh(
    headGroup,
    new THREE.SphereGeometry(0.150, 40, 24, 0, TAU, 0, Math.PI * 0.42),
    hairMat,
  );
  hairCap.position.set(0, 0.046, -0.006);
  hairCap.scale.set(0.92, 1.10, 0.97);

  const quiffGeometry = new THREE.SphereGeometry(0.052, 20, 14);
  const quiffs = [
    [-0.050, 0.143, 0.052, 1.0, 0.62, 0.78],
    [0.008, 0.152, 0.058, 1.15, 0.58, 0.74],
    [0.060, 0.139, 0.034, 0.98, 0.60, 0.74],
    [-0.088, 0.122, 0.020, 0.85, 0.70, 0.70],
  ];
  for (const [x, y, z, sx, sy, sz] of quiffs) {
    const quiff = addMesh(headGroup, quiffGeometry, hairMat);
    quiff.position.set(x, y, z);
    quiff.scale.set(sx, sy, sz);
    quiff.rotation.x = -0.28;
  }

  for (const side of [-1, 1]) {
    const sideburn = addMesh(
      headGroup,
      new THREE.CapsuleGeometry(0.012, 0.034, 4, 8),
      hairMat,
    );
    sideburn.position.set(side * 0.124, 0.022, 0.018);
    sideburn.rotation.z = side * 0.10;
  }

  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.378, 1.275, 0.0);
    group.add(shoulder);

    const shoulderCap = addMesh(
      shoulder,
      new THREE.SphereGeometry(0.092, 20, 16),
      suitMat,
    );
    shoulderCap.scale.set(1.05, 0.82, 0.95);

    const upper = addMesh(
      shoulder,
      new THREE.CylinderGeometry(0.087, 0.071, 0.285, 20),
      suitMat,
    );
    upper.position.y = -0.155;

    const elbow = new THREE.Group();
    elbow.position.y = -0.325;
    shoulder.add(elbow);

    const elbowCap = addMesh(
      elbow,
      new THREE.SphereGeometry(0.072, 18, 14),
      suitMat,
    );
    elbowCap.scale.set(1.0, 0.9, 0.95);

    const forearm = addMesh(
      elbow,
      new THREE.CylinderGeometry(0.070, 0.050, 0.270, 20),
      suitMat,
    );
    forearm.position.y = -0.145;

    const cuff = addMesh(
      elbow,
      new THREE.CylinderGeometry(0.057, 0.055, 0.050, 20),
      shirtMat,
    );
    cuff.position.y = -0.292;

    const hand = createHand(side, false, handMat);
    hand.position.y = -0.342;
    elbow.add(hand);

    return { shoulder, elbow, hand, side };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Right hand fingers curl slightly around the prop ball.
  for (const child of rightArm.hand.children) {
    if (child.geometry && child.geometry.type === 'CapsuleGeometry') {
      child.rotation.x = -0.42;
    }
  }

  const ballProp = addMesh(
    rightArm.hand,
    new THREE.SphereGeometry(0.080, 24, 18),
    ballMat,
  );
  ballProp.position.set(0, -0.090, 0.050);
  ballProp.visible = false;

  // Relaxed idle pose: arms hang naturally with a small bend at the elbows.
  leftArm.shoulder.rotation.set(-0.22, 0, -0.10);
  leftArm.elbow.rotation.x = -0.42;
  rightArm.shoulder.rotation.set(-0.28, 0, 0.12);
  rightArm.elbow.rotation.x = -0.56;

  group.position.set(0.95, -1.10, -3.55);
  group.rotation.y = -0.24;
  group.scale.setScalar(1.26);

  return { group, leftArm, rightArm, ballProp, head, torso };
}
