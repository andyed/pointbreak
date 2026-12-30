# A tour that follows the wave

Plan items: `bp-auto-director` and `bp-tour-transitions`. Written 2026-12-29 from the code at 27fae24. The two items touch the same few lines, so they share this spec.

## What the viewer sees

The screensaver runs. A set comes in and the camera is already looking down the line at the place it will break. The wave stands up and peels, and the camera stays with it. When the wave is spent, the view moves to another position, sometimes by gliding over the water, sometimes by going under it, and arrives before the next wave does.

Today the tour cuts every 24 seconds of simulation time through Drone, Cliff, Follow and Dive, whatever the wave is doing. A cut can land in the middle of a peel. All cuts are the same hard cut.

## What exists

- `web-three/js/main.js`: `TOUR_SHOTS`, `TOUR_CUT_S = 24`, the leg calculation `Math.floor(simTime / TOUR_CUT_S) % 4` in the frame loop, `cutToShot()`, the 0.5 s preset glide (`GLIDE_DURATION_S`, `activeGlide`), and the screensaver's break stepping and zoom.
- `web-three/js/model-js.js`: the model's state on the CPU. `setEnvAt()` gives the set strength at a place and time, `wavePhaseAt()` the crest's phase, `crestCrossing()` and `m4RideSolve()` where the head is on the break line and when a crest first meets it. `breakMask` marks the section gaps.
- `docs/CONTROLS.md`: Lookout and POV are measured cameras and stay out of the tour.
- El Niño Surfer:
  - `mavericks/src/tour-transition.js`: `TourTransition`, with path styles for climbing wide, sweeping, swooping and going under water; `clampUnderwaterY()` keeps the camera between the bed and the surface; `underwaterTourShot()` and `WAVE_WATCH` look up at a wave going over. The file also picks wildlife to fly past. The wildlife code does not come here.
  - `mavericks/src/camera.js`: `finishingTourWave()` keeps the shot on a wave until it is spent and hands over as the next face stands up.

**The item's notes are out of date on one point.** They name the game's AUTO camera (`autoPick`, `AUTO_EDIT`) as the donor. On 2026-12-19 that rotation of wide shots was replaced by one chase camera that changes its distance (`AUTO_BREATHE`), and the comment there records why: "players disliked the hard cuts". The parts to reuse are the tour's, listed above.

## Approach

**A schedule worked out from the model, not from a clock.** At a given simulation time, a pure function returns the current wave, its stage, the shot, and when the shot began:

    tourState(t, model) -> { wave, stage, shot, shotStart, next }

Stages come from values the model already has:

| Stage | Read from | Camera |
|---|---|---|
| Set arriving | `setEnvAt` rising at the takeoff | already in place, still |
| Peeling | the crest's crossing moves along the line | the shot holds |
| Shut or spent | the head reaches a section gap or the end of the line | release |
| Lull | set strength low, no head on the line | move to the next position |

Rules:

1. The move happens in the lull after a wave is spent. It never starts while a head is inside the picture.
2. A shot lasts at least 12 s of simulation time and normally one whole wave. If a wave is still running at 12 s, it holds.
3. If waves overlap so there is no lull, move when the outgoing head passes the last quarter of the line.
4. The move is one of four: glide wide, sweep along the line, drop in from above, or go under and come up. Use the shot number to choose, so the order repeats exactly for the same start time.
5. If the direct path crosses a house or the cliff, use the climbing path. `clearStation()` and the building outlines are already loaded.
6. Going under is allowed only where the bed is deep enough to keep the camera clear of both bed and surface.

Because the schedule is a function of time, pausing holds the shot, and jumping to a time gives the same shot as playing to it. `bp-time-scrub` depends on that.

**Rejected: keep the 24-second timer and add glides.** It is a much smaller change, and it would still leave during a wave.

**Rejected: pick shots live and remember state.** The page would show different shots for the same time after a jump, and captures could not be repeated.

## First slice

The schedule with the four existing shots and the existing 0.5 s glide replaced by one slower glide (3 to 4 s) in the lull. No new paths and nothing under water. This alone fixes leaving mid-wave and is enough to judge the pacing.

Second slice: the varied moves, then the underwater pass once `bp-seabed-under` has improved what is down there.

## Risks and limits

- Waves of one set can follow each other faster than a full move. The schedule has to look ahead by one wave; the model makes that cheap because the next arrival can be calculated.
- At Sewer Peak the crest meets the line in the middle and splits into a left and a right. The takeoff is the minimum of the phase along the line, as `m4RideSolve` already handles; do not assume the up-point end.
- The CPU copy of the model and the shader can disagree slightly. The stage only needs to be right to within about a second.
- A slow glide draws frames the presets never show, such as houses close up. The path check in rule 5 is needed in the first slice too.
- People sensitive to motion: with `prefers-reduced-motion` set, use a cut in the lull and no glide.

## How each criterion is checked

| Item | Criterion | Check |
|---|---|---|
| `bp-auto-director` | `events` | Node test on `tourState`: over ten minutes at each of the seven breaks, every move starts in a stage of shut, spent or lull. |
| | `hold` | The same test asserts the shortest shot is at least 12 s and no move starts with the head projected inside the outgoing frame. |
| | `measured` | The test asserts Lookout and POV are never returned. |
| `bp-tour-transitions` | `varied` | The test counts at least three different moves in any ten in a row. Then Andy watches five minutes of the screensaver on a television or a large screen. |
| | `measured-cams` | Same assertion as `measured`. |

## Open decisions

1. **Should the tour ever cut?** Recommendation: glide by default, and cut only for reduced motion. The game's players disliked hard cuts, and this page has no gameplay reason to need one.
2. **Is Follow still a tour shot when the surfer is off?** Recommendation: yes, it follows the breaking head. Check what it does with no surfer drawn before relying on it.
