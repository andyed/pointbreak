// The swept breaker ribbon (#tube=1, 2026-09-24, default OFF; TUBE builds only).
//
// WHY A SECOND SURFACE. The water grid is a displaced height field: past the
// cusp a thrown lip is multivalued in z (the crest passes over the trough),
// which no single-valued h(x, z) plus a bounded horizontal offset can carry.
// The #curl bend folds the mesh and the curtain hangs a sheet off it, and the
// result measured as a faceted hook with a thin veil, never a tube with a mouth
// (CLASSIC_WAVE_PROGRESS, LIP_DESCENT_EXPERIMENT). WEB_THREE_SPEC M6 part 4
// names the standard fix — promote the crest band to explicit swept geometry
// and blend it back into the height field — and this is that geometry.
//
// WHAT IT IS. A strip mesh like the curtain: position.x is alongshore world
// metres, position.y + 0.5 is the profile parameter u in [0,1]. Per vertex the
// shader evaluates the shared breaker profile (shared/breaker-profile-glsl.js,
// PHYSICAL metres in the wave's vertical plane) at this station's lifecycle
// age, and places it in world about the DRAWN crest: horizontally along the
// local propagation direction (the rayPhase gradient, the classic block's
// waveDir), vertically by VIS — the same exaggeration the rest of the water is
// drawn at. Both ends are evaluations of the shipped surfacePos, so the ribbon
// is C0 on the drawn water at a back seam behind the crest and at the
// profile's own landing (bpReach*VIS along the sweep axis from the crest
// source; since 2026-09-24 the shared receiver breakerLandingFrameAt — the
// point the deposit, roller and spray are seeded from — is plunge-scaled under
// TUBE to sit there too). Where the profile weight is zero the vertex collapses
// onto the shipped surface, so nothing pokes out of a spilling wave or a lull.
//
// WHAT THE GRID GIVES UP. Under TUBE, choppyPos caps the cusp parameter at
// S = 0.98 and zeroes the bend at plunging stations (shaders.js, the
// `#ifdef TUBE` blocks), so the height field stays single-valued and this
// ribbon owns everything past the cusp. The curtain is hidden (main.js).
//
// CLOCK. age = breakerLandingFrameAt(x, t).z + CRASH_PEAK_S — the same
// mod(w t - rayPhase(x, breakLine(x)))/w clock choppyPos calls ageB and the
// descent curtain reads; chosen over recomputing ageB because the one call
// also returns the landing z and ceiling, so the ribbon and the impact
// consumers cannot disagree about where the foot is. The crest anchor is the
// LIVE crest source (CURTAIN_VERT's zc construction), not the impact pose:
// the seams are re-evaluated on the live surface every frame, so the ribbon
// stays attached to the water that is actually drawn.
//
// Not a fluid: an authored strip on the shared clock, seek-safe by
// construction (no history). Track D owns facet quality. The material is
// TUBE_FRAG below (Track H, #tubelook; docs/research/TUBE_LOOK_2026-09-24.md).

import { SURFACE_PRELUDE, SURFACE_GLSL, SKY_GLSL, FOG_GLSL } from './shaders.js';

// Alongshore columns of the strip. The curtain's 240 (2.4 m) was tried first
// and drew the ~4 m tube (V_p x 0.72 s at Sewers' ~6 m/s peel) as TWO
// triangles — a teal wedge. 2400 puts ~17 columns across it. Affordable because
// a vertex whose profile weight is zero (all but the ~1% under the ribbon)
// skips every surfacePos evaluation and parks below the water.
export const TUBE_SEG_X = 2400;
export const TUBE_SEG_U = 24;
export const TUBE_SPAN_M = 570;

