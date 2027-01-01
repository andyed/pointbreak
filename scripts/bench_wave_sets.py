# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.26", "matplotlib>=3.8"]
# ///
"""Wave-set benchmark: observed surface elevation vs. the sim height path. Measurement only: nothing here tunes anything.

QUESTION
When the observed sea has a peak period like the sim's and is measured offshore
(unbroken waves), does the sim still look too metronomic, and do its successive
wave heights stay too correlated? Three things are kept apart because they fail
differently:
  1. crest-interval variability  (threshold-free)
  2. successive-height correlation r_HH  (threshold-free)
  3. set and lull counts  (depend on the threshold; reported at two, each
     against a shuffled-height null)
This tests the measurement and the sim's regularity. It is not a calibration of
Pleasure Point and says nothing about breaker height, reef peel or surfability.

ONE COMMAND PER OBSERVED SOURCE (each writes its own data/benchmarks/<dir>/ and figure)
  period-matched CDIP buoy windows, offshore, unbroken waves:
    uv run scripts/bench_wave_sets.py --station 433   # Duck FRF 17 m, NC (18 m of water)
    uv run scripts/bench_wave_sets.py --station 156   # Monterey Canyon Outer, CA (133 m)
  the Duck gauges, windows fixed by coverage and calendar, sea state unmatched:
    uv run scripts/bench_wave_sets.py                        # FRF lidar gauge, inner surf zone
    uv run scripts/bench_wave_sets.py --gauge waverider17m   # CDIP 433 at the lidar bursts' instants, a year earlier
  (add --refetch to re-pull the subset over OPeNDAP; otherwise cached, offline)

The lidar run came first: it showed that one extractor could take an observed
and a simulated trace, and that broken waves at the lidar gauge leave too few
complete sets to compare (3 and 4 at H >= H1/3). --gauge waverider17m moved
the same instants seaward of the surf zone; --station then chose the observed
half hours by peak period so the comparison is at least period-matched.

Each --station run (1) checks the extractor on a synthetic fixture with known spacing and
a deliberate gap and stops if it fails, (2) picks two observed half hours by
published bulk parameters only, one per sim preset, (3) exports the two sim
traces at the same length and cadence, (4) puts all four through the SAME
functions, (5) writes manifest.json, summary.json, summary.md and one figure.

Each --gauge run does the same with its own two observed windows: the lidar
gauge takes the two bursts with both QC flags good and the least missing data;
the Waverider takes those bursts' start instants moved back 365 days.

WINDOW SELECTION, --station (never reads the displacement series)
For each sim preset: among the deployment's half-hour records whose primary wave
QC flag is 1 (good), keep those whose published peak period Tp is in the
spectral band nearest the preset's T; of those take the one with the longest
published mean period Ta, i.e. the most swell-dominated half hour on offer.
That choice favours the sim: it is the most regular real sea at that peak
period the deployment contains. The displacement window is then required to
have no missing samples; if it has, the next candidate by Ta is taken. The
second window must start at least 24 h from the first, so the two are not the
same swell.

THE PROCEDURE (identical for every trace; constants in PROC)
  gaps      Missing samples are never interpolated. A trace is cut into
            contiguous segments at every missing sample; segments under
            MIN_SEGMENT_S are dropped and reported.
  band      Each segment is linearly detrended and band-passed to 0.04-0.5 Hz
            (the FRF archive's own waveHs band), zero phase, by FFT with
            raised-cosine edges, after reflect-padding. Infragravity motion is
            excluded on purpose: at the lidar gauge it is nearly as large as the
            swell and a zero crossing taken on it would count surf beat.
  waves     Zero-DOWN-crossing with hysteresis (delta = HYST_FRAC * 4 sigma).
            One wave = one down-crossing to the next. H = crest - trough.
            Crest time = parabolic refinement of the maximum sample.
  edges     Waves not wholly inside a segment shrunk by EDGE_GUARD_S are dropped.
  spacing   Crest spacing = time between successive crests at the fixed point,
            within a segment, never across a gap.
  set       A wave is HIGH if H >= theta. A SET is a maximal run of >= 2
            consecutive HIGH waves, timed from the down-crossing that opens its
            first wave to the one that closes its last.
  lull      The stretch between two consecutive sets in the same segment. A
            lone HIGH wave does not end a lull; it is counted separately.
  cadence   Set-to-set time, start to start, within a segment.
  censoring Sets touching a segment end and the open stretches before the first
            and after the last set are counted, never timed.
  theta     A = H_1/3 (mean of the highest third), B = median H.
  null      The same wave heights in random order (NULL_SHUFFLES permutations
            within each segment, fixed seed). It answers "how many sets would
            these heights make with no sequence at all?", which is what makes a
            set count interpretable.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FILL = -999.99
SIM_PRESETS = ["secondpeak", "sewers"]   # the two dF values the docs quote: 0.006, 0.008
PRESET_FORCING = {"secondpeak": {"T_s": 14.0, "H0_m": 1.5}, "sewers": {"T_s": 15.0, "H0_m": 2.2}}  # shared/params.js
WINDOW_S = 1800.0
MIN_SEPARATION_S = 86400.0   # the two observed windows must be at least a day apart
OK_XYZ_FLAGS = (1, 2)   # CDIP marks recovered displacement 2 = not_evaluated, never 1
STATIONS = {
    "433": {"file": "archive/433p1/433p1_d13.nc", "dir": "cdip_433_duck17m", "fig": "wave_sets_cdip433.png",
            "label": "CDIP 433, Duck FRF 17 m, NC",
            "why_this_file": "most recent deployment whose displacement record has been recovered (2023-10-11 to 2025-07-25). "
                             "The realtime file for the later deployment has no usable displacement."},
    "156": {"file": "archive/156p1/156p1_d12.nc", "dir": "cdip_156_monterey", "fig": "wave_sets_cdip156.png",
            "label": "CDIP 156, Monterey Canyon Outer, CA",
            "why_this_file": "deployment 12 (2025-12-05 to 2026-08-06), named in the brief as the California cross-check."},
}
DATA = ROOT / "data" / "benchmarks"     # reassigned in main()
FIG = ROOT / "docs" / "figures"
DATASET = ""

# The `license` global attribute of each source file, verbatim, read 2026-12-31.
# It is written into every manifest beside the acknowledgement; LICENSES.md
# and data/benchmarks/README.md carry the same text.
CDIP_LICENSE = "These data may be redistributed and used without restriction."
FRF_LICENSE = ("These data may be redistributed and used without restriction. Data are intended for scholarly use by the "
               "research community, with the express agreement that users will properly acknowledge the USACE Field Research "
               "Facility and the supporting investigator(s). Use or reproduction of these data for commercial purposes is "
               "prohibited without prior written permission.")

# ---- the Duck gauges (--gauge): no window selection by sea state ----
# lidar110 is the inner-surf-zone gauge the benchmark started with;
# waverider17m is the same site seaward of the surf zone, at the same two
# calendar instants one year earlier, added because broken waves at the lidar
# gauge left too few sets to compare.
GAUGES = {
    "lidar110": {"dir": "duck_lidar", "fig": "duck_lidar_wave_sets.png",
                 "label": "Duck lidar gauge (inner surf zone)"},
    "waverider17m": {"dir": "duck_waverider17m", "fig": "duck_waverider17m_wave_sets.png",
                     "label": "Duck 17 m Waverider (seaward of the surf zone)"},
}
LIDAR_DIR = ROOT / "data" / "benchmarks" / "duck_lidar"
LIDAR_DATASET = ("https://chldata.erdc.dren.mil/thredds/dodsC/frf/oceanography/waves/"
                 "lidarWaveGauge110/2026/FRF-ocean_waves_lidarWaveGauge110_202606.nc")
BULK_VARS = ["time", "waterLevel", "minWaterLevel", "maxWaterLevel", "waveHs", "waveHsIG",
             "waveTp", "waveTm", "waveHsTotal", "waterLevelQCFlag", "qcFlagE",
             "percentTimeSeriesMissing", "medianTimeSeriesGap"]
N_BURSTS = 2
# Deployment 13 (2023-10-11 to 2025-07-25) is the most recent one whose
# displacement record has been recovered from the buoy. The realtime file for
# the deployment in the water during the lidar bursts (June 2026) was checked
# first: its xyz samples are flagged missing almost throughout, so it cannot
# supply the same hours.
CDIP433 = "https://thredds.cdip.ucsd.edu/thredds/dodsC/cdip/archive/433p1/433p1_d13.nc"
WAVERIDER_SHIFT_DAYS = 365             # lidar burst instants, one year earlier
WAVERIDER_OK_FLAGS = (1, 2)            # the archive marks recovered xyz 2 = not_evaluated

PROC = {
    "band_hz": [0.04, 0.5],
    "band_taper_hz": [0.03, 0.6],     # raised-cosine edges run 0.03-0.04 and 0.5-0.6
    "reflect_pad_s": 60.0,
    "min_segment_s": 120.0,
    "edge_guard_s": 25.0,             # one period of the lowest retained frequency
    "hysteresis_frac_of_4sigma": 0.02,
    "set_min_waves": 2,
    "thresholds": {"A_H13": "mean of the highest third of wave heights",
                   "B_median": "median wave height"},
    "min_sets_for_set_stats": 5,
    "null_shuffles": 2000,
    "null_seed": 0,
    "min_waves_for_wave_stats": 100,
}


# --------------------------------------------------------------------------
# the extractor (the only path any trace takes)
# --------------------------------------------------------------------------
def segments(eta: np.ndarray, dt_s: float) -> tuple[list[tuple[int, int]], list[tuple[int, int]]]:
    """Contiguous finite runs as [i0, i1) pairs: (kept, dropped-as-too-short)."""
    ok = np.isfinite(eta)
    edges = np.flatnonzero(np.diff(np.concatenate([[0], ok.astype(int), [0]])))
    runs = [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2])]
    n_min = int(round(PROC["min_segment_s"] / dt_s))
    return [r for r in runs if r[1] - r[0] >= n_min], [r for r in runs if r[1] - r[0] < n_min]


def bandpass(x: np.ndarray, dt_s: float) -> np.ndarray:
    """Zero-phase FFT band-pass of one gap-free segment."""
    n = x.size
    t = np.arange(n)
    x = x - np.polyval(np.polyfit(t, x, 1), t)
    pad = min(int(round(PROC["reflect_pad_s"] / dt_s)), n - 1)
    xp = np.concatenate([-x[pad:0:-1], x, -x[-2:-pad - 2:-1]])   # odd reflection about the ends
    f = np.fft.rfftfreq(xp.size, dt_s)
    lo0, hi1 = PROC["band_taper_hz"]
    lo1, hi0 = PROC["band_hz"]
    g = np.zeros_like(f)
    g[(f >= lo1) & (f <= hi0)] = 1.0
    m = (f > lo0) & (f < lo1)
    g[m] = 0.5 - 0.5 * np.cos(np.pi * (f[m] - lo0) / (lo1 - lo0))
    m = (f > hi0) & (f < hi1)
    g[m] = 0.5 + 0.5 * np.cos(np.pi * (f[m] - hi0) / (hi1 - hi0))
    return np.fft.irfft(np.fft.rfft(xp) * g, xp.size)[pad:pad + n]


def down_crossings(x: np.ndarray, delta: float) -> np.ndarray:
    """Fractional sample index of each hysteresis zero-down-crossing."""
    out = []
    state = 0           # +1 after exceeding +delta, -1 after falling below -delta
    last_sign_change = None
    for i in range(x.size - 1):
        if x[i] >= 0.0 and x[i + 1] < 0.0:
            last_sign_change = i
        if x[i] > delta:
            state = 1
        elif x[i] < -delta and state == 1:
            state = -1
            j = last_sign_change
            if j is not None:
                out.append(j + x[j] / (x[j] - x[j + 1]))
    return np.asarray(out, dtype=float)


def extract_waves(eta: np.ndarray, dt_s: float) -> dict:
    """Gap-aware wave list for a whole trace. Returns per-segment wave arrays."""
    kept, dropped = segments(eta, dt_s)
    segs = []
    filt = np.full(eta.size, np.nan)
    for i0, i1 in kept:
        x = bandpass(eta[i0:i1], dt_s)
        filt[i0:i1] = x
        sigma = float(np.std(x))
        dc = down_crossings(x, PROC["hysteresis_frac_of_4sigma"] * 4.0 * sigma)
        t_lo = PROC["edge_guard_s"]
        t_hi = (i1 - i0 - 1) * dt_s - PROC["edge_guard_s"]
        rows = []
        for a, b in zip(dc[:-1], dc[1:]):
            if a * dt_s < t_lo or b * dt_s > t_hi:
                continue
            ia, ib = int(np.ceil(a)), int(np.floor(b))
            w = x[ia:ib + 1]
            k = int(np.argmax(w))
            off = 0.0
            if 0 < k < w.size - 1:          # parabolic refinement of the crest time
                den = w[k - 1] - 2 * w[k] + w[k + 1]
                if den < 0:
                    off = 0.5 * (w[k - 1] - w[k + 1]) / den
            rows.append((
                (i0 + a) * dt_s, (i0 + b) * dt_s, (i0 + ia + k + off) * dt_s,
                float(w.max() - w.min()), float(w.max()),
            ))
        arr = np.asarray(rows, dtype=float).reshape(-1, 5)
        segs.append({"i0": i0, "i1": i1, "sigma": sigma,
                     "t_start": arr[:, 0], "t_end": arr[:, 1], "t_crest": arr[:, 2],
                     "H": arr[:, 3], "crest_elev": arr[:, 4]})
    return {"segments": segs, "dropped_segments": dropped, "filtered": filt}


def thresholds(H: np.ndarray) -> dict:
    hs = np.sort(H)[::-1]
    return {"A_H13": float(hs[:max(1, int(round(H.size / 3)))].mean()),
            "B_median": float(np.median(H))}


def find_sets(seg: dict, theta: float) -> dict:
    """Sets, lulls and isolated high waves in one segment at one threshold."""
    H = seg["H"]
    high = H >= theta
    n = H.size
    runs = []
    i = 0
    while i < n:
        if high[i]:
            j = i
            while j + 1 < n and high[j + 1]:
                j += 1
            runs.append((i, j))
            i = j + 1
        else:
            i += 1
    sets, isolated = [], 0
    for a, b in runs:
        if b - a + 1 >= PROC["set_min_waves"]:
            sets.append({"first": a, "last": b, "n_waves": b - a + 1,
                         "t0": float(seg["t_start"][a]), "t1": float(seg["t_end"][b]),
                         "censored": bool(a == 0 or b == n - 1)})
        else:
            isolated += 1
    lulls = []
    for s0, s1 in zip(sets[:-1], sets[1:]):
        lulls.append({"t0": s0["t1"], "t1": s1["t0"], "n_waves": s1["first"] - s0["last"] - 1,
                      "censored": False})
    # the open stretches at the segment ends are lulls of unknown length
    if n:
        if not sets:
            lulls.append({"t0": float(seg["t_start"][0]), "t1": float(seg["t_end"][-1]),
                          "n_waves": n, "censored": True})
        else:
            if sets[0]["first"] > 0:
                lulls.insert(0, {"t0": float(seg["t_start"][0]), "t1": sets[0]["t0"],
                                 "n_waves": sets[0]["first"], "censored": True})
            if sets[-1]["last"] < n - 1:
                lulls.append({"t0": sets[-1]["t1"], "t1": float(seg["t_end"][-1]),
                              "n_waves": n - 1 - sets[-1]["last"], "censored": True})
    return {"sets": sets, "lulls": lulls, "isolated_high": isolated}


def _run_stats(high: np.ndarray) -> tuple[int, int]:
    """(number of runs of >= set_min_waves, waves inside them) for one boolean sequence."""
    d = np.diff(np.concatenate([[0], high.astype(int), [0]]))
    lengths = np.flatnonzero(d == -1) - np.flatnonzero(d == 1)
    keep = lengths[lengths >= PROC["set_min_waves"]]
    return int(keep.size), int(keep.sum())


def shuffle_null(segs: list[dict], th: dict) -> dict:
    """What the same wave heights would give in random order."""
    rng = np.random.default_rng(PROC["null_seed"])
    n_iter = PROC["null_shuffles"]
    total = sum(s["H"].size for s in segs)
    r = np.empty(n_iter)
    sets = {k: np.empty(n_iter) for k in th}
    inside = {k: np.empty(n_iter) for k in th}
    for it in range(n_iter):
        perm = [rng.permutation(s["H"]) for s in segs]
        a = np.concatenate([h[:-1] for h in perm if h.size > 2])
        b = np.concatenate([h[1:] for h in perm if h.size > 2])
        r[it] = np.corrcoef(a, b)[0, 1]
        for k, theta in th.items():
            ns = nw = 0
            for h in perm:
                x, y = _run_stats(h >= theta)
                ns += x
                nw += y
            sets[k][it], inside[k][it] = ns, nw
    out = {"r_HH_95": [float(np.percentile(r, 2.5)), float(np.percentile(r, 97.5))], "thresholds": {}}
    for k in th:
        with np.errstate(invalid="ignore", divide="ignore"):
            wps = inside[k] / sets[k]
        out["thresholds"][k] = {
            "n_sets_mean": float(sets[k].mean()),
            "n_sets_95": [float(np.percentile(sets[k], 2.5)), float(np.percentile(sets[k], 97.5))],
            "waves_per_set_mean": float(np.nanmean(wps)),
            "waves_per_set_95": [float(np.nanpercentile(wps, 2.5)), float(np.nanpercentile(wps, 97.5))],
            "frac_waves_in_sets_mean": float(inside[k].mean() / total),
        }
    return out


def q(a, p):
    return float(np.percentile(a, p)) if len(a) else None


def med(a):
    return float(np.median(a)) if len(a) else None


def summarize(ex: dict, dt_s: float) -> dict:
    segs = ex["segments"]
    H = np.concatenate([s["H"] for s in segs]) if segs else np.array([])
    out = {"n_segments": len(segs), "n_waves": int(H.size),
           "usable_s": float(sum(s["t_end"][-1] - s["t_start"][0] for s in segs if s["H"].size))}
    if H.size < 3:
        return out
    spacing = np.concatenate([np.diff(s["t_crest"]) for s in segs])
    period = np.concatenate([s["t_end"] - s["t_start"] for s in segs])
    pairs = [(s["H"][:-1], s["H"][1:]) for s in segs if s["H"].size > 2]
    a = np.concatenate([p[0] for p in pairs])
    b = np.concatenate([p[1] for p in pairs])
    th = thresholds(H)
    out.update({
        "Hm0_4sigma_m": float(4 * np.sqrt(np.mean([s["sigma"] ** 2 for s in segs]))),
        "H_mean_m": float(H.mean()), "H_13_m": th["A_H13"], "H_median_m": th["B_median"],
        "H_max_m": float(H.max()), "H_cv": float(H.std() / H.mean()),
        "Tz_mean_s": float(period.mean()),
        "crest_spacing_s": {"n": int(spacing.size), "mean": float(spacing.mean()),
                            "median": med(spacing), "p10": q(spacing, 10), "p90": q(spacing, 90),
                            "cv": float(spacing.std() / spacing.mean())},
        "r_HH_lag1": float(np.corrcoef(a, b)[0, 1]),
        "thresholds": {},
    })
    null = shuffle_null(segs, th)
    out["r_HH_shuffled_95"] = null["r_HH_95"]
    for name, theta in th.items():
        per = [find_sets(s, theta) for s in segs]
        sets = [x for p in per for x in p["sets"]]
        lulls = [x for p in per for x in p["lulls"]]
        full_sets = [x for x in sets if not x["censored"]]
        full_lulls = [x for x in lulls if not x["censored"]]
        starts = []   # set-to-set period, start to start, within a segment
        for p in per:
            st = [x["t0"] for x in p["sets"]]
            starts += list(np.diff(st))
        n_full = len(full_sets)
        out["thresholds"][name] = {
            "theta_m": theta,
            "shuffled": null["thresholds"][name],
            "n_sets_all": len(sets),
            "waves_per_set_all_mean": float(np.mean([x["n_waves"] for x in sets])) if sets else None,
            "n_sets": n_full, "n_sets_censored": len(sets) - n_full,
            "n_lulls": len(full_lulls), "n_lulls_censored": len(lulls) - len(full_lulls),
            "isolated_high_waves": int(sum(p["isolated_high"] for p in per)),
            "frac_waves_in_sets": float(sum(x["n_waves"] for x in sets) / H.size),
            "sets_per_hour": float(len(sets) / out["usable_s"] * 3600),
            "waves_per_set": {"mean": float(np.mean([x["n_waves"] for x in full_sets])) if n_full else None,
                              "median": med([x["n_waves"] for x in full_sets]),
                              "max": max([x["n_waves"] for x in full_sets], default=None)},
            "set_duration_s": {"median": med([x["t1"] - x["t0"] for x in full_sets]),
                               "max": max([x["t1"] - x["t0"] for x in full_sets], default=None)},
            "lull_duration_s": {"median": med([x["t1"] - x["t0"] for x in full_lulls]),
                                "p90": q([x["t1"] - x["t0"] for x in full_lulls], 90),
                                "max": max([x["t1"] - x["t0"] for x in full_lulls], default=None)},
            "lull_waves": {"median": med([x["n_waves"] for x in full_lulls]),
                           "max": max([x["n_waves"] for x in full_lulls], default=None)},
            "set_to_set_s": {"n": len(starts), "median": med(starts)},
            "set_stats_supported": bool(n_full >= PROC["min_sets_for_set_stats"]),
            "_sets": sets, "_lulls": lulls,
        }
    out["wave_stats_supported"] = bool(H.size >= PROC["min_waves_for_wave_stats"])
    return out


def measure(eta: np.ndarray, dt_s: float) -> tuple[dict, dict]:
    ex = extract_waves(eta, dt_s)
    return ex, summarize(ex, dt_s)


# --------------------------------------------------------------------------
# synthetic fixture: known spacing, known groups, one deliberate gap
# --------------------------------------------------------------------------
# One lone mid-height wave sits inside each lull, flanked by small ones. It is
# there so the MEDIAN lands on its own tier rather than on a tie between the
# small and large tiers (with two equal tiers, losing three waves to the gap
# flips the median from one tier to the other). Being flanked by small waves it
# can never join a run of two, so set and lull counts do not depend on which
# side of the threshold a mid wave falls.
FIX = {"period_s": 10.0, "lull_H": [0.5, 0.5, 1.2, 0.5, 0.5, 0.5], "set_H": [1.8, 2.8, 3.0, 2.8, 1.8],
       "gap_s": [690.0, 720.0]}


def build_fixture(n: int, dt_s: float) -> tuple[np.ndarray, list[tuple[float, float]]]:
    """Each wave is one sine cycle opening on a down-crossing, so the truth list
    (start time, height) is exact by construction."""
    T = FIX["period_s"]
    cyc = FIX["lull_H"] + FIX["set_H"]
    t = np.arange(n) * dt_s
    k = np.floor(t / T).astype(int)
    amp = np.array([cyc[i % len(cyc)] / 2 for i in range(k.max() + 1)])
    eta = -amp[k] * np.sin(2 * np.pi * (t - k * T) / T)
    g0, g1 = FIX["gap_s"]
    eta[(t >= g0) & (t < g1)] = np.nan
    truth = [(i * T, cyc[i % len(cyc)]) for i in range(k.max() + 1)]
    return eta, truth


def fixture_expectation(n: int, dt_s: float, truth: list[tuple[float, float]]) -> dict:
    """The known answer, derived by arithmetic on the truth list. It never
    touches the extractor, which is what makes the check independent."""
    T = FIX["period_s"]
    t = np.arange(n) * dt_s
    g0, g1 = FIX["gap_s"]
    seg_bounds = [(0.0, t[t < g0][-1]), (t[t >= g1][0], t[-1])]
    guard = PROC["edge_guard_s"]
    segs = []
    for a, b in seg_bounds:
        segs.append([h for (s, h) in truth if s >= a + guard - 1e-9 and s + T <= b - guard + 1e-9])
    H = np.array([h for s in segs for h in s])
    exp = {"n_waves": int(H.size), "spacing_s": T, "per_threshold": {}}
    for name, theta in thresholds(H).items():
        n_full = n_cens = n_lull = 0
        for s in segs:
            fs = find_sets({"H": np.array(s), "t_start": np.arange(len(s)) * T,
                            "t_end": (np.arange(len(s)) + 1) * T}, theta)
            n_full += sum(not x["censored"] for x in fs["sets"])
            n_cens += sum(x["censored"] for x in fs["sets"])
            n_lull += sum(not x["censored"] for x in fs["lulls"])
        hi = [h for h in FIX["set_H"] if h >= theta]
        # the fixture is only a test if no set-tier height sits on the threshold
        if min(abs(h - theta) / theta for h in FIX["set_H"] + [0.5]) < 0.03:
            raise RuntimeError(f"fixture is ill-posed: {name} threshold {theta:.3f} sits on a wave tier")
        exp["per_threshold"][name] = {"theta_m": theta, "n_sets": n_full, "n_sets_censored": n_cens,
                                      "n_lulls": n_lull, "waves_per_set": len(hi),
                                      "set_duration_s": len(hi) * T,
                                      "lull_duration_s": (len(FIX["lull_H"]) + len(FIX["set_H"]) - len(hi)) * T}
    return exp


def check_fixture(n: int, dt_s: float) -> dict:
    eta, truth = build_fixture(n, dt_s)
    exp = fixture_expectation(n, dt_s, truth)
    ex, got = measure(eta, dt_s)
    checks = []

    def chk(name, measured, expected, tol):
        ok = measured is not None and abs(measured - expected) <= tol
        checks.append({"check": name, "measured": measured, "expected": expected, "tol": tol, "pass": bool(ok)})

    chk("segments (the gap must split the trace)", got["n_segments"], 2, 0)
    chk("waves kept", got["n_waves"], exp["n_waves"], 0)
    sp = got["crest_spacing_s"]
    chk("crest spacing mean, s", sp["mean"], exp["spacing_s"], 0.02)
    chk("crest spacing p10, s", sp["p10"], exp["spacing_s"], 0.15)
    chk("crest spacing p90, s", sp["p90"], exp["spacing_s"], 0.15)
    chk("largest wave height, m", got["H_max_m"], max(FIX["set_H"]), 0.15)
    gap0, gap1 = FIX["gap_s"]
    crests = np.concatenate([s["t_crest"] for s in ex["segments"]])
    in_gap = int(np.sum((crests > gap0 - PROC["edge_guard_s"]) & (crests < gap1 + PROC["edge_guard_s"])))
    chk("crests reported inside the gap or its guard band", in_gap, 0, 0)
    # Duration tolerance is 0.5 s (5% of a period, 3.5 samples). The band-pass
    # smooths the fixture's abrupt 3.6x height step, which moves the bounding
    # zero crossings by about one sample each (measured 0.15 s per boundary).
    # A sea has no such step, so this is the worst case for crossing timing.
    dur_tol = 0.5
    for name, e in exp["per_threshold"].items():
        g = got["thresholds"][name]
        chk(f"{name}: complete sets", g["n_sets"], e["n_sets"], 0)
        chk(f"{name}: censored sets (the gap cuts one)", g["n_sets_censored"], e["n_sets_censored"], 0)
        chk(f"{name}: complete lulls", g["n_lulls"], e["n_lulls"], 0)
        chk(f"{name}: waves per set", g["waves_per_set"]["median"], e["waves_per_set"], 0)
        chk(f"{name}: set duration, s", g["set_duration_s"]["median"], e["set_duration_s"], dur_tol)
        chk(f"{name}: lull duration, s", g["lull_duration_s"]["median"], e["lull_duration_s"], dur_tol)
    return {"definition": FIX, "expected": exp, "checks": checks,
            "pass": all(c["pass"] for c in checks), "eta": eta, "ex": ex, "summary": got}


# --------------------------------------------------------------------------
# observed windows: CDIP displacement, subset over OPeNDAP, cached
# --------------------------------------------------------------------------
def _get(constraint: str, dataset: str | None = None) -> str:
    url = f"{dataset or DATASET}.ascii?{constraint}".replace("[", "%5B").replace("]", "%5D")
    # curl, not urllib: the uv-managed Python ships its own CA bundle and
    # rejects thredds.cdip.ucsd.edu's chain, while curl uses the system trust
    # store. Verification stays on either way.
    text = subprocess.run(["curl", "-sS", "--fail", "--max-time", "180", "-A", "wave-set-benchmark", url],
                          check=True, capture_output=True, text=True).stdout
    if text.lstrip().startswith("Error"):
        raise RuntimeError(text[:400])
    return text


def _vec(text: str, name: str) -> list[float]:
    m = re.search(rf"\n{name}\[\d+\]\n([^\n]*)", text)
    if not m:
        raise RuntimeError(f"{name} missing from OPeNDAP response")
    return [float(v) for v in m.group(1).split(",")]


def iso(epoch: float) -> str:
    return dt.datetime.fromtimestamp(epoch, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def iso_cs(epoch: float) -> str:
    """Centisecond stamp: the lidar bursts start 25-26 s past the hour, with a fraction."""
    return dt.datetime.fromtimestamp(epoch, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")[:-4] + "Z"


def rank_candidates(bulk: dict, preset: str) -> list[int]:
    """Bulk parameters only: Tp in the band nearest the preset's T, then longest Ta."""
    T = PRESET_FORCING[preset]["T_s"]
    good = [i for i in range(len(bulk["waveTime"]))
            if bulk["waveFlagPrimary"][i] == 1 and bulk["waveTp"][i] > 0 and bulk["waveTa"][i] > 0]
    best = min(abs(bulk["waveTp"][i] - T) for i in good)
    band = [i for i in good if abs(bulk["waveTp"][i] - T) <= best + 1e-3]
    return sorted(band, key=lambda i: (-bulk["waveTa"][i], bulk["waveTime"][i]))


