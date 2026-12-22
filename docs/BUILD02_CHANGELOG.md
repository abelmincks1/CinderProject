# CINDER Build 02, step 1: bug fixes (2026-12-20)

Approved by the owner on 2026-12-20 ("fix everything", then "Yes" to step 1 in a Build 02 copy).
Build 01 (Handoff 04 and the original Engine Source) is untouched and stays the historical reference.
Finding numbers refer to the doc "CINDER simulation math audit".

## Folder map
- `game/` — copy of Handoff 04 with the fixed sim: `sim/sim_engine.py` and `web/sim_lab/engine.js` (copied to `web/game/` and `web/app/`).
- `engine_studio/` — copy of Cinder-Engine-Source with the fixed `model.js`, rebuilt `engine.cjs` and `test-results.txt`.
- `Cinder-Engine-Studio.html`, `Cinder-Engine-Live.html`, `Cinder-Studio-Offline.html` — the three studio pages with the fixed model.
- No catalog data (parts, cars, swaps) was changed.

## Fixes
| Finding | Fix | Before → after |
| --- | --- | --- |
| 1 | Mechanical limit counts only the slots the engine has: crank, rods, pistons, block for piston engines; apex seals for rotaries. | Camaro SS with billet internals 910 → 2,600 hp limit; FC RX-7 with race apex seals 328 → 1,600 hp. |
| 3 | Factory turbos follow the boost target, wastegate and boost controller. Provisional ceiling: 1.5× stock boost, compressor flow 1.5× stock hp. Stock output is unchanged. | A90 Supra with Reflash at 15 psi: 11.0 psi / 345 hp → 15.0 psi / 391 hp. |
| 4 | Sequential twin-turbo engines accept parts made for twin-turbo engines. | FD RX-7 + 6766 Turbo: Not compatible → 272 hp at 13.9 psi. |
| 7 | Curve bias, compression change, ignition knock margin and methanol margin now skip no-effect (amber) parts. | 359 car/part pairs changed the curve → 0. |
| 9 | Stock drivetrain strength comes from the car, not the swapped engine. | Miata + 707 hp V8: 1,040 → 160 lb-ft, now slips until drivetrain parts are fitted. |
| 14, 39 | Rotaries count two injectors per rotor (game sim and Engine Studio). | 13B with 2,600 cc injectors: 702 → 1,403 hp of injector support. |
| 32 | Engine Studio: the boost controller's 19 psi limit applies only without a Tuned ECU or higher. | LS, Pro Mod turbo, Race ECU, 30 psi: 851.2 → 916.8 hp with the controller fitted. |

## Tests
- `sim/test_sim.py`: PROBLEMS: 0 (both parts), 36 fitment checks pass, stock cars within 0.0%.
- `sim/test_build02_step1.py` (new): 11 checks, PROBLEMS: 0.
- `sim/test_premium.py`: 31 entries verified.
- Parity: 400 cases, 13 mismatches, all 1-lb weight rounding.
- `engine_studio/test.cjs`: all checks pass.

## Not in step 1
Negative horsepower floors, protection behavior and timing/knock (step 2); calibration (step 3); one Build 02 engine (step 4).
Note: the support-chain test still prints the 14-71 Camaro at 24 hp; that is finding 2, fixed in step 2.
The two provisional factory-turbo values (1.5× boost, 1.5× flow) are in `sim_engine.py` as FACTORY_TURBO_BOOST_X and FACTORY_TURBO_FLOW_X, and need owner sign-off.

