# Cinder • AI handoff 02
Current release • Animated four-bay Home and selected-car Garage

Read GARAGE.md next. The playable entry is web/garage/index.html. The files in design/ are historical concepts only. This is an editable snapshot of the project. The web/garage directory matches the deployed source at commit 31ef4aa35c3092f721a23d7ea179abc4adfb7476. Keep this project private. Login credentials, hosting access, personal save data and .git history are excluded.

## What changed since the first handoff
- The default launch screen is the animated four-bay shop. Home uses Canvas 2D in workshop.js with separate interactive HD vehicle images. Its 12-second loop includes a mechanic, instruments, lighting, sign and dust. It pauses behind menus and in Garage. Use the motion button to pause it manually.
- Tap a car to select it. The lower-left model button opens My Cars. Choosing another vehicle replaces the active slot unless it is already parked. Garage transitions to the smaller single-car Phaser view. Home returns to the four parked vehicles.
- app.js handles selection, storage, menus and timing. home.css controls the transition. slots.json is copied into app.js as bayLayout. Update both together. Preserve the 42 IDs, four distinct bays and cinder.garage.v1 saves. Player progress is local to each browser origin.
- The simulation tests passed. Automated DOM checks covered selection, navigation and restoring the lineup. Browser capture timed out on this revision, so visually verify the animation, scaling and both transitions on a landscape phone before further UI changes. Test the garage with the R34 and a compact hatchback.
- This is a web prototype. Drive computes results. The player does not yet operate a real-time race. No new feature has been authorized by this handoff alone.
## Run locally
From the extracted project root run `python -m http.server 8000 --bind 127.0.0.1` (Windows can use py instead of python). Open http://127.0.0.1:8000/web/garage/ in a modern browser. Serve over HTTP for Phaser's texture loader. No npm build needed. If the environment manages preview servers use its equivalent with the same root. For a standalone static preview the contents of web/garage are the site root. Show the live preview beside the conversation when supported.

## Current decisions
- Original side-view pixel drag racing and tuning RPG. Dark asphalt, ember-orange accents, landscape 844 × 390 design. Desktop phone frame. Keep the smaller car scale, 289 × 105 maximum at design size, wheels grounded. Preserve existing art. Real model names are development references.
- Phaser 3.90 in JavaScript. garage-scene.js draws the room, vehicle and shadow at double resolution. view.js draws SVG controls and the fallback scene. Update both for layout changes. app.js handles navigation, builds, store, saves and garage interactions. phone.css handles responsive display. index.html includes CSS and embedded db and pictures maps.
- Authoritative illustrated roster is assets/manifest.json. Keep all 42 entries matched by ID. Never select the first 42 database rows. 105 cars remain in the larger spec database intentionally. Removed original sprite numbers were 3, 5, 7, 8, 9, 11, 12, 14, 15, 24, 25, 26, 29, 37, 38, 40, 44, 45, 46, 49, 50, 61, 62, 63, 64, 65, 66, 70. Do not restore them. See assets/README.txt for wheel pivots and body atlas details. The garage uses separate HD images. The race atlas is ready for integration.
- See GARAGE.md for demo behavior. Browser saves use cinder.garage.v1 and selectedId. Preserve money and inventory on upgrades. The app is a browser demo. Native packaging, real-time racing, online play, accounts, progression and wagering are unfinished. Tune Studio is a separate prototype. The original home page is an earlier design.

## Engineering
Run the Python suite before and after edits. From sim on Windows PowerShell use `$env:GAME_DATA='../data'` then `py test_sim.py`. On Unix use `GAME_DATA=../data python3 test_sim.py`. Expected PROBLEMS: 0. Mirror simulation changes in web/sim_lab/engine.js and web/garage/engine.js. Check parity using the tools in web/sim_lab. Review legacy absolute paths before running scripts. If updating data, keep the web/sim_lab/data.json export and the embedded garage db synchronized. Never run tools/parts.py to regenerate the curated database.
Test switching through all cars, inventory transfers, incompatible and inactive parts, store purchases, dyno, Drive and saved state. Preserve the original IDs. No real-money betting. Future competitive results and inventory need server validation.

## Suggested next milestone
If the owner wants racing, build one playable offline quarter-mile scene with launch, throttle, manual shifts, time slips and garage return. Keep simulation time independent from frame rate. Reuse the current build and compare with baseline simulated runs. Confirm the next task with the owner before changing scope.

