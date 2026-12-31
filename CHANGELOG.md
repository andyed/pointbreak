# Changelog

## v0.2.0 — 2026-12-31

Live ocean by default at physical scale, real-time winter storm fidelity, the 24-hour Monterey tide and reef working-band strip, breaking-water crest breakup and tumbling foam, and two companion physics views.

### Changed

- **Ordinary visits open today's ocean right now** (`#day=live&date=now`). Bare links and links that choose only a break, camera or display look open the live CDIP MOP SC116 nearshore swell nowcast at the wall clock's sun, tide and wind, with a `Live` badge in the top bar and current conditions leading the essay. Fixed dates, named days, `#month=card`, manual `#h0` or `#tide`, and `#sim=` captures keep their explicit scene.
- **Wave height is drawn at physical scale by default.** The 3.2× exaggeration is now opt-in: View → Exaggerate wave height, or `#vis=3.2`, which round-trips in shared links. At `#vis=3.2` on an authored preset card the framing matches `v0.1.0`.
- **The legacy `web/` raymarcher is retired.** `web-three/` is the sole renderer (`b3cb396`); the shared wave mathematics remain in `shared/model-glsl.js`.

### Added

- **Live storm fidelity (observed marine wind, storm surge and set-peak scale).**
  - *Marine wind:* Live mode fetches over-water northern Monterey Bay wind and sky cover from NWS 2.5 km grid cell `MTR/93,64` (~3 km off Pleasure Point, with coastal station and NDBC 46092 climatology fallbacks) and drives `u_chop`, downwind `u_windDir`, Monahan whitecaps and the offshore crest veil.
  - *Observed water level & storm surge:* Live mode fetches NOAA CO-OPS `9413450` (Monterey) 6-minute observed water level across `[-1.20, +1.35] m` MSL (wider than `MLLW..MHHW`) so storm surge and king tides draw at true water depth, disclosing the surge residual in the readout and on the 24-hour tide strip without pinning `#tide=` into permalinks.
  - *Set-peak height & storm look:* Raised the `H₀` ceiling from `3.0 m` to `4.5 m`, scaled live SC116 significant wave height `Hs` by the Rayleigh `H₁/₁₀` ratio (`1.27×`, disclosed in `Model readout`) so active set waves draw near `Hs` and set peaks reach `H₁/₁₀`, and auto-selected `Natural` / `Big Day` breaking-water detail and storm haze when no URL override is present.
- **24-hour Monterey tide curve & reef working-band strip.** Added shallow-water compound constituents (`M4`, `MS4`, `MN4`, `M6`, `2MK3`, `MK3`) in `web-three/js/clock.js`, high/low tide trend arrows in the top bar and drawer, off-reef depth diagnostics, and an interactive 24-hour tide strip (`web-three/js/tide-strip.js`) shading the tide interval where the selected reef breaks on its shelf.
- **Breaking water detail & persistent foam** (`#waterDetail=original|natural|big-day`, `#waterCrest=`, `#waterFoam=`, `#waterSpray=`; `docs/BREAKING_WATER_SPEC.md`). Frothy crest breakup at the breaking pocket, tumbling foam rolls inside the breaking mask, Voronoi foam lace, persistent 256×256 GPU `OceanFoamField` advection, 2D reef crest warp, and tube refraction.
- **Companion physics visualizations.**
  - *Whole-point swell plan map* (`experiments/point-map.html`, `shared/point-map-model.js`): 2D NCEI bathymetry + OSM shoreline map from Sewers to Privates showing refracting swell fronts, wave rays and tide/size-dependent break lines across all seven breaks at once.
  - *Underwater orbital motion & pressure cutaway* (`experiments/ocean-cutaway.html`, `shared/ocean-cutaway-model.js`): cross-shore vertical slice showing Airy finite-depth particle orbits, depth attenuation toward flat seabed ellipses, dynamic wave pressure `p_dyn`, and the `H_s · K_s = γ · h` shoaling threshold.
