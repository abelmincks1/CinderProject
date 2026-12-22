# CINDER — MVP Vertical Slice, Starter Economy & Mobile Part Picker Specification

**Status:** Canonical product & systems specification locking owner decisions `D-P2`, `D-P5` (starter economy & 3 starter cars), and `D-P7` (2026-12-22), defining the progression-sorted mobile part picker UX (`04-01` / `02-03`), and establishing the owner-approved 5-stage build sequence.
**Runtime Stack:** Pure HTML / JS / Node (`roadmap/project.json:D-P1` — no Godot; zero external runtime dependencies).
**Catalog & Code Grounding:** `game/data/car_database.json` (105 cars), `game/data/parts_database.json` (295 parts across 49 subcategories), `core/fitment.js`, `core/tuning.js`, `core/suspension.js`, `engine/cinder-engine.js` (Build 02 v0.4.11), `research/04-parts-impact/impact.js`, `research/08-racing/race.js`, `schema/build.schema.json`, `roadmap/project.json`, `AGENTS.md`.

---

## 1. Locked Owner Decisions (`D-P2`, `D-P5`, `D-P7` — 2026-12-22)

### 1.0 Preserved Foundation Invariants (Already Locked)

These non-negotiable rules from `AGENTS.md`, `roadmap/project.json`, and `research/05-01/CINDER-05-decisions.md` apply across every stage of the MVP:

- **Single shared physics calculation:** Dyno, tuning, and racing evaluate the same build through the same engine calculation; torque and horsepower always trace to the exact same RPM sample (`hp = tq * rpm / 5252`).
- **Zero silent power scaling:** Do not apply hidden multipliers (the `+14%` trial was removed in v0.4.4; `05-D04` and `D-REWARD` remain open). Strength-only, cosmetic, incompatible, or unused parts grant `0` free HP.
- **Option 3 Hybrid R2 isolation:** Keep unified research model R2 isolated in `research/05-01/`; Build 02 (`engine/cinder-engine.js`) remains the authoritative full-catalog engine until explicit promotion, with calibration misses always visible.
- **Paid-per-visit dyno contract:** Player pays once per dyno visit (current Engine Studio reference: `$250`/visit) for **unlimited pulls, unlimited tuning edits, and unlimited swaps of already-owned parts** until exit. **Purchasing new parts requires leaving the dyno** and re-paying to re-enter.
- **Diagnostic-only wear (MVP):** Persistent durability/damage is paused for MVP (`diagnosticOnly: true`). Stress and overload diagnostics display transparently without mutating condition or charging repair bills.
- **Cosmetic rank & rarity (`D-P3`):** Performance rank (`PR`) and cosmetic rarity never gate ordinary parts or alter mechanical output. Ordinary parts are gated by cash only (`level_req` removed).

---

### 1.1 `D-P2` — MVP Scope (Decided 2026-12-22)

**Decision:** Ship a **single-player, offline, mobile-first playable vertical slice** covering one complete car-building and drag-racing loop before online features or full soft-body physics.

| Area | **In Scope (MVP Vertical Slice)** | **Explicitly Out of Scope (Post-MVP)** |
|---|---|---|
| **Dealership** | 3 curated starter car choices (NA V8, JDM 4-cyl, Import V6) purchasable from `$27,500` starting cash; curated per-car `shop_price` (`D-P4`). | Full 105-car rotating dealership, limited editions (`09-03`), serial provenance (`03-05`), dealer pricing migration across all 105 cars. |
| **Garage & Inventory** | Single-car garage (`02-02`), owned-part instances (`02-03`), instant install/remove/swap (`D-P7`), retained stock parts for free revert, build comparison. | Multi-bay animated workshop expansions (`02-01` full), visual paint/livery/stance editor (`03-04`), engine/trans swap labor trees (`03-02`/`03-03`). |
| **Parts Store** | Progression-sorted mobile part picker (`04-01`) over `parts_database.json` with `core/fitment.js` compatibility checks (Active / Amber No-Effect / Red Incompatible) and cash-only purchasing. | Drops, crates, randomized rewards (`09-05` / `D-P10`), player-to-player marketplace (`10-03`). |
| **Dyno & Tuning** | Paid-per-visit dyno session (`07-05`): unlimited pulls, ECU-gated tuning (`core/tuning.js`), and owned-part swaps until exit; leave dyno to buy new parts. | Persistent heat-soak penalties across visits, paid tuner NPC services beyond session entry. |
| **Interactive Strip** | Interactive drag strip vs AI rivals (`08-01`..`08-06`) across core race formats (Quarter-Mile Dig, Roll, Bracket/Index, No-Prep/Street), PCR manual drive (burnout, tree, tap-shift / manual+clutch), 2D suspension/tire/track rig (`core/suspension.js`), time slips & local personal bests. | Online multiplayer matchmaking & Elo rank (`10-04`), *On the Line* wagering (`10-05` / `D-P9`), server-side anti-cheat validation. |
| **Economy & Wear** | Starting cash (`$27,500`), race cash payouts (`10-02`), diagnostic-only stress/overload readouts. | Persistent part wear, breakdown failures, repair bills (`05-06` / `D-WEAR` / `D-P8` — paused for MVP). |
| **Persistence** | Local offline-first save (`localStorage`/IndexedDB) + manual JSON export/import backup (`11-04`). | Cloud account sync & cross-device conflict resolution (`D-P6`). |
| **Chassis Physics** | Analytical engine/drivetrain (`engine/cinder-engine.js`) coupled to 240 Hz 2D spring-damper/tire-sidewall rig (`core/suspension.js`) + launch close-up camera. | Full BeamNG-style multi-node soft-body physics generator (deferred to Stage 5 until parts, engine, and suspension sims settle). |

