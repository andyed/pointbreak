# Licensing

Short version: **the code and the writing are MIT. Some of the data is not.**

A blanket MIT grant over this repository would be wrong, because the OSM-derived
files carry ODbL's share-alike obligation, which the repository owner cannot
relicense away. The split below is the accurate statement.

## MIT — code, docs, figures, renders

Everything not listed in the sections below, including:

- `web-three/` (excluding `web-three/vendor/`) — the renderer
- `data/osm/process.py`, `data/bathy/process_bathy.py`,
  `data/model/build_geo_profiles.py`, `data/model/build_depth_patches.py`,
  `docs/figures/gen_*.py`, `scripts/`, `tests/` — the processing and build tools
- `docs/` prose: `MODEL.md`, `WEB_THREE_SPEC.md`, `research/`
- `docs/figures/*.svg` and `docs/figures/assets/*.png` — figures and renders.
  Under ODbL these are **Produced Works**: a map or plot made *from* the
  database is not itself the database, so they may be MIT-licensed provided
  OpenStreetMap is credited. They are — in each figure and in the page footer.

Copyright (c) 2026 Andy Edmonds. See [LICENSE](LICENSE).

## ODbL 1.0 — the OpenStreetMap-derived database files

**Open Database License v1.0**, https://opendatacommons.org/licenses/odbl/1-0/
Data © OpenStreetMap contributors, https://www.openstreetmap.org/copyright

