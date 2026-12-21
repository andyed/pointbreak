// Pleasure Point cliffside Monterey cypress & coastal trees from NAIP NIR crowns.
//
// Positions and crown diameters come from USGS NAIPPlus near-infrared canopy
// detection (data/osm/pp_trees.json), projected into each spot's stage frame
// and seated on the measured NCEI DEM (bedElevAt). Procedural wind-flagged
// cypress geometry ported from mavericks/src/sets/steamer-lane-cypress.js,
// rendered in one merged BufferGeometry per spot (one draw call) with
// pointbreak's sun direction and marine-layer fog (SKY_GLSL + FOG_GLSL).
//
// Pure geometry helpers are exported without a Three.js dependency so Node
// unit tests can verify projection, elevation gating, wind flagging and counts.

import { SKY_GLSL, FOG_GLSL } from './shaders.js';

// Prevailing Santa Cruz NW wind flags crowns toward SE (bearing 125 deg true).
const WIND_BEARING_RAD = (125 * Math.PI) / 180;
const WIND_ENU = [Math.sin(WIND_BEARING_RAD), Math.cos(WIND_BEARING_RAD)];

const BARK_RIDGES = [
  [0.443, 0.412, 0.369], // 0x71695e
  [0.533, 0.498, 0.451], // 0x887f73
  [0.365, 0.333, 0.290], // 0x5d554a
  [0.482, 0.451, 0.404], // 0x7b7367
];
const BARK = [0.424, 0.392, 0.353];      // 0x6c645a
const LIMB = [0.361, 0.329, 0.286];      // 0x5c5449
const WEATHERED = [0.561, 0.533, 0.486]; // 0x8f887c
const SILVER = [0.741, 0.722, 0.675];    // 0xbdb8ac
const TOP = [
  [0.208, 0.278, 0.165], // 0x35472a
  [0.176, 0.247, 0.141], // 0x2d3f24
  [0.231, 0.306, 0.184], // 0x3b4e2f
];
const FRINGE = [
  [0.161, 0.227, 0.125], // 0x293a20
  [0.125, 0.184, 0.098], // 0x202f19
  [0.192, 0.267, 0.153], // 0x314427
];
const SIDE = [0.110, 0.165, 0.090];  // 0x1c2a17
const UNDER = [0.063, 0.094, 0.051]; // 0x10180d

