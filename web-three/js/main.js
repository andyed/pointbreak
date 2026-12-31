// pointbreak web-three — M1: displaced PlaneGeometry over the shared model
// GLSL with the full shading pass (detail normals, fresnel+glitter, sss,
// foam-in-surface, aerial perspective). Rate-independent: simulation
// time advances by wall dt * state.speed and is the only clock the shaders see.
//
// Params + presets come from shared/params.js (single source of truth).
// Keys: docs/CONTROLS.md.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { makeState, applyPreset, PRESETS, describeGeoState, PARAM_DEFS,
         reefWindowKnots, PEEL_FLOOR, peelFloorH0 } from '../../shared/params.js';
import { GRID_VERT, GRID_FRAG, SKY_VERT, SKY_FRAG, BED_VERT, BED_FRAG, KELP_FOREST_VERT, KELP_FOREST_FRAG, KELP_FOREST_COUNT,
         SPRAY_VERT, SPRAY_FRAG, CURTAIN_VERT, CURTAIN_FRAG, SPLASHUP_VERT, SPLASHUP_FRAG,
         PLUME_VERT, PLUME_FRAG,
         SURFACE_PRELUDE, SURFACE_GLSL } from './shaders.js';
import { TUBE_VERT, TUBE_FRAG, TUBE_SEG_X, TUBE_SEG_U, TUBE_SPAN_M } from './tube.js';
import { makeSurferMesh, updateSurfer } from './surfer.js';
import { makeSurfaceQuery } from './surface-query.js';
import { makeCameraQuery } from './camera-query.js';
import { compileFor } from './compile.js';
import { makeCameraWater } from './camera-water.js';
import { createBreakingFoamVolume } from './breaking-foam-volume.js';
import { createBuildingsLayer } from './buildings.js';
import { createPathsLayer } from './paths.js';
import { createTreesLayer } from './trees.js';
import { setAudioEnabled, toggleAudio, isAudioEnabled, updateAudio } from './sound.js';
import { coastCurve, coastCurveSlope, swellPhi, peelAngleAt, m4RideSolve, contourZ, rayPhase,
         wavePhaseAt, rayS, oceanH as oceanHJS, surferState as surferStateJS,
         SET_DEPTH, SET_DEPTH_LEGACY, LAM, SET_ANCHOR_S, setEnv, setEnvAt, reefWindow, sectionShift,
         setVis, getVis, DEFAULT_VIS, EXAGGERATED_VIS } from './model-js.js';
import { iribarrenMeasured, GAP_SLOPE } from './bed.js';
import { G } from './dispersion.js';
import { applyBed, EMPTY_BED, BED_GRID, MSL_ABOVE_NAVD88, cliffTop, TIDE_RANGE, tideLabel,
         bakeBreakLine, breakZAt, derivedAlphaDeg, breakGapAt, BREAK_Z_MIN, BREAK_Z_MAX,
         reefFitFor, reefActivationH0, bakeRefraction, REFR_ZC_MIN, REFR_ZC_MAX,
         wavelengthAtStation, psiAt, PEEL_SMOOTH_M, setLocusSmoothing,
         setReefNose, REEF_NOSE_FRAC_TUNED,
         setReefAmp, setReefFlank, getReefShape, reefAudit, setReefFitMode,
         setShelter, getShelter, setDensityLine, breakCandidates,
         breakExcessProfile, setOnsetMerge, getOnsetMerge,
         cameraFloorY, UNMAPPED_DIP_M, bedElevAt, bedReefAnomalyAt } from './bed.js';
import { makeSection, sectionProfile } from './section.js';
import { installEssayBridge } from './essay-bridge.js';
import { derivedOceanForcing, describeForcing } from './forcing.js';
import { applyConditionDay, nextGoodDay, CONDITION_DAYS } from './conditions.js';
import { burnoffFog } from './fog.js';
import { createFftSea } from './fft-sea.js';
import { createFoamField } from './foam-field.js';
import { MONTHLY_OCEAN, MONTHLY_OCEAN_PCT, getMonthlyOcean } from '../../data/climatology/pp_monthly_ocean.js';
import { parseClock, formatClock, clockState, tideTrendAt, AUTHORED_SUN_STAGE, sunStageDir, sunVisibility,
         nightLightAmount, litDirection } from './clock.js';
import { createTideStrip, reefTideStatus } from './tide-strip.js';
import { windState, AUTHORED_WIND_STAGE, whitecapCoverage } from './wind.js';
import { createCrestEdge, MAX_HALF_COLUMNS } from './crest-breakup.js';
import { VEIL_VERT, VEIL_FRAG, VEIL_COUNT, veilSeeds } from './crest-veil.js';
import { coverScale, clearStation } from './camera-framing.js';
import { createGestureTracker } from './saver-gestures.js';
import {
  FLY_SPRINT_MULT, GLIDE_DURATION_S, FOLLOW_ZOOM_MIN, FOLLOW_ZOOM_MAX,
  ORBIT_MIN_DISTANCE, ORBIT_MAX_DISTANCE, REGION_BOUNDS,
  quinticSmootherstep, flyBaseSpeed, classifyFlyKey, shouldYieldToSurferTrim,
  computeFlyAxes, stepFlyVelocity, clearOrbitMomentum, applySphericalOrbitOffset,
  stepZoomMultiplier, intersectWaterOrBed, resolveMaxPolarAngle,
  resolveRegionBounds, clampTargetToRegion, clampEyeToRegion,
  stepBoundedFlyMotion, enforceOrbitRegionBounds,
} from './camera-controls.js';
import { fetchTodaysOcean, cachedOcean, applyOcean, describeOcean, LIVE_SET_PEAK_FACTOR } from '../../shared/cdip.js';
import {
  fetchLiveWind, cachedLiveWind, fetchLiveWaterLevel, cachedLiveWaterLevel,
  clampLiveWaterLevel, LIVE_WATER_RANGE,
} from '../../shared/live-weather.js';
import { readHashParams, readSceneParams, shouldShowControls, parseSpeedParam, parseFidelityLook,
         writeHashParams, needsReloadForHash, isWaterOnlyEdit, ROUND_TRIP_PARAMS,
         parseWrapWidth, wrapWidthSeconds, parseVisualGain } from './url-params.js';
import { foamLook } from './foam-rolls.js';
import { ORIGINAL_INTENT, waterIntentFromParams, waterIntentToParams, resolveWaterIntent,
         isOriginalWater, waterIntentLabel, selectWaterProfile } from './water-detail.js';
import { create as createFisheyeMenu } from '../vendor/fisheye/fisheye-menu.js';
import { PP_GEO_DATA } from '../../data/model/pp_geo_profiles.js';
import {
  directionPhaseForSpot, parseDirectionParam, refractionDirectionOptions,
} from './incident-direction.js';

// ---------- stage ----------
// ~600x500 m world window, same coordinates as web/: x along the coast
// (zipper peels +x), z shoreward. Centered on the break at the origin, biased
// +10 m shoreward to match web/'s drone framing (z = -uv.y*170 + 10).
const STAGE_W = 600, STAGE_D = 500, STAGE_Z0 = 10;
// Where the horizontal-offset bound starts saturating, as a FRACTION of the
// live ceiling (shaders.js: min(OFF_MAX_M, S/k) — a length the wave supplies,
// not a constant). A fraction rather than metres because the ceiling moves
// with the local wavenumber: 0.75 against the old flat 20 m reproduces the
// 15 m knee the first cut shipped, and against the shoaling ceiling it stays
// in the same relative place instead of drifting toward it.
const OFF_KNEE_FRAC = 0.75;
// Drone obliquity. The tilt is measured OFF NADIR (0 = straight down), which
// is the drone-operator convention and the one the "not fully top down"
// framing note used. The station is derived from it rather than authored, so
// the angle is the knob and the geometry follows: 15 deg at 365 m puts the
// camera 97.8 m shoreward of what it looks at, against the 40 m (6.25 deg) it
// stood at before. If this ever wants to be an angle above the HORIZON
// instead, it is DRONE_ALT_M / tan(angle) and the constant below is the only
// line that changes.
const DRONE_ALT_M = 365;
const DRONE_TILT_DEG = 15;
const DRONE_OFFSET_M = DRONE_ALT_M * Math.tan(DRONE_TILT_DEG * Math.PI / 180);
// Cover camera (the close-up). Standoff is the one knob worth touching: at
// 16 m a ~5 m crest subtends most of a 28 deg frame, which is the cover crop.
// Eye height is near the surface on purpose — a lip reads as an overhang only
// against a low horizon — and the aim sits a little above still water so the
// frame carries the lip rather than centring on the trough.
const COVER_STANDOFF_M = 16;
const COVER_EYE_M = 2.4;
const COVER_AIM_Y_M = 3.2;
// First-person surfer rig. Eye height is above the board (the rider is in a
// compressed stance), not above still water; the authoritative surface query
// supplies that moving datum. Wide enough to preserve peripheral wave motion
// without a fisheye read. Structural roll is heavily attenuated and capped in
// updatePovCam — the board follows the face, the viewer's vestibular system
// does not.
const POV_EYE_ABOVE_BOARD_M = 1.08;
const POV_EYE_FORWARD_M = 0.18;
const POV_FOV_DEG = 72;
const POV_NEAR_M = 0.12;
const POV_TAU_S = 0.10;
const POV_MAX_ROLL_RAD = 8 * Math.PI / 180;
// ---------- quality tiers ----------
// MEASURED 2026-08-12 (GPU timer queries, not wall clock — wall clock is
// rAF-capped on a fast machine and reports 8.3 ms for every configuration):
// GPU time scales LINEARLY with water-grid triangles — full 4.37 ms, half
// 2.00, quarter 0.90 — while 4x the pixels cost only 1.57x. The seabed mesh is
// free (0.98 vs 0.90 with it hidden). So this app is vertex-bound, not
// fill-bound, and the naive fallback (drop the resolution) would buy almost
// nothing: grid density is the lever. Tiers halve triangles roughly 2x a step.
const QUALITY_TIERS = [
  { name: 'high',   segX: 512, segZ: 384 },
  { name: 'medium', segX: 362, segZ: 272 },
  { name: 'low',    segX: 256, segZ: 192 },
  { name: 'potato', segX: 181, segZ: 136 },
];
let qualityIdx = 0;          // set from #q= below, else auto-tuned at runtime
let qualityLocked = false;   // #q= pins the tier and disables auto-fallback
let SEG_X = QUALITY_TIERS[0].segX, SEG_Z = QUALITY_TIERS[0].segZ;
{   // parse #q= before the geometry is built; full hash parsing happens later
  const q = readHashParams().get('q');
  if (q) {
    const i = QUALITY_TIERS.findIndex((t) => t.name === q.toLowerCase());
    if (i >= 0) { qualityIdx = i; qualityLocked = true; SEG_X = QUALITY_TIERS[i].segX; SEG_Z = QUALITY_TIERS[i].segZ; }
  }
}
// #roller= is a BUILD decision as well as a gain (same early read as #q=, for
// the same reason: the material is compiled before the full hash parse). The
// transported-crash GLSL is under #ifdef ROLLER in model-glsl/shaders, so a
// page booted without the flag compiles the pristine shader text — a uniform
// branch alone was measured to move 1-3 default pixels by 1-12 levels against
// the pristine tree (compiler contraction around the inserted blocks). The
// gain itself (u_roller) is applied in applyHashParams and can be toggled live
// through __pointbreak.setRoller, but only a ROLLER build reads it.
const ROLLER_BUILD = (() => {
  const v = parseFloat(readHashParams().get('roller'));
  return Number.isFinite(v) && v > 0;
})();
// #facetdebug= is a BUILD flag for the same reason: the lip-facet diagnostic
// views in GRID_FRAG sit under #ifdef FACETDEBUG so a page booted without the
// flag compiles the shipped program text unchanged
// (docs/research/LIP_FACETS_2026-09-24.md).
const FACETDEBUG_BUILD = (() => {
  const v = parseInt(readHashParams().get('facetdebug'), 10);
  return Number.isFinite(v) && v > 0;
})();
// #underside=0 is the same kind of BUILD flag: the fold-underside cull in
// GRID_FRAG sits under #ifdef FOLDCULL (LIP_FACETS_2026-09-24 fix arm).
const FOLDCULL_BUILD = readHashParams().get('underside') === '0';
// #tube=1 is a BUILD decision for the same reason (2026-09-24): the swept
// breaker ribbon (tube.js) and the grid's handover to it live under
// `#ifdef TUBE` in shaders.js, so a default boot compiles the pristine text
// and draws no ribbon. u_tube is the live gain inside a TUBE build
// (__pointbreak.setTube), so the A/B can be taken in one page session.
const TUBE_BUILD = readHashParams().get('tube') === '1';
// #sectioncurl=1 and #gapfix=1 (SECTION_CURL_2026-09-24) are BUILD flags for
// the same reason: the effective-xi routing (model-glsl xiAt/plungeAt) and the
// pocket/crest gap gate sit under `#ifdef SECTION_CURL` / `#ifdef GAP_FIX`,
// and a default boot compiles the shipped text character for character. A
// uniform-only version was measured at 4-6 default pixels by 1/255 and one
// float ulp of displaced z against pristine main. u_sectionCurl / u_gapFix are
// the live gates inside the respective builds.
// One reviewable breaking-water variant; the existing experiments remain
// independently addressable. The fragment is boot-only and survives UI edits.
const BREAKING_BUILD = readHashParams().get('breaking') === '1';
const SECTION_CURL_BUILD = BREAKING_BUILD || readHashParams().get('sectioncurl') === '1';
const GAP_FIX_BUILD = BREAKING_BUILD || readHashParams().get('gapfix') !== '0';
// Every material that compiles the model text takes the same pair, so the
// grid, the spray, the curtain, the ribbon, the thrown sheet, the plume and
// the instrument all read one surface. Standalone section/tube experiments
// retain the historical rider-query flags; the breaking bundle also passes
// these defines to the rider so it reads the compact body it is riding.
// #scoop=1 (lip-to-trough-curve review flag, default OFF) is a BUILD flag for
// the same reason: the pocket scoop (model-glsl pocketScoopWindow/Reach, the
// slide in choppyPos) sits under `#ifdef POCKET_SCOOP`, so a default boot
// compiles the shipped text. `#scoop=<g>` takes a gain in (0, 1.3]; u_scoop
// is the live gain inside a scoop build (__pointbreak.setScoop), 0 = no slide.
const SCOOP_BUILD = (() => {
  const v = parseFloat(readHashParams().get('scoop'));
  return Number.isFinite(v) && v > 0;
})();
const SCOOP_DEFINES = SCOOP_BUILD ? { POCKET_SCOOP: 1 } : {};
const SECTION_DEFINES = Object.assign({}, SECTION_CURL_BUILD ? { SECTION_CURL: 1 } : {},
                                          GAP_FIX_BUILD ? { GAP_FIX: 1 } : {},
                                          BREAKING_BUILD ? { BREAKING_BODY: 1, BORE: 1 } : {},
                                          SCOOP_DEFINES);
// #crash= (2026-09-24): the impact PLUME, a separate mesh + material
// (shaders.js PLUME_VERT/FRAG). Same early read as #roller for the same
// reason — the mesh is built before the full hash parse — but it is NOT a
// grid define: the plume material compiles the roller symbols privately, so
// the grid shader text is untouched and a default boot builds no mesh.
const CRASH_BUILD = (() => {
  const v = parseFloat(readHashParams().get('crash'));
  return Number.isFinite(v) && v > 0;
})();
// #bore= (2026-09-24): the AERATED WEDGE — the bore behind the head as a body
// on the front face, riding with the crest (model-glsl boreWedgeAt, GRID_FRAG
// wedge material). A BUILD flag for the #roller reason: every bore symbol sits
// under #ifdef BORE so a default boot compiles the pristine shader text. u_bore
// is the live gain inside a BORE build (__pointbreak.setBore).
const BORE_BUILD = (() => {
  const v = parseFloat(readHashParams().get('bore'));
  return BREAKING_BUILD || (Number.isFinite(v) && v > 0);
})();

// ---------- the stage -> world embedding (#mirror=0 reverts; 2026-09-24) ----------
// The stage frame (x = along-shore, z = shore-normal, y = up) is a proper
// rotation of east/north, so (along, up, shore) is LEFT-handed
// ((a x up) . s = -1 on every mapped profile). Mounting it directly as
// three.js (x, y, z) reflected the site: every render was the horizontal
// mirror of Pleasure Point and the +x right-hander read as a LEFT on screen
// (research/MIRROR_VERIFICATION_2026-09-23.md). World z = -stage z makes the
// embedding a rotation. Everything the app computes stays in STAGE
// coordinates (bake, model, rider, cameras' pos()/target(), clamp floors);
// the sign is applied at exactly two kinds of place: the root `world` group
// every mesh hangs under, and the camera, which three.js keeps in world
// space. toWorld/toStage are those conversions; nothing else may negate z.
// Boot-only: the group's scale is set here at module load.
const MIRROR = readHashParams().get('mirror') !== '0';
const Z_SIGN = MIRROR ? -1 : 1;
const toWorld = ([x, y, z]) => [x, y, z * Z_SIGN];
const toStage = toWorld;   // an involution: the same sign flip both ways

const canvas = document.getElementById('gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false });
} catch (e) {
  document.getElementById('nogl').style.display = 'block';
  throw e;
}
// cap DPR: ~1M ocean() evals per frame in the vertex stage, retina x2 adds
// nothing at landscape scale (same rationale as web/)
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe3e5);   // horizon grey fallback behind the sky dome
// Every mesh hangs under this group; see the stage -> world embedding above.
// three.js flips the front face for a negative-determinant object, so culling
// stays correct under the mirror.
const world = new THREE.Group();
world.scale.z = Z_SIGN;
scene.add(world);

const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 5000);

const state = makeState();
let structuralBreaker = 1;   // shipped path; #shape=legacy is the reversible A/B
let riderScaleTracksVis = true; // the rider follows the chosen display gain unless riderscale=1
let noclipEnabled = false;   // #noclip=1: disable the world-collision clamp

// ---------- conditions bank (screensaver "good day" curator) ----------
// A named condition-day rides on top of the site preset: it swaps the OCEAN
// (H0/T/tide/chop/dF), never the reef. #day=<key> picks one, #day=live pulls
// today's SC116 nowcast, #drift=1 hard-switches through the surf-worthy days
// every DRIFT_PERIOD_S of SIM time (rate independent — pause freezes the
// drift, speed scales it, same contract as the Tour camera).
const DRIFT_PERIOD_S = 300;
let activeDayKey = null;     // conditions.js key currently applied (drift cursor)
let activeDayLabel = null;   // HUD suffix; also set by day=live from the nowcast
let activeMonthKey = null;   // climatological month currently applied (#month=)
// The tide and season clock (#date=): one Pacific instant that sets the tide
// and, unless a day owns the swell, the month. null = clock off.
// A hand-moved tide or a hand-picked month turns it off: the date would
// otherwise name a tide or a month the screen no longer shows.
let activeClockMs = null;
let activeClock = null;      // clockState() of activeClockMs, for the readout
let activeWind = null;       // wind.js windState() under the clock, for the readout
// #date=now follows the wall clock: re-applied every CLOCK_LIVE_MS while on.
let clockLive = false;
const CLOCK_LIVE_MS = 30000;
// The night light (clock.js): one constant lamp takes over as the sun sets.
// Off unless the screensaver or #nightlight=1 asks for it.
let nightLightOn = false;
let nightLightParam = false;
let clampEnabled = true;     // #clamp=0 A/B revert: draw the requested H0 raw
let activeClamp = null;      // set by setDerivedH0() when the peel floor binds
let deshoalEnabled = false;  // #deshoal=1: undo SC116 site shoaling before renderer shoaling
let activeForcing = null;    // physical request, before the range/peel-floor clamps
let explicitHeight = false; // a typed H0 must survive day/month permalink writing
let liveOceanRevision = 0;  // stale fetches cannot replace a later reader choice
let liveSpotKey = null;     // preserve the selected reef in a live-ocean permalink
// The live reading behind the top-bar badge. Kept apart from activeDayLabel
// (the drawer's long form) so the badge can age the reading as the page stays
// open: 'loading' until the fetch lands, then 'ok' or 'down'.
let liveObs = null;
let liveWindObs = null;
let liveWaterObs = null;
let liveStatus = null;
let explicitFog = false;
let liveAutoFog = false;
const LIVE_STALE_MS = 2 * 3600 * 1000; // older than this, the badge says how old
const LIVE_WEATHER_REFRESH_MS = 10 * 60 * 1000;
const NARROW_BAR = matchMedia('(max-width: 700px)'); // style.css top-bar breakpoint

function isLiveRealtime() {
  return activeDayKey === 'live' && clockLive;
}

function activeLiveWaterClamp() {
  if (!isLiveRealtime() || !liveWaterObs || !Number.isFinite(liveWaterObs.waterLevelM)) return null;
  return clampLiveWaterLevel(liveWaterObs.waterLevelM, LIVE_WATER_RANGE);
}

function expectedClockTide() {
  if (!activeClock) return 0;
  const lw = activeLiveWaterClamp();
  return lw ? lw.drawn : activeClock.tide.drawn;
}

function monthForcing(m) {
  return derivedOceanForcing(m.hsP75, state.T, { enabled: deshoalEnabled, legacyH0: m.H0 });
}

// Boot reads the hash, then flips this. Without the gate the first
// refreshHUD() would serialise the default view over the author's link
// before applyHashParams() had a chance to read it.
let hashSyncReady = false;
const ROUND_TRIP_KEYS = new Set(ROUND_TRIP_PARAMS);
let driftEnabled = false;
let driftLeg = 0;            // last drift interval acted on (floor(sim/period))

// ---------- the grid ----------
// PlaneGeometry is authored in XY; rotate onto XZ (y up) then shift so
// position.xz is the model coordinate directly — the vertex shader displaces
// y and never needs a separate model transform to stay in sync with web/.
// Far skirt (spec Shading 5: "plane extends past fog distance"): the outer
// 20% of grid parameter space is stretched from the stage edge out to
// FAR_EXTENT, C1-continuous at the core boundary (linear slope flows into a
// quadratic tail) so cell density has no visible kink. The vertex shader
// fades displacement out there — big cells can't sample the carrier — and
// fog finishes the job before the geometry ends.
const CORE = 0.8, FAR_EXTENT = 4000;
function stretchAxis(v, half) {
  const n = v / half, a = Math.abs(n), s = Math.sign(n);
  if (a <= CORE) return s * a * (half / CORE);          // core keeps the stage
  const m = a - CORE, slope = half / CORE;
  const A = (FAR_EXTENT - half - slope * (1 - CORE)) / ((1 - CORE) * (1 - CORE));
  return s * (half + slope * m + A * m * m);
}
// Factored so a quality change can rebuild the grid without duplicating the
// skirt maths (which must stay identical across tiers or the horizon moves).
function makeWaterGeometry(segX, segZ) {
  const g = new THREE.PlaneGeometry(STAGE_W, STAGE_D, segX, segZ);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, STAGE_Z0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, stretchAxis(pos.getX(i), STAGE_W / 2));
    pos.setZ(i, STAGE_Z0 + stretchAxis(pos.getZ(i) - STAGE_Z0, STAGE_D / 2));
  }
  g.computeBoundingSphere();
  return g;
}
// Built here, not above: makeWaterGeometry is hoisted but CORE/FAR_EXTENT are
// `const` and would be in the temporal dead zone at an earlier call site.
let geo = makeWaterGeometry(SEG_X, SEG_Z);

// FFT wind-sea substrate (2026-09-10): two JONSWAP cascades rendered to slope
// and height textures every frame; the grid shaders read them in place of the
// value-noise ripple when u_fft = 1. See fft-sea.js for why and provenance.
const fftSea = createFftSea(THREE, renderer);

const uniforms = {
  u_time:     { value: 0 },
  u_camStage: { value: new THREE.Vector3() }, // the eye in STAGE coordinates (replaces three.js cameraPosition, which is world)
  u_fft:        { value: 1 },   // FFT wind-sea ripple; #fft=0 reverts to DETAIL_GLSL's value noise
  u_fftGain:    { value: 2.0 }, // FFT slope gain, #fftg= (look knob; 2.0 matched the noise's slope energy by eye)
  u_fftSlope0:  { value: fftSea.slope[0] },   // 211 m tile: (slope.x, slope.z, h)
  u_fftSlope1:  { value: fftSea.slope[1] },   // 27.3 m tile
  u_foamFieldTex:    { value: null },         // populated right after foamField creation below
  u_foamFieldBounds: { value: new THREE.Vector4(-420, -340, 840, 680) },
  u_foamFieldMix:    { value: 1 },            // persistent OceanFoamField carpet; #foamfield=0 reverts
  // FD normal step = one CORE cell (the stretch leaves 80% of segments on the stage)
  u_cell:     { value: new THREE.Vector2(STAGE_W / (SEG_X * CORE), STAGE_D / (SEG_Z * CORE)) },
  u_T:        { value: state.T },
  u_H0:       { value: state.H0 },
  u_alpha:    { value: state.alpha * Math.PI / 180 },
  u_xi:       { value: state.xi },
  u_sections: { value: state.sections },
  u_dF:       { value: state.dF },
  u_tau:      { value: state.tau },
  u_chop:     { value: state.chop },
  u_aframe:   { value: state.aframe },
  u_surfer:   { value: state.surfer },
  u_breakShape: { value: structuralBreaker },
  u_geoMix:   { value: state.geoMix },
  u_contourFit: { value: new THREE.Vector2(state.contourX2, state.contourX3) },
  u_stageBounds: { value: new THREE.Vector2(state.stageStart, state.stageEnd) },
  u_reefWin:    { value: new THREE.Vector4(...reefWindowKnots(state.stageStart, state.stageEnd)) },
  u_bed:        { value: EMPTY_BED },
  u_depthMix:   { value: 0 },
  u_bedRect:    { value: new THREE.Vector4() },
  u_bedSize:    { value: new THREE.Vector2(1, 1) },
  u_bedElev:    { value: new THREE.Vector2(-30, 30) },
  u_waterLevel: { value: MSL_ABOVE_NAVD88 },
  u_bedShape:   { value: 0 },
  u_bedPlane:   { value: new THREE.Vector3() },
  u_camUnder:   { value: 0 },
  u_rideOffset: { value: 0 },
  u_breakTex:   { value: EMPTY_BED },
  u_gapMask:    { value: 1 },   // section-gap masking ON; #gap=0 is the A/B revert
  u_gapFix:     { value: 1 },   // pocket/crest honour the gap mask; #gapfix=0 reverts
  u_sectionCurl:{ value: 0 },   // #sectioncurl=1: xi is local — spilling head, plunging where a section shuts
  u_scoop:      { value: 0 },   // #scoop=<g>: pocket-scoop gain; only a POCKET_SCOOP build reads it
  u_sectionXi:  { value: 0.95 },// #sectionxi=: the xi a shutting section rises to (plunge 0.68; see model-glsl xiAt)
  u_headRead:   { value: 1 },   // comet-head aging ON — the first "#head=0 way better" verdict was
                                // judged on a drifted OrbitControls camera; the clean-load rematch
                                // (2026-08-14 night) went to #head=1. #head=0 stays the A/B revert.
  u_pockSize:   { value: 1 },
  u_hump:       { value: 0 },   // head hump gain (EXPERIMENT 2026-09-10); #hump=<0..3> arms it
  u_moundH:     { value: 0 },   // retired backward-walking crest mound by default; #moundh=0.5|1 restores
  u_frontW:     { value: 1 },   // structural front band width multiplier, #frontw= (EXPERIMENT 2026-09-10)   // pocket footprint ~ H_eff ON; #pock=0 is the A/B revert
  u_lipSize:    { value: 1 },   // pocket->whitewater path carries the foam field's own size
                                // factor (model-glsl foamSizeAt): lipFoam and GRID_FRAG's
                                // pocket foam floor were the only two foam terms outside the
                                // SIZE_AUDIT contract. #lipn=0 is the A/B revert
  u_stripeLife: { value: 0 },   // per-stripe along-crest lifecycle clock; #slife=1 arms it
                                // (feature flag, OFF pending a live verdict — repo convention
                                // for unverified visual mechanisms)
  u_lipAer:     { value: 1 },   // aerated lip/curl whitening keyed to the fold geometry;
                                // #lip=0 is the pre-anatomy A/B revert
  u_breakMix:   { value: 0 },
  u_breakX:     { value: new THREE.Vector2(-300, 300) },
  u_breakZ:     { value: new THREE.Vector2(BREAK_Z_MIN, BREAK_Z_MAX) },
  u_surferPos:  { value: new THREE.Vector4() },
  // M6 part 3 (staged, water only — see the spec). Off unless #psi=1.
  u_refrTex:    { value: EMPTY_BED },
  u_psiMix:     { value: 0 },
  u_shelterMix: { value: 1 },  // H_eff sheltering field; #shelter=0 reverts to flat H0
  u_refrZ:      { value: new THREE.Vector2(REFR_ZC_MIN, REFR_ZC_MAX) },
  u_refrPsi:    { value: new THREE.Vector2(0, 1) },
  u_refrKappa:  { value: 0 },
  // Set-envelope anchor (2026-08-18): u_setRef = stage-median rayS of the
  // live break line (recomputed each frame below); u_setAnchor gates the
  // whole re-reference — #arm=0 is the A/B revert to the legacy phase, under
  // which the house capture clocks (sim 36-54) sample a set lull at the line
  // (the 6b arm diagnosis; see model-glsl.js u_setRef header).
  u_setRef:     { value: 0 },
  u_setAnchor:  { value: 1 },
  // Set-envelope modulation depth (2026-08-18): the envelope was zero-floored
  // at 100% depth, so the lull drew water flatter than the physical sea for a
  // large part of every beat. Floor = 1 - 2m = 0.15, derived from the SC116
  // spectra (PP_SPECTRAL_SETS section 7). #env=0 restores the zero floor.
  u_setDepth:   { value: SET_DEPTH },
  u_armRead:    { value: 1 },   // comet tail in metres behind the head; #arm bisects
  // Crest-clock continuity (2026-08-18): the foam clocks are sawtooths whose
  // snap lands on a crest line and drew a straight hard foam edge. Ramped by
  // default; #wrap=0 restores the raw mod() (see crestClockS in model-glsl).
  u_crestWrap:  { value: 1 },
  // Wrap-ramp width override, seconds (EXPERIMENT 2026-09-01, #wrapw=<m> /
  // #wrapl=<fraction of LAM>). 0 = the shipped CREST_WRAP_S path, bit-identical.
  // Re-derived from state.T every frame (see the u_T sync) so a live-ocean T
  // change keeps the width the flag asked for; see parseWrapWidth.
  u_wrapS:      { value: 0 },
  // Brow sharpening (EXPERIMENT 2026-09-05, #brow=<0..1>). 0 = the shipped
  // ground, to <= 1 level (42 px of 1.23 M; see browSharpen). Land only, above 2 m
  // over still water, so no depth the model uses can move. Plateau is the
  // terrace height above still water; 11 m is the measured marine terrace at
  // 38th Avenue (research/SCALE_AND_BROW_2026-09-05.md).
  // Visual amplitude gain: physical scale by default; exaggeration is opt-in.
  // The uniform and CPU twin share DEFAULT_VIS and the setVisualGain path.
  u_vis:          { value: DEFAULT_VIS },
  u_brow:         { value: 0 },
  u_browPlateauM: { value: 11.0 },
  // Birth ramp: whitewater develops smoothly behind the zipper head so the
  // lifecycle x = x_head wrap stops slicing drone plan views vertically; #birth=0 reverts.
  u_birthW:     { value: 0.32 },
  u_birthLead:  { value: 0.14 },
  u_birthRag:   { value: 0.55 },
  // Marine-layer fog dial (shaders.js FOG_GLSL/SKY_GLSL): u_fogAmt scales the
  // shipped density (1 = the pre-knob image, exactly — x1.0 is exact in IEEE),
  // u_fogBank arms drifting density banks (0 = uniform layer). state.fog /
  // state.fogBank are the source of truth (drawer sliders, #fog=/#bank=,
  // condition days); the frame sync writes them here, through the burn-off
  // envelope (fog.js) when state.burnoff is armed.
  u_fogAmt:     { value: 1 },
  u_fogBank:    { value: 0 },
  // The sun, toward it, in stage coordinates (shaders.js SKY_GLSL). Authored
  // direction until the clock is on; syncSun() moves it with #date=.
  u_sunDir:     { value: new THREE.Vector3(...AUTHORED_SUN_STAGE) },
  u_sunUp:      { value: 1 },
  // Downwind in stage xz: the frame the FFT wind sea is laid in (shaders.js).
  u_windDir:    { value: new THREE.Vector2(...AUTHORED_WIND_STAGE) },
  // The crest veil (crest-veil.js): how hard the wind lifts it, and the speed
  // its puffs end up drifting at. 0 = no veil, and the mesh is not drawn.
  u_veil:       { value: 0 },
  u_veilWind:   { value: 0 },
  // Whitecap coverage at the break line and in open water (shaders.js 0.9).
  u_capNear:    { value: 0 },
  u_capFar:     { value: 0 },
  // modeled-domain matte (shaders.js provenanceAt) — #matte=0 reverts
  u_matte:      { value: 1 },
  u_wwArea:     { value: 1 },  // 4a' whitewater-area coupling; #wwarea=0 is the pre-fix A/B
  u_cgLegacy:   { value: 0 },  // 6a group-speed A/B; #cg=0 re-arms the retired 0.5*LAM/T envelope speed
  u_crestWarp:  { value: 1 },  // Phase 3: directional swell spread crest bowls + 2D reef-finger wrap (#warp=0 reverts)
  u_setRefPhase:{ value: 0 },  // stage-median rayPhase at break line (for finite-depth cg travel time)
  u_crestRead:  { value: 1 },  // Track 5 crest-first read (face darkening + fresh core); #crest=0 reverts
  u_kelpDark:   { value: 1 },  // kelp wedge dark over the reef (NAIP polarity); #kelp=0 reverts
  // Forward pitch: the EVEN phase-skew map + its retuned q schedule (the
  // 2026-08-10 odd map was fore-aft symmetric by construction). #pitch=0
  // re-arms the odd form AND its q schedule together, so the A/B is exact.
  u_pitchOdd:   { value: 0 },
  // Field-video fidelity probe: 0 shipped/current, 1 foam material only,
  // 2 foam + per-wave hierarchy + tightened face/lip. #look= names the A/B.
  u_fidelityLook: { value: 0 },
  u_pathGeo:    { value: 1 },   // Beer-Lambert path along refracted sun/view rays; #path=0 reverts (2026-09-10)
  u_sheen:      { value: 1 },   // wet sand reflects sky and sun; #sheen=0 reverts (2026-09-10)
  u_cliff:      { value: 1 },   // Santa Cruz Purisima mudstone cliff face; #cliff=0 reverts (mavericks backport)
  uFoamRoll:    { value: new THREE.Vector2(0, 1) },
  u_froth:      { value: 1 },   // lumpy foam normal/crevices, matte broken-water spec kill, foam AA, face streaks; #froth=0 reverts
  u_sea:        { value: 1 },   // 10-component directional Gerstner open-ocean sea; #sea=0 reverts (mavericks backport)
  u_fpf:        { value: 1 },   // foam noise octaves fade with pixel footprint; #fpf=0 reverts (2026-09-10)
  u_churn:      { value: 1 },   // head churn (live head boils at ~3 Hz); #churn=0 reverts (2026-09-10)
  // Lip overturn (shaders.js choppyPos). Promoted with lip/curtain/onset after
  // the 2026-08-26 all-preset matrix removed detached head plates on every
  // mapped drone view; #curl=0 restores the translated throw/drop path.
  u_curl:       { value: 1 },
  u_classicWave: { value: 0 }, // #classic=1: hooked-lip experiment; pending visual acceptance
  u_lipDescent: { value: 0 }, // #classic=1&descent=1: local-age curtain/impact experiment
  u_tube:       { value: 0 }, // #tube=1: swept breaker ribbon owns the overturn (TUBE builds only)
  u_tubeS:      { value: 0.3 }, // cusp cap under the ribbon: the probe's sweep read 10.8 -> 4.4 m of fold at 0.3 (JS-only)
  u_tubeLook:   { value: 1 },   // ribbon material: 1 aerated (tube.js), 0 the 2026-09-24 glass ribbon (#tubelook=0). TUBE_FRAG only.
  u_backdrop:   { value: null }, // single-copy FramebufferTexture for thin-lip screen-space refraction
  u_backdropSize: { value: new THREE.Vector2(0, 0) },
  u_tubeRefract:{ value: 1 },   // 1 = normal-refracted backdrop + Beer-Lambert extinction (#tuberefract=0 reverts)
  u_refractSigma:{ value: new THREE.Vector3(1.45, 0.85, 1.08) }, // Monterey Bay olive-kelp spectral extinction (/m)
  u_zSign:      { value: Z_SIGN },
  // #earn=0 reverts: inside the #curl bend, over-ceiling breaking water earns
  // the arc angle that returns its apex to the ceiling (the head-block fix and
  // the "reference height, not a clamp" decision — see choppyPos). Ships ON as
  // part of the promoted bend; it becomes inert on the #curl=0 revert arm.
  u_earn:       { value: 1 },
  // The crash: curl accelerates into the shared impact clock, releases, then
  // splash/spray take the landing. #splash=0 is the pre-crash A/B revert;
  // positive values remain a gain on the calibrated 0.90*H0 burst.
  u_splash:     { value: 1 },
  // The TRANSPORTED crash (NEXT_INVESTMENTS 2, prototype 2026-09-01): an
  // impact deposit at the curtain landing plus a roller carried down-face and
  // down-line with the bore, both from model-glsl impactSourceAt() on the
  // shared lifecycle clock. #roller= is a gain; 0 (default) is the shipped
  // frame, bit-identical. Feature flag, OFF pending a live verdict — the
  // measurement rig is scripts/measure_crash_transport.mjs.
  u_roller:     { value: 0 },
  u_facetDebug: { value: 0 },   // lip-facet diagnostic view id; only a FACETDEBUG build reads it
  u_underside:  { value: 1 },   // 0 = cull the overturned sheet's underside seen from above; only a FOLDCULL build reads it
  // The impact PLUME (#crash=, 2026-09-24): the crash as a body — a dome of
  // thrown mass erupting at impactLandingAt's landing and collapsing into the
  // bore on the shared clock (shaders.js PLUME_VERT). Gain; 0 (default) builds
  // no mesh, so the shipped frame is unchanged by construction. Read ONLY by
  // the plume material (as its u_roller alias); the grid never sees it.
  u_crash:      { value: 0 },
  u_bore:       { value: 0 },   // #bore= gain: the aerated wedge behind the head (BORE builds only)
  // #sapp= unbundles the approach-term strength from #look=full. 0.22 is now
  // the calibrated default: it halves the measured runaway-offset population
  // and removes the oversized head plate; #sapp=0.42 is the legacy A/B.
  u_sApp:       { value: 0.22 },
  // Overturn develops behind the zipper head (causality gate on the breaker
  // clock). Promoted with the anatomy bundle; #onset=0 restores the symmetric
  // pocket that handed fully-developed fold reach to water ahead of the head.
  u_onset:      { value: 1 },
  // #drop=legacy: restore the pre-2026-08-18 dropMag, which was proportional to
  // the height it was subtracted from and weighted only by `pocket`, so the
  // wave came out flattest exactly at the breaking pocket (median crest /
  // depth-limited ceiling 0.78 there against 1.05 one station away). The fix
  // ships ON — this is the revert arm for the A/B, not a feature flag.
  u_legacyDrop: { value: 0 },
  // Soft knee on choppyPos' horizontal-offset bound, metres (#knee). The bound
  // itself (OFF_MAX_M = 20 m, shaders.js) is UNCHANGED; what changes is that a
  // hard min() mapped every over-limit vertex onto one surface, collapsing the
  // neighbourhood's relative displacement and drawing a flat faceted slab on
  // the breaking crest. Measured pile-up before the fix: the |off| histogram
  // decays to 247 samples in the 16-18 m bin and then spikes to 1135 in
  // 18-20 m, 3.3% sitting at >= 19.5 m. Ships ON — a defect fix, not a look —
  // with `#knee=0` as the bit-identical revert arm. See the note at the clamp.
  u_offKnee:    { value: OFF_KNEE_FRAC },
  // Wave-derived offset ceiling, S/k — the cusp condition written as a length
  // (S = 1 and |off| = 1/k are the same statement; 1/k = LAM/2pi is also the
  // Gerstner cusp radius). Replaces a flat 20 m that had no wave in it and
  // could not be right at two sizes at once. Scale-free: it tightens on its
  // own as the wavelength shoals. Ships ON, `#lamcap=0` reverts to the flat
  // ceiling. Aimed at the crease class (S small, offsets large anyway), NOT at
  // the crest slab — that is the Sapp calibration, see the note at the clamp.
  u_lamCap:     { value: 1 },
  // Instrument: drop the offset bound entirely so the RAW distribution can be
  // read (it is how 73.6 m was found under a 20 m clamp). JS-only on purpose —
  // no hash param, because an unbounded mesh is not a state anyone should be
  // able to land on from a URL.
  u_offUnbound: { value: 0 },
  // The choppy solve's amplitude. lam = S/(a*k^2) is derived from h = a*cos(kx)
  // and wants the CARRIER's amplitude; it reads abs(h), the instantaneous
  // displacement, which goes to zero between crests. ocean() has always held
  // the honest number and now returns it.
  //
  // DEFAULT OFF, AND THE REASON IS A MEASUREMENT, NOT CAUTION (2026-08-22).
  // The substitution is correct and it makes things WORSE as it stands,
  // because S was calibrated on top of the wrong amplitude. Bounded, at
  // sewers t = 36/42/54: fold points 365/531/359 -> 415/563/440, i.e. +6..+23%,
  // and folded transects 78/96/74% -> 83/96/87%. Unbounded, which is where the
  // mechanism shows: max |off| 73.4 -> 145.4 m — DOUBLED — while the BULK
  // improves (samples over 20 m 455 -> 375, fold points 1091 -> 940). So the
  // carrier amplitude fixes the middle of the distribution and blows up its
  // tail, in the lull and the far field, exactly where amp -> 0 and lam
  // = S/(a*k^2) has nothing left to divide by. The old 0.30*H0*VIS floor was
  // covering that, which is why it existed.
  //
  // THE REAL FINDING: with the true 'a', S finally MEANS what it says (the
  // cusp parameter of h = a*cos), and every S constant in choppyPos — Sapp
  // 0.42, Sover's 0.15 + 1.30*plunge — was tuned against an 'a' that was
  // roughly 2x the carrier at crests and near zero in troughs. Turning this on
  // without re-deriving those is the documented trap: fixing a feature's SCALE
  // invalidates the thresholds tuned to it, and accuracy drops. Re-tune S
  // against the honest 'a', THEN flip this. The plumbing and the number stay
  // available in the meantime.
  u_carrierAmp: { value: 1 },
  // Instrument for the S re-derivation sweep (shaders.js choppyPos). Scales
  // the cusp parameter as one number so the mis-scaling introduced by the
  // honest carrier amplitude can be READ OFF the fold statistics rather than
  // argued from algebra. Default 1 = shipped. JS-only; if a value is adopted
  // it gets baked into the constants and this goes away.
  u_sScale:     { value: 1 },
  // The lip throw measured in the wave's own length (shaders.js choppyPos).
  // The shipped form is face height times a magic 5.0 — a magnitude with no
  // wave length in it, convicted by the argmax at ~51 m of throw on a crest
  // whose ceiling is 7.34 m. Default OFF until the calibration is measured.
  u_throwLen:   { value: 0 },
  // Let the breaking-excess size signal through the clamps that were eating
  // it (shaders.js choppyPos). Measured: excess runs 0.43/0.95/1.62/1.94 over
  // H0 0.7/1.5/2.5/3.0 and was clamped at 1.5 by sizeGate and again at 1.8 by
  // S. Growth is keyed to (excessQ - 1), which is zero at the card day, so
  // that day is bit-exact by construction. Default OFF pending measurement.
  u_sGrow:      { value: 0 },
  // Land-vertex wave-math skip threshold, m above still water (shaders.js
  // surfacePos). A uniform rather than a const so it can be A/B'd inside ONE
  // page session — GPU timing across separate browser launches is too noisy
  // to resolve the effect (3.1-4.4 ms for identical configs, measured).
  u_landSkipM:  { value: 6.0 },
};
applyBed(uniforms, state.geoSpot, state.tide || 0, state.bedShape || 0);
// Persistent GPU OceanFoamField ping-pong FBO (256x256, seek-safe 48-step pre-warm).
const foamField = createFoamField(renderer, uniforms, SECTION_DEFINES);
uniforms.u_foamFieldTex.value = foamField.texture;
uniforms.u_foamFieldBounds.value.copy(foamField.bounds);

