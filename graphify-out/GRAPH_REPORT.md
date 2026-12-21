# Graph Report - b02_v046  (2026-12-21)

## Corpus Check
- 138 files · ~149,579 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .in 1)

## Summary
- 479 nodes · 698 edges · 25 communities (22 shown, 3 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b37576fa`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Python sim: build and power model
- Python sim: part fitment and loading
- Engine Studio model (JS)
- test-v041.js
- Induction calibration and drive comparison
- 3. Phases
- Main engine suite and calibration
- Lab and Engine Studio smoke tests
- test-durability.js
- Docs: sim math audit
- Docs: Build 02 changelog
- Docs: wear system proposal
- Docs: engine README
- CINDER progress
- test-v04.js
- durability-scenarios.js
- test-v031.js
- test-v046.js
- README.md
- Docs: review brief
- scorecard.sh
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
7. `main()` - 7 edges
8. `anchor()` - 7 edges
9. `build()` - 7 edges
10. `visit()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/calibrate-induction.js → engine_studio/model.js
- `CinderEngine` --indirect_call--> `anchor()`  [INFERRED]
  engine/cinder-engine.js → engine_studio/model.js
- `CinderEngine` --indirect_call--> `point()`  [INFERRED]
  engine/cinder-engine.js → engine_studio/model.js
- `CinderEngine` --indirect_call--> `sweep()`  [INFERRED]
  engine/cinder-engine.js → engine_studio/model.js
- `engines` --indirect_call--> `fit()`  [INFERRED]
  engine/calibrate-induction-v041.js → engine_studio/model.js

## Import Cycles
- None detected.

## Communities (25 total, 3 thin omitted)

### Community 0 - "Python sim: build and power model"
Cohesion: 0.09
Nodes (9): Build, shp(), potential(), nos_frac(), tq_at(), default_tune(), dens(), interp() (+1 more)

### Community 1 - "Python sim: part fitment and loading"
Cohesion: 0.10
Nodes (10): is_rotary(), _load(), strongest(), fits(), build(), code_id(), graphify(), main() (+2 more)

### Community 2 - "Engine Studio model (JS)"
Cohesion: 0.07
Nodes (57): CinderEngine, airPath(), anchor(), area(), area0, best(), blocks, boostAt() (+49 more)

### Community 3 - "test-v041.js"
Cohesion: 0.21
Nodes (4): cases, sample(), support, assert

### Community 4 - "Induction calibration and drive comparison"
Cohesion: 0.09
Nodes (25): cases, engines, sample(), support, engines, off, on, parts (+17 more)

### Community 5 - "3. Phases"
Cohesion: 0.07
Nodes (27): 1. Where the project stands, 2. Decisions that block the most work [owner], 3. Phases, 4. Cross-cutting tracks (run alongside every phase), 5. Risks, 6. Suggested next five steps, CINDER full project roadmap, Phase 0: Foundation (in progress) (+19 more)

### Community 6 - "Main engine suite and calibration"
Cohesion: 0.05
Nodes (33): B, D, E, out, path, root, camRow, chain (+25 more)

### Community 7 - "Lab and Engine Studio smoke tests"
Cohesion: 0.09
Nodes (14): assert, boot(), files, fs, page, run, vm, assert (+6 more)

### Community 8 - "test-durability.js"
Cohesion: 0.17
Nodes (5): assert, EV, finite(), ROT, SUPPORT

### Community 9 - "Docs: sim math audit"
Cohesion: 0.11
Nodes (17): Build 01 engine sim (sim\_engine.py and engine.js), Build 01 race, rating and economy, Build 02 Engine Studio (branch 05), Checks that passed, CINDER simulation math audit, Cross-model consistency, Factory turbo boost by engine (proposed, needs your check), High (+9 more)

### Community 10 - "Docs: Build 02 changelog"
Cohesion: 0.11
Nodes (18): 2026-12-20 · Shared engine v0.3.1, 2026-12-20 • v0.4.2 • Induction candidate, 2026-12-20 · v0.4 · Forced induction, 2026-12-21 · Clutch caps (owner approved A and B), 2026-12-21 · Engine simulation review (05-01): decision, no physics change, 2026-12-21 · v0.4.4, 2026-12-21 · v0.4.5 · Heat and durability concept v0.2, 2026-12-21 · v0.4.6 · Blower rebound and durability concept v0.3 (+10 more)

### Community 11 - "Docs: wear system proposal"
Cohesion: 0.14
Nodes (13): 10. How long things last, 11. What would change in code (not done, needs your go-ahead), 12. Decisions for you, 1. Design goals, 2. The points scale, 3. Subtle visibility, 4. Symptoms and debuffs, part by part, 5. Failure (+5 more)

### Community 12 - "Docs: engine README"
Cohesion: 0.18
Nodes (10): Changes from Engine Studio, CINDER shared engine, Build 02 v0.1 (2026-12-20), Engine data (v0.3): game/data/engine_specs.json, Files, Not done yet, PROPOSED values (need owner sign-off), Test results (v0.3), Turbo maps and knock (v0.3) (+2 more)

### Community 14 - "test-v04.js"
Cohesion: 0.20
Nodes (8): assert, base, E, finite(), large, near(), parts, turbo

### Community 15 - "durability-scenarios.js"
Cohesion: 0.24
Nodes (7): CinderDurability, build(), E, f(), pid(), races(), U

### Community 16 - "test-v031.js"
Cohesion: 0.28
Nodes (5): assert, E, finite(), near(), previous

### Community 17 - "test-v046.js"
Cohesion: 0.29
Nodes (3): assert, E, kits

### Community 18 - "README.md"
Cohesion: 0.04
Nodes (38): Cross-checks without calibration changes, Dyno comparisons, Induction calibration • v0.4.1 candidate, Model changes, Reading the numbers, Decisions for you, Heat and durability: concept sim v0.3.1, How it plays (from the printout) (+30 more)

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
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CinderEngine` connect `Engine Studio model (JS)` to `README.md`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **Should `Python sim: build and power model` be split into smaller, more focused modules?**
  _Cohesion score 0.08816326530612245 - nodes in this community are weakly interconnected._
- **Why does `CINDER Build 02, step 1: bug fixes (2026-12-20)` connect `Docs: Build 02 changelog` to `README.md`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `Python sim: part fitment and loading` be split into smaller, more focused modules?**
  _Cohesion score 0.10160427807486631 - nodes in this community are weakly interconnected._
- **Why does `fit()` connect `Induction calibration and drive comparison` to `Engine Studio model (JS)`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `Engine Studio model (JS)` be split into smaller, more focused modules?**
  _Cohesion score 0.07288135593220339 - nodes in this community are weakly interconnected._
- **Should `Induction calibration and drive comparison` be split into smaller, more focused modules?**
  _Cohesion score 0.08534850640113797 - nodes in this community are weakly interconnected._