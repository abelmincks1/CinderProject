# Branch 08-03 & Branch 12 — BeamNG-Inspired 2D Suspension, Tire-Sidewall & Track-Environment Physics Specification

**Status:** Canonical design & architecture spec for `08-03` (*Tires and suspension*), `core/suspension.js`, the standalone offline Suspension & Hook Lab (`research/08-suspension/CINDER-08-suspension.html`), and future Branch `12` (*Graphics & assets*) close-up launch camera cuts.
**Runtime Stack:** Pure HTML / JS / Node (zero external runtime dependencies; no Godot — `roadmap/project.json:D-P1`).
**Grounding Baseline:** `engine/cinder-engine.js` (Build 02 v0.4.11), `research/04-parts-impact/impact.js` (`ImpactLab`), `core/fitment.js`, `core/tuning.js`, `research/08-racing/race.js` (`RaceLab`), `game/data/parts_database.json` (295 parts), `game/data/car_database.json` (105 cars), `roadmap/project.json`, `AGENTS.md`.

---

## 1. Decoupled Two-Layer Physics Architecture

Per owner direction (`roadmap/project.json:08-03`) and locked single-source-of-truth rules (`AGENTS.md`), **engine/drivetrain math never duplicates or drifts**, while **chassis, suspension, tire-sidewall, and track physics run at 240 Hz** as a pure downstream mechanical rig.

```mermaid
flowchart LR
  subgraph LayerA["Layer A: Analytical Engine & Drivetrain (100 Hz / synced)"]
    E["CinderEngine.step()"] --> I["ImpactLab.delivery() + loads()"]
    I --> G["Gearbox × Final Drive × Eff"]
    G -- "T_axle(t) [N·m], gear, cut, shift" --> B
  end
  subgraph LayerB["Layer B: 240 Hz 2D Chassis, Suspension, Tire & Track Rig (core/suspension.js)"]
    B["Driven Wheel Hub + 480 Hz Sidewall Torsion"] --> T["Contact Patch Slip & Track μ(x) / z(x)"]
    T --> L["4-Link / Ladder-Bar Instant Center (AS%)"]
    L --> C["Sprung Body (x, z_cg, θ) + Unsprung Axles (z_uf, z_ur)"]
    C --> W["Wheelie-Bar Caster Contact & Bump Stops"]
  end
  B -- "ω_wheel(t) [rad/s], road speed v(t)" --> E
```

### 1.1 Layer A — Analytical Engine & Drivetrain (Unchanged Authority)

- **Modules:** `CinderEngine` (`engine/cinder-engine.js`), `ImpactLab` (`research/04-parts-impact/impact.js`), `RaceLab.setup()` (`research/08-racing/race.js:116-143`), `CinderTuning` (`core/tuning.js`).
- **Locked Invariants:**
  - Single shared physical calculation: every torque and HP value traces to the exact same RPM sample (`hp = tq * rpm / 5252`).
  - Zero duplicate HP formulas and **zero silent power scaling** (`AGENTS.md`).
  - Diagnostic-only wear (`diagnosticOnly: true`): `ImpactLab.loads()` records transient peak component use without mutating persistent part condition or deducting cash.
- **Exact Boundary Interface (Layer A ↔ Layer B):**
  - **Inputs to Layer A (from Layer B each `1/120 s` or `1/240 s` sync tick):**
    - `omega_wheel` (`rad/s`): driven wheel **hub** angular velocity (`wheelRpm = omega_wheel * 60 / (2π)`).
    - `v` (`m/s`): chassis longitudinal speed (for aerodynamic speed, shift logic, and clutch engagement check).
    - `throttle`, `clutch`, `nitrous`, `gear`, `shifting`, `dt`.
  - **Outputs from Layer A (to Layer B):**
    - `T_axle_Nm`: net torque delivered to the driven axle(s) after driveline cap (`ImpactLab.delivery(r, hold, efficiency)`), gearbox ratio `gears[gear]`, `finalDrive`, driveline efficiency (`0.87` RWD / `0.90` FWD / `0.82` AWD), and optional ECU `tractionControl` trim:
      $$T_{\text{axle}} = \text{cut} \;?\; 0 : \text{controlTorque}\!\big(\text{delivered.tq} \cdot r_{\text{gear}} \cdot r_{\text{final}} \cdot \eta_{\text{drive}}\big) \cdot 1.355818\;\text{[N·m]}$$
    - `I_reflected`: reflected crank + flywheel inertia (`cut || clutchSlip ? 0 : crankI * (r_total)^2` in `kg·m²` at the wheel hub).
    - `row` & `loadRow`: raw `CinderEngine` sample for telemetry parity (`crankHp`, `crankTq`, `psi`, `rpm`, `peakLoad`).
  - **Engine RPM Coupling:** While clutch is engaged (`!shifting && !freeClutch`), engine RPM tracks driven hub speed `omega_wheel * r_total * 60 / (2π)` clamped to `[e.start, redline]`, with the same launch slip floor as `race.js:354` when `gear === 1 && v < 8 m/s`.

### 1.2 Layer B — 240 Hz 2D Multi-Body Chassis, Suspension, Tire-Sidewall & Track Rig (`core/suspension.js`)

**Pure JS module** (UMD pattern matching `core/fitment.js` and `core/tuning.js`: zero DOM, zero file I/O, never mutates inputs, SI units internally).

- **Coordinate System & Sign Convention (matches `race.js`):**
  - `+x`: forward down the drag strip (`m`; `1 ft = 0.3048 m`, strip = `1320 ft = 402.336 m`).
  - `+z`: vertical upward from nominal flat track datum (`m`).
  - `+θ` (`pitchDeg > 0`): **nose-up / tail-down** (launch squat / wheelstand).
  - Wheelbase `L = a + b`, where front axle sits at `x_f = x + a`, rear axle at `x_r = x - b`, and static CG height is `h_cg`.

- **State Vector (11 Generalized Coordinates, integrated at `dt = 1/240 s = 4.1667 ms`):**

| State | Symbol | Unit | Description |
|---|---|---|--- |
| Longitudinal position & velocity | `x`, `vx` | `m`, `m/s` | Vehicle CG down-track position & ground speed |
| Sprung body heave & velocity | `z_s`, `vz_s` | `m`, `m/s` | Sprung mass vertical offset from static equilibrium |
| Sprung body pitch & rate | `theta`, `omega_p` | `rad`, `rad/s` | Pitch angle (`+` nose up) & angular velocity |
| Front unsprung axle heave & vel | `z_uf`, `vz_uf` | `m`, `m/s` | Front axle/wheel vertical center offset |
| Rear unsprung axle heave & vel | `z_ur`, `vz_ur` | `m`, `m/s` | Rear axle/wheel vertical center offset |
| Driven wheel hub spin & angle | `omega_hub`, `phi_hub` | `rad/s`, `rad` | Driven rim/hub rotation (AWD tracks front + rear hubs separately) |
| Tire sidewall torsional twist | `theta_sw`, `dtheta_sw` | `rad`, `rad/s` | Rim-to-contact-patch angular windup (`wrinkleDeg = theta_sw * 180/π`) |
| Axle/driveline torsional windup | `theta_ax`, `dtheta_ax` | `rad`, `rad/s` | Half-shaft/housing elastic twist (feeds wheel-hop resonance) |
| Driven tire tread temperature | `tireTemp` | `°C` | Thermal grip state (`race.js:tireGripFactor` + spin heating) |

- **Core Sub-Models & Equations (per `dt = 1/240 s` step):**

1. **Continuous Track Profile `sampleTrack(x)`:**
   - Evaluates front tire contact `x_f = x + a`, rear tire contact `x_r = x - b`, and wheelie-bar caster `x_wb = x - b - L_wb`.
   - Returns `{ z, dzdx, mu, patchId, patchCode, roughness }` at each wheel independently (so front wheels hit a seam/heave `L/vx` seconds before rear wheels).

