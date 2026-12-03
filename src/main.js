import * as THREE from '../vendor/three.module.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { RGBELoader } from '../vendor/addons/loaders/RGBELoader.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

/* ---------------------------------- setup --------------------------------- */

const canvas = document.getElementById('c');
const fadeEl = document.getElementById('fade');
const hintEl = document.getElementById('hint');
const enterEl = document.getElementById('enter');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 9000);
camera.rotation.order = 'YXZ';

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) {
    composer.setSize(window.innerWidth, window.innerHeight);
    bloomPass.setSize(window.innerWidth, window.innerHeight);
  }
});

/* --------------------------------- palette -------------------------------- */

/* 主页主题 */
const STYLES = {
  classic: {
    skyTop: '#ffffff', skyHorizon: '#a9b0b6',
    sky: 0xa9b0b6, fog: 0xa9b0b6, fogDensity: 0.0019,
    stone: 0xf6f5f1, stone2: 0xecebe5, stone3: 0xe0dfd8,
    edge: 0x8b8b84, edgeOpacity: 0.26,
    hemiSky: 0xffffff, hemiGround: 0xf2f2ee, hemi: 0.72,
    keyColor: 0xffffff, keyIntensity: 2.6,
    fillColor: 0xeef2f4, fillIntensity: 0.18,
    vista: 0xe2e6e8,
    rough: 0.9, metal: 0.05, env: 0.35, bloom: [0.28, 0.6, 0.93],
  },
  soft: {
    skyTop: '#b3d2ec', skyHorizon: '#e2eef8',
    sky: 0xe2eef8, fog: 0xe2eef8, fogDensity: 0.0013,
    stone: 0xf0f5f9, stone2: 0xe6eef4, stone3: 0xd9e5ee,
    edge: 0xb4c7d8, edgeOpacity: 0.22,
    hemiSky: 0xffffff, hemiGround: 0xedf5fb, hemi: 0.95,
    keyColor: 0xffffff, keyIntensity: 0.85,
    fillColor: 0xd9ecfb, fillIntensity: 0.42,
    vista: 0xf7fafd,
    rough: 0.8, metal: 0.04, env: 0.28, bloom: [0.16, 0.8, 0.97],
  },
  dark: {
    skyTop: '#04070b', skyHorizon: '#0d151d',
    sky: 0x0d151d, fog: 0x0d151d, fogDensity: 0.0023,
    stone: 0x3b4552, stone2: 0x2d3641, stone3: 0x232b34,
    edge: 0x6fd4ff, edgeOpacity: 0.5,
    hemiSky: 0x8ec8ff, hemiGround: 0x070b10, hemi: 0.42,
    keyColor: 0xcfe9ff, keyIntensity: 1.0,
    fillColor: 0x2a6f9e, fillIntensity: 0.5,
    vista: 0x1b232c,
    rough: 0.28, metal: 0.72, env: 1.1, bloom: [0.62, 0.45, 0.86],
  },
  dreamcore: {
    skyTop: '#a9cae6', skyHorizon: '#dfe9dd',
    sky: 0xcfe0ee, fog: 0xcfe0ee, fogDensity: 0.00045,
    stone: 0xf2f4f0, stone2: 0xe8ece6, stone3: 0xdce2d9,
    edge: 0xb3bfb0, edgeOpacity: 0.055,
    hemiSky: 0xdcecff, hemiGround: 0xdfe8d8, hemi: 0.45,
    keyColor: 0xfff4e2, keyIntensity: 1.35,
    fillColor: 0xcfe0ef, fillIntensity: 0.2,
    vista: 0xeef2ec,
    rough: 0.85, metal: 0.03, env: 0.55, bloom: [0.16, 0.7, 0.92],
  },
  glitch: {
    skyTop: '#f7f7f7', skyHorizon: '#d8d8d8',
    sky: 0xd8d8d8, fog: 0xd8d8d8, fogDensity: 0.0017,
    stone: 0xefefef, stone2: 0xe4e4e4, stone3: 0xd5d5d5,
    edge: 0x141414, edgeOpacity: 0.62,
    hemiSky: 0xffffff, hemiGround: 0xededed, hemi: 1.2,
    keyColor: 0xffffff, keyIntensity: 2.0,
    fillColor: 0xffffff, fillIntensity: 0.2,
    vista: 0xebebeb,
    rough: 0.92, metal: 0.0, env: 0.3, bloom: [0.12, 0.4, 0.96],
  },
};

let currentStyle = 'soft';

/* 真实 HDR 环境 */
let hdrTex = null;
let hdrEnv = null;
let hdrReady = false;


/* 真实植物资产（Poly Haven，CC0） */
const plantProtos = [];
let plantReady = 0;

const PLANT_FILES = [
  '/assets/models/fern_02/fern_02_1k.gltf',
  '/assets/models/nettle_plant/nettle_plant_1k.gltf',
  '/assets/models/weed_plant_02/weed_plant_02_1k.gltf',
  '/assets/models/flower_gazania/flower_gazania_1k.gltf',
];

const gltfLoader = new GLTFLoader();
PLANT_FILES.forEach((url, idx) => {
  gltfLoader.load(url, (gltf) => {
    const root = gltf.scene;
    const box = new THREE.Box3().setFromObject(root);
    const baseY = box.min.y;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    plantProtos[idx] = { root, baseY };
    plantReady++;
    if (plantReady === PLANT_FILES.length && currentStyle === 'dreamcore') {
      applyStyle('dreamcore');
    }
  }, undefined, (e) => {
    console.warn('植物加载失败', url, e);
  });
});

const rgbeLoader = new RGBELoader();
function loadHDR(paths) {
  const path = paths.shift();
  if (!path) return;
  rgbeLoader.load(path, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    hdrTex = tex;
    const pm = new THREE.PMREMGenerator(renderer);
    pm.compileEquirectangularShader();
    hdrEnv = pm.fromEquirectangular(tex).texture;
    pm.dispose();
    hdrReady = true;
    if (currentStyle === 'dreamcore') applyStyle('dreamcore');
  }, undefined, () => {
    console.warn('HDR 加载失败，尝试下一张', path);
    loadHDR(paths);
  });
}
loadHDR(['/assets/hdr/sky_4k.hdr', '/assets/hdr/sky_1k.hdr']);
let PAL = { ...STYLES.soft };

const START = { x: 0, y: 92, z: 92 };
const GATE = { x: 0, z: -470, w: 520, h: 372, d: 300 };
const HALL = { z: -1000, w: 380, h: 200, d: 380 };

