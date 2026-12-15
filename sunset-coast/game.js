/* Sunset Coast — an original open-world crime sandbox set in the fictional city of Port Solano. */
'use strict';
(() => {

// =====================================================================
// CONSTANTS & UTILS
// =====================================================================
const BLOCK = 70, HR = 8, N = 10, CITY = N * BLOCK, LANE = 3.8;
const SHORE = 790, BEACH_X0 = CITY + HR;
const X_MIN = -70, X_MAX = 1100, Z_MIN = -70, Z_MAX = CITY + 70;
const MAP_X0 = -80, MAP_X1 = 960, MAP_Z0 = -80, MAP_Z1 = CITY + 80;
const PIER = { x0: 760, x1: 905, z0: 345, z1: 355 };
const PARKS = new Set(['3,7', '6,1', '1,5', '9,4']);

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const $ = id => document.getElementById(id);

// =====================================================================
// RENDERER / SCENE
// =====================================================================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const IS_TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
if (IS_TOUCH) document.body.classList.add('touch');
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9fd4ff, IS_TOUCH ? 90 : 120, IS_TOUCH ? 380 : 520);
scene.background = new THREE.Color(0x9fd4ff);
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.25, 2000);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7a6a55, 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 500 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const flashLight = new THREE.PointLight(0xffc070, 0, 14);
scene.add(flashLight);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const matCache = {};
function lam(color, opts) {
  const k = color + (opts ? JSON.stringify(opts) : '');
  return matCache[k] || (matCache[k] = new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})));
}
function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// =====================================================================
// GEOMETRY BUILDER (merged boxes with world-scaled UVs + vertex colors)
// =====================================================================
const TEXW = 32;
class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, nrm, uvs, col) {
    for (const [v, uv] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) {
      this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.u.push(uv[0], uv[1]); this.c.push(col.r, col.g, col.b);
    }
  }
  box(x0, y0, z0, x1, y1, z1, color, opt = {}) {
    const col = color.isColor ? color : new THREE.Color(color);
    const off = opt.uoff || 0, T = opt.tex || TEXW;
    const v0 = y0 / T, v1 = y1 / T, W = (x1 - x0) / T, D = (z1 - z0) / T;
    const flat = [[0.002, 0.002], [0.002, 0.002], [0.002, 0.002], [0.002, 0.002]];
    const wall = (len) => opt.flat ? flat : [[off, v0], [off + len, v0], [off + len, v1], [off, v1]];
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], wall(D), col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], wall(D), col);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], wall(W), col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], wall(W), col);
    if (!opt.noTop) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], flat, opt.topColor ? new THREE.Color(opt.topColor) : col);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}
// merge arbitrary geometries (applies a color to each)
function mergeColored(list) {
  const p = [], n = [], c = [];
  for (const [geo, color, mtx] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (mtx) g.applyMatrix4(mtx);
    const col = new THREE.Color(color);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    for (let i = 0; i < pa.length; i++) { p.push(pa[i]); n.push(na[i]); }
    for (let i = 0; i < pa.length / 3; i++) c.push(col.r, col.g, col.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));

// =====================================================================
// TEXTURES
// =====================================================================
function windowTex(lit) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = lit ? '#000' : '#fff'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = i * 32, y = j * 32;
      if (lit) { if (Math.random() < 0.38) { g.fillStyle = pick(['#ffd98a', '#ffe7b0', '#bfe3ff', '#ffc070']); g.fillRect(x + 6, y + 6, 20, 18); } }
      else {
        const gr = g.createLinearGradient(x, y, x + 20, y + 20); gr.addColorStop(0, '#5b7088'); gr.addColorStop(1, '#22303e');
        g.fillStyle = gr; g.fillRect(x + 6, y + 6, 20, 18);
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 6, y + 6, 20, 2);
      }
    }
  });
}
function glassTex(lit) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = lit ? '#000' : '#7f8c99'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = i * 32, y = j * 32;
      if (lit) { if (Math.random() < 0.3) { g.fillStyle = pick(['#ffe3a0', '#cfe8ff', '#fff']); g.fillRect(x + 2, y, 30, 30); } }
      else {
        const gr = g.createLinearGradient(x, y, x + 32, y + 32);
        const b = 50 + Math.random() * 40;
        gr.addColorStop(0, `rgb(${b},${b + 30},${b + 55})`); gr.addColorStop(1, `rgb(${b - 25},${b},${b + 25})`);
        g.fillStyle = gr; g.fillRect(x + 2, y, 30, 30);
      }
    }
  });
}
const dotTex = canvasTex(64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
}, false);

const matWall = new THREE.MeshLambertMaterial({ map: windowTex(false), emissiveMap: windowTex(true), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true });
const matGlass = new THREE.MeshPhongMaterial({ map: glassTex(false), emissiveMap: glassTex(true), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, shininess: 90, specular: 0x667788 });
const matPlain = new THREE.MeshLambertMaterial({ vertexColors: true });
const matNeon = new THREE.MeshBasicMaterial({ vertexColors: true });

// =====================================================================
// COLLIDERS
// =====================================================================
const buildings = []; // {x0,x1,z0,z1,h}
const GRID = 35, grid = new Map();
let stamp = 0;
function addCollider(r) {
  buildings.push(r);
  for (let ix = Math.floor(r.x0 / GRID); ix <= Math.floor(r.x1 / GRID); ix++)
    for (let iz = Math.floor(r.z0 / GRID); iz <= Math.floor(r.z1 / GRID); iz++) {
      const k = ix * 10007 + iz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r);
    }
}
const nearBuf = [];
function collidersNear(x, z) {
  nearBuf.length = 0; stamp++;
  const ix = Math.floor(x / GRID), iz = Math.floor(z / GRID);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const l = grid.get((ix + a) * 10007 + iz + b); if (!l) continue;
    for (const r of l) if (r._s !== stamp) { r._s = stamp; nearBuf.push(r); }
  }
  return nearBuf;
}
// push a circle out of buildings; returns collision normal (or null)
function pushCircle(o, r, y = 0) {
  let hit = null;
  for (const b of collidersNear(o.x, o.z)) {
    if (y > b.h) continue;
    const cx = clamp(o.x, b.x0, b.x1), cz = clamp(o.z, b.z0, b.z1);
    let dx = o.x - cx, dz = o.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); dx /= d; dz /= d; o.x = cx + dx * r; o.z = cz + dz * r; hit = { nx: dx, nz: dz }; }
    else {
      const pen = [o.x - b.x0, b.x1 - o.x, o.z - b.z0, b.z1 - o.z]; const m = Math.min(...pen);
      if (m === pen[0]) { o.x = b.x0 - r; hit = { nx: -1, nz: 0 }; } else if (m === pen[1]) { o.x = b.x1 + r; hit = { nx: 1, nz: 0 }; }
      else if (m === pen[2]) { o.z = b.z0 - r; hit = { nx: 0, nz: -1 }; } else { o.z = b.z1 + r; hit = { nx: 0, nz: 1 }; }
    }
  }
  o.x = clamp(o.x, X_MIN, X_MAX); o.z = clamp(o.z, Z_MIN, Z_MAX);
  return hit;
}
function rayAABB(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = Infinity;
  const o = [ox, oy, oz], d = [dx, dy, dz], mn = [x0, y0, z0], mx = [x1, y1, z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) return Infinity; }
    else {
      let t1 = (mn[i] - o[i]) / d[i], t2 = (mx[i] - o[i]) / d[i];
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}
function rayBuildings(ox, oy, oz, dx, dy, dz, max) {
  let best = max;
  for (const b of buildings) {
    const t = rayAABB(ox, oy, oz, dx, dy, dz, b.x0, 0, b.z0, b.x1, b.h, b.z1);
    if (t < best) best = t;
  }
  if (dy < 0) { const tg = -oy / dy; if (tg < best) best = tg; }
  return best;
}
function lineOfSight(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
  if (L < 0.01) return true;
  return rayBuildings(ax, ay, az, dx / L, dy / L, dz / L, L) >= L - 0.3;
}

// =====================================================================
// WORLD GENERATION
// =====================================================================
function district(bi, bj) {
  if (PARKS.has(bi + ',' + bj)) return 'park';
  if (bi >= 8) return 'beach';
  if (Math.hypot(bi - 4.5, bj - 4.5) < 2.3) return 'downtown';
  if (bi <= 2) return 'residential';
  return 'midtown';
}
function areaName(x, z) {
  if (x > SHORE + 5) return 'Open Waters';
  if (x > PIER.x0 - 5 && z > PIER.z0 - 6 && z < PIER.z1 + 6) return 'Solano Pier';
  if (x > BEACH_X0) return 'Palmetto Beach';
  const bi = x / BLOCK, bj = z / BLOCK;
  if (bi >= 8) return 'Coral Strip';
  if (Math.hypot(bi - 5, bj - 5) < 2.4) return 'Downtown Solano';
  if (bi < 3) return bj > 5 ? 'Mangrove Heights' : 'Cypress Grove';
  if (bj < 2.5) return 'Old Port';
  if (bj > 7.5) return 'Little Caribe';
  return 'Midtown';
}
function blockRect(bi, bj) { return { x0: bi * BLOCK + HR, x1: (bi + 1) * BLOCK - HR, z0: bj * BLOCK + HR, z1: (bj + 1) * BLOCK - HR }; }
function sidewalkPt(bi, bj, side, t = 0.5) {
  const r = blockRect(bi, bj), o = 1.5;
  if (side === 's') return { x: lerp(r.x0, r.x1, t), z: r.z0 + o, face: 0 };
  if (side === 'n') return { x: lerp(r.x0, r.x1, t), z: r.z1 - o, face: Math.PI };
  if (side === 'w') return { x: r.x0 + o, z: lerp(r.z0, r.z1, t), face: Math.PI / 2 };
  return { x: r.x1 - o, z: lerp(r.z0, r.z1, t), face: -Math.PI / 2 };
}
const RAMPS = [
  { x: 735, z: 200, a: 0, L: 14, W: 6, H: 3.2 }, { x: 735, z: 520, a: Math.PI, L: 14, W: 6, H: 3.2 },
  { x: 750, z: 650, a: 0, L: 18, W: 7, H: 4.5 }, { x: -40, z: 300, a: 0, L: 16, W: 6, H: 3.8 },
  { x: 300, z: -40, a: Math.PI / 2, L: 16, W: 6, H: 3.8 }, { x: 500, z: CITY + 40, a: -Math.PI / 2, L: 16, W: 6, H: 3.8 },
];
function rampHeight(x, z) {
  let best = -1;
  for (const r of RAMPS) {
    const fx = Math.sin(r.a), fz = Math.cos(r.a), dx = x - r.x, dz = z - r.z;
    const f = dx * fx + dz * fz, l = dx * fz - dz * fx;
    if (f > 0 && f < r.L && Math.abs(l) < r.W / 2) best = Math.max(best, r.H * f / r.L);
  }
  return best;
}
function groundHeight(x, z) {
  const rh = rampHeight(x, z); if (rh >= 0) return rh;
  if (x > PIER.x0 && x < PIER.x1 && z > PIER.z0 && z < PIER.z1) return clamp((x - PIER.x0) / 12, 0, 1) * 1.4;
  if (x < 0 || z < 0 || x > CITY || z > CITY) return 0;
  const lx = x % BLOCK, lz = z % BLOCK;
  if (lx > HR && lx < BLOCK - HR && lz > HR && lz < BLOCK - HR) return 0.2;
  return 0;
}
const inWater = (x, z) => x > SHORE && !(x > PIER.x0 && x < PIER.x1 && z > PIER.z0 && z < PIER.z1);

const PALETTES = {
  midtown: [0xe8dcc4, 0xd9c7a7, 0xc9c3b8, 0xd88c6a, 0xb8a58a, 0xeae4d6, 0x9fb0b8, 0xcf9f7a],
  beach: [0xf7a1c4, 0x6fd6c9, 0xa8e6cf, 0xffe08a, 0xf5f1e6, 0xc7b3f2, 0xffbe98, 0x8fd3ff],
  resid: [0xf2e6cf, 0xe9d3b5, 0xcfe3e8, 0xf5d0c5, 0xe2ecd0, 0xfff3d6],
  glass: [0x9fc7e0, 0x7fb5c9, 0xb8c6d4, 0x8fa8c0, 0xa8d8d0, 0xc8d0dc],
  neon: [0xff3fa4, 0x22e6ff, 0xffb000, 0x9b5cff, 0x3dff9b]
};
const palms = [], lamps = [], storeSigns = [];

