import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

const ARM_PIVOT = new THREE.Vector3(0.202, 0.545, -0.015);
const HAND_LOCAL = new THREE.Vector3(0.260, -0.135, 0.018);
const IDENTITY = new THREE.Quaternion();

function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createRealDealer() {
  const group = new THREE.Group();
  group.position.set(1.0, -0.35, -3.55);
  group.rotation.y = -0.24;
  group.scale.setScalar(1.55);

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
  let currentQuat = IDENTITY.clone();

  function setPoseForMesh(quaternion) {
    if (!mesh || !armVertices) return;
    currentQuat.copy(quaternion);
    const positions = mesh.geometry.attributes.position;
    const normals = mesh.geometry.attributes.normal;
    const posArray = positions.array;
    const normArray = normals.array;
    const q = quaternion;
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
    const quaternion = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(shoulderX, 0, shoulderOut, 'XYZ'),
    );
    setPoseForMesh(quaternion);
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
        group.add(model);
        setPoseForMesh(currentQuat);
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
    baseY: -0.35,
  };
}
