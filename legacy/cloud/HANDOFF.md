# Cinder: AI handoff 04 (2026-12-19)

Read this file first, then START_HERE.md (rules and change log). This replaces handoffs 01 and 02, which described a garage UI that has since been deleted.

## What Cinder is
An original mobile drag-racing and car-tuning RPG in the same genre as Pixel Car Racer, but with its own name, art, UI, prices, music and brands. It plays in landscape on a phone (844 x 390 design size) and is a browser prototype for now. Real car makes and models are development placeholders. **Keep the project private:** serve it only on 127.0.0.1 and don't publish it anywhere public.

## Where things stand
- **Playable build:** `web/game/index.html`. It has a styled layout with no generated art: dark charcoal, an ember-orange accent and chunky pixel buttons. It covers the full flow: splash, loading, title, first run, home, garage, dealership, parts store, part carousels, engine stand, dyno, tuning layout, drive setup, Christmas tree, results, settings and profile.
- **Parts editor:** `web/editor/index.html`, built by `tools/build_editor.py`. Every part name and variable can be edited there, with design notes per part, a pixel-art prompt per part, an "Art prompt pack" and a "Changes for Claude" change list. Outside claude.ai it saves to localStorage; Export and Import JSON move edits between machines.
- **Wireframe:** `web/app/` is the bare, graphics-free reference of every screen.
- **Sim tests:** `sim/test_sim.py` ends PROBLEMS: 0, with 36 fitment checks. A C6 Z06 with typical bolt-ons makes 559 hp, and NA cars gain about +12% from bolt-ons.
- **Parity:** the Python and JS sims agree apart from 1-lb weight rounding (12 of 400 cases).
- **Catalog:** 288 parts, 31 swap engines, 12 transmissions, 3 crates and 105 cars, 43 of them with pictures.

## Run it
```
python3 -m http.server 8765 --bind 127.0.0.1      # from the project root (Windows: py -m http.server ...)
open http://127.0.0.1:8765/web/game/              # the game (landscape phone size: 844x390)
open http://127.0.0.1:8765/web/editor/            # the parts editor
cd sim && GAME_DATA=../data python3 test_sim.py   # must end PROBLEMS: 0
cd web/sim_lab && GAME_DATA=../../data python3 gen_cases.py && node parity.js   # only 1-lb weight diffs allowed
```
No build step or npm is needed. `web/game/art` and `web/game/hd` are copies or links of `web/app/art` and `web/app/hd`.

## Premium parts update

Open PREMIUM.html offline to compare 25 revised items and 6 additions. See research/premium_names.json for ID-keyed names, descriptions and references. Model numbers identify the inspiration. Use Cinder stats for all game logic. New parts share existing art. The 282 original IDs, costs and mechanical values are preserved. Older spreadsheet exports and the artwork donor pack are historical. Run `sh tools/rebuild04.sh` from the project root to update all current data snapshots, including the wireframe, after editing the source definitions.

## Data pipeline (run in this order after any catalog change)
1. `python3 tools/tier_catalog.py`. It runs slim_catalog.py (reads backups/parts_database_full_470.json, which is included), then tiers, then `tools/apply_proposal.py`, then `tools/expand_catalog_3.py` and `tools/premium_catalog.py`. It writes `data/parts_database.json`. Add new catalog changes as a further step chained at the end of tier_catalog.py, so the build stays reproducible.
2. `cd web/sim_lab && python3 build_data.py` writes data.json.
3. `python3 tools/build_game_data.py` (from the root) writes web/game/data.js, keeps the pictures map and swapExtras, and adds a fallback `icon` per part.
4. Copy `web/sim_lab/engine.js` to `web/game/engine.js` and `web/app/engine.js`.
5. `python3 tools/build_editor.py` rebuilds the editor.
6. Run the tests and the parity check.

## Key data fields (parts_database.json)
- **Part fields:** `id, name, brand, tier (1-5), rarity, price, weight_lb, subcategory, stats{...}, compat, fit, needs, curve_bias, description, art (pixel-art brief), art_sprite, art_accent, art_new, slot (chassis only), suspension_tune (coilovers)`.
- **Tier colors:** T1 Gunmetal #8C96A0, T2 Green #4CB85A, T3 Blue #3C82DC, T4 Purple #9A5BD8, T5 Gold #E8A93A. Most tiers of a part share one sprite and change only an accent color, such as the o-ring color on injectors.
- **Fitment:** `fit.groups/fit.cars` allow and `fit.not_groups/fit.not_cars` block. `fit.not_turbo` and `turbo_ok_groups` handle headers, and every rule carries its own "why" text. `engine_groups` maps each car and swap engine to a group (us_v8_pushrod, eu_turbo, jdm_turbo, rotary, ev, diesel and so on). The same logic lives in `sim_engine.py fit_why` and `engine.js fitWhy`.
- **Sim specials:**
  - Intercoolers add no power; they raise the boost and hp limit.
  - Blower pulley x crank pulley x step-up gears multiply a blower's boost.
  - Nitrous comes in stages, with controller ramps.
  - `gain_scale: "inverse"` makes a part help small engines most (header dumps).
  - `fuel_mult` sets each fuel's extra fuel demand.
  - Apex seals use their own `apex_seals` type.
