# Cinder: start here
**Read HANDOFF.md first.** Handoff 04 supersedes earlier naming guidance. The premium catalog has 288 parts. It describes the current build (web/game/), the parts editor, the pipeline and the open threads. This file keeps the owner's design rules and the full change log below.

Handoffs 01 and 02 described web/garage/ (a four-bay Phaser garage). That UI was deleted on 2026-12-19; a copy (garage_with_graphics zip) was kept but is left out of this export to save space.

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


## Planned (owner, 2026-12-18)
- Four main drag tracks, each with its own density altitude (DA) and temperature, plus a selectable surface: prepped or unprepped. These should feed the sim (air density → power, temperature → heat and knock, surface → grip and 60-ft).
- Dyno screen is a plain dyno pull with a **Tuning** button. Tuning opens the live tuning bay: live dyno chart top-left, the car on rollers bottom-left, the full tuning menu on the right (Fuel, Spark, Boost, Limits, Loads, Tunes), with saved tune slots per car and component load monitoring.

## Reset to wireframe (2026-12-19)
- The graphic garage (web/garage: four-bay art, workshop art, Phaser scene, fonts, styles) and design/ mockups were removed. A full copy is in backups/garage_with_graphics_2026-12-19.zip.
- Kept: all car art (assets/, web/app/hd/), all data, the sim, Sim Lab and Tune Studio.
- New base: web/app/ is a bare-bones, graphics-free wireframe of the full flow: app icon, splash, loading, title, first run, home hub, garage, dealership, parts, engine swaps, dyno, tuning, race menu, staging, results, settings, profile and a screen map. Each screen shows its "to spec" notes under the phone.
- Process: spec one screen at a time (purpose, contents, actions, where it leads), then build it out in the wireframe before any art.

## Parts catalog slimmed (2026-12-19)
- 470 parts -> 115, via tools/slim_catalog.py (re-runnable; reads backups/parts_database_full_470.json).
- Plain descriptive names (Small Turbo, Race Camshafts...), no brands, and every part has a `description` (what it is, key numbers, what it fits). `old_name` keeps the previous name for reference.
- Kept one part per real step plus every engine-specific part (rotary ports/apex seals, NA-only and boost-only internals, big-V8 drag blowers, ITBs, converters, DCT and AWD parts).
- Stats, fit rules and ids are unchanged for kept parts. sim/test_sim.py now uses the new names. parts_catalog.xlsx is out of date.

## Tiers and pixel-art briefs (2026-12-19)
- tools/tier_catalog.py (runs slim_catalog.py first) gives every engine component a 5-tier ladder: pistons, rods, cranks, blocks, head studs, overbores (4), cams, valve springs, heads, rotary port kits, injectors, fuel pumps, fuel rails, ignition, ECUs, radiators. Engine-specific extras stay on top (NA/boost pistons, strokers, boost cams, pushrod lifters). Turbos: 5 sizes, each with a billet in-between step; superchargers: a size range per type. 177 parts.
- Tier colors (menus and art accents): T1 Gunmetal #8C96A0, T2 Green #4CB85A, T3 Blue #3C82DC, T4 Purple #9A5BD8, T5 Gold #E8A93A (= rarity common..legendary). Stored in parts_database.json as tier_colors; the art style guide is art_style.
- Every part has art (pixel-art brief), art_sprite (which drawing), art_accent and art_new. Most tiers of a part reuse one sprite with a recolored accent region.
- Sheet "Cinder store items" (claude.ai artifact) lists all 223 store items (parts, engines, transmissions, crates) with tier, description, sprite and art brief, plus an "Art guide" tab.

