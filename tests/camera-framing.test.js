import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { coverScale, pointInRing, blockedByRings, clearStation,
         COVER_REF_DRAWN_M, COVER_SCALE_MIN, COVER_SCALE_MAX } from '../web-three/js/camera-framing.js';

test('the close-up scales with the drawn wave and is unchanged at the wave it was framed for', () => {
  assert.ok(Math.abs(COVER_REF_DRAWN_M - 4.8) < 1e-9);
  assert.equal(coverScale(1.5, 3.2), 1);                    // Second Peak card, exaggerated: as authored
  assert.ok(Math.abs(coverScale(1.5, 1) - 1 / 3.2) < 1e-12);  // the same card at physical scale
  assert.equal(coverScale(0.585, 1), COVER_SCALE_MIN);      // August at physical scale: clamped
  assert.equal(coverScale(3.0, 3.2), COVER_SCALE_MAX);
  assert.equal(coverScale(NaN, NaN), Math.max(COVER_SCALE_MIN, 1.5 / COVER_REF_DRAWN_M));
});

const SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]];
const BOX = [[0, 0, 10, 10]];

test('point in ring, and a margin around it', () => {
  assert.equal(pointInRing(SQUARE, 5, 5), true);
  assert.equal(pointInRing(SQUARE, 12, 5), false);
  assert.equal(blockedByRings([SQUARE], BOX, 12, 5, 0), false);
  assert.equal(blockedByRings([SQUARE], BOX, 12, 5, 3), true);    // within 3 m of the wall
  assert.equal(blockedByRings([SQUARE], BOX, 14, 5, 3), false);
});

// A cliff top from z = -20 (the edge) landward; beach below it.
const cliff = (x, z) => (z >= -20 ? 12 : 0.5);

test('a station with open ground to seaward does not move', () => {
  const blocked = (x, z) => blockedByRings([SQUARE], BOX, x, z, 3);
  assert.deepEqual(clearStation(50, 50, 12, { blocked, ground: cliff }), { x: 50, z: 50, elev: 12, moved: false });
});

test('a station inside a house goes to the cliff edge', () => {
  const blocked = (x, z) => blockedByRings([SQUARE], BOX, x, z, 3);
  const st = clearStation(5, 5, 12, { blocked, ground: cliff });
  assert.equal(st.moved, true);
  assert.equal(blocked(st.x, st.z), false);
  assert.equal(st.x, 5);
  assert.equal(st.z, -18);                 // 2 m in from the drop at z = -20
  assert.equal(cliff(st.x, st.z), 12, 'still on the cliff top');
});

test('a clear station with a house between it and the sea also goes to the edge', () => {
  const blocked = (x, z) => blockedByRings([SQUARE], BOX, x, z, 3);
  // Standing landward of the house: not inside it, but looking at its back wall.
  assert.equal(blocked(5, 20), false);
  const st = clearStation(5, 20, 12, { blocked, ground: cliff });
  assert.equal(st.moved, true);
  assert.equal(st.z, -18);
});

test('a house on the edge sends the camera alongshore to the nearest clear edge', () => {
  const onEdge = [[0, -20], [10, -20], [10, -10], [0, -10]];
  const blocked = (x, z) => blockedByRings([onEdge], [[0, -20, 10, -10]], x, z, 3);
  const st = clearStation(5, 0, 12, { blocked, ground: cliff });
  assert.equal(st.moved, true);
  assert.equal(blocked(st.x, st.z), false);
  assert.ok(Math.abs(st.x - 5) >= 8 && Math.abs(st.x - 5) <= 12, `x ${st.x}`);
  assert.equal(st.z, -18);
});

test('with nowhere clear it stays put instead of throwing', () => {
  const st = clearStation(5, 5, 12, { blocked: () => true, ground: cliff, reach: 12 });
  assert.deepEqual(st, { x: 5, z: 5, elev: 12, moved: false });
});

test('the page uses both', () => {
  const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /buildingsLayer\.blocked\(cx, cz, CLIFF_CLEARANCE_M\)/);
  assert.match(main, /coverScale\(state\.H0, getVis\(\)\)/);
  // The reference numbers stay pinned for scripts/measure_size_headroom.mjs.
  assert.match(main, /const COVER_STANDOFF_M = 16;/);
  assert.match(main, /const COVER_EYE_M = 2\.4;/);
});
