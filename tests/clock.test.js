import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { tideAt, clampTide, monthKeyAt, parseClock, formatClock, sunAt, clockState,
         TIDE_OMITTED, SITE, AUTHORED_SUN_STAGE, SUN_LIGHT_FLOOR_DEG, sunStageDir, sunVisibility,
         nightLightAmount, litDirection } from '../web-three/js/clock.js';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';
import { TIDE_DATUMS_M } from '../data/tide/monterey_9413450.js';
// bed.js exports TIDE_RANGE from this same table but imports three, which
// node tests do not load; read the band from its source.
import { PP_DEPTH_DATA } from '../data/model/pp_depth_patches.js';
const TIDE_RANGE = PP_DEPTH_DATA.tideRangeM;
import { getMonthlyOcean } from '../data/climatology/pp_monthly_ocean.js';

const NOAA = JSON.parse(readFileSync(new URL('./fixtures/noaa_9413450_predictions.json', import.meta.url), 'utf8'));
const utc = (s) => Date.parse(s.replace(' ', 'T') + ':00Z');

// THE GATE. The harmonic sum must reproduce NOAA's own published predictions
// for the same station before any tide it gives is drawn. Four days across
// three years and both solstice halves, hourly, GMT, datum MSL.
test('tide reproduces NOAA 9413450 predictions on four days', () => {
  let n = 0, sq = 0, worst = 0;
  for (const rows of Object.values(NOAA.days)) {
    for (const [t, v] of rows) {
      const err = tideAt(utc(t)) - v;
      sq += err * err; n += 1;
      worst = Math.max(worst, Math.abs(err));
    }
  }
  const rms = Math.sqrt(sq / n);
  assert.equal(n, 192);
  assert.ok(rms < 0.03, `rms ${rms.toFixed(4)} m`);
  assert.ok(worst < 0.07, `worst ${worst.toFixed(4)} m`);
});

test('the omitted constituents are small and named', () => {
  const total = TIDE_OMITTED.reduce((a, c) => a + c.amp, 0);
  assert.ok(total < 0.05, `omitted amplitude ${total.toFixed(3)} m: ${TIDE_OMITTED.map((c) => c.name).join(' ')}`);
});

test('the station datums are the model tide band', () => {
  assert.deepEqual([TIDE_DATUMS_M.MLLW, TIDE_DATUMS_M.MHHW], [TIDE_RANGE[0], TIDE_RANGE[1]]);
});

test('a tide outside the band is clamped and says so', () => {
  assert.deepEqual(clampTide(-1.2, TIDE_RANGE), { predicted: -1.2, drawn: TIDE_RANGE[0], clamped: true });
  assert.equal(clampTide(0.1, TIDE_RANGE).clamped, false);
});

test('bare dates are Pacific noon; wall times follow daylight saving', () => {
  assert.equal(parseClock('2026-08-15'), Date.parse('2026-08-15T19:00:00Z'));        // PDT, UTC-7
  assert.equal(parseClock('2026-01-15'), Date.parse('2026-01-15T20:00:00Z'));        // PST, UTC-8
  assert.equal(parseClock('2026-08-15T07:30'), Date.parse('2026-08-15T14:30:00Z'));
  assert.equal(parseClock('2026-08-15T14:30Z'), Date.parse('2026-08-15T14:30:00Z'));
  assert.equal(parseClock('2026-08-15T07:30-07:00'), Date.parse('2026-08-15T14:30:00Z'));
  assert.equal(parseClock('now', 1234), 1234);
});

test('junk and impossible dates parse to null', () => {
  for (const bad of ['', 'august', '2026-13-01', '2026-02-31', '2026-08-15T25:00x', null, undefined]) {
    assert.equal(parseClock(bad), null, String(bad));
  }
});

test('a clock string round-trips', () => {
  for (const s of ['2026-08-15T07:30', '2026-12-31T23:59', '2026-03-08T03:15', '2026-11-01T00:30']) {
    assert.equal(formatClock(parseClock(s)), s);
  }
});

