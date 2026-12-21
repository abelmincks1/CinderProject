# Graph Report - merged  (2026-12-21)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 546 nodes · 919 edges · 24 communities (23 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8f8bd3ec`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Python sim: build and power model
- Engine Studio model (JS)
- Rarity & progression + Economy & online
- Forced induction + Engine simulation
- README.md
- Main engine suite and calibration
- 3. Phases
- Lab and Engine Studio smoke tests
- Regression tests: induction, blower, turbo
- Docs: sim math audit
- Docs: Build 02 changelog
- Induction calibration and drive comparison
- Induction calibration and drive comparison (2)
- Regression tests: induction, blower, turbo (2)
- Induction calibration and drive comparison (3)
- test-v04.js
- Docs: engine README
- Regression tests: induction, blower, turbo (3)
- Docs: review brief
- Regression tests: induction, blower, turbo (4)
- Docs: v0.3.1 review pack
- Docs: Engine Studio README
- Docs: v0.4.1 readme

## God Nodes (most connected - your core abstractions)
1. `Build` - 30 edges
2. `Phase 1: Complete the simulation (8/19 started)` - 22 edges
3. `Phase 3: Content and progression (2/16 started)` - 19 edges
4. `CINDER project` - 18 edges
5. `05-01 Torque and horsepower · Documented [wip]` - 17 edges
6. `point()` - 15 edges
7. `05-06 Reliability · Proposed [wip]` - 14 edges
8. `normalize()` - 12 edges
9. `sweep()` - 12 edges
10. `08 Racing & physics (1/6 started)` - 12 edges

## Surprising Connections (you probably didn't know these)
- `CinderEngine` --indirect_call--> `anchor()`  [INFERRED]
  engine/cinder-engine.js → engine_studio/model.js
- `CinderEngine` --indirect_call--> `point()`  [INFERRED]
  engine/cinder-engine.js → engine_studio/model.js
- `CinderEngine` --indirect_call--> `sweep()`  [INFERRED]
  engine/cinder-engine.js → engine_studio/model.js
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/calibrate-induction.js → engine_studio/model.js
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/calibrate-induction-v041.js → engine_studio/model.js

## Import Cycles
- None detected.

## Communities (24 total, 1 thin omitted)

### Community 0 - "Python sim: build and power model"
Cohesion: 0.06
Nodes (13): Build, shp(), potential(), nos_frac(), tq_at(), default_tune(), dens(), interp() (+5 more)

### Community 1 - "Engine Studio model (JS)"
Cohesion: 0.07
Nodes (57): CinderEngine, airPath(), anchor(), area(), area0, best(), blocks, boostAt() (+49 more)

### Community 2 - "Rarity & progression + Economy & online"
Cohesion: 0.08
Nodes (51): 01 Vision & core loop (1/3 started), 02 Garage & interface (2/4 started), 03 Vehicles & customization (2/5 started), 04 Parts store & fitment (4/4 started), 08 Racing & physics (1/6 started), 09 Rarity & progression (0/6 started), 10 Economy & online (0/6 started), 11 Production & quality (2/6 started) (+43 more)

### Community 3 - "Forced induction + Engine simulation"
Cohesion: 0.08
Nodes (41): 10. How long things last, 11. What would change in code (not done, needs your go-ahead), 12. Decisions for you, 1. Design goals, 2. The points scale, 3. Subtle visibility, 4. Symptoms and debuffs, part by part, 5. Failure (+33 more)

### Community 4 - "README.md"
Cohesion: 0.05
Nodes (36): Cross-checks without calibration changes, Dyno comparisons, Induction calibration • v0.4.1 candidate, Model changes, Reading the numbers, Decisions for you, Heat and durability: concept sim v0.3.1, How it plays (from the printout) (+28 more)

### Community 5 - "Main engine suite and calibration"
Cohesion: 0.05
Nodes (33): B, D, E, out, path, root, camRow, chain (+25 more)

### Community 6 - "3. Phases"
Cohesion: 0.07
Nodes (27): 1. Where the project stands, 2. Decisions that block the most work [owner], 3. Phases, 4. Cross-cutting tracks (run alongside every phase), 5. Risks, 6. Suggested next five steps, CINDER full project roadmap, Phase 0: Foundation (in progress) (+19 more)

### Community 7 - "Lab and Engine Studio smoke tests"
Cohesion: 0.08
Nodes (14): assert, boot(), files, fs, page, run, vm, assert (+6 more)

### Community 8 - "Regression tests: induction, blower, turbo"
Cohesion: 0.13
Nodes (11): build(), E, f(), pid(), races(), U, assert, EV (+3 more)

