# CINDER 05 • Engine Lab R2

21 December 2026 • 05-03 → 06 → 05-02 / 05-05 / 05-06 → 05-01 H

**Development build for game design.** R2 uses one four-stroke spark-ignition model across the garage examples, dyno, scanner and replay. All part dimensions, cam cards, flow maps, limits and thermal constants are provisional. Use the outputs only in CINDER.

## What changed and how to test it

**Start with the naturally aspirated LT1.** In Setup, choose LT1 · Camaro SS from Base configurations. Pin the curve. Choose Sport · Stage 2 under Cam & cylinder heads. At 1,500 rpm the revised cam gives up about 40 lb-ft. At 6,000 rpm it gains about 25 lb-ft. The power peak moves 500 rpm higher without changing the rev limit.

**Next, use LT1 · 6766 E85.** Run the dyno, pin it and switch to Small billet. Start a new session between pulls to compare the same thermal conditions. The smaller compressor builds pressure earlier and runs out of flow earlier. The Boost chart plots actual outlet pressure and the request. Scrub the high end to find the limiting mechanism and inspect the rotor work balance. The label under the graph identifies the condition at peak power. The scanner follows the cursor.

**Then change only the internals.** On the same 6766 setup, Standard and Forged both return 825.5 hp in a fresh timed pull. The highest load falls from 124.8% to 97.0% of the relevant capacity. The overload index drops from 0.178 to zero. The crank receives no extra work from stronger parts.

**Finally, use Math audit.** Load a test to inspect a fresh steady curve against a built-in reference. Modified cases overlay their stock R2 engine. The target is a single crank-hp estimate and has no invented curve. R1 and v0.4.11 overlays are archived observations. R2 logs are separate so old pulls cannot silently acquire different physics.

## Shared calculation and ownership

| Subsystem | Supplies | Only place that charges this cost |
|---|---|---|
| Cam, valves and runners | Effective area, trapped charge, flow and residual gas | Filling and exchange work |
| Turbo | Compressor pressure, heat, manifold backpressure, shaft energy | Exhaust pumping through turbine inlet pressure |
| Driven blower | Pressure, shaft speed and heat | Belt power including drive inefficiency |
| Injection and combustion | Delivered lambda, released heat, phasing | Heat release and finite expansion |
| Mechanics | Component load ratios and exposure | No direct output adjustment |
| Calibration | Shared estimates and explicit geometry or setup values | No final hp or torque scaling |

For every trial air mass in kg/s, R2 solves the pressure source and actual fuel supply, exhaust mass and turbine work, then evaluates valve flow and engine demand. A bisection over air mass closes that loop. A pressure solve takes over if the inlet chokes. The same point function drives the steady 100 rpm grid and timed sweeps with steps no longer than 20 ms. A steady curve holds thermal state fixed and assumes the shaft has settled at each RPM. A timed pull starts with the rotor stopped and carries energy and temperatures forward.

The energy ledger uses one definition of mass. SCFM = 60 × kg/s ÷ (101325 / (287.05 × 293.15)) ÷ 0.028316846592. Display air is dry at 20 °C and 101.325 kPa. Compressor-map flow instead uses 288.15 K as its correction reference. Boost is gauge pressure upstream of throttle. MAP and exhaust are absolute kPa. Part load can produce positive outlet boost and lower MAP at the same time.

## 1 · Camshaft and gas exchange

Angle zero is overlap TDC. The intake center is positive ATDC and the exhaust center is negative. Ground advance is embedded in the profile. Installed advance shifts both lobes earlier by the same crank angle. This preserves separation, duration and overlap. Stock center comes from seat closing and duration. A single profile ID selects both lobes. No cam automatically changes the rev limiter.

| Profile | Δ intake / exhaust seat ° | Δ lift mm | LSA ° | Ground advance ° |
|---|---|---|---|---|
| Standard | 0 / 0 | 0 / 0 | Host | Host |
| Truck | 6 / 8 | 0.80 / 0.80 | 114 | 5 |
| Street | 12 / 14 | 1.10 / 1.10 | 114 | 3 |
| Sport | 24 / 26 | 1.95 / 1.80 | 112 | 2 |
| Race | 36 / 38 | 2.65 / 2.35 | 110 | 1 |
| Boost | 19 / 24 | 1.75 / 1.90 | 120 | 4 |
| NA | 32 / 30 | 2.85 / 2.50 | 109 | 2 |
| Nitrous | 26 / 40 | 2.20 / 2.60 | 116 | 2 |
| Solid roller | 50 / 52 | 3.65 / 3.30 | 110 | 0 |

The nitrous option selects a cam only. Stock exhaust lift is 96% of intake lift, seat duration is 8° longer and diameter is 78% or 86% of intake diameter for one or two valves per side. These are shared approximations. Fixed cam phasing omits VVT control, discrete lobe switching and real lash ramps.

For each valve, lift = peak lift × sin²(π × event fraction) while open and zero elsewhere. The check duration at 1.27 mm refers to **valve lift**, which can differ from an advertised 0.050 inch tappet duration. The integral uses 96 midpoint samples of the lesser of curtain area πdL and throat area π(0.86d)²/4. Discharge coefficients 0.66 or 0.73 and the head flow setting scale effective area. Duration divided by 720 and valve and cylinder counts convert to a mean flow area. The 64-sample overlap integral puts both curtains in series. A pressure difference drives a bounded orifice flux in the appropriate direction. Backflow displaces fresh air. Scavenging can clear residual gas up to zero.

Filling uses slider-crank volume with rod length / crank radius 3.36. Intake seat closing is reduced by 52% of the low-lift closing ramp plus one runner acoustic transit, 6 rpm × length / sound speed in crank degrees. The volume at the remaining angle bounds trapping. Geometric compression at seat closing screens knock separately using the mass already retained. A tuned runner response uses a quarter-wave estimate, 5.1 effective harmonic, 233° reference closing, 0.25 fractional bandwidth and a pressure range of −20% to +22%. The pressure response uses 2.5 dynamic heads for the open plenum and 1.0 for a damped boosted path. Added charge-path resistance uses 0.65 dynamic heads. These are fitted wave and restriction assumptions. A one-dimensional gas solver could replace them.

Intake pressure loss uses velocity head with Mach correction and a 0.35 runner loss coefficient. The air mass must fit both the charge volume and sonic valve limit. Piston pumping on exhaust uses the lesser of actual exhaust mass and the hot gas occupying swept volume at manifold density. Charging the entire blowdown mass again severely depressed the first trial's high-speed output. Exhaust opening also sets expansion end, with 9.5% of exhaust duration allowed for the opening ramp.

## 2 · Turbo and belt-driven induction

Fourteen turbo choices include two compact factory equivalents, singles and parallel twins. The table in model.js binds flow, maximum pressure, efficiency, rotor energy, turbine flow, speed and relevant catalog IDs. Twin quantities are aggregate. The flow and inertia curves are analytical approximations. Manufacturer maps, sequential changeover, surge oscillations, manifold storage and individual exhaust pulses remain outside this version.

Corrected flow is actual mass flow × √(T / 288.15) × 101325 / p. Flow fraction q divides by the unit's zero-head limit. The pressure-ratio rise is limited by the request, the high-flow envelope H(1 − q³) and the low-flow boundary H(q / 0.31)², where H is maximum gauge pressure divided by standard absolute pressure. The boost request can taper over the final 25% of the RPM range. Taper is editable and resets when the air supply changes. A turbo at its zero-head flow limit can force inlet vacuum. The solver holds corrected mass at that limit and solves for the remaining inlet pressure. The deficit adds pumping work. It never grants extra air because a larger engine demands it.

