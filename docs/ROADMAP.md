# CINDER Build 02 roadmap (simulation)

Whole-game roadmap: [PROJECT-ROADMAP.md](PROJECT-ROADMAP.md).

Status as of 2026-12-21, v0.4.9. Everything marked PROPOSED is a game estimate. Nothing in the durability or wear work is approved. Items marked **[owner]** need a decision from you before work starts.

## 1. What is done

| Area | Done | Where |
|---|---|---|
| Sim math audit | Every sim branch audited; step 1 bug fixes | `docs/SIM_MATH_AUDIT.md`, `docs/BUILD02_CHANGELOG.md` |
| Shared engine | v0.1 to v0.4.6: 9-stage airflow, boost, knock and timing, fuel and lambda, stresses, forced induction, pulley drive, blower heat rebound | `engine/cinder-engine.js` |
| Calibration | 12/16 within 5%, 16/16 within 10%, worst 7.0% | `engine/calibrate.js` |
| Data | 105 factory cars, 31 swap engines, five swap redlines corrected | `game/data/engine_swaps.json`, `engine_specs.json` |
| +14% trial | Removed; reference calibration only | `docs/POWER-PROGRESSION-v044.md` |
| Durability concept | v0.3.1: session wear, race variances, nitrous refills, clutch slip, transmission failure stops the car | `engine/cinder-durability.js` |
| Repo | Old copies in `backup_misc/`; git history; Graphify code graph with 25 labelled communities | `backup_misc/README.md`, `graphify-out/` |

## 2. Engine and sim work

### 2a. Accuracy misses (engine)
1. **A90 Supra at 23 psi:** torque gain +12% against a 15%+ target. Likely the boost-to-torque curve above 20 psi.
2. **Mustang P-1X proxy:** −20.9% and −22.7% error. Check the proxy's boost source before changing the model.
3. **25.3 psi twin-turbo proxy:** −10.5% error.
4. **Matched-pressure comparisons:** only 2 of 5 within 10%. Fix together with items 1 to 3, since they probably share a cause.
5. **Acceptance target:** every benchmark within 10%, and at least 12 of 16 within 5%. Add these as hard tests.

### 2b. Durability and wear (sim)
6. **Clutch caps: done.** A worn clutch loses at most 20% of its holding torque, and at most 1.25 points per session.
7. **Dyno clutch cap:** on or off (owner decision D2).
8. **Wear proposal v0.1:** warning and critical bands at 40 and 20, debuff curves, critical failure chance, collateral damage, skill modifiers, break-in, −15% total power cap. Implement after §3 is answered.
9. **Session model at scale:** run a batch of 1,000 simulated race sessions per build to check that the expected life of each part matches the table in the wear proposal (§10).
10. **Hazard calibration:** the overload hazard (`k.hazard`, `k.hazardWorn`) is a guess. Set it from the expected life in item 9.
11. **Heat calibration:** coolant, oil and transmission heat rates are estimates. Check them against stock-car temperature data before trusting the hot-day numbers.
12. **Heat soak:** the modifier (`soakSlope`, `soakCap`) is untuned. Confirm it stays small across real back-to-back runs.
13. **Blower housing:** the 21 °F floor is set. Confirm the rebound time for the transmission and intercooler models too.

### 2c. Integration into the game (not started)
14. **Racing still uses the Build 01 quarter-mile sim.** Move racing to the shared engine, with a fallback so old saves still load.
15. **Game, Sim Lab and both studios** still run the old engine. Switch them one at a time, starting with Sim Lab because it has tests.
16. **Garage state:** boost, wear, nitrous bottle and blower housing temperature must persist between sessions. Nothing persists yet.
17. **Save format:** define a versioned save schema for part condition, history and nitrous, with migration from any Build 01 save.

## 3. Design decisions (owner)

