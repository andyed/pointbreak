// Procedural surf audio: one noise voice per nearby crest, shaped by the same
// model the water is drawn from. No samples, no assets.
//
// Default is OFF and stays off until asked. This runs inside a public essay
// where the sim is embedded in iframes; sound that starts on the first stray
// click is a bug, not a feature.
//
// Audit 2026-08-10 fixed five things in the first pass:
//   1. all four voices shared one buffer and started together, so they were
//      phase-locked copies — four correlated sources comb-filter into a
//      mono-ish hiss instead of four wave voices. Each now starts at its own
//      random offset.
//   2. the brown-noise buffer was scaled x3.5 with no normalisation, so peaks
//      clipped. It is measured and normalised now.
//   3. distance ignored the along-shore axis entirely (only z and camera
//      height), so a crest 500 m up the point was as loud as one in front.
//   4. four voices near full gain summed past unity into the destination.
//      A limiter now sits before output.
//   5. the underwater test was `camera.y < 1.0`. main.js already computes the
//      real thing against the JS twin of the surface; it is passed in.
import { breakLine, reefWindow, coastCurve, rayS, rayPhase, wavePhaseAt, swellPhi, setEnv, setEnvAt, LAM } from './model-js.js';

const VOICE_COUNT = 4;
const BUFFER_SECONDS = 6;      // long enough that the loop is not audible
const TIME_CONST = 0.1;        // parameter smoothing; avoids zipper noise

// Backported from mavericks/src/audio.js:
// Cancels the main limiter's automatic makeup gain (measured offline, -2 dB).
export const LIMITER_TRIM = 0.79;
// Same for the safety limiter where main + deep buses meet (measured offline, -0.7 dB).
export const SAFETY_TRIM = 0.92;
// Sub-60 Hz deep bus: parallel to the main limiter so energy a phone/laptop
// speaker can't play never pumps or turns down the main surf mix, while
// full-range speakers and subs feel the weight of breaking sets.
export const DEEP = Object.freeze({
  floorHz: 24,
  topHz: 55,
  ceilingDb: -10,
  trim: 0.75,
});

// r: aggregate breaking roar 0..1 from nearby crests. Underwater adds rumble.
export function deepLevel(r, under) {
  if (under) return 1.8;
  const k = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
  return 0.15 + 1.45 * k;
}

let audioCtx = null;
let voices = [];
let masterGain = null;
let deepBus = null;
let deepGain = null;
let limiter = null;
let safetyLimiter = null;
let built = false;
let enabled = false;
let away = false;
let visibilityWired = false;

function buildBrownNoise(ctx) {
  // Brown noise: integrated white, which is the spectral slope of distant surf.
  // Generated once, then normalised — the running sum wanders, so the peak is
  // not knowable in advance and a fixed gain either clips or is inaudible.
  const n = Math.floor(ctx.sampleRate * BUFFER_SECONDS);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    d[i] = last;
    const a = Math.abs(last);
    if (a > peak) peak = a;
  }
  const norm = peak > 1e-6 ? 0.9 / peak : 1;
  for (let i = 0; i < n; i++) d[i] *= norm;
  return buf;
}

function targetMasterLevel() {
  return enabled && !away ? 0.5 : 0.0;
}

function applyMasterLevel(tau = 0.08) {
  if (!built || !audioCtx) return;
  const lvl = targetMasterLevel();
  const now = audioCtx.currentTime;
  masterGain.gain.setTargetAtTime(lvl, now, tau);
  if (deepBus) deepBus.gain.setTargetAtTime(lvl, now, tau);
}

function wireVisibility() {
  if (visibilityWired || typeof document === 'undefined' || !document.addEventListener) return;
  visibilityWired = true;
  away = Boolean(document.hidden);
  document.addEventListener('visibilitychange', () => {
    away = Boolean(document.hidden);
    applyMasterLevel(0.05);
  });
}

