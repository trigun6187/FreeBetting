import * as THREE from './vendor/three.module.min.js';
import { DEFAULT_WHEEL_OMEGA, simulateThrow } from './physics.js';

// The actual clockwise pocket order on an American double-zero wheel.
export const WHEEL_NUMBERS = [
  '0', '28', '9', '26', '30', '11', '7', '20', '32', '17', '5', '22', '34',
  '15', '3', '24', '36', '13', '1', '00', '27', '10', '25', '29', '12', '8',
  '19', '31', '18', '6', '21', '33', '16', '4', '23', '35', '14', '2',
];

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const TAU = Math.PI * 2;
const POCKET_STEP = TAU / WHEEL_NUMBERS.length;
const POCKET_INNER = 0.88;
const POCKET_OUTER = 1.5;
const BALL_TRACK_RADIUS = 1.75;
const BALL_REST_RADIUS = 1.16;
const BALL_REST_Y = 0.256;

export function colorForNumber(value) {
  if (String(value) === '0' || String(value) === '00') return 'green';
  return RED_NUMBERS.has(Number(value)) ? 'red' : 'black';
}

function canvasTexture(canvas, repeatX = 1, repeatY = 1) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  return texture;
}

function makeWoodTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#241008');
  base.addColorStop(0.45, '#4a250f');
  base.addColorStop(0.7, '#2b140a');
  base.addColorStop(1, '#160a06');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i += 1) {
    const y = (i / 160) * size + Math.sin(i * 0.7) * 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) {
      ctx.lineTo(x, y + Math.sin(x * 0.025 + i * 0.8) * 6);
    }
    ctx.strokeStyle = i % 3 === 0
      ? 'rgba(255, 203, 120, 0.055)'
      : 'rgba(0, 0, 0, 0.13)';
    ctx.lineWidth = 1 + (i % 4);
    ctx.stroke();
  }
  return canvasTexture(canvas, 3, 3);
}

function makeFeltTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(128, 128, 10, 128, 128, 150);
  glow.addColorStop(0, '#145a43');
  glow.addColorStop(0.55, '#0c3a2c');
  glow.addColorStop(1, '#07251c');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i += 1) {
    const alpha = Math.random() * 0.035;
    ctx.fillStyle = Math.random() > 0.5
      ? `rgba(255,255,255,${alpha})`
      : `rgba(0,0,0,${alpha * 1.6})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
  }
  return canvasTexture(canvas, 3, 3);
}

function makeEnvironmentTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#040605');
  sky.addColorStop(0.32, '#0d0d0b');
  sky.addColorStop(0.55, '#261b10');
  sky.addColorStop(0.75, '#100d0a');
  sky.addColorStop(1, '#020303');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  const lights = [
    [190, 146, 150, 'rgba(255, 221, 164, 0.85)'],
    [490, 104, 190, 'rgba(255, 239, 204, 0.75)'],
    [770, 160, 130, 'rgba(255, 190, 112, 0.7)'],
    [930, 260, 120, 'rgba(190, 44, 40, 0.3)'],
    [300, 360, 180, 'rgba(90, 38, 26, 0.35)'],
  ];
  for (const [x, y, r, color] of lights) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 90; i += 1) {
    const x = Math.random() * 1024;
    const y = 90 + Math.random() * 210;
    const r = 0.6 + Math.random() * 2.2;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,245,210,0.75)');
    g.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255, 212, 128, 0.8)');
  g.addColorStop(0.22, 'rgba(255, 173, 70, 0.32)');
  g.addColorStop(0.55, 'rgba(255, 143, 40, 0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function makeShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.86)');
  g.addColorStop(0.62, 'rgba(0,0,0,0.48)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function makeNumberTexture(label) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 320);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = label.length > 1
    ? '700 176px Georgia, serif'
    : '700 212px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#f6ead4';
  ctx.fillText(label, 256, 170);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeCenterTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
  g.addColorStop(0, '#2a1007');
  g.addColorStop(0.6, '#160806');
  g.addColorStop(1, '#080403');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(224, 184, 88, 0.58)';
  for (const r of [214, 180, 142, 96]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, TAU);
    ctx.lineWidth = r === 180 ? 5 : 2;
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-Math.PI / 2);
  ctx.strokeStyle = 'rgba(242, 208, 130, 0.72)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * TAU;
    const r1 = i % 6 === 0 ? 190 : 199;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * 211, Math.sin(a) * 211);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(256, 256);
  ctx.fillStyle = 'rgba(240, 207, 131, 0.88)';
  ctx.font = '600 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const word = 'FREE BETTING';
  const radius = 158;
  for (let i = 0; i < word.length; i += 1) {
    const a = -Math.PI / 2 + (i - (word.length - 1) / 2) * 0.095;
    ctx.save();
    ctx.rotate(a + Math.PI / 2);
    ctx.translate(0, -radius);
    ctx.fillText(word[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
  return new THREE.CanvasTexture(canvas);
}

function makeSectorGeometry(inner, outer, startAngle, endAngle, segments = 10) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = startAngle + (endAngle - startAngle) * (i / segments);
    const c = Math.cos(a);
    const s = Math.sin(a);
    positions.push(inner * c, 0, inner * s);
    positions.push(outer * c, 0, outer * s);
  }
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function makeSlopedRingGeometry(inner, outer, innerY, outerY, segments = 128) {
  const geom = new THREE.RingGeometry(inner, outer, segments, 1);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const k = (r - inner) / (outer - inner);
    pos.setY(i, innerY + (outerY - innerY) * k);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function easeInOutCubic(value) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - ((-2 * value + 2) ** 3) / 2;
}

function easeOutCubic(value) {
  return 1 - (1 - value) ** 3;
}

function createDealer() {
  const group = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x4b1f24, roughness: 0.62, metalness: 0.08 });
  const satinMat = new THREE.MeshStandardMaterial({ color: 0x171017, roughness: 0.32, metalness: 0.16 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xeee8d9, roughness: 0.82 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc18a64, roughness: 0.68 });
  const handMat = new THREE.MeshStandardMaterial({ color: 0x9f6544, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a1c13, roughness: 0.74 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.5 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x6b3b2d, roughness: 0.8 });
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xf5efdf, roughness: 0.16, metalness: 0.08 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd6a24d,
    roughness: 0.28,
    metalness: 0.9,
    envMapIntensity: 1.2,
  });

  function add(mesh, parent = group) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  for (const x of [-0.135, 0.135]) {
    const leg = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.68, 6, 12), suitMat));
    leg.position.set(x, 0.42, 0);
  }

  const torso = add(new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.64, 28), suitMat));
  torso.position.y = 1.01;
  torso.scale.z = 0.78;

  const shirt = add(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.37, 0.025), shirtMat));
  shirt.position.set(0, 1.09, 0.245);

  for (const side of [-1, 1]) {
    const lapel = add(new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.30, 0.022), satinMat));
    lapel.position.set(side * 0.115, 1.12, 0.258);
    lapel.rotation.z = -side * 0.28;
  }

  const wingGeo = new THREE.BoxGeometry(0.105, 0.058, 0.03);
  for (const side of [-1, 1]) {
    const wing = add(new THREE.Mesh(wingGeo, darkMat));
    wing.position.set(side * 0.058, 1.29, 0.263);
    wing.rotation.z = -side * 0.42;
  }
  const knot = add(new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), darkMat));
  knot.position.set(0, 1.29, 0.276);
  knot.scale.z = 0.55;

  const pocketSquare = add(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.035, 0.018), shirtMat));
  pocketSquare.position.set(-0.205, 1.15, 0.247);
  pocketSquare.rotation.z = 0.12;

  for (const y of [0.92, 0.82]) {
    const button = add(new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), goldMat));
    button.position.set(0.015, y, 0.286);
    button.scale.z = 0.45;
  }

  const neck = add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.13, 20), skinMat));
  neck.position.y = 1.40;

  const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.165, 32, 24), skinMat));
  head.position.set(0, 1.585, 0.015);
  head.scale.set(0.92, 1.12, 0.95);

  for (const side of [-1, 1]) {
    const ear = add(new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), skinMat));
    ear.position.set(side * 0.151, 1.58, 0.005);
    ear.scale.z = 0.55;

    const eye = add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), darkMat));
    eye.position.set(side * 0.052, 1.603, 0.151);

    const brow = add(new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.009, 0.012), hairMat));
    brow.position.set(side * 0.052, 1.64, 0.149);
    brow.rotation.z = side * 0.08;
  }

  const nose = add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), skinMat));
  nose.position.set(0, 1.56, 0.166);
  nose.scale.set(0.9, 1.35, 1.15);

  const mouth = add(new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.008, 0.012), lipMat));
  mouth.position.set(0, 1.515, 0.152);

  const hair = add(new THREE.Mesh(
    new THREE.SphereGeometry(0.174, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.43),
    hairMat,
  ));
  hair.position.set(0, 1.605, -0.006);
  hair.rotation.x = -0.16;

  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.365, 1.30, 0.0);
    group.add(shoulder);

    const upper = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 6, 12), suitMat), shoulder);
    upper.position.y = -0.165;

    const elbow = new THREE.Group();
    elbow.position.y = -0.335;
    shoulder.add(elbow);

    const forearm = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.20, 6, 12), suitMat), elbow);
    forearm.position.y = -0.145;

    const cuff = add(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 18), shirtMat), elbow);
    cuff.position.y = -0.292;

    const hand = add(new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 15), handMat), elbow);
    hand.position.y = -0.35;
    hand.scale.set(0.88, 1.16, 0.82);

    return { shoulder, elbow, hand };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const ballProp = new THREE.Mesh(new THREE.SphereGeometry(0.086, 24, 18), ballMat);
  ballProp.position.set(0.02, -0.425, 0.06);
  ballProp.castShadow = true;
  ballProp.visible = false;
  rightArm.elbow.add(ballProp);

  leftArm.shoulder.rotation.set(-0.26, 0, -0.12);
  leftArm.elbow.rotation.x = -0.55;
  rightArm.shoulder.rotation.set(-0.30, 0, 0.12);
  rightArm.elbow.rotation.x = -0.58;

  group.position.set(0.95, -1.08, -3.55);
  group.rotation.y = -0.24;
  group.scale.setScalar(1.30);

  return { group, leftArm, rightArm, ballProp, head, torso };
}

export class RouletteWheel {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.onTick = options.onTick || (() => {});
    this.onDone = options.onDone || (() => {});
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.throwState = null;
    this.dealerThrowStart = null;
    this.wheelOmega = options.wheelOmega ?? DEFAULT_WHEEL_OMEGA;
    this.ballRestLocalAngle = -Math.PI / 2 + POCKET_STEP / 2;
    this.idleTime = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040706);
    this.scene.fog = new THREE.FogExp2(0x040706, 0.028);

    this.camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100);
    this.camera.position.set(0, 4.95, 6.65);
    this.camera.lookAt(0, 0.05, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.buildEnvironment();
    this.buildScene();
    this.bindEvents();
    this.resize();

    this.clock = new THREE.Clock();
    this.lastFrameTime = performance.now();
    this.animate = this.animate.bind(this);
    this.renderer.setAnimationLoop(this.animate);
  }

  buildEnvironment() {
    const envCanvasTexture = makeEnvironmentTexture();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmrem.fromEquirectangular(envCanvasTexture);
    this.scene.environment = envTarget.texture;
    envCanvasTexture.dispose();
    pmrem.dispose();
  }

  buildScene() {
    const scene = this.scene;

    scene.add(new THREE.HemisphereLight(0xffefcf, 0x06120e, 0.95));
    const key = new THREE.DirectionalLight(0xffe2b0, 3.0);
    key.position.set(3.4, 7.5, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.camera.left = -3.2;
    key.shadow.camera.right = 3.2;
    key.shadow.camera.top = 3.2;
    key.shadow.camera.bottom = -3.2;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 20;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const warmFront = new THREE.PointLight(0xffb35c, 14, 10, 2);
    warmFront.position.set(-3.0, 3.0, 3.0);
    scene.add(warmFront);
    const warmBack = new THREE.PointLight(0xff7b32, 10, 9, 2);
    warmBack.position.set(3.2, 2.8, -2.6);
    scene.add(warmBack);
    const wheelLight = new THREE.PointLight(0xffe7bd, 28, 8, 2);
    wheelLight.position.set(0.2, 4.2, 1.4);
    scene.add(wheelLight);
    const dealerLight = new THREE.PointLight(0xffe2ba, 12, 6, 2);
    dealerLight.position.set(0.85, 1.8, -2.35);
    scene.add(dealerLight);
    const dealerRim = new THREE.PointLight(0xffb16b, 16, 6, 2);
    dealerRim.position.set(1.6, 2.5, -4.6);
    scene.add(dealerRim);
    const dealerBackdrop = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture(),
        color: 0xb86128,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    dealerBackdrop.scale.set(4.6, 3.8, 1);
    dealerBackdrop.position.set(0.9, 1.0, -4.4);
    scene.add(dealerBackdrop);

    const woodTexture = makeWoodTexture();
    const feltTexture = makeFeltTexture();

    const tableMaterial = new THREE.MeshStandardMaterial({
      map: woodTexture,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.08,
    });
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(3.35, 3.5, 0.42, 96),
      tableMaterial,
    );
    table.position.y = -0.47;
    table.receiveShadow = true;
    scene.add(table);

    const feltMaterial = new THREE.MeshStandardMaterial({
      map: feltTexture,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    const felt = new THREE.Mesh(new THREE.RingGeometry(1.84, 3.04, 128), feltMaterial);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = -0.25;
    felt.receiveShadow = true;
    scene.add(felt);

    const feltEdge = new THREE.Mesh(
      new THREE.TorusGeometry(3.05, 0.035, 10, 160),
      new THREE.MeshStandardMaterial({
        color: 0xb88932,
        metalness: 0.85,
        roughness: 0.25,
      }),
    );
    feltEdge.rotation.x = Math.PI / 2;
    feltEdge.position.y = -0.244;
    scene.add(feltEdge);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: makeShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.82,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.247;
    scene.add(shadowPlane);

    const gold = new THREE.MeshStandardMaterial({
      color: 0xcf9d40,
      metalness: 0.95,
      roughness: 0.18,
      envMapIntensity: 1.45,
    });
    const goldDark = new THREE.MeshStandardMaterial({
      color: 0x76501f,
      metalness: 0.85,
      roughness: 0.28,
      envMapIntensity: 1.2,
    });

    const outerCasing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.94, 2.02, 0.4, 128, 1, false),
      goldDark,
    );
    outerCasing.position.y = -0.06;
    outerCasing.castShadow = true;
    outerCasing.receiveShadow = true;
    scene.add(outerCasing);

    const outerRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.92, 0.08, 24, 192),
      gold,
    );
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.235;
    outerRim.castShadow = true;
    scene.add(outerRim);

    const upperLip = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.032, 16, 192),
      gold,
    );
    upperLip.rotation.x = Math.PI / 2;
    upperLip.position.y = 0.195;
    scene.add(upperLip);

    // Eight stator deflector diamonds on the lower ball track.
    const deflectorMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4f1e5,
      metalness: 0.72,
      roughness: 0.24,
      emissive: 0x4a4a40,
      emissiveIntensity: 0.55,
      envMapIntensity: 1.6,
    });
    for (let i = 0; i < 8; i += 1) {
      const deflector = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.064, 0),
        deflectorMaterial,
      );
      const angle = i * (Math.PI / 4);
      deflector.position.set(
        Math.cos(angle) * 1.62,
        0.222,
        Math.sin(angle) * 1.62,
      );
      deflector.scale.set(0.85, 1.35, 0.85);
      deflector.rotation.y = angle;
      deflector.castShadow = true;
      scene.add(deflector);
    }

    const trackMat = new THREE.MeshStandardMaterial({
      map: woodTexture,
      color: 0x9a6438,
      roughness: 0.42,
      metalness: 0.05,
    });
    const track = new THREE.Mesh(
      makeSlopedRingGeometry(1.5, 1.84, 0.176, 0.266, 192),
      trackMat,
    );
    track.receiveShadow = true;
    scene.add(track);

    this.wheelGroup = new THREE.Group();
    scene.add(this.wheelGroup);

    const sectorY = 0.176;
    const labelY = 0.19;
    const labelTextures = new Map();
    const labelGeometrySingle = new THREE.PlaneGeometry(0.25, 0.155);
    const labelGeometryDouble = new THREE.PlaneGeometry(0.31, 0.155);

    for (let i = 0; i < WHEEL_NUMBERS.length; i += 1) {
      const label = WHEEL_NUMBERS[i];
      const colorName = colorForNumber(label);
      const start = -Math.PI / 2 + i * POCKET_STEP;
      const end = start + POCKET_STEP;
      const color = colorName === 'red'
        ? 0xa9112b
        : colorName === 'green'
          ? 0x0a6b44
          : 0x151719;

      const sector = new THREE.Mesh(
        makeSectorGeometry(POCKET_INNER, POCKET_OUTER, start, end),
        new THREE.MeshStandardMaterial({
          color,
          roughness: colorName === 'red' ? 0.44 : 0.5,
          metalness: 0.04,
          side: THREE.DoubleSide,
        }),
      );
      sector.position.y = sectorY;
      sector.receiveShadow = true;
      this.wheelGroup.add(sector);

      const dividerAngle = start;
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(POCKET_OUTER - POCKET_INNER, 0.055, 0.024),
        gold,
      );
      divider.position.set(
        Math.cos(dividerAngle) * ((POCKET_INNER + POCKET_OUTER) / 2),
        0.205,
        Math.sin(dividerAngle) * ((POCKET_INNER + POCKET_OUTER) / 2),
      );
      divider.rotation.y = -dividerAngle;
      this.wheelGroup.add(divider);

      let texture = labelTextures.get(label);
      if (!texture) {
        texture = makeNumberTexture(label);
        labelTextures.set(label, texture);
      }
      const labelMesh = new THREE.Mesh(
        label.length > 1 ? labelGeometryDouble : labelGeometrySingle,
        new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const mid = start + POCKET_STEP / 2;
      const labelRadius = 1.11;
      labelMesh.position.set(
        Math.cos(mid) * labelRadius,
        labelY,
        Math.sin(mid) * labelRadius,
      );
      labelMesh.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      labelMesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), -mid - Math.PI / 2);
      labelMesh.renderOrder = 2;
      this.wheelGroup.add(labelMesh);
    }

    const rail = new THREE.Mesh(
      new THREE.TorusGeometry(POCKET_INNER, 0.024, 12, 160),
      gold,
    );
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.185;
    this.wheelGroup.add(rail);

    const line = new THREE.Mesh(
      new THREE.TorusGeometry(POCKET_OUTER, 0.024, 12, 160),
      gold,
    );
    line.rotation.x = Math.PI / 2;
    line.position.y = 0.185;
    this.wheelGroup.add(line);

    const center = new THREE.Mesh(
      new THREE.CircleGeometry(0.88, 96),
      new THREE.MeshStandardMaterial({
        map: makeCenterTexture(),
        roughness: 0.46,
        metalness: 0.35,
      }),
    );
    center.rotation.x = -Math.PI / 2;
    center.position.y = 0.18;
    this.wheelGroup.add(center);

    const centerBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.92, 0.18, 64, 1, true),
      new THREE.MeshStandardMaterial({
        map: woodTexture,
        color: 0xd2a15a,
        roughness: 0.3,
        metalness: 0.22,
        side: THREE.DoubleSide,
        envMapIntensity: 0.9,
      }),
    );
    centerBowl.position.y = 0.27;
    this.wheelGroup.add(centerBowl);

    const bowlRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.024, 12, 128),
      gold,
    );
    bowlRing.rotation.x = Math.PI / 2;
    bowlRing.position.y = 0.19;
    this.wheelGroup.add(bowlRing);

    const bowlTopRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.022, 12, 96),
      gold,
    );
    bowlTopRing.rotation.x = Math.PI / 2;
    bowlTopRing.position.y = 0.36;
    this.wheelGroup.add(bowlTopRing);

    const turretBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, 0.22, 48),
      gold,
    );
    turretBase.position.y = 0.42;
    turretBase.castShadow = true;
    this.wheelGroup.add(turretBase);

    const turretSpindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.055, 0.48, 24),
      gold,
    );
    turretSpindle.position.y = 0.58;
    this.wheelGroup.add(turretSpindle);

    const turretKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 32, 24),
      gold,
    );
    turretKnob.position.y = 0.84;
    turretKnob.castShadow = true;
    this.wheelGroup.add(turretKnob);

    const ballMaterial = new THREE.MeshStandardMaterial({
      color: 0xf5efdf,
      roughness: 0.16,
      metalness: 0.08,
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.082, 32, 24), ballMaterial);
    this.ball.castShadow = true;
    this.ball.position.set(
      Math.cos(-Math.PI / 2 + POCKET_STEP / 2) * BALL_REST_RADIUS,
      BALL_REST_Y,
      Math.sin(-Math.PI / 2 + POCKET_STEP / 2) * BALL_REST_RADIUS,
    );
    scene.add(this.ball);

    this.dealer = createDealer();
    scene.add(this.dealer.group);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture(),
        color: 0xffb85a,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.scale.set(7.5, 7.5, 1);
    glow.position.set(0, 0.65, -0.7);
    scene.add(glow);
    this.glow = glow;
  }

  bindEvents() {
    this._onResize = () => this.resize();
    this._observer = new ResizeObserver(this._onResize);
    this._observer.observe(this.canvas);
    window.addEventListener('resize', this._onResize);

    this._onPointerMove = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointer.tx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.ty = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    };
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  resize() {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  throwBall(options = {}) {
    if (this.throwState) {
      return Promise.reject(new Error('Ball is already in play.'));
    }
    const reducedMotion = options.reducedMotion ?? this.reducedMotion;
    const releaseDelay = reducedMotion ? 0 : 0.42;
    this.dealerReleaseDelay = releaseDelay;
    const startRotation = this.wheelGroup.rotation.y;
    const trajectory = simulateThrow({
      startWheelRotation: startRotation + this.wheelOmega * releaseDelay,
      wheelOmega: this.wheelOmega,
      reducedMotion,
      trackRadius: BALL_TRACK_RADIUS,
      restRadius: BALL_REST_RADIUS,
      rng: options.rng,
    });
    const result = WHEEL_NUMBERS[trajectory.finalIndex];
    const startTime = performance.now();
    this.dealerThrowStart = startTime;
    if (this.dealer) this.dealer.ballProp.visible = true;
    this.ball.visible = releaseDelay === 0;
    return new Promise((resolve, reject) => {
      this.throwState = {
        trajectory,
        result,
        startTime,
        releaseDelay,
        launched: false,
        onLaunch: options.onLaunch,
        durationSeconds: trajectory.duration,
        startRotation,
        eventIndex: 0,
        resolve,
        reject,
      };
    });
  }

  updateThrow(now, delta) {
    const state = this.throwState;
    if (!state) return;
    const rawElapsed = (now - state.startTime) / 1000;
    const releaseDelay = state.releaseDelay || 0;
    const wheelRotation = state.startRotation + this.wheelOmega * rawElapsed;
    this.wheelGroup.rotation.y = wheelRotation;

    if (rawElapsed < releaseDelay) {
      this.ball.visible = false;
      return;
    }
    if (!state.launched) {
      state.launched = true;
      this.ball.visible = true;
      if (this.dealer) this.dealer.ballProp.visible = false;
      if (typeof state.onLaunch === 'function') {
        state.onLaunch(state.durationSeconds);
      }
    }

    const elapsed = rawElapsed - releaseDelay;
    const t = Math.min(elapsed, state.durationSeconds);
    const sample = state.trajectory.sampleAt(t);
    if (sample) {
      while (
        state.eventIndex < state.trajectory.events.length
        && state.trajectory.events[state.eventIndex].t <= t
      ) {
        const event = state.trajectory.events[state.eventIndex];
        this.onTick(event.intensity, event.kind);
        state.eventIndex += 1;
      }
      this.ball.position.set(
        Math.cos(sample.theta) * sample.r,
        BALL_REST_Y + (sample.height ?? 0),
        Math.sin(sample.theta) * sample.r,
      );
      this.ball.rotation.x = sample.theta * 2.4;
      this.ball.rotation.z = sample.theta * 1.6;
    }

    if (elapsed >= state.durationSeconds) {
      this.ballRestLocalAngle = -Math.PI / 2
        + state.trajectory.finalIndex * POCKET_STEP
        + POCKET_STEP / 2;
      const worldAngle = this.ballRestLocalAngle - wheelRotation;
      this.ball.position.set(
        Math.cos(worldAngle) * BALL_REST_RADIUS,
        BALL_REST_Y,
        Math.sin(worldAngle) * BALL_REST_RADIUS,
      );
      this.throwState = null;
      this.onDone(state.result);
      state.resolve(state.result);
    }
  }

  updateDealer(now) {
    const dealer = this.dealer;
    if (!dealer) return;
    const restShoulder = -0.30;
    const restElbow = -0.58;
    const restOut = 0.12;

    if (this.dealerThrowStart === null) {
      dealer.rightArm.shoulder.rotation.x = restShoulder;
      dealer.rightArm.shoulder.rotation.z = restOut;
      dealer.rightArm.elbow.rotation.x = restElbow;
      return;
    }

    const d = Math.max(0, (now - this.dealerThrowStart) / 1000);
    const release = this.dealerReleaseDelay || 0;
    let shoulderX;
    let shoulderOut;
    let elbowX;

    if (d < release) {
      const k = easeInOutCubic(Math.min(1, d / Math.max(0.05, release)));
      shoulderX = restShoulder + (-0.42 - restShoulder) * k;
      shoulderOut = restOut + (2.55 - restOut) * k;
      elbowX = restElbow + (-1.50 - restElbow) * k;
    } else if (d < release + 0.30) {
      const k = easeOutCubic((d - release) / 0.30);
      shoulderX = -0.42 + (-1.00 + 0.42) * k;
      shoulderOut = 2.55 + (-0.75 - 2.55) * k;
      elbowX = -1.50 + (-0.10 + 1.50) * k;
    } else {
      const k = easeInOutCubic(Math.min(1, (d - release - 0.30) / 0.65));
      shoulderX = -1.00 + (restShoulder + 1.00) * k;
      shoulderOut = -0.75 + (restOut + 0.75) * k;
      elbowX = -0.10 + (restElbow + 0.10) * k;
    }

    dealer.rightArm.shoulder.rotation.x = shoulderX;
    dealer.rightArm.shoulder.rotation.z = shoulderOut;
    dealer.rightArm.elbow.rotation.x = elbowX;

    if (d > release + 1.45) {
      dealer.ballProp.visible = false;
      this.dealerThrowStart = null;
      dealer.rightArm.shoulder.rotation.x = restShoulder;
      dealer.rightArm.shoulder.rotation.z = restOut;
      dealer.rightArm.elbow.rotation.x = restElbow;
    } else {
      dealer.group.position.y = -1.08 + Math.sin(this.idleTime * 1.2) * 0.004;
    }
  }

  animate(now) {
    let delta = (now - this.lastFrameTime) / 1000;
    if (!Number.isFinite(delta) || delta <= 0) delta = 0;
    this.lastFrameTime = now;
    this.idleTime += delta;
    if (this.throwState) {
      this.updateThrow(now, delta);
    } else {
      this.wheelGroup.rotation.y += this.wheelOmega * delta;
      if (this.ballRestLocalAngle !== null) {
        const worldAngle = this.ballRestLocalAngle - this.wheelGroup.rotation.y;
        this.ball.position.set(
          Math.cos(worldAngle) * BALL_REST_RADIUS,
          BALL_REST_Y,
          Math.sin(worldAngle) * BALL_REST_RADIUS,
        );
      }
    }

    const elapsed = this.idleTime;
    this.updateDealer(now);

    if (!this.reducedMotion) {
      this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.035;
      this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.035;
      const camX = Math.sin(elapsed * 0.17) * 0.10 + this.pointer.x * 0.22;
      const camY = 4.95 - this.pointer.y * 0.13 + Math.sin(elapsed * 0.22) * 0.035;
      const camZ = 6.65 + Math.cos(elapsed * 0.13) * 0.09;
      this.camera.position.x += (camX - this.camera.position.x) * 0.025;
      this.camera.position.y += (camY - this.camera.position.y) * 0.025;
      this.camera.position.z += (camZ - this.camera.position.z) * 0.025;
      this.camera.lookAt(0, 0.03, 0);
      if (this.glow) {
        this.glow.material.opacity = 0.19 + Math.sin(elapsed * 0.8) * 0.035;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