---

### 1.2 `D-P5` — Starter Economy & 3 Starter Cars (Decided 2026-12-22)

**Starting Cash:** **`$27,500`** (recommended and locked for MVP starter balancing).

#### Verified Starter Car Roster (`game/data/car_database.json`)

All figures below are verified directly against `game/data/car_database.json` and `engine/cinder-engine.js` (`M.solve` / `RaceLab.run` stock baseline):

| Archetype | Catalog ID | `game_name` | Reference Model | `shop_price` | Cash Left (`$27,500` Start) | `factory_hp` / `tq` (lb-ft) | Curb Wt (lb) | Drivetrain | Layout / Disp / Asp (`valvetrain`, `trans`) | `factory_tier` (`dealer_tier`) | Stock 1D Strip ET / Trap |
|---|---|---|---|---:|---:|---:|---:|---|---|---|---:|
| **NA V8** | `ford_mustang_5_0_lx_fox_body_1987` | Valiant Stallion 5.0 Fox | 1987 Ford Mustang 5.0 LX | **`$19,500`** | **`$8,000`** | `205 hp` / `270` | `3,100` | `RWD` | `V8` `5.0L` `NA` (`ohv`, `5MT`) | `1` (`Starter`) | `14.707 s` @ `94.6 mph` |
| **JDM 4-Cyl (Primary)** | `honda_civic_si_hatch_eg_1992` | Sora Compact Si-92 | 1992 Honda Civic Si Hatch | **`$15,500`** | **`$12,000`** | `160 hp` / `111` | `2,300` | `FWD` | `I4` `1.6L` `NA` (`dohc`, `5MT`) | `1` (`Starter`) | `15.917 s` @ `89.6 mph` |
| *JDM 4-Cyl (RWD Alt)* | `toyota_altezza_rs200_is300_sxe10_1998` | Kaze Saloon RS-20 | 1998 Toyota Altezza RS200 | **`$18,500`** | **`$9,000`** | `200 hp` / `148` | `2,900` | `RWD` | `I4` `2.0L` `NA` (`dohc`, `6MT`) | `1` (`Starter`) | `15.341 s` @ `92.3 mph` |
| **Import V6** | `nissan_350z_z33_2003` | Kuro Z35 Coupe | 2003 Nissan 350Z | **`$26,000`** | **`$1,500`** | `306 hp` / `268` | `3,200` | `RWD` | `V6` `3.5L` `NA` (`dohc`, `6MT`) | `2` (`Street`) | `13.272 s` @ `105.9 mph` |

> **Why `$27,500` works across all three starter archetypes:**
> - Choosing the lightest/cheapest JDM hatch (`honda_civic_si_hatch_eg_1992`, `$15,500`) leaves `$12,000` for immediate bolt-ons, suspension/tires, or an entry turbo path; choosing the RWD JDM alternate (`toyota_altezza_rs200_is300_sxe10_1998`, `$18,500`) leaves `$9,000`.
> - Choosing the classic NA V8 (`ford_mustang_5_0_lx_fox_body_1987`, `$19,500`) leaves `$8,000` for full NA bolt-ons, drag launch hardware, or an entry nitrous/blower setup.
> - Choosing the flagship starter Import V6 (`nissan_350z_z33_2003`, `$26,000`, `306 hp`) still leaves **`$1,500`** — enough to purchase **2–3 compatible upgrades AND afford a `$250` dyno visit** on Day 1 without grinding stock first.

#### Catalog-Verified Affordability Check (All Starters, `$1,500` Worst-Case Remaining Cash)

Verified directly via `core/fitment.js` (`validateBuild`) and `engine/cinder-engine.js` (`M.solve`): on the tightest starter (`nissan_350z_z33_2003`, `$1,500` remaining), **20 Tier 1 parts** and **90 total parts (`<= $1,500`)** pass as **GREEN / ACTIVE** (zero errors, zero amber warnings).

**Table A — Clean-Active Tier 1 Upgrades Compatible & Affordable on ALL Starter Cars (`<= $1,500`):**

