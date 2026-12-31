// Pure physics + Pleasure Point seabed cutaway model (`bp-ocean-cutaway`).
//
// Zero DOM imports and zero Three.js imports so `node --test` exercises the
// exact functions that `experiments/ocean-cutaway.html` draws.
//
// Combines:
//   1. Exact linear (Airy) wave column kinematics & dynamic pressure ported and
//      extended from El Niño Surfer's `ocean-physics.mjs` (`waveNumber`,
//      `columnCoefficients`, `sampleColumn`, `G = 9.81`, `RHO = 1025`).
//   2. Pure-JS uint16 base64 Pleasure Point NCEI + fitted reef patch decoding
//      matching `web-three/js/bed.js` (`PP_DEPTH_DATA` + `PP_REEF_FIT`) on the
//      Monterey station datum (`MSL_ABOVE_NAVD88 = 0.905 m`).
//   3. Shore-normal Green's-law shoaling (`dispersion.js` `shoaledHeight`),
//      integrated variable-depth phase `psi(z) = integral k(z) dz`, McCowan
//      breaking onset (`H = 0.78 h` -> `zBreak`), and shared-model post-break
//      height retention shoreward of `zBreak`.

import { PP_DEPTH_DATA } from '../data/model/pp_depth_patches.js';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';
import PP_REEF_FIT from '../data/model/pp_reef_fit.json' with { type: 'json' };
import { PRESETS, DEFAULT_PRESET, reefWindowKnots } from './params.js';
import {
  G as DISP_G,
  GAMMA as DISP_GAMMA,
  MIN_PROPAGATING_DEPTH,
  shoaledHeight,
  shelterFactor,
} from '../web-three/js/dispersion.js';
import { tideAt, clampTide } from '../web-three/js/clock.js';

export const G = DISP_G;               // 9.81 m/s^2
export const RHO = 1025;               // kg/m^3, coastal seawater density
export const TAU = Math.PI * 2;
export const GAMMA = DISP_GAMMA;       // 0.78, McCowan depth-limited breaking index

export const MSL_ABOVE_NAVD88 = PP_DEPTH_DATA.mslAboveNavd88M;
export const TIDE_RANGE = PP_DEPTH_DATA.tideRangeM || [-0.862, 0.764];
export const BED_GRID = PP_DEPTH_DATA.grid;
export const BED_UNKNOWN = -999;

// Same intertidal reef ceiling and dry-post shoreline gate as web-three/js/bed.js.
export const REEF_CEIL_EL = -0.5;
export const REEF_CREST_CEIL_EL = MSL_ABOVE_NAVD88 + TIDE_RANGE[0] + 0.1;

// Model-twin of postBreakHeightRetention() in shared/model-glsl.js & model-js.js.
export const BREAK_HEIGHT_ATTEN_PER_L = 0.35;

// Canon Pleasure Point break order from apex (Sewers) down-point to Privates.
export const BREAK_ORDER = Object.freeze([
  'sewers',
  'firstpeak',
  'secondpeak',
  'jacks',
  'thehook',
  'sharks',
  'privates',
]);

// High-contrast UI palette tokens (>= 8:1 WCAG 2.x contrast on all dark surfaces).
export const CUTAWAY_PALETTE = Object.freeze({
  backgrounds: Object.freeze({
    page: '#0b1117',
    panel: '#101820',
    control: '#131d27',
    hud: '#0b1117',
  }),
  foregrounds: Object.freeze({
    foam: '#eef2f3',
    cream: '#e6e4d2',
    muted: '#c4d0d8',
    accent: '#a9ead9',
    amber: '#f2cb86',
  }),
  activeButton: Object.freeze({
    bg: '#bfece0',
    fg: '#091815',
  }),
});

// ---- WCAG 2.x contrast verification helpers ---------------------------------

