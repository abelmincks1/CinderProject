# Branch 06 proposal v0.1: headers, pipes and blow-off valves

2026-12-21. Covers 06-01, 06-03 and 06-05, and how they reach tuning (branch 07). Prototype: [research/06-boost](../research/06-boost/README.md). No game, catalog or roadmap state has changed. All coefficients are uncalibrated.

## Owner decisions, 2026-12-21

- Four named downpipe tiers, sized to the turbine outlet.
- 24 turbo header designs (4 tiers, 6 engine families). **Updated 2026-12-21:** headers for every engine layout, 14 in all, with 4 turbo headers and 5 non-turbo headers each.
- Charge pipe is bundled with the intercooler.
- Blow-off valves must work with centrifugal (ProCharger-style) kits as well as turbos.
- Atmospheric versus recirculating is sound and looks only for now.
- R2 stays separate: the bench lives in its own folder and R2 outputs stay identical.

These replace the recommendations below where they differ.

## Summary

- These three are **hardware choices, not sliders**. The player swaps them on the dyno and reads the result in the curve and the traces.
- One physical model covers all three, using the turbo energy and manifold pressure split already approved for 06-02 (CINDER-REV-001). This is also next in the AGENTS.md work order.
- A steady pull cannot show what a blow-off valve does. The dyno needs a **shift test** next to the pull.

## Where things stand

| Area | Studio / owner direction | Catalog | Shared engine v0.4.6 | R2 research |
|---|---|---|---|---|
| 06-01 headers | 4 tiers for 6 engine families; single or twin slots | 2 turbo manifolds, fit any layout | Flow capacity and a flat spool shift | One exhaust area percentage |
| 06-03 downpipes | Cat Delete, Test Pipe, Race, Custom Titanium | 8, by size and catted/catless | Pressure loss **and** a flat spool shift | Same single percentage |
| 06-03 charge pipe | Separate part | None | Flow capacity only | Not modelled |
| 06-05 BOV | Sized by airflow; transient only | 1 | Fixed recovery time, 0.61 s with and 0.42 s without | Not modelled |

In the engine's time constant, a longer time means the turbo keeps its speed longer, so the valve helps. It does so by the same amount at any size or airflow.

Two things to fix in the new model: the downpipe's flat spool shift likely counts the same benefit twice, and the BOV's flat `shift_ms: -15` (read by the Python sim) should come from the simulated recovery.

## Model

State carried between time steps:

1. **Turbo energy** (shaft speed). Already in both engines.
2. **Charge pipe pressure**, between compressor and throttle. New. It fills from the compressor and drains through the throttle and BOV.
3. **Exhaust header pressure**, between engine and turbine. R2 solves this instantly; adding volume gives it a fill time.

| Part | Properties | Effect | Trade-off |
|---|---|---|---|
| Header | Flow area, runner volume, pulse recovery, turbine count | Sets turbine inlet pressure, fill time and usable exhaust energy | Compact log fills quickly but chokes early; tubular race flows and recovers more but has more volume |
| Downpipe | Flow area per turbine | Sets turbine outlet pressure, so turbine work changes by itself | Oversizing gives diminishing returns |
| Charge pipe | Diameter, length | Pressure drop and pipe volume | Small chokes; large fills slightly slower |
| BOV | Relief CFM, spring preload, control type | Releases pipe pressure on lift | Too small or stiff: surge. Too soft: leaks under boost |

**Surge** is computed from the surge line R2 already estimates. If compressor flow falls below it, flag surge and take extra energy off the shaft. A BOV large enough for the airflow avoids it. Valve flow scales with the square root of the pressure across it. A bigger valve than needed adds nothing.

**Keep charge pipe effects small.** My estimate for 2.5 m of pipe filling to 15 psi (cooler core excluded):

| Airflow | 2.5 in | 3 in |
|---|---|---|
| 0.08 kg/s (low rpm) | 111 ms | 160 ms |
| 0.35 kg/s (high rpm) | 25 ms | 37 ms |

**Header tiers should be a trade-off, not a strict ladder.** Public log-versus-tubular spool reports [conflict with each other](https://www.s2ki.com/forums/s2000-forced-induction-142/my-spool-results-log-vs-tubular-manifolds-1000188/), and most change other parts at the same time.

## Tuning integration

| Control | Needs | Status today |
|---|---|---|
| Swap header, downpipe, charge pipe, BOV | Owned part, on the dyno | New |
| BOV spring preload | Adjustable valve, no ECU (it is a screw) | New |
| Electronic BOV threshold | Electronic valve and a standalone ECU | New |
| Boost target and boost by gear | Existing ECU unlocks | Works |
| Flat-foot shift | `flat_shift` unlock | Unlocked in the catalog, no effect in the shared engine |
| Launch, 2-step, anti-lag | Existing unlocks | Same; leave for a later 07-03 pass |

Flat-foot shifting belongs in this prototype: the throttle stays open while ignition is cut, so it behaves differently from a lift and changes how much the BOV matters.

**Shift test:** a fixed, repeatable timeline of full throttle, lift, shift and reapply. It reports time to regain 90% of target boost, lowest turbo speed, peak pipe pressure and surge duration.

**Traces and coach messages:** boost, pipe pressure, turbine inlet pressure, turbo speed. Name the limit: "Downpipe is raising turbine outlet pressure", "BOV too small: surge on lift", "BOV spring too soft: leaking at 18 psi".

## Prototype plan

1. New bench in `research/06-boost/`. To keep one physical calculation, add optional inputs to `research/05-01/model.js` whose defaults change nothing, proven by R2's existing checks and byte-identical comparisons.
2. Headers and downpipes first (steady pull), then pipe pressure and BOV (shift test), then flat shift.
3. Tests:
   - A bigger pipe never overcomes a smaller turbo.
   - A BOV changes no steady-state horsepower unless it leaks.
   - An undersized BOV surges; a larger one than needed gains nothing.
   - Twin headers need two matching turbos.
   - Results converge as the time step shrinks and replay identically.
4. Phone layout first. No changes to the game, catalog or saves.

Limits: there are no measured compressor maps, surge lines, header volumes or shift logs behind this. Results will be gameplay estimates. R2's recorded calibration misses stay open and visible.

## Decisions for you

| # | Question | Recommendation |
|---|---|---|
| 1 | Four named downpipes or eight sized ones? | Four purchasable tiers, size follows the turbine outlet. Map the old eight IDs later |
| 2 | How to make 24 turbo headers? | Define 4 tiers once and scale by engine family. Map the 2 existing parts. Mount positions stay future scope |
| 3 | Charge pipe choices? | A separate part in three sizes |
| 4 | Atmospheric or recirculating BOV? | Sound and looks only for now. Real cars with airflow meters can run briefly rich when venting; not worth a penalty yet |
| 5 | May the prototype add optional inputs to the R2 model? | Yes, under the identical-output rule above |

## Sources

Repository: Branch 06 and 07 studios, `engine/cinder-engine.js`, `research/05-01/model.js`, `game/data/parts_database.json`, `game/sim/sim_engine.py`.

Background (general and forum-level, not calibration data): [blow-off valve and surge](https://en.wikipedia.org/wiki/Blowoff_valve), [charge pipe volume](https://goapr.com/blog/post/busting_boost_myths_how_charge_pipes_affect_turbo_performance/).