function buildWorld() {
  const wall = new GeoBuilder(), glass = new GeoBuilder(), plain = new GeoBuilder(), neon = new GeoBuilder();
  const SIDEWALK = 0xbab4a8, GRASS = 0x6fae4f;

  // ground planes
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), lam(0x5f9d45));
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.3; grass.receiveShadow = true; scene.add(grass);
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(CITY + 2 * HR, CITY + 2 * HR), lam(0x3b3d42));
  asphalt.rotation.x = -Math.PI / 2; asphalt.position.set(CITY / 2, -0.04, CITY / 2); asphalt.receiveShadow = true; scene.add(asphalt);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(SHORE + 60 - BEACH_X0, CITY + 900), lam(0xeed9a8));
  sand.rotation.x = -Math.PI / 2; sand.position.set((BEACH_X0 + SHORE + 60) / 2, 0.0, CITY / 2); sand.receiveShadow = true; scene.add(sand);

  // lane markings + crosswalks
  for (let line = 0; line <= N; line++) for (let s = 0; s < N; s++) {
    const a = s * BLOCK + HR, b = (s + 1) * BLOCK - HR, c = line * BLOCK;
    for (let t = a + 2; t < b - 2; t += 6) {
      plain.box(t, 0.0, c - 0.12, t + 3, 0.025, c + 0.12, 0xf2c94c, { flat: true });
      plain.box(c - 0.12, 0.0, t, c + 0.12, 0.025, t + 3, 0xf2c94c, { flat: true });
    }
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = i * BLOCK, z = j * BLOCK;
    for (let k = -3; k <= 3; k++) {
      const o = k * 2.2;
      plain.box(x + o - 0.5, 0, z - HR - 3, x + o + 0.5, 0.025, z - HR - 0.3, 0xeeeeee, { flat: true });
      plain.box(x + o - 0.5, 0, z + HR + 0.3, x + o + 0.5, 0.025, z + HR + 3, 0xeeeeee, { flat: true });
      plain.box(x - HR - 3, 0, z + o - 0.5, x - HR - 0.3, 0.025, z + o + 0.5, 0xeeeeee, { flat: true });
      plain.box(x + HR + 0.3, 0, z + o - 0.5, x + HR + 3, 0.025, z + o + 0.5, 0xeeeeee, { flat: true });
    }
  }

  for (let bi = 0; bi < N; bi++) for (let bj = 0; bj < N; bj++) {
    const r = blockRect(bi, bj), d = district(bi, bj);
    plain.box(r.x0, 0, r.z0, r.x1, 0.2, r.z1, SIDEWALK, { flat: true });
    // street lamps at corners
    for (const [lx, lz] of [[r.x0 + 0.6, r.z0 + 0.6], [r.x1 - 0.6, r.z1 - 0.6]]) lamps.push([lx, lz]);
    const lx0 = r.x0 + 3.5, lx1 = r.x1 - 3.5, lz0 = r.z0 + 3.5, lz1 = r.z1 - 3.5;
    if (d === 'park') {
      plain.box(r.x0 + 2.5, 0.2, r.z0 + 2.5, r.x1 - 2.5, 0.24, r.z1 - 2.5, GRASS, { flat: true });
      plain.box((r.x0 + r.x1) / 2 - 1.5, 0.24, r.z0 + 2.5, (r.x0 + r.x1) / 2 + 1.5, 0.26, r.z1 - 2.5, 0xd8c9a3, { flat: true });
      plain.box(r.x0 + 2.5, 0.24, (r.z0 + r.z1) / 2 - 1.5, r.x1 - 2.5, 0.26, (r.z0 + r.z1) / 2 + 1.5, 0xd8c9a3, { flat: true });
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      plain.box(cx - 4, 0.2, cz - 4, cx + 4, 0.9, cz + 4, 0xe6e0d0, { flat: true });
      plain.box(cx - 3.4, 0.9, cz - 3.4, cx + 3.4, 0.95, cz + 3.4, 0x48b8d8, { flat: true });
      plain.box(cx - 0.4, 0.9, cz - 0.4, cx + 0.4, 2.6, cz + 0.4, 0xe6e0d0, { flat: true });
      addCollider({ x0: cx - 4, x1: cx + 4, z0: cz - 4, z1: cz + 4, h: 0.9 });
      for (let k = 0; k < 14; k++) {
        const px = rand(lx0, lx1), pz = rand(lz0, lz1);
        if (Math.abs(px - cx) < 6 && Math.abs(pz - cz) < 6) continue;
        if (Math.abs(px - cx) < 2.5 || Math.abs(pz - cz) < 2.5) continue;
        palms.push([px, 0.24, pz, rand(0.8, 1.25)]);
      }
      continue;
    }
    if (d === 'residential') {
      plain.box(lx0, 0.2, lz0, lx1, 0.23, lz1, GRASS, { flat: true });
      const hw = (lx1 - lx0) / 2, hd = (lz1 - lz0) / 2;
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const qx0 = lx0 + a * hw, qz0 = lz0 + b * hd;
        const w = rand(10, 15), dd = rand(9, 13), h = rand(4, 8);
        const x0 = qx0 + (a ? hw - w - 2 : 2), z0 = qz0 + (b ? hd - dd - 2 : 2);
        const col = pick(PALETTES.resid);
        wall.box(x0, 0.2, z0, x0 + w, h, z0 + dd, col, { uoff: Math.random(), topColor: 0xb05a3c });
        wall.box(x0 - 0.3, h, z0 - 0.3, x0 + w + 0.3, h + 0.6, z0 + dd + 0.3, 0xb05a3c, { flat: true });
        addCollider({ x0, x1: x0 + w, z0, z1: z0 + dd, h: h + 0.6 });
        palms.push([qx0 + (a ? 3 : hw - 3), 0.23, qz0 + (b ? 3 : hd - 3), rand(0.6, 0.9)]);
      }
      continue;
    }
    // urban lots: subdivide
    const splits = [];
    const mode = d === 'downtown' ? pick([1, 1, 2, 4]) : pick([2, 3, 4, 4]);
    const W = lx1 - lx0, D = lz1 - lz0;
    if (mode === 1) splits.push([lx0, lz0, lx1, lz1]);
    else if (mode === 2) { if (Math.random() < .5) splits.push([lx0, lz0, lx0 + W / 2 - 1, lz1], [lx0 + W / 2 + 1, lz0, lx1, lz1]); else splits.push([lx0, lz0, lx1, lz0 + D / 2 - 1], [lx0, lz0 + D / 2 + 1, lx1, lz1]); }
    else if (mode === 3) splits.push([lx0, lz0, lx1, lz0 + D / 2 - 1], [lx0, lz0 + D / 2 + 1, lx0 + W / 2 - 1, lz1], [lx0 + W / 2 + 1, lz0 + D / 2 + 1, lx1, lz1]);
    else splits.push([lx0, lz0, lx0 + W / 2 - 1, lz0 + D / 2 - 1], [lx0 + W / 2 + 1, lz0, lx1, lz0 + D / 2 - 1], [lx0, lz0 + D / 2 + 1, lx0 + W / 2 - 1, lz1], [lx0 + W / 2 + 1, lz0 + D / 2 + 1, lx1, lz1]);
    for (const [x0, z0, x1, z1] of splits) {
      if (d === 'downtown') {
        const pod = rand(8, 14), h = rand(45, 150) * (mode === 1 ? 1.15 : 1);
        wall.box(x0, 0.2, z0, x1, pod, z1, pick(PALETTES.midtown), { uoff: Math.random() });
        const ins = rand(1, 3);
        const gc = pick(PALETTES.glass);
        glass.box(x0 + ins, pod, z0 + ins, x1 - ins, h, z1 - ins, gc, { uoff: Math.random() });
        if (Math.random() < .6) {
          const i2 = ins + rand(3, 6);
          if (x1 - x0 - 2 * i2 > 6 && z1 - z0 - 2 * i2 > 6) glass.box(x0 + i2, h, z0 + i2, x1 - i2, h + rand(10, 30), z1 - i2, gc, { uoff: Math.random() });
        }
        if (Math.random() < .5) neon.box(x0 + ins - 0.1, h - 1.2, z0 + ins - 0.1, x1 - ins + 0.1, h - 0.7, z1 - ins + 0.1, pick(PALETTES.neon), { flat: true, noTop: true });
        addCollider({ x0, x1, z0, z1, h });
      } else if (d === 'beach') {
        const h = rand(8, 26), col = pick(PALETTES.beach), acc = pick([0xffffff, ...PALETTES.beach]);
        wall.box(x0, 0.2, z0, x1, h, z1, col, { uoff: Math.random() });
        wall.box(x0 - 0.4, h - 1.6, z0 - 0.4, x1 + 0.4, h - 0.6, z1 + 0.4, acc, { flat: true });
        wall.box(x0 + 0.5, h, z0 + 0.5, x1 - 0.5, h + 1.2, z1 - 0.5, acc, { flat: true });
        if (Math.random() < .5) { const cx = (x0 + x1) / 2; wall.box(cx - 1.2, h, z0 - 0.5, cx + 1.2, h + rand(4, 8), z0 + 1.5, acc, { flat: true }); }
        neon.box(x0 - 0.5, h - 0.55, z0 - 0.5, x1 + 0.5, h - 0.25, z1 + 0.5, pick(PALETTES.neon), { flat: true, noTop: true });
        neon.box(x0 - 0.45, 3.6, z0 - 0.45, x1 + 0.45, 3.85, z1 + 0.45, pick(PALETTES.neon), { flat: true, noTop: true });
        addCollider({ x0, x1, z0, z1, h });
      } else {
        const h = rand(10, 42);
        wall.box(x0, 0.2, z0, x1, h, z1, pick(PALETTES.midtown), { uoff: Math.random() });
        wall.box(x0 - 0.25, h, z0 - 0.25, x1 + 0.25, h + 0.8, z1 + 0.25, 0x8a8478, { flat: true });
        if (Math.random() < .7) { const ax = rand(x0 + 2, x1 - 5), az = rand(z0 + 2, z1 - 5); plain.box(ax, h, az, ax + 3, h + 1.8, az + 2.5, 0x9a9a9a, { flat: true }); }
        if (Math.random() < .25) { const ax = rand(x0 + 3, x1 - 6), az = rand(z0 + 3, z1 - 6); plain.box(ax, h, az, ax + 3, h + 5, az + 3, 0x7a5a3c, { flat: true }); }
        addCollider({ x0, x1, z0, z1, h: h + 0.8 });
      }
    }
    // palms along Coral Strip / beach blocks
    if (d === 'beach') for (let t = 0.1; t < 1; t += 0.2) { palms.push([r.x1 - 1.2, 0.2, lerp(r.z0, r.z1, t), rand(0.9, 1.2)]); palms.push([r.x0 + 1.2, 0.2, lerp(r.z0, r.z1, t), rand(0.9, 1.1)]); }
  }

  // beach: palms, lifeguard towers, umbrellas, towels
  for (let z = -300; z < CITY + 300; z += rand(9, 16)) palms.push([BEACH_X0 + rand(4, 14), 0, z, rand(0.9, 1.3)]);
  const towerCols = [0xff7fb0, 0x5fd8d0, 0xffd06a, 0xb69cff];
  for (let z = 40; z < CITY; z += 130) {
    const x = 770;
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) plain.box(x + dx - 0.12, 0, z + dz - 0.12, x + dx + 0.12, 2.4, z + dz + 0.12, 0xf5f5f5, { flat: true });
    plain.box(x - 1.7, 2.4, z - 1.7, x + 1.7, 4.4, z + 1.7, pick(towerCols), { flat: true });
    plain.box(x - 2, 4.4, z - 2, x + 2, 4.7, z + 2, 0xffffff, { flat: true });
    plain.box(x - 2.6, 2.3, z - 0.6, x - 1.7, 2.45, z + 0.6, 0xd8c39a, { flat: true });
    addCollider({ x0: x - 1.7, x1: x + 1.7, z0: z - 1.7, z1: z + 1.7, h: 4.7 });
  }
  const umbCols = [0xff4f7a, 0x2ec4ff, 0xffd23c, 0xffffff, 0x7dff9b, 0xff9b3d];
  const umbGeo = new THREE.ConeGeometry(1.9, 0.7, 10, 1, true);
  for (let k = 0; k < 70; k++) {
    const x = rand(735, 785), z = rand(-100, CITY + 100);
    if (Math.abs(z - 350) < 12) continue;
    const u = new THREE.Mesh(umbGeo, lam(pick(umbCols), { side: THREE.DoubleSide })); u.position.set(x, 2.3, z); u.castShadow = true; scene.add(u);
    plain.box(x - 0.04, 0, z - 0.04, x + 0.04, 2.3, z + 0.04, 0xeeeeee, { flat: true });
    plain.box(x + 0.8, 0.01, z - 0.5, x + 2.6, 0.04, z + 0.5, pick(umbCols), { flat: true });
  }
  // pier
  plain.box(PIER.x0, 0, PIER.z0, PIER.x0 + 12, 0.7, PIER.z1, 0x9c7a55, { flat: true });
  plain.box(PIER.x0 + 12, 1.2, PIER.z0, PIER.x1, 1.4, PIER.z1, 0x9c7a55, { flat: true });
  for (let x = PIER.x0 + 14; x < PIER.x1; x += 6) for (const z of [PIER.z0 + 0.4, PIER.z1 - 0.4]) {
    plain.box(x - 0.25, -3, z - 0.25, x + 0.25, 1.2, z + 0.25, 0x6b5038, { flat: true });
    plain.box(x - 0.08, 1.4, z - 0.08, x + 0.08, 2.4, z + 0.08, 0xffffff, { flat: true });
  }
  plain.box(PIER.x0 + 12, 2.3, PIER.z0 + 0.3, PIER.x1, 2.4, PIER.z0 + 0.5, 0xffffff, { flat: true });
  plain.box(PIER.x0 + 12, 2.3, PIER.z1 - 0.5, PIER.x1, 2.4, PIER.z1 - 0.3, 0xffffff, { flat: true });
  // pier end: a little neon-lit shack and a Ferris-wheel-ish ring
  plain.box(PIER.x1 - 14, 1.4, PIER.z0 + 1, PIER.x1 - 4, 5, PIER.z1 - 1, 0x5fd8d0, { flat: true });
  neon.box(PIER.x1 - 14.2, 4.6, PIER.z0 + 0.8, PIER.x1 - 3.8, 4.9, PIER.z1 - 0.8, 0xff3fa4, { flat: true, noTop: true });
  addCollider({ x0: PIER.x1 - 14, x1: PIER.x1 - 4, z0: PIER.z0 + 1, z1: PIER.z1 - 1, h: 5 });
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(14, 0.5, 6, 40), new THREE.MeshBasicMaterial({ color: 0xff3fa4 }));
  wheel.position.set(PIER.x1 - 30, 17, PIER.z1 + 9); scene.add(wheel);
  for (let k = 0; k < 12; k++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 28, 0.25), lam(0xffffff));
    sp.position.copy(wheel.position); sp.rotation.z = k * Math.PI / 12; scene.add(sp);
    wheelSpokes.push(sp);
  }
  wheelObj = wheel;
  plain.box(PIER.x1 - 31, 0, PIER.z1 + 8.5, PIER.x1 - 29, 17, PIER.z1 + 9.5, 0xdddddd, { flat: true });

  // city edge highway barrier-ish walls on land boundary (west / north / south)
  for (const [x0, z0, x1, z1] of [[X_MIN, Z_MIN, X_MIN + 1, Z_MAX], [X_MIN, Z_MIN, SHORE, Z_MIN + 1], [X_MIN, Z_MAX - 1, SHORE, Z_MAX]]) {
    plain.box(x0, 0, z0, x1, 1.2, z1, 0xcccccc, { flat: true }); addCollider({ x0, x1, z0, z1, h: 1.2 });
  }
  // countryside trees outside the city
  for (let k = 0; k < 120; k++) {
    let x = rand(X_MIN + 5, SHORE - 30), z = rand(Z_MIN + 5, Z_MAX - 5);
    if (x > -HR - 6 && x < CITY + HR + 6 && z > -HR - 6 && z < CITY + HR + 6) continue;
    palms.push([x, 0, z, rand(0.7, 1.2)]);
  }

  const mk = (b, m, cast = true) => { const mesh = new THREE.Mesh(b.build(), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  mk(wall, matWall); mk(glass, matGlass); mk(plain, matPlain); mk(neon, matNeon, false);

  // palms (instanced)
  const trunk = new THREE.CylinderGeometry(0.17, 0.3, 8, 6); trunk.translate(0, 4, 0);
  const parts = [[trunk, 0x8b6a45]];
  for (let k = 0; k < 8; k++) {
    const leaf = new THREE.BoxGeometry(0.9, 0.06, 4.2); leaf.translate(0, 0, 2);
    parts.push([leaf, k % 2 ? 0x2f8f3a : 0x3fa64a, M4(0, 8, 0, 0.35 + (k % 2) * 0.2, k * Math.PI / 4 + 0.2, 0)]);
  }
  parts.push([new THREE.SphereGeometry(0.45, 6, 4), 0x6b4a2a, M4(0, 7.9, 0)]);
  const palmGeo = mergeColored(parts);
  const palmMesh = new THREE.InstancedMesh(palmGeo, matPlain, palms.length);
  palms.forEach(([x, y, z, s], i) => palmMesh.setMatrixAt(i, M4(x, y, z, rand(-0.12, 0.12), rand(0, 6.28), rand(-0.12, 0.12), s)));
  palmMesh.castShadow = true; scene.add(palmMesh);

  // street lamps
  const poleGeo = mergeColored([[new THREE.CylinderGeometry(0.08, 0.12, 7, 6), 0x444a50, M4(0, 3.5, 0)], [new THREE.BoxGeometry(0.1, 0.1, 2.2), 0x444a50, M4(0, 7, 1)]]);
  const headGeo = new THREE.BoxGeometry(0.5, 0.15, 0.9); headGeo.translate(0, 6.9, 2);
  const poles = new THREE.InstancedMesh(poleGeo, matPlain, lamps.length);
  lampHeadMat = new THREE.MeshBasicMaterial({ color: 0x777777 });
  const heads = new THREE.InstancedMesh(headGeo, lampHeadMat, lamps.length);
  lamps.forEach(([x, z], i) => {
    const toward = Math.atan2((Math.round(x / BLOCK) * BLOCK) - x, 0) ? 0 : 0;
    const m = M4(x, 0.2, z, 0, Math.atan2(Math.round(x / BLOCK) * BLOCK - x, Math.round(z / BLOCK) * BLOCK - z) + toward);
    poles.setMatrixAt(i, m); heads.setMatrixAt(i, m);
  });
  scene.add(poles, heads);

  // ocean
  const og = new THREE.PlaneGeometry(1600, 2400, 64, 96); og.rotateX(-Math.PI / 2);
  ocean = new THREE.Mesh(og, new THREE.MeshPhongMaterial({ color: 0x1a9bc4, specular: 0xbfefff, shininess: 120, transparent: true, opacity: 0.88, flatShading: true }));
  ocean.position.set(SHORE + 800, 0.12, CITY / 2); scene.add(ocean);
  oceanBase = og.attributes.position.array.slice();
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(6, CITY + 900), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(SHORE + 1, 0.16, CITY / 2); scene.add(foam); foamMesh = foam;

  // sun sprite
  sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xfff0c0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  sunSprite.scale.set(160, 160, 1); scene.add(sunSprite);
}
let ocean, oceanBase, foamMesh, sunSprite, lampHeadMat, wheelObj; const wheelSpokes = [], clouds = [];

// =====================================================================
// LOCATIONS
// =====================================================================
const LOC = {
  safe: sidewalkPt(8, 6, 'w', 0.5),
  hospital: sidewalkPt(3, 4, 'n', 0.5),
  police: sidewalkPt(5, 2, 's', 0.5),
  gunshop: sidewalkPt(6, 6, 'e', 0.5),
  spray: sidewalkPt(3, 2, 'n', 0.5),
};
const STORES = [sidewalkPt(4, 3, 's', .3), sidewalkPt(6, 4, 'n', .6), sidewalkPt(3, 5, 'e', .4), sidewalkPt(7, 7, 'w', .5), sidewalkPt(5, 8, 's', .4), sidewalkPt(8, 2, 's', .6)];
const CONTACTS = [
  { id: 'dex', name: 'Dex', letter: 'D', color: '#3cd2ff', type: 'steal', ...sidewalkPt(2, 2, 'e', .5) },
  { id: 'marisol', name: 'Marisol', letter: 'M', color: '#ff5fa8', type: 'rob', ...sidewalkPt(7, 8, 's', .5) },
  { id: 'ortega', name: 'Ortega', letter: 'O', color: '#ffb03c', type: 'hit', ...sidewalkPt(4, 6, 'w', .3) },
  { id: 'kiki', name: 'Kiki', letter: 'K', color: '#9cff5c', type: 'race', ...sidewalkPt(8, 3, 'n', .5) },
];

// =====================================================================
// MARKERS / SIGNS
// =====================================================================
const markerGeo = new THREE.CylinderGeometry(1.4, 1.4, 1.6, 24, 1, true); markerGeo.translate(0, 0.8, 0);
const markers = [];
function makeMarker(x, z, color, r = 1.4, h = 1.6) {
  const m = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.scale.set(r / 1.4, h / 1.6, r / 1.4); m.position.set(x, groundHeight(x, z), z); scene.add(m); markers.push(m); return m;
}
function removeMarker(m) { if (!m) return; scene.remove(m); const i = markers.indexOf(m); if (i >= 0) markers.splice(i, 1); }
function textSprite(text, color, size = 2) {
  const t = canvasTex(128, (g) => {
    g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill();
    g.lineWidth = 8; g.strokeStyle = color; g.stroke();
    g.fillStyle = color; g.font = 'bold 70px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 68);
  }, false);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true }));
  s.scale.set(size, size, 1); return s;
}
function signBoard(text, x, z, face, bg, fg) {
  const t = canvasTex(512, (g) => {
    g.fillStyle = bg; g.fillRect(0, 176, 512, 160);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 184, 496, 144);
    let fs = 90; g.font = `bold ${fs}px Arial Black, Arial`;
    while (g.measureText(text).width > 460 && fs > 20) { fs -= 4; g.font = `bold ${fs}px Arial Black, Arial`; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 258);
  }, false);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
  m.position.set(x - Math.sin(face) * 2.05, 4.2, z - Math.cos(face) * 2.05); m.rotation.y = face; scene.add(m);
}

// =====================================================================
// HUMANS
// =====================================================================
const HG = {
  torso: new THREE.BoxGeometry(0.5, 0.62, 0.28),
  head: new THREE.BoxGeometry(0.26, 0.3, 0.27),
  hair: new THREE.BoxGeometry(0.28, 0.09, 0.29),
  cap: new THREE.BoxGeometry(0.3, 0.08, 0.36),
  leg: (() => { const g = new THREE.BoxGeometry(0.2, 0.85, 0.22); g.translate(0, -0.425, 0); return g; })(),
  arm: (() => { const g = new THREE.BoxGeometry(0.14, 0.66, 0.15); g.translate(0, -0.31, 0); return g; })(),
  gun: new THREE.BoxGeometry(0.08, 0.13, 0.42),
};
const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x6b4226];
const SHIRT = [0xff5f7a, 0x2ec4b6, 0xffd23c, 0xffffff, 0x3a86ff, 0xff9b3d, 0x8ac926, 0x9b5de5, 0x222222, 0xf15bb5, 0x00bbf9];
const PANTS = [0x2b2d42, 0x3d405b, 0x8d99ae, 0xe0d5b8, 0x1d3557, 0x5a3e2b, 0xffffff];
const HAIR = [0x1b1b1b, 0x3b2a1a, 0x6b4a2a, 0xd8b26a, 0x222222];
function makeHuman(o) {
  const g = new THREE.Group();
  const add = (geo, col, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, lam(col)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const torso = add(HG.torso, o.shirt, 0, 1.16, 0);
  add(HG.head, o.skin, 0, 1.63, 0);
  if (o.cap) add(HG.cap, o.cap, 0, 1.81, 0.03); else add(HG.hair, o.hair, 0, 1.81, 0);
  const pivot = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); return p; };
  const legL = pivot(0.13, 0.85), legR = pivot(-0.13, 0.85), armL = pivot(0.33, 1.44), armR = pivot(-0.33, 1.44);
  add(HG.leg, o.pants, 0, 0, 0, legL); add(HG.leg, o.pants, 0, 0, 0, legR);
  add(HG.arm, o.sleeves || o.shirt, 0, 0, 0, armL); add(HG.arm, o.sleeves || o.shirt, 0, 0, 0, armR);
  const gun = add(HG.gun, 0x151515, 0, -0.62, 0.12, armR); gun.visible = false;
  return { g, legL, legR, armL, armR, gun, torso };
}
function animHuman(h, phase, amt, aim, punch = 0) {
  const s = Math.sin(phase) * 0.75 * amt;
  h.legL.rotation.x = s; h.legR.rotation.x = -s;
  h.armL.rotation.x = -s * 0.8;
  if (aim) { h.armR.rotation.x = -Math.PI / 2; h.armL.rotation.x = -Math.PI / 2.3; h.armL.rotation.z = -0.5; }
  else { h.armR.rotation.x = s * 0.8 - punch * 1.6; h.armL.rotation.z = 0; }
}
function randomLook(kind) {
  if (kind === 'cop') return { shirt: 0x1f3a68, pants: 0x14213d, skin: pick(SKIN), hair: 0x111111, cap: 0x14213d };
  if (kind === 'goon') return { shirt: 0x161616, pants: 0x161616, skin: pick(SKIN), hair: 0x111111, sleeves: 0x161616 };
  if (kind === 'target') return { shirt: 0xffffff, pants: 0xffffff, skin: pick(SKIN), hair: 0x111111, sleeves: 0xffffff };
  if (kind === 'beach') { const sk = pick(SKIN); return { shirt: Math.random() < .5 ? sk : pick(SHIRT), pants: pick(SHIRT), skin: sk, hair: pick(HAIR), sleeves: sk }; }
  const sk = pick(SKIN);
  return { shirt: pick(SHIRT), pants: pick(PANTS), skin: sk, hair: pick(HAIR), sleeves: Math.random() < .4 ? sk : undefined };
}

// =====================================================================
// GAME STATE
// =====================================================================
const S = {
  money: 500, hp: 100, armor: 0, weapon: 0, time: 16.5,
  ammo: { pistol: 48, smg: 0, shotgun: 0, rifle: 0 }, clip: { pistol: 12, smg: 0, shotgun: 0, rifle: 0 },
  owned: { fists: true, pistol: true, smg: false, shotgun: false, rifle: false },
  missionsDone: 0, camDist: 0, radio: 0, lastHit: 0, deaths: 0,
};
try { const sv = JSON.parse(localStorage.getItem('sunsetcoast_save') || 'null'); if (sv) Object.assign(S, sv, { hp: 100 }); } catch (e) { }
function save() {
  try { localStorage.setItem('sunsetcoast_save', JSON.stringify({ money: S.money, armor: S.armor, ammo: S.ammo, clip: S.clip, owned: S.owned, missionsDone: S.missionsDone, time: S.time })); } catch (e) { }
}
const WEAPONS = [
  { id: 'fists', name: 'Fists', melee: true, rate: 0.45, dmg: 22 },
  { id: 'pistol', name: 'Pistol', rate: 0.26, dmg: 34, clip: 12, spread: 0.012, pellets: 1, auto: false, range: 130 },
  { id: 'smg', name: 'SMG', rate: 0.085, dmg: 17, clip: 30, spread: 0.035, pellets: 1, auto: true, range: 100 },
  { id: 'shotgun', name: 'Shotgun', rate: 0.85, dmg: 15, clip: 6, spread: 0.08, pellets: 8, auto: false, range: 45 },
  { id: 'rifle', name: 'Carbine', rate: 0.11, dmg: 27, clip: 30, spread: 0.014, pellets: 1, auto: true, range: 200 },
];

const player = { x: LOC.safe.x, z: LOC.safe.z + 4, y: 0.2, vy: 0, h: -Math.PI / 2, onGround: true, car: null, model: null, phase: 0, speed: 0, punch: 0, vx: 0, vz: 0 };
player.model = makeHuman({ shirt: 0xf6f6f6, pants: 0x2a4d7a, skin: 0xc68642, hair: 0x111111, sleeves: 0xc68642 });
scene.add(player.model.g);

const cars = [], peds = [];
let heli = null;
const wanted = { level: 0, heat: 0, lastSeen: 0, seen: false, spawnCd: 0 };

// =====================================================================
// INPUT
// =====================================================================
const keys = {};
let mouseDown = false, aiming = false, yaw = Math.PI / 2, pitch = -0.12, lastMouseMove = 0, started = false, paused = false, mapOpen = false;
let pointerLocked = false;
addEventListener('keydown', e => {
  if (!started) return;
  if (keys[e.code]) return; keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  onKey(e.code);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousedown', e => {
  if (!started || paused) return;
  if (e.button === 0) { mouseDown = true; }
  if (e.button === 2) aiming = true;
  if (!pointerLocked && renderer.domElement.requestPointerLock) { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (err) { } }
});
addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; if (e.button === 2) aiming = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  if (!started || paused) return;
  if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return; // ignore pointer-lock jumps
  const sens = aiming ? 0.0013 : 0.0024;
  yaw -= e.movementX * sens; pitch -= e.movementY * sens;
  pitch = clamp(pitch, -0.75, 0.9);
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) lastMouseMove = now;
});
addEventListener('wheel', e => { if (started && !player.car) cycleWeapon(e.deltaY > 0 ? 1 : -1); });
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (!pointerLocked && started && !paused && pointerEverLocked) setPaused(true);
  if (pointerLocked) pointerEverLocked = true;
});
let pointerEverLocked = false;

