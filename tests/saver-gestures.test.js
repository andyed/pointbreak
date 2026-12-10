import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createGestureTracker, SWIPE_MIN_PX, TAP_MAX_PX, TAP_MAX_MS } from '../web-three/js/saver-gestures.js';

test('a quick touch that stays put is a tap', () => {
  const g = createGestureTracker();
  g.down(1, 100, 100, 0);
  assert.deepEqual(g.up(1, 103, 101, 120), { type: 'tap' });
});

test('a long press and a slow drag are nothing', () => {
  const g = createGestureTracker();
  g.down(1, 100, 100, 0);
  assert.equal(g.up(1, 100, 100, TAP_MAX_MS + 1), null);
  g.down(2, 100, 100, 0);
  g.move(2, 100, 160);
  assert.equal(g.up(2, 100, 160, 300), null);      // vertical drag
});

test('a finger that wandered off and came back did not tap', () => {
  const g = createGestureTracker();
  g.down(1, 100, 100, 0);
  g.move(1, 100 + TAP_MAX_PX + 20, 100);
  assert.equal(g.up(1, 101, 100, 200), null);
});

test('a sideways swipe steps: left is next, right is previous', () => {
  const g = createGestureTracker();
  g.down(1, 300, 200, 0);
  g.move(1, 200, 205);
  assert.deepEqual(g.up(1, 300 - SWIPE_MIN_PX - 10, 208, 250), { type: 'swipe', dir: 1 });
  g.down(2, 100, 200, 0);
  assert.deepEqual(g.up(2, 100 + SWIPE_MIN_PX + 10, 190, 250), { type: 'swipe', dir: -1 });
});

test('a diagonal or a slow swipe does not step', () => {
  const g = createGestureTracker();
  g.down(1, 300, 200, 0);
  assert.equal(g.up(1, 200, 300, 250), null);       // as much down as across
  g.down(2, 300, 200, 0);
  assert.equal(g.up(2, 200, 200, 2000), null);      // too slow
});

test('two fingers moving apart zoom in, together zoom out', () => {
  const g = createGestureTracker();
  g.down(1, 100, 100, 0);
  g.down(2, 200, 100, 10);
  const out = g.move(2, 300, 100);                  // spread 100 -> 200
  assert.equal(out.type, 'pinch');
  assert.ok(Math.abs(out.factor - 2) < 1e-9);
  const back = g.move(2, 200, 100);                 // 200 -> 100
  assert.ok(Math.abs(back.factor - 0.5) < 1e-9);
});

test('nothing in a pinch is a tap or a swipe, even after one finger lifts', () => {
  const g = createGestureTracker();
  g.down(1, 100, 100, 0);
  g.down(2, 200, 100, 10);
  g.move(2, 260, 100);
  assert.equal(g.up(2, 260, 100, 200), null);
  assert.equal(g.up(1, 100, 100, 220), null);       // the first finger never moved, and still no tap
  // The next gesture starts clean.
  g.down(3, 50, 50, 1000);
  assert.deepEqual(g.up(3, 50, 50, 1080), { type: 'tap' });
});

test('a cancelled touch leaves no state behind', () => {
  const g = createGestureTracker();
  g.down(1, 100, 100, 0);
  g.down(2, 200, 100, 10);
  g.cancel(1); g.cancel(2);
  assert.equal(g.active, 0);
  g.down(3, 50, 50, 1000);
  assert.deepEqual(g.up(3, 51, 50, 1090), { type: 'tap' });
});

test('the page routes gestures through the tracker and blocks the browser\'s own', () => {
  const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /createGestureTracker\(\)/);
  assert.match(main, /if \(act\.type === 'swipe'\) stepScreensaverBreak\(act\.dir\);/);
  assert.match(main, /else if \(act\.type === 'tap'\) exitScreensaver\(\);/);
  const css = readFileSync(new URL('../web-three/css/style.css', import.meta.url), 'utf8');
  assert.match(css, /body\.screensaver[^}]*touch-action: none;/s);
});
