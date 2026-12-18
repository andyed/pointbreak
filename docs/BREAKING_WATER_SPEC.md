# Configurable breaking water

Proposed v1 · 17 December 2026 · Pointbreak and El Niño Surfer

> **Out of date for El Niño Surfer (18 December 2026).** The game does not
> offer Breaking water as a setting. Andy rejected the Settings control on
> 17 December: "this shouldn't be a setting, should be part of the wave
> model." In the game each break states its own crest breakup, foam depth and
> wave spray, scaled by the day's wave size, and the player has no control and
> nothing is saved. The three channels, their limits and the link keys below
> still describe what was built; every statement that El Niño Surfer exposes
> profiles or fine controls in Settings is withdrawn, including the "El Niño
> Surfer integration" section. The game's current design is its own
> `docs/plans/BREAKING_WATER.md`.
>
> Whether Pointbreak should keep a viewer control has not been reviewed since.
> Treat the Pointbreak sections as a proposal, not a decision.

Give both products a **Breaking water** control. Start with **Original**. Choose
**Natural** or **Big Day**, then adjust **Crest breakup**, **Foam depth** and
**Wave spray** independently. A viewer can keep the ragged crest and deeper
foam while turning the extra spray all the way down. The same ride, swell,
wind, tide and camera continue through every change.

**Optical preview, 18 December.** Try
`web-three/#preset=jacks&day=big&waterCrest=100&waterFoam=100`.
Set either channel to zero to isolate the other. Foam depth shades
overlapping rolls within the existing material mask. The [bank tuning](../web-three/js/foam-rolls.js)
gives the fast walls larger clumps than the rolling pockets. The new
shader path drops out at zero. The existing `froth=0` diagnostic suppresses
the relief. No change to rider support, the breaking model or spray.

