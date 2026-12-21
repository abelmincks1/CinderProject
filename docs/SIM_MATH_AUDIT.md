# CINDER simulation math audit

Dec 20, 2026 · @CINDER owner

## Summary

Every sim runs and its own tests pass, but the Build 01 game sim has six bugs that break owner rules, and Build 02’s three engine calculations do not share math yet.

Scope: 7 models across Build 01 and Build 02, 13 branch studios, the 288-part catalog, 105 cars and 31 swap engines. I read every formula, ran test\_sim.py, the JS parity check and the Engine Studio tests, then ran about 10,000 probe builds to confirm each finding. No code, data or review decisions were changed. Every fix below is a proposal that needs your approval.

The five that matter most:

1. Forged and billet internals never raise the mechanical limit in the game sim (finding 1).
2. Big power adders on stock cars produce negative horsepower: 160 of 4,562 single-adder installs (finding 2).
3. The FD RX-7 rejects every turbo kit, and factory-turbo cars ignore boost targets and controllers (findings 3 and 4).
4. Pulling timing never reduces knock, and protection on still runs lean (findings 5 and 6).
5. In Engine Studio, the boost controller caps boost at 19 psi even with a race ECU, and bolt-ons deliver about 7% of their rated gain (findings 32 and 33).

Findings are numbered 1 to 56 through the doc so you can pick them by number. Feature IDs are given in brackets.

## What was checked

Seven separate calculations exist. Only the Build 01 game sim feeds a playable build today.

| Model | Build | Files | Status | Feature IDs |
| --- | --- | --- | --- | --- |
| Game engine sim (weakest-link, percent gains and caps) | 01 | sim/sim\_engine.py; engine.js in web/sim\_lab, web/game, web/app (identical) | Live in the prototype; tests pass | 04-02, 05-01, 05-04, 06, 07-01 |
| Quarter mile, PR and car prices | 01 | sim\_engine.py quarter\_mile and rating; tools/car\_prices.py; game race screen | Live | 08-01, 09-01, 10-01, 10-02 |
| Sim Lab live dyno | 01 | web/sim\_lab/app.js | Prototype | 07-05 |
| Tune Studio demo dyno | 01 | web/tune\_studio/index.html | Demo, not wired to a sim | 07-02, 07-05 |
| Engine Studio model 2.0 | 02 | Cinder-Engine-Source (model.js, engine.cjs); Engine Studio, Engine Live and Studio Offline pages carry the same model | Review bench; tests pass | 05-01 to 05-07 |
| Bottom-End study | 02 (earlier) | Cinder-05-Bottom-End.html | Superseded by Engine Studio | 05-02, 05-03 |
| Shared airflow solver Cinder.Airflow/1, plus the forced-induction header and downpipe preview | 02 | Identical copies in branch pages 00, 05, 06, 07, 08; catalog preview in 06 | Illustration, pending approval | 05-01, 05-04, 06-01 to 06-07 |

Branches 02, 03, 09, 10 and 12 hold design text only. Their stated formulas and tests were checked against the code. Standalone files for branches 01 and 11 were not in the export, so the master studio text was used. The Concept Garage and Parts Store pages hold catalog text, which was checked against both sims.

## Build 01 engine sim (sim\_engine.py and engine.js)

Six findings break owner rules outright; the JS engine has the same code, so every finding applies to the game, Sim Lab and wireframe. Line numbers refer to sim\_engine.py.

### High

