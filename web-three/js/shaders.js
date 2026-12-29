// web-three shaders — displaced-grid renderer over the SAME model GLSL as
// web/ (spliced from shared/model-glsl.js; MODEL.md is the source of truth).
// Written GLSL1-style (varying / gl_FragColor) on purpose: three.js
// ShaderMaterial prefixes translate those for WebGL2, so the shared chunk
// stays version-agnostic and identical between renderers.
//
// M1 is the shading pass (WEB_THREE_SPEC.md "Shading", ranked by visual ROI):
//   1. detail spectrum (fbm ripple in the normal field, two drift directions)
//   2. Schlick fresnel + sun glitter + procedural marine-layer sky reflection
//   3. subsurface transmission through thin backlit crests
//   4. foam IN the surface (rough normals, lit albedo, kills fresnel locally)
//   5. aerial perspective (fog matched to the sky dome; far skirt, no seam)
// M2 is horizontal choppy displacement (spec "Displacement") — the reason
// web-three exists: grid points slide toward the crests (Tessendorf choppy),
// past the cusp limit at the pocket when xi plunges, so the lip pitches and
// folds. Normals come from finite differences on the DISPLACED positions.
// The model itself is untouched — everything here is renderer-side geometry
// and texture. Breaker anatomy adds one canonical lifecycle shared with
// model-glsl: the grid shapes the face/lip/impact mound, while a sparse point
// pass gives only the impact its airy volume.

import { FOAM_ROLLS } from './foam-rolls.js';
import { MODEL_GLSL } from '../../shared/model-glsl.js';
import { BREAKER_PROFILE_GLSL } from '../../shared/breaker-profile-glsl.js';
import { WHITEWATER_MATERIAL_GLSL } from './whitewater-material.js';
import { GERSTNER_SEA_GLSL } from './gerstner-sea.js';

// Varyings the spec names: world pos, displaced normal, foam, pocket, crest,
// brk — plus the boil slick (recomputed in the vertex stage; ocean() keeps it
// internal) so the fragment can damp ripple detail over the glassy dome.
const VARYINGS = `
varying vec3  vWorldPos;
// The undisplaced model coordinate this water vertex came from. Tessendorf
// displacement is a Lagrangian map: breaker state and foam history travel with
// the source water, while lighting and deliberately Eulerian surface detail are
// evaluated at vWorldPos. Keeping both coordinates explicit prevents the
// fragment stage from silently asking a displaced vertex about another wave.
varying vec2  vSourceXZ;
varying vec3  vNormal;
varying float vFoam;
varying float vPocket;
varying float vCrest;
varying float vBrk;
varying float vLand;   // 1 where the seabed surfaced above the water
varying float vDepth;  // still-water depth at this point, m (99 = no bathymetry)
varying float vBoil;
varying float vAerLip; // aerated-lip mask, keyed to the fold geometry (#lip=1)
// The angle this vertex's crest band was rotated through by #curl, in turns
// (phi/PI, so 0.5 = the lip is horizontal and 1.0 = it has come right over).
// Written by the vertex stage; geometry owns the throw, the foam path owns the
// whitening, and this varying is the one number that crosses between them.
// WIRED 2026-08-18: it is now the aeration CURTAIN KEY whenever #curl is on
// (choppyPos, lipKey). Before that the two flags contradicted each other —
// vAerLip keyed off throwMag, which #curl computes and then does not apply, so
// "#curl=1&lip=1" painted a curtain where no lip existed. The fragment stage
// still reads only vAerLip; this stays available for shading that wants the
// raw overturn angle rather than the aeration mask derived from it.
varying float vCurl;
`;

// ---------- detail spectrum (renderer-side; the model stays in model-glsl) ----------
// Requires MODEL_GLSL spliced first (uses vnoise2, LAM, u_T, u_chop).
// DETAIL_OCTAVES is the single perf knob — per spec, the first thing to drop
// under load. 4 octaves from ~6 m down to ~0.6 m wavelength.
export const DETAIL_GLSL = `
#define DETAIL_OCTAVES 4

float detailH(vec2 p, float t){
  // two drift directions: odd octaves ride an oblique wind sea, even octaves
  // follow the swell (+z shoreward) slower than the carrier so the texture
  // visibly lags the crests instead of freezing onto them. Speeds are in
  // m/s of simulation time — rate independence lives in the JS clock.
  vec2 swell = vec2(0.0, 1.0) * (0.25 * LAM / u_T) * t;
  vec2 wind  = vec2(0.916, -0.402) * 1.15 * t;
  float a = 0.5, f = 0.16, sum = 0.0;
  for (int i = 0; i < DETAIL_OCTAVES; i++) {
    vec2 drift = mod(float(i), 2.0) < 0.5 ? swell : wind;
    sum += a * (vnoise2((p - drift) * f) - 0.5);
    a *= 0.55; f *= 2.15;
  }
  return sum;
}

// central finite difference; e sits below the finest octave (~0.6 m) so the
// gradient sees every band. Fragment-stage only cost — no geometry involved.
vec2 detailGrad(vec2 p, float t){
  float e = 0.15;
  return vec2(
    detailH(p + vec2(e, 0.0), t) - detailH(p - vec2(e, 0.0), t),
    detailH(p + vec2(0.0, e), t) - detailH(p - vec2(0.0, e), t)) / (2.0 * e);
}

// ---- FFT wind sea (2026-09-10, #fft=0 reverts) ----
// Two JONSWAP cascades from fft-sea.js, read as slope (xy) and height (z) in
// metres. Tiles are in the WIND frame: the spectrum is seeded along +x and the
// world xz is rotated into that frame here, using the same oblique wind DETAIL
// drifts on, so the two paths describe the same sea from the same quarter.
// Slope textures are mipmapped, so sampling at distance averages toward the
// mean normal by itself — the FFT path does not apply detailVis.
uniform float u_capNear;    // whitecap coverage (fraction of the surface) at the break line
uniform float u_capFar;     // and in open water; 0 = no whitecaps and the block is skipped
uniform float u_fft;
uniform float u_fftGain;    // slope gain on the FFT path (#fftg=, default 2.0); a look knob, not a measurement
uniform sampler2D u_fftSlope0, u_fftSlope1;
// Downwind, a unit vector in stage xz. A uniform since 2026-12-10 so the
// clock's wind can turn the wind sea (wind.js); clock off, main.js holds it
// at the authored (0.916, -0.402).
uniform vec2 u_windDir;
#define FFT_WIND u_windDir
const float FFT_LEN0 = 211.0, FFT_LEN1 = 27.3;
// 32-bit integer lattice hash + gust & warp fields (backported from mavericks/src/water.js).
// Breaks up periodic 211 m / 27.3 m FFT tiling across the open sea into 40-120 m wind-gust patches.
float seaHash(vec2 p){
  uvec2 q = uvec2(ivec2(floor(p)));
  uint h = (q.x * 0x9e3779b1u) ^ (q.y * 0x85ebca77u);
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  return float((h ^ (h >> 16u)) >> 8u) / 16777216.0;
}
float seaNoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), u.x),
    mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float seaGust(vec2 p, float t){
  vec2 d = p - FFT_WIND * 2.5 * t;
  float n = (seaNoise(d / 70.0) + 0.5 * seaNoise(d / 26.0 + vec2(5.2, 1.3))) / 1.5;
  return 0.35 + 1.20 * smoothstep(0.2, 0.8, n);
}
vec2 seaWarpVec(vec2 p){
  float wx = seaNoise(p / 38.0 + vec2(3.1, 7.7)) - 0.5;
  float wz = seaNoise(p / 38.0 + vec2(11.4, 5.2)) - 0.5;
  return vec2(wx, wz);
}
vec2 fftWindCoords(vec2 p){ return vec2(dot(p, FFT_WIND), dot(p, vec2(-FFT_WIND.y, FFT_WIND.x))); }
vec2 fftTurn(vec2 v){ return FFT_WIND*v.x + vec2(-FFT_WIND.y, FFT_WIND.x)*v.y; }
vec2 fftSlopeDamped(vec2 p, float kelpM){
  vec2 warp = seaWarpVec(p);
  vec2 w0 = fftWindCoords(p + warp * 28.0) / FFT_LEN0;
  vec2 w1 = fftWindCoords(p + warp * 6.5 + vec2(7.3, 13.1)) / FFT_LEN1;
  float gust = seaGust(p, u_time);
  vec2 s0 = texture2D(u_fftSlope0, w0).xy * (0.55 + 0.45 * gust) * (1.0 - 0.68 * kelpM);
  vec2 s1 = texture2D(u_fftSlope1, w1).xy * gust * (1.0 - 0.92 * kelpM);
  return fftTurn(s0 + s1);
}
vec2 fftSlope(vec2 p){
  return fftSlopeDamped(p, 0.0);
}
float fftHeightDamped(vec2 p, float kelpM){
  vec2 warp = seaWarpVec(p);
  vec2 w0 = fftWindCoords(p + warp * 28.0) / FFT_LEN0;
  vec2 w1 = fftWindCoords(p + warp * 6.5 + vec2(7.3, 13.1)) / FFT_LEN1;
  float gust = seaGust(p, u_time);
  float h0 = texture2D(u_fftSlope0, w0).z * (0.55 + 0.45 * gust) * (1.0 - 0.68 * kelpM);
  float h1 = texture2D(u_fftSlope1, w1).z * gust * (1.0 - 0.92 * kelpM);
  return h0 + h1;
}
float fftHeight(vec2 p){
  return fftHeightDamped(p, 0.0);
}
`;

// ---------- kelp canopy ----------
// VISUAL_GROUND_TRUTH.md item 5 names kelp as a water-level cue and it was
// entirely absent; worse, the polarity was INVERTED. The bottom-showing-through
// term below paints the shallow reef tongue bright sandy-teal, while the NAIP
// ortho (references/sat_usgs_z16_pleasurepoint.jpg, USGS/NAIP, public domain)
// shows the reef at Pleasure Point as a near-black olive WEDGE running seaward
// from the point. Inverted value polarity is an instant-fake tell at thumbnail
// size, so this is the shading fix, not decoration.
//
// TUNED AGAINST THE ORTHO, not invented. Patch means sampled off that image:
// canopy core RGB (42, 56, 63) against adjacent open water (126, 150, 149) —
// a per-channel ratio of (0.34, 0.37, 0.42), i.e. the canopy sits at roughly
// four tenths of open water and kills red hardest, so it reads cold and dark
// rather than merely dimmer. That RATIO is the acceptance target for the
// colour code in GRID_FRAG; the constants there were solved to hit it.
//
// WHERE it grows. DEPTH is the only gate, and that is a deliberate choice made
// against two rejected alternatives, both measured first with a debug pass that
// wrote the candidate gates to RGB (kelpdbg/drone_secondpeak.png, session
// scratchpad):
//   * reefWindow(x) — REJECTED. It is the authored finite-reef ENVELOPE around
//     one surf node, not the reef's footprint: on Second Peak its plateau plus
//     feathers span ~150 m of a ~600 m-wide drone frame, so gating on it
//     confined the whole canopy to a vertical strip about a quarter of the
//     frame wide. The mudstone platform at Pleasure Point runs the length of
//     the point; the surf node is a feature ON it, not its extent.
//   * breakLine(x) as the scour edge — REJECTED. Physically it is the right
//     rule (holdfasts do not survive the breaking zone) but the break line is
//     currently DEM noise (the ROOT DEFECT), and in the debug pass it sat ~90 m
//     seaward of the visible whitewater. Hanging a hard, high-contrast shading
//     boundary on it would import that noise straight into the value structure
//     and leave a bright gap band between the kelp and the foam. Depth is the
//     physical scour variable anyway — orbital velocity at the bed — and it
//     comes from the bathymetry directly, not from the broken derivation.
//
// So, on depth alone, with the ortho setting both edges:
//   * inner 1.2 -> 3.4 m: the canopy dies on the inner bar. At Pleasure Point
//     kelp grows right through the outer lineup — the ortho shows it reaching
//     the whitewater fringe — so it must cover the ~2.2 m reef flat, and it
//     does, at about half density, thickening seaward.
//   * outer 5.0 -> 8.5 m: AUTHORED (MODEL.md 4.5 — physics owns the field,
//     authorship owns the character). The real limit is light (~20 m), but this
//     stage's bathymetry tops out near 8 m, so a 20 m limit would never land in
//     frame. Thinning where the mapped reef gives way puts the seaward edge
//     ~200 m out, where the ortho puts it. Nothing in the wave field reads
//     this: it is a shading mask, downstream of everything.
//
// RAMP WIDTHS ARE NOT TASTE. A first cut used 1.0 m and 2.0 m ramps and the
// canopy edge came back visibly BLOCKY (kelp/drone_secondpeak.png, first
// iteration): the DEM residual is 0.31-0.93 m, so a 1 m ramp puts the mask's
// own contour inside the noise band and the 7 m posts draw themselves. Both
// ramps are now 2.2-3.5 m — several times the residual — and the clump noise
// carries the edge structure instead, which is also what actually breaks the
// boundary up in the ortho. Same lesson as the ROOT DEFECT, one layer up: do
// not put a high-contrast boundary on a quantity whose ramp is narrower than
// the error in the field under it.
//
// DENSITY (kelp polarity, part 2 — 2026-08-18, #kelp=0 reverts). The 2026-08-11
// fix above got the CLUMP colour right and the WEDGE wrong: at ~half coverage
// the un-kelped lanes between clumps still show the bright sand return, so the
// tongue reads as bright teal with dark holes — net polarity still inverted vs
// the ortho, and the 2026-08-14 hero read measured the cost (the upper-half
// mottle owns the contrast budget while the break line is the least
// differentiated stripe). The ortho wedge is near-continuous canopy with thin
// open lanes, not clumps in bright lanes, so behind u_kelpDark the clump
// thresholds drop (0.24->0.08, 0.64->0.44): the same three-octave field now
// saturates over most of the band and the lanes shrink to channels. The band
// gates and their 2.2-3.5 m ramps are untouched — the blocky-edge falsification
// below was about ramp width vs DEM residual, and this changes neither.
// Coupled lane fix (mudstone bed albedo) lives at the bedAlb code in GRID_FRAG.
//
// MEASURED (clock-pinned drone captures, sim=42, 1000x750, #kelp=0 vs default):
// upper-half luma std (the mottle) 11.4->6.7 at sewers, 16.4->13.0 at
// secondpeak; break-band / upper-half luma ratio 1.97->2.20 (sewers) and
// 1.88->2.11 (secondpeak) — the break line is the brightest structure in both
// frames now. The #kelp=0 revert reproduced the shipped frame to 4 px at
// +-1 LSB (rasterization noise); secondpeak bit-identical.
//
// Anchored, so the noise is static in world space: holdfasts do not advect.
// Requires MODEL_GLSL spliced first (vnoise2, waterDepthM, u_depthMix).
const KELP_GLSL = `
uniform float u_kelpDark;   // 1 = dark-wedge polarity (default); #kelp=0 reverts

// The reef-band gate WITHOUT the clump noise: where the mudstone platform is,
// canopy and lane alike. Same gates and ramps as kelpMask so it introduces no
// new boundary (the blocky-edge lesson). Used by GRID_FRAG's bed albedo.
float kelpBandMask(float depthM){
  float scour = smoothstep(1.2, 3.4, depthM);
  float outer = 1.0 - smoothstep(5.0, 8.5, depthM);
  return scour * outer;
}

float kelpMask(vec2 xz, float depthM){
  // depthM is 99 where a preset has no bathymetry behind it, so the outer gate
  // alone switches the whole canopy off there; u_depthMix is belt-and-braces
  // for a fractional cross-fade.
  float scour = smoothstep(1.2, 3.4, depthM);           // dies on the inner bar
  float outer = 1.0 - smoothstep(5.0, 8.5, depthM);     // authored reef edge
  // Early-out BEFORE the noise (perf, 2026-08-12). The gates above are pure
  // arithmetic; the three octaves below are the expensive part, and outside the
  // 1.2-8.5 m depth band their result is multiplied by zero. That band is a
  // minority of any frame — deep water, dry land and every synthetic preset
  // (depthM = 99) fall outside it — so this skips 3 vnoise2 per fragment on
  // most of the screen, in BOTH stages (GRID_VERT calls this too). Bit-exact:
  // the branch returns the value the full path would have produced.
  if (scour * outer <= 0.0) return 0.0;
  // Patchy, never a sheet: the ortho shows clumps tens of metres across with
  // open lanes between them. Three octaves — ~50 m blobs carry the shape, ~16 m
  // roughens them, and the ~5 m octave sits BELOW the 7 m DEM post so the post
  // grid can never be the finest structure in the mask.
  float p = vnoise2(xz*0.020 + vec2(11.3, -4.1))*0.56
          + vnoise2(xz*0.062 - vec2( 3.7,  8.9))*0.30
          + vnoise2(xz*0.190 + vec2(21.7,  5.3))*0.14;
  // NOTE: not named "patch" — that is a reserved word in GLSL ES 3.0
  // (tessellation), and three.js's WebGL2 prefix makes this file ES 3.0.
  // Thresholds mix on u_kelpDark: shipped 0.24/0.64 (~half coverage), dark
  // wedge 0.08/0.44 (canopy saturates, lanes become channels) — see header.
  float clump = smoothstep(mix(0.24, 0.08, u_kelpDark),
                           mix(0.64, 0.44, u_kelpDark), p);
  float k = scour * outer * clump * clamp(u_depthMix, 0.0, 1.0);
  if (!(k == k)) k = 0.0;   // NaN guard (house rule)
  return clamp(k, 0.0, 1.0);
}
`;

// ---------- marine-layer sky ----------
// Ported from web/'s skyColor() so both renderers share the palette. Noise is
// self-contained (renamed sky*) because the sky-dome material does NOT splice
// MODEL_GLSL — and the rename avoids redefinition where the water fragment
// splices both.
export const SKY_GLSL = `
// Marine-layer density dial (#fog=, condition days). 1 = the shipped image.
// Declared here rather than in FOG_GLSL because skyColor() reads it too: past
// ~1.5x shipped density the day is socked in, and a socked-in sky has no blue
// zenith — the dome converges on the same haze tone the surface fog fades
// toward, so sky and fog cannot disagree about what a thick day looks like.
uniform float u_fogAmt;

// The sun, a unit vector toward it in STAGE coordinates. A uniform since
// 2026-12-10 so the tide and season clock (#date=) can move it; with the clock
// off main.js holds it at the authored direction, normalize(-0.45, 0.42, -0.28).
// Every material that splices this block must pass uniforms.u_sunDir.
uniform vec3 u_sunDir;
#define sunDir u_sunDir
// 1 with the sun up, fading to 0 through civil twilight (clock.js
// sunVisibility). Scales only what shows the sun itself: the sky glow and the
// specular paths toward it. x1.0 is exact, so the clock-off image is unchanged.
uniform float u_sunUp;

float skyHash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float skyNoise2(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(skyHash21(i),skyHash21(i+vec2(1,0)),f.x), mix(skyHash21(i+vec2(0,1)),skyHash21(i+vec2(1,1)),f.x), f.y);
}

vec3 skyColor(vec3 rd, float t){
  // marine-layer haze: near-white horizon, soft grey-blue zenith (ref photos)
  float horiz = pow(1.0 - max(rd.y, 0.0), 2.2);
  vec3 daySky = mix(vec3(0.52, 0.62, 0.72), vec3(0.88, 0.90, 0.91), horiz);
  vec3 duskSky = mix(vec3(0.075, 0.105, 0.165), vec3(0.165, 0.190, 0.235), horiz);
  float dayAmt = clamp(u_sunUp, 0.0, 1.0);
  // Subtle dawn/dusk horizon warmth when solar elevation is low; zero by midday.
  float lowSun = smoothstep(0.32, 0.03, sunDir.y) * dayAmt;
  vec2 rdH = vec2(rd.x, rd.z);
  vec2 sdH = vec2(sunDir.x, sunDir.z);
  float azAlign = dot(rdH, sdH) / max(length(rdH) * length(sdH), 1e-4);
  float horizonGlow = horiz * lowSun * pow(max(azAlign, 0.0), 3.0);
  vec3 sky = mix(duskSky, daySky, dayAmt);
  sky = mix(sky, vec3(0.84, 0.64, 0.48) * (0.35 + 0.65 * dayAmt), 0.35 * horizonGlow);
  float sun = pow(max(dot(rd, sunDir), 0.0), 300.0);
  sky += vec3(0.9, 0.85, 0.75)*sun*0.8*u_sunUp;  // diffuse glow, no hard disc
  // thin high overcast rather than puffy cumulus
  if (rd.y > 0.02) {
    vec2 cp = rd.xz/(rd.y+0.08)*1.6 + vec2(t*0.004, 0.0);
    float cl = skyNoise2(cp)*0.6 + skyNoise2(cp*2.7)*0.3;
    vec3 cloudCol = mix(vec3(0.15, 0.17, 0.22), vec3(0.93, 0.93, 0.92), dayAmt);
    sky = mix(sky, cloudCol, smoothstep(0.5, 0.85, cl)*0.45*smoothstep(0.02,0.2,rd.y));
  }
  // socked-in blend (see u_fogAmt above): scaled with solar visibility so thick twilight stays coherent.
  vec3 sockDay = mix(vec3(0.90, 0.915, 0.925), vec3(0.965),
                     smoothstep(4.0, 8.0, u_fogAmt));
  vec3 sockTone = mix(vec3(0.15, 0.175, 0.215), sockDay, dayAmt);
  sky = mix(sky, sockTone, smoothstep(1.5, 4.0, u_fogAmt));
  return sky;
}
`;

// ---------- under water: the colour of the water and what it takes away ----------
// One law for everything seen from below the surface (2026-12-10): the seabed,
// the underside of the surface, the kelp and the backdrop. Before this the bed
// faded to one murk constant, the surface to another, and the dome stayed sky,
// which showed as a white seam where the far bed and the far surface failed to
// meet.
//
// underWaterColor(dir) is the light scattered back along a view ray: brighter
// looking up toward the surface, darker looking down, scaled by daylight.
// underFog() attenuates a surface colour over the sight distance and fills in
// that scattered light. Red is absorbed fastest, so distance turns things teal
// before it hides them (the idea is the donor's UNDER_EXTINCTION, mavericks
// src/water.js; the coefficients are this repo's).
//
// Sight distance is a stated legibility allowance, as it already was: the
// green e-fold is 33 m, where Monterey Bay's is a few metres.
// Requires SKY_GLSL (u_sunUp). Does not declare u_camUnder; each shader that
// branches on it declares it.
export const UNDER_GLSL = `
const vec3 UNDER_K = vec3(0.058, 0.030, 0.034);    // per metre of sight, r g b
vec3 underWaterColor(vec3 dir){
  float up = clamp(dir.y, -1.0, 1.0);
  vec3 level = vec3(0.062, 0.200, 0.205);
  vec3 c = up < 0.0 ? mix(level, vec3(0.020, 0.080, 0.092), smoothstep(0.0, 0.7, -up))
                    : mix(level, vec3(0.190, 0.420, 0.415), smoothstep(0.0, 0.9, up));
  return c*(0.30 + 0.70*u_sunUp);
}
vec3 underFog(vec3 col, float dist, vec3 dir){
  vec3 T = exp(-UNDER_K*max(dist, 0.0));
  return col*T + underWaterColor(dir)*(1.0 - T);
}
`;

// ---------- marine-layer fog ----------
// ONE fog law for water, land and seabed: GRID_FRAG and BED_FRAG both splice
// this chunk (it replaced constants duplicated across them, 2026-08-27), so
// every surface converges on the same horizon instead of meeting at a seam.
// Density is paired with the grid's ~4 km skirt (main.js FAR_EXTENT): the
// plane outlives the fog, so the horizon is a fade, never a geometry edge.
// The layer hugs the surface (HAZE_H): near-horizontal cliff rays run their
// whole length through it, but the drone's near-vertical rays only cross
// HAZE_H metres of haze — without this the top-down view greys out.
// Requires MODEL_GLSL (vnoise2) and SKY_GLSL (u_fogAmt) spliced first.
export const FOG_GLSL = `
// The eye in STAGE coordinates. three.js's built-in camera-position uniform is WORLD
// space, and world z is -stage z under the #mirror embedding (main.js), while
// every varying here (vWorldPos = the displaced P, vBedPos) is stage space.
uniform vec3 u_camStage;
const float FOG_DENSITY = 0.0011;
const float HAZE_H      = 70.0;
// Drifting fog-bank modulation depth (#bank=, condition days). 0 = the
// shipped uniform layer, 1 = full banks: thin air between them, up to ~2.6x
// density inside one.
uniform float u_fogBank;

// The bank field: two-octave value noise at ~600 m scale, advected shoreward
// at a marine-layer drift speed. Sampled in WORLD XZ so a bank is a place —
// it rolls over the lineup, swallows the outside sets and releases them —
// not a screen-space effect pinned to the camera.
float fogBankMul(vec2 xz, float t){
  vec2 p = (xz - vec2(3.6, 2.1)*t) * 0.0017;
  float n = vnoise2(p)*0.62 + vnoise2(p*2.3 + vec2(17.0, 9.0))*0.38;
  return mix(1.0, 0.30 + 2.3*smoothstep(0.30, 0.75, n), clamp(u_fogBank, 0.0, 1.0));
}

float fogAmount(float dist, float dy, vec2 xz, float t){
  float inLayer = dy > HAZE_H ? HAZE_H / dy : 1.0;   // ray fraction inside the haze
  // bank density averaged at the target and the ray midpoint: a bank sitting
  // BETWEEN the eye and the wave still thickens the air in front of it,
  // which is what makes banks read as volume rather than surface tint
  float bank = 0.5*(fogBankMul(xz, t) + fogBankMul(0.5*(u_camStage.xz + xz), t));
  float f = 1.0 - exp(-dist * inLayer * FOG_DENSITY * u_fogAmt * bank);
  // HORIZON FLOOR (2026-08-27, "minimum fog is not great"): the dial sets
  // haze THICKNESS, but the world must still end in air — the grid's far
  // skirt (main.js FAR_EXTENT = 4000) outlives any thin dial setting, and a
  // pure exponential never actually finishes, so at low u_fogAmt the skirt
  // printed as a hard silvered edge against the dome. A distance-anchored
  // floor completes the fade by 4100 m REGARDLESS of the dial: fog=0 is now
  // crystal air whose horizon still dissolves. Distance-only on purpose (no
  // inLayer weighting): it also closes the grazing-ray far-field silvering
  // from altitude, which the provenance matte called an instant-fake tell.
  // At the shipped amt=1 the floor sits under the exponential until the last
  // ~150 m before the skirt, where it finishes the ~1% the exp left over.
  // The floor's START stretches toward the eye as the dial thins (clamped so
  // amt >= 1 keeps the shipped 2400 m start): with a thin exponential under
  // it, a fixed 2400 m start crossed dark-water-to-sky in the few pixels a
  // grazing ray gives that range, and printed a banded stripe — a longer run
  // reads as distance instead of a wall.
  float floorStart = mix(1200.0, 2400.0, clamp(u_fogAmt, 0.0, 1.0));
  f = max(f, smoothstep(floorStart, 4100.0, dist));
  return f;
}
`;

// Everything the displaced surface needs BEFORE the surface functions
// themselves. Factored out of GRID_VERT (2026-08-18) together with
// SURFACE_GLSL below so `curlProbe` (main.js) can evaluate the SHIPPED
// geometry in a fragment pass rather than re-deriving it in JS —
// MEASUREMENT_LESSONS 4: an instrument that scores a replica certifies the
// replica. Composition is unchanged, so GRID_VERT compiles the same text it
// always did.
export const SURFACE_PRELUDE = `
uniform float u_time;   // simulation seconds (speed-scaled, pausable, JS-side)
uniform vec2  u_cell;   // core grid cell size in metres (x, z) — normal FD step
uniform float u_fidelityLook; // 0 current, 1 foam, 2 connected face/lip probe
uniform float u_earn;   // #earn=0 reverts: over-fill earns bend (floor on the
                        // arc angle inside the #curl branch). Default 1; inert
                        // unless u_curl is on.
uniform float u_sApp;   // #sapp=: approach-term strength, unbundled from
                        // #look=full. Default 0.42 (shipped); the full look's
                        // own 0.22 still wins on that arm.
uniform float u_legacyDrop; // #drop=legacy: restore the pre-2026-08-18 dropMag
                            // (the one that flattened the pocket). A/B only.
uniform float u_offKnee;    // #knee: soft knee as a FRACTION of the live offset
                            // ceiling. 0 = the pre-2026-08-22 hard clamp
                            // (bit-identical revert). Default OFF_KNEE_FRAC.
uniform float u_lamCap;     // #lamcap=0: revert the wave-derived offset ceiling
                            // S/k back to the flat 20 m. Ships ON.
uniform float u_offUnbound; // instrument (JS-only): remove the bound entirely
                            // to read the raw offset distribution. Never ship.
uniform float u_carrierAmp; // #amp=1: use ocean()'s carrier amplitude in the
                            // choppy solve. Default OFF pending the S re-tune.
uniform float u_sScale;     // instrument (JS-only): scale the cusp parameter S,
                            // for the re-derivation sweep. Default 1.
uniform float u_throwLen;   // #throwlen: express the lip throw as a fraction of
                            // the cusp length S/k instead of face height.
uniform float u_sGrow;      // #sgrow: let the breaking-excess size signal past
                            // the sizeGate and S clamps that were eating it.
${MODEL_GLSL}
#ifdef TUBE
// #tube=1 (TUBE builds only, the #roller precedent): the swept breaker ribbon
// (tube.js) and the grid handover in choppyPos read the shared profile. Under
// the define so a default build compiles the pristine text. u_tube (0 off,
// 1 on; live-toggled by __pointbreak.setTube) is declared in MODEL_GLSL's own
// TUBE guard since the receiver reads it (breakerLandingFrameAt).
uniform float u_tubeS;  // cusp-parameter cap under the ribbon (see choppyPos);
                        // JS-settable instrument (__pointbreak.setTubeS) for
                        // the fold sweep in scripts/probe_tube.mjs
${BREAKER_PROFILE_GLSL}
#endif
${DETAIL_GLSL}
${KELP_GLSL}
`;

