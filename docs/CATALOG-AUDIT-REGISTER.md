# CINDER Catalog Audit Register

**Status:** Implemented & verified (`0` hard errors, `2` informational EV `engine_specs` omissions via `node tools/validate_catalog.cjs`).  
**Schemas:** [parts.schema.json](../schema/parts.schema.json) · [cars.schema.json](../schema/cars.schema.json) · [engines.schema.json](../schema/engines.schema.json) · [build.schema.json](../schema/build.schema.json) (Draft 2020-12, zero external dependencies).  
**Validator:** [validate_catalog.cjs](../tools/validate_catalog.cjs) (`--strict`, `--self-test`, `--json`).

> **Applied Resolution Summary (2026-12-22):**
> - **Export contract (`H2`):** `build_data.py` exports all physics/fitment keys plus `game_name`, `fuel`, `itb_factory`, `factory_tier`, `converts_drivetrain`; `art` and `old_name` remain build-time only; deprecated `level_req` removed from all 295 parts.
> - **IP & naming:** Applied fictional brand and SKU renames across all 34 affected parts (preserving old names in `aliases`), populated original fictional `game_name` across all 105 cars, renamed all 31 swap engines (incl. `TESRA EV` → `Voltline E2 Dual-Drive`) and 12 transmission swaps, and stripped `dev_reference` / `real_designation`.
> - **PR decoupling (`D-P3` / `D-P4`, Option B):** Replaced PR-coupled `car_economy` and `factory_baseline` formulas with explicit curated `shop_price`, `dealer_tier`, and `factory_tier` fields; `base_rating` / `base_class` remain purely cosmetic.
> - **Fitment & data fixes:** Applied `F1` (IC/meth amber no-effect on NA), `F2` (sequential twin min `1.2L` for 1.3L rotaries), `F3a/b/c` (`fuel`, `itb_factory`, swap `factory_tier`), `F4a` (`valvetrain_req: "ohv"` on pushrod-only cams), `F5a` (`fit.drivetrain: ["RWD"]` on rear solid-axle/wheelie-bar drag chassis hardware), `F6` (8 SOHC retags), `F7` (clarified swap bundled harness vs purchased tuning ECU), `F8` (`converts_drivetrain: "AWD"` on dual-motor EV), `F9` (shared R2 `STD_COOLER` 1 psi @ 0.28 kg/s + Branch 06 relative `pipeDrop`), `R1` (parallel twins exclude rotary; centrifugal & ITB intentionally rotary-capable), `D1` (water-meth intentionally diesel-capable), `SH` (`pd_blower` provider for scoop hat), `SC-D` (`rb_1_0` min `0.8L`, `ts_4_5` min `3.5L`), `BM3` (`ev_chassis` mount).
> - **Pricing & ratings:** Fixed VNT turbo, twin kit, Truck Cam, tire pricing, and all 20 within-subcategory tier/price inversions; backfilled all 135 empty/missing `rating` entries; locked `rarity_rolls` to `[1.0, 1.0]`.

Cross-references:
- `core/fitment.js` findings 1–8 (`t3/46ea4793`, commit `abea6bd`)
- Branch 06 intercooler baseline drop finding (`research/06-boost/boost.js`, `t3/793899e9`, commit `2c5398a`)
- [PROJECT_BRIEF (1).md](../context/PROJECT_BRIEF%20(1).md) · [AUDIT.md](../research/04-parts-impact/AUDIT.md) · [BUILD02_CHANGELOG.md](BUILD02_CHANGELOG.md) · [SIM_MATH_AUDIT.md](SIM_MATH_AUDIT.md)

---

## 1. Measured Validator Baseline

Measured directly from `node tools/validate_catalog.cjs` and `node tools/validate_catalog.cjs --self-test`:

