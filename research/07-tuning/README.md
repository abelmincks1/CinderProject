# CINDER · Branch 07 tuning and diagnostics dyno lab

**07-01 to 07-06, research prototype · 22 December 2026.** Open [CINDER-07-tuning.html](CINDER-07-tuning.html). It is one offline file: no server, install or network.

It is a page over existing modules and adds no physics, power scaling, wear, purchases or saves. Nothing here changes game code.

## How it works

One build and one tune go through `RaceLab.setup()`, which uses `ImpactLab` and `CinderEngine`. The dyno sweeps the engine that call returns. `RaceLab.run()` drives the quarter mile with the same one, so the steady dyno peak and the strip's engine peak are the same number. The strip card confirms this, or says what differs.

| Job | Module |
| --- | --- |
| What may be tuned, locks, ECU swaps, diagnosis, gearing maths, CSV and JSON | [core/tuning.js](../../core/tuning.js) |
| Engine rows, steady sweep, timed ramp | [engine/cinder-engine.js](../../engine/cinder-engine.js) |
| Part strength, driveline caps, wastegate overshoot, Protected and Override | [impact.js](../04-parts-impact/impact.js) |
| Quarter mile, tyre grip, shifting | [race.js](../08-racing/race.js) |
| Page only | [app.js](app.js), [shell.in](shell.in) |

## Using it

1. Pick a car. Four showcase cars come first, then every combustion car. **Dyno-ready** fits a turbo, fuel parts and a T4 ECU. **Factory** starts stock.
2. Swap owned parts. The notice lists what your tune kept, what unlocked and what went back to stock.
3. Pin a run, then change one setting. The dashed trace and the Δ values compare with the pin.
4. Read the binding limiter in the tune coach. It never changes the tune.
5. **Start pull** replays a timed ramp at 1,200 rpm/s, including turbo lag. Aborting it records nothing.
6. **Race this tune** opens the race page with this build and tune.

Guided sliders and the 4-band table edit the same curve. Table columns are 0, 33, 67 and 100% of the *factory* redline, where the engine reads them. Moving a fuel or timing control selects the Manual map, because the other maps ignore it.

## What to know about the numbers

- **Protected mode** also applies the parts bench's strength limits. It may lower revs, nitrous, boost or throttle until every part is inside its rating. The coach reports the change and its cost in peak power. **Override** (T3 ECU and up) removes those limits. Overload is only displayed.
- **Binding limiter.** Engine limits keep the order `core/tuning.js` gives them, by power lost over the pull. Strength and driveline findings are placed by hp lost. These costs are estimates used for ranking only.
- **Stress chart.** Steady sweeps judge part load at wastegate overshoot, as the parts bench does. Timed pulls use the pull's own rows.
- **Wheel power** is an estimate from the parts bench: capped crank power × 87, 90 or 82% for RWD, FWD or AWD.

### Where the dyno and strip differ

The page warns when one of these is in use:

- The strip does not read a lowered **rev limiter** or a **nitrous-off rpm**. Shifts still stay below the limiter, but top gear can run past it.
- **Boost by gear** shows on the dyno only for the selected pull gear. The strip applies it in every gear, with a floor of 30%.
- **2-step rpm, nitrous ramp time and data logging** are saved with the tune. No simulation reads them.
- **Anti-lag, traction control, flat-foot shift and transbrake** act on the strip only.

## Links

`#build=` carries `{ car, engine, parts, mode, boost, tune }`, plus `nos` with a nitrous kit and `sets` or `combos` if they were off. It holds IDs and tune values only. Names follow `core/tuning.js`. Traction control is sent as 0 to 100, the form `race.js` reads. Imports are validated again, and every reverted, limited or unknown setting is listed.

- The race page reads the build and tune, but launch and shift rpm stay in its own boxes. This page shows the two numbers to enter.
- **The parts impact page does not read `#build=` yet.** The link is in the agreed format, but that page opens on its own starting build.
- The snake_case names proposed in [TUNING-07-SPEC.md](../../docs/TUNING-07-SPEC.md) section 4.1 are not used by any module, so they are reported as unknown.

## Still open

Custom gear ratios (07-Q2) and the 2-step box and transbrake exceptions (07-Q3) follow what `core/tuning.js` and `race.js` do today. They still need an owner decision. There is no live-throttle dyno (07-Q1) and no R2 view. Known Build 02 calibration misses remain.

## Rebuild and check

```sh
python3 research/07-tuning/build.py            # optional: output path
node research/07-tuning/check.cjs              # bundle, page flows, model parity
node research/07-tuning/check.cjs --browser    # also renders in Edge or Chrome
```

`build.py` reads and writes UTF-8 explicitly. It removes the scheme from web addresses cited in `combos.js` and the font licence, so the page holds no external link. `check.cjs` needs no packages. Set `BROWSER_PATH` or `PYTHON` if either is not found, and `SHOTS` to a folder to save screenshots.
