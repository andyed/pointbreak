// The Breaking water settings contract (docs/BREAKING_WATER_SPEC.md, v1).
// The link and storage cases live in fixtures/water-detail-cases.json so El
// Niño Surfer can run the identical file against its own local resolver.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  WATER_PROFILES, WATER_CHANNELS, ORIGINAL_INTENT,
  parseWaterPercent, waterIntentFromParams, waterIntentFromStored, resolveWaterIntent,
  isOriginalWater, waterIntentLabel, selectWaterProfile, setWaterChannel,
  waterIntentToParams, waterCalibrationFor, effectiveWaterStrengths,
} from '../web-three/js/water-detail.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/water-detail-cases.json', import.meta.url)));
const triple = (r) => WATER_CHANNELS.map((ch) => r[ch]);

test('the profile table matches the shared fixture', () => {
  assert.deepEqual(Object.keys(WATER_PROFILES), Object.keys(cases.profiles));
  for (const [id, want] of Object.entries(cases.profiles)) assert.deepEqual(triple(WATER_PROFILES[id]), want, id);
});

test('links resolve to the requested percentages', () => {
  for (const c of cases.links) {
    const intent = waterIntentFromParams(new URLSearchParams(c.link));
    if (c.requested === null) { assert.equal(intent, null, `${c.link}: ${c.why}`); continue; }
    assert.ok(intent, `${c.link}: ${c.why}`);
    assert.deepEqual(triple(resolveWaterIntent(intent)), c.requested, `${c.link}: ${c.why}`);
    assert.equal(intent.profile, c.profile, c.link);
    assert.deepEqual(intent.overrides, c.overrides, c.link);
    assert.equal(waterIntentLabel(intent), c.label, c.link);
  }
});

test('saved preferences resolve, and an unsupported version is ignored whole', () => {
  for (const c of cases.stored) {
    const intent = waterIntentFromStored(c.stored);
    if (c.requested === null) { assert.equal(intent, null, c.why); continue; }
    assert.deepEqual(triple(resolveWaterIntent(intent)), c.requested, c.why);
  }
});

test('an intent survives a round trip through its own link', () => {
  for (const c of cases.links.filter((x) => x.requested !== null)) {
    const intent = waterIntentFromParams(new URLSearchParams(c.link));
    const out = new URLSearchParams();
    for (const [k, v] of Object.entries(waterIntentToParams(intent, { explicitProfile: true }))) if (v !== null) out.set(k, v);
    assert.deepEqual(waterIntentFromParams(out), intent, c.link);
  }
});

test('Original writes no keys unless the product asks for an explicit base', () => {
  assert.ok(Object.values(waterIntentToParams(ORIGINAL_INTENT)).every((v) => v === null));
  assert.equal(waterIntentToParams(ORIGINAL_INTENT, { explicitProfile: true }).waterDetail, 'original');
  // An override on Original needs no profile key: the link resolves from Original anyway.
  assert.deepEqual(waterIntentToParams(setWaterChannel(ORIGINAL_INTENT, 'foam', 70)),
    { waterDetail: null, waterCrest: null, waterFoam: '70', waterSpray: null });
});

test('percent parsing: explicit zero is a value, junk is not', () => {
  assert.equal(parseWaterPercent('0'), 0);
  assert.equal(parseWaterPercent(0), 0);
  assert.equal(parseWaterPercent(' 12.5 '), 13);
  assert.equal(parseWaterPercent('1e1'), 10);
  assert.ok(Object.is(parseWaterPercent('-0.2'), 0), 'no negative zero');
  for (const junk of ['', ' ', 'bad', '0x10', 'Infinity', 'NaN', '12px', null, undefined, NaN, Infinity, true, [], {}]) {
    assert.equal(parseWaterPercent(junk), null, String(junk));
  }
});

test('editing: a channel edit shows Custom and keeps the base; a profile clears overrides', () => {
  let intent = selectWaterProfile('big-day');
  assert.equal(waterIntentLabel(intent), 'Big Day');
  intent = setWaterChannel(intent, 'spray', 0);
  assert.deepEqual(intent, { version: 1, profile: 'big-day', overrides: { spray: 0 } });
  assert.equal(waterIntentLabel(intent), 'Custom');
  assert.deepEqual(triple(resolveWaterIntent(intent)), [85, 90, 0]);
  // Dragging a channel back onto the profile's own value is the profile again.
  assert.equal(waterIntentLabel(setWaterChannel(intent, 'spray', 65)), 'Big Day');
  // An unusable edit or an unknown channel changes nothing.
  assert.deepEqual(setWaterChannel(intent, 'spray', 'bad'), intent);
  assert.deepEqual(setWaterChannel(intent, 'bubbles', 50), intent);
  assert.deepEqual(selectWaterProfile('natural').overrides, {});
  assert.equal(selectWaterProfile('huge').profile, 'original');
});

test('three resolved zeros are Original whatever the profile is called', () => {
  assert.equal(isOriginalWater(resolveWaterIntent(ORIGINAL_INTENT)), true);
  const zeroed = ['crest', 'foam', 'spray'].reduce((i, ch) => setWaterChannel(i, ch, 0), selectWaterProfile('big-day'));
  assert.equal(isOriginalWater(resolveWaterIntent(zeroed)), true);
  assert.equal(isOriginalWater(resolveWaterIntent(setWaterChannel(ORIGINAL_INTENT, 'foam', 1))), false);
  assert.equal(isOriginalWater(undefined), true);
});

test('calibration: break overrides are sparse and bad maxima are rejected', () => {
  const product = { crest: 0.12, foam: 0.2, spray: 4 };
  const byBreak = { sewers: { spray: 6 }, hook: { crest: -1, foam: NaN, spray: Infinity } };
  assert.deepEqual(waterCalibrationFor(product, byBreak, 'sewers'), { crest: 0.12, foam: 0.2, spray: 6 });
  assert.deepEqual(waterCalibrationFor(product, byBreak, 'hook'), product, 'bad rows fall back to the product');
  assert.deepEqual(waterCalibrationFor(product, byBreak, 'jacks'), product);
  assert.deepEqual(waterCalibrationFor({ crest: -1 }, {}, null), { crest: 0, foam: 0, spray: 0 });
  // A break ID that collides with an Object.prototype name must not find one.
  assert.deepEqual(waterCalibrationFor(product, byBreak, 'constructor'), product);
});

test('effective strength: fraction of the reviewed maximum, device budget last', () => {
  const max = { crest: 0.2, foam: 0.4, spray: 10 };
  const req = { crest: 50, foam: 100, spray: 0 };
  assert.deepEqual(effectiveWaterStrengths(req, max), { crest: 0.1, foam: 0.4, spray: 0 });
  assert.deepEqual(effectiveWaterStrengths(req, max, { foam: 0.5, crest: 7, spray: NaN }), { crest: 0.1, foam: 0.2, spray: 0 });
  // The budget scales what is drawn and leaves the request untouched.
  assert.deepEqual(req, { crest: 50, foam: 100, spray: 0 });
  for (const v of Object.values(effectiveWaterStrengths({ crest: 'bad' }, { crest: NaN, foam: -3 }))) assert.equal(v, 0);
});