2. **Chassis Mount Kinematics & Asymmetric Coilover Forces:**
   - Front/rear chassis suspension mount heights relative to static trim:
     $$z_{cf} = z_s + a \sin\theta, \qquad z_{cr} = z_s - b \sin\theta$$
   - Suspension travel compression (positive = compressed / bump):
     $$d_f = (z_{uf} - z_{cf}), \qquad d_r = (z_{ur} - z_{cr}), \qquad \dot{d}_i = \dot{z}_{ui} - \dot{z}_{ci}$$
   - Asymmetric damper (critical for drag `90/10` front & stiff-rebound rear shocks):
     $$c_i(\dot{d}_i) = \begin{cases} c_{i,\text{bump}} & \dot{d}_i \ge 0 \\ c_{i,\text{rebound}} & \dot{d}_i < 0 \end{cases}$$
   - Progressive polyurethane bump-stop & rebound droop limiter (`d_bump_max`, `d_droop_max`):
     $$F_{\text{stop}}(d) = \begin{cases} k_{\text{stop}}(d - d_{\text{bump}}) + c_{\text{stop}}\max(0,\dot{d}) & d > d_{\text{bump}} \\ k_{\text{stop}}(d + d_{\text{droop}}) + c_{\text{stop}}\min(0,\dot{d}) & d < -d_{\text{droop}} \\ 0 & \text{otherwise} \end{cases}$$
   - Total spring-damper force pushing up on sprung body (down on unsprung axle):
     $$F_{\text{susp},i} = F_{i,\text{static}} + k_i d_i + c_i(\dot{d}_i)\dot{d}_i + F_{\text{stop},i}$$

3. **Deformable Vertical Tire Contact (Unilateral — Wheels Can Lift Off Ground!):**
   - Tire vertical compression: $\delta_{z,i} = z_{\text{track}}(x_i) - z_{ui} + \delta_{z0,i}$.
   - If $\delta_{z,i} \le 0$: **wheel airborne** ($F_{z,i} = 0$, front-lift telemetry tracks exact lift height `frontLiftIn = -δ_z,f / 0.0254`).
   - If $\delta_{z,i} > 0$:
     $$F_{z,i} = \max\!\Big(0,\; k_{tv,i}\,\delta_{z,i} + c_{tv,i}\,(\dot{z}_{\text{track},i} - \dot{z}_{ui})\Big)$$
   - Dynamic rolling radius compresses with load and grows slightly with centrifugal slick expansion at high MPH:
     $$r_{\text{eff},i} = r_{0,i} - 0.65\,\delta_{z,i} + \gamma_{\text{grow}}\,\omega_{\text{hub}}^2$$

4. **480 Hz Inner Sidewall Wrinkle & Longitudinal Pacejka-Style Traction Substep (2× per 240 Hz step):**
   - Runs at `dt_sw = dt / 2 = 2.083 ms` with implicit sidewall damping for unconditional numerical stability even on stiff low-profile tires with lightweight forged wheels (`f_sw <= 30 Hz`).
   - Sidewall torque transmitted from rim to contact patch:
     $$T_{\text{sw}} = k_{\text{sw}}\,\theta_{\text{sw}} + c_{\text{sw}}\,\dot{\theta}_{\text{sw}}$$
   - Contact-patch available tractive force vs peak grip (`mu_eff`):
     $$\mu_{\text{eff}} = \mu_{\text{tire}} \cdot \mu_{\text{track}}(x_i) \cdot f_{\text{temp}}(T_{\text{tire}}) \cdot f_{\text{diff}}(\text{lock}, \Delta\mu) \cdot f_{\text{load}}(F_{z,i}) \cdot f_{\text{wrinkle}}(\theta_{\text{sw}})$$
     - **Load sensitivity ($f_{\text{load}}$):** $(F_z / F_{z,\text{nom}})^{-0.08}$ for radials, $-0.04$ for bias-ply slicks (real tires lose marginal $\mu$ at extreme overload).
     - **Sidewall wrap bite ($f_{\text{wrinkle}}$):** soft bias-ply slicks gain up to `+6%` footprint elongation when `wrinkleDeg` is in `[6°, 16°]`, then drop if over-wadded past `22°` ("tire shake") or unloaded on rebound.
     - **Slip ratio:** $\kappa = \frac{v_{\text{tread}} - v_x}{\max(|v_x|,\, 2.0)}$, where $v_{\text{tread}} = (\omega_{\text{hub}} - \dot{\theta}_{\text{sw}}) r_{\text{eff}}$.
     - **Compound slip curve (`Pacejka` simplified):**
       $$F_x(\kappa) = \mu_{\text{eff}}\,F_z \cdot \sin\!\Big(C \arctan\!\big(B\kappa - E(B\kappa - \arctan(B\kappa))\big)\Big)$$
       - Radials have steeper initial slope `B = 11..14`, sharper peak at `κ_peak ≈ 0.11`, steeper post-peak drop (`C = 1.65`) → unforgiving spin cliff when overloaded.
       - Bias-ply slicks have broader peak (`κ_peak ≈ 0.22`, `B = 7.5`, `C = 1.35`) → forgiving hook recovery!
   - **Wheel-Hop / Axle-Windup Mechanism:** When a tire breaks traction on a rough patch or low-stiffness rear suspension, stored sidewall/axle energy (`θ_sw`, `θ_ax`) snaps back as `F_x` drops, oscillating `F_z` against `z_ur` at `10–16 Hz`. A `wheelHop` cycle is counted whenever `vz_ur` reverses twice with `ΔF_z > 0.35 * F_z,static` while `κ > 0.18`.

5. **Instant-Center Anti-Squat (`AS%`) & Chassis Pitch Coupling:**
   - For RWD driven force $F_{x,r}$, instant center $(L_{\text{IC}}, h_{\text{IC}})$ gives anti-squat ratio $AS = \frac{h_{\text{IC}} / L_{\text{IC}}}{h_{\text{cg}} / L}$:
     $$F_{\text{anti},r} = F_{x,r} \cdot AS \cdot \frac{h_{\text{cg}}}{L}$$
   - Applied `+F_anti,r` upward to sprung rear body mount (reducing squat or creating separation when `AS > 1.0`) and `-F_anti,r` downward to rear unsprung axle (instantly planting tire normal load!).
   - Sprung pitch acceleration (including chassis torsional compliance `chassisStiffness` which damps launch twist energy loss):
     $$I_{yy}\,\ddot{\theta} = F_{\text{susp},f}\,a - (F_{\text{susp},r} + F_{\text{anti},r})\,b + F_{x,\text{tot}}\,h_{\text{cg}} - F_{\text{wb}}(b + L_{\text{wb}}) - M_{\text{aero}}$$
   - Note: `chassisStiffness` scales effective rear-link coupling efficiency `η_link = clamp(0.84 + 0.014 * stiffnessSum, 0.84, 1.00)` — flexy unibody cars lose launch planting crispness until subframe connectors, roll cage, or chromoly back-half are installed!

6. **Wheelie-Bar Caster Contact (`suspension_wheelie_bars`):**
   - Caster height: $z_{\text{wb}} = z_s - (b + L_{\text{wb}})\sin\theta - h_{\text{wb,clear}}$.
   - Penetration $\delta_{\text{wb}} = \max(0,\, z_{\text{track}}(x_{\text{wb}}) - z_{\text{wb}})$.
   - Upward caster force: $F_{\text{wb}} = \delta_{\text{wb}} > 0 \;?\; \max(0,\, k_{\text{wb}}\delta_{\text{wb}} - c_{\text{wb}}\dot{z}_{\text{wb}}) : 0$ (`k_wb = 180 kN/m`, `c_wb = 2200 N·s/m`).
   - **Real drag physics:** Hard caster contact caps pitch (preventing bumper drag/wheelstand) and emits touchdown sparks, **but** carries vertical load off the rear tires (`ΔF_z,r ≈ -F_wb * L_wb / L`), so overly aggressive launch + low bar height can actually unload the slicks ("hit the bars and spin").

