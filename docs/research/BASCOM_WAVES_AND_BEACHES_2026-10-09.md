# Bascom: reading notes and essay quotation plan

Read on 2026-10-09 for the Pleasure Point essay. Project references below were
checked against `main` at `d0616a7`. The initial reading pass produced the
editorial plan below; the same-day implementation is recorded at the end.

## Source and reading scope

Bascom (1964), *Waves and Beaches: The Dynamics of the Ocean Surface*.
Anchor Books, Doubleday & Company, Inc., Garden City, New York.
Bibliography key: `bascom1964waves` in [refs.bib](refs.bib).

The borrowed [Internet Archive copy](https://archive.org/details/wavesbeachesdyna00basc)
is the Bascom-only edition. Its [title page](https://archive.org/details/wavesbeachesdyna00basc/page/n5/mode/2up)
and [copyright page](https://archive.org/details/wavesbeachesdyna00basc/page/n7/mode/2up)
were checked visually. The surfer recommendation was for the later Bascom/McCoy
revision, *Waves and Beaches: The Powerful Dynamics of Sea and Coast*. Do not
assign these passages or page numbers to that revision.

Read the complete chapter text, printed pages 24–101:

| Chapter | Printed pages | Reading notes |
| --- | --- | --- |
| II — Ideal Waves | 24–41 | Separates traveling form from particle motion. Idealization enables controlled experiments; real seas complicate it. Particle orbits alone omit the small forward drift discussed later. |
| III — Wind Waves | 42–65 | Wind, duration and fetch shape the sea. Significant height is a statistical measure. Swell groups and individual crests travel differently. |
| IV — Waves in Shallow Water | 66–81 | Distinguishes reflection, diffraction and refraction. Bathymetry redirects and concentrates waves. Its reflected-wave collision example is distinct from a peeling breaker. |
| V — Tides and Seiches | 82–101 | Covers tidal depth changes, reference levels, estuarine bores and basin oscillations. Monterey harbor time-lapse demonstrates a useful observation method, without establishing a Pleasure Point seiche. |

OCR supported the reading; the quotation passages and rotated tables on
pp. 48–49 and 53 were checked against images. This was not an exhaustive visual
audit of every illustration or inserted photographic plate. No equations or
numerical tables have been transcribed from OCR.

## Implications for our model and essay

These are project-specific interpretations, not evidence that Bascom validated
this simulation or measured this break. The model's existing authority boundary
in [MODEL.md](../MODEL.md) still governs the essay.

### Explain which motion the image represents

Our animated surface gives a crest shape and phase progression. It does not
independently establish the trajectories or net transport of water parcels.
An explanatory paragraph should distinguish the motion visible in the renderer
from particle motion. Any future tracer overlay would need its own documented
kinematics; attaching dots to a moving mesh would not establish a fluid solution.

### Keep phase speed, group speed and the set envelope distinct

The shared implementation already contains finite-depth dispersion and a local
group-velocity calculation: see `waveNumberAt`, `groupVelocityAt` and
`shoalingKsAt` in [model-glsl.js](../../shared/model-glsl.js). Shoaling uses the
group-velocity ratio. The traveling set-envelope path separately uses a
deep-water group speed by default. The essay should describe those paths
accurately instead of suggesting that the entire field has a locally solved
packet velocity.

Before adding an equation, use the canonical model documentation and the code's
units. Avoid importing historical numerical coefficients without checking the
unit convention, or making a universal nearshore half-speed claim.

### Distinguish statistical forcing from an individual modeled wave

`u_H0` is declared as deep-water height in
[model-glsl.js](../../shared/model-glsl.js). The existing
[forcing audit](FORCING_AUDIT_2026-09-23.md) already identifies the interpretation
problem with using the nearshore SC116 station as that input. This reading is
a reason to explain the distinction clearly, not a new calibration or a
resolution of the existing audit.

Likewise, the authored set behavior should retain the qualifications in
[PP_SPECTRAL_SETS.md](PP_SPECTRAL_SETS.md). A convincing rendered set does not
turn a statistical sea-state descriptor into a measured local sequence.

### Describe the coast's role without claiming a complete coastal solver

Section 02 can connect the observed coastline and modeled bed to wave-front
turning. Section 05 can explain the measured-bed versus fitted-plane
comparison, including what is held constant. Neither passage should imply
that all reflection, diffraction, current interaction or fluid transport is
resolved. In particular, avoid treating the book's collision example as the
physical derivation of our breaking-locus “zipper.”

Keep the governing explanation consistent with finite-depth dispersion in
[MODEL.md](../MODEL.md), rather than relying on a friction-only explanation
for wave slowing.

### Make the tide datum visible; keep other phenomena separately evidenced

The renderer's water level combines MSL above NAVD88 with a tide offset, while
the bed is expressed in the elevation datum. See the water-level update and
datum constants in [bed.js](../../web-three/js/bed.js). The essay should name
both the elevation datum and the tide-offset reference; “zero tide” alone is
ambiguous.

Our [bore work](BORE_2026-09-24.md) concerns the surf-zone whitewater feature.
Do not use the shared word as evidence for an estuarine tidal-bore model.
Similarly, a future local time-lapse experiment could look for slow recurrent
motion, but a Pleasure Point seiche claim would require site observations and
an analysis that separates tides, swell groups and basin response.

## Page-checked quotation candidates

Use printed page numbers, not scan-image indices. The three excerpts below
contain 17 quoted words in total. They are fragments except for the saying.

| Exact excerpt | Source | Proposed placement and purpose |
| --- | --- | --- |
| “The points draw the waves.” | [p. 72](https://archive.org/details/wavesbeachesdyna00basc/page/72/mode/2up) | §02, **The corner the coast turns**. Attribute this as an old sailor's saying reported by Bascom, not a phrase he coined. Follow it with our own explanation of the modeled coast and bed; it is not site validation. |
| “vary one thing at a time” | [p. 33](https://archive.org/details/wavesbeachesdyna00basc/page/33/mode/2up) | Optional in §05, **The simulation**, beside the measured-bed/fitted-plane comparison. Explain the actual controlled comparison and its limits. The source discusses experimental method, not our software. |
| “we must become outdoor wave researchers” | [p. 41](https://archive.org/details/wavesbeachesdyna00basc/page/41/mode/2up) | §07, **The numbers nobody has measured**. Connect to the field-observation agenda and existing archive leads. It motivates measurement; it supplies no measured Pleasure Point peel angle. |

## Editorial plan

1. Start with the p. 72 saying and p. 41 field-research fragment. Reserve p. 33
   for use only if the controlled-comparison passage benefits from it; avoid
   decorating every section with an epigraph.
2. Add short original connecting prose at the placements above. Preserve the
   essay's distinction between measured geometry, modeled physics and authored
   appearance. Keep proposed field measurements in future tense.
3. Attach a page-specific citation at each quotation. Add a full Bascom-only
   bibliography credit in the essay's source area, linked to the borrowed
   edition. Cite the McCoy revision separately only after checking that edition.
4. When the essay edit is requested, check the resulting section transitions,
   source links, quotation typography and rendered layout. Keep the existing
   forcing and validation qualifications visible.

## Applied to the essay, 2026-10-09

The p. 72 and p. 41 quotations now introduce the coast's role and the field
observation agenda, with page-specific links and a full edition credit.
The p. 33 candidate remains reserved.

Section 05 now exposes the existing three bed modes with one parent-owned
clock, fixed drone framing (`aim=0`), and identical input height, period and
tide. The tide experiment holds explicit H0 fixed, avoiding seasonal height
re-derivation as tide moves. Its first-crossing readout and chart share
`sectionProfile`; this readout is not the full model's selected breaking route.
The mode label in the ordinary chart also distinguishes the survey-only bed
from the plane.

The hero caption now describes the actual First Peak card (H0 1.80 m, T 14 s)
instead of the stale January claim. The earlier assertion that no comparisons
had been made now agrees with the essay's account of preliminary observations.
Packet propagation and the forcing corrections in the existing audit remain
separate model work; this update changes no wave-physics equations.

Local verification:

- Full model suite: 255 tests passed, including five bridge tests for origin
  restrictions, identical clock commands, invalid numbers, reload and teardown.
- Site assembled with `scripts/build_site.py --out` into a temporary preview;
  its import and page-reference checks passed. No publication or deployment.
- Browser: all three frame clocks matched after scrub, playback, pause, reset
  and unload/reload. At fixed H0 1.50 m and T 14 s, the sampled crossing moved
  10 m seaward at low water and 12 m shoreward at high water, relative to MSL;
  the displayed crossing depth remained 2.7 m at this sampling resolution.
  These are model outputs, not field measurements.
- Desktop and 390 CSS-pixel phone renders inspected; the phone had no document
  overflow. Keyboard time and tide controls exercised. New controls have
  44-pixel minimum targets and use the essay's existing high-contrast colors;
  the embedded essay chart uses 16-pixel labels.
- Captures: `qa/bascom-2026-10-09/` (ignored development artifacts).
- The essay and this note passed offline citation linkage against `refs.bib`:
  two detected author/year citations, no orphans. This is a linkage check, not
  Crossref metadata verification.

## Applied to the sim, 2026-10-09

The subsequent sim pass wires the audited equivalent-deep-water correction
behind `#deshoal=1` for live and monthly inputs. Authored H0 remains authored;
statistical Hs has not been silently redefined as a set peak. The renderer
reports the observed, converted and drawn heights separately. Explicit H0
survives live-data arrival and permalink writing, and stale live requests
cannot replace a later site/day/size selection.

Finite-depth packet travel remains a separate change: integrate group travel
time consistently with the phase field, preserve the set anchor, and make the
surface, break lifecycle and audio consume the same result. Substituting a
local speed into the current `s/cg` expression is not that integration.

Verification: 260 tests passed, including runtime-helper/Python fixture parity,
all twelve corrected months at every card period, and both forcing arms
through the measured peel-floor checks. The monthly generated module matches
its builder, and the site bundle's import/page-reference checks passed.
Browser: live SC116 Hs 0.91 m at T 15.384616 s converted to H0 0.86 m;
an explicit 0.913 m override survived data arrival and reload. Switching from
live to January restored the First Peak card period of 14 s. Both explicit-
site and omitted-default-site permalinks reloaded correctly. Legacy January
requested 1.245 m; the corrected 14 s input requested 1.190 m. Phone layout at
390 CSS pixels had no document overflow; readout wrapping was visually checked.
Captures: `qa/bascom-2026-10-09/forcing-desktop.jpg` and `forcing-phone.jpg`.
No browser warnings/errors were recorded on the final preview.

## Verification record

- Author, title, publisher and year: verified directly from the scanned title
  and copyright pages. No DOI or ISBN is asserted.
- Quotation wording, attribution and printed pages: visually checked.
- Local author/year-to-BibTeX linkage: checked with science-agent offline after
  writing; this check does not verify publication metadata against Crossref.
