# FUNWAVE-TVD on the Pleasure Point bed: First Peak at three tides (2026-12-21)

**Finding.** On this bed, a 1.8 m, 14 s regular wave does not break at First Peak. FUNWAVE-TVD 3.6 carries the swell around the point and onto the shelf, then the height falls. At the First Peak node the crest-to-trough height stays at H/h = 0.32–0.40, and the solver's own breaking viscosity and breaking age stay zero at every tide. The shipped kinematic model, given the same card ocean, still places the First Peak break near 3.2 m depth with about 2.6 m of height.

These numbers are **on this bed**: `data/bathy/pp_bathy_ncei13_wide.json`, the NCEI 1/3 arc-second DEM interpolated onto 5 m. No public grid has soundings under the surf zone. The run does not measure Pleasure Point, and it does not change the playable zipper.

The live model, `shared/model-glsl.js`, `shared/params.js`, and the renderer were left as they were. FUNWAVE is an offline check.

## What the run was for

The kinematic model declares a break where shoaled height reaches 0.78 of the depth, on a bed that includes an authored reef. This run asks a narrower question: on the public interpolant alone, with the First Peak card wave launched offshore, does a phase-resolving solver put breaking water at First Peak, and does that location move with the tide the way the kinematic break does?

The request that started the run ended at “Cases, same bed.” The three tides are the app clamp in `docs/CONTROLS.md`: MLLW −0.862 m, MSL 0, MHHW +0.764 m. The swell is the First Peak card in `shared/params.js`: H0 = 1.8 m, T = 14 s.

## Setup

