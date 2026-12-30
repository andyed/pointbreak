# Pleasure Point now and in thirty years

Plan item: `pleasure-point-plus-30-years`. Written 2026-12-29 from the code at 27fae24. No model runs were made for this spec.

Andy asked: "backlog modeling +30 years at pleasrue point in the app", and on 2026-12-17: "we've recently documented some professional projections of the impact of sea level rise on pleasure point --- what can we learn from them?"

## What the viewer sees

A switch with two positions: 2026 and 2056. The swell, the hour and the reef stay the same. The water is 19 cm higher in the second position. They see where the wave starts to break in each, and a short line says how far that point moved and how much of the open shoulder changed. Under it: which projection was used, the rise in centimetres, and "These are model results on today's reef."

Second Peak at a middle tide may show very little change. That is a result, and the page has to be able to say "no change the model can resolve".

## What exists

- **Depth in one place.** `applyBed()` in `web-three/js/bed.js` sets the water level as `MSL_ABOVE_NAVD88 + tide` (0.905 m plus the tide). The bakes of the break line, the depth and the wave's travel use the same sum. A rise added there reaches the wave model and the drawn sea together.
- **The tide clamp.** Tide is limited to 0.764 m, the mean of the higher high waters. A rise added through the tide would be clipped at high tide, which is when it matters.
- **The reef's fitted top.** The fitted reef is limited to stay under low water (`REEF_CREST_CEIL_EL`). If that limit moves with the sea, the reef grows with it and the comparison means nothing.
- **Method in the game's repository.** `mavericks/docs/plans/SEA_LEVEL_BREAK_SENSITIVITY.md`: add the rise to the physical depth before the waves are calculated, fit the reef once at the baseline, use stated steps, and report changes smaller than the grid or the fit can resolve as unresolved.
- **Published figures**, already in the item's notes with page links: the state's 2024 guidance for Monterey (Intermediate scenario, about 19 cm from 2026 to 2056), and the 2025 surfing vulnerability report for First and Second Peak.

## Approach

Add one quantity, `seaLevelOffsetM`, default 0, separate from the tide:

    water level = MSL_ABOVE_NAVD88 + tide + seaLevelOffsetM

1. It is added after the tide clamp and has its own limits, 0 to 1.0 m.
2. The reef's fitted height, its limit and every fit constant stay at the 2026 baseline.
3. Each year gets its own bake. Hold both in memory so the switch is immediate.
4. The year picks the rise from a short table in `data/`, with the source, page, scenario and datum in the same file. The page prints from that file.
5. The comparison numbers come from the same bake the picture uses: the start of breaking along the line, and the length of line where the peel is slow enough to stay ahead of. `scripts/measure_makeability.mjs` already works that out.

**Rejected: raise the drawn sea and leave the depths.** It would look right and break in the same places.

**Rejected: use `#tide=0.19`.** It works at low tide only, clips at high tide, and labels a permanent rise as a tide.

**Rejected: a slider from 2026 to 2056.** The projection gives a curve, but the published surf figures are for fixed steps, and in-between years would suggest a precision nobody has.

## First slice

An address parameter, `#sealevel=0.19`, that shifts depth for all bakes, plus a script that prints takeoff position and open length for Second Peak at three tides, at 0, +0.19, +0.30, +0.50 and +1.00 m. No switch and no text on the page. If +0.19 m is inside the noise of the reef fit, Andy needs to know that before any interface is built.

Second slice: the 2026 and 2056 switch with its source line. Third: the published daylight-hour bands beside it.

## Risks and limits

- **The change may be smaller than the model's error.** The survey of the platform differs from the fitted plane by 0.31 to 0.93 m (`docs/research/EXTERNAL_VALIDITY_AUDIT_2026-08-11.md`, as cited in `docs/MAP_VIEW_SPEC.md`), several times the 19 cm rise. The difference between two runs on one bed is steadier than either run, but the range across plausible reef fits must be reported beside it.
- **The reef and cliff will not stay the same for thirty years.** Say "on today's reef" wherever a number appears.
- **The break line can jump.** Below a certain height, or at some tides, the calculated line leaves the reef and the peel collapses. A small rise can cross that edge and look like a large effect. Print whether each run is on the reef branch, using the check `peelFloorH0()` already makes.
- **Do not turn this into a count of lost days.** That is `water-level-sensitivity`, which needs the historical baseline first.

## How each criterion is checked

| Criterion | Check |
|---|---|
| `replay` | Browser captures at the same simulation time with each year selected, plus the script's table. Then Andy looks at both on the page. |
| `depth` | Unit test: at five tides, water level in 2056 minus 2026 equals the stated rise, including at the highest tide. A second test confirms the reef's fitted top is the same number in both. |
| `source` | The page's text is generated from the data file; a test fails if the scenario, rise, source or datum is missing. |
| `benchmark` | The published bands appear with their own water-level assumption (+1 ft) and are not merged with the 19 cm result. Checked by reading the page. |

## Open decisions

1. **Which scenario?** Recommendation: Intermediate as the default, named on the page. Add the Intermediate-High figure to the script's table and not to the switch.
2. **What if Second Peak barely changes?** Recommendation: publish that. Then run the script at all seven breaks and show where the model does see a change.
3. **Does the page also show +1 ft?** Recommendation: only in the source panel, since that is the published report's step.
