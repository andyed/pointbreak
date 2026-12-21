// Breaking water: the settings contract (docs/BREAKING_WATER_SPEC.md, v1).
//
// A viewer picks a profile (Original, Natural, Big Day) and may then move three
// channels independently: crest breakup, foam depth, wave spray. This module is
// the whole data contract and nothing else: parsing, validation, resolving to
// requested percentages, and scaling to effective strengths. No renderer, no
// DOM, no imports, so El Niño Surfer can keep a local copy that passes the
// same cases (tests/fixtures/water-detail-cases.json).
//
// What is stored is INTENT (a base profile plus only the channels that differ
// from it), never the resolved numbers. A quality change or a recalibration
// then changes what is drawn without rewriting what the viewer asked for.

export const WATER_DETAIL_VERSION = 1;
export const WATER_CHANNELS = Object.freeze(['crest', 'foam', 'spray']);

// Requested percentages, 0 to 100. Proposed tuning values: spray starts lower
// than the other two so the face stays visible.
export const WATER_PROFILES = Object.freeze({
  original: Object.freeze({ label: 'Original', crest: 0, foam: 0, spray: 0 }),
  natural: Object.freeze({ label: 'Natural', crest: 50, foam: 55, spray: 35 }),
  'big-day': Object.freeze({ label: 'Big Day', crest: 85, foam: 90, spray: 65 }),
});

// Link keys. `waterDetail` carries the profile, the other three the overrides.
export const WATER_PARAM_KEYS = Object.freeze({
  profile: 'waterDetail', crest: 'waterCrest', foam: 'waterFoam', spray: 'waterSpray',
});

export const ORIGINAL_INTENT = Object.freeze({
  version: WATER_DETAIL_VERSION, profile: 'original', overrides: Object.freeze({}),
});

// Decimal only. Number() would also take '0x10', ' ' (as 0) and 'Infinity',
// none of which a person typing a percentage means.
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

// One channel value from a link or from storage: an integer 0..100, or null
// when the input is not a usable number (the caller then keeps the profile's
// value for that channel). Explicit zero is a real value and survives.
export function parseWaterPercent(raw) {
  let n;
  if (typeof raw === 'number') n = raw;
  else if (typeof raw === 'string' && DECIMAL.test(raw.trim())) n = Number(raw.trim());
  else return null;
  if (!Number.isFinite(n)) return null;
  // `+ 0` turns the -0 that Math.round(-0.2) leaves into 0.
  return Math.round(Math.min(100, Math.max(0, n))) + 0;
}

export function parseWaterProfile(raw) {
  if (typeof raw !== 'string') return null;
  const id = raw.trim().toLowerCase();
  return Object.hasOwn(WATER_PROFILES, id) ? id : null;
}

// Canonical intent: a known profile and only the channels that differ from it.
// Everything that hands out an intent goes through here, so two routes to the
// same look always compare and serialise the same.
export function normalizeWaterIntent(profile, overrides = {}) {
  const id = parseWaterProfile(profile) ?? 'original';
  const base = WATER_PROFILES[id];
  const kept = {};
  for (const ch of WATER_CHANNELS) {
    const v = parseWaterPercent(overrides?.[ch]);
    if (v !== null && v !== base[ch]) kept[ch] = v;
  }
  return { version: WATER_DETAIL_VERSION, profile: id, overrides: kept };
}

// Read a link. Takes a URLSearchParams (a fragment for Pointbreak, a query for
// the game). Returns null when the link says nothing valid about water, so the
// caller falls back to its own saved choice or to Original. Any one valid key
// makes the link a self-contained request resolved from Original: a link that
// only says waterFoam=70 means 0, 70, 0 whatever this device has saved.
export function waterIntentFromParams(params) {
  if (!params || typeof params.getAll !== 'function') return null;
  // A repeated key takes its last VALID value, so one bad copy cannot erase a
  // good one earlier in the link.
  const lastValid = (key, parse) => {
    let found = null;
    for (const raw of params.getAll(key)) {
      const v = parse(raw);
      if (v !== null) found = v;
    }
    return found;
  };
  const profile = lastValid(WATER_PARAM_KEYS.profile, parseWaterProfile);
  const overrides = {};
  let any = profile !== null;
  for (const ch of WATER_CHANNELS) {
    const v = lastValid(WATER_PARAM_KEYS[ch], parseWaterPercent);
    if (v !== null) { overrides[ch] = v; any = true; }
  }
  return any ? normalizeWaterIntent(profile ?? 'original', overrides) : null;
}

