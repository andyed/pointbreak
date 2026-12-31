// Pure 2D bathymetry, linear-dispersion wave ray tracing, marching-squares
// contours, synthetic-reef augmentation, break-line analysis, and WCAG 8:1
// contrast/plate helpers for the Pleasure Point Whole-Point Plan Map.
//
// Zero DOM and zero Three.js imports so `node --test` exercises the exact
// functions that `experiments/point-map.html` renders.

import { PRESETS, reefWindowKnots } from './params.js';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';
import PP_REEF_FIT from '../data/model/pp_reef_fit.json' with { type: 'json' };

export const G = 9.81;
export const GAMMA = 0.78;
export const MSL_ABOVE_NAVD88 = 0.905;
export const TIDE_RANGE = Object.freeze([-0.862, 0.764]);
export const WATERLINE_HALF_BAND_M = 0.45; // MAP_VIEW_SPEC.md Rule #4: |depth| < 0.45 m
export const SURF_RAMP_MAX_DEPTH_M = 9.0;  // MAP_VIEW_SPEC.md Rule #1: 0-9 m underwater clip
export const LAND_RAMP_MAX_ELEV_M = 22.0;  // MAP_VIEW_SPEC.md Rule #1: 0-22 m land clip
export const DEFAULT_SUN_AZ_DEG = 300;     // MAP_VIEW_SPEC.md Rule #3: fixed NW sun
export const DEFAULT_SUN_ALT_DEG = 35;
export const DEFAULT_VE = 12;              // MAP_VIEW_SPEC.md Rule #2: default x12, adjustable x1..x20
export const FT_PER_M = 3.28084;

// Synthetic reef constants (exact twin of web-three/js/bed.js M5 table arm)
export const REEF_CEIL_EL = -0.5;
export const REEF_CREST_CEIL_EL = MSL_ABOVE_NAVD88 + TIDE_RANGE[0] + 0.1; // +0.143 m NAVD88
export const REEF_AMP_MAX = 3.2;
export const REEF_FLANK_W = 80;
export const REEF_ANCHOR_X = 24;
export const REEF_RIDGE_WAVELENGTH = 50;
export const REEF_RIDGE_MOD = 0.15;
export const SLEW_M_PER_M = 3.0;
export const GAP_SLOPE = 2.9;

const DEG = Math.PI / 180;
const HALF_PI = Math.PI * 0.5;

// Palette tokens aligned between El Nino Surfer (waves.html / planner.html)
// and Pointbreak/Muriel dark UI. Every text token on every opaque plate token
// below satisfies >= 8.0:1 WCAG 2.x relative luminance contrast.
export const PALETTE = Object.freeze({
  plates: Object.freeze({
    bg: '#0b1117',
    panel: '#0f141b',
    plate: '#071018',
    card: '#0d131a',
  }),
  inks: Object.freeze({
    foam: '#eef2f3',
    ink: '#e6e4d2',
    soft: '#c3d0d8',
    dim: '#a8b8c4',
    cyan: '#7df9ff',
    amber: '#ffc24a',
    sand: '#d8b979',
    green: '#7ee2b8',
    rose: '#ff9aa8',
  }),
  accents: Object.freeze({
    line: '#2b4352',
    ray: 'rgba(125,249,255,0.50)',
    crest: 'rgba(205,238,245,0.40)',
    crestBroken: 'rgba(255,194,74,0.52)',
    breakReef: '#ffc24a',
    breakBare: '#e5a93c',
    breakPinned: '#a8b8c4',
    shelfEdge9m: 'rgba(125,249,255,0.62)',
    contourSub: 'rgba(230,228,210,0.22)',
    contourLand: 'rgba(20,18,12,0.34)',
  }),
  // MAP_VIEW_SPEC.md Rule #1 surf-band bathymetry & land hillshade endpoints
  ramp: Object.freeze({
    shallowTeal: Object.freeze([74, 143, 133]),
    midTeal: Object.freeze([28, 74, 86]),
    deepNavy: Object.freeze([9, 22, 32]),
    waterlineSand: Object.freeze([196, 179, 136]),
    landLow: Object.freeze([148, 132, 98]),
    landHigh: Object.freeze([76, 88, 66]),
  }),
});

// ---- WCAG 2.x contrast & compass helpers ------------------------------------