| Metric | Measured Value |
| --- | --- |
| Parts (`parts_database.json`) | **295** (declared `part_count`: 295; unique IDs: 295) |
| Cars (`car_database.json`) | **105** (unique IDs: 105) |
| Engine swaps (`engine_swaps.json`) | **31** (unique IDs: 31) |
| Transmission swaps (`engine_swaps.json`) | **12** (unique IDs: 12) |
| `engine_groups` coverage | **105/105** cars, **31/31** swaps |
| `car_bay_map` coverage | **105/105** cars (1:1) |
| `engine_specs` coverage | **104/105** cars (omits EV `tesla_model_s_plaid_gen1_2021`), **30/31** swaps (omits EV `eng_thunder_dual_motor_motor_ev`) |
| `factory_boost` coverage | **49/49** turbo cars, **13/13** turbo swaps |
| Hard structural errors | **0** (all 5 data files conform to Draft 2020-12 schemas) |
| Audit warnings | **58** (`--strict` exits `2`) |
| Self-test suite | **10/10 passed** (valid build + 4 invalid builds + 5 malformed catalogs) |
| Ghost subcategories (`categories` / `catalog_tree`) | **0 / 0** (all declared subcategories have parts and match `catalog_tree` counts) |
| Fields stripped by `build_data.py` | **27** of 65 unique part keys |
| Deprecated `level_req` | **295/295** parts carry `level_req` (**246** with `level_req > 1`) |
| Missing or empty `{}` `rating` | **135/295** parts |
| Blank `brand: ""` | **4** parts (`tires_drag_radial_275`, `ecu_full_standalone_ecu`, `ecu_pro_mod_multi_map_ecu`, `intake_ls_high_ram`) |
| Blank `game_name` on cars | **105/105** cars |
| Swaps with `dev_reference` / `real_designation: true` | **31/31** engines (incl. `TESRA EV`), **12/12** transmission swaps |
| Sound-alike brand / real SKU hits | **27** matched terms across **31** unique parts |
| Within-subcategory tier/price inversions | **20** pairs |
| Colliding normalized part names | **2** pairs (`Pro Mod Turbo` / `Pro Mod Billet Turbo`, `Small Turbo` / `Small Billet Turbo`) |
| Suspect `dohc` valvetrain labels | **8** engines (7 cars + J35 swap) |
| `car_bay_map` anomalies | **6** wrong mounts + **1** EV placeholder (`tesla_model_s_plaid_gen1_2021`) |
| Intercoolers below Branch 06 `STOCK_COOLER` drop | **8/8** |
| Swap `valvetrain: "n/a"` | **3** (`eng_kaze_rotary_r2_1_3l_st`, `eng_thunder_dual_motor_motor_ev`, `eng_26b`) |

### Exact 27 Fields Stripped by `game/web/sim_lab/build_data.py`

When exporting `data.json`, `build_data.py` drops these 27 keys (count = parts carrying each key):

| Field | Parts | Field | Parts | Field | Parts |
| --- | ---: | --- | ---: | --- | ---: |
| `level_req` *(deprecated)* | 295 | `bearing` | 17 | `primary_in` | 5 |
| `art` | 290 | `consumable` | 17 | `twin_needs_pair` | 5 |
| `old_name` | 290 | `inducer_mm` | 17 | `width_mm` | 5 |
| `boost_shape` | 24 | `spool_rpm_ref_2L` | 17 | `cam_kind` | 4 |
| `boost_starts_rpm` | 24 | `stages` | 17 | `requires_ecu_tier` | 3 |
| `size` | 24 | `turbo_type` | 17 | `role` | 9 |
| `uses_intercooler_slot` | 24 | `for_type` | 13 | `catted` | 8 |
| `uses_pulleys` | 24 | `valvetrain_req` | 13 | `intercooler_type` | 8 |
| `shaft_limit_rpm` | 14 | `drag_only` | 5 | `pipe_diameter_in` | 8 |

> **Action (after approval):** Keep `level_req` stripped/deleted; promote physics-relevant fields (`inducer_mm`, `spool_rpm_ref_2L`, `turbo_type`, `bearing`, `boost_shape`, `boost_starts_rpm`, `for_type`, `role`, `uses_intercooler_slot`, `uses_pulleys`, `requires_ecu_tier`, `catted`, `intercooler_type`, `pipe_diameter_in`, `primary_in`, `stages`, `cam_kind`, `width_mm`, `drag_only`, `shaft_limit_rpm`, `twin_needs_pair`, `consumable`, `size`) into the runtime export contract. Keep `art` and `old_name` build-time only.

---

## 2. Draft Fictional Brand & SKU Rename Table (IP Hygiene)

Reuses the approved fictional style from `PROJECT_BRIEF (1).md` (`Kestrel Turbo Works`, `Ironbark Blowers`, `Cinder Motorsport`, `Rook Tire Co.`, `Quillon Fuel Systems`). All renames are **PROPOSED** pending owner sign-off.

### Sound-alike / Real-world Brands & Blank Brands

