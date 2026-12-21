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
