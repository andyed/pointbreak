# Wave-set benchmark — CDIP 433, Duck FRF 17 m, NC — summary

Comparison status: **crest spacing and height correlation illustrative; sets and lulls illustrative**. Peak period is matched by published Tp; depth, height and spectral shape are not, and the sim trace is the CPU height twin. Nothing here calibrates anything.

| metric | 433 2024-10-07T20Z | 433 2024-02-11T06Z | sim Second Peak | sim Sewers |
|---|---|---|---|---|
| **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** | **1. CREST-INTERVAL VARIABILITY** |
| waves kept | 144 | 151 | 124 | 116 |
| crest spacing, median (s) | 12.66 | 12.21 | 13.99 | 14.97 |
| crest spacing p10–p90 (s) | 6.6–17.3 | 5.0–16.3 | 14.0–14.1 | 14.9–15.2 |
| crest spacing CV | 0.35 | 0.36 | 0.00 | 0.01 |
| **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** | **2. SUCCESSIVE-HEIGHT CORRELATION** |
| H mean / H1/3 / Hmax (m) | 0.96 / 1.51 / 2.20 | 0.72 / 1.16 / 1.42 | 1.35 / 2.15 / 2.32 | 1.96 / 3.11 / 3.38 |
| wave height CV | 0.50 | 0.51 | 0.51 | 0.51 |
| r_HH, successive heights | 0.52 | 0.52 | 0.86 | 0.73 |
| r_HH if heights were shuffled (95%) | -0.17 to +0.16 | -0.17 to +0.15 | -0.18 to +0.16 | -0.19 to +0.17 |
| **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** | **3a. SETS AND LULLS, H ≥ H1/3** |
| sets (complete + censored) | 5 + 0 | 6 + 0 | 10 + 1 | 9 + 1 |
| sets if shuffled, mean (95%) | 1.9 (0–4) | 3.3 (1–6) | 3.6 (1–6) | 3.8 (1–6) |
| waves per set, mean (max) | 2.2 (3) | 2.0 (2) | 2.2 (3) | 2.0 (2) |
| waves per set if shuffled, mean (95%) | 2.1 (2.0–3.0) | 2.2 (2.0–3.0) | 2.2 (2.0–3.0) | 2.3 (2.0–3.0) |
| share of waves in sets (shuffled) | 0.08 (0.03) | 0.08 (0.05) | 0.19 (0.06) | 0.17 (0.07) |
| set duration, median (s) | 30 | 29 | 28 | 30 |
| lulls (complete) | 4 | 5 | 10 | 9 |
| lull, median / max (s) | 233 / 253 | 88 / 513 | 140 / 140 | 90 / 225 |
| lull, median (waves) | 19.5 | 7.0 | 10.0 | 6.0 |
| set-to-set start cadence, median (s) | 262 | 119 | 168 | 120 |
| lone high waves | 7 | 13 | 0 | 4 |
| **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** | **3b. SETS AND LULLS, H ≥ MEDIAN** |
| sets (complete + censored) | 17 + 0 | 19 + 0 | 10 + 1 | 13 + 1 |
| sets if shuffled, mean (95%) | 18.1 (14–22) | 19.1 (15–23) | 15.7 (12–19) | 14.6 (11–18) |
| waves per set, mean (max) | 3.8 (8) | 3.8 (7) | 5.6 (6) | 4.1 (5) |
| waves per set if shuffled, mean (95%) | 3.0 (2.5–3.6) | 3.0 (2.5–3.6) | 3.0 (2.5–3.7) | 3.0 (2.5–3.8) |
| share of waves in sets (shuffled) | 0.45 (0.37) | 0.48 (0.38) | 0.50 (0.37) | 0.49 (0.37) |
| set duration, median (s) | 52 | 52 | 84 | 60 |
| lulls (complete) | 16 | 18 | 10 | 13 |
| lull, median / max (s) | 28 / 98 | 36 / 81 | 84 / 98 | 60 / 75 |
| lull, median (waves) | 3.0 | 4.0 | 6.0 | 4.0 |
| set-to-set start cadence, median (s) | 85 | 81 | 168 | 120 |
| lone high waves | 7 | 3 | 0 | 1 |

Definitions are in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; censored ones are counted, never timed. 'Shuffled' is the same wave heights in random order.

Confounded by:

- depth: the buoy is in 18 m; the sim point is 40 m outside its break line and the height twin defines no depth there (the only depth it implies is the 2-3 m breaking depth). Shoaling and refraction between the two are not represented.
- height: only peak period was matched. Published Hs is 1.52 m (vs preset H0 1.5 m) and 1.19 m (vs preset H0 2.2 m). The three reported quantities are scale-free, so this does not enter them directly.
- spectrum: a real half hour at a given peak period still carries other frequencies and directions; published mean period is 12.1 s against Tp 14.3 s and 11.9 s against Tp 15.4 s. The sim is one carrier times one envelope.
- instrument: buoy displacement against a fixed-point model sample.
- the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface.
