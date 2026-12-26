# TODO

> The plan is `roadmap.toml`: add new work there, not here. This file is the
> lab notebook behind it, newest first, with the measurements that items cite.

## ▶ THE CURL FAN-OUT (2026-09-24 evening) — six tracks + verifier + jury, nothing promoted

Question asked: what does real curl and crashing action at Pleasure Point take?
Answer measured: the heightfield cannot hold a tube (Track D convicted the
white plate as the Z-folded head itself, three layers over 3–6 chords, no
shading fix exists); the site mostly does not make one (Track F: bed ξ₀ crosses
Battjes 0.5 only at First Peak ×1.3; the 08-15 Second Peak footage never opens
a tube, its "crash" is a section shutting — wall ~0.3 s, half-height curtain,
plume forward not up, bore in 0.4–0.7 s). Merged, all default-byte-identical:

- **A** `shared/breaker-profile-glsl.js` — the 2-D overturning family
  (ballistic jet at `plunge(ξ)·c`, Mead & Black roundness, foot-fixed clearing
  after 0.42 s); explorer `experiments/tube-profile.html` (also in the essay
  §06 via `?embed=1`), probe, tests. `BREAKER_PROFILE_2026-09-24.md`.
- **B** `#tube=1` — swept ribbon (`web-three/js/tube.js`), TUBE build define,
  grid handover (S cap 0.3, carved ceiling), seams 0.000 m, cavity 0.64 h_C.
  Rendered with A's profile: plate gone, crest flat-topped, ribbon a small
  flap. `TUBE_MESH_2026-09-24.md`.
- **D** `#facetdebug=1|2|3`, `#underside=0` — diagnosis rig; the plate is the
  fold. `LIP_FACETS_2026-09-24.md`.
- **E** `experiments/surf-game-hack/` — the one-shot counterfactual, 20 min
  build, 17 shortcuts ledgered. Pocket view competitive; nothing responds to
  tide/period/spot. `GAME_HACK_COUNTERFACTUAL_2026-09-24.md`.
- **F** `CURL_TRUTH_2026-09-24.md` — field ratios from the clean clip, 20
  verified refs into `refs.bib`, per-spot barrel table, jury criteria §4.
- **Verifier** `SECTION_GAP_FOAM_2026-09-24.md` — CONFIRMED authority split:
  `pocket` (`model-glsl.js:1586`) and every consumer keyed to it (fold, bend,
  lipFoam, pocket paints) ignore `breakMask`; `brk` = 1 on 100 % of gap
  columns at three spots × three clocks. Section gaps are drawn and folded as
  breaking heads while lip/curtain correctly hang nothing.
- **C** `#crash=1` — plume plumbing, field ratios (plume top level with the
  crest, forward not up), probe, rig; UNFINISHED, mesh draws nothing.
  `CRASH_PLUME_2026-09-24.md`.
- `#riderscale=vis` — the rider is human-scale under 3.2× water; A/B frames
  sent 2026-09-24 evening, Andy's call.

**Second sitting of the jury** (`CURL_JURY_2_2026-09-24.md`, cliff camera
per Track J, 52–56 s): the site test runs and **`#bore=1` passes it** (Field
log-distance 0.15 at set-wave 54 s vs 4.99 default; Domain first) at a
composition cost from the cliff (inner rows carry a second bright band —
Squint ranks it 4th). At Sewers `#sectioncurl=1` turns the slab into a
compact knuckle (Squint 1st, Domain 2nd; `all` Domain 1st). Tube ribbon:
right shape now, reads as a sail at a spot that spills on the card day; keep
opt-in. Every seat's first defect: **whitewater material** (flat white plane +
streak sprites at Sewers; blurred glitter at the cliff; footage is matte lumpy
foam ageing to lace). Field: the face is lit at the crest and dark at the
trough, the **inverse of the footage**.

Open, in order:

- [ ] **Promotion calls (Andy):** `#gapfix=1` (no cost found), `#sectioncurl=1`
      (Sewers knuckle, invisible at the cliff), `#bore=1` (site test, costs
      composition until its extent is fixed). Frames:
      `assets/curl-jury-2-2026-09-24/before-after.jpg`.
- [ ] **Whitewater material** (jury 2 §4.1): matte opaque lumpy white over grey,
      ageing to lace; kill streak sprites and glitter on broken water.
- [ ] **Bore extent** (jury 2 §4.2, I2's next): thick for the head's life
      (7.5 s, 0.5–0.65 H_f), restricted to the live head's line from the cliff;
      knuckle as a narrower brighter bulge; cap 0.05–0.1 H_f below the crest.
- [ ] **Face shading, dark at the top** (jury 2 §4.3): measure footage vs render
      face-luma gradient; the wall top should be the darkest water in frame.
- [ ] **Lip line on the knuckle** (jury 2 §4.4): scalloped bright edge, hooks
      0.3–0.7 s, on the grid not only the ribbon.
- [ ] **Capture K's section shut at its own clocks** (Second Peak card month,
      x ≈ 15, 49.2–50.6 s) beside the event-B sheet; jury 2 did not sample it.
- [ ] **Small follow-ups:** `tube.js` reads `u_xi` not `xiAt(x)` (K); plume
      contact `bpReach` in physical metres, needs `*VIS` (L §item 6); profile
      §6 landing contract `L = (sL, yL)` so the ribbon foot sits on the face
      ~0.5 H_f down; CONTROLS `curl`/`lip`/`onset` rows say default OFF.
