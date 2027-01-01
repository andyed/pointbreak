# Pleasure Point simulation fidelity

Reviewed at `8377ff9` (v0.1.0 plus 72 commits), 30 December 2026. The format follows El Niño Surfer's per-break scorecards.

This is a visualization of one point break across tides and seasons. It is not validated, and it is not a surf forecast or a safety tool. Each row says what kind of quantity it is, how far to trust it, what it rests on and what is missing.

**Kind:** *measured* comes from a public survey or gauge. *Modelled* is computed from measured inputs. *Authored* is chosen by hand.

| Dimension | Kind | Rating | Rests on | Gap |
|---|---|---|---|---|
| Coastline and break positions | Measured | Strong | OpenStreetMap coastline and surf nodes. The shore turns 112° in about 550 m, then averages about 45° ([PP_MAP_GEOMETRY](research/PP_MAP_GEOMETRY.md)). | None known at the scale drawn. |
| Cliff, houses, paths, trees | Measured, with generated detail | Good | County GIS building footprints (`LICENSES.md`), OpenStreetMap roads and stairs, NAIP imagery for the cypresses. Cliff 10–12 m. | Building heights and tree shapes are generated. |
| Seabed | Modelled interpolant | Weak under the surf | NOAA NCEI 1/3 arc-second grid. All seven breaks sit in its interpolation class; no public sounding lies under the surf zone ([BATHY_SOURCES](research/BATHY_SOURCES_2026-09-01.md)). | At The Hook the grid reads 2.8 m where a USGS sonar map shows about 5.1 m ([OFR evidence](research/OFR_2007_1270_EVIDENCE_2026-09-23.md)). No uncertainty raster. |
| Reef shape | Authored, fitted | Calibrated at one break on one clip | One declared wedge per break (`data/model/pp_reef_fit.json`). Second Peak: crest 0.86 m below mean sea level, 44° off the shore ([MODEL.md §4.5, §4.6](MODEL.md)). | Fitted to the 15 August 2026 clip, so that clip cannot test it. Card state reaches 32° against a 41° target. |
| Tide | Modelled from measured constituents | Strong for the predictor | Harmonic prediction at NOAA 9413450. Within 0.013–0.023 m RMS of NOAA's hourly predictions on four days (`tests/clock.test.js`). | The gauge is at Monterey, about 40 km away. The datum offset (0.905 m) is borrowed from it. |
| Swell (live and monthly) | Modelled (nowcast and hindcast) | Good for size, live only for period | Live hourly height and period from CDIP MOP SC116 (`shared/cdip.js`); 75th-percentile monthly height from 25 years of CDIP MOP SC116 ([PP_CDIP_CLIMATOLOGY](research/PP_CDIP_CLIMATOLOGY.md)). | Live swell direction is displayed, not applied. Monthly heights are shoaled twice by default, up to +7% ([FORCING_AUDIT](research/FORCING_AUDIT_2026-09-23.md)); `#deshoal=1` corrects it. Small months are raised to each break's peel floor. Monthly period does not vary by season. |
| Wind, chop, whitecaps | Measured climatology, authored mapping | Fair | NDBC 46092 medians by month and hour, 2015–2024. Wind chop uses a two-band JONSWAP `SpectralCascade` FFT sea ported from `ocean-simulation` (`web-three/js/fft-sea.js`). Whitecap coverage from Monahan & Ó Muircheartaigh (1980). | The buoy is 23 km away and more exposed. Speed-to-chop and fetch factors are assumptions. |
| Sun | Modelled | Good for direction | NOAA low-precision solar position at the point, through each break's compass bearing, with low-sun horizon warmth and civil-twilight fade (`web-three/js/clock.js`, `web-three/js/shaders.js`). | Procedural marine-layer overcast only; no measured cloud cover or fog. |
| Wave speed and shoaling | Modelled | Strong | Linear dispersion and energy-flux shoaling; within 0.3% of exact linear theory ([FIDELITY_AUDIT](research/FIDELITY_AUDIT_2026-09-23.md)). Crest speed 4.2–4.6 m/s against 3.8–5.3 m/s in the clip. | Linear theory only; no wave-wave or current effects. |
| Break line position | Modelled on the interpolant plus the wedge | Mixed | Four Sentinel-2 images by seven breaks: 12 of 28 comparisons contradict the plane bed, 3 contradict the wedge (`qa/reef-fit/score.table.json`). | Foam bounds the break from the shore side only. No breaking position at a known swell on more than one day. |
| Peel angle | Authored target, modelled result | Unvalidated | Targets 31–50° per break (`shared/params.js`). Outside frame: Topanga model 31–53°, one Raglan ride 0–69°. | No measured peel angle found for any Santa Cruz break. Peel speed in the clip is about 4.7–5.1 m/s on a bracketed focal length; the fitted model gives 6.1–6.3 m/s. |
| Breaker type and lip | Authored | Look only | ξ 0.35–1.15 per break drives the bend and the curtain. | The gridded bed alone gives ξ 0.11–0.44, spilling everywhere. The one clip of Second Peak never opens a tube. |
| Wave height | Modelled | Unvalidated | Depth-limited at γ = 0.78, drawn at physical scale. | No measured wave height at the break. |
| Currents, setup, swash | Not modelled as flow | None | Wave setup lifts the water level; nothing moves water alongshore. | Rips and the down-point drift are absent. |
| Sets | Authored | Look only | Two swell components beating, 125–167 s per break. | A recorded negative result on set structure ([PP_SPECTRAL_SETS](research/PP_SPECTRAL_SETS.md)). Measured against buoy and lidar records, the sim's crests are evenly spaced (spacing CV 0.00–0.01 against 0.19–0.56) and its successive heights more alike (r 0.73–0.86 against 0.52–0.55 at a matched peak period) ([wave-set benchmark](../data/benchmarks/README.md)). |

## What would move the most rows

A fixed camera with a solved position, filmed across several tides on days with known swell. It would give breaking position and peel speed on independent days, which tests the reef fit, the break line and the peel angle together ([VALIDATION_PLAN](research/VALIDATION_PLAN.md)).

## Keeping this current

The numbers above that also appear in the essay are gated by `tests/essay-numbers.test.js`, which rebuilds them from the data files and the research notes. When a row changes, change the commit at the top.
