import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { VEIL_VERT, VEIL_FRAG, VEIL_COUNT, veilSeeds } from '../web-three/js/crest-veil.js';

test('the veil reads the model crest and keeps no state of its own', () => {
  // Position comes from the shipped surface at the moment the puff left.
  assert.match(VEIL_VERT, /surfacePos\(vec2\(x0, zc\), tE,/);
  assert.match(VEIL_VERT, /float zb = breakLine\(x0\);/);
  // Every gate is the model's: the set envelope, the reef window, the section mask.
  assert.match(VEIL_VERT, /setEnv\(rayS\(vec2\(x0, zb\)\), tE\)/);
  assert.match(VEIL_VERT, /reefWindow\(x0\)\*breakMask\(x0\)/);
  // A function of seed and u_time only: no sampler, no feedback target.
  assert.doesNotMatch(VEIL_VERT.split('${')[0], /sampler2D u_veil/);
  assert.match(VEIL_VERT, /mod\(u_time \+ r2\*97\.0, lifeS\)/);
});

test('with no strength nothing is placed on screen', () => {
  assert.match(VEIL_VERT, /gl_Position = vec4\(2\.0, 2\.0, 2\.0, 1\.0\);[\s\S]*?if \(u_veil <= 0\.001\) return;/);
  const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /veilMesh\.visible = veil > 0\.001;/);
  assert.match(main, /veilMesh\.visible = false;/);
});

test('the donor numbers that describe the veil are carried, and the changed one is declared', () => {
  assert.match(VEIL_VERT, /VEIL_LIFE_MIN = 2\.2, VEIL_LIFE_MAX = 3\.6/);
  assert.match(VEIL_VERT, /VEIL_SIZE_MIN = 0\.15, VEIL_SIZE_MAX = 0\.40/);
  assert.match(VEIL_VERT, /smoothstep\(0\.3, 0\.9, rise\/max\(hD, 1e-3\)\)/);
  assert.match(VEIL_VERT, /mix\(0\.65, 0\.95, r4\)/);
  assert.match(VEIL_VERT, /VEIL_MIN_H = 0\.5, VEIL_FULL_H = 2\.0/);
  const src = readFileSync(new URL('../web-three/js/crest-veil.js', import.meta.url), 'utf8');
  assert.match(src, /One donor number is changed/);
});

test('the amount is gated on physical height, so display exaggeration cannot grow it', () => {
  assert.match(VEIL_VERT, /float hP = hD\/max\(VIS, 1e-3\)\/0\.8;/);
  assert.match(VEIL_VERT, /smoothstep\(VEIL_MIN_H, VEIL_FULL_H, hP\)/);
});

test('seeds are deterministic and span the stage', () => {
  const a = veilSeeds(), b = veilSeeds();
  assert.equal(a.length, VEIL_COUNT * 3);
  assert.deepEqual(a, b);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < a.length; i += 3) {
    lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]);
    assert.ok(a[i + 1] >= 0 && a[i + 1] < 1 && a[i + 2] >= 0 && a[i + 2] < 1);
  }
  assert.ok(lo >= -285 && lo < -280 && hi <= 285 && hi > 280);
  assert.match(VEIL_FRAG, /if \(a < 0\.008\) discard;/);
});
