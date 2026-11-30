#!/usr/bin/env python3
"""Process raw Overpass highway ways into Pleasure Point local ENU JSON.

Inputs (same dir): paths_raw.json (Overpass JSON, out body geom),
                   pp_geometry.json (stage origin).
Output: pp_paths.json — ODbL-attributed roads, coastal paths, and surf stairs
        in local east/north metres from the Pleasure Point apex (stage_frame.py).

Stdlib only. Data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "bathy"))
from stage_frame import load_origin, make_projector  # noqa: E402

SIMPLIFY_TOL_M = 0.35

KIND_SPEC = {
    "tertiary": ("arterial", 7.0),
    "residential": ("road", 5.4),
    "unclassified": ("road", 5.2),
    "cycleway": ("path", 3.0),
    "pedestrian": ("path", 2.8),
    "footway": ("path", 2.4),
    "path": ("path", 2.2),
    "steps": ("stairs", 2.2),
}


def point_seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dy * dy
    if l2 <= 1e-12:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))


def dp_simplify(pts, tol):
    if len(pts) <= 2:
        return list(pts)
    a, b = pts[0], pts[-1]
    best_i, best_d = -1, -1.0
    for i in range(1, len(pts) - 1):
        d = point_seg_dist(pts[i], a, b)
        if d > best_d:
            best_d, best_i = d, i
    if best_d > tol:
        left = dp_simplify(pts[: best_i + 1], tol)
        right = dp_simplify(pts[best_i:], tol)
        return left[:-1] + right
    return [a, b]


def polyline_length(pts):
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))


def build_json():
    lat0, lon0, _ = load_origin(HERE / "pp_geometry.json")
    to_xy, _ = make_projector(lat0, lon0)
    raw = json.loads((HERE / "paths_raw.json").read_text())

    ways = []
    counts = {"arterial": 0, "road": 0, "path": 0, "stairs": 0}

    for el in raw.get("elements", []):
        if el.get("type") != "way":
            continue
        tags = el.get("tags") or {}
        hw = tags.get("highway")
        if hw not in KIND_SPEC:
            continue
        # Skip underground tunnels or indoor corridors
        if tags.get("tunnel") in ("yes", "building_passage") or tags.get("indoor") == "yes":
            continue
        geom = el.get("geometry") or []
        if len(geom) < 2:
            continue
        kind, width = KIND_SPEC[hw]
        pts = [to_xy(p["lat"], p["lon"]) for p in geom]
        pts = dp_simplify(pts, SIMPLIFY_TOL_M)
        rounded = []
        for x, y in pts:
            p = [round(x, 1), round(y, 1)]
            if not rounded or rounded[-1] != p:
                rounded.append(p)
        if len(rounded) < 2:
            continue
        if polyline_length(rounded) < (2.5 if kind == "stairs" else 4.0):
            continue
        counts[kind] += 1
        ways.append({"k": kind, "w": width, "pts": rounded})

    if not ways:
        raise ValueError("No Pleasure Point paths/roads/stairs found in paths_raw.json")

    # Sort deterministically: roads first, then paths, then stairs
    order = {"arterial": 0, "road": 1, "path": 2, "stairs": 3}
    ways.sort(key=lambda w: (order[w["k"]], w["pts"][0][0], w["pts"][0][1]))

    metadata = {
        "attribution": "© OpenStreetMap contributors",
        "source": "https://www.openstreetmap.org/copyright",
        "license": "https://opendatacommons.org/licenses/odbl/1-0/",
        "origin": {"lat": lat0, "lon": lon0},
        "units": "local metres east and north from Pleasure Point apex",
        "counts": counts,
    }
    prefix = json.dumps(metadata, indent=2).removesuffix("\n}")
    rows = ",\n".join("    " + json.dumps(w, separators=(",", ":")) for w in ways)
    return prefix + ',\n  "ways": [\n' + rows + "\n  ]\n}\n", counts


def main():
    text, counts = build_json()
    out_path = HERE / "pp_paths.json"
    if "--check" in sys.argv:
        existing = out_path.read_text() if out_path.exists() else ""
        if existing != text:
            sys.exit(f"{out_path} is out of date; run python3 data/osm/process_paths.py")
        print(f"OK: {out_path.name} matches ({counts})")
        return
    out_path.write_text(text)
    print(f"Exported {sum(counts.values())} ways {counts} -> {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
