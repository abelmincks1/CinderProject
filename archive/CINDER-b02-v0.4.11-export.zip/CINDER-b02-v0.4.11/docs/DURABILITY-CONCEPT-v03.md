# Heat and durability: concept sim v0.3

**Superseded by [v0.3.1](DURABILITY-CONCEPT-v031.md) (kept as history).**

**Status: concept for owner review. Not approved, not integrated, no catalog edits, no new parts, no new player controls.** Every number is a PROPOSED game estimate. The working title is not a registered feature ID. Assign one if you adopt it. v0.2 is superseded and kept as history.

Code: `engine/cinder-durability.js`. Tests: `node engine/test-durability.js` (23 groups). Printout: `docs/durability-scenarios-v03.txt`.

## What changed from v0.2, from your notes

| Your note | What v0.3 does |
|---|---|
| Blower heat rebounds to 21 F above ambient after throttling down | **Engine change (v0.4.6).** The blower housing now cools to ambient + 21 F (11.67 K, 31.67 °C at the engine's fixed 20 °C) and holds there while the engine runs. It falls to ambient only with the engine off. A housing at 84 °C after a pull is at 66 / 47 / 36 / 32 °C after 10 / 30 / 60 / 120 s lifted. |
| About -1 durability per dyno session and per race | Wear is charged **per session**, not per second. `begin(g,s,'dyno'\|'race')` then `end(g,s,{won})`. A loaded session costs each durable part 1 point. A session with no real load (idle, parked, under 50% throttle) costs nothing. Road driving costs nothing. |
| Less durability lost if you lose | A lost **race** costs 0.5 of a win (`loseMod`, PROPOSED). A dyno session has no win or loss. |
| Constant overloading buffs decay a little | In races, each consecutive session where a part's stress exceeded 1.0 adds +5% to that part's loss, capped at +30% (`overloadStep`, `overloadMax`). One calm session resets the streak. Overload is judged on a fresh part, so wear alone never starts a streak. A stock car never has one. |
| Heat adds a small extra (v0.2 idea, kept small) | A race run with coolant over 106 °C or oil over 126 °C for 10 s or more adds +10% to that session's loss (`heatMod`). |
| Heat soak as a small negative efficiency modifier | The engine is no longer fed soak. A separate `soakEff` multiplies power and torque in road and race only. It is 0.15% per kelvin of soak above a 2 K dead band, capped at 4%. Six back-to-back passes cost an uncooled 770 hp build 2.1%, an iced-intercooler build 0.5%, a stock car 0.2% on a 38 °C day. The dyno never has it. |
| Most supporting mods have no durability | The durable set is only **block and head, pistons, rods, crank, valvetrain (camshaft and cylinder head), turbo or blower unit, apex seals (rotary), motor (EV), and clutch and transmission**. Radiator, intercooler, intake, exhaust, headers, downpipes, injectors, pumps, ECU, nitrous, methanol, pulleys, wastegates, blow-off valves, differential and axles never wear and never appear in the shop. The old Cooling component is gone. |

Everything else from v0.2 stands: no condition ceiling drop, a failure fails the engine until repaired, no failure on the dyno, bar and points for each part and overall, cash repair of one part, a list or everything, no oil cooler, and the wear power debuff off (the rarity/collection branch owns it).

## How it plays

| Situation | Result |
|---|---|
| Stock Camaro, 60 races | One point per race on every part. 40 of 100 left on the weakest at race 60. Power 455 to 453 hp. |
| 770 hp build on stock internals, win every race | Loss climbs from 1.05 to 1.30 per race as the overload streak builds. Weakest part at 61.8 after 30 races. It failed (block) in race 57 in the seeded run. |
| Same build, lose every other race | 71.3 after 30 races instead of 61.8. |
| 20 dyno sessions, 770 hp, no fan | Flat 80 of 100. Coolant stays 88 °C. Peak 773.3 to 772.7 hp, and the drop is only the 1 to 20 points of unit wear, not heat. |
| Hot road day (38 °C, 40 mph), 770 hp, stock radiator | Coolant 120 °C, 711 to 547 hp. |
| Same, Dual Radiator Kit | Coolant 107 °C, 711 to 677 hp. |

A failure leaves the weakest overloaded part at 0 and everything else worn. In the seeded run a full repair quoted $4,386 (block $974 failed, turbo or blower $1,418, clutch and transmission $1,078 and the rest from $173 to $266).

## API (what changed)

- New: `begin(g,s,kind)`, `end(g,s,{won})`, `refit(gOld,gNew,s)`, `durable(part)`. `end()` returns the loss per part and the modifiers that applied.
- `newState` has `streak`. `step` returns `soakEff`. `summary` reports sessions left per part from the last session.
- `refit` resets a part to 100 when its installed part changes, keeps the wear of unchanged parts, and drops the row of a part that is gone (for example a removed turbo).
- The engine's blower wear is set from the unit's condition on every step, so condition is the single source of truth.
- Removed: per-second power-law wear, the cold-start, knock and lean wear multipliers, and the Cooling component.
- The shop price uses only durable installed parts (their catalog price, so rarity and value carry through). With none fitted it uses a stock share of the car or swap price. Minimum fee is now $20 because wear is slow.

## Decisions for you

1. **Variances are race-only.** The dyno is a flat -1, even for an overloaded build. Say so if you want overloading to count on the dyno too.
2. A turbo or blower unit and a **clutch and transmission** wear like internals. The differential and axles do not wear but still limit torque. Say if you want clutch and transmission non-durable too.
3. The loss, overload and heat numbers (`1`, `0.5`, `+5% / +30%`, `+10%`) and the repair price rate ($ = 30% of part value x wear) are first guesses.
4. Do non-engine failures (clutch and transmission) stop the car or only cap torque? Concept stops the engine for all.
5. Repair: instant for cash, or takes time?
6. Whether a factory turbo on a stock car should wear at all. It does here (an FD RX-7 has a turbo row).
