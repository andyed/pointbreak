#!/usr/bin/env python3
"""Generate the compact whole-point Pleasure Point plan-map module.

Reads the repository's canonical measured bathymetry (`data/bathy/pp_bathy.json`,
NOAA NCEI Monterey Bay 1/3 arc-second Coastal DEM, NAVD88, public domain) and
OpenStreetMap coastline / surf-spot geometry (`data/osm/pp_geometry.json` and
`data/model/pp_geo_profiles.js`, ODbL 1.0 — see `LICENSES.md`), cropping the
whole-point canon window covering all seven breaks from Sewers to Privates with
offshore and bluff-terrace margin (`x: -225..1908 m`, `y: -612..1359 m` ENU at
isotropic 9.0 m grid spacing, 238 x 220 posts).

DEM artifact policy (`docs/MAP_VIEW_SPEC.md` "DEM artifacts"):
  - The 0-9 m surf depth band below MSL AND the entire intertidal/lower-beach
    zone (`MSL - 9.0 m <= elev <= MSL + 1.5 m`, i.e. `-8.095..+2.405 m` NAVD88)
    are 100% UNTOUCHED (blend weight 0.0, zero posts altered).
  - Outside that protected surf band only:
      * Bluff terrace (`elev > MSL + 1.5 m`, ramping to full weight by
        `MSL + 4.5 m`): gentle Gaussian de-stippling (`sigma = 1.35 cells`,
        ~12.2 m) attenuates lidar returns off houses and cypress trees while
        keeping the East Cliff bluff edge sharp.
      * Offshore shelf (`depth > 9.0 m`, ramping to full weight by `11.5 m`
        depth): gentle Gaussian de-striation (`sigma = 1.15 cells`, ~10.4 m)
        attenuates hydrographic track-line striations under high-VE hillshade.

Usage:
  python3 data/model/build_point_map.py           # write data/model/pp_point_map.js
  python3 data/model/build_point_map.py --check   # verify byte-exact reproducibility
"""
import argparse
import base64
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BATHY_PATH = ROOT / 'data/bathy/pp_bathy.json'
OSM_PATH = ROOT / 'data/osm/pp_geometry.json'
GEO_PATH = ROOT / 'data/model/pp_geo_profiles.js'
OUT_PATH = ROOT / 'data/model/pp_point_map.js'

# NOAA CO-OPS station 9413450 (Monterey) metric tidal datums (matches build_depth_patches.py)
MSL_ABOVE_NAVD88 = 0.905
TIDE_MIN_M, TIDE_MAX_M = -0.862, 0.764
MLLW_ABOVE_NAVD88, MHHW_ABOVE_NAVD88 = 0.043, 1.669

# Whole-point ENU crop covering MAP_VIEW_SPEC.md (-150..1900 x -560..1350) and
# (-200..1900 x -600..1350) with margin on an isotropic 9.0 m post lattice.
X0, Y0 = -225.0, -612.0
CELL_M = 9.0
NX, NY = 238, 220
X1 = X0 + (NX - 1) * CELL_M   # 1908.0 m
Y1 = Y0 + (NY - 1) * CELL_M   # 1359.0 m

# Uint16 quantization window, metres NAVD88 (~0.915 mm step, identical to pp_depth_patches.js)
E_MIN, E_MAX = -30.0, 30.0

# Protected surf + intertidal band (metres relative to MSL):
# depth in [0, 9.0] m below MSL AND land up to +1.5 m above MSL are untouched.
SURF_PROTECT_MIN_ELEV = MSL_ABOVE_NAVD88 - 9.0   # -8.095 m NAVD88 (9.0 m depth)
SURF_PROTECT_MAX_ELEV = MSL_ABOVE_NAVD88 + 1.5   # +2.405 m NAVD88 (+1.5 m above MSL)
DEEP_FULL_ELEV = MSL_ABOVE_NAVD88 - 11.5         # -10.595 m NAVD88 (11.5 m depth)
TERRACE_FULL_ELEV = MSL_ABOVE_NAVD88 + 4.5       # +5.405 m NAVD88 (+4.5 m above MSL)