Compressor discharge temperature = inlet K × [1 + (PR^(2/7) − 1) / efficiency]. Compressor watts = kg/s × 1005 × temperature rise. Efficiency falls quadratically away from estimated flow and pressure centers and at high blower speed. A provisional standard charge cooler and pipework drop 1 psi at 0.28 kg/s (scaling with flow squared) on turbo and centrifugal paths; optional `hw.pipeDrop(kg/s)` shifts that drop relative to standard and the total drop never goes below zero. Intercooling moves the charge toward the current core temperature by the selected effectiveness. The core can heat incoming air during a hot restart.

Fuel and air together give exhaust mass. A provisional 42.5% share of released heat raises exhaust temperature with cp = 1150 J/kg K. Applying a Stodola-type expansion relation to a turbo is a simplification. Inlet pressure squared equals tail pressure squared plus the squared corrected turbine-flow term. Effective turbine area scales with housing A/R relative to 0.82. The turbine supplies mass through the turbine × cp × inlet K × 0.68 × 0.96 × [1 − (tail / inlet)^(0.33/1.33)]. Wastegate flow takes the remainder. This is an ideal, unlimited bypass.

Rotor energy is reference energy × normalized shaft speed squared. A backward time step limits achievable pressure to available turbine work. The gate fraction closes the remaining power balance. The ledger reads turbine watts = compressor watts + bearing watts + rotor energy change / second + relief watts. Bearing loss is 0.093 per second times stored joules. Excess energy during forced deceleration leaves as relief. The shaft model uses a speed-squared head approximation. No turbo belt deduction is made.

For Roots and twin-screw, swept rotor volume × drive speed × inlet density estimates delivery. Leakage, filling and speed roll-off set pressure. A centrifugal unit uses a speed-squared head law with 4.1 internal gearing. Both pulley changes multiply the base ratio. The two driven paths draw compressor watts / 0.94 from the crank. Partial-load bypass opens with load (load² on Roots/twin-screw, linear on turbo wastegate and centrifugal bypass) while referring demand back through the throttle ratio. Crank and blower pulley percentages correspond to speed increases, not diameter reductions.

## 3 · Combustion, stress and heat

Fuel demand = air / (stoichiometric ratio × requested lambda). Delivery is the minimum of demand, 90% injector duty and available pump mass. Pump flow falls 0.8% per positive psi with a 50% floor. Actual fuel determines lambda. Only oxygen-supported fuel releases energy. A mixture penalty and 98% combustion factor precede heat rejection. The fraction retained after wall loss is (1 − reference loss) raised to (4500 / rpm)^0.58, a residence-time estimate. The knock screen uses estimated end-of-compression pressure and temperature with a 645 K reference, charge, octane, speed and lambda. Protection retards combustion. With protection off, risk becomes a load signal and reduces indicated work by `1 − exp(−0.022 × risk)`, rejecting the lost work to coolant so disabling protection never pays.

Forty heat packets share a cosine burn distribution around CA50. Each contributes a work fraction 1 − (packet volume / expansion-end volume)^0.32. The same packet energies contribute to the estimated pressure trace with a 1.32 expansion exponent and a 1.31 motored compression exponent. The maximum among packet locations and TDC gives peak pressure. The approximation is a single-zone screening estimate.

Brake watts = indicated watts − gas-exchange watts − friction watts − belt watts. Gas exchange uses exhaust stroke pressure minus intake pressure with the wave recovery removed, times swept volume per second. Friction MEP in bar is 0.42 + 0.024v + 0.0016v² at mean piston speed v in m/s. Work per engine cycle is brake watts × 120 / rpm. Torque is cycle work / 4π in N·m. Crank horsepower is brake watts / 745.699872. BMEP is net work divided by displacement. Peak pressure and BMEP have different jobs.