// Wrap-ramp width spec from the hash (#wrapw / #wrapl); null = shipped width.
let wrapWidthSpec = null;
// curlProbe scratch (see __pointbreak.curlProbe). Built lazily: a headless
// measurement pays for it, a normal page load never allocates the target.
let curlProbeRT = null, curlProbeMat = null, curlProbeQuad = null,
    curlProbeScene = null, curlProbeCam = null;

const mat = new THREE.ShaderMaterial({
  vertexShader: GRID_VERT,
  fragmentShader: GRID_FRAG,
  uniforms,
  defines: Object.assign({}, ROLLER_BUILD ? { ROLLER: 1 } : {},           // see ROLLER_BUILD
                             FACETDEBUG_BUILD ? { FACETDEBUG: 1 } : {},    // see FACETDEBUG_BUILD
                             FOLDCULL_BUILD ? { FOLDCULL: 1 } : {}),       // see FOLDCULL_BUILD
  side: THREE.DoubleSide,   // free camera can dive below the surface
});
if (TUBE_BUILD) mat.defines.TUBE = 1;   // see TUBE_BUILD
if (BORE_BUILD) mat.defines.BORE = 1;   // see BORE_BUILD
Object.assign(mat.defines, SECTION_DEFINES);   // see SECTION_CURL_BUILD
const waterMesh = new THREE.Mesh(geo, mat);
world.add(waterMesh);
// Rounded attached whitewater uses the same canonical surface and clock.
// A plain boot allocates no extra mesh or GPU state pass.
const breakingFoamVolume = BREAKING_BUILD
  ? createBreakingFoamVolume(THREE, uniforms, mat.defines) : null;
if (breakingFoamVolume) world.add(breakingFoamVolume.mesh);
const buildingsLayer = createBuildingsLayer(THREE, uniforms, {
  enabled: readHashParams().get('buildings') !== '0',
});
world.add(buildingsLayer.mesh);
const pathsLayer = createPathsLayer(THREE, uniforms, {
  enabled: readHashParams().get('paths') !== '0',
});
world.add(pathsLayer.mesh);
const treesLayer = createTreesLayer(THREE, uniforms, {
  enabled: readHashParams().get('trees') !== '0',
});
world.add(treesLayer.mesh);

// ---------- adaptive quality (auto-fallback) ----------
// Reported 2026-08-12: slow on a mid-end Windows box. We cannot profile that
// machine, and the local numbers are useless for it (an M3 Max is rAF-capped),
// so the honest fix is to MEASURE ON THE USER'S MACHINE and step down. GPU
// timing showed cost is ~linear in water-grid triangles, so a tier step (~2x
// fewer triangles) is worth roughly 2x — dropping the render resolution would
// not be, which is why this scales geometry rather than pixels.
// Rate-independent and sim-independent: it watches real frame time only.
const QUALITY_TARGET_MS = 22;    // ~45 fps; below this we are dropping frames
const QUALITY_WARMUP_FRAMES = 60;   // ignore shader compile + first-bake spikes
const QUALITY_WINDOW = 90;
let qFrames = [], qWarmup = 0, qSettled = false;
function rebuildWaterGeometry() {
  const t = QUALITY_TIERS[qualityIdx];
  SEG_X = t.segX; SEG_Z = t.segZ;
  const old = waterMesh.geometry;
  waterMesh.geometry = makeWaterGeometry(SEG_X, SEG_Z);
  geo = waterMesh.geometry;
  old.dispose();
  // The FD normal step is one CORE cell, so it MUST follow the tier or the
  // lighting changes with quality (normals sampled at the wrong scale).
  uniforms.u_cell.value.set(STAGE_W / (SEG_X * CORE), STAGE_D / (SEG_Z * CORE));
  refreshHUD();
}
function considerQuality(dtMs) {
  if (qualityLocked || qSettled) return;
  if (qWarmup < QUALITY_WARMUP_FRAMES) { qWarmup++; return; }
  qFrames.push(dtMs);
  if (qFrames.length < QUALITY_WINDOW) return;
  qFrames.sort((a, b) => a - b);
  const median = qFrames[Math.floor(qFrames.length / 2)];
  qFrames = [];
  if (median > QUALITY_TARGET_MS && qualityIdx < QUALITY_TIERS.length - 1) {
    qualityIdx++;
    rebuildWaterGeometry();
    qWarmup = 0;               // re-warm before judging the new tier
  } else {
    qSettled = true;           // fast enough (or already at the floor): stop
  }
}

// ---------- airborne impact whitewater ----------
// Deterministic stations/seeds keep A/B captures reproducible. This is a
// deliberately sparse volume: the Point reference is clean dark lanes with a
// narrow collapsing head, not the opaque particle blizzard of a surf game.
// Each sample is an instanced, world-metre filament aligned to its modeled
// velocity. THREE.Points was the wrong primitive: even a physically correct
// centre trajectory still rasterized as a camera-facing cotton-ball disc.
function makeSprayGeometry(count = 5200) {
  let seed = 0x51f15e;
  const random = () => {
    seed = (1664525*seed + 1013904223) >>> 0;
    return seed/4294967296;
  };
  const seeds = new Float32Array(count*3);
  for (let i = 0; i < count; i++) {
    seeds[i*3] = -285 + 570*random();
    seeds[i*3 + 1] = random();
    seeds[i*3 + 2] = random();
  }
  const sprayGeo = new THREE.InstancedBufferGeometry();
  sprayGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0,
     1, -1, 0,
     1,  1, 0,
    -1,  1, 0,
  ], 3));
  sprayGeo.setIndex([0, 1, 2, 0, 2, 3]);
  sprayGeo.setAttribute('aSpraySeed', new THREE.InstancedBufferAttribute(seeds, 3));
  sprayGeo.instanceCount = count;
  return sprayGeo;
}
const sprayMat = new THREE.ShaderMaterial({
  vertexShader: SPRAY_VERT,
  fragmentShader: SPRAY_FRAG,
  uniforms,
  // Same build flag as the water: under #roller the spray launches from the
  // roller's landing line (one source, two materials). Both arms anchor the
  // particle arc to the shipped surface geometry.
  defines: ROLLER_BUILD ? { ROLLER: 1 } : {},
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,
  // DoubleSide is load-bearing (2026-09-24 evening, CRASH_DRAW_2026-09-24.md):
  // the stage hangs under a world group with scale.z = -1 (the mirror), so
  // three.js flips gl.frontFace to CW for every mesh below it. Grid geometry
  // is mirrored with the group and stays consistent; these billboards add
  // their corners in VIEW space after modelViewMatrix, keep their authored
  // CCW winding, and were culled to the last pixel from the mirror commit
  // (604ea6a) until this line — every capture that day was spray-less.
  side: THREE.DoubleSide,
});
if (TUBE_BUILD) sprayMat.defines.TUBE = 1;   // anchors to the same (tube-arm) surface
if (BORE_BUILD) sprayMat.defines.BORE = 1;   // same surface: the wedge is water height
Object.assign(sprayMat.defines, SECTION_DEFINES);
const sprayPoints = new THREE.Mesh(makeSprayGeometry(), sprayMat);
sprayPoints.frustumCulled = false; // positions are shader-authored from seeds
world.add(sprayPoints);

// ---------- the crest veil (wind-driven; crest-veil.js) ----------
// Same shape of thing as the spray above: instanced quads whose positions are
// authored in the vertex shader from the shipped surface, so it compiles the
// surface with the same defines. Hidden until a wind gives it strength.
const veilGeo = new THREE.InstancedBufferGeometry();
veilGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
veilGeo.setIndex([0, 1, 2, 0, 2, 3]);
veilGeo.setAttribute('aVeilSeed', new THREE.InstancedBufferAttribute(veilSeeds(), 3));
veilGeo.instanceCount = VEIL_COUNT;
const veilMat = new THREE.ShaderMaterial({
  vertexShader: VEIL_VERT,
  fragmentShader: VEIL_FRAG,
  uniforms,
  defines: { ...sprayMat.defines },
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,
  side: THREE.DoubleSide,   // view-space billboards under the mirrored world group, as the spray
});
const veilMesh = new THREE.Mesh(veilGeo, veilMat);
veilMesh.frustumCulled = false;
veilMesh.visible = false;
veilMesh.renderOrder = 2;    // over the water and the spray it rises from
world.add(veilMesh);

// ---------- the kelp forest (under water only) ----------
// Instanced ribbons placed in the vertex shader from the surveyed bed and the
// canopy mask (shaders.js KELP_FOREST_*). Drawn only while the eye is under
// water: from above the opaque surface hides every plant, so it would be cost
// with nothing to show.
const kelpGeo = new THREE.InstancedBufferGeometry();
{
  const SEG = 12, pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) { const y = i / SEG - 0.5; pos.push(-0.5, y, 0, 0.5, y, 0); }
  for (let i = 0; i < SEG; i++) { const a = 2*i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  kelpGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  kelpGeo.setIndex(idx);
  let seed = 0x6b656c70;
  const random = () => { seed = (1664525*seed + 1013904223) >>> 0; return seed/4294967296; };
  const seeds = new Float32Array(KELP_FOREST_COUNT*3);
  for (let i = 0; i < KELP_FOREST_COUNT; i++) {
    seeds[i*3] = -300 + 600*random(); seeds[i*3 + 1] = random(); seeds[i*3 + 2] = random();
  }
  kelpGeo.setAttribute('aKelpSeed', new THREE.InstancedBufferAttribute(seeds, 3));
  kelpGeo.instanceCount = KELP_FOREST_COUNT;
}
const kelpForest = new THREE.Mesh(kelpGeo, new THREE.ShaderMaterial({
  vertexShader: KELP_FOREST_VERT, fragmentShader: KELP_FOREST_FRAG, uniforms,
  side: THREE.DoubleSide,
}));
kelpForest.frustumCulled = false;
kelpForest.visible = false;
world.add(kelpForest);

// ---------- the curtain (default ON; #curtain=0 reverts) ----------
// The falling sheet joining the bent lip back down to the face — the geometry
// the 2026-08-22 overhang measurement said was missing (TODO, top). A strip:
// x alongshore in world metres, y the fall parameter; both edges are authored
// by CURTAIN_VERT from the shipped surfacePos, so the curtain hangs from the
// drawn lip and lands on the drawn face with no seam to tune. Gated on the
// bend's own overturn (vCurl's source), so it draws NOTHING unless curl is on —
// the two are one promoted anatomy bundle and are judged together.
const curtainMat = new THREE.ShaderMaterial({
  vertexShader: CURTAIN_VERT,
  fragmentShader: CURTAIN_FRAG,
  uniforms,
  transparent: true,
  depthWrite: true,            // it must OCCLUDE the bare water behind it
  side: THREE.DoubleSide,      // seen from the beach and from inside the barrel
});
if (TUBE_BUILD) curtainMat.defines.TUBE = 1;   // compiled (hidden under the tube), same surface
if (BORE_BUILD) curtainMat.defines.BORE = 1;   // its foot lands on the wedge, not under it
if (!curtainMat.defines) curtainMat.defines = {};
Object.assign(curtainMat.defines, SECTION_DEFINES);
// The experimental section can peak between the old 2.375 m stations.
// Metre spacing resolves its moving fall without changing event timing.
const curtainMesh = new THREE.Mesh(new THREE.PlaneGeometry(570, 1, BREAKING_BUILD ? 570 : 240, 12), curtainMat);
curtainMesh.frustumCulled = false;  // positions are shader-authored
curtainMesh.visible = true;
world.add(curtainMesh);

// ---------- the swept breaker ribbon (#tube=1 builds only) ----------
// The overturn as explicit geometry: a strip swept along the break line whose
// cross-section is the shared breaker profile, C0 on the shipped surface at a
// back seam and at the shared landing (tube.js). Built ONLY for a #tube boot —
// a default boot has no mesh and no draw call. It replaces the curtain (hidden
// in applyHashParams) and the grid stops overturning under it (shaders.js
// `#ifdef TUBE`). Under #mirror it hangs under `world` like everything else.
let tubeMesh = null;
let tubeBackdrop = null;
const _tubeBackdropSize = new THREE.Vector2();
let _tubeBackdropW = 0, _tubeBackdropH = 0;
let _tubeBackdropFrame = -1, _tubeFrameNo = 0;
function syncTubeBackdrop() {
  if (!tubeBackdrop) return;
  const sz = renderer.getDrawingBufferSize(_tubeBackdropSize);
  const w = Math.floor(sz.x), h = Math.floor(sz.y);
  if (!(w > 0 && h > 0)) return;
  if (_tubeBackdropW !== w || _tubeBackdropH !== h) {
    tubeBackdrop.dispose();
    tubeBackdrop = new THREE.FramebufferTexture(w, h);
    tubeBackdrop.minFilter = THREE.LinearFilter;
    tubeBackdrop.magFilter = THREE.LinearFilter;
    tubeBackdrop.generateMipmaps = false;
    uniforms.u_backdrop.value = tubeBackdrop;
    _tubeBackdropW = w;
    _tubeBackdropH = h;
    _tubeBackdropFrame = -1;
  }
  _tubeFrameNo++;
}
if (TUBE_BUILD) {
  tubeBackdrop = new THREE.FramebufferTexture(1, 1);
  tubeBackdrop.minFilter = THREE.LinearFilter;
  tubeBackdrop.magFilter = THREE.LinearFilter;
  tubeBackdrop.generateMipmaps = false;
  uniforms.u_backdrop.value = tubeBackdrop;
  const tubeMat = new THREE.ShaderMaterial({
    vertexShader: TUBE_VERT,
    fragmentShader: TUBE_FRAG,
    uniforms,
    defines: Object.assign(ROLLER_BUILD ? { TUBE: 1, ROLLER: 1 } : { TUBE: 1 }, SECTION_DEFINES),
    transparent: true,
    depthWrite: true,            // it occludes the face behind it
    side: THREE.DoubleSide,      // the inside of the tube is the point
  });
  if (BORE_BUILD) tubeMat.defines.BORE = 1;   // seams on the same (wedge-arm) surface
  // Denser along the line than the curtain (see TUBE_SEG_X): the ribbon is
  // only a few metres long, and its zero-weight vertices are nearly free.
  tubeMesh = new THREE.Mesh(new THREE.PlaneGeometry(TUBE_SPAN_M, 1, TUBE_SEG_X, TUBE_SEG_U), tubeMat);
  tubeMesh.frustumCulled = false;  // positions are shader-authored
  tubeMesh.renderOrder = 1;        // draw after opaque waterMesh & spray so backdrop includes them
  tubeMesh.onBeforeRender = (r) => {
    if (!(uniforms.u_tube.value > 0) || !(uniforms.u_tubeRefract.value > 0) || !tubeMesh.visible) return;
    if (_tubeBackdropFrame === _tubeFrameNo || r.getRenderTarget() !== null) return;
    if (!(_tubeBackdropW > 0 && _tubeBackdropH > 0)) syncTubeBackdrop();
    if (!tubeBackdrop || !(_tubeBackdropW > 0 && _tubeBackdropH > 0)) return;
    _tubeBackdropFrame = _tubeFrameNo;
    r.copyFramebufferToTexture(tubeBackdrop);
    uniforms.u_backdropSize.value.set(_tubeBackdropW, _tubeBackdropH);
  };
  world.add(tubeMesh);
}

// ---------- the splash-up sheet (#roller= builds only) ----------
// The transported crash's thrown mass: a strip like the curtain, its foot on
// the shipped surface at impactLandingAt's landing, its height the model's
// ballistic splashUpHeight on the same clock (shaders.js SPLASHUP_VERT). Built
// ONLY when the page booted with #roller — a default boot has no mesh, no
// material and no draw call, so the default frame is unchanged by
// construction. Its alpha is the landing's own strength, so setRoller(0) at
// runtime draws nothing without touching visibility.
let splashUpMesh = null;
if (ROLLER_BUILD) {
  const splashUpMat = new THREE.ShaderMaterial({
    vertexShader: SPLASHUP_VERT,
    fragmentShader: SPLASHUP_FRAG,
    uniforms,
    defines: { ROLLER: 1 },
    transparent: true,
    depthWrite: true,            // thrown water occludes the face behind it
    side: THREE.DoubleSide,
  });
  Object.assign(splashUpMat.defines, SECTION_DEFINES);   // same surface as the grid
  splashUpMesh = new THREE.Mesh(new THREE.PlaneGeometry(570, 1, 240, 10), splashUpMat);
  splashUpMesh.frustumCulled = false;  // positions are shader-authored
  world.add(splashUpMesh);
}

// ---------- the impact plume (#crash=, 2026-09-24, default OFF) ----------
// The crash as a body: an instanced cluster of h_crest-scale lit puffs whose
// centres follow an arch from the drawn lip forward and down to the jet's
// contact point, erupting over ~0.3 s and collapsing into the grid's bore by
// 0.9 s after impact (shaders.js PLUME_VERT). Its OWN material:
// impactLandingAt/splashUpPeakM live under #ifdef ROLLER in the shared model,
// so the plume compiles ROLLER privately and binds u_roller to the u_crash
// gain — the strength it reads is therefore gain x contact ramp x lifecycle
// impact peak, the same function the roller, splash-up and relocated spray
// read, with no second landing or clock. The grid material is untouched (no
// define, no uniform branch), and a default boot never creates the mesh: the
// shipped frame is unchanged by construction. Created lazily so
// __pointbreak.setCrash(g) works on a plain boot too.
//
// Seeds: station x uniform over the line, arch parameter s, six randoms. The
// active stretch of line at any instant is a few crest heights, so most puffs
// are dead at any clock; the vertex shader returns before any surface work
// for those (one impactLandingAt each), and the live ones are ~5% of the set.
const PLUME_COUNT = 5000;
function makePlumeGeometry(count) {
  let seed = 0x7a1e55;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const a1 = new Float32Array(count * 4), a2 = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    a1[i * 4] = -285 + 570 * random();   // station x, metres
    a1[i * 4 + 1] = random();            // arch parameter s
    a1[i * 4 + 2] = random();            // size / tumble phase
    a1[i * 4 + 3] = random();            // rotation / tumble phase
    for (let k = 0; k < 4; k++) a2[i * 4 + k] = random();
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(a1, 4));
  g.setAttribute('aPuff2', new THREE.InstancedBufferAttribute(a2, 4));
  g.instanceCount = count;
  return g;
}
let plumeMesh = null;
function ensurePlumeMesh() {
  if (plumeMesh) return plumeMesh;
  const plumeMat = new THREE.ShaderMaterial({
    vertexShader: PLUME_VERT,
    fragmentShader: PLUME_FRAG,
    // Every uniform object is the page's live one; only u_roller is rebound,
    // to the crash gain, so impactLandingAt's strength is gated by #crash.
    uniforms: Object.assign({}, uniforms, { u_roller: uniforms.u_crash }),
    // TUBE is defined privately too (2026-09-24): the contact anchor is the
    // profile's ballistic reach (bpReach), which SURFACE_PRELUDE splices only
    // under #ifdef TUBE. The grid handover inside that guard is gated by the
    // u_tube gain, which is 0 on a non-tube boot, so the plume's surfacePos is
    // the drawn surface in either arm (the spray takes the define only in a
    // TUBE build; the plume needs the profile symbols in both).
    defines: Object.assign({ ROLLER: 1, TUBE: 1 }, SECTION_DEFINES),
    transparent: true,
    depthWrite: false,           // overlapping puffs blend; the water still occludes them
    blending: THREE.NormalBlending,
    // DoubleSide is load-bearing, not a nicety (convicted 2026-09-24,
    // CRASH_DRAW note): `world` carries scale z = -1 (the mirror), so three.js
    // sets gl.frontFace(CW) for every FrontSide mesh under it. Grid geometry
    // is mirrored with the group and stays consistent; a billboard whose
    // corners are added in VIEW space after modelViewMatrix keeps its authored
    // CCW winding and is back-face culled to the last pixel. This is why the
    // plume drew nothing (and why the shipped spray draws nothing under the
    // mirror — reported, not changed here: default frame stays byte-identical).
    side: THREE.DoubleSide,
  });
  plumeMesh = new THREE.Mesh(makePlumeGeometry(PLUME_COUNT), plumeMat);
  plumeMesh.frustumCulled = false;  // positions are shader-authored from seeds
  world.add(plumeMesh);
  return plumeMesh;
}
if (CRASH_BUILD) ensurePlumeMesh();

// ---------- the seabed ----------
// Its own surface so the free camera can dive and watch the floor descend.
// A quarter of the water grid's density in each axis: the bed is a smooth
// ~7 m-post field with no ocean() evaluations, so this costs ~1.5% of the
// water pass. Same footprint and skirt stretch, so the two agree at the edges.
const bedGeo = new THREE.PlaneGeometry(STAGE_W, STAGE_D, SEG_X / 4, SEG_Z / 4);
bedGeo.rotateX(-Math.PI / 2);
bedGeo.translate(0, 0, STAGE_Z0);
{
  const pos = bedGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, stretchAxis(pos.getX(i), STAGE_W / 2));
    pos.setZ(i, STAGE_Z0 + stretchAxis(pos.getZ(i) - STAGE_Z0, STAGE_D / 2));
  }
  bedGeo.computeBoundingSphere();
}
const bedMat = new THREE.ShaderMaterial({
  vertexShader: BED_VERT, fragmentShader: BED_FRAG, uniforms,
  side: THREE.DoubleSide,
});
const bedMesh = new THREE.Mesh(bedGeo, bedMat);
world.add(bedMesh);

// ---------- sky dome ----------
// Same procedural marine-layer sky the water reflects and fogs toward, drawn
// inside-out. depthWrite off so the water always paints over it; re-centered
// on the camera each frame so vertex position doubles as view direction.
const skyMat = new THREE.ShaderMaterial({
  vertexShader: SKY_VERT,
  fragmentShader: SKY_FRAG,
  // shared objects — one sim time, and the fog dial so a socked-in day
  // flattens the dome to the same haze the surface fog fades toward
  uniforms: { u_time: uniforms.u_time, u_fogAmt: uniforms.u_fogAmt, u_sunDir: uniforms.u_sunDir, u_sunUp: uniforms.u_sunUp,
              u_camUnder: uniforms.u_camUnder },
  side: THREE.BackSide,
  depthWrite: false,
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4200, 48, 24), skyMat);
skyMesh.frustumCulled = false;   // it surrounds the camera by construction
world.add(skyMesh);

// ---------- the surfer (M3) ----------
// Procedural low-poly rider behind the S toggle (default off). Pose comes
// from model-js.js — the JS twin of the shader model — so the board tracks
// the same displaced surface the vertex shader draws. The wake foam is the
// model's own u_surfer path; it lines up because both read surferState.
const surferGroup = makeSurferMesh();
world.add(surferGroup);

// Runtime surface authority for the rider and first-person camera. It evaluates
// the shipped GPU surfacePos() at exactly three points (P, Px, Pz) in one tiny
// pass. Default ON; #ridersurface=legacy is the explicit rollback. The query
// runs only while the rider or a rider-tracking camera is active, so the
// screensaver/default free view pays nothing.
// Same compile-time flags as the water material: the query stands in for the
// mesh, so a #roller boot's mound must displace both or the rider floats.
// The scoop moves the standable face, so a #scoop boot's query carries it too.
const QUERY_DEFINES = Object.assign(ROLLER_BUILD ? { ROLLER: 1 } : {},
  BREAKING_BUILD ? SECTION_DEFINES : {}, SCOOP_DEFINES);
const surfaceQuery = makeSurfaceQuery(renderer, uniforms, QUERY_DEFINES);
// The camera's own reading of the same surface (camera-water.js). It runs only
// while the eye is near the water.
const cameraQuery = makeCameraQuery(renderer, uniforms, QUERY_DEFINES);
const cameraWater = makeCameraWater(cameraQuery,
  (x, z, t) => oceanHJS(x, z, t, modelP()));
const surfaceConfigKey = () => [state.preset, state.H0, state.T, state.tide || 0,
  state.bedShape || 0, uniforms.u_breakMix.value, uniforms.u_psiMix.value,
  uniforms.u_vis.value].join('|');
const cameraWaterY = () => cameraWater.heightAt(camera.position.x, camera.position.y, camera.position.z * Z_SIGN,
  simTime, surfaceConfigKey());
let riderSurfaceAuthoritative = true;
let lastRiderSurface = null;
// A1/A2: the rider's board speed, m/s. 0 / null = OFF, which is the shipped
// kinematic rider (he IS the breakpoint and cannot be beaten) and is
// bit-identical to the pre-A1 solve. Set it and he becomes a second body that
// can fall behind the peel, be caught by the whitewater, and lose the wave.
// #board=8 turns it on; see docs/research/GAME_PROJECTION_2026-09-19.md Track A.
let riderBoardMps = 0;
let riderGapFn = null;
// A3: how far ahead he reads the section, metres. 0 = he does not read it, and
// rides into closeouts he could have seen — a legitimate skill level, not a
// broken one. With it he pulls off the back instead of being pitched.
let riderLookaheadM = 0;
// Breaking water (docs/BREAKING_WATER_SPEC.md): the viewer's requested look,
// kept as intent (profile + differences). The fragment is its only store.
// Crest and foam are optical only. Spray is still reserved.
let waterIntent = ORIGINAL_INTENT;
let waterExplicit = false;
let liveAutoWaterIntent = null;
function effectiveWaterIntent() {
  return (!waterExplicit && activeDayKey === 'live' && liveAutoWaterIntent)
    ? liveAutoWaterIntent
    : waterIntent;
}
// A fragment with no valid water key means Original, so deleting the keys
// from the URL returns to the shipped image rather than keeping a stale look.
let crestEdge = null;
let requestedCrest = 0;
let crestEdgeReady = false;
let foamPreset;
let bootCompiling = false;      // the first water shader is being built
let frameLoopStarted = false;
let wantFoamRolls = false;
let waterMaterialOther = null, waterOtherReady = null;   // the FOAM_ROLLS twin of `mat`
function updateFoamLook() {
  foamPreset = state.preset || liveSpotKey;
  const { foam, width } = foamLook(foamPreset, resolveWaterIntent(effectiveWaterIntent()));
  uniforms.uFoamRoll.value.set(foam, width);
  wantFoamRolls = foam > 0;
  if (bootCompiling && !frameLoopStarted) return;   // applied when the loop starts
  if (!frameLoopStarted) {
    // Still booting: nothing has compiled, so this is the first water build.
    if (wantFoamRolls) mat.defines.FOAM_ROLLS = 1;
    else delete mat.defines.FOAM_ROLLS;
    return;
  }
  swapWaterMaterial();
}
// FOAM_ROLLS is a define, so turning it on or off live is a second water
// shader, and that one compiles for many seconds on Windows too. Build it as
// its own material in the background and swap when it can draw; until then the
// water keeps its current look (compile.js).
function swapWaterMaterial() {
  const isOn = (m) => !!m.defines.FOAM_ROLLS;
  if (isOn(waterMesh.material) === wantFoamRolls) return;
  if (!waterMaterialOther) {
    const next = mat.clone();
    next.uniforms = uniforms;   // clone() copies the values; the water must share the live ones
    if (wantFoamRolls) next.defines.FOAM_ROLLS = 1;
    else delete next.defines.FOAM_ROLLS;
    waterMaterialOther = next;
    waterOtherReady = compileFor(renderer, new THREE.Mesh(geo, next), camera, null, scene);
  }
  const target = isOn(mat) === wantFoamRolls ? mat : waterMaterialOther;
  if (target === mat) { waterMesh.material = mat; return; }
  waterOtherReady.then(() => {
    if (isOn(target) === wantFoamRolls) waterMesh.material = target;
  });
}
function syncWaterDetail() {
  const activeIntent = effectiveWaterIntent();
  requestedCrest = resolveWaterIntent(activeIntent).crest;
  if (requestedCrest && !crestEdge) {
    crestEdge = createCrestEdge(THREE, uniforms, mat.defines, STAGE_Z0);
    world.add(crestEdge);
    // Added after boot, it compiles in the background before it is shown.
    crestEdgeReady = !frameLoopStarted;
    if (frameLoopStarted) {
      compileFor(renderer, crestEdge, camera, null, scene).then(() => {
        crestEdgeReady = true;
        crestEdge.visible = requestedCrest > 0;
      });
    }
  }
  if (crestEdge) crestEdge.visible = crestEdgeReady && requestedCrest > 0;
  updateFoamLook();
}
function setWaterIntentFromHash(h) {
  const parsed = waterIntentFromParams(h);
  waterExplicit = parsed !== null;
  waterIntent = parsed ?? ORIGINAL_INTENT;
  syncWaterDetail();
}
function syncLiveAtmosphere() {
  if (activeDayKey !== 'live') return;
  const hs = Number.isFinite(liveObs?.hs) ? liveObs.hs : 0;
  const windMps = isLiveRealtime() && Number.isFinite(liveWindObs?.speed)
    ? liveWindObs.speed
    : (Number.isFinite(activeWind?.speed) ? activeWind.speed : 0);
  const sky = isLiveRealtime() && Number.isFinite(liveWindObs?.skyCover)
    ? liveWindObs.skyCover
    : null;
  if (hs >= 1.9 || windMps >= 8.0) {
    liveAutoWaterIntent = selectWaterProfile('big-day');
  } else if (hs >= 1.0 || windMps >= 4.5) {
    liveAutoWaterIntent = selectWaterProfile('natural');
  } else {
    liveAutoWaterIntent = ORIGINAL_INTENT;
  }
  if (!waterExplicit) syncWaterDetail();
  if (!explicitFog) {
    const stormAir = (sky !== null && sky >= 85 && (hs >= 1.6 || windMps >= 6.0))
      || (hs >= 2.2 && windMps >= 7.0);
    if (stormAir) {
      const windBoost = Math.min(0.55, Math.max(0, (windMps - 6.0) * 0.08));
      const swellBoost = Math.min(0.35, Math.max(0, (hs - 1.8) * 0.18));
      state.fog = Math.round((1.55 + windBoost + swellBoost) * 10) / 10;
      liveAutoFog = true;
    } else if (liveAutoFog) {
      state.fog = 1;
      liveAutoFog = false;
    }
  }
}
// A4: the player's line on the face, 0 = out on the shoulder, 1 = in the
// pocket. null until someone actually steers, so the rider keeps his automatic
// pump and every default-path behaviour stays exactly as it was.
let riderTrim = null;
let trimKeyUp = false, trimKeyDown = false;
const TRIM_RATE = 1.9;    // full sweep of the face in about half a second
// Changing the board speed changes what kind of body the rider is, so the
// ride state has to start over -- the same reset discipline preset / setM4 /
// setPsi already use, and for the same reason: a carried-over xRider would
// hand the new rider the old one's position and lag.
function setRiderLook(v) {
  const n = Math.max(0, Number(v) || 0);
  if (n === riderLookaheadM) return;
  riderLookaheadM = n;
  refreshHUD();
}
// Held keys, integrated per frame rather than stepped per keydown: a surfer
// moves up and down the face continuously, and key REPEAT rate is an OS
// setting, so stepping on repeat would make the control feel different on
// different machines.
function tickTrim(dt) {
  if (!trimKeyUp && !trimKeyDown) return;
  if (riderTrim === null) riderTrim = 0.5;
  riderTrim = Math.min(1, Math.max(0, riderTrim
    + (trimKeyUp ? TRIM_RATE * dt : 0) - (trimKeyDown ? TRIM_RATE * dt : 0)));
}
function setRiderBoard(v) {
  const n = Math.max(0, Number(v) || 0);
  if (n === riderBoardMps) return;
  riderBoardMps = n;
  m4RideState.n = null; m4RideState.prevX = null;
  m4RideState.xRider = null; m4RideState.rideN = null;
  m4RideState.fallen = false; m4RideState.lastT = null;
  refreshHUD();
}

