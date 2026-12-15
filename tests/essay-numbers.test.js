// The number gate for the essay (docs/figures/index.html), after El Niño
// Surfer's research/steamer-lane/check_essay_numbers.py.
//
// Every number the prose quotes is rebuilt here and must appear in the essay as
// written. A number comes from one of two places:
//
//   DATA   computed from the files the simulation itself reads (the preset
//          bank, the reef fit, the tide predictor against NOAA's predictions,
//          the climatology tables, the Sentinel-2 score table).
//   NOTE   pinned to a sentence in a research note. The gate checks the note
//          still says it, so the essay cannot drift from the note unnoticed and
//          the note cannot change without the essay hearing about it.
//
// A second pass strips the gated phrases from the prose and fails on any digit
// left over that is not on the short allowlist (dates, station ids, section and
// figure numbers, citation years, interface literals). A new sentence cannot
// quote a number without an entry here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { conditionsLead } from '../docs/figures/js/current-conditions.js';
import { PRESETS } from '../shared/params.js';
import { GAMMA } from '../web-three/js/dispersion.js';
import { tideAt } from '../web-three/js/clock.js';
import { PP_DEPTH_DATA } from '../data/model/pp_depth_patches.js';
import { MONTHLY_OCEAN_PCT } from '../data/climatology/pp_monthly_ocean.js';
import { WIND_SOURCE } from '../data/climatology/pp_wind_hourly.js';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const json = (rel) => JSON.parse(read(rel));

// ---- the prose, as a reader sees it -------------------------------------
const ENTITIES = {
  nbsp: ' ', thinsp: ' ', amp: '&', middot: '·', ndash: '–', mdash: '—', deg: '°',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', times: '×', minus: '−', sect: '§',
  alpha: 'α', beta: 'β', gamma: 'γ', xi: 'ξ', omega: 'ω', sup2: '²', radic: '√',
  asymp: '≈', ntilde: 'ñ', Oacute: 'Ó', lt: '<', gt: '>',
};
function proseOf(html) {
  let m = html.slice(html.indexOf('<header class="essay-header">'), html.indexOf('<footer>'));
  // Generated figures carry their own numbers from their own generators.
  m = m.replace(/<!-- GEN:(\S+) BEGIN[\s\S]*?<!-- GEN:\1 END -->/g, ' ');
  m = m.replace(/<!--[\s\S]*?-->/g, ' ');
  m = m.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, ' ');
  m = m.replace(/<[^>]+>/g, ' ');
  m = m.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
  m = m.replace(/&([a-zA-Z0-9]+);/g, (_, name) => {
    assert.ok(name in ENTITIES, `essay uses &${name}; which the number gate cannot read: add it to ENTITIES`);
    return ENTITIES[name];
  });
  return m.replace(/\s+/g, ' ');
}
const essay = read('docs/figures/index.html');
const prose = proseOf(essay);