| Channel | How R2 screens it |
|---|---|
| Cylinder pressure | Peak absolute pressure divided by the provisional chamber rating |
| Piston speed | Stroke × rpm / 30 divided by the assembly speed rating |
| Rod | Higher of TDC inertia / tension capacity and gas load minus inertia / compressive capacity |
| Crank | Higher of torque demand against the original displacement rating and squared speed ratio |
| Valve control | Maximum sinusoidal lobe acceleration against the matched kit allowance |
| Induction | Shaft speed or discharge temperature relative to its limit |
| Fluids | Rise above warm start, reaching 100% at 115 °C coolant or 135 °C oil |
| Knock | Unprotected retard demand relative to a three-degree screening threshold |

Forged changes pressure and speed margins by 1.65 and 1.15. Neither feeds the work calculation. Rod mass scales from 0.59 kg at 90 mm bore with bore squared. A cam carries matched valve-control capacity based on original acceleration, a 250 rpm reserve and the kit speed allowance. These values are game assumptions.

Each step records seconds × positive excess² per channel. The overall exposure uses the maximum at each instant to avoid adding multiple indications of the same overload. Only completed pulls commit heat and accumulate exposure in `state.exposure`; row exposure and `wear` stay per pull. Stop restores the prior curve. Cooling reduces temperatures without resetting exposure. A new session starts at ambient core, 88 °C coolant, 92 °C oil and zero exposure. A page reload clears working exposure and heat. Historical traces retain their initial conditions separately. This diagnostic index never subtracts game health, models a repair bill or changes the prior flat dyno wear proposal.

Wall heat and 28% of friction heat enter coolant. The other 72% of friction enters oil. Oil-to-coolant transfer, thermostat rejection and core recovery use separate lumped reservoirs. No second charge penalty or global horsepower multiplier is applied.

## 4 · Calibration results

**Eight archived engines.** Every peak crank-hp and peak torque value is within 5% of v0.4.11. Averaging the eight per-engine mean absolute torque errors over matched 100 rpm samples gives 36.85 lb-ft in R1 and 15.74 lb-ft in R2. Mean absolute peak-power location error falls from 450 to 200 rpm. The B58 still differs by 26.76 lb-ft on average. A good peak alone cannot validate a curve.

| Engine | Archive hp | Initial R2 hp | Final hp | Final torque lb-ft | Peak hp rpm shift | R1 → R2 torque error lb-ft |
|---|---|---|---|---|---|---|
| LT1 | 455 | 371.1 | 460.6 (+1.22%) | 443.7 (-2.49%) | +0 | 41.8 → 14.7 |
| LT4 | 640 | 579.0 | 666.5 (+4.15%) | 599.2 (-4.89%) | +100 | 66.4 → 16.1 |
| JZ | 320 | 319.5 | 312.1 (-2.48%) | 320.5 (+1.73%) | +100 | 32.5 → 19.0 |
| N54 | 325 | 324.0 | 314.9 (-3.09%) | 314.2 (-4.80%) | +100 | 22.4 → 13.7 |
| B58 | 385 | 406.7 | 398.3 (+3.45%) | 400.1 (-4.73%) | -400 | 39.5 → 26.8 |
| COYOTE | 460 | 391.1 | 471.4 (+2.48%) | 399.8 (-4.81%) | -400 | 21.0 → 13.2 |
| F20 | 240 | 190.0 | 237.2 (-1.15%) | 155.1 (+1.34%) | +400 | 7.9 → 3.0 |
| LS7 | 505 | 402.9 | 513.5 (+1.68%) | 471.8 (+0.39%) | -100 | 63.3 → 19.5 |

Initial values come from the pre-calibration solver and fixtures at b58ae6f. The gas-exchange fix, heat-loss law, wave model, head CdA and drive delivery were calibrated after the mechanical calculation. The Coyote, F20C and LS7 use revised effective runner dimensions. The initial compact turbo maps grew from 0.33 and 0.405 to 0.415 and 0.427 kg/s. The LT4 uses 2.90 base drive and LSA 2.48. Effective 4,500 rpm wall loss is 19% for LT4 and Coyote, 21% for 2JZ and B58, 22% for LS7 and 20% otherwise. B58 has 78% charge cooling. Stock 2JZ, N54, B58, EJ and RB have 4, 3.5, 7, 5 and 5 psi of taper. These adjustable inputs are fitted estimates. The solver cannot read factory hp, torque, target curves, rarity or a reward bonus.