7. **No Double-Counting Against `race.js`:**
   - In Layer B (`core/suspension.js`), `race.js`'s 1D flat `launch_pct` and `weight_transfer` multipliers on `suspension`, `rear_link`, `wheelie_bars`, `battery`, `back_half`, `differential` are **NOT** applied again as magic grip bonuses — their physical effects emerge directly from the catalog parameters in Section 2! Only non-chassis launch perks (e.g., `ignition_2_step_launch_box`, `nitrous_progressive_controller`, clutch launch bite) remain in Layer A / launch control.

---

## 2. Catalog-to-Physics Parameter Table

### 2.1 Vehicle Chassis Baselines (from `game/data/car_database.json`, 105 cars)

`car_database.json` stores `curb_weight_lb`, `drivetrain`, `body`, and `factory_tier` (`0..4`). Physical geometry baselines derive deterministically from those fields (overrideable if per-car `wheelbase_in` is added later):

| `body` | Wheelbase `L` (m) | Base `h_cg` (m) | Pitch Inertia `k_gyr` (`I_yy = m_s * (k_gyr * L)^2`) | Aero `CdA` (`m²`) |
|---|---:|---:|---:|---:|
| `Roadster` (3 cars) | `2.42` | `0.46` | `0.27` | `0.62` |
| `Hatchback` (18 cars) | `2.58` | `0.53` | `0.28` | `0.66` |
| `Coupe` (67 cars) | `2.70` | `0.50` | `0.29` | `0.64` |
| `Sedan` (16 cars) | `2.84` | `0.54` | `0.30` | `0.68` |
| `Wagon` (1 car) | `2.88` | `0.55` | `0.31` | `0.72` |

| `drivetrain` | Static Rear Weight Bias `w_r0` (`a / L`) | Stock Anti-Squat `AS_0` | Stock Unsprung Split (`m_uf / m_ur` kg) | Stock Diff Lock `lock_0` |
|---|---:|---:|---:|---:|
| `RWD` (53) | `0.47` | `55%` | `54 / 64` | `0.80` (open/mild LSD) |
| `RWD-Mid` (9) | `0.58` | `72%` | `48 / 58` | `0.88` |
| `RWD-Rear` (3) | `0.62` | `78%` | `46 / 58` | `0.88` |
| `FWD` (13) | `0.38` | `35%` (front anti-lift) | `62 / 44` | `0.78` |
| `AWD` (23) | `0.45` | `62%` | `60 / 60` | `0.90` (`45/55` split) |
| `AWD-Mid` (3) | `0.56` | `74%` | `54 / 58` | `0.92` (`35/65` split) |
| `AWD-Rear` (1) | `0.60` | `76%` | `52 / 58` | `0.92` (`30/70` split) |

*Stock chassis stiffness baseline:* `stiffness_0 = [4, 6, 8, 10, 12][car.factory_tier]`.

### 2.2 Suspension Parts (`subcategory: "suspension"`, ALL 8 Catalog Parts + Stock)

Spring rates `k_f`, `k_r` are **total axle rates** (`kN/m`); dampers `c_bump`, `c_rebound` are **total axle damping** (`N·s/m`); travel is `[bump_mm / droop_mm]`.

| Catalog ID | Tier | Wt (lb) | `k_f / k_r` (kN/m) | Front `c_bump / c_reb` (N·s/m) | Rear `c_bump / c_reb` (N·s/m) | Travel `F / R` (mm) | `AS%` Mod | Tunable Clicks in Bench | Physical Character |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| *(Stock Factory, tier 0..4)* | 0 | `0` | `50+4t / 46+4t` | `3100 / 4800` | `2900 / 4500` | `75/75 \| 75/75` | `+0%` | None | Balanced street; soft transfer, prone to hop on slicks |
| `suspension_lowering_springs` | 1 | `0` | `64 / 60` | `3300 / 5000` | `3100 / 4800` | `55/65 \| 55/65` | `+3%` | None (`h_cg -0.025 m`) | Lower CG, stiffer squat resistance, less droop travel |
| `suspension_street_coilovers` | 1 | `+2` | `68 / 62` | `3500 / 5200` | `3200 / 5000` | `60/70 \| 60/70` | `+5%` | Ride height (`±15 mm`) | Tighter rebound damping; cleaner recovery on street seams |
| `suspension_coilover_street_kit` *(Sport Coilovers)* | 2 | `+2` | `72 / 64` | `3600 / 4600` | `3000 / 5400` | `65/80 \| 65/75` | `+8%` | Single damper (`1–16`) | Slightly freer front rebound for quicker street launch |
| `suspension_track_coilovers` | 3 | `+1` | `92 / 86` | `4600 / 6800` | `4400 / 6600` | `50/60 \| 50/60` | `+6%` | Single damper (`1–20`) | Stiff road-course rate; resists nose lift, high-speed poise, less drag squat |
| `suspension_pro_3_way_coilovers` | 4 | `0` | `84 / 78` | `4200 / 5600` | `3600 / 6200` | `60/85 \| 65/75` | `+10%` | Low/Hi Bump + Rebound | Wide adjustment window; handles rough street & club strip bumps |
| `suspension_drag_coilover_kit_soft_rear` *(Drag Coilovers)* | 3 | `+2` | `36 / 44` | `3400 / 1350` | `2000 / 5800` | `70/125 \| 85/75` | `+12%` | Front Rebound + Rear Bump | Classic drag `70/30` front rise + soft rear squat absorption |
| `suspension_double_adjustable_drag_shocks` | 4 | `+1` | `32 / 46` | `3800 / 950` | `1750 / 6600` | `70/140 \| 85/80` | `+15%` | Indep. Bump & Rebound (`1–18`) | True `90/10` front extension + high rear rebound lock to kill wheel hop |
| `suspension_pro_drag_coilover_kit` | 5 | `-2` | `30 / 48` | `4000 / 800` | `1600 / 7400` | `75/150 \| 90/85` | `+18%` | Full 4-corner `B/R` + Preload | Pro-grade travel & separation control; holds `1200+ hp` launches flat & planted |

### 2.3 Rear Link Geometry (`slot: "rear_link"`, ALL 4 Catalog Parts) & Wheelie Bars (`slot: "wheelie_bars"`)

| Catalog ID | Tier | Wt (lb) | Fitment | `AS%` Offset | Tunable `AS%` Window | `chassisStiffness` | `k_axle_wrap` Mult | Physical Effect in Layer B |
|---|---:|---:|---|---:|---:|---:|---:|---|
| `chassis_traction_bars` | 1 | `+6` | Any | `+14%` | Fixed | `+0` | `1.55×` | Suppresses leaf/control-arm axle wrap & wheel-hop oscillation (also aids FWD anti-hop) |
| `chassis_ladder_bars` | 3 | `+12` | RWD | `+42%` | `95% – 120%` (3 holes) | `+1` | `2.40×` | Fixed long instant center (`L_IC ≈ 0.85 m`); hard instant tire plant, slight separation |
| `chassis_4_link_conversion` | 4 | `+10` | RWD | `+48%` | `80% – 130%` | `+2` | `2.80×` | Articulated 4-bar linkage; tunable IC height/length to match prepped vs no-prep track |
| `chassis_pro_4_link` | 5 | `+8` | RWD | `+55%` | `70% – 145%` | `+3` | `3.40×` | Chromoly double-adjustable 4-link; zero bind, widest anti-squat separation & hop control |
| `suspension_wheelie_bars` | 3 | `+10` | RWD | `+0%` | Height `3.0–6.0 in`, Preload | `+1` | `1.00×` | Adds rigid caster (`L_wb = 1.32 m`, `k_wb = 180 kN/m`); caps nose-up pitch, adds sparks & rear-load transfer on hard strike |

