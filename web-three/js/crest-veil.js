// The crest veil: spray an offshore wind lifts off the standing crest and
// lays back over the wave.
//
// Backported from El Niño Surfer (mavericks src/spray.js, CREST_VEIL and
// emitCrestVeil, 00f28d50 / 1cd38b05). The numbers that describe the veil are
// the donor's: it fades in as the wave stands up, holds through the throw and
// goes with the break; puffs live 2.2-3.6 s, are 0.15-0.40 of the face across,
// leave with most of the crest's own speed and are then taken by the wind;
// dense to 0.3 of the face height above the crest, gone by 0.9.
//
// One donor number is changed. There the veil is absent below a 0.8 m face
// and full from 3 m, set for breaks whose waves run 2 to 15 m. Pleasure Point
// faces run about 1 to 3 m, and at the donor's thresholds a head-high wave in a
// strong offshore wind showed almost nothing (first renders, 2026-12-10). Here
// it is absent below 0.5 m and full from 2 m of physical face. Estimate.
//
// What is NOT the donor's is the mechanism. There it is a CPU particle system
// with its own emitters. Here every puff is a function of (seed, time): it
// samples the model's own crest at the moment it left, the same construction
// the curtain uses (CURTAIN_VERT), so the veil cannot drift off the wave, has
// no state, and replays identically at a given clock. It decides nothing about
// breaking; it reads the break line, the set envelope and the section mask.
//
// Strength comes from the wind (wind.js veilStrength: how hard it blows and
// how far off the land). With no wind on the clock the mesh is not drawn.
//
// The bow (donor: src/spray-rainbow.js, RAINBOW and seaSprayBow) is geometry,
// not a switch: a fragment is coloured where its view ray stands 39.4 to 41.2
// degrees from the point opposite the sun, the sea-water primary bow, red
// outside. So it shows only with the sun up, behind the viewer and lower than
// about 41 degrees, and it moves when the camera or the clock does. Thick fog
// takes the direct sun away and the bow with it.

import { SURFACE_PRELUDE, SURFACE_GLSL, SKY_GLSL, FOG_GLSL } from './shaders.js';

export const VEIL_COUNT = 9000;