| Catalog ID | Display Name | Subcategory (`slot`) | Tier | Price | Fitment on All 4 Starters | Verified Sim Effect (Fox / Civic / Alt / 350Z) |
|---|---|---|---:|---:|---|---|
| `chassis_battery_relocation` | Battery Relocation Kit | `weight_reduction` (`battery`) | 1 | **`$220`** | ACTIVE on all 4 | Rearward CG shift (`-28 mm`, `+1%` RWD launch bias) |
| `chassis_traction_bars` | Traction Bars | `weight_reduction` (`rear_link`) | 1 | **`$240`** | ACTIVE on all 4 | `+14%` anti-squat, `1.55×` axle-wrap hop damping |
| `chassis_subframe_connectors` | Subframe Connectors | `weight_reduction` (`connectors`) | 1 | **`$260`** | ACTIVE on all 4 | `+4` chassis torsional stiffness (`+8 lb`) |
| `fuel_single_high_flow_in_tank_pump` | High-Flow Fuel Pump | `fuel_pump` | 1 | **`$406`** | ACTIVE on all 4 | Fuel delivery headroom (strength/support: `+0 hp`) |
| `exhaust_axle_back` | Axle-Back Exhaust | `exhaust_system` | 1 | **`$420`** | ACTIVE on all 4 | `+3.2` / `+2.5` / `+3.1` / **`+4.8 hp`** |
| `fuel_550cc_injector_set` | Street Injectors | `injectors` | 1 | **`$422`** | ACTIVE on all 4 | Injector capacity headroom (support: `+0 hp`) |
| `fuel_e30_blend` | E30 Ethanol Blend | `fuel_type_kit` | 1 | **`$450`** | ACTIVE on all 4 | `+0.8` / `+0.6` / `+0.7` / **`+1.1 hp`** (+ knock margin) |
| `nitrous_dry_50_shot` | Dry Nitrous 50 Shot | `nitrous_system` | 1 | **`$450`** | ACTIVE on all 4 | `+50.0` / `+49.5` / `+49.2` / **`+49.1 hp`** |
| `exhaust_shorty_headers` | Shorty Headers | `header` | 1 | **`$520`** | ACTIVE on all 4 | `+3.1` / `+2.3` / `+2.8` / **`+4.2 hp`** |
| `internals_stage_1_cam` | Stage 1 Camshafts | `camshaft` | 1 | **`$640`** | ACTIVE on all 4 | `+3.4` / `+7.9` / `+10.8` / **`+12.6 hp`** |
| `cooling_aluminum_radiator_3_row` | Aluminum Radiator | `radiator` | 1 | **`$640`** | ACTIVE on all 4 | Cooling headroom (`+0 hp`) |
| `wheels_classic_5_spoke_mags` | Classic 5-Spoke Mags | `wheel` | 1 | **`$650`** | ACTIVE on all 4 | `-6 lb` unsprung weight, `-2 lb` rotational mass |
| `ecu_stock_ecu_reflash` | Piggyback Tuner | `ecu` | 1 | **`$950`** | ACTIVE on all 4 | `+1.8` / `+1.0` / `+1.8` / **`+2.2 hp`** + unlocks Fuel/Spark/Rev |

**Table B — Clean-Active Tier 2–3 Bolt-Ons Also Affordable Within `$1,500` on ALL Starters (Including `factory_tier: 2` 350Z):**

| Catalog ID | Display Name | Subcategory (`slot`) | Tier | Price | Verified 350Z Effect |
|---|---|---|---:|---:|---|
| `intake_6in_velocity_stack_filter` | 6" Velocity-Stack Filter | `air_filter` | 3 | **`$190`** | `+4.6 hp` (clean active above `factory_tier: 2`) |
| `chassis_back_seat_delete` | Back Seat Delete | `weight_reduction` (`interior`) | 2 | **`$260`** | `-45 lb` curb weight |
| `exhaust_burnout_cutouts` | Exhaust Cutouts | `muffler` | 2 | **`$330`** | `+7.0 hp` |
| `intake_race_billet_throttle_body` | Race Throttle Body | `throttle_body` | 3 | **`$640`** | `+4.6 hp` |
| `drivetrain_final_drive_4_10` | Short Final Drive | `final_drive` | 2 | **`$640`** | Shorter 4.10 gearing (faster launch/ET) |
| `intake_carbon_cold_air` | Carbon Cold Air Intake | `air_intake` | 3 | **`$650`** | `+4.6 hp` |
| `tires_max_performance_summer_275` | Performance Tires | `tire` | 2 | **`$680`** | `1.232×` grip (vs `1.03×` factory_tier 2 grip) |
| `suspension_drag_coilover_kit_soft_rear` | Drag Coilovers | `suspension` | 3 | **`$1,110`** | `70/30` front rise + drag squat control |

**Table C — Verified Day-1 Starter Shopping Carts on the Tightest Starter (`nissan_350z_z33_2003`, `$1,500` Left):**

