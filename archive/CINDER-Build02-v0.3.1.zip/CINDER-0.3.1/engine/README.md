Current release [v0.3.1](../README.md) · The following notes preserve the original design history.

# CINDER shared engine, Build 02 v0.1 (2026-12-20)

One engine module for the dyno, tuning screen and racing. Approved by the owner on 2026-12-20: build on Engine Studio's math and the 288-part catalog.

## Files
- `cinder-engine.js`: the model. Works in Node and the browser (`CinderEngine.make(data, fitment)`).
- `test.js`: checks. Run `node engine/test.js` from the build02 folder.
- Data: `game/web/sim_lab/data.json` (cars, 288 parts, swap engines, per-engine factory boost). Fitment: `game/web/sim_lab/engine.js` (fixed Build 01 sim, red and amber rules).

## Use
```js
const E = CinderEngine.make(data, Sim)                 // Sim = the Build 01 fitment module
const pull = E.run(carId, partIds, swapEngineId, tune) // tune: {boost, map:'base'|'street'|'competition'|'manual', lambda, timing, fuelMap, sparkMap, boostMap, gear, protect, nitrous_on, nitrous_rpm}
pull.curve        // [{n, hp, tq, psi}] every 100 rpm, for the dyno chart and the race
pull.rows         // full detail per rpm: air g/s and CFM, lambda, knock, timing, IAT, airflow path use, part stress
pull.worst, pull.events, pull.drivetrainTq, pull.incompatible, pull.unused, pull.locked
```

## What comes from where
- Engine Studio model 2.0: factory torque anchor, air mass to torque, compressor heat, intercooling, fuel lambda balance, knock and timing, protection, part stress (block, pistons, rods, crank, valvetrain, rotor), heat and wear.
- Cinder.Airflow/1: an airflow path of real parts with CFM capacities (filter, intake tube, intercooler, charge pipe, throttle body, intake manifold, exhaust manifold, downpipe, exhaust). Each has a loss at capacity and a hard ceiling.
- Build 01 (fixed): fitment, no-effect parts, ECU unlocks, per-engine factory turbo boost.

## Changes from Engine Studio
- Parts by catalog ID and tier, not frozen indices. Every one of the 105 cars and 31 swap engines gets a profile from its data.
- Stock crank holds 1.5x stock torque (finding 37). The free base map pulls timing only for knock-relevant changes (boost, compression, power adders), so heads and cams no longer lose power (finding 35).
- A raised rev limit with a bigger cam carries the power peak higher (finding 36). A lean mixture adds knock. Boost controllers never cap boost when the ECU can set it (finding 32).
- Rotaries count two injectors per rotor. Car redlines rise to where factory torque meets factory power (S2000 fix).

## PROPOSED values (need owner sign-off)
Airflow path headroom (1.3x stock flow) and losses at capacity (manifold .14, exhaust .16, downpipe on turbo cars .10); tier capacity multiples 1.35 to 2.75; intercooler efficiency by tier (68 to 92%); factory turbo flow 1.5x stock hp; fuel blend constants; stock crank 1.5x torque; stock turbos fade 15% near redline on the stock tune; a part becomes a hard ceiling past 1.5x capacity; kits bring their own inlet; sized twin-screw kits rated on 5.0 L; alcohol cools the charge 20 K per charge_cooling point, at most 60% of the heat left after the intercooler.

### Engine data (v0.3): game/data/engine_specs.json
Every combustion car (104) and swap engine (30) has a factory redline, compression ratio and rated-power rpm: 69 high confidence (published), 52 medium (widely reported), 13 low (estimates, listed in the file). Six cars known to make more than their rating get a measured output for the sim (A90 2020 385 hp, 335i 325, R32 300, R33 310, R34 320, GNX 300); the official rating still shows in the game. Five swap redlines differ from engine_swaps.json (SR20 7,500, 4G63 7,000, EJ25 6,700, 1JZ 7,000, 2JZ 6,800); the shared engine uses the spec values, the swap file is unchanged.

### Turbo maps and knock (v0.3)
- Timing is measured from best timing. Knock index = pressure ratio x (compression/10)^1.3 x (charge K/313)^2; knock starts 9.1 x ln(index/0.70) deg before best timing on 93 octane. Octane, ignition tier and a rich mixture (1.2 deg per 0.1 lambda) move that line.
- Factory maps run at least 4 deg short of best timing and 2 deg inside knock, using each engine's real compression and stock boost, so low-compression turbo engines (2JZ, RB26) carry their own headroom.
- The free base map follows its load table: more boost, less timing, 2 deg extra with a kit or new pistons (replaces the flat 4.8 deg reserve).
- Factory turbo maps run rich at full load (lambda .78, superchargers .80); tunes lean to .85 boosted, .88 NA. Power falls 3% at 0.1 lambda from best.
- Spark curve flattened to 1 - .0006 x deg^2 (about 6% at 10 deg retard).
- Rotary turbo spool uses twice the listed displacement.

## Test results (v0.3)
Rules (engine/test-results.txt): PROBLEMS 0. Every car and swap makes its factory (or measured) hp and torque, no NaN or negative curve, timing pulls reduce knock, FD RX-7 single turbo passes, EV full torque from low rpm.
Calibration (engine/calibrate.js, engine/calibration-results.txt): 16 builds. v0.1 5/15 within 5%, 9/15 within 10%, worst 66%. v0.2 8/15 and 13/15, worst 19%. v0.3 12/16 within 5%, 16/16 within 10%, worst 8.5% (A80 6766 on E85, -8.5%).
Benchmark changes in v0.3: 14-71 build gains water-meth (owner: correct support mods); STI tuned target 390 to 370 (middle of 300-330 whp at 12-15% AWD loss); new STI stock-ECU benchmark from DSPORT's same-dyno ratio (sim +0.8%).
Rule-test target still missed: A90 Reflash on the free base map at 23 psi gains +9% hp, +12% torque (target asks 15%+ torque).

## Not done yet
Racing still uses the Build 01 quarter mile; the next step plugs `pull.curve` into a new race sim. The game, Sim Lab and studios still use their old sims until they are switched over.

- Fix (v0.2): the "Airflow ceiling" tag showed whenever path losses rose above stock. It now shows only when a part is pushed past 1.5x its capacity (a real ceiling). Power numbers are unchanged.
