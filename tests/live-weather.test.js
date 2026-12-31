import test from 'node:test';
import assert from 'node:assert/strict';

import {
  toMps,
  parseValidTimeInterval,
  parseNwsGridWind,
  parseNwsStationObs,
  parseNoaaWaterLevel,
  clampLiveWaterLevel,
  fetchLiveWind,
  fetchLiveWaterLevel,
  LIVE_WATER_RANGE,
} from '../shared/live-weather.js';
import { PARAM_DEFS, PEEL_FLOOR_BASIS } from '../shared/params.js';
import { applyOcean, LIVE_SET_PEAK_FACTOR } from '../shared/cdip.js';
import { derivedOceanForcing, describeForcing } from '../web-three/js/forcing.js';
import { windState } from '../web-three/js/wind.js';
import { parseClock } from '../web-three/js/clock.js';
import { PP_GEO_DATA } from '../data/model/pp_geo_profiles.js';

const SECOND_PEAK = PP_GEO_DATA.profiles['Second Peak'];

test('toMps converts NWS WMO/UCUM wind units accurately', () => {
  assert.ok(Math.abs(toMps(36, 'wmoUnit:km_h-1') - 10) < 1e-9);
  assert.ok(Math.abs(toMps(8.5, 'wmoUnit:m_s-1') - 8.5) < 1e-9);
  assert.ok(Math.abs(toMps(20, 'wmoUnit:kn') - 10.28888) < 1e-5);
  assert.equal(toMps(null, 'wmoUnit:km_h-1'), null);
  assert.equal(toMps(-1, 'wmoUnit:m_s-1'), null);
});

test('parseValidTimeInterval handles PTnH and multi-day ISO durations', () => {
  const oneHour = parseValidTimeInterval('2026-12-31T14:00:00+00:00/PT1H');
  assert.equal(oneHour.endMs - oneHour.startMs, 3600 * 1000);
  const dayPlus = parseValidTimeInterval('2026-12-31T06:00:00+00:00/P1DT2H');
  assert.equal(dayPlus.endMs - dayPlus.startMs, 26 * 3600 * 1000);
});

test('parseNwsGridWind extracts over-water Monterey Bay storm wind and sky cover', () => {
  const nowMs = Date.parse('2026-12-31T14:35:00Z');
  const grid = {
    properties: {
      windSpeed: {
        uom: 'wmoUnit:km_h-1',
        values: [
          { validTime: '2026-12-31T12:00:00+00:00/PT2H', value: 25.2 },
          { validTime: '2026-12-31T14:00:00+00:00/PT2H', value: 35.188 },
        ],
      },
      windGust: {
        uom: 'wmoUnit:km_h-1',
        values: [
          { validTime: '2026-12-31T14:00:00+00:00/PT2H', value: 46.3 },
        ],
      },
      windDirection: {
        uom: 'wmoUnit:degree_(angle)',
        values: [
          { validTime: '2026-12-31T14:00:00+00:00/PT3H', value: 210 },
        ],
      },
      skyCover: {
        uom: 'wmoUnit:percent',
        values: [
          { validTime: '2026-12-31T14:00:00+00:00/PT2H', value: 98 },
        ],
      },
    },
  };
  const w = parseNwsGridWind(grid, nowMs);
  assert.ok(w);
  assert.equal(w.source, 'NWS Monterey Bay');
  assert.ok(Math.abs(w.speed - 35.188 / 3.6) < 1e-6);
  assert.ok(Math.abs(w.gust - 46.3 / 3.6) < 1e-6);
  assert.equal(w.from, 210);
  assert.equal(w.skyCover, 98);

  // Stale grid (> 3 h behind nowMs) is rejected so windState falls back to climatology.
  assert.equal(parseNwsGridWind(grid, Date.parse('2026-12-31T21:00:00Z')), null);
});

test('parseNwsStationObs skips null or stale station entries and picks the freshest valid obs', () => {
  const nowMs = Date.parse('2026-12-31T14:40:00Z');
  const fc = {
    features: [
      // Newest record has null windSpeed (broken sensor / missing report)
      {
        properties: {
          timestamp: '2026-12-31T14:35:00+00:00',
          windSpeed: { unitCode: 'wmoUnit:km_h-1', value: null },
          windDirection: { value: 220 },
        },
      },
      // Valid fresh observation 25 minutes old
      {
        properties: {
          timestamp: '2026-12-31T14:15:00+00:00',
          windSpeed: { unitCode: 'wmoUnit:km_h-1', value: 28.8 },
          windGust: { unitCode: 'wmoUnit:km_h-1', value: 39.6 },
          windDirection: { value: 225 },
        },
      },
      // Older observation
      {
        properties: {
          timestamp: '2026-12-31T10:00:00+00:00',
          windSpeed: { unitCode: 'wmoUnit:km_h-1', value: 18.0 },
          windDirection: { value: 200 },
        },
      },
    ],
  };
  const obs = parseNwsStationObs(fc, nowMs, 'KMRY');
  assert.ok(obs);
  assert.equal(obs.source, 'NWS KMRY');
  assert.ok(Math.abs(obs.speed - 8.0) < 1e-9);
  assert.ok(Math.abs(obs.gust - 11.0) < 1e-9);
  assert.equal(obs.from, 225);
});

