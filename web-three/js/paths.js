// Pleasure Point coastal roads, bluff paths, and surf-access stairs from OSM.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0 (data/osm/pp_paths.json).
// Polylines are stored in local ENU metres from the Pleasure Point apex and
// projected on demand into the active spot's stage frame (PP_GEO_DATA.profiles),
// resampled onto the measured NCEI DEM (bedElevAt) as draped ribbons in one
// merged BufferGeometry per spot (one draw call).
//
// Pure geometry helpers are exported without a Three.js dependency so Node
// unit tests can verify projection, resampling, elevation gating and counts.

import { SKY_GLSL, FOG_GLSL } from './shaders.js';

// Coastal palette tuned to read naturally against the Purisima bluff & houses:
// weathered asphalt for East Cliff Dr & avenues, warm concrete for the bluff
// multi-use path, and weathered timber/concrete for surf-access staircases.
const STYLE = {
  arterial: { rgb: [0.33, 0.34, 0.36], liftM: 0.16, minAboveM: 1.2, stairFlag: 0.0 },
  road:     { rgb: [0.37, 0.37, 0.38], liftM: 0.14, minAboveM: 1.2, stairFlag: 0.0 },
  path:     { rgb: [0.68, 0.65, 0.59], liftM: 0.22, minAboveM: 0.9, stairFlag: 0.0 },
  stairs:   { rgb: [0.56, 0.49, 0.40], liftM: 0.28, minAboveM: 0.2, stairFlag: 1.0 },
};

export function projectPolylineToStage(ptsENU, profile) {
  const [ox, oy] = profile.stageOriginENU;
  const [ax, ay] = profile.stageAlongENU;
  const [sx, sy] = profile.stageShoreENU;
  return ptsENU.map(([e, n]) => {
    const dE = e - ox;
    const dN = n - oy;
    return [dE * ax + dN * ay, dE * sx + dN * sy];
  });
}

// Subdivide long polyline segments so draped ribbons hug the 7 m DEM cleanly.
export function resamplePolyline2D(pts, maxStepM = 5.0) {
  if (pts.length < 2) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxStepM));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function triNormalUp(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function pushQuad(pos, norm, col, meta, a, b, c, d, rgb, along0, along1, stairFlag) {
  const n1 = triNormalUp(a, b, c);
  pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  norm.push(n1[0], n1[1], n1[2], n1[0], n1[1], n1[2], n1[0], n1[1], n1[2]);
  col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  meta.push(along0, -1, stairFlag, along0, 1, stairFlag, along1, 1, stairFlag);

  const n2 = triNormalUp(a, c, d);
  pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  norm.push(n2[0], n2[1], n2[2], n2[0], n2[1], n2[2], n2[0], n2[1], n2[2]);
  col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  meta.push(along0, -1, stairFlag, along1, 1, stairFlag, along1, -1, stairFlag);
}

// Build draped ribbon arrays for all roads, paths, and stairs inside the active
// spot's DEM domain. Vertex y is NAVD88 metres; shader subtracts u_waterLevel.
export function buildPathsGeometryData(ways, profile, elevAt, {
  grid = { x0: -640, x1: 640, z0: -520, z1: 520 },
  margin = 10,
  waterLevelM = 0.905,
  maxStepM = 5.0,
} = {}) {
  const pos = [], norm = [], col = [], meta = [];
  const stats = {
    total: ways.length,
    placed: 0,
    skipped: 0,
    byKind: { arterial: 0, road: 0, path: 0, stairs: 0 },
  };

  const xMin = grid.x0 + margin, xMax = grid.x1 - margin;
  const zMin = grid.z0 + margin, zMax = grid.z1 - margin;

  for (let wIdx = 0; wIdx < ways.length; wIdx++) {
    const way = ways[wIdx];
    const style = STYLE[way.k] || STYLE.path;
    const halfW = (Number.isFinite(way.w) ? way.w : 2.5) * 0.5;
    const projected = projectPolylineToStage(way.pts, profile);
    const pts = resamplePolyline2D(projected, way.k === 'stairs' ? 2.5 : maxStepM);
    if (pts.length < 2) { stats.skipped++; continue; }

    // Precompute smoothed tangents and sample DEM at left/right ribbon edges
    const left = new Array(pts.length);
    const right = new Array(pts.length);
    const along = new Array(pts.length);
    const valid = new Array(pts.length);
    let distAcc = 0;

    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      if (i > 0) distAcc += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      along[i] = distAcc;

      if (!(x >= xMin && x <= xMax && z >= zMin && z <= zMax)) {
        valid[i] = false;
        continue;
      }
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(pts.length - 1, i + 1)];
      const tx = pNext[0] - pPrev[0];
      const tz = pNext[1] - pPrev[1];
      const tLen = Math.hypot(tx, tz);
      if (tLen < 1e-4) { valid[i] = false; continue; }
      const px = -tz / tLen;
      const pz = tx / tLen;

      const lx = x + px * halfW, lz = z + pz * halfW;
      const rx = x - px * halfW, rz = z - pz * halfW;
      const eC = elevAt(x, z);
      const eL = elevAt(lx, lz);
      const eR = elevAt(rx, rz);
      if (!Number.isFinite(eC) || !Number.isFinite(eL) || !Number.isFinite(eR)) {
        valid[i] = false;
        continue;
      }
      const minE = Math.min(eC, eL, eR);
      if (minE - waterLevelM < style.minAboveM) {
        valid[i] = false;
        continue;
      }
      // Keep cross-tilt bounded so bluff-edge ribbons don't warp wildly on steep posts
      const yL = Math.max(eL, eC - 0.5) + style.liftM;
      const yR = Math.max(eR, eC - 0.5) + style.liftM;
      left[i] = [lx, yL, lz];
      right[i] = [rx, yR, rz];
      valid[i] = true;
    }

    let placedAny = false;
    for (let i = 0; i < pts.length - 1; i++) {
      if (!valid[i] || !valid[i + 1]) continue;
      pushQuad(
        pos, norm, col, meta,
        left[i], right[i], right[i + 1], left[i + 1],
        style.rgb, along[i], along[i + 1], style.stairFlag,
      );
      placedAny = true;
    }

    if (placedAny) {
      stats.placed++;
      if (stats.byKind[way.k] !== undefined) stats.byKind[way.k]++;
    } else {
      stats.skipped++;
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    colors: new Float32Array(col),
    meta: new Float32Array(meta), // [alongM, across(-1..1), stairFlag]
    stats,
  };
}