/* --------------------------------- helpers -------------------------------- */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(draw, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* 立面纹理 */
function makeFacadeTexture(kind) {
  return canvasTexture((g, w) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, w);

    if (kind === 'v' || kind === 'g') {
      for (let x = 0; x < w; x += 64) {
        g.fillStyle = 'rgba(104,106,102,0.26)';
        g.fillRect(x + 8, 0, 18, w);
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.fillRect(x + 26, 0, 4, w);
      }
    }
    if (kind === 'h' || kind === 'g') {
      for (let y = 0; y < w; y += 64) {
        g.fillStyle = 'rgba(112,116,112,0.22)';
        g.fillRect(0, y + 26, w, 7);
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.fillRect(0, y + 33, w, 3);
      }
    }
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, 'rgba(150,150,145,0.04)');
    grd.addColorStop(0.5, 'rgba(150,150,145,0)');
    grd.addColorStop(1, 'rgba(150,150,145,0.04)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

function makeConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = 252 - Math.random() * 10;
    d[i] = n; d[i + 1] = n; d[i + 2] = n * 0.998;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const texV = makeFacadeTexture('v');
const texH = makeFacadeTexture('h');
const texG = makeFacadeTexture('g');
const concreteTex = makeConcreteTexture();

const mistTex = makeRadialTextureStops([
  [0, 'rgba(255,255,255,1)'],
  [0.5, 'rgba(255,255,255,0.9)'],
  [0.78, 'rgba(255,255,255,0.4)'],
  [1, 'rgba(255,255,255,0)'],
]);

function makeRadialTextureStops(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 积云：多层径向渐变叠出体积感 */
function drawCumulus(g, x, y, r, rr) {
  g.save();
  const sh = g.createRadialGradient(x, y + r * 0.4, 0, x, y + r * 0.4, r * 1.5);
  sh.addColorStop(0, 'rgba(110,132,155,0.28)');
  sh.addColorStop(1, 'rgba(110,132,155,0)');
  g.fillStyle = sh;
  g.beginPath();
  g.ellipse(x, y + r * 0.4, r * 1.5, r * 0.55, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  const puffs = 7 + Math.floor(rr() * 7);
  for (let i = 0; i < puffs; i++) {
    const a = rr() * Math.PI * 2;
    const d = rr() * r * 0.85;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.42 - r * 0.12;
    const pr = r * (0.32 + rr() * 0.5);
    const grd = g.createRadialGradient(px, py - pr * 0.3, 0, px, py, pr);
    grd.addColorStop(0, 'rgba(255,255,255,0.97)');
    grd.addColorStop(0.5, 'rgba(251,253,255,0.8)');
    grd.addColorStop(0.8, 'rgba(236,244,252,0.35)');
    grd.addColorStop(1, 'rgba(230,240,250,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(px, py, pr, 0, Math.PI * 2);
    g.fill();
  }
}

/* 梦核：真实蓝天 + 积云 + 地平线绿意 */
function makePhotoSkyTexture() {
  const W = 2048, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');

  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0.0, '#4f8fc7');
  sky.addColorStop(0.3, '#84b4dd');
  sky.addColorStop(0.48, '#bcd6ea');
  sky.addColorStop(0.56, '#e4eef2');
  sky.addColorStop(0.7, '#e9efe7');
  sky.addColorStop(1.0, '#dfe7d8');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  const rr = mulberry32(20261124);
  for (let i = 0; i < 54; i++) {
    const cx = rr() * W;
    const cy = H * (0.08 + Math.pow(rr(), 0.85) * 0.42);
    const r = 36 + rr() * 120;
    drawCumulus(g, cx, cy, r, rr);
  }

  const sx = W * 0.66, sy = H * 0.24;
  const sun = g.createRadialGradient(sx, sy, 0, sx, sy, W * 0.2);
  sun.addColorStop(0, 'rgba(255,252,240,0.9)');
  sun.addColorStop(0.12, 'rgba(255,250,232,0.45)');
  sun.addColorStop(0.45, 'rgba(255,246,225,0.1)');
  sun.addColorStop(1, 'rgba(255,246,225,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, W, H);

  connectLand(g, W, H, rr);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

function connectLand(g, W, H, rr) {
  const band = g.createLinearGradient(0, H * 0.5, 0, H);
  band.addColorStop(0, 'rgba(140,166,126,0)');
  band.addColorStop(0.06, 'rgba(142,168,128,0.55)');
  band.addColorStop(0.2, 'rgba(112,142,98,0.9)');
  band.addColorStop(1, 'rgba(74,98,68,1)');
  g.fillStyle = band;
  g.fillRect(0, H * 0.5, W, H * 0.5);

  for (let i = 0; i < 420; i++) {
    const x = rr() * W;
    const y = H * 0.505 + Math.pow(rr(), 1.6) * H * 0.12;
    const r = 4 + rr() * 18;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(66,90,58,' + (0.25 + rr() * 0.35).toFixed(2) + ')';
    g.fill();
  }
}

/* 天空贴图：浅色系用竖向渐变，深空用星云 */
function makeSkyTexture(style) {
  if (style === 'dreamcore') return makePhotoSkyTexture();
  const isDark = style === 'dark';
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;

  if (isDark) {
    g.fillStyle = '#05080d';
    g.fillRect(0, 0, W, H);

    const blobs = [
      ['rgba(96,52,200,0.55)', 0.20, 0.26, 460],
      ['rgba(30,120,180,0.48)', 0.58, 0.36, 520],
      ['rgba(190,52,140,0.40)', 0.84, 0.22, 400],
      ['rgba(36,170,156,0.32)', 0.40, 0.16, 360],
      ['rgba(120,90,200,0.20)', 0.70, 0.12, 300],
    ];
    for (const [col, x, y, r] of blobs) {
      const grd = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r);
      grd.addColorStop(0, col);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
    }

    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 1100; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H * 0.52;
      const s = Math.random() < 0.88 ? 1 : 1.8;
      g.fillRect(x, y, s, s);
    }

    const fade = g.createLinearGradient(0, H * 0.42, 0, H);
    fade.addColorStop(0, 'rgba(5,8,13,0)');
    fade.addColorStop(1, 'rgba(5,8,13,1)');
    g.fillStyle = fade;
    g.fillRect(0, H * 0.42, W, H * 0.58);
  } else {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, PAL.skyTop);
    grd.addColorStop(0.55, PAL.skyTop);
    grd.addColorStop(0.75, PAL.skyHorizon);
    grd.addColorStop(1, PAL.skyHorizon);
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    // 柔和的云带
    for (let i = 0; i < 18; i++) {
      const cx = Math.random() * W;
      const cy = H * 0.18 + Math.random() * H * 0.24;
      const rw = W * (0.14 + Math.random() * 0.22);
      const rh = rw * (0.16 + Math.random() * 0.14);
      g.save();
      g.translate(cx, cy);
      g.scale(1, rh / rw);
      const cl = g.createRadialGradient(0, 0, 0, 0, 0, rw);
      cl.addColorStop(0, 'rgba(255,255,255,0.85)');
      cl.addColorStop(0.55, 'rgba(255,255,255,0.38)');
      cl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cl;
      g.beginPath();
      g.arc(0, 0, rw, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 太阳光斑：让天空有真实的光源方向
    const sx = W * 0.3;
    const sy = H * 0.6;
    const sun = g.createRadialGradient(sx, sy, 0, sx, sy, W * 0.07);
    sun.addColorStop(0, 'rgba(255,255,255,0.55)');
    sun.addColorStop(0.25, 'rgba(255,255,255,0.26)');
    sun.addColorStop(0.6, 'rgba(255,255,255,0.07)');
    sun.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, W, H);

    if (style === 'dreamcore') {
      const band = g.createLinearGradient(0, H * 0.5, 0, H);
      band.addColorStop(0, 'rgba(150,175,135,0)');
      band.addColorStop(0.1, 'rgba(150,175,135,0.55)');
      band.addColorStop(0.3, 'rgba(122,150,108,0.92)');
      band.addColorStop(1, 'rgba(92,118,82,1)');
      g.fillStyle = band;
      g.fillRect(0, H * 0.5, W, H * 0.5);

      for (let i = 0; i < 160; i++) {
        const x = Math.random() * W;
        const y = H * 0.515 + Math.random() * H * 0.09;
        const r = 5 + Math.random() * 20;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fillStyle = 'rgba(74,98,66,0.45)';
        g.fill();
      }
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

function addSky(s, tex) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(6400, 48, 24),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  dome.renderOrder = -1;
  s.add(dome);
}

/* 渐变地面场：中心白，向外压深，与雾色衔接 */
const groundGradTex = makeRadialTextureStops([
  [0, '#ffffff'],
  [0.02, '#f7f8f9'],
  [0.05, '#d8dcdf'],
  [0.1, '#b3bac0'],
  [0.18, '#9aa1a8'],
  [0.35, '#8f979f'],
  [1, '#a9b0b6'],
]);

let groundMesh = null;
let interiorGround = null;

function addGround(s) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(6400, 6400),
    new THREE.MeshBasicMaterial({ map: groundGradTex, fog: true })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0;
  s.add(m);
  return m;
}

function makeVerticalGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.32)');
  grd.addColorStop(0.82, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0.98)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 下垂的缆线：三次贝塞尔，中段下垂 */
function addAntenna(parent, start, end, mat) {
  const dist = start.distanceTo(end);
  const m1 = start.clone().lerp(end, 0.32);
  const m2 = start.clone().lerp(end, 0.68);
  m1.y -= dist * 0.18;
  m2.y -= dist * 0.30;
  const curve = new THREE.CubicBezierCurve3(start, m1, m2, end);
  const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
  parent.add(new THREE.Line(geo, mat));
}

/* 屏幕画面：淡蓝色、带细扫描线 */
function makeScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 160);
  grd.addColorStop(0, '#eef9ff');
  grd.addColorStop(0.55, '#dcefff');
  grd.addColorStop(1, '#c9e4fb');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 160);

  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let y = 6; y < 160; y += 8) g.fillRect(0, y, 256, 1);

  g.fillStyle = 'rgba(120,170,210,0.22)';
  for (let i = 0; i < 9; i++) {
    const w = 20 + Math.random() * 70;
    const h = 6 + Math.random() * 26;
    g.fillRect(12 + Math.random() * 200, 12 + Math.random() * 120, w, h);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addMist(scene, y, size, opacity) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: mistTex, transparent: true, opacity, depthWrite: false, fog: true,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = 3;
  scene.add(m);
}

let M = null;
const rnd = mulberry32(662002);

/* -------------------------------- geometry -------------------------------- */

function facadeGeometry(w, h, d, tile = 16) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    let u, v;
    if (ax > 0.5) { u = pos.getZ(i) / tile; v = pos.getY(i) / tile; }
    else if (ay > 0.5) { u = pos.getX(i) / tile; v = pos.getZ(i) / tile; }
    else { u = pos.getX(i) / tile; v = pos.getY(i) / tile; }
    uv.setXY(i, u, v);
  }
  return geo;
}

function addBox(parent, w, h, d, x, y, z, mat, opts = {}) {
  const geo = opts.facade ? facadeGeometry(w, h, d, opts.tile || 16) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  parent.add(mesh);

  if (opts.edges) {
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), M.edge);
    line.position.copy(mesh.position);
    line.rotation.copy(mesh.rotation);
    parent.add(line);
  }
  return mesh;
}

/* ------------------------------ floating motion ---------------------------- */

const floaters = [];

function registerFloater(obj, opts = {}) {
  floaters.push({
    obj,
    base: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
    tumble: opts.tumble || 0,
    speed: opts.speed || 0.04,
    phase: Math.random() * Math.PI * 2,
    bob: opts.bob || 0,
    bobSpeed: opts.bobSpeed || 0.1,
    baseY: obj.position.y,
  });
}

function animateFloat(t) {
  for (const f of floaters) {
    const s = Math.sin(t * f.speed + f.phase);
    if (f.tumble) {
      f.obj.rotation.set(
        f.base.x + s * f.tumble,
        f.base.y + Math.cos(t * f.speed * 0.7 + f.phase) * f.tumble * 0.8,
        f.base.z + s * f.tumble * 0.6
      );
    }
    if (f.bob) f.obj.position.y = f.baseY + Math.sin(t * f.bobSpeed + f.phase) * f.bob;
  }
}

/* --------------------------------- towers --------------------------------- */

const CROWN_TYPES = ['flat', 'spire', 'frame', 'antenna', 'none'];