function onKey(code) {
  if (code === 'KeyP' || code === 'Escape') { setPaused(!paused); return; }
  if (paused) return;
  if (code === 'KeyM') { mapOpen = !mapOpen; $('fullmap').style.display = mapOpen ? 'flex' : 'none'; if (mapOpen) drawBigMap(); }
  if (code === 'KeyF') toggleCar();
  if (code === 'KeyC') S.camDist = (S.camDist + 1) % 3;
  if (code === 'KeyR') { if (player.car) cycleRadio(); else reload(); }
  if (code === 'KeyE') interact();
  if (shopOpen && code.startsWith('Digit')) { buy(+code.slice(5)); return; }
  if (code.startsWith('Digit')) { const n = +code.slice(5) - 1; if (n >= 0 && n < WEAPONS.length && S.owned[WEAPONS[n].id]) { S.weapon = n; } }
  if (code === 'KeyQ') cycleWeapon(1);
}
// ---------- touch controls ----------
const TC = { jx: 0, jy: 0, joyId: null, ox: 0, oy: 0, lookId: null, lx: 0, ly: 0, fire: false, horn: false };
function initTouch() {
  const root = $('touch'), joy = $('joy'), knob = $('knob');
  const press = (k, down) => {
    if (!started || (paused && k !== 'pause')) return;
    if (k === 'fire') { TC.fire = down; if (!down) mouseDown = false; }
    else if (k === 'jump') keys.Space = down;
    else if (k === 'horn') TC.horn = down;
    else if (down) {
      if (k === 'aim') aiming = !aiming;
      if (k === 'car') onKey('KeyF');
      if (k === 'gun') cycleWeapon(1);
      if (k === 'r') onKey('KeyR');
      if (k === 'e') onKey('KeyE');
      if (k === 'map') onKey('KeyM');
      if (k === 'pause') setPaused(!paused);
    }
  };
  const btnOf = (t) => { const el = document.elementFromPoint(t.clientX, t.clientY); return el && el.closest ? el.closest('[data-k]') : null; };
  const held = new Map();
  root.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const b = btnOf(t);
      if (b) { held.set(t.identifier, b); b.classList.add('down'); press(b.dataset.k, true); continue; }
      if (t.clientX < innerWidth * 0.42 && TC.joyId === null) {
        TC.joyId = t.identifier; TC.ox = t.clientX; TC.oy = t.clientY;
        joy.style.left = t.clientX + 'px'; joy.style.top = t.clientY + 'px'; knob.style.transform = '';
      } else if (TC.lookId === null) { TC.lookId = t.identifier; TC.lx = t.clientX; TC.ly = t.clientY; }
    }
  }, { passive: false });
  root.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === TC.joyId) {
        let dx = t.clientX - TC.ox, dy = t.clientY - TC.oy; const L = Math.hypot(dx, dy), R = 55;
        if (L > R) { dx *= R / L; dy *= R / L; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        const m = Math.hypot(dx, dy) / R, dead = 0.12;
        const k = m < dead ? 0 : (m - dead) / (1 - dead) / (m || 1);
        TC.jx = dx / R * k; TC.jy = dy / R * k;
      } else if (t.identifier === TC.lookId && started && !paused) {
        const sens = aiming ? 0.0035 : 0.0065;
        yaw -= (t.clientX - TC.lx) * sens; pitch = clamp(pitch - (t.clientY - TC.ly) * sens * 0.8, -0.75, 0.9);
        TC.lx = t.clientX; TC.ly = t.clientY; lastMouseMove = now;
      }
    }
  }, { passive: false });
  const end = e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (held.has(t.identifier)) { const b = held.get(t.identifier); b.classList.remove('down'); press(b.dataset.k, false); held.delete(t.identifier); }
      if (t.identifier === TC.joyId) { TC.joyId = null; TC.jx = TC.jy = 0; knob.style.transform = ''; joy.style.left = ''; joy.style.top = ''; }
      if (t.identifier === TC.lookId) TC.lookId = null;
    }
  };
  root.addEventListener('touchend', end, { passive: false });
  root.addEventListener('touchcancel', end, { passive: false });
  $('shop').addEventListener('click', e => { const r = e.target.closest('[data-buy]'); if (r) buy(+r.dataset.buy); });
}
initTouch();
function setPaused(p) {
  paused = p; $('pause').style.display = p ? 'flex' : 'none';
  if (p) { mouseDown = false; aiming = false; TC.fire = false; TC.jx = TC.jy = 0; for (const k in keys) keys[k] = false; Audio.suspend(); }
  else Audio.resume();
}
$('pause').addEventListener('click', () => {
  setPaused(false);
  try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
});
function cycleWeapon(d) {
  for (let i = 1; i <= WEAPONS.length; i++) {
    const n = (S.weapon + d * i + WEAPONS.length * 2) % WEAPONS.length;
    if (S.owned[WEAPONS[n].id]) { S.weapon = n; return; }
  }
}

// =====================================================================
// AUDIO (all procedural)
// =====================================================================
const Audio = {
  ctx: null,
  init() {
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.7; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // engine
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth';
    this.eng2 = c.createOscillator(); this.eng2.type = 'square';
    this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 500;
    this.engG = c.createGain(); this.engG.gain.value = 0;
    this.eng.connect(this.engF); this.eng2.connect(this.engF); this.engF.connect(this.engG); this.engG.connect(this.sfx);
    this.eng.start(); this.eng2.start();
    // siren
    this.sir = c.createOscillator(); this.sir.type = 'triangle'; this.sir.frequency.value = 800;
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 0.45; this.lfoG = c.createGain(); this.lfoG.gain.value = 260;
    this.lfo.connect(this.lfoG); this.lfoG.connect(this.sir.frequency);
    this.sirG = c.createGain(); this.sirG.gain.value = 0; this.sir.connect(this.sirG); this.sirG.connect(this.sfx);
    this.sir.start(); this.lfo.start();
    // horn
    this.horn = [c.createOscillator(), c.createOscillator()]; this.hornG = c.createGain(); this.hornG.gain.value = 0;
    this.horn[0].frequency.value = 392; this.horn[1].frequency.value = 494;
    this.horn.forEach(o => { o.type = 'square'; o.connect(this.hornG); o.start(); });
    const hf = c.createBiquadFilter(); hf.frequency.value = 1500; this.hornG.connect(hf); hf.connect(this.sfx);
    // waves
    this.wave = c.createBufferSource(); this.wave.buffer = this.noise; this.wave.loop = true;
    this.waveF = c.createBiquadFilter(); this.waveF.type = 'lowpass'; this.waveF.frequency.value = 400;
    this.waveG = c.createGain(); this.waveG.gain.value = 0;
    this.wave.connect(this.waveF); this.waveF.connect(this.waveG); this.waveG.connect(this.sfx); this.wave.start();
  },
  suspend() { if (this.ctx) this.ctx.suspend(); },
  resume() { if (this.ctx) this.ctx.resume(); },
  vol(x, z) { const d = dist(x, z, camera.position.x, camera.position.z); return clamp(1 - d / 160, 0, 1); },
  noiseHit(t, dur, freq, gain, q = 1, type = 'lowpass') {
    const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rand(0.9, 1.1);
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); return { s, g, f, start: (dest) => { g.connect(dest); s.start(t, rand(0, 1)); s.stop(t + dur + 0.05); } };
  },
  shot(x, z, kind = 'pistol') {
    if (!this.ctx) return; const v = this.vol(x, z); if (v <= 0) return;
    const t = this.ctx.currentTime;
    const p = { pistol: [0.25, 2400, 0.9], smg: [0.14, 3000, 0.6], shotgun: [0.5, 1500, 1.2], rifle: [0.22, 2800, 0.8], heli: [0.15, 2600, 0.5] }[kind] || [0.25, 2400, 0.9];
    const n = this.noiseHit(t, p[0], p[1], p[2] * v); n.f.frequency.exponentialRampToValueAtTime(200, t + p[0]); n.start(this.sfx);
    const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.6 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.2);
  },
  boom(x, z) {
    if (!this.ctx) return; const v = Math.max(0.15, this.vol(x, z)); const t = this.ctx.currentTime;
    const n = this.noiseHit(t, 2.2, 900, 1.6 * v); n.f.frequency.exponentialRampToValueAtTime(60, t + 2); n.start(this.sfx);
    const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(25, t + 0.8);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(1.2 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1.1);
  },
  thud(v = 0.5) { if (!this.ctx) return; const t = this.ctx.currentTime; this.noiseHit(t, 0.18, 300, v).start(this.sfx); },
  punch() { if (!this.ctx) return; const t = this.ctx.currentTime; this.noiseHit(t, 0.08, 800, 0.5, 2, 'bandpass').start(this.sfx); },
  pickup() { this.blips([880, 1320], 0.07, 0.15); },
  blips(fr, step, gain, type = 'square') {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    fr.forEach((f, i) => {
      const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t + i * step); g.gain.exponentialRampToValueAtTime(0.001, t + i * step + step * 1.8);
      o.connect(g); g.connect(this.sfx); o.start(t + i * step); o.stop(t + i * step + step * 2);
    });
  },
  passed() { this.blips([523, 659, 784, 1047, 784, 1047], 0.13, 0.14, 'triangle'); },
  failed() { this.blips([392, 330, 262, 196], 0.22, 0.15, 'sawtooth'); },
  update(dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, c = player.car;
    if (c) {
      const sp = Math.abs(c.speed), gear = Math.min(5, Math.floor(sp / 11)), rpm = (sp - gear * 11) / 11;
      const f = 45 + rpm * 75 + gear * 12 + (keys.KeyW ? 10 : 0);
      this.eng.frequency.setTargetAtTime(f, t, 0.05); this.eng2.frequency.setTargetAtTime(f * 0.501, t, 0.05);
      this.engF.frequency.setTargetAtTime(350 + sp * 25, t, 0.05);
      this.engG.gain.setTargetAtTime(0.09, t, 0.1);
    } else this.engG.gain.setTargetAtTime(0, t, 0.1);
    let sd = 1e9;
    for (const k of cars) if (k.siren && !k.dead) sd = Math.min(sd, dist(k.x, k.z, player.x, player.z));
    this.sirG.gain.setTargetAtTime(clamp(1 - sd / 140, 0, 1) * 0.07, t, 0.2);
    this.hornG.gain.setTargetAtTime(c && (keys.KeyH || TC.horn) ? 0.06 : 0, t, 0.02);
    this.waveG.gain.setTargetAtTime(clamp(1 - Math.abs(player.x - SHORE) / 70, 0, 1) * 0.12 * (0.7 + 0.3 * Math.sin(t * 0.8)), t, 0.3);
    Radio.tick();
  }
};

// ---- radio: three procedural stations ----
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const Radio = {
  stations: [
    { name: 'OFF' },
    { name: 'NEON WAVE 88.1', genre: 'Synthwave · late-night drives', bpm: 108, style: 'synth', prog: [[45, [57, 60, 64]], [41, [53, 57, 60]], [36, [52, 55, 60]], [43, [55, 59, 62]]] },
    { name: 'BAYSIDE HEAT 96.4', genre: 'Boom-bap & bass', bpm: 88, style: 'hiphop', prog: [[36, [60, 63, 67]], [32, [56, 60, 63]], [29, [53, 56, 60]], [31, [55, 59, 62]]] },
    { name: 'RITMO CALIENTE 101.7', genre: 'Dembow · tropical', bpm: 96, style: 'latin', prog: [[45, [57, 60, 64]], [43, [55, 59, 62]], [41, [53, 57, 60]], [40, [52, 56, 59]]] },
  ],
  idx: 1, next: 0, step: 0,
  tick() {
    const A = Audio; if (!A.ctx) return;
    const st = this.stations[this.idx];
    if (!player.car || this.idx === 0) { this.next = 0; return; }
    const c = A.ctx, sixteenth = 60 / st.bpm / 4;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.2) { this.play(st, this.step, this.next, sixteenth); this.next += sixteenth; this.step++; }
  },
  env(o, t, a, d, peak, dest) {
    const g = Audio.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.connect(g); g.connect(dest || Audio.music); return g;
  },
  tone(t, f, dur, type, peak, cutoff) {
    const c = Audio.ctx, o = c.createOscillator(); o.type = type; o.frequency.value = f;
    let node = o; if (cutoff) { const fl = c.createBiquadFilter(); fl.frequency.value = cutoff; o.connect(fl); node = fl; }
    this.env(node, t, 0.005, dur, peak); o.start(t); o.stop(t + dur + 0.05); return o;
  },
  kick(t, p = 1) { const c = Audio.ctx, o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); this.env(o, t, 0.002, 0.3, 0.9 * p); o.start(t); o.stop(t + 0.35); },
  snare(t, p = 1) { const n = Audio.noiseHit(t, 0.18, 1800, 0.45 * p, 0.8, 'highpass'); n.start(Audio.music); this.tone(t, 190, 0.08, 'triangle', 0.25 * p); },
  hat(t, p = 1, open = false) { Audio.noiseHit(t, open ? 0.12 : 0.04, 7000, 0.18 * p, 1, 'highpass').start(Audio.music); },
  play(st, step, t, s16) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, [root, chord] = st.prog[bar];
    if (st.style === 'synth') {
      if (s % 4 === 0) this.kick(t);
      if (s === 4 || s === 12) this.snare(t);
      if (s % 2 === 1) this.hat(t, 0.7, s % 4 === 2);
      if (s % 2 === 0) this.tone(t, mtof(root + (s % 4 === 2 ? 12 : 0)), s16 * 1.6, 'sawtooth', 0.16, 700);
      this.tone(t, mtof(chord[s % 3] + 12 + (s >= 8 ? 12 : 0)), s16 * 0.9, 'square', 0.035, 2600);
      if (s === 0) chord.forEach(n => this.tone(t, mtof(n), s16 * 15, 'sawtooth', 0.025, 1200));
    } else if (st.style === 'hiphop') {
      const sw = (s % 2 === 1) ? s16 * 0.18 : 0;
      if (s === 0 || s === 7 || s === 10) this.kick(t);
      if (s === 4 || s === 12) this.snare(t, 1.1);
      if (s % 2 === 0) this.hat(t + sw, 0.6);
      if (s === 0 || s === 10) { const o = this.tone(t, mtof(root), s16 * 7, 'sine', 0.5); o.frequency.exponentialRampToValueAtTime(mtof(root) * 0.97, t + s16 * 6); }
      if (s === 0 || s === 6 || s === 11) chord.forEach(n => this.tone(t, mtof(n), s16 * 2.5, 'triangle', 0.05, 1800));
    } else {
      if (s % 4 === 0) this.kick(t);
      if (s === 3 || s === 6 || s === 11 || s === 14) this.snare(t, 0.8);
      if (s % 2 === 0) this.hat(t, 0.5);
      if (s === 0 || s === 3 || s === 8 || s === 11) this.tone(t, mtof(root - 12 + 12), s16 * 2, 'sine', 0.35);
      if ([0, 2, 5, 7, 10, 12, 14].includes(s) && Math.random() < 0.8) this.tone(t, mtof(pick(chord) + 12 + pick([0, 0, 12])), s16 * 1.5, 'sine', 0.08);
    }
  }
};
function cycleRadio() {
  Radio.idx = (Radio.idx + 1) % Radio.stations.length; Radio.step = 0; Radio.next = 0;
  showRadio();
}
let radioT = 0;
function showRadio() {
  const st = Radio.stations[Radio.idx];
  $('radio').innerHTML = st.name + (st.genre ? `<small>${st.genre}</small>` : '');
  $('radio').style.display = 'block'; radioT = 3;
}

// =====================================================================
// PARTICLES & TRACERS
// =====================================================================
class Particles {
  constructor(max, size, blending) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.base = new Float32Array(max * 4); this.grav = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending }));
    this.pts.frustumCulled = false; scene.add(this.pts);
  }
  emit(x, y, z, vx, vy, vz, life, r, g, b, a = 1, grav = 0) {
    const i = this.i; this.i = (this.i + 1) % this.max;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.life[i] = this.ml[i] = life; this.base.set([r, g, b, a], i * 4); this.grav[i] = grav;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt; const k = Math.max(0, this.life[i] / this.ml[i]);
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      for (let j = 0; j < 3; j++) this.pos[i * 3 + j] += this.vel[i * 3 + j] * dt;
      if (this.pos[i * 3 + 1] < 0.05) { this.pos[i * 3 + 1] = 0.05; this.vel[i * 3 + 1] = 0; }
      this.col[i * 4] = this.base[i * 4]; this.col[i * 4 + 1] = this.base[i * 4 + 1]; this.col[i * 4 + 2] = this.base[i * 4 + 2]; this.col[i * 4 + 3] = this.base[i * 4 + 3] * k;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
  }
}
let sparks, fire, smoke, blood;
const TR = 48, trPos = new Float32Array(TR * 6), trLife = new Float32Array(TR); let trI = 0, tracers;
function initFX() {
  sparks = new Particles(400, 0.35, THREE.AdditiveBlending);
  fire = new Particles(500, 2.2, THREE.AdditiveBlending);
  smoke = new Particles(500, 3.5, THREE.NormalBlending);
  blood = new Particles(300, 0.3, THREE.NormalBlending);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
  tracers = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.85 }));
  tracers.frustumCulled = false; scene.add(tracers);
}
function tracer(ax, ay, az, bx, by, bz) {
  const i = trI; trI = (trI + 1) % TR; trPos.set([ax, ay, az, bx, by, bz], i * 6); trLife[i] = 0.06;
}
function updateFX(dt) {
  sparks.update(dt); fire.update(dt); smoke.update(dt); blood.update(dt);
  for (let i = 0; i < TR; i++) if (trLife[i] > 0) { trLife[i] -= dt; if (trLife[i] <= 0) for (let j = 0; j < 6; j++) trPos[i * 6 + j] = 0; }
  tracers.geometry.attributes.position.needsUpdate = true;
  flashLight.intensity = Math.max(0, flashLight.intensity - dt * 400);
}
let shake = 0;
function explode(x, y, z, owner) {
  Audio.boom(x, z); shake = Math.max(shake, clamp(1.2 - dist(x, z, player.x, player.z) / 60, 0, 1.2));
  for (let i = 0; i < 70; i++) fire.emit(x, y + 1, z, rand(-8, 8), rand(2, 12), rand(-8, 8), rand(0.4, 1.1), 1, rand(0.4, 0.7), 0.1, 1, -6);
  for (let i = 0; i < 40; i++) smoke.emit(x, y + 1, z, rand(-3, 3), rand(2, 7), rand(-3, 3), rand(1.5, 3.5), 0.15, 0.15, 0.15, 0.7, 0.5);
  for (let i = 0; i < 40; i++) sparks.emit(x, y + 1, z, rand(-15, 15), rand(5, 18), rand(-15, 15), rand(0.5, 1.2), 1, 0.8, 0.3, 1, -20);
  flashLight.position.set(x, y + 3, z); flashLight.intensity = 400; flashLight.distance = 40;
  const R = 9;
  for (const p of peds) if (!p.dead) { const d = dist(x, z, p.x, p.z); if (d < R) killPed(p, (p.x - x) / (d + .1) * 12, 9, (p.z - z) / (d + .1) * 12, owner === 'player'); }
  for (const c of cars) if (!c.dead) { const d = dist(x, z, c.x, c.z); if (d < R && d > 0.1) { c.hp -= 140 * (1 - d / R); c.vx += (c.x - x) / d * 10; c.vz += (c.z - z) / d * 10; } }
  if (!player.car) { const d = dist(x, z, player.x, player.z); if (d < R) damagePlayer(120 * (1 - d / R), true); }
  if (heli) { const d = Math.hypot(x - heli.x, y - heli.y, z - heli.z); if (d < R) heli.hp -= 200; }
}

