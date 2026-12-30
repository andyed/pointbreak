# Pausing, stepping and scrubbing the wave

Plan item: `bp-time-scrub`. Written 2026-12-29 from the code at 290b829. No timing or pixel test was run for this spec.

## What the viewer does

They see a wave throw, press Space, and drag a thin line at the bottom of the picture back two seconds. The same wave rebuilds and they step it forward a frame at a time. A half-speed button plays it slowly. The bar hides again when they let go.

## What exists

- `web-three/js/main.js`: `state.paused` and `state.speed` (`#speed=`, 0 to 4), with `simTime += dt * state.speed` as the only place the wave clock advances. `setSim(t)` on `__pointbreak` jumps the clock and resets the foam. `#sim=` sets the starting time. Space pauses.
- `web-three/js/foam-field.js`: the foam that stays on the water. It is a 256 x 256 texture that carries last frame's foam forward, so it depends on what was drawn before. A jump clears it and re-runs 48 steps of 0.5 s, which is the previous 24 s.
- The wave itself, the open sea and the section shapes are calculated from the time alone.
- El Niño Surfer's replay bar (`mavericks/src/replay.js` and the replay controls in `mavericks/src/main.js`) has the timeline, frame steps and half, normal and double speed. It plays a recording, so the controls carry over and its storage does not.

## The problem to solve

The first criterion asks that scrubbing back redraws the same wave "to the pixel". The water surface can do that today. The lingering foam cannot:

- During play the foam advances by each frame's own duration, so two plays of the same ten seconds on machines with different frame rates give slightly different foam.
- After a jump the foam is rebuilt from only the last 24 s. The slowest foam fades with a time constant of up to 32 s, so about 47% of what was there 24 s ago should still be showing, and the rebuild starts without it.

Two jumps to the same time do give the same result, because both rebuild the same way.

The camera's aim also eases toward its target over simulation time. The criterion allows a fixed camera, so this does not block it.

## Approach

**Advance the foam in fixed steps, and keep copies.**

1. Give the foam its own step of 1/30 s of simulation time. Each frame runs as many whole steps as are due. Play and rebuild then follow the same sequence, and the result no longer depends on the frame rate.
2. While playing, keep a copy of the foam texture every 2 s of simulation time for the last 60 s. A copy at 256 x 256 in half-float is about 0.5 MB, so 30 copies are about 16 MB of graphics memory.
3. Scrubbing to a time restores the copy before it and runs at most 60 steps forward.
4. Outside the kept minute, rebuild as today, from further back: 90 s leaves about 6% of the slowest foam unaccounted for. Say in the code that this is close, not exact.

The bar covers the last 60 s only. That matches what the viewer wants, which is the wave they just saw, and it is the range that can be exact.

**Rejected: record video or frames.** It would replay pixels, but the camera could not move while paused and the memory cost is far higher.

**Rejected: calculate the foam from the time with no memory.** The foam drifts and stretches with the water; a formula for that would be a second, different foam.

## Controls

| Action | Key | On screen |
|---|---|---|
| Pause or play | Space (already) | button |
| Back or forward one second | Shift + , and Shift + . | drag the bar |
| One frame while paused | , and . are taken by the wave-section slider; use ; and ' | two small buttons |
| Half, normal, double speed | none | one button that cycles |

Check `docs/CONTROLS.md` before fixing any key. In the Free camera, D and S already belong to flight, so their usual shortcuts do nothing there; new keys must avoid WASD, E, Q, Z and the arrows. The bar appears on pause or when the pointer nears the bottom edge, stays under 48 px tall, and is not shown in the screensaver or the essay's embedded views.

## First slice

Fixed foam steps, the one-second and one-frame keys, and a test that two jumps to the same time match. No bar yet. This proves the hard part and is useful for captures straight away.

Second slice: kept copies and the bar. Third: speed button and touch.

## Risks and limits

- At double speed on a slow phone, more foam steps are due per frame. Cap at four per frame and slow the simulation clock with it, or the foam and wave separate.
- Changing the foam's step changes its look slightly, because the current rate is the display's. Compare one frame at the set peak before and after at 60 Hz.
- Sound follows the wave clock. It should mute while the bar is dragged.
- If a setting changes (break, tide, height) the kept copies are no longer valid and must be dropped. `buildFoamFieldConfigKey()` already reports such changes.

## How each criterion is checked

| Criterion | Check |
|---|---|
| `deterministic` | Headless capture on the development Mac, Metal, fixed camera: play from 40 s to 60 s, capture 50 s on the way, jump back to 50 s, capture. Every pixel is equal. Repeat with the page throttled to 30 frames a second. |
| `rate` | Unit test: 1 s advanced as 30, 60 or 120 frames gives the same number of foam steps. A search of the code finds no other constant tied to a frame rate. |
| `keys` | Drive each key in a browser with the Free camera and with Cliff selected, and check the clock moved by the stated amount. Capture the bar at 390x844 and measure its height. |

## Open decisions

1. **Is the last minute enough?** Recommendation: yes. The date and hour controls already cover longer jumps.
2. **Should the bar be offered in the drawer only, or also appear on pause?** Recommendation: on pause, because that is when it is wanted.