### 2.4 Tires (`subcategory: "tire"`, Stock + ALL 5 Aftermarket Parts)

Parameters define **driven axle** (or 4-corner) tire mechanics: `μ_base` anchors directly to catalog `grip_mult` (`race.js:132`), while `k_sidewall`, `k_tv`, `r0`, and slip shape separate street radials, drag radials, and bias-ply slicks physically.

| Catalog ID | Tier | Wt Δ (lb) | `grip_mult` (`μ_tire`) | `roll_res` | `r0` (m) | `k_tv` (kN/m) | `k_sidewall` (kN·m/rad) | `c_sidewall` (N·m·s/rad) | Peak Slip `κ_p` | Max Wrinkle (`°`) | Optimal Temp (`°C`) | Rec. Pressure (psi) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| *(Stock Factory, tier 0..4)* | 0 | `0` | `1.00–1.12` | `1.00` | `0.330` | `460` | `54.0` | `420` | `0.10` | `1.8°` | `55–85` | `34` |
| `tires_max_performance_summer_275` | 2 | `+12.4` | `1.232` | `1.10` | `0.330` | `490` | `58.0` | `440` | `0.11` | `1.6°` | `65–95` | `32` |
| `tires_street_slick_dot_275` | 4 | `+12.4` | `1.624` | `1.40` | `0.338` | `310` | `21.0` | `310` | `0.14` | `7.5°` | `75–105` | `18` |
| `tires_drag_radial_275` | 4 | `+12.4` | `1.680` | `1.50` | `0.342` | `340` | `24.5` | `340` | `0.13` | `6.5°` | `75–105` | `17` |
| `tires_full_drag_slick_rear_315` | 5 | `+14.2` | `2.196` | `1.90` | `0.356` | `210` | `11.2` | `260` | `0.21` | `18.5°` | `80–115` | `11` |
| `tires_pro_mod_slick_345` | 5 | `+15.5` | `2.560` | `2.40` | `0.381` | `175` | `8.4` | `240` | `0.24` | `24.0°` | `85–120` | `8` |

> **Tire pressure tuning (`psi` slider in bench):** Lowering pressure from nominal `P_nom` scales `k_tv ∝ (P/P_nom)^0.85` and `k_sidewall ∝ (P/P_nom)^0.75`, expanding contact patch (`+4%` peak bite down to `P_min`), but dropping below `12 psi` without `wheels_beadlock_pro_set` risks rim-slip (`-8%` torque transfer warning `[RIM-SLIP]`) and excessive tire shake above `120 mph`.
> **Tall tire gearing effect (`08-03`):** `r0` grows from `0.330 m` (`26"`) to `0.356 m` (`28"`) and `0.381 m` (`30"`), physically lengthening effective gearing in Layer A/B! *(Toggleable in bench so 1D parity comparisons can lock `r0 = 0.330 m` when checking against `race.js`.)*

### 2.5 Wheels (`subcategory: "wheel"`, ALL 12 Catalog Parts)

Total `weight_lb` reduces unsprung mass (split 50/50 front/rear unless front-only skinny), and `rot_mass_lb` lowers wheel rotational inertia `I_wheel` (`ΔI = -rot_mass_lb * 0.4536 * 0.55 * r0²`).

| Catalog ID | Tier | Wt Δ (lb) | `rot_mass_lb` | Unsprung Δ `F / R` (kg) | `cgShift` Δx (m) | Special Mechanical Property |
|---|---:|---:|---:|---:|---:|---|
| `wheels_classic_5_spoke_mags` | 1 | `-6` | `2` | `-1.4 / -1.4` | `0.000` | Street baseline cast mag |
| `wheels_jdm_deep_dish` | 3 | `-10` | `3` | `-2.3 / -2.3` | `0.000` | Multi-piece street rim |
| `wheels_flow_formed` | 1 | `-12` | `3` | `-2.7 / -2.7` | `0.000` | Lower hop inertia over stock |
| `wheels_jdm_mesh` | 2 | `-14` | `4` | `-3.2 / -3.2` | `0.000` | Responsive unsprung tracking |
| `wheels_split_5_spoke` | 2 | `-16` | `4` | `-3.6 / -3.6` | `0.000` | Responsive unsprung tracking |
| `wheels_5_star_drag` | 2 | `-18` | `4` | `-4.1 / -4.1` | `0.000` | Drag rim profile; tolerates `14 psi` minimum |
| `wheels_super_concave` | 4 | `-24` | `6` | `-5.4 / -5.4` | `0.000` | High-strength forged street/strip |
| `wheels_beadlock_pro_set` *(Beadlock Drag)* | 4 | `-25` | `7` | `-4.5 / -6.8` | `+0.004` | **Mechanical beadlock:** eliminates `[RIM-SLIP]` down to `6 psi` on 315/345 slicks; `+8%` sidewall stability at `>16°` wrinkle |
| `wheels_jdm_6_spoke` | 3 | `-26` | `6` | `-5.9 / -5.9` | `0.000` | Lightweight forged; crisp bump recovery |
| `wheels_lite_drag` | 3 | `-28` | `6` | `-6.4 / -6.4` | `0.000` | Low rotational inertia; tolerates `12 psi` |
| `wheels_forged_lightweight_set` *(Monoblock Forged)* | 3 | `-30` | `7` | `-6.8 / -6.8` | `0.000` | Lowest all-around unsprung mass; cuts wheel-hop amplitude `~12%` |
| `wheels_drag_skinny_fronts_front` *(Skinny Fronts)* | 3 | `-45` | `10` | `-20.4 / 0.0` | `-0.022` | **Front-only runner:** `-20.4 kg` off front axle, shifts CG rearward `22 mm`, cuts front rolling resistance `-35%`, faster nose rise on launch |

### 2.6 Weight Reduction & Chassis Parts (`subcategory: "weight_reduction"`, ALL 15 Remaining Parts)

Negative `cgShift Δx` moves CG **rearward** (helps RWD launch bias `w_r0`, slightly hurts FWD); negative `Δh_cg` lowers CG height.

