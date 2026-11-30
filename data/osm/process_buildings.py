#!/usr/bin/env python3
"""Export Pleasure Point coastal building footprints into local ENU JSON.

Supports two inputs (both pure Python stdlib, zero external GIS dependencies):
  1. Santa Cruz County 2015 GIS Building Footprints (public domain, preferred):
       python3 data/osm/process_buildings.py --scco /path/to/SCCoBldgFoot.shp
     Download: https://purl.stanford.edu/zx559pg1400
     Projection: NAD83 / California Zone III (FIPS 0403, US survey feet, EPSG:2227).
  2. OpenStreetMap Overpass extract (ODbL 1.0 fallback):
       python3 data/osm/process_buildings.py --osm

Output: data/osm/pp_buildings.json — building footprint rings in local
        east/north metres from the Pleasure Point apex (stage_frame.py).
"""
import argparse
import json
import math
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "bathy"))
from stage_frame import load_origin, make_projector  # noqa: E402

# Pleasure Point coastal reach covering all 7 mapped spots (Sewer Peak -> Private's)
CLIP_SOUTH = 36.9496
CLIP_WEST = -121.9815
CLIP_NORTH = 36.9708
CLIP_EAST = -121.9535

SIMPLIFY_TOL_M = 0.7
AREA_MIN_M2 = 38.0
AREA_MAX_M2 = 680.0
MAX_VERTICES = 16

# --- Exact ellipsoidal 2SP Lambert Conformal Conic (EPSG:2227, GRS 1980) ---
_A = 6378137.0
_INV_F = 298.257222101
_F = 1.0 / _INV_F
_E2 = 2.0 * _F - _F * _F
_E = math.sqrt(_E2)
_FT_US = 1200.0 / 3937.0
_FE_M = 6561666.666666666 * _FT_US
_FN_M = 1640416.666666667 * _FT_US
_LON0 = math.radians(-120.5)
_LAT0 = math.radians(36.5)
_LAT1 = math.radians(37.0 + 4.0 / 60.0)
_LAT2 = math.radians(38.0 + 26.0 / 60.0)


def _lcc_m(phi):
    s = math.sin(phi)
    return math.cos(phi) / math.sqrt(1.0 - _E2 * s * s)


def _lcc_t(phi):
    s = math.sin(phi)
    return math.tan(math.pi / 4.0 - phi / 2.0) / (((1.0 - _E * s) / (1.0 + _E * s)) ** (_E / 2.0))


_M1 = _lcc_m(_LAT1)
_M2 = _lcc_m(_LAT2)
_T0 = _lcc_t(_LAT0)
_T1 = _lcc_t(_LAT1)
_T2 = _lcc_t(_LAT2)
_N = (math.log(_M1) - math.log(_M2)) / (math.log(_T1) - math.log(_T2))
_BIG_F = _M1 / (_N * (_T1 ** _N))
_RHO0 = _A * _BIG_F * (_T0 ** _N)


def epsg2227_to_latlon(x_ft, y_ft):
    """Inverse Lambert Conformal Conic (EPSG:2227 US survey feet -> WGS84/NAD83 deg)."""
    x = x_ft * _FT_US - _FE_M
    y = y_ft * _FT_US - _FN_M
    rho = math.hypot(x, _RHO0 - y)
    if _N < 0:
        rho = -rho
    theta = math.atan2(x, _RHO0 - y)
    t = (rho / (_A * _BIG_F)) ** (1.0 / _N)
    phi = math.pi / 2.0 - 2.0 * math.atan(t)
    for _ in range(8):
        s = math.sin(phi)
        phi_next = math.pi / 2.0 - 2.0 * math.atan(t * (((1.0 - _E * s) / (1.0 + _E * s)) ** (_E / 2.0)))
        if abs(phi_next - phi) < 1e-12:
            phi = phi_next
            break
        phi = phi_next
    lon = _LON0 + theta / _N
    return math.degrees(phi), math.degrees(lon)


def latlon_to_epsg2227(lat_deg, lon_deg):
    """Forward Lambert Conformal Conic (deg -> EPSG:2227 US survey feet)."""
    phi = math.radians(lat_deg)
    lam = math.radians(lon_deg)
    rho = _A * _BIG_F * (_lcc_t(phi) ** _N)
    theta = _N * (lam - _LON0)
    x_m = _FE_M + rho * math.sin(theta)
    y_m = _FN_M + _RHO0 - rho * math.cos(theta)
    return x_m / _FT_US, y_m / _FT_US