| Day-1 Build Path | Parts Purchased (All `ACTIVE`, 0 Warnings) | Parts Cost | Cash Left (Post-Buy) | Dyno HP (`306.0` Stock) | 1D Strip ET (`13.272 s` Stock) |
|---|---|---:|---:|---:|---:|
| **Pure Tier 1 Exhaust Pair** | `exhaust_axle_back` (`$420`) + `exhaust_shorty_headers` (`$520`) | **`$940`** | `$560` *(covers `$250` dyno)* | `315.2 hp` (`+9.2`) | `13.191 s` @ `107.0 mph` |
| **Pure Tier 1 Launch + Exhaust** | `exhaust_axle_back` (`$420`) + `chassis_traction_bars` (`$240`) + `chassis_battery_relocation` (`$220`) | **`$880`** | `$620` *(covers `$250` dyno)* | `310.8 hp` (`+4.8`) | `13.181 s` @ `106.5 mph` |
| **Pure Tier 1 Cam + Exhaust** | `internals_stage_1_cam` (`$640`) + `exhaust_axle_back` (`$420`) | **`$1,060`** | `$440` *(covers `$250` dyno)* | `324.1 hp` (`+18.1`) | `13.144 s` @ `107.7 mph` |
| **Pure Tier 1 Tuner Starter** | `ecu_stock_ecu_reflash` (`$950`) + `exhaust_axle_back` (`$420`) | **`$1,370`** | `$130` | `313.1 hp` (`+7.1`) | `13.208 s` @ `106.7 mph` |
| **Intake + Exhaust + Headers** | `intake_6in_velocity_stack_filter` (`$190`) + `exhaust_axle_back` (`$420`) + `exhaust_shorty_headers` (`$520`) | **`$1,130`** | `$370` *(covers `$250` dyno)* | `320.2 hp` (`+14.2`) | `13.153 s` @ `107.5 mph` |
| **Strip Sleeper (Bottle + Grip)** | `nitrous_dry_50_shot` (`$450`) + `tires_max_performance_summer_275` (`$680`) | **`$1,130`** | `$370` *(covers `$250` dyno)* | `355.1 hp` (`+49.1`) | `12.404 s` @ `111.9 mph` |

> **Verified Fitment Audit Note (`FACTORY_EQUIVALENT` on Tier 1 Intake/Ignition/Suspension):**
> Live testing against `core/fitment.js:53-55,303` (`FACTORY_SIDE` with `margin = 0`, rule `part.tier <= car.factory_tier`) shows that **only 2 of 105 cars** in `car_database.json` have `factory_tier === 0` (`volkswagen_golf_gti_mk1_1983`, `mazda_mx_5_miata_na_1990`). Because Fox Body, Civic Si, and Altezza are `factory_tier: 1` and 350Z is `factory_tier: 2`, basic Tier 1 parts in `air_filter` (`$55–$85`), `air_intake` (`$180–$230`), `throttle_body` (`$220`), `ignition` (`$240`), `intake_manifold` (`$300–$420`), and `suspension` (`suspension_lowering_springs` `$280`, `suspension_street_coilovers` `$620`) currently flag **AMBER (`FACTORY_EQUIVALENT`, 0 effect)** on all 3 starters (and Tier 2 in those same 6 slots also flags AMBER on the `factory_tier: 2` 350Z).
> - **Immediate UX rule:** Compatible-Only default filtering and clear `[FACTORY EQ]` amber badges prevent players from accidentally buying zero-effect parts.
> - **Stage 3 Calibration Gate:** Review whether `FACTORY_SIDE` `margin` should shift from `0` to `1` (or starter cars drop to `factory_tier: 0`/`1`) if the owner wants `$55–$280` Tier 1 filters/intakes/springs to grant gains on starter cars. **Do not silently alter `core/fitment.js` without owner sign-off.**

#### Remaining Open Items Under `D-P5` / `D-REWARD` (Not Yet Locked)

- **Long-term career structure (`01-03`):** Free sandbox vs chaptered career vs milestone unlocks (must never level-gate ordinary parts).
- **Race payout & reward curve (`10-02` / `D-REWARD`):** Win/loss payouts by race format and rival tier, entry fee policy, sell-back percentage (`70%` documented in `car_database.json`), and Reward Option A (payouts scaled by relative power/ET gain over stock) vs Option B (per-category engine calibration factors).
- **Garage expansion & second-car economy:** Bay slot pricing and multi-car progression pace.

---

### 1.3 `D-P7` — Installation Time (Decided 2026-12-22)

**Decision:** **Instant part installation and instant owned-part swaps — zero labor time, zero labor cost, zero cooldown timers.**

- **Contract (`02-03`):**
  - Installing a newly bought or already-owned part into a compatible slot completes synchronously in `0 s` for `$0` labor.
  - Removing an installed aftermarket part returns that exact owned instance to inventory immediately; the car reverts to its retained stock component at `$0`.
  - Swapping between two owned parts in the same slot is atomic (no duplication, no item loss).
  - Inside an active dyno session (`07-05`), owned-part swaps remain instant and free; buying a part not yet owned still requires exiting the dyno session (`AGENTS.md`).

---

## 2. Progression-Sorted Mobile Part Picker UX Spec (`04-01` / `02-03`)

Replaces ad-hoc catalog-order dropdowns with a **mobile-first, purchasability-ordered part browser** covering **100% of the 295 catalog parts across all 49 subcategories** (0 unmapped parts).

### 2.1 Canonical 10-Category & 49-Subcategory Progression Order

Categories follow the real-world sequence a player upgrades a street car into a drag build — simple bolt-ons first, major forced induction and internals in the middle, driveline/chassis/tires to put the power down:

| Order | Category Pill Label | Parts | Exact Subcategory Progression Order (Simple → Complex) | Price Range |
|---:|---|---:|---|---:|
| **1** | **Air & Intake** | `32` | `air_filter` (8) → `air_intake` (8) → `throttle_body` (5) → `intake_manifold` (11) | `$55 – $2,400` |
| **2** | **Exhaust** | `24` | `muffler` (2) → `exhaust_system` (9) → `downpipe` (8) → `header` (5) | `$330 – $2,100` |
| **3** | **Fueling** | `19` | `fuel_pump` (5) → `injectors` (5) → `fuel_type_kit` (8) → `methanol_system` (1) | `$406 – $2,080` |
| **4** | **Cooling** | `11` | `radiator` (3) → `intercooler` (8) | `$640 – $2,900` |
| **5** | **Power Adders** | `86` | *Nitrous:* `nitrous_system` (17) → `nitrous_support` (2) → `nitrous_controller` (2) · *Turbo:* `boost_controller` (3) → `wastegate` (5) → `blow_off_valve` (1) → `turbo_manifold` (2) → `single_turbo` (14) → `multi_turbo` (3) · *Supercharger:* `blower_pulley` (6) → `crank_pulley` (3) → `drive_ratio_gears` (4) → `supercharger_kit` (24) | `$120 – $10,500` |
| **6** | **Ignition & ECU** | `12` | `ignition` (7) → `ecu` (5) | `$240 – $3,750` |
| **7** | **Engine Internals** | `51` | *Piston Top-End:* `camshaft` (8) → `cylinder_head` (5) · *Piston Bottom-End:* `pistons` (7) → `connecting_rods` (5) → `crankshaft` (6) → `block_upgrade` (5) · *Rotary:* `apex_seals` (5) → `rotary_port_apex` (5) → `rotary_housing` (3) → `rotary_shaft` (2) | `$640 – $10,000` |
| **8** | **Drivetrain** | `15` | `flywheel` (1) → `clutch` (3) → `final_drive` (2) → `axles_driveshaft` (2) → `differential` (3) → `transmission` (4) | `$560 – $6,000` |
| **9** | **Suspension & Chassis** | `28` | `suspension` (8) → `weight_reduction` (20 — *note: includes `suspension_wheelie_bars` which has `category: "suspension"`, `subcategory: "weight_reduction"`*) | `$220 – $4,200` |
| **10** | **Wheels & Tires** | `17` | `tire` (5) → `wheel` (12) | `$650 – $2,400` |
| **Total** | **10 Categories** | **`295`** | **49 Subcategories (0 missing, 0 duplicates)** | **`$55 – $10,500`** |

> **Power Adders sub-order rationale:** With **Compatible-Only ON (default)**, an NA car hides boost-host-dependent parts (`boost_controller`, `wastegate`, `blow_off_valve`, `blower_pulley`, `crank_pulley`, `drive_ratio_gears`), surfacing entry `nitrous_system` (`$450+`) → `single_turbo` (`$1,054+`) → `supercharger_kit` (`$2,006+`) immediately; meanwhile a factory-turbo or factory-supercharged car immediately sees cheap Day-1 bolt-on boost controllers (`$120`) and pulleys (`$140`) before full kit replacements.

### 2.2 Exact `weight_reduction` 13-Slot Progression Order (20 Parts)

Within `subcategory: "weight_reduction"`, parts group and sort strictly by `part.slot` from entry bolt-ons to pro fabrication:

| Slot Order | `slot` Key | Catalog Parts (`tier`, `price`) | Count |
|---:|---|---|---:|
| 1 | `battery` | `chassis_battery_relocation` (T1 `$220`) | 1 |
| 2 | `rear_link` | `chassis_traction_bars` (T1 `$240`) → `chassis_ladder_bars` (T3 `$780`) → `chassis_4_link_conversion` (T4 `$1,650`) → `chassis_pro_4_link` (T5 `$2,600`) | 4 |
| 3 | `connectors` | `chassis_subframe_connectors` (T1 `$260`) | 1 |
| 4 | `interior` | `chassis_back_seat_delete` (T2 `$260`) → `weight_reduction_strip_interior_race_gutted` (T4 `$1,380`) | 2 |
| 5 | `hood` | `chassis_fiberglass_cowl_hood` (T2 `$380`) → `weight_reduction_carbon_fiber_hood` (T3 `$574`) | 2 |
| 6 | `bumpers` | `chassis_fiberglass_bumpers` (T2 `$450`) | 1 |
| 7 | `trunk` | `chassis_carbon_trunk` (T3 `$520`) | 1 |
| 8 | `windows` | `chassis_lexan_windows` (T3 `$650`) | 1 |
| 9 | `cage` | `chassis_half_cage` (T3 `$650`) → `weight_reduction_full_roll_cage` (T4 `$1,170`) → `chassis_10_point_chromoly_cage` (T5 `$2,400`) | 3 |
| 10 | `wheelie_bars` | `suspension_wheelie_bars` (T3 `$1,110`, RWD) | 1 |
| 11 | `scoop` | `supercharger_scoop_hat_drag_kit` (T4 `$1,150`, cosmetic) | 1 |
| 12 | `doors` | `chassis_carbon_doors` (T4 `$1,400`) | 1 |
| 13 | `back_half` | `chassis_chromoly_back_half` (T5 `$4,200`, RWD) | 1 |

### 2.3 Simple/Common-Before-Complex Sorting Rule (`complexityOf`)

Every part receives a deterministic 5-level complexity rank derived from `part.tier` (1..5):