| item | value |
|---|---|
| Code | [FUNWAVE-TVD](https://github.com/fengyanshi/FUNWAVE-TVD) tag `Version_3.6`, commit `e8c9474`, Cartesian |
| Breaking | eddy-viscosity scheme, `Cbrk1 = 0.45`, `Cbrk2 = 0.35`, the Choi et al. values quoted on the [FUNWAVE breaking page](https://fengyanshi.github.io/build/html/wavebreaking.html) |
| Bed | wide NCEI grid. The 15 m contour and First Peak are both inside it |
| Window | stage x −500…1000 m, y −1700…450 m |
| Grid | dx = dy = 5 m, 431 × 301. The native posts are 8.2 × 10.3 m, so 5 m interpolates that grid |
| Axes | FUNWAVE +x = stage north, +y = stage east. FUNWAVE `u` is northward, `v` is eastward |
| Smoothing | bilinear resample, then Gaussian σ = 0.6 cell |
| Land | elevations above still water kept as negative depth. MinDepth = 0.05 m |
| Wavemaker | WK_REG at stage y = −1380 m. DEP_WK = 17.96 / 18.82 / 19.59 m. Depth flattened ±60 m about that line |
| Direction | Θ = 14°, the SC116 median Dp 194° converted to a propagation heading |
| Sponge | west 220 m, south 160 m, north 160 m, east 0 |
| Duration | 420 s. Fields every 2 s from 240 s. Stations every 0.25 s |
| Output | binary η, u, v, mask, age, nubrk, depth |

Still-water depth on the FUNWAVE grid is

```
depth = (0.905 + tide_MSL) − bed_NAVD88
```

0.905 m is MSL − NAVD88 at NOAA CO-OPS 9413450, the conversion already used elsewhere in this repo. First Peak still-water depth on the computational grid is 1.68 m, 2.55 m, and 3.31 m.

SC116 itself sits at stage x = 1145 m, east of this window. The offshore station is the 15 m contour on the First Peak transect, stage y = −825 m. At MSL that cell is 15.00 m deep.

The wavemaker band is loud: Hs reaches about 5.3 m near y = −1380 m. The 15 m station, Hs ≈ 2.07–2.10 m, is the incoming wave used below.

## First Peak

Station statistics use unique timestamps from 240 s to 420 s. FUNWAVE writes a zero flush row at the end of the station file; those rows are dropped.

| | MLLW | MSL | MHHW |
|---|---:|---:|---:|
| Hs at the 15 m station (m) | 2.10 | 2.07 | 2.07 |
| Hs at the First Peak node (m) | 0.76 | 0.87 | 1.38 |
| η max at First Peak (m) | 0.44 | 0.65 | 0.74 |
| northward u rms (m/s) | 0.41 | 0.41 | 0.38 |
| eastward v rms (m/s) | 0.28 | 0.37 | 0.30 |
| H/h at First Peak | 0.40 | 0.35 | 0.34 |
| max nubrk | 0 | 0 | 0 |
| max breaking age (s) | 0 | 0 | 0 |

The η snapshots show crests wrapping the apex and turning onto the east-facing shelf. Raising the tide lets more height reach the node, because the same bed is deeper. It does not produce a breaker there.

A derived breaker, crest-to-trough H ≥ 0.78 h, appears only in the inner swash. On the First Peak transect the first such cell is at stage y = 175 m, 240 m, and 245 m, in 0.40 m, 0.31 m, and 0.50 m of water. From y = −200 m through the node, H/h on that transect stays near 0.23–0.40.

![MLLW fields](assets/funwave-2026-12-21/mllw_maps.png)

![MSL fields](assets/funwave-2026-12-21/msl_maps.png)

![MHHW fields](assets/funwave-2026-12-21/mhhw_maps.png)

The nubrk and age panels are blank because those fields are zero. The Hs panels show the generation band offshore and the decay toward the beach.

## Against the kinematic First Peak

The kinematic bake is the shipped First Peak card, reef on, same three tides. It returns a break line, a depth, and a peel angle. It does not return u, v, a wetting mask, breaking viscosity, or breaking age.

| | MLLW | MSL | MHHW |
|---|---:|---:|---:|
| Kinematic break ENU (m) | 566, −33 | 558, −26 | 548, −17 |
| Kinematic onset depth (m) | 3.21 | 3.21 | 3.26 |
| Kinematic shoaled height (m) | 2.58 | 2.59 | 2.58 |
| Kinematic α at the node (deg) | 35.9 | 45.4 | 38.0 |
| FUNWAVE Hs at the node (m) | 0.76 | 0.87 | 1.38 |
| FUNWAVE H/h at the node | 0.40 | 0.35 | 0.34 |

The kinematic break moves about 24 m shoreward from MLLW to MHHW and holds depth near 3.2 m. FUNWAVE height at the node rises with the tide and stays below that break.

Two differences sit under the comparison. The kinematic break is on the authored reef. This FUNWAVE grid is the bare interpolant. And the kinematic height is `min(H0 Ks, 0.78 h)` from a declared H0, while FUNWAVE launches a 1.8 m regular wave near 18 m depth and lets the shelf transform it.

## The other named breaks

The same First Peak wave was sampled on the field grid at the four OSM nodes inside the window. The Hook, Shark's Cove, and Private's lie east and north of x = 1000 m, y = 450 m, so this run says nothing about them. These rows use the First Peak card, H = 1.8 m and T = 14 s. They are not each break's own card. H/h here is the field crest-to-trough height over still-water depth, so the First Peak row can differ by a few hundredths from the station ratio above.

| node | MLLW H/h | MSL H/h | MHHW H/h | MSL Hs (m) | MSL depth (m) |
|---|---:|---:|---:|---:|---:|
| Sewer Peak | 0.34 | 0.34 | 0.32 | 0.98 | 2.47 |
| First Peak | 0.40 | 0.35 | 0.32 | 0.88 | 2.55 |
| Second Peak | 0.36 | 0.36 | 0.49 | 0.94 | 2.21 |
| Jack's | 0.54 | 0.25 | 0.44 | 0.41 | 1.79 |

Every one of those nodes stays under H/h = 0.78. Jack's at MLLW is the highest, at 0.54, in 0.93 m of water, and the height there is 0.50 m.

## What this is worth for the seven breaks

The useful result is about the public bed and the authored reef. On the interpolant, this solver does not deliver a breaking wave to the nodes from Sewers through Jack's under the First Peak card. The playable break at First Peak is therefore not something the bare NCEI shelf produces by itself. The kinematic line is doing work the interpolant does not do, which is the same split the README already draws between the measured bed and the authored reef.

That is worth keeping as a check. It is a poor substitute for the seven playable breaks. The run has no peel, no lip, no barrel, and no spectrum. It used one direction, one regular wave, one breaking threshold, and a window that stops before The Hook. A later FUNWAVE case would earn its keep only if it changed one of those: the authored reef burned into the depth, each break's own card, or a window that reaches Privates. Until then the zipper stays the model that draws the breaks.

## Limits

- Regular wave, not the SC116 spectrum.
- Bare interpolant, no authored reef, no depth patches.
- One direction, the SC116 median.
- Viscosity breaking at the documented Choi coefficients. The shock-capturing switch was not run.
- Bottom friction Cd = 0.
- 420 s, about 13 periods in the analysis window.
- 5 m cells on a ~10 m source grid.
- Single MPI rank. Multi-rank MPICH on the run machine reported communicator size 1.
- Station Hs in a raw FUNWAVE station file needs the trailing zero row removed. The tables here do that.

## Files

- `assets/funwave-2026-12-21/setup.json` — grid, datum, wavemaker, tide cases
- `assets/funwave-2026-12-21/firstpeak_comparison.json` — cleaned First Peak and Second Peak stations, plus the kinematic bake
- `assets/funwave-2026-12-21/nodes.json` — field samples at the four nodes inside the window
- `assets/funwave-2026-12-21/*_maps.png` — Hs, η, depth, nubrk, age, wet fraction

Raw FUNWAVE output is not in the repository.
