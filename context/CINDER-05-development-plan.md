# Branch 05 — Unified simulation
Baseline: v0.4.11, 33f79f2. Branch: feature/05-unified-simulation.
Planning only; no mechanical changes approved by this document.

## Feature registry and proposed work
- 05-01 Torque and horsepower: A factory baseline; B displacement; C airflow; D VE; E combustion; F losses; G transient response; H calibration.
- 05-02 Blocks and internals: separate strength from output; compression, stroke, inertia and component stress.
- 05-03 Heads and camshafts: RPM-dependent VE, head/cam interaction, profile tradeoffs and usable RPM.
- 05-04 Fuel delivery: audit units, pressure-dependent flow, injector duty, fuel properties and starvation.
- 05-05 Cooling and lubrication: charge, coolant, oil, blower and transmission state; heat generation and recovery.
- 05-06 Reliability: review durability prototype, wear and repair decisions before integration.

## Milestones (proposed)
1. Freeze baseline fixtures and API contract (build, point, sweep, initialState, step, ramp). Verify catalog IDs and units. Reproduce existing tests and record failures.
2. Diagnose accuracy misses: A90 +12% torque vs +15% target; P-1X proxies -20.9/-22.7%; 25.3 psi twin turbo -10.5%; matched pressure 2/5 within 10%. Verify reference inputs before coefficient changes.
3. Review airflow/VE and internals/heads/cam/fuel proposals individually. Preserve stock anchors and no-effect parts. Expand non-LS fixtures (2JZ, N54, rotary, diesel, EV).
4. Review thermal and durability coefficients, deterministic state, and owner decisions. No persistence or failure changes before approval.
5. Migrate Sim Lab then Engine Studio; coordinate racing adapter with 08 and tuning/dyno with 07. Same build and conditions must produce identical curves. Preserve legacy fitment.
6. Run regressions, update Graphify roadmap and decision log, package review build. No master merge without owner review.

## Acceptance
All existing rule tests; all 16 reference builds within 10%, at least 12 within 5%; HP = torque * RPM / 5252; finite outputs; no free power from strength-only or no-effect parts; consistent units and stable IDs; deterministic replay for same inputs and seed. New benchmark targets require review.

## Decision log
- Recorded approval 2026-12-20: build on Engine Studio math and existing catalog (engine/README.md).
- D-CLUTCH decided: 20% holding torque loss cap, 1.25 points/session wear cap.
- D-REWARD open: +14% trial removed in baseline; reward-side scaling vs category calibration; no restoration without approval.
- D-P6 save architecture, D-P8 damage/protection, D-WEAR wear decisions remain open. See docs/ROADMAP.md and roadmap/project.json.
- Proposed: retain JS core, 100 RPM display sweep, mass flow internally and reference CFM for UI; use current APIs; confirm before changing mechanics.
- Owner direction from project discussion: paid dyno visit, unlimited pulls and owned part swaps, exit to purchase; exact fee remains prototype value.

## Limitations
Browser-local votes unavailable. Roadmap status differs from partial code implementation for 05-02/03. Engine Studio pack.py referenced in README not present in export. No fresh regression run for this planning turn. Graphify source graph unchanged until implementation.