export const SURFACE_GLSL = `
// stage rect for the far fade — mirrors STAGE_* in main.js
const vec2 STAGE_HALF   = vec2(300.0, 250.0);
const vec2 STAGE_CENTER = vec2(0.0, 10.0);

// Horizontal-offset bound for choppyPos. OFF_MAX_M is unchanged from the
// original hard clamp (2026-08-10) — this is the mesh backstop, and the
// 2026-08-22 soft knee deliberately does not move it. OFF_KNEE_M is where
// saturation begins; see the long note at the clamp itself.
const float OFF_MAX_M  = 20.0;
// Plunging throw as a fraction of the cusp length S/k. Calibrated against the
// shipped throw at the 1.5 m model-card day — see the note at the throw.
const float THROW_FRAC = 0.30;
// Mesh backstop for the cusp parameter under #sgrow. Deliberately well ABOVE
// the working range rather than inside it: a guard, not a physical statement.
const float S_CAP_HARD = 3.2;
// Same 0.144 ratio the legacy arm's 5.0 -> 0.72 carries, so the connected-look
// probe shrinks the throw identically whichever length it is measured in.
const float THROW_FRAC_FULL = 0.0432;

// far skirt: the stretched outer cells (see main.js) are far bigger than
// LAM and would alias the carrier into low-frequency junk, so displacement
// and its bookkeeping fade to mean sea level; fog has ~killed the surface
// by then, only the fresnel-on-flat-water read remains (which is correct).
// Factored out because M2's displaced-position FD samples need the same fade.
float farFadeAt(vec2 xz){
  vec2 dOut = max(abs(xz - STAGE_CENTER) - STAGE_HALF, vec2(0.0));
  return 1.0 - smoothstep(100.0, 800.0, length(dOut));
}

// Depth-limited DISPLAYED crest height at a station, metres above still water.
// min(H0*Ks, gamma*h) is the wave height the water CAN carry (MODEL.md 2.2, and
// 4.5: physics owns the cap). The sharpened crestShape puts ~0.8 of it above the
// mean, and VIS is the viewing exaggeration the rest of the geometry is drawn
// at — applied AFTER the physical threshold, never inside it (4.5's last row).
// One authority: the #curl bend sizes itself off this, and the crest-height
// instrument reads the same function back off the GPU rather than transcribing
// it into JS (MEASUREMENT_LESSONS 4).
//
// Two entry points, one body: the (dep, Ks) overload is for callers that
// already hold both, so the hot vertex path does not re-fetch the bed for a
// number it computed four lines earlier.
// The body lives in the shared model as breakerCeilM (2026-09-01) so the
// transported crash can size itself off the same number; this name stays for
// the bend, the curtain and the instruments that already read it.
float crestCeilM(float dep, float Ks){
  return breakerCeilM(dep, Ks);
}
float crestCeilM(vec2 xz0){
  float dep = modelDepthM(xz0);
  return crestCeilM(dep, shoalingKsAt(dep));
}

// ---- M2: choppy horizontal displacement (the reason web-three exists) ----
// Tessendorf choppy: each grid point slides horizontally toward the nearest
// crest by lam * grad(h). Sign note: our FD gradient points UP-slope, and
// sharpening means points converge ON crests (the Gerstner parametric form
// offsets by +(Q/k)*dh/dx), so the offset here is +lam*grad — the spec's
// "xy -= lambda*grad" pairs with the spectral -i*k/|k| gradient convention;
// same physical displacement. lam is in world METRES (grad is dimensionless
// slope), so nothing here depends on grid resolution.
// Outs are the model's bookkeeping at the SOURCE point (Tessendorf: material
// properties travel with the displaced point), already far-faded.
// Central-difference stencil: 0 = the point itself, then +x, -x, +z, -z.
vec2 fdTapDir(int i){
  return i == 0 ? vec2(0.0)
       : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(-1.0, 0.0)
       : i == 3 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
}

vec3 choppyPos(vec2 xz0, float t, out float foam, out float pocket, out float brk, out float crest, out float aer, out float curl){
  float fade = farFadeAt(xz0);
  aer = 0.0;
  curl = 0.0;
  if (fade <= 0.001) {   // deep in the skirt: flat calm, skip 5 ocean() evals
    foam = 0.0; pocket = 0.0; brk = 0.0; crest = 0.0;
    return vec3(xz0.x, 0.0, xz0.y);
  }

  // Horizontal height gradient by central FD. e = 2 m: well under LAM/8 so
  // the carrier slope is resolved, but above the finest bore/chop noise so
  // the offset field stays smooth instead of shredding the mesh.
  //
  // ONE ocean() call site, in a loop whose bound the compiler cannot see
  // (2026-12-29). Direct3D's shader compiler, which Chrome, Edge and Firefox
  // use on Windows, inlines every call. Five taps here times three FD taps in
  // main() was 15 copies of the wave model, over a minute of compile; the
  // browser's GPU watchdog killed the context first and the page stayed black.
  // A constant bound would be unrolled back into the same 15 copies.
  // Tap 0 is this vertex. Taps 1-4 are the gradient, which only the #amp=0
  // arm reads (lam*grad below), so the shipped arm stops after tap 0.
  float e = 2.0;
  float carrierAmp = 0.0, h = 0.0;
  foam = 0.0; pocket = 0.0; brk = 0.0; crest = 0.0;
  vec2 grad = vec2(0.0);
#ifdef POCKET_SCOOP
  // ocean() leaves these for the vertex it just drew; the gradient taps
  // overwrite them, so tap 0 copies them (see pocketScoopWindow in model-glsl.js).
  float scoopTheta = 0.0, scoopAmp = 0.0, scoopExcess = 0.0;
  // Weight of the attached body's compaction at this vertex (BREAKING_BODY
  // builds set it). The body owns those points and its fillet owns its toe;
  // the ray slide below stands aside there so the two do not compound.
  float scoopHold = 0.0;
#endif
  int oceanTaps = u_carrierAmp > 0.5 ? 1 : 5;
  for (int i = 0; i < oceanTaps; i++) {
    vec2 tapDir = fdTapDir(i);
    float fT, pT, bT, cT0, aT;
    float hT = ocean(xz0 + e*tapDir, t, fT, pT, bT, cT0, aT);
    if (i == 0) {
      h = hT; foam = fT; pocket = pT; brk = bT; crest = cT0; carrierAmp = aT;
#ifdef POCKET_SCOOP
      scoopTheta = g_scoopTheta; scoopAmp = g_scoopAmp; scoopExcess = g_scoopExcess;
#endif
    }
    grad += hT*tapDir;
  }
  grad /= 2.0*e;

  // lambda ramps with steepness near the break line (same shoaling e-fold the
  // model uses to grow the wave), and the pocket term pushes it PAST the cusp
  // limit when xi says plunging: converging points overshoot and the crest
  // folds. Self-intersection accepted per spec — a folding lip that z-fights
  // beats a smooth mound. Spilling sites (low xi, e.g. Privates) keep lam low: crests
  // sharpen a little and the bore stays a mound.
  float d      = breakLine(xz0.x) - xz0.y;        // >0 seaward of the line
  float steep  = exp(-max(d, 0.0)/70.0) * reefWindow(xz0.x);
  float plunge = plungeAt(xz0.x);                 // Battjes: plunging from ~0.5; local xi under #sectioncurl
  // M6 part 1, CORRECTED 2026-08-11 (size audit, docs/research/SIZE_AUDIT.md).
  // The 2026-08-10 version asserted "Q = lam*k, and Q = 1 is the cusp". That
  // derivation was amplitude-blind and WRONG: for off = lam*grad on
  // h = a*cos(k x), dx/dx0 = 1 - lam*a*k^2*cos, so the cusp is
  //
  //     S := lam * a * k^2 = 1        (not lam*k = 1)
  //
  // With the displayed amplitude a ~ 7 m, a*k ~ 0.49, so the "Q = 1.13"
  // measured yesterday never actually cusped -- the crest sharpened and
  // rounded, which is what the screen showed. Parametrize by S directly and
  // solve lam = S/(a*k^2) from the LOCAL displayed amplitude: the cusp is now
  // reached by construction at S = 1 whatever the amplitude, and S is the one
  // dimensionless overturn knob.
  // M6 part 3: the cusp parameter is S = lam*a*k^2, so k must be the LOCAL
  // wavenumber or the solved lam is wrong by (k_local/k_LAM)^2 — a factor of
  // ~1.9 in 2 m of water. kLocalAt collapses to 2*PI/LAM when u_psiMix is off.
  float kk     = kLocalAt(xz0);
  // ---- THE AMPLITUDE THE SOLVE ACTUALLY WANTS (2026-08-22, #amp=0 reverts) --
  // lam = S/(a*k^2) is solved from h = a*cos(k*x), where 'a' is the CARRIER's
  // amplitude. This read it off abs(h) — the instantaneous DISPLACEMENT, a
  // different quantity that goes to zero twice a period. Every pathology in
  // this neighbourhood traces back to that substitution:
  //   * the trough creases (lam blowing up over near-flat water — the
  //     2026-08-11 "pack ice" polygonal crack web, whose fix was to FLOOR the
  //     estimate rather than to stop using the wrong signal);
  //   * the 20 m offset clamp's pile-up, because |off| = lam*|grad| runs away
  //     wherever the true slope outruns aEst*k (measured 2026-08-22: raw
  //     offsets to 73.6 m on a ~5 m crest band);
  //   * and the floor itself, which only existed to paper over the first.
  // ocean() has held the honest number all along (amp = 0.5*Heff*grow*decay*
  // env*shoreFade) and now hands it out. Carrier only — no chop, no boil, no
  // whitewater mound, no setup lift — which is exactly right: those are the
  // terms that were polluting the estimate, and none of them is in the model
  // the cusp solve is derived from.
  //
  // The clamp stays as a guard, not as a mechanism. The LOW end can be far
  // smaller now (a genuinely small carrier in the lull SHOULD sharpen little)
  // but not zero, or lam divides by nothing; the high end is unchanged.
  // #amp=0 restores the abs(h) estimate and its 0.30*H0*VIS floor verbatim, so
  // the A/B is exact and every measurement above can be re-run against it.
  float aLegacy = clamp(abs(h), max(0.6, 0.30*u_H0*VIS), 12.0);
  float aTrue   = clamp(carrierAmp, 0.05, 12.0);
  float aEst    = u_carrierAmp > 0.5 ? aTrue : aLegacy;   // displayed metres
  // M6 part 1c: size enters through the breaking excess. ocean() computes
  // Hsh/Hlim for the foam gate; the curl never saw it. Recomputed here (4
  // lines) rather than widening ocean()'s signature, which both vehicles
  // splice. NOTE (audit master finding): inside the surf zone the surface
  // height itself is H0-INVARIANT (amp = 0.5*gamma*dep once depth-limited), so
  // this gate is the ONLY route size has into the fold until M4 lets the break
  // move seaward into deeper water. At the fixed line excess scales ~linearly
  // with H0 (0.7 m day ~ 0.6, 1.5 m ~ 1.0-1.2, 2.5 m ~ 1.5 clamped), so big
  // days fold harder and small days crumble, from one physical number.
  float depQ    = modelDepthM(xz0);
  float KsQ     = shoalingKsAt(depQ);
  float excessQ = (u_H0*KsQ) / max(GAMMA*depQ, 0.05);
  // ---- the size signal, and the three clamps that were eating it (#sgrow) --
  // MEASURED at sewers pocket stations: mean breaking excess runs 0.43 / 0.95 /
  // 1.62 / 1.94 across H0 0.7 / 1.5 / 2.5 / 3.0 — a clean 4.5x monotone size
  // signal, exactly what "a bigger day breaks harder" should feed on. It was
  // then discarded twice before reaching a pixel: sizeGate clamps it at 1.5
  // (saturating by H0 2.5 — measured 1.487 -> 1.500 from 2.5 to 3.0) and S
  // clamps the sum at 1.8. That is why the throw saturates at BOTH forms
  // (16.01 -> 16.03 shipped, 15.27 -> 15.31 cusp-length) and why re-expressing
  // it in the wave's own length changed nothing: the length was never the
  // problem, the caps were.
  //
  // The card day sits at excess 0.95, right at the breaking limit — so growth
  // keyed to (excessQ - 1) is exactly ZERO there and the calibration day is
  // unchanged BY CONSTRUCTION, not by tuning. Below the limit nothing changes
  // either; only days that genuinely break harder than the card day get more.
  //
  // The hard cap survives as a mesh backstop, but well above the working range
  // rather than inside it — the distinction OFF_MAX_M failed to make before
  // #lamcap, one level up. And letting S grow is only safe BECAUSE of #lamcap:
  // the offset ceiling is S/k, so it grows with S instead of being outrun by it.
  float sizeGate = mix(1.0, clamp(excessQ, 0.0, mix(1.5, 3.0, u_sGrow)), u_depthMix);
  float connectedLook = step(1.5, u_fidelityLook);
  // S calibrated against the old convergence at the 1.5 m model-card day
  // (approach ~0.42, full pocket on plunging ~1.4 before the gate). Field
  // diagnosis at the sim-42 Cliff peak showed that the shared 0.42 approach
  // term still bunched several shore-normal rows into a hard planar wall even
  // with structural anatomy and plunge disabled. Full keeps the pocket-owned
  // break sharpening but halves the broad approach compression, restoring a
  // curved lead-in to the hinge. Current/foam retain the authored 0.42 path.
  // ---- Sapp's missing gate (2026-08-22, rides with #amp=1) ---------------
  // Sover is gated by sizeGate, i.e. by the BREAKING EXCESS Hsh/(gamma*h).
  // Sapp never was: it is exp(-d/70)*reefWindow, pure geometry, so it
  // sharpens water by PROXIMITY TO THE LINE whether or not that water is
  // anywhere near breaking. Under the old floored amplitude estimate that was
  // harmless — the floor capped lam — and it is precisely what breaks when the
  // honest carrier amplitude arrives: in a lull or the far field, a -> 0 while
  // Sapp stays at full strength, so lam = S/(a*k^2) has nothing left to divide
  // by. That is the measured 145 m tail, and it is why removing the floor on
  // its own made things worse.
  //
  // So the floor is not replaced by a smaller floor; it is replaced by the
  // physics it was standing in for. A wave sharpens as it approaches breaking,
  // and "approaching breaking" is a quantity this function already computes.
  // Gated on u_carrierAmp because the two are ONE change: the honest amplitude
  // needs the honest gate, and the legacy arm must stay bit-identical.
  float appGate = mix(1.0, smoothstep(0.35, 0.95, excessQ), u_depthMix*u_carrierAmp);
  // #sapp= unbundles the approach-term strength from #look=full. The 0.42 vs
  // 0.22 gap is the measured driver of the runaway offsets (892 -> 400 at
  // >= 19.5 m on the unbounded arm) and therefore of the oversized bare
  // plate at the head — but until now the only way to judge the smaller
  // approach was to take the whole connected look with it. u_sApp defaults
  // to 0.42, so both existing arms are bit-identical at default; the full
  // arm keeps its own 0.22 through the same mix.
  float Sapp   = mix(u_sApp, 0.22, connectedLook) * steep * appGate;
  float Sover  = (0.15 + 1.30*plunge) * pocket * sizeGate;
  // ---- #onset=1: the overturn develops BEHIND the zipper head ------------
  // The pocket bell is symmetric about the travelling breakpoint, so it
  // extends ~25 m AHEAD of the head onto water the zipper has not reached
  // (measured sim 43: pocket 0.56 at x=30 with the head at x~5-15) — and
  // through Sover it hands that unbroken water the same fully-developed
  // fold reach as the mature mid-line. Seen from above that is the white
  // plate DETACHED off the end of the whitewater line, moated by the
  // stretch band where the displacement jumps ("flying saucer", live
  // 2026-08-25 aerial). Causality gate on the model's own breaker clock
  // (breakerLifecycleAtX's idiom): ageB = time since THIS station's crest
  // crossed the line. Ahead of the head ageB reads ~T (the mod wraps), so
  // one continuous window does both jobs — the fresh side ramps the fold in
  // over ~0.2T of development (Basco's plunge cycle: the vortex forms after
  // onset, not at it; the small pre-onset lead keeps the just-breaking head
  // from losing its nascent lip entirely), and the far side cuts unbroken
  // water off. The window is continuous through the wrap (both ends ~0), so
  // the crossing itself prints no seam. TIME-domain window, stated caveat:
  // the head's along-line speed varies ~13x (the #arm lesson), so the
  // development LENGTH stretches with the flank speed; if that shows, the
  // metric (metres-behind-head) form is the recorded upgrade path.
  // TWO gates, not one — the first cut used one window for everything and
  // measured a regression: with the bend and earn floor suppressed at the
  // just-crossed head, the sim 39 block stood back up at fill 1.414 (the
  // crest is TALLER when nothing folds it). The split: the fold's horizontal
  // REACH develops behind the head (devRamp), while the visible bend is a
  // short lifecycle event. breakerCurlCycle starts at zero, accelerates
  // quadratically into CRASH_PEAK_S, then releases the bend over 1.5 sigmas
  // so the impact mound, splash and spray take over instead of leaving a held
  // curl. Both ends are zero, so the modulo crossing stays continuous.
  float aheadCut = 1.0, bendOnset = 1.0;
  if (u_onset > 0.5) {
    float wOn  = 2.0*PI/u_T;
    float ageB = mod(wOn*t - wavePhaseAt(vec2(xz0.x, breakLine(xz0.x)), t), 2.0*PI)/wOn;
    aheadCut = 1.0 - smoothstep(0.72*u_T, 0.90*u_T, ageB);
    float devRamp = smoothstep(0.0, 0.20*u_T, ageB + 0.05*u_T);
    bendOnset = aheadCut * breakerCurlCycle(ageB);
    // Let the hooked crown finish falling while impact foam is born. The
    // short 0.72 s release can leave little along-crest room for a hook on
    // a slow peel. Keep the same birth/impact; soften only the release
    // of plunging character, ending well before the 2.6 s bore fade.
    float hookRise = clamp(ageB/CRASH_PEAK_S, 0.0, 1.0);
    float hookCycle = hookRise*hookRise
                    * (1.0 - smoothstep(CRASH_PEAK_S, 1.40, ageB));
    bendOnset = mix(bendOnset, aheadCut*hookCycle, clamp(u_classicWave, 0.0, 1.0)*plunge);
    if (!(bendOnset == bendOnset)) { bendOnset = 1.0; aheadCut = 1.0; }
    Sover *= devRamp * aheadCut;
  }
#ifdef TUBE
  // ---- #tube=1: the grid hands the overturn to the swept ribbon ----------
  // The height field cannot be multivalued, so under the tube it must not
  // try: at plunging stations (the profile weight at impact IS the plunging
  // character, zero for a spiller) the bend is zeroed for every age and the
  // cusp parameter is capped just short of the vertical tangent below. The
  // ribbon (tube.js) owns everything past the cusp; ahead of the head and
  // after the bore handoff the shipped release had the bend at zero anyway.
  float tubeChar = clamp(u_tube, 0.0, 1.0) * breakerProfileWeight(CRASH_PEAK_S, xiAt(xz0.x))
                 * smoothstep(0.18, 0.42, plunge);
  bendOnset *= 1.0 - tubeChar;
  // The handover window on the ribbon's own clock: in over the first 0.2 s of
  // this station's lifecycle (~1-3 m along the line at Sewers' peel speeds),
  // held through the ribbon's life, released into the bore by 1.4 s. Ahead of
  // the head ageT reads ~T, so the gate is zero there and the shipped
  // sharpening is untouched. ageT is the same clock as choppyPos's ageB and
  // breakerLandingFrameAt (one rayPhase read, reused by the aeration key).
  float wT   = 2.0*PI/u_T;
  float ageT = mod(wT*t - wavePhaseAt(vec2(xz0.x, breakLine(xz0.x)), t), 2.0*PI)/wT;
  float tubeGate = tubeChar * smoothstep(0.0, 0.20, ageT) * (1.0 - smoothstep(0.90, 1.40, ageT));
#endif
  // u_sScale: INSTRUMENT for the 2026-08-22 S re-derivation. With the honest
  // carrier amplitude (#amp=1) every constant feeding S is mis-scaled, because
  // all of them were fitted against an estimate that ran ~1.6x the carrier at
  // crests. Rather than guess a new set, scale the whole sum and measure which
  // factor reproduces the shipped fold statistics — that factor IS the
  // mis-scaling, read off the output instead of derived from algebra. Default
  // 1.0, so the shipped path is untouched; JS-only (setSScale).
  // ---- the singularity, removed by construction rather than clamped -------
  // excessQ above is computed from u_H0 — the DAY's swell height — so it is
  // blind to the set envelope and cannot tell a lull from a peak. That is why
  // gating Sapp on it improved the bulk and left the tail untouched. Meanwhile
  // aTrue's 0.05 m low clamp permits lam = S/(a*k^2) ~ 2000 m at a single
  // station, which is the 145 m outlier.
  //
  // Clamping 'a' harder would be another floor. The honest statement is that a
  // wave sharpens IN PROPORTION TO ITS OWN SIZE: a tiny carrier in a lull is
  // nowhere near cusping. Make S proportional to the carrier and the
  // singularity cancels algebraically —
  //     lam = S/(a*k^2) = (S0*a/aRef)/(a*k^2) = S0/(aRef*k^2)
  // — finite as a -> 0, with no floor anywhere. aRef is the same reference the
  // retired floor used (0.30*H0*VIS), so at the calibration amplitude the gate
  // is 1 and nothing moves. Under the amp arm only.
  float ampGate = mix(1.0, clamp(aTrue / max(0.30*u_H0*VIS, 0.05), 0.0, 1.0), u_carrierAmp);
  // The cap grows with how far past the breaking limit this water is. Zero
  // growth at excess <= 1 (the card day and below), so that day is bit-exact.
  float sCap   = mix(1.8, min(1.8 + 0.8*max(excessQ - 1.0, 0.0), S_CAP_HARD), u_sGrow);
  float S      = clamp((Sapp + Sover) * u_sScale * ampGate, 0.0, sCap);      // >1 folds; cap guards the mesh
  // Field-fidelity probe: the old full over-cusp range produced a broad
  // self-intersecting sheet. From the cliff camera its DoubleSide underside
  // read as several detached black manta polygons, not one wave face. Keep
  // the authored fold untouched for current/foam; full stops just before the
  // cusp so the crest can hinge visually without becoming a separate ribbon.
  if (connectedLook > 0.5) S = min(S, 0.98);
  // #curl division of labour: the choppy term takes the crest TO the cusp and
  // stops there (S = 1 is the vertical tangent, by construction above); the
  // rotation below owns everything past it. Left uncapped, two mechanisms fold
  // the same band and their overhangs compose into a self-intersection the
  // grid cannot carry (S alone already reaches 1.8 at Sewers).
  if (u_curl > 0.5) S = min(S, 1.0);
#ifdef TUBE
  // Single-valued under the ribbon. MEASURED 2026-09-24 (scripts/probe_tube.mjs,
  // Sewers x=-52, impact): capping at the connectedLook 0.98 left the
  // transect's reverse travel at 10.8 m against 10.5 m with the bend on — the
  // fold is the choppy convergence itself (the sharpened crest's curvature
  // outruns the a*k^2 the S = 1 cusp criterion assumes), not the bend, and
  // the pocket's effective S is already ~0.5-0.65 (caps 0.98/0.8/0.65 read
  // identical). Reverse travel: 9.9 m at 0.5, 7.1 m at 0.4, 4.4 m at 0.3. So
  // the cap is a real reduction, u_tubeS, inside the handover window, and a
  // residual fold of a few metres remains (TUBE_MESH_2026-09-24.md).
  S = min(S, mix(1.0, clamp(u_tubeS, 0.05, 1.0), tubeGate));
#endif
  // One wavePhaseAt() call site, for the same compiler reason as ocean() above.
  vec2 phaseGrad = vec2(0.0);
  float phase0 = 0.0;
  int phaseTaps = u_T > 0.0 ? 5 : 1;   // always 5: a bound the compiler cannot unroll
  for (int i = 0; i < phaseTaps; i++) {
    vec2 tapDir = fdTapDir(i);
    float phaseT = wavePhaseAt(xz0 + e*tapDir, t);
    if (i == 0) phase0 = phaseT;
    phaseGrad += phaseT*tapDir;
  }
  phaseGrad /= 2.0*e;
  float pgLen = length(phaseGrad);
  vec2 waveDir = pgLen > 1e-4 ? (phaseGrad / pgLen) : vec2(0.0, 1.0);
  float thetaRaw = 2.0*PI/u_T*t - phase0;
  float lam    = S / (aEst * kk * kk);

  vec2 off = lam * grad;
  if (u_carrierAmp > 0.5) {
    // Non-inverting carrier-phase horizontal convergence prevents oceanH()
    // steep-face curvature and chop/mound spikes from folding into Z-layers.
    float sChop = min(S, mix(0.76, 0.88, plunge));
    off = (sChop / max(kk, 1e-4)) * sin(thetaRaw) * waveDir;
  }

  // The classic bend needs a coherent shoulder to turn over. Applying
  // lam*grad to oceanH also amplifies the foam mound and chop gradients;
  // those local slopes pulled the lip into broad, intersecting white plates.
  // Use the smooth carrier phase for convergence on this experimental arm.
  // S/k is already the displacement's wave-derived length. The direction
  // comes from rayPhase itself, so contour bowing and the optional Psi bake
  // stay authoritative. The bend below remains the owner of the overhang.
  // Blend by plunging character: pure spillers and #curl=0 remain identical.
  if (u_classicWave > 0.5 && u_curl > 0.5 && plunge > 0.0) {
    vec2 carrierOff = (S / max(kk, 1e-4))*sin(thetaRaw)*waveDir;
    off = mix(off, carrierOff, smoothstep(0.0, 0.45, plunge));
  }

  // Structural face anatomy. On the shoreward/front quadrant of the carrier,
  // pull the face down into a concavity before throwing the crest ribbon over
  // it. This negative space is the cliff-scale barrel cue; simply increasing
  // the whole wave would leave the old rounded mound.
  float frontPhase = smoothstep(0.02, 0.78, -sin(thetaRaw))
                   * smoothstep(-0.35, 0.82, cos(thetaRaw));
  float hingeSigma = mix(9.0, 16.0, connectedLook);
  float hingeBand = exp(-(d*d)/(2.0*hingeSigma*hingeSigma))*reefWindow(xz0.x);
  float anatomy = clamp(u_breakShape, 0.0, 1.0)*plunge;
  // Full trades the narrow/deep cut for a wider, shallower sloping face. The
  // dark pocket therefore belongs to the face all the way up to the lip.
  h -= mix(0.34, 0.20, connectedLook)*u_H0*VIS*frontPhase*hingeBand*anatomy;

  // lip throw & curl: toward-crest convergence folds the crest symmetrically;
  // a plunging lip is thrown SHOREWARD (+z) and curled DOWNWARD (-y).
  // This forms a cycloid-like barrel instead of a flat horizontal overhang.
  // M6 part 1a: VIOLENCE IN METRES. This used hN = h/(H0*VIS) -- face height
  // NORMALIZED by the swell height -- so a 2.5 m day threw its lip exactly as
  // far as a 0.7 m day. Shape stays xi-governed (plunge); the throw and drop
  // now scale with the actual face height in metres, calibrated so the 1.5 m
  // model-card day renders identically to the old constants
  // (7.5*hN = 7.5*hM/1.5 = 5.0*hM at H0 = 1.5; likewise 3.5*hN^2 = 1.55*hM^2).
  // hM capped at 3.5 m: the biggest physical face this stage produces is
  // ~3.2 m at H0 = 2.5, and the 20 m offset clamp below still backstops the
  // mesh. Honest-physics note (TODO mission 1): bigger H0 also LOWERS measured
  // Iribarren, so size buys violence here, not barrel shape -- hollowness
  // stays the conditions bank's job.
  float hM = clamp(h / VIS, 0.0, 3.5);              // physical face height, m
  float lipJit = 0.65 + 0.7*vnoise2(vec2(xz0.x*0.11, t*0.45));

  float lipTip = mix(1.0, 1.0 + 0.65*frontPhase, anatomy);
  lipTip = mix(lipTip, 1.0 + 0.18*frontPhase*anatomy, connectedLook);
  // #curl replaces this pair (see the rotation below), it does not stack on
  // top of them: throw/drop translate the crest band without preserving its
  // thickness, which is precisely the "thin shell" read the rotation exists to
  // fix. Blending rather than branching so the two are one continuum.
  float legacyLip = 1.0 - clamp(u_curl, 0.0, 1.0);
  // ---- the throw, in the wave's own length (2026-08-22, #throwlen) --------
  // CONVICTED BY THE ARGMAX, not by argument. At sewers t=42 the largest raw
  // offset in the stage is 145.4 m, at x = 0, 7.3 m shoreward of the break
  // line in 3.67 m of water with pocket 0.80. Disabling the throw and drop
  // (#curl=1 -> legacyLip = 0) drops it to 94.0 m at the same station, so THIS
  // TERM CONTRIBUTES ~51 m of horizontal displacement on a crest whose ceiling
  // is 7.34 m.
  //
  // The form is why. mix(5.0, 0.72)*pocket*plunge*hM*lipJit*lipTip is metres of
  // FACE HEIGHT times a magic 5.0 and three dimensionless factors: a magnitude
  // with no length of the WAVE's in it, exactly the defect the offset bound had
  // before #lamcap, and bounded by nothing until the final ceiling catches it.
  // hM is also capped at 3.5 m, so on a big day the throw stops growing with
  // the wave and just saturates — the same size-blindness SIZE_AUDIT went
  // through the foam terms to remove.
  //
  // The honest length is the one this function already computes for the
  // ceiling: S/k, the cusp length (S = 1 and |off| = 1/k are the same
  // statement; 1/k = LAM/2pi is the Gerstner cusp radius). A plunging jet is
  // thrown a fraction of it, and that fraction is dimensionless and
  // size-free — so the throw shoals with the wavelength on its own, grows with
  // the overturn through S, and can never outrun the ceiling that bounds the
  // whole offset, because it is measured in the same units as that ceiling.
  //
  // THROW_FRAC is calibrated below, not guessed. #throwlen=0 is the exact
  // revert; the arms are a uniform branch so each is bit-exact.
  float throwLen = S / max(kk, 1e-4);          // the cusp length, metres
  float throwMag;
  if (u_throwLen > 0.5) {
    // connectedLook tempers the throw here exactly as it does in the legacy
    // arm (5.0 -> 0.72, a factor 0.144): the #look=full probe's whole claim is
    // a connected hinge instead of a detached thrown ribbon, and that claim is
    // independent of which length the throw is measured in.
    throwMag = mix(THROW_FRAC, THROW_FRAC_FULL, connectedLook)
             * pocket * plunge * lipJit * lipTip * throwLen;
  } else {
    throwMag = mix(5.0, 0.72, connectedLook)
             * pocket * plunge * hM * lipJit * lipTip;
  }
  if (!(throwMag == throwMag)) throwMag = 0.0;   // NaN guard (house rule)
  off.y += throwMag * legacyLip;

  // Curl downward. LINEAR in face height — the first metre-calibration kept
  // the old quadratic (1.55*hM^2) and the critique caught it eating the crest
  // at size: ~7.5 m of drop on a 2.5 m day, so the big face subtended barely
  // more screen than the 1.5 m one. A fall distance scales like the height
  // fallen from, not its square. 3.0*hM matches the old drop at the 1.5 m
  // model-card day (3.5*hN^2 = 5.9 m ~ 3.0*1.95).
  //
  // ---- RE-SCOPED 2026-08-18 (the pocket-crest audit). ------------------
  // WHAT IT IS FOR, AND WHETHER THAT SURVIVES. dropMag was added
  // 2026-08-10 (3e28d38) "so a plunging lip forms a cycloid-like barrel
  // rather than a flat horizontal overhang": throwMag translates the crest
  // band SHOREWARD at constant height, so the throw alone leaves a flat
  // shelf. That defect is still live on the default path — #wrap is the foam
  // clock, #arm is the peel arm, #lip is fragment colour, and #curl (the
  // honest cure: a bend that lowers as it pitches) is flag-gated OFF. So the
  // term is NOT retired: something has to bend the thrown ribbon down.
  //
  // WHAT WAS WRONG WAS WHERE IT APPLIED. It was proportional to
  // hM = h/VIS — the height it is subtracted FROM — and weighted only by
  // pocket. That makes it a MULTIPLICATIVE shrink of the whole water
  // column wherever the wave is breaking: h -= (3.0/VIS)*pocket*plunge*... *h,
  // i.e. up to ~0.94*h at pocket = 1. So the wave was FLATTEST EXACTLY WHERE
  // THE DEPTH LIMIT SAYS IT MUST BE TALLEST. Measured before the fix
  // (scripts/measure_pocket_crest.mjs, Sewers q=high, sims 36-54, 4 clocks x
  // 36 stations): median crest / depth-limited ceiling = 0.78 at pocket
  // stations against 1.05 away from the pocket, and monotone in pocket —
  // 1.015 / 0.772 / 0.467 for pocket at apex in [0,0.2) / [0.2,0.4) /
  // [0.4,0.6). Sharks (xi 0.45) showed no defect at all, which is the
  // mechanism confirming itself: plunge = 0 there, so dropMag is 0.
  //
  // THE FIX, in two terms that were both already in this function:
  //  * PROPORTIONAL TO frontPhase, which is ZERO AT THE CREST (it gates on
  //    -sin(thetaRaw), and the crest is theta = 0) and peaks ~0.9 rad
  //    SHOREWARD of it. That is the already-gone-over side — the water that
  //    should fall. The crest line itself is what the depth limit says must
  //    stand up, so nothing may pull it down. frontPhase was previously only
  //    a weak modulator here (mix(1.0, 0.72+0.82*frontPhase, anatomy)) and
  //    vanished entirely when u_breakShape = 0; the defect does not care
  //    about breakShape, so neither does the fix.
  //  * SCOPED TO THE BAND ABOVE THE BEND LINE and keyed to the height above
  //    it, not to h. Same 0.35*h_crest line #curl bends from, from the same
  //    crestCeilM authority, so the two mechanisms agree about where the lip
  //    starts. Below it the face is untouched and keeps standing.
  // Written as a FRACTION of that band, clamped below 1: a drop that could
  // exceed the band would invert the crest, which is the failure mode being
  // removed, not a stronger version of the effect. 0.80 is calibrated to
  // land the same violence on the front face as the old term did at the card
  // day (0.80*dyD ~ 3.9 m against 3.0*hM = 5.9 m) while leaving the crest at
  // its ceiling; the 0.28/3.0 ratio of the #look=full arm is preserved.
  // MEASURED AFTER: pocket fill 0.78 -> 1.08 (per clock 1.12/1.11/1.08/1.01),
  // neighbours unchanged at 1.05 — which is the calibrated norm, not 1.0:
  // crestCeilM is a reference height and non-breaking water sits just over it.
  //
  // #drop=legacy restores the pre-fix term verbatim for the A/B. Uniform
  // branch, not a mix, so each arm is exact (the #curl precedent above).
  float yBendD = 0.35*crestCeilM(depQ, KsQ);
  float dyD    = max(h - yBendD, 0.0);
  float dropMag;
  if (u_legacyDrop > 0.5) {
    dropMag = mix(3.0, 0.28, connectedLook)
            * pocket * plunge * hM * lipJit
            * mix(1.0, 0.72 + 0.82*frontPhase, anatomy);
  } else {
    dropMag = clamp(mix(0.80, 0.075, connectedLook)
                    * pocket * plunge * lipJit * frontPhase, 0.0, 0.85) * dyD;
  }
  if (!(dropMag == dropMag)) dropMag = 0.0;   // NaN guard (house rule)
  h -= dropMag * legacyLip;

  // ---- #curl: the lip overturns (2026-08-18, flag-gated, default OFF) ----
  // WHY A BEND AND NOT MORE THROW. Everything above this line is a
  // single-valued height field plus a horizontal offset. ocean()'s forward
  // pitch is a PHASE SKEW (theta -= skew*sin(theta)): it can drive the front
  // face toward vertical and can never pass it, because an overhang is
  // multivalued in z and no reparametrisation of a single-valued h(theta) is.
  // The choppy term CAN fold the MESH (that is what S > 1 means, and the
  // shipped renderer does reach it at Sewers), but it folds symmetrically
  // about the crest, and the throw/drop pair above then TRANSLATES the crest
  // band without preserving its thickness — worse, dropMag subtracts up to
  // ~3*hM at the pocket, so the shipped wave is at its FLATTEST exactly where
  // it should be at its tallest. Measured at Sewers, x = -104, sim 36: the
  // pocket crest stood 5.5 m against 8.3 m on the same wave one station away.
  // That is the "smooth rounded dune / thin shell" read (Andy, 2026-08-18).
  //
  // A plunging lip is a BEND: the upper face curves forward onto a circular
  // arc of radius R, the jet leaves the crest tangentially and comes over. The
  // classical bend deformer is exact and cheap — a point dy above the bend
  // line travels to arc angle th = dy/R:
  //
  //     dz = dy*(1 - cos th)/th ,   y = yBend + dy*sin(th)/th
  //
  // Three properties matter here, and they are why this replaces the rotation
  // that was tried first (FALSIFIED, see below):
  //   * it NEVER LIFTS. sin(th)/th <= 1, so no vertex ends higher than it
  //     started; the crest lowers as it pitches, which is what a real one does.
  //   * arc length is preserved, so the band KEEPS ITS THICKNESS — the curl
  //     projects as a tube with volume rather than a zero-thickness sheet.
  //   * it overhangs where the face is steeper than 1/sin(th). dz'/dz0 =
  //     1 + sin(th)*dh/dz0, and dh/dz0 is strongly negative on a cusped face,
  //     so past ~90 deg of bend the map z0 -> z folds by construction.
  //
  // FALSIFIED, 2026-08-18: a rigid rotation of the crest band about a pivot on
  // the crest line (phi up to 2.35 rad, pivot 0.12-0.45*hCrest). A rotation
  // lifts everything seaward of its pivot by -dz*sin(phi), and since h falls
  // going seaward while that lever grows, the two nearly cancel — the crest
  // came out as a FLAT-TOPPED SLAB, a rectangular block sitting on the water
  // (scratchpad evidence/curl, sewers_cliff_sim36_curl-on). Narrowing the
  // seaward tail to 0.55 sigma did not fix it (apex 8.8 -> 12.4 m, +41% over
  // the depth-limited ceiling). The bend has no pivot and therefore no lever.
  //
  // UNIFORM BRANCH, not a mix: with the flag off the shipped image must be
  // bit-identical, and the bend is only the identity to within float rounding.
  // The branch is uniform, so the default path pays nothing for this.
  if (u_curl > 0.5) {
  // Displayed crest height at this station — the depth-limited ceiling, shared
  // with the crest-height instrument and with dropMag's bend line above
  // (crestCeilM). No new authority: the same KsQ/depQ the excess gate uses.
  float hCrest = crestCeilM(depQ, KsQ);
  // Classic surf silhouette: a broader crown turns into an elliptical hook.
  // Character only: the same depth ceiling, pocket and impact clock still
  // decide its height, position and life. Pure spillers stay exactly circular.
  // No extra surface or independent crest; aeration still respects section gaps.
  float classicLip = clamp(u_classicWave, 0.0, 1.0)
                   * plunge;
  // WHERE THE BEND STARTS. Below this the face is untouched, so it keeps
  // standing while the lip goes over it; above it the water curves forward.
  float yBend  = 0.35*hCrest;
  if (h > yBend) {
    float dyB = h - yBend;
    // WHICH water bends: only near the crest line. The crest at this station
    // is at theta = 0, and rayPhase grows shoreward at k, so the crest sits
    // theta/k_z metres away in z. k_z is the SHORE-NORMAL component — crests
    // are oblique by swellPhi, so the along-z spacing is k*cos(phi), floored
    // (a 76 deg swell would otherwise put the crest at infinity).
    float kz     = max(kk*cos(swellPhi()), 0.25*kk);
    float thetaW = mod(thetaRaw + PI, 2.0*PI) - PI;    // wrapped to (-PI, PI]
    float dzC    = -thetaW/max(kz, 1e-3);              // + shoreward of the crest
    // xi sets CHARACTER, exactly as it does for the foam: a plunging lip is
    // COMPACT and thrown clear of the face, a spilling one barely overturns
    // and smears along the crest. Same Battjes 0.45-1.25 smoothstep the rest
    // of the lip machinery uses. Scaled BY THE CREST HEIGHT rather than fixed
    // in metres — a jet is a fraction of the wave it comes off, so a small day
    // must not throw a curtain sized for a big one.
    float sigZ  = clamp((mix(0.85, 0.50, plunge) + 0.12*classicLip)*hCrest, 2.5, 10.0);
    float bandZ = exp(-(dzC*dzC)/(2.0*sigZ*sigZ));
    // HOW HARD it bends. 1/R in units of the crest height, so the barrel
    // radius scales with the wave: 0.30 at pure spilling (a crest that rounds
    // over, ~11 deg of bend at the top) and 2.60 at full plunge (R ~ 0.38
    // hCrest, ~97 deg at the top — past vertical, the lip is over).
    // HOW FAR PAST THE LIMIT the wave is — the same breaking excess the phase
    // skew keys off (MODEL.md 2.2), so the overturn arrives when and where the
    // model already says the wave is breaking, and takes its size dependence
    // through the same route. pocket keeps it attached to the TRAVELLING
    // breakpoint, so the lip peels down the point with the zipper.
    // FALSIFIED FIRST CUT: smoothstep(0.95, 1.40, excessQ) as the gate. It
    // reads like the right shape and is self-defeating — AT the break line
    // excess is ~1.0 by construction (that locus IS H0*Ks = gamma*h), so it
    // evaluated to 0.03 exactly where pocket = 1, and only reached 1.4 well
    // inshore where pocket had already decayed. Measured at Second Peak,
    // sim 36/48: best station pocket 0.99, overturn 3.4 deg. Linear clamp
    // instead, the same idiom as sizeGate above.
    float overGate = mix(1.0, clamp(excessQ, 0.0, 1.5), u_depthMix);
    // bendOnset: the bend obeys the zipper's causality and its impact cycle,
    // while the fold reach keeps the slower development ramp above. With the
    // #onset=0 revert this remains 1.0 (the old held-pose bend).
    float kEff = (mix(0.30, 2.60, plunge)/max(hCrest, 0.5))
               * overGate * pocket * bandZ * (0.80 + 0.30*lipJit) * bendOnset;
    kEff *= 1.0 + 0.32*classicLip;
    float th   = clamp(dyB*kEff, 0.0, 2.30);   // 132 deg; the mesh backstop
    // ---- over-fill earns overturn (#earn=0 reverts; 2026-08-25) ----------
    // THE DECISION on "crestCeilM is a reference height, not a clamp"
    // (TODO 2026-08-19, PSI_SPEC Phase 3): it stays a reference. Standing a
    // few percent over it is legal — the measured norm at month=card is
    // ~1.05 across all six mapped sites, and clamping was the old dropMag
    // world (and the facet-slab lesson: hard limits on fields make planes).
    // But water that is over the reference AND breaking may not simply
    // STAND; the over-limit height is routed into the bend instead. The
    // head block (fill 1.13, bend only 50 deg at the top vertex) is exactly
    // the case the multiplicative gates cannot reach: kEff decays with
    // pocket at the break head, so the tallest water gets the least bend.
    // A floor on the arc angle inverts that: from the bend's own map,
    // apex-back-at-the-ceiling means sin(th)/th = 0.65/(fill - 0.35), and
    // the floor is that angle — zero at fill <= 1 by construction, growing
    // with the over-fill, so over-fill EARNS overturn instead of standing.
    // sqrt(6(1-r)) inverts sin(th)/th to 3% over the working range; the
    // (1 + 0.22(1-r)) factor trims that to < 1.5% (checked r = 0.5..0.9).
    // Gates on the floor, each with a reason: pocket (breaking-ness — a
    // non-breaking crest over the reference keeps standing, which IS the
    // decision) and the bend's own plunge blend (character: a spiller's
    // over-fill crumbles at ~1/3 of the return angle rather than being
    // thrown — forcing the full return at Sharks would plunge-ify a spilling
    // wave, the invariant PSI_SPEC Phase 0 names). Deliberately NOT bandZ:
    // the head's apex sits OFF the crest phase line (forward pitch and chop
    // move the tallest water away from theta = 0), so bandZ is ~0.35 exactly
    // at the block — gating the floor by it reproduces the failure the floor
    // exists to fix (measured 2026-08-25: with bandZ in the gate the head
    // row was bit-identical across arms). The floor's own trigger already
    // scopes it: fill > 1 only happens on crest-top water, and pocket keeps
    // it at the travelling breakpoint.
    float fillQ  = h/max(hCrest, 0.5);
    float rNeed  = clamp(0.65/max(fillQ - 0.35, 1e-3), 0.0, 1.0);
    float thNeed = sqrt(6.0*(1.0 - rNeed))*(1.0 + 0.22*(1.0 - rNeed));
    float earnG  = smoothstep(0.10, 0.40, pocket) * mix(0.30, 1.0, plunge) * bendOnset;
    if (u_earn > 0.5) th = min(max(th, thNeed*earnG), 2.30);
    if (!(th == th)) th = 0.0;                 // NaN guard (house rule)
    // Stable arc form: the (1-cos th)/th and sin(th)/th factors are written
    // over th, not over kEff, so kEff -> 0 is the identity with no divide.
    float sTh = th > 1e-4 ? sin(th)/th : 1.0;
    float cTh = th > 1e-4 ? (1.0 - cos(th))/th : 0.0;
    // Widen the opening without lifting the crest. This authored ellipse
    // stretches the circular arc horizontally; it does not preserve arc length.
    // The existing wave-derived offset bound below still limits the mesh.
    off += waveDir * (dyB*cTh*(1.0 + 0.35*classicLip));
    h      = yBend + dyB*sTh;
    curl   = th/PI;   // hook for the lip-aeration path: turns of overturn
  }
  }
#ifdef TUBE
  // ---- the over-fill's outlet under the ribbon --------------------------
  // MEASURED 2026-09-24 (head station x=-49, sim 48): with the bend zeroed the
  // head block stood at fill 1.48 (11.3 m over a 7.6 m ceiling) where the
  // shipped bend had folded it to 1.07 — the earn floor was the only outlet
  // over-fill had, and "the crest is TALLER when nothing folds it" is the
  // documented regression. Under the ribbon that block is a white slab the
  // tube hides inside. So breaking water (pocket-gated, the earn floor's own
  // gate) takes a SOFT ceiling instead — tanh knee, C1, never a hard plane —
  // and the ceiling is CARVED ahead of the crest phase: a flat cap at 1.03
  // was measured to leave a 4 m mesa the jet lay inside (cavity 0.03 h_C).
  // The water above the carve is the jet, which the ribbon draws; the face
  // left behind falls as sqrt(dzC) — near-vertical at the lip, easing toward
  // the bend line 0.35 h_C — the concave face under a real lip. Behind the
  // crest phase the cap is flat. Gated by the same window as the cusp cap.
  float kzC  = max(kk*cos(swellPhi()), 0.25*kk);
  float dzCT = -(mod(thetaRaw + PI, 2.0*PI) - PI)/max(kzC, 1e-3);   // + shoreward of the crest phase
  if (tubeGate > 0.0) {
    float hCT   = max(crestCeilM(depQ, KsQ), 0.5);
    // The carve's horizontal extent follows the ribbon's own landing
    // (BREAKER_PROFILE_V2_2026-09-24 sec 5.5): the sqrt face was cut against
    // the 0.9 hC receiver, so its argument is dzCT over the profile's reach
    // (bpReach, displayed with the receiver's VIS anisotropy) normalised by
    // CURT_REACH — identical text-for-value where the reach IS 0.9 hC, and
    // compressed where the lip lands short (0.12 hC at Second Peak), so the
    // carve does not open a cavity ahead of a foot that is not there. Floored
    // at 0.05 hC so a zero-reach spiller (weight 0 anyway) divides by nothing.
    float cT     = wT/max(kk, 1e-4);
    float reachT = max(bpReach(u_xi, hCT/VIS, cT)*VIS, 0.05*hCT);
    float ceilF  = max(1.03 - 1.4*(sqrt(max(dzCT, 0.0)*CURT_REACH/reachT + 0.0004) - 0.02), 0.35);
    float kneeF = ceilF - 0.08;
    float overT = max(h/hCT - kneeF, 0.0);
    float e2T   = exp(-2.0*overT/0.08);                    // tanh, written out (GLSL ES has none)
    float softT = kneeF + 0.08*(1.0 - e2T)/(1.0 + e2T);
    float gCeil = tubeGate * smoothstep(0.10, 0.40, pocket);
    h = mix(h, min(h, softT*hCT), gCeil);
  }
#endif

  // ---- aerated lip (#lip=1, read by GRID_FRAG through u_lipAer) ----------
  // The curl was CLEAN GLASS: the fold above is pure geometry, every foam
  // term paints the surface band behind the line, and in field footage the
  // plunging lip is the whitest thing in frame — aerated water, born AT the
  // lip (Andy, 2026-08-18 live; hero-read criterion 3, "curl locatable").
  // Keyed to the fold's own mechanism variables, not to a screen-space band:
  //  * curtain — plunging overturn. Gated on the cusp parameter S = Sapp +
  //    Sover (pre-cap: the cap protects the mesh, not the physics claim) so
  //    aeration begins where convergence actually approaches the fold, and
  //    weighted by the applied lip throw normalized by the physical face
  //    height, which puts full white exactly on the thrown ribbon — BOTH
  //    sides of it, so the documented #look=full dark fold-underside facets
  //    (the "manta" class) are covered by the honest aerated curtain.
  //  * spill — low-xi crests aerate gently at the crest instead of throwing
  //    a curtain (Battjes): a capped pocket term, no S gate, so Sharks/
  //    Privates crumble white at ~a third of Sewers' curtain.
  // pocket carries env2/reef (lulls stay dark — no standing white stripe)
  // and the H_eff footprint; aerSize re-applies the sheltered-height
  // brightness the hM normalization divided out (identity at the 1.5 m
  // model-card day, the sizeAmp contract). breakMask: a section gap is line
  // transport, not a breaking crest — no aerated lip there. Early-out keeps
  // the texture fetches off the ~99% of vertices with no pocket.
  // THE CURTAIN KEY: how much of the lip has actually gone over. Which term
  // answers that depends on which mechanism is drawing the lip, and the two
  // contradicted each other until 2026-08-18. With #curl OFF the lip IS the
  // throw, so the applied throw normalized by face height is the honest key.
  // With #curl ON, throwMag is still computed but NEVER APPLIED (legacyLip = 0
  // — the lip bends onto an arc instead), so keying on it painted an aerated
  // curtain across water that has no lip in it. curl = theta/PI, the turns of
  // overturn the bend actually performed, is the same quantity measured on the
  // mechanism that is running; the bend already writes it (as vCurl) and this
  // is what it was written for. Full white by half a turn: past 90 deg the lip
  // is over and its underside is the aerated face. The 0.10 floor keeps the
  // long spilling tail of the bend (a few degrees, out where bandZ is dying)
  // from painting a standing white smear.
  float lipKey = u_curl > 0.5 ? smoothstep(0.10, 0.50, curl)
                              : clamp(throwMag / max(1.2*hM, 0.5), 0.0, 1.0);
#ifdef TUBE
  // With the bend zeroed, curl is 0 and the key above goes dark under the
  // ribbon. Key the grid's aeration off the profile weight at THIS station's
  // age instead (same clock as the ribbon), inside the pocket, so the water
  // the tube stands on is whitened where the tube is and nowhere else.
  // Crest band only (the bend's dzC construction): the face INSIDE the barrel
  // must stay dark water, so this whitens the lip seam, not the pocket. The
  // first cut keyed on pocket alone and painted a 25 m white plate.
  if (tubeChar > 0.0) {
    float sigT = max(0.35*crestCeilM(depQ, KsQ), 1.0);
    float bandT = exp(-(dzCT*dzCT)/(2.0*sigT*sigT));
    lipKey = max(lipKey, 0.6 * breakerProfileWeight(ageT, xiAt(xz0.x)) * clamp(u_tube, 0.0, 1.0)
                         * smoothstep(0.20, 0.70, pocket) * bandT);
  }
#endif
  // With #curl ON the S-cusp factor is a SECOND authority on the same
  // question lipKey already answers ("has this water gone over"), left from
  // the throw era — and the two gates disagree exactly at the advancing
  // head, where the bend has folded real geometry (measured sim 43 x=30:
  // fold 10.9 m, curl 0.22) while Sapp+Sover has already fallen off its
  // 0.80 ramp (aer 0.94 -> 0.01 in 5 m). Because the head advances with the
  // zipper, that freshly-bent-never-whitened band is PERMANENT in the
  // head's frame: a bare glass plate riding ahead of the whitewater (live
  // report 2026-08-25, "alien ship following the wave"). One mechanism,
  // one gate: on the #curl arm the overturn count alone keys the aeration;
  // the lipKey 0.10 floor still leaves the very tip of a fresh lip glass,
  // which is what a real pitching lip is. The throw arm keeps the S factor
  // (its lip and its cusp are separate mechanisms, so the AND is earned).
  float aerCurtain = u_curl > 0.5 ? lipKey
                                  : smoothstep(0.80, 1.15, Sapp + Sover) * lipKey;
  float aerSpill   = 0.30 * pocket * (1.0 - plunge);
  aer = max(aerCurtain, aerSpill);
  if (aer > 0.003) {
    float aerSize = mix(1.0, clamp(u_H0*shelterAt(xz0.x)/1.5, 0.70, 1.40), u_depthMix);
    aer = clamp(aer * aerSize, 0.0, 1.0) * breakMask(xz0.x);
  } else {
    aer = 0.0;
  }
  if (!(aer == aer)) aer = 0.0;   // NaN guard (house rule)

  // guards: bounded (foam-front FD spikes must not shred the mesh), finite,
  // and faded with the skirt exactly like the height
  //
  // ---- SOFT KNEE (2026-08-22, #knee=0 reverts) --------------------------
  // THE BOUND WAS A FACET GENERATOR. This was min(offLen, OFF_MAX_M): every
  // vertex whose desired offset exceeded the bound was mapped onto the SAME
  // sphere of radius OFF_MAX_M, so relative displacement across the whole
  // over-limit neighbourhood collapsed to zero and the mesh rendered a PLANE
  // with a ruler-straight silhouette — the "white faceted slab on the crest"
  // (Andy, live, 2026-08-22).
  //
  // Measured at sewers/lineup sim 42 (27,000 samples, 45 transects, defaults):
  // the |off| histogram decays monotonically through the 16-18 m bin —
  // 1599 / 979 / 652 / 504 / 430 / 247 — and then SPIKES to 1135 in 18-20 m,
  // with 892 samples (3.3%) at >= 19.5 m and max exactly 20.00. A tail does
  // not do that; a pile-up against a wall does. Those vertices carry mean
  // pocket 0.222 against 0.042 for the field at large, i.e. they sit on the
  // breaking crest, which is where the slab is seen.
  //
  // NOT THE LIP THROW, and this change does not pretend to fix that argument.
  // #curl=1 computes throwMag and never applies it (legacyLip = 0) and caps S
  // at 1.0: the pile-up goes 892 -> 922, i.e. unchanged. #look=full, which
  // drops the broad approach term Sapp 0.42 -> 0.22, halves it: 892 -> 400.
  // So the DRIVER is Sapp. That is a taste call about how much the approach
  // should converge and it belongs to the #look unbundling, not here.
  //
  // What this change does is mechanical and orthogonal: keep the SAME bound,
  // remove the CORNER. Identity below the knee, then tanh-saturating to
  // OFF_MAX_M:
  //
  //     |off| <= k :  |off|
  //     |off| >  k :  k + (M - k)*tanh((|off| - k)/(M - k))
  //
  // Three properties are the reason it is this map and not a rescale:
  //   * C1 at the knee (tanh'(0) = 1), so nothing kinks where it engages;
  //   * STRICTLY MONOTONIC above it, so distinct desired offsets stay
  //     distinct — the neighbourhood keeps its relative displacement and
  //     compresses instead of flattening, which is the whole point;
  //   * it never REACHES M, so the mesh backstop the hard clamp existed for
  //     is strictly tighter than it was, not looser.
  // k = 15 m leaves 94.3% of samples bit-identical (measured: 5.74% of
  // samples exceed 15 m). tanh is written out because this material compiles
  // as GLSL ES 1.00 (three.js ShaderMaterial, no glslVersion: GLSL3), where
  // tanh() does not exist.
  //
  // ---- MEASURED AFTER, AND IT IS A PARTIAL FIX. Do not read it as more. ----
  // Same rig, same clocks, three arms in one build:
  //   hard clamp   : 892 samples >= 19.5 m (3.30%), 2 sitting exactly on 20.00
  //   soft knee k=15: 667 (2.47%), ZERO on the bound  -- -25%, and the
  //                   coincident-vertex population is gone by construction
  //   UNBOUNDED    : 1073 samples over 20 m, max 73.6 m
  // So the raw field genuinely wants to move up to 73.6 m on a ~5 m crest
  // band. The knee asymptotes at 20, so those 4% are no longer identical but
  // are still compressed into the last 2 m, and the faceted slab is still
  // visible from the lineup camera. The corner is gone; the crowding is not.
  //
  // THE ROOT CAUSE IS UPSTREAM OF THIS BOUND, in lam = S/(aEst*kk*kk).
  // The over-20 m samples carry mean pocket 0.317 against 0.042 for the field
  // at large (7.5x) at median y 1.84 m -- the mid-face under the pocket, where
  // Sover drives S toward 1.8 while aEst is modest. Re-measured on the
  // UNBOUNDED arm, so the numbers are not saturated (the first pass of this
  // A/B was run on clamped output, where two different S values both exceed
  // the bound and read identical -- that comparison could not have discovered
  // a difference and should not have been trusted):
  //   shipped                          1073 over 20 m, max 73.6, mean 4.49 m
  //   #curl=1     (S capped at 1.0)    1036 (-3%),     max 70.9, mean 4.31 m
  //   #look=full  (Sapp 0.42 -> 0.22)   519 (-52%),    max 60.0, mean 2.70 m
  // Sapp is confirmed as the driver on unsaturated data, and the cusp cap is
  // confirmed irrelevant to it. But even Sapp = 0.22 leaves a 60 m tail, so
  // halving the approach term is not a bound either. The next fix is to bound
  // lam IN ITS OWN TERMS -- against the local crest spacing, the Tessendorf
  // convention, which is a length the wave supplies -- rather than against a
  // magic 20 m in world space downstream of it.
  //
  // ---- THE CEILING IS THE WAVE'S, NOT A CONSTANT (#lamcap=0 reverts) -----
  // OFF_MAX_M = 20 m is a world-space number with no wave in it. It cannot be
  // right at two sizes at once, and it was measured above to be the wrong KIND
  // of bound: the field wants 73.6 m, so a constant ceiling can only decide how
  // hard to crush the overshoot, never whether the overshoot is legitimate.
  //
  // There is an exact length to bound against, and this function already
  // computes both of its factors. For off = lam*grad on h = a*cos(k*x),
  // dx/dx0 = 1 - lam*a*k^2*cos, so S := lam*a*k^2 = 1 is the cusp (the note at
  // S's declaration derives this). At the steepest point |grad| = a*k, so
  //
  //     |off| = lam*|grad| = (S/(a*k^2))*(a*k) = S/k
  //
  // i.e. S = 1 and |off| = 1/k are THE SAME STATEMENT, one written as a
  // dimensionless overturn knob and one as a length. 1/k = LAM/2pi is also the
  // Gerstner cusp radius, so this is the classical bound arriving twice.
  //
  // The bound therefore is |off| <= S/k -- "the displacement this much overturn
  // implies at this wavelength" -- and it is SCALE-FREE: it shrinks with the
  // shoaling wavelength on its own (LAM 90 m -> 66 m raises k by 1.36x and
  // tightens the ceiling by the same factor) and needs no size calibration.
  //
  // WHY THE FIELD EVER EXCEEDS IT, which is the actual defect: |off| is
  // lam*|grad| with the TRUE local gradient, while lam was solved from aEst,
  // a FLOORED amplitude ESTIMATE. Wherever the real slope outruns aEst*k --
  // chop riding a low-amplitude estimate, a foam-front FD spike, the trough
  // where aEst is on its floor -- the two disagree and the product runs away.
  // Bounding at S/k restores the identity the solve assumed. This is the same
  // mechanism as the documented trough-crease pathology (lam = S/(a*k^2)
  // amplifying chop where the amplitude estimate bottoms out), so the bound is
  // aimed at both and is measured against both below.
  //
  // STATED PLAINLY, so the next reader does not expect too much: at the POCKET
  // S is near its 1.8 cap and k is the deep-ish carrier, so S/k lands at
  // 19-26 m and this ceiling is close to the old 20 m there. It is not a cure
  // for the crest slab -- that is the Sapp calibration, measured above at -52%
  // and belonging to the #look unbundling. What it does own is everywhere S is
  // SMALL and the offsets were large anyway: the creases.
  //
  // ---- MEASURED. The prediction above is half right, and the half it gets
  // ---- wrong is in this change's favour, so read the numbers not the prose.
  // Three-arm A/B in ONE build at ONE clock (sewers, lineup, sim 42), which
  // separates this from the knee that shipped an hour earlier:
  //   1 old hard clamp, flat 20 m : mean |off| 3.90 m, 2203 fold points
  //   2 knee only,      flat 20 m : mean |off| 3.89 m, 2250 fold points
  //   3 knee + S/k ceiling        : mean |off| 2.75 m, 1280 fold points
  // Arms 1 and 2 are indistinguishable in the frame AND in the numbers -- the
  // knee alone changes nothing, which is what the earlier note already
  // conceded. Arm 3 is where the faceted slab leaves the frame.
  //
  // SIX CLOCKS, sewers (u_time driven directly; setSim needs a paint and
  // silently returns the same clock four times if you do not):
  //   t = 30/36/42/48/54/60 fold points 928/810/907/1106/674/938
  //                                  -> 500/365/531/ 482/359/524  (-41..-56%)
  //   mean |off| -25..-30% at every clock
  //   CREST HEIGHT BIT-IDENTICAL AT EVERY CLOCK: 8.28 / 8.59 / 9.72 / 8.71 /
  //   11.60 / 9.37 m. The fold reduction is not paid for in wave height, which
  //   is the failure mode this whole area keeps producing (see dropMag).
  //   Folded transects 91-100% -> 74-96%: it still folds. "A folding lip that
  //   z-fights beats a smooth mound" survives.
  //
  // AND IT DISCRIMINATES, which is the result worth keeping. At SHARKS
  // (xi 0.45, spilling, H0 1.0 -- plunge = 0, so Sover ~ 0 and the ceiling is
  // tight) fold points go 523/574/509 -> 83/85/75 at t = 36/42/48, an 84-85%
  // cut, folded transects 70% -> 39-48%, crest unchanged (4.15/4.50/4.24 m).
  // A spilling wave should not overturn, and now it mostly does not. So the
  // bound removes crease noise where the physics says there is no lip and
  // keeps the overturn where the physics says there is one -- from one length,
  // with no per-site tuning.
  //
  // u_offKnee : knee as a FRACTION of the live ceiling. 0 = hard clamp, the
  //             bit-identical pre-2026-08-22 revert (#knee=0). Default
  //             OFF_KNEE_FRAC. (It was metres for one commit; a fraction is
  //             the only thing that means anything against a moving ceiling.)
  // u_lamCap  : 1 = ceiling is min(OFF_MAX_M, S/k). 0 = the flat OFF_MAX_M.
  // u_offUnbound : no bound at all. INSTRUMENT — this is how the raw offset
  //             distribution was read. Not safe for the mesh; JS-only, there
  //             is deliberately no hash param for it.
  float offLen = length(off);
  float offMax = u_lamCap > 0.5
               ? min(OFF_MAX_M, S / max(kk, 1e-4))
               : OFF_MAX_M;
  float offTarget;
  if (u_offUnbound > 0.5) {
    offTarget = offLen;                          // instrument
  } else if (u_offKnee <= 0.0) {
    offTarget = min(offLen, offMax);             // hard clamp
  } else {
    float k = clamp(u_offKnee, 0.0, 1.0) * offMax;
    if (offLen <= k) {
      offTarget = offLen;                        // below the knee: identity
    } else {
      float span = max(offMax - k, 1e-3);
      float e2   = exp(-2.0*(offLen - k)/span);  // tanh, written out
      offTarget  = k + span*(1.0 - e2)/(1.0 + e2);
    }
  }
  off *= offTarget / max(offLen, 1e-6);
  if (!(dot(off, off) == dot(off, off))) off = vec2(0.0);   // NaN guard (house rule)

#ifdef BREAKING_BODY
  // GPU transects at the field-day crest found 7–9 m of white upper face
  // over only 0.6–1.4 m of drop: a tabletop, even with a rounded height term.
  // Earn changed none of those samples; turning approach convergence off
  // only widened the table. Give the already-aerated front its own compact
  // cross-section in the wave's physical height scale. The SAME crest,
  // permission, age and carrier amplitude own it; nothing new may break.
  if (u_bore > 0.0) {
    float bodyAge, bodyFrac;
    float bodyGain = boreWedgeAt(xz0, t, breakPermissionAt(xz0, t), bodyAge, bodyFrac);
    float bodyPhase = mod(rayPhase(xz0) - 2.0*PI*t/max(u_T, 1e-3) + PI, 2.0*PI) - PI;
    if (bodyGain > 0.001 && bodyPhase > -0.85 && bodyPhase < 1.80) {
      vec4 body = breakingBodyAt(xz0.x, bodyFrac, bodyAge, t);
      float depth = breakingBodyDepth(xz0.x, body.z, t);
      float q = clamp(abs(bodyFrac)/depth, 0.0, 1.0);
      float crestZ = breakingBodyCrestZ(xz0, t);
      // Quarter-circle shoulder: vertical drop selects horizontal reach.
      // Top stays at its original height; the front becomes steep and round
      // rather than raising another ridge. Lower dark face rejoins smoothly.
      // Radius belongs to the crest station, not each descending parcel.
      // Arc-varying radii reversed the front near the circle's flat toe,
      // hiding the rolling relief behind overlapping surface triangles.
      float crestRelief = breakingRollAt(xz0.x, 0.0, t).x;
      float radius = max(0.65*(2.0*carrierAmp)/max(VIS, 1e-3), 0.12)
                   * (0.82 + 0.36*crestRelief);
      float arcZ = radius*sqrt(max(q*(2.0 - q), 0.0));
      // Retain a small monotone source-space slope at the circle's toe.
      // Local carrier amplitude still varies down the face; without this
      // margin its shrinking radius can reverse an otherwise flat toe.
      // This adds horizontal reach only, anchored to the same source crest.
      float targetZ = crestZ + (bodyFrac >= 0.0 ? arcZ : -arcZ)
                    + 0.04*(xz0.y - crestZ);
      // fracB is a HEIGHT coordinate: after the skewed trough it can rise
      // again before the carrier half-cycle ends. A join keyed to fracB
      // reactivated there and inverted the grid (GPU-probed). The raw phase
      // run is monotone and ends this body before that lower-face return.
      float join = bodyPhase >= 0.0
                 ? 1.0 - smoothstep(1.05, 1.80, bodyPhase)
                 : 1.0 - smoothstep(0.25, 0.85, -bodyPhase);
      // Only the aerated shoulder is compacted. Continuing the circle's
      // saturated arc through the lower dark face made a vertical fascia.
      // The raw-phase envelope above still prevents trough reactivation.
      // Match the narrow aerated back edge too. Extending compaction into
      // the dark rear shoulder reversed the displaced grid as its blend
      // crossed the existing choppy projection (GPU transect regression).
#ifdef POCKET_SCOOP
      // #scoop: the lower join becomes a FILLET (lip-to-trough-curve). GPU
      // transects at Sewers found the right angle here: ~12 m of source face
      // compacted into ~3 m, then a 0.19 fracB join released the next metre
      // of source to its choppy position at a 3.9x stretch -- a vertical
      // shoulder standing on a 4-5 deg lower face. Below the toe the release
      // follows a quarter-circle in the face-height coordinate instead:
      // m(s) = 1 - sqrt(1 - (0.95 s)^2), normalised, s the fraction of the
      // fillet run below the toe. m'(0) = 0 keeps the drop leaving the toe
      // vertical (continuous with the circle's base) and m' grows smoothly,
      // so the face turns from the shoulder toward the flats over the whole
      // lower face rather than in the first few centimetres, which is what a
      // smoothstep release does once the setback is several times the
      // height it has to cover. 0.95 keeps m' finite at the far end (a
      // stretch on the flat water near the trough, never a compression).
      // Only the front side; the rear edge keeps its measured narrow join.
      float jFront = 1.0 - smoothstep(depth - 0.03, depth + 0.16, bodyFrac);
      float sF = clamp((bodyFrac - depth + SCOOP_FILLET_LEAD)/(SCOOP_FILLET_FRAC + SCOOP_FILLET_LEAD), 0.0, 1.0);
      float mF = (1.0 - sqrt(max(1.0 - 0.9025*sF*sF, 0.0)))/(1.0 - sqrt(1.0 - 0.9025));
      jFront = mix(jFront, 1.0 - mF, clamp(u_scoop, 0.0, 1.0));
      join *= bodyPhase >= 0.0
            ? jFront
            : 1.0 - smoothstep(0.025, 0.085, -bodyFrac);
#else
      join *= bodyPhase >= 0.0
            ? 1.0 - smoothstep(depth - 0.03, depth + 0.16, bodyFrac)
            : 1.0 - smoothstep(0.025, 0.085, -bodyFrac);
#endif
      // Established aerated water has a compact body, even on a smaller set.
      // The same finite onset establishes its opaque material. Raw gain
      // still controls physical relief/amplitude; applying it again here
      // left a broad glass tabletop under an opaque foam blanket.
      float compact = breakingBodyEstablished(bodyGain)
                    * body.w * join * min(u_bore, 1.0);
      // A turning/airborne lip retains the bend's horizontal projection.
      // This body owns the returned, attached front after that curl releases.
      compact *= 1.0 - smoothstep(0.10, 0.30, curl);
      // Compact both horizontal coordinates coherently. Keeping the old
      // lateral choppy shear while strongly compressing z made the full XZ
      // Jacobian negative even where each z transect remained monotone.
      off.x = mix(off.x, 0.0, compact);
      off.y = mix(off.y, targetZ - xz0.y, compact);
#ifdef POCKET_SCOOP
      scoopHold = compact;
#endif
    }
  }
#endif

#ifdef POCKET_SCOOP
  // ---- the pocket scoop (#scoop=1, lip-to-trough-curve; default OFF) ----
  // Slide the lower front face back toward the crest along the local wave
  // ray: the face goes concave under the head and the stretch below the
  // window's peak eases the toe into the flats. Window and reach live in
  // model-glsl.js beside their derivation (fold bound included); the ray is
  // the gradient of the same rayPhase the crest lines are drawn from, so the
  // slide follows refraction and the contour bow. Applied after every other
  // horizontal term so it composes with the choppy convergence, the bend and
  // the attached body rather than replacing any of them.
  if (u_scoop > 0.0) {
    float eR = 2.0;
    vec2 gPh = vec2(rayPhase(xz0 + vec2(eR, 0.0)) - rayPhase(xz0 - vec2(eR, 0.0)),
                    rayPhase(xz0 + vec2(0.0, eR)) - rayPhase(xz0 - vec2(0.0, eR))) / (2.0*eR);
    float gLen = length(gPh);
    if (gLen > 1e-5) {
      float reach = pocketScoopReach(scoopAmp, kk, scoopExcess, plunge, u_scoop);
      vec2 scoopOff = -(gPh/gLen) * reach * pocketScoopWindow(scoopTheta)
                    * (1.0 - clamp(scoopHold, 0.0, 1.0));
      if (dot(scoopOff, scoopOff) == dot(scoopOff, scoopOff)) off += scoopOff;
    }
  }
#endif

  foam   *= fade;
  pocket *= fade;
  crest  *= fade;
  aer    *= fade;
  return vec3(xz0.x + off.x*fade, h*fade, xz0.y + off.y*fade);
}

// Terrain wins wherever the seabed stands above the water surface. Applied
// after choppyPos so the bed never inherits the wave's horizontal
// displacement, and applied identically to the FD taps so normals stay
// correct across the waterline instead of shearing along it. With
// u_depthMix = 0 the bed sits at -999 m and can never win, so presets with no
// bathymetry behind them render exactly as before.
// Highest the displayed surface can reach ON DRY GROUND, metres above still
// water. Not the open-water crest bound: where the bed is already above the
// waterline the wave is depth-limited to nothing, so the only thing that can
// still arrive is the set's water pull-back — setupLiftM, capped at
// 0.3*H0*VIS = 2.88 m at the H0 3.0 m ceiling, and confined shoreward of the
// 2 m contour. 6 m is a bit over 2x that cap.
// Calibrated, not guessed: at the first cut (16 m, the open-water crest bound)
// this test fired on 0-11.6% of vertices and 0% at three spots — measurably
// useless. Above 6 m it covers 19-42% of each patch. The swash check
// (npm run check:swash) is the guard: it measures the breathing waterline
// directly, so clipping the run-up would show up as a breathe regression.
uniform float u_landSkipM;   // = CREST_CEIL_M; huge value disables the skip

vec3 surfacePos(vec2 xz0, float t, out float foam, out float pocket,
                out float brk, out float crest, out float land,
                out float aer, out float curl){
  // Bed FIRST (2026-08-12 perf). This used to run choppyPos — five ocean()
  // evaluations — and only then discover the bed was above it and throw the
  // whole result away, on every vertex over dry land, three times per vertex
  // (main() calls this for P, Px and Pz to build the FD normal). The app is
  // vertex-bound (GPU timing 2026-08-12: cost is linear in water-grid
  // triangles, near-flat in pixels), and 20-44% of each patch is dry ground,
  // so that was the single largest pure waste in the frame.
  // Above CREST_CEIL_M no wave can reach, so the answer is known without the
  // wave: bit-identical output, minus the work.
  float bedY = mix(-999.0, bedElevM(xz0) - u_waterLevel, u_depthMix);
  if (bedY > u_landSkipM) {
    foam = 0.0; pocket = 0.0; brk = 0.0; crest = 0.0; aer = 0.0; curl = 0.0;
    land = 1.0;
    return vec3(xz0.x, bedY, xz0.y);
  }
  vec3 P = choppyPos(xz0, t, foam, pocket, brk, crest, aer, curl);
  land = 0.0;
  if (bedY > P.y) {
    P = vec3(xz0.x, bedY, xz0.y);
    land = 1.0;
    // No surf on dry sand — and no overturn either: max(bed, water) is what
    // keeps the shoreline a consequence, so a thrown lip that lands below the
    // bed is clamped to the bed here exactly like every other wave term.
    foam = 0.0; pocket = 0.0; brk = 0.0; crest = 0.0; aer = 0.0; curl = 0.0;
  }
  return P;
}

#ifdef BREAKING_BODY
// Resolve the curtain's intended reach ON the displaced receiving surface.
// A forward SOURCE offset is not a forward contact after the lip folds:
// the old 0.9-height source point was above and behind the drawn tip. Keep
// the shared event frame/clock, but invert the receiving branch in drawn
// space. The same resolver is available to curtain and splash consumers.
// sourceZ is the actual receiving material point; valid is zero when no
// lower, forward water is found on this crest's front. Never clamp its y.
vec3 breakerSurfaceContactAt(float x, float t, vec3 tip, vec4 frame,
                            out float sourceZ, out float valid){
  float hPhys = frame.y/max(VIS, 1e-3);
  float targetZ = tip.z + CURT_REACH*hPhys;
  // A descending sheet reaches the lower shoulder, not a neighbouring
  // almost-level top sample. This fraction is character within the existing
  // face scale; the returned point itself is always the actual water.
  float targetY = tip.y - 0.35*frame.y;
  float kz = max(kLocalAt(vec2(x, frame.w))*cos(swellPhi()), 1e-3);
  float span = min(0.28*2.0*PI/kz, 12.0*max(hPhys, 0.25));
  float lo = frame.w, hi = frame.w;
  float f,p,b,c,l,a,k;
  vec3 contact = surfacePos(vec2(x, frame.x), t, f,p,b,c,l,a,k);
  sourceZ = frame.x;
  valid = 0.0;
  for (int i = 1; i <= 12; i++) {
    hi = frame.w + span*float(i)/12.0;
    vec3 candidate = surfacePos(vec2(x, hi), t, f,p,b,c,l,a,k);
    if (candidate.z >= targetZ && candidate.y <= targetY && l < 0.5) {
      contact = candidate;
      valid = 1.0;
      break;
    }
    lo = hi;
  }
  if (valid > 0.5) {
    // Refine the first forward/lower receiving branch, so contact does not
    // hop between coarse scan samples as the crest moves through the grid.
    for (int i = 0; i < 5; i++) {
      float mid = 0.5*(lo + hi);
      vec3 candidate = surfacePos(vec2(x, mid), t, f,p,b,c,l,a,k);
      if (candidate.z >= targetZ && candidate.y <= targetY && l < 0.5) {
        hi = mid;
        contact = candidate;
      } else lo = mid;
    }
    sourceZ = hi;
  }
  if (!(dot(contact,contact) == dot(contact,contact))) { contact = tip; valid = 0.0; }
  return contact;
}
#endif
`;

