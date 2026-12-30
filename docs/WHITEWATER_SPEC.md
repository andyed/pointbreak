# Broken water that looks like broken water

Plan items: `bp-whitewater-body` and `one-foam-definition`. Written 2026-12-29 from the code at 27fae24, the second curl jury's report and the bore study. Nothing was captured for this spec.

Andy, over the summer: "foam can be seen diagonally painting late int he waves life, anything we can do? distracting" (2026-08-18); "getting better, but foam still seems bolted on" (2026-08-25); "foam still feels like a little bug walking the wave tip (breaking foam)" (2026-09-10).

## What the viewer sees

The lip lands and a thick, rough roll of white pushes along behind the breaking point. It is dull white and lumpy, with grey in its hollows and no sparkle. It stays more than half as tall as the wave for several seconds. Behind it the white sinks, breaks into patches, and thins to lace with dark water showing through. It looks like one material from the lip to the last streak.

## What is wrong now

The second jury (`docs/research/CURL_JURY_2_2026-09-24.md`) put this first, in every seat: "the broken water is a flat white plane with streak sprites at Sewers, and blurred streaks with leopard patches and specular glitter at the cliff". The footage shows "matte, opaque, lumpy white that ages into a soft foam field".

The report also gives a size: the roll in the footage stays 0.5 to 0.65 of the wave's height for 7.5 s. The rendered one collapses to a 2 to 3 pixel line within about three wave heights.

`docs/research/BORE_2026-09-24.md` found why. The band of foam called the bore moves at 2.4 m/s on a spilling day while the wave it belongs to moves at 4 to 5 m/s, so it falls behind at about 1.7 m/s and ends up on the back of the wave.

## What draws foam today

| Layer | File | Colour and age |
|---|---|---|
| Foam on the wave and near water | `GRID_FRAG` in `web-three/js/shaders.js` | its own white, mixed about a dozen times between lines 3056 and 3163; age from `foamAge` |
| Foam that lingers | `web-three/js/foam-field.js` | no colour; two fade times, 3.8 to 8 s and 12 to 32 s |
| Clumps | `web-three/js/foam-rolls.js` | shading on the first layer |
| Falling sheet and splash | `shaders.js` near lines 3648 and 3737 | two more whites |
| Tube lining | `web-three/js/tube.js` near lines 378 and 463 | two more whites |
| Solid foam pieces | `web-three/js/breaking-foam-volume.js`, `breaking-foam-material.js` | another white; only with `#breaking=1`; up to 258,048 triangles |

So there are at least six definitions of white and three clocks. Tuning one layer leaves a visible edge against the next, which is a likely cause of "bolted on". That link is a reading of the code and has not been tested.

## Approach

**1. One white.** Bring over `mavericks/src/whitewater-light.js`. It is two short functions: how much light reaches foam facing a given way, and what colour foam is at that light. The game wrote it on 28 December because its foam, its landing splash and its spray "each had their own colour and their own answer to the sun, so where they met they read as three things". Every row in the table calls it, and none sets its own white. Copy the game's rule and its test: no shader multiplies foam colour itself.

**2. One age.** Add one function, `foamLife(place, time)`, in `shared/model-glsl.js` beside `breakerLifecycleAtX`. It returns how fresh the foam is, how much is web, and how long since the break. The fade times move there. The first layer, the lingering layer and the solid pieces all read it.

**3. Move the roll with the wave.** `#bore=1` already draws a roll that stays with the front. The jury's report says it "passes the site test, costs composition until item 2", item 2 being this material. Finish the material with `#bore=1` on.

**4. Roughness and greyness.** Take out the streak sprites and the sharp highlight on dense foam. Put lumps of about a tenth to a third of the wave height on the roll, with grey in the hollows. As it ages, lower the lumps and open holes.

**Rejected: make the solid foam pieces the default.** They add a quarter of a million triangles to a page whose cost is geometry, and the material is the complaint. Keep them as the opt-in close view until step 1 has made their colour match.

**Rejected: a whole-picture filter to soften the foam.** Andy raised it: "it feels like a foam / post process pass could go a long way on aesthetics?" It would also soften the lip and the reef and leave the glitter's cause in place. Return to it if steps 1 to 4 are not enough.

## First slice

Step 1 at the two jury cameras (Sewers close and Second Peak cliff), as a before-and-after at the same moments. It touches many lines and few ideas, can be judged from still frames, and makes later steps cheaper.

## Risks and limits

- **Every registered picture changes.** Figures and the social image use this foam. Keep the change behind `#white=1` until Andy has seen the pair, then make it the default and delete the flag.
- **The foam must not decide where waves break.** Extent and timing keep coming from the model's breaking state. The `authority` criterion is a code check as much as a visual one.
- **The dark lip and face.** Brighter foam next to the pocket can flatten the hollow. Compare the pocket's contrast in the pair.
- **Frame time.** Steps 1 and 2 should be close to free; step 4 adds noise lookups to a shader that covers most of the screen. Measure at the Drone camera on the development Mac.
- `#breaking=1` shares the shader through `#ifdef BREAKING_BODY`. Check both builds.

## How each criterion is checked

| Item | Criterion | Check |
|---|---|---|
| `bp-whitewater-body` | `jury` | Repeat the second jury's captures and seats with the same script (`scripts/capture_curl_jury2_matrix.mjs`). Then Andy watches it moving; stills cannot show a crawling streak. |
| | `authority` | `tests/surface-authority.test.js`, plus a review that no new code sets a break start or end. |
| `one-foam-definition` | `one-clock` | Change the one fade constant, capture at the same moment, and confirm that all three layers changed. A test fails if any other file holds a foam fade time or a foam white. |

## Open decisions

1. **Is `#bore=1` switched on with this work?** Recommendation: yes, together and not before, as the jury advised. This settles one of the three flags in `curl-promotions`.
2. **Does the Breaking water control stay?** Recommendation: remove it here as in the game, and let each break's waves set the amount. On 17 December Andy said of the game's version, "this shouldn't be a setting, should be part of the wave model." Andy has not ruled on this page.
