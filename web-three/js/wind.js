// Typical wind from the clock: one instant in, a wind speed and direction out,
// and from those the two things the sea shaders take, a chop level and the
// direction the wind sea runs.
//
// Pure functions, no DOM and no three.js, like clock.js.
//
// The wind is CLIMATOLOGY, not a forecast or an observation: the median for
// that Pacific month and hour at NDBC 46092, mid Monterey Bay, 2015-2024
// (data/climatology/pp_wind_hourly.js). The buoy is 23 km from the point and
// more exposed than it, so the speed is an upper reading of the wind at the
// break. What the table carries reliably is the daily cycle (slack mornings,
// an afternoon westerly) and the seasonal turn of direction.

import { WIND_HOURLY } from '../../data/climatology/pp_wind_hourly.js';
import { siteParts, MONTH_KEYS } from './clock.js';

const DEG = Math.PI / 180;
const mod360 = (x) => ((x % 360) + 360) % 360;

// The wind-sea direction the shaders were authored with: downwind, as a unit
// vector in stage xz (shaders.js FFT_WIND before it became u_windDir). At
// Second Peak that is a wind from about 247 degrees true.
export const AUTHORED_WIND_STAGE = Object.freeze([0.916, -0.402]);

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export function compassPoint(deg) {
  return COMPASS[Math.round(mod360(deg) / 22.5) % 16];
}

// Typical wind at a UTC instant: speed in m/s (median, with the quartiles) and
// the direction it blows FROM in degrees true. Linear between the centres of
// adjacent clock hours; direction takes the short way round. The month is a
// step, not a blend: twelve tables, no invented thirteenth.
export function windAt(utcMs) {
  const p = siteParts(utcMs);
  const table = WIND_HOURLY[MONTH_KEYS[p.month - 1]];
  // A cell holds the hour h:00-h:59, so its centre is h + 0.5.
  const x = p.hour + p.minute / 60 - 0.5;
  const h0 = ((Math.floor(x) % 24) + 24) % 24, h1 = (h0 + 1) % 24;
  const f = x - Math.floor(x);
  const a = table[h0], b = table[h1];
  const lerp = (i) => a[i] + (b[i] - a[i]) * f;
  const turn = ((b[3] - a[3] + 540) % 360) - 180;
  return {
    speed: lerp(0), p25: lerp(1), p75: lerp(2),
    from: mod360(a[3] + turn * f),
    n: Math.min(a[4], b[4]),
  };
}

// How much of the buoy's wind reaches the water at a break, by direction.
// ASSUMPTION, not a measurement: a wind off the land has metres of fetch at
// the break and one off the sea has the whole bay, so the offshore case is
// scaled down. 0.4 offshore to 1.0 onshore, cosine between. `profile` is the
// break's geo profile; stageShoreENU points at the land.
export const FETCH_OFFSHORE = 0.4;
export function fetchFactor(fromDeg, profile) {
  const [sx, sy] = profile.stageShoreENU;
  // Unit vector toward where the wind comes from, dotted with landward:
  // +1 = straight off the land, -1 = straight off the sea.
  const offLand = Math.sin(fromDeg * DEG) * sx + Math.cos(fromDeg * DEG) * sy;
  const onshore = (1 - Math.max(-1, Math.min(1, offLand))) / 2;
  return FETCH_OFFSHORE + (1 - FETCH_OFFSHORE) * onshore;
}

// Wind speed at the water to the model's chop dial (0..1). ASSUMPTION, anchored
// to the condition days' own labels (conditions.js): glass 0.05, a clean day
// 0.1, small windswell 0.5, storm junk 0.9. Under 1.5 m/s the sea is glass;
// 11 m/s (a strong breeze, whitecaps everywhere) is the top of the dial.
export const CHOP_GLASS_MPS = 1.5, CHOP_FULL_MPS = 11, CHOP_MIN = 0.03;
export function chopFromWind(speedMps) {
  if (!Number.isFinite(speedMps)) return CHOP_MIN;
  const c = (speedMps - CHOP_GLASS_MPS) / (CHOP_FULL_MPS - CHOP_GLASS_MPS);
  return Math.min(1, Math.max(CHOP_MIN, c));
}

// Downwind as a unit vector in a break's stage xz: where the wind sea runs.
export function windStageDir(fromDeg, profile) {
  const e = -Math.sin(fromDeg * DEG), n = -Math.cos(fromDeg * DEG);
  const [ax, ay] = profile.stageAlongENU;
  const [sx, sy] = profile.stageShoreENU;
  const v = [e * ax + n * ay, e * sx + n * sy];
  const len = Math.hypot(v[0], v[1]);
  return (Number.isFinite(len) && len > 0) ? [v[0] / len, v[1] / len] : [...AUTHORED_WIND_STAGE];
}

// Everything the page needs for one instant at one break.
export function windState(utcMs, profile) {
  const w = windAt(utcMs);
  const fetch = profile ? fetchFactor(w.from, profile) : 1;
  const atBreak = w.speed * fetch;
  return {
    ...w, fetch, atBreak,
    chop: chopFromWind(atBreak),
    stageDir: profile ? windStageDir(w.from, profile) : [...AUTHORED_WIND_STAGE],
    label: `${compassPoint(w.from)} ${w.speed.toFixed(1)} m/s`,
  };
}
