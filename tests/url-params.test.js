import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readHashParams, readSceneParams, shouldShowControls, parseSpeedParam, parseFidelityLook,
         writeHashParams, needsReloadForHash, isWaterOnlyEdit, bootOnlyParams,
         parseWrapWidth, wrapWidthSeconds, parseVisualGain } from '../web-three/js/url-params.js';

test('permalink state is read from the hash payload', () => {
  const params = readHashParams('#preset=firstpeak&controls=1&section=1');
  assert.equal(params.get('preset'), 'firstpeak');
  assert.equal(params.get('controls'), '1');
  assert.equal(params.get('section'), '1');
});

test('controls is the authoritative visibility parameter', () => {
  assert.equal(shouldShowControls(readHashParams('#controls=1&hud=0'), { tour: true }), true);
  assert.equal(shouldShowControls(readHashParams('#controls=0&hud=1')), false);
});

test('legacy hud links and Tour defaults remain compatible', () => {
  assert.equal(shouldShowControls(readHashParams('#hud=0')), false);
  assert.equal(shouldShowControls(readHashParams('#hud=1'), { tour: true }), true);
  assert.equal(shouldShowControls(readHashParams('#cam=tour'), { tour: true }), false);
  assert.equal(shouldShowControls(readHashParams('#cam=cliff')), true);
});

test('speed accepts a real zero and clamps finite values', () => {
  assert.equal(parseSpeedParam('0'), 0);
  assert.equal(parseSpeedParam('-2'), 0);
  assert.equal(parseSpeedParam('9'), 4);
  assert.equal(parseSpeedParam('nope', 1.25), 1.25);
});

test('visual-fidelity look names the reversible three-way comparison', () => {
  assert.equal(parseFidelityLook(null), 0);
  assert.equal(parseFidelityLook('current'), 0);
  assert.equal(parseFidelityLook('foam'), 1);
  assert.equal(parseFidelityLook('FULL'), 2);
  assert.equal(parseFidelityLook('unknown'), 0);
});

test('the permalink writer emits only round-trip controls, in table order', () => {
  const hash = writeHashParams({
    tide: '-0.500', preset: 'firstpeak', month: 'december', cam: 'cliff',
    m4: '0', sim: '42', reefamp: '3.2',       // boot-only: must not appear
  });
  assert.equal(hash, 'preset=firstpeak&cam=cliff&month=december&tide=-0.500');
});

test('a default view serialises to a bare URL', () => {
  assert.equal(writeHashParams({
    surfer: '0', section: '0', audio: '0', speed: '1', bed: 'reef',
    preset: 'secondpeak', cam: 'free',
  }), '');
  // and with nothing supplied at all
  assert.equal(writeHashParams({}), '');
});

test('ordinary visits combine live swell with the current predicted tide', () => {
  for (const hash of ['', '#preset=firstpeak&cam=cliff', '#controls=0&q=medium',
                      '#screensaver=1', '#date=now&cam=dive']) {
    const scene = readSceneParams(hash);
    assert.equal(scene.get('day'), 'live', hash);
    assert.equal(scene.get('date'), 'now', hash);
    for (const [key, value] of readHashParams(hash)) assert.equal(scene.get(key), value);
  }
});

test('authored oceans, dates, experiments and captures stay reproducible', () => {
  for (const hash of ['#month=card', '#month=august', '#day=stormy', '#day=live',
                      '#date=2026-01-15T08:00', '#date=now&h0=1.5', '#tide=0',
                      '#essay=1', '#sim=42&cam=drone', '#drift=1', '#speed=0', '#m4=0']) {
    assert.equal(readSceneParams(hash).toString(), readHashParams(hash).toString(), hash);
  }
});

