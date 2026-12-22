# Branch 07 (`Tuning & diagnostics`) — Canonical Architecture & Parity Specification

**Status:** Canonical design & architecture spec for Branch `07` (`07-01`..`07-06`), `core/tuning.js`, and the standalone offline Dyno & Tuning Lab (`research/07-tuning/CINDER-07-tuning.html`).
**Runtime Stack:** HTML / JS / Node (zero external runtime dependencies; no Godot — `roadmap/project.json:726`).
**Grounding Baseline:** Build 02 v0.4.11 (`engine/cinder-engine.js`), Unified Research Model R2 (`research/05-01/model.js`), Catalog (`game/data/parts_database.json`, 295 parts), Fitment (`core/fitment.js`), Wear (`core/wear.js`), Parts Impact (`research/04-parts-impact/impact.js`), Racing Lab (`research/08-racing/race.js`), Build Schema (`schema/build.schema.json`).

---

## 1. Branch 07 Scope & Locked Owner Rules

### 1.1 Feature-to-Module Ownership Map

From `roadmap/project.json:302-360` (Branch `07`), `roadmap/project.json:625-659` (Phases `P1`/`P2`), `roadmap/project.json:835-999` (`depends`), and `roadmap/project.json:1005-1055` (`flow`: `02 → 07 → 06/05 → 08`):

| Feature | Title | Phase | Roadmap Dependencies (`depends`) | Canonical Code Ownership |
|---|---|---|---|---|
| `07-01` | ECU unlocks | `P1` | Feeds `07-02` (`L900-901`) | `core/tuning.js` *(new pure-JS contract, parallel to `core/fitment.js` & `core/wear.js`)*; `engine/cinder-engine.js:189-221`; `game/data/parts_database.json:7033-7301`; `research/07-tuning/` (ECU badge drawer) |
| `07-02` | Fuel and ignition maps | `P1` | Depends on `07-01` (`L900-901`), feeds `05-01` (`L880-883`) | `core/tuning.js`; `engine/cinder-engine.js:433-460,558-571`; `research/05-01/model.js:179-187,315-336`; `research/07-tuning/` (Guided Sliders + 4-Band Table) |
| `07-03` | Boost and launch | `P1` | Depends on `06-04` (`L835-838`), feeds `08-02` (`L920-923`) | `core/tuning.js`; `engine/cinder-engine.js:211-265`; `research/05-01/model.js:211-229`; `research/07-tuning/`; `research/08-racing/race.js:44-50,162,286-305` |
| `07-04` | Transmission tuning | `P1` | Depends on `03-03` (`L904-907`), feeds `08-02` (`L916-919`) | `core/tuning.js`; `research/07-tuning/` (Gearing Shift-Drop visualizer); `research/08-racing/race.js:32-47,62-71`; `game/data/parts_database.json:2385-2720` |
| `07-05` | Dyno and data logging | `P2` | Depends on `05-01` (`L896-899`), feeds `01-01` (`L996-999`) | `engine/cinder-engine.js:498-671`; `research/05-01/model.js:283-402`; `research/07-tuning/` (Dyno Sweep, Scanner, Pin/Overlay, CSV/JSON Export, `#build=` Handoff) |
| `07-06` | Tune protection | `P1` | Depends on `05-06` (`L892-895`), blocked on `D-P8` (`L776-782`) | `core/tuning.js` (precedence classifier + coach); `engine/cinder-engine.js:574-598`; `research/05-01/model.js:149-171,320-358`; `research/04-parts-impact/impact.js:170-217` |

### 1.2 Locked Owner Rules (Non-Negotiable)

| Rule | Locked Requirement | Source Citation |
|---|---|---|
| **Paid dyno session UX** | Player pays **once per dyno visit**; inside the session they get **unlimited pulls, unlimited tuning edits, and unlimited swaps of already-owned parts** until exiting. **Purchasing new parts requires leaving the dyno** and re-paying to re-enter. | `AGENTS.md:13`; `context/CINDER-Export/PRIOR_CONTEXT.md:14`; `docs/PROJECT-ROADMAP.md:72` |
| **Safe tuning / diagnostic-only wear** | Dyno is a **safe tuning space**: zero random failures, zero overload streak escalation, zero heat-soak penalty between pulls (dyno clears heat between pulls; blower housing starts at idle floor `31.7 °C` / `+21 °F` above ambient). Dyno runs on its own full nitrous bottle without draining the player's bottle. In standalone research benches (`07-tuning`, `05-01`, `08-racing`), durability/wear is **diagnostic-only** (`diagnosticOnly: true`, never mutating condition or deducting cash). When game durability is active, dyno cost is a flat `-1` point per visit regardless of pull count. | `AGENTS.md:7`; `core/wear.js:22-24,78-80,141`; `engine/cinder-durability.js:25-33,115`; `research/05-01/CINDER-05-decisions.md:12` (`05-D06`) |
| **Single shared physics calculation** | Dyno, tuning, and racing must evaluate the **same build through the same engine calculation**; torque and horsepower always trace to the exact same RPM sample (`hp = tq * rpm / 5252`). | `AGENTS.md:7`; `docs/PROJECT-ROADMAP.md:65`; `engine/cinder-engine.js:577`; `research/05-01/model.js:346` |
| **Zero silent power scaling** | Do **not** apply hidden power multipliers (the prior `+14%` `balance14` trial was removed in v0.4.4 and `05-D04` / `D-REWARD` remain deferred). Strength-only and incompatible/unused parts grant **0 free hp**. | `AGENTS.md:7`; `engine/cinder-engine.js:576`; `research/05-01/CINDER-05-decisions.md:10,16` |
| **Option 3 Hybrid R2 play path** | Keep R2 isolated inside `research/05-01/` (`AGENTS.md:7`); never silently promote R2 into production game code or silently mix R2 and Build 02 curves. Under Option 3 (Hybrid), `07-tuning` uses **Build 02 (`engine/cinder-engine.js`) as the authoritative full-catalog engine** (105 cars, 31 swaps, 295 parts, rotary/diesel/EV, 4-band maps, nitrous, boost-by-gear, driveline caps) and exposes an **explicit opt-in R2 Research Solver parity view** for the 12 mapped 4-stroke SI profiles (`research/05-01/model.js`), with every unsupported channel and calibration miss visibly flagged. | `AGENTS.md:7-9`; `research/05-01/CINDER-05-01-R2.md:112-133`; `research/05-01/README.md:33` |
| **Calibration misses stay visible** | Never hide or smooth over known misses (e.g., R2 modified cases 4, 5, 16; Build 02 misses in `docs/ROADMAP.md:22-26`). Display provisional/research labels and exact error deltas when overlays are enabled. | `AGENTS.md:9`; `research/05-01/CINDER-05-01-R2.md:112-135` |
| **Real units & cosmetic rank** | Internal mass flow (`g/s` / `kg/s`), standardized `SCFM` display (`20 °C`, `101.325 kPa`), `rpm`, `hp`, `lb-ft`, `psi` gauge, `°C`, `λ`, `°` timing, `%` duty. Performance rank (`PR`) is cosmetic only and never gates tuning or parts. | `AGENTS.md:13`; `research/05-01/CINDER-05-decisions.md:9` (`05-D03`); `roadmap/project.json:737` (`D-P3`) |

---

## 2. Canonical ECU Tier & Hardware Intersection Matrix (`07-01`)

### 2.1 Catalog ECU Tiers (`game/data/parts_database.json:7033-7301`)

All 5 aftermarket ECUs exclude electric cars (`fit.not_groups: ["ev"]`). Stock (T0) represents no aftermarket ECU installed.

