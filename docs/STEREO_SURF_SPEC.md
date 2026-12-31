# Hearing the wave from where you stand

Plan item: `bp-stereo-scene`. Written 2026-12-29 from the code at 27fae24. Nothing was listened to for this spec.

Andy asked on 2026-12-20: "have we fully imported our stereo sound?" and then "add the full stereo to roadmap".

## What the listener hears

On the cliff with headphones, a wave starts breaking up the point on one side. The crack of the lip arrives a moment after it is seen. A band of rushing water follows the breaking section across and settles into a broad hiss as the foam spreads. Turning the camera around swaps the sides. Going under turns it to a low, close rumble.

## What exists here

`web-three/js/sound.js` has four noise voices, one for each of four crests. Each has one filter and one left-right position at the point where that crest is breaking. There is a low bus and a limiter. Under water the filter drops to 300 Hz. All of it is synthesised; the repository has no recordings. Sound is off until the viewer turns it on.

What that cannot do: a crest breaking in two places is one voice at one position; spray, rush and impact are the same noise; nothing arrives late.

## What this needs

- **Placing.** Each breaking section adds its energy to left and right for each layer. Spray sits at the lip, rushing water at the foam front, and impact where the lip lands.
- **Delay.** 340 m/s in air and 1,500 m/s in water, with the section read at the time the sound left it, so jumping to a time still works.
- **Two ears.** Each ear gets the same material at a different offset and rate, so the two sides are not copies. All of it is made in code.

## Approach

Three parts:

1. **The voices, `web-three/js/surf-voices.js`.** The audio graph, built once, with synthesised noise only.
2. **A new reader, `web-three/js/surf-sample.js`.** Every 4 m along the break line it asks this model: has a crest reached this station (`wavePhaseAt` against the clock), is this a section that breaks (`breakGapAt` in `bed.js`, already passed to the rider as `P.gapFn`), how strong is the set here (`setEnvAt`), how plunging is it, and how long ago did it break. It returns a left and right pair for each layer.
3. **`sound.js` keeps its public functions** (`setAudioEnabled`, `toggleAudio`, `updateAudio`) and its limiter, and calls the new reader. Nothing else on the page changes.

Every quantity is read at `t - distance / speed`, never from a queue of events, so pause, jump and a changed speed all stay right.

**Rejected: more voices like the present four.** Eight or sixteen positioned noise voices still give one kind of sound and still have to be assigned to sections by hand.

**Rejected: the browser's 3D panner.** It needs one node per source. Summing by ear puts any number of sections into a fixed set of nodes.

## First slice

Three layers only: lip, rush and impact, with left and right and the delay in air. Turn it on with `#sound=scene` beside the existing sound so the two can be compared at the same moment. Then under water, then foam ageing, then the tube.

## Risks and limits

- **CPU time.** The present code solves for crest positions by repeated halving for each voice each frame. Every 4 m over a 400 m stage is 100 stations and up to four crests. Reuse one phase value per station per frame, and update at 30 times a second, not at every frame. Measure it: no figure exists yet.
- **Sides.** The picture is mirrored for some breaks. `updateAudio()` already takes the screen's right-hand direction for that reason. Keep using it, and test a left and a right.
- **Speed.** At `#speed=0.5` the sounds should come half as often and at the same pitch.
- **Loudness.** Many summed sections can be louder than four voices. Match the average level against today's sound at Cliff before anyone compares them, or the louder one wins.
- **Recordings and the licence.** This repository is open source and has no samples. Any recording added is released under this repository's terms.

## How each criterion is checked

| Criterion | Check |
|---|---|
| `two-ear` | Node test on the reader: a section to the right of the camera gives more right than left, turning the camera round reverses it, and two sections on opposite sides both stay audible. Then Andy listens on headphones at Cliff and Drone. |
| `layers` | The test moves one stage at a time and asserts that each layer's position is the lip, the foam front or the landing, and that impact comes after spray at a fixed station. |
| `delay` | A station 340 m away is heard 1.0 s after one at the camera. Under water the same distance takes 0.23 s. Inside the tube is checked by ear. |
| `default-off` | Existing behaviour. Load the page and the essay and assert that no audio context exists before a click. |

## Open decisions

1. **Recordings or synthesised sound only?** Recommendation: synthesised only for the first version, then compare with the recordings on headphones. That keeps the licence question out of the way until the recordings are shown to be worth it.
2. **Does this replace the four voices or sit beside them?** Recommendation: replace them once Andy prefers it, and delete the old path. Two sound systems would need levelling forever.