function hash01(n) {
  let x = (Math.floor(n * 131071) | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

export function projectPointToStage(e, n, profile) {
  const [ox, oy] = profile.stageOriginENU;
  const [ax, ay] = profile.stageAlongENU;
  const [sx, sy] = profile.stageShoreENU;
  const dE = e - ox;
  const dN = n - oy;
  return [dE * ax + dN * ay, dE * sx + dN * sy];
}

export function windInStage(profile) {
  const [ax, ay] = profile.stageAlongENU;
  const [sx, sy] = profile.stageShoreENU;
  const wx = WIND_ENU[0] * ax + WIND_ENU[1] * ay;
  const wz = WIND_ENU[0] * sx + WIND_ENU[1] * sy;
  const len = Math.hypot(wx, wz) || 1;
  return { x: wx / len, z: wz / len };
}

function makeSink() {
  const pos = [], norm = [], col = [];
  const tri = (a, b, c, inside, rgb) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const out = nx * ((a[0] + b[0] + c[0]) / 3 - inside[0])
              + ny * ((a[1] + b[1] + c[1]) / 3 - inside[1])
              + nz * ((a[2] + b[2] + c[2]) / 3 - inside[2]);
    let q = b, r = c;
    if (out < 0) { q = c; r = b; nx = -nx; ny = -ny; nz = -nz; }
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    pos.push(a[0], a[1], a[2], q[0], q[1], q[2], r[0], r[1], r[2]);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  };
  return { pos, norm, col, tri };
}

function tube(S, a, b, ra, rb, n, rgb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const tx = dx / len, ty = dy / len, tz = dz / len;
  const ref = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ux = ty * ref[2] - tz * ref[1];
  let uy = tz * ref[0] - tx * ref[2];
  let uz = tx * ref[1] - ty * ref[0];
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
  const ring = (p, r, i) => {
    const ang = (i / n) * Math.PI * 2;
    const c = Math.cos(ang) * r, s = Math.sin(ang) * r;
    return [p[0] + ux * c + vx * s, p[1] + uy * c + vy * s, p[2] + uz * c + vz * s];
  };
  const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
  for (let i = 0; i < n; i++) {
    const a0 = ring(a, ra, i), a1 = ring(a, ra, i + 1);
    if (rb <= 0) { S.tri(a0, a1, b, mid, rgb); continue; }
    const b0 = ring(b, rb, i), b1 = ring(b, rb, i + 1);
    S.tri(a0, a1, b1, mid, rgb);
    S.tri(a0, b1, b0, mid, rgb);
  }
}

function bole(S, joints, sides, seed) {
  const spin = hash01(seed * 2.7) * Math.PI * 2;
  const ridges = Array.from({ length: sides }, (_, i) => 0.83 + 0.35 * hash01(seed * 11.2 + i));
  const rings = joints.map(([pt, radius]) => ridges.map((ridge, i) => {
    const angle = spin + (i / sides) * Math.PI * 2;
    return [pt[0] + Math.cos(angle) * radius * ridge, pt[1], pt[2] + Math.sin(angle) * radius * ridge];
  }));
  for (let level = 1; level < rings.length; level++) {
    const a = rings[level - 1], b = rings[level], inside = joints[level][0];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const rgb = BARK_RIDGES[(i + seed) % BARK_RIDGES.length];
      S.tri(a[i], a[j], b[j], inside, rgb);
      S.tri(a[i], b[j], b[i], inside, rgb);
    }
  }
}

// One wind-torn foliage plate: a thin, flat-bottomed horizontal shelf with deep
// notches alternating with jagged downwind plumes. The windward rim is sheared
// back and low; the leeward rim streams out and combs upward into ragged sprays.
function plate(S, c, r, t, rnd, topRgb, W, spokes = 8) {
  const spin = rnd() * Math.PI * 2;
  const rim = [], cap = [];
  for (let i = 0; i < spokes; i++) {
    const a = spin + (i / spokes) * Math.PI * 2;
    const spike = i % 2 === 0;
    const rr = r * (spike ? 1.05 + rnd() * 0.45 : 0.42 + rnd() * 0.24);
    const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
    const along = lx * W.x + lz * W.z;
    const s = along > 0 ? 0.62 : -0.14;
    const rise = along * 0.16;
    const px = c[0] + lx + W.x * along * s;
    const pz = c[2] + lz + W.z * along * s;
    const jag = spike ? t * (0.05 + rnd() * 0.28) : -t * (0.14 + rnd() * 0.24);
    rim.push([px, c[1] + rise + jag, pz]);
    const inset = spike ? 0.54 : 0.68;
    cap.push([
      c[0] + (px - c[0]) * inset,
      c[1] + rise * 0.58 + t * (spike ? 0.42 + rnd() * 0.22 : 0.28 + rnd() * 0.12),
      c[2] + (pz - c[2]) * inset,
    ]);
  }
  const up = [c[0] + W.x * r * 0.12, c[1] + t * 0.48, c[2] + W.z * r * 0.12];
  const down = [c[0], c[1] - t * 0.26, c[2]];
  for (let i = 0; i < spokes; i++) {
    const j = (i + 1) % spokes;
    S.tri(up, cap[i], cap[j], c, topRgb);
    S.tri(cap[i], rim[i], rim[j], c, FRINGE[i % FRINGE.length]);
    S.tri(cap[i], rim[j], cap[j], c, SIDE);
    S.tri(down, rim[i], rim[j], c, UNDER);
  }
}