test('the full simulator and right-now links explicitly request live swell and tide', () => {
  const essay = readFileSync(new URL('../docs/figures/index.html', import.meta.url), 'utf8');
  const links = [...essay.matchAll(/href="sim\/web-three\/(#[^"]+)"[^>]*>Open (?:the full simulator|the point as it is right now)/g)];
  assert.equal(links.length, 2);
  for (const [, hash] of links) {
    const params = readHashParams(hash.replaceAll('&amp;', '&'));
    assert.equal(params.get('day'), 'live');
    assert.equal(params.get('date'), 'now');
  }
});

test('any month is a written choice', () => {
  // REPLACES 'January is the default month' (2026-08-16). While a global
  // DEFAULT_MONTH_KEY shipped, january was omitted from links as the default
  // and `month=card` was the explicit escape. That default was reverted — it
  // replaced all seven per-spot card H0s and removed the SHELTER_* calibration
  // input — so the polarity flips: a month is now always a reader's choice and
  // must survive a copied link.
  assert.equal(writeHashParams({ month: 'january' }), 'month=january');
  assert.equal(writeHashParams({ month: 'august', h0: '1.40' }), 'month=august&h0=1.40');
  // A bare view carries no month at all.
  assert.equal(writeHashParams({}), '');
});

test('the writer keeps real zeroes that a truthiness check would drop', () => {
  // speed=0 freezes the sim and h0=0 is a floor value; both are states a
  // reader can reach through the UI and must survive a copied link.
  assert.equal(writeHashParams({ speed: '0', h0: '0.40' }), 'h0=0.40&speed=0');
});

test('round-tripping a written hash reproduces the same values', () => {
  const snap = { preset: 'sharks', cam: 'lineup', month: 'december', tide: '0.250' };
  const back = readHashParams('#' + writeHashParams(snap));
  for (const [k, v] of Object.entries(snap)) assert.equal(back.get(k), v);
});

test('a hand-edited hash reloads only when the boot-only set changes', () => {
  // round-trip-only edits re-apply live, in both directions
  assert.equal(needsReloadForHash('#month=january&cam=cliff', '#month=august'), false);
  assert.equal(needsReloadForHash('#hud=0', ''), false);            // legacy alias
  // adding a boot-only flag
  assert.equal(needsReloadForHash('#month=january&m4=0', '#month=january'), true);
  assert.equal(needsReloadForHash('#sim=42', ''), true);
  assert.equal(needsReloadForHash('#nonsense=1', ''), true);        // unknown: reload beats lying
  // REMOVING one must reload too: m4Enabled was set at boot and the live path
  // never touches it, so the app would keep m4=0 while the URL claims default.
  assert.equal(needsReloadForHash('#month=august', '#month=july&m4=0'), true);
  // carrying the same boot-only flag through a control change does NOT reload
  assert.equal(needsReloadForHash('#month=august&m4=0', '#month=july&m4=0'), false);
  // order and round-trip params must not affect the comparison
  assert.equal(bootOnlyParams('#m4=0&sim=42&cam=cliff'), bootOnlyParams('#sim=42&m4=0&month=july'));
});

// Doc-parity gate: every hash param main.js parses has a CONTROLS.md row, and
// no row documents a param the runtime no longer reads. `controls`/`hud` are
// read through shouldShowControls(); early compile flags use readHashParams().
// Both parser forms are checked, and helper-owned controls stay explicit.
test('CONTROLS.md documents exactly the hash params main.js reads', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const main = read('../web-three/js/main.js');
  const doc = read('../docs/CONTROLS.md');
  const parsed = new Set([...main.matchAll(/\bh\.(?:get|has)\('([a-z0-9]+)'\)/g)].map((m) => m[1]));
  for (const m of main.matchAll(/readHashParams\(\)\.(?:get|has)\('([a-z0-9]+)'\)/g)) parsed.add(m[1]);
  for (const k of ['controls', 'hud', 'q']) parsed.add(k);
  const documented = new Set([...doc.matchAll(/^\| `([a-z0-9]+)` \|/gm)].map((m) => m[1]));
  assert.deepEqual([...parsed].sort(), [...documented].sort());
});