def load_cdip(station: str, refetch: bool) -> dict:
    cfg = STATIONS[station]
    DATA.mkdir(parents=True, exist_ok=True)
    bulk_path = DATA / "bulk_qc.json"
    if refetch or not bulk_path.exists():
        text = _get("xyzStartTime,xyzSampleRate,xyzFilterDelay,metaWaterDepth,metaDeployLatitude,metaDeployLongitude,metaStationName")
        bulk = {k: float(re.search(rf"\n{k}, ([^\n]*)", text).group(1)) for k in
                ["xyzStartTime", "xyzSampleRate", "xyzFilterDelay", "metaWaterDepth", "metaDeployLatitude", "metaDeployLongitude"]}
        bulk["metaStationName"] = re.search(r'\nmetaStationName, "([^"]*)"', text).group(1)
        text = _get("waveTime,waveFlagPrimary,waveFlagSecondary,waveHs,waveTp,waveTa")
        for k in ["waveTime", "waveFlagPrimary", "waveFlagSecondary", "waveHs", "waveTp", "waveTa"]:
            bulk[k] = _vec(text, k)
        text = _get("waveTimeBounds")
        bulk["waveStart"] = [float(m.split(",")[1]) for m in re.findall(r"\n\[\d+\], [^\n]*", text)]
        bulk["fetched_utc"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        bulk_path.write_text(json.dumps(bulk))
    bulk = json.loads(bulk_path.read_text())
    if len(bulk["waveStart"]) != len(bulk["waveTime"]):
        raise RuntimeError("waveTimeBounds did not parse to one start per record")
    rate = bulk["xyzSampleRate"]
    dt_s = 1.0 / rate
    n = int(round(WINDOW_S * rate))
    sel_path = DATA / "selection.json"
    selection = json.loads(sel_path.read_text()) if sel_path.exists() and not refetch else {}
    bursts = []
    taken: list[float] = []
    for preset in SIM_PRESETS:
        ranked = rank_candidates(bulk, preset)
        rejected = []
        for i in ranked:
            # Two half hours from one swell are one sample, not two.
            if any(abs(bulk["waveStart"][i] - t) < MIN_SEPARATION_S for t in taken):
                continue
            # archive rule: sample time = xyzStartTime + index/rate - xyzFilterDelay
            i0 = int(np.ceil((bulk["waveStart"][i] - bulk["xyzStartTime"] + bulk["xyzFilterDelay"]) * rate))
            t_first = bulk["xyzStartTime"] + i0 / rate - bulk["xyzFilterDelay"]
            path = DATA / f"window_{preset}_{dt.datetime.fromtimestamp(t_first, dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')}.csv"
            if not path.exists():
                if selection.get(preset, {}).get("index") not in (None, i) and not refetch:
                    continue   # offline: go straight to the window the cached selection chose
                text = _get(f"xyzZDisplacement[{i0}:1:{i0 + n - 1}],xyzFlagPrimary[{i0}:1:{i0 + n - 1}],xyzFlagSecondary[{i0}:1:{i0 + n - 1}]")
                z, f1, f2 = (_vec(text, k) for k in ["xyzZDisplacement", "xyzFlagPrimary", "xyzFlagSecondary"])
                if any(v <= -900 for v in z) or any(int(a) not in OK_XYZ_FLAGS for a in f1):
                    rejected.append({"index": i, "utc": iso(bulk["waveStart"][i]), "reason": "displacement window has missing samples"})
                    continue
                lines = [f"# {cfg['label']}, xyzZDisplacement, m about the mean sea surface",
                         f"# first sample {iso(t_first)}, array index {i0}; source {DATASET}",
                         "t_s,z_m,flagPrimary,flagSecondary"]
                lines += [f"{k * dt_s:.6f},{v:.3f},{int(a)},{int(b_)}" for k, (v, a, b_) in enumerate(zip(z, f1, f2))]
                path.write_text("\n".join(lines) + "\n")
            raw = np.genfromtxt(path, delimiter=",", comments="#", skip_header=3)
            eta = raw[:, 1].copy()
            bad = ~np.isin(raw[:, 2], OK_XYZ_FLAGS) | (eta < -900)
            eta[bad] = np.nan
            idx = np.flatnonzero(bad)
            taken.append(bulk["waveStart"][i])
            selection[preset] = {"index": i, "rejected_before_it": rejected or selection.get(preset, {}).get("rejected_before_it", [])}
            T = PRESET_FORCING[preset]["T_s"]
            band = sorted({round(bulk["waveTp"][j], 2) for j in ranked})
            bursts.append({
                "matched_to_preset": preset, "file": str(path.relative_to(ROOT)), "sha256": sha(path),
                "window_utc": [iso(t_first), iso(t_first + (n - 1) * dt_s)], "array_index": [i0, i0 + n - 1],
                "n_samples": int(eta.size), "n_missing": int(idx.size),
                "missing_fraction": float(idx.size / eta.size),
                "missing_runs_sample_index": [[int(a), int(b_)] for a, b_ in _runs(idx)],
                "xyzFlagPrimary_counts": {str(int(v)): int(np.sum(raw[:, 2] == v)) for v in np.unique(raw[:, 2])},
                "xyzFlagSecondary_counts": {str(int(v)): int(np.sum(raw[:, 3] == v)) for v in np.unique(raw[:, 3])},
                "waveFlagPrimary": bulk["waveFlagPrimary"][i], "waveFlagSecondary": bulk["waveFlagSecondary"][i],
                "published_bulk": {"waveHs_m": bulk["waveHs"][i], "waveTp_s": bulk["waveTp"][i], "waveTa_s": bulk["waveTa"][i]},
                "preset_forcing": PRESET_FORCING[preset],
                "selection": {"records_good": int(sum(1 for f in bulk["waveFlagPrimary"] if f == 1)),
                              "records_in_Tp_band": len(ranked), "Tp_band_values_s": band,
                              "rank_by_Ta": ranked.index(i) + 1,
                              "rejected_before_it": selection[preset]["rejected_before_it"]},
                "eta": eta, "short": f"{station} {iso(t_first)[:13]}Z",
                "title": (f"OBSERVED  {cfg['label']}, {iso(t_first)[:16]}Z  ·  depth {bulk['metaWaterDepth']:.0f} m  ·  archive Hs {bulk['waveHs'][i]:.2f} m, "
                          f"Tp {bulk['waveTp'][i]:.1f} s, Ta {bulk['waveTa'][i]:.1f} s  ·  matched to {preset} T {T:.0f} s  ·  {idx.size} missing"),
            })
            break
        else:
            raise RuntimeError(f"no gap-free window for {preset} at station {station}")
    sel_path.write_text(json.dumps(selection, indent=1) + "\n")
    f1 = bulk["waveFlagPrimary"]
    observed = {
        "station": bulk["metaStationName"], "operator": "Coastal Data Information Program (CDIP), Scripps Institution of Oceanography",
        "instrument": "Datawell directional Waverider buoy",
        "latitude": bulk["metaDeployLatitude"], "longitude": bulk["metaDeployLongitude"],
        "water_depth_m": bulk["metaWaterDepth"], "vertical_reference": "displacement about the buoy's mean position",
        "dataset_url": DATASET, "why_this_file": cfg["why_this_file"], "fetched_utc": bulk["fetched_utc"],
        "access": "OPeNDAP ASCII subset: timing scalars, half-hourly bulk and QC vectors, then xyzZDisplacement and both xyz QC flags for the selected windows only",
        "sample_cadence_s": dt_s, "sample_rate_hz": rate, "filter_delay_s": bulk["xyzFilterDelay"],
        "time_rule": "sample time = xyzStartTime + index/xyzSampleRate - xyzFilterDelay (from the variable's own comment)",
        "window_length_s": WINDOW_S,
        "qc_flag_meanings": "1=good, 2=not_evaluated, 3=questionable, 4=bad, 9=missing",
        "wave_record_qc_counts": {str(int(v)): f1.count(v) for v in sorted(set(f1))},
        "xyz_flags_accepted": list(OK_XYZ_FLAGS),
        "note_on_xyz_qc": "CDIP does not evaluate recovered displacement sample by sample, so it carries flag 2 (not_evaluated). 'QC-good' here means: the half-hour wave record's primary flag is 1, and no displacement sample in the window is a fill value or flagged outside the accepted set.",
        "selection_rule": "per sim preset: wave records with primary flag 1; Tp in the spectral band nearest the preset T; longest Ta; skip any record within 24 h of a window already chosen; first remaining record whose displacement window has no missing samples. The displacement series is read only for that missing-sample check.",
        "note_on_instrument_response": "a moored buoy follows the surface and its onboard filter shapes the record; crests are rounder than a fixed gauge would see. The 0.04-0.5 Hz band used here sits inside the buoy's response.",
        "source_license": CDIP_LICENSE,
        "license_acknowledgement": "Data furnished by the Coastal Data Information Program (CDIP), Integrative Oceanography Division, operated by the Scripps Institution of Oceanography, under the sponsorship of the U.S. Army Corps of Engineers and the California Department of Parks and Recreation.",
    }
    confounds = [
        f"depth: the buoy is in {bulk['metaWaterDepth']:.0f} m; the sim point is 40 m outside its break line and the height twin defines no depth there (the only depth it implies is the 2-3 m breaking depth). Shoaling and refraction between the two are not represented.",
        "height: only peak period was matched. Published Hs is "
        + " and ".join(f"{b['published_bulk']['waveHs_m']:.2f} m (vs preset H0 {b['preset_forcing']['H0_m']} m)" for b in bursts)
        + ". The three reported quantities are scale-free, so this does not enter them directly.",
        "spectrum: a real half hour at a given peak period still carries other frequencies and directions; published mean period is "
        + " and ".join(f"{b['published_bulk']['waveTa_s']:.1f} s against Tp {b['published_bulk']['waveTp_s']:.1f} s" for b in bursts)
        + ". The sim is one carrier times one envelope.",
        "instrument: buoy displacement against a fixed-point model sample.",
        "the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface.",
    ]
    return {"bursts": bursts, "dt_s": dt_s, "n": n, "observed": observed, "reasons": confounds}


# --------------------------------------------------------------------------
# observed bursts: the Duck lidar gauge and the 17 m Waverider at its instants
# --------------------------------------------------------------------------
def select_bursts(bulk: dict) -> tuple[list[int], list[dict]]:
    """Coverage and quality only. The series is never looked at here."""
    n = len(bulk["time"])
    cand = [i for i in range(n)
            if bulk["waterLevelQCFlag"][i] == 1 and bulk["qcFlagE"][i] == 1
            and bulk["waveHs"][i] > 0 and bulk["waveTp"][i] > 0]
    cand.sort(key=lambda i: (bulk["percentTimeSeriesMissing"][i], bulk["time"][i]))
    table = [{"index": i, "utc": iso_cs(bulk["time"][i]),
              "missing_fraction": bulk["percentTimeSeriesMissing"][i],
              "waterLevelQCFlag": bulk["waterLevelQCFlag"][i], "qcFlagE": bulk["qcFlagE"][i]}
             for i in cand[:10]]
    return cand[:N_BURSTS], table


def load_lidar(refetch: bool) -> dict:
    LIDAR_DIR.mkdir(parents=True, exist_ok=True)
    bulk_path = LIDAR_DIR / "bulk_qc.json"
    if refetch or not bulk_path.exists():
        text = _get(",".join(["station_name", "latitude", "longitude", "xFRF", "yFRF"] + BULK_VARS), LIDAR_DATASET)
        bulk = {v: _vec(text, v) for v in BULK_VARS}
        for k in ["latitude", "longitude", "xFRF", "yFRF"]:
            bulk[k] = float(re.search(rf"\n{k}, ([^\n]*)", text).group(1))
        bulk["station_name"] = re.search(r'\nstation_name, "([^"]*)"', text).group(1)
        bulk["tsTime"] = _vec(_get("tsTime", LIDAR_DATASET), "tsTime")
        bulk["fetched_utc"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        bulk_path.write_text(json.dumps(bulk))
    bulk = json.loads(bulk_path.read_text())
    picked, table = select_bursts(bulk)
    ts = np.asarray(bulk["tsTime"])
    bursts = []
    for i in picked:
        stamp = dt.datetime.fromtimestamp(bulk["time"][i], dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        path = LIDAR_DIR / f"burst_{stamp}.csv"
        if refetch or not path.exists():
            text = _get(f"waterLevelTimeSeries.waterLevelTimeSeries[{i}][0:1:{ts.size - 1}]", LIDAR_DATASET)
            vals = [float(v) for v in re.search(r"\n\[0\], ([^\n]*)", text).group(1).split(",")]
            lines = ["# USACE FRF lidarWaveGauge110, waterLevelTimeSeries, m NAVD88; blank = fill value",
                     f"# burst start {iso_cs(bulk['time'][i])}; source {LIDAR_DATASET}", "tsTime_s,waterLevel_m"]
            lines += [f"{t:.6f},{'' if v == FILL else f'{v:.4f}'}" for t, v in zip(ts, vals)]
            path.write_text("\n".join(lines) + "\n")
        raw = np.genfromtxt(path, delimiter=",", comments="#", skip_header=3, filling_values=np.nan)
        eta = raw[:, 1]
        bad = np.flatnonzero(~np.isfinite(eta))
        valid = np.flatnonzero(np.isfinite(eta))
        bursts.append({
            "index": i, "file": str(path.relative_to(ROOT)), "sha256": sha(path),
            "burst_start_utc": iso_cs(bulk["time"][i]),
            "valid_window_utc": [iso_cs(bulk["time"][i] + ts[valid[0]]), iso_cs(bulk["time"][i] + ts[valid[-1]])],
            "n_samples": int(eta.size), "n_missing": int(bad.size),
            "missing_fraction_recomputed": float(bad.size / eta.size),
            "missing_fraction_published": bulk["percentTimeSeriesMissing"][i],
            "missing_runs_sample_index": [[int(a), int(b)] for a, b in _runs(bad)],
            "median_gap_s_published": None if bulk["medianTimeSeriesGap"][i] == FILL else bulk["medianTimeSeriesGap"][i],
            "waterLevelQCFlag": bulk["waterLevelQCFlag"][i], "qcFlagE": bulk["qcFlagE"][i],
            "published_bulk": {k: bulk[k][i] for k in ["waterLevel", "minWaterLevel", "maxWaterLevel", "waveHs",
                                                       "waveHsIG", "waveTp", "waveTm", "waveHsTotal"]},
            # the bed is at or below the lowest surface the lidar returned
            "depth_lower_bound_m": bulk["waterLevel"][i] - bulk["minWaterLevel"][i],
            "eta": eta,
        })
    dt_s = float(np.median(np.diff(ts)))
    for b in bursts:
        pb = b["published_bulk"]
        b["short"] = f"Duck {b['burst_start_utc'][5:13]}Z"
        b["title"] = (f"OBSERVED  Duck lidar gauge x=110 m, burst {b['burst_start_utc'][:19]}Z  ·  archive Hs {pb['waveHs']:.2f} m, "
                      f"Tp {pb['waveTp']:.1f} s, infragravity Hs {pb['waveHsIG']:.2f} m  ·  depth ≥ {b['depth_lower_bound_m']:.2f} m (bed not in this file)")
    b = bulk
    observed = {
        "station": b["station_name"], "operator": "USACE/CHL Field Research Facility, Duck, NC",
        "instrument": "Riegl VZ-1000 or VZ-2000 terrestrial lidar, North lidar tower; virtual gauge at 110 m cross-shore",
        "latitude": b["latitude"], "longitude": b["longitude"], "xFRF_m": b["xFRF"], "yFRF_m": b["yFRF"],
        "vertical_datum": "NAVD88 (geoid12b)", "dataset_url": LIDAR_DATASET, "fetched_utc": b["fetched_utc"],
        "access": "OPeNDAP ASCII subset: bulk and QC vectors for every burst, tsTime, and waterLevelTimeSeries for the selected bursts only",
        "sample_cadence_s": dt_s, "sample_rate_hz": 1 / dt_s, "samples_per_burst": len(b["tsTime"]),
        "burst_length_s": b["tsTime"][-1] - b["tsTime"][0], "bursts_in_file": len(b["time"]),
        "qc_flag_meanings": "1=good, 2=not_evaluated, 3=questionable, 4=bad, 9=missing",
        "qc_counts_in_file": {
            "waterLevelQCFlag": {str(int(v)): b["waterLevelQCFlag"].count(v) for v in sorted(set(b["waterLevelQCFlag"]))},
            "qcFlagE": {str(int(v)): b["qcFlagE"].count(v) for v in sorted(set(b["qcFlagE"]))}},
        "note_on_percentTimeSeriesMissing": "despite the name the archive stores a fraction (0-1); the recomputed fill-value count matches it",
        "note_on_upstream_gridding": "the archive publishes each burst on a fixed 7 Hz grid; what the provider did to raw lidar returns before gridding is not recoverable from this file, so 'no interpolation' here means none added by this benchmark",
        "selection_rule": "both QC flags = 1 and published Hs and Tp present; sort by missing fraction, then time; take the first two. The elevation series is not read during selection.",
        "ranked_candidates": table,
        "source_license": FRF_LICENSE,
        "license_acknowledgement": "Data are provided by the US Army Engineer Research & Development Center, Coastal and Hydraulics Laboratory's Field Research Facility in Duck, NC.",
    }
    # every lidar trace is cut to the shorter valid run of the two bursts
    n = min(int(np.flatnonzero(np.isfinite(x["eta"]))[-1]) + 1 for x in bursts)
    return {"bulk": bulk, "bursts": bursts, "dt_s": dt_s, "n": n, "observed": observed,
            "reasons": [
                "forcing is not matched: the bursts are short-period beach swell with strong infragravity motion; the sim traces are 14-15 s presets",
                "depth is not matched: the lidar file carries no bed elevation (only a lower bound from the lowest return), and the sim height path has no depth at the gauge",
                "the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface",
            ]}


def load_waverider(refetch: bool, lidar: dict) -> dict:
    """CDIP 433, the Datawell Waverider in about 18 m off Duck: unbroken waves.

    The record is continuous, so there is no burst to choose, and the series
    is never read to pick a window. The windows are the two lidar bursts' start
    instants moved back WAVERIDER_SHIFT_DAYS (the same hours cannot be used:
    see the CDIP433 note) and the lidar trace length. A sample that is a fill
    value or whose primary QC flag is outside WAVERIDER_OK_FLAGS becomes a gap;
    it is never interpolated.
    """
    DATA.mkdir(parents=True, exist_ok=True)
    meta_path = DATA / "station_meta.json"
    if refetch or not meta_path.exists():
        text = _get("xyzStartTime,xyzSampleRate,xyzFilterDelay,metaWaterDepth,metaDeployLatitude,metaDeployLongitude,metaStationName", CDIP433)
        meta = {k: float(re.search(rf"\n{k}, ([^\n]*)", text).group(1)) for k in
                ["xyzStartTime", "xyzSampleRate", "xyzFilterDelay", "metaWaterDepth", "metaDeployLatitude", "metaDeployLongitude"]}
        meta["metaStationName"] = re.search(r'\nmetaStationName, "([^"]*)"', text).group(1)
        meta["fetched_utc"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        meta_path.write_text(json.dumps(meta, indent=1) + "\n")
    meta = json.loads(meta_path.read_text())
    rate = meta["xyzSampleRate"]
    dt_s = 1.0 / rate
    length_s = (lidar["n"] - 1) * lidar["dt_s"]
    n = int(np.floor(length_s * rate)) + 1
    bursts = []
    for lb in lidar["bursts"]:
        t0 = lidar["bulk"]["time"][lb["index"]] - WAVERIDER_SHIFT_DAYS * 86400.0
        # archive rule: sample time = xyzStartTime + index/rate - xyzFilterDelay
        i0 = int(np.ceil((t0 - meta["xyzStartTime"] + meta["xyzFilterDelay"]) * rate))
        i1 = i0 + n - 1
        t_first = meta["xyzStartTime"] + i0 / rate - meta["xyzFilterDelay"]
        stamp = dt.datetime.fromtimestamp(t_first, dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        path = DATA / f"window_{stamp}.csv"
        if refetch or not path.exists():
            text = _get(f"xyzZDisplacement[{i0}:1:{i1}],xyzFlagPrimary[{i0}:1:{i1}],xyzFlagSecondary[{i0}:1:{i1}]", CDIP433)
            z, f1, f2 = (_vec(text, k) for k in ["xyzZDisplacement", "xyzFlagPrimary", "xyzFlagSecondary"])
            lines = ["# CDIP station 433 (Duck FRF 17 m), xyzZDisplacement, m about the mean sea surface",
                     f"# first sample {iso_cs(t_first)}, array index {i0}; source {CDIP433}",
                     "t_s,z_m,flagPrimary,flagSecondary"]
            lines += [f"{k * dt_s:.6f},{v:.3f},{int(a)},{int(b_)}" for k, (v, a, b_) in enumerate(zip(z, f1, f2))]
            path.write_text("\n".join(lines) + "\n")
        raw = np.genfromtxt(path, delimiter=",", comments="#", skip_header=3)
        eta = raw[:, 1].copy()
        bad = ~np.isin(raw[:, 2], WAVERIDER_OK_FLAGS) | (eta < -900)
        eta[bad] = np.nan
        idx = np.flatnonzero(bad)
        bursts.append({
            "file": str(path.relative_to(ROOT)), "sha256": sha(path),
            "lidar_burst_utc_it_is_offset_from": lb["burst_start_utc"], "offset_days": -WAVERIDER_SHIFT_DAYS,
            "valid_window_utc": [iso_cs(t_first), iso_cs(t_first + (n - 1) * dt_s)],
            "array_index": [i0, i1], "n_samples": int(eta.size), "n_missing": int(idx.size),
            "missing_fraction_recomputed": float(idx.size / eta.size),
            "missing_runs_sample_index": [[int(a), int(b_)] for a, b_ in _runs(idx)],
            "flagPrimary_counts": {str(int(v)): int(np.sum(raw[:, 2] == v)) for v in np.unique(raw[:, 2])},
            "flagSecondary_counts": {str(int(v)): int(np.sum(raw[:, 3] == v)) for v in np.unique(raw[:, 3])},
            "Hm0_4sigma_raw_m": float(4 * np.nanstd(eta)) if np.isfinite(eta).any() else None,
            "eta": eta, "short": f"Duck 17 m {iso_cs(t_first)[5:13]}Z",
            "title": (f"OBSERVED  Duck 17 m Waverider (CDIP 433), {iso_cs(t_first)[:19]}Z  ·  water depth {meta['metaWaterDepth']:.1f} m  ·  "
                      + (f"4σ height {4 * np.nanstd(eta):.2f} m  ·  " if np.isfinite(eta).any() else "")
                      + f"{idx.size} of {eta.size} samples missing"),
        })
    observed = {
        "station": meta["metaStationName"], "operator": "Coastal Data Information Program (CDIP), Scripps Institution of Oceanography; buoy maintained with USACE FRF",
        "instrument": "Datawell DWR-M4 directional Waverider buoy",
        "latitude": meta["metaDeployLatitude"], "longitude": meta["metaDeployLongitude"],
        "water_depth_m": meta["metaWaterDepth"], "vertical_reference": "displacement about the buoy's mean position (sea surface)",
        "dataset_url": CDIP433, "fetched_utc": meta["fetched_utc"],
        "access": "OPeNDAP ASCII subset: timing scalars, then xyzZDisplacement and both xyz QC flags for the two windows only",
        "sample_cadence_s": dt_s, "sample_rate_hz": rate, "filter_delay_s": meta["xyzFilterDelay"],
        "time_rule": "sample time = xyzStartTime + index/xyzSampleRate - xyzFilterDelay (from the variable's own comment)",
        "qc_flag_meanings": "primary: 1=good, 2=not_evaluated, 3=questionable, 4=bad, 9=missing",
        "qc_flags_accepted": list(WAVERIDER_OK_FLAGS),
        "note_on_qc": "CDIP does not evaluate recovered displacement sample by sample; a 2000-point decimated scan of deployment 13 found every sample flagged 2. Accepting only flag 1 would leave no data.",
        "deployment": "433p1_d13, 2023-10-11 to 2025-07-25",
        "why_not_the_lidar_hours": "the realtime file covering June 2026 has its displacement samples flagged missing almost throughout (decimated scan: no good samples in any month)",
        "selection_rule": "no selection on this series: the windows are the two lidar bursts' start instants moved back 365 days, and the lidar common trace length. Fill values and samples flagged outside the accepted set become gaps.",
        "note_on_instrument_response": "a moored buoy follows the surface and its onboard filter shapes the record; crests are rounder than a fixed gauge would see. The 0.04-0.5 Hz band used here sits inside the buoy's response.",
        "source_license": CDIP_LICENSE,
        "license_acknowledgement": "Data furnished by the Coastal Data Information Program (CDIP), Integrative Oceanography Division, operated by the Scripps Institution of Oceanography, under the sponsorship of the U.S. Army Corps of Engineers and the California Department of Parks and Recreation.",
    }
    return {"bursts": bursts, "dt_s": dt_s, "n": n, "observed": observed,
            "reasons": [
                "forcing is not matched: the windows are whatever sea was running at Duck in those two half hours; the sim traces are 14-15 s presets",
                f"depth is not matched: the buoy sits in {meta['metaWaterDepth']:.1f} m, and the sim height path has no depth at its gauge point (its only implied depth is the ~2-3 m breaking depth 40 m inshore)",
                "the sim trace is the CPU height twin, which shares the carrier and set envelope with the shader but is not the drawn surface",
            ]}


def _runs(idx: np.ndarray) -> list[tuple[int, int]]:
    if idx.size == 0:
        return []
    cut = np.flatnonzero(np.diff(idx) > 1)
    return list(zip(idx[np.concatenate([[0], cut + 1])], idx[np.concatenate([cut, [idx.size - 1]])]))


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def export_sim(preset: str, n: int, dt_s: float) -> dict:
    cmd = ["node", str(ROOT / "scripts" / "export_sim_elevation.mjs"),
           f"--preset={preset}", f"--dt={dt_s!r}", f"--n={n}"]
    d = json.loads(subprocess.run(cmd, check=True, capture_output=True, text=True).stdout)
    eta = np.array([np.nan if v is None else v for v in d["eta"]], dtype=float)
    d["meta"]["sha256_eta"] = hashlib.sha256(json.dumps(d["eta"]).encode()).hexdigest()
    d["meta"]["command"] = " ".join(cmd[:1] + [str(Path(cmd[1]).relative_to(ROOT))] + cmd[2:])
    return {"meta": d["meta"], "eta": eta}


# --------------------------------------------------------------------------
# outputs
# --------------------------------------------------------------------------
def strip(o):
    """Drop numpy arrays and underscore-private keys for JSON."""
    if isinstance(o, dict):
        return {k: strip(v) for k, v in o.items()
                if not k.startswith("_") and not isinstance(v, np.ndarray) and k not in ("ex",)}
    if isinstance(o, (list, tuple)):
        return [strip(v) for v in o]
    if isinstance(o, (np.floating, np.integer)):
        return o.item()
    return o


def fmt(v, nd=2):
    return "–" if v is None else (f"{v:d}" if isinstance(v, int) else f"{v:.{nd}f}")


def table_rows(traces: list[dict]) -> tuple[list[str], list[list[str]]]:
    head = ["metric"] + [t["short"] if t["kind"] == "observed" else t["short"] for t in traces]
    S = [t["summary"] for t in traces]
    blank = [""] * len(S)
    rows = [
        ["1. CREST-INTERVAL VARIABILITY"] + blank,
        ["waves kept"] + [fmt(s["n_waves"]) for s in S],
        ["crest spacing, median (s)"] + [fmt(s["crest_spacing_s"]["median"]) for s in S],
        ["crest spacing p10–p90 (s)"] + [f"{s['crest_spacing_s']['p10']:.1f}–{s['crest_spacing_s']['p90']:.1f}" for s in S],
        ["crest spacing CV"] + [fmt(s["crest_spacing_s"]["cv"]) for s in S],
        ["2. SUCCESSIVE-HEIGHT CORRELATION"] + blank,
        ["H mean / H1/3 / Hmax (m)"] + [f"{s['H_mean_m']:.2f} / {s['H_13_m']:.2f} / {s['H_max_m']:.2f}" for s in S],
        ["wave height CV"] + [fmt(s["H_cv"]) for s in S],
        ["r_HH, successive heights"] + [fmt(s["r_HH_lag1"]) for s in S],
        ["r_HH if heights were shuffled (95%)"] + [f"{s['r_HH_shuffled_95'][0]:+.2f} to {s['r_HH_shuffled_95'][1]:+.2f}" for s in S],
    ]
    for name, lab, num in [("A_H13", "H ≥ H1/3", "3a"), ("B_median", "H ≥ median", "3b")]:
        T = [s["thresholds"][name] for s in S]
        rows += [
            [f"{num}. SETS AND LULLS, {lab.upper()}"] + blank,
            ["sets (complete + censored)"] + [f"{t['n_sets']} + {t['n_sets_censored']}" for t in T],
            ["sets if shuffled, mean (95%)"] + [f"{t['shuffled']['n_sets_mean']:.1f} ({t['shuffled']['n_sets_95'][0]:.0f}–{t['shuffled']['n_sets_95'][1]:.0f})" for t in T],
            ["waves per set, mean (max)"] + [f"{fmt(t['waves_per_set_all_mean'], 1)} ({fmt(max([x['n_waves'] for x in t['_sets']], default=None))})" for t in T],
            ["waves per set if shuffled, mean (95%)"] + [f"{t['shuffled']['waves_per_set_mean']:.1f} ({t['shuffled']['waves_per_set_95'][0]:.1f}–{t['shuffled']['waves_per_set_95'][1]:.1f})" for t in T],
            ["share of waves in sets (shuffled)"] + [f"{t['frac_waves_in_sets']:.2f} ({t['shuffled']['frac_waves_in_sets_mean']:.2f})" for t in T],
            ["set duration, median (s)"] + [fmt(t["set_duration_s"]["median"], 0) for t in T],
            ["lulls (complete)"] + [fmt(t["n_lulls"]) for t in T],
            ["lull, median / max (s)"] + [f"{fmt(t['lull_duration_s']['median'], 0)} / {fmt(t['lull_duration_s']['max'], 0)}" for t in T],
            ["lull, median (waves)"] + [fmt(t["lull_waves"]["median"], 1) for t in T],
            ["set-to-set start cadence, median (s)"] + [fmt(t["set_to_set_s"]["median"], 0) for t in T],
            ["lone high waves"] + [fmt(t["isolated_high_waves"]) for t in T],
        ]
    return head, rows


def draw(traces: list[dict], fixture: dict, dt_s: float, status: dict) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    INK, SET_C, LULL_C, GAP_C = "#111111", "#f0b429", "#bcd9ee", "#d9d9d9"
    OBS_C, SIM_C = "#0b3d91", "#8a1c1c"     # both > 8:1 on white
    plt.rcParams.update({"font.size": 10, "axes.edgecolor": INK, "axes.labelcolor": INK,
                         "xtick.color": INK, "ytick.color": INK, "text.color": INK})
    fig = plt.figure(figsize=(18, 22), dpi=140)
    gs = fig.add_gridspec(7, 3, height_ratios=[0.8, 1, 1, 1, 1, 1.25, 3.1], hspace=0.5, wspace=0.22,
                          top=0.885, bottom=0.03)

    def trace_ax(ax, ex, summ, eta, title, color):
        t = np.arange(eta.size) * dt_s
        th = summ["thresholds"]["A_H13"]
        for s in th["_lulls"]:
            ax.axvspan(s["t0"], s["t1"], color=LULL_C, alpha=0.75 if not s["censored"] else 0.3, lw=0)
        for s in th["_sets"]:
            ax.axvspan(s["t0"], s["t1"], color=SET_C, alpha=0.85 if not s["censored"] else 0.35, lw=0)
        bad = ~np.isfinite(eta)
        if bad.any():
            for a, b in _runs(np.flatnonzero(bad)):
                ax.axvspan(t[a], t[b], color=GAP_C, hatch="////", ec="#555555", lw=0)
        ax.plot(t, ex["filtered"], color=color, lw=0.6)
        for seg in ex["segments"]:
            hi = seg["H"] >= th["theta_m"]
            ax.plot(seg["t_crest"][~hi], seg["crest_elev"][~hi], "o", ms=2.6, mfc="white", mec=INK, mew=0.6)
            ax.plot(seg["t_crest"][hi], seg["crest_elev"][hi], "o", ms=3.2, color=INK)
        ax.set_xlim(0, t[-1])
        ax.set_title(title, loc="left", fontsize=10.5, fontweight="bold")
        ax.set_ylabel("η (m)")
        ax.axhline(0, color="#555555", lw=0.4)

    ax = fig.add_subplot(gs[0, :])
    npass = sum(c["pass"] for c in fixture["checks"])
    trace_ax(ax, fixture["ex"], fixture["summary"], fixture["eta"],
             f"Synthetic fixture: 10.0 s waves, 6 small then 5 large per 110 s cycle, samples removed {FIX['gap_s'][0]:.0f}–{FIX['gap_s'][1]:.0f} s "
             f"(hatched). Extractor recovers the known answer on {npass}/{len(fixture['checks'])} checks.", "#333333")
    for i, tr in enumerate(traces):
        ax = fig.add_subplot(gs[1 + i, :])
        trace_ax(ax, tr["ex"], tr["summary"], tr["eta"], tr["title"], OBS_C if tr["kind"] == "observed" else SIM_C)
    ax.set_xlabel("time in burst (s).  Line: 0.04–0.5 Hz surface elevation.  Dots: detected crests, filled where H ≥ H1/3.  "
                  "Gold: sets (≥2 consecutive high waves).  Blue: lulls between sets.  Pale: censored at a segment end.")

    # distributions
    ax = fig.add_subplot(gs[5, 0])
    for tr in traces:
        sp = np.sort(np.concatenate([np.diff(s["t_crest"]) for s in tr["ex"]["segments"]]))
        sp = sp / sp.mean()
        ax.step(sp, np.arange(1, sp.size + 1) / sp.size, where="post", lw=1.6,
                color=OBS_C if tr["kind"] == "observed" else SIM_C, ls=tr["ls"], label=tr["short"])
    ax.set_xlim(0, 2.6)
    ax.set_xlabel("crest spacing ÷ mean crest spacing")
    ax.set_ylabel("cumulative share of waves")
    ax.set_title("Crest spacing, normalised", loc="left", fontweight="bold")
    ax.legend(frameon=False, fontsize=9, loc="lower right")

    for col, (name, lab) in enumerate([("A_H13", "threshold A: H ≥ H1/3"), ("B_median", "threshold B: H ≥ median")]):
        ax = fig.add_subplot(gs[5, 1 + col])
        width = 0.2
        for k, tr in enumerate(traces):
            ns = [s["n_waves"] for s in tr["summary"]["thresholds"][name]["_sets"] if not s["censored"]]
            if not ns:
                continue
            vals, counts = np.unique(ns, return_counts=True)
            ax.bar(vals + (k - 1.5) * width, counts / counts.sum(), width=width,
                   color=OBS_C if tr["kind"] == "observed" else SIM_C,
                   alpha=1.0 if tr["ls"] == "-" else 0.55, label=f"{tr['short']} (n={len(ns)})")
        ax.set_xlabel("waves per set")
        ax.set_ylabel("share of complete sets")
        ax.set_title(f"Set length, {lab}", loc="left", fontweight="bold")
        ax.xaxis.get_major_locator().set_params(integer=True)
        ax.legend(frameon=False, fontsize=9)

    ax = fig.add_subplot(gs[6, :])
    ax.axis("off")
    head, rows = table_rows(traces)
    tb = ax.table(cellText=rows, colLabels=head, loc="upper center", cellLoc="center",
                  colWidths=[0.3, 0.17, 0.17, 0.17, 0.17])
    tb.auto_set_font_size(False)
    tb.set_fontsize(9.5)
    tb.scale(1, 1.3)
    for (r, c), cell in tb.get_celld().items():
        cell.set_edgecolor("#888888")
        cell.set_linewidth(0.4)
        if r == 0:
            cell.set_text_props(fontweight="bold")
            cell.set_facecolor("#eeeeee")
        if c == 0:
            cell.set_text_props(ha="left")
            cell._loc = "left"
        if r > 0 and rows[r - 1][1] == "":       # section header row
            cell.set_facecolor("#dddddd")
            cell.set_text_props(fontweight="bold")
    import textwrap
    fig.text(0.125, 0.938, status["title"],
             fontsize=15, fontweight="bold", ha="left", va="bottom")
    fig.text(0.125, 0.934, "Verdict: " + status["status"] + ".\n" + textwrap.fill(status["one_line"], 200),
             fontsize=10.5, ha="left", va="top", linespacing=1.4)
    FIG.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(FIG, bbox_inches="tight", facecolor="white")
    plt.close(fig)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    src = ap.add_mutually_exclusive_group()
    src.add_argument("--station", choices=list(STATIONS),
                     help="CDIP buoy, observed windows matched to each preset's peak period")
    src.add_argument("--gauge", choices=list(GAUGES),
                     help="Duck gauge, windows fixed by coverage and calendar (default: lidar110)")
    ap.add_argument("--refetch", action="store_true", help="re-pull the observed subset over OPeNDAP")
    args = ap.parse_args()
    global DATA, FIG, DATASET
    gauge = None if args.station else (args.gauge or "lidar110")
    cfg = STATIONS[args.station] if args.station else GAUGES[gauge]
    DATA = ROOT / "data" / "benchmarks" / cfg["dir"]
    FIG = ROOT / "docs" / "figures" / cfg["fig"]
    rel = f"data/benchmarks/{cfg['dir']}"

    if args.station:
        DATASET = "https://thredds.cdip.ucsd.edu/thredds/dodsC/cdip/" + cfg["file"]
        obs = load_cdip(args.station, args.refetch)
        command = f"uv run scripts/bench_wave_sets.py --station {args.station}"
        matched = "peak period only, by published Tp band"
        lead = ("Peak period is matched by published Tp; depth, height and spectral shape are not, "
                "and the sim trace is the CPU height twin. Nothing here calibrates anything.")
    else:
        # The Waverider windows are defined by the lidar bursts, so the lidar
        # cache is read either way; only a lidar run may refetch it.
        lidar = load_lidar(args.refetch and gauge == "lidar110")
        obs = lidar if gauge == "lidar110" else load_waverider(args.refetch, lidar)
        command = "uv run scripts/bench_wave_sets.py" + ("" if gauge == "lidar110" else f" --gauge {gauge}")
        matched = "nothing: forcing and depth are unmatched"
        lead = "Forcing and depth are not matched and the sim trace is the CPU height twin, so nothing here calibrates anything."
    dt_s, n = obs["dt_s"], obs["n"]

    fixture = check_fixture(n, dt_s)
    print(f"fixture: {'PASS' if fixture['pass'] else 'FAIL'}")
    for c in fixture["checks"]:
        print(f"  {'ok  ' if c['pass'] else 'FAIL'} {c['check']}: measured {c['measured']}, expected {c['expected']} ± {c['tol']}")
    if not fixture["pass"]:
        print("the extractor does not recover the fixture; no comparison is produced", file=sys.stderr)
        return 1

    traces = []
    for k, b in enumerate(obs["bursts"]):
        eta = b["eta"][:n]   # the lidar bursts are cut to their common valid run; a no-op for the buoy windows
        ex, summ = measure(eta, dt_s)
        traces.append({"kind": "observed", "short": b["short"], "ls": "-" if k == 0 else "--",
                       "title": b["title"], "eta": eta, "ex": ex, "summary": summ, "source": b})
    for k, preset in enumerate(SIM_PRESETS):
        sim = export_sim(preset, n, dt_s)
        ex, summ = measure(sim["eta"], dt_s)
        m = sim["meta"]
        traces.append({"kind": "simulated", "short": f"sim {m['label']}", "ls": "-" if k == 0 else "--",
                       "title": f"SIMULATED  {m['label']} preset, fixed point {m['gauge']['seawardOfBreakLine_m']:.0f} m seaward of the break line  ·  "
                                f"T {m['T_s']} s, H0 {m['H0_m']} m, Δf {m['dF_hz']} Hz (set cycle {m['setCycle_s']:.0f} s), envelope floor {m['envelopeFloor']:.2f}  ·  no depth at the point",
                       "eta": sim["eta"], "ex": ex, "summary": summ, "source": m})

    unsupported = [f"{t['short']} @ {name}" for t in traces for name, th in t["summary"]["thresholds"].items()
                   if not th["set_stats_supported"]]
    wave_ok = all(t["summary"]["wave_stats_supported"] for t in traces)
    # Two verdicts. Wave-level numbers (spacing, r_HH) need enough waves. Set
    # and lull numbers need enough COMPLETE sets in every trace at BOTH
    # thresholds; if either starves, the set comparison is inconclusive.
    wave_state = "illustrative" if wave_ok else "inconclusive"
    set_state = "illustrative" if (wave_ok and not unsupported) else "inconclusive"
    state = f"crest spacing and height correlation {wave_state}; sets and lulls {set_state}"
    status = {
        "title": f"Wave groups measured one way: {cfg['label']} vs. the sim's height path",
        "status": state, "crest_spacing_and_height_correlation": wave_state, "sets_and_lulls": set_state,
        "matched": matched, "confounded_by": obs["reasons"],
        "set_statistics_below_minimum_count": unsupported,
        "one_line": (lead
                     + (f"  Set and lull comparison is INCONCLUSIVE: fewer than {PROC['min_sets_for_set_stats']} complete sets in "
                        f"{', '.join(unsupported)}." if unsupported else "")),
    }

    draw(traces, fixture, dt_s, status)

    head, rows = table_rows(traces)
    md = [f"# Wave-set benchmark — {cfg['label']} — summary", "",
          f"Comparison status: **{state}**. {status['one_line']}", "",
          "| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    # a section header row is bold in the first cell and empty in the rest
    md += ["| " + " | ".join([f"**{r[0]}**"] + r[1:] if r[1] == "" else r) + " |" for r in rows]
    md += ["", "Definitions are in the docstring of `scripts/bench_wave_sets.py`. Durations use complete sets and lulls only; "
               "censored ones are counted, never timed. 'Shuffled' is the same wave heights in random order.", "",
           "Confounded by:", ""] + [f"- {c}" for c in obs["reasons"]] + [""]
    (DATA / "summary.md").write_text("\n".join(md))

    git = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    manifest = {
        "benchmark": f"Wave-set benchmark: {cfg['label']} vs. the sim height path",
        "command": command,
        "generated_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "git_commit_base": git,
        "scripts": {p: sha(ROOT / p) for p in ["scripts/bench_wave_sets.py", "scripts/export_sim_elevation.mjs"]},
        "comparison": status,
        "observed": {**obs["observed"],
                     ("bursts" if gauge else "windows"): [strip({k: v for k, v in t["source"].items() if k not in ("eta", "title", "short")})
                                 for t in traces if t["kind"] == "observed"]},
        "simulated": [t["source"] for t in traces if t["kind"] == "simulated"],
        "common_trace": {"n_samples": n, "dt_s": dt_s, "length_s": (n - 1) * dt_s},
        "procedure": PROC,
        "fixture": strip({k: fixture[k] for k in ["definition", "expected", "checks", "pass"]}),
        "outputs": {"figure": str(FIG.relative_to(ROOT)), "summary_md": f"{rel}/summary.md",
                    "summary_json": f"{rel}/summary.json"},
    }
    (DATA / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    (DATA / "summary.json").write_text(json.dumps(
        {"comparison": status, "traces": [{"kind": t["kind"], "name": t["short"], **strip(t["summary"])} for t in traces]},
        indent=1) + "\n")

    print(f"\ncomparison status: {state}")
    w = [max(len(r[c]) for r in [head] + rows) for c in range(len(head))]
    for r in [head] + rows:
        print("  " + "  ".join(v.ljust(w[c]) for c, v in enumerate(r)))
    print(f"\nwrote {FIG.relative_to(ROOT)}, {rel}/{{manifest.json,summary.json,summary.md}}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
