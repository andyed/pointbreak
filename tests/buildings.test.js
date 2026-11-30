import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';
import { PP_DEPTH_DATA } from '../data/model/pp_depth_patches.js';
import {
  projectFootprintToStage,
  triangulatePolygon2D,
  buildBuildingsGeometryData,
} from '../web-three/js/buildings.js';

const BUILDINGS = JSON.parse(
  fs.readFileSync(new URL('../data/osm/pp_buildings.json', import.meta.url), 'utf8'),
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

test('pp_buildings.json carries ODbL attribution and matches pp_geometry origin', () => {
  assert.match(BUILDINGS.attribution, /OpenStreetMap contributors/);
  assert.match(BUILDINGS.license, /odbl/i);
  assert.equal(BUILDINGS.origin.lat, GEO.origin.lat);
  assert.equal(BUILDINGS.origin.lon, GEO.origin.lon);
  assert.ok(Array.isArray(BUILDINGS.footprints) && BUILDINGS.footprints.length >= 400);
});

test('projectFootprintToStage is an orthonormal rotation around stageOriginENU', () => {
  const pr = PP_GEO_DATA.profiles['Second Peak'];
  const [ox, oy] = pr.stageOriginENU;
  const ring = [[ox, oy], [ox + pr.stageAlongENU[0] * 10, oy + pr.stageAlongENU[1] * 10]];
  const proj = projectFootprintToStage(ring, pr);
  assert.ok(Math.abs(proj[0][0]) < 1e-6 && Math.abs(proj[0][1]) < 1e-6);
  assert.ok(Math.abs(proj[1][0] - 10) < 1e-4 && Math.abs(proj[1][1]) < 1e-4);
});

test('triangulatePolygon2D triangulates convex and L-shaped CCW polygons', () => {
  const lShape = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
  const tris = triangulatePolygon2D(lShape);
  assert.equal(tris.length, lShape.length - 2);
});

test('buildBuildingsGeometryData places valid bluff houses across every mapped Pleasure Point spot', () => {
  const g = PP_DEPTH_DATA.grid;
  const wl = PP_DEPTH_DATA.mslAboveNavd88M;
  for (const spotName of Object.keys(PP_DEPTH_DATA.patches)) {
    const profile = PP_GEO_DATA.profiles[spotName];
    const elevAt = decodeElev(spotName);
    const out = buildBuildingsGeometryData(BUILDINGS.footprints, profile, elevAt, {
      grid: g,
      waterLevelM: wl,
    });
    assert.ok(out.stats.placed >= 50, `${spotName}: expected >=50 placed houses, got ${out.stats.placed}`);
    assert.equal(out.stats.placed + out.stats.skipped, BUILDINGS.footprints.length);
    assert.equal(out.positions.length % 9, 0);
    assert.equal(out.normals.length, out.positions.length);
    assert.equal(out.colors.length, out.positions.length);
    assert.equal(out.ao.length, out.positions.length / 3);
    for (let i = 0; i < out.positions.length; i++) {
      assert.ok(Number.isFinite(out.positions[i]), `${spotName}: non-finite position`);
      assert.ok(Number.isFinite(out.normals[i]), `${spotName}: non-finite normal`);
    }
    // Every vertex sits above water level (never submerged).
    for (let i = 1; i < out.positions.length; i += 3) {
      assert.ok(out.positions[i] > wl, `${spotName}: vertex y=${out.positions[i]} below wl=${wl}`);
    }
  }
});
