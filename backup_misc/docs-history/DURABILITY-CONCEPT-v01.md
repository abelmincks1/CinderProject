# Heat and durability: concept sim v0.1 (superseded by v0.2, kept as decision history)

> The owner answered the five questions at the end of this document on 2026-12-21. See `DURABILITY-CONCEPT-v02.md`. Changes: heat no longer affects the dyno, the refinish ceiling is gone, failure fails the engine, health shows as a bar and points, repairs cost cash at a shop, and no oil cooler.

**Status: concept for owner review. Not approved, not integrated, no catalog edits, no new player controls.** Every number is a PROPOSED game estimate, not measured data and not vehicle advice. The working title is not a registered feature ID. Assign one if you adopt it.

Code: `engine/cinder-durability.js`. Tests: `node engine/test-durability.js` (14 groups). Printouts: `node engine/durability-scenarios.js`, and `docs/durability-*.txt`.

## What problem it solves

The shared engine already reacts to temperature and to component health. Its power trims at coolant above 106 °C and oil above 126 °C, its knock model reads charge temperature, and every stress ratio is divided by a health factor. But nothing in the project **changes** those inputs over time. Every pull starts from the same default temperatures and brand-new parts. The concept layer is the missing driver. It evolves four temperatures and a condition per component, and feeds both back through the engine's existing `heat` and `health` inputs. It adds no new engine inputs. With the layer off, engine output is unchanged (test: row-for-row identical at factory temperatures across cars, swaps, an EV and a rotary).

## Heat

Four lumped temperatures, updated every time step from the work the engine just did.

| Node | Heated by | Cooled by | Feeds back as |
|---|---|---|---|
| Coolant | 60% of crank power at full load, plus idle/friction heat, plus oil | Radiator, gated by thermostat, scaled by airflow | `heat.coolant`: the engine's >106 °C power trim |
| Oil | 8% of crank power, plus idle heat | Oil-to-coolant exchange, pan to air | `heat.oil`: the >126 °C trim |
| Charge (heat soak) | Real charge heating, 35% of it times (1 − intercooler efficiency), plus 10% of coolant rise | Slow relaxation, faster with airflow | `heat.charge`: charge temperature, which sets the knock line |
| Transmission | 3.5% (manual) or 9% (auto) of drivetrain power | Pan to air | Clutch/transmission wear only |

Airflow comes from the caller as an `airMph` number or function. A dyno with a fan counts as 30 mph, highway as 60 to 80, a standing start as 0. The radiator's catalog `cooling` stat (6 / 10 / 14) already exists and now has an effect.

What it produces (full tables in `docs/durability-hold-v01.txt`):

- **Stock Camaro SS** holds 93 °C for 2 minutes of full throttle at 80 mph. At 38 °C ambient and 40 mph it reaches 110 °C and loses about 6% power. On a dyno with no fan it passes 106 °C in about 25 s. Twelve dyno pulls a minute apart lose under 3% power to heat soak and wear under 0.5 points.
- **770 hp blown build, stock radiator**: 98 °C after 10 s, 116 °C after 2 minutes at 80 mph, with power down from 755 to 605 hp. With a Dual Radiator Kit the same run holds 96 °C and 696 hp.
- **Heat soak**: the uncooled blower build loses about 7% across six back-to-back pulls as charge temperature climbs about 15 °C. Fifteen minutes parked brings it back.

## Wear

One condition (100 = new) per consolidated component. Components follow the owner's direction: no separate gaskets, bearings, lifters, wrist pins or valve springs.

| Component | Driven by (engine stress key) | Heat multiplier | Other multipliers |
|---|---|---|---|
| Block and head | `block` | Coolant | Cold start |
| Pistons and rings | `piston` | Coolant | Cold start, knock, lean running |
| Rods and bearings | `rod` | Oil | Cold start, knock, lean running |
| Crank and mains | `crank` | Oil | Cold start |
| Valvetrain | `cam` | Oil (half weight) | Cold start |
| Turbo or blower | `drive` | Oil (blowers keep the engine's own wear model) | |
| Cooling system | Coolant above 109 °C | | |
| Clutch and transmission | Torque vs the weakest of clutch, transmission, differential and axles | Transmission fluid | |
| Apex seals / Motor | `rotor` / `motor` | Coolant | |

The law is a power law on the engine's own stress ratio (1.0 = at the part's limit): wear per second = rate × ratio¹⁰ × multipliers, and nothing below 0.5. Ten is the usual metal-fatigue exponent. It gives a clear shape: a part at 85% of its limit lasts five times longer than one at 100%, and one at 120% lasts a sixth as long. The base rate sets 400 full-throttle pulls of 10 s as the life at a ratio of 1.0.