## Step 1b: per-engine factory turbo boost (2026-12-20, values PROPOSED)
- New file `game/data/factory_boost.json`: stock boost, max boost on the factory turbo, and the boost a maxed factory turbo holds at redline, for all 49 factory-turbo cars and 13 turbo swap engines. 20 of 49 engines have a published source; the rest are estimates for the owner to check.
- The sims read it (`sim_engine.py`, `engine.js`; `web/sim_lab/build_data.py` now copies it into data.json and data.js). Missing entries fall back to the old table and 1.5x stock.
- A maxed factory turbo holds its max boost to 70% of redline, then fades to the redline value.
- Knock is now measured against each engine's own stock boost, so a factory calibration is knock-safe at its factory boost (the A45 at 26 psi had shown 0.7 deg of retard).
- Examples, Reflash only: A90 Supra 16 psi / 335 hp stock, 23 psi / 377 hp. 335i 9 psi / 300 hp, 21 psi / 352 hp (fuel-limited). Evo IX 17.4 psi / 286 hp, 26 psi / 334 hp.
- Tests: test_sim.py PROBLEMS: 0 (stock cars 0.0%), test_build02_step1.py 12 checks PROBLEMS: 0, test_premium.py ok, parity 13 weight-rounding diffs only.
- Not changed yet: Engine Studio still gives every factory turbo 12 psi. The intercooler flag still says NO INTERCOOLER on factory-intercooled cars past stock + 6 psi (text fix for step 3).


## Shared engine calibration pass (v0.2)
Only build02/engine/cinder-engine.js and engine/calibrate.js changed. Build 01 and the Build 01-copy sim are untouched.
Result: 8/15 benchmarks within 5%, 13/15 within 10% (was 5 and 9). All rule tests still pass. Constants and the two remaining misses are listed in engine/README.md.

## Shared engine v0.3: engine data, turbo maps and knock
New file game/data/engine_specs.json (redline, compression, rated-power rpm for all 134 engines; measured output for 6 underrated cars), added to data.json by build_data.py. Shared engine knock and timing rebuilt around absolute cylinder pressure and temperature; factory turbo maps run rich and tunes lean them out; base map follows load. Calibration: 16/16 within 10%, 12/16 within 5%. Build 01 and the Build 01-copy sim are untouched (engine_swaps.json and car_database.json unchanged).

## 2026-12-20 · Shared engine v0.3.1

Owner approved the concepts of separate manifold pressure and turbocharger energy under 06-02 (CINDER-REV-001). Implementation is explicitly deferred. Existing boostAt and referenceBoost remain unchanged.

Shared engine fixes 002–007 address blocked nitrous, input validation, operating point parity, separate fuel circuits, airflow ceilings and timing protection. See [release notes](../README.md) and [verification](V031-TESTS.txt). No other proposals are marked approved. The model from v0.3 is preserved alongside the new module.

## 2026-12-20 · v0.4 · Forced induction

Owner requested implementation after the earlier deferral. Branch 06-02 / CINDER-REV-001 now has a prototype positive manifold pressure and turbo energy model. Belt-driven centrifugal and positive displacement paths are separate. Nitrous is independently composable. No new constants are marked approved. No part catalog regeneration or changes to released racing.

Added initialState, step and ramp, and a standalone comparison lab. The existing partial-load knock fixture now requests 16° instead of 8° so that the case still forces knock-line overshoot after removing closed-throttle boost. The correction assertion and stock curve equality tests remain intact.

## v0.4.1 • Calibration candidate
See [calibration report](CALIBRATION-v041.md) for provisional aftermarket blower airflow, temperature and exhaust loss changes. The lab offers independent exhaust selection. No turbo or nitrous changes.

## 2026-12-20 • v0.4.2 • Induction candidate

Requested investigations delivered through four linked panels and one shared engine. Revised kit speed-to-flow behavior and cylinder filling, exhaust pressure and combustion calculations. Added single-variable sweeps, extra test cars and synchronized readouts. No calibration coefficients marked approved. See INDUCTION-v042.md.

## 2026-12-21 · v0.4.4

Owner direction: remove the +14% trial, fix the five swap redlines, add a concept for heat and durability.