## Store art pack (2026-12-19)
- assets/store_art/Cinder-Store.js is the owner's art pack: 64 and 128 px pixel art for all 203 store items (parts, engines, transmissions, crates). It is self-contained (images embedded) and has its own CLI for swapping one item's art (see its header comment). Its "garage v2" hooks target the old deleted garage UI and are not used.
- assets/store_art/id_map.json maps the pack's ids to game ids. web/app/art/64 and web/app/art/128 hold the same PNGs named by game id; the wireframe loads them from there.
- If the pack changes, re-extract: parse the `records` and `images` blocks (JSON) and write art/<size>/<game id>.png, matching items by name.

## Live layout build (web/game/), 2026-12-19
- `web/game/index.html` is the styled live version: same game logic as the wireframe (`web/app/`), CSS-only design, no generated art.
- Look: dark charcoal and an ember-orange accent; chunky pixel buttons with a hard drop shadow; Pixelify Sans for labels and Barlow Condensed for numbers (fonts bundled in `web/game/fonts/`).
- `art/` and `hd/` are symlinks to `web/app/`. Save key `cinder.game.v1` (separate from the wireframe's).
- Race result: your ET against a stock opponent car. Win pays $1,500, a loss pays $250.
- Artifact: "Cinder", slug 26e3e4f0-d20c-460d-a564-99e5900073e4, owner-only. 276 files, so republishing everything takes two publish calls.
- Update: part lists and the dealership now use a carousel (`carousel()`/`carouselEnter()`). It sorts from the lowest tier to the best for parts and from cheapest to most expensive for cars, and remembers its position per category. The dealership has NA, EU and JDM tabs (by the car `origin` field; US counts as NA). The garage is an empty room with the car in the middle, the stats at the bottom left, and Parts, Dyno, Tune and Drive at the bottom right.
- Update: the dealership puts the car dead center in an empty showroom. NA, EU and JDM tabs sit top-center, a see-through blurred spec sheet (`dspec()`) sits on the right and changes with the car, and the arrows and price strip sit under the car.
- Update: the spec sheet moved to the left, slightly smaller and vertically centered. A paint selector (PAINTS, paintSrc, applyPaint) recolors the car picture in the browser: saturated cars swap their body hue, and white, silver and grey cars tint only the panels above the wheels. The color bought is saved per car (save.paint) and shows in the garage. Final car art should include a paint mask per car.
- Update: the page fills a landscape phone screen. The game keeps its 844x390 shape and scales to the screen, with black bars on phones of a different shape, respecting the notch safe areas. Held upright, it shows a 'Turn your phone sideways' screen. A full-screen button shows on the title screen where the browser supports it (Android Chrome; iPhone Safari does not). On a computer it keeps the phone frame.
- Update: the parts store wall now runs, left to right: Intake & fuel (Air filter, Intake, Intercooler, Fuel), Electronics & exhaust (ECU, Ignition coil, Muffler, Header), Engine internals, Power adders (Turbo, Supercharger, Nitrous bottle). The Fuel item merges the old Injector and Fuel jug items. The floor runs Suspension, Cooling, Chassis, Wheels, Tires, Engines, Transmission.

## Fitment, exclusivity and new part lines (2026-12-19)
- Research: `research/fitment.md` + `fitment_rules.json` (engine groups for all 105 cars and 31 swap engines, per-family rules) and `research/part_ladders.md` + `proposed_parts.json` (new/modify/remove/move).
- Pipeline: `python3 tools/tier_catalog.py` now ends by running `tools/apply_proposal.py`, so data/parts_database.json is 216 parts (was 157). Then `cd web/sim_lab && python3 build_data.py`, then `python3 tools/build_game_data.py` (from the root) for web/game/data.js; copy web/sim_lab/engine.js to web/game/ and web/app/.
- Fit schema on parts: `fit.groups`/`fit.cars` (allow), `fit.not_groups`/`fit.not_cars` (block), `fit.not_turbo` + `turbo_ok_groups` (headers), each with its own why text. `P.engine_groups` maps car id / swap id to a group. Same code in sim_engine.py `fit_why` and engine.js `fitWhy`.
- Key exclusives: headers are NA/supercharged only (Subaru EJ excepted), downpipes are turbo only; Truck/NA/Boost/Nitrous cams are US V8 only, solid-roller is pushrod V8/V10; apex seals (in pistons) and port kits are rotary only; single throttle bodies don't fit factory-ITB cars; twin-blade throttle body US V8; top-mount intercooler only Subaru EJ, R53 Mini and FC RX-7; drag blowers US V8; EVs keep only cooling, chassis, wheels, tires, suspension.
- Sim: intercoolers add no power (every boosted build cools at 0.75 until it passes its intercooler's hp or psi rating, no intercooler = 1.35x factory hp / stock boost + 6 psi); blower pulley x crank pulley x step-up gears multiply a blower's base boost, capped by the kit; parasitic loss x mult^2; belt-slip warning past +25%; a small downpipe caps a big turbo; an undersized wastegate makes boost creep; nitrous stages come in every 0.6 s (or ramp with a controller), dry kits need injector headroom, the nitrous cam adds 8%. New `needs` key: nitrous.
- Game shelves: Engine internals = Piston (pistons, rods, rotary port kits), Crankshaft (crank, block), Camshaft, Cylinder head; Power adders = Turbo, Supercharger, Wastegate (gates, boost controllers), Nitrous bottle, Nitrous controller (controllers, heater, purge). Part cards show the won't-fit reason. Each part has an `icon` (own picture, else its art_sprite, else one of the same type).
- Not done yet: the model-specific exclusive parts in fitment_rules.json `exclusives` (IS38, single-turbo conversions, port injection kits, etc.), the optional DI-only wet-nitrous rule, the diesel part ladder.

## Parts editor (web/editor/), 2026-12-19
- Built by `python3 tools/build_editor.py` from `tools/editor_template.html`. It reads the catalog, swaps and game shelves, and uses the game's fallback icons. Rebuild it after every catalog change.
- Artifact: "Cinder parts editor", slug b8eda475-1dba-4756-900d-03f722a636e2, owner-only, capabilities db + downloads.
- Edits save to db `edits/<itemId>` and `settings/style`. To read them back, use db_list on collection `edits` and db_get on `settings/style`. If the cloud isn't available, it falls back to localStorage.
- The game artifact now has 216 parts and fitment rules (see the exclusivity section above).

## Expansion 3 (tools/expand_catalog_3.py, chained from tier_catalog.py), 2026-12-19
- 216 → 282 parts. Every part has an invented shop brand (`brand`), shown on store cards. The catalog's `brands_note` says to run a trademark check before release.
- New and wider lines: air filters (cones by size, panels), intakes (short-ram, big-tube, carbon, car-specific ram-air for Corvette/Camaro/CTS-V, twin intakes for European and Japanese twin-turbo cars), manifolds and plenums (dual-plane, high-rise, LS high-ram, carbon, stainless), injectors renamed by type, fuels (E30/E50/E85/E98, 100/110/116 race gas, methanol), ignition (2-step, timing retard), exhaust (axle-back, valved, straight pipe, side exit, turbo-back, fender and hood exit, zoomies, header dumps), 8 coilovers with `suspension_tune`, 20 body and chassis parts, 12 wheels.
- Body and chassis parts stack in the game: each replaces only a part with the same `slot`.
- Apex seals moved to their own `apex_seals` type, with a new Rotary shelf item under Engine internals.
- Supercharger names and art: the 1.9L factory-style roots blower is the late-model V8 look with an intercooler lid, low-profile roots, big-inlet twin-screw, gear-drive centrifugal head units.
- Sim: `gain_scale: "inverse"` (small engines gain more), `fuel_mult` per fuel, and `apex_seals` counts as a durability part. Same in both sims.
- The user's 11 editor edits were applied; their db docs are marked `applied: true` and the editor hides them.
- Editor: brand, slot and suspension_tune fields, plus an "Art prompt pack" button.