| Current `brand` | Parts | Real-world / Risk | Proposed Fictional Brand | Notes |
| --- | ---: | --- | --- | --- |
| `Garret` | 3 | Garrett Motion | **Kestrel Turbo Works** | Approved example from brief |
| `Precizion` | 6 | Precision Turbo | **Kestrel Turbo Works** (Pro line) or **Anvil Forced Induction** | Separate street vs drag lines if desired |
| `Wipple` | 6 | Whipple Superchargers | **Ironbark Blowers** | Approved example from brief |
| `Magnusyn` | 2 | Magnuson Superchargers | **Ironbark Blowers** (Roots line) | Aligns with PD family |
| `ProCharge` | 4 | ProCharger | **Vane & Belt Induction** *(or **Cinder Motorsport**)* | Centrifugal line |
| `Injector Dynamix` | 2 | Injector Dynamics | **Quillon Fuel Systems** | Approved example from brief |
| `TyAL` | 2 | TiAL Sport | **Gatehouse Motorsport** *(or merge into existing `Gatekeeper`)* | Note `Gatekeeper` already owns 5 wastegate/control parts |
| `Reedy` | 2 | GReddy | **Kaze Valve Works** *(or merge into `Boostline`)* | BOV + electronic boost controller |
| `Kumo` | 1 | Kumho / Kunio / real JDM intake | **Zephyr Induction** | Already owns 4 intake parts |
| `""` (`tires_drag_radial_275`) | 1 | Mickey Thompson (`ET Street R`) | **Rook Tire Co.** | Approved example from brief |
| `""` (`ecu_full_standalone_ecu`) | 1 | Holley (`Terminator X Max`) | **Cinder Motorsport** | Approved example from brief |
| `""` (`ecu_pro_mod_multi_map_ecu`) | 1 | Holley (`Dominator`) | **Cinder Motorsport** | Approved example from brief |
| `""` (`intake_ls_high_ram`) | 1 | Holley (`Hi-Ram`) | **Plenumworks** | Already owns 3 manifold parts |

### Real-world SKU Designations in Part Names

| Part ID(s) | Current Name / SKU | Proposed Fictional SKU Name |
| --- | --- | --- |
| `turbo_kt_35_sport` | `G30-770 Turbo` | **Kestrel KT-35 Street Turbo** |
| `turbo_kt_40_street_strip` | `G30-900 Turbo` | **Kestrel KT-40 Street-Strip Turbo** |
| `turbo_kt_50_forged_wheel` | `G40-1150 Turbo` | **Kestrel KT-50 Forged-Wheel Turbo** |
| `turbo_kt_42_dual_ball_twin_scroll` | `6466 Billet Turbo` | **KT-42 Billet Twin-Scroll Turbo** *(drop Precision sizing if desired)* |
| `turbo_kt_45_big_single` | `6766 Turbo` | **KT-45 Big-Single Turbo** |
| `turbo_68_70_billet` | `6870 Billet Turbo` | **KT-48 Billet Turbo** |
| `turbo_kt_55_pro_mod_lite` | `7675 Billet Turbo` | **KT-55 Billet Turbo** |
| `turbo_kt_60_pro_series` | `8085 Sportsman Turbo` | **KT-60 Sportsman Turbo** |
| `turbo_kt_70_drag_single` | `8884 Pro Mod Turbo` | **KT-70 Drag Turbo** |
| `turbo_kt_82_mega` | `Pro Mod Turbo` | **KT-82 Outlaw Turbo** *(resolves name collision!)* |
| `turbo_kt_94_colossus` | `Pro Mod Billet Turbo` | **KT-94 Colossus Billet Turbo** *(resolves name collision!)* |
| `turbo_kt_25_street` | `Small Turbo` | **KT-25 Compact Journal Turbo** *(resolves name collision!)* |
| `turbo_kt_30_ball_bearing` | `Small Billet Turbo` | **KT-30 Compact Ball-Bearing Turbo** *(resolves name collision!)* |
| `supercharger_rb_2_3_roots` | `TVS 2300 Roots` | **Ironbark IB-2300 Roots Blower** |
| `supercharger_rb_2_65_roots` | `TVS 2650 Roots` | **Ironbark IB-2650 Roots Blower** |
| `supercharger_ts_2_3_screw` | `W140AX 2.3L Twin-Screw` | **Ironbark TS-2300 Twin-Screw** |
| `supercharger_ts_3_0_screw` | `W185AX 3.0L Twin-Screw` | **Ironbark TS-3000 Twin-Screw** |
| `supercharger_ts_4_0_pro_screw` | `W245AX 4.0L Twin-Screw` | **Ironbark TS-4000 Pro Twin-Screw** |
| `supercharger_cf_2_street_head_unit` | `P-1SC-1 Centrifugal` *(desc/name)* | **CF-2 Street Centrifugal** |
| `supercharger_cf_3_pro_head_unit` | `D-1X Centrifugal` *(desc/name)* | **CF-3 Pro Centrifugal** |
| `supercharger_cf_4_drag_head_unit` | `F-1X Centrifugal` *(desc/name)* | **CF-4 Drag Centrifugal** |
| `fuel_1700cc_injector_set` | `ID1700 Injectors` | **Quillon Q1700 High-Z Injectors** |
| `fuel_2600cc_injector_set` | `ID2600 Injectors` | **Quillon Q2600 Race Injectors** |
| `turbo_38mm_external_wastegate` | `MV-S 38 mm Wastegate` | **GK-38 External Wastegate** |
| `turbo_44mm_external_wastegate` | `MV-R 44 mm Wastegate` | **GK-44 External Wastegate** |
| `turbo_electronic_boost_controller` | `Profec Boost Controller` | **EBC-Pro Electronic Boost Controller** |
| `tires_drag_radial_275` | `ET Street R Radials` | **Rook Track-Bite 275 Drag Radials** |
| `ecu_full_standalone_ecu` | `Terminator X Max ECU` | **Cinder Core-X Standalone ECU** |
| `ecu_pro_mod_multi_map_ecu` | `Dominator ECU` | **Cinder Apex-Pro Race ECU** |
| `intake_ls_high_ram` | `Hi-Ram LS Intake` | **Plenumworks High-Rise Pushrod Intake** |

