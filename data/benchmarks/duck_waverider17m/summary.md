# Wave-set benchmark — Duck 17 m Waverider (seaward of the surf zone) — summary

Comparison status: **sets and lulls illustrative; crest spacing and heights illustrative**. Forcing and depth are not matched and the sim trace is the CPU height twin, so nothing here calibrates anything.

| metric | Duck 17 m 06-01T04Z | Duck 17 m 06-24T14Z | sim Second Peak | sim Sewers |
|---|---|---|---|---|
| waves kept | 378 | 202 | 124 | 116 |
| crest spacing, median (s) | 4.22 | 8.31 | 13.99 | 14.97 |
| crest spacing p10–p90 (s) | 2.1–7.5 | 4.6–13.0 | 14.0–14.1 | 14.9–15.2 |
| crest spacing CV | 0.47 | 0.36 | 0.00 | 0.01 |
| H mean / H1/3 / Hmax (m) | 0.23 / 0.36 / 0.71 | 0.23 / 0.36 / 0.59 | 1.35 / 2.15 / 2.32 | 1.96 / 3.11 / 3.38 |
| wave height CV | 0.52 | 0.48 | 0.51 | 0.51 |
| successive-height corr r_HH | 0.11 | 0.18 | 0.86 | 0.73 |
| A: H ≥ H1/3 — sets (complete + censored) | 10 + 0 | 5 + 0 | 10 + 1 | 9 + 1 |
| A: H ≥ H1/3 — waves per set, mean (max) | 2.3 (3) | 2.2 (3) | 2.2 (3) | 2.0 (2) |
| A: H ≥ H1/3 — set duration, median (s) | 15 | 19 | 28 | 30 |
| A: H ≥ H1/3 — lulls (complete) | 9 | 4 | 10 | 9 |
| A: H ≥ H1/3 — lull, median / max (s) | 123 / 414 | 278 / 823 | 140 / 140 | 90 / 225 |
| A: H ≥ H1/3 — lull, median (waves) | 26.0 | 32.5 | 10.0 | 6.0 |
| A: H ≥ H1/3 — set-to-set, median (s) | 139 | 298 | 168 | 120 |
| A: H ≥ H1/3 — isolated high waves | 29 | 21 | 0 | 4 |
| A: H ≥ H1/3 — share of waves in sets | 0.06 | 0.05 | 0.19 | 0.17 |
| B: H ≥ median — sets (complete + censored) | 46 + 1 | 24 + 1 | 10 + 1 | 13 + 1 |
| B: H ≥ median — waves per set, mean (max) | 3.2 (10) | 3.2 (8) | 5.8 (6) | 4.2 (5) |
| B: H ≥ median — set duration, median (s) | 16 | 27 | 84 | 60 |
| B: H ≥ median — lulls (complete) | 46 | 24 | 10 | 13 |
| B: H ≥ median — lull, median / max (s) | 11 / 86 | 26 / 150 | 84 / 98 | 60 / 75 |
| B: H ≥ median — lull, median (waves) | 3.0 | 3.0 | 6.0 | 4.0 |
| B: H ≥ median — set-to-set, median (s) | 28 | 55 | 168 | 120 |
| B: H ≥ median — isolated high waves | 39 | 20 | 0 | 1 |
| B: H ≥ median — share of waves in sets | 0.40 | 0.40 | 0.50 | 0.49 |

Sets and lulls are defined in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; censored ones are counted, never timed.