export const BREAKING_SAMPLE_GLSL = `#ifdef BREAKING_BODY
// Allocate the existing grid samples to crests. This changes only WHERE the
// canonical surface is evaluated, not its shape, clock or physical field.
// The phase map p -> p + .70*sin(w*t-p) has derivative >= .30. Edge fading
// in phase (four radians, |edge'| <= .375) keeps the complete derivative
// >= 1 - .70 - .70*.375 = .0375, even at a Psi boundary: no mesh inversion.
// Invert the SAME piecewise-linear phase table ocean reads, rather than use
// local k as though the shoaling phase were globally linear. Eight binary
// steps find adjacent entries in the 256-entry table; interpolation is exact.
vec2 breakingSampleXZ(vec2 source, float t){
  float coast = coastCurve(source.x);
  float zc = source.y + coast;
  if (zc <= u_refrZ.x || zc >= u_refrZ.y) return source;
  float zLo = u_refrZ.x - coast, zHi = u_refrZ.y - coast;
  float phaseLo = rayPhase(vec2(source.x, zLo));
  float phaseHi = rayPhase(vec2(source.x, zHi));
  if (!(phaseHi > phaseLo + 1e-4)) return source;
  float phase = rayPhase(source);
  float edge = min(smoothstep(0.0, 4.0, phase - phaseLo),
                   smoothstep(0.0, 4.0, phaseHi - phase));
  float target = phase + 0.70*edge*sin(2.0*PI*t/max(u_T, 1e-3) - phase);
  float lo = 0.0, hi = 255.0;
  for (int i = 0; i < 8; i++) {
    float mid = floor(0.5*(lo + hi));
    float zMid = mix(zLo, zHi, mid/255.0);
    float pMid = rayPhase(vec2(source.x, zMid));
    if (pMid < target) lo = mid; else hi = mid;
  }
  float a = mix(zLo, zHi, lo/255.0), b = mix(zLo, zHi, hi/255.0);
  float pa = rayPhase(vec2(source.x, a)), pb = rayPhase(vec2(source.x, b));
  if (!(pb > pa + 1e-7)) return source;
  float z = mix(a, b, clamp((target - pa)/(pb - pa), 0.0, 1.0));
  return vec2(source.x, z);
}
#endif`;