// =====================================================================
// VEHICLES
// =====================================================================
const CAR_TYPES = {
  sedan: { name: 'Marlin Sedan', len: 4.6, wid: 2.0, h: 0.72, cab: 0.62, max: 40, accel: 15, brake: 30, turn: 2.2, hp: 100, colors: [0xc0392b, 0x2c3e50, 0xecf0f1, 0x7f8c8d, 0x27ae60, 0x2980b9, 0x8e44ad, 0x111111] },
  sports: { name: 'Riptide GT', len: 4.4, wid: 2.05, h: 0.55, cab: 0.48, max: 62, accel: 24, brake: 36, turn: 2.5, hp: 85, colors: [0xff2d55, 0xffcc00, 0x00e0ff, 0xff7a00, 0xffffff, 0x8a2be2] },
  suv: { name: 'Gator SUV', len: 4.9, wid: 2.2, h: 1.0, cab: 0.8, max: 36, accel: 13, brake: 26, turn: 2.0, hp: 140, colors: [0x111111, 0xffffff, 0x34495e, 0x8b5a2b, 0x2e8b57] },
  van: { name: 'Pelican Van', len: 5.4, wid: 2.3, h: 1.7, cab: 0.0, max: 30, accel: 10, brake: 22, turn: 1.8, hp: 150, colors: [0xffffff, 0xf1c40f, 0x95a5a6] },
  taxi: { name: 'Cab', len: 4.6, wid: 2.0, h: 0.72, cab: 0.62, max: 40, accel: 15, brake: 30, turn: 2.2, hp: 100, colors: [0xffc312] },
  convert: { name: 'Sundown Cruiser', len: 4.8, wid: 2.05, h: 0.62, cab: 0, max: 48, accel: 18, brake: 30, turn: 2.3, hp: 90, colors: [0xff6fb5, 0x4fe3d0, 0xfff1d6, 0xff4040] },
  police: { name: 'Police Cruiser', len: 4.8, wid: 2.05, h: 0.75, cab: 0.62, max: 52, accel: 20, brake: 34, turn: 2.35, hp: 160, colors: [0x111418] },
};
const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12); wheelGeo.rotateZ(Math.PI / 2);
const glassMat = new THREE.MeshPhongMaterial({ color: 0x1a2533, shininess: 100, specular: 0x8899aa });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8 }), tailMat = new THREE.MeshBasicMaterial({ color: 0xff2020 });
const burntMat = lam(0x1b1b1b);
const lbRed = new THREE.MeshBasicMaterial({ color: 0xff0000 }), lbBlue = new THREE.MeshBasicMaterial({ color: 0x0044ff });
let carId = 0;
function createCar(typeKey, x, z, h, color) {
  const T = CAR_TYPES[typeKey];
  const g = new THREE.Group();
  const col = color ?? pick(T.colors);
  const body = lam(col);
  const box = (w, hh, l, px, py, pz, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, l), mat); m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const base = 0.35;
  box(T.wid, T.h, T.len, 0, base + T.h / 2, 0, body);
  if (typeKey === 'van') { box(T.wid - 0.1, 0.5, 0.9, 0, base + T.h - 0.45, T.len / 2 - 0.4, glassMat); }
  else if (T.cab > 0) {
    box(T.wid - 0.22, T.cab, T.len * 0.48, 0, base + T.h + T.cab / 2, -T.len * 0.05, glassMat);
    box(T.wid - 0.2, 0.06, T.len * 0.42, 0, base + T.h + T.cab, -T.len * 0.06, typeKey === 'police' ? lam(0xffffff) : body);
  } else {
    box(T.wid - 0.3, 0.35, 0.08, 0, base + T.h + 0.17, T.len * 0.16, glassMat);
    box(T.wid - 0.4, 0.25, 0.6, 0, base + T.h + 0.0, -T.len * 0.1, lam(0xe8dcc0));
  }
  if (typeKey === 'police') {
    box(T.wid + 0.01, 0.35, T.len * 0.4, 0, base + T.h * 0.55, 0, lam(0xffffff));
    g.userData.lbR = box(0.6, 0.14, 0.3, 0.35, base + T.h + T.cab + 0.1, -T.len * 0.06, lbRed);
    g.userData.lbB = box(0.6, 0.14, 0.3, -0.35, base + T.h + T.cab + 0.1, -T.len * 0.06, lbBlue);
  }
  if (typeKey === 'taxi') box(0.7, 0.22, 0.3, 0, base + T.h + T.cab + 0.13, -T.len * 0.06, new THREE.MeshBasicMaterial({ color: 0xfff3a0 }));
  if (typeKey === 'sports') box(T.wid - 0.1, 0.06, 0.35, 0, base + T.h + 0.25, -T.len / 2 + 0.2, lam(0x111111));
  box(0.4, 0.16, 0.05, 0.6, base + T.h * 0.6, T.len / 2 + 0.01, headMat); box(0.4, 0.16, 0.05, -0.6, base + T.h * 0.6, T.len / 2 + 0.01, headMat);
  box(0.4, 0.14, 0.05, 0.62, base + T.h * 0.6, -T.len / 2 - 0.01, tailMat); box(0.4, 0.14, 0.05, -0.62, base + T.h * 0.6, -T.len / 2 - 0.01, tailMat);
  const wheels = [];
  for (const [wx, wz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const piv = new THREE.Group(); piv.position.set(wx * (T.wid / 2 - 0.12), 0.38, wz * (T.len / 2 - 0.85)); g.add(piv);
    const w = new THREE.Mesh(wheelGeo, lam(0x151515)); w.castShadow = true; piv.add(w); wheels.push({ piv, w, front: wz > 0 });
  }
  g.position.set(x, 0, z); g.rotation.y = h; scene.add(g);
  const c = { id: carId++, type: typeKey, T, mesh: g, x, z, y: 0, h, speed: 0, vx: 0, vz: 0, steer: 0, hp: T.hp, driver: null, ai: 'none', wheels, color: col, dead: false, burn: 0, stuck: 0, rev: 0, siren: false, from: null, to: null, next: null, keep: false, wheelRot: 0, horn: 0 };
  cars.push(c); return c;
}
function removeCar(c) { scene.remove(c.mesh); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); }
const nodeXZ = n => ({ x: n[0] * BLOCK, z: n[1] * BLOCK });
function neighbors(n) { const r = [], [i, j] = n; if (i > 0) r.push([i - 1, j]); if (i < N) r.push([i + 1, j]); if (j > 0) r.push([i, j - 1]); if (j < N) r.push([i, j + 1]); return r; }
const sameNode = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
function pickNext(to, from) { const ns = neighbors(to).filter(n => !sameNode(n, from)); return ns.length ? pick(ns) : from; }
function nearestNode(x, z) { return [clamp(Math.round(x / BLOCK), 0, N), clamp(Math.round(z / BLOCK), 0, N)]; }

function airTail(c, dt) {
  c.vy -= 22 * dt; c.y += c.vy * dt; c.air += dt;
  const gh = groundHeight(c.x, c.z);
  if (c.y <= gh) { c.y = gh; if (c.vy < -8) { damageCar(c, (-c.vy - 8) * 2); Audio.thud(0.5 * Audio.vol(c.x, c.z)); if (c === player.car) shake = Math.max(shake, 0.4); } c.vy = 0; landed(c); }
  pushCircle(c, c.T.wid * 0.55, c.y + 0.5);
}
function carPhysics(c, thr, steerIn, hand, dt) {
  const T = c.T;
  if (c.dead) { thr = 0; steerIn = 0; hand = true; }
  if (c.water) { thr *= 0.1; }
  if (thr > 0) { if (c.speed < -0.5) c.speed += T.brake * dt * thr; else c.speed += T.accel * thr * dt * (1 - Math.max(0, c.speed) / T.max); }
  else if (thr < 0) { if (c.speed > 0.5) c.speed += T.brake * thr * dt; else c.speed = Math.max(c.speed + T.accel * 0.6 * thr * dt, -T.max * 0.3); }
  else { c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (2 + Math.abs(c.speed) * 0.25) * dt); }
  if (hand) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 10 * dt);
  c.steer = lerp(c.steer, steerIn, Math.min(1, dt * 7));
  if (c.air > 0.05) { thr = 0; c.speed = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h); c.x += c.vx * dt; c.z += c.vz * dt; c.h += c.steer * dt * 0.6; return airTail(c, dt); }
  const sf = Math.min(1, Math.abs(c.speed) / 6);
  c.h += c.steer * T.turn * sf * dt * Math.sign(c.speed) * (hand ? 1.5 : 1) / (1 + Math.abs(c.speed) * 0.012);
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const grip = hand ? 1.4 : 8;
  const k = Math.min(1, grip * dt);
  c.vx = lerp(c.vx, fx * c.speed, k); c.vz = lerp(c.vz, fz * c.speed, k);
  c.x += c.vx * dt; c.z += c.vz * dt;
  // drift smoke
  const slip = Math.abs(c.vx * fz - c.vz * fx);
  if (slip > 6 && Math.random() < 0.6) smoke.emit(c.x - fx * c.T.len / 2, 0.3, c.z - fz * c.T.len / 2, rand(-1, 1), rand(0.5, 1.5), rand(-1, 1), 1.2, 0.85, 0.85, 0.85, 0.35);
  // building collisions (two circles)
  const r = T.wid * 0.55;
  for (const s of [T.len * 0.27, -T.len * 0.27]) {
    const o = { x: c.x + fx * s, z: c.z + fz * s };
    const hit = pushCircle(o, r, 0.5);
    if (hit) {
      c.x += o.x - (c.x + fx * s); c.z += o.z - (c.z + fz * s);
      const vn = c.vx * hit.nx + c.vz * hit.nz;
      if (vn < 0) {
        c.vx -= 1.4 * vn * hit.nx; c.vz -= 1.4 * vn * hit.nz;
        c.speed = c.vx * fx + c.vz * fz;
        if (-vn > 6) { damageCar(c, (-vn - 5) * 3, c === player.car ? 'player' : null); Audio.thud(clamp(-vn / 30, 0.1, 0.8) * Audio.vol(c.x, c.z)); if (c === player.car) shake = Math.max(shake, -vn / 50); for (let i = 0; i < 8; i++) sparks.emit(o.x - hit.nx * r, 0.6, o.z - hit.nz * r, rand(-4, 4), rand(1, 5), rand(-4, 4), 0.4, 1, 0.8, 0.4, 1, -15); }
      }
    }
  }
  c.water = inWater(c.x, c.z);
  if (c.water) c.y = lerp(c.y, -1.2, dt * 0.6);
  else {
    const gh = groundHeight(c.x, c.z);
    c.vy = c.vy || 0;
    if (c.y > gh + 0.08) { // airborne
      c.vy -= 22 * dt; c.y += c.vy * dt; c.air = (c.air || 0) + dt;
      if (c.y <= gh) { c.y = gh; if (c.vy < -8) { damageCar(c, (-c.vy - 8) * 2); Audio.thud(0.5 * Audio.vol(c.x, c.z)); if (c === player.car) shake = Math.max(shake, 0.4); } c.vy = 0; landed(c); }
    } else {
      const slopeV = dt > 0 ? (gh - c.y) / dt : 0;
      c.vy = clamp(slopeV, -2, 30); c.y = gh;
      if (c.air) landed(c);
    }
  }
  if (c.water && !c.dead) { c.hp -= dt * 25; c.speed *= 1 - dt * 2; }
}
function landed(c) {
  const t = c.air || 0; c.air = 0;
  if (c === player.car && t > 1.1 && !c.dead) {
    const bonus = Math.round(t * 120); S.money += bonus;
    bigText('STUNT BONUS', `${t.toFixed(1)}s airtime · +$${bonus}`, '#4fe3ff', 2.2); Audio.blips([660, 990, 1320], 0.08, 0.12);
  }
}
function damageCar(c, d, by) {
  if (c.dead) return;
  c.hp -= d;
  if (by === 'player' && c.driver === 'cop' && d > 5) addHeat(40, 'cop');
}
function updateCarVisual(c, dt) {
  c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.y = c.h;
  if (c === player.car) { c.mesh.rotation.z = lerp(c.mesh.rotation.z, -c.steer * Math.min(1, Math.abs(c.speed) / 30) * 0.06, dt * 5); }
  c.wheelRot += c.speed * dt / 0.38;
  for (const w of c.wheels) { w.w.rotation.x = c.wheelRot; if (w.front) w.piv.rotation.y = c.steer * 0.5; }
  if (c.mesh.userData.lbR) {
    const on = c.siren && Math.floor(now * 6) % 2 === 0;
    c.mesh.userData.lbR.material = c.siren ? (on ? lbRed : lam(0x330000)) : lam(0x550000);
    c.mesh.userData.lbB.material = c.siren ? (!on ? lbBlue : lam(0x000033)) : lam(0x000055);
  }
  // damage effects
  if (!c.dead) {
    const fx = Math.sin(c.h), fz = Math.cos(c.h), hx = c.x + fx * c.T.len * 0.38, hz = c.z + fz * c.T.len * 0.38;
    if (c.hp < 45 && Math.random() < 0.3) smoke.emit(hx, c.y + 1.2, hz, rand(-.5, .5), rand(1.5, 3), rand(-.5, .5), 1.5, 0.25, 0.25, 0.25, 0.5);
    if (c.hp <= 15) { c.burn += dt; if (Math.random() < 0.7) fire.emit(hx, c.y + 1.2, hz, rand(-.6, .6), rand(2, 4), rand(-.6, .6), 0.5, 1, 0.5, 0.1); }
    if (c.burn > 4 || c.hp < -60) destroyCar(c);
  } else if (c.deadT < 8 && Math.random() < 0.4) { c.deadT += dt; smoke.emit(c.x, c.y + 1.5, c.z, rand(-.5, .5), rand(2, 4), rand(-.5, .5), 2.5, 0.12, 0.12, 0.12, 0.6); fire.emit(c.x + rand(-1, 1), c.y + 1, c.z + rand(-1, 1), 0, rand(1, 3), 0, 0.5, 1, 0.5, 0.1); }
}
function destroyCar(c) {
  if (c.dead) return;
  c.dead = true; c.deadT = 0; c.siren = false; c.hp = 0;
  c.mesh.traverse(o => { if (o.isMesh) o.material = burntMat; });
  explode(c.x, c.y, c.z, c.lastHitBy);
  if (c === player.car) { damagePlayer(999, true); }
  if (c.occupant) { killPed(c.occupant, 0, 0, 0, c.lastHitBy === 'player'); }
  if (c.driver && c.driver !== 'player') { if (c.lastHitBy === 'player') addHeat(c.driver === 'cop' ? 150 : 60, c.driver === 'cop' ? 'cop' : null); }
  c.driver = null; c.ai = 'none';
  if (c.lastHitBy === 'player') addHeat(30);
}

// AI driving
function aiDrive(c, dt) {
  if (c.dead || !c.driver || c.driver === 'player') { carPhysics(c, 0, 0, true, dt); return; }
  const pursuing = c.ai === 'pursuit', fleeing = c.ai === 'flee';
  const tgt = player.car || player;
  const pd = dist(c.x, c.z, tgt.x, tgt.z);
  let tx, tz, target;
  if (!c.from) { c.from = nearestNode(c.x, c.z); c.to = pickNext(c.from, null); c.next = pickNext(c.to, c.from); }
  const A = nodeXZ(c.from), B = nodeXZ(c.to);
  const dx = Math.sign(B.x - A.x), dz = Math.sign(B.z - A.z);
  const along = (c.x - A.x) * dx + (c.z - A.z) * dz;
  if (along > BLOCK - (pursuing ? 3 : LANE + 1.5)) {
    c.from = c.to; c.to = c.next;
    if (pursuing) { // choose neighbor toward player
      let best = null, bd = 1e9;
      for (const nb of neighbors(c.to)) { if (sameNode(nb, c.from)) continue; const p = nodeXZ(nb); const d = dist(p.x, p.z, tgt.x, tgt.z); if (d < bd) { bd = d; best = nb; } }
      c.next = best || c.from;
    } else c.next = pickNext(c.to, c.from);
    return aiDrive(c, 0) || carPhysics(c, 0, c.steer, false, dt);
  }
  const lane = pursuing ? 0 : LANE;
  const look = Math.min(along + 9, BLOCK);
  tx = A.x + dx * look + (-dz) * lane; tz = A.z + dz * look + dx * lane;
  let base = fleeing ? 30 : pursuing ? c.T.max * 0.85 : c.cruise || 13;
  if (pursuing && pd < 45) { tx = tgt.x + (tgt.vx || 0) * 0.4; tz = tgt.z + (tgt.vz || 0) * 0.4; base = Math.min(base, pd * 1.2 + (player.car ? Math.abs(player.car.speed) : 0)); }
  // turning?
  const N2 = nodeXZ(c.next), turning = Math.sign(N2.x - B.x) !== dx || Math.sign(N2.z - B.z) !== dz;
  if (turning && BLOCK - along < 18 && !(pursuing && pd < 45)) base = Math.min(base, pursuing ? 13 : 7);
  const desired = Math.atan2(tx - c.x, tz - c.z);
  const diff = angDiff(c.h, desired);
  let target2 = base * (1 - Math.min(0.6, Math.abs(diff) * 0.6));
  // obstacle avoidance (traffic only)
  if (!pursuing && dt > 0) {
    const fx = Math.sin(c.h), fz = Math.cos(c.h);
    const check = (ox, oz, minD) => {
      const rx = ox - c.x, rz = oz - c.z, f = rx * fx + rz * fz;
      if (f > 0 && f < 16) { const lat = Math.abs(rx * fz - rz * fx); if (lat < 2.4) target2 = Math.min(target2, Math.max(0, (f - minD) * 1.3)); }
    };
    for (const o of cars) if (o !== c) check(o.x, o.z, 6.5);
    for (const p of peds) if (!p.dead && p.onRoad) check(p.x, p.z, 4);
    if (!player.car) check(player.x, player.z, 4);
    if (target2 < 1 && c.speed < 1) { c.horn += dt; if (c.horn > 2.5 && Math.random() < 0.01 && Audio.ctx) { Audio.blips([392, 392], 0.25, 0.05 * Audio.vol(c.x, c.z), 'square'); } } else c.horn = 0;
  }
  let thr = clamp((target2 - c.speed) * 0.4, -1, 1);
  let steer = clamp(diff * 2.2, -1, 1);
  // stuck recovery
  if (c.rev > 0) { c.rev -= dt; thr = -1; steer = -steer; }
  else if (Math.abs(c.speed) < 0.6 && target2 > 3) { c.stuck += dt; if (c.stuck > 1.6) { c.rev = 1.2; c.stuck = 0; } } else c.stuck = 0;
  if (dt > 0) carPhysics(c, thr, steer, false, dt);
  return true;
}
function carCollisions(dt) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, R = 2.3;
    if (d2 > R * R * 2.2 || d2 < 1e-6) continue;
    // oriented check: use smaller radius along width
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
    const ra = radiusAlong(a, nx, nz), rb = radiusAlong(b, nx, nz);
    if (d >= ra + rb) continue;
    const pen = ra + rb - d;
    const ma = a.dead || !a.driver ? 1.5 : 1, mb = b.dead || !b.driver ? 1.5 : 1;
    a.x -= nx * pen * 0.5; a.z -= nz * pen * 0.5; b.x += nx * pen * 0.5; b.z += nz * pen * 0.5;
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rv < 0) {
      const imp = -1.3 * rv / 2;
      a.vx -= imp * nx / ma; a.vz -= imp * nz / ma; b.vx += imp * nx / mb; b.vz += imp * nz / mb;
      a.speed = a.vx * Math.sin(a.h) + a.vz * Math.cos(a.h); b.speed = b.vx * Math.sin(b.h) + b.vz * Math.cos(b.h);
      if (-rv > 5) {
        const dmg = (-rv - 4) * 2.5;
        const pa = a === player.car, pb = b === player.car;
        damageCar(a, dmg, pb ? 'player' : null); damageCar(b, dmg, pa ? 'player' : null);
        if (pa) b.lastHitBy = 'player'; if (pb) a.lastHitBy = 'player';
        Audio.thud(clamp(-rv / 25, 0.1, 0.9) * Audio.vol(a.x, a.z));
        if (pa || pb) shake = Math.max(shake, -rv / 40);
        for (let k = 0; k < 10; k++) sparks.emit(a.x + nx * ra, 0.7, a.z + nz * ra, rand(-5, 5), rand(1, 5), rand(-5, 5), 0.4, 1, 0.8, 0.4, 1, -15);
        if ((pa || pb) && wanted.level === 0 && (a.driver === 'cop' || b.driver === 'cop')) addHeat(25, 'cop');
      }
    }
  }
}
function radiusAlong(c, nx, nz) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const cosA = Math.abs(nx * fx + nz * fz);
  return lerp(c.T.wid / 2, c.T.len / 2, cosA * cosA) + 0.05;
}
// is point inside car's oriented rect (with margin)? returns push or null
function pointInCar(c, x, z, m) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const rx = x - c.x, rz = z - c.z;
  const lf = rx * fx + rz * fz, ll = rx * fz - rz * fx;
  const hl = c.T.len / 2 + m, hw = c.T.wid / 2 + m;
  if (Math.abs(lf) > hl || Math.abs(ll) > hw) return null;
  const pf = hl - Math.abs(lf), pl = hw - Math.abs(ll);
  if (pf < pl) return { x: fx * Math.sign(lf) * pf, z: fz * Math.sign(lf) * pf };
  return { x: fz * Math.sign(ll) * pl, z: -fx * Math.sign(ll) * pl };
}

