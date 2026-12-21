# Graph Report - b02_v046  (2026-12-21)

## Corpus Check
- 47 files · ~136,747 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .in 1)

## Summary
- 425 nodes · 624 edges · 19 communities (18 shown, 1 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `370663af`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Build
- sim_engine.py
- model.js
- test-v04.js
- test-v042.js
- test-v031.js
- test.js
- smoke.cjs
- test-durability.js
- CINDER simulation math audit
- CINDER Build 02, step 1: bug fixes (2026-12-20)
- CINDER wear and durability system: playability proposal v0.1
- CINDER shared engine, Build 02 v0.1 (2026-12-20)
- README.md
- CINDER – engine simulation review pack
- CINDER · Build 02 · Shared engine v0.3.1
- Cinder 05 / Engine Studio
- CINDER • Build 02 • Shared engine v0.4.1

## God Nodes (most connected - your core abstractions)
1. `Build` - 30 edges
2. `point()` - 14 edges
3. `normalize()` - 12 edges
4. `sweep()` - 11 edges
5. `clamp()` - 10 edges
6. `sp()` - 9 edges
7. `build()` - 7 edges
8. `fit()` - 7 edges
9. `visit()` - 7 edges
10. `dens()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/calibrate-induction.js → engine_studio/model.js
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/compare-drive.js → engine_studio/model.js
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/calibrate-induction-v041.js → engine_studio/model.js
- `strongest()` --calls--> `Build`  [EXTRACTED]
  game/sim/test_build02_step1.py → game/sim/sim_engine.py
- `fits()` --calls--> `run()`  [EXTRACTED]
  game/sim/test_sim.py → game/sim/sim_engine.py

## Import Cycles
- None detected.

## Communities (19 total, 1 thin omitted)

### Community 0 - "Build"
Cohesion: 0.09
Nodes (9): Build, shp(), potential(), nos_frac(), tq_at(), default_tune(), dens(), interp() (+1 more)

### Community 1 - "sim_engine.py"
Cohesion: 0.15
Nodes (4): is_rotary(), _load(), strongest(), fits()

### Community 2 - "model.js"
Cohesion: 0.07
Nodes (60): engines, airPath(), anchor(), area(), area0, best(), blocks, boostAt() (+52 more)

### Community 3 - "test-v04.js"
Cohesion: 0.20
Nodes (8): assert, base, E, finite(), large, near(), parts, turbo

### Community 4 - "test-v042.js"
Cohesion: 0.06
Nodes (28): cases, engines, sample(), support, cases, sample(), support, off (+20 more)

### Community 5 - "test-v031.js"
Cohesion: 0.28
Nodes (5): assert, E, finite(), near(), previous

### Community 6 - "test.js"
Cohesion: 0.05
Nodes (34): B, D, E, out, path, root, CinderEngine, camRow (+26 more)

### Community 7 - "smoke.cjs"
Cohesion: 0.09
Nodes (14): assert, boot(), files, fs, page, run, vm, assert (+6 more)

### Community 8 - "test-durability.js"
Cohesion: 0.12
Nodes (12): CinderDurability, build(), E, f(), pid(), races(), U, assert (+4 more)

### Community 9 - "CINDER simulation math audit"
Cohesion: 0.11
Nodes (17): Build 01 engine sim (sim\_engine.py and engine.js), Build 01 race, rating and economy, Build 02 Engine Studio (branch 05), Checks that passed, CINDER simulation math audit, Cross-model consistency, Factory turbo boost by engine (proposed, needs your check), High (+9 more)

### Community 10 - "CINDER Build 02, step 1: bug fixes (2026-12-20)"
Cohesion: 0.12
Nodes (16): 2026-12-20 · Shared engine v0.3.1, 2026-12-20 • v0.4.2 • Induction candidate, 2026-12-20 · v0.4 · Forced induction, 2026-12-21 · v0.4.4, 2026-12-21 · v0.4.5 · Heat and durability concept v0.2, 2026-12-21 · v0.4.6 · Blower rebound and durability concept v0.3, 2026-12-21 · v0.4.7 · Durability concept v0.3.1, CINDER Build 02, step 1: bug fixes (2026-12-20) (+8 more)

### Community 11 - "CINDER wear and durability system: playability proposal v0.1"
Cohesion: 0.14
Nodes (13): 10. How long things last, 11. What would change in code (not done, needs your go-ahead), 12. Decisions for you, 1. Design goals, 2. The points scale, 3. Subtle visibility, 4. Symptoms and debuffs, part by part, 5. Failure (+5 more)

### Community 12 - "CINDER shared engine, Build 02 v0.1 (2026-12-20)"
Cohesion: 0.18
Nodes (10): Changes from Engine Studio, CINDER shared engine, Build 02 v0.1 (2026-12-20), Engine data (v0.3): game/data/engine_specs.json, Files, Not done yet, PROPOSED values (need owner sign-off), Test results (v0.3), Turbo maps and knock (v0.3) (+2 more)

### Community 18 - "README.md"
Cohesion: 0.05
Nodes (36): Cross-checks without calibration changes, Dyno comparisons, Induction calibration • v0.4.1 candidate, Model changes, Reading the numbers, Decisions for you, Heat and durability: concept sim v0.3.1, How it plays (from the printout) (+28 more)

### Community 19 - "CINDER – engine simulation review pack"
Cohesion: 0.25
Nodes (7): 1. What CINDER is, 2. What is in this pack, 3. How to run, 4. How the model works (v0.3), 5. Calibration (16 builds, tolerance ±10%, aim ±5%), 6. What we'd like reviewed, CINDER – engine simulation review pack

### Community 21 - "CINDER · Build 02 · Shared engine v0.3.1"
Cohesion: 0.33
Nodes (5): Branch decision · 20 December 2026, CINDER · Build 02 · Shared engine v0.3.1, Integration notes, Verification, What changed

### Community 22 - "Cinder 05 / Engine Studio"
Cohesion: 0.33
Nodes (5): Cinder 05 / Engine Studio, First test, Model scope, Rebuild and test, Using the engine outside the review screen

### Community 26 - "CINDER • Build 02 • Shared engine v0.4.1"
Cohesion: 0.40
Nodes (4): CINDER • Build 02 • Shared engine v0.4.1, First comparison, Integration, Verification

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `fit()` connect `model.js` to `test-v042.js`?**
  _High betweenness centrality (0.160) - this node is a cross-community bridge._
- **Should `Build` be split into smaller, more focused modules?**
  _Cohesion score 0.08816326530612245 - nodes in this community are weakly interconnected._
- **Why does `engines` connect `test-v042.js` to `model.js`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Should `model.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06861239119303636 - nodes in this community are weakly interconnected._
- **Why does `engines` connect `model.js` to `test-v042.js`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `test-v042.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0593990216631726 - nodes in this community are weakly interconnected._
- **Should `test.js` be split into smaller, more focused modules?**
  _Cohesion score 0.04983388704318937 - nodes in this community are weakly interconnected._