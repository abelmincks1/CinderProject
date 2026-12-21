# CINDER 05-01 | Torque & horsepower

Engine Lab R1 • 21 December 2026 • Build 02 export v0.4.11 • Git `33f79f247d1ebcbdb949fd7ae365ee5760901e8f`

**Keep the old engine for regression comparisons. Develop the new solver separately.** The existing model predicts modifications relative to advertised output. It cannot independently test its own factory figures. R1 predicts crank work from physical inputs and reports the differences. This is a game simulation and an engineering proposal. It cannot establish safe tuning settings, component limits or failure probabilities for a real engine.

## 1 · Findings that change the design

### A circular power calculation

Read `engine/cinder-engine.js`, lines 65–108, 147–182 and 511–576. The source in this export identifies itself as v0.4.6. The outer package is v0.4.11. All unqualified source ranges below refer to that exact file. Its numbered source is available at the end of the Math audit tab.

```
H_ref = anchor torque × rpm / 5252
m_ref = 0.80 × H_ref                     [g/s, gasoline]
H_clean = H_ref × (m_air / m_ref) × composition
        = m_air / 0.80 × composition     [hp at n > 0]
```

The simplification exposes the fixed conversion. The supposedly independent air term also starts from `m_ref`. A factory LT1 at 6,000 rpm has exactly 455 hp and 364 g/s. In a cloned data object, raising only its factory HP and torque by 10% raised both simulated peaks from 455 to 500.5. The unmodified car still passes because the solver and the test share the same references. Keep this as a data consistency test. Do not count it as independent validation.

**R1 protection against leakage.** The solver has no import from the game data or old engine. Geometry, compression, redline, induction, component sizes and boundary conditions enter the calculation. Rated power, torque, measured output, class and rarity never enter it. Injecting fake ratings into all ten configurations leaves all computed rows identical. Parameter choices were reviewed against these examples during development, so the comparison is in-sample.

### A90 at 23 psi

The unmodified `engine/test.js` uses a reflash on the base map. All three torque peaks occur at 3,600 rpm. Here is what the original engine returns there.

| Original state | psi | Air g/s | IAT °C | λ | Timing vs MBT | Combustion factor | lb-ft |
|---|---:|---:|---:|---:|---:|---:|---:|
| Stock | 16 | 230.31 | 47.04 | 0.78 | −12.28° | 1.0000 | 420.00 |
| Reflash, base | 23 | 269.37 | 56.73 | 0.78 | −14.69° | 0.9571 | 470.14 |
| Reflash, competition | 23 | 269.37 | 56.73 | 0.85 | −14.03° | 0.9969 | 489.68 |

The base result is `269.36662 / 230.31226 × 0.957078 = 1.11937`, or +11.94%. The base controller schedules an earlier reduction in advance, with no reactive retard at that point. Injector and pump demand are only 73.3% and 76.9% of modeled limits. Competition changes mixture and timing together and yields +16.59% on the same air. The original rule requires strictly more than 15% and less than 45% torque gain. It still misses. Decide which map the reference represents and obtain matched logs before changing any coefficient. Switching the test to the easier map would hide the finding.

### Reproduced issues and suggested checks

| Priority | Observation | Action and regression |
|---|---|---|
| High | `build` 113–146 picks the last part for a slot but sums every item's rev delta. Stage 2 plus Dominator allows 6,900 rpm on the LT1. Duplicating the cam ID allows 7,200. Unknown IDs silently disappear. | Reject duplicates, slot conflicts and unresolved IDs before computing stats. Verify permutation invariance and an explicit error on the duplicate fixture. |
| High | `boostAt` 348–349 applies load after `turbo` already applied it. At 50% and 4,000 rpm on the 12 psi LT1 kit, `12 × ((.50−.12)/.88)² = 2.238 psi`. Settled timed and steady paths agree on the double application. | Define separate exhaust shaft power and throttle flow laws. Log both intermediate pressures under 25, 50, 75 and 100% commands. |
| High | `point` 564–576 and 605 report “Fuel trim” with lambda 0.80 commanded and 1.341 delivered on the bare LT1 14-71 at 6,000 rpm. Demand is 154% of injector and 168% of pump budget. No closed-loop air reduction is solved. | Separate requested, delivered and protected operation. Assert conservation and force each supply constraint independently. Compare scanner and output. |
| Medium | `boostAt` 363–374 clamps IAT to at least 20°C. Feeding 0, 20, 40°C charge to the original NA LT1 at 6,000 gives 455, 455, 427.29 hp. | Use one ambient boundary for inlet density, compression, cooling and vaporization. Check cold, hot and high-altitude runs. |
| Medium | `build` 162 and `point` 547–555 apply the default compressor budget of 1.26 g/s per factory hp even to NA engines. `exhaustAt` only charges residual gas for kits. | An NA solver should have no compressor limit. Match equivalent restriction and backpressure cases across stock and kit configurations. |
| Medium | `sweep` 616–620 takes the maximum of the chassis floor and installed rating, then the minimum over four slots. A weaker installed item cannot reduce that floor. `profile` lacks a transmission type while the durability prototype reads it. | Test a deliberately weak clutch and an automatic. Use explicit installed ratings, then preserve the decided caps for worn clutches. |
| Medium | `engine/test.js` reports counts without a failing exit on nonzero counts. `tools/scorecard.sh` checks exit codes and prints only some summaries. The swap loop checks HP only. | Assert both peaks, finiteness of all channels, fitment, and both benchmark tolerances. Deliberately perturb a fixture to prove the runner fails. |
| Low | The part data and compiled catalog both contain 290 entries. The header and older brief say 288. The V0.4.3 trial was removed. | Pin input IDs and hashes. Keep additive trial buffs off. Preserve the catalog without regeneration. |

The files `baseline.cjs` and `baseline.json` in the review kit contain the exact setup, source calculations to six decimals, and sampled evidence. Production files were read in place. Suites ran on disposable copies.

## 2 · What to retain, replace and defer

| Feature | Keep | Replace or isolate |
|---|---|---|
| 05-01 A, H · references | Stable vehicle IDs, original curves and calibration targets | Separate predictions from validation. Test full curves, onset and peak locations as well as maxima. |
| 05-01 B, 05-02 · structure | Slider-crank geometry, pressure and speed dimensions | Replace inferred bore, strength scaled by engine ratings and additive RPM deltas with component inputs. |
| 05-01 C, D, 05-03 · breathing | Air mass, standardized volume, valve lift integration | Remove horsepower-derived reference mass, stacked VE gains and stock-relative restriction cancellation. |
| 05-01 E, F, 05-04 · combustion | Fuel/air accounting, mixture targets, heat of combustion and mechanical loss channels | Calculate work, separate pumping and friction, remove direct shot HP and hidden timing normalization. |
| 05-01 G, 05-05, 05-06 | Caller-owned time, reproducible ramp, explicit warning channels | One session boundary, separate thermal state from wear. Reserve permanent damage and economy rules. |
| 06, 07, 08, 11-05 | Fitment, controller permissions, named build inputs, caller-supplied RPM | Reuse one solver for the dyno, scanner and race. The race must request crank torque at its current state. |