const PATHS_VERT = `
uniform float u_waterLevel;
attribute vec3 a_color;
attribute vec3 a_meta;
varying vec3 vStagePos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vMeta;

void main() {
  vec3 p = vec3(position.x, position.y - u_waterLevel, position.z);
  vStagePos = p;
  vNormal = normal;
  vColor = a_color;
  vMeta = a_meta;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const PATHS_FRAG = `
uniform float u_time;
varying vec3 vStagePos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vMeta;

${SKY_GLSL}
float vnoise2(vec2 p) { return skyNoise2(p); }
${FOG_GLSL}

void main() {
  vec3 N = normalize(vNormal);
  vec3 base = vColor;

  // Subtle curb/edge darkening across the ribbon width
  float edge = smoothstep(0.68, 1.0, abs(vMeta.y));
  base *= mix(1.0, 0.86, edge);

  // Subtle step-tread shading on staircases (vMeta.z > 0.5)
  if (vMeta.z > 0.5) {
    float tread = smoothstep(0.12, 0.25, fract(vMeta.x * 2.4));
    base *= mix(0.76, 1.06, tread);
  }

  float lam = 0.44 + 0.56 * clamp(dot(N, sunDir), 0.0, 1.0);
  vec3 col = base * lam * (0.26 + 0.74 * clamp(u_sunUp, 0.0, 1.0));

  vec3 toEye = u_camStage - vStagePos;
  float dist = length(toEye);
  vec3 V = toEye / max(dist, 0.001);
  float dy = max(u_camStage.y - vStagePos.y, 0.0);
  float f = fogAmount(dist, dy, vStagePos.xz, u_time);
  col = mix(col, skyColor(-V, u_time), f);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createPathsLayer(THREE, uniforms, { enabled = true } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: PATHS_VERT,
    fragmentShader: PATHS_FRAG,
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
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.name = 'pleasure-point-paths';
  mesh.visible = false;
  mesh.frustumCulled = false;

  let ways = null;
  let loadStarted = false;
  let isEnabled = !!enabled;
  let pending = null;
  let activeSpot = null;
  let lastStats = null;
  const cache = new Map();

  function buildForSpot(spotName, profile, elevAt, opts) {
    if (cache.has(spotName)) return cache.get(spotName);
    const data = buildPathsGeometryData(ways, profile, elevAt, opts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('a_color', new THREE.BufferAttribute(data.colors, 3));
    geo.setAttribute('a_meta', new THREE.BufferAttribute(data.meta, 3));
    geo.computeBoundingSphere();
    const entry = { geo, stats: data.stats };
    cache.set(spotName, entry);
    return entry;
  }

  function applyPending() {
    if (!isEnabled || !pending || !pending.spotName || !pending.profile || !ways) {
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
    const url = new URL('../../data/osm/pp_paths.json', import.meta.url);
    fetch(url)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (Array.isArray(data?.ways)) {
          ways = data.ways;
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
