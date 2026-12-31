// Live marine wind and observed water level for Pleasure Point (#day=live&date=now).
//
// Pure parsers + CORS-verified browser fetchers (no DOM, no Three.js):
//   1. Wind & sky cover: NWS 2.5 km over-water northern Monterey Bay grid cell
//      MTR/93,64 (~3 km off Pleasure Point, 36.92°N 121.97°W), falling back to
//      fresh coastal station observations (KMRY, XCDC1, KWVI), then to the
//      NDBC 46092 hourly climatology in web-three/js/wind.js.
//   2. Observed water level (astronomical tide + storm surge / coastal setup):
//      NOAA CO-OPS station 9413450 (Monterey, metres above MSL, 6-minute gauge).
//
// Browser CORS note: never send a custom User-Agent header from browser fetch();
// it triggers a preflight that public endpoints may reject. `Accept` with
// standard media types (`application/geo+json`, `application/json`) is
// CORS-safelisted and verified against Origin: https://mindbendingpixels.com.

export const NWS_GRID_URL = 'https://api.weather.gov/gridpoints/MTR/93,64';
export const NWS_STATIONS = Object.freeze(['KMRY', 'XCDC1', 'KWVI']);
export const NOAA_WATER_URL =
  'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter'
  + '?date=latest&station=9413450&product=water_level&datum=MSL'
  + '&units=metric&time_zone=gmt&format=json';

export const LIVE_WIND_MAX_AGE_MS = 3 * 3600 * 1000;
export const LIVE_WATER_MAX_AGE_MS = 3 * 3600 * 1000;
// Wider than TIDE_RANGE ([-0.862, +0.764] m = MLLW..MHHW) so winter storm surge
// and king tides draw at their true water depth over the surveyed NCEI DEM,
// while remaining safely inside the station's ±1.55 m observed extremes.
export const LIVE_WATER_RANGE = Object.freeze([-1.20, 1.35]);

const WIND_CACHE_KEY = 'pointbreak.wind';
const WATER_CACHE_KEY = 'pointbreak.waterlevel';
const TIMEOUT_MS = 10000;
const browserStorage = () => (typeof window !== 'undefined' ? window.localStorage : null);

const mod360 = (deg) => ((deg % 360) + 360) % 360;

// Convert WMO / UCUM wind speed units from api.weather.gov into m/s.
export function toMps(value, uom = '') {
  const n = typeof value === 'number' ? value : Number.parseFloat(value);
  if (!Number.isFinite(n) || n < 0) return null;
  const u = String(uom);
  if (/km_h-1|km\/h/i.test(u)) return n / 3.6;
  if (/m_s-1|m\/s/i.test(u)) return n;
  if (/\b(?:kn|kt)\b|:(?:kn|kt)$/i.test(u)) return n * 0.514444;
  if (/mi_h-1|mph/i.test(u)) return n * 0.44704;
  return null;
}

// Parse NWS ISO-8601 validTime intervals: "2026-12-31T14:00:00+00:00/PT1H"
// or "2026-12-31T06:00:00+00:00/P1DT2H".
export function parseValidTimeInterval(validTime) {
  if (typeof validTime !== 'string') return null;
  const [startIso, durIso = 'PT1H'] = validTime.split('/');
  const startMs = Date.parse(startIso);
  if (!Number.isFinite(startMs)) return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(durIso.trim());
  const days = m && m[1] ? Number(m[1]) : 0;
  const hours = m && m[2] ? Number(m[2]) : 0;
  const mins = m && m[3] ? Number(m[3]) : 0;
  const secs = m && m[4] ? Number(m[4]) : 0;
  const durMs = ((days * 86400) + (hours * 3600) + (mins * 60) + secs) * 1000;
  return { startMs, endMs: startMs + (durMs > 0 ? durMs : 3600 * 1000) };
}

function sampleNwsSeries(series, nowMs) {
  const values = series?.values;
  if (!Array.isArray(values) || !values.length) return null;
  let best = null;
  let bestDist = Infinity;
  for (const item of values) {
    if (item?.value === null || item?.value === undefined) continue;
    const num = Number(item.value);
    if (!Number.isFinite(num)) continue;
    const span = parseValidTimeInterval(item.validTime);
    if (!span) continue;
    if (nowMs >= span.startMs && nowMs < span.endMs) {
      return { value: num, uom: series.uom || '', startMs: span.startMs, endMs: span.endMs };
    }
    const dist = nowMs < span.startMs ? span.startMs - nowMs : nowMs - span.endMs;
    if (dist <= LIVE_WIND_MAX_AGE_MS && dist < bestDist) {
      bestDist = dist;
      best = { value: num, uom: series.uom || '', startMs: span.startMs, endMs: span.endMs };
    }
  }
  return best;
}

// Parse NWS marine gridpoint JSON (api.weather.gov/gridpoints/MTR/93,64).
export function parseNwsGridWind(json, nowMs = Date.now()) {
  const p = json?.properties;
  if (!p || !Number.isFinite(nowMs)) return null;
  const ws = sampleNwsSeries(p.windSpeed, nowMs);
  if (!ws) return null;
  const speed = toMps(ws.value, ws.uom);
  if (!Number.isFinite(speed)) return null;
  const wg = sampleNwsSeries(p.windGust, nowMs);
  const gustRaw = wg ? toMps(wg.value, wg.uom) : null;
  const gust = Number.isFinite(gustRaw) && gustRaw >= speed ? gustRaw : null;
  const wd = sampleNwsSeries(p.windDirection, nowMs);
  const from = wd && Number.isFinite(wd.value) ? mod360(wd.value) : null;
  const sc = sampleNwsSeries(p.skyCover, nowMs);
  const skyCover = sc && Number.isFinite(sc.value)
    ? Math.min(100, Math.max(0, sc.value))
    : null;
  return {
    speed,
    gust,
    from,
    skyCover,
    utcMs: ws.startMs,
    source: 'NWS Monterey Bay',
    kind: 'grid',
    stale: false,
  };
}