- [ ] **Andy's eye on the tube arm** (`#tube=1`, and `#tube=1&classic=1&descent=1`
      per Track B) at the Sewers close camera and `#cam=lookout`; frames in
      `qa/tube-2026-09-24/`. Not a barrel yet: the flap is the profile's
      post-impact clearing to the foot; a thinning roof over the cavity is the
      next profile change (Track A's file, not the mesh).
- [x] **Section-gap fix** landed behind `#gapfix=1` (Track K); promotion is a
      look call (it removes the gap heads' white polygons).
- [x] **Breaker type as a section event** landed behind `#sectioncurl=1` (Track K);
      the spot ξ becomes the shut value and the head takes ≤ 0.42. Promotion
      and the per-spot authored ξ table (Track F §3) are Andy's call.
- [x] **Rider scale**: `riderscale=vis` promoted to default 2026-09-24 evening
      ("not seeing surfer size fix"); `#riderscale=1` is the physical revert.
- [ ] **Which forcing and camera define "the field day"** (Track J): adopt the
      clip's forcing at `cam=cliff` (optionally `#day=fieldday`, `good: false`)
      and retire `tide=0.732` from every rig; decide whether `cam=lookout`
      should keep standing at 38th Ave under presets other than Jack's.
- [ ] **CONTROLS.md stale rows**: `curl`/`lip`/`onset` say "default OFF";
      `main.js` defaults them to 1 (verifier side note).
- [x] **Jury pass done** (`CURL_JURY_2026-09-24.md`, three seats; Stranger
      recused). ~~No arm passes the site test: at Second Peak on the field day
      the four sim arms are pixel-identical and nothing breaks~~ **RIG ERROR,
      corrected by Track J the same evening** (`SECONDPEAK_FIELDDAY_2026-09-24.md`):
      `cam=lookout` is the 38th Ave pose, 478 m from the Second Peak node, and
      the hash was the morning loop's forcing; the model peels at α 40° there.
      Re-run the jury from `cam=cliff` at the clip's forcing (52–56 s). At Sewers `tube+classic` has the
      best shape (Squint 1st, Domain 1st among sims) and the wrong material
      ("dry barrel"); default is a slab (last in two seats); classicdescent
      alone is a "fin" (last or 4th everywhere). Order of work: ~~make Second
      Peak break on the field day~~ (withdrawn) → foam on the ribbon + bore behind the head
      (fix Track C's landing-behind-lip first) → thinning roof in the profile
      → barrel as a section event.
- [x] **Track C plume draws** (I1, `CRASH_DRAW_2026-09-24.md`): the mirrored
      `world` group flips `gl.frontFace`, so view-space billboards were culled;
      `side: DoubleSide`. **The shipped spray had the same cull since 604ea6a**
      (headed and headless alike; every capture that day was spray-less) —
      fixed on main 2b768d3, moves 73–139 px at the Sewers head, 0 elsewhere.
      Plume still sparse round puffs (8–15 bodies), radii ~0.2–0.3 hC over the
      crest; contact now anchored at the drawn lip + `bpReach`.
- [x] **Profile v2** (G, `BREAKER_PROFILE_V2_2026-09-24.md`): roof thins onto its
      underside after impact, cavity closes from the landing side (monotone at
      108 combos); ground-frame launch lands 0.9 hC (Second Peak 0.12, Sewers
      0.75); no bulge at spilling ξ (stated where it belongs). Mesh contract §5
      items 1–6 → Track L.
- [x] **Bore** (I2, `BORE_2026-09-24.md`, `#bore=1`): `boreWedgeAt()` rides the
      crest on the crest's lifecycle clock (the shipped mound fell behind at
      1.7 m/s and died at 3.8 s); band 0.44–0.50 H_f behind the head at the
      field-day cliff rig vs field 0.36–0.69 (default: a 2–6 px line). Next:
      the knuckle as a narrower, brighter bulge over the first 0.5–1 H_f, bore
      cap 0.05–0.1 H_f below the crest behind it.
- [x] **Sections own the crash** (K, `SECTION_CURL_2026-09-24.md`): `#gapfix=1`
      gates `pocket` and `crest` on the section mask (gap heads 12/21/11 → 0
      at Sewers 42/46/50, open-line head unchanged to 1e-3); `#sectioncurl=1`
      makes ξ a station quantity — `xiAt(x) = mix(min(ξ,0.42), max(ξ,0.95),
      sectionShut)` on the leading flank of a pull — and every former `u_xi`
      read takes `plungeAt(x)`, so a shutting section walls → curtains →
      plumes → bores in 1.7 s on the shared clock while the head spills.
      Limits: flank 12–16 m vs the footage's 1–2 H_f (50 m lattice);
      `tube.js` still reads `u_xi` (one-line follow-up).
- [x] **Mesh follows profile v2** (L, `TUBE_V2_2026-09-24.md`): landing seam on
      `bpReach` (landRatio = GPU bpReach/hC to 1e-4), back seam 0.000 m for the
      whole life, face leg on `bpFaceClosure`, receiver plunge-scaled under
      TUBE (via `plungeAt(x)`), carve extent on bpReach; probe_tube repaired.
      52 s Sewers head: a compact hook half the old blade with an open lens
      under the root. Residuals: plume contact takes bpReach in physical metres
      (one-line `*VIS`, I1's block); foot 2–3 m above the profile's y = 0 (§6
      `L = (sL, yL)` contract); `#tube=1` alone still a triangle — judge the
      classic arm only.
- [x] **Ribbon material** (H, `TUBE_LOOK_2026-09-24.md`, `#tubelook`, default
      aerated, `0` = glass): white scalloped lip edge, translucent green root,
      streaked grey-white curtain. From the jury camera a sub-pixel shading
      change; the remaining defect is the sheet's 1.0–1.5 H_f hang (profile).
- [ ] **Track C landing-behind-lip**: at Sewers x=−52 the shared landing is
      drawn 7.8–10 m behind the lip because the fold remaps source z; any bore
      or plume anchored there stands on the crest's back.

## ▶ OPEN AFTER THE 2026-09-24 DEPLOY — product calls and loose ends

Shipped that day: the unmirror (604ea6a), the reef refit with the intertidal
crest (56219d7), regenerated figures and QA galleries, the essay prose pass,
and the og hero (now the unmirrored refit capture). Left open, in order:

- [ ] **Second Peak reef-window feather.** The card reads 32.1° against 41 and
      the line reverses at the up-point stage head above 1.1× the card
      (x −47…−33 m) — the window's feather, REEF_FIT_SIGNED §6 item 3, the
      extent decision that is Andy's. `scripts/score_reef_fit.mjs` is the gate.
- [ ] **Sewers stays deep** (crest 2.76 m): every shallower crest turns its
      0.7–0.9× rungs into lefts; August p75 unreachable by the fit, not the cap.
- [ ] **Sharks' tide band is a one-rung knife-edge** [0, 0]; the floor holds
      only at tide 0.
- [ ] **Fig. 4 caption says 0.50 m RMS about the plane; the essay text says
      0.32 m.** Probably two fit windows (whole grid vs submerged platform);
      say which in both places (`docs/figures/gen_floor.py`, `index.html` §04).
- [ ] **The og hero's lip facets** — bright polygons on the two heads at card
      size (the shipped lip at Sewers from the Drone camera). A renderer
      question, not a capture one; the classic/descent experiments are the
      open thread (`CLASSIC_WAVE_PROGRESS_2026-09-15.md`).
- [ ] **Sun azimuth after the unmirror** — authored in stage space, so it now
      lights from the other side of every preset camera; look call.
- [ ] **`u_camUnder` and the audio zipper still read the CPU twin / authored
      contour** (FIDELITY_AUDIT T7); wiring, not model.
- [ ] **`#deshoal=1` and `#T=`** (FORCING_AUDIT §7): twin and tests ship, flag
      not wired.
- [ ] **Surfline cam focal length** — one capture with the 38th Ave stair head
      in frame turns T6's bracket into a PnP solve and pins observed α.
- [ ] **OFR 2007-1270 data request** still unsent (`docs/drafts/`).
- [ ] The main `mindbendingpixels-www` checkout holds another session's
      uncommitted homepage draft and is behind origin; deploys run from the
      `mindbendingpixels-www-deploy` worktree until that is reconciled.

## ▶ FIDELITY AUDIT (2026-09-23) — seven tracks against the truth data, nothing wired

[Index and cross-track reading](docs/research/FIDELITY_AUDIT_2026-09-23.md).
The physics core is right and invisible (Ks to 0.3 %, Hb 6–12 % under
Komar–Gaughan, γ inside Weggel); the picture is decided by three authored
quantities the data now contradicts:

- **Peel.** The 2026-08-15 Surfline clip peels at Vp 4.7–6.7 m/s, α 55–73°
  (focal-length bracketed; Vp is f-free) while the model closes out on every
  bed at that forcing (α 3.9°, Vp 37 m/s; crest speed agrees to 10 %). The day
  is above `PEEL_FLOOR.secondpeak`'s tide band (+0.36 vs +0.01 m) — the band,
  measured on the model against itself, is too tight by ≥ 0.35 m.
  `SURFLINE_CAM_POSE_2026-09-23.md`.
- **Locus.** Four Sentinel-2 frames retire `#bed=plane` at the apex and
  confirm the reef there (plane fails 9/9 non-lull apex cells); no frame
  supports the down-point reef (38th → Private's seaward of the foam in
  13/16 cells), on NCEI or CUDEM. The Lookout photograph puts the drawn Hs
  line 62–91 m inside the set wave the surfers ride, on every bed; 1.3–1.5×Hs
  lands on it. `SENTINEL2_LOCUS_2026-09-23.md`, `LOOKOUT_LOCUS_RESIDUAL_2026-09-23.md`.
- **Breaker type / face.** Bed ξ₀ 0.11–0.44 (spilling everywhere) vs authored
  ξ plunging at five spots; `u_xi` draws the lip, `iribarrenMeasured` reaches
  nothing. Front face 10–15° physical vs Carini 22–30°, ~1° of phase-map
  budget left. Authored α is met only inside a spot-specific H0 window
  because the line bearing slides 36° → 8° off the wedge.
  `PHYSICS_CORE_AUDIT_2026-09-23.md`.
- **Forcing.** `#day=live` and `#month=` shoal SC116's 15.03 m Hs twice
  (+5 to +10 % at 15–17 s); both field days ran 0.13–0.18 m above predicted
  tide. Day hashes for 08-15 and 09-05 with observed tide are in
  `FORCING_AUDIT_2026-09-23.md` §3; `#deshoal=1` and `#T=` designed, twin +
  tests ship (`scripts/lib/deshoal.mjs`).
- **Bed.** OFR 2007-1270's Fig. 9 swath (110–500 m out) is the first
  sounding-vs-interpolant residual: CUDEM's −0.10 m sheet is 1.1–2.3 m too
  shallow 38th → Shark's; NCEI ~0.8 m too deep at Sewers. The Hook's line
  breaks in 2.78 m of interpolant where the swath reads 5.09 m.
  `OFR_2007_1270_EVIDENCE_2026-09-23.md`. Data request still unsent.
- **Mirror — FIXED 2026-09-24.** Every `#cam=` render was the horizontal
  mirror of the site: (along, up, shore) is left-handed and three.js embedded
  it as a reflection, so the right-hander drawn in stage coordinates showed
  as a left-hander. Now every mesh hangs under a root group with
  `scale.z = −1` and the camera goes through `toWorld`; `#mirror=0` is the
  pixel-identical revert (0 differing pixels vs 590edaa). Land is
  bottom-right at `#cam=lookout` like the photograph and the head peels
  image-left from the cliff like the real cam. Sun now lights from the other
  side (authored in stage space) — look call. Fixtures captured before this
  date are mirror images. `MIRROR_VERIFICATION_2026-09-23.md` §7.
- **Side findings.** Camera submersion and the audio zipper still read the
  synthetic twin / authored contour (FIDELITY_AUDIT T7).

Ranked next actions are in the audit's last section. The first one ran on
2026-09-24 (`PEEL_BAND_FIELD_2026-09-24.md`): the tide band is a correct
statement about the model; the 08-15 closeout is the **reef fit at depth** —
`REEF_CEIL_EL` (−0.5 m NAVD88) caps the wedge crest at 1.6 m below MSL while
the day's waves break in 1.6–2.0 m, so the line lands on the natural bed's
shore-parallel 1.7 m isobath, on-reef 0.00. An intertidal crest (0.6–0.8 m
below MSL, β 45°) reproduces the observed Vp/c/α and keeps the card,
Sentinel-2 and Lookout verdicts, but breaks the ceiling invariant (235–256
wet posts). **Andy allowed the intertidal crest 2026-09-24 and the refit
landed** (`docs/research/REEF_REFIT_2026-09-24.md`; MODEL.md §4.6 "The
intertidal crest"; `#reef=legacy` is the bit-identical revert; scorecard
`scripts/score_reef_fit.mjs`). Field day reproduced at Second Peak (α 41°,
Vp 6.3 m/s); floors drop to 0.46–0.64 m at the down-point spots; Sentinel-2
4 → 3 contradicted. Still open: Second Peak card 32° vs 41 (reef-window
feather at the stage head — the extent decision), Sewers deep by the fit,
Sharks' tide band [0, 0], and Andy's eye on the exposed shelf at MLLW. Two MODEL.md
wording errors were corrected (`e51ff93`: shoaling is the full linear Ks,
not Green's law; the skew map steepens the front by at most 1+s and h(x) is
single-valued).

## ▶ CLASSIC WAVE (2026-09-14/15) — measured improvement, opt-in

`#classic=1` adds a wider hooked lip, longer release, and smooth carrier-phase
convergence. The follow-up reduces median upper-fold reach by 75% and its
nearly flat portion by 91% across 27 matched Sewers samples; vertical curl
extent remains about 1.3 model m. The angular lip is unresolved and the flag
remains off by default. Implementation and documentation are uncommitted.

[Changes, diagnosis, evidence and reproduction](docs/research/CLASSIC_WAVE_PROGRESS_2026-09-15.md).
Next: coherent falling-lip attachment; compare actual mesh chords/normals
against the dense GPU curve; preserve a dark face and thin irregular crest.
The backup video is now restored and both source hashes verified. The
[fresh field-motion pass](docs/research/FIELD_WAVE_MOTION_2026-09-15.md) finds
approximately 16 s recurrence and brackets one local curtain-to-impact-plume
transition at 0.23–0.70 s. Next compare the classic 1.40 s release with its
0.42 s impact clock; these field/model event definitions are not yet aligned.
No field speed or set-cadence validation is claimed.
The [descent/contact experiment](docs/research/LIP_DESCENT_EXPERIMENT_2026-09-15.md)
is now available under `#classic=1&descent=1`: age-driven flight, clearing from
the upper edge after impact, and a shared extended receiver. Three Sewers
station events pass the GPU lifecycle checks; the grid recovery, jagged lip
and exact attachment to the optional roller-raised surface remain open. Keep
the experiment off by default pending ordered visual review.

## ▶ BACKLOG (2026-09-10) — the eikonal travel-time bake, the 2-D form of the reverted Ψ table

`docs/research/EIKONAL_TRAVEL_TIME_2026-09-10.md`. Seen in
`iamtechartist/ocean-simulation` (MIT): |∇T| = 1/c(h) solved once over the
real bed by Godunov fast sweeping, baked to a phase-offset + direction +
exposure texture, read by the wave phase every frame. It is the 2-D
generalisation of MODEL.md §2.4's 1-D Ψ(contourZ) table, and it dies for the
same reason that table died — every `rayPhase()` consumer assumes one φ — so
it is filed behind `NEXT_INVESTMENTS.md` rank 4, as a candidate mechanism for
rank 3. Not scheduled.

### ▶ LIVE VERDICT QUEUE (2026-09-10) — four picture-side flags, all shipped ON, uncommitted

Same day, picture-side, built and captured (Second Peak, card day, `sim=42`,
185/185 tests, shader literals clean, no console errors). Each is ON by
default with its own revert, rows in `docs/CONTROLS.md`:

- `#fft=0` — two JONSWAP FFT wind-sea cascades (`web-three/js/fft-sea.js`,
  211 m and 27.3 m tiles, 128², slope + height, mipmapped) replace the
  four-octave value-noise ripple in both grid stages. **The visible one.**
  Drone outside water goes from a sliding texture to a dispersing sea; the
  cliff far band gains streaky glint. Cost ≈ 0.3–1 ms/frame on the M3 Max,
  fitted by repeating the update N× per frame (headless rAF is 120 Hz
  vsync-quantized; the ANGLE timer query reported 35 ms and is wrong).
  Gain 2.0 on the slope and ×2 on the vertex bump are look calls, not
  measurements; at `chop=0.1` (card) the wind sea may read too crisp for
  a glassy morning. Not read by the zipper, carrier or any foam clock.
- `#fpf=0` — foam noise octaves (`er`, `foamCell`, `ftex`) fade toward their
  mean past ¼–0.6 of their lattice spacing in screen footprint (`octW()`).
  Drone foam edges lose the per-pixel salt; 5% of drone pixels move >8.
- `#path=0` — Beer-Lambert bed-return path is now depth × (1/cos refracted
  sun ray + 1/cos refracted view ray) against the wave-scale normal instead of
  `2·depth·(1 + k·steepF)`. Flat water barely moves (~2.1× depth); the face is
  where the two disagree. <2% of pixels move >8 at every shipped camera.
- `#sheen=0` — wet sand gets Schlick sky reflection (held to 0.55) and a sun
  lobe, glossier in the draining film band. **Barely visible at any shipped
  camera**: Fresnel on a wet film is a few percent unless grazing, and the
  beach is a thin strip under a cliff seen from above. Honest, not
  impressive; a low along-shore camera is where it would show.

Also: `__pointbreak.fftSea` and `__pointbreak.setView(pos, target)` are
exposed for instruments (the beach captures stood at `[60, 8, 130]` looking
at `[-40, 0, 60]`). Captures and diffs in the session scratchpad only; no
figure regenerated. `docs/WEB_THREE_SPEC.md` shading item 1 notes the FFT
default.

## ✔ SHIPPED (2026-09-10) — the "bug" was the structural impact mound; `moundh=0.5` ships

**Live verdict (Andy, cliff, 10-s watch): "better, ship it."** `u_moundH` defaults to 0.5; `#moundh=1` is the pre-fix A/B. `frontw` stays 1.


Elimination at `cam=Cliff`, Second Peak card day, sim 42, 4x head crops: the
nub survives `#lip=0`, `#curtain=0`, `#splash=0`, `#curl=0`, `#crest=0`, and
`#churn` (which boils the face foam around it but not it). It vanishes only
under `#shape=legacy`. So it is `structuralMound = u_H0·(0.62·impactBand +
0.27·boreBand)`: a ridge `frontWidth = 2.8 + 0.9·age` m wide in z, standing
ABOVE the unbroken crest line at the moving front, painted white by the
pocket floor. A real head collapses forward and down and never stands above
its own crest; from a grazing camera a spike that does is an insect.

Two instrument knobs (`#moundh=`, `#frontw=`; defaults are the shipped
constants). Six-cell matrix at the cliff: **height is the knob, width is
not** — `moundh=0.5` alone removes the flag and leaves a soft white peak,
`moundh=0` leaves only the whitewater transition; widening at constant height
just broadens the bump. Cost at the drone (the crash's own camera): `moundh=0.5`
moves 0.03 % of pixels, `moundh=0` 0.04 %, at this sim time — the mound is
height, and the nadir cannot see height. Lookout at 0.5 keeps a peak.

Shipped at 0.5 on the live verdict above (stills alone were not trusted after the `#hump` lesson the same day). `#churn=1` ships
ON independently: the head's texture boils at ~3 Hz instead of translating
rigid; it does nothing to the geometry nub, which is why it was not enough.

## ✔ MEASURED (2026-09-10) — the head's speed on the GPU line is realistic

Before any more shape work on the "bug walking the wave tip" verdict, the
tempo was measured on the SHIPPED shader (not the twin): `curlProbe` pocket
argmax over x every 2 m, shore-normal transects, sim 40–47 s in 0.5 s steps
(session scratchpad `headspeed.mjs`; a rendered frame must pass between
`setSim` and the probe or `u_time` does not move). Second Peak, card day:
x 38 → 66 m and z −92 → −60 m over 7 s — **~4 m/s alongshore, ~6 m/s along
the line.** The JS twin's 49 m/s (φ 7.5°, `surferState`) is the constant-φ
closed form and is wrong by ~8× about the drawn head; another entry for the
CPU/GPU drift ledger (SCALE_AND_BROW §1b). The Hook and Sewers carry two
heads on stage at once, so a single argmax hops between them; each segment
is in the same few-m/s band. Consequence: the insect read is not speed. It
is a rigid texture translating — hence `#churn` below.

## ✗ JUDGED WORSE, STAYS OFF (2026-09-10) — `#hump=`: the breaking head gets a body

**Live verdict (Andy, same day, on the 4x cliff crops): "way worse."** The
goblet — a narrow white column with a forward-flared top — reads worse than
the nub it replaced. Flag stays at 0; the mechanism (height at the head is
what a cliff needs) is not refuted, the shape is. If it is picked up again:
add the hump AFTER choppyPos's FD taps so it is not thrown like a lip, and
make it a wide low pile (legacy-width bell), not a column.


Cliff verdict (Andy, live): "foam still feels like a little bug walking the
wave tip". Diagnosis, measured: every whitewater term at the head (pocket
floor, fresh core, aerated lip) is PAINT and raises nothing, so from a
grazing camera the head projects to a sliver. `#head=0` and `#roller=2` left
the cliff head pixel-identical (the roller's mound sits on the impact band
behind the line, water-coloured, and was judged from the drone). Head size is
the compact pocket bell (σ 7.5·pockS m) on a 400 m stage; the JS twin's peel
speed is 49 m/s at Second Peak (φ 7.5°), an upper bound the GPU line with the
peel floor may undercut.

Built (`shared/model-glsl.js`, after `foamPocket`; `u_hump`, rows in
CONTROLS.md): raise the surface at the head by `0.45 · breakerCeilM/VIS ·
u_hump` (physical metres, VIS-scaled with the wave), shaped as a steep-sided
plateau (`smoothstep(0.12, 0.55, pocket·causalGate)`), textured two-octave,
and force foam to 1 under it. Six iterations, each convicted by the curl
probe (`__pointbreak.curlProbe`, hump 0 vs 1, height and foam along shore-
normal transects every 10 m):

1. linear-in-mask rise read as a smooth cusp and a dark dune → plateau + foam saturation;
2. the lead gate raised an unbroken crest → crossed side only (`breakerCausalGate`);
3. `brkW` gate (section gaps) — no effect on the dune, kept for honesty;
4. `humpLine` (25 m window on the baked line, the fresh core's own gate) — no effect;
5. **the probe found the dune**: x = 110, z₀ = −27, an inner crest AT the
   line with pocket 0.33, brk 0.52, foam 0.60 either way — foam the fragment
   renders as aftermath, not a live head. The head itself at x = 40, z₀ = −90:
   foam 0.95, rise 2.2 m displayed;
6. `humpLive = exp(−age/3.2)`, the fragment's own `liveHead` e-fold → the
   x = 110 rise drops 0.80 → 0.35 m displayed, the head to 1.44 m at `hump=1`.

**Result at `hump=1`**: the head is a white mass with height and a ragged
top; the inner-crest dune is reduced, not gone (the lifecycle says that
station is 2–3 s old, nearly live, while the fragment thins its foam). **Open
look question**: the raised crest's top flares forward because `choppyPos`
throws the hump's steep gradient like a lip — reads as a goblet at `hump=2`.
Candidate fixes if the verdict is "right idea, wrong shape": exclude the
hump from the choppy gradient (add it after the FD taps), or widen the body
(legacy-width bell) so it is a pile, not a column. Not in the JS twin. Judge
at `cam=Cliff`; the drone cannot see it (0.07% of pixels).

## 2026-09-05 — first photographic field capture

- `docs/research/FIELD_CAPTURE_2026-09-05.md` — pre-registration for the trip
  (SC116 and tide written down before the model was run), what the model
  predicts at this tide and height, the fixed-pose video protocol, and which
  Mimo capture modes are usable. Key fact: at the observed tide (+0.316 m MSL,
  verified) every spot is above its `tideBandM`, so `peelFloorH0()` returns
  null everywhere — this is a high-tide falsification day, not the peel-speed
  day the validation plan asks for. Next daylight minus tides inside the
  model's accepted range are listed there; 2026-11-06 is the best candidate.
- `docs/research/assets/pleasure-point-2026-09-05/` — ten-frame benchmark
  fixture with a per-frame camera pose (stage coordinates, altitude, true
  heading, FOV, bearing and range to every canon spot). Stills only: hand-held,
  so nothing here goes to `measure_cam.py`. First photographic reference in the
  repo; also the first **sunny** reference, where `VISUAL_GROUND_TRUTH.md` was
  written entirely from marine-layer stills.
- `docs/research/SCALE_AND_BROW_2026-09-05.md` — measurements off the replayed
  pose, including one **retracted the same day**. (1) RETRACTED: "the drawn wave
  is ~5x too large and ignores its own depth limit" was measured with a probe
  reading model-js `oceanH`, the CPU twin, which uses `growSyn` alone and is not
  depth-limited. `probe_wave_shape.mjs` on the GPU says `H_phys/(gamma*h)` never
  exceeds ~1.05 at Jack's card state — the cap is applied and holds. The
  render/photo size gap is `VIS = 3.2`, the documented viewing exaggeration;
  what the matched pose prices is whether 3.2 is right, which is a look call.
  (1b) REAL: model-js `oceanH` has drifted from the shader — no `growGeo`, and
  `P.H0` where the shader uses `Heff`, i.e. opposite ends of the `u_depthMix`
  mix at every mapped spot, ~1.4x at Jack's card. It places the surfer and
  drives Follow and the audio. Not fixed. (2) The DEM spends 32 m of run on the
  11.7 m cliff (20°), which is why a cliff camera has no near field; `#brow` is
  built, measured and off by default.
- `docs/figures/index.html` §01 — Plates 1 and 2, the stairs and the two
  placards. First photographs in the essay; provenance appended to
  `docs/figures/assets/PROVENANCE.md`.

## 2026-09-01 tranche — index

Research written today, one line each. All headless; nothing here changed a
shipped default.

- `docs/research/PRIVATES_CONTOUR_2026-09-01.md` — why Private's contour fit fails (the contour turns 33–38° at x ≈ 70 m, not noise); 30-variant sweep; `--truncate 0.5` brings it to 1.87 m RMS and leaves the six untouched. Full tables: `docs/research/assets/privates_contour_sweep_2026-09-01.md`.
- `docs/research/BATHY_SOURCES_2026-09-01.md` — bathymetry survey: CSMP 2 m (null at every spot), NOAA CUDEM 1/9" (exists here, corrects the 08-09 note), wide NCEI 1/3" (15 m contour on-grid); datums checked; breaking-depth contour normals rotate 6–20° between grids. §7 (later same day): CUDEM per-tile provenance — no source footprint under any canon spot, surf zone is GMT-surface interpolation, the −0.10 m sheet is that interpolant, no uncertainty raster exists. Figure: `docs/figures/assets/bathy_candidates_2026-09-01.png` (`gen_bathy_candidates.py`).
- `docs/research/BREAK_FIELD_2026-09-01.md` — the break-activation field exported and a continuous break line tested on it: no continuous form keeps a sharp onset; the "second guess" holds. Side findings: `PEEL_FLOOR` off-basis (→ MODEL.md §4.6 re-measured), `h0-low` QA row is n/a.
- `docs/research/CUDEM_BED_2026-09-01.md` — the model run on the CUDEM bed: three of six mapped spots lose their bed, Second Peak reads as a left; stable vs DEM-specific quantities tabulated; verdict "not the shipped bed until a sounding exists under the break".
- `docs/research/VALIDATION_PLAN.md` "Ground truth status 2026-09-01" — what today changed about validation: zero measured surfaces under the surf zone across three public grids; OFR 2007-1270 data confirmed not public (Pubs Warehouse, ScienceBase, CMGDS checked); request draft in `docs/drafts/` (gitignored).
- `data/bathy/candidates/ncei_cudem19/README.md` — CUDEM tile provenance in full: Lim et al. 2023 source hierarchy, spatial-metadata footprints (GeoJSON clip committed), per-spot interpolation gaps 408–651 m, the −0.10 sheet measured on the GeoTIFF.
- `data/model/README.md` — the `--bathy` / `--bed=<tag>` source-selectable builders and instrument.
- `docs/research/REEF_FIT_SIGNED_2026-09-01.md` — the reef fit's unsigned legacy metric vs the signed canonical one: Second Peak's fit is satisfied by a negative slope through `Math.abs`; on-reef reversals are all slew-ramp shoulders; β-only signed refit closes five of six, Second Peak gated on the reef window feather.

## ▶ MEASURED, NOT WIRED (2026-09-01) — the reef fit's two metrics

`docs/research/REEF_FIT_SIGNED_2026-09-01.md`, instrument
`scripts/measure_reef_fit_signed.mjs` (exposes `bed.js` internals through a
load hook; the shipped file and fit are untouched and re-derived bit-for-bit
after every section). Three findings. (1) At Second Peak the shipped legacy
fit is satisfied by a **negative** mean slope (−41.0°; `Math.abs` reports
40.96 against 41, `signViolations: 2` non-blocking): the five-station fit
window straddles the reef window's up-point feather (−57 … 18 m), where the
line hands off from the natural bed to the wedge in a 38 m seaward teleport.
(2) At every β in 3–80° at all six spots, **every on-reef reversal is a slew-
ramp shoulder**; off the ramps the shipped line has zero on-reef reversals
everywhere, so the "no clean/on-reef station reverses" gate is unsatisfiable
as written and needs the ramp exclusion. (3) A β-only signed refit closes
five of six spots within 0.3° (β 38.0 / 40.5 / — / 41.5 / 52.25 / 46.5) with
activation moving ≤ 0.04 m and floors ≤ 0.05 m; Second Peak cannot reach 41°
at any β (max 27.2°) on the shipped window, and can (41.5° at β 49 with zero
ramp stations; 37.5° at β 43 with zero reversals of any kind) when the
window's feathers are moved outside the stage — reef
extent confirmed as the gate, sharpened to the window feather, with amplitude
inert and flank alone not enough. Next, in order: keep the sign in the fit
(O5, fails honestly at Second Peak), fix the reversal gate's domain, decide
the Second Peak window (75 m of reef up-point of the OSM stage), then the
signed refit at the five spots with `--mode=floor` re-run. Nothing rendered.

## ▶ MEASURED, NOT WIRED (2026-09-01) — the model on the CUDEM 1/9" bed

`docs/research/CUDEM_BED_2026-09-01.md`. Both builders now take `--bathy` and
write tagged siblings (`pp_geo_profiles.cudem19.js` etc.); the headless model
runs on any of them with `--bed=<tag>` (`scripts/lib/bed-source.mjs`, a
resolve hook; the shipped default is byte-identical and untouched). On the
finer bed three of six mapped spots lose their bed outright (Sewer Peak misses
the 5 m contour floor at 5.03 m; The Hook and Shark's Cove sit on a flat stored
as exactly −0.10 m and cannot be framed), Second Peak's shipped line reads as a
left at the card state (−0.4°, 44 reversed stations) with no H0 at which a
peel returns, and Private's passes the fit only under `--truncate 0.5` and then
draws a left on 8 % reef coverage. Stable across grids: reef-activation H0
(Jack's 0.616 on both; others within 0.05 m), the flip rungs at Second Peak
and Jack's, the depth at the drawn line, h_b. DEM-specific: contour tangents
(−19° to +23°), breaking-depth contour normals (6–20°), the line's position
(14–100 m), Second Peak's and Sewers' card alpha. Verdict: the finer bed does
not become the shipped bed until the two flats are explained, the reef fit
uses the signed metric, and either surface has a sounding under the break.

## ▶ MEASURED, NOT WIRED (2026-09-01) — reef activation at Sewers / First Peak: honest, and authored

`docs/research/REEF_ACTIVATION_2026-09-01.md`, instrument
`scripts/measure_reef_activation_sensitivity.mjs` (bed.js served with four
constants parameterised in memory; bit-identical to the shipped bake at zero
knobs, `tests/reef-activation-sweep.test.js`). Activation H0 is the depth of the
shallowest wedge cell and nothing else (closed form to 1e-12): crest =
`0.75·h_b(card)`, an authored quantity, not a DEM one — the 0.31–0.93 m
residual does not apply to it. Reef extent, feather and amplitude move
activation by ≤ 0.16 m at First Peak and ≤ 0.09 m elsewhere (Sewers never below
1.15 m across every window variant). The −0.5 m NAVD88 ceiling floors
activation at 0.60–0.73 m at every spot, all above the August p75 (0.585): **no
wedge inside the shipped invariants activates at the August p75 anywhere.**
Sewers needs a 1.11 m shallower crest to reach the August p90, 1.28 m plus a
lifted ceiling for the p75. New external evidence: MOP transects SC109–SC118
(`data/climatology/pp_mop_alongshore.json`) put Sewers' own August p75 at
0.633 m deep-water (1.08× SC116), so the single-transect month table is not
what hides a Sewers summer. Verdict: Sewers, First Peak, Second Peak, The Hook
honest lulls; Jack's and Sharks ceiling-limited (their number is
`REEF_CEIL_EL`'s). One ordering conflict recorded, not resolved: the guide says
down-point needs *more* swell, the crest rule makes up-point need more local
H0. ~~Honesty gap to close: the QA season sheet's `sea-sewers-august` row renders
the 1.62 m clamp under a "0.585 m" caption and does not read the clamp.~~
Closed in the builder the same day: `build_qa_sheets.mjs` reads the capture's
own clamp readback and prints asked and drawn H₀ with the verdict ("floor
applied" / "reef inactive below 1.24 m — n/a as a season"); the HUD clamp
line names the activation too. The published sheet under `qa/published/`
still shows the old caption until it is next rebuilt.

## ✔ 2026-08-26 — anatomy core promoted; transported crash remains next

The judged anti-saucer mechanisms now ship together: curl, aerated lip,
connected curtain, onset causality, and `Sapp = 0.22`. A fresh all-seven-preset
matrix on the source/world coordinate fix removed detached bright head plates
in every mapped drone comparison; Privates remained visually neutral. The old
paths remain available as `#curl=0&lip=0&curtain=0&onset=0&sapp=0.42`.

This does **not** close the section below. `#splash` was re-measured as a tiny
garnish rather than transported impact mass (~0.1 % of drone pixels). It was
nevertheless promoted two days later, in `3f05530` (2026-08-28, "stage causal
curl and foam"): the bend now accelerates into the shared impact clock and
releases into the splash/spray burst, so `u_splash` ships at **1** and
`#splash=0` is the A/B revert (CONTROLS.md has said so since that commit; this
paragraph said "remains off" until 2026-09-01 and was the stale one — see the
reconciliation note below). The next breaker tranche is still an advected
roller/foam state plus curtain-contact deposit, not a bigger height burst.

## ▶ PROTOTYPE, NOT PROMOTED (2026-09-01) — the transported crash, `#roller=`

NEXT_INVESTMENTS §2 slices 1–3, flag-gated, default byte-identical. One shared
function `impactSourceAt(sourceXZ, t)` (model-glsl) seeds two mechanisms from
one source and one clock: an **impact deposit** at the curtain landing (crest
source at `CRASH_PEAK_S` + `CURT_REACH·h_crest`, exactly `CURTAIN_VERT`'s
landing — `CURT_REACH` now lives in the model so both read one constant) and a
**roller** carried with the bore at the lifecycle's own `frontSpeed` along the
propagation ray (down-line component = the ray's along-shore part, not a chosen
speed). Deterministic Lagrangian back-trace from source coordinate and canonical
time; no history, no ping-pong, seek-safe by construction. `crestCeilM` is now a
name for the model's `breakerCeilM` so the crash sizes off the bend's ceiling.
**Bit-identity had to be built, not assumed:** with the roller behind a plain
`if (u_roller > 0.0)` uniform branch the default frame differed from the
pristine tree by 1–3 pixels (1–12 levels) at several cells while two clean
loads of the same tree were byte-identical — attributable to the build, not
noise; restoring `crestCeilM`'s literal body did not remove it, so it is the
compiler contracting differently around the inserted blocks. Every roller
symbol now sits under `#ifdef ROLLER`, defined on the grid material only when
the page boots with `#roller`; the default build compiles the pristine text and
the rig's baseline diff reads byte-identical.

**Measured** (`scripts/measure_crash_transport.mjs`, one tracked crest, Sewers,
x* = −47.2, impact t = 49.10 s; field read off the shipped shader through
`curlProbe` row 3):

    tau (s)   deposit  roller  centre dz (m)  dz/tau (m/s)
    -0.80       0        0          —            —        (crest not yet across)
    -0.20       0        0          —            —        (bend accelerating)
     0.15     1.02     0.80        0.5          3.59
     0.50     0.54     0.98        1.9          3.89
     1.00     0.22     0.72        4.0          3.96
     2.00     0.04     0.39        8.0          3.99
     3.00     0.01     0.21       12.0          4.00
     4.00     0.00     0.08       16.0          4.01
     5.20       0        0          —            —        (dead before the T wrap)

Origin 8.5 m ahead of the bend centre (0.9·ceil = 6.9 m; the argmax-`curl`
proxy reads ~1.6 m seaward of the phase crest), monotone, linear in elapsed
time (rate spread 0.11 m/s over five separations), decays without a jump, and
the next station's event (x = −27, t = 52.4) is its own. Sharks (ξ 0.45) and
Privates (bed-less) read exactly zero field and zero on/off pixels. Re-seeking
the same permalink from a clean page is byte-identical. **Second Peak fires no
event at any station in 40 s: the bend there peaks at 0.12 turns, under the
curtain's 0.30-turn gate, so the curtain never draws and nothing lands** — the
contact proxy agrees with the curtain, which is the one place the geometry
authority is split (curl is a vertex output the model cannot read; contact is
gated on the bend's own ξ→curvature map). **The first cut of that proxy,
`smoothstep(0.25, 0.60, plunge)`, disagreed with the curtain at First Peak**
(ξ 0.85: measured max overturn 0.26–0.34 turns, curtain gate 0–0.07, proxy
0.5 — a deposit under a curtain that barely draws). Recalibrated to the gates
the rig measured at the three sites: `smoothstep(0.48, 0.90, plunge)` — Sewers
0.63–1.0, First Peak ≈ 0.01, Second Peak 0. The rig prints the curtain gate
next to the event so the next disagreement is caught the same way. A second
defect the same First Peak cells caught: with the lifecycle clock wrapped (age
near T) the roller back-trace reached an up-line emitter and handed its live
mass to a pre-break station; the roller now carries the deposit's own
`tauD < ROLLER_END_S` life window.

**Screen coverage is small**: peak on/off diff 0.32 % of the cliff frame,
0.22 % drone, 0.10 % lineup, 0.07 % cover at Sewers (mean change 12–18 levels
inside the diff); First Peak ≤ 0.014 % everywhere, as its near-zero curtain
gate says — the landing zone is already whitewater, so the material floor
changes few pixels. Whether that reads as a crash is the eye's call. **The Cover camera cannot show it at
Sewers**: it aims at the baked line's action *centroid* (−47.2, −161.7), which
lies 65 m shoreward of the line at that x, so the frame holds stations
x ≈ −115…−90 — a section gap (`breakMask` 0) — seen from ~80 m. That is a
pre-existing aim defect, recorded here because it decides which camera can
judge the crash. Frames for the eye: `qa/crash-transport/index.html` (before /
after / after with `splash=0` / |diff|×4, per clock). Judge in sequence; the
numbers above cannot say whether it reads as a crash.

Open: (a) the deposit and roller sit ~10 m ahead of the lifecycle's own `life.y`
front (which starts AT the line), so the existing impact mound and the new
landing are two loci — the note's "two of those as separate phases" question,
now measurable; (b) size 0.16·H₀ mound and the foam coefficients are untuned;
(c) ~~`cam=cover` aim~~ — fixed 2026-09-01, next entry.

## ✔ 2026-09-01 — Cover aims at the set-peak crossing, not the line's mean

The close-up framed the baked line's action **centroid**, which is the MEAN of
the line and on a curved line is not on it (Sewers: 65 m shoreward of the line
at its own x; The Hook: 66 m). Now `bakedCoverAim()` (main.js) aims at the
station where the set-peak crest crosses the DRAWN line — the JS twin of the
sheets' breakpoint marker at `t = SET_ANCHOR_S`: argmax over non-gap stage
stations of `crestNear(θ)·env²·reefWindow`, which is `pocket` sampled on the
line, on the same phase field (`rayPhase` with the bake's `phaseFn`), the same
envelope (`setEnv` on the live `u_setRef`) and the same sections shift as the
shader (`sectionShift`, new model-js export; the bake alone does not carry it).
Still a still camera: the point depends on the bake and the house set clock,
not on sim time. Smoothed by the existing aim lag; `#aim=0` fallback unchanged.
Drone, Cliff, Lineup, POV untouched (they keep the centroid).

**Measured** (`scripts/measure_cover_aim.mjs`, new: head = GPU `pocket` argmax
along the line per clock, projected through THREE's own camera; 16 clocks over
one T from the set peak; 1000×625; twelve baked preset/day cells — Privates has
no bake and keeps the authored fallback by design). Live Cover camera:

    cell              deg→head@45  eye→head@45   head in frame /T   head in middle third /T
                      before after  before after   before  after      before  after
    sewers/card        33.7  18.5    113   20      0%      6%        0%      0%
    sewers/small       23.1   0.5     46   18     19%      6%       13%      6%
    firstpeak/card     30.7   9.7     48   20      0%     38%        0%      0%
    firstpeak/small   110.6   3.2      9   18     75%    100%       31%     19%
    secondpeak/card    21.3   7.4     22   20     19%     63%        0%      6%
    secondpeak/small   18.3   2.5     74   19     69%     19%       38%     13%
    jacks/card         38.4   3.4     17   19      0%     19%        0%     13%
    jacks/small       147.5   1.9     21   18     50%     75%        0%     25%
    thehook/card      153.9  12.8     59   17      0%     88%        0%     13%
    thehook/small     142.5   2.1     60   18     19%     88%       19%     56%
    sharks/card       167.7   1.6     54   18      0%    100%        0%    100%
    sharks/small       79.6   2.5     19   19      0%     50%        0%     50%

At the set peak the head is now in frame in 12 of 12 cells (before: 3 of 12,
none at the card day; five cells had it BEHIND the camera). The middle-third
fraction is bounded by the rig's own geometry, not the aim — the eye sits 16 m
down-point and 8.8 m shoreward, so the head is within the centre third only
inside ~6 m of the aim and a head moving 4–7 m/s spends ≤ 2 clocks there; where
the line runs diagonal (Jack's, Sharks) the camera happens to look along it and
the fraction is high. Read it as "frames a crashing station" vs "frames
nothing". Two things the numbers say and the eye should confirm:
- **Sewers card is the weak cell** even after: the set-peak crossing is at
  x = −83, the exit of the −115…−90 section gap, so the head appears at the aim
  and leaves down-line; nothing approaches through the gap. The crash at the
  aim lands at t ≈ 45.4, 16–20 m from the lens. The centroid's own station
  (x −47, `lineAtCx` in the rig) held the head in frame 31 % of the period
  but 63 m away at the set peak; the brief asked for the head at the set peak.
- The crest top at Sewers projects at ndc y 0.86 — a 2.2 m day's lip 20 m
  away sits near the top of a frame aimed 3.2 m above still water
  (`COVER_AIM_Y_M`, tuned for a ~5 m crest). Not changed here; a height that
  follows the ceiling would be a separate taste call.

The twin agreed with the GPU argmax at t = 45 to within one 2 m station on
every cell. One defect the rig caught on the first after-run: `updateAim` ran
BEFORE the frame's `u_setRef` refresh, so the cover point snapped on a stale
envelope reference and a `speed=0` page never glided off it (60–100 m off at
five cells). The call now runs after the set-anchor block.

Frames for the eye: `qa/cover-aim/{before,after}/<preset>_<day>_t45.0.png` and
`_t46.0.png`, side by side in `qa/cover-aim/after/compare.html`. QA sheet
groups `cover` and `cover-anatomy` (`build_qa_sheets.mjs`) change framing; both
are `pubDrop: true` (local only), so no published row moves. The crash-transport
rig's `sewers-cover` cell will now frame a live station (`stationNearCentre`).

**Second pass (2026-09-01, later) — legibility, still flag-gated, still not
promoted.** The five gates passed on a roller nobody could see, so the second
pass changed what the event is made of, not where or when it happens. The
landing is now one function, `impactLandingAt(x, t)` → (landing z, ceiling,
seconds since landing, strength), and four consumers read it: the **deposit**
(material only, unchanged rule); the **roller**, whose mound is now
`ROLLER_MOUND_FRAC` = 0.35 of the *emitter's* physical ceiling (breaking scale,
not 0.16·H₀) and which gets its own material in `GRID_FRAG` — fine boil advected
WITH the mass at the lifecycle's front speed (the first cut's `er`/`clumps`
textures stood still or drifted seaward, which is why it read as the same lace),
a bright leading-edge rim on the shoreward flank, a denser floor (0.80 vs the
pocket's 0.55) and shading placed after the film mix so it never ages into film;
the **splash-up sheet** (`SPLASHUP_VERT/FRAG`, a strip mesh like the curtain,
built only for a `#roller` boot) — the thrown mass with vertical extent, foot on
`surfacePos` at the landing, height a ballistic in physical metres under G
peaking at `SPLASHUP_FRAC` = 0.70 of the ceiling (life ≈ 1.1 s at Sewers, set by
the height, no duration knob), leaning shoreward onto the roller it becomes; and
the **spray**, which under the flag launches from the same landing line on the
same clock, anchored to the drawn surface (the repair 1b0c80e deferred) — one
source, two materials, resolving open item (a)'s second locus *for the roller
build only*; the shipped spray text is untouched. Spray, sheet and the rider's
surface query take the same build define. Default re-proved byte-identical
against the pristine tree at two clocks in all eight cells (same-tree control
byte-identical); seek-safe; Sharks and Privates still exactly zero.

**Measured**, both arms with the same rig, same stations, same clocks
(`qa/crash-transport/landed/` vs `legible/`, `compare.html` side by side):

    cell              peak coverage      window mask   contrast vs foam   texture ratio
    sewers-cliff      0.319 → 0.661 %    3 → 6 %       −12.1 → −5.2       1.62 → 1.42
    sewers-drone      0.219 → 0.350 %    4 → 7 %       −50.3 → −25.4      0.88 → 0.83
    sewers-lineup     0.103 → 0.596 %    2 → 8 %       −25.4 → −13.8      5.50 → 4.35
    sewers-cover      0.071 → 0.142 %    (landing off-frame — the aim defect; not a read)
    firstpeak-cliff   0.001 → 0.186 %    0 → 2 %       +3.7 → −1.6        4.69 → 2.41
    firstpeak-lineup  0.014 → 0.456 %    0 → 0 %       +8.9 → +4.8        10.0 → 7.97
    firstpeak-drone   0.001 → 0.047 %    0 → 1 %       −6.7 → −0.4        2.16 → 1.73

All five transport gates hold in every cell, unchanged to the metre (origin
7.5/9.5/7.75 m ahead of the bend, 3.9 m/s, spread ≤ 0.14). Coverage doubled
to sextupled; the window mask doubled to quadrupled. The *contrast-vs-foam*
number is negative in both arms and less negative after: the roller's pixels
include its shaded back face and its rim against dark water, and "surrounding
foam" is the ≥140-luma lace, which sits at the tonal ceiling — this instrument
says the roller is a shaded body in a field of flat white, not that it is
dimmer. The texture ratio fell slightly (the boil is finer than the diff-edge
speckle the first cut's mask was mostly made of). **First Peak now shows an
event at all** — 0.19–0.46 % — through the splash-up sheet and the spray
relocation, not through the contact gate (still ≈0.01–0.07 there): worth a look,
because the curtain barely draws at First Peak and a sheet under no curtain may
be wrong. Two instrument notes: the fixed window moved 1–3 px between arms
because the roller's own mound lifted the projected landing point (lesson 11,
caught by the compare sheet's offset column; the rig now places the window off
the gain-0 surface so the next pair is identical by construction); and
`cam=cover` at both sites frames no crashing station, so its rows are not
evidence. Whether any of this reads as a crash is the eye's call — frames in
sequence, `after` and `alone` (`splash=0`) rows, in `compare.html`.

**Third pass (2026-09-02) — default-path attachment and post-break height.**
The spray repair is no longer roller-only. Every particle now takes its full
base position from the shipped `surfacePos()` and adds a ballistic vertical
offset that is zero at launch and landing. Nominal apex height is 6–28% of the
local breaking ceiling (30% at the crash ceiling) and determines airtime through
`v₀ = √(2g·apex)`, replacing the independent H₀·VIS height and random flight
clock. The roller build still relocates the source to `impactLandingAt`, but it
does not own the attachment fix. The default path therefore intentionally
differs from the pristine tree. At the same time,
the carrier no longer loses 68% of its height at the break threshold. Its
authored dissipation closure now retains about 92% / 70% / 50% after 0.25 / 1 /
2 local wavelengths of shoreward travel, with the depth ceiling and swash fade
left in charge of shoaling and final extinction. This closes the two coupled
live defects: the face remains substantial after breaking, and the spray cannot
keep the obsolete datum after the modeled surface moves beneath it.

**Fourth pass (2026-09-02) — cotton-ball representation removed.** The exact
live report URL (`#month=card&h0=1.50`, default Second Peak / Free view) showed
the remaining defect: the corrected trajectories still ended in
`THREE.Points`, and `SPRAY_FRAG` gave every sample the same radial soft-circle
mask. The 0.20 s crash burst stacked those capped bright discs until they read
as one or two opaque white spheres. Spray is now instanced filament geometry in
world metres. Length (3.5–12% of `breakerCeilM`) and width (0.4–1.0%) share the
event's local scale, and each quad aligns to the camera-plane projection of its
instantaneous ballistic velocity. There is no `gl_PointSize`, `gl_PointCoord`
or radial mask left in the pass. Reloading the exact report URL removes both
spheres while keeping attached whitewater and produces no console errors.

## ▶ NEW (2026-08-30, live) — foam terminates on hard straight edges in plan view

Live report from a `cam=drone` frame at `sewers`, pinned `sim=44` and `sim=52`
(`#preset=sewers&cam=drone&h0=2.20&sim=44&speed=0`): whitewater ends on hard
straight edges, including a vertical one at screen x ~ 430 at sim 52. The
wedge SHAPE is not the complaint — a triangle with its apex at the travelling
breakpoint is what a peel looks like from above. The complaint is that its
boundaries are knife edges.

Ruled out this session, both by A/B, so do not re-spend the time:

- **Spray sprites.** `SPRAY_FRAG` rounds every point with
  `smoothstep(0.16, 0.50, r)` and discards outside it. They are soft circles,
  not squares. The speckled patch at the wedge apex is not the spray mesh.
- **Section gaps — partially.** `#gap=0` fills the whitewater in and removes
  much of the patchiness, so gaps own the DISCRETENESS. The hard edges survive
  `#gap=0` and are a separate mechanism.

Not the wave: the same clock from `cam=cliff` renders a clean, plausible point
break. The artifact is specific to the plan view, which is consistent with a
mechanism whose level set is a line in x-z but which is nearly edge-on from a
shore-based camera.

**Prime hypothesis, from this repo's own documentation.** `CONTROLS.md` on
`#wrap` describes exactly this artifact — a clock snap landing on a level set
of `rayPhase`, "a straight hard edge sweeping shoreward". `crestClockS` ramped
the carrier clock to fix it, and the same entry records that **the breakpoint
lifecycle is deliberately excluded** from that ramp, because ramping it
brightened the not-yet-broken side and made foam chase the curl. So the
lifecycle clock still snaps, and in plan view a snap IS a straight line.

Untested, because there is no flag for it: the exclusion is hardcoded, so
checking it needs a code experiment. Treat that exclusion as load-bearing — it
was a considered decision that fixed a real artifact — and find a ramp that
serves the plan view without re-brightening the approaching side, rather than
simply removing it. Measure from `drone` AND `cliff`; a fix that only reads
from one is how this got missed.

### ▶ MEASURED 2026-09-01 — `#birth`: the lifecycle snap is real, and a minority owner

Built, flag-gated, measured from both cameras, **not promoted**. Verdict is
Andy's: sheets at `qa/img/birth/sheet_<rig>_<sim>.png` (gitignored — rebuild
with the three commands at the end).

**What was built.** `#birth=<0..1>` ramps the whitewater *deposit* behind the
zipper head over `birth·Λ` metres instead of ramping the clock (`birthWeight()`
/ `birthAge()` in `shared/model-glsl.js`): until the deposit has developed, a
station shows the previous wave's residual (its age + one along-line period),
so both sides of the T→0 snap evaluate to the same value. Applied to the two
lifecycle consumers that actually snap — the model's metric comet (`cometAge`)
and GRID_FRAG's comet carve (`carveTail`, seaward of the bore front only; the
shoreward branch already reads the previous wave and is continuous). Variants:
`#birthlead` puts a fraction of the ramp ahead of the head (the centred
world-x blend, design B), `#birthrag` jitters the ramp with world noise
(design C). Default is the shipped frame: **0 differing pixels** vs `#birth=0`
in all 8 (rig, clock) frames. Rigs: `scripts/capture_birth_ab.mjs` (own
server, per-frame camera + projected line/head so windows are fixed on the
default arm — lesson 11), `scripts/probe_birth_field.mjs` (model foam/pocket/
brk on a source-frame grid across the head, through `curlProbe`),
`scripts/measure_foam_edge.py`, `scripts/build_birth_sheets.py`.

**Owner bisection first, and the hypothesis is only partly right.** At sewers
drone sim 52 the whitewater block behind the head keeps its hard right edge at
the head under EVERY one-mechanism-off arm: `head=0` (no comet, no carve),
`shape=legacy`, `crest=0`, `lip=0`, `curl=0`, `onset=0`, `wwarea=0`,
`splash=0`, `gap=0`. The source-frame probe says why. Across the head
(x = −27, band-mean model foam over −6..+18 m from the line, 4 m stations):

    arm        -36   -32   -28(head)  -24   -20   -16     max adjacent step
    default   0.79  0.82  0.81       0.47  0.26  0.21     0.34  (at the head)
    A  birth=0.12        0.75  0.63  0.47  0.26  0.21     0.21
    A2 birth=0.25        0.71  0.63  0.47  0.26  0.21     0.21
    B  +lead=0.5         0.82  0.76  0.54  0.26  0.21     0.28
    C  +rag=0.6          0.78  0.71  0.51  0.26  0.21     0.24
    head=0               0.67  0.60  0.40  0.18  0.12     0.22

`brk` is flat (0.57) through the head and `pocket` is smooth (0.54 → 0.07 over
20 m), so the 0.81 → 0.26 drop over 8 m is the SUM of three x-only ramps: the
lifecycle comet snap (0 m — the thing `#birth` ramps), the pocket **lead
gate** `breakerLeadGate` (0.12Λ = 10.8 m ahead) and the residue's own
`crestClockS` ramp (2.4 s ≈ 14 m along the ray, ~18 m in x at this α). Design
A removes exactly the comet's share — the residual 0.21 step equals `head=0`'s
0.22 — and the other two ramps stay. None of these is a snap any more; they
are 10–18 m ramps that the fragment's soft-knee + `smoothstep(0.15, hiEdge)`
threshold then contracts to a ~33 px (10–90 %) step on screen.

**Screen metrics** (`measure_foam_edge.py`; windows fixed on the default arm;
camera identical across arms in every row). Drone, sewers, sim 52: head-step
peak |dL/dx| 8.15 (default) → 8.22 (A) / 7.87 (A2) / 8.35 (B) / 8.25 (C);
10–90 % width 33 px in all arms; boundary-gradient p99 32.6 → 32.4 / 30.9 /
32.5 / 32.7; Hough fraction of boundary on the best shore-normal line 0.01 in
all arms; windowed line-fit residual 5.5 → 5.5 / 5.4 / 5.4 / 5.4 px. Second
Peak drone sim 52: p99 28.8 → 28.5 (A) / **25.4 (A2)**, head step 3.70
unchanged. **Cliff, not-yet-broken side** (fixed region 10–45 m ahead of the
head at the line, mean luma): sewers 44: 127.2 → 126.3 (A) / 125.8 (A2) /
127.3 (B) / 126.8 (C); sewers 52: 145.1 in every arm; Second Peak 44/52:
119.9 / 135.4, movements ≤ 0.3. So no design re-brightens the approaching
side — including B, whose 5.4 m lead is inside noise — and no design moves the
plan-view edge metrics by more than the A2 p99 dip. Visually (sheets), A/A2
soften the head end of the block; the block's other two knife edges are
untouched.

**Where the reported knives actually are** (same frame, x = 650 column):

- The **horizontal** bottom edge of the block (luma 218 → 72 over ~8 px at
  constant screen y) is the **crest of the current wave** — the probe's foam
  edge sits 8–12 m shoreward of argmax(y) at every x behind the head, i.e. it
  is the carrier-clock wrap locus, the `#wrap` mechanism. `#wrap=0` sharpens
  it to ~4 px (211 → 124 → 62), so `crestClockS` IS working; its 14 m ramp
  lands as 8 px because the fragment threshold re-sharpens it and the fold
  compresses the face in plan. A breaking face seen from above is a line —
  whether this one is *too* clean is Andy's call, not a clock defect.
- The **diagonal** upper-left edge is the break line itself (`brk`'s `inside`
  ramp, −6..14 m).
- The **head** edge is the three-ramp superposition above. Note the vertical
  line reported at screen x ≈ 430 was read in a live window of unknown size;
  at 1440 × 900 the head is at x = 770 and the previous head at 968.

**Dead ends, so nobody re-spends them.** (1) Widening `birth` (A2, 22.5 m)
buys the Second Peak p99 dip and nothing else; the head step is the lead gate
and residue, not the comet. (2) `birthlead` (B) is the only knob that would
touch the ahead side and it measured neutral at 0.5 — larger values are the
2026-08-28 chasing-foam defect by construction. (3) `birthrag` (C): ±6.5 m of
jitter on one of three ramps leaves the Hough/window straightness metrics
unchanged. (4) Removing the comet (`head=0`) changes 320–349 k pixels — the
carve grades the whole stripe band — so that is not a fix either. (5) A ramp
on the pocket→whitewater limb was considered and rejected on paper: that limb
has no snap (1 at the head from both sides, lead-gated ahead), so a behind-side
ramp would make the head dimmer than both neighbours.

**If this is picked up:** the remaining plan-view levers are the fragment
threshold's re-sharpening (a model ramp of 14–18 m should not print as 8 px),
the `0.12Λ` lead-gate width (widening it is foam ahead of the head — measure
from the cliff), and whether the crest-face line is a defect at all.

Rebuild: `BIRTH_ARMS=default,birth0,A,A2,B,C node scripts/capture_birth_ab.mjs`
· `python3 scripts/measure_foam_edge.py qa/img/birth --debug`
· `python3 scripts/build_birth_sheets.py qa/img/birth`.

### ▶ MEASURED 2026-09-01 — wrap ramp width (`#wrapw` / `#wrapl`): it softens the knife, it does not straighten it, and the cliff pays

Built, flag-gated, measured from three cameras, **not promoted**. Sheets at
`qa/img/wrapw/sheet_<rig>_<sim>.png` (gitignored — rebuild with the three
commands at the end); the full 96-row table is `qa/img/wrapw/table.md`.

**What was built.** The finding above says the block's horizontal knife is the
carrier-clock wrap locus and `crestClockS`'s 14 m ramp prints as 8 px. The ramp
width was the constant `CREST_WRAP_S` = 2.4 s, clamped to 0.25 T (= 0.25 Λ =
22.5 m at every preset). `#wrapw=<metres>` (nominal at c = Λ/T, the units the
14 m was quoted in) and `#wrapl=<fraction of Λ>` (= that fraction of T in
seconds, so it scales with the site's period) feed `u_wrapS`; the shader still
ramps in seconds, the conversion is `parseWrapWidth`/`wrapWidthSeconds` in
`url-params.js`, re-derived from `state.T` each frame. Off = the shipped
expression (uniform branch). On, the clamp lifts to 0.75 T so 56 m is
reachable. **Identity proof**: `wrapw = 2.4·Λ/T` (14.4 m Sewers, 15.43 m
Second Peak) gives **0 differing pixels vs default in all 12 (rig, clock)
frames**, and the unit test pins `fround(m·T/Λ) == fround(2.4)` for both T.

**Instrument.** `capture_birth_ab.mjs` now records the model's own crest locus
per station (argmax surface height on a shore-normal transect through
`curlProbe`, projected), so `measure_foam_edge.py --crest` measures the
horizontal edge in windows fixed on the DEFAULT arm's crest (lesson 11), not on
the pixels it measures. Behind the head only stations whose crest sits ≥ 5 m
shoreward of the line count — the argmax otherwise flips to the approaching
crest (sewers 52, k −70/−65 and −20..−10). `cb_*` = crest behind the head
(k −70..−20, medians), `ch_*` = crest at the head (k −10..+10); `ahead_L` = the
existing not-yet-broken-side luma (10–45 m ahead of the head at the line).

**Drone, the horizontal knife** (10–90 % width px / peak |dL/dy| / Hough
shore-parallel fraction of the foam boundary in the crest box):

    arm (m)        sewers 44          sewers 52          secondpeak 44      secondpeak 52
    wrap0          6 / 29.6 / 0.35    6 / 29.8 / 0.15    14 / 14.1 / 0.08   16 / 17.3 / 0.07
    default 14.4  10 / 20.3 / 0.33   11 / 17.4 / 0.12     7 / 12.7 / 0.09   13 / 13.1 / 0.08
    w21           16 / 12.1 / 0.31   17 / 14.2 / 0.13    10 / 13.4 / 0.08   38 / 13.1 / 0.07
    w28           17 /  9.9 / 0.29   22 / 11.4 / 0.09    13.5 / 11.2 / 0.08 40 / 13.1 / 0.06
    w42           30 /  5.3 / 0.23   25 / 13.5 / 0.08    27 / 11.0 / 0.09   40 / 13.1 / 0.05
    l50 (45 m)    31 /  5.6 / 0.24   25 / 13.9 / 0.10    27 / 11.0 / 0.08   40 / 13.1 / 0.05
    w56           45 /  3.7 / 0.29   25 / 12.9 / 0.16    30.5 / 11.0 / 0.06 49 / 13.1 / 0.06
    stations n     5                  7                   4                  3

Sewers is the clean reading: the knife widens monotonically (10 → 45 px at
sim 44) and its gradient falls 20 → 3.7. From 28 m up at sim 52 the peak
gradient sits at ~13 because another edge inside the ±40 px window (the
comet/lace texture) now owns the maximum — read the width there, not the
gradient. **The Hough shore-parallel fraction does not fall** (0.33 → 0.23–0.31;
0.12 → 0.08–0.16). That is the result: the ramp is a function of `rayPhase`,
so any width is still a level set of the carrier — a wider ramp is a SOFTER
straight line, not a less straight one. Second Peak sim 52 (n = 3, stations
scattered across the reef corner, gradient pinned at 13.1 in every arm) is not
a reading of the same edge; sim 44 (n = 4) tracks Sewers.

**What it costs, from the cliff.** `ahead_L`, mean luma of the not-yet-broken
side (the 2026-08-28 chasing-foam locus; `#birth` moved it ≤ 0.3):

    arm       sewers 44   sewers 52   secondpeak 44   secondpeak 52
    wrap0      118.5       139.5       115.5           129.6
    default    127.2       145.1       119.9           135.4
    w21        134.2       151.5       121.7           139.8
    w28        141.3       157.9       123.5           145.3
    w42        150.4       166.3       124.6           150.7
    l50        152.1       167.0       124.6           151.4
    w56        156.5       168.2       124.8           152.6

+7 luma at 21 m, +14 at 28 m, +23 at 42 m (Sewers 44). The sheets show what
that is: at 42–56 m the trough ahead of the wave fills with foam texture
(`sheet_sewers_cliff_052.png`, rows w42/w56/l50). The crest step AT the head
does not soften — `ch_w1090`/`ch_grad` from the cliff: Sewers 44 21 px/15.6 in
default, 25–28 px/15.6 through 42 m; Second Peak 7 px/19.3 (44) and 5 px/22.4
(52) identical in every arm. So the trade is not "a softer crest", it is
"foam ahead of the crest" — the same axis `#birthlead` was rejected on, priced
here at 7 levels per 7 m of ramp. The drone sees it too: sewers 52 `ahead_L`
63 → 65 (28 m) → 71 (42) → 82 (56). Lineup: the Sewers head is off-frame at
both clocks (camera sits at the aim point, head behind it) so only whole-frame
diffs are available there (sewers 52: 7.7 k px at 21 m, 109 k at 28, 407 k at
42, 604 k at 56 — the visible sea turns to foam); Second Peak lineup 44 has the
head in frame and its crest step (20 px/5.7) is unchanged in every arm.

**Where this leaves the plan-view knife.** 21 m is the only width that moves
the drone edge (10 → 16 px, gradient 20 → 12) for a cliff cost inside what the
`#wrap` fix itself already spent (default is +9 over `wrap0`; 21 m is +7 more).
Everything wider buys softness at a price the cliff shows plainly, and none of
it changes the edge's straightness. Andy's call; nothing promoted.

Rebuild: `BIRTH_PORT=8251 BIRTH_ARMS=default,wid,w21,w28,w42,w56,l50,wrap0 BIRTH_RIGS=sewers_drone,secondpeak_drone,sewers_cliff,secondpeak_cliff,sewers_lineup,secondpeak_lineup node scripts/capture_birth_ab.mjs qa/img/wrapw`
· `python3 scripts/measure_foam_edge.py qa/img/wrapw --crest --debug`
· `SHEET_CROP=crest SHEET_ARMS=default,wid,w21,w28,w42,w56,l50,wrap0 python3 scripts/build_birth_sheets.py qa/img/wrapw`.

## ▶ NEW (2026-08-25, live) — the crash is missing

Live verdict on the judged stack (below): "we're missing the crash of the
wave." The lip bends over (#curl), the curtain closes the fall (#curtain),
the overturn develops behind the head (#onset) — and then the lip LANDS with
no event. No impact burst, no thrown white mass at the landing line, no
splash-up. The model side already computes an impact channel
(`breakerLifecycleAtX` returns impact gain, consumed by foam paint), so the
gap is the GEOMETRY/MATERIAL of the landing, not the clock: candidates are an
impact-keyed white mass where the curtain's landing edge meets the face
(the curtain already knows its landing point), and/or driving the spray
plume off the same landing line (the spray mesh is currently the loudest
hard edge at low cameras — one fix could serve both). Not started; next
strand for the bundle after the 2026-08-25 saucer session.

## ✔ LIVE SESSION 2026-08-25 — the flying saucer strand, judged

Verdict on the stack `#curl=1&lip=1&curtain=1&look=foam&sapp=0.22&onset=1`:
**"big improvement, no more flying saucers"** (and earlier in the same
session: the lace foam material reads better than the shipped carpet, and
`sapp=0.22` "wave shape lookin better"). The session's chain, each measured
and committed same-day:

- `aee7878` — aer gate follows the bend's own curl (one authority on "has it
  gone over"; the bare glass plate at the head was the two gates disagreeing).
- `b14d50e` — `#sapp=` unbundles the approach strength from `#look=full`;
  0.22 turns the straight deck edge into an arcing lip.
- `990f8c4` — `#onset`: the overturn develops behind the zipper head; the
  detached plate off the end of the whitewater line was the pocket bell
  handing unbroken water the mature fold reach. Split gates (bend/floor act
  from onset, fold reach develops) after the one-window cut measured the
  head block standing back up at 1.414.
- QA break sheet now carries the stack: `cover-curl` group updated,
  `drone-curl` group added (the shot that convicted the saucer).

All four flags stay opt-in. Promotion of the bundle remains gated on the
Privates bed-less reference (decision (b), 2026-08-19 note) — that gate is
unchanged by this session — plus the missing crash above.

Surfaced by the same-day sheet rebuild, NOT caused by it (every change this
session is flag-gated or bit-identical at default, and the failing group runs
the default path): `break-progression/drone/h0-low` (H₀ 0.70 m, Second Peak)
fails its break-event acceptance — foam at the crest 0.05→0.10 against the
threshold, BREAK EVENT NO. A 0.70 m day that never visibly breaks at the
watch station is either honest (below this spot's real break threshold —
then the acceptance row should say n/a, the §4.6 pattern) or the small-day
foam family again. Un-triaged; do not tune anything to make the row pass
before deciding which.

**Triaged 2026-09-01 from the break-activation field, not a tune**
(`docs/research/BREAK_FIELD_2026-09-01.md` §7, `scripts/measure_break_activation.mjs`):
0.70 m is below Second Peak's reef activation threshold on this bed
(1.003 m at T 14, tide 0 — the lowest H₀ at which `H₀Kₛ − γh` reaches zero
anywhere on the synthetic wedge). At 0.70 the excess on the reef peaks at
−0.49 m stage-wide, the shipped line is the inshore bore in 1.5 m of water
with 0% of stage stations on the reef, and the QA watch station lands in the
reef window's feather (envelope 0.05). The acceptance row should read **n/a**
(the §4.6 pattern); the foam-family question does not arise because there is
no reef break to under-paint.

## ▶ PARKED, TOP OF THE LIST (2026-08-22) — the lip is a detached white shelf over open water

Live report, close camera: "floating foam?" — a white sheet hanging in the air
with open water visible underneath it. **Measured, and it is not what the
earlier foam-on-top finding was.** That one was foam with no relief (a colour
mask on flat water). This one is foam on real geometry that has NOTHING BENEATH
IT.

Scan at sewers, cover camera, pocket transects — bins where the surface is
multivalued, counting those whose TOP sample is foam-bright and whose BOTTOM
sample is bare water:

    arm                 overhang bins   foam over bare water   worst gap
    #sgrow=1&amp=1              283                     19        7.56 m
    default                     279                     21        7.67 m

Worst case: a surface at **y = 11.33 m carrying foam 0.90**, with bare water at
**y = 3.77 m, foam 0.00** directly under it at the same screen-z.

Three things are settled and should not be re-litigated:
1. **Not caused by the new flags.** 19 vs 21 occurrences, 7.56 vs 7.67 m —
   identical within noise, present on the DEFAULT path.
2. **Not the spray plume mesh.** These numbers come from `curlProbe`, which
   renders `surfacePos` — the water grid only; spray is not in the probe at
   all. Second independent exoneration of spray in one day.
3. **It is the fold**, and `topPocket` 0.81-0.85 says where: the mesh folds at
   the pocket (intended, that IS the overturn) and the overhanging part carries
   `vFoam` with it, because its SOURCE vertex sits at the break line where foam
   is high.

**The physical error:** a real plunging lip is joined to the face by a falling
CURTAIN, and the space it encloses is the barrel — dark and enclosed. Here the
lip is a detached white shelf over open water. Same defect family as the
"manta" facets: the fold translates a band and never connects it back to the
wave.

Fix directions, most honest first:
1. **Give the overhang a curtain** — geometry joining the thrown lip back down
   to the face. `#curl`'s bend was reaching for this (it preserves arc length,
   so the band keeps thickness) but the bend still does not CLOSE the void.
2. Do not paint foam on a surface with open water under it. Cheap; treats the
   symptom, not the cause.
3. `#look=full` already discards backfaces, which changes what is seen from
   below an overhang. Free A/B, worth running on this specific artifact.

Recommended: (1). It is the same conclusion the slab work kept arriving at —
the geometry is incomplete, not mis-shaded.

**IN PROGRESS (2026-08-24): fix (1) is built, flag-gated `#curtain=1`.** A
strip mesh (`curtainMesh`, `CURTAIN_VERT/FRAG`), both edges evaluations of the
shipped `surfacePos`: tip at the crest source point, landing `0.9·h_crest`
shoreward, quadratic Bézier continuing the bend's tangent between them. Gated
on the bend's own `curl` out, so it requires `#curl=1` — the bundle to judge
live is `#curl=1&lip=1&curtain=1`. Measured so far (sewers, sim 39, x=−20,
curl 0.73): cliff A/B diff 848 px all inside the pocket; the undercut band
under the detached shelf fills with streaked white. Sharks ξ 0.45: 0 diff px
(spilling hangs nothing). Default path: mesh invisible, zero cost. OPEN:
(a) the inside-the-tube (down-line) view is only partially closed — the strip
is one fall-column per alongshore x and the gate narrows it to the strongest
overturn; (b) `CURT_REACH = 0.9·h_crest` is authored, the Mead & Black
vortex-ratio refinement would replace it; (c) needs the live eye before any
promotion talk.

**NEW FINDING (2026-08-24 live, "still a bit raised up"): the head block is
the over-ceiling crest the bend leaves standing.** A flat-topped pale block
rides above the peel at the break head on every #curl arm. Acquitted by
four-arm A/B at one pinned frame (sewers, cliff, sim 39): identical on
`bundle`, `bundle+look=foam`, `curl=1&lip=1`, and `curl=1` BARE — so not the
curtain, not the foam material, not the aer paint. Probed at the head
(curlProbe, per-station crest max vs ceiling):

    x     yMax    ceil    fill   curl@top
    -30   5.73    7.71    0.74   0.01
    -20   8.69    7.67    1.13   0.28   <- the block
    -10   7.53    7.56    1.00   0.17
      0   7.81    7.47    1.05   0.15

The crest at the head genuinely stands 1.13x its depth-limited ceiling (the
open "pocket stations above 1.0" item, seen live), and the bend only reaches
50 deg at the top vertex there — it lowers-as-it-pitches only what its gates
select, and the gates (pocket*bandZ*overGate) leave the very top of the head
mostly unbent. On the DEFAULT arm the old dropMag pulled that band down;
#curl removes the drop (legacyLip = 0) and replaces it with a bend that
under-engages exactly where the drop used to act. The arc's apex plateau
(sin th ~ 1 across 70-110 deg) flattens whatever stands, which is why it
reads as a box. NOT fixed tonight on purpose: the fill>1 question is an open
mapped-site finding ("crestCeilM is a reference height, not a clamp"), and
re-aiming the bend's gates without deciding that first is repair-the-output.
Candidate directions when it is decided: key the bend's reach to the RAW
local crest (dyB against h, not the ceiling) so over-fill earns more bend,
or saturate overGate later than 1.5 at the head. ~~SPEC'D: the head
block is Phase 3 of `docs/PSI_SPEC.md` — deliberately AFTER the shoaling-
wavelength promotion, because its fill numbers are measured against ceilings
and S values that promotion changes. Fixing it first means fixing it twice.~~
**ORDERING DISSOLVED (2026-08-25):** the promotion had already shipped on
2026-08-13 (PSI_SPEC §0 verdict), so this fill table was measured against
current ceilings all along. Phase 3 is unblocked and in progress.

**BUILT (2026-08-25, `#earn=0` reverts): over-fill earns overturn.** The
fill>1 question is DECIDED: `crestCeilM` stays a reference height (the ~1.05
`month=card` norm stays legal, no clamp), but water over the reference AND
breaking may not stand — a floor on the bend's arc angle returns its apex to
the ceiling, `θ_need` from the bend's own map (`sin θ/θ = 0.65/(fill−0.35)`),
gated by `pocket` and the plunge blend (spilling crumbles at ~1/3 return) and
deliberately NOT by `bandZ` — the apex sits off the crest phase line, bandZ
is ~0.35 exactly at the block, and gating by it reproduced the defect
(measured: head row bit-identical until it was removed). Measured after
(curlProbe sweep, 5 sewers + 3 sharks clocks): the pinned head station
sim 39 x=−20 fill **1.132 → 1.011**, earned bend 47° → 92°; sim 54
1.090 → 1.009; sim 42 head 1.049 → 1.006. Every pocket≈0 station
bit-identical (the norm survives). Sharks: one station 1.069 → 1.063, rest
unchanged — spilling character kept. Fold audit (measure_curl, new `--hash`
passthrough): overhangs/faces held; one transect (sim 42 x=−138) has its
11.3 m crest-scoped fold re-binned as 11.96 m stray — the floor moved the
apex the scope window keys on, total folded length conserved. A/B frames at
the pinned defect frame (cliff, sims 39/54, judge bundle): the slab's flat
cap lowers and rounds; a smaller translucent ledge SURVIVES — needs the live
eye before promotion talk, same queue as #curl itself.

**TAIL MEASURED (2026-08-25), the 1.4–1.7× stations:** still real on the
DEFAULT arm at HEAD (2/42 pocket stations >1.2: fill 1.679 at sim 42 x=2,
1.392 at sim 54 x=−19 — `#lamcap` did not clear them). The bend alone takes
the max to 1.137; the floor takes it to **1.079** with p95 1.074 — on the
`#curl` arm the whole distribution now sits inside the calibrated norm band.

**THE SURVIVING LEDGE, DIAGNOSED (2026-08-25):** flat-run probe at the sim 39
head, both arms. Two components, neither a floor defect: (1) the arc's crown —
flat-runs grow 1.1 → 3.4 m exactly where the floor engages (curl 0.51), but a
circular arc of R ≈ 3.1 m IS flat within 0.15 m over ~1.9 m of z; that is
barrel-crown geometry, not a box. (2) the translucent ledge left of the head
is the UNBROKEN SHOULDER (x=+5..+20, fill 1.06–1.07, pocket 0.03–0.21) —
the legal-standing norm the decision protects, and an unbroken swell standing
slightly over the just-broken crest is physically right. The pre-floor box
read came from the head standing 0.9–1.2 m ABOVE its neighbours under a hard
cap; that silhouette step is now 0.36 m. If the live eye still reads a box,
the next knob is the shoulder side (how fill>1 water outside the pocket
reads), not the floor's gates.

## 2026-08-22 — the offset bound was a constant, and the constant was the facet

**Shipped (`#lamcap=0` and `#knee=0` revert, independently).** Live report: a
white faceted slab on the crest from the lineup camera. Refuted first, cheaply:
it is NOT the spray plume mesh (`sprayPoints.visible = false` → pixel-identical
frame), so the TODO's "the spray plume mesh is the loudest hard edge" is a
different artifact from this one and is still open on its own terms.

**Convicted: `choppyPos`' horizontal-offset bound, `min(|off|, 20)`.** A hard
clamp on a displacement field maps every over-limit vertex onto the SAME sphere,
so relative displacement across the neighbourhood collapses to zero and the mesh
draws a plane with a ruler-straight silhouette. The `|off|` histogram decays
monotonically to 247 samples in the 16–18 m bin and then SPIKES to 1135 in
18–20 m, 892 (3.3%) at ≥ 19.5 m, 2 sitting exactly on 20.00. Those vertices
carry mean `pocket` 0.222 against 0.042 for the field at large.

**Two fixes, and only the second one worked. Recorded that way on purpose.**
1. *Soft knee* (`#knee`, now a fraction of the live ceiling). Removes the corner
   and the coincident-vertex population — 892 → 667 at ≥ 19.5 m, zero on the
   bound — and **did not change the frame**. Arms "old clamp" and "knee only"
   are indistinguishable visually and in fold counts (2203 vs 2250). It ships
   because it is a strictly better map, not because it fixed anything.
2. *The ceiling is the wave's* (`#lamcap`). `S = 1` and `|off| = 1/k` are the
   same statement — one dimensionless, one a length; `1/k = Λ/2π` is also the
   Gerstner cusp radius — so the bound is `|off| ≤ S/k`, scale-free, tightening
   on its own as the wavelength shoals. **This is the one that empties the
   frame of the slab.** Sewers, six clocks: fold points −41…−56%, mean `|off|`
   −25…−30%, **crest height bit-identical at all six** (8.28/8.59/9.72/8.71/
   11.60/9.37 m). Sharks (ξ 0.45, spilling): fold points −84…−85%, crest
   unchanged. Crease noise removed where the physics says there is no lip,
   overturn kept where it says there is one, no per-site tuning.

**Why the field ever exceeded the bound — the mechanism, and it is shared with
the trough-crease pathology.** `|off|` is `lam·|grad|` with the TRUE local
gradient, while `lam` was solved from `aEst`, a FLOORED amplitude estimate.
Wherever the real slope outruns `aEst·k` the two disagree and the product runs
away. Unbounded instrument (`setOffUnbound`, JS-only — deliberately no hash
param): raw offsets reach **73.6 m** on a ~5 m crest band, 1073 samples over
20 m.

### ▶ CORRECTED — the first `Sapp` A/B was run on saturated data
The claim "`Sapp` is the driver, the cusp cap is irrelevant" was first measured
on CLAMPED output, where two different S values both exceed the bound and read
identical. That comparison was structurally incapable of finding a difference.
Re-run on the unbounded arm it survives — shipped 1073 over 20 m / max 73.6 /
mean 4.49; `#curl=1` 1036 (−3%) / 70.9 / 4.31; `#look=full` 519 (−52%) / 60.0 /
2.70 — but it should not have been asserted before the instrument existed.

### ▶ STILL OPEN — the slab is not fully gone, and Sapp still owns it
At the pocket S is near its 1.8 cap and k is the deep-ish carrier, so `S/k`
lands at 19–26 m and the new ceiling is close to the old 20 m *there*. The
remaining crest facet is the `Sapp` calibration, measured at −52%, and it
belongs to the **`#look=full` unbundling**: that flag currently welds together
`Sapp` 0.42→0.22, the S cap at 0.98, the backface `discard`, and the whole foam
material + lifecycle hierarchy. Split the geometry half out so `Sapp` can be
judged and defaulted without dragging the foam material with it.

### ▶ NEW: `cam=cover`, the close-up — and the first thing it says

Built 2026-08-22 to answer "are we cover-ready", which no existing camera could
be pointed at: Cliff and Lineup stand off tens of metres to keep a peel in
frame, Drone reads the plan, and none of them puts water close enough to ask
whether the surface is convincing AS WATER. Cover stands 16 m off the aim point
(the travelling breakpoint, so it rides the peel), down-point so the wave comes
toward the lens, SHOREWARD of the crest so it looks back at the advancing face,
eye 2.4 m, fov 28.

**The sign was wrong on the first cut and it is worth remembering why**: parked
seaward, the frame was the BACK of the swell — an unlit dark hump against sky,
no lip, no pocket, and nothing in the numbers would have caught it. A wave's
face is on its shoreward side.

**First read, sewers sim 54 (the tall clock, crest 11.6 m), and it is NOT
cover-ready.** What works: the peak carries volume, there is a translucent
under-lip green, the lip has a defined edge, face and foam separate tonally.
What does not, in the order it hurts:
- **No tonal range.** Sky and water sit at nearly the same value; the whole
  frame is one grey. A cover needs a subject that separates from its ground.
- **No micro-detail at close range.** The surface is glassy-smooth 16 m from
  the lens — `detailH`'s frequencies are tuned for stage-scale viewing and
  carry nothing at this distance. This is the single most specific gap.
- **Whitewater is an airbrushed gradient**, not a material — the same
  foam-on-top finding from earlier today, seen from a distance that makes it
  undeniable.
- **No spray or droplets** anywhere near the lip.
- The curl is a soft smear rather than a crisp lip line.

STILL TO DO: wire a Cover row set into `scripts/build_qa_sheets.mjs` so the
close-up joins the contact sheets. Deliberately NOT done yet — the framing is a
taste call that already needed one correction, so get an eye on the shot before
baking 125 frames through it.

### ▶ Drone is no longer nadir (2026-08-22)
It stood at atan(40/365) = 6.25 deg off straight down, near enough to top-down
that a crest had no silhouette and the shot could only show the PLAN of the
break, never its form. Now 15 deg off nadir (`DRONE_TILT_DEG`), altitude held
so shot scale moves only 1/cos15 = 3.5%. **The QA sets sheet shoots every row
at cam=drone and reports a bright-PIXEL fraction, which is a projection into
this camera — those numbers are not comparable across the change.** Rebuild the
sheet rather than diffing `pix` columns over it.

### ▶ OPEN — the essay's OG hero cannot just be re-shot; sim 42 is no longer a hero clock

Asked to update the essay screenshots for the new drone view. `docs/figures/`'s
inline images are all `cliff_*` and are unaffected; the two in-essay iframes are
LIVE embeds at `cam=drone` and will pick the tilt up on the next deploy with no
regeneration. The one generated drone artifact is the OG social card hero,
`capture_og_hero.mjs` → `assets/og_hero.png` → `gen_og.py` → `og-card.png`.
(The card's coastline/contour vectors are an INDEPENDENT orthographic
projection, not registered to the hero — the hero is a picture-in-picture
panel — so re-shooting it carries no registration risk. Checked before
touching it.)

**Re-shot it, and the result is much worse than the committed card**: no peel
line, a saturated foam mass with hard plate edges filling the frame. **The
camera is NOT the cause.** Controlled test — today's model at the OLD 6.25°
angle — produces the same foam mass, so the tilt is exonerated. The committed
`og_hero.png` dates from **2026-08-10** (38e67ad), twelve days and a dozen model
commits back: `#arm`, `#env`, `#wrap`, `#pitch`, the dropMag re-scope, the foam
size contract, the peel floor, and today's offset bound. The likeliest single
cause is **`#arm`, which by design puts a cresting set on the break line at
exactly the house clocks (sims 36–54)** — the clock that used to frame quiet
water and a clean peel now frames a full set closing out.

**Reverted `og_hero.png` to the committed version** rather than ship a worse
card. What it needs is a NEW hero clock (and possibly a different preset —
First Peak's drone rows in the QA sheet read well) chosen against today's model.
That is a small search plus a taste call, not a regeneration.

Worth noting for its own sake: the saturated white mass in that frame IS the
foam-material problem at stage scale — hard-edged plates, no interior
structure, blown to near-white. The hero shot is an unusually honest instrument
for it.

### ▶ `aEst` — the root fix, built, MEASURED WORSE, and shipped OFF (`#amp=1`)

Concern 2 of the list below, attacked directly. `lam = S/(a*k^2)` is derived
from h = a*cos(kx) and wants the CARRIER's amplitude; choppyPos read it off
abs(h), the instantaneous displacement, which is a different quantity and goes
to zero twice a period. ocean() has always computed the honest number
(`amp = 0.5*Heff*grow*decay*env*shoreFade`) and simply never returned it. It
does now — one out-parameter, free, since ocean() is already evaluated five
times per vertex. Carrier only: no chop, boil, mound or setup lift, which is
the point, because those are the terms that were polluting the estimate.

**It makes things worse as it stands, and the numbers say so.** Bounded, at
sewers t = 36/42/54: fold points 365/531/359 -> **415/563/440 (+6..+23%)**,
folded transects 78/96/74% -> 83/96/87%, crest unchanged. Unbounded, which is
where the mechanism shows: **max |off| 73.4 -> 145.4 m, doubled**, while the
BULK improves (samples over 20 m 455 -> 375, fold points 1091 -> 940). A new
faceted slab appeared in the far field of the lineup frame, which is the same
story in pixels.

So the carrier amplitude repairs the middle of the distribution and blows up
its tail — in the lull and the far field, where amp -> 0 and lam has nothing
left to divide by. **The old 0.30*H0*VIS floor was covering exactly that.**
That floor was never the mechanism; it was the patch. Removing the patch
without removing the need for it is not a fix.

**THE REAL FINDING, and it is the useful one.** With the true 'a', S finally
MEANS what it says — the cusp parameter of h = a*cos(kx). Every S constant in
choppyPos (Sapp 0.42, Sover's 0.15 + 1.30*plunge, the 1.8 clamp, the 0.98/1.0
caps) was tuned against an 'a' that ran ~2x the carrier at crests and near zero
in troughs. Turning the honest amplitude on without re-deriving them is the
documented trap: **fixing a feature's SCALE invalidates every threshold tuned
to it, and accuracy drops.** That is the shape of this result exactly.

NEXT, in order: (1) re-derive the S constants against the honest 'a' — the cusp
is S = 1 by construction now, so they can be reasoned about rather than fitted;
(2) decide what a lull should do, because "S constant while a -> 0" is the
question the floor was answering badly — sharpening should probably fall WITH
the carrier rather than be rescued by a floor; (3) then flip `#amp` and re-run
every measurement in this file against it. The plumbing, the number and the A/B
all stay in the tree in the meantime.

### ▶ The S re-derivation, three passes: the BULK is now better than legacy, the TAIL is invariant

Started from "re-derive the S constants against the honest 'a'". The algebra
predicted a global factor: crestShape peaks at 1 - 0.5/q and is doubled, so
h_peak ~ 1.54-1.73*a at q = 2.2-3.7, meaning the old estimate ran ~1.6x the
carrier at crests and the EFFECTIVE cusp parameter was ~0.62 of the authored S.

**That prediction is falsified.** Swept u_sScale (new JS-only instrument) with
#amp=1: reproducing the shipped fold count needs ~x0.92, not x0.62
(x1.00 -> 563 fold points, x0.85 -> 475, x0.75 -> 419, x0.62 -> 343, against a
shipped 531). A single scalar cannot reproduce legacy because the mis-scaling is
POSITION-DEPENDENT — ~1.6x at crests, floor-dominated everywhere else. And
reproducing legacy is the wrong objective anyway: legacy is the thing that was
wrong. With the honest 'a', S = 1 IS the cusp by construction, so the constants
can be reasoned about instead of fitted. That is the win, and it is real.

**Two principled fixes followed, both under the #amp arm (default path
bit-identical, verified in the frame):**
1. *Sapp's missing gate.* Sover is gated by breaking excess; Sapp never was —
   it is exp(-d/70)*reefWindow, pure geometry, sharpening water by PROXIMITY TO
   THE LINE whether or not it is near breaking. Harmless under a floored
   estimate, fatal under an honest one.
2. *Sharpening proportional to the carrier.* Instead of another floor on 'a',
   make S ∝ a, so lam = (S0*a/aRef)/(a*k^2) = S0/(aRef*k^2) — the singularity
   cancels ALGEBRAICALLY, no floor anywhere, and the gate is exactly 1 at the
   old floor's own reference so the calibration point does not move.

**Measured, sewers t=42, cumulative:**

| arm | bounded foldPts | unbounded foldPts | unbounded over-20 | unbounded MAX |
|---|---|---|---|---|
| legacy            | 531 | 1091 | 455 | 73.4 m |
| #amp alone        | 563 | 940  | 375 | 145.4 m |
| + Sapp gate       | 512 | 838  | 366 | 145.4 m |
| + carrier-∝ gate  | **427** | **679** | **329** | **145.4 m** |

Crest height 9.72 m in every arm. The bulk is now **20% below legacy bounded
and 38% below unbounded** — better than the thing it replaces, on the honest
amplitude, with no floors.

**THE TAIL IS INVARIANT AT 145.4 m ACROSS ALL THREE, AND THAT IS THE FINDING.**
Three successive changes to how S is formed moved the bulk substantially and
did not move the maximum by one decimal. So the outlier does not travel through
S at all — it comes from a path none of these gates touch. Candidates, in
order: the lip THROW (`off.y += throwMag*legacyLip`, added AFTER lam*grad and
scaled by none of this), and kLocalAt going small in deep water, where
lam = S0/(aRef*k^2) is still ~97*S0.

NEXT: decompose `off` per-term through a probe channel and find which one owns
that vertex. Guessing has now been wrong three times in a row here; the next
move is an instrument, not another gate. #amp stays OFF until the tail is
understood — the bulk numbers are encouraging but a single 145 m vertex is a
facet generator all by itself.

### ▶ The 145 m "tail" was ME MIS-READING MY OWN METRIC — and what is actually left

Found the vertex instead of guessing at it (the argmax record, not another
gate). At sewers t=42, #amp=1, unbounded:

    dz 145.4 m · x 0 · 7.3 m SHOREWARD OF THE BREAK LINE · depth 3.67 m
    pocket 0.80 · brk 0.74 · foam 0.86 · y 4.72 m · ceil 7.34 m

**It is at the breaking pocket, in 3.7 m of water.** So "kLocalAt going small in
deep water" is REFUTED — the local wavenumber there is ~0.0698 rad/m, the same
as the deep-water carrier, and depth is nowhere near deep.

Ran it again with the throw and drop disabled (#curl=1 sets legacyLip = 0):
max **145.4 -> 94.0 m** at the same station (x 0, 7.8 m off the line, depth
3.66, pocket 0.776). So the throw owns ~51 m of it and lam*grad owns ~94 m.

**AND HERE IS THE CORRECTION, which matters more than either number.** At a
pocket station S is driven to its 1.8 cap *deliberately* — that is the
over-cusp fold this renderer exists to produce. lam = S/(a*k^2) with S = 1.8,
a ~ 3 m displayed and k ~ 0.0698 gives lam ~ 123, and on an already-steep face
(|grad| ~ 0.5-0.8) that is 60-100 m of raw horizontal displacement BY DESIGN.
The S/k ceiling then turns it into a fold instead of a runaway: 1.8/0.0698 =
25.8 m, min with OFF_MAX_M -> 20 m.

So **"unbounded max" is not a defect metric at pocket stations**, and I spent
three passes treating it as one. The genuine defect metric is the offset where
S is SMALL — troughs, lulls, the far field — which is exactly the population
the two gates fixed: bulk fold points 1091 -> 679 unbounded (-38%) and 531 ->
427 bounded (-20%), crest bit-identical. Those numbers stand; the interpretation
of the invariant maximum was wrong, not the fixes.

**WHAT IS ACTUALLY LEFT, and it is a real one.** throwMag adds ~51 m of
horizontal offset at that station, applied AFTER lam*grad and scaled by NO
wave-derived length — it is
`mix(5.0, 0.72, connectedLook)*pocket*plunge*hM*lipJit*lipTip`, metres of face
height times dimensionless factors, bounded only by the final ceiling. The
TODO already had "throwMag 12-19 m against a 5 m crest band, saturating its own
20 m clamp"; measured here it is 51 m. It has the same defect the offset bound
had before #lamcap — a magnitude with no length of the wave's in it — and it
has the same fix available: scale it by S/k, the cusp length, which this
function now computes anyway. That is the next change, and unlike the last
three it is aimed at something the instrument actually convicted.

**Consequence for #amp:** the reason it was held OFF was the tail, and the tail
turns out to be the intended fold. Its bulk numbers now beat legacy on the
honest amplitude with no floors. It is a LIVE-VERDICT item now rather than a
blocked one — it needs an eye, not another measurement.

### ▶ The throw in the wave's own length: MEASURED NEUTRAL, and the reason is the real finding

Built `#throwlen`: the plunging throw as `THROW_FRAC * pocket * plunge *
lipJit * lipTip * (S/k)` — a dimensionless fraction of the cusp length — instead
of `mix(5.0, 0.72, connectedLook) * pocket * plunge * hM * lipJit * lipTip`,
which is metres of FACE HEIGHT times a magic 5.0. The rationale was that the
new form would "shoal with the wavelength on its own and grow with the overturn
through S", i.e. fix the throw's size-blindness.

**Falsified. Swept H0 0.7 -> 3.0 at the pocket stations, unbounded:**

    H0        0.7    1.0    1.5    2.0    2.5    3.0
    shipped   6.91   8.55  11.79  14.83  16.01  16.03   mean |off|, m
    cusp-len  6.67   8.13  11.14  14.13  15.27  15.31
    ratio    0.965  0.951  0.945  0.953  0.954  0.955

The ratio is FLAT at 0.945-0.965 across the entire range. The new form tracks
the old one to within 5% at every size, so it delivers none of the scaling it
was built for. It is a dimensionally honest refactor and a measurable no-op —
the same shape of result as `#knee`, and it is recorded as such rather than
dressed up. Default OFF.

**WHY IT IS FLAT IS THE FINDING, AND IT IS BIGGER THAN THE THROW.** Look at the
shipped row: 16.01 -> 16.03 from H0 2.5 to 3.0. That is `hM`'s 3.5 m cap
biting, the documented size-blindness. Now look at the new row: 15.27 -> 15.31,
saturating just as hard — because at the pocket **S is pinned at its 1.8 clamp**
whatever the swell is, so `S/k` is very nearly constant too. Both forms
saturate, for different reasons, at the same place.

So the throw is not size-blind because of the length it is measured in. **The
size-scaling of the whole fold-and-throw system dies at `clamp(Sapp + Sover,
0, 1.8)`.** sizeGate already carries the breaking excess into Sover — and then
the 1.8 clamp throws that growth away exactly where the wave is biggest. That
clamp is a mesh guard doing duty as a physical statement, which is the same
confusion `OFF_MAX_M` was making before `#lamcap`, one level up.

NEXT, and this one is aimed by a measurement rather than by a hunch: decide what
S should do above 1.8. It is now a MEANINGFUL number (cusps of overturn), so the
question "how many cusps past vertical may a 3 m day go?" is answerable rather
than arbitrary — and the S/k ceiling means letting it grow no longer risks a
runaway, because the bound grows with it.

### ▶ The size signal, and the THREE clamps in series eating it (`#sgrow`)

Followed the throw result to its cause. The breaking excess H0*Ks/(gamma*h) is a
clean monotone size signal — measured at sewers pocket stations, mean excess
**0.43 / 0.95 / 1.62 / 1.94** across H0 0.7 / 1.5 / 2.5 / 3.0, a 4.5x range.
It was being discarded twice before reaching a pixel: `sizeGate` clamps it at
1.5 (measured saturating 1.487 -> 1.500 from H0 2.5 to 3.0) and `S` clamps the
sum at 1.8. THAT is why the lip throw saturates in both forms and why measuring
it in the wave's own length changed nothing — the length was never the problem.

`#sgrow` opens both: sizeGate to 3.0, and the S cap to
`1.8 + 0.8*max(excess - 1, 0)` under a hard mesh backstop S_CAP_HARD = 3.2.
**The card day sits at excess 0.95**, so growth keyed to (excess - 1) is exactly
zero there — the calibration day is unchanged BY CONSTRUCTION rather than by
tuning, and so is everything below the breaking limit.

**Measured BOUNDED, i.e. in real shipping geometry, at pocket stations:**

    H0            0.7     1.5     2.5     3.0      mean |off|, m
    #sgrow=0     5.26    7.51    9.29    9.37
    #sgrow=1     5.26    7.51    9.75   10.46
                 same    SAME    +5%     +12%

Crest height identical in both arms at every size (3.13 / 7.84 / 11.91 /
13.32 m). Saturation is broken where it was worst: the OFF arm moves only
9.29 -> 9.37 (+0.9%) from H0 2.5 to 3.0, the ON arm 9.75 -> 10.46 (+7.3%).

**AND THE THIRD CLAMP IS NOW THE BINDING ONE.** maxOff reads exactly 20.0 in
BOTH arms at H0 >= 2.5: `OFF_MAX_M`. The chain is
`sizeGate 1.5 -> S 1.8 -> min(OFF_MAX_M, S/k)`, and having opened the first two
the size signal now dies at the third. Under `#lamcap` the physical bound is
S/k, which grows with S — at H0 3.0 that is 2.55/0.0698 = 36.5 m — so the 20 m
constant is once again a world-space number with no wave in it, exactly the
thing #lamcap was built to remove, still sitting in the `min`.

That last step is NOT taken here, deliberately: OFF_MAX_M is the mesh backstop,
and letting a 36 m overhang through is the one change in this chain with real
mesh-integrity risk. It wants a live look before it wants a commit.

### ▶ CONCERNS WE WILL COME BACK TO — read this before touching the bound again

Written down while it is fresh, because every one of these is a plausible
reason to reopen this path, and none of them is a defect today.

1. **The ceiling still contains a constant.** It is `min(OFF_MAX_M, S/k)`, and
   `OFF_MAX_M` is still 20 m of world space with no wave in it. At the pocket
   `S/k` lands at 19–26 m, so the constant IS binding part of the time — the
   `min` is not decoration. Decide deliberately whether 20 is a mesh backstop
   worth keeping (it bounds the damage when `S/k` is itself wrong) or a vestige
   that should go now that a derived length exists. Do not let it rot into
   "that's just how it is".
2. **`aEst` is the generator and is untouched.** We bounded the symptom in a
   more honest currency. The defect is still that `lam = S/(aEst·k²)` solves
   against a FLOORED estimate of amplitude while multiplying the TRUE gradient.
   A real local-amplitude estimate (envelope over a wavelength, or carrying `a`
   out of `ocean()` rather than re-estimating it from `|h|`) would retire this
   whole family — bound, knee, creases and slab together. That is the real fix
   and this is not it.
3. **Sharks lost 84–85% of its folds and NOBODY HAS LOOKED AT IT.** The Sharks
   evidence is numerical only: the screenshot taken there framed open water
   with no breaking wave in it, so the spilling case has **no visual
   confirmation**. ξ 0.45 also sits right on Battjes' 0.5 spilling/plunging
   line, so "a spilling wave should not overturn" is an argument, not a
   measurement. If a later call says Sharks should show *some* overturn, this
   bound is the first suspect.
4. **`#knee` is nearly redundant now.** With `#lamcap` on, knee-on vs knee-off
   is 1280 vs 1287 fold points — inside noise. It ships because it is a
   strictly better map (monotone, C1, no coincident vertices), but two flags
   for one effect is debt. If it never earns its keep in a live verdict,
   retire it rather than carrying it.
5. **NONE OF THIS HAS BEEN GRADED IN MOTION.** Every number and every frame
   here is `speed=0` at pinned clocks. That is MEASUREMENT LESSONS 1 pointed
   straight at this entry: a still cannot support a claim about motion, and
   "the facet is gone" is a claim about what the eye catches while the lip
   travels. The fold count could be halved and the remainder could still
   scintillate frame to frame. This needs the live pass before it is believed.
6. **The residual slab is `Sapp`'s and the unbundling is still owed.** See the
   STILL OPEN note above. Until `#look=full` is split, the only way to get the
   good geometry is to also take the foam material, which measured visibly
   blotchier in the same capture.
7. **The foam-floating-on-top finding is independent of all of this and is
   still open** (2026-08-22, same session): only one whitewater term reaches
   `h`, gated to a 9–16 m band at the bore front, so the inner shelf is a
   colour mask on flat water — relief RMS collapses 0.95 m → 0.175 m in one
   20 m step and stays at 0.079–0.136 m for 200 m while foam holds 0.51–0.63.
   Nothing in this bound work touches it.

### ▶ Rig note, cost two wrong readings
`__pointbreak` probes read `u_time`/uniform state that only the render loop
writes, and rAF is parked whenever the preview pane is occluded. A probe run
straight after `location.reload()` returns CONSTRUCTION defaults (H₀ 1.5, T 14,
`breakMix` 0) and `setSim()` silently returns the same clock every time. Force a
paint first, assert `u_time`/`u_breakMix` before trusting a run, and drive
`u_time` directly for multi-clock sweeps.

## 2026-08-19 — the foam field's size contract, and two things it did NOT fix

**Shipped (`#lipn=0` reverts).** The QA contact sheet's seasons rows caught
Sewers `month=august` (H₀ 0.585 m) rendering MORE whitewater than
`month=october` (H₀ 0.801 m) — foam 0.929 vs 0.385, pix 11.8% vs 4.1% — while
the wave itself was correctly small (aim-station crest 1.3 m vs January's
5.0 m). Convicted: **two foam terms sat outside the SIZE_AUDIT calibration
contract**, the model's `lipFoam` (documented "xi-owned", which is a claim
about ξ and not a substitute for size) and GRID_FRAG's pocket foam floor (a
RELATIVE claim — "never dimmer than its own trailing bore" — written as the
ABSOLUTE constant `0.72`). Both convert `pocket` straight to white, and at the
break line the pocket Gaussian is 1 so even `pockS` drops out. As H₀ falls,
every other term is attenuated toward the 0.55 clamp and foam's COMPOSITION
shifts onto terms that do not know how big the wave is. The factor is now
named once as `foamSizeAt()` in `shared/model-glsl.js` and reaches all three
routes. It is exactly 1.0 at the 1.5 m card day, so the card look is unchanged
by construction; January measured **identical to 3 dp** at all seven sites
(`foamMax`, crest, α, ceil), with only stage-mean foam moving ≤ 0.007.

**The lead was refuted, and the check is worth keeping.** This is NOT the
documented 2026-08-16 `month`/peel-collapse class. Stage α at Sewers is
6.2°/3.3°/3.5° for jan/oct/aug — flat, not collapsing — and an H₀ sweep
0.40→1.60 m in 0.05 steps found **no threshold at Sewers at all**: α moves
smoothly 12.3° → 2.9° → 9.1° and the whole-stage-in-phase state recurs at
H₀ 0.50–0.60, 0.90–1.10 and 1.55–1.60 as well.

### ▶ NOT FIXED 1 — Sewers is closed out at EVERY H₀ (blocks the sheet row)
Sewers' stage-median α sits at **3–9° against a 38° target** across the whole
sweep, so its break line is very nearly a crest line and the entire ~280 m
stage can go in phase at once: `crestNear > 0.5` at **43 of 64** stations at
the August peak clock against **3 of 64** at October. Sampled over 16 clocks
spanning one set beat, all three months saturate to foam ≈ 0.90–0.93 on their
closeout clocks — **including January** — and differ only in WHERE those
clocks fall. So the sheet's single pinned column is aliasing (MEASUREMENT
LESSONS 1: a still cannot support a claim about motion), and the beat-averaged
read is monotone after the fix (foamMax 0.444/0.335/0.330 for jan/oct/aug,
stage-mean 0.223/0.162/0.161) where before it was not (0.447/0.355/**0.346**,
stage-mean 0.228/0.180/**0.182** — inverted). **The pinned-clock inversion in
the sheet is therefore still there**, and it will stay until α at Sewers is
fixed. Tuning foam to hide it would be repair-the-output (LESSON 8).

### ▶ NOT FIXED 2 — First Peak flips branch between H₀ 1.25 and 1.26 m
Found while running the requested control sweep, and it is worse than the
Sewers case because it is a knife edge: α **1.4° → 12.1° → 30.1° → 43.7°** and
stage-max crest **2.93 → 5.13 m** across a **0.01 m** change in swell height.
`month=january` sets H₀ = 1.245 m, which lands **0.015 m on the collapsed
side** — which is why the QA sheet's First Peak row reads "α 50° target · 0° at
x0 · 1° stage". Second Peak has the same flip between 1.00 and 1.10 m (α 3.3°
→ 21.6°, target reached only above ~1.4), so `month=october`/`august` render it
collapsed too. With the TODO's existing Sharks ≈ 0.85 m and Jack's ≈ 0.90 m
notes, that is **five of six mapped spots with a spot-specific low-H₀ branch
flip** — one family, not four incidents. Worth one investigation, not four.

### Also made explicit, not fixed
`foamSizeAt`'s clamp means whitewater stops responding to swell height below
H₀·shelter = 0.825 m and above 2.4 m, while the `h0` control spans 0.4–3.0 m
and the SC116 summer months sit at 0.585–0.80 m. The clamp stays (a tiny day
must still show whitewater); the HUD swell row now says `foam size ×0.55 floor`
/ `×1.6 ceiling` when it binds, so the size-blind regime is no longer silent.

## Now / Next (2026-08-16)

The distilled open state. Everything below this section is the lab notebook,
kept in full as the record; blockers are marked here.

## ✔ RETIRED 2026-09-02 (was ⚠ OPEN 2026-08-19) — the bend line has no reference on a bed-less stage

**Retired by the mapped bed, 2026-09-02.** Privates runs on the truncated-contour
bed (`--truncate 0.5`, 1.87 m RMS, window [−189.7, 60] m; merge `4465154`), so no
shipped preset is bed-less and the class this entry describes has no instance:
`crestCeilM` at Privates reads 1.41–1.58 m of water under the line at the card
(stage max 2.86 m), the set-peak pocket fill is 0.94 / **1.17** / 1.25 (min /
median / max over 16 pocket stations) — at the top of the mapped family's
0.99–1.07, not the 2.2× of the degenerate denominator — and `#curl`'s bend
radius there is now keyed to a depth. Option (b) below is what happened, by
measurement rather than invention. Still true and recorded in MODEL.md §4.6
"Privates": the reef fit does not converge there (7.6° against 31°) and its
wedge activates at 0.721 m, above the 0.70 m card, so the peel is the DEM
platform's and `PEEL_FLOOR.privates` stays null with that reason. The mechanism
note below stands for any future preset that fails closed;
`tests/depth-model.test.js` still pins it. Text below unchanged.

Closed for now as **instrument + documentation**, with one real residue left
deliberately unfixed. The QA sheet's "Privates draws 5.20 m against a 2.34 m
depth ceiling, 2.2× over" was an artifact: with `u_depthMix = 0` the seabed
sampler is `bed.js`'s 1×1 stand-in, `bedElevM` returns the RGBA8 quantization
floor (−30 m NAVD88), `modelDepthM` is a flat 30.905 m, `γh` never binds, and
`crestCeilM` is `1.878·H₀` — while the crest above it comes from `growSyn`,
which has no depth in it. Privates' set-peak crest (5.32 m) is in family with
all six mapped sites on the same January day (4.99–5.32 m). Done: the probe
now returns `ceil: null` / `bedBacked: false` there and every reader carries
the `n/a` through; `MEASUREMENT_LESSONS 13`; `MODEL.md` §2.2; a pinned
invariant in `tests/depth-model.test.js`.

**Still open, needs a decision, not a measurement.** `dropMag`'s bend line
(`0.35·crestCeilM`) and `#curl`'s (`0.35·hCrest`, plus `sigZ`) are *ungated*
and therefore key to that degenerate reference on any bed-less site.

- `#drop` is exactly inert at Privates today (ξ 0.35 → `plunge` = 0; both arms
  bit-identical over 576 station-reads). That is luck of the bank, and the new
  test fails the build if a `geoSpot: null` preset ever ships with ξ ≥ 0.45.
- `#curl` is **not** inert — 133 differing station fields at Privates — so if
  it is ever promoted from opt-in to default, its barrel radius and curtain
  width at Privates are set by `1.878·H₀`. **Judge that before flipping
  `#curl` on**, not after.

The reason nothing was changed in the geometry: there is no measured bed at
Privates, so any replacement reference is unvalidatable taste, and repairing an
output that no instrument can check is MEASUREMENT_LESSONS 8 with the sign
flipped. The two candidate answers when it does need deciding are (a) gate the
bend line on `u_depthMix` and fall back to a reference derived from the same
synthetic amplitude the crest is drawn from, or (b) give Privates a synthetic
*bed* rather than only a synthetic stage, which would make its ceiling real and
retire the whole class. (b) is the honest one and much the larger job.

Related, unchanged and still open from the 2026-08-18 sweep: "2/56 pocket
stations 1.4–1.7× over the ceiling" below. That is a **mapped**-site question
and this note does not touch it — but note the wider frame the seven-site run
gives it: at `month=card` the median pocket fill is 0.985–1.074 across all six
mapped sites, with 14–28 of 34–46 pocket stations above 1.0 at every one of
them. `crestCeilM` is a reference height, not a clamp, and "every mapped site
is at or below its ceiling" was never true.

## ✔ RESOLVED (2026-08-20) — Andy took option (b): the peel floor

The product call below was made: **clamp `#month=` to the healthy side of each
spot's measured branch-flip threshold, and publish the cost.** Shipped as
`shared/params.js` `PEEL_FLOOR` + `setDerivedH0()` in main.js (one owner per
§4.5), A/B revert `#clamp=0`, HUD disclosure whenever it binds, tradeoff written
up as **MODEL.md §4.6 "The peel floor: when the demo and the simulation
disagree"** and referenced from the README product definition. Pinned by
`tests/peel-floor.test.js` (8 tests); suite 74 → 82, all green.

**Re-measured 2026-09-01 — the table below is stale on the current bake.**
`docs/research/BREAK_FIELD_2026-09-01.md` §4 found the 08-20 floors off-basis
on an axis their basis did not record: commit `09c7f4a` (finite-depth group
velocity in K_s and the reef fit's h_b) moved every branch threshold one to
two 0.01 m rungs, and the signed crest-relative α made the collapsed inshore
branch read *negative*, so on today's bake the shipped 1.61 m Sewers floor
drew −8.3° at all twelve months — the state the clamp exists to prevent — and
the tests passed because they compared the table to constants from the same
sweep. The floors were re-measured with
`scripts/measure_break_activation.mjs --mode=floor` under a criterion that is
defined on the peel, not the branch id (α ≥ 10°, authored handedness, majority
of stations on the reef footprint, holding at every rung up to the card):
Sewers 1.61 → 1.62, First Peak 1.26 → 1.38, Second Peak 1.08 → 1.11, Jack's
0.85 → 0.78, The Hook 1.05 → 1.09, Sharks 0.81 unchanged; 48 of 72 month
states move, card and `#day=` states do not. Each `PEEL_FLOOR` row now carries
a `bakeDigest` and `PEEL_FLOOR_BASIS` the date, commit, tide, period rule, γ,
step and criterion, so the next bed/dispersion/reef-fit/α-metric change fails
the suite instead of inheriting a floor from a model that no longer exists.
Full table and the two things the floor still does not do (the tide axis;
Sewers and First Peak seasonality): **MODEL.md §4.6 "The floor depends on the
model version (re-measured 2026-09-01)"**. The numbers below are kept as the
08-20 record.

**Measured** (`scripts/audit_shipped_states.mjs`, 114 states, 108 baking, each
booted from a fresh document; both arms in one build via `--extra=clamp=0`):

* collapsed (stage-median α < 10°) **64 → 12**; months **52 → 0**;
  days **12 → 12 bit-identical**; **zero states regressed**
* card states **0 of 7 differ, max |Δ| 0.000000** over H₀/T/tide/α/pinned/z/gap

**Two corrections the implementation forced, both measured:**

1. **The flip is not always the floor.** Second Peak's tabulated 1.02→1.03 flip
   moves α 2.6 → 3.7 — a branch change between two closeouts against a 41°
   target — so clamping to it cost two thirds of that spot's seasonal range and
   bought no peel. Its peel returns at **1.07→1.08** (α 9.1 → 14.4), measured on
   the same ladder, hysteresis-free over 21 paired steps. That is its floor.
2. **The floor carries its basis (tide 0, card T) and declines outside it.** The
   first build applied it to `#day=` too and made things WORSE: `#day=small`
   (T 9, tide +0.35) clamped up took Sewers from α **12.8 → 3.9** and The Hook
   from **10.4 → 5.9**. The threshold is a surface in (H₀, T, tide) and the
   ladder is one slice through it — MEASUREMENT_LESSONS 13. Days now pass
   through untouched, and there is an independent reason to leave them there: a
   day declares its own height as part of its identity ("small summer
   windswell" at 1.9 m is not small), where a month declares a distribution and
   p75 is already a stated editorial pick from it.

**Seasonal cost, per spot** (12 months, requested span 0.660 m):

| spot | floor | clamped | drawn H₀ | range kept | α before → after |
|---|---|---|---|---|---|
| Sewers | 1.61 | **12/12** | 1.610 only | **0%** | 3.0–6.2 → 35.0 |
| First Peak | 1.26 | **12/12** | 1.260 only | **0%** | 1.0–3.6 → 12.1 |
| Second Peak | 1.08 | 9/12 | 1.080–1.245 | 25% | 3.1–33.5 → 14.4–33.5 |
| The Hook | 1.05 | 9/12 | 1.050–1.245 | 30% | 4.7–34.9 → 17.1–34.9 |
| Jack's | 0.85 | 6/12 | 0.850–1.245 | 60% | 2.7–33.2 → 21.3–33.2 |
| Sharks | 0.81 | 6/12 | 0.810–1.245 | 66% | 6.7–26.3 → 16.4–26.3 |
| Privates | — no bed (then; mapped 2026-09-02, still no floor: card 0.70 m < activation 0.721 m, MODEL.md §4.6 "Privates") | 0/12 | 0.585–1.245 | 100% | n/a |

**Sewers and First Peak lose the season outright** — twelve months on one
height, so `#month=` varies nothing there. Stated, not hidden; the HUD names
both numbers on every clamped state.

**STILL OPEN, not fixed here:** the twelve `#day=` collapses (Sewers
modelcard/pulse/stormy, First Peak small/pulse/stormy, Second Peak small/pulse,
Jack's small, The Hook pulse/big, Sharks big). All pre-existing, all off the
floor's measured basis, all bit-identical to before. Closing them needs the
threshold measured as a surface in (H₀, T, tide) rather than a ladder, which is
36 sweeps, or the root fix in 1c'-d's NEXT list. First Peak is also only *just*
healthy after the clamp — 12.1° against a 50° target is above the collapse line
and is still not the wave the card draws.

## ⚠ SHIPPED-IMPACT — the original product call (2026-08-19, now resolved above)

**`#month=` and `#day=` draw a collapsed peel in 56% of their reachable
states** (64 of 114 baked states: stage-median α < 10° against 36–50°
targets). Sewers is worst — all twelve months plus 3 of 6 condition days.
`#preset=firstpeak&month=january` lands 0.015 m below First Peak's flip
threshold and draws α **1.0°** against a 50° target. **Every bare-URL card
state is healthy** (36.4/38, 51.4/50, 35.9/41, 32.9/37, 37.0/41, 26.3/36),
which is exactly why the QA sheets never caught it — they sample the peak
column, not α.
Root cause characterised and the obvious fix FALSIFIED (see 1c'-d below):
the onset bookkeeping splits one break into two branches when the breaking
criterion grazes zero at 0.1–0.7% of its own scale, on a bed whose own
elevation residual is 0.31–0.93 m. A merge threshold relocates the
knife-edge rather than removing it — measured, flip count ROSE.
**The call is Andy's, and it is a product call, not a tuning one:**
(a) accept that `month`/`day` are exploratory and say so in the HUD;
(b) restrict them to the H₀ side of each spot's measured threshold
(thresholds are tabulated in 1c'-d, hysteresis-free so a clamp is stable);
(c) treat "which branch is the surfable one" as AUTHORSHIP per §4.5 and
declare it per spot, which is the only route that survives the falsified
selection work; or (d) leave as is and fix nothing.
No shipped behaviour was changed pending that call — 0 of 114 states differ,
max |Δα| 0.000000000°.

**ANSWERED 2026-08-20: (b), with the cost published. See the resolved block
above and MODEL.md §4.6.**

## ▶ LIVE VERDICT QUEUE (2026-08-18) — nine flags waiting on Andy's eye

Nothing below has been judged live. Every one is instrumented, tested and
A/B-revertible; what none of the instruments can decide is whether it LOOKS
right. Defaults chosen per the house rule — defect fixes ship ON, new looks
ship OFF. Base state for all of them:
`#preset=sewers&cam=drone&sim=42&speed=0&controls=0` (and `cam=cliff` for the
profile calls; NOTE `cam=lineup` puts the camera inside the wave at sewers
sims 48/54 — use cliff for anything that claims a crest height).

Shipping ON — append the flag to REVERT and compare:
- `#pitch=0` — the even-map forward pitch. Faces ~60% steeper, As −0.70 vs
  target −0.72. **Costs Sewers much of its tube in profile** (pocket footprint
  x0.19–0.63; the old odd map was dilating the crest window 1.6x and the
  pocket/fold/lip were calibrated on that). THE consequential call here.
- `#drop=legacy` — pocket crest 5.34 → 7.79 m, fill 0.72 → 1.07 of the depth
  ceiling. Changes the silhouette of every PLUNGING wave (sewers, first/second
  peak, thehook, jacks); spilling spots bit-identical.
- `#env=0` — set-envelope floor 0.15. Lull H 0.40 → 1.02 m, whole-beat swing
  15.7x → 6.2x, peak row unchanged, cadence 120.8 s. Mission-level behaviour.
- `#wrap=0` — continuous crest clock. Hard foam edges: 91.6% → 1.5% of frame
  columns. Expect no aesthetic downside; verify anyway.
- `#arm=0` (also `anchor` / `tail` to bisect) — the peel arm lights.
- `#kelp=0` — dark canopy over the reef.
- `#aim=0` — cameras framing the baked line. At Sewers the cliff cam takes on
  more foreground bluff; that one is taste.
- `#cg=0` — group speed (A/B for measurement; default is correct).

Shipping OFF — append to TRY:
- `#lip=1` — aerated curl. Lip goes from LOSING to the face (202 vs 211) to
  leading it by 44–132 luma at sewers; ≤+3 at sharks (spilling, correct).
- `#curl=1` — the lip BENDS onto an arc instead of being thrown. Sewers bends
  132°, sharks 12°.
- `#slife=1` — per-stripe along-crest lifecycle; inner stripes stop banding.
- **`#lip=1&curl=1` is the combination that answers "the wave is curling, not
  the foam"** — measured as the best of the four, an aerated band lying on the
  bent lip instead of a detached pale slab.

Known-open after all of it: the SPRAY PLUME MESH is now the loudest hard edge
at a low camera (faceted white solid, geometry not foam — `#wrap` does not
touch it); the trough-crease fold pathology (63/68 transects fold somewhere,
`lam = S/(a k^2)` amplifying chop where the amplitude estimate bottoms out);
`throwMag` 12–19 m against a 5 m crest band, saturating its own 20 m clamp;
2/56 pocket stations 1.4–1.7x over the ceiling (uncovered by the drop fix, not
caused by it — the old drop was burying it); and the new drop coefficient 0.80
wants re-measuring now that #pitch made faces steeper.

## ▶ RIG DEFECT, NOT A MODEL DEFECT (2026-08-19) — the QA sets sheet's crest

- [x] **The Hook did not peak in the wrong column; the instrument did.** The
      new sets contact sheet showed six sites cresting in column 3 as designed
      and The Hook cresting in column 2 —
      `1.04 / 3.63 / 3.13 / 1.25 / 0.98` m across one beat — with a low peak as
      well (Sharks read low too, 3.14, but in the right column). Two symptoms
      at one site is the shape of a site-specific model defect, and it was not
      one. **CONVICTED: measurement.** Crest at a fixed station is the set
      envelope (1/Δf = 125–167 s) times a CARRIER of individual waves
      (T = 12–15 s); the sheet's columns are a quarter beat, 31–42 s, i.e.
      2.1–3.5 carrier periods. The peak column's clock at The Hook landed
      between two waves. Swept every 1 s at that same station: waves of
      **2.11 → 5.30 m**, the tallest at **t = 184 s, 3.9 s (0.027 beat) before**
      the column-3 clock of 187.86 s. Carrier-removed (max over ±T/2), the aim
      station reads **1.24 / 3.99 / 5.27 / 2.21 / 1.14** — peak in column 3,
      like everyone else. Refuted along the way, each with a number:
      *(a) the anchor is unrepresentative at The Hook* — every station on
      every one of the seven stages peaks within **±0.11 beat** of the anchor
      phase, and The Hook's stage spans only 0.14 beat end to end;
      *(c) |u_setRef| shifts the phase* — `setRef/cg` = −53.91/10.15 =
      **5.3 s = 0.037 beat**, against the 0.25 beat the symptom would need
      (the bank's largest, Jack's at −62.58 m, is 0.037 beat too);
      *(d) something clips the envelope there* — The Hook's stage envelope
      peaks at **5.42 m**, third of seven behind Sewers 6.31 and Privates 6.22.
      FIX (rig only, `scripts/build_qa_sheets.mjs`): the sets sheet's headline
      crest is now `crest±T/2`, the max over one full carrier period centred on
      the column clock (12 sub-clocks), with the instant printed beside it
      because the instant is what the frame shows. The wave-period sheet is
      untouched — there the carrier IS the subject. **No model change, no flag,
      no CONTROLS row**: nothing in `shared/model-glsl.js` moved.
      Pinned in `tests/qa-set-clocks.test.js` (column 3 is the envelope maximum
      for every shipped Δf and for ANY `setRef`, which is the permanent form of
      the (a)/(c) refutation) and written up as MEASUREMENT_LESSONS 12.

## ▶ RIG DEFECT, NOT A MODEL DEFECT (2026-08-20) — the QA break sheet aliased

- [x] **"Which wave are we tracking?" — the sheet very nearly aliased back onto
      itself.** Live read of the published page: *"it's hard to see what's
      happening here… which wave are we tracking? maybe we need to tighten the
      time sample to preserve visibility to sequence?"* Correct, and the fault
      was in the layout, not the renderer. The five columns spanned ONE FULL
      WAVE PERIOD at T/5. **A crest advances exactly one crest spacing per
      period**, so column 5 sat **0.80 of a spacing on — 0.20 of a spacing from
      where the NEXT wave upstream had been in column 1.** The ratio is not a
      measurement and not site-specific: advance ÷ spacing = Δt ÷ T cancels the
      local wavelength, so it was 0.80 on **every row, at every camera, at every
      H₀** — including rows whose local crest spacing differs 5× (15.5 m at
      `day=small`'s aim station against 82.4 m at `day=big`'s, both against a
      90 m deep-water Λ). Five near-identical parallel lines with no
      identifiable subject. Visible in the sheet's own numbers: laid out over a
      full T the tracked breakpoint reads `36/56/88/4/36` at `day=small`,
      `56/72/92/44/56` at `day=modelcard` and `52/76/16/36/52` at `h0=2.5` —
      **column 5 on column 1's station to the metre in three rows.**
      **FIX (rig only, `scripts/build_qa_sheets.mjs`), three parts:**
      *(1) span.* `WAVE_SPAN_T = 1/4`, columns T/16, so the crest advances 0.25
      of a spacing across the row. What still moves is the subject: the model's
      own zipper locus (argmax of `pocket` along the break line) travels
      37 → 55 m at `day=small` (+17.6 m in 2.25 s) and 42 → 88 m at `day=big`
      (+46.3 m in 4.25 s) — Vp = c/sinα is faster than the wave, which is the
      whole point of a point break.
      Longer was measured and rejected: at `day=big` the tracked wave has
      **peeled off the stage end by ~0.35 T** (pocket 0.99 → 0.00 between 0.30 T
      and 0.40 T), so a longer sheet loses its own subject regardless of
      aliasing. Instrument: `scripts/measure_break_sequence.mjs`.
      *(2) marker.* One wave is identified at the anchor clock and **ringed in
      every frame**, with a line along its crest, both computed from the model
      (`pocket` on the line for the ring, `crest` = `crestNear·(1−brk)·env²`
      marched by continuity for the line) and projected through the live camera
      matrices. It carries its own error bar — `markerOffM`, the distance from
      the ring to the tallest displaced surface point at the same station —
      worst case **5.36 m / 33.6 px** at `h0=0.7`, which is the low-H₀ branch
      collapse (stage α 4.3°) showing up as the zipper locus and the crest
      maximum coming apart. That is the marker working, not failing.
      *(3) framing.* Cells are **cropped**, not re-shot from a tighter camera —
      one window per row, computed from the marker's own projected extent, so
      the wave moves through a fixed frame. A tighter camera would make the
      instrument frame itself on the signal (MEASUREMENT_LESSONS 11) and would
      void `camDriftM`, which stays **0.00 m on all 12 rows**.
      **No model change, no flag, no CONTROLS row.** The sets sheet's clocks and
      reducer are untouched — its subject is the envelope, and a single-wave
      marker across columns 2–3 carrier periods apart would be lesson 12 again.
      Pinned in `tests/qa-publish.test.js` (span bound, marker-is-a-model-read,
      crop-not-camera) and written up as MEASUREMENT_LESSONS 15.

- [x] **AND THE ANCHOR WAS STILL WRONG — the frames said so, the numbers did
      not.** Andy on the rebuilt sheet: *"it still doesn't make sense."* Opening
      the frames rather than the JSON: an established whitewater band up-line of
      the mark **in column 1** (`foam_model` 0.87 in the first cell), the tracked
      wave then **decaying** across the row (crest 2.98 → 2.94 → 2.85 → 2.74 →
      2.71 m), and the most salient moving object in the sequence being the
      *next* unbroken swell closing in. The page annotated one wave and showed
      another. Everything I had defined as a number passed: marker within 1.6 px
      of its model position on 80/80 cells, cam drift 0.00 m, crest advance a
      clean 0.25 Λ. **None of them measured whether the row contained a break.**
      **CONVICTED: the anchor, and it was a correct measurement of the wrong
      instant.** `t*` was the argmax of crest HEIGHT at the break line — and a
      wave is tallest AT the line, where it is already breaking, so that clock
      sits at or after break onset BY CONSTRUCTION. No span around it can
      produce a "before" column.
      **FIX (rig only), four parts:**
      *(1) anchor + span = the measured BREAK EVENT.* `measureBreakEvent` seeds
      on the crest nearest the line at the takeoff station at the set anchor,
      walks time BACK a full period and forward 0.8 T, and reads the model's
      foam AT THE TRACKED CREST. The row runs from the last clock at or below
      0.02 to the first at or above 0.60. Measured: 3.85 / 4.40 / 4.25 / 3.85 s
      = **0.250–0.275 T on every row that breaks**, at T = 14–17 s. (Trap that
      cost a run: scanning the finished track *backwards* for the last quiet
      clock finds one AFTER the tracked wave has broken — at `day=big` it
      reported the SECOND event. Find the first rise, then walk back.)
      *(2) foam is read ON THE CREST, not at a station.* At a point break the
      bore from previous waves never goes quiet at a fixed point, which is
      exactly how a pre-break column reported 0.87. Same field, on the crest:
      **0.01 → 0.05 → 0.14 → 0.22 → 0.86**.
      *(3) the ring is withheld before the wave reaches the line.* It is now the
      largest `pocket` ALONG THE TRACKED CREST — this wave's own breaking point
      — and below `RING_MIN_POCKET` there is no ring at all rather than one
      sitting on the previous wave. An empty column 1 is what "still unbroken"
      looks like.
      *(4) the crop takes in the break line under the crest.* A crest is a thin
      horizontal thing and a window fitted to one alone lands on the horizon with
      the wave's whole face below frame — which is what the first cropped build
      did.
      **ACCEPTANCE, printed by the run and on the page**: foam at the tracked
      crest must start pre-break and end broken. Four rows pass
      (`modelcard` / `overhead` / `big` / `h0=2.5`, all ending 0.86–0.89); **two
      fail and are labelled as non-breaking cases** — `day=small` (peak 0.193)
      and `h0=0.7` (peak 0.341), both H₀ 0.70 m against Second Peak's measured
      **1.08 m peel floor**, i.e. the documented low-H₀ branch collapse arriving
      through another door. `day=small` is **dropped from the published set** and
      the page says why; the published small end is now `day=modelcard`.
      The 0.60 threshold is measured, not picked: peak foam-at-the-crest is
      bimodal across the bank — breaking rows plateau at 0.858–0.890,
      non-breaking rows top out at 0.193 and 0.341, and **nothing lands between
      0.35 and 0.85**.
      Pinned in `tests/qa-publish.test.js` (anchored-on-a-transition,
      walks-backwards, first-rise-then-back, acceptance-can-fail,
      ring-withheld-pre-break, non-breaking-row-not-published) and written up as
      MEASUREMENT_LESSONS 15b.

**The screensaver read (mission #1)**
- [x] WAVE SHAPE, second cause — **`dropMag` FLATTENED THE POCKET** (fixed
      2026-08-18, ships ON, `#drop=legacy` reverts; `scripts/measure_pocket_crest.mjs`
      is the instrument, reading the crest back off the GPU through the shipped
      SURFACE_GLSL). Independent of the forward-pitch defect below and present
      at DEFAULT settings — `#curl` masked it only because `#curl` switches the
      whole throw/drop pair off. What `dropMag` is FOR still stands: `throwMag`
      translates the crest band shoreward at constant height, so the throw
      alone leaves a flat shelf, and that is exactly what it was added to cure
      (3e28d38, 2026-08-10). What was wrong was WHERE it applied. It was
      `3.0·pocket·plunge·hM·lipJit` with `hM = h/VIS` — the height it is
      subtracted FROM — so it was a multiplicative shrink of the whole water
      column wherever `pocket > 0` (up to ~0.94·h), biting hardest at the
      crest, the tallest point on it. MEASURED at Sewers q=high over 4 pinned
      clocks × 36 stations: median crest / depth-limited ceiling `γh` **0.78 at
      pocket stations against 1.05 one station away**, and monotone in `pocket`
      (1.015 / 0.772 / 0.467 by bin). Sharks showed nothing, which is the
      mechanism confirming itself — `plunge` = 0 at ξ 0.45, so the term was 0.
      FIX: key it to `frontPhase` (zero at the crest, θ = 0; peaks ~0.9 rad
      shoreward — the water that has already gone over) and scope it to the
      band above the same `0.35·h_crest` bend line `#curl` uses, as a fraction
      of that band clamped below 1 so it can never invert the crest. AFTER:
      pocket fill **0.78 → 1.08** (1.05 is the calibrated norm — `crestCeilM`
      is a reference height, not a clamp, and non-breaking water sits there
      too); per clock 0.83/0.87/0.65/0.67 → 1.12/1.11/1.08/1.01. `#drop=legacy`
      reproduces the pre-fix frame **bit-identical** (0 px over 16 frames,
      2 spots × 2 cameras × 4 clocks); Sharks is bit-identical in both arms;
      the change is confined to the crest band (diff bbox y 396–494 on the
      cliff rig, nothing at the waterline). `check:swash` PASS, peel-arm
      stations ≥ L180 36→41 / 58→58 / 32→31, line median luma unchanged.
      ANDY OWES THIS A LIVE VERDICT — it changes the default silhouette on
      every plunging wave.
      TAIL, NOT FIXED and deliberately: 2 of 56 Sewers pocket stations now sit
      at 1.4–1.7 × the ceiling (p95 1.23, `#curl` 1.16). Those are the choppy
      fold at S = 1.8 plus the saturated 20 m displacement clamp, which the old
      drop was burying by 6 m of subtraction — a pre-existing defect that this
      uncovers rather than causes, and it belongs to the entry below (the
      `plunge` cliff / 20 m clamp list), downstream of the skew fix.
      INTERACTION TO WATCH: the even-skew forward pitch lands in `ocean()`'s
      height path and will raise `h` on the front face. The new drop is a
      fraction of `h − 0.35·h_crest` gated on `frontPhase`, so it scales with a
      steeper face instead of fighting it — but the 0.80 coefficient was
      calibrated against today's flatter face and should be re-measured with
      the same instrument once the skew lands.
- [x] `#curl` × `#lip` NOW COMPOSE (2026-08-18). They contradicted: the
      aeration curtain keyed off `throwMag`, which `#curl` computes and then
      never applies (the lip bends onto an arc instead), so `#curl=1&lip=1`
      painted white across water with no lip in it. `vCurl` (θ/π, turns of
      overturn) was already written for this and deliberately not consumed; it
      is now the curtain key whenever `#curl` is on, and the `throwMag` key
      stays when it is off. MEASURED over 288 Sewers stations: full white at
      < 0.10 turns of overturn at 18 stations, **all 18 now suppressed, 0
      strong-bend stations lost aeration**, 250 unchanged. All four flag
      combinations verified distinct and coherent on cliff + drone at four
      pinned clocks (`scripts/capture_drop_ab.mjs --matrix`); "both on" is the
      best of the four — the detached pale slab at the pocket is replaced by an
      aerated band lying on the bent lip.
      RIG NOTE: `cam=lineup` sits at water level and at Sewers sims 48/54 the
      camera ends up INSIDE the wave (flat white frame, every pixel differs
      between arms for reasons unrelated to the arm). Kept out of the
      coherence matrix; cliff is the profile view that carries a crest-height
      claim.
- [!] SCALE MEASURED 2026-08-18 — **the "dune" read is a DUTY CYCLE problem,
      and at the set peak the waves are TOO STEEP, not too flat.** Instrument
      `scripts/measure_wave_scale.mjs`: a dipstick occlusion probe (opaque
      depth-tested rods of known world height injected every 2 m along a
      shore-normal transect, viewed side-on at 70°; the lowest visible rod
      height IS the drawn surface, so shading cannot move it). Proofs: look-at
      to frame centre 0.000 px, project/unproject 1.7e-11 m, known 0/3/6 m
      markers recover to 0.075/3.10/6.08, 70° vs 80° re-measure agrees to
      median 0.32–0.50 m, and a `#psi=0` control reads the frozen LAM=90 as
      90.0 m flat with no depth trend.
      • WAVELENGTH IS RIGHT: drawn crest spacing 72 m @2.5 m depth → ~96 m
        @6 m, pooled median ratio **0.992** vs the model's own L(h); the
        shoaling is real (the psi=0 control shows none). Residue: 15–20%
        short in the deepest bake water (5.5–6.5 m), and a T=17 s day has
        <1 wavelength of unbroken water to measure (contourZ floor −260).
      • HEIGHT EXAGGERATION IS DELIVERED AS DESIGNED: measured 2.85–3.38x at
        the set peak, i.e. VIS=3.2 recovered off the screen. Consequence:
        drawn H/L 0.077–0.100 = **1.6–3.0x the Miche depth limit**, 0.48–0.70
        of Michell's 1/7, and drawn H/h up to **2.63** against GAMMA 0.78 —
        a wave that cannot exist. Faces 17–27° where the physical H/L gives ~5°.
      • THE LULL IS THE DEFECT: `setEnv = 0.5+0.5cos()` is zero-floored with
        100% modulation depth. Over one 166.7 s beat at secondpeak x=80 the
        drawn H swings **16x** (6.30 m → 0.40 m) and the height exaggeration
        swings 3.21x → **0.22x** — for ~40–50% of every cycle the render draws
        water FLATTER than the real ocean (H/L 0.006–0.013 vs physical 0.021).
        Evidence frame `envelope/env_secondpeak_sim122_x80_annotated.png` is a
        mirror-flat sea. **A floor on setEnv raises the lull without touching
        the peak** — likely more value for the "is this water" read than any
        shape work, and derivable: an envelope floor IS the amplitude ratio of
        the two beating components, |a1−a2|/(a1+a2), which PP_SPECTRAL_SETS
        can constrain instead of guessing.
      • THEREFORE: shape work aimed at the SET PEAK is aimed at the wrong
        target — there is no steepness headroom left there. If the peak still
        reads wrong it is anatomy/shading, not scale. Open question for Andy:
        VIS=3.2 is what pushes drawn H/h to 2.6 in 3 m of water, and that may
        itself be part of what reads as unconvincing.
      • INSTRUMENT LESSON (belongs in MEASUREMENT_LESSONS): the first build
        triangulated a band-passed LUMA feature across three depression angles,
        passed its own over-determination residual, and returned a surface
        floating 5.5–10.9 m above still water everywhere — view-dependent
        shading moves the luma feature to a different PHASE per view, and that
        shift varies monotonically with view angle, so it mimics height and the
        self-consistency check cannot see it. Luma is valid for SPACING (any
        consistent phase marker has the right period; it agrees with the
        dipstick to 1.018) and invalid for HEIGHT.
      • Limits declared: Michell 0.142, Miche 0.142·tanh(kh), McCowan 0.78 were
        verified against multiple consistent secondary sources; the 1893/1894/
        1944 primaries were NOT obtained.
- [x] SET-ENVELOPE FLOOR LANDED 2026-08-18 (`#env=0` reverts, **default ON**) —
      the lull half of the SCALE finding above is closed. `setEnv` was
      `0.5 + 0.5·cos(…)`: 100% modulation, floored at **exactly zero**. It is
      now `(1−m) + m·cos(…)` with `m = 0.425`, so the **peak is 1.0 for every m
      by construction** (the set peak has no steepness headroom, same finding)
      and only the trough rises, to **0.15**.
      • **DERIVED, NOT PICKED.** A two-component beat's envelope ranges
        |a₁−a₂| … (a₁+a₂), so the floor IS the component amplitude ratio,
        zero only for exactly equal components. Two independent estimators on
        the repo's own 25-year SC116 spectra agree (`PP_SPECTRAL_SETS.md` §7,
        regenerable from `build_spectral_sets.py`): **adjacent-band amplitude
        ratio** at the model's own Δf → 0.075–0.163, and **matching the
        measured lull DUTY CYCLE** over 108,000 set-cycle windows → 0.135–0.171.
        Uncertainty recorded as 0.05–0.20; dominant axis is which neighbour of
        the peak band counts as the second component (2.33×).
      • **§4's artifact does not reach it, and that was checked.** The band
        cutoff that swings σ_f by 6.1× moves this floor by **1.28×**, because
        the floor is LOCAL to the spectral peak and never touches m₂. Sea state
        1.29×, year-to-year 1.95×. **Δf is NOT retuned** — §4's prohibition
        stands and nothing here touches it.
      • NEGATIVE RESULT worth keeping: the measured envelope MINIMUM is 0.034
        (p50 of min/max per set cycle), *lower* than any two-component floor —
        a many-component narrowband envelope is Rayleigh and does approach
        zero. So the null's DEPTH is not the unphysical part; its **DURATION**
        is. The zero-floored model spends 3.8× too long below 0.15 and 1.8×
        too long below 0.25 of its own cycle max. The fit is to duty cycle.
      • MEASURED (dipstick, secondpeak x=80, the same sim 22…202 sweep):
        worst lull H **0.40 → 1.02 m**, exaggeration **0.22× → 0.51×**, H/L
        0.0063 → 0.0127, face 1.9° → 4.0°; whole-beat H swing **15.7× → 6.2×**.
        The set-peak row (sim 202) is **bit-unchanged**: 6.30 m, 3.21×, 25.1°.
      • **OPEN FOR ANDY — sets and lulls are mission-level, this owes a live
        verdict.** Also: exaggeration ≥ 1.0 through the lull is NOT reachable
        by derivation. It would need floor ≈ 0.31, twice the measured value and
        outside both estimators. Note the metric's own limit — the dipstick's
        `physH` is the *design* wave and carries no envelope, so demanding
        exaggeration ≥ 1 in a lull is demanding the render never modulate below
        its design height, which the measured ocean contradicts.
      • Regressions all green: cadence **120.8 s / 120.9 s** (foam residual and
        mean luma, r = 0.73; pinned band 120.5–122.4 s), peel-arm acceptance
        unmoved at the hero clocks (line median luma 52.5/52.5, 58.2/58.1,
        58.8/58.8 default vs `#env=0` — sims 42/48 sit at the set peak by the
        `#arm` anchor, where the floor does nothing), `check:swash` PASS
        (breathe 0.92%), npm test 55/55.
      • Interactions, reported not absorbed: foam is env²-gated so the floor
        raises baseline foam by 0.15² = **2.25%** — measured at the deepest
        lull, frame p99 84 vs 74 against **224.5** at the set peak, i.e. the
        lull does not become foamy. `setupLiftM` deliberately keeps 100% depth
        (setup is broken-wave momentum flux; lull waves do not break) and stays
        phase-coherent through the shared `setPhase`. Audio follows the same
        twin: the voice now bottoms at **−16.5 dB** instead of digital silence.
- [!] WAVE SHAPE — **THE FORWARD-PITCH TERM PITCHES NOTHING** (audited
      2026-08-18, `scripts/probe_wave_shape.mjs`; the probe compiles the
      SHIPPED MODEL_GLSL + the GRID_VERT choppyPos slice against the LIVE
      uniforms, provenance asserted by substring, cross-checked against an
      independent JS transcription to ≤4 cm and against the section view's
      breaking depth to ≤4.2%). `theta -= skew*sin(theta)` (model-glsl:844)
      is an ODD map of theta and `crestShape` is EVEN in its argument, so h
      is even about the crest FOR EVERY skew: measured front/back max-slope
      ratio **1.000000**, As **−0.0001** over a 30-cell (s,q) sweep spanning
      the whole reachable range. Live model As −0.03…+0.21 vs Ruessink+12
      −0.13…−0.75 and Elgar & Guza 1985 peaks −0.92/−1.24 — **As deficit
      0.85 at the break line**; biphase psi +5° vs −59° (**64° gap**);
      total nonlinearity B 0.42x the parameterized value. MODEL.md §2.2's
      "Forward pitch" claim is FALSIFIED and must be corrected with the fix.
      Worse, the term is actively harmful as written: it BROADENS the crest
      and narrows the trough, removing Sk 0.66–0.82 (crest/trough ratio
      1.29–1.77 shipped vs 2.76–3.20 at s=0) — literally the "rounded dune"
      read. FIX (verified numerically before landing): make the skew EVEN,
      `theta -= skew*(1 - cos(theta))` — at Second Peak's q=4.56 that gives
      As −0.25/−0.59/−0.79 and front/back 1.46/2.19/2.84 at s=0.3/0.6/0.8,
      raising the front face 50–60%, and lands the Ruessink As target at
      s≈0.75. Downstream of this, NOT before it: the 20 m displacement
      clamp (Sewers saturates it at every crest), the `plunge` cliff
      (smoothstep(0.45,1.25,xi) zeroes lip AND curl at sharks/privates/jacks
      and gives secondpeak 0.156), the frozen 90 m wavelength (u_psiMix=0,
      so the wave never shortens as it shoals — 38% of face steepness left
      unclaimed, and the eikonal bake already exists), and scheduling
      skew/q against the Ursell number instead of `excess`/|d|.
      Also measured: physical face 2.4–5.0° (displayed 7.4–15.0° via
      VIS=3.2) against Carini+21's 22° spilling / 30° plunging at breaking
      onset — the height field is 3–7x flatter than a breaking wave and only
      reads steep because of the exaggeration. Field stills CANNOT settle
      face slope (33 px of wave signature, ~1.9° depression angle; height
      and cross-shore span alias onto the same image axis) — not faked,
      recorded as a limit. Citations verified except Doering & Bowen 1995
      (paywalled, never opened — its fitted relations are UNVERIFIED here);
      Ursell has three incompatible conventions, both forms are in
      `stats_gauges.csv`.
  - [x] **PITCH LANDED 2026-08-18, `#pitch=0` reverts, DEFAULT ON — Andy still
        owes it a live verdict.** The map is now the EVEN
        `theta -= skew*(1 - cos theta)` with `skew = clamp(excess*0.82, 0, 0.8)`
        and a flattened `q = 2.2 + 1.5*exp(-|d|/55)*(0.6 + 0.5*xi)`
        (`shared/model-glsl.js`; the JS twin `model-js.js` carries the q half —
        it has no depth path, so it has no skew to carry). The defect was
        re-confirmed with a fresh probe run BEFORE the change: front/back
        **1.000000** for the odd map in every one of 30 (s, q) cells. Measured
        after, at the break line (secondpeak, drone, sims 42/48/54):
        **As +0.12 → −0.70** (Ruessink+12 target −0.72), **ψ +24° → −71°**
        (R12 −69°; inner-surf median −59°), **B 0.31 → 0.74** (R12 0.775),
        **front/back 0.96 → 2.3** (2.2–2.5 across the bank), with Sk 0.28 → 0.24
        (R12 0.28). Weighted
        mean-square (Sk, As) error over 44 gauges **0.398 → 0.021**. s and q
        were tuned as a PAIR: raising s alone fixes As and overshoots Sk 1.7×,
        because the old Sk sat on its target by coincidence. Guard test
        `tests/forward-pitch.test.js` pins the parity, the monotonicity ceiling
        (s < 1, or the height field itself goes multivalued) and the pow()
        trough. Docs: MODEL.md §2.2 bullet rewritten and the falsification
        recorded; new §2.2a owns the shape acceptance numbers; CONTROLS.md row.
        A/B rig `scripts/capture_pitch_ab.mjs`. **NOT closed by this**: the
        physical face is still 9–10° against Carini+21's 22–30°, and the next
        levers are the frozen 90 m wavelength (`u_psiMix`) and the 20 m
        displacement clamp, not more skew — s is already at its 0.8 ceiling at
        the line. Also open, and now measurable: ξ's authority over crest
        peakedness halved with the flatter q schedule (spread 1.11 → 0.52
        across the bank), so if ξ should still own "barrel-ness" it has to own
        it through `plunge` and the fold, not through q.
        **THE ONE THING THAT GOT WORSE, and the reason the live verdict
        matters:** the odd map's phase crawled at the crest, so the `crestNear`
        window spanned ±91° of carrier phase instead of its nominal ±56.6°, and
        the pocket bell — with the fold's `S_over`, the lip throw and the `#lip`
        mask on top of it — was calibrated on that 1.6× dilation. `tSince` and
        `crestNear` now read the unskewed carrier phase (shape vs locus, §4.5),
        which is principled and shrinks the pocket footprint ×0.19–0.63. Drone
        hero and the spilling site read unchanged-to-crisper; **the low profile
        view at Sewers loses much of its tube**. Not compensated here on
        purpose: restoring the footprint means re-deriving the 0.55/0.98
        `crestNear` thresholds, which is `#pock`/`#lip` calibration and collides
        with the concurrent `#curl` work.
- [ ] Hero read FAILED 2026-08-14, partially recovered since (#head comet
      gradient, #pock pocket scaling; `#look=current|foam|full` fidelity probe
      2026-08-15). Default stays `current` pending a live verdict. Open
      mechanisms: per-stripe lifecycle clock for the inner re-breaking stripes
      and the 4a' tide-area re-measure (kelp-mottle contrast budget resolved
      2026-08-18 — see Track 1b kelp entry).
- [ ] Track 1b scene identity — map view spec'd (`docs/MAP_VIEW_SPEC.md`), not
      built; publication blocked on characterising the DEM terrace/track-line
      artifacts. Also open: the ~110° headland corner, crowd scatter,
      cliff-path land-scale cues, the bake-seam hunt (kelp-wedge value
      polarity landed 2026-08-18, `#kelp=0` reverts; the seam half of that
      hunt was answered 2026-08-18 by `crestClockS` — see the Track 1b entry —
      leaving only the fixed light wedge).
- [ ] Break-line V at Sharks, layer 3 of 3: bridge the baked z across section
      gaps for the RENDER anchor only (instruments keep the honest V).

**Geometry & conditions**
- [ ] Track 3 (direction as a condition) is BLOCKED on B_spot, which is blocked
      on straightening the break line (perpendicular rms 23–50 m on 113–312 m
      stages; `pp_bspot.json` rms is the acceptance metric). Note the
      2026-08-13 retarget may have hit the wrong constraint (MODEL.md §2.6.2a).
- [ ] 4b wind/sky as data · 4c decide the live clamps (Hs 3.0 m / Tp 18 s) ·
      4d season+conditions panel — 4d gated on 3c, hence on B_spot.
- [x] 6a CLOSED 2026-08-18 — the fix was already M6p3's 2026-08-13 cg
      unification (69fd820); what the item still owed was measurement. New
      set-envelope estimator in capture_temporal ([2b]) + `#cg=0` A/B: the
      retired constant measures 2.91 m/s (363 m band — the audit's defect,
      reproduced), the shipped default 9.42 m/s toward gT/4π = 11.71; set
      cadence 121.7–122.4 s unmoved in both runs. Details in Track 6 6a.

**Validation (largest gap)**
- [ ] USGS shore-camera peel-angle derivation (OFR 2007-1270 stills) — the
      measurement that would settle the α-target question.
- [ ] First validation pass: a model residual against an independent record of
      a real day. Partial capture 2026-08-15; prerequisite instrument is the
      temporal audit harness (Track 6).

---

## Phase 0 — model on paper (current)
- [x] Core parametrization written (`docs/MODEL.md`)
- [x] Shader-ready zipper sketch (`glsl/zipper.md`)
- [x] Research docs land (CDIP data, surf-science refs, TD recon)
- [x] Reconcile MODEL.md numbers against verified literature (peel-angle ranges,
      Iribarren thresholds, Pleasure Point bathymetry if published)

## MISSION (reprioritized 2026-08-11): the SCREENSAVER
#1 goal: something surf aficionados would respect as a screensaver. Judged in
10 seconds of watching — peel, curl that scales with size, sets/lulls, tide —
and it must run unattended with a camera that knows where to look. The
Surfline PP cam stays the ground truth. Model honesty still matters (surfers
clock fake waves instantly) but honesty items that don't change the picture
drop. Supersedes the 2026-08-09 surfer mission: the rider is garnish; the
wave is the show.

## ▶ NEXT UP (2026-08-13) — retarget the peel-angle bank

Promoted to the top of this file because it is the one change the whole
2026-08-13 measurement arc points at, and everything in Track 1 below is
now downstream of it. Full derivation: `docs/WEB_THREE_SPEC.md` "The
reef-shape sweep" + `tests/peel-ceiling.test.js`.

- [x] 1c'-c.7 RETARGETED 2026-08-13 (Andy approved the paired plan). Each
      retargeted α is its spot's OWN ceiling from the model's own geometry
      (h_b from the card; h_s = wedge seaward edge = crest + AMP + 1.2 fade),
      not the h_s = 6 m column: secondpeak 58→41, jacks 62→37, thehook 48→41,
      sharks 66→36, privates 70→31; sewers 38 kept (inside its 47.3°);
      firstpeak 50 kept against a 44.0° planar bound BY MEASUREMENT (50.8
      stage-median at the shipped shape — apex rotation the planar bound can't
      see; named exemption in tests/peel-ceiling.test.js). The test now FAILS
      if a target is raised back over its ceiling. Mellow moved to sheltering
      (next item).
- [x] 1c'-c.8 FLANK 45→80 ADOPTED with it, amp unchanged 3.2. Scored TOGETHER
      against corrected targets (measure_reef_shape.mjs, 2026-08-13):
      3.2/45 = 4/6 on target, mean |Δα| 7.2°; **3.2/80 = 4/6, mean 4.6°**,
      invariants clean, max raise 3.6 m — vs 2/6 @ 23.6° pre-retarget. Residual
      misses are now single-digit: Second Peak 35/41, Sharks 26/36 (were
      −38/−55 against the old targets). First Peak overshoots at 80 (55/50).
- [x] 1c'-c.9 SHELTERING `H_eff(u)` LANDED 2026-08-13 (33c1443, deployed):
      shelter(x) = exp(−(x−24)/1675), calibrated from the card bank's own H₀
      gradient (r² 0.81), feeding shoaling + breaking gate + amplitude + foam
      + the bake. `#shelter=0` reverts both sides. MODEL.md §2.6.7. Scored:
      5/6 on target, mean |Δα| 3.3°; Second Peak H₀ swing 1.7° (<5° passes).
      Open residue: Sharks 28/36 + its low-H₀ collapse, First Peak 55/50
      overshoot at flank 80.

---

## PLAN (2026-08-11 evening, post external-validity audit — supersedes the
## priority list below, which is kept for landed-status history)
Source: docs/research/EXTERNAL_VALIDITY_AUDIT_2026-08-11.md. Decisions by Andy
2026-08-11: CPU twin ABANDONED for now (no parity work); direction α-split
DOCUMENTED now, WIRED after Track 1; scene identity PROMOTED alongside Track 1.

### Track 1 — the reef owns the break line (blocks Tracks 3 and 5)
- [x] 1a. `lift` probe along 38th's crest line — CONFIRMED: on the four wide
      stages the v1 crest datum fell below the natural bed inside the fit
      window, lift zeroed at every fit station, α collapsed to 0.97–2.65°
      (bed.js nose-v2 header; EXTERNAL_VALIDITY_AUDIT)
- [x] 1b. Nose v2 LANDED (fc062a7): amplitude taper in stage fraction,
      bed-relative. Re-measured 2026-08-12 post V-fix (spec nose table): the
      v1 wide-stage collapse is gone, but at the tuned 0.25 it is near-inert
      on five of six spots (|Δα| ≤ 1.3°) and makes Sharks WORSE (48.5 → 39.5
      vs 66 target). Not the one change that hits all three criteria; the
      sharks residual moves to 1c's ensemble judgement.
- [x] 1c. Ensemble JUDGED 2026-08-13 — REJECTED (spec "The ensemble, judged";
      instrument scripts/measure_ensemble.mjs). No combination passes the
      triple on >1/6 spots. Every combo containing #peeldir collapses to
      α≈8–10° edge-to-edge (post V-fix the running-max runs after
      branch-following already picked the branch — kill switch, delete
      candidate); psi+smooth+nose still loses the peel (mean |Δα| 26.7°, 3
      A-frames). NEW number: baseline α swing across H₀±0.3 m fails 4/6
      (10.5–56.9°; Sharks 48.5°→3.2° for −0.3 m). The reef still doesn't own
      the line, now bounded two ways: it must survive wave-scale smoothing,
      and the nose can't supply that (clamped ≤0.30, near-inert at 0.25).
- [x] 1c'-a. Nose-clamp sweep DONE 2026-08-13 (spec "The nose, swept to its
      bound"; scripts/measure_nose_sweep.mjs). Clamp raised to the
      definitional 1.0; f ∈ {0…1.0} bare + under #smooth. NO fraction passes
      >1/6 in either mode; under smoothing monotone-worse past 0.4, f=1.0 =
      48.9° mean |Δα| (a spent reef owns nothing). The taper mechanism is
      EXHAUSTED — it can only remove relief, smoothing demands added oblique
      structure. Curiosity: bare f=0.55 is the only measured config improving
      Sharks (48.5→55 vs 66, spurious A-frames→1) but it breaks Jack's (→30).
- [x] 1c'-b. Andy chose (b) 2026-08-13: accept the noise-peel, fix its real
      defects. DIAGNOSED FIRST (spec "The H₀ swing, diagnosed" + "Where the
      peel actually lives"; scripts/measure_h0_swing.mjs,
      measure_alpha_profile.mjs) rather than patching, because a hysteresis
      filter on the baked line is output repair and MEASUREMENT_LESSONS 8 says
      that fails here. What the swing actually is:
      • the acceptance instrument (α at x=0) overstates it 4–8× — stage-median
        swing is 7.4° (Sharks) / 9.6° (Second Peak) vs 57.9° / 41.8° at the
        station — and at Second Peak it moves the WRONG WAY (line 12.0→20.5°
        as H₀ 1.2→1.8 while the station reads 66.8→27.4°)
      • but it is real: 7.4–9.6° stage-wide still fails the <5° band
      • genuine discrete branch flips exist at the LOW-H₀ tail only (Sharks
        102.8 m / 87% of stations for a 0.05 m step at H₀ 0.85; Jack's 151.7 m
        at 0.90)
      • the peel is a sustained oblique run over ~40–100% of the stage (better
        than §4.5's "crosses zero on the flanks"), but Second Peak / Jack's /
        Sharks end in a DEAD DOWN-POINT THIRD reading 1–8°. As H₀ moves the run
        slides and a fixed station crosses into that tail — that IS the swing.
      • reporting correction: "α on target 4/6" describes the FIT WINDOW.
        Stage-median α is 11° (Sharks) and ~17° (Second Peak) vs 66 / 58.
- [x] 1c'-c.1 ACCEPTANCE INSTRUMENT RETIRED 2026-08-13. α-at-x=0 samples the
      same neighbourhood the reef fit is tuned at, so it certifies the fit
      (MEASUREMENT_LESSONS 4). `__pointbreak.stageAlpha()` is the acceptance
      instrument now — stage-restricted median, with the fit-window and
      outside-window medians alongside. HUD reports target · x0 · stage, never
      x0 alone. The <5° swing rule is restated on stage-median α.
- [x] 1c'-c.2 BRANCH-FLIP FIX BUILT AND FALSIFIED 2026-08-13 (spec "The anchor
      band, falsified"). Declaring "the line lies within one flank width of the
      wedge crest" and ranking crossings by it — at the anchor, then at every
      station — measured BIT-IDENTICAL to default at bands 45 m → 1 m, flag
      proven live first. Reverted, with a do-not-retry note at the call site.
      WHY: `__pointbreak.crestOffset()` shows the drawn line sits a median of
      40–191 m from the wedge crest, so the in-band set is empty and the
      fallback runs everywhere. Corollary added to MEASUREMENT_LESSONS 8:
      change-the-selection only works when the declaration and the candidates
      are in the SAME NEIGHBOURHOOD (continuity compares to the previous
      crossing — always near; a band compares to the crest — 40–191 m away).
- [x] 1c'-c.3 SWEPT 2026-08-13 (spec "The reef-shape sweep";
      scripts/measure_reef_shape.mjs, `#reefamp=` / `#reefflank=`). amp × flank
      over {3.2,5,7} × {45,80,120}, all six spots, M5 clamp invariants checked
      per row (all CLEAN — 0 deepened / 0 above ceiling / 0 dry, max raise
      ≤5.6 m) and the shape re-asserted per row so a stale cache can't fake it.
      • FLANK IS THE LEVER, AMPLITUDE SATURATES: 45→80 m nearly halves mean
        |Δα| (23.6→15.5 at amp 3.2; 20.6→12.9 at amp 5). amp 5→7 does NOTHING
        (bound + the −0.5 m ceiling already dominate). 120 m is worse than 80 —
        past some width the wedge is a shelf, not a reef.
      • CEILING, and it is not about reef size: at flank 160/240 the three
        failing spots do not improve (Second Peak 39→32→34, Jack's 43→40→42,
        Sharks 35→37→33). Targets ≤50° land; targets ≥58° plateau at 33–43°.
        The wedge cannot express a stage-wide peel past ~45° on this bathymetry.
      • The FIT still reports success throughout — residuals −0.4/2.8/1.0° at
        flank 240 while the stage reads 34/42/33. Self-certification is now
        measured at every reef shape, not just the shipped one.
      • CORRECTION: this morning's "drive crestOffset under ~45 m" is
        WITHDRAWN. Offset sits at 105–121 m across all shapes while mean |Δα|
        halves; 3.2/80 has a HIGHER offset and a much LOWER error. The
        correlation was across spots at one fixed shape. ~105 m looks
        structural (crest at 0.75·h_b, breaking at h_b). Objective is
        stageAlpha(); crestOffset() is demoted to a diagnostic.
- [x] 1c'-c.6 THE FORK IS SETTLED 2026-08-13 by literature + a new test:
      **THE α TARGETS ARE WRONG. THE WEDGE IS AT ITS PHYSICAL BOUND.**
      (SURF_SCIENCE_REFS 2.3.2, verified verbatim from Mead 2001 PhD and
      Henriquez 2004 TU Delft MSc; `tests/peel-ceiling.test.js`.)
      • MECHANISM: refraction aligns crests to the isobaths as they shoal, so
        for straight parallel contours peel angle IS the incidence angle at
        breaking and Snell bounds it: **sin α_max = c_b / c_s**. The bound
        contains NO wedge dimension — which is exactly why widening ours
        saturated. Mead: "as the depth of a wedge increases, the amount of
        refraction occurring on the wedge prior to breaking increases… the
        wedge must be rotated at a greater angle… to maintain a surfable peel
        angle." Enlarging a fixed-orientation plane LOWERS α.
      • EVALUATED ON OUR OWN DISPERSION CODE (ceiling at h_s = 5/6/8 m):
        sewers 62/54/45 vs target 38 ok · firstpeak 54/48/40 vs 50 ok ·
        secondpeak 49/43/37 vs 58 OVER · thehook 48/43/36 vs 48 AT BOUND ·
        jacks 41/37/32 vs 62 OVER · sharks 39/35/30 vs 66 OVER ·
        privates 33/30/26 vs 70 OVER. **5 of 7 targets exceed the bound at
        every shelf depth tried**, and the two that clear it are exactly the
        two spots that hit target in the reef sweep. Sharks' reef ends near
        the 6 m contour → bound 35°; best measured config produced EXACTLY 35.
      • THE GOLDEN RULE IS BACKWARDS: params.js raises α down-point while
        lowering H₀ 2.2→0.7, but smaller waves break shallower, refract more,
        and have a LOWER ceiling. It asks the highest peel angles of the spots
        physics constrains hardest. Mead records the same measured at Raglan
        (Hutt 1997): 15° vs 40° of direction change for 4 m vs 1 m waves.
      • FORCING IT WOULD LOOK WRONG ANYWAY: the Borth physical model (HR
        Wallingford HRPP576) targeted 45–65° and measured 72–85° — logged as a
        FAILURE, "wave breaking did not progress along the crest". High α off a
        planar structure is a wave that has stopped peeling, i.e. a closeout.
      • COUNTER-EVIDENCE, recorded not buried (SURF_SCIENCE_REFS 2.3.2): ASR
        Ltd's own prescription for an EASY reef is "a minimum of 50° and an
        average of around 60°" (Black & Mead 2009), a natural break at Cables
        was estimated 60–70°, and Walker's central value is ~50°. So high α is
        not absurd per se. The precise claim is narrower and still binding: at
        THESE spots' breaking depths — set by their own authored H₀ of 0.7–1.5 m
        — a planar component on this shelf cannot deliver 58–70°. Sharks would
        need refraction to begin essentially at the break point.
      • CONVENTION CONFLICT to be aware of: the Cables design brief (ASRC 1994)
        says "30 degrees is appropriate for beginners, 60 degrees is desirable
        for professional boardriders" — exactly INVERTED vs Hutt et al. 2001.
        Check which convention a source uses before citing its numbers.
- [x] 1c'-c.8 LANDED 2026-08-13 with the retarget (see NEXT UP above): flank
      80 shipped at 3.2 m amp, scored against corrected targets.
- [x] 1c'-c.11 DENSITY-COMPOSITE LINE MEASURED 2026-08-13 late night
      (`#dline`, default OFF; spec "The density-composite line, measured").
      The Topanga candidate for Sharks, run to a verdict: `dline=2` (density
      mode IS the line) turns the low-H₀ chatter into ONE clean transition at
      the physical bistability (H₀≈0.85) — the right form if flip-immunity is
      ever wanted — but NO density form lifts Sharks' α (26–28 vs 36 in every
      config; sub-0.85 collapse unchanged). The 28/36 gap is wedge saturation
      at the Snell bound + the dead down-point third, NOT branch selection.
      Selection-layer work is EXHAUSTED; what remains is c.10 (rotating
      strike) or accepting the bound. `dline=1` (peaks + anchor selection)
      falsified — the knife-edge moves into the anchor.
- [~] 1c'-d THE LOW-H₀ BRANCH FLIP IS ONE MECHANISM, BANK-WIDE — CHARACTERISED
      2026-08-19, NO BAKE CHANGE (the fix was built and falsified; see below).
      **This entry supersedes and consolidates four per-site residuals that
      were being tracked separately**: Sharks' 102.8 m flip at H₀≈0.85 (1c'-b),
      Jack's 151.7 m at 0.90 (1c'-b), Second Peak's flip "somewhere in
      1.00–1.10", and First Peak's α 1.4→43.7 across 1.25→1.26. They are not
      four site residuals. They are one defect with a per-site threshold.
      Instruments: `scripts/measure_branch_flip.mjs` (the map),
      `scripts/probe_break_anchor.mjs` (the cause),
      `scripts/audit_shipped_states.mjs` (the blast radius), plus two read-only
      probes, `__pointbreak.crossProbe()` and `.excessProbe()`.

      **(1) THE MAP — six of six mapped spots, one threshold each.** Full
      0.40–3.00 ladder, refined to 0.01 m. Privates has no measured bed, so no
      bake and no flip *(as of this sweep; mapped 2026-09-02 and measured —
      still no floor, its card sits below its wedge's activation, MODEL.md
      §4.6 "Privates")*. `aStage` = `stageAlpha().medianClean`.

      | spot | target α | card H₀ | threshold H₀ | jump | stations | α below → above | pinned |
      |---|---|---|---|---|---|---|---|
      | Sewers | 38 | 2.2 | **1.60→1.61** | 169 m | 73% | 9.1 → 35.0 | 0 → 40 |
      | First Peak | 50 | 1.8 | **1.25→1.26** | 78 m | 52% | 1.4 → 12.1 | 0 → 22 |
      | Second Peak | 41 | 1.5 | **1.02→1.03** | 35 m | 19% | 2.6 → 3.7 | 0 → 8 |
      | Jack's | 37 | 1.1 | **0.84→0.85** | 130 m | 28% | 7.2 → 21.3 | 6 → 26 |
      | The Hook | 41 | 1.5 | **1.04→1.05** | 111 m | 38% | 6.2 → 17.1 | 0 → 20 |
      | Sharks | 36 | 1.0 | **0.80→0.81** | 78 m | 47% | 7.5 → 16.4 | 6 → 11 |

      **NO HYSTERESIS** — up-sweep and down-sweep are bit-identical at 211
      paired steps across the six spots (max |Δz| = 0.000000 m). The bake's
      cache key carries H₀ and nothing in the selection remembers the previous
      bake, so `#drift` / `#day=live` cannot latch. They can still cross a
      threshold, and when they do it is a step, not a slew.

      **CORRECTION to the 2026-08-19 `#lipn` note**, which recorded "an H₀
      sweep 0.40→1.60 m in 0.05 steps found **no threshold**" at Sewers and
      concluded its 3–9° closeout was a separate thresholdless defect. Sewers'
      threshold is **1.605**. That sweep stopped one step short. Sewers is the
      same defect as the other five; its threshold is just the highest in the
      bank and sits above every `#month` H₀.

      **(2) THE CAUSE — the candidate set, not the selection, and not the
      anchor.** Decomposed at each of the six thresholds:
      • NOT the anchor. At 5/6 the seed station has ONE crossing on both sides
        and it moves smoothly; at The Hook the anchor is simply one of the
        stations that loses a crossing. The anchor never re-ranks a set that
        persisted.
      • NOT the greedy walk — and this is the surprising half. Over the
        identical lattice a **Viterbi global min-total-|Δz| path** (the exact
        non-greedy form of the same continuity claim) has MORE flip steps than
        shipped at 5/6 spots (Sewers 13 vs 1, The Hook 11 vs 4, Jack's 10 vs
        3), as do seaward-most and shoreward-most. **The shipped greedy rule is
        already the best of the four.** A global optimum is free to re-route the
        whole line when the lattice twitches; an anchored greedy walk is pinned
        at one end. Replica validated against the real bake first (max 1.5 m
        over 318 bakes, all of it the 1 m readback grid vs the 4.72 m texel).
      • IT IS THE ONSET BOOKKEEPING. `markBreakCrossings` returns *onsets*, and
        an onset is born or dies when a negative dip in `H₀Kₛ − γh` crosses
        zero. Measured at all six thresholds, the dips that vanish are
        **−0.002 to −0.144 m** of excess — the criterion grazing zero at
        **0.1–0.7% of its own scale**, on a bed whose elevation residual is
        0.31–0.93 m and which `bakeBreakLine` already notes displaces the
        crossing 22–70 m. One break is split into two branches over three
        millimetres of wave height. Selection then amplifies 2–12× (1–8
        stations change candidate count; 7–39 change branch) and the 3.0 m/m
        slew clamp turns each teleport into a pinned ramp, which `gapArr` then
        declares NOT BREAKING — so the V at Sharks (tracked separately since
        2026-08-14) is this same mechanism seen at fixed H₀.

      **(3) THE FIX, BUILT AND FALSIFIED — `#merge=` (CONTROLS.md row).**
      Require a dip to be a real un-breaking before it starts a new branch,
      threshold derived as γ × the bed's own elevation residual. Proven live
      (`__pointbreak.onsetMerge()` reports it back), and `merge=0` measured
      bit-identical to shipped. It does not remove one flip: the count RISES
      (Sewers 1→4, The Hook 4→6, First Peak 1→3 at 0/0.05/0.12/0.24), the
      largest jump barely moves (172→166 m), and the threshold merely slides
      down (Sewers 1.65→1.55, First Peak 1.30→1.20). Card α unchanged to 0.1°
      at every value — nothing regresses, nothing improves. WHY, and it is the
      general result: the onset count flips when the dip crosses 0; with a
      threshold *m* it flips when the dip crosses −*m*. **A threshold relocates
      a knife-edge onto a different level set of the same continuous field; it
      never deletes one** — and *m* adds a second discontinuity (the merge
      decision), which is why the count went up. MEASUREMENT_LESSONS 14.
      Selection-layer work is now exhausted a FOURTH time (anchor band 1c'-c.2,
      density composite 1c'-c.11, this, plus the Viterbi/extremal
      counterfactuals) and for the first time with a reason that predicts the
      failure rather than describing it.

      **(4) SHIPPED IMPACT — the cards are clean, the opt-in states are not.**
      All 114 reachable baked states on mapped spots (7 presets × card + 12
      `#month` + 6 `#day`), each booted from a fresh document:
      • **Every card state is healthy and near target** — Sewers 36.4/38, First
        Peak 51.4/50, Second Peak 35.9/41, Jack's 32.9/37, The Hook 37.0/41,
        Sharks 26.3/36. A bare URL is fine at every spot. That is why this was
        never caught by the QA sheets.
      • **64 of 114 (56%) draw stage-median α below 10°** against targets of
        36–50°, i.e. a closeout. They are all `#month=` and `#day=` states.
      • **First Peak at `#month=january` (H₀ 1.245) is collapsed: α 1.0°
        against a 50° target, line z spanning 5→10 m over a 113 m stage.** It
        sits 0.015 m below its own threshold, at the deepest point of the
        pre-flip trough. This CONFIRMS the collapse already recorded in the
        `#month` CONTROLS row as the reason the global-January default was
        reverted on 2026-08-16 ("collapsed the peel at Sewers (α 38→5) and
        First Peak (50→1)") — the α 1.0 measured today is that same number. The
        new part is that it is not January-specific and not two-spot: it is
        **every month at First Peak**, and six of six spots have a threshold.
      • Sewers is the worst-hit: **all twelve months and three of six condition
        days** sit below 1.605, so `#month=` at Sewers is a closeout year-round.
      • `#month` remains OPT-IN and that is what contains this. The existing
        tests `no module-level default month overrides the per-spot card oceans`
        and `a month is applied only when the hash asks for one` are the pin
        that keeps the blast radius off the default view; do not weaken them.

      **NEXT — not a selection problem, so stop bringing selection fixes.**
      The pre-flip line is not a swash artifact (depth at the line measures
      1.5–3.2 m, a legitimate breaking depth) — it is a genuine inshore break on
      near-shore-parallel contours, while the post-flip line is the oblique reef
      line. The two are 27–295 m apart by `crestOffset()`. So this is the ROOT
      DEFECT (1c'-c.2's finding: the reef does not own the line) showing up as a
      function of H₀ rather than of site. Candidates, in order:
      (a) reef EXTENT (1c'-c.4) — if the wedge reached the depths a small swell
          breaks at, the reef branch would exist at low H₀ and there would be
          nothing to flip to;
      (b) an authorship declaration per §4.5 — the model may honestly say a spot
          has no surfable peel below its threshold instead of drawing a closeout
          and labelling it the site. This is a CONDITION-level call, not a
          line-level one, and it does not override physics on the quantity
          physics owns;
      (c) accept and document, which is the status quo plus this table.
      Do NOT retry: anchor band, density composite, onset merge, hysteresis on
      the baked line, global-optimal continuity, seaward/shoreward-most.
- [ ] 1c'-c.10 THE HIGH-α MECHANISM — **DEPRIORITIZED 2026-08-14, measured
      against the wrong defect.** `scripts/measure_alpha_regimes.mjs` splits
      the stage by whether the wedge actually lifts the bed under the break
      point: ON-REEF every spot hits its target within 3.6° (Sharks 34.8 vs
      36, with 7.8° of headroom to its own local Snell ceiling). The 28.4
      stage median is dilution by the 61% of Sharks' stage with no wedge under
      the line, plus a limiter-pinned stretch reading a spurious 68°. Rotating
      β reshapes the wedge where the wedge IS; it cannot touch either. The
      lever on the stage median is reef EXTENT — c.4 below. Keep c.10 parked
      unless a spot is ever wanted materially ABOVE its local ceiling.
      Original rationale, unchanged: literature says high α comes from
      NONUNIFORM contours — a ROTATING strike plus focusing. Real designed
      reefs do this: Narrowneck's arms rotate 85° offshore → 65° inshore, the
      stated principle being to hold peel angle constant by "gradually
      decreasing the reef angle β shoreward" (Mead, Black & Hutt 1998). Our
      wedge has ONE constant β.
      **CITATION UNVERIFIED**: that Narrowneck reference appears nowhere in
      `docs/research/` — SURF_SCIENCE_REFS carries Mead & Black 2001a/b/c,
      Hutt et al. 2001 and Mead et al. 1997, no 1998. Verify before it is ever
      used to justify a shape change (§2.3 already had one unsourceable claim
      withdrawn on 2026-08-13).
- [~] BREAK-LINE V AT SHARKS — CLASSIFIED, NOT YET RE-ROUTED (2026-08-14
      evening). Two of three layers landed:
      (1) INSTRUMENT: `stageAlpha()` excludes limiter-pinned stations
          (6abfc57), matching measure_alpha_regimes' classification exactly
          (15 stations at Sharks).
      (2) RENDERER: SECTION-GAP semantics per the standing 4.5 call — the
          bake flags pinned texels in the break texture's B channel
          (feathered over ~3 texels; the binary flags stay in `gapArr` for
          instruments via `breakGapAt`/lineProbe.gap), and `breakMask()` in
          model-glsl withdraws the zipper's breaking claim there: no crash,
          no zipper foam, the wave passes through unbroken. Depth's own
          permission (`gate`) deliberately stands. `#gap=0` is the A/B
          revert. Verified clock-pinned at sims 36/42/48: diffs confined to
          the gap's screen band; 19 gap stations x −88 → −52 (the ±1-texel
          endpoints widening is by design). MECHANISM, settled: across the
          bare-DEM stretch the near branch has no crossing, so
          nearest-to-previous teleports to the far branch and the slew clamp
          rams the teleport into a 16-station ramp at exactly 3.0 m/m.
      (3) OPEN — THE LINE ITSELF: the baked z still traces the V, so the
          face field anchored to `z - zb` shows a faint seam across the gap.
          Candidate: bridge zb linearly between gap endpoints for the
          RENDER anchor only (instruments keep the honest V). Also still
          open: whether reef EXTENT (c.4) removes the gap's cause outright.
- [ ] 1c'-c.4 DEAD DOWN-POINT THIRD: still a judgement, not a measurement —
      real point breaks shut down on the inside. If it stays, record it in
      MODEL.md; likely resolves with c.3.
- [x] 1d. M6p3 CLOSED 2026-08-13 (steps 2-4 landed, #psi DEFAULT ON, cg unified to gT/4π; spec "M6 part 3, closed out"). Superseded text follows: (sound onto Ψ, flip default) NO LONGER ride with the
      ensemble — judge a #psi-only default flip on its own merits (it holds α
      at 4.3° mean but raises spurious A-frames 3→5; steps 2–3 still open)
- Acceptance is now visual AND measured: drone capture shows a single-takeoff
  zipper; α HUD swing < ~5° for ±0.3 m H₀; spots distinguishable by their
  SURF (pairwise-RMSE instrument from the audit), not just coastline.
- [ ] HERO SCREENSAVER READ FAILED 2026-08-14 (10-second read of the hero
      state, sewers/drone/sim=42, full 1000×750 frame — the OG capture's
      source state). All four criteria fail:
      (1) no single wave reads as the subject — 3–4 parallel foam stripes
          read as static texture bands, nothing for the eye to land on;
      (2) crash direction illegible — no fresh→decayed foam gradient along
          any crest, no visible traveling breakpoint;
      (3) no curl locatable at drone altitude — the bright mid-frame teal
          band reads as shallows, not a wave face;
      (4) terrain reads generic coast — no 110° point turn, no cliff line;
          the kelp mottle reads as cloud shadow.
      The contrast budget is spent on deep-water kelp mottle (upper half)
      while the zipper is the least-differentiated stripe — the model knows
      more than the image communicates. Levers: the map-view slice
      (docs/MAP_VIEW_SPEC.md) as the place-identity layer, plus re-staging
      the hero shot (camera, light, foam freshness gradient) rather than
      more model tuning.
      PARTIAL PROGRESS 2026-08-14 late (edf91ca, #head/#pock): line-attached
      stripes carry a comet gradient behind #head, and the pocket footprint
      scales with H_eff (#pock, mechanism landed, unverified at altitude).
      VERDICT (same night, Andy, live A/B): "#head=0 is way better" — the
      comet default is OFF (#head=1 re-arms it). The mechanism stack (model
      cometFoam + aftermath thinning + post-threshold carve) stays in the
      code for iteration; whatever reads worse is in the tuning, not
      necessarily the idea. SUPERSEDED DEFAULT NOTE: a clean-load rematch on
      2026-08-14 restored #head=1 as the default; #head=0 remains the revert.
      FIDELITY PROBE 2026-08-15: `#look=current|foam|full` now isolates cellular
      foam material from material + lifecycle hierarchy + face/lip staging.
      The full state now keeps convergence sub-cusp, rejects DoubleSide fold
      undersides (the diagnosed source of the black manta/ribbons), darkens
      the surviving front face, and draws a fine crest-derived lip;
      matched Cliff captures and field stills are in
      `docs/research/PLEASURE_POINT_CAPTURE_2026-08-15.md`. Default remains
      `current` pending a live verdict. STILL OPEN: (a) the INNER re-breaking stripes have no along-crest clock —
      life.x anchors at the break line only — so they band uniformly and
      dominate wide frames; per-stripe lifecycle is the next mechanism.
      MECHANISM LANDED 2026-08-18 behind `#slife=1` (default OFF pending the
      live verdict): canonical clock `stripeAgeAt` in model-glsl
      (tSince + phaseLag/ω = time since this column's wave broke at the line,
      the phase-lagged copy of the zipper's along-crest age), read as a
      post-threshold GRID_FRAG carve (comet discipline, extended inward) —
      within-stripe freshness at T/3, stripe-to-stripe lag at 2.4τ. Verified
      2026-08-18: the rendered carve field matches the derivation r=0.995
      (twin instrument, scripts/measure_stripe_life.mjs); zeroing the carve
      removes the inner stripes entirely, so it multiplies exactly the pixels
      that band. Falsified along the way (recorded at stripeAgeAt and in the
      instrument header): a single unwrapped e-fold (every stripe lands on
      its floor), the model-side pre-threshold multiplication (invisible at
      set-peak clocks, crushes heads stacked with the carve), and four
      instrument variants (luma dilution, transect k-jumps, sawtooth vs
      linear fit, glint compensation via the foam-damped ripple field).
      (b) RESOLVED 2026-08-18 — kelp dark-wedge polarity (`#kelp=0` reverts,
      Track 1b entry below): upper-half mottle std down 41%/21%, break-band
      contrast ratio up at both mapped drone states. (c) the 4a'
      tide-area ratio (1.95x/2.17x) needs a capture_temporal re-measure
      under the deeper aftermath aging before the next conditions claim.
- **DECIDED 2026-08-11 (Andy): Sewer Peak's A-frame is canon-true** — the
  guides call it a bowly A-frame with rideable lefts. "A-frames = 0" applies
  to every OTHER preset; at Sewers an interior takeoff with leftCrests ≥ 1 is
  correct behaviour, not the defect. (V-fix status: LANDED parts 1–3 —
  reef cross-shore bound + break-line slew limit db61da0, branch-following
  crossing selection 6c4e2f6; teleports 46–180 m → 9.4 m, α on target 4/6
  unsmoothed. Residual: sharks α collapse (confirmed again in the 2026-08-12
  nose re-measure: 48.5 vs 66), thehook spurious A-frame, firstpeak α ~10° low.)

### Track 1b — scene identity (PROMOTED; parallel, independent of 1)
- [ ] MAP VIEW — wide topology mode. SPECIFIED 2026-08-14, not built:
      `docs/MAP_VIEW_SPEC.md`. Renders the place (platform, shelf edge, seven
      spots, per-spot break lines + reef-authority extent) and deliberately
      runs no wave model. Motivated by two measurements: the render patch
      (1280 m) is smaller than the point (Sewers→Privates 1556 m), and at the
      DEM's true elevation range the surf band is 7.9 m of 102 m — 7.8% — so a
      wide view at true scale spends its contrast on cliffs and the offshore
      drop. A free camera is NOT the gap: OrbitControls already ships. Blocked
      for publication on characterising the terrace/track-line DEM artifacts a
      wide frame exposes.
- [x] DEM extended to 9.4 km of coast (Cowell's → Bombora), patch extent
      doubled (1874939); extrapolation ramp moved into bedElevM, killing the
      rectangular tableland (8f74205)
- [x] Modeled-domain matte + world-collision clamp (9c08211; matte applies to
      land too f5221d7; bed mesh discarded within the swash band of the LIFTED
      waterline f74b9a3). A/B reverts: #matte=0, #noclip=1.
- [ ] Headland: the ~110° corner cannot appear in the per-spot re-centered
      coastline — build the real shoreline from data/osm (audit: no frame
      reads as Pleasure Point at any altitude)
- [ ] LAND SCALE CUES: add the cliff-top walking path and its fence/rail to the
      rendered land. Align the path to mapped geometry where available and keep
      the fence human-scaled and sparse enough to establish wave/cliff scale
      without becoming the focal subject. Verify from the Cliff camera against
      the 2026-08-15 field stills before adding more generic terrain detail.
- [x] Kelp wedge: DARK, tracking the reef — LANDED 2026-08-18 (`#kelp=0`
      reverts). The 2026-08-11 fix darkened the CLUMPS but at ~half coverage
      the sand-lane return still made the tongue read bright; now the canopy
      saturates over the depth band (clump thresholds 0.24/0.64 → 0.08/0.44)
      and the lanes take a mudstone bed albedo on the same gates/ramps.
      Measured at drone/sim=42: upper-half luma std 11.4→6.7 (sewers) /
      16.4→13.0 (secondpeak); break-band/upper-half ratio 1.97→2.20 / 1.88→2.11
      — the break line is now the brightest structure, releasing the
      upper-frame contrast the 2026-08-14 hero read said the mottle owned.
- [ ] Crowd scatter (sitting riders bobbing; near-free realism + rider scale
      calibration per VISUAL_GROUND_TRUTH) and cliff riprap/swash/houses
- [~] Hunt the vertical bake seam + fixed light wedge — HALF IDENTIFIED
      2026-08-18. It was never a BAKE seam. Every foam clock in the model is
      `mod(phase, 2π)/ω`, a sawtooth that snaps from T to 0 at each crest, and
      two of them draw seams: (a) `tSince`, whose wrap is a level set of
      `rayPhase` — a crest line, near shore-parallel after refraction, so it
      prints a straight hard edge sweeping shoreward (the 2026-08-18 live
      report); (b) the comet's line clock `life.x`, whose wrap is a level set
      in x — a genuinely VERTICAL hard edge, cometFoam jumping 0.845 across
      0.25 m at Sewers. Both fixed by `crestClockS` (`#wrap=0` reverts);
      measured on the drone hero frame at secondpeak/sim48, columns carrying a
      ≥60-level one-pixel VERTICAL jump 20.8% → 5.7%. Still open: the FIXED
      light wedge, which does not move and is therefore not this.

### Track 2 — CPU twin: ABANDONED for now (Andy, 2026-08-11)
No parity port. Consequences to carry honestly:
- [ ] rideMetric DEPRECATED as an acceptance instrument (it scores the
      pre-depth twin; the 0.81–0.87 ratios are self-referential). Acceptance
      moves to capture-based instruments (Track 6).
- [ ] Rider stays garnish behind its toggle; known to stand off the drawn
      surface under #m4 default — do not tune rider items until/unless the
      twin returns.
      MEASURED 2026-08-18 (`scripts/measure_rider_surface.mjs`; live-uniform
      JS mirror of the GPU height path vs the rider mesh's world position,
      instrument proved to 1e-3 m against still water and mesh motion).
      The sign is the opposite of the live read: the rider is not floating
      ON TOP, he is BURIED — board 1.3–2.7 m BELOW the drawn surface at
      secondpeak sims 36/42/48/54, head at or under it at all four, and he
      is invisible in three of the four captures. Blame, in order:
      (1) TWIN HEIGHT +1.9–2.1 m at every clock — model-js `oceanH` has no
      depth path, so `growSyn` peaks at the AUTHORED contour while the GPU's
      `growGeo` (shoaling + depth-limited breaking) peaks at the BAKED line,
      69–121 m away; the drawn wave is ~1.9x the twin's there. Deprecated
      rideMetric now reads 0.29–0.38 vs its pre-M4 0.81–0.87 — the twin no
      longer agrees with itself. (2) CHOPPY OFFSET 2–5 m (GPU displaces the
      source point 6.3–8.9 m shoreward, twin 2.2–6.8) — that is the
      "behind the crest" z-error. (3) SET PHASE: ZERO — the runtime P DOES
      carry the #arm anchor (matches anchored phase to 1e-4, misses the
      legacy phase by 1.3–1.7 m). #arm did not desync the rider; it raised
      env^2 at the house clocks from 0.02–0.16 to 0.88–1.00, so a height
      error that scales with env got 2.5–7x more visible. Independent
      corroboration that the anchor does what 6b's fix claims.
      RECOMMENDED IF EVER PICKED UP (not implemented, Andy unbothered
      2026-08-18): take rider VERTICAL from a live-uniform height sampler
      and keep m4RideSolve for (x,z) — it already sits on the baked line to
      the mm. The camera-aim precedent; ~120 lines, ~9 height evals/frame
      against the ~35 rayS evals u_setRef already spends. Explicitly NOT a
      constant shim (burial varies with env — MEASUREMENT_LESSONS 8) and
      NOT full twin parity (the foam path never moves geometry).
- [ ] sound.js keyed to the authored line (audio ~7–20 s late vs drawn crash,
      replica-derived estimate) — accept for now; revisit with a GPU-side
      break signal, not a twin repair
- [x] Camera aim via authored breakLineJS (5–9° error) — LANDED 2026-08-18:
      Cliff/Lineup/Drone (and their Tour legs) aim at the BAKED line's action
      centroid (stage stations, section gaps excluded via breakGapAt), smoothed
      first-order in SIM seconds (τ=6 s — a +0.7 m tide step moves the raw
      centroid 69 m in one frame at Second Peak; the camera glides ≤2.9 m per
      250 ms). Snap on preset switch; tracking stops when the user grabs the
      orbit. `#aim=0` reverts to the authored rigs; Follow untouched (the rider
      already rides the bake). Measured (scripts/measure_cam_aim.mjs, sim=42,
      `__pointbreak.aimProbe().errDeg` vs the raw centroid): drone 1.8–13.6°
      → 0.0°, cliff 1.9–18.9° → 0.4–0.8° across the six mapped spots
      (Privates had no bake then — authored fallback by design; mapped
      2026-09-02). sound.js stays on
      the authored line (its own Track 2 item above).

### Track 3 — direction becomes a condition (doc NOW, wire AFTER Track 1)
- [x] 3b DONE ALREADY (verified 2026-08-16, entry was stale): bakeBreakLine's
      cache key has carried `peelPhi` since the peel work (bed.js:912-914);
      `#swell=` was removed 2026-08-11 with a do-not-re-add note (main.js:1407);
      applyOcean carries `dp` as `state.swellDpObserved` (cdip.js:80). Nothing
      to do here.
- [!] 3-PREREQ FOUND 2026-08-16 — **the bank is authored at grazing incidence,
      so direction has almost nothing to modulate.** Inverting
      sin(α) = (c_b/c_s)·sin(θ_s) over the bank: sewers demands θ_s 56.9°,
      secondpeak 82.5°, thehook 88.0°, and firstpeak/jacks/sharks/privates
      demand sin θ_s > 1 — unreachable. A spot at its ceiling is at grazing
      incidence and sin() is FLAT there, so over the measured 25.0° D_p band the
      α swing is **0.8–3.0° at six spots and 12.5° at Sewers**. MODEL.md's
      "4–8° for every spot" is wrong in both directions; §2.6.2a added, §2.6.2
      and §2.6.4 rule 2 corrected, `tests/peel-ceiling.test.js` now pins both the
      demanded-incidence set and the bimodal swing (41/41 pass).
      **The 2026-08-13 retarget bought defensibility and spent the dynamic range
      3c exists to exploit.** DECISION NEEDED before 3c: re-anchor each α to a
      reference incidence inside the band (median D_p, θ_s ≈ 65–70°) so α sits
      BELOW its ceiling with headroom both ways — or accept that direction is a
      Sewers-only effect and scope 3c accordingly.
- [!] RE-ANCHOR AUTHORISED 2026-08-16 AND STOPPED, unexecuted. Carrying it out
      needs a reference incidence; deriving one from measured D_p through this
      repo's own phi_ref chain (validated: it reproduces MODEL.md 2.6.2's cos phi
      0.74->0.34 to within 0.01) gives alpha 17-29 deg across the bank against
      31-50 authored. Those are CLOSEOUTS — the bank is not what fails, the
      straight-contour identity theta_b = alpha is. It holds only when the break
      line follows the contours; here the contours ARE near-parallel (normal
      144.9-148.9 deg) but the break line runs along the POINT, oblique to them,
      and that obliquity is B_spot and is the whole peel mechanism.
      **So sin(alpha_max) = c_b/c_s bounds theta_b, not alpha** — which means the
      2026-08-13 retarget may have retargeted five spots against the wrong
      constraint. Recorded in MODEL.md 2.6.2a. NO PRESET CHANGED. B_spot is now
      the hard blocker for everything in Track 3, not an optional refinement.
- [!] B_spot DERIVATION ATTEMPTED 2026-08-16 — `scripts/measure_bspot.mjs`,
      `data/model/pp_bspot.json`, `docs/research/BSPOT_DERIVATION_2026-08-16.md`.
      The method is sound (stageAlongENU IS the NCEI contour tangent — verified
      against Sewer Peak's published 11.2 deg — so one rotation gives a compass
      bearing). **The line cannot supply one.** Perpendicular rms 23-50 m on
      113-312 m stages; end-to-end and TLS estimators disagree by up to 18.5
      deg; and the obliquity to the contour is **~0-5 deg, not the 30-45 the
      peel implies**. Cross-checked: these reproduce measure_alpha_profile.mjs's
      own bearing column exactly, so the measurement is right.
      **This also kills the 2.6.2a reconciliation.** That section proposed
      break-line obliquity as the reason alpha (31-50) exceeds what measured
      incidence gives (17-29). Measured, the obliquity is ~0-5 deg. So neither
      geometric route supports the bank; the 36-50 the HUD reports comes from
      the LOCAL FIT, whose window covers 10-28% of the stage — exactly what
      measure_alpha_profile.mjs's header warns certifies the fit, not the wave.
      Narrow reading only: alpha is a property of the fit, not of the line's
      global geometry. It does NOT follow that the render looks wrong — that is
      a VISUAL_GROUND_TRUTH/cam question this does not answer.
      NEXT: straighten the break line. `rms` in pp_bspot.json is the acceptance
      metric and is already instrumented. B_spot, and all of Track 3, waits on it.
- [ ] 3a. MODEL.md §2.4/§4.5 amendment NOW: split α into site character
      (authorship) vs incident swell direction (ocean state); per-spot
      compass→contour constants from PP_MAP_GEOMETRY tangent tables.
      Direction MODULATES the peel; the reef owns spot identity.
- [x] 3a diagnostic boundary LANDED 2026-08-28:
      `#direction=188…216` resolves CDIP `D_p` against each mapped spot's
      measured contour basis and drives Ψ from `k(15 m)·sin φ_ref`; authored α
      remains the reef target. This is an instrument, not 3c promotion: the HUD
      exposes the resulting target/derived disagreement while `B_spot` remains
      blocked by the break route's 23–50 m perpendicular RMS. The direction
      bounds also falsify one local frame: Shark's Cove at `D_p = 216°` resolves
      to 91.2° (seaward), so the phase arm declines and retains authored fallback.
- [ ] 3b. Mechanical hygiene (can land with the doc): bakeBreakLine cache key
      gains direction (latent stale-bake bug); #swell= dead knob wired or
      deleted; applyOcean carries `dp` into state (today the HUD announces a
      direction the model discards)
- [ ] 3c. Wiring (gated on Track 1): SC116 incident band ±15–30°, seasonal
      (winter wrapped-NW 203–209° vs summer direct-S ~191°) and
      period-structured (windswell ~215° vs groundswell ~192°); condition-day
      bundles gain a direction field; drift samples the seasonal distribution.
      Calibration set: the 16-month CDIP pull (audit doc, THREDDS recipes).
- [ ] 3d. User control (gated on Track 1c' + 3a–3c): add an **Incident
      direction** control to the Conditions drawer, expressed as the SC116
      nearshore true bearing the swell arrives from. Clamp to the observed 90%
      band **188–216°**, default/reference **194°**; named days set their
      period/season-appropriate direction and live mode uses observed `waveDp`.
      The value must remain ocean state (never rewrite site character or break
      location), preserve a right at every canon spot, and produce the expected
      monotone **4–8°** derived-peel swing across the full control range.

### Track 4 — conditions truthfulness
- [x] 4a. TIDE POLARITY RE-MEASURED 2026-08-13 post-retarget — CORRECT, the
      inversion does not reproduce. 32 frames over a 128 s set cycle at The
      Hook (identical sim clocks, drone rig): low tide −0.8 renders 1.28×
      MORE bright foam px than high +0.7 at L≥205 (1700 vs 1329) and 1.77×
      at L≥160 (8235 vs 4664). The 2026-08-11 "2.5× fewer" figure came from
      the frozen sim=42 lull single-frame (ROUND2 already flagged it) plus a
      pre-retarget build. Wiring live tide is no longer blocked on polarity.
- [x] 4a'. LANDED 2026-08-13 night (`#wwarea`, default ON; spec "Whitewater ∝
      broken area"). One excess-keyed boost in ocean()'s residue path makes
      per-point foam visibility tide-invariant, so pixels ∝ area emerges:
      low/high bright-px ratio 1.80×→2.66× at L≥205, 2.08×→2.62× at L≥160
      (pinned nadir rig; physical band 1.93–4.95×). Two falsified builds
      recorded in the spec: a tSince-free term prints the Ψ-frozen zone
      boundary (new `u_refrFrozen` uniform excludes it), and a steady
      in-zone bore field DILUTES the ratio (1.53×) — don't retry. Residual
      compression (Beer–Lambert brightening, gate nonlinearity) accepted.
- [ ] 4b. Wind as data (chop scalar + drift direction are compile-time now);
      sky state (sun visibility → glitter amplitude; marine layer default)
- [ ] 4c. Decide the live clamps (Hs 3.0 m / Tp 18 s) — surface or raise
- [ ] 4d. Season + conditions control panel: extend the responsive drawer's
      domain sections rather than creating a second UI/state system. Season
      shapes the ocean-state distribution (direction, period, size, wind),
      never the reef/site preset; named days, live conditions and eventual
      manual controls all write through the same condition application path.
      Gate the truthful surface on 3c and the tide-polarity fix in 4a.

### Track 5 — the reads (after Track 1 geometry)
- [x] FIRST PASS LANDED 2026-08-13 late night (`#crest`, default ON; spec
      "Track 5, first pass"): face darkening (steep-face Beer–Lambert path +
      sky-light shed — the audit's tone-inversion mechanism found: vDepth is
      the still-water column, so standing faces showed the sand return),
      pocket foam floor, and a fresh-foam white core CONFINED to the line
      (unconfined "fresh" measured null — every inner bore is fresh behind
      its own crest). Argmax-to-line discriminator: first-break frame 100%
      within 20 m; active frames improve; late-set frames gated on 6c.
- [~] Remaining foam gaps: aging texture (chunky→lace→gray) has a reversible
      renderer probe at `#look=foam`; material + lifecycle hierarchy is
      `#look=full`. Neither is default pending live A/B. Still open: the shore-normal
      streaks house texture (legacy/bore terms still carry it; the 4a′ boost
      already dropped it), swash-band brightness vs the head at low tide
- [~] Face/lip tuning from the Cliff camera against VISUAL_GROUND_TRUTH:
      deterministic sim 42/48/54/58 captures now remove the detached black
      fold undersides in `#look=full` and attach a thin crest edge to the dark
      front face. The diagnosed front-facing planar wall is also corrected in
      the full probe: approach convergence drops 0.42→0.22 while pocket-owned
      break sharpening stays intact, turning the sim-42 slab into a rounded
      slope without regressing the other captured clocks. Still open before
      any default decision: the lip lacks the field footage's aerated volume.
- [~] 2026-08-18: AERATED LIP landed behind `#lip=1` (default OFF pending
      Andy's live verdict). Live report (wide cam, surfer on): "feels like
      the wave is curling not the foam?" — the fold/lip displacement is pure
      geometry, every foam term paints the band BEHIND the line, so with
      #arm putting a cresting set on the line the naked glassy curl is on
      permanent display. Diagnosis first (scripts/capture_lip_ab.mjs +
      measure_lip_luma.py — model-anchored loci: head from m4Ride, line from
      lineProbe, projected through the live camera): at the hero drone state
      the lip band is NOT the brightest thing — sewers sim 42 lip 60.0 vs
      face 58.0, sim 48 lip 176.6 vs face 206.8 (the face wins). Mechanism:
      a vertex-stage mask on the fold's own variables — cusp parameter
      S = Sapp+Sover and applied throwMag normalized by face height
      (plunging curtain, BOTH faces of the thrown ribbon, which also covers
      the dark fold-underside facet class honestly) plus
      0.30·pocket·(1−plunge) (spilling crest crumble) — H_eff-scaled,
      section-gap masked, read post-carve in GRID_FRAG with #arm-metric
      freshness (85 m e-fold behind the head). OFF→ON numbers at the pinned
      clocks: CONTROLS.md `lip` row. Judge live from drone AND cliff before
      any default flip.
- [~] 2026-08-18: LIP OVERTURN as GEOMETRY landed behind `#curl=1` (default
      OFF pending Andy's live verdict), the vertex-path half of the same
      complaint ("the curl is a thin shell, not water with volume").
      DIAGNOSIS FIRST, and it moved the target twice.
      (a) Overturn was NOT missing. The model's h field cannot overhang — the
      forward pitch is a phase skew, `theta -= skew*sin(theta)`, and no
      reparametrisation of a single-valued h(theta) is multivalued — but the
      RENDERER already folds the mesh through the Tessendorf offset, and does
      reach S > 1 at Sewers. New instrument `scripts/measure_curl.mjs` +
      `__pointbreak.curlProbe` (reads the SHIPPED SURFACE_GLSL chunk back off
      the GPU as a fragment pass, so it scores the surface that ships, not a
      JS twin): the shipped build already produces multivalued lips.
      (b) The real defect is WHERE the height goes. `dropMag` subtracts up to
      ~3*hM AT THE POCKET, so the wave is flattest exactly where it should be
      tallest: median pocket crest 5.16 m against 8.3 m one station away on
      the same wave (Sewers, q=high, sims 36/42/48/54).
      MECHANISM: replace throw+drop with the classical BEND. Water above
      0.35*h_crest curves onto an arc of radius R = h_crest/mix(0.30, 2.60,
      plunge); `dz = dy*(1-cos th)/th`, `y = y_bend + dy*sin(th)/th`. Never
      lifts, preserves arc length (thickness = volume), overhangs where the
      face is steeper than 1/sin(th). NUMBERS (Sewers q=high): max bend 132
      deg, median pocket crest 5.16 -> 7.88 m, stray trough folds 20.4 ->
      14.2 m (S capped at the cusp), swash `goo 0 / breathe 5.96%` identical
      OFF and ON. Sharks (xi 0.45) moves 12 deg — spilling barely overturns,
      which is the xi contract.
      FALSIFIED, both measured, both noted at the call site: (i) a rigid
      ROTATION of the crest band about the crest line — a rotation lifts
      everything seaward of its pivot and the lift nearly cancels the falling
      h, so the crest rendered as a FLAT-TOPPED SLAB (crest 8.3 -> 12.4 m);
      narrowing the seaward tail did not fix it, because the lever is the
      mechanism. (ii) `smoothstep(0.95, 1.40, excessQ)` as the "past the
      limit" gate — AT the break line excess is ~1.0 by construction, so it
      evaluated to 0.03 exactly where pocket = 1 (Second Peak best station:
      pocket 0.99, overturn 3.4 deg). Linear `clamp(excessQ, 0, 1.5)`, the
      same idiom as sizeGate.
      STILL OPEN: the ~15 m median "overhang" the probe reports in BOTH arms
      is the documented trough-crease pathology (`lam = S/(a*k^2)` amplifying
      chop where the amplitude estimate bottoms out), not a lip — it is the
      next thing to fix if the fold is judged noisy. HOOK for #lip: `vCurl`
      (turns of overturn) is the honest key when #curl is on; the shipped
      `aerCurtain` reads `throwMag`, which #curl computes but no longer
      applies. Judge live from cliff AND lineup before any default flip.

### Track 6 — instrumentation (cheap; start anytime — now the acceptance path
### since the twin instruments are deprecated)
- [x] **CADENCE AUDIT RUN 2026-08-13** (first execution since the harness
      landed; spec "The cadence audit, finally run"). Clock proved bit-exact
      first (`--verify-clock`, mean |ΔLuma| 0.000). **Set cadence VERIFIED:
      120.5 s foam-residual / 120.8 s mean-luma vs 125.0 s authored, two
      estimators agreeing to 0.3 s.** Three defects surfaced, below.
- [x] 6a. GROUP SPEED — CLOSED 2026-08-18, VERIFIED BY MEASUREMENT. The
      original reading: authored LAM/2T = 3.00 m/s vs physical gT/4π =
      11.71 m/s; set band 375 m where it should be 1464 m (carrier control
      6.18–6.64 m/s matched LAM/T = 6.00). The FIX was already M6p3's
      2026-08-13 cg unification (69fd820, same day as the audit): setEnv
      (GLSL + JS twin), setupLiftM and the audio envelope all run gT/4π, and
      a grep audit (2026-08-18) finds NOTHING still carrying LAM/2T. What this
      item still owed was measurement — the 375 m band was measured BEFORE the
      same-day fix and never re-measured after. Done: capture_temporal gained
      a set-envelope propagation estimator ([2b] in the cadence report — the
      carrier control's phase fit pointed at dF, mean-removed rows), probe
      proven live per MEASUREMENT_LESSONS 2 through the new `#cg=0` A/B flag
      (re-arms the retired constant across GLSL + both JS twins; CONTROLS.md).
      Sewers cadence rig, 260 frames × 2 runs: under #cg=0 the envelope
      measures 2.91 m/s foam-residual / 2.48 m/s luma (R² 1.00) — the retired
      3.00 m/s to 3%, band 363/310 m, the audit's defect reproduced; at the
      shipped default the same rows read 9.42 / 6.27 m/s (R² 1.00/0.99) —
      3.2× faster, toward gT/4π = 11.71 with a declared low bias (the carrier
      control itself reads 5.61 vs 6.00 true; 3.1–3.2 m/s foam advection
      mixes into the dF bin). Set cadence 121.7–122.4 s in BOTH runs vs
      125.0 authored — the beat period at a fixed point is cg-independent,
      exactly as the unification note argued, so the fix moved the band
      without touching the verified cadence. M6 part 1 (S-form cusp) was
      already landed/corrected 2026-08-11; nothing of M6 parts 1+3 remains
      open. Spec: "M6 part 3, closed out" addendum.
- [x] 6b. RESOLVED 2026-08-18 — the discriminator ran
      (`scripts/measure_peel_visibility.mjs`, hero state sewers/drone/sim=42):
      **(a) is the root cause, (b) its downstream symptom, (c) refuted.** Over
      the rideable stage (x ∈ [−191, 66], stageAlpha 36.4–37.5°) the baked
      line's median local luma is 57.5 = the frame's **19th percentile**;
      brightest station 135.8, under the L≥180 foam threshold; at sim=48 the
      stage max (82.4) ≈ frame median (79.1) — nothing at the line to recover.
      All top-luma clusters sit 115–390 m SHOREWARD in 3–4 shore-parallel
      bore/swash bands (#1 at z=+153 m, luma 165), which is what the pixel
      detector fits — hence 4.3–8.8° at R²≈0. The ONE line-attached bright
      feature is a ~100 px peak-255 patch at the takeoff kink; the 38° arm
      downstream carries zero foam. Defect is #look-INDEPENDENT (same in
      current/foam/full), so the #look call and the arm fix are separable.
      Instrument checks: project↔unproject round-trip 0.000 m, look-at →
      frame center exactly, three cold loads bit-identical. Curiosity: at
      Second Peak the first bore band parallels the line's bump 30–60 px
      shoreward — geometry survives one band back; at Sewers it doesn't.
      Rig trap for future scripts: warm-page hash-only goto races the app's
      needsReloadForHash reload — navigate via about:blank between configs.
      DIAGNOSED AND FIXED 2026-08-18 (`#arm`, default ON). The peel-visibility
      instrument (scripts/measure_peel_visibility.mjs) settled the split as
      (a)+(b): at the hero state the line's stage-median luma was the frame's
      19th percentile with every bright cluster 115–390 m shoreward. The
      per-term probe (scripts/probe_arm_terms.mjs, a live-uniform JS mirror of
      the GLSL foam path) then found the kill factors, in order:
      (1) SET-PHASE STRANDING — the group envelope's spatial reference was the
      pre-M4 authored contour (s = 0); the emergent line sits 74–247 m seaward
      (s = −74..−247 at Sewers), and the 6a cg unification (3.00→11.71 m/s,
      2026-08-13) stretched the band pattern 3.9×, so the house clocks
      (sim 36–54) sampled a set NULL at the line: env 0.00–0.24, every
      env²-gated line term ≤ 0.055 — while the env¹-keyed swash residue kept
      the shoreward bands bright. Fix: setPhase() anchors the envelope to the
      LIVE line (u_setRef = stage-median rayS of the bake) with a set cresting
      there at t = SET_ANCHOR_S = 45 s. Cadence 1/Δf untouched.
      (2) TEMPORAL COMET TAIL — the head's along-line speed varies ~13×
      (43 m/s flank vs 3–8 m/s on the visible 40–70° arm), so the 2.5 s model
      tail and 9 s fragment carve collapsed to 8–20 m exactly where the drone
      looks. Fix: age converts to metres behind the head (age·ω/|dS/dx|),
      decayed on 55 m (model) / 110 m (carve) e-folds; α→0 still closes out.
      (3) ATTACHMENT WEIGHT — brk's −6..14 m inside ramp is 0.216 AT the line;
      the comet now carries its own ramp (full weight at the line, same
      reef/mask/depth permission via brkW).
      Measured (pinned drone, corridor max over z ∈ [z_b−6, z_b+16], stage):
      arm subset x ∈ [12,66] band-median pct 0.17–0.19 → 0.35–0.90, band max
      65.9–66.8 → 212–239, stations ≥180: 0 → 4–18 at every house sim;
      Second Peak's top cluster moved from +156 m shoreward to dz = −4.3 m
      (on the line). `#arm=0` reproduces the legacy image bit-exact
      (sim42 median 58.7/pct 0.21 = the 6b baseline); `#arm=anchor|tail`
      bisect. Known pre-existing exposure: the fold-underside facets appear
      at the tall V-bottom head whenever a set crosses it — same artifact at
      legacy sim=110 with #arm=0, so it is the documented #look=full fold
      class, not an #arm regression.
- [x] 6b FOLLOW-UP, THE HARD FOAM EDGE — RESOLVED 2026-08-18 (`#wrap=0`
      reverts, default ON as a defect fix). Live report: foam terminating
      against straight edges that "paint diagonally late in the wave's life",
      reproduced at `cam=lineup` (the low/close rig), sewers, sim 42/48.
      The prime hypothesis — the 128-texel break bake reconstructed by
      `mix()`, differentiated by the #arm metric tail's ±2 m stencil — is
      REFUTED. Station spacing at Sewers is 4.72 m, `dSdx` is smooth over the
      arm (max jump 0.013 per 0.25 m), and the bisect is unambiguous once its
      confound is removed: `#arm=tail`/`#arm=0` show no edge because at these
      clocks they show NO WAVE (flat water); `#arm=anchor`, `#gap=0` and
      `#head=0` all keep the edge at full strength. What the anchor did was
      make the frame legible enough for a long-standing seam to read.
      CONVICTED: the crest clock. `tSince = mod(θ, 2π)/ω` snaps from T to 0 at
      every crest, and the snap is a level set of `rayPhase` — with the swell
      refracted to ~8–11° that is a near shore-parallel straight line. It was
      only ever invisible while foam had decayed to nothing by tSince = T, and
      it has not for a while: residue/lace/area taus run 1.6–2.4·τ against a
      15 s period, and GRID_FRAG's `ageK` is not a decay but a 0/1 LOOK flip
      (erosion amplitude, threshold width, and a 2× aftermath multiplier).
      Measured with the probe_arm_terms twin at three stations across the seam
      (0.25 m steps): model foam 0.90→0.42, 0.93→0.48, 0.85→0.20 and shipped
      foamM 0.87→0.13, 0.89→0.16, 0.996→0.028. In pixels at the lineup rig,
      91.6% of frame columns carried a ≥60-level ONE-PIXEL row jump.
      FIX AT THE SOURCE: a crest does not inject foam along a mathematical
      line. `crestClockS` ramps the clock back to zero over the last
      CREST_WRAP_S = 2.4 s (≈14 m at c = Λ/T = 6 m/s) instead of snapping, so
      every consumer — amplitudes and look selector alike — is continuous at
      one place, for one smoothstep. Applied to ocean()'s tSince,
      stripeAgeAt's tSince, the model comet's `life.x` and GRID_FRAG's tSince
      and carve clock. AFTER: max Δ foamM per 0.25 m 0.745/0.723/0.968 →
      0.099/0.071/0.057; columns with a ≥60-level row jump 91.6% → 1.5%
      (sim 42) and 38.6% → 0.0% (sim 48); on the drone hero frame vertical
      jumps 20.8% → 5.7% (secondpeak sim48). `#wrap=0` reproduces the pre-fix
      frame bit-exact (identical p90/max/frac).
      NO 6b REGRESSION: arm corridor x ∈ [12,66] band-median pct
      Sewers 0.843–0.944 → 0.799–0.894, Second Peak 0.883–0.940 →
      0.920–0.996; band max identical to 0.1 luma at all eight configs;
      stations ≥ L180 7/3/16/6 → 8/5/17/6 (Sewers) and 12/11/14/14 →
      15/14/14/16 (Second Peak); top cluster stays within a few metres of the
      line. Cost: four smoothstep+multiply pairs on the foam path, no change
      to any interpolant or texture fetch.
      At the Second Peak lineup rig the same strip of far bands goes from
      18.3–21.7% of rows carrying a ≥60-level one-pixel VERTICAL jump to 0.0%.
      NOT FIXED, and deliberately: `#slife`'s `alongF` wrap (default OFF, and
      its own header declares the step as the stripe head), and the
      fold-underside facets at the tall V-bottom head, which are unchanged by
      `#wrap` and remain the documented `#look=full` class.
      NOT FIXED, and newly named: at `cam=lineup`/secondpeak/sim48 the loudest
      hard edge left in frame is the SPRAY PLUME MESH — a faceted white solid
      with polygon silhouettes, several metres across, sitting on the break.
      It is geometry, not a foam field, so `#wrap` does not touch it; it is
      the next hard-edge item if the low camera is going to be shipped.
- [x] 6c. RESOLVED 2026-08-13 late night — the "persists 4× authored" reading
      was INSTRUMENT SEMANTICS (spec "6c re-derived"). The Lagrangian tracker
      follows the bore, and what stays correlated in that frame is the
      band-scale foam structure riding a front that takes ~57 s to transit
      the zone — a 17–24 s co-moving e-fold is the front's coherent lifetime,
      not foam decay. Proof: churning the noise lattices left the correlation
      table bit-identical. The τ-governed quantity (Eulerian tail after
      passage) measures 2.7–3.7 s vs authored 5–6 — at or BELOW authored, no
      defect. Advection re-measured healthy post-4a′: +3.47 m/s vs front
      3.09, linear across separations (the old 5.50-vs-4.03 gap predates the
      area boost's advected texture). Kept from the investigation: aftermath
      lattices now advect shoreward (3.2/5.0/4.0 m/s) instead of creeping
      sideways — the live "foam from the wrong direction" artifact class.
- [ ] Temporal audit harness: N-frame captures → zipper speed vs Vp=c/sin α,
      set cadence (is the 3.4× group-speed error visible?), foam advection.
      The audit's biggest blind spot: every visual claim was one frozen frame.
      The 3.4× was RECORDED as an open defect with the numbers in the
      spec's M6 section (setEnv/setupLiftM 0.5·LAM/T ≈ 3.2 m/s vs shoaling
      gT/4π ≈ 10.9 m/s at T=14) — fixed by the 2026-08-13 unification and
      verified in pixels 2026-08-18 (see 6a above).
- [x] Swash standing check landed (c538dcf, scripts/check_swash.mjs): goo +
      breathe measured across a FULL set cycle, not one frame. Perf landed
      with it: quality tiers with auto-fallback — vertex-bound, not
      fill-bound (662c8c1, #q=), land-vertex wave-math skip with the
      threshold recalibrated to 6 m (758b137).
- [ ] Absolute scale from pixels: crest spacing in a drone frame vs
      dispersion — confirms LAM shoaling with no replica involved
- [x] Constant dedup DONE 2026-08-12: γ and G live in dispersion.js only
      (bed.js/model-js.js import), LAM exported from model-js.js (sound.js
      imports); the GLSL consts in model-glsl.js stay the GPU source of
      truth. Verified bit-identical lineProbe on Second Peak. Residue:
      section.js and scripts/capture_temporal.mjs still carry local copies.
- [x] Audit the two unaudited surfaces — DONE 2026-08-11 (ROUND2_FINDINGS):
      web/ is now DEPRECATED rather than fixed; the deployed essay predates the
      indicted config (m4Enabled=false, 2026-08-10 build) so its figures stand
- Phase 3 FIRST VALIDATION PASS below remains the project's largest honesty
  gap; the temporal harness is its prerequisite instrument.
- [x] Validation METHOD written up 2026-08-12: `docs/research/VALIDATION_PLAN.md`
      (observables, source ranking, pre-registration, how to read the outcome)
      and `scripts/measure_cam.py` (the observation-side instrument, with a
      motion gate). Conditions half is free — SC116 hindcast, 221k hourly
      records back to 2000. Still UNRUN: no residual measured against a real day.
- [x] Method lessons collected: `docs/research/MEASUREMENT_LESSONS.md` — read
      before trusting any measurement in this repo.
- [x] CLIMATOLOGY LANDED 2026-08-16 — `data/climatology/pp_cdip_climatology.json`
      + `build_cdip_climatology.py` + `docs/research/PP_CDIP_CLIMATOLOGY.md`.
      25 y hourly SC116, 218,975 QC-passed records, whole years 2000–2024.
      Single-peaked winter season: Jan Hs p50 0.86 m vs Aug 0.47 m; 21.5% of Jan
      hours ≥1.3 m vs **zero hours in Jul/Aug across 25 years**. Direction
      collimated to a 25°-wide band about 198.6 °T (R=0.989) with a 9.5°
      seasonal rotation — which SIZES Track 3a: the α-split answers to a 25°
      band, not a free direction input. Also settles the two consumer sources:
      surf-forecast ρ=−0.77 (inverted, direction-gated — falsified outright in
      December, agrees to 1.9 pts in August), spitcast.com ρ=+0.06 (no signal;
      rejected, not transcribed). Trap found: `waveTp` is band-quantised to 19
      values, use `waveTa`. NOT done: the 20-band directional spectrum
      (`waveEnergyDensity`/`waveMeanDirection`), which is the measured
      replacement for the invented two-component set beat.
- [x] SPECTRAL SET STRUCTURE 2026-08-16 — `build_spectral_sets.py` +
      `pp_spectral_sets.json` + `docs/research/PP_SPECTRAL_SETS.md`. **A negative
      result, and the honest one.** The 20-band MOP grid is 0.005 Hz through the
      swell range, so the smallest RESOLVABLE Δf is 0.010 Hz and MODEL.md's
      0.006 Hz is below the floor: this instrument can neither confirm nor
      refute it, and no processing changes that. Spectral width (ν, σ_f) looked
      like the continuous substitute — stable across sea state — and is a cutoff
      artifact: 6.1× swing across defensible band cutoffs, so 0.125 Hz says the
      model is 3× wrong and 0.090 Hz says it is nearly right. NOT published as a
      number; the sensitivity table is the finding. **Do not retune dF from it.**
      What IS established: (a) bimodality is a minority state that thins with
      size — 23.8% of all hours, 12.6% above Hs 1 m, 8.9% above 2 m (absolute
      level is threshold-dependent 3–39%, the trend is at fixed thresholds);
      (b) when two components exist they arrive within 11.4° (p90 23.4°), which
      MEASURES and vindicates the directionless scalar beat — drop any plan for
      a directional two-component model. Script self-checks closure (Hm0 vs
      waveHs, 0.0000 m over 221k records) and fails loudly if band weighting
      breaks.
      **RETRACTION, same day:** this entry originally claimed MODEL.md's
      parameter row was self-inconsistent (`Δf ~0.006 Hz` → 11.3 waves/set vs
      its own "sets of ~5–7"). That was an analysis error, not a defect.
      `setEnv` is the full envelope cycle INCLUDING the lull, so `1/Δf` is the
      set-to-SET period while "5–7" counts waves inside one set — half the
      cosine above `envS` 0.5 is 6.0 waves at the card values, and consumers
      square the envelope. Confirmed empirically by the temporal audit's
      **120.5 s measured vs 125.0 s authored** at Sewers (Δf 0.008), a 3.6%
      miss on the set-to-set period. MODEL.md **§2.5.1** added 2026-08-16 so the
      next reader does not repeat it.
- [x] MODEL.md housekeeping 2026-08-16 — §2.5.1 added (above); and the stale
      `MODEL.md 2.5 still quotes 0.2` follow-up in `model-glsl.js` setupPeakM is
      cleared, because §2.5 has said `0.3·H₀·envS` since the 2026-08-11 raise.
- [x] MONTH SELECTOR LANDED 2026-08-16 — drawer `<select>` + `#month=january…december`
      (CONTROLS.md). Sets **H₀ only**, from `pp_monthly_ocean.js`: the p75 of Hs
      at SC116, de-shoaled by the shader's own Ks convention so the renderer
      does not double-shoal what MOP already transformed. Percentile is NAMED in
      the HUD ("January · p75 climatology") — a stated editorial choice, not
      tuning. Period is deliberately not varied: measured interpolated spectral
      peak is 14.4–15.2 s in EVERY month (range 0.79 s, non-monotonic — Sep
      longest, Nov shortest), which also corroborates the card periods. A month
      restores the site card's T/chop/dF, overrides H₀, and leaves tide alone;
      month and condition-day are mutually exclusive in both directions. 34/34
      tests pass.
- [x] PERMALINK ROUND-TRIP LANDED 2026-08-16 — closes the boot-only-hash-params
      defect for the **control** half of the contract. Controls now write back
      (debounced 120 ms, `replaceState`, defaults omitted so a default view is a
      bare URL); hand-edits re-apply live; boot-only params typed into a URL
      survive control changes. Everything else stays boot-only by design:
      re-running `applyHashParams()` would re-bake the reef, re-arm audio and
      re-seed the sim clock. Split into `applyLiveParams()` so boot and hash-edit
      run the SAME code — the two drifting apart is how a permalink starts
      describing a view that is not on screen. Contract in CONTROLS.md;
      `writeHashParams`/`bootOnlyParams`/`needsReloadForHash` are pure and
      tested (39/39).
      Two bugs the live verification caught, neither visible in a static read:
      (1) coalescing was on rAF, which is SUSPENDED in a hidden tab — the same
      hidden-tab rAF trap that faked the `#cam=drone` failure on 2026-08-14;
      moved to a timer, since writing a permalink is not a rendering operation.
      (2) the reload guard inspected only the NEW hash, so hand-editing
      `#month=july&m4=0` down to `#month=august` applied live and left the app
      at `m4=0` while the URL claimed the default. The guard now compares the
      boot-only SET across the edit, in both directions.

Priority order (STATUS 2026-08-11, after the workflow sprint 6709530 —
superseded by the PLAN above, kept for landed-status history):
0. [LANDED 2026-08-11 — `setupLiftM()`/`setupPeakM()`/`wetSand()` in
   web/js/model-glsl.js: lagged asymmetric set envelope, 0.3*H0 peak, confined
   shoreward of the 2 m contour so the lineup and break line never feel it,
   waterline emergent via max(bed,water), plus the drying band the last set
   left. MODEL.md 2.5 still quotes 0.2 — doc follow-up.]
   WATER PULL-BACK, minute-to-minute (REDEFINED 2026-08-11 by Andy: "less
   excited about 20m cycle tide, more expecting minute to minute tide pull
   back"). Mechanism is wave SETUP/SETDOWN, not astronomical tide: during a
   set, broken waves push ~0.15-0.3*H_break of extra water level up the
   shore; in the lull it drains back. Drive a shoreward waterLevel term from
   the SMOOTHED, LAGGED set envelope (setEnv, 1/dF ~ 167 s — already the
   minute rhythm; drain slower than surge). Waterline is emergent
   (max(bed,water)) so the shoreline advances/retreats for free, and bigger
   days pull back further — another size cue. NOTE: this deliberately
   overrules MODEL.md section 5's swash/backwash exclusion — record the scope
   change in MODEL.md when it lands. Astronomical drift demoted to secondary.
1. [LANDED 1a/1c + foam tail + sound; camera fixed + Tour; conditions bank
   shipped — commits b34f031, 6709530. Screensaver entry:
   web-three/#cam=tour&drift=1. Critique NEEDS REVISION traces to M4/M5, not
   defects.] SIZE -> CURL & CRASH. [1a+1c LANDED 2026-08-11; 1b = M6 part 3 still
   open]. Delegated size audit: docs/research/SIZE_AUDIT.md — master finding
   is that the surf-zone surface height is H0-INVARIANT by construction
   (depth-limited amp = 0.5*gamma*dep), so size can only enter via gates
   until M4 moves the break seaward; also corrected the 2026-08-10 cusp
   claim (S = lam*a*k^2 = 1, not lam*k = 1 — the old "Q = 1.13" never
   cusped). Landed: S-form overturn + excess sizeGate + violence-in-metres
   + sound sizeAmp. Open tail ranked in the audit (foam block H0-free is
   #1). Original three couplings:
   (a) throw/drop/spray amplitude is H0-NORMALIZED (hN = h/(H0*VIS) in
       choppyPos) — a 2.5 m day curls exactly as hard as 0.7 m. Scale the
       violence by actual H in metres, keep SHAPE governed by xi.
   (b) M6 part 3 — LAM frozen at 90 m so steepness H/L FALLS inshore.
       The eikonal Psi bake in bed.js is the machinery.
   (c) breaking excess (Hsh/Hlim, already computed in ocean() for foam)
       never reaches Q — big days should cross the cusp earlier and harder.
   Honest physics note: Iribarren says bigger H0 -> LOWER xi -> more
   spilling. Big != barrels; the right DAY = barrels. Violence scales with
   H; hollowness comes from the conditions bank (below).
2. CONDITIONS PICKER + "good day" curator. All six knobs exist (H0, T,
   alpha_deep, tide, xi, dF). Author a small bank of named condition-days
   ("8 ft WNW groundswell, low tide", "3 ft summer windswell") and steer
   toward the good ones; web/'s cdip.js (MOP SC116 nowcast, CORS verified)
   supplies a "right now at Pleasure Point" live mode — port it to
   web-three. Idle mode drifts conditions over ~20 min so a parked screen
   sees a session, not a loop.
3. [LANDED: burial root-caused (station 210 past every stageEnd), Tour
   auto-cut shipped. Residual polish: small-day Follow framing.] CAMERA.
4. [LANDED 2026-08-11: re-measured (envelope already follows — growGeo gave
   depth the height cap; no envelope work needed), rider continuity solve
   shipped (model-js m4RideSolve; riding ratio 0.81-0.87 vs re-scan's
   0.19-0.44), default ON for mapped spots, #m4=0 escape hatch.] M4 -> M5.
Then: [LANDED 2026-08-11: M5 synthetic reef — taxonomy back, derived alpha
span 29.3 deg, clamp+determinism verified] -> M6 part 4 (explicit lip
geometry) if the fold still doesn't read after 1-3. Deferred: wipeouts, ride grammar,
rider-sits-low. Essay/figures: DONE, frozen.
Packaging: fullscreen page first; .saver/Electron later (Psychodeli
precedent) — do not decide now.

## Phase 1 — proof of read (web/ raymarcher — **DEPRECATED 2026-08-11**)
> web-three is the only renderer. Do not maintain the raymarch build; its
> `u_reefWin` breakage (wave never breaks) is expected, not a bug. The shared
> modules under `web/js/` — model-glsl.js, params.js, cdip.js — stay
> load-bearing. See CLAUDE.md "Repo layout".
- [x] v0 web build (web/): raymarched cliff view + ortho drone view, zipper +
      sets + sections + A-frame + presets + live SC116 fetch. IT READS.
- [x] Sets + lulls (two-component beat) — in the shared model (setEnv/u_dF);
      verified in web-three (set-phase bands in the drone view)
- [x] Sections (crest noise, secondary zippers) — u_sections pulls the break
      line seaward in patches; verified in web-three (The Slot, σ=0.5)
- [x] A-frame mode — abs(x) fold via u_aframe; verified in web-three (mirrored
      double zipper). Demoted from a named preset to a parameter on 2026-08-10:
      the wave that demonstrates it is on the west side, not this point.
- [x] Preset bank of seven on keys 1–7, imported by web-three from
      web/js/params.js; all verified rendering. NOTE: the original bank borrowed
      three west-side names (Cowell's, The Slot, Middle Peak); retargeted to the
      real Pleasure Point canon on 2026-08-10 — Sewers, First Peak, Second Peak,
      Jack's (38th), The Hook, Sharks, Privates.
- [x] Real-data stage profiles: OSM `u`/canon windows + NCEI equal-elevation
      contour fits drive the shared GLSL, JS surfer twin, and both renderers
      for the mapped sites; superseded 2026-08-10 — six of seven now carry
      surveyed profiles, and only Privates falls back to the synthetic stage
      (superseded again 2026-09-02: seven of seven, Privates on the truncated
      contour at 1.87 m RMS)

## Phase 2 — web-three (SPEC'D: docs/WEB_THREE_SPEC.md)
- [x] M0 grid + vertical displacement + shared model GLSL (extract model-glsl.js)
- [x] M1 shading pass: fbm detail normals, fresnel+glitter, subsurface, foam-in-surface
      — acceptance: 10 s capture evokes ocean (grade vs Surfline PP cam, not stills)
- [x] M2 horizontal choppy displacement -> pitching lip when xi plunges
      (choppy toward-crest offset + shoreward lip throw at the pocket;
      normals FD'd on displaced positions)
- [x] M3 surfer on the ride line — procedural low-poly rider + board
      (makeSurferMesh() in web-three/js/surfer.js), posed by the JS twin of
      the model (web-three/js/model-js.js: surferState + height + choppy
      offset + FD normal), Follow camera preset (V cycle, zoom ∝ 1/distance)
- [ ] M3+ swap the primitive rider for a CC0/Blender low-poly glTF — the
      makeSurferMesh() factory is the single swap point (keep the 'rider'
      child name; lean is applied there)
- [ ] M3+ surfer visibility: occlusion by foreground crests, silhouette
      legibility at distance, spray at the board
- [ ] M3+ ride grammar: takeoff (paddle -> pop), bottom/top turn linked to face
      shape, ξ-aware style (carves on mush, tube stance when plunging),
      kickout at closeout sections
- [ ] M3+ wipeouts: section outruns surfer -> fall + tumble in whitewater
- [ ] M3+ camera language: cut between rides, drone follow mode
- [ ] M3+ Psychodeli port: surfer as musical protagonist (rider = melody line
      over the wave's phrase)
- Surfline PP cam (ground truth): https://www.surfline.com/surf-report/pleasure-point/5842041f4e65fad6a7708807

## Phase 2b — substrate (PARKED with the TouchDesigner vehicle)
- [~] FFTOcean_V1.0.tox as deep-water substrate — parked. web-three displaces
      the grid from the model directly and gets depth from the NCEI seabed, so
      there is no substrate to composite over. Only revisit alongside TD.
- [ ] Iribarren-driven pocket geometry (spill fringe vs thrown lip) — still
      live; belongs to web-three, not to a substrate

## Phase 2c — real depth (landed 2026-08-10, docs/MODEL.md 2.2)
- [x] NCEI seabed as `u_bed`; depth = (MSL-NAVD88 0.905 m + tide) - bed
- [x] Green's-law shoaling + depth-limited breaking (gamma 0.78)
- [x] Shoreline/beach/cliff as `max(bed, water)`; cameras derive the cliff top
- [x] Forward pitch: phase skew proportional to breaking excess
- [x] **Swell direction — the frame fix (2026-08-10, MODEL.md 2.3).** theta_s was
      in the model card and in no uniform, so crests arrived shore-parallel and
      alpha was carried by tilting the BREAK LINE off the shore. Relative angle
      right, absolute orientation wrong: at Second Peak the line crossed the
      measured waterline at x = 70 m and ran 322 m inland by the end of the reef
      window, so the peel had ~120 m of water out of ~265 m of reef and the rest
      read as a shore-parallel closeout. Now the swell carries the angle
      (`rayS`) and the break line follows the measured contour: 56-119 m of
      clearance on every mapped preset, and rider p90 height went 0.78-0.88 ->
      0.91-0.99 of the available crest (Privates' 1.18 overshoot gone).
- [x] **Depth gate was a union, not a product (2026-08-10, MODEL.md 2.3).**
      `max(brkZip, gate)` let depth permission alone break the wave: measured
      25-40 m SEAWARD of the break line across the full stage, reef or no reef,
      so the peel drew on top of an already-broken field. Invisible under the
      old tilted line (the zipper mask covered everything, so the gate was
      redundant) and dominant once the line was correctly placed. Now
      `inside * max(reef, gate)` — shore break outside the reef survives,
      nothing breaks before the crest arrives. Edge tracks z_b + 4..5 m.
- [x] **Refraction — LANDED 2026-08-10 (MODEL.md 2.4), simple form.** alpha is
      the DEEP-WATER swell direction; swellPhi() refracts it once to breaking
      depth (sin(phi_b) = sin(alpha) * c_b/c0, h_b = H0/gamma). Crest bearing
      58 deg -> 8.6-9.6 deg on every preset; the crest field stays a plane wave
      so the zipper keeps its closed form; JS twin bit-identical. The full
      eikonal version (Psi table, depth-varying phi) was built and REVERTED —
      rider/audio/twin all assume constant phi. Kept for M6-someday in bed.js:
      bakeRefraction/psiAt/zcAtPsi/incidenceAt (verified 17.1 -> 9.4 -> 7.9 deg
      at Second Peak). Known cost, and M5's whole motivation: taxonomy dead
      (~9 deg everywhere), V_p 38-50 m/s, audio quiet (zipper stations ~534 m
      apart).
- [ ] **M6 curl — SPEC'D 2026-08-10, see WEB_THREE_SPEC.md "M6".** The lip
      machinery exists; three quantities are wrong. (1) Gerstner cusps at
      Q = lam*k = 1, i.e. lam = 14.3 m at LAM=90; measured Q max is 0.24-1.21
      and only Sewers crosses, so six of seven presets CANNOT curl at any
      tuning. Make Q explicit and drive it from the break criterion.
      (2) xi is authored 0.35-1.15 but measures 0.19-0.33 on the corrected
      submerged slope — all seven are spilling. Report both; keep authored
      driving the render until M5's reef makes the measured one mean
      something. (3) LAM is frozen at 90 m but should compress 107 -> 61 m
      across the surf zone, so modelled steepness FALLS inshore instead of
      rising. Parts 1+3 are independent of M4/M5 — do them first.
      Part 3 reinstates the eikonal Psi bake already sitting dormant in
      bed.js (bakeRefraction/psiAt/zcAtPsi), staged so the rider moves to
      u_surferPos before the default flips.
      **Part 3 STEP 1 LANDED 2026-08-11 (`#psi=1`, default off, water only).**
      Physics extracted to web-three/js/dispersion.js (pure, THREE-free) +
      tests/dispersion.test.js (9 headless tests). Second Peak crest spacing
      now 104 -> 55 m vs the frozen 90 m. Two spec claims corrected by
      measurement: the "Guo (2002)" formula in bed.js was not Guo (4.98% error
      vs the real form's 0.79%), and "steepness decreases inshore, which is
      backwards" is half wrong — it decreases inshore of the break in ANY
      correct model; the real defect is the approach ramp (1.35x frozen vs
      2.46x variable). Open: step 2 rider onto Psi, step 3 sound.js, step 4
      flip default. Under #psi=1 the rider drifts off the crests BY DESIGN.
- [ ] Rider sits low on the FAST presets (Sewers p50 0.18 vs Second Peak 0.41).
      Not sections (tested: sections=0 moves it 0.01) and not the frame.
      `faceOff` is a fixed 11+/-5 m, and the phase step that implies scales with
      cos(phi), so low-alpha presets sit lower on the face. Decide whether that
      is correct (you do ride lower on a steep wave) or wants phi-aware tuning.
      **2026-08-28:** those measurements predate the POV audit's signed-side
      correction. Both authored and M4 paths had subtracted the shoreward-
      positive offset, placing the rider 6-16 m seaward/behind the wave; they
      now add it and carry the same sign through `vz`. Re-measure this item
      before doing any phi-aware stance work.
- [x] **M5 synthetic reef — LANDED 2026-08-11, measured (spec section has the
      acceptance table).** Mead&Black wedge + ridge noise added to the decoded
      uint16 grid ONCE in bed.js (compositeU16, floor-quantized) — one
      augmentation surface; M4 line, depth gate, shoaling, refraction and
      shoreline all inherit. Fit loop <=5 iters per spot: derived alpha
      37.8-67.1 deg, residuals 0.2-1.3 deg vs targets, taxonomy span 29.3 deg
      (was ~0-4 without reef). Clamp holds: 0 deepened / 0 above -0.5 m
      NAVD88 / 0 dry posts touched, shoreline shift 0 m; deterministic per
      spot name (checksums match across loads). B = three-way bed mode
      (measured+reef / plane / measured; #bed=), HUD "alpha 58 deg target ·
      56 deg derived · reef synthetic". Honest gaps: V_p 4.8-10.0 vs the 5-8
      band (depth-limited c_b, not fit error — Sewers breaks in 3.8 m at H0
      2.2), rider p90 >= 0.9 only at Sewers (fixed faceOff vs oblique line —
      the phi-aware stance item above), sections shader hack NOT retired
      (model-glsl.js follow-up), fit/clamp npm tests deferred (bed.js needs a
      browser; reefAudit exports the invariants).
- [x] **M4 emergent break line — LANDED 2026-08-11, default ON for mapped
      spots (#m4=0 reverts).** breakLine(x) = the H0*Ks >= gamma*h locus,
      baked 128x1, rebaked on spot/H0/T/tide change only. Re-measure findings
      recorded in the spec's M4 section: the 75-133 m gap is gone as a
      constant but the locus swings ~200 m across H0 0.7->2.5 (the part the
      authored line cannot express — SIZE_AUDIT's fix); the amplitude
      envelope already followed (growGeo made depth own the height cap), so
      the whole build was the rider. Rider = continuity solve (model-js
      m4RideSolve): takeoff at the S minimum (mid-stage at Sewer Peak — the
      crossing splits left/right there; we ride +x), one crest followed by
      bisection, hand-off at the stage end, clamped to stage bounds. Riding
      face-height ratio 0.81-0.87 (acceptance >= 0.7; the old global re-scan
      measured 0.19-0.44 and teleported up to ~570 m mid-ride). Caveat for
      M5: derived alpha at Second Peak is ~0-0.3 deg mid-stage (DEM ramp) —
      the near-closeout M5 predicts is already visible.
- [ ] Handedness: a left is now the sign of the swell incidence rather than a
      structural assumption, but `swellPhi()` still clamps positive and no
      control reaches it. Sign-preserving clamp + slider range if a left is
      ever wanted (no Santa Cruz preset needs one).
- [x] Tide as a live control ([ and ]) -> the break point slides while the
      breaking DEPTH stays fixed; Privates-on-a-lower-tide falls out of this
- [x] Underwater: seabed as its own mesh, surface-from-below (Snell's window +
      total internal reflection), murk, and a deepening ramp past the finite
      NCEI patch (extrapolation, flagged as such in BED_VERT)
- [x] Bed A/B (B): swap the measured bed for its own least-squares plane —
      same depth scale and mean slope, structure removed (0.3-0.9 m rms,
      submerged-fit; the 2.5-3.8 m figure fitted across the cliff, corrected
      2026-08-10).
      Removing the reef collapses the peel; this is the causal demo.
- [x] Cross-section station along-shore (, and .)
- [ ] DEM land artifacts: cliff-top structures read as rectangular steps at
      7 m posts; decide whether to smooth land or keep it honest

## Phase 3 — today's ocean
- [ ] CDIP polling (Web Client DAT) → live T, Hs, direction, bandwidth
      (web/ already fetches and sets H0 and T only)
- [ ] "Right now at Pleasure Point" mode
- [ ] Real forcing via surfpy (MIT, Python, NDBC + WaveWatch III): decompose a
      measured spectrum into swell components at build time and emit a
      generated data file, same pattern as build_geo_profiles.py. Supplies real
      spectral components (the set beat is currently invented) and a MEASURED
      swell direction. Direction is no longer structurally absent — MODEL.md 2.3
      gave the model a real incidence angle — but its value is still authored
      (phi = alpha), so the model asserts the incidence its peel angle implies
      rather than reading one. Feeding a measured direction in is what turns
      alpha from an input into a consequence, and is still the prerequisite for
      the emergent break line in Phase 2c.
- [~] FIRST VALIDATION PASS — the largest gap in the whole project. Drive the
      model with a specific historical swell and compare breaking position and
      height against an independent estimate (a forecast API, or the Surfline
      PP cam for that date). Not rigorous validation, but it moves the claim
      from "looks plausible" to "agrees with something that isn't us on N
      days". Until this exists, every public artifact must keep saying
      unvalidated. PARTIAL 2026-08-15: one Pleasure Point webcam recording and
      contemporaneous condition snapshots are logged in
      `docs/research/PLEASURE_POINT_CAPTURE_2026-08-15.md`; the social render
      reproducibly matches the reported 17 s buoy period. This is not yet a
      validation pass: the afternoon recording's clean unique minute measures
      15.9 s and 16.6 s crest intervals (mean 16.25 s, strongest-transect
      recurrence r=0.942), consistent with its 16 s primary report. It is too
      short and viewer-repeated to estimate set cadence, and no breaking-position
      or face-height residual has been measured.
- [ ] PEEL ANGLE FROM THE USGS SHORE CAMERA — new 2026-08-13, and the thing
      that would settle 1c'-c.6. Literature search establishes there is NO
      measured peel angle for ANY Santa Cruz break (SURF_SCIENCE_REFS 2.3.1,
      verified by first-hand greps of OFR 2007-1270, the 2025 Save The Waves
      study, and the CCC seawall findings). But USGS OFR 2007-1270 — already
      this project's bathymetry source — pairs a YEAR of 5 Hz shore-camera
      time-exposure/variance imagery with surveyed Pleasure Point bathymetry,
      which is exactly the input class consumed by Wave Peel Tracking
      (Thompson et al. 2021, Remote Sensing 13(17):3372) and by the CNN
      breakpoint+crest detector (Atkin/McIntosh/Bryan, ICCE 2022). Deriving
      the first measured α at Pleasure Point from already-public data is
      tractable, is publishable in its own right, and is the only route that
      settles whether the ≥58° targets or the wedge is wrong. Cheaper and
      far more rigorous than the weekend drone footage, and it does not
      depend on the surf being good.

## M7 — subsurface view (PROTOTYPED 2026-08-14, not scheduled)

Two standalone mocks in `experiments/`, nothing wired into web-three. Full
record, measured cost, and the port checklist: `docs/WEB_THREE_SPEC.md` "M7".
Deliberately NOT jumping the queue ahead of the peel-angle retarget.

- [x] Establish it needs no new physics — orbital ellipses, bed scour `u_b`,
      and the flattening-with-depth read are all closed-form linear theory over
      fields `dispersion.js`/`bed.js` already carry
- [x] 2D cutaway (`experiments/aquarium-cutaway-mock.html`) — doubles as an
      essay figure
- [x] 3D lattice + underwater flight (`experiments/orbital-lattice-mock.html`)
      — submersion atmosphere, bed-collision clamp verified
- [x] Orbit rings BUILT, WATCHED, CUT — too dense to read; the moving dots
      carry the depth story alone. Don't re-propose without reading M7 first.
- [x] Cost measured with a real GPU timer query: submerged 0.51–0.96 ms GPU,
      *cheaper* than the aerial view (the opaque bed occludes the transparent
      surface). Dive is effectively free; the lattice is not the risk.
- [ ] Port: swap the synthetic wedge for the augmented bed grid + the Ψ/Snell
      bake (the mock hand-rolls a Snell invariant)
- [ ] Re-read the "barrel-interior POV camera" out-of-scope line if this lands
      — M7 is an instrument, not a hero camera, but it moves toward one

## Someday
- [ ] Web explainer essay (zipper math, interactive) — the aquarium cutaway
      (`experiments/aquarium-cutaway-mock.html`) is a ready figure for it
- [ ] Psychodeli+ port: zipper as musical-phrase primitive
- [ ] PointBreak.tox release on derivative.ca (needs the parked TD vehicle first)