- **Trial removed.** `balance14` and the lab's power-calibration switch are gone. Output is the reference calibration only (12/16 within 5%, 16/16 within 10%, worst 7.0%). See `docs/POWER-PROGRESSION-v044.md`, which also sets out two reward-side options that await approval. v0.4.3 engine preserved as `engine/cinder-engine.v043-previous.js`.
- **Five swap redlines corrected in `game/data/engine_swaps.json`**, including each description's text: SR20 7,600 to 7,500; 4G63 7,500 to 7,000; EJ25 6,800 to 6,700; 1JZ 7,500 to 7,000; 2JZ 7,500 to 6,800. `engine_specs.json` notes updated. `data.json` rebuilt. Engine output is unchanged because the engine already read these from the spec table. The Engine Studio HTML still carries its own bundled copy of the old text and was not edited.
- **Heat and durability concept v0.1** (`engine/cinder-durability.js`, `docs/DURABILITY-CONCEPT-v01.md`, 14 test groups). Concept only: not wired into the engine, the lab or any studio, and not approved.
- Lab is now `Cinder-Induction-Lab-v0.4.4.html`. v0.4.3 file kept.

## 2026-12-21 · v0.4.5 · Heat and durability concept v0.2

Owner answers to the v0.1 questions applied. Concept only, not approved, not wired into the engine, lab or any studio.

- Heat no longer touches the dyno. New modes `dyno`, `road`, `race`. Dyno pulls start from rest, see factory temperatures and clear the engine's blower heat, so repeat dyno pulls match. Dyno wear is 1% of road wear and nothing fails on the dyno.
- Heat softened: coolant heat share 60% to 52%, radiator 16% stronger. A stock car on a 38 °C day at 40 mph now reaches 98 °C instead of 110.
- Ceiling drop and refinish removed. Repair restores 100.
- A failed part fails the engine until repaired. The wear power debuff is off by default (rarity/collection branch owns it) and kept as an optional hook.
- Health display as bar and points, per part and overall.
- Shop: cash quote and repair, one part, a list or all, priced from installed part price and wear, failed parts at 1.5 times.
- `docs/DURABILITY-CONCEPT-v02.md` replaces v0.1 as the working document. v0.1 kept as history. Tests: 18 groups.

## 2026-12-21 · v0.4.6 · Blower rebound and durability concept v0.3
Owner notes: blower heat returns to 21 F above ambient after a lift, durability about -1 per dyno session and per race, most supporting mods do not wear, heat soak is a small efficiency modifier.

- **Engine** (`engine/cinder-engine.js`): the blower housing equilibrium has a floor of ambient + 21 F (`blowerIdleC`, 31.67 °C). It cools to the floor while the engine runs and to ambient only when stopped. Calibration unchanged (12/16 within 5%, 16/16 within 10%, worst 7.0%). Blower power moves by at most 0.1 hp in the induction checks. v0.4.5 engine kept as `cinder-engine.v045-previous.js`. New `engine/test-v046.js`.
- **Durability concept v0.3** (`engine/cinder-durability.js`): session-based wear (-1 per loaded dyno session or race), race-only variances (lose 0.5x, overload streak up to +30%, overheated +10%), durable parts only, `refit`, small capped heat-soak modifier, blower wear tied to unit condition. v0.2 kept as `cinder-durability.v02-previous.js`. See `docs/DURABILITY-CONCEPT-v03.md`. Still a concept: not approved, not wired into the engine, lab or studios.
- **Lab**: `Cinder-Induction-Lab-v0.4.6.html` (v0.4.3 and v0.4.4 files kept).

## 2026-12-21 · v0.4.7 · Durability concept v0.3.1
Owner notes on v0.3. The shared engine and the lab are unchanged from v0.4.6.
- Overload decay is gentler: +2% per consecutive overloaded race, capped at +20%. Never on the dyno.
- Clutch and transmission are separate durable parts. A worn clutch caps usable torque (up to 35% at 0 points, switchable on the dyno). A worn transmission wears until failure with no debuff.
- Factory turbos and blowers do not wear. Only an aftermarket turbo or blower unit does.
- Nitrous does not wear. The shop refills the bottle for cash. The dyno has its own full bottle.
- Repairs are instant for cash at 40% of the installed part's base price at full wear.
- New `engine/cinder-durability.v03-previous.js`, `docs/DURABILITY-CONCEPT-v031.md`, `docs/durability-scenarios-v031.txt`. Tests: 30 groups.

