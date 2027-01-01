# data/benchmarks — wave-set benchmark

One question: measured the same way as real waves, is the sim's wave train more
regular than the sea? `scripts/bench_wave_sets.py` puts two observed half hours
and two simulated traces (Second Peak, Sewers) through one zero-down-crossing,
set and lull procedure. A synthetic fixture with known spacing and a deliberate
gap gates every run. It measures; it tunes nothing, and it is not a calibration
of Pleasure Point.

| Run | Observed source | Matched | Verdict | Files | Figure |
|---|---|---|---|---|---|
| `--station 433` | CDIP 433, Duck FRF 17 m, NC (18 m of water) | peak period | spacing and height correlation illustrative; sets and lulls illustrative | [`cdip_433_duck17m/`](cdip_433_duck17m/summary.md) | [wave_sets_cdip433.png](../../docs/figures/wave_sets_cdip433.png) |
| `--station 156` | CDIP 156, Monterey Canyon Outer, CA (133 m) | peak period | spacing and height correlation illustrative; sets and lulls inconclusive | [`cdip_156_monterey/`](cdip_156_monterey/summary.md) | [wave_sets_cdip156.png](../../docs/figures/wave_sets_cdip156.png) |
| (default) | USACE FRF lidar gauge at 110 m cross-shore, inner surf zone | nothing | spacing and height correlation illustrative; sets and lulls inconclusive | [`duck_lidar/`](duck_lidar/summary.md) | [duck_lidar_wave_sets.png](../../docs/figures/duck_lidar_wave_sets.png) |
| `--gauge waverider17m` | CDIP 433 at the lidar bursts' instants, one year earlier | nothing | spacing and height correlation illustrative; sets and lulls illustrative | [`duck_waverider17m/`](duck_waverider17m/summary.md) | [duck_waverider17m_wave_sets.png](../../docs/figures/duck_waverider17m_wave_sets.png) |

```
uv run scripts/bench_wave_sets.py --station 433
```

The CDIP runs are offline from the cached windows here; `--refetch` pulls them
again over OPeNDAP. The two Duck gauge runs fetch the FRF lidar bursts on first
use (about 0.8 MB from chldata.erdc.dren.mil), because those files are not
committed; `duck_lidar/manifest.json` holds the hashes a fetch must match. The sim traces come from `scripts/export_sim_elevation.mjs`, the
CPU twin of the shader's height path, sampled 40 m seaward of the break line.

## What it found

In all four runs, as rerun at `f18ea6b` on 2026-12-31:

- **Crest spacing.** The sim's coefficient of variation is 0.00 (Second Peak)
  and 0.01 (Sewers). The period-matched buoy windows give 0.19 to 0.36, the
  Duck gauges 0.36 to 0.56.
- **Successive wave heights.** The sim's correlation r_HH is 0.86 and 0.73.
  The period-matched buoy windows give 0.52 to 0.55. Shuffled heights give
  about −0.18 to +0.17.
- **Sets at H ≥ H1/3.** The sim makes 10 and 9 complete sets in 30 minutes;
  its own heights in random order would make about 4. The period-matched buoy
  windows make 4 to 6, against 2 to 3 shuffled.

So the sim is more regular than these records in both spacing and height
sequence. Depth, height and spectral shape are not matched in any run, and the
sim trace is not the drawn surface; each `summary.md` lists its confounds.

## Each directory

`manifest.json` (source URL, window selection, QC counts, file hashes, the
procedure constants, the fixture result), `summary.json` and `summary.md` (the
numbers), and the observed windows as CSV. `bulk_qc.json`, `selection.json`
and `station_meta.json` cache the published bulk parameters the windows were
chosen from.

## Sources and terms

The observed windows are third-party data. The CDIP windows are redistributed
here under the terms CDIP states in each file's `license` attribute; they are
not MIT. The FRF lidar bursts are not redistributed. See
[LICENSES.md](../../LICENSES.md).

**CDIP** (`cdip_433_duck17m/`, `cdip_156_monterey/`, `duck_waverider17m/`).
"These data may be redistributed and used without restriction." Data furnished
by the Coastal Data Information Program (CDIP), Integrative Oceanography
Division, operated by the Scripps Institution of Oceanography, under the
sponsorship of the U.S. Army Corps of Engineers and the California Department
of Parks and Recreation. Station 433 is operated in the field by USACE FRF;
station 156 with SCCOOS. https://cdip.ucsd.edu

**USACE Field Research Facility** (`duck_lidar/`, fetched, not committed). The
summary, manifest and figure here are derived from it. Data are provided by the US
Army Engineer Research & Development Center, Coastal and Hydraulics
Laboratory's Field Research Facility in Duck, NC. The archive's terms: "These
data may be redistributed and used without restriction. Data are intended for
scholarly use by the research community, with the express agreement that users
will properly acknowledge the USACE Field Research Facility and the supporting
investigator(s). Use or reproduction of these data for commercial purposes is
prohibited without prior written permission." That last condition is why the
bursts are left out of this repository.
https://frfdataportal.erdc.dren.mil