| Tier | Catalog ID | Catalog Name | Price | `max_rpm_unlock` | Cumulative Unlocks |
|---|---|---|---|---:|---:|
| **T0** | *(none)* | Stock Factory ECU | $0 | `e.red` (stock) | **0** |
| **T1** | `ecu_stock_ecu_reflash` (`L7033`) | Piggyback Tuner | $950 | `7100` | **3** |
| **T2** | `ecu_tuned_stock_ecu` (`L7094`) | ECU Unlock / Reflash | $1,650 | `7700` | **5** |
| **T3** | `ecu_plug_in_standalone_ecu` (`L7157`) | Tuned ECU | $2,350 | `8300` | **10** |
| **T4** | `ecu_full_standalone_ecu` (`L7225`) | Cinder Core-X Standalone ECU | $3,050 | `8900` | **14** |
| **T5** | `ecu_pro_mod_multi_map_ecu` (`L7301`) | Cinder Apex-Pro Race ECU | $3,750 | `9500` | **17** |

> **Redline ceiling rule (`engine/cinder-engine.js:146-147`):**
> `red = Math.round(Math.min(Math.max(e.red, ecuMax), e.red + revUp) + revDown)` where `ecuMax = unlocks.has('rev_limit') ? ecu.stats.max_rpm_unlock : e.red`. A lower-tier ECU never *reduces* a high-revving engine's stock redline (e.g., F20C 9,000 rpm stays 9,000 rpm on T1–T4), and valvetrain/rotating upgrades (`revUp`) are capped by `ecuMax` until the ECU tier supports them.

### 2.2 Complete 17-Key ECU × Hardware Intersection Matrix

Columns `T0`–`T5` show ECU permission (`✓` unlocked, `—` locked). **Effective availability = `ECU Unlocked` AND `Hardware Prerequisite Met`** (except where noted for mechanical boost controllers).

| # | Unlock Key (`parts_database.json`) | UI Tab (`sim_lab/data.json`) | T0 | T1 | T2 | T3 | T4 | T5 | Hardware Prerequisites | Lock Fallback Behavior | User-Facing Lock Reason Text |
|---:|---|---|:--:|:--:|:--:|:--:|:--:|:--:|---|---|---|
| 1 | `fuel_table` | Fuel | — | ✓ | ✓ | ✓ | ✓ | ✓ | Combustion engine (`!ev`, `!diesel` for λ map editing) | `lambda = 0`, `fuelMap = [0,0,0,0]`, `map = 'base'` (factory stock λ: `0.78` turbo / `0.80` blower / `0.88` NA) | `"Requires T1 Piggyback Tuner or higher to edit fuel targets."` *(Diesel: `"Diesel fuel curves are fixed in this version."`)* |
| 2 | `spark_table` | Spark | — | ✓ | ✓ | ✓ | ✓ | ✓ | Spark-ignition engine (`!ev`, `!diesel`) | `timing = 0`, `sparkMap = [0,0,0,0]`; uses `tauF` (`min(-4°, kStock - 2°)`) minus `2°` kit reserve if kitted/higher CR | `"Requires T1 Piggyback Tuner or higher to edit ignition timing."` *(Diesel: `"Diesel engines have no spark ignition."`)* |
| 3 | `rev_limit` | Basic | — | ✓ | ✓ | ✓ | ✓ | ✓ | Valvetrain/rotating `redline_delta_rpm` to raise above stock; any ICE to lower shift/rev target below stock | `red` stays `e.red + revDown`; `rev_limit_rpm` clamped to `e.red`; `shift_rpm` stays auto | `"Requires T1 Piggyback Tuner or higher to raise rev limit (up to ECU max RPM)."` |
| 4 | `boost_target` | Boost | — | — | ✓ | ✓ | ✓ | ✓ | Turbocharged (`m === 'turbo'`). *(Blower boost is mechanical via pulleys, not ECU target.)* **Exception:** Mechanical `boost_controller` on T0/T1 allows `[spring, spring + boost_psi_adjust_range]` if controller's `requires_ecu_tier <= ecu_tier` | Clamped to `[spring, hw]` where `spring = kitted ? 7 : e.boost`; without MBC/EBC locked strictly to `spring` | `"Requires T2 ECU Unlock / Reflash (or a Manual Boost Controller up to +6 psi) on a turbo engine."` *(NA/Blower: `"Boost target applies to turbocharged builds only; adjust supercharger pulleys instead."`)* |
| 5 | `launch_control` | Launch | — | — | ✓ | ✓ | ✓ | ✓ | Combustion engine (`!ev`) | `launch_rpm` locked to chassis `autoLaunch` (`clamp(round(0.5*red) + converterBonus, minLaunch, maxLaunch)`) | `"Requires T2 ECU Unlock / Reflash or higher to set single-step launch RPM."` |
| 6 | `ecu_protection` | Basic | — | — | — | ✓ | ✓ | ✓ | Combustion engine (`!ev`) | `protect = true` (Protected mode enforced; knock retard, fuel trim, thermal trim, overboost cut stay active) | `"Requires T3 Tuned ECU or higher to disable safety protections (Override mode)."` |
| 7 | `boost_ramps` | Boost | — | — | — | ✓ | ✓ | ✓ | Turbocharged (`m === 'turbo'`) | `boostMap = [100, 100, 100, 100]` (flat 100% target across all gears) | `"Requires T3 Tuned ECU or higher on a turbo build for boost-by-gear."` |
| 8 | `two_step` | Launch | — | — | — | ✓ | ✓ | ✓ | Combustion engine (`!ev`). *(Note: `ignition_2_step_launch_box` T3 hardware can also be evaluated as an alternate hardware unlock — see §2.3)* | `two_step_rpm` disabled (`null`); staging falls back to single-step `launch_rpm` without boost-building ignition cut | `"Requires T3 Tuned ECU or higher for 2-step launch limiter."` |
| 9 | `flat_shift` | Launch | — | — | — | ✓ | ✓ | ✓ | Manual transmission (`transType === 'manual'`) | `flat_shift = false`; throttle lifts during shifts (`load = 0`, turbo loses shaft energy on shift) | `"Requires T3 Tuned ECU or higher with a manual transmission."` |
| 10 | `traction_control` | Launch | — | — | — | ✓ | ✓ | ✓ | Any drivetrain (`RWD`/`FWD`/`AWD`); active in Race sim (`08-01`/`08-02`) | `traction_control = false`; excess wheel torque causes unmitigated wheelspin | `"Requires T3 Tuned ECU or higher to enable launch/run traction control."` |
| 11 | `transbrake` | Trans | — | — | — | — | ✓ | ✓ | `drivetrain_pro_auto_transbrake` (`parts_database.json:2515`, `sets_trans: "auto"`) | `transbrake = false`; automatic launches via footbrake/converter stall only | `"Requires T4 Cinder Core-X Standalone ECU and a Transbrake Automatic transmission."` |
| 12 | `nitrous_ramps` | Nitrous | — | — | — | — | ✓ | ✓ | `nitrous_system` **AND** `nitrous_controller` (`nitrous_progressive_controller` `L13495` or `nitrous_multi_stage_controller` `L13550`) | Progressive ramp ignored; falls back to discrete `nit.stage_hp` step activation (`engine/cinder-engine.js:469-473`) | `"Requires T4 Cinder Core-X Standalone ECU plus a Nitrous Kit and Nitrous Controller."` |
| 13 | `anti_lag` | Boost | — | — | — | — | ✓ | ✓ | Turbocharged (`m === 'turbo'`) | `anti_lag = false`; turbo starts from normal staging shaft energy | `"Requires T4 Cinder Core-X Standalone ECU on a turbocharged build."` |
| 14 | `flex_fuel` | Fuel | — | — | — | — | ✓ | ✓ | Ethanol `fuel_type_kit` (`E30`, `E50`, `E85`, `E98`) | Dynamic blend slider (`ethanol_pct`) locked; fuel properties stay fixed to the installed `fuel_type_kit` preset | `"Requires T4 Cinder Core-X Standalone ECU and an ethanol fuel kit for custom flex-fuel blending."` |
| 15 | `gear_timing` | Spark | — | — | — | — | — | ✓ | Spark-ignition engine (`!ev`, `!diesel`) with `>=2` forward gears | `gear_timing_deg = [0, 0, 0, 0]` (zero per-gear timing trim) | `"Requires T5 Cinder Apex-Pro Race ECU for per-gear ignition timing trim."` |
| 16 | `multi_stage_boost` | Boost | — | — | — | — | — | ✓ | Turbocharged (`m === 'turbo'`) + electronic/race boost control (`turbo_electronic_boost_controller` or `turbo_race_boost_controller` or standalone boost solenoid) | Time-based boost ramp stages disabled (`boost_ramp_stages = null`); falls back to gear-based `boostMap` | `"Requires T5 Cinder Apex-Pro Race ECU on a turbo build for time-based multi-stage boost."` |
| 17 | `data_logging` | Basic | — | — | — | — | — | ✓ | None (all ICE builds). *Note: In standalone research benches (`07-tuning`), diagnostic CSV/JSON export remains accessible with a badge noting T5 requirement for in-game career telemetry.* | In-game: high-rate channel log export & multi-channel overlay locked (summary peak card only) | `"Requires T5 Cinder Apex-Pro Race ECU for full telemetry data logging."` |