function makeTower(w, d, h, style, mat, detail, rr) {
  const g = new THREE.Group();
  const pod = clamp(h * 0.05, 5, 18);

  // 向下的延伸段：楼体沉入深处，没有可见的底面
  addBox(g, w * 1.04, 1800, d * 1.04, 0, -900, 0, mat, { facade: true, tile: 16 });

  addBox(g, w * 1.2, pod * 0.5, d * 1.2, 0, pod * 0.25, 0, M.stone2, { edges: detail });
  addBox(g, w * 1.1, pod * 0.5, d * 1.1, 0, pod * 0.75, 0, M.stone3);

  const bodyY = pod;
  const bodyH = h - pod;

  if (style === 'slab') {
    addBox(g, w, bodyH, d, 0, bodyY + bodyH / 2, 0, mat, { facade: true, edges: detail, tile: 16 });
    if (detail) {
      const fins = Math.max(2, Math.round(w / 13));
      for (let i = 0; i < fins; i++) {
        const fx = -w / 2 + (i + 1) * (w / (fins + 1));
        addBox(g, 1.7, bodyH * 0.94, 2.3, fx, bodyY + bodyH / 2, d / 2 + 1.0, M.stone2);
        addBox(g, 1.7, bodyH * 0.94, 2.3, fx, bodyY + bodyH / 2, -d / 2 - 1.0, M.stone2);
      }
      // 外露斜撑：打破规整的竖向节奏
      if (rr() < 0.4) {
        const bh = bodyH * 0.62;
        for (const sz of [-1, 1]) {
          const b1 = addBox(g, 1.5, bh, 1.5, 0, bodyY + bodyH * 0.42, sz * (d / 2 + 2.4), M.stone3);
          b1.rotation.z = 0.22;
          const b2 = addBox(g, 1.5, bh, 1.5, 0, bodyY + bodyH * 0.42, sz * (d / 2 + 2.4), M.stone3);
          b2.rotation.z = -0.22;
        }
      }
    }
  } else if (style === 'step') {
    let cw = w, cd = d, y = bodyY;
    for (let i = 0; i < 3; i++) {
      const th = bodyH * (i === 0 ? 0.52 : i === 1 ? 0.3 : 0.18);
      addBox(g, cw, th, cd, 0, y + th / 2, 0, mat, { facade: true, edges: detail && i === 0, tile: 16 });
      addBox(g, cw * 1.06, 1.8, cd * 1.06, 0, y + th + 0.9, 0, M.stone3);
      y += th;
      cw *= 0.78;
      cd *= 0.78;
    }
  } else if (style === 'taper') {
    const segs = 7;
    let cw = w, cd = d, y = bodyY;
    const sh = bodyH / segs;
    for (let i = 0; i < segs; i++) {
      addBox(g, cw, sh, cd, 0, y + sh / 2, 0, mat, { facade: true, edges: detail && i === 0, tile: 16 });
      y += sh;
      cw *= 0.93;
      cd *= 0.93;
    }
    addBox(g, cw * 1.12, 2.2, cd * 1.12, 0, y + 1.1, 0, M.stone3, { edges: detail });
  } else if (style === 'frag') {
    let y = bodyY;
    const segs = 3;
    for (let i = 0; i < segs; i++) {
      const sh = (bodyH / segs) * (0.72 + rr() * 0.45);
      const ox = (rr() - 0.5) * w * 0.45;
      addBox(g, w * (0.62 + rr() * 0.34), sh, d * (0.62 + rr() * 0.34), ox, y + sh / 2, 0, mat, {
        facade: true,
        edges: detail && i === 0,
        tile: 16,
      });
      y += sh + 5 + rr() * 14;
    }
  } else if (style === 'twin') {
    const gap = w * 0.32;
    const tw = (w - gap) / 2;
    addBox(g, tw, bodyH, d, -(tw / 2 + gap / 2), bodyY + bodyH / 2, 0, mat, { facade: true, edges: detail, tile: 16 });
    addBox(g, tw, bodyH, d, tw / 2 + gap / 2, bodyY + bodyH / 2, 0, mat, { facade: true, edges: detail, tile: 16 });
    for (let i = 0; i < 3; i++) {
      addBox(g, gap + 3, 3.4, d * 0.62, 0, bodyY + bodyH * (0.22 + i * 0.26), 0, M.stone2);
    }
  }

  const crown = CROWN_TYPES[Math.floor(rr() * CROWN_TYPES.length)];
  const topY = bodyY + bodyH;
  if (crown === 'flat') {
    addBox(g, w * 1.08, 2.6, d * 1.08, 0, topY + 1.3, 0, M.stone3, { edges: detail });
  } else if (crown === 'spire') {
    addBox(g, w * 0.55, 5, d * 0.55, 0, topY + 2.5, 0, M.stone3);
    addBox(g, 1.6, 26 + rr() * 40, 1.6, 0, topY + 16 + rr() * 20, 0, M.stone2);
  } else if (crown === 'frame') {
    const fw = w * 0.9;
    addBox(g, 2.4, 22, 2.4, -fw / 2, topY + 11, 0, M.stone2);
    addBox(g, 2.4, 22, 2.4, fw / 2, topY + 11, 0, M.stone2);
    addBox(g, fw + 2.4, 2.4, 2.4, 0, topY + 22, 0, M.stone2);
  } else if (crown === 'antenna') {
    addBox(g, 3.2, 10, 3.2, 0, topY + 5, 0, M.stone3);
    addBox(g, 1.0, 34, 1.0, 0, topY + 27, 0, M.stone2);
  }

  return g;
}

/* 从真实立面上切下来的一块：带檐口、壁柱、破碎边缘 */
function makeFacadeFragment(w, h, thick, mat) {
  const g = new THREE.Group();
  addBox(g, w, h, thick, 0, 0, 0, mat, { facade: true, edges: true, tile: 16 });

  // 檐口
  addBox(g, w * 1.05, 3.2, thick * 2.0, 0, h / 2 - 1.6, 0, M.stone3, { edges: true });
  addBox(g, w * 1.1, 1.8, thick * 2.3, 0, h / 2 - 4.2, 0, M.stone2);

  // 竖向壁柱
  const n = Math.max(2, Math.round(w / 22));
  for (let i = 0; i < n; i++) {
    const px = -w / 2 + (i + 0.5) * (w / n);
    addBox(g, 2.6, h * 0.9, thick * 2.4, px, -h * 0.02, 0, M.stone2);
  }

  // 破碎边缘
  const teeth = Math.max(3, Math.round(w / 16));
  for (let i = 0; i < teeth; i++) {
    const tw = w / teeth;
    addBox(g, tw * 0.8, 2 + rnd() * 14, thick * 1.6, -w / 2 + tw * (i + 0.5), -h / 2 - (1 + rnd() * 6), 0, mat, { facade: true, tile: 16 });
  }
  return g;
}

/* ------------------------- 中央巨构：纪念碑式门洞 ------------------------- */

/* 带异形开口的厚板 */
function gatedSlab(w, h, thick, pts, mat) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) hole.lineTo(pts[i][0], pts[i][1]);
  hole.closePath();
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 2 });
  geo.translate(0, 0, -thick / 2);

  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), M.edge));
  return g;
}

const GATE_HOLE = [
  [-168, 54], [152, 46], [186, 158], [98, 268], [-96, 262], [-190, 150],
];

function makeGateway() {
  const g = new THREE.Group();
  const { w, h, d } = GATE;

  // 主立面
  const facade = gatedSlab(w, h, 36, GATE_HOLE, currentStyle === 'dreamcore' ? M.glassTrans : M.gateStone);
  facade.position.set(0, 0, d / 2 - 18);
  g.add(facade);

  // 逐层退进，形成深凹门洞
  const cx = GATE_HOLE.reduce((a, p) => a + p[0], 0) / GATE_HOLE.length;
  const cy = GATE_HOLE.reduce((a, p) => a + p[1], 0) / GATE_HOLE.length;
  for (let i = 1; i <= 4; i++) {
    const s = 1 - i * 0.04;
    const pts = GATE_HOLE.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);
    const rib = gatedSlab(w, h, 14, pts, i % 2 ? M.gateStone2 : M.gateStone);
    rib.position.set(0, 0, d / 2 - 18 - i * 46);
    g.add(rib);
  }

  // 围绕开口的厚重体量（轻微不对称）
  addBox(g, 206, 330, 250, -320, 165, 30, M.facadeV, { facade: true, edges: true, tile: 16 });
  addBox(g, 176, 268, 224, 306, 132, -22, M.facadeH, { facade: true, edges: true, tile: 16 });
  addBox(g, 430, 40, 210, 14, 394, 6, M.stone2, { edges: true });
  addBox(g, 566, 14, 318, 0, 374, 0, M.stone3, { edges: true });
  addBox(g, 604, 9, 350, 0, 364, 0, M.stone3);
  addBox(g, 566, 40, 342, 0, 20, 0, M.stone2, { edges: true });

  // 开口上方：竖向分格 + 挑檐，避免大片空白
  for (let i = -3; i <= 3; i++) {
    addBox(g, 7, 92, 16, i * 47, 322, d / 2 + 5, M.stone3, { edges: true });
  }
  addBox(g, w * 0.96, 6, 20, 0, 272, d / 2 + 7, M.stone3, { edges: true });
  addBox(g, w * 0.9, 4, 15, 0, 246, d / 2 + 4, M.stone2);

  // 偏移的顶部体块（不对称）
  addBox(g, 250, 46, 190, 132, 424, -10, M.facadeH, { facade: true, edges: true, tile: 16 });
  addBox(g, 150, 34, 160, -196, 408, 20, M.stone3, { edges: true });

  // 底部延伸：巨构向下沉入雾里
  addBox(g, 560, 1600, 340, 0, -800, 0, M.gateStone2);

  // 底部发光：地面光池 + 向上渐隐的辉光
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 340),
    new THREE.MeshBasicMaterial({
      map: makeRadialTextureStops([
        [0, 'rgba(255,255,255,1)'],
        [0.35, 'rgba(255,255,255,0.8)'],
        [0.7, 'rgba(255,255,255,0.25)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 48, -120);
  pool.renderOrder = 5;
  g.add(pool);

  const vGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(440, 240),
    new THREE.MeshBasicMaterial({
      map: makeVerticalGlowTexture(),
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  vGlow.position.set(0, 152, -150);
  vGlow.renderOrder = 5;
  g.add(vGlow);

  const glowLight = new THREE.PointLight(0xffffff, 1400, 700, 2);
  glowLight.position.set(0, 110, -130);
  g.add(glowLight);

  // 天线：从门框上沿向天空发散，也从底部向下蔓延
  for (let i = 0; i < 38; i++) {
    const start = new THREE.Vector3(-240 + Math.random() * 490, 374, -40 + Math.random() * 120);
    const len = 320 + Math.random() * 800;
    const end = start.clone().add(new THREE.Vector3(
      (Math.random() < 0.5 ? -1 : 1) * len * (0.34 + Math.random() * 0.45),
      len * (0.35 + Math.random() * 0.55),
      (Math.random() - 0.5) * len * 1.0
    ));
    addAntenna(g, start, end, M.antenna);
  }
  for (let i = 0; i < 22; i++) {
    const start = new THREE.Vector3(-220 + Math.random() * 450, 60, -70 + Math.random() * 90);
    const len = 360 + Math.random() * 900;
    const end = start.clone().add(new THREE.Vector3(
      (Math.random() < 0.5 ? -1 : 1) * len * (0.26 + Math.random() * 0.36),
      -len * (0.5 + Math.random() * 0.5),
      (Math.random() - 0.5) * len
    ));
    addAntenna(g, start, end, M.antenna);
  }

  // 门洞内的白雾：一层层薄纱，制造朦胧感
  for (let i = 0; i < 3; i++) {
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(760, 560), M.haze.clone());
    haze.material.opacity = 0.24 - i * 0.05;
    haze.position.set(0, 150, -70 - i * 85);
    haze.renderOrder = 4;
    g.add(haze);
  }

  return g;
}

/* 门洞之后的巨大白色厅堂 */
function makeHall() {
  const g = new THREE.Group();
  const { w, h, d, z } = HALL;
  const zFar = z - d / 2;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.hallFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.4, z);
  g.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.hallCeil);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, h, z);
  g.add(ceil);

  addBox(g, 10, h, d, -w / 2, h / 2, z, M.stone2, { edges: true });
  addBox(g, 10, h, d, w / 2, h / 2, z, M.stone2, { edges: true });

  // 厅内柱列与顶部横梁
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const zz = z - d / 2 + 56 + i * ((d - 112) / 4);
      addBox(g, 15, h, 15, sx * (w / 2 - 48), h / 2, zz, M.stone2, { edges: true });
      addBox(g, w - 96, 7, 14, 0, h - 9, zz, M.stone3, { edges: true });
    }
  }

  // 远端落地玻璃，望向无尽白色城市
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.hallGlass);
  glass.position.set(0, h / 2, zFar);
  g.add(glass);

  for (let i = -w / 2; i <= w / 2; i += 6) {
    addBox(g, 0.35, h, 0.35, i, h / 2, zFar, M.stone2);
  }
  addBox(g, w, 0.6, 0.7, 0, 0.3, zFar, M.stone2);
  addBox(g, w, 0.6, 0.7, 0, h - 0.3, zFar, M.stone2);

  // 顶部光缝
  addBox(g, 5, 0.5, d * 0.82, 0, h - 0.4, z, M.hallLight);
  addBox(g, w * 0.82, 0.5, 5, 0, h - 0.4, z, M.hallLight);

  // 窗外城市
  const r3 = mulberry32(31415);
  for (let i = 0; i < 18; i++) {
    const hh = 160 + r3() * 400;
    const ww = 40 + r3() * 80;
    addBox(g, ww, hh, ww * 0.8, (r3() - 0.5) * 1000, hh / 2 - 80, zFar - 240 - r3() * 520, M.far);
  }

  return g;
}