This is a design for real-time use. The private study of [36th Ave at
04:50](https://www.youtube.com/watch?v=HlsFcffM-y4&t=290s) used a dense patch
fixed to one shot, precomputed surface samples and half-speed simulation.
None of those dependencies belongs in either product. Keep footage, derived
frames and comparison exports in private QA. The separate lip-to-trough
curve proposal stays deferred.

## What each control changes

| Control | Visible change as it rises | Limit |
| --- | --- | --- |
| Crest breakup | Short pieces of the aerated rim lift, fray and fall at different times. | Keep the solid lip, launch point and peel timing fixed. A clean shoulder stays clean. |
| Foam depth | Attached rolls occlude and shade one another, then flatten to grey lace. | Use existing foam extent, support and age. No uniform whitening, floating beads or evenly spaced rows. |
| Wave spray | Staggered bursts overlap from crest to falling sheet to impact. Drops keep their launch momentum and drift with the wind. | Only eligible sources emit. Onshore wind suppresses the offshore veil. Impact spray can still occur. Leave board, rail, wake and craft spray alone. |

Zero means the product's existing rendering for that channel. At 100 the
channel reaches the strongest reviewed enhancement for that break and sea
state. **Big Day never raises wave height.** Even at 100 a waist-high day
must read as small. A silent source stays silent.

## Configuration contract

Both products implement the same small data contract locally. Pointbreak
owns the v1 names, profile values and example cases below. Keep the same
fixtures in both test suites. Each product owns its renderer, native quality
policy and per-break calibration. No sibling checkout or network fetch at
runtime.

| Profile ID | Label | Crest breakup | Foam depth | Wave spray |
| --- | --- | ---: | ---: | ---: |
| `original` | Original | 0 | 0 | 0 |
| `natural` | Natural | 50 | 55 | 35 |
| `big-day` | Big Day | 85 | 90 | 65 |

These are proposed tuning values. The prototype tested on/off switches.
Starting spray lower leaves room to see the face.

Store intent separately from the resolved strengths. For example, Big Day
with its additional spray removed is represented by

```json
{
  "version": 1,
  "profile": "big-day",
  "overrides": { "spray": 0 }
}
```

1. Start with Original. Use the product's saved selection where supported.
   A URL containing any valid water setting is a self-contained request.
   Resolve it from Original, independent of saved preferences.
2. Expand the chosen profile, then replace only explicitly set channels
   (`crest`, `foam`, `spray`). Preserve explicit zero. Accept finite decimal
   numbers, clamp to 0–100 and round to the nearest integer. Ignore blanks,
   non-numbers, unknown keys and unknown profiles. For duplicates take the
   last valid value. Ignore an unsupported stored version as a whole.
3. Convert each percentage to a fraction. Multiply by the product's reviewed
   local maximum and the existing section eligibility for that effect.
   Apply the device budget last. Never rewrite requested values on a quality
   change. If a source is unavailable, fall back to its original appearance.
4. Display **Custom** when values differ from the selected profile. Keep
   the base profile and just the differences. Selecting a profile clears
   all overrides. **Reset** returns to Original and clears saved overrides.
   Three resolved zeros always take the original rendering path.

Artists tune the maximum once per product, with optional sparse overrides
keyed by the existing break ID. Express rim relief and foam thickness as
fractions of local face height, and spray as a bounded burst rate per metre
per simulation second. Fall back to the product calibration for missing
fields. Reject negative or non-finite maxima. Never expose the calibration
table as ocean forcing or overwrite a saved preference when changing breaks.
Record the calibration revision alongside requested and effective values in QA.

### Links and expected results

Use `waterDetail` for the profile and `waterCrest`, `waterFoam`, `waterSpray`
for overrides. These examples specify future behavior. Triples are requested
percentages in crest, foam, spray order.

| Input | Result | Reason |
| --- | --- | --- |
| `web-three/#waterDetail=big-day&waterSpray=0` | 85, 90, 0 | Live ocean remains live. |
| `web-three/#preset=secondpeak&waterFoam=70` | 0, 70, 0 | Foam alone on the selected break. |
| `/?spot=pillar-point&waterDetail=natural&waterCrest=80` | 80, 55, 35 | One game link overrides a saved look for this session. |
| `?waterDetail=original` | 0, 0, 0 | Explicit baseline even on a device with Big Day saved. |
| `?waterDetail=natural&waterCrest=125&waterFoam=-2&waterSpray=bad` | 100, 0, 35 | Bounded input and per-field fallback. |

### Controls and persistence

- **Pointbreak** adds a collapsible group to the existing controls. The
  fragment is the persistence mechanism. Register all four keys in
  `VIEW_KEYS` and `ROUND_TRIP_PARAMS` in [url-params.js](../web-three/js/url-params.js).
  Parse at boot and in `applyLiveParams`, serialize via `currentHashSnapshot`
  in [main.js](../web-three/js/main.js). Keep [permalink rules](CONTROLS.md),
  live/day selection, pinned simulation time and unrelated flags intact.
  Editing these keys alone must never reload or restart the ocean.
- **El Niño Surfer** offers the same profiles and fine controls in Settings.
  Save deliberate menu changes locally. A query link is temporary and never
  overwrites storage on load. A user edit supersedes that link, updates its
  water keys where history writes are available and saves the new intent.
  A shared look includes an explicit base profile, including Original.
  Changing break or replay camera preserves the selection.
- Show numeric values, visible focus and accessible names. Support touch,
  keyboard and the game's controller navigation. Announce a quality limit
  separately from the selected look. Apply edits on the next rendered frame
  without advancing a paused clock. Keep an immediate Original comparison.

## Renderer contract

Read each eligible section from the host at simulation time. The inputs are
a stable wave and along-crest station identity, local surface and launch
positions, face height, tangent and travel direction, phase, foam coverage
and age, contact state and wind. These are logical inputs. They can stay on
the GPU. Never read back a full surface or infer break timing from pixels.

1. Anchor overlapping scales of rim detail to the wave in metres. Vary width,
   phase and lifetime by station. Fade relief into the existing foam boundary.
   Use only froth and spray for silhouette changes over rideable water.
2. Give the front relief where foam already exists. Stagger growth, merging
   and collapse along the front. Preserve dark openings between folds.
   Fade small detail with projected size before it aliases.
3. Generate candidate births from wave ID, station, source and simulation
   time interval with a private seed. Evaluate each at its birth position.
   Carry motion through flight and fade on expiry or water contact. Increasing
   intensity adds candidates without reshuffling existing ones. Do not stack
   a second full veil or impact emitter over an existing pass.
4. Freeze on pause. On seek or retry discard stale state and reconstruct the
   active lifetime window from the same seed and host history. If history is
   unavailable, suppress the affected enhancement until valid samples exist.
   Never advance effects on wall time or consume the ride's random stream.

### Pointbreak integration

Keep [the model](MODEL.md) and [surface queries](../web-three/js/surface-query.js)
authoritative. Use the existing crest clock, [foam field](../web-three/js/foam-field.js),
[materials](../web-three/js/shaders.js) and [wind-driven veil](../web-three/js/crest-veil.js).
Reuse the attachment and shading work in [breaking foam volume](../web-three/js/breaking-foam-volume.js)
where its inputs are available. Separate any optical code needed by the
normal build from the experimental body geometry.

**Never turn on `#breaking=1` as a side effect.** That build also switches
section and rider behavior. Verify both builds independently. Preserve
existing diagnostic disables and the original shader variant at zero.
Use the existing quality tiers and respect `#q=`. Reduce fine droplets,
then distant foam detail, then rim subdivision. Keep source timing stable.
Avoid a permanently denser ocean grid.

### El Niño Surfer integration

Use the game's own wave columns, contact geometry, foam history and wave
emitters. Keep the board, danger cues and lip readable through the tube
and at low camera angles. Preserve rider contact, collision, judging,
input and replay data. The companion implementation plan lives in the
El Niño Surfer repository at `docs/plans/BREAKING_WATER.md`.

## Acceptance and rollout

1. **Baseline and isolation.** Capture Original, each channel alone, all
   three together and each channel removed at identical seed, clock, view
   and quality. Original must match the unmodified build on the same device
   and allocate no additional active passes. Toggle profiles during playback
   and while paused. Test every link above plus reset, back and forward.
2. **Motion review.** Repeat the 04:47–04:51.4 comparison at the study clock
   and also review at normal simulation speed. In the private 132-frame
   study the median fine outline variation was 0.39 px before, 1.42 px
   after and 1.20 px in the footage at 1280 px panel width. Use that
   measurement only to spot over-smoothing or excessive jitter in this shot.
   Review foam clumping, clean gaps, attached impacts and continuous spray
   in motion. A matching outline alone cannot pass the review.
3. **Generalization.** Check Second Peak on a small day, a large breaking
   set, Sewers close and cliff views, offshore and onshore wind, and a lull.
   Repeat one fixed ride per break at two differently sized game breaks
   using the companion plan. Scrub, change camera and replay at 30 and 60 fps.
   No floating foam, camera-locked noise, stale bursts or altered ride result.
4. **Cost.** Compare three matched 60-second runs after warm-up on desktop
   and a phone. Log median and p95 frame time, tier, draw calls, active
   particles and memory. Proposed gate at fixed quality is at most 10% p95
   overhead versus Original while meeting the host target. Test adaptive
   quality separately. Pointbreak retains its 22 ms median target. If cost
   is too high, reduce detail or fall back to Original and show the limit.
5. **Ship independently.** First land the resolver and baseline checks, then
   each isolated effect, then controls and matched review. Keep Original as
   default until each product passes its own visual, behavior and device
   checks. A product-level disable must force Original without erasing
   settings. Reconsider defaults separately after review.