TERRACE_SIGMA_CELLS = 1.35
DEEP_SIGMA_CELLS = 1.15

CANON_BREAKS = [
    # (number, presetKey, geoSpot, displayName)
    (1, 'sewers',     'Sewer Peak',   'Sewers'),
    (2, 'firstpeak',  'First Peak',   'First Peak'),
    (3, 'secondpeak', 'Second Peak',  'Second Peak'),
    (4, 'jacks',      '38th',         "Jack's"),
    (5, 'thehook',    'The Hook',     'The Hook'),
    (6, 'sharks',     "Shark's Cove", 'Sharks'),
    (7, 'privates',   "Private's",    'Privates'),
]


def load_geo_profiles(path: Path):
    txt = path.read_text(encoding='utf-8')
    start = txt.index('Object.freeze(') + len('Object.freeze(')
    end = txt.rindex(');')
    return json.loads(txt[start:end])


def smoothstep(a: float, b: float, x: float) -> float:
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3.0 - 2.0 * t)


def gaussian_blur_2d(grid, nx: int, ny: int, sigma: float):
    rad = max(1, int(math.ceil(sigma * 3.0)))
    weights = [math.exp(-0.5 * (k / sigma) ** 2) for k in range(-rad, rad + 1)]
    wsum = sum(weights)
    weights = [w / wsum for w in weights]

    tmp = [[0.0] * nx for _ in range(ny)]
    for r in range(ny):
        row = grid[r]
        trow = tmp[r]
        for c in range(nx):
            acc = 0.0
            for k, w in enumerate(weights, start=-rad):
                cc = min(max(c + k, 0), nx - 1)
                acc += row[cc] * w
            trow[c] = acc

    out = [[0.0] * nx for _ in range(ny)]
    for r in range(ny):
        orow = out[r]
        for c in range(nx):
            acc = 0.0
            for k, w in enumerate(weights, start=-rad):
                rr = min(max(r + k, 0), ny - 1)
                acc += tmp[rr][c] * w
            orow[c] = acc
    return out


def laplacian_rms(grid, nx: int, ny: int, pred) -> float:
    sq = 0.0
    n = 0
    for r in range(1, ny - 1):
        for c in range(1, nx - 1):
            v = grid[r][c]
            if not pred(v):
                continue
            m4 = 0.25 * (grid[r - 1][c] + grid[r + 1][c] + grid[r][c - 1] + grid[r][c + 1])
            d = v - m4
            sq += d * d
            n += 1
    return math.sqrt(sq / max(n, 1))


def sample_bathy_bilinear(bathy, x: float, y: float):
    x0, y0 = bathy['x0'], bathy['y0']
    dx, dy = bathy['dx'], bathy['dy']
    nc, nr = bathy['ncols'], bathy['nrows']
    elev = bathy['elev']
    fc = (x - x0) / dx
    fr = (y - y0) / dy
    if fc < 0.0 or fr < 0.0 or fc > nc - 1 or fr > nr - 1:
        raise ValueError(f'Point ({x}, {y}) falls outside pp_bathy.json domain')
    c = min(max(int(math.floor(fc)), 0), nc - 2)
    r = min(max(int(math.floor(fr)), 0), nr - 2)
    tc = min(max(fc - c, 0.0), 1.0)
    tr = min(max(fr - r, 0.0), 1.0)
    q00 = elev[r][c]
    q10 = elev[r][c + 1]
    q01 = elev[r + 1][c]
    q11 = elev[r + 1][c + 1]
    if q00 is None or q10 is None or q01 is None or q11 is None:
        raise ValueError(f'Null DEM post encountered near ({x}, {y})')
    return (q00 * (1.0 - tc) * (1.0 - tr)
            + q10 * tc * (1.0 - tr)
            + q01 * (1.0 - tc) * tr
            + q11 * tc * tr)