**Hardware-gated tuning controls outside ECU unlock keys:**
- **Supercharger Pulleys & Step-Up Gears (`06-06`):** `blower_pulley` (`+4%`..`+42%`, `parts_database.json:522,12182-18712`) and `crank_pulley` (`+5%`..`+15%`, `L467,12347-12402`) require `supercharger_kit`; `drive_ratio_gears` (`+5%`..`+20%`, `L577,12457-12567`) requires `centrifugal` supercharger. Swapping owned pulleys is allowed inside the dyno session.
- **Transmission & Final Drive (`07-04`):** Fixed aftermarket gear sets (`drivetrain_close_ratio_gear_set` `L2385`, `drivetrain_drag_gear_set_wide_first` `L2450`, `drivetrain_pro_auto_transbrake` `L2515`, `drivetrain_dual_clutch_upgrade` `L2571`) and `final_drive` (`4.10` `L2636`, `4.88` `L2682`) are hardware parts; no catalog gearbox currently carries an `adjustable_ratios` flag (see §6.3 Open Decisions).
- **Wastegate & BOV (`06-04`/`06-05`):** 5 wastegates (`L13713-13941`, `gate_flow_hp: 450..1600`, hard-requires `turbo`); 1 BOV (`turbo_atmospheric_race_blow_off` `L202`, hard-requires `turbo|centrifugal`).

### 2.3 Audited Discrepancies Across Catalog, Sim Lab, Engine, Schema & Racing

Every discrepancy below was verified directly in source and **must be reconciled in `core/tuning.js` (and follow-up engine/racing PRs)** without silent workarounds:

1. **10 of 17 ECU unlock keys are unread by `engine/cinder-engine.js`:**
   - `cinder-engine.js` only reads 7 keys: `rev_limit` (`L146`), `fuel_table` (`L205,208`), `spark_table` (`L206`), `ecu_protection` (`L207,574`), `boost_ramps` (`L207,226`), `boost_target` (`L214`), `nitrous_ramps` (`L469`).
   - **Unread (10 keys):** `launch_control`, `two_step`, `flat_shift`, `traction_control`, `transbrake`, `anti_lag`, `flex_fuel`, `gear_timing`, `multi_stage_boost`, `data_logging`.
   - **Canonical split:** Engine-level keys (`gear_timing`, `multi_stage_boost`, `flex_fuel`, `anti_lag`) belong in `core/tuning.js` + `engine/cinder-engine.js`; launch/shift/chassis keys (`launch_control`, `two_step`, `flat_shift`, `traction_control`, `transbrake`) belong in `core/tuning.js` + `research/08-racing/race.js`; `data_logging` is gated at the UI/telemetry export layer.
2. **11 of 17 ECU unlock keys are unmapped in `game/web/sim_lab/data.json` (`tune_feature`):**
   - `features` lists all 17 keys, but `tune_feature` (`sim_lab/data.json:1`) only maps 8 legacy keys (`afr_wot`, `timing_offset_deg`, `shift_rpm`, `boost_psi`, `launch_rpm`, `protect`, `fuel_trim`, `timing_map`) to 6 unlocks (`fuel_table`, `spark_table`, `rev_limit`, `boost_target`, `launch_control`, `ecu_protection`). `Sim.Build._gate()` (`game/web/sim_lab/engine.js:48-50`) cannot gate the other 11 keys.
3. **Overboost cut inversion bug in `engine/cinder-engine.js:574`:**
   - `normalizeTune` (`L207`) locks `protect = true` when `!U.has('ecu_protection')` (T0–T2). Yet `point()` (`L574`) computes `guardBoost = g.unlocks.has('ecu_protection') && safety && z.psi > z.req + 2 && m === 'turbo' ? .9 : 1`. Consequently, **overboost protection is OFF on Stock/T1/T2 ECUs and only turns ON at T3+**. Fix in `core/tuning.js` / engine: `guardBoost` should check `safety` alone (since `safety` is already locked `true` below T3).
4. **Boost controller `requires_ecu_tier` bypassed in `engine/cinder-engine.js:211-219`:**
   - `parts_database.json` sets `requires_ecu_tier: 0` on `turbo_manual_boost_controller` (`L13996`), `2` on `turbo_electronic_boost_controller` (`L267`), and `3` on `turbo_race_boost_controller` (`L14051`). `core/fitment.js:187,298` emits a soft `ECU_TIER_TOO_LOW` warning unless `enforceEcuTier: true`, while `cinder-engine.js:212` grants full `bc.stats.boost_psi_adjust_range` (`+12` / `+20 psi`) even on a Stock T0 ECU. `core/tuning.js` must enforce `bc.requires_ecu_tier <= ecuTier` before granting electronic/race boost controller range.
   - Additionally, `cinder-engine.js:232-233` ignores `spool_pct` on boost controllers (`-2%`, `-5%`, `-7%`).
5. **`tune.map` only checks `fuel_table` (`engine/cinder-engine.js:208`):**
   - `if (o.map !== 'base' && !U.has('fuel_table'))` does not check `U.has('spark_table')`, even though `'street'`/`'competition'`/`'manual'` alter spark timing (`L447-449`). `core/tuning.js` must require `fuel_table && spark_table` for non-`base` preset maps (or gate fuel/spark independently).
6. **Hardware parts bypassing ECU unlocks:**
   - `fuel_e85_flex_fuel_kit` (`parts_database.json:1504`) alters fuel chemistry in `cinder-engine.js:125-131` with T0 ECU (no `flex_fuel` unlock). Spec resolution: fixed fuel kits (`E30`/`E50`/`E85`/`E98`/race gas/methanol) work as fixed fuel blends; `flex_fuel` (T4) unlocks the continuous ethanol blend slider (`0–85%` / automatic trim).
   - `ignition_2_step_launch_box` (`parts_database.json:15942`) provides `launch_pct: 3` only and does not unlock `two_step`. Decide whether this hardware grants `two_step` on T0–T2 ECUs (flagged in §6.3).
   - `nitrous_multi_stage_controller` (`parts_database.json:13550`) defines `timing_retard_auto: 1` and `stage_rpm_window: 1`, neither read by `cinder-engine.js:463-496` (only `sim_lab/engine.js:206` reads `timing_retard_auto`).
7. **Racing Lab bypasses ECU locks and `tune` completely (`research/08-racing/race.js`):**
   - `race.js:12-27` (`validate`) ignores `c.tune`; `ImpactLab.prepare()` (`research/04-parts-impact/impact.js:121`) hardcodes `map: 'competition'`; `race.js:46-48,162` lets Stock T0 cars set arbitrary `launch` (2-step) and `shiftAt` RPMs.
8. **Schema & field-name drift (`schema/build.schema.json` vs `cinder-engine.js` vs `sim_lab/engine.js`):**
   - `build.schema.json:74-88` sets `additionalProperties: false` on `tune` with legacy Build 01 names (`afr_wot`, `timing_offset_deg`, `fuel_trim` as scalar, `timing_map` as enum `'safe'|'street'|'competition'|'race'|'custom'`), whereas `cinder-engine.js:190` expects `{ boost, lambda, timing, fuelMap[4], sparkMap[4], boostMap[4], gear, protect, nitrous_on, nitrous_rpm, nitrous_off, map: 'base'|'street'|'competition'|'manual' }`, and `sim_lab/engine.js:187` expects 8-cell arrays for `fuel_trim`/`timing_map`.