function limb(S, from, to, ra, rb, bendY, bendLat, W, sides, rgb) {
  const mid = [
    (from[0] + to[0]) * 0.5 - W.z * bendLat,
    (from[1] + to[1]) * 0.5 + bendY,
    (from[2] + to[2]) * 0.5 + W.x * bendLat,
  ];
  const rm = (ra + rb) * 0.52;
  tube(S, from, mid, ra, rm, sides, rgb);
  tube(S, mid, to, rm, rb, sides, rgb);
  return mid;
}

function addCypress(S, x, y, z, d, seed, W) {
  let k = 0;
  const rnd = () => hash01(seed * 37.7 + (k++) * 1.37 + 3.1);
  const R = d * 0.5;
  const landmark = d >= 12.5 && seed % 5 === 0;
  const h = landmark
    ? Math.min(19.5, 14.5 + d * 0.22 + rnd() * 1.8)
    : Math.min(16.5, Math.max(6.5, 5.2 + d * 0.46 + rnd() * 2.5));
  const at = (lat, ly, along) => [x + W.x * along - W.z * lat, y + ly, z + W.z * along + W.x * lat];
  const side = seed % 2 ? 1 : -1;

  // Leaning, sinuous bole with flared root foot, bare for the lower 45-60%.
  const rb = (landmark ? 0.42 : 0.34) + d * 0.032;
  const lean = h * (landmark ? 0.2 + rnd() * 0.14 : 0.15 + rnd() * 0.13);
  const forkY = h * (0.28 + rnd() * 0.14);
  const knee = at(-side * R * 0.08, forkY * 0.55, lean * 0.22);
  const fork = at(side * R * 0.06, forkY, lean * 0.52);
  const crownStem = at(-side * R * 0.05, h * (0.76 + rnd() * 0.1), lean * 0.94);
  bole(S, [
    [at(0, -0.6, 0), rb * 1.35],
    [at(0, 0.85, 0), rb],
    [knee, rb * 0.82],
    [fork, rb * 0.66],
  ], 5, seed);
  limb(S, fork, crownStem, rb * 0.56, rb * 0.18, h * 0.03, side * R * 0.08, W, 4, WEATHERED);

  // Thin, flat-bottomed horizontal plates separated by sky gaps rather than
  // a single closed dome.
  const thin = Math.min(2.2, Math.max(1.0, d * 0.11 + rnd() * 0.32));

  // Upper wind-combed crown plate carried downwind of the upper stem.
  const topCenter = at(side * R * (0.04 + rnd() * 0.16), h - thin * 0.55, lean + R * (0.28 + rnd() * 0.18));
  tube(S, crownStem, [topCenter[0], topCenter[1] - thin * 0.25, topCenter[2]], rb * 0.24, rb * 0.09, 3, WEATHERED);
  plate(S, topCenter, R * (0.56 + rnd() * 0.14), thin * 1.05, rnd, TOP[(seed + 1) % TOP.length], W, 8);

  // Two or three diverging bare scaffold limbs carrying staggered horizontal shelves.
  const limbs = 2 + (rnd() > 0.48 ? 1 : 0);
  for (let i = 0; i < limbs; i++) {
    const sgn = i === 0 ? side : (i === 1 ? -side : side * (rnd() > 0.5 ? 1 : -1));
    const spread = R * (0.48 + rnd() * 0.28);
    const along = lean + R * (0.18 + i * 0.22 + rnd() * 0.34);
    const shelfY = h * (0.5 + i * 0.13 + rnd() * 0.09);
    const c = at(sgn * spread, shelfY, along);
    const r0 = rb * (0.48 - i * 0.07);
    const rgb = i === 0 ? LIMB : WEATHERED;
    limb(S, fork, [c[0], c[1] - thin * 0.18, c[2]], r0, r0 * 0.28, -h * (0.04 + rnd() * 0.04), sgn * R * 0.08, W, 3, rgb);
    plate(S, c, R * (0.4 + rnd() * 0.18), thin * (0.78 + rnd() * 0.22), rnd, TOP[(i + seed) % TOP.length], W, 7);
  }

  // Low cantilevered leeward streamer limb swooping downwind with daylight above it.
  const swoop = at(-side * R * (0.2 + rnd() * 0.26), h * (0.4 + rnd() * 0.12), lean + R * (0.78 + rnd() * 0.32));
  limb(S, fork, [swoop[0], swoop[1] - thin * 0.15, swoop[2]], rb * 0.36, rb * 0.12, -h * 0.06, -side * R * 0.1, W, 3, LIMB);
  plate(S, swoop, R * (0.38 + rnd() * 0.14), thin * 0.72, rnd, TOP[seed % TOP.length], W, 7);

  // Salt-stripped silvered windward deadwood snag on most trees.
  if (rnd() < 0.72) {
    const snagLat = -side * R * (0.25 + rnd() * 0.35);
    const snagLen = R * (0.42 + rnd() * 0.36);
    const snagMid = at(snagLat * 0.6, forkY + h * (0.14 + rnd() * 0.14), lean * 0.25 - snagLen * 0.55);
    const snagTip = at(snagLat, snagMid[1] - y + h * (0.08 + rnd() * 0.12), lean * 0.15 - snagLen);
    tube(S, fork, snagMid, rb * 0.26, rb * 0.14, 3, SILVER);
    tube(S, snagMid, snagTip, rb * 0.14, 0, 3, SILVER);
  }

  // Snapped bare twin dead stem on tall coastal landmarks, or storm-split leaning
  // limb on roughly one tree in five.
  if (landmark) {
    const deadMid = at(-side * R * 0.22, h * 0.44, -R * 0.12);
    const deadTop = at(-side * R * 0.3, h * 0.68, -R * 0.24);
    tube(S, at(-side * rb * 0.55, 0.7, 0), deadMid, rb * 0.42, rb * 0.24, 4, WEATHERED);
    tube(S, deadMid, deadTop, rb * 0.24, 0, 4, SILVER);
    tube(S, deadMid, at(-side * R * 0.54, h * 0.47, -R * 0.24), rb * 0.13, 0, 3, SILVER);
  } else if (rnd() < 0.22) {
    const fSide = -side;
    const fStart = at(fSide * rb * 0.4, forkY * (0.55 + rnd() * 0.3), lean * 0.25);
    const fEnd = at(fSide * R * (0.55 + rnd() * 0.35), 0.25 + rnd() * 0.6, lean + R * (0.55 + rnd() * 0.35));
    const fMid = limb(S, fStart, fEnd, rb * 0.32, rb * 0.1, h * 0.06, fSide * 0.35, W, 3, SILVER);
    tube(S, fMid, [fMid[0] + W.x * 1.2, fMid[1] + 1.4, fMid[2] + W.z * 1.2], rb * 0.11, 0, 3, BARK);
  }
}

