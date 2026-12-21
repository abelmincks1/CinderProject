# Graph Report - roadmap  (2026-12-21)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 107 nodes · 260 edges · 6 communities
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b37576fa`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Forced induction + Engine simulation
- Production & quality + Economy & online
- Garage & interface + Vision & core loop
- Rarity & progression + Racing & physics
- Vehicles & customization + Parts store & fitment
- Engine simulation + Tuning & diagnostics

## God Nodes (most connected - your core abstractions)
1. `Phase 1: Complete the simulation (8/19 started)` - 22 edges
2. `Phase 3: Content and progression (2/16 started)` - 19 edges
3. `CINDER project` - 18 edges
4. `05-01 Torque and horsepower · Documented [wip]` - 17 edges
5. `05-06 Reliability · Proposed [wip]` - 14 edges
6. `08 Racing & physics (1/6 started)` - 12 edges
7. `Phase 2: Playable vertical slice (3/8 started)` - 11 edges
8. `05 Engine simulation (4/6 started)` - 10 edges
9. `06 Forced induction (4/7 started)` - 10 edges
10. `07 Tuning & diagnostics (2/6 started)` - 10 edges

## Surprising Connections (you probably didn't know these)
- `01-01 Core gameplay loop · Proposed [todo]` --depends_on--> `08-01 Quarter-mile simulation · Documented [wip]`  [EXTRACTED]
  roadmap/project.json → roadmap/project.json  _Bridges community 2 → community 3_
- `02 Garage & interface (2/4 started)` --feeds--> `07 Tuning & diagnostics (2/6 started)`  [EXTRACTED]
  roadmap/project.json → roadmap/project.json  _Bridges community 2 → community 0_
- `02-03 Inventory & installation · Proposed [todo]` --depends_on--> `03-01 Vehicle roster · Documented [done]`  [EXTRACTED]
  roadmap/project.json → roadmap/project.json  _Bridges community 2 → community 4_
- `03-02 Engine swaps · Documented [wip]` --depends_on--> `05-01 Torque and horsepower · Documented [wip]`  [EXTRACTED]
  roadmap/project.json → roadmap/project.json  _Bridges community 4 → community 0_
- `03-04 Visual customization · Proposed [todo]` --depends_on--> `11-01 Art direction · Established [wip]`  [EXTRACTED]
  roadmap/project.json → roadmap/project.json  _Bridges community 4 → community 1_

## Import Cycles
- None detected.

## Communities (6 total, 0 thin omitted)

### Community 0 - "Forced induction + Engine simulation"
Cohesion: 0.21
Nodes (20): 05 Engine simulation (4/6 started), 06 Forced induction (4/7 started), 07 Tuning & diagnostics (2/6 started), 05-01 Torque and horsepower · Documented [wip], 05-02 Blocks and internals · Proposed [todo], 05-03 Heads and camshafts · Proposed [todo], 05-04 Fuel delivery · Documented [wip], 06-01 Modular turbo headers · Owner direction [todo] (+12 more)

### Community 1 - "Production & quality + Economy & online"
Cohesion: 0.19
Nodes (16): 04 Parts store & fitment (4/4 started), 10 Economy & online (0/6 started), 11 Production & quality (2/6 started), 04-04 Part artwork · In review [wip], 10-03 Player marketplace · Proposed [todo], 10-04 Online competitive rank · Proposed [todo], 10-05 On the Line · Documented [todo], 10-06 Live content · Proposed [todo] (+8 more)

### Community 2 - "Garage & interface + Vision & core loop"
Cohesion: 0.16
Nodes (12): 01 Vision & core loop (1/3 started), 02 Garage & interface (2/4 started), 01-01 Core gameplay loop · Proposed [todo], 01-02 Design pillars · Established [done], 01-03 Progression · Proposed [todo], 02-01 Home workshop · Prototype [wip], 02-02 Single-car garage · Prototype [wip], 02-03 Inventory & installation · Proposed [todo] (+4 more)

### Community 3 - "Rarity & progression + Racing & physics"
Cohesion: 0.22
Nodes (17): 08 Racing & physics (1/6 started), 09 Rarity & progression (0/6 started), 12 Graphics & assets, 04-03 Ratings & pricing · Established [wip], 08-01 Quarter-mile simulation · Documented [wip], 08-03 Tires and suspension · Proposed [todo], 08-04 Race formats · Proposed [todo], 08-05 AI opponents · Proposed [todo] (+9 more)

### Community 4 - "Vehicles & customization + Parts store & fitment"
Cohesion: 0.15
Nodes (10): 03 Vehicles & customization (2/5 started), 03-01 Vehicle roster · Documented [done], 03-02 Engine swaps · Documented [wip], 03-03 Transmission swaps · Proposed [todo], 03-04 Visual customization · Proposed [todo], 03-05 Vehicle identity · Proposed [todo], 04-01 Catalog organization · Documented [wip], 04-02 Compatibility · Established [wip] (+2 more)

### Community 5 - "Engine simulation + Tuning & diagnostics"
Cohesion: 0.24
Nodes (3): 05-05 Cooling and lubrication · Proposed [wip], 05-06 Reliability · Proposed [wip], 07-06 Tune protection · Proposed [todo]

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `05-01 Torque and horsepower · Documented [wip]` connect `Forced induction + Engine simulation` to `Vehicles & customization + Parts store & fitment`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Why does `08 Racing & physics (1/6 started)` connect `Rarity & progression + Racing & physics` to `Forced induction + Engine simulation`, `Production & quality + Economy & online`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Why does `07 Tuning & diagnostics (2/6 started)` connect `Forced induction + Engine simulation` to `Garage & interface + Vision & core loop`, `Engine simulation + Tuning & diagnostics`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._