*(Note: verify `old_name` is stripped from shipped client bundles too, since `old_name` retains pre-rename historical strings on 290 parts.)*

---

## 3. Swap Engine, Transmission & Car Naming Strategy

### Engine Swaps (`engine_swaps.json` — 31 entries)
- **Strip internal fields at build time:** remove `dev_reference` (31/31) and `real_designation` (31/31) from shipping exports.
- **Proposed fictional naming pattern:** `<House Prefix> <Series/Code> <Disp> <Config>` — preserving the house families already visible in IDs (`Kaze` = JDM, `Thunder` = US, `Alpen` = EU, plus `Outback` = AU, `Apex` = Motorsport).
  - Examples:
    - `eng_kaze_i6_3_0l_tt` (`2JZ`) → **Kaze KZ-30TT** (3.0L Inline-6 Twin-Turbo)
    - `eng_kaze_i6_2_6l_tt` (`RB26`) → **Kaze KZ-26TT**
    - `eng_kaze_rotary_r2_1_3l_st` (`13B`) → **Kaze R2-13ST**
    - `eng_26b` (`26B`) → **Kaze R4-26NA**
    - `eng_thunder_v8_6_2l_na` (`LS`) → **Thunder TV8-62**
    - `eng_thunder_v8_6_2l_sc_mk2` (`HEMI`) → **Thunder TV8-62SC**
    - `eng_thunder_dual_motor_motor_ev` (`TESRA EV`) → **Voltline E2 Dual-Drive** *(removes sound-alike `"TESRA EV"`)*
    - `eng_alpen_i6_3_0l_tt` (`N54`) → **Alpen A6-30TT**
    - `eng_barra` (`Barra`) → **Outback B6-40T**
    - `eng_6bt` (`6BT`) → **Ironmule D6-59T**
    - `eng_f1_v10` (`F1 V10`) → **Apex GP-V10**
    - `eng_w16` (`W16`) → **Alpen W16-80QT**
- **Transmission swaps (`transmission_swaps` — 12 entries):** strip `dev_reference` (12/12) and `real_designation` (12/12); replace real names (`T56`, `4L80E`, `Powerglide`, `TH400`, `R154`, `CD009`, `ZF8HP`, `V160`, `Lenco CS1`, `Jerico DR4`, `Rossler 400`) with functional/tier names (e.g. `6-Speed Street Manual`, `4-Speed Heavy Auto`, `2-Speed Drag Auto`, `3-Speed Drag Auto`, `5-Speed Air-Shift Planetary`).

### 105 Cars' Blank `game_name` Strategy
All **105/105** cars currently have `game_name: ""` and ship-unsafe real `make`/`model` placeholders.
- **Keep `make`, `model`, `generation`, `chassis_code` as dev-only metadata** (stripped by production export pipeline).
- **Populate `game_name` in batches by dealer tier / origin** using original fictional marques (e.g. 1 marque per heritage region: JDM / US / EU) + era-descriptive trim names (no phonetic sound-alikes like `"Tesra"`).
- **Gate shipping builds** with a CI check requiring non-empty `game_name` on 105/105 cars, zero `dev_reference`, and zero `real_designation: true`.

---

## 4. Concrete Fitment & Data Patch Table

Includes every verified validator anomaly, all **8** `core/fitment.js` findings, and **Finding 9** (Branch 06 intercooler drop).

