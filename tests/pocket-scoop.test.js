// The pocket scoop (#scoop=1, roadmap item lip-to-trough-curve): a review flag,
// default OFF. Three claims are pinned here.
//
// 1. Flag off is today's shader. Every scoop line sits under POCKET_SCOOP, so
//    resolving that one define away leaves no scoop symbol in the text the
//    default boot compiles, and the one #else branch is the shipped join.
// 2. The GLSL and its JS twin are the same functions. The GLSL bodies of
//    pocketScoopWindow / pocketScoopReach are translated to JS here and
//    evaluated against the model-js exports over a grid, so a retune of one
//    side that forgets the other fails.
// 3. The slide cannot fold the grid. Its own gradient along the ray has an
//    analytic bound (model-glsl.js derives it), checked here against the
//    shipped constants, and the composed displacement is evaluated over every
//    preset's period and card size, the H0 and tide range the controls allow,
//    the full skew range and a range of bed slopes, with the linear-theory
//    wavenumber and shoaling from dispersion.js. No such fold test existed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODEL_GLSL } from '../shared/model-glsl.js';
import { SURFACE_GLSL } from '../web-three/js/shaders.js';
import { PRESETS } from '../shared/params.js';
import { wavenumberAt, shoaledHeight, breakingDepth, GAMMA } from '../web-three/js/dispersion.js';
import {
  pocketScoopWindow, pocketScoopReach,
  SCOOP_S, SCOOP_AK_REF, SCOOP_GAIN_MAX, SCOOP_W_NORM,
} from '../web-three/js/model-js.js';

const MAIN = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');

