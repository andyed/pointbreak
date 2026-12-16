// Pleasure Point coastal neighborhood buildings from OpenStreetMap footprints.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0 (data/osm/pp_buildings.json).
// Footprints are stored in local ENU metres from the Pleasure Point apex and
// projected on demand into the active spot's stage frame (PP_GEO_DATA.profiles),
// seated on the measured NCEI DEM (bedElevAt). One merged BufferGeometry per
// spot, one draw call, shaded with the scene's sun direction and marine-layer
// fog (SKY_GLSL + FOG_GLSL).
//
// Pure geometry helpers are exported without a Three.js dependency so Node
// unit tests can verify projection, elevation gating, winding and counts.

import { SKY_GLSL, FOG_GLSL } from './shaders.js';
import { blockedByRings } from './camera-framing.js';

// Subdued coastal stucco, cedar, shingle and roof palette matching mavericks'
// house-mesh.js (tuned for viewing from the water and cliff).
const WALLS = [
  [0.851, 0.827, 0.753], // 0xd9d3c0 warm stucco
  [0.780, 0.737, 0.667], // 0xc7bcaa sand stucco
  [0.702, 0.776, 0.761], // 0xb3c6c2 seafoam clapboard
  [0.816, 0.800, 0.761], // 0xd0ccc2 weathered grey-white
  [0.737, 0.631, 0.541], // 0xbca18a cedar shingle
  [0.773, 0.757, 0.671], // 0xc5c1ab pale olive stucco
];
const ROOFS = [
  [0.373, 0.337, 0.314], // 0x5f5650 charcoal shingle
  [0.380, 0.373, 0.345], // 0x615f58 weathered slate
  [0.475, 0.357, 0.302], // 0x795b4d muted terracotta
  [0.310, 0.337, 0.333], // 0x4f5655 dark sea-slate
  [0.455, 0.427, 0.388], // 0x746d63 warm shake
];

function hash01(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

export function projectFootprintToStage(ringENU, profile) {
  const [ox, oy] = profile.stageOriginENU;
  const [ax, ay] = profile.stageAlongENU;
  const [sx, sy] = profile.stageShoreENU;
  return ringENU.map(([e, n]) => {
    const dE = e - ox;
    const dN = n - oy;
    return [dE * ax + dN * ay, dE * sx + dN * sy];
  });
}

function signedArea2D(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % ring.length];
    sum += x0 * z1 - x1 * z0;
  }
  return 0.5 * sum;
}

