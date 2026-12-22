# Parts impact bench

Research only. Proposal and decisions: [../../docs/PARTS-IMPACT-PROPOSAL-v01.md](../../docs/PARTS-IMPACT-PROPOSAL-v01.md). Catalog results: [AUDIT.md](AUDIT.md). It wraps the shared engine in `engine/`. The game does not use these limits yet.

Open `CINDER-parts-impact.html`. It is self-contained and covers every combustion car and swap engine.

```sh
seq 0 11 | xargs -P2 -I{} node check.cjs {} 12   # rules, plus a sweep of every car and swap
seq 0 3 | xargs -P2 -I{} node smoke.cjs {} 4   # page script (needs jsdom)
node audit.cjs > audit.jsonl; node audit-report.cjs audit.jsonl
python3 build.py                                 # rebuild after any source, engine or catalog edit
```

## Racing handoff

**Race this build** opens the [Branch 08 lab](../08-racing/README.md) with the same catalog IDs, settings and protection mode. Keep both pages in their respective folders for the link. Crank HP is the engine sweep before drivetrain limits. Capped HP includes clutch and torque limits. Wheel HP additionally includes estimated losses. Upgrade deltas and usable power refer to capped HP.

## How it works

| Limit | Protected | Override |
|---|---|---|
| Engine strength | Trims revs, then delays nitrous, then lowers boost, then closes the throttle (or opens the blower bypass) | Full power, extra wear |
| Clutch | Slips at its torque rating | Same |
| Gearbox, axles, differential | Torque trimmed to the rating | Full torque, gearbox wear |
| Wastegate | A small gate lets boost overshoot, so protection leaves room for it | Same overshoot counts toward wear |
| Fuel, ECU | From the shared engine | Same |
| Heat | Power fades over five pulls if the radiator or intercooler is too small | Same |

- **Usable power** averages the best rev window one gear change wide. Weak links are ranked by the mean of peak and usable power.
- **Held back** reruns the model with every limit lifted, then finds which limit alone sets the lowest ceiling.
- **Next part** is the cheapest one that will not be the limit again at this request.

## Trial values

- **Weak points:** four patterns (pistons, rods, block or crank first) in `SPREAD` and `WEAK`. Only 2JZ, N54, LT1 and EJ257 were checked against published reports. The rest are design guesses.
- **Stock driveline**, relative to the car's own allowance of 1.6 x stock torque: clutch 1.0, axles 1.2, gearbox 1.4, differential 1.6. A swap keeps the car's driveline.
- **Wear:** `1 + 20 x overload squared` points per race. The existing durability rules add only 2% per overloaded race.
- **Wastegate:** a kit's own gate controls half its rated power. Overshoot is 8 psi per 100% over, up to 10.
- **Cooling:** stock allowance is 1.6 x stock power. Each radiator point adds 25 hp. The loss formula follows the Python sim.

## Platform combos

A combo is a known recipe for one platform, such as "LS heads, cam and intake" or "BMW top-mount build". Equip every part for a small matched-parts bonus of 3 to 6%. Recipes, reasons and sources are in [combos.js](combos.js).

- The bonus gives a little more air plus the fuel, strength and torque capacity to use it.
- Only the best finished combo counts. Combos never stack.
- Every combo slot requires a matching fitted part. Only headroom sets allow factory equivalents. Individual rarity bonuses are deferred.
- Every engine has a recipe for each induction type. If no platform recipe exists, a general one is used.
- Recipes without a link are common practice and were not looked up. Factory-supercharged cars need a supercharger kit fitted, because the catalog has no pulley for factory blowers.

## Headroom sets

These replace the old intake, exhaust, nitrous and tier sets. Their value now includes turning the engine up: more boost, a smaller pulley or a bigger shot.

| Set | Slots | Full bonus |
|---|---|---|
| Fuel system | Injectors, pump, ECU | 12% fuel flow |
| Bottom end | Pistons, rods, crank, block | 15% strength |
| Rotary bottom end | Apex seals, housings, shaft | 15% strength |
| Driveline | Clutch, gearbox, differential, axles | 15% torque capacity, closer gears |
| Cooling | Intercooler, radiator | 15% heat capacity, 2% denser air |

- The lowest-tier part sets the share: 60% of the bonus at tier 1, then 70, 80, 90 and 100% at tier 5.
- Share of unfinished sets worth more than 1% on finished builds in the full sweep: bottom end 108 of 131, cooling 145 of 162, driveline 70 of 89, rotary 4 of 4, fuel 11 of 37. Fuel is low because the upgrade path already fits most of it.

## Headers

Header names and effect follow the engine layout, from [../06-boost/headers.js](../06-boost/headers.js): 14 layouts, 5 headers and 4 turbo headers each. Two bench-only turbo manifolds fill catalog tiers 1 and 3.

## Rotaries

Select **Factory induction** on an FC or FD RX-7 for the trial 3% street rebuild. See [ROTARY.md](ROTARY.md).

Sources for the four checked engines: [2JZ](https://www.hpacademy.com/technical-articles/everything-about-2jz-gte/), [2JZ limits](https://www.realstreetperformance.com/blog/how-much-will-a-stock-2jz-hold), [N54](https://bmwtuning.co/how-much-power-can-the-bmw-n54-handle/), [LT1](https://gwatneyperformance.com/?p=6939), [EJ257](https://wholesale.flatironstuning.com/blog/what-are-the-limits-of-a-stock-ej257). Read from search summaries, not the full pages. They put stock 2JZ and N54 strength about 40% above the trial values.

## Known gaps

- The Renesis ends above the RX-7 with a full turbo build. See ROTARY.md.
- The slowest tap took about 2 s in the simulated browser.
- With a very small blower at very high revs (F1 V10 swap, Roots), opening the bypass gives 0.2% more than "every limit lifted", so the held-back card can miss a small gain there.
- Electric cars, launches, bottle life and shift behaviour are not covered.