9. **ECU tier count & naming mismatch (`roadmap/project.json:309` vs `parts_database.json:7033-7301`):**
   - Roadmap prose lists 7 tiers ("Factory, reflash, piggyback, tuned factory, standalone, full standalone and race ECU"); catalog has Stock (T0) + 5 aftermarket ECUs (T1–T5) = 6 tiers, with `ecu_stock_ecu_reflash` named `"Piggyback Tuner"` (T1), `ecu_tuned_stock_ecu` named `"ECU Unlock / Reflash"` (T2), and `ecu_plug_in_standalone_ecu` named `"Tuned ECU"` (T3). Legacy `stats.hp_pct` (2–5) and `stats.tuning_headroom` (0–5) are ignored by `cinder-engine.js` (correct per zero-free-power rule).

---

## 3. Build 02 vs R2 (`research/05-01/model.js`) Tuning Parity Map (`07-02`..`07-06`)

Under **Option 3 (Hybrid)**, `core/tuning.js` translates one canonical tune object into either the **Build 02** (`engine/cinder-engine.js`) input or the **R2** (`research/05-01/model.js`) config when the active build matches one of R2's 12 mapped 4-stroke SI profiles (`model.js:35-48`). Both paths share the exact same RPM grid (`100 rpm` steady sweep, `<=20 ms` timed ramp) and `hp = tq * rpm / 5252` invariant (`cinder-engine.js:577`, `model.js:346`).

| Tuning Channel | Build 02 (`engine/cinder-engine.js`) | R2 (`research/05-01/model.js`) | Conversion / Parity Rule | Option 3 Hybrid Fallback |
|---|---|---|---|---|
| **Fuel mixture (`lambda`)** | Offset `t.lambda` + 4-band `t.fuelMap[0..3]` in `0.01 λ` steps around `lamBest` (`0.88` gas, `0.84` meth, `0.8545` E85, `1.38` diesel), clamped `[0.66, 1.15]` gas (`L559-564`). Preset `map`: `'base'|'street'|'competition'|'manual'`. | Flat scalar `c.lambda` (absolute λ, default `0.88` NA / `0.83` boosted, UI `0.70–1.10`, `L92,182`). No 4-band RPM fuel table. | Guided slider: `r2.lambda = clamp(lamBest + t.lambda * 0.01, 0.70, 1.10)`. | **4-band `fuelMap` & `base/street/comp` auto-curves → Build 02.** R2 runs flat `lambda` and flags `"4-band fuel trim ignored in R2 view"`. |
| **Ignition (`timing` / `phase`)** | Degrees relative to stock `tauF` via `t.timing` + 4-band `t.sparkMap[0..3]` (`L447-449`), evaluated against MBT (`sparkEff`, `L53`) and knock line `kNow` (`L446`). | Absolute 50% burn angle `c.phase` (CA50 in `° ATDC`, default `9°`, UI `1–30°`, `L92,320`). More advanced spark = *lower* CA50 (`phase = 9 - timingOffset`). No 4-band table. | Guided slider: `r2.phase = clamp(9 - t.timing, 1, 30)` (inverted sign!). | **4-band `sparkMap` & `gear_timing` → Build 02.** R2 uses scalar CA50 `phase` and flags `"4-band spark table ignored in R2 view"`. |
| **Boost target (`boost` / `target`)** | `t.boost` (psi gauge, `L211-219`), clamped by turbo `boost_psi_max` or factory `e.boostMax` (`L229,236-240`). Factory taper hardcoded at `15%` above 75% redline (`L109,240`). | `c.target` (psi gauge, `0–44`) + editable `c.taper` (psi drop over final 25% RPM, `0–12`, `L92,211`) + editable `c.housing` (turbine A/R `0.55–1.25`, `L229`). | Direct 1:1 psi mapping for `target`; `taper` defaults to preset factory taper when stock turbo, `0` on aftermarket kit (`L96`). | **Wastegate overshoot (`gate_flow_hp` / `creepPsi`) & non-mapped turbos → Build 02.** R2 assumes ideal unlimited wastegate bypass (`CINDER-05-01-R2.md:62`). |
| **Boost by gear (`boostMap`)** | 4-element `t.boostMap[0..3]` (`%` of `t.boost` for gears 1–4, gated by `boost_ramps`, `L207,226`). | **Not supported** (`model.js` has no `gear` input). | Active gear multiplier `t.boost * boostMap[min(gear,4)-1]/100` can be passed as static `r2.target` for single-gear dyno preview. | **Multi-gear `boostMap` & `multi_stage_boost` → Build 02.** |
| **Rev limit (`revLimit`)** | Hardware + ECU ceiling `g.red` (`L144-147`); `sweep` accepts `o.rpm <= g.red` (`L612`). | Editable `c.red` (`1000–12000` model, `5000–9800` UI, `L97,285`). No ECU tier cap. | Pass `r2.red = Math.min(g.red, tune.rev_limit_rpm ?? g.red)` so R2 respects ECU/valvetrain ceiling. | **ECU `max_rpm_unlock` gating → `core/tuning.js` + Build 02.** |
| **Protection (`protect` / `protection`)** | Boolean `t.protect` (`L190,207`): toggles knock retard (`L451`), lean knock penalty (`L446`), unprotected knock loss `2.2%/deg` vs `0.8%/deg` (`L455`), thermal trim (`L575`), overboost cut (`L574`), and lean stress spike (`L579`). | Boolean `c.protection` (`L92,320`): toggles knock retard (`retard = c.protection ? risk : 0`), unprotected work loss `1 - exp(-0.022 * risk)` rejected to coolant (`L325`), and `knockUse = risk/3` (`L166`). | Direct 1:1 boolean (`r2.protection = t.protect`). | **Strength-cap Protected mode (backing off rev/nitrous/boost/throttle) & overboost cut → Build 02 (`impact.js:170-217`).** R2 follows `05-D05` (allow overload with warnings + exposure). |
| **Fuel chemistry (`fuel`)** | 8 catalog `fuel_type_kit` blends (`E30`, `E50`, `E85`, `E98`, `100`, `110`, `116`, `Methanol`) + `diesel` + `methanol_system` water-meth (`L125-131,372-373`). | 3 fuels only: `gas` (93 AKI), `e50` (99), `e85` (105) (`L8`). No `E30`, `E98`, race gas, pure methanol, water-meth, or diesel. | Map `stock → gas`, `fuel_e50_blend → e50`, `fuel_e85_flex_fuel_kit → e85`. | **E30, E98, 100/110/116 race gas, Methanol, Water-Meth, Diesel → Build 02.** |
| **Blower pulley (`pulley` / `crankPulley`)** | `g.driveMult` = product of `blower_pulley`, `crank_pulley`, and centrifugal `drive_ratio_gears` `drive_mult` (`L165`). | `c.pulley` (`0,4,8,12,16,28,42` %) × `c.crankPulley` (`0,5,10,15` %) multiplying `c.ratio` (`L205`). No centrifugal `drive_ratio_gears` slot. | `r2.pulley = (bp.drive_mult - 1) * 100`; `r2.crankPulley = (cp.drive_mult - 1) * 100`. | **Centrifugal step-up gears & drag blowers (`14-71`) → Build 02.** |
| **Nitrous (`nitrous`)** | Full support: `nitrous_on`, `nitrous_rpm`, `nitrous_off`, wet/dry fuel demand, multi-stage `stage_hp`, progressive controller `ramp_seconds`/`ramp_start_pct`, bottle depletion & heater fade (`L463-496`). | **Not supported** (`CINDER-05-01-R2.md:122,135`: Test 8 wet shot is unmapped). | None. | **All nitrous configurations → Build 02** (R2 badge disabled with tooltip `"Nitrous not yet modeled in R2"`). |
| **Cam / Head / Advance** | 7 cam tiers (`0..5`, `boost`), 6 head tiers (`L31-35`). No cam phasing (`advance`) slider. | 9 cam profiles (`base, truck, street, sport, race, boost, na, nitrous, roller`, `L51-61`) + `c.advance` (`-10..+10°`), `c.head` (`70–135%`), `c.length` (`180–540 mm`). | Map catalog cam ID via `profiles[k][8]` (`model.js:53-60`). | **Cam advance (`-10..+10°`) is R2-exclusive** (marked `R2 Preview` in UI); standard catalog cams map cleanly to both. |
| **Load / Part-Throttle** | `o.load` (`0–100%`, `L500`) scales raw air and turbo/blower bypass (`L244,348`). | `c.load` (`30–100%` UI, `>0` model, `L97,215-217`) opens wastegate linearly / PD bypass quadratically. | Direct 1:1 `%` mapping for steady load tests. | Supported in both (useful for part-throttle dyno verification). |
| **Powertrain Coverage** | All 105 cars + 31 swaps, including **Rotary**, **Diesel**, and **EV**. | 12 4-stroke SI presets only (`lt1, lt4, jz, n54, b58, coyote, f20, ls7, ls, lsa, ej, rb`). | Exact preset ID match only. | **Any unmapped car/swap, Rotary, Diesel, or EV → Build 02 automatically.** |

