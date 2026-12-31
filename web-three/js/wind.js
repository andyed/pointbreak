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

// How far a wind is off the land, 0 (off the sea or along the shore) to 1
// (straight off the land). Two coasts count and the larger wins:
//   * the break's own shore (stageShoreENU points at the land), which is what
//     shelters the east side of the point from the prevailing westerly;
//   * the regional coast. Northern Monterey Bay faces south, so the land is to
//     the north and a north-easterly is off the land at every break, even
//     where the local shore runs across it. Andy, 2026-12-10: "NE is offshore
//     and clean."
export const REGIONAL_LAND_BEARING_DEG = 0;
export function offshoreness(fromDeg, profile) {
  const regional = Math.cos((fromDeg - REGIONAL_LAND_BEARING_DEG) * DEG);
  let local = -1;
  if (profile) {
    const [sx, sy] = profile.stageShoreENU;
    local = Math.sin(fromDeg * DEG) * sx + Math.cos(fromDeg * DEG) * sy;
  }
  return Math.min(1, Math.max(0, Math.max(regional, local)));
}

// How much of the buoy's wind reaches the water at a break, by direction.
// ASSUMPTION, not a measurement: a wind off the land has metres of fetch at
// the break and one off the sea has the whole bay, so the offshore case is
// scaled down. 0.4 straight off the land to 1.0 for anything with no offshore
// component, on the square root of the offshoreness: a wind 45 degrees off
// the land is already mostly sheltered, not half sheltered.
export const FETCH_OFFSHORE = 0.4;
export function fetchFactor(fromDeg, profile) {
  return 1 - (1 - FETCH_OFFSHORE) * Math.sqrt(offshoreness(fromDeg, profile));
}

// How hard the wind lifts a veil off the standing crest, 0..1. ASSUMPTION:
// nothing below 2 m/s, full from 8 m/s, scaled by how far the wind is off the
// land (a veil is an offshore wind holding the crest up; an onshore wind
// knocks the lip down instead). Uses the buoy speed, not the fetch-scaled one:
// the crest stands above the sheltered water.
export const VEIL_WIND_MPS = Object.freeze([2, 8]);
export function veilStrength(speedMps, fromDeg, profile) {
  if (!Number.isFinite(speedMps)) return 0;
  const x = Math.min(1, Math.max(0, (speedMps - VEIL_WIND_MPS[0]) / (VEIL_WIND_MPS[1] - VEIL_WIND_MPS[0])));
  return x * x * (3 - 2 * x) * offshoreness(fromDeg, profile);
}

// Fraction of the sea surface covered by whitecaps at a 10 m wind speed:
// W = 3.84e-6 * U^3.41 (Monahan and O'Muircheartaigh 1980, the standard
// open-ocean power law). About 0.2% at 6 m/s, 1% at 10, 4% at 15. Capped at
// 8%: past that the sea is foam streaks, which this does not draw.
export const WHITECAP_MAX = 0.08;
export function whitecapCoverage(speedMps) {
  if (!Number.isFinite(speedMps) || speedMps <= 0) return 0;
  return Math.min(WHITECAP_MAX, 3.84e-6 * Math.pow(speedMps, 3.41));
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

// Everything the page needs for one instant at one break. When `observed`
// carries a live marine reading ({ speed, from, gust, skyCover, source, stale }),
// it replaces the climatological median while keeping the same directional
// shelter, fetch, veil, whitecap and chop physics; when omitted or null, the
// output is the pure NDBC 46092 hourly climatology.
export function windState(utcMs, profile, observed = null) {
  const clim = windAt(utcMs);
  const hasObs = Boolean(observed && Number.isFinite(observed.speed) && observed.speed >= 0);
  if (!hasObs) {
    const fetch = profile ? fetchFactor(clim.from, profile) : 1;
    const atBreak = clim.speed * fetch;
    return {
      ...clim, fetch, atBreak,
      chop: chopFromWind(atBreak),
      offshore: offshoreness(clim.from, profile),
      veil: veilStrength(clim.speed, clim.from, profile),
      // Whitecaps: the fetch-limited wind at the break, the buoy's in open water.
      capNear: whitecapCoverage(atBreak),
      capFar: whitecapCoverage(clim.speed),
      stageDir: profile ? windStageDir(clim.from, profile) : [...AUTHORED_WIND_STAGE],
      label: `${compassPoint(clim.from)} ${clim.speed.toFixed(1)} m/s`,
    };
  }
  const dirKnown = Number.isFinite(observed.from);
  const from = dirKnown ? mod360(observed.from) : clim.from;
  const speed = observed.speed;
  const gust = Number.isFinite(observed.gust) && observed.gust >= speed ? observed.gust : null;
  const fetch = profile ? fetchFactor(from, profile) : 1;
  const atBreak = speed * fetch;
  const gustNote = gust && gust - speed >= 1.5 ? ` (gusts ${gust.toFixed(0)})` : '';
  return {
    ...clim,
    speed,
    from,
    gust,
    skyCover: Number.isFinite(observed.skyCover) ? observed.skyCover : null,
    observed: true,
    dirKnown,
    source: observed.source || 'observed',
    stale: Boolean(observed.stale),
    fetch,
    atBreak,
    chop: chopFromWind(atBreak),
    offshore: offshoreness(from, profile),
    veil: veilStrength(speed, from, profile),
    capNear: whitecapCoverage(atBreak),
    capFar: whitecapCoverage(speed),
    stageDir: profile ? windStageDir(from, profile) : [...AUTHORED_WIND_STAGE],
    label: `${dirKnown ? compassPoint(from) : 'var'} ${speed.toFixed(1)} m/s${gustNote}`,
  };
}
