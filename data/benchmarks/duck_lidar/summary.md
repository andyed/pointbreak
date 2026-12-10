# Wave-set benchmark — Duck lidar gauge (inner surf zone) — summary

Comparison status: **sets and lulls inconclusive; crest spacing and heights illustrative**. Forcing and depth are not matched and the sim trace is the CPU height twin, so nothing here calibrates anything.  Set and lull comparison is INCONCLUSIVE: fewer than 5 complete sets in Duck 06-01T04Z @ A_H13, Duck 06-24T14Z @ A_H13, so the answer depends on the threshold.

| metric | Duck 06-01T04Z | Duck 06-24T14Z | sim Second Peak | sim Sewers |
|---|---|---|---|---|
| waves kept | 277 | 325 | 124 | 116 |
| crest spacing, median (s) | 5.50 | 4.95 | 13.98 | 14.98 |
| crest spacing p10–p90 (s) | 2.3–11.9 | 2.3–8.9 | 14.0–14.1 | 14.9–15.2 |
| crest spacing CV | 0.56 | 0.45 | 0.00 | 0.01 |
| H mean / H1/3 / Hmax (m) | 0.32 / 0.51 / 0.74 | 0.17 / 0.25 / 0.37 | 1.36 / 2.16 / 2.33 | 1.97 / 3.14 / 3.38 |
| wave height CV | 0.54 | 0.41 | 0.51 | 0.51 |
| successive-height corr r_HH | -0.21 | -0.05 | 0.86 | 0.73 |
| A: H ≥ H1/3 — sets (complete + censored) | 3 + 0 | 4 + 0 | 10 + 1 | 9 + 1 |
| A: H ≥ H1/3 — waves per set, mean (max) | 2.0 (2) | 2.0 (2) | 2.2 (3) | 2.0 (2) |
| A: H ≥ H1/3 — set duration, median (s) | 16 | 18 | 28 | 30 |
| A: H ≥ H1/3 — lulls (complete) | 2 | 3 | 10 | 9 |
| A: H ≥ H1/3 — lull, median / max (s) | 118 / 144 | 289 / 784 | 140 / 140 | 90 / 225 |
| A: H ≥ H1/3 — lull, median (waves) | 24.5 | 49.0 | 10.0 | 6.0 |
| A: H ≥ H1/3 — set-to-set, median (s) | 132 | 309 | 168 | 120 |
| A: H ≥ H1/3 — isolated high waves | 32 | 31 | 0 | 4 |
| A: H ≥ H1/3 — share of waves in sets | 0.02 | 0.02 | 0.19 | 0.17 |
| B: H ≥ median — sets (complete + censored) | 25 + 1 | 38 + 1 | 10 + 1 | 13 + 1 |
| B: H ≥ median — waves per set, mean (max) | 3.0 (10) | 3.0 (7) | 5.8 (6) | 4.2 (5) |
| B: H ≥ median — set duration, median (s) | 23 | 20 | 84 | 60 |
| B: H ≥ median — lulls (complete) | 25 | 38 | 10 | 13 |
| B: H ≥ median — lull, median / max (s) | 20 / 267 | 17 / 86 | 84 / 98 | 60 / 75 |
| B: H ≥ median — lull, median (waves) | 4.0 | 4.0 | 6.0 | 4.0 |
| B: H ≥ median — set-to-set, median (s) | 47 | 39 | 168 | 120 |
| B: H ≥ median — isolated high waves | 60 | 43 | 0 | 1 |
| B: H ≥ median — share of waves in sets | 0.29 | 0.37 | 0.50 | 0.49 |

Sets and lulls are defined in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; censored ones are counted, never timed.