export function parseHexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function relativeLuminance(hex) {
  const rgb = parseHexRgb(hex);
  if (!rgb) return NaN;
  const lin = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  if (!Number.isFinite(la) || !Number.isFinite(lb)) return NaN;
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// ---- Exact linear dispersion & Airy water-column kinematics -----------------

/**
 * Exact positive root k (rad/m) of linear wave dispersion:
 *   omega^2 = g * k * tanh(k * depth),  omega = 2*pi / period.
 */
export function waveNumber(period, depth) {
  if (!(Number.isFinite(period) && period > 0 && Number.isFinite(depth) && depth > 0)) {
    return NaN;
  }
  const omega = TAU / period;
  const target = omega * omega;
  let lo = 0;
  let hi = Math.max(target / G, omega / Math.sqrt(G * depth)) * 2;
  while (G * hi * Math.tanh(hi * depth) < target) hi *= 2;
  for (let i = 0; i < 64; i++) {
    const mid = 0.5 * (lo + hi);
    if (G * mid * Math.tanh(mid * depth) < target) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Airy reference-column orbital semi-axes, velocity amplitudes, and dynamic +
 * hydrostatic pressures at elevation `y` relative to still water (`y = 0` at
 * still water, `y = -depth` at the local flat seabed).
 */
export function columnCoefficients(height, period, depth, y = -depth) {
  const k = waveNumber(period, depth);
  const omega = TAU / period;
  if (
    !Number.isFinite(k) ||
    !Number.isFinite(height) ||
    !Number.isFinite(y) ||
    height < 0 ||
    y < -depth - 1e-9 ||
    y > 1e-9
  ) {
    return null;
  }
  const yc = Math.min(0, Math.max(-depth, y));
  const a = height / 2;
  const kh = k * depth;
  const atBed = Math.abs(yc + depth) <= 1e-12;
  const ky = atBed ? 0 : k * (yc + depth);

  let coshOverSinh;
  let sinhOverSinh;
  let coshOverCosh;
  if (kh <= 60) {
    const sinhKh = Math.sinh(kh);
    const coshKh = Math.cosh(kh);
    coshOverSinh = Math.cosh(ky) / sinhKh;
    sinhOverSinh = atBed ? 0 : Math.sinh(ky) / sinhKh;
    coshOverCosh = Math.cosh(ky) / coshKh;
  } else {
    // Overflow-safe deep-water evaluation for kh > 60.
    const eKy = Math.exp(k * yc);
    const eNeg2Ky = Math.exp(-2 * ky);
    const eNeg2Kh = Math.exp(-2 * kh);
    coshOverSinh = (eKy * (1 + eNeg2Ky)) / (1 - eNeg2Kh);
    sinhOverSinh = atBed ? 0 : (eKy * (1 - eNeg2Ky)) / (1 - eNeg2Kh);
    coshOverCosh = (eKy * (1 + eNeg2Ky)) / (1 + eNeg2Kh);
  }

  const horizontal = a * coshOverSinh;
  const vertical = atBed ? 0 : a * sinhOverSinh;
  const uAmplitude = horizontal * omega;
  const wAmplitude = vertical * omega;
  const pressureAmplitude = RHO * G * a * coshOverCosh;   // Pa (ENS-compatible)
  const depthBelowSurface = Math.max(0, -yc);
  const hydrostaticPa = RHO * G * depthBelowSurface;

  return {
    k,
    omega,
    height,
    amplitude: a,
    depth,
    y: yc,
    depthBelowSurface,
    horizontal,
    vertical,
    aHoriz: horizontal,
    bVert: vertical,
    uAmplitude,
    wAmplitude,
    peakSpeed: uAmplitude,
    pressureAmplitude,
    pressureAmplitudeKpa: pressureAmplitude / 1000,
    hydrostaticPa,
    hydrostaticKpa: hydrostaticPa / 1000,
  };
}

/**
 * Instantaneous particle displacement `(dz, dy)`, orbital velocity `(u, w)`,
 * speed `|v|`, and dynamic + total gauge pressures at phase `theta = psi - omega*t`
 * for a wave propagating in `+z` (shoreward).
 */
export function sampleColumn(c, theta) {
  if (!c || !Number.isFinite(theta)) return null;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const u = c.uAmplitude * cosT + 0;
  const w = c.wAmplitude * sinT + 0;
  const speed = Math.hypot(u, w);
  const pressure = c.pressureAmplitude * cosT + 0;        // Pa
  const dynamicPressureKpa = pressure / 1000 + 0;
  const hydrostaticPressureKpa = c.hydrostaticKpa + 0;
  return {
    u,
    w,
    speed,
    peakSpeed: c.peakSpeed,
    pressure,
    dynamicPressureKpa,
    hydrostaticPressureKpa,
    totalGaugePressureKpa: hydrostaticPressureKpa + dynamicPressureKpa,
    dz: -c.horizontal * sinT + 0,
    dy: c.vertical * cosT + 0,
  };
}

/**
 * Evaluates linear orbital coefficients at the three canonical test depths:
 * surface (`y = 0`), mid-water (`y = -0.5 * depth`), and seabed (`y = -depth`).
 */
export function threeDepthComparison(height, period, depth) {
  return {
    surface: columnCoefficients(height, period, depth, 0),
    mid: columnCoefficients(height, period, depth, -0.5 * depth),
    bed: columnCoefficients(height, period, depth, -depth),
  };
}

// ---- Pure-JS Pleasure Point NCEI + fitted reef decoder ----------------------
// Exact THREE-free mirror of web-three/js/bed.js compositeU16 / elevGrid /
// bedElevBlended so Node tests and standalone figures read the identical seabed.

const REEF_AMP_MAX = 3.2;
const REEF_FLANK_W = 80;
const REEF_RIDGE_WAVELENGTH = 50;
const REEF_RIDGE_MOD = 0.15;
const REEF_ANCHOR_X = 24;
const PHI_BREAK_DEG = 9;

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
  const i = Math.floor(s);
  const f = s - i;
  const u = f * f * (3 - 2 * f);
  return hash01(i, seed) * (1 - u) + hash01(i + 1, seed) * u;
}

function breakDepthFor(H0, T) {
  for (let h = 8; h > 0.4; h -= 0.05) {
    if (shoaledHeight(H0, T, h) >= GAMMA * h) return h;
  }
  return 0.5;
}

function reefCardForSpot(spotName) {
  for (const key of Object.keys(PRESETS)) {
    const p = PRESETS[key];
    if (p.geoSpot === spotName) return { presetKey: key, alphaDeg: p.alpha, H0: p.H0, T: p.T };
  }
  return null;
}

function reefWinForSpot(spotName) {
  const pr = PP_GEO_DATA.profiles[spotName];
  return pr?.contourFit?.usable
    ? reefWindowKnots(pr.stageBoundsM[0], pr.stageBoundsM[1])
    : reefWindowKnots(-110, 290);
}

function makeReefFn(betaDeg, targetEl, zRef, seed, reefWin, ceilEl) {
  const bRad = (betaDeg * Math.PI) / 180;
  const tanB = Math.tan(bRad);
  const cosB = Math.cos(bRad);
  const sinB = Math.sin(bRad);
  return (x, z, em) => {
    if (em >= REEF_CEIL_EL) return 0;
    const w =
      smoothstepJS(reefWin[0], reefWin[1], x) *
      (1 - smoothstepJS(reefWin[2], reefWin[3], x));
    if (w <= 0) return 0;
    const zc = zRef + tanB * (x - REEF_ANCHOR_X);
    const n = (z - zc) * cosB;
    const flank =
      smoothstepJS(-REEF_FLANK_W, -12, n) *
      (1 - smoothstepJS(12, REEF_FLANK_W, n));
    if (flank <= 0) return 0;
    const s = x * cosB + (z - zRef) * sinB;
    const ridge =
      1 -
      REEF_RIDGE_MOD +
      2 * REEF_RIDGE_MOD * ridgeNoise(s / REEF_RIDGE_WAVELENGTH, seed);
    const bound = 1 - smoothstepJS(REEF_AMP_MAX, REEF_AMP_MAX + 1.2, targetEl - em);
    if (bound <= 0) return 0;
    const lift =
      Math.min(Math.max(targetEl - em, 0), REEF_AMP_MAX) *
      bound *
      flank *
      w *
      ridge;
    return Math.max(Math.min(em + lift, ceilEl) - em, 0);
  };
}

function decodeRawU16(spotName) {
  const patch = PP_DEPTH_DATA.patches[spotName];
  if (!patch) return null;
  const { nx, nz } = BED_GRID;
  const bin = atob(patch.u16);
  if (bin.length !== nx * nz * 2) return null;
  const u16 = new Uint16Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) {
    u16[i] = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
  }
  return u16;
}

function bilinearGridAt(grid, x, z) {
  const { x0, z0, x1, z1, nx, nz } = BED_GRID;
  const fx = Math.min(Math.max((x - x0) / (x1 - x0), 0), 1) * (nx - 1);
  const fz = Math.min(Math.max((z - z0) / (z1 - z0), 0), 1) * (nz - 1);
  const i = Math.min(Math.floor(fx), nx - 2);
  const j = Math.min(Math.floor(fz), nz - 2);
  const tx = fx - i;
  const tz = fz - j;
  const a = grid[j * nx + i];
  const b = grid[j * nx + i + 1];
  const c = grid[(j + 1) * nx + i];
  const d = grid[(j + 1) * nx + i + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

const rawGridCache = new Map();
const reefGridCache = new Map();

function getRawElevGrid(spotName) {
  if (rawGridCache.has(spotName)) return rawGridCache.get(spotName);
  const u16 = decodeRawU16(spotName);
  if (!u16) {
    rawGridCache.set(spotName, null);
    return null;
  }
  const { nx, nz, elevMinM, elevMaxM } = BED_GRID;
  const span = elevMaxM - elevMinM;
  const g = new Float32Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) {
    g[i] = elevMinM + (u16[i] / 65535) * span;
  }
  rawGridCache.set(spotName, g);
  return g;
}

function getReefElevGrid(spotName) {
  if (reefGridCache.has(spotName)) return reefGridCache.get(spotName);
  const u16 = decodeRawU16(spotName);
  const raw = getRawElevGrid(spotName);
  const card = reefCardForSpot(spotName);
  if (!u16 || !raw || !card) {
    reefGridCache.set(spotName, raw);
    return raw;
  }
  const hb = breakDepthFor(card.H0, card.T);
  const row = PP_REEF_FIT.spots?.[spotName] ?? null;
  const crestCeil = row ? REEF_CREST_CEIL_EL : REEF_CEIL_EL;
  const crestMargin = row ? 0 : 0.2;
  const crestDepth = row ? row.crestDepthM : Math.min(Math.max(0.75 * hb, 1.2), 3.0);
  const targetEl = Math.min(MSL_ABOVE_NAVD88 - crestDepth, crestCeil - crestMargin);
  const anchorEl = MSL_ABOVE_NAVD88 - hb;
  const { nx, nz, x0, z0, x1, z1, elevMinM, elevMaxM } = BED_GRID;
  let zRef = null;
  for (let z = z0; z <= z1; z += 2) {
    if (bilinearGridAt(raw, REEF_ANCHOR_X, z) >= anchorEl) {
      zRef = z;
      break;
    }
  }
  if (zRef !== null) {
    const beta = Math.min(Math.max(row ? row.betaDeg : card.alphaDeg - PHI_BREAK_DEG, 3), 80);
    const reefFn = makeReefFn(
      beta,
      targetEl,
      zRef,
      nameSeed(spotName),
      reefWinForSpot(spotName),
      crestCeil,
    );
    const span = elevMaxM - elevMinM;
    for (let j = 0; j < nz; j++) {
      const z = z0 + (z1 - z0) * (j / (nz - 1));
      for (let i = 0; i < nx; i++) {
        const idx = j * nx + i;
        const x = x0 + (x1 - x0) * (i / (nx - 1));
        const em = elevMinM + (u16[idx] / 65535) * span;
        const add = reefFn(x, z, em);
        if (add > 0) {
          u16[idx] = Math.min(Math.floor(((em + add - elevMinM) / span) * 65535), 65535);
        }
      }
    }
  }
  const span = elevMaxM - elevMinM;
  const g = new Float32Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) {
    g[i] = elevMinM + (u16[i] / 65535) * span;
  }
  reefGridCache.set(spotName, g);
  return g;
}

/**
 * Resolves either a preset key (`'secondpeak'`) or an OSM canon spot name
 * (`'Second Peak'`) into `{ presetKey, spotName, preset, profile, reefRow }`.
 */
export function resolveBreak(presetOrSpot = DEFAULT_PRESET) {
  const q = String(presetOrSpot ?? DEFAULT_PRESET).trim();
  const lower = q.toLowerCase();
  if (PRESETS[lower]) {
    const preset = PRESETS[lower];
    return {
      presetKey: lower,
      spotName: preset.geoSpot,
      preset,
      profile: PP_GEO_DATA.profiles[preset.geoSpot] ?? null,
      reefRow: PP_REEF_FIT.spots?.[preset.geoSpot] ?? null,
    };
  }
  for (const key of BREAK_ORDER) {
    const p = PRESETS[key];
    if (p.geoSpot.toLowerCase() === lower || p.label.toLowerCase() === lower) {
      return {
        presetKey: key,
        spotName: p.geoSpot,
        preset: p,
        profile: PP_GEO_DATA.profiles[p.geoSpot] ?? null,
        reefRow: PP_REEF_FIT.spots?.[p.geoSpot] ?? null,
      };
    }
  }
  const fallback = PRESETS[DEFAULT_PRESET];
  return {
    presetKey: DEFAULT_PRESET,
    spotName: fallback.geoSpot,
    preset: fallback,
    profile: PP_GEO_DATA.profiles[fallback.geoSpot] ?? null,
    reefRow: PP_REEF_FIT.spots?.[fallback.geoSpot] ?? null,
  };
}

/**
 * Seabed elevation in metres NAVD88 at stage coordinates `(x, z)`.
 * `bedShape`: 0 = NCEI survey + fitted Purisima reef (default),
 *             1 = submerged plane fit,
 *             2 = NCEI survey only.
 */
export function bedElevAtCutaway(presetOrSpot, x, z, bedShape = 0) {
  const { spotName } = resolveBreak(presetOrSpot);
  const grid = bedShape === 0 ? getReefElevGrid(spotName) : getRawElevGrid(spotName);
  if (!grid) return BED_UNKNOWN;
  const measured = bilinearGridAt(grid, x, z);
  if (bedShape !== 1) return measured;
  const pf = PP_DEPTH_DATA.patches[spotName]?.planeFit;
  if (!pf) return measured;
  const plane = pf[0] + pf[1] * x + pf[2] * z;
  const t = Math.min(Math.max((measured - (MSL_ABOVE_NAVD88 + 0.15)) / -0.3, 0), 1);
  const wet = t * t * (3 - 2 * t);
  return measured + (plane - measured) * wet;
}

/**
 * Local still-water depth `h` (m) at `(x, z)` for a given `tide` (m above MSL).
 */
export function waterDepthAtCutaway(presetOrSpot, x, z, { tide = 0, bedShape = 0 } = {}) {
  const bed = bedElevAtCutaway(presetOrSpot, x, z, bedShape);
  if (bed === BED_UNKNOWN) return NaN;
  const wl = MSL_ABOVE_NAVD88 + tide;
  return Math.max(wl - bed, 0);
}

export function tideLabel(tideM) {
  if (tideM <= TIDE_RANGE[0] + 0.05) return 'MLLW';
  if (tideM >= TIDE_RANGE[1] - 0.05) return 'MHHW';
  return Math.abs(tideM) < 0.05 ? 'MSL' : tideM > 0 ? 'above MSL' : 'below MSL';
}

export function liveTideState(utcMs = Date.now()) {
  return clampTide(tideAt(utcMs), TIDE_RANGE);
}

// Model-twin of shared/model-glsl.js postBreakHeightRetention.
export function postBreakHeightRetention(runM, localWaveLenM, breakWeight = 1) {
  const wavelengths = Math.max(runM, 0) / Math.max(localWaveLenM, 1);
  const brokenRetention = Math.exp(-BREAK_HEIGHT_ATTEN_PER_L * wavelengths);
  const w = Math.min(Math.max(breakWeight, 0), 1);
  return 1 + (brokenRetention - 1) * w;
}

// ---- Shore-normal cutaway transect, shoaling, phase & breaking --------------

/**
 * Builds a measured shore-normal Pleasure Point cutaway transect at alongshore
 * station `xStation` (default `0` m = the break's stage origin), computing:
 *   - bed elevation (NAVD88 & relative to still water `MSL + tide`),
 *   - exact linear dispersion `k(z)` and wavelength `L(z)` at each depth,
 *   - integrated shore-normal phase `psi(z) = integral k(z) dz`,
 *   - Green's-law shoaled height `Hsh(z) = shoaledHeight(H0, T, h)` matching
 *     `dispersion.js`,
 *   - McCowan breaking threshold `Hlim(z) = 0.78 * h(z)` and exact `zBreak`.
 */
export function buildCutawayTransect({
  preset = DEFAULT_PRESET,
  xStation = 0,
  H0 = null,
  T = null,
  tide = 0,
  bedShape = 0,
  useShelter = false,
  zMin = -240,
  zMax = 160,
  n = 401,
} = {}) {
  const info = resolveBreak(preset);
  const swellH0 = Number.isFinite(H0) && H0 > 0 ? H0 : info.preset.H0;
  const periodT = Number.isFinite(T) && T > 0 ? T : info.preset.T;
  const effH0 = useShelter ? swellH0 * shelterFactor(xStation) : swellH0;
  const waterLevel = MSL_ABOVE_NAVD88 + tide;
  const omega = TAU / periodT;
  const count = Math.max(2, Math.floor(n));
  const dz = (zMax - zMin) / (count - 1);

  const samples = new Array(count);
  let psiAcc = 0;
  let prevKProp = null;
  let zBreak = null;
  let breakDepth = null;
  let breakHeight = null;
  let shorelineZ = zMax;
  let foundShore = false;

  for (let i = 0; i < count; i++) {
    const z = zMin + dz * i;
    const bedNavd88 = bedElevAtCutaway(info.spotName, xStation, z, bedShape);
    const bedRelWater = bedNavd88 - waterLevel;     // negative underwater
    const depth = Math.max(-bedRelWater, 0);
    const wet = depth > 0.05;

    const propDepth = Math.max(depth, MIN_PROPAGATING_DEPTH);
    const kProp = waveNumber(periodT, propDepth);
    if (prevKProp !== null) {
      psiAcc += 0.5 * (prevKProp + kProp) * dz;
    }
    prevKProp = kProp;

    const evalDepth = Math.max(depth, 0.35);
    const Hsh = shoaledHeight(effH0, periodT, evalDepth);
    const Hlim = GAMMA * evalDepth;
    const excess = depth > 0.35 ? Hsh - Hlim : null;
    const kLocal = depth > 0.08 ? waveNumber(periodT, depth) : kProp;
    const wavelength = TAU / kLocal;

    samples[i] = {
      z,
      bedNavd88,
      bedRelWater,
      depth,
      wet,
      k: kLocal,
      wavelength,
      psi: psiAcc,
      Hsh,
      Hlim,
      excess,
      inBreakingZone: false,
    };

    if (zBreak === null && excess !== null) {
      if (i === 0 && excess >= 0) {
        zBreak = z;
        breakDepth = depth;
        breakHeight = Hlim;
      } else if (i > 0 && samples[i - 1].excess !== null && samples[i - 1].excess < 0 && excess >= 0) {
        const prev = samples[i - 1];
        const frac = -prev.excess / Math.max(excess - prev.excess, 1e-12);
        zBreak = prev.z + (z - prev.z) * frac;
        breakDepth = prev.depth + (depth - prev.depth) * frac;
        breakHeight = prev.Hsh + (Hsh - prev.Hsh) * frac;
      }
    }
  }

  // Shoreward-most wet -> dry crossing (marching inland -> seaward, matching bed.js shorelineZ).
  for (let i = count - 1; i >= 0; i--) {
    if (samples[i].bedNavd88 < waterLevel) {
      if (i < count - 1) {
        const wetS = samples[i];
        const dryS = samples[i + 1];
        const denom = dryS.bedNavd88 - wetS.bedNavd88;
        const frac = Math.abs(denom) > 1e-9 ? (waterLevel - wetS.bedNavd88) / denom : 0;
        shorelineZ = wetS.z + (dryS.z - wetS.z) * Math.min(Math.max(frac, 0), 1);
      } else {
        shorelineZ = samples[i].z;
      }
      foundShore = true;
      break;
    }
  }
  if (!foundShore) shorelineZ = zMin;

  for (let i = 0; i < count; i++) {
    const s = samples[i];
    s.inBreakingZone = !s.wet || (zBreak !== null && s.z >= zBreak);
  }

  return {
    presetKey: info.presetKey,
    spotName: info.spotName,
    label: info.preset.label,
    xStation,
    H0: swellH0,
    effH0,
    T: periodT,
    omega,
    tide,
    waterLevel,
    bedShape,
    zMin,
    zMax,
    dz,
    zBreak,
    breakDepth,
    breakHeight,
    shorelineZ,
    samples,
  };
}

/**
 * Linearly interpolates transect properties at any shore-normal `z`.
 */
export function sampleTransectAt(transect, z) {
  const { samples, zMin, zMax } = transect;
  const n = samples.length;
  const clampedZ = Math.min(Math.max(z, zMin), zMax);
  const f = ((clampedZ - zMin) / (zMax - zMin)) * (n - 1);
  const i = Math.min(Math.max(Math.floor(f), 0), n - 2);
  const t = f - i;
  const a = samples[i];
  const b = samples[i + 1];
  const lerp = (u, v) => u + (v - u) * t;
  const depth = lerp(a.depth, b.depth);
  const bedNavd88 = lerp(a.bedNavd88, b.bedNavd88);
  const bedRelWater = lerp(a.bedRelWater, b.bedRelWater);
  const psi = lerp(a.psi, b.psi);
  const evalDepth = Math.max(depth, 0.35);
  const Hsh = shoaledHeight(transect.effH0, transect.T, evalDepth);
  const Hlim = GAMMA * evalDepth;
  const k = depth > 0.08 ? waveNumber(transect.T, depth) : waveNumber(transect.T, Math.max(depth, MIN_PROPAGATING_DEPTH));
  const wavelength = TAU / k;
  const wet = depth > 0.05;
  const inBreakingZone = !wet || (transect.zBreak !== null && clampedZ >= transect.zBreak);
  return {
    z: clampedZ,
    bedNavd88,
    bedRelWater,
    depth,
    wet,
    k,
    wavelength,
    psi,
    Hsh,
    Hlim,
    inBreakingZone,
  };
}

/**
 * Evaluates the water surface elevation `eta` (m relative to still water) at
 * `(z, tSec)` on the shared clock:
 *   - Seaward of `zBreak`: shoaled wave height `H(z) = Hsh(z)` with gentle
 *     nonlinear crest peaking as `H/h -> 0.78` while preserving exact crest-to-
 *     trough height `H(z)` (plus pure Airy `etaLinear = (H/2)*cos(theta)`).
 *   - Inside `z >= zBreak`: shared-model `postBreakHeightRetention` bore decay
 *     capped by `0.78 * depth`.
 */
export function sampleSurfaceAtCutaway(transect, z, tSec = 0) {
  const st = sampleTransectAt(transect, z);
  if (!st.wet) {
    return {
      z: st.z,
      eta: st.bedRelWater,
      etaLinear: 0,
      waveHeight: 0,
      theta: st.psi - transect.omega * tSec,
      wet: false,
      inBreakingZone: true,
    };
  }
  const theta = st.psi - transect.omega * tSec;
  let H = st.Hsh;
  if (transect.zBreak !== null && st.z >= transect.zBreak) {
    const runM = st.z - transect.zBreak;
    const baseH = transect.breakHeight ?? st.Hlim;
    const retained = baseH * postBreakHeightRetention(runM, st.wavelength, 1);
    H = Math.min(retained, GAMMA * st.depth);
  }
  const amp = 0.5 * H;
  const etaLinear = amp * Math.cos(theta);
  const hh = st.depth > 0.1 ? Math.min(H / st.depth, GAMMA) : GAMMA;
  const steepFrac = Math.min(Math.max((hh - 0.22) / (GAMMA - 0.22), 0), 1);
  const p = 1 + 1.35 * steepFrac;
  const c01 = Math.max(0.5 * (1 + Math.cos(theta)), 0);
  const eta = amp * (2 * Math.pow(c01, p) - 1);
  return {
    z: st.z,
    eta: Number.isFinite(eta) ? eta : 0,
    etaLinear: Number.isFinite(etaLinear) ? etaLinear : 0,
    waveHeight: H,
    theta,
    wet: true,
    inBreakingZone: st.inBreakingZone,
  };
}

/**
 * Evaluates the draggable underwater reader probe at `(z, depthBelowSurface, tSec)`.
 *
 * Seaward of `zBreak` (`inBreakingZone === false`), returns linear orbital loop
 * width & height (`m`), instantaneous & peak water speed (`m/s`), velocity
 * components `(u, w)`, particle displacement `(dz, dy)`, dynamic wave pressure
 * (`kPa`), and hydrostatic + total gauge pressure (`kPa`).
 *
 * Inside `z >= zBreak` (`inBreakingZone === true`), flags that water motion is
 * outside linear wave theory and omits linear velocity/dynamic-pressure claims
 * while still reporting local depth and hydrostatic still-water pressure.
 */
export function probeCutawayColumn(transect, z, depthBelowSurface = 1.5, tSec = 0) {
  const st = sampleTransectAt(transect, z);
  const clampedDepth = Math.min(Math.max(Number(depthBelowSurface) || 0, 0), st.depth);
  const y = -clampedDepth;
  const depthFraction = st.depth > 1e-6 ? clampedDepth / st.depth : 0;
  const theta = st.psi - transect.omega * tSec;
  const hydrostaticPressureKpa = (RHO * G * clampedDepth) / 1000;

  if (!st.wet || st.depth <= 0.08) {
    return {
      valid: false,
      inBreakingZone: true,
      z: st.z,
      y: 0,
      depthBelowSurface: 0,
      depthFraction: 0,
      localDepth: st.depth,
      bedNavd88: st.bedNavd88,
      waveHeight: 0,
      wavelength: st.wavelength,
      k: st.k,
      theta,
      hydrostaticPressureKpa: 0,
      dynamicPressureKpa: null,
      pressureAmplitudeKpa: null,
      totalGaugePressureKpa: null,
      speed: null,
      peakSpeed: null,
      u: null,
      w: null,
      aHoriz: null,
      bVert: null,
      loopWidth: null,
      loopHeight: null,
      dz: 0,
      dy: 0,
    };
  }

  if (st.inBreakingZone) {
    return {
      valid: true,
      inBreakingZone: true,
      z: st.z,
      y,
      depthBelowSurface: clampedDepth,
      depthFraction,
      localDepth: st.depth,
      bedNavd88: st.bedNavd88,
      waveHeight: Math.min(st.Hsh, GAMMA * st.depth),
      wavelength: st.wavelength,
      k: st.k,
      theta,
      hydrostaticPressureKpa,
      dynamicPressureKpa: null,
      pressureAmplitudeKpa: null,
      totalGaugePressureKpa: null,
      speed: null,
      peakSpeed: null,
      u: null,
      w: null,
      aHoriz: null,
      bVert: null,
      loopWidth: null,
      loopHeight: null,
      dz: 0,
      dy: 0,
    };
  }

  const coeff = columnCoefficients(st.Hsh, transect.T, st.depth, y);
  const sample = sampleColumn(coeff, theta);
  return {
    valid: Boolean(coeff && sample),
    inBreakingZone: false,
    z: st.z,
    y,
    depthBelowSurface: clampedDepth,
    depthFraction,
    localDepth: st.depth,
    bedNavd88: st.bedNavd88,
    waveHeight: st.Hsh,
    wavelength: st.wavelength,
    k: coeff.k,
    theta,
    hydrostaticPressureKpa: sample.hydrostaticPressureKpa,
    dynamicPressureKpa: sample.dynamicPressureKpa,
    pressureAmplitudeKpa: coeff.pressureAmplitudeKpa,
    totalGaugePressureKpa: sample.totalGaugePressureKpa,
    speed: sample.speed,
    peakSpeed: sample.peakSpeed,
    u: sample.u,
    w: sample.w,
    aHoriz: coeff.horizontal,
    bVert: coeff.vertical,
    loopWidth: 2 * coeff.horizontal,
    loopHeight: 2 * coeff.vertical,
    dz: sample.dz,
    dy: sample.dy,
  };
}
