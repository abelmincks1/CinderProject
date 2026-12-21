# Heat and durability: concept sim v0.3.1

**Status: concept for owner review. Not approved, not integrated, no catalog edits, no new parts, no new player controls.** Every number is a PROPOSED game estimate. The working title is not a registered feature ID. v0.3 ([DURABILITY-CONCEPT-v03.md](DURABILITY-CONCEPT-v03.md)) is superseded and kept as history. Everything in v0.3 not listed below still stands.

Code: `engine/cinder-durability.js` (v0.3 kept as `cinder-durability.v03-previous.js`). Tests: `node engine/test-durability.js` (30 groups). Printout: `docs/durability-scenarios-v031.txt`. The shared engine and the lab are unchanged from v0.4.6.

## Your notes, applied

| Your note | What v0.3.1 does |
|---|---|
| Slower, more gradual overload scale, capped lower | Each consecutive overloaded **race** adds **+2%** to that part's loss (was +5%), capped at **+20%** (was +30%). It takes 10 overloaded races to reach the cap. One calm race resets it. |
| Overloading must not count on the dyno | It never does. A dyno session is a flat -1, no streak, no heat bump, no win or loss modifier (tested over 12 sessions on an overloaded build). |
| Nitrous wears or needs refills | **Refills.** The kit has no condition row and never wears. The bottle (the engine already tracks it in seconds) drains in use. The shop sells a refill: 10% of the kit's price x the share of the bottle used, minimum $10. `quote()` lists it as "Nitrous refill", `repair(g,s,'nitrous')` or `'all'` refills it, `display()` returns a bottle bar. The dyno always starts with its own full bottle and gives your bottle back afterwards. |
| Clutch should be durable | Clutch and transmission are now **two** durable parts (v0.3 had one). Each loses 1 point per loaded session like the rest. |
| Worn clutch caps performance | The clutch holds less torque as it wears: up to **35% less at 0 points** (`clutchCapLoss`). Power above what it can hold is lost to slip and reported as `slip` on each row. A stock car sits well under its clutch limit, so a worn clutch costs it nothing. The 770 hp Camaro build on the stock 728 lb-ft clutch loses 4% at 50 points and 23% at 0. |
| Worn transmission goes until failure | No performance debuff. It wears per session and fails at 0, and a failed transmission stops the car until repaired, like every other failure. |
| Factory turbo should not wear | The turbo or blower row now exists **only** when an aftermarket turbo or supercharger unit is fitted. Stock turbo cars (Supra A90, FD RX-7, R34 GT-R) have no such row. Rotaries now list apex seals, clutch and transmission. EVs list motor and transmission. |
| Instant cash repairs | Repairs were already instant. Unchanged. |
| Repairs based on base cost, about 60% cheaper | A full repair costs **40% of the installed part's base price** (`repairRate .40`), scaled by wear (a part at 50 points costs 20% of its price). A failed part still adds the 1.5x surcharge. With no part fitted it uses the same stock shares as before against the car or swap price. Minimum $20. |

## How it plays (from the printout)

| Situation | Result |
|---|---|
| Stock Camaro, 60 races | One point per race. 40 of 100 left on every part at race 60. Power 455 to 453 hp. |
| 770 hp build on stock internals, win every race | Loss per race climbs 1.02, 1.04, 1.06 ... to 1.20 by race 10. 64.9 points after 30 races. Power 774 to 745 hp as the stock clutch wears. In the seeded run the block failed in race 42. |
| Same build, lose every other race | 73.7 after 30 races. |
| 20 dyno sessions, 770 hp | Flat 80 of 100. Coolant 88 °C. Peak 773 to 757 hp, all from the worn clutch (see decision 1). |
| Full repair after that failure | $4,436: block $1,299 (failed), turbo or blower $1,347, transmission $609, clutch $365, the rest $156 to $234. |

## Decisions for you

1. **Does a worn clutch cap dyno power?** Now yes (`clutchCapOnDyno: true`), because that is what a slipping clutch does and it only bites builds above their clutch limit. It does make dyno numbers drift down with sessions on those builds (about 2% over 20). Say so and I switch it off so the dyno never changes with wear.
2. **Nitrous refill versus wear.** I chose refills, because the engine already has the bottle and wear on a kit you can refill is double charging. The price rate (10% of kit price per full bottle) is a first guess.
3. **Turbo and blower units** you fit yourself wear like internals. Say if they should be exempt too.
4. A failed transmission stops the car. Say if it should only cap torque.
5. The overload step (+2%), cap (+20%), lose modifier (0.5), heat bump (+10%), clutch loss (35%) and repair rate (40%) are first guesses.
