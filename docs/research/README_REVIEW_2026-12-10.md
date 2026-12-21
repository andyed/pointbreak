# Point Break README review

The README is the front door to a browser model of seven breaks at Pleasure
Point. At README revision `6a69e9a`, the file was 1,652 words and local run
instructions started at line 115. The opening image leads to the essay rather
than directly to the simulator.

## Muriel: make the first visit useful

1. Name the model and place in one sentence. Put [Open the wave model](https://mindbendingpixels.com/pleasurepoint/sim/web-three/#preset=firstpeak&cam=cliff&controls=1)
   first and [Read the visual essay](https://mindbendingpixels.com/pleasurepoint/)
   second. The model route returned HTTP 200; interaction was not tested.
2. Give the reader one experiment: at First Peak, change the tide and watch
   where the wave starts breaking. Put the limitations beside the demo.
3. Follow with the clean-checkout quickstart and links to controls, methods,
   tests, and data licenses. Keep equations, tuning history and related work
   in linked docs. A screenshot should show the model and follow the main link.

Test with two new readers: within ten seconds, can they say what this is, open
the model in one click, and tell that it is not a surf forecast? Run the local
quickstart from a clean checkout before closing.

## Science Agent: correct the evidence claims

- **Seabed:** say NOAA-derived elevation grids, with interpolation across
  gaps at the break and some authored reef shapes. Grid spacing is not
  sounding density. OSM supplies location/orientation context, not the
  elevation contour. See [bathy sources](BATHY_SOURCES_2026-09-01.md) and
  [the model](../MODEL.md).
- **Shoaling:** the group-velocity equation is linear wave-energy-flux
  shoaling; Green's law is its shallow-water limit.
- **Seasonality:** the 25-degree span is a 10th–90th percentile envelope from
  the SC116 model hindcast, not an observation of breaking waves. See
  [CDIP climatology](PP_CDIP_CLIMATOLOGY.md).
- **Validation:** the September Second Peak refit used the same field day
  against which it improved. That is calibration, not a held-out validation
  result. Say this is a visualization, not a surf forecast or safety tool.
  See [fidelity audit](FIDELITY_AUDIT_2026-09-23.md) and
  [validation plan](VALIDATION_PLAN.md).
- **References:** drop the blanket claim that every citation is linked and
  Crossref-audited. Science Agent's offline check found 18 unmatched and
  one ambiguous reference; it did not run Crossref. Drop the universal
  claim about unpublished Santa Cruz peel-angle measurements unless a
  scoped literature review supports it.

README not rewritten in this audit.