/* ---------------- 真实植物系统 ---------------- */

function makeLeafTexture(kind) {
  const W = 128;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const cx = W / 2;
  const tipY = kind === 2 ? 26 : 8;

  g.beginPath();
  g.moveTo(cx, tipY);
  g.bezierCurveTo(W * 0.97, H * 0.26, W * 0.86, H * 0.82, cx, H - 6);
  g.bezierCurveTo(W * 0.14, H * 0.82, W * 0.03, H * 0.26, cx, tipY);
  g.closePath();

  const grd = g.createLinearGradient(0, 0, W, H);
  if (kind === 1) {
    grd.addColorStop(0, '#93c268');
    grd.addColorStop(0.5, '#6b9a4c');
    grd.addColorStop(1, '#4c7a37');
  } else if (kind === 2) {
    grd.addColorStop(0, '#7fae5e');
    grd.addColorStop(0.5, '#5a8a45');
    grd.addColorStop(1, '#3f6a33');
  } else {
    grd.addColorStop(0, '#86b45f');
    grd.addColorStop(0.5, '#5f8f45');
    grd.addColorStop(1, '#436f36');
  }
  g.fillStyle = grd;
  g.fill();

  // 主脉
  g.strokeStyle = 'rgba(228,246,210,0.5)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx, tipY + 4);
  g.lineTo(cx, H - 14);
  g.stroke();

  // 侧脉
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(214,238,192,0.35)';
  for (let i = 0; i < 7; i++) {
    const y = 36 + i * 27;
    g.beginPath();
    g.moveTo(cx, y);
    g.quadraticCurveTo(cx + W * 0.26, y - 14, cx + W * 0.4, y - 30);
    g.moveTo(cx, y);
    g.quadraticCurveTo(cx - W * 0.26, y - 14, cx - W * 0.4, y - 30);
    g.stroke();
  }

  // 叶缘暗边
  g.strokeStyle = 'rgba(40,64,32,0.25)';
  g.lineWidth = 2;
  g.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeFlowerTexture(color) {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    const grd = g.createRadialGradient(0, -20, 2, 0, -20, 28);
    grd.addColorStop(0, color);
    grd.addColorStop(0.7, color);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(0, -20, 15, 25, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#e6c463';
  g.beginPath();
  g.arc(cx, cy, 9, 0, Math.PI * 2);
  g.fill();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addBotanical(world, placed, rr) {
  const leafTex = [makeLeafTexture(0), makeLeafTexture(1), makeLeafTexture(2)];
  const flowerTex = [
    makeFlowerTexture('#f8f4ea'),
    makeFlowerTexture('#f2cfda'),
    makeFlowerTexture('#d6cdee'),
  ];

  const dummy = new THREE.Object3D();
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const leafColors = [0x6f9a52, 0x5e8a45, 0x7fae63, 0x4f7a3b, 0x8cba6a, 0x6a9750];

  const leafData = [[], [], []];
  const flowerData = [[], [], []];
  const stemData = [];
  const MAX_LEAVES = 340000;
  let leafCount = 0;

  function pushLeaf(bi, pos, quat, size) {
    if (leafCount >= MAX_LEAVES) return;
    dummy.position.copy(pos);
    dummy.quaternion.copy(quat);
    const s = size * (0.8 + rr() * 0.55);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    leafData[bi].push({ m: dummy.matrix.clone(), c: leafColors[Math.floor(rr() * leafColors.length)] });
    leafCount++;
  }

  function pushFlower(bi, pos, size) {
    dummy.position.copy(pos);
    dummy.rotation.set((rr() - 0.5) * 1.4, rr() * 6.283, (rr() - 0.5) * 1.4);
    dummy.scale.set(size, size, size);
    dummy.updateMatrix();
    flowerData[bi].push(dummy.matrix.clone());
  }

  function pushStem(a, b, thick) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.02) return;
    const mid = a.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
    dummy.position.copy(mid);
    dummy.quaternion.copy(q);
    dummy.scale.set(thick, len, thick);
    dummy.updateMatrix();
    stemData.push(dummy.matrix.clone());
  }

  for (const p of placed) {
    const hw = p.w / 2;
    const hd = p.d / 2;
    const faces = [
      { n: new THREE.Vector3(1, 0, 0), ax: new THREE.Vector3(0, 0, 1), half: hd, bx: hw, bz: 0 },
      { n: new THREE.Vector3(-1, 0, 0), ax: new THREE.Vector3(0, 0, 1), half: hd, bx: -hw, bz: 0 },
      { n: new THREE.Vector3(0, 0, 1), ax: new THREE.Vector3(1, 0, 0), half: hw, bx: 0, bz: hd },
      { n: new THREE.Vector3(0, 0, -1), ax: new THREE.Vector3(1, 0, 0), half: hw, bx: 0, bz: -hd },
    ];

    for (const f of faces) {
      if (rr() > 0.9) continue;

      // 每个立面独立密度：有的几乎空着，有的完全覆盖
      const faceDens = [0.45, 0.85, 1.25, 1.8][Math.floor(rr() * 4)];
      if (faceDens === 0) continue;

      // 攀援藤蔓
      const vines = Math.max(2, Math.round((4 + rr() * 4) * faceDens));
      for (let v = 0; v < vines; v++) {
        const along = (rr() * 2 - 1) * Math.max(0, f.half - 4);
        const startY = 8 + rr() * p.h * 0.82;
        const len = 26 + rr() * 120;
        const steps = Math.max(5, Math.round(len / 7));
        let prev = null;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const y = startY + len * t;
          const sway = Math.sin(t * 4.2 + v * 1.7) * 2.6;
          const pos = new THREE.Vector3(
            p.x + f.bx + f.n.x * (1.4 + rr() * 1.6) + f.ax.x * (along + sway),
            y,
            p.z + f.bz + f.n.z * (1.4 + rr() * 1.6) + f.ax.z * (along + sway)
          );
          if (prev) pushStem(prev, pos, 0.18);
          prev = pos;

          // 侧枝：横向蔓延，打破垂直列
          if (k > 0 && rr() < 0.16) {
            const side = rr() < 0.5 ? -1 : 1;
            let bp = pos.clone();
            const bl = 4 + Math.floor(rr() * 5);
            for (let b = 1; b <= bl; b++) {
              const nbp = bp.clone()
                .addScaledVector(f.ax, side * (1.4 + rr() * 2.4))
                .addScaledVector(UP, (rr() - 0.35) * 1.8)
                .addScaledVector(f.n, (rr() - 0.4) * 0.8);
              pushStem(bp, nbp, 0.12);
              const bdir = new THREE.Vector3()
                .addScaledVector(f.ax, side * (0.6 + rr() * 0.8))
                .addScaledVector(UP, (rr() - 0.2) * 0.8)
                .addScaledVector(f.n, 0.35 + rr() * 0.4)
                .normalize();
              q1.setFromUnitVectors(UP, bdir);
              q2.setFromAxisAngle(bdir, rr() * 6.283);
              q1.premultiply(q2);
              pushLeaf(Math.floor(rr() * 3), nbp, q1, 2.2 + rr() * 2.0);
              bp = nbp;
            }
          }

          if (k > 0) {
            for (const side of [1, -1]) {
              const lpos = pos.clone()
                .addScaledVector(f.ax, side * (0.9 + rr() * 1.8))
                .addScaledVector(f.n, 0.8 + rr() * 1.4);
              const dir = new THREE.Vector3()
                .addScaledVector(UP, 0.5 + rr() * 0.6)
                .addScaledVector(f.ax, side * (0.5 + rr() * 0.7))
                .addScaledVector(f.n, 0.4 + rr() * 0.5)
                .normalize();
              q1.setFromUnitVectors(UP, dir);
              q2.setFromAxisAngle(dir, rr() * 6.283);
              q1.premultiply(q2);
              pushLeaf(Math.floor(rr() * 3), lpos, q1, 2.6 + rr() * 2.6);
            }
          }
        }
      }

      // 常春藤覆盖层：噪声遮罩下的大面积铺叶
      if (rr() < Math.min(0.95, 0.42 * faceDens)) {
        const uw = Math.max(14, f.half * (1.2 + rr() * 1.4));
        const u0 = -uw / 2 + (rr() - 0.5) * Math.max(0, f.half - uw / 2);
        const y0 = 10 + rr() * p.h * 0.45;
        const uh = Math.min(p.h - y0 - 6, 40 + rr() * p.h * 0.5);
        const seed = rr() * 9;
        const seed2 = rr() * 9;

        for (let u = -uw / 2; u <= uw / 2; u += 2.6) {
          for (let y = 0; y <= uh; y += 2.4) {
            const n = Math.sin((u + u0) * 0.42 + seed) * Math.cos(y * 0.3 + seed2) * 0.5 + 0.5;
            if (n + (rr() - 0.5) * 0.5 < 0.46) continue;
            const pos = new THREE.Vector3(
              p.x + f.bx + f.ax.x * (u0 + u + (rr() - 0.5) * 1.6) + f.n.x * (1.0 + rr() * 1.8),
              y0 + y + (rr() - 0.5) * 1.6,
              p.z + f.bz + f.ax.z * (u0 + u + (rr() - 0.5) * 1.6) + f.n.z * (1.0 + rr() * 1.8)
            );
            const dir = new THREE.Vector3()
              .addScaledVector(f.n, 0.6 + rr() * 0.5)
              .addScaledVector(UP, (rr() - 0.3) * 0.7)
              .addScaledVector(f.ax, (rr() - 0.5) * 0.7)
              .normalize();
            q1.setFromUnitVectors(UP, dir);
            q2.setFromAxisAngle(dir, rr() * 6.283);
            q1.premultiply(q2);
            pushLeaf(Math.floor(rr() * 3), pos, q1, 1.3 + rr() * 1.5);
          }
        }
      }

      // 顶部灌木
      if (rr() < 0.62) {
        const cx = p.x + f.bx * 1.03;
        const cz = p.z + f.bz * 1.03;
        const cy = p.h - 5 - rr() * 10;
        const count = Math.round((80 + Math.floor(rr() * 90)) * faceDens);
        for (let i2 = 0; i2 < count; i2++) {
          const a = rr() * 6.283;
          const rad = Math.sqrt(rr()) * (16 + rr() * 20);
          const pos = new THREE.Vector3(
            cx + Math.cos(a) * rad + f.n.x * (2 + rr() * 3.5),
            cy + (rr() - 0.5) * 13,
            cz + Math.sin(a) * rad + f.n.z * (2 + rr() * 3.5)
          );
          const dir = new THREE.Vector3(rr() - 0.5, 0.55 + rr() * 0.9, rr() - 0.5).normalize();
          q1.setFromUnitVectors(UP, dir);
          q2.setFromAxisAngle(dir, rr() * 6.283);
          q1.premultiply(q2);
          pushLeaf(Math.floor(rr() * 3), pos, q1, 6.0 + rr() * 5.0);
          if (rr() < 0.045) {
            pushFlower(Math.floor(rr() * 3), pos.clone().add(new THREE.Vector3(0, 0.7, 0)), 1.0 + rr() * 0.7);
          }
        }
      }

      // 立面中部的叶丛
      if (rr() < 0.32 * faceDens) {
        const cx2 = p.x + f.bx * 1.02 + f.ax.x * (rr() - 0.5) * f.half * 1.4;
        const cz2 = p.z + f.bz * 1.02 + f.ax.z * (rr() - 0.5) * f.half * 1.4;
        const cy2 = p.h * (0.22 + rr() * 0.45);
        const n2 = 60 + Math.floor(rr() * 50);
        for (let i3 = 0; i3 < n2; i3++) {
          const a2 = rr() * 6.283;
          const r2 = Math.sqrt(rr()) * (8 + rr() * 14);
          const pos = new THREE.Vector3(
            cx2 + Math.cos(a2) * r2 + f.n.x * (1.5 + rr() * 2.5),
            cy2 + (rr() - 0.5) * 16,
            cz2 + Math.sin(a2) * r2 + f.n.z * (1.5 + rr() * 2.5)
          );
          const dir = new THREE.Vector3(rr() - 0.5, 0.4 + rr() * 0.9, rr() - 0.5).normalize();
          q1.setFromUnitVectors(UP, dir);
          q2.setFromAxisAngle(dir, rr() * 6.283);
          q1.premultiply(q2);
          pushLeaf(Math.floor(rr() * 3), pos, q1, 5.5 + rr() * 4.5);
        }
      }

      // 垂吊植物
      if (rr() < 0.45 * faceDens) {
        const along = (rr() * 2 - 1) * Math.max(0, f.half - 5);
        const startY = p.h - 7;
        const len = 22 + rr() * 70;
        const steps = Math.max(4, Math.round(len / 8));
        let prev = null;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const pos = new THREE.Vector3(
            p.x + f.bx + f.ax.x * (along + Math.sin(t * 3.6) * 3.2) + f.n.x * (1.6 + rr() * 1.0),
            startY - len * t,
            p.z + f.bz + f.ax.z * (along + Math.sin(t * 3.6) * 3.2) + f.n.z * (1.6 + rr() * 1.0)
          );
          if (prev) pushStem(prev, pos, 0.28);
          prev = pos;
          const dir = new THREE.Vector3((rr() - 0.5) * 0.6, -0.7 - rr() * 0.5, (rr() - 0.5) * 0.6).normalize();
          q1.setFromUnitVectors(UP, dir);
          q2.setFromAxisAngle(dir, rr() * 6.283);
          q1.premultiply(q2);
          pushLeaf(Math.floor(rr() * 3), pos, q1, 4.0 + rr() * 3.0);
        }
      }
    }
  }

  const leafGeo = new THREE.PlaneGeometry(0.95, 1.9);
  leafData.forEach((arr, i) => {
    if (!arr.length) return;
    const mat = new THREE.MeshStandardMaterial({
      map: leafTex[i], alphaTest: 0.4, side: THREE.DoubleSide,
      roughness: 0.72, metalness: 0.02,
    });
    const mesh = new THREE.InstancedMesh(leafGeo, mat, arr.length);
    const col = new THREE.Color();
    arr.forEach((d, k) => {
      mesh.setMatrixAt(k, d.m);
      col.setHex(d.c);
      mesh.setColorAt(k, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    world.add(mesh);
  });

  const flowerGeo = new THREE.PlaneGeometry(1.7, 1.7);
  flowerData.forEach((arr, i) => {
    if (!arr.length) return;
    const mat = new THREE.MeshStandardMaterial({
      map: flowerTex[i], alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6,
    });
    const mesh = new THREE.InstancedMesh(flowerGeo, mat, arr.length);
    arr.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.instanceMatrix.needsUpdate = true;
    world.add(mesh);
  });

  if (stemData.length) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x5c7f42, roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, stemData.length);
    stemData.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.instanceMatrix.needsUpdate = true;
    world.add(mesh);
  }
}

