# Graph Report - b02_v046  (2026-12-21)

## Corpus Check
- 48 files · ~138,039 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .in 1)

## Summary
- 440 nodes · 644 edges · 19 communities (18 shown, 1 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `456daaf9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Python sim: build and power model
- Python sim: part fitment and loading
- Engine Studio model (JS)
- Regression tests: induction, blower, turbo
- Induction calibration and drive comparison
- CINDER Build 02 roadmap (full)
- Main engine suite and calibration
- Lab and Engine Studio smoke tests
- Durability concept: code and tests
- Docs: sim math audit
- Docs: Build 02 changelog
- Docs: wear system proposal
- Docs: engine README
- README.md
- Docs: review brief
- Docs: v0.3.1 review pack
- Docs: Engine Studio README
- Docs: v0.4.1 readme

## God Nodes (most connected - your core abstractions)
1. `Build` - 30 edges
2. `point()` - 15 edges
3. `normalize()` - 12 edges
4. `sweep()` - 12 edges
5. `clamp()` - 10 edges
6. `sp()` - 9 edges
7. `anchor()` - 7 edges
8. `build()` - 7 edges
9. `visit()` - 7 edges
10. `fit()` - 7 edges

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

## Communities (19 total, 1 thin omitted)

### Community 0 - "Python sim: build and power model"
Cohesion: 0.09
Nodes (9): Build, shp(), potential(), nos_frac(), tq_at(), default_tune(), dens(), interp() (+1 more)

### Community 1 - "Python sim: part fitment and loading"
Cohesion: 0.15
Nodes (4): is_rotary(), _load(), strongest(), fits()

### Community 2 - "Engine Studio model (JS)"
Cohesion: 0.07
Nodes (57): CinderEngine, airPath(), anchor(), area(), area0, best(), blocks, boostAt() (+49 more)

### Community 3 - "Regression tests: induction, blower, turbo"
Cohesion: 0.06
Nodes (20): cases, sample(), support, assert, E, finite(), near(), previous (+12 more)

### Community 4 - "Induction calibration and drive comparison"
Cohesion: 0.09
Nodes (25): cases, engines, sample(), support, engines, off, on, parts (+17 more)

### Community 5 - "CINDER Build 02 roadmap (full)"
Cohesion: 0.13
Nodes (14): 1. What is done, 2. Engine and sim work, 2a. Accuracy misses (engine), 2b. Durability and wear (sim), 2c. Integration into the game (not started), 3. Design decisions (owner), 4. Other paths, 4a. Content and data (+6 more)

### Community 6 - "Main engine suite and calibration"
Cohesion: 0.05
Nodes (33): B, D, E, out, path, root, camRow, chain (+25 more)

### Community 7 - "Lab and Engine Studio smoke tests"
Cohesion: 0.08
Nodes (14): assert, boot(), files, fs, page, run, vm, assert (+6 more)

### Community 8 - "Durability concept: code and tests"
Cohesion: 0.12
Nodes (12): CinderDurability, build(), E, f(), pid(), races(), U, assert (+4 more)

### Community 9 - "Docs: sim math audit"
Cohesion: 0.11
Nodes (17): Build 01 engine sim (sim\_engine.py and engine.js), Build 01 race, rating and economy, Build 02 Engine Studio (branch 05), Checks that passed, CINDER simulation math audit, Cross-model consistency, Factory turbo boost by engine (proposed, needs your check), High (+9 more)

### Community 10 - "Docs: Build 02 changelog"
Cohesion: 0.12
Nodes (16): 2026-12-20 · Shared engine v0.3.1, 2026-12-20 • v0.4.2 • Induction candidate, 2026-12-20 · v0.4 · Forced induction, 2026-12-21 · v0.4.4, 2026-12-21 · v0.4.5 · Heat and durability concept v0.2, 2026-12-21 · v0.4.6 · Blower rebound and durability concept v0.3, 2026-12-21 · v0.4.7 · Durability concept v0.3.1, CINDER Build 02, step 1: bug fixes (2026-12-20) (+8 more)

### Community 11 - "Docs: wear system proposal"
Cohesion: 0.14
Nodes (13): 10. How long things last, 11. What would change in code (not done, needs your go-ahead), 12. Decisions for you, 1. Design goals, 2. The points scale, 3. Subtle visibility, 4. Symptoms and debuffs, part by part, 5. Failure (+5 more)

### Community 12 - "Docs: engine README"
Cohesion: 0.18
Nodes (10): Changes from Engine Studio, CINDER shared engine, Build 02 v0.1 (2026-12-20), Engine data (v0.3): game/data/engine_specs.json, Files, Not done yet, PROPOSED values (need owner sign-off), Test results (v0.3), Turbo maps and knock (v0.3) (+2 more)

### Community 18 - "README.md"
Cohesion: 0.05
Nodes (36): Cross-checks without calibration changes, Dyno comparisons, Induction calibration • v0.4.1 candidate, Model changes, Reading the numbers, Decisions for you, Heat and durability: concept sim v0.3.1, How it plays (from the printout) (+28 more)

### Community 19 - "Docs: review brief"
Cohesion: 0.25
Nodes (7): 1. What CINDER is, 2. What is in this pack, 3. How to run, 4. How the model works (v0.3), 5. Calibration (16 builds, tolerance ±10%, aim ±5%), 6. What we'd like reviewed, CINDER – engine simulation review pack

### Community 21 - "Docs: v0.3.1 review pack"
Cohesion: 0.33
Nodes (5): Branch decision · 20 December 2026, CINDER · Build 02 · Shared engine v0.3.1, Integration notes, Verification, What changed

### Community 22 - "Docs: Engine Studio README"
Cohesion: 0.33
Nodes (5): Cinder 05 / Engine Studio, First test, Model scope, Rebuild and test, Using the engine outside the review screen

### Community 26 - "Docs: v0.4.1 readme"
Cohesion: 0.40
Nodes (4): CINDER • Build 02 • Shared engine v0.4.1, First comparison, Integration, Verification

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CinderEngine` connect `Engine Studio model (JS)` to `README.md`?**
  _High betweenness centrality (0.104) - this node is a cross-community bridge._
- **Should `Python sim: build and power model` be split into smaller, more focused modules?**
  _Cohesion score 0.08816326530612245 - nodes in this community are weakly interconnected._
- **Why does `fit()` connect `Induction calibration and drive comparison` to `Engine Studio model (JS)`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `Engine Studio model (JS)` be split into smaller, more focused modules?**
  _Cohesion score 0.07288135593220339 - nodes in this community are weakly interconnected._
- **Why does `CINDER Build 02, step 1: bug fixes (2026-12-20)` connect `Docs: Build 02 changelog` to `README.md`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `Regression tests: induction, blower, turbo` be split into smaller, more focused modules?**
  _Cohesion score 0.06282051282051282 - nodes in this community are weakly interconnected._
- **Should `Induction calibration and drive comparison` be split into smaller, more focused modules?**
  _Cohesion score 0.08502024291497975 - nodes in this community are weakly interconnected._