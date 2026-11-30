import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';
import { PP_DEPTH_DATA } from '../data/model/pp_depth_patches.js';
import {
  projectPolylineToStage,
  resamplePolyline2D,
  buildPathsGeometryData,
} from '../web-three/js/paths.js';

const PATHS = JSON.parse(
  fs.readFileSync(new URL('../data/osm/pp_paths.json', import.meta.url), 'utf8'),
);
const GEO = JSON.parse(
  fs.readFileSync(new URL('../data/osm/pp_geometry.json', import.meta.url), 'utf8'),
);

function decodeElev(spotName) {
  const g = PP_DEPTH_DATA.grid;
  const buf = Buffer.from(PP_DEPTH_DATA.patches[spotName].u16, 'base64');
  const u16 = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
  return (x, z) => {
    const u = ((x - g.x0) / (g.x1 - g.x0)) * (g.nx - 1);
    const v = ((z - g.z0) / (g.z1 - g.z0)) * (g.nz - 1);
    if (u < 0 || u > g.nx - 1 || v < 0 || v > g.nz - 1) return NaN;
    const i0 = Math.min(Math.floor(u), g.nx - 2);
    const j0 = Math.min(Math.floor(v), g.nz - 2);
    const fx = u - i0;
    const fz = v - j0;
    const sample = (i, j) => g.elevMinM + (u16[j * g.nx + i] / 65535) * (g.elevMaxM - g.elevMinM);
    const a = sample(i0, j0) * (1 - fx) + sample(i0 + 1, j0) * fx;
    const b = sample(i0, j0 + 1) * (1 - fx) + sample(i0 + 1, j0 + 1) * fx;
    return a * (1 - fz) + b * fz;
  };
}

test('pp_paths.json carries ODbL attribution, origin parity, and all way kinds', () => {
  assert.match(PATHS.attribution, /OpenStreetMap contributors/);
  assert.match(PATHS.license, /odbl/i);
  assert.equal(PATHS.origin.lat, GEO.origin.lat);
  assert.equal(PATHS.origin.lon, GEO.origin.lon);
  assert.ok(PATHS.ways.length >= 200);
  assert.ok(PATHS.counts.arterial > 0);
  assert.ok(PATHS.counts.road > 0);
  assert.ok(PATHS.counts.path > 0);
  assert.ok(PATHS.counts.stairs > 0);
});

test('resamplePolyline2D subdivides segments longer than maxStepM', () => {
  const out = resamplePolyline2D([[0, 0], [20, 0]], 5);
  assert.equal(out.length, 5);
  assert.deepEqual(out[0], [0, 0]);
  assert.deepEqual(out[4], [20, 0]);
});

test('projectPolylineToStage maps stageOriginENU to (0, 0)', () => {
  const pr = PP_GEO_DATA.profiles['Second Peak'];
  const pts = projectPolylineToStage([pr.stageOriginENU], pr);
  assert.ok(Math.abs(pts[0][0]) < 1e-6 && Math.abs(pts[0][1]) < 1e-6);
});

test('buildPathsGeometryData drapes valid roads, paths, and stairs across every mapped spot', () => {
  const g = PP_DEPTH_DATA.grid;
  const wl = PP_DEPTH_DATA.mslAboveNavd88M;
  for (const spotName of Object.keys(PP_DEPTH_DATA.patches)) {
    const profile = PP_GEO_DATA.profiles[spotName];
    const elevAt = decodeElev(spotName);
    const out = buildPathsGeometryData(PATHS.ways, profile, elevAt, {
      grid: g,
      waterLevelM: wl,
    });
    assert.ok(out.stats.placed >= 20, `${spotName}: expected >=20 placed ways, got ${out.stats.placed}`);
    assert.equal(out.stats.placed + out.stats.skipped, PATHS.ways.length);
    assert.equal(out.positions.length % 9, 0);
    assert.equal(out.normals.length, out.positions.length);
    assert.equal(out.colors.length, out.positions.length);
    assert.equal(out.meta.length, out.positions.length);
    for (let i = 0; i < out.positions.length; i++) {
      assert.ok(Number.isFinite(out.positions[i]), `${spotName}: non-finite position`);
      assert.ok(Number.isFinite(out.normals[i]), `${spotName}: non-finite normal`);
    }
    // Every normal faces upward
    for (let i = 1; i < out.normals.length; i += 3) {
      assert.ok(out.normals[i] >= 0, `${spotName}: downward normal ny=${out.normals[i]}`);
    }
  }
});