// snapshot of the model uniforms for the JS twin (alpha already in radians).
// m4Ride is the frame's emergent-line rider solve (null off the M4 path): the
// JS twin's surferState() returns it verbatim and the shaders read the same
// solve from u_surferPos, so mesh, Follow camera, audio and wake share one rider.
function modelP() {
  return {
    T: state.T, H0: state.H0, alphaRad: state.alpha * Math.PI / 180,
    xi: state.xi, sections: state.sections, dF: state.dF,
    chop: state.chop, aframe: state.aframe,
    geoMix: state.geoMix, contourX2: state.contourX2, contourX3: state.contourX3,
    stageStart: state.stageStart, stageEnd: state.stageEnd,
    reefWin: reefWindowKnots(state.stageStart, state.stageEnd),
    rideOffset: uniforms.u_rideOffset.value,
    m4Ride,
    // A1/A2. boardMps absent -> every dynamic line in m4RideSolve is skipped.
    // gapFn is the closeout predicate, injected on the same contract as zbFn
    // and phaseFn because bed.js owns the bake: with it the rider can tell a
    // wave that SHUT DOWN ahead of him (kickout) from one that OUTRAN him
    // (wipeout), and those are not the same event.
    boardMps: riderBoardMps > 0 ? riderBoardMps : undefined,
    gapFn: riderGapFn,
    lookaheadM: riderLookaheadM > 0 ? riderLookaheadM : undefined,
    trimInput: riderTrim === null ? undefined : riderTrim,
    // M6 part 3: the JS twin's phase field. Null off the Psi path, which makes
    // rayPhase() fall back to the frozen-LAM plane wave — the branch the twin
    // has always run. Set once per frame by the refraction bake below.
    phaseFn: psiPhaseFn,
    // 6a group-speed A/B (#cg=0): keeps the twins on the shader's envelope.
    cgLegacy: uniforms.u_cgLegacy.value > 0.5,
    // Forward-pitch A/B (#pitch=0): the twin has no skew (depthMix = 0 path)
    // but DOES carry the q schedule, so it has to revert with the shader.
    pitchOdd: uniforms.u_pitchOdd.value > 0.5,
    // #scoop: the legacy CPU surface (surfaceAt) mirrors the pocket scoop.
    // 0 outside a scoop build, so every default twin call is unchanged.
    scoop: SCOOP_BUILD ? uniforms.u_scoop.value : 0,
    // Set-envelope anchor: the uniforms are the one source (updated in the
    // frame sync below), so twin heights and GPU foam agree about when the
    // set is on the line. See model-js setEnv.
    setRef: uniforms.u_setRef.value, setAnchor: uniforms.u_setAnchor.value,
    setRefPhase: uniforms.u_setRefPhase.value,
    crestWarp: uniforms.u_crestWarp.value,
    depthFn: state.geoSpot
      ? (x, z) => {
          const fy = cameraFloorY(state.geoSpot, x, z, state.bedShape || 0, uniforms.u_waterLevel.value);
          return fy === null ? 99 : Math.max(-fy, 0.35);
        }
      : null,
    // Set-envelope modulation depth (#env). Same one-source rule: the twin
    // heights, the audio voice envelope and the GPU surface must share a floor.
    setDepth: uniforms.u_setDepth.value,
  };
}

// ---------- cameras ----------
// JS-side break line for camera placement only (sections omitted — cameras
// shouldn't jitter when the sections slider moves). Mirrors breakLine().
function breakLineJS(x) {
  return -coastCurve(x, modelP());   // the break line is the contour (MODEL.md 2.3)
}

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.zoomToCursor = true;
controls.screenSpacePanning = false;
controls.minDistance = ORBIT_MIN_DISTANCE;
controls.maxDistance = ORBIT_MAX_DISTANCE;
controls.maxPolarAngle = resolveMaxPolarAngle({ camName: 'Free', camUnder: false });

// ---------- camera aim: the BAKED line owns "where to look" ----------
// TODO Track 2 cheap partial. The rigs aimed via authored breakLineJS while
// the drawn line is the baked H0*Ks >= gamma*h locus (bed.js bakeBreakLine),
// which sits elsewhere — 5-9 deg of aim error. MODEL.md 4.5 assigns break
// LOCATION to physics, and the camera is a consumer of location, so the rigs
// now frame the bake's ACTION CENTROID: the mean (x, z) of the baked line over
// the stage with section-gap stations excluded (a gap is a withdrawn breaking
// claim — aiming at one frames water that deliberately does nothing).
//
// STABILITY over accuracy: the centroid is smoothed with a first-order lag in
// SIM seconds (rate independence — pause freezes it, speed scales it with the
// waves), because a camera that twitches when the tide moves the bake reads
// worse than a slightly-off camera. A preset switch SNAPS instead: gliding the
// aim across a re-centered world would pan through 100s of metres of nothing.
// #aim=0 is the A/B revert (authored-line aim, bit-identical to the old rigs).
let aimEnabled = true;
const AIM_TAU_S = 6;                  // aim glide time constant, sim seconds
const AIM_STEP_M = 5;                 // centroid sampling step along the stage
// (x, z) is the centroid the stage-scale shots frame; (cx, cz) is the Cover
// aim — a point ON the line, see bakedCoverAim — smoothed by the same lag.
const aimState = { x: 0, z: 0, cx: 0, cz: 0, ok: false, preset: null };

// Raw (unsmoothed) action centroid of the current bake, or null without one.
// Same stage restriction as stageAlpha(): the bake's flat flanks are not surf.
function bakedAimCentroid() {
  if (!lastBaked) return null;
  const P = modelP();
  const lo = (P.stageStart ?? -110) + 10, hi = (P.stageEnd ?? 290) - 10;
  let sx = 0, sz = 0, n = 0;
  for (let x = lo; x <= hi; x += AIM_STEP_M) {
    if (breakGapAt(x, lastBaked.x0, lastBaked.x1)) continue;
    const z = breakZAt(x, lastBaked.x0, lastBaked.x1);
    if (!Number.isFinite(z)) continue;
    sx += x; sz += z; n++;
  }
  return n ? { x: sx / n, z: sz / n } : null;
}

// The Cover aim (2026-09-01): the station where the SET-PEAK crest crosses the
// drawn break line, as a point on that line.
//
// The centroid is the wrong target for a close-up. It is the MEAN of the line,
// and on a curved line the mean is not on the line: at Sewers it sits 65 m
// shoreward of the line at its own x, so a camera parked 16 m off it framed a
// section gap from ~80 m and the crash-transport rig read 0.07% cover coverage
// against 0.32% from the cliff (TODO 2026-09-01). Measured with
// scripts/measure_cover_aim.mjs over the twelve baked preset/day cells: the
// centroid shot had the set-peak head in frame in 0 of 12 cells at the card day.
//
// What this computes is the JS twin of the sheets' breakpoint marker at
// t = SET_ANCHOR_S: `pocket` sampled ON the line is crestNear(theta)*env^2*reef
// (model-glsl ocean(): the distance bell is 1 there), so its argmax over the
// stage is where a crest is crossing the line while the set is on it. Gap
// stations are excluded exactly as bakedAimCentroid excludes them — the
// lifecycle fires no crash inside a gap (breakMask), so there is nothing there
// to frame. Same phase field as the GPU (rayPhase follows P.phaseFn), same
// envelope (setEnv on the live u_setRef), same sections shift as the drawn
// line (sectionShift, which the bake alone does not carry).
//
// It is STILL a still camera: the point depends on the bake and the house set
// clock, not on the running sim time, so a permalink at any `sim=` gets the
// same shot, and the head passes through the frame once per period. The GPU
// argmax at t = 45 agreed with this twin to within one 2 m station on every
// baked cell when it landed (rig column `coverAimRaw` vs `headAt45`).
const COVER_AIM_STEP_M = 2;
function bakedCoverAim() {
  if (!lastBaked) return null;
  const P = modelP();
  const lo = (P.stageStart ?? -110) + 10, hi = (P.stageEnd ?? 290) - 10;
  const w = 2 * Math.PI / P.T;
  let best = null, bestScore = -Infinity;
  for (let x = lo; x <= hi; x += COVER_AIM_STEP_M) {
    if (breakGapAt(x, lastBaked.x0, lastBaked.x1)) continue;
    const zb = breakZAt(x, lastBaked.x0, lastBaked.x1) + sectionShift(x, P);
    if (!Number.isFinite(zb)) continue;
    const theta = w * SET_ANCHOR_S - wavePhaseAt(x, zb, SET_ANCHOR_S, P);
    // crestNear, as model-glsl writes it: smoothstep(0.55, 0.98, cos(theta))
    const u = Math.min(Math.max((Math.cos(theta) - 0.55) / (0.98 - 0.55), 0), 1);
    const near = u * u * (3 - 2 * u);
    const env = setEnvAt(x, zb, SET_ANCHOR_S, P);
    const score = near * env * env * reefWindow(x, P);
    if (Number.isFinite(score) && score > bestScore) { bestScore = score; best = { x, z: zb }; }
  }
  return best;
}

function updateAim(simDt) {
  if (!aimEnabled || !lastBaked) { aimState.ok = false; return; }
  const c = bakedAimCentroid();
  if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)) { aimState.ok = false; return; }
  // The Cover point rides the same state: no crossing found (a bake with every
  // stage station gapped) falls back to the centroid rather than to nothing.
  const cv = bakedCoverAim() || c;
  if (!aimState.ok || aimState.preset !== state.preset) {
    aimState.x = c.x; aimState.z = c.z;
    aimState.cx = cv.x; aimState.cz = cv.z;
    aimState.ok = true; aimState.preset = state.preset;
    return;
  }
  // First-order lag: k depends only on elapsed sim seconds, never on frame
  // rate — 63% of a tide-moved line is absorbed after AIM_TAU_S seconds
  // whether that took 60 frames or 600.
  const k = 1 - Math.exp(-Math.max(simDt, 0) / AIM_TAU_S);
  aimState.x += (c.x - aimState.x) * k;
  aimState.z += (c.z - aimState.z) * k;
  aimState.cx += (cv.x - aimState.cx) * k;
  aimState.cz += (cv.z - aimState.cz) * k;
}

const aimOn = () => aimEnabled && aimState.ok;

// Cliff = web/'s cliff camera (16 m over the point, shooting the lineup);
// Lineup = low telephoto water view used to judge face/lip negative space;
// Drone = high near-top-down matching web/'s ortho drone window (~±170 m in
// z at fov 50 -> height ≈ 170/tan(25°) ≈ 365 m; slight z offset keeps the
// look-at well-conditioned and puts seaward at the top of frame like web/).
// Follow = web/'s surfer-follow cliff shot: telephoto from the point, target
// tracking surferState, zoom ∝ 1/distance (updated per-frame in the loop —
// the pos/target here only seed the switch-in frame).
// POV = rider-eye shot. Its seed is replaced on the first frame by the
// authoritative surface query; unlike Follow it never stands on the cliff.
// Cliff/Follow stand on the REAL cliff once bathymetry is loaded: 12 m inland
// of the measured waterline at the camera's along-shore station, eye height
// above the actual ground. Before the seabed existed these shots sat at a
// hand-tuned 16 m over open water, which now puts them inland of the shore
// and buries the lineup behind a sand berm.
const EYE_H = 3.6;                    // standing height above the cliff top
function cliffStation(x) {
  // Shoreward of the break line, not seaward: the line is a contour now, so
  // "+" is the land side. The unmapped site has no measured cliff to stand on.
  if (!state.geoSpot) return [x, 16, breakLineJS(x) + 60];
  const top = cliffTop(state.geoSpot, x, MSL_ABOVE_NAVD88);
  // Houses stand on the cliff since 2026-11-30 and one sat on this station at
  // Second Peak: Cliff, Follow and two of the Tour's three legs showed a wall.
  // Step to the nearest clear ground still on the cliff top, seaward first.
  // Cached: Follow asks every frame. The key changes when the footprints load.
  const key = `${state.geoSpot}|${x}|${buildingsLayer.loaded()}`;
  if (cliffStationCache.key !== key) {
    const st = clearStation(x, top.z, top.elev, {
      blocked: (cx, cz) => buildingsLayer.blocked(cx, cz, CLIFF_CLEARANCE_M),
      ground: (cx, cz) => bedElevAt(state.geoSpot, cx, cz) - MSL_ABOVE_NAVD88,
    });
    cliffStationCache.key = key;
    cliffStationCache.value = [st.x, st.elev + EYE_H, st.z];
  }
  return cliffStationCache.value.slice();
}
const CLIFF_CLEARANCE_M = 3;          // keep a wall this far from the lens
const cliffStationCache = { key: null, value: null };
// The along-shore station Cliff/Follow stand at. 210 was tuned on Second Peak
// and is past stageEnd for EVERY mapped spot (Sewers ends at x=75.6): each
// preset re-centers the world on its own surf node, and off the measured
// bounds the coastline swings inland — at Sewers the waterline recedes from
// z≈126 at the peak to z≈252 at x=210, so a camera parked there stood ~290 m
// inland with the bluff plateau filling the frame. Clamp to the preset's own
// down-point stage end instead; the synthetic site keeps the original number.
function cliffStationX() {
  return state.geoSpot ? Math.min(210, state.stageEnd ?? 215) : 210;
}

// ---- Lookout: the 2026-09-05 fixture pose, replayed ----------------------
// Not a designed shot. Every number is read off one photograph — frame
// cliff-cam-reference.jpg in docs/research/assets/pleasure-point-2026-09-05/,
// taken from the cliff top at 38th Avenue at 11:14 PDT — so a capture here and
// that photograph are the same frame and can be laid side by side. This is
// what the fixture's per-frame pose was recorded FOR; the other cameras are
// compositions, this one is a measurement.
//
// The position is absolute (ENU metres from the OSM apex origin), not relative
// to a spot, so it stays the same physical place under every preset: loaded at
// Second Peak it correctly stands 400 m up the point rather than teleporting.
// Height comes from the DEM, not from the phone — a GPS altitude confirms a
// terrain surface, it never replaces one — and at this frame the two agree to
// 0.63 m (manifest `gps_minus_dem_m`).
//
// Pitch is not in EXIF; iOS records no tilt. It is solved instead from where
// the horizon falls in the photograph — row 313 of 960 — which at this frame's
// 31.4 deg vertical field is 5.59 deg below level. Field of view comes from the
// 48 mm equivalent focal length on the long axis.
const LOOKOUT = {
  frame: 'cliff-cam-reference.jpg',
  enuM: [817.1, 542.3],   // manifest stage_x_m / stage_y_m, PP apex origin
  headingDeg: 187.3,      // EXIF GPSImgDirection, true north
  vfovDeg: 31.4,
  pitchDeg: 5.59,         // solved from the horizon row, not recorded
  eyeH: 1.55,             // hand-held, no tripod; DEM ground + standing height
};
// ENU -> the active preset's stage frame. Every profile carries its own origin
// and basis, so this is a plain change of basis, not an approximation.
function lookoutBasis() {
  return state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null;
}
function enuToStage(pr, dE, dN) {
  return [dE * pr.stageAlongENU[0] + dN * pr.stageAlongENU[1],
          dE * pr.stageShoreENU[0] + dN * pr.stageShoreENU[1]];
}
function lookoutStation() {
  const pr = lookoutBasis();
  // The unmapped site has no profile and therefore no frame to replay.
  if (!pr) return cliffStation(cliffStationX());
  const [x, z] = enuToStage(pr, LOOKOUT.enuM[0] - pr.stageOriginENU[0],
                                LOOKOUT.enuM[1] - pr.stageOriginENU[1]);
  const ground = bedElevAt(state.geoSpot, x, z) - MSL_ABOVE_NAVD88;
  return [x, ground + LOOKOUT.eyeH, z];
}
function lookoutTarget() {
  const pr = lookoutBasis();
  if (!pr) return [-30, 2, breakLineJS(-30) - 25];
  const [x, y, z] = lookoutStation();
  const h = LOOKOUT.headingDeg * Math.PI / 180;
  const [dx, dz] = enuToStage(pr, Math.sin(h), Math.cos(h));
  // Aim at where the ray meets the water plane, not at a fixed range. Only the
  // DIRECTION matters to the shot, but the target is a point the eye clamp acts
  // on: clampEye() lifts any target that falls below the bed, and a first pass
  // used D = 260 m, which put the target 12 m UNDER the seabed. It was lifted
  // to the floor, the pitch came back 3.39 deg instead of 5.59, and the horizon
  // sat 107 px low against the photograph. Landing on y = 0 keeps the target
  // above the bed everywhere seaward, so the solved pitch survives the clamp.
  const tanP = Math.tan(LOOKOUT.pitchDeg * Math.PI / 180);
  const D = Math.min(Math.max(y / Math.max(tanP, 1e-3), 40), 400);
  return [x + D * dx, y - D * tanP, z + D * dz];
}

const CAM_PRESETS = [
  { name: 'Free',   pos: () => [-140, 55, -230],                              target: () => [40, 0, 40] },
  // Cliff aims at the peak, seaward of the break — not down the coast axis:
  // the stand is a plateau 30-45 m inland whose up-coast top runs at roughly
  // eye level, so a shot along the shore toward x=-120 keeps that bluff in
  // half the frame at every mapped spot. Telephoto (30) crops the foreground
  // the same way Follow's zoom does.
  // Cliff/Lineup/Drone aim at the baked line's action centroid when a bake
  // exists (see "camera aim" above); each closure keeps its authored-line
  // framing as the fallback (unmapped site, A-frame, #m4=0) and as the #aim=0
  // A/B revert. Lineup and Drone translate their whole rig with the aim point
  // so the pos/target geometry (and therefore the shot's character) is
  // unchanged — only where it is parked moves.
  { name: 'Cliff',  pos: () => cliffStation(cliffStationX()),
    target: () => aimOn() ? [aimState.x, 2, aimState.z]
                          : [-30, 2, breakLineJS(-30) - 25], fov: 30 },
  // Lookout sits deliberately outside AIM_SHOTS: a replayed pose that re-aims
  // itself at the action centroid is no longer the photograph's frame.
  { name: 'Lookout', pos: lookoutStation, target: lookoutTarget, fov: LOOKOUT.vfovDeg },
  { name: 'Lineup', pos: () => aimOn() ? [aimState.x + 35, 8.5, aimState.z - 30]
                                       : [35, 8.5, breakLineJS(35) - 30],
    target: () => aimOn() ? [aimState.x, 4.0, aimState.z + 2]
                          : [0, 4.0, breakLineJS(0) + 2], fov: 32 },
  // Drone is deliberately NOT nadir (2026-08-22). It was pos.y = 365 over a
  // 40 m shoreward offset, i.e. atan(40/365) = 6.25 deg off straight down —
  // near enough to top-down that the wave read as a plan diagram: a crest has
  // no silhouette from directly above, so height, fold and lip all project
  // onto nothing and the shot could only ever show the PLAN of the break
  // (peel direction, foam area) and never its FORM. Tilting to
  // DRONE_TILT_DEG off nadir gives the crest something to stand up against.
  // Altitude is held and the station moves, so the scale of the shot is
  // unchanged to within 1/cos(tilt) = 3.5%; only the obliquity moves.
  //
  // NOTE FOR THE INSTRUMENTS: the QA sets sheet shoots every row at cam=drone
  // and reports a bright-PIXEL fraction, which is a projection of the scene
  // into THIS camera. Those numbers are not comparable across this change —
  // rebuild the sheet rather than diffing pix columns over it.
  { name: 'Drone',  pos: () => aimOn() ? [aimState.x, DRONE_ALT_M, aimState.z + DRONE_OFFSET_M]
                                       : [0, DRONE_ALT_M, STAGE_Z0 + DRONE_OFFSET_M],
    target: () => aimOn() ? [aimState.x, 0, aimState.z]
                          : [0, 0, STAGE_Z0] },
  // The headland shot. Round-2 finding (ROUND2_FINDINGS_2026-08-11): Sewer
  // Peak's DEM patch already carries 111.5 deg of coastline rotation including
  // the OSM apex — the Drone framing just crops it (footprint ends z=+173 m,
  // the corner's limbs sweep to +320). Higher and aimed shoreward, the corner
  // is in frame; a camera fix, not geometry work.
  // ---- Cover: the close-up (2026-08-22) ----------------------------------
  // The magazine-cover shot, and the only camera in the bank built to judge
  // APPEARANCE rather than to read the model. Every other preset frames the
  // stage: Cliff and Lineup stand off tens of metres to keep a peel in frame,
  // Drone reads the plan. None of them puts water close enough to ask whether
  // the surface is convincing AS WATER, which is the question a cover asks.
  //
  // Geometry, and why each number: it stands COVER_STANDOFF_M off the aim
  // point — the station where the set-peak crest crosses the DRAWN break line
  // (bakedCoverAim; until 2026-09-01 this was the line's action centroid,
  // which is not on the line and at Sewers framed a section gap from 80 m) —
  // down-point of it (aim.x + standoff) so the wave is coming toward
  // the lens and presents its face rather than being seen edge-on, and
  // SHOREWARD of it (aim.z + standoff*0.55) so the camera looks BACK at the
  // advancing face, which is the side a wave's face is on and where a water
  // photographer sits. (First cut had this seaward and framed the BACK of the
  // swell — an unlit dark hump against sky, no lip, no pocket. The face is
  // shoreward of the crest; the sign is the whole shot.)
  // COVER_EYE_M is deliberately near the surface: a lip only
  // overhangs against a low horizon, and from any height the barrel closes up.
  // Telephoto (fov 28) crops the stage out and lets the wave fill the frame.
  //
  // A HAZARD, stated: this parks the camera close to, and sometimes inside,
  // breaking water — which is what it is for. The world-collision clamp
  // (#noclip) is what keeps it out of the mesh; if the clamp ever fights the
  // framing, that is the clamp doing its job and the standoff wants raising,
  // not the clamp disabling.
  { name: 'Cover',  pos: () => aimOn()
      ? [aimState.cx + coverK()*COVER_STANDOFF_M, coverEyeM(), aimState.cz + coverK()*COVER_STANDOFF_M*0.55]
      : [coverK()*COVER_STANDOFF_M, coverEyeM(), breakLineJS(coverK()*COVER_STANDOFF_M) + coverK()*COVER_STANDOFF_M*0.55],
    target: () => aimOn() ? [aimState.cx, coverK()*COVER_AIM_Y_M, aimState.cz]
                          : [0, coverK()*COVER_AIM_Y_M, breakLineJS(0)], fov: 28, near: 0.15 },
  // ---- Dive: under the wave (2026-12-10) -----------------------------------
  // The underwater shot: outside the break and down-point of the aim station,
  // at about half the water's depth, looking in and up at the breaking crest
  // from below with the seabed running away under it. Parked on the same
  // set-peak station as Cover, so the two are the same wave from either side
  // of the surface. The frame loop holds it under the surface (DIVE_UNDER_M)
  // and the world clamp holds it off the bed.
  { name: 'Dive',   pos: () => { const [x, z] = diveStation(); return [x, diveEyeY(x, z), z]; },
    target: () => aimOn() ? [aimState.cx - 4, -0.15, aimState.cz + 3]
                          : [-4, -0.15, breakLineJS(-4) + 3], fov: 62, near: 0.15 },
  { name: 'Point',  pos: () => [0, 560, 200],                                 target: () => [0, 0, 140] },
  { name: 'Follow', pos: () => cliffStation(cliffStationX()),                 target: () => [0, 2, breakLineJS(0) - 11] },
  { name: 'POV',    pos: () => [0, 2, breakLineJS(0) - 11],                   target: () => [30, 2, breakLineJS(30) - 11],
    fov: POV_FOV_DEG, near: POV_NEAR_M },
  // Tour's own pos/target is only where it is parked before the first cut —
  // the legs resolve through CAM_PRESETS by name (TOUR_SHOTS). Kept in step
  // with Drone so the park frame and the first leg are the same shot.
  { name: 'Tour',   pos: () => [0, DRONE_ALT_M, STAGE_Z0 + DRONE_OFFSET_M],   target: () => [0, 0, STAGE_Z0] },
];
let camIdx = 0;
const BASE_FOV = 50;

// Tour = the screensaver camera: hard cuts Drone -> Cliff -> Follow on a fixed
// SIM-time cadence (rate independence: pausing freezes the cut clock too, and
// speed scaling shortens the shots with the waves). No easing by design — a
// cut reads as a camera change; a glide reads as a mistake.
// Dive joined on 2026-12-10: the tour goes under once per round.
const TOUR_SHOTS = ['Drone', 'Cliff', 'Follow', 'Dive'];
const TOUR_CUT_S = 24;
let tourLeg = -1;   // last leg applied; -1 forces a cut on the first frame

const _worldUp = new THREE.Vector3(0, 1, 0);
const _audioCam = { position: new THREE.Vector3() };   // the eye in STAGE coordinates, for sound.js
const _camRight = new THREE.Vector3();                  // screen-right in STAGE coordinates
const _povDesiredEye = new THREE.Vector3();
const _povDesiredForward = new THREE.Vector3(1, 0, 0);
const _povDesiredUp = new THREE.Vector3(0, 1, 0);
const _povNormalHorizontal = new THREE.Vector3();
const _povTarget = new THREE.Vector3();
const _povFwdWorld = new THREE.Vector3();   // povState.forward with the stage -> world sign
const povState = {
  ready: false,
  eye: new THREE.Vector3(),
  forward: new THREE.Vector3(1, 0, 0),
  up: new THREE.Vector3(0, 1, 0),
  surface: new THREE.Vector3(),
  sourceX: null,
  sourceZ: null,
};

// Aim tracking stops the moment the user grabs the orbit and stays off until
// the next explicit camera choice: the reader's framing outranks the rig's.
let userOrbited = false;
let customSetViewActive = false;
let activeLookoutBounds = null;
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');
let activeGlide = null;
let camBeforeWaterToggle = null;
let coverSubmergedByUser = false;
let pendingSpotReframe = null;
let spotFreePose = null;
let spotPointPose = null;
let followYawOffset = 0;
let followPitchOffset = 0;
let followZoomMul = 1;
let tourYawOffset = 0;
let tourPitchOffset = 0;
const tourBasePos = new THREE.Vector3();
const tourBaseTarget = new THREE.Vector3();
const _prevOrbitTarget = new THREE.Vector3();
const flyKeysHeld = new Set();
let shiftHeld = false;
const flyVel = new THREE.Vector3();
const _flyFwd = new THREE.Vector3();
const _flyRight = new THREE.Vector3();
const _flyMove = new THREE.Vector3();
const _flyDesired = new THREE.Vector3();
const _glidePos = new THREE.Vector3();
const _glideTarget = new THREE.Vector3();
const _dblRaycaster = new THREE.Raycaster();
const _dblNdc = new THREE.Vector2();

function canSmoothGlide() {
  return hashSyncReady && !screensaverOn && state.speed > 0 && !REDUCED_MOTION.matches;
}

function resetFlyMotion() {
  flyVel.set(0, 0, 0);
}

function syncPolarLimit(camUnderOverride = null) {
  const camName = CAM_PRESETS[camIdx]?.name;
  const camUnder = camUnderOverride !== null ? camUnderOverride : (uniforms?.u_camUnder?.value > 0.5);
  controls.maxPolarAngle = resolveMaxPolarAngle({ camName, camUnder });
}

function activeRegionBounds() {
  return activeLookoutBounds || REGION_BOUNDS;
}

function presetStagePose(p) {
  if (p.name === 'Free' && spotFreePose) return { pos: spotFreePose.pos, target: spotFreePose.target };
  if (p.name === 'Point' && spotPointPose) return { pos: spotPointPose.pos, target: spotPointPose.target };
  return { pos: p.pos(), target: p.target() };
}

controls.addEventListener('start', () => {
  userOrbited = true;
  customSetViewActive = false;
  if (activeGlide) {
    activeGlide = null;
    clearOrbitMomentum(controls);
  }
});
// The shots that follow the aim point per frame while the user has not taken
// over. Follow is deliberately absent — it tracks the rider, who already rides
// the baked line (m4RideSolve), so it aims off the bake by construction.
const AIM_SHOTS = new Set(['Cliff', 'Lineup', 'Drone', 'Cover', 'Dive']);
// Cover follows the drawn wave (camera-framing.js): the three COVER_* numbers
// are its geometry at the reference wave, scaled by how tall this one is drawn.
// The eye keeps a floor so the lens stays above the chop on the smallest days.
const COVER_FLOAT_M = 0.5;
// Dive stands 8 m down-point and 12 m seaward of the aim station.
const DIVE_UNDER_M = 0.6;             // never closer to the surface than this
function diveStation() {
  return aimOn() ? [aimState.cx + 8, aimState.cz - 12] : [8, breakLineJS(8) - 12];
}
// Eye height in stage y (0 = still water): 0.55 of the way down, at most 2.2 m
// under. Where there is no bed to measure, a declared 1.8 m.
function diveEyeY(x, z) {
  if (!state.geoSpot) return -1.8;
  const depth = uniforms.u_waterLevel.value - bedElevAt(state.geoSpot, x, z);
  return Number.isFinite(depth) && depth > 0.9 ? -Math.min(2.2, 0.55 * depth) : -0.9;
}
function coverK() { return coverScale(state.H0, getVis()); }
function coverEyeM() { return Math.max(0.55, coverK()*COVER_EYE_M); }

function applyCam(i, { instant = false, fromQuickToggle = false, forceReset = false } = {}) {
  if (!fromQuickToggle) camBeforeWaterToggle = null;
  camIdx = i;
  userOrbited = false;
  customSetViewActive = false;
  coverSubmergedByUser = false;
  resetFlyMotion();
  followYawOffset = 0;
  followPitchOffset = 0;
  followZoomMul = 1;
  tourYawOffset = 0;
  tourPitchOffset = 0;
  if (forceReset) {
    spotFreePose = null;
    spotPointPose = null;
  }
  camera.up.set(0, 1, 0);
  const p = CAM_PRESETS[i];
  activeLookoutBounds = p.name === 'Lookout'
    ? resolveRegionBounds({ camName: 'Lookout', posStage: p.pos(), targetStage: p.target() })
    : null;
  // Follow, POV and Tour own the camera every frame; OrbitControls would fight the
  // track. Leaving them restores free orbiting and the wide field of view.
  const scripted = p.name === 'Follow' || p.name === 'POV' || p.name === 'Tour';
  controls.enabled = !scripted;
  if (p.name === 'POV') povState.ready = false;
  if (p.name === 'Tour') tourLeg = -1;   // re-entering always cuts immediately
  syncPolarLimit(p.name === 'Dive' ? true : false);

  const shouldGlide = !instant && canSmoothGlide() && p.name !== 'POV' && p.name !== 'Tour';
  if (!shouldGlide) {
    activeGlide = null;
    if (p.name === 'Free' && spotFreePose) {
      camera.position.set(...toWorld(spotFreePose.pos));
      controls.target.set(...toWorld(spotFreePose.target));
    } else if (p.name === 'Point' && spotPointPose) {
      camera.position.set(...toWorld(spotPointPose.pos));
      controls.target.set(...toWorld(spotPointPose.target));
    } else {
      camera.position.set(...toWorld(p.pos()));
      controls.target.set(...toWorld(p.target()));
    }
    camera.near = p.near || 0.5;
    if (!scripted || p.name === 'POV') {
      camera.fov = p.fov || BASE_FOV;
      camera.updateProjectionMatrix();
    }
    if (!scripted) clearOrbitMomentum(controls);
    else camera.lookAt(controls.target);
  } else {
    if (!scripted) clearOrbitMomentum(controls);
    const toNear = p.near || 0.5;
    const initialPose = presetStagePose(p);
    camera.near = Math.min(camera.near, toNear);
    camera.updateProjectionMatrix();
    activeGlide = {
      elapsed: 0,
      duration: GLIDE_DURATION_S,
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      fromFov: camera.fov,
      toPos: new THREE.Vector3(...toWorld(initialPose.pos)),
      toTarget: new THREE.Vector3(...toWorld(initialPose.target)),
      toFov: p.fov || BASE_FOV,
      toNear,
      follow: p.name === 'Follow',
      getPose: p.name === 'Follow'
        ? null
        : () => {
            const pose = presetStagePose(p);
            return {
              pos: _glidePos.set(...toWorld(pose.pos)),
              target: _glideTarget.set(...toWorld(pose.target)),
              fov: p.fov || BASE_FOV,
            };
          },
    };
  }
  refreshHUD();
}

// hard cut to a named shot (Tour legs reuse the presets' own framing)
function cutToShot(name) {
  userOrbited = false;
  customSetViewActive = false;
  coverSubmergedByUser = false;
  tourYawOffset = 0;
  tourPitchOffset = 0;
  followYawOffset = 0;
  followPitchOffset = 0;
  camera.up.set(0, 1, 0);
  const p = CAM_PRESETS.find((c) => c.name === name);
  activeLookoutBounds = p?.name === 'Lookout'
    ? resolveRegionBounds({ camName: 'Lookout', posStage: p.pos(), targetStage: p.target() })
    : null;
  camera.position.set(...toWorld(p.pos()));
  controls.target.set(...toWorld(p.target()));
  tourBasePos.copy(camera.position);
  tourBaseTarget.copy(controls.target);
  camera.near = p.near || 0.5;
  camera.fov = p.fov || BASE_FOV;
  camera.updateProjectionMatrix();
  camera.lookAt(controls.target);
}

