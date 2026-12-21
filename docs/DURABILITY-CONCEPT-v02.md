# Heat and durability: concept sim v0.2

**Superseded by [v0.3](DURABILITY-CONCEPT-v03.md) (kept as history).**

**Status: concept for owner review. Not approved, not integrated, no catalog edits, no new parts, no new player controls.** All numbers are PROPOSED game estimates. The working title is not a registered feature ID. Assign one if you adopt it.

Code: `engine/cinder-durability.js`. Tests: `node engine/test-durability.js` (18 groups). Printouts: `docs/durability-scenarios-v02.txt`, `durability-hold-v02.txt`, `durability-wear-v02.txt`. The v0.1 document is kept as history.

## Owner decisions applied

| Decision | What the concept does now |
|---|---|
| Heat must not affect dyno tuning | Three modes: `dyno`, `road`, `race`. In `dyno` the engine always sees factory temperatures. Temperatures are not simulated, so nothing overheats, soaks or trims power. Each dyno pull also starts from rest and clears the engine's own blower-housing heat. |
| Dyno wear: yes, very small | Dyno wear is 1% of road wear. A 770 hp build on stock internals loses 0.25 points over 20 dyno pulls, against about 16 on the road. |
| No random failure on the dyno | Failure is off in `dyno` mode. |
| No ceiling drop | Removed. Repair restores 100. There is no per-part maximum, so rarity and value can set their own later. |
| Failure fails the engine | A failed part sets the engine out. Power and torque are zero, the pull stops, and nothing runs until the part is repaired. |
| Power debuffs belong to the rarity/collection branch | The wear power debuff is off (`derateOn: false`). The formula remains as an optional hook. **I read your note this way. Tell me if you meant it differently.** |
| Health as bar and points | `display()` returns per part and overall: points out of 100, a bar, and a band (good 70+, worn 35 to 69, critical under 35, failed). |
| Cash cost, shop, individual or all | `quote()` prices repairs, `repair()` repairs one part, a list or everything, with an optional cash limit. |
| No oil cooler | None modeled or proposed. Oil temperature is driven by the engine's own heat and the coolant loop. |

## Heat, softened

Heat is gentler than v0.1: the coolant share of engine heat drops from 60% to 52% and the radiator is 16% stronger. Stock cars never need cooling parts. Only high-power builds do, and only on hot days or at low airspeed.

| Road scenario (full throttle, 2 minutes) | Coolant | Power |
|---|---|---|
| Stock Camaro SS, 80 mph, 20 °C | 91 °C | 420 to 413 hp |
| Stock Camaro SS, 40 mph, 38 °C | 98 °C | 398 to 392 hp |
| 770 hp build, stock radiator, 80 mph, 20 °C | 103 °C | 758 to 712 hp |
| 770 hp build, stock radiator, 40 mph, 38 °C | 120 °C | 709 to 545 hp |
| Same, Dual Radiator Kit | 106 °C | 709 to 670 hp |

Heat soak still lowers charge-air power on back-to-back road or race passes (about 8% over six passes, 483 to 444 hp, on the uncooled blower build) and clears after parking.

## Wear

Unchanged from v0.1: condition 0 to 100 per consolidated component, wear = rate × stress ratio¹⁰ (nothing below 0.5), with heat, cold start, knock and lean multipliers on the road. Life at a ratio of 1.0 is 400 full pulls.

| Build (one 10 s pull) | Weakest part | Pulls left |
|---|---|---|
| Stock, 454 hp | Pistons and rings | about 14,000 |
| 773 hp, stock internals | Pistons and rings (ratio 1.39) | about 80 |
| 774 hp, billet internals | Clutch and transmission | about 650 |
| 867 hp, +28 psi, E85 | Clutch and transmission | about 160 |

Condition feeds the engine's own health rule, so worn parts are stressed harder.

## Failure

A part fails when its condition reaches 0, or earlier by chance when it runs above its stress limit (the hazard grows with overload and wear). Chance needs a random source from the caller, so results can be seeded and repeated. A stock engine cannot fail in 300 passes. The 773 hp build on stock internals failed on pass 67 in the seeded demo.

Any failed part puts the car out of action and names the part ("Engine out: Pistons and rings"). All failures behave the same here. If some failures should only limp (cooling, drive), that is a follow-up decision.

## The shop

Repair cost = the part's value × 0.30 × how worn it is, with a $50 minimum per part. A failed part costs 1.5 times as much.

- **Value** is the catalog price of the installed part for that component (pistons, rods, crank, block, cam and head, turbo or blower, clutch, transmission, differential and axles, radiator, apex seals). Because catalog prices already reflect rarity and quality, a legendary part costs more to repair with no extra rule.
- A stock part with no catalog entry uses a share of the engine's value (the swap price, or 8% of the car's price, minimum $3,000). The driveline uses 4% of the car's price.
- `repair(g, s, 'all', cash)` repairs worst-first. It skips anything it cannot afford and carries on with cheaper parts, so it never refuses to start.
- Repairing every failed part brings the engine back.

Example (770 hp build after failure): pistons $443 (failed), block $225, rods $63, crank $60, clutch and transmission $64, turbo or blower $50, valvetrain $50. All: $955. With $500 it repairs pistons and the turbo or blower for $493 and the engine runs again. The rest costs $462.

## Display

```
Overall  ░░░░░░░░░░   0/100  failed
Block and head          ███████░░░  65.4/100  worn
Pistons and rings       ░░░░░░░░░░     0/100  failed
Rods and bearings       ███████░░░  73.5/100  good
```

Overall is half the weakest part plus half the average, so one bad part drags it down. It reads 0 while the engine is out.

## Limits and open choices

- The repair rate, minimum fee, surcharge and engine share are first guesses. They are the dials to tune against the economy branch.
- Wear and heat constants are game assumptions with no measured source.
- The wrapper holds the state between pulls. Nothing is saved yet, and nothing is connected to a UI, a garage or a studio. Not browser-tested.
- Open: should every failure be a full stop, or should cooling and turbo failures be limp-home? Should repairs take time, or be instant for cash?

## Interface

```js
const U = require('./engine/cinder-durability.js').make(E);
const g = E.build(carId, partIds, null, { map: 'competition', boost: 18 });
const s = U.newState(g, { mode: 'road', warm: true, ambient: 20 });   // 'dyno' | 'road' | 'race'
U.pull(g, s, { airMph: 60, rng });      // stops at a failure; rng is optional
U.hold(g, s, 60, { rpm: 5200, airMph: 40 });
U.rest(g, s, 120, { engineOn: false });
U.display(g, s);                        // bars and points
U.quote(g, s, 'all');                   // or one key, or a list
U.repair(g, s, 'all', cash);            // or 'piston', ['rod','crank']
```