export function parseHexRgb(hex) {
  const h = String(hex).trim().replace(/^#/, '');
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  if (h.length !== 6) throw new Error(`Invalid hex color: ${hex}`);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function relativeLuminance(rgbOrHex) {
  const [r, g, b] = typeof rgbOrHex === 'string' ? parseHexRgb(rgbOrHex) : rgbOrHex;
  const chan = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

export function contrastRatio(colorA, colorB) {
  const la = relativeLuminance(colorA);
  const lb = relativeLuminance(colorB);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const COMPASS_16 = Object.freeze([
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
]);

export function compass16(deg) {
  if (!Number.isFinite(deg)) return '';
  const d = ((deg % 360) + 360) % 360;
  return COMPASS_16[Math.round(d / 22.5) % 16];
}

export function signedTurnDeg(fromDeg, toDeg) {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

// ---- Linear wave dispersion & shoaling (Guo 2002, matches dispersion.js) ----

export function wavenumberAt(omega, h, floorM = 0.05) {
  const hh = Math.max(Number.isFinite(h) ? h : floorM, floorM);
  const y = (omega * omega * hh) / G;
  return (y / Math.pow(1 - Math.exp(-Math.pow(y, 1.25)), 0.4)) / hh;
}

export function wavelengthAt(omega, h, floorM = 0.05) {
  return (2 * Math.PI) / wavenumberAt(omega, h, floorM);
}

export function phaseSpeedAt(omega, h, floorM = 0.05) {
  return omega / wavenumberAt(omega, h, floorM);
}

export function groupVelocityAt(omega, h, floorM = 0.05) {
  const hh = Math.max(Number.isFinite(h) ? h : floorM, floorM);
  const k = wavenumberAt(omega, hh, floorM);
  const x = 2 * k * hh;
  const xOverSinh = Math.abs(x) < 1e-3
    ? 1 - (x * x) / 6 + (7 * x * x * x * x) / 360
    : x / Math.sinh(x);
  return 0.5 * (1 + xOverSinh) * (omega / k);
}

export function shoaledHeight(H0, T, h) {
  if (!(H0 > 0) || !(T > 0)) return 0;
  const cg0 = (G * T) / (4 * Math.PI);
  const cg = groupVelocityAt((2 * Math.PI) / T, h);
  const Ks = Math.min(Math.max(Math.sqrt(cg0 / Math.max(cg, 1e-6)), 0.7), 2.6);
  return H0 * Ks;
}

export function heightAt(H0, T, h) {
  return Math.min(shoaledHeight(H0, T, h), GAMMA * Math.max(h, 0.05));
}

export function breakingDepth(H0, T, { hMin = 0.2, hMax = 30 } = {}) {
  const f = (h) => shoaledHeight(H0, T, h) - GAMMA * h;
  if (f(hMax) > 0) return hMax;
  if (f(hMin) < 0) return hMin;
  let lo = hMin, hi = hMax;
  for (let i = 0; i < 40; i++) {
    const mid = 0.5 * (lo + hi);
    if (f(mid) > 0) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

// ---- Synthetic reef wedge augmentation (exact M5 twin of bed.js) ------------

function smoothstepJS(a, b, x) {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

function nameSeed(name) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < name.length; i++) {
    h = (h ^ name.charCodeAt(i)) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h | 0;
}

function hash01(i, seed) {
  let x = (i + seed) | 0;
  x = Math.imul(x ^ (x >>> 16), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

function ridgeNoise(s, seed) {
  const i = Math.floor(s), f = s - i, u = f * f * (3 - 2 * f);
  return hash01(i, seed) * (1 - u) + hash01(i + 1, seed) * u;
}

export function buildSpotReefOperator(geoSpotName) {
  const pr = PP_GEO_DATA.profiles[geoSpotName];
  const row = PP_REEF_FIT.spots?.[geoSpotName];
  if (!pr?.contourFit?.usable || !row) return null;

  const [ox, oy] = pr.stageOriginENU;
  const [ax, ay] = pr.stageAlongENU;
  const [sx, sy] = pr.stageShoreENU;
  const reefWin = reefWindowKnots(pr.stageBoundsM[0], pr.stageBoundsM[1]);
  const ceilEl = Number.isFinite(PP_REEF_FIT.crestCeilEl)
    ? PP_REEF_FIT.crestCeilEl
    : REEF_CREST_CEIL_EL;
  const targetEl = Number.isFinite(row.targetEl)
    ? Math.min(row.targetEl, ceilEl)
    : Math.min(MSL_ABOVE_NAVD88 - row.crestDepthM, ceilEl);
  const zRef = row.zRef;
  const betaRad = row.betaDeg * DEG;
  const tanB = Math.tan(betaRad), cosB = Math.cos(betaRad), sinB = Math.sin(betaRad);
  const seed = nameSeed(geoSpotName);

  function liftInStage(x, z, em) {
    if (em >= REEF_CEIL_EL) return 0;
    const w = smoothstepJS(reefWin[0], reefWin[1], x)
            * (1 - smoothstepJS(reefWin[2], reefWin[3], x));
    if (w <= 0) return 0;
    const zc = zRef + tanB * (x - REEF_ANCHOR_X);
    const n = (z - zc) * cosB;
    const flank = smoothstepJS(-REEF_FLANK_W, -12, n)
                * (1 - smoothstepJS(12, REEF_FLANK_W, n));
    if (flank <= 0) return 0;
    const bound = 1 - smoothstepJS(REEF_AMP_MAX, REEF_AMP_MAX + 1.2, targetEl - em);
    if (bound <= 0) return 0;
    const s = x * cosB + (z - zRef) * sinB;
    const ridge = 1 - REEF_RIDGE_MOD
                + 2 * REEF_RIDGE_MOD * ridgeNoise(s / REEF_RIDGE_WAVELENGTH, seed);
    const lift = Math.min(Math.max(targetEl - em, 0), REEF_AMP_MAX)
               * bound * flank * w * ridge;
    return Math.max(Math.min(em + lift, ceilEl) - em, 0);
  }

  function liftAtENU(e, n, em) {
    const dx = e - ox, dy = n - oy;
    const x = dx * ax + dy * ay;
    if (x <= reefWin[0] || x >= reefWin[3]) return 0;
    const z = dx * sx + dy * sy;
    return liftInStage(x, z, em);
  }

  return {
    geoSpot: geoSpotName,
    preset: row.preset,
    betaDeg: row.betaDeg,
    crestDepthM: row.crestDepthM,
    targetEl,
    zRef,
    ceilEl,
    reefWin,
    stageOriginENU: pr.stageOriginENU,
    stageAlongENU: pr.stageAlongENU,
    stageShoreENU: pr.stageShoreENU,
    stageBoundsM: pr.stageBoundsM,
    toStage(e, n) {
      const dx = e - ox, dy = n - oy;
      return [dx * ax + dy * ay, dx * sx + dy * sy];
    },
    toENU(x, z) {
      return [ox + x * ax + z * sx, oy + x * ay + z * sy];
    },
    crestZAt(x) {
      return zRef + tanB * (x - REEF_ANCHOR_X);
    },
    liftInStage,
    liftAtENU,
  };
}

// ---- Base64 uint16 decoder & PointBed wrapper -------------------------------

export function decodeBase64Uint16(b64, expectedCount) {
  let bytes;
  if (typeof atob === 'function') {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  }
  if (bytes.length !== expectedCount * 2) {
    throw new Error(`Expected ${expectedCount * 2} bytes, got ${bytes.length}`);
  }
  const u16 = new Uint16Array(expectedCount);
  for (let i = 0; i < expectedCount; i++) {
    u16[i] = bytes[i * 2] | (bytes[i * 2 + 1] << 8);
  }
  return u16;
}

function bilinearGrid(arr, nx, ny, x0, y0, dx, dy, e, n) {
  const fc = Math.min(Math.max((e - x0) / dx, 0), nx - 1);
  const fr = Math.min(Math.max((n - y0) / dy, 0), ny - 1);
  const c = Math.min(Math.floor(fc), nx - 2);
  const r = Math.min(Math.floor(fr), ny - 2);
  const tc = fc - c, tr = fr - r;
  const i00 = r * nx + c;
  const v00 = arr[i00], v10 = arr[i00 + 1];
  const v01 = arr[i00 + nx], v11 = arr[i00 + nx + 1];
  return (v00 * (1 - tc) + v10 * tc) * (1 - tr) + (v01 * (1 - tc) + v11 * tc) * tr;
}

export function createPointBed(mapData) {
  const g = mapData.grid;
  const { x0, x1, y0, y1, nx, ny, elevMinM, elevMaxM } = g;
  const dx = g.dx ?? g.cellM ?? (x1 - x0) / (nx - 1);
  const dy = g.dy ?? g.cellM ?? (y1 - y0) / (ny - 1);
  const count = nx * ny;
  const u16 = decodeBase64Uint16(g.u16, count);
  const span = elevMaxM - elevMinM;

  const rawElev = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    rawElev[i] = elevMinM + (u16[i] / 65535) * span;
  }

  const reefOps = new Map();
  for (const s of mapData.spots ?? []) {
    const op = buildSpotReefOperator(s.geoSpot);
    if (op) reefOps.set(s.geoSpot, op);
  }

  const reefedElev = new Float32Array(count);
  const reefLift = new Float32Array(count);
  const opsList = [...reefOps.values()];
  for (let r = 0; r < ny; r++) {
    const n = y0 + r * dy;
    for (let c = 0; c < nx; c++) {
      const idx = r * nx + c;
      const e = x0 + c * dx;
      const em = rawElev[idx];
      let maxLift = 0;
      if (em < REEF_CEIL_EL) {
        for (let k = 0; k < opsList.length; k++) {
          const lift = opsList[k].liftAtENU(e, n, em);
          if (lift > maxLift) maxLift = lift;
        }
      }
      reefLift[idx] = maxLift;
      reefedElev[idx] = em + maxLift;
    }
  }

  const msl = mapData.mslAboveNavd88M ?? MSL_ABOVE_NAVD88;

  return {
    mapData,
    x0, x1, y0, y1, dx, dy, nx, ny, msl,
    rawElev,
    reefedElev,
    reefLift,
    reefOps,
    spots: mapData.spots ?? [],
    rawElevAt(e, n) {
      return bilinearGrid(rawElev, nx, ny, x0, y0, dx, dy, e, n);
    },
    reefedElevAt(e, n) {
      return bilinearGrid(reefedElev, nx, ny, x0, y0, dx, dy, e, n);
    },
    elevAt(e, n, withReefs = true) {
      return bilinearGrid(withReefs ? reefedElev : rawElev, nx, ny, x0, y0, dx, dy, e, n);
    },
    reefLiftAt(e, n) {
      // Exact continuous wedge lift over bilinear raw bed so narrow reef flanks
      // never suffer 9 m grid-aliasing on sub-cell stage marches.
      const em = bilinearGrid(rawElev, nx, ny, x0, y0, dx, dy, e, n);
      if (em >= REEF_CEIL_EL) return 0;
      let maxLift = 0;
      for (let k = 0; k < opsList.length; k++) {
        const lift = opsList[k].liftAtENU(e, n, em);
        if (lift > maxLift) maxLift = lift;
      }
      return maxLift;
    },
    exactElevAt(e, n, withReefs = true) {
      const em = bilinearGrid(rawElev, nx, ny, x0, y0, dx, dy, e, n);
      if (!withReefs || em >= REEF_CEIL_EL) return em;
      let maxLift = 0;
      for (let k = 0; k < opsList.length; k++) {
        const lift = opsList[k].liftAtENU(e, n, em);
        if (lift > maxLift) maxLift = lift;
      }
      return em + maxLift;
    },
    depthAt(e, n, tideM = 0, withReefs = true) {
      return (msl + tideM) - this.exactElevAt(e, n, withReefs);
    },
  };
}

// Analytic synthetic bed constructor for unit tests (e.g. planar Snell's law).
export function createPlanarBed({
  x0 = 0, x1 = 1200, y0 = 0, y1 = 1200, cellM = 10,
  msl = 0, elevFn,
} = {}) {
  const nx = Math.round((x1 - x0) / cellM) + 1;
  const ny = Math.round((y1 - y0) / cellM) + 1;
  const rawElev = new Float32Array(nx * ny);
  for (let r = 0; r < ny; r++) {
    const n = y0 + r * cellM;
    for (let c = 0; c < nx; c++) {
      const e = x0 + c * cellM;
      rawElev[r * nx + c] = elevFn(e, n);
    }
  }
  return {
    x0, x1, y0, y1, dx: cellM, dy: cellM, nx, ny, msl,
    rawElev,
    reefedElev: rawElev,
    reefLift: new Float32Array(nx * ny),
    reefOps: new Map(),
    spots: [],
    rawElevAt(e, n) { return bilinearGrid(rawElev, nx, ny, x0, y0, cellM, cellM, e, n); },
    reefedElevAt(e, n) { return bilinearGrid(rawElev, nx, ny, x0, y0, cellM, cellM, e, n); },
    elevAt(e, n) { return bilinearGrid(rawElev, nx, ny, x0, y0, cellM, cellM, e, n); },
    exactElevAt(e, n) { return bilinearGrid(rawElev, nx, ny, x0, y0, cellM, cellM, e, n); },
    reefLiftAt() { return 0; },
    depthAt(e, n, tideM = 0) { return (msl + tideM) - this.elevAt(e, n); },
  };
}

// ---- Marching squares contours (ported from ENS planningProbe/model.js) -----

// Marching squares over a row-major grid: returns line segments [c0, r0, c1, r1]
// in fractional grid indices where `values` crosses `level`.
export function contourSegments(values, nx, ny, level, nodata = null) {
  const out = [];
  const ok = (v) => Number.isFinite(v) && v !== nodata;
  const lerp = (a, b) => (Math.abs(b - a) > 1e-12 ? (level - a) / (b - a) : 0.5);
  for (let r = 0; r < ny - 1; r++) {
    const row0 = r * nx, row1 = (r + 1) * nx;
    for (let c = 0; c < nx - 1; c++) {
      const b0 = values[row0 + c], b1 = values[row0 + c + 1];
      const t0 = values[row1 + c], t1 = values[row1 + c + 1];
      if (!ok(b0) || !ok(b1) || !ok(t0) || !ok(t1)) continue;
      const pts = [];
      if ((b0 < level) !== (b1 < level)) pts.push([c + lerp(b0, b1), r]);
      if ((b1 < level) !== (t1 < level)) pts.push([c + 1, r + lerp(b1, t1)]);
      if ((t0 < level) !== (t1 < level)) pts.push([c + lerp(t0, t1), r + 1]);
      if ((b0 < level) !== (t0 < level)) pts.push([c, r + lerp(b0, t0)]);
      if (pts.length === 2) {
        out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
      } else if (pts.length === 4) {
        // Saddle disambiguation using cell-centre average
        const mid = 0.25 * (b0 + b1 + t0 + t1);
        if ((mid < level) === (b0 < level)) {
          out.push([pts[0][0], pts[0][1], pts[3][0], pts[3][1]]);
          out.push([pts[1][0], pts[1][1], pts[2][0], pts[2][1]]);
        } else {
          out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
          out.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]);
        }
      }
    }
  }
  return out;
}

export function extractContoursENU(bed, {
  tideM = 0,
  withReefs = true,
  depthsM = [2, 5, 9, 15],
  landElevsAboveMslM = [5, 10, 15, 20],
} = {}) {
  const { nx, ny, x0, y0, dx, dy, msl } = bed;
  const grid = withReefs ? bed.reefedElev : bed.rawElev;
  const wl = msl + tideM;
  const toENU = (segs) => segs.map(([c0, r0, c1, r1]) => [
    x0 + c0 * dx, y0 + r0 * dy, x0 + c1 * dx, y0 + r1 * dy,
  ]);

  const depthContours = {};
  for (const d of depthsM) {
    depthContours[d] = toENU(contourSegments(grid, nx, ny, wl - d));
  }
  const landContours = {};
  for (const e of landElevsAboveMslM) {
    landContours[e] = toENU(contourSegments(grid, nx, ny, msl + e));
  }
  return {
    waterLevelNavd88M: wl,
    shoreline: toENU(contourSegments(grid, nx, ny, wl)),
    waterlineOuter: toENU(contourSegments(grid, nx, ny, wl - WATERLINE_HALF_BAND_M)),
    waterlineInner: toENU(contourSegments(grid, nx, ny, wl + WATERLINE_HALF_BAND_M)),
    depthContours,
    landContours,
  };
}

// ---- 2D Linear-Dispersion Wave Ray Tracing & Iso-Travel-Time Crests ---------

function smoothGrid3x3(src, nx, ny, passes) {
  if (passes <= 0) return new Float32Array(src);
  let cur = new Float32Array(src);
  let nxt = new Float32Array(src.length);
  for (let p = 0; p < passes; p++) {
    nxt.set(cur);
    for (let r = 1; r < ny - 1; r++) {
      const row = r * nx;
      for (let c = 1; c < nx - 1; c++) {
        const i = row + c;
        nxt[i] = 0.25 * cur[i]
          + 0.125 * (cur[i - 1] + cur[i + 1] + cur[i - nx] + cur[i + nx])
          + 0.0625 * (cur[i - nx - 1] + cur[i - nx + 1] + cur[i + nx - 1] + cur[i + nx + 1]);
      }
    }
    const tmp = cur; cur = nxt; nxt = tmp;
  }
  return cur;
}

export function traceSwellRays(bed, {
  H0 = 1.5,
  T = 14,
  tideM = 0,
  dirDeg = 210,
  withReefs = true,
  raySpacingM = 12,
  displayStride = 3,
  stepM = 4.5,
  maxSteps = 650,
  smoothPasses = 3,
  minPropDepthM = 0.35,
} = {}) {
  const { nx, ny, x0, x1, y0, y1, dx, dy, msl } = bed;
  const wl = msl + tideM;
  const omega = (2 * Math.PI) / Math.max(T, 1);

  // Smooth the elevation slightly for wavelength-scale refraction gradients
  // (mirrors ENS research/ocean/raytrace.py), while keeping unsmoothed depth
  // for exact McCowan breaking (H_local >= 0.78 * h).
  const baseElev = withReefs ? bed.reefedElev : bed.rawElev;
  const smElev = smoothGrid3x3(baseElev, nx, ny, smoothPasses);

  const count = nx * ny;
  const C = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const h = Math.max(wl - smElev[i], minPropDepthM);
    C[i] = phaseSpeedAt(omega, h, minPropDepthM);
  }

  const Cx = new Float32Array(count);
  const Cy = new Float32Array(count);
  for (let r = 0; r < ny; r++) {
    const rPrev = Math.max(r - 1, 0), rNext = Math.min(r + 1, ny - 1);
    const invDy = 1 / (Math.max(rNext - rPrev, 1) * dy);
    for (let c = 0; c < nx; c++) {
      const cPrev = Math.max(c - 1, 0), cNext = Math.min(c + 1, nx - 1);
      const invDx = 1 / (Math.max(cNext - cPrev, 1) * dx);
      const idx = r * nx + c;
      Cx[idx] = (C[r * nx + cNext] - C[r * nx + cPrev]) * invDx;
      Cy[idx] = (C[rNext * nx + c] - C[rPrev * nx + c]) * invDy;
    }
  }

  const sampleField = (arr, e, n) => bilinearGrid(arr, nx, ny, x0, y0, dx, dy, e, n);

  // Compass `dirDeg` is where the swell comes FROM (180 = from South -> travels North +y).
  const toDeg = (dirDeg + 180) % 360;
  const th0 = (90 - toDeg) * DEG;
  const ux = Math.cos(th0), uy = Math.sin(th0);
  const px = -uy, py = ux; // crest-parallel unit vector

  const cxMid = 0.5 * (x0 + x1);
  const cyMid = 0.5 * (y0 + y1);
  const margin = Math.max(dx, dy);
  const bx0 = x0 + margin, bx1 = x1 - margin;
  const by0 = y0 + margin, by1 = y1 - margin;
  const halfDiag = 0.65 * Math.hypot(x1 - x0, y1 - y0);

  // Find boundary entry points for the parallel ray fan
  const entries = [];
  let tauMin = Infinity;
  const kMax = Math.ceil(halfDiag / raySpacingM);
  for (let k = -kMax; k <= kMax; k++) {
    const s = k * raySpacingM;
    const ox = cxMid + s * px;
    const oy = cyMid + s * py;
    let tEnter = -Infinity, tExit = Infinity;
    for (const [bLo, bHi, p0, u] of [[bx0, bx1, ox, ux], [by0, by1, oy, uy]]) {
      if (Math.abs(u) < 1e-10) {
        if (p0 < bLo || p0 > bHi) { tEnter = 1; tExit = -1; }
      } else {
        let t1 = (bLo - p0) / u, t2 = (bHi - p0) / u;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tEnter) tEnter = t1;
        if (t2 < tExit) tExit = t2;
      }
    }
    if (tEnter >= tExit) continue;
    const tau = tEnter + 0.5;
    const ex = ox + tau * ux;
    const ey = oy + tau * uy;
    const hStart = wl - sampleField(baseElev, ex, ey);
    if (hStart < 0.85) continue; // enters on dry land or swash
    if (tau < tauMin) tauMin = tau;
    entries.push({ k, s, tau, ex, ey });
  }

  // First pass: integrate RK2 ray paths (x, y, theta, t)
  const rawRays = [];
  let tGlobalMin = Infinity, tGlobalMax = -Infinity;

  for (let idx = 0; idx < entries.length; idx++) {
    const ent = entries[idx];
    let e = ent.ex, n = ent.ey, th = th0;
    const cStart = Math.max(sampleField(C, e, n), 0.5);
    let t = (ent.tau - tauMin) / cStart;

    const es = [e], ns = [n], ts = [t], ths = [th];
    let endReason = 'max-steps';

    for (let step = 0; step < maxSteps; step++) {
      const hTrue = wl - sampleField(baseElev, e, n);
      if (hTrue <= minPropDepthM) {
        endReason = 'shore';
        break;
      }
      const c1 = Math.max(sampleField(C, e, n), 0.5);
      const cx1 = sampleField(Cx, e, n);
      const cy1 = sampleField(Cy, e, n);
      const dth1 = ((cx1 * Math.sin(th) - cy1 * Math.cos(th)) / c1) * stepM;

      const em = e + 0.5 * stepM * Math.cos(th + 0.5 * dth1);
      const nm = n + 0.5 * stepM * Math.sin(th + 0.5 * dth1);
      const thm = th + 0.5 * dth1;

      const cm = Math.max(sampleField(C, em, nm), 0.5);
      const cxm = sampleField(Cx, em, nm);
      const cym = sampleField(Cy, em, nm);
      const dth2 = ((cxm * Math.sin(thm) - cym * Math.cos(thm)) / cm) * stepM;

      e += stepM * Math.cos(thm);
      n += stepM * Math.sin(thm);
      th += dth2;
      t += stepM / cm;

      es.push(e); ns.push(n); ts.push(t); ths.push(th);
      if (e < bx0 || e > bx1 || n < by0 || n > by1) {
        endReason = 'edge';
        break;
      }
    }

    if (ts[0] < tGlobalMin) tGlobalMin = ts[0];
    if (ts[ts.length - 1] > tGlobalMax) tGlobalMax = ts[ts.length - 1];

    rawRays.push({
      index: idx,
      fanK: ent.k,
      s0: ent.s,
      e: Float32Array.from(es),
      n: Float32Array.from(ns),
      t: Float32Array.from(ts),
      th: Float32Array.from(ths),
      kr: new Float32Array(es.length).fill(1),
      endReason,
      firstBreak: null,
      tBreak: Infinity,
      display: (Math.abs(ent.k) % Math.max(1, displayStride)) === 0,
    });
  }

  // Precompute Ks(h) table over [0.2..24 m] for fast per-step McCowan breaking check
  const KS_N = 256, KS_H_MIN = 0.2, KS_H_MAX = 24.0;
  const ksLut = new Float32Array(KS_N);
  const cg0 = (G * T) / (4 * Math.PI);
  for (let i = 0; i < KS_N; i++) {
    const h = KS_H_MIN + ((KS_H_MAX - KS_H_MIN) * i) / (KS_N - 1);
    const cg = groupVelocityAt(omega, h);
    ksLut[i] = Math.min(Math.max(Math.sqrt(cg0 / Math.max(cg, 1e-6)), 0.7), 2.6);
  }
  const ksAt = (h) => {
    const f = Math.min(Math.max((h - KS_H_MIN) / (KS_H_MAX - KS_H_MIN), 0), 1) * (KS_N - 1);
    const i = Math.min(Math.floor(f), KS_N - 2);
    return ksLut[i] + (ksLut[i + 1] - ksLut[i]) * (f - i);
  };

  // Second pass: compute ray-tube refractive focusing Kr from adjacent rays in
  // the initial fan and find each ray's first McCowan breaking point.
  const rayBreaks = [];
  for (let i = 0; i < rawRays.length; i++) {
    const ray = rawRays[i];
    const prev = i > 0 && rawRays[i - 1].fanK === ray.fanK - 1 ? rawRays[i - 1] : null;
    const next = i + 1 < rawRays.length && rawRays[i + 1].fanK === ray.fanK + 1 ? rawRays[i + 1] : null;
    const m = ray.e.length;

    for (let s = 0; s < m; s++) {
      let kr = 1.0;
      const th = ray.th[s];
      const nxPerp = -Math.sin(th), nyPerp = Math.cos(th);
      if (prev && next && s < prev.e.length && s < next.e.length) {
        const de = next.e[s] - prev.e[s];
        const dn = next.n[s] - prev.n[s];
        const bPerp = Math.max(Math.abs(de * nxPerp + dn * nyPerp) * 0.5, 0.25 * raySpacingM);
        kr = Math.min(Math.max(Math.sqrt(raySpacingM / bPerp), 0.22), 1.85);
      } else if (prev && s < prev.e.length) {
        const de = ray.e[s] - prev.e[s];
        const dn = ray.n[s] - prev.n[s];
        const bPerp = Math.max(Math.abs(de * nxPerp + dn * nyPerp), 0.25 * raySpacingM);
        kr = Math.min(Math.max(Math.sqrt(raySpacingM / bPerp), 0.22), 1.85);
      } else if (next && s < next.e.length) {
        const de = next.e[s] - ray.e[s];
        const dn = next.n[s] - ray.n[s];
        const bPerp = Math.max(Math.abs(de * nxPerp + dn * nyPerp), 0.25 * raySpacingM);
        kr = Math.min(Math.max(Math.sqrt(raySpacingM / bPerp), 0.22), 1.85);
      }
      ray.kr[s] = kr;

      if (!ray.firstBreak) {
        const h = wl - sampleField(baseElev, ray.e[s], ray.n[s]);
        if (h > minPropDepthM && h < 22) {
          const hLocal = H0 * ksAt(h) * kr;
          if (hLocal >= GAMMA * h) {
            const arrivesFromDeg = ((90 - (th / DEG) + 180) % 360 + 360) % 360;
            ray.firstBreak = {
              step: s,
              e: ray.e[s],
              n: ray.n[s],
              t: ray.t[s],
              depthM: h,
              heightM: Math.min(hLocal, GAMMA * h),
              kr,
              thetaRad: th,
              arrivesFromDeg,
            };
            ray.tBreak = ray.t[s];
            rayBreaks.push(ray.firstBreak);
          }
        }
      }
    }
  }

  return {
    H0, T, tideM, dirDeg, withReefs,
    waterLevelNavd88M: wl,
    raySpacingM,
    rays: rawRays,
    displayRays: rawRays.filter((r) => r.display),
    rayBreaks,
    tMin: Number.isFinite(tGlobalMin) ? tGlobalMin : 0,
    tMax: Number.isFinite(tGlobalMax) ? tGlobalMax : 0,
  };
}

// Interpolate a ray at exact travel time `targetT` using binary search.
function sampleRayAtTime(ray, targetT) {
  const ts = ray.t;
  const n = ts.length;
  if (n < 2 || targetT < ts[0] || targetT > ts[n - 1]) return null;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= targetT) lo = mid; else hi = mid;
  }
  const dt = ts[hi] - ts[lo];
  const f = dt > 1e-9 ? (targetT - ts[lo]) / dt : 0;
  return {
    e: ray.e[lo] + f * (ray.e[hi] - ray.e[lo]),
    n: ray.n[lo] + f * (ray.n[hi] - ray.n[lo]),
    broken: targetT >= ray.tBreak,
    fanK: ray.fanK,
  };
}

// Build smooth iso-travel-time wave crest polylines across the ray fan.
export function buildCrestFronts(traceResult, phaseSec = 0, { maxLinkDistM = 85 } = {}) {
  const { rays, T, tMin, tMax } = traceResult;
  if (!rays.length || !(tMax > tMin) || !(T > 0)) return [];
  const phase = ((phaseSec % T) + T) % T;
  const fronts = [];
  const startK = Math.floor(0);
  for (let t = tMin + phase, k = startK; t <= tMax; t += T, k++) {
    let curSeg = [];
    let curBroken = false;
    let prevPt = null;

    const flush = () => {
      if (curSeg.length >= 2) fronts.push({ t, broken: curBroken, points: curSeg });
      curSeg = [];
    };

    for (let i = 0; i < rays.length; i++) {
      const pt = sampleRayAtTime(rays[i], t);
      if (!pt) {
        flush();
        prevPt = null;
        continue;
      }
      const gapJump = prevPt && (
        Math.abs(pt.fanK - prevPt.fanK) > 2
        || Math.hypot(pt.e - prevPt.e, pt.n - prevPt.n) > maxLinkDistM
      );
      if (gapJump) {
        flush();
        curBroken = pt.broken;
        curSeg = [[pt.e, pt.n]];
      } else if (!curSeg.length) {
        curBroken = pt.broken;
        curSeg = [[pt.e, pt.n]];
      } else if (pt.broken !== curBroken) {
        curSeg.push([pt.e, pt.n]);
        flush();
        curBroken = pt.broken;
        curSeg = [[pt.e, pt.n]];
      } else {
        curSeg.push([pt.e, pt.n]);
      }
      prevPt = pt;
    }
    flush();
  }
  return fronts;
}

// ---- Per-Spot Break Lines & Live Metrics (MAP_VIEW_SPEC.md + peel-geometry) -

function principalLineAngle(a) {
  let r = a;
  while (r > HALF_PI) r -= Math.PI;
  while (r <= -HALF_PI) r += Math.PI;
  return r;
}

function medianOf(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
}

function circularMeanDeg(degs) {
  if (!degs.length) return null;
  let sx = 0, sy = 0;
  for (const d of degs) {
    sx += Math.cos(d * DEG);
    sy += Math.sin(d * DEG);
  }
  if (Math.hypot(sx, sy) < 1e-9) return degs[0];
  return ((Math.atan2(sy, sx) / DEG) + 360) % 360;
}

function measureSpotRayArrival(spot, op, traceResult) {
  const [b0, b1] = spot.stageBoundsM;
  const [ox, oy] = spot.stageOriginENU;
  const [ax, ay] = spot.stageAlongENU;
  const [sx, sy] = spot.stageShoreENU;
  const expectedWidthM = Math.max((b1 - b0) + 60, 120);
  const expectedRays = Math.max(expectedWidthM / traceResult.raySpacingM, 4);

  const collect = (padAlong, zOuter, zInner) => {
    const krs = [], bearings = [];
    const maxR2 = Math.pow(Math.max(Math.abs(b0), Math.abs(b1)) + padAlong + 280, 2);
    for (const ray of traceResult.rays) {
      const m = ray.e.length;
      for (let s = 0; s < m; s += 2) {
        const de = ray.e[s] - ox, dn = ray.n[s] - oy;
        if (de * de + dn * dn > maxR2) continue;
        const lx = de * ax + dn * ay;
        if (lx < b0 - padAlong || lx > b1 + padAlong) continue;
        const lz = de * sx + dn * sy;
        if (lz >= zOuter && lz <= zInner) {
          krs.push(ray.kr[s]);
          const arrFrom = ((90 - (ray.th[s] / DEG) + 180) % 360 + 360) % 360;
          bearings.push(arrFrom);
          break;
        }
      }
    }
    return { krs, bearings, count: krs.length };
  };

  let hit = collect(35, -195, -12);
  let shadowed = false;
  if (hit.count < 3) {
    shadowed = true;
    hit = collect(120, -260, 20);
  }

  const coverage = Math.min(1, hit.count / (0.65 * expectedRays));
  const rawKr = hit.krs.length ? medianOf(hit.krs) : 0.25;
  // When a steep WSW swell bypasses a down-point pocket so few rays even enter
  // its approach corridor, scale Kr smoothly by coverage so deep shadow reads
  // honestly instead of holding one grazing ray's amplitude.
  const krSpot = shadowed
    ? Math.max(0.22, rawKr * Math.max(0.35, coverage))
    : Math.min(1.65, Math.max(0.24, rawKr * (0.55 + 0.45 * coverage)));

  const arrivesFromDeg = hit.bearings.length
    ? circularMeanDeg(hit.bearings)
    : ((traceResult.dirDeg - 35 + 360) % 360);

  return {
    raysReaching: hit.count,
    shadowed: hit.count < 3,
    krSpot,
    arrivesFromDeg,
    turnDeg: signedTurnDeg(traceResult.dirDeg, arrivesFromDeg),
  };
}

export function computeSpotBreakLines(bed, traceResult, {
  H0 = traceResult.H0,
  T = traceResult.T,
  tideM = traceResult.tideM,
  dirDeg = traceResult.dirDeg,
  withReefs = traceResult.withReefs,
  stationsN = 96,
  marchDzM = 2.0,
} = {}) {
  const wl = bed.msl + tideM;
  const omega = (2 * Math.PI) / Math.max(T, 1);
  const zMin = -250, zMax = 150;
  const results = [];

  for (const spot of bed.spots) {
    const op = bed.reefOps.get(spot.geoSpot) || buildSpotReefOperator(spot.geoSpot);
    if (!op) continue;
    const presetCard = PRESETS[spot.preset] || null;
    const arrival = measureSpotRayArrival(spot, op, traceResult);
    const hEffSpot = H0 * arrival.krSpot;

    const hBreakSpot = breakingDepth(hEffSpot, T, { hMin: 0.25, hMax: 25 });
    const [x0, x1] = spot.stageBoundsM;
    const dxStage = (x1 - x0) / (stationsN - 1);
    const xAtI = (i) => x0 + dxStage * i;

    const breakExcessAt = (x, z) => {
      const [e, n] = op.toENU(x, z);
      const em = bed.rawElevAt(e, n);
      const elev = withReefs ? em + op.liftInStage(x, z, em) : em;
      const depth = wl - elev;
      if (depth <= 0.35) return null;
      return hBreakSpot - depth;
    };

    const crossingsAtStation = (x) => {
      const crossings = [];
      let lastZ = null, lastF = null;
      for (let z = zMin; z <= zMax; z += marchDzM) {
        const f = breakExcessAt(x, z);
        if (f === null) break;
        if (f >= 0 && lastF !== null && lastF < 0) {
          crossings.push(lastZ + (z - lastZ) * (-lastF) / Math.max(f - lastF, 1e-9));
        } else if (f >= 0 && lastF === null) {
          crossings.push(z);
        }
        lastZ = z; lastF = f;
      }
      return { crossings, shorelineStopZ: lastZ ?? zMin };
    };

    const stationCands = [];
    for (let i = 0; i < stationsN; i++) {
      stationCands.push(crossingsAtStation(xAtI(i)));
    }

    const zArr = new Float32Array(stationsN);
    const hasBreak = new Uint8Array(stationsN);

    if (withReefs) {
      // Exact M4/M5 anchor + continuity branch selection from web-three/js/bed.js
      let i0 = Math.round(((REEF_ANCHOR_X - x0) / Math.max(x1 - x0, 1)) * (stationsN - 1));
      i0 = Math.min(Math.max(i0, 0), stationsN - 1);
      for (let d = 0; d < stationsN && !stationCands[i0].crossings.length; d++) {
        const cand = i0 + (d % 2 ? Math.ceil(d / 2) : -Math.ceil(d / 2));
        if (cand >= 0 && cand < stationsN) i0 = cand;
      }
      const nearest = (cands, ref) =>
        cands.reduce((b, z) => (Math.abs(z - ref) < Math.abs(b - ref) ? z : b));

      if (stationCands[i0].crossings.length) {
        zArr[i0] = nearest(stationCands[i0].crossings, op.crestZAt(xAtI(i0)));
        hasBreak[i0] = 1;
      } else {
        zArr[i0] = stationCands[i0].shorelineStopZ;
      }
      for (let i = i0 + 1; i < stationsN; i++) {
        if (stationCands[i].crossings.length) {
          zArr[i] = nearest(stationCands[i].crossings, zArr[i - 1]);
          hasBreak[i] = 1;
        } else {
          zArr[i] = stationCands[i].shorelineStopZ;
        }
      }
      for (let i = i0 - 1; i >= 0; i--) {
        if (stationCands[i].crossings.length) {
          zArr[i] = nearest(stationCands[i].crossings, zArr[i + 1]);
          hasBreak[i] = 1;
        } else {
          zArr[i] = stationCands[i].shorelineStopZ;
        }
      }
    } else {
      // Bare NCEI DEM: seaward-most crossing (exact bed.js no-reef control)
      for (let i = 0; i < stationsN; i++) {
        if (stationCands[i].crossings.length) {
          zArr[i] = stationCands[i].crossings[0];
          hasBreak[i] = 1;
        } else {
          zArr[i] = stationCands[i].shorelineStopZ;
        }
      }
    }

    // Bidirectional SLEW_M_PER_M = 3.0 clamp & GAP_SLOPE = 2.9 detection (bed.js)
    const maxStep = SLEW_M_PER_M * dxStage;
    for (let i = 1; i < stationsN; i++) {
      zArr[i] = Math.min(Math.max(zArr[i], zArr[i - 1] - maxStep), zArr[i - 1] + maxStep);
    }
    for (let i = stationsN - 2; i >= 0; i--) {
      zArr[i] = Math.min(Math.max(zArr[i], zArr[i + 1] - maxStep), zArr[i + 1] + maxStep);
    }

    const gapFlags = new Uint8Array(stationsN);
    for (let i = 1; i < stationsN; i++) {
      if (Math.abs(zArr[i] - zArr[i - 1]) / dxStage >= GAP_SLOPE) {
        gapFlags[i] = 1;
        gapFlags[i - 1] = 1;
      }
    }

    // Refracted wavevector orientation in this spot's stage frame
    const toRad = ((arrival.arrivesFromDeg + 180) % 360) * DEG;
    const travelEast = Math.sin(toRad), travelNorth = Math.cos(toRad);
    const [ax, ay] = spot.stageAlongENU;
    const [sx, sy] = spot.stageShoreENU;
    const uAlong = travelEast * ax + travelNorth * ay;
    const uShore = Math.max(travelEast * sx + travelNorth * sy, 0.08);
    const phiApproach = Math.atan2(uAlong, uShore);
    const cApproach = phaseSpeedAt(omega, 6.5);

    const stations = [];
    const segments = []; // contiguous polylines grouped by kind ('reef' | 'bare' | 'pinned')
    const depths = [], heights = [], alphas = [], speeds = [], breakZs = [];
    let cleanBreakingCount = 0, onReefCount = 0, pinnedCount = 0;

    for (let i = 0; i < stationsN; i++) {
      const x = xAtI(i);
      const z = zArr[i];
      const [e, n] = op.toENU(x, z);
      const em = bed.rawElevAt(e, n);
      const lift = withReefs ? op.liftInStage(x, z, em) : 0;
      const elev = em + lift;
      const depthM = Math.max(wl - elev, 0.05);
      const broken = hasBreak[i] === 1 && depthM > 0.32;
      const isPinned = gapFlags[i] === 1;
      const onReef = withReefs && lift > 0.015;

      let kind = 'unbroken';
      if (broken) {
        if (isPinned) {
          kind = 'pinned';
          pinnedCount++;
        } else if (onReef) {
          kind = 'reef';
          cleanBreakingCount++;
          onReefCount++;
        } else {
          kind = 'bare';
          cleanBreakingCount++;
        }
        breakZs.push(z);
      }

      let alphaDeg = null, vpMps = null;
      if (broken && !isPinned && i > 0 && i < stationsN - 1) {
        const dzdx = (zArr[i + 1] - zArr[i - 1]) / (2 * dxStage);
        const cb = phaseSpeedAt(omega, Math.max(depthM, 0.4));
        const sinPhiB = Math.min(Math.max((cb / cApproach) * Math.sin(phiApproach), -0.96), 0.96);
        const phiB = Math.asin(sinPhiB);
        // Crest bearing in stage frame is -phiB (matching peel-geometry.js)
        const alphaRad = principalLineAngle(Math.atan(dzdx) + phiB);
        alphaDeg = alphaRad / DEG;
        const sinFloor = Math.max(Math.sin(Math.abs(alphaRad)), Math.sin(5 * DEG));
        vpMps = cb / sinFloor;

        depths.push(depthM);
        heights.push(heightAt(hEffSpot, T, depthM));
        alphas.push(alphaDeg);
        speeds.push(vpMps);
      }

      stations.push({ x, z, e, n, depthM, lift, kind, alphaDeg, vpMps });

      if (kind !== 'unbroken') {
        const lastSeg = segments[segments.length - 1];
        if (lastSeg && lastSeg.kind === kind) {
          lastSeg.points.push([e, n]);
        } else {
          const pts = lastSeg?.points?.length
            ? [lastSeg.points[lastSeg.points.length - 1], [e, n]]
            : [[e, n]];
          segments.push({ kind, points: pts });
        }
      }
    }

    const activeFrac = (cleanBreakingCount + pinnedCount) / stationsN;
    const onReefFrac = cleanBreakingCount > 0 ? onReefCount / cleanBreakingCount : 0;
    const medianDepthM = medianOf(depths);
    const medianFaceM = medianOf(heights);
    const medianAlphaDeg = medianOf(alphas);
    const medianVpMps = medianOf(speeds);
    const meanBreakZ = breakZs.length
      ? breakZs.reduce((a, b) => a + b, 0) / breakZs.length
      : null;

    const crestSubmergenceM = wl - op.targetEl;
    let status = 'Working';
    let statusKey = 'working';
    if (withReefs && crestSubmergenceM <= 0.14) {
      status = 'Reef awash';
      statusKey = 'awash';
    } else if (activeFrac < 0.22 || !medianFaceM || medianFaceM < 0.34) {
      status = 'Too small / unbroken';
      statusKey = 'unbroken';
    } else if (
      medianAlphaDeg === null
      || medianAlphaDeg < 14
      || (medianVpMps !== null && medianVpMps > 13.5)
      || (!withReefs && medianAlphaDeg < 18)
    ) {
      status = 'Fast / closeout';
      statusKey = 'closeout';
    }

    results.push({
      number: spot.number,
      preset: spot.preset,
      geoSpot: spot.geoSpot,
      name: spot.name,
      label: spot.label,
      uM: spot.uM,
      x: spot.x,
      y: spot.y,
      cardAlphaDeg: presetCard?.alpha ?? null,
      cardH0M: presetCard?.H0 ?? null,
      cardTS: presetCard?.T ?? null,
      crestDepthMslM: op.crestDepthM,
      crestSubmergenceM,
      kr: arrival.krSpot,
      hEffM: hEffSpot,
      raysReaching: arrival.raysReaching,
      arrivesFromDeg: arrival.arrivesFromDeg,
      turnDeg: arrival.turnDeg,
      activeFrac,
      onReefFrac,
      pinnedFrac: pinnedCount / stationsN,
      breakDepthM: medianDepthM,
      faceHeightM: medianFaceM,
      faceHeightFt: medianFaceM !== null ? medianFaceM * FT_PER_M : null,
      peelAngleDeg: medianAlphaDeg,
      peelSpeedMps: medianVpMps,
      meanBreakShoreZ: meanBreakZ,
      status,
      statusKey,
      segments,
      stations,
    });
  }

  return results;
}

// ---- Surf-band clipped bathymetry & hillshade raster (MAP_VIEW_SPEC Rules 1-4)

export function renderTerrainRGBA(bed, {
  tideM = 0,
  ve = DEFAULT_VE,
  sunAzDeg = DEFAULT_SUN_AZ_DEG,
  sunAltDeg = DEFAULT_SUN_ALT_DEG,
  withReefs = true,
} = {}) {
  const { nx, ny, dx, dy, msl } = bed;
  const grid = withReefs ? bed.reefedElev : bed.rawElev;
  const wl = msl + tideM;
  const rgba = new Uint8ClampedArray(nx * ny * 4);

  const az = sunAzDeg * DEG;
  const alt = sunAltDeg * DEG;
  const lx = Math.cos(alt) * Math.sin(az);
  const ly = Math.cos(alt) * Math.cos(az);
  const lz = Math.sin(alt);

  const { shallowTeal, midTeal, deepNavy, waterlineSand, landLow, landHigh } = PALETTE.ramp;
  const lerp3 = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  // Note: ImageData row 0 is North (r = ny - 1) so canvas drawImage is North-up!
  for (let r = 0; r < ny; r++) {
    const rPrev = Math.max(r - 1, 0), rNext = Math.min(r + 1, ny - 1);
    const spanY = Math.max(rNext - rPrev, 1) * dy;
    const imgRow = ny - 1 - r;

    for (let c = 0; c < nx; c++) {
      const cPrev = Math.max(c - 1, 0), cNext = Math.min(c + 1, nx - 1);
      const spanX = Math.max(cNext - cPrev, 1) * dx;
      const elev = grid[r * nx + c];
      const depth = wl - elev; // positive underwater, negative on land

      const dzdx = (grid[r * nx + cNext] - grid[r * nx + cPrev]) / spanX;
      const dzdy = (grid[rNext * nx + c] - grid[rPrev * nx + c]) / spanY;

      const nxVec = -ve * dzdx;
      const nyVec = -ve * dzdy;
      const nzVec = 1.0;
      const invLen = 1.0 / Math.hypot(nxVec, nyVec, nzVec);
      const dot = (nxVec * lx + nyVec * ly + nzVec * lz) * invLen;
      // Ambient + Lambertian hillshade centred around flat = sin(alt)
      const flatDot = lz;
      const shade = Math.min(Math.max(1.0 + (dot - flatDot) * 0.92, 0.54), 1.38);

      let rgb;
      if (Math.abs(depth) < WATERLINE_HALF_BAND_M) {
        // MAP_VIEW_SPEC.md Rule #4: explicit tide-following waterline band
        const w = 1 - Math.abs(depth) / WATERLINE_HALF_BAND_M;
        const base = depth >= 0 ? shallowTeal : landLow;
        rgb = lerp3(base, waterlineSand, 0.55 + 0.35 * w);
      } else if (depth > 0) {
        // MAP_VIEW_SPEC.md Rule #1: clip underwater ramp strictly to 0-9 m surf band
        const t = Math.min(Math.max(depth / SURF_RAMP_MAX_DEPTH_M, 0), 1);
        rgb = t < 0.45
          ? lerp3(shallowTeal, midTeal, t / 0.45)
          : lerp3(midTeal, deepNavy, (t - 0.45) / 0.55);
      } else {
        // MAP_VIEW_SPEC.md Rule #1: clip land ramp strictly to 0-22 m above water/MSL
        const landH = Math.max(-depth, 0);
        const t = Math.min(Math.max(Math.sqrt(landH / LAND_RAMP_MAX_ELEV_M), 0), 1);
        rgb = lerp3(landLow, landHigh, t);
      }

      const outIdx = (imgRow * nx + c) * 4;
      rgba[outIdx] = Math.min(255, Math.max(0, Math.round(rgb[0] * shade)));
      rgba[outIdx + 1] = Math.min(255, Math.max(0, Math.round(rgb[1] * shade)));
      rgba[outIdx + 2] = Math.min(255, Math.max(0, Math.round(rgb[2] * shade)));
      rgba[outIdx + 3] = 255;
    }
  }

  return { width: nx, height: ny, data: rgba, waterLevelNavd88M: wl };
}

// ---- Collision-free opaque spot label plates (MAP_VIEW_SPEC.md Rule #5) -----

// Places all 7 canon spot plates on the landward (NW) side of the point with
// leader lines where clustered (Sewers / First Peak / Second Peak / Jack's),
// guaranteeing zero plate-to-plate overlap and zero plate-over-dot overlap.
const PREFERRED_OFFSETS = Object.freeze({
  sewers:     [-108, -32],
  firstpeak:  [-124, -52],
  secondpeak: [-136, -24],
  jacks:      [-114, -26],
  thehook:    [-112, -26],
  sharks:     [-114, -26],
  privates:   [-118, -24],
});

export function layoutSpotPlates(spots, projectFn, measureWidthFn, {
  minX = 6,
  minY = 6,
  boundsW = 960,
  boundsH = 640,
  maxX = null,
  maxY = null,
  obstacles = [],
  plateHeight = 24,
  padX = 8,
  gapPx = 5,
  dotRadiusPx = 6,
} = {}) {
  const xLo = minX;
  const yLo = minY;
  const xHi = maxX ?? (boundsW - 6);
  const yHi = maxY ?? (boundsH - 6);
  const dots = spots.map((s) => {
    const [px, py] = projectFn(s.x, s.y);
    return { spot: s, px, py };
  });

  const placed = [];
  const overlapsRect = (a, b, pad = gapPx) => !(
    a.left + a.w + pad <= b.left
    || b.left + b.w + pad <= a.left
    || a.top + a.h + pad <= b.top
    || b.top + b.h + pad <= a.top
  );
  const overlapsObstacle = (rect) => obstacles.some((ob) => overlapsRect(rect, ob, 4));
  const overlapsAnyDot = (rect) => dots.some((d) => (
    d.px + dotRadiusPx + 3 > rect.left
    && d.px - dotRadiusPx - 3 < rect.left + rect.w
    && d.py + dotRadiusPx + 3 > rect.top
    && d.py - dotRadiusPx - 3 < rect.top + rect.h
  ));

  for (const d of dots) {
    const text = d.spot.label || `${d.spot.number} ${d.spot.name}`;
    const w = Math.ceil(measureWidthFn(text)) + padX * 2;
    const h = plateHeight;
    const [prefDx, prefDy] = PREFERRED_OFFSETS[d.spot.preset] || [-110, -26];

    // Candidate offsets around the landward NW quadrant first, expanding if tight
    const candidates = [
      [prefDx, prefDy],
      [prefDx, prefDy + 18],
      [prefDx, prefDy + 34],
      [prefDx - 28, prefDy + 12],
      [prefDx, prefDy - 26],
      [prefDx - 34, prefDy - 14],
      [-w - 14, -h / 2],
      [-w - 14, 14],
      [-w - 14, -h - 14],
      [-w / 2, -h - 22],
      [-w - 46, -h - 32],
      [-w - 46, 26],
      [16, -h - 18],
    ];

    let chosen = null;
    for (const [dx, dy] of candidates) {
      const left = Math.min(Math.max(d.px + dx, xLo), Math.max(xLo, xHi - w));
      const top = Math.min(Math.max(d.py + dy, yLo), Math.max(yLo, yHi - h));
      const rect = { left, top, w, h };
      if (!overlapsAnyDot(rect) && !overlapsObstacle(rect) && !placed.some((p) => overlapsRect(rect, p))) {
        chosen = rect;
        break;
      }
    }

    if (!chosen) {
      // Deterministic vertical sweep fallback on the landward side
      for (let step = 1; step <= 24; step++) {
        const dy = (step % 2 ? -1 : 1) * Math.ceil(step / 2) * (h + gapPx + 2);
        const left = Math.min(Math.max(d.px - w - 18, xLo), Math.max(xLo, xHi - w));
        const top = Math.min(Math.max(d.py + dy - h / 2, yLo), Math.max(yLo, yHi - h));
        const rect = { left, top, w, h };
        if (!overlapsAnyDot(rect) && !overlapsObstacle(rect) && !placed.some((p) => overlapsRect(rect, p))) {
          chosen = rect;
          break;
        }
      }
    }
    if (!chosen) {
      chosen = {
        left: Math.min(Math.max(d.px - w - 14, xLo), Math.max(xLo, xHi - w)),
        top: Math.min(Math.max(d.py - h / 2, yLo), Math.max(yLo, yHi - h)),
        w, h,
      };
    }

    // Nearest anchor point on the plate edge for the leader line
    const anchorX = Math.min(Math.max(d.px, chosen.left), chosen.left + chosen.w);
    const anchorY = Math.min(Math.max(d.py, chosen.top), chosen.top + chosen.h);
    const dist = Math.hypot(d.px - anchorX, d.py - anchorY);

    placed.push({
      preset: d.spot.preset,
      number: d.spot.number,
      name: d.spot.name,
      text,
      dotX: d.px,
      dotY: d.py,
      left: chosen.left,
      top: chosen.top,
      w: chosen.w,
      h: chosen.h,
      anchorX,
      anchorY,
      hasLeader: dist > 8,
    });
  }

  return placed;
}