// Read a saved preference. An unsupported version is ignored as a whole rather
// than half-understood; unknown keys and unusable values are dropped singly.
export function waterIntentFromStored(stored) {
  if (!stored || typeof stored !== 'object' || stored.version !== WATER_DETAIL_VERSION) return null;
  const profile = parseWaterProfile(stored.profile);
  if (profile === null) return null;
  const overrides = stored.overrides && typeof stored.overrides === 'object' ? stored.overrides : {};
  return normalizeWaterIntent(profile, overrides);
}

// The requested percentages: the profile, with only the overridden channels
// replaced.
export function resolveWaterIntent(intent) {
  const { profile, overrides } = normalizeWaterIntent(intent?.profile, intent?.overrides);
  const base = WATER_PROFILES[profile];
  const out = {};
  for (const ch of WATER_CHANNELS) out[ch] = Object.hasOwn(overrides, ch) ? overrides[ch] : base[ch];
  return out;
}

// Three zeros must take the product's original rendering path, with no extra
// passes allocated. Renderers branch on this, not on the profile name: Big Day
// with every channel pulled to zero is Original too.
export function isOriginalWater(requested) {
  return WATER_CHANNELS.every((ch) => !(requested?.[ch] > 0));
}

// What the control shows: the profile's name, or Custom once a channel differs.
export function waterIntentLabel(intent) {
  const { profile, overrides } = normalizeWaterIntent(intent?.profile, intent?.overrides);
  return Object.keys(overrides).length ? 'Custom' : WATER_PROFILES[profile].label;
}

// Edits. Choosing a profile clears every override; moving one channel keeps
// the base profile and records only the difference.
export function selectWaterProfile(profile) {
  return normalizeWaterIntent(profile, {});
}
export function setWaterChannel(intent, channel, value) {
  const current = normalizeWaterIntent(intent?.profile, intent?.overrides);
  if (!WATER_CHANNELS.includes(channel)) return current;
  const v = parseWaterPercent(value);
  if (v === null) return current;
  return normalizeWaterIntent(current.profile, { ...current.overrides, [channel]: v });
}

// Link values for an intent, as strings, null where the key is left out.
// `explicitProfile` writes waterDetail=original too. The game's shared links
// need that (a link must beat a saved look); Pointbreak's fragment IS the
// state, so its default stays a bare URL.
export function waterIntentToParams(intent, { explicitProfile = false } = {}) {
  const { profile, overrides } = normalizeWaterIntent(intent?.profile, intent?.overrides);
  const out = {
    [WATER_PARAM_KEYS.profile]: profile !== 'original' || explicitProfile ? profile : null,
  };
  for (const ch of WATER_CHANNELS) {
    out[WATER_PARAM_KEYS[ch]] = Object.hasOwn(overrides, ch) ? String(overrides[ch]) : null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// From requested percentages to what a renderer may draw
// ---------------------------------------------------------------------------
// Each product reviews one maximum per channel (rim relief and foam thickness
// as fractions of local face height, spray as bursts per metre per simulation
// second), with optional sparse overrides keyed by break ID. A missing field
// falls back to the product value. A negative or non-finite maximum is
// rejected, not clamped: a bad calibration row should not draw anything.
export function waterCalibrationFor(product = {}, byBreak = {}, breakId = null) {
  const usable = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const local = breakId !== null && byBreak && Object.hasOwn(byBreak, breakId) ? byBreak[breakId] : null;
  const out = {};
  for (const ch of WATER_CHANNELS) out[ch] = usable(local?.[ch]) ?? usable(product?.[ch]) ?? 0;
  return out;
}

// Percentage -> fraction -> times the reviewed maximum -> device budget last.
// Per-section eligibility is the renderer's own multiply, applied where the
// section is known. `budget` is 0..1 per channel; it never touches `requested`,
// so dropping a quality tier and coming back restores the same look.
export function effectiveWaterStrengths(requested, maxima, budget = {}) {
  const out = {};
  for (const ch of WATER_CHANNELS) {
    const pct = parseWaterPercent(requested?.[ch]) ?? 0;
    const max = typeof maxima?.[ch] === 'number' && Number.isFinite(maxima[ch]) && maxima[ch] >= 0 ? maxima[ch] : 0;
    const b = budget?.[ch];
    const share = typeof b === 'number' && Number.isFinite(b) ? Math.min(1, Math.max(0, b)) : 1;
    out[ch] = (pct / 100) * max * share;
  }
  return out;
}
