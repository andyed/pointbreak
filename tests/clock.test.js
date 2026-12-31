import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { tideAt, clampTide, tideRateAt, tideTrendAt, tideDayCurve,
         monthKeyAt, parseClock, formatClock, sunAt, clockState,
         TIDE_OMITTED, SITE, AUTHORED_SUN_STAGE, SUN_LIGHT_FLOOR_DEG, sunStageDir, sunVisibility,
         nightLightAmount, litDirection } from '../web-three/js/clock.js';
import { reefTideStatus, reefWorkingTideBand } from '../web-three/js/tide-strip.js';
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

test('the omitted constituents are small and named, and shallow-water compounds are included', () => {
  const names = new Set(TIDE_OMITTED.map((c) => c.name));
  for (const compound of ['M4', 'M6', 'M8', 'MS4', 'MN4', 'MK3', '2MK3', '2SM2']) {
    assert.equal(names.has(compound), false, `${compound} must be predicted, not omitted`);
  }
  const total = TIDE_OMITTED.reduce((a, c) => a + c.amp, 0);
  assert.ok(total < 0.045, `omitted amplitude ${total.toFixed(3)} m: ${[...names].join(' ')}`);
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

// ---- tide rate, trend, 24h day curve, and reef working band --------------------

test('tideRateAt and tideTrendAt report rising, slack, falling, and accurate next extrema', () => {
  assert.equal(tideRateAt(NaN), 0);
  assert.deepEqual(tideTrendAt(NaN), { rateMPerH: 0, state: 'slack', arrow: '\u2192', next: null });

  const start = parseClock('2026-08-15T04:00');
  const first = tideTrendAt(start);
  assert.ok(first.next, 'finds an upcoming extremum');
  // Find a high extremum to test before, at, and after it.
  const high = first.next.kind === 'high' ? first.next : tideTrendAt(first.next.utcMs + 600000).next;
  assert.ok(high && high.kind === 'high');
  assert.match(high.timeLocal, /^\d{2}:\d{2}$/);
  // At the refined peak, the derivative is ~0.
  assert.ok(Math.abs(tideRateAt(high.utcMs)) < 0.005, `peak rate ${tideRateAt(high.utcMs)}`);

  // 90 min before high: rising toward that high.
  const before = tideTrendAt(high.utcMs - 90 * 60000);
  assert.equal(before.state, 'rising');
  assert.equal(before.arrow, '\u2191');
  assert.ok(before.rateMPerH > 0.03);
  assert.equal(before.next.kind, 'high');
  assert.ok(Math.abs(before.next.utcMs - high.utcMs) < 60000, 'next high timestamp within 1 min');
  assert.ok(Math.abs(before.next.tideM - high.tideM) < 1e-3);

  // Right at the high: slack, and next points ahead to the following low.
  const atHigh = tideTrendAt(high.utcMs);
  assert.equal(atHigh.state, 'slack');
  assert.equal(atHigh.arrow, '\u2192');
  assert.ok(atHigh.next && atHigh.next.kind === 'low' && atHigh.next.utcMs > high.utcMs + 3600000);

  // 90 min after high: falling toward that low.
  const after = tideTrendAt(high.utcMs + 90 * 60000);
  assert.equal(after.state, 'falling');
  assert.equal(after.arrow, '\u2193');
  assert.ok(after.rateMPerH < -0.03);
  assert.equal(after.next.kind, 'low');
  assert.ok(Math.abs(after.next.utcMs - atHigh.next.utcMs) < 60000);
});

test('tideDayCurve spans 24h normal days and 23h/25h Pacific DST transition days cleanly', () => {
  assert.deepEqual(tideDayCurve(NaN), { dateStr: '', startMs: 0, endMs: 0, samples: [], extrema: [] });

  const aug = tideDayCurve(parseClock('2026-08-15T14:20'), { stepMinutes: 15, tideRange: TIDE_RANGE });
  assert.equal(aug.dateStr, '2026-08-15');
  assert.equal(aug.endMs - aug.startMs, 24 * 3600000);
  assert.equal(aug.samples.length, 97);
  assert.equal(aug.samples[0].frac, 0);
  assert.equal(aug.samples.at(-1).frac, 1);
  assert.ok(aug.extrema.length >= 3 && aug.extrema.length <= 5);
  for (const e of aug.extrema) {
    assert.ok(e.utcMs >= aug.startMs && e.utcMs <= aug.endMs);
    assert.ok(e.frac >= 0 && e.frac <= 1);
    assert.match(e.timeLocal, /^\d{2}:\d{2}$/);
  }

  // Spring forward: 2026-03-08 has 23 hours in America/Los_Angeles.
  const springDst = tideDayCurve(parseClock('2026-03-08T12:00'), { stepMinutes: 15, tideRange: TIDE_RANGE });
  assert.equal(springDst.dateStr, '2026-03-08');
  assert.equal(springDst.endMs - springDst.startMs, 23 * 3600000);
  assert.equal(springDst.samples.length, 93);
  assert.equal(springDst.samples.at(-1).frac, 1);

  // Fall back: 2026-11-01 has 25 hours in America/Los_Angeles.
  const fallDst = tideDayCurve(parseClock('2026-11-01T12:00'), { stepMinutes: 15, tideRange: TIDE_RANGE });
  assert.equal(fallDst.dateStr, '2026-11-01');
  assert.equal(fallDst.endMs - fallDst.startMs, 25 * 3600000);
  assert.equal(fallDst.samples.length, 101);
  assert.equal(fallDst.samples.at(-1).frac, 1);
});

test('reefTideStatus and reefWorkingTideBand detect awash, drowned, and working reef states', () => {
  // Intertidal shelf awash at MLLW on Second Peak (crestDepthM = 0.862 m -> 0.00 m at -0.862 m).
  const awash = reefTideStatus({ spotKey: 'secondpeak', H0: 1.0, T: 14, tideM: -0.82 });
  assert.equal(awash.onReef, false);
  assert.equal(awash.reason, 'awash');
  assert.match(awash.label, /reef crest awash/);

  // Drowned at high tide for a small 0.6 m swell on Second Peak (even when H0 is clamped higher).
  const drowned = reefTideStatus({ spotKey: 'secondpeak', H0: 1.2, rawH0: 0.6, T: 14, tideM: 0.68 });
  assert.equal(drowned.onReef, false);
  assert.equal(drowned.reason, 'too-deep');
  assert.match(drowned.label, /off reef \(too deep for 0\.6 m swell\)/);

  // Working mid-tide on Second Peak.
  const working = reefTideStatus({ spotKey: 'secondpeak', H0: 1.0, T: 14, tideM: 0.0 });
  assert.equal(working.onReef, true);
  assert.equal(working.reason, null);

  const spBand = reefWorkingTideBand({ spotKey: 'secondpeak', H0: 0.6, T: 14, tideRange: TIDE_RANGE });
  assert.equal(spBand.alwaysOff, false);
  assert.ok(spBand.minTideM > TIDE_RANGE[0], 'excludes awash low-tide tail');
  assert.ok(spBand.maxTideM < TIDE_RANGE[1], 'excludes drowned high-tide tail');

  // Deep-crest Sewers (2.762 m) never breaks on a 0.6 m summer swell at any tide in MLLW..MHHW.
  const sewersSmall = reefWorkingTideBand({ spotKey: 'sewers', H0: 1.54, rawH0: 0.6, T: 15, tideRange: TIDE_RANGE });
  assert.equal(sewersSmall.alwaysOff, true);
  assert.equal(sewersSmall.band, null);
});

test('clock.js stays pure and the 24h tide strip mounts strictly inside #controlDrawer', () => {
  const clockSrc = readFileSync(new URL('../web-three/js/clock.js', import.meta.url), 'utf8');
  assert.doesNotMatch(clockSrc, /\b(?:document|window|THREE)\b/);
  const html = readFileSync(new URL('../web-three/index.html', import.meta.url), 'utf8');
  const drawerStart = html.indexOf('id="controlDrawer"');
  const stripIdx = html.indexOf('id="tideStrip"');
  const drawerEnd = html.indexOf('</aside>', drawerStart);
  assert.ok(drawerStart > 0 && stripIdx > drawerStart && stripIdx < drawerEnd,
    '#tideStrip must live strictly inside #controlDrawer, never overlaying #gl');
});