## Owner's design rules from the original brief

1. **No level walls on parts.** Any part can be bought at any time with enough money. Gate by price only. `level_req` is legacy: ignore or remove it.
2. **Parts interconnect; gains are real, not additive.** Power comes from the weakest link. A huge blower on a stock car gains little or loses power; gains appear as support (fuel, ECU, cooling, internals, drivetrain, airflow) is added.
3. **Compatibility by engine style.** Players may select ANY part. If it doesn't fit (layout, valvetrain, gearbox, displacement, aspiration, rotary), show a red "Not compatible" warning and the sim ignores it. If it fits but does nothing (wastegate with no turbo, pulley with no blower, intercooler on NA, two power adders), show an amber "Not needed / no effect" warning. Examples: drag blowers (6-71…14-71) are V8/V10 only, so not on an M3 Competition; clutches need a manual, converters an automatic; pushrod parts need an OHV engine.
4. **Every part has a real-world style rating** (`rating` = kind, value, unit, label, plus a plain `note`): gain (hp added), strength (hp it survives), torque (lb-ft it holds), shot (nitrous hp), cooling, fuel, boost, traction, weight, tune, feature.
   - Intakes +5 to +35 hp by tier (rated on a typical 300 hp engine; actual = gain_hp × clamp(sqrt(stock_hp/300), 0.5, 1.6); NA engines get 60% of intake/exhaust ratings).
   - Turbos/superchargers: rated gain from +45 hp (smallest) to +2,500 hp (largest drag blower), reachable only with full support.
   - Injectors: hp = cc/min ÷ 10.5 × 0.85 duty ÷ BSFC × cylinders. BSFC NA 0.50, turbo 0.60, supercharged 0.65. **E85 needs 30% more fuel (×1.3).** Pumps: hp = LPH × 1.63 × 0.75 ÷ BSFC. 1000cc on a turbo V8 ≈ 1,079 hp gas, 830 hp E85.
5. **Supporting parts give secondary perks** the sim uses: faster shifts (clutch, flywheel, BOV), lighter rotating mass (flywheel, wheels, driveshaft), sooner spool (wastegate, boost controller), knock margin (sensors, tune sessions), fuel headroom (rails/regulators), lower breakage (diffs, axles, cooling, gaskets). Parts flagged "no effect" give no perks.
6. **Realistic bolt-ons.** Bolt-ons overlap: within each group (intake side, exhaust side, top end, tune/ignition) the biggest gain counts 100%, then 35%, 20%, 10%, 5%. Benchmark: C6 Z06 typical bolt-ons ≈ 560 crank / ~490 whp (real ~500 whp). Tests enforce this.
7. **The ECU unlocks tuning features.** Stock: nothing. Unlocked (Reflash): fuel, timing, rev limit. Piggyback: fuel, boost target. Unlocked+ (Tuned Stock): + boost target, launch rpm. Standalone (Plug-In): + boost ramps/by gear, 2-step, flat shift, traction control, protection off. Full Standalone: + transbrake, nitrous ramps, anti-lag, flex fuel. Race standalone: + timing by gear, multi-stage boost, data logging. Locked settings stay stock with a warning.
8. **Semi-in-depth tuning menu** in the style of enthusiast PC tuning software, simplified, with help text and a tune coach.
9. **Engine swaps**: any engine into any car, with bay-size, mount, harness and drivetrain-conversion costs.
10. **Ranking:** PR 100–999, classes D/C/B/A/S/R/P/X. eff = (0.7 × hp/weight × 1000 + 0.3 × tq/weight × 1000) × traction (RWD 1.0, FWD 0.94, AWD 1.08, +0.03 mid/rear engine); x = ((eff − 40)/190)^0.6; PR = 100 + 899x.
11. **Car economy (original formula):** price = 4000 × e^((PR−100)/165) × (1 + 0.06 × (popularity − 3)) × era (1.25 pre-1975, 1.10 pre-1990) × exotic 1.6, rounded. Dealer tiers Starter/Street/Sport/Pro/Exotic/Hypercar; rarity common→legendary; sell-back 70%.
12. **Shop catalog**: 9 groups → sections → part types (`group`, `section`, `type_label`, and `catalog_tree` in parts_database.json): Induction, Exhaust, Fuel, Engine, Electronics, Cooling, Drivetrain, Chassis, Wheels & tires.