Measured on the Camaro SS, one 10 s pull (`docs/durability-wear-v01.txt`):

| Build | Weakest part | Pulls left |
|---|---|---|
| Stock, 454 hp | Pistons and rings | about 14,000 |
| 772 hp, stock internals | Pistons and rings (ratio 1.39) | about 80 |
| 774 hp, billet internals | Clutch and transmission | about 650 (valvetrain next, about 3,300) |
| 867 hp, +28 psi, E85 | Clutch and transmission | about 160 |

The last two rows show an emergent story: once the engine is built, the stock driveline becomes the limit. It takes upgrading clutch, transmission, differential **and** axles to fix it, because the engine's existing rule is weakest link.

**Feedback.** Condition goes back into the engine as `health`, which raises that part's stress ratio by up to 33%. A worn part is stressed harder and wears faster. That is the engine's own rule, not new. Piston, valvetrain and rotor wear also take up to 12% off power, starting below 95% condition so a lightly used engine feels new.

**Failure.** Each component accumulates a hazard when its ratio exceeds 1.0, higher when worn. The layer reports a failure chance (0 to 1) and can roll against a seeded random source for repeatable results. It does not decide what a failure does. A proposed table is below.

## Service (proposed)

- **Replace**: condition and ceiling back to 100. Price would follow the part's catalog price.
- **Machine-shop refinish** (the owner's request): restores condition to a ceiling, and the ceiling drops 5 points each time (floor 40). It rewards early refinishing and makes replacement eventually better. A cost of about 15 to 20% of part price is a starting suggestion.

## What a failure could do (not built)

| Component | Possible result |
|---|---|
| Pistons, rods, crank, block | Engine out: needs rebuild or swap |
| Valvetrain | Limp: large power loss |
| Cooling system | Coolant loss: overheat inside a minute |
| Turbo or blower | Boost lost |
| Clutch and transmission | Slip, then no drive |

## Limits

- Rates, shares and doubling temperatures are game assumptions with no measured source. They are tuning dials in `K` at the top of the module. The wear shape (exponent 10) is standard, the size of it is not.
- Heat is lumped. There is no oil cooler part in the catalog, so none is modeled. Adding one would be a catalog proposal. Coolant, oil and transmission loops each have one time constant.
- Transmission temperature and charge-soak effects are only as accurate as the engine's charge model. Electric motors get a simple coolant loop and one wear component. Battery heat and regen are not modeled.
- The layer is a wrapper. Racing, garage persistence and the UI would need to hold the state it returns (`newState`) between pulls and sessions. Nothing is saved yet.
- Not browser-tested. Not yet connected to any studio or the lab.

## Questions for the owner

1. Should wear be on at all in dyno sessions, or only in races and long runs?
2. Should failure end the engine, or only cost power until repaired?
3. Is a visible condition bar per component the right level, or one overall health number?
4. Should refinishing be real money in game cash only, or also take a shop visit?
5. Is an oil cooler part wanted? It is the obvious missing hardware.

## Interface

```js
const U = require('./engine/cinder-durability.js').make(E);
const g = E.build(carId, partIds, null, { map: 'competition', boost: 18 });
const s = U.newState(g, { warm: true, ambient: 20 });
const rows = U.pull(g, s, { airMph: 30 });     // one full-throttle ramp, returns engine rows plus temps and condition
U.hold(g, s, 60, { rpm: 5200, airMph: 40 });   // steady load
U.rest(g, s, 120, { engineOn: false });        // cool or park
U.service(s, 'piston', 'refinish');            // or 'replace'
U.summary(g, s);                               // weakest part, pulls left, peaks, failure chance
```
