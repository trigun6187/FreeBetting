import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

const ARM_PIVOT = new THREE.Vector3(0.202, 0.545, -0.015);
const HAND_LOCAL = new THREE.Vector3(0.260, -0.135, 0.018);

const VEST_PROFILE = [
  [0.02, 0.196, 0.162, -0.006],
  [0.10, 0.191, 0.151, -0.006],
  [0.20, 0.174, 0.149, 0.015],
  [0.30, 0.201, 0.155, -0.005],
  [0.40, 0.206, 0.157, -0.026],
  [0.46, 0.202, 0.154, -0.034],
  [0.51, 0.196, 0.143, -0.044],
  [0.55, 0.184, 0.128, -0.052],
];

function vestAt(y) {
  if (y <= VEST_PROFILE[0][0]) return VEST_PROFILE[0].slice(1);
  const last = VEST_PROFILE[VEST_PROFILE.length - 1];
  if (y >= last[0]) return last.slice(1);
  for (let i = 1; i < VEST_PROFILE.length; i += 1) {
    const a = VEST_PROFILE[i - 1];
    const b = VEST_PROFILE[i];
    if (y <= b[0]) {
      const k = (y - a[0]) / (b[0] - a[0]);
      return [
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k,
        a[3] + (b[3] - a[3]) * k,
      ];
    }
  }
  return last.slice(1);
}

function vestFrontZ(y) {
  const [, rz, cz] = vestAt(y);
  return cz + rz;
}

function makeVestGeometry() {
  const segments = 44;
  const positions = [];
  const indices = [];
  const rows = VEST_PROFILE.length;
  for (let row = 0; row < rows; row += 1) {
    const [y, rx, rz, cz] = VEST_PROFILE[row];
    for (let s = 0; s < segments; s += 1) {
      const a = (s / segments) * Math.PI * 2;
      positions.push(
        Math.cos(a) * rx,
        y,
        cz + Math.sin(a) * rz * 1.05,
      );
    }
  }
  for (let row = 0; row < rows - 1; row += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = row * segments + s;
      const b = row * segments + ((s + 1) % segments);
      const c = (row + 1) * segments + s;
      const d = (row + 1) * segments + ((s + 1) % segments);
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addCasinoVest(model) {
  const vestMat = new THREE.MeshPhysicalMaterial({
    color: 0x222630,
    roughness: 0.4,
    metalness: 0.07,
    sheen: 0.4,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0x66686e),
    side: THREE.DoubleSide,
  });
  const satinMat = new THREE.MeshStandardMaterial({
    color: 0x5c1822,
    roughness: 0.2,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xf0ece1,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc79a48,
    roughness: 0.3,
    metalness: 0.86,
    envMapIntensity: 1.1,
  });

  const vest = new THREE.Mesh(makeVestGeometry(), vestMat);
  vest.castShadow = true;
  vest.receiveShadow = true;
  model.add(vest);

  function bendToVest(geometry, offset = 0.004) {
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      pos.setZ(i, vestFrontZ(pos.getY(i)) + offset);
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    return geometry;
  }

  const shirtV = new THREE.Shape();
  shirtV.moveTo(-0.075, 0.55);
  shirtV.lineTo(0.075, 0.55);
  shirtV.lineTo(0.024, 0.32);
  shirtV.lineTo(-0.024, 0.32);
  shirtV.closePath();
  const shirtFront = new THREE.Mesh(
    bendToVest(new THREE.ShapeGeometry(shirtV), 0.012),
    shirtMat,
  );
  shirtFront.castShadow = false;
  model.add(shirtFront);

  for (const side of [-1, 1]) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0.112, 0.060);
    wingShape.lineTo(0.108, -0.058);
    wingShape.closePath();
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), satinMat);
    wing.position.set(side * 0.004, 0.545, vestFrontZ(0.545) + 0.028);
    wing.scale.x = side;
    wing.castShadow = false;
    model.add(wing);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), satinMat);
  knot.position.set(0, 0.545, vestFrontZ(0.545) + 0.032);
  knot.scale.z = 0.52;
  knot.castShadow = true;
  model.add(knot);

  for (const y of [0.285, 0.205, 0.125]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 10), goldMat);
    button.position.set(0, y, vestFrontZ(y) + 0.006);
    button.scale.z = 0.4;
    model.add(button);
  }

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.026, 0.009), goldMat);
  badge.position.set(0.095, 0.405, vestFrontZ(0.405) + 0.007);
  badge.castShadow = false;
  model.add(badge);
}

