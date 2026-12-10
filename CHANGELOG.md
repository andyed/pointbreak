# Changelog

## Unreleased

Work from October 2026 that had been sitting uncommitted in the main checkout, audited and landed on 2026-12-10.

### Changed

- **Wave height is drawn at physical scale by default.** The 3.2x exaggeration is now opt-in: View, Exaggerate wave height, or `#vis=3.2`, which is saved in shared links. At `#vis=3.2` the image is pixel-identical to v0.1.0. This changes the default picture.

### Fixed

- **The cliff camera no longer stands inside a house.** Since the houses were added on 2026-11-30 its station at Second Peak was inside one, so Cliff, Follow and two of the Tour's three shots showed a wall. It now checks the footprints and stands at the cliff edge where its view is blocked.
- **The close-up frames the wave at any size.** Its distance and height scale with the drawn wave, and it floats on the surface so a passing crest lifts it.

### Added

- **Screensaver mode** (`#screensaver=1`, or Screensaver in the drawer). The interface goes away, the tour camera runs, and the clock follows the wall clock, so the tide, the season's swell, the sun and the typical wind are the ones for right now. Left and right step through the breaks, with a corner toast naming each; any other key, a click or a tap leaves. `#date=now` on its own follows the wall clock too. On touch: tap to leave, swipe sideways to step the break, pinch to zoom.
- **Night light** (`#nightlight=1`, on in the screensaver): a stated pretence for v1. As the sun sets, the light cross-fades to one constant lamp so the scene stays lit all night.
- **Under water.** A `dive` camera, and a dive leg in the screensaver tour. One optical law for everything seen from below (colour lost with distance, red first; scattered light brighter looking up). The seabed has its own underwater shading: rock where the survey is steep or stands proud, drawn as bedded mudstone ledges with algae and shallow surfgrass, sand with ripples elsewhere, and caustics that drift instead of sitting on a grid. A kelp forest stands under the canopy the surface already paints. The ledges, ripples, algae and plant placement are generated detail below the survey's resolution. The white seam at the far edge of the underwater view is gone.
- **Equivalent deep-water forcing** (`#deshoal=1`, off by default): live and monthly heights observed at the 15 m site are divided by the finite-depth shoaling coefficient before the model re-shoals them, so they are not shoaled twice.
- **Essay experiments.** The essay drives embedded simulations from one clock and one tide slider (`web-three/js/essay-bridge.js`, `docs/figures/js/wave-experiments.js`).
- A typed `#h0` survives a month or a day in a shared link; a stale live-ocean fetch can no longer replace a later choice.
- Reading notes on Bascom (1964), *Waves and Beaches*, and two short quotations in the essay.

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