function build() {
  if (built) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  audioCtx = new AC();
  wireVisibility();

  // Safety limiter where main + deep buses meet, trimmed for Chrome's auto makeup gain.
  safetyLimiter = audioCtx.createDynamicsCompressor();
  safetyLimiter.threshold.value = -1;
  safetyLimiter.knee.value = 0;
  safetyLimiter.ratio.value = 20;
  safetyLimiter.attack.value = 0.001;
  safetyLimiter.release.value = 0.1;
  const safetyTrim = audioCtx.createGain();
  safetyTrim.gain.value = SAFETY_TRIM;
  safetyLimiter.connect(safetyTrim);
  safetyTrim.connect(audioCtx.destination);

  // Main mix bus: gentle low shelf (+5 dB under 140 Hz) + fast limiter + makeup trim.
  const lowShelf = audioCtx.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 140;
  lowShelf.gain.value = 5;

  limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.15;

  const limiterTrim = audioCtx.createGain();
  limiterTrim.gain.value = LIMITER_TRIM;

  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0;            // faded in only when enabled
  masterGain.connect(lowShelf);
  lowShelf.connect(limiter);
  limiter.connect(limiterTrim);
  limiterTrim.connect(safetyLimiter);

  // Parallel sub-60 Hz deep bus (mavericks/src/audio.js): joins after the main
  // limiter so infrasonic/sub energy never pumps the main surf voices.
  deepBus = audioCtx.createGain();
  deepBus.gain.value = 0;
  const deepHp = audioCtx.createBiquadFilter();
  deepHp.type = 'highpass';
  deepHp.frequency.value = DEEP.floorHz;
  deepHp.Q.value = 0.7;
  const deepComp = audioCtx.createDynamicsCompressor();
  deepComp.threshold.value = DEEP.ceilingDb;
  deepComp.knee.value = 6;
  deepComp.ratio.value = 12;
  deepComp.attack.value = 0.01;
  deepComp.release.value = 0.3;
  const deepTrim = audioCtx.createGain();
  deepTrim.gain.value = DEEP.trim;
  deepBus.connect(deepHp);
  deepHp.connect(deepComp);
  deepComp.connect(deepTrim);
  deepTrim.connect(safetyLimiter);

  const noise = buildBrownNoise(audioCtx);
  for (let i = 0; i < VOICE_COUNT; i++) {
    const source = audioCtx.createBufferSource();
    source.buffer = noise;
    source.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    filter.Q.value = 0.7;

    const gain = audioCtx.createGain();
    gain.gain.value = 0;

    const panner = audioCtx.createStereoPanner
      ? audioCtx.createStereoPanner() : audioCtx.createGain();

    source.connect(filter); filter.connect(gain);
    gain.connect(panner); panner.connect(masterGain);

    // decorrelate: same buffer, independent phase, so the voices sum as four
    // sources rather than one loud one
    source.start(0, Math.random() * BUFFER_SECONDS);
    voices.push({ source, filter, gain, panner });
  }

  // Deep-layer voice: decorrelated brown noise, 24 dB/oct lowpass at 55 Hz.
  const deepSource = audioCtx.createBufferSource();
  deepSource.buffer = noise;
  deepSource.loop = true;
  const deepLp1 = audioCtx.createBiquadFilter();
  deepLp1.type = 'lowpass';
  deepLp1.frequency.value = DEEP.topHz;
  deepLp1.Q.value = 0.7;
  const deepLp2 = audioCtx.createBiquadFilter();
  deepLp2.type = 'lowpass';
  deepLp2.frequency.value = DEEP.topHz;
  deepLp2.Q.value = 0.7;
  deepGain = audioCtx.createGain();
  deepGain.gain.value = 0;
  deepSource.connect(deepLp1);
  deepLp1.connect(deepLp2);
  deepLp2.connect(deepGain);
  deepGain.connect(deepBus);
  deepSource.start(0, Math.random() * BUFFER_SECONDS);

  built = true;
  return true;
}