export const GRID_VERT = `
uniform float u_sea;
${SURFACE_PRELUDE}
${VARYINGS}
${SURFACE_GLSL}
${GERSTNER_SEA_GLSL}

${BREAKING_SAMPLE_GLSL}

void main() {
  // geometry is authored in world metres on the XZ stage (see main.js), so
  // position.xz IS the model coordinate — no extra transform to keep in sync
  vec2 xz = position.xz;

  // Normals by finite differences on the DISPLACED positions (spec M2) — the
  // height-only FD of M1 is blind to the fold. Forward differences at one
  // core cell: central would push the (already 3x M1) vertex cost to 5x for
  // a half-cell phase shift invisible at ~1.2 m cells.
  // Tap 0 is the vertex, 1 and 2 its +x and +z neighbours. One surfacePos()
  // call site in an un-unrollable loop: see choppyPos for why.
  // Under BREAKING_BODY the tangents follow the same adaptive sampling map as
  // the vertices. Keeping the old 1.6 m FD after compression would erase the
  // resolved rounded cap.
  float foam = 0.0, pocket = 0.0, brk = 0.0, crest = 0.0, land = 0.0, aer = 0.0, curl = 0.0;
  vec3 P = vec3(0.0), Px = vec3(0.0), Pz = vec3(0.0);
  int surfaceTaps = u_cell.x > 0.0 ? 3 : 1;   // always 3
  for (int i = 0; i < surfaceTaps; i++) {
    vec2 tapXZ = position.xz + (i == 1 ? vec2(u_cell.x, 0.0) : i == 2 ? vec2(0.0, u_cell.y) : vec2(0.0));
#ifdef BREAKING_BODY
    tapXZ = breakingSampleXZ(tapXZ, u_time);
#endif
    float fT, pT, bT, cT, lT, aT, kT;
    vec3 Pt = surfacePos(tapXZ, u_time, fT, pT, bT, cT, lT, aT, kT);
    if (i == 0) {
      P = Pt; xz = tapXZ;
      foam = fT; pocket = pT; brk = bT; crest = cT; land = lT; aer = aT; curl = kT;
    } else if (i == 1) Px = Pt;
    else Pz = Pt;
  }
  vec3 N = cross(Pz - P, Px - P);            // +y up for an unfolded surface
  if (!(dot(N, N) > 1e-12)) N = vec3(0.0, 1.0, 0.0);   // degenerate fold cell
  N = normalize(N);

  // boil slick — mirrors ocean()'s internal boil dome (same constants); passed
  // down as a varying so both stages can damp ripple detail over the glass
  vec2 boilPos = vec2(-22.0, -coastCurve(-22.0) - 8.0);   // matches ocean()'s boil
  float boil = exp(-dot(xz - boilPos, xz - boilPos)/(2.0*5.5*5.5));

  // kelp slick — same damping mechanism as the boil dome, one stop weaker.
  // A canopy is a viscous surface load: it flattens the short ripple it floats
  // in without stopping the swell underneath, which is why kelp beds read as
  // smooth dark patches in every aerial of this coast (VISUAL_GROUND_TRUTH.md
  // item 5). Not passed down as a varying: the fragment recomputes it, because
  // the mask carries a ~16 m noise octave that grid-rate interpolation of a
  // varying would smear into a wash.
  float kelp = kelpMask(xz, mix(99.0, waterDepthM(xz), u_depthMix));

  // fine displacement octaves at reduced amplitude (spec: "full detail lives
  // in normals"); damped in foam and over the boil, matching the fragment.
  // Sampled at the DISPLACED xz so the vertex bump and the fragment's
  // detailGrad (which reads vWorldPos.xz) stay the same field.
  float fade = farFadeAt(xz);
  float vAmp = 0.16 * (0.5 + 0.5*u_chop)
             * (1.0 - 0.85*clamp(foam, 0.0, 1.0)) * (1.0 - 0.9*boil);
  // FFT height is in metres (rms ~0.16 m in the wind band); x2.0 puts its
  // vertex bump a little above the noise's ~2 cm rms so the near field has
  // some real relief. Kelp damps short capillary waves cleanly while long swells pass through.
  float bump = mix(detailH(P.xz, u_time) * (1.0 - 0.85*kelp), fftHeightDamped(P.xz, kelp) * 2.0, u_fft);
  P.y += bump * vAmp * fade * (1.0 - land);  // sand doesn't ripple
  // 10-component directional Gerstner sea (backported from mavericks/src/water.js
  // commit e428339; #sea=0 reverts). Adds multi-directional cross-swell diamond
  // interference and sharp trochoidal crests over the open ocean while fading
  // cleanly out of the shallow swash, dry land, dense whitewater, boil and kelp.
  if (u_sea > 0.0 && land < 0.5) {
    float seaDepth = mix(1.0, smoothstep(0.6, 3.0, waterDepthM(xz)), u_depthMix);
    float seaW = u_sea * fade * (1.0 - land) * seaDepth
               * (1.0 - 0.85 * clamp(foam, 0.0, 1.0)) * (1.0 - 0.9 * boil) * (1.0 - 0.45 * kelp)
               * (0.45 + 0.55 * clamp(u_H0 / 1.5, 0.2, 1.8));
    if (seaW > 1e-4) {
      vec3 seaG = gerstnerSeaGradY(P.xz, u_time);
      float seaGain = seaW * VIS;
      P.y += seaG.z * seaGain;
      N = normalize(vec3(N.x - seaG.x * seaGain, N.y, N.z - seaG.y * seaGain));
    }
  }

  vWorldPos = P;
  vSourceXZ = xz;
  vNormal   = N;
  vFoam     = foam;      // choppyPos already far-faded the outs
  vPocket   = pocket;
  vCrest    = crest;
  vBrk      = brk;
  vBoil     = boil;
  vLand     = land;
  vCurl     = curl;   // aeration hook (see VARYINGS); 0 unless #curl=1
  vDepth    = mix(99.0, waterDepthM(xz), u_depthMix);
  vAerLip   = aer;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0);
}
`;