// =====================================================================
// PEDESTRIANS
// =====================================================================
function ringCorners(bi, bj) {
  const r = blockRect(bi, bj), o = 1.5;
  return [{ x: r.x0 + o, z: r.z0 + o }, { x: r.x1 - o, z: r.z0 + o }, { x: r.x1 - o, z: r.z1 - o }, { x: r.x0 + o, z: r.z1 - o }];
}
function createPed(kind, x, z, opts = {}) {
  const look = randomLook(kind);
  const m = makeHuman(look); scene.add(m.g);
  const p = Object.assign({ kind, m, x, z, y: groundHeight(x, z), h: rand(0, 6.28), hp: kind === 'cop' ? 90 : kind === 'goon' ? 110 : 60, state: 'walk', phase: rand(0, 6), walkSpeed: rand(1.2, 1.7), shootCd: rand(0.5, 1.5), dead: false, deadT: 0, vx: 0, vy: 0, vz: 0, fleeT: 0, bust: 0, armed: kind === 'cop' || kind === 'goon', punch: 0 }, opts);
  if (p.armed) m.gun.visible = true;
  peds.push(p); return p;
}
function removePed(p) { scene.remove(p.m.g); const i = peds.indexOf(p); if (i >= 0) peds.splice(i, 1); }
function spawnCivilian() {
  const near = player.car || player;
  for (let t = 0; t < 12; t++) {
    if (near.x > BEACH_X0 - 40 && Math.random() < 0.6) {
      const x = rand(BEACH_X0 + 6, SHORE - 3), z = near.z + rand(-130, 130);
      const d = dist(x, z, near.x, near.z); if (d < 45 || d > 140) continue;
      const p = createPed('beach', x, z); p.beach = true; p.target = { x: rand(BEACH_X0 + 6, SHORE - 3), z: z + rand(-30, 30) }; return p;
    }
    const bi = clamp(Math.floor(near.x / BLOCK) + randi(-2, 2), 0, N - 1), bj = clamp(Math.floor(near.z / BLOCK) + randi(-2, 2), 0, N - 1);
    const cs = ringCorners(bi, bj), k = randi(0, 3), a = cs[k], b = cs[(k + 1) % 4], tt = Math.random();
    const x = lerp(a.x, b.x, tt), z = lerp(a.z, b.z, tt);
    const d = dist(x, z, near.x, near.z); if (d < 40 || d > 140) continue;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const p = createPed('civ', x, z, { bi, bj, k: dir > 0 ? (k + 1) % 4 : k, dir });
    return p;
  }
}
function pedNextWaypoint(p) {
  if (p.beach) { p.target = { x: rand(BEACH_X0 + 6, SHORE - 3), z: p.z + rand(-30, 30) }; if (Math.random() < 0.4) p.idleT = rand(2, 8); return; }
  if (p.bi === undefined) { p.bi = clamp(Math.floor(p.x / BLOCK), 0, N - 1); p.bj = clamp(Math.floor(p.z / BLOCK), 0, N - 1); p.k = 0; p.dir = 1; }
  p.onRoad = false;
  if (Math.random() < 0.22) {
    const opts = { 0: [[-1, 0, 1], [0, -1, 3]], 1: [[1, 0, 0], [0, -1, 2]], 2: [[1, 0, 3], [0, 1, 1]], 3: [[-1, 0, 2], [0, 1, 0]] }[p.k];
    const o = pick(opts), nbi = p.bi + o[0], nbj = p.bj + o[1];
    if (nbi >= 0 && nbi < N && nbj >= 0 && nbj < N) { p.bi = nbi; p.bj = nbj; p.k = o[2]; p.onRoad = true; return; }
  }
  p.k = (p.k + p.dir + 4) % 4;
}
function killPed(p, vx, vy, vz, byPlayer) {
  if (p.dead) return;
  p.dead = true; p.hp = 0; p.vx = vx; p.vy = vy; p.vz = vz; p.deadT = 0;
  p.m.gun.visible = false;
  for (let i = 0; i < 14; i++) blood.emit(p.x, p.y + 1, p.z, rand(-2, 2) + vx * 0.2, rand(0, 3), rand(-2, 2) + vz * 0.2, 0.8, 0.6, 0.02, 0.02, 1, -12);
  if (p.car) { p.car = null; }
  if (byPlayer) {
    if (p.kind === 'cop') addHeat(150, 'cop'); else if (p.kind !== 'goon' && p.kind !== 'target') addHeat(60);
    if (Math.random() < 0.7) spawnPickup('cash', p.x + rand(-.5, .5), p.z + rand(-.5, .5), p.kind === 'goon' ? randi(50, 200) : randi(5, 60));
    if (p.kind === 'cop' && Math.random() < 0.5) spawnPickup('ammo', p.x + 0.6, p.z, 0);
  }
  alarm(p.x, p.z, 30);
  if (p.onDeath) p.onDeath(p);
}
function damagePed(p, dmg, dx, dz, byPlayer) {
  if (p.dead) return;
  p.hp -= dmg;
  for (let i = 0; i < 6; i++) blood.emit(p.x, p.y + 1.2, p.z, dx * 2 + rand(-1, 1), rand(0, 2), dz * 2 + rand(-1, 1), 0.6, 0.6, 0.02, 0.02, 1, -12);
  if (p.hp <= 0) { killPed(p, dx * 4, 2, dz * 4, byPlayer); return; }
  if (byPlayer) {
    if (p.kind === 'cop') addHeat(60, 'cop'); else if (p.kind === 'civ' || p.kind === 'beach') addHeat(20);
    if (p.kind === 'goon' || p.kind === 'target' || p.kind === 'cop') p.state = 'attack';
    else if (Math.random() < 0.2) { p.state = 'attack'; p.armed = Math.random() < 0.4; p.m.gun.visible = p.armed; }
    else { p.state = 'flee'; p.fleeT = 10; p.fear = { x: player.x, z: player.z }; }
  }
}
function alarm(x, z, r) {
  for (const p of peds) if (!p.dead && (p.kind === 'civ' || p.kind === 'beach') && p.state !== 'attack' && dist(p.x, p.z, x, z) < r) { p.state = 'flee'; p.fleeT = rand(6, 12); p.fear = { x, z }; }
  for (const p of peds) if (!p.dead && (p.kind === 'goon' || p.kind === 'target') && dist(p.x, p.z, x, z) < r * 1.5 && p.alertable !== false) { if (p.kind === 'target' && p.onAlert) p.onAlert(p); else p.state = 'attack'; }
}
function updatePed(p, dt) {
  if (p.car) { p.x = p.car.x; p.z = p.car.z; p.y = p.car.y; return; }
  if (p.dead) {
    p.deadT += dt;
    if (p.vy !== 0 || p.y > groundHeight(p.x, p.z) + 0.01) {
      p.vy -= 20 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
      const gh = groundHeight(p.x, p.z); if (p.y <= gh) { p.y = gh; p.vy = 0; p.vx *= 0.3; p.vz *= 0.3; }
      pushCircle(p, 0.3);
    }
    p.m.g.position.set(p.x, p.y + 0.15, p.z);
    p.m.g.rotation.x = lerp(p.m.g.rotation.x, -Math.PI / 2, Math.min(1, dt * 8));
    return;
  }
  const P = player.car || player;
  const pd = dist(p.x, p.z, P.x, P.z);
  let mx = 0, mz = 0, spd = 0, aim = false, faceTo = null;
  switch (p.state) {
    case 'walk': {
      if (p.idleT > 0) { p.idleT -= dt; break; }
      let t = p.target;
      if (!p.beach) { const cs = ringCorners(p.bi ?? 0, p.bj ?? 0); if (p.bi === undefined) pedNextWaypoint(p); t = ringCorners(p.bi, p.bj)[p.k]; }
      const d = dist(p.x, p.z, t.x, t.z);
      if (d < 0.6) pedNextWaypoint(p);
      else { mx = (t.x - p.x) / d; mz = (t.z - p.z) / d; spd = p.walkSpeed; }
      break;
    }
    case 'flee': {
      p.fleeT -= dt;
      const d = dist(p.x, p.z, p.fear.x, p.fear.z) + 0.01;
      mx = (p.x - p.fear.x) / d; mz = (p.z - p.fear.z) / d; spd = 5.2;
      if (p.fleeT <= 0) { p.state = 'walk'; p.bi = undefined; }
      break;
    }
    case 'idle': break;
    case 'leave': { mx = (p.x - P.x) / (pd + .01); mz = (p.z - P.z) / (pd + .01); spd = 2; break; }
    case 'attack': {
      if (player.dead) { p.state = p.kind === 'cop' ? 'leave' : 'idle'; break; }
      faceTo = P;
      const copNoShoot = p.kind === 'cop' && wanted.level <= 1 && !player.car;
      const range = !p.armed || copNoShoot ? 1.3 : (p.kind === 'cop' ? 16 : 14);
      if (pd > range) { mx = (P.x - p.x) / pd; mz = (P.z - p.z) / pd; spd = pd > 25 ? 5.5 : 4.2; }
      if (p.armed && !copNoShoot) {
        aim = pd < 45;
        p.shootCd -= dt;
        if (p.shootCd <= 0 && pd < 45) { p.shootCd = p.kind === 'cop' ? rand(0.5, 1.1) : rand(0.4, 1.0); npcShoot(p, P, pd); }
      } else if (copNoShoot) {
        if (pd < 1.8) { p.bust += dt; if (p.bust > 1.2) busted(); } else p.bust = 0;
      } else if (pd < 1.4) {
        p.shootCd -= dt; if (p.shootCd <= 0) { p.shootCd = 0.9; p.punch = 1; Audio.punch(); damagePlayer(6); }
      }
      break;
    }
  }
  if (spd > 0) {
    p.x += mx * spd * dt; p.z += mz * spd * dt;
    const want = Math.atan2(mx, mz); p.h += angDiff(p.h, want) * Math.min(1, dt * 8);
  }
  if (faceTo) { const want = Math.atan2(faceTo.x - p.x, faceTo.z - p.z); p.h += angDiff(p.h, want) * Math.min(1, dt * 8); }
  pushCircle(p, 0.35);
  if (inWater(p.x, p.z) && p.state !== 'attack') { p.x -= 2 * dt; }
  p.y = groundHeight(p.x, p.z);
  p.phase += spd * dt * 2.6; p.punch = Math.max(0, p.punch - dt * 4);
  p.m.g.position.set(p.x, p.y, p.z); p.m.g.rotation.y = p.h;
  animHuman(p.m, p.phase, Math.min(1, spd / 2), aim, p.punch);
}
function npcShoot(p, tgt, d) {
  const hx = p.x + Math.sin(p.h) * 0.6, hz = p.z + Math.cos(p.h) * 0.6, hy = p.y + 1.45;
  const ty = (tgt.y || 0) + 1.2;
  if (!lineOfSight(hx, hy, hz, tgt.x, ty, tgt.z)) return;
  const acc = (p.kind === 'cop' ? 0.35 + wanted.level * 0.06 : 0.4) * clamp(1.2 - d / 45, 0.15, 1) * (player.car ? 0.7 : 1) * (player.speed > 5 ? 0.7 : 1);
  const hit = Math.random() < acc;
  const ox = hit ? 0 : rand(-2, 2), oz = hit ? 0 : rand(-2, 2);
  tracer(hx, hy, hz, tgt.x + ox, ty + (hit ? 0 : rand(-1, 1)), tgt.z + oz);
  Audio.shot(p.x, p.z, p.kind === 'goon' && Math.random() < .5 ? 'smg' : 'pistol');
  for (let i = 0; i < 3; i++) sparks.emit(hx, hy, hz, rand(-1, 1), rand(0, 1), rand(-1, 1), 0.08, 1, 0.9, 0.5);
  if (hit) {
    if (player.car) { damageCar(player.car, 6); if (Math.random() < 0.35) damagePlayer(4); }
    else damagePlayer(p.kind === 'goon' ? 7 : 6);
  }
  alarm(p.x, p.z, 35);
}

// =====================================================================
// PICKUPS
// =====================================================================
const pickups = [];
const pickupGeo = { cash: new THREE.BoxGeometry(0.6, 0.35, 0.35), health: new THREE.BoxGeometry(0.6, 0.6, 0.6), armor: new THREE.BoxGeometry(0.7, 0.8, 0.25), ammo: new THREE.BoxGeometry(0.5, 0.35, 0.35), weapon: new THREE.BoxGeometry(0.9, 0.25, 0.25) };
const pickupMat = { cash: new THREE.MeshBasicMaterial({ color: 0x3ddc5a }), health: new THREE.MeshBasicMaterial({ color: 0xff3b3b }), armor: new THREE.MeshBasicMaterial({ color: 0x3b9cff }), ammo: new THREE.MeshBasicMaterial({ color: 0xffb000 }), weapon: new THREE.MeshBasicMaterial({ color: 0xff7bff }) };
function spawnPickup(type, x, z, amount, opts = {}) {
  const m = new THREE.Mesh(pickupGeo[type], pickupMat[type]); m.position.set(x, groundHeight(x, z) + 0.7, z); scene.add(m);
  const p = Object.assign({ type, x, z, amount, m, t: 0, life: type === 'cash' || type === 'ammo' ? 40 : Infinity }, opts); pickups.push(p); return p;
}
function updatePickups(dt) {
  const P = player.car || player;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i]; k.t += dt; k.m.rotation.y += dt * 2; k.m.position.y = groundHeight(k.x, k.z) + 0.7 + Math.sin(k.t * 3) * 0.15;
    if (k.hidden) { k.respawn -= dt; if (k.respawn <= 0) { k.hidden = false; k.m.visible = true; } continue; }
    if (k.t > k.life) { scene.remove(k.m); pickups.splice(i, 1); continue; }
    if (player.dead || dist(P.x, P.z, k.x, k.z) > (player.car ? 3 : 1.4)) continue;
    let msg = '';
    if (k.type === 'cash') { S.money += k.amount; msg = `+$${k.amount}`; }
    if (k.type === 'health') { if (S.hp >= 100) continue; S.hp = 100; msg = 'Health restored'; }
    if (k.type === 'armor') { if (S.armor >= 100) continue; S.armor = 100; msg = 'Body armor'; }
    if (k.type === 'ammo') { const w = WEAPONS[S.weapon]; const id = w.melee ? 'pistol' : w.id; S.ammo[id] += (WEAPONS.find(q => q.id === id).clip) * 2; msg = 'Ammo'; }
    if (k.type === 'weapon') { S.owned[k.weapon] = true; const w = WEAPONS.find(q => q.id === k.weapon); S.ammo[k.weapon] += w.clip * 3; if (!S.clip[k.weapon]) S.clip[k.weapon] = w.clip; S.weapon = WEAPONS.indexOf(w); msg = w.name; }
    Audio.pickup(); notify(msg, 1.5);
    if (k.respawnTime) { k.hidden = true; k.m.visible = false; k.respawn = k.respawnTime; }
    else { scene.remove(k.m); pickups.splice(i, 1); }
  }
}
function placeWorldPickups() {
  const spots = [[1, 1, 'health'], [5, 5, 'health'], [8, 8, 'health'], [2, 8, 'armor'], [7, 1, 'armor'], [3, 3, 'ammo'], [6, 7, 'ammo'], [8, 5, 'ammo']];
  for (const [bi, bj, type] of spots) { const p = sidewalkPt(bi, bj, pick(['n', 's', 'e', 'w']), rand(.2, .8)); spawnPickup(type, p.x, p.z, 0, { respawnTime: 90 }); }
  for (const [bi, bj, w] of [[4, 0, 'smg'], [9, 7, 'shotgun'], [0, 9, 'rifle'], [6, 1, 'smg']]) { const p = sidewalkPt(bi, bj, 's', .5); spawnPickup('weapon', p.x, p.z, 0, { weapon: w, respawnTime: 120 }); }
  for (let i = 0; i < 18; i++) { const p = sidewalkPt(randi(0, N - 1), randi(0, N - 1), pick(['n', 's', 'e', 'w']), rand(.1, .9)); spawnPickup('cash', p.x, p.z, randi(20, 150), { respawnTime: 150, life: Infinity }); }
  spawnPickup('cash', PIER.x1 - 2, (PIER.z0 + PIER.z1) / 2, 500, { respawnTime: 300, life: Infinity });
}

