# Project brief: mobile drag-racing and tuning RPG (working title "Cinder")

Hand this file plus the folders beside it to any AI assistant or developer. Read it in full first.

## 1. What the game is

- A mobile drag-racing and car-tuning RPG in the side-view pixel drag-racer genre. It is an **original game**: its own name, art, car roster presentation, UI, prices and music. It takes no art, sprites, text, rosters, prices, music or code from any other game (including Pixel Car Racer or its wiki).
- Goals beyond the genre basics: a bigger catalog of parts and cars, RNG (rarity rolls, crates), deep statistics, more modes, online play, and an "On the Line" wagering mode.
- Visual direction: side-view pixel art, dark asphalt with an ember-orange accent (see design/home_screen.html).

### Naming, IP and art rules
- Car data uses real makes/models as **development placeholders** for realistic specs. Before launch each car needs a fictional replacement (`game_name`, blank for now) or a license from the manufacturer.
- Car sprites must be **original designs**. Pixel copies of real cars (even unbadged, "OEM-looking") need a license from the carmaker; licensed or commissioned OEM art can drop into the planned layered sprite system later.
- Engines use fictional names (`game_name`); `dev_reference` is internal only and must be removed before shipping. All part brands are fictional (Kestrel Turbo Works, Ironbark Blowers, Cinder Motorsport, Rook Tire Co., Quillon Fuel Systems…).
- "On the Line" wagers use in-game currency only. If players can buy that currency or cash out, app stores and many regions treat it as real gambling (age ratings, legal requirements).

## 2. Core design rules (decided by the owner; don't change without asking)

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

## 3. Files

| Folder | File | What it is |
|---|---|---|
| data | car_database.json / .xlsx | 105 cars with specs, base PR, valvetrain, gearbox type, shop price, dealer tier, rarity. xlsx has a Car Shop tab. |
| data | parts_database.json | **Source of truth**: 470 parts with ratings, notes, perks, fit/needs rules, ECU unlocks, groups, fuel model. |
| data | engine_swaps.json | 70 swap engines, swap rules and costs, bay map. |
| data | parts_catalog.xlsx | Viewable catalog: one tab per shop group, plus Turbo Engine Fit, Engine Swaps, Fuel Ratings. |
| sim | sim_engine.py, test_sim.py, scenarios.py | Simulation core, automated checks (must end `PROBLEMS: 0`), example builds. |
| web/sim_lab | index.html, app.js, engine.js, data.json | Browser test bench (Garage, Parts, Tune, Dyno, Live dyno with throttle lever, Tests). engine.js mirrors sim_engine.py. |
| web/sim_lab | build_data.py, gen_cases.py, parity.js | Re-export data.json; check JS vs Python on 400 random builds (only 1-lb weight rounding differences are expected). |
| web/tune_studio | index.html | Tuning UI prototype with guide and tune coach (demo dyno, not yet wired to the sim). |
| design | home_screen.html | Home screen (Drive, Garage, Parts Store, On the Line, settings) as plain HTML. |
| design | home_screen.dc.html | Same screen in the Claude Design canvas format. |
| tools | build.py, parts.py, swaps.py | Original generators. **Do not re-run parts.py** — it would wipe the later edits. |
| tools | fuel_ratings.py … car_prices.py | One-time migrations that added ratings, groups, fit rules, perks and prices. |
| tools | sheet.py | Rebuilds parts_catalog.xlsx from parts_database.json. |

Tool scripts may contain old absolute paths; set `GAME_DATA=path/to/data` for the sim.

## 4. How to run

```
cd sim
GAME_DATA=../data python3 test_sim.py
GAME_DATA=../data python3 scenarios.py
```
```python
from sim_engine import run
run("chevrolet_camaro_ss_6th_gen_2016", ["14-71 Style Drag Blower"])
run("toyota_sprinter_trueno_corolla_levin_ae86_1983", [], engine="eng_kaze_i6_3_0l_tt")
run(car_id, parts, tune={"boost_psi": 20, "timing_offset_deg": 2})   # gated by the fitted ECU
```
Results include `incompatible` (won't fit), `unused` (no effect), `locked` (tune settings the ECU blocks), flags, bottlenecks, ET, trap, PR, shift time, break risk.
Web bench: serve web/sim_lab (`python3 -m http.server`). After data or sim changes: run build_data.py, mirror the change in engine.js, then parity.js.

## 5. Simulation model

Stock curve → forced induction (turbo engine-fit band or blower drive ratio) → charge cooling → fuel → knock → airflow caps → ECU → heat → drivetrain → traction → quarter-mile time-step sim. Each stage has an hp capacity; beyond it a soft cap keeps a fraction (airflow 0.25, fuel 0.10 or 0.6 with protection off, ECU 0.20). Caps scale with rpm against the **stock** redline. Curve bias only reshapes the curve (scaled 0.35, capped −5…+3%). Mechanical limit = weakest of crank/rods/pistons/block; drivetrain = weakest of clutch/trans/diff/axles. Heat is judged on power surviving the other limits.

## 6. Status and known issues

- All tests pass (stock cars within 2.5% of factory hp; big-adder-on-stock; swaps; support never lowers power; realism checks).
- Big power-adder builds still need calibrating against real cars (a 14-71 Camaro on E85 makes ~580 hp/10.9 s in the sim vs ~900–1,100 hp/9s real). Trap speed runs ~5 mph high for its power; 0-60 too quick.
- Cam/heads add slightly less than real builds. Stock superchargers (ZL1, Hellcat) can't take pulley swaps yet. Tesla Plaid is priced at the top because its rating maxes at 999.

## 7. Next steps (backlog)

1. Calibration set: 15–20 documented real builds; tune launch, trap and stage caps to within a few percent.
2. ECU locks on Tune Studio tabs; wire Tune Studio to the sim.
3. Screens behind the home buttons (Drive mode picker, Garage, Parts Store, On the Line bet slip) as a clickable prototype.
4. Layered original sprite system (body, wheels, glass, lights, paint, hood/wing/flare/ride-height slots).
5. Economy: race payouts, wager odds and limits, crate drop tables.
6. Online: ranked ladder by class/PR.
7. Fictional names or licenses for every car.

## 8. Starter prompt for another AI

> I'm building an original mobile drag-racing and tuning RPG. Read PROJECT_BRIEF.md first, then the data and sim files. Follow the design rules in section 2 exactly, and keep the game original (no other game's art, rosters or prices; no replicas of real car designs without a license). parts_database.json is the source of truth: don't regenerate it from parts.py. Run `GAME_DATA=../data python3 test_sim.py` before and after any change and keep it at PROBLEMS: 0. If you change sim_engine.py, make the same change in web/sim_lab/engine.js and check with parity.js. Today I want to work on: ____.