/* ---------------------------------- world ---------------------------------- */

function buildWorld() {
  const world = new THREE.Group();

  M = {
    facadeV: new THREE.MeshStandardMaterial({ color: PAL.stone, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: texV, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    facadeH: new THREE.MeshStandardMaterial({ color: PAL.stone, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: texH, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    facadeG: new THREE.MeshStandardMaterial({ color: PAL.stone, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: texG, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    flat: new THREE.MeshStandardMaterial({ color: PAL.stone, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: concreteTex, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    stone2: new THREE.MeshStandardMaterial({ color: PAL.stone2, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: concreteTex, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    stone3: new THREE.MeshStandardMaterial({ color: PAL.stone3, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: concreteTex, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    far: new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 1, metalness: 0 }),
    vista: new THREE.MeshStandardMaterial({ color: PAL.vista, roughness: 1, metalness: 0, fog: false }),
    antenna: new THREE.LineBasicMaterial({ color: 0x565c61, transparent: true, opacity: 0.5 }),
    haze: new THREE.MeshBasicMaterial({
      map: mistTex, color: 0xffffff, transparent: true, opacity: 0.22,
      depthWrite: false, fog: false,
    }),
    edge: new THREE.LineBasicMaterial({ color: PAL.edge, transparent: true, opacity: PAL.edgeOpacity }),

    gateStone: new THREE.MeshStandardMaterial({ color: PAL.stone2, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: texH, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    gateStone2: new THREE.MeshStandardMaterial({ color: PAL.stone3, roughness: PAL.rough, metalness: PAL.metal, envMapIntensity: PAL.env ?? 0.4, map: concreteTex, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    hallFloor: new THREE.MeshStandardMaterial({ color: 0xfafaf7, roughness: 0.35, metalness: 0.05 }),
    hallCeil: new THREE.MeshBasicMaterial({ color: 0xfbfbf8 }),
    hallGlass: new THREE.MeshStandardMaterial({ color: 0xf4f8fa, transparent: true, opacity: 0.08, roughness: 0.04, metalness: 0.1, depthWrite: false }),
    hallLight: new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
    gateGlow: new THREE.MeshBasicMaterial({
      map: makeRadialTextureStops([
        [0, '#ffffff'],
        [0.35, '#fdfefe'],
        [0.62, '#eff2f4'],
        [1, '#d7dcdf'],
      ]),
      fog: false,
      transparent: true,
      depthWrite: false,
    }),
  };

  let glassPools = null;
  if (currentStyle === 'dreamcore') {
    // 近景主立面：真透射玻璃
    M.glassTrans = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.0,
      roughness: 0.035,
      transmission: 0.94,
      thickness: 2.4,
      ior: 1.52,
      envMapIntensity: 1.25,
      specularIntensity: 1,
      attenuationColor: new THREE.Color(0xd6ecef),
      attenuationDistance: 42,
      side: THREE.DoubleSide,
    });

    const common = {
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    };

    // A. 近景：透射 + 折射 + 环境反射
    const makeNear = (tex) => new THREE.MeshPhysicalMaterial({
      ...common,
      color: 0xffffff,
      map: tex,
      metalness: 0.0,
      roughness: 0.03,
      transmission: 0.7,
      thickness: 5.0,
      ior: 1.52,
      envMapIntensity: 1.8,
      specularIntensity: 1,
      attenuationColor: new THREE.Color(0xbcdce4),
      attenuationDistance: 10,
    });

    // B. 中景：以反射为主
    const makeMid = (tex) => new THREE.MeshPhysicalMaterial({
      ...common,
      color: 0x8ea6b3,
      map: tex,
      metalness: 0.0,
      roughness: 0.035,
      ior: 1.5,
      envMapIntensity: 1.7,
      specularIntensity: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    });

    // C. 远景：轻量反射
    const makeFar = (tex) => new THREE.MeshStandardMaterial({
      ...common,
      color: 0xa8bcc7,
      map: tex,
      metalness: 0.06,
      roughness: 0.22,
      envMapIntensity: 1.1,
    });

    const texes = [texV, texV, texV, texV, texV, texV];
    glassPools = {
      near: texes.map(makeNear),
      mid: texes.map(makeMid),
      far: texes.map(makeFar),
    };

    M.facadeV = makeMid(texV);
    M.facadeH = makeMid(texH);
    M.facadeG = makeMid(texG);
    M.flat = makeMid(texG);
  }

  const facades = [M.facadeV, M.facadeH, M.facadeG, M.facadeV, M.facadeG, M.flat];
  const styles = ['slab', 'slab', 'step', 'taper', 'frag', 'twin', 'slab', 'step'];

  /* ---------- 城市簇：随机分布、不同高度与朝向 ---------- */
  const clusters = [];
  for (let i = 0; i < 26; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 150 + Math.pow(rnd(), 0.65) * 900;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad - 260;
    clusters.push({ x: cx, z: cz, n: 3 + Math.floor(rnd() * 6) });
  }
  // 保证起点正前方有城市，但正中留出视线通道
  clusters.push({ x: -150, z: -180, n: 5 });
  clusters.push({ x: 170, z: -210, n: 5 });
  clusters.push({ x: -320, z: -420, n: 5 });
  clusters.push({ x: 300, z: -470, n: 6 });

  const placed = [];
  for (const c of clusters) {
    for (let i = 0; i < c.n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 20 + rnd() * 95;
      const x = c.x + Math.cos(a) * r;
      const z = c.z + Math.sin(a) * r;

      // 起点周围保持通透
      const dStart = Math.hypot(x - START.x, z - START.z);
      if (dStart < 95) continue;
      // 视线正前方留出开敞空间
      if (Math.abs(x) < 78 && z > -330 && z < 140) continue;
      // 巨构与厅堂周围留空
      if (Math.abs(x) < 236 && z < -260 && z > -900) continue;

      let ok = true;
      for (const p of placed) {
        if (Math.hypot(p.x - x, p.z - z) < 52) { ok = false; break; }
      }
      if (!ok) continue;

      const w = 28 + rnd() * 40;
      const d = 28 + rnd() * 40;
      let h = 110 + Math.pow(rnd(), 1.5) * 380;
      if (rnd() < 0.06) h *= 1.6;
      placed.push({ x, z, w, d, h });

      const styleIdx = Math.floor(rnd() * styles.length);
      const matIdx = Math.floor(rnd() * facades.length);
      const distStart = Math.hypot(x - START.x, z - START.z);
      const pool = glassPools
        ? (distStart < 300 ? glassPools.near : distStart < 700 ? glassPools.mid : glassPools.far)
        : facades;
      const detail = distStart < 220;
      const tower = makeTower(w, d, h, styles[styleIdx], pool[matIdx], detail, rnd);
      tower.position.set(x, 0, z);
      tower.rotation.y = rnd() * Math.PI;
      world.add(tower);
    }
  }

  /* ---------- 中央巨构：门 ---------- */
  const gateway = makeGateway();
  gateway.position.set(GATE.x, 0, GATE.z);
  world.add(gateway);

  // 门口附近悬浮的建筑碎片
  const gateFrag1 = makeFacadeFragment(120, 150, 6, M.facadeV);
  gateFrag1.position.set(-300, 320, -360);
  gateFrag1.rotation.set(0.06, 0.7, 0.05);
  world.add(gateFrag1);
  registerFloater(gateFrag1, { speed: 0.012, tumble: 0.015, bob: 2.4 });

  const gateFrag2 = makeFacadeFragment(90, 110, 5, M.facadeH);
  gateFrag2.position.set(320, 260, -440);
  gateFrag2.rotation.set(-0.04, -0.5, -0.06);
  world.add(gateFrag2);
  registerFloater(gateFrag2, { speed: 0.013, tumble: 0.02, bob: 2 });

  /* ---------- 巨构之后：一望无际的远景天际线 ---------- */
  for (let i = 0; i < 40; i++) {
    const x = (rnd() - 0.5) * 2200;
    const z = -900 - rnd() * 2600;
    const w = 50 + rnd() * 150;
    const h = 240 + Math.pow(rnd(), 1.2) * 820;
    addBox(world, w, h, w * (0.7 + rnd() * 0.6), x, h / 2 - 120, z, M.vista);
  }

  /* ---------- 低层城市肌理：填满下半部 ---------- */
  for (let i = 0; i < 130; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 70 + Math.pow(rnd(), 0.8) * 760;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad - 240;
    if (Math.abs(x) < 104 && z > -320 && z < 140) continue;
    if (Math.abs(x) < 210 && z < -240 && z > -780) continue;
    const w = 16 + rnd() * 52;
    const d = 16 + rnd() * 52;
    const h = 10 + Math.pow(rnd(), 1.8) * 72;
    addBox(world, w, h + 1800, d, x, h / 2 - 900, z, rnd() < 0.5 ? M.facadeV : M.facadeH, {
      facade: true, edges: true, tile: 16,
    });
  }

  /* ---------- 贴地的一层低矮建筑：让下方不再是白场 ---------- */
  for (let i = 0; i < 150; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 44 + Math.pow(rnd(), 0.7) * 720;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad - 260;
    if (Math.hypot(x - START.x, z - START.z) < 44) continue;
    if (Math.abs(x) < 190 && z < -250 && z > -800) continue;
    const w = 10 + rnd() * 36;
    const d = 10 + rnd() * 36;
    const h = 6 + Math.pow(rnd(), 2) * 30;
    addBox(world, w, h + 340, d, x, h / 2 - 170, z, rnd() < 0.5 ? M.facadeV : M.facadeH, {
      facade: true, edges: true, tile: 16,
    });
  }

  /* ---------- 门洞周围的下层建筑 ---------- */
  for (let i = 0; i < 30; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (150 + rnd() * 430);
    const z = -300 - rnd() * 700;
    const w = 26 + rnd() * 82;
    const d = 26 + rnd() * 82;
    const h = 16 + Math.pow(rnd(), 1.5) * 160;
    addBox(world, w, h + 340, d, x, h / 2 - 170, z, rnd() < 0.5 ? M.facadeV : M.facadeH, {
      facade: true, edges: true, tile: 16,
    });
  }

  // 立在低处的破碎立面
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const fr = makeFacadeFragment(50 + rnd() * 70, 40 + rnd() * 80, 5, M.facadeG);
    fr.position.set(side * (164 + rnd() * 300), 18 + rnd() * 46, -300 - rnd() * 520);
    fr.rotation.set(0, rnd() * Math.PI, 0.03 + rnd() * 0.09);
    world.add(fr);
  }

  /* ---------- 前景：贴近镜头的巨型立面 ---------- */
  const nearL = makeTower(56, 50, 520, 'slab', currentStyle === 'dreamcore' ? M.glassTrans : M.facadeV, true, rnd);
  nearL.position.set(-166, 0, -118);
  nearL.rotation.y = 0.2;
  world.add(nearL);

  const nearR = makeTower(54, 48, 420, 'step', currentStyle === 'dreamcore' ? M.glassTrans : M.facadeG, true, rnd);
  nearR.position.set(172, 0, -176);
  nearR.rotation.y = -0.26;
  world.add(nearR);

  /* ---------- 异常：悬浮立面片段 ---------- */
  const frags = [
    { x: -168, y: 168, z: -210, w: 110, h: 140, t: 6, ry: 0.45, rz: 0.05, rx: 0.04 },
    { x: 178, y: 132, z: -292, w: 86, h: 112, t: 5, ry: -0.62, rz: -0.05 },
    { x: 220, y: 168, z: -300, w: 170, h: 210, t: 8, ry: -0.35, rz: 0.04 },
    { x: -260, y: 240, z: -360, w: 140, h: 170, t: 6, ry: 0.7, rz: 0.08 },
  ];
  for (const f of frags) {
    const fr = makeFacadeFragment(f.w, f.h, f.t, M.facadeV);
    fr.position.set(f.x, f.y, f.z);
    fr.rotation.set(f.rx || 0, f.ry, f.rz || 0);
    world.add(fr);
    registerFloater(fr, { speed: 0.012, tumble: 0.015, bob: 2.4, bobSpeed: 0.09 });
  }

  /* ---------- 异常：横躺的摩天楼 ---------- */
  const lying = makeTower(58, 52, 300, 'slab', M.facadeH, true, rnd);
  const lyingWrap = new THREE.Group();
  lyingWrap.position.set(338, 176, -430);
  lyingWrap.rotation.set(0.12, 0.5, Math.PI / 2);
  lyingWrap.add(lying);
  world.add(lyingWrap);
  registerFloater(lyingWrap, { speed: 0.01, bob: 2.2 });

  /* ---------- 异常：倒置塔 ---------- */
  const inv = makeTower(52, 46, 280, 'taper', M.facadeG, false, rnd);
  const invWrap = new THREE.Group();
  invWrap.position.set(-186, 420, -300);
  invWrap.rotation.z = Math.PI;
  invWrap.rotation.y = 0.35;
  invWrap.add(inv);
  world.add(invWrap);
  registerFloater(invWrap, { speed: 0.011, bob: 2.6 });

  /* ---------- 异常：倾斜的整栋楼 ---------- */
  const lean = makeTower(56, 50, 340, 'slab', M.facadeV, true, rnd);
  lean.position.set(-128, 10, -190);
  lean.rotation.z = 0.26;
  lean.rotation.y = 0.15;
  world.add(lean);

  const lean2 = makeTower(44, 40, 260, 'step', M.facadeH, true, rnd);
  lean2.position.set(96, 90, -170);
  lean2.rotation.z = -0.2;
  lean2.rotation.x = 0.08;
  world.add(lean2);

  /* ---------- 异常：脱开的楼段与平台 ---------- */
  const chunks = [
    { x: -132, y: 268, z: -196, w: 66, h: 110, d: 58, r: [0.06, 0.3, 0.05] },
    { x: 168, y: 300, z: -246, w: 80, h: 60, d: 70, r: [-0.1, -0.2, 0.12] },
    { x: -238, y: 150, z: -300, w: 58, h: 84, d: 52, r: [0.1, 0.4, -0.06] },
  ];
  for (const c of chunks) {
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z);
    g.rotation.set(c.r[0], c.r[1], c.r[2]);
    addBox(g, c.w, c.h, c.d, 0, 0, 0, M.facadeV, { facade: true, edges: true, tile: 16 });
    addBox(g, c.w * 1.06, 2.4, c.d * 1.06, 0, c.h / 2, 0, M.stone3, { edges: true });
    world.add(g);
    registerFloater(g, { speed: 0.013, tumble: 0.02, bob: 2.8 });
  }

  /* ---------- 头顶：巨大的悬浮楼板 ---------- */
  const canopy = makeFacadeFragment(300, 40, 10, M.facadeH);
  canopy.position.set(-150, 344, -300);
  canopy.rotation.set(0.25, 0.2, 0.08);
  world.add(canopy);
  registerFloater(canopy, { speed: 0.014, tumble: 0.01, bob: 2.2 });

  /* ---------- 远景 -------- */
  for (let i = 0; i < 170; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 700 + rnd() * 1700;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad - 400;
    const w = 40 + rnd() * 100;
    const h = 140 + Math.pow(rnd(), 1.3) * 680;
    const d = 40 + rnd() * 100;
    addBox(world, w, h, d, x, h / 2, z, M.far);
  }

  /* ---------- 悬浮碎片 ---------- */
  for (let i = 0; i < 50; i++) {
    const s = 2 + rnd() * 10;
    const m = addBox(
      world, s, s * (0.6 + rnd() * 1.8), s * (0.6 + rnd() * 1.4),
      (rnd() - 0.5) * 800,
      20 + rnd() * 460,
      -40 - rnd() * 700,
      rnd() < 0.4 ? M.stone3 : M.stone2
    );
    m.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    registerFloater(m, {
      speed: 0.08 + rnd() * 0.18,
      tumble: 0.08 + rnd() * 0.16,
      bob: 1.5 + rnd() * 3,
      bobSpeed: 0.12 + rnd() * 0.2,
    });
  }

  /* ---------- 梦核：真实植物 ---------- */
  if (currentStyle === 'dreamcore') {
    addBotanical(world, placed, mulberry32(77113));

    // 真实 GLTF 植物：屋顶 / 平台 / 门洞基座
    if (plantReady === PLANT_FILES.length) {
      const pr = mulberry32(6619);
      const protos = plantProtos.filter(Boolean);

      for (const t of placed) {
        if (pr() < 0.08) continue;
        const n = 3 + Math.floor(pr() * 4);
        for (let k = 0; k < n; k++) {
          const proto = protos[Math.floor(pr() * protos.length)];
          const inst = proto.root.clone(true);
          const sc = 2.0 + pr() * 2.8;
          inst.scale.setScalar(sc);
          inst.position.set(
            t.x + (pr() - 0.5) * t.w * 0.72,
            t.h + 0.4 - proto.baseY * sc,
            t.z + (pr() - 0.5) * t.d * 0.72
          );
          inst.rotation.y = pr() * 6.283;
          world.add(inst);
        }
      }

      // 门洞基座
      for (let k = 0; k < 14; k++) {
        const proto = protos[Math.floor(pr() * protos.length)];
        const inst = proto.root.clone(true);
        const sc = 2.6 + pr() * 3.2;
        inst.scale.setScalar(sc);
        inst.position.set(
          (pr() - 0.5) * 300,
          44 - proto.baseY * sc,
          GATE.z + 40 + pr() * 150
        );
        inst.rotation.y = pr() * 6.283;
        world.add(inst);
      }
    }
  }

  return world;
}

/* ---------------------------------- scene ---------------------------------- */

let scene = null;
let exteriorScene = null;
let interiorScene = null;

function buildExterior() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(PAL.sky);
  s.fog = new THREE.FogExp2(PAL.fog, PAL.fogDensity);
  if (currentStyle === 'dreamcore' && hdrReady) {
    s.background = hdrTex;
    s.backgroundIntensity = 1.25;
    s.environment = hdrEnv;
  } else {
    const skyTex = makeSkyTexture(currentStyle);
    addSky(s, skyTex);
    const pmrem = new THREE.PMREMGenerator(renderer);
    s.environment = pmrem.fromEquirectangular(skyTex).texture;
    pmrem.dispose();
  }

  s.add(new THREE.HemisphereLight(PAL.hemiSky, PAL.hemiGround, PAL.hemi));

  const key = new THREE.DirectionalLight(PAL.keyColor, PAL.keyIntensity);
  key.position.set(-720, 560, 520);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.camera.left = -520;
  key.shadow.camera.right = 520;
  key.shadow.camera.top = 520;
  key.shadow.camera.bottom = -520;
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 2600;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 4;
  s.add(key);

  const fill = new THREE.DirectionalLight(PAL.fillColor, PAL.fillIntensity);
  fill.position.set(380, 220, -420);
  s.add(fill);

  const sky = new THREE.DirectionalLight(0xffffff, 0.4);
  sky.position.set(0, 400, 0);
  s.add(sky);

  // 无地面：楼体一直向下延伸，直到被雾吞没

  const world = buildWorld();
  world.traverse((o) => {
    if (o.isMesh) {
      o.receiveShadow = true;
      if (o.geometry && o.geometry.parameters && o.geometry.parameters.height > 30) o.castShadow = true;
    }
  });
  s.add(world);

  /* 主题附加元素 */
  if (currentStyle === 'soft' || currentStyle === 'dreamcore') {
    // 半透明白色缎带，漂浮在楼群之间
    const rr = mulberry32(9182);
    for (let i = 0; i < 10; i++) {
      const pts = [];
      for (let k = 0; k < 5; k++) {
        pts.push(new THREE.Vector3(
          (rr() - 0.5) * 1200,
          50 + rr() * 320,
          -1100 + rr() * 1000
        ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 90, 1.6 + rr() * 3.2, 8, false);
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, transparent: true, opacity: 0.32,
        roughness: 0.06, metalness: 0, envMapIntensity: 2.4,
        depthWrite: false, side: THREE.DoubleSide, fog: false,
      });
      s.add(new THREE.Mesh(geo, mat));
    }
  } else if (currentStyle === 'dark') {
    // 冷色的发光细带，强化深空感
    const rr = mulberry32(3311);
    const neon = new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.85, fog: false });
    const flare = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
    );
    flare.position.set(0, 150, -430);
    s.add(flare);

    for (let i = 0; i < 18; i++) {
      const x = (rr() - 0.5) * 900;
      const z = -350 - rr() * 900;
      const h = 120 + rr() * 420;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.2), neon);
      m.position.set(x, h / 2 + 40, z);
      s.add(m);
    }
  }

  return s;
}

/* -------------------------------- interior --------------------------------- */

function buildInterior() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xffffff);
  s.fog = new THREE.FogExp2(0xffffff, 0.0017);

  s.add(new THREE.AmbientLight(0xffffff, 1.6));
  s.add(new THREE.HemisphereLight(0xffffff, 0xeef6fd, 1.3));

  const screenMat = new THREE.MeshBasicMaterial({ map: makeScreenTexture(), fog: true });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xdfe4e9, roughness: 0.55, metalness: 0.25 });
  const glowMat = new THREE.MeshBasicMaterial({
    map: makeRadialTextureStops([
      [0, 'rgba(150,198,240,0.3)'],
      [0.4, 'rgba(186,216,244,0.14)'],
      [1, 'rgba(214,232,248,0)'],
    ]),
    transparent: true,
    depthWrite: false,
    fog: false,
  });

  const r = mulberry32(88121);

  // 三盏淡蓝点光，给白色空间一点冷调
  for (const p of [[-70, 26, -40], [80, 34, 40], [0, 20, -150]]) {
    const pl = new THREE.PointLight(0xcfe8ff, 900, 420, 2);
    pl.position.set(p[0], p[1], p[2]);
    s.add(pl);
  }

  function screen(x, y, z, w, ry) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const h = w * (0.56 + r() * 0.18);

    addBox(g, w + 1.6, h + 1.6, 1.0, 0, 0, 0, frameMat, { edges: true });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
    face.position.z = 0.55;
    g.add(face);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.8, h * 2.1), glowMat);
    glow.position.z = -0.9;
    g.add(glow);
    s.add(g);

    // 屏幕向上长出的天线
    const n = 1;
    for (let k = 0; k < n; k++) {
      const end = new THREE.Vector3(x + (r() - 0.5) * w * 0.85, y - h / 2, z + (r() - 0.5) * 3);
      const len = 28 + r() * 78;
      const start = end.clone().add(new THREE.Vector3(
        (r() - 0.5) * len * 1.1,
        -len,
        (r() - 0.5) * len
      ));
      addAntenna(s, start, end, M.antenna);
    }
  }

  // 大小不一的悬浮屏幕
  for (let i = 0; i < 56; i++) {
    const w = 6 + Math.pow(r(), 1.6) * 40;
    const x = (r() - 0.5) * 340;
    const y = 26 + Math.pow(r(), 1.3) * 66;
    const z = 190 - r() * 460;
    screen(x, y, z, w, (r() - 0.5) * 0.7);
  }
  // 近处两件大的
  screen(-58, 34, 96, 56, 0.32);
  screen(74, 44, 36, 44, -0.4);

  // 远处的几件，被雾吃掉
  for (let i = 0; i < 14; i++) {
    screen((r() - 0.5) * 500, 26 + r() * 60, -280 - r() * 320, 30 + r() * 50, (r() - 0.5) * 0.6);
  }

  return s;
}

