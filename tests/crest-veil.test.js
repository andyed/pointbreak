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

// ---- the bow ----------------------------------------------------------------------
import { BOW_DEGREES, BOW_WIDTH } from '../web-three/js/crest-veil.js';

test('the bow is the sea-water primary bow, red outside', () => {
  assert.deepEqual([...BOW_DEGREES], [41.2, 40.4, 39.4]);
  assert.equal(BOW_WIDTH, 0.0045);
  const cos = BOW_DEGREES.map((d) => Math.cos(d * Math.PI / 180).toFixed(9));
  assert.ok(VEIL_FRAG.includes(`vec3(${cos.join(', ')})`), 'lobe centres are cos of the three angles');
  // Red has the largest angle from the antisolar point, so the smallest cosine.
  assert.ok(Number(cos[0]) < Number(cos[1]) && Number(cos[1]) < Number(cos[2]));
  // The band test brackets all three lobes with room for their width.
  assert.ok(0.735 < Number(cos[0]) - 3 * BOW_WIDTH && Number(cos[2]) + 3 * BOW_WIDTH < 0.79);
});

test('the bow is measured from the point opposite the sun, per pixel, and needs direct sun', () => {
  assert.match(VEIL_FRAG, /dot\(normalize\(vVeilView\), -normalize\(vVeilSunV\)\)/);
  assert.match(VEIL_VERT, /vVeilView = mv\.xyz;\s*\n\s*vVeilSunV = mat3\(modelViewMatrix\)\*u_sunDir;/);
  assert.match(VEIL_FRAG, /smoothstep\(0\.015, 0\.12, u_sunDir\.y\)\*u_sunUp/);
  assert.match(VEIL_FRAG, /1\.0 - smoothstep\(1\.5, 3\.0, u_fogAmt\)/);
});

test('a sun higher than the bow angle puts the whole bow below the horizon', () => {
  // The bow's top stands (bow angle - sun elevation) above the horizon, so the
  // authored 38-degree sun leaves about 3 degrees of arc and a 45-degree sun none.
  const top = (el) => BOW_DEGREES[0] - el;
  assert.ok(top(38) > 0 && top(38) < 4);
  assert.ok(top(45) < 0);
  assert.ok(top(10) > 30);
});

test('the spray takes the scene\'s one fog law', () => {
  assert.match(VEIL_VERT, /fogAmount\(eyeDist, max\(u_camStage\.y - world\.y, 0\.0\), world\.xz, u_time\)/);
  assert.match(VEIL_VERT, /skyColor\(-toEye\/max\(eyeDist, 0\.001\), u_time\)/);
  assert.match(VEIL_FRAG, /col = mix\(col, vVeilFog\.rgb, vVeilFog\.a\);\s*\n\s*gl_FragColor/);
});
