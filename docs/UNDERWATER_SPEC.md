# What is under the wave

Plan items: `bp-seabed-under` and `bp-kelp-from-naip`. Written 2026-12-29 from the code at 27fae24. Nothing was captured for this spec; what the present view looks like is taken from the item's own status notes.

Andy, 2026-12-10: "our underwater experience and seabed floor seem weak compared to elnino, what can we import?" and, the same day, "fix the camera, invest in underwater".

## What the viewer sees

The camera goes under at Second Peak. Low, flat ledges of mudstone run away into green water, broken into blocks, with sand in the gaps. Kelp stands in groups where the real canopy is, leaning together as each wave passes and leaving open lanes between. Light moves over the rock. Looking up, a wave crosses overhead as a bright shifting ceiling, white where it is breaking.

## What exists here

First pass, 9e3a105 (2026-12-10): the Dive camera; one rule for how light and colour fade with distance (`UNDER_GLSL` in `web-three/js/shaders.js`); an underwater path in `BED_FRAG`, with rockiness taken from the survey's slope and curvature; and 5,200 kelp plants drawn as single ribbons (`KELP_FOREST_*`). The `bed` criterion was met there: it is the same surveyed bed the waves break on.

Listed as open in the item: "the kelp is sparse single stems, the bed is bright and low in rock-to-sand contrast, no light shafts."

Where kelp may grow is decided by `kelpMask()`: a depth band from about 1.2 to 8.5 m, broken into patches by noise tuned by eye against an aerial photograph. The patches are plausible, and they are not where the real patches are.

## What the game has

| File in `mavericks` | What to take | What to leave |
|---|---|---|
| `src/dolphin/seabed-detail.js` | The Steamer Lane rock profile: colours, slope range, ledge style and sand depth for flat-lying mudstone, the same kind of shelf three miles west. The outcrop shape `reefOutcropGeometry()` and its placing by slope. | The moving 192 m patch of seabed. Pleasure Point already draws its whole bed. |
| `src/dolphin/seabed-flora.js` | `floraGeometry()` for kelp with several stems and blades and for surfgrass; the sway that weakens with depth; the rule that plants stop short of the surface. | The per-break tables and the experimental breaks it imports. |
| `research/steamer-lane/kelp_canopy.py`, `KELP.md` | The method for finding canopy in public aerial images with a near-infrared band: canopy reflects near-infrared strongly, foam and glare do not. | Its coordinates. |

Both source files import the game's spot list, its water settings and five unreleased breaks. Copy the functions named above into a new file here. Importing the files whole would bring all of that with them.

## Approach

**Contrast first, then plants, then their real places.**

1. **Rock and sand.** Put the Steamer Lane profile's values into this repository's bed shader. Darken the ledges, let sand fill the low ground, and lower the light that reaches the bed with depth. The profile's own comment says the heights are surveyed and the look is an estimate from mapped geology; carry that sentence over.
2. **Low outcrops.** One instanced shape, placed where the survey shows a steep or ridged bed, under 1.05 m high and never in less than 2.2 m of water. They must not appear in the shallow zone where waves break, because the wave model does not know about them.
3. **Kelp with body.** Replace the single ribbon with the game's several-stem geometry close to the camera and keep the ribbon far away.
4. **Real places.** Run the canopy method on the public imagery for Pleasure Point, write a coarse grid of canopy cover with the image date and source, and have `kelpMask()` read it. The noise remains, inside the measured patches only, to break up cell edges.

**Rejected: bring the game's seabed object across whole.** It rebuilds a small patch of bed around the swimmer. Here it would be a second floor over the surveyed one, and the `bed` criterion rules that out.

**Rejected: a painted seabed texture.** It could look better in one view and would show a bed nobody surveyed.

## First slice

Step 1 only, at Second Peak, with the present picture and the new one side by side at the same moment for Andy. It is the cheapest step and it addresses "bright and low in rock-to-sand contrast", which affects every underwater frame.

## Risks and limits

- **The mask is shared.** `kelpMask()` also darkens the water seen from above and calms small ripples. Moving the patches changes the look of every camera. Do step 4 as its own change with above-water captures.
- **Vertices.** The page's cost is dominated by geometry, not by pixels. 5,200 plants with several stems each is a large addition, so use the full shape only near the camera and measure on the development Mac before and after. The Dive camera is the only one that should pay for it.
- **Imagery is one day.** Canopy grows and is torn out by winter swell. Name the date. The aerial program flies every few years and mostly in summer.
- **The survey's points are about 8 to 10 m apart** in the main grid. Ledges finer than that are drawn, not surveyed.
- **Sunbeams** in the game belong to its fish schools at one offshore bank. Leave them for later.
- No fish, seals or birds. Animals stay in the game.

## How each criterion is checked

| Item | Criterion | Check |
|---|---|---|
| `bp-seabed-under` | `bed` | Recorded at 9e3a105. Repeat `tests/underwater.test.js` after any change to the bed shader. |
| | `flora` | A script samples the plants drawn and reports the share standing in cells the imagery marks as canopy. The page or credits name the image source and date. Then Andy looks at Dive at Second Peak and one other break. |
| `bp-kelp-from-naip` | proposed in the plan | The grid file states its source address, image date and thresholds, and the script rebuilds it exactly from the saved image. Overlay it on the image and look. |

## Open decisions

1. **Does the tour go under before this is improved?** Recommendation: no. Do step 1 first; the underwater tour move is the second slice of `docs/TOUR_DIRECTOR_SPEC.md`.
2. **May the kelp be drawn from a single year's image?** Recommendation: yes, with the year shown.
