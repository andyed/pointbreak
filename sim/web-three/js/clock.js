// The tide and season clock: one instant in, the tide, the month and the sun out.
//
// Pure functions of a UTC instant. No DOM, no three.js, no model import, so
// node tests and headless scripts read the same numbers the page does.
//
//   tide   — harmonic prediction at NOAA 9413450 (Monterey), metres above MSL,
//            which is the model's own tide unit (bed.js TIDE_RANGE).
//   month  — the Pacific calendar month, as a pp_monthly_ocean.js key.
//   sun    — azimuth and elevation at the Pleasure Point apex.
//
// What this file does NOT do: clamp the tide to the model's MLLW..MHHW band
// (the caller decides, and should say when it clamps), choose a swell height
// (the month key is handed to the existing climatology), or decide how bright
// the day is (sunStageDir gives a direction; sky colour and exposure by hour
// are the bp-sky item).

import { TIDE_CONSTITUENTS } from '../../data/tide/monterey_9413450.js';

const DEG = Math.PI / 180;
const mod360 = (x) => ((x % 360) + 360) % 360;

// The Pleasure Point apex, the origin of the repo's ENU frame
// (docs/research/PP_MAP_GEOMETRY.md).
export const SITE = Object.freeze({ lat: 36.95410, lon: -121.97622, tz: 'America/Los_Angeles' });

export const MONTH_KEYS = Object.freeze([
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]);

// ---- astronomical arguments -------------------------------------------------

// Mean longitudes in degrees at a UTC instant (Meeus; T in Julian centuries
// from J2000.0). s moon, h sun, p lunar perigee, N lunar ascending node,
// p1 solar perigee.
export function meanLongitudes(utcMs) {
  const T = (utcMs / 86400000 - 10957.5) / 36525;   // 10957.5 d = 1970-01-01 00:00 → 2000-01-01 12:00
  return {
    s: mod360(218.3164477 + 481267.88123421 * T),
    h: mod360(280.4664567 + 36000.76982779 * T),
    p: mod360(83.3532465 + 4069.0137287 * T),
    N: mod360(125.0445479 - 1934.1362891 * T),
    p1: mod360(282.93734 + 1.71946 * T),
  };
}

// Nodal corrections: f scales the amplitude, u (degrees) shifts the phase,
// both on the 18.6-year cycle of the lunar node. Series in N from Schureman
// (1958) as commonly tabulated. Solar constituents have f = 1, u = 0.
const sinN = (N, k) => Math.sin(k * N * DEG);
const cosN = (N, k) => Math.cos(k * N * DEG);
const NODAL = {
  one: () => [1, 0],
  M2: (N) => [1.0004 - 0.0373 * cosN(N, 1) + 0.0002 * cosN(N, 2), -2.14 * sinN(N, 1)],
  O1: (N) => [1.0089 + 0.1871 * cosN(N, 1) - 0.0147 * cosN(N, 2) + 0.0014 * cosN(N, 3),
    10.80 * sinN(N, 1) - 1.34 * sinN(N, 2) + 0.19 * sinN(N, 3)],
  K1: (N) => [1.0060 + 0.1150 * cosN(N, 1) - 0.0088 * cosN(N, 2) + 0.0006 * cosN(N, 3),
    -8.86 * sinN(N, 1) + 0.68 * sinN(N, 2) - 0.07 * sinN(N, 3)],
  K2: (N) => [1.0241 + 0.2863 * cosN(N, 1) + 0.0083 * cosN(N, 2) - 0.0015 * cosN(N, 3),
    -17.74 * sinN(N, 1) + 0.68 * sinN(N, 2) - 0.04 * sinN(N, 3)],
  J1: (N) => [1.0129 + 0.1676 * cosN(N, 1) - 0.0170 * cosN(N, 2) + 0.0016 * cosN(N, 3),
    -12.94 * sinN(N, 1) + 1.34 * sinN(N, 2) - 0.19 * sinN(N, 3)],
  OO1: (N) => [1.1027 + 0.6504 * cosN(N, 1) + 0.0317 * cosN(N, 2) - 0.0014 * cosN(N, 3),
    -36.68 * sinN(N, 1) + 4.02 * sinN(N, 2) - 0.57 * sinN(N, 3)],
  MF: (N) => [1.0429 + 0.4135 * cosN(N, 1) - 0.0040 * cosN(N, 2),
    -23.74 * sinN(N, 1) + 2.68 * sinN(N, 2) - 0.38 * sinN(N, 3)],
};

