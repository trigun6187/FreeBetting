import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

export function createRealDealer() {
  const group = new THREE.Group();
  group.position.set(1.0, -2.2, -3.55);
  group.rotation.y = Math.PI - 0.24;
  group.scale.setScalar(2.1);

  const ballMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    roughness: 0.14,
    metalness: 0.06,
  });
  const ballProp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 18), ballMaterial);
  ballProp.castShadow = true;
  ballProp.visible = false;
  group.add(ballProp);

  let model = null;
  let leftUpperArm = null;
  let leftHand = null;
  let leftFinger = null;

  function applyPose(shoulderX, shoulderOut) {
    if (!leftUpperArm) return;
    leftUpperArm.rotation.x = 0;
    leftUpperArm.rotation.y = shoulderX;
    leftUpperArm.rotation.z = shoulderOut;
    model.updateMatrixWorld(true);
    if (leftHand) {
      const handWorld = new THREE.Vector3();
      leftHand.getWorldPosition(handWorld);
      if (leftFinger) {
        const fingerWorld = new THREE.Vector3();
        leftFinger.getWorldPosition(fingerWorld);
        handWorld.lerp(fingerWorld, 0.45);
      }
      group.worldToLocal(handWorld);
      ballProp.position.copy(handWorld);
    }
  }

  function setArmPose(shoulderX, shoulderOut) {
    applyPose(shoulderX, shoulderOut);
  }

  const loader = new GLTFLoader();
  const loaded = new Promise((resolve, reject) => {
    loader.load(
      new URL('./assets/dealer/bm03_small.vrm', import.meta.url).href,
      (gltf) => {
        model = gltf.scene;
        model.traverse((object) => {
          if (!object.isMesh) return;
          object.castShadow = true;
          object.receiveShadow = true;
          object.frustumCulled = false;
          if (object.material) {
            object.material.envMapIntensity = 0.85;
            if ('roughness' in object.material) {
              object.material.roughness = Math.min(1, object.material.roughness * 1.04 + 0.06);
            }
            if ('metalness' in object.material) {
              object.material.metalness = Math.min(object.material.metalness, 0.08);
            }
            if (object.material.map) {
              object.material.map.anisotropy = 8;
            }
          }
        });

        const rightUpperArm = model.getObjectByName('Bip01_R_UpperArm');
        leftUpperArm = model.getObjectByName('Bip01_L_UpperArm');
        leftHand = model.getObjectByName('Bip01_L_Hand');
        leftFinger = model.getObjectByName('Bip01_L_Finger1');
        if (!rightUpperArm || !leftUpperArm || !leftHand) {
          reject(new Error('Dealer rig is missing arm bones.'));
          return;
        }
        rightUpperArm.rotation.z = -1.28;

        group.add(model);
        applyPose(0, 1.28);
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
    baseY: -2.2,
  };
}
