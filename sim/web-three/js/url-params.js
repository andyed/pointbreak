import { WATER_PARAM_KEYS } from './water-detail.js';
import { DEFAULT_VIS } from './model-js.js';

// Public permalink contract for web-three. The app intentionally reads the
// fragment only: static hosting never needs to receive or round-trip state.
export function readHashParams(hash = globalThis.location?.hash || '') {
  return new URLSearchParams(String(hash).replace(/^#/, ''));
}

// A spot, camera or display choice still opens today's ocean. Keep the raw
// parser separate for hash comparisons and writing. Treat unknown flags as
// authored experiments so old captures never acquire a network dependency.
const VIEW_KEYS = new Set([
  'preset', 'cam', 'controls', 'hud', 'q', 'surfer', 'board', 'look',
  'section', 'audio', 'vis', 'screensaver', 'nightlight',
  // Breaking water is a look, not an ocean: a link that only picks it still
  // opens today's sea (docs/BREAKING_WATER_SPEC.md).
  'waterDetail', 'waterCrest', 'waterFoam', 'waterSpray',
]);
export function readSceneParams(hash) {
  const params = readHashParams(hash);
  for (const [key, value] of params) {
    if (key === 'date' && value.trim().toLowerCase() === 'now') continue;
    if (!VIEW_KEYS.has(key)) return params;
  }
  params.set('day', 'live');
  params.set('date', 'now');
  return params;
}

// `controls` is the product-facing name. `hud` remains a compatibility alias
// for older captures and embeds. An explicit modern value wins over legacy
// state, and either explicit surface overrides Tour's clean-screen default.
export function shouldShowControls(params, { tour = false } = {}) {
  const controls = params.get('controls');
  if (controls === '1') return true;
  if (controls === '0') return false;
  if (params.has('hud')) return params.get('hud') !== '0';
  return !tour;
}

export function parseSpeedParam(value, fallback = 1) {
  if (value === null || value === '') return fallback;
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, 0), 4);
}

// A missing, invalid or out-of-range display gain returns to physical scale.
export function parseVisualGain(value) {
  const gain = Number.parseFloat(value);
  return Number.isFinite(gain) && gain > 0 && gain <= 8 ? gain : DEFAULT_VIS;
}

// Crest-clock wrap ramp width (#wrapw / #wrapl, EXPERIMENT 2026-09-01). The
// shader ramps in seconds (crestClockS); these two flags name the width in
// the units the artifact is judged in. `wrapw` = metres, nominal at c = LAM/T
// (the shipped 2.4 s was quoted as ~14 m that way); `wrapl` = a fraction of
// LAM, which at c = LAM/T is the same fraction of T in seconds and so scales
// with the site's period. `wrapl` wins if both are present. Absent, zero,
// negative or non-finite -> null, the shipped width.
export function parseWrapWidth(wrapw, wrapl) {
  const lam = Number.parseFloat(wrapl);
  if (wrapl !== null && wrapl !== undefined && Number.isFinite(lam) && lam > 0) return { lam };
  const metres = Number.parseFloat(wrapw);
  if (wrapw !== null && wrapw !== undefined && Number.isFinite(metres) && metres > 0) return { metres };
  return null;
}
// The spec in seconds for the current period. 0 = shipped (u_wrapS off).
export function wrapWidthSeconds(spec, T, LAM) {
  if (!spec || !Number.isFinite(T) || !(T > 0) || !Number.isFinite(LAM) || !(LAM > 0)) return 0;
  const s = Number.isFinite(spec.lam) ? spec.lam * T : spec.metres * T / LAM;
  return Number.isFinite(s) && s > 0 ? s : 0;
}

// ---------------------------------------------------------------------------
// Writing the permalink back
// ---------------------------------------------------------------------------
// Only ROUND-TRIP params are written. The hash carries three kinds of thing
// (CONTROLS.md): controls a reader changes through the UI, and instrument /
// A-B-revert / feature flags that are typed into a URL deliberately. Writing
// the second kind back would bury a shared link in flags the sharer never
// chose, and re-applying them live would mean re-baking the reef on every
// keystroke. So the writer covers controls only, and everything else stays
// boot-only and out of the emitted hash.
//
// Order is fixed and matches CONTROLS.md's table rather than insertion order,
// so the same view always serialises to the same string — otherwise two people
// on the same screen produce different links and neither can tell why.
export const ROUND_TRIP_PARAMS = [
  'preset', 'cam', 'date', 'day', 'month', 'h0', 'tide', 'fog', 'bank', 'burnoff',
  'bed', 'vis', 'surfer', 'board', 'look', 'section', 'audio', 'speed', 'controls',
  'screensaver',
  // Breaking water: profile, then only the channels that differ from it. They
  // must stay in this list: a key outside it is boot-only, and editing one
  // would reload the page and restart the ocean (water-detail.js).
  'waterDetail', 'waterCrest', 'waterFoam', 'waterSpray',
];

