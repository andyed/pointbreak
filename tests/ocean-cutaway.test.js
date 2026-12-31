// Acceptance tests for bp-ocean-cutaway:
//   - bed:    measured Pleasure Point bed parity with bed.js + shared-model shoaling/clock
//   - motion: orbital loops at 3 depths compared against analytical linear wave theory
//   - reader: depth-probe speed (m/s) & pressure (kPa) readouts across depths & tides
//   - limit:  breaking-zone theory boundary enforced in model + stated in HTML caption
//   - ux:     all UI text/background pairs achieve >= 8:1 WCAG 2.x contrast

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  G,
  RHO,
  TAU,
  GAMMA,
  MSL_ABOVE_NAVD88,
  TIDE_RANGE,
  BREAK_ORDER,
  CUTAWAY_PALETTE,
  contrastRatio,
  waveNumber,
  columnCoefficients,
  sampleColumn,
  threeDepthComparison,
  bedElevAtCutaway,
  waterDepthAtCutaway,
  liveTideState,
  buildCutawayTransect,
  sampleTransectAt,
  sampleSurfaceAtCutaway,
  probeCutawayColumn,
} from '../shared/ocean-cutaway-model.js';
import { PRESETS } from '../shared/params.js';
import { shoaledHeight } from '../web-three/js/dispersion.js';
import { tideAt, clampTide } from '../web-three/js/clock.js';
import { registerHooks } from 'node:module';

test('shared/ocean-cutaway-model.js is pure JS with zero DOM or Three.js imports', () => {
  const src = readFileSync(new URL('../shared/ocean-cutaway-model.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /from\s+['"]three['"]|three\.module\.js/);
  assert.doesNotMatch(src, /\b(?:document|window|HTMLElement|HTMLCanvasElement)\b/);
});

test('waveNumber solves exact linear dispersion omega^2 = g k tanh(k h) to < 1e-9', () => {
  for (const T of [5, 8, 10, 12, 14, 15, 18, 22]) {
    const omega = TAU / T;
    const lhsTarget = omega * omega;
    for (const h of [0.25, 0.6, 1.5, 3.2, 5.5, 10, 25, 80, 200]) {
      const k = waveNumber(T, h);
      assert.ok(Number.isFinite(k) && k > 0, `non-positive k for T=${T}, h=${h}`);
      const rhs = G * k * Math.tanh(k * h);
      const relErr = Math.abs(rhs - lhsTarget) / lhsTarget;
      assert.ok(
        relErr < 1e-9,
        `dispersion mismatch at T=${T}s, h=${h}m: rhs=${rhs}, omega^2=${lhsTarget}, relErr=${relErr}`,
      );
    }
  }
  assert.ok(Number.isNaN(waveNumber(0, 5)));
  assert.ok(Number.isNaN(waveNumber(-10, 5)));
  assert.ok(Number.isNaN(waveNumber(14, 0)));
  assert.ok(Number.isNaN(waveNumber(14, -2)));
});

test('bp-ocean-cutaway#bed: pure seabed decoder matches bed.js across all 7 Pleasure Point breaks', async () => {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'three') {
        return {
          url: new URL('../web-three/vendor/three.module.js', import.meta.url).href,
          shortCircuit: true,
        };
      }
      return nextResolve(specifier, context);
    },
  });
  const bed = await import('../web-three/js/bed.js');
  assert.equal(BREAK_ORDER.length, 7);
  const coords = [
    [0, -220],
    [0, -120],
    [0, -45],
    [0, 0],
    [0, 45],
    [-40, -60],
    [35, -30],
  ];
  for (const key of BREAK_ORDER) {
    const spotName = PRESETS[key].geoSpot;
    for (const bedShape of [0, 1, 2]) {
      for (const [x, z] of coords) {
        const ours = bedElevAtCutaway(key, x, z, bedShape);
        const ref = bed.bedElevBlended(spotName, x, z, bedShape);
        assert.ok(
          Math.abs(ours - ref) < 1e-6,
          `${key} (${spotName}) bedShape=${bedShape} at (${x},${z}): ours=${ours} vs bed.js=${ref}`,
        );
      }
    }
  }
});