1. **Internals never raise the mechanical limit** \[05-02\]. Line 325 takes the weakest of crank, rods, pistons, apex seals and block. Piston engines cannot fit apex seals, so that slot stays at the stock limit and caps everything. A Camaro SS with Billet Pro Mod pistons, rods, crank and race block keeps a 910 hp limit, the same as stock. Rotaries are stuck the same way, since they cannot fit the other four slots. Break risk and ENGINE OVER LIMIT can never be fixed by buying parts. This came in with Expansion 3 and no test covers it.
2. **Power factors go negative** \[rule 2\]. The AFR factor is a downward parabola with no floor, and the knock factor (1 − 0.012 × retard) has none either (lines 384–386, 430). A stock Camaro SS with only a 14-71 runs 17.7 AFR and 20° of retard: 24 hp peak at 1,500 rpm, negative from 3,000 to 6,500 rpm, ET 33.16 s. Across every car and power adder, 160 curves go negative and 693 fall below 80% of stock. The support-chain test skips step 1, so this passes.
3. **Boost target is ignored on factory-turbo cars** \[07-01, 07-03\]. Lines 338–353 apply the target, wastegate and boost controller only when a turbo kit is fitted. An A90 Supra with Reflash, a 22 psi target and a manual controller still runs 11.0 psi and 345 hp. The controller is not flagged amber either.
4. **The FD RX-7 rejects every turbo kit** \[06-02\]. Turbo kits list NA, Single turbo, Twin turbo and Supercharged, but not Sequential twin turbo, and the boosted override only matches the word Turbo (lines 127–133). FD plus 6766 Turbo shows red Not compatible.
5. **Pulling timing never lowers knock** \[07-02\]. Only positive advance enters the knock index (line 426). An S13 at 30 psi on 91 octane keeps 3.3° of retard at 0, −3, −6 and −10°, while power drops from 261 to 240 hp. There is also a step: k0 is scaled up only when advance is above zero (line 425), so +0.5° can jump retard from 0 to 1.2°.
6. **Protection on still runs lean** \[07-06\]. AFR is leaned from the uncapped power before the fuel cap applies (line 416), so lean knock and the lean penalty still hit with protect on. Protection off has no cost except flags: an S13 turbo build makes 243 hp with it off and 224 hp with it on. On a fuel-limited build, any gain part can now lower power: a Camaro SS with a 6766 turbo on stock fuel drops from 534 to 481 hp when a cam is added.

### Medium

7. **No-effect parts still change the curve** \[04-02, rule 5\]. Curve bias sums every part without the live filter (line 291). In 359 car and part pairs, an amber part changes the dyno, by up to 15.8 hp (R8 V10 plus Short-Runner Race Manifold). Ignition knock margin (line 371) and methanol margin (line 283) skip the filter too.
8. **NA-only parts keep full gain on boosted engines** \[rule 3\]. Line 132 warns little benefit but leaves the gain unchanged.
9. **Swaps bring their own drivetrain strength** \[03-02\]. Stock drivetrain capacity is 1.6 × the engine’s torque (line 330). A 1990 Miata rated 160 lb-ft gets 1,040 lb-ft and no slip with the 707 hp supercharged V8.
10. **Caps shrink with rpm** \[05-01\]. Air, fuel and ECU caps are multiplied by rpm ÷ (0.85 × stock redline), floor 0.25 (lines 404, 413–419). That turns a flow limit into a torque limit. Real injector and airflow limits do not fall at low rpm, so big builds lose low-end torque they should keep.
11. **ECU cap scales with stock power** \[07-01\]. ECU cap = stock hp × (1.12 + 0.30 × tier) (line 322). With the Dominator ECU an A80 Supra tops out near 838 hp and an R34 GT-R near 723 hp before a 20% soft cap. Genre builds on these platforms run 1,000 hp or more.
12. **Boost density runs high**. dens() (line 42) gives 2.94× at 30 psi with 75% cooling; adiabatic compression at 72% efficiency gives 2.69× (+9%). With no cooling it is 2.63× against 2.00× (+31%).
13. **Turbo data is never used**. Compressor efficiency, peak\_hp\_mult and the layout peak modifier are returned (line 257) but nothing reads them. The catalog’s turbo\_model notes describe a formula the code does not follow.
14. **Rotary injector count**. Rotaries count 2 injectors (line 72); a 13B normally runs 4, so injector upgrades support half their power.
15. **EV runs a gasoline curve**. The Tesla Plaid’s torque peaks at 5,500 rpm (559 lb-ft at 1,500) through one 1.0 gear and a 3.73 final. Result: ET 14.16 s and 0–60 in 6.60 s (real, approximately: 9.2 s and 2.1 s).

### Low