export function isAudioEnabled() { return enabled; }

// Must be called from a user gesture the first time: browsers suspend a
// context created without one, and a suspended context never produces sound.
export function setAudioEnabled(on) {
  if (on && !build()) return false;
  enabled = Boolean(on) && built;
  if (!built) return false;
  if (enabled && audioCtx.state === 'suspended') audioCtx.resume();
  applyMasterLevel(0.08);
  return enabled;
}

export function toggleAudio() { return setAudioEnabled(!enabled); }

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// `camera` is any object with a .position in STAGE coordinates (main.js hands
// in the eye converted from world space). `rightStage`, when given, is the
// screen-right direction in the same frame; the pan follows it so a zipper
// that is screen-left sounds left whatever the world's handedness.
export function updateAudio(camera, t, P, camUnder = false, rightStage = null) {
  if (!enabled || !built || audioCtx.state !== 'running') return;

  const camX = camera.position.x, camZ = camera.position.z;
  const camY = Math.max(camera.position.y, 0);
  const w = 2 * Math.PI / P.T, k = 2 * Math.PI / LAM;
  const cc = coastCurve(camX, P);
  const phi = swellPhi(P);
  const sp = Math.max(Math.sin(phi), 0.05), cp = Math.max(Math.cos(phi), 0.05);
  const xfoldCam = P.aframe >= 0.5 ? Math.abs(camX) : camX;

  // M6 part 3, step 3 (2026-08-13): the crest solve runs on rayPhase, the same
  // injection contract as the rider (model-js m4RideSolve) — P.phaseFn when the
  // Psi bake is live, the frozen-LAM plane wave otherwise. The legacy branch
  // below is EXACTLY the old closed-form arithmetic (phase = k*S there, so the
  // divisions cancel); the Psi branch has no closed form and inverts the phase
  // numerically. Both inversions are monotone: phase increases shoreward in z
  // (Psi is monotone non-decreasing, tests/dispersion.test.js) and the crest
  // label increases down-point along the authored line.
  const nCam = Math.floor((w * t - wavePhaseAt(camX, camZ, t, P)) / (2 * Math.PI));

  // Bisect wavePhaseAt(camX, z, t) = target for z (crest's world z at the camera's
  // station). Returns null when the crest is off the modeled span.
  const solveZ = (target) => {
    let lo = camZ - 600, hi = camZ + 400;
    let flo = wavePhaseAt(camX, lo, t, P) - target, fhi = wavePhaseAt(camX, hi, t, P) - target;
    if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;
    for (let i = 0; i < 40; i++) {
      const mid = 0.5 * (lo + hi), f = wavePhaseAt(camX, mid, t, P) - target;
      if (flo * f <= 0) { hi = mid; fhi = f; } else { lo = mid; flo = f; }
    }
    return 0.5 * (lo + hi);
  };
  // Where the crest meets the authored break line: scan for a bracket of
  // wavePhaseAt(x, zb(x), t) = target, then bisect. The zipper position.
  const solveXZip = (target) => {
    const xLo = (P.stageStart ?? -110), xHi = (P.stageEnd ?? 290);
    const g = (x) => wavePhaseAt(x, breakLine(x, P), t, P) - target;
    let prevX = xLo, prevF = g(xLo);
    for (let x = xLo + 8; x <= xHi + 8; x += 8) {
      const xc = Math.min(x, xHi);
      const f = g(xc);
      if (Number.isFinite(prevF) && Number.isFinite(f) && prevF * f <= 0) {
        let lo = prevX, hi = xc, flo = prevF;
        for (let i = 0; i < 30; i++) {
          const mid = 0.5 * (lo + hi), fm = g(mid);
          if (flo * fm <= 0) hi = mid; else { lo = mid; flo = fm; }
        }
        return 0.5 * (lo + hi);
      }
      prevX = xc; prevF = f;
      if (xc >= xHi) break;
    }
    return null;
  };

  let roarSum = 0;
  for (let i = 0; i < VOICE_COUNT; i++) {
    const n = nCam - 1 + i;
    const v = voices[i];

    const target = w * t - 2 * Math.PI * n;
    let zCrest, xZip;
    if (P.phaseFn) {
      zCrest = solveZ(target);
      xZip = solveXZip(target);
      if (zCrest === null || xZip === null) {
        // crest off the modeled span: fade the voice rather than guessing
        v.gain.gain.setTargetAtTime(0, audioCtx.currentTime, TIME_CONST);
        continue;
      }
    } else {
      // this crest's world z at the CAMERA's station, solved in the contour frame
      const sCrest = target / k;
      zCrest = (sCrest - xfoldCam * sp) / cp - cc;
      // where this crest's zipper currently is along the shore (break line is
      // contourZ = 0, so rayS reduces to x*sin(phi) there)
      xZip = sCrest / sp;
    }

    // Breaking state is evaluated at the CREST's own station, not the
    // camera's: on a peeling wave the break position slides along x, and
    // reading it at camX made every voice report the same peel phase.
    const zb = breakLine(xZip, P);
    const brk = reefWindow(xZip, P) * smoothstep(-6, 14, zCrest - zb);

    // group envelope rides the metric RAY coordinate through the ONE shared
    // setEnv twin (2026-08-13 cg unification; 2026-08-18 set-phase anchor —
    // the voice must swell when the drawn set does, so the anchor cannot be
    // re-derived here). rayS(camX, zCrest) equals the legacy sCrest
    // identically in the plane-wave branch, and stays the envelope's metric
    // label under Psi.
    const sMetric = rayS(camX, zCrest, P);
    const env = setEnvAt(camX, zCrest, t, P);

    // full 3-D distance: the along-shore term was missing, which made a crest
    // hundreds of metres up the point as loud as one directly in front
    const dx = xZip - camX, dz = camZ - zCrest;
    const dist = Math.sqrt(dx * dx + dz * dz + camY * camY);
    const distAtten = dist > 15 ? 15 / dist : 1;

    // Size audit 2026-08-11: loudness never saw H0 — a 2.5 m day crashed at
    // 0.7 m volume. Calibrated to 1.0 at the 1.5 m model-card day.
    const sizeAmp = 0.45 + 0.55 * Math.min(P.H0 / 1.5, 2.0);
    let gain = (brk * 0.85 + 0.02) * env * distAtten * sizeAmp / VOICE_COUNT;
    roarSum += brk * env * distAtten * sizeAmp;
    let freq = 120 + brk * 1800;
    if (P.xi > 0.5) freq *= 0.6;          // plunging: heavier, lower crash
    if (camUnder) { freq = Math.min(freq, 300); gain *= 0.5; }

    v.gain.gain.setTargetAtTime(gain, audioCtx.currentTime, TIME_CONST);
    v.filter.frequency.setTargetAtTime(freq, audioCtx.currentTime, TIME_CONST);
    if (v.panner.pan) {
      // zipper - eye, projected on screen-right (stage frame); legacy world-x
      // when no right vector is supplied (instrument/back-compat path).
      const lateral = rightStage
        ? dx * rightStage.x + (zCrest - camZ) * rightStage.z
        : dx;
      const pan = Math.max(-1, Math.min(1, lateral / 50)) * distAtten;
      v.panner.pan.setTargetAtTime(pan, audioCtx.currentTime, TIME_CONST);
    }
  }
  if (deepGain) {
    const roar = Math.min(1, roarSum / Math.max(1, VOICE_COUNT * 0.5));
    const dl = deepLevel(roar, camUnder) * (P.xi > 0.5 ? 1.15 : 1.0);
    deepGain.gain.setTargetAtTime(dl, audioCtx.currentTime, TIME_CONST);
  }
}