export const GRID_FRAG = `
uniform float u_time;
#ifdef FACETDEBUG
uniform float u_facetDebug;   // lip-facet diagnostic views, see the end of main()
#endif
#ifdef FOLDCULL
uniform float u_underside;    // 0 = cull the overturned sheet's underside seen from above (#underside=0)
#endif
${VARYINGS}
${MODEL_GLSL}
${SKY_GLSL}
${DETAIL_GLSL}
${KELP_GLSL}
${FOG_GLSL}
${UNDER_GLSL}
${WHITEWATER_MATERIAL_GLSL}

uniform float u_camUnder;   // 1 when the eye is below the water surface
uniform float u_matte;      // 1 = matte the unmodeled world (#matte=0 reverts)
uniform float u_crestRead;  // Track 5 crest-first read (face darkening + fresh-foam core); #crest=0 reverts
uniform float u_lipAer;     // aerated lip/curl whitening on the fold geometry; #lip=1 arms it (default OFF)
uniform float u_fidelityLook; // 0 current, 1 foam material, 2 + lifecycle/face/lip (#look=)
uniform float u_pathGeo;    // 1 = Beer-Lambert path along the refracted sun and view rays; #path=0 reverts to the steepF stretch
uniform float u_sheen;      // 1 = wet sand reflects sky and sun; #sheen=0 reverts to Lambert-only sand
uniform float u_cliff;      // 1 = Santa Cruz Purisima mudstone cliff face; #cliff=0 reverts to flat cliffCol
uniform float u_froth;      // 1 = lumpy foam normal/crevices, matte broken-water spec kill, foam AA, face streaks; #froth=0 reverts
uniform float u_fpf;        // 1 = foam noise octaves fade with pixel footprint; #fpf=0 reverts
uniform float u_churn;      // head churn gain (2026-09-10): the live head boils at ~3 Hz; #churn=0 reverts
uniform float u_sea;        // open-sea directional Gerstner gain (#sea=0 reverts)
uniform sampler2D u_foamFieldTex;   // persistent 256x256 GPU OceanFoamField (fresh, web, energy)
uniform vec4 u_foamFieldBounds;     // xMin, zMin, width, depth in stage metres
uniform float u_foamFieldMix;       // 1 = persistent OceanFoamField carpet; #foamfield=0 reverts

// Gradient noise, cellular Voronoi edge (F2 - F1), and footprint-antialiased fbm/lineAA
// backported from mavericks/src/water.js for crisp foam lace and artifact-free face streaks.
vec2 ggrad(vec2 i){
  float a = 6.2831853 * hash21(i);
  return vec2(cos(a), sin(a));
}
float gnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 0.5 + 0.75 * mix(
    mix(dot(ggrad(i), f), dot(ggrad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(ggrad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(ggrad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float cellEdge(vec2 p, float t){
  vec2 i = floor(p), f = fract(p);
  float f1 = 8.0, f2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 h = vec2(hash21(i + g), hash21(i + g + vec2(19.31, 7.13)));
      vec2 d = g + 0.5 + 0.42 * sin(t + 6.2831 * h) - f;
      float dd = dot(d, d);
      if (dd < f1) { f2 = f1; f1 = dd; }
      else if (dd < f2) { f2 = dd; }
    }
  }
  return sqrt(f2) - sqrt(f1);
}
float fbmAA(vec2 p, float foot){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * mix(0.5, vnoise2(p), 1.0 - smoothstep(0.25, 0.50, foot));
    p = p * 2.03 + vec2(17.1, 17.1);
    a *= 0.5;
    foot *= 2.03;
  }
  return s;
}
float lineAA(float lo, float hi, float d, float fw){
  float hi2 = max(hi, lo + fw);
  return (1.0 - smoothstep(lo, hi2, d)) * (lo + hi) / max(lo + hi2, 1e-6);
}

${FOAM_ROLLS}

// ---- modeled-domain provenance ----
// 1 where the model has authority, ramping to 0 where it does not: outside
// the stage rect (constants mirror STAGE_* in main.js and GRID_VERT), and —
// when a measured bed drives the water — outside the NCEI patch, whose edge
// is an extrapolation ramp, not data (BED_VERT flags the same boundary).
// The audit's instant-fake tells (far-field silvering, edge-of-bake junk, the
// featureless land blob) all live out there: the render should stop CLAIMING
// that region rather than keep dressing it. Ramps are hundreds of metres —
// this is a fade of assertion, not a drawn border.
// RADIAL, not rectangular (rewritten 2026-08-12). The first version took
// max(|xz - c| - half) per axis, which is a RECTANGLE: its ramp met the terrain
// along axis-aligned lines and drew a hard tan/grey edge straight across the
// land — the "goofy straight lines" this feature exists to help with, made
// worse once the DEM reached 9.4 km of coast. A radial falloff has no corners
// and no preferred direction, so the fade reads as distance, not as a border.
//
// Normalized to the MEASURED PATCH (u_bedRect), so the fade tracks the data
// actually held: it begins 62% of the way out and is full at the patch edge —
// with the 2026-08-12 extent that is a ~200-240 m ramp, hundreds of times the
// DEM residual, so no post grid can print itself along the boundary.
// Synthetic presets carry no patch and fall back to the stage ellipse.
float provenanceAt(vec2 xz){
  const vec2 STAGE_HALF   = vec2(320.0, 270.0);
  const vec2 STAGE_CENTER = vec2(0.0, 10.0);
  vec2 c = STAGE_CENTER, halfExt = STAGE_HALF;
  if (u_depthMix > 0.5) {
    c = 0.5*(u_bedRect.xy + u_bedRect.zw);
    halfExt = max(0.5*(u_bedRect.zw - u_bedRect.xy), vec2(1.0));
  }
  float r = length((xz - c) / halfExt);   // 1.0 on the ellipse through the edge
  float prov = 1.0 - smoothstep(0.62, 1.0, r);
  return mix(1.0, prov, clamp(u_matte, 0.0, 1.0));
}

// foam microstructure: rougher, higher-frequency than the water detail — foam
// is IN the surface (perturbs normals, receives sun), not painted on it
float foamBumpH(vec2 p, float t){
  // rotate the sample domain off-axis: value-noise lattice drift along x/y
  // reads as vertical streaking from the drone (M1 critique) — a ~37 deg
  // rotation breaks the alignment without touching the texture statistics
  p = mat2(0.80, -0.60, 0.60, 0.80) * p;
  return vnoise2(p*1.35 + vec2(t*0.25, -t*0.18)) * 0.65
       + vnoise2(p*3.30 - vec2(t*0.12,  t*0.09)) * 0.35;
}
// ---- footprint fade (2026-09-10) ----
// A value-noise octave with lattice spacing 1/f metres is undersampled once a
// pixel covers more than about half of that; past there it does not carve
// structure, it dithers. Textures get this for free from mipmapping. Procedural
// noise does not, and the drone frames (0.57 m/px) showed the ~1.1 m erosion
// octave as per-pixel salt on every foam edge. Fade each octave toward its
// mean as the footprint crosses its Nyquist band, so distant foam loses its
// fine structure the way a mipmapped texture would, not by turning to grain.
// fp is metres per pixel (max of the two screen derivatives of the sample
// coordinate). u_fpf = 0 returns 1 everywhere: the pre-fix A/B.
float octW(float f, float fp){
  float lattice = 1.0 / max(f, 1e-4);
  return mix(1.0, 1.0 - smoothstep(0.25*lattice, 0.60*lattice, fp), u_fpf);
}
float footprintM(vec2 p){
  return max(length(dFdx(p)), length(dFdy(p)));
}

vec2 foamGrad(vec2 p, float t){
  float e = 0.12;
  return vec2(
    foamBumpH(p + vec2(e, 0.0), t) - foamBumpH(p - vec2(e, 0.0), t),
    foamBumpH(p + vec2(0.0, e), t) - foamBumpH(p - vec2(0.0, e), t)) / (2.0 * e);
}

void main() {
  // COORDINATE OWNERSHIP. sourceXZ identifies the modeled water/material;
  // worldXZ identifies where that water was rasterized after choppy/curl
  // displacement. Phase, lifecycle, break attachment and foam material history
  // are Lagrangian and use sourceXZ. Bed/land, modeled-domain coverage,
  // lighting, fog and fine surface-normal detail are Eulerian and use worldXZ.
  vec2 sourceXZ = vSourceXZ;
  vec2 worldXZ = vWorldPos.xz;
  float fpS = footprintM(sourceXZ);
  float fpW = footprintM(worldXZ);
  float frothMpp = max(length(dFdx(vWorldPos)), length(dFdy(vWorldPos)));
  vec3 ngDx = dFdx(vNormal), ngDy = dFdy(vNormal);
  float ngVar = dot(ngDx, ngDx) + dot(ngDy, ngDy);
  float t = u_time;
  float dayDim = 0.26 + 0.74 * clamp(u_sunUp, 0.0, 1.0);
  float foamDay = 0.30 + 0.70 * clamp(u_sunUp, 0.0, 1.0);
  vec3 V = normalize(u_camStage - vWorldPos);
  float dist = length(u_camStage - vWorldPos);
  float boil  = clamp(vBoil, 0.0, 1.0);

  // ---- 0. land ----
  // The shore is not a backdrop card: it is the NCEI seabed wherever the bed
  // stands above the water surface, so the waterline is wherever depth crosses
  // zero. Beach-to-cliff by height above the water, wet-dark near the
  // waterline (the swash keeps the lower band saturated), matched to the
  // marine-layer reference in docs/research/VISUAL_GROUND_TRUTH.md.
  // STAIR-STEP (drone critique, 2026-08-11): this used to branch on the
  // interpolated vLand varying, which decides land vs water at GRID
  // resolution — the waterline stair-stepped along triangle edges and read as
  // texel blocks at 1x zoom. Re-threshold per fragment on the bilinear bed
  // elevation (the exact field the vertex land test displaced from) and widen
  // the crossing into a swash band: the boundary is now a smooth
  // fragment-space curve, and the band blends water into wet sand the way the
  // swash actually does. vLand still gates the vertex geometry; here it only
  // survives inside bedYf, so grid resolution no longer draws the line.
  // Height above the CURRENT lifted mean level, not still water: the setup
  // lift (MODEL.md 2.5) is what walks the waterline up and down the beach on
  // the set rhythm, and thresholding on still water here would pin the
  // visible line and erase the breathe the vertex geometry already performs.
  float bedYf = mix(-999.0, bedElevM(worldXZ) - u_waterLevel - VIS*setupLiftM(worldXZ, t), u_depthMix);
  float bedFoot = fwidth(bedYf);
  float landF = smoothstep(-0.22, 0.18, bedYf);   // swash band, ~0.4 m of elevation
  vec3 landCol = vec3(0.0);
  if (landF > 0.001) {
    float above = max(bedYf, 0.0);   // m above still water, fragment-exact
    // static swash-band wetness, unioned with the model's set-peak drying
    // band (call must precede the vec3 below, which hides the function)
    float wetness = max(1.0 - smoothstep(0.05, 1.30, above), wetSand(worldXZ, t));
    vec3 wetSand  = vec3(0.30, 0.27, 0.23);
    vec3 drySand  = vec3(0.60, 0.53, 0.41);
    vec3 cliffCol = vec3(0.52, 0.46, 0.36);
    vec3 albedo = mix(mix(drySand, wetSand, wetness), cliffCol,
                      smoothstep(1.8, 6.5, above));
    // Marine terrace (2026-08-12, "land mass styling"; palette MEASURED and
    // the cover model rebuilt 2026-09-05 against the photographic fixture in
    // docs/research/assets/pleasure-point-2026-09-05/). The 2026-08-12 pair
    // was invented, and what it got wrong was not value but hue: mean sRGB of
    // sunlit crops is iceplant mat (0.297, 0.288, 0.138) and dry grass
    // (0.467, 0.426, 0.245), against the old scrub (0.31, 0.33, 0.23) and
    // dirt (0.47, 0.42, 0.33). Values were close; the blue channel was ~0.09
    // too high in both, so the terrace read grey-olive where the place is
    // yellow-olive.
    //
    // Three cover classes, not two, because the fixture shows essentially no
    // bare dirt up here: bleached straw grass, Carpobrotus (iceplant) mat with
    // red anthocyanin tips, and coyote-brush clumps that read near-black at
    // this distance. Dirt is gone as a class — it was standing in for grass.
    // Still value structure only: no props, and the clump field is the one the
    // water and kelp already use, so the surfaces read as one scene.
    vec3 grassCol = vec3(0.47, 0.43, 0.25);   // measured: bleached straw
    vec3 iceCol   = vec3(0.30, 0.29, 0.14);   // measured: iceplant mat
    vec3 iceTip   = vec3(0.40, 0.20, 0.15);   // the mat's red tips
    vec3 brushCol = vec3(0.13, 0.16, 0.11);   // coyote brush, near-black here
    // The onset is RAGGED, not lower. First pass here read "the mat spills
    // over the brow" as "vegetation starts low" and dropped the ramp to
    // 3.2→5.4 m; the render went green almost to the sand, which the fixture
    // does not show — cliff-face-bench.jpg has mat on the plateau and the
    // top metre or two of the lip, then bare buff face, then talus. So the
    // 2026-08-12 elevation was about right and only its EDGE was wrong: a
    // fixed smoothstep traces a contour line along the DEM. Jitter the
    // threshold with a coarse field so the boundary is an irregular margin.
    float brow    = 7.0 + 2.0*vnoise2(worldXZ*0.09 + vec2(-2.3, 5.1));
    float terrace = smoothstep(brow, brow + 1.6, above);
    // Classes come off the RAW clump field, not off a saturated coverage
    // scalar: smoothstepping a value that is already pinned at 1 over most of
    // the terrace would have painted brush everywhere.
    float vclump = vnoise2(worldXZ*0.055 + vec2(7.7, -3.1))*0.6
                 + vnoise2(worldXZ*0.21)*0.4;
    float mat    = smoothstep(0.38, 0.62, vclump);
    float shrub  = smoothstep(0.72, 0.86, vclump);
    float tip    = smoothstep(0.55, 0.95, vnoise2(worldXZ*0.85 + vec2(3.3, 1.7)));
    vec3 cover = mix(grassCol, iceCol, mat);
    cover = mix(cover, iceTip, 0.30*tip*mat);
    cover = mix(cover, brushCol, shrub);
    albedo = mix(albedo, cover, terrace);
    float eL = 3.5;
    float hxL = bedElevM(worldXZ + vec2(eL, 0.0)) - bedElevM(worldXZ - vec2(eL, 0.0));
    float hzL = bedElevM(worldXZ + vec2(0.0, eL)) - bedElevM(worldXZ - vec2(0.0, eL));
    vec3 Nl = normalize(vec3(-hxL, 2.0*eL, -hzL));
    float steepL = 1.0 - clamp(Nl.y, 0.0, 1.0);
    // Santa Cruz Purisima mudstone cliff face (backported from mavericks/src/lane-cliff.js;
    // #cliff=0 reverts). Only affects steep bluff walls between the beach toe and the brow,
    // leaving sandy beaches and the measured Pleasure Point terrace vegetation untouched.
    float cliffFace = smoothstep(0.035, 0.16, steepL) * smoothstep(0.9, 2.2, above) * (1.0 - terrace) * u_cliff;
    float cliffWet = 0.0;
    if (cliffFace > 0.001) {
      float along = worldXZ.x * 0.83 + worldXZ.y * 0.56;
      float nBroad = vnoise2(vec2(along * 0.035, above * 0.11)) * 0.65
                   + vnoise2(vec2(along * 0.073, above * 0.23)) * 0.35;
      float nFine = vnoise2(vec2(along * 0.7, above * 2.6));
      float tFace = clamp((above - 0.3) / max(brow - 0.3, 1.5), 0.0, 1.0);
      // Weathered horizontal mudstone bedding with fwidth anti-aliasing so thin
      // seams fade smoothly instead of resolving into dotted lines from cliff/drone.
      float bedY = (above + (nBroad - 0.5) * 0.92 + along * 0.010) * 1.8;
      float layer = floor(bedY);
      float bedTone = vnoise2(vec2(layer * 0.56, along * 0.044));
      float seamDist = min(fract(bedY), 1.0 - fract(bedY));
      float bedPixel = fwidth(bedY);
      float seam = (1.0 - smoothstep(0.025, 0.10 + min(0.10, bedPixel), seamDist))
                 * (1.0 - smoothstep(0.09, 0.48, bedPixel));
      float exposed = vnoise2(vec2(along * 0.17, layer * 0.37));
      vec3 midRock  = vec3(0.42, 0.39, 0.33);  // olive-grey-brown lower/mid Purisima mudstone
      vec3 buffRock = vec3(0.66, 0.60, 0.49);  // pale cream-tan upper band
      vec3 soilLip  = vec3(0.30, 0.26, 0.21);  // thin dark soil lip under the brow
      vec3 footRock = vec3(0.20, 0.19, 0.18);  // wet brown-black rock at the waterline
      vec3 rock = mix(midRock, buffRock, smoothstep(0.35, 0.65, tFace + (nBroad - 0.5) * 0.27));
      rock *= (0.85 + 0.29 * bedTone) * (1.0 - 0.36 * seam * exposed) * (0.84 + 0.24 * nFine + 0.12 * nBroad);
      // Vertical joints and run-off stains.
      rock *= 1.0 - 0.26 * smoothstep(0.76, 0.95, vnoise2(vec2(along * 0.42, above * 0.06)));
      // Soil lip and patchy iceplant drape hanging over the brow.
      rock = mix(rock, soilLip, 0.85 * smoothstep(brow - 1.1 - 0.5 * nFine, brow - 0.25, above));
      float hang = 0.4 + 1.5 * vnoise2(vec2(along * 0.22, 5.0));
      float patchy = smoothstep(0.38, 0.55, vnoise2(vec2(along * 0.11, 9.0)));
      rock = mix(rock, iceCol * (0.82 + 0.36 * nFine), patchy * smoothstep(brow - hang, brow - hang + 0.5, above));
      // Wet dark foot at the bottom 1.5-2.5 m.
      cliffWet = 1.0 - smoothstep(0.9 + nBroad * 0.9, 2.2 + nBroad * 1.2, above);
      rock = mix(rock, footRock + rock * 0.16, cliffWet);
      albedo = mix(albedo, rock, cliffFace);
      // Tighter FD normal on the bluff wall so the rim and strata catch crisp light.
      float eC = 1.4;
      float hxC = bedElevM(worldXZ + vec2(eC, 0.0)) - bedElevM(worldXZ - vec2(eC, 0.0));
      float hzC = bedElevM(worldXZ + vec2(0.0, eC)) - bedElevM(worldXZ - vec2(0.0, eC));
      vec3 Nc = normalize(vec3(-hxC, 2.0*eC, -hzC));
      Nl = normalize(mix(Nl, Nc, 0.55 * cliffFace));
    }
    // roughen with the same noise field the water uses, so the two surfaces
    // read as one scene rather than two asset libraries. The third, sub-metre
    // octave is the blocky-sand fix: the two coarse octaves alone left the
    // 7 m DEM posts reading as evenly-shaded squares from the drone.
    float grain = vnoise2(worldXZ*1.7)*0.42 + vnoise2(worldXZ*0.42)*0.33 + vnoise2(worldXZ*6.1)*0.25;
    albedo *= mix(0.86 + 0.28*grain, 0.94 + 0.12*grain, cliffFace);
    float lamL = (0.42 + 0.58*clamp(dot(Nl, sunDir), 0.0, 1.0)) * dayDim;
    landCol = albedo * lamL;
    wetness = max(wetness, cliffWet * cliffFace);
    // WET SHEEN (2026-09-10, #sheen=0 reverts). Wetness so far only darkened
    // the albedo. What makes a beach read wet in a photograph is that the
    // saturated sand and the draining swash film REFLECT: a water-filled
    // surface has water's Fresnel response, blurred by the grain. Two terms,
    // both gated by the same wetness the albedo uses so no new boundary is
    // drawn: a sky reflection through Schlick on the fragment-FD land normal,
    // and a broad sun lobe. The film band (the lowest ~0.3 m above the lifted
    // waterline, where the last swash is still draining) is glossier than the
    // damp band above it: the reflection sharpens toward the water's edge, the
    // way the repo we borrowed this from drops roughness from 0.24 to 0.12
    // there. Real wet sand is a rough mirror, so the sky term is held to 0.55
    // of a true Fresnel to keep the beach a surface and not a second sea.
    float cosL  = max(dot(Nl, V), 0.0);
    float fresL = 0.02 + 0.98*pow(1.0 - cosL, 5.0);
    float film  = wetness * (1.0 - smoothstep(0.02, 0.30, above));
    float gloss = mix(0.30, 0.80, film) * wetness * (1.0 - terrace) * u_sheen;
    vec3 skyL = skyColor(reflect(-V, Nl), t) * 0.74;
    landCol = mix(landCol, skyL, clamp(fresL * gloss * 0.55, 0.0, 0.6));
    float RdotVL = max(dot(reflect(-sunDir, Nl), V), 0.0);
    landCol += vec3(0.90, 0.88, 0.84) * pow(RdotVL, mix(18.0, 60.0, film)) * 0.22 * gloss * u_sunUp;
  }
  if (landF > 0.997) {
    // solidly ashore: fog and return, skipping the whole water stack.
    // The modeled-domain matte applies HERE TOO — this early return used to
    // skip it, so unmodeled land stayed sharp while the water beside it faded
    // (the striped far cliff in the 2026-08-11 free-cam report). Same
    // treatment, same pre-fog placement as section 4.6 below.
    float provL = provenanceAt(worldXZ);
    if (provL < 1.0) {
      float lumaL = dot(landCol, vec3(0.299, 0.587, 0.114));
      vec3 matteL = mix(vec3(lumaL), vec3(0.55, 0.60, 0.61) * dayDim, 0.4);
      // Land fades HARDER than water (pow pulls the ramp earlier, floor 0.0
      // rather than 0.22): we model surf, not the town — inland the fade
      // should finish, not hover at 22%. The wider DEM means this now lands
      // on real coastline shape, which is what makes a full fade read as
      // marine layer instead of a missing asset ("don't render what we don't
      // model; real layout covers the gaps" — Andy, 2026-08-12).
      landCol = mix(matteL, landCol, pow(provL, 1.8));
      // FINISH the fade (island-fix follow-up): matteL preserves luminance, so
      // far land still showed terrain grain as a textured grey plain, and the
      // held-plateau silhouette printed a faint straight seam against the sky.
      // Below prov 0.35 converge on one flat haze tone — texture, and with it
      // every seam it could draw, ends before the geometry does.
      vec3 farToneL = mix(skyColor(vec3(-V.x, 0.0, -V.z), t), vec3(0.60, 0.63, 0.64), clamp(u_sunUp, 0.0, 1.0));
      landCol = mix(farToneL, landCol, smoothstep(0.0, 0.35, provL));
    }
    float dyL = max(u_camStage.y - vWorldPos.y, 0.0);
    vec3 colL = mix(landCol, skyColor(-V, t), fogAmount(dist, dyL, worldXZ, t));
    // From under water the beach is behind water, not air: without this the
    // strip at the waterline printed as a white seam across the dive view.
    if (u_camUnder > 0.5) colL = underFog(landCol*0.45, dist, -V);
    colL = pow(clamp(colL, 0.0, 1.0), vec3(0.92));
    gl_FragColor = vec4(colL, 1.0);
    return;
  }

  // foam mask: vFoam interpolates the model's bore mask across grid cells, so
  // its edges land on ruler-straight cell-aligned lines (M1 critique #5).
  // Erode per-fragment with drifting noise so the front dissolves into
  // fingers/lace instead of terminating on the grid.
  // Two-octave erosion, low frequency dominant: a single ~1 m noise aliases
  // into per-pixel dither from the drone (0.57 m/px up there) — the ~3 m
  // octave carries the fingering, the fine octave only roughens edges.
  //
  // AGE (foam critique, 2026-08-11): a constant-threshold erosion carved the
  // DECAYING aftermath field into hard polygonal plates with bright seams —
  // pack ice, not dissolving whitewater. Foam must change character with age,
  // not just density. tSince is the same seconds-since-the-crest clock
  // ocean()'s residue decays on (rayS comes with the spliced MODEL_GLSL), so
  // the fragment ages in lockstep with the model's own foam decay.
  float wA = 2.0*PI/u_T;
  float eC = 2.0;
  // Every wavePhaseAt() this shader needs, from ONE call site in a loop the
  // compiler cannot unroll (2026-12-29). Ten inlined copies overflowed the
  // stack of Direct3D's shader compiler on Windows, which took the browser's
  // GPU process down and left the page black. See choppyPos, same reason.
  //   0: this point   1-4: central differences   5, 6: the break line at x +/- eC
  vec2 lineXZp = vec2(sourceXZ.x + eC, breakLine(sourceXZ.x + eC));
  vec2 lineXZm = vec2(sourceXZ.x - eC, breakLine(sourceXZ.x - eC));
  float phaseHere = 0.0, linePhaseD = 0.0;
  vec2 pgFace = vec2(0.0);
  int phaseTaps = u_T > 0.0 ? 7 : 1;   // always 7
  for (int i = 0; i < phaseTaps; i++) {
    vec2 tapDir = i > 4 ? vec2(0.0)
                : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(-1.0, 0.0)
                : i == 3 ? vec2(0.0, 1.0) : i == 4 ? vec2(0.0, -1.0) : vec2(0.0);
    vec2 tapXZ = i == 5 ? lineXZp : i == 6 ? lineXZm : sourceXZ + eC*tapDir;
    float phaseT = wavePhaseAt(tapXZ, t);
    if (i == 0) phaseHere = phaseT;
    pgFace += phaseT*tapDir;
    linePhaseD += i == 5 ? phaseT : i == 6 ? -phaseT : 0.0;
  }
  pgFace /= 2.0*eC;
  float rawPhaseAge = mod(wA*t - phaseHere, 2.0*PI)/wA;
  // crestClockS ramps the sawtooth across its wrap: ageK below is a 0/1 LOOK
  // flip (erosion amplitude, threshold width, and a 2x aftermath multiplier),
  // so the raw mod() drew the hardest edge in the frame along the crest line.
  // See crestClockS in model-glsl.js for the measurement; #wrap=0 reverts.
  float tSince = crestClockS(rawPhaseAge);
  vec4 lifeC = breakerLifecycleAtX(sourceXZ.x, t);
  float wC = 2.0*PI/u_T;
  float dSdxC = abs(linePhaseD) / (2.0*eC);
  float pocketGateF = max(breakerCausalGate(lifeC.x),
                          breakerLeadGate(lifeC.x, dSdxC));
  float foamPocketF = vPocket * pocketGateF;
  // Active breaking front faces sit ahead of the crest (rawPhaseAge ~ T), so
  // suppress ageK graying right below the lip and in the active impact/bore.
  float frontBandF = exp(-0.5*pow((sourceXZ.y - lifeC.y)/max(2.8 + 0.90*lifeC.x, 2.8), 2.0));
  float activeFrontF = clamp((lifeC.z + 0.85*lifeC.w) * frontBandF * 1.6, 0.0, 1.0);
  float preCrestBreakF = smoothstep(u_T - 3.6, u_T - 1.4, rawPhaseAge)
                       * clamp(max(vBrk * smoothstep(0.15, 0.65, vPocket + 0.7*vCrest), foamPocketF), 0.0, 1.0);
  float freshFrontF = clamp(max(max(foamPocketF * 1.8, vAerLip * u_lipAer * 1.4),
                                max(activeFrontF, preCrestBreakF)), 0.0, 1.0);
  float ageK = smoothstep(1.2, 0.62*u_T, tSince) * (1.0 - freshFrontF);   // 0 fresh -> 1 aftermath
  float foamLook = step(0.5, u_fidelityLook);
  float fullLook = step(1.5, u_fidelityLook);
  // The folded grid is DoubleSide for the shipped renderer, but its underside
  // is exactly the detached manta/ribbon silhouette seen from the cliff. Full
  // treats the pitching edge as a visual hinge: show the continuous front
  // face and let the thin white crest below describe the lip.
  if (fullLook > 0.5 && !gl_FrontFacing) discard;
  // ---- fold underside cull (#underside=0, a BUILD flag; default draws it) --
  // LIP_FACETS_2026-09-24: the bright polygons at the heads are, to this
  // fragment, BACK faces seen from above — #facetdebug=1 paints them solid
  // red at both diagnostic poses, and the raw vertex normal there has
  // y ~ -1. With the eye above the water a visible back face cannot belong to
  // a single-valued heightfield (the view ray would have to enter the water
  // from below), so it is always the reverse side of an overturned sheet: the
  // Ng flip below lights it as a face and foam/aer, which paint both sides,
  // paint it white. Cull exactly that class — back face, eye above water, eye
  // above the fragment (V.y > 0). The barrel roof seen from inside the tube
  // has V.y < 0 and is kept; the dive view is already u_camUnder's. Define-
  // gated like ROLLER so the shipped program text is unchanged without the flag.
#ifdef FOLDCULL
  if (u_underside < 0.5 && !gl_FrontFacing && u_camUnder < 0.5 && V.y > 0.0) discard;
#endif
  // advect the erosion lattice shoreward with age: the aftermath pattern
  // smears with the swash instead of sitting on a static noise grid. The
  // mod() jump in tSince lands on the crest line, where foam is fresh and the
  // seam is repainted before it can read.
  vec2 axz = sourceXZ - vec2(0.0, 1.1)*min(tSince, 7.0);
  // footprint of the LAGRANGIAN coordinate: the erosion rides sourceXZ
  float er = mix(0.5, vnoise2(axz*0.35 + vec2(t*0.08, -t*0.05)), octW(0.35, fpS))*0.65
           + mix(0.5, vnoise2(axz*0.90 + vec2(t*0.10, -t*0.07)), octW(0.90, fpS))*0.35;
  // Dual-scale domain-warped Voronoi foam lace (mavericks cellEdge + lineAA/fbmAA):
  // dense freshChurn at impact/roller opens cleanly into crisp cellular bubble webs as ageK advances.
  float voroLace = 1.0;
  float voroOpen = 0.0;
  float voroWall = 1.0;
  float voroPatch = 1.0;
  if (u_froth > 0.0 && vFoam > 0.004) {
    vec2 lp = mat2(0.80, -0.60, 0.60, 0.80) * axz;
    vec2 warpC = vec2(fbmAA(lp * 0.085 + vec2(3.1, 1.7), fpS * 0.085),
                      fbmAA(lp * 0.085 + vec2(8.7, 5.2), fpS * 0.085)) - 0.5;
    vec2 cp = lp * 0.34 + warpC * 2.6;
    // Bend walls at the cell's own scale so holes read as torn bubble lace, never straight polygons.
    cp += (vec2(fbmAA(cp * 0.72 + vec2(1.7, 4.1), fpS * 0.24),
                fbmAA(cp * 0.72 + vec2(6.3, 2.9), fpS * 0.24)) - 0.5) * 1.45;
    float laceFoot = fpS * 0.34;
    float roughV = fbmAA(cp * 4.1 + vec2(2.0, 5.1), laceFoot * 4.1) - 0.5;
    float edgeC = cellEdge(cp, t * 0.18) + roughV * 0.24;
    float edgeF = cellEdge(cp * 2.25 + vec2(5.0, 2.3), t * 0.28) + roughV * 0.14;
    float patchN = fbmAA(lp * 0.12 + warpC * 1.3 + vec2(0.0, t * 0.02), fpS * 0.12);
    float patchM = smoothstep(0.26, 0.64, patchN);
    voroPatch = patchM;
    float farK = smoothstep(100.0, 380.0, dist);
    float vary = mix(0.65, 1.35, fbmAA(cp * 0.55 + vec2(7.1, 3.3), laceFoot * 0.55));
    voroOpen = smoothstep(0.10, 0.76, ageK) * (1.0 - 0.78 * freshFrontF);
    float w0 = mix(0.24, 0.040 + 0.045 * patchM, voroOpen) * vary;
    float w1 = mix(0.42, 0.135 + 0.095 * patchM, voroOpen) * vary;
    float fwE = 1.60 * laceFoot;
    float wall = lineAA(w0, w1, edgeC, fwE);
    float wallFine = lineAA(0.032, 0.115, edgeF, fwE * 2.25) * mix(0.90, 0.45, farK);
    wall = max(wall, wallFine * (0.45 + 0.55 * patchM));
    float cellVeil = 0.24 * smoothstep(0.36, 0.82, fbmAA(cp * 1.5 + vec2(9.0, 1.4), laceFoot * 1.5)) * patchM;
    wall = max(wall, cellVeil * (1.0 - 0.45 * voroOpen));
    wall = mix(wall, 0.22 + 0.58 * wall, 0.42 * farK);
    voroWall = clamp(wall, 0.0, 1.0);
    voroLace = mix(1.0, voroWall, voroOpen);
  }
  // FIELD-VIDEO PROBE (2026-08-15): real whitewater is a perforated material,
  // not a smooth translucent blur. Domain-warp three isotropic scales into
  // clumps, cells and pores. Fresh foam keeps mostly connected white mass;
  // aging raises the threshold so holes merge into lace. fwidth keeps the
  // threshold antialiased at the cliff camera instead of aliasing into glitter.
  vec2 cellQ = axz;
  float foamCell = 0.5;
  float materialCoverage = 1.0;
  // Uniform branch: the shipped/current renderer pays none of the five extra
  // noise samples. The experimental paths accept the fragment cost explicitly.
  if (foamLook > 0.5) {
    vec2 cellP = mat2(0.80, -0.60, 0.60, 0.80) * axz;
    vec2 cellWarp = vec2(
      vnoise2(cellP*0.12 + vec2(8.3, t*0.035)),
      vnoise2(cellP*0.12 + vec2(-5.7, -t*0.028))) - 0.5;
    cellQ = cellP + 5.5*cellWarp;
    foamCell = mix(0.5, vnoise2(cellQ*0.24 + vec2(t*0.08, -t*0.04)), octW(0.24, fpS))*0.52
             + mix(0.5, vnoise2(cellQ*0.72 - vec2(t*0.05,  t*0.03)), octW(0.72, fpS))*0.32
             + mix(0.5, vnoise2(cellQ*1.85 + vec2(-t*0.03, t*0.02)), octW(1.85, fpS))*0.16;
    float cellCut = mix(0.40, 0.60, ageK);
    float cellAA = max(fwidth(foamCell)*1.5, 0.018);
    float cellInk = smoothstep(cellCut - cellAA, cellCut + cellAA, foamCell);
    materialCoverage = mix(0.52 + 0.48*cellInk,
                           0.12 + 0.88*cellInk, ageK);
  }
  float foamM = clamp(vFoam, 0.0, 1.0);
  // SATURATION (ice-floe critique, 2026-08-11): where fresh sources overlap
  // (impact mound + bore + lip foam landing on the same spot) the summed mask
  // rides its clamp ceiling across whole regions; the threshold below then
  // saturates everywhere inside them and the erosion noise has nothing left
  // to carve, so overlap rendered as a solid hard-edged white plate (seen at
  // the right edge of drone frames). Soft-knee the sum instead of letting the
  // hard clamp be the ceiling: 1-exp(-1.55) ~ 0.79 puts fully summed foam
  // INSIDE the threshold ramp, so the stipple keeps carving at any density
  // and overlap reads as denser lace, never a facet. Sparse foam only gets a
  // mild lift, absorbed by the 0.15 threshold floor.
  foamM = 1.0 - exp(-1.55*foamM);
  // fresh foam keeps the hard eroded fingering; with age the noise stops
  // carving (amplitude down) and the threshold ramp widens (soft gradient
  // instead of a binary cell edge), then the whole sheet thins toward film.
  float erAmp  = mix(0.50, 0.18, ageK);
  float hiEdge = mix(0.75, 1.10, ageK);
  foamM = smoothstep(0.15, hiEdge, foamM + (er - 0.5)*erAmp);
  // aftermath never saturates: filmy, not plates. With #head the aged film
  // thins further still — the between-stripe aftermath is where the hero
  // read's contrast budget was leaking (this does NOT touch the stripes:
  // they ride their crests and are tSince-fresh by construction, which is
  // why an ageK carve alone measured near-null — see the comet carve below).
  foamM *= mix(1.0, mix(0.70, 0.50, u_headRead), ageK);
  // Carve aging bores and ragged outer whitewater fringes into cellular Voronoi foam lace,
  // while leaving active impact/roller fronts opaque frothy churn.
  if (u_froth > 0.0 && foamM > 0.005) {
    float laceCore = clamp(voroWall * 0.82 + voroPatch * 0.28, 0.0, 1.0);
    float fringeLace = (1.0 - smoothstep(0.42, 0.88, foamM)) * 0.72;
    float laceMix = clamp(max(voroOpen, fringeLace) * (1.0 - 0.78 * freshFrontF), 0.0, 1.0);
    foamM *= mix(1.0, mix(0.24, 1.06, laceCore), laceMix * u_froth);
  }
  // ---- HEAD CHURN (2026-09-10, #churn=0 reverts) ----
  // Cliff verdict: the head read as "a little bug walking the wave tip". The
  // head's speed was measured on the GPU line (curlProbe pocket argmax, Second
  // Peak card day): ~4 m/s alongshore, ~6 m/s along the line — realistic, so
  // tempo is not the defect. What is: every head term is a RIGID texture that
  // translates with the head, and a rigid bright thing sliding along a line
  // is an insect. A real head tumbles — its surface boils at a few Hz while
  // the head itself moves slowly. Two value-noise octaves confined to the
  // live pocket, drifting AGAINST the peel (+x is down-point, so the pattern
  // runs toward -x) fast enough that a fixed point sees ~3 Hz: lattice 1.1 m
  // at 3.3 m/s and 0.45 m at 3.5 m/s. It modulates the pocket floor's edge
  // and the foam's brightness, so the outline and the interior both work.
  // Confined by (1 - ageK) to the fresh head; the wake keeps its lace clock.
  float churnZone = clamp(foamPocketF*1.4, 0.0, 1.0) * (1.0 - ageK) * u_crestRead * u_churn;
  float churn = 0.6*vnoise2(sourceXZ*0.9 + vec2(t*3.3, -t*1.1))
              + 0.4*vnoise2(sourceXZ*2.2 + vec2(t*3.5,  t*1.7));
  // Track 5 attachment: the zipper's active break is ALWAYS whitewater — the
  // pocket gets a foam floor the erosion cannot carve away, so the head at
  // the line never renders dimmer than its own trailing bore. vPocket is a
  // symmetric carrier bell, so foamPocketF keeps the crossed-side wake plus a
  // narrow metric leading edge; farther-ahead water is suppressed. The
  // model's env^2 gate still keeps lulls dark.
  //
  // SIZE-NORMALIZED 2026-08-19 (#lipn=0 reverts, same flag as the model's
  // lipFoam — one defect, two limbs). The claim this floor encodes is RELATIVE
  // ("never dimmer than its own trailing bore") but it was written as the
  // ABSOLUTE constant 0.72, and the bore it is floored against is size-scaled
  // (foamSizeAt, down to the 0.55 clamp). So on a small day the "floor" sat far
  // ABOVE the field it was meant to hold up: at Sewers month=august the model
  // foam field was scaled x0.55 while this term still forced 0.72 wherever
  // vPocket >= 0.667 — which, on a closed-out line, is most of the stage.
  // foamSizeAt is exactly 1.0 at the 1.5 m card day, so the floor is unchanged
  // there and the relative claim is now true at every size instead of one.
  foamM = max(foamM, u_crestRead * 0.72 * mix(1.0, foamSizeAt(sourceXZ.x), u_lipSize)
                     * mix(1.0, 0.80 + 0.40*churn, churnZone)
                     * clamp(foamPocketF*1.5, 0.0, 1.0));
  // COMET CARVE (2026-08-14, #head=0 A/B): direction from altitude. The
  // line-attached stripe's whitewater encodes when the zipper passed each
  // station (age since this column's crest crossed the line), but the foam
  // threshold above re-saturates any dense mask to the same white, so the
  // gradient never reached the pixels — the hero read saw static chalk.
  // Post-threshold multiplicative carve on the ZIPPER clock, confined to
  // ~25 m of the line (the same attachment discipline as freshCore: inner
  // re-breaking stripes are untouched): the stripe's old end dissolves to
  // ~30% while the live breakpoint stays at full white — each stripe becomes
  // a comet, and the comet points the peel. Placed after the pocket floor:
  // at the live head lifeAge ~ 0 so the floor is never carved.
  float zbC = breakLine(sourceXZ.x);
  // SEAM DIRECTION (Andy, 2026-08-14 night): the first carve was a moving
  // freshness window — its trailing edge chased the head at zipper speed, and
  // the mod() reset re-brightened foam under the old bore before the new bore
  // arrived, so seams crawled INWARD at the break edges where real broken
  // boundaries spread outward and fade in place. Two changes: (1) foam
  // shoreward of the current wave's bore front (lifeC.y) belongs to the
  // PREVIOUS wave — age it one period older instead of letting the wrap
  // repaint it; (2) tau 4->9 s and floor 0.30->0.45, so the tail dissolves in
  // place instead of visibly translating.
  // Same causal lifecycle as the model comet. crestClockS belongs to the
  // carrier/residue clock above; applying its pre-crest ramp here re-brightens
  // the not-yet-broken side of the zipper and makes the foam chase the curl.
  // lifeC.x = 0 is the attached head and increasing raw age is its wake.
  float lifeClk = lifeC.x;
  float frontS = smoothstep(sourceXZ.y - 3.0, sourceXZ.y + 3.0, lifeC.y);
  float foamAge = mix(lifeClk + u_T, lifeClk, frontS);
  float onStripe = exp(-pow((sourceXZ.y - zbC)/25.0, 2.0));
  // #arm (2026-08-18): the 9 s carve clock has the same defect the model's
  // comet tail had — the head's along-line speed varies ~13x, so a temporal
  // tail collapses to ~30 m where the head crawls (the visible oblique arm)
  // and stretches ~390 m on the fast flank. Convert age to metres behind the
  // head (age*w/|dS/dx| along the line, exactly as the model does) and carve
  // on a 110 m e-fold — gentler than the model tail's 55 m, so the carve
  // grades what the model term draws instead of re-eroding it. Legacy clock
  // under #arm=0 / #arm=anchor.
  float behindC = foamAge * wC / max(dSdxC, 1e-3);
  float carveMetric = exp(-behindC/110.0);
  // #birth (EXPERIMENT, default off): the carve's head end develops over
  // u_birthW*LAM behind the head (model-glsl birthWeight). Applied only
  // SEAWARD of the bore front (frontS = 1), where foamAge is the head's own
  // clock and the snap lives; shoreward of the front foamAge already reads
  // the previous wave and is continuous across the head, so ramping it there
  // would print a new seam rather than remove one.
  if (u_birthW > 0.0) {
    float lamLineC = 2.0*PI / max(dSdxC, 1e-3);
    float behindRaw = lifeClk * wC / max(dSdxC, 1e-3);
    float wgtC = birthWeight(behindRaw, lamLineC, sourceXZ);
    carveMetric = mix(carveMetric, birthAge(behindRaw, lamLineC, 110.0, wgtC), frontS);
  }
  float carveTail = mix(exp(-foamAge/9.0), carveMetric, u_armRead);
  foamM *= mix(1.0, 0.45 + 0.55*carveTail, onStripe*u_headRead);
  // PER-STRIPE CARVE (#slife=1, default OFF — hero read open item (a)). The
  // comet carve above exists because the foam threshold re-saturates dense
  // masks to the same white; the INNER re-breaking stripes hit the identical
  // wall, so they get the same post-threshold treatment, extended inward on
  // the canonical per-stripe clock (stripeAgeAt in model-glsl — derivation,
  // and the falsified model-side placement, at its definition). alongF/lagF
  // is the exact decomposition of that age into the within-stripe
  // along-crest ramp (e-fold T/3, the comet's period-relative family) and
  // the whole-period stripe lag (e-fold 2.4*tau, the trail/lace foam-decay
  // family). Confined to the inner field — the 25 m line band already
  // belongs to the comet — and capped at 1.0: a carve dissolves tails, the
  // head keeps full white, so the freshest stripe stays the subject. Each
  // stripe's head is the alongF wrap seam, a step that travels at Vp: the
  // traveling breakpoint, per stripe, pointing the same way as the comet
  // because both ride the same phase field. Downstream shading over the
  // canonical clock, never a new clock.
  if (u_stripeLife > 0.5) {
    float stripeAgeF = stripeAgeAt(sourceXZ, t);
    float alongF = mod(stripeAgeF, u_T);
    float lagF = stripeAgeF - alongF;
    float stripeCarve = (0.45 + 0.55*exp(-alongF/max(0.33*u_T, 1.0)))
                      * (0.55 + 0.45*exp(-lagF/max(2.4*u_tau, 1.0)));
    float innerF = smoothstep(zbC + 12.0, zbC + 34.0, sourceXZ.y);
    foamM *= mix(1.0, min(stripeCarve, 1.0), innerF);
  }
  // ---- transported crash material (#roller=, default OFF) ----
  // The deposit at the curtain landing and the bore-carried roller are fresh
  // MASS, not a tail: they sit outside the comet/stripe carves above (which
  // dissolve tails) and floor the material like the pocket does. Read at
  // sourceXZ — the roller belongs to the water it was seeded in and travels
  // with it; asking at worldXZ would query the lifecycle at a displaced point
  // (the ownership rule at the top of main). Uniform branch: no cost and a
  // bit-identical frame at the default.
#ifdef ROLLER
  float rollerM = 0.0, rollerRim = 0.0, rollerTex = 0.5, rollerW = 0.0;
  if (u_roller > 0.0) {
    vec4 geoF;
    vec4 impF = impactSourceAt(sourceXZ, t, geoF);
    // ITS OWN TEXTURE (second pass, 2026-09-01). The first cut perforated the
    // roller with the erosion lattice er (which sits still) and textured it
    // in the model with clumps (which drifts SEAWARD at ~3.5 m/s) — so a
    // mass travelling shoreward at ~4 m/s wore a texture that stood still or
    // crawled the wrong way, and read as a brighter patch of the same lace.
    // A roller is a tumbling bore: fine boil, advected WITH the mass at its
    // own z-speed (geoF.w, the lifecycle's frontSpeed along the ray), rolling
    // over in place (the t*0.9 term) — finer than the lace, moving with the
    // roller. Sampled in source coordinates like everything else here.
    vec2  rq = vec2(sourceXZ.x, sourceXZ.y - geoF.w*t);
    rollerTex = vnoise2(rq*0.85 + vec2(0.0, t*0.9))*0.55
              + vnoise2(rq*2.10 - vec2(t*0.4, 0.0))*0.45;
    // LEADING EDGE: the shoreward face of the roller is where it tumbles over
    // green water — the brightest, roughest part of a real bore. A rim on the
    // shoreward flank, half a sigma past the centre to ~1.5 sigma, keyed to
    // the field so it dies with the roller. u is metres ahead of the centre in
    // sigmas (geoF.y).
    float uR = (sourceXZ.y - impF.z)/max(geoF.y, 1.0);
    rollerRim = impF.y * smoothstep(0.15, 0.75, uR) * (1.0 - smoothstep(1.05, 1.60, uR));
    rollerM = clamp(1.4*impF.x + 1.0*impF.y + 0.9*rollerRim, 0.0, 1.0);
    rollerW = clamp(1.6*rollerM, 0.0, 1.0);
    // DENSER than the lace it rides over: the erosion lattice barely
    // perforates it (0.80 floor against the pocket's 0.55); its own boil does
    // the texturing in the colour pass below.
    foamM = max(foamM, rollerM*(0.80 + 0.20*er));
  }
#endif
  // ---- the aerated wedge's material (#bore=, default OFF) ----
  // The model floors vFoam on the wedge; here the wedge gets the material the
  // footage shows — saturated white in lumps over a grey base, densest and
  // brightest at the knuckle (its freshest second), ageing into lace over
  // seconds. The clock is the CREST's (ageB): a fragment on the front face
  // reads near-T on the carrier clock tSince and would be aftermath from
  // birth. Same shared function as the model, read at sourceXZ like every
  // Lagrangian term. Under the build define: the default text is untouched.
#ifdef BORE
  float boreM = 0.0, boreK = 0.0, boreLumpT = 0.5, ageB = -1.0;
#ifdef BREAKING_BODY
  vec4 bodyB = vec4(0.0), bodyRollB = vec4(0.0);
  float bodyFracB = 0.0, bodyLaceB = 0.0, bodyFootprintB = 0.0;
  float bodyMaterialHeight = 1.0;
#endif
  if (u_bore > 0.0) {
    float fracB;
    float gB = boreWedgeAt(sourceXZ, t, breakPermissionAt(sourceXZ, t), ageB, fracB);
#ifdef BREAKING_BODY
    // Geometry and material share the rounded toe and rolling cells. The
    // crest's signed age owns both: carrier tSince is almost T on this face
    // and would turn newborn opaque whitewater into transparent old film.
    bodyB = breakingBodyAt(sourceXZ.x, fracB, ageB, t);
    bodyFracB = fracB;
    // The geometry samples a FIXED reference depth: using its moving toe
    // here would let lighting slip around the geometric lobes as they roll.
    float rollArc = fracB/0.565;
    bodyRollB = breakingRollAt(sourceXZ.x, rollArc, t);
    float rollXFP = max(abs(dFdx(sourceXZ.x)), abs(dFdy(sourceXZ.x)))/4.2;
    float rollAFP = max(abs(dFdx(rollArc)), abs(dFdy(rollArc)))*1.75;
    bodyFootprintB = max(rollXFP, rollAFP);
    float bodyDetail = 1.0 - smoothstep(0.25, 0.65, bodyFootprintB);
    // Raised-cosine cubed has a 5/16 period mean. Filter the two normal
    // slopes on their own axes: cross-face foreshortening must not erase an
    // alongshore slope that is still resolved.
    bodyRollB.x = mix(0.3125, bodyRollB.x, bodyDetail);
    bodyRollB.y *= 1.0 - smoothstep(0.25, 0.65, rollXFP);
    bodyRollB.z *= 1.0 - smoothstep(0.25, 0.65, rollAFP);
    // Smaller boils ride the same crest/arc flow as the contour-scale body.
    // They are the same analytic morphology, not an independently drifting
    // noise carpet. Scaling arc AND time together retains descent speed;
    // apply the chain rule to the returned physical lighting slopes.
    // This is a bounded MATERIAL scale estimate, not a new measured wave
    // height or geometry authority. Use the carrier's existing shoaling,
    // depth cap, set envelope and post-break retention instead of H0 alone.
    float bodyDep = modelDepthM(sourceXZ) + setupLiftM(sourceXZ, t);
    float bodyHeff = u_H0*shelterAt(sourceXZ.x);
    float bodyRun = sourceXZ.y - breakLine(sourceXZ.x);
    float bodySynthetic = bodyHeff*(1.0 + 0.85*exp(-max(-bodyRun, 0.0)/90.0)
                                                   *reefWindow(sourceXZ.x));
    float bodyHeight = mix(bodySynthetic,
                           min(bodyHeff*shoalingKsAt(bodyDep), GAMMA*bodyDep),
                           u_depthMix);
    bodyHeight *= setEnvAt(sourceXZ, t)
                * postBreakHeightRetention(bodyRun,
                     2.0*PI/max(kLocalAt(sourceXZ), 1e-3), breakPermissionAt(sourceXZ, t));
    bodyMaterialHeight = clamp(bodyHeight, 0.35, 3.0);
    // The old child spacing was 1.4m alongshore but ~0.2H down the face:
    // stretched ribbons even when every sample was resolved. Stable 0.28m
    // child spacing matches the observed-height range without multiplying
    // absolute sourceX by a time-varying scale (which swims down the point).
    float fineXScale = 15.0;
    vec2 fineCoord = vec2(sourceXZ.x*fineXScale, rollArc*1.6);
    vec4 fineRoll = breakingRollAt(fineCoord.x, fineCoord.y, t*1.6);
    // Derive footprints from the actual child coordinates, so distant
    // unresolved clumps average to their mean instead of flickering.
    float fineXFP = max(abs(dFdx(fineCoord.x)), abs(dFdy(fineCoord.x)))/4.2;
    float fineAFP = max(abs(dFdx(fineCoord.y)), abs(dFdy(fineCoord.y)))*1.75;
    fineRoll.x = mix(0.3125, fineRoll.x,
                     1.0 - smoothstep(0.25, 0.65, max(fineXFP, fineAFP)));
    fineRoll.y *= fineXScale*(1.0 - smoothstep(0.25, 0.65, fineXFP));
    fineRoll.z *= 1.6*(1.0 - smoothstep(0.25, 0.65, fineAFP));
    bodyRollB = mix(bodyRollB, fineRoll, 0.30);
    boreLumpT = bodyRollB.x;
    // Grey hollows are still aerated water, not holes. Only the older wake
    // opens into lace, gradually enough to avoid a travelling threshold wall.
    bodyLaceB = smoothstep(6.0, 15.0, max(ageB, 0.0));
    float laceField = 0.70*mix(er, foamCell, foamLook) + 0.30*boreLumpT;
    float laceAA = max(fwidth(laceField)*1.5, 0.035);
    float laceCut = mix(0.25, 0.57, bodyLaceB);
    float laceCoverage = smoothstep(laceCut - laceAA, laceCut + laceAA, laceField);
    float bodyDensity = mix(1.0, 0.18 + 0.82*laceCoverage, bodyLaceB);
    // Permission/set gain controls how much body exists, not whether an
    // established mass of bubbles is translucent green water. A finite
    // onset keeps births gentle; the established fresh front is opaque.
    float bodyEstablished = breakingBodyEstablished(gB);
    boreM = clamp(bodyEstablished*bodyB.x*bodyB.w*bodyDensity*min(u_bore, 1.0), 0.0, 1.0);
    boreK = gB*bodyB.x*exp(-max(ageB, 0.0)/BORE_KNUCKLE_S);
#else
    float shapeB = boreShape(fracB);
    // crest lumps in the crest's own frame (fracB), rolling over on the
    // seconds clock: two octaves, the finer one counter-rolling
    boreLumpT = 0.6*vnoise2(vec2(sourceXZ.x*0.6, fracB*6.0 + t*1.1))
              + 0.4*vnoise2(vec2(sourceXZ.x*1.8 + 5.0, fracB*15.0 - t*1.7));
    // lace: the erosion lattice er perforates the wedge more as it ages —
    // saturated -> lumpy grey-white -> perforated foam field over ~2-9 s
    float laceB = smoothstep(2.0, 9.0, ageB);
    float cut   = mix(0.08, 0.50, laceB);
    float cover = smoothstep(cut - 0.12, cut + 0.12, 0.6*er + 0.4*boreLumpT);
    float dens  = mix(1.0, cover, 0.9*laceB);
    boreK = gB * shapeB * exp(-max(ageB, 0.0)/BORE_KNUCKLE_S);
    boreM = clamp(gB * shapeB * dens * min(u_bore, 1.0), 0.0, 1.0);
    foamM = max(foamM, boreM);
#endif
  }
#endif
  // Probe 1 changes only the material response. Probe 2 additionally spends
  // the contrast budget on one live head: the line-attached zipper and its
  // current bore stay bright while re-breaking stripes resolve as dim film.
  // This is downstream shading over the canonical lifecycle, never a new clock.
  foamM *= mix(1.0, materialCoverage, foamLook);
  float liveHead = onStripe * exp(-lifeC.x/3.2);
  float liveBore = exp(-pow((sourceXZ.y - lifeC.y)/13.0, 2.0)) * exp(-lifeC.x/5.5);
  float hierarchy = mix(0.48 + 0.20*(1.0 - ageK), 1.0,
                        clamp(max(liveHead, 0.78*liveBore), 0.0, 1.0));
  foamM *= mix(1.0, hierarchy, fullLook);
#ifdef BREAKING_BODY
  // One coverage authority all the way to the final composite. Do not put
  // an unfiltered boreM back over this result later (the old bore did that,
  // bypassing coverage, hierarchy and its own hollow/lace treatment).
  boreM *= mix(1.0, hierarchy, fullLook);
  foamM = max(foamM, boreM);
#endif
  // Apply Voronoi cellular lace breakup to aging bores/aftermath while keeping active impact/roller dense.
  if (u_froth > 0.0 && voroOpen > 0.005) {
    float laceHold = clamp(max(foamPocketF * 1.6, activeFrontF), 0.0, 1.0);
    foamM *= mix(1.0, 0.14 + 0.86 * voroLace, voroOpen * (1.0 - laceHold) * u_froth);
  }

  // ---- 0.9 whitecaps on the open sea (wind.js; off unless a wind is set) ----
  // Short streaks of broken water lying across the wind, drifting with it,
  // seaward of the break line only. They join foamM, so everything below
  // shades them as the whitewater they are. Coverage is the wind's: u_capNear
  // at the break (short fetch under an offshore wind), u_capFar in open water
  // about 1.5 km out. The threshold on the noise is an approximation of that
  // coverage, not a calibration.
  if (u_capFar > 0.0) {
    float seaward = breakLine(sourceXZ.x) - worldXZ.y;           // m outside the break line
    float cover = mix(u_capNear, u_capFar, smoothstep(0.0, 1500.0, seaward));
    if (cover > 1e-5 && seaward > 8.0) {
      vec2 wq = fftWindCoords(worldXZ);                           // x downwind, y across
      wq.x -= t*1.2;                                              // drift downwind
      float crestN = vnoise2(vec2(wq.x*0.90, wq.y*0.22));         // ~1 m by ~4.5 m streaks
      float lifeN  = vnoise2(vec2(wq.x*0.90 + 17.0, wq.y*0.22) + vec2(0.0, t*0.35));  // each one comes and goes
      float gustM  = seaGust(worldXZ, t);                         // 40-120 m wind-gust patches [0.35..1.55]
      float gustN  = clamp((gustM - 0.35) / 1.20, 0.0, 1.0);
      float field  = 0.6*crestN + 0.4*lifeN + 0.28*(gustN - 0.5);
      float thresh = mix(1.06, 0.76, sqrt(clamp(cover/0.05, 0.0, 1.0)));
      // Far out a streak is smaller than a pixel: fade to nothing instead of sparkling.
      float capDist = length(u_camStage - vWorldPos);
      float keep = 1.0 - smoothstep(600.0, 1800.0, capDist);
      // Suppress isolated calm-wind confetti ticks and confine whitecaps to real gusts.
      float capWindGate = smoothstep(0.0012, 0.0040, cover) * smoothstep(0.38, 0.78, gustN);
      // Voronoi cellEdge lace inside whitecaps so patches read as torn foam webbing.
      float capCell = cellEdge(wq * vec2(0.85, 0.55), t * 0.25);
      float lace = 0.42 + 0.58 * lineAA(0.04, 0.18, capCell, 1.5 * fpW * 0.7);
      float capM = smoothstep(thresh, thresh + 0.11, field)*lace*keep*capWindGate
                 * smoothstep(8.0, 40.0, seaward)*(1.0 - landF);
      foamM = max(foamM, 0.72*capM);
    }
  }

  // ---- 0.95 persistent GPU OceanFoamField & webLace marbling (mavericks backport) ----
  // Residual foam carpets survive across wave periods and lulls, and visibly lift up
  // dark green incoming faces while clearing clean curling lips/crests (lipClear).
  float ffWeb = 0.0;
  float ffFresh = 0.0;
  float foamMInstant = foamM;
  if (u_foamFieldMix > 0.0 && landF < 0.997) {
    vec2 ffUV = (worldXZ - u_foamFieldBounds.xy) / max(u_foamFieldBounds.zw, vec2(1.0));
    if (all(greaterThan(ffUV, vec2(0.0))) && all(lessThan(ffUV, vec2(1.0)))) {
      float ffEdge = smoothstep(0.0, 0.08, ffUV.x) * smoothstep(1.0, 0.92, ffUV.x)
                   * smoothstep(0.0, 0.08, ffUV.y) * smoothstep(1.0, 0.92, ffUV.y);
      vec3 ff = texture2D(u_foamFieldTex, ffUV).rgb;
      ff.rg *= ffEdge * u_foamFieldMix;
      float ffAmt = max(ff.r, ff.g);
      if (ffAmt > 0.012) {
        float lipClear = (1.0 - smoothstep(0.06, 0.30, vCurl))
                       * (1.0 - 0.85 * smoothstep(0.08, 0.45, vAerLip * u_lipAer))
                       * (1.0 - 0.65 * smoothstep(0.25, 0.75, vPocket))
                       * (1.0 - 0.50 * smoothstep(0.55, 0.92, vCrest));
        ff.rg *= lipClear;
        float waveHNorm = clamp(vWorldPos.y / max(0.85 * u_H0 * VIS, 0.45), 0.0, 2.0);
        ff.r *= 1.0 - (1.0 - clamp(vBrk, 0.0, 1.0)) * smoothstep(0.40, 1.35, waveHNorm);

        vec2 fpM = worldXZ * vec2(0.068, 0.092) + vec2(0.01, -0.04) * t;
        float fpMF = fpW * 0.080;
        vec2 warpM = vec2(fbmAA(fpM + vec2(1.7, 9.2), fpMF), fbmAA(fpM + vec2(8.3, 2.8), fpMF)) - 0.5;
        float n1 = fbmAA(fpM * 2.1 + warpM * 2.6, fpMF * 2.1);
        float n2 = fbmAA(fpM * 4.8 - warpM * 2.0 + vec2(3.1, 5.7), fpMF * 4.8);
        float ridge = pow(clamp(1.0 - abs(n1 * 2.0 - 1.0), 0.0, 1.0), 2.1);
        float ridgeFine = pow(clamp(1.0 - abs(n2 * 2.0 - 1.0), 0.0, 1.0), 2.5);
        // Strongly domain-bent cellular breakup (zero straight stained-glass Voronoi lines).
        vec2 cpM = worldXZ * 0.30 + warpM * 2.4 + vec2(n1 - 0.5, n2 - 0.5) * 1.45 + vec2(0.015, -0.045) * t;
        float roughM = fbmAA(cpM * 3.8 + vec2(4.2, 1.9), fpW * 0.30 * 3.8) - 0.5;
        float edgeM = cellEdge(cpM, t * 0.14) + roughM * 0.24;
        float voroM = lineAA(0.03, 0.135, edgeM, 1.7 * fpW * 0.30) * (1.0 - smoothstep(100.0, 260.0, dist));
        float wisp = smoothstep(0.30, 0.72, n2 * 0.65 + fbmAA(worldXZ * 0.35 + warpM, fpW * 0.35) * 0.45);
        float patchMask = smoothstep(0.20, 0.66, fbmAA(fpM * 0.95 + warpM * 1.25, fpMF * 0.95));
        float webLace = mix(clamp(ridge * 0.68 + ridgeFine * 0.26 + voroM * 0.22 + wisp * 0.36, 0.0, 1.0) * patchMask,
                            0.26 * patchMask, smoothstep(125.0, 275.0, dist));
        ffWeb = ff.g * (0.12 * patchMask + 0.88 * webLace);
        ffFresh = ff.r * (0.45 + 0.55 * wisp);
        foamM = max(foamM, clamp(ffWeb * 0.64 + ffFresh * 0.56, 0.0, 0.88));
      }
    }
  }

  // ---- 1. detail spectrum: fragment-stage normal perturbation ----
  // damped where foam owns the surface and over the boil slick; wind chop
  // raises the ripple energy on top of a glassy-day floor.
  // detailVis: one grid cell spans many detail wavelengths at distance, so the
  // full-amplitude gradient is pure undersampling noise past ~300 m (critique
  // #3) — fade the perturbation with distance and hand its variance to a
  // wider specular lobe below (LEAN-style transfer).
  float detailVis = exp(-dist * 0.003);
  // kelp damps ripple the same way the boil dome does, one stop weaker — see
  // the vertex stage, which flattens the matching displacement octaves. Both
  // stages must agree or the geometry and the normals describe two surfaces.
  // Computed once here and reused by the colour code below, so the mask costs
  // nothing beyond the vDepth varying the vertex stage already interpolates.
  float kelpM  = kelpMask(worldXZ, vDepth);
  float dampBase = (1.0 - 0.85*foamM) * (1.0 - 0.9*boil);
  // Split FFT cascades for kelp: strong damping on short capillary ripples (27.3 m)
  // and gentler damping on coarse swells (211 m) for glassy Santa Cruz kelp lanes.
  vec2 gNoise = detailGrad(worldXZ, t) * detailVis * (1.0 - 0.85*kelpM) * (0.55 + 0.45*seaGust(worldXZ, t));
  vec2 gFft   = fftSlopeDamped(worldXZ, kelpM) * u_fftGain;
  vec2 g = mix(gNoise, gFft, u_fft) * (0.55 + 0.55*u_chop) * dampBase;
  // M2's folded lip shows its underside (material is DoubleSide); flip the
  // geometric normal for back faces so the curl shades as a surface, not a hole
  vec3 Ng = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);   // wave-scale normal
  vec3 N = normalize(vec3(Ng.x - g.x, Ng.y, Ng.z - g.y)); // + ripple detail
  // Wave-aligned tangent frame (T along crest, B downhill) for steep-face gnoise ripples & streaks.
  // pgFace, the phase gradient, comes from the tap loop above.
  vec2 waveDirF = length(pgFace) > 1e-4 ? normalize(pgFace) : vec2(0.0, 1.0);
  vec2 crestHoriz = vec2(-waveDirF.y, waveDirF.x);
  float uCrest = dot(sourceXZ, crestHoriz);
  float facePhase = mod(wA * t - phaseHere + PI, 2.0 * PI) - PI;
  float faceArc = (-facePhase) * (LAM / (2.0 * PI));
  float flatWater = smoothstep(0.76, 0.96, abs(Ng.y));
  float faceRippleK = u_froth * (1.0 - flatWater) * (1.0 - clamp(foamM, 0.0, 1.0)) * detailVis;
  if (faceRippleK > 0.01 && frothMpp < 0.55) {
    vec3 Tf = vec3(crestHoriz.x, 0.0, crestHoriz.y);
    Tf -= Ng * dot(Tf, Ng);
    Tf = dot(Tf, Tf) > 1e-6 ? normalize(Tf) : normalize(vec3(1.0, 0.0, 0.0) - Ng * Ng.x);
    vec3 Bf = cross(Ng, Tf);
    if (Bf.y > 0.0) Bf = -Bf;
    float stretchFR = 1.0 + 1.5 * (1.0 - abs(Ng.y));
    vec2 fq = vec2(uCrest * 0.58 + t * 0.18, faceArc * 0.48 / stretchFR - t * 0.36);
    float eFR = 0.12;
    float f0 = gnoise(fq);
    float fu = gnoise(fq + vec2(eFR, 0.0));
    float fv = gnoise(fq + vec2(0.0, eFR));
    float fadeFR = 1.0 - smoothstep(0.14, 0.55, frothMpp);
    vec3 faceRipple = fadeFR * 0.74 * ((f0 - fu) * Tf + (f0 - fv) / stretchFR * Bf) / eFR * 0.14;
    N = normalize(mix(N, normalize(Ng + faceRipple), 0.78 * faceRippleK));
  }
  float pocketSteepGate = mix(1.0 - 0.35*clamp(vPocket, 0.0, 1.0),
                              1.0 - 0.25*clamp(vPocket, 0.0, 1.0), fullLook);
  float wallRise = smoothstep(-0.04, 0.52, vWorldPos.y / max(0.65 * u_H0 * VIS, 0.28));
  float frontFace = smoothstep(-0.06, 0.26, Ng.z);
  float slopeSin = smoothstep(0.06, mix(0.42, 0.36, fullLook), length(Ng.xz));
  float steepF = slopeSin * wallRise * frontFace * u_crestRead
               * (gl_FrontFacing ? 1.0 : 0.0)
               * pocketSteepGate;
  float shoreView = (1.0 - smoothstep(0.28, 0.68, abs(V.y)))
                  * smoothstep(-0.06, 0.25, V.z);
  float faceDark = steepF * shoreView;

  // foam roughness normal (used for foam's own lighting below); influence kept
  // low — foam under a marine layer is lit mostly ambiently, strong normal
  // shading was reading as grey streaks (critique #1)
  vec2 fg = foamGrad(worldXZ, t) * 0.25 * foamM;
#ifdef BREAKING_BODY
  // Normal noise must also lose its unresolved octaves. In the dense body
  // the actual rounded geometry owns the lighting; water ripples cannot
  // glitter through an opaque mass of entrained bubbles.
  fg *= (1.0 - smoothstep(0.10, 0.38, footprintM(worldXZ))) * (1.0 - boreM);
#endif
  vec3 Nf = normalize(vec3(N.x - fg.x, N.y, N.z - fg.y));
  // Lumpy dual-plane foam normal, crevice shading, and sub-pixel foam AA
  // (backported from mavericks/src/water.js uFoamFroth + uFoamAA; #froth=0 reverts).
  // Derivatives are taken here in uniform control flow.
  float foamEdgeW = fwidth(foamM);
  float frothCrevice = 1.0;
  if (u_froth > 0.0 && foamM > 0.01) {
    // Two scales of lumpy froth so both close-up POV/cover (~0.5 m bubbles) and
    // Pleasure Point's cliff/free cameras (~2 m whitewater billows) read as matte,
    // volumetric foam with darker crevices instead of a flat white plane.
    vec2 pv = vWorldPos.xy * 1.9 + vec2(0.0, t * 0.15);
    vec2 ph = vWorldPos.xz * 1.9 + vec2(0.0, t * 0.15);
    float hv0 = vnoise2(pv) * 0.65 + vnoise2(pv * 2.07 + 19.3) * 0.35;
    float hvx = vnoise2(pv + vec2(0.08, 0.0)) * 0.65 + vnoise2((pv + vec2(0.08, 0.0)) * 2.07 + 19.3) * 0.35;
    float hvy = vnoise2(pv + vec2(0.0, 0.08)) * 0.65 + vnoise2((pv + vec2(0.0, 0.08)) * 2.07 + 19.3) * 0.35;
    float hh0 = vnoise2(ph) * 0.65 + vnoise2(ph * 2.07 + 19.3) * 0.35;
    float hhx = vnoise2(ph + vec2(0.08, 0.0)) * 0.65 + vnoise2((ph + vec2(0.08, 0.0)) * 2.07 + 19.3) * 0.35;
    float hhz = vnoise2(ph + vec2(0.0, 0.08)) * 0.65 + vnoise2((ph + vec2(0.0, 0.08)) * 2.07 + 19.3) * 0.35;
    float wv = smoothstep(0.35, 0.80, 1.0 - abs(Ng.y));
    float h0 = mix(hh0, hv0, wv);
    vec3 fGrad = mix(vec3(hh0 - hhx, 0.0, hh0 - hhz), vec3(hv0 - hvx, hv0 - hvy, 0.0), wv);
    fGrad -= Ng * dot(fGrad, Ng);
    float fkFine = u_froth * (1.0 - smoothstep(0.04, 0.16, frothMpp)) * (1.0 - 0.55 * ageK);
    // Cliff-scale billow lumps (~1.8 m), faded past 0.65 m/px (drone).
    vec2 pc = sourceXZ * 0.55 + vec2(0.0, -t * 0.12);
    float hc0 = vnoise2(pc) * 0.65 + vnoise2(pc * 2.03 + 7.4) * 0.35;
    float hcx = vnoise2(pc + vec2(0.12, 0.0)) * 0.65 + vnoise2((pc + vec2(0.12, 0.0)) * 2.03 + 7.4) * 0.35;
    float hcz = vnoise2(pc + vec2(0.0, 0.12)) * 0.65 + vnoise2((pc + vec2(0.0, 0.12)) * 2.03 + 7.4) * 0.35;
    vec3 cGrad = vec3(hc0 - hcx, 0.0, hc0 - hcz);
    cGrad -= Ng * dot(cGrad, Ng);
    float fkCliff = u_froth * (1.0 - smoothstep(0.18, 0.65, frothMpp)) * (1.0 - 0.65 * ageK);
    Nf = normalize(Nf + fkFine * 0.75 * fGrad / 0.08 * 0.12 + fkCliff * 0.85 * cGrad / 0.12 * 0.14);
    float fineCrev  = 1.0 - fkFine  * 0.24 * (1.0 - smoothstep(0.30, 0.62, h0));
    float cliffCrev = 1.0 - fkCliff * 0.20 * (1.0 - smoothstep(0.28, 0.60, hc0));
    frothCrevice = fineCrev * cliffCrev;
  }
  // Footprint-aware foam edge AA: dim sub-pixel lace edges instead of letting
  // thin foam lines break into sparkling single-pixel dots at cliff/drone range.
  foamM *= 1.0 - 0.28 * u_froth * smoothstep(0.14, 0.55, foamEdgeW) * (1.0 - smoothstep(0.45, 0.85, foamM));

  // base albedo: web/'s NorCal palette (slate blue -> shelf -> murky inner).
  // TONAL SEPARATION (critique, 2026-08-11): at screensaver distance the frame
  // compressed into one mid-grey band — water, foam and sky within a stop of
  // each other. Same hues (ratios preserved), values pulled DOWN ~30% so the
  // dark water body sets the floor, fresh foam the near-white ceiling, and the
  // marine-layer sky sits between: three distinct values at thumbnail size.
  float shoreT = smoothstep(-250.0, 60.0, sourceXZ.y - breakLine(sourceXZ.x));
  vec3 deep  = vec3(0.065, 0.10, 0.135);
  vec3 shelf = vec3(0.075, 0.145, 0.155);
  vec3 inner = vec3(0.135, 0.195, 0.185);
  vec3 base  = mix(deep, mix(shelf, inner, smoothstep(0.5, 1.0, shoreT)), shoreT);
  float hLift = clamp(vWorldPos.y / max(0.85 * u_H0 * VIS, 0.45) * 0.45, 0.0, 1.2);
  base += vec3(0.025, 0.085, 0.085) * hLift * (1.0 - 0.85 * faceDark);

  // ---- bottom showing through ----
  // Beer-Lambert up-and-back through vDepth metres of water, over the same
  // sand albedo the beach uses. Not refraction — no ray is bent — but it is
  // the real extinction law, so the shallows brighten and warm exactly where
  // the reef is shallow. This is the cheapest honest way to see the bed
  // driving the break: the wave stands up over the sand you can see.
  // Red dies first, blue last, which is why shallow water over sand reads teal
  // rather than simply paler. Coefficients are COASTAL, not open-ocean: clear
  // blue-water Kd (~0.06/m at 490 nm) leaves the bottom faintly visible at
  // 10 m, and Monterey Bay is kelp-and-plankton turbid. Tripling it puts the
  // bottom out of sight by ~6 m, which is what makes the shallow reef read as
  // a bright shape against dark water instead of an even wash.
  //
  // KELP (polarity fix, 2026-08-11): with sand as the only bottom albedo this
  // term is what painted the shallow reef BRIGHT — the exact inverse of the
  // NAIP ortho, where the reef is the darkest water in frame. The canopy is
  // handled as what it physically is, in two coupled places rather than as a
  // paint-over:
  //   1. it REPLACES the bottom. Macrocystis blades reflect a few percent,
  //      greenest in the green band, against sand's ~50%, so the shallow
  //      return that made the tongue glow simply stops arriving.
  //   2. it SHADES THE COLUMN. The canopy floats in the upper metres and eats
  //      the volume backscatter that lights open water, which is why the bed
  //      reads darker than the water beside it and not merely un-bright.
  // The transmission and the blade albedo were solved together against the
  // ortho ratio quoted at KELP_GLSL: over the 2.2 m reef flat they land the
  // canopy at (0.40, 0.37, 0.38) of the un-kelped water versus the measured
  // (0.34, 0.37, 0.42). The deliberate departure is red — held a little high,
  // blue a little low, because this palette's DEEP water is blue-slate and a
  // neutral darkening would have left the canopy and the deep water the same
  // colour AND the same value, so the wedge would not read as a shape. The
  // olive lift below is what separates them by hue at matched value; kelp
  // canopy is genuinely brown-olive, so the departure buys the read honestly.
  float kelp = kelpM * (1.0 - 0.85*foamM);   // whitewater hides the bed
  vec3 kExt = vec3(0.45, 0.20, 0.16);
  // Track 5 face darkening, part 1: vDepth is the STILL-WATER column, so a
  // standing face over shallow reef kept showing the vertical sand return and
  // rendered BRIGHT exactly where photos show the steep face dark (the
  // tone-inversion the 2026-08-11 audit measured). Light crossing a steep
  // face travels a longer diagonal path through more water — stretch the
  // Beer-Lambert path with steepness and the sand return dies on the face.
  float pathLegacy = max(vDepth, 0.0) * 2.0 * (1.0 + mix(2.5, 3.2, fullLook)*steepF);   // down and back up
  // GEOMETRIC PATH (2026-09-10, #path=0 reverts). The steepF stretch above is
  // a scalar stand-in for something the geometry already knows: light reaches
  // the bed along the REFRACTED sun ray and returns along the REFRACTED view
  // ray, and each leg is depth / cos of that ray's angle from vertical. On a
  // steep face both refracted rays lean over, the legs lengthen, and the sand
  // return dies on the face for the reason it does in a photograph, not by a
  // tuned constant. Looking down at flat water the two legs sum to ~2.1x
  // depth, so the calibrated shallows barely move; the face is where the
  // two paths part. Snell has no total internal reflection air->water, so
  // refract() never returns zero here; the 0.12 floor guards a ray skimming
  // the surface, which would otherwise open the path to infinity.
  vec3 rayV = refract(-V, Ng, 1.0/1.333);
  vec3 rayS = refract(-sunDir, Ng, 1.0/1.333);
  float legV = 1.0 / max(-rayV.y, 0.12);
  float legS = 1.0 / max(-rayS.y, 0.12);
  float pathGeo = max(vDepth, 0.0) * (legV + legS);
  float pathM = mix(pathLegacy, pathGeo, u_pathGeo);
  // KELP polarity, part 2 (2026-08-18, #kelp=0 reverts; density half at
  // KELP_GLSL): the LANES between canopy clumps sit over the same mudstone
  // platform the kelp roots in, not over open beach sand — the Purisima
  // shelf here is dark rock under algal turf. Painting them with the beach's
  // sand albedo is what kept the tongue bright between clumps (ortho lanes
  // measure ~open-water value, not sandy-teal). Gated on the SAME depth band
  // and ramps as the canopy (kelpBandMask), so no new boundary is introduced
  // and the sub-1.2 m swash keeps its genuine sand return.
  float reefBand = kelpBandMask(vDepth) * clamp(u_depthMix, 0.0, 1.0) * u_kelpDark;
  vec3 laneAlb = mix(vec3(0.60, 0.53, 0.41), vec3(0.20, 0.185, 0.14), reefBand);
  vec3 bedAlb = mix(laneAlb, vec3(0.035, 0.062, 0.048), kelp);
  vec3 bottomLit = bedAlb * (0.35 + 0.45*clamp(dot(Ng, sunDir), 0.0, 1.0));
  vec3 through = bottomLit * exp(-kExt * pathM);
  base = mix(base, base + through * (1.0 - 0.88 * faceDark), u_depthMix * (1.0 - 0.85*foamM));
  base *= mix(vec3(1.0), vec3(0.44, 0.52, 0.58), kelp);
  base += vec3(0.018, 0.026, 0.012) * kelp;   // olive canopy near the surface

  float lam = clamp(dot(N, sunDir), 0.0, 1.0);
  base *= (0.62 + 0.50*lam) * dayDim;   // gentle slope shading + solar visibility
  // Track 5 face darkening, part 2: steep front faces read strongly from shoreward
  // angles without painting dark charcoal stripes or grid-aliased ticks on drone/seaward crests.
  base *= 1.0 - mix(0.26, 0.34, fullLook) * faceDark;
  // ---- 2. fresnel + glitter ----
  // Schlick, F0 ~ 0.02: near-black looking straight down, mirror at grazing.
  // cosV comes from the GEOMETRIC normal: the ripple perturbation saturates
  // the grazing term almost everywhere, silvering the whole far field
  // (critique #4) — detail N drives glitter only. The reflected sky is
  // attenuated slightly: wave-slope masking keeps real water a stop darker
  // than the sky it mirrors (palette itself stays shared with web/ per spec).
  // Foam kills fresnel and glitter locally — bubbles scatter, they don't reflect.
  float cosV = max(dot(Ng, V), 0.0);
  float fres = 0.02 + 0.98*pow(1.0 - cosV, 5.0);
  // Drawn-water streaks on steep unbroken faces using gradient noise (zero lattice blocks)
  // in the wave-aligned tangent frame (uCrest, faceArc).
  float drawnFace = steepF * (1.0 - foamM) * detailVis * u_froth;
  drawnFace *= shoreView * (1.0 - smoothstep(0.14, 0.48, frothMpp));
  if (drawnFace > 0.01) {
    float stretchD = 1.0 + 1.5 * (1.0 - abs(Ng.y));
    float st = gnoise(vec2(uCrest * 0.72, faceArc * 0.32 / stretchD - t * 0.18)) * 0.65
             + gnoise(vec2(uCrest * 2.10 + 3.7, faceArc * 0.72 / stretchD - t * 0.28)) * 0.35;
    st = smoothstep(0.32, 0.68, st);
    base *= 1.0 + drawnFace * (st - 0.5) * 0.78;
    fres *= 1.0 + drawnFace * (st - 0.5) * 0.48;
  }
  float specKill = 1.0 - 0.95*foamM;
  // Dense fresh whitewater is matte: kill remaining specular glitter bleeding through foam.
  specKill *= 1.0 - smoothstep(0.25, 0.75, foamM) * (1.0 - 0.5 * ageK) * u_froth;
#ifdef BREAKING_BODY
  specKill *= 1.0 - smoothstep(0.12, 0.72, boreM);
#endif
  // 0.74 (was 0.88): part of the tonal-separation pass — the mirrored sky was
  // lifting the whole far field to within a stop of the sky itself, so the
  // horizon read as one band. Real wave-slope masking keeps water a full stop
  // darker than what it reflects; sky stays untouched and therefore distinct.
  vec3 reflRay = reflect(-V, Ng);
  vec3 refl = skyColor(reflRay, t) * 0.74;
  if (u_depthMix > 0.5 && reflRay.z > 0.02 && cosV > 0.08) {
    float rH = max(length(reflRay.xz), 1e-4);
    float raySlope = reflRay.y / rH;
    if (raySlope > -0.02) {
      vec2 dir2 = reflRay.xz / rH;
      float bluffZ0 = -coastCurve(worldXZ.x) + 55.0;
      float f0 = worldXZ.y - bluffZ0;
      float dfDs = dir2.y + coastCurveSlope(worldXZ.x) * dir2.x;
      if (f0 < 0.0 && dfDs > 0.02) {
        float dShore = clamp(-f0 / dfDs, 4.0, 600.0);
        vec2 hitXZ = worldXZ + dShore * dir2;
        float demH = bedElevM(hitXZ) - u_waterLevel;
        if (demH < 4.0) {
          float d2 = clamp(dShore + 60.0 / max(dfDs, 0.2), 4.0, 600.0);
          vec2 hit2 = worldXZ + d2 * dir2;
          float dem2 = bedElevM(hit2) - u_waterLevel;
          if (dem2 > demH) { dShore = d2; hitXZ = hit2; demH = dem2; }
        }
        float hasBluff = smoothstep(2.5, 8.5, demH);
        float treeN = smoothstep(0.38, 0.72, vnoise2(hitXZ * 0.045 + vec2(3.1, 7.7)));
        float bluffTop = max(demH, 0.0) + 4.8 * treeN;
        float bluffSlope = bluffTop / max(dShore, 4.0);
        // Confine bluff reflection to nearshore upward water reflections; exclude grazing
        // crest rims (cosV -> 0, raySlope <= 0) so offshore crests keep clean Fresnel edges.
        float occ = (1.0 - smoothstep(bluffSlope * 0.45, bluffSlope * 1.45 + 0.04, raySlope))
                  * smoothstep(-0.02, 0.05, raySlope)
                  * smoothstep(0.08, 0.34, cosV)
                  * smoothstep(-2.0, 14.0, -f0)
                  * smoothstep(0.02, 0.14, dfDs)
                  * (1.0 - smoothstep(180.0, 440.0, dShore))
                  * hasBluff;
        vec3 rockTone = mix(vec3(0.16, 0.145, 0.11), vec3(0.24, 0.215, 0.16), vnoise2(hitXZ * 0.08));
        vec3 cypTone  = mix(rockTone, vec3(0.085, 0.115, 0.075), treeN);
        vec3 bluffCol = cypTone * dayDim * 0.74;
        float fogB = fogAmount(dShore, 0.0, hitXZ, t);
        bluffCol = mix(bluffCol, refl, fogB);
        refl = mix(refl, bluffCol, occ);
      }
    }
  }
  refl *= 1.0 - 0.34 * steepF * shoreView * (1.0 - foamM);
  vec3 col = mix(base, refl, clamp(fres * specKill, 0.0, 1.0));
  // LEAN / Toksvig slope-variance specular roughness filtering:
  // Unresolved capillary FFT/noise slope variance + gusty wind chop + Gerstner
  // normal divergence widen the sun lobe and dim metallic glint cones, while
  // viscous kelp canopies and upwelling boils remain tight and oil-glassy.
  float RdotV = max(dot(reflect(-sunDir, N), V), 0.0);
  float gustS = seaGust(worldXZ, t);
  float calmMask = (1.0 - 0.88 * kelpM) * (1.0 - 0.90 * boil);
  float capUnres = mix(1.0 - detailVis, smoothstep(0.05, 0.65, fpW) * 0.80 + 0.20 * (1.0 - detailVis), u_fft);
  float capVar = (0.002 + 0.024 * (0.25 + 0.75 * u_chop) * (0.45 + 0.55 * gustS)) * capUnres * calmMask;
  float seaMacroVar = u_sea * 0.011 * (0.45 + 0.55 * smoothstep(80.0, 520.0, dist)) * (1.0 - 0.50 * kelpM);
  vec3 nDx = dFdx(N), nDy = dFdy(N);
  float pixelSlopeVar = 0.28 * ngVar + 0.14 * (dot(nDx, nDx) + dot(nDy, nDy));
  float slopeVar = 0.0014 + capVar + seaMacroVar + pixelSlopeVar;
  float glitExp  = clamp(2.0 / max(slopeVar, 1e-4), 22.0, 1400.0);
  float lobeNorm = clamp((glitExp + 2.0) / 360.0, 0.08, 1.35);
  float glitGain = lobeNorm * mix(0.65, 1.45, detailVis) * (1.0 - 0.78 * kelpM) * (1.0 - 0.60 * boil);
  float broadExp = clamp(glitExp * 0.24, 10.0, 90.0);
  float broadGain = 0.14 * clamp(broadExp / 40.0, 0.25, 1.0) * (1.0 - 0.65 * kelpM) * (1.0 - 0.45 * boil);
  col += vec3(0.90, 0.88, 0.84) * pow(RdotV, broadExp) * broadGain * specKill * u_sunUp;
  col += vec3(1.00, 0.96, 0.86) * pow(RdotV, glitExp)  * glitGain  * specKill * u_sunUp;

  // ---- 3. subsurface transmission ----
  // backlit thin water glows olive-jade; normalize height against u_H0*VIS so vis=1 crests glow cleanly
  float back  = max(dot(V, -sunDir), 0.0);
  float trans = clamp(dot(-sunDir, Ng), 0.0, 1.0);
  float pocketW = 0.25 + 0.75*clamp(vPocket*1.6, 0.0, 1.0);
  float thin  = clamp(vCrest*pocketW + 1.4*vPocket, 0.0, 1.5);
  float hMean = clamp(vWorldPos.y / max(0.85 * u_H0 * VIS, 0.45), 0.0, 1.0);
  float sss   = pow(back, 3.0) * thin * hMean * trans * (0.14 + 0.86 * clamp(u_sunUp, 0.0, 1.0));
  col += vec3(0.15, 0.41, 0.33) * sss * 1.5;

  // pocket tint (reduced vs M0 — fresnel+sss now carry the pocket) and
  // thrown-lip spray for plunging waves, both kept from web/
  vec3 pocketCol = mix(vec3(0.15, 0.38, 0.36), vec3(0.10, 0.30, 0.33), clamp(xiAt(sourceXZ.x)*0.4, 0.0, 1.0)) * dayDim;
  col = mix(col, pocketCol, clamp(vPocket*1.4, 0.0, 0.55));
  // Pocket tint happens after the base face lighting, so re-establish the
  // dark sloping front wall across vis=1 and fullLook before drawing the crisp lip.
  float facePocket = fullLook * steepF;
  col *= 1.0 - mix(0.22, 0.34, fullLook) * faceDark;
#ifdef BREAKING_BODY
  // The field footage keeps the upper unbroken wall dark right up to the
  // whitewater. Shape from the canonical crest, not world height or a new
  // moving event: apply before whitewater so the opaque body stays luminous.
  float upperWall = smoothstep(-0.015, 0.045, bodyFracB)
                  * (1.0 - smoothstep(0.25, 0.72, bodyFracB))
                  * onStripe * (gl_FrontFacing ? 1.0 : 0.0);
  col = mix(col, col*vec3(0.60, 0.66, 0.64), 0.72*upperWall);
#endif
  float connectedLip = max(vPocket,
                           0.34*smoothstep(0.48, 0.82, vCrest)
                           * smoothstep(0.35, 1.35, vWorldPos.y));
  float lip = smoothstep(0.5, 1.5, xiAt(sourceXZ.x))
            * mix(vPocket, connectedLip, fullLook);
  float lipOld = mix(vnoise2(sourceXZ*0.6 + t), churn, 0.6*churnZone);
  float lipTexture = 1.2*lipOld;
  if (fullLook > 0.5) {
    float lipCells = vnoise2(cellQ*0.58 + vec2(17.0, -9.0));
    // A narrow continuous hinge, with cell noise breaking its opacity rather
    // than breaking the line into isolated white pieces.
    lipTexture = (0.38 + 0.67*smoothstep(0.38, 0.66, lipCells))
               * smoothstep(0.26, 0.68, vCrest)
               * (0.42 + 0.58*exp(-lifeC.x/3.0));
  }
  float lipMask = lip * lipTexture;
  col = mix(col, vec3(0.98) * foamDay, clamp(lipMask, 0.0, mix(0.9, 0.96, fullLook)));

  // ---- 4. foam IN the surface ----
  // web/'s two-octave clump texture, but lit mostly ambiently: under a marine
  // layer whitewater is bright from every direction, and stacking texture x
  // sun shading multiplicatively dropped it to wet-grey (critique #1) — the
  // clump texture and sun term are narrow modulations on a white base now.
  // Structure (bore, streaks, lace, spray, crumb) arrives inside vFoam.
  float ftex = 0.58 + 0.42*(mix(0.5, vnoise2(sourceXZ*0.35 + vec2(t*0.15, -t*0.1)), octW(0.35, fpS))*0.6
                          + mix(0.5, vnoise2(sourceXZ*1.15 - vec2(t*0.08, t*0.05)), octW(1.15, fpS))*0.4);
  ftex = mix(ftex, 0.42 + 0.58*foamCell, foamLook);
  float lamF = clamp(dot(Nf, sunDir), 0.0, 1.0);
  // fresh whitewater is the brightest thing in frame (tonal ceiling, raised
  // from 0.93 as part of the value-range stretch); with age it grades to a
  // thin blue-grey film that lets the darkened water body read through — the
  // bright->filmy gradient the aftermath was missing.
  vec3 foamCol = vec3(0.97, 0.98, 0.99) * foamDay * (0.82 + 0.18*ftex) * (0.86 + 0.14*lamF) * frothCrevice;
  foamCol *= mix(1.0, 0.88 + 0.22 * vnoise2(vWorldPos.xz * 0.21 + vec2(vWorldPos.y * 0.17, -t * 0.2)), u_froth * (1.0 - 0.5 * ageK));
  foamCol *= mix(1.0, 0.68 + 0.46*churn, churnZone);   // head churn: interior boils
  // plate breaker (ice-floe critique, second half): exactly where the mask
  // saturates, deepen the clump-texture modulation so a dense sheet still
  // shows bubble structure instead of rendering as untextured paper white.
  // Only the top of the mask range is touched, so ordinary foam is unchanged.
  float plateT = smoothstep(0.72, 0.95, foamM);
  foamCol *= 1.0 - 0.16*plateT*(1.0 - ftex);
  // Track 5 fresh-foam core: freshly aerated impact foam is DENSE — its
  // texture contrast collapses toward solid white (the photos' ~130-value
  // step lives here, not in a brighter white). CONFINED to the head zone at
  // the baked line: "fresh" alone also lifts the inner bores (every crest
  // re-breaking inshore is fresh behind itself), which measured as a null on
  // the 6b argmax discriminator — the head and its competitor rose together.
  // Attachment means the LINE holds the ceiling; distance to it is the one
  // signal the inner field cannot fake.
  float nearLine = exp(-pow((sourceXZ.y - breakLine(sourceXZ.x))/25.0, 2.0));
  float freshCore = u_crestRead * (1.0 - ageK) * smoothstep(0.55, 0.90, foamM)
                  * max(nearLine, clamp(foamPocketF*1.4, 0.0, 1.0));
  // The transported crash is freshly aerated mass wherever it is — dense
  // white, not lace. Inside the uniform branch so the default path compiles
  // the shipped freshCore text unchanged (see the model's rollerFoam note).
#ifdef ROLLER
  if (u_roller > 0.0) freshCore = max(freshCore, rollerM * u_crestRead * smoothstep(0.55, 0.90, foamM));
#endif
  float isPersistentWeb = clamp(ffWeb * 1.45 * (1.0 - clamp(foamMInstant * 1.85, 0.0, 1.0)), 0.0, 1.0);
  foamCol = mix(foamCol, vec3(1.0) * foamDay, 0.6*freshCore*(1.0 - isPersistentWeb));
  vec3 filmCol = mix(base, vec3(0.60, 0.68, 0.70) * foamDay, 0.6);
  // Keep Voronoi lace bubble walls crisp white while filming only thin interstitial haze.
  float laceFilmHold = 1.0 - 0.58 * voroWall * voroOpen * u_froth;
  foamCol = mix(foamCol, filmCol, (0.55 + 0.13*u_headRead)*ageK*laceFilmHold*(1.0 - isPersistentWeb));
  foamCol = mix(foamCol, vec3(0.88, 0.93, 0.94) * foamDay * (0.80 + 0.20 * lamF), 0.82 * isPersistentWeb);
  // ---- roller shading (#roller=, default OFF) ----
  // Placed AFTER the film mix on purpose: the roller is fresh aerated mass
  // wherever it is and never films with tSince (the lace around it does, which
  // is half the contrast). Distinct from the lace three ways: its own fine
  // boil texture (rollerTex, advected with the mass), a stronger Lambert term
  // than foam's 0.14 so the mound's front and back faces read as a body with
  // volume, and a bright rim on the leading edge. Inside the uniform branch
  // so the default path compiles the shipped text unchanged.
#ifdef ROLLER
  if (u_roller > 0.0) {
    vec3 rollCol = vec3(0.985, 0.99, 1.0) * (0.78 + 0.22*rollerTex) * (0.72 + 0.28*lamF);
    rollCol = mix(rollCol, vec3(1.0), 0.65*clamp(rollerRim*1.5, 0.0, 1.0));
    foamCol = mix(foamCol, rollCol, rollerW);
  }
#endif
  // ---- wedge shading (#bore=, default OFF) ----
  // After the film mix like the roller: the wedge is fresh aerated mass on the
  // crest's clock and must not film on tSince. Lumps are white, the hollows
  // between them grey (the footage's "saturated white over a grey base"); the
  // knuckle is pushed to solid white. The final mix below is re-applied at
  // the wedge's own weight so the carrier-clock ageK dimming cannot thin it.
#ifdef BORE
  if (u_bore > 0.0) {
#ifdef BREAKING_BODY
    // Shared lobe slopes turn the illuminated shoulders as the actual body
    // rolls. Do not darken the entire lower front: only local hollows are grey.
    float materialHeight = bodyMaterialHeight*VIS;
    vec3 boreCol = breakingWhitewaterColor(bodyRollB, Ng, sunDir,
                                          materialHeight, bodyLaceB);
    // The old foam floor may already be white here. It must not dilute the
    // body's material back toward that white plate just because its mask is
    // larger; coverage and the material occupying that coverage are distinct.
    float bodyMaterialW = smoothstep(0.03, 0.38, boreM);
    foamCol = mix(foamCol, boreCol, bodyMaterialW);
#else
    // The footage bore is MOSTLY white: lumps of saturated white with grey
    // hollows between them, not a half-and-half checker. ~3/4 of the lattice
    // reads white; the hollows are a light grey, darkest where the lace has
    // opened (laceB), so ageing reads as the base showing through.
    vec3 greyB   = mix(vec3(0.76, 0.79, 0.81), vec3(0.60, 0.65, 0.68), smoothstep(2.0, 9.0, ageB));
    vec3 boreCol = mix(greyB, vec3(0.985, 0.99, 1.0), smoothstep(0.12, 0.50, boreLumpT + 0.35*boreK));
    boreCol *= 0.80 + 0.20*lamF;
    boreCol  = mix(boreCol, vec3(1.0), 0.5*clamp(boreK*1.6, 0.0, 1.0));
    foamCol  = mix(foamCol, boreCol, boreM);
#endif
  }
#endif
#ifdef FOAM_ROLLS
  // The material grid follows the folded sheet. Fade out on spent lace
  // and across unresolved parts of the grid before the final composite.
  float rollAmount = min(1.,uFoamRoll.x*12.8) * u_froth * (1.-ageK)
    * (1.-isPersistentWeb) * (1.-smoothstep(.09,.38,fpS/uFoamRoll.y));
  if (rollAmount > .001 && foamM > .008) {
    vec2 rollUV = sourceXZ - vec2(0.,t*.49);
    vec2 relief = foamRolls(rollUV, t, fpS);
    // At grazing angles the long footprint filters away the little
    // eddies first. Retain broken highlights along the resolved axis.
    vec2 fineUV = vec2(rollUV.x, rollUV.y*.24 + vWorldPos.y*.73);
    float fizz = fbmAA(fineUV*9.7 + vec2(t*.27,-t*.74), 9.7*frothMpp*.55) - .47;
    relief += vec2(.66,.75)*fizz;
    float body = rollAmount * smoothstep(.008,.26,foamM);
    foamCol *= mix(1.,relief.x,body);
    float heap = smoothstep(.0,.74,foamM+.39*(relief.y-.52));
    foamM = mix(foamM,heap,.74*body);
  }
#endif
#ifdef BREAKING_BODY
  // Dense fresh mass is opaque even on the front-face carrier clock. Old
  // lace has already lost coverage above; there is exactly one composite.
  float foamOpacity = max(foamM*mix(1.15, 0.90, ageK), boreM);
  col = mix(col, foamCol, clamp(foamOpacity, 0.0, 0.985));
#else
  col = mix(col, foamCol, clamp(foamM*mix(1.15, 0.90, ageK), 0.0, 0.97));
#ifdef BORE
  if (u_bore > 0.0) col = mix(col, foamCol, 0.97*boreM);
#endif
#endif

  // ---- 4.7 aerated lip (#lip=1, default OFF) ----
  // The curl itself, whitened where the FOLD is: vAerLip is computed in the
  // vertex stage from the fold's own mechanism variables (cusp parameter S,
  // the applied lip throw, pocket/plunge/H_eff — see choppyPos), so this
  // paints the pitching crest and the thrown curtain's BOTH faces — which is
  // also the honest cover for the documented dark fold-underside facets —
  // never a screen-space band. Applied AFTER the foam threshold and carves,
  // deliberately outside their pipeline: the comet/stripe carves dissolve
  // whitewater TAILS, and the lip is not a tail — at the live head lifeC.x
  // ~ 0 anyway, so ordering and mechanism agree. A mix, not an add, so
  // stacking on the comet head brightens toward one white ceiling instead of
  // doubling. lipFresh is the metric #arm family: metres behind the
  // traveling breakpoint (behindC above), e-fold 85 m between the model
  // tail's 55 and the carve's 110 — the lip is freshest at the head, and its
  // trailing curtain grades into the bore's whitewater instead of cutting
  // off. Floor 0.40: a curling crest a tail-length behind the head is still
  // aerated water, just not the subject.
  if (u_lipAer > 0.5) {
    float lipTail = exp(-behindC/85.0);
    if (u_birthW > 0.0) {
      float lamLineL = 2.0*PI / max(dSdxC, 1e-3);
      float behindRawL = lifeClk * wC / max(dSdxC, 1e-3);
      float wgtL = birthWeight(behindRawL, lamLineL, sourceXZ);
      lipTail = mix(lipTail, birthAge(behindRawL, lamLineL, 85.0, wgtL), frontS);
    }
    float lipFresh = 0.40 + 0.60*lipTail;
    float aerM = clamp(vAerLip, 0.0, 1.0) * lipFresh;
#ifdef BREAKING_BODY
    // Aeration describes the falling sheet until it joins the body. Once
    // attached whitewater owns this water, repainting it with the sheet's
    // almost-white albedo would erase all rolling relief and grey hollows.
    aerM *= 1.0 - smoothstep(0.08, 0.55, boreM);
#endif
    // ftex modulation keeps the curtain aerated water, not paper white
    vec3 aerCol = vec3(0.97, 0.985, 1.0) * foamDay * (0.88 + 0.12*ftex);
    col = mix(col, aerCol, clamp(aerM, 0.0, 0.95));
  }

  // swash-band blend into the fragment-exact land colour computed above:
  // partial landF fragments are the widened shoreline crossing. Pre-fog on
  // both sides so the haze applies once to the mixed result.
  col = mix(col, landCol, landF);

  // ---- 4.5b foreshore swash-terminus foam rim ----
  // Thin lacy whitewater edge where bores terminate on the wet sand/reef shelf
  // (bedYf ~ -0.22 .. +0.05 m), modulated by setupLiftM phase & organic Voronoi lace.
  if (u_depthMix > 0.5 && u_froth > 0.0 && u_camUnder < 0.5 && bedYf > -0.32 && bedYf < 0.10) {
    float swashFoot = max(bedFoot, 0.008);
    float swashBreak = (gnoise(worldXZ * 0.09 + vec2(0.0, -t * 0.16)) - 0.5) * 0.13
                     + (gnoise(worldXZ * 0.32 + vec2(t * 0.06, -t * 0.22)) - 0.5) * 0.07;
    float swashPhase = 0.05 * cos(wA * t - phaseHere);
    float swashZ = bedYf + swashBreak + swashPhase;
    float rimLo = smoothstep(-0.22 - swashFoot, -0.05, swashZ);
    float rimHi = 1.0 - smoothstep(-0.01, 0.045 + swashFoot, swashZ);
    float rimBand = rimLo * rimHi;
    if (rimBand > 0.01) {
      vec2 swP = worldXZ * 0.54 + vec2(0.02, -0.18) * t;
      float swFoot = fpW * 0.54;
      vec2 swWarp = vec2(fbmAA(swP * 0.6 + vec2(1.3, 4.1), swFoot * 0.6),
                         fbmAA(swP * 0.6 + vec2(6.9, 2.4), swFoot * 0.6)) - 0.5;
      float swRough = fbmAA(swP * 2.4 + vec2(2.7, 5.1), swFoot * 2.4) - 0.5;
      float swEdge = cellEdge(swP + swWarp * 1.4 + vec2(swashBreak * 4.0, 0.0), t * 0.14) + swRough * 0.22;
      float swLace = lineAA(0.04, 0.17, swEdge, 1.5 * swFoot);
      float swRagged = smoothstep(0.26, 0.72, fbmAA(swP * 1.4 + swWarp, swFoot * 1.4));
      float swAlpha = rimBand * mix(0.28, 0.92, swLace) * (0.45 + 0.55 * swRagged)
                    * smoothstep(0.05, 0.35, shoreT) * (1.0 - 0.65 * smoothstep(260.0, 620.0, dist));
      vec3 swCol = vec3(0.95, 0.97, 0.98) * foamDay * (0.88 + 0.12 * lamF);
      col = mix(col, swCol, clamp(swAlpha * 0.80, 0.0, 0.84));
    }
  }

  // ---- 4.6 modeled-domain matte ----
  // Pre-fog, same rule as the land blend: haze applies once to the matted
  // result. Structure stays visible but stops asserting — desaturated toward
  // a marine grey so the fade reads as atmosphere, not as a broken region.
  float prov = provenanceAt(worldXZ);
  if (prov < 1.0) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 matte = mix(vec3(luma), vec3(0.55, 0.60, 0.61) * dayDim, 0.4);
    col = mix(matte, col, mix(0.22, 1.0, prov));
    // Same hard finish as the land path, same constant. Without it, beyond
    // the patch the rim's land/water boundary extrudes as a dead-straight
    // shoreline where flat-toned land met fresnel-toned water — the diagonal
    // seam in the down-coast view. Both sides of a boundary we do not model
    // must converge on ONE tone; then no unmodeled edge can draw a line.
    vec3 farTone = mix(skyColor(vec3(-V.x, 0.0, -V.z), t), vec3(0.60, 0.63, 0.64), clamp(u_sunUp, 0.0, 1.0));
    col = mix(farTone, col, smoothstep(0.0, 0.35, prov));
  }

  // ---- 5. aerial perspective ----
  // fog toward the same procedural sky the dome draws, evaluated along the
  // view ray — the far plane converges on exactly what surrounds it
  float dy = max(u_camStage.y - vWorldPos.y, 0.0);
  float fog = fogAmount(dist, dy, worldXZ, t);
  col = mix(col, skyColor(-V, t), fog);

  // ---- 6. seen from underneath ----
  // Above ~48.6deg from vertical the surface is a total-internal mirror, and
  // everything the sky contributes is squeezed into Snell's window overhead.
  // Sharing the ABOVE-water branch here is what made an early dive look like a
  // grey lid: the surface was being lit as if the sun were on this side of it.
  if (u_camUnder > 0.5) {
    float up = clamp(dot(Ng, normalize(vWorldPos - u_camStage)), 0.0, 1.0);
    float window = smoothstep(0.62, 0.80, up);       // sin(48.6deg) ~ 0.75
    vec3 through = skyColor(refract(-V, -Ng, 1.0/1.333), t);
    // Outside the window the surface is a mirror of the water below it.
    vec3 viewDir = normalize(vWorldPos - u_camStage);
    vec3 mirror  = underWaterColor(reflect(viewDir, -Ng))*1.25;
    col = mix(mirror, through, window);
    // Foam from below is a bright, soft-edged ceiling of bubbles, lit from above.
    col = mix(col, vec3(0.86, 0.93, 0.93), clamp(foamM, 0.0, 0.9));
    col = underFog(col, dist, viewDir);
  }

  // gentle grade for parity with web/'s output transform
  col = pow(clamp(col, 0.0, 1.0), vec3(0.92));
  if (!(col.r == col.r)) col = vec3(0.0);   // NaN guard (house rule)
  // ---- lip-facet diagnostic views (#facetdebug=1|2|3, a BUILD flag) --------
  // Instrument for docs/research/LIP_FACETS_2026-09-24.md, define-gated like
  // ROLLER so the shipped program text is byte-identical when the page did
  // not boot with the flag (a uniform branch alone was measured to move
  // default pixels — see ROLLER_BUILD in main.js).
  //   1  facing: front faces green, back faces red. Per-triangle winding
  //      across the fold — where Ng above is being sign-flipped.
  //   2  the raw interpolated vertex normal's y, unflipped (0.5 = horizontal):
  //      the forward-difference chord normal the fragment inherits.
  //   3  which paint owns a white pixel: R = foam mask, G = pocket-lip mask,
  //      B = the aerated-lip mask (#lip).
#ifdef FACETDEBUG
  if (u_facetDebug > 0.5) {
    if (u_facetDebug < 1.5)      col = gl_FrontFacing ? vec3(0.10, 0.80, 0.20) : vec3(0.90, 0.15, 0.10);
    else if (u_facetDebug < 2.5) col = vec3(0.5 + 0.5*normalize(vNormal).y);
    else                         col = vec3(foamM, clamp(lipMask, 0.0, 1.0),
                                            u_lipAer > 0.5 ? clamp(vAerLip, 0.0, 1.0) : 0.0);
  }
#endif
  gl_FragColor = vec4(col, 1.0);
}
`;

