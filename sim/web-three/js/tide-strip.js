// 24-hour Monterey tide strip + reef working-band status for #controlDrawer.
//
// Pure reef-tide helpers (`reefTideStatus`, `reefWorkingTideBand`) run without
// DOM or three.js so node tests can verify them directly against the fitted
// reef table and dispersion model. `createTideStrip` mounts the interactive 2D
// canvas inside `.clock-control` in the drawer (never over the 3D scene).

import { PRESETS } from '../../shared/params.js';
import { PP_DEPTH_DATA } from '../../data/model/pp_depth_patches.js';
import PP_REEF_FIT from '../../data/model/pp_reef_fit.json' with { type: 'json' };
import { GAMMA, shoaledHeight, breakingDepth } from './dispersion.js';
import { tideAt, clampTide, tideTrendAt, tideDayCurve } from './clock.js';

const MSL_ABOVE_NAVD88 = PP_DEPTH_DATA.mslAboveNavd88M;
const DEFAULT_TIDE_RANGE = PP_DEPTH_DATA.tideRangeM || [-0.862, 0.764];

// Water depth at or below which the fitted intertidal Purisima reef shelf is
// awash (0.15 m above the fitted wedge crest datum).
export const REEF_AWASH_DEPTH_M = 0.15;
// Effective cross-shore relief of the synthetic reef wedge (bed.js
// REEF_AMP_DEFAULT = 3.2 m plus half of the 1.2 m cross-shore bound fade):
// waves whose breaking depth exceeds `crestDepth + REEF_FLANK_RELIEF_M` trip
// seaward of the wedge toe before reaching the reef.
export const REEF_FLANK_RELIEF_M = 3.8;

// Opaque dark palette tokens. All text pairs clear the 8:1 project contrast
// floor against BG (#11161c): FOAM (#eef2f3) = 16.2:1, DIM (#c5c8be) = 10.7:1.
const BG = '#11161c';
const TEAL = '#4a8f85';
const TEAL_BRIGHT = '#6fd4c5';
const SAND = '#c9a86a';
const FOAM = '#eef2f3';
const DIM = '#c5c8be';

const sgn = (v, digits = 2) => `${v >= 0 ? '+' : '\u2212'}${Math.abs(v).toFixed(digits)}`;

function resolveReefRow(spotKey) {
  if (!spotKey) return null;
  const preset = PRESETS[spotKey] || null;
  const geoName = preset?.geoSpot || spotKey;
  const row = PP_REEF_FIT.spots?.[geoName] || null;
  return row && Number.isFinite(row.crestDepthM) ? { row, preset, geoName } : null;
}

// Evaluate whether waves break on the spot's fitted reef at `(H0, T, tideM)`.
// When `rawH0` is supplied (e.g. a seasonal p75 or live SC116 swell before the
// peel-floor clamp), it is tested so drowned low-swell high-tide states are
// reported honestly even when the visual peel floor holds `state.H0` up.
export function reefTideStatus({ spotKey, H0, T, tideM = 0, rawH0 = null } = {}) {
  const resolved = resolveReefRow(spotKey);
  const effH0 = Number.isFinite(rawH0) && rawH0 > 0 ? rawH0 : Number(H0);
  const periodS = Number(T);
  const tide = Number.isFinite(tideM) ? tideM : 0;
  if (!resolved || !Number.isFinite(effH0) || effH0 <= 0 || !Number.isFinite(periodS) || periodS <= 0) {
    return {
      onReef: true,
      reason: null,
      label: 'on reef',
      shortLabel: 'on reef',
      crestDepthM: null,
      breakingDepthM: null,
      swellH0: Number.isFinite(effH0) ? effH0 : 0,
    };
  }

  const { row } = resolved;
  const wl = MSL_ABOVE_NAVD88 + tide;
  const targetEl = Number.isFinite(row.targetEl) ? row.targetEl : (MSL_ABOVE_NAVD88 - row.crestDepthM);
  const crestDepth = wl - targetEl;
  const hb = breakingDepth(effH0, periodS);

  if (crestDepth <= REEF_AWASH_DEPTH_M) {
    return {
      onReef: false,
      reason: 'awash',
      label: 'off reef (reef crest awash)',
      shortLabel: 'crest awash',
      crestDepthM: crestDepth,
      breakingDepthM: hb,
      swellH0: effH0,
    };
  }

  if (shoaledHeight(effH0, periodS, crestDepth) < GAMMA * crestDepth) {
    return {
      onReef: false,
      reason: 'too-deep',
      label: `off reef (too deep for ${effH0.toFixed(1)} m swell)`,
      shortLabel: 'off reef',
      crestDepthM: crestDepth,
      breakingDepthM: hb,
      swellH0: effH0,
    };
  }

  if (hb > crestDepth + REEF_FLANK_RELIEF_M) {
    return {
      onReef: false,
      reason: 'too-shallow',
      label: 'off reef (breaks seaward of reef)',
      shortLabel: 'off reef',
      crestDepthM: crestDepth,
      breakingDepthM: hb,
      swellH0: effH0,
    };
  }

  return {
    onReef: true,
    reason: null,
    label: 'on reef',
    shortLabel: 'on reef',
    crestDepthM: crestDepth,
    breakingDepthM: hb,
    swellH0: effH0,
  };
}

