// Seabed patch -> GPU texture.
//
// data/model/pp_depth_patches.js ships each mapped spot's NCEI elevation grid
// as base64 uint16 (little-endian). The shader decodes 16 bits from R,G of an
// RGBA8 texture and does its own bilinear (model-glsl.js bedElevM) — RGBA8 +
// NEAREST is the one sampler configuration that needs no float-texture or
// linear-filter extension, so this works on every WebGL2 device.
//
// M5 (2026-08-11): the decoded grid is the ONE augmentation surface. The
// synthetic reef (Mead & Black wedge + ridge noise) is added to the decoded
// uint16 values here, once, before anything reads them — the GPU texture, the
// CPU bilinear, the M4 break-line bake, the refraction bake, shoaling, the
// depth gate and the section chart all consume the same augmented grid, so
// there is no CPU/GPU twin to drift and no second locus to re-split.

import * as THREE from 'three';
import { PP_DEPTH_DATA } from '../../data/model/pp_depth_patches.js';
import { PRESETS, reefWindowKnots } from '../../shared/params.js';
import { PP_GEO_DATA } from '../../data/model/pp_geo_profiles.js';
// The baked reef table (scripts/fit_reef.mjs --mode=fit --write): per spot,
// the wedge crest depth and strike the offline search settled on, with the
// scores it was accepted at and the digests of what it was fitted against.
// Read at load; a spot missing from it falls back to the live legacy fit.
import PP_REEF_FIT from '../../data/model/pp_reef_fit.json' with { type: 'json' };
import {
  referenceAlongshoreKappa, integratePsi, psiSample, zcAtPsiIn, wavelengthAt,
  incidenceAt as dispIncidenceAt, refractionCacheKey,
  GAMMA, G, shelterFactor, shoaledHeight,
} from './dispersion.js';
import { signedPeelGeometryAt } from './peel-geometry.js';

