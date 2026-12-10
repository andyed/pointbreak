import test from 'node:test';
import assert from 'node:assert/strict';
import { derivedOceanForcing, shoalingKs, deshoalH0, SC116_SITE_DEPTH_M } from '../web-three/js/forcing.js';
import { MONTHLY_OCEAN } from '../data/climatology/pp_monthly_ocean.js';
import { PRESETS } from '../shared/params.js';
import { applyOcean } from '../shared/cdip.js';

test('the default derived forcing preserves live Hs and every legacy monthly H0', () => {
  assert.equal(derivedOceanForcing(1.234, 16).H0, 1.234);
  for (const m of MONTHLY_OCEAN) {
    for (const card of Object.values(PRESETS)) {
      const f = derivedOceanForcing(m.hsP75, card.T, { legacyH0: m.H0 });
      assert.equal(f.H0, m.H0);
      assert.equal(f.corrected, false);
    }
  }
});

test('corrected monthly forcing reproduces site Hs at each card period', () => {
  for (const m of MONTHLY_OCEAN) for (const card of Object.values(PRESETS)) {
    const f = derivedOceanForcing(m.hsP75, card.T, { enabled: true, legacyH0: m.H0 });
    assert.ok(Math.abs(f.H0 * shoalingKs(card.T, SC116_SITE_DEPTH_M) - m.hsP75) < 1e-12);
    assert.equal(f.T, card.T);
    assert.equal(f.hsSite, m.hsP75);
  }
  const m = MONTHLY_OCEAN[0];
  assert.notEqual(derivedOceanForcing(m.hsP75, 14, { enabled: true }).H0,
    derivedOceanForcing(m.hsP75, 15, { enabled: true }).H0);
});

test('live conversion uses the renderer-accepted period, including its bounds', () => {
  for (const tp of [6, 8, 12, 16.67, 18, 22]) {
    const state = {};
    const o = { hs: 1.234, tp, dp: 201 };
    applyOcean(state, o);
    const f = derivedOceanForcing(o.hs, state.T, { enabled: true });
    assert.equal(f.T, Math.min(18, Math.max(8, tp)));
    assert.ok(Math.abs(f.H0 * f.Ks - o.hs) < 1e-12);
  }
});

test('conversion leaves the physical request unclamped for honest downstream limits', () => {
  const tiny = derivedOceanForcing(0.1, 17, { enabled: true });
  assert.ok(tiny.H0 < 0.4);
  const large = derivedOceanForcing(5, 17, { enabled: true });
  assert.ok(large.H0 > 3);
  // Intermediate-depth Ks can be below one: correction is not a universal shrink.
  assert.ok(derivedOceanForcing(1, 8, { enabled: true }).H0 > 1);
});

test('invalid observations and reference depths cannot seed a NaN forcing', () => {
  for (const hs of [NaN, Infinity, -1]) assert.equal(derivedOceanForcing(hs, 14), null);
  for (const T of [NaN, Infinity, 0, -1]) assert.equal(derivedOceanForcing(1, T), null);
  for (const h of [NaN, Infinity, 0, -1]) assert.equal(deshoalH0(1, 14, h), null);
});