| File | Why |
|---|---|
| `data/osm/coastline_raw.json` | verbatim Overpass extract |
| `data/osm/refs_raw.json` | verbatim Overpass extract |
| `data/osm/pp_geometry.json` | derivative database: OSM geometry reprojected |
| `data/osm/pp_buildings.json` | public-domain 2015 Santa Cruz County GIS building footprints (`SCCoBldgFoot.shp`, https://purl.stanford.edu/zx559pg1400) projected onto the OSM apex frame (arrangement is ODbL 1.0) |
| `data/osm/paths_raw.json` | verbatim Overpass highway/footway/steps extract |
| `data/osm/pp_paths.json` | derivative database: OSM roads, bluff paths, and surf-access stairs reprojected into Pleasure Point ENU metres |
| `data/osm/pp_trees.json` | public-domain USGS NAIPPlus 4-band NIR tree crown detections projected onto the OSM apex frame (arrangement is ODbL 1.0) |
| `data/model/pp_geo_profiles.js` | generated from `pp_geometry.json`; encodes OSM node positions and OSM-derived stage frames |
| `data/model/pp_depth_patches.js` | NCEI elevations (public domain) **resampled onto an OSM-derived frame**, so the arrangement is a derivative database |
| `data/model/pp_point_map.js` | whole-point NCEI elevation crop (public domain) **arranged on the OSM-derived ENU apex frame** with OSM coastline and break nodes, so the arrangement is a derivative database |

If you redistribute those files, or a database derived from them, ODbL requires
you to attribute OpenStreetMap and to offer the derived database under ODbL.
Redistributing only a *rendering* made from them does not trigger share-alike;
attribution is still required.

## Public domain — NOAA bathymetry

`data/bathy/bathy_subset.ascii` and `data/bathy/pp_bathy.json` are derived from
the NOAA NCEI Monterey Bay 1/3 arc-second Coastal DEM
(`monterey_13_navd88_2012.nc`). Work of the U.S. Government; no copyright.
Attribution is a courtesy, not an obligation — we give it anyway.

The tidal datum (MSL − NAVD88 = 0.905 m) comes from NOAA CO-OPS station 9413450
(Monterey). Also public domain.

### Candidate grids added 2026-09-01 (`data/bathy/candidates/`, `data/bathy/pp_bathy_*.json`)

Evaluated in `docs/research/BATHY_SOURCES_2026-09-01.md`; none is wired into
the runtime.

| File | Source | Licence |
|---|---|---|
| `data/bathy/bathy_subset_wide.ascii`, `data/bathy/pp_bathy_ncei13_wide.json` | same NOAA NCEI Monterey 1/3 arc-second DEM, wider OPeNDAP window | public domain (US Government) |
| `data/bathy/candidates/ncei_cudem19/*.tif`, `data/bathy/pp_bathy_cudem19.json` | NOAA NCEI / CIRES CUDEM 1/9 arc-second tile `ncei19_n37x00_w122x00_2023v1`, doi:10.25921/ds9v-ky35 | public domain; "Not subject to copyright protection within the United States." Not for navigation. |
| `data/bathy/candidates/csmp_aptos/README.md` (no data files committed) | USGS California Seafloor Mapping Program, DS 781, *Bathymetry [USGS]--Offshore Aptos, California* (Dartnell, Ritchie, Finlayson 2015), doi:10.5066/F7K35RQB | public domain, marked **CC0 1.0 Universal** by USGS; attribution to USGS PCMSC requested. Not for navigation. Evaluated and found not to cover the reef; the clip and JSON are gitignored, only the README (provenance, recipe, coverage numbers) is kept. |

The `pp_bathy_*.json` files are those grids resampled onto the OSM-derived
stage frame, so — like `data/model/pp_depth_patches.js` above — their
*arrangement* is a derivative of ODbL data even though the elevations are
public domain. The `*_pp_clip.tif` files are plain spatial subsets in the
sources' own coordinate systems and carry no ODbL obligation. The full
downloads under `candidates/*/raw/` are gitignored, not redistributed.

## Wave records in `data/benchmarks/` — the archives' own terms

The CDIP windows behind the wave-set benchmark are third-party measurements,
redistributed unmodified apart from subsetting. They are **not**
MIT. `data/benchmarks/README.md` indexes them; each `manifest.json` records the
source URL, the terms and a hash of every file.

| Files | Source | Terms, from the source file's `license` attribute |
|---|---|---|
| `data/benchmarks/cdip_433_duck17m/{window_*.csv,bulk_qc.json}`, `data/benchmarks/duck_waverider17m/{window_*.csv,station_meta.json}` | CDIP station 433, Duck FRF 17 m, deployment 13, thredds.cdip.ucsd.edu | "These data may be redistributed and used without restriction." |
| `data/benchmarks/cdip_156_monterey/{window_*.csv,bulk_qc.json}` | CDIP station 156, Monterey Canyon Outer, deployment 12 | same |

Acknowledgements, as the archives ask. CDIP: data furnished by the Coastal Data
Information Program (CDIP), Integrative Oceanography Division, operated by the
Scripps Institution of Oceanography, under the sponsorship of the U.S. Army
Corps of Engineers and the California Department of Parks and Recreation. FRF
(for the derived summaries and figure): data are provided by the US Army Engineer Research & Development Center,
Coastal and Hydraulics Laboratory's Field Research Facility in Duck, NC.

**USACE FRF lidar: cited and fetched, not redistributed.** The Duck lidar run
uses two bursts of `lidarWaveGauge110`, June 2026, from the USACE/CHL Field
Research Facility (chldata.erdc.dren.mil). The archive's terms allow
redistribution with acknowledgement but add: "Use or reproduction of these
data for commercial purposes is prohibited without prior written permission."
This repository does not carry that condition, so the bursts and their bulk
table are gitignored and `scripts/bench_wave_sets.py` fetches them on first
run. They were in the tree for commits `36d7bea` to `aca7188` and remain in
that history. What is committed from them is derived: the manifest (source
URL, selection, file hashes), the summaries and the figure.

The summaries, manifests and figures made from all of these records are this
repository's own work and are MIT.

## Third-party and studio open-source code

`web-three/vendor/three.module.js` and `web-three/vendor/OrbitControls.js` are
**three.js**, r170, MIT License, Copyright © 2010-2024 three.js authors.
https://github.com/mrdoob/three.js — see `web-three/vendor/VENDOR.md` for the
pinned version and source URLs.

`web-three/js/fft-sea.js` is a port of the `SpectralCascade` class in
**ocean-simulation**, MIT License, Copyright © 2026 Techartist.
https://github.com/iamtechartist/ocean-simulation — the file's header says what
was kept and what was changed, and carries the full MIT notice. Our changes to
it are MIT under this repository's [LICENSE](LICENSE).

`web-three/vendor/fisheye/` (`fisheye-core.js`, `fisheye-menu.js`,
`fisheye-menu.css`) is **fisheye-menu**, 0.1.0 @ `899379e`, MIT License,
Copyright © 2026 Andy Edmonds. https://github.com/andyed/fisheye-menu — local
adaptations (per-item base weights, height-scaled font clamps, and a horizontal
viewport clamp on top-level panels) are noted in `web-three/vendor/VENDOR.md`.

`docs/figures/vendor/reading-doppler.js` is **reading-doppler** (ReadingDoppler
v0.2.2, build 2026-10-02; paragraph-level reading-time tracker with
viewport-band decomposition), MIT License, Copyright © 2026 Andy Edmonds.
https://github.com/andyed/reading-doppler (`package.json` `"license": "MIT"`).

## Sources that are cited, not redistributed

`docs/research/` cites published guides and papers (Surfer.com, Sunny
California, Hutt/Black/Mead, Battjes, McCowan, Storlazzi et al.). Those are
referenced and paraphrased under normal citation practice; none of their text
is reproduced at length here, and none of it is relicensed by this repository.

**CDIP (Scripps / US federal) is a different case — it is redistributed.**
`data/climatology/pp_cdip_climatology.json` holds statistics derived from the
CDIP MOP v1.1 SC116 hindcast, obtained from thredds.cdip.ucsd.edu. CDIP data is
publicly funded and carries no redistribution restriction; CDIP asks for
acknowledgement, which this repository gives here, in
`data/climatology/README.md`, and in `docs/research/PP_CDIP_CLIMATOLOGY.md`.
The raw pull itself is not committed (gitignored, regenerable) — that is a
repository-size decision, not a licence one.

**surf-forecast.com.** `data/climatology/pp_surfforecast_climatology.json` and
`docs/research/PP_SWELL_CLIMATOLOGY.md` hold numeric readings transcribed from
surf-forecast.com's published break-statistics graphs, with attribution. The
graph images are their copyrighted content and are **not** stored or
redistributed here; the refetch recipe in `data/climatology/README.md` points at
their site rather than shipping copies.

## Not a forecast

Nothing in this repository is validated against measurements of Pleasure Point.
It is a model, not a surf report, and it must not be used for navigation or for
any decision about entering the water.