test('bp-ocean-cutaway#motion: orbital loops at 3 depths over Second Peak match linear wave theory, shrink with depth, and flatten at the bed', () => {
  const tr = buildCutawayTransect({ preset: 'secondpeak', tide: 0 });
  assert.equal(tr.spotName, 'Second Peak');
  assert.ok(tr.zBreak !== null && Number.isFinite(tr.zBreak), 'Second Peak should have a finite zBreak');

  // Pick a measured shoaling column seaward of breaking over Second Peak's shelf.
  const zTest = Math.min(-110, tr.zBreak - 45);
  const st = sampleTransectAt(tr, zTest);
  assert.ok(st.wet && !st.inBreakingZone, `expected wet pre-break station at z=${zTest}`);
  assert.ok(st.depth > 2.0, `expected >2 m measured depth at z=${zTest}, got ${st.depth}`);

  const H = st.Hsh;
  const T = tr.T;
  const h = st.depth;
  const a = H / 2;
  const k = waveNumber(T, h);

  // Compare size at three depths: surface (y = 0), mid-water (y = -0.5 h), seabed (y = -h).
  const { surface, mid, bed: atBed } = threeDepthComparison(H, T, h);
  assert.ok(surface && mid && atBed, 'expected valid column coefficients at all three depths');

  const expectedHoriz = (y) => (a * Math.cosh(k * (y + h))) / Math.sinh(k * h);
  const expectedVert = (y) => (a * Math.sinh(k * (y + h))) / Math.sinh(k * h);

  for (const [name, y, coeff] of [
    ['surface', 0, surface],
    ['mid-water', -0.5 * h, mid],
    ['seabed', -h, atBed],
  ]) {
    assert.ok(
      Math.abs(coeff.horizontal - expectedHoriz(y)) < 1e-12,
      `${name} horizontal semi-axis ${coeff.horizontal} != analytical ${expectedHoriz(y)}`,
    );
    assert.ok(
      Math.abs(coeff.vertical - expectedVert(y)) < 1e-12,
      `${name} vertical semi-axis ${coeff.vertical} != analytical ${expectedVert(y)}`,
    );
  }

  // Loops shrink monotonically from surface -> mid-water -> seabed.
  assert.ok(surface.horizontal > mid.horizontal && mid.horizontal > atBed.horizontal);
  assert.ok(surface.vertical > mid.vertical && mid.vertical > atBed.vertical);

  // Aspect ratio b_vert / a_horiz = tanh(k(y+h)) flattens monotonically toward the bed.
  const aspectSurface = surface.vertical / surface.horizontal;
  const aspectMid = mid.vertical / mid.horizontal;
  const aspectBed = atBed.vertical / atBed.horizontal;
  assert.ok(aspectSurface > aspectMid && aspectMid > aspectBed);

  // At the seabed (y = -h), vertical motion vanishes identically while horizontal surge persists.
  assert.equal(atBed.vertical, 0);
  assert.equal(atBed.wAmplitude, 0);
  assert.ok(atBed.horizontal > 0.1, `expected nonzero bottom surge excursion, got ${atBed.horizontal}`);
  assert.ok(atBed.uAmplitude > 0.05, `expected nonzero bottom surge speed, got ${atBed.uAmplitude}`);

  // Sampled particle positions trace the analytical ellipse (dz/a_h)^2 + (dy/b_v)^2 = 1.
  for (let step = 0; step < 16; step++) {
    const theta = (TAU * step) / 16;
    const sMid = sampleColumn(mid, theta);
    const normEllipse =
      Math.pow(sMid.dz / mid.horizontal, 2) + Math.pow(sMid.dy / mid.vertical, 2);
    assert.ok(Math.abs(normEllipse - 1) < 1e-12, `mid-water particle left its ellipse: ${normEllipse}`);

    const sBed = sampleColumn(atBed, theta);
    assert.equal(sBed.dy, 0);
    assert.equal(sBed.w, 0);
  }
});