// Sparse impact volume. These are not free-running particles with their own
// simulation clock: every point samples breakerLifecycleAtX(), so the airborne
// collapse cannot outrun the surface mound or leave foam at a different locus.
export const SPRAY_VERT = `
attribute vec3 aSpraySeed;
varying float vSprayAlpha;
varying float vSprayShade;
varying vec2 vSprayUV;
${SURFACE_PRELUDE}
${SURFACE_GLSL}

void main(){
  float x0 = aSpraySeed.x;
  float seedY = aSpraySeed.y;
  float seedZ = aSpraySeed.z;
  vec4 life = breakerLifecycleAtX(x0, u_time);
  float plunge = plungeAt(x0);

  // PER-PARTICLE BALLISTICS (spray critique, 2026-08-11). The old pass flew
  // every droplet on the ONE shared lifecycle phase plus a constant hover
  // offset, so the whole population rose and floated in lockstep — detached
  // bead-strings above the wave. Each droplet now owns a launch delay and a
  // local-break-height-scaled apex; gravity derives its flight time. It leaves
  // the LIP at the breaking front's position at launch time, arcs shoreward,
  // and lands inside the trailing foam, where its alpha melts out.
  float h1 = hash21(vec2(x0*1.73, seedY*31.7));
  float h2 = hash21(vec2(seedZ*47.9, x0*0.61));
  // On the shipped crash path no droplet launches before impact. #splash=0
  // preserves the older pre-impact scatter as part of the exact crash revert.
  float delayLegacy = CRASH_PEAK_S - 0.25 + 0.95*h1;
  // A crash is a burst, not a one-second drizzle. The first shipped window
  // spread launches over 0.70 s, so removing the invalid surface lift exposed
  // how little airborne mass existed at any instant. Concentrate the same
  // deterministic population into one sigma = 0.20 s after impact.
  float delayCrash  = CRASH_PEAK_S + CRASH_SIGMA_S*h1;
  float delay = mix(delayLegacy, delayCrash, step(0.001, u_splash));
  float crashMode = step(0.001, u_splash);
  float tf    = life.x - delay;                     // this droplet's own flight clock, s

  // anchor: the front's position when THIS droplet launched (life.y is the
  // front now; frontSpeed mirrors breakerLifecycleAtX's mix(2.4, 4.1, plunge)).
  float frontSpeed = mix(2.4, 4.1, plunge);
  float travelT = max(tf, 0.0);
  float zLaunch = life.y - frontSpeed*travelT;
  // shoreward ballistic drift slower than the front (0.30-1.15x), so most
  // droplets fall behind the head and land in the trail, not ahead of it
  float vz = frontSpeed*(0.30 + 0.85*h2);

  // Ballistic height ABOVE the modeled water. The old path used an absolute
  // yLip measured from the still-water datum, while x/z followed the moving
  // breaker front. When the carrier dropped after breaking, the two coordinate
  // systems visibly separated and the burst became a cloud living above the
  // wave. The apex is now a fraction of the LOCAL displayed breaking ceiling,
  // not a second H0*VIS height system, and flight time is derived from that
  // apex under gravity below instead of being randomized independently.
  float breakScale = breakerCeilM(vec2(x0, zLaunch));
  float sprayLift = breakScale*(0.06 + 0.22*seedY)*(0.35 + 0.65*plunge);
  sprayLift *= mix(1.0, 1.08, crashMode);
  float z = zLaunch + vz*travelT;
  // ---- one landing line, two materials (#roller=, default OFF) ----
  // With the transported crash armed the spray is the EJECTA of the same
  // landing the deposit and the splash-up sheet come from — not a second
  // plume launched from the bore front ~8 m up-face of it (the two-loci defect
  // TODO item (a) named). Same clock (tf is already this station's age past
  // CRASH_PEAK_S); the locus moves to impactLandingAt's zL and the arc is
  // thrown UP to the splash-up's own ballistic peak and back to the water.
  // The spray decides nothing: it reads the landing.
#ifdef ROLLER
  if (u_roller > 0.0) {
    vec4 landS = impactLandingAt(x0, u_time);
    if (landS.w > 0.0) {
      float peakS = splashUpPeakM(landS.y)*(0.35 + 0.65*seedY);
      z = landS.x + vz*travelT;
      sprayLift = peakS;
    }
  }
#endif
  // A ballistic launched at v0 = sqrt(2*g*apex) returns to its baseline after
  // Tf = 2*v0/g. The old independent Tf let equal-height droplets hang for
  // arbitrarily different times and implied a different gravity per seed.
  float v0 = sqrt(2.0*G*max(sprayLift, 0.0));
  float Tf = 2.0*v0/G;
  float u01 = clamp(tf/max(Tf, 1e-3), 0.0, 1.0);
  float airborne = (tf > 0.0 && tf < Tf) ? 1.0 : 0.0;
  float x = x0 + (seedZ - 0.5)*2.4 + (h2 - 0.5)*1.8*u01;   // randomized spacing + drift
  float sprayY = max(v0*tf - 0.5*G*tf*tf, 0.0);
  // One surface authority on every build: the ballistic is an offset over the
  // exact displaced water geometry. At launch and landing the offset is zero,
  // so the spray cannot detach even as breaker height, fold, shoaling, setup or
  // the transported roller changes beneath it.
  float fS, pS, bS, cS, lS, aS, kS;
  vec3 base = surfacePos(vec2(x, z), u_time, fS, pS, bS, cS, lS, aS, kS);
  vec3 world = base + vec3(0.0, sprayY, 0.0);
  vec4 mv = modelViewMatrix*vec4(world, 1.0);

  // Geometry, not a screen-space dot. The quad is a narrow physical filament
  // in world metres, aligned to the droplet's instantaneous ballistic velocity
  // after that velocity is transformed into the camera plane. Length and width
  // scale from the same local breaking ceiling as the trajectory; neither is a
  // pixel radius, so distance and wave size retain their meaning.
  vec3 velocityWorld = vec3((h2 - 0.5)*1.8/max(Tf, 1e-3), v0 - G*tf, vz);
  vec2 velocityView = (mat3(modelViewMatrix)*velocityWorld).xy;
  vec2 along = velocityView/max(length(velocityView), 1e-4);
  vec2 across = vec2(-along.y, along.x);
  float filamentLength = breakScale*(0.035 + 0.085*seedY)
                       * (0.55 + 0.45*plunge)*(1.0 - 0.25*u01);
  float filamentWidth = breakScale*(0.004 + 0.006*seedZ)
                      * (1.0 - 0.35*u01);
  // Derive quad corner from gl_VertexID (indices 0,1,2,0,2,3 -> unit square)
  // because headless ANGLE/Metal reads InstancedBufferGeometry position as zero.
  vec2 corner0 = vec2((gl_VertexID == 1 || gl_VertexID == 2) ? 1.0 : -1.0, (gl_VertexID >= 2) ? 1.0 : -1.0);
  mv.xy += along*(0.5*filamentLength*corner0.x)
         + across*(0.5*filamentWidth*corner0.y);
  vSprayUV = corner0*0.5 + 0.5;

  float grain = 0.40 + 0.60*smoothstep(0.08, 0.98, h1);
  // launch-window weight: droplets only leave while the crash is actually
  // throwing water (widened impact bell); life.z + life.w keeps mid-flight
  // droplets lit through the bore phase instead of gating on the fast-decaying
  // impact term alone.
  float lw = exp(-0.5*pow((delay - CRASH_PEAK_S)/(CRASH_SIGMA_S*2.6), 2.0));
  float live = clamp(u_breakShape, 0.0, 1.0)*(life.z + 0.8*life.w)*lw*grain*airborne;
  // Become visible while still within a thin skin of the launch surface; the
  // old 0.10 ramp hid the attached base until the arc was already metres high.
  // Melt out over the last quarter so splashdown joins the foam, not pops off.
  float ends = smoothstep(0.0, 0.025, u01)*(1.0 - smoothstep(0.72, 1.0, u01));
  // SIZE_AUDIT open item 3: launch height already scales with H0 but droplet
  // opacity did not. Same 1.5 m calibration anchor (factor == 1.0 at H0 = 1.5,
  // so every 1.5 m preset is unchanged); tighter clamp than the foam factor
  // because alpha saturates faster than surface whiteness.
  float sizeSpray = clamp(u_H0/1.5, 0.7, 1.4);
  // 2.40 slammed alpha to a hard 1.0 for most of the population: an opaque
  // white square is an OBJECT, and objects read as detached. Enough gain to
  // carry the thinner instantaneous mass of a sigma = 0.20 s burst, not enough
  // to saturate.
  float crashGain = mix(1.0, 1.30, crashMode);
  vSprayAlpha = clamp(live*(0.30 + 0.70*seedY)*ends*sizeSpray*crashGain,
                      0.0, 1.0);
  vSprayShade = 0.72 + 0.28*seedZ;
  gl_Position = projectionMatrix*mv;
}
`;

