# Cinder 05 / Engine Studio

Standalone Build 02 design review. Open Cinder-Engine-Studio.html in a browser. The HTML includes the catalog art, fonts, model and controls. No server, network requests, installs or account are needed for the simulation. Project reference links in the review section are optional.

## First test

1. Start with the 5.3 V8 single turbo example. Tap Pin baseline. The dashed line is the pinned channel.
2. Open Limits. Select a speed to examine scanner data. Find base fit suggests a single support package at the current tune. Try fit pins the old run and previews the new combination.
3. Change the induction system, then review the flow path. Airflow, fuel delivery, charge temperature and ECU corrections share one sweep. Select a manual calibration on a supported controller to edit the trim tables.
4. Enter the test dyno. One $250 simulated fee covers unlimited pulls. Use the existing test shelf to change a part. Select new upgrades in free preview before entry to put them on the shelf. New platform selection, external imports and shopping require exit. Credits can be reset in Math & review. Street ($500) and Competition ($1,500) are optional simulated tuning services.
5. A timed pull lasts eight seconds. It pins the completed result and saves the initial state to Build log. The solid curve now predicts the next pull with the hot engine and remaining nitrous. Preview sliders update at once between recordings. During a timed recording controls lock to keep that pull reproducible.
6. Use Export for a complete JSON review and Sweep CSV for the solid prediction. To export a completed pull's trace, leave the dyno and load the matching entry from Build log first. The older bottom-end review JSON is accepted as one translated active setup, with no old logs or decisions imported.

The game design bench permits unlimited free previews, including exact output. Production gameplay can hide that output in Build Lab. The review file has no connection to a live game, wallet or inventory. Decisions update the local review only. Keep a JSON backup before transferring devices.

## Using the engine outside the review screen

engine.cjs is a dependency-free CommonJS entry point generated from catalog.js and model.js. It uses the same code as the browser version. Use Node 20 or newer.

```js
const cinder = require('./engine.cjs')
const state = cinder.preset(0)
const pull = cinder.sweep(state)
const fit = cinder.baseFit(pull)
console.log(pull.hp.hp, pull.tq.tq, pull.worst, fit.spent)
const nextRun = cinder.finish(pull)
console.log(cinder.sweep(nextRun).hp.hp)
```

- fresh(169) loads the factory LS. ids includes 31 original profiles (157 through 187) and development fixture 156. Presets are numbered 0 through 7 in the same order as the screen.
- Change a state via setPart(state, slot, index) or edit a copy and call normalize(state). All part numbers are frozen catalog indices, with -1 for factory or unused. For durable external references use the original string IDs printed by inv(state). Avoid mixing numeric indices from other store versions. Validate inputs against slots and exclude before installing. The model API assumes trusted typed state. See ui.js for file validation and session rules.
- sweep(state) returns rows every 100 RPM plus any partial endpoint, peak output rows, stress ratios, events, wear, heat, remaining bottle and the shift preview. Clone the starting state before editing it. finish(pull) returns the post-run state. point(state, build(state), rpm, bottleFraction) evaluates one point at fixed conditions.
- Power is mechanical hp. Torque uses lb-ft. Temperatures use °C. Cylinder load uses a BMEP index in bar. Boost is gauge psi. Air and fuel rates use g/s. The pressure, mass, kinematic and wear graphs are balance models. Their thresholds should never guide real-world vehicle modifications.
- singleFit(pull) returns the first local recommendation. baseFit(pull) follows successive constraints using low-cost substitutions and reports unresolved limits. This is a greedy helper. It does not guarantee the global minimum price. Prices exclude assumed installation items. A failed, overheated or speed-limited engine may need a service or a lower request instead.
- No code has been merged into Cinder. If porting, share the engine module between dyno, scanner, testing and racing. The supplied model represents steady RPM samples and end-of-pull thermal updates. It is not a frame-by-frame vehicle, transmission or drag simulation.

## Model scope

The original catalog supplies 127 selectable upgrades, one bundled lifter and pushrod entry, 31 engine or drive profiles, names, prices and sprites. Existing stock peaks are calibration anchors. Curves between them, dimensions, per-family strength scaling, turbo behavior, calibration trims and thermal coefficients are game proposals. The 5.3 is an extra test profile. Old flat horsepower gains and ECU bonuses are not stacked on the new calculations. Torque depends on reference breathing and delivered mass. Pressure losses, thermal state, fuel headroom and timing corrections can change output compared to the earlier bottom-end study.

Factory variants match catalog peak hp and torque by construction. No physical dyno traces were used. Rotary, diesel and EV profiles are simplified branches. Boost response is an RPM envelope and a separate shift recovery approximation. Combustion, compressor maps, oil circulation, cooling, lubrication, motor controls and battery behavior are not component-level physical simulations. Wear and roll previews are scoped to assemblies, not a permanent item economy. Lowering a mechanical limit reveals overload and repairable wear. ECU protection handles fuel, temperature, boost and knock instead of hiding mechanical overloads. Only the editor controls relevant to this engine bench are included. No traffic, PULLR racing, career progression, drop economy or multiplayer is implemented here.

## Rebuild and test

Run python3 pack.py, then node test.cjs. The first command rebuilds both the standalone HTML and engine.cjs. Test results are included in test-results.txt. The UI tests exercise event handlers using a simulated DOM and clock. They do not check browser rendering, actual file download or CSS layout. Barlow Condensed is bundled under OFL.txt.

The original Cinder-04-Parts-Store.html, Cinder-05-Engine-Simulation.html, Cinder-06-Forced-Induction.html and Cinder-05-Bottom-End.html designs were left intact.