**Decision precedence.** The owner register supersedes the initial plan. 05-D01 requires physical calculation with factory figures used for validation. 05-D02 retains simple profiles with shared specifications. 05-D03 uses mass internally and standardized CFM on screen. 05-D04 stays deferred, including the discarded 14% trial. 05-D05 permits overload with warnings and wear. 05-D06 resets temperatures at session boundaries. R1 uses a provisional overload exposure counter and a manual New session control. Only the direction has approval. No proposed calibration, probability, damage cost, rating, life or session price has been approved by this review.

**Graphify mapping.** `roadmap/project.json` makes 05-01 depend on 05-02, 05-03, 05-04, 06-02, 06-06, 06-07 and 07-02. It feeds 03-02, 05-06, 07-05, 08-01 and 11-05. Preserve these edges. Do not infer runtime integration from graph proximity. 05-02 and 05-03 have partial code despite the roadmap state. No roadmap votes or progress labels changed.

## 3 · Original engine, geometry and part maps

**Reading notation.** n is crank rpm, h = n / original redline, u is load from 0 to 1. Pressure in psi is gauge unless explicitly absolute. `clip(x,a,b)` limits x to the interval. `sat(x)` clips to 0–1. `mix` linearly interpolates with a clipped fraction. “Proposal” means an unvalidated assumption. A mathematical identity and its assumed inputs have different confidence levels.

### Profile and anchor • lines 9–22, 65–108

`hp = real_hp or rated_hp`. `tq = real_tq or rated_tq × hp/rated_hp`. This scales torque when only corrected HP exists. Vehicle data supply displacement and valvetrain. Swaps alone trigger the diesel path. Layout maps supply cylinder count, with four as fallback and two rotors by default.

Missing car redlines use `d=(1+boost/14.7)(1−0.0045×boost×0.45)` and `6500+clip(20×(hp/max(L,0.8)/d−60),0,2500)`. A further floor rounds `5252 hp/(0.91 tq)` upward to 100 rpm. Fallback boost is 11 single, 12 twin/sequential and 9 blower psi. Missing maximum and taper use 1.5× stock. EV limit is 15,500. These are fallback guesses.

The volume identity is sound. `bore_mm = (4×10⁶ L/(π cylinders k))^(1/3)` assumes stroke/bore k of 1.20 diesel, 0.92 OHV, 0.62 above 9,500 rpm and 1 elsewhere. Stroke follows from bore. Compression defaults to 17.5 diesel, 9 rotary, 0 EV, 9.6 boosted, 11 NA. The guessed stroke changes piston speed and force even at the same displacement.

The minimum possible peak-power rpm is `ceil100(5252 hp/tq)`. Rated peak rpm is rounded to 100 and clipped to that floor and redline, falling back to 94% redline for diesel and 91% otherwise. Torque peak rpm is the minimum of peak-power rpm minus 100, the floor-rounded crossover and 53%, 51%, 67% or 70% of redline for diesel, turbo, OHV or other respectively.

Below the torque peak, torque fractions at equal thirds are [0.47 turbo or 0.63 other, 0.72, 0.90, 1]. Up to peak power, interpolate to `5252 hp/n_peak` under a constant-power ceiling. A cam extends that plateau by 70% of the available cam rev increase, then `H = hp × clip(1−0.57x−2.7x²,0.18,1)` with x measured beyond the extended peak in original peak-rpm units. EV uses minimum of peak torque and constant-power torque, tapering beyond 86% redline at slope 1.25 with floor 0.5. These curves interpolate known answers.

### Configuration and tuning • lines 111–146, 188–217

Fitment excludes incompatible and amber parts by name. A single turbo wins over multiple turbos, which win over a blower. Last in subcategory wins for single-slot queries. Stroke delta alters displacement by `stroke_new/stroke_stock`. Rod length is assumed 1.68× stock stroke. Piston and seal compression deltas add directly. Redline is `min(max(stock, unlocked ECU max), stock + positive deltas) + negative deltas`. Chassis capacity defaults to 1.6× chassis torque even after a swap.

Four control points are interpolated over `3h`, clamping at the last cell. Boost by gear stops indexing at gear four. Base, street, competition and manual are enumerated. Fuel, spark, protection and boost ramp controls respect specific ECU unlocks. Without fuel-table permission nonbase maps revert to base. Kits default to a 7 psi spring. Without target permission boost is bounded by the spring and controller range. Default gear 3, spray window 3,000–99,999 rpm, protection on. Preserve permission checks and validate against real hardware maps separately.

### Valve and port flow • lines 29–34, 134–137, 400–409, 511, 516–526

A 48-point sine-squared lift law maps inches × 10 to a linearly interpolated head-flow table at 0.1 inch increments. Multiplying mean flow by duration estimates time-area. The stock row is [65,135,195,250,285,300,302]. Last values for tiers 1–5 are 307, 325, 345, 370 and 390. The source gives no test depression or architecture-specific bench measurements. All rows appear in the numbered source. Beyond the last lift sample, interpolation saturates.

| Cam | Duration, lift in, closing ° | Six breathing multipliers |
|---|---|---|
| Stock | 200, .49, 54 | 1 / 1 / 1 / 1 / 1 / 1 |
| 1 | 212, .55, 57 | .986 / 1 / 1.004 / 1.028 / 1.08 / 1.14 |
| 2 | 222, .60, 61 | .92 / .976 / 1.006 / 1.066 / 1.18 / 1.25 |
| 3 | 232, .63, 66 | .83 / .91 / .993 / 1.09 / 1.32 / 1.43 |
| Boost | 224, .61, 63 | .94 / .975 / .995 / 1.041 / 1.14 / 1.24 |
| 4 | 242, .66, 72 | .75 / .85 / .962 / 1.095 / 1.48 / 1.69 |
| 5 | 254, .72, 78 | .65 / .78 / .90 / 1.079 / 1.58 / 1.92 |

The table index is `(6600h−1500)/1500`. At original redline it reaches 3.4 of 5, so the largest entries do not apply across the ordinary rev range. Closing angle is stored but unused. Cam matching uses the name “boost” or tier. Different names can share one shape.

```
high = sat((h−.25)/.78)
flow = area(cam,head)/area(stock,stock)
breathing = interpolated_cam × (1+.245(flow−1)high)/(1+.31 max(size−1,0) high)
rotary breathing = 1 + portTier × (.055 high − .03(1−high))
raw = m_ref / relative_density_ref × size × breathing × u
kit bonus = clip([.08(flow−1) + .085 if boost cam] × high × psi/(14.696+psi), −.05,.09)
```

Duration and lift already alter area. A hand-shaped cam curve, peak extension, area factor and boosted retention can all credit the same change. On the original LT1 the Stage 3 plus competition case has breathing factors 0.830 at 1,500 and 1.262 at 6,500. Replace the stacking with a single valve-flow path and measure the low-rpm sacrifice.