// ---------- the curtain (#curtain=1, 2026-08-24, default OFF) ----------
// THE VOID, CLOSED WITH GEOMETRY. The bend (#curl) takes the crest band over
// itself and stops: past the tip there is nothing — a lip hanging over open
// water, measured on the pocket transects as foam-bright top samples with bare
// water directly beneath (TODO 2026-08-22: 21 of 279 overhang bins, worst gap
// 7.67 m). A real plunging lip is joined to the face by a falling CURTAIN, and
// the space the curtain encloses is the barrel. Painting the foam out would
// treat the symptom; this is the recommended fix (1): real geometry joining
// the thrown lip back down to the face.
//
// HOW IT IS BUILT. A strip mesh, shader-authored like the spray but CONNECTED:
// position.x is alongshore world metres, position.y is the fall parameter
// v in [0,1] (0 = lip tip, 1 = landing). Both ends are evaluations of the
// SHIPPED surface, not estimates of it:
//   * the tip is surfacePos at the crest source point — the vertex the bend
//     carries farthest over — so the curtain hangs from the drawn lip, and
//     moves with every term that moves the lip (choppy, throw ceiling, bend);
//   * the landing is surfacePos at a source point CURT_REACH·h_crest
//     shoreward, so the bottom edge sits ON the drawn face. C0 at both ends
//     by construction — no seam to tune.
// Between them a quadratic Bezier whose control point continues the bend's
// own tangent at the tip (t = (sin th, cos th) in the (z, y) plane), so the
// jet leaves the lip tangentially instead of kinking off it.
//
// WHAT GATES IT. The curl out of surfacePos — th/PI, the turns of overturn
// the bend actually performed. No overturn, no curtain: spilling sites hang
// nothing, lulls hang nothing, and with u_curl = 0 the gate is identically
// zero (curl is only written by the bend). #curtain therefore REQUIRES
// #curl=1 to draw anything; that is the roadmap, not an accident — the
// curtain is the piece the bend was measured to be missing, and the two are
// judged together (#curl=1&lip=1&curtain=1). breakMask is applied the same
// way the aer path applies it: a section gap is line transport, not a
// breaking crest, and hangs no curtain.
//
// CURT_REACH: the landing sits 0.9·h_crest shoreward of the crest source.
// AUTHORED, in the wave's own length (the #lamcap lesson: no world-space
// constants in displacement paths). The 0.9 is the classical plunging-jet
// picture — the jet lands roughly a face height ahead — and is the knob the
// Mead & Black vortex-ratio refinement would replace (MODEL.md 1.4). The
// constant is declared in shared/model-glsl.js (spliced through
// SURFACE_PRELUDE) since 2026-09-01, because the transported crash
// (impactSourceAt) seeds its deposit at this same landing.
export const CURTAIN_VERT = `
${SURFACE_PRELUDE}
${SURFACE_GLSL}
varying float vCurtA;    // curtain alpha: overturn gate x far fade
varying vec2  vCurtUV;   // (alongshore metres, fall parameter v) for streaks

void main(){
  float x0 = position.x;               // alongshore, world metres
  float v  = position.y + 0.5;         // PlaneGeometry y in [-0.5, 0.5] -> [0,1]

  // The crest source point nearest the break line — the zipper's lip. Same
  // construction as the bend's dzC, solved for z instead of measured from it:
  // theta falls shoreward at kz, so the crest (theta = 0) sits thetaW/kz
  // shoreward of the break line.
  float zb     = breakLine(x0);
  float w      = 2.0*PI/u_T;
  float kk     = kLocalAt(vec2(x0, zb));
  float thetaB = w*u_time - wavePhaseAt(vec2(x0, zb), u_time);
  float thetaW = mod(thetaB + PI, 2.0*PI) - PI;
  float kz     = max(kk*cos(swellPhi()), 0.25*kk);
  float zc     = zb + thetaW/kz;

  // Both ends of the curtain are the shipped surface itself. WHERE and WHEN
  // they are sampled depends on the handoff (below), so settle that first and
  // evaluate the surface once per end, from one call site: four inlined
  // copies of the wave model took Direct3D's compiler over a minute (see
  // choppyPos).
  float hC      = crestCeilM(vec2(x0, zc));
  vec2  tipXZ   = vec2(x0, zc);
  vec2  landXZ  = vec2(x0, zc + CURT_REACH*hC);
  float tipTime = u_time;
#ifdef BREAKING_BODY
  // A shutting section uses the same one-way handoff without opting into
  // the classic barrel profile. Visibility still comes from the actual curl
  // and surface contact below; section character cannot mint a curtain.
  bool handoff = max(classicDescentWeightAt(x0), sectionShut(x0)
                   * step(0.5, u_onset) * step(0.5, u_curl)) > 0.0;
#else
  bool handoff = classicDescentWeightAt(x0) > 0.0;
#endif
  vec4  landing = breakerLandingFrameAt(x0, u_time);
  float age     = landing.z + CRASH_PEAK_S;
  float endAge  = CRASH_PEAK_S + 1.5*CRASH_SIGMA_S;
  bool airborne = handoff && age > 0.0 && age < endAge;
  if (airborne) {
    // Once the source has released, sample its impact pose. The current
    // grid's later unbending must not pull an airborne sheet back uphill.
    tipTime = u_time - max(landing.z, 0.0);
    tipXZ.y = age < CRASH_PEAK_S ? zc : landing.w;
    landXZ.y = landing.x;
  }
  float l1 = 0.0, l2 = 0.0, curlT = 0.0;
  vec3 Ptip = vec3(0.0), Pland = vec3(0.0);
  int endTaps = u_T > 0.0 ? 2 : 1;   // always 2: a bound the compiler cannot unroll
  for (int i = 0; i < endTaps; i++) {
    float fT, pT, bT, cT, lT, aT, kT;
    vec3 Pt = surfacePos(i == 0 ? tipXZ : landXZ, i == 0 ? tipTime : u_time,
                         fT, pT, bT, cT, lT, aT, kT);
    if (i == 0) { Ptip = Pt; l1 = lT; curlT = kT; }
    else { Pland = Pt; l2 = lT; }
  }

  // Overturn gate: full curtain only where the lip is genuinely over
  // (curl = th/PI; 0.35 turns = 63 deg). Land kills it — a lip clamped to
  // the bed hangs nothing (surfacePos already zeroed curl there, but the
  // landing can be ashore of the tip on the last metres of the point).
  float gate = smoothstep(0.30, 0.55, curlT) * breakMask(x0)
             * (1.0 - l1) * (1.0 - l2) * farFadeAt(vec2(x0, zc));

  // Tangent continuation: the bend's arc direction at the tip, in (z, y) —
  // with the y component FLOORED AT ZERO. Below 90 deg of overturn the arc
  // tangent still points upward, and the first cut used it raw: the control
  // point sat ABOVE the lip and the curtain arced up out of the crest before
  // falling — a pale veil floating over the wave (live report 2026-08-24).
  // The curtain inherits the bend's own contract: it never lifts.
  float thTip = curlT*PI;
  vec2  tan2  = vec2(sin(thTip), min(cos(thTip), 0.0));
  float span  = distance(Ptip.zy, Pland.zy);
  vec2  ctrl  = Ptip.zy + tan2*0.45*span;
  ctrl.y = min(ctrl.y, Ptip.y);   // belt and braces: no control point above the lip

  // Quadratic Bezier tip -> landing, walked only as far as the overturn has
  // earned: the fall parameter is v*gate, so a marginal station hangs a short
  // jet growing off the lip instead of a full-size sheet at ghost alpha —
  // the second half of the same floating-veil defect. Full gate = full drop,
  // C0 at the landing exactly when the overturn is complete.
  float vG = v*gate;
  float u1 = 1.0 - vG;
  vec2 zy = u1*u1*Ptip.zy + 2.0*u1*vG*ctrl + vG*vG*Pland.zy;
  vec3 P  = vec3(x0, zy.y, zy.x);
  if (!(P.x == P.x && P.y == P.y && P.z == P.z)) P = Ptip;   // NaN guard (house rule)

  // A young jet is still water, not gauze: opacity rises much faster than
  // geometric reach (sqrt), so what exists reads solid.
  vCurtA  = sqrt(gate);
  // The opt-in handoff gives progress and visibility separate jobs. A weak
  // section can carry less visible water without shortening its flight, and
  // the top edge clears toward the landing after impact instead of retrieving
  // the bottom edge when curl fades. Every value is a function of local age;
  // no accumulated state, new event clock, or retiming of splash/foam.
  if (handoff) {
    vCurtA = 0.0;
    vG = age >= endAge ? 1.0 : 0.0;
    if (airborne) {
#ifdef BREAKING_BODY
      float receiverSource, receiverValid;
      // Solve only for an actually turned lip. The source clock and source
      // pose above remain the shared impact event, including after release.
      if (curlT > 0.30) {
        Pland = breakerSurfaceContactAt(x0, u_time, Ptip, landing,
                                        receiverSource, receiverValid);
        l2 = 1.0 - receiverValid;
      }
#endif
      float head = clamp(age/CRASH_PEAK_S, 0.0, 1.0);
      head *= head;
      float tail = smoothstep(CRASH_PEAK_S, endAge, age);
      vG = mix(tail, head, v);
      thTip = curlT*PI;
      // Follow both displaced endpoints in all three axes. A source x is not
      // necessarily the drawn surface x after horizontal displacement.
      vec3 tangent = vec3(0.0, min(cos(thTip), 0.0), sin(thTip));
      vec3 control = Ptip + tangent*0.45*distance(Ptip, Pland);
      control.y = clamp(control.y, min(Pland.y, Ptip.y), Ptip.y);
      control.z = clamp(control.z, Ptip.z, max(Pland.z, Ptip.z));
      float u = 1.0 - vG;
      P = u*u*Ptip + 2.0*u*vG*control + vG*vG*Pland;
      gate = smoothstep(0.30, 0.55, curlT) * breakMask(x0)
           * (1.0-l1) * (1.0-l2) * farFadeAt(vec2(x0, zc));
      // An overturned source map can put its nominal foot above or behind
      // its tip. Such a span cannot depict a falling forward sheet. Fade it
      // at contact instead of drawing an upward/backward curtain.
      float contact = smoothstep(0.0, 0.08*landing.y, Ptip.y-Pland.y)
                    * smoothstep(0.0, 0.08*landing.y, Pland.z-Ptip.z);
      vCurtA = sqrt(gate)*contact*(1.0-smoothstep(0.5, 1.0, tail));
    }
    if (!(P.x == P.x && P.y == P.y && P.z == P.z)) { P = Ptip; vCurtA = 0.0; }
  }
  vCurtUV = vec2(x0, v);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0);
}
`;

// Aerated falling water: the whitest thing in frame in field footage, streaked
// vertically because it is water in free fall, darkening slightly toward the
// landing where it entrains into the bore. Streak motion runs DOWN the curtain
// on the simulation clock (seconds — rate independence), not the frame clock.
export const CURTAIN_FRAG = `
varying float vCurtA;
varying vec2  vCurtUV;
uniform float u_time;
uniform float u_sunUp;

// Local value noise: MODEL_GLSL's vnoise2 lives in the vertex stage's prelude
// and is not spliced here; the curtain needs one octave, so it carries its
// own copy of the same hash rather than pulling the whole model in.
float chash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float cnoise2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0 - 2.0*f);
  return mix(mix(chash21(i), chash21(i + vec2(1.0, 0.0)), u.x),
             mix(chash21(i + vec2(0.0, 1.0)), chash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main(){
  float streak = cnoise2(vec2(vCurtUV.x*0.9, vCurtUV.y*3.0 - u_time*1.4));
  float alpha = vCurtA * (0.80 + 0.20*streak);
  if (alpha < 0.02) discard;
  vec3 foamCol = mix(vec3(0.76, 0.80, 0.79), vec3(0.97), 0.35 + 0.65*streak);
  foamCol *= (1.0 - 0.18*vCurtUV.y) * (0.24 + 0.76 * clamp(u_sunUp, 0.0, 1.0));   // entrains darker toward landing + twilight coherence
  gl_FragColor = vec4(foamCol, alpha);
}
`;

// ---------- the splash-up sheet (#roller=, 2026-09-01, default OFF) ----------
// THE THROWN MASS. The first roller pass left a material floor at the landing:
// a brighter patch of foam that was already there, 0.3% of the frame. A
// plunging jet landing on the face throws a sheet UP (Peregrine 1983's
// splash-up), of the order of the breaking height — vertical extent the grid
// cannot carry without recreating the detached plate 1fa3f84 removed. So, like
// the curtain, it is a strip mesh authored from the shipped surface: position.x
// is alongshore world metres, position.y the rise parameter v in [0,1]. Its
// foot is surfacePos at the station's landing (impactLandingAt, the same point
// the deposit is seeded at and the curtain lands on), its height is
// splashUpHeight — a ballistic in physical metres under G, so a bigger wave
// throws higher and longer with no duration knob — leaning shoreward with the
// jet's momentum. It is gated by the landing's own strength (zero before
// contact, zero when u_roller = 0, zero at spilling sites through the same
// contact ramp), so it is a consumer of impactLandingAt, never an authority.
// Compiled only under ROLLER (main.js builds the mesh only for a #roller boot).
export const SPLASHUP_VERT = `
${SURFACE_PRELUDE}
${SURFACE_GLSL}
varying float vSplA;     // sheet alpha
varying vec2  vSplUV;    // (alongshore metres, rise parameter v)
varying float vSplLife;  // 0 rising -> 1 fallen

void main(){
#ifdef ROLLER
  float x0 = position.x;
  float v  = position.y + 0.5;
  vec4  land = impactLandingAt(x0, u_time);        // zL, hC, tauD, strength
  float tauD = land.z;
  float Tf   = splashUpFlightS(land.y);
  float f1, p1, b1, c1, l1, a1, k1;
  vec3  Pb = surfacePos(vec2(x0, land.x), u_time, f1, p1, b1, c1, l1, a1, k1);
  // Ragged top: the sheet is not one height along the line. Two octaves in x,
  // rolling on the simulation clock (seconds).
  float rag = 0.62 + 0.38*(0.6*vnoise2(vec2(x0*0.45, u_time*1.7))
                         + 0.4*vnoise2(vec2(x0*1.30 + 3.0, u_time*2.6)));
  float hUp = splashUpHeight(tauD, land.y)*rag;
  float life = (tauD > 0.0 && tauD < Tf) ? clamp(tauD/Tf, 0.0, 1.0) : 1.0;
  // The jet's forward momentum: the sheet leans shoreward as it rises and
  // collapses forward onto the roller it becomes.
  float lean = (0.35 + 0.55*life)*hUp;
  vec3 P = Pb + vec3(0.0, hUp*v, lean*v);
  if (!(P.x == P.x && P.y == P.y && P.z == P.z)) P = Pb;   // NaN guard (house rule)
  float gate = clamp(land.w, 0.0, 1.0) * (1.0 - l1) * farFadeAt(vec2(x0, land.x));
  gate *= (tauD > 0.0 && tauD < Tf) ? 1.0 : 0.0;
  // Solid on the way up, thinning as it falls and disperses.
  gate *= smoothstep(0.0, 0.05, tauD) * (1.0 - smoothstep(0.55, 1.0, life));
  vSplA    = gate;
  vSplUV   = vec2(x0, v);
  vSplLife = life;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0);
#else
  vSplA = 0.0; vSplUV = vec2(0.0); vSplLife = 0.0;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);   // off-screen: no ROLLER build draws nothing
#endif
}
`;

// Thrown aerated water: streaked vertically (it is water in flight), whitest at
// the base where the mass is, thinning to a ragged top. Streaks run UP the
// sheet while it rises and down as it falls, on the simulation clock.
export const SPLASHUP_FRAG = `
varying float vSplA;
varying vec2  vSplUV;
varying float vSplLife;
uniform float u_time;

float shash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float snoise2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0 - 2.0*f);
  return mix(mix(shash21(i), shash21(i + vec2(1.0, 0.0)), u.x),
             mix(shash21(i + vec2(0.0, 1.0)), shash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main(){
  float dirS   = vSplLife < 0.5 ? -1.0 : 1.0;
  float streak = snoise2(vec2(vSplUV.x*1.1, vSplUV.y*3.5 + dirS*u_time*1.6));
  float grain  = snoise2(vec2(vSplUV.x*4.0, vSplUV.y*9.0 - u_time*2.2));
  // ragged top edge: the sheet frays into spray over its upper half
  float top = 1.0 - smoothstep(0.45, 1.0, vSplUV.y*(0.85 + 0.30*streak));
  float alpha = vSplA * top * (0.70 + 0.30*grain);
  if (alpha < 0.02) discard;
  vec3 foamCol = mix(vec3(0.80, 0.84, 0.84), vec3(0.985), 0.45 + 0.55*streak);
  foamCol *= 1.0 - 0.10*(1.0 - vSplUV.y);   // entrains a touch darker at the foot
  gl_FragColor = vec4(foamCol, clamp(alpha, 0.0, 0.96));
}
`;

