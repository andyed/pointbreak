# Going back to a day at Second Peak

Plan items: `second-peak-season-replay` and `bp-swell-archive`. Written 2026-12-29 from the code at 290b829 and from the public data services as they answered that evening.

Andy's words for it: "I went out to Pleasure Point, you know, and I had a good day. And if I could go back in the simulator and play that day again, that would be interesting."

## What the viewer does

They pick a date and an hour. The page shows what was recorded then, in one line, such as:

    Sat 14 Nov 2026, 8 am · 0.9 m at 14 s from 201° · tide +0.3 m · wind not recorded

The reef runs with those numbers. They move the clock to 3 pm and see the same bed with the afternoon's tide and swell. Copying the address bar gives a friend the same day and the same waves.

(The numbers in that line are an example of the layout, not a record.)

## What exists

- **A date already moves the tide, the sun and the season.** `setClock()` in `web-three/js/main.js` takes a time and sets the predicted tide, the sun, the typical wind for the hour and the typical swell for the month. So `#date=` today shows an average November, not that day.
- **The live reader.** `shared/cdip.js` fetches the newest record from the SC116 model output (15 m of water, about 150 m off the break) and `applyOcean()` applies it. It reads only the last record and does not keep a history.
- **The path from a reading to a wave.** `derivedOceanForcing()` and `setDerivedH0()` in `main.js` turn a height at 15 m into the model's input, and say so when the spot needs a larger wave than was reported.
- **Repeatable waves.** The wave sequence is a function of the simulation clock and the settings, so the same settings and starting time give the same waves.

## The data is reachable from the page

Checked on 2026-12-29:

| Source | Covers | Records | Usable from a web page |
|---|---|---|---|
| CDIP `SC116_nowcast` | 1 Apr 2025 to now | 15,316 hourly, no gaps in the time axis | yes |
| CDIP `SC116_hindcast` | 1 Jan 2000 to 31 Mar 2025 | 221,328 hourly, the count a gapless axis would have | yes |
| NOAA tide station 9413450 (Monterey) | observed water level, years back | hourly and 6-minute | yes |
| NDBC 46092 wind (offshore Monterey) | yearly files | hourly | no, needs a small build script |

Both CDIP files are hourly from a fixed start, so a date gives its position in the file by subtraction, and one day is a request of a few kilobytes. The whole time axis took 0.57 s to fetch (184 KB). A gapless time axis does not mean every value is good; the quality flags still have to be read.

SC116 is a wave model driven by buoys, not an instrument at the reef. The page has to say "modeled at 15 m, from offshore buoys".

## Approach

**Fetch the chosen day when it is asked for.** Add `fetchOceanDay(date)` beside `fetchTodaysOcean()` in `shared/cdip.js`. It picks the file by date, requests the 24 hours of that Pacific day plus one hour each side, checks the first returned time against the one expected, and returns rows with height, period, direction, flags and source. `setClock()` then takes the swell for its hour, blended between the two nearest records, in place of the month's average.

Order of preference for a dated page: recorded swell for the day, and if the fetch fails, the typical month with the line "No record loaded, showing a typical November".

**Keep a small archive as well.** `bp-swell-archive` asks for dated events held in the repository for validation. Write one JSON file per kept day under `data/days/` with the same rows, the source address, the fetch time and the units. Keep only days that a test or a comparison uses. The rest stay at CDIP.

**Same waves each visit.** Opening a dated page starts the simulation clock at a fixed value worked out from the date and hour. Two visits then see the same first set. The page does not claim these are the waves that broke that day: the record has heights and periods, not individual waves.

**Rejected: store a whole season in the repository first.** The plan was written before the hindcast file was known to be readable from the page. A season is about 4,400 hourly rows and would go stale; the service already has every hour.

**Rejected: replace the month's average for all dates without a label.** The two mean different things and the reader has to know which they are looking at.

## First slice

Second Peak only. `#date=` for any hour since 1 January 2000 loads that day's swell and predicted tide, prints the line above with "wind typical for the hour", and falls back with a plain message. One day is saved under `data/days/` as the test fixture.

Second slice: observed water level in place of the prediction, because the difference matters. `docs/research/FORCING_AUDIT_2026-09-23.md` records +0.13 m on 15 August and +0.18 m on 5 September beyond the predicted tide. Third: recorded wind, through `bp-wind-data`. Fourth: other breaks.

## Risks and limits

- **Small days.** The model draws heights from 0.4 to 3.0 m and periods from 8 to 18 s, and some breaks need more height before the peel holds together. A 0.3 m morning must read "0.3 m reported, drawn at 0.4 m". The code that says this for the live reading already exists; reuse it.
- **Tide range.** The drawn tide is limited to -0.862 to +0.764 m. Extreme tides will be clipped and the page already says when that happens.
- **Direction is carried but not applied**, as in live mode. `bp-direction-sweep` is where that would change, and Andy has put it lower.
- **Two files, one boundary.** The hindcast and nowcast may differ in method. Do not compare a day before April 2025 with one after without saying so.
- The service can be slow or down. The page must show the typical month at once and swap when the record arrives, not wait on a blank screen.

## How each criterion is checked

| Item | Criterion | Check |
|---|---|---|
| `second-peak-season-replay` | `archive` | A script requests every day of one season (1 Oct 2025 to 31 Mar 2026), and reports hours present, hours flagged, and missing hours by local date. Flags and units are kept in each row. |
| | `revisit` | In a browser: open one date and hour twice and compare a capture at the same simulation time. Then move to the afternoon and confirm that the tide and the line in the page change. The second half needs a person: a local names a session before seeing the model, and their recollection is written down first. |
| `bp-swell-archive` | proposed in the plan | A saved day loads with the network off and gives the same drawn height as the fetched one. |

## Open decisions

1. **Should a past `#date=` switch to the recorded swell by default?** Recommendation: yes, with the source named on the page. Existing links with a date would then show a different ocean from the one they were made with, so also accept `#swell=typical` to keep the old meaning.
2. **Which season is "one season"?** Recommendation: October 2025 to March 2026. It is complete, recent enough to remember, and lies wholly in one file.
3. **Who is the local for the first comparison?** Needs Andy. It could be Andy's own remembered day.