**Modified builds.** Eleven of 14 mapped cases fall within 10%, five within 5%. The original goal of 16 within 10% and at least 12 within 5% remains open. Two cases are unsupported. This is a comparison against existing estimates using approximate hardware translations. It cannot establish real dyno accuracy. The 5.3, LSA, EJ and RB have no stock scoring curve in this set.

| Test | Target hp | R2 hp | Error | Peak psi |
|---|---|---|---|---|
| 1 · C6 Z06: long-tubes, exhaust, tune | 560 | 524.5 | -6.34% | 0.0 |
| 2 · Camaro SS: intake, long-tubes, cat-back, tune | 505 | 476.9 | -5.56% | 0.0 |
| 3 · Camaro SS: Stage 2 cam, tune | 510 | 501.3 | -1.71% | 0.0 |
| 4 · Camaro SS: heads, cam, bolt-ons, tune | 610 | 545.7 | -10.54% | 0.0 |
| 5 · Camaro SS: 3.0L twin-screw kit | 690 | 828.1 | +20.01% | 12.6 |
| 6 · Camaro SS: single 6766 turbo at 12 psi | 720 | 774.6 | +7.58% | 12.0 |
| 7 · Camaro SS: 14-71 on E85, built | 1000 | Unmapped | — | — |
| 8 · Camaro SS: 150 wet shot | 600 | Unmapped | — | — |
| 9 · A90 Supra: Reflash, 21 psi | 420 | 434.2 | +3.38% | 21.0 |
| 10 · A90 Supra: stage 2+ (DP, intake, E50, pump) | 475 | 446.8 | -5.93% | 23.0 |
| 11 · 335i N54: tune, downpipe, FMIC, 18 psi | 410 | 419.2 | +2.24% | 18.0 |
| 12 · A80 Supra: stock twins at 17 psi | 430 | 393.8 | -8.42% | 17.0 |
| 13 · A80 Supra: 6766 single at 25 psi, E85 | 700 | 635.6 | -9.20% | 25.0 |
| 14 · STI GD: tune, 21 psi, DP, intake, fuel | 370 | 377.2 | +1.94% | 21.0 |
| 15 · STI GD: stock ECU, intake, exhaust, FMIC, DP, 17.4 psi | 340 | 334.1 | -1.75% | 17.4 |
| 16 · R34 GT-R: stock turbos at 16 psi | 360 | 404.2 | +12.27% | 16.0 |

Cases 4, 5 and 16 are outside tolerance. Prioritize a measured cylinder-head and runner flow curve for the cammed LT1, matched pulley speed and crank parasitics for the 3.0 L screw, logged exhaust pressure for the 6766 LT1 and an RB-specific stock twin map. The screw test uses a 1.79 base drive instead of the preliminary 2.10, bringing peak pressure closer to the archived 13.3 psi. Reflash cases hold a flat request, while the stock-ECU STI keeps taper. The test file discloses every setting. Intake and exhaust modifications are represented by equivalent area, timing and cooling inputs. Original fitment logic and vehicle-specific fuel control are outside the bench. The 14-71 with water-methanol and wet nitrous need dedicated chemistry and hardware support.

## What the comparisons tell us

| LT1 cam | Torque at 1,500 | Torque at 6,000 | Peak hp | Peak rpm |
|---|---|---|---|---|
| Standard | 362.5 | 403.2 | 460.6 | 6,000 |
| Street | 334.9 | 422.6 | 486.5 | 6,300 |
| Sport | 322.1 | 427.8 | 496.5 | 6,500 |
| Boost | 309.5 | 417.2 | 486.4 | 6,500 |
| Race | 307.6 | 428.2 | 502.6 | 6,600 |
| Solid roller | 282.3 | 419.7 | 503.6 | 6,600 |