// ---------- the impact plume (#crash=, 2026-09-24, default OFF) ----------
// THE CRASH AS A BODY. After the curtain clears (0.72 s) the shipped frame has
// nothing at the landing but the spray filaments and the grid's bore paint;
// the thrown-mass sheet (SPLASHUP_VERT) exists only in a #roller build. A
// crashing wave reads as: the jet hits the trough, a white plume erupts
// forward and up (briefly above lip height), then collapses into the tumbling
// bore that outruns the face. This is that plume as a VOLUME: an instanced
// cluster of large, lit, noise-eroded puffs (metres, sized off h_crest — not
// pixel sprites) whose centres are distributed along an ARCH from the drawn
// LIP forward and down to the jet's CONTACT point on the face ahead, humped
// outward along the face normal, spread sideways along the line, rising on
// the eruption and settling onto the face as it collapses. Two ribbon cuts
// (a dome on the landing, then a lip->contact sheet) were rejected on opened
// frames: both read as a translucent sail — a sheet has no thickness from any
// camera. Puffs do. The cotton-ball critique of the old spray was about small
// solid-core circular sprites; these are h_crest-scale bodies with eroded
// edges, a sphere-normal Lambert (lit top, shadowed underside), and a shared
// silhouette, which is what a splash-up looks like in the field crop.
//
// WHERE (measured, not assumed — docs/research/CRASH_PLUME_2026-09-24.md).
// The first cut stood on surfacePos at the shared landing zL. On the GPU
// transect at Sewers x=-52 that source point is drawn at y 7.8-10 m, BEHIND
// the lip's forward-most drawn point (the fold puts source z -242..-230 at
// drawn z -230..-237), so it rose off the crest's back — LIP_DESCENT's "the
// receiving face can be above or behind the lip" seen again. The arch runs:
//   lip     = surfacePos at the crest source nearest the break line —
//             CURTAIN_VERT's own Ptip construction, so the plume erupts from
//             the lip the curtain hangs off;
//   contact = the DRAWN lip plus the profile's own landing offset: the
//             ballistic reach bpReach(xi, hC, c) (shared/breaker-profile-glsl,
//             the number the tube's jet lands at) along the tube's sweep axis,
//             at the profile's landing level (lip - hC, still water under the
//             crest). Track C's first anchor, surfacePos at a SOURCE point
//             zc + 1.9 hC, was measured drawn at y 7.8-10 m behind the lip at
//             Sewers x=-52 (the fold remaps source -242..-230 to drawn
//             -230..-237), so anything anchored through the source->drawn
//             map stands on the crest's back. Anchoring in DRAWN space off the
//             lip's own sample sidesteps the fold (CRASH_DRAW note, 2026-09-24).
//             The 0.35 hC floor is tube.js's ("landing stays ahead of the crest").
// The plume decides nothing about where or when the wave breaks: locus,
// ceiling, clock and strength are impactLandingAt / breakerLandingFrameAt.
//
// CLOCK. tauD = seconds since THIS station's landing (impact at CRASH_PEAK_S on
// the lifecycle clock): erupt over PLUME_RISE_S, hold, collapse onto the
// lip->contact chord and hand off to the grid's bore by PLUME_END_S. Authored
// SECONDS (rate independence); no accumulated state, so speed=0, seeks and
// filmsheets are exact. The shared clock is untouched — the field bracket
// (FIELD_WAVE_MOTION 2026-09-15: curtain -> broad plume in 0.23-0.70 s, merged
// whitewater ~0.7-0.9 s after the curtain) is reconciled against
// CRASH_PEAK_S / 0.72 s in the note, not by moving a model constant.
//
// ALONG THE LINE. One station's clock lights ~Vp x 0.9 s of line, ~4.5 m at
// Sewers (measured): a fin. The field plume is ~3 face heights wide (8 frames,
// 2026-09-24 field crop). Thrown mass spreads sideways, so each puff flies
// up to PLUME_SPREAD_HC crest heights along the line from the station whose
// clock it is on — the spread is a fraction of the ceiling, not a metre
// constant, and the clock and landing remain the station's own.
//
// SIZE. Peak hump is PLUME_OVER x splashUpPeakM(hC) (0.70 of the ceiling, the
// number the bend/curtain/splash-up size off) outward from the chord midpoint,
// which at Sewers puts the top about a quarter ceiling over the lip — the
// field plume tops out at the crest line (+/-5%) from a lower camera. Puff
// radii are fractions of hC.
//
// BUILD. Compiled ONLY under ROLLER, because impactLandingAt/splashUpPeakM
// live under #ifdef ROLLER in the model and this project does not edit the
// shared model for a flag. main.js builds this mesh with its OWN material
// (defines ROLLER, u_roller aliased to u_crash), so the grid shader text and
// the default frame are untouched by construction — the same
// separate-material route the splash-up took. In a plain build the mesh is
// never created (see main.js plume block).
export const PLUME_VERT = `
attribute vec4 aPuff;    // (station x0 [m], arch parameter s in [0,1], r1, r2)
attribute vec4 aPuff2;   // (r3, r4, r5, r6) uniform randoms
${SURFACE_PRELUDE}
${SURFACE_GLSL}
// bpReach (the contact anchor) reaches this shader through SURFACE_PRELUDE's
// guarded splice: the plume material defines TUBE privately (main.js), the
// way it defines ROLLER. A default boot never compiles this text at all.
varying float vPlA;      // puff alpha (landing strength x life window x spread)
varying vec2  vPlUV;     // quad corner in [-1,1], rotated
varying vec3  vPlSeed;   // (noise offset x, noise offset y, life 0..1)
varying vec3  vPlSunV;   // sun direction in view space, for the sphere Lambert

const float PLUME_RISE_S    = 0.28;   // impact -> full height (eruption)
const float PLUME_HOLD_S    = 0.45;   // collapse begins
const float PLUME_END_S     = 0.90;   // gone; the bore owns the whitewater from here
const float PLUME_OVER      = 1.00;   // hump / splashUpPeakM(hC) outward from the lip->contact chord
const float PLUME_REACH_MIN_HC = 0.35; // contact floor ahead of the drawn lip (tube.js's landing floor)
const float PLUME_TOP_HC    = 0.15;   // puff centres never above lip + this x hC (CURL_TRUTH 1.3: forward, not up)
const float PLUME_SPREAD_HC = 1.40;   // alongshore reach of thrown mass, crest heights
// Same sun the water is lit by: the shared u_sunDir uniform (see SKY_GLSL).
uniform vec3 u_sunDir;
#define PLUME_SUN u_sunDir

// Life envelope of one station's landing: (height factor, life 0..1, alpha gate).
vec3 plumeEnvelope(float tauD, float strength){
  float rise = smoothstep(0.0, PLUME_RISE_S, tauD);
  rise = rise*(2.0 - rise);                       // ease-out eruption
  float fall = 1.0 - smoothstep(PLUME_HOLD_S, PLUME_END_S, tauD);
  float life = clamp(tauD/PLUME_END_S, 0.0, 1.0);
  float inWin = (tauD > 0.0 && tauD < PLUME_END_S) ? 1.0 : 0.0;
  float gate = clamp(strength*1.6, 0.0, 1.0) * inWin
             * smoothstep(0.0, 0.04, tauD) * (1.0 - smoothstep(0.60*PLUME_END_S, PLUME_END_S, tauD));
  return vec3(rise*fall*inWin, life, gate);
}

void main(){
#ifdef ROLLER
  float x0 = aPuff.x;
  float s  = clamp(aPuff.y, 0.0, 1.0);
  vec4  land  = impactLandingAt(x0, u_time);            // zL, hC, tauD, strength
  vec3  env   = plumeEnvelope(land.z, land.w);
  vPlSunV = normalize(mat3(modelViewMatrix)*PLUME_SUN);
  // Quad corner from the vertex id (index 0,1,2,0,2,3 -> corners of a unit
  // square), NOT the position attribute: under headless ANGLE/Metal the
  // instanced draw read the position attribute as zero (measured 2026-09-24 — the spray's
  // identical recipe drew zero-area quads in the same rig), which is where
  // capture evidence comes from. gl_VertexID is WebGL2, which three.js
  // compiles every ShaderMaterial for here.
  vec2 corner0 = vec2((gl_VertexID == 1 || gl_VertexID == 2) ? 1.0 : -1.0, (gl_VertexID >= 2) ? 1.0 : -1.0);
  vPlUV   = corner0;
  vPlSeed = vec3(aPuff2.x*37.0, aPuff2.y*53.0, env.y);
  if (env.z <= 0.0) {                                   // dead station: no surface work, off-screen
    vPlA = 0.0;
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec4  frame = breakerLandingFrameAt(x0, u_time);      // zL, hC, tauD, zc at impact
  float hC = land.y;
  float life = env.y;

  // The live lip — CURTAIN_VERT's tip construction (crest source nearest the
  // break line) — and the contact point ahead of it.
  float zb     = breakLine(x0);
  float w      = 2.0*PI/u_T;
  float kk     = kLocalAt(vec2(x0, zb));
  float thetaB = w*u_time - wavePhaseAt(vec2(x0, zb), u_time);
  float thetaW = mod(thetaB + PI, 2.0*PI) - PI;
  float kz     = max(kk*cos(swellPhi()), 0.25*kk);
  float zcNow  = zb + thetaW/kz;
  float f1, p1, b1, c1, l1, a1, k1;
  vec3  Plip = surfacePos(vec2(x0, zcNow), u_time, f1, p1, b1, c1, l1, a1, k1);
  // Contact in DRAWN space: the lip's own sample plus the profile's landing
  // offset. Sweep axis and phase speed are tube.js tubeFrame's (the local
  // propagation direction from the carrier phase, guarded shoreward; c = w/k),
  // reach is bpReach in physical metres (horizontal metres are not VIS-scaled),
  // level is the profile's landing y = 0, i.e. one ceiling under the lip.
  float e  = 2.0;
  vec2  pg = vec2(wavePhaseAt(vec2(x0 + e, zcNow), u_time) - wavePhaseAt(vec2(x0 - e, zcNow), u_time),
                  wavePhaseAt(vec2(x0, zcNow + e), u_time) - wavePhaseAt(vec2(x0, zcNow - e), u_time))/(2.0*e);
  vec2  dir = pg/max(length(pg), 1e-4);
  if (!(dir.y > 0.3)) dir = vec2(0.0, 1.0);
  float cPh = w/max(kk, 1e-4);
  float sL  = max(bpReach(u_xi, hC/VIS, cPh), PLUME_REACH_MIN_HC*hC);
  vec3  Pcon = Plip + vec3(dir.x*sL, -hC, dir.y*sL);

  // Hump direction: the outward normal of the lip->contact chord in the
  // (y, z) plane — up AND SHOREWARD, the jet's momentum. A steep face throws
  // the plume forward more than up; a flat chord throws it straight up.
  vec3 chord = Pcon - Plip;
  vec2 nYZ = vec2(chord.z, -chord.y);
  nYZ = length(nYZ) > 1e-3 ? normalize(nYZ) : vec2(1.0, 0.0);
  if (nYZ.x < 0.0) nYZ = -nYZ;
  vec3 hump = vec3(0.0, nYZ.x, nYZ.y);

  // The mass moves: puffs slide toward the contact and beyond as the plume
  // collapses into the bore (s advances with life), and the whole cluster
  // erupts outward with the envelope and settles back onto the chord.
  float sE   = clamp(s + 0.30*life*life, 0.0, 1.15);
  float dome = pow(max(1.0 - (2.0*sE - 1.0)*(2.0*sE - 1.0), 0.0), 0.65);
  float rag  = 0.72 + 0.28*(0.6*vnoise2(vec2(x0*0.35, u_time*1.3))
                          + 0.4*vnoise2(vec2(x0*1.10 + 7.0, u_time*2.1)));
  float H    = PLUME_OVER*splashUpPeakM(hC)*env.x*rag;
  // Radial position inside the body: r3 spreads puffs between the chord and
  // the hump (denser toward the surface), r4 along the line.
  float radial = 0.25 + 0.95*aPuff2.z;
  float bulge  = H*dome*radial;
  float spread = (aPuff2.w - 0.5)*2.0*PLUME_SPREAD_HC*hC*(0.35 + 0.65*env.x)*(0.6 + 0.4*dome);
  vec3 C = Plip + chord*sE + hump*bulge + vec3(spread, 0.0, 0.0);
  // a little tumble: each puff wobbles on its own phase, in seconds
  C += hump*0.12*hC*sin(u_time*2.3 + aPuff.z*6.2831) * env.x
     + vec3(0.0, 0.0, 0.10*hC*sin(u_time*1.7 + aPuff.w*6.2831)) * env.x;

  // Puff radius in metres: a fraction of the ceiling, bigger at the body's
  // heart, growing with the eruption, thinning as it collapses.
  float heart  = 1.0 - 0.5*abs(2.0*sE - 1.0);
  float radius = hC*(0.16 + 0.20*aPuff.z)*(0.45 + 0.55*heart)*(0.55 + 0.45*env.x)*(1.0 - 0.35*life*life);

  // Visibility: the landing's strength x life window, thinner far along the
  // line and beyond the contact, and never over dry land.
  float along = 1.0 - smoothstep(0.55, 1.0, abs(aPuff2.w - 0.5)*2.0);
  float gate  = env.z * (1.0 - l1) * farFadeAt(vec2(x0, land.x))
              * (0.55 + 0.45*along) * (1.0 - smoothstep(1.0, 1.15, sE));
  // The crest line is conserved through the collapse (CURL_TRUTH 1.3: nothing
  // rises more than ~0.15 H_f over the crest that preceded it); the hump's
  // surplus goes forward along the chord instead of up.
  C.y = min(C.y, Plip.y + PLUME_TOP_HC*hC);
  if (!(C.x == C.x && C.y == C.y && C.z == C.z)) { C = Pcon; gate = 0.0; }   // NaN guard (house rule)
  if (!(gate == gate) || !(radius == radius)) { gate = 0.0; radius = 0.0; }

  // Billboard in view space, rotated per puff so the erosion is not aligned.
  float ang = aPuff.w*6.2831;
  vec2  rot = vec2(cos(ang), sin(ang));
  vec2  corner = vec2(corner0.x*rot.x - corner0.y*rot.y, corner0.x*rot.y + corner0.y*rot.x);
  vec4  mv = modelViewMatrix*vec4(C, 1.0);
  mv.xy += corner*radius;
  vPlA = gate;
  gl_Position = projectionMatrix*mv;
#else
  vPlA = 0.0; vPlUV = vec2(0.0); vPlSeed = vec3(0.0); vPlSunV = vec3(0.0, 1.0, 0.0);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);   // off-screen: a non-ROLLER compile draws nothing
#endif
}
`;

// Freshly aerated mass: each puff is a lit body — sphere-normal Lambert with
// the water's own floor (GRID_FRAG lamL = 0.42 + 0.58*N.sun), so tops read
// white and undersides grey-blue — with a boiling two-octave erosion of its
// edge that advances as the plume collapses, so the cluster frays into spray
// instead of staying a set of discs. Simulation clock throughout.
export const PLUME_FRAG = `
varying float vPlA;
varying vec2  vPlUV;
varying vec3  vPlSeed;
varying vec3  vPlSunV;
uniform float u_time;

float phash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float pnoise2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0 - 2.0*f);
  return mix(mix(phash21(i), phash21(i + vec2(1.0, 0.0)), u.x),
             mix(phash21(i + vec2(0.0, 1.0)), phash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main(){
  vec2  q  = vPlUV;
  float rr = length(q);
  if (rr > 1.0) discard;
  float life = vPlSeed.z;
  vec2  o = vPlSeed.xy;
  float boil = pnoise2(q*2.4 + o + vec2(0.0, -u_time*0.9))*0.6
             + pnoise2(q*5.5 + o*1.7 + vec2(u_time*0.6, 0.0))*0.4;
  // Eroded edge: the rim thins where the boil is thin, deeper as it collapses.
  float edgeAt = mix(0.62, 0.30, life);
  float edge = 1.0 - smoothstep(edgeAt, 1.0, rr*(0.80 + 0.45*boil));
  float alpha = vPlA * edge * (0.82 + 0.18*boil);
  if (alpha < 0.02) discard;
  vec3  N = vec3(q.x, q.y, sqrt(max(1.0 - rr*rr, 0.0)));
  float lam = 0.42 + 0.58*clamp(dot(N, normalize(vPlSunV)), 0.0, 1.0);
  vec3 lit    = vec3(0.985, 0.99, 1.0);
  vec3 shadow = vec3(0.60, 0.68, 0.74);
  vec3 col = mix(shadow, lit, clamp(lam*(0.80 + 0.30*boil), 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
}
`;

export const SPRAY_FRAG = `
varying float vSprayAlpha;
varying float vSprayShade;
varying vec2 vSprayUV;
uniform float u_sunUp;

void main(){
  vec2 q = vSprayUV*2.0 - 1.0;
  // Feather the physical filament's ends and sides independently. This is not
  // a radial point mask: overlapping samples remain threads instead of merging
  // into the circular, solid-core billboards reported as cotton balls.
  float endFade = 1.0 - smoothstep(0.55, 1.0, abs(q.x));
  float sideFade = 1.0 - smoothstep(0.20, 1.0, abs(q.y));
  float alpha = vSprayAlpha*endFade*sideFade;
  if (alpha < 0.012) discard;
  vec3 foam = mix(vec3(0.76, 0.80, 0.79), vec3(0.98), vSprayShade) * (0.30 + 0.70 * clamp(u_sunUp, 0.0, 1.0));
  gl_FragColor = vec4(foam, alpha);
}
`;

// ---------- sky dome ----------
// The dome is re-centered on the camera every frame (main.js), so the vertex
// position IS the view direction — no per-fragment camera math needed.
export const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SKY_FRAG = `
uniform float u_time;
uniform float u_camUnder;
varying vec3 vDir;
${SKY_GLSL}
${UNDER_GLSL}
void main() {
  vec3 col = skyColor(normalize(vDir), u_time);
  // Under water the backdrop is water: where the far bed and the far surface
  // do not quite meet, this is what shows, and it must not be sky.
  if (u_camUnder > 0.5) col = underWaterColor(normalize(vDir));
  col = pow(clamp(col, 0.0, 1.0), vec3(0.92));   // same grade as the water
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Seabed pass — the floor, drawn as its own surface so the free camera can
// dive and actually see the bottom descend. Before this, nothing existed below
// the water surface at all: diving got you the underside of the water plane
// (DoubleSide) and empty fog.
//
// Deliberately coarse (see main.js): the bed is a smooth ~7 m-post field, so
// it needs a fraction of the water grid's density and none of its ocean()
// evaluations. Land above the waterline is discarded here — the water mesh's
// land branch already owns it, and drawing both would z-fight.
// ---------------------------------------------------------------------------
// Past the finite NCEI patch, bedElevM clamps to the edge value, which would
// read as an infinite flat floor out to the 4 km skirt. Ramp it down instead,
// and keep it clearly a fade-to-deep rather than a claim about real depth.
// Shared by BED_VERT and BED_FRAG: the fragment discard has to reproduce the
// vertex elevation exactly, so these two must not be allowed to drift.
const BED_OUTSIDE_GLSL = `
float bedOutside(vec2 xz){
  vec2 lo = u_bedRect.xy, hi = u_bedRect.zw;
  vec2 d = max(max(lo - xz, xz - hi), vec2(0.0));
  return length(d);
}
`;

export const BED_VERT = `
uniform float u_time;
varying vec3  vBedPos;
varying float vBedDepth;   // metres of water overhead (0 at the waterline)
${MODEL_GLSL}
${BED_OUTSIDE_GLSL}

void main(){
  vec2 xz = position.xz;
  // The extrapolation ramp moved INTO bedElevM (2026-08-12) so the seabed and
  // the water grid's land path cannot disagree about the same ground; applying
  // it again here would double it.
  float e = bedElevM(xz) - u_waterLevel;
  vec3 P = vec3(xz.x, e, xz.y);
  vBedPos = P;
  vBedDepth = max(-e, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0);
}
`;

export const BED_FRAG = `
precision highp float;
uniform float u_time;
varying vec3  vBedPos;
varying float vBedDepth;
${MODEL_GLSL}
${DETAIL_GLSL}
${SKY_GLSL}
${BED_OUTSIDE_GLSL}
${FOG_GLSL}
${UNDER_GLSL}
uniform float u_camUnder;   // 1 when the eye is below the water surface

#define sunDirB u_sunDir

float bedCaustic(vec2 p, float t) {
    p *= 0.35;
    mat2 rot = mat2(0.866, -0.5, 0.5, 0.866);
    float c = 0.0;
    float a = 1.0;
    for (int i = 0; i < 3; i++) {
        p = rot * p * 1.5;
        float v = sin(p.x + t * 0.8) * cos(p.y - t * 0.8);
        // sharp peaks where the value crosses 0
        c += pow(1.0 - abs(v), 5.0) * a;
        a *= 0.5;
    }
    return c * 0.8;
}

void main(){
  vec2 xz = vBedPos.xz;
  // land is the water mesh's job (its vLand branch) — discarding here keeps
  // the two surfaces from fighting over the same fragments above the waterline.
  //
  // This tested vBedDepth, a VARYING, and that was the black fringe along the
  // whole shoreline. The bed grid is a quarter of the water grid in each axis,
  // so a bed cell straddling the waterline interpolates "still underwater"
  // across ground the fine water mesh has already drawn as beach. The bed then
  // paints a sliver there — and at shoreline sight distances the Beer-Lambert
  // term below has run to murk (0.05, 0.12, 0.13), which against lit sand
  // reads as black, not as water.
  // Re-test against the same field the geometry came from. Exact per fragment
  // and independent of the grid ratio, which the varying could never be.
  // It must reproduce BED_VERT's elevation IN FULL, extrapolation ramp
  // included: testing bare bedElevM punched a hole in the far seabed, because
  // outside the NCEI patch bedElevM clamps to an above-water edge value while
  // the vertex had already ramped that ground down to deep water.
  // The -0.02 epsilon assumed the water surface never dips below still level;
  // at the swash it does — detail chop and the breathing waterline notch the
  // surface locally under the sand, and the bed pokes through the notch as
  // near-black Beer-Lambert murk (the 2026-08-12 "black pixel goo" report,
  // set-phase dependent: 0 goo px at the sim=60 lull, 45 at the sim=110 peak
  // at the default view). Discard anything within SWASH_M of the LIFTED
  // waterline instead: deep enough to cover the chop amplitude, and in water
  // that shallow the murk term had rendered the bed invisible anyway.
  // (First attempt subtracted the lift with the old epsilon — that UN-discards
  // the swash band and drew murk across it: goo went 45 -> 450. Measured.)
  float swashM = 0.35 + VIS*setupLiftM(xz, u_time);
  // Ramp is inside bedElevM now (2026-08-12) — this must match BED_VERT's
  // elevation EXACTLY or the discard test punches holes in the far seabed.
  float eFrag = bedElevM(xz) - u_waterLevel;
  if (eFrag >= -swashM) discard;
  // normal by finite difference on the bed field itself
  float e = 1.5;
  float hx = bedElevM(xz + vec2(e,0.0)) - bedElevM(xz - vec2(e,0.0));
  float hz = bedElevM(xz + vec2(0.0,e)) - bedElevM(xz - vec2(0.0,e));
  vec3 N = normalize(vec3(-hx, 2.0*e, -hz));

  // sand, roughening to darker reef on steep faces — slope is the only
  // substrate cue the DEM actually supports, so it is the only one used
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);
  vec3 sand = vec3(0.60, 0.53, 0.41);
  vec3 reef = vec3(0.24, 0.26, 0.22);
  float grain = vnoise2(xz*1.9)*0.55 + vnoise2(xz*0.5)*0.45;
  vec3 albedo = mix(sand, reef, smoothstep(0.05, 0.35, slope)) * (0.85 + 0.3*grain);

  // ---- seen from under water (2026-12-10) ----
  // A separate path, so the bed as seen through the surface from above is
  // byte-for-byte what it was. From below, the plain sand-to-reef ramp read as
  // an empty plane: the survey's 7 m posts carry the bench but none of what a
  // diver sees on it.
  //
  // MEASURED here: depth, slope and ridge curvature, all from the survey.
  // GENERATED here: the bedding ledges, sand ripples, algae and surfgrass
  // patterns. They follow the measured rockiness and depth, but their detail
  // is illustration at a scale the survey does not resolve. The rock is drawn
  // as Purisima-style bedded mudstone, the formation the point is cut from.
  if (u_camUnder > 0.5) {
    float sightU = length(u_camStage - vBedPos);
    vec3 viewU = (vBedPos - u_camStage)/max(sightU, 1e-3);
    float nearK = 1.0 - smoothstep(18.0, 60.0, sightU);        // fine detail only where a pixel can hold it

    // Rockiness: steep ground, and ground that stands proud of its surroundings.
    float e3 = 3.0;
    float lap = (bedElevM(xz + vec2(e3,0.0)) + bedElevM(xz - vec2(e3,0.0))
               + bedElevM(xz + vec2(0.0,e3)) + bedElevM(xz - vec2(0.0,e3))
               - 4.0*bedElevM(xz))/(e3*e3);
    float ridge = smoothstep(0.002, 0.020, -lap);
    float benchN = vnoise2(xz*0.045 + vec2(3.1, -7.7))*0.6 + vnoise2(xz*0.13 - vec2(9.2, 1.4))*0.4;
    // The bench is mostly rock in the kelp band's depths and gives way to sand
    // in deeper water and in the low, sheltered pockets between ridges.
    float bench = 1.0 - smoothstep(7.0, 13.0, vBedDepth);
    float rock = clamp(max(smoothstep(0.04, 0.24, slope), ridge)
                     + bench*smoothstep(0.34, 0.62, benchN), 0.0, 1.0);

    // Bedding: thin tilted beds outcrop as parallel ledges. A sawtooth across
    // the strike gives each bed a lit tread and a shadowed riser.
    vec2 strike = normalize(vec2(0.92, 0.39));
    vec2 dip = vec2(-strike.y, strike.x);
    float warp = (vnoise2(xz*0.07) - 0.5)*5.0 + (vnoise2(xz*0.31 + 4.0) - 0.5)*1.1;
    float q = dot(xz, dip)/2.4 + warp;
    float saw = fract(q);
    float riser = smoothstep(0.80, 0.96, saw);                  // the last fifth of each bed is its face
    float bedTone = 0.82 + 0.30*vnoise2(vec2(floor(q)*7.13, 2.0));   // beds differ in colour
    vec3 mud = vec3(0.335, 0.315, 0.265)*bedTone;
    vec3 rockCol = mix(mud, mud*0.42, riser*nearK);
    // Living cover on the rock: dark turf on the treads, pink crust in patches.
    float turfN = vnoise2(xz*0.9 + vec2(1.7, 5.3));
    float crustN = vnoise2(xz*0.36 - vec2(6.1, 2.2));
    rockCol = mix(rockCol, vec3(0.115, 0.155, 0.095), 0.55*smoothstep(0.42, 0.75, turfN)*(1.0 - riser));
    rockCol = mix(rockCol, vec3(0.360, 0.215, 0.235), 0.40*smoothstep(0.58, 0.82, crustN)*nearK);
    // Surfgrass on the shallow rock, in beds, where the waves keep the sand off.
    float grassBand = smoothstep(0.4, 1.0, vBedDepth)*(1.0 - smoothstep(2.6, 4.2, vBedDepth));
    float grass = grassBand*smoothstep(0.46, 0.70, vnoise2(xz*0.11 + vec2(-13.0, 8.0)));
    rockCol = mix(rockCol, vec3(0.150, 0.300, 0.105)*(0.75 + 0.5*vnoise2(xz*2.6)), 0.75*grass);

    // Sand: pale, with ripples lying along the crests of the waves that make them.
    float rip = sin(dot(xz, vec2(0.21, 0.98))*17.0 + (vnoise2(xz*0.5) - 0.5)*6.0);
    vec3 sandCol = sand*(0.88 + 0.22*grain)*(1.0 + 0.07*rip*nearK);

    vec3 albedoU = mix(sandCol, rockCol, rock);
    // Relief the survey cannot give: tilt the normal across each bed's riser
    // and along the sand ripples.
    vec3 Nu = normalize(N + vec3(dip.x, 0.0, dip.y)*(rock*nearK*(riser*1.6 - 0.10))
                          + vec3(0.21, 0.0, 0.98)*((1.0 - rock)*nearK*0.10*rip));

    // Light: what the column lets down, on the slope facing it, plus caustics.
    // Gentler than the above-water bottom tint's coefficients: at the 2 to 4 m
    // this view lives in, a real bed keeps its warm tones (first render was a
    // uniform teal).
    vec3 kDown = vec3(0.26, 0.10, 0.09);
    vec3 down = mix(vec3(0.40), exp(-kDown*vBedDepth), 0.70)*2.45*(0.30 + 0.70*u_sunUp);
    float lamU = 0.40 + 0.60*clamp(dot(Nu, sunDirB), 0.0, 1.0);
    // Caustics drift and tear instead of sitting on a lattice: the cell
    // pattern is carried on a slow warp, so no two patches of floor match.
    vec2 cw = xz + 2.2*vec2(vnoise2(xz*0.16 + vec2(u_time*0.06, 0.0)),
                            vnoise2(xz*0.16 + vec2(7.3, -u_time*0.05)));
    float cF = smoothstep(9.0, 0.8, vBedDepth)*clamp(dot(Nu, sunDirB), 0.0, 1.0)*u_sunUp;
    float caus = cF > 0.01 ? bedCaustic(cw, u_time)*cF : 0.0;
    vec3 colU = albedoU*lamU*down*(1.0 + 1.25*caus) + vec3(0.55, 0.62, 0.58)*caus*0.10;
    // A soft contact shadow under each riser so the ledges sit on the bed.
    colU *= 1.0 - 0.25*rock*nearK*smoothstep(0.62, 0.80, saw)*(1.0 - riser);

    gl_FragColor = vec4(underFog(colU, sightU, viewU), 1.0);
    return;
  }

  float lam = 0.35 + 0.65*clamp(dot(N, sunDirB), 0.0, 1.0);

  // Beer-Lambert down from the surface and back to the eye. Same coastal
  // coefficients as the water surface's bottom tint, so a bed seen from above
  // through the surface and the same bed seen from underwater agree.
  // Two separate paths, which the first version conflated: sunlight travelling
  // DOWN the column is attenuated at the full coastal rate, but sight distance
  // through the water is deliberately gentler. Real Monterey Bay visibility is
  // ~3-6 m; at that rate the seafloor is a black frame and illustrates nothing,
  // so horizontal sight is a stated legibility allowance, not a claim.
  vec3 kExt = vec3(0.45, 0.20, 0.16);
  // Floor the downwelling term: pure exp() over a 3 m column lands the sand at
  // ~(0.08,0.17,0.15), which is the murk colour to two decimals — the bed was
  // being drawn and was simply invisible against the water. Ambient scattering
  // in shallow water is real; this keeps the depth trend while restoring the
  // contrast that makes the floor readable as a surface.
  vec3 lightAtBed = mix(vec3(0.38), exp(-kExt * vBedDepth), 0.72) * 1.8;
  
  // Caustics: strongest in shallow water, faded by 8m depth, requires sunlight
  float causticFade = smoothstep(8.0, 1.0, vBedDepth) * clamp(dot(N, sunDirB), 0.0, 1.0);
  if (causticFade > 0.01) {
      float c = bedCaustic(xz, u_time);
      lightAtBed += vec3(0.9, 0.95, 1.0) * c * causticFade * 1.1;
  }

  float sight = length(u_camStage - vBedPos);
  vec3 col = albedo * lam * lightAtBed * (0.26 + 0.74 * clamp(u_sunUp, 0.0, 1.0));
  vec3 murk = vec3(0.05, 0.12, 0.13);
  col = mix(col, murk, 1.0 - exp(-0.028 * sight));   // e-fold ~36 m

  // AERIAL PERSPECTIVE — this shader had none, so every distant bed fragment
  // converged on the murk constant and rendered as a near-black sliver. Local
  // to the surf zone that is invisible (the water hides it); once the patch
  // extent doubled on 2026-08-12 the far waterline put those slivers on
  // screen as a black band, which check_swash caught at 551 px. The water
  // shader has fogged since M1 — the bed simply never got the same treatment,
  // and murk-without-fog is not a physical endpoint: at 2 km of haze the
  // seabed cannot be darker than the air in front of it.
  // Same law, same constants as GRID_FRAG's section 5, so the two surfaces
  // converge on one horizon rather than meeting at a seam.
  float dyB = max(u_camStage.y - vBedPos.y, 0.0);
  vec3 VB = normalize(u_camStage - vBedPos);
  col = mix(col, skyColor(-VB, u_time), fogAmount(sight, dyB, xz, u_time));
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------- the kelp forest (under water only, 2026-12-10) ----------
// From above, the kelp is the dark canopy the water shader paints from
// kelpMask(), tuned against the aerial photograph. Under water that canopy
// had nothing holding it up. These are the plants: instanced ribbons standing
// from the surveyed bed to the surface wherever the SAME mask says there is
// canopy, so the forest below is under the canopy above by construction.
//
// MEASURED: where the bed is, how deep, and (through the mask's depth band)
// which depths carry kelp. GENERATED: which exact metre a plant stands on
// inside a canopy patch, its blades, and its sway. The sway follows the
// swell's own phase at the plant, so the forest leans with each wave.
// Idea from the donor's seabed flora (mavericks src/dolphin/seabed-flora.js);
// none of its code is used.
export const KELP_FOREST_COUNT = 5200;
export const KELP_FOREST_VERT = `
attribute vec3 aKelpSeed;     // (station x, two uniform randoms)
uniform float u_time;
uniform vec3  u_camStage;
varying vec2  vKelpUV;        // x across the ribbon -1..1, y along the plant 0..1
varying vec3  vKelpPos;
varying float vKelpSeed;
varying float vKelpOn;
varying float vKelpH;         // the plant's height, m
${MODEL_GLSL}
${KELP_GLSL}
${BED_OUTSIDE_GLSL}

void main(){
  vKelpUV = vec2(position.x*2.0, position.y + 0.5);
  vKelpSeed = aKelpSeed.z;
  vKelpOn = 0.0;
  vKelpH = 1.0;
  vKelpPos = vec3(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  float x0 = aKelpSeed.x, r1 = aKelpSeed.y, r2 = aKelpSeed.z;
  // Scatter across the band the canopy can occupy: from well outside the break
  // line to just inside it.
  vec2 xz = vec2(x0, breakLine(x0) + mix(-240.0, 50.0, r1));
  float bedY = bedElevM(xz) - u_waterLevel;
  float depth = -bedY;
  if (!(depth > 1.4)) return;
  // A plant stands only where the canopy mask is on, more of them where it is denser.
  float k = kelpMask(xz, depth);
  if (k < 0.30 + 0.5*r2) return;

  float v = position.y + 0.5;                       // 0 at the holdfast, 1 at the surface
  float h = depth*0.97;
  vKelpH = h;
  // Sway: the swell pushes the plant shoreward and back once per wave, more
  // toward the top; a slower lean rides on it so neighbours do not move as one.
  float w = 2.0*PI/u_T;
  float ph = w*u_time - rayPhase(xz);
  ph += crestPhaseWarp(xz, u_time);
  float reach = (0.35 + 0.10*depth)*pow(v, 1.6);
  vec2 lean = vec2(0.25*sin(u_time*0.21 + r2*31.0), sin(ph) + 0.35*sin(u_time*0.33 + r1*17.0))*reach;
  vec3 P = vec3(xz.x + lean.x, bedY + v*h, xz.y + lean.y);
  if (!(P.x == P.x && P.y == P.y && P.z == P.z)) return;   // NaN guard (house rule)

  // A ribbon turned to the camera about its own (near-vertical) axis.
  vec3 toCam = u_camStage - P;
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toCam) + vec3(1e-4, 0.0, 0.0));
  // The ribbon is the reach of the blades either side of the stipe; the
  // fragment shader cuts the stipe and the blades out of it.
  float width = (0.75 + 0.45*v)*(0.6 + 0.4*r2);
  P += side*(position.x*width);
  vKelpPos = P;
  vKelpOn = 1.0;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(P, 1.0);
}
`;

export const KELP_FOREST_FRAG = `
uniform float u_time;
uniform vec3  u_camStage;
varying vec2  vKelpUV;
varying vec3  vKelpPos;
varying float vKelpSeed;
varying float vKelpOn;
varying float vKelpH;
${SKY_GLSL}
${UNDER_GLSL}
void main(){
  if (vKelpOn < 0.5) discard;
  float ux = vKelpUV.x, u = abs(ux), v = vKelpUV.y;
  // A thin stipe up the middle, and blades leaving it alternately left and
  // right about every 0.4 m, narrow and pointed, swept up toward their tips.
  // (The first cut bulged symmetric lobes off the stipe and read as beads on
  // a skewer.)
  float ph = v*vKelpH*7.5 + vKelpSeed*40.0 - u*2.6;
  float sideSign = sin(ph) > 0.0 ? 1.0 : -1.0;
  float blade = pow(abs(sin(ph)), 3.2)*smoothstep(0.03, 0.14, v);
  float onStipe = step(u, 0.045);
  float onBlade = step(0.0, ux*sideSign)*step(u, 0.92*blade);
  if (onStipe + onBlade < 0.5) discard;
  // Olive-brown, translucent: a blade between the eye and the light glows amber.
  vec3 dir = normalize(vKelpPos - u_camStage);
  float back = pow(clamp(dot(dir, sunDir), 0.0, 1.0), 2.0)*u_sunUp;
  float rib = 1.0 - smoothstep(0.0, 0.9, u/max(blade, 1e-3));   // lighter along a blade's midline
  vec3 col = mix(vec3(0.085, 0.090, 0.032), vec3(0.200, 0.175, 0.060), onStipe > 0.5 ? 0.15 : 0.35 + 0.5*rib);
  col *= 0.60 + 0.65*v;                                   // darker in the understorey
  col += vec3(0.36, 0.29, 0.07)*back*(0.25 + 0.75*rib)*(1.0 - onStipe);
  col *= 0.30 + 0.70*u_sunUp;
  gl_FragColor = vec4(underFog(col, length(vKelpPos - u_camStage), dir), 1.0);
}
`;