16. Dead code: the first retard and knock\_f (lines 393–394), the redline + 500 branch (line 357), the gated afr\_wot tune key, and grip in rating (line 541).
17. These ECU unlocks have no sim effect yet: two-step, flat shift, traction control, transbrake, nitrous ramps, anti-lag, flex fuel, timing by gear, multi-stage boost, data logging and boost ramps.
18. ECU feature sets differ from rule 7. Piggyback (T1) unlocks fuel, spark and rev limit; Reflash (T2) adds boost target and launch. The brief lists Reflash and Piggyback the other way round.
19. Data: Two-Stage Wet Nitrous 150+200 has stages of 140 and 350 hp. The amber text reads “intake manifolds on this car is already as good”.
20. Parity’s 12 one-pound weight differences come from Python rounding halves to even while JS rounds them up.
21. The supercharger notes say drive loss comes off before boost gain; the code takes loss × drive ratio² off final power.

## Build 01 race, rating and economy

The quarter-mile sim uses one body, one tire and no rotating inertia for every car, which explains most of the calibration gaps the brief lists. Build 02 has no race sim yet, so this is the only one.

22. **No rotating inertia** \[08-01\]. Accelerating mass is car mass minus rotating-mass savings (line 488), with no baseline for wheels, driveline and engine. The usual rule of thumb is 1.04 + 0.0025 × overall ratio²: about 1.5× in a 13.5:1 first gear and 1.08× in fourth. This is a large part of “0–60 too quick” wherever the car is torque-limited rather than grip-limited.
23. **One body and tire for every car** \[08-01, 08-03\]. Drag area 0.65 m², tire radius 0.33 m and air density 1.2 kg/m³ are fixed (lines 498, 530). Trucks and muscle cars get too little drag, and tire size never changes gearing.
24. **Fixed load on the driven wheels**. 0.56 for RWD, 0.50 FWD, 1.0 AWD and 0.66 mid or rear engine, with no weight transfer. Many RWD V8s hit the same grip cap: Camaro SS, Mustang GT, F80 M3, C5 Z06, AMG GT S and GT350 all run 0–60 in 4.90–4.91 s.
25. **No rev limiter in top gear**. Past the last curve point, torque is held at its redline value (lines 509–512), so a car can overspeed with full torque. The single-speed EV relies on this.
26. **Timing slip differs from a real one** \[08-06\]. Trap is the instant speed at 1,320 ft, not the average over the last 66 ft, and ET starts at zero speed with no rollout.
27. **Stock calibration**. Traps run about 3–6 mph high (Camaro SS 119.7 mph against roughly 114), and grip-limited ETs run slow (A90 Supra 13.75 s against roughly 12.3). Real figures here are approximate magazine numbers.
28. **PR tops out early** \[09-01\]. Any build past eff 230 rates 999, about 1,000 hp per 3,000 lb. A maxed C6 Z06 at 1,206 hp and the Tesla Plaid both sit at the cap, so class X cannot rank top builds.
29. **Prices use a stale PR** \[10-01\]. shop\_price is built from the stored base\_rating, which differs from the sim’s PR by up to 52 points; 65 of 105 cars differ by more than 5. The formula itself reproduces all 105 stored prices and tiers exactly.
30. **Race payout can be farmed** \[08-02, 10-02\]. The game pays $1,500 for a win and $250 for a loss with no entry cost. The opponent is always the stock car five places later in the list. Reaction time is a random 0.40–0.52 s that is shown but never decides the race.
31. **Swap rules are data only** \[03-02, 03-03\]. The swap cost formula, radiator and pump requirements and weight-bias steps in engine\_swaps.json are not used anywhere. mount\_difficulty\_add lacks two keys that mount\_cost has (front\_trans\_to\_front\_long, mid\_to\_mid\_other). Swap transmissions live outside the parts list, so the sim cannot fit them.

## Build 02 Engine Studio (branch 05)

The Engine Studio physics is sound where checked, and its fuel and protection logic fix several Build 01 problems; the issues are calibration, one cap that lowers power, and rpm handling. Line numbers refer to model.js.

