# Wave-set benchmark — Duck lidar gauge (inner surf zone) — summary

Comparison status: **crest spacing and height correlation illustrative; sets and lulls inconclusive**. Forcing and depth are not matched and the sim trace is the CPU height twin, so nothing here calibrates anything.  Set and lull comparison is INCONCLUSIVE: fewer than 5 complete sets in Duck 06-01T04Z @ A_H13, Duck 06-24T14Z @ A_H13.

| metric | Duck 06-01T04Z | Duck 06-24T14Z | sim Second Peak | sim Sewers |
|---|---|---|---|---|
| **1. CREST-INTERVAL VARIABILITY** |  |  |  |  |
| waves kept | 277 | 325 | 124 | 116 |
| crest spacing, median (s) | 5.50 | 4.95 | 13.98 | 14.98 |
| crest spacing p10–p90 (s) | 2.3–11.9 | 2.3–8.9 | 14.0–14.1 | 14.9–15.2 |
| crest spacing CV | 0.56 | 0.45 | 0.00 | 0.01 |
| **2. SUCCESSIVE-HEIGHT CORRELATION** |  |  |  |  |
| H mean / H1/3 / Hmax (m) | 0.32 / 0.51 / 0.74 | 0.17 / 0.25 / 0.37 | 1.36 / 2.16 / 2.33 | 1.97 / 3.14 / 3.38 |
| wave height CV | 0.54 | 0.41 | 0.51 | 0.51 |
| r_HH, successive heights | -0.21 | -0.05 | 0.86 | 0.73 |
| r_HH if heights were shuffled (95%) | -0.12 to +0.11 | -0.11 to +0.11 | -0.18 to +0.16 | -0.19 to +0.17 |
| **3a. SETS AND LULLS, H ≥ H1/3** |  |  |  |  |
| sets (complete + censored) | 3 + 0 | 4 + 0 | 10 + 1 | 9 + 1 |
| sets if shuffled, mean (95%) | 4.4 (1–8) | 4.0 (1–7) | 3.6 (1–6) | 3.8 (1–6) |
| waves per set, mean (max) | 2.0 (2) | 2.0 (2) | 2.2 (3) | 2.0 (2) |
| waves per set if shuffled, mean (95%) | 2.2 (2.0–2.8) | 2.1 (2.0–2.7) | 2.2 (2.0–3.0) | 2.3 (2.0–3.0) |
| share of waves in sets (shuffled) | 0.02 (0.03) | 0.02 (0.03) | 0.19 (0.06) | 0.17 (0.07) |
| set duration, median (s) | 16 | 18 | 28 | 30 |
| lulls (complete) | 2 | 3 | 10 | 9 |
| lull, median / max (s) | 118 / 144 | 289 / 784 | 140 / 140 | 90 / 225 |
| lull, median (waves) | 24.5 | 49.0 | 10.0 | 6.0 |
| set-to-set start cadence, median (s) | 132 | 309 | 168 | 120 |
| lone high waves | 32 | 31 | 0 | 4 |
| **3b. SETS AND LULLS, H ≥ MEDIAN** |  |  |  |  |
| sets (complete + censored) | 25 + 1 | 38 + 1 | 10 + 1 | 13 + 1 |
| sets if shuffled, mean (95%) | 34.7 (29–41) | 40.7 (34–47) | 15.7 (12–19) | 14.6 (11–18) |
| waves per set, mean (max) | 3.0 (10) | 3.1 (7) | 5.6 (6) | 4.1 (5) |
| waves per set if shuffled, mean (95%) | 3.0 (2.6–3.5) | 3.0 (2.7–3.4) | 3.0 (2.5–3.7) | 3.0 (2.5–3.8) |
| share of waves in sets (shuffled) | 0.29 (0.38) | 0.37 (0.38) | 0.50 (0.37) | 0.49 (0.37) |
| set duration, median (s) | 23 | 20 | 84 | 60 |
| lulls (complete) | 25 | 38 | 10 | 13 |
| lull, median / max (s) | 20 / 267 | 17 / 86 | 84 / 98 | 60 / 75 |
| lull, median (waves) | 4.0 | 4.0 | 6.0 | 4.0 |
| set-to-set start cadence, median (s) | 47 | 39 | 168 | 120 |
| lone high waves | 60 | 43 | 0 | 1 |

Definitions are in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; censored ones are counted, never timed. 'Shuffled' is the same wave heights in random order.

Confounded by:

- forcing is not matched: the bursts are short-period beach swell with strong infragravity motion; the sim traces are 14-15 s presets
- depth is not matched: the lidar file carries no bed elevation (only a lower bound from the lowest return), and the sim height path has no depth at the gauge
- the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface
