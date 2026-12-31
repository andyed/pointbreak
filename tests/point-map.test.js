import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { PP_POINT_MAP } from '../data/model/pp_point_map.js';
import { PRESETS } from '../shared/params.js';
import {
  PALETTE,
  MSL_ABOVE_NAVD88,
  TIDE_RANGE,
  contrastRatio,
  phaseSpeedAt,
  createPointBed,
  createPlanarBed,
  extractContoursENU,
  traceSwellRays,
  buildCrestFronts,
  computeSpotBreakLines,
  renderTerrainRGBA,
  layoutSpotPlates,
} from '../shared/point-map-model.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('pp_point_map.js matches build_point_map.py --check, protects 0-9 m surf band, and holds all 7 breaks', () => {
  const out = execFileSync('python3', ['data/model/build_point_map.py', '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(out, /current:/);
  assert.equal(PP_POINT_MAP.mslAboveNavd88M, MSL_ABOVE_NAVD88);
  assert.deepEqual(PP_POINT_MAP.tideRangeM, [...TIDE_RANGE]);
  assert.equal(PP_POINT_MAP.demProcessing.surfBandModifiedPosts, 0);
  assert.equal(PP_POINT_MAP.demProcessing.surfBandMaxAbsDiffM, 0);

  const bed = createPointBed(PP_POINT_MAP);
  assert.equal(bed.spots.length, 7);
  const presetKeys = new Set(Object.keys(PRESETS));
  for (const s of bed.spots) {
    assert.ok(presetKeys.has(s.preset), `unknown preset ${s.preset}`);
    assert.ok(s.x > bed.x0 + 40 && s.x < bed.x1 - 40, `${s.name} x outside grid`);
    assert.ok(s.y > bed.y0 + 40 && s.y < bed.y1 - 40, `${s.name} y outside grid`);
  }
});

test('2D ray tracer obeys analytical Snell refraction sin(alpha)/c(h) = const on a planar ramp', () => {
  // Depth decreases linearly northward (y = 0 -> h = 18 m; y = 1000 -> h = 2 m), so c depends only on y.
  // Snell's law: cos(theta_math) / c(y) = kx / omega = const, where theta_math is angle from +x (East).
  const bed = createPlanarBed({
    x0: 0,
    x1: 1400,
    y0: 0,
    y1: 1000,
    cellM: 10,
    msl: 0,
    elevFn: (_e, n) => -(18 - (16 * n) / 1000),
  });
  const T = 14;
  const omega = (2 * Math.PI) / T;
  // Swell from 215 deg (SSW) -> travels toward 35 deg true (NE).
  const trace = traceSwellRays(bed, {
    H0: 1.2,
    T,
    tideM: 0,
    dirDeg: 215,
    withReefs: false,
    raySpacingM: 40,
    stepM: 4,
    smoothPasses: 0,
  });
  const midRay = trace.rays.find((r) => r.e[0] > 350 && r.e[0] < 750 && r.n[0] < 30 && r.n.length > 140);
  assert.ok(midRay, 'expected an interior ray traversing the planar ramp');

  const h0 = bed.depthAt(midRay.e[0], midRay.n[0], 0);
  const c0 = phaseSpeedAt(omega, h0);
  const snellConst = Math.cos(midRay.th[0]) / c0;

  // Check midway and near shallow water (before boundary effects).
  for (const idx of [40, 90, 130]) {
    if (idx >= midRay.n.length) continue;
    const nPos = midRay.n[idx];
    const ePos = midRay.e[idx];
    if (ePos < 60 || ePos > 1340 || nPos > 920) continue;
    const h = bed.depthAt(ePos, nPos, 0);
    const c = phaseSpeedAt(omega, h);
    const snellHere = Math.cos(midRay.th[idx]) / c;
    const relErr = Math.abs(snellHere - snellConst) / Math.max(Math.abs(snellConst), 1e-6);
    assert.ok(relErr < 0.02, `Snell invariant drifted by ${(relErr * 100).toFixed(2)}% at step ${idx}`);
  }
  // Ray bends toward shore-normal (+y, th -> pi/2) as water shoals.
  assert.ok(midRay.th[120] > midRay.th[0] + 0.08, 'ray did not refract toward shore-normal');
});

test('tide shift moves the Pleasure Point waterline and break lines shoreward from low to high tide', () => {
  const bed = createPointBed(PP_POINT_MAP);
  const lowContours = extractContoursENU(bed, { tideM: -0.7, withReefs: true });
  const highContours = extractContoursENU(bed, { tideM: 0.7, withReefs: true });
  assert.ok(lowContours.shoreline.length > 50 && highContours.shoreline.length > 50);

  const traceLow = traceSwellRays(bed, { H0: 1.5, T: 14, tideM: -0.7, dirDeg: 205, withReefs: true });
  const traceHigh = traceSwellRays(bed, { H0: 1.5, T: 14, tideM: 0.7, dirDeg: 205, withReefs: true });
  const spotsLow = computeSpotBreakLines(bed, traceLow);
  const spotsHigh = computeSpotBreakLines(bed, traceHigh);

  assert.equal(spotsLow.length, 7);
  assert.equal(spotsHigh.length, 7);

  let shiftedShoreward = 0;
  for (let i = 0; i < 7; i++) {
    const a = spotsLow[i];
    const b = spotsHigh[i];
    if (a.meanBreakShoreZ !== null && b.meanBreakShoreZ !== null) {
      if (b.meanBreakShoreZ > a.meanBreakShoreZ) shiftedShoreward++;
    }
  }
  assert.ok(shiftedShoreward >= 5, `expected >=5 breaks to shift shoreward at high tide, got ${shiftedShoreward}`);

  const crests = buildCrestFronts(traceHigh, 2.5);
  assert.ok(crests.length >= 3, 'expected iso-travel-time crest fronts');
});

test('south swell (185 deg) reaches down-point breaks more directly than steep WSW swell (240 deg)', () => {
  const bed = createPointBed(PP_POINT_MAP);
  const southTrace = traceSwellRays(bed, { H0: 1.5, T: 14, tideM: 0, dirDeg: 185, withReefs: true });
  const wswTrace = traceSwellRays(bed, { H0: 1.5, T: 14, tideM: 0, dirDeg: 240, withReefs: true });
  const southSpots = Object.fromEntries(computeSpotBreakLines(bed, southTrace).map((s) => [s.preset, s]));
  const wswSpots = Object.fromEntries(computeSpotBreakLines(bed, wswTrace).map((s) => [s.preset, s]));

  for (const downPoint of ['thehook', 'sharks', 'privates']) {
    assert.ok(
      southSpots[downPoint].hEffM > wswSpots[downPoint].hEffM,
      `${downPoint}: expected south swell hEff (${southSpots[downPoint].hEffM}) > WSW (${wswSpots[downPoint].hEffM})`,
    );
  }
});

test('palette enforces >= 8:1 WCAG contrast, spot plates do not overlap, and HTML supports ?embed=1', () => {
  for (const [pName, plateHex] of Object.entries(PALETTE.plates)) {
    for (const [iName, inkHex] of Object.entries(PALETTE.inks)) {
      const cr = contrastRatio(inkHex, plateHex);
      assert.ok(cr >= 8.0, `${iName} (${inkHex}) on ${pName} (${plateHex}) contrast ${cr.toFixed(2)} < 8.0`);
    }
  }

  const bed = createPointBed(PP_POINT_MAP);
  const rgba = renderTerrainRGBA(bed, { tideM: 0, ve: 12 });
  assert.equal(rgba.data.length, bed.nx * bed.ny * 4);

  const plates = layoutSpotPlates(
    bed.spots,
    (e, n) => [((e - bed.x0) / (bed.x1 - bed.x0)) * 960, (1 - (n - bed.y0) / (bed.y1 - bed.y0)) * 840],
    (txt) => txt.length * 7.5,
    { boundsW: 960, boundsH: 840 },
  );
  assert.equal(plates.length, 7);
  for (let i = 0; i < plates.length; i++) {
    for (let j = i + 1; j < plates.length; j++) {
      const a = plates[i], b = plates[j];
      const overlap =
        a.left < b.left + b.w && a.left + a.w > b.left &&
        a.top < b.top + b.h && a.top + a.h > b.top;
      assert.equal(overlap, false, `plates overlap: ${a.label || i} vs ${b.label || j}`);
    }
  }

  const html = readFileSync(resolve(ROOT, 'experiments/point-map.html'), 'utf8');
  assert.match(html, /embed/);
  assert.match(html, /\.\.\/web-three\/#preset=/);
});