| `complexityOf(part)` | Label Badge | Meaning | Catalog Count |
|---:|---|---|---:|
| `1` | `Basic` | Drop-in & entry bolt-ons, starter support hardware | `49` |
| `2` | `Street` | Street-grade upgrades, cutouts, summer tires, light panels | `56` |
| `3` | `Sport` | Club/strip upgrades, drag coilovers, ladder bars, tuned ECU, 2-step | `72` |
| `4` | `Race` | Standalone ECU, 4-link, drag radials/DOT slicks, forged/gutted builds | `66` |
| `5` | `Pro` | Pro-mod turbos/blowers, 315/345 slicks, pro 4-link, 10-pt cage, back-half | `52` |

**Deterministic Comparator (within the active category):**
1. **Fitment visibility bucket:** `ACTIVE` (`0`) → `AMBER / UNUSED` (`1`, hidden unless Amber sub-filter or "Show All" is active) → `RED / INCOMPATIBLE` (`2`, hidden while **Compatible-Only** is ON).
2. **`subcategoryOrder(part.subcategory)`** ascending (per §2.1).
3. **`weightReductionSlotOrder(part.slot)`** ascending when `subcategory === 'weight_reduction'` (per §2.2).
4. **`complexityOf(part)`** ascending (`1 Basic` → `5 Pro`).
5. **`part.price`** ascending (cheapest entry option first).
6. **`part.name`** locale-ascending (stable tie-breaker).

*Note:* Installed parts stay in their natural progression slot with a prominent `INSTALLED` badge (never teleported unpredictably out of order), while a sticky summary pill at the top lets the user jump to `"Installed (N)"` or filter `"Owned Only"` (the default filter inside an active dyno session!).

### 2.4 Mobile Phone & Responsive Layout Requirements (`11-03`)

Must pass automated viewport checks with **zero horizontal overflow (`scrollWidth <= clientWidth`)** at all four mandatory breakpoints:

| Viewport | Target Device Class | Card Layout | Category Nav | Minimum Touch Targets |
|---|---|---|---|---|
| **`320 × 568`** | Narrow portrait phone (iPhone SE 1st / compact) | Spacious **1-column** cards, stacked header + action row | Single-row horizontal scroll pill bar (`scroll-snap-type: x proximity`) | Pills `>= 44px` tall; primary CTA `>= 48px` tall |
| **`390 × 844`** | Standard portrait phone (iPhone 14/15/16) | Spacious **1-column** cards, full-width bottom action strip | Single-row horizontal scroll pill bar with edge fade cues | Pills `>= 44px`; primary CTA `>= 48px`; `>= 8px` gap |
| **`844 × 390`** | Mobile landscape (core racing orientation) | Compact **1-column** drawer or **2-column** split (`parts` + live build delta) with `env(safe-area-inset-*)` padding | Single-row horizontal scroll pill bar, sticky top (`<= 48px`) | All buttons `>= 44px` tall; no overlap with notch/home bar |
| **`1280 × 800`** | Desktop / tablet wide | **2-column** card grid alongside persistent build summary & dyno/strip preview | Full wrapped or horizontal category bar (no hidden pills) | Consistent `>= 44px` interactive controls + keyboard focus rings |

**Mandatory Card & Accessibility Rules:**
- **Compatible-Only toggle ON by default:** Hides `RED` incompatible parts out of the box (showing count badge e.g. `"Compatible only · 142 hidden"`). `AMBER` (`NO_EFFECT` / `FACTORY_EQUIVALENT`) parts either collapse under a clear `"Show no-effect / factory-eq (N)"` drawer or show an explicit amber warning strip with the exact `core/fitment.js` reason text and disabled/confirmed purchase guard.
- **Uncluttered 1-column phone card anatomy (max 4 visual lines):**
  1. Top row: Part Name + Complexity badge (`Basic`..`Pro`) + Right-aligned Price (`$420`) or `OWNED`.
  2. Status & slot row: Color-independent tag (`[ACTIVE]`, `[INSTALLED]`, `[OWNED · SWAP]`, `[FACTORY EQ]`, `[NO EFFECT]`, `[INCOMPATIBLE]`) + slot label.
  3. Compact stat line: Real units only (`+4.8 hp`, `-45 lb`, `1.23× grip`, `Supports 550 cc/min`, or `Strength/Cooling headroom — 0 free hp`).
  4. Single full-width primary action button (`>= 48px` height): `BUY & INSTALL · $420` (Store, instant per `D-P7`), `SWAP IN · FREE` (Owned, instant), `REMOVE TO INVENTORY` (Installed), or `LEAVE DYNO TO BUY` (unowned part viewed during active dyno visit).
- **Color-independent semantics (`11-03`):** Every fitment state pairs distinct text labels + iconography/border style (`solid` active, `dashed` amber no-effect, `dotted + strike` red incompatible) so color-blind players never rely on hue alone. Respect `prefers-reduced-motion`.

---

## 3. Sequenced Workpath (Owner-Approved Order)

Work proceeds strictly in this 5-stage order. Candidates in `research/` are **never** silently promoted into `game/` without explicit verification and owner sign-off (`AGENTS.md`).

```mermaid
flowchart LR
  S1["Stage 1: Branch 06 Induction & Sim Alignment"] --> S2["Stage 2: Unified Mobile Strip Bench"]
  S2 --> S3["Stage 3: Calibration & Schema v1.1"]
  S3 --> S4["Stage 4: Phase 2 Vertical Slice Loop"]
  S4 --> S5["Stage 5 (Future): Soft-Body & Branch 12 Rig"]
```