def clip_coast_polylines(coast, x_lo, x_hi, y_lo, y_hi):
    """Keep contiguous coastline polylines touching the extended map window."""
    def inside(pt):
        return (x_lo <= pt[0] <= x_hi) and (y_lo <= pt[1] <= y_hi)

    polylines = []
    cur = []
    for i, pt in enumerate(coast):
        keep = inside(pt)
        if not keep and i > 0 and inside(coast[i - 1]):
            # Include one guard vertex outside the window so the stroke clips cleanly
            cur.append([round(pt[0], 1), round(pt[1], 1)])
            if len(cur) >= 2:
                polylines.append(cur)
            cur = []
            continue
        if keep:
            if not cur and i > 0 and not inside(coast[i - 1]):
                cur.append([round(coast[i - 1][0], 1), round(coast[i - 1][1], 1)])
            cur.append([round(pt[0], 1), round(pt[1], 1)])
        else:
            if len(cur) >= 2:
                polylines.append(cur)
            cur = []
    if len(cur) >= 2:
        polylines.append(cur)
    return polylines


def build():
    bathy = json.loads(BATHY_PATH.read_text(encoding='utf-8'))
    osm = json.loads(OSM_PATH.read_text(encoding='utf-8'))
    geo = load_geo_profiles(GEO_PATH)

    raw = [[0.0] * NX for _ in range(NY)]
    for r in range(NY):
        y = Y0 + r * CELL_M
        for c in range(NX):
            x = X0 + c * CELL_M
            raw[r][c] = sample_bathy_bilinear(bathy, x, y)

    terrace_blur = gaussian_blur_2d(raw, NX, NY, TERRACE_SIGMA_CELLS)
    deep_blur = gaussian_blur_2d(raw, NX, NY, DEEP_SIGMA_CELLS)

    out_grid = [[0.0] * NX for _ in range(NY)]
    vals_u16 = []
    lo_elev, hi_elev = 1e9, -1e9
    surf_band_posts = 0
    surf_band_modified = 0
    surf_band_max_diff = 0.0
    land_posts_at_msl = 0

    for r in range(NY):
        for c in range(NX):
            v_raw = raw[r][c]
            if v_raw > SURF_PROTECT_MAX_ELEV:
                w = smoothstep(SURF_PROTECT_MAX_ELEV, TERRACE_FULL_ELEV, v_raw)
                v = v_raw + w * (terrace_blur[r][c] - v_raw)
            elif v_raw < SURF_PROTECT_MIN_ELEV:
                w = smoothstep(SURF_PROTECT_MIN_ELEV, DEEP_FULL_ELEV, v_raw)
                v = v_raw + w * (deep_blur[r][c] - v_raw)
            else:
                v = v_raw
                surf_band_posts += 1
                diff = abs(v - v_raw)
                if diff > 0.0:
                    surf_band_modified += 1
                    surf_band_max_diff = max(surf_band_max_diff, diff)

            out_grid[r][c] = v
            lo_elev = min(lo_elev, v)
            hi_elev = max(hi_elev, v)
            if v > MSL_ABOVE_NAVD88:
                land_posts_at_msl += 1

            clamped = min(max(v, E_MIN), E_MAX)
            q = int(round((clamped - E_MIN) / (E_MAX - E_MIN) * 65535))
            vals_u16.append(min(max(q, 0), 65535))

    terrace_pred = lambda e: e > MSL_ABOVE_NAVD88 + 2.0
    deep_pred = lambda e: e < MSL_ABOVE_NAVD88 - 9.0
    surf_pred = lambda e: SURF_PROTECT_MIN_ELEV <= e <= MSL_ABOVE_NAVD88

    dem_processing = {
        'surfBandProtectedDepthM': [0.0, 9.0],
        'intertidalProtectedAboveMslM': 1.5,
        'protectedElevNavd88M': [round(SURF_PROTECT_MIN_ELEV, 3), round(SURF_PROTECT_MAX_ELEV, 3)],
        'surfBandPosts': surf_band_posts,
        'surfBandModifiedPosts': surf_band_modified,
        'surfBandMaxAbsDiffM': round(surf_band_max_diff, 6),
        'surfBandLaplacianRmsM': round(laplacian_rms(out_grid, NX, NY, surf_pred), 4),
        'terraceSigmaM': round(TERRACE_SIGMA_CELLS * CELL_M, 2),
        'terraceRawLaplacianRmsM': round(laplacian_rms(raw, NX, NY, terrace_pred), 4),
        'terraceSmoothedLaplacianRmsM': round(laplacian_rms(out_grid, NX, NY, terrace_pred), 4),
        'deepSigmaM': round(DEEP_SIGMA_CELLS * CELL_M, 2),
        'deepRawLaplacianRmsM': round(laplacian_rms(raw, NX, NY, deep_pred), 4),
        'deepSmoothedLaplacianRmsM': round(laplacian_rms(out_grid, NX, NY, deep_pred), 4),
        'note': (
            '0-9 m surf band and intertidal beach (-8.095..+2.405 m NAVD88) are '
            'untouched; Gaussian de-stippling/de-striation applies only on the '
            'bluff terrace (> +1.5 m MSL, house/vegetation lidar returns) and '
            'offshore (> 9 m depth, survey track lines).'
        ),
    }

    osm_spots_by_name = {s['name']: s for s in osm['spots']}
    spots = []
    for num, preset_key, geo_name, display_name in CANON_BREAKS:
        os_node = osm_spots_by_name[geo_name]
        pr = geo['profiles'][geo_name]
        spots.append({
            'number': num,
            'preset': preset_key,
            'geoSpot': geo_name,
            'name': display_name,
            'label': f'{num} {display_name}',
            'x': round(os_node['x'], 1),
            'y': round(os_node['y'], 1),
            'uM': round(pr['uM'], 1),
            'offshoreM': round(os_node['offshore_m'], 1),
            'coastTangentDeg': round(pr['osmCoastTangentDeg'], 1),
            'bathyContourTangentDeg': round(pr['bathyContourTangentDeg'], 1),
            'reefElevationNavd88M': round(pr['reefElevationNavd88M'], 2),
            'shoreSlope': round(pr['shoreSlope'], 6),
            'stageOriginENU': [round(v, 2) for v in pr['stageOriginENU']],
            'stageAlongENU': [round(v, 8) for v in pr['stageAlongENU']],
            'stageShoreENU': [round(v, 8) for v in pr['stageShoreENU']],
            'stageBoundsM': [round(v, 1) for v in pr['stageBoundsM']],
        })

    # Context landmarks outside the 7 canon breaks (non-interactive orientation)
    context_spots = []
    for extra in ("Little Wind-an-Sea", "Suicide's", "Trees"):
        if extra in osm_spots_by_name:
            s = osm_spots_by_name[extra]
            if X0 <= s['x'] <= X1 and Y0 <= s['y'] <= Y1:
                context_spots.append({
                    'name': s['name'],
                    'x': round(s['x'], 1),
                    'y': round(s['y'], 1),
                    'uM': round(s['u'], 1),
                })

    avenues = []
    for ave_name, ave in sorted(osm.get('avenues', {}).items()):
        if X0 + 40 <= ave['x'] <= X1 - 40 and Y0 + 40 <= ave['y'] <= Y1 - 40:
            avenues.append({
                'name': ave_name.replace(' Avenue', ' Ave'),
                'x': round(ave['x'], 1),
                'y': round(ave['y'], 1),
            })

    coast_lines = clip_coast_polylines(
        osm['coast'], X0 - 36.0, X1 + 36.0, Y0 - 36.0, Y1 + 36.0
    )

    raw_bytes = struct.pack('<%dH' % len(vals_u16), *vals_u16)
    u16_b64 = base64.b64encode(raw_bytes).decode('ascii')

    return {
        'version': 1,
        'generatedFrom': {
            'bathy': BATHY_PATH.relative_to(ROOT).as_posix(),
            'bathySha256': hashlib.sha256(BATHY_PATH.read_bytes()).hexdigest(),
            'osm': OSM_PATH.relative_to(ROOT).as_posix(),
            'osmSha256': hashlib.sha256(OSM_PATH.read_bytes()).hexdigest(),
            'geoProfiles': GEO_PATH.relative_to(ROOT).as_posix(),
            'geoSha256': hashlib.sha256(GEO_PATH.read_bytes()).hexdigest(),
            'datum': 'NAVD88',
        },
        'origin': osm['origin'],
        'mslAboveNavd88M': MSL_ABOVE_NAVD88,
        'tideRangeM': [TIDE_MIN_M, TIDE_MAX_M],
        'mllwAboveNavd88M': MLLW_ABOVE_NAVD88,
        'mhhwAboveNavd88M': MHHW_ABOVE_NAVD88,
        'mslSource': (
            'NOAA CO-OPS station 9413450 (Monterey), metric datums; '
            'MSL - NAVD88 = 0.905 m'
        ),
        'demProcessing': dem_processing,
        'defaultView': {
            'x0': -200.0,
            'x1': 1900.0,
            'y0': -600.0,
            'y1': 1350.0,
        },
        'grid': {
            'x0': X0,
            'x1': X1,
            'y0': Y0,
            'y1': Y1,
            'cellM': CELL_M,
            'nx': NX,
            'ny': NY,
            'elevMinM': E_MIN,
            'elevMaxM': E_MAX,
            'actualMinM': round(lo_elev, 2),
            'actualMaxM': round(hi_elev, 2),
            'landFractionAtMsl': round(land_posts_at_msl / (NX * NY), 4),
            'u16': u16_b64,
        },
        'spots': spots,
        'contextSpots': context_spots,
        'avenues': avenues,
        'coastPolylines': coast_lines,
    }


