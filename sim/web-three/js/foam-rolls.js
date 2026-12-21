import { effectiveWaterStrengths, waterCalibrationFor } from './water-detail.js';

// The Pleasure Point bank spans rolling pockets and faster carving walls.
// Width in metres controls the clump size independently of the 0–100 slider.
const rolling = { foam: .075, width: .78 };
const carving = { foam: .09, width: 1.05 };
const looks = {
  sewers: carving, firstpeak: carving, secondpeak: carving, thehook: carving,
  jacks: rolling, sharks: rolling, privates: rolling,
};
export function foamLook(id, requested) {
  const { foam } = effectiveWaterStrengths(requested, waterCalibrationFor(rolling, looks, id));
  return { foam, width: Object.hasOwn(looks, id) ? looks[id].width : rolling.width };
}

// Overlapping caps in surface metres. The strongest two compete for
// visibility. Their height difference shadows the join. Small folds erode
// the cap before it meets the film. No screen-space motion or extra pass.
export const FOAM_ROLLS = /* glsl */`
#ifdef FOAM_ROLLS
uniform vec2 uFoamRoll; // relief fraction, characteristic width in metres
vec2 foamRolls(vec2 uv, float clock, float footprint) {
  vec2 p = uv / uFoamRoll.y;
  float grain = 1. - smoothstep(.022, .10, footprint / uFoamRoll.y);
  vec2 drift = vec2(.19, -.32)*clock;
  vec2 warp = vec2(vnoise2(p*1.51 + drift), vnoise2(p*1.17 - drift + 14.8));
  float swell = vnoise2(p*.58 - .42*drift) - .5;
  float fold = vnoise2(p*3.4 + warp*1.8 + drift) - .5;
  float froth = grain*(vnoise2(p*10.6 + 3.8*warp + clock*.51) - .5);
  p += .91*(warp-.5) + vec2(.21,-.36)*fold + .17*froth + vec2(.78,.46)*swell;
  vec2 cell = floor(p), f = fract(p);
  float high = -2., nextHigh = -2., light = 0.;
  for (int j=-1; j<=1; j++) for (int i=-1; i<=1; i++) {
    vec2 offset = vec2(float(i),float(j));
    vec2 k = cell + offset;
    vec2 seed = vec2(hash21(k), hash21(k+32.41));
    vec2 d = f - offset - .5 - .69*(seed-.5);
    float rise = .66 + .32*sin(clock*1.87 + 6.28*seed.x) + .14*seed.y;
    float cap = rise - 1.65*dot(d,d);
    nextHigh = max(nextHigh, min(high,cap));
    if (cap > high) {
      high = cap;
      light = dot(normalize(vec3(d*1.75, .6)), vec3(-.41,-.78,.47));
    }
  }
  float crown = smoothstep(-.18,.86,high+.73*fold+.34*froth+.67*swell);
  float exposed = smoothstep(.0,.39,high-nextHigh);
  float shade = .53 + .4*crown + .24*light*exposed + .34*fold + .4*froth + .26*swell;
  return vec2(clamp(shade,.24,1.3), crown + .32*fold + .27*froth);
}
#endif
`;