export const TUBE_VERT = `
${SURFACE_PRELUDE}
${SURFACE_GLSL}
${SKY_GLSL}
${FOG_GLSL}
varying float vTubeA;     // alpha: profile weight x breakMask x farFade x (1-land)
varying vec2  vTubeUV;    // (alongshore metres, u) for the streak texture
varying vec3  vTubeN;     // normal oriented AWAY from the cavity (stage)
varying vec3  vTubeW;     // world position (stage)
varying vec3  vTubeK;     // (age s, jet fraction 0..1, displayed ceiling m)
varying vec4  vTubeM;     // material inputs (TUBE_FRAG): (sheet thinness, back seam foam, crest foam, cavity closure)
varying vec3  vTubeTan;   // local crest tangent vector (for open-barrel tubeEscape)
varying float vTubeThick; // physical water thickness in metres (Beer-Lambert refraction)
varying vec4  vTubeFog;   // aerial perspective haze matching GRID_FRAG (rgb, factor)

// The grid's own whiteness at a surfacePos evaluation, on the grid's own
// mapping: GRID_FRAG soft-knees the foam mask (1 - exp(-1.55 foam)) and ramps
// it 0.15 -> 0.75 for fresh foam; the aerated-lip key (aer, TUBE block in
// choppyPos) mixes in at its own value. The ribbon's back seam takes this so
// its white is continuous in value with the crest foam it grows out of.
float tubeGridWhite(float foam, float aer){
  float fm = smoothstep(0.15, 0.75, 1.0 - exp(-1.55*clamp(foam, 0.0, 1.0)));
  float w = max(fm, clamp(aer, 0.0, 1.0));
  if (!(w == w)) w = 0.0;
  return w;
}

// One station's frame, all from the shared model. zc is the LIVE crest source
// (theta = 0 sits thetaW/kz shoreward of the line — CURTAIN_VERT's construction).
void tubeFrame(float x0, out float age, out float zc, out float hCd, out float c,
               out vec2 dir, out float zL){
  vec4 landing = breakerLandingFrameAt(x0, u_time);   // (landing z, ceiling, age - CRASH_PEAK_S, zc at impact)
  age = landing.z + CRASH_PEAK_S;
  zL  = landing.x;
  float zb = breakLine(x0);
  float w  = 2.0*PI/u_T;
  float kk = kLocalAt(vec2(x0, zb));
  float thetaB = w*u_time - wavePhaseAt(vec2(x0, zb), u_time);
  float thetaW = mod(thetaB + PI, 2.0*PI) - PI;
  float kz     = max(kk*cos(swellPhi()), 0.25*kk);
  zc  = zb + thetaW/kz;
  hCd = crestCeilM(vec2(x0, zc));
  c   = w/max(kk, 1e-4);                              // phase speed, m/s
  // Sweep axis: the local propagation direction from the warped carrier phase.
  float e = 2.0;
  vec2 pg = vec2(wavePhaseAt(vec2(x0 + e, zc), u_time) - wavePhaseAt(vec2(x0 - e, zc), u_time),
                 wavePhaseAt(vec2(x0, zc + e), u_time) - wavePhaseAt(vec2(x0, zc - e), u_time))/(2.0*e);
  dir = pg/max(length(pg), 1e-4);
  if (!(dir.y > 0.3)) dir = vec2(0.0, 1.0);
}

void main(){
  float x0 = position.x;
  float u  = position.y + 0.5;
  float age, zc, hCd, c, zL; vec2 dir;
  tubeFrame(x0, age, zc, hCd, c, dir, zL);
  float hC = hCd/VIS;                                 // PHYSICAL crest height, m
  float tubeOn = clamp(u_tube, 0.0, 1.0);
  float xiLoc = xiAt(x0);
  // Engage explicit tube geometry cleanly where plunging throw exceeds grid scale
  // (~0.25+ h_C at First Peak / The Hook / Sewers), leaving weak spilling sections
  // on the grid without sub-grid polygon slivers.
  float plungeGate = smoothstep(0.18, 0.42, bpPlunge(xiLoc));
  float weight = breakerProfileWeight(age, xiLoc) * plungeGate * tubeOn;

  float dx = ${(TUBE_SPAN_M / TUBE_SEG_X).toFixed(4)};   // one column, metres
  vec4 landPrev = breakerLandingFrameAt(x0 - dx, u_time);
  vec4 landNext = breakerLandingFrameAt(x0 + dx, u_time);
  float agePrev = landPrev.z + CRASH_PEAK_S;
  float ageNext = landNext.z + CRASH_PEAK_S;
  bool live     = weight > 0.001;
  float xiPrev  = xiAt(x0 - dx), xiNext = xiAt(x0 + dx);
  bool livePrev = breakerProfileWeight(agePrev, xiPrev) * smoothstep(0.18, 0.42, bpPlunge(xiPrev)) * tubeOn > 0.001;
  bool liveNext = breakerProfileWeight(ageNext, xiNext) * smoothstep(0.18, 0.42, bpPlunge(xiNext)) * tubeOn > 0.001;
  bool nearLive = live || livePrev || liveNext;

  float l1 = 0.0, l2 = 0.0;
  float f1 = 0.0, a1 = 0.0, f3 = 0.0, a3 = 0.0;
  vec3 Pc = vec3(x0, -2.0, zc), PL = Pc, PB = Pc;
  float sL    = max(bpReach(xiLoc, hC, c), 0.05);
  float sigma = VIS;
  float D     = sL*sigma;
  if (nearLive) {
    float p1, b1, c1, k1;
    Pc = surfacePos(vec2(x0, zc), u_time, f1, p1, b1, c1, l1, a1, k1);
    vec2 tgt  = Pc.xz + dir*(sL*sigma);
    vec2 srcL = vec2(x0, zc) + dir*(sL*sigma);
    float f2, p2, b2, c2, a2, k2;
    PL = surfacePos(srcL, u_time, f2, p2, b2, c2, l2, a2, k2);
    float bound = sL*sL*sigma*sigma;
    vec2 miss = tgt - PL.xz;
    if (dot(miss, miss) > 0.01 && dot(miss, miss) < bound) {
      srcL += miss;
      PL = surfacePos(srcL, u_time, f2, p2, b2, c2, l2, a2, k2);
      miss = tgt - PL.xz;
      if (dot(miss, miss) > 0.01 && dot(miss, miss) < bound) {
        PL = surfacePos(srcL + miss, u_time, f2, p2, b2, c2, l2, a2, k2);
      }
    }
    D  = dot(PL.xz - Pc.xz, dir);
    vec2 pBack = breakerProfile(0.0, 0.0, xiLoc, hC, c);
    vec2 srcB  = vec2(x0, zc) + dir*(pBack.x*sigma);
    float p3, b3, c3, l3, k3;
    PB = surfacePos(srcB, u_time, f3, p3, b3, c3, l3, a3, k3);
  }

  // Profile -> world about the drawn crest at full physical height x VIS (hCd).
  vec2 pr = breakerProfile(u, age, xiLoc, hC, c);
  vec3 W  = vec3(Pc.x + dir.x*pr.x*sigma,
                 Pc.y + (pr.y - hC)*sigma,
                 Pc.z + dir.y*pr.x*sigma);

  float sigM = clamp(pr.x/sL, 0.0, 1.0);
  float closure = (u >= BP_U_ROOT) ? bpFaceClosure(u, age)
                : (u > BP_U_APEX)  ? bpFaceClosure(BP_U_ROOT + (1.0 - BP_U_ROOT)*sigM, age)
                : 0.0;
  if (!(closure == closure)) closure = 0.0;

  // mavericks enforceLipEnvelope-style underside clearance: keep the throwing lip
  // strictly above the chord down to PL while open so it never z-fights waterMesh.
  if (nearLive && u > BP_U_APEX && u < BP_U_ROOT && pr.x > 0.0) {
    float chordY = mix(Pc.y, PL.y, sigM);
    float minClear = max(0.035*hCd, 0.06*VIS) * sin(PI*sigM) * (1.0 - 0.85*closure);
    W.y = max(W.y, chordY + minClear);
  }

  // Seams: back seam holds for whole life; face landing seam anchors across all ages
  // so the concave face leg never drops below waterMesh before impact.
  float tip    = clamp(age/CRASH_PEAK_S, 0.0, 1.0);
  float clearP = bpCollapse(age);
  float wB = 1.0 - smoothstep(0.0, 0.15, u);
  float wL = smoothstep(0.84, 1.0, u);
  vec3 P = mix(W, PB, wB);
  P = mix(P, PL, wL);

  // Normal by finite differences on the un-seamed profile.
  float du = 1.0/${TUBE_SEG_U.toFixed(1)};
  vec2 prU2 = breakerProfile(min(u + du, 1.0), age, xiLoc, hC, c);
  vec2 prU1 = breakerProfile(max(u - du, 0.0), age, xiLoc, hC, c);
  vec3 dU = vec3(dir.x*(prU2.x - prU1.x)*sigma, (prU2.y - prU1.y)*sigma, dir.y*(prU2.x - prU1.x)*sigma);
  float age2 = ageNext;
  if (abs(age2 - age) > 0.5) age2 = age;
  vec2 prX = breakerProfile(u, age2, xiLoc, hC, c);
  vec3 dX = vec3(dx + dir.x*(prX.x - pr.x)*sigma, (prX.y - pr.y)*sigma, dir.y*(prX.x - pr.x)*sigma);
  vec3 N = cross(dU, dX);
  if (!(dot(N, N) > 1e-10)) N = vec3(0.0, 1.0, 0.0);
  N = normalize(N);
  vec3 cav = Pc + vec3(dir.x, 0.0, dir.y)*(0.5*sL*sigma) - vec3(0.0, 0.5*hCd, 0.0);
  if (dot(N, W - cav) < 0.0) N = -N;

  float gate = weight * breakMask(x0) * farFadeAt(vec2(x0, zc)) * (1.0 - l1) * (1.0 - l2);
  // Zero across head-wrap discontinuities or inactive columns WITHOUT snapping nearLive
  // boundary columns to Pc, so boundary quads fade over 1 dx column instead of fanning!
  float zcCur = breakerLandingFrameAt(x0, u_time).w;
  bool discJump = (abs(age - agePrev) > 0.45) || (abs(age - ageNext) > 0.45)
               || (abs(zcCur - landPrev.w) > 6.0) || (abs(zcCur - landNext.w) > 6.0);
  if (!live || discJump) gate = 0.0;
  if (!nearLive) { P = vec3(x0, -2.0, zc); gate = 0.0; }
  if (!(P.x == P.x && P.y == P.y && P.z == P.z)) { P = vec3(x0, -2.0, zc); gate = 0.0; }
  if (!(N.x == N.x && N.y == N.y && N.z == N.z)) N = vec3(0.0, 1.0, 0.0);

  // Sheet thinness and physical optical thickness (metres) for Beer-Lambert refraction.
  float thickM = bpThickness(sigM, xiLoc, hC, c);
  float thick0 = BP_ROOT_THICK*hC*bpPlunge(xiLoc);
  float thin   = 1.0 - thickM/max(thick0, 1e-4);
  if (!(thin == thin)) thin = 0.0;
  // Back/face legs are optically solid wave body (~0.5..1.8 m); jet sheet keeps kinematic thickness.
  float sheetMask = smoothstep(BP_U_APEX - 0.03, BP_U_APEX + 0.03, u)
                  * (1.0 - smoothstep(BP_U_ROOT - 0.03, BP_U_ROOT + 0.03, u));
  float optThickM = mix(max(0.55*hC, 1.2), max(thickM*(1.0 - 0.35*closure), 0.12), sheetMask);
  if (!(optThickM == optThickM)) optThickM = 1.0;

  vec3 crestTan = normalize(vec3(1.0, 0.0, -coastCurveSlope(x0)));
  vec4 fogOut = vec4(0.0);
  if (nearLive) {
    vec3 toEye = u_camStage - P;
    float eDist = length(toEye);
    fogOut = vec4(skyColor(-toEye/max(eDist, 0.001), u_time),
                  fogAmount(eDist, max(u_camStage.y - P.y, 0.0), P.xz, u_time));
  }

  vTubeA     = clamp(gate, 0.0, 1.0);
  vTubeUV    = vec2(x0, u);
  vTubeN     = N;
  vTubeW     = P;
  vTubeK     = vec3(age, sigM, hCd);
  vTubeM     = vec4(clamp(thin, 0.0, 1.0), tubeGridWhite(f3, a3), tubeGridWhite(f1, a1), clamp(closure, 0.0, 1.0));
  vTubeTan   = crestTan;
  vTubeThick = optThickM;
  vTubeFog   = fogOut;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0);
}
`;