## 2026-12-21 · Clutch caps (owner approved A and B)
- (a) A fully worn clutch holds at most 20% less torque (`clutchCapLoss` .35 → .20). The 770 hp Camaro on the stock clutch now loses about 5% at 0 points, not 23%.
- (b) The clutch loses at most 1.25 points per session (`clutchSessionMax`), whatever the overload and heat modifiers.
- Tests: 31 groups. New `docs/PROJECT-ROADMAP.md` (whole-game roadmap).

## 2026-12-21 · Engine simulation review (05-01): decision, no physics change
Owner asked for a decision with reasons; review checks follow.
- **Turbo high-boost: no engine change.** The evidence points both ways. The A90 benchmarks (sourced) already run high: Reflash 21 psi +4.0%, stage 2+ 23 psi +6.7%. The A80 (17 psi -5.0%, 6766 at 25 psi -7.0%), STI (-5.9%) and the big twin-turbo proxy (25.3 psi -10.5%) run low. A global per-psi change would fix one group and push the other out of tolerance (the A90 stage 2+ would pass 10%). The A90 23 psi torque rule in `engine/test.js` (+15% wanted, +12% now) conflicts with those benchmarks. It stays as a reported miss, flagged for owner review, not retuned.
- **Superchargers: no engine change.** At matched boost the losses (blower drive power, charge heat, 2.5 degrees of timing on the competition map, a small VE drop) are each physically plausible. The P-1X proxy references ask for +69% at 8.5 psi, more than the roughly +58% that boost alone can give, so they are now marked information only in `engine/calibrate-induction.js`. LT1 proxy (-11.9%), TVS (-9.9%) and Whipple (-15.4%) need their source builds checked before tuning to them.
- **Audit flag (not changed):** 2,676 single-part cases lower peak power, about 1,740 from fuel conversions (E30 to methanol) and about 390 from piston swaps, mostly on stock builds without a matching tune. These read as real trade-offs, but they clash with the design rule that support parts never lower power. Owner decision: show them as amber (no effect without a tune), keep the loss with a warning, or require a tune.
- New `tools/scorecard.sh`: every accuracy and regression number on one screen.

## 2026-12-21 · v0.4.12 · Upgrades are never weaker than what they replace
Owner approved the crankshaft fix.
- **Cast Crankshaft**: it rated below the stock crank on 47 of 129 piston engines (cars and swaps). Any crank upgrade now holds at least 10% more torque than stock.
- **Aftermarket intakes on turbo and blower kits**: a smaller intake or filter no longer replaces the kit's larger inlet.
- Stock cars, the 16 benchmarks and all rule suites are unchanged. `engine/test.js` has two new checks. The lab page is rebuilt.
- Previous engine: `backup_misc/engine-history/cinder-engine.v0411-previous.js`.

## 2026-12-21 · v0.4.13 · Stock intakes restrict more
Owner approved the change.
- Pressure loss of the stock filter, intake tube, throttle body and manifold goes from .030 to .090, so intake upgrades are worth fitting.
- Stock power, torque and boost are unchanged on all 105 cars and 31 swaps (largest difference 5e-16, decimal rounding).
- Calibration is unchanged: 12 of 16 benchmarks within 5%, 16 of 16 within 10%.
- Test fixtures changed: `test-v031.js` 006 uses tighter parts, and its stock comparison allows 1e-9 for rounding. `test-v043.js` lets the last pulley step level off when the airflow ceiling is flagged. `test-durability.js` fits a race clutch in the dyno heat test.
- The previous engine is kept in `backup_misc/engine-history/cinder-engine.v0412-previous.js`.

## 2026-12-22 · Drivetrain fitment and Branch 08 handoff

- Shared JS and Python fitment use the chassis drive layout, even with a swap. The torque splitter requires AWD. This billet rear kit targets RWD. The lightweight flywheel requires a manual gearbox and retains its mass, rotating inertia and shift effects. Removed the older catalog's flat 3 hp rating.
- [Parts lab](../research/04-parts-impact/README.md) separates crank output, capped delivery and estimated wheel output. It can pass a build to the [08-01 quarter mile](../research/08-racing/README.md). The approved cooling and driveline bonuses remain in research.
- No change to engine calibration. The A90 23 psi torque comparison still misses. The former race calculation remains available for historical comparisons.
