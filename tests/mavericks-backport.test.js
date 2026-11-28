// Unit tests for the mavericks -> pointbreak backports:
//   #2 Santa Cruz Purisima mudstone cliff face shader (reversible via #cliff=0)
//   #4 Procedural surf audio deep-bus + calibrated limiter trims + visibility ducking

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHADERS = readFileSync(path.join(ROOT, 'web-three/js/shaders.js'), 'utf8');
const MAIN = readFileSync(path.join(ROOT, 'web-three/js/main.js'), 'utf8');
const SOUND = readFileSync(path.join(ROOT, 'web-three/js/sound.js'), 'utf8');

const { DEEP, LIMITER_TRIM, SAFETY_TRIM, deepLevel } = await import('../web-three/js/sound.js');

test('cliff shader backport is wired, anti-aliased with fwidth, and reversible via #cliff=0', () => {
  assert.match(SHADERS, /uniform float u_cliff;/);
  assert.match(SHADERS, /float cliffFace = smoothstep\(0\.035, 0\.16, steepL\)/);
  assert.match(SHADERS, /float bedPixel = fwidth\(bedY\);/);
  assert.match(MAIN, /u_cliff:\s*\{\s*value:\s*1\s*\}/);
  assert.match(MAIN, /if \(h\.get\('cliff'\) === '0'\) uniforms\.u_cliff\.value = 0;/);
});

test('foam froth, AA, and face streaks backport is wired and reversible via #froth=0', () => {
  assert.match(SHADERS, /uniform float u_froth;/);
  assert.match(SHADERS, /float frothCrevice = 1\.0;/);
  assert.match(SHADERS, /float foamEdgeW = fwidth\(foamM\);/);
  assert.match(SHADERS, /float drawnFace = steepF \* \(1\.0 - foamM\) \* detailVis \* u_froth;/);
  assert.match(MAIN, /u_froth:\s*\{\s*value:\s*1\s*\}/);
  assert.match(MAIN, /if \(h\.get\('froth'\) === '0'\) uniforms\.u_froth\.value = 0;/);
});

test('audio deep-bus constants and limiter trims match mavericks calibration', () => {
  assert.equal(LIMITER_TRIM, 0.79);
  assert.equal(SAFETY_TRIM, 0.92);
  assert.equal(DEEP.floorHz, 24);
  assert.equal(DEEP.topHz, 55);
  assert.equal(DEEP.ceilingDb, -10);
  assert.equal(DEEP.trim, 0.75);
});

test('deepLevel is bounded, monotone in roar, finite on bad inputs, and boosts underwater', () => {
  const rest = deepLevel(0, false);
  const mid = deepLevel(0.5, false);
  const peak = deepLevel(1, false);
  const under = deepLevel(0, true);
  assert.ok(rest > 0 && rest < mid && mid < peak);
  assert.ok(under > peak, 'underwater rumble should exceed surface peak');
  assert.equal(deepLevel(NaN, false), rest);
  assert.equal(deepLevel(-5, false), rest);
  assert.equal(deepLevel(99, false), peak);
});

test('audio graph routes deepBus in parallel after main limiter and handles tab visibility', () => {
  assert.match(SOUND, /limiterTrim\.connect\(safetyLimiter\)/);
  assert.match(SOUND, /deepTrim\.connect\(safetyLimiter\)/);
  assert.match(SOUND, /visibilitychange/);
});