The naturally aspirated LT1 uses the same 6,600 rpm limiter throughout. Torque is lb-ft. Increasing duration eventually buys little at the unchanged rev limit.

| Same LT1 Sport E85 · 15 psi | First 95% request rpm | Steady hp | Timed hp |
|---|---|---|---|
| Small billet | 1,692 | 477.8 | 476.0 |
| Street single | 2,133 | 643.7 | 640.2 |
| 6466 | 2,468 | 772.8 | 768.2 |
| 6766 | 2,615 | 830.8 | 825.5 |
| 7675 | 3,370 | 899.8 | 880.4 |
| Big twins | 4,943 | 916.3 | 899.7 |

The compact turbo reaches the same request early, then runs out of corrected flow. Raising the target alone can increase midrange torque and leave peak hp nearly unchanged. With the smallest turbo on a 7.0 L LS7, the inlet falls 3.28 psi below ambient at 7,000 rpm and corrected flow holds at 300 g/s.

| LSA upper overdrive | Peak psi | Timed hp | IAT at peak power °C | Peak load % |
|---|---|---|---|---|
| 0% | 8.8 | 632.0 | 40.7 | 92.7 |
| 16% | 10.7 | 673.5 | 45.5 | 98.4 |
| 28% | 12.8 | 690.9 | 48.5 | 108.6 |
| 42% | 15.1 | 700.8 | 51.7 | 120.5 |

The pulley comparison starts from the same LSA with 1,050 cc/min injectors and a 450 L/h pump. The 28% and 42% options cross the proposed speed threshold. All tables describe this model only.

## Verification, decisions and limits

The full numerical run checked 376,752 steady and timed rows including a grid of 12 engines × 18 induction paths × 9 cam choices × 3 fuels plus unprotected-knock verification. Worst mass closure error was under 0.00165 g/s. Additional checks exercised 108 cam cards, 4,824 induction rows, 1,056 cooler rows, part-load/exposure checks and 10,000 seeded combinations of geometry, conditions, fuel and state. Halving the time step in three pulls changed peak power by at most 0.109 hp and pointwise boost by 0.137 psi, rounded. These are numerical checks, not field validation.

D01 retains a theoretical physical foundation with disclosed simplified submodels. D02 keeps one profile selector backed by common lobe specifications. D03 keeps internal mass and reference CFM. D04 remains deferred, so there is no global power multiplier. D05 allows overload with warnings and reversible research exposure. D06 resets working temperatures between sessions. No game-save, economic, failure, catalog or production code changes.

R2 is a research implementation on feature/05-unified-simulation. The archived R1 audit remains available in the HTML after these notes, including old coefficients and results. The R2 model source at the end of the page is authoritative for the active equations.

## Engineering references

[MIT intake and exhaust processes](https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/6ec38b3fc5493e328115e0a49a565f35_MIT2_61S17_lec8.pdf) and [COMP Cams valve timing](https://www.compcams.com/valve-timing-tutorial) inform valve terminology, phasing and gas exchange.

[Garrett compressor map guide](https://www.garrettmotion.com/knowledge-center-category/oem/expert/), [NASA compressor thermodynamics](https://www.grc.nasa.gov/WWW/k-12/VirtualAero/BottleRocket/airplane/compth508.html) and [NASA turbine thermodynamics](https://www.grc.nasa.gov/WWW/K-12/VirtualAero/BottleRocket/airplane/powtrbth508.html) provide background for operating limits and work balances.

[OpenModelica turbine flow relation](https://build.openmodelica.org/Documentation/TRANSFORM.Fluid.Machines.Turbine_SinglePhase_Stodola.html) illustrates the general off-design approximation. The CINDER maps, limits and fitted coefficients are project assumptions.

