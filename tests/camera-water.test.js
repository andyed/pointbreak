import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeCameraWater, stripHeight, CAMERA_WATER } from '../web-three/js/camera-water.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const drawn = (z, t) => 1.5 * Math.cos(0.16 * z - 0.8 * t);
const N = 16, STEP = 0.04;

// A GPU that answers `late` frames after it was asked.
function lateQuery(late = 4, change = {}) {
  let flight = null, have = null;
  const q = { asked: 0, on: true, latest: () => (q.on ? have : null),
    frame() { if (flight && --flight.wait <= 0) { have = flight.strip; flight = null; } },
    ask(x, z, time, key) {
      if (!flight) q.asked++;
      flight ??= { wait: late, strip: { x, z, time, key, step: STEP, land: false,
        y: Array.from({ length: N }, (_, i) => drawn(z, time + i * STEP)), off: Array(N).fill(0), ...change } };
    } };
  return q;
}
const run = (water, q, from, frames, { z = 20, key = 'a', y = 0 } = {}) => {
  const out = [];
  for (let i = 0; i < frames; i++) {
    const t = from + i / 60;
    q.frame();
    water.heightAt(0, y, z + 7, t, key);   // the eye passes through other places in a frame
    out.push([t, water.heightAt(0, y, z, t, key)]);
    water.update(0, y, z, t, key, t * 1000);
  }
  return out;
};

test('late readings still give the drawn height for the current moment', () => {
  const q = lateQuery();
  const out = run(makeCameraWater(q, () => 0), q, 0, 600).slice(60);
  const worst = Math.max(...out.map(([t, h]) => Math.abs(h - drawn(20, t))));
  assert.ok(worst < 0.002, `off by ${worst.toFixed(4)} m`);
  assert.ok(q.asked < 60, `${q.asked} readings in 10 s`);
});

test('the eye is never jolted when the first reading lands or readings stop', () => {
  const q = lateQuery(), water = makeCameraWater(q, () => -1);
  const rows = run(water, q, 0, 120); q.on = false; rows.push(...run(water, q, 2, 120));
  for (let i = 1; i < rows.length; i++) assert.ok(Math.abs(rows[i][1] - rows[i - 1][1]) < 0.15, `step at ${i}`);
  assert.equal(rows.at(-1)[1], -1, 'back on the CPU height');
});

test('a jump in time, place or configuration starts again from the CPU height', () => {
  const q = lateQuery(), water = makeCameraWater(q, () => 7);
  const settle = (t, o) => { run(water, q, t, 60, { y: 7, ...o }); assert.equal(water.gpuShare(), 1); };
  settle(0);
  assert.equal(water.heightAt(0, 7, 20, 1, 'b'), 7);
  settle(1, { key: 'b' });
  assert.equal(water.heightAt(0, 7, 20, 90, 'b'), 7);
  settle(90, { key: 'b' });
  assert.equal(water.heightAt(0, 7, 220, 91, 'b'), 7);
});

test('a high eye asks nothing; land and unsolved readings are refused', () => {
  const q = lateQuery();
  run(makeCameraWater(q, () => 0), q, 0, 10, { y: 60 });
  assert.equal(q.asked, 0);
  for (const bad of [{ land: true }, { off: Array(N).fill(3) }, { y: Array(N).fill(NaN) }]) {
    const b = lateQuery(1, bad);
    for (const [, h] of run(makeCameraWater(b, () => 2), b, 0, 60)) assert.equal(h, 2);
  }
  assert.equal(stripHeight(null, 0, 0, 0, 'a'), null);
  assert.ok(CAMERA_WATER.nearM > 2);
});

test('every camera height in main.js goes through it, and it reads the shipped surface', () => {
  const main = read('../web-three/js/main.js'), query = read('../web-three/js/camera-query.js');
  assert.doesNotMatch(main, /oceanHJS\(camera\.position/, 'a camera reads the CPU twin directly');
  assert.ok((main.match(/cameraWaterY\(\)/g) ?? []).length >= 5);
  assert.match(query, /\$\{SURFACE_PRELUDE\}\\n\$\{SURFACE_GLSL\}/);
  assert.match(query, /readRenderTargetPixelsAsync/);
});