// Parse NWS station observation(s) (FeatureCollection or single Feature).
export function parseNwsStationObs(json, nowMs = Date.now(), stationId = 'NWS') {
  if (!json || !Number.isFinite(nowMs)) return null;
  const features = Array.isArray(json.features)
    ? json.features
    : (json.properties ? [json] : []);
  let best = null;
  for (const feat of features) {
    const props = feat?.properties;
    if (!props?.timestamp) continue;
    const obsMs = Date.parse(props.timestamp);
    if (!Number.isFinite(obsMs)) continue;
    const ageMs = nowMs - obsMs;
    if (ageMs > LIVE_WIND_MAX_AGE_MS || ageMs < -10 * 60 * 1000) continue;
    const speed = toMps(props.windSpeed?.value, props.windSpeed?.unitCode);
    if (!Number.isFinite(speed)) continue;
    if (best && obsMs <= best.utcMs) continue;
    const gustRaw = toMps(props.windGust?.value, props.windGust?.unitCode);
    const gust = Number.isFinite(gustRaw) && gustRaw >= speed ? gustRaw : null;
    const dirVal = props.windDirection?.value;
    const from = typeof dirVal === 'number' && Number.isFinite(dirVal) ? mod360(dirVal) : null;
    best = {
      speed,
      gust,
      from,
      skyCover: null,
      utcMs: obsMs,
      source: `NWS ${stationId}`,
      kind: 'station',
      stale: false,
    };
  }
  return best;
}

// Parse NOAA CO-OPS 9413450 latest water_level response (GMT, metric, MSL).
export function parseNoaaWaterLevel(json, nowMs = Date.now()) {
  const rows = json?.data;
  if (!Array.isArray(rows) || !rows.length || !Number.isFinite(nowMs)) return null;
  const row = rows[rows.length - 1];
  if (!row || typeof row.t !== 'string') return null;
  const utcMs = Date.parse(`${row.t.trim().replace(' ', 'T')}:00Z`);
  const waterLevelM = Number.parseFloat(row.v);
  if (!Number.isFinite(utcMs) || !Number.isFinite(waterLevelM)) return null;
  const ageMs = nowMs - utcMs;
  if (ageMs > LIVE_WATER_MAX_AGE_MS || ageMs < -15 * 60 * 1000) return null;
  return {
    utcMs,
    waterLevelM,
    station: '9413450',
    quality: row.q || null,
    stale: false,
  };
}

export function clampLiveWaterLevel(waterLevelM, range = LIVE_WATER_RANGE) {
  const drawn = Math.min(range[1], Math.max(range[0], waterLevelM));
  return { observed: waterLevelM, drawn, clamped: Math.abs(drawn - waterLevelM) > 1e-6 };
}

async function fetchJson(url, { accept = 'application/json', fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: accept },
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveWind({ nowMs = Date.now(), fetchImpl = globalThis.fetch } = {}) {
  let obs = null;
  try {
    const gridJson = await fetchJson(NWS_GRID_URL, {
      accept: 'application/geo+json',
      fetchImpl,
    });
    obs = parseNwsGridWind(gridJson, nowMs);
  } catch (_) { /* fall through to coastal stations */ }

  if (!obs) {
    for (const id of NWS_STATIONS) {
      try {
        const stJson = await fetchJson(
          `https://api.weather.gov/stations/${id}/observations?limit=4`,
          { accept: 'application/geo+json', fetchImpl },
        );
        obs = parseNwsStationObs(stJson, nowMs, id);
        if (obs) break;
      } catch (_) { /* try next station */ }
    }
  }

  if (!obs) throw new Error('no live wind available');
  const out = { ...obs, fetched: nowMs, stale: false };
  try { browserStorage()?.setItem(WIND_CACHE_KEY, JSON.stringify(out)); } catch (_) { /* private mode */ }
  return out;
}

export function cachedLiveWind(nowMs = Date.now()) {
  try {
    const raw = browserStorage()?.getItem(WIND_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Number.isFinite(parsed?.speed)) return null;
    const refMs = Number.isFinite(parsed.fetched) ? parsed.fetched : parsed.utcMs;
    if (!Number.isFinite(refMs) || Math.abs(nowMs - refMs) > 6 * 3600 * 1000) return null;
    return { ...parsed, stale: true };
  } catch (_) { return null; }
}

export async function fetchLiveWaterLevel({ nowMs = Date.now(), fetchImpl = globalThis.fetch } = {}) {
  const json = await fetchJson(NOAA_WATER_URL, { accept: 'application/json', fetchImpl });
  const obs = parseNoaaWaterLevel(json, nowMs);
  if (!obs) throw new Error('no fresh NOAA 9413450 water level');
  const out = { ...obs, fetched: nowMs, stale: false };
  try { browserStorage()?.setItem(WATER_CACHE_KEY, JSON.stringify(out)); } catch (_) { /* private mode */ }
  return out;
}

export function cachedLiveWaterLevel(nowMs = Date.now()) {
  try {
    const raw = browserStorage()?.getItem(WATER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Number.isFinite(parsed?.waterLevelM) || !Number.isFinite(parsed?.utcMs)) return null;
    // Semidiurnal tides invert in ~6 h; never serve a cached reading past 3 h.
    if (Math.abs(nowMs - parsed.utcMs) > LIVE_WATER_MAX_AGE_MS) return null;
    return { ...parsed, stale: true };
  } catch (_) { return null; }
}