### Stage 1 — Finish Branch 06 Modular Induction & Align Core Sims
- **Scope:** Complete `06-01` (modular turbo headers across 14 engine layouts × 4 tiers, single/twin slots), `06-03` (4 named downpipe tiers sized to turbine outlet + charge pipe bundled with intercooler), and `06-05` (airflow-sized BOV with surge/leak transient behavior, shift test on dyno, centrifugal supercharger compatibility) in `research/06-boost/` per `docs/BOOST-06-PROPOSAL-v01.md`.
- **Sim alignment gate:** Ensure `parts_database.json`, `core/fitment.js`, `engine/cinder-engine.js`, `core/tuning.js`, and `core/suspension.js` consume the same build IDs, units (`g/s`, `SCFM`, `psi`, `hp = tq*rpm/5252`), and fitment rules with zero duplicated formulas.
- **Exit checks:** `node engine/test.js`, `node core/test-fitment.cjs`, `node core/test-tuning.cjs`, `node core/test-suspension.cjs`, and Branch 06 transient shift-test checks all pass.

### Stage 2 — Unified Mobile Testing Build (`research/08-unified-strip/` — Option 2)
- **Scope:** Assemble a single standalone offline HTML mobile test bench in `research/08-unified-strip/` unifying the proven research modules without mutating `game/`:
  1. **PCR Manual Drive (`research/08-racing/race.js`):** Burnout tire heating, Sportsman (`0.5s`) / Pro (`0.4s`) Christmas tree, reaction time & red-light foul detection, two-thumb touch pedals (`Tap-Shift` & `Manual + Clutch`), optional Web Audio.
  2. **240 Hz 2D Suspension, Tire-Sidewall & Track Rig (`core/suspension.js`):** Seeded track patches (`prepped_strip`, `club_strip`, `no_prep`, `street`, `dewy_night`), sidewall wrinkle, wheel hop, instant-center anti-squat, and wheelie-bar caster physics.
  3. **Close-Up Launch Camera (`research/08-suspension/`):** Auto-cut launch close-up (`0–1.6 s`) transitioning cleanly to full-strip view + replay scrubber.
  4. **AI Rival:** Valid catalog-built opponent running the **exact same engine & 2D suspension solver** (zero rubber-banding or fake stats).
  5. **Progression-Sorted Mobile Part Picker (§2):** Full 10-category / 49-subcategory phone UX with Compatible-Only default and instant swap.
  6. **Local Time Slips:** `1 ft` rollout strip clock (`RT`, `60 ft`, `330 ft`, `660 ft`, `1000 ft`, `1320 ft`, `1/8` & `1/4` trap) + local personal-best persistence in bench.
- **Exit checks:** Rebuilt self-contained HTML passes Node parity + headless browser tests across `320px`, `390px`, `844×390`, and `1280px` with zero horizontal overflow.

### Stage 3 — Calibration Pass & Schema `v1.1`
Keep every calibration miss visible until closed (`AGENTS.md`):
1. **2D Suspension Constants (`core/suspension.js`):**
   - Investigate and calibrate the verified **FWD Civic Type R (`honda_civic_type_r_fk8_2017`) gap**: `13.735 s` (`2.353 s` 60-ft, `106.2 mph`) on 2D `prepped_strip` and `14.089 s` on `club_strip` vs `14.729 s` (`2.587 s` 60-ft, `104.9 mph`) in 1D `RaceLab` (`-0.994 s` faster in 2D prepped).
   - Reconcile remaining RWD factory 2D vs 1D deltas (e.g., 2016 Camaro SS `12.750 s` 2D prepped vs `12.518 s` 1D strip) against published magazine slips (`research/08-racing/slips.json`) without introducing hidden power multipliers.
2. **Engine & Tuning Bug Fixes (`engine/cinder-engine.js`, documented in `docs/TUNING-07-SPEC.md §2.3`):**
   - **T0–T2 overboost cut inversion (`engine/cinder-engine.js:574`):** Remove the `g.unlocks.has('ecu_protection')` guard on `guardBoost` so Stock/T1/T2 ECUs (which lock `protect = true`) actually trigger overboost cut instead of disabling it below T3.
   - **Boost-controller `requires_ecu_tier` bypass (`engine/cinder-engine.js:211-219`):** Enforce `bc.requires_ecu_tier <= ecuTier` so Electronic (T2) and Race (T3) boost controllers do not grant `+12`/`+20 psi` on a Stock T0 ECU; wire controller `spool_pct` (`-2%`, `-5%`, `-7%`).
   - **`tune.map` spark unlock check (`engine/cinder-engine.js:208`):** Require `spark_table` alongside `fuel_table` (or gate independently) for non-`base` maps.
   - **Engine accuracy misses (`docs/ROADMAP.md §2a`):** Close A90 Supra 23 psi torque, Mustang P-1X proxy, 25.3 psi twin-turbo proxy, and matched-pressure comparisons; keep R2 benchmark misses visible in `research/05-01/`.