---

## 4. Canonical Tune Payload & Cross-Bench `#build=` Handoff Contract (`07-05`)

### 4.1 Current `#build=` Format & Backward-Compatible Extension

Currently:
- `research/04-parts-impact/app.js:85` serializes:
  `../08-racing/CINDER-08-racing.html#build=${encodeURIComponent(JSON.stringify(c))}`
  where `c = { car, engine, parts, mode, boost, nos?, sets?, combos? }` (`impact.js:330`).
- `research/08-racing/app.js:967-976` parses `JSON.parse(decodeURIComponent(location.hash.slice(7)))`, calls `R.validate(imported)` (`race.js:12-27`), and strips any `p.bench` parts with a visible warning.

**Backward-Compatible Extended `#build=` Contract (`v1.1`):**
Keep all existing top-level keys untouched and add an **optional** `tune` object (plus optional `v: 1`). Old links without `tune` continue to load cleanly with default ECU-gated values; old consumers that ignore `tune` do not break.

```json
{
  "v": 1,
  "car": "toyota_supra_turbo_a80_1993",
  "engine": null,
  "parts": ["turbo_kt_45_big_single", "ecu_full_standalone_ecu", "fuel_e85_flex_fuel_kit"],
  "mode": "protected",
  "boost": 25,
  "nos": 3000,
  "sets": true,
  "combos": true,
  "tune": {
    "map": "manual",
    "protect": true,
    "boost_psi": 25.0,
    "boost_map_pct": [85, 95, 100, 100],
    "lambda_offset": -0.02,
    "fuel_map": [0, -1, -2, -2],
    "timing_deg": 1.5,
    "spark_map": [0, 0, -1, -1],
    "gear_timing_deg": [0, 0, 0, 0],
    "rev_limit_rpm": 7800,
    "shift_rpm": 7400,
    "launch_rpm": 4200,
    "two_step_rpm": 4500,
    "flat_shift": true,
    "traction_control": false,
    "transbrake": false,
    "anti_lag": false,
    "ethanol_pct": 85,
    "nitrous_on": false,
    "nitrous_rpm": 3500,
    "nitrous_off": 7600,
    "gear": 3
  }
}
```

**Canonical Field Rules & Bounds (enforced by `core/tuning.js`):**

| Field | Type & Bounds | Default | Maps to `cinder-engine.js` | Maps to `schema/build.schema.json` |
|---|---|---|---|---|
| `map` | `'base' \| 'street' \| 'competition' \| 'manual'` | `'base'` *(or `'competition'` if imported from `04-parts-impact` with T1+ ECU)* | `tune.map` | Supersedes `tune.timing_map` enum |
| `protect` | `boolean` | `true` *(locked `true` if `!ecu_protection`)* | `tune.protect` | `tune.protect` |
| `boost_psi` | `number \| null`, `[0, 60]` | `c.boost ?? spring` *(mirrored to top-level `boost` for legacy `04`/`08`)* | `tune.boost` | `boost.target_psi` |
| `boost_map_pct` | `number[4]`, each `[20, 100]` | `[100, 100, 100, 100]` | `tune.boostMap` | Replaces `boost.ramp_by_gear` |
| `lambda_offset` | `number`, `[-0.15, +0.15]` (in λ) | `0` | `tune.lambda = lambda_offset * 100` *(0.01 λ units!)* | Replaces `tune.afr_wot` (lambda-internal per `07-02`) |
| `fuel_map` | `number[4]`, each `[-15, +15]` (`0.01 λ` per unit, 4 RPM bands) | `[0, 0, 0, 0]` | `tune.fuelMap` | Replaces scalar `tune.fuel_trim` |
| `timing_deg` | `number`, `[-15, +15]` (° vs stock `tauF`) | `0` | `tune.timing` | `tune.timing_offset_deg` |
| `spark_map` | `number[4]`, each `[-15, +15]` (° across 4 RPM bands) | `[0, 0, 0, 0]` | `tune.sparkMap` | Replaces `tune.timing_map` |
| `gear_timing_deg` | `number[4]`, each `[-10, +5]` (° trim gears 1–4) | `[0, 0, 0, 0]` | *(new: `gear_timing` T5)* | New optional field |
| `rev_limit_rpm` | `integer \| null`, `[2000, 15500]` | `null` (`g.red`) | `sweep({ rpm: min(rev_limit_rpm, g.red) })` | New optional field |
| `shift_rpm` | `integer \| null`, `[1500, 15500]` | `null` (`autoShift`) | Consumed by `08-racing` (`shiftAt`) | `tune.shift_rpm` |
| `launch_rpm` | `integer \| null`, `[1200, 12000]` | `null` (`autoLaunch`) | Consumed by `08-racing` (`launch`) | `tune.launch_rpm` |
| `two_step_rpm` | `integer \| null`, `[1500, 12000]` | `null` | Consumed by `08-racing` (`twoStepRpm`) | `tune.two_step_rpm` |
| `flat_shift` | `boolean` | `false` | Consumed by `08-racing` (hold load on shift) | `boost.flat_shift` |
| `traction_control` | `boolean` | `false` | Consumed by `08-racing` (slip cap) | `tune.traction_control` |
| `transbrake` | `boolean` | `false` | Consumed by `08-racing` (auto staging hold) | `tune.transbrake` |
| `anti_lag` | `boolean` | `false` | Consumed by `08-racing` (staging turbo preload) | `tune.anti_lag` |
| `ethanol_pct` | `number \| null`, `[0, 98]` | `null` (use fitted `fuel_type_kit`) | *(new: `flex_fuel` T4)* | Refines `tune.fuel_type` |
| `nitrous_on` | `boolean` | `false` | `tune.nitrous_on` | `nos.armed` |
| `nitrous_rpm` | `integer`, `[1500, 15000]` | `3000` *(mirrored to top-level `nos`)* | `tune.nitrous_rpm` | New optional field |
| `nitrous_off` | `integer`, `[nitrous_rpm, 20000]` | `99999` | `tune.nitrous_off` | New optional field |
| `gear` | `integer`, `[1, 8]` | `3` (dyno pull gear) | `tune.gear` | Dyno-local (ignored in race) |

**Cross-Bench Security & Hygiene Rules:**
1. **IDs & tune scalars only:** Never serialize part objects, cached HP/TQ, player cash, inventory, part `cond`/wear points, local saves, account identifiers, or phone pairing tokens into `#build=`.
2. **Always re-validate on import:** Every bench runs `fitment` + `core/tuning.js` `normalizeTune()` on the parsed `#build=` hash; locked fields revert to stock defaults with a visible banner listing locked keys and stripped bench-only parts (`p.bench === true`, matching `research/08-racing/app.js:970-975`).
3. **Sync top-level shims:** On export from `07-tuning`, mirror `tune.boost_psi → boost`, `tune.nitrous_rpm → nos`, and `tune.protect ? 'protected' : 'override' → mode` so `04-parts-impact` and `08-racing` remain 100% synchronized even before `08-racing` upgrades to full `tune` consumption.
4. **URL length budget:** Compact JSON without whitespace (`< 1,500` chars encoded) to stay safely under mobile browser hash limits.