| Ref | Target ID(s) | Current Rule / Value | Proposed Rule / Value | Reason |
| --- | --- | --- | --- | --- |
| **F1** | 8 `intercooler_*` + `methanol_stage_2_water_methanol_kit` (9 parts) | `compat.aspiration` omits `"NA"` while `needs` says `"Does nothing on an engine without boost"` | Set `compat.aspiration: "any"` (keep `excludes_layouts: ["Electric"]`), keep `needs: { any_of: ["boost"], hard: false }` | Resolve red-vs-amber contradiction (`core/fitment.js` #1): NA players get amber "no effect" warning instead of hard block |
| **F2** | `turbo_twin_parallel_kit_kt_35_x2`, `turbo_twin_parallel_kit_kt_50_x2`, `turbo_sequential_twin_kt_30_kt_55` | `compat.displacement_l`: `[2.4, 99]`, `[2.4, 99]`, `[1.6, 99]` | Lower sequential twin min to `1.2` (or rotary displacement-equiv rule: `1.3L rotary = 2.6L`), allow `1.3L` FD RX-7 | Stops blocking all 3 twin/sequential kits on 1.3L rotaries incl. factory sequential-twin FD RX-7 (`core/fitment.js` #2) |
| **F3a** | All 105 `cars[]` | Missing `fuel` field | Add `fuel: "gasoline"` (104 cars), `"electric"` (`tesla_model_s_plaid_gen1_2021`) | Explicit fuel parity with `engine_swaps.json` (`core/fitment.js` #3) |
| **F3b** | `cars[]` & `engines[]` | Missing `itb_factory` | Add `itb_factory: true` on factory-ITB engines (e.g. `eng_f1_v10`, M3 S54/S65, etc.); default `false` | Stops offering redundant ITB upgrades (`core/fitment.js` #3) |
| **F3c** | All 31 `engines[]` (swaps) | Missing `factory_tier` | Add `factory_tier: 0..4` per swap (decoupled from PR if Option B/C chosen below) | Engine-side factory baseline parity (`core/fitment.js` #3) |
| **F4a** | `internals_solid_roller_race_cam` | `valvetrain_req: "ohv"` (only part with this field; already gated by `fit.groups`) | Either remove `valvetrain_req` or populate it consistently across OHV/SOHC/DOHC cams | Eliminates dead single-part field (`core/fitment.js` #4) |
| **F4b** | `tires_*` (5 tires) | Lowest `grip_mult` is `1.232` vs `factory_baseline.factory_grip` max `1.12` | Either add a T1 street tire (`~1.05–1.10`) or raise `factory_grip[4]` / remove dead comparison | Currently zero tires can ever count as factory-equivalent (`core/fitment.js` #4) |
| **F5a** | `suspension_wheelie_bars`, `chassis_ladder_bars`, `chassis_4_link_conversion`, `chassis_pro_4_link`, `chassis_chromoly_back_half` | No `fit.drivetrain` (fits FWD and AWD!) | Restrict `fit.drivetrain: ["RWD"]` (or owner confirm AWD drag exception for back-half/wheelie bars) | Prevents FWD/AWD solid-axle rear drag geometry (`core/fitment.js` #5) |
| **F5b** | `drivetrain_billet_9in_drag_rear_end` | `fit.drivetrain: ["RWD"]` (verify mid/rear exclusions) | Restrict to front-engine RWD (`not_groups`/explicit engine-layout check excluding `RWD-Mid`, `RWD-Rear`) | Prevents 9-inch solid axle on mid-/rear-engine cars (`core/fitment.js` #5) |
| **F6** | 7 cars + `eng_kaze_v6_3_5l_na` (J35): `volkswagen_golf_gti_mk1_1983` (1.8 8V), `bmw_2002tii_e10_1971` (M10), `nissan_fairlady_z_240z_s30_1970` (L24), `porsche_944_turbo_951_1986` (M44/51), `porsche_911_carrera_rs_2_7_classic_1973` (911/83), `porsche_911_turbo_993_1996` (M64/60), `mini_cooper_s_r53_2002` (W11B16A) | `valvetrain: "dohc"` | Verify and retag to `"sohc"` (plus update `J35` description `"DOHC V6"` → `"SOHC V6"`; verify air-cooled 911s/944/M10/L24/W11/Mk1 GTI) | Corrects single-cam engines misclassified as DOHC (`core/fitment.js` #6) |
| **F7** | `swap_rules.auto_bundled_parts` | Lists `"ecu_minimum_tier = engine.ecu_tier_required"` | **Owner decision:** confirm whether swap bundles free ECU unlock or requires purchasing an ECU | Resolves ambiguity in swap ECU gating (`core/fitment.js` #7) |
| **F8** | `eng_thunder_dual_motor_motor_ev` | No drivetrain conversion metadata | Add explicit `converts_drivetrain: "AWD"` (or `null` if preserving chassis drivetrain) | Clarifies RWD→AWD behavior on dual-motor EV swap (`core/fitment.js` #8) |
| **F9** | All 8 `intercooler_*` + R2 `STOCK_COOLER` contract | R2 assumes lossless standard cooler while `boost.js` uses `STOCK_COOLER = { rated_hp: 350, drop: 1.0 }`; all 8 catalog coolers drop less (`0.028×`–`0.612×` stock at 1,000 hp flow), so clamping `pipeDrop >= 0` ties all upgrades to stock in steady pulls and slightly slows shift refill | Define a real **catalog/R2 `standard_cooler` pressure drop spec** (shared between `parts_database.json` and R2) and model core effectiveness vs size so upgraded coolers measurably beat stock in steady pulls | Branch 06 finding (`research/06-boost/boost.js`): fixes flat steady-state cooler progression |
| **D1** | `intake_individual_throttle_bodies_kit`, `exhaust_burnout_cutouts`, `methanol_stage_2_water_methanol_kit` | `fit.not_groups` omits `"diesel"` | Add `"diesel"` to `fit.not_groups` (or confirm owner intent for water-meth on diesel — note diesels *can* run water-meth injection, unlike gasoline ITBs/spark assumptions!) | Closes diesel leaks; flag water-meth as diesel owner choice |
| **R1** | `intake_individual_throttle_bodies_kit`, `turbo_twin_parallel_kit_kt_35_x2`, `turbo_twin_parallel_kit_kt_50_x2`, `supercharger_cf_1..4_*`, `sc_centrifugal_f2` | No `"rotary"` exclusion — all fit 2.6L NA `eng_26b` | Add `"rotary"` to `fit.not_groups` (or confirm intentional rotary support for ITB/centrifugal/twin-parallel on 26B) | Closes unintended 26B rotary leaks |
| **TM** | `turbo_tubular_equal_length_manifold`, `turbo_forward_mount_race_manifold` | `compat.aspiration` includes `"Supercharged"` | Remove `"Supercharged"` from `compat.aspiration` (keep `needs.any_of: ["turbo"]`) | Turbo manifolds do not fit belt-driven supercharged engines |
| **BOV** | `turbo_atmospheric_race_blow_off` | `needs.any_of: ["turbo"]` | Update to `needs.any_of: ["turbo", "centrifugal"]` | Centrifugal superchargers also require blow-off valves (noted in Branch 06 README) |
| **SH** | `supercharger_scoop_hat_drag_kit` | `needs.any_of: ["supercharger"]` | Split PD/drag blower tag (e.g. `needs.any_of: ["pd_blower", "drag_blower"]` or `fit` excludes `centrifugal_front`) | Scoop hat sits on top of Roots/drag blowers, not front-mounted centrifugal units |
| **SC-D** | `supercharger_rb_1_0_mini_roots`, `supercharger_ts_4_5_screw` | Both use `compat.displacement_l: [1.4, 99]` | `rb_1_0`: `[0.8, 2.5]` (fits 1.0–1.3L compact engines); `ts_4_5`: `[3.5, 99]` (prevents tiny engines fitting a 4.5L race screw) | Aligns blower sizing with real engine displacement bands |
| **VT-NA** | `eng_kaze_rotary_r2_1_3l_st`, `eng_26b`, `eng_thunder_dual_motor_motor_ev` | `valvetrain: "n/a"` | Set `"rotary"` on `13B`/`26B` and `"electric"` on EV swap | Matches `car_database.json` convention (`"rotary"`, `"electric"`) |
| **BM1** | `porsche_911_turbo_993_1996` (`car_bay_map`) | `stock_mount: "front_long"` | Change to `stock_mount: "rear_long"` | Air-cooled 993 Turbo is rear-engine (matches other 911s) |
| **BM2** | `mitsubishi_3000gt_vr_4_z16a_1991`, `mitsubishi_eclipse_gsx_2g_1995`, `mitsubishi_lancer_evolution_ix_mr_ct9a_2006`, `mitsubishi_lancer_evolution_x_gsr_cz4a_2008`, `toyota_celica_gt_four_st205_1994` | `stock_mount: "front_long"` | Change to `stock_mount: "front_trans"` | All 5 are transverse AWD chassis |
| **BM3** | `tesla_model_s_plaid_gen1_2021` (`car_bay_map`) | `stock_mount: "front_long"` | Document EV mount semantics or add `"ev_chassis"` mount type | Placeholder mount currently skews EV swap cost formulas |
| **EV-SP** | `tesla_model_s_plaid_gen1_2021`, `eng_thunder_dual_motor_motor_ev` | Omitted from `engine_specs.json` | Keep omitted with explicit schema allowlist or add EV-specific block (`max_rpm`, motor limits) | Makes coverage 105/105 & 31/31 explicitly accounted for |

---

## 5. Pricing, Naming & Progression Rebalance Proposals

### Headline Pricing & Tier Anomalies
| Item | Current | Issue | Proposed Fix |
| --- | --- | --- | --- |
| `turbo_kt_30v_variable_vane` | T2, **$3,340**, 195 hp | Costs more than T3 `turbo_68_70_billet` (**$3,260**, 648 hp) and T3 `turbo_kt_45_big_single` (**$3,088**, 620 hp) | Reprice to **$1,850–$2,100** (premium over `Small Turbo` for spool responsiveness, below mid-frame billet turbos) |
| `turbo_twin_parallel_kit_kt_35_x2` vs `turbo_kt_45_big_single` | Twin **$4,492** / 620 hp vs 6766 **$3,088** / 620 hp | Identical 620 hp rating at +$1,404 cost | Either differentiate twin kit rating/spool (`~700 hp` or broader curve) or lower twin kit to **~$3,800** with clear spool advantage |
| `internals_truck_cam` vs `internals_stage_1_cam` | Truck Cam T1 **$380** (`rating: {}`) vs Stage 1 T1 **$640** (+12 hp) | Truck Cam has empty rating and sits $260 below Stage 1 with unclear torque role | Populate Truck Cam `rating` (low-end torque perk, e.g. `+18 lb-ft <4000 rpm`), price at **$480–$550**, distinguish role cleanly |
| Tires (`tires_*`) vs Wheels (`wheels_*`) & Scoop Hat | Tires **$351–$569** vs Wheels **$650–$2,400** vs Scoop Hat **$1,030** | Best Pro Mod slicks cost less than the cheapest wheel and ~half of a sheet-metal scoop hat | Re-anchor tire curve: T2 **$450** → T4 **$950–$1,100** → T5 slicks **$1,400–$1,900** (or lower wheel/scoop prices) |
| Colliding names (`Pro Mod Turbo` / `Small Turbo`) | `turbo_kt_82_mega` vs `turbo_kt_94_colossus`; `turbo_kt_25_street` vs `turbo_kt_30_ball_bearing` | Near-duplicate names in same shop tier | Apply KT-code rename table in Section 2 |
| 20 within-subcategory tier/price inversions | Across `weight_reduction`, `downpipe`, `exhaust_system`, `intercooler`, `nitrous_system`, `single_turbo`, `supercharger_kit` | Higher tier costs less than lower tier (e.g. T5 catless 4" DP **$1,150** < T4 catted 4" DP **$1,552**; T4 10-71 drag blower **$6,160** > T5 4.5L screw **$5,900**) | Either split sub-families (street catted vs race catless; drag Roots vs twin-screw) or normalize monotonic tier pricing |
| Empty/missing `rating` | **135/295** parts have `{}` or missing `rating` | Breaks `PROJECT_BRIEF §2.4` ("every part has a real-world style rating") | Backfill `rating: { kind, value, unit, label }` across all 135 parts during catalog patch pass |

### Progression & Rarity Rules
1. **`level_req` deprecation (approved rule):** Remove `level_req` from all **295** parts (246 currently set > 1) and remove any UI/shop gating checks. Price is the sole purchase gate.
2. **Rarity vs Tier & Stats (`09-02` conflict):** `parts_database.json` currently defines `rarity_rolls` scaling stats up to **1.12×** (`legendary`). Per `09-02` (`SIM_MATH_AUDIT.md #55` & `PROJECT-ROADMAP.md`), **rarity must NOT make a part mechanically stronger than its tier**.
   - **Proposed fix:** Lock `rarity_rolls` to `[1.0, 1.0]` for mechanical stats (or move cosmetic/finish/collector-value tags to a separate `rarity_cosmetic` table). Keep **tier** (1–5) as the sole indicator of mechanical capability.
   - Reconcile 5-tier vs 6-tier (`Mythic`) question explicitly with owner before modifying `enum` in `schema/*.schema.json`.
3. **Standard cooler baseline drop:** Agree on one shared `standard_cooler` drop/effectiveness constant between `game/data/parts_database.json` and the R2/Branch 06 physics model so all 8 aftermarket intercoolers show realistic steady-state gains.

---

## 6. Three PR-Removal Options (`D-P3` / `D-P4`)

Currently `PR` (`base_rating` 100–999) is coupled to **both**:
- **`D-P3` Dealer car pricing:** `shop_price = 4000 × e^((PR−100)/165) × popularity × era × exotic` and `dealer_tier` brackets (`Starter <300` … `Hypercar 850+`). *(Known symptom: EV Plaid maxes PR at 999 and prices at the extreme top.)*
- **`D-P4` Factory baseline:** `factory_tier` = `PR <300:0, <420:1, <560:2, <700:3, else 4`, which gates stock bolt-on replacement thresholds and `factory_grip` `[1.00, 1.00, 1.03, 1.07, 1.12]`.

Per product direction, **keep rank/PR cosmetic**. Here are 3 concrete options covering **both** `D-P3` and `D-P4`:

| Option | `D-P3` Dealer Car Pricing & `dealer_tier` | `D-P4` `factory_baseline` (`factory_tier` & `factory_grip`) | Pros | Trade-offs |
| --- | --- | --- | --- | --- |
| **Option A — Power/MSRP Proxy Formula** *(Low effort, deterministic)* | Replace `PR` in `shop_price` with a real-world **era-adjusted MSRP anchor** (or `hp/weight` + cylinder/drivetrain + heritage/exotic multipliers). Assign `dealer_tier` by price bands (`<$25k` Starter … `$250k+` Hypercar). | Compute `factory_tier` directly from **per-component physical specs** (e.g. `hp_per_liter` for intake/exhaust, factory tire width/compound class for `factory_grip`, era for ignition/suspension) rather than PR. | Fully automated, no hand-tuning 105 cars; eliminates Plaid PR=999 anomaly; keeps `base_rating` 100% cosmetic. | Formula still creates occasional edge-case prices (e.g. light track specials or kit cars). |
| **Option B — Hand-Curated Explicit Data Fields** *(Recommended for quality)* | Store explicit `shop_price` and `dealer_tier` directly on each car as **authored economy data** (seeded once from real-world market value / game progression pacing, then tuned freely without touching PR). | Store explicit per-system stock baseline fields on each car **and** swap engine (`factory_tier` + optional `factory_intake_tier`, `factory_exhaust_tier`, `factory_tire_grip`). Zero runtime derivation from PR. | Total design control for starter/mid/endgame pacing; cleanly supports engine swaps (`F3c`); makes `base_rating` purely decorative/matchmaking. | One-time curation effort for 105 cars + 31 swaps; requires owner review of price curve. |
| **Option C — Hybrid Segment-Template + Overrides** *(Balanced)* | Assign each car a `market_segment` (`economy`, `hot_hatch`, `sport_coupe`, `muscle`, `gt`, `supercar`, `hypercar`, `ev_flagship`) with a baseline price range × `era` × `tuner_popularity`, plus optional per-car `shop_price_override`. | Assign `factory_tier` from `market_segment` + `year_start` era band (e.g. modern supercar = T3–T4, 1980s econobox = T0–T1), with explicit per-car overrides (e.g. `itb_factory`, race-spec tires). | Fast to maintain and audit; avoids hand-pricing all 105 cars while preventing Plaid/outlier spikes; easy to add future cars. | Adds one new `market_segment` taxonomy field to `cars.schema.json`. |

**Recommendation:** Adopt **Option B** (or **Option C** seeded into **Option B** explicit fields) so `game/data/*.json` holds authoritative, PR-free economy and baseline numbers, and `base_rating` / `base_class` remain strictly cosmetic display fields.

---

## 7. Key Owner Decisions Needed Before Patching `game/data/*.json`

1. **Brand & SKU renames (Section 2–3):** Approve fictional brand table, SKU renames, `TESRA EV` → `Voltline E2 Dual-Drive`, and stripping `dev_reference` / `real_designation` / `old_name` from shipping exports.
2. **Fitment decisions (Section 4):**
   - `F1`: Allow intercoolers & methanol to install as amber "no effect" on NA engines?
   - `F2`: Rotary displacement equivalence rule (`1.3L` = `2.6L`?) or lower `multi_turbo` minimums?
   - `F5`: Should AWD drag builds be allowed `chassis_chromoly_back_half` / `suspension_wheelie_bars`, or RWD-only?
   - `F7`: Does `swap_rules.auto_bundled_parts` (`ecu_minimum_tier`) grant free ECU unlock on swap, or must players buy the ECU?
   - `F8`: Does `eng_thunder_dual_motor_motor_ev` convert RWD chassis to AWD?
   - `D1`: Confirm water-meth on diesel (`eng_6bt`) — allow or block?
   - `R1`: Confirm `eng_26b` exclusions for ITB / centrifugal / twin-parallel?
3. **Rarity & tiers (Section 5):** Confirm locking `rarity_rolls` to `[1.0, 1.0]` per `09-02` and keeping 5 rarity tiers vs adding 6th (`Mythic`).
4. **Pricing & `standard_cooler` (Section 5 / F9):** Approve tire/VNT/Twin/Truck Cam rebalances and agree on shared `standard_cooler` pressure drop spec for R2/Branch 06.
5. **PR removal (Section 6):** Choose **Option A**, **B**, or **C** for `D-P3` (dealer pricing) and `D-P4` (`factory_baseline`).
6. **Build data contract (`build_data.py`):** Approve exporting the physics-relevant fields among the 27 currently stripped keys.
