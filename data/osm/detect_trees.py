#!/usr/bin/env python3
"""Detect Pleasure Point cliffside & coastal tree crowns from USGS NAIPPlus 4-band NIR.

Runs under /opt/homebrew/bin/python3.14 (needs numpy, scipy, rasterio).
Input: 4-band (R, G, B, NIR) USGS NAIPPlus GeoTIFF covering Pleasure Point,
       plus data/bathy/pp_bathy.json and data/osm/pp_geometry.json.
Output: data/osm/pp_trees.json — measured tree crowns [[e, n, crown_d_m], ...]
        in local east/north metres from the Pleasure Point apex (stage_frame.py).

Public-domain USGS NAIP imagery; arrangement on OSM apex frame under ODbL 1.0.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import rasterio
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "bathy"))
from stage_frame import StageGrid, load_origin, make_projector  # noqa: E402


def point_in_poly(x, y, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("naip_tif", type=Path, help="4-band USGS NAIPPlus GeoTIFF")
    parser.add_argument("--max-bright", type=float, default=108.0)
    parser.add_argument("--min-ndvi", type=float, default=0.26)
    parser.add_argument("--max-inland-m", type=float, default=380.0)
    args = parser.parse_args()

    lat0, lon0, geo = load_origin(HERE / "pp_geometry.json")
    to_xy, _ = make_projector(lat0, lon0)
    bathy = StageGrid.from_json(HERE.parent / "bathy" / "pp_bathy.json")
    coast = np.array(geo["coast"], dtype=np.float32)

    # Load building footprints so crowns never plant inside a house roof
    bldg_path = HERE / "pp_buildings.json"
    bldg_boxes = []
    if bldg_path.exists():
        bdata = json.loads(bldg_path.read_text())
        for ring in bdata.get("footprints", []):
            xs = [p[0] for p in ring]
            ys = [p[1] for p in ring]
            bldg_boxes.append((min(xs), min(ys), max(xs), max(ys), ring))

    with rasterio.open(args.naip_tif) as d:
        if d.count < 4:
            raise ValueError(f"Expected 4-band R/G/B/NIR NAIP TIFF, got {d.count} bands")
        r, g, b, nir = (d.read(i).astype(np.float32) for i in (1, 2, 3, 4))
        H, W = r.shape
        tf = d.transform

    cols, rows = np.meshgrid(np.arange(W, dtype=np.float32) + 0.5, np.arange(H, dtype=np.float32) + 0.5)
    lon = tf.c + cols * tf.a
    lat = tf.f + rows * tf.e
    coslat = math.cos(math.radians(lat0))
    k = math.radians(1) * 6371000.0
    e = (lon - lon0) * k * coslat
    n = (lat - lat0) * k
    px = abs(tf.a) * k * coslat

    ndvi = (nir - r) / np.maximum(nir + r, 1.0)
    bright = (r + g + b) / 3.0

    # Sample bathy/DEM elevation grid (NAVD88 m) on NAIP pixels
    elev_arr = np.array([[v if v is not None else np.nan for v in row] for row in bathy.rows], dtype=np.float32)
    bc = np.clip(((e - bathy.x0) / bathy.dx).astype(np.int32), 0, bathy.ncols - 1)
    br = np.clip(((n - bathy.y0) / bathy.dy).astype(np.int32), 0, bathy.nrows - 1)
    in_bathy = (e >= bathy.x0) & (e <= bathy.x_max()) & (n >= bathy.y0) & (n <= bathy.y_max())
    ground = np.where(in_bathy, elev_arr[br, bc], np.nan)

    # Dark conifers / coastal cypress & eucalyptus: high NDVI, low visible brightness,
    # strictly on dry bluff land (>= 4.5 m NAVD88 so ocean kelp is excluded).
    mask = np.isfinite(ground) & (ground >= 4.5) & (ndvi > args.min_ndvi) & (bright < args.max_bright)
    mask = ndi.binary_closing(ndi.binary_opening(mask, iterations=1), iterations=2)
    dist = ndi.distance_transform_edt(mask)
    win = max(5, int(round(6.5 / px)))
    peaks = (ndi.maximum_filter(dist, size=win) == dist) & (dist >= 2.3 / px)
    ys, xs = np.where(peaks)

    crowns = []
    seen = []
    for yy, xx in sorted(zip(ys, xs), key=lambda p: -dist[p]):
        ce = float(e[yy, xx])
        cn = float(n[yy, xx])
        rad = float(dist[yy, xx] * px)
        d_m = min(22.0, max(5.5, 2.0 * rad))

        # Keep coastal/cliffside strip within max_inland_m of the OSM coastline
        d_coast = float(np.min(np.hypot(coast[:, 0] - ce, coast[:, 1] - cn)))
        if d_coast > args.max_inland_m:
            continue

        # De-overlap nearby peaks
        if any(math.hypot(ce - ae, cn - an) < max(5.5, 0.78 * (rad + ar)) for ae, an, ar in seen):
            continue

        # Skip if center falls inside a building footprint
        in_house = False
        for bx0, by0, bx1, by1, ring in bldg_boxes:
            if bx0 <= ce <= bx1 and by0 <= cn <= by1 and point_in_poly(ce, cn, ring):
                in_house = True
                break
        if in_house:
            continue

        seen.append((ce, cn, rad))
        crowns.append([round(ce, 1), round(cn, 1), round(d_m, 1)])

    crowns.sort()
    if not crowns:
        raise ValueError("No tree crowns detected in NAIP imagery")

    metadata = {
        "attribution": "USGS NAIPPlus 4-band NIR imagery (public domain) projected onto Pleasure Point OSM apex frame (© OpenStreetMap contributors, ODbL 1.0)",
        "source": "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer",
        "license": "Public domain imagery; arrangement on OSM apex frame under ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/)",
        "origin": {"lat": lat0, "lon": lon0},
        "units": "local metres east, north from Pleasure Point apex, and inscribed crown diameter m",
    }
    prefix = json.dumps(metadata, indent=2).removesuffix("\n}")
    rows_txt = ",\n".join("    " + json.dumps(c, separators=(",", ":")) for c in crowns)
    out_path = HERE / "pp_trees.json"
    out_path.write_text(prefix + ',\n  "crowns": [\n' + rows_txt + "\n  ]\n}\n")
    print(f"Detected {len(crowns)} cliffside/coastal tree crowns (px={px:.2f} m) -> {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
