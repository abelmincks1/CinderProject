# Branch 03 (`Vehicles & customization`) — Canonical Architecture & Parity Specification

**Status:** Canonical design & architecture spec for Branch `03` (`03-01`..`03-05`), pure-JS vehicle/swap/chassis/provenance logic (`core/vehicles.js`), and the standalone offline Vehicles & Swaps Lab (`research/03-vehicles/CINDER-03-vehicles.html`).
**Runtime Stack:** Pure HTML / JS / Node (zero external runtime dependencies; no Godot — `roadmap/project.json:D-P1`).
**Grounding Sources (Verified):** `game/data/car_database.json` (105 cars, 5 body classes, 7 drivetrains, 4 `trans_type` values), `game/data/engine_swaps.json` (`swap_rules`, 31 `engines`, 105 `car_bay_map` entries, 12 `transmission_swaps`), `game/data/parts_database.json` (295 parts), `core/fitment.js`, `core/suspension.js`, `core/rarity.js`, `core/modifiers.js`, `research/08-racing/race.js`, `docs/RARITY-09-SPEC.md`, `docs/SUSPENSION-08-03-SPEC.md`, `docs/TUNING-07-SPEC.md`, `roadmap/project.json`, `AGENTS.md`.

---

## 1. Branch 03 Scope, Verified Catalog Baseline & Locked Foundation Rules

### 1.1 Feature-to-Module Ownership (`roadmap/project.json:03-01..03-05`)

| Feature | Title | Phase | Roadmap State / Progress | Roadmap `depends` / `flow` | Canonical Code Ownership |
|---|---|---|---|---|---|
| `03-01` | Vehicle roster | `P0` | Documented / `done` | Feeds `02-03`; Branch `03 → 02` | `game/data/car_database.json` (105 cars), `game/data/engine_swaps.json:car_bay_map` (105 bay rows) |
| `03-02` | Engine swaps | `P0` | Documented / `in_progress` | Depends on `05-01`; uses `core/fitment.js` | `core/vehicles.js` (`quoteEngineSwap`, `applyEngineSwap`, `sellOwnedEngine`), `research/03-vehicles/` |
| `03-03` | Transmission swaps | `P3` | Proposed / `not_started` | Feeds `07-04` (Transmission tuning) → `08-02` | `core/vehicles.js` (`quoteTransmissionSwap`, `applyTransmissionSwap`, `torqueDiagnostic`, `toRaceOverrides`) |
| `03-04` | Visual customization | `P3` | Proposed / `not_started` | Depends on `11-01` (Art direction); defers layered sprites to Branch `12` | `core/vehicles.js` (`visual` layer separation, `repaintVehicle`, `restoreOriginalFinish`); zero mechanical perks |
| `03-05` | Vehicle identity | `P3` | Proposed / `not_started` | Aligns with `09-02`/`09-03` (`#007/25` serials) & `08-06` (records) | `core/vehicles.js` (`createVehicleInstance`, `recordRun`, `transferVehicle`, `publicProvenanceCard`, `serializeVehicle`, `hydrateVehicle`) |

### 1.2 Locked Owner Foundation Rules (Non-Negotiable)

| Rule | Locked Requirement | Source Citation |
|---|---|---|
| **Instant install (`D-P7`)** | All engine swaps, transmission swaps, and part installations execute in **`0 s`** (zero timer / zero build-time gate). Fabrication and conversion difficulty is expressed strictly through transparent cash fees and chassis physics. | `roadmap/project.json:D-P7` |
| **Zero swap RNG** | `swap_rules.swap_failure_rng.enabled` remains strictly **`false`**. Every swap delivers deterministic catalog specs and predictable physical deltas. | `game/data/engine_swaps.json:swap_rules`, Decision `1B` |
| **Diagnostic-only wear & torque limits** | Durability and persistent component breakage are **PAUSED**. Torque capacity overloads (`torque_capacity_lbft`) and supporting-mod shortfalls surface clear diagnostic warnings without mutating condition or blocking swaps. | `AGENTS.md`, Decisions `1E`, `2E` |
| **Single shared physics calculation** | `core/vehicles.js` computes **zero engine HP/torque formulas** and applies **zero silent power scaling**. Engine power remains owned by `engine/cinder-engine.js`, fitment by `core/fitment.js`, and 240 Hz chassis/launch dynamics by `core/suspension.js`. | `AGENTS.md`, `core/fitment.js`, `core/suspension.js` |
| **Cosmetic rank & four-axis separation** | Performance rank (`PR`) and cosmetic paint/finish/rarity never alter mechanical output (`rarity.statMult === 1.0`). Only explicit Terraria craftsmanship prefixes on owned Crate Motors (`core/modifiers.js`) apply bounded real-unit traits. | `roadmap/project.json:D-P3`, `docs/RARITY-09-SPEC.md` |

### 1.3 Verified Catalog Grounding Audit

Programmatically verified directly against `game/data/car_database.json`, `game/data/engine_swaps.json`, and `game/data/parts_database.json`:

| Dataset | Verified Count | Verified Distribution / Bounds |
|---|---:|---|
| **`car_database.json` cars** | **105** | **5 body classes:** `Coupe` (`67`), `Hatchback` (`18`), `Sedan` (`16`), `Roadster` (`3`), `Wagon` (`1`) |
| **Drivetrains** | **7** | `RWD` (`53`), `AWD` (`23`), `FWD` (`13`), `RWD-Mid` (`9`), `AWD-Mid` (`3`), `RWD-Rear` (`3`), `AWD-Rear` (`1`) |
| **`trans_type`** | **4** | `manual` (`85`), `dct` (`11`), `auto` (`8`), `ev` (`1` — `tesla_model_s_plaid_gen1_2021`) |
| **`curb_weight_lb`** | **1,800 – 4,766 lb** | Min: `volkswagen_golf_gti_mk1_1983` (`1,800 lb`, Hatchback FWD); Max: `tesla_model_s_plaid_gen1_2021` (`4,766 lb`, Sedan AWD EV). By body: Roadster `2,100–2,800` (avg `2,400`), Hatchback `1,800–3,600` (avg `2,922`), Coupe `2,000–4,450` (avg `3,227`), Sedan `2,900–4,766` (avg `3,610`), Wagon `4,400` (`audi_rs6_avant_c7_2014`) |
| **`car_bay_map`** | **105** *(100% 1:1)* | `stock_bay`: `compact` (`46`), `mid` (`28`), `large` (`24`), `xl` (`7`). `stock_mount`: `front_long` (`62`), `front_trans` (`25`), `mid_long` (`10`), `rear_long` (`5`), `mid_trans` (`2`), `ev_chassis` (`1`). `est_stock_engine_weight_lb`: `189 – 700 lb` |
| **`engine_swaps.json` engines** | **31** | **Fuels:** `gasoline` (`29`), `diesel` (`1` — `eng_6bt`), `electric` (`1` — `eng_thunder_dual_motor_motor_ev`). **Bay sizes:** `compact` (`8`), `mid` (`10`), `large` (`11`), `xl` (`2`). **Native mounts:** `front_long` (`23`), `mid_long` (`4`), `front_trans` (`3`), `mid_trans` (`1`). **Prices:** `$4,455 – $50,760`; **`swap_base_cost`:** `$2,629 – $13,550`; **Weight:** `180 – 1,100 lb` |
| **`transmission_swaps`** | **12** | **Types:** `auto` (`5`), `manual` (`4`), `sequential` (`1`), `dog_manual` (`1`), `planetary` (`1`). **Prices:** `$2,400 – $18,000`. **Weight:** `95 – 236 lb`. **Torque cap:** `450 – 3,000 lb-ft`. **`drag_only`:** `4` (`Powerglide`, `TH400`, `Lenco`, `Rossler`). **`clutchless_upshift`:** `2` (`Dog Box`, `Lenco`) |
| **`parts_database.json`** | **295** | Key Branch 03 slots: `header` (`5`), `turbo_manifold` (`2`), `downpipe` (`8`), `radiator` (`3`), `fuel_pump` (`5`), `injectors` (`5`), `ecu` (`5`), `clutch` (`3`), `flywheel` (`1`), `transmission` (`4`), `differential` (`3`), `final_drive` (`2`), `axles_driveshaft` (`2`), `blower_pulley` (`6`), `crank_pulley` (`3`), `drive_ratio_gears` (`4`), `suspension` (`8`), `weight_reduction` (`20`, incl. `rear_link` `4` & `wheelie_bars` `1`) |

**Verified Showcase Vehicles (Reference Test & UI Fixtures):**

| Car ID | Game Name | Body / Drive | `trans_type` | Stock Engine | Curb / Est. Eng Weight | Bay / Mount | `factory_tier` / Price |
|---|---|---|---|---|---:|---|---|
| `honda_civic_si_hatch_eg_1992` | Sora Compact Si-92 | Hatchback / `FWD` | `manual` (5MT) | `B16A2` 1.6L NA I4 (`160 hp` / `111 lb-ft`) | `2,300` / `227 lb` | `compact` / `front_trans` | T1 / `$15,500` |
| `ford_mustang_5_0_lx_fox_body_1987` | Valiant Stallion 5.0 Fox | Coupe / `RWD` | `manual` (5MT) | `5.0 HO` 5.0L NA V8 (`205 hp` / `270 lb-ft`) | `3,100` / `425 lb` | `large` / `front_long` | T1 / `$19,500` |
| `toyota_supra_turbo_a80_1993` | Kaze Mk4 Twin-Turbo | Coupe / `RWD` | `manual` (6MT) | `2JZ-GTE` 3.0L TT I6 (`320 hp` / `315 lb-ft`) | `3,450` / `309 lb` | `mid` / `front_long` | T2 / `$58,000` |
| `nissan_350z_z33_2003` | Kuro Z35 Coupe | Coupe / `RWD` | `manual` (6MT) | `VQ35DE` 3.5L NA V6 (`306 hp` / `268 lb-ft`) | `3,200` / `338 lb` | `mid` / `front_long` | T2 / `$26,000` |
| `tesla_model_s_plaid_gen1_2021` | Voltline Tri-Drive Saloon | Sedan / `AWD` | `ev` (1-speed) | `Tri-motor` Electric (`1,020 hp` / `1,050 lb-ft`) | `4,766` / `700 lb` | `large` / `ev_chassis` | T4 / `$135,000` *(EV locked)* |