32. **The boost controller lowers power** \[06-04\]. normalize() caps boost at 19 psi whenever the Electronic Boost Controller is fitted, even with a Race ECU (line 94). An LS with a Pro Mod turbo and billet bottom end asking for 30 psi makes 916.8 hp without the controller and 851.2 hp with it.
33. **Bolt-ons deliver about 7% of their rating** \[05-01, 04-03\]. Stock path losses total about 5%, so removing every restriction adds at most about 2.5% airflow (lines 234–237). On the LS, filter, intake, throttle body, headers and exhaust together add 6.3 hp against 92 hp rated. Build 01 gives typical NA bolt-ons about +12%.
34. **Ratings and results disagree** \[04-03\]. On a competition tune, cams give about twice their rating (Stage 4: +104 hp against 42) and heads about a third (Titanium-Valve: +15 against 51). ECUs and ignition add nothing, while the store text still says “+2% power” and “+33 hp”.
35. **The free base tune penalizes upgrades** \[07-02\]. Any head, cam, port, pulley, bore or boost change pulls 4.8° on the base map, about −3.3% (lines 250–256). On the base tune every head except the top one loses power; the Port-Matched head costs 13.1 hp. This may be intended to sell tunes, but it reads as a broken part.
36. **Raising the rev limit adds nothing** \[05-03\]. The reference curve falls off after the stock power peak, down to 18% (line 121), and cam tables reach their high-rpm entries only past the stock redline (line 225). An LS with the solid-roller cam and Race ECU peaks at 560 hp at 6,400 rpm for every limit from 6,600 to 9,500; the last row drops to 176 hp. The cams’ redline change is never read.
37. **Stock crank margin is tight** \[05-02\]. Crank torque capacity is 1.2× stock torque on the LS (line 145). A cam and head NA build at 575 hp loads the crank to 109%, and the Coyote preset with a 150 shot flags it too.
38. **Limits measured from factory boost**. Pump derate (line 242) and spark breakup (line 257) count psi above stock boost. An NA conversion at 12 psi loses pump flow; a factory-turbo engine at the same 12 psi does not.
39. **Rotary injector count**. The 13B counts 2 injectors and the 26B 4 (line 19), half the usual count.
40. **Smaller items**. A lean mixture adds no knock (line 253). Bore and stroke changes keep compression fixed (lines 136–137), and a stroker keeps stock rod length. After a turbo swap, the factory-turbo low-end curve (0.47 start) partly counts lag twice (lines 119, 230). Head-seal stress uses catalog liters while the rest use computed liters.

## Shared airflow model and forced-induction preview (05-01, 06)

The CFM path solver is consistent and documented, but the proposed 05-01 output equation lets a rich mixture create power. The solver is identical in all five branch pages.

41. **Rich mixtures add power in the proposed equation** \[05-01\]. proposedOutput burns all the fuel the air calls for at the set lambda: fuel = air ÷ (AFR × λ) (line 250 of the Home page). At λ 0.5 power doubles. Fuel past stoichiometric has no oxygen to burn, so burned fuel should be capped at air ÷ stoichiometric AFR.
42. **Turbo boost is not reported** \[06-04\]. Only the blower branch returns psi, so turbo rows carry no actual boost when the path caps flow. 06-04 asks for target and actual boost side by side.
43. **Small blowers report negative boost** \[06-06\]. When blower supply is below engine demand, psi goes negative. The 06 page clamps its display at 0, but the shared point() passes the negative value on.
44. **Solver form**. The solver finds Q from Q + demand × K × Q² = demand, as the 06 export documents. That matches a squared-flow loss to first order and is fine at the 2% default; it drifts as the resistance setting nears 5%.
45. **Turbo charge heat is flat** \[06-02\]. Heat is 1.6 K per psi whatever the compressor or intercooler; the intercooler only adds a flow ceiling. Engine Studio instead uses adiabatic heating with compressor efficiency and cooler rating.
46. **Downpipes do not scale with engine family** \[06-03\]. Headers scale by family, downpipes only by ×1.55 for twins. A Cat Delete caps any single-turbo engine at 480 CFM, about 270 g/s of air. The default V8 at 14 psi delivers 480 of 823 CFM requested, which is the intended example but applies the same cap to an I4.