// =====================================================================
// PLAYER
// =====================================================================
let fireCd = 0, reloading = 0, hitMarker = 0, regenT = 0;
function damagePlayer(d, ignoreArmor) {
  if (player.dead) return;
  if (!ignoreArmor && S.armor > 0) { const a = Math.min(S.armor, d * 0.7); S.armor -= a; d -= a; }
  S.hp -= d; S.lastHit = now; regenT = 0;
  $('dmg').style.boxShadow = 'inset 0 0 160px rgba(255,0,0,.55)'; setTimeout(() => $('dmg').style.boxShadow = 'inset 0 0 160px rgba(255,0,0,0)', 150);
  if (S.hp <= 0) wasted();
}
function toggleCar() {
  if (player.dead) return;
  if (player.car) { exitCar(); return; }
  let best = null, bd = 4.2;
  for (const c of cars) { if (c.dead) continue; const d = dist(c.x, c.z, player.x, player.z); if (d < bd) { bd = d; best = c; } }
  if (!best) return;
  enterCar(best);
}
function enterCar(c) {
  if (c.driver && c.driver !== 'player') {
    const left = { x: Math.cos(c.h), z: -Math.sin(c.h) };
    const ex = c.x + left.x * (c.T.wid / 2 + 0.8), ez = c.z + left.z * (c.T.wid / 2 + 0.8);
    const kind = c.driver === 'cop' ? 'cop' : c.driver === 'goon' ? 'goon' : 'civ';
    let p;
    if (c.occupant) { p = c.occupant; p.x = ex; p.z = ez; p.m.g.visible = true; p.car = null; c.occupant = null; }
    else p = createPed(kind, ex, ez);
    if (kind === 'civ') { if (Math.random() < 0.15) { p.state = 'attack'; } else { p.state = 'flee'; p.fleeT = 12; p.fear = { x: player.x, z: player.z }; } }
    else p.state = 'attack';
    Audio.punch();
    if (kind === 'cop') addHeat(120, 'cop');
    else if (copNearby(50)) addHeat(40);
    if (c.onJack) c.onJack(c);
  }
  c.driver = 'player'; c.ai = 'none'; c.siren = false; c.keep = true; c.from = null;
  player.car = c; player.model.g.visible = false;
  if (Radio.idx > 0) showRadio();
  yaw = c.h;
}
function exitCar() {
  const c = player.car;
  const left = { x: Math.cos(c.h), z: -Math.sin(c.h) };
  player.x = c.x + left.x * (c.T.wid / 2 + 0.7); player.z = c.z + left.z * (c.T.wid / 2 + 0.7);
  pushCircle(player, 0.4);
  if (pointInCar(c, player.x, player.z, 0.3)) { player.x = c.x - left.x * (c.T.wid / 2 + 0.7); player.z = c.z - left.z * (c.T.wid / 2 + 0.7); }
  player.y = groundHeight(player.x, player.z) + 0.3; player.vy = 0;
  if (Math.abs(c.speed) > 12) { damagePlayer(Math.abs(c.speed) * 0.8); notify('You bailed out!', 1.5); }
  c.driver = null; player.car = null; player.model.g.visible = true; player.h = c.h; c.steer = 0;
  if (Radio.idx > 0) $('radio').style.display = 'none';
}
function copNearby(r) {
  for (const p of peds) if (!p.dead && p.kind === 'cop' && dist(p.x, p.z, player.x, player.z) < r) return true;
  for (const c of cars) if (!c.dead && c.driver === 'cop' && dist(c.x, c.z, player.x, player.z) < r) return true;
  return false;
}
function reload() {
  const w = WEAPONS[S.weapon]; if (w.melee || reloading > 0) return;
  if (S.clip[w.id] >= w.clip || S.ammo[w.id] <= 0) return;
  reloading = 1.3;
  Audio.blips([300, 500], 0.1, 0.08);
}
function finishReload() {
  const w = WEAPONS[S.weapon]; if (w.melee) return;
  const need = w.clip - S.clip[w.id], take = Math.min(need, S.ammo[w.id]);
  S.clip[w.id] += take; S.ammo[w.id] -= take;
}
const _v = new THREE.Vector3();
function playerFire() {
  const w = WEAPONS[S.weapon];
  if (fireCd > 0 || reloading > 0 || player.dead) return false;
  if (w.melee) {
    if (player.car) return false;
    fireCd = w.rate; player.punch = 1;
    let best = null, bd = 2.0;
    for (const p of peds) { if (p.dead) continue; const d = dist(p.x, p.z, player.x, player.z); const a = Math.abs(angDiff(player.h, Math.atan2(p.x - player.x, p.z - player.z))); if (d < bd && a < 1.0) { bd = d; best = p; } }
    if (best) { Audio.punch(); const dx = (best.x - player.x) / bd, dz = (best.z - player.z) / bd; damagePed(best, w.dmg, dx, dz, true); best.x += dx * 0.5; best.z += dz * 0.5; }
    return true;
  }
  if (S.clip[w.id] <= 0) { if (S.ammo[w.id] > 0) reload(); else { Audio.blips([200], 0.05, 0.08); fireCd = 0.3; } return true; }
  S.clip[w.id]--; fireCd = w.rate;
  camera.getWorldDirection(_v);
  if (IS_TOUCH) { // aim assist: lock onto the nearest threat close to the crosshair
    let best = null, bs = 0.16;
    for (const p of peds) {
      if (p.dead || p.car) continue;
      const tx = p.x - camera.position.x, ty = p.y + 1.25 - camera.position.y, tz = p.z - camera.position.z, L = Math.hypot(tx, ty, tz);
      if (L > w.range || L < 1) continue;
      const ang = Math.acos(clamp((tx * _v.x + ty * _v.y + tz * _v.z) / L, -1, 1));
      const score = ang * (p.state === 'attack' ? 0.6 : 1);
      if (score < bs && lineOfSight(camera.position.x, camera.position.y, camera.position.z, p.x, p.y + 1.25, p.z)) { bs = score; best = { tx, ty, tz, L }; }
    }
    if (best) _v.set(best.tx / best.L, best.ty / best.L, best.tz / best.L);
  }
  const cp = camera.position;
  // start ray at the point nearest to the shooter to avoid hitting things behind
  const src = player.car || player;
  const t0 = Math.max(0, (src.x - cp.x) * _v.x + ((src.y || 0) + 1.4 - cp.y) * _v.y + (src.z - cp.z) * _v.z);
  const ox = cp.x + _v.x * t0, oy = cp.y + _v.y * t0, oz = cp.z + _v.z * t0;
  const fx = Math.sin(player.car ? yaw : player.h), fz = Math.cos(player.car ? yaw : player.h);
  const hx = src.x + fx * 0.7 - fz * 0.35, hy = (src.y || 0) + (player.car ? 1.6 : 1.4), hz = src.z + fz * 0.7 + fx * 0.35;
  const spread = w.spread * (aiming ? 0.6 : 1.4) * (player.car ? 1.6 : 1);
  let anyHit = false;
  for (let k = 0; k < w.pellets; k++) {
    let dx = _v.x + rand(-spread, spread), dy = _v.y + rand(-spread, spread), dz = _v.z + rand(-spread, spread);
    const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
    const hit = raycastWorld(ox, oy, oz, dx, dy, dz, w.range);
    const ex = ox + dx * hit.t, ey = oy + dy * hit.t, ez = oz + dz * hit.t;
    tracer(hx, hy, hz, ex, ey, ez);
    if (hit.ped) { damagePed(hit.ped, w.dmg * (ey - hit.ped.y > 1.5 ? 2.5 : 1), dx, dz, true); anyHit = true; }
    else if (hit.car) { hit.car.lastHitBy = 'player'; damageCar(hit.car, w.dmg * 0.45, 'player'); for (let i = 0; i < 4; i++) sparks.emit(ex, ey, ez, rand(-3, 3), rand(0, 3), rand(-3, 3), 0.3, 1, 0.9, 0.5, 1, -12); anyHit = true; if (hit.car.driver === 'civ' && hit.car.ai === 'traffic') { hit.car.ai = 'flee'; hit.car.cruise = 28; } }
    else if (hit.heli) { heli.hp -= w.dmg; anyHit = true; for (let i = 0; i < 4; i++) sparks.emit(ex, ey, ez, rand(-3, 3), rand(0, 3), rand(-3, 3), 0.3, 1, 0.9, 0.5, 1, -12); }
    else if (hit.t < w.range) { for (let i = 0; i < 3; i++) sparks.emit(ex, ey, ez, rand(-2, 2), rand(0, 2), rand(-2, 2), 0.25, 1, 0.85, 0.6, 1, -12); smoke.emit(ex, ey, ez, 0, 0.5, 0, 0.6, 0.6, 0.6, 0.6, 0.3); }
  }
  if (anyHit) hitMarker = 0.15;
  Audio.shot(src.x, src.z, w.id);
  flashLight.position.set(hx, hy, hz); flashLight.intensity = 30; flashLight.distance = 12;
  for (let i = 0; i < 4; i++) fire.emit(hx, hy, hz, fx * rand(1, 4), rand(-.3, .3), fz * rand(1, 4), 0.05, 1, 0.8, 0.3);
  shake = Math.max(shake, w.id === 'shotgun' ? 0.25 : 0.06);
  alarm(src.x, src.z, 45);
  if (copNearby(55)) addHeat(35, 'cop');
  return true;
}
function raycastWorld(ox, oy, oz, dx, dy, dz, max) {
  let best = { t: rayBuildings(ox, oy, oz, dx, dy, dz, max) };
  for (const p of peds) {
    if (p.dead || p.car) continue;
    if (Math.abs(p.x - ox) > max && Math.abs(p.z - oz) > max) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, p.x - 0.35, p.y, p.z - 0.35, p.x + 0.35, p.y + 1.9, p.z + 0.35);
    if (t < best.t) best = { t, ped: p };
  }
  for (const c of cars) {
    if (c === player.car) continue;
    const s = Math.sin(-c.h), co = Math.cos(-c.h);
    const rx = ox - c.x, rz = oz - c.z;
    const lx = rx * co + rz * s, lz = -rx * s + rz * co, ldx = dx * co + dz * s, ldz = -dx * s + dz * co;
    const t = rayAABB(lx, oy - c.y, lz, ldx, dy, ldz, -c.T.wid / 2, 0, -c.T.len / 2, c.T.wid / 2, 0.35 + c.T.h + c.T.cab, c.T.len / 2);
    if (t < best.t) best = { t, car: c };
  }
  if (heli && !heli.falling) {
    const t = rayAABB(ox, oy, oz, dx, dy, dz, heli.x - 1.8, heli.y - 1.5, heli.z - 1.8, heli.x + 1.8, heli.y + 1.5, heli.z + 1.8);
    if (t < best.t) best = { t, heli: true };
  }
  return best;
}
function updatePlayer(dt) {
  if (player.dead) return;
  // health regen to 50
  regenT += dt; if (regenT > 6 && S.hp < 50) S.hp = Math.min(50, S.hp + dt * 4);
  fireCd -= dt;
  if (reloading > 0) { reloading -= dt; if (reloading <= 0) finishReload(); }
  const w = WEAPONS[S.weapon];
  if (mouseDown && !mapOpen) { if (playerFire() && !w.auto) mouseDown = false; }
  // arrow-key camera
  if (keys.ArrowLeft) yaw += dt * 2.2; if (keys.ArrowRight) yaw -= dt * 2.2;
  if (keys.ArrowUp) pitch = clamp(pitch + dt * 1.2, -0.75, 0.9); if (keys.ArrowDown) pitch = clamp(pitch - dt * 1.2, -0.75, 0.9);

  if (player.car) {
    const c = player.car;
    const thr = clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - TC.jy * 1.3, -1, 1), st = clamp((keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) - TC.jx * 1.4, -1, 1);
    carPhysics(c, thr, st, keys.Space, dt);
    player.x = c.x; player.z = c.z; player.y = c.y; player.speed = Math.abs(c.speed);
    // run over peds
    if (Math.abs(c.speed) > 4) for (const p of peds) {
      if (p.dead || p.car) continue;
      if (pointInCar(c, p.x, p.z, 0.35)) {
        const fx = Math.sin(c.h), fz = Math.cos(c.h);
        killPed(p, c.vx * 0.8 + rand(-2, 2), Math.abs(c.speed) * 0.35, c.vz * 0.8 + rand(-2, 2), true);
        Audio.thud(0.6); if (p.kind !== 'cop') addHeat(20);
        c.speed *= 0.92;
      }
    }
    if (c.dead) exitCar();
    return;
  }
  // on foot
  const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - TC.jy, side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + TC.jx;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
  let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
  const ml = Math.hypot(mx, mz);
  const swim = inWater(player.x, player.z);
  const joyMag = Math.hypot(TC.jx, TC.jy);
  const sp = (swim ? 2.5 : keys.ShiftLeft || keys.ShiftRight || joyMag > 0.92 ? 8 : aiming ? 2.8 : 4.6) * (joyMag > 0 && joyMag < 0.92 && !keys.KeyW ? Math.max(0.35, joyMag / 0.92) : 1);
  if (ml > 0) { mx /= ml; mz /= ml; }
  player.vx = lerp(player.vx, mx * sp, Math.min(1, dt * 12)); player.vz = lerp(player.vz, mz * sp, Math.min(1, dt * 12));
  player.x += player.vx * dt; player.z += player.vz * dt;
  player.speed = Math.hypot(player.vx, player.vz);
  const aimMode = aiming || (mouseDown && !w.melee) || now - lastShotFace < 0.6;
  if (mouseDown && !w.melee) lastShotFace = now;
  if (aimMode) player.h += angDiff(player.h, yaw) * Math.min(1, dt * 20);
  else if (ml > 0) player.h += angDiff(player.h, Math.atan2(mx, mz)) * Math.min(1, dt * 10);
  // jump & gravity
  const gh = swim ? -1.0 : groundHeight(player.x, player.z);
  if (keys.Space && player.onGround && !swim) { player.vy = 6.5; player.onGround = false; }
  player.vy -= 20 * dt; player.y += player.vy * dt;
  if (player.y <= gh) { player.y = gh; player.vy = 0; player.onGround = true; }
  else if (player.y > gh + 0.3) player.onGround = false;
  else if (player.y < gh + 0.3 && player.vy <= 0) { player.y = lerp(player.y, gh, Math.min(1, dt * 15)); player.onGround = true; }
  pushCircle(player, 0.4, player.y);
  // collide with cars
  for (const c of cars) {
    const push = pointInCar(c, player.x, player.z, 0.4);
    if (!push) continue;
    if (player.y > c.y + 0.35 + c.T.h + c.T.cab - 0.2) { player.y = Math.max(player.y, c.y + 0.35 + c.T.h + c.T.cab); player.vy = Math.max(0, player.vy); player.onGround = true; continue; }
    player.x += push.x; player.z += push.z;
    const rel = Math.hypot(c.vx - player.vx, c.vz - player.vz);
    if (rel > 7 && c.driver && now - (player.knockT || 0) > 1) { player.knockT = now; damagePlayer(rel * 2.2); player.vy = 5; player.vx = c.vx; player.vz = c.vz; Audio.thud(0.6); }
  }
  // animate
  player.phase += player.speed * dt * 2.4; player.punch = Math.max(0, player.punch - dt * 4);
  const m = player.model;
  m.g.position.set(player.x, player.y, player.z); m.g.rotation.y = player.h;
  animHuman(m, player.phase, Math.min(1, player.speed / 3) * (swim ? 0.4 : 1), aimMode && !w.melee, player.punch);
  m.gun.visible = !w.melee;
}
let lastShotFace = -9;

// =====================================================================
// WANTED / POLICE
// =====================================================================
const HEAT = [0, 1, 160, 380, 700, 1100];
function addHeat(v, tag) {
  if (player.dead) return;
  if (v <= 0) return;
  if (wanted.level === 0 && tag !== 'cop' && !copNearby(80) && v < 40 && Math.random() < 0.5) return; // nobody saw
  wanted.heat += v;
  let lv = 0; for (let i = 1; i <= 5; i++) if (wanted.heat >= HEAT[i]) lv = i;
  if (lv > wanted.level) { wanted.level = lv; wanted.lastSeen = 0; wanted.seen = true; }
}
function setWanted(lv) { if (lv > wanted.level) { wanted.level = lv; wanted.heat = Math.max(wanted.heat, HEAT[lv]); wanted.lastSeen = 0; wanted.seen = true; } }
function clearWanted() {
  wanted.level = 0; wanted.heat = 0;
  for (const c of cars) if (c.driver === 'cop') { c.ai = 'traffic'; c.siren = false; c.cruise = 14; }
  for (const p of peds) if (p.kind === 'cop' && !p.dead) p.state = 'leave';
  if (heli) heli.leaving = true;
}
function updateWanted(dt) {
  if (wanted.level === 0) {
    // patrol cops react to crimes handled in addHeat
    return;
  }
  const P = player.car || player;
  // can police see the player?
  let seen = false;
  const sight = 70 + wanted.level * 10;
  for (const c of cars) if (!c.dead && c.driver === 'cop' && dist(c.x, c.z, P.x, P.z) < sight && lineOfSight(c.x, 1.5, c.z, P.x, 1.5, P.z)) { seen = true; break; }
  if (!seen) for (const p of peds) if (!p.dead && p.kind === 'cop' && p.state === 'attack' && dist(p.x, p.z, P.x, P.z) < sight && lineOfSight(p.x, 1.6, p.z, P.x, 1.5, P.z)) { seen = true; break; }
  if (!seen && heli && !heli.falling && dist(heli.x, heli.z, P.x, P.z) < 90) seen = true;
  wanted.seen = seen;
  if (seen) wanted.lastSeen = 0; else wanted.lastSeen += dt;
  if (wanted.lastSeen > 8 + wanted.level * 3.5) { clearWanted(); notify('You lost the cops.', 2); return; }
  // switch nearby patrol cars to pursuit
  for (const c of cars) if (c.driver === 'cop' && c.ai !== 'pursuit' && c.ai !== 'none' && dist(c.x, c.z, P.x, P.z) < 160) { c.ai = 'pursuit'; c.siren = true; }
  // spawn pursuit units
  const wantCars = [0, 1, 3, 4, 6, 7][wanted.level];
  let have = 0; for (const c of cars) if (c.driver === 'cop' && !c.dead) have++;
  for (const p of peds) if (p.kind === 'cop' && !p.dead) have += 0.3;
  wanted.spawnCd -= dt;
  if (have < wantCars && wanted.spawnCd <= 0) { wanted.spawnCd = 2.5; spawnCarNear(true); }
  if (wanted.level >= 4 && !heli) spawnHeli();
  // cops exit cars when close
  for (const c of cars) {
    if (c.dead || c.driver !== 'cop' || c.ai !== 'pursuit') continue;
    const d = dist(c.x, c.z, P.x, P.z);
    if (d < 16 && (!player.car || Math.abs(player.car.speed) < 4) && Math.abs(c.speed) < 8) {
      c.driver = null; c.ai = 'none';
      const n = wanted.level >= 3 ? 2 : randi(1, 2);
      for (let i = 0; i < n; i++) {
        const side = i === 0 ? 1 : -1, lx = Math.cos(c.h) * side, lz = -Math.sin(c.h) * side;
        const p = createPed('cop', c.x + lx * 1.8, c.z + lz * 1.8); p.state = 'attack'; p.shootCd = rand(0.8, 1.6);
      }
    }
    // shoot from car at 3+
    if (wanted.level >= 3 && d < 30) {
      c.shootCd = (c.shootCd || rand(1, 2)) - dt;
      if (c.shootCd <= 0) { c.shootCd = rand(0.8, 1.8); npcShoot({ x: c.x, z: c.z, y: c.y + 0.3, h: Math.atan2(P.x - c.x, P.z - c.z), kind: 'cop' }, P, d); }
    }
  }
  // dragged out of a stopped car at 1 star
  if (player.car && wanted.level <= 2 && Math.abs(player.car.speed) < 1) {
    let close = false; for (const p of peds) if (!p.dead && p.kind === 'cop' && dist(p.x, p.z, P.x, P.z) < 3) close = true;
    wanted.bustCar = close ? (wanted.bustCar || 0) + dt : 0;
    if (wanted.bustCar > 2.5) busted();
  }
}
function spawnCarNear(police, parked) {
  const P = player.car || player;
  for (let t = 0; t < 25; t++) {
    const from = [randi(0, N), randi(0, N)], to = pick(neighbors(from));
    const A = nodeXZ(from), B = nodeXZ(to), dx = Math.sign(B.x - A.x), dz = Math.sign(B.z - A.z);
    const along = rand(12, BLOCK - 12), off = parked ? HR - 1.4 : LANE;
    const x = A.x + dx * along - dz * off, z = A.z + dz * along + dx * off;
    const d = dist(x, z, P.x, P.z);
    const minD = police ? 90 : 70, maxD = police ? 170 : 170;
    if (d < minD || d > maxD) continue;
    if (cars.some(c => dist(c.x, c.z, x, z) < 8)) continue;
    let type = police ? 'police' : pick(['sedan', 'sedan', 'sedan', 'suv', 'suv', 'sports', 'taxi', 'van', 'convert']);
    const c = createCar(type, x, z, Math.atan2(dx, dz));
    if (!parked) {
      c.driver = police ? 'cop' : 'civ'; c.from = from; c.to = to; c.next = pickNext(to, from); c.cruise = rand(11, 16);
      c.ai = police ? (wanted.level > 0 ? 'pursuit' : 'traffic') : 'traffic'; c.siren = police && wanted.level > 0;
      c.speed = police ? 15 : c.cruise * 0.8; c.vx = Math.sin(c.h) * c.speed; c.vz = Math.cos(c.h) * c.speed;
    }
    return c;
  }
}
function spawnHeli() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2, 4.5), lam(0x1c2a44)); body.position.y = 0; g.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.5, 4.55), lam(0xffffff)); g.add(stripe);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.2), glassMat); nose.position.set(0, 0.1, 2.6); g.add(nose);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 5), lam(0x1c2a44)); tail.position.set(0, 0.5, -4.5); g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.5, 0.8), lam(0x1c2a44)); fin.position.set(0, 1.1, -6.8); g.add(fin);
  const rotor = new THREE.Group(); rotor.position.y = 1.3; g.add(rotor);
  for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(11, 0.06, 0.35), lam(0x111111)); b.rotation.y = i * Math.PI / 2; rotor.add(b); }
  for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 4), lam(0x222222)); sk.position.set(s * 1.1, -1.3, 0); g.add(sk); }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(5, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = -20; g.add(beam);
  g.traverse(o => { if (o.isMesh && o !== beam) o.castShadow = true; });
  const P = player.car || player;
  heli = { mesh: g, rotor, beam, x: P.x + 150, y: 60, z: P.z + 150, h: 0, hp: 350, cd: 3, t: 0, vy: 0 };
  scene.add(g);
}
function updateHeli(dt) {
  if (!heli) return;
  const h = heli, P = player.car || player;
  h.t += dt; h.rotor.rotation.y += dt * 30;
  if (h.falling) {
    h.vy -= 15 * dt; h.y += h.vy * dt; h.h += dt * 4; h.x += Math.sin(h.t) * dt * 5;
    if (Math.random() < 0.8) smoke.emit(h.x, h.y, h.z, rand(-1, 1), 2, rand(-1, 1), 2, 0.1, 0.1, 0.1, 0.6);
    fire.emit(h.x, h.y, h.z, rand(-1, 1), rand(1, 3), rand(-1, 1), 0.4, 1, 0.5, 0.1);
    if (h.y < groundHeight(h.x, h.z) + 1) { explode(h.x, h.y, h.z, 'player'); scene.remove(h.mesh); heli = null; }
  } else {
    if (h.hp <= 0) { h.falling = true; h.vy = 0; addHeat(200, 'cop'); notify('Police helicopter down!', 2); }
    const leave = h.leaving || wanted.level < 4;
    const a = h.t * 0.25;
    const tx = leave ? P.x + 400 : P.x + Math.cos(a) * 28, tz = leave ? P.z + 400 : P.z + Math.sin(a) * 28, ty = leave ? 90 : 32;
    const k = Math.min(1, dt * 0.8);
    h.x = lerp(h.x, tx, k); h.z = lerp(h.z, tz, k); h.y = lerp(h.y, ty, k);
    h.h += angDiff(h.h, Math.atan2(P.x - h.x, P.z - h.z)) * Math.min(1, dt * 2);
    if (leave && dist(h.x, h.z, P.x, P.z) > 300) { scene.remove(h.mesh); heli = null; return; }
    if (!leave) {
      h.cd -= dt;
      const d = Math.hypot(P.x - h.x, P.z - h.z, h.y);
      if (h.cd <= 0 && d < 80) { h.cd = rand(0.5, 1.2); npcShoot({ x: h.x, z: h.z, y: h.y - 2.5, h: h.h, kind: 'cop' }, P, d * 0.8); Audio.shot(h.x, h.z, 'heli'); }
    }
  }
  h.mesh.position.set(h.x, h.y, h.z); h.mesh.rotation.y = h.h; h.mesh.rotation.x = h.falling ? 0.3 : 0.12;
  if (h.beam) h.beam.visible = nightF > 0.3 && !h.falling;
}

// =====================================================================
// DEATH / ARREST
// =====================================================================
let bigT = 0;
function bigText(t, sub = '', color = '#fff', dur = 3.5) {
  $('big').innerHTML = t + (sub ? `<small>${sub}</small>` : ''); $('big').style.color = color; $('big').style.display = 'block'; bigT = dur;
}
function wasted() {
  if (player.dead) return;
  player.dead = true; S.hp = 0;
  if (player.car) { const c = player.car; player.car = null; player.model.g.visible = true; player.x = c.x + 2; player.z = c.z; c.driver = null; }
  player.model.g.rotation.x = -Math.PI / 2; player.model.g.position.y = player.y + 0.15;
  bigText('FLATLINED', 'Hospital bill: $' + Math.min(S.money, 250), '#ff4a4a', 4);
  failMission('You died.');
  setTimeout(() => respawn(LOC.hospital, Math.min(S.money, 250)), 4000);
}
function busted() {
  if (player.dead) return;
  player.dead = true;
  if (player.car) { const c = player.car; player.car = null; player.model.g.visible = true; c.driver = null; }
  bigText('ARRESTED', 'Your weapons were confiscated · Bail: $' + Math.min(S.money, 400), '#6aa8ff', 4);
  failMission('You were arrested.');
  setTimeout(() => { for (const k of ['smg', 'shotgun', 'rifle']) { S.owned[k] = false; S.ammo[k] = 0; S.clip[k] = 0; } S.weapon = 0; respawn(LOC.police, Math.min(S.money, 400)); }, 4000);
}
function respawn(loc, cost) {
  S.money -= cost; S.hp = 100; S.deaths++;
  clearWanted(); wanted.heat = 0;
  for (const p of [...peds]) if (p.kind === 'cop') removePed(p);
  for (const c of [...cars]) if (c.type === 'police' && !c.keep) removeCar(c);
  player.dead = false; player.x = loc.x; player.z = loc.z - 1; player.y = 0.2; player.vy = 0;
  player.model.g.rotation.x = 0; player.model.g.visible = true;
  yaw = loc.face + Math.PI;
}