// Equilibrium argument V in degrees. t15 is 15 deg per UT hour since midnight
// (the mean sun's hour angle plus 180); the diurnal terms carry the +-90.
const ARGUMENT = {
  M2:  { nodal: 'M2',  V: (a, t) => 2 * t - 2 * a.s + 2 * a.h },
  S2:  { nodal: 'one', V: (a, t) => 2 * t },
  N2:  { nodal: 'M2',  V: (a, t) => 2 * t - 3 * a.s + 2 * a.h + a.p },
  K2:  { nodal: 'K2',  V: (a, t) => 2 * t + 2 * a.h },
  NU2: { nodal: 'M2',  V: (a, t) => 2 * t - 3 * a.s + 4 * a.h - a.p },
  MU2: { nodal: 'M2',  V: (a, t) => 2 * t - 4 * a.s + 4 * a.h },
  '2N2': { nodal: 'M2', V: (a, t) => 2 * t - 4 * a.s + 2 * a.h + 2 * a.p },
  T2:  { nodal: 'one', V: (a, t) => 2 * t - a.h + a.p1 },
  K1:  { nodal: 'K1',  V: (a, t) => t + a.h + 90 },
  O1:  { nodal: 'O1',  V: (a, t) => t - 2 * a.s + a.h - 90 },
  P1:  { nodal: 'one', V: (a, t) => t - a.h - 90 },
  Q1:  { nodal: 'O1',  V: (a, t) => t - 3 * a.s + a.h + a.p - 90 },
  '2Q1': { nodal: 'O1', V: (a, t) => t - 4 * a.s + a.h + 2 * a.p - 90 },
  RHO: { nodal: 'O1',  V: (a, t) => t - 3 * a.s + 3 * a.h - a.p - 90 },
  J1:  { nodal: 'J1',  V: (a, t) => t + a.s + a.h - a.p + 90 },
  OO1: { nodal: 'OO1', V: (a, t) => t + 2 * a.s + a.h + 90 },
  SA:  { nodal: 'one', V: (a) => a.h },
  SSA: { nodal: 'one', V: (a) => 2 * a.h },
  MF:  { nodal: 'MF',  V: (a) => 2 * a.s },
};

// Shallow-water compounds: the sum of their parents' arguments, with the
// parents' nodal factors multiplied and phase shifts added, each counted `n`
// times (negative: subtracted).
const COMPOUND = {
  M4: [['M2', 2]], M6: [['M2', 3]], M8: [['M2', 4]],
  MS4: [['M2', 1], ['S2', 1]], MN4: [['M2', 1], ['N2', 1]],
  MK3: [['M2', 1], ['K1', 1]], '2MK3': [['M2', 2], ['K1', -1]],
  '2SM2': [['S2', 2], ['M2', -1]],
};

// [V + u in degrees, f] for a constituent at an instant, or null when it has
// no argument here.
function term(name, a, t15) {
  const arg = ARGUMENT[name];
  if (arg) {
    const [f, u] = NODAL[arg.nodal](a.N);
    return [arg.V(a, t15) + u, f];
  }
  const parts = COMPOUND[name];
  if (!parts) return null;
  let v = 0, f = 1;
  for (const [parent, n] of parts) {
    const [pv, pf] = term(parent, a, t15);
    v += n * pv;
    f *= pf ** Math.abs(n);
  }
  return [v, f];
}

