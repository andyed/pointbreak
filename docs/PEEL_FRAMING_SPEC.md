# Framing the breaking wave on every screen

Plan item: `bp-peel-framing`. Written 2026-12-29 from the code at 290b829. Nothing was captured or run for this spec.

## What the viewer sees

Someone opens Pleasure Point on a phone held upright. The wave that is breaking is in the picture, large enough to read, with some unbroken shoulder ahead of it. Turning the phone sideways, or opening the page on a very wide monitor, keeps the same wave in the picture at a similar size.

Today the presets are framed for a landscape window. Every preset sets a vertical field of view, and `resize()` changes only the aspect ratio, so an upright phone keeps the height of the picture and loses its sides:

| Preset | Vertical field of view | Horizontal at 16:9 | Horizontal at 390x844 |
|---|---|---|---|
| Cover | 28° | 48° | 13° |
| Cliff | 30° | 51° | 14° |
| Lineup | 32° | 54° | 15° |
| Drone | 50° | 79° | 24° |
| Dive | 62° | 94° | 31° |

These are geometry, calculated from the preset values, not measurements of a rendered frame. On 2026-12-10 the tour's drone leg was seen as "a dark, mostly empty frame at 390x844" (item notes).

## What exists

- `web-three/js/main.js`: `CAM_PRESETS`, `bakedCoverAim()` (the point on the break line where the head is at the set peak), `updateAim()`, `resize()`, `cutToShot()`, `applyCam()`. The tour's wheel zoom also writes `camera.fov`.
- `web-three/js/camera-framing.js`: `coverScale()` moves the Cover camera with the drawn wave height; `clearStation()` keeps the cliff camera out of buildings. Pure functions with tests in `tests/camera-framing.test.js`. New framing maths belongs here.
- `scripts/measure_cover_aim.mjs`: finds the live breaking head from the shader's own `pocket` value and projects it through the page camera. It measures one aspect ratio.
- El Niño Surfer, `mavericks/src/camera.js`: `titleFov(H, d, aspect)` picks a field of view from the wave height, the distance and the aspect so both the wave's height and a stated length of the wall fit; `fitFov(fov, aspect)` caps the horizontal view at 16:9; `sizeScale(H)` moves closer to small waves. All three are small and depend on nothing but numbers and THREE's degree helpers.

## Approach

Add one function to `camera-framing.js`, called whenever a shot is posed and whenever the window changes shape:

    frameShot({ fov, aspect, distance, waveHeight, wallLength }) -> fov

1. **Wide windows.** Above 16:9, use `fitFov`: the horizontal view stops growing.
2. **Upright windows.** Below a landscape aspect, open the vertical field of view until the breaking head plus a stated length of wall fits across the picture, as `titleFov` does. Stop at a limit. Showing the full landscape width on an upright phone would need about 92° for Cliff, which bends the wave, so the target is the breaking section and not the whole landscape view.
3. **Aim.** On an upright screen, aim at the head and not at the middle of the break line. `bakedCoverAim()` already returns the head at the set peak.
4. **Zoom multiplies on top.** The screensaver zoom keeps dividing whatever field of view this returns.

Work out the final value after any smoothing of the aim. Clamping first and smoothing second lets the head slide out of frame during the glide.

**Rejected: a second set of camera positions for phones.** It would double the presets that need checking at seven breaks, and a tablet or a half-width window falls between the two sets.

**Rejected: moving every camera closer.** Cliff, Lookout and POV stand where a person could stand. Lookout is a measured position and must not move or be re-aimed.

## First slice

`frameShot` for the four tour shots (Drone, Cliff, Follow, Dive), with the 16:9 cap applied to every preset except Lookout and POV. Extend `measure_cover_aim.mjs` to take a list of window sizes and preset names, and print a table: break, camera, window, head in frame or not, wave height as a share of picture height. That table is the review material.

Second slice: Cover, Lineup and the opening view of the essay's embedded frames.

## Risks and limits

- Opening the lens shrinks the wave. If the head is in frame but tiny, the criterion passes and the picture is still poor, so the table must report size.
- More sea in the picture can cost more on a phone. No phone figure exists yet (`bp-phone-benchmark`). Frame time is dominated by grid density, measured on 2026-08-12 as 4.37 ms at full, 2.00 ms at half and 0.90 ms at a quarter on the development Mac.
- Figures and QA captures use fixed 16:9 windows. The function must return the preset's own value at 16:9, or every registered capture changes.
- Follow sets its own lens every frame, so it needs the function called inside `computeFollowPose`, not only on a cut.

## How each criterion is checked

| Criterion | Check |
|---|---|
| `portrait` | The extended script at 390x844: the head projects inside the frame at the set peak for Drone, Cliff, Follow and Dive at all seven breaks. Then one look by Andy on a phone. |
| `wide` | Unit test in `camera-framing.test.js`: at 21:9 and 32:9 the horizontal view equals the 16:9 value. |
| `size` | Already recorded for Cover (a4cbeef). Report the wave's share of picture height for a small month and an overhead day in the same table, for the other cameras. |

## Open decisions

1. **How much wall should an upright phone show?** Recommendation: start from the game's value (3.2 wave heights across 85% of the width) and set it by eye from the table's captures.
2. **What is the widest allowed vertical view?** Recommendation: 72°, the game's limit, so the first slice reuses a value already in use.