// per-frame Follow update: telephoto tracking, zoom ∝ 1/distance (web/ parity:
// zoom factor clamp(1500/dist, 2, 6.5); fov = 2*atan(1/zoom) is the same
// mapping web/'s ray basis rd = fw*zoom + ... encodes)
const _followPos = new THREE.Vector3();
const _followTarget = new THREE.Vector3();
function computeFollowPose(sWorld) {
  // Stand where the Cliff preset stands — the comment above CAM_PRESETS always
  // said Follow was on the real cliff, but this hardcoded an offset off the old
  // tilted break line instead, which put it out to sea once the line moved.
  const [cx, cy, cz] = cliffStation(cliffStationX());
  _followPos.set(cx, cy, cz * Z_SIGN);
  _followTarget.set(sWorld.x, 2.0, sWorld.z * Z_SIGN);   // web/ aims at (x, 2, z)
  const touring = CAM_PRESETS[camIdx]?.name === 'Tour';
  const yawOff = touring ? tourYawOffset : followYawOffset;
  const pitchOff = touring ? tourPitchOffset : followPitchOffset;
  const zoomMul = touring ? tourZoom : followZoomMul;
  applySphericalOrbitOffset(_followPos, _followTarget, yawOff, pitchOff);
  // sWorld is the rider group's position, i.e. STAGE coordinates (the group
  // lives under `world`); the camera alone is in world space.
  const dist = Math.hypot(sWorld.x - cx, sWorld.z - cz);
  const baseZoom = Math.min(Math.max(1500 / Math.max(dist, 40), 2.0), 6.5);
  const zoom = Math.min(Math.max(baseZoom * zoomMul, 0.7), 16.0);
  const fov = Math.min(Math.max(2 * Math.atan(1 / zoom) * 180 / Math.PI, 6), 88);
  return { pos: _followPos, target: _followTarget, fov };
}
function updateFollowCam(sWorld) {
  const { pos, target, fov } = computeFollowPose(sWorld);
  camera.position.copy(pos);
  controls.target.copy(target);
  if (Math.abs(camera.fov - fov) > 1e-4) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(controls.target);
}

// Rider-eye camera. Translation follows the authoritative displaced surface;
// gaze follows the horizontal ride velocity so local chop and face pitch do
// not become involuntary head snaps. A small, capped fraction of structural
// surface tilt reaches camera.up to keep the board/face relationship legible
// without rolling the horizon through the full board normal.
function updatePovCam(sWorld, ride, surface, simDt) {
  _povDesiredForward.set(ride.vx, 0, ride.vz);
  if (_povDesiredForward.lengthSq() < 1e-8) _povDesiredForward.copy(povState.forward);
  else _povDesiredForward.normalize();

  _povDesiredEye.copy(sWorld)
    .addScaledVector(_worldUp, POV_EYE_ABOVE_BOARD_M)
    .addScaledVector(_povDesiredForward, POV_EYE_FORWARD_M);

  _povNormalHorizontal.set(surface.normal.x, 0, surface.normal.z);
  const horizontalLen = _povNormalHorizontal.length();
  if (horizontalLen > 1e-8) _povNormalHorizontal.multiplyScalar(1 / horizontalLen);
  const surfaceTilt = Math.atan2(horizontalLen, Math.max(Math.abs(surface.normal.y), 1e-3));
  const cameraTilt = Math.min(surfaceTilt * 0.18, POV_MAX_ROLL_RAD);
  _povDesiredUp.copy(_worldUp).multiplyScalar(Math.cos(cameraTilt))
    .addScaledVector(_povNormalHorizontal, Math.sin(cameraTilt)).normalize();

  // First frame and crest handoffs snap. Ordinary board motion is filtered in
  // SIM seconds so slow motion slows the rig with the wave, and pause holds it.
  const handoff = povState.ready && povState.eye.distanceTo(_povDesiredEye) > 25;
  if (!povState.ready || handoff) {
    povState.eye.copy(_povDesiredEye);
    povState.forward.copy(_povDesiredForward);
    povState.up.copy(_povDesiredUp);
    povState.ready = true;
  } else {
    const k = 1 - Math.exp(-Math.max(simDt, 0) / POV_TAU_S);
    povState.eye.lerp(_povDesiredEye, k);
    povState.forward.lerp(_povDesiredForward, k).normalize();
    povState.up.lerp(_povDesiredUp, k).normalize();
  }

  povState.surface.copy(surface.position);
  povState.sourceX = ride.x;
  povState.sourceZ = ride.z;
  // povState is kept in STAGE coordinates; the camera is the world-space thing.
  camera.position.set(povState.eye.x, povState.eye.y, povState.eye.z * Z_SIGN);
  camera.up.set(povState.up.x, povState.up.y, povState.up.z * Z_SIGN);
  camera.fov = POV_FOV_DEG;
  camera.near = POV_NEAR_M;
  camera.updateProjectionMatrix();
  _povFwdWorld.set(povState.forward.x, povState.forward.y, povState.forward.z * Z_SIGN);
  _povTarget.copy(camera.position).addScaledVector(_povFwdWorld, 24)
    .addScaledVector(camera.up, 0.25);
  controls.target.copy(_povTarget);
  camera.lookAt(_povTarget);
}

// ---------- HUD ----------
const hudPreset = document.getElementById('hudPreset');
const hudCam = document.getElementById('hudCam');
const hudSurfer = document.getElementById('hudSurfer');
const hudRide = document.getElementById('hudRide');
const hudRideKey = document.getElementById('hudRideKey');
const hudGeo = document.getElementById('hudGeo');
const hudAudio = document.getElementById('hudAudio');
const hudAlpha = document.getElementById('hudAlpha');
const hudXi = document.getElementById('hudXi');
const hudLam = document.getElementById('hudLam');
const hudSwell = document.getElementById('hudSwell');
const hudClamp = document.getElementById('hudClamp');
const hudClampKey = document.getElementById('hudClampKey');
const topMenusEl = document.getElementById('topMenus');
const topPaused = document.getElementById('topPaused');
const topLive = document.getElementById('topLive');

// "Live · 0.7 m · 12 s · +0.3 m ↑ · 09:00", in the bar a viewer always sees.
// The time is the reading's own (SC116 is hourly), not the fetch's, and past
// LIVE_STALE_MS the age is spelled out: a 09:00 reading at 17:00 is not "live".
function liveBadge(now = Date.now()) {
  if (activeDayKey !== 'live') return null;
  if (liveStatus === 'down') return { text: 'Live data unavailable', cls: 'is-down' };
  if (!liveObs) return { text: 'Live · loading', cls: '' };
  const atMs = liveObs.time ? liveObs.time * 1000 : liveObs.fetched;
  const at = new Date(atMs);
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const ageMs = now - atMs;
  const old = Number.isFinite(ageMs) && ageMs > LIVE_STALE_MS;
  const h = Math.round(ageMs / 3600000);
  const age = old ? (h >= 48 ? `${Math.round(h / 24)} d old` : `${h} h old`) : null;
  let tidePart = '';
  let windPart = '';
  if (activeClock && Number.isFinite(activeClockMs)) {
    const lw = activeLiveWaterClamp();
    const tVal = lw ? lw.observed : activeClock.tide.predicted;
    const trend = tideTrendAt(activeClockMs);
    const sgn1 = `${tVal >= 0 ? '+' : '\u2212'}${Math.abs(tVal).toFixed(1)}`;
    tidePart = ` · ${sgn1} m ${trend.arrow}`;
    if (activeWind?.observed && activeWind.speed >= 5.5) {
      windPart = ` · ${activeWind.label.replace(/\s*\(gusts[^)]*\)/, '')}`;
    }
  }
  // Phone width (the CSS breakpoint): height, compact tide + trend, and age once it matters.
  // The period, the reading's clock time and "cached" go to the tooltip and
  // the drawer; the amber dot still marks a cached or old reading.
  if (NARROW_BAR.matches) {
    return {
      text: `Live · ${liveObs.hs.toFixed(1)} m${tidePart}${age ? ` · ${age}` : ''}`,
      cls: old || liveObs.stale ? 'is-stale' : '',
    };
  }
  let text = `Live · ${liveObs.hs.toFixed(1)} m · ${Math.round(liveObs.tp)} s${tidePart}${windPart} · ${hhmm}`;
  if (age) text += ` · ${age}`;
  if (liveObs.stale) text += ' · cached';
  return { text, cls: old || liveObs.stale ? 'is-stale' : '' };
}

// Only the same-origin opening frame shares its reading with the essay.
// Store it on the frame so a slow parent load cannot miss the first update.
const conditionsFrame = window.frameElement?.hasAttribute('data-current-conditions')
  ? window.frameElement : null;
function syncLiveBadge() {
  if (conditionsFrame) {
    const reading = JSON.stringify({
      status: activeDayKey === 'live' && clockLive ? liveStatus : 'manual',
      swell: liveObs, tide: activeClock?.tide.predicted,
    });
    if (conditionsFrame.dataset.reading !== reading) conditionsFrame.dataset.reading = reading;
  }
  if (!topLive) return;
  const b = liveBadge();
  topLive.hidden = !b;
  if (!b) return;
  if (topLive.textContent !== b.text) topLive.textContent = b.text;
  topLive.className = `top-live ${b.cls}`.trim();
  topLive.title = activeDayLabel || '';
}
// The reading ages while the page stays open (a screensaver can run all day).
setInterval(syncLiveBadge, 60 * 1000);
NARROW_BAR.addEventListener?.('change', syncLiveBadge);
const siteControls = document.getElementById('siteControls');
const cameraControls = document.getElementById('cameraControls');
const menuToggle = document.getElementById('menuToggle');
const menuClose = document.getElementById('menuClose');
const drawerBackdrop = document.getElementById('drawerBackdrop');
const controlDrawer = document.getElementById('controlDrawer');
const breakKeys = document.getElementById('breakKeys');
const uiReveal = document.getElementById('uiReveal');
const waveSizeControl = document.getElementById('waveSizeControl');
const waveSizeValue = document.getElementById('waveSizeValue');
const monthControl = document.getElementById('monthControl');
const monthValue = document.getElementById('monthValue');
const tideControl = document.getElementById('tideControl');
const tideValue = document.getElementById('tideValue');
const clockControl = document.getElementById('clockControl');
const clockValue = document.getElementById('clockValue');
const clockBack = document.getElementById('clockBack');
const clockFwd = document.getElementById('clockFwd');
const clockOff = document.getElementById('clockOff');
const tideStripCanvas = document.getElementById('tideStrip');
let deferHashSync = false;
let tideStrip = null;

function currentRawSwellH0() {
  if (activeClamp && Number.isFinite(activeClamp.requested)) return activeClamp.requested;
  if (activeForcing && Number.isFinite(activeForcing.H0)) return activeForcing.H0;
  return state.H0;
}

function currentReefTideStatus(tideOverride = null) {
  if ((state.bedShape || 0) !== 0) return null;
  const spotKey = state.preset || liveSpotKey || state.geoSpot;
  if (!spotKey) return null;
  const tideM = Number.isFinite(tideOverride) ? tideOverride : (state.tide || 0);
  return reefTideStatus({
    spotKey,
    H0: state.H0,
    T: state.T,
    tideM,
    rawH0: currentRawSwellH0(),
  });
}
const fogControl = document.getElementById('fogControl');
const fogValue = document.getElementById('fogValue');
const fogBankControl = document.getElementById('fogBankControl');
const fogBankValue = document.getElementById('fogBankValue');
const sectionPositionControl = document.getElementById('sectionPositionControl');
const sectionPosition = document.getElementById('sectionPosition');
const sectionPositionValue = document.getElementById('sectionPositionValue');

function syncControlUI() {
  syncTopMenus();
  syncLiveBadge();
  if (topPaused) topPaused.hidden = !state.paused;

  siteControls?.querySelectorAll('[data-preset]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.preset === (state.preset || liveSpotKey)));
  });
  cameraControls?.querySelectorAll('[data-camera]').forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.camera) === camIdx));
  });

  const toggleStates = {
    surfer: Boolean(state.surfer),
    audio: isAudioEnabled(),
    pause: Boolean(state.paused),
    section: Boolean(showSection),
    burnoff: Boolean(state.burnoff),
    exaggerate: getVis() > 1,
  };
  document.querySelectorAll('[data-action]').forEach((button) => {
    const active = toggleStates[button.dataset.action];
    if (typeof active !== 'boolean') return;
    button.setAttribute('aria-pressed', String(active));
    const stateLabel = button.querySelector('.control-state');
    if (stateLabel) stateLabel.textContent = active ? 'On' : 'Off';
  });

  const exaggerateButton = document.querySelector('[data-action="exaggerate"]');
  if (exaggerateButton) exaggerateButton.querySelector('.control-state').textContent =
    getVis() === DEFAULT_VIS ? 'Off' : `${getVis()}× display`;

  breakKeys?.querySelectorAll('[data-shortcut]').forEach((button, index) => {
    button.setAttribute('aria-pressed', String(presetKeys[index] === (state.preset || liveSpotKey)));
  });
  const shortcutStates = {
    s: Boolean(state.surfer),
    m: isAudioEnabled(),
    c: Boolean(showSection),
    ' ': Boolean(state.paused),
  };
  document.querySelectorAll('.command-keys [data-shortcut]').forEach((button) => {
    const active = shortcutStates[button.dataset.shortcut];
    if (typeof active === 'boolean') button.setAttribute('aria-pressed', String(active));
  });

  if (waveSizeControl) waveSizeControl.value = String(state.H0);
  if (waveSizeValue) {
    const ft = state.H0 * 3.28084;
    waveSizeValue.textContent = `${state.H0.toFixed(1)} m · ${ft.toFixed(1)} ft`;
  }
  if (clockControl) clockControl.value = activeClock ? activeClock.date : '';
  // Off, the line says what the control does; on, it is the readout.
  if (clockValue) clockValue.textContent = clockReadout()
    || 'Sets tide (NOAA Monterey) and month together, Pacific time';
  tideStrip?.update({
    clockMs: activeClockMs,
    clockActive: Boolean(activeClock),
    manualTideM: state.tide || 0,
    drawnTideM: state.tide || 0,
    observedTideM: activeLiveWaterClamp()?.observed ?? null,
    spotKey: state.preset || liveSpotKey || state.geoSpot,
    H0: state.H0,
    T: state.T,
    rawH0: currentRawSwellH0(),
    bedShape: state.bedShape || 0,
  });
  if (tideControl) tideControl.value = String(state.tide || 0);
  if (tideValue) {
    const tide = state.tide || 0;
    const lw = activeLiveWaterClamp();
    const surge = lw && activeClock ? lw.observed - activeClock.tide.predicted : 0;
    const surgeTxt = lw && Math.abs(surge) >= 0.05
      ? ` (${surge >= 0 ? '+' : '\u2212'}${Math.abs(surge).toFixed(2)} m surge)`
      : '';
    const rs = currentReefTideStatus(tide);
    const offTxt = rs && !rs.onReef ? ` · ${rs.shortLabel}` : '';
    tideValue.textContent = `${tide >= 0 ? '+' : '\u2212'}${Math.abs(tide).toFixed(2)} m · ${tideLabel(tide)}${surgeTxt}${offTxt}`;
  }
  if (fogControl) fogControl.value = String(state.fog ?? 1);
  if (fogValue) {
    const f = state.fog ?? 1;
    const word = f < 0.7 ? 'crisp' : f < 1.3 ? 'clear' : f < 2.5 ? 'hazy'
      : f < 4.5 ? 'thick' : 'socked in';
    fogValue.textContent = `×${f.toFixed(1)} · ${word}`;
  }
  if (fogBankControl) fogBankControl.value = String(state.fogBank ?? 0);
  if (fogBankValue) {
    const b = state.fogBank ?? 0;
    fogBankValue.textContent = b < 0.025 ? 'off' : `${Math.round(b * 100)}%`;
  }
  if (monthControl) {
    monthControl.value = activeMonthKey || 'card';
    if (monthValue) {
      const m = activeMonthKey ? getMonthlyOcean(activeMonthKey) : null;
      // Same honesty as the HUD row: the control must not read back a height
      // the model is not drawing.
      monthValue.textContent = !m ? 'Preset ocean'
        : explicitHeight ? `p${MONTHLY_OCEAN_PCT} overridden · drawn H₀ ${state.H0.toFixed(2)} m`
        : activeClamp?.bound
          ? `p${MONTHLY_OCEAN_PCT} H₀ ${monthForcing(m).H0.toFixed(2)} m → drawn ${activeClamp.applied.toFixed(2)} m (peel floor)`
          : `p${MONTHLY_OCEAN_PCT} · H₀ ${monthForcing(m).H0.toFixed(2)} m`;
    }
  }
  const dayButton = document.querySelector('[data-cycle="condition-day"]');
  if (dayButton) {
    dayButton.querySelector('.control-state').textContent = activeDayLabel || 'Preset ocean';
  }
  const bedButton = document.querySelector('[data-cycle="bed"]');
  if (bedButton) {
    bedButton.querySelector('.control-state').textContent = ['Measured + reef', 'Plane', 'Measured'][state.bedShape || 0];
  }
  if (sectionPositionControl) sectionPositionControl.hidden = !showSection;
  if (sectionPosition) sectionPosition.value = String(sectionX);
  if (sectionPositionValue) sectionPositionValue.textContent = `${sectionX >= 0 ? '+' : ''}${sectionX} m`;
}

// The ride line changes every frame, so it cannot live in refreshHUD(), which
// only runs when state changes. One string, no new overlay: the HUD row that
// already exists gains a slot and hides itself again when nobody is steering.
let _lastRideHud = '';
function updateRideHud() {
  if (!hudRide || !hudRideKey) return;
  const on = riderBoardMps > 0;
  if (hudRideKey.hidden === on) { hudRideKey.hidden = !on; hudRide.hidden = !on; }
  if (!on) return;
  const r = m4Ride;
  let txt;
  if (!r) txt = '—';
  else if (r.waiting) txt = 'waiting';
  else if (r.fallen) txt = r.lostTo === 'outrun' ? 'CAUGHT'
    : r.lostTo === 'ahead' ? 'wave gone (too tight)'
    : r.lostTo === 'closeout' ? 'closed out' : 'kicked out';
  else {
    // pocket is signed: +1 the whitewater is on you, -1 you are out in front.
    const p = r.pocket ?? 0;
    const n = 11, i = Math.round((p + 1) / 2 * (n - 1));
    const bar = '·'.repeat(i) + '◆' + '·'.repeat(n - 1 - i);
    if (r.trim === null) { txt = `${bar}  auto (W/S to steer)  ${r.phase}`; }
    else {
      const line = r.trim > 0.66 ? 'tight' : r.trim < 0.33 ? 'wide' : 'trim';
      txt = `${bar}  ${line} ${Math.round(r.trim * 100)}%  ${r.phase}`;
    }
  }
  if (txt !== _lastRideHud) { hudRide.textContent = txt; _lastRideHud = txt; }
}

function refreshHUD() {
  const p = state.preset ? PRESETS[state.preset].label : 'custom';
  hudPreset.textContent = state.paused ? p + ' (paused)' : p;
  hudCam.textContent = CAM_PRESETS[camIdx].name;
  hudSurfer.textContent = state.surfer ? 'on' : 'off';
  if (hudAudio) hudAudio.textContent = isAudioEnabled() ? 'on' : 'off (M)';
  if (hudAlpha) {
    const incident = directionPhaseForSpot({
      psiEnabled, geoSpot: state.geoSpot, waveFromDeg: state.swellDp,
      authoredAlphaDeg: state.alpha,
    });
    const directionTxt = incident
      ? `Dₚ ${incident.waveFromDeg.toFixed(0)}° → ${incident.incidentDeg.toFixed(0)}° incidence · `
      : '';
    if (uniforms.u_breakMix.value > 0.5) {
      const derived = derivedAlphaDeg(0, uniforms.u_breakX.value.x, uniforms.u_breakX.value.y);
      // M5: with the synthetic reef in the grid (bed mode 0), alpha returns as
      // a character TARGET the reef was fitted to — report target, derived and
      // the synthetic label together, never the derived number alone. If the
      // fit missed tolerance the residual is not hidden: the numbers show it.
      const fit = (state.bedShape || 0) === 0 ? reefFitFor(state.geoSpot) : null;
      // Report the STAGE median alongside the x = 0 number, never x = 0 alone.
      // x = 0 sits inside the reef fit's own station window, so on its own it
      // says the fit converged, not that the wave peels (2026-08-13 measurement;
      // __pointbreak.stageAlpha above). The two disagree by 40-50 deg on Second
      // Peak, Jack's and Sharks, where the oblique run ends in a dead
      // down-point third.
      const sa = window.__pointbreak && window.__pointbreak.stageAlpha
        ? window.__pointbreak.stageAlpha() : null;
      // Report the limiter-cleaned median: pinned stations read the slew clamp
      // (67-71 deg, physically impossible), and averaging them in overstated
      // the stage on every spot. The excluded count stays visible so a pinned
      // regime is never silently absorbed (TODO "BREAK-LINE V STILL PRESENT").
      const stageTxt = sa
        ? ` · ${(sa.medianClean ?? sa.median).toFixed(0)}° stage` +
          (sa.pinnedN ? ` (${sa.pinnedN}/${sa.stations} pinned excl)` : '')
        : '';
      hudAlpha.textContent = fit
        ? `${directionTxt}α ${fit.targetDeg}° target · ${derived.toFixed(0)}° at x0${stageTxt} · reef synthetic`
        : `${directionTxt}${derived.toFixed(0)}° at x0${stageTxt}`;
    } else {
      // alpha is authored at the peak only. Down the point the contour swings
      // away from the swell and the realized peel angle rises on its own, so
      // report both rather than implying one number holds along the whole reef.
      // alpha is the deep-water swell direction; what reaches the break is that
      // refracted, and the peel angle follows from the refracted crest against
      // the contour. Report both — the authored number alone is now misleading.
      const P = modelP();
      const phi = swellPhi(P) * 180 / Math.PI;
      const down = peelAngleAt(P.stageEnd ?? 215, P) * 180 / Math.PI;
      hudAlpha.textContent =
        `${state.alpha}° deep → ${phi.toFixed(0)}° at break · peel ${down.toFixed(0)}°`;
    }
  }
  // M6 part 2: xi is AUTHORED and the measured seabed disagrees on every
  // preset. Report both rather than letting the typed number stand alone —
  // the gap is the same finding as the peel angle, and it is what M5 exists
  // to close. The authored value still drives the render; see the spec.
  if (hudXi) {
    const xm = iribarrenMeasured(state.geoSpot, { H0: state.H0, T: state.T });
    hudXi.textContent = xm === null
      ? `${state.xi.toFixed(2)} authored · synthetic stage`
      : `${state.xi.toFixed(2)} authored · ${xm.toFixed(2)} measured ` +
        `(${xm < 0.5 ? 'spilling' : 'plunging'})`;
  }
  // M5 bed mode (B key three-way): 0 measured+reef / 1 plane / 2 measured
  const bedMode = ['bed measured+reef', 'bed plane', 'bed measured'][state.bedShape || 0];
  // Swell size in metres AND feet: the model is metric, surfers are not, and
  // "5 ft" is the unit anyone judging this as a screensaver actually thinks in.
  if (hudSwell) {
    const ft = state.H0 * 3.28084;
    // SIZE-CALIBRATION BOUND, said out loud (2026-08-19). The whole foam field
    // is normalized by model-glsl foamSizeAt() = clamp(H0*shelter/1.5, 0.55,
    // 1.6), so OUTSIDE that band whitewater stops responding to swell height:
    // at the reef anchor (shelter = 1) the floor binds below H0 = 0.825 m and
    // the ceiling above 2.4 m. The shipped `h0` control spans 0.4-3.0 m and the
    // SC116 climatology's summer months sit at 0.585-0.80 m, so a third of the
    // reachable low end renders size-blind foam — which is exactly the regime
    // where a QA sheet read "more whitewater at half the swell" and the model
    // could not answer for itself. The clamp stays (a tiny day must still show
    // whitewater); what changes is that it is no longer silent.
    const sizeK = state.H0 / 1.5;
    const clampNote = sizeK < 0.55 ? ' · foam size ×0.55 floor'
      : sizeK > 1.6 ? ' · foam size ×1.6 ceiling' : '';
    const forcingNote = activeForcing ? describeForcing(activeForcing, state.H0) : '';
    const fmtT = Number.isInteger(state.T) ? String(state.T) : state.T.toFixed(1);
    hudSwell.textContent =
      `${state.H0.toFixed(1)} m (${ft.toFixed(1)} ft) · T ${fmtT} s · display ${getVis()}×${clampNote}`
      + (forcingNote ? ` · ${forcingNote}` : '');
  }
  // THE CLAMP MUST NOT BE SILENT. When the peel floor binds, the height on
  // screen is not the height the climatology asked for, and a reader who
  // cannot see that cannot tell a season from a floor. Same discipline as
  // Privates announcing its synthetic stage and the month row naming its
  // percentile: name BOTH numbers, and name the flag that reverts it. The row
  // is hidden entirely when nothing is clamped — an always-on "not clamped"
  // would be noise on every other state.
  if (hudClamp && hudClampKey) {
    const c = activeClamp;
    hudClamp.hidden = !c;
    hudClampKey.hidden = !c;
    if (c) {
      const spot = PRESETS[c.spot]?.label || c.spot;
      const fmtTide = (t) => `${t >= 0 ? '+' : ''}${t.toFixed(2)}`;
      const measured = `measured ${c.flip.floorLo.toFixed(2)}→${c.flip.floorHi.toFixed(2)} m, `
        + `α ${c.flip.alphaBelow.toFixed(1)}°→${c.flip.alphaAbove.toFixed(1)}° `
        + `against a ${c.flip.alphaTarget}° target`;
      // The floor is the weaker of two facts. The reef's own activation H0 —
      // the depth of the wedge's shallowest cell, at this state's tide and
      // period — says whether the requested height reaches the reef at all.
      // Below it the season is a lull (an inshore bore), not a smaller wave on
      // the reef, and the line must say so rather than let "clamped" imply a
      // peel that was merely too small to draw.
      const act = c.reefActivationH0;
      const where = c.bound ? 'at this tide' : 'at this T and tide';   // a #day= moves both
      const reef = !Number.isFinite(act) ? ''
        : c.requested < act
          ? `The reef itself is not in play below ${act.toFixed(2)} m ${where} — `
            + `${c.requested.toFixed(3)} m is a lull, not a smaller wave on the reef. `
          : `The reef is in play from ${act.toFixed(2)} m ${where}, so `
            + `${c.requested.toFixed(3)} m breaks on it — just not as a peel. `;
      hudClamp.textContent = c.bound
        ? `drawing ${c.applied.toFixed(2)} m — ${c.source} asks for ${c.requested.toFixed(3)} m. `
          + `${spot} loses its peel below ${c.applied.toFixed(2)} m (${measured}). ${reef}`
          + `Size is clamped here — this is not the season's height. #clamp=0 draws it raw.`
        : `NOT applied. The floor at ${spot} is ${c.flip.floorH0.toFixed(2)} m and `
          + `${c.source} asks for ${c.requested.toFixed(3)} m, but it was ${measured} `
          + `at T ${c.flip.basisT} s and holds for tide ${fmtTide(c.flip.tideBandM[0])}…${fmtTide(c.flip.tideBandM[1])} m `
          + `— this state is at T ${c.T} s, tide ${fmtTide(c.tideM)} m, so the number does not describe it. `
          + `${reef}Drawing the requested height unclamped; the peel here is whatever the bed gives.`;
    }
  }
  // M6 part 3: report the wavelength the crests are actually drawn at. Off the
  // Psi path that is the frozen 90 m and saying so is the point — the HUD is
  // where the constant stops being invisible. On it, report the compression
  // across the surf zone (6 m of water -> the breaking depth for this H0).
  if (hudLam) {
    if (uniforms.u_psiMix.value > 0.5 && state.geoSpot) {
      const opts = { T: state.T, tide: state.tide || 0, bedShape: state.bedShape || 0 };
      const outer = wavelengthAtStation(state.geoSpot, -180, opts);
      const inner = wavelengthAtStation(state.geoSpot, 40, opts);
      hudLam.textContent = `L ${outer.toFixed(0)} → ${inner.toFixed(0)} m (shoaling)`;
    } else {
      hudLam.textContent = 'L 90 m (frozen)';
    }
  }
  // The percentile is named, not implied: p75 is a stated editorial choice
  // (the good day typical of the month, not the median), and a reader who
  // cannot see which percentile is on screen cannot tell that from tuning.
  const monthLabel = activeMonthKey
    ? `${getMonthlyOcean(activeMonthKey).label} · p${MONTHLY_OCEAN_PCT} climatology`
    : null;
  hudGeo.textContent = `${describeGeoState(state)} · ${structuralBreaker ? 'breaker anatomy' : 'legacy breaker'}`
    + (state.geoSpot ? ` · ${bedMode}` : '')
    + (activeDayLabel ? ` · ${activeDayLabel}` : '')
    + (monthLabel ? ` · ${monthLabel}` : '')
    + (activeClock ? ` · ${clockReadout()}` : '');
  syncSun();
  syncControlUI();
  // Every control mutator already ends here, so this is the one place a
  // permalink write can be hung without threading syncHash() through a
  // dozen call sites and forgetting one. Coalesced to a frame, so a slider
  // drag is one write, not sixty.
  if (hashSyncReady && !deferHashSync) syncHash();
}

// Swell-height step, clamped to the PARAM_DEFS range. Rounded to the step so
// repeated presses land on clean values instead of drifting on float error.
const H0_DEF = PARAM_DEFS.find((d) => d.key === 'H0');
function clearActiveDay() {
  if (liveSpotKey && !state.preset) state.preset = liveSpotKey;
  liveOceanRevision++;
  liveSpotKey = null;
  liveObs = null;
  liveWindObs = null;
  liveWaterObs = null;
  liveStatus = null;
  activeForcing = null;
  activeDayLabel = null;
  activeDayKey = null;
  if (liveAutoFog) {
    state.fog = 1;
    liveAutoFog = false;
  }
  if (liveAutoWaterIntent) {
    liveAutoWaterIntent = null;
    syncWaterDetail();
  }
}

// A month owns H0 and nothing else, so only an H0 change (or a new site) can
// invalidate it — a tide move cannot, which is why this is separate from
// clearActiveDay() rather than folded into it.
function clearActiveMonth() {
  activeForcing = null;
  activeMonthKey = null;
}

// ---------- THE PEEL FLOOR: one owner for derived ocean height ----------
// Three things set H0 from a source that is not the site card — a #month=, a
// named #day=, and #day=live's nowcast — and all three route through here.
// One place, per MODEL.md 4.5: the same clamp in three call sites is three
// authorities on one quantity, which is the defect this repo keeps re-finding.
//
// WHAT IT DOES. Below a spot-specific H0 the baked line abandons the oblique
// reef branch and the peel collapses to a closeout — six of six mapped spots,
// measured to 0.01 m and hysteresis-free (shared/params.js PEEL_FLOOR, TODO
// 1c'-d). A derived ocean is held to the healthy side of that boundary.
//
// WHAT IT COSTS, said out loud because the HUD has to say it too: at Sewers
// the floor is 1.61 m and every monthly p75 at SC116 is 0.585-1.245 m, so all
// twelve months clamp to the same height and the seasonal signal — the entire
// reason #month= exists — is gone at that spot. That is a real loss, quantified
// per spot in MODEL.md "The peel floor: when the demo and the simulation
// disagree". It is taken deliberately over the alternative, which is drawing a
// closeout in 56% of the states a reader can reach and calling it Pleasure
// Point.
//
// WHAT IT DOES NOT TOUCH. Authored card H0s (a bare URL), the #h0= override and
// the +/- keys are the reader's or the author's own number and pass through
// untouched — every card H0 already sits above its own floor. `#clamp=0`
// reverts to the raw requested height for A/B.
//
// AND WHAT IT DECLINES TO TOUCH. The floors were measured at tide 0 and each
// site's card period, and the flip threshold is a surface in (H0, T, tide). A
// #month= keeps the card period and does not move the tide, so it sits on that
// basis exactly; a #day= moves all three and does not. Applying an off-basis
// number is MEASUREMENT_LESSONS 13, and here it does measurable harm — clamping
// `#day=small` up to the tide-0 floor took Sewers from alpha 12.8 to 3.9 and
// The Hook from 10.4 to 5.9, i.e. the clamp created two closeouts it was
// written to prevent. peelFloorH0() returns null off-basis and the request
// passes through unchanged, which leaves those states exactly as they shipped.
//
// `presetKey` is explicit because shared/cdip.js applyOcean() nulls
// state.preset ("live conditions, not a named preset") before this runs.
function setDerivedH0(requestedH0, sourceLabel, presetKey = state.preset) {
  activeForcing = null;
  explicitHeight = false;
  const req = Math.min(Math.max(Number(requestedH0) || 0, H0_DEF.min), H0_DEF.max);
  const spec = PEEL_FLOOR[presetKey] || null;
  const floor = clampEnabled
    ? peelFloorH0(presetKey, { T: state.T, tideM: state.tide || 0 })
    : null;
  const bound = floor !== null && req < floor;
  // The state where a floor EXISTS, the request is under it, and the floor
  // declined on domain grounds is its own thing and gets its own disclosure.
  // Saying nothing there would leave a reader looking at a collapsed peel with
  // no account of it, which is the failure mode this row exists for.
  const offBasis = !bound && clampEnabled && spec !== null && floor === null
    && req < spec.floorH0;
  // The stronger fact under the floor, for the HUD: below the reef's own
  // activation H0 the wedge is not in play at all and the requested height is
  // an inshore bore, not a smaller wave on the reef (MODEL.md 4.6, "Activation
  // is a crest depth"). Read at THIS state's T and tide — activation moves
  // ~0.55 m per metre of tide — from the bake's own wedge (bed.js
  // reefActivationH0, pinned to the instrument in
  // tests/reef-activation-runtime.test.js). Read-only: no uniform moves.
  const act = (bound || offBasis)
    ? reefActivationH0(PRESETS[presetKey]?.geoSpot, [-STAGE_W / 2, STAGE_W / 2],
        { T: state.T, tide: state.tide || 0 })
    : null;
  activeClamp = (bound || offBasis)
    ? { bound, offBasis, requested: req, applied: bound ? floor : req,
        source: sourceLabel, spot: presetKey, flip: spec,
        T: state.T, tideM: state.tide || 0,
        reefActivationH0: act ? act.H0 : null }
    : null;
  state.H0 = bound ? floor : req;
  if (uniforms?.u_H0) uniforms.u_H0.value = state.H0;
  return state.H0;
}

// A named condition-day, applied the one way. Same reason as setDerivedH0:
// applyConditionDay() was called from four places (hash, D key, #drift, boot)
// and each repeated the label bookkeeping, so the clamp would have had to be
// repeated four times too.
function setConditionDay(key) {
  const d = applyConditionDay(state, uniforms, key);
  if (!d) return null;
  activeDayKey = d.key;
  activeDayLabel = d.label;
  clearActiveMonth();
  setDerivedH0(d.H0, d.label);
  return d;
}

// Apply a climatological month: the pMONTHLY_OCEAN_PCT swell height typical of
// that month at SC116. #deshoal=1 converts site Hs at the actual card T;
// default uses the legacy table H0 for A/B parity. Size only — the month deliberately
// does not touch T, tide, chop or dF. Returns the month or null.
//
// 'card' (or empty) means the site card's own authored ocean. If a month was
// on, its H0 must be handed back too — clearing only the label would leave
// the HUD saying "preset ocean" over January's water.
function setMonth(key) {
  if (key === 'card' && activeDayKey === 'live') {
    const spot = state.preset || liveSpotKey;
    clearActiveDay();
    if (spot) selectPreset(spot);
    return null;
  }
  if (!key || key === 'card') {
    if (activeMonthKey) {
      const card = PRESETS[state.preset || liveSpotKey] || null;
      if (card) {
        // The card's own authored H0, NOT routed through setDerivedH0 — this
        // is the explicit card state and it must stay bit-identical.
        state.H0 = card.H0;
        if (uniforms?.u_H0) uniforms.u_H0.value = card.H0;
      }
      // Only when a month was actually on. setMonth(null) runs unconditionally
      // at the end of applyLiveParams, so clearing outside this branch wiped
      // the clamp record a #day= had just set two lines earlier — measured: the
      // day states clamped correctly (H0 0.70 -> 1.61 at Sewers) while the HUD
      // stayed silent about it, which is the exact failure this is here to stop.
      activeClamp = null;
    }
    clearActiveMonth();
    refreshHUD();
    return null;
  }
  const m = getMonthlyOcean(key);
  if (!m) return null;
  // Restore the site's own card character first. Without this a month picked
  // after a condition-day would keep that day's T/chop/dF — "January" at storm
  // junk's 9 s period — and the readout would name a month the ocean is not.
  // Tide is deliberately NOT restored: it is orthogonal to size and the user's
  // tide is theirs to keep. The measurement backs the card period here anyway:
  // interpolated spectral peak at SC116 is 14.4-15.2 s in every month.
  const card = PRESETS[state.preset || liveSpotKey] || null;
  if (card) {
    state.T = card.T;
    state.chop = card.chop;
    state.dF = card.dF;
    if (uniforms?.u_T) uniforms.u_T.value = card.T;
    if (uniforms?.u_chop) uniforms.u_chop.value = card.chop;
    if (uniforms?.u_dF) uniforms.u_dF.value = card.dF;
  }
  // A month and a named condition-day are rival descriptions of the same
  // ocean; the readout must never carry both.
  clearActiveDay();
  activeMonthKey = m.key;
  // The month's climatological p75 is a REQUEST. setDerivedH0 decides what the
  // model can actually draw at this spot and records the gap for the HUD.
  const forcing = monthForcing(m);
  setDerivedH0(forcing.H0, `${m.label} p${MONTHLY_OCEAN_PCT}`);
  activeForcing = forcing;
  refreshHUD();
  return m;
}