### Air path and volumetric efficiency • lines 36–45, 169–182, 377–429, 514–556

One reference CFM is `1.204 × 28.317 / 60 = 0.5682 g/s` at 20°C and 1 atm. This is standard volume at a stated condition. Local pipe volume also requires local temperature and pressure. Reference demand `q0 = hp × .80 / .5682` sets stock capacity to 1.30 q0 except charge pipe 1.40. Tier multipliers are [1,1.35,1.70,2.05,2.40,2.75]. Rated downpipes use 0.80 g/s per rated hp and coolers get another ×1.20, both floored by stock. Kit inlets receive ×1.15 when no separate part is fitted. The largest exhaust capacity wins, masking serial restrictions.

`loss_i = weight_i × (local flow / capacity)²`. Weights are .030 each for filter, tube, cooler, throttle and plenum, .020 charge, .140 manifold, .160 exhaust. Turbo downpipe overrides .040 with .100. Charge-side volume and turbo manifold divide by PR. Kit exhaust corrections divide by `1+k(PR−1)`, with k .055 turbo or .115 belt. Belt loss still uses reference volume and scales excess manifold/exhaust loss by the squared reference/current absolute pressure ratio. The latter was selected to improve comparisons.

```
relative density = (1+psi/14.696) × 293.15/(273.15+IAT)
air0 = raw × relative density × (1+kit bonus)
tail psi = 14.696 × (sqrt(1+2×tail losses)−1)
turbine ratio = (1−clip(compressor ΔT/820,0,.40))^(−3.8)
throat psi = 14.696 × .40 × clip((air0/cap−.70)/.30,0,1.2)² for kit turbo
exhaust psi = (14.696+tail psi) × turbine ratio − 14.696 + 14.696 × manifold loss + throat
residual = clip(.055 × (absolute exhaust/intake pressure−1.12) × u,0,.15) for kits
mass = air0 × (1−residual) × clip(sqrt((1+stock loss)/(1+current loss)),.48,1.20)
```

Turbine ratio defaults to one without a turbo. The most restrictive stage then caps mass at `1.5 air0 / worstUse`. Above 92% of kit compressor capacity, normalized mass becomes `.92+.08(1−exp(−z))` with `z=(mass/cap−.92)/.08`. A flag starts at z > .4. Other paths hard-cap at flow capacity. Swept flow in g/s is `1.204 L n/120` for pistons or `/60` for rotaries. Reported VE is mass divided by swept flow and relative density. Reference VE uses inferred reference mass, size and density. VE is mostly an output of the old model.

## 4 · Original induction, fuel and combustion

### Turbo • lines 106–108 and 218–266

Factory spool is `sat((h−.14)/.34)`. Stock pressure fades 15% over the final quarter of redline. Requests up to 2 psi over stock progressively remove that fade. The available ceiling interpolates from maximum at 70% redline to taper at 100%. This can make a higher request change the shape as well as the peak.

For kits let S be supported hp per liter, clipped to 45–650. Rotary displacement doubles here. Sequential, variable, twin and single response factors are .60, .78, .92 and 1. Manifold and downpipe spool shifts are percentages added together. Wastegate capacity is .8× the gate flow rating or .8×.7× supported hp if unspecified.

```
onset = clip((.10+.0006 S) × response,.10,.65) × (1+shift%/100)
spool = sat((h−onset)/(.19+.00038 S))
creep = clip(3(raw/gateCapacity−1),0,5) psi
limit = [min(maximum, request) + creep] × spool
bypass = sat((u−.12)/.88)
target energy = limit × bypass / maximum
```

The response law `new = target+(old−target) exp(−dt/τ)` is useful. Timed inertia is `.12+.23(hp per wheel/900)^.85` seconds. Estimated exhaust is `(raw+.81 previousShot u)(1+previousPsi/14.696)`. Pressure work uses `(PR^.286−1)` relative to 16 psi. Normalized work divides exhaust by `.40 airCap × max(.55,relative work)` and clips to .10–2.4. Rising τ is inertia/work. Falling τ is .20 s under load, .61 s vented or .42 s otherwise below 12% load. Square root of energy proxies shaft speed. Efficiency is catalog or .76 minus `.18(energy−.65)²` and `.09 flowFraction²`, clipped to .49–.80 for kits or .49–.76 factory. Factory uses a reference load estimate. These are response fits without actual turbine maps.

### Blowers and flow limits • lines 160–168 and 268–339

Hardware support comes from kit hp ceilings or 1.5× factory hp. Rated g/s is .84× support, divided by one minus catalog drive fraction for blowers. Belt-driven outer capacity is 1.40× rated. Drive multiplies upper and lower pulley ratios, with gearing only for centrifugal. Rotor pairs in `ROTORS` cover Roots volumes 1–2.9 L and screw volumes 1.6–4.5 L against chosen reference engines from 2.4 to 6.2 L. Unknown drag volumes are back-solved from reference boost and ratio.

**Centrifugal.** Relative speed `s=h × drive`. Request `refPsi × s²`. Shaft fraction `s / sqrt(maxPsi/refPsi)`. Efficiency `clip(η−.13(s−.88)²,.48,.82)`. Parasitic fraction `min(.55, catalogLoss × s² × (.15+.85u))`. Pressure scales approximately with speed squared, but power losses should follow mass and compressor work.

**Positive displacement.** Fill is `sat(.83+.40h)` for screws or `sat(.76+.50h)` otherwise. Reference package factor `clip((1+refPsi/14.696) refLiters/(2 baseRatio rotorLiters),.72,1.08)` often cancels the nominal rotor volume. Divide swept L per turn times package factor by `.5 L × clip(1+.55(breathing−1),.75,1.38)`. Subtract one and multiply by 14.696 for nonnegative gauge request. Both belt types cap head at 145% catalog maximum. Shaft fraction is `h drive/1.13`. Drive fraction is rated loss or .09 times drive, `clip(.45+.6h,.3,1.3)` and `.2+.8u`. Efficiency falls by .12 times squared shaft excess above .95, bounded .42–.82. Factory defaults to .61.

**Compressor intersection.** Kit turbo flow uses `(.83+.17 sat(shaft)) × (1−.09 sat((raw/cap−.79)/.30)²)`. Belt capacity scales with `clip(1+.92(drive−1),1,1.40)`. Available head starts at `14.696 max(0,cap/max(1,raw)−1)`. When exceeded, kits increase that absolute pressure by the estimated uncooled temperature ratio. Near the crossing, subtract `(knee−distance)²/(4 knee)` inside a knee of min(pressure limit, .10×14.696×cap/raw). Efficiency loses up to .055 over 86–102% estimated utilization, floor .44. These smooth numerical transitions approximate missing speed lines.

### Thermal response • lines 341–375 and 510–515

In a timed pull, pressure fill τ is `clip(.045×3000/max(n,500),.018,.15)` seconds. Decay is .025 s. Full lift dumps manifold pressure. Compressor rise `293.15 × (PR^.286−1)/η` is a defensible ideal-gas relation. Tier cooler effectiveness [.68,.72,.76,.80,.85,.92], bare kit .28, factory .71, is multiplied by `clip(.95×rated hp/(raw PR),.53,1)` with a 1 g/s denominator floor and fallback rating 1.55× hp.