- **Under water (`#cam=dive`).** A `Dive` camera and a dive leg in the screensaver tour. One optical law for everything seen from below (red absorbed fastest, scattered light brighter looking up), underwater seabed shading (Purisima mudstone ledges with algae and surfgrass where steep, rippled sand elsewhere, drifting caustics), and an instanced kelp forest under the surface canopy mask.
- **Screensaver mode & night light** (`#screensaver=1`, `#nightlight=1`). Hides chrome, runs the Tour camera on the wall clock, steps breaks via arrow keys or touch swipe (with pinch zoom and corner break toast), and cross-fades to a night lamp after sunset.
- **6-DoF camera navigation.** Fluid quintic camera glides, WASD/arrow + `E`/`Q` free-fly with `Shift` sprint, orbit/zoom in `Follow` and `Tour`, double-click surface focus, and regional Pleasure Point bounds.
- **Equivalent deep-water forcing** (`#deshoal=1`, opt-in instrument): divides 15 m SC116 `Hs` by finite-depth `Ks(T, 15.03 m)` before renderer shoaling.
- **Essay, open-source credits & standing checks.** Shortened field guide with an automated prose-number gate (`tests/essay-numbers.test.js`), fidelity scorecard (`docs/SCORECARD.md`), open-source oceanography credits (`docs/figures/open-source.html`), embedded essay-bridge experiments, and a 24-frame WebGL swash standing check (`scripts/check_swash.mjs`) in `scripts/deploy-staging.sh`.

### Fixed

- **Windows WebGL shader compilation** (`a1fff51`). Background compilation (`web-three/js/compile.js`) prevents Chrome's GPU watchdog timeout on first load and during live `FOAM_ROLLS` material swaps.
- **Cliff camera house clearance & floating Cover camera.** `Cliff` and `Follow` check OSM building footprints so the camera stands at the bluff edge rather than inside a house; `Cover` scales standoff with drawn wave height and floats above passing crests.
- **Crest seams, `vis=1` optics & race guards.** Closed crest-clock wrap seams, Z-folds and kelp slick artifacts at physical scale; typed `#h0` survives `#month=` / `#day=`, and stale async live fetches are discarded when superseded.

### Known limits

- Live swell direction (`waveDp` from SC116) is displayed in the readout and available under the diagnostic `#direction=` flag, not yet enabled by default on the break-line bake.
- Sky colour and overall scene brightness do not yet track solar elevation at night beyond twilight glitter fade and the v1 night lamp.
- Live marine wind comes from the 2.5 km NWS Monterey Bay grid (`MTR/93,64`) rather than an anemometer on the Pleasure Point bluff; local bluff wind-shadowing and the speed-to-chop curve remain stated model assumptions.

## v0.1.0 — 2026-12-10

The first tagged release. A date and hour now drive the simulation.

### Added

- **Tide and season clock.** `#date=` and a Date and hour control in the drawer set the tide and the month together from one Pacific instant. The tide is a harmonic prediction at NOAA station 9413450 (Monterey), checked in the tests against NOAA's published hourly predictions for four days: RMS 0.013 to 0.023 m, worst hour 0.037 m. A predicted tide outside the range the model draws is drawn at the edge, and the readout says so.
- **The sun follows the date.** One shared sun direction replaces five hard-coded copies. The solar position at the Pleasure Point apex goes through each break's compass basis, so one instant lights every break from the same true bearing. The sky glow and the glitter path fade out through twilight.
- **Typical wind by month and hour.** Medians from NDBC buoy 46092 (mid Monterey Bay, 2015 to 2024) set the chop and turn the wind sea downwind. A wind off the land, by the break's own shore or the regional coast, is sheltered; a north-easterly is offshore at every break.
- **Crest veil.** Spray an offshore wind lifts off the standing crest, backported from El Niño Surfer. Each puff is a function of seed and time that samples the model's own crest, so it keeps no state. It takes the scene's fog. `#veil=` overrides its strength.
- **Rainbow in the spray**, where the geometry allows one: sun up, behind the viewer, lower than about 41 degrees, no thick fog.
- **Whitecaps** on the open sea from the wind, with coverage from the Monahan and O'Muircheartaigh (1980) power law. `#whitecaps=<m/s>` sets one wind for the whole sea.
- **Staging.** `scripts/deploy-staging.sh` publishes a pushed commit to GitHub Pages.
- **A plan.** `roadmap.toml` holds the backlog in the roadmaip format.

### Unchanged

A bare URL is the same image as before: the clock, the wind, the veil and the whitecaps are all off until a date or a flag turns them on.

### Known limits

- Sky colour and overall brightness do not change with the hour, so night is a dim, sunless day.
- The wind is climatology from a buoy 23 km away and more exposed than the point. The fetch factor and the speed-to-chop mapping are assumptions.
- Whitecaps are flecks on the surface; they do not ride the wind-sea crests, and the drawn coverage only approximates the stated one.
- The veil's size gate (none below a 0.5 m face, full from 2 m) is an estimate.