// Display gain changes no forcing, breaking threshold or simulation clock.
// All consumers — GPU surface query, CPU twin and rider size — move together.
function setVisualGain(value, { refresh = true } = {}) {
  const gain = parseVisualGain(value);
  uniforms.u_vis.value = gain;
  setVis(gain);
  surferGroup.scale.setScalar(riderScaleTracksVis ? gain : 1);
  if (refresh) refreshHUD();
}

function setH0(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  const snapped = Math.round(v / H0_DEF.step) * H0_DEF.step;
  // NOT routed through setDerivedH0: a typed #h0= or a +/- press is the
  // reader's own number, and the peel floor governs DERIVED oceans only.
  state.H0 = Math.min(Math.max(snapped, H0_DEF.min), H0_DEF.max);
  activeClamp = null;
  clearActiveDay();
  clearActiveMonth();
  refreshHUD();
}

function stepH0(dir) {
  setH0((state.H0 || 0) + dir * H0_DEF.step);
}

// ---- the tide and season clock -----------------------------------------------
function clearClock() {
  activeClockMs = null;
  activeClock = null;
  activeWind = null;
  clockLive = false;
}

// Apply an instant: predicted tide (clamped to the band the bed can draw) and
// the Pacific month's climatological size. `keep` lets a permalink's explicit
// #tide= or #month= win for its own part, the way an explicit #h0 beats a month.
function setClock(utcMs, { keepTide = false, keepOcean = false } = {}) {
  if (!Number.isFinite(utcMs)) return null;
  activeClockMs = utcMs;
  activeClock = clockState(utcMs, { tideRange: TIDE_RANGE });
  const lw = activeLiveWaterClamp();
  if (!keepTide) state.tide = lw ? lw.drawn : activeClock.tide.drawn;
  // Tide first, then the month: setMonth decides the peel floor against the
  // tide it finds (same order as the hash parser). When keepOcean preserves an
  // active derived ocean (live nowcast, condition day, or pinned month) across
  // a tide change, re-evaluate setDerivedH0 against the new tide.
  if (!keepOcean) {
    setMonth(activeClock.monthKey);
  } else if (!keepTide && !explicitHeight) {
    if (activeDayKey === 'live' && liveObs) {
      const spot = state.preset || liveSpotKey;
      const forcing = derivedOceanForcing(liveObs.hs, state.T, {
        enabled: deshoalEnabled, setPeakFactor: LIVE_SET_PEAK_FACTOR,
      });
      if (forcing) {
        setDerivedH0(forcing.H0, `live SC116 nowcast`, spot);
        activeForcing = forcing;
      }
    } else if (activeDayKey && activeDayKey !== 'live') {
      const d = CONDITION_DAYS.find((x) => x.key === activeDayKey);
      if (d) setDerivedH0(d.H0, d.label);
    } else if (activeMonthKey) {
      const m = getMonthlyOcean(activeMonthKey);
      if (m) {
        const forcing = monthForcing(m);
        setDerivedH0(forcing.H0, `${m.label} p${MONTHLY_OCEAN_PCT}`);
        activeForcing = forcing;
      }
    }
  }
  // Wind sets chop whenever no authored condition-day claims its own fixed morning:
  // in real-time Live mode, observed Monterey Bay marine wind takes precedence over
  // the NDBC 46092 hourly climatology.
  const pr = state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null;
  activeWind = windState(utcMs, pr, isLiveRealtime() ? liveWindObs : null);
  if (!activeDayKey || activeDayKey === 'live') {
    state.chop = activeWind.chop;
    if (uniforms?.u_chop) uniforms.u_chop.value = state.chop;
  }
  syncLiveAtmosphere();
  refreshHUD();
  return activeClock;
}

// Point the scene's sun where the clock puts it. The compass direction goes
// through the active break's own stage basis, so the same instant lights
// every preset from the same true bearing. Clock off, or a preset with no
// mapped profile (a synthetic stage has no north): the authored direction.
function syncSun() {
  const pr = state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null;
  const clockSun = !!(activeClock && pr);
  // The night light blends the lamp in as the sun goes down (clock.js).
  const night = clockSun && nightLightOn ? nightLightAmount(activeClock.sun.elevation) : 0;
  const dir = clockSun ? litDirection(sunStageDir(activeClock.sun, pr), night) : AUTHORED_SUN_STAGE;
  uniforms.u_sunDir.value.fromArray(dir);
  uniforms.u_sunUp.value = clockSun ? Math.max(sunVisibility(activeClock.sun.elevation), night) : 1;
  // The wind sea runs downwind. Recomputed here, not cached from setClock,
  // because a preset change turns the stage under the same compass wind.
  if (activeClock && pr) activeWind = windState(activeClockMs, pr, isLiveRealtime() ? liveWindObs : null);
  uniforms.u_windDir.value.fromArray((activeWind && pr) ? activeWind.stageDir : AUTHORED_WIND_STAGE);
  // The veil takes its strength from the clock's wind; #veil= overrides it
  // (an instrument: it works with the clock off, on the authored wind).
  const veil = Number.isFinite(state.veilOverride) ? state.veilOverride : (activeWind ? activeWind.veil : 0);
  uniforms.u_veil.value = veil;
  // Puffs settle to a share of the wind speed; 4 m/s stands in when there is no clock wind.
  uniforms.u_veilWind.value = 0.6 * (activeWind ? activeWind.speed : 4);
  veilMesh.visible = veil > 0.001;
  // Whitecaps from the same wind. #whitecaps= is a wind speed in m/s that
  // overrides it everywhere, clock on or off.
  if (Number.isFinite(state.whitecapWind)) {
    uniforms.u_capNear.value = uniforms.u_capFar.value = whitecapCoverage(state.whitecapWind);
  } else {
    uniforms.u_capNear.value = activeWind ? activeWind.capNear : 0;
    uniforms.u_capFar.value = activeWind ? activeWind.capFar : 0;
  }
}

function stepClock(hours) {
  clockLive = false;   // a stepped clock is the reader's own time, not the wall's
  setClock((activeClockMs ?? Date.now()) + hours * 3600000, {
    keepOcean: !!activeDayKey || explicitHeight,
  });
}

// Follow the wall clock. Tide, month, sun and wind all move slowly, so twice
// a minute is plenty, and an interval keeps ticking in a background tab where
// animation frames do not.
// A manual height clears the day and month. Keep that ocean too, or
// the next tide update will silently replace it with the seasonal swell.
setInterval(() => {
  if (clockLive && activeClock) setClock(Date.now(), { keepOcean: !!activeDayKey || !activeMonthKey || explicitHeight });
}, CLOCK_LIVE_MS);

// One line for the drawer and the HUD. Says so when the predicted tide is
// outside the band the model draws, where the tide is headed next, when the
// break goes off its reef, and when the sun is down.
function clockReadout() {
  if (!activeClock) return null;
  const c = activeClock;
  const sgn = (v) => `${v >= 0 ? '+' : '\u2212'}${Math.abs(v).toFixed(2)}`;
  const trend = tideTrendAt(activeClockMs);
  const nextTxt = trend.next
    ? `, ${trend.next.kind} ${sgn(trend.next.tideM)} m at ${trend.next.timeLocal}`
    : '';
  // What is on screen first. A permalink can pin its own #tide= beside the
  // date; then the drawn tide is the pinned one and the prediction is context.
  const drawn = state.tide || 0;
  const lw = activeLiveWaterClamp();
  const expTide = expectedClockTide();
  const pinned = Math.abs(drawn - expTide) > 5e-4;
  let tide;
  if (pinned) {
    tide = `tide ${sgn(drawn)} m pinned (predicted ${sgn(c.tide.predicted)} m ${trend.state}${nextTxt})`;
  } else if (lw) {
    const surge = lw.observed - c.tide.predicted;
    const surgePart = Math.abs(surge) >= 0.03
      ? `${sgn(surge)} m surge over ${sgn(c.tide.predicted)} m ${trend.state} tide`
      : `predicted ${sgn(c.tide.predicted)} m ${trend.state}`;
    const clampPart = lw.clamped ? `, drawn ${sgn(lw.drawn)} m (model limit)` : '';
    tide = `water ${sgn(lw.observed)} m observed (${surgePart}${clampPart}${nextTxt})`;
  } else if (c.tide.clamped) {
    tide = `tide ${sgn(c.tide.predicted)} m ${trend.state} predicted, drawn ${sgn(c.tide.drawn)} m (model limit)${nextTxt}`;
  } else {
    tide = `tide ${sgn(c.tide.predicted)} m ${trend.state}${nextTxt}`;
  }
  const rs = currentReefTideStatus(drawn);
  const reefTxt = rs && !rs.onReef ? ` \u00b7 ${rs.label}` : '';
  const sun = c.daylight
    ? `sun ${c.sun.elevation.toFixed(0)}\u00b0 up at ${c.sun.azimuth.toFixed(0)}\u00b0`
    : (nightLightOn ? 'sun down, lit by the night light' : 'sun down');
  // Under an authored condition-day the chop is the day's; otherwise report
  // observed marine wind (when live) or the climatological wind.
  const wind = (activeWind && (!activeDayKey || activeDayKey === 'live'))
    ? (activeWind.observed
        ? ` \u00b7 wind ${activeWind.label} (${activeWind.source}${activeWind.stale ? ', cached' : ''})`
        : ` \u00b7 typical wind ${activeWind.label}`)
    : '';
  return `${c.date.replace('T', ' ')} PT \u00b7 ${tide}${reefTxt} \u00b7 ${sun}${wind}`;
}

function setTide(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  state.tide = Math.min(Math.max(v, TIDE_RANGE[0]), TIDE_RANGE[1]);
  clearActiveDay();
  // A month's drawn height depends on the tide: the peel floor holds only
  // inside the spot's measured tide band (params.js PEEL_FLOOR tideBandM) and
  // declines outside it. Re-derive the month at the new tide, the same way the
  // hash parser reads #tide= before #month=, or the slider would drag a
  // tide-0 clamp — and the HUD line that vouches for it — to a tide the
  // number does not describe. Off the band the month draws its raw p75 and
  // the HUD says so. Nothing here touches the tide itself.
  if (activeMonthKey) setMonth(activeMonthKey);
  refreshHUD();
}

// Fog sliders clear the day for the same reason the tide slider does: a named
// day claims the whole morning, air included, and a hand-moved dial makes the
// label a lie. The burn-off toggle does NOT clear it — it is a time envelope
// over whatever base is on screen, not a rival description of the day.
// The dial floors at 0.3, not 0: coastal air is never optically empty, and
// with NO exponential under it the horizon floor in fogAmount() reads as a
// flat grey band ("minimum fog is not great", 2026-08-27 — measured by eye).
// At 0.3 the exponential rebuilds the gradient and the floor just finishes it.
const FOG_MIN = 0.3;
function setFog(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  explicitFog = false;
  liveAutoFog = false;
  clearActiveDay();
  state.fog = Math.min(Math.max(v, FOG_MIN), 8);
  refreshHUD();
}

function setFogBank(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  state.fogBank = Math.min(Math.max(v, 0), 1);
  clearActiveDay();
  refreshHUD();
}

// The authored days, then today's ocean, then round again.
const DAY_CYCLE = [...CONDITION_DAYS.map((day) => day.key), 'live'];
function cycleConditionDay() {
  const i = DAY_CYCLE.indexOf(activeDayKey);
  const next = DAY_CYCLE[(i + 1) % DAY_CYCLE.length];
  // Leaving live: clearActiveDay hands the reef back (applyOcean nulled
  // state.preset) and drops the reading, before the next day is applied.
  if (activeDayKey === 'live') clearActiveDay();
  if (next === 'live') {
    // Never show the last authored day's storm while Live is offline.
    if (state.preset) applyPreset(state, state.preset);
    clearActiveMonth();
    activeClamp = null;
    explicitHeight = false;
    startLiveOcean(++liveOceanRevision);
    setClock(Date.now(), { keepOcean: true });
    clockLive = true;
    refreshHUD(); // 'Live · loading' now, the reading when it lands
  } else if (setConditionDay(next)) {
    // A named day owns its tide, even after the next wall-clock tick.
    clearClock();
    refreshHUD();
  }
}

function cycleBedMode() {
  state.bedShape = ((state.bedShape || 0) + 1) % 3;
  refreshHUD();
}

function setSectionX(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  sectionX = Math.min(Math.max(Math.round(v / 25) * 25, -250), 250);
  syncControlUI();
}

function selectPreset(key) {
  if (!PRESETS[key]) return;
  const keepLive = activeDayKey === 'live';
  applyPreset(state, key);
  clearActiveDay();
  explicitHeight = false;
  activeClamp = null;   // applyPreset restored the card ocean; nothing is clamped
  clearActiveMonth();
  // Clear user orbit and queue re-framing once the frame loop bakes the new break.
  userOrbited = false;
  coverSubmergedByUser = false;
  resetFlyMotion();
  followYawOffset = 0;
  followPitchOffset = 0;
  followZoomMul = 1;
  tourYawOffset = 0;
  tourPitchOffset = 0;
  if (!screensaverOn && CAM_PRESETS[camIdx]?.name !== 'Tour') {
    pendingSpotReframe = { glide: canSmoothGlide() };
  }
  // A break change keeps Live. Recompute the peel floor for the new reef
  // and invalidate any in-flight reading for the previous selection.
  if (keepLive) startLiveOcean(liveOceanRevision);
  refreshHUD();
}

// ---------- screensaver (2026-12-10) ----------
// The donor's screensaver mode (mavericks web-screensaver-mode), for a
// simulation: the interface goes away, the Tour camera runs, and the clock
// follows the wall clock, so the tide, the season's swell, the sun and the
// typical wind are the ones for right now. Left and right step through the
// breaks and a corner toast names each one; any other key, a click or a tap
// leaves. At night one constant lamp lights the scene (clock.js night light).
let screensaverOn = false;
let screensaverPrior = null;
let tourZoom = 1;                     // wheel zoom on the tour's lens, 0.5 to 2.5
let screensaverStepped = false;       // the reader changed break while it ran
const TOAST_HOLD_MS = 4200;
let toastTimer = 0;
const breakToast = document.getElementById('breakToast');
function showBreakToast() {
  if (!breakToast) return;
  const card = PRESETS[state.preset || liveSpotKey];
  document.getElementById('breakToastName').textContent = card ? card.label : 'Pleasure Point';
  // The hour, the tide and the wind this break is being shown at.
  const c = activeClock;
  const sgn = (v) => `${v >= 0 ? '+' : '\u2212'}${Math.abs(v).toFixed(2)}`;
  document.getElementById('breakToastSub').textContent = c
    ? `${c.date.slice(11)} \u00b7 tide ${sgn(state.tide || 0)} m`
      + (activeWind && (!activeDayKey || activeDayKey === 'live') ? ` \u00b7 wind ${activeWind.label}` : '')
    : '';
  breakToast.hidden = false;
  // Next frame, so the opacity transition runs from 0.
  requestAnimationFrame(() => breakToast.classList.add('on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    breakToast.classList.remove('on');
    setTimeout(() => { if (!breakToast.classList.contains('on')) breakToast.hidden = true; }, 300);
  }, TOAST_HOLD_MS);
}
function enterScreensaver({ fullscreen = false } = {}) {
  if (screensaverOn) return;
  screensaverPrior = {
    camIdx, hidepanel: document.body.classList.contains('hidepanel'),
    disabled: document.body.classList.contains('controls-disabled'),
    clockMs: activeClockMs, clockLive,
    // The clock moves the tide and the chop; with no clock to go back to, these do.
    tide: state.tide || 0, chop: state.chop,
  };
  screensaverOn = true;
  screensaverStepped = false;
  nightLightOn = true;
  tourZoom = 1;
  document.body.classList.add('screensaver', 'hidepanel', 'controls-disabled');
  applyCam(CAM_PRESETS.findIndex((c) => c.name === 'Tour'));
  setClock(Date.now(), { keepOcean: !!activeDayKey });
  clockLive = true;
  // Fullscreen needs a user gesture, so only the button asks. Without it the
  // mode still fills the viewport, which is all an embedding page allows.
  if (fullscreen) document.documentElement.requestFullscreen?.().catch(() => {});
  showBreakToast();
  refreshHUD();
}
function exitScreensaver() {
  if (!screensaverOn) return;
  const prior = screensaverPrior || {};
  screensaverOn = false;
  nightLightOn = nightLightParam;
  document.body.classList.remove('screensaver');
  document.body.classList.toggle('hidepanel', !!prior.hidepanel);
  document.body.classList.toggle('controls-disabled', !!prior.disabled);
  clearTimeout(toastTimer);
  if (breakToast) { breakToast.classList.remove('on'); breakToast.hidden = true; }
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  // Give the reader back the clock they had: none, a written date, or live.
  if (Number.isFinite(prior.clockMs)) {
    setClock(prior.clockLive ? Date.now() : prior.clockMs, { keepOcean: !!activeDayKey });
    clockLive = !!prior.clockLive;
  } else {
    clearClock();
    setMonth(null);
    // Only if the reader is still on the break they entered from: stepping
    // breaks reloaded each card's own ocean, and that is the one to keep.
    if (Number.isFinite(prior.tide)) state.tide = prior.tide;
    if (Number.isFinite(prior.chop) && !screensaverStepped) {
      state.chop = prior.chop;
      uniforms.u_chop.value = prior.chop;
    }
  }
  applyCam(Number.isInteger(prior.camIdx) ? prior.camIdx : 0);
  refreshHUD();
}
function stepScreensaverBreak(dir) {
  const keys = Object.keys(PRESETS);
  const i = Math.max(0, keys.indexOf(state.preset || liveSpotKey));
  selectPreset(keys[(i + dir + keys.length) % keys.length]);
  screensaverStepped = true;
  setClock(Date.now(), { keepOcean: !!activeDayKey });
  clockLive = true;
  tourLeg = -1;                       // cut at once, so the new break is on screen
  showBreakToast();
}
// Pointer input while the screensaver runs (saver-gestures.js): a tap or a
// click leaves, a sideways swipe steps the break, two fingers pinch the lens.
// Pointer events cover mouse, pen and touch alike. The press that STARTED the
// screensaver (on its drawer button) is not tracked, so its release is not
// read as the tap that leaves.
const saverGestures = createGestureTracker();
const saverTracked = new Set();
window.addEventListener('pointerdown', (e) => {
  if (!screensaverOn) return;
  saverTracked.add(e.pointerId);
  saverGestures.down(e.pointerId, e.clientX, e.clientY, e.timeStamp);
});
window.addEventListener('pointermove', (e) => {
  if (!screensaverOn || !saverTracked.has(e.pointerId)) return;
  const act = saverGestures.move(e.pointerId, e.clientX, e.clientY);
  if (act?.type === 'pinch') tourZoom = Math.min(2.5, Math.max(0.5, tourZoom * act.factor));
});
window.addEventListener('pointerup', (e) => {
  if (!saverTracked.delete(e.pointerId)) return;
  const act = saverGestures.up(e.pointerId, e.clientX, e.clientY, e.timeStamp);
  if (!screensaverOn || !act) return;
  if (act.type === 'swipe') stepScreensaverBreak(act.dir);
  else if (act.type === 'tap') exitScreensaver();
});
window.addEventListener('pointercancel', (e) => {
  if (saverTracked.delete(e.pointerId)) saverGestures.cancel(e.pointerId);
});
// Leaving fullscreen by the browser's own Escape leaves the screensaver too.
document.addEventListener('fullscreenchange', () => {
  if (screensaverOn && screensaverPrior?.wentFullscreen && !document.fullscreenElement) exitScreensaver();
  if (screensaverOn && document.fullscreenElement && screensaverPrior) screensaverPrior.wentFullscreen = true;
});
// The wheel zooms the tour's lens (the donor's tour zoom); each entry starts at 1.
window.addEventListener('wheel', (e) => {
  if (!screensaverOn) return;
  tourZoom = stepZoomMultiplier(tourZoom, e.deltaY, { ctrlKey: e.ctrlKey });
  e.preventDefault();
}, { passive: false });

// Interactive Follow & Tour orbit/zoom and canvas double-click focus.
const scriptedPointers = new Map();
canvas.addEventListener('pointerdown', (e) => {
  if (screensaverOn) return;
  const camName = CAM_PRESETS[camIdx]?.name;
  if (camName !== 'Follow' && camName !== 'Tour') return;
  if (e.button !== 0 && e.pointerType !== 'touch') return;
  if (activeGlide) activeGlide = null;
  scriptedPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore unsupported */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (screensaverOn || !scriptedPointers.has(e.pointerId)) return;
  const camName = CAM_PRESETS[camIdx]?.name;
  if (camName !== 'Follow' && camName !== 'Tour') return;
  const prev = scriptedPointers.get(e.pointerId);
  if (scriptedPointers.size === 1) {
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    const h = Math.max(canvas.clientHeight, 1);
    const dYaw = -(2 * Math.PI * dx) / h;
    const dPitch = (2 * Math.PI * dy) / h;
    if (camName === 'Follow') {
      followYawOffset += dYaw;
      followPitchOffset = Math.min(1.15, Math.max(-0.55, followPitchOffset + dPitch));
    } else {
      tourYawOffset += dYaw;
      tourPitchOffset = Math.min(1.15, Math.max(-0.55, tourPitchOffset + dPitch));
    }
  } else if (scriptedPointers.size >= 2) {
    const pts = [...scriptedPointers.entries()];
    const other = pts.find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const oldDist = Math.hypot(prev.x - other.x, prev.y - other.y);
      prev.x = e.clientX;
      prev.y = e.clientY;
      const newDist = Math.hypot(prev.x - other.x, prev.y - other.y);
      if (oldDist > 2 && newDist > 2) {
        const factor = newDist / oldDist;
        if (camName === 'Follow') {
          followZoomMul = Math.min(FOLLOW_ZOOM_MAX, Math.max(FOLLOW_ZOOM_MIN, followZoomMul * factor));
        } else {
          tourZoom = Math.min(FOLLOW_ZOOM_MAX, Math.max(FOLLOW_ZOOM_MIN, tourZoom * factor));
        }
      }
    }
  }
});
function endScriptedPointer(e) {
  scriptedPointers.delete(e.pointerId);
}
canvas.addEventListener('pointerup', endScriptedPointer);
canvas.addEventListener('pointercancel', endScriptedPointer);
canvas.addEventListener('wheel', (e) => {
  if (screensaverOn) return;
  const camName = CAM_PRESETS[camIdx]?.name;
  if (camName === 'Follow') {
    followZoomMul = stepZoomMultiplier(followZoomMul, e.deltaY, { ctrlKey: e.ctrlKey });
    e.preventDefault();
  } else if (camName === 'Tour') {
    tourZoom = stepZoomMultiplier(tourZoom, e.deltaY, { ctrlKey: e.ctrlKey });
    e.preventDefault();
  }
}, { passive: false });