For a kit blower, let e = positive shaft excess above 1. Efficiency subtracts `.32 e² + .001 max(Tcase−75,0) + .0008 wear`, bounded .38–.82. Running case equilibrium is the greater of 20°C plus 21°F of rise and `20+.68 ΔT+18 shaft²+170 e²`. The owner’s 21°F rise equals 11.67°C. Heating/cooling constants are 7/24 s. Stopped housing goes to 20°C. Wear per second is `.002 shaft³ (1+120 e²)(1+max(Tcase−80,0)/30)`. Case contributes 10% of its rise. Water injection removes min(33 K, .42 ΔT), and boosted alcohol removes up to 20 K per cooling unit, capped at 60% of remaining heat. The 20°C absolute floor and these rates are assumptions.

Default coolant, oil, charge and transmission temperatures are 88, 92, 20 and 74°C. Thermal output factor loses .012 per degree above 106°C coolant and .006 per degree above 126°C oil, with a .55 floor. It applies to protected combustion engines and always to EVs. Reference IAT uses .29 of compressor rise, factory blower efficiency .61 or the factory turbo curve. Relative density follows the ideal gas ratio.

### Fuel and nitrous • lines 51–56, 126–133, 155–159, 461–496, 557–568

Fuel tuples are stoichiometric AFR, MJ/kg, g/cc, timing bonus and preferred lambda. Gas [14.7,43,.745,0,.88], methanol [6.45,20,.792,9,.84], diesel [14.5,42.6,.83,0,1.38]. E-blends linearly interpolate gas to [9,26.8,.789] using the fraction parsed from a two-digit name. Bonus is .45 degrees per octane unit above 93, preferred λ is .88−.03×fraction. Density, LHV and AFR need consistent mass versus volume fractions.

```
stock need = .86 × hp / (diesel 16.2 or gasoline 12.7)
injector budget = cc/min × injector count × density × .88 / 60
pump budget = L/h × 1000 × density × .92 / 3600
effective pump = budget × clip(1−.007 max(psi−12,0),.5,1)
demand = air g/s / (AFR_stoich × λ)
fuelRatio = 1/max(1, injector demand/budget, total demand/effective pump)
```

Stock budgets instead use need × 1.23 or 1.27, scaled by density relative to .745 or .83. A rotary gets two injectors per rotor. The .88 and .92 reserves and .7%/psi drop need injector and pump curves. Reported duty is demand divided by this already reduced budget, not electrical duty.

Factory λ is .78 turbo, .80 blower, .88 NA. Manual adds .01× trim and interpolated table to best. Competition subtracts .03 on boost. Street adds .02 then subtracts .04 on boost. Base preserves the original boosted target plus fuel shift, otherwise subtracts .08 when above .5 psi. Clamp to .66–1.15 or 1.1–1.8 diesel. Delivered λ is requested divided by max(.01,fuelRatio).

Nitrous requires >85% load inside the rpm window. Stage index uses normalized rpm over at least 500 rpm or a time ramp with an unlocked controller. Final 20% bottle gives up to 10% fade, 4% with heater. Available shot is bounded by remaining bottle seconds × nominal hp / dt. Extra fuel uses .81 g/s equivalent oxidizer per shot hp divided by AFR and λ. Dry shares injectors, wet bypasses them, both share pump. Failed supply cancels the shot. Drain seconds = dt × actual/nominal shot. Keep resource and plumbing rules. Replace additive shot hp with oxygen mass and matching fuel energy before integration.

### Timing and output • lines 46–55, 430–459 and 569–576

```
I = PR × (CR/10)^1.3 × ((273.15+IAT)/313.15)²
knock line = −9.1 ln(I/.70) + bonus
factory τF = min(−4, stock knock line − 2)
extra = clip(mass/(factory peak torque × n/5252 × .8 × size) − 1,0,3)
residence = .95 extra × sat(2(.72−h))
```

All τ are relative to best torque timing. Stock enrichment adds 12° per unit λ below .88. Current bonus uses the fuel bonus, .35° per ignition tier and 12° per unit richer than fuel optimum, less shot/120, 20° per extra lean λ when unprotected, and residence for gasoline kits. Manual uses τF plus timing and table. Competition chooses min(−1, line−.5) clipped −30–0. Street advances factory up to 1.5° by fuel, capped at line−1.5. Base takes min(factory, line−2 with another 2° removed for kits or CR increase >.05). Diesel keeps τF.

Excess is positive timing beyond the line. Knock = excess × load, except diesel or zero load. Protection pulls full excess. `spark(a)=1−k a²` with .0006 on the retarded side and .0015 advanced. Mixture factor is `1−3(λ−best)²`. Divide each by its factory factor. Multiply by `1+.022 ΔCR` and `1−k knock` using .008 protected or .022 unprotected, clamp .48–1.15. Kit ignition also loses .065 per unit extra above 1.85+.16×ignition tier, floor .78. Multiple penalties can describe the same lost combustion.

```
drive = (1−current loss)/(1−reference loss)
composition = clip((LHV/stoich)/(reference LHV/stoich),.95,1.06)
hp = (H_clean × drive + shot) × efficiency × ignition × fuelRatio × thermal × boostGuard
tq = hp × 5252 / n
```

Reference loss is .09 times the factory blower speed factor or zero. An unlocked protected turbo exceeding request by 2 psi gets .90 boostGuard. That directly cuts output while measured pressure remains. At zero rpm a non-EV returns stopped values. 5252 is a rounded unit conversion, not a tuning coefficient. Do not carry over factory divisors, category bonuses or the retired 14% experiment.

## 5 · Original stress, time and alternate engines

### Strength and loads • lines 24–28, 147–154, 509, 577–607

Read columns as stock through tier five. They are lookup proposals. BMEP is mean work per displaced volume. It does not measure peak firing pressure or fatigue life.

| Channel | Six original values |
|---|---|
| Block BMEP bar | 17.1 / 21 / 28 / 41 / 44 / 64 |
| Piston g | 562 / 555 / 550 / 531 / 558 / 595 |
| Piston bar | 16.4 / 18.4 / 23.8 / 29.5 / 40 / 54 |
| Piston speed m/s | 21.2 / 21.8 / 24 / 25.8 / 26 / 27 |
| Rod g | 627 / 659 / 650 / 684 / 490 / 785 |
| Rod bar | 17.4 / 20.5 / 27 / 37 / 39 / 60 |
| Rod tension kN | 23.6 / 25.4 / 28.2 / 35 / 33 / 40 |
| Crank mass proxy | 23 / 23 / 24 / 25 / 20.5 / 28.5 |
| Crank N·m | 640 / 740 / 995 / 1470 / 1700 / 2220 |
| Crank rpm | 7100 / 7500 / 8050 / 8500 / 9200 / 9150 |