// ---------------------------------------------------------------------------
// The fallback ocean is the site card's (regression, 2026-08-16)
// ---------------------------------------------------------------------------
// A global DEFAULT_MONTH_KEY shipped briefly and replaced all seven per-spot
// card H0s with one climatological value. That is not a size tweak: model-glsl
// SHELTER_* is calibrated by log-linear fit of the card bank's own H0 gradient
// (2.2 m at Sewers to 0.7 m at Private's, r^2 = 0.81), so one global H0 removes
// the calibration input. Measured, it collapsed the peel at the spots furthest
// from it — Sewers alpha 38 -> 5, First Peak 50 -> 1.
//
// It passed a green suite because every headless rig pinned `&month=card`,
// so the whole test surface read the card basis while the app booted January.
// This test is source-shaped on purpose: the invariant lives in a branch that
// no pure unit can reach, and the repo already pins doc-runtime parity the
// same way.
const MAIN_JS = readFileSync(
  new URL('../web-three/js/main.js', import.meta.url), 'utf8');

test('no module-level default month overrides the per-spot card oceans', () => {
  // Comments may DESCRIBE the reverted constant; code must not declare one.
  const code = MAIN_JS.split('\n')
    .filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/DEFAULT_MONTH|MONTH_DEFAULT/.test(code),
    'a default-month constant is back. The fallback ocean must be each spot\'s '
    + 'card H0 — see shared/model-glsl.js SHELTER_*, whose calibration input IS '
    + 'the card H0 gradient. A seasonal default has to SCALE the card values by '
    + "the month's ratio, never replace them.");
});