## Older and demo sims

These three are reference or demo code; none changes the game, so their issues are low priority.

47. **Bottom-End study** \[05-02, 05-03\]. It uses the same part tables as Engine Studio, with two families (5.3 and 6.2 LS). Its breathing ramp starts at 2,100 rpm rather than 25% of redline, and turbo spool depends only on turbo size, not displacement. Engine Studio supersedes it; keep it as history.
48. **Tune Studio demo** \[07-02, 07-05\]. It models one fixed 190 lb-ft engine. The AFR power factor uses the commanded AFR while knock uses the fuel-trimmed AFR, so a fuel trim changes knock but not power. Its ET estimate is 5.825 × (weight ÷ average wheel hp above 3,500 rpm)^(1/3), slower than the usual peak-hp form. It is not wired to either sim.
49. **Sim Lab live dyno** \[07-05\]. It steps with frame time, capped at 50 ms, and sizes inertia so every pull takes 4–6 s. It inherits finding 2: on a negative curve the engine slows down at full throttle.

## Cross-model consistency

The shared-rules goal is not met yet: the same part gives different numbers depending on which model and which text you read.

50. **Three Build 02 engine calculations**. Engine Studio works in g/s with power-scaled path capacities and adiabatic heating. Cinder.Airflow/1 works in CFM capacities with 1.6 K per psi. The Bottom-End study is a third. START\_HERE asks for one model shared by dyno, scanner, tuning and racing.
51. **Two catalogs**. Engine Studio is fixed to a 159-entry snapshot by index; the current catalog has 288 parts with other names and specs. The ECU ladder is Reflash, Tuned, Plug-In, Full Standalone, Race in one and Piggyback, Reflash, Tuned, Terminator X, Dominator in the other. The top-mount intercooler is 450 hp at 58% in one and 420 hp and 18 psi in the other.
52. **Fuel math** \[05-04\]. Build 01 rates injectors with BSFC by aspiration (0.50, 0.60, 0.65). Engine Studio balances air and fuel by AFR × lambda, with no aspiration term. So a 550 cc V8 supports about 780 hp in Engine Studio, while the store says 712 hp NA and Build 01 gives 594 hp turbo. 05-04 is marked Documented with the Build 01 formula.
53. **Strength** \[05-02, 04-03\]. Build 01 and the store text rate parts in hp (“holds up to 900 hp”). Engine Studio uses pressure, piston speed and inertia ratios that never mention hp.
54. **Stroker cranks**. The store says +5.4% torque and −360 rpm. Engine Studio adds 6 mm of stroke, about +6.5% displacement, and no redline cut.
55. **Rarity** \[09-02\]. Build 01 and Engine Studio use 5 tiers; 09-02 proposes 6 with Mythic. Build 01’s rarity\_rolls let a legendary part roll up to +12% stats, which conflicts with the 09-02 test that a rare variant is not stronger. Engine Studio’s rolls give +3%, +1% or −4% per tier.
56. **Paid dyno** \[05-07\]. Engine Studio implements it: $250 per visit, unlimited 8-second pulls, Street tune $500, Competition $1,500. Build 01 has no dyno fee, so the two builds’ economies differ.

## Checks that passed

These were verified by running the code or recomputing the numbers, and need no change.

