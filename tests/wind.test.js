import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { windAt, windState, chopFromWind, fetchFactor, offshoreness, veilStrength, windStageDir, compassPoint,
         AUTHORED_WIND_STAGE, FETCH_OFFSHORE, CHOP_MIN } from '../web-three/js/wind.js';
import { parseClock, MONTH_KEYS } from '../web-three/js/clock.js';
import { WIND_HOURLY, WIND_SOURCE } from '../data/climatology/pp_wind_hourly.js';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';

const SECOND_PEAK = PP_GEO_DATA.profiles['Second Peak'];

test('the table is complete: twelve months, twenty-four hours, enough readings in every cell', () => {
  assert.equal(WIND_SOURCE.station, '46092');
  for (const key of MONTH_KEYS) {
    const rows = WIND_HOURLY[key];
    assert.equal(rows.length, 24, key);
    for (const [med, p25, p75, from, n] of rows) {
      assert.ok(p25 <= med && med <= p75, `${key} quartiles`);
      assert.ok(from >= 0 && from < 360 && n >= 200, `${key} from ${from} n ${n}`);
    }
  }
});

test('at the centre of an hour the wind is that cell exactly', () => {
  const w = windAt(parseClock('2026-07-15T15:30'));
  const [med, p25, p75, from] = WIND_HOURLY.july[15];
  assert.deepEqual([w.speed, w.p25, w.p75, w.from], [med, p25, p75, from]);
});

test('direction interpolates the short way across north', () => {
  // January 11:00-11:59 is from 52, 12:00-12:59 from 357: halfway is 24.5, not 204.5.
  const a = WIND_HOURLY.january[11][3], b = WIND_HOURLY.january[12][3];
  assert.ok(a < 90 && b > 270, 'the fixture cells still straddle north');
  const w = windAt(parseClock('2026-01-15T12:00'));
  const mid = ((a + ((b - a + 540) % 360 - 180) / 2) + 360) % 360;
  assert.ok(Math.abs(w.from - mid) < 1e-9);
  assert.ok(w.from < 90 || w.from > 270);
});

test('the daily cycle is in the data: summer afternoons blow harder than summer mornings', () => {
  for (const key of ['june', 'july', 'august']) {
    assert.ok(WIND_HOURLY[key][15][0] > WIND_HOURLY[key][7][0] + 1.5, key);
  }
});

test('chop runs from glass to full and never leaves the dial', () => {
  assert.equal(chopFromWind(0), CHOP_MIN);
  assert.equal(chopFromWind(1.5), CHOP_MIN);
  assert.equal(chopFromWind(11), 1);
  assert.equal(chopFromWind(40), 1);
  assert.equal(chopFromWind(NaN), CHOP_MIN);
  assert.ok(chopFromWind(6) > chopFromWind(3));
});

test('a wind off the land is scaled down, one off the sea is not', () => {
  const [sx, sy] = SECOND_PEAK.stageShoreENU;
  const landBearing = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360;
  assert.ok(Math.abs(fetchFactor(landBearing, SECOND_PEAK) - FETCH_OFFSHORE) < 1e-9);
  // Straight off the sea by both coasts: due south, away from the local land too.
  assert.equal(fetchFactor(180, SECOND_PEAK), 1);
  assert.equal(offshoreness(180, SECOND_PEAK), 0);
});

test('a north-easterly is offshore at every break (Andy 2026-12-10)', () => {
  for (const [key, pr] of Object.entries(PP_GEO_DATA.profiles)) {
    assert.ok(offshoreness(45, pr) >= Math.cos(45 * Math.PI / 180) - 1e-9, key);
    assert.ok(fetchFactor(45, pr) <= 0.58, `${key} ${fetchFactor(45, pr)}`);
  }
  // The typical January morning is cleaner than the typical July afternoon is rough.
  const jan = windState(parseClock('2026-01-15T08:00'), SECOND_PEAK);
  assert.ok(jan.chop < 0.12, `january morning chop ${jan.chop}`);
});

