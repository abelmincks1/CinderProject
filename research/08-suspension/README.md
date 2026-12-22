# CINDER · Branch 08-03 suspension, tire and track lab

**Research prototype · 22 December 2026.** Open [CINDER-08-suspension.html](CINDER-08-suspension.html). It is one offline file: no server, install or network.

It is a page over existing modules. It adds no physics, power scaling, purchases or saves, and changes no game code.

## How it works

| Job | Module |
| --- | --- |
| Track, springs, dampers, links, tire sidewalls, wheelie bars, five-seed batches | [core/suspension.js](../../core/suspension.js) |
| Engine rows and boost | [engine/cinder-engine.js](../../engine/cinder-engine.js) |
| Part strength, driveline caps, starting builds | [impact.js](../04-parts-impact/impact.js) |
| Build checks, gearing, mass, 1D strip baseline | [race.js](../08-racing/race.js) |
| Page and drawing | [app.js](app.js), [shell.in](shell.in) |

`CinderSuspension.fromRaceLab()` couples the real engine and gearbox to the rig. The pictures come from the solver's `launchFrames`: link ends, housing angle, spring length, sidewall wrap, tire flattening, road height and bar force. Smoke and sparks are placed from the same frames, so scrubbing back shows the same picture.

## Using it

1. The page opens on the 2016 Camaro SS turbo drag kit and plays the launch at 0.25×. With reduced motion set, it opens paused on the wheelie bars.
2. **Auto-cut** shows the close-up for the first 1.6 s, then the full strip. Choosing **Launch Close-Up** or **Full Strip** locks that camera. **Split View** shows both.
3. The first half of the timeline covers 0 to 1.6 s and the second half covers the rest, so the launch is easy to scrub on a phone. −1 and +1 step one 120 Hz frame.
4. Change parts or sliders. The page stays at the same moment of the run, so you can compare the same instant.
5. **Run 5 Variants** runs the seed in the box and the next four. Tap a row to load that pass.
6. **Pin Setup** freezes the present setup with its five runs. Every later change runs again on the same five seeds. If you change the surface, seed or weather, the pinned setup is run again there too, so the comparison is always like for like. The pinned car appears as an outline in the strip view.

Orange marks on the rim and tread line up at rest. The gap between them is the sidewall wrap, drawn at its real angle.

## What to know about the numbers

- **Spring, damper, tire and surface values are proposals** from `core/suspension.js`, not measurements. Use the page to compare setups, not to predict a real car's ET.
- **2D and 1D times differ, and the gap is left visible.** On the prepared strip the default Camaro runs 9.363 s here and 9.199 s in the race lab. The factory Camaro shows the largest gap of the showcase cars, 12.750 against 12.102 s. The race lab holds the tires at peak grip and has no slip, patches, wind or suspension. Nothing here is scaled to close the gap.
- **The 1D column's surface** is the nearest of the race lab's three: prepared for the prepped strip, strip for the club strip and dewy night, street for no-prep and street.
- **All eight suspension kits act.** The shared fitment rules leave out suspension no better than the car's factory grade, so `fromRaceLab().parts` drops five kits on the Camaro SS. This page gives the rig the fitted list instead, as the stress test in `core/test-suspension.cjs` does. Engine power is unaffected. The parts panel says when this applies.
- **Front suspension** has a strut only. The solver has no front link points, so none are drawn. Front-wheel-drive cars open on the front axle, with a button for the rear.
- **Events sit at the nose of the car** on the ribbon. The rear tires reach that spot about 9 ft later.
- **Consistency grades** (A+ to D) and the hook score come from `core/suspension.js`. They differ from the grade scale and cause codes sketched in [SUSPENSION-08-03-SPEC.md](../../docs/SUSPENSION-08-03-SPEC.md).
- Road height is drawn 10 times too tall in the strip view and at true scale in the close-up. Body shapes and rim sizes are illustrations.
- **Two-step hold** builds boost before launch and works on turbo engines only. Anti-lag, traction control, transbrake, gearing, launch rpm and shift rpm act when a link brings them in; set them in the tuning lab.

## Links

`#build=` carries `{ car, engine, parts, mode, boost, tune }`, plus `nos`, `sets` or `combos` when present, and a `suspension` block with the slider values, `stageSec`, `driver`, `surfacePreset`, `trackSeed`, `viewSeed` and any pinned weather. The tuning and race labs read the build and engine tune and ignore the suspension block, so **suspension settings are lost if you go there and come back**. Use *Link to this setup* to keep them.

Imports go through the race lab's own build check. Unknown, malformed or out-of-range settings are dropped or limited, and listed. A link that fails the check loads the default car with the reason shown.

## Rebuild and check

```sh
python3 research/08-suspension/build.py            # optional: output path
node research/08-suspension/check.cjs              # bundle, page flows, parity with core/suspension.js
node research/08-suspension/check.cjs --browser    # also renders in Edge or Chrome at four sizes
```

`build.py` reads and writes UTF-8 explicitly and works with `PYTHONUTF8=0`. It removes the scheme from web addresses cited in `combos.js` and the font licence, so the page holds no external link. `check.cjs` needs no packages and runs its tests in a few processes side by side. Use `--test n` or `--size n` to run one. Set `BROWSER_PATH` or `PYTHON` if either is not found, and `SHOTS` to a folder to save screenshots.
