import test from 'node:test';
import assert from 'node:assert/strict';
import { foamLook } from '../web-three/js/foam-rolls.js';
import { resolveWaterIntent } from '../web-three/js/water-detail.js';

test('foam depth is independently enabled and follows bank changes', () => {
  const request = Object.freeze(resolveWaterIntent({ profile: 'big-day' }));
  const rolling = foamLook('jacks', request);
  const carving = foamLook('firstpeak', request);
  assert.ok(carving.width > rolling.width);
  assert.ok(carving.foam > rolling.foam);
  assert.equal(rolling.foam, .075 * .90);
  assert.deepEqual(rolling, foamLook(null, request));
  assert.deepEqual(rolling, foamLook('privates', request));
  assert.deepEqual(carving, foamLook('secondpeak', request));
  assert.equal(foamLook('jacks', { crest: 100, spray: 100 }).foam, 0);
  assert.equal(foamLook('sewers', { foam: 100 }).foam, .09);
  assert.equal(foamLook('thehook', { ...request, foam: 0 }).foam, 0);
});