/* --------------------------------- states ---------------------------------- */

let mode = 'exterior';
let yaw = 0, pitch = 0.06;
let fade = 0, fadeTarget = 0;

const vel = { f: 0, s: 0, l: 0 };

let state = {
  t: 0,
  from: new THREE.Vector3(),
  to: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  qFrom: new THREE.Quaternion(),
  qTo: new THREE.Quaternion(),
};

function setFade(v) {
  fade = v;
  fadeEl.style.opacity = String(v);
}

const gateDist = () => Math.hypot(camera.position.x - GATE.x, camera.position.z - (GATE.z + GATE.d / 2));

function startEnter() {
  if (mode !== 'exterior') return;
  mode = 'entering';
  state.t = 0;
  state.from.copy(camera.position);
  // 沿当前视线方向直接加速冲入，不做转向
  state.dir = new THREE.Vector3(
    -Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  ).normalize();

  // 冲刺距离按到门洞的实际距离确定
  const target = new THREE.Vector3(GATE.x, 150, GATE.z + GATE.d / 2);
  const D = camera.position.distanceTo(target);
  state.dist = D + 90;
  state.fadeAt = state.dist * 0.6;
  state.dur = clamp(D / 240, 1.2, 3.0);

  enterEl.classList.remove('show');
  hintEl.style.opacity = '0';
}