- **Brands:** The owner approved fictional brand variants and selected product names for the private prototype. Review names before release.

## Game screen layout decisions (owner-approved)
- **Main menu:** no car. Buttons on the right, in order: Career, Online, Garage, Dealership, Parts store, Settings. "Race" is called **Drive**.
- **Garage:** an empty, minimal room ready for future art, with the car as the centerpiece. A small stat box sits bottom-left. Parts, Dyno, Tune and Drive sit bottom-right for easy reach. Arrows switch between owned cars.
- **Dealership:**
  - NA, EU and JDM tabs sit top-center, and the car sits dead center.
  - A see-through, blurred spec sheet sits on the LEFT so the next car stays visible, and an arrow and price strip sits under the car.
  - A paint selector with 10 swatches recolors the car picture in the browser. Final art needs a paint mask per car.
  - Cars run from cheapest to most expensive.
- **Parts store:** an interactive room. Clicking a shelf item opens a carousel of matching parts, from the lowest tier to the best.
  - Wall, left to right: Intake & fuel (Air filter, Intake, Intercooler, Fuel), Electronics & exhaust (ECU, Ignition coil, Muffler, Header), Engine internals (Piston, Crankshaft, Camshaft, Cylinder head, Rotary), Power adders (Turbo, Supercharger, Wastegate, Nitrous bottle, Nitrous controller).
  - Floor, left to right: Suspension, Cooling, Chassis, Wheels, Tires, Engines, Transmission.
- **Mobile:** fills a landscape phone with safe areas and shows a "turn your phone" screen when upright. Android gets a full-screen button.

## How the owner likes to work
- They want to choose items themselves. Offer a plain numbered list and let them pick; don't add a big batch they didn't pick. Checkbox pickers confused them.
- They want structure and function first, with art later. When they say "no art", build layout and placement only.
- They often write long voice-to-text messages. Read the whole thing, act on everything in it, and flag contradictions in one short question.
- They prefer short replies. They are usually on a phone in landscape.
- **Hard lines:**
  - No copies of Pixel Car Racer content: roster, prices, graphics.
  - No 1:1 replicas of real cars or OEM-replica sprites.
  - The owner now wants recognizable brand variants for premium parts. Keep the artwork original and unbranded.

## Open threads
- **Next step the owner was choosing:** a code-driven pixel-art effects lab, following https://www.spritefusion.com/blog/how-to-make-good-pixel-art-effects-with-claude.
  - Make 5–10 drafts of one effect side by side, loop each one, let the owner pick, then refine.
  - Candidates: burnout tire smoke, exhaust flames on shifts, nitrous purge, wheelie-bar sparks, tree glow, dyno knock puff, glowing turbo.
- **Unanswered questions:** delete the old "Old list (115 parts)" tab in the art Sheet? Tick "Art done" for the 203 drawn items? Which extra blowers to add? (The editor may cover the last one.)
- **Backlog:**
  - swap shop logic (fit, cost, dyno preview) and transmission swaps in the sim;
  - 4 tracks with density altitude, temperature and prepped or unprepped surface feeding the sim;
  - tire calibration, engine wear and damage, a diesel model, EV torque;
  - model-specific exclusive parts (see research/fitment_rules.json `exclusives`);
  - a suspension tuning screen using `suspension_tune`;
  - real-time quarter-mile racing (launch, shifts, time slip);
  - online play, which needs server validation and no real-money wagering.

## Folder map
- `data/`: parts_database.json (catalog), car_database.json, engine_swaps.json and related data.
- `sim/`: sim_engine.py (the reference sim) and test_sim.py.
- `web/game/`: the live styled build.
- `web/app/`: the wireframe, plus art/64, art/128 and hd/ car pictures.
- `web/editor/`: the parts editor.
- `web/sim_lab/`: the JS sim, data.json and parity tools.
- `web/tune_studio/`: an older tuning prototype.
- `tools/`: the catalog pipeline and builders.
- `research/`: fitment and part-ladder research with sources, plus the owner's applied editor edits.
- `assets/`: car sprite atlas and art, and store_art/Cinder-Store.js (the owner's 203-item pixel-art pack).
- `START_HERE.md`: the owner's design rules and the full change log.