- **Build 01 tests**: test\_sim.py ends PROBLEMS: 0 with 36 fitment checks; stock cars match factory hp within 0.0%; C6 Z06 typical bolt-ons make 559 hp; NA bolt-on median is +12%.
- **Parity**: 400 random builds match between Python and JS, except 12 one-pound weight roundings.
- **Engine Studio tests**: all 32 factory profiles match catalog hp and torque within 0.01, with no stock overloads, over 10,075 single-part sweeps.
- **Core formulas**: hp = torque × rpm ÷ 5252 everywhere. Injector rule gives 1,079 hp gas and 830 hp E85 for 1,000 cc on a turbo V8. Pump rule LPH × 1.63 × 0.75 ÷ BSFC matches every catalog rating.
- **PR and prices**: the PR formula and class bands match rule 10; the price formula reproduces all 105 stored prices and dealer tiers.
- **Odds**: part drop weights sum to 100, and each of the three engine crates sums to 1.0.
- **Engine Studio physics**: bore and stroke from displacement, BMEP = 0.04π × torque ÷ liters (0.02π for rotary), mean piston speed, rod inertia force m × r × ω² × (1 + r ÷ L), adiabatic heating with exponent 0.286, and fuel constants (E85 stoichiometric 9.8, methanol 6.45).
- **Engine Studio protection**: under a fuel limit, protection on and off cost the same power (465.6 and 468.5 hp); off adds stress instead. This fixes the Build 01 behavior in finding 6.
- **Engine Studio heat**: back-to-back stock LS pulls settle at 105 °C coolant and 120 °C oil, just under the 106 and 126 °C trim points.
- **Rarity rolls in Engine Studio**: the UI labels match the model (+3% rods, +1% compressor, −4% wear per tier).
- **Nitrous**: the 06 preview and Engine Studio both block the whole shot when fuel support falls short; a 100 shot on 650 hp needs 750 hp of support, as the owner direction says.
- **Shared pieces**: the five copies of Cinder.Airflow/1 are identical apart from the branch number. The shift formula (rpm × next ratio ÷ current ratio) is the same in 07-04, Engine Studio and the airflow page. Engine Live and Studio Offline run the same model.js as Engine Studio.

## Suggested fix order (needs your approval)

The first five are bug fixes that restore your existing rules; the rest need a design decision first. Nothing here has been changed.

1. Count the apex-seal slot only on rotaries, and let rotaries upgrade with their own parts (finding 1). Add a test that billet internals raise the limit.
2. Put floors on the AFR and knock factors, and make protection cut boost instead of running lean (findings 2 and 6). Extend the support-chain test to step 1.
3. Let factory-turbo cars use boost target, wastegate and controller; add Sequential twin turbo to turbo-kit fitment (findings 3 and 4).
4. Count retarded timing in the knock index and remove the step at zero advance (finding 5).
5. Apply the no-effect filter to curve bias, ignition and methanol margins (finding 7).
6. Engine Studio: drop the 19 psi cap when the ECU can control boost (finding 32).
7. Decide target gains for bolt-ons, cams and heads, then use the same numbers in the sim and the store text (findings 33, 34, 52–54).
8. Race sim: rotating inertia, drag area and weight split per car, tire radius from tire size (findings 22–24). This fits with the planned four tracks with density altitude.
9. Pick one Build 02 engine model to carry forward and retire the other paths (finding 50).

Any change to sim\_engine.py would be mirrored in engine.js, with test\_sim.py kept at PROBLEMS: 0 and parity rerun.

**Status, 2026-12-20:** Step 1 bug fixes are done in a separate Build 02 copy, with Build 01 left untouched. Fixed: findings 1, 3, 4, 7, 9, 14, 32 and 39. All existing tests pass, 11 new regression checks pass, and parity differs only by 1-lb weight rounding. Two provisional numbers need sign-off: factory turbos can reach 1.5× stock boost and flow 1.5× stock hp.

## Factory turbo boost by engine (proposed, needs your check)

Each factory-turbo engine now has its own stock boost, the most its factory turbo holds when tuned, and what that maxed turbo holds at redline. 20 of 49 engines have a published source; the rest are estimates. These replace the old flat 11 psi (single) and 12 psi (twin) and live in data/factory\_boost.json in the Build 02 copy. Edit any number here and I will copy it into the data.