```
T_Nm = 1.355818 × T_lbft
BMEP_bar = .04π T_Nm / L    (rotary convention .02π)
mean piston speed = stroke_mm × rpm / 30000
rod inertia kN = m_rec × radius_m × (nπ/30)² × (1+radius/rod_length) / 1000
spike = 1 + .035 knock + .14(1−fuelRatio) if lean term is unprotected
```

Family pressure scaling is max(1, stock BMEP/12). Reciprocating mass is piston plus one-third rod mass, times `clip(stock liters per cylinder/.7,.17,1.8)` and converted to kg. Rod limit scales by max(1, reference inertia/20) using .771 kg, radius, stock angular velocity squared, mass scaling and 1.298 rod geometry. Piston speed allowance scales by max(1, original peak speed/19.5). Crank allowance scales by max(1, factory N·m/532), with stock floor 1.5× original torque. Crank speed uses `sqrt(23/massProxy) × max(1,redline/6600) × oldStroke/newStroke`. Cam speed reference is redline+250+camRev.

Keep the largest demand/capacity ratio per component. Crank and cam speed ratios are squared. Block, piston and rod compression use spike-adjusted BMEP. Shaft fraction and pre-loss airflow set drive stress. Fuel uses maximum demand ratio. Coolant and oil divide by 119 and 140°C. Except fuel, divide by `.75+.25 condition/100`. Rotary seal load takes the larger of .9h² and BMEP over 1.24× stock, then applies spike and divides by `1+.06(portTier+2 sealTier)`. EV uses the largest of torque/1.18×stock torque, coolant/118 and .89h. Separate mechanical warnings from power. These are game indicators.

### Time and durability • lines 608–672 and engine/cinder-durability.js

Static sweeps sample every 100 rpm plus the exact end, recording independent peak locations, first guard occurrence and maximum stress. `step` clones state, substeps to ≤10 ms and integrates shaft, pressure, bottle, housing and blower wear. `ramp` defaults to 1,200 rpm/s and 20 ms output. It limits duration to 120 seconds and rows to 12,000. Keep serializable state and independent callers. Repeated point samples cannot stand in for transients.

The separate concept file, lines 29–116 and 118–185, fixes dyno thermal inputs and uses one wear point per loaded dyno visit or race. Lost races halve loss. Race overload streak adds 2% per consecutive overloaded race to 20% maximum. Ten hot seconds add 10%. Hazard increment `dt × .004 × excess² × (1+wear/25)` maps to `1−exp(−hazard)`. Sampling it again after per-step failure sampling would double count risk. Decided clutch caps remain 20% lost holding torque and 1.25 points/session. Other values await review.

Road coolant gain is .52× crank kW + 1.5×liters×h, oil .08× crank kW plus a quarter of that idle term. EV uses .09× power for coolant. Capacities in kJ/K are 40+20L, 40+8L and 30. Radiator UA is 3.6 times (1+.035×stat), airflow .35–1 at 60 mph, and thermostat .15–1 between 86 and 94°C. Oil exchanges at 1.4 kW/K with coolant and .12×airflow with ambient. Transmission heat is 3.5% manual or 9% auto, cooling .05+.35×airflow. Soak target uses 10% of coolant rise and 35% of remaining charge rise after cooler correction. τ = 30+90/(1+mph/15) seconds. Soak loses .0015/K above 2 K capped at .04. Optional derate at condition <95 uses .0016 per point capped at .12 and is disabled. The concept's flat dyno and the shared engine's dynamic housing differ. R1 treats each completed pull as heat-bearing within a manual session, pending review.

Repair quote lines 222–251 use 40% of basis times worn fraction with $20 minimum and a 1.5× failed surcharge. Thus a failed zero-condition item can cost 60% of basis. Confirm that exception before building a shop. No money, real damage, clutch model or repairs run in R1.

### Why the interfaces disagree

**Legacy Sim Lab.** `game/sim/sim_engine.py` 237–291, 373–498 and `game/web/sim_lab/engine.js` 104–247 build a Gaussian-like baseline `.62+.38 exp(−((n−.62red−.35Δ)/(.45red))²)`, carry the peak through .7Δ, then drop over 1,500 rpm to .2. Normalize to stock hp and divide stock boost back out. Factory boost starts at 2,200 over 1,500 rpm. Kit onset uses displacement bands and layout factors. Full boost arrives at 1.35× onset, then falls by 20% or 50%. Blower pressure scales as drive^1.1. Breathing saturates as `35(1−exp(−pct/35))`, crank percentage ×.9, shape bias ×.35 clipped −5 to +3%. Air caps use 1.4× boosted or 1.9× NA hp and 3.5× part percentages. Injector budget uses cc/min ÷10.5 ×.85 × count / BSFC, pump uses L/h ×1.63 ×.75 / BSFC with BSFC .50/.60/.65. Excess power survives soft limits at 25% air, 10% protected fuel or 60% unprotected, 20% ECU. Heat factor bottoms at .8. Timing removes 1.2% per degree. Driveline slip uses capacity ratio floored .5 raised to .8. Failure risk scales excess over 105% by 3 and perk reduction. Retain fitment. Retire this separate HP pipeline only after parity and save migration.

**Engine Studio.** `engine_studio/model.js` 117–156, 215–335 also infers .80/.85 g/s per hp. It uses a different stock restriction sum, .48–1.16 path correction, 4.8° changed-build reserve, .32°/psi, 2.4°/compression point and .095°/K knock sensitivity. Legacy cam index 111 adds .025×psi/14 to output. Spark factor is `1+.002a−.001a²`. Mixture factor is `1−1.25Δλ²`. Oil pressure uses `(1.2+4.2 min(1,1.8h))(1−.009 max(oil−105,0))` clipped .3–6. Wheel output subtracts selected loss and up to six points of transmission heat loss above 110°C. Per-sweep wear averages .17 times an overload factor starting at .85 with 25× squared excess and temperature/knock corrections. Eight-second bottle use, end-of-pull heat, and approximate shift recovery differ from timed integration. Its CFM is based on raw upstream flow. The shared module reports delivered mass. Preserve the UI and translate the input IDs before comparing results.

## 6 · R1 replacement model and physical assumptions

### Engine cycle and units

This is a reduced-order four-stroke spark-ignition solver. It integrates a finite heat-release profile and solves a coupled flow balance at each RPM. It does not integrate cylinder pressure and valve waves at every crank degree. All tunable constants in this section are proposals. The base geometry, port and fuel examples are estimates. They are not measured builds, real ECU maps or manufacturer specifications.

```
A = π B² / 4                    [B and stroke S in m]
V = N A S                       [total displacement m³]
f = rpm / 120                   [four-stroke cycles/s]
Q = V f                         [swept m³/s]
ω = 2π rpm / 60                 [rad/s]
W_brake = P_brake / f           [J per 720° cycle, all cylinders]
T = W_brake / 4π                [N·m]
BMEP = W_brake / V              [Pa]
HP = T ω / 745.699872           [mechanical hp]
```