test('the month is the Pacific month, and every key has a climatology row', () => {
  // 03:00 UTC on 1 September is still 31 August in Santa Cruz.
  assert.equal(monthKeyAt(Date.parse('2026-09-01T03:00:00Z')), 'august');
  for (let m = 1; m <= 12; m++) {
    const key = monthKeyAt(parseClock(`2026-${String(m).padStart(2, '0')}-15`));
    assert.ok(getMonthlyOcean(key), key);
  }
});

test('the sun is south and high at a summer noon, low at a winter noon, down at midnight', () => {
  // Solar noon at 121.976 W on the June solstice is about 13:10 PDT.
  const june = sunAt(parseClock('2026-06-21T13:10'));
  assert.ok(Math.abs(june.elevation - (90 - SITE.lat + 23.44)) < 0.3, `june el ${june.elevation.toFixed(2)}`);
  assert.ok(Math.abs(june.azimuth - 180) < 4, `june az ${june.azimuth.toFixed(1)}`);
  // December solstice, solar noon about 12:06 PST.
  const dec = sunAt(parseClock('2026-12-21T12:06'));
  assert.ok(Math.abs(dec.elevation - (90 - SITE.lat - 23.44)) < 0.3, `dec el ${dec.elevation.toFixed(2)}`);
  assert.ok(sunAt(parseClock('2026-06-21T00:30')).elevation < -20);
  // Morning sun is in the east, evening sun in the west.
  assert.ok(sunAt(parseClock('2026-06-21T07:00')).azimuth < 90);
  assert.ok(sunAt(parseClock('2026-06-21T19:00')).azimuth > 270);
});

test('clockState is deterministic and complete', () => {
  const t = parseClock('2026-08-15T07:30');
  const a = clockState(t, { tideRange: TIDE_RANGE });
  assert.deepEqual(a, clockState(t, { tideRange: TIDE_RANGE }));
  assert.equal(a.monthKey, 'august');
  assert.equal(a.date, '2026-08-15T07:30');
  assert.equal(a.daylight, true);
  assert.ok(a.tide.drawn >= TIDE_RANGE[0] && a.tide.drawn <= TIDE_RANGE[1]);
});

// ---- the sun in the scene -------------------------------------------------------

const RAD = Math.PI / 180;
// Invert sunStageDir: a stage vector back to compass azimuth and elevation.
function stageToCompass(v, pr) {
  const [ax, ay] = pr.stageAlongENU, [sx, sy] = pr.stageShoreENU;
  const e = v[0] * ax + v[2] * sx, n = v[0] * ay + v[2] * sy;   // the basis is orthonormal
  return { azimuth: ((Math.atan2(e, n) / RAD) + 360) % 360, elevation: Math.asin(v[1]) / RAD };
}

test('every mapped break has an orthonormal compass basis', () => {
  const profiles = Object.entries(PP_GEO_DATA.profiles);
  assert.ok(profiles.length >= 7);
  for (const [key, pr] of profiles) {
    const [ax, ay] = pr.stageAlongENU, [sx, sy] = pr.stageShoreENU;
    assert.ok(Math.abs(Math.hypot(ax, ay) - 1) < 1e-4 && Math.abs(Math.hypot(sx, sy) - 1) < 1e-4, key);
    assert.ok(Math.abs(ax * sx + ay * sy) < 1e-4, key);
  }
});

test('a compass sun round-trips through every break\'s stage frame', () => {
  for (const [key, pr] of Object.entries(PP_GEO_DATA.profiles)) {
    for (const sun of [{ azimuth: 90, elevation: 10 }, { azimuth: 180, elevation: 76 }, { azimuth: 285, elevation: 4 }]) {
      const v = sunStageDir(sun, pr);
      assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9, key);
      const back = stageToCompass(v, pr);
      assert.ok(Math.abs(back.azimuth - sun.azimuth) < 1e-3, `${key} az ${back.azimuth}`);
      assert.ok(Math.abs(back.elevation - sun.elevation) < 1e-3, `${key} el ${back.elevation}`);
    }
  }
});

