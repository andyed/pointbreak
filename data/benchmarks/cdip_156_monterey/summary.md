# Wave-set benchmark — CDIP 156, Monterey Canyon Outer, CA — summary

Comparison status: **crest spacing and height correlation illustrative; sets and lulls inconclusive**. Peak period is matched by published Tp; depth, height and spectral shape are not, and the sim trace is the CPU height twin. Nothing here calibrates anything.  Set and lull comparison is INCONCLUSIVE: fewer than 5 complete sets in 156 2026-02-06T23Z @ A_H13, 156 2026-01-12T21Z @ A_H13.

| metric | 156 2026-02-06T23Z | 156 2026-01-12T21Z | sim Second Peak | sim Sewers |
|---|---|---|---|---|
| **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** |
| waves kept | 129 | 144 | 124 | 116 |
| crest spacing, median (s) | 13.22 | 12.41 | 13.99 | 14.97 |
| crest spacing p10–p90 (s) | 10.3–17.1 | 6.7–16.6 | 14.0–14.1 | 14.9–15.2 |
| crest spacing CV | 0.19 | 0.30 | 0.00 | 0.01 |
| **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** |
| H mean / H1/3 / Hmax (m) | 2.50 / 3.74 / 5.65 | 1.33 / 2.07 / 3.28 | 1.35 / 2.15 / 2.32 | 1.96 / 3.11 / 3.38 |
| wave height CV | 0.44 | 0.48 | 0.51 | 0.51 |
| r_HH, successive heights | 0.55 | 0.53 | 0.86 | 0.73 |
| r_HH if heights were shuffled (95%) | -0.18 to +0.16 | -0.17 to +0.16 | -0.18 to +0.16 | -0.19 to +0.17 |
| **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** |
| sets (complete + censored) | 4 + 1 | 4 + 0 | 10 + 1 | 9 + 1 |
| sets if shuffled, mean (95%) | 2.3 (0–5) | 2.1 (0–4) | 3.6 (1–6) | 3.8 (1–6) |
| waves per set, mean (max) | 2.6 (3) | 2.0 (2) | 2.2 (3) | 2.0 (2) |
| waves per set if shuffled, mean (95%) | 2.2 (2.0–3.0) | 2.1 (2.0–3.0) | 2.2 (2.0–3.0) | 2.3 (2.0–3.0) |
| share of waves in sets (shuffled) | 0.10 (0.04) | 0.06 (0.03) | 0.19 (0.06) | 0.17 (0.07) |
| set duration, median (s) | 33 | 28 | 28 | 30 |
| lulls (complete) | 4 | 3 | 10 | 9 |
| lull, median / max (s) | 322 / 526 | 95 / 106 | 140 / 140 | 90 / 225 |
| lull, median (waves) | 24.5 | 7.0 | 10.0 | 6.0 |
| set-to-set start cadence, median (s) | 355 | 125 | 168 | 120 |
| lone high waves | 6 | 11 | 0 | 4 |
| **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** |
| sets (complete + censored) | 16 + 2 | 14 + 0 | 10 + 1 | 13 + 1 |
| sets if shuffled, mean (95%) | 16.4 (12–20) | 18.1 (14–22) | 15.7 (12–19) | 14.6 (11–18) |
| waves per set, mean (max) | 3.4 (11) | 4.7 (11) | 5.6 (6) | 4.1 (5) |
| waves per set if shuffled, mean (95%) | 3.0 (2.5–3.7) | 3.0 (2.5–3.6) | 3.0 (2.5–3.7) | 3.0 (2.5–3.8) |
| share of waves in sets (shuffled) | 0.47 (0.38) | 0.46 (0.37) | 0.50 (0.37) | 0.49 (0.37) |
| set duration, median (s) | 29 | 51 | 84 | 60 |
| lulls (complete) | 17 | 13 | 10 | 13 |
| lull, median / max (s) | 37 / 160 | 41 / 158 | 84 / 98 | 60 / 75 |
| lull, median (waves) | 3.0 | 5.0 | 6.0 | 4.0 |
| set-to-set start cadence, median (s) | 90 | 131 | 168 | 120 |
| lone high waves | 4 | 6 | 0 | 1 |

Definitions are in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; censored ones are counted, never timed. 'Shuffled' is the same wave heights in random order.

Confounded by:

- depth: the buoy is in 133 m; the sim point is 40 m outside its break line and the height twin defines no depth there (the only depth it implies is the 2-3 m breaking depth). Shoaling and refraction between the two are not represented.
- height: only peak period was matched. Published Hs is 3.71 m (vs preset H0 1.5 m) and 2.13 m (vs preset H0 2.2 m). The three reported quantities are scale-free, so this does not enter them directly.
- spectrum: a real half hour at a given peak period still carries other frequencies and directions; published mean period is 12.9 s against Tp 14.3 s and 12.2 s against Tp 15.4 s. The sim is one carrier times one envelope.
- instrument: buoy displacement against a fixed-point model sample.
- the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface.
