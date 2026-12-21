# CINDER Build 02 roadmap

Status as of 2026-12-21 (v0.4.9). Items marked **needs owner** are waiting for a decision. Nothing marked PROPOSED is approved.

## Done
- Sim math audit and Build 02 step 1 fixes (`docs/SIM_MATH_AUDIT.md`, `docs/BUILD02_CHANGELOG.md`).
- Shared engine v0.1 to v0.4.6: calibrated to 16 real builds, turbo maps and knock, forced induction, pulley drive, blower heat rebound.
- Calibration: 12/16 within 5%, 16/16 within 10%, worst 7.0%.
- Redline fixes for SR20, 4G63, EJ25, 1JZ, 2JZ. The +14% trial is removed.
- Durability concept v0.3.1 (`engine/cinder-durability.js`): session-based wear, race-only variances, nitrous refills, worn-clutch slip, failure stops the car.
- Repo hygiene: old copies moved to `backup_misc/`, Graphify code graph with 25 labelled communities, git history.

## Next: accuracy (engine)
1. A90 Supra at 23 psi: torque gain is +12% against a 15%+ target.
2. Mustang P-1X proxy: −20.9% and −22.7% error.
3. 25.3 psi twin-turbo proxy: −10.5% error.
4. Matched-pressure comparisons: only 2 of 5 within 10%.

## Next: cleanup
5. Engine Studio HTML still shows the old swap redlines (for example SR20 7,600). Rebuild it from `engine_swaps.json`.
6. Archive `backup_misc/` into a zip if the folder isn't needed day to day. **Needs owner.**

## Waiting on owner decisions
7. **Durability (v0.3.1):** dyno clutch cap on or off, aftermarket turbo and blower wear (agreed: they wear), failed transmission stops the car (agreed).
8. **Wear system proposal v0.1** (`docs/WEAR-SYSTEM-PROPOSAL-v01.md`): warning at 40 and critical at 20, dyno footnote, collateral damage, skill modifiers (launch, burnout, limiter, money shift), break-in, transmission failure band, −15% power cap. **Needs owner.**
9. **Power progression reward options A and B** (`docs/POWER-PROGRESSION-v044.md`): both unapproved.
10. **Wear and durability build-in:** once 7 and 8 are answered, implement in `cinder-durability.js` with tests and a v0.4.x changelog entry.

## Integration (not started, needs go-ahead)
11. Switch the game, Sim Lab and studios from the Build 01 engine to the shared engine. Racing still uses the Build 01 quarter-mile sim.
12. Garage persistence for parts, wear and nitrous: pending in the lab.
13. Rarity and collection hooks (wear multiplier, debuff scale, resale by condition) belong to that branch. Nothing here sets them.

## Export gaps
14. `Cinder-Cloud.bundle` and `Cinder.bundle` are listed in START_HERE but are missing from the export.
15. Handoff-04 is only inside the Current-Project zip.
16. The ChatGPT review zip was never copied into the project.

## Tooling
17. Graphify labels were written by hand because the Claude CLI isn't signed in here. Re-run `graphify label` once a key is available to regenerate them.
18. Docs in the code graph: decide whether to exclude them so the hubs are code-only (see the graph report).