Each decision lists the options and my recommendation. Recommendations are not approved.

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Clutch cap | **Decided: (a) and (b).** Torque-hold loss capped at 20%; wear capped at 1.25 points per session | Done |
| D2 | Dyno clutch cap | on / off | on, so dyno numbers reflect a worn clutch; off if you want dyno tuning untouched |
| D3 | Aftermarket turbo and blower wear | wear / exempt | wear (agreed) |
| D4 | Failed transmission | stops car / caps torque | stops car (agreed) |
| D5 | Warning and critical bands | 40/20 / 50/25 / other | 40/20, so the carefree middle lasts about 60 races |
| D6 | Collateral damage | on / off | on, for the "rod through the block" moment |
| D7 | Skill modifiers (launch, burnout, limiter, money shift) | on / off | on for the clutch and valvetrain; off for everything else |
| D8 | Break-in tag | in this system / rarity branch | rarity branch |
| D9 | Total wear power cap | −15% / other | −15% |
| D10 | Dyno footnote for wear debuffs | show / hide | show |
| D11 | Critical-band failure chance | per race / per session | per race, shown as a percentage before the race |
| D12 | Reward options A (cash scaled by power gain) and B (per-part-type factors) | A / B / neither | A, since it ties rewards to the power the player actually earned |
| D13 | Repair timing | instant / takes time | instant (agreed) |
| D14 | Repair price rate | 40% (now) / other | 40%, the owner's 60%-cheaper request |
| D15 | Non-engine failures other than the transmission | stop car / limp | stop car, for consistency |
| D16 | Rarity and collection hooks (wear multiplier, debuff scale, resale by condition) | this branch / rarity branch | rarity branch sets the values; this branch only exposes them |

## 4. Other paths

### 4a. Content and data
18. **Swap redlines in Engine Studio HTML:** still show the old values (SR20 7,600). Rebuild the page from `engine_swaps.json`.
19. **Factory boost table** (`factory_boost.json`): many values are estimates. Review each entry's `confidence` and raise or drop as evidence allows.
20. **Part catalog:** confirm the durable subcategories still match the catalog (`apex_seals`, `clutch`, `transmission`, and the turbo, blower and supercharger kits). Missing subcategories silently never wear.

### 4b. Tests and tooling
21. **Hard acceptance tests** for every calibration target in §2a, so a future change that breaks one fails the build.
22. **Lab rebuild:** the lab is built from `lab/index.in`; add a durability panel once §3 is decided.
23. **Graphify labels:** written by hand because the Claude CLI isn't signed in here. Re-run `graphify label` once a key is available.
24. **Graph scope:** decide whether to exclude doc files from the graph (13 doc hubs right now).

### 4c. Export and packaging
25. `Cinder-Cloud.bundle` and `Cinder.bundle` are listed in START_HERE but missing from the export.
26. Handoff-04 is only inside the Current-Project zip; copy it to its own folder.
27. The ChatGPT review zip was never copied into the project.
28. `backup_misc/`: archive to a zip, or keep in place. **[owner]**

### 4d. Documentation
29. Keep `docs/ROADMAP.md` current after each release.
30. Retire `DURABILITY-CONCEPT-v031.md` into the changelog once v0.4.x durability ships.

## 5. Order of work (suggested)

1. Answer D1 (clutch cap) and D2 to D6. These unblock the durability build.
2. Accuracy misses in §2a, since they affect every other number.
3. Durability build-in (§2b items 6 to 8) with the calibration tests (§2b item 9).
4. Integration (§2c) one surface at a time, starting with Sim Lab.
5. Content and packaging (§4).

## 6. Risks

- **Scope creep:** the durability system touches the engine, the shop, the HUD and the rarity branch. Keep the engine calibration separate from the wear rules.
- **Old saves:** switching racing to the shared engine can change results for existing players. Ship the migration and a fallback.
- **Guessed numbers:** most wear, heat and price values are first guesses. Keep every one marked PROPOSED until tested.