// Sweep `tideRange` (default MLLW..MHHW, 17+ samples with bisection edge
// refinement) to find the tide interval `[minTideM, maxTideM]` where the break
// works on its reef at `(H0, T, rawH0)`.
export function reefWorkingTideBand({
  spotKey, H0, T, rawH0 = null, tideRange = DEFAULT_TIDE_RANGE, samples = 17,
} = {}) {
  const lo = tideRange[0], hi = tideRange[1];
  const n = Math.max(5, Math.floor(samples));
  const check = (t) => reefTideStatus({ spotKey, H0, T, tideM: t, rawH0 }).onReef;

  if (!resolveReefRow(spotKey)) {
    return { band: [lo, hi], minTideM: lo, maxTideM: hi, alwaysOff: false, fullRange: true };
  }

  let firstIdx = -1, lastIdx = -1;
  const grid = [];
  for (let i = 0; i < n; i++) {
    const t = lo + (hi - lo) * (i / (n - 1));
    const ok = check(t);
    grid.push({ t, ok });
    if (ok) {
      if (firstIdx < 0) firstIdx = i;
      lastIdx = i;
    }
  }

  if (firstIdx < 0) {
    return { band: null, minTideM: null, maxTideM: null, alwaysOff: true, fullRange: false };
  }

  let minTideM = grid[firstIdx].t;
  if (firstIdx > 0) {
    let a = grid[firstIdx - 1].t, b = grid[firstIdx].t;
    for (let k = 0; k < 10; k++) {
      const mid = 0.5 * (a + b);
      if (check(mid)) b = mid; else a = mid;
    }
    minTideM = b;
  }

  let maxTideM = grid[lastIdx].t;
  if (lastIdx < n - 1) {
    let a = grid[lastIdx].t, b = grid[lastIdx + 1].t;
    for (let k = 0; k < 10; k++) {
      const mid = 0.5 * (a + b);
      if (check(mid)) a = mid; else b = mid;
    }
    maxTideM = a;
  }

  const fullRange = firstIdx === 0 && lastIdx === n - 1;
  return {
    band: [minTideM, maxTideM],
    minTideM,
    maxTideM,
    alwaysOff: false,
    fullRange,
  };
}