export function buildTreesGeometryData(crowns, profile, elevAt, {
  grid = { x0: -640, x1: 640, z0: -520, z1: 520 },
  margin = 14,
  waterLevelM = 0.905,
  minAboveWaterM = 3.0,
} = {}) {
  const S = makeSink();
  const W = windInStage(profile);
  const stats = { total: crowns.length, placed: 0, skipped: 0 };
  const xMin = grid.x0 + margin, xMax = grid.x1 - margin;
  const zMin = grid.z0 + margin, zMax = grid.z1 - margin;

  for (let i = 0; i < crowns.length; i++) {
    const [e, n, dRaw] = crowns[i];
    const [x, z] = projectPointToStage(e, n, profile);
    if (!(x >= xMin && x <= xMax && z >= zMin && z <= zMax)) {
      stats.skipped++;
      continue;
    }
    const y = elevAt(x, z);
    if (!Number.isFinite(y) || y - waterLevelM < minAboveWaterM) {
      stats.skipped++;
      continue;
    }
    const d = Math.min(20, Math.max(5.5, dRaw || 8));
    addCypress(S, x, y, z, d, i + 1, W);
    stats.placed++;
  }

  return {
    positions: new Float32Array(S.pos),
    normals: new Float32Array(S.norm),
    colors: new Float32Array(S.col),
    stats,
  };
}