// Constituents in the station table with no argument above. Their amplitudes
// are what this prediction leaves out; the NOAA gate in tests/clock.test.js
// bounds the total error, these name where it comes from.
export const TIDE_OMITTED = Object.freeze(
  TIDE_CONSTITUENTS.filter((c) => !ARGUMENT[c.name] && !COMPOUND[c.name]).map((c) => ({ name: c.name, amp: c.amp })));

// ---- tide ---------------------------------------------------------------------

// Predicted tide in metres above MSL at a UTC instant. Unclamped: spring lows
// run below the model's MLLW floor and the caller must decide what to draw.
export function tideAt(utcMs) {
  if (!Number.isFinite(utcMs)) return 0;
  const a = meanLongitudes(utcMs);
  const dayMs = ((utcMs % 86400000) + 86400000) % 86400000;
  const t15 = dayMs / 3600000 * 15;
  let h = 0;
  for (const c of TIDE_CONSTITUENTS) {
    const at = term(c.name, a, t15);
    if (at) h += at[1] * c.amp * Math.cos((at[0] - c.phase) * DEG);
  }
  return Number.isFinite(h) ? h : 0;
}

// Tide clamped to a band, with what the clamp removed. `range` is the model's
// [MLLW, MHHW] relative to MSL (bed.js TIDE_RANGE).
export function clampTide(tideM, range) {
  const lo = range[0], hi = range[1];
  const drawn = Math.min(hi, Math.max(lo, tideM));
  return { predicted: tideM, drawn, clamped: drawn !== tideM };
}

const TIDE_DIFF_MS = 10 * 60000;
const TIDE_SCAN_STEP_MS = 10 * 60000;
const GOLDEN_INV = (Math.sqrt(5) - 1) / 2;

// Instantaneous tide rate in metres per hour (central difference over ±10 min).
export function tideRateAt(utcMs) {
  if (!Number.isFinite(utcMs)) return 0;
  const hPlus = tideAt(utcMs + TIDE_DIFF_MS);
  const hMinus = tideAt(utcMs - TIDE_DIFF_MS);
  const rate = (hPlus - hMinus) / ((2 * TIDE_DIFF_MS) / 3600000);
  return Number.isFinite(rate) ? rate : 0;
}

// Golden-section extremum refinement on [loMs, hiMs] (~11 ms precision in 24 steps).
function refineTideExtremum(loMs, hiMs, kind) {
  let a = loMs, b = hiMs;
  let c = b - GOLDEN_INV * (b - a);
  let d = a + GOLDEN_INV * (b - a);
  let fc = tideAt(c);
  let fd = tideAt(d);
  const better = kind === 'high' ? (x, y) => x > y : (x, y) => x < y;
  for (let i = 0; i < 24; i++) {
    if (better(fc, fd)) {
      b = d; d = c; fd = fc;
      c = b - GOLDEN_INV * (b - a);
      fc = tideAt(c);
    } else {
      a = c; c = d; fc = fd;
      d = a + GOLDEN_INV * (b - a);
      fd = tideAt(d);
    }
  }
  const mid = 0.5 * (a + b);
  return { kind, utcMs: Math.round(mid), tideM: tideAt(mid) };
}

