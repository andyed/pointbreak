import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ROUND_TRIP_PARAMS, writeHashParams } from '../web-three/js/url-params.js';

const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../web-three/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../web-three/css/style.css', import.meta.url), 'utf8');

test('screensaver is a shareable state, and off is a bare URL', () => {
  assert.ok(ROUND_TRIP_PARAMS.includes('screensaver'));
  assert.equal(writeHashParams({ screensaver: '0' }), '');
  assert.equal(writeHashParams({ screensaver: '1' }), 'screensaver=1');
});

test('it runs the tour on the wall clock with the night light, and gives everything back', () => {
  const enter = main.slice(main.indexOf('function enterScreensaver'), main.indexOf('function exitScreensaver'));
  assert.match(enter, /applyCam\(CAM_PRESETS\.findIndex\(\(c\) => c\.name === 'Tour'\)\);/);
  assert.match(enter, /setClock\(Date\.now\(\)/);
  assert.match(enter, /clockLive = true;/);
  assert.match(enter, /nightLightOn = true;/);
  // Fullscreen only on request: it needs a gesture.
  assert.match(enter, /if \(fullscreen\) document\.documentElement\.requestFullscreen/);
  const exit = main.slice(main.indexOf('function exitScreensaver'), main.indexOf('function stepScreensaverBreak'));
  assert.match(exit, /nightLightOn = nightLightParam;/);
  assert.match(exit, /applyCam\(Number\.isInteger\(prior\.camIdx\) \? prior\.camIdx : 0\);/);
  // With no clock to go back to, the clock is cleared and the tide it moved is put back.
  assert.match(exit, /clearClock\(\);\s*\n\s*setMonth\(null\);/);
  assert.match(exit, /if \(Number\.isFinite\(prior\.tide\)\) state\.tide = prior\.tide;/);
});

test('left and right step the break; any other key, a click or a tap leaves', () => {
  assert.match(main, /if \(e\.key === 'ArrowLeft' \|\| e\.key === 'ArrowRight'\) stepScreensaverBreak\(e\.key === 'ArrowRight' \? 1 : -1\);\s*\n\s*else exitScreensaver\(\);/);
  // Clicks and taps go through the gesture tracker (tests/saver-gestures.test.js).
  assert.match(main, /else if \(act\.type === 'tap'\) exitScreensaver\(\);/);
  const step = main.slice(main.indexOf('function stepScreensaverBreak'), main.indexOf('// Pointer input while the screensaver runs'));
  assert.match(step, /selectPreset\(keys\[\(i \+ dir \+ keys\.length\) % keys\.length\]\);/);
  assert.match(step, /showBreakToast\(\);/);
});

test('a live clock re-applies itself and is written back as now', () => {
  assert.match(main, /setInterval\(\(\) => \{\s*\n\s*if \(clockLive && activeClock\) setClock\(Date\.now\(\)/);
  assert.match(main, /date: activeClock \? \(clockLive \? 'now' : activeClock\.date\) : null,/);
  // Stepping the clock by hand stops it following the wall.
  assert.match(main, /function stepClock\(hours\) \{\s*\n\s*clockLive = false;/);
});

test('the toast cannot take input or focus, and sits in a corner', () => {
  assert.match(html, /<div id="breakToast" class="break-toast" role="status" aria-live="polite" hidden>/);
  assert.match(css, /\.break-toast \{[^}]*pointer-events: none;/s);
  assert.match(css, /\.break-toast \{[^}]*top: max\(18px/s);
  assert.doesNotMatch(html, /id="breakToast"[^>]*tabindex/);
});
