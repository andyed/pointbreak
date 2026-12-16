import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') {
      return {
        url: new URL('../web-three/vendor/three.module.js', import.meta.url).href,
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});

const {
  FOAM_FIELD_SIZE,
  FOAM_FIELD_BOUNDS,
  FOAM_PREWARM_STEPS,
  FOAM_PREWARM_DT,
  FOAM_STEP_FRAG,
  buildFoamFieldConfigKey,
  createFoamField,
} = await import('../web-three/js/foam-field.js');
const { GRID_FRAG, DETAIL_GLSL } = await import('../web-three/js/shaders.js');
const { needsReloadForHash, bootOnlyParams } = await import('../web-three/js/url-params.js');
const { PP_GEO_DATA } = await import('../data/model/pp_geo_profiles.js');

const MAIN = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
const CONTROLS = readFileSync(new URL('../docs/CONTROLS.md', import.meta.url), 'utf8');

test('OceanFoamField constants and bounds cover all mapped stages with fade margin', () => {
  assert.equal(FOAM_FIELD_SIZE, 256);
  assert.equal(FOAM_PREWARM_STEPS, 48);
  assert.equal(FOAM_PREWARM_DT, 0.5);
  const [xMin, zMin, w, h] = FOAM_FIELD_BOUNDS;
  const xMax = xMin + w;
  const zMax = zMin + h;
  assert.ok(xMin <= -360 && xMax >= 360, 'covers core [-300,300] stage with fade margin');
  assert.ok(zMin <= -300 && zMax >= 320, 'covers deep Sewers breakline and foreshore swash');
  for (const [name, p] of Object.entries(PP_GEO_DATA.profiles)) {
    assert.ok(p.stageBoundsM[0] > xMin + 40 && p.stageBoundsM[1] < xMax - 40,
      `${name} stageBoundsM [${p.stageBoundsM}] inside unattenuated FBO bounds`);
  }
  assert.match(FOAM_STEP_FRAG, /rayPhase\(/);
  assert.match(FOAM_STEP_FRAG, /breakerLifecycleAtX\(/);
  assert.match(FOAM_STEP_FRAG, /waterDepthM\(/);
  assert.match(FOAM_STEP_FRAG, /breakMask\(/);
  const stepBody = FOAM_STEP_FRAG.slice(FOAM_STEP_FRAG.indexOf('void main()'));
  assert.doesNotMatch(stepBody, /surferState\(/);
});

test('OceanFoamField seek-safe pre-warm, paused zero-step, and config-change reset', () => {
  let currentTarget = null;
  const draws = [];
  const mockRenderer = {
    getRenderTarget: () => currentTarget,
    setRenderTarget: (rt) => { currentTarget = rt; },
    render: (scene, _cam) => {
      const mesh = scene.children[0];
      const u = mesh?.material?.uniforms;
      draws.push({
        target: currentTarget,
        hasStepTime: Boolean(u?.u_ffTime),
        t: u?.u_ffTime?.value ?? null,
        dt: u?.u_ffDt?.value ?? null,
      });
    },
  };
  const sharedUniforms = {
    u_T: { value: 14 },
    u_H0: { value: 1.5 },
    u_alpha: { value: 0.715 },
    u_xi: { value: 0.65 },
    u_sections: { value: 0.15 },
    u_dF: { value: 0.006 },
    u_waterLevel: { value: 0.905 },
    u_bedShape: { value: 0 },
    u_geoMix: { value: 1 },
    u_depthMix: { value: 1 },
    u_breakMix: { value: 1 },
    u_psiMix: { value: 1 },
    u_shelterMix: { value: 1 },
    u_aframe: { value: 0 },
    u_vis: { value: 1 },
    u_contourFit: { value: { x: 0, y: 0 } },
  };

  const ff = createFoamField(mockRenderer, sharedUniforms);
  assert.equal(draws.length, 2, 'initializes both ping-pong render targets clean');
  draws.length = 0;

  // Initial seek to sim=42 runs 2 clears + 48 deterministic 0.5 s prewarm steps ending at t=42.
  ff.update(42);
  let stats = ff.stats();
  assert.equal(stats.prewarmCount, 1);
  assert.equal(stats.stepCount, 48);
  const stepDraws = draws.filter((d) => d.hasStepTime);
  assert.equal(stepDraws.length, 48);
  assert.equal(stepDraws[0].t, 42 - 47 * 0.5);
  assert.equal(stepDraws[0].dt, 0.5);
  assert.equal(stepDraws[47].t, 42);

  // Paused frame (sim=42 again): 0 GPU draws!
  draws.length = 0;
  ff.update(42);
  assert.equal(draws.length, 0);
  assert.equal(ff.stats().stepCount, 48);

  // Live continuous step (+0.05 s): 1 GPU step, no re-prewarm.
  ff.update(42.05);
  assert.equal(ff.stats().prewarmCount, 1);
  assert.equal(ff.stats().stepCount, 49);

  // Discontinuous forward jump (>0.5 s): re-clears and prewarms 48 steps.
  draws.length = 0;
  ff.update(48);
  assert.equal(ff.stats().prewarmCount, 2);
  assert.equal(ff.stats().stepCount, 49 + 48);

  // Backward scrub: re-clears and prewarms 48 steps.
  ff.update(40);
  assert.equal(ff.stats().prewarmCount, 3);
  assert.equal(ff.stats().stepCount, 49 + 48 + 48);

  // Tide/preset config change at same simTime: triggers prewarm.
  const k1 = buildFoamFieldConfigKey(sharedUniforms);
  sharedUniforms.u_waterLevel.value = 0.4;
  assert.notEqual(buildFoamFieldConfigKey(sharedUniforms), k1);
  ff.update(40);
  assert.equal(ff.stats().prewarmCount, 4);

  ff.dispose();
});

test('Phase 2 Voronoi lace, OceanFoamField sampling, faceRipple, swash rim, seaGust/seaWarp, and LEAN specular are wired', () => {
  // seaGust / seaWarp in DETAIL_GLSL
  assert.match(DETAIL_GLSL, /float seaHash\(vec2 p\)/);
  assert.match(DETAIL_GLSL, /float seaGust\(vec2 p, float t\)/);
  assert.match(DETAIL_GLSL, /vec2 seaWarpVec\(vec2 p\)/);
  assert.match(DETAIL_GLSL, /seaWarpVec\(p\)/);

  // Mavericks noise + Voronoi lace + OceanFoamField uniforms in GRID_FRAG
  assert.match(GRID_FRAG, /float gnoise\(vec2 p\)/);
  assert.match(GRID_FRAG, /float cellEdge\(vec2 p, float t\)/);
  assert.match(GRID_FRAG, /float fbmAA\(vec2 p, float foot\)/);
  assert.match(GRID_FRAG, /float lineAA\(float lo, float hi, float d, float fw\)/);
  assert.match(GRID_FRAG, /uniform sampler2D u_foamFieldTex;/);
  assert.match(GRID_FRAG, /texture2D\(u_foamFieldTex, ffUV\)/);
  assert.match(GRID_FRAG, /float lipClear = /);
  assert.match(GRID_FRAG, /float webLace = /);

  // Wave-aligned tangent frame faceRipple & swash rim & LEAN slope-variance specular
  assert.match(GRID_FRAG, /vec3 faceRipple = /);
  assert.match(GRID_FRAG, /float swashZ = bedYf \+/);
  assert.match(GRID_FRAG, /float slopeVar = /);
  assert.match(GRID_FRAG, /float lobeNorm = /);

  // #foamfield=0 boot flag & CONTROLS.md
  assert.match(MAIN, /u_foamFieldMix:\s*\{\s*value:\s*1\s*\}/);
  assert.match(MAIN, /if \(h\.get\('foamfield'\) === '0'\) uniforms\.u_foamFieldMix\.value = 0;/);
  assert.match(CONTROLS, /^\| `foamfield` \|/m);
  assert.equal(needsReloadForHash('#foamfield=0', ''), true);
  assert.equal(bootOnlyParams('#foamfield=0'), 'foamfield=0');
});