// The ribbon's material (Track H, 2026-09-24 + Phase 3 mavericks thin-lip refraction):
// Combines single-copy FramebufferTexture screen-space refraction + Monterey Bay
// olive-emerald Beer-Lambert extinction, coastCurve-aligned tubeEscape barrel
// interior/mouth reflections, ditherIGN late-curl lip tearing, rolled droplet rim
// highlights, and aerated crest/streak/bore foam over translucent green liquid.
export const TUBE_FRAG = `
varying float vTubeA;
varying vec2  vTubeUV;
varying vec3  vTubeN;
varying vec3  vTubeW;
varying vec3  vTubeK;
varying vec4  vTubeM;
varying vec3  vTubeTan;
varying float vTubeThick;
varying vec4  vTubeFog;
uniform float u_time;
uniform vec3  u_camStage;      // the eye in STAGE coordinates (main.js frame loop)
uniform float u_tubeLook;      // 1 aerated+refracted (default), 0 glass ribbon (#tubelook=0), 2 instrument
uniform vec3  u_sunDir;
uniform float u_sunUp;
uniform float u_zSign;         // +1 unmirrored, -1 mirrored world group
uniform sampler2D u_backdrop;
uniform vec2  u_backdropSize;
uniform float u_tubeRefract;   // 1 on (#tuberefract=0 reverts)
uniform vec3  u_refractSigma;  // Monterey Bay Beer-Lambert extinction (per m)
#define TUBE_SUN u_sunDir
const float TL_U_APEX = 0.10;
const float TL_U_TIP  = 0.45;
const float TL_U_ROOT = 0.80;

float thash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float tnoise2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 w = f*f*(3.0 - 2.0*f);
  return mix(mix(thash21(i), thash21(i + vec2(1.0, 0.0)), w.x),
             mix(thash21(i + vec2(0.0, 1.0)), thash21(i + vec2(1.0, 1.0)), w.x), w.y);
}
// Interleaved Gradient Noise (Jimenez / mavericks water.js): crisp dithered tearing without clumps
float tubeDitherIGN(vec2 fc){
  return fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))));
}

void main(){
  if (vTubeA < 0.02) discard;
  vec3 toEye = u_camStage - vTubeW;
  float eDist = length(toEye);
  vec3 V = toEye / max(eDist, 1e-4);
  vec3 N = normalize(vTubeN);
  float facing = dot(N, V);
  vec3  Nf = facing < 0.0 ? -N : N;
  vec3  NvRaw = (viewMatrix * vec4(Nf.x, Nf.y, Nf.z * u_zSign, 0.0)).xyz;
  vec3  Nv = dot(NvRaw, NvRaw) > 1e-8 ? normalize(NvRaw) : vec3(0.0, 1.0, 0.0);
  float inside = smoothstep(0.05, -0.15, facing);
  vec3  col;
  float alpha;

  if (u_tubeLook > 1.5) {
    gl_FragColor = vec4(vTubeUV.y, clamp(vTubeK.x/0.72, 0.0, 1.0), inside, 1.0);
    return;
  }

  float u       = vTubeUV.y;
  float x       = vTubeUV.x;
  float age     = vTubeK.x;
  float sig     = vTubeK.y;
  float thin    = vTubeM.x;
  float closure = vTubeM.w;
  float dayF    = 0.28 + 0.72*clamp(u_sunUp, 0.0, 1.0);
  float nearRefr = 1.0 - smoothstep(45.0, 165.0, eDist);

  // Ragged leading lip edge tearing at late plunge / touchdown (mavericks ditherIGN,
  // feathered into smooth alpha erosion rather than binary holes in bright crest foam).
  float tearGate = smoothstep(0.34, 0.52, age) * (1.0 - smoothstep(0.60, 0.72, age))
                 * smoothstep(TL_U_APEX + 0.06, TL_U_TIP - 0.02, u)
                 * (1.0 - smoothstep(TL_U_TIP + 0.06, TL_U_ROOT - 0.04, u));
  float tearFade = 1.0;
  if (tearGate > 0.01 && sig > 0.58) {
    float ragged = tnoise2(vec2(x*0.95 + sig*2.2, u_time*0.6));
    float fringe = tnoise2(vec2(x*2.90 - u_time*0.8, sig*26.0));
    float cut = 0.88 - 0.22*tearGate + (ragged - 0.5)*0.22 + (fringe - 0.5)*0.16;
    float dither = 0.82 + 0.36*(tubeDitherIGN(gl_FragCoord.xy) - 0.5);
    tearFade = clamp(1.0 - smoothstep(cut - 0.14, cut + 0.04, sig)*tearGate*dither*(0.35 + 0.65*nearRefr), 0.18, 1.0);
  }

  // Rolled droplet rim normal highlight near the pitching tip edge (uLipRim)
  float dTip = abs(u - TL_U_TIP);
  float rimW = exp(-dTip*dTip/(2.0*0.032*0.032)) * smoothstep(0.04, 0.16, age) * (1.0 - closure);
  if (rimW > 0.02) {
    float bead = 0.55 + 0.45*tnoise2(vec2(x*2.4 + u_time*0.65, u_time*0.32));
    vec3 rimOut = normalize(mix(Nf, normalize(vec3(vTubeTan.z, 0.22, -vTubeTan.x) + V*0.35), 0.72*rimW*bead));
    Nf = rimOut;
  }

  float fres = 0.02 + 0.98*pow(1.0 - clamp(dot(Nf, V), 0.0, 1.0), 4.2);

  if (u_tubeLook < 0.5) {
    // ---- glass ribbon baseline (#tubelook=0) + refraction when armed ----
    vec3 water = vec3(0.06, 0.34, 0.31);
    vec3 sky   = vec3(0.62, 0.74, 0.82);
    float lam  = 0.45 + 0.55*clamp(dot(Nf, TUBE_SUN), 0.0, 1.0);
    vec3 bodyG = water*lam;
    float thickM = max(vTubeThick, 0.10);
    float refrK = clamp(u_tubeRefract, 0.0, 1.0) * (1.0 - smoothstep(1.3, 2.3, thickM)) * step(0.5, u_backdropSize.x) * (0.25 + 0.75*nearRefr);
    if (refrK > 0.01) {
      vec2 suv = gl_FragCoord.xy / u_backdropSize;
      vec2 uvDisp = Nv.xy * (0.012 + 0.007*min(thickM, 2.5)) * (0.22 + 0.78*nearRefr);
      vec2 ruv = clamp(suv - uvDisp, vec2(0.002), vec2(0.998));
      vec2 px = (1.0 + min(thickM, 2.5)) / u_backdropSize;
      vec3 bg = 0.40*texture2D(u_backdrop, ruv).rgb
              + 0.15*(texture2D(u_backdrop, ruv + vec2(px.x, 0.0)).rgb
                    + texture2D(u_backdrop, ruv - vec2(px.x, 0.0)).rgb
                    + texture2D(u_backdrop, ruv + vec2(0.0, px.y)).rgb
                    + texture2D(u_backdrop, ruv - vec2(0.0, px.y)).rgb);
      bg = pow(max(bg, vec3(0.0)), vec3(1.087));
      vec3 Tr = exp(-u_refractSigma*thickM);
      bodyG = mix(bodyG, bg*Tr + bodyG*(1.0 - Tr), refrK);
    }
    vec3 ext = mix(bodyG, sky, 0.08 + 0.45*fres);
    float spec = pow(max(dot(reflect(-TUBE_SUN, Nf), V), 0.0), 120.0);
    ext += vec3(1.0, 0.97, 0.90)*spec*0.6;
    vec3 inn = mix(vec3(0.045, 0.145, 0.138), vec3(0.12, 0.36, 0.32), 0.5*fres);
    col = mix(ext, inn, inside);
    float backlit = pow(max(dot(V, -TUBE_SUN), 0.0), 3.0) * smoothstep(0.30, 0.80, sig);
    col += vec3(0.22, 0.68, 0.42)*backlit*0.75;
    float streak = tnoise2(vec2(x*0.9, u*3.0 - u_time*1.4));
    float ageK   = smoothstep(0.15, 0.45, age);
    float aerW   = smoothstep(0.55, 0.85, streak) * sig * (0.25 + 0.75*ageK);
    aerW = max(aerW, 0.55*smoothstep(0.42, 0.62, age)*smoothstep(0.4, 1.0, sig));
    vec3 foamCol = mix(vec3(0.78, 0.82, 0.81), vec3(0.97), 0.4 + 0.6*streak);
    col = mix(col, foamCol, clamp(aerW, 0.0, 0.95));
    alpha = smoothstep(0.02, 0.16, vTubeA) * mix(0.86, 0.98, max(refrK, aerW)) * mix(tearFade, 1.0, clamp(aerW, 0.0, 1.0));
  } else {
    // ---- aerated + thin-lip screen-space refraction (default) ----
    float lam    = 0.45 + 0.55*clamp(dot(Nf, TUBE_SUN), 0.0, 1.0);
    float onBack = 1.0 - smoothstep(TL_U_APEX - 0.03, TL_U_APEX + 0.03, u);
    float onFace = smoothstep(TL_U_ROOT - 0.03, TL_U_ROOT + 0.03, u);
    float onJet  = (1.0 - onBack)*(1.0 - onFace);

    // Monterey Bay / Pleasure Point olive-slate water body + sunlit backlit glow
    vec3 oliveDeep = vec3(0.072, 0.195, 0.185) * dayF;
    vec3 oliveBody = vec3(0.112, 0.285, 0.265) * (0.58 + 0.42*lam) * dayF;
    vec3 lipGlow   = vec3(0.165, 0.440, 0.340) * dayF;
    float backlit  = pow(max(dot(V, -TUBE_SUN), 0.0), 3.0);
    vec3 body = oliveBody + lipGlow*backlit*(0.24 + 0.76*clamp(thin*2.2, 0.0, 1.0))*onJet;

    // Single-copy screen-space normal-refracted backdrop + Beer-Lambert spectral extinction
    float thickM = max(vTubeThick, 0.12);
    float refrK  = clamp(u_tubeRefract, 0.0, 1.0)
                 * (1.0 - smoothstep(1.10, 2.20, thickM))
                 * step(0.5, u_backdropSize.x)
                 * (1.0 - 0.85*onFace)
                 * (0.28 + 0.72*nearRefr)
                 * 0.82;
    if (refrK > 0.01) {
      vec2 suv = gl_FragCoord.xy / u_backdropSize;
      vec2 uvDisp = Nv.xy * (0.010 + 0.006*min(thickM, 2.0)) * (0.22 + 0.78*nearRefr);
      vec2 ruv = clamp(suv - uvDisp, vec2(0.002), vec2(0.998));
      vec2 px  = (1.0 + min(thickM, 2.0)) / u_backdropSize;
      vec3 bg  = 0.40*texture2D(u_backdrop, ruv).rgb
               + 0.15*(texture2D(u_backdrop, ruv + vec2(px.x, 0.0)).rgb
                     + texture2D(u_backdrop, ruv - vec2(px.x, 0.0)).rgb
                     + texture2D(u_backdrop, ruv + vec2(0.0, px.y)).rgb
                     + texture2D(u_backdrop, ruv - vec2(0.0, px.y)).rgb);
      bg = pow(max(bg, vec3(0.0)), vec3(1.087));   // invert GRID_FRAG 0.92 curve
      vec3 Tr = exp(-u_refractSigma * thickM);
      vec3 transm = bg * Tr + body * (1.0 - Tr);
      body = mix(body, transm, refrK * (1.0 - 0.48*inside));
    }

    // Translucent emerald barrel hollow (luminous roof light + deep slate-jade wall,
    // fading off smoothly toward the landing face seam so waterMesh joins seamlessly).
    float lipLit = smoothstep(0.08, 0.75, thin) * (1.0 - onFace);
    vec3 cavWall = mix(vec3(0.068, 0.195, 0.185), vec3(0.135, 0.325, 0.300), 0.38*fres) * dayF;
    vec3 cavRoof = mix(lipGlow, oliveBody, 0.25) * (0.65 + 0.55*clamp(u_sunUp, 0.0, 1.0)) + lipGlow*0.25*backlit;
    vec3 cav = mix(cavWall, cavRoof, 0.52*lipLit);
    float rootShade = onFace * (1.0 - smoothstep(TL_U_ROOT, 0.90, u)) * 0.38 * (1.0 - closure);
    float cavW = max(0.52*inside*(1.0 - closure), rootShade);

    // Open-barrel tubeEscape sky/sun reflection projected onto local coastCurve crest tangent
    vec3 Rv = reflect(-V, Nf);
    float alignTan   = abs(dot(Rv, normalize(vTubeTan)));
    float tubeEscape = smoothstep(0.68, 0.94, alignTan);
    vec3 skyRefl     = vec3(0.68, 0.76, 0.80) * dayF;
    vec3 tubeInside  = mix(oliveDeep, lipGlow, 0.36 + 0.34*clamp(Rv.y, 0.0, 1.0));
    vec3 refl = mix(skyRefl, tubeInside, clamp(inside*(1.0 - closure), 0.0, 1.0) * (1.0 - tubeEscape));

    col = mix(body, cav, cavW);
    col = mix(col, refl, clamp(0.08 + 0.36*fres, 0.0, 0.64));

    // ---- Aerated crest hooks, falling streaks, and closing bore foam ----
    float ageK = smoothstep(0.10, 0.45, age);
    float hookN = tnoise2(vec2(x*0.7, u_time*1.8));
    float hook  = smoothstep(0.40, 0.80, hookN);
    float scal  = tnoise2(vec2(x*2.3 + 7.0, u_time*1.1));
    float sigL    = 0.042 + 0.082*hook;
    float lipLine = exp(-dTip*dTip/(2.0*sigL*sigL)) * (0.65 + 0.35*scal) * smoothstep(0.02, 0.12, age);
    float aerThin = smoothstep(0.04, 0.30, thin) * (0.50 + 0.50*ageK) * onJet;
    float streak    = tnoise2(vec2(x*0.9, sig*4.0 - u_time*1.4));
    float aerStreak = smoothstep(0.32, 0.72, streak) * (0.35 + 0.65*sig) * (0.55 + 0.45*ageK) * onJet;
    float fell      = sig*sig;
    float aerFall   = smoothstep(0.14, 0.56, fell) * (0.70 + 0.30*streak) * (0.70 + 0.30*ageK) * onJet;
    float aerLand   = 0.78*smoothstep(0.42, 0.62, age)*smoothstep(0.35, 1.0, sig)*onJet;
    float seamL = smoothstep(0.86, 1.0, u) * smoothstep(0.36, 0.50, age) * (0.60 + 0.40*streak);
    float lump  = tnoise2(vec2(x*1.6 + 3.0, u*6.0 - u_time*0.9));
    float boreW = (1.0 - onBack) * closure * (0.70 + 0.30*lump);
    float apexW = max(vTubeM.z, 0.55*ageK*(0.60 + 0.40*hook));
    float backW = mix(vTubeM.y, apexW, smoothstep(0.0, TL_U_APEX, u)) * onBack;

    float W = max(max(aerThin, max(max(aerStreak, aerFall), aerLand)), max(max(seamL, boreW), backW));
    W *= mix(1.0, 0.55, inside*(1.0 - closure));
    W  = max(W, lipLine);
    W  = clamp(W, 0.0, 0.95);

    vec3 foamCol = mix(vec3(0.80, 0.84, 0.83), vec3(0.985), 0.35 + 0.65*streak) * (0.86 + 0.14*lam) * dayF;
    foamCol *= 1.0 - 0.14*sig*onJet;
    col = mix(col, foamCol, W);

    // Rolled rim glint + liquid sun spec on non-aerated glass water (gated out deep inside except escape rays)
    float spec = pow(max(dot(Rv, TUBE_SUN), 0.0), 160.0);
    float specMask = (1.0 - W) * (1.0 - inside*(1.0 - closure)*(1.0 - tubeEscape));
    col += vec3(1.0, 0.97, 0.90) * spec * (0.35 + 0.45*rimW) * specMask * u_sunUp;

    // Match GRID_FRAG aerial perspective haze so distant cliff/drone shots blend seamlessly
    col = mix(col, vTubeFog.rgb, clamp(vTubeFog.a, 0.0, 1.0));
    col = pow(clamp(col, 0.0, 1.0), vec3(0.92));

    // Smoothly feather both seams (u->0 back crest, u->1 landing trough) and near-plane grazing onto waterMesh
    float seamFeather = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.82, 0.98, u));
    float camFade = smoothstep(1.2, 3.6, eDist);
    float edgeA = smoothstep(0.02, 0.24, vTubeA) * mix(seamFeather, 1.0, clamp(W, 0.0, 1.0) * 0.58) * camFade;
    float openJetA = mix(0.55, 0.94, onJet * (1.0 - 0.45*closure)) * (refrK > 0.01 ? 1.0 : 0.86);
    float liquidA = max(openJetA, max(W, 0.55*cavW*(1.0 - closure)));
    float tearA = mix(tearFade, 1.0, smoothstep(0.18, 0.55, W));
    alpha = edgeA * liquidA * tearA;
  }
  if (!(col.x == col.x && col.y == col.y && col.z == col.z)) col = vec3(0.5);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;