test('parseNoaaWaterLevel reads storm surge above MHHW and rejects stale gauge readings', () => {
  const nowMs = Date.parse('2026-12-31T14:36:00Z');
  const payload = {
    metadata: { id: '9413450', name: 'Monterey' },
    data: [{ t: '2026-12-31 14:30', v: '0.961', s: '0.072', f: '0,0,0,0', q: 'p' }],
  };
  const wl = parseNoaaWaterLevel(payload, nowMs);
  assert.ok(wl);
  assert.equal(wl.station, '9413450');
  assert.ok(Math.abs(wl.waterLevelM - 0.961) < 1e-9);
  // +0.961 m MSL exceeds MHHW (+0.764 m), so TIDE_RANGE would clip 20 cm of surge,
  // whereas LIVE_WATER_RANGE draws the full +0.961 m water depth.
  assert.ok(wl.waterLevelM > PEEL_FLOOR_BASIS.tideRangeM[1]);
  const clamped = clampLiveWaterLevel(wl.waterLevelM);
  assert.equal(clamped.clamped, false);
  assert.equal(clamped.drawn, 0.961);
  assert.equal(clampLiveWaterLevel(1.80).drawn, LIVE_WATER_RANGE[1]);
  assert.equal(clampLiveWaterLevel(1.80).clamped, true);

  // Reading older than 3 hours is rejected (tide phase has turned).
  assert.equal(parseNoaaWaterLevel(payload, nowMs + 4 * 3600 * 1000), null);
});

test('fetchLiveWind falls back to coastal stations and sends only CORS-safelisted headers', async () => {
  const nowMs = Date.parse('2026-12-31T14:30:00Z');
  const seenHeaders = [];
  const mockFetch = async (url, opts = {}) => {
    seenHeaders.push(opts.headers || {});
    if (url.includes('/gridpoints/')) {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    if (url.includes('/stations/KMRY/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          features: [{
            properties: {
              timestamp: '2026-12-31T14:15:00+00:00',
              windSpeed: { unitCode: 'wmoUnit:m_s-1', value: 9.2 },
              windDirection: { value: 215 },
            },
          }],
        }),
      };
    }
    throw new Error('unexpected URL ' + url);
  };
  const w = await fetchLiveWind({ nowMs, fetchImpl: mockFetch });
  assert.equal(w.source, 'NWS KMRY');
  assert.equal(w.speed, 9.2);
  for (const h of seenHeaders) {
    assert.ok(!('User-Agent' in h) && !('user-agent' in h), 'must not send custom User-Agent in browser fetch');
  }

  const wl = await fetchLiveWaterLevel({
    nowMs,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ t: '2026-12-31 14:24', v: '0.955', q: 'p' }] }),
    }),
  });
  assert.equal(wl.waterLevelM, 0.955);
});

test('observed onshore storm wind drives high chop, whitecaps, and zero offshore veil', () => {
  const t = parseClock('2026-12-31T06:45');
  const clim = windState(t, SECOND_PEAK);
  assert.ok(clim.chop < 0.20, `winter morning climatology is calm (${clim.chop})`);
  assert.equal(clim.observed, undefined);

  const storm = windState(t, SECOND_PEAK, {
    speed: 9.8,
    gust: 12.9,
    from: 210,
    skyCover: 98,
    source: 'NWS Monterey Bay',
  });
  assert.equal(storm.observed, true);
  assert.ok(storm.chop > 0.85, `SSW 9.8 m/s onshore storm wind must drive high chop, got ${storm.chop}`);
  assert.equal(storm.veil, 0, 'onshore SSW wind must not lift an offshore crest veil');
  assert.ok(storm.capFar > 0.008 && storm.capNear > 0.008, 'storm wind turns on Monahan whitecaps');
  assert.match(storm.label, /^SSW 9\.8 m\/s \(gusts 13\)$/);
});

test('storm H0 ceiling (4.5 m) and LIVE_SET_PEAK_FACTOR (1.27) preserve set-wave scale', () => {
  const h0Def = PARAM_DEFS.find((d) => d.key === 'H0');
  assert.equal(h0Def.max, 4.5);
  assert.equal(LIVE_SET_PEAK_FACTOR, 1.27);

  const state = {};
  const stormObs = { hs: 2.90, tp: 15.4, dp: 204 };
  applyOcean(state, stormObs);
  const liveForcing = derivedOceanForcing(stormObs.hs, state.T, {
    enabled: false,
    setPeakFactor: LIVE_SET_PEAK_FACTOR,
  });
  assert.ok(Math.abs(liveForcing.H0 - 2.90 * 1.27) < 1e-9);
  assert.ok(liveForcing.H0 > 3.6 && liveForcing.H0 < h0Def.max);
  assert.match(describeForcing(liveForcing, liveForcing.H0), /SC116 Hs 2\.90 m → H₁\/₁₀ set peak H₀ = 1\.27·Hs = 3\.68 m/);
});