const TREES_VERT = `
uniform float u_waterLevel;
attribute vec3 a_color;
varying vec3 vStagePos;
varying vec3 vNormal;
varying vec3 vColor;

void main() {
  vec3 p = vec3(position.x, position.y - u_waterLevel, position.z);
  vStagePos = p;
  vNormal = normal;
  vColor = a_color;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const TREES_FRAG = `
uniform float u_time;
varying vec3 vStagePos;
varying vec3 vNormal;
varying vec3 vColor;

${SKY_GLSL}
float vnoise2(vec2 p) { return skyNoise2(p); }
${FOG_GLSL}

void main() {
  vec3 N = normalize(vNormal);
  float lam = 0.45 + 0.55 * clamp(dot(N, sunDir), 0.0, 1.0);
  vec3 col = vColor * lam;
  col += vec3(0.02, 0.03, 0.025) * clamp(N.y, 0.0, 1.0);
  col *= 0.26 + 0.74 * clamp(u_sunUp, 0.0, 1.0);

  vec3 toEye = u_camStage - vStagePos;
  float dist = length(toEye);
  vec3 V = toEye / max(dist, 0.001);
  float dy = max(u_camStage.y - vStagePos.y, 0.0);
  float f = fogAmount(dist, dy, vStagePos.xz, u_time);
  col = mix(col, skyColor(-V, u_time), f);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createTreesLayer(THREE, uniforms, { enabled = true } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: TREES_VERT,
    fragmentShader: TREES_FRAG,
    uniforms: {
      u_time: uniforms.u_time,
      u_waterLevel: uniforms.u_waterLevel,
      u_camStage: uniforms.u_camStage,
      u_fogAmt: uniforms.u_fogAmt,
      u_sunDir: uniforms.u_sunDir,
      u_sunUp: uniforms.u_sunUp,
      u_fogBank: uniforms.u_fogBank,
    },
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.name = 'pleasure-point-trees';
  mesh.visible = false;
  mesh.frustumCulled = false;

  let crowns = null;
  let loadStarted = false;
  let isEnabled = !!enabled;
  let pending = null;
  let activeSpot = null;
  let lastStats = null;
  const cache = new Map();

  function buildForSpot(spotName, profile, elevAt, opts) {
    if (cache.has(spotName)) return cache.get(spotName);
    const data = buildTreesGeometryData(crowns, profile, elevAt, opts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('a_color', new THREE.BufferAttribute(data.colors, 3));
    geo.computeBoundingSphere();
    const entry = { geo, stats: data.stats };
    cache.set(spotName, entry);
    return entry;
  }

  function applyPending() {
    if (!isEnabled || !pending || !pending.spotName || !pending.profile || !crowns) {
      mesh.visible = false;
      return;
    }
    const { spotName, profile, elevAt, opts } = pending;
    const entry = buildForSpot(spotName, profile, elevAt, opts);
    mesh.geometry = entry.geo;
    activeSpot = spotName;
    lastStats = entry.stats;
    mesh.visible = entry.stats.placed > 0;
  }

  function ensureLoaded() {
    if (loadStarted || !isEnabled) return;
    loadStarted = true;
    const url = new URL('../../data/osm/pp_trees.json', import.meta.url);
    fetch(url)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (Array.isArray(data?.crowns)) {
          crowns = data.crowns;
          applyPending();
        }
      })
      .catch(() => {});
  }

  return {
    mesh,
    setSpot(spotName, profile, elevAt, opts) {
      if (!spotName || !profile) {
        pending = null;
        activeSpot = null;
        mesh.visible = false;
        return;
      }
      if (pending && pending.spotName === spotName && activeSpot === spotName) {
        mesh.visible = isEnabled && (lastStats?.placed ?? 0) > 0;
        return;
      }
      pending = { spotName, profile, elevAt, opts };
      ensureLoaded();
      applyPending();
    },
    setEnabled(on) {
      isEnabled = !!on;
      if (isEnabled) ensureLoaded();
      applyPending();
    },
    getEnabled: () => isEnabled,
    getStats: () => (activeSpot ? { spot: activeSpot, ...lastStats } : null),
  };
}