function startExit() {
  if (mode !== 'interior') return;
  mode = 'exiting';
  state.t = 0;
  state.from.copy(camera.position);
  state.to.set(GATE.x, 150, GATE.z + 280);
  state.qFrom.copy(camera.quaternion);

  const look = new THREE.Object3D();
  look.position.copy(state.to);
  look.lookAt(new THREE.Vector3(GATE.x, 170, GATE.z));
  state.qTo.copy(look.quaternion);
}

/* --------------------------------- controls -------------------------------- */

const keys = {};
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === ' ') e.preventDefault();
  if (k === 'e' && mode === 'exterior' && gateDist() < 400) startEnter();
  if (k === 'escape' && mode === 'interior') startExit();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

let dragging = false;
let lastX = 0, lastY = 0;
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX; lastY = e.clientY;
  canvas.classList.add('dragging');
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  yaw = clamp(yaw - dx * 0.0022, -1.5, 1.5);
  pitch = clamp(pitch - dy * 0.0020, -0.6, 0.75);
});
const stopDrag = () => { dragging = false; canvas.classList.remove('dragging'); };
canvas.addEventListener('pointerup', stopDrag);
canvas.addEventListener('pointercancel', stopDrag);

const SPEED = 30;

function updateExterior(dt, time) {
  const fwd = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
  const str = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  const lift = (keys[' '] ? 1 : 0) - (keys['shift'] ? 1 : 0);

  const k = Math.min(1, dt * 4.0);
  vel.f += (fwd * SPEED - vel.f) * k;
  vel.s += (str * SPEED * 0.8 - vel.s) * k;
  vel.l += (lift * SPEED * 0.7 - vel.l) * k;

  const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

  camera.position.addScaledVector(dir, vel.f * dt);
  camera.position.addScaledVector(right, vel.s * dt);
  camera.position.y += vel.l * dt;

  camera.position.x = clamp(camera.position.x, -560, 560);
  camera.position.z = clamp(camera.position.z, -1240, 260);
  camera.position.y = clamp(camera.position.y, 12, 340);

  camera.position.y += Math.sin(time * 2.2) * 0.06; // 轻微悬浮

  if (groundMesh) {
    groundMesh.position.x = camera.position.x;
    groundMesh.position.z = camera.position.z;
  }

  camera.rotation.set(pitch, yaw, 0);

  const facing = new THREE.Vector3(
    -Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  );
  const toGate = new THREE.Vector3(GATE.x - camera.position.x, 150 - camera.position.y, GATE.z - camera.position.z).normalize();
  const near = gateDist() < 460 && facing.dot(toGate) > 0.35;
  enterEl.classList.toggle('show', near);
  hintEl.style.opacity = near ? '0' : '1';
}

