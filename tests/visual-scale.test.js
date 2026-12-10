import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_VIS, EXAGGERATED_VIS, getVis, setVis, oceanH,
         rayS, breakLine } from '../web-three/js/model-js.js';

test('physical display is the default; exaggeration scales height without moving phase or break line', () => {
  assert.equal(DEFAULT_VIS, 1);
  assert.equal(getVis(), DEFAULT_VIS);
  const P = { T: 14, H0: 1.8, alphaRad: 41 * Math.PI / 180,
    xi: 0.65, sections: 0.15, dF: 0.006, chop: 0.1, aframe: 0 };
  const samples = [-60, 0, 60].flatMap(x =>
    [60, 130, 220].map(z => ({ x, z, height: oceanH(x, z, 42, P),
      phase: rayS(x, z, P), line: breakLine(x, P) })));
  assert.ok(samples.some(s => Math.abs(s.height) > 0.01), 'sample a non-flat wave');
  try {
    setVis(EXAGGERATED_VIS);
    for (const s of samples) {
      assert.ok(Math.abs(oceanH(s.x, s.z, 42, P) - s.height * EXAGGERATED_VIS) < 1e-12);
      assert.equal(rayS(s.x, s.z, P), s.phase);
      assert.equal(breakLine(s.x, P), s.line);
    }
  } finally {
    setVis(DEFAULT_VIS);
  }
});
