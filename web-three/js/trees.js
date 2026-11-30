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
  [0.514, 0.478, 0.431], // 0x837a6e
  [0.376, 0.345, 0.298], // 0x60584c
  [0.467, 0.431, 0.384], // 0x776e62
];
const LIMB = [0.318, 0.286, 0.247];   // 0x51493f
const SILVER = [0.718, 0.698, 0.651]; // 0xb7b2a6
const TOP = [
  [0.212, 0.286, 0.173], // 0x36492c
  [0.184, 0.263, 0.153], // 0x2f4327
  [0.231, 0.310, 0.188], // 0x3b4f30
];
const SIDE = [0.122, 0.180, 0.102];  // 0x1f2e1a
const UNDER = [0.071, 0.106, 0.059]; // 0x121b0f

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

function lump(S, c, r, t, rnd, topRgb, W) {
  const n = 7, spin = rnd() * Math.PI;
  const rim = [], cap = [];
  for (let i = 0; i < n; i++) {
    const a = spin + (i / n) * Math.PI * 2;
    const rr = r * (0.68 + rnd() * 0.58);
    const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
    const along = lx * W.x + lz * W.z;
    const s = along > 0 ? 0.38 : 0.08;
    const rise = along * 0.12;
    const px = c[0] + lx + W.x * along * s;
    const pz = c[2] + lz + W.z * along * s;
    rim.push([px, c[1] + rise - t * (0.05 + rnd() * 0.40), pz]);
    cap.push([
      c[0] + (px - c[0]) * 0.62,
      c[1] + rise * 0.62 + t * (0.44 + rnd() * 0.10),
      c[2] + (pz - c[2]) * 0.62,
    ]);
  }
  const up = [c[0], c[1] + t * 0.5, c[2]];
  const down = [c[0], c[1] - t * 0.5, c[2]];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    S.tri(up, cap[i], cap[j], c, topRgb);
    S.tri(cap[i], rim[i], rim[j], c, SIDE);
    S.tri(cap[i], rim[j], cap[j], c, SIDE);
    S.tri(down, rim[i], rim[j], c, UNDER);
  }
}

function addCypress(S, x, y, z, d, seed, W) {
  let k = 0;
  const rnd = () => hash01(seed * 37.7 + (k++) * 1.37 + 3.1);
  const R = d * 0.5;
  const h = Math.min(16.5, Math.max(6.5, 4.8 + d * 0.48 + rnd() * 2.5));
  const T = Math.min(7.2, Math.max(3.2, d / 2.6));
  const base = h - T;
  const at = (lx, ly, lz) => [x + lx, y + ly, z + lz];

  const rb = 0.32 + d * 0.036;
  const forkY = base * (0.42 + rnd() * 0.18);
  const lean = h * 0.07;
  const fork = at(W.x * lean + (rnd() - 0.5) * 0.5, forkY, W.z * lean + (rnd() - 0.5) * 0.5);
  bole(S, [[at(0, -0.6, 0), rb * 1.25], [at(0, 0.8, 0), rb], [fork, rb * 0.72]], 5, seed);

  const drift = R * (0.24 + rnd() * 0.14);
  const cx = W.x * drift, cz = W.z * drift;
  const mid = at(cx, h - T * 0.5, cz);
  tube(S, fork, [mid[0], mid[1] - T * 0.2, mid[2]], rb * 0.58, rb * 0.32, 4, LIMB);
  lump(S, mid, R * (0.62 + rnd() * 0.10), T, rnd, TOP[(seed + 1) % TOP.length], W);

  const limbs = 3 + Math.floor(rnd() * 2.99);
  const a0 = rnd() * Math.PI * 2;
  for (let i = 0; i < limbs; i++) {
    const a = a0 + ((i + (rnd() - 0.5) * 0.5) / limbs) * Math.PI * 2;
    const dx = Math.cos(a), dz = Math.sin(a);
    const lee = dx * W.x + dz * W.z;
    const out = R * (0.46 + rnd() * 0.16) * (lee < 0 ? 0.75 : 1.15);
    const lr = R * (0.44 + rnd() * 0.14) * (lee < 0 ? 0.8 : 1.0);
    const lt = T * (0.58 + rnd() * 0.24);
    const ly = base + lt * 0.5 + (T - lt) * rnd() * 0.75 + lee * T * 0.08;
    const c = at(cx + dx * out, ly, cz + dz * out);
    const r0 = rb * (0.52 - 0.04 * i);
    tube(S, fork, [c[0], c[1] - lt * 0.2, c[2]], r0, r0 * 0.42, 4, LIMB);
    lump(S, c, lr, lt, rnd, TOP[(i + seed) % TOP.length], W);
  }

  // Leeward wind-flagged streamer
  lump(S, at(cx + W.x * R * 0.90, base + T * 0.25, cz + W.z * R * 0.90), R * 0.48, T * 0.52, rnd, TOP[seed % TOP.length], W);

  // Occasional silver windward deadwood snag
  if (rnd() < 0.30) {
    const a = Math.atan2(-W.z, -W.x) + (rnd() - 0.5) * 1.4;
    const len = R * (0.65 + rnd() * 0.28);
    const knee = [fork[0] + Math.cos(a) * len * 0.6, fork[1] + (base - forkY) * 0.5, fork[2] + Math.sin(a) * len * 0.6];
    tube(S, fork, knee, rb * 0.28, rb * 0.18, 3, SILVER);
    tube(S, knee, [knee[0] + Math.cos(a) * len * 0.38, knee[1] + h * 0.12, knee[2] + Math.sin(a) * len * 0.38], rb * 0.18, 0, 3, SILVER);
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
