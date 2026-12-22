# Catalog audit, 2026-12-21

Every catalog part tested on its own job. A part passes if it changes that job by at least 3% in a build that suits it, or cuts at least 0.05 s from the older sim's quarter mile. "Unlock" means it raises the limit in the way, with other limits lifted.

Notes:

- The 297 entries now include 295 shared catalog parts and two bench-only turbo manifolds. Figures below predate the stricter combo requirements.
- Results use the bench's trial limits and set bonuses, with the engine's v0.4.13 intake restriction.
- Blow-off valves are tested in the [branch 06 bench](../06-boost/README.md), because a steady pull cannot show them.
- The quarter-mile figures come from the older Build 01 sim. Large fuel system times there are that sim collapsing without fuel.
- Bottle heater and purge kit affect a bottle over time, which this test does not run.

247 of 297 parts pass

| Category | Pass | Best effect | Parts that fail |
|---|---|---|---|
| air filter | 1/8 | +2% power 0.09 s | Drop-In Performance Filter (1.3%), 5" Big-Flow Cone Filter (1.2%), 3" Cone Filter (1.3%), 3.5" Cone Filter (1.3%), Honeycomb Air Filter (1.3%), Dry Panel Filter (1.3%), 4" Green Oiled Cone Filter (1.2%) |
| air intake | 1/8 | +2% power 0.14 s | Cold Air Intake (1.3%), Twin-Inlet Intake Kit (0.0%), Ram-Air Intake (2.2%), Short-Ram Intake (1.3%), Twin Pod Intake Kit (1.5%), 4" Big-Tube Cold Air Intake (1.2%), Carbon Twin Intake Kit (1.6%) |
| apex seals | 5/5 | +105% unlock |  |
| axles driveshaft | 2/2 | +130% unlock 0.02 s |  |
| block upgrade | 5/5 | +84% unlock 0.03 s |  |
| blow off valve | 0/1 |  0.02 s | Type FV2 Blow-Off Valve (0.0%) |
| blower pulley | 6/6 | +30% low-rpm power |  |
| boost controller | 3/3 | +85% unlock 0.08 s |  |
| camshaft | 8/8 | +20% unlock 0.40 s |  |
| clutch | 2/3 | +176% unlock 0.19 s | High-Stall Converter (0.4%) |
| connecting rods | 5/5 | +110% unlock 0.03 s |  |
| crank pulley | 3/3 | +11% low-rpm power |  |
| crankshaft | 6/6 | +57% unlock 0.19 s |  |
| cylinder head | 5/5 | +7% power 0.50 s |  |
| differential | 3/3 | +72% unlock 0.24 s |  |
| downpipe | 8/8 | +59% power 0.33 s |  |
| drive ratio gears | 4/4 | +14% power |  |
| ecu | 5/5 | +159% unlock 0.39 s |  |
| exhaust system | 9/9 | +60% power 0.39 s |  |
| final drive | 2/2 |  0.09 s |  |
| flywheel | 1/1 |  0.09 s |  |
| fuel pump | 5/5 | +279% unlock 25.03 s |  |
| fuel type kit | 8/8 | +36% power 0.03 s |  |
| header | 5/5 | +7% power 0.51 s |  |
| ignition | 5/7 | +7% power 0.15 s | Iridium Spark Plugs (0.2%), Performance Coil Packs (0.3%) |
| injectors | 5/5 | +281% unlock 25.03 s |  |
| intake manifold | 9/11 | +5% power 0.37 s | Ported Stock Intake Manifold (1.3%), Dual-Plane Low-Rise Manifold (0.0%) |
| intercooler | 8/8 | +31% power 0.05 s |  |
| methanol system | 1/1 | +6% low-rpm power 0.20 s |  |
| muffler | 2/2 | +3% power 0.14 s |  |
| multi turbo | 3/3 | +26% power 0.31 s |  |
| nitrous controller | 2/2 | +11% unlock |  |
| nitrous support | 0/2 |  | Nitrous Bottle Heater (0.0%), Nitrous Purge Kit (0.0%) |
| nitrous system | 17/17 | +655% power |  |
| pistons | 7/7 | +140% unlock 0.08 s |  |
| radiator | 3/3 | +12% repeat pulls 0.02 s |  |
| rotary housing | 3/3 | +62% unlock |  |
| rotary port apex | 4/5 | +14% power | Street Port Kit (2.7%) |
| rotary shaft | 2/2 | +29% unlock |  |
| single turbo | 14/14 | +230% power 0.50 s |  |
| supercharger kit | 24/24 | +143% low-rpm power 0.22 s |  |
| suspension | 5/8 |  0.26 s | Sport Coilovers (0.0%), Street Coilovers (0.0%), Lowering Springs (0.0%) |
| throttle body | 2/5 | +3% power 0.15 s | Big-Bore Throttle Body (1.2%), Ported Throttle Body (1.3%), Twin Throttle Body (1.6%) |
| tire | 5/5 |  2.21 s |  |
| transmission | 3/4 | +97% unlock 0.18 s | Dual-Clutch Upgrade (0.0%) |
| turbo manifold | 3/4 | +11% low-rpm power | High-Flow Turbo Manifold (2.8%) |
| wastegate | 3/5 | +4% unlock | Upgraded Wastegate Actuator (2.4%), MV-S 38 mm Wastegate (2.8%) |
| weight reduction | 9/20 |  0.21 s | Full Roll Cage (0.0%), Battery Relocation Kit (0.0%), Lexan Windows (0.0%), Subframe Connectors (0.0%), Carbon-Fiber Hood (0.0%), Fiberglass Cowl Hood (0.0%), Fiberglass Bumpers (0.0%), Half Cage (0.0%), Blower Scoop & Hat (0.0%), Carbon-Fiber Trunk Lid (0.0%), 10-Point Chromoly Cage (0.0%) |
| wheel | 6/12 |  0.08 s | Deep-Dish 3-Piece Wheels (0.0%), Flow-Formed Wheels (0.0%), Split 5-Spoke Wheels (0.0%), Classic 5-Spoke Mags (0.0%), Cross-Spoke Mesh Wheels (0.0%), 5-Star Drag Wheels (0.0%) |

No stronger than the tier below: Dual-Clutch Upgrade, Billet Pro Mod Rods, Pro Mod Billet Crankshaft, Boost Camshaft, Mechanical Drag Fuel Pump, Tuned ECU, 60mm External Wastegate, Billet Rotor Housings, Billet Pro Mod Pistons, Terminator X Max ECU, Race Apex Seals, Aluminum Race Block, Billet Pro Mod Apex Seals, Billet Eccentric Shaft, Titanium Race Rods, Billet Crankshaft, Billet Race Block, 50mm External Wastegate
