# Changelog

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
