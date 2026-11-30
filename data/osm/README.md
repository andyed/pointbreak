# data/osm — real-world geometry substrate

Pulled 2026-08-09 from the Overpass API (kumi.systems mirror; the main
overpass-api.de instance was rate-limiting).

Data © OpenStreetMap contributors, licensed ODbL 1.0
(https://www.openstreetmap.org/copyright).

## Files

- `coastline_raw.json` — `natural=coastline` ways, bbox (36.948, -121.990,
  36.972, -121.930): apex of Pleasure Point through Capitola.
- `refs_raw.json` — `sport=surfing` nodes (the spots themselves are mapped!),
  numbered avenues (32nd–41st) for georeferencing stair access, East Cliff Dr.
- `process.py` — stitches the coastline ways into one polyline, projects to
  local meters (equirectangular about the apex), computes each spot's
  down-point arclength u, offshore distance, and local coast tangent.
- `pp_geometry.json` — the output. `coast` is [[x,y],…] east/north meters from
  the apex; `coast_u` the matching arclength; `spots` sorted by u.
- `process_buildings.py` — stdlib-only processor (`--scco /path/to/SCCoBldgFoot.shp`)
  that streams the public-domain 2015 Santa Cruz County GIS building footprints
  (https://purl.stanford.edu/zx559pg1400, EPSG:2227), inverts the Lambert
  Conformal Conic projection, projects into local east/north metres from the
  Pleasure Point apex (`stage_frame.py`), simplifies rings, and filters to
  low-rise footprints (38–680 m²).
- `pp_buildings.json` — 3,925 Pleasure Point coastal building footprints read by
  `web-three/js/buildings.js`. Public-domain county footprints arranged on the
  OSM apex frame (ODbL 1.0).
- `paths_raw.json` — Overpass `highway` extract (roads, coastal paths, surf
  access stairs) for Pleasure Point.
- `process_paths.py` — projects and simplifies ways into `pp_paths.json`
  (322 ways: 15 arterials, 156 residential roads, 143 bluff/foot paths, 8 stairs)
  read by `web-three/js/paths.js`.
- `detect_trees.py` — detects dark coastal conifers/cypresses from 4-band USGS
  NAIPPlus NIR imagery (`NDVI > 0.26`, `brightness < 108`, dry bluff `>= 4.5 m`,
  outside building footprints) and writes `pp_trees.json` (`1,093` crowns) read
  by `web-three/js/trees.js`.

## Refetch

```bash
curl -s "https://overpass.kumi.systems/api/interpreter" \
  --data-urlencode 'data=[out:json][timeout:60];(way["natural"="coastline"](36.948,-121.990,36.972,-121.930););out geom;' \
  -o coastline_raw.json
# (see git history for the refs query)
python3 process.py
```

## Licence

These files are a derivative database of OpenStreetMap: **ODbL 1.0**, not MIT.
Data (c) OpenStreetMap contributors. See ../../LICENSES.md.