# --- Geometry helpers ---
def signed_area(ring):
    total = 0.0
    n = len(ring)
    for i in range(n):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % n]
        total += x0 * y1 - x1 * y0
    return 0.5 * total


def point_seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dy * dy
    if l2 <= 1e-12:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))


def dp_simplify_open(pts, tol):
    if len(pts) <= 2:
        return list(pts)
    a, b = pts[0], pts[-1]
    best_i, best_d = -1, -1.0
    for i in range(1, len(pts) - 1):
        d = point_seg_dist(pts[i], a, b)
        if d > best_d:
            best_d, best_i = d, i
    if best_d > tol:
        left = dp_simplify_open(pts[: best_i + 1], tol)
        right = dp_simplify_open(pts[best_i:], tol)
        return left[:-1] + right
    return [a, b]


def simplify_ring(pts, tol):
    if len(pts) <= 4:
        return list(pts)
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    i0 = max(range(len(pts)), key=lambda i: (pts[i][0] - cx) ** 2 + (pts[i][1] - cy) ** 2)
    i1 = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[i0][0]) ** 2 + (pts[i][1] - pts[i0][1]) ** 2)
    if i0 == i1:
        return list(pts)
    if i0 > i1:
        i0, i1 = i1, i0
    arc1 = dp_simplify_open(pts[i0 : i1 + 1], tol)
    arc2 = dp_simplify_open(pts[i1:] + pts[: i0 + 1], tol)
    return arc1[:-1] + arc2[:-1]


def clean_ring(pts):
    pts = simplify_ring(pts, SIMPLIFY_TOL_M)
    if len(pts) < 3 or len(pts) > MAX_VERTICES:
        return None
    area = signed_area(pts)
    if not (AREA_MIN_M2 <= abs(area) <= AREA_MAX_M2):
        return None
    if area < 0:
        pts.reverse()
    ring = [[round(x, 1), round(y, 1)] for x, y in pts]
    dedup = []
    for p in ring:
        if not dedup or dedup[-1] != p:
            dedup.append(p)
    if len(dedup) > 1 and dedup[0] == dedup[-1]:
        dedup.pop()
    if len(dedup) < 3 or len(dedup) > MAX_VERTICES:
        return None
    if len({tuple(p) for p in dedup}) != len(dedup):
        return None
    return dedup


def iter_shp_polygons(shp_path, bbox_ft):
    """Stream outer polygon rings from an ESRI .shp file, culling by bbox_ft."""
    bxmin, bymin, bxmax, bymax = bbox_ft
    with open(shp_path, "rb") as f:
        header = f.read(100)
        if len(header) < 100:
            raise ValueError("Truncated shapefile header")
        while True:
            rec_hdr = f.read(8)
            if len(rec_hdr) < 8:
                break
            _, content_words = struct.unpack(">ii", rec_hdr)
            body = f.read(content_words * 2)
            if len(body) < 4:
                break
            shape_type = struct.unpack("<i", body[:4])[0]
            if shape_type not in (5, 15, 25):  # Polygon / PolygonZ / PolygonM
                continue
            xmin, ymin, xmax, ymax, num_parts, num_points = struct.unpack("<ddddii", body[4:44])
            if xmax < bxmin or ymax < bymin or xmin > bxmax or ymin > bymax:
                continue
            if num_parts <= 0 or num_points < 4:
                continue
            parts_end = 44 + 4 * num_parts
            parts = struct.unpack(f"<{num_parts}i", body[44:parts_end])
            pts_end = parts_end + 16 * num_points
            coords = struct.unpack(f"<{2 * num_points}d", body[parts_end:pts_end])
            # Skip multi-ring footprints with holes (interiors)
            rings = []
            for p_idx in range(num_parts):
                start = parts[p_idx]
                end = parts[p_idx + 1] if p_idx + 1 < num_parts else num_points
                ring = [(coords[2 * i], coords[2 * i + 1]) for i in range(start, end)]
                if len(ring) >= 4 and ring[0] == ring[-1]:
                    ring = ring[:-1]
                if len(ring) >= 3:
                    rings.append(ring)
            # Keep single-outer-ring polygons (or outer rings where signed area < 0 in SHP CW convention)
            if len(rings) == 1:
                yield rings[0]
            else:
                # Yield only outer rings (CW in ESRI shapefile = negative signed area)
                outers = [r for r in rings if signed_area(r) < 0]
                if len(outers) == len(rings):
                    for r in outers:
                        yield r


