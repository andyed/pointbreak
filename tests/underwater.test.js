import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { UNDER_GLSL, BED_FRAG, GRID_FRAG, SKY_FRAG,
         KELP_FOREST_VERT, KELP_FOREST_FRAG, KELP_FOREST_COUNT } from '../web-three/js/shaders.js';

const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');

test('one underwater law: the bed, the surface from below, the kelp and the backdrop all use it', () => {
  assert.match(UNDER_GLSL, /vec3 underWaterColor\(vec3 dir\)/);
  assert.match(UNDER_GLSL, /vec3 underFog\(vec3 col, float dist, vec3 dir\)/);
  for (const [name, src] of [['bed', BED_FRAG], ['surface', GRID_FRAG], ['kelp', KELP_FOREST_FRAG]]) {
    assert.match(src, /underFog\(/, name);
  }
  assert.match(SKY_FRAG, /if \(u_camUnder > 0\.5\) col = underWaterColor\(normalize\(vDir\)\);/);
  // The two constants the old paths faded to are gone.
  assert.doesNotMatch(GRID_FRAG, /exp\(-0\.022\*dist\)/);
});

test('red is absorbed fastest, so distance turns things teal before it hides them', () => {
  const m = /const vec3 UNDER_K = vec3\(([\d.]+), ([\d.]+), ([\d.]+)\);/.exec(UNDER_GLSL);
  assert.ok(m);
  const [r, g, b] = m.slice(1).map(Number);
  assert.ok(r > g && r > b);
  assert.ok(1 / g > 25 && 1 / g < 45, 'the green e-fold stays the stated legibility allowance, tens of metres');
});

test('the underwater seabed is its own branch, so the bed seen from above is untouched', () => {
  const i = BED_FRAG.indexOf('if (u_camUnder > 0.5) {');
  const j = BED_FRAG.indexOf('float lam = 0.35 + 0.65*clamp(dot(N, sunDirB), 0.0, 1.0);');
  assert.ok(i > 0 && j > i, 'the branch sits ahead of the above-water lighting');
  const branch = BED_FRAG.slice(i, j);
  assert.match(branch, /return;\s*\}\s*$/, 'and returns before it');
  // Measured inputs: slope and ridge curvature from the survey itself.
  assert.match(branch, /float ridge = smoothstep\(0\.002, 0\.020, -lap\);/);
  assert.match(branch, /bedElevM\(xz \+ vec2\(e3,0\.0\)\)/);
  // The generated detail is declared as such, next to the code.
  assert.match(BED_FRAG, /MEASURED here:/);
  assert.match(BED_FRAG, /GENERATED here:/);
});

test('the beach seen from below is behind water, not air', () => {
  assert.match(GRID_FRAG, /if \(u_camUnder > 0\.5\) colL = underFog\(landCol\*0\.45, dist, -V\);/);
});

test('kelp stands only where the canopy mask is on, on the surveyed bed', () => {
  assert.match(KELP_FOREST_VERT, /float bedY = bedElevM\(xz\) - u_waterLevel;/);
  assert.match(KELP_FOREST_VERT, /float k = kelpMask\(xz, depth\);/);
  assert.match(KELP_FOREST_VERT, /if \(k < 0\.30 \+ 0\.5\*r2\) return;/);
  // It sways on the swell's own phase at the plant.
  assert.match(KELP_FOREST_VERT, /float ph = w\*u_time - rayPhase\(xz\);/);
  assert.ok(KELP_FOREST_COUNT >= 1000 && KELP_FOREST_COUNT <= 20000);
});

test('the forest is drawn only while the eye is under water and there is a bed', () => {
  assert.match(main, /kelpForest\.visible = false;/);
  assert.match(main, /kelpForest\.visible = uniforms\.u_camUnder\.value > 0\.5 && uniforms\.u_depthMix\.value > 0\.5;/);
});

test('the Dive camera is held under the surface and is one leg of the tour', () => {
  assert.match(main, /\{ name: 'Dive',/);
  assert.match(main, /Math\.min\(camera\.position\.y, s - DIVE_UNDER_M\)/);
  assert.match(main, /const TOUR_SHOTS = \['Drone', 'Cliff', 'Follow', 'Dive'\];/);
  assert.match(main, /const AIM_SHOTS = new Set\(\['Cliff', 'Lineup', 'Drone', 'Cover', 'Dive'\]\);/);
});
