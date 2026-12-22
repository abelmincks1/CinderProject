# Unified strip: parts, tune, race and slips in one page

`CINDER-08-unified-strip.html` is one offline file. Open it from disk on a phone or a computer. It loads nothing from the network.

It joins the parts picker, the tuning controls, the drivable race and the time slips around one build. It is a research bench. No game code, saved build or shared module changes, and there is no wear or damage in it.

## Use

1. **Parts**: pick a starter or any of the 104 combustion cars. Install, Swap and Remove act at once and cost nothing. The $27,500 budget is shown but never blocks.
2. **Tune & Track**: pick a surface and seed, then set the tires, suspension, boost and rpm limits. A locked slider names the part it needs. Run 5 Variants shows how much the ET moves from seed to seed.
3. **Race**: hold GAS in the burnout until the tires read ready. Stage, then launch on green. Shift when SHIFT + glows.
4. **Slips**: splits, launch data and events for each pass, plus personal bests per car and surface, JSON export, and links that carry the build to `07-tuning`, `08-racing` and `08-suspension`.

| Action | Touch | Keyboard |
|---|---|---|
| Gas | Hold GAS | W or Up |
| Ease off | Slide the thumb down, to 20% at 90 px | Hold S or Down for 60% |
| Clutch, or brake in Tap-Shift | CLUTCH / BRAKE | Space |
| Shift up, or launch in Tap-Shift | SHIFT + | E, Right or Shift |
| Shift down | SHIFT − | Q or Left |
| Nitrous, if fitted | NITROUS | N |
| Burnout, stage | Buttons 1 and 2 | B, R |

## How it works

- `build.py` bundles the game data and the existing modules unchanged. Power, fitment and passes come from `sim_lab/engine.js`, `core/` and `research/04` to `08`. There is no power multiplier.
- The player drives `createInteractiveSession`. The rival is `runAiOpponent` in an identical car on the same track. The first car over the line from green wins, so reaction counts.
- **SHIFT + does not trust rpm alone.** Wheelspin fills the shift lights at walking pace. SHIFT + follows the solver's own rule for its computer drivers: shift once road speed can pull the next gear, or short-shift out of a long spin. Until then the lights turn amber and the tach reads SPINNING, WAIT.
- The rookie holds full throttle through wheelspin. Club and Pro ease off, unless throttle assist is off in Tune & Track.
- Slips are kept in this browser under `cinder.unified.slips.v1`. If storage is blocked, the page still runs.

## Known limits

- **Club and Pro are hard to beat in cars that spin.** Their computer driver balances grip at 240 Hz. This table shows a player with perfect shifts and warm tires, seed 1, prepped strip, ET in seconds:

  | Car | Player, full gas | Player, 60% for 3 s | Rookie | Club | Pro |
  |---|---|---|---|---|---|
  | Drag Camaro | 9.698 | 10.485 | 9.491 | 9.394 | 9.363 |
  | Mustang GT S550 | 13.125 | 13.413 | 13.159 | 12.576 | 12.589 |
  | Nissan 350Z | 14.574 | 14.052 | 14.622 | 13.552 | 13.528 |
  | Civic Si EG | 15.826 | 16.777 | 16.043 | 15.848 | 15.769 |

  The drag car trails even the rookie by about 0.2 s ET. The rest of that gap is not explained yet.
- These ETs come from the 2D suspension solver. `08-racing` uses a simpler 1D pass, so its times differ for the same build. Neither is calibrated to real time slips.
- Spring, damper, tire and surface values are proposals, not measurements.
- Fitment marks some suspension kits as having no effect, because the engine data gives them none. The suspension solver still uses them, so they do change a pass.
- Live thrust is estimated from acceleration and marked ≈. The replay shows the solver's own value.
- The Tire temperature slider applies to the rival and the variants. The player's tires start at 30 °C.
- The Drag Camaro starter is labelled 1,016 hp, as in the brief. The engine reports 1,017 hp after rounding.

## Rebuild and check

```
PYTHONUTF8=0 python3 research/08-unified-strip/build.py [output.html]
node research/08-unified-strip/check.cjs             # logic tests
node research/08-unified-strip/check.cjs --browser   # plus Edge or Chrome at 390x844, 320x720, 844x390 and 1280x900
```

`--test N` runs one test and `--size N` one browser size. `SHOTS=<folder>` saves screenshots. `BROWSER_PATH` picks another browser.