| Engine | Used by | Stock psi | Max on factory turbo, psi | At redline when maxed, psi | Basis |
| --- | --- | --- | --- | --- | --- |
| 13B REW | Mazda RX-7 FD3S, 13B swap | 10 | 14 | 12 | published |
| 13B T | Mazda RX-7 Turbo II FC3S | 7 | 12 | 10 | published (stock) / estimate (max) |
| 1JZ | Toyota Chaser Tourer V JZX100, 1JZ swap | 12 | 17 | 15 | published |
| 2JZ | Toyota Supra Turbo A80, 2JZ swap | 11 | 18 | 16 | published |
| 4G63 2G | Mitsubishi Eclipse GSX 2G | 11 | 18 | 15 | published (stock) / estimate (max) |
| 4G63 EVO | Mitsubishi Lancer Evolution IX MR CT9A, 4G63 swap | 17.4 | 26 | 22 | published (stock) / estimate (max) |
| 6G72 | Mitsubishi 3000GT VR-4 Z16A | 9 | 15 | 13 | published (stock) / estimate (max) |
| B58 | Toyota GR Supra 3.0 A90, B58 swap | 16 | 23 | 18 | published |
| EA888 3 R | Volkswagen Golf R Mk7 | 17.4 | 26 | 20 | published |
| EJ257 | Subaru WRX STI GD, Subaru WRX STI VA, EJ25 swap | 15 | 21 | 17 | published (max) / estimate (stock) |
| GN38 | Buick Grand National GNX G-body | 15 | 20 | 18 | published (max) / estimate (stock) |
| N54 | BMW 335i E92, N54 swap | 9 | 21 | 15 | published |
| RB25 | Nissan Skyline GT-T R34 | 10 | 15 | 13 | published |
| RB26 R32 | Nissan Skyline GT-R R32 | 11.5 | 16 | 14 | published |
| RB26 R33 | Nissan Skyline GT-R R33 | 13 | 16 | 14 | published |
| RB26 R34 | Nissan Skyline GT-R R34, RB26 swap | 14.5 | 16 | 15 | published |
| S55 | BMW M3 F80 | 17 | 30 | 25 | published (max) / estimate (stock) |
| SR20 S13 | Nissan 240SX / Silvia S13 | 7 | 15 | 13 | published |
| SR20 S15 | Nissan Silvia Spec-R S15, SR20 swap | 11 | 18 | 15 | published (max) / estimate (stock) |
| VR30 | Nissan Z RZ34 | 14.5 | 20 | 17 | published (stock) / estimate (max) |
| 2.7T | Audi S4 B5 | 11 | 18 | 15 | estimate |
| 3S-GTE ST205 | Toyota Celica GT-Four ST205 | 13 | 17 | 15 | estimate |
| 3S-GTE SW20 | Toyota MR2 Turbo SW20 | 10 | 15 | 13 | estimate |
| 4.0 TFSI | Audi RS6 Avant C7 | 17 | 24 | 20 | estimate |
| 4B11T | Mitsubishi Lancer Evolution X GSR CZ4A | 22 | 27 | 23 | estimate |
| 690T | Alfa Romeo Giulia Quadrifoglio 952 | 20 | 26 | 22 | estimate |
| 6BT | 6BT swap | 18 | 30 | 26 | estimate |
| Barra | Barra swap | 9 | 18 | 15 | estimate |
| DAZA 2.5 TFSI | Audi RS3 8V, Audi TT RS 8S | 20 | 28 | 23 | estimate |
| Duratec RS | Ford Focus RS Mk2 | 20 | 24 | 21 | estimate |
| EA888 3 GTI | Volkswagen Golf GTI Mk7.5 | 15 | 23 | 18 | estimate |
| EA888 4 | Volkswagen Golf R Mk8 | 18 | 26 | 21 | estimate |
| EcoBoost 2.3 | Ford Focus RS Mk3 | 19 | 25 | 21 | estimate |
| EJ22G | Subaru Impreza 22B STI GC8 | 14 | 18 | 15 | estimate |
| F120A | Ferrari F40 | 16 | 22 | 19 | estimate |
| F4Rt | Renault Megane RS 275 Trophy Mk3 | 18 | 23 | 20 | estimate |
| G16E | Toyota GR Yaris GXPA16 | 20 | 26 | 22 | estimate |
| K20C1 | Honda Civic Type R FK8, Honda Civic Type R FL5 | 22 | 27 | 23 | estimate |
| M133 | Mercedes-AMG A45 W176 | 26 | 30 | 27 | estimate |
| M178 | Mercedes-AMG GT S C190 | 17 | 25 | 21 | estimate |
| M44/51 | Porsche 944 Turbo 951 | 11 | 16 | 14 | estimate |
| M64/60 | Porsche 911 Turbo 993 | 12 | 17 | 15 | estimate |
| M840T | McLaren 720S P14 | 22 | 28 | 24 | estimate |
| MA1.01 | Porsche 911 Turbo S 992 | 20 | 26 | 22 | estimate |
| MZR DISI | Mazda Mazdaspeed3 BL | 15.6 | 22 | 18 | estimate |
| S58 | BMW M3 Competition G80 | 18 | 28 | 23 | estimate |
| T-Jet 1.4 | Fiat 500 Abarth 312 | 14 | 19 | 16 | estimate |
| VR38 | Nissan GT-R R35, VR38 swap | 13 | 20 | 17 | estimate |
| W16 | W16 swap | 18 | 22 | 20 | estimate |

