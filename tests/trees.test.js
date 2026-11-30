import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';
import { PP_DEPTH_DATA } from '../data/model/pp_depth_patches.js';
import {
  projectPointToStage,
  windInStage,
  buildTreesGeometryData,
} from '../web-three/js/trees.js';

const TREES = JSON.parse(
  fs.readFileSync(new URL('../data/osm/pp_trees.json', import.meta.url), 'utf8'),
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

test('pp_trees.json carries NAIP/ODbL provenance and matches pp_geometry origin', () => {
  assert.match(TREES.attribution, /NAIP/i);
  assert.match(TREES.license, /odbl/i);
  assert.equal(TREES.origin.lat, GEO.origin.lat);
  assert.equal(TREES.origin.lon, GEO.origin.lon);
  assert.ok(Array.isArray(TREES.crowns) && TREES.crowns.length >= 200);
});

test('windInStage returns a unit vector in stage coordinates', () => {
  const w = windInStage(PP_GEO_DATA.profiles['Second Peak']);
  assert.ok(Math.abs(Math.hypot(w.x, w.z) - 1) < 1e-6);
});

test('projectPointToStage maps stageOriginENU to (0, 0)', () => {
  const pr = PP_GEO_DATA.profiles['Second Peak'];
  const [x, z] = projectPointToStage(pr.stageOriginENU[0], pr.stageOriginENU[1], pr);
  assert.ok(Math.abs(x) < 1e-6 && Math.abs(z) < 1e-6);
});

test('buildTreesGeometryData places wind-flagged cypresses across every mapped spot', () => {
  const g = PP_DEPTH_DATA.grid;
  const wl = PP_DEPTH_DATA.mslAboveNavd88M;
  for (const spotName of Object.keys(PP_DEPTH_DATA.patches)) {
    const profile = PP_GEO_DATA.profiles[spotName];
    const elevAt = decodeElev(spotName);
    const out = buildTreesGeometryData(TREES.crowns, profile, elevAt, {
      grid: g,
      waterLevelM: wl,
    });
    assert.ok(out.stats.placed >= 40, `${spotName}: expected >=40 trees, got ${out.stats.placed}`);
    assert.equal(out.stats.placed + out.stats.skipped, TREES.crowns.length);
    assert.equal(out.positions.length % 9, 0);
    assert.equal(out.normals.length, out.positions.length);
    assert.equal(out.colors.length, out.positions.length);
    for (let i = 0; i < out.positions.length; i++) {
      assert.ok(Number.isFinite(out.positions[i]), `${spotName}: non-finite position`);
      assert.ok(Number.isFinite(out.normals[i]), `${spotName}: non-finite normal`);
    }
  }
});