| Catalog ID | Slot | Tier | Wt Δ (lb) | `cgShift` Δx (m) | `Δh_cg` (m) | `I_yy` Mult | `chassisStiffness` Δ | Physical Effect in Layer B |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `chassis_battery_relocation` | `battery` | 1 | `0` | `-0.028` | `-0.004` | `1.015` | `+0` | Moves ~18 kg from front overhang to trunk → `+1.0%` static rear bias on RWD |
| `chassis_subframe_connectors` | `connectors` | 1 | `+8` | `0.000` | `-0.006` | `1.002` | `+4` | Ties front/rear frame rails; reduces launch body twist & uneven tire loading |
| `chassis_half_cage` | `cage` | 3 | `+45` | `-0.014` | `+0.010` | `0.995` | `+4` | Rear-cabin chromoly hoop; adds stiffness & slight rear bias |
| `weight_reduction_full_roll_cage` | `cage` | 4 | `+90` | `-0.006` | `+0.018` | `1.010` | `+8` | Full steel cage; major torsional rigidity at mass & slight CG-height cost |
| `chassis_10_point_chromoly_cage` | `cage` | 5 | `+70` | `-0.008` | `+0.012` | `1.005` | `+12` | Highest cage stiffness (`+12`) with `20 lb` lower mass than mild-steel full cage |
| `chassis_chromoly_back_half` *(RWD)* | `back_half` | 5 | `-60` | `+0.010` | `-0.018` | `0.920` | `+10` | Tube rear frame + big tubs; `+10` stiffness, `+6%` AS efficiency, clears 315/345 slicks |
| `chassis_fiberglass_cowl_hood` | `hood` | 2 | `-15` | `-0.010` | `-0.005` | `0.985` | `+0` | Drops front-high mass → easier front lift & rearward CG shift |
| `weight_reduction_carbon_fiber_hood` | `hood` | 3 | `-22` | `-0.015` | `-0.008` | `0.978` | `+0` | Larger front-high mass reduction → rearward CG shift & lower `h_cg` |
| `chassis_carbon_trunk` | `trunk` | 3 | `-18` | `+0.012` | `-0.004` | `0.982` | `+0` | Lighter total mass, **slight forward CG shift** (authentic RWD tradeoff!) |
| `chassis_carbon_doors` | `doors` | 4 | `-70` | `0.000` | `-0.006` | `0.960` | `+0` | Mid-wheelbase mass cut; improves acceleration across whole pass |
| `chassis_lexan_windows` | `windows` | 3 | `-25` | `+0.002` | `-0.016` | `0.980` | `+0` | Strips highest greenhouse mass → sharpest drop in `h_cg` |
| `chassis_fiberglass_bumpers` | `bumpers` | 2 | `-20` | `0.000` | `-0.002` | `0.955` | `+0` | Strips extreme front/rear overhang mass → sharp pitch inertia (`I_yy`) drop |
| `chassis_back_seat_delete` | `interior` | 2 | `-45` | `+0.014` | `-0.005` | `0.975` | `+0` | Removes rear-cabin weight → lighter overall, slight forward CG shift |
| `weight_reduction_strip_interior_race_gutted` | `interior` | 4 | `-120` | `+0.010` | `-0.008` | `0.940` | `+0` | Major sprung mass reduction → lowers static squat, faster ET, needs shock retune |
| `supercharger_scoop_hat_drag_kit` | `scoop` | 4 | `+7` | `+0.005` | `+0.006` | `1.005` | `+0` | Cosmetic stance (`cosmetic: 1`): +7 lb nose mass only, zero free grip or HP |

### 2.7 Differentials & Axles (`differential` 3 Parts, `axles_driveshaft` 2 Parts)

| Catalog ID | Subcategory | Tier | Wt Δ (lb) | `tqCap` (lb-ft) | `lockFactor` / Split | `k_axle` (kN·m/rad) | Physical Effect in Layer B |
|---|---|---:|---:|---:|---|---:|---|
| *(Stock Diff / Axles)* | — | 0 | `0` | `1.6× / 1.2×` stock | `0.78–0.90` | `38.0` | Split-μ patches (`Dust/Dew`) cause one-wheel spin loss; soft axle windup triggers hop |
| `drivetrain_clutch_type_lsd` | `differential` | 3 | `+6` | `900` | `0.93` lock | `42.0` | Equalizes left/right torque across patchy surfaces; cuts split-μ grip loss `65%` |
| `drivetrain_billet_9in_drag_rear_end` *(RWD)* | `differential` | 5 | `+6` | `3000` | `1.00` spool | `68.0` | Full spool lock + rigid solid housing (`+4` rear unsprung kg, zero diff flex) |
| `drivetrain_electronic_awd_torque_splitter_upgrade` *(AWD)* | `differential` | 4 | `+6` | `1200` | Dynamic `30/70 → 50/50` | `46.0` | Shifts torque toward rear axle under launch weight transfer, then balances on slip |
| `drivetrain_chromoly_axle_set` | `axles_driveshaft` | 2 | `-4` | `600` | — | `56.0` | Stiffer half-shafts raise torsional hop frequency above tire excitation band |
| `drivetrain_billet_axle_set` | `axles_driveshaft` | 4 | `-4` | `1500` | `rot_mass_lb: 3` | `78.0` | Maximum shaft stiffness + lower inertia; eliminates driveline windup hop on 315/345 slicks |

---

## 3. Track Environment & Patch Taxonomy (5 Presets)

Instead of a single flat constant `prep[surface]` (`race.js:8`), each 1320 ft strip is a continuous 1D ribbon `x ∈ [0, 405 m]` generated from a **deterministic seeded PRNG** (`mulberry32(seed)`). Each run adds micro-variance (groove alignment jitter, local temp drift, wind gust) so real builds show organic **run-to-run ET spread** (tight bracket consistency on prepped track vs wild hero-pass vs pedaled spread on no-prep/street).

### 3.1 Track Patch Taxonomy (8 Patch Types)

Every patch carries a **color-independent code tag** and **hatch/stroke pattern** for the track ribbon and diagnostics (`11-03`).

| Patch Type | Code Tag | Ribbon Visual Pattern | `Δμ` Multiplier | Bump Amp `A` (mm) | Wavelength `λ` (m) | Patch Length (ft) | Physical Suspension & Tire Interaction |
|---|---|---|---:|---:|---:|---:|---|
| **VHT Glue** | `[VHT]` | Solid ember-mint sheen + diagonal gloss | `+0.18 .. +0.32` | `±0.5` | `12.0` | `60–330` | Huge launch bite; spikes `wrinkleDeg` & rear squat; exposes weak axles/wheelie bars |
| **Concrete Seam** | `[SEAM]` | Sharp transverse hairline tick | `-0.06 .. -0.10` | `-4 .. +5` | `0.35` | `1–2` | Impulse vertical hit to unsprung axle; unloads `F_z` briefly → shock rebound test |
| **Rubber Groove** | `[GROOVE]` | Dual dark longitudinal tracks | `+0.08 .. +0.16` | `±0.8` | `18.0` | `120–660` | Consistent high-μ strip; narrow lateral tolerance (drifting off groove loses grip) |
| **Dust / Marbles** | `[DUST]` | Stippled amber dots | `-0.18 .. -0.32` | `±1.5` | `1.8` | `25–90` | Sudden μ drop; triggers slip spike & open-diff one-tire-fire unless LSD/spool fitted |
| **Tar Strip** | `[TAR]` | Wavy dark asphalt snake | `-0.14 .. -0.24` | `+3 .. +7` | `0.60` | `4–12` | Slippery raised ridge; excites sidewall snap + minor front-lift disturbance |
| **Expansion Joint** | `[JOINT]` | Double vertical slot lines | `-0.08 .. -0.14` | `-8 .. +6` | `0.45` | `1.5–3` | Deep sharp step; high-speed damper bump spike (`F_susp` peak), can trigger hop if under-damped |
| **Frost Heave** | `[HEAVE]` | Long sinusoidal wave crest | `-0.06 .. -0.12` | `+12 .. +26` | `6.0–11.0` | `20–45` | Long-wave chassis pitch/heave undulation; unloads rear axle on crest at `>80 mph`! |
| **Condensation Spot** | `[DEW]` | Cool cyan cross-hatch sheen | `-0.22 .. -0.38` | `±0.5` | `10.0` | `40–140` | Cold, slick moisture band past `330–1000 ft`; penalizes cold slicks & high-gear boost ramps |

### 3.2 Five Track Presets