// =====================================================================
// MISSIONS
// =====================================================================
let mission = null, missionCd = 0;
const contactMarkers = [];
function setupContacts() {
  for (const c of CONTACTS) {
    const m = makeMarker(c.x, c.z, new THREE.Color(c.color).getHex());
    const s = textSprite(c.letter, c.color, 1.6); s.position.set(c.x, 3.2, c.z); scene.add(s);
    contactMarkers.push({ c, m, s });
  }
  makeMarker(LOC.safe.x, LOC.safe.z, 0x55ccff);
  makeMarker(LOC.gunshop.x, LOC.gunshop.z, 0xff9b3d);
  signBoard('SAFEHOUSE', LOC.safe.x, LOC.safe.z, LOC.safe.face + Math.PI, '#1b3b5a', '#7fd6ff');
  signBoard('BULLSEYE ARMS', LOC.gunshop.x, LOC.gunshop.z, LOC.gunshop.face + Math.PI, '#3a1b0a', '#ffb347');
  signBoard('ST. CLARA MED', LOC.hospital.x, LOC.hospital.z, LOC.hospital.face + Math.PI, '#ffffff', '#e23b3b');
  signBoard('SOLANO PD', LOC.police.x, LOC.police.z, LOC.police.face + Math.PI, '#14213d', '#9fc3ff');
  for (const s of STORES) signBoard('24/7', s.x, s.z, s.face + Math.PI, '#0e7a3a', '#fff36b');
}
function objective(html) { $('objective').innerHTML = html || ''; }
function notify(html, t = 4) { $('help').innerHTML = html; $('help').style.display = 'block'; helpT = t; }
let helpT = 0;
const blips = []; // {x,z,color,label,route}
function startMission(contact) {
  if (wanted.level > 0) { notify(`<b>${contact.name}</b>: "You've got heat on you. Lose the cops first."`, 3); missionCd = 4; return; }
  const def = MISSIONS[contact.type];
  mission = { contact, def, stage: 0, t: 0, data: {}, cleanup: [] };
  bigText(def.title(mission), contact.name.toUpperCase(), contact.color, 2.5);
  def.start(mission);
}
function endMission() {
  if (!mission) return;
  for (const f of mission.cleanup) try { f(); } catch (e) { }
  blips.length = 0; objective(''); $('timer').style.display = 'none'; $('hold').style.display = 'none';
  mission = null; missionCd = 6;
}
function passMission(reward) {
  if (!mission) return;
  S.money += reward; S.missionsDone++; save();
  bigText('MISSION PASSED', `+$${reward.toLocaleString()}`, '#ffd23c', 4); Audio.passed();
  endMission();
}
function failMission(why) {
  if (!mission) return;
  bigText('MISSION FAILED', why, '#ff5c5c', 3.5); Audio.failed();
  endMission();
}
function randomFarPoint(minD, maxD, side = 'any') {
  const P = player.car || player;
  for (let t = 0; t < 60; t++) {
    const bi = randi(0, N - 1), bj = randi(0, N - 1); if (district(bi, bj) === 'park' && side !== 'park') continue;
    const p = sidewalkPt(bi, bj, pick(['n', 's', 'e', 'w']), rand(.25, .75));
    const d = dist(p.x, p.z, P.x, P.z); if (d > minD && d < maxD) return Object.assign(p, { bi, bj });
  }
  return sidewalkPt(5, 5, 'n');
}
function curbPoint(p) { // road-side point next to a sidewalk point, with heading along the road
  const bi = Math.floor(p.x / BLOCK), bj = Math.floor(p.z / BLOCK), r = blockRect(bi, bj);
  const ds = [[p.z - r.z0, 0, -1], [r.z1 - p.z, 0, 1], [p.x - r.x0, -1, 0], [r.x1 - p.x, 1, 0]].sort((a, b) => a[0] - b[0])[0];
  const x = p.x + ds[1] * (1.5 + 2.6), z = p.z + ds[2] * (1.5 + 2.6);
  return { x, z, h: ds[1] !== 0 ? 0 : Math.PI / 2 };
}
const MISSIONS = {
  steal: {
    title: () => pick(['Hot Property', 'Five-Finger Discount', 'Repo Job', 'Midnight Pickup']),
    start(m) {
      const sp = randomFarPoint(180, 420), cp = curbPoint(sp);
      const color = pick(CAR_TYPES.sports.colors);
      const car = createCar(Math.random() < .7 ? 'sports' : 'convert', cp.x, cp.z, cp.h, color); car.keep = true; car.mission = true;
      m.data.car = car;
      m.data.garage = randomFarPoint(200, 500);
      m.data.gm = null;
      notify(`<b>Dex</b>: "Collector's been eyeing a ${car.T.name} near <b>${areaName(car.x, car.z)}</b>. Grab it and bring it to my lock-up. Keep it clean — dents come out of your cut."`, 7);
      m.cleanup.push(() => { car.keep = false; car.mission = false; removeMarker(m.data.gm); });
    },
    update(m, dt) {
      const car = m.data.car;
      if (car.dead) { failMission('The car was destroyed.'); return; }
      if (player.car !== car) {
        blips.length = 0; blips.push({ x: car.x, z: car.z, color: '#3cd2ff', route: true });
        objective(m.stage === 0 ? `Steal the <span class="hl">${car.T.name}</span>.` : `Get back in the <span class="hl">${car.T.name}</span>.`);
        removeMarker(m.data.gm); m.data.gm = null;
        return;
      }
      if (m.stage === 0) { m.stage = 1; if (Math.random() < 0.5) { setWanted(1); notify('The car alarm tipped off the cops!', 3); } }
      const g = m.data.garage;
      if (wanted.level > 0) { blips.length = 0; objective('<span class="hl">Lose the cops</span> before going to the lock-up.'); removeMarker(m.data.gm); m.data.gm = null; return; }
      if (!m.data.gm) m.data.gm = makeMarker(curbPoint(g).x, curbPoint(g).z, 0xffd23c, 3, 2);
      blips.length = 0; blips.push({ x: m.data.gm.position.x, z: m.data.gm.position.z, color: '#ffd23c', route: true });
      objective(`Deliver the car to Dex's <span class="hl">lock-up</span> in ${areaName(g.x, g.z)}.`);
      if (dist(car.x, car.z, m.data.gm.position.x, m.data.gm.position.z) < 4 && Math.abs(car.speed) < 3) {
        const cond = clamp(car.hp / car.T.hp, 0, 1);
        exitCar(); removeCar(car);
        passMission(Math.round(800 + 1400 * cond));
      }
    }
  },
  rob: {
    title: () => pick(['Quick Stop', 'Register Run', 'Late Night Special']),
    start(m) {
      const st = pick(STORES);
      m.data.store = st; m.data.sm = makeMarker(st.x, st.z, 0x7cf27c, 1.6, 2); m.data.prog = 0; m.data.bag = 0;
      notify(`<b>Marisol</b>: "The 24/7 in <b>${areaName(st.x, st.z)}</b> keeps its weekend take in the back. Walk in, wave a gun, walk out rich. Then come back to me — clean."`, 7);
      m.cleanup.push(() => removeMarker(m.data.sm));
    },
    update(m, dt) {
      const st = m.data.store;
      if (m.stage === 0) {
        blips.length = 0; blips.push({ x: st.x, z: st.z, color: '#7cf27c', route: true });
        const inside = !player.car && dist(player.x, player.z, st.x, st.z) < 2.2;
        if (WEAPONS[S.weapon].melee) objective('Go to the <span class="hl">24/7 store</span> — and have a gun out (1-5).');
        else objective(inside ? '<span class="hl">Aim (right-click / AIM)</span> at the register to hold up the store.' : 'Go to the <span class="hl">24/7 store</span>.');
        if (inside && aiming && !WEAPONS[S.weapon].melee) m.data.prog += dt / 7;
        $('hold').style.display = inside ? 'block' : 'none'; $('holdbar').style.width = (m.data.prog * 100) + '%';
        if (m.data.prog >= 1) {
          m.stage = 1; $('hold').style.display = 'none'; m.data.bag = randi(1800, 3200);
          removeMarker(m.data.sm); m.data.sm = null; setWanted(3); alarm(st.x, st.z, 40);
          notify(`You grabbed <b>$${m.data.bag.toLocaleString()}</b>. The silent alarm went off!`, 4); Audio.pickup();
        }
      } else {
        if (wanted.level > 0) { blips.length = 0; objective('<span class="hl">Lose the cops.</span>'); return; }
        const c = m.contact;
        blips.length = 0; blips.push({ x: c.x, z: c.z, color: c.color, route: true });
        objective(`Bring the cash to <span class="hl">Marisol</span>.`);
        if (dist(player.x, player.z, c.x, c.z) < 3) passMission(m.data.bag);
      }
    }
  },
  hit: {
    title: () => pick(['Loose Ends', 'Last Call', 'Retirement Party']),
    start(m) {
      const sp = randomFarPoint(200, 450);
      const tgt = createPed('target', sp.x, sp.z); tgt.state = 'idle'; tgt.hp = 120; tgt.mission = true; tgt.h = sp.face + Math.PI;
      m.data.tgt = tgt; m.data.goons = [];
      for (let i = 0; i < 3; i++) { const g = createPed('goon', sp.x + rand(-3, 3), sp.z + rand(-3, 3)); g.state = 'idle'; g.mission = true; m.data.goons.push(g); }
      const cp = curbPoint(sp); const car = createCar('suv', cp.x, cp.z, cp.h, 0x111111); car.keep = true; m.data.car = car;
      tgt.onAlert = (p) => {
        if (p.fled || p.dead) return; p.fled = true;
        for (const g of m.data.goons) if (!g.dead) g.state = 'attack';
        if (!car.dead && !car.driver) { car.driver = 'goon'; car.ai = 'flee'; car.cruise = 30; car.occupant = p; p.car = car; p.m.g.visible = false; car.from = null; notify('The target is getting away in his SUV!', 3); }
        else { p.state = 'flee'; p.fear = { x: player.x, z: player.z }; p.fleeT = 60; }
      };
      notify(`<b>Ortega</b>: "A man in a white suit owes people more than money. He's holding court in <b>${areaName(sp.x, sp.z)}</b> with some muscle. Make sure he doesn't leave."`, 7);
      m.cleanup.push(() => { car.keep = false; for (const p of [tgt, ...m.data.goons]) { p.mission = false; } });
    },
    update(m, dt) {
      const t = m.data.tgt;
      if (t.car && t.car.dead) killPed(t, 0, 0, 0, true);
      if (!t.dead) {
        const tx = t.car ? t.car.x : t.x, tz = t.car ? t.car.z : t.z;
        blips.length = 0; blips.push({ x: tx, z: tz, color: '#ff3b3b', route: true });
        for (const g of m.data.goons) if (!g.dead) blips.push({ x: g.x, z: g.z, color: '#ff8080', small: true });
        objective(t.car ? 'The target is fleeing — <span class="hl">take him out!</span>' : 'Kill the <span class="hl">target</span> in the white suit.');
        if (!t.fled && dist(player.x, player.z, t.x, t.z) < 28) t.onAlert(t);
        if (dist(player.x, player.z, tx, tz) > 600) failMission('The target got away.');
        return;
      }
      if (m.stage === 0) { m.stage = 1; setWanted(2); notify('Target eliminated.', 2); }
      blips.length = 0;
      if (wanted.level > 0) { objective('<span class="hl">Lose the cops.</span>'); return; }
      passMission(2500);
    }
  },
  race: {
    title: () => pick(['Checkpoint Rush', 'Sunset Sprint', 'Coastal Dash']),
    start(m) {
      m.data.cps = []; let node = nearestNode(player.x, player.z), prev = null;
      for (let i = 0; i < 10; i++) {
        let nx = node; for (let s = 0; s < randi(1, 3); s++) { const nn = pickNext(nx, prev); prev = nx; nx = nn; }
        node = nx; const p = nodeXZ(node); m.data.cps.push(p);
      }
      m.data.i = 0; m.data.timeLeft = 0; m.data.cm = null;
      notify(`<b>Kiki</b>: "Think you're fast? Hit every checkpoint before the clock runs out. Grab a car — something quick."`, 6);
      m.cleanup.push(() => removeMarker(m.data.cm));
    },
    update(m, dt) {
      if (!player.car) { objective('Get a <span class="hl">car</span>.'); blips.length = 0; if (m.stage === 1) { m.data.timeLeft -= dt; } if (m.stage === 1 && m.data.timeLeft <= 0) failMission('Out of time.'); return; }
      if (m.stage === 0) { m.stage = 1; m.data.timeLeft = 0; for (let i = 0; i < m.data.cps.length; i++) { const a = i ? m.data.cps[i - 1] : player; m.data.timeLeft += dist(a.x, a.z, m.data.cps[i].x, m.data.cps[i].z) / 17 + 1.5; } bigText('GO!', '', '#9cff5c', 1); Audio.blips([440, 440, 880], 0.2, 0.15); }
      m.data.timeLeft -= dt;
      const cp = m.data.cps[m.data.i];
      if (!m.data.cm) m.data.cm = makeMarker(cp.x, cp.z, 0x9cff5c, 6, 8);
      blips.length = 0; blips.push({ x: cp.x, z: cp.z, color: '#9cff5c', route: true });
      const nxt = m.data.cps[m.data.i + 1]; if (nxt) blips.push({ x: nxt.x, z: nxt.z, color: '#5a9a3a', small: true });
      objective(`Checkpoint <span class="hl">${m.data.i + 1}/${m.data.cps.length}</span>`);
      $('timer').style.display = 'block'; $('timer').textContent = '⏱ ' + Math.max(0, m.data.timeLeft).toFixed(1);
      if (dist(player.x, player.z, cp.x, cp.z) < 7) {
        removeMarker(m.data.cm); m.data.cm = null; m.data.i++; Audio.blips([988, 1319], 0.06, 0.12);
        if (m.data.i >= m.data.cps.length) { passMission(700 + Math.round(m.data.timeLeft * 40)); return; }
      }
      if (m.data.timeLeft <= 0) failMission('Out of time.');
    }
  }
};
function updateMissions(dt) {
  missionCd -= dt;
  if (mission) { mission.t += dt; mission.def.update(mission, dt); return; }
  if (missionCd > 0 || player.car || player.dead) return;
  for (const { c } of contactMarkers) if (dist(player.x, player.z, c.x, c.z) < 1.6) { startMission(c); break; }
}

// =====================================================================
// SHOPS & INTERACT
// =====================================================================
let shopOpen = false;
const SHOP = [
  ['SMG + 90 rounds', 600, () => { S.owned.smg = true; S.ammo.smg += 90; if (!S.clip.smg) S.clip.smg = 30; }],
  ['Shotgun + 24 shells', 800, () => { S.owned.shotgun = true; S.ammo.shotgun += 24; if (!S.clip.shotgun) S.clip.shotgun = 6; }],
  ['Carbine + 90 rounds', 1500, () => { S.owned.rifle = true; S.ammo.rifle += 90; if (!S.clip.rifle) S.clip.rifle = 30; }],
  ['Pistol ammo ×48', 120, () => { S.ammo.pistol += 48; }],
  ['Body armor', 300, () => { S.armor = 100; }],
];
let sprayCd = 0, sprayPt = null;
function updateSpray(dt) {
  sprayCd -= dt; const c = player.car;
  if (!c || sprayCd > 0 || c.dead) return;
  if (dist(c.x, c.z, sprayPt.x, sprayPt.z) > 4 || Math.abs(c.speed) > 2.5) return;
  sprayCd = 8;
  if (S.money < 100) { notify('Spray Shack: "No cash, no paint. $100."', 2.5); return; }
  S.money -= 100;
  const T = c.T, old = lam(c.color), nc = pick(T.colors.length > 1 ? T.colors.filter(x => x !== c.color) : T.colors);
  c.mesh.traverse(o => { if (o.isMesh && o.material === old) o.material = lam(nc); });
  c.color = nc; c.hp = T.hp; c.burn = 0;
  const hadHeat = wanted.level > 0; clearWanted();
  Audio.blips([300, 450, 600, 900], 0.1, 0.1);
  bigText('FRESH PAINT', hadHeat ? 'New look — the cops lost you. −$100' : 'Repaired & resprayed. −$100', '#ff9be0', 2.5);
}
function updateShop() {
  const near = !player.car && dist(player.x, player.z, LOC.gunshop.x, LOC.gunshop.z) < 2;
  if (near !== shopOpen) {
    shopOpen = near;
    $('shop').style.display = near ? 'block' : 'none';
    if (near) $('shop').innerHTML = '<h3>BULLSEYE ARMS</h3>' + SHOP.map((s, i) => `<div data-buy="${i + 1}"><span>${i + 1}. ${s[0]}</span><span>$${s[1]}</span></div>`).join('') + `<div style="color:#aaa;font-size:12px">${IS_TOUCH ? 'Tap an item to buy' : 'Press a number or click to buy'}</div>`;
  }
}
function buy(n) {
  const item = SHOP[n - 1]; if (!item) return;
  if (S.money < item[1]) { notify('Not enough cash.', 1.5); Audio.blips([200], 0.1, 0.1); return; }
  S.money -= item[1]; item[2](); Audio.pickup(); notify(`Bought ${item[0]}.`, 1.5); save();
}
function interact() {
  if (!player.car && dist(player.x, player.z, LOC.safe.x, LOC.safe.z) < 2.5) {
    if (wanted.level > 0) { notify("You can't rest with the cops on your tail.", 2); return; }
    S.hp = 100; S.time = (S.time + 6) % 24; save(); notify('Game saved. You slept for 6 hours.', 2.5); Audio.pickup();
  }
}

// =====================================================================
// POPULATION MANAGEMENT
// =====================================================================
let popT = 0;
function managePopulation(dt) {
  popT -= dt; if (popT > 0) return; popT = 0.4;
  const P = player.car || player;
  // despawn far
  for (const c of [...cars]) {
    if (c === player.car || c.keep || c.mission) continue;
    const d = dist(c.x, c.z, P.x, P.z);
    if (d > 220 || (c.dead && d > 120)) { if (c.occupant) removePed(c.occupant); removeCar(c); }
  }
  for (const p of [...peds]) {
    if (p.mission || p.car) continue;
    const d = dist(p.x, p.z, P.x, P.z);
    if (d > 170 || (p.dead && (d > 110 || p.deadT > 60)) || (p.state === 'leave' && d > 60)) removePed(p);
  }
  let traffic = 0, parked = 0, civs = 0;
  for (const c of cars) { if (c.driver === 'civ') traffic++; else if (!c.driver && !c.dead) parked++; }
  for (const p of peds) if (!p.dead && (p.kind === 'civ' || p.kind === 'beach')) civs++;
  const inCity = P.x < CITY + 40;
  if (inCity && traffic < (IS_TOUCH ? 18 : 26)) { const c = spawnCarNear(false); }
  if (inCity && parked < 10) spawnCarNear(false, true);
  if (civs < (IS_TOUCH ? 30 : 45)) spawnCivilian();
  // ambient patrol
  if (wanted.level === 0 && inCity) { let pol = 0; for (const c of cars) if (c.driver === 'cop') pol++; if (pol < 2 && Math.random() < 0.1) spawnCarNear(true); }
}