// Values equal to these are omitted: a default-state view must serialise to a
// bare URL, or every link a reader copies carries noise they did not set.
// The URL records what the reader CHOSE, not what they were handed. Trade-off
// taken knowingly: if a shipped default ever changes, an old link that omitted
// it changes meaning too. That is the cost of short, honest links, and it is
// why anything an author pins deliberately (a capture, an essay embed) should
// keep writing the value explicitly rather than relying on the default.
// Month is deliberately NOT in this table — see the note inside it.
const OMIT_WHEN = {
  // board=0 is the shipped kinematic rider: he IS the breakpoint and cannot be
  // beaten. Any non-zero value is a reader's choice and must survive a link.
  board: '0', look: '0',
  surfer: '0', section: '0', audio: '0', speed: '1', bed: 'reef', vis: '1',
  screensaver: '0',
  preset: 'secondpeak', cam: 'free',
  // fog=1 IS the shipped image (a pure multiplier on the aerial-perspective
  // density), bank=0 the uniform layer, burnoff=0 no morning envelope.
  fog: '1', bank: '0', burnoff: '0',
  // NO month entry, deliberately. Live has no month and ANY
  // month is a reader's choice and must survive a copied link. A january
  // entry sat here while a global default month shipped (2026-08-16,
  // reverted) and would now silently drop January from every permalink
  // that deliberately chose it.
};

// `snapshot` is a plain {param: value} bag; null/undefined/'' means "not set".
// Returns the fragment WITHOUT a leading '#', empty string for a default view.
export function writeHashParams(snapshot = {}) {
  const out = new URLSearchParams();
  for (const key of ROUND_TRIP_PARAMS) {
    const raw = snapshot[key];
    // Not `!raw`: speed=0 and h0=0 are real values that must survive. Only
    // genuinely absent things are skipped.
    if (raw === null || raw === undefined || raw === '') continue;
    const v = String(raw);
    if (OMIT_WHEN[key] === v) continue;
    out.set(key, v);
  }
  return out.toString();
}

// The boot-only params of a fragment, normalised to a stable comparable string.
// Unknown keys are treated as boot-only: an unrecognised param is more likely a
// flag this function has not been taught about than something safe to ignore.
export function bootOnlyParams(hash = '') {
  const p = readHashParams(hash);
  const kept = [...p.entries()]
    .filter(([k]) => !ROUND_TRIP_PARAMS.includes(k) && k !== 'hud')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return kept.map(([k, v]) => `${k}=${v}`).join('&');
}

// Whether a hash edit needs a full reload rather than a live re-apply.
//
// It compares the two fragments rather than inspecting only the new one. The
// asymmetry matters and cost a bug: editing #month=july&m4=0 down to
// #month=august applies live, but m4Enabled was set at BOOT and applyLiveParams
// never touches it — so the app keeps m4=0 while the URL claims the default.
// Removing a boot-only flag has to reload for the same reason adding one does.
export function needsReloadForHash(nextHash = '', prevHash = '') {
  return bootOnlyParams(nextHash) !== bootOnlyParams(prevHash);
}

// Renderer-only visual-fidelity probe. The default stays the shipped image;
// named values make matched captures reviewable without numeric flag lore.
export function parseFidelityLook(value) {
  const key = String(value || '').toLowerCase();
  if (key === 'foam') return 1;
  if (key === 'full') return 2;
  return 0;
}

// A look edit must leave the viewer's current orbit and live forcing alone.
// Compare both directions so removing a water override also takes this path.
export function isWaterOnlyEdit(nextHash, previousHash) {
  const rest = hash => {
    const p = readHashParams(hash);
    for (const key of Object.values(WATER_PARAM_KEYS)) p.delete(key);
    p.sort();
    return p.toString();
  };
  return rest(nextHash) === rest(previousHash);
}
