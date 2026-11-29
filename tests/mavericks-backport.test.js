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
const { OCEAN_WAVES, gerstnerSeaY, gerstnerSeaGradY, GERSTNER_SEA_GLSL } = await import('../web-three/js/gerstner-sea.js');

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

test('10-component directional Gerstner sea is wired, bounded, asymmetric, and matches analytical gradients', () => {
  assert.equal(OCEAN_WAVES.length, 10);
  assert.match(SHADERS, /uniform float u_sea;/);
  assert.match(SHADERS, /gerstnerSeaGradY\(P\.xz, u_time\)/);
  assert.match(MAIN, /u_sea:\s*\{\s*value:\s*1\s*\}/);
  assert.match(MAIN, /if \(h\.get\('sea'\) === '0'\)\s*uniforms\.u_sea\.value = 0;/);

  // Finite guards
  assert.equal(gerstnerSeaY(NaN, 0, 0), 0);
  assert.equal(gerstnerSeaY(0, Infinity, 0), 0);
  assert.deepEqual(gerstnerSeaGradY(0, 0, NaN), { gx: 0, gz: 0, y: 0 });

  // Sample across space and time: check zero-mean, bounded RMS, and crest/trough asymmetry
  let sum = 0, sum2 = 0, sum3 = 0, n = 0;
  for (let x = -120; x <= 120; x += 17) {
    for (let z = -120; z <= 120; z += 19) {
      for (let t = 0; t < 40; t += 4.3) {
        const y = gerstnerSeaY(x, z, t);
        assert.ok(Number.isFinite(y));
        sum += y; sum2 += y * y; sum3 += y * y * y; n++;
      }
    }
  }
  const mean = sum / n;
  const rms = Math.sqrt(sum2 / n);
  const skew = (sum3 / n) / (rms ** 3);
  assert.ok(Math.abs(mean) < 0.03, `mean ${mean} should be near zero`);
  assert.ok(rms > 0.10 && rms < 0.30, `rms ${rms} should sit in ~0.18 m band`);
  assert.ok(skew > 0.10, `skew ${skew} should be positive (sharper crests, flatter troughs)`);

  // Analytical gradient matches central finite differences
  const eps = 1e-4;
  for (const [x, z, t] of [[0, 0, 0], [37.5, -42.1, 12.3], [-88.2, 19.4, 54.0]]) {
    const g = gerstnerSeaGradY(x, z, t);
    assert.ok(Math.abs(g.y - gerstnerSeaY(x, z, t)) < 1e-12);
    const fx = (gerstnerSeaY(x + eps, z, t) - gerstnerSeaY(x - eps, z, t)) / (2 * eps);
    const fz = (gerstnerSeaY(x, z + eps, t) - gerstnerSeaY(x, z - eps, t)) / (2 * eps);
    assert.ok(Math.abs(g.gx - fx) < 1e-5, `gx ${g.gx} vs FD ${fx}`);
    assert.ok(Math.abs(g.gz - fz) < 1e-5, `gz ${g.gz} vs FD ${fz}`);
  }

  // GLSL generator includes all 10 components
  const sinMatches = GERSTNER_SEA_GLSL.match(/u = sin\(/g) || [];
  assert.equal(sinMatches.length, 20, '10 in gerstnerSeaY + 10 in gerstnerSeaGradY');
});