export const VEIL_VERT = `
attribute vec3 aVeilSeed;      // (station x in stage metres, two uniform randoms)
uniform float u_veil;          // 0..1 wind strength for the veil (wind.js)
uniform float u_veilWind;      // m/s the puffs end up drifting at, along u_windDir
varying float vVeilA;
varying vec2  vVeilUV;
varying vec3  vVeilView;      // this corner in view space: the view ray for the bow
varying vec3  vVeilSunV;      // the sun in view space
varying vec4  vVeilFog;       // rgb the air's colour toward this puff, a how much of it
${SURFACE_PRELUDE}
${SURFACE_GLSL}
// The sky and fog the water, land and seabed use (u_sunDir comes with SKY_GLSL),
// so the spray dissolves into the same air they do.
${SKY_GLSL}
${FOG_GLSL}

const float VEIL_LIFE_MIN = 2.2, VEIL_LIFE_MAX = 3.6;     // s
const float VEIL_SIZE_MIN = 0.15, VEIL_SIZE_MAX = 0.40;   // share of the face height
const float VEIL_MIN_H = 0.5, VEIL_FULL_H = 2.0;          // m of physical face, trough to crest
const float VEIL_DRAG_S = 0.8;                            // s for the wind to take a puff
const float VEIL_RISE_S = 1.2;                            // s for its rise to spend itself
const float VEIL_GAIN = 0.55;                             // opacity of one puff at full strength

void main(){
  vVeilA = 0.0;
  vVeilUV = position.xy;
  vVeilView = vec3(0.0, 0.0, -1.0);
  vVeilSunV = vec3(0.0, 1.0, 0.0);
  vVeilFog = vec4(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);                 // off screen unless it earns a place
  if (u_veil <= 0.001) return;

  float x0 = aVeilSeed.x, r1 = aVeilSeed.y, r2 = aVeilSeed.z;
  float r3 = hash21(vec2(x0*0.37, r1*91.7));
  float r4 = hash21(vec2(r2*53.1, x0*0.11));

  // Each puff repeats on its own period; its age is time since it left the crest.
  float lifeS = mix(VEIL_LIFE_MIN, VEIL_LIFE_MAX, r1);
  float age = mod(u_time + r2*97.0, lifeS);
  float tE = u_time - age;                                // when it left

  // The crest nearest the break line at that moment (CURTAIN_VERT's construction).
  float zb = breakLine(x0);
  float w  = 2.0*PI/u_T;
  float kk = kLocalAt(vec2(x0, zb));
  float kz = max(kk*cos(swellPhi()), 0.25*kk);
  float thetaW = mod(w*tE - wavePhaseAt(vec2(x0, zb), tE) + PI, 2.0*PI) - PI;
  float tb = thetaW/w;                                    // s past the break line; negative = still standing up
  float zc = zb + thetaW/kz;

  float f1, p1, b1, c1, land, a1, k1;
  vec3 P0 = surfacePos(vec2(x0, zc), tE, f1, p1, b1, c1, land, a1, k1);
  float hD = crestCeilM(vec2(x0, zc));                    // drawn crest height, m
  // Physical face height, so a small day stays small however much the display
  // exaggerates it. crestCeilM is the crest above the mean, about 0.8 of the face.
  float hP = hD/max(VIS, 1e-3)/0.8;

  // When: in as the wave stands up, through the throw, off the white water after.
  float when = smoothstep(-3.0, -1.2, tb)*(1.0 - smoothstep(2.0, 4.0, tb));
  float env = setEnv(rayS(vec2(x0, zb)), tE);
  env = setEnvAt(vec2(x0, zb), tE);
  float activity = env*env*reefWindow(x0)*breakMask(x0);
  float amount = u_veil*when*activity*smoothstep(VEIL_MIN_H, VEIL_FULL_H, hP);
  if (amount <= 0.002) return;

  // Leaves with most of the crest's forward speed, then the wind takes it.
  vec2 vw = u_windDir*u_veilWind;
  vec2 v0 = vec2((r3 - 0.5)*1.6, (w/kz)*mix(0.65, 0.95, r4));
  float drag = exp(-age/VEIL_DRAG_S);
  vec2 dxz = vw*age + (v0 - vw)*VEIL_DRAG_S*(1.0 - drag);
  float vy0 = (0.4 + 4.6*pow(r1, 1.4))*sqrt(max(hD, 0.0)/15.0);
  float lift = exp(-age/VEIL_RISE_S);
  float rise = vy0*VEIL_RISE_S*(1.0 - lift);
  vec3 world = P0 + vec3(dxz.x, rise, dxz.y);
  if (!(world.x == world.x && world.y == world.y && world.z == world.z)) return;   // NaN guard (house rule)

  float u01 = age/lifeS;
  float heightFade = 1.0 - smoothstep(0.3, 0.9, rise/max(hD, 1e-3));
  float ends = smoothstep(0.0, 0.12, u01)*(1.0 - smoothstep(0.55, 1.0, u01));
  vVeilA = clamp(amount*heightFade*ends*(1.0 - land)*farFadeAt(vec2(x0, zc))*VEIL_GAIN, 0.0, 1.0);

  // One fog law for everything in the scene (FOG_GLSL): the puff takes the
  // air between it and the eye, banks included. Per puff, not per pixel: a
  // puff is far smaller than the fog's scale.
  vec3 toEye = u_camStage - world;
  float eyeDist = length(toEye);
  vVeilFog = vec4(skyColor(-toEye/max(eyeDist, 0.001), u_time),
                  fogAmount(eyeDist, max(u_camStage.y - world.y, 0.0), world.xz, u_time));

  // A soft puff in world metres, facing the camera, laid along its own travel.
  vec4 mv = modelViewMatrix*vec4(world, 1.0);
  vec3 vel = vec3(vw.x + (v0.x - vw.x)*drag, vy0*lift, vw.y + (v0.y - vw.y)*drag);
  vec2 velView = (mat3(modelViewMatrix)*vel).xy;
  vec2 along = velView/max(length(velView), 1e-4);
  vec2 across = vec2(-along.y, along.x);
  float size = mix(VEIL_SIZE_MIN, VEIL_SIZE_MAX, r2)*hD*(0.6 + 0.9*u01);
  float stretch = 1.0 + 1.6*smoothstep(0.05, 0.4, u01);
  mv.xy += along*(0.5*size*stretch*position.x) + across*(0.5*size*position.y);
  // Both through the same matrix, mirror included, so the angle between them
  // is the angle in the world.
  vVeilView = mv.xyz;
  vVeilSunV = mat3(modelViewMatrix)*u_sunDir;
  gl_Position = projectionMatrix*mv;
}
`;