function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createRealDealer() {
  const group = new THREE.Group();
  group.position.set(1.0, -0.45, -3.55);
  group.rotation.y = -0.24;
  group.scale.setScalar(1.95);

  const ballMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    roughness: 0.14,
    metalness: 0.06,
  });
  const ballProp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 18), ballMaterial);
  ballProp.castShadow = true;
  ballProp.visible = false;
  ballProp.position.copy(HAND_LOCAL);
  group.add(ballProp);

  let mesh = null;
  let basePositions = null;
  let baseNormals = null;
  let armVertices = null;
  let currentQuat = new THREE.Quaternion();
  let lastShoulderX = null;
  let lastShoulderOut = null;

  function setPoseForMesh() {
    if (!mesh || !armVertices) return;
    const positions = mesh.geometry.attributes.position;
    const normals = mesh.geometry.attributes.normal;
    const posArray = positions.array;
    const normArray = normals.array;
    const q = currentQuat;
    const qx = q.x;
    const qy = q.y;
    const qz = q.z;
    const qw = q.w;
    const px = ARM_PIVOT.x;
    const py = ARM_PIVOT.y;
    const pz = ARM_PIVOT.z;

    const rotateVector = (x, y, z, out) => {
      const ix = qw * x + qy * z - qz * y;
      const iy = qw * y + qz * x - qx * z;
      const iz = qw * z + qx * y - qy * x;
      const iw = -qx * x - qy * y - qz * z;
      out[0] = ix * qw + iw * -qx + iy * -qz - iz * -qy;
      out[1] = iy * qw + iw * -qy + iz * -qx - ix * -qz;
      out[2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    };

    const rotated = [0, 0, 0];
    for (let k = 0; k < armVertices.length; k += 1) {
      const entry = armVertices[k];
      const i = entry.index;
      const weight = entry.weight;
      const i3 = i * 3;

      const vx = basePositions[i3] - px;
      const vy = basePositions[i3 + 1] - py;
      const vz = basePositions[i3 + 2] - pz;
      rotateVector(vx, vy, vz, rotated);

      posArray[i3] = basePositions[i3] + (rotated[0] - vx) * weight;
      posArray[i3 + 1] = basePositions[i3 + 1] + (rotated[1] - vy) * weight;
      posArray[i3 + 2] = basePositions[i3 + 2] + (rotated[2] - vz) * weight;

      const nx = baseNormals[i3];
      const ny = baseNormals[i3 + 1];
      const nz = baseNormals[i3 + 2];
      rotateVector(nx, ny, nz, rotated);
      let bx = nx + (rotated[0] - nx) * weight;
      let by = ny + (rotated[1] - ny) * weight;
      let bz = nz + (rotated[2] - nz) * weight;
      const len = Math.hypot(bx, by, bz) || 1;
      normArray[i3] = bx / len;
      normArray[i3 + 1] = by / len;
      normArray[i3 + 2] = bz / len;
    }

    positions.needsUpdate = true;
    normals.needsUpdate = true;

    const hx = HAND_LOCAL.x - px;
    const hy = HAND_LOCAL.y - py;
    const hz = HAND_LOCAL.z - pz;
    rotateVector(hx, hy, hz, rotated);
    ballProp.position.set(
      px + rotated[0],
      py + rotated[1],
      pz + rotated[2],
    );
  }

  function setArmPose(shoulderX, shoulderOut) {
    if (lastShoulderX === shoulderX && lastShoulderOut === shoulderOut) return;
    lastShoulderX = shoulderX;
    lastShoulderOut = shoulderOut;
    currentQuat.setFromEuler(new THREE.Euler(shoulderX, 0, shoulderOut, 'XYZ'));
    setPoseForMesh();
  }

  const loader = new GLTFLoader();
  const loaded = new Promise((resolve, reject) => {
    loader.load(
      new URL('./assets/dealer/croupier.glb', import.meta.url).href,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          object.frustumCulled = false;
          if (object.material) {
            object.material.envMapIntensity = 1.15;
            if ('roughness' in object.material) {
              object.material.roughness = Math.min(1, object.material.roughness * 1.05 + 0.05);
            }
          }
          mesh = object;
        });
        if (!mesh) {
          reject(new Error('Dealer model has no mesh.'));
          return;
        }

        const geometry = mesh.geometry;
        const position = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        basePositions = new Float32Array(position.array);
        baseNormals = new Float32Array(normal.array);

        armVertices = [];
        for (let i = 0; i < position.count; i += 1) {
          const x = basePositions[i * 3];
          const y = basePositions[i * 3 + 1];
          const sideWeight = smoothstep(0.195, 0.232, x);
          if (sideWeight <= 0) continue;
          const verticalWeight = smoothstep(-0.23, -0.14, y)
            * (1 - smoothstep(0.57, 0.64, y));
          const weight = sideWeight * verticalWeight;
          if (weight > 0.002) {
            armVertices.push({ index: i, weight });
          }
        }

        model.add(ballProp);
        addCasinoVest(model);
        group.add(model);
        setPoseForMesh();
        resolve();
      },
      undefined,
      reject,
    );
  });

  return {
    group,
    ballProp,
    loaded,
    setArmPose,
    baseY: -0.45,
  };
}
