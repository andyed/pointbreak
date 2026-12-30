# Today's wind on today's waves

Plan item: `bp-wind-data`. Written 2026-12-29 from the code at 290b829 and from the public weather services as they answered that evening.

Andy, 2026-12-10: "What about wind?" and "yes, NE is offshore and clean. can we bring in the wave spray now?" On 2026-12-13: "so what woudl it takle to make pleasurepoint sim pull live data (say daily) and then render accordingly?"

## What the viewer sees

The live view opens on a morning with a light north-easterly. The water is smooth and spray lifts back off the crests. The line of conditions says "wind NE 2 m/s, Watsonville airport, 7:53". By afternoon the wind has gone to the west, the surface is rough and there are whitecaps outside. On a day when the station reports no wind, the line says "typical wind" as it does now.

## What exists

- `web-three/js/wind.js`: `windState(time, break)` returns one record with speed, direction, chop, whitecaps near and far, spray and direction on the stage. Today its speed and direction come from a table of typical wind by month and hour (`data/climatology/pp_wind_hourly.js`, from offshore buoy 46092).
- `setClock()` and `syncSun()` in `main.js` are its only two callers. They feed the chop, the whitecaps and the crest spray.
- `shared/cdip.js`: the live swell, with a saved copy for when the network is down, and a badge that says how old the reading is.

So the place to add observed wind is one function, and the rest of the picture follows from it.

The `one-state` criterion is still partly open. The small ripple texture and ten of the open-sea wave trains keep the direction they were written with, whatever the wind says.

## Which station

Checked on 2026-12-29:

| Source | Where | From a web page? | Verdict |
|---|---|---|---|
| National Weather Service, Watsonville airport (KWVI) | on land, about 17 km east | yes | use |
| NOAA buoy 46092 | offshore, Monterey Bay | no, the server does not allow it | keep for the typical table |
| NOAA tide station 9413450 | Monterey harbour | yes, but it has no wind product | no |

The service returned about 500 observations covering four days. 22 had no speed and 26 had no direction, so gaps are normal. Speeds are in km/h.

Watsonville is inland and flat. Its wind is not the wind on the water at Pleasure Point, and at night it is often calm when the sea is not. The page must name the airport.

## Approach

1. Add `shared/nws-wind.js` with `fetchCurrentWind()` and `cachedWind()`, shaped like `cdip.js`. Request the latest few observations and take the newest one that has a speed. Accept it if it is under two hours old.
2. Give `windState()` an optional observation: `windState(time, break, observed)`. If one is supplied and fits the time, its speed and direction replace the table's. Everything after that line is unchanged.
3. Ease from the old wind to the new over about a minute. The sea does not change in one frame.
4. No direction and a speed under 1.5 m/s means calm. No direction with more speed means variable: keep the typical direction and say "variable".
5. Turn the ripple texture and the ten wave trains to the wind's direction. This closes `one-state`.

Observed wind applies only in live mode and only when the clock is on the present. A past date uses the recorded wind if `docs/DAY_REPLAY_SPEC.md` supplies it, otherwise the typical wind.

**Rejected: a small server that reads the buoy.** The buoy is the better place to measure. A server is a new thing to run and pay for on a page that has none.

**Rejected: a forecast model at the exact point.** It would be available everywhere, and it is a forecast. The criterion asks for a station record.

## First slice

Steps 1, 2 and 4, with the conditions line. Chop, whitecaps and spray respond without any change to a shader.

Second slice: step 5, which changes the open sea's look and needs before-and-after captures. Third: easing.

## Risks and limits

- **Fetch.** `fetchFactor()` cuts an offshore wind to 40% at the break and was tuned for a buoy's wind. An airport on land already reads low. Applying both may leave the water too smooth. Compare a week of the airport's record with the same week at the buoy before choosing a correction, and write the choice down as an assumption.
- **Changing a permalink's look.** Links with a date keep the typical wind. Only live views change.
- **Privacy.** The request goes from the viewer's browser to a government service, as the swell request already does. It carries nothing about the viewer beyond a normal web request.
- **Failure.** If the request fails, the page behaves exactly as today and the line says "typical wind".

## How each criterion is checked

| Criterion | Check |
|---|---|
| `one-state` | Node test: change the observed direction by 90° and assert that every wind-driven uniform turned. A search finds no other wind direction constant in use while a clock is running. |
| `live` | Browser on the live view: the station name, speed and time on the page match a direct request made in the same minute. Repeat with the network blocked for that one address and confirm the fallback text. |
| `glassy` | Recorded at 4ae2771. The unit test for zero wind must still pass with an observation of zero. |

## Open decisions

1. **Is an airport 17 km inland acceptable as the live wind?** Recommendation: yes, named on the page. It is an observation from today, which the typical table is not.
2. **How old is too old?** Recommendation: two hours, then fall back to typical.