test('dynamic wave pressure decays as rho*g*a*cosh(k(y+h))/cosh(kh) and hydrostatic grows as rho*g*(-y)', () => {
  const H = 1.8;
  const T = 14;
  const h = 6.0;
  const a = H / 2;
  const k = waveNumber(T, h);

  const { surface, mid, bed: atBed } = threeDepthComparison(H, T, h);
  for (const [y, c] of [
    [0, surface],
    [-0.5 * h, mid],
    [-h, atBed],
  ]) {
    const pDynExpectedPa = (RHO * G * a * Math.cosh(k * (y + h))) / Math.cosh(k * h);
    const pHydroExpectedKpa = (RHO * G * -y) / 1000;
    assert.ok(Math.abs(c.pressureAmplitude - pDynExpectedPa) < 1e-9);
    assert.ok(Math.abs(c.hydrostaticKpa - pHydroExpectedKpa) < 1e-12);

    const crest = sampleColumn(c, 0);
    const trough = sampleColumn(c, Math.PI);
    assert.ok(Math.abs(crest.dynamicPressureKpa - pDynExpectedPa / 1000) < 1e-12);
    assert.ok(Math.abs(trough.dynamicPressureKpa + pDynExpectedPa / 1000) < 1e-12);
    assert.ok(
      Math.abs(crest.totalGaugePressureKpa - (pHydroExpectedKpa + pDynExpectedPa / 1000)) < 1e-12,
    );
  }
  assert.ok(surface.pressureAmplitude > mid.pressureAmplitude);
  assert.ok(mid.pressureAmplitude > atBed.pressureAmplitude);
  assert.ok(atBed.pressureAmplitude > 0, 'wave pressure reaches the seabed');
});

test('shoaling, phase integral, and tide shifts across all 7 Pleasure Point presets', () => {
  for (const key of BREAK_ORDER) {
    const low = buildCutawayTransect({ preset: key, tide: TIDE_RANGE[0] });
    const msl = buildCutawayTransect({ preset: key, tide: 0 });
    const high = buildCutawayTransect({ preset: key, tide: TIDE_RANGE[1] });

    // Local depth shifts by the exact tide delta wherever submerged.
    const dLow = waterDepthAtCutaway(key, 0, -160, { tide: TIDE_RANGE[0] });
    const dHigh = waterDepthAtCutaway(key, 0, -160, { tide: TIDE_RANGE[1] });
    const expectedDelta = TIDE_RANGE[1] - TIDE_RANGE[0];
    assert.ok(
      Math.abs(dHigh - dLow - expectedDelta) < 1e-6,
      `${key}: depth delta ${dHigh - dLow} != tide range ${expectedDelta}`,
    );

    // Phase integral psi(z) is strictly increasing shoreward, and wavelength shortens as depth drops.
    for (let i = 1; i < msl.samples.length; i++) {
      assert.ok(msl.samples[i].psi > msl.samples[i - 1].psi, `${key}: psi not strictly increasing`);
    }
    const offshore = sampleTransectAt(msl, -220);
    const nearshore = sampleTransectAt(msl, Math.min(-30, (msl.zBreak ?? -20) - 10));
    if (offshore.depth > nearshore.depth + 0.5) {
      assert.ok(
        nearshore.wavelength < offshore.wavelength,
        `${key}: wavelength did not shorten shoreward (${offshore.wavelength} -> ${nearshore.wavelength})`,
      );
      assert.ok(
        Math.abs(nearshore.Hsh - shoaledHeight(msl.H0, msl.T, Math.max(nearshore.depth, 0.35))) < 1e-6,
        `${key}: shoaled height diverged from dispersion.js`,
      );
    }

    // Higher tide deepens the reef, shifting McCowan breaking zBreak shoreward (+z).
    assert.ok(low.zBreak !== null && high.zBreak !== null, `${key}: missing zBreak`);
    assert.ok(
      high.zBreak > low.zBreak,
      `${key}: high tide zBreak (${high.zBreak}) did not move shoreward of low tide (${low.zBreak})`,
    );

    // Surface evaluation on shared clock matches crest/trough waveHeight Hsh seaward of break.
    const crestT = offshore.psi / msl.omega;
    const troughT = (offshore.psi - Math.PI) / msl.omega;
    const sCrest = sampleSurfaceAtCutaway(msl, -220, crestT);
    const sTrough = sampleSurfaceAtCutaway(msl, -220, troughT);
    assert.ok(Math.abs(sCrest.eta - sTrough.eta - offshore.Hsh) < 1e-5);
  }

  // Live tide helper matches clock.js Monterey harmonic prediction + station range clamp.
  const fixedUtc = Date.UTC(2026, 7, 15, 18, 0, 0);
  assert.deepEqual(liveTideState(fixedUtc), clampTide(tideAt(fixedUtc), TIDE_RANGE));
});