One lb-ft = 1.355817948 N·m, so the crossover is approximately 5252.11 rpm. The two curves need only cross there when plotted on a common numerical scale in these units. Brake specific fuel consumption is `3.6×10⁹ × kg/s / watts` in g/kWh, undefined when brake power is nonpositive. Brake efficiency is shaft power over delivered fuel energy. R1 shows net drag where losses exceed work.

### Charge, valves and pressure

`ρ = p/(R T)` with absolute Pa, K and R = 287.05 J/kg/K. 1 psi = 6,894.757293 Pa. Standard flow is `kg/s × 60/(ρstd × 0.028316846592)` using dry air at 293.15 K and 101,325 Pa. Corrected compressor flow uses its own reference 288.15 K and 101,325 Pa. A fixed mass flow has one SCFM value even as manifold volume changes.

Define normalized cylinder volume with clearance `v_c = 1/(CR−1)`, crank angle θ from top dead center and rod/radius l = 3.36. `v(θ) = v_c + [1−cos θ+l−sqrt(l²−sin² θ)]/2`. Closing angle is degrees after bottom dead center. Advance subtracts from it. R1 defines profiles as deltas from each architecture's seat specification. No tier adds output.

| Profile | Duration Δ° | Lift Δ mm | Closing Δ° |
|---|---:|---:|---:|
| Standard | 0 | 0 | 0 |
| Street | 10 | 1.0 | 5 |
| Sport | 22 | 1.9 | 12 |
| Race | 36 | 2.8 | 21 |
| Boost | 16 | 1.6 | 7 |

At 48 lift midpoints take the smaller of curtain area `π d Lmax sin²(πx)` and throat area `π(.86d)²/4`. Average, multiply by intake valve count, discharge coefficient .66 single or .73 multiple, port area setting, duration/720 and cylinder count. This time-weighted area is a surrogate. Production should use measured flow versus lift with pressure and temperature metadata and independent exhaust timing.

```
a = sqrt(1.4 R T)
trapped fraction = v(180° + max(0,closing−8 n runnerLength/a)) − v_c
U = Q × 720/(N runnerArea duration)
resonant n = 120a/(4 runnerLength × 6)
d = (n/resonant n−1)/.27
wave pressure = .5 ρ U² G (1−d)/(1+d²)
Δp = .5 (m/valveArea)²/ρ + .175 (m/effectiveRunnerArea)²/ρ
p_fill = max(.10 p0, p_manifold (.32+.68 load) − Δp + wave pressure)
```

The phase delay 8 corresponds to a proposed 4/3 acoustic transit at 6n degrees/s. Sixth harmonic, width .27, valve coefficients and wave gain G = 1.2 turbo, 3.5 single-valve or 5.6 multivalve otherwise are empirical. Clamp wave pressure to +22% manifold on the high side and −20% on the low side, then multiply by load. The .32 throttle floor avoids modeling idle. VE is delivered mass divided by Q times manifold density.

Residual fraction is `v_c max(0,p_exhaust/p_fill−1) T/1000`. Fresh demand is `Q p_fill/(R T) × max(.1,trapped−residual)`. Cap at the sonic mass flux `A p sqrt(1.4/(RT)) (2/2.4)^3`. Bisection uses 26 iterations over 0–6× ambient swept mass. The gas state, compressor and exhaust are recomputed at every step. Residual above .01 g/s signals a solver warning. This is a scalar quasi-steady balance. Partial load, flow reversal and resonance need independent tests.

### Induction and exhaust work

R1 has one NA path, five turbo examples and two belt drives. Values are hypothetical aggregate maps for the whole engine, not individual wheel measurements.

| Map | Corrected kg/s | Head ceiling psi | Nominal η | Response s |
|---|---:|---:|---:|---:|
| Compact twins | .28 | 24 | .70 | .20 |
| Compact single | .36 | 28 | .71 | .22 |
| Street single | .56 | 32 | .74 | .32 |
| Large single | .82 | 38 | .76 | .49 |
| Race twins | 1.19 | 44 | .75 | .56 |
| Roots | .60 | 25 | .63 | Direct |
| Centrifugal | .84 | 35 | .76 | Direct |

Corrected flow ratio `r=m sqrt(T0/288.15) × 101325/(p0 capacity)`. Available head is `headMax × max(0,1−r³)`. Turbo response target is cubic smoothstep `x²(3−2x)` with x = sat((unboosted corrected fraction−.066)/.233). Use current target for steady cases and exponential relaxation for timed pulls. Turbo request is shaft fraction × setting. Centrifugal request is `setting × (n drive/(6500×2.1))²`. Both are multiplied by load and bounded by available head. This is a flow map proposal. It lacks speed, surge and wastegate data.

Roots delivery = `rotor m³/turn × drive × n/60 × ρ0 × (.92−.19 exp(−n/2100)) × load`. Gauge head is `p0 (delivery−m)/(.10 unboosted mass)` clipped from zero to available head. Excess is bypassed. This leakage approximation needs rotor maps.

```
η = clip(η0−.26(r−.66)²−.05(head/maxHead−.6)²,.45,.82)
T_out = T0 [1 + ((p_manifold/p0)^(2/7)−1)/η]
T_charge = T_out + cooler effectiveness × (T_core−T_out)
P_comp = m_air × 1005 × (T_out−T0)
P_belt = P_comp / .94   for either belt drive
```

NA picks up 6% of coolant-to-ambient temperature difference. Exhaust area = .32 N × runner area × area setting. Tail pressure adds `.5 (1.07m/area)²/ρ_hot` to ambient at assumed 1,000 K. Turbo extraction fraction is `P_comp/(1.07m × 1150 × 1000 × .68 × .96)` clipped 0–.55. Exhaust pressure is tail times `(1−extraction)^(−1.33/.33)` plus `.33 p0 r²` for turbo throat restriction. Assumptions include 7% extra exhaust mass, heat capacities in J/kg/K, turbine efficiency .68 and shaft .96. A turbo pays through pumping. Only a mechanically driven compressor debits crank work directly. Exhaust energy and valve timing remain approximations.

### Fuel, heat release and work

R1 gas, E50 and E85 use respective arrays [14.7,43,745,93], [11.77,34.67,767,99], [9.81,29.11,782.4,105] for stoich AFR, MJ/kg, kg/m³ and a game octane index. Injector mass rate = cc/min × 10⁻⁶ × N × density/60, pump = L/h × .001 × density/3600 × clip(1−.008 boostPsi,.50,1). Fuel is the minimum of request, 90% injector budget and available pump. `λ_actual = m_air/(stoich × delivered)`. Burnable fuel is bounded by m_air/stoich. This prevents extra-rich fuel from contributing energy without oxygen. The simplified injector boundary omits direct-injection window and fuel-rail pressure dynamics.

```
CR_effective = v(180°+closing)/v_c
T_end = T_charge × CR_effective^.31
p_end = p_fill_bar × CR_effective^1.31
I = (p_end/30)^1.25 exp[4800(1/675−1/T_end)]
    × sqrt(4000/n) exp[−.065(octane−93)+1.9(λ−.88)]
retard request = clip(7 ln(max(I,10⁻¹⁰))+9−commanded CA50,0,28)
```

