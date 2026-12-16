import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import {
  crestWarpState, wavePhaseAt, rayPhase, rayS, setEnv, setEnvAt,
  oceanH, SET_DEPTH, SET_ANCHOR_S, LAM,
} from '../web-three/js/model-js.js';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') {
      return { url: new URL('../web-three/vendor/three.module.js', import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const bed = await import('../web-three/js/bed.js');
const { applyBed, bedReefAnomalyAt, EMPTY_BED } = bed;

const modelSrc = readFileSync(new URL('../shared/model-glsl.js', import.meta.url), 'utf8');
const shadersSrc = readFileSync(new URL('../web-three/js/shaders.js', import.meta.url), 'utf8');
const foamSrc = readFileSync(new URL('../web-three/js/foam-field.js', import.meta.url), 'utf8');
const mainSrc = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');

const P_BASE = {
  T: 14, H0: 1.6, alphaRad: 0.4, xi: 0.85, sections: 0.15, dF: 0.006,
  chop: 0.25, aframe: 0, geoMix: 1, contourX2: 1 / 5000, contourX3: 0,
  stageStart: -110, stageEnd: 290, setAnchor: 1, setDepth: SET_DEPTH, setRef: 0, setRefPhase: 0,
};

test('directional crest irregularity is wired across GLSL/JS/foam-field and reversible via #warp=0', () => {
  assert.match(modelSrc, /uniform float u_crestWarp;/);
  assert.match(modelSrc, /uniform float u_setRefPhase;/);
  assert.match(modelSrc, /float reefPhaseBend\(vec2 xz\)/);
  assert.match(modelSrc, /void crestWarpState\(vec2 xz, float t, out float phaseDelta, out float ampScale\)/);
  assert.match(modelSrc, /float wavePhaseAt\(vec2 xz, float t\)/);
  assert.match(modelSrc, /float groupRatioAt\(vec2 xz\)/);
  assert.match(modelSrc, /float setPhaseAt\(vec2 xz, float t\)/);
  assert.match(modelSrc, /float setEnvAt\(vec2 xz, float t\)/);
  assert.match(shadersSrc, /wavePhaseAt\(xz0/);
  assert.match(shadersSrc, /setEnvAt\(sourceXZ, t\)/);
  assert.match(foamSrc, /wavePhaseAt\(xz, t\)/);
  assert.match(foamSrc, /setEnvAt\(xz, t\)/);
  assert.match(foamSrc, /g\('u_crestWarp'/);
  assert.match(mainSrc, /u_crestWarp:\s*\{\s*value:\s*1\s*\}/);
  assert.match(mainSrc, /h\.get\('warp'\)\s*===\s*'0'/);
});

test('crestWarpState conserves RMS energy, modulates peak-and-saddle bowls smoothly, and stays non-inverting', () => {
  // Default / warp=0 is exact identity
  const offP = { ...P_BASE, crestWarp: 0 };
  assert.deepEqual(crestWarpState(25, -40, 42, offP), { phaseDelta: 0, ampScale: 1 });
  assert.equal(wavePhaseAt(25, -40, 42, offP), rayPhase(25, -40, offP));
  assert.deepEqual(crestWarpState(NaN, Infinity, -5, { ...P_BASE, crestWarp: 1 }), { phaseDelta: 0, ampScale: 1 });

  const onP = { ...P_BASE, crestWarp: 1 };
  let sumSq = 0, minAmp = Infinity, maxAmp = -Infinity, maxAbsPhi = 0, maxDPhiDz = 0, n = 0;
  for (let t = 0; t < 36; t += 7.2) {
    for (let x = -220; x <= 220; x += 20) {
      for (let z = -180; z <= 60; z += 15) {
        const s = crestWarpState(x, z, t, onP);
        assert.ok(Number.isFinite(s.phaseDelta) && Number.isFinite(s.ampScale));
        sumSq += s.ampScale * s.ampScale;
        if (s.ampScale < minAmp) minAmp = s.ampScale;
        if (s.ampScale > maxAmp) maxAmp = s.ampScale;
        maxAbsPhi = Math.max(maxAbsPhi, Math.abs(s.phaseDelta));
        const sp = crestWarpState(x, z + 0.5, t, onP);
        const sm = crestWarpState(x, z - 0.5, t, onP);
        maxDPhiDz = Math.max(maxDPhiDz, Math.abs(sp.phaseDelta - sm.phaseDelta));
        n++;
      }
    }
  }
  const meanSq = sumSq / n;
  assert.ok(Math.abs(meanSq - 1.0) < 0.04, `mean RMS^2 ${meanSq.toFixed(4)} must conserve wave energy`);
  assert.ok(minAmp <= 0.75 && maxAmp > 1.20, `amp range [${minAmp.toFixed(3)}, ${maxAmp.toFixed(3)}] should create bowls and saddles`);
  assert.ok(maxAbsPhi > 0.25 && maxAbsPhi < 0.65, `phaseDelta bound ${maxAbsPhi.toFixed(3)} rad`);
  const kSurfMin = 2 * Math.PI / LAM;
  assert.ok(maxDPhiDz < 0.2 * kSurfMin, `dPhi/dz ${maxDPhiDz.toFixed(4)} must stay small vs k=${kSurfMin.toFixed(4)}`);

  // oceanH honors crestWarp=0 invariance cleanly
  assert.equal(oceanH(15, -35, 42, offP), oceanH(15, -35, 42, P_BASE));
});

test('2D bathymetric reef-finger anomaly populates u_bed.b, vanishes in plane mode, and preserves empty sentinel', () => {
  const mkUniforms = () => ({
    u_bed: { value: null },
    u_depthMix: { value: 0 },
    u_bedRect: { value: { set() {} } },
    u_bedSize: { value: { set() {} } },
    u_bedElev: { value: { set() {} } },
    u_waterLevel: { value: 0 },
    u_bedShape: { value: 0 },
    u_bedPlane: { value: { set() {} } },
  });
  for (const spot of ['Sewer Peak', 'First Peak', 'Second Peak', 'The Hook']) {
    const u = mkUniforms();
    assert.equal(applyBed(u, spot, 0, 0), true);
    const data = u.u_bed.value.image.data;
    let nonNeutralB = 0;
    let maxAnom = -Infinity, minAnom = Infinity;
    for (let i = 0; i < data.length; i += 4) {
      assert.equal(data[i + 3], 255);
      if (data[i + 2] !== 128) nonNeutralB++;
    }
    for (let x = -140; x <= 140; x += 20) {
      const a = bedReefAnomalyAt(spot, x, -40, 0);
      assert.ok(Number.isFinite(a) && Math.abs(a) <= 6.0);
      maxAnom = Math.max(maxAnom, a);
      minAnom = Math.min(minAnom, a);
    }
    assert.ok(nonNeutralB > 200, `${spot} u_bed.b must encode 2D reef anomaly`);
    assert.ok(maxAnom - minAnom > 0.35, `${spot} 2D reef anomaly span ${minAnom.toFixed(2)}..${maxAnom.toFixed(2)} too flat`);
    assert.equal(bedReefAnomalyAt(spot, 0, -40, 1), 0, `${spot} plane mode must return 0 anomaly`);
  }
  assert.equal(EMPTY_BED.image.data[2], 0, 'EMPTY_BED sentinel leaves B = 0');
  assert.equal(bedReefAnomalyAt(null, 0, -40, 0), 0);
});

test('finite-depth setEnvAt preserves anchor at SET_ANCHOR_S and slows shallow surf travel relative to deep cg0', () => {
  const P = {
    ...P_BASE,
    setRefPhase: 10.0,
    phaseFn: (_x, z) => 10.0 + (z + 60) * 0.12,   // break line anchored at z=-60 (phase=10.0)
    depthFn: (_x, z) => z >= -60 ? 2.2 : 18.0,
  };
  assert.ok(Math.abs(setEnvAt(0, -60, SET_ANCHOR_S, P) - 1.0) < 1e-12, 'set peaks at anchor at SET_ANCHOR_S');
  // At fixed shallow step (+30 m shoreward of break line), finite-depth n(kh)~0.93 produces larger
  // travel lag (closer to crest lag 3.6/w) than deep cg0 (~11 m/s).
  const Pleg = { ...P, cgLegacy: false, phaseFn: null, depthFn: null, setRef: rayPhase(0, -60, P_BASE) };
  // Check finite-depth setPhase delay dTauG in shallow water vs deep water
  const w = 2 * Math.PI / P.T;
  const dPhi = P.phaseFn(0, -20) - P.phaseFn(0, -60); // 4.8 rad (~10.7 s phase travel across 40 m)
  // Peak occurs when t = SET_ANCHOR_S + tauG_offset; evaluate near peak in shallow zone (-20 m)
  const expectedDeepLag = 40 / (9.81 * P.T / (4 * Math.PI)); // ~3.66 s
  const expectedPhaseLag = dPhi / w;                          // ~10.7 s
  let bestT = SET_ANCHOR_S, bestEnv = -1;
  for (let t = SET_ANCHOR_S; t <= SET_ANCHOR_S + 16; t += 0.05) {
    const e = setEnvAt(0, -20, t, P);
    if (e > bestEnv) { bestEnv = e; bestT = t; }
  }
  const actualLag = bestT - SET_ANCHOR_S;
  assert.ok(actualLag > expectedPhaseLag * 0.95 && actualLag > expectedDeepLag * 2.2,
    `shallow set lag ${actualLag.toFixed(2)} s must slow with crests (~${expectedPhaseLag.toFixed(2)} s), not rush at cg0 (${expectedDeepLag.toFixed(2)} s)`);
  // cgLegacy reverts to setEnv(rayS)
  const Pcg0 = { ...P, cgLegacy: true };
  assert.ok(Math.abs(setEnvAt(10, -20, 42, Pcg0) - setEnv(rayS(10, -20, Pcg0), 42, Pcg0)) < 1e-9);
});