// 1x1 stand-in so the sampler is always bound. Presets with no bathymetry run
// with u_depthMix = 0, and an unbound sampler is undefined behaviour.
function makeEmpty() {
  const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export const EMPTY_BED = makeEmpty();
export const MSL_ABOVE_NAVD88 = PP_DEPTH_DATA.mslAboveNavd88M;
export const BED_GRID = PP_DEPTH_DATA.grid;
// The tide is not a free slider. Published excursion around MSL at the station
// the datum came from: MLLW -0.862 m, MHHW +0.764 m relative to MSL.
export const TIDE_RANGE = PP_DEPTH_DATA.tideRangeM || [-0.862, 0.764];
export function tideLabel(t) {
  if (t <= TIDE_RANGE[0] + 0.05) return 'MLLW';
  if (t >= TIDE_RANGE[1] - 0.05) return 'MHHW';
  return Math.abs(t) < 0.05 ? 'MSL' : (t > 0 ? 'above MSL' : 'below MSL');
}

// GAMMA / G come from dispersion.js (the one JS home for the pure physics
// constants); the GLSL copies in model-glsl.js are the GPU source of truth
// and must stay numerically identical.

function smoothstepJS(a, b, x) {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

// ---------- M5: the synthetic reef ----------
// The measured DEM (~7 m posts) smooths the Purisima mudstone bedding into a
// featureless ramp, so with M4's emergent break line all mapped presets
// converge on the same near-shore-parallel wave (WEB_THREE_SPEC.md M5). The
// reef that differentiates them must be invented: a planar wedge whose strike
// runs at beta off shore-parallel plus 1-D ridge noise along the strike,
// fitted per spot so the DERIVED peel angle hits the preset's alpha target.
// Everything about it is labelled synthetic; the measured DEM stays the floor
// of truth (the reef is additive relief, clamped below -0.5 m NAVD88).
//
// Sign of the strike: the crest line sweeps SHOREWARD as x advances
// (z_crest = zRef + tan(beta)·x). The spec's prose says "seaward", but with a
// seaward-sweeping line dS/dx along the line goes negative and the crossing
// runs -x — a left. Pleasure Point peels +x; a right needs the line rotated
// ABOVE the refracted crest bearing, which is the shoreward sweep. Both signs
// read the same |derived alpha|; only this one keeps the zipper a right.
const PHI_BREAK_DEG = 9;      // refracted crest bearing the seed assumes (MODEL.md 2.4)
// THE SHORELINE GATE. A post already at or above -0.5 m NAVD88 (the beach,
// the cliff, the cameras' ground) is never touched by the wedge, on any arm.
// Until 2026-09-24 this was ALSO the crest cap — no wet post could be lifted
// past it — which put the shallowest allowed crest 1.605 m below MSL, and
// research/PEEL_BAND_FIELD_2026-09-24.md measured that cap to be exactly what
// closes the 2026-08-15 Second Peak day (0.73-0.91 m at +0.36..+0.50 m of
// tide breaks in 1.6-2.0 m of water, above the crest the cap allowed, on a
// bed the wedge does not touch). The cap moved to REEF_CREST_CEIL_EL below;
// the gate stays.
const REEF_CEIL_EL = -0.5;    // m NAVD88: the reef must never move the shoreline (dry-post gate)
// THE INTERTIDAL CREST (2026-09-24, "allow the intertidal crest, go with the
// refit"). The wedge may lift a SUBMERGED post (one below the -0.5 m gate) up
// to MLLW + 0.1 m. Datums read from where the repo keeps them, not retyped:
// PP_DEPTH_DATA.mslAboveNavd88M = +0.905 m NAVD88 (NOAA CO-OPS 9413450) and
// TIDE_RANGE[0] = MLLW - MSL = -0.862 m, so the ceiling is
//   0.905 - 0.862 + 0.1 = +0.143 m NAVD88, i.e. 0.762 m below MSL.
// A crest at the ceiling is an intertidal shelf: 0.1 m out of the water at
// MLLW, 0.76 m under it at MSL. That is the Purisima shore platform the
// reef stands in for (the 08-15 wedge was 0.6-0.8 m below MSL), and it is
// what the old cap forbade. Legacy arm (#reef=legacy): the cap is
// REEF_CEIL_EL again, bit-for-bit.
export const REEF_CREST_CEIL_EL = MSL_ABOVE_NAVD88 + TIDE_RANGE[0] + 0.1;
// Which reef the bake builds. 'table' (shipped): data/model/pp_reef_fit.json
// gives each spot its crest depth and strike, capped at REEF_CREST_CEIL_EL;
// 'legacy': the pre-2026-09-24 load-time line-bearing fit under the old cap.
// Boot-only (#reef=legacy); flipping it invalidates every reef cache.
let REEF_FIT_MODE = 'table';
export function setReefFitMode(mode) {
  const m = mode === 'legacy' ? 'legacy' : 'table';
  if (m !== REEF_FIT_MODE) { REEF_FIT_MODE = m; invalidateReef(); }
}
export function getReefFitMode() { return REEF_FIT_MODE; }
// A candidate wedge for ONE spot, served through the table path exactly as a
// baked row would be — scripts/fit_reef.mjs scores candidates with this, so
// the code that scores a wedge is the code that draws it. null clears it.
const fitOverride = new Map();
export function setReefFitOverride(name, row) {
  if (row && Number.isFinite(row.crestDepthM) && Number.isFinite(row.betaDeg)) fitOverride.set(name, row);
  else fitOverride.delete(name);
  invalidateReef();
}
// The row the table path builds from, or null on the legacy arm / a spot the
// table does not carry (then the live legacy fit runs, old cap and old rule).
function reefTableRow(name) {
  if (REEF_FIT_MODE === 'legacy') return null;
  const row = fitOverride.get(name) ?? PP_REEF_FIT.spots?.[name] ?? null;
  return row && Number.isFinite(row.crestDepthM) && Number.isFinite(row.betaDeg) ? row : null;
}
// SWEEPABLE for Track 1c'-c.3 (`#reefamp=`, `#reefflank=`). Both default to the
// shipped values; both invalidate every reef cache on change. REEF_AMP_MAX is
// the more consequential of the two because it appears TWICE below — as the
// lift clamp AND inside `bound`, which is where the reef CEASES TO EXIST (the
// wedge ends where the natural bed falls more than this below the crest datum,
// V-fix part 1). So raising it both lifts harder and extends the reef seaward
// into deeper water; that second effect is the one that can put the reef under
// the break line. 3.2 m is the Mead & Black relief band — going past it is a
// fidelity cost, which is exactly what this sweep is meant to price.
let REEF_AMP_MAX = 3.2;       // m max uplift (Mead & Black wedge amplitude band)
// 80 m adopted 2026-08-13 (Track 1c'-c.8, with the 1c'-c.7 retarget): the
// reef-shape sweep measured 45 -> 80 nearly halving mean stage-alpha error at
// either amplitude, invariants clean; 120 is WORSE (a shelf, not a reef).
// Amplitude stays 3.2 — the sweep showed it saturates (5 -> 7 changed nothing)
// and 3.2 keeps the Mead & Black relief band, which is a fidelity claim.
let REEF_FLANK_W = 80;        // m cross-strike feather half-width (smoothstep, C1)
export const REEF_AMP_DEFAULT = 3.2, REEF_FLANK_DEFAULT = 80;
export function setReefAmp(m) {
  const v = Number.isFinite(m) ? Math.min(Math.max(m, 0.5), 12) : REEF_AMP_DEFAULT;
  if (v !== REEF_AMP_MAX) { REEF_AMP_MAX = v; invalidateReef(); }
}
export function setReefFlank(m) {
  const v = Number.isFinite(m) ? Math.min(Math.max(m, 14), 300) : REEF_FLANK_DEFAULT;
  if (v !== REEF_FLANK_W) { REEF_FLANK_W = v; invalidateReef(); }
}
export function getReefShape() { return { amp: REEF_AMP_MAX, flank: REEF_FLANK_W }; }
// H_eff sheltering in the BAKE (GLSL twin gates itself via u_shelterMix).
// Toggling reshapes every baked line and every fit, so it invalidates like a
// reef-shape change. `#shelter=0` is the A/B escape.
let SHELTER_ON = true;
export function setShelter(on) {
  const v = !!on;
  if (v !== SHELTER_ON) { SHELTER_ON = v; invalidateReef(); }
}
export function getShelter() { return SHELTER_ON; }
// Effective deep-water height at station x — the one number sheltering changes.
function effH0(H0, x) { return SHELTER_ON ? H0 * shelterFactor(x) : H0; }
const REEF_RIDGE_WAVELENGTH = 50;  // m along-strike ridge spacing (their "sections")
const REEF_RIDGE_MOD = 0.15;  // fractional amplitude modulation from the ridges
const REEF_ANCHOR_X = 24;     // m: crest line meets the natural crest-depth contour here
// Down-point deepening of the reef — the nose, v2. DIMENSIONLESS: the fraction
// of the LOCAL available relief (crest datum minus natural bed) that the reef
// gives up by the down-point end of the stage. v1 was a gradient in m/m applied
// to the crest ELEVATION; that made the nose's total drop a function of where
// each spot's stage happened to sit in world x (reefWin[0] spans -201 m to
// -57 m), so by the fit window at x=0 it had spent 0.44 m at Second Peak and
// 1.55 m at Sewer Peak. On the four wide stages that drop pushed the crest
// datum BELOW the natural bed inside the fit window, lift went to 0 at every
// fit station, the break line reverted to the raw DEM march and derived alpha
// collapsed to 0.97-2.65 deg. See docs/research/EXTERNAL_VALIDITY_AUDIT.
//
// v2 keeps the crest anchored at targetEl and tapers the AMPLITUDE instead, on
// the stage's own normalized coordinate. The reef therefore always lifts toward
// (1 - FRAC·s) of the way from the local bed up to the crest datum: it deepens
// relative to the NATURAL BED, never toward a fixed datum that the bed can
// out-climb, so the wedge keeps authority over the break line to the end of the
// stage no matter how wide the stage is.
// NOT a bed-relative crest ELEVATION (lift = RHO·h_nat): that preserves the
// natural isobath shape, and the wedge's whole alpha authority comes from
// imposing an ABSOLUTE crest elevation that cuts across the measured contours.
// Measured: beta saturates at the 80 deg clamp and alpha misses by 15-35 deg.
const REEF_NOSE_FRAC_DEFAULT = 0.0;   // OFF by default — #nose=1 turns it on
// 1.0 is the definitional bound (the reef gives up ALL its relief by the stage
// end); raised from 0.30 for the 1c' sweep. 0.30 was the last value where all
// six spots stayed in the +-5 deg band UNSMOOTHED — the sweep's question is
// whether any fraction holds the line under #smooth=1, where the noise-peel is
// gone and only reef authority remains. The tuned default stays 0.25.
const REEF_NOSE_FRAC_MAX = 1.0;
let REEF_NOSE_FRAC = REEF_NOSE_FRAC_DEFAULT;
export const REEF_NOSE_FRAC_TUNED = 0.25;
export function setReefNose(frac) {
  const f = Math.min(Math.max(frac || 0, 0), REEF_NOSE_FRAC_MAX);
  if (f !== REEF_NOSE_FRAC) { REEF_NOSE_FRAC = f; invalidateReef(); }
}
// Every cache downstream of the reef fit, not just the fit itself. The reefed
// composite grid is memoised three more times (u16Cache -> texCache/cpuCache),
// and none of those keys carry the nose setting, so clearing only fitCache
// leaves the GPU texture and the CPU twin built from the PREVIOUS nose. Inert
// today because the hash is parsed once before the first bake, but it is the
// same latent stale-bake class as the bakeBreakLine key, and a probe that
// sweeps the nose in one process hits it immediately.
function invalidateReef() {
  fitCache.clear();
  actCache.clear();   // activation is a property of the wedge; a new wedge, a new number
  breakKey = '';
  refrKey = '';       // Psi integrates bedElevBlended, and the wedge is in that bed
  for (const c of [u16Cache, texCache, cpuCache]) {
    for (const k of [...c.keys()]) if (k.endsWith('|reef')) c.delete(k);
  }
}
const REEF_FIT_TOL_DEG = 1.0;
const REEF_FIT_MAX_ITER = 14; // secant evaluations; load-time only, so cheap

// Deterministic per spot: seed from the OSM canon name, value noise from an
// integer hash. No Math.random anywhere — same name, same grid, every load.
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
// 1-D value noise, C1, in [0, 1]
function ridgeNoise(s, seed) {
  const i = Math.floor(s), f = s - i, u = f * f * (3 - 2 * f);
  return hash01(i, seed) * (1 - u) + hash01(i + 1, seed) * u;
}

// Depth-limited breaking depth for the canonical model card: deepest h where
// the shoaled height first exceeds what the water can carry (same criterion
// and Ks clamp as the M4 march below).
function breakDepthFor(H0, T) {
  for (let h = 8; h > 0.4; h -= 0.05) {
    if (shoaledHeight(H0, T, h) >= GAMMA * h) return h;
  }
  return 0.5;
}

// The preset bank is the single source of the alpha targets and the canonical
// ocean the fit runs at (params.js; keyed here by the spot's OSM canon name).
function reefCard(name) {
  for (const key of Object.keys(PRESETS)) {
    const p = PRESETS[key];
    if (p.geoSpot === name) return { alphaDeg: p.alpha, H0: p.H0, T: p.T };
  }
  return null;
}

// reef(x, z, em) -> additive uplift in metres given the measured elevation em.
// Additive only (>= 0), zero wherever em >= -0.5 m NAVD88 (dry land, the
// beach, the cliff — the shoreline and the cliff cameras cannot move), capped
// so the augmented bed never rises above ceilEl (REEF_CREST_CEIL_EL on the
// table arm, REEF_CEIL_EL on the legacy arm), and feathered at the reefWindow
// ends (the smoothstep pair is a MODEL-TWIN of the GLSL reefWindow; the
// A-frame fold never reaches this code — no mapped preset ships aframe = 1).
// The finite-reef envelope for a spot, from its own OSM stage bounds. Falls
// back to the synthetic stage — and therefore to the legacy constants exactly —
// for any spot without a usable contour fit.
function reefWinFor(spotName) {
  const pr = PP_GEO_DATA.profiles[spotName];
  return pr?.contourFit?.usable
    ? reefWindowKnots(pr.stageBoundsM[0], pr.stageBoundsM[1])
    : reefWindowKnots(-110, 290);
}

// MODEL-TWIN of model-js coastCurve for mapped, non-A-frame sites. Keeping
// this tiny form here lets the reef fit measure angle against the same contour
// frame as the Psi carrier without importing model-js (which would invert the
// bed/phase ownership boundary).
function spotContourCurve(spotName, x) {
  const pr = PP_GEO_DATA.profiles[spotName];
  if (!pr?.contourFit?.usable) return x * x / 5000;
  const gx = Math.min(Math.max(x, pr.stageBoundsM[0]), pr.stageBoundsM[1]);
  return pr.contourFit.x2 * gx * gx + pr.contourFit.x3 * gx * gx * gx;
}

function makeReefFn(betaDeg, targetEl, zRef, seed, reefWin, ceilEl) {
  const bRad = betaDeg * Math.PI / 180;
  const tanB = Math.tan(bRad), cosB = Math.cos(bRad), sinB = Math.sin(bRad);
  // ---------- the nose: a crest that DEEPENS down-point ----------
  // Mead & Black's focus/pinnacle, the component a tilted plane cannot express
  // (SURF_SCIENCE_REFS 2.2). Until now the wedge lifted the bed toward ONE
  // crest elevation along its whole length, so the break criterion was met at
  // the same depth everywhere on it and the seaward-most crossing — which is
  // what markBreak returns — went to whichever natural shallow patch happened
  // to sit furthest out. The reef never owned the line; the DEM noise did, and
  // that is the 22-70 m locus wander behind the A-frame, the alpha collapse
  // under smoothing, and the 43 deg alpha swing for 0.3 m of swell.
  //
  // A real point is shallowest at its apex and falls away down-point. Giving
  // the reef the same profile makes the wave break FIRST at the top of the
  // point and progressively later down it — one takeoff, one direction, and a
  // locus whose position is set by something the reef owns instead of by
  // whichever pebble is shallowest.
  // v2 (see REEF_NOSE_FRAC above): the taper is on the UPLIFT AMPLITUDE and on
  // the stage's own normalized coordinate, so a wide stage gets the same shape
  // as a narrow one and the crest can never dive under the bed. Two earlier
  // formulations are ruled out by measurement: a fixed total drop per stage
  // (three different physical steepnesses, 0.48-1.3 m/100 m over a 113-312 m
  // spread) and a fixed gradient in m/m (v1 — flattened the four wide stages to
  // ~2 deg because its drop is measured in world x, not in stage fraction).
  const noseX0 = reefWin[0], noseSpan = Math.max(reefWin[3] - reefWin[0], 1);
  const noseTaper = (x) =>
    1 - REEF_NOSE_FRAC * Math.min(Math.max((x - noseX0) / noseSpan, 0), 1);
  return (x, z, em) => {
    if (em >= REEF_CEIL_EL) return 0;
    // MODEL-TWIN of the GLSL reefWindow, per spot: the synthetic reef must be
    // feathered by the SAME envelope the water uses, or the seabed carries a
    // shelf edge the wave field does not (which is how one hard-coded ramp put
    // the same corner on all six spots — see params.js reefWindowKnots).
    const w = smoothstepJS(reefWin[0], reefWin[1], x)
            * (1 - smoothstepJS(reefWin[2], reefWin[3], x));
    if (w <= 0) return 0;
    // crest line: through the natural crest-depth contour at REEF_ANCHOR_X,
    // sweeping shoreward down-point at the fitted strike
    const zc = zRef + tanB * (x - REEF_ANCHOR_X);
    const n = (z - zc) * cosB;                 // signed cross-strike distance, m
    const flank = smoothstepJS(-REEF_FLANK_W, -12, n)
                * (1 - smoothstepJS(12, REEF_FLANK_W, n));
    if (flank <= 0) return 0;
    const s = x * cosB + (z - zRef) * sinB;    // along-strike coordinate, m
    const ridge = 1 - REEF_RIDGE_MOD
                + 2 * REEF_RIDGE_MOD * ridgeNoise(s / REEF_RIDGE_WAVELENGTH, seed);
    // CROSS-SHORE BOUND (2026-08-11 — the V fix, part 1). The strike line
    // zc = zRef + tanB*(x - anchor) sweeps SEAWARD for x up-point of the
    // anchor, and nothing used to stop it: 150 m up-point it sat ~200 m
    // offshore in 6-7 m of water, where the capped lift could not reach the
    // crest datum but still built a submerged BAR that trips H0*Ks >= gamma*h
    // far seaward of the point. The bake then teleports 46-180 m between
    // adjacent 4.7 m texels (measured per spot; the raw-DEM bake is smooth to
    // 2.2 m), and that teleport is the A-frame V, the offshore break row, and
    // the "light shaft" (the bar seen through the water). A shore-platform
    // reef does not rise out of deep water: where the natural bed sits too far
    // below the crest datum for the wedge to OWN the crest, the reef ends.
    // Fade band 1.2 m — several times the 0.31-0.93 m DEM residual, per the
    // ramp rule (no boundary on a ramp narrower than the error beneath it).
    const bound = 1 - smoothstepJS(REEF_AMP_MAX, REEF_AMP_MAX + 1.2, targetEl - em);
    if (bound <= 0) return 0;
    // lift toward the crest elevation, never more than the wedge amplitude,
    // tapered down-point by the nose. Every factor is non-negative and
    // noseTaper >= 1 - 0.30 = 0.70, so the nose and the bound can only REDUCE
    // lift: they cannot deepen a post, and cannot push one above a ceiling the
    // unbounded path already respected. ceilEl is the arm's crest cap; the
    // dry-post gate above (REEF_CEIL_EL) is what keeps land untouched.
    const lift = Math.min(Math.max(targetEl - em, 0), REEF_AMP_MAX)
               * bound * noseTaper(x) * flank * w * ridge;
    return Math.max(Math.min(em + lift, ceilEl) - em, 0);
  };
}

// Break-criterion march over an arbitrary elevation function (the fit needs
// candidate reefs that do not exist in any grid yet). Same criterion, step and
// clamps as markBreak below.
function marchBreakFn(elevAt, x, H0, T) {
  const wl = MSL_ABOVE_NAVD88;
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  let last = null, fLast = null;
  for (let z = z0; z <= z1; z += MARCH_DZ) {
    const f = breakExcess(elevAt(x, z), wl, effH0(H0, x), T);
    if (f === null) break;
    if (f >= 0) {
      if (last === null || fLast === null) return z;
      return last + (z - last) * (-fLast) / Math.max(f - fLast, 1e-9);
    }
    last = z; fLast = f;
  }
  return last === null ? z0 : last;
}

// The fit loop (load-time, once per spot, cached): seed beta from
// alpha_target - phi_break, march the break line over the candidate reef,
// read the derived slope mid-window, adjust beta by the residual (<= 5
// rounds), record the residual. No silent success: withinTol is carried on
// the result and the HUD says "reef synthetic" either way.
const fitCache = new Map();
export function reefFitFor(name) {
  if (!name) return null;
  if (fitCache.has(name)) return fitCache.get(name);
  const card = reefCard(name);
  const raw = elevGrid(name, false);
  if (!card || !raw) { fitCache.set(name, null); return null; }
  const rawAt = (x, z) => bilinearAt(raw, x, z);

  const hb = breakDepthFor(card.H0, card.T);
  // THE TWO ARMS. `row` is the baked table entry (or a fit_reef.mjs candidate)
  // on the shipped arm, null on #reef=legacy or for a spot the table lacks.
  //   table:  crest depth is the table's, searched offline from the intertidal
  //           ceiling REEF_CREST_CEIL_EL down to 3.0 m on the canonical
  //           stage-median alpha (research/REEF_REFIT_2026-09-24.md); the
  //           crest target may sit AT the ceiling (no margin — the post clamp
  //           holds the ridge overshoot there).
  //   legacy: crest ~0.75 of the card's breaking depth below the water — deep
  //           enough that waves reach it, shallow enough that the gamma-h
  //           crossing happens ON the flank — small-H0 spots ceiling-limited
  //           by the -0.5 m cap with a 0.2 m margin. Bit-for-bit the
  //           pre-2026-09-24 bake (tests/reef-legacy-parity.test.js).
  const row = reefTableRow(name);
  const crestCeil = row ? REEF_CREST_CEIL_EL : REEF_CEIL_EL;
  const crestMargin = row ? 0 : 0.2;
  const crestDepth = row ? row.crestDepthM : Math.min(Math.max(0.75 * hb, 1.2), 3.0);
  const targetEl = Math.min(MSL_ABOVE_NAVD88 - crestDepth, crestCeil - crestMargin);
  // Anchor on the measured bed's NATURAL BREAKING contour (depth = h_b), not
  // the crest-depth contour: the march takes the seaward-most crossing, so a
  // wedge anchored shoreward of where the wave already breaks never owns the
  // line (Sewers, H0 2.2: natural h_b 3.9 m sits well seaward of the 2.9 m
  // crest contour, and the first fit pass diverged exactly there).
  const anchorEl = MSL_ABOVE_NAVD88 - hb;
  let zRef = null;
  for (let z = PP_DEPTH_DATA.grid.z0; z <= PP_DEPTH_DATA.grid.z1; z += 2) {
    if (rawAt(REEF_ANCHOR_X, z) >= anchorEl) { zRef = z; break; }
  }
  if (zRef === null) { fitCache.set(name, null); return null; }

  const seed = nameSeed(name);
  const reefWin = reefWinFor(name);
  let beta = row ? Math.min(Math.max(row.betaDeg, 3), 80)
                 : Math.min(Math.max(card.alphaDeg - PHI_BREAK_DEG, 3), 80);
  let derived = 0, iterations = 0, reefFn = null, signViolations = 0;
  // Stations spanning the WHOLE stage, not 32 m of it. The old set was
  // [-16, -8, 0, 8, 16] — five points across 32 m of a 113-312 m reef, i.e.
  // 10-28% of it, all clustered mid-window. A fit that narrow can hit its alpha
  // target dead on and still let the break line's bearing cross the crest
  // bearing out on a flank it never sampled, which is a peel that reverses
  // direction: the A-frame measured on 5 of 6 spots (MODEL.md 4.5).
  // Stations. With smoothing off this is the original mid-window set, so the
  // shipped path is unchanged; with it on the fit spans the whole stage,
  // because a 32 m window cannot see a sign reversal out on a flank.
  const xs = [];
  if (locusSmoothM > 0) {
    const a = reefWin[0] + 10, b = reefWin[3] - 10, n = 9;
    for (let i = 0; i < n; i++) xs.push(a + (b - a) * i / (n - 1));
  } else {
    xs.push(-16, -8, 0, 8, 16);
  }
  const xMean = xs.reduce((q, v) => q + v, 0) / xs.length;
  // Root-find beta so the DERIVED peel angle hits the target. The old rule was
  // a fixed-gain step, beta += (target - derived), capped at 5 iterations. That
  // converges only where the local gain d(derived)/d(beta) happens to be near
  // 1; where it is not, the step over- or undershoots and five rounds are not
  // enough. Second Peak stalled at 69 deg against a 58 deg target that way.
  //
  // Secant instead: it MEASURES the local gain from two evaluations rather than
  // assuming it, with a bisection safeguard once the root is bracketed and the
  // best-so-far kept regardless. Load time, once per spot, cached — the extra
  // evaluations are free.
  const evaluate = (b) => {
    const fn = makeReefFn(b, targetEl, zRef, seed, reefWin, crestCeil);
    const elevAt = (x, z) => { const em = rawAt(x, z); return em + fn(x, z, em); };
    // Fit against the SMOOTHED locus, because that is the line the renderer
    // draws (bakeBreakLine smoothM). Fitting the raw march while rendering the
    // smoothed one is the same authority split as everything else today: the
    // reef would be tuned to a wave nobody sees. Measured cost of getting this
    // wrong: with smoothing on and the fit still raw, derived alpha collapsed
    // 57 deg -> 16 deg, because the raw locus's alpha was carried by the very
    // wander the smoothing removes.
    let dense = xs, smZ;
    if (locusSmoothM > 0) {
      dense = [];
      for (let x = xs[0]; x <= xs[xs.length - 1] + 1e-6; x += FIT_DENSE_DX) dense.push(x);
      const rawZ = dense.map((x) => marchBreakFn(elevAt, x, card.H0, card.T));
      const halfF = Math.max(1, Math.round((locusSmoothM / 2) / FIT_DENSE_DX));
      smZ = rawZ.map((_, i) => {
        let acc = 0, n = 0;
        for (let j = i - halfF; j <= i + halfF; j++) {
          acc += rawZ[Math.min(Math.max(j, 0), rawZ.length - 1)]; n++;
        }
        return acc / n;
      });
    } else {
      smZ = dense.map((x) => marchBreakFn(elevAt, x, card.H0, card.T));
    }
    const dMean = dense.reduce((q, v) => q + v, 0) / dense.length;
    let sxz = 0, sxx = 0;
    for (let i = 0; i < dense.length; i++) {
      const dx = dense[i] - dMean;
      sxz += dx * smZ[i]; sxx += dx * dx;
    }
    const zbs = smZ;
    const meanSlope = sxz / sxx;

    // MIGRATION GUARD. The synthetic reef was calibrated against this line
    // bearing before the project had a canonical crest-relative peel metric.
    // Retuning it directly against signed peel is premature while the selected
    // onset locus still contains branch jumps and limiter gaps: Second Peak
    // reverses through a closeout under that objective. Keep the old fit metric
    // explicit here, while derivedAlphaDeg() below reports the honest signed
    // crest-relative result. Once the break-activation field is continuous,
    // this fit can move to that same canonical metric without destabilising the
    // shipping bed in the meantime.
    const lineBearingDeg = Math.atan(Math.abs(meanSlope)) * 180 / Math.PI;
    const dir = Math.sign(meanSlope) || 1;

    // Fix the smoothing-arm indexing defect while preserving its historical
    // direction contract: dense z samples must use dense x spacing. The prior
    // xs[i] denominator became NaN after the ninth sample.
    let viol = 0;
    for (let i = 1; i < zbs.length; i++) {
      const dx = dense[i] - dense[i - 1];
      const local = (zbs[i] - zbs[i - 1]) / dx;
      if (Math.sign(local) !== dir) viol++;
    }
    return { derived: lineBearingDeg, reefFn: fn, viol };
  };

  let bestErr = Infinity;
  const record = (b, r) => {
    const e = Math.abs(r.derived - card.alphaDeg);
    if (e < bestErr) {
      bestErr = e; beta = b; derived = r.derived;
      reefFn = r.reefFn; signViolations = r.viol;
    }
  };

  let b0 = beta;
  let r0 = evaluate(b0); iterations = 1; record(b0, r0);
  let f0 = r0.derived - card.alphaDeg;
  // Table arm: the strike is the table's; one evaluation, for the legacy
  // line-bearing readout that is carried beside the canonical number. The
  // secant below is the legacy arm's root-find and never runs here.
  // second probe on the side the residual points to, so the pair usually
  // brackets the root immediately
  let b1 = row ? b0 : Math.min(Math.max(b0 - Math.sign(f0) * 8, 3), 80);
  let r1 = row ? r0 : evaluate(b1); if (!row) { iterations++; record(b1, r1); }
  let f1 = r1.derived - card.alphaDeg;

  while (!row && iterations < REEF_FIT_MAX_ITER && bestErr > REEF_FIT_TOL_DEG) {
    let b2;
    if (f0 * f1 < 0) {
      // bracketed: secant, but keep it inside the bracket (false position)
      b2 = b1 - f1 * (b1 - b0) / (f1 - f0);
      const lo = Math.min(b0, b1), hi = Math.max(b0, b1);
      if (!(b2 > lo && b2 < hi) || !Number.isFinite(b2)) b2 = 0.5 * (lo + hi);
    } else {
      const denom = f1 - f0;
      b2 = Math.abs(denom) < 1e-6 ? b1 - Math.sign(f1) * 8
                                  : b1 - f1 * (b1 - b0) / denom;
      if (!Number.isFinite(b2)) b2 = b1 - Math.sign(f1) * 8;
      // never leap more than 20 deg on an unbracketed step
      b2 = b1 + Math.min(Math.max(b2 - b1, -20), 20);
    }
    b2 = Math.min(Math.max(b2, 3), 80);
    if (Math.abs(b2 - b1) < 1e-3) break;            // converged in beta
    const r2 = evaluate(b2); iterations++; record(b2, r2);
    const f2 = r2.derived - card.alphaDeg;
    if (f0 * f1 < 0 && f1 * f2 < 0) { b0 = b1; f0 = f1; }
    else if (f0 * f1 < 0) { /* keep b0 as the opposite bracket */ }
    else { b0 = b1; f0 = f1; }
    b1 = b2; f1 = f2;
  }

  // The number the fit is judged on. Table arm: the canonical stage-median
  // signed alpha the search scored the card at (PEEL_FLOOR_BASIS.alphaMetric),
  // read from the row; the legacy five-station bearing is carried beside it as
  // legacyDerivedDeg on both arms. Legacy arm: the bearing IS the metric, as it
  // was (the MIGRATION GUARD of 2026-08-11, now retired on the shipped arm).
  const judged = row ? row.cardAlphaDeg : derived;
  const fit = {
    spot: name, synthetic: true,
    targetDeg: card.alphaDeg,
    betaDeg: beta,
    fitDerivedDeg: judged,
    legacyDerivedDeg: derived,
    fitMetric: row ? 'canonical-stage-alpha-table' : 'legacy-break-line-bearing',
    canonicalFitDeferred: !row,
    source: row ? (fitOverride.has(name) ? 'override' : 'data/model/pp_reef_fit.json') : 'live-legacy-fit',
    residualDeg: card.alphaDeg - judged,
    withinTol: Math.abs(card.alphaDeg - judged) <= 5,
    // Carried, not hidden — same contract as withinTol. A fit that hits its
    // alpha target while reversing direction somewhere on the stage has not
    // succeeded, and the HUD must be able to say so. signViolations is the
    // five-station slope-sign count on both arms; reversalsOffRamp is the
    // table's canonical count (clean, on-reef, off-ramp stations, card + band).
    signViolations,
    reversalsOffRamp: row ? (row.reversalsOffRamp ?? null) : null,
    directionOk: row ? (row.reversalsOffRamp ?? 0) === 0 : signViolations === 0,
    stations: xs.length,
    iterations,
    targetEl, zRef, hbM: hb,
    crestDepthM: crestDepth, crestCeilEl: crestCeil,
    reefAt: reefFn,
  };
  fitCache.set(name, fit);
  return fit;
}

// ---------- the one augmentation surface ----------
// Decode the shipped base64 uint16 once, apply the reef once, re-quantize
// once. Both the GPU texture and the CPU grid are built from THIS array, so
// they agree to the quantum (~0.9 mm). Quantization uses floor so the crest
// cap survives it (round could lift a post half a step above the clamp),
// and floor(em + add) >= raw for add >= 0, so it can never deepen either.
const u16Cache = new Map();
function compositeU16(name, withReef) {
  const key = `${name}|${withReef ? 'reef' : 'raw'}`;
  if (u16Cache.has(key)) return u16Cache.get(key);
  const patch = PP_DEPTH_DATA.patches[name];
  if (!patch) return null;
  const { nx, nz, x0, z0, x1, z1, elevMinM, elevMaxM } = PP_DEPTH_DATA.grid;
  const bin = atob(patch.u16);
  if (bin.length !== nx * nz * 2) {
    console.warn(`bed patch ${name}: expected ${nx * nz * 2} bytes, got ${bin.length}`);
    return null;
  }
  const u16 = new Uint16Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) {
    u16[i] = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
  }
  if (withReef) {
    const fit = reefFitFor(name);
    if (fit) {
      const span = elevMaxM - elevMinM;
      for (let j = 0; j < nz; j++) {
        const z = z0 + (z1 - z0) * (j / (nz - 1));
        for (let i = 0; i < nx; i++) {
          const idx = j * nx + i;
          const x = x0 + (x1 - x0) * (i / (nx - 1));
          const em = elevMinM + (u16[idx] / 65535) * span;
          const add = fit.reefAt(x, z, em);
          if (add > 0) {
            u16[idx] = Math.min(Math.floor((em + add - elevMinM) / span * 65535), 65535);
          }
        }
      }
    }
  }
  u16Cache.set(key, u16);
  return u16;
}

// Post-hoc audit of the clamp invariants, for verification and tests-by-hand:
// the augmented grid must be identical to the measured grid wherever the
// measured bed is at/above -0.5 m NAVD88 (shoreline, beach, cliff: dryTouched),
// never deepened, and never raised above the arm's crest cap (aboveCeil,
// against fit.crestCeilEl — REEF_CREST_CEIL_EL on the table arm, REEF_CEIL_EL
// on legacy). aboveLegacyCeil counts the wet posts lifted past the OLD -0.5 m
// cap: an invariant on the legacy arm, a reported quantity on the table arm
// (that count IS the intertidal shelf the 2026-09-24 policy allows).
export function reefAudit(name) {
  const fit = reefFitFor(name);
  if (!fit) return null;
  const raw = compositeU16(name, false), aug = compositeU16(name, true);
  const { nx, nz, elevMinM, elevMaxM } = PP_DEPTH_DATA.grid;
  const span = elevMaxM - elevMinM, quantum = span / 65535;
  const crestCeil = fit.crestCeilEl;
  let maxRaise = 0, deepened = 0, aboveCeil = 0, aboveLegacyCeil = 0, dryTouched = 0, postsTouched = 0;
  for (let i = 0; i < nx * nz; i++) {
    const em = elevMinM + (raw[i] / 65535) * span;
    const ea = elevMinM + (aug[i] / 65535) * span;
    if (aug[i] !== raw[i]) postsTouched++;
    if (ea - em > maxRaise) maxRaise = ea - em;
    if (aug[i] < raw[i]) deepened++;
    if (em >= REEF_CEIL_EL && aug[i] !== raw[i]) dryTouched++;
    // ceiling violations are only meaningful on posts the reef could touch:
    // land is naturally above -0.5 m and must simply be untouched (dryTouched)
    if (em < REEF_CEIL_EL && ea > crestCeil + quantum) aboveCeil++;
    if (em < REEF_CEIL_EL && ea > REEF_CEIL_EL + quantum) aboveLegacyCeil++;
  }
  let checksum = 0;
  for (let i = 0; i < aug.length; i++) checksum = (Math.imul(checksum, 31) + aug[i]) >>> 0;
  return {
    spot: name, targetDeg: fit.targetDeg, betaDeg: fit.betaDeg,
    fitDerivedDeg: fit.fitDerivedDeg, residualDeg: fit.residualDeg,
    withinTol: fit.withinTol, iterations: fit.iterations, hbM: fit.hbM,
    crestCeilEl: crestCeil, crestDepthM: fit.crestDepthM, fitMetric: fit.fitMetric,
    maxRaiseM: maxRaise, postsTouched, deepened, aboveCeil, aboveLegacyCeil, dryTouched, checksum,
  };
}

// ---------- reef activation: the depth of the shallowest wedge cell ----------
// The lowest H0 at which the break criterion F = H_eff*Ks(h) - gamma*h is met
// ANYWHERE on the synthetic wedge's footprint inside the stage. Selector-free:
// a fact about the field, not about which branch the bake picks. F is linear
// in H0 cell by cell, so the first cell to reach zero is the one minimising
// gamma*h / (shelter*Ks), and its value IS the activation — the closed form
// that research/REEF_ACTIVATION_2026-09-01.md §1 measured against the
// instrument's bisection (scripts/measure_break_activation.mjs
// reefActivationH0) to 1e-12 at all six mapped spots. Same lattice as that
// instrument: BREAK_N stations across xRange, the march's MARCH_DZ rows from
// the grid's seaward edge to the beach cutoff, stage-restricted the way the
// floor is (stage bounds inset 10 m). Ks comes from the same shoaledHeight the
// march calls, so the number is the bake's, not a twin's.
//
// What it is FOR: the HUD. When the peel floor clamps a month, "drawing 1.62 m,
// asked for 0.585" names the floor but not the stronger fact underneath it —
// below this H0 the reef is not in play at all and the season's height is an
// inshore bore, not a smaller wave on the reef. Read-only; touches no uniform,
// no cache the bake reads, and nothing rendered.
//
// Depends on tide and T the way the march does (more water over the wedge
// needs a bigger wave: ~0.55 m of H0 per metre of tide), so callers pass the
// state they are describing. Returns null for a spot with no reef fit.
const actCache = new Map();
export function reefActivationH0(name, xRange, { T, tide = 0 } = {}) {
  if (!name || !Number.isFinite(T) || T <= 0) return null;
  const key = `${name}|${T}|${tide}|${xRange[0]}|${xRange[1]}|${SHELTER_ON ? 1 : 0}`;
  if (actCache.has(key)) return actCache.get(key);
  const fit = reefFitFor(name);
  const pr = PP_GEO_DATA.profiles[name];
  if (!fit || !pr?.contourFit?.usable || !hasBedGrid(name, 0)) { actCache.set(key, null); return null; }
  const xLo = pr.stageBoundsM[0] + 10, xHi = pr.stageBoundsM[1] - 10;
  const wl = MSL_ABOVE_NAVD88 + tide;
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  let best = null, minDepth = Infinity, cells = 0;
  for (let i = 0; i < BREAK_N; i++) {
    const x = xRange[0] + (xRange[1] - xRange[0]) * (i / (BREAK_N - 1));
    if (x < xLo || x > xHi) continue;
    const shelter = SHELTER_ON ? shelterFactor(x) : 1;
    for (let z = z0; z <= z1; z += MARCH_DZ) {
      const eb = bedElevBlended(name, x, z, 0);
      const d = wl - eb;
      if (d <= 0.35) break;                                  // beach: the march stops here too
      if (eb - bedElevAt(name, x, z) <= 0.005) continue;     // not on the wedge footprint
      cells++;
      if (d < minDepth) minDepth = d;
      const h0 = GAMMA * d / (shelter * shoaledHeight(1, T, d));   // Ks = shoaledHeight(1, T, d)
      if (best === null || h0 < best.H0) best = { H0: h0, x, z, depthM: d, shelter };
    }
  }
  const out = best === null ? null
    : { H0: best.H0, cell: { x: best.x, z: best.z, depthM: best.depthM, shelter: best.shelter },
        minReefDepthM: minDepth, reefCells: cells, T, tide };
  actCache.set(key, out);
  return out;
}

// ---------- GPU texture / CPU grid, both from the composite ----------
// Smoothed 2D contour-relative seabed elevation anomaly (m) vs the x = 0 reference
// transect used by the 1D Psi bake. Packed into u_bed's unused B channel so wave
// fronts wrap naturally over real 2D reef fingers & flanking channels without
// changing the 1D PEEL_FLOOR bake digests or elevGrid.
const ANOM_MAX_M = 6.0;
const ANOM_SIGMA_M = 24.0;
const anomCache = new Map();
function reefAnomalyGrid(name, withReef = false) {
  const key = `${name}|${withReef ? 'reef' : 'raw'}`;
  if (anomCache.has(key)) return anomCache.get(key);
  const u16 = compositeU16(name, withReef);
  if (!u16) return null;
  const { x0, z0, x1, z1, nx, nz, elevMinM, elevMaxM } = PP_DEPTH_DATA.grid;
  const elev = new Float32Array(nx * nz);
  const sub = new Float32Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) {
    const e = elevMinM + (u16[i] / 65535) * (elevMaxM - elevMinM);
    elev[i] = e;
    // Cap dry beach/bluff height so above-water terrain never biases submerged reef phase
    sub[i] = Math.min(e, MSL_ABOVE_NAVD88 - 0.35);
  }
  const dx = (x1 - x0) / Math.max(nx - 1, 1);
  const dz = (z1 - z0) / Math.max(nz - 1, 1);
  const makeKernel = (cellM) => {
    const sig = ANOM_SIGMA_M / Math.max(cellM, 0.5);
    const rad = Math.min(10, Math.max(1, Math.ceil(sig * 2.5)));
    const w = new Float32Array(2 * rad + 1);
    let sum = 0;
    for (let k = -rad; k <= rad; k++) {
      const val = Math.exp(-0.5 * (k * k) / (sig * sig));
      w[k + rad] = val;
      sum += val;
    }
    for (let k = 0; k < w.length; k++) w[k] /= sum;
    return { rad, w };
  };
  const kx = makeKernel(dx), kz = makeKernel(dz);
  const tmp = new Float32Array(nx * nz);
  const smooth = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      let acc = 0;
      for (let k = -kx.rad; k <= kx.rad; k++) {
        const ii = Math.min(Math.max(i + k, 0), nx - 1);
        acc += sub[row + ii] * kx.w[k + kx.rad];
      }
      tmp[row + i] = acc;
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      let acc = 0;
      for (let k = -kz.rad; k <= kz.rad; k++) {
        const jj = Math.min(Math.max(j + k, 0), nz - 1);
        acc += tmp[jj * nx + i] * kz.w[k + kz.rad];
      }
      smooth[j * nx + i] = acc;
    }
  }
  const cf = PP_GEO_DATA.profiles[name]?.usable ? PP_GEO_DATA.profiles[name].contourFit : null;
  const cx2 = cf?.x2 ?? 0, cx3 = cf?.x3 ?? 0;
  const out = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    const z = z0 + (j / Math.max(nz - 1, 1)) * (z1 - z0);
    const edgeZ = smoothstepJS(z0, z0 + 25, z) * (1 - smoothstepJS(z1 - 25, z1, z));
    for (let i = 0; i < nx; i++) {
      const idx = j * nx + i;
      const x = x0 + (i / Math.max(nx - 1, 1)) * (x1 - x0);
      const edgeX = smoothstepJS(x0, x0 + 25, x) * (1 - smoothstepJS(x1 - 25, x1, x));
      const waterMask = smoothstepJS(MSL_ABOVE_NAVD88 + 0.1, MSL_ABOVE_NAVD88 - 0.8, elev[idx]);
      const zc = z + cx2 * x * x + cx3 * x * x * x;
      const eRef = bilinearAt(smooth, 0, zc);
      const raw = (smooth[idx] - eRef) * waterMask * edgeX * edgeZ;
      out[idx] = Number.isFinite(raw) ? Math.min(Math.max(raw, -ANOM_MAX_M), ANOM_MAX_M) : 0;
    }
  }
  anomCache.set(key, out);
  return out;
}