---

## 2. `03-02` Engine Swaps Specification (`1A`–`1F`)

### 2.1 System Architecture & Data Flow

```mermaid
flowchart LR
  C["Catalog: car_database + engine_swaps + parts_database"] --> V["core/vehicles.js"]
  G["Garage State: ownedEngines[] + ownedParts[] + Crate Motors (09)"] --> V
  V --> F["core/fitment.js (validateBuild / previewEngineSwap)"]
  V -- "quoteEngineSwap / applyEngineSwap" --> B["Vehicle.build + Stowed engineFit Parts + Warnings"]
  V -- "computeChassisSpecs" --> S["toSuspensionChassisInfo() -> core/suspension.js"]
  V -- "toRaceOverrides()" --> R["research/08-racing/race.js"]
```

### 2.2 Decision `1A` — Engine Retention, OEM Binding & 70% Manual Sell-Back

When an engine swap executes, **no removed engine is ever destroyed**:
- **Removed engines move into `garage.ownedEngines[]`** as explicit engine instances:
  ```json
  {
    "engineInstanceId": "eng-inst-0001",
    "engineId": null,
    "oemBound": true,
    "originInstanceId": "veh-0001",
    "originCarId": "honda_civic_si_hatch_eg_1992",
    "label": "B16A2 (Stock OEM · Sora Compact Si-92)",
    "rarity": "common",
    "finishId": "factory_cast",
    "edition": null,
    "modifier": null,
    "purchasePrice": 0,
    "installedIn": null,
    "storedAt": "2026-12-22T00:00:00Z"
  }
  ```
- **Stock OEM Engines (`oemBound: true`):**
  - Bound strictly to `originInstanceId` (the exact chassis instance they came out of).
  - Re-installing the stock OEM engine back into its `originInstanceId` is always permitted (labor + harness only if returning from a swapped mount, or `$0` unit cost; no mount/oversize fabrication penalty because it returns to its native bay).
  - **Cannot** be installed into another car (`OEM_ENGINE_BOUND`) and **cannot** be sold for cash (`OEM_ENGINE_NOT_SELLABLE`) — prevents free cash-farming from cheap starter cars.
