# Graph Report - b02_v046  (2026-12-21)

## Corpus Check
- 62 files · ~276,940 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: .log 3, .in 1)

## Summary
- 564 nodes · 881 edges · 38 communities (27 shown, 11 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Build
- engine.cjs
- model.js
- test-v04.js
- test-v042.js
- Build
- test.js
- smoke.cjs
- test-durability.js
- CINDER simulation math audit
- CINDER Build 02, step 1: bug fixes (2026-12-20)
- CINDER wear and durability system: playability proposal v0.1
- CINDER shared engine, Build 02 v0.1 (2026-12-20)
- trial-v043.js
- Heat and durability: concept sim v0.1 (superseded by v0.2, kept as decision history)
- calibrate.js
- README.md
- Heat and durability: concept sim v0.2
- CINDER • Build 02 • Induction lab v0.4.6
- CINDER – engine simulation review pack
- Ownership
- CINDER · Build 02 · Shared engine v0.3.1
- Cinder 05 / Engine Studio
- Induction calibration • v0.4.1 candidate
- Heat and durability: concept sim v0.3
- Branches 05, 06 and 07 • Shared engine v0.4.2
- CINDER • Build 02 • Shared engine v0.4.1
- Heat and durability: concept sim v0.3.1
- Removing the +14% trial: what changed and what is left to decide
- cinder-durability.v02-previous.js
- cinder-durability.v03-previous.js
- cinder-engine.v02-previous.js
- cinder-engine.v031-previous.js
- cinder-engine.v043-previous.js
- cinder-engine.v045-previous.js
- cinder-engine.v04-previous.js
- chain

## God Nodes (most connected - your core abstractions)
1. `Build` - 30 edges
2. `Build` - 29 edges
3. `point()` - 14 edges
4. `point()` - 14 edges
5. `normalize()` - 12 edges
6. `normalize()` - 12 edges
7. `sweep()` - 11 edges
8. `sweep()` - 11 edges
9. `clamp()` - 10 edges
10. `clamp()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `strongest()` --calls--> `Build`  [EXTRACTED]
  game/sim/test_build02_step1.py → game/sim/sim_engine.py
- `fits()` --calls--> `run()`  [EXTRACTED]
  game/sim/test_sim.py → game/sim/sim_engine.py

## Import Cycles
- None detected.

## Communities (38 total, 11 thin omitted)

### Community 0 - "Build"
Cohesion: 0.06
Nodes (13): Build, shp(), potential(), nos_frac(), tq_at(), default_tune(), dens(), interp() (+5 more)

### Community 1 - "engine.cjs"
Cohesion: 0.07
Nodes (60): airPath(), anchor(), area(), area0, best(), blocks, boostAt(), boosted() (+52 more)

### Community 2 - "model.js"
Cohesion: 0.07
Nodes (59): airPath(), anchor(), area(), area0, best(), blocks, boostAt(), boosted() (+51 more)

### Community 3 - "test-v04.js"
Cohesion: 0.06
Nodes (23): cases, engines, sample(), support, CinderEngine, CinderEngine, assert, E (+15 more)

### Community 4 - "test-v042.js"
Cohesion: 0.09
Nodes (22): cases, engines, sample(), support, off, on, parts, setup (+14 more)

### Community 6 - "test.js"
Cohesion: 0.07
Nodes (24): camRow, D, drops, E, ecu2, ev, fd, Fit (+16 more)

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

### Community 13 - "trial-v043.js"
Cohesion: 0.20
Nodes (6): B, D, E, out, path, root

### Community 14 - "Heat and durability: concept sim v0.1 (superseded by v0.2, kept as decision history)"
Cohesion: 0.20
Nodes (9): Heat, Heat and durability: concept sim v0.1 (superseded by v0.2, kept as decision history), Interface, Limits, Questions for the owner, Service (proposed), Wear, What a failure could do (not built) (+1 more)

### Community 15 - "calibrate.js"
Cohesion: 0.20
Nodes (7): B, D, E, out, path, root, target()

### Community 17 - "Heat and durability: concept sim v0.2"
Cohesion: 0.22
Nodes (9): Display, Failure, Heat and durability: concept sim v0.2, Heat, softened, Interface, Limits and open choices, Owner decisions applied, The shop (+1 more)

### Community 18 - "CINDER • Build 02 • Induction lab v0.4.6"
Cohesion: 0.25
Nodes (8): CINDER • Build 02 • Induction lab v0.4.6, Files, Overdrive and wear (from v0.4.3), Reproduction, Try these comparisons, v0.4.4 changes, v0.4.6 changes, v0.4.7 changes

### Community 19 - "CINDER – engine simulation review pack"
Cohesion: 0.25
Nodes (7): 1. What CINDER is, 2. What is in this pack, 3. How to run, 4. How the model works (v0.3), 5. Calibration (16 builds, tolerance ±10%, aim ±5%), 6. What we'd like reviewed, CINDER – engine simulation review pack

### Community 20 - "Ownership"
Cohesion: 0.33
Nodes (5): Model limits and calibration status, Node example from package root, Ownership, Shared induction and nitrous contract • v0.4, Time, units and lifecycle

### Community 21 - "CINDER · Build 02 · Shared engine v0.3.1"
Cohesion: 0.33
Nodes (5): Branch decision · 20 December 2026, CINDER · Build 02 · Shared engine v0.3.1, Integration notes, Verification, What changed

### Community 22 - "Cinder 05 / Engine Studio"
Cohesion: 0.33
Nodes (5): Cinder 05 / Engine Studio, First test, Model scope, Rebuild and test, Using the engine outside the review screen

### Community 23 - "Induction calibration • v0.4.1 candidate"
Cohesion: 0.40
Nodes (5): Cross-checks without calibration changes, Dyno comparisons, Induction calibration • v0.4.1 candidate, Model changes, Reading the numbers

### Community 24 - "Heat and durability: concept sim v0.3"
Cohesion: 0.40
Nodes (5): API (what changed), Decisions for you, Heat and durability: concept sim v0.3, How it plays, What changed from v0.2, from your notes

### Community 25 - "Branches 05, 06 and 07 • Shared engine v0.4.2"
Cohesion: 0.40
Nodes (5): 475 hp reproduction, Background references, Branches 05, 06 and 07 • Shared engine v0.4.2, Four calculations, Validation boundaries

### Community 26 - "CINDER • Build 02 • Shared engine v0.4.1"
Cohesion: 0.40
Nodes (4): CINDER • Build 02 • Shared engine v0.4.1, First comparison, Integration, Verification

### Community 27 - "Heat and durability: concept sim v0.3.1"
Cohesion: 0.50
Nodes (4): Decisions for you, Heat and durability: concept sim v0.3.1, How it plays (from the printout), Your notes, applied

### Community 28 - "Removing the +14% trial: what changed and what is left to decide"
Cohesion: 0.50
Nodes (3): Removing the +14% trial: what changed and what is left to decide, The owner's goal is still open, Why

## Knowledge Gaps
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CINDER Build 02, step 1: bug fixes (2026-12-20)` connect `CINDER Build 02, step 1: bug fixes (2026-12-20)` to `README.md`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `Build` be split into smaller, more focused modules?**
  _Cohesion score 0.060528559249786874 - nodes in this community are weakly interconnected._
- **Should `engine.cjs` be split into smaller, more focused modules?**
  _Cohesion score 0.06861239119303636 - nodes in this community are weakly interconnected._
- **Should `model.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07033315705975675 - nodes in this community are weakly interconnected._
- **Should `test-v04.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05919661733615222 - nodes in this community are weakly interconnected._
- **Should `test-v042.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09411764705882353 - nodes in this community are weakly interconnected._
- **Should `test.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07142857142857142 - nodes in this community are weakly interconnected._