| Preset ID | Display Name | Base `μ_0` | Track Temp (`°C`) | Ambient / Wind Variance | Launch Pad (`0–330 ft`) Patches | Mid/Top End (`330–1320 ft`) Patches | Typical 10-Run ET Spread (600–900 hp RWD) |
|---|---|---:|---:|---|---|---|---|
| `prepped_strip` | **Prepped Strip** | `1.24` | `34 ± 2` | `22 °C`, wind `±2 mph` | `85% [VHT]`, `10% [GROOVE]`, `1` `[SEAM]` at `60–100 ft` | `75% [GROOVE]`, `1` `[SEAM]` at `660 ft`, smooth (`±1 mm`) | `±0.015 – 0.035 s` (**Bracket Grade S/A**) |
| `club_strip` | **Club Strip** | `1.05` | `28 ± 3` | `21 °C`, wind `±4 mph` | `35% [VHT]`, `45% [GROOVE]`, `2` `[SEAM]`s, `10% [DUST]` edge | `50% [GROOVE]`, `1–2` `[JOINT]`s, `10% [DUST]` | `±0.045 – 0.095 s` (**Grade B**) |
| `no_prep` | **No-Prep** | `0.86` | `26 ± 5` | `23 °C`, wind `±6 mph` | `0% [VHT]`, `25% [DUST]`, `2` `[SEAM]`s, `1` `[TAR]` | `30% [DUST]`, `2` `[TAR]`s, `1` `[HEAVE]` (`14 mm`) | `±0.140 – 0.340 s` (**Hero vs Spin**) |
| `street` | **Street** | `0.80` | `22 ± 5` | `20 °C`, wind `±8 mph` | `20% [TAR]`, `25% [DUST]`, `2` `[JOINT]`s, `1` `[HEAVE]` (`18 mm`) | `25% [TAR]`, `2` `[HEAVE]`s (`22–26 mm`), `2` `[JOINT]`s | `±0.220 – 0.520 s` (**Unforgiving Chassis Test**) |
| `dewy_night` | **Dewy Night** | `0.94` | `13 ± 2` | `11 °C` (denser air opt-in), wind `±3 mph` | `30% [GROOVE]`, `15% [DEW]` after `120 ft`, `1` `[SEAM]` | `35–50% [DEW]` patches (`400–1100 ft`), cool fast tire cooling (`×1.6`) | `±0.110 – 0.280 s` (**Top-End Pedaling**) |

### 3.3 Seeded Generation & Organic Run-to-Run Spread

- **Deterministic Base Track (`trackSeed`):** `buildTrack(presetId, trackSeed)` generates the exact physical terrain contour `z_track(x)` (band-limited multi-sine + patch impulses) and patch layout `patches[]`. Identical `(build, presetId, trackSeed, runSeed)` reproduces bit-for-bit identical ETs (`test-suspension.cjs` invariant).
- **Run-to-Run Micro-Variance (`runSeed = trackSeed ^ (runIdx * 0x9e3779b1)`):**
  - Lateral groove drift (`±0.25 m` effective patch boundary shift `±1.5–4.0 ft` on `[DUST]`/`[DEW]`/`[TAR]`).
  - Surface temperature micro-drift (`±1.5–3.0 °C`) and headwind/tailwind gust (`±windMax`, applied strictly to aerodynamic `0.5 * ρ * CdA * (v + v_wind)²`, never altering engine HP).
  - Staging tire-temp variance (`±3 °C`) unless locked to exact burnout temp in benchmark mode.
  - **Result:** A well-damped 4-link + slick + wheelie-bar bracket car absorbs seams and stays within `0.02 s` across 10 runs, whereas an over-powered stiff-coilover car on `no_prep` posts one hero pass when it misses a dust patch and spins violently on the next 3 passes.

---

## 4. Run Info, Hook Diagnostics & Variant Comparison Contract

### 4.1 Per-Run Telemetry & Hook Diagnostics Payload

Returned alongside the standard `1 ft`-rollout time slip (`rollout`, `times[60,330,660,1000,1320]`, `rawTimes`, `trap`, `eighthTrap`, `zero60`):

```json
{
  "runSeed": 402199,
  "preset": "club_strip",
  "et": 9.842,
  "sixtyFt": 1.468,
  "trapMph": 141.6,
  "hook": {
    "hookScore": 84,
    "peakPitchDeg": 3.42,
    "maxFrontLiftIn": 4.85,
    "maxRearSquatIn": 2.31,
    "peakWrinkleDeg": 15.6,
    "wheelHopCount": 1,
    "wheelieBarHits": 1,
    "antiSquatPct": 108.4,
    "launchGripPct": 91.2,
    "avgSlip60": 0.142,
    "peakNormalLoadRearLb": 2740,
    "eventCause": { "code": "[HOOK]", "label": "Clean plant · minor seam chirp at 84 ft" }
  },
  "patchEvents": [
    {
      "time": 0.08, "feet": 2.4, "patchType": "VHT Glue", "code": "[VHT]",
      "muDelta": 0.24, "bumpMm": 0.4, "slipSpike": 0.04, "severity": "info",
      "summary": "Sidewall wrapped to 15.6° on VHT launch pad"
    },
    {
      "time": 1.62, "feet": 84.1, "patchType": "Concrete Seam", "code": "[SEAM]",
      "muDelta": -0.08, "bumpMm": 4.6, "slipSpike": 0.26, "severity": "warn",
      "summary": "Rear axle unloaded 28% across seam — 1 hop cycle"
    }
  ]
}
```

- **`hookScore` (`0–100`, integer):** Launch & traction execution quality over `0–330 ft`:
  $$\text{hookScore} = \text{clamp}\!\Big(100 - 42\,\text{excessSlip}_{0\text{-}60} - 14\,\text{wheelHopCount} - 8\,\max(0,\text{wheelieBarHits}-1) - 18\,\text{unloadedFraction}_{0\text{-}330} - 22\,\text{pedalSpinLoss},\; 0,\; 100\Big)$$
  - `90–100`: `[DEAD-HOOK]`, `75–89`: `[HOOK]`, `55–74`: `[SLIP]`, `<55`: `[BLOWN-TIRE]`.
- **Diagnostic Primary Cause Codes (color-independent):**
  - `[DEAD-HOOK]` / `[HOOK]` — clean traction plant within compound slip window.
  - `[HOP]` — `wheelHopCount >= 2` (rear rebound too soft, soft axles, or missing rear link).
  - `[SPIN-PATCH]` — `slipSpike > 0.35` directly triggered on `[DUST]` / `[TAR]` / `[DEW]`.
  - `[SEAM-UNLOAD]` — `F_z` drop `> 30%` on `[SEAM]` / `[JOINT]` / `[HEAVE]`.
  - `[BAR-UNLOAD]` — wheelie-bar strike unloaded rear tires `> 20%` and induced slip.
  - `[RIM-SLIP]` — tire pressure `< 12 psi` on slick without `wheels_beadlock_pro_set`.
  - `[TORQUE-CAP]` — Layer A driveline cap (`ImpactLab.delivery`) limited axle torque before tire limit.

### 4.2 Multi-Run Variance Batch & Variant A vs B Comparison Contract

Running a **Consistency Batch** (`N = 5 | 10 | 25` passes from base `trackSeed`) produces:

| Field | Formula / Definition | Purpose |
|---|---|---|
| `bestEt` / `medianEt` / `worstEt` | Min / 50th-percentile / Max 1320 ft ET (`s`) | Separates **hero pass** from repeatable real-world performance |
| `etSpread` | `worstEt - bestEt` (`s`) | Total bracket window width |
| `sixtySpread` | `worst60 - best60` (`s`) | Isolates launch-pad consistency from top-end weather/dew |
| `stdDevEt` / `stdDev60` | Population standard deviation across `N` runs (`s`) | Quantitative consistency metric |
| `consistencyGrade` | `S` (`σ_ET <= 0.020 s`), `A` (`<= 0.045`), `B` (`<= 0.090`), `C` (`<= 0.160`), `D` (`<= 0.280`), `F` (`> 0.280`) | Instant bracket-racing & setup stability readout |
| `runs[]` | Per-run `{ runIdx, et, sixtyFt, trapMph, hookScore, wheelHopCount, eventCause }` | Tap any run row to load its exact 240 Hz replay & launch camera cut! |

**Pin / Variant Comparison:** Players can **Pin Variant A** (e.g., Street Coilovers + 275 Drag Radials, 10-run batch) and compare side-by-side against **Variant B** (Pro Drag Coilovers + 4-Link + 315 Slicks + Beadlocks), showing exact `Δ Median ET`, `Δ Best 60 ft`, `Δ σ_ET`, `Δ Peak Wrinkle`, `Δ Wheel Hop`, and ghosted chassis/tire overlay in the replay scrubber.