def render(data) -> str:
    return (
        '// GENERATED by data/model/build_point_map.py; do not edit by hand.\n'
        '// Whole-point Pleasure Point plan-map DEM & canon break geometry.\n'
        '//\n'
        '// LICENCE & ATTRIBUTION (see LICENSES.md):\n'
        '//   - Elevations: NOAA NCEI Monterey Bay 1/3 arc-second Coastal DEM\n'
        '//     (monterey_13_navd88_2012.nc, NAVD88 metres) and NOAA CO-OPS\n'
        '//     station 9413450 tidal datums — U.S. Government public domain.\n'
        '//   - Coastline, surf-spot nodes, and ENU apex coordinate arrangement:\n'
        '//     Data (c) OpenStreetMap contributors, licensed under ODbL 1.0\n'
        '//     (https://opendatacommons.org/licenses/odbl/1-0/). Because public-domain\n'
        '//     NCEI elevations are arranged on the OSM-derived ENU apex frame,\n'
        '//     this derived database module carries ODbL 1.0 share-alike/attribution.\n'
        'export const PP_POINT_MAP = Object.freeze('
        + json.dumps(data, indent=2)
        + ');\n'
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true',
                    help='verify data/model/pp_point_map.js matches its sources byte-for-byte')
    ap.add_argument('--out', default=str(OUT_PATH), metavar='PATH',
                    help='override output JS module path')
    args = ap.parse_args()
    out_path = Path(args.out)

    data = build()
    text = render(data)

    if args.check:
        if not out_path.exists() or out_path.read_text(encoding='utf-8') != text:
            print(f'STALE: {out_path} does not match its sources')
            return 1
        print(f'current: {out_path} ({len(text) / 1024:.1f} KB)')
        return 0

    out_path.write_text(text, encoding='utf-8')
    dp = data['demProcessing']
    g = data['grid']
    print(f"wrote {out_path.name} ({g['nx']}x{g['ny']} @ {g['cellM']}m, {len(text) / 1024:.1f} KB)")
    print(f"  elev {g['actualMinM']:.2f}..{g['actualMaxM']:.2f} m NAVD88, land@MSL {100 * g['landFractionAtMsl']:.1f}%")
    print(f"  surf band 0-9m untouched: modified={dp['surfBandModifiedPosts']}/{dp['surfBandPosts']} (maxDiff={dp['surfBandMaxAbsDiffM']} m)")
    print(f"  terrace Laplacian RMS: {dp['terraceRawLaplacianRmsM']:.3f} -> {dp['terraceSmoothedLaplacianRmsM']:.3f} m")
    print(f"  deep >9m Laplacian RMS: {dp['deepRawLaplacianRmsM']:.3f} -> {dp['deepSmoothedLaplacianRmsM']:.3f} m")
    return 0


if __name__ == '__main__':
    sys.exit(main())