// Sea water's primary bow: cos of 41.2, 40.4 and 39.4 degrees for red, green
// and blue, each a Gaussian lobe 0.0045 wide in cos(angle) (the donor's
// RAINBOW; widths and strength are visual estimates there too).
export const BOW_DEGREES = Object.freeze([41.2, 40.4, 39.4]);
export const BOW_WIDTH = 0.0045;

export const VEIL_FRAG = `
uniform vec3  u_sunDir;
uniform float u_sunUp;        // 1 by day, 0 after civil twilight (clock.js)
uniform float u_fogAmt;       // marine-layer dial; a socked-in day has no direct sun
varying float vVeilA;
varying vec2  vVeilUV;
varying vec3  vVeilView;
varying vec3  vVeilSunV;
varying vec4  vVeilFog;

vec3 seaSprayBow(float mu){
  vec3 d = (vec3(mu) - vec3(0.752414909, 0.761538308, 0.772733573))/0.0045;
  return exp(-0.5*d*d);
}

void main(){
  float d2 = dot(vVeilUV, vVeilUV);
  float dens = exp(-3.0*d2)*(1.0 - smoothstep(0.75, 1.0, d2));
  float a = vVeilA*dens;
  if (a < 0.008) discard;
  vec3 col = vec3(0.93, 0.95, 0.96);

  // The ray at this pixel, not at the puff's centre, so neighbouring puffs
  // share one arc instead of each becoming a coloured blob.
  float mu = dot(normalize(vVeilView), -normalize(vVeilSunV));
  if (mu > 0.735 && mu < 0.79) {
    float light = smoothstep(0.015, 0.12, u_sunDir.y)*u_sunUp
                * (1.0 - smoothstep(1.5, 3.0, u_fogAmt));
    vec3 bow = seaSprayBow(mu);
    float peak = max(bow.r, max(bow.g, bow.b));
    // Thin spray scatters colour; a dense core washes it out.
    float weight = light*(1.0 - 0.6*smoothstep(0.35, 0.9, dens));
    // The donor mixes up to 0.8. Here many thin puffs overlap along the
    // crest and each adds its share, so at 0.8 the bow saturated into a red
    // blob (first render, 2026-12-10). 0.3 leaves a pale arc.
    col = mix(col, col*0.55 + vec3(1.0, 0.97, 0.90)*bow*0.75, min(0.3, 0.45*weight*peak));
  }
  // Fog last, over the bow too: thick air takes the colour with the spray.
  col = mix(col, vVeilFog.rgb, vVeilFog.a);
  gl_FragColor = vec4(col, a);
}
`;

// Seeds for the instanced quads. Deterministic, so a capture is repeatable.
export function veilSeeds(count = VEIL_COUNT, xMin = -285, xMax = 285) {
  let seed = 0x7e11c0;
  const random = () => {
    seed = (1664525*seed + 1013904223) >>> 0;
    return seed/4294967296;
  };
  const seeds = new Float32Array(count*3);
  for (let i = 0; i < count; i++) {
    seeds[i*3] = xMin + (xMax - xMin)*random();
    seeds[i*3 + 1] = random();
    seeds[i*3 + 2] = random();
  }
  return seeds;
}
