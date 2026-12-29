// Direct3D's shader compiler (Chrome, Edge and Firefox on Windows) inlines
// every call and unrolls every constant loop. Fifteen inlined copies of
// ocean() compiled for over a minute and ten of wavePhaseAt() overflowed its
// stack; either one lost the WebGL context and left the page black
// (2026-12-29). These pins count call sites, which is what costs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRID_VERT, GRID_FRAG, CURTAIN_VERT } from '../web-three/js/shaders.js';

const read = (name) => readFileSync(new URL(`../web-three/js/${name}`, import.meta.url), 'utf8');
const code = (s) => s.replace(/\/\/.*$/gm, '');
const calls = (s, name) => (code(s).match(new RegExp(`\\b${name}\\s*\\(`, 'g')) || []).length;
const mainOf = (s) => s.slice(s.search(/void main\s*\(\s*\)/));
const bodyOf = (s, head) => { const i = s.indexOf(head); return s.slice(i, s.indexOf('\n}\n', i)); };

test('the wave model is inlined once per shader stage', () => {
  assert.equal(calls(mainOf(GRID_VERT), 'surfacePos'), 1);
  const choppy = bodyOf(GRID_VERT, 'vec3 choppyPos(vec2 xz0');
  assert.equal(calls(choppy, 'ocean'), 1);
  assert.equal(calls(choppy, 'oceanH'), 0);
  assert.equal(calls(mainOf(GRID_FRAG), 'wavePhaseAt'), 1);
  assert.equal(calls(mainOf(CURTAIN_VERT), 'surfacePos'), 1);
});

test('loops around the wave model have a bound the compiler cannot unroll', () => {
  assert.match(GRID_VERT, /int oceanTaps = u_carrierAmp > 0\.5 \? 1 : 5;\s*for \(int i = 0; i < oceanTaps; i\+\+\)/);
  assert.match(GRID_VERT, /int surfaceTaps = u_cell\.x > 0\.0 \? 3 : 1;/);
  assert.match(GRID_FRAG, /int phaseTaps = u_T > 0\.0 \? 7 : 1;/);
  assert.match(read('camera-query.js'), /for \(int i = 0; i < steps; i\+\+\)/);
  assert.match(read('crest-breakup.js'), /i<=lastRow/);
});

test('nothing draws before its shaders have compiled in the background', () => {
  const main = read('main.js');
  assert.match(main, /Promise\.all\(\[compileFor\(renderer, scene, camera\), foamField\.compile\(\)\]\)\.then\(start/);
  assert.equal((main.match(/requestAnimationFrame\(frame\)/g) || []).length, 2, 'the loop itself and the compiled start');
  assert.doesNotMatch(main, /\bmat\.needsUpdate/);
});