3. **Starter `FACTORY_EQUIVALENT` Review (`core/fitment.js`):** Confirm with owner whether starter `factory_tier` / `FACTORY_SIDE` margin stays strict (Tier 1 intakes/springs AMBER on starter cars) or adjusts so entry bolt-ons activate on `Starter`-tier cars.
4. **Canonical Schema Upgrade (`schema/build.schema.json` `1.0.0` → `1.1.0`):**
   - Replace legacy Build 01 `tune` fields (`afr_wot`, scalar `fuel_trim`, `timing_map` enum) with canonical `core/tuning.js` fields (`map`, `lambda_offset`, `fuel_map[4]`, `timing_deg`, `spark_map[4]`, `boost_map_pct[4]`, `gear_timing_deg[4]`, `rev_limit_rpm`, `ethanol_pct`, `nitrous_on/rpm/off`).
   - Add optional `suspension` settings block (`tirePsi`, `frontReboundClicks`, `rearBumpClicks`, `rearReboundClicks`, `antiSquatPct`, `wheelieBarHeightIn`, `tireTempC`, `surfacePreset`, `trackSeed`) matching `research/08-suspension/README.md` so cross-bench `#build=` links preserve chassis setups.
   - Maintain backward-compatible import for `v1.0.0` `#build=` URLs.

### Stage 4 — Full Phase 2 Vertical Slice Loop
- **Scope:** Integrate Stage 1–3 foundations into the playable MVP loop (`01-01`, `02-01`..`02-03`, `04-01`/`04-02`, `07-05`, `08-01`..`08-06`, `10-02`, `11-03`, `11-04`):
  - New-game onboarding: `$27,500` cash → Dealership (3 verified starter cars) → Single-Car Garage.
  - Progression-sorted Parts Store with instant install/swap (`D-P7`) and owned-instance inventory.
  - Paid-per-visit Dyno & Tuning session (pay once → unlimited pulls, tunes, owned swaps → exit to buy).
  - Strip vs AI across core race formats with cash payouts and saved time slips.
  - Versioned local save storage (`v1.1`), Build 01 save migration fallback, and manual JSON export/import backup.
- **Exit test (`roadmap/project.json:01-01`):** A new player on a phone can pick any of the 3 starters, buy 1–2 compatible upgrades, run a paid dyno session, race an AI rival on the strip, earn cash, and reload their save without outside instructions.

### Stage 5 (Future) — Soft-Body Physics Generator & Branch 12 Art Rig
- **Deferred until Stages 1–4 settle:**
  - Full BeamNG-style multi-node soft-body chassis/tire/suspension physics generator (replaces or augments the 2D analytical-chassis layer only after parts, engine, and 2D suspension constants stabilize).
  - Branch `12` (*Graphics & assets*) layered launch-cut art rig: original/cleared pixel-art body, suspension arms, coil springs, tire sidewall wrinkle frames, wheelie-bar sparks, and burnout smoke driven directly by `core/suspension.js` `launchFrames`.

---

## 4. Remaining Open Gates (Separated from Decided Rules)

Nothing in the table below is approved; implementation of any blocked feature waits for an explicit owner decision.

| Gate ID | Topic | Current Status | Blocks | Safe Before Decision |
|---|---|---|---|---|
| **`D-P6`** | Save sync / cloud architecture vs local-first | **Open** | `11-04` (cloud), `10-03`, `05-06` | Local offline-first save + JSON export/import backup (MVP Stage 4). |
| **`D-P8`** | Override damage severity & protection consequences | **Open** | `05-06`, `07-06` (persistent damage) | Diagnostic-only warnings and protected-mode caps (`diagnosticOnly: true`). |
| **`D-P9`** | *On the Line* legal & platform compliance review | **Open** | `10-05` | Keep wagering completely out of MVP and research builds. |
| **`D-P10`** | Drops & crates model (earned odds, duplicate handling) | **Open** | `09-05` | Direct cash purchasing of all ordinary parts (`04-03`). |
| **`D-WEAR`** | Wear proposal v0.1 (`docs/ROADMAP.md §3` D2–D16) | **Open** | `05-06` (persistent wear) | Diagnostic wear metrics only; clutch cap (`D-CLUTCH`: `20%` torque / `1.25 pts/session`) stays preserved in `core/wear.js`. |
| **`D-REWARD`** | Power progression rewards (Option A relative payouts vs Option B per-category sim factors) | **Open** | `10-02`, `01-03` | Reference calibration only (zero hidden scaling). |
| **`D-P5` (Long-Term)** | Post-starter career structure & long-term race payout curve | **Open** *(starter cash `$27,500` & 3 starters locked)* | `01-03`, `10-02` (endgame scaling) | MVP starter economy, Day-1 upgrades, and provisional single-player race payouts for Stage 2/4 testing. |
| **`05-D04`** | Global power scaling policy (`research/05-01/CINDER-05-decisions.md`) | **Deferred** | Any global HP multiplier | Strictly `1.0×` reference physics. |
| **Fitment `FACTORY_SIDE`** | Whether Tier 1 intake/ignition/suspension (`$55–$280`) stay AMBER on `factory_tier >= 1` starters | **Open (Stage 3 audit)** | Starter Day-1 intake/springs UX | Keep current `core/fitment.js` rules untouched and display clear `[FACTORY EQ]` badges. |
