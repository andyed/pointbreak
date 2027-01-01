# pointbreak

A real-time wave model of Pleasure Point, the right-hand point break on the
east side of Santa Cruz. Seven named breaks run in your browser over a public
seabed grid, with live swell and tide.

**[Open the wave model](https://mindbendingpixels.com/pleasurepoint/sim/web-three/#preset=firstpeak&cam=cliff&controls=1)**
· **[Read the essay](https://mindbendingpixels.com/pleasurepoint/)**
· **[Whole-point swell map](https://mindbendingpixels.com/pleasurepoint/sim/experiments/point-map.html)**
· **[Underwater cutaway](https://mindbendingpixels.com/pleasurepoint/sim/experiments/ocean-cutaway.html)**

[![Pleasure Point: the coastline, the seabed under it, and the model built on both](docs/figures/og-card.png)](https://mindbendingpixels.com/pleasurepoint/sim/web-three/#preset=firstpeak&cam=cliff&controls=1)

Try one thing: at First Peak, press `[` and `]` to move the tide and watch
where each wave first turns white. Then press `1`–`7` to walk the same swell
down the point to Privates.

This is a visualization. It is not validated against measured surf, and it is
not a surf forecast or a safety tool. Do not use it for any decision about
entering the water.

## Run it

No build step, plain ES modules:

```
python3 scripts/serve.py 8127
# http://localhost:8127/web-three/
```

Use `scripts/serve.py`, not `python3 -m http.server`: it sends `no-store`, so
a reload always loads the module you just edited. It binds to `127.0.0.1` only.

Keys: `1`–`7` breaks, `V` camera, `S` surfer, `C` cross-section, `M` audio,
`-` `+` wave size, `[` `]` tide, `D` condition day, `B` seabed mode,
`,` `.` move the section transect, `space` pause, `H` hide panels.

Every control writes to the URL, so the address bar is always a link to what
you see: `#preset=firstpeak&cam=cliff&section=1&bed=plane&tide=-0.5&controls=1`.
[docs/CONTROLS.md](docs/CONTROLS.md) lists every parameter.

```
npm test              # model, data and essay checks
npm run check:geo     # generated profiles match their sources
npm run check:depth   # generated seabed patches match theirs
npm run check:map     # generated whole-point map grid matches its sources
```

## What is measured, modelled and authored

- **Measured.** Coastline and break positions from OpenStreetMap. Seabed
  elevation from NOAA NCEI grids, interpolated across gaps in the surf zone.
  Tide from NOAA station 9413450 at Monterey. Swell from the CDIP model at
  site SC116, live and as a 25-year monthly hindcast. Wind from NDBC buoy
  46092.
- **Modelled.** Wave speed from depth, linear shoaling, refraction, and
  depth-limited breaking where height reaches about 0.78 of the depth. A wave
  on a point reaches breaking depth at one end first, and the breaking point
  then runs along the crest. That travelling point is the peel. Sets and lulls
  come from two beating swell components.
- **Authored.** One reef shape per break, each break's target peel angle and
  breaker type, and the look of the breaking water.

The model is kinematic. It does not solve the fluid. Wave height is shown at
physical scale by default; **View → Exaggerate wave height** multiplies it by
3.2. Underwater visibility is longer than Monterey Bay's real few metres.

[docs/MODEL.md](docs/MODEL.md) is the full parametrization and the place to
start reading. [docs/SCORECARD.md](docs/SCORECARD.md) rates each dimension of
the simulation by whether it is measured, modelled or authored, what it rests on
and what is missing. The essay's last section lists the four comparisons made
with the real point so far. The September refit of Second Peak used the same
field day it is compared with, so it is a calibration.
[docs/research/VALIDATION_PLAN.md](docs/research/VALIDATION_PLAN.md) has what
a real test needs.

## Rising seas

A 2025 Save The Waves study estimates that one foot of sea-level rise cuts the
surfable daylight hours at First and Second Peak. The essay's
[section on rising seas](https://mindbendingpixels.com/pleasurepoint/#sea-level-rise)
gathers that study, the county's breaker calculation and the state's Monterey
projection. [ROADMAP.md](ROADMAP.md) is the plan to count surfable days with
this model and test the count against camera observations.

## El Niño Surfer

[El Niño Surfer](https://mindbendingpixels.com/elninosurfer/) is our surfing
game, and a separate project. Pleasure Point asks whether a surfer could catch
a wave and stay on an open face. The game asks what the player does on it.
How the surfer rides, the game's other breaks, and the modelling that only
those need all live in the game. This repo is the open model of one point.

Companion wave-science and audio work on the game's side:
[Twenty-One Seconds](https://mindbendingpixels.com/elninosurfer/inside-the-break/)
(Mavericks),
[Ninety Degrees](https://mindbendingpixels.com/elninosurfer/inside-the-break/steamer-lane/)
(Steamer Lane),
[Three Degrees](https://mindbendingpixels.com/elninosurfer/inside-the-break/three-degrees/)
(a two-day peel prediction at Mavericks),
[Beneath the lip](https://mindbendingpixels.com/elninosurfer/app/listen)
(Mavericks and Jaws breaking in stereo, above and below the surface) and
[What 44 surf games' code shows](https://mindbendingpixels.com/elninosurfer/surf-games/).

## Layout

- `web-three/` — the three.js simulator
- `experiments/` — standalone and embedded explorers (`point-map.html` whole-point swell rays and break lines, `ocean-cutaway.html` underwater orbital loops and wave pressure, `tube-profile.html` breaking-crest cross-section)
- `shared/` — model source shared by the simulator and its tools
  (`model-glsl.js`, `params.js`, `cdip.js`, `point-map-model.js`, `ocean-cutaway-model.js`)
- `data/` — raw pulls and processing for the coastline, seabed, tide and
  climatology, plus the generated profiles in `data/model/`
- `docs/figures/` — the essay and its figure generators
- `docs/research/` — data notes, citations, field days and measurement lessons
- `data/benchmarks/` — the wave-set benchmark: the sim's wave train measured beside buoy and lidar records ([index](data/benchmarks/README.md))
- `scripts/` — the dev server, capture rigs and measurement tools
- `roadmap.toml` — the plan

## Related work

Most open surf tooling models what the ocean is doing offshore. This models
what one seabed does to that swell.

- [surfpy](https://github.com/mpiannucci/surfpy) (MIT, Python): NDBC buoy data
  and WaveWatch III spectra.
- [Meta Surf Forecast](https://github.com/swellnet/meta-surf-forecast):
  aggregates buoys and forecast sources.
- [ocean-simulation](https://github.com/iamtechartist/ocean-simulation) (MIT,
  three.js): JONSWAP FFT ocean; its `SpectralCascade` class is ported in
  `web-three/js/fft-sea.js` for the wind chop.
- [NeuralSpecOcean](https://github.com/bgbg108555/NeuralSpecOcean) (MIT,
  WebGL2): spectral seas, shallow-water swash, foam and underwater optics.
- [Celeris-WebGPU](https://github.com/plynett/plynett.github.io) (MIT,
  WebGPU): live Boussinesq coastal wave solver in a browser tab over measured
  bathymetry.
- [Surf Lab](https://github.com/dan-slater/surf-lab) (MIT, TypeScript; ODbL
  coastline data): browser shallow-water solver over coastline-derived depth
  estimates that tracks breaking whitewater fronts against surfer speed.
- [Nazaré Waves Simulator](https://github.com/pwittchen/nazarewav.es)
  (GPL-3.0, Three.js): how swell direction and period change the peaks and
  shadows over measured bathymetry, after the
  [Nazaré canyon study](https://egusphere.copernicus.org/preprints/2026/egusphere-2026-2778/).
  A comparison for visualization, not evidence of the same mechanism here.
- [Surfline's Pleasure Point cam](https://www.surfline.com/surf-report/pleasure-point/5842041f4e65fad6a7708807):
  what renders are compared with by eye.
- [fly-casting-sim](https://github.com/andyed/fly-casting-sim) (MIT,
  JavaScript): sibling open-source simulation from Mind Bending Pixels —
  real-time XPBD fly-rod and line physics in the browser
  ([Casting Sim](https://mindbendingpixels.com/fly-casting/)), paired with the
  source-pinned essay
  [The Loop Acts Like a Wave](https://mindbendingpixels.com/fly-casting/essay/).
- [The endless barrel, in CSS](https://codepen.io/editor/andy-edmonds/pen/01a2c778-61cb-77fa-b0f9-5bd711616292):
  our looping view from inside a striped tube, in HTML and CSS with no script.
  A drawing, not a wave model.

[Open source waves and oceanography](docs/figures/open-source.html) lists the
open code, research and data a wave model can stand on, with dates, licences
and which of them this model uses.

The surf science behind the model (Walker's peel angle, Mead & Black's reef
components, Battjes' Iribarren thresholds, McCowan's breaker index) is cited in
`docs/MODEL.md`, with reference notes in
[docs/research/SURF_SCIENCE_REFS.md](docs/research/SURF_SCIENCE_REFS.md). We
found no published peel-angle measurement for a Santa Cruz break. A USGS
survey of this reef (OFR 2007-1270) holds a year of shore-camera imagery that
could supply one.

## Licence

Code, docs and figures: **MIT** ([LICENSE](LICENSE)). The data carries its own
terms: ODbL 1.0 for the OpenStreetMap-derived files, public domain for the
NOAA NCEI bathymetry, MIT for vendored three.js and for the wind-chop code
ported from ocean-simulation, and the archives' own terms for the CDIP and
USACE FRF wave records in `data/benchmarks/`. [LICENSES.md](LICENSES.md) gives
the file-by-file split.