- **Purchased & Crate Swap Engines (`oemBound: false`):**
  - Freely transferable between any compatible non-EV vehicles in the player's garage (paying only swap labor/mount/oversize/driveline/harness fees for the destination chassis; `$0` unit price).
  - **Manual sell-back (`sellOwnedEngine`):** Returns `Math.round(engine.price * 0.70)` (`70%` catalog sell-back matching `car_database.json:sell_back_pct`). Cannot sell an engine currently installed in a vehicle (`ENGINE_CURRENTLY_INSTALLED`) or an `oemBound` OEM motor. Selling a serialized Crate Motor requires explicit confirmation (and follows Branch 09's permanent serial-burn policy if salvaged into Craft Credits via Branch 09 instead of cash sell-back).

### 2.3 Decision `1B` — Catalog Cost Formula, Single Advertised Total & Buy Menu Breakdown

Keep `swap_rules.all_swaps_allowed: true` for all combustion-to-combustion combinations. Every swap executes **instantly (`0 s`, `D-P7`)** with **`swap_failure_rng.enabled: false`**.

**Exact All-In Price Formula (`engine_swaps.json:swap_rules`):**
$$\text{Total} = \underbrace{\text{unitPrice}}_{\text{0 if owned/crate}} + \underbrace{\text{engine.swap\_base\_cost}}_{\text{labor}} + \underbrace{\text{mountFee}(M_{\text{car}}, M_{\text{eng}})}_{\$0\text{–}\$8,500} + \underbrace{2800 \cdot \text{oversizeSteps}}_{\text{bay fab}} + \underbrace{\text{drivelineConv}}_{\$0\text{ or }\$3,200} + \underbrace{900}_{\text{harness}}$$

- **`oversizeSteps`:** `Math.max(0, bayIndex(engine.bay_size) - bayIndex(carBay.stock_bay))` where `bay_order = ['compact', 'mid', 'large', 'xl']`. Each step adds **`$2,800`** fabrication cost, `+1` difficulty, and **`+1.5%` front weight bias** (inverted sign for mid/rear chassis — see §4.2).
- **`mountFee(carMount, engMount)`:**
  - Same mount (`carMount === engMount`): **`$0`**
  - `front_long ↔ front_trans`: **`$2,400`**
  - `mid_long ↔ mid_trans` (`mid_to_mid_other`): **`$2,200`**
  - `front_* ↔ mid_*`: **`$6,500`**
  - `front_* ↔ rear_*`: **`$7,500`**
  - `mid_* ↔ rear_*`: **`$8,500`**
- **`drivelineConversion`:** **`$3,200`** (`+1` difficulty) whenever `isTransverse(carBay.stock_mount) !== isTransverse(engine.native_mount)` (where `isTransverse(m) = /_trans$/.test(m)`).
- **`harness`:** Fixed **`$900`** (`swap_rules.harness_cost`).
- **Auto-bundled hardware (`swap_rules.auto_bundled_parts`):** Mount kit, wiring harness, driveshaft/axle adapter, and stock running ECU harness (aftermarket tuning unlocks still require an aftermarket ECU from `parts_database.json`).
- **UX Presentation Rule (Locked `1B`):**
  - **Catalog / Swap List Cards** display **ONE single all-in advertised total** (e.g., `$28,218` for EG6 → Hellcat V8, or `$17,355 · CRATE OWNED` when installing an owned Crate Motor) so browsing stays clean on mobile.
  - **Buy Menu (Tap-to-Expand Sheet/Modal)** displays the **full itemized breakdown**: `Engine Unit`, `Swap Labor`, `Mount Fabrication`, `Oversize Bay Fab (N steps)`, `Driveline Conversion`, `Wiring Harness`, and `Total Due`, plus instant install badge (`0s Instant`).

**Verified Worked Engine Swap Cost Quotes (Computed from Catalog):**

| Source Chassis (`bay / mount`) | Target Engine (`bay / mount`) | Unit | Labor | Mount | Oversize | Driveline | Harness | **Advertised Total** | Engine `Δ lb` |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| EG6 Civic (`compact / front_trans`) | `eng_thunder_v8_6_2l_sc_mk2` Bison BV8-62SC (`large / front_long`) | `$10,863` | `$5,255` | `$2,400` | `$5,600` *(2×)* | `$3,200` | `$900` | **`$28,218`** | `+333 lb` |
| EG6 Civic (`compact / front_trans`) | **Owned Crate Motor** `eng_thunder_v8_6_2l_sc_mk2` *(Decision `1C`)* | **`$0`** | `$5,255` | `$2,400` | `$5,600` *(2×)* | `$3,200` | `$900` | **`$17,355`** | `+333 lb` |
| EG6 Civic (`compact / front_trans`) | `eng_kaze_i4_2_0l_t_mk3` Kaze K4-20TR (`compact / front_trans`) | `$5,874` | `$3,329` | `$0` | `$0` | `$0` | `$900` | **`$10,103`** | `+103 lb` |
| Fox Body 5.0 (`large / front_long`) | `eng_kaze_i6_3_0l_tt` Kaze KZ-30TT (`mid / front_long`) | `$7,380` | `$4,404` | `$0` | `$0` | `$0` | `$900` | **`$12,684`** | `+95 lb` |
| Supra A80 (`mid / front_long`) | `eng_thunder_v8_6_2l_na` Thunder TV8-62 (`large / front_long`) | `$7,170` | `$3,646` | `$0` | `$2,800` *(1×)* | `$0` | `$900` | **`$14,516`** | `+156 lb` |
| 350Z Z33 (`mid / front_long`) | `eng_kaze_v6_3_8l_tt` Kuro KV6-38TT (`mid / front_long`) | `$8,820` | `$4,756` | `$0` | `$0` | `$0` | `$900` | **`$14,476`** | `+272 lb` |
| 993 Turbo (`mid / rear_long`) | `eng_f1_v10` Apex GP-V10 (`mid / mid_long`) | `$33,110` | `$9,320` | `$8,500` | `$0` | `$0` | `$900` | **`$51,830`** | `-123 lb` |

### 2.4 Decision `1C` — Owned Crate Motors (Branch 09 Integration)

Owned Crate Motors produced by `core/rarity.js` (`kind: 'engines'`, `category: 'crate_motor'`, `hardwareGroup: 'engine'`) integrate seamlessly into `garage.ownedEngines[]`:
- **Cost rule:** `unitPrice = 0`. The player pays only `swap_base_cost + mountFee + oversizeFab + drivelineConversion + harness`.
- **Metadata preservation:** Installing a Crate Motor carries its exact Branch 09 properties onto the active vehicle build and back into `garage.ownedEngines[]` if later swapped out:
  - `rarity` (`common`..`mythic`, `statMult: 1.0`)
  - `finishId` (e.g., `founders_gold_24k`, `titanium_heat_blued`)
  - `modifier` (Terraria craftsmanship prefix from `core/modifiers.js`, e.g., `Blueprinted`, `Featherweight`, including `upRolled` sleeper state and `reforgeCount`)
  - `edition` (e.g., `ed_founders_v10` with `#007/50` serial formatted by `formatSerial(serial, cap)`)
- **Zero duplication invariant:** While installed in `vehicle.identity.instanceId`, the Crate Motor record marks `installedIn = vehicle.identity.instanceId` and cannot be installed in a second car or salvaged/sold until removed.

### 2.5 Decision `1E` — Actionable Supporting Mods & Architecture Transition

**Critical Architecture Rule:** Because `parts_database.json` stores generic catalog IDs for engine-side parts (`header`, `turbo_manifold`, `downpipe`, `injectors`, `intake_manifold`, etc. have `compat.layouts: "any"` on 294 of 295 parts — see §7 Discrepancy #2), **`core/vehicles.js` enforces an explicit `engineFit` architecture tag** on every engine-bound installed part:

```json
{
  "partId": "exhaust_long_tube_header_1_7_8in",
  "engineFit": {
    "layout": "I4",
    "cylinders": 4,
    "valvetrain": "dohc",
    "aspiration": "Single turbo",
    "fuel": "gasoline"
  }
}
```

**Part Disposition on Engine Swap (Owner Walkthrough: EG6 Civic I4 Turbo → Hellcat 6.2L SC V8 `eng_thunder_v8_6_2l_sc_mk2`):**

1. **Architecture-Bound Engine Subcategories (`ENGINE_FIT_SUBCATEGORIES`):**
   - `header`, `turbo_manifold`, `downpipe`, `single_turbo`, `multi_turbo`, `supercharger_kit`, `intake_manifold`, `throttle_body`, `air_intake`, `air_filter`, `injectors`, `ignition`, `pistons`, `connecting_rods`, `crankshaft`, `block_upgrade`, `camshaft`, `cylinder_head`, `rotary_port_apex`, `apex_seals`, `rotary_housing`, `rotary_shaft`, `intercooler` *(if aspiration drops boost)*, `wastegate`, `boost_controller`, `blow_off_valve`, `blower_pulley`, `crank_pulley`, `drive_ratio_gears`.
   - When `nextEngine.layout !== part.engineFit.layout || nextEngine.cylinders !== part.engineFit.cylinders || nextEngine.valvetrain !== part.engineFit.valvetrain || nextEngine.fuel !== part.engineFit.fuel` — OR when `core/fitment.js` (`previewEngineSwap`) marks the part `incompatible` / `unused` (`NO_EFFECT`, `MISSING_HOST`, `TURBO_CONFLICT`, `WRONG_ASPIRATION`, `WRONG_ENGINE`):
     - The part is **removed from `vehicle.build.parts`** and **moved cleanly into `garage.ownedParts[]` with its original `engineFit` tag preserved** (so it can bolt right back onto an I4 engine later!).
     - It is **NEVER left active on the Hellcat V8** and **NEVER silently deleted**.
2. **Chassis-Side Parts Retained Automatically (`swap_rules.swap_keeps_parts` & `core/fitment.js:FACTORY_SIDE`):**
   - `tire`, `wheel`, `suspension`, `weight_reduction` *(incl. `rear_link`, `wheelie_bars`, `cage`, `connectors`, `back_half`, `battery`, body panels)*, `exhaust_system`, `muffler`, `radiator`, `fuel_pump`, `fuel_type_kit`, `ecu` *(hardware unit retained; tune maps reset to safe stock baseline for new engine)*, `differential`, `final_drive`, `axles_driveshaft`, `clutch`, `flywheel`, `transmission` *(subject to torque diagnostic check)*.
3. **Actionable Buy Menu Warnings + Real Catalog Candidates (Soft Warnings Only — Never Blocks Swap):**

   | Check | Trigger Formula | Example Warning (I4 Turbo → Hellcat 707 hp / 650 lb-ft SC V8) | Compatible Catalog Candidates Shown in Buy Menu |
   |---|---|---|---|
   | **1. Architecture-Stowed Engine Parts** | Any stowed `header`, `intake_manifold`, `injectors`, `turbo_manifold`, `downpipe`, etc. that matches the new engine's legal slots | `"I4 headers stowed to garage (kept for I4). Needs V8 headers"` | `exhaust_shorty_headers` (`$520`), `exhaust_mid_length_headers` (`$820`), `exhaust_long_tube_header_1_7_8in` (`$1,160`), `exhaust_stepped_competition_header` (`$1,800`), `exhaust_zoomie_headers` (`$2,100`) |
   | **2. Cooling (`radiator`)** | `reqTier = Math.min(5, Math.ceil(engine.factory_hp / 250))`; warn if installed radiator `tier < reqTier` | `ceil(707/250) = Tier 3` → `"Needs Tier 3+ Radiator for 707 hp"` | Lowest radiator with `tier >= reqTier`: `cooling_triple_pass_race_radiator` (T3, `$1,140`) or `cooling_dual_radiator_kit` (T5, `$1,390`) *(note: catalog has T1/T3/T5 only)* |
   | **3. Fuel Pump (`fuel_pump`)** | `minHp = Math.ceil(engine.factory_hp * 1.15)`; warn if installed pump `hp_rating[fuel][aspBucket] < minHp` | `ceil(707 * 1.15) = 814 hp` SC gas → `"Needs 814+ hp Fuel Pump (SC)"` | `fuel_dual_in_tank_pumps` (T2, `$640`, `1,128 hp` SC gas), `fuel_in_line_race_pump` (T3, `$820`, `1,505 hp`) |
   | **4. Injectors (`injectors`)** | Stowed on cylinder-count change (`4 → 8`) or `hp_rating[fuel][aspBucket][cyl] < engine.factory_hp * 1.15` | `"I4 injectors stowed. Needs V8 injectors rated 814+ hp"` | `fuel_850cc_injector_set` (T2, `$587`, `847 hp` V8 SC gas), `fuel_1200cc_injector_set` (T3, `$780`, `1,196 hp`) |
   | **5. ECU Tier (`ecu`)** | Installed ECU `ecu_tier < engine.ecu_tier_required` | `ecu_tier_required: 2` → `"Recommends Tier 2+ ECU for tuning unlocks"` | `ecu_tuned_stock_ecu` (T2, `$1,650`), `ecu_plug_in_standalone_ecu` (T3, `$2,350`) |
   | **6. Aspiration Shift Hardware** | Swap to `Supercharged` → blower/crank pulleys; swap to `Single/Twin turbo` → turbo manifold, downpipe, wastegate, intercooler | `"Swapped from Turbo to Supercharged — turbo manifold/downpipe stowed. Optional blower pulleys available"` | `supercharger_blower_pulley_4pct` (`$140`) .. `supercharger_blower_pulley_42pct` (`$580`); `supercharger_crank_pulley_5pct` (`$290`) .. `15pct` (`$460`) |
   | **7. Torque Capacity Diagnostic** | `engine.factory_torque_lbft > drivelinePart.torque_capacity_lbft` | `"650 lb-ft exceeds stock clutch/transmission/axle rating (diagnostic only)"` | Matching `transmission_swaps`, `clutch`/`converter`, `differential`, `axles_driveshaft` upgrades |

### 2.6 Decision `1F` — EV Cross-Fuel Lockout (`EV_CHASSIS_LOCKED` / `EV_ENGINE_LOCKED`)

Cross-fuel combustion ↔ electric swaps are **hard-blocked** at both quote and apply layers:
- **EV Chassis Predicate:** `isEvCar(car, bay) = car.trans_type === 'ev' || car.fuel === 'electric' || car.engine_layout === 'Electric' || bay?.stock_mount === 'ev_chassis'`.
  - Currently matches `tesla_model_s_plaid_gen1_2021` (`Voltline Tri-Drive Saloon`).
  - Attempting any combustion swap into an EV chassis returns `{ allowed: false, blockCode: 'EV_CHASSIS_LOCKED', reason: 'EV chassis cannot accept combustion engine swaps.' }`.
- **EV Engine Predicate:** `isEvEngine(engine) = engine.fuel === 'electric' || engine.layout === 'Electric' || engine.native_mount === 'ev_chassis'`.
  - Currently matches `eng_thunder_dual_motor_motor_ev` (`Voltline E2 Dual-Drive`, note: catalog lists `native_mount: "front_long"` — checking `fuel`/`layout` catches it reliably; see §7 Discrepancy #5).
  - Attempting to install an EV motor into any combustion chassis returns `{ allowed: false, blockCode: 'EV_ENGINE_LOCKED', reason: 'Electric drive units cannot be swapped into combustion chassis.' }`.
- **EV Transmission Lockout:** Swapping any combustion gearbox from `transmission_swaps` into an EV chassis is hard-blocked with `EV_CHASSIS_LOCKED` (fixed 1-speed EV reduction gear).

---

## 3. `03-03` Transmission Swaps Specification (`2A`–`2E`)

### 3.1 Verified Catalog of All 12 `transmission_swaps` (`game/data/engine_swaps.json`)

| ID | Item Name | Catalog `type` | `TRANS_FAMILY` | Gears | Ratios | Shift (`ms`) | Torque Cap (`lb-ft`) | Weight (`lb`) | Unit Price | Special Flags | Install Fee Tier (`2C`) |
|---|---|---|---|---:|---|---:|---:|---:|---:|---|---|
| `trans_r154` | 5-Speed Street-Strip Manual | `manual` | `manual` | 5 | `3.25, 1.96, 1.31, 1.00, 0.75` | `280` | `450` | `95` | `$2,400` | — | Standard (`$0` / `$650`) |
| `trans_cd009` | 6-Speed Close-Ratio Manual | `manual` | `manual` | 6 | `3.79, 2.32, 1.62, 1.27, 1.00, 0.79` | `250` | `550` | `105` | `$2,800` | — | Standard (`$0` / `$650`) |
| `trans_t56` | 6-Speed Heavy Manual | `manual` | `manual` | 6 | `2.66, 1.78, 1.30, 1.00, 0.74, 0.50` | `260` | `700` | `125` | `$4,200` | — | Standard (`$0` / `$650`) |
| `trans_v160` | 6-Speed Touring Manual | `manual` | `manual` | 6 | `3.83, 2.36, 1.69, 1.31, 1.00, 0.79` | `240` | `850` | `130` | `$5,200` | — | Standard (`$0` / `$650`) |
| `trans_jerico` | 4-Speed Drag Dog Manual | `dog_manual` | `manual` | 4 | `2.64, 1.88, 1.38, 1.00` | `90` | `1,200` | `100` | `$8,500` | — | Pro-Drag (`$1,100`) |
| `trans_dogbox` | 6-Speed Sequential Dog Box | `sequential` | `manual` | 6 | `2.92, 2.05, 1.62, 1.33, 1.13, 0.97` | `60` | `1,000` | `110` | `$9,500` | `clutchless_upshift` | Pro-Drag (`$1,100`) |
| `trans_4l80e` | 4-Speed Heavy Auto | `auto` | `auto` | 4 | `2.48, 1.48, 1.00, 0.75` | `220` | `750` | `236` | `$2,600` | — | Standard (`$0` / `$650`) |
| `trans_zf8hp` | 8-Speed Sport Auto | `auto` | `auto` | 8 | `4.71, 3.14, 2.11, 1.67, 1.29, 1.00, 0.84, 0.67` | `120` | `650` | `190` | `$4,600` | — | Standard (`$0` / `$650`) |
| `trans_th400` | 3-Speed Drag Auto | `auto` | `auto` | 3 | `2.48, 1.48, 1.00` | `160` | `1,200` | `135` | `$2,900` | `drag_only` | Pro-Drag (`$1,100`) |
| `trans_powerglide` | 2-Speed Drag Auto | `auto` | `auto` | 2 | `1.76, 1.00` | `120` | `1,500` | `105` | `$3,400` | `drag_only` | Pro-Drag (`$1,100`) |
| `trans_lenco` | 5-Speed Air-Shift Planetary | `planetary` | `auto` | 5 | `2.84, 1.95, 1.45, 1.18, 1.00` | `40` | `2,500` | `165` | `$18,000` | `drag_only`, `clutchless_upshift` | Pro-Drag (`$1,100`) |
| `trans_rossler` | 3-Speed Pro-Mod Auto | `auto` | `auto` | 3 | `1.80, 1.29, 1.00` | `100` | `3,000` | `120` | `$9,000` | `drag_only` | Pro-Drag (`$1,100`) |

### 3.2 Decision `2A` — `TRANS_FAMILY` Normalization & `drivetrain_pro_auto_transbrake` Coexistence

```js
const TRANS_FAMILY = Object.freeze({
  manual: 'manual',
  dog_manual: 'manual',
  sequential: 'manual',
  auto: 'auto',
  planetary: 'auto',
  dct: 'dct',
  ev: 'ev'
});
```

- **Effective Build Transmission Family:** `effectiveTransFamily(vehicle, catalog)` resolves to `TRANS_FAMILY[swappedTrans.type]` when `vehicle.build.transSwapId` is set, else `TRANS_FAMILY[car.trans_type]`.
- **`drivetrain_pro_auto_transbrake` Enforcement (`parts_database.json`, Tier 5, `$6,000`, `2,600 lb-ft`, `+10 lb`):**
  - Currently lacks `fit.trans` and carries `sets_trans: "auto"` in `parts_database.json` (see §7 Discrepancy #1).
  - Under `2A`, `core/vehicles.js` enforces two strict rules:
    1. **Auto-family only:** `drivetrain_pro_auto_transbrake` is legal **only** when `effectiveTransFamily === 'auto'` (either stock `auto` chassis or swapped `trans_4l80e`, `trans_zf8hp`, `trans_th400`, `trans_powerglide`, `trans_lenco`, `trans_rossler`). Rejects `manual`, `dct`, and `ev` with `WRONG_TRANS_FAMILY`.
    2. **Zero slot collision with swapped auto gearboxes:** Because swapped transmissions live on `vehicle.build.transSwapId` (distinct from `vehicle.build.parts[]` upgrade slots), `drivetrain_pro_auto_transbrake` installs cleanly alongside any swapped `auto`-family transmission (e.g., `trans_powerglide` + `drivetrain_pro_auto_transbrake` + `drivetrain_high_stall_converter_auto` + T4+ ECU enables `transbrake` launch without colliding with the gearbox ratios or weight!).
    3. When `drivetrain_pro_auto_transbrake` is paired with a swapped `auto` gearbox, effective transmission torque capacity takes `Math.max(swappedTrans.torque_capacity_lbft, transbrake.stats.torque_capacity_lbft)` (or keeps `swappedTrans` gear ratios & shift time while adding `+10 lb` valve-body/solenoid mass and enabling the `transbrake` hardware prerequisite for Branch 07/08).

### 3.3 Decision `2B` — Incompatible Drivetrain Parts Returned Cleanly to Garage

Switching transmission families or installing a full swapped gearbox checks all 8 transmission-dependent parts in `parts_database.json` (7 currently carrying `fit.trans`, plus `drivetrain_pro_auto_transbrake` enforced under `2A`):

| Part ID | Subcategory | Legal Effective Family / Condition | Action on Mismatch | Recommended Replacement Slot |
|---|---|---|---|---|
| `drivetrain_stage_2_ceramic_clutch` | `clutch` | `manual` only (`650 lb-ft`, `$1,110`) | Move to `garage.ownedParts[]` | If `auto`: `drivetrain_high_stall_converter_auto` (`$2,070`) |
| `drivetrain_pro_drag_multi_disc` | `clutch` | `manual` only (`2,500 lb-ft`, `$2,550`) | Move to `garage.ownedParts[]` | If `auto`: `drivetrain_high_stall_converter_auto` (`$2,070`) |
| `drivetrain_lightweight_flywheel` | `flywheel` | `manual` only (`-8 lb`, `$560`) | Move to `garage.ownedParts[]` | None (`auto` uses flexplate/converter) |
| `drivetrain_high_stall_converter_auto` | `clutch` | `auto` only (`1,800 lb-ft`, `$2,070`) | Move to `garage.ownedParts[]` | If `manual`: `drivetrain_stage_2_ceramic_clutch` or `drivetrain_pro_drag_multi_disc` |
| `drivetrain_close_ratio_gear_set` | `transmission` | Stock `manual`/`dct` box only (`800 lb-ft`, `$3,800`) | Move to `garage.ownedParts[]` *(superseded by full gearbox swap)* | Superseded — swapped transmission brings its own gearset |
| `drivetrain_drag_gear_set_wide_first` | `transmission` | Stock `manual`/`dct` box only (`1,400 lb-ft`, `$4,900`) | Move to `garage.ownedParts[]` *(superseded by full gearbox swap)* | Superseded — swapped transmission brings its own gearset |
| `drivetrain_dual_clutch_upgrade` | `transmission` | Stock `dct` box only (`1,500 lb-ft`, `$6,000`) | Move to `garage.ownedParts[]` *(superseded or family changed)* | Superseded — swapped transmission brings its own gearset |
| `drivetrain_pro_auto_transbrake` | `transmission` *(transbrake add-on)* | `auto` family only (`2,600 lb-ft`, `$6,000`) | Move to `garage.ownedParts[]` if leaving `auto` family | Retained automatically when swapping between `auto`-family gearboxes |

### 3.4 Decision `2C` — Transmission Swap Fee Formula & Buy Menu Breakdown

Advertised as **ONE single all-in price** on transmission catalog cards, with a **full itemized breakdown in the Buy Menu** (instant install `0 s`, `D-P7`):

```js
const PRO_DRAG_TRANS_IDS = Object.freeze([
  'trans_dogbox', 'trans_jerico', 'trans_powerglide', 'trans_th400', 'trans_lenco', 'trans_rossler'
]);
```

$$\text{Total}_{\text{trans}} = \underbrace{\text{unitPrice}}_{\text{0 if owned}} + \underbrace{\text{conversionFee}}_{\$0\text{ / }\$650\text{ / }\$1,100} + \underbrace{\text{transverseAdapter}}_{\$0\text{ or }\$900}$$

- **`conversionFee`:**
  - **`$1,100`** if `PRO_DRAG_TRANS_IDS.includes(trans.id)` (pro-drag / clutchless fabrication tier; supersedes `$650` rather than double-charging cross-family conversion).
  - Else **`$0`** if `TRANS_FAMILY[trans.type] === currentFamily` (same-family longitudinal drop-in).
  - Else **`$650`** if `TRANS_FAMILY[trans.type] !== currentFamily` (cross-family `manual ↔ auto ↔ dct` bellhousing/pedal/shifter conversion).
- **`transverseAdapter`:** **`+$900`** whenever `/_trans$/.test(carBay.stock_mount)` (`25` `front_trans` + `2` `mid_trans` = `27` transverse chassis in `car_bay_map`).
- **Returning to stock transmission (`transSwapId = null`):** `unitPrice = $0`, `conversionFee = $0` (same chassis stock family) or `$650` if reverting from a different family, `transverseAdapter = $0`.

**Worked Transmission Swap Quotes:**

| Vehicle (`stock_mount / trans_type`) | Target Gearbox (`family`) | Unit | Conversion | Transverse Adapter | **Advertised Total** | Weight `Δ lb` *(PROPOSED)* |
|---|---|---:|---:|---:|---:|---:|
| Fox Body 5.0 (`front_long / manual`) | `trans_t56` (`manual`) | `$4,200` | `$0` | `$0` | **`$4,200`** | `+20 lb` (`125 - 105`) |
| Fox Body 5.0 (`front_long / manual`) | `trans_4l80e` (`auto`) | `$2,600` | `$650` | `$0` | **`$3,250`** | `+131 lb` (`236 - 105`) |
| Fox Body 5.0 (`front_long / manual`) | `trans_powerglide` (`auto`, `drag_only`) | `$3,400` | `$1,100` | `$0` | **`$4,500`** | `0 lb` (`105 - 105`) |
| EG6 Civic (`front_trans / manual`) | `trans_dogbox` (`manual`, clutchless) | `$9,500` | `$1,100` | `$900` | **`$11,500`** | `+5 lb` (`110 - 105`) |
| EG6 Civic (`front_trans / manual`) | `trans_powerglide` (`auto`, `drag_only`) | `$3,400` | `$1,100` | `$900` | **`$5,400`** | `0 lb` (`105 - 105`) |

### 3.5 Decisions `2D` & `2E` — `drag_only` Soft Badge & Diagnostic-Only Torque Check

- **`2D` (`drag_only` Soft Eligibility Badge):**
  - Transmissions with `drag_only: true` (`trans_powerglide`, `trans_th400`, `trans_lenco`, `trans_rossler`) display a color-independent amber badge **`[DRAG ONLY]`** explaining *"Purpose-built drag gearbox — eligible for drag/open formats, may be restricted in street/circuit race classes (`08-04`)."* **Never hard-blocks installation.**
- **`2E` (Diagnostic-Only Torque Capacity Check — `torqueDiagnostic`):**
  - Evaluates peak engine torque (`engineTorqueLbFt`, from `CinderEngine` sweep or `engine.factory_torque_lbft` fallback) against every driveline link:
    - **Transmission:** `swappedTrans.torque_capacity_lbft` (or stock transmission estimate when unswapped: `Math.max(350, Math.round(car.factory_torque_lbft * 1.35))`, `PROPOSED`), elevated by `drivetrain_pro_auto_transbrake` (`2,600 lb-ft`) or stock-box gear sets (`800` / `1,400` / `1,500 lb-ft`).
    - **Clutch / Converter:** installed `clutch` part (`650` / `1,800` / `2,500 lb-ft`), or stock estimate (`Math.max(320, Math.round(car.factory_torque_lbft * 1.25))`, `PROPOSED`).
    - **Differential:** installed `differential` (`900` / `1,200` / `3,000 lb-ft`), or stock estimate (`Math.max(450, Math.round(car.factory_torque_lbft * 1.5))`, `PROPOSED`).
    - **Axles / Driveshaft:** installed `axles_driveshaft` (`600` / `1,500 lb-ft`), or stock estimate (`Math.max(400, Math.round(car.factory_torque_lbft * 1.4))`, `PROPOSED`).
  - Status bands per link (`utilizationPct = round(engineTorqueLbFt / capacityLbFt * 100, 1)`):
    - `<= 85%`: `'ok'`
    - `> 85% && <= 100%`: `'caution'`
    - `> 100%`: `'overload'` *(diagnostic amber/red warning + upgrade candidates; **zero persistent wear or breakage** while durability is paused)*.

---

## 4. Chassis Weight, Balance, Suspension & Drag/Aero Specification

### 4.1 Audited Physics Gaps in Current Simulation Code

Direct code inspection verified two concrete chassis-physics gaps across `research/08-racing/race.js` and `core/suspension.js`:

1. **Hardcoded Aerodynamic Drag (`CdA = 0.65 m²`) Across All 105 Cars:**
   - `research/08-racing/race.js:203` (`stream`) and `race.js:518` (`createSession`) hardcode `drag = .5 * 1.2 * .65 * v * v`.
   - `core/suspension.js:337` (`buildRig`) hardcodes `cdA: .65` on the rig object used at `core/suspension.js:606` (`drag = .5 * rho * r.cdA * air * Math.abs(air)`), despite `docs/SUSPENSION-08-03-SPEC.md` proposing body-class `CdA` values (`0.62–0.72`).
   - Result: a `2,100 lb` NA Miata Roadster, a `3,450 lb` Supra Coupe, and a `4,400 lb` RS6 Avant Wagon currently suffer identical aerodynamic drag at 150 mph.
2. **Missing Transmission Weight Delta:**
   - `core/fitment.js:421` (`weight_lb`), `core/suspension.js:279` (`mass`), and `race.js:126` (`mass`) account for `engineWeightDeltaLb` and `parts[].weight_lb`, but **never subtract stock gearbox mass or add `transmission_swaps[].weight_lb`**. Swapping a `236 lb` `trans_4l80e` into a `manual` car should add `+131 lb` (`236 - 105 lb`), while swapping a `95 lb` `trans_r154` into an `auto` car should save `-60 lb` (`95 - 155 lb`).

### 4.2 `PROPOSED` Physical Constants (Explicitly Uncalibrated)

> **Calibration Notice (`AGENTS.md`):** Every constant in §4.2 is explicitly tagged **`PROPOSED`** (derived from engineering archetypes, not wind-tunnel or corner-scale measurements). `core/vehicles.js` exports these tables as frozen constants so future calibration passes can adjust them in one place and compare against legacy `cdA: 0.65` transparently.

#### `STOCK_TRANS_WEIGHT_LB` (`PROPOSED`)

| Stock `car.trans_type` | Assumed Stock Gearbox Mass (`lb`) | Engineering Rationale |
|---|---:|---|
| `manual` (`85` cars) | **`105 lb`** | Typical 5/6-speed aluminum-case manual gearbox |
| `auto` (`8` cars) | **`155 lb`** | Typical torque-converter automatic + fluid |
| `dct` (`11` cars) | **`145 lb`** | Dual-clutch mechatronic assembly + dual wet/dry pack |
| `ev` (`1` car) | **`75 lb`** | Single-speed reduction gearset |

#### `AERO_DEFAULTS` Across All 5 Body Classes (`PROPOSED`)

| `car.body` | Car Count | Base `Cd` (`PROPOSED`) | Frontal Area `A` (`m²`, `PROPOSED`) | Base `CdA = Cd × A` (`m²`) | Legacy Hardcoded `CdA` | Delta vs Legacy |
|---|---:|---:|---:|---:|---:|---:|
| `Roadster` | `3` | `0.34` | `1.82` | **`0.619`** | `0.650` | `-4.8%` |
| `Coupe` | `67` | `0.31` | `2.05` | **`0.636`** | `0.650` | `-2.2%` |
| `Hatchback` | `18` | `0.33` | `2.06` | **`0.680`** | `0.650` | `+4.6%` |
| `Sedan` | `16` | `0.31` | `2.22` | **`0.688`** | `0.650` | `+5.8%` |
| `Wagon` | `1` | `0.33` | `2.28` | **`0.752`** | `0.650` | `+15.7%` |

**Aero Modifiers (`PROPOSED`):**
- **Mid / Rear Engine Layout Bonus:** If `car.drivetrain` is `RWD-Mid`, `AWD-Mid`, `RWD-Rear`, or `AWD-Rear` (or `carBay.stock_mount` starts with `mid_` or `rear_`), subtract **`0.02`** from `Cd` (low-nose / cab-forward aerodynamic profile): `Cd_adj = Math.max(0.24, base.cd - 0.02)`.
- **Lowering Suspension Reduction (`-2%` to `-4%`):** When an installed `suspension` part has `SUSPENSIONS[id].lower > 0` (`core/suspension.js:194-204`, range `0.005 m` to `0.025 m`):
  - `lowerDropPct = clamp(0.02 + 0.02 * ((lower - 0.005) / 0.020), 0.02, 0.04)` → maps `0.005 m` (`suspension_double_adjustable_drag_shocks`) to **`-2.0%`**, `0.010 m` (drag coilovers) to **`-2.5%`**, `0.020 m` (street/3-way coilovers) to **`-3.5%`**, `0.022 m` (lowering springs) to **`-3.7%`**, and `0.025 m` (`suspension_track_coilovers`) to **`-4.0%`**.
  - `effectiveCdA = round(Cd_adj * A * (1 - lowerDropPct), 4)`.

### 4.3 Total Weight & Front/Rear Weight Distribution Formula

1. **Curb & Build Weight (`lb` / `kg`, `LB = 0.45359237`):**
   $$\text{totalWeightLb} = W_{\text{curb}} + \Delta W_{\text{engine}} + \Delta W_{\text{trans}} + \sum_{p \in \text{activeParts}} W_p$$
   - $\Delta W_{\text{engine}} = \text{swappedEngine.weight\_lb} - \text{carBay.est\_stock\_engine\_weight\_lb}$ (or `0` on stock engine).
   - $\Delta W_{\text{trans}} = \text{swappedTrans.weight\_lb} - \text{STOCK\_TRANS\_WEIGHT\_LB}[\text{car.trans\_type}]$ (or `0` on stock transmission).
   - `activeParts` counts only `ACTIVE` parts from `core/fitment.js` (plus `drivetrain_pro_auto_transbrake` `+10 lb` when active alongside a swapped auto). Unused/incompatible parts add `0 lb`.

2. **Front Weight Share (`frontShare`, clamped `[0.30, 0.70]`):**
   - **Static Baseline (`core/suspension.js:245,305`):**
     - `FRONT_SHARE`: `RWD: 0.53`, `RWD-Mid: 0.42`, `RWD-Rear: 0.39`, `FWD: 0.62`, `AWD: 0.56`, `AWD-Mid: 0.43`, `AWD-Rear: 0.39` (rotary RWD uses `0.505`).
   - **Engine Swap Mass Shift (`engine_swaps.json:swap_rules.weight_distribution`):**
     - `mountSign = /^(mid|rear)_/.test(carBay.stock_mount) ? -1 : +1`
     - $\Delta f_{\text{eng}} = \left(\dfrac{\Delta W_{\text{engine}}}{W_{\text{curb}}} \cdot 0.35 + \text{oversizeSteps} \cdot 0.015\right) \cdot \text{mountSign}$
   - **Transmission Mass Shift (`PROPOSED`):**
     - $\Delta f_{\text{trans}} = \left(\dfrac{\Delta W_{\text{trans}}}{W_{\text{curb}}} \cdot 0.15\right) \cdot \text{mountSign}$ *(transmission sits closer to CG than the engine block, ~`43%` of engine lever arm)*.
   - **Body / Chassis Part Bias (`core/suspension.js:234-240` `BODY_PARTS`):**
     - Sum of `BODY_PARTS[partId].bias` across active parts: `chassis_battery_relocation: -0.010`, `chassis_chromoly_back_half: -0.012`, `wheels_drag_skinny_fronts_front: -0.008`, `weight_reduction_carbon_fiber_hood: -0.005`, `chassis_fiberglass_cowl_hood: -0.0035`, `chassis_carbon_trunk: +0.0045`.
   - **Final Front / Rear Split:**
     $$\text{frontShare} = \text{clamp}\!\big(f_0 + \Delta f_{\text{eng}} + \Delta f_{\text{trans}} + \sum \text{bias}_p,\; 0.30,\; 0.70\big), \qquad \text{rearShare} = 1 - \text{frontShare}$$

### 4.4 Suspension Summary Metrics & Bridge to `core/suspension.js` & `race.js`

`computeChassisSpecs(vehicle, catalog, opts)` mirrors `core/suspension.js:270-345` (`SUSPENSIONS`, `LINKS`, `BODY_PARTS`, `CG_HEIGHT`) so the Chassis Specs view and the 240 Hz suspension simulator agree identically:

- **Wheelbase:** `wheelbaseM = clamp(2.60 + (massKg - 1250) * 0.00042, 2.60, 2.90)` (matching `core/suspension.js:303`).
- **CG Height:** `cgHeightM = clamp((CG_HEIGHT[car.body] || 0.52) - S.lower * 0.8 + sum(BODY_PARTS.cg), 0.35, 0.80)` (`core/suspension.js:306`).
- **Sprung / Unsprung Masses:** `mFront`, `mRear`, `mSprung`, `loadF = mSprung * cgToRear / L`, `loadR = mSprung * cgToFront / L` (`core/suspension.js:308-311`).
- **Ride Frequency & Wheel Rates:**
  - `hzFront = S.hz[0]`, `hzRear = S.hz[1]` (`1.20–2.15 Hz` across stock and all 8 catalog suspension kits).
  - `kFrontNPerM = loadF * (2π * hzFront)²`, `kRearNPerM = loadR * (2π * hzRear)²` (converted to `lb/in` per wheel via `kAxle / 2 * 0.00571015`).
- **Static Sag (`in`):** `sagFrontM = (loadF * G) / kFrontNPerM = G / (2π * hzFront)²` (and `sagRearM = G / (2π * hzRear)²`), reported in inches (`sagM / 0.0254`).
- **Chassis Stiffness & Flex:** `stiffnessPoints = sum(part.stats.chassis_stiffness ?? BODY_PARTS[id].stiffness ?? 0)`; `chassisFlex = 1 - 0.62 * stiffnessPoints / (stiffnessPoints + 9)` (`core/suspension.js:312-313`).
- **Rear Links & Anti-Squat:** `linkType` from `LINK_OF` (`RWD` full links, non-RWD `traction_bars` only), reporting `antiSquatPct` (`45%` stock .. `108%` Pro 4-Link), `icLengthM`, `icHeightM = (antiSquatPct/100) * (cgHeightM / wheelbaseM) * icLengthM`, and `adjustable` flag.
- **`toSuspensionChassisInfo(vehicle, catalog)` Bridge:**
  - Returns `{ car, massKg, drive, drivetrain, body, wheelbaseM, frontShare, cgHeightM, cdA, factory_tier, hasWheelieBars, activePartIds }` directly consumable by `CinderSuspension.buildRig(chassisInfo, parts, tuneOpts)`.
  - **Follow-up compatibility note:** `core/suspension.js:337` currently ignores `s.cdA` and sets `cdA: .65`; passing `cdA` in `toSuspensionChassisInfo()` prepares a one-line opt-in (`cdA: number('cdA', s.cdA, .65, .25, 1.5)`) in `core/suspension.js` without breaking existing tests.
- **`toRaceOverrides(vehicle, catalog)` Bridge:**
  - Returns `{ massKg, weightLb, cdA, frontShare, transType, transFamily, transSwapId, gears, shiftTimeSec, torqueCapacityLbFt, dragOnly, clutchlessUpshift, transbrakeAllowed }` so `RaceLab` (`research/08-racing/race.js`) can consume swapped transmission ratios/shift times, updated total weight, and body-class `cdA` cleanly.

---

## 5. `03-05` Vehicle Identity, Provenance & Visual Separation (`3A`–`3E`)

### 5.1 Decision `3A` — Strict 4-Layer Vehicle Instance Schema (+ Append-Only `provenance`)

```json
{
  "schemaVersion": 1,
  "identity": {
    "instanceId": "veh-0001",
    "carId": "toyota_supra_turbo_a80_1993",
    "chassisTag": "JZA80-0001",
    "edition": {
      "editionId": "ed_cinder_launch_supra_a80_ember",
      "serial": 7,
      "cap": 25,
      "serialLabel": "#007/25",
      "rarity": "mythic"
    },
    "originalFinish": {
      "finishId": "factory_cast",
      "paintHex": "#D92B2B",
      "paintName": "Renaissance Red",
      "liveryId": null
    },
    "origin": "dealer",
    "mintedAt": "2026-12-22T18:00:00.000Z",
    "originalOwnerId": "player_local"
  },
  "visual": {
    "currentFinish": {
      "finishId": "factory_cast",
      "paintHex": "#D92B2B",
      "paintName": "Renaissance Red",
      "liveryId": null
    },
    "isOriginalPaint": true,
    "repaintCount": 0,
    "cosmetics": { "stanceDropMm": 0, "wheelFinish": null, "bodyKit": null }
  },
  "build": {
    "engineId": null,
    "engineInstanceId": "eng-oem-veh-0001",
    "transSwapId": null,
    "transbrakeInstalled": false,
    "parts": [],
    "partMeta": {},
    "tune": null
  },
  "telemetry": {
    "diagnosticOnly": true,
    "odometerMiles": 0,
    "dynoPulls": 0,
    "passCount": 0,
    "allTime": {
      "quarterEt": null,
      "quarterTrapMph": null,
      "eighthEt": null,
      "sixtyFt": null,
      "zeroToSixty": null,
      "peakWheelHp": null,
      "peakCrankHp": null
    },
    "currentSetupBest": { "quarterEt": null, "quarterTrapMph": null, "peakWheelHp": null },
    "records": []
  },
  "provenance": [
    {
      "seq": 1,
      "type": "MINTED",
      "at": "2026-12-22T18:00:00.000Z",
      "ownerId": "player_local",
      "summary": "Acquired from Dealership · Original Finish: Renaissance Red (#007/25)"
    }
  ]
}
```

### 5.2 Decisions `3B`–`3E` — Provenance Invariants

- **`3B` (Public Provenance Card by Default):**
  - `publicProvenanceCard(vehicle)` returns a clean read-only showcase card by default (`isPublic: true`) containing: `instanceId`, `carId`, `chassisTag`, `edition` (`#007/25`), `originalFinish`, `currentFinish`, `isOriginalPaint`, `currentOwnerId`, `ownerCount`, `odometerMiles`, `passCount`, `allTime` bests with powertrain+weight snapshots, and the full chronological `provenance[]` summary.
- **`3C` (`#007/25` Zero-Padded Serial Format):**
  - Matches Branch 09 (`docs/RARITY-09-SPEC.md` & `core/rarity.js`):
    ```js
    function formatSerial(serial, cap) {
      const width = Math.max(3, String(cap).length);
      return '#' + String(serial).padStart(width, '0') + '/' + cap;
    }
    ```
  - Examples: `(7, 25) -> "#007/25"`, `(1, 100) -> "#001/100"`, `(42, 1000) -> "#0042/1000"`.
- **`3D` (All-Time Chassis Records Preserved + Tagged with Build Snapshot):**
  - Every `recordRun(vehicle, runResult, catalog)` updates `telemetry.odometerMiles`, `passCount` / `dynoPulls`, and checks `allTime` records (`quarterEt`, `quarterTrapMph`, `eighthEt`, `sixtyFt`, `zeroToSixty`, `peakWheelHp`, `peakCrankHp`).
  - Each record stores an immutable **build snapshot**:
    ```json
    {
      "metric": "quarterEt",
      "value": 9.42,
      "unit": "s",
      "recordedAt": "2026-12-22T19:00:00.000Z",
      "surface": "strip",
      "snapshot": {
        "engineId": "eng_thunder_v8_6_2l_sc_mk2",
        "engineLabel": "Bison BV8-62SC",
        "transSwapId": "trans_powerglide",
        "transLabel": "2-Speed Drag Auto",
        "weightLb": 2633,
        "peakWheelHp": 780
      }
    }
    ```
  - Swapping engines, changing transmissions, or stripping parts **never clears `telemetry.allTime` or `telemetry.records[]`**. Only `telemetry.currentSetupBest` resets when the active powertrain changes so players can compare current setup vs chassis all-time history.
- **`3E` (Immutable Identity & Accurate `isOriginalPaint`):**
  - `identity` is deep-frozen via `Object.freeze()` at creation and on `hydrateVehicle()`.
  - `repaintVehicle(vehicle, nextFinish, opts)` mutates only `visual` (never `identity`), computes `isOriginalPaint` by exact comparison of `(paintHex, finishId, liveryId)` against `identity.originalFinish`, increments `repaintCount`, and appends a `REPAINTED` event to `provenance[]`.
  - `restoreOriginalFinish(vehicle, opts)` resets `visual.currentFinish` to a copy of `identity.originalFinish`, flips `visual.isOriginalPaint = true`, and appends `ORIGINAL_FINISH_RESTORED` to `provenance[]`.
  - Neither repainting nor engine/transmission swapping ever alters `identity.edition`, `identity.edition.serialLabel`, `identity.originalFinish`, or `identity.mintedAt`.

---

## 6. Canonical Module Contract (`core/vehicles.js`) & Offline Lab Blueprint (`research/03-vehicles/`)

### 6.1 Pure-JS Module Contract (`core/vehicles.js`)

Follows the exact standalone UMD pattern of `core/fitment.js`, `core/suspension.js`, `core/tuning.js`, and `core/rarity.js`: zero DOM, zero file reads, zero external dependencies, deterministic, pure data in / plain JSON objects out (never mutating input catalogs or vehicle objects unless explicitly requested by state helpers — returning new state clones by default).

**Exported Frozen Constants & Helpers:**
- Constants: `CODES`, `VehicleError`, `TRANS_FAMILY`, `ENGINE_BOUND_SUBCATEGORIES`, `AERO_DEFAULTS` *(PROPOSED)*, `STOCK_TRANS_WEIGHT_LB` *(PROPOSED)*, `STOCK_TRANS_TORQUE_FACTOR` *(PROPOSED `1.6`)*, `TRANS_BIAS_COEF` *(PROPOSED)*, `PRO_DRAG_TRANS_IDS`, `ADAPTER_FEES` *(PROPOSED)*, `SELL_BACK_PCT` (`0.70`), `SUSPENSION_MIRROR`.
- Helpers: `prepareCatalog(data)`, `normalizeParts(catalog, vehicle)`, `architectureMismatch(fit, engine, subcategory)`, `mountCategory(from, to)`, `canFitTransbrake(family)`, `mulberry32(seed)`.
- **Wallet Ownership & Edge Notes:** `core/vehicles.js` never mutates player cash — callers charge `receipt.charged` after `applyEngineSwap` / `applyTransmissionSwap`. `quoteEngineSwap` / `applyEngineSwap` accept `opts.ownedEngineItem` (and `opts.ownedTransItem` for gearboxes); when restoring a chassis whose factory engine is not in `garage.ownedEngines[]`, restore still succeeds with a soft `OEM_NOT_IN_GARAGE` diagnostic. On factory-supercharged swaps (e.g., Hellcat V8), blower/crank pulleys are recommended with `fitsNow: false` until `core/fitment.js` adds factory-SC pulley support. `OVERLOAD_CRITICAL = 1.25` marks torque diagnostic readouts critical above `125%` (still diagnostic-only, `wearApplied: false`).

**Complete API Contract (`catalog` first, matching `core/fitment.js` and `core/vehicles.js`):**

| # | Function Signature | Behavior & Return Shape | Hard Invariants / Error Codes |
|---:|---|---|---|
| **1** | `quoteEngineSwap(catalog, vehicle, nextEngineId, opts?)` | Computes full engine swap preview: `{ ok, diagnostics[], advertisedTotal, breakdown: [{ key, label, amount, note }], installTimeSec: 0, noChange, oversizeSteps, mountCategory, needsDrivelineConversion, bayFrom, bayTo, weightDeltaLb, frontBiasDeltaPct, chassisBefore, chassisAfter, keptParts[], movedToGarageParts[], unusedParts[], supportingMods[] }`. Passing `nextEngineId: null` quotes restoring the chassis's OEM engine. | Hard-blocks EV cross-fuel with `EV_CHASSIS_LOCKED` / `EV_ENGINE_LOCKED`; blocks another car's `oemBound` engine with `OEM_ENGINE_BOUND`; `advertisedTotal === sum(breakdown[].amount)`. |
| **2** | `applyEngineSwap(catalog, garage, vehicle, nextEngineId, opts?)` | Executes instant swap (`0 s`, `D-P7`). Returns `{ ok, garage, vehicle, quote, receipt }` (where `receipt.charged` is the amount the caller deducts from the wallet). Stows displaced engine in `garage.ownedEngines[]` (stock OEM tagged `oemBound: true`), stows architecture-incompatible parts in `garage.ownedParts[]` with `engineFit` preserved, updates `vehicle.build` (carrying Crate Motor `modifier`/`finish`/`serial`). | Fails cleanly (`ok: false, code`) on `EV_CHASSIS_LOCKED`, `EV_ENGINE_LOCKED`, `OEM_ENGINE_BOUND`, `OWNED_ITEM_MISMATCH`. Restoring missing OEM logs soft `OEM_NOT_IN_GARAGE`. Zero part or engine loss. |
| **3** | `sellOwnedEngine(garage, ownedId, catalog)` | Sells an uninstalled, non-OEM-bound engine from `garage.ownedEngines[]` for `Math.round(engine.price * SELL_BACK_PCT)` (`70%`). | Refuses `OEM_ENGINE_BOUND`, `NOT_FOUND`. |
| **4** | `quoteTransmissionSwap(catalog, vehicle, nextTransId, opts?)` | Computes full transmission swap preview: `{ ok, diagnostics[], advertisedTotal, breakdown: [{ key, label, amount, note }], installTimeSec: 0, noChange, fromFamily, toFamily, dragOnly, clutchless, weightDeltaLb, frontBiasDeltaPct, chassisBefore, chassisAfter, keptParts[], movedToGarageParts[], supportingMods[], torqueCheck }`. Passing `nextTransId: null` quotes reverting to stock gearbox. | Hard-blocks EV chassis (`EV_FIXED_GEAR`); enforces `2C` fees (`$0/$650/$1,100` + `+$900` transverse); marks `DRAG_ONLY` soft badge only (`2D`). |
| **5** | `applyTransmissionSwap(catalog, garage, vehicle, nextTransId, opts?)` | Executes instant transmission swap (`0 s`, `D-P7`), returning `{ ok, garage, vehicle, quote, receipt }`. Stows removed gearbox in `garage.ownedTransmissions[]` (`oemBound: true` for stock), returns incompatible clutch/flywheel/converter/gear-set/DCT-upgrade parts to `garage.ownedParts[]`, keeps `drivetrain_pro_auto_transbrake` on `auto` family (`canFitTransbrake`). | Refuses `EV_FIXED_GEAR`, `UNKNOWN_TRANSMISSION`, `OEM_TRANSMISSION_BOUND`. Incompatible parts never stay active. |
| **6** | `torqueDiagnostic(peakTqLbft, transOrCapacity)` | Pure diagnostic-only capacity readout (`2E`). Returns `{ capacityLbft, peakTqLbft, ratio, pct, overloaded, severity: 'ok' | 'warn' | 'critical', message, wearApplied: false }`. | Never mutates wear, condition, or vehicle state; never blocks builds. |
| **7** | `computeChassisSpecs(catalog, vehicle)` | Computes complete chassis specs summary: `{ weight: { stockCurbLb, engineDeltaLb, transDeltaLb, partsDeltaLb, totalWeightLb, totalMassKg, factoryHp, hpPer1000Lb, stockTransWeightLb, currentTransWeightLb, proposed: true }, balance: { stockFrontPct, frontPct, rearPct, frontAxleLb, rearAxleLb, engineBiasDeltaPct, oversizeBiasPct, transBiasDeltaPct, partsBiasPct, cgHeightM, wheelbaseM }, suspension: { kitId, kitLabel, linkType, linkLabel, frontHz, rearHz, frontWheelRateNPerM, rearWheelRateNPerM, staticFrontSagMm, staticRearSagMm, rideHeightDropMm, chassisStiffness, antiSquatPct, hasWheelieBars }, aero: { body, cd, frontalAreaM2, cdA, downforceCoef, rideDropReductionPct, proposed: true } }`. | Pure read-only; marks uncalibrated aero & stock-trans weights `proposed: true`. |
| **8** | `toSuspensionChassisInfo(catalog, vehicle)` | Builds the `chassisInfo` payload for `CinderSuspension.buildRig(chassisInfo, parts, tuneOpts)` (`massKg`, `frontShare`, `cgHeightM`, `wheelbaseM`, `drivetrain`, `body`, `factory_tier`, `cdA`, `hasWheelieBars`, `wheelRadiusM`). | Zero mutation; note `core/suspension.js:buildRig()` currently hardcodes `cdA: 0.65` until wired. |
| **9** | `toRaceOverrides(catalog, vehicle)` | Builds the override bridge for `research/08-racing/race.js`: `{ transmissionId, transName, transType, transFamily, gears, gearRatios, shiftTimeMs, torqueCapacityLbft, weightLb, transWeightDeltaLb, clutchlessUpshift, dragOnly, transbrakeAllowed }`. | Feeds swapped transmission data cleanly into drag sims without duplicating formulas. |
| **10** | `createVehicleInstance(catalog, carId, opts?)` | Instantiates a fresh 4-layer vehicle record (`identity` deep-frozen, `visual`, `build`, diagnostic-only `telemetry`, append-only `provenance` with `minted` entry). Supports deterministic `seed`, `instanceId`, `edition` (`#007/25`), `originalFinish`, `owner`, `visibility`, `at`. | Validates `carId`; caller supplies unique `seed`/`instanceId` for duplicate purchases so `oemBound` stays distinct. |
| **11** | `repaintVehicle(vehicle, nextPaint, opts?)` | Updates `visual.paint` and recomputes `visual.isOriginalPaint` against frozen `identity.originalFinish`; appends `repaint` history entry when `at` or `note` is provided. | Never modifies `identity`, `edition`, serial, or `originalFinish` (`3E`). |
| **12** | `restoreOriginalFinish(vehicle, opts?)` | Restores `visual.paint` to `identity.originalFinish` and sets `visual.isOriginalPaint = true`. | Idempotent; `identity` remains untouched and frozen. |
| **13** | `recordRun(vehicle, metrics, catalog, opts?)` | Logs `{ kind: 'strip' | 'dyno' | 'drive', miles?, distanceFt?, et?, trapMph?, sixtyFt?, peakHp?, peakTqLbft? }`, updates `odometerMiles`, `stripPasses`/`dynoPulls`, and all-time `records` (`bestEt`, `bestTrapMph`, `bestSixtyFt`, `peakHp`, `peakTqLbft`) tagged with `{ value, snapshot: { engineId, engineName, transmissionId, transName, weightLb, recordedAt } }`. | Quarter-mile only for ET/trap; ties keep older record; zero wear; never erased by swaps (`3D`). |
| **14** | `transferVehicle(vehicle, nextOwner, opts?)` | Updates `provenance.currentOwner`, increments `transferCount`, appends `{ kind: 'transfer', from, to, at, note }` to `provenance.history`. | Preserves full `identity`, `edition`, `records`, and prior provenance entries. |
| **15** | `publicProvenanceCard(vehicle, catalog)` | Projects public-by-default (`3B`) summary card: `{ visibility, carId, carName, vin, serialTag, edition, originalOwner, currentOwner, transferCount, isOriginalPaint, records, currentBuildLabel }`. | Masks `vin`/owner fields if `visibility !== 'public'`. |
| **16** | `serializeVehicle(vehicle)` | Serializes vehicle record via `JSON.stringify(vehicle)` (validates shape first via `checkVehicle`). | Deterministic round-trip parity with `hydrateVehicle`. |
| **17** | `hydrateVehicle(json)` | Accepts JSON string or parsed object, fills missing legacy defaults (`build`, `telemetry.records`, `visual`, `provenance`), and deep-freezes `identity`. | Throws `VehicleError('INVALID_VEHICLE')` on corrupt JSON or invalid vehicle shape. |

### 6.2 Offline Lab Blueprint (`research/03-vehicles/CINDER-03-vehicles.html`)

Standalone self-contained offline review lab (built from `research/03-vehicles/app.js` + `style.css` + embedded `core/vehicles.js`, `core/fitment.js`, `core/suspension.js`, `core/rarity.js`, `core/modifiers.js`, and catalog JSON, matching `research/07-tuning/` and `research/09-rarity/`).

- **Mobile-First Uncluttered Layout (`360px` portrait, mobile landscape, desktop 2-column):**
  - **Top Bar:** Vehicle Picker (5 showcase quick-picks + full 105-car searchable selector), Garage Cash & Inventory counter (`Owned Engines`, `Owned Parts`, `Crate Motors`), and **`#build=` Cross-Lab Handoff** buttons (`Send to 04 Parts Impact`, `Send to 07 Dyno`, `Send to 08 Strip`) carrying `{ car, engine, parts, transSwapId, transbrakeInstalled, tune }` backward-compatibly.
  - **Touch Accessibility (`11-03`):** All buttons and cards `>= 44px` tall, dark-asphalt & ember-orange palette (`11-01`), color-independent text tags on every state (`[LOCKED]`, `[WARN]`, `[DRAG ONLY]`, `[OEM BOUND]`, `[CRATE]`, `[ORIG PAINT]`, `[PROPOSED]`).
  - **4 Focused Tabs:**
    1. **Engine Swaps:** Clean swap cards showing **ONE single advertised all-in total**, power/weight delta pill, and `[CRATE · $0 UNIT]` badge for owned Branch 09 Crate Motors (with sample Crate Motor seeder button for testing). EV chassis/motor shows clear `[LOCKED]` banner. Tapping any card opens the **Buy Menu Sheet** with:
       - Full itemized cost breakdown (`Unit`, `Labor`, `Mount`, `Oversize Fab`, `Driveline Conv`, `Harness`, `Total`) + `0s Instant Install`.
       - Before / After Weight & Front/Rear Balance bar.
       - Architectural Transition Diff (parts kept vs parts stowed to `garage.ownedParts[]` with `engineFit` tag).
       - **Actionable Supporting Mods Drawer** with real catalog candidates and one-tap **Add to Build** buttons (`Headers`, `Radiator`, `Fuel Pump`, `Injectors`, `ECU`, `Pulleys`, `Drivetrain`).
    2. **Transmissions:** All 12 `transmission_swaps` cards showing single all-in price, gear count, shift time, torque cap, `[DRAG ONLY]` soft badge, plus standalone **Transbrake (`drivetrain_pro_auto_transbrake`)** toggle gated to `auto`-family only. Buy Menu shows `$0/$650/$1,100` + `+$900` transverse breakdown, parts returned to garage, and live **Diagnostic Torque Capacity Meter** (Transmission / Clutch / Diff / Axles; zero persistent wear).
    3. **Chassis Specs:** Side-by-side **Before vs After** comparison table & visual front/rear balance bar covering Curb/Engine/Trans/Parts Weight, Front/Rear `%`, Wheelbase, CG Height, Ride Frequency (`Hz`), Wheel Rates (`lb/in`), Static Sag (`in`), Chassis Stiffness & Flex, Anti-Squat `%`, and **Body-Class `Cd` / `A` / `CdA`** explicitly compared against the legacy hardcoded `0.65 m²` drag constant (all uncalibrated tables clearly badged `[PROPOSED]`).
    4. **Identity & Provenance:** Live **Public Provenance Card** showing frozen `identity`, `#007/25` serial plate, Original Finish vs Current Paint swatch (`[ORIG PAINT]` / `[REPAINTED]`), Repaint color picker + Restore Original Finish button, All-Time Records table with build-snapshot tags + "Log Sample Pass / Dyno" test action, Owner Transfer form, Append-Only Provenance Timeline, and JSON Serialize/Hydrate round-trip inspector.

### 6.3 Verification & Test Gate (`core/test-vehicles.cjs` & `research/03-vehicles/check.cjs`)

Implementation PRs must pass deterministic Node test suites covering:
- All 105 cars × 31 engines quote matrix (zero `NaN`, exact `EV_CHASSIS_LOCKED` on Plaid, exact `EV_ENGINE_LOCKED` on `eng_thunder_dual_motor_motor_ev`).
- EG6 I4 Turbo → Hellcat V8 transition (stows I4 headers/manifold/turbo/injectors to garage preserving `engineFit`, zero active I4 parts on V8, surfaces V8 header + T3 radiator + 814 hp pump + T2 ECU + pulley warnings).
- Owned Crate Motor `$0` unit fee + prefix/finish/`#007/50` serial preservation across install & removal; `oemBound` enforcement + `70%` manual sell-back on non-OEM owned engines.
- All 12 `transmission_swaps` across longitudinal & transverse chassis, `TRANS_FAMILY` enforcement, `drivetrain_pro_auto_transbrake` auto-only + coexistence with swapped auto gearboxes, incompatible clutch/flywheel/converter return, `drag_only` soft badge, and diagnostic-only `torqueDiagnostic`.
- Chassis weight/balance/suspension/aero calculations (`STOCK_TRANS_WEIGHT_LB`, `AERO_DEFAULTS`, `toSuspensionChassisInfo()`, `toRaceOverrides()`) verified against `CinderSuspension.buildRig()`.
- 4-layer identity freeze, repaint/restore `isOriginalPaint` flipping, `#007/25` serial formatting, monotonic all-time records surviving engine/trans swaps, ownership transfer, and `serializeVehicle` / `hydrateVehicle` bit-for-bit round-trip.

---

## 7. Audited Catalog & Codebase Discrepancy Register

Every discrepancy below was verified programmatically against the repository sources. `core/vehicles.js` handles each explicitly without silent data corruption; follow-up catalog cleanup PRs should resolve the upstream JSON/sim drift.

| # | Location | Verified Discrepancy | Impact & Canonical Handling in `core/vehicles.js` |
|---|---|---|---|
| **1** | `game/data/parts_database.json` (`drivetrain_pro_auto_transbrake`) | Missing `fit.trans` restriction and carries `sets_trans: "auto"` in `subcategory: "transmission"`. In `core/fitment.js`, it acts as a manual→auto swap gearbox and would collide with swapped auto gearboxes. | `core/vehicles.js` enforces Decision `2A`: gates `drivetrain_pro_auto_transbrake` strictly to `auto`-family builds (`WRONG_TRANS_FAMILY` on `manual`/`dct`/`ev`) and stores it as a transbrake add-on (`build.transbrakeInstalled`) so it coexists cleanly with `trans_4l80e`, `trans_powerglide`, `trans_th400`, `trans_zf8hp`, `trans_lenco`, and `trans_rossler`. |
| **2** | `game/data/parts_database.json` (`header`, `turbo_manifold`, `downpipe`, `injectors`, `intake_manifold`) | **294 of 295 parts** have `compat.layouts: "any"` and no `fit.layouts` (only `intake_sheet_metal_drag_plenum` specifies `fit.layouts: ['V6','V8','V10']`). Generic part IDs do not distinguish I4 vs V8 headers or manifolds. | `core/vehicles.js` attaches and checks `engineFit` (`layout`, `cylinders`, `valvetrain`, `aspiration`, `fuel`) on all `ENGINE_FIT_SUBCATEGORIES` so cross-architecture swaps stow old engine parts cleanly to `garage.ownedParts[]` and surface explicit warnings (`"Needs V8 headers"`) with compatible catalog candidates (`1E`). |
| **3** | `research/08-racing/race.js:203,518` & `core/suspension.js:337` | Hardcoded `cdA = 0.65 m²` for all 105 cars regardless of body class (`Roadster`..`Wagon`), layout, or lowering; neither file includes transmission swap weight delta (`95–236 lb`). | `computeChassisSpecs()` introduces `PROPOSED` `AERO_DEFAULTS` (5 body classes, `-0.02 Cd` mid/rear, `-2%..-4%` lowering) and `STOCK_TRANS_WEIGHT_LB`, exposes `cdA` and updated `massKg` via `toSuspensionChassisInfo()` / `toRaceOverrides()`, and displays `deltaVsLegacyPct` transparently. |
| **4** | `research/08-racing/race.js:32-33` | `adjustableDiffs` lists **`drivetrain_billet_9in_rear_end`** and **`drivetrain_spool_drag_lock`** — neither ID exists in `parts_database.json`. Actual catalog ID is `drivetrain_billet_9in_drag_rear_end`. | `core/vehicles.js` references only verified catalog IDs (`drivetrain_billet_9in_drag_rear_end`, `drivetrain_clutch_type_lsd`, `drivetrain_electronic_awd_torque_splitter_upgrade`); flags `race.js:32-33` for cleanup. |
| **5** | `game/data/engine_swaps.json` (`eng_thunder_dual_motor_motor_ev`) | Electric swap motor *Voltline E2 Dual-Drive* sets `native_mount: "front_long"` instead of `"ev_chassis"`. | EV lockout (`1F`) checks `fuel === 'electric' || layout === 'Electric' || native_mount === 'ev_chassis'` so the EV motor is always blocked with `EV_ENGINE_LOCKED` on combustion chassis. |
| **6** | `game/data/engine_swaps.json` (`swap_rules.mount_difficulty_add`) | `mount_cost` defines `front_trans_to_front_long: 2400` and `mid_to_mid_other: 2200`, but `mount_difficulty_add` omits both keys (8 keys vs 10). | `core/vehicles.js` applies symmetric difficulty (`front_trans_to_front_long: 1`, `mid_to_mid_other: 1`) so reverse-direction swaps never return `undefined` difficulty. |
| **7** | `game/data/parts_database.json` (`radiator`) vs `engine_swaps.json` (`ceil(hp/250)`) | Only **3 radiators** exist in catalog: **T1** (`$640`), **T3** (`$1,140`), and **T5** (`$1,390`) — no T2 or T4 radiators. Additionally, `eng_w16` (`1,479 hp`) yields `ceil(1479 / 250) = 6`, exceeding max catalog tier `5`. | `core/vehicles.js` clamps `requiredTier = Math.min(5, Math.ceil(hp / 250))` and selects the lowest-tier catalog radiator satisfying `part.tier >= requiredTier` (T2→T3, T4/T5/6→T5). |
| **8** | `game/data/engine_swaps.json` (`car_bay_map` vs `engines`) | `est_stock_engine_weight_lb` understates dressed OEM weights compared to matching swap engines (e.g., `toyota_supra_turbo_a80_1993` 2JZ-GTE `309 lb` vs `eng_kaze_i6_3_0l_tt` `520 lb`, `+211 lb`; R35 `VR38DETT` `355` vs `610 lb`, `+255 lb`). Also `eng_kaze_v6_3_5l_na` lists `valvetrain: "sohc"` vs `nissan_350z_z33_2003` (`VQ35DE`) `"dohc"`. | Preserved visibly without silent patching (`AGENTS.md`); Chassis Specs displays both `est_stock_engine_weight_lb` and `engine.weight_lb` so weight deltas remain auditable until a dedicated weight-audit PR reconciles dressed vs dry weights. |
| **9** | `game/data/car_database.json` / `engine_swaps.json` / `core/fitment.js` | Minor metadata drift: `porsche_911_turbo_993_1996` has `stock_mount: "rear_long"` with `drivetrain: "AWD"` (rather than `"AWD-Rear"` like 992 Turbo S); `core/fitment.js:54` `FACTORY_SIDE` names `catalytic` (`0` parts in catalog); `eng_godzilla` (T3) is tagged `rarity: "uncommon"`. | `core/vehicles.js` derives rear-engine mount sign from `carBay.stock_mount` (so 993 Turbo gets `-1` rear weight-shift sign & `-0.02 Cd` aero adjustment accurately) and treats missing subcategories safely. |