function updateInterior(dt, time) {
  const fwd = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
  const str = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);

  const k = Math.min(1, dt * 5);
  vel.f += (fwd * 9 - vel.f) * k;
  vel.s += (str * 9 - vel.s) * k;

  const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  camera.position.addScaledVector(dir, vel.f * dt);
  camera.position.addScaledVector(right, vel.s * dt);

  camera.position.x = clamp(camera.position.x, -98, 98);
  camera.position.z = clamp(camera.position.z, -270, 296);
  camera.position.y = 1.7 + Math.sin(time * 6) * 0.012 * Math.min(1, Math.abs(vel.f) / 9);

  if (interiorGround) {
    interiorGround.position.x = camera.position.x;
    interiorGround.position.z = camera.position.z;
  }

  camera.rotation.set(pitch, yaw, 0);
  hintEl.style.opacity = '1';
}

function updateEntering(dt) {
  state.t += dt;
  const t = Math.min(1, state.t / (state.dur || 2.2));

  // 加速冲刺：先慢后快，方向保持视线方向
  const dist = (state.dist || 460) * t * t;
  camera.position.copy(state.from).addScaledVector(state.dir, dist);

  if (dist > (state.fadeAt || 0)) {
    fadeTarget = 1;
    fade += (1 - fade) * Math.min(1, dt * 6);
    fadeEl.style.opacity = String(fade);
  }

  if (t >= 1) {
    if (!interiorScene) interiorScene = buildInterior();
    scene = interiorScene;
    mode = 'interior';
    camera.position.set(0, 1.7, 250);
    camera.rotation.set(0, 0, 0);
    yaw = 0; pitch = 0; vel.f = 0; vel.s = 0; vel.l = 0;
    setFade(1);
    setTimeout(() => { fadeTarget = 0; }, 60);
    hintEl.style.opacity = '1';
    hintEl.innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 行走 · 拖动环视 · <kbd>Esc</kbd> 返回';
    enterEl.classList.remove('show');
  }
}

function updateExiting(dt) {
  state.t += dt;
  const t = Math.min(1, state.t / 2.6);
  const e = smooth(t);

  if (t < 0.45) {
    fade += (1 - fade) * Math.min(1, dt * 8);
    fadeEl.style.opacity = String(fade);
  }

  camera.position.lerpVectors(state.from, state.to, e);
  camera.quaternion.slerpQuaternions(state.qFrom, state.qTo, e);

  if (t >= 1) {
    mode = 'exterior';
    scene = exteriorScene;
    camera.position.set(GATE.x, 150, GATE.z + 280);
    camera.rotation.set(0, 0, 0);
    yaw = 0; pitch = 0; vel.f = 0; vel.s = 0; vel.l = 0;
    setFade(1);
    setTimeout(() => { fadeTarget = 0; }, 60);
    hintEl.innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动 · <kbd>Space</kbd>/<kbd>Shift</kbd> 升降 · 拖动环视 · 飞入中央开口';
  }
}

/* ----------------------------------- loop ---------------------------------- */

const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
if (renderer.capabilities.isWebGL2) {
  composer.renderTarget1.samples = 4;
  composer.renderTarget2.samples = 4;
}
const renderPass = new RenderPass(null, camera);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight), 0.4, 0.7, 0.88
);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);
applyBloom(currentStyle);

function applyBloom(name) {
  const b = (STYLES[name] && STYLES[name].bloom) || [0.4, 0.7, 0.88];
  bloomPass.strength = b[0];
  bloomPass.radius = b[1];
  bloomPass.threshold = b[2];
}

const clock = new THREE.Clock();

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  if (mode === 'exterior' || mode === 'entering') animateFloat(time);

  if (mode === 'exterior') updateExterior(dt, time);
  else if (mode === 'interior') updateInterior(dt, time);
  else if (mode === 'entering') updateEntering(dt);
  else if (mode === 'exiting') updateExiting(dt);

  if (mode === 'exterior' || mode === 'interior') {
    if (fade !== fadeTarget) {
      fade += (fadeTarget - fade) * Math.min(1, dt * 6);
      if (Math.abs(fade - fadeTarget) < 0.002) fade = fadeTarget;
      fadeEl.style.opacity = String(fade);
    }
  }

  renderPass.scene = scene;
  renderPass.camera = camera;
  composer.render();
}

function disposeScene(s) {
  if (!s) return;
  s.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) m.dispose();
    }
  });
}

function applyStyle(name) {
  if (!STYLES[name]) return;
  currentStyle = name;
  PAL = { ...STYLES[name] };
  document.body.classList.toggle('dark', name === 'dark');
  document.body.classList.toggle('glitch', name === 'glitch');
  document.querySelectorAll('nav.styles button').forEach((b) => {
    b.classList.toggle('on', b.dataset.s === name);
  });

  if (mode !== 'exterior') {
    mode = 'exterior';
    camera.position.set(START.x, START.y, START.z);
    yaw = 0; pitch = 0.18;
  }

  applyBloom(name);
  renderer.toneMapping = name === 'dreamcore' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = name === 'dreamcore' ? 1.0 : 1.0;

  const pos = camera.position.clone();
  const rot = camera.rotation.clone();
  disposeScene(exteriorScene);
  interiorScene = null;
  exteriorScene = buildExterior();
  scene = exteriorScene;
  camera.position.copy(pos);
  camera.rotation.copy(rot);
}

document.querySelectorAll('nav.styles button').forEach((b) => {
  b.addEventListener('click', () => applyStyle(b.dataset.s));
});

exteriorScene = buildExterior();
scene = exteriorScene;
camera.position.set(START.x, START.y, START.z);
camera.rotation.set(pitch, 0, 0);
setFade(0);

window.__wc = {
  camera,
  startEnter,
  scene: () => scene,
  get mode() { return mode; },
  goto(x, y, z) { camera.position.set(x, y, z); },
  look(y, p) { yaw = y; pitch = p; },
  clearFade() { fade = 0; fadeTarget = 0; fadeEl.style.opacity = '0'; },
  skipToInterior() {
    if (!interiorScene) interiorScene = buildInterior();
    scene = interiorScene;
    mode = 'interior';
    camera.position.set(0, 1.7, 250);
    camera.rotation.set(0, 0, 0);
    yaw = 0; pitch = 0;
    fade = 0; fadeTarget = 0; fadeEl.style.opacity = '0';
    enterEl.classList.remove('show');
    hintEl.innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 行走 · 拖动环视 · <kbd>Esc</kbd> 返回';
    return 'interior';
  },
  skipToExterior() {
    scene = exteriorScene;
    mode = 'exterior';
    camera.position.set(START.x, START.y, START.z);
    camera.rotation.set(0.06, 0, 0);
    yaw = 0; pitch = 0.06;
    fade = 0; fadeTarget = 0; fadeEl.style.opacity = '0';
    hintEl.innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动 · <kbd>Space</kbd>/<kbd>Shift</kbd> 升降 · 拖动环视 · 飞入中央开口';
    return 'exterior';
  },
  reset() {
    camera.position.set(START.x, START.y, START.z);
    camera.rotation.set(0.06, 0, 0);
    yaw = 0; pitch = 0.06;
  },
};

renderer.setAnimationLoop(tick);