---

## 5. BeamNG-Style Close-Up Suspension-Hook Camera Cut & UX Blueprint

**Standalone Lab:** `research/08-suspension/CINDER-08-suspension.html` (single self-contained offline HTML via `python3 research/08-suspension/build.py`, zero network/CDN dependencies).

### 5.1 Dual-Viewport & Launch Auto-Cut Camera Choreography

The stage presents a unified 60 fps HTML5 Canvas viewport (rendered directly from the recorded/live `240 Hz` Layer B state ring buffer so slow-mo never loses fidelity):

1. **Camera Mode 1 — Full-Strip View (Default past `1.4 s`):**
   - Scrolling parallax dark-asphalt strip with **track patch ribbon** directly beneath the road surface (color + pattern + `[CODE]` callout ticks for `[VHT]`, `[SEAM]`, `[DUST]`, `[HEAVE]`, `[DEW]`).
   - True terrain elevation contour `z_track(x)` amplified `4×` visually so frost heaves and expansion joints read clearly on phone screens.
   - Distance markers (`0`, `60`, `330`, `660`, `1000`, `1320 ft`), full side-profile vehicle pitching/squatting from `(z_s, theta)`, independently bobbing front/rear wheels (`z_uf`, `z_ur`), front-wheel air gap clearance line, tire smoke, exhaust shift flames, and wheelie-bar spark shower.

2. **Camera Mode 2 — BeamNG Close-Up Suspension-Hook Camera Cut (`0.0–1.4 s` Auto-Cut + Manual Lock):**
   - **Auto-Cut Choreography:** On launch (`t = 0.00 s`), camera smoothly zooms into a tight `2.2 m × 1.1 m` mechanical cutaway centered on the **driven wheel, quarter-panel arch, rear suspension assembly, and wheelie-bar mount** (for FWD cars, locks onto the driven front strut/control-arm assembly). Holds through `60 ft` (`~1.4 s`, or until wheel hop settles), then smoothly dollies out to Full-Strip View (user can toggle `Auto-Cut` / `Lock Hook Cam` / `Lock Full Strip` at any time).
   - **5 Live Mechanically-Driven Visual Layers in Close-Up Cut:**
     1. **Coilover Spring & Damper Cutaway:** Helical spring polyline whose vertical span tracks exact instantaneous `L_spring = L_0 - (z_ur - z_cr)`, dynamically thickening/compressing coils; gleaming inner piston rod moving inside the damper body; amber/red bump-stop compression pulse when `d_r > d_bump`.
     2. **Articulated Rear Links & Instant Center:** Exact upper/lower 4-link rods, ladder-bar triangle, or traction bar rotating from chassis frame brackets to axle housing mounts as `z_ur` and `theta` move; optional toggleable dashed extension lines meeting at the live **Instant Center `(x_IC, z_IC)`** with `AS%` readout badge.
     3. **Deformable Sidewall Wrinkle Mesh:** Rendered using a 24-segment radial spoke & inner/outer bead Bezier ring:
        - Inner bead rotates at `phi_hub`; outer tread contact belt lags by `theta_sw` (`wrinkleDeg`) and flattens strictly along the moving track contour `z_track(x)` by `delta_z`.
        - Curved radial sidewall crease lines physically buckle into diagonal drag-slick wrinkles proportional to `wrinkleDeg` (nearly rigid on summer 275s, dramatic rippling folds on 11 psi 315/345 slicks!), plus contact-patch heat-glow tint (`blue` cold `<60 °C` → `mint` optimal `75–105 °C` → `ember/red` overheated `>120 °C`).
     4. **Live Force-Vector Arrows (Toggleable Telemetry Overlay):**
        - **Mint vertical arrow:** Rear tire normal load `F_z` (lb/kN), visibly growing under weight transfer & anti-squat, or shrinking/vanishing on `[SEAM]`/`[HEAVE]` unload.
        - **Ember horizontal arrow:** Delivered longitudinal traction `F_x` at contact patch.
        - **Amber/Red dashed ghost arrow:** Excess requested force `F_avail - F_x` whenever the tire is breaking traction.
        - **Cyan link arrow:** Instant-center anti-squat jacking force `F_anti`.
     5. **Wheelie-Bar Touchdown Sparks & Patch Contact Particles:** When `delta_wb > 0`, wheelie-bar chromoly tube flexes subtly and the caster wheel throws bright ember/amber spark streaks along the asphalt; `[DUST]` patches kick up amber marble dust plumes; `[DEW]` throws cyan mist spray.

3. **Slow-Mo Scrubber & Frame Step Bar:**
   - Playback speed buttons (`0.1×`, `0.25×`, `0.5×`, `1×`), Play/Pause, `-1 frame` / `+1 frame` (`4.17 ms` step), and touch-draggable timeline scrubber (`0.00 s` → finish, with zoomed `0–2.0 s` launch notch and tick markers for every `patchEvents[]` hit and `wheelHop` peak).

### 5.2 Visual Palette, Responsive Layout & Accessibility (`11-03`)

- **Design Tokens (aligned verbatim with `research/08-racing/shell.in`):**
  - Surfaces: `#0b1117` (page asphalt), `#141e26` (card), `#0d151d` (inputs), `#31404c` (hairlines).
  - Accents: `#ff8053` (ember primary / `F_x` / ET), `#70e6c3` (mint / `F_z` / dead-hook / optimal temp), `#edbd77` (amber / warnings / dust / excess slip), `#66d9ff` (cyan / anti-squat / dew / nitrous).
  - Typography: Embedded `Barlow` bold (display numerals, tabular-nums) + `system-ui` body; WCAG AA `>=4.5:1` contrast everywhere.
  - **Color-Independent Diagnostics:** Every track patch and hook diagnostic pairs color with a unique **hatch/stroke pattern** and monospaced `[CODE]` pill (`[VHT]`, `[SEAM]`, `[HOP]`, `[BAR-UNLOAD]`).
  - **Reduced Motion:** Honors `prefers-reduced-motion: reduce` by disabling auto-cut camera zoom whip (instant clean cut) and muting non-essential spark/smoke jitter while keeping physical geometry accurate.
- **Touch & Responsive Breakpoints (`min-height: 44px; min-width: 44px` on all interactive controls):**
  - **`320px` (narrow portrait):** Single-column stack; compact sticky top bar (Car + `Run` + `Batch 10×`); 185px viewport canvas with inline `Hook Cam` / `0.25×` pill overlay; collapsible accordion drawers for `Suspension & Tires`, `Track & Weather`, `Hook Diagnostics`, and `Batch Variance`.
  - **`390px` (standard mobile portrait):** 220px dual-mode canvas + scrubber strip directly above 4-tile Hook KPI strip (`60 ft`, `ET`, `Hook Score`, `Peak Wrinkle°`); segmented tabs (`Setup` | `Setup Tune` | `Diagnostics` | `10-Run Batch`).
  - **`1280px` (desktop / landscape):** 2-column workspace — Left rail (`340px`, scrollable): Car & Build Parts selector (Suspension, Rear Link, Tire, Wheel, Chassis/Weight, Diff/Axles), Live Suspension Tune sliders (Front/Rear Bump & Rebound clicks, Anti-Squat %, Tire PSI, Wheelie-Bar Height), Track Preset & Seed controls; Right stage (`flex: 1`): Wide 340px dual-viewport canvas (supports **Side-by-Side Split: Full-Strip + Hook Close-Up** simultaneously on desktop!), slow-mo scrubber, Hook Telemetry + Patch Event Log, Multi-Run Variance Histogram & Variant A/B Compare table.

### 5.3 Bidirectional `#build=` Handoff (`07-tuning` ↔ `08-racing` ↔ `08-suspension`)