// Mount the interactive 24-hour Monterey tide canvas inside `#controlDrawer`.
export function createTideStrip(canvas, { tideRange = DEFAULT_TIDE_RANGE, onSelectTime = null } = {}) {
  if (!canvas) return { update: () => {} };
  const ctx = canvas.getContext('2d');
  const pad = { l: 34, r: 10, t: 16, b: 17 };
  let W = 0, H = 0;
  let lastProps = null;
  let activeCurve = null;
  let dragCurve = null;
  let dragging = false;
  let lastScrubMs = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.round(rect.width) || canvas.clientWidth || 346;
    const nextH = Math.round(rect.height) || canvas.clientHeight || 88;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = nextW;
    H = nextH;
    const bw = Math.max(1, Math.round(W * dpr));
    const bh = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (lastProps) draw(lastProps);
  }

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resize).observe(canvas);
  }

  function scrubMsFromEvent(e) {
    const curve = dragCurve || activeCurve;
    if (!curve || !W) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const pw = Math.max(1, W - pad.l - pad.r);
    const frac = Math.min(1, Math.max(0, (x - pad.l) / pw));
    const rawMs = curve.startMs + frac * (curve.endMs - curve.startMs);
    // Snap to 5-minute steps and stay inside `[startMs, endMs - 60000]` so
    // dragging to the right edge stays at 23:55/23:59 of the active calendar
    // day instead of flipping the strip to tomorrow mid-drag.
    const snapped = Math.round(rawMs / 300000) * 300000;
    return Math.min(curve.endMs - 60000, Math.max(curve.startMs, snapped));
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!activeCurve) return;
    dragging = true;
    dragCurve = activeCurve;
    lastScrubMs = null;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    e.preventDefault();
    const ms = scrubMsFromEvent(e);
    if (ms !== null && onSelectTime) {
      lastScrubMs = ms;
      onSelectTime(ms, { dragging: true });
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const ms = scrubMsFromEvent(e);
    if (ms !== null && ms !== lastScrubMs && onSelectTime) {
      lastScrubMs = ms;
      onSelectTime(ms, { dragging: true });
    }
  });

  function finishDrag(e) {
    if (!dragging) return;
    const ms = scrubMsFromEvent(e) ?? lastScrubMs;
    dragging = false;
    dragCurve = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (ms !== null && onSelectTime) {
      onSelectTime(ms, { dragging: false });
    }
    lastScrubMs = null;
  }
  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  function updateAria(props, curve, refMs, work, status) {
    const spotLabel = PRESETS[props.spotKey]?.label || props.spotKey || 'Break';
    const trend = tideTrendAt(refMs);
    const predM = tideAt(refMs);
    const nextPart = trend.next
      ? `, next ${trend.next.kind} ${sgn(trend.next.tideM)} m at ${trend.next.timeLocal}`
      : '';
    const bandPart = work.alwaysOff
      ? `${spotLabel} ${status.label}`
      : `${spotLabel} ${status.onReef ? 'on reef' : status.label}`;
    const modePart = props.clockActive
      ? `${curve.dateStr} PT: tide ${sgn(predM)} m ${trend.state}${nextPart}`
      : `today ${curve.dateStr} PT (clock off, manual tide ${sgn(props.manualTideM ?? 0)} m)`;
    const label = `Monterey 24-hour tide curve, ${modePart}; ${bandPart}`;
    if (canvas.getAttribute('aria-label') !== label) {
      canvas.setAttribute('aria-label', label);
    }
  }

  function draw(props) {
    lastProps = props;
    if (!W || !H) {
      const rect = canvas.getBoundingClientRect();
      W = Math.round(rect.width) || 346;
      H = Math.round(rect.height) || 88;
      if (!canvas.width) {
        canvas.width = W;
        canvas.height = H;
      }
    }
    const refMs = Number.isFinite(props.clockMs) ? props.clockMs : Date.now();
    const curve = dragCurve || tideDayCurve(refMs, { stepMinutes: 10, tideRange });
    activeCurve = curve;
    if (!curve.samples.length) return;

    const pw = Math.max(40, W - pad.l - pad.r);
    const ph = Math.max(24, H - pad.t - pad.b);

    let minSample = tideRange[0], maxSample = tideRange[1];
    for (const s of curve.samples) {
      if (s.tideM < minSample) minSample = s.tideM;
      if (s.tideM > maxSample) maxSample = s.tideM;
    }
    if (props.clockActive && Number.isFinite(props.observedTideM)) {
      if (props.observedTideM < minSample) minSample = props.observedTideM;
      if (props.observedTideM > maxSample) maxSample = props.observedTideM;
    }
    const yMin = Math.min(tideRange[0] - 0.18, minSample - 0.14, -1.05);
    const yMax = Math.max(tideRange[1] + 0.18, maxSample + 0.16, 0.95);

    const sx = (frac) => pad.l + Math.min(1, Math.max(0, frac)) * pw;
    const sy = (m) => pad.t + ph - ((m - yMin) / Math.max(yMax - yMin, 0.1)) * ph;

    // 1. Opaque dark panel backing
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    // 2. Working tide band for the active break & swell (bed mode 0 = reef)
    const withReef = (props.bedShape || 0) === 0;
    const evalTideM = Number.isFinite(props.drawnTideM)
      ? props.drawnTideM
      : (props.clockActive ? clampTide(tideAt(refMs), tideRange).drawn : (props.manualTideM ?? 0));
    const work = withReef
      ? reefWorkingTideBand({
          spotKey: props.spotKey, H0: props.H0, T: props.T, rawH0: props.rawH0, tideRange,
        })
      : { band: [tideRange[0], tideRange[1]], minTideM: tideRange[0], maxTideM: tideRange[1], alwaysOff: false, fullRange: true };
    const status = withReef
      ? reefTideStatus({
          spotKey: props.spotKey, H0: props.H0, T: props.T, tideM: evalTideM, rawH0: props.rawH0,
        })
      : { onReef: true, reason: null, label: 'on reef', shortLabel: 'on reef' };

    updateAria(props, curve, refMs, work, status);

    if (work.band) {
      const yTop = sy(work.band[1]);
      const yBot = sy(work.band[0]);
      ctx.fillStyle = 'rgba(74, 143, 133, 0.17)';
      ctx.fillRect(pad.l, yTop, pw, Math.max(1, yBot - yTop));
      ctx.strokeStyle = 'rgba(111, 212, 197, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, yTop); ctx.lineTo(pad.l + pw, yTop);
      ctx.moveTo(pad.l, yBot); ctx.lineTo(pad.l + pw, yBot);
      ctx.stroke();
    }

    // 3. Time grid (00, 06, 12, 18, 24 PT) + datum lines (MHHW, MSL 0, MLLW)
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const ticks = [
      [0, '00'], [0.25, '06'], [0.5, '12'], [0.75, '18'], [1, '24'],
    ];
    ctx.strokeStyle = 'rgba(197, 200, 190, 0.12)';
    ctx.lineWidth = 1;
    for (const [f, lbl] of ticks) {
      const x = sx(f);
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.fillStyle = DIM;
      ctx.textAlign = f === 0 ? 'left' : f === 1 ? 'right' : 'center';
      ctx.fillText(lbl, x, H - 4);
    }

    // MSL (0 m) solid reference
    const yZero = sy(0);
    ctx.strokeStyle = 'rgba(197, 200, 190, 0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, yZero);
    ctx.lineTo(pad.l + pw, yZero);
    ctx.stroke();

    // [MLLW, MHHW] model clamp floor & ceiling dashed lines
    const yHi = sy(tideRange[1]);
    const yLo = sy(tideRange[0]);
    ctx.strokeStyle = 'rgba(201, 168, 106, 0.50)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pad.l, yHi); ctx.lineTo(pad.l + pw, yHi);
    ctx.moveTo(pad.l, yLo); ctx.lineTo(pad.l + pw, yLo);
    ctx.stroke();
    ctx.setLineDash([]);

    // Left gutter datum labels (all DIM #c5c8be on #11161c = 10.7:1 contrast)
    ctx.fillStyle = DIM;
    ctx.textAlign = 'right';
    ctx.fillText(`+${tideRange[1].toFixed(1)}`, pad.l - 4, yHi + 3);
    ctx.fillText('0', pad.l - 4, yZero + 3);
    ctx.fillText(`\u2212${Math.abs(tideRange[0]).toFixed(1)}`, pad.l - 4, yLo + 3);
    ctx.textAlign = 'left';

    // 4. Subtle water fill + 24h tide curve
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();

    ctx.beginPath();
    curve.samples.forEach((s, i) => {
      const x = sx(s.frac), y = sy(s.tideM);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(sx(1), pad.t + ph);
    ctx.lineTo(sx(0), pad.t + ph);
    ctx.closePath();
    ctx.fillStyle = 'rgba(74, 143, 133, 0.11)';
    ctx.fill();

    // Base curve (off-reef / full day)
    ctx.beginPath();
    curve.samples.forEach((s, i) => {
      const x = sx(s.frac), y = sy(s.tideM);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = work.band ? 'rgba(197, 200, 190, 0.45)' : 'rgba(201, 168, 106, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Highlighted curve segments where the drawn tide sits inside the reef's working band
    if (work.band) {
      ctx.save();
      const yTop = sy(work.band[1]) - 0.5;
      const yBot = sy(work.band[0]) + 0.5;
      // If the working band reaches MLLW/MHHW, a spring tide clamped to that
      // edge still draws at the band edge; otherwise clip strictly to the band.
      const clipTop = work.band[1] >= tideRange[1] - 0.01 ? pad.t : yTop;
      const clipBot = work.band[0] <= tideRange[0] + 0.01 ? pad.t + ph : yBot;
      ctx.beginPath();
      ctx.rect(pad.l, clipTop, pw, Math.max(0, clipBot - clipTop));
      ctx.clip();

      ctx.beginPath();
      curve.samples.forEach((s, i) => {
        const x = sx(s.frac), y = sy(s.tideM);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = props.clockActive ? TEAL_BRIGHT : TEAL;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // Manual tide line when clock is Off
    if (!props.clockActive && Number.isFinite(props.manualTideM)) {
      const ym = sy(props.manualTideM);
      ctx.strokeStyle = 'rgba(121, 220, 255, 0.45)';
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, ym);
      ctx.lineTo(pad.l + pw, ym);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    // 5. Active time vertical hairline (drawn BEFORE extrema text pills so no line crosses text)
    const spanMs = Math.max(1, curve.endMs - curve.startMs);
    const cursorFrac = Math.min(1, Math.max(0, (refMs - curve.startMs) / spanMs));
    const cx = sx(cursorFrac);
    const predTide = tideAt(refMs);
    const cy = Math.min(pad.t + ph, Math.max(pad.t, sy(predTide)));

    if (props.clockActive) {
      ctx.strokeStyle = 'rgba(238, 242, 243, 0.62)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, pad.t);
      ctx.lineTo(cx, pad.t + ph);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(197, 200, 190, 0.26)';
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, pad.t);
      ctx.lineTo(cx, pad.t + ph);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 6. High / Low extrema dots + non-overlapping high-contrast pills
    ctx.font = '650 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const placedBoxes = [];
    for (const ext of curve.extrema) {
      const ex = sx(ext.frac);
      const ey = Math.min(pad.t + ph - 2, Math.max(pad.t + 2, sy(ext.tideM)));
      ctx.beginPath();
      ctx.arc(ex, ey, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = ext.kind === 'high' ? FOAM : SAND;
      ctx.fill();

      const txt = `${ext.kind === 'high' ? 'H' : 'L'} ${sgn(ext.tideM)}`;
      const tw = ctx.measureText(txt).width;
      let lx = Math.min(pad.l + pw - tw - 2, Math.max(pad.l + 2, ex - tw / 2));
      let ly = ext.kind === 'high'
        ? Math.max(11, ey - 6)
        : Math.min(pad.t + ph - 3, ey + 12);
      if (ext.kind === 'low' && ey + 13 > pad.t + ph) {
        ly = Math.max(11, ey - 6);
      }

      const overlaps = (x0, yBase) => {
        const box = { x0: x0 - 3, x1: x0 + tw + 3, y0: yBase - 9, y1: yBase + 2 };
        return placedBoxes.some((b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1));
      };

      if (overlaps(lx, ly)) {
        const altY = ext.kind === 'high' ? Math.min(pad.t + ph - 3, ey + 12) : Math.max(11, ey - 6);
        if (!overlaps(lx, altY)) {
          ly = altY;
        } else {
          continue;
        }
      }

      placedBoxes.push({ x0: lx - 3, x1: lx + tw + 3, y0: ly - 9, y1: ly + 2 });
      ctx.fillStyle = BG;
      ctx.fillRect(lx - 2, ly - 8.5, tw + 4, 10.5);
      ctx.fillStyle = ext.kind === 'high' ? FOAM : DIM;
      ctx.fillText(txt, lx, ly);
    }

    // 7. Active time cursor dot (drawn on top of curve and pills)
    if (props.clockActive) {
      if (Number.isFinite(props.observedTideM)) {
        const obsY = Math.min(pad.t + ph, Math.max(pad.t, sy(props.observedTideM)));
        if (Math.abs(props.observedTideM - predTide) >= 0.04) {
          ctx.strokeStyle = '#79dcff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, obsY);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = FOAM;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, obsY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#79dcff';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = BG;
        ctx.stroke();
      } else {
        const clamped = clampTide(predTide, tideRange);
        if (clamped.clamped) {
          const cDrawnY = sy(clamped.drawn);
          ctx.beginPath();
          ctx.arc(cx, cDrawnY, 3.2, 0, Math.PI * 2);
          ctx.strokeStyle = SAND;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fillStyle = FOAM;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = BG;
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = BG;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = DIM;
      ctx.stroke();
    }
  }

  return { update: draw, resize };
}