test('the veil needs wind and needs it off the land', () => {
  assert.equal(veilStrength(1, 0, SECOND_PEAK), 0);          // too light
  assert.equal(veilStrength(12, 180, SECOND_PEAK), 0);       // onshore, however strong
  assert.ok(Math.abs(veilStrength(12, 0, SECOND_PEAK) - 1) < 1e-9);
  assert.ok(veilStrength(5, 0, SECOND_PEAK) > 0 && veilStrength(5, 0, SECOND_PEAK) < 1);
  assert.equal(veilStrength(NaN, 0, SECOND_PEAK), 0);
});

test('downwind in the stage frame is a unit vector, and opposite winds oppose', () => {
  for (const pr of Object.values(PP_GEO_DATA.profiles)) {
    const a = windStageDir(270, pr), b = windStageDir(90, pr);
    assert.ok(Math.abs(Math.hypot(...a) - 1) < 1e-9);
    assert.ok(Math.abs(a[0] + b[0]) < 1e-9 && Math.abs(a[1] + b[1]) < 1e-9);
  }
  // A wind from the land blows the wind sea seaward: stage z is landward, so z < 0.
  const [sx, sy] = SECOND_PEAK.stageShoreENU;
  const landBearing = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360;
  assert.ok(windStageDir(landBearing, SECOND_PEAK)[1] < -0.999);
});

test('windState is deterministic and its parts agree', () => {
  const t = parseClock('2026-07-15T15:30');
  const w = windState(t, SECOND_PEAK);
  assert.deepEqual(w, windState(t, SECOND_PEAK));
  assert.ok(Math.abs(w.atBreak - w.speed * w.fetch) < 1e-12);
  assert.equal(w.chop, chopFromWind(w.atBreak));
  assert.equal(w.label, `${compassPoint(w.from)} ${w.speed.toFixed(1)} m/s`);
  // No profile (a synthetic stage has no north): authored direction, no fetch scaling.
  const bare = windState(t, null);
  assert.deepEqual(bare.stageDir, [...AUTHORED_WIND_STAGE]);
  assert.equal(bare.fetch, 1);
});

test('compass points', () => {
  assert.deepEqual([0, 45, 90, 180, 270, 292.5, 359].map(compassPoint), ['N', 'NE', 'E', 'S', 'W', 'WNW', 'N']);
});

test('the wind-sea frame is one uniform and the authored direction is kept', () => {
  const src = readFileSync(new URL('../web-three/js/shaders.js', import.meta.url), 'utf8');
  assert.match(src, /uniform vec2 u_windDir;\s*\n#define FFT_WIND u_windDir/);
  assert.doesNotMatch(src, /const vec2 FFT_WIND/);
  assert.deepEqual([...AUTHORED_WIND_STAGE], [0.916, -0.402]);
});

// ---- whitecaps --------------------------------------------------------------------
import { whitecapCoverage, WHITECAP_MAX } from '../web-three/js/wind.js';

test('whitecap coverage follows the Monahan power law and is capped', () => {
  assert.equal(whitecapCoverage(0), 0);
  assert.equal(whitecapCoverage(NaN), 0);
  assert.ok(Math.abs(whitecapCoverage(10) - 3.84e-6 * 10 ** 3.41) < 1e-12);
  assert.ok(whitecapCoverage(6) > 0.001 && whitecapCoverage(6) < 0.003);
  assert.ok(whitecapCoverage(10) > 0.008 && whitecapCoverage(10) < 0.012);
  assert.equal(whitecapCoverage(40), WHITECAP_MAX);
});

test('an offshore wind leaves the inside cleaner than the outside', () => {
  const w = windState(parseClock('2026-04-15T17:30'), SECOND_PEAK);
  assert.ok(w.capNear < w.capFar, `${w.capNear} vs ${w.capFar}`);
  assert.equal(w.capFar, whitecapCoverage(w.speed));
  assert.equal(w.capNear, whitecapCoverage(w.atBreak));
});

test('whitecaps are off unless a wind sets them, and they join the one foam mask', () => {
  const src = readFileSync(new URL('../web-three/js/shaders.js', import.meta.url), 'utf8');
  assert.match(src, /if \(u_capFar > 0\.0\) \{/);
  assert.match(src, /foamM = max\(foamM, 0\.72\*capM\);/);
  assert.match(src, /float seaward = breakLine\(sourceXZ\.x\) - worldXZ\.y;/);
});