These numbers and the polytropic exponent are a transparent screening proxy only. Protection delays the median burn angle by this amount. With protection off it reports risk. There is no random destruction. CA50 is the angle at which half the charge has burned, not the ignition angle. A command nearer top dead center can still appear too favorable because negative compression work and pre-ignition are simplified.

Heat packets follow a raised-cosine cumulative burn. Use 40 midpoint fractions x = (j+.5)/40 and width `34+.002n+18 abs(λ−.88)` degrees. The release angle is `CA50+width(acos(1−2x)/π−.5)`. Expansion to bottom dead center at fixed γ=1.32 recovers an ideal fraction `1−[v(angle)/(1+v_c)]^.32` per packet. The average gives the cycle term. Instantaneous release at TDC reduces to `1−CR^(1−γ)`. This is idealized expansion, not a measured burn law.

```
mix = clip(1−1.6(λ−.88)²−.8 max(0,λ−1.12),0,1)
gross watts = burnable kg/s × LHV J/kg × .98 × (1−wall loss) × mix × cycle
friction bar = .42 + .024 meanSpeed + .0016 meanSpeed²
friction watts = friction bar × 10⁵ × Q
pumping watts = (p_exhaust−p_fill) × Q
brake watts = gross − friction − pumping − belt
```

The .98 completion term, default 20% wall loss, mixture curve and friction polynomial are visible proposals. They have physical roles but no measured calibration in this export. Candidate pumping can be negative with positive intake work. The estimate needs measured motoring and gas-exchange loops. No global reward factor was added.

### State, limits and repeatability

Steady preview samples 1,000 rpm to the redline every 100 rpm. Run dyno uses equal steps of at most 20 ms at the selected speed ramp. Each pull begins with unspooled shaft and retains the engine's session temperatures. Cool 30 s relaxes core toward ambient with τ = 12/.85, coolant toward 88°C at 40 s and oil toward 92°C at 65 s. New session restores 88/92°C and ambient core for all profiles. Changing ambient also resets the selected engine's thermal state. This is one proposed interpretation of 05-D06. Heat is tracked by engine profile for this open page. The decorative piston motion and optional audio are illustrative.

During a pull, heat capacity is `44+18L` coolant, `15+5L` oil, 12 core, all kJ/K. Coolant receives .27 of fuel power less gross indicated output, plus .8 kW/K oil exchange. Rejection scales as `.50L × max(0,Tcoolant−Tamb) × sat((Tcoolant−86)/9)` kW. Oil receives .72 of friction and loses .03 kW/K to ambient plus oil exchange. Core receives `1.005 m_air (T_out−T_charge)` kW and rejects .85 kW/K. Step temperatures by net kW × dt / capacity. These simplified reservoirs do not describe complete engine heat rejection. Oil temperature is diagnostic here. There is no transmission thermal branch.

BMEP and piston speed warnings use profile-specific limits. Forged multiplies these proposed ratings by 1.65 and 1.15 and never modifies shaft output. Wear index accumulates `dt × max(0,largest ratio−1)²` in equivalent seconds per engine on completed pulls. Ten seconds at 120% adds .40. This is a continuous overload exposure signal. It survives New session during the current page visit. It does not map to remaining life, charge a fee, persist damage or cause a failure. Stop discards an incomplete trace. Run log retains up to 20 completed pulls in browser storage where available. JSON export contains starting state and traces. No cloud save, paid visit or shopping rules are activated.

## 7 · Reproduction, measurements and remaining gates

### Read the opening build at 4,500 rpm

Choose LT1 · Street turbo, keep its default 10 psi and 93 gasoline, and inspect 4,500 rpm in steady preview. The 6.16 L geometry draws 413.28 g/s or 727.25 SCFM at 35.96°C. With λ .84, demand is 33.47 g/s. Fuel energy is 1,439.2 kW. Gross indicated output is 658.59 hp. Gas exchange costs 7.57 hp and friction 32.72 hp. The turbo receives compressor work through the exhaust. There is no belt charge. Result is 618.30 hp from 12,295.13 J/cycle, 721.64 lb-ft and 19.95 bar BMEP. Numerical rounding explains tenths in the display.

**Try a controlled comparison.** Pin the preview, change only internals to Standard and open Load. Power traces should coincide while the warning margin changes. Then select the base 2JZ-GTE, pin it and change the cam from Standard to Race. Inspect low and high RPM separately. Lastly select 2JZ · E85 single, start a new session and run twice. The 25 psi request can exceed delivered boost. The first timed sweep reaches about 19.95 psi and 547.3 hp. Repeating after a new session reproduces the original pull. This fixture is not the older 6766 benchmark.

### Stock comparison • steady, 20°C, 101.325 kPa

These are base setup sweeps, not workshop presets. The two extra 5.3 LS and LSA profiles are sandbox examples. Eight dashed overlays are actual unmodified shared-engine stock sweeps. Ratings for the N54 and A90 use Build 02's corrected references. Overlay comparison uses nearest samples. Its peak delta compares independent maxima.

| Profile | Prior hp | R1 hp | Error | Prior lb-ft | R1 lb-ft | Error | Peak hp rpm old → R1 | Mean absolute torque gap |
|---|---:|---:|---:|---:|---:|---:|---|---:|
| LT1 | 455 | 455.0 | −0.002% | 455 | 458.5 | +0.8% | 6000 → 6600 | 41.8 |
| LT4 | 640 | 685.9 | +7.2% | 630 | 634.7 | +0.7% | 6400 → 6300 | 66.4 |
| 2JZ-GTE | 320 | 316.4 | −1.1% | 315 | 354.9 | +12.7% | 5600 → 6100 | 32.5 |
| N54 | 325 | 334.3 | +2.9% | 330 | 342.9 | +3.9% | 5800 → 6200 | 22.4 |
| B58 | 385 | 416.8 | +8.3% | 420 | 442.7 | +5.4% | 6000 → 6700 | 39.5 |
| Coyote | 460 | 446.5 | −2.9% | 420 | 397.4 | −5.4% | 7000 → 7500 | 21.0 |
| F20C | 240 | 228.0 | −5.01% | 153 | 152.2 | −0.5% | 8300 → 8400 | 7.9 |
| LS7 | 505 | 511.5 | +1.3% | 470 | 502.6 | +6.9% | 6300 → 7000 | 63.3 |

All eight peak HP values are within 10%, four within 5% on unrounded values. Seven peak torque values are within 10%. These compare two simulations. In particular the LT1 matches peak HP while differing by 41.8 lb-ft on average over the curve. Do not tune back to the old interpolated shape. Obtain RPM-indexed dyno data, consistent power basis, ambient conditions and matching hardware. Seven of eight R1 peak power locations are later than the old curves. Prioritize high-speed breathing and the 2JZ low-speed response before broadening the catalog.

### Original modified-build benchmarks