canvas.addEventListener('dblclick', (e) => {
  if (screensaverOn || e.button !== 0) return;
  const camName = CAM_PRESETS[camIdx]?.name;
  if (camName === 'Follow' || camName === 'POV' || camName === 'Tour') return;
  const rect = canvas.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return;
  _dblNdc.set(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  _dblRaycaster.setFromCamera(_dblNdc, camera);
  const hit = intersectWaterOrBed(_dblRaycaster.ray.origin, _dblRaycaster.ray.direction, {
    zSign: Z_SIGN,
    maxReachX: 640,
    maxReachZ: 520,
    groundAtStageY: state.geoSpot
      ? (sx, sz) => cameraFloorY(state.geoSpot, sx, sz, state.bedShape || 0, uniforms.u_waterLevel.value)
      : null,
  });
  if (!hit) return;
  userOrbited = true;
  customSetViewActive = false;
  resetFlyMotion();
  const bounds = activeRegionBounds();
  const toTarget = new THREE.Vector3(hit.x, hit.y, hit.z);
  if (!noclipEnabled) clampTargetToRegion(toTarget, { zSign: Z_SIGN, bounds });
  const toPos = camera.position.clone();
  const dist = toPos.distanceTo(toTarget);
  if (dist > 80) {
    const newDist = Math.min(ORBIT_MAX_DISTANCE, Math.max(40, dist * 0.65));
    toPos.sub(toTarget).normalize().multiplyScalar(newDist).add(toTarget);
    const floor = cameraFloorY(state.geoSpot, toPos.x, toPos.z * Z_SIGN, state.bedShape || 0, uniforms.u_waterLevel.value);
    toPos.y = Math.max(toPos.y, (floor ?? -UNMAPPED_DIP_M) + 1.0);
  }
  if (!noclipEnabled) {
    clampEyeToRegion(toPos, { zSign: Z_SIGN, bounds });
    if (toPos.distanceTo(toTarget) > ORBIT_MAX_DISTANCE) {
      toPos.sub(toTarget).setLength(ORBIT_MAX_DISTANCE).add(toTarget);
      clampEyeToRegion(toPos, { zSign: Z_SIGN, bounds });
    }
  }
  if (!canSmoothGlide()) {
    activeGlide = null;
    camera.position.copy(toPos);
    controls.target.copy(toTarget);
    syncPolarLimit();
    clearOrbitMomentum(controls);
  } else {
    clearOrbitMomentum(controls);
    activeGlide = {
      elapsed: 0,
      duration: GLIDE_DURATION_S,
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      fromFov: camera.fov,
      toPos,
      toTarget,
      toFov: camera.fov,
      toNear: camera.near,
      follow: false,
      getPose: null,
    };
  }
});

function setSectionVisible(visible) {
  showSection = Boolean(visible);
  section.el.style.display = showSection ? '' : 'none';
  refreshHUD();
}

function setMenuOpen(open) {
  document.body.classList.toggle('menu-open', open);
  controlDrawer.setAttribute('aria-hidden', String(!open));
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close controls' : 'Open controls');
  if (open) {
    tideStrip?.resize();
    menuClose.focus();
  } else if (controlDrawer.contains(document.activeElement)) {
    menuToggle.focus();
  }
}

function toggleQuickWaterView() {
  const povIdx = CAM_PRESETS.findIndex((c) => c.name === 'POV');
  const coverIdx = CAM_PRESETS.findIndex((c) => c.name === 'Cover');
  const waterIdx = state.surfer === 1 && povIdx >= 0 ? povIdx : coverIdx;
  const inWaterView = camIdx === povIdx || camIdx === coverIdx;
  if (inWaterView) {
    const restore = Number.isInteger(camBeforeWaterToggle) && camBeforeWaterToggle !== camIdx
      ? camBeforeWaterToggle : 0;
    camBeforeWaterToggle = null;
    applyCam(restore, { fromQuickToggle: true });
  } else if (waterIdx >= 0) {
    camBeforeWaterToggle = camIdx;
    applyCam(waterIdx, { fromQuickToggle: true });
  }
}

function runShortcut(key, { shiftKey = false } = {}) {
  const normalized = key.length === 1 ? key.toLowerCase() : key;
  const n = parseInt(normalized, 10);
  if (n >= 1 && n <= presetKeys.length) {
    selectPreset(presetKeys[n - 1]);
    return true;
  }
  if (normalized === 'v') {
    const step = shiftKey ? -1 : 1;
    applyCam((camIdx + step + CAM_PRESETS.length) % CAM_PRESETS.length);
  }
  else if (normalized === 'prev-cam') applyCam((camIdx - 1 + CAM_PRESETS.length) % CAM_PRESETS.length);
  else if (normalized === 'x') toggleQuickWaterView();
  else if (normalized === '0' || normalized === 'f') applyCam(0, { forceReset: true });
  else if (normalized === 'r') applyCam(camIdx, { forceReset: true });
  else if (normalized === 's') { state.surfer = 1 - state.surfer; refreshHUD(); }
  else if (normalized === ' ') { state.paused = !state.paused; refreshHUD(); }
  else if (normalized === 'h') {
    const hidden = document.body.classList.toggle('hidepanel');
    if (hidden) setMenuOpen(false);
    syncControlUI();
  }
  else if (normalized === 'm') { toggleAudio(); refreshHUD(); }
  else if (normalized === 'c') setSectionVisible(!showSection);
  else if (normalized === '[') setTide((state.tide || 0) - 0.15);
  else if (normalized === ']') setTide((state.tide || 0) + 0.15);
  else if (normalized === '-' || normalized === '_') stepH0(-1);
  else if (normalized === '=' || normalized === '+') stepH0(+1);
  else if (normalized === 'd') cycleConditionDay();
  else if (normalized === 'b') cycleBedMode();
  else if (normalized === 'n') {
    structuralBreaker = structuralBreaker ? 0 : 1;
    uniforms.u_breakShape.value = structuralBreaker;
    refreshHUD();
  }
  else if (normalized === ',') setSectionX(sectionX - 25);
  else if (normalized === '.') setSectionX(sectionX + 25);
  else return false;
  return true;
}

// ---------- keyboard (parity with web/) ----------
const presetKeys = Object.keys(PRESETS);
function isTypingTarget(target) {
  return Boolean(target?.closest?.('input, select, textarea, [contenteditable]'));
}
function isMenuNavTarget(target) {
  return Boolean(target?.closest?.('.fisheye-menubar, .fisheye-panel'));
}
// A4 steering. Yields W/S/ArrowUp/ArrowDown to surfer trim ONLY when surfer is
// enabled and actively riding in Follow or POV with #board > 0.
function trimKey(e, down) {
  if (!down) {
    if (!trimKeyUp && !trimKeyDown) return false;
    const k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { trimKeyUp = false; return true; }
    if (k === 'ArrowDown' || k === 's' || k === 'S') { trimKeyDown = false; return true; }
    return false;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return false;
  const camName = CAM_PRESETS[camIdx]?.name;
  const tourLegName = camName === 'Tour' ? TOUR_SHOTS[tourLeg] : null;
  if (!shouldYieldToSurferTrim({
    boardMps: riderBoardMps,
    surferOn: state.surfer === 1,
    camName,
    tourLegName,
  })) return false;
  const k = e.key;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { trimKeyUp = true; return true; }
  if (k === 'ArrowDown' || k === 's' || k === 'S') { trimKeyDown = true; return true; }
  return false;
}
function flyKey(e, down) {
  if (!down) {
    const dir = classifyFlyKey(e.key);
    return Boolean(dir && flyKeysHeld.delete(dir));
  }
  if (screensaverOn || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.defaultPrevented || isTypingTarget(e.target) || isMenuNavTarget(e.target)) return false;
  const camName = CAM_PRESETS[camIdx]?.name;
  if (camName === 'Follow' || camName === 'POV' || camName === 'Tour') return false;
  const dir = classifyFlyKey(e.key);
  if (!dir) return false;
  customSetViewActive = false;
  flyKeysHeld.add(dir);
  return true;
}
window.addEventListener('keyup', (e) => {
  shiftHeld = Boolean(e.shiftKey);
  if (trimKey(e, false)) e.preventDefault();
  if (flyKey(e, false)) e.preventDefault();
});
window.addEventListener('blur', () => {
  trimKeyUp = false;
  trimKeyDown = false;
  flyKeysHeld.clear();
  shiftHeld = false;
});

window.addEventListener('keydown', (e) => {
  shiftHeld = Boolean(e.shiftKey);
  // The screensaver owns the keyboard: left and right step the break, any
  // other key leaves. Modifier-only presses are not a decision to leave.
  if (screensaverOn) {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') stepScreensaverBreak(e.key === 'ArrowRight' ? 1 : -1);
    else exitScreensaver();
    e.preventDefault();
    return;
  }
  if (trimKey(e, true)) { e.preventDefault(); return; }
  if (flyKey(e, true)) { e.preventDefault(); return; }
  if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
    setMenuOpen(false);
    return;
  }
  if (e.key === 'Tab' && document.body.classList.contains('menu-open')) {
    const focusable = [...controlDrawer.querySelectorAll('button, summary, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.disabled && element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      last?.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first?.focus();
      e.preventDefault();
    }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (isTypingTarget(e.target)) return;
  // Buttons/summaries own Space/Enter activation; letter/number camera shortcuts still work
  // after closing the drawer (when menuToggle holds focus).
  if (e.target.closest('button, summary') && (e.key === ' ' || e.key === 'Enter')) return;
  if (runShortcut(e.key, { shiftKey: e.shiftKey }) && e.key === ' ') e.preventDefault();
});

// ---------- cross-section overlay ----------
const section = makeSection(document.body, {
  // dragging the water line is the discoverable form of the [ and ] keys
  onTide: setTide,
  essay: readHashParams().get('essay') === '1' && window.parent !== window,
});
let showSection = false;
let sectionX = 0;
// M4 emergent break line. DEFAULT ON for mapped spots as of 2026-08-11 (see
// WEB_THREE_SPEC.md "M4" — rider continuity landed, envelope measured as
// already following, no capture regression on secondpeak/sewers). #m4=0 is
// the escape hatch; unmapped sites and the A-frame keep the authored line
// regardless (bakeBreakLine returns null there).
let m4Enabled = true;
// the frame's emergent-line rider (model-js m4RideSolve result; null when the
// authored path owns the rider) and its persistent crest-following state.
// The state survives tide/H0 rebakes on purpose — the line moves smoothly and
// the rider keeps following the same crest — and resets on preset change,
// where the crest index means nothing in the re-centered world.
let m4Ride = null;
const m4RideState = { n: null, prevX: null, preset: null };
// M6 part 3: the phase field runs on the baked Psi. DEFAULT ON since
// 2026-08-13 (step 4): the rider solves in phase (m4RideSolve consumes
// P.phaseFn, step 2), the audio crest solve inverts rayPhase (sound.js,
// step 3), and setEnv/setupLiftM run the physical cg = gT/4pi — every
// consumer now shares one phase authority, which was the whole precondition
// for the flip. Measured at flip time: alpha-neutral vs base (identical
// stage-median on all six spots), crest spacing 104->55 m across the stage
// vs the frozen 90 m. `#psi=0` is the A/B revert.
let psiEnabled = true;
// Direction constraint on the baked break line (MODEL.md 4.5). OFF by default:
// it does remove the A-frame on all 18 combos, and it costs the peel — see the
// measured note in WEB_THREE_SPEC. #peeldir=1 to A/B it.
let peelDirEnabled = false;
// Wave-scale smoothing of the break locus. Physically right and visually much
// better (A-frames 8/18 -> 4/18, long continuous peel lines), but it takes the
// peel ANGLE with it — alpha collapses to 5-28 deg against 38-66 deg targets,
// because alpha was being carried by the very locus wander it removes, and the
// reef fit cannot make it back (beta clamps out). Shipping it on would trade a
// torn wave for seven identical mushy ones. #smooth=1 to see it.
let smoothEnabled = false;
// last emergent-line bake, kept at module scope so the takeoff probe can walk
// the same line the rider does rather than re-deriving one that might differ.
let lastBaked = null;
// MODEL-TWIN of the shader's rayPhase(), rebuilt whenever the Psi bake changes.
// Lives at module scope because modelP() is called from cameras and the rider
// alike and every one of them must see the same phase field the GPU does.
let psiPhaseFn = null;
section.el.style.display = 'none';

// ---------- appbar menus (break + camera) ----------
// The location and camera readouts ARE the selectors: two fisheye menubar
// items labelled with the current break and shot open their lists (vendored
// fisheye-menu, Fitts's-law item sizing). The spot list is a 1-D map of the
// point: items ordered by
// down-point arclength uM, base height proportional to each spot's stage
// window length (stageBoundsM[1] - stageBoundsM[0]; the windows tile the
// coastline, so the proportions are the coastline's own). Private's preset
// carried geoSpot null until 2026-09-02 (no mapped reef), so menu geometry
// maps preset -> profile name explicitly instead of reading state semantics;
// the entry is now redundant with PRESETS.privates.geoSpot and stays for the
// next preset that fails closed.
const SPOT_PROFILE_FOR_PRESET = { privates: "Private's" };
const SPOT_MARK_RGB = [121, 220, 255];   // --accent: the active spot
const SPOT_BLANK_RGB = [13, 20, 24];     // --panel: blank marker, keeps labels aligned

let spotMenuData = null;
let camMenuData = null;
let topBarItems = [];

function syncTopMenus() {
  if (!spotMenuData) return;
  // Live conditions null state.preset (applyOcean) but keep the reef in
  // liveSpotKey: the break is still that spot, so say so, not "Custom".
  const spotKey = state.preset || liveSpotKey;
  const label = spotKey && PRESETS[spotKey] ? PRESETS[spotKey].label : 'Custom';
  if (topBarItems[0] && topBarItems[0].textContent !== label) topBarItems[0].textContent = label;
  // Panels are rebuilt from these arrays on every open; mutating swatches here
  // is all it takes to move the active markers.
  spotMenuData.children.forEach((child) => {
    child.swatch = child.key === spotKey ? SPOT_MARK_RGB : SPOT_BLANK_RGB;
  });
  const camName = CAM_PRESETS[camIdx].name;
  if (topBarItems[1] && topBarItems[1].textContent !== camName) topBarItems[1].textContent = camName;
  camMenuData?.children.forEach((child) => {
    child.swatch = child.camIdx === camIdx ? SPOT_MARK_RGB : SPOT_BLANK_RGB;
  });
}

function initTopMenus() {
  if (!topMenusEl) return;
  const children = presetKeys.map((key) => {
    const name = PRESETS[key].geoSpot ?? SPOT_PROFILE_FOR_PRESET[key];
    const profile = name ? PP_GEO_DATA.profiles[name] : null;
    const bounds = profile?.stageBoundsM;
    return {
      key,
      label: PRESETS[key].label,
      u: profile ? profile.uM : Infinity,
      weight: bounds ? bounds[1] - bounds[0] : 0,
    };
  }).sort((a, b) => a.u - b.u);
  // A spot with no profile still deserves a visible row: give it the mean
  // length rather than letting weight 0 fall back to 1 (a sliver).
  const known = children.filter((c) => c.weight > 0);
  const meanLen = known.reduce((a, c) => a + c.weight, 0) / Math.max(known.length, 1);
  children.forEach((c) => { if (!(c.weight > 0)) c.weight = meanLen || 1; });

  spotMenuData = { label: 'Break', children };
  camMenuData = {
    label: 'Camera',
    children: CAM_PRESETS.map((p, i) => ({ label: p.name, camIdx: i })),
  };
  createFisheyeMenu(topMenusEl, [spotMenuData, camMenuData], {
    // Budget: 7 x 48 = 336 px. Proportional weights put the shortest window
    // (First Peak, 132.6 m of coast) at ~22 px at rest — small but tappable,
    // and fisheye growth on approach does the rest. The camera menu has no
    // weights, so its seven rows sit uniformly at 48 px.
    baseHeight: 48,
    minHeight: 20,
    fontMin: 13,
    fontMax: 18,
    onSelect: (item) => {
      if (item.key) selectPreset(item.key);
      else if (Number.isInteger(item.camIdx)) applyCam(item.camIdx);
    },
  });
  topBarItems = Array.from(topMenusEl.querySelectorAll('.fisheye-menubar-item'));
  syncTopMenus();
}

function initControlUI() {
  waveSizeControl.min = String(H0_DEF.min);
  waveSizeControl.max = String(H0_DEF.max);
  waveSizeControl.step = String(H0_DEF.step);
  tideControl.min = String(TIDE_RANGE[0]);
  tideControl.max = String(TIDE_RANGE[1]);

  presetKeys.forEach((key) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.preset = key;
    button.setAttribute('aria-pressed', 'false');
    button.textContent = PRESETS[key].label;
    button.addEventListener('click', () => {
      selectPreset(key);
      setMenuOpen(false);
    });
    siteControls.append(button);
  });

  CAM_PRESETS.forEach((preset, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.camera = String(index);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = preset.name;
    button.addEventListener('click', () => {
      applyCam(index);
      setMenuOpen(false);
    });
    cameraControls.append(button);
  });

  presetKeys.forEach((key, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.shortcut = String(index + 1);
    button.setAttribute('aria-label', `${index + 1} — ${PRESETS[key].label}`);
    button.setAttribute('aria-pressed', 'false');
    const keycap = document.createElement('kbd');
    keycap.textContent = String(index + 1);
    button.append(keycap);
    breakKeys.append(button);
  });

  document.querySelectorAll('.key-deck [data-shortcut]').forEach((button) => {
    button.addEventListener('click', () => runShortcut(button.dataset.shortcut));
  });

  document.querySelector('[data-action="surfer"]').addEventListener('click', () => {
    state.surfer = 1 - state.surfer;
    refreshHUD();
  });
  document.querySelector('[data-action="audio"]').addEventListener('click', () => {
    toggleAudio();
    refreshHUD();
  });
  document.querySelector('[data-action="exaggerate"]').addEventListener('click', () => {
    setVisualGain(getVis() > 1 ? DEFAULT_VIS : EXAGGERATED_VIS);
  });
  document.querySelector('[data-action="screensaver"]')?.addEventListener('click', () => {
    setMenuOpen(false);
    enterScreensaver({ fullscreen: true });
  });
  document.querySelector('[data-action="pause"]').addEventListener('click', () => {
    state.paused = !state.paused;
    refreshHUD();
  });
  document.querySelector('[data-action="section"]').addEventListener('click', () => {
    setSectionVisible(!showSection);
  });
  document.querySelector('[data-cycle="condition-day"]').addEventListener('click', cycleConditionDay);
  document.querySelector('[data-cycle="bed"]').addEventListener('click', cycleBedMode);
  if (monthControl) {
    for (const m of MONTHLY_OCEAN) {
      const opt = document.createElement('option');
      opt.value = m.key;
      opt.textContent = `${m.label} — Hs(15 m) ${m.hsP75.toFixed(2)} m`;
      monthControl.append(opt);
    }
    monthControl.addEventListener('change', () => { clearClock(); setMonth(monthControl.value); });
  }
  waveSizeControl.addEventListener('input', () => setH0(waveSizeControl.value));
  tideControl.addEventListener('input', () => { clearClock(); setTide(tideControl.value); });
  // datetime-local speaks wall time with no zone, which is exactly the
  // #date= form: both mean Pacific time at the site, wherever the reader is.
  clockControl?.addEventListener('change', () => {
    const instant = parseClock(clockControl.value);
    if (!Number.isFinite(instant)) return;
    clockLive = false;
    setClock(instant, { keepOcean: !!activeDayKey || explicitHeight });
  });
  tideStrip = createTideStrip(tideStripCanvas, {
    tideRange: TIDE_RANGE,
    onSelectTime: (utcMs, { dragging = false } = {}) => {
      deferHashSync = Boolean(dragging);
      clockLive = false;
      setClock(utcMs, { keepOcean: !!activeDayKey || explicitHeight });
      if (!dragging && hashSyncReady) syncHash();
    },
  });
  clockBack?.addEventListener('click', () => stepClock(-1));
  clockFwd?.addEventListener('click', () => stepClock(1));
  clockOff?.addEventListener('click', () => { clearClock(); refreshHUD(); });
  fogControl?.addEventListener('input', () => setFog(fogControl.value));
  fogBankControl?.addEventListener('input', () => setFogBank(fogBankControl.value));
  document.querySelector('[data-action="burnoff"]')?.addEventListener('click', () => {
    state.burnoff = !state.burnoff;
    refreshHUD();
  });
  sectionPosition.addEventListener('input', () => setSectionX(sectionPosition.value));

  initTopMenus();

  menuToggle.addEventListener('click', () => {
    setMenuOpen(!document.body.classList.contains('menu-open'));
  });
  menuClose.addEventListener('click', () => setMenuOpen(false));
  drawerBackdrop.addEventListener('click', () => setMenuOpen(false));
  uiReveal.addEventListener('click', () => {
    document.body.classList.remove('hidepanel');
    syncControlUI();
    menuToggle.focus();
  });
}

initControlUI();

// ---------- resize ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
  }
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- loop ----------
let simTime = 0;
let fftLastT = NaN;   // sim time the FFT sea was last evolved to
let last = performance.now();

function frame(now) {
  // Clamp tab-switch jumps; floor at 0 because the FIRST rAF timestamp can
  // precede the module-eval performance.now() that seeded `last` (Chromium
  // hands the frame's begin time), and a negative dt walked simTime below 0.
  const dtMs = now - last;
  const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
  last = now;
  if (Number.isFinite(dtMs) && dtMs > 0) considerQuality(dtMs);
  if (!state.paused && Number.isFinite(dt)) simTime += dt * state.speed;
  if (Number.isFinite(dt)) tickTrim(Math.min(dt, 0.1));
  updateRideHud();

  // Conditions drift: one hard switch to the next surf-worthy day at each
  // DRIFT_PERIOD_S boundary of SIM time. Interval index, not an accumulator,
  // so it is rate independent and survives setSim() jumps in either direction.
  if (driftEnabled) {
    // max(sim, 0): a sim clock at/below zero is still the zeroth interval, so
    // neither startup jitter nor a setSim() to a negative value fires a switch
    const leg = Math.floor(Math.max(simTime, 0) / DRIFT_PERIOD_S);
    if (leg !== driftLeg) {
      driftLeg = leg;
      if (setConditionDay(nextGoodDay(activeDayKey))) refreshHUD();
    }
  }

  resize();
  uniforms.u_time.value = simTime;
  if ((state.preset || liveSpotKey) !== foamPreset) updateFoamLook();
  if (crestEdge?.visible) {
    // Bound the strip to the linear core, including after a quality change.
    const half = Math.min(MAX_HALF_COLUMNS, Math.floor(285 / uniforms.u_cell.value.x));
    crestEdge.geometry.setDrawRange(6 * (MAX_HALF_COLUMNS - half), 12 * half);
    crestEdge.material.uniforms.rimGain.value = requestedCrest * 0.00068;
  }
  uniforms.u_T.value = state.T;
  uniforms.u_wrapS.value = wrapWidthSeconds(wrapWidthSpec, state.T, LAM);
  uniforms.u_H0.value = state.H0;
  const incident = directionPhaseForSpot({
    psiEnabled, geoSpot: state.geoSpot, waveFromDeg: state.swellDp,
    authoredAlphaDeg: state.alpha,
  });
  const directionOptions = refractionDirectionOptions(incident);
  // Alpha still owns reef character and the legacy metric envelope. Direction
  // owns only the baked crest phase in this diagnostic; mixing the two here
  // would refract a 15 m observation a second time inside swellPhi().
  uniforms.u_alpha.value = state.alpha * Math.PI / 180;
  uniforms.u_xi.value = state.xi;
  uniforms.u_sections.value = state.sections;
  uniforms.u_dF.value = state.dF;
  uniforms.u_tau.value = state.tau;
  uniforms.u_chop.value = state.chop;
  uniforms.u_aframe.value = state.aframe;
  // Marine-layer fog: state is the base the reader (or a day) dialled; the
  // burn-off envelope (fog.js) rides on top when armed — dawn sheet, banks at
  // the half-burnt moment, then clear. Sim time, so #speed= scales the
  // morning and #sim= seeds how far into it the view starts.
  if (state.burnoff) {
    const env = burnoffFog(state.fog, state.fogBank, simTime);
    uniforms.u_fogAmt.value = env.fog;
    uniforms.u_fogBank.value = env.bank;
  } else {
    uniforms.u_fogAmt.value = Number.isFinite(state.fog) ? state.fog : 1;
    uniforms.u_fogBank.value = Number.isFinite(state.fogBank) ? state.fogBank : 0;
  }
  uniforms.u_surfer.value = state.surfer;
  uniforms.u_geoMix.value = state.geoMix;
  uniforms.u_contourFit.value.set(state.contourX2, state.contourX3);
  uniforms.u_stageBounds.value.set(state.stageStart, state.stageEnd);
  uniforms.u_reefWin.value.fromArray(reefWindowKnots(state.stageStart, state.stageEnd));
  applyBed(uniforms, state.geoSpot, state.tide || 0, state.bedShape || 0);
  buildingsLayer.setSpot(
    state.geoSpot,
    state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null,
    (x, z) => bedElevAt(state.geoSpot, x, z),
    { grid: BED_GRID, waterLevelM: MSL_ABOVE_NAVD88 },
  );
  pathsLayer.setSpot(
    state.geoSpot,
    state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null,
    (x, z) => bedElevAt(state.geoSpot, x, z),
    { grid: BED_GRID, waterLevelM: MSL_ABOVE_NAVD88 },
  );
  treesLayer.setSpot(
    state.geoSpot,
    state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null,
    (x, z) => bedElevAt(state.geoSpot, x, z),
    { grid: BED_GRID, waterLevelM: MSL_ABOVE_NAVD88 },
  );

  // ---- M6 part 3: bake Psi, the depth-dependent phase field ----
  // Ahead of the M4 block because the rider solve below consumes it: with a
  // shoaling wavelength there is no single k, so the crest label the ride
  // follows has to be the phase itself. Cached inside bakeRefraction on
  // (site, T, tide, bed, swell), so this is a map lookup on all but the frames
  // one of those changes.
  // contourZ needs only the coast-curve fields, so give it a minimal snapshot
  // rather than modelP() — which would otherwise have to exist before the
  // phase function it carries.
  const geoP = { aframe: state.aframe, geoMix: state.geoMix,
                 contourX2: state.contourX2, contourX3: state.contourX3,
                 stageStart: state.stageStart, stageEnd: state.stageEnd };
  const refr = (!psiEnabled || state.aframe || !state.geoSpot) ? null
    : incident
      ? bakeRefraction(state.geoSpot, {
          T: state.T, tide: state.tide || 0, bedShape: state.bedShape || 0,
          ...directionOptions, xRef: 0,
        })
      : bakeRefraction(state.geoSpot, {
          T: state.T, tide: state.tide || 0, bedShape: state.bedShape || 0,
          swellDeg: state.alpha, xRef: 0,
        });
  uniforms.u_psiMix.value = refr ? 1 : 0;
  // MODEL-TWIN of the shader's rayPhase(): kappa*x + Psi(contourZ). Null off
  // the Psi path, which makes rayPhase() fall back to the frozen-LAM plane
  // wave. Captured against a P WITHOUT phaseFn (contourZ never reads it, but
  // building modelP() inside its own field would recurse).
  const reefBendJS = (refr && (state.bedShape || 0) === 0 && !state.aframe && uniforms.u_crestWarp.value > 0)
    ? (x, z) => {
        const anom = bedReefAnomalyAt(state.geoSpot, x, z, state.bedShape || 0);
        const fy = cameraFloorY(state.geoSpot, x, z, state.bedShape || 0, uniforms.u_waterLevel.value);
        const dep = Math.max(fy === null ? 99 : -fy, 0.8);
        const tS = Math.min(Math.max((26.0 - dep) / (26.0 - 4.5), 0), 1);
        const wD = Math.min(Math.max((dep - 0.35) / (1.4 - 0.35), 0), 1);
        const shoalW = (tS * tS * (3 - 2 * tS)) * (wD * wD * (3 - 2 * wD));
        if (shoalW <= 0 || Math.abs(anom) < 1e-5) return 0;
        const w = 2 * Math.PI / state.T;
        const X = Math.max(w * Math.sqrt(dep / G), 1e-4);
        const kk = Math.sqrt(X * X / Math.max(1 - Math.exp(-Math.pow(X, 2.4908)), 1e-6)) / dep;
        const rel = Math.min(Math.max(anom / Math.max(dep, 1.8), -0.50), 0.55);
        const raw = 0.5 * kk * rel * 36.0 * shoalW * Math.min(Math.max(uniforms.u_crestWarp.value, 0), 1.5);
        return Number.isFinite(raw) ? 0.90 * raw / (0.90 + Math.abs(raw)) : 0;
      }
    : null;
  psiPhaseFn = refr
    ? (x, z) => {
        const xx = state.aframe ? Math.abs(x) : x;
        return refr.kappa * xx + psiAt(contourZ(x, z, geoP)) + (reefBendJS ? reefBendJS(x, z) : 0);
      }
    : null;
  if (refr) {
    if (uniforms.u_refrTex.value !== refr.texture) {
      uniforms.u_refrTex.value = refr.texture;
      uniforms.u_refrPsi.value.set(refr.psiMin, refr.psiMax);
      uniforms.u_refrKappa.value = refr.kappa;
      refreshHUD();
    }
  }
  // ---- M4: bake the emergent break line ----
  // Cached on (site, swell, tide, bed) — recomputed only when one of those
  // changes, never per frame. The A-frame keeps the authored fold: it mirrors
  // about x=0 and has no measured line to derive from.
  // 2026-08-11 re-measure closed the two gaps that kept this off by default:
  // the amplitude envelope already follows the emergent line (growGeo made
  // depth own the height cap — see the spec's M4 section), and the rider is
  // now a continuity solve (model-js m4RideSolve) instead of a per-frame
  // global re-scan that teleported him across the stage.
  // `peel` hands the bake the site's DIRECTION (MODEL.md 4.5). Pleasure Point
  // is a right; the constraint keeps the baked line from ever reversing.
  const peelP = modelP();
  const baked = (!m4Enabled || state.aframe) ? null
    : bakeBreakLine(state.geoSpot, [-STAGE_W / 2, STAGE_W / 2],
        { H0: state.H0, T: state.T, tide: state.tide || 0, bedShape: state.bedShape || 0,
          smoothM: smoothEnabled ? PEEL_SMOOTH_M : 0,
          peel: peelDirEnabled
            ? { phiRad: swellPhi(peelP), curveAt: (x) => coastCurve(x, peelP) }
            : null });
  lastBaked = baked;
  // Advance the smoothed camera aim point from THIS frame's bake. Sim-time
  // delta, mirroring the simTime advance above: pause freezes the aim glide
  // with everything else, speed scales it with the waves.
  uniforms.u_breakMix.value = baked ? 1 : 0;
  if (baked) {
    if (uniforms.u_breakTex.value !== baked.texture) {
      // fresh bake (spot/swell/tide/bed-mode changed): the derived-alpha HUD
      // readout follows the REBAKE, not the last keypress, or it reports the
      // previous mode's line until the next key event.
      uniforms.u_breakTex.value = baked.texture;
      uniforms.u_breakX.value.set(baked.x0, baked.x1);
      refreshHUD();
    }
    // Rider continuity on the same baked line: follow ONE crest's crossing
    // frame-to-frame, hand off at the stage end — never re-scan and jump.
    if (m4RideState.preset !== state.preset) {
      m4RideState.n = null; m4RideState.prevX = null;
      m4RideState.preset = state.preset;
    }
    riderGapFn = (x) => breakGapAt(x, baked.x0, baked.x1);
    m4Ride = null;   // solve against the authored-path P (m4Ride: null)
    m4Ride = m4RideSolve(simTime, modelP(),
        (x) => breakZAt(x, baked.x0, baked.x1), m4RideState);
    const s = m4Ride || surferStateJS(simTime, modelP());   // NaN-guard fallback
    uniforms.u_surferPos.value.set(s.x, s.z, s.vx, s.vz);
  } else {
    m4Ride = null;
    riderGapFn = null;
  }
  // ---- set-envelope anchor: where the LIVE line sits in ray coordinate ----
  // Stage-median rayS along the shipped break line. The baked emergent line
  // sits 74-247 m seaward of the authored contour (Sewers), and the group
  // envelope's legacy reference was the contour (s = 0) — so after the 6a cg
  // fix the house capture clocks sampled a set NULL at the line (probe
  // measurement in the model-glsl u_setRef header). Median over the stage,
  // not the full bake: the flat flanks would dominate a bake-wide summary
  // (MEASUREMENT_LESSONS 8c). ~35 closed-form evaluations per frame —
  // cheaper than the rider solve that precedes it. Authored fallback keeps
  // ref = 0 (its line IS the contour, where rayS ~ 0 already).
  if (baked) {
    const refP = modelP();
    const rLo = (state.stageStart ?? -110) + 10, rHi = (state.stageEnd ?? 290) - 10;
    const ss = [], ps = [];
    for (let x = rLo; x <= rHi; x += 8) {
      const zb = breakZAt(x, baked.x0, baked.x1);
      const sRay = rayS(x, zb, refP);
      if (Number.isFinite(sRay)) ss.push(sRay);
      const pRay = rayPhase(x, zb, refP);
      if (Number.isFinite(pRay)) ps.push(pRay);
    }
    ss.sort((a, b) => a - b);
    ps.sort((a, b) => a - b);
    uniforms.u_setRef.value = ss.length ? ss[Math.floor(ss.length / 2)] : 0;
    uniforms.u_setRefPhase.value = ps.length ? ps[Math.floor(ps.length / 2)] : 0;
  } else {
    uniforms.u_setRef.value = 0;
    uniforms.u_setRefPhase.value = 0;
  }
  // Camera aim runs AFTER the phase field (psiPhaseFn above) and the set anchor
  // (u_setRef just above) are current for this frame: bakedCoverAim reads
  // both through modelP(), and when this call sat before them it snapped the
  // Cover point on the previous frame's reference — with speed=0 the glide
  // never caught up, and the shot parked 60-100 m off its own target at five
  // of twelve baked cells (measure_cover_aim.mjs, 2026-09-01). The centroid is
  // insensitive to the order; the Cover point is not.
  updateAim((!state.paused && Number.isFinite(dt)) ? dt * state.speed : 0);
  if (pendingSpotReframe) {
    const reframeGlide = pendingSpotReframe.glide;
    pendingSpotReframe = null;
    if (!screensaverOn && CAM_PRESETS[camIdx]?.name !== 'Tour') {
      const tx = aimOn() ? aimState.x : 0;
      const tz = aimOn() ? aimState.z : breakLineJS(0);
      spotFreePose = { pos: [tx - 180, 55, tz - 270], target: [tx, 0, tz] };
      spotPointPose = { pos: [tx, 560, tz + 100], target: [tx, 0, tz + 40] };
      applyCam(camIdx, { instant: !reframeGlide });
    }
  }
  // Underwater is a camera state, not a fragment test: sample the JS twin's
  // surface height under the eye. gl_FrontFacing would conflate "below the
  // water" with "under M2's folded lip", which is a different thing entirely.
  // u_rideOffset stays 0. Shimming the rider onto the depth locus while the
  // break line stayed authored was tried 2026-08-10 and rejected (it dropped
  // him between crests, and neither locus was where the tallest water was).
  // M4 made the break line itself emergent instead — the shim is history; see
  // WEB_THREE_SPEC.md "M4" for the measurements that closed it.

  bedMesh.visible = uniforms.u_depthMix.value > 0.5;
  // The section is a chart, not an animation: it only depends on bed, swell
  // and tide, so redraw on change rather than every frame.
  if (showSection) section.draw(state, sectionX, state.tide || 0, state.bedShape || 0);

  // Tour: pick the leg from SIM time (never wall clock — pause freezes the
  // cuts, speed scales them) and hard-cut whenever it changes.
  const touring = CAM_PRESETS[camIdx].name === 'Tour';
  let following = CAM_PRESETS[camIdx].name === 'Follow';
  let pov = CAM_PRESETS[camIdx].name === 'POV';
  if (touring) {
    const leg = Math.floor(simTime / TOUR_CUT_S) % TOUR_SHOTS.length;
    if (leg !== tourLeg) { tourLeg = leg; cutToShot(TOUR_SHOTS[leg]); }
    following = TOUR_SHOTS[leg] === 'Follow';
    // The screensaver's wheel zoom, on the legs whose lens is fixed (Follow sets its own).
    if (!following && tourZoom !== 1) {
      const base = CAM_PRESETS.find((c) => c.name === TOUR_SHOTS[leg]).fov || BASE_FOV;
      const fov = Math.min(100, Math.max(8, base / tourZoom));
      if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
    pov = false; // POV is deliberately not an unattended Tour leg.
  }

  // Rider, Follow and POV share one ride solve. On the default path a batched
  // three-pixel GPU query supplies the exact displaced P/Px/Pz that GRID_VERT
  // draws; #ridersurface=legacy is the explicit CPU-twin rollback. POV hides
  // the procedural body (the eye would sit inside its head) while keeping the
  // model's surfer/wake channel under the existing S toggle.
  const wantsRiderVisible = state.surfer === 1 && !pov;
  const needsRider = wantsRiderVisible || following || pov;
  if (needsRider) {
    const riderP = modelP();
    const currentRide = surferStateJS(simTime, riderP);
    const surfaceKey = surfaceConfigKey();
    const queryMeta = {
      key: surfaceKey,
      time: simTime,
      ride: { x: currentRide.x, z: currentRide.z, vx: currentRide.vx,
              vz: currentRide.vz, pump: currentRide.pump,
              waiting: currentRide.waiting },
    };
    const queried = riderSurfaceAuthoritative
      ? surfaceQuery.sample(currentRide.x, currentRide.z, queryMeta) : null;
    // Async query results are one completed GPU fence behind. Use only a
    // result from this exact surface configuration and a nearby sim clock;
    // preset/day/sim jumps fail closed until their own query completes.
    const authoritative = queried?.valid
      && queried.meta?.key === surfaceKey
      && Math.abs(simTime - queried.meta.time) <= 0.5
      ? queried : null;
    lastRiderSurface = authoritative;
    const canPlace = !riderSurfaceAuthoritative || authoritative;
    surferGroup.visible = wantsRiderVisible && Boolean(canPlace);
    if (canPlace) {
      const poseRide = authoritative?.meta?.ride || currentRide;
      const poseTime = authoritative?.meta?.time ?? simTime;
      const sWorld = updateSurfer(surferGroup, poseTime, riderP,
        { ride: poseRide, surface: authoritative });
      if (following) {
        if (activeGlide && activeGlide.follow) {
          const fp = computeFollowPose(sWorld);
          activeGlide.toPos.copy(fp.pos);
          activeGlide.toTarget.copy(fp.target);
          activeGlide.toFov = fp.fov;
        } else {
          updateFollowCam(sWorld);
        }
      }
      if (pov && authoritative) {
        updatePovCam(sWorld, poseRide, authoritative,
          (!state.paused && Number.isFinite(dt)) ? dt * state.speed : 0);
      }
    }
    if (pov && !authoritative) {
      // Query failure is recoverable for the rider, not for first person: a
      // legacy eye can be metres inside the wave. Hold the seed until the
      // authoritative result arrives and expose the failure through povProbe.
      povState.ready = false;
    }
  } else {
    surferGroup.visible = false;
    lastRiderSurface = null;
  }

  // ---------- 6-DoF free-fly navigation (WASD / Arrows + E/Q/Z + Shift) ----------
  if (!following && !pov && !touring) {
    const axes = computeFlyAxes(flyKeysHeld);
    if (axes.active) {
      if (activeGlide) activeGlide = null;
      if (!userOrbited) {
        userOrbited = true;
        clearOrbitMomentum(controls);
      }
      camera.getWorldDirection(_flyFwd).normalize();
      _flyRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _flyRight.y = 0;
      if (_flyRight.lengthSq() > 1e-6) _flyRight.normalize();
      else _flyRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _flyMove.set(0, 0, 0)
        .addScaledVector(_flyFwd, axes.f)
        .addScaledVector(_flyRight, axes.r)
        .addScaledVector(_worldUp, axes.lift);
      if (_flyMove.lengthSq() > 1) _flyMove.normalize();
      const flyDist = camera.position.distanceTo(controls.target);
      const speed = flyBaseSpeed(flyDist) * (shiftHeld ? FLY_SPRINT_MULT : 1);
      _flyDesired.copy(_flyMove).multiplyScalar(speed);
    } else {
      _flyDesired.set(0, 0, 0);
    }
    stepFlyVelocity(flyVel, _flyDesired, dt);
    if (flyVel.lengthSq() > 0) {
      if (!noclipEnabled) {
        stepBoundedFlyMotion(camera.position, controls.target, flyVel, dt, {
          zSign: Z_SIGN,
          bounds: activeRegionBounds(),
        });
      } else {
        camera.position.addScaledVector(flyVel, dt);
        controls.target.addScaledVector(flyVel, dt);
      }
      if (CAM_PRESETS[camIdx]?.name === 'Cover' && (axes.lift < 0 || flyVel.y < -0.5)) {
        const s = cameraWaterY();
        if (Number.isFinite(s) && camera.position.y < s) coverSubmergedByUser = true;
      }
    }
  } else {
    resetFlyMotion();
  }

  // ---------- smooth quintic camera glide ----------
  if (activeGlide) {
    activeGlide.elapsed += dt;
    const u = Math.min(1, activeGlide.elapsed / Math.max(activeGlide.duration, 1e-4));
    const k = quinticSmootherstep(u);
    const dest = activeGlide.getPose ? activeGlide.getPose() : null;
    const toPos = dest ? dest.pos : activeGlide.toPos;
    const toTarget = dest ? dest.target : activeGlide.toTarget;
    const toFov = dest ? dest.fov : activeGlide.toFov;
    camera.position.lerpVectors(activeGlide.fromPos, toPos, k);
    controls.target.lerpVectors(activeGlide.fromTarget, toTarget, k);
    const nextFov = THREE.MathUtils.lerp(activeGlide.fromFov, toFov, k);
    if (Math.abs(camera.fov - nextFov) > 1e-4) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(controls.target);
    if (u >= 1) {
      camera.near = activeGlide.toNear;
      camera.updateProjectionMatrix();
      activeGlide = null;
      if (!following && !pov && !touring) {
        syncPolarLimit();
        clearOrbitMomentum(controls);
      }
    }
  }

  // ---------- aim tracking (see "camera aim" above) ----------
  // The active aim-driven shot re-poses from its own closures every frame, so
  // a tide-moved bake GLIDES the frame (the closures read the smoothed aim
  // point) instead of leaving the camera staring at where the line used to be.
  // Stops for good once the user grabs the orbit; Follow frames are excluded
  // (the rider track owns them); with #aim=0 or no bake, aimOn() is false and
  // the rigs keep their set-once authored framing exactly as before.
  if (!following && !pov && !activeGlide && aimOn() && !userOrbited) {
    const shot = touring ? TOUR_SHOTS[tourLeg] : CAM_PRESETS[camIdx].name;
    if (AIM_SHOTS.has(shot)) {
      const p = CAM_PRESETS.find((c) => c.name === shot);
      camera.position.set(...toWorld(p.pos()));
      controls.target.set(...toWorld(p.target()));
      if (touring) {
        tourBasePos.copy(camera.position);
        tourBaseTarget.copy(controls.target);
      }
    }
  }
  if (touring && !following) {
    if (tourYawOffset || tourPitchOffset) {
      camera.position.copy(tourBasePos);
      controls.target.copy(tourBaseTarget);
      applySphericalOrbitOffset(camera.position, controls.target, tourYawOffset, tourPitchOffset);
    }
    camera.lookAt(controls.target);
  }

  // OrbitControls.update() re-derives position from its spherical state and
  // would undo the follow/tour track (enabled=false only blocks input, not
  // update)
  if (!following && !pov && !touring && !activeGlide) {
    if (customSetViewActive) {
      camera.lookAt(controls.target);
    } else {
      const curSurf = cameraWaterY();
      const underNow = uniforms.u_camUnder.value > 0.5
        || (Number.isFinite(curSurf) && camera.position.y < curSurf);
      syncPolarLimit(underNow);
      _prevOrbitTarget.copy(controls.target);
      const prevOrbitDist = camera.position.distanceTo(controls.target);
      controls.update();
      if (!noclipEnabled) {
        const regRes = enforceOrbitRegionBounds(
          camera.position,
          controls.target,
          _prevOrbitTarget,
          prevOrbitDist,
          { zSign: Z_SIGN, bounds: activeRegionBounds() },
        );
        if (regRes.adjusted) camera.lookAt(controls.target);
      }
    }
  }
  // ---------- world-collision clamp (#noclip=1 disables) ----------
  // Going under WATER is a feature (Snell's window pass); going under the BED
  // is not. Hard floor clamp runs after controls/tour/follow so it is the last
  // word on bed clearance each frame; horizontal/ceiling region bounds for
  // interactive views are enforced above so __pointbreak.setView() stays exact.
  if (!noclipEnabled) {
    const clampEye = (v, isTarget) => {
      // The floor is in WORLD units and comes back null where there is no bed
      // to stand on. bedElevBlended used to be read here directly, which was
      // wrong twice over: it is NAVD88 rather than water-relative, and with no
      // grid it returns the BED_UNKNOWN sentinel — so at Privates (geoSpot
      // null) the "floor" was -999 m and the eye fell a kilometre through the
      // world and stayed there (measured 2026-08-21: settled 269 m under the
      // drawn ground, 982 m under a held pan, and it never came back).
      const measured = cameraFloorY(state.geoSpot, v.x, v.z * Z_SIGN, state.bedShape || 0,
                                    uniforms.u_waterLevel.value);
      // No bed bound means no bed is DRAWN either (u_depthMix 0 hides the
      // seabed mesh and the water grid's land path), so there is nothing to
      // collide with — but "nothing to collide with" is not "descend without
      // limit". Hold the declared dip instead of inventing a measurement.
      const floorY = (measured ?? -UNMAPPED_DIP_M) + (isTarget ? 0.0 : 0.4);
      // HARD, not eased (2026-08-21). The old form recovered half the
      // penetration per frame, and it ran after controls.update(), so any
      // input that lowered the eye faster than that per frame held it under
      // permanently: an OrbitControls pan moves at targetDistance*2/clientHeight
      // per pixel, ~15 m/frame from a 700 m orbit, which parked the eye 13.7 m
      // below the drawn terrace at EVERY mapped preset and bed mode — the
      // reported "looking up at the underside of the land" frame. An eased
      // constraint is a suggestion; the invariant is that the eye is never
      // below the bed at the END of a frame. Continuous input now slides the
      // eye ALONG the ground, which is smooth for the same reason the ease
      // was wanted, without leaving the violation standing.
      if (v.y < floorY) v.y = floorY;
    };
    const prevPosY = camera.position.y;
    const prevTgtY = controls.target.y;
    clampEye(camera.position, false);
    if (!following && !pov && !touring) clampEye(controls.target, true);
    if (!following && !pov && !touring && !activeGlide && !customSetViewActive
        && (camera.position.y !== prevPosY || controls.target.y !== prevTgtY)) {
      camera.lookAt(controls.target);
    }
  }
  // The close-up floats. At physical scale its eye is well under a metre off
  // still water and every crest that passes would put the lens under (six of
  // seven breaks, renders 2026-12-10). It rides the surface like a water
  // photographer instead: never lower than COVER_FLOAT_M above the water at
  // its own position. Only while the preset is in charge; an orbit is the
  // reader's own camera and may dive.
  if (!userOrbited && CAM_PRESETS[camIdx].name === 'Dive') {
    const s = cameraWaterY();
    if (Number.isFinite(s)) camera.position.y = Math.min(camera.position.y, s - DIVE_UNDER_M);
  }
  if (CAM_PRESETS[camIdx].name === 'Cover') {
    const s = cameraWaterY();
    if (Number.isFinite(s)) {
      if (coverSubmergedByUser && camera.position.y >= s + COVER_FLOAT_M + 0.25) {
        coverSubmergedByUser = false;
      }
      if (!coverSubmergedByUser) {
        camera.position.y = Math.max(camera.position.y, s + COVER_FLOAT_M);
      }
    }
  }
  // Read submersion AFTER scripted cameras have moved. POV already owns an
  // authoritative surface sample at its source; other cameras read theirs.
  const camSurfaceY = pov && lastRiderSurface?.valid
    ? lastRiderSurface.position.y
    : cameraWaterY();
  uniforms.u_camUnder.value = camera.position.y < camSurfaceY ? 1 : 0;
  if (!pov) {
    cameraWater.update(camera.position.x, camera.position.y, camera.position.z * Z_SIGN,
      simTime, surfaceConfigKey());
  }
  syncPolarLimit();
  kelpForest.visible = uniforms.u_camUnder.value > 0.5 && uniforms.u_depthMix.value > 0.5;
  // The dome sits under `world`, so its position is the eye in STAGE
  // coordinates; the same vector is the fragment shaders' eye (u_camStage).
  skyMesh.position.set(camera.position.x, camera.position.y, camera.position.z * Z_SIGN);
  uniforms.u_camStage.value.copy(skyMesh.position);

  if (!state.paused) {
    // The audio solves in stage coordinates; give it the eye there, and the
    // screen-right direction in the same frame so the pan follows the picture
    // rather than a fixed world axis.
    _audioCam.position.copy(skyMesh.position);
    _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _camRight.z *= Z_SIGN;
    updateAudio(_audioCam, simTime, modelP(), uniforms.u_camUnder.value > 0.5, _camRight);
  }
  
  // the FFT sea is a pure function of sim time, so it advances only when the
  // clock does and costs nothing on a paused frame
  if (uniforms.u_fft.value > 0 && simTime !== fftLastT) { fftSea.update(simTime); fftLastT = simTime; }
  if (uniforms.u_foamFieldMix.value > 0) {
    foamField.update(simTime);
    uniforms.u_foamFieldTex.value = foamField.texture;
  }
  if (breakingFoamVolume?.mesh.visible) breakingFoamVolume.update(renderer);
  syncTubeBackdrop();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------- URL params ----------
// So an essay can embed the same build framed several ways without shipping
// several builds. Hash rather than query: no server round-trip, and it keeps
// the deployed sim a pure static file.
//   #preset=secondpeak&cam=cliff&shape=legacy&section=1&bed=plane&tide=-0.5&surfer=1&sim=42&controls=0
// The ROUND-TRIP half of the hash contract: every param a reader can also
// change through the UI, in the order their interactions require. Split out of
// applyHashParams so boot and a hand-edited URL run the SAME code — the two
// drifting apart is exactly how a permalink starts describing a view that is
// not on screen. Everything else in applyHashParams (reef-shape sweeps, A/B
// reverts, feature flags, #sim) stays boot-only: re-running it would re-bake
// the reef and re-seed the clock, which is neither cheap nor idempotent.
// Today's ocean as the condition day: #day=live and the Condition day cycle
// both come here. `revision` is the liveOceanRevision the caller claimed, so a
// fetch that lands after the reader moved on is dropped. `typedH0` is an
// explicit #h0= that the live height must not overwrite.
function refreshLiveWeather(liveRevision) {
  fetchLiveWind()
    .catch(() => cachedLiveWind())
    .then((w) => {
      if (!w || liveRevision !== liveOceanRevision || activeDayKey !== 'live') return;
      liveWindObs = w;
      if (activeClock && Number.isFinite(activeClockMs)) {
        setClock(activeClockMs, { keepTide: true, keepOcean: true });
      } else {
        syncLiveAtmosphere();
        refreshHUD();
      }
    })
    .catch(() => { /* falls back silently to wind.js climatology */ });

  fetchLiveWaterLevel()
    .catch(() => cachedLiveWaterLevel())
    .then((wl) => {
      if (!wl || liveRevision !== liveOceanRevision || activeDayKey !== 'live') return;
      liveWaterObs = wl;
      if (activeClock && Number.isFinite(activeClockMs)) {
        setClock(activeClockMs, { keepTide: !clockLive, keepOcean: true });
      } else {
        refreshHUD();
      }
    })
    .catch(() => { /* falls back silently to clock.js predicted tide */ });
}

function startLiveOcean(revision, typedH0 = NaN) {
  const liveRevision = revision;
  activeDayKey = 'live';
  liveSpotKey = state.preset || liveSpotKey;
  liveObs = null;
  liveStatus = 'loading';
  activeDayLabel = 'live · loading';
  refreshLiveWeather(liveRevision);
  // Today's ocean at Pleasure Point (MOP SC116 nowcast, CORS verified).
  // Async by nature; applies when it lands. Offline it falls back to the
  // localStorage cache, and with no cache it quietly keeps the preset —
  // a screensaver must never die on a fetch.
  fetchTodaysOcean()
    .catch(() => cachedOcean() || Promise.reject(new Error('offline, no cache')))
    .then((o) => {
      if (liveRevision !== liveOceanRevision || activeDayKey !== 'live') return;
      // applyOcean() nulls state.preset, so the spot has to be captured
      // first or the peel floor would have nothing to look itself up by.
      const spot = liveSpotKey;
      if (!Number.isFinite(o.hs) || o.hs < 0 || !Number.isFinite(o.tp) || o.tp <= 0)
        throw new Error('invalid live observation');
      applyOcean(state, o);
      liveObs = o;
      liveStatus = 'ok';
      activeDayLabel = `live · ${describeOcean(o)}`;
      clearActiveMonth();
      // The nowcast is a derived ocean like any other. A 0.6 m summer
      // morning at Sewers collapses the peel exactly the way August does.
      const forcing = derivedOceanForcing(o.hs, state.T, {
        enabled: deshoalEnabled, setPeakFactor: LIVE_SET_PEAK_FACTOR,
      });
      if (!forcing) throw new Error('invalid live forcing');
      if (Number.isFinite(typedH0)) {
        // The async fetch must respect the same explicit override as months.
        state.H0 = Math.min(Math.max(typedH0, H0_DEF.min), H0_DEF.max);
        activeClamp = null;
        explicitHeight = true;
      } else {
        setDerivedH0(forcing.H0, `live SC116 nowcast`, spot);
        activeForcing = forcing;
      }
      syncLiveAtmosphere();
      refreshHUD();
    })
    .catch(() => {
      if (liveRevision !== liveOceanRevision || activeDayKey !== 'live') return;
      liveStatus = 'down';
      activeDayLabel = 'live unavailable'; refreshHUD();
    });
}

setInterval(() => {
  if (activeDayKey === 'live' && clockLive) refreshLiveWeather(liveOceanRevision);
}, LIVE_WEATHER_REFRESH_MS);

function applyLiveParams(h, { shapeChanged = false, instant = !hashSyncReady } = {}) {
  setVisualGain(h.get('vis'), { refresh: false });
  // A same-page permalink can replace a live reading without naming a
  // preset. Restore the reef's own period and height before applying it.
  if (activeDayKey === 'live') {
    clearActiveDay();
    if (state.preset) applyPreset(state, state.preset);
    activeClamp = null;
  }
  const liveRevision = ++liveOceanRevision;
  const typedH0 = parseFloat(h.get('h0'));
  explicitHeight = Number.isFinite(typedH0);
  setRiderBoard(h.has('board') ? h.get('board') : 0);
  setRiderLook(h.has('look') ? h.get('look') : 0);
  setWaterIntentFromHash(h);
  const p = h.get('preset');
  if (p && PRESETS[p]) applyPreset(state, p);
  // No preset in the hash means applyPreset never re-ran applyBed, so the bed
  // would still be the load-time default one. Rebuild it explicitly.
  if (shapeChanged && !(p && PRESETS[p]))
    applyBed(uniforms, state.geoSpot, state.tide || 0, state.bedShape || 0);
  buildingsLayer.setSpot(
    state.geoSpot,
    state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null,
    (x, z) => bedElevAt(state.geoSpot, x, z),
    { grid: BED_GRID, waterLevelM: MSL_ABOVE_NAVD88 },
  );
  pathsLayer.setSpot(
    state.geoSpot,
    state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null,
    (x, z) => bedElevAt(state.geoSpot, x, z),
    { grid: BED_GRID, waterLevelM: MSL_ABOVE_NAVD88 },
  );
  treesLayer.setSpot(
    state.geoSpot,
    state.geoSpot ? PP_GEO_DATA.profiles[state.geoSpot] : null,
    (x, z) => bedElevAt(state.geoSpot, x, z),
    { grid: BED_GRID, waterLevelM: MSL_ABOVE_NAVD88 },
  );
  // Conditions day rides on top of the preset (ocean over reef). Handled
  // before #tide= so an explicit tide in the hash still wins over the day's.
  const dayKey = h.get('day');
  if (dayKey === 'live') {
    startLiveOcean(liveRevision, typedH0);
  } else if (dayKey) {
    setConditionDay(dayKey);
  } else {
    // No day in the hash means no named day on screen, or a re-apply would
    // leave a stale label naming an ocean the URL no longer asks for.
    clearActiveDay();
  }
  // #month= rides on the preset like #day= does, and loses to an explicit
  // #h0= below for the same reason #day= loses to #tide=: the specific value
  // in the permalink is the one the author meant.
  //
  // The site card is the fallback under Live. A month is opt-in. A global
  // DEFAULT_MONTH_KEY shipped briefly on 2026-08-16 and is reverted here: its
  // stated motive was that booting into August shows an empty stage, but the
  // default was never a month — it is each spot's authored card day. The cost
  // was structural, not cosmetic. model-glsl.js SHELTER_* is calibrated by
  // log-linear fit of THE CARD BANK'S OWN H0 GRADIENT (2.2 m at Sewers to 0.7 m
  // at Private's, r^2 = 0.81): "the seven card H0s ARE the guides' sheltering
  // gradient sampled at the spots". One global H0 replaces all seven and
  // removes the calibration input, and measured, it collapsed the peel where
  // the spots sit furthest from it — Sewers alpha 38 -> 5, First Peak 50 -> 1.
  //
  // A seasonal default is still a reasonable goal. It has to SCALE each card
  // H0 by the month's ratio to the annual reference, never replace them, or the
  // down-point energy decay that makes Private's mellower than Sewers goes with
  // it. See TODO "seasonal default".
  //
  // #tide= is read BEFORE the month (and after the day, so an explicit tide
  // still wins over the day's own): the peel floor is only in domain at tide 0,
  // so setMonth has to see the tide the reader actually asked for or it would
  // decide the clamp against a tide the state is about to leave.
  // A #tide= that is not a number is ignored, so it pins nothing against #date=.
  const tideAsked = parseFloat(h.get('tide')), tidePinned = Number.isFinite(tideAsked);
  if (tidePinned) state.tide = Math.min(Math.max(tideAsked, TIDE_RANGE[0]), TIDE_RANGE[1]);
  setMonth(h.has('month') ? h.get('month') : null);
  // #date= supplies the tide and the month a permalink did not pin itself. A
  // named #day= keeps its own ocean (the date then moves only the tide). It
  // runs after the two lines above, and setClock sets its tide before its
  // month, so the peel floor still sees the tide the state will have.
  {
    const v = h.has('veil') ? parseFloat(h.get('veil')) : NaN;
    state.veilOverride = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null;
    const u = h.has('whitecaps') ? parseFloat(h.get('whitecaps')) : NaN;
    state.whitecapWind = Number.isFinite(u) ? Math.min(25, Math.max(0, u)) : null;
  }
  const clockMs = h.has('date') ? parseClock(h.get('date')) : null;
  nightLightParam = h.get('nightlight') === '1';
  nightLightOn = nightLightParam || screensaverOn;
  if (clockMs === null) clearClock();
  else {
    setClock(clockMs, { keepTide: tidePinned, keepOcean: h.has('month') || h.has('day') });
    // 'now' keeps following the wall clock; a written date stays where it is.
    clockLive = String(h.get('date')).trim().toLowerCase() === 'now' && !tidePinned;
  }
  // Fog rides on the day the way #tide= does: the day names a whole morning,
  // and an explicit value in the permalink is the author's own air — parsed
  // after the day block so the specific number wins.
  explicitFog = h.has('fog');
  if (h.has('fog')) {
    const v = parseFloat(h.get('fog'));
    if (Number.isFinite(v) && v <= 8) state.fog = Math.max(v, FOG_MIN);
  } else if (activeDayKey === 'live') {
    syncLiveAtmosphere();
  }
  if (h.has('bank')) {
    const v = parseFloat(h.get('bank'));
    if (Number.isFinite(v) && v >= 0 && v <= 1) state.fogBank = v;
  }
  if (h.has('burnoff')) state.burnoff = h.get('burnoff') === '1';
  // M5 bed modes: reef (default, 0), plane (1), measured/no-reef (2)
  if (h.get('bed') === 'plane') state.bedShape = 1;
  if (h.get('bed') === 'measured') state.bedShape = 2;
  if (h.get('bed') === 'reef') state.bedShape = 0;
  if (h.has('surfer')) state.surfer = h.get('surfer') === '1' ? 1 : 0;
  if (h.has('board')) setRiderBoard(h.get('board'));
  if (h.has('look')) setRiderLook(h.get('look'));
  if (h.get('section') === '1') { showSection = true; section.el.style.display = ''; }
  if (h.get('audio') === '1') setAudioEnabled(true);   // needs a gesture; honoured once one lands
  if (h.has('h0')) {
    const v = parseFloat(h.get('h0'));
    // An explicit h0 is the author's own number and outranks the peel floor
    // as it already outranks the month. Clearing activeClamp matters: a
    // `#month=january&h0=2.0` would otherwise leave the HUD announcing a clamp
    // that this line has just overridden.
    if (Number.isFinite(v)) {
      state.H0 = Math.min(Math.max(v, H0_DEF.min), H0_DEF.max);
      activeClamp = null;
      activeForcing = null;
      explicitHeight = true;
    }
  }
  if (h.has('speed')) state.speed = parseSpeedParam(h.get('speed'), state.speed);
  const camName = (h.get('cam') || '').toLowerCase();
  const ci = CAM_PRESETS.findIndex((c) => c.name.toLowerCase() === camName);
  // Tour is the screensaver: controls default OFF there, but an explicit
  // controls=1 (or legacy hud=1) restores the same canonical app surface.
  const controlsVisible = shouldShowControls(h, { tour: camName === 'tour' });
  document.body.classList.toggle('hidepanel', !controlsVisible);
  // URL-owned clean mode is intentionally not recoverable from inside the
  // frame. The H shortcut still uses hidepanel alone and keeps Show controls.
  document.body.classList.toggle('controls-disabled', !controlsVisible);
  spotFreePose = null;
  spotPointPose = null;
  applyCam(ci >= 0 ? ci : 0, { instant: true });
  // The screensaver last: it takes over the camera, the clock and the controls
  // just set, and gives them back when it ends.
  const wantSaver = h.get('screensaver') === '1';
  if (wantSaver && !screensaverOn) enterScreensaver();
  else if (!wantSaver && screensaverOn) exitScreensaver();
}

function applyHashParams() {
  const h = readSceneParams();
  // Track 1c'-c.3 reef-shape sweep (`#reefamp=`, `#reefflank=`). FIRST, before
  // the preset: applyPreset -> applyBed builds the reefed composite, so a shape
  // set afterwards would fit and bake against one bed while the GPU drew
  // another — the authority split this repo keeps re-finding. The module-level
  // applyBed at load time has already run with the defaults, so the shape also
  // gets an explicit rebuild below.
  const shapeChanged = h.has('reefamp') || h.has('reefflank') || h.has('shelter') || h.has('reef');
  if (h.has('reefamp')) setReefAmp(parseFloat(h.get('reefamp')));
  if (h.has('reefflank')) setReefFlank(parseFloat(h.get('reefflank')));
  // `#reef=legacy` A/B revert (boot-only): the pre-2026-09-24 load-time
  // line-bearing reef fit under the -0.5 m NAVD88 crest cap, bit-for-bit
  // (bed.js setReefFitMode; tests/reef-legacy-parity.test.js). Same ordering
  // rule as the shape knobs: it must land before the preset builds the bed.
  if (h.get('reef') === 'legacy') setReefFitMode('legacy');
  // `#shelter=0` A/B: flat H0 in BOTH the bake (setShelter, cache-invalidating
  // like a reef-shape change) and the drawn field (u_shelterMix) — the two
  // must flip together or line and water disagree about where breaking is.
  if (h.has('shelter')) {
    const on = h.get('shelter') !== '0';
    setShelter(on);
    uniforms.u_shelterMix.value = on ? 1 : 0;
  }
  // `#dline=` feature flag: density-composite break line (Topanga method,
  // bed.js densityCandidates). 1 = density peaks feed the anchor/continuity
  // selection; 2 = the per-station density mode IS the line. Bake-side only;
  // the bake cache key carries it, so no explicit invalidation is needed.
  if (h.has('dline')) setDensityLine(parseInt(h.get('dline'), 10) || 0);
  // `#merge=` sweep knob: how far below zero the break criterion's excess must
  // dip before a later positive run counts as a SECOND onset (bed.js
  // setOnsetMerge). 0 = shipped. Bake-side only, and setOnsetMerge clears the
  // bake key itself, so no cache-key member is needed.
  if (h.has('merge')) setOnsetMerge(parseFloat(h.get('merge')));
  // `#clamp=0` A/B revert: draw a derived ocean at its raw requested H0, below
  // the peel floor and all. Read BEFORE applyLiveParams, because that is where
  // #month= / #day= run and the clamp decision is taken inside them.
  if (h.has('clamp')) clampEnabled = h.get('clamp') !== '0';
  deshoalEnabled = h.get('deshoal') === '1';
  riderScaleTracksVis = h.get('riderscale') !== '1';
  applyLiveParams(h, { shapeChanged });
  if (h.get('drift') === '1') driftEnabled = true;
  if (h.has('m4')) m4Enabled = h.get('m4') !== '0';   // emergent break line (default on; #m4=0 = authored)
  // camera aim off the baked line (default on; #aim=0 = authored-line aim)
  if (h.has('aim')) aimEnabled = h.get('aim') !== '0';
  // Rider/POV surface authority. Boot-only because it changes the placement
  // architecture, not a reader-facing control. Default GPU; legacy is the
  // measured-drift rollback and POV will fail closed rather than use it.
  if (h.has('ridersurface')) riderSurfaceAuthoritative = h.get('ridersurface') !== 'legacy';
  if (h.has('psi')) psiEnabled = h.get('psi') === '1';
  if (h.has('peeldir')) peelDirEnabled = h.get('peeldir') === '1';
  if (h.has('smooth')) smoothEnabled = h.get('smooth') === '1';
  // ONE smoothing length for the fit and the bake — see bed.js setLocusSmoothing.
  setLocusSmoothing(smoothEnabled ? PEEL_SMOOTH_M : 0);
  // M5 nose, v2 (#nose=1): a down-point taper on the uplift AMPLITUDE, in stage
  // fraction, so it no longer flattens the wide stages the way the v1 gradient
  // did (bed.js REEF_NOSE_FRAC). Still default OFF — the fit is on target on all
  // six spots but the visible-crest consequence is unproven. `#nose=<f>` takes
  // an explicit fraction (clamped to [0, 1] by setReefNose — the definitional
  // bound; see REEF_NOSE_FRAC_MAX in bed.js) for tuning.
  if (h.has('nose')) {
    const nv = h.get('nose');
    const f = nv === '1' ? REEF_NOSE_FRAC_TUNED : parseFloat(nv);
    if (Number.isFinite(f)) setReefNose(f);
  }
  if (h.get('shape') === 'legacy') structuralBreaker = 0;
  if (h.get('shape') === 'structural') structuralBreaker = 1;
  uniforms.u_breakShape.value = structuralBreaker;
  // Diagnostic geometry/refraction boundary. D_p is the nearshore true bearing
  // the swell arrives FROM at the ~15 m SC116 reference contour. It is resolved
  // against this spot's measured stage basis and drives the phase/refraction
  // path; state.alpha remains the synthetic reef's character TARGET. Boot-only
  // until the noisy break route can defend a stable B_spot (TODO Track 3).
  if (h.has('direction')) {
    state.swellDp = parseDirectionParam(h.get('direction'));
  }
  // #fog= / #bank= / #burnoff= are ROUND-TRIP controls, parsed inside
  // applyLiveParams (after the day block, so an explicit value wins).
  // modeled-domain matte defaults ON; #matte=0 is the A/B revert
  if (h.get('matte') === '0') uniforms.u_matte.value = 0;
  // 4a' whitewater-area coupling defaults ON; #wwarea=0 is the pre-fix A/B
  if (h.get('wwarea') === '0') uniforms.u_wwArea.value = 0;
  // 6a group-speed A/B: the physical envelope cg = gT/4pi is the default
  // (unified 2026-08-13); #cg=0 re-arms the retired 0.5*LAM/T so the set-band
  // consequence stays measurable in one build. modelP() carries it to the JS
  // twins (model-js setEnv, sound.js voice envelope) so rider/audio follow.
  if (h.get('cg') === '0') uniforms.u_cgLegacy.value = 1;
  // Track 5 crest-first read defaults ON; #crest=0 is the pre-Track-5 A/B
  if (h.get('crest') === '0') uniforms.u_crestRead.value = 0;
  // kelp dark-wedge polarity (Track 1b) defaults ON; #kelp=0 is the pre-fix
  // A/B (bright sand lanes over the reef tongue)
  if (h.get('kelp') === '0') uniforms.u_kelpDark.value = 0;
  // forward pitch (the EVEN skew map + retuned q) defaults ON — it restores
  // documented intent the 2026-08-10 odd map never delivered; #pitch=0 re-arms
  // the odd map and its q schedule together for the exact A/B
  if (h.get('pitch') === '0') uniforms.u_pitchOdd.value = 1;
  uniforms.u_fidelityLook.value = parseFidelityLook(h.get('look'));
  // 2026-09-10 picture-side trio (see TODO.md BACKLOG 2026-09-10), each ON
  // with its own revert: geometric Beer-Lambert path, wet-sand sheen, and
  // footprint-faded foam octaves
  if (h.get('path') === '0')  uniforms.u_pathGeo.value = 0;
  if (h.get('sheen') === '0') uniforms.u_sheen.value = 0;
  if (h.get('cliff') === '0') uniforms.u_cliff.value = 0;
  if (h.get('froth') === '0') uniforms.u_froth.value = 0;
  if (h.get('foamfield') === '0') uniforms.u_foamFieldMix.value = 0;
  if (h.get('sea') === '0')   uniforms.u_sea.value = 0;
  if (h.get('buildings') === '0') buildingsLayer.setEnabled(false);
  else if (h.get('buildings') === '1') buildingsLayer.setEnabled(true);
  if (h.get('paths') === '0') pathsLayer.setEnabled(false);
  else if (h.get('paths') === '1') pathsLayer.setEnabled(true);
  if (h.get('trees') === '0') treesLayer.setEnabled(false);
  else if (h.get('trees') === '1') treesLayer.setEnabled(true);
  if (h.get('fpf') === '0')   uniforms.u_fpf.value = 0;
  if (h.has('churn')) { const g = Number.parseFloat(h.get('churn')); if (Number.isFinite(g) && g >= 0 && g <= 3) uniforms.u_churn.value = g; }
  if (h.get('fft') === '0')   uniforms.u_fft.value = 0;
  // #mirror=0 is boot-only (the world group's scale is set at module load);
  // re-read here only so evidence can say which arm this boot is.
  state.mirror = h.get('mirror') === '0' ? 0 : 1;
  // head hump experiment (2026-09-10): a foam-covered rise at the zipper head,
  // default OFF pending the cliff verdict; #hump=1 is the nominal size
  if (h.has('moundh')) { const g = Number.parseFloat(h.get('moundh')); if (Number.isFinite(g) && g >= 0 && g <= 3) uniforms.u_moundH.value = g; }
  if (h.has('frontw')) { const g = Number.parseFloat(h.get('frontw')); if (Number.isFinite(g) && g >= 0.2 && g <= 6) uniforms.u_frontW.value = g; }
  if (h.has('hump')) { const g = Number.parseFloat(h.get('hump')); if (Number.isFinite(g) && g >= 0 && g <= 3) uniforms.u_hump.value = g; }
  if (h.has('fftg')) { const g = Number.parseFloat(h.get('fftg')); if (Number.isFinite(g) && g >= 0 && g <= 6) uniforms.u_fftGain.value = g; }
  // world-collision clamp defaults ON; #noclip=1 restores x-ray debugging
  if (h.get('noclip') === '1') noclipEnabled = true;
  // section-gap masking defaults ON; #gap=0 is the pre-fix A/B (the V returns)
  if (h.get('gap') === '0') uniforms.u_gapMask.value = 0;
  // sections own the crash (SECTION_CURL_2026-09-24, both default OFF):
  // #gapfix=1 gates the pocket and the crest on the same mask; #sectioncurl=1
  // makes xi a station quantity — the steady head spills, a shutting section
  // plunges to #sectionxi (0.45..3, default 0.95)
  if (h.get('gapfix') === '0') uniforms.u_gapFix.value = 0;
  else if (GAP_FIX_BUILD) uniforms.u_gapFix.value = 1;
  if (SECTION_CURL_BUILD) uniforms.u_sectionCurl.value = 1;
  if (h.has('sectionxi')) { const g = Number.parseFloat(h.get('sectionxi')); if (Number.isFinite(g) && g >= 0.45 && g <= 3) uniforms.u_sectionXi.value = g; }
  // pocket scoop (lip-to-trough-curve review flag, default OFF): the gain of a
  // POCKET_SCOOP build, clamped to the shader's SCOOP_GAIN_MAX
  if (SCOOP_BUILD) uniforms.u_scoop.value = Math.min(Number.parseFloat(h.get('scoop')), 1.3);
  // comet-head whitewater aging defaults ON (clean-load verdict 2026-08-14);
  // #head=0 is the A/B revert
  if (h.get('head') === '0') uniforms.u_headRead.value = 0;
  // pocket-footprint size coupling defaults ON; #pock=0 is the pre-fix A/B
  if (h.get('pock') === '0') uniforms.u_pockSize.value = 0;
  // pocket->whitewater size normalization defaults ON (2026-08-19 defect fix);
  // #lipn=0 restores the size-blind lipFoam and the absolute 0.72 pocket floor
  if (h.get('lipn') === '0') uniforms.u_lipSize.value = 0;
  // per-stripe along-crest lifecycle clock (feature flag, default OFF pending
  // live verdict); #slife=1 arms it — inner re-breaking stripes gain the
  // phase-lagged copy of the zipper's along-crest age (model-glsl stripeMod)
  if (h.get('slife') === '1') uniforms.u_stripeLife.value = 1;
  // Aerated lip/curl ships with the anatomy bundle; #lip=0 restores the clean
  // glass fold. Existing #lip=1 links remain compatible with the default.
  if (h.get('lip') === '0') uniforms.u_lipAer.value = 0;
  {   // lip-facet diagnostic view (#facetdebug=1|2|3); only a FACETDEBUG build reads it
    const v = parseInt(h.get('facetdebug'), 10);
    uniforms.u_facetDebug.value = Number.isFinite(v) && v > 0 ? v : 0;
  }
  // fold-underside cull (LIP_FACETS_2026-09-24); only a FOLDCULL build reads it
  if (h.get('underside') === '0') uniforms.u_underside.value = 0;
  // The #arm pair defaults ON (the peel arm lights at the house capture
  // clocks): set-envelope anchor + metric comet tail. `arm=0` reverts both;
  // `arm=anchor` / `arm=tail` keep only the named half, for bisection.
  // Crest-clock ramp defaults ON (defect fix, 2026-08-18); #wrap=0 restores
  // the raw mod() sawtooth and its hard crest-line foam edge, bit-identical.
  if (h.get('wrap') === '0') uniforms.u_crestWrap.value = 0;
  // Wrap-ramp WIDTH (EXPERIMENT 2026-09-01, TODO "foam terminates on hard
  // straight edges in plan view"): #wrapw=<metres> (nominal at c = LAM/T, the
  // units the shipped 14 m was quoted in) or #wrapl=<fraction of LAM> (= that
  // fraction of T in seconds, so it scales with the site's period). Kept as a
  // spec, converted to seconds at the u_T sync each frame. Absent, 0, or
  // non-finite = shipped. Boot-only, like every other A/B flag here.
  wrapWidthSpec = parseWrapWidth(h.get('wrapw'), h.get('wrapl'));
  // Birth ramp (EXPERIMENT 2026-09-01): #birth=<0..1> is the deposit ramp
  // width as a fraction of LAM behind the head; #birthlead=<0..1> places that
  // fraction of the ramp AHEAD of the head (centred blend variant);
  // #birthrag=<0..1> jitters the ramp position with world noise. Absent, 0,
  // or non-finite = shipped. Boot-only, like every other A/B flag here.
  // #brow=<0..1> sharpens the cliff brow; #browtop=<m> moves the plateau the
  // remap works up to. Boot-only, like every other A/B flag here.
  const browV = parseFloat(h.get('brow'));
  if (h.has('brow') && Number.isFinite(browV) && browV > 0) {
    uniforms.u_brow.value = Math.min(browV, 1);
  }
  const browTopV = parseFloat(h.get('browtop'));
  if (h.has('browtop') && Number.isFinite(browTopV) && browTopV > 2.5) {
    uniforms.u_browPlateauM.value = browTopV;
  }
  const birthV = parseFloat(h.get('birth'));
  if (h.has('birth') && Number.isFinite(birthV) && birthV >= 0) {
    uniforms.u_birthW.value = Math.min(birthV, 1);
  }
  const birthLeadV = parseFloat(h.get('birthlead'));
  if (h.has('birthlead') && Number.isFinite(birthLeadV)) {
    uniforms.u_birthLead.value = Math.min(Math.max(birthLeadV, 0), 1);
  }
  const birthRagV = parseFloat(h.get('birthrag'));
  if (h.has('birthrag') && Number.isFinite(birthRagV)) {
    uniforms.u_birthRag.value = Math.min(Math.max(birthRagV, 0), 1);
  }
  // Set-envelope floor defaults ON (defect fix, 2026-08-18): the envelope was
  // 100% modulated and zero-floored, and the dipstick measured the render
  // drawing water FLATTER than the physical sea through the lull. #env=0
  // restores modulation depth 0.5 and the exact-zero floor, bit-identically.
  if (h.get('env') === '0') uniforms.u_setDepth.value = SET_DEPTH_LEGACY;
  const armV = h.get('arm');
  if (armV === '0') { uniforms.u_setAnchor.value = 0; uniforms.u_armRead.value = 0; }
  else if (armV === 'anchor') uniforms.u_armRead.value = 0;
  else if (armV === 'tail') uniforms.u_setAnchor.value = 0;
  // Lip overturn ships with the anatomy bundle; #curl=0 restores the old
  // translated throw/drop pair. Existing #curl=1 links remain compatible.
  if (h.get('curl') === '0') uniforms.u_curl.value = 0;
  if (h.get('classic') === '1') uniforms.u_classicWave.value = 1;
  if (h.get('descent') === '1') uniforms.u_lipDescent.value = 1;
  // #earn is the revert arm for the over-fill bend floor (default on; only
  // reachable through the curl branch, so #earn=0 is the pre-floor bend).
  if (h.get('earn') === '0') uniforms.u_earn.value = 0;
  // #sapp= takes a strength in (0, 1]; anything unparseable keeps the promoted
  // 0.22 rather than sending NaN into the S solve. #sapp=0.42 is the legacy A/B.
  if (h.has('sapp')) {
    const v = parseFloat(h.get('sapp'));
    if (Number.isFinite(v) && v > 0 && v <= 1) uniforms.u_sApp.value = v;
  }
  if (h.get('onset') === '0') uniforms.u_onset.value = 0;
  // #splash= takes a gain: 1 = the calibrated 0.90*H0 burst, higher scales it;
  // 0 is the pre-crash revert. Absence keeps the shipped gain of 1.
  if (h.has('splash')) {
    const v = parseFloat(h.get('splash'));
    if (Number.isFinite(v) && v >= 0 && v <= 3) uniforms.u_splash.value = v;
  }
  // #roller= arms the transported crash (deposit + bore-carried roller) as a
  // gain in [0, 3]; 1 is the calibrated prototype. Absence keeps 0 — the
  // shipped frame. Unparseable values keep 0 rather than sending NaN in.
  if (h.has('roller')) {
    const v = parseFloat(h.get('roller'));
    if (Number.isFinite(v) && v >= 0 && v <= 3) uniforms.u_roller.value = v;
  }
  // #crash= arms the impact plume as a gain in [0, 3]; 1 is the authored
  // prototype. Absence keeps 0 — no mesh, the shipped frame. Unparseable
  // values keep 0 rather than sending NaN in.
  if (h.has('crash')) {
    const v = parseFloat(h.get('crash'));
    if (Number.isFinite(v) && v >= 0 && v <= 3) uniforms.u_crash.value = v;
  }
  // #bore= arms the aerated wedge behind the head as a gain in [0, 3]; 1 is
  // the field-calibrated arm (BORE_2026-09-24.md). Absence keeps 0 — the
  // shipped frame. Unparseable values keep 0 rather than sending NaN in.
  if (BREAKING_BUILD) uniforms.u_bore.value = 1;
  if (h.has('bore')) {
    const v = parseFloat(h.get('bore'));
    if (Number.isFinite(v) && v >= 0 && v <= 3) uniforms.u_bore.value = v;
  }
  // #drop=legacy is a REVERT arm, not a feature flag: the re-scoped dropMag
  // ships on, and this restores the term that flattened the pocket so the two
  // silhouettes can be captured from one build.
  if (h.get('drop') === 'legacy') uniforms.u_legacyDrop.value = 1;
  // #knee: the offset bound's soft knee, metres. `0` is the REVERT arm (the
  // pre-2026-08-22 hard clamp, bit-identical); a float sweeps the knee. Values
  // at or above OFF_MAX_M remove the bound entirely and are an INSTRUMENT for
  // reading the raw offset distribution — not safe for the mesh, which is why
  // this parses as an explicit opt-in rather than defaulting anywhere near it.
  if (h.has('knee')) {
    const kn = parseFloat(h.get('knee'));
    if (Number.isFinite(kn) && kn >= 0 && kn <= 1) uniforms.u_offKnee.value = kn;
  }
  // #lamcap=0 puts the flat 20 m ceiling back, for the A/B against the
  // wave-derived S/k one. Revert arm, not a feature flag.
  if (h.get('lamcap') === '0') uniforms.u_lamCap.value = 0;
  // #amp=0 reverts to the legacy abs(h) estimate; default 1 uses carrier amplitude & smooth phase convergence.
  if (h.get('amp') === '0') uniforms.u_carrierAmp.value = 0;
  else if (h.get('amp') === '1') uniforms.u_carrierAmp.value = 1;
  // #throwlen=1 arms the cusp-length throw. Default OFF pending calibration.
  if (h.get('throwlen') === '1') uniforms.u_throwLen.value = 1;
  // #sgrow=1 lets the size signal past the sizeGate/S clamps. Default OFF.
  if (h.get('sgrow') === '1') uniforms.u_sGrow.value = 1;
  // The falling sheet ships with the bend and draws nothing when curl is off;
  // #curtain=0 is the geometry A/B. Existing #curtain=1 links remain compatible.
  if (h.get('curtain') === '0') curtainMesh.visible = false;
  // #tube=1 arms the swept breaker ribbon (a TUBE build, see TUBE_BUILD) and
  // hides the curtain it replaces. Feature flag, default OFF.
  if (h.get('tube') === '1') { uniforms.u_tube.value = 1; curtainMesh.visible = false; }
  // #tubelook=0 reverts the ribbon to the glass material so the jury can compare
  // material alone (TUBE_FRAG reads it; nothing else does). Default aerated.
  if (h.get('tubelook') === '0') uniforms.u_tubeLook.value = 0;
  if (h.get('tubelook') === '2') uniforms.u_tubeLook.value = 2;   // instrument: (u, age, inside) false colour
  if (h.get('tuberefract') === '0') uniforms.u_tubeRefract.value = 0;
  if (h.get('warp') === '0') uniforms.u_crestWarp.value = 0;
  return h.has('sim') ? parseFloat(h.get('sim')) || 0 : 0;
}

// ---------- writing the permalink back ----------
// replaceState, not `location.hash =`: a slider drag would otherwise push a
// history entry per frame and make the back button useless. replaceState also
// does NOT fire hashchange, so the listener below only ever sees a real user
// edit — no re-entrancy guard needed.
//
// Boot-only params already in the URL are preserved verbatim. Someone who
// loaded #m4=0&sim=42 to A/B something must not lose it because they nudged
// the tide; the writer owns the round-trip keys and nothing else.
let hashWriteQueued = false;

function currentHashSnapshot() {
  return {
    preset: state.preset || liveSpotKey || null,
    cam: CAM_PRESETS[camIdx]?.name.toLowerCase() || null,
    // Pacific wall time to the minute. Written whenever the clock is on; the
    // tide and month it implies are then left out, below.
    date: activeClock ? (clockLive ? 'now' : activeClock.date) : null,
    screensaver: screensaverOn ? '1' : '0',
    day: activeDayKey,
    // No month under a day (the day claims the ocean); 'card' is written
    // explicitly so reopening a card never opts into live conditions.
    month: activeDayKey ? null
      : (activeClock && activeMonthKey === activeClock.monthKey) ? null
      : (activeMonthKey || 'card'),
    // A month or a day already implies its own H0; writing h0 as well would
    // pin the size and make the named ocean unfalsifiable on reload. A typed
    // override is intentional and must survive, including three decimals.
    h0: (activeDayKey || activeMonthKey) && !explicitHeight ? null : state.H0?.toFixed(3),
    // Under the clock the tide is the date's own; pinning it as well would
    // make the date unfalsifiable on reload (same rule as h0 under a month).
    tide: (activeClock && Math.abs((state.tide || 0) - expectedClockTide()) < 5e-4) ? null
      : (state.tide ? state.tide.toFixed(3) : null),
    // A day claims the air like it claims the ocean: under a named day the
    // fog values are the day's own, and writing them as well would pin the
    // day's air and make it unfalsifiable on reload (same rule as h0 above).
    // Burn-off is a mode the reader armed, not part of the day — always written.
    fog: activeDayKey ? null
      : (Number.isFinite(state.fog) ? String(+state.fog.toFixed(2)) : null),
    bank: activeDayKey ? null
      : (Number.isFinite(state.fogBank) ? String(+state.fogBank.toFixed(2)) : null),
    burnoff: state.burnoff ? '1' : '0',
    bed: ['reef', 'plane', 'measured'][state.bedShape || 0],
    vis: String(getVis()),
    surfer: state.surfer ? '1' : '0',
    board: riderBoardMps > 0 ? String(riderBoardMps) : '0',
    look: riderLookaheadM > 0 ? String(riderLookaheadM) : '0',
    section: showSection ? '1' : '0',
    audio: isAudioEnabled() ? '1' : '0',
    speed: String(state.speed),
    controls: document.body.classList.contains('controls-disabled') ? '0' : null,
    ...waterIntentToParams(waterIntent),
  };
}

function writeHash() {
  const owned = writeHashParams(currentHashSnapshot());
  const kept = readHashParams();
  for (const k of [...kept.keys()]) if (ROUND_TRIP_KEYS.has(k)) kept.delete(k);
  const merged = [owned, kept.toString()].filter(Boolean).join('&');
  const next = `${location.pathname}${location.search}${merged ? '#' + merged : ''}`;
  if (next === location.pathname + location.search + location.hash) return;
  history.replaceState(null, '', next);
}

// Coalesce: setTide/setH0 fire on every `input` event, so a drag would
// otherwise rewrite the URL sixty times a second. A timer, NOT rAF —
// requestAnimationFrame is suspended in a hidden tab, which would strand a
// queued write until the tab came back and is the same hidden-tab rAF trap
// that faked a #cam=drone failure on two instruments (2026-08-14). Writing a
// permalink is not a rendering operation and does not belong on the frame clock.
const HASH_WRITE_DEBOUNCE_MS = 120;
function syncHash() {
  if (hashWriteQueued) return;
  hashWriteQueued = true;
  setTimeout(() => { hashWriteQueued = false; writeHash(); }, HASH_WRITE_DEBOUNCE_MS);
}

// A hand-edited URL. Round-trip-only edits re-apply live; anything naming a
// boot-only flag reloads, because applyHashParams() bakes the reef, arms audio
// and seeds the sim clock — re-running it in place would be neither cheap nor
// idempotent, and pretending otherwise is how a control surface starts lying.
addEventListener('hashchange', (e) => {
  // replaceState never fires hashchange. Back to a URL we once wrote is
  // a real navigation and must restore its settings.
  // Compare against the fragment being replaced, not just the new one — see
  // needsReloadForHash. Removing a boot-only flag must reload too.
  const prev = new URL(e.oldURL, location.href).hash;
  if (isWaterOnlyEdit(location.hash, prev)) {
    setWaterIntentFromHash(readHashParams());
    syncHash();
    return;
  }
  if (needsReloadForHash(location.hash, prev)) { location.reload(); return; }
  applyLiveParams(readSceneParams(), { instant: true });
  refreshHUD();
});

applyCam(0);
simTime = applyHashParams();
// Only the explicitly linked, embedded essay views accept a parent clock.
// Use a fixed #h0 and no month/day in their URLs: setTide otherwise re-derives
// seasonal height, which would change two variables in the tide experiment.
{
  const h = readHashParams();
  if (h.get('essay') === '1' && window.parent !== window) {
    state.paused = true;
    document.body.classList.add('essay-controlled');
    installEssayBridge({
      setTime: (t) => {
        simTime = t;
        document.body.dataset.essayTime = t.toFixed(3);
      },
      setTide,
      snapshot: () => {
        const current = sectionProfile(state, sectionX, state.tide || 0, state.bedShape || 0).crossing;
        const baseline = sectionProfile(state, sectionX, 0, state.bedShape || 0).crossing;
        return { H0: state.H0, T: state.T, tide: state.tide || 0,
          tideRange: TIDE_RANGE, mslAboveNavd88: MSL_ABOVE_NAVD88,
          crossing: current && { z: current.z, depth: current.depth },
          baseline: baseline && { z: baseline.z, depth: baseline.depth } };
      },
    });
  }
}
// Anchor the drift clock to wherever the hash put the sim, so #sim=9000 does
// not fire a burst of catch-up switches; with no static day picked, drift
// starts inside the good rotation immediately rather than 300 s from now.
driftLeg = Math.floor(Math.max(simTime, 0) / DRIFT_PERIOD_S);   // same floor as the loop
if (driftEnabled && !activeDayKey) setConditionDay(nextGoodDay(null));
refreshHUD();
hashSyncReady = true;
resize();
// The first frame waits until everything it draws has compiled (compile.js).
// Drawing straight away blocked Chrome's GPU process on Windows for longer
// than its watchdog allows, and the page stayed black.
{
  const notice = document.getElementById('compiling');
  const slow = setTimeout(() => { notice.hidden = false; }, 1500);
  const start = () => {
    clearTimeout(slow);
    notice.hidden = true;
    last = performance.now();
    frameLoopStarted = true;
    updateFoamLook();   // a look chosen while the first one was compiling
    requestAnimationFrame(frame);
  };
  bootCompiling = true;
  Promise.all([compileFor(renderer, scene, camera), foamField.compile()]).then(start, (e) => {
    console.error('background shader compile failed, drawing anyway', e);
    start();
  });
  canvas.addEventListener('webglcontextlost', () => {
    clearTimeout(slow);
    notice.textContent = 'The graphics driver stopped. Reload the page to try again.';
    notice.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => { notice.hidden = true; });
}

// headless-capture/debug hook: Playwright verification drives the free camera,
// reads rider state, and can jump the sim clock (e.g. straight to mid-ride)
// through this. Not a public API — the UI stays keyboard-led.
window.__pointbreak = {
  // instruments: the FFT wind sea (fft-sea.js) and a free-camera setter so a
  // headless capture can stand anywhere without a CAM_PRESETS entry
  fftSea,
  foamField,
  setFoamField: (on) => { uniforms.u_foamFieldMix.value = on ? 1 : 0; },
  // setView takes STAGE coordinates, like every pos()/target() closure.
  setView: (pos, target) => { camera.position.set(...toWorld(pos)); controls.target.set(...toWorld(target)); activeGlide = null; resetFlyMotion(); userOrbited = true; customSetViewActive = true; camera.up.set(0, 1, 0); syncPolarLimit(); clearOrbitMomentum(controls, { preserveDistance: true }); },
  // The stage -> world sign (see MIRROR above). `camera` below is WORLD space;
  // instruments that want the eye in stage coordinates use toStage.
  mirror: MIRROR, zSign: Z_SIGN, toWorld, toStage,
  camera, controls, state, surferGroup, sprayPoints, uniforms,
  sim: () => simTime,
  // False until the shaders have compiled and the frame loop runs. A capture
  // that only waits a fixed time can photograph the "Building the water" page.
  ready: () => frameLoopStarted,
  setSim: (t) => {
    if (Number.isFinite(t)) {
      if (t !== simTime) foamField.reset();
      simTime = t;
      povState.ready = false;
    }
  },
  riderSurfaceMode: () => riderSurfaceAuthoritative ? 'gpu' : 'legacy',
  setRiderSurfaceMode: (mode) => {
    riderSurfaceAuthoritative = mode !== 'legacy';
    povState.ready = false;
  },
  surfaceQueryStats: () => surfaceQuery.stats(),
  // the water height at the eye, and how much of it is the GPU's (0-1)
  cameraWater: () => ({ y: cameraWaterY(), gpuShare: cameraWater.gpuShare(), query: cameraQuery.stats() }),
  breakingFoamVolume,
  setBreakingFoam: (enabled) => { if (breakingFoamVolume) breakingFoamVolume.mesh.visible = !!enabled; },
  // Surface elevation along a ray, metres above still water, from the CPU twin
  // (model-js oceanH).
  //
  // DO NOT USE THIS TO JUDGE THE DRAWN SURFACE (2026-09-05, and this probe
  // already caused one wrong published finding — MEASUREMENT_LESSONS 4, an
  // instrument that scores a replica certifies the replica). model-js oceanH
  // computes `grow` as growSyn ALONE: `1 + 0.85*exp(-d/90)*reef`, the synthetic
  // pre-bathymetry stand-in with no depth limit, and it amplifies u_H0 rather
  // than Heff, so it has no sheltering either. model-glsl ocean() uses
  // `mix(growSyn, growGeo, u_depthMix)` with `growGeo = min(Hsh, gamma*dep)/Heff`
  // — so at every MAPPED spot (u_depthMix = 1) the shader and this twin sit at
  // OPPOSITE ends of that mix. Measured at Jack's card state: twin ~5.7 m crest,
  // GPU 4.09 m. The repo already calls the CPU surface "known-drift" (see the
  // POV entry in CONTROLS.md); this is the mechanism and the size of it.
  //
  // For the drawn surface use `scripts/probe_wave_shape.mjs`, whose GPU leg is
  // MODEL_GLSL verbatim bound to the live uniforms. This stays because it is
  // the twin the rider and Follow camera actually ride, so knowing what IT
  // says is worth something — just not about the picture.
  // Bed elevation along the same kind of ray, in metres about MSL. Companion
  // to surfaceRay for the LAND side: the cliff brow is the geometry that
  // decides whether a cliff camera has any near field at all.
  bedRay: (x0, z0, dx, dz, dFrom = -40, dTo = 80, step = 1) => {
    // JS twin of model-glsl browSharpen, so the probe reports the ground the
    // shader actually draws rather than the raw DEM. Without it the two
    // disagree the moment #brow is on, and the probe would quietly certify
    // the unsharpened profile.
    const wl = MSL_ABOVE_NAVD88;   // probe reports metres about MSL
    const amt = uniforms.u_brow.value;
    const top = uniforms.u_browPlateauM.value;
    const LO = 2.0;
    const sharpen = (a) => {
      if (!(amt > 0) || a <= LO || a >= Math.max(top, LO + 0.5)) return a;
      const t = (a - LO) / (Math.max(top, LO + 0.5) - LO);
      return LO + (Math.max(top, LO + 0.5) - LO) * Math.pow(t, 1 + (0.35 - 1) * Math.min(Math.max(amt, 0), 1));
    };
    const out = [];
    for (let d = dFrom; d <= dTo; d += step) {
      const raw = state.geoSpot
        ? bedElevAt(state.geoSpot, x0 + dx * d, z0 + dz * d) - wl
        : null;
      out.push([d, Number.isFinite(raw) ? sharpen(raw) : null]);
    }
    return out;
  },
  surfaceRay: (x0, z0, dx, dz, dMax = 400, step = 1) => {
    const P = modelP();
    const n = Math.max(1, Math.floor(dMax / step));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const d = i * step;
      out.push([d, oceanHJS(x0 + dx * d, z0 + dz * d, simTime, P)]);
    }
    return out;
  },
  povProbe: () => ({
    active: CAM_PRESETS[camIdx]?.name === 'POV',
    ready: povState.ready,
    authority: surferGroup.userData.surfaceAuthority || null,
    queryValid: lastRiderSurface?.valid === true,
    source: Number.isFinite(povState.sourceX)
      ? [povState.sourceX, povState.sourceZ] : null,
    frontFaceOffsetM: lastBaked && Number.isFinite(povState.sourceX)
      ? povState.sourceZ - breakZAt(povState.sourceX, lastBaked.x0, lastBaked.x1)
      : null,
    surface: povState.surface.toArray(),
    board: surferGroup.position.toArray(),
    clearance: surferGroup.userData.boardClearance ?? null,
    eye: camera.position.toArray(),
    eyeAboveSurface: camera.position.y - povState.surface.y,
    forward: povState.forward.toArray(),
    up: camera.up.toArray(),
    upTiltDeg: camera.up.angleTo(_worldUp) * 180 / Math.PI,
    cameraUnder: uniforms.u_camUnder.value > 0.5,
    query: surfaceQuery.stats(),
  }),
  day: () => activeDayKey,   // conditions-bank cursor (null = preset ocean)
  // The peel floor, read back so an audit can tell a clamped state from a
  // healthy one without parsing the HUD. null = nothing clamped.
  peelClamp: () => (activeClamp ? { ...activeClamp } : null),
  clampOn: () => clampEnabled,
  setBreakerShape: (enabled) => {
    structuralBreaker = enabled ? 1 : 0;
    uniforms.u_breakShape.value = structuralBreaker;
    refreshHUD();
  },
  // emergent-line A/B without a reload (captures; mirrors #m4=)
  setM4: (enabled) => {
    m4Enabled = Boolean(enabled);
    m4RideState.n = null; m4RideState.prevX = null;
    refreshHUD();
  },
  m4Ride: () => m4Ride,
  // perf A/B: set huge to disable the land-vertex skip, 6.0 to restore
  setLandSkip: (m) => { uniforms.u_landSkipM.value = m; },
  setFidelityLook: (look) => { uniforms.u_fidelityLook.value = parseFidelityLook(look); },
  waterDetail: () => {
    const active = effectiveWaterIntent();
    const requested = resolveWaterIntent(active);
    return { intent: active, userIntent: waterIntent,
      auto: !waterExplicit && activeDayKey === 'live' && Boolean(liveAutoWaterIntent),
      label: waterIntentLabel(active), requested, original: isOriginalWater(requested),
      activeCrest: requestedCrest, activeFoam: uniforms.u_froth.value ? requested.foam : 0,
      foamRelief: uniforms.uFoamRoll.value.x, calibration: 'crest-v1-foam-v1' };
  },
  liveWeather: () => ({
    swell: liveObs,
    wind: liveWindObs,
    waterLevel: liveWaterObs,
    activeWind,
    waterClamp: activeLiveWaterClamp(),
    forcing: activeForcing,
  }),
  setCurl: (on) => { uniforms.u_curl.value = on ? 1 : 0; },
  // Birth ramp, for in-session A/B (MEASUREMENT_LESSONS 2): width fraction of
  // LAM, lead fraction, rag amplitude. Non-finite / negative inputs are ignored.
  setBirth: (w = 0, lead = 0, rag = 0) => {
    if (Number.isFinite(w) && w >= 0) uniforms.u_birthW.value = Math.min(w, 1);
    if (Number.isFinite(lead) && lead >= 0) uniforms.u_birthLead.value = Math.min(lead, 1);
    if (Number.isFinite(rag) && rag >= 0) uniforms.u_birthRag.value = Math.min(rag, 1);
  },
  birth: () => ({ w: uniforms.u_birthW.value, lead: uniforms.u_birthLead.value,
                  rag: uniforms.u_birthRag.value }),
  // Crest-clock wrap ramp as the shader sees it: on/off and the width in
  // seconds (0 = the CREST_WRAP_S path), plus that width in metres at c = LAM/T.
  wrap: () => ({ on: uniforms.u_crestWrap.value, s: uniforms.u_wrapS.value,
                 m: uniforms.u_wrapS.value > 0 ? uniforms.u_wrapS.value * LAM / state.T
                                                : 2.4 * LAM / state.T }),
  setLegacyDrop: (on) => { uniforms.u_legacyDrop.value = on ? 1 : 0; },
  // Offset-bound knee in metres, for sweeps and for the raw-distribution read
  // (>= OFF_MAX_M = 20 removes the bound; instrument only). 0 = hard clamp.
  setOffKnee: (f) => { if (Number.isFinite(f) && f >= 0 && f <= 1) uniforms.u_offKnee.value = f; },
  offKnee: () => uniforms.u_offKnee.value,
  setLamCap: (on) => { uniforms.u_lamCap.value = on ? 1 : 0; },
  setCarrierAmp: (on) => { uniforms.u_carrierAmp.value = on ? 1 : 0; },
  setSScale: (v) => { if (Number.isFinite(v) && v > 0) uniforms.u_sScale.value = v; },
  setThrowLen: (on) => { uniforms.u_throwLen.value = on ? 1 : 0; },
  setCurtain: (on) => { curtainMesh.visible = !!on; },
  // Swept breaker ribbon (mirrors #tube=). Only a TUBE build has the mesh and
  // reads u_tube; elsewhere this only flips the curtain back.
  setTube: (on) => {
    uniforms.u_tube.value = on ? 1 : 0;
    if (tubeMesh) tubeMesh.visible = !!on;
    curtainMesh.visible = !on;
  },
  tube: () => uniforms.u_tube.value,
  // Ribbon material A/B (mirrors #tubelook=): 1 aerated, 0 glass.
  setTubeLook: (v) => { uniforms.u_tubeLook.value = v === 2 ? 2 : (v ? 1 : 0); },
  tubeLook: () => uniforms.u_tubeLook.value,
  tubeBuild: TUBE_BUILD,
  // Instrument: the cusp cap the grid takes under the ribbon (probe sweep).
  setTubeS: (v) => { if (Number.isFinite(v) && v > 0 && v <= 1) uniforms.u_tubeS.value = v; },
  // Transported-crash gain (mirrors #roller=); 0 = the shipped frame.
  setRoller: (g) => { if (Number.isFinite(g) && g >= 0 && g <= 3) uniforms.u_roller.value = g; },
  roller: () => uniforms.u_roller.value,
  // Impact-plume gain (mirrors #crash=); 0 = the shipped frame. Builds the
  // plume mesh on first use so a plain boot can A/B it live.
  setCrash: (g) => {
    if (!(Number.isFinite(g) && g >= 0 && g <= 3)) return;
    if (g > 0) ensurePlumeMesh();
    uniforms.u_crash.value = g;
  },
  crash: () => uniforms.u_crash.value,
  // Aerated-wedge gain (mirrors #bore=); 0 = the shipped frame. Only a BORE build reads it.
  setBore: (g) => { if (Number.isFinite(g) && g >= 0 && g <= 3) uniforms.u_bore.value = g; },
  bore: () => uniforms.u_bore.value,
  boreBuild: BORE_BUILD,
  breakingBuild: BREAKING_BUILD,
  // Pocket-scoop gain (mirrors #scoop=); 0 = no slide. Only a #scoop build reads it.
  setScoop: (g) => { if (Number.isFinite(g) && g >= 0 && g <= 1.3) uniforms.u_scoop.value = g; },
  scoop: () => uniforms.u_scoop.value,
  scoopBuild: SCOOP_BUILD,
  setSGrow: (on) => { uniforms.u_sGrow.value = on ? 1 : 0; },
  // Instrument. Leaves the mesh unbounded — read numbers with it, never ship it.
  setOffUnbound: (on) => { uniforms.u_offUnbound.value = on ? 1 : 0; },
  // ---- curlProbe: the displaced surface, as numbers ----
  // Reads back surfacePos() for a shore-normal transect at world x, sampling
  // the SOURCE coordinate z0 uniformly and returning the DISPLACED (x, y, z).
  // That is the only way to answer "does it overhang": an overhang is a fold
  // in the map z0 -> z, so the source parameter has to be visible.
  //
  // It runs the SHIPPED shader chunk (SURFACE_PRELUDE + SURFACE_GLSL, the same
  // text GRID_VERT compiles) as a fragment pass over a float target, sharing
  // this page's uniform objects — bed textures, tide, refraction bake and all.
  // A JS re-derivation would be a second model of the same quantity, which is
  // the mistake MEASUREMENT_LESSONS 4 is about.
  curlProbe: (x = 0, z0 = -60, z1 = 60, n = 1024) => {
    if (!Number.isFinite(x) || !(n > 1)) return null;
    if (!curlProbeRT || curlProbeRT.width !== n) {
      curlProbeRT?.dispose();
      // Three rows: row 0 is the geometry (y, z, land, curl), row 1 the model
      // bookkeeping at the same source point (pocket, brk, foam, aer). The
      // second row is what tells a null apart from a miss — "no overturn here"
      // and "the pocket is not here" are different findings.
      // Row 2 is the CEILING the crest is allowed to reach (crestCeilM, the
      // depth-limited height, shared with the #curl bend), the depth it was
      // computed from, and the shipped break line at this station. Without the
      // ceiling "the pocket crest is 5 m" has no denominator: a crest can only
      // be judged short against what the water can carry.
      //
      // THE CEILING IS GATED ON u_depthMix (2026-08-19). With no measured bed
      // bound, `u_bed` is bed.js's 1x1 all-zeros EMPTY_BED, so bedTexel decodes
      // unit = 0 and bedElevM returns u_bedElev.x — the LOW EDGE OF THE RGBA8
      // QUANTIZATION WINDOW (-30 m NAVD88), a storage constant, at every
      // station. modelDepthM is then a flat 30.91 m stage-wide, gamma*h = 24.1 m
      // never binds, and crestCeilM collapses to 0.8*VIS*H0*Ks(30.9 m) =
      // 1.878*H0 — a rescaled swell height wearing a depth limit's name. The
      // wave drawn over it came from ocean()'s `growSyn` branch, which contains
      // no depth at all, so crest/ceiling there divides two unrelated numbers.
      // Emitting -1 and mapping it to `ceil: null` is the same honesty the
      // pixel corridor already practises at Privates: n/a, not a wrong number.
      // `depth` stays raw (it is what the shader computes, and it is the
      // evidence); `bedBacked` tells a consumer which regime it is reading.
      // The shader term itself is untouched — this is the instrument channel.
      // Row 3 (2026-09-01) is the TRANSPORTED CRASH at the same source point:
      // impactSourceAt() = (deposit, roller, roller centre z, seconds since
      // impact) — the field scripts/measure_crash_transport.mjs tracks. All
      // zero when #roller is off, so the row costs the reader nothing to ignore.
      // Row 4 is what DECIDES whether a crash exists at the station, so the rig
      // can tell "no event" apart from "no station": the lifecycle's impact gain
      // at its peak, the section mask, the reef window, and the far fade — the
      // last three being the factors CURTAIN_VERT multiplies into its own gate.
      // Row 5 (2026-09-24) is the SECTION-CURL instrument: the effective xi at
      // the station (xiAt), its plunge weight, the section-shut weight and the
      // raw section noise breakLine reads. Under the default they read u_xi,
      // smoothstep(0.45, 1.25, u_xi), 0 (never evaluated by the picture) and
      // the noise — so the row certifies the byte-identical claim as numbers.
      curlProbeRT = new THREE.WebGLRenderTarget(n, 6, {
        type: THREE.FloatType, minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter, depthBuffer: false,
      });
    }
    if (!curlProbeMat) {
      curlProbeMat = new THREE.ShaderMaterial({
        uniforms: Object.assign({ u_probe: { value: new THREE.Vector4() } }, uniforms),
        // The instrument always compiles the roller symbols so row 3 exists;
        // with u_roller = 0 the row reads zero. The SHIPPED grid material only
        // defines ROLLER when the page booted with #roller (see ROLLER_BUILD).
        defines: { ROLLER: 1 },
        vertexShader: 'void main(){ gl_Position = vec4(position.xy*2.0, 0.0, 1.0); }',
        fragmentShader: `${SURFACE_PRELUDE}\n${SURFACE_GLSL}\n` +
          'uniform vec4 u_probe;   // x, z0, z1, n\n' +
          'void main(){\n' +
          '  float i = floor(gl_FragCoord.x);\n' +
          '  float zz = mix(u_probe.y, u_probe.z, i/max(u_probe.w - 1.0, 1.0));\n' +
          '  float f, p, b, c, l, a, k;\n' +
          '  vec2 xz = vec2(u_probe.x, zz);\n' +
          '  vec3 P = surfacePos(xz, u_time, f, p, b, c, l, a, k);\n' +
          '  if (gl_FragCoord.y < 1.0)      gl_FragColor = vec4(P.y, P.z, l, k);\n' +
          '  else if (gl_FragCoord.y < 2.0) gl_FragColor = vec4(p, b, f, a);\n' +
          '  else if (gl_FragCoord.y < 3.0) gl_FragColor = vec4(u_depthMix > 0.5 ? crestCeilM(xz) : -1.0,\n' +
          '                           modelDepthM(xz), c, breakLine(xz.x));\n' +
          '  else if (gl_FragCoord.y < 4.0) gl_FragColor = impactSourceAt(xz, u_time);\n' +
          '  else if (gl_FragCoord.y < 5.0) gl_FragColor = vec4(breakerImpactPeakAtX(xz.x, u_time), breakMask(xz.x),\n' +
          '                           reefWindow(xz.x), farFadeAt(xz));\n' +
          '  else gl_FragColor = vec4(xiAt(xz.x), plungeAt(xz.x), sectionShut(xz.x), sectionNoise(xz.x));\n' +
          '}',
      });
      // A TUBE build's instrument reads the tube-arm grid (the handover in
      // choppyPos), or the probe would certify a surface the page is not drawing.
      if (TUBE_BUILD) curlProbeMat.defines.TUBE = 1;
      if (BORE_BUILD) curlProbeMat.defines.BORE = 1;   // reads the wedge-arm surface
      Object.assign(curlProbeMat.defines, SECTION_DEFINES);   // the instrument reads the booted surface
      curlProbeQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), curlProbeMat);
      curlProbeScene = new THREE.Scene().add(curlProbeQuad);
      curlProbeCam = new THREE.Camera();
    }
    curlProbeMat.uniforms.u_probe.value.set(x, z0, z1, n);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(curlProbeRT);
    renderer.render(curlProbeScene, curlProbeCam);
    const buf = new Float32Array(n * 6 * 4);
    renderer.readRenderTargetPixels(curlProbeRT, 0, 0, n, 6, buf);
    renderer.setRenderTarget(prev);
    const out = [];
    for (let i = 0; i < n; i++) {
      const g = i * 4, m = (n + i) * 4, c = (2 * n + i) * 4, r = (3 * n + i) * 4, q = (4 * n + i) * 4, sx = (5 * n + i) * 4;
      out.push({ z0: z0 + (z1 - z0) * i / (n - 1), y: buf[g],
                 z: buf[g + 1], land: buf[g + 2], curl: buf[g + 3],
                 pocket: buf[m], brk: buf[m + 1], foam: buf[m + 2], aer: buf[m + 3],
                 ceil: buf[c] < 0 ? null : buf[c], bedBacked: buf[c] >= 0,
                 depth: buf[c + 1], crest: buf[c + 2], bLine: buf[c + 3],
                 deposit: buf[r], roller: buf[r + 1], rollerZ: buf[r + 2], rollerTau: buf[r + 3],
                 impactPeak: buf[q], breakMask: buf[q + 1], reefWin: buf[q + 2], farFade: buf[q + 3],
                 xiEff: buf[sx], plunge: buf[sx + 1], sectionShut: buf[sx + 2], sectionNoise: buf[sx + 3] });
    }
    return out;
  },
  // Where does a crest FIRST meet the break line? m4RideSolve takes the takeoff
  // as argmin S over the stage. When that minimum is INTERIOR, crests satisfy
  // the criterion in both directions from it and the peak splits into a left
  // and a right — an A-frame, arrived at geometrically without u_aframe ever
  // being set. This reports where the minimum sits so "one spot has a corner"
  // can be told apart from "the bake does this everywhere".
  // The baked line itself plus its derived alpha, for headless measurement.
  // Foam is a weak instrument; the LINE is the claim (audit 2026-08-11).
  // Camera-aim instrument (read-only): where the active camera is actually
  // looking vs the baked line's raw action centroid. `errDeg` is the angle
  // between the camera's forward direction and the eye->centroid direction —
  // the acceptance number for the baked-line aim (TODO Track 2). Present
  // regardless of #aim so before/after runs use the SAME instrument.
  aimProbe: () => {
    const raw = bakedAimCentroid();
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    let errDeg = null;
    if (raw) {
      const to = new THREE.Vector3(raw.x, 0, raw.z * Z_SIGN).sub(camera.position).normalize();
      errDeg = Math.acos(Math.min(Math.max(fwd.dot(to), -1), 1)) * 180 / Math.PI;
    }
    return {
      enabled: aimEnabled, ok: aimState.ok,
      aim: aimState.ok ? { x: aimState.x, z: aimState.z } : null,
      raw, errDeg,
      // The Cover aim: raw twin point on the drawn line (bakedCoverAim) and the
      // smoothed point the shot is actually parked off.
      coverAim: bakedCoverAim(),
      coverSmoothed: aimState.ok ? { x: aimState.cx, z: aimState.cz } : null,
      cam: CAM_PRESETS[camIdx].name,
      camPos: camera.position.toArray(),          // world
      camPosStage: toStage(camera.position.toArray()),
      target: controls.target.toArray(),
    };
  },
  lineProbe: (step = 5) => {
    if (!lastBaked) return null;
    const out = [];
    for (let x = lastBaked.x0; x <= lastBaked.x1; x += step)
      out.push({ x, z: breakZAt(x, lastBaked.x0, lastBaked.x1),
                 a: derivedAlphaDeg(x, lastBaked.x0, lastBaked.x1),
                 gap: breakGapAt(x, lastBaked.x0, lastBaked.x1) });
    return out;
  },
  // How far does the drawn break line sit from the fitted wedge crest it is
  // supposed to be the break of? This is the ROOT DEFECT as a single number:
  // if the reef owned the line these would track, and any declaration phrased
  // as "the line lies within X of the crest" has something to select among.
  // zc(x) = zRef + tan(beta)*(x - REEF_ANCHOR_X), REEF_ANCHOR_X = 24 (bed.js).
  crestOffset: (step = 4) => {
    if (!lastBaked) return null;
    const fit = (state.bedShape || 0) === 0 ? reefFitFor(state.geoSpot) : null;
    if (!fit) return null;
    const P = modelP();
    const lo = (P.stageStart ?? -110) + 10, hi = (P.stageEnd ?? 290) - 10;
    const tanB = Math.tan(fit.betaDeg * Math.PI / 180);
    const d = [];
    for (let x = lo; x <= hi; x += step)
      d.push(Math.abs(breakZAt(x, lastBaked.x0, lastBaked.x1) - (fit.zRef + tanB * (x - 24))));
    if (!d.length) return null;
    const s = [...d].sort((a, b) => a - b);
    return { median: s[Math.floor(s.length / 2)], min: s[0], max: s[s.length - 1] };
  },
  // The reef shape the bake ACTUALLY used — so a sweep can prove the knob is
  // live rather than inferring it from a number that did not move.
  reefShape: () => getReefShape(),
  // the onset-merge threshold the bake ACTUALLY used, so a sweep can prove the
  // knob is live rather than inferring it from a number that did not move
  // (the `#nose=1` unwired trap, WEB_THREE_SPEC "The anchor band, falsified")
  onsetMerge: () => getOnsetMerge(),
  // The break criterion's CANDIDATE SET, before branch-following picks among
  // it (bed.js breakCandidates). Read-only diagnostic for the low-H0 branch
  // flips: the baked line shows THAT the line jumped, this shows whether the
  // crossings themselves changed (physics) or only which one was taken
  // (selection / anchor). Same opts the frame loop bakes with, so the two
  // always describe the same line.
  crossProbe: (stride = 4) => breakCandidates(state.geoSpot, [-STAGE_W / 2, STAGE_W / 2],
    { H0: state.H0, T: state.T, tide: state.tide || 0, bedShape: state.bedShape || 0 }, stride),
  // The break criterion's EXCESS PROFILE at one station (bed.js
  // breakExcessProfile), plus the depth of each negative dip between onsets.
  // The candidate list is onsets only, so it cannot say whether two branches
  // are separated by a real un-breaking or by a marginal wobble.
  excessProbe: (x = 0) => breakExcessProfile(state.geoSpot, x,
    { H0: state.H0, T: state.T, tide: state.tide || 0, bedShape: state.bedShape || 0 }),
  // The M5 clamp invariants (0 deepened / 0 above the -0.5 m ceiling / 0 dry
  // posts touched / shoreline shift 0) plus the fit residual and checksum.
  // Exposed so a reef-shape sweep can prove it has not bought peel angle by
  // breaking the guarantees that let the wedge into the bed in the first place.
  reefAudit: () => reefAudit(state.geoSpot),
  buildings: () => buildingsLayer.getStats(),
  setBuildings: (on) => { buildingsLayer.setEnabled(!!on); },
  paths: () => pathsLayer.getStats(),
  setPaths: (on) => { pathsLayer.setEnabled(!!on); },
  trees: () => treesLayer.getStats(),
  setTrees: (on) => { treesLayer.setEnabled(!!on); },
  // Stage-median derived alpha — the ACCEPTANCE instrument since 2026-08-13.
  // The x = 0 readout samples the same neighbourhood the reef fit is tuned at
  // (bed.js reefFitFor, xs = [-16, -8, 0, 8, 16]), so it certifies the fit
  // rather than the wave: measured, alpha in the fit window hits target on all
  // six spots while the stage median is 11 deg at Sharks and ~17 at Second Peak
  // against 66/58 targets. It also overstates the H0 swing 4-8x and at Second
  // Peak moves OPPOSITE to the line it samples. Restricted to the stage on
  // purpose — the bake spans ~600 m and its flat flanks make a whole-bake
  // median true and vacuous (MEASUREMENT_LESSONS 8c).
  // See WEB_THREE_SPEC "Where the peel actually lives".
  stageAlpha: (step = 2) => {
    if (!lastBaked) return null;
    const P = modelP();
    const lo = (P.stageStart ?? -110) + 10, hi = (P.stageEnd ?? 290) - 10;
    const xs = [], as = [], zs = [];
    for (let x = lo; x <= hi; x += step) {
      xs.push(x);
      zs.push(breakZAt(x, lastBaked.x0, lastBaked.x1));
      as.push(derivedAlphaDeg(x, lastBaked.x0, lastBaked.x1));
    }
    if (!as.length) return null;
    // LIMITER-PINNED stations: the line is riding bakeBreakLine's
    // SLEW_M_PER_M = 3.0 clamp (a branch teleport turned into a ramp), so
    // derivedAlphaDeg there measures the limiter, not a wave — it reads
    // 67-71 deg on every spot, above the local refraction ceiling. Threshold
    // and backward-difference stencil mirror measure_alpha_regimes.mjs
    // (SLEW_PINNED = 2.9). `median` stays all-stations for continuity with
    // recorded ensemble/reef-shape sweeps; medianClean is the honest number.
    const pinned = xs.map((x, i) =>
      i > 0 && Math.abs((zs[i] - zs[i - 1]) / (xs[i] - xs[i - 1])) >= GAP_SLOPE);
    const med = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
    const clean = as.filter((_, i) => !pinned[i]);
    const inFit = as.filter((_, i) => Math.abs(xs[i]) <= 16 && !pinned[i]);
    const outFit = as.filter((_, i) => Math.abs(xs[i]) > 16 && !pinned[i]);
    return {
      stageLo: lo, stageHi: hi,
      median: med(as),
      medianClean: clean.length ? med(clean) : null,
      pinnedN: pinned.filter(Boolean).length,
      stations: as.length,
      inFit: inFit.length ? med(inFit) : null,
      outFit: outFit.length ? med(outFit) : null,
    };
  },
  takeoffProfile: (step = 1) => {
    if (!lastBaked) return null;
    const P = modelP();
    const xLo = (P.stageStart ?? -110) + 10, xHi = (P.stageEnd ?? 290) - 10;
    const S = (x) => rayPhase(x, breakZAt(x, lastBaked.x0, lastBaked.x1), P);
    const xs = [], ss = [];
    for (let x = xLo; x <= xHi; x += step) { xs.push(x); ss.push(S(x)); }
    let iMin = 0;
    for (let i = 1; i < ss.length; i++) if (ss[i] < ss[iMin]) iMin = i;
    // Depth of the left branch in radians: how far S climbs going UP-point from
    // the takeoff. Below 2*pi no whole crest fits on that side, so there is no
    // left to ride however interior the minimum looks.
    const leftRise = ss[0] - ss[iMin];
    const rightRise = ss[ss.length - 1] - ss[iMin];
    return {
      xLo, xHi, takeoffX: xs[iMin],
      frac: (xs[iMin] - xLo) / Math.max(xHi - xLo, 1e-6),
      leftRise, rightRise,
      leftCrests: leftRise / (2 * Math.PI), rightCrests: rightRise / (2 * Math.PI),
    };
  },
  // shoaling-wavelength A/B without a reload (mirrors #psi=)
  setPsi: (enabled) => {
    psiEnabled = Boolean(enabled);
    m4RideState.n = null; m4RideState.prevX = null;
    refreshHUD();
  },
  psi: () => psiEnabled,
  // M6 part 3 acceptance metric, and M4's before it: the face height under the
  // rider as a fraction of the best crest available at his own station. A ride
  // that has drifted off the wave reads low here even though its (x, z) looks
  // reasonable, which is exactly the failure Psi could have introduced.
  //
  // Computed through the same JS twin that places the rider, so a psi/no-psi
  // A/B compares like with like — and the twin now follows P.phaseFn, so the
  // "best crest" it scans is the one the GPU is actually drawing.
  // Returns null while waiting between crests: there is no ride to score.
  rideMetric: () => {
    const r = m4Ride;
    if (!r || r.waiting) return null;
    const P = modelP();
    const faceH = oceanHJS(r.x, r.z, simTime, P);
    let bestH = -Infinity, bestZ = null;
    for (let z = -280; z <= 300; z += 1) {
      const h = oceanHJS(r.x, z, simTime, P);
      if (h > bestH) { bestH = h; bestZ = z; }
    }
    return {
      t: simTime, x: r.x, z: r.z, faceH, bestH, bestZ,
      ratio: bestH > 1e-3 ? faceH / bestH : null,
    };
  },
};