Sources for the published rows: [B58](https://bmwtuning.co/bmw-b58-stock-turbo-max-boost/), [S55](https://bmwtuning.co/bmw-s55-stock-turbos-max-boost/), [2JZ](https://www.supramania.com/threads/bpu-1st-steps-in-tuning-the-2jzgte.55626/latest), [RB26](https://www.gtrusablog.com/2010/05/nissan-gt-r-turbos-r32-r33-r34-r35_06.html), [13B-REW](https://robrobinette.com/boost_controller.htm), [SR20](https://zilviabackupstatic.blob.core.windows.net/$web/zilviaarchive/zilvia.net/f/archive/index.php/t-301451.html), [EA888](https://www.seatcupra.net/forums/posts/5109589/), [EJ257](https://dsportmag.com/?p=24305), [VR30](https://blog.stillen.com/?p=12822); the rest come from owner forums and are approximate.

## Shared engine calibration (v0.2)

The shared engine (build02/engine) was checked against 15 real-world builds with a tolerance of ±10%, aiming for ±5%. Before this pass, 5 builds were within 5% and 9 within 10%, and the worst missed by 66%. Now 8 are within 5% and 13 within 10%, and the worst misses by 19%. All rule tests still pass, and every stock car and swap engine still makes its factory power.

What changed (all proposed constants, listed in engine/README.md):

- Factory turbo maps carry 7° of timing margin; NA maps keep 4°.
- Knock costs 0.25° per psi above the engine’s own stock boost.
- Stock turbos fade 15% near redline on the stock tune.
- A part becomes a hard airflow ceiling only past 1.5 times its capacity.
- Turbo and blower kits bring their own inlet.
- Sized twin-screw kits scale boost with engine size.
- Alcohol fuels cool the charge (E85 about 60 K).

Two builds are still outside ±10%:

- The 14-71 Camaro on E85 with no intercooler makes 806 hp against a 1,000 hp target. The same build makes 1,016 hp on methanol.
- The R34 GT-R starts from its official 276 hp, so it lands 10.1% low.

## Shared engine v0.3: engine data, turbo maps and knock

All 16 benchmark builds now land within ±10%, and 12 of them within ±5%. The worst is the A80 single turbo on E85 at −8.5%. All rule tests pass, and the Build 01-copy sim is unaffected.

New engine data (game/data/engine\_specs.json) covers all 104 combustion cars and 30 swap engines:

- factory redline, compression ratio and rated-power rpm
- confidence: 69 published, 52 widely reported, 13 estimates (marked in the file for review)
- measured output for six cars known to beat their rating: 2020 A90, 335i, R32, R33, R34 GT-R, GNX. The game still shows the official rating.

Turbo map and knock rework:

- Knock now comes from compression, pressure ratio and charge temperature, so an NA engine with a kit pulls more timing than a factory turbo engine with more boost.
- Factory turbo maps run rich, and a tune leans them out.
- The stock base map follows its load table instead of pulling a flat 4.8°.
- Turbo downpipes matter more.
- Rotary turbos spool on their effective displacement.

Open for the owner:

- 29 redlines moved 500 rpm or more from the old estimates.
- Five swap redlines in engine\_swaps.json differ from the spec values (SR20, 4G63, EJ25, 1JZ, 2JZ). The swap file is unchanged. **Resolved in v0.4.4 (2026-12-21):** the swap file and its description text now match the spec values.