test('the same instant lights every break from the same true bearing', () => {
  const sun = sunAt(parseClock('2026-08-15T07:30'));
  for (const pr of Object.values(PP_GEO_DATA.profiles)) {
    const back = stageToCompass(sunStageDir(sun, pr), pr);
    assert.ok(Math.abs(back.azimuth - sun.azimuth) < 1e-3);
  }
});

test('a sun under the horizon holds its bearing at the light floor', () => {
  const pr = Object.values(PP_GEO_DATA.profiles)[0];
  const v = sunStageDir({ azimuth: 300, elevation: -30 }, pr);
  const back = stageToCompass(v, pr);
  assert.ok(Math.abs(back.elevation - SUN_LIGHT_FLOOR_DEG) < 1e-3);
  assert.ok(Math.abs(back.azimuth - 300) < 1e-3);
  assert.ok(v[1] > 0, 'the light never comes from below');
});

test('the authored sun is unchanged, and no shader hard-codes a sun any more', () => {
  const n = Math.hypot(-0.45, 0.42, -0.28);
  assert.deepEqual([...AUTHORED_SUN_STAGE], [-0.45 / n, 0.42 / n, -0.28 / n]);
  for (const f of ['shaders.js', 'tube.js', 'buildings.js', 'trees.js', 'paths.js', 'breaking-foam-material.js']) {
    const src = readFileSync(new URL(`../web-three/js/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /vec3\(-0\.45, 0\.42, -0\.28\)/, f);
  }
  // Every material that splices the sky block has to pass the uniform, or
  // its sun is the zero vector and it renders unlit.
  for (const f of ['buildings.js', 'trees.js', 'paths.js']) {
    const src = readFileSync(new URL(`../web-three/js/${f}`, import.meta.url), 'utf8');
    assert.match(src, /u_sunDir: uniforms\.u_sunDir/, f);
    assert.match(src, /u_sunUp: uniforms\.u_sunUp/, f);
  }
  const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /u_fogAmt: uniforms\.u_fogAmt, u_sunDir: uniforms\.u_sunDir, u_sunUp: uniforms\.u_sunUp/, 'sky dome');
});

test('the sun shows fully by day and not at all after civil twilight', () => {
  assert.equal(sunVisibility(30), 1);
  assert.equal(sunVisibility(0), 1);
  assert.equal(sunVisibility(-6), 0);
  assert.equal(sunVisibility(-40), 0);
  assert.ok(sunVisibility(-3) > 0 && sunVisibility(-3) < 1);
  assert.equal(sunVisibility(NaN), 1);
});

// ---- the night light --------------------------------------------------------------

test('the night light is off by day, full by night, and cross-fades through dusk', () => {
  assert.equal(nightLightAmount(40), 0);
  assert.equal(nightLightAmount(10), 0);
  assert.equal(nightLightAmount(2), 1);
  assert.equal(nightLightAmount(-30), 1);
  assert.ok(nightLightAmount(6) > 0 && nightLightAmount(6) < 1);
  assert.ok(nightLightAmount(4) > nightLightAmount(8));
  assert.equal(nightLightAmount(NaN), 0);
});

test('the lit direction is the sun by day, the lamp by night, and always a unit vector', () => {
  const sun = sunStageDir({ azimuth: 100, elevation: 30 }, Object.values(PP_GEO_DATA.profiles)[0]);
  assert.deepEqual(litDirection(sun, 0), sun);
  const night = litDirection(sun, 1);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(night[i] - AUTHORED_SUN_STAGE[i]) < 1e-12);
  for (const k of [0, 0.25, 0.5, 0.75, 1, NaN, 7]) {
    assert.ok(Math.abs(Math.hypot(...litDirection(sun, k)) - 1) < 1e-9, `k ${k}`);
  }
  // A lamp opposite the sun at the half-way point must not collapse to zero length.
  const opposite = litDirection([0, -1, 0], 0.5, [0, 1, 0]);
  assert.ok(Math.abs(Math.hypot(...opposite) - 1) < 1e-9);
});