// =====================================================================
// MINIMAP
// =====================================================================
let mapImg;
function buildMapImage() {
  const W = MAP_X1 - MAP_X0, H = MAP_Z1 - MAP_Z0;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const px = x => x - MAP_X0, py = z => z - MAP_Z0;
  g.fillStyle = '#4c7a3a'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e9d6a0'; g.fillRect(px(BEACH_X0), 0, W, H);
  g.fillStyle = '#2b7fb0'; g.fillRect(px(SHORE), 0, W, H);
  g.fillStyle = '#5b5e66'; g.fillRect(px(-HR), py(-HR), CITY + 2 * HR, CITY + 2 * HR);
  for (let bi = 0; bi < N; bi++) for (let bj = 0; bj < N; bj++) {
    const r = blockRect(bi, bj), d = district(bi, bj);
    g.fillStyle = d === 'park' || d === 'residential' ? '#5c9a48' : '#9a958c';
    g.fillRect(px(r.x0), py(r.z0), r.x1 - r.x0, r.z1 - r.z0);
  }
  g.fillStyle = '#6e6a62';
  for (const b of buildings) if (b.h > 3) g.fillRect(px(b.x0), py(b.z0), b.x1 - b.x0, b.z1 - b.z0);
  g.fillStyle = '#9c7a55'; g.fillRect(px(PIER.x0), py(PIER.z0), PIER.x1 - PIER.x0, PIER.z1 - PIER.z0);
  mapImg = c;
}
const mm = $('minimap'), mmc = mm.getContext('2d');
function blipList() {
  const l = [];
  if (!mission) {
    for (const { c } of contactMarkers) l.push({ x: c.x, z: c.z, color: c.color, letter: c.letter });
  }
  l.push({ x: LOC.safe.x, z: LOC.safe.z, color: '#5cf', icon: 'square' });
  l.push({ x: LOC.hospital.x, z: LOC.hospital.z, color: '#ff5c5c', icon: 'plus' });
  l.push({ x: LOC.police.x, z: LOC.police.z, color: '#6a8cff', icon: 'star' });
  l.push({ x: LOC.gunshop.x, z: LOC.gunshop.z, color: '#ff9b3d', icon: 'tri' });
  l.push({ x: LOC.spray.x, z: LOC.spray.z, color: '#ff6fd8', icon: 'square' });
  for (const s of STORES) l.push({ x: s.x, z: s.z, color: '#7cf27c', icon: 'dollar', minor: true });
  for (const b of blips) l.push(Object.assign({ important: true }, b));
  for (const c of cars) if (c.driver === 'cop' && !c.dead) l.push({ x: c.x, z: c.z, color: Math.floor(now * 4) % 2 ? '#ff3030' : '#3060ff', small: true });
  for (const p of peds) if (p.kind === 'cop' && !p.dead && p.state === 'attack') l.push({ x: p.x, z: p.z, color: '#5080ff', small: true });
  if (heli) l.push({ x: heli.x, z: heli.z, color: '#5080ff', icon: 'heli' });
  return l;
}
function drawIcon(g, b, x, y, s) {
  g.fillStyle = b.color; g.strokeStyle = '#000'; g.lineWidth = 2;
  if (b.letter) { g.beginPath(); g.arc(x, y, s + 2, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#000'; g.font = `bold ${s * 1.4}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.letter, x, y + 1); return; }
  if (b.icon === 'square') { g.fillRect(x - s, y - s, s * 2, s * 2); g.strokeRect(x - s, y - s, s * 2, s * 2); return; }
  if (b.icon === 'plus') { g.fillRect(x - s, y - s / 3, s * 2, s / 1.5); g.fillRect(x - s / 3, y - s, s / 1.5, s * 2); return; }
  if (b.icon === 'tri') { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y + s); g.lineTo(x - s, y + s); g.closePath(); g.fill(); g.stroke(); return; }
  if (b.icon === 'dollar') { g.font = `bold ${s * 1.8}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText('$', x, y); g.fillText('$', x, y); return; }
  if (b.icon === 'star') { g.font = `bold ${s * 2}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText('★', x, y); g.fillText('★', x, y); return; }
  if (b.icon === 'heli') { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); g.stroke(); g.strokeStyle = b.color; g.beginPath(); g.moveTo(x - s * 2, y - s * 1.3); g.lineTo(x + s * 2, y - s * 1.3); g.stroke(); return; }
  const r = b.small ? s * 0.6 : s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
}
function drawMinimap() {
  const W = mm.width, H = mm.height, g = mmc, P = player.car || player;
  const scale = player.car ? 0.55 + 0.45 * clamp(1 - Math.abs(player.car.speed) / 50, 0, 1) : 1.0;
  const theta = -Math.PI / 2 - Math.atan2(Math.cos(yaw), Math.sin(yaw));
  g.save(); g.fillStyle = '#2b7fb0'; g.fillRect(0, 0, W, H);
  g.translate(W / 2, H * 0.6); g.rotate(theta); g.scale(scale, scale);
  g.drawImage(mapImg, -(P.x - MAP_X0), -(P.z - MAP_Z0));
  // route line to important blip
  const route = blips.find(b => b.route);
  if (route) { g.strokeStyle = route.color; g.lineWidth = 3 / scale; g.setLineDash([6 / scale, 5 / scale]); g.beginPath(); g.moveTo(0, 0); g.lineTo(route.x - P.x, route.z - P.z); g.stroke(); g.setLineDash([]); }
  g.restore();
  // blips
  const cs = Math.cos(theta), sn = Math.sin(theta);
  for (const b of blipList()) {
    let dx = (b.x - P.x) * scale, dy = (b.z - P.z) * scale;
    let x = dx * cs - dy * sn, y = dx * sn + dy * cs;
    const cx = W / 2, cy = H * 0.6;
    const inside = Math.abs(x) < W / 2 - 8 && y > -cy + 8 && y < H - cy - 8;
    if (!inside) { if (!b.important && !b.letter) continue; const k = Math.min((W / 2 - 9) / Math.abs(x || 1e-3), (y < 0 ? (cy - 9) / -y : (H - cy - 9) / (y || 1e-3))); x *= k; y *= k; }
    if (b.minor && !inside) continue;
    drawIcon(g, b, cx + x, cy + y, b.small ? 4 : 6);
  }
  // player arrow
  const ph = player.car ? player.car.h : player.h;
  const ang = Math.atan2(Math.cos(ph), Math.sin(ph)) + theta;
  g.save(); g.translate(W / 2, H * 0.6); g.rotate(ang + Math.PI / 2);
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
  g.restore();
  // north marker
  const nx = -sn * 0, nAng = theta; // north = +z => pixel (0,-1)
  const ndx = 0 * Math.cos(nAng) - (-1) * Math.sin(nAng), ndy = 0 * Math.sin(nAng) + (-1) * Math.cos(nAng);
  const k = Math.min((W / 2 - 10) / Math.abs(ndx || 1e-3), ndy < 0 ? (H * 0.6 - 10) / -ndy : (H * 0.4 - 10) / ndy);
  g.fillStyle = '#fff'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#000'; g.lineWidth = 3;
  g.strokeText('N', W / 2 + ndx * k, H * 0.6 + ndy * k); g.fillText('N', W / 2 + ndx * k, H * 0.6 + ndy * k);
}
function drawBigMap() {
  const c = $('bigmap'), W = mapImg.width, H = mapImg.height; c.width = W; c.height = H; const g = c.getContext('2d');
  g.drawImage(mapImg, 0, 0);
  const px = x => x - MAP_X0, py = z => z - MAP_Z0;
  g.font = 'bold 20px Arial Black, Arial'; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.85)'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4;
  for (const [n, x, z] of [['DOWNTOWN SOLANO', 350, 350], ['CORAL STRIP', 630, 520], ['PALMETTO BEACH', 760, 120], ['CYPRESS GROVE', 110, 150], ['MANGROVE HEIGHTS', 110, 560], ['OLD PORT', 400, 80], ['LITTLE CARIBE', 380, 640], ['SOLANO PIER', 860, 375]]) { g.strokeText(n, px(x), py(z)); g.fillText(n, px(x), py(z)); }
  for (const b of blipList()) if (!b.small || b.important) drawIcon(g, b, px(b.x), py(b.z), 9);
  const P = player.car || player, ph = player.car ? player.car.h : player.h;
  g.save(); g.translate(px(P.x), py(P.z)); g.rotate(Math.atan2(Math.cos(ph), Math.sin(ph)) + Math.PI / 2);
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 10); g.lineTo(0, 5); g.lineTo(-10, 10); g.closePath(); g.fill(); g.stroke(); g.restore();
}

// =====================================================================
// DAY / NIGHT
// =====================================================================
let nightF = 0;
const cDay = new THREE.Color(0x8ecbff), cNight = new THREE.Color(0x0a1030), cSet = new THREE.Color(0xff8a5c), cTmp = new THREE.Color();
function updateSky(dt) {
  S.time = (S.time + dt / 30) % 24; // 1 game hour = 30s
  const ang = (S.time - 6) / 12 * Math.PI, elev = Math.sin(ang);
  const day = smooth(-0.12, 0.25, elev), sunset = clamp(1 - Math.abs(elev - 0.05) / 0.28, 0, 1);
  nightF = 1 - day;
  cTmp.copy(cNight).lerp(cDay, day).lerp(cSet, sunset * 0.65);
  scene.background.copy(cTmp); scene.fog.color.copy(cTmp);
  const P = player.car || player;
  const dir = new THREE.Vector3(Math.cos(ang), Math.max(0.15, Math.abs(elev)), 0.35).normalize();
  if (elev < -0.05) dir.set(-Math.cos(ang), Math.max(0.3, -elev), -0.3).normalize();
  sun.position.set(P.x + dir.x * 200, dir.y * 200, P.z + dir.z * 200); sun.target.position.set(P.x, 0, P.z);
  sun.intensity = elev > -0.05 ? 2.4 * smooth(-0.05, 0.2, elev) + 0.1 : 0.35;
  sun.color.setHex(0xfff1d0).lerp(cSet, sunset * 0.7); if (elev < -0.05) sun.color.setHex(0x8aa0ff);
  hemi.intensity = 0.35 + 0.75 * day;
  hemi.color.setHex(0xcfe8ff).lerp(cSet, sunset * 0.3);
  matWall.emissiveIntensity = matGlass.emissiveIntensity = nightF * 1.1;
  lampHeadMat.color.setRGB(0.4 + nightF * 0.6, 0.4 + nightF * 0.5, 0.35 + nightF * 0.2);
  sunSprite.position.set(camera.position.x + Math.cos(ang) * 900, Math.sin(ang) * 900, camera.position.z + 0.35 * 900);
  sunSprite.material.color.setHex(0xfff0c0).lerp(cSet, sunset);
  sunSprite.visible = elev > -0.1;
  const hh = Math.floor(S.time), mmn = Math.floor((S.time % 1) * 60);
  $('clock').textContent = String(hh).padStart(2, '0') + ':' + String(mmn).padStart(2, '0');
}

// =====================================================================
// CAMERA
// =====================================================================
let camYawCar = 0, camPos = new THREE.Vector3();
function updateCamera(dt) {
  const P = player.car || player;
  let tx = P.x, ty, tz = P.z, distC, h;
  if (player.car) {
    const c = player.car;
    if (now - lastMouseMove > 1.4 && !keys.ArrowLeft && !keys.ArrowRight) { yaw += angDiff(yaw, c.speed < -2 ? c.h + Math.PI : c.h) * Math.min(1, dt * 3); pitch = lerp(pitch, -0.18, dt * 2); }
    distC = [8.5, 11, 5.5][S.camDist] + Math.abs(c.speed) * 0.04 + (c.type === 'van' ? 1.5 : 0);
    ty = c.y + 2.0; h = 0;
  } else {
    distC = aiming ? 2.6 : [4.6, 6.5, 3.2][S.camDist];
    ty = player.y + 1.6; h = aiming ? 0.75 : 0.35;
    if (player.dead) { distC = 7; yaw += dt * 0.3; pitch = lerp(pitch, -0.5, dt); }
  }
  const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
  const rx = -Math.cos(yaw), rz = Math.sin(yaw);
  const ox = tx + rx * h, oz = tz + rz * h;
  // camera collision
  const back = rayBuildings(ox, ty, oz, -dx, -dy, -dz, distC + 0.3);
  const dd = Math.max(0.8, Math.min(distC, back - 0.3));
  let cx = ox - dx * dd, cy = ty - dy * dd + 0.3, cz = oz - dz * dd;
  if (cy < groundHeight(cx, cz) + 0.3) cy = groundHeight(cx, cz) + 0.3;
  if (inWater(cx, cz) && cy < 0.5) cy = 0.5;
  camPos.set(cx, cy, cz);
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.4; camera.position.y += rand(-1, 1) * shake * 0.4; shake = Math.max(0, shake - dt * 2.5); }
  camera.lookAt(ox + dx * 10, ty + dy * 10 + 0.3, oz + dz * 10);
  const fovT = aiming && !player.car ? 50 : player.car ? 65 + Math.min(15, Math.abs(player.car.speed) * 0.3) : 65;
  camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * 8)); camera.updateProjectionMatrix();
}

// =====================================================================
// HUD
// =====================================================================
let areaShown = '', areaT = 0, lastCarName = '';
let lastLabels = '';
function updateTouchLabels() {
  if (!IS_TOUCH) return;
  const inCar = !!player.car, w = WEAPONS[S.weapon];
  const k = inCar + '|' + w.id + '|' + aiming;
  if (k === lastLabels) return; lastLabels = k;
  $('bJump').textContent = inCar ? 'BRAKE' : 'JUMP';
  $('bCar').textContent = inCar ? 'EXIT' : 'CAR';
  $('bR').textContent = inCar ? 'RADIO' : 'RELOAD';
  $('bFire').textContent = w.melee && !inCar ? 'PUNCH' : 'FIRE';
  $('bHorn').style.display = inCar ? 'flex' : 'none';
  $('bE').style.display = inCar ? 'none' : 'flex';
  $('bAim').classList.toggle('on', aiming);
}
function updateHUD(dt) {
  updateTouchLabels();
  const w = WEAPONS[S.weapon];
  $('wname').textContent = w.name;
  $('wammo').textContent = w.melee ? '' : reloading > 0 ? 'reloading…' : `${S.clip[w.id]} / ${S.ammo[w.id]}`;
  $('money').textContent = '$' + Math.max(0, Math.floor(S.money)).toLocaleString();
  const st = $('stars').children;
  for (let i = 0; i < 5; i++) st[i].className = i < wanted.level ? 'on' : '';
  $('stars').className = wanted.level > 0 && !wanted.seen ? 'flash' : '';
  $('hpbar').firstChild.style.width = clamp(S.hp, 0, 100) + '%'; $('hpbar').className = 'bar' + (S.hp < 30 ? ' low' : '');
  $('arbar').firstChild.style.width = clamp(S.armor, 0, 100) + '%';
  $('cross').style.display = (aiming || (mouseDown && !w.melee)) && !player.car && !w.melee || (player.car && !w.melee && mouseDown) ? 'block' : 'none';
  hitMarker -= dt; $('cross').className = hitMarker > 0 ? 'hit' : '';
  if (player.car) { $('speedo').style.display = 'block'; $('spd').textContent = Math.round(Math.abs(player.car.speed) * 2.237); } else $('speedo').style.display = 'none';
  const P = player.car || player, an = areaName(P.x, P.z);
  const cn = player.car ? player.car.T.name : '';
  if (an !== areaShown || cn !== lastCarName) { areaShown = an; lastCarName = cn; areaT = 5; $('area').innerHTML = an + (cn ? `<small>${cn}</small>` : ''); }
  areaT -= dt; $('area').style.opacity = areaT > 0 ? 1 : 0;
  helpT -= dt; if (helpT <= 0) $('help').style.display = shopOpen ? 'none' : 'none';
  bigT -= dt; if (bigT <= 0) $('big').style.display = 'none';
  radioT -= dt; if (radioT <= 0) $('radio').style.display = 'none';
  // context hints
  if (helpT <= 0 && !player.car && !player.dead) {
    let hint = '';
    if (dist(player.x, player.z, LOC.safe.x, LOC.safe.z) < 2.5) hint = IS_TOUCH ? 'Tap <b>USE</b> to sleep & save.' : 'Press <b>E</b> to sleep & save.';
    else for (const c of cars) if (!c.dead && dist(c.x, c.z, player.x, player.z) < 4) { hint = IS_TOUCH ? (c.driver ? 'Tap <b>CAR</b> to steal this car.' : 'Tap <b>CAR</b> to get in.') : (c.driver ? 'Press <b>F</b> to steal this car.' : 'Press <b>F</b> to get in.'); break; }
    if (hint) { $('help').innerHTML = hint; $('help').style.display = 'block'; }
  }
  drawMinimap();
}

// =====================================================================
// CONTACT MARKERS / MISC ANIMATION
// =====================================================================
function animateWorld(dt) {
  for (const c of clouds) { c.position.x += dt * 4; if (c.position.x > 1700) c.position.x = -700; c.material.color.setScalar(0.25 + 0.75 * (1 - nightF)).lerp(cSet, 0.15); }
  for (const m of markers) { m.rotation.y += dt; m.material.opacity = 0.35 + Math.sin(now * 3) * 0.12; }
  for (const { s, m } of contactMarkers) { const v = !mission; s.visible = m.visible = v; s.position.y = 3.2 + Math.sin(now * 2) * 0.2; }
  // ocean waves
  const pa = ocean.geometry.attributes.position.array;
  for (let i = 0; i < pa.length; i += 3) { const x = oceanBase[i], z = oceanBase[i + 2]; pa[i + 1] = Math.sin(x * 0.05 + now * 1.2) * 0.25 + Math.cos(z * 0.07 + now * 0.9) * 0.2; }
  ocean.geometry.attributes.position.needsUpdate = true;
  foamMesh.material.opacity = 0.35 + Math.sin(now * 1.3) * 0.2; foamMesh.position.x = SHORE + 1 + Math.sin(now * 1.3) * 1.5;
  if (wheelObj) { wheelObj.rotation.z += dt * 0.15; wheelSpokes.forEach((s, i) => s.rotation.z = wheelObj.rotation.z + i * Math.PI / 12); }
}

// =====================================================================
// MAIN LOOP
// =====================================================================
let now = 0, last = performance.now();
function frame() {
  requestAnimationFrame(frame);
  const t = performance.now(); let dt = (t - last) / 1000; last = t;
  dt = Math.min(dt, 0.05);
  if (!started || paused) { if (!started) { now += dt; titleCam(dt); renderer.render(scene, camera); } return; }
  now += dt;
  if (TC.fire) mouseDown = true;
  updatePlayer(dt);
  for (const c of cars) if (c !== player.car) aiDrive(c, dt);
  carCollisions(dt);
  for (const c of cars) updateCarVisual(c, dt);
  // AI cars hitting peds
  for (const c of cars) {
    if (c === player.car || Math.abs(c.speed) < 6) continue;
    for (const p of peds) if (!p.dead && !p.car && pointInCar(c, p.x, p.z, 0.3)) killPed(p, c.vx * 0.7, Math.abs(c.speed) * 0.3, c.vz * 0.7, false);
  }
  for (const p of [...peds]) updatePed(p, dt);
  updateWanted(dt); updateHeli(dt);
  updateMissions(dt); updateShop(); updateSpray(dt); updatePickups(dt);
  managePopulation(dt);
  updateFX(dt);
  updateSky(dt);
  animateWorld(dt);
  updateCamera(dt);
  updateHUD(dt);
  Audio.update(dt);
  renderer.render(scene, camera);
}
function titleCam(dt) {
  const a = now * 0.05;
  camera.position.set(560 + Math.cos(a) * 260, 90, 350 + Math.sin(a) * 260);
  camera.lookAt(450, 20, 350);
  updateSky(0);
  animateWorld(dt);
}

// =====================================================================
// BOOT
// =====================================================================
buildWorld();
initFX();
setupContacts();
(function extras() {
  for (const r of RAMPS) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(r.L, 0); sh.lineTo(r.L, r.H); sh.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: r.W, bevelEnabled: false }); g.translate(0, 0, -r.W / 2);
    const m = new THREE.Mesh(g, lam(0xd9772b)); m.position.set(r.x, groundHeight(r.x - Math.sin(r.a) * 2, r.z - Math.cos(r.a) * 2), r.z); m.rotation.y = r.a - Math.PI / 2;
    m.castShadow = m.receiveShadow = true; scene.add(m);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(r.W, 0.05, 0.6), lam(0xffffff));
    stripe.position.set(r.x + Math.sin(r.a) * (r.L - 0.4), r.H + 0.02, r.z + Math.cos(r.a) * (r.L - 0.4)); stripe.rotation.y = r.a; scene.add(stripe);
  }
  sprayPt = curbPoint(LOC.spray);
  makeMarker(sprayPt.x, sprayPt.z, 0xff6fd8, 3, 2.5);
  signBoard('SPRAY SHACK', LOC.spray.x, LOC.spray.z, LOC.spray.face + Math.PI, '#2a0b2a', '#ff9be0');
  const cloudTex = canvasTex(128, (g) => { for (let i = 0; i < 7; i++) { const x = 20 + Math.random() * 88, y = 50 + Math.random() * 30, r = 18 + Math.random() * 22; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); } }, false);
  for (let i = 0; i < 45; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
    s.position.set(rand(-600, 1600), rand(160, 260), rand(-600, CITY + 600)); const k = rand(140, 280); s.scale.set(k, k * 0.55, 1); scene.add(s); clouds.push(s);
  }
})();
placeWorldPickups();
buildMapImage();
// starter car outside the safehouse
const starter = createCar('convert', curbPoint(LOC.safe).x, curbPoint(LOC.safe).z, curbPoint(LOC.safe).h, 0xff6fb5); starter.keep = true;
for (let i = 0; i < 18; i++) spawnCarNear(false);
for (let i = 0; i < 25; i++) spawnCivilian();
requestAnimationFrame(frame);

$('title').addEventListener('click', () => {
  $('title').style.display = 'none'; $('hud').style.display = 'block';
  started = true; Audio.init();
  if (IS_TOUCH) {
    try { const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { const r = f.call(el); if (r && r.then) r.then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { }); } } catch (e) { }
  }
  try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
  notify((IS_TOUCH ? 'Welcome to <b>Port Solano</b>.<br>Left thumb moves, right thumb looks. ' : 'Welcome to <b>Port Solano</b>.<br>') + 'Walk into a lettered marker (<b>D</b>, <b>M</b>, <b>O</b>, <b>K</b>) on the map to take a job. Your ride is parked out front — ' + (IS_TOUCH ? 'tap <b>CAR</b> near it. <b>MAP</b> opens the map.' : 'press <b>F</b> near a car. <b>M</b> opens the map.'), 9);
  yaw = player.h; pitch = -0.12;
  // spawn ambient around player now that we know where they are
  for (let i = 0; i < 8; i++) spawnCarNear(false);
});
window.__game = { spray: () => sprayPt, mission: () => mission, exitCar, killTarget: (p) => killPed(p, 0, 0, 0, true), cam: () => ({ yaw, pitch, cx: camera.position.x, cy: camera.position.y, cz: camera.position.z }), S, player, cars, peds, wanted, setWanted, startMission: (i) => startMission(CONTACTS[i]) };
})();