### Community 9 - "Docs: sim math audit"
Cohesion: 0.11
Nodes (17): Build 01 engine sim (sim\_engine.py and engine.js), Build 01 race, rating and economy, Build 02 Engine Studio (branch 05), Checks that passed, CINDER simulation math audit, Cross-model consistency, Factory turbo boost by engine (proposed, needs your check), High (+9 more)

### Community 10 - "Docs: Build 02 changelog"
Cohesion: 0.12
Nodes (17): 2026-12-20 · Shared engine v0.3.1, 2026-12-20 • v0.4.2 • Induction candidate, 2026-12-20 · v0.4 · Forced induction, 2026-12-21 · Clutch caps (owner approved A and B), 2026-12-21 · v0.4.4, 2026-12-21 · v0.4.5 · Heat and durability concept v0.2, 2026-12-21 · v0.4.6 · Blower rebound and durability concept v0.3, 2026-12-21 · v0.4.7 · Durability concept v0.3.1 (+9 more)

### Community 11 - "Induction calibration and drive comparison"
Cohesion: 0.23
Nodes (9): build(), kits, peak(), pull(), turboKit, assert, cars, E (+1 more)

### Community 12 - "Induction calibration and drive comparison (2)"
Cohesion: 0.19
Nodes (6): cases, sample(), support, assert, cars, ok()

### Community 13 - "Regression tests: induction, blower, turbo (2)"
Cohesion: 0.19
Nodes (4): cases, sample(), support, assert

### Community 14 - "Induction calibration and drive comparison (3)"
Cohesion: 0.17
Nodes (10): engines, engines, off, on, parts, setup, engines, failed() (+2 more)

### Community 15 - "test-v04.js"
Cohesion: 0.20
Nodes (8): assert, base, E, finite(), large, near(), parts, turbo

### Community 16 - "Docs: engine README"
Cohesion: 0.18
Nodes (10): Changes from Engine Studio, CINDER shared engine, Build 02 v0.1 (2026-12-20), Engine data (v0.3): game/data/engine_specs.json, Files, Not done yet, PROPOSED values (need owner sign-off), Test results (v0.3), Turbo maps and knock (v0.3) (+2 more)

### Community 17 - "Regression tests: induction, blower, turbo (3)"
Cohesion: 0.28
Nodes (5): assert, E, finite(), near(), previous

### Community 18 - "Docs: review brief"
Cohesion: 0.25
Nodes (7): 1. What CINDER is, 2. What is in this pack, 3. How to run, 4. How the model works (v0.3), 5. Calibration (16 builds, tolerance ±10%, aim ±5%), 6. What we'd like reviewed, CINDER – engine simulation review pack

### Community 19 - "Regression tests: induction, blower, turbo (4)"
Cohesion: 0.29
Nodes (3): assert, E, kits

### Community 20 - "Docs: v0.3.1 review pack"
Cohesion: 0.33
Nodes (5): Branch decision · 20 December 2026, CINDER · Build 02 · Shared engine v0.3.1, Integration notes, Verification, What changed

### Community 21 - "Docs: Engine Studio README"
Cohesion: 0.33
Nodes (5): Cinder 05 / Engine Studio, First test, Model scope, Rebuild and test, Using the engine outside the review screen

### Community 22 - "Docs: v0.4.1 readme"
Cohesion: 0.40
Nodes (4): CINDER • Build 02 • Shared engine v0.4.1, First comparison, Integration, Verification

## Knowledge Gaps
- **201 isolated node(s):** `area0`, `blocks`, `bottomKeys`, `cams`, `coeff` (+196 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 269 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `05-01 Torque and horsepower · Documented [wip]` connect `Forced induction + Engine simulation` to `Python sim: build and power model`, `Main engine suite and calibration`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **What connects `area0`, `blocks`, `bottomKeys` to the rest of the system?**
  _201 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Python sim: build and power model` be split into smaller, more focused modules?**
  _Cohesion score 0.060528559249786874 - nodes in this community are weakly interconnected._
- **Why does `08-01 Quarter-mile simulation · Documented [wip]` connect `Rarity & progression + Economy & online` to `Python sim: build and power model`, `Forced induction + Engine simulation`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **Should `Engine Studio model (JS)` be split into smaller, more focused modules?**
  _Cohesion score 0.07288135593220339 - nodes in this community are weakly interconnected._
- **Why does `05-06 Reliability · Proposed [wip]` connect `Forced induction + Engine simulation` to `README.md`, `Regression tests: induction, blower, turbo`?**
  _High betweenness centrality (0.008) - this node is a cross-community bridge._
- **Should `Rarity & progression + Economy & online` be split into smaller, more focused modules?**
  _Cohesion score 0.07909604519774012 - nodes in this community are weakly interconnected._