### 4.2 Canonical Dyno Log CSV & JSON Export Schema

**CSV Columns (exact order, snake_case, RFC 4180 CRLF, 1 row per RPM sample):**

| # | Column | Unit | Precision | Build 02 (`engine/cinder-engine.js`) Source | R2 (`research/05-01/model.js`) Source |
|---:|---|---|---:|---|---|
| 1 | `rpm` | `rpm` | `0` | `r.n` | `r.n` |
| 2 | `crank_hp` | `hp` | `2` | `r.hp` | `r.hp` |
| 3 | `crank_tq_lbft` | `lb-ft` | `2` | `r.tq` | `r.tq` |
| 4 | `wheel_hp` | `whp` | `2` | `ImpactLab.delivery(r, hold, eff).wheelHp` *(or `r.hp * driveEff`)* | `r.hp * driveEff` *(drivetrain efficiency from car)* |
| 5 | `boost_psi` | `psi` (gauge) | `2` | `r.psi` | `r.psi` |
| 6 | `lambda_req` | `λ` | `3` | `r.lambda` | `b.c.lambda` |
| 7 | `lambda_deliv` | `λ` | `3` | `r.delivered` (`L604`) | `r.lambda` *(delivered λ, `L182`)* |
| 8 | `iat_c` | `°C` | `1` | `r.iat` | `r.iat` |
| 9 | `timing_adv_deg` | `°` | `2` | `r.advance` *(° vs stock `tauF`)* | `9 - r.ca50` *(equivalent advance vs 9° ref CA50)* |
| 10 | `knock_deg` | `°` | `2` | `r.knock` (`L451`) | `r.risk` (`L319`) |
| 11 | `retard_deg` | `°` | `2` | `r.retard` (`L451`) | `r.retard` (`L320`) |
| 12 | `inj_duty_pct` | `%` | `1` | `r.duty * 100` (`L568`) | `r.injDuty * 100` (`L361`) |
| 13 | `pump_duty_pct` | `%` | `1` | `r.pumpDuty * 100` (`L568`) | `r.pumpDuty * 100` (`L361`) |
| 14 | `exhaust_psi` | `psi` (gauge) | `2` | `r.exhaustPsi` (`L429,599`) | `(r.exhaustP - b.c.baro) * 0.1450377` *(kPa abs → psi gauge)* |
| 15 | `guards` | pipe-delimited string | — | `r.guard.join('\|')` (`L590-598`) | `r.guard.join('\|')` (`L349-358`) |

> **Unit consistency note:** `engine/cinder-engine.js` reports `exhaustPsi` in gauge `psi`, while R2 reports `exhaustP` in absolute `kPa` (`model.js:365`). The exporter **must** convert R2 `exhaustP` to gauge `psi` (`(exhaustP - baro) * 0.1450377`) so CSV columns never mix units.

**JSON Export Envelope (`CINDER-07-dyno-log.json`):**
```json
{
  "schema": "cinder.dyno.log/1.0",
  "engine_model": "build02-v0.4.11",
  "mode": "sweep",
  "timestamp": "2026-12-22T12:00:00.000Z",
  "build": { "...canonical #build= payload..." },
  "summary": {
    "peak_crank_hp": 742.4, "peak_hp_rpm": 6700,
    "peak_crank_tq_lbft": 612.8, "peak_tq_rpm": 5100,
    "peak_wheel_hp": 645.9, "peak_boost_psi": 24.8,
    "redline_rpm": 7800, "top_coach_priority": 1, "guards": ["Fuel trim", "Timing pulled"]
  },
  "units": { "rpm": "rpm", "crank_hp": "hp", "crank_tq_lbft": "lb-ft", "wheel_hp": "whp", "boost_psi": "psi_g", "lambda_req": "lambda", "lambda_deliv": "lambda", "iat_c": "C", "timing_adv_deg": "deg", "knock_deg": "deg", "retard_deg": "deg", "inj_duty_pct": "%", "pump_duty_pct": "%", "exhaust_psi": "psi_g" },
  "rows": [ { "rpm": 1000, "crank_hp": 0, "...": "..." } ]
}
```

---

## 5. Diagnostic Tune Coach & Protection Priority Table (`07-06`)

When multiple limits trigger on the same pull (or RPM sample), `core/tuning.js` classifies all active flags and surfaces the **highest-priority root cause first** so the player fixes upstream starvation/detonation before chasing secondary limits. Every diagnostic badge uses a **color-independent tag (`[CODE]` + icon + plain-English label)** (`roadmap/project.json:589`, `11-03`).

| Pri | Diagnostic Category | Tag Code | Build 02 Channel & Threshold | R2 Channel & Threshold | Protected vs Override Behavior | Plain-English Tune Coach Guidance |
|---:|---|---|---|---|---|---|
| **1** | **Fuel starvation / Lean delivery** | `[FUEL]` | `duty > 1.0` or `pumpDuty > 1.0` (`fuelRatio < 1`); guards: `'Fuel trim'` (Protected) / `'Lean delivery'` (Override) (`cinder-engine.js:568-591`) | `need > 0.90 * inj` (`'Injector limit'`) or `need > pump` (`'Pump limit'`), `fuelUse > 1.0` (`model.js:181,350-351`) | **Protected:** scales output by `fuelRatio`, prevents lean knock/stress spike. **Override:** adds lean knock penalty (`+20*(λ_deliv - λ_req)`) and `+14%` stress spike (`L440,579`). | *"Fuel delivery maxed out (`{inj}%` injector / `{pump}%` pump at `{rpm}` rpm; delivered λ `{deliv}` vs target `{req}`). Upgrade `{injectors/fuel pump}`, lower boost target, or switch off alcohol fuel."* |
| **2** | **Knock / Timing pulled** | `[KNOCK]` | `retard > 0.01°` (`'Timing pulled'`) or `knock > 0°` (`'Knock'`) (`cinder-engine.js:451,597`) | `retard > 0.1°` (`'Timing retard'`) or `!protection && risk > 0.1°` (`'Knock risk'`, `'Knock exposure'` at `risk > 3°`) (`model.js:166,320,352-353`) | **Protected:** ECU pulls timing by `excess` deg (`0.8%/deg` loss in B02; ~`1.05%/deg` in R2). **Override:** keeps advanced timing, loses `2.2%/deg` indicated work, adds `3.5%/deg` cylinder stress (B02) / coolant heat + wear exposure (R2). | *"Detonation limit hit at `{rpm}` rpm (`-{retard}°` pulled, IAT `{iat}°C`). Pull `{1–2}°` timing in that RPM band, richen mixture (`-0.02 λ`), upgrade intercooler/octane/E85, or reduce boost."* |
| **3** | **Boost cut / Wastegate overshoot** | `[BOOST]` | `z.psi > z.req + 2` (`'Boost cut'`, `guardBoost = 0.9`, `L574,597`); `z.gate > 0` (`L235`); `impact.js:183` `creepPsi > 0`; blower `z.req > boost_psi_max` (`'Blower pressure limit'`, `L594`) | `pd && bound === 'Bypass'` (`'Bypass open'`, `L355`); *(turbo wastegate creep unmodeled in R2 — see §3)* | **Protected:** cuts power 10% on overboost (`L574`) and `impact.js` backs boost down by `creepPsi` so internals stay safe. **Override:** runs full creeping pressure, increasing mechanical load & hazard. | *"Boost overshot target by `+{creep} psi` (peak `{psi}` vs `{req} psi`). Fit a higher-flow external wastegate (`gate_flow_hp`) or reduce boost target."* |
| **4** | **Airflow ceiling / Compressor choke** | `[FLOW]` | `ceiling === true` (`worstUse > 1.5`, `'Airflow ceiling'`, `L549,598`); `z.flowLimited` (`'Compressor flow limit'`, `L374,592`); `exhaust.residual > 0.025` (`'Exhaust backpressure'`, `L595`) | `bound` in `['Inlet choke','Flow envelope','Surge margin','Turbine energy']` (`L273-275,354`); `m >= crit * 0.999` (`'Valve choke'`, `L356`) | Physical ceiling in both modes (no ECU bypass). Compressor/path chokes mass flow; extra boost request only raises IAT and backpressure. | *"Airflow ceiling reached at `{rpm}` rpm (`{bottleneck}` at `{pct}%` capacity). Raising boost further adds heat, not power — upgrade `{intake/downpipe/exhaust/turbo}`."* |
| **5** | **Drive overspeed / Blower heat** | `[DRIVE]` | `z.shaft > 1.0` (`'Drive overspeed'`, `L593`); `s.blowerTemp > 100 °C` (`'Blower heat'`, `L650`) | `loads[5] > 1.0` (`'Induction unit'`: `driveUse > 1.0` or `1.04` turbo, or `tOut > 210 °C`, `L165,171`) | Drops compressor efficiency sharply (`-0.32 * excess²`), spikes IAT, accelerates aftermarket blower/turbo wear (`cinder-engine.js:358-369`). | *"Forced-induction unit overspeeding (`{shaft}%` of safe shaft RPM, outlet `{tOut}°C`). Step down blower/crank pulley overdrive, lower rev limit, or upgrade to a larger unit."* |
| **6** | **Heat trim / Ignition blowout** | `[HEAT]` | `heat.coolant > 106 °C` or `heat.oil > 126 °C` (`th < 1`, `'Heat trim'`, `L511,598`); `ign < 0.999` (`'Ignition limit'`, `L457,596`) | `loads[6] > 1.0` (`'Fluid heat'`: coolant `> 115 °C` or oil `> 135 °C`, `L164,171`) | **Protected:** trims output down to `0.55×` via `th`. **Override:** skips `th` trim (`L575`), risking overheat wear modifier (`×1.10` in race, `core/wear.js:27`). Spark blowout (`ign`) always reduces power until ignition upgraded. | *"Thermal/ignition limit active (`Coolant {cool}°C`, `Oil {oil}°C`, `IAT {iat}°C`). Upgrade radiator/intercooler/water-meth, cool between runs, or upgrade ignition coils for high cylinder load."* |
| **7** | **Driveline torque cap** | `[DRIVE-TQ]` | `r.tq > hold` (`impact.js:161,192-194`); weakest of `clutch`, `gearbox`, `diff`, `axle` (`stockTqCap * DRIVE_SPREAD`, `impact.js:24`) | *(Driveline modeled in `impact.js` / `race.js` wrapper above engine)* | **Protected:** caps delivered torque at weakest driveline component (`hold`). **Override:** only `clutch` slip stays physically capped (`impact.js:189`); gearbox/diff/axles take overload wear. | *"Engine makes `{engineTq} lb-ft`, exceeding `{component}` capacity (`{hold} lb-ft`). Upgrade `{component}` or trim midrange boost/torque in lower gears."* |
| **8** | **Bottom-end & valvetrain stress** | `[MECH]` | `max(stress[block,piston,rod,crank,cam,rotor].use) > 1.0` (`cinder-engine.js:580-588`; spaced by engine in `impact.js:15-22,149`) | `max(loads[0..4]) > 1.0`: `'Cylinder pressure'`, `'Piston speed'`, `'Rod load'`, `'Crank load'`, `'Valve control'` (`model.js:155-171`) | **Protected (`impact.js:200-217`):** steps back in order: 1) rev limit → 2) nitrous start RPM/off → 3) boost down to spring → 4) throttle/bypass load. **Override:** allows full power; accumulates diagnostic exposure (`R2`) or race failure hazard (`core/wear.js:78-80`). | *"`{weakestPart}` reached `{pct}%` load at `{rpm}` rpm (`{cause}`). Upgrade `{weakestPart}` to unlock `{heldHp} hp`, or lower `{boost/rev limit}` to stay in safe margin."* |

*Secondary operational flags (non-blocking info tags):* `[NOS-OFF]` (`'Nitrous inhibited'` / `'Bottle empty'`, `cinder-engine.js:591`), `[DRAG]` (`'Net drag'`, `model.js:358`), `[LOCKED]` (any ECU-locked key in `tune.locked`).

---

## 6. UX Blueprint for Standalone Offline `research/07-tuning/CINDER-07-tuning.html`

### 6.1 Visual System, Responsive Breakpoints & Accessibility

- **Self-contained offline HTML:** Built via `python3 build.py` embedding `core/fitment.js`, `core/tuning.js`, `engine/cinder-engine.js`, `research/04-parts-impact/impact.js`, `research/05-01/model.js` (optional R2 parity view), and catalog data — zero external network requests or CDN fonts.
- **Palette (aligned with `research/05-01` & `research/08-racing`):**
  - Asphalt canvas/surfaces: `#0b1218` (page), `#131a21` (cards), `#1b242d` (elevated inputs), `#2b3c4a` (hairlines).
  - Primary accent (HP / active control): Ember-orange `#ff703e` / `#ff8053`.
  - Secondary accent (Torque / optimal / unlocked): Mint `#70e6c3`.
  - Tertiary channels: Ice-cyan `#64d2ff` (boost / airflow), Amber `#edbd77` (warnings / partial / amber fitment), Coral-red `#ff4d4d` (hard lock / critical).
  - High-contrast text: `#f2f5f6` primary, `#a6b3be` secondary (all text ≥ WCAG AA `4.5:1`).
- **Color-independent diagnostics (`11-03`):** Every warning, lock, and chart series pairs color with a **shape/line pattern** (solid current vs `5,4` dashed pinned overlay) and a **monospaced tag code** (`[FUEL]`, `[KNOCK]`, `[LOCKED]`, `[R2]`, `[B02]`).
- **Touch & Breakpoints:**
  - Every button, tab, slider thumb, toggle, and table cell stepper has **`min-height: 44px; min-width: 44px`** touch target (`touch-action: manipulation`).
  - **`320px` (narrow portrait):** Single-column stacked layout; sticky compact top summary bar (Car + Peak HP/TQ + `Run Dyno` CTA); collapsible bottom-sheet/drawer for Tuning Controls & ECU Matrix; horizontal scroll wrappers for 4-band tables.
  - **`390px` (standard mobile portrait):** Full-width 220px-tall interactive Dyno Chart + Scrub Slider directly above Tune Coach card; 2-column metric tiles; tabbed drawer (`Controls` | `Scanner` | `Gearing` | `ECU`).
  - **`1280px` (desktop / landscape tablet):** 2-column split workspace — Left rail (`380px`, scrollable): Vehicle/Build summary, Engine Mode pill (`Build 02` / `R2 Parity`), Guided vs 4-Band Controls, ECU Capability Drawer; Right stage (`flex: 1`): Multi-channel Dyno Graph + Pin/Overlay bar, Live Cursor Scanner strip, Tune Coach card, Gearing Shift-Drop panel, and Handoff/Export footer.

### 6.2 Core Modules & Interactive Flows

1. **Dyno Session Header & Mode Switcher:**
   - Displays Car + Engine + Active Parts count + ECU Tier pill (`T0`–`T5`).
   - **Dyno Mode Pill:** `Steady Sweep` (instant 100 rpm equilibrium preview) vs `Timed Pull` (`E.ramp` with live animated trace, progress readout, and `Stop` abort that discards partial heat/wear).
   - **Physics Solver Badge:** `Build 02 v0.4.11 (Authoritative)` default; `R2 Research Parity` toggle enabled only when the build matches one of R2's 12 mapped 4-stroke SI profiles (with visible banner listing any Build 02–only features disabled in R2 view).
   - **Dyno Economy/Wear Note:** Non-intrusive badge `"Dyno Session · Unlimited pulls & owned swaps · Diagnostic wear only"`.