const texCache = new Map();
function decode(name, withReef) {
  const key = `${name}|${withReef ? 'reef' : 'raw'}`;
  if (texCache.has(key)) return texCache.get(key);
  const u16 = compositeU16(name, withReef);
  if (!u16) return null;
  const anom = reefAnomalyGrid(name, withReef);
  const { nx, nz } = PP_DEPTH_DATA.grid;
  const rgba = new Uint8Array(nx * nz * 4);
  for (let i = 0; i < nx * nz; i++) {
    rgba[i * 4] = (u16[i] >> 8) & 255;   // R: high byte
    rgba[i * 4 + 1] = u16[i] & 255;      // G: low byte
    // B: 2D reef anomaly in [-6, +6] m mapped to [2..254] (0,1 sentinel = 0 m)
    const a = anom ? anom[i] : 0;
    rgba[i * 4 + 2] = Math.max(2, Math.min(254, Math.round(128 + (a / ANOM_MAX_M) * 126)));
    rgba[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(rgba, nx, nz, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;   // bilinear happens in the shader
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export function bedReefAnomalyAt(spotName, x, z, bedShape = 0) {
  if (!spotName || bedShape === 1) return 0;
  const g = reefAnomalyGrid(spotName, bedShape === 0);
  if (!g) return 0;
  const v = bilinearAt(g, x, z);
  return Number.isFinite(v) ? v : 0;
}

// ---- CPU twin of model-glsl.js bedElevM ----
// Cameras and the rider need the seabed on the JS side too. Same bilinear,
// same composite grid, so a shot framed here lands where the GPU draws.
const cpuCache = new Map();
function elevGrid(name, withReef = false) {
  const key = `${name}|${withReef ? 'reef' : 'raw'}`;
  if (cpuCache.has(key)) return cpuCache.get(key);
  const u16 = compositeU16(name, withReef);
  if (!u16) return null;
  const { nx, nz, elevMinM, elevMaxM } = PP_DEPTH_DATA.grid;
  const g = new Float32Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) g[i] = elevMinM + (u16[i] / 65535) * (elevMaxM - elevMinM);
  cpuCache.set(key, g);
  return g;
}

function bilinearAt(g, x, z) {
  const { x0, z0, x1, z1, nx, nz } = PP_DEPTH_DATA.grid;
  const fx = Math.min(Math.max((x - x0) / (x1 - x0), 0), 1) * (nx - 1);
  const fz = Math.min(Math.max((z - z0) / (z1 - z0), 0), 1) * (nz - 1);
  const i = Math.min(Math.floor(fx), nx - 2), j = Math.min(Math.floor(fz), nz - 2);
  const tx = fx - i, tz = fz - j;
  const a = g[j * nx + i], b = g[j * nx + i + 1];
  const c = g[(j + 1) * nx + i], d = g[(j + 1) * nx + i + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

// The value bedElevAt/bedElevBlended return when there is NO grid to read:
// an unmapped site (Privates carries geoSpot null), a patch that failed to
// decode, a bed-shape mode whose grid is not bound. It is a SENTINEL, not a
// measurement — nothing may do arithmetic with it and call the result a
// depth, an elevation or a floor. Named rather than inline so the places that
// must test for it can say so (MEASUREMENT_LESSONS 13: a fallback that reads
// as data is the recurring defect in this repo, and it bit the camera clamp
// on 2026-08-21 — see hasBedGrid/cameraFloorY below).
export const BED_UNKNOWN = -999;

// Is there a real grid behind bedElevBlended(spotName, ..., bedShape)?
// The one honest way to tell a measurement from the sentinel. Same key the
// grid itself is cached under, so this cannot disagree with what a read
// would return.
export function hasBedGrid(spotName, bedShape = 0) {
  return Boolean(spotName && elevGrid(spotName, bedShape === 0));
}

// MEASURED bed, no reef: the shoreline/cliff consumers below. The clamp makes
// the two grids identical wherever the measured bed is at/above -0.5 m
// NAVD88, so cameras and the waterline read the same either way — measured is
// used so that stays provable rather than incidental.
export function bedElevAt(spotName, x, z) {
  const g = spotName && elevGrid(spotName, false);
  if (!g) return BED_UNKNOWN;
  return bilinearAt(g, x, z);
}

// Shoreward-most z at this x where the bed is still under water, i.e. the
// waterline. Marches seaward from the inland edge so a lagoon or a low spot
// behind the beach cannot be mistaken for the shore.
export function shorelineZ(spotName, x, waterLevel = MSL_ABOVE_NAVD88) {
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  const steps = 120;
  for (let s = 0; s <= steps; s++) {
    const z = z1 + (z0 - z1) * (s / steps);       // inland -> seaward
    if (bedElevAt(spotName, x, z) < waterLevel) return z;
  }
  return z0;
}

// The cliff top: march inland from the waterline until the ground stops
// climbing (gain < 0.5 m per 10 m inland). At Pleasure Point that plateau is
// the East Cliff Drive bluff, ~11 m above the water and ~50 m inland — a
// camera parked a fixed short distance inland lands on the beach berm instead,
// with the lineup hidden behind it.
export function cliffTop(spotName, x, waterLevel = MSL_ABOVE_NAVD88) {
  const { z1 } = PP_DEPTH_DATA.grid;
  const z0 = shorelineZ(spotName, x, waterLevel);
  let zBest = z0 + 12, eBest = -999;
  for (let z = z0 + 6; z <= Math.min(z1, z0 + 160); z += 10) {
    const e = bedElevAt(spotName, x, z) - waterLevel;
    if (e > eBest + 0.5) { eBest = e; zBest = z; } else break;
  }
  return { z: zBest, elev: Math.max(eBest, 0) };
}

// Bind the patch for `spotName` (an OSM canon name) into the uniform block.
// Returns true when real bathymetry is driving the model.
//
// bedShape is a MODE (M5 three-way, B key):
//   0 = measured + synthetic reef (default — the spot's character)
//   1 = submerged-fit plane (structure removed; the GLSL mix still does this)
//   2 = measured only (reef off — the closeout the DEM actually supports)
// The reef lives in the texture, not the shader, so modes 0 and 2 differ only
// in which composite grid is bound; the u_bedShape uniform stays the plane mix.
export function applyBed(uniforms, spotName, tideM = 0, bedShape = 0) {
  const withReef = bedShape === 0;
  const tex = spotName ? decode(spotName, withReef) : null;
  const g = BED_GRID;
  const patch = spotName ? PP_DEPTH_DATA.patches[spotName] : null;
  uniforms.u_bed.value = tex || EMPTY_BED;
  uniforms.u_depthMix.value = tex ? 1 : 0;
  uniforms.u_bedRect.value.set(g.x0, g.z0, g.x1, g.z1);
  uniforms.u_bedSize.value.set(g.nx, g.nz);
  uniforms.u_bedElev.value.set(g.elevMinM, g.elevMaxM);
  uniforms.u_waterLevel.value = MSL_ABOVE_NAVD88 + tideM;
  uniforms.u_bedShape.value = tex && bedShape === 1 ? 1 : 0;
  const pf = patch?.planeFit || [0, 0, 0];
  uniforms.u_bedPlane.value.set(pf[0], pf[1], pf[2]);
  return Boolean(tex);
}

// CPU twin of the same mode selection, for the cross-section, cameras and the
// break-line/refraction bakes. Same bedShape mode contract as applyBed.
export function bedElevBlended(spotName, x, z, bedShape = 0) {
  const g = spotName && elevGrid(spotName, bedShape === 0);
  if (!g) return BED_UNKNOWN;
  const measured = bilinearAt(g, x, z);
  if (bedShape !== 1) return measured;
  const pf = PP_DEPTH_DATA.patches[spotName]?.planeFit;
  if (!pf) return measured;
  // MODEL-TWIN of model-glsl.js bedElevM: submerged-fit plane, substituted
  // only where there is water, smoothstepped across the waterline. The plane
  // is fitted to the MEASURED bed (mode 1 binds the raw grid), so this
  // counterfactual removes the synthetic reef along with the real structure.
  const plane = pf[0] + pf[1] * x + pf[2] * z;
  const t = Math.min(Math.max((measured - (MSL_ABOVE_NAVD88 + 0.15)) / -0.3, 0), 1);
  const wet = t * t * (3 - 2 * t);
  return measured + (plane - measured) * wet;
}

// How deep the eye may dip where THERE IS NO BED, metres below still water.
// Not a measurement and not derived from one: with no patch bound there is no
// seabed to measure, and the two numbers that look like one are both storage
// artefacts — bedElevBlended's BED_UNKNOWN sentinel, and the -30 m low edge of
// the RGBA8 quantization window that EMPTY_BED decodes to on the GPU (the
// crestCeilM case, MEASUREMENT_LESSONS 13). So this is DECLARED: deep enough
// that going under the surface stays available at every synthetic preset's
// wave scale (the Snell's-window pass, u_camUnder — the deepest card is
// H0 = 2.2 m), shallow enough that the eye can never leave the neighbourhood
// the model claims. Raising it is a choice about the view, never a fix.
export const UNMAPPED_DIP_M = 6;

// THE CAMERA FLOOR, in WORLD units — y = 0 is still water, which is the frame
// the eye, the water grid and the seabed mesh all live in. Returns null when
// the bed is unknown; a caller must decide what to do about that rather than
// being handed a number it can compare against.
//
// TWO datums meet here and they are not the same one (fixed 2026-08-21). The
// grid is metres NAVD88; every drawn surface is metres relative to the water
// (BED_VERT: `bedElevM(xz) - u_waterLevel`, and the water grid's land path
// does the same). The clamp used the NAVD88 number raw, so it guarded a
// surface sitting u_waterLevel above the one you can see — 0.905 m at MSL,
// and TIDE-DEPENDENT, which is the tell: a collision floor that moves when
// the tide slider moves is not the floor of anything drawn.
export function cameraFloorY(spotName, x, z, bedShape = 0, waterLevelM = MSL_ABOVE_NAVD88) {
  if (!hasBedGrid(spotName, bedShape)) return null;
  return bedElevBlended(spotName, x, z, bedShape) - waterLevelM;
}

export function planeResidualRms(spotName) {
  return PP_DEPTH_DATA.patches[spotName]?.planeResidualRmsM ?? 0;
}

// Seaward distance from the AUTHORED break line to the DEPTH-derived one.
//
// Depth-limited breaking happens where the shoaled height first exceeds what
// the water can carry: H0*Ks >= gamma*h. Before the seabed was real, the
// authored break line was that place by construction. It no longer is — at
// Sewers the two sit ~75 m apart — so the rider needs shifting onto the locus
// the wave actually breaks on, or he surfs flat water behind the whitewater.
//
// Marched CPU-side once per frame: the crossing has no closed form, and doing
// this per fragment would cost ~100 texture fetches.
export function depthBreakOffset(spotName, x, breakLineZ, { H0, T, tide = 0, bedShape = 0 } = {}) {
  if (!spotName) return 0;
  const wl = MSL_ABOVE_NAVD88 + tide;
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  for (let z = Math.max(z0, -260); z <= Math.min(z1, 200); z += 3) {
    const depth = Math.max(wl - bedElevBlended(spotName, x, z, bedShape), 0.35);
    if (shoaledHeight(H0, T, depth) >= GAMMA * depth) {
      // seaward is -z, so a break further out is a POSITIVE offset to subtract
      return Math.min(Math.max(breakLineZ - z, -60), 160);
    }
  }
  return 0;   // never satisfies the criterion here: leave the rider alone
}

// ---- M4: the emergent break line ----
// zBreak(x) = the seaward-most z where the shoaled height first exceeds what
// the depth can carry. Baked to a 128x1 texture because the crossing has no
// closed form: solving it per fragment costs ~140 texture fetches, while the
// answer is one-dimensional and only changes when the site, swell or tide does.
const BREAK_N = 128;
// The section-gap threshold, m of shore-normal z per m of alongshore x. Was a
// bare literal here and a named copy in measure_break_activation.mjs bound by a
// source-text regex; exported 2026-09-19 because a game layer reading section
// boundaries needs the number, not a second copy of it (MODEL.md 4.5).
// 2.9 catches the slew-clamp-pinned run without catching an honest steep
// stretch: Privates' 70 deg target is tan(70) = 2.75.
export const GAP_SLOPE = 2.9;
export const BREAK_Z_MIN = -400, BREAK_Z_MAX = 400;
// Along-shore smoothing length for the break locus, metres — roughly a
// wavelength, the scale below which a crest cannot resolve the seabed.
export const PEEL_SMOOTH_M = 90;
// Active locus smoothing length, metres. ONE setting for both the reef fit and
// the bake: fitting at one smoothing length while rendering at another is the
// authority split this whole file has been chasing all day, and it bit here —
// leaving the fit unconditionally smoothed while the renderer defaulted to raw
// scattered derived alpha to 7-79 deg against 38-66 deg targets. main.js sets
// it from the #smooth flag; 0 is the shipped default and reproduces the
// original narrow fit exactly.
let locusSmoothM = 0;
export function setLocusSmoothing(m) {
  // Same invalidation as the nose: the smoothing length changes the FIT, and
  // the fitted reef is baked into u16Cache/texCache/cpuCache under keys that do
  // not carry it.
  if (m !== locusSmoothM) { locusSmoothM = m; invalidateReef(); }
}
// Shore-normal march step for the break criterion, metres. The crossing is
// interpolated between steps, so this sets cost, not precision.
const MARCH_DZ = 2;
// Along-shore sampling for the reef fit, metres. Dense enough that the 90 m
// smoothing kernel the renderer uses is resolved in the fit too.
const FIT_DENSE_DX = 10;
let breakTex = null, breakKey = '', breakArr = new Float32Array(BREAK_N);
let activeBreakSpotName = null;
// Per-texel section-gap flags (1 = limiter-pinned: NO BREAKING EVENT at the
// line). What that means in the render, reconciled 2026-09-24 with the
// model's brk comment (model-glsl.js ocean(), "breakMask withdraws the
// ZIPPER's claim"): the lifecycle (impact, bore, spray, roller), the aerated
// lip and the curtain do not fire on a gap texel; under #gapfix the pocket
// head, its fold and the pocket-lip paint do not either, and the crest passes
// through unbroken. Depth's own permission (brk) still stands there, so the
// whitewater residue floor is NOT withdrawn — a gap is line transport, not
// deep water. SECTION_GAP_FOAM_2026-09-24.md has the per-consumer table.
// Lives alongside breakArr under the same cache discipline: any key change
// rebakes both, so the exported readbacks always match the live texture.
let gapArr = new Uint8Array(BREAK_N);

// Excess at a station: H0*Ks - gamma*h. Negative seaward of the break, positive
// inside it; the break line is its zero crossing.
function breakExcess(elev, wl, H0, T) {
  const depth = wl - elev;
  if (depth <= 0.35) return null;                   // beach
  return shoaledHeight(H0, T, depth) - GAMMA * depth;
}

function markBreak(spotName, x, opts) {
  const { H0, T, tide, bedShape } = opts;
  const wl = MSL_ABOVE_NAVD88 + tide;
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  let last = null, fLast = null;
  for (let z = z0; z <= z1; z += MARCH_DZ) {
    const f = breakExcess(bedElevBlended(spotName, x, z, bedShape), wl, effH0(H0, x), T);
    if (f === null) break;                          // hit the beach; stop
    if (f >= 0) {
      // INTERPOLATE the crossing. Returning the march step quantized the break
      // line to MARCH_DZ, and on a gently sloping bed the crossing moves tens of
      // metres for a centimetre of elevation, so that quantization was a floor
      // on locus noise before any bathymetry was involved — and locus noise is
      // what tears the peel into a left and a right (MODEL.md 4.5).
      if (last === null || fLast === null) return z;
      return last + (z - last) * (-fLast) / Math.max(f - fLast, 1e-9);
    }
    last = z; fLast = f;
  }
  return last === null ? z0 : last;
}

// ---------- ONSET MERGE (2026-08-19, `#merge=`) ----------
// How far below zero the excess must dip before a later positive run counts as
// a SECOND break rather than the same one continuing. 0 = the pre-2026-08-19
// behaviour: any sign change starts a new branch.
//
// WHY THIS EXISTS. markBreakCrossings returns ONSETS, and the low-H0 branch
// flips at all six mapped spots are triggered by an onset appearing or
// vanishing (measured: 1-8 stations change count at the threshold, 7-39 change
// branch). Measuring the dips that vanish at those six thresholds gives
// -0.002 to -0.144 m of excess, i.e. the criterion grazing zero at 0.1-0.7% of
// its own scale, against a measured bed whose elevation residual is 0.31-0.93 m
// (see the smoothing note in bakeBreakLine: at this 1:75 slope that residual
// already displaces the crossing 22-70 m). Splitting one break into two
// candidate branches over 3 mm of wave height resolves the criterion ~100x
// finer than its input data supports, and it is the whole lever the 78-169 m
// line jumps hang on.
//
// The threshold is DERIVED, not picked: gamma * (the bed's own elevation
// residual) is the excess a depth error of one RMS produces, 0.78 * 0.31 =
// 0.24 m at the best-fit spot. Below that, "the wave stopped breaking and
// started again" is not a claim this bathymetry can support.
let onsetMergeM = 0;
export function setOnsetMerge(m) {
  const v = Math.min(Math.max(Number(m) || 0, 0), 1.0);
  if (v !== onsetMergeM) { onsetMergeM = v; breakKey = ''; }   // force a rebake
}
export function getOnsetMerge() { return onsetMergeM; }

// ALL upward crossings of the criterion at a station, interpolated, seaward to
// shoreward — plus the deepest march point as a fallback for stations where
// nothing breaks (lull at this H0, or beach). markBreak above keeps the old
// contract (seaward-most only) for the plane/measured A-B beds.
function markBreakCrossings(spotName, x, opts) {
  const { H0, T, tide, bedShape } = opts;
  const wl = MSL_ABOVE_NAVD88 + tide;
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  const crossings = [];
  let last = null, fLast = null;
  // min excess since the last RECORDED onset. -Infinity until the first one, so
  // the seaward-most onset is always kept whatever the merge threshold is.
  let dipMin = -Infinity;
  for (let z = z0; z <= z1; z += MARCH_DZ) {
    const f = breakExcess(bedElevBlended(spotName, x, z, bedShape), wl, effH0(H0, x), T);
    if (f === null) break;
    if (f >= 0 && fLast !== null && fLast < 0) {
      // A new onset only if the wave actually stopped breaking in between.
      if (dipMin <= -onsetMergeM)
        crossings.push(last + (z - last) * (-fLast) / Math.max(f - fLast, 1e-9));
      dipMin = 0;
    } else if (f >= 0 && fLast === null) {
      crossings.push(z);                            // breaking from the first step
      dipMin = 0;
    } else if (f < 0 && crossings.length) {
      dipMin = Math.min(dipMin, f);
    }
    last = z; fLast = f;
  }
  return { crossings, fallback: last === null ? z0 : last };
}

// INSTRUMENT (read-only): the excess profile itself, and how far BELOW zero it
// dips between consecutive crossings. `crossings` is a list of ONSETS — places
// the excess turns positive — so a branch vanishes from the list when the
// negative dip that separated two onsets lifts through zero. Whether that is a
// real second break or a rounding-depth wobble is a question about the DEPTH of
// the dip, and the crossing list cannot answer it. Used by
// scripts/probe_break_anchor.mjs to decide whether the two branches are one.
export function breakExcessProfile(spotName, x, opts) {
  const { H0, T, tide, bedShape } = opts;
  const wl = MSL_ABOVE_NAVD88 + tide;
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  const zs = [], fs = [];
  for (let z = z0; z <= z1; z += MARCH_DZ) {
    const f = breakExcess(bedElevBlended(spotName, x, z, bedShape), wl, effH0(H0, x), T);
    if (f === null) break;
    zs.push(z); fs.push(f);
  }
  // the minimum of the excess inside each negative excursion that lies between
  // two positive runs — i.e. how hard the wave "un-breaks" between branches
  const dips = [];
  let inNeg = false, dipMin = 0, dipZ = 0, sawPos = false;
  for (let i = 0; i < fs.length; i++) {
    if (fs[i] >= 0) {
      if (inNeg && sawPos) dips.push({ min: dipMin, z: dipZ });
      inNeg = false; sawPos = true;
    } else if (sawPos) {
      if (!inNeg) { inNeg = true; dipMin = fs[i]; dipZ = zs[i]; }
      else if (fs[i] < dipMin) { dipMin = fs[i]; dipZ = zs[i]; }
    }
  }
  return { zs, fs, dips };
}

// ---------- density-composite candidates (Topanga method, adapted) ----------
// #dline=1. Integral's Topanga study (docs/research/TOPANGA_PEEL_ANGLE_2023.md)
// builds its break line as a DENSITY COMPOSITE over 35 min of breaking waves
// restricted to the top third of heights — structurally immune to the low-H0
// branch flips this bake suffers (Sharks: 102.8 m of line for a 0.05 m H0
// step at 0.85), because a branch that trips at ONE height contributes one
// member's worth of density while the persistent branch accumulates across
// the ensemble. Adapted to a static bake: crossings are collected over a
// +/-15% effective-height ladder around H0 and kernel-smoothed into a
// per-station density over z; the CANDIDATES handed to the existing
// anchor/continuity selection are the density's local maxima instead of one
// height's instantaneous crossings. This is NOT the falsified anchor band
// (MEASUREMENT_LESSONS 8 corollary): that reranked one height's candidates
// against a reference 40-191 m away; this changes what the candidates ARE,
// and the selection still compares neighbourhood-local (previous station z).
const DLINE_LADDER = [0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15];
const DLINE_SIGMA_M = 6;
// 0 off; 1 = density PEAKS as candidates for the existing anchor/continuity
// selection; 2 = the line IS the per-station density MODE (argmax — the
// literal Topanga reading, no anchor knife-edge; slew limit still applies).
let densityLineOn = 0;
export function setDensityLine(mode) { densityLineOn = Number(mode) || 0; }

function densityCandidates(spotName, x, opts) {
  const { z0, z1 } = PP_DEPTH_DATA.grid;
  const nBins = Math.floor((z1 - z0) / MARCH_DZ) + 1;
  const dens = new Float32Array(nBins);
  const falls = [];
  let any = false;
  for (const m of DLINE_LADDER) {
    const r = markBreakCrossings(spotName, x, { ...opts, H0: opts.H0 * m });
    falls.push(r.fallback);
    for (const zc of r.crossings) {
      any = true;
      const c = (zc - z0) / MARCH_DZ;
      const lo = Math.max(0, Math.ceil(c - (3 * DLINE_SIGMA_M) / MARCH_DZ));
      const hi = Math.min(nBins - 1, Math.floor(c + (3 * DLINE_SIGMA_M) / MARCH_DZ));
      for (let b = lo; b <= hi; b++) {
        const d = ((b - c) * MARCH_DZ) / DLINE_SIGMA_M;
        dens[b] += Math.exp(-0.5 * d * d);
      }
    }
  }
  falls.sort((a, b) => a - b);
  const fallback = falls[Math.floor(falls.length / 2)];
  if (!any) return { crossings: [], fallback };
  // ABSOLUTE threshold, deliberately not relative-to-max: a peak backed by at
  // least ~one ladder member (kernel apex = 1.0) is a real branch and must
  // stay a candidate no matter how much density the OTHER branch accumulates.
  // The first cut used 0.30*max and measured WORSE flips than instantaneous
  // (Second Peak dzMax 15.6 -> 109.8 m): as H0 slid, the near branch fell
  // below the moving threshold and VANISHED, forcing the jump this method
  // exists to prevent. Candidate existence must not depend on the competition.
  const thresh = 0.8;
  const crossings = [];
  let bestB = 1, bestD = -1;
  for (let b = 1; b < nBins - 1; b++) {
    if (dens[b] > bestD) { bestD = dens[b]; bestB = b; }
    if (dens[b] >= thresh && dens[b] >= dens[b - 1] && dens[b] > dens[b + 1]) {
      // parabolic sub-bin refinement so the 2 m march grid is not a floor on
      // locus precision (same reason markBreak interpolates its crossing)
      const d0 = dens[b - 1], d1 = dens[b], d2 = dens[b + 1];
      const denom = d0 - 2 * d1 + d2;
      const off = Math.abs(denom) > 1e-9 ? 0.5 * (d0 - d2) / denom : 0;
      crossings.push(z0 + (b + Math.min(Math.max(off, -0.5), 0.5)) * MARCH_DZ);
    }
  }
  // mode (dline=2): the densest bin, parabolic-refined — the line itself
  const d0 = dens[Math.max(bestB - 1, 0)], d1 = dens[bestB], d2 = dens[Math.min(bestB + 1, nBins - 1)];
  const denom = d0 - 2 * d1 + d2;
  const off = Math.abs(denom) > 1e-9 ? Math.min(Math.max(0.5 * (d0 - d2) / denom, -0.5), 0.5) : 0;
  const mode = z0 + (bestB + off) * MARCH_DZ;
  return { crossings, fallback, mode };
}

// ---------- INSTRUMENT: the candidate set, before any selection ----------
// Read-only. Nothing in the render path calls this; it exists so a sweep can
// tell the three candidate causes of the low-H0 branch flips apart, which the
// baked line alone cannot do (TODO Track 1c'-d):
//   (i)   PHYSICS   — a crossing appears or vanishes as H0 moves, so the
//                     criterion itself is bistable over this bathymetry;
//   (ii)  SELECTION — the same crossings exist on both sides of the step, and
//                     only nearest-to-previous / the slew clamp change which
//                     one is taken;
//   (iii) ANCHOR    — the crossings exist everywhere, but the seed station's
//                     nearest-to-wedge-crest pick swaps, and continuity then
//                     carries the swap along the whole line.
// It re-runs markBreakCrossings over the same station grid bakeBreakLine uses
// and reports, per station, every crossing plus the wedge-crest reference the
// anchor ranks against — so the candidate set and the pick are separable.
// Same march, same opts, same shelter switch: this is the bake's own physics,
// not a twin of it (MEASUREMENT_LESSONS 4).
export function breakCandidates(spotName, xRange, opts, stride = 4) {
  if (!spotName) return null;
  const [x0, x1] = xRange;
  const fit = (opts.bedShape || 0) === 0 ? reefFitFor(spotName) : null;
  const xAtI = (i) => x0 + (x1 - x0) * (i / (BREAK_N - 1));
  const tanB = fit ? Math.tan(fit.betaDeg * Math.PI / 180) : 0;
  const zcAt = (x) => (fit ? fit.zRef + tanB * (x - 24) : 0);
  // the anchor index bakeBreakLine seeds from, resolved the same way
  let i0 = Math.round(((24 - x0) / (x1 - x0)) * (BREAK_N - 1));
  i0 = Math.min(Math.max(i0, 0), BREAK_N - 1);
  const at = (i) => markBreakCrossings(spotName, xAtI(i), opts);
  for (let d = 0; d < BREAK_N && !at(i0).crossings.length; d++)
    i0 = Math.min(Math.max(i0 + (d % 2 ? d : -d), 0), BREAK_N - 1);
  const stations = [];
  for (let i = 0; i < BREAK_N; i += stride) {
    const r = at(i);
    stations.push({ i, x: xAtI(i), zc: zcAt(xAtI(i)), crossings: r.crossings, fallback: r.fallback });
  }
  const a = at(i0);
  return {
    anchorI: i0, anchorX: xAtI(i0), anchorZc: zcAt(xAtI(i0)),
    anchorCrossings: a.crossings, anchorFallback: a.fallback,
    anchorPick: a.crossings.length
      ? a.crossings.reduce((b, z) => Math.abs(z - zcAt(xAtI(i0))) < Math.abs(b - zcAt(xAtI(i0))) ? z : b)
      : a.fallback,
    stations,
  };
}

// Returns { texture, x0, x1 } or null when the site has no bathymetry.
export function bakeBreakLine(spotName, xRange, opts) {
  activeBreakSpotName = spotName || null;
  if (!spotName) return null;
  const [x0, x1] = xRange;
  // Direction belongs in the key: the peel constraint below consumes
  // opts.peel.phiRad, so two bakes that differ only in direction are two
  // different lines. Same style as bakeRefraction's key (swellDeg member).
  // `null` when peeldir is off, which is its own distinct cache state.
  const peelPhi = opts.peel ? opts.peel.phiRad : null;
  const key = [spotName, x0, x1, opts.H0, opts.T, opts.tide, opts.bedShape, peelPhi,
               SHELTER_ON ? 'shel' : 'flat', densityLineOn ? 'dens' + densityLineOn : 'inst'].join('|');
  if (breakTex && key === breakKey) return { texture: breakTex, x0, x1 };

  const rgba = new Uint8Array(BREAK_N * 4);
  const xAtI = (i) => x0 + (x1 - x0) * (i / (BREAK_N - 1));
  // ---------- BRANCH FOLLOWING (2026-08-11 — the V fix, part 3) ----------
  // The criterion can have several crossings per station, and the seaward-most
  // rule hands the line to whichever outer patch clears it — measured at
  // Sharks as a 100 m seaward V mid-stage that the slew limit could only turn
  // into rate-limited ramps (branch selection is not a continuity problem).
  // With the synthetic reef active, the DECLARATION picks the branch at one
  // anchor station — the crossing nearest the fitted wedge crest — and
  // continuity, which is a property of a real crest, propagates the choice
  // outward. Physics still proposes every crossing; authorship only chooses
  // among them at a single point (MODEL.md 4.5). Plane/measured beds keep the
  // seaward-most rule: they are the no-reef controls, and changing their
  // semantics would blunt the A/B.
  const fit = opts.bedShape === 0 ? reefFitFor(spotName) : null;
  if (fit) {
    const all = [];
    for (let i = 0; i < BREAK_N; i++)
      all.push(densityLineOn ? densityCandidates(spotName, xAtI(i), opts)
                             : markBreakCrossings(spotName, xAtI(i), opts));
    const tanB = Math.tan(fit.betaDeg * Math.PI / 180);
    const zcAt = (x) => fit.zRef + tanB * (x - 24);   // REEF_ANCHOR_X
    // anchor: the station nearest the wedge anchor that has any crossing
    let i0 = Math.round(((24 - x0) / (x1 - x0)) * (BREAK_N - 1));
    i0 = Math.min(Math.max(i0, 0), BREAK_N - 1);
    for (let d = 0; d < BREAK_N && !all[i0].crossings.length; d++)
      i0 = Math.min(Math.max(i0 + (d % 2 ? d : -d), 0), BREAK_N - 1);
    const nearest = (cands, ref) => cands.reduce((b, z) => Math.abs(z - ref) < Math.abs(b - ref) ? z : b);
    // ANCHOR BAND: TRIED AND FALSIFIED 2026-08-13 — do not retry without new
    // information.
    // The proposed deterministic fix for the low-H0 branch flips was to declare
    // that "the reef's line lies within one flank width of the reef's crest"
    // and rank candidates by that band (at the anchor, then at every station).
    // Both forms measured BIT-IDENTICAL to default, at bands from 45 m down to
    // 1 m — with the flag proven live first (it reported the band the bake
    // actually used), so this is an inert mechanism, not an unwired one.
    // Why it cannot work: __pointbreak.crestOffset() measures the drawn line at
    // a median of 40-191 m from the fitted wedge crest, so the in-band set is
    // empty at most stations and the unfiltered fallback runs everywhere. The
    // band's premise — that the line is near the crest — is false on exactly
    // the spots that need help. That is the ROOT DEFECT restated: the reef does
    // not own the line, so a declaration phrased in the reef's terms has
    // nothing to select among. See WEB_THREE_SPEC "The anchor band, falsified".
    if (densityLineOn === 2) {
      // dline=2: the density MODE is the line — no anchor, no selection, so
      // no knife-edge to flip. Persistence across the ladder is the authority.
      for (let i = 0; i < BREAK_N; i++)
        breakArr[i] = all[i].crossings.length ? all[i].mode : all[i].fallback;
    } else {
      breakArr[i0] = all[i0].crossings.length ? nearest(all[i0].crossings, zcAt(xAtI(i0))) : all[i0].fallback;
      for (let i = i0 + 1; i < BREAK_N; i++)
        breakArr[i] = all[i].crossings.length ? nearest(all[i].crossings, breakArr[i - 1]) : breakArr[i - 1];
      for (let i = i0 - 1; i >= 0; i--)
        breakArr[i] = all[i].crossings.length ? nearest(all[i].crossings, breakArr[i + 1]) : breakArr[i + 1];
    }
  } else {
    for (let i = 0; i < BREAK_N; i++) breakArr[i] = markBreak(spotName, xAtI(i), opts);
  }
  // ---------- SLEW LIMIT (2026-08-11 — the V fix, part 2) ----------
  // Continuity is physics, not smoothing: a 60-100 m crest cannot break 150 m
  // discontinuously between two stations 4.7 m apart. markBreak takes the
  // seaward-most crossing, so wherever an outer patch trips the criterion the
  // line TELEPORTS to it and back (measured 46-180 m single-texel jumps; the
  // A-frame V is two zippers running off such a jump). Limit the step between
  // adjacent texels to SLEW_M_PER_M. 3.0 m of z per m of x preserves any
  // honest line up to atan(3.0) = 71.6 deg — above the steepest alpha target
  // (Privates, 70; the first cut used 2.0 and clamped Sharks' 66 deg line to
  // 63.4, which is how "well above every target" got falsified by its own
  // measurement) — while still capping teleports at ~14 m against the 46-180 m
  // they were. Forward then backward pass, so the bound holds in both
  // directions and neither stage end is privileged. Unlike the 90 m smoother
  // (#smooth), slopes below the limit pass through UNTOUCHED — the ~5 m/step
  // peel signal survives.
  const SLEW_M_PER_M = 3.0;
  {
    const dxTex = (x1 - x0) / (BREAK_N - 1);
    const maxStep = SLEW_M_PER_M * dxTex;
    for (let i = 1; i < BREAK_N; i++)
      breakArr[i] = Math.min(Math.max(breakArr[i], breakArr[i - 1] - maxStep), breakArr[i - 1] + maxStep);
    for (let i = BREAK_N - 2; i >= 0; i--)
      breakArr[i] = Math.min(Math.max(breakArr[i], breakArr[i + 1] - maxStep), breakArr[i + 1] + maxStep);
  }
  // ---------- SECTION GAP (2026-08-14 — the V, classified in-render) ----------
  // Where the final line rides the slew clamp, the step between texels is a
  // branch teleport turned into a ramp — a line-TRANSPORT artifact, not a
  // breaking crest (derivedAlphaDeg reads 52-72 deg there, above the local
  // refraction ceiling). MODEL.md 4.5 call: a steep line segment means NO
  // BREAKING — the wave passes through unbroken, a section gap — rather than
  // a wrapped crest. Threshold 2.9 mirrors measure_alpha_regimes.mjs /
  // stageAlpha(): it catches the pinned run without catching an honest steep
  // stretch (Privates' 70 deg target is tan(70) = 2.75). Both endpoints of a
  // pinned step are flagged so the mask covers the whole ramp.
  gapArr.fill(0);
  {
    const dxTex = (x1 - x0) / (BREAK_N - 1);
    for (let i = 1; i < BREAK_N; i++)
      if (Math.abs(breakArr[i] - breakArr[i - 1]) / dxTex >= GAP_SLOPE) { gapArr[i] = 1; gapArr[i - 1] = 1; }
  }
  // Feather the mask over ~3 texels (~14 m on a 600 m bake): a 0/255 step
  // interpolates across ONE texel and prints a razor vertical cut where the
  // crash resumes — the same hard-edge artifact class as the Psi-freeze foam
  // (2026-08-13). Distance transform, then a ramp: 0 inside the gap, full
  // breaking 3 texels out. gapArr itself stays binary for the instruments.
  const GAP_FEATHER_TEX = 3;
  const gapDist = new Float32Array(BREAK_N).fill(BREAK_N);
  for (let i = 0; i < BREAK_N; i++) if (gapArr[i]) gapDist[i] = 0;
  for (let i = 1; i < BREAK_N; i++) gapDist[i] = Math.min(gapDist[i], gapDist[i - 1] + 1);
  for (let i = BREAK_N - 2; i >= 0; i--) gapDist[i] = Math.min(gapDist[i], gapDist[i + 1] + 1);
  for (let i = 0; i < BREAK_N; i++) {
    const u = Math.min(Math.max((breakArr[i] - BREAK_Z_MIN) / (BREAK_Z_MAX - BREAK_Z_MIN), 0), 1);
    const q = Math.round(u * 65535);
    rgba[i * 4] = (q >> 8) & 255; rgba[i * 4 + 1] = q & 255;
    rgba[i * 4 + 2] = Math.round(Math.min(gapDist[i] / GAP_FEATHER_TEX, 1) * 255);
    rgba[i * 4 + 3] = 255;
  }
  // ---------- DIRECTION: the declaration constrains the derivation ----------
  // MODEL.md 4.5. The site is a right. Depth proposes where the wave breaks;
  // it cannot propose which WAY the wave peels, because a measured seabed does
  // not encode that and no bounded additive reef can make it. Measured: fitting
  // alpha over the full stage instead of 32 m of it made the A-frame count
  // WORSE (9/18 -> 13/18), because the local slope of the depth locus wanders
  // whatever the mean is fitted to.
  //
  // So constrain it, minimally. The breakpoint is the crest/line crossing, and
  // along the line the crest label is (up to the positive factor k)
  //     Q(x) = x*sin(phi) + (z_b(x) + coastCurve(x))*cos(phi)
  // The crossing marches +x wherever dQ/dx > 0. Enforcing Q non-decreasing by a
  // running max is the closest line to the depth-derived one that never
  // reverses: it leaves every station where the raw locus already peels the
  // right way untouched, and flattens only the reversals — into dQ/dx = 0,
  // which is a CLOSEOUT section, not an invented wave. A point break that goes
  // momentarily tangent closes out; it does not sprout a left.
  //
  // The cost, stated: at those stations the break line is no longer purely
  // depth-derived. That is the rule working as intended, not a violation of it.
  // ---------- smooth the locus at the WAVE's scale ----------
  // Independent of the direction constraint below, and justified on its own:
  // a crest is 60-100 m long and cannot break at a 5 m wiggle in the DEM any
  // more than it refracts off a pebble, so sub-wavelength structure in z_b is
  // sampling noise. And that noise is AMPLIFIED: the bed slopes at ~1:75 here,
  // so the measured 0.31-0.93 m elevation residual displaces the break crossing
  // by 22-70 m. The peel signal the reef is fitted for is ~5 m of z per bake
  // step, so the noise runs 4-13x larger than the signal it is meant to carry.
  const smoothM = opts.smoothM || 0;
  if (smoothM > 0) {
    const half = Math.max(1, Math.round((smoothM / 2) / ((x1 - x0) / (BREAK_N - 1))));
    const sm = new Float32Array(BREAK_N);
    for (let i = 0; i < BREAK_N; i++) {
      let acc = 0, n = 0;
      for (let j = i - half; j <= i + half; j++) {
        const k = Math.min(Math.max(j, 0), BREAK_N - 1);
        acc += breakArr[k]; n++;
      }
      sm[i] = acc / n;
    }
    for (let i = 0; i < BREAK_N; i++) {
      breakArr[i] = sm[i];
      const u2 = Math.min(Math.max((sm[i] - BREAK_Z_MIN) / (BREAK_Z_MAX - BREAK_Z_MIN), 0), 1);
      const q2 = Math.round(u2 * 65535);
      rgba[i * 4] = (q2 >> 8) & 255; rgba[i * 4 + 1] = q2 & 255;
    }
  }

  const peel = opts.peel || null;
  if (peel) {
    const sp = Math.sin(peel.phiRad), cp = Math.cos(peel.phiRad);
    const xAt = (i) => x0 + (x1 - x0) * (i / (BREAK_N - 1));
    const qOf = (i, z) => xAt(i) * sp + (z + peel.curveAt(xAt(i))) * cp;
    let qPrev = qOf(0, breakArr[0]);
    for (let i = 1; i < BREAK_N; i++) {
      const q = qOf(i, breakArr[i]);
      if (q < qPrev) {
        // flatten to the running max: solve Q = qPrev for z at this station
        breakArr[i] = (qPrev - xAt(i) * sp) / cp - peel.curveAt(xAt(i));
        const u2 = Math.min(Math.max((breakArr[i] - BREAK_Z_MIN) / (BREAK_Z_MAX - BREAK_Z_MIN), 0), 1);
        const q2 = Math.round(u2 * 65535);
        rgba[i * 4] = (q2 >> 8) & 255; rgba[i * 4 + 1] = q2 & 255;
      } else {
        qPrev = q;
      }
    }
  }

  if (breakTex) breakTex.dispose();
  breakTex = new THREE.DataTexture(rgba, BREAK_N, 1, THREE.RGBAFormat);
  breakTex.magFilter = THREE.NearestFilter;   // lerp happens in the shader
  breakTex.minFilter = THREE.NearestFilter;
  breakTex.generateMipmaps = false;
  breakTex.needsUpdate = true;
  breakKey = key;
  return { texture: breakTex, x0, x1 };
}

// CPU twin of the shader's lookup, for the rider and the HUD.
export function breakZAt(x, x0, x1) {
  const f = Math.min(Math.max((x - x0) / (x1 - x0), 0), 1) * (BREAK_N - 1);
  const i = Math.min(Math.floor(f), BREAK_N - 2);
  return breakArr[i] + (breakArr[i + 1] - breakArr[i]) * (f - i);
}

// Explicitly retained line-only diagnostic. This is a world-space bearing,
// NOT a peel angle: it contains no information about the crest orientation.
export function legacyBreakLineAngleDeg(x, x0, x1) {
  const e = 3 * (x1 - x0) / BREAK_N;
  const dz = breakZAt(x + e, x0, x1) - breakZAt(x - e, x0, x1);
  return Math.abs(Math.atan2(dz, 2 * e) * 180 / Math.PI);
}

// Canonical signed peel readout for the baked line. The default phase is the
// latest Psi bake for the same spot. On the explicit Psi-off arm, fall back to
// the model's documented 9-degree breaking-incidence reference, still in the
// measured contour frame; even that fallback remains crest-relative rather
// than quietly reverting to atan(dz/dx).
export function derivedPeelGeometry(x, x0, x1, { omega = null } = {}) {
  const e = 3 * (x1 - x0) / BREAK_N;
  let phaseAt;
  if (activeBreakSpotName && refrSpotName === activeBreakSpotName) {
    phaseAt = (px, pz) => refrKappa * px + psiSample(
      refrPsi, pz + spotContourCurve(activeBreakSpotName, px),
      REFR_ZC_MIN, REFR_ZC_MAX);
  } else {
    const phi = PHI_BREAK_DEG * Math.PI / 180;
    phaseAt = (px, pz) => px * Math.sin(phi)
      + (pz + spotContourCurve(activeBreakSpotName, px)) * Math.cos(phi);
  }
  return signedPeelGeometryAt({
    x, breakZAt: (px) => breakZAt(px, x0, x1), phaseAt, omega,
    lineStep: e, phaseStep: 1,
  });
}

export function derivedAlphaDeg(x, x0, x1) {
  return derivedPeelGeometry(x, x0, x1)?.alphaDeg ?? NaN;
}

// Is this station inside a baked section gap? Nearest-texel readback of the
// same flags the texture's B channel carries, for instruments (lineProbe).
export function breakGapAt(x, x0, x1) {
  const f = Math.min(Math.max((x - x0) / (x1 - x0), 0), 1) * (BREAK_N - 1);
  return gapArr[Math.round(f)] === 1;
}

// ---------- refraction: Snell over the measured depth profile ----------
// MODEL.md 2.4. Crests were rotated by a CONSTANT incidence, so they stayed
// oblique right into the shallows and read as "sideways". Real crests turn to
// follow the contours as they shoal (Cutler & Sethi 1995 do this by growing k
// as depth falls). With contours shore-parallel — which is what the contour
// frame asserts — the alongshore wavenumber is conserved exactly:
//
//   kappa = k0*sin(phi0) = const           (Snell)
//   kz(z) = sqrt(k(z)^2 - kappa^2)
//   S(x,z) = kappa*x + Psi(z),  Psi(z) = integral of kz
//   theta  = omega*t - S
//
// Psi is one-dimensional and only changes with spot/T/tide/swell direction, so
// it bakes to a 256-sample table exactly like the break line above.
const REFR_N = 256;
export const REFR_ZC_MIN = -260, REFR_ZC_MAX = 170;
let refrTex = null, refrKey = '', refrSpotName = null;
const refrPsi = new Float32Array(REFR_N);
let refrKappa = 0, refrPsiMin = 0, refrPsiMax = 1;

// Returns { texture, kappa, psiMin, psiMax } or null with no bathymetry.
// The maths lives in dispersion.js (pure, THREE-free, node-testable); this
// function owns only the bathymetry sampling and the texture packing.
export function bakeRefraction(spotName, {
  T, tide = 0, bedShape = 0, swellDeg = 50, referenceDepthM = null, xRef = 0,
} = {}) {
  if (!spotName) return null;
  refrSpotName = spotName;
  const key = refractionCacheKey({
    spotName, T, tide, bedShape, swellDeg, referenceDepthM, xRef,
  });
  if (refrTex && key === refrKey) {
    return { texture: refrTex, kappa: refrKappa, psiMin: refrPsiMin, psiMax: refrPsiMax };
  }
  const omega = 2 * Math.PI / T;
  const kappa = referenceAlongshoreKappa(omega, swellDeg, referenceDepthM);
  const wl = MSL_ABOVE_NAVD88 + tide;

  const baked = integratePsi({
    elevAt: (zc) => bedElevBlended(spotName, xRef, zc, bedShape),
    waterLevel: wl, omega, kappa,
    zMin: REFR_ZC_MIN, zMax: REFR_ZC_MAX, n: REFR_N,
  });
  refrPsi.set(baked.psi);
  refrPsiMin = baked.psiMin;
  refrPsiMax = baked.psiMax;
  const span = Math.max(refrPsiMax - refrPsiMin, 1e-6);

  const rgba = new Uint8Array(REFR_N * 4);
  for (let i = 0; i < REFR_N; i++) {
    const q = Math.round(Math.min(Math.max((refrPsi[i] - refrPsiMin) / span, 0), 1) * 65535);
    rgba[i * 4] = (q >> 8) & 255; rgba[i * 4 + 1] = q & 255; rgba[i * 4 + 3] = 255;
  }
  if (refrTex) refrTex.dispose();
  refrTex = new THREE.DataTexture(rgba, REFR_N, 1, THREE.RGBAFormat);
  refrTex.magFilter = THREE.NearestFilter;
  refrTex.minFilter = THREE.NearestFilter;
  refrTex.generateMipmaps = false;
  refrTex.needsUpdate = true;
  refrKey = key;
  refrKappa = kappa;
  return { texture: refrTex, kappa, psiMin: refrPsiMin, psiMax: refrPsiMax };
}

// CPU twin of the shader lookup (rider, audio, HUD).
export function psiAt(zc) {
  return psiSample(refrPsi, zc, REFR_ZC_MIN, REFR_ZC_MAX);
}

// Invert Psi (monotonic non-decreasing) — the rider needs the contour position
// of a given crest phase.
export function zcAtPsi(target) {
  return zcAtPsiIn(refrPsi, target, REFR_ZC_MIN, REFR_ZC_MAX);
}

// Local incidence from shore-normal, radians — the readout that says whether
// the swell has actually straightened out by the time it breaks.
export function incidenceAt(spotName, zc, {
  T, tide = 0, bedShape = 0, swellDeg = 50, referenceDepthM = null, xRef = 0,
} = {}) {
  const omega = 2 * Math.PI / T;
  const depth = MSL_ABOVE_NAVD88 + tide - bedElevBlended(spotName, xRef, zc, bedShape);
  return dispIncidenceAt(omega, depth,
    referenceAlongshoreKappa(omega, swellDeg, referenceDepthM));
}

// Local wavelength at a station, metres — the HUD readout and the number the
// M6 part 3 acceptance is measured against.
export function wavelengthAtStation(spotName, zc, { T, tide = 0, bedShape = 0, xRef = 0 } = {}) {
  const depth = MSL_ABOVE_NAVD88 + tide - bedElevBlended(spotName, xRef, zc, bedShape);
  return wavelengthAt(2 * Math.PI / T, depth);
}

// ---------- Iribarren readout (M6 part 2) ----------
// Mean bottom slope of the SUBMERGED-fit plane, degrees. The A/B plane and
// this share one fit, so the number the HUD reports is the number the
// counterfactual swaps in.
export function planeSlopeDeg(spotName) {
  const pf = PP_DEPTH_DATA.patches[spotName]?.planeFit;
  if (!pf) return null;
  return Math.atan(Math.hypot(pf[1], pf[2])) * 180 / Math.PI;
}

// xi = tan(beta) / sqrt(H0/L0), deep-water form (Battjes 1974): spilling
// below 0.5, plunging 0.5-3.3. Returns null for the unmapped site, which has
// no measured slope to compute one from.
//
// This is a READOUT, not a driver. Every preset is authored more plunging than
// its bathymetry supports (0.19-0.33 measured against 0.35-1.15 authored), so
// feeding it into `plunge` today would zero the lip on all seven. It becomes
// the driver when M5's reef raises the local slope enough for it to mean
// something. See WEB_THREE_SPEC.md M6 part 2.
export function iribarrenMeasured(spotName, { H0, T }) {
  const beta = planeSlopeDeg(spotName);
  if (beta === null || !(H0 > 0) || !(T > 0)) return null;
  const L0 = G * T * T / (2 * Math.PI);
  return Math.tan(beta * Math.PI / 180) / Math.sqrt(H0 / L0);
}
