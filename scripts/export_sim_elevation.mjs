// Export a fixed-point surface-elevation time series from the model's CPU
// height path, for scripts/bench_wave_sets.py (the Duck lidar wave-set
// benchmark). Measurement only: nothing here tunes anything.
//
// WHAT THIS SAMPLES, AND WHAT IT DOES NOT
// oceanH() in web-three/js/model-js.js is the JS twin of the shader's HEIGHT
// path (carrier * set envelope + boil + chop + bore). It is not the drawn
// surface: the vertex shader displaces horizontally and throws the lip after
// ocean() runs, and this twin is the synthetic depthMix = 0 path. What the twin
// shares with the GPU by construction is the part this benchmark measures:
// the carrier period T and the set envelope (dF, setDepth) — setEnv() here is
// the MODEL-TWIN of the GLSL setEnv. A gauge that needed the drawn lip or the
// measured-depth shoaling would have to go through the browser instead.
//
// The gauge sits SEAWARD of the break line (--seaward metres) so the bore
// mound and post-break decay stay out of the trace.
//
// Usage: node scripts/export_sim_elevation.mjs --preset=secondpeak \
//          --dt=0.142857142857 --n=12574 [--x=80] [--seaward=40] [--t0=0]
// Prints one JSON object on stdout: { meta, eta: [...] }.
import { oceanH, breakLine, setVis, SET_DEPTH, LAM } from '../web-three/js/model-js.js';
import { PRESETS } from '../shared/params.js';
import { GAMMA } from '../web-three/js/dispersion.js';

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const body = a.replace(/^--/, ''), i = body.indexOf('=');
  return i < 0 ? [body, '1'] : [body.slice(0, i), body.slice(i + 1)];
}));
const num = (k, d) => {
  const v = flags[k] === undefined ? d : Number(flags[k]);
  if (!Number.isFinite(v)) { console.error(`bad --${k}`); process.exit(2); }
  return v;
};
const preset = flags.preset || 'secondpeak';
const p = PRESETS[preset];
if (!p) { console.error(`unknown preset ${preset}`); process.exit(2); }

const dt = num('dt', 1 / 7), n = num('n', 12574), t0 = num('t0', 0);
const x = num('x', 80), seaward = num('seaward', 40);

// Shipped runtime values, not the twin's legacy defaults: setDepth defaults to
// the pre-2026-08-18 zero floor when absent (see the setEnv header), and the
// benchmark is about what ships.
const P = {
  T: p.T, H0: p.H0, alphaRad: p.alpha * Math.PI / 180, xi: p.xi,
  sections: p.sections, dF: p.dF, chop: p.chop, aframe: p.aframe,
  setDepth: SET_DEPTH, setAnchor: 1,
};
setVis(1);   // physical amplitude; the exaggerated gain is a display choice

const zb = breakLine(x, P);
const z = zb - seaward;
const eta = new Array(n);
for (let i = 0; i < n; i++) {
  const h = oceanH(x, z, t0 + i * dt, P);
  eta[i] = Number.isFinite(h) ? Math.round(h * 1e5) / 1e5 : null;
}

process.stdout.write(JSON.stringify({
  meta: {
    source: 'web-three/js/model-js.js oceanH (CPU twin of the shader height path)',
    preset, label: p.label, T_s: p.T, H0_m: p.H0, dF_hz: p.dF, chop: p.chop,
    setDepth: SET_DEPTH, envelopeFloor: 1 - 2 * SET_DEPTH, vis: 1,
    setCycle_s: 1 / p.dF, displayWavelength_m: LAM,
    gauge: { x_m: x, z_m: Math.round(z * 1000) / 1000, seawardOfBreakLine_m: seaward },
    // The twin carries no bed, so the depth AT the gauge is not defined here.
    // The only depth the synthetic path implies is the depth-limited breaking
    // depth at the break line itself.
    breakingDepthAtLine_m: Math.round((p.H0 / GAMMA) * 1000) / 1000,
    depthAtGauge_m: null,
    dt_s: dt, n, t0_s: t0,
  },
  eta,
}));