test('a month is applied only when the hash asks for one', () => {
  const code = MAIN_JS.split('\n')
    .filter((l) => !l.trim().startsWith('//')).join('\n');
  const calls = [...code.matchAll(/setMonth\(([^)]*)\)/g)].map((m) => m[1].trim());
  // Expected: the hash branch, the drawer select, and setMonth's own recursion
  // guard are all fine; what must NOT exist is a bare literal month key.
  const literals = calls.filter((a) => /^['"][a-z]+['"]$/.test(a));
  assert.deepEqual(literals, [],
    `setMonth() is called with a hard-coded month: ${literals.join(', ')}. `
    + 'A month is opt-in via #month=; nothing may apply one on the reader\'s behalf.');
});

test('headless rigs are not pinned to a basis the app does not ship', () => {
  // The pin is what hid the regression. An instrument must measure the default
  // the product actually boots, or a green suite means nothing.
  for (const rig of ['measure_alpha_profile.mjs', 'measure_bspot.mjs']) {
    const src = readFileSync(new URL(`../scripts/${rig}`, import.meta.url), 'utf8');
    const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    assert.ok(!/month=card/.test(code),
      `${rig} pins month=card. That is how the 2026-08-16 default-ocean `
      + 'regression passed a green suite — every rig read the card basis while '
      + 'the app booted January. Measure what ships.');
  }
});

test('wrap ramp width: metres and LAM-fraction forms convert to seconds, default is off', () => {
  const p = (h) => { const q = readHashParams(h); return parseWrapWidth(q.get('wrapw'), q.get('wrapl')); };
  assert.equal(p('#preset=sewers'), null);
  assert.equal(p('#wrapw=0'), null);
  assert.equal(p('#wrapw=nan'), null);
  assert.equal(p('#wrapw=-3'), null);
  assert.deepEqual(p('#wrapw=28'), { metres: 28 });
  assert.deepEqual(p('#wrapl=0.5'), { lam: 0.5 });
  assert.deepEqual(p('#wrapw=28&wrapl=0.5'), { lam: 0.5 });
  // Off -> 0 seconds (the shader's CREST_WRAP_S path).
  assert.equal(wrapWidthSeconds(null, 15, 90), 0);
  assert.equal(wrapWidthSeconds({ metres: 28 }, NaN, 90), 0);
  assert.equal(wrapWidthSeconds({ metres: 28 }, 15, 0), 0);
  // 28 m at c = LAM/T = 6 m/s is 4.667 s; a LAM fraction is the same fraction of T.
  assert.ok(Math.abs(wrapWidthSeconds({ metres: 28 }, 15, 90) - 28 / 6) < 1e-12);
  assert.equal(wrapWidthSeconds({ lam: 0.5 }, 14, 90), 7);
  // The identity arm: the shipped 2.4 s expressed in metres round-trips to the
  // same float32 the shader's CREST_WRAP_S literal holds, for both sweep sites.
  for (const T of [15, 14]) {
    const s = wrapWidthSeconds({ metres: 2.4 * 90 / T }, T, 90);
    assert.equal(Math.fround(s), Math.fround(2.4));
  }
});


test('visual gain defaults to 1 and accepts only finite gains in range', () => {
  for (const value of [null, undefined, '', 'nope', 'Infinity', '0', '-1', '8.1'])
    assert.equal(parseVisualGain(value), 1);
  for (const value of ['0.5', '1', '2.4', '3.2', '8'])
    assert.equal(parseVisualGain(value), Number(value));
});

test('height exaggeration is a shared live choice; default gain is omitted', () => {
  assert.equal(writeHashParams({ vis: '1' }), '');
  for (const gain of ['3.2', '2.4', '0.5']) {
    const hash = writeHashParams({ preset: 'firstpeak', vis: gain });
    assert.equal(readHashParams(hash).get('vis'), gain);
    const base = '#preset=firstpeak&sim=42&riderscale=1';
    assert.equal(needsReloadForHash(base + '&vis=' + gain, base), false);
    assert.equal(needsReloadForHash(base, base + '&vis=' + gain), false);
    assert.equal(bootOnlyParams(base + '&vis=' + gain), bootOnlyParams(base));
  }
});

// Breaking water (docs/BREAKING_WATER_SPEC.md).
test('water keys are view state: a link that only picks a look still opens today\'s ocean', () => {
  const p = readSceneParams('#waterDetail=big-day&waterSpray=0');
  assert.equal(p.get('day'), 'live');
  assert.equal(p.get('date'), 'now');
  assert.equal(readSceneParams('#preset=secondpeak&waterFoam=70').get('day'), 'live');
});

test('editing water keys alone never reloads, whatever else the link carries', () => {
  assert.equal(needsReloadForHash('#waterDetail=natural', ''), false);
  assert.equal(needsReloadForHash('#m4=0&sim=42&waterDetail=big-day&waterSpray=0', '#m4=0&sim=42'), false);
  assert.equal(needsReloadForHash('#sim=42', '#sim=42&waterCrest=80&waterFoam=10'), false);
  assert.equal(bootOnlyParams('#waterDetail=natural&waterCrest=1&waterFoam=2&waterSpray=3'), '');
});

test('water keys are written after the other controls, profile first', () => {
  assert.equal(writeHashParams({ preset: 'sewers', waterSpray: '0', waterDetail: 'big-day', waterCrest: null }),
    'preset=sewers&waterDetail=big-day&waterSpray=0');
  // Original with no differences leaves the URL bare.
  assert.equal(writeHashParams({ waterDetail: null, waterCrest: null, waterFoam: null, waterSpray: null }), '');
});

test('water-only navigation preserves the current shot, including Back and removal', () => {
  const base = '#preset=jacks&day=big&sim=42&q=high';
  const a = base + '&waterDetail=natural';
  const b = base + '&waterDetail=big-day&waterSpray=0&waterCrest=95&waterFoam=50';
  for (const [to, from] of [[b, a], [a, b], [base, b], [b, base]]) {
    assert.equal(isWaterOnlyEdit(to, from), true);
  }
  assert.equal(isWaterOnlyEdit(b + '&cam=cliff', a), false);
  assert.equal(isWaterOnlyEdit(b.replace('42', '43'), a), false);
  assert.equal(isWaterOnlyEdit(b.replace('big&', 'small&'), a), false);
});