The following are original `engine/calibrate.js` results, using the original targets and unrounded internal comparisons. Some targets are proxies from wheel-to-crank conversions. R1 has no exact part adapter for these 16 builds. Do not award the new solver their pass rate.


| Original case | Sim hp | Target | Error | Fitment note |
|---|---:|---:|---:|---|
| C6 Z06: long-tubes, exhaust, tune | 542 | 560 | -3.3% |  |
| Camaro SS: intake, long-tubes, cat-back, tune | 484 | 505 | -4.2% | AMBER Carbon Cold Air Intake |
| Camaro SS: Stage 2 cam, tune | 509 | 510 | -0.1% |  |
| Camaro SS: heads, cam, bolt-ons, tune | 605 | 610 | -0.7% | AMBER Carbon Cold Air Intake |
| Camaro SS: 3.0L twin-screw kit | 711 | 690 | +3.1% |  |
| Camaro SS: single 6766 turbo at 12 psi | 748 | 720 | +3.9% |  |
| Camaro SS: 14-71 on E85, built | 972 | 1000 | -2.8% |  |
| Camaro SS: 150 wet shot | 599 | 600 | -0.1% |  |
| A90 Supra: Reflash, 21 psi | 437 | 420 | +4.0% |  |
| A90 Supra: stage 2+ (DP, intake, E50, pump) | 507 | 475 | +6.7% |  |
| 335i N54: tune, downpipe, FMIC, 18 psi | 415 | 410 | +1.2% |  |
| A80 Supra: stock twins at 17 psi | 408 | 430 | -5.0% |  |
| A80 Supra: 6766 single at 25 psi, E85 | 651 | 700 | -7.0% |  |
| STI GD: tune, 21 psi, DP, intake, fuel | 348 | 370 | -5.9% | AMBER Cold Air Intake |
| STI GD: stock ECU, intake, exhaust, FMIC, DP, 17.4 psi | 343 | 340 | +0.8% | AMBER Cold Air Intake |
| R34 GT-R: stock turbos at 16 psi | 360 | 360 | +0.0% |  |

Original suite • 16/16 within 10%, 12/16 within 5%, largest deviation 7.0%. A rounded −5.0% can be outside the unrounded 5% band. Only eight are non-Camaro/non-Z06 builds. Several intakes are amber. A nominal part list is insufficient without effective fitment.

**Induction comparison correction.** `engine/calibrate-induction.js` reports an older and a current column. Current errors are −3.5%, −11.9%, −9.9%, −15.4% and −21.1% with the P-1X proxy at 8.5 psi, or −23.0% using 7.6 psi. The roadmap's −20.9% and −22.7% are the archived engine. The last two readings are one D-1X proxy, so 2/5 comparisons pass. A gear search matches peak pressure, not the pressure trace or the hardware. The Mustang baseline and tune need verification. Do not fit a general multiplier to those data.

**Twin turbo ratio.** `engine/check-boost.js` compares a 6.2 L game engine with a 6.0 L source. At 25.3 psi, `(1411.3/581.2)/(1435/529)−1 = −10.5%`. The absolute peak difference is only −1.65%. Normalizing to different NA outputs explains the gap. The wet 100 shot gives +98.3 hp. That single peak does not validate bottle behavior.

### Test coverage and next steps

All 16 original commands exited successfully on copies. These were the eight `engine/test*.js` files, four calibration or comparison scripts, both Python suites, lab smoke and Engine Studio. The previous Studio timeout is resolved. Its 4,608 bottom-end sweeps and simulated UI tests completed. Shared rules and both Python suites printed zero problems. Shared rules still have one separately counted calibration miss. Some archived suites deliberately exercise earlier modules.

`verify.cjs` checks 77,058 steady and timed rows across ten base cases and a 10 × 8 × 5 × 3 grid of profile, induction, cam and fuel. Maximum absolute solver residual is below .00034 g/s. Tests check numerical finiteness, fuel and energy bounds, unit conversions, pressure and torque calculations, independence from rated outputs, identical power from strength-only changes, overload, repeatability, ambient, cam effects and cooling. These verify the equations as implemented. They do not establish dyno accuracy or cover every slider combination.

**Next validation order.** First bench-measure or source valve lift, port flow, pressure versus pump delivery, compressor and turbine maps. Compare matched rpm points for the 2JZ, LT4, B58 and LS7 under consistent load. Split fit and holdout cars before updating coefficients. Then add explicit part adapters, re-run all 16 modified cases with identical inputs, and preserve ≥12/16 within 5% and 16/16 within 10%. Keep the existing stock tests active on the archived path. Set independent acceptable tolerances for full-curve error, peak-rpm error and turbo response before any migration.

Preserve `build, point, sweep, initialState, step, ramp` through an adapter. R1 currently accepts its own typed configuration. Do not replace the legacy API directly. Add rotary, diesel and electric models, nitrous oxidizer balance, fitment and ECU permissions before full parity. Compare a replayed state and RPM trajectory across lab, dyno and racing. A steady-state curve and a transient sweep are different experiments. Review D-P6, D-P8 and D-WEAR before permanent saves or failure logic. Maintain the paid-visit, unlimited pulls, owned swaps and exit-to-buy design in the gameplay layer. This engineering bench is free.

## 8 · Source guide and confidence

**Project evidence.** Original export `CINDER-b02-v0.4.11-export.zip` SHA-256 `51412811636fa8a46d16c47eaa1374557b54f5b021aa600d9472d70c63693858`. Stable decisions come from `CINDER-05-decisions.md`. The original plan is subordinate. Read `docs/POWER-PROGRESSION-v044.md`, `docs/ROADMAP.md` and `docs/CALIBRATION-v041.md` for historical assumptions. The package carries a text copy of the original engine for line reference only, the full R1 source, reproduction scripts, captured numerical cases and test logs. No original repository history, game source or roadmap status was modified.

**Engineering basis.** The linked references support the general equations and limitations. They do not validate any CINDER-specific map, cam table, rating or game coefficient.

[MIT 2.61 • Intake and exhaust processes](https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/6ec38b3fc5493e328115e0a49a565f35_MIT2_61S17_lec8.pdf) covers breathing, restrictions and pumping work.

[MIT 2.61 • Spark-ignition combustion](https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/f8aec73c2e9233c4e8e3674d77428483_MIT2_61S17_lec9.pdf) and [knock](https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/35c1c5bbf304c0f41e1de0cec0b0ee85_MIT2_61S17_lec10.pdf) explain burn evolution and end-gas autoignition.

[NASA Glenn • Compressor thermodynamics](https://www.grc.nasa.gov/WWW/k-12/VirtualAero/BottleRocket/airplane/compth508.html) describes pressure ratio, compressor efficiency and work. [Mass flow rate](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/mass-flow-rate/) provides the mass continuity basis. [Engine thermodynamic analysis](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/engine-thermodynamic-analysis/) describes the ideal Otto cycle and its limitations.

[MIT Energy Laboratory • On the Road in 2020, p. 73](https://www.web.mit.edu/energylab/www/pubs/el00-003.pdf#page=73) relates indicated work, mechanical loss and brake mean effective pressure.