Uses the exact `#build=` URL fragment contract established in `research/07-tuning/README.md` and `research/08-racing/app.js:240,1076` (IDs and scalar tune values only — zero cached HP, zero saves/accounts, re-validated via `core/fitment.js` + `core/tuning.js` on import):

```json
{
  "car": "chevrolet_camaro_ss_6th_gen_2016",
  "engine": null,
  "parts": ["suspension_double_adjustable_drag_shocks", "chassis_4_link_conversion", "tires_full_drag_slick_rear_315", "wheels_beadlock_pro_set", "suspension_wheelie_bars"],
  "mode": "protected",
  "boost": null,
  "tune": { "launchRpm": 4200, "shiftRpm": 6400 },
  "suspension": {
    "frontBump": 10, "frontRebound": 2,
    "rearBump": 5, "rearRebound": 14,
    "antiSquatPct": 108,
    "tirePsi": 11.0,
    "wheelieBarIn": 4.0,
    "surfacePreset": "club_strip",
    "trackSeed": 402199
  }
}
```
- Unknown `suspension` block is safely ignored by older `07-tuning` / `08-racing` pages; `08-suspension` preserves and forwards `tune` verbatim when linking back to `../07-tuning/CINDER-07-tuning.html#build=...` or `../08-racing/CINDER-08-racing.html#build=...`.

---

## 6. Future Roadmap Bridge (`08-03` → `12-01` → `08-01`)

### 6.1 Integration Sequence (Zero Regressions to Preserved Baselines)

| Stage | Target Feature / Path | Deliverable | Contract & Isolation Guarantee |
|---|---|---|---|
| **Stage 1 (Active)** | `08-03`: `core/suspension.js` + `core/test-suspension.cjs` | Pure 240 Hz 2D chassis, suspension, sidewall & track solver + Node verification suite | Standalone pure module; zero edits to `engine/cinder-engine.js` or `game/`. Passes determinism, 240 Hz stability across all 104 combustion cars, part monotonicity (slick > radial > summer; 4-link + drag shocks cut wheel hop), and `hp = tq*rpm/5252` Layer A parity. |
| **Stage 2 (Active)** | `08-03`: `research/08-suspension/` (`CINDER-08-suspension.html`) | Standalone offline Suspension, Tire & Track Lab with BeamNG Close-Up Hook Cam, 5 Track Presets, 10-Run Variance & Variant A/B Pin | Self-contained offline HTML (`build.py` + `check.cjs`). Exchanges `#build=` with `07-tuning` and `08-racing`. Does not modify `research/08-racing/` until explicitly promoted. |
| **Stage 3 (Next)** | `12-01` (Branch `12` — *Graphics & assets*, feeds `08` per `roadmap/project.json:flow`) | Layered Pixel/Vector Car-Rig Art & Launch Camera Pipeline | Consumes a frozen `RigRenderFrame` struct exported by `core/suspension.js`: `{ body: {x, z, pitchDeg}, wheelF: {x, z, phi, dz}, wheelR: {x, z, phi, dz, wrinkleDeg, tempC}, links: [{x1,z1,x2,z2}], springR: {top, bot, comp}, wheelieBar: {tip, sparking}, forces: {Fz, Fx, Fanti} }`. Art assets swap cleanly over the same physics transforms without touching math. |
| **Stage 4 (Promotion)** | `08-01` / `08-02` (`research/08-racing/race.js` + `08-04` Race Formats) | Opt-in `"2D Rig Physics"` mode alongside `"Classic 1D Benchmark"` in `08-racing`, plus `No-Prep` / `Bracket` / `Small-Tire` format rules | Preserves deterministic Auto 1D slips for regression parity; lets interactive PCR manual passes and bracket/no-prep race formats run the full 240 Hz rig & launch camera cut. |

### 6.2 Locked Rules vs. Open Owner Decisions

**Locked Rules (Do Not Violate Without Owner Override):**
- Layer A (`CinderEngine` + `ImpactLab`) remains the sole engine/drivetrain power calculator; zero power scaling, zero duplicate HP equations (`AGENTS.md`).
- Diagnostic-only wear in research benches; no silent promotion into production `game/` code (`AGENTS.md`).
- `1 ft` rollout strip clock kept alongside raw launch-to-finish splits (`research/08-racing/README.md`).
- Original or cleared art only; dark asphalt + ember/mint mobile-first UI with `>=44px` touch targets and color-independent tags (`11-01`, `11-03`).

**Open Owner Decisions (Tracked Explicitly — Do Not Silently Assume for Production `game/`):**
- **`08-Q1` (Default Tall-Tire Gearing):** Should taller `28"`/`30"` drag slicks (`r0 = 0.356 / 0.381 m`) physically lengthen gearing by default in `08-01`, or require a checkbox until `07-04` custom final-drive calibration is finalized? *(Spec default in `08-suspension` bench: ON with toggle to lock `0.330 m` for 1D comparison.)*
- **`08-Q2` (Air Density Weather Coupling):** On `dewy_night` (`11 °C`), should cooler ambient air only affect track grip/tire cooling in Layer B, or also feed density/DA into Layer A engine airflow? *(Spec default: Layer B grip/cooling + aero drag only so steady dyno HP stays invariant across track presets.)*
- **`08-Q3` (Tire Pressure & Suspension Tuning Unlock Gate):** In career gameplay, are shock clicks, anti-squat hole position, and tire PSI free to adjust on any installed drag part, or gated by a garage/pit tool? *(Research bench: unlocked whenever the fitted part supports adjustment.)*
- **`08-Q4` (Beadlock Requirement on 345 Slicks):** Should `tires_pro_mod_slick_345` below `10 psi` softly warn with `[RIM-SLIP]` torque loss (spec default), or hard-require `wheels_beadlock_pro_set` in `core/fitment.js`?
- **`08-Q5` (Close-Up Hook Cam Default in Live Races):** In future Branch `08` live multiplayer/AI passes, should the `0.0–1.4 s` close-up suspension cut play as a picture-in-picture inset (preserving full-strip opponent visibility & shift lights) or full-screen replay only? *(Recommended for live play: PiP corner inset during live run + full-screen slow-mo hook cam on replay.)*
- **`08-Q6` (Tire Wear & Heat Persistence Across Bracket Rounds):** Keep fresh-run reset in `08-suspension` (diagnostic-only), deferring multi-round tire wear & heat soak to `D-P8` / `D-WEAR`.

### 6.3 Required Verification Gates for Implementation

1. **`node core/test-suspension.cjs`:**
   - Bit-for-bit determinism for identical `(build, preset, trackSeed, runSeed)`.
   - Zero `NaN` / divergence at `240 Hz` across all 104 combustion cars + extreme builds (200 hp FWD Civic, 1,200 hp 2JZ Supra, 1,200 hp N54 335i, 4,766 lb muscle car, 1,800 lb roadster, 345 slicks + transbrake + 145% AS).
   - Physical monotonicity: `345 slick > 315 slick > 275 radial > 275 summer > stock` 60 ft on `prepped_strip`; `4-link + double-adjustable drag shocks` lowers `wheelHopCount` and `stdDevEt` vs stock suspension; `suspension_wheelie_bars` caps `peakPitchDeg`; `prepped_strip` `stdDevEt < club_strip < no_prep < street`.
   - Layer A parity: engine `crankHp === crankTq * rpm / 5252` at every logged sample; zero free engine HP from any suspension/tire/wheel/chassis part.
2. **`python3 research/08-suspension/build.py` & `node research/08-suspension/check.cjs`:**
   - Rebuilds self-contained offline HTML with zero external URLs; verifies `#build=` round-trip with `07-tuning` and `08-racing`; checks touch targets `>=44px` and zero horizontal overflow at `320px`, `390px`, and `1280px`.