function cross2D(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointInTri2D(p, a, b, c) {
  const c1 = cross2D(a, b, p);
  const c2 = cross2D(b, c, p);
  const c3 = cross2D(c, a, p);
  return c1 >= -1e-6 && c2 >= -1e-6 && c3 >= -1e-6;
}

// Pure 2D ear-clipping triangulation for simple CCW polygons (zero deps).
export function triangulatePolygon2D(ring) {
  const n = ring.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const tris = [];
  let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const prev = idx[(i + idx.length - 1) % idx.length];
      const curr = idx[i];
      const next = idx[(i + 1) % idx.length];
      const a = ring[prev], b = ring[curr], c = ring[next];
      if (cross2D(a, b, c) <= 1e-6) continue;
      let contains = false;
      for (let j = 0; j < idx.length; j++) {
        const k = idx[j];
        if (k === prev || k === curr || k === next) continue;
        if (pointInTri2D(ring[k], a, b, c)) { contains = true; break; }
      }
      if (contains) continue;
      tris.push([prev, curr, next]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

function pushTri(pos, norm, col, ao, a, b, c, n, rgb, aoA, aoB, aoC) {
  pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  norm.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
  col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  ao.push(aoA, aoB, aoC);
}

function triNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function pushRoofTri(pos, norm, col, ao, a, b, c, rgb) {
  let n = triNormal(a, b, c);
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  pushTri(pos, norm, col, ao, a, b, c, n, rgb, 1.0, 1.0, 1.0);
}

const sideLength = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Build flat-shaded merged arrays for all buildings that sit inside the active
// spot's DEM domain. Vertex y coordinates are in NAVD88 metres so the shader
// can subtract u_waterLevel dynamically when the tide changes.
export function buildBuildingsGeometryData(footprints, profile, elevAt, {
  grid = { x0: -640, x1: 640, z0: -520, z1: 520 },
  margin = 10,
  waterLevelM = 0.905,
  minAboveWaterM = 1.5,
  maxSlopeSpanM = 3.8,
} = {}) {
  const pos = [], norm = [], col = [], ao = [];
  const stats = { total: footprints.length, placed: 0, skipped: 0, oneStory: 0, twoStory: 0 };

  const xMin = grid.x0 + margin, xMax = grid.x1 - margin;
  const zMin = grid.z0 + margin, zMax = grid.z1 - margin;

  for (let idx = 0; idx < footprints.length; idx++) {
    let ring = projectFootprintToStage(footprints[idx], profile);
    if (ring.length < 3) { stats.skipped++; continue; }

    let inside = true;
    for (let i = 0; i < ring.length; i++) {
      const [x, z] = ring[i];
      if (!(x >= xMin && x <= xMax && z >= zMin && z <= zMax)) { inside = false; break; }
    }
    if (!inside) { stats.skipped++; continue; }

    const sArea = signedArea2D(ring);
    const area = Math.abs(sArea);
    if (area < 16) { stats.skipped++; continue; }
    if (sArea < 0) ring = ring.slice().reverse(); // ensure CCW in (x, z)

    const floor = new Array(ring.length);
    let low = Infinity, high = -Infinity, valid = true;
    for (let i = 0; i < ring.length; i++) {
      const e = elevAt(ring[i][0], ring[i][1]);
      if (!Number.isFinite(e)) { valid = false; break; }
      floor[i] = e;
      if (e < low) low = e;
      if (e > high) high = e;
    }
    if (!valid || low - waterLevelM < minAboveWaterM || high - low >= maxSlopeSpanM) {
      stats.skipped++;
      continue;
    }

    const seed = idx * 17 + 1;
    const stories = area > 90 && hash01(seed + 4) > 0.58 ? 2 : 1;
    const eave = high + (stories === 2 ? 4.8 : 2.9) + 0.42 * hash01(seed + 8);
    const wallRgb = WALLS[Math.floor(hash01(seed + 13) * WALLS.length)];
    const roofRgb = ROOFS[Math.floor(hash01(seed + 37) * ROOFS.length)];

    const top = ring.map(([x, z]) => [x, eave, z]);

    // Exterior walls: for a CCW ring in (x, z), edge (x0,z0)->(x1,z1) has
    // outward horizontal normal (+dz, 0, -dx).
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const a = [ring[i][0], floor[i] - 0.6, ring[i][1]];
      const b = [ring[j][0], floor[j] - 0.6, ring[j][1]];
      const c = top[j];
      const d = top[i];
      const dx = ring[j][0] - ring[i][0];
      const dz = ring[j][1] - ring[i][1];
      const len = Math.hypot(dx, dz) || 1;
      const n = [dz / len, 0, -dx / len];
      pushTri(pos, norm, col, ao, a, b, c, n, wallRgb, 0.78, 0.78, 1.0);
      pushTri(pos, norm, col, ao, a, c, d, n, wallRgb, 0.78, 1.0, 1.0);
    }

    // Roof: gabled for 4-corner rectangles, pitched hipped cap for multi-vertex
    // coastal footprints so every house carries a visible shingle/slate roofline.
    if (ring.length === 4 && area < 260 && hash01(seed + 2) > 0.18) {
      const longStart = sideLength(ring[0], ring[1]) >= sideLength(ring[1], ring[2]) ? 0 : 1;
      const [a, b, c, d] = [0, 1, 2, 3].map(k => top[(k + longStart) % 4]);
      const span = sideLength(ring[(longStart + 1) % 4], ring[(longStart + 2) % 4]);
      const ridgeY = eave + Math.min(2.1, 0.22 * span);
      const r0 = [(a[0] + d[0]) * 0.5, ridgeY, (a[2] + d[2]) * 0.5];
      const r1 = [(b[0] + c[0]) * 0.5, ridgeY, (b[2] + c[2]) * 0.5];
      pushRoofTri(pos, norm, col, ao, a, b, r1, roofRgb);
      pushRoofTri(pos, norm, col, ao, a, r1, r0, roofRgb);
      pushRoofTri(pos, norm, col, ao, d, r0, r1, roofRgb);
      pushRoofTri(pos, norm, col, ao, d, r1, c, roofRgb);

      // Gable end triangles (inherit outward normal of their supporting end walls)
      const nAD = [a[2] - d[2], 0, -(a[0] - d[0])];
      const lenAD = Math.hypot(nAD[0], nAD[2]) || 1;
      pushTri(pos, norm, col, ao, d, a, r0, [nAD[0] / lenAD, 0, nAD[2] / lenAD], wallRgb, 1.0, 1.0, 1.0);

      const nBC = [c[2] - b[2], 0, -(c[0] - b[0])];
      const lenBC = Math.hypot(nBC[0], nBC[2]) || 1;
      pushTri(pos, norm, col, ao, b, c, r1, [nBC[0] / lenBC, 0, nBC[2] / lenBC], wallRgb, 1.0, 1.0, 1.0);
    } else {
      let cx = 0, cz = 0;
      for (let i = 0; i < ring.length; i++) { cx += ring[i][0]; cz += ring[i][1]; }
      cx /= ring.length;
      cz /= ring.length;
      const ridgeY = eave + Math.min(2.0, 0.14 * Math.sqrt(area));
      const hip = ring.map(([x, z]) => [x + (cx - x) * 0.28, ridgeY, z + (cz - z) * 0.28]);
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        pushRoofTri(pos, norm, col, ao, top[i], top[j], hip[j], roofRgb);
        pushRoofTri(pos, norm, col, ao, top[i], hip[j], hip[i], roofRgb);
      }
      const tris = triangulatePolygon2D(ring);
      for (let t = 0; t < tris.length; t++) {
        const [i0, i1, i2] = tris[t];
        pushRoofTri(pos, norm, col, ao, hip[i0], hip[i1], hip[i2], roofRgb);
      }
    }

    stats.placed++;
    if (stories === 2) stats.twoStory++; else stats.oneStory++;
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    colors: new Float32Array(col),
    ao: new Float32Array(ao),
    stats,
  };
}

const BUILDINGS_VERT = `
uniform float u_waterLevel;
attribute vec3 a_color;
attribute float a_ao;
varying vec3 vStagePos;
varying vec3 vNormal;
varying vec3 vColor;
varying float vAo;

void main() {
  vec3 p = vec3(position.x, position.y - u_waterLevel, position.z);
  vStagePos = p;
  vNormal = normal;
  vColor = a_color;
  vAo = a_ao;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const BUILDINGS_FRAG = `
uniform float u_time;
varying vec3 vStagePos;
varying vec3 vNormal;
varying vec3 vColor;
varying float vAo;

${SKY_GLSL}
float vnoise2(vec2 p) { return skyNoise2(p); }
${FOG_GLSL}

void main() {
  vec3 N = normalize(vNormal);
  float lam = 0.42 + 0.58 * clamp(dot(N, sunDir), 0.0, 1.0);
  vec3 col = vColor * lam * vAo;
  col += vec3(0.03, 0.04, 0.05) * clamp(N.y, 0.0, 1.0);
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

export function createBuildingsLayer(THREE, uniforms, { enabled = true } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BUILDINGS_VERT,
    fragmentShader: BUILDINGS_FRAG,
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
  mesh.name = 'pleasure-point-buildings';
  mesh.visible = false;
  mesh.frustumCulled = false;

  let footprints = null;
  let loadStarted = false;
  let isEnabled = !!enabled;
  let pending = null;
  let activeSpot = null;
  let lastStats = null;
  const cache = new Map();
  // Footprints projected into each spot's stage, with bounds, for blocked().
  const ringCache = new Map();
  function ringsFor(spotName, profile) {
    if (!ringCache.has(spotName)) {
      const rings = footprints.map((f) => projectFootprintToStage(f, profile)).filter((r) => r.length >= 3);
      const boxes = rings.map((r) => {
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        return [x0, z0, x1, z1];
      });
      ringCache.set(spotName, { rings, boxes });
    }
    return ringCache.get(spotName);
  }

  function buildForSpot(spotName, profile, elevAt, opts) {
    if (cache.has(spotName)) return cache.get(spotName);
    const data = buildBuildingsGeometryData(footprints, profile, elevAt, opts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('a_color', new THREE.BufferAttribute(data.colors, 3));
    geo.setAttribute('a_ao', new THREE.BufferAttribute(data.ao, 1));
    geo.computeBoundingSphere();
    const entry = { geo, stats: data.stats };
    cache.set(spotName, entry);
    return entry;
  }

  function applyPending() {
    if (!isEnabled || !pending || !pending.spotName || !pending.profile || !footprints) {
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
    const url = new URL('../../data/osm/pp_buildings.json', import.meta.url);
    fetch(url)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (Array.isArray(data?.footprints)) {
          footprints = data.footprints;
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
    // True when (x, z) in the active spot's stage is inside a building or
    // within `margin` metres of one. False until the footprints have loaded,
    // and always false with the layer off (no houses drawn, nothing to avoid).
    blocked(x, z, margin = 0) {
      if (!isEnabled || !footprints || !pending?.profile) return false;
      const { rings, boxes } = ringsFor(pending.spotName, pending.profile);
      return blockedByRings(rings, boxes, x, z, margin);
    },
    loaded: () => !!footprints,
    getStats: () => (activeSpot ? { spot: activeSpot, ...lastStats } : null),
  };
}