def export_scco(shp_path):
    lat0, lon0, _ = load_origin(HERE / "pp_geometry.json")
    to_xy, _ = make_projector(lat0, lon0)

    # Transform clip box corners to EPSG:2227 feet for fast bbox culling
    corners = [
        latlon_to_epsg2227(CLIP_SOUTH, CLIP_WEST),
        latlon_to_epsg2227(CLIP_SOUTH, CLIP_EAST),
        latlon_to_epsg2227(CLIP_NORTH, CLIP_WEST),
        latlon_to_epsg2227(CLIP_NORTH, CLIP_EAST),
    ]
    bbox_ft = (
        min(c[0] for c in corners) - 200,
        min(c[1] for c in corners) - 200,
        max(c[0] for c in corners) + 200,
        max(c[1] for c in corners) + 200,
    )

    items = []
    for raw_ring in iter_shp_polygons(shp_path, bbox_ft):
        latlons = [epsg2227_to_latlon(x, y) for x, y in raw_ring]
        clat = sum(p[0] for p in latlons) / len(latlons)
        clon = sum(p[1] for p in latlons) / len(latlons)
        if not (CLIP_SOUTH <= clat <= CLIP_NORTH and CLIP_WEST <= clon <= CLIP_EAST):
            continue
        pts = [to_xy(lat, lon) for lat, lon in latlons]
        ring = clean_ring(pts)
        if ring is None:
            continue
        cx = round(sum(p[0] for p in ring) / len(ring), 1)
        cy = round(sum(p[1] for p in ring) / len(ring), 1)
        items.append((cx, cy, ring))

    items.sort()
    footprints = [ring for _, _, ring in items]
    if not footprints:
        raise ValueError("No Pleasure Point buildings found in SCCoBldgFoot.shp")

    metadata = {
        "attribution": "Santa Cruz County GIS 2015 Building Footprints (public domain) projected onto Pleasure Point OSM apex frame (© OpenStreetMap contributors, ODbL 1.0)",
        "source": "https://purl.stanford.edu/zx559pg1400",
        "license": "Public domain footprints; arrangement on OSM apex frame under ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/)",
        "origin": {"lat": lat0, "lon": lon0},
        "units": "local metres east and north from Pleasure Point apex",
    }
    return format_json(metadata, footprints), len(footprints)


def export_osm():
    lat0, lon0, _ = load_origin(HERE / "pp_geometry.json")
    to_xy, _ = make_projector(lat0, lon0)
    raw = json.loads((HERE / "buildings_raw.json").read_text())

    items = []
    for el in raw.get("elements", []):
        if el.get("type") != "way":
            continue
        geom = el.get("geometry") or []
        if len(geom) < 4 or geom[0]["lat"] != geom[-1]["lat"] or geom[0]["lon"] != geom[-1]["lon"]:
            continue
        pts = [to_xy(p["lat"], p["lon"]) for p in geom[:-1]]
        ring = clean_ring(pts)
        if ring is None:
            continue
        cx = round(sum(p[0] for p in ring) / len(ring), 1)
        cy = round(sum(p[1] for p in ring) / len(ring), 1)
        items.append((cx, cy, ring))

    items.sort()
    footprints = [ring for _, _, ring in items]
    metadata = {
        "attribution": "© OpenStreetMap contributors",
        "source": "https://www.openstreetmap.org/copyright",
        "license": "https://opendatacommons.org/licenses/odbl/1-0/",
        "origin": {"lat": lat0, "lon": lon0},
        "units": "local metres east and north from Pleasure Point apex",
    }
    return format_json(metadata, footprints), len(footprints)


def format_json(metadata, footprints):
    prefix = json.dumps(metadata, indent=2).removesuffix("\n}")
    rows = ",\n".join("    " + json.dumps(ring, separators=(",", ":")) for ring in footprints)
    return prefix + ',\n  "footprints": [\n' + rows + "\n  ]\n}\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scco", type=Path, help="Path to SCCoBldgFoot.shp")
    parser.add_argument("--osm", action="store_true", help="Export from buildings_raw.json instead")
    args = parser.parse_args()

    out_path = HERE / "pp_buildings.json"
    if args.scco:
        text, count = export_scco(args.scco)
    elif args.osm:
        text, count = export_osm()
    else:
        parser.error("pass --scco /path/to/SCCoBldgFoot.shp or --osm")

    out_path.write_text(text)
    print(f"Exported {count} Pleasure Point building footprints -> {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
