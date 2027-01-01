# Wave-set benchmark — Duck 17 m Waverider (seaward of the surf zone) — summary

Comparison status: **crest spacing and height correlation illustrative; sets and lulls illustrative**. Forcing and depth are not matched and the sim trace is the CPU height twin, so nothing here calibrates anything.

| metric | Duck 17 m 06-01T04Z | Duck 17 m 06-24T14Z | sim Second Peak | sim Sewers |
|---|---|---|---|---|
| **1. CREST-INTERVAL VARIABILITY** |  |  |  |  |
| waves kept | 378 | 202 | 124 | 116 |
| crest spacing, median (s) | 4.22 | 8.31 | 13.99 | 14.97 |
| crest spacing p10–p90 (s) | 2.1–7.5 | 4.6–13.0 | 14.0–14.1 | 14.9–15.2 |
| crest spacing CV | 0.47 | 0.36 | 0.00 | 0.01 |
| **2. SUCCESSIVE-HEIGHT CORRELATION** |  |  |  |  |
| H mean / H1/3 / Hmax (m) | 0.23 / 0.36 / 0.71 | 0.23 / 0.36 / 0.59 | 1.35 / 2.15 / 2.32 | 1.96 / 3.11 / 3.38 |
| wave height CV | 0.52 | 0.48 | 0.51 | 0.51 |
| r_HH, successive heights | 0.11 | 0.18 | 0.86 | 0.73 |
| r_HH if heights were shuffled (95%) | -0.10 to +0.10 | -0.13 to +0.13 | -0.18 to +0.16 | -0.19 to +0.17 |
| **3a. SETS AND LULLS, H ≥ H1/3** |  |  |  |  |
| sets (complete + censored) | 10 + 0 | 5 + 0 | 10 + 1 | 9 + 1 |
| sets if shuffled, mean (95%) | 6.1 (3–10) | 4.2 (1–7) | 3.6 (1–6) | 3.8 (1–6) |
| waves per set, mean (max) | 2.3 (3) | 2.2 (3) | 2.2 (3) | 2.0 (2) |
| waves per set if shuffled, mean (95%) | 2.2 (2.0–2.6) | 2.2 (2.0–3.0) | 2.2 (2.0–3.0) | 2.3 (2.0–3.0) |
| share of waves in sets (shuffled) | 0.06 (0.03) | 0.05 (0.05) | 0.19 (0.06) | 0.17 (0.07) |
| set duration, median (s) | 15 | 19 | 28 | 30 |
| lulls (complete) | 9 | 4 | 10 | 9 |
| lull, median / max (s) | 123 / 414 | 278 / 823 | 140 / 140 | 90 / 225 |
| lull, median (waves) | 26.0 | 32.5 | 10.0 | 6.0 |
| set-to-set start cadence, median (s) | 139 | 298 | 168 | 120 |
| lone high waves | 29 | 21 | 0 | 4 |
| **3b. SETS AND LULLS, H ≥ MEDIAN** |  |  |  |  |
| sets (complete + censored) | 46 + 1 | 24 + 1 | 10 + 1 | 13 + 1 |
| sets if shuffled, mean (95%) | 47.3 (41–54) | 25.4 (20–30) | 15.7 (12–19) | 14.6 (11–18) |
| waves per set, mean (max) | 3.2 (10) | 3.2 (8) | 5.6 (6) | 4.1 (5) |
| waves per set if shuffled, mean (95%) | 3.0 (2.7–3.4) | 3.0 (2.6–3.5) | 3.0 (2.5–3.7) | 3.0 (2.5–3.8) |
| share of waves in sets (shuffled) | 0.40 (0.37) | 0.40 (0.37) | 0.50 (0.37) | 0.49 (0.37) |
| set duration, median (s) | 16 | 27 | 84 | 60 |
| lulls (complete) | 46 | 24 | 10 | 13 |
| lull, median / max (s) | 11 / 86 | 26 / 150 | 84 / 98 | 60 / 75 |
| lull, median (waves) | 3.0 | 3.0 | 6.0 | 4.0 |
| set-to-set start cadence, median (s) | 28 | 55 | 168 | 120 |
| lone high waves | 39 | 20 | 0 | 1 |

Definitions are in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; censored ones are counted, never timed. 'Shuffled' is the same wave heights in random order.

Confounded by:

- forcing is not matched: the windows are whatever sea was running at Duck in those two half hours; the sim traces are 14-15 s presets
- depth is not matched: the buoy sits in 18.1 m, and the sim height path has no depth at its gauge point (its only implied depth is the ~2-3 m breaking depth 40 m inshore)
- the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface
