# CINDER – engine simulation review pack

Read this first. It explains what CINDER is, what changed, how to run everything, and what we want reviewed.

## 1. What CINDER is

CINDER is a private mobile pixel-art drag-racing and car-tuning game. It is the owner's own original project, made in the style of the genre but with no copied content from other games. There is no real-money wagering.

The game has two builds:
- **Build 01** is the released reference. It is kept as history and is not part of this pack.
- **Build 02** is in development. This pack holds Build 02's simulation code.

The work in this pack is a new **shared engine model**. It is one engine sim for dyno, tuning and racing that the game, Sim Lab and the design studios will all use. It gives power, torque, boost, knock and part stress for any of the 105 cars and 31 swap engines with any of the 288 parts.

House rules the project follows (please keep them in any suggestion):
- Keep feature IDs, design requirements, alternatives and decision history as they are. Suggestions are proposals; the owner approves changes.
- Every stock car must make its factory hp and torque on the dyno. The six cars known to be underrated use their measured output instead.
- `game/sim/test_sim.py` must stay at `PROBLEMS: 0`. Any change to `sim_engine.py` must be mirrored in `engine.js` and checked for parity.
- Don't regenerate the parts catalog (`tools/parts.py`, not included).
- Every constant marked `PROPOSED` is still waiting for the owner's sign-off.

## 2. What is in this pack

| Path | What it is |
|---|---|
| `engine/cinder-engine.js` | **The shared engine model (v0.3). Main review target.** |
| `engine/cinder-engine.v02-previous.js` | The previous version (v0.2), for diffing |
| `engine/test.js` | Rule tests: factory power, no NaN or negative curves, knock, strength, fitment |
| `engine/calibrate.js` | 16 real-world benchmark builds with targets and sources |
| `engine/test-results.txt`, `engine/calibration-results.*` | Latest outputs |
| `engine/README.md` | Model notes, PROPOSED constants, history of the calibration passes |
| `game/data/engine_specs.json` | **New:** factory redline, compression and rated-power rpm for every engine, plus measured output for six underrated cars, each with a confidence level |
| `game/data/factory_boost.json` | Stock, max and taper boost for each factory turbo engine, with sources and confidence |
| `game/data/*.json` | The car, swap and parts databases the specs refer to |
| `game/web/sim_lab/data.json` | All of the above compiled into one file (built by `build_data.py`) |
| `game/web/sim_lab/engine.js` | The Build 01-copy sim in JS. The shared engine uses it only for fitment (red means incompatible, amber means no effect, plus ECU unlocks) |
| `game/sim/sim_engine.py` + tests | The Build 01-copy sim in Python, with step-1 bug fixes. Not the main target |
| `engine_studio/` | Engine Studio model 2.0, the design-studio model the shared engine's physics came from |
| `docs/SIM_MATH_AUDIT.md` | The full audit of every sim (56 findings) and the fix history |
| `docs/BUILD02_CHANGELOG.md` | Build 02 change log |

## 3. How to run

Requirements: Node 18+ and Python 3. There are no npm or pip installs. Run these from the pack root:

```
node engine/test.js          # rule tests       -> PROBLEMS: 0 | calibration misses (step 3): 1
node engine/calibrate.js     # benchmarks       -> within 5%: 12/16  within 10%: 16/16  worst 8.5%
GAME_DATA=game/data python3 game/sim/test_sim.py           # -> PROBLEMS: 0
GAME_DATA=game/data python3 game/sim/test_build02_step1.py # -> PROBLEMS: 0
cd engine_studio && node test.cjs                          # -> passed
```

Quick use from Node:
```js
const D = require('./game/web/sim_lab/data.json'), Fit = require('./game/web/sim_lab/engine.js');
const E = require('./engine/cinder-engine.js').make(D, Fit);
const pid = n => D.parts.find(p => p.name === n).id;
const o = E.run('toyota_supra_turbo_a80_1993', ['Tuned ECU', '3" Catless Downpipe'].map(pid), null, { map: 'competition', boost: 17 });
console.log(o.peakHp, o.peakTq, o.peakBoost, o.rows /* per-rpm points */);
```
`E.point(build, rpm, { stockPath: E.build(carId) })` returns every intermediate value at one rpm: boost, charge temperature, air mass, timing from best (`tau`), the factory map's timing (`tauF`), the knock line (`kNow`), lambda, path losses and stresses.

## 4. How the model works (v0.3)

The model works one rpm point at a time, in this order.

1. **Factory torque curve.** Each engine's curve is built from its factory or measured hp and torque, its redline and its rated-power rpm (from `engine_specs.json`). The factory air mass at each rpm is taken from that curve.
2. **Breathing.** Cams, heads and stroke change how much air the engine takes in. A bigger cam with a raised rev limit carries the power peak higher.
3. **Boost.**
   - Factory turbos follow their stock, max and taper boost. On the stock tune they fade 15% near redline.
   - Kit turbos spool from turbo size per litre (a rotary counts as twice its listed size).
   - Blowers scale boost with engine size and drive ratio, and take parasitic loss.
   - Charge temperature comes from adiabatic compression, compressor efficiency and intercooler efficiency, minus evaporative cooling from alcohol fuels.
4. **Airflow path.** Nine stages from filter to exhaust, each with a capacity in CFM and a pressure loss of weight × (flow / capacity)². Stock losses cancel out, so a stock car is exact. A part pushed past 1.5× its capacity becomes a hard ceiling.
5. **Fuel.** Lambda depends on the map:
   - Factory boosted maps run 0.78 (0.80 on blowers).
   - The competition map runs 0.85 on boost, 0.88 off boost.
   - Injectors and pump limit the fuel supply.
   - Power falls 3% at 0.1 lambda from best.
6. **Knock and timing.** Timing is measured in degrees from best timing (MBT):
   - Knock index `I = PR × (CR/10)^1.3 × (T_charge_K / 313)^2`
   - Knock line `τk = −9.1 × ln(I / 0.70) + bonus`. The bonus counts octane at (oct − 93) × 0.45, ignition tier, mixture richness at 12° per lambda, and nitrous.
   - Factory map: `τF = min(−4, τk_stock − 2)`
   - Competition map: `τ = min(−1, τk − 0.5)`
   - Base map (stock ECU): `τ = min(τF, τk − 2 − 2 if kit or new pistons)`
   - Spark efficiency is `1 − 0.0006 τ²`, normalised to the factory map so stock is exact.
7. **Output.** Power is torque × air ratio × efficiency × fuel ratio × drive loss. Stresses are checked for block, piston, rod, crank, valvetrain, turbo and fuel system.

## 5. Calibration (16 builds, tolerance ±10%, aim ±5%)

```
C6 Z06: long-tubes, exhaust, tune               542 vs  560  -3.3%
Camaro SS: intake, long-tubes, cat-back, tune    484 vs  505  -4.2%
Camaro SS: Stage 2 cam, tune                     509 vs  510  -0.1%
Camaro SS: heads, cam, bolt-ons, tune            605 vs  610  -0.7%
Camaro SS: 3.0L twin-screw kit                   709 vs  690  +2.7%
Camaro SS: single 6766 turbo at 12 psi           752 vs  720  +4.4%
Camaro SS: 14-71 on E85, built, water-meth       966 vs 1000  -3.4%
Camaro SS: 150 wet shot                          599 vs  600  -0.1%
A90 Supra: Reflash, 21 psi                       437 vs  420  +4.0%
A90 Supra: stage 2+ (DP, intake, E50, pump)      507 vs  475  +6.7%
335i N54: tune, downpipe, FMIC, 18 psi           415 vs  410  +1.2%
A80 Supra: stock twins at 17 psi                 408 vs  430  -5.0%
A80 Supra: 6766 single at 25 psi, E85            640 vs  700  -8.5%
STI GD: tune, 21 psi, DP, intake, fuel           348 vs  370  -5.9%
STI GD: stock ECU + bolt-ons at 17.4 psi         343 vs  340  +0.8%  (same-dyno ratio from a DSPORT test)
R34 GT-R: stock turbos at 16 psi                 360 vs  360   0.0%
```
How the model got here:
- v0.1: 5/15 within 5%, worst 66%
- v0.2: 8/15 within 5%, worst 19%
- v0.3: 12/16 within 5%, 16/16 within 10%

Each target's source is in `calibrate.js`. Most targets are crank figures converted from wheel dynos, so they carry about ±5% of their own uncertainty.

## 6. What we'd like reviewed

1. **Physics sanity of the knock and timing model.** Is the knock index form reasonable (compression exponent, temperature exponent, log curve)? Are K = 9.1 and L = 0.70 believable across NA, factory turbo, kit turbo and blower cases? Does anything behave badly at the edges: high-compression NA engines (13:1), diesels, rotaries, 40+ psi?
2. **Overfitting.** Eight builds use the Camaro or LS. Which other cars or engines should get benchmarks (with sources) to test the model properly?
3. **Engine data accuracy.** Check `engine_specs.json`, especially the 13 entries marked `low`:
   - cars: Focus RS Mk2, 944 Turbo, S13 SR20DET, KPGC10 S20, R34 GT-T, 22B, 1969 Z/28, Chevelle LS6, Charger 440
   - swap engines: J35, SBC, F1 V10, 26B
   Also check the six measured outputs (2020 A90 385 hp, 335i 325, R32 300, R33 310, R34 320, GNX 300).
4. **Factory boost table** (`factory_boost.json`). Many stock, max and taper values are estimates; see each entry's `confidence`.
5. **Code issues.** Look for NaN or edge cases, places where tune maps (base, street, competition, manual) interact oddly, and anything that would make tuning in the game feel wrong (for example, a support part that lowers power).
6. **Known gaps (already on the roadmap, so no need to report them):**
   - Racing still uses the Build 01 quarter-mile sim.
   - The game, Sim Lab and studios aren't switched to the shared engine yet.
   - Five swap redlines in `engine_swaps.json` (SR20, 4G63, EJ25, 1JZ, 2JZ) differ from the spec values; only the shared engine uses the new ones.
   - One rule-test target misses: an A90 on the free base map at 23 psi gains +12% torque, where the target asks for 15%+.

Please return findings as a list, each with: the file and function, what's wrong, why, a concrete fix, and a test that would show it. Mark each one as a bug, a physics/accuracy question, or a design suggestion.