// Resolve ONE define. Other directives pass through untouched, nesting is
// tracked so an inner #ifdef/#endif pair cannot close the outer block.
function resolveDefine(src, name, defined) {
  const out = [];
  const stack = [];   // each: { mine, keep }
  const emitting = () => stack.every((s) => s.keep);
  for (const line of src.split('\n')) {
    const t = line.trim();
    const m = t.match(/^#(ifdef|ifndef)\s+(\w+)/);
    if (m) {
      const mine = m[2] === name;
      const keep = mine ? (m[1] === 'ifdef') === defined : true;
      stack.push({ mine, keep });
      if (!mine && emitting()) out.push(line);
      continue;
    }
    if (/^#else\b/.test(t)) {
      const top = stack[stack.length - 1];
      if (top.mine) { top.keep = !top.keep; continue; }
      if (emitting()) out.push(line);
      continue;
    }
    if (/^#endif\b/.test(t)) {
      const top = stack.pop();
      if (!top.mine && emitting()) out.push(line);
      continue;
    }
    if (emitting()) out.push(line);
  }
  assert.equal(stack.length, 0, 'unbalanced #ifdef');
  return out.join('\n');
}

test('flag off compiles no scoop term: every line sits under POCKET_SCOOP', () => {
  for (const [name, src] of Object.entries({ MODEL_GLSL, SURFACE_GLSL })) {
    const off = resolveDefine(src, 'POCKET_SCOOP', false);
    assert.doesNotMatch(off, /scoop/i, `${name}: a scoop symbol survives with the define off`);
    const on = resolveDefine(src, 'POCKET_SCOOP', true);
    assert.match(on, /scoop/i, `${name}: the define guards nothing`);
  }
  // The one #else branch is the shipped front/rear join, verbatim.
  const off = resolveDefine(SURFACE_GLSL, 'POCKET_SCOOP', false).replace(/\s+/g, '');
  assert.ok(off.includes('join*=bodyPhase>=0.0?1.0-smoothstep(depth-0.03,depth+0.16,bodyFrac):1.0-smoothstep(0.025,0.085,-bodyFrac);'),
    'the default build lost the shipped body join');
});

test('the flag is boot-only, default off, and reaches every surface consumer', () => {
  assert.match(MAIN, /const SCOOP_BUILD = \(\(\) => \{\s*const v = parseFloat\(readHashParams\(\)\.get\('scoop'\)\);\s*return Number\.isFinite\(v\) && v > 0;/);
  assert.match(MAIN, /const SCOOP_DEFINES = SCOOP_BUILD \? \{ POCKET_SCOOP: 1 \} : \{\};/);
  // the grid, spray, curtain, ribbon, plume and the curlProbe instrument all
  // take SECTION_DEFINES; the rider's GPU query takes the scoop define itself
  assert.match(MAIN, /BREAKING_BUILD \? \{ BREAKING_BODY: 1, BORE: 1 \} : \{\},\s*SCOOP_DEFINES\);/);
  assert.match(MAIN, /makeSurfaceQuery\(renderer, uniforms, Object\.assign\([^;]*SCOOP_DEFINES\)\);/);
  assert.match(MAIN, /u_scoop:\s*\{ value: 0 \}/);
  assert.match(MAIN, /scoop: SCOOP_BUILD \? uniforms\.u_scoop\.value : 0,/);
});

// ---- GLSL -> JS translation of the two scoop functions ---------------------
function glslConst(name) {
  const m = MODEL_GLSL.match(new RegExp(`const float ${name}\\s*=\\s*([-0-9.eE]+);`));
  assert.ok(m, `missing GLSL constant ${name}`);
  return Number(m[1]);
}
function glslFunction(name) {
  const start = MODEL_GLSL.indexOf(`float ${name}(`);
  assert.ok(start >= 0, `missing GLSL function ${name}`);
  let depth = 0, i = MODEL_GLSL.indexOf('{', start);
  const open = i;
  for (; i < MODEL_GLSL.length; i++) {
    if (MODEL_GLSL[i] === '{') depth++;
    else if (MODEL_GLSL[i] === '}' && --depth === 0) break;
  }
  const params = MODEL_GLSL.slice(MODEL_GLSL.indexOf('(', start) + 1, MODEL_GLSL.indexOf(')', start))
    .split(',').map((p) => p.trim().split(/\s+/).pop());
  const body = MODEL_GLSL.slice(open + 1, i)
    .replace(/\/\/.*$/gm, '')
    .replace(/\bfloat\s+(\w+)\s*=/g, 'let $1 =');
  assert.doesNotMatch(body, /\b(vec[234]|int|bool|float)\b/, `${name}: translator handles float scalars only`);
  const consts = ['PI', 'SCOOP_S', 'SCOOP_AK_REF', 'SCOOP_GAIN_MAX', 'SCOOP_W_NORM'];
  const helpers = {
    mod: (x, y) => x - y * Math.floor(x / y),
    clamp: (x, a, b) => Math.min(Math.max(x, a), b),
    smoothstep: (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); },
    max: Math.max, min: Math.min, sqrt: Math.sqrt, abs: Math.abs,
  };
  const vals = consts.map((c) => (c === 'PI' ? Math.PI : glslConst(c)));
  // eslint-disable-next-line no-new-func
  return new Function(...Object.keys(helpers), ...consts, ...params, body)
    .bind(null, ...Object.values(helpers), ...vals);
}

test('the JS twin carries the shader constants', () => {
  assert.equal(SCOOP_S, glslConst('SCOOP_S'));
  assert.equal(SCOOP_AK_REF, glslConst('SCOOP_AK_REF'));
  assert.equal(SCOOP_GAIN_MAX, glslConst('SCOOP_GAIN_MAX'));
  assert.equal(SCOOP_W_NORM, glslConst('SCOOP_W_NORM'));
  // the normaliser really makes the window peak at 1, at u = 1/3
  assert.ok(Math.abs(SCOOP_W_NORM * (1 / 3) ** 3 * (2 / 3) ** 6 - 1) < 1e-12);
  assert.match(MAIN, /Math\.min\(Number\.parseFloat\(h\.get\('scoop'\)\), 1\.3\)/,
    'main.js clamps #scoop to a different cap than SCOOP_GAIN_MAX');
});

test('GLSL and JS twin agree: pocketScoopWindow and pocketScoopReach', () => {
  const wG = glslFunction('pocketScoopWindow');
  const rG = glslFunction('pocketScoopReach');
  let n = 0;
  for (let p = -4 * Math.PI; p <= 4 * Math.PI; p += 0.0137) {
    assert.equal(pocketScoopWindow(p), wG(p), `window differs at phase ${p}`);
    n++;
  }
  for (const a of [0, 0.05, 0.4, 1.1, 2.5, 6])
    for (const k of [0, 0.02, 0.07, 0.13, 0.3, 1])
      for (const ex of [0, 0.5, 0.7, 0.95, 1.3, 3])
        for (const pl of [-0.2, 0, 0.4, 1, 1.5])
          for (const g of [-1, 0, 0.5, 1, 1.4, 3]) {
            assert.equal(pocketScoopReach(a, k, ex, pl, g), rG(a, k, ex, pl, g),
              `reach differs at (${a}, ${k}, ${ex}, ${pl}, ${g})`);
            n++;
          }
  assert.ok(n > 6000);
  // NaN in, zero out (house rule), on both sides
  assert.equal(pocketScoopReach(NaN, 0.1, 1, 1, 1), 0);
  assert.equal(rG(NaN, 0.1, 1, 1, 1), 0);
});

test('window: crest apex and trough centre fixed, back face untouched', () => {
  assert.equal(pocketScoopWindow(0), 0);
  assert.equal(pocketScoopWindow(-Math.PI), 0);
  assert.equal(pocketScoopWindow(Math.PI), 0);
  for (let p = 0; p <= Math.PI; p += 0.01) assert.equal(pocketScoopWindow(p), 0, `back face moved at ${p}`);
  // zero slope at both ends of the front face (no kink where it starts/stops)
  const e = 1e-4;
  assert.ok(pocketScoopWindow(-e) < 1e-9);
  assert.ok(pocketScoopWindow(-Math.PI + e) < 1e-9);
  // periodic
  for (const p of [-2.1, -1.3, -0.4]) assert.ok(Math.abs(pocketScoopWindow(p) - pocketScoopWindow(p + 6 * Math.PI)) < 1e-9);
});

// ---- fold bound --------------------------------------------------------------
// max |dW/du| on u in [0, 1], numerically, from the twin (== the GLSL, above).
function maxWindowSlope() {
  let m = 0;
  const N = 200000;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    const s = Math.abs(pocketScoopWindow(-u1 * Math.PI) - pocketScoopWindow(-u0 * Math.PI)) * N;
    if (s > m) m = s;
  }
  return m;
}
const SKEW_MAX = (() => {
  const m = MODEL_GLSL.match(/clamp\(excess\*skewGain, 0\.0, ([0-9.]+)\)/);
  assert.ok(m, 'the skew clamp moved');
  return Number(m[1]);
})();
const SKEW_GAIN = (() => Number(MODEL_GLSL.match(/float skewGain = mix\(([0-9.]+),/)[1]))();

test('analytic bound: the slide alone cannot fold the grid at any allowed gain', () => {
  const wMax = maxWindowSlope();
  assert.ok(Math.abs(wMax - 5.150) < 0.01, `max |W'| = ${wMax}; update the bound in model-glsl.js`);
  // |d(slide)/ds| <= gain * S * (1 + skewMax) * max|W'| / pi
  const perGain = SCOOP_S * (1 + SKEW_MAX) * wMax / Math.PI;
  assert.ok(Math.abs(perGain - 0.738) < 0.005, `per-gain bound ${perGain.toFixed(3)} (documented 0.74)`);
  assert.ok(SCOOP_GAIN_MAX * perGain < 1.0, `bound at the gain cap is ${(SCOOP_GAIN_MAX * perGain).toFixed(3)}`);
});

// One ray through the break, seaward to shoreward. Linear-theory k and
// shoaling over a planar bed, the model's own depth-limited amplitude and
// breaking excess, the forward-pitch skew, then the composed slide. Returns the
// smallest dz/ds of s -> s + slide(s) (slide < 0 is back toward the crest).
function minJacobian({ T, H0, xi, tide, slope, gain, clock }) {
  const omega = 2 * Math.PI / T;
  const hb = breakingDepth(H0, T);
  const ds = 0.05;
  const s0 = -160, s1 = 90;
  const plunge = Math.min(Math.max((xi - 0.45) / 0.8, 0), 1);
  const pl = plunge * plunge * (3 - 2 * plunge);
  let phase = clock;   // carrier phase at s0; theta = clock - integral k ds
  let prevZ = null, minJ = Infinity, worst = null;
  for (let s = s0; s <= s1; s += ds) {
    const dep = Math.max(hb + tide - slope * s, 0.3);
    const k = wavenumberAt(omega, dep);
    phase -= k * ds;
    const Hsh = shoaledHeight(H0, T, dep);
    const Hlim = GAMMA * dep;
    const excess = Hsh / Math.max(Hlim, 0.05);
    const amp = 0.5 * Math.min(Hsh, Hlim);
    const skew = Math.min(Math.max(excess * SKEW_GAIN, 0), SKEW_MAX);
    const shape = phase - skew * (1 - Math.cos(phase));
    const slide = -pocketScoopReach(amp, k, excess, pl, gain) * pocketScoopWindow(shape);
    const z = s + slide;
    if (prevZ !== null) {
      const J = (z - prevZ) / ds;
      if (J < minJ) { minJ = J; worst = { s: +s.toFixed(2), dep: +dep.toFixed(2), excess: +excess.toFixed(2) }; }
    }
    prevZ = z;
  }
  return { minJ, worst };
}

test('composed slide never folds: presets x H0 x tide x slope x clock x skew range', () => {
  const H0s = [0.3, 0.7, 1.0, 1.5, 2.2, 3.0];
  const tides = [-0.862, 0, 0.764];
  const slopes = [1 / 60, 1 / 25, 1 / 12];
  const clocks = [0, 1.1, 2.3, 3.7, 5.0];
  let worst = { minJ: Infinity }, cases = 0;
  for (const [name, p] of Object.entries(PRESETS)) {
    for (const H0 of [p.H0, ...H0s]) for (const tide of tides) for (const slope of slopes)
      for (const clock of clocks) for (const gain of [1, SCOOP_GAIN_MAX]) {
        const r = minJacobian({ T: p.T, H0, xi: Math.max(p.xi, gain > 1 ? 3 : p.xi), tide, slope, gain, clock });
        cases++;
        // never folds at the cap; keeps a real margin at the nominal gain
        const floor = gain > 1 ? 0.0 : 0.25;
        assert.ok(r.minJ > floor, `${name} H0 ${H0} tide ${tide} slope ${slope.toFixed(3)} clock ${clock} gain ${gain}: `
          + `min dz/ds ${r.minJ.toFixed(3)} at ${JSON.stringify(r.worst)}`);
        if (gain === 1 && r.minJ < worst.minJ) worst = { ...r, name, H0, tide, slope, clock };
      }
  }
  assert.ok(cases > 3000, `only ${cases} cases`);
  // the bound the shader comment states holds with room at the nominal gain
  assert.ok(worst.minJ > 1 - 0.74 - 0.05, `nominal worst case ${worst.minJ.toFixed(3)} (${worst.name})`);
});

test('the slide is zero where the station is far from breaking', () => {
  // excess below 0.55: no reach, whatever the amplitude or gain
  for (const ex of [0, 0.3, 0.55]) assert.equal(pocketScoopReach(1.2, 0.1, ex, 1, 1), 0);
  // a spilling station keeps 0.55 of a plunging station's reach
  const sp = pocketScoopReach(1.2, 0.1, 1.2, 0, 1), pg = pocketScoopReach(1.2, 0.1, 1.2, 1, 1);
  assert.ok(Math.abs(sp / pg - 0.55) < 1e-12);
});