function formatTimeLocal(utcMs) {
  const p = siteParts(utcMs);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

function scanTideExtrema(fromMs, toMs) {
  const out = [];
  let tPrev = fromMs - TIDE_SCAN_STEP_MS;
  let hPrev = tideAt(tPrev);
  let tCurr = fromMs;
  let hCurr = tideAt(tCurr);
  for (let tNext = fromMs + TIDE_SCAN_STEP_MS; tNext <= toMs + TIDE_SCAN_STEP_MS; tNext += TIDE_SCAN_STEP_MS) {
    const hNext = tideAt(tNext);
    let kind = null;
    if (hCurr >= hPrev && hCurr > hNext) kind = 'high';
    else if (hCurr <= hPrev && hCurr < hNext) kind = 'low';
    if (kind) {
      const ext = refineTideExtremum(tPrev, tNext, kind);
      if (!out.length || Math.abs(ext.utcMs - out[out.length - 1].utcMs) > 60000) {
        out.push(ext);
      }
    }
    tPrev = tCurr; hPrev = hCurr;
    tCurr = tNext; hCurr = hNext;
  }
  return out;
}

// Tide direction, arrow, rate, and next turning point ahead of `utcMs`.
// Scans up to 24 h ahead (covering mixed-semidiurnal stands where a minor turn
// flattens out, while normally returning the turn within 1–16 h).
export function tideTrendAt(utcMs, { slackRateMPerH = 0.03 } = {}) {
  if (!Number.isFinite(utcMs)) {
    return { rateMPerH: 0, state: 'slack', arrow: '\u2192', next: null };
  }
  const rateMPerH = tideRateAt(utcMs);
  const thresh = Number.isFinite(slackRateMPerH) && slackRateMPerH >= 0 ? slackRateMPerH : 0.03;
  const state = rateMPerH > thresh ? 'rising' : rateMPerH < -thresh ? 'falling' : 'slack';
  const arrow = state === 'rising' ? '\u2191' : state === 'falling' ? '\u2193' : '\u2192';
  const candidates = scanTideExtrema(utcMs, utcMs + 24 * 3600000);
  const found = candidates.find((e) => e.utcMs > utcMs + 30000) || null;
  const next = found
    ? { kind: found.kind, utcMs: found.utcMs, tideM: found.tideM, timeLocal: formatTimeLocal(found.utcMs) }
    : null;
  return { rateMPerH, state, arrow, next };
}

// Full Pacific local calendar day (`00:00` to next day `00:00` wall time) so
// 23-hour spring-forward and 25-hour fall-back DST days span `[0, 1]` cleanly.
export function tideDayCurve(utcMs, { stepMinutes = 15, tideRange = null } = {}) {
  if (!Number.isFinite(utcMs)) {
    return { dateStr: '', startMs: 0, endMs: 0, samples: [], extrema: [] };
  }
  const p = siteParts(utcMs);
  const z = (n) => String(n).padStart(2, '0');
  const dateStr = `${p.year}-${z(p.month)}-${z(p.day)}`;
  const startMs = parseClock(`${dateStr}T00:00`);
  const nextDayUtc = new Date(Date.UTC(p.year, p.month - 1, p.day + 1, 12, 0, 0));
  const nextDateStr = `${nextDayUtc.getUTCFullYear()}-${z(nextDayUtc.getUTCMonth() + 1)}-${z(nextDayUtc.getUTCDate())}`;
  const endMs = parseClock(`${nextDateStr}T00:00`);
  const spanMs = Math.max(1, endMs - startMs);
  const stepMs = Math.max(1, Number.isFinite(stepMinutes) && stepMinutes > 0 ? stepMinutes : 15) * 60000;

  const samples = [];
  for (let t = startMs; t <= endMs; t += stepMs) {
    const tideM = tideAt(t);
    const clamped = tideRange ? clampTide(tideM, tideRange).clamped : false;
    samples.push({ utcMs: t, frac: (t - startMs) / spanMs, tideM, clamped });
  }
  if (!samples.length || samples[samples.length - 1].utcMs < endMs) {
    const tideM = tideAt(endMs);
    const clamped = tideRange ? clampTide(tideM, tideRange).clamped : false;
    samples.push({ utcMs: endMs, frac: 1, tideM, clamped });
  }

  const extrema = scanTideExtrema(startMs, endMs)
    .filter((e) => e.utcMs >= startMs && e.utcMs <= endMs)
    .map((e) => ({
      kind: e.kind,
      utcMs: e.utcMs,
      frac: (e.utcMs - startMs) / spanMs,
      tideM: e.tideM,
      timeLocal: formatTimeLocal(e.utcMs),
    }));

  return { dateStr, startMs, endMs, samples, extrema };
}

// ---- calendar -----------------------------------------------------------------

// Wall-clock parts in the site's time zone. Intl carries the DST rules, so
// nothing here hard-codes an offset.
const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: SITE.tz, hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric',
});
export function siteParts(utcMs) {
  const o = {};
  for (const p of partsFmt.formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') o[p.type] = Number(p.value);
  }
  return o;
}
function siteOffsetMs(utcMs) {
  const p = siteParts(utcMs);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

export function monthKeyAt(utcMs) {
  return MONTH_KEYS[siteParts(utcMs).month - 1];
}

// Parse a #date= value to a UTC instant in ms, or null.
//   2026-08-15            noon Pacific on that day
//   2026-08-15T07:30      Pacific wall time
//   2026-08-15T14:30Z     an explicit instant (Z or a numeric offset)
//   now                   the current instant
// A bare date means local noon, not midnight: a reader who types a day wants
// daylight on screen.
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?$/i;
export function parseClock(raw, nowMs = Date.now()) {
  const v = String(raw ?? '').trim();
  if (!v) return null;
  if (v.toLowerCase() === 'now') return nowMs;
  const m = DATE_RE.exec(v);
  if (!m) return null;
  const [, Y, Mo, D, hh, mm, ss, zone] = m;
  const hasTime = hh !== undefined;
  const wall = Date.UTC(+Y, +Mo - 1, +D, hasTime ? +hh : 12, hasTime ? +mm : 0, ss ? +ss : 0);
  if (!Number.isFinite(wall)) return null;
  // Reject impossible dates (2026-02-31 would otherwise roll into March).
  const back = new Date(wall);
  if (back.getUTCMonth() !== +Mo - 1 || back.getUTCDate() !== +D) return null;
  if (zone) {
    if (/^z$/i.test(zone)) return wall;
    const sign = zone[0] === '-' ? -1 : 1;
    const digits = zone.slice(1).replace(':', '');
    return wall - sign * (+digits.slice(0, 2) * 60 + +digits.slice(2)) * 60000;
  }
  // Pacific wall time → UTC. Two passes settle the offset across a DST edge.
  let utc = wall - siteOffsetMs(wall);
  utc = wall - siteOffsetMs(utc);
  return utc;
}

// The canonical #date= string for an instant: Pacific wall time to the minute.
export function formatClock(utcMs) {
  const p = siteParts(utcMs);
  const z = (n) => String(n).padStart(2, '0');
  return `${p.year}-${z(p.month)}-${z(p.day)}T${z(p.hour)}:${z(p.minute)}`;
}

// ---- sun ----------------------------------------------------------------------

// Solar azimuth (degrees clockwise from true north) and elevation (degrees
// above the geometric horizon, no refraction) at a UTC instant. NOAA's
// low-precision algorithm; good to a few hundredths of a degree this century.
export function sunAt(utcMs, site = SITE) {
  const d = utcMs / 86400000 - 10957.5;                 // days from J2000.0
  const g = mod360(357.529 + 0.98560028 * d) * DEG;     // mean anomaly
  const q = mod360(280.459 + 0.98564736 * d);           // mean longitude
  const L = mod360(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
  const e = (23.439 - 0.00000036 * d) * DEG;            // obliquity
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = mod360(280.46061837 + 360.98564736629 * d);
  const H = (mod360(gmst + site.lon) * DEG) - ra;       // local hour angle
  const lat = site.lat * DEG;
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
  const az = Math.atan2(-Math.sin(H) * Math.cos(dec),
    Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H));
  return { azimuth: mod360(az / DEG), elevation: el / DEG };
}

// The direction the scene was lit from before the clock: toward the sun, in
// stage coordinates (x along-shore, y up, z shore-normal). At Second Peak this
// is a sun 38 degrees up at a true bearing of about 191.
export const AUTHORED_SUN_STAGE = Object.freeze((() => {
  const v = [-0.45, 0.42, -0.28];
  const n = Math.hypot(...v);
  return v.map((c) => c / n);
})());

// The lowest sun the light direction follows. Below this the direction holds
// its bearing at the floor: a light from under the horizon turns the
// shaders' back-lighting terms on for every upward face, and the scene has no
// night to draw yet. The readout still reports the true elevation.
export const SUN_LIGHT_FLOOR_DEG = 2;

// A sun (azimuth clockwise from true north, elevation) as a unit vector
// toward it in a break's stage frame. `profile` carries the stage's own
// compass basis (pp_geo_profiles.js stageAlongENU / stageShoreENU), so this
// is a change of basis, the same one buildings and paths use.
export function sunStageDir(sun, profile, floorDeg = SUN_LIGHT_FLOOR_DEG) {
  const el = Math.max(sun.elevation, floorDeg) * DEG;
  const az = sun.azimuth * DEG;
  const e = Math.cos(el) * Math.sin(az), n = Math.cos(el) * Math.cos(az), u = Math.sin(el);
  const [ax, ay] = profile.stageAlongENU;
  const [sx, sy] = profile.stageShoreENU;
  const v = [e * ax + n * ay, u, e * sx + n * sy];
  const len = Math.hypot(...v);
  return (Number.isFinite(len) && len > 0) ? v.map((c) => c / len) : [...AUTHORED_SUN_STAGE];
}

// The night light (v1, 2026-12-10). The scene has no night yet: with the sun
// down the clock leaves a dim, sunless day. For a screensaver that runs all
// night that is a dull picture, so as the sun sets the light is handed over to
// one constant lamp, the direction the scene was lit from before the clock
// (AUTHORED_SUN_STAGE). It is a pretence and is named as one in the readout.
// 0 with the sun 10 degrees up or more, 1 from 2 degrees down to any depth
// below, smooth between, so dusk and dawn cross-fade instead of jumping.
export function nightLightAmount(elevationDeg) {
  if (!Number.isFinite(elevationDeg)) return 0;
  const x = Math.min(1, Math.max(0, (10 - elevationDeg) / 8));
  return x * x * (3 - 2 * x);
}

// The light direction with the night light blended in: the sun's own stage
// direction by day, the constant lamp by night, a unit vector throughout.
export function litDirection(sunStage, amount, lamp = AUTHORED_SUN_STAGE) {
  const k = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0));
  const v = [0, 1, 2].map((i) => sunStage[i] * (1 - k) + lamp[i] * k);
  const len = Math.hypot(...v);
  return (Number.isFinite(len) && len > 1e-6) ? v.map((c) => c / len) : [...lamp];
}

// How much of the sun itself shows: 1 at the horizon and above, 0 by the end
// of civil twilight (6 degrees under), smooth between. Drives the sky glow
// and the glitter path; the light direction is sunStageDir's business.
export function sunVisibility(elevationDeg) {
  if (!Number.isFinite(elevationDeg)) return 1;
  const x = Math.min(1, Math.max(0, (elevationDeg + 6) / 6));
  return x * x * (3 - 2 * x);
}

// ---- the clock ----------------------------------------------------------------

// Everything the page needs from one instant. `tideRange` is optional; with
// it the result says what the model can draw and whether that is a clamp.
export function clockState(utcMs, { tideRange = null } = {}) {
  const tideM = tideAt(utcMs);
  const sun = sunAt(utcMs);
  return {
    utcMs,
    date: formatClock(utcMs),
    monthKey: monthKeyAt(utcMs),
    tide: tideRange ? clampTide(tideM, tideRange) : { predicted: tideM, drawn: tideM, clamped: false },
    sun,
    daylight: sun.elevation > -0.833,   // the standard sunrise/sunset altitude
  };
}