2. **Dyno Chart + Live Cursor Scanner + Pin / Overlay:**
   - **5 Chart Views:** `Power & Torque (hp / lb-ft)`, `Boost & Target (psi)`, `Fuel & Lambda (λ req/deliv + duty %)`, `Combustion & Heat (timing / knock / IAT °C)`, `Stress & Limits (% capacity with 100% threshold line)`.
   - **Pin / Overlay Baseline:** `Pin Run` snapshots the current curve (dashed overlay) and computes exact `Δ HP`, `Δ lb-ft`, and `Δ usable HP` at both peaks and the live cursor RPM.
   - **Live Cursor Scanner:** Direct pointer/touch scrub on the SVG/Canvas chart **plus** a dedicated `44px`-tall RPM range slider below the chart (prevents fat-finger occlusion on `320px`/`390px` phones). Updates a synced readout grid (`RPM`, `Crank HP`, `Wheel HP`, `Torque`, `Boost`, `λ Req/Deliv`, `IAT`, `Timing / Retard`, `Inj / Pump Duty`, `Exhaust psi`, `Active Guards`) from the exact same row object.
3. **Guided Sliders vs 4-Band Table Toggle (`07-02`, `07-03`):**
   - **Preset Map Selector:** `Base` | `Street` | `Competition` | `Manual` (auto-switches to `Manual` when user edits fuel/spark sliders or tables; locked to `Base` on T0 ECU).
   - **Guided Sliders (default on mobile):** Clean single sliders for Boost Target (`psi`), Mixture (`λ offset`, with real-time `AFR` helper text), Timing (`° vs stock`), Rev Limit (`rpm`), Launch/2-Step (`rpm`), Nitrous Window (`on/off` + `start–end rpm`), and Protection Toggle (`Protected` vs `Override` with explicit warning).
   - **4-Band Table Toggle (`Manual` / Advanced):** Reveals compact 4-column RPM-band matrix (`Low 25%` | `Mid 50%` | `High 75%` | `Top 100%`) for `fuelMap` (`±0.15 λ` in `0.01` steps), `sparkMap` (`±15°`), and `boostMap` (Gears `1`–`4`, `20–100%`), plus T5 `gear_timing_deg` (`G1–G4`). Every cell supports tap `-/+` steppers (`>=44px`) or direct numeric input.
   - **Locked Controls:** Never hidden silently—rendered in a muted locked state with a padlock icon, `[ECU T#]` or `[HW]` chip, and tap-to-read lock reason text from §2.2.
4. **ECU Capability Badge Drawer (`07-01`):**
   - Expandable panel displaying all **17** catalog unlock keys grouped by tab (`Fuel`, `Spark`, `Boost`, `Launch`, `Trans`, `Nitrous`, `Basic`).
   - Three color-independent states: `✓ ACTIVE`, `⚠ NEEDS HW` (ECU unlocked, missing turbo/nitrous/transbrake/manual), `🔒 ECU T#` (shows exact ECU tier name and price needed).
   - Quick "Swap Owned ECU / Pulley / Fuel Kit" selector (honoring dyno owned-part swap rule; clearly marks bench sandbox vs shop purchase boundary).
5. **Diagnostic Tune Coach Card (`07-06`):**
   - Evaluates the Priority 1–8 table (§5) across the pull and displays the **Top Bottleneck Card** (`Held back: +X hp`, tag `[CODE]`, exact RPM, measured channel values, plain-English fix) plus an expandable list of secondary active guards.
6. **Gearing Shift-Drop Visualizer (`07-04`):**
   - Reads installed transmission `gear_ratios` (or stock ratio table from `sim_lab/engine.js:245-248`) and `final_drive` (`3.73` stock / `4.10` / `4.88`).
   - Plots **RPM vs Road Speed (mph)** sawtooth curves across all forward gears alongside a shaded **Usable Powerband band** (`peakTqRpm`..`peakHpRpm`) and vertical `shift_rpm` + `redline` markers.
   - Displays a concise shift table (`1→2`, `2→3`, `3→4`, …) showing **Shift RPM → Post-Shift Landing RPM**, **RPM Drop**, **Trap Speed at Redline in Top Gear**, and whether the landing RPM stays inside the powerband.
7. **Cross-Bench Handoff & Telemetry Export Footer (`07-05`):**
   - **`Send to Racing Lab`** → opens `../08-racing/CINDER-08-racing.html#build=<encoded>` with canonical extended payload (§4.1).
   - **`Open in Parts Impact`** → opens `../04-parts-impact/CINDER-parts-impact.html#build=<encoded>`.
   - **`Copy Build Link`** (copies `#build=...` URL fragment to clipboard).
   - **`Export CSV`** (exact 15-column schema from §4.2) and **`Export JSON`** (envelope + rows).

---

### 6.3 Open Owner Decisions (Explicitly Separated from Decided Rules)

The items below are **NOT decided** and must remain configurable/clearly labeled as provisional until owner sign-off. Do **not** silently bake unapproved choices into production game logic:

| ID | Topic | Open Question / Options | Current Bench Behavior (`07-tuning`) |
|---|---|---|---|
| **`D-P8`** (`roadmap/project.json:776`) | **Damage severity & Override consequences** | When a player disables protection (`protect: false` / Override), should failures be persistent (towed + repair bill + collateral damage) or limited to wear/hazard warnings? | Diagnostic-only exposure/hazard readout; zero persistent damage or cash deduction. |
| **`D-WEAR` / D2 / D10** (`docs/ROADMAP.md:51,59`) | **Wear visibility on the dyno** | Should a worn clutch (`clutchCapOnDyno`) or worn aftermarket blower (`blowerWearOnDyno`) reduce dyno numbers with a footnote, or should dyno ignore wear completely? | Dyno defaults to unworn diagnostic baseline (`diagnosticOnly: true`). |
| **`07-Q1`** (`roadmap/project.json:346`) | **Live-throttle interactive dyno vs sweep-only** | Should the dyno include a live interactive throttle/hold cell (needed to feel BOV surge/release per `docs/BOOST-06-PROPOSAL-v01.md:20`), or ship sweep + timed ramp first? | `07-tuning` ships **Steady Sweep + Timed Ramp** (`E.sweep` / `E.ramp`) with a `load %` test slider; live throttle hold deferred until approved. |
| **`07-Q2`** (`roadmap/project.json:337`) | **Adjustable custom gear ratios (`07-04`)** | Which gearboxes (e.g., T4 `Drag Gear Set` / T5 `Transbrake Automatic`) allow per-gear ratio sliders vs fixed catalog ratios? Currently no catalog part carries an `adjustable_ratios` flag. | Visualizer displays fixed catalog ratios + `final_drive` swaps + `shift_rpm`; custom ratio sliders locked pending catalog metadata. |
| **`07-Q3`** | **Hardware vs ECU unlock precedence** | Should `ignition_2_step_launch_box` (`parts_database.json:15942`) unlock `two_step` without a T3 ECU, and should `drivetrain_pro_auto_transbrake` (`L2515`) require T4 `transbrake` ECU unlock to function? | Matrix (§2.2) enforces ECU + hardware intersection; flagged in UI tooltip until owner confirms hardware-only exceptions. |
| **`07-Q4`** (`docs/SIM_MATH_AUDIT.md:129`) | **Dyno visit fee & economy tuning** | Prototype Engine Studio used `$250/visit`; final cash fee awaits Phase 2 economy balance (`10-02`). | Displayed as informational session badge only in offline bench; no cash gate in `research/07-tuning/`. |
| **`05-D04` / `D-REWARD`** (`roadmap/project.json:815`) | **Global power scaling / reward curve** | Deferred; `+14%` trial remains removed (`engine/cinder-engine.js:576`). | Zero scaling applied. |
| **`07-Q5`** | **Canonical `schema/build.schema.json` v1.1 bump** | Updating `schema/build.schema.json` (`additionalProperties: false` on `tune`) to accept the 4-band arrays (`fuel_map`, `spark_map`, `boost_map_pct`) and `lambda_offset` / `gear_timing_deg` requires coordinated schema + validator update. | `#build=` URL handoff carries the extended `tune` object immediately (§4.1); `build.schema.json` remains read-only until schema migration PR. |