test('bp-ocean-cutaway#reader & #limit: draggable probe reports speed & pressure seaward of break and flags breaking zone', () => {
  const tr = buildCutawayTransect({ preset: 'secondpeak', tide: 0 });
  const zPre = tr.zBreak - 40;
  const stPre = sampleTransectAt(tr, zPre);

  const pSurf = probeCutawayColumn(tr, zPre, 0, 1.2);
  const pMid = probeCutawayColumn(tr, zPre, 0.5 * stPre.depth, 1.2);
  const pBed = probeCutawayColumn(tr, zPre, stPre.depth, 1.2);

  for (const p of [pSurf, pMid, pBed]) {
    assert.equal(p.valid, true);
    assert.equal(p.inBreakingZone, false);
    assert.ok(Number.isFinite(p.speed) && p.speed >= 0);
    assert.ok(Number.isFinite(p.peakSpeed) && p.peakSpeed > 0);
    assert.ok(Number.isFinite(p.dynamicPressureKpa));
    assert.ok(Number.isFinite(p.hydrostaticPressureKpa));
  }
  assert.ok(pSurf.loopWidth > pMid.loopWidth && pMid.loopWidth > pBed.loopWidth);
  assert.equal(pBed.loopHeight, 0);
  assert.ok(pBed.hydrostaticPressureKpa > pMid.hydrostaticPressureKpa);
  assert.equal(pSurf.hydrostaticPressureKpa, 0);

  // Inside the breaking zone (shoreward of zBreak), linear theory claims are withheld.
  const zInSurf = Math.min(tr.zBreak + 12, tr.shorelineZ - 5);
  const pSurfZone = probeCutawayColumn(tr, zInSurf, 0.4, 1.2);
  assert.equal(pSurfZone.inBreakingZone, true);
  assert.equal(pSurfZone.speed, null);
  assert.equal(pSurfZone.dynamicPressureKpa, null);
  assert.equal(pSurfZone.loopWidth, null);
  assert.ok(pSurfZone.hydrostaticPressureKpa > 0);
});

test('experiments/ocean-cutaway.html enforces >= 8:1 WCAG contrast, ?embed=1, all 7 breaks, and breaking-zone limit caption', () => {
  // 1. Programmatic palette contrast audit: every foreground on every dark surface >= 8:1.
  for (const [bgName, bgHex] of Object.entries(CUTAWAY_PALETTE.backgrounds)) {
    for (const [fgName, fgHex] of Object.entries(CUTAWAY_PALETTE.foregrounds)) {
      const ratio = contrastRatio(fgHex, bgHex);
      assert.ok(
        ratio >= 8.0,
        `palette pair ${fgName} (${fgHex}) on ${bgName} (${bgHex}) is ${ratio.toFixed(2)}:1 (< 8:1)`,
      );
    }
  }
  const activeRatio = contrastRatio(CUTAWAY_PALETTE.activeButton.fg, CUTAWAY_PALETTE.activeButton.bg);
  assert.ok(activeRatio >= 8.0, `active button contrast ${activeRatio.toFixed(2)}:1 < 8:1`);

  // 2. Verify HTML file structure, CSS tokens, controls, ?embed=1, and #limit caption.
  const html = readFileSync(new URL('../experiments/ocean-cutaway.html', import.meta.url), 'utf8');

  for (const hex of [
    ...Object.values(CUTAWAY_PALETTE.backgrounds),
    ...Object.values(CUTAWAY_PALETTE.foregrounds),
    CUTAWAY_PALETTE.activeButton.bg,
    CUTAWAY_PALETTE.activeButton.fg,
  ]) {
    assert.ok(html.includes(hex), `experiments/ocean-cutaway.html missing verified palette token ${hex}`);
  }

  for (const key of BREAK_ORDER) {
    assert.match(html, new RegExp(`option value="${key}"`), `missing break option ${key}`);
  }
  assert.match(html, /option value="secondpeak" selected/);
  assert.match(html, /window\.__oceanCutaway\s*=/);
  assert.match(html, /searchParams\.get\('embed'\)\s*===\s*'1'/);
  assert.match(html, /Live tide/);
  assert.match(html, /m\/s/);
  assert.match(html, /kPa/);

  // Explicit bp-ocean-cutaway#limit caption present and NOT hidden under .embed.
  assert.match(
    html,
    /Water motion inside the breaking zone \(shoreward of H = 0\.78 h\) is outside the theory used\./i,
  );
  assert.doesNotMatch(html, /\.embed\s+[^{]*\.limit-caption[^{]*\{\s*display:\s*none/);
});