test('the opening frame loads and reloads the same live scene as the full simulator', () => {
  const hero = essay.match(/<figure class="sim-figure hero-sim">([\s\S]*?)<\/figure>/)[1];
  assert.match(hero, /data-current-conditions/);
  const links = [...hero.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
  assert.equal(links.length, 3);
  assert.equal(links[0], links[1]);
  for (const link of links) {
    const params = new URLSearchParams(link.split('#')[1]);
    params.delete('controls');
    assert.deepEqual(Object.fromEntries(params), { preset: 'firstpeak', cam: 'cliff', day: 'live', date: 'now' });
  }
});

test('the lead reports the swell time in Pacific time and distinguishes cached and manual views', () => {
  const swell = { time: Date.parse('2026-12-15T00:00:00Z') / 1000, hs: 0.57, tp: 15.38 };
  const report = conditionsLead({ status: 'ok', swell, tide: -0.552 }).replace(/\s/g, ' ');
  assert.match(report, /Dec 14.*4:00 PM PST.*0.6 m.*15-second.*0.55 m below/);
  const cached = conditionsLead({ status: 'ok', swell: { ...swell, stale: true }, tide: 0.35 });
  assert.match(cached, /cached.*0.35.m above/);
  assert.match(conditionsLead({ status: 'down', swell }), /unavailable.*preset/);
  assert.match(conditionsLead({ status: 'manual', swell }), /custom scene/);
  assert.equal(conditionsLead({ status: 'loading' }), '');
});

// ---- DATA ----------------------------------------------------------------
const presets = Object.values(PRESETS);
const byAlpha = [...presets].sort((a, b) => a.alpha - b.alpha);
const byXi = [...presets].sort((a, b) => a.xi - b.xi);
const count = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const fit = json('data/model/pp_reef_fit.json').spots['Second Peak'];
const fieldVp = fit.fieldCells.map((c) => c.Vp);

// The tide predictor against NOAA's own hourly predictions, one RMS per day.
const NOAA = json('tests/fixtures/noaa_9413450_predictions.json');
const utc = (s) => Date.parse(`${s.replace(' ', 'T')}:00Z`);
const dayRms = Object.values(NOAA.days).map((rows) =>
  Math.sqrt(rows.reduce((a, [t, v]) => a + (tideAt(utc(t)) - v) ** 2, 0) / rows.length));

const oceanSrc = read('data/climatology/pp_monthly_ocean.js');
const [, y0, y1] = oceanSrc.match(/whole years (\d{4})-(\d{4})/);
const [, tp0, tp1] = oceanSrc.match(/interpolated spectral peak ([\d.]+)-([\d.]+) s/);
const [, siteDepth] = oceanSrc.match(/Ks\(T, ([\d.]+) m\)/);
const [, buoyKm] = read('data/climatology/pp_wind_hourly.js').match(/The buoy is (\d+) km/);

const s2 = json('qa/reef-fit/score.table.json').sentinel;
const s2main = s2.perCell.filter((c) => !c.supplementary);
const s2dates = new Set(s2main.map((c) => c.date)).size;
const s2spots = new Set(s2main.map((c) => c.spot)).size;

const data = {
  breaks_deck: `${cap(count[presets.length])} surf breaks`,
  breaks_body: `${count[presets.length]} named breaks`,
  peel_range: `from ${byAlpha[0].alpha}° to ${byAlpha.at(-1).alpha}°`,
  xi_range: `from ${byXi[0].xi} at ${byXi[0].label} to ${byXi.at(-1).xi} at ${byXi.at(-1).label}`,
  gamma: `about ${GAMMA} of the depth`,
  wedge: `${fit.crestDepthM.toFixed(2)} m below mean sea level and runs ${Math.round(fit.betaDeg)}° off the shore`,
  fit_gap: `a ${Math.round(fit.cardAlphaDeg)}° peel against a ${fit.targetDeg}° target`,
  fit_vp: `at ${Math.min(...fieldVp).toFixed(1)}–${Math.max(...fieldVp).toFixed(1)} m/s`,
  datum: `(${PP_DEPTH_DATA.mslAboveNavd88M} m)`,
  tide_days: `for ${count[dayRms.length]} days`,
  tide_rms: `within ${Math.min(...dayRms).toFixed(3)}–${Math.max(...dayRms).toFixed(3)} m RMS`,
  tide_cm: `to about ${Math.round(Math.max(...dayRms) * 100)} cm`,
  swell_pct: `${MONTHLY_OCEAN_PCT}th-percentile height`,
  swell_years: `from ${y1 - y0 + 1} years of the CDIP hindcast`,
  swell_period: `(${tp0}–${tp1} s)`,
  swell_depth: `read at ${Math.round(Number(siteDepth))} m depth`,
  wind: `NDBC buoy ${WIND_SOURCE.station}, ${WIND_SOURCE.years[0]}–${WIND_SOURCE.years[1]}`,
  wind_km: `a buoy ${buoyKm} km away`,
  s2_scope: `${count[s2dates]} Sentinel-2 satellite images and ${count[s2spots]} breaks`,
  s2_score: `${s2.score.plane.contradicted} of ${s2main.length} comparisons contradict the plane bed and ${s2.score.reef.contradicted} contradict the wedge`,
};

// ---- NOTE ----------------------------------------------------------------
// [phrase in the essay, note, sentence(s) the note must still carry]
const R = 'docs/research';
const notes = {
  sea_level_baseline: ['more than 65% of daylight hours', `${R}/SURF_SCIENCE_REFS.md`, ['more than 65% of daylight hours in the historical record']],
  sea_level_hours: ['50–65% of daylight hours', `${R}/SURF_SCIENCE_REFS.md`, ['50–65% with one foot of sea-level rise']],
  sea_level_break: ['a one-metre breaking wave on a 2% slope broke 19 m closer to shore with 38 cm of rise', `${R}/SURF_SCIENCE_REFS.md`, ['1 m breaking wave on a 2% slope', 'With 38 cm of rise', 'a 19 m shift toward shore']],
  sea_level_monterey: ['about 19 cm from 2026 to 2056', `${R}/SURF_SCIENCE_REFS.md`, ['0.26 ft in 2026 and 0.88 ft in 2056', '0.62 ft difference is about 19 cm from 2026 to 2056']],
  span_deck: ['along 1.6 km of Santa Cruz coast', `${R}/PP_MAP_GEOMETRY.md`, ['~1.6 km']],
  span_body: ['About 1.6 km of shore', `${R}/PP_MAP_GEOMETRY.md`, ['~1.6 km']],
  cliff: ['A cliff of 10–12 m', `${R}/assets/pleasure-point-2026-09-05/README.md`, ['10–12 m cliff']],
  plate_tide: ['read +0.32 m above mean sea level', `${R}/FIDELITY_AUDIT_2026-09-23.md`, ['tide obs +0.32']],
  plate_swell: ['gave 0.9 m of swell at 16.7 s', `${R}/FIDELITY_AUDIT_2026-09-23.md`, ['SC116 0.910 m / 16.67 s']],
  turn: ['turns 112° in about 550 m', `${R}/PP_MAP_GEOMETRY.md`, ['-54.8', '57.3', '~550 m']],
  bearing: ['averages about 45°', `${R}/PP_MAP_GEOMETRY.md`, ['mean ≈45°']],
  walker: ['surfable floor near 30°', 'docs/MODEL.md', ['practical floor near α ≈ 30°']],
  grid_xi: ['gives 0.11–0.44', `${R}/FIDELITY_AUDIT_2026-09-23.md`, ['ξ₀ 0.11–0.44']],
  flat: ['0.32 m RMS of relief on a slope of about 1°', 'docs/MODEL.md', ['0.32 m over submerged ground', '1.05° at Second Peak']],
  monterey: ['not the 40 km from Monterey', 'docs/MODEL.md', ['~40 km']],
  // The bend angles are notes; the ξ beside each is the preset bank's.
  bend: [`through 132° at Sewers (ξ ${PRESETS.sewers.xi})`, 'docs/CONTROLS.md', ['max bend 132°']],
  bend_sharks: [`and 12° at Sharks (ξ ${PRESETS.sharks.xi})`, 'docs/CONTROLS.md', [`Sharks (ξ ${PRESETS.sharks.xi}) moves 12°`]],
  clip: ['A 61-second surf-cam clip', `${R}/FIDELITY_AUDIT_2026-09-23.md`, ['60.8 s fixed-cam']],
  crest_obs: ['travel at 3.8–5.3 m/s', `${R}/SECONDPEAK_FIELDDAY_2026-09-24.md`, ['c 4.2–4.6 against 3.8–5.3 observed']],
  crest_model: ['The model gives 4.2–4.6 m/s', `${R}/SECONDPEAK_FIELDDAY_2026-09-24.md`, ['c 4.2–4.6 against 3.8–5.3 observed']],
  peel_obs: ['at about 4.7–5.1 m/s', `${R}/SURFLINE_CAM_POSE_2026-09-23.md`, ['Vp ≈ 4.7–5.1 m/s']],
  s2_plane: ['breaks 84–184 m shoreward of the foam', `${R}/SENTINEL2_LOCUS_2026-09-23.md`, ['84–184 m shoreward']],
  topanga: ['section averages of 31–53°', `${R}/TOPANGA_PEEL_ANGLE_2023.md`, ['31–53°']],
  raglan: ['from 0° to 69° in eight seconds', `${R}/SURF_SCIENCE_REFS.md`, ['69° occurs twice in eight seconds']],
  hook: ['reads 2.8 m where a USGS sonar map shows about 5.1 m', `${R}/OFR_2007_1270_EVIDENCE_2026-09-23.md`, ['2.8 m of interpolant where the swath reads 5.1 m']],
  double_shoal: ['overstates them by up to 7%', `${R}/FORCING_AUDIT_2026-09-23.md`, ['+7.2 % (T 15)']],
};

// Digits a reader meets that are not quantities of the model.
const ALLOW = [
  /Last updated \d+ \w+ \d{4}/, /5 September 2026, 11:12 PDT/, /15 August 2026/, /November 2026/,
  /15 January, 8 am/, /15 August, 4 pm/,
  /\b0[1-9] (?=[A-Z])/g, /section 0\d/g, /Fig\. \d/g, /Plate \d/g, /MODEL\.md §[\d.]+/,
  /NOAA station 9413450/g, /NDBC buoy 46092/g, /SC116/g, /38th Avenue/g, /Sentinel-2/g, /ODbL 1\.0/,
  /1964, p\. 72/, /Walker \(1974\)/, /Mead & Black \(2001\)/, /Ó Muircheartaigh \(1980\)/,
  /Integral Consulting 2023/, /Rennie 2009/, /Thompson et al\. 2021/, /McIntosh 2023/,
  // Formula subscripts and the experiment interface's starting values.
  /c g0/, /L 0/, /H 0/, /H₀Ks/, /√\(2h/, /Model time 42\.0 s/g, /\+0\.00 m relative to MSL/,
  /(?<=↗ |level\. )[123]\. /g,
];

test('every number the essay computes from data matches the data', () => {
  const missing = Object.entries(data).filter(([, phrase]) => !prose.includes(phrase));
  assert.deepEqual(missing.map(([k, v]) => `${k}: ${v}`), [],
    'the essay does not carry these phrases as the data now gives them');
});

test('every number the essay takes from a research note is still in that note', () => {
  const problems = [];
  for (const [key, [phrase, file, needles]] of Object.entries(notes)) {
    if (!prose.includes(phrase)) problems.push(`${key}: essay lacks "${phrase}"`);
    const note = read(file);
    for (const n of needles) if (!note.includes(n)) problems.push(`${key}: ${file} no longer says "${n}"`);
  }
  assert.deepEqual(problems, []);
});

test('the essay quotes no number that is not gated', () => {
  let rest = prose;
  const gated = [...Object.values(data), ...Object.values(notes).map((n) => n[0])];
  for (const phrase of gated.sort((a, b) => b.length - a.length)) rest = rest.split(phrase).join(' ');
  for (const pat of ALLOW) rest = rest.replace(pat, ' ');
  const loose = [...rest.matchAll(/.{0,40}\d.{0,25}/g)].map((m) => m[0].trim());
  assert.deepEqual(loose, [], 'ungated numbers: gate each in tests/essay-numbers.test.js or allowlist it');
});
