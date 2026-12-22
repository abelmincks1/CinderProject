# Parts impact proposal v0.1: every part matters, supporting mods unlock power

2026-12-21. Touches 04-03 (parts), 05-02 (strength), 05-04 (fuel), 05-07 (dyno) and 07 (tuning). Prototype: [research/04-parts-impact](../research/04-parts-impact/README.md). No catalog or roadmap state has changed, and the limits are not in the game engine.

## Owner decisions, 2026-12-21

- Protected mode is the default. Override gives full power and costs wear.
- Each engine has its own weak point and upgrade path.
- Strength uses the trial values, not real-world ceilings.
- Fix the Cast Crankshaft in the shared engine (done, v0.4.12).
- Extend the bench to the remaining models (done: all combustion cars and swaps, turbos, blowers, nitrous, rotaries, driveline, wastegate, heat).
- Make stock intakes more restrictive in the shared engine (done, v0.4.13).
- Give part sets a bonus (built on the bench; sizes are trial values).
- Keep the limits unchanged. Following the recommendation, they stay on the bench until they have been played.
- Sets mean platform part combos with a small bonus when all are equipped (Coyote boost and fuel, LS heads/cam/intake, BMW I6 bottom end, fuel and top-mount).
- Headroom sets must be more effective, rotary limits reworked, and headers added for all engine types. The small-parts count is fine as it is.

- The owner accepted the 3–6% combo range and the five rotary catalog additions. Individual part rarity bonuses are deferred. The 3% factory-turbo rebuild is a bench trial.

Bench results replace the trial numbers below where they differ.

## The idea

A part should feel significant because it **removes the thing holding the car back**, not because every part adds a flat bonus. Every build has one weakest link. The dyno names it, shows the power waiting behind it, and the right part releases it.

This keeps the approved physical model (05-D01) and avoids a flat multiplier, which v0.4.4 already removed.

## What the engine does today

Measured on the shared engine (`engine/cinder-engine.js`) with three finished builds: Camaro NA (632 hp), Camaro 6766 turbo (858 hp) and A80 Supra 6766 turbo (660 hp). Each part was tested two ways: added alone to the stock car, and removed from the finished build. "Change" means the largest change in peak hp, average hp in the upper rev range, or hp at 3,500 rpm.

| Of 53 fitted parts | Count |
|---|---|
| Change nothing when added alone to a stock car | 33 |
| Change the finished build by 3% or more when removed | 24 |
| Change nothing at all when removed | 15 |

**Already good: airflow and fuel.** The 4" exhaust adds 15 hp to a stock Camaro and is worth 57 hp on the turbo build. Removing the injectors costs that build 53%.

**Missing:**

1. **Strength parts have no payoff.** With stock internals, the turbo Camaro makes its power with pistons at 172% load. The dyno reports it, but nothing happens on the pull.
2. **Radiator, wastegate, blow-off valve and clutch never change a pull.** The turbo Camaro makes 1,042 lb-ft through a drivetrain rated for 728, with no slip.
3. **Stock internals all give out together**, so the first three upgrades feel weak and the last takes the whole reward (table below).
4. **Some small parts vanish in noise.** The Digital Ignition Box is worth 0.2 to 0.8%. The Hi-Ram intake is worth 1%.
5. **Some parts are blocked with little explanation.** The 6766 alone makes the Supra 48 hp slower.

## Proposed rules

### 1. Give every part one main job

| Job | Parts | How the player feels it |
|---|---|---|
| **Make power** | Turbo, blower, cam, head, headers, exhaust, intake, nitrous, fuel type | The curve rises |
| **Unlock power** | Injectors, pump, ECU, intercooler, pistons, rods, crank, block, wastegate, ignition | A limit moves up and held-back power is released |
| **Deliver power** | Clutch, axles, differential, tires, gearbox, blow-off valve, boost controller, turbo header | Less slip, faster spool, better shifts and ET |
| **Repeat power** | Radiator, intercooler, water-methanol, ice box | Pull five matches pull one |

Every part must pass one test in a build it is meant for: **at least 3% on its own job's measure**, or a higher limit on the active weakest link. A part that fails gets retuned, merged with another or made clearly cosmetic. Small entry parts such as a drop-in filter may do less, at a low price.

### 2. Use limits, not install locks

Any part that fits can be installed, matching decision 05-D05 (allow overload with warnings and wear). Limits decide what it delivers.

| Limit | When exceeded | Released by |
|---|---|---|
| Airflow | Power flattens at the top | Intake, exhaust, downpipe, larger turbo |
| Fuel | ECU cuts boost to keep the mixture safe | Injectors, pump |
| Control | Boost and rev targets stay locked | ECU, boost controller |
| Knock and heat | Timing pulled, power fades over repeated pulls | Intercooler, fuel type, water-methanol, ignition, radiator |
| **Strength (new)** | Protection holds boost at the weakest part's limit | Pistons, rods, block, crank |
| **Torque (new)** | Clutch slips: revs flare, wheel torque is capped | Clutch, gearbox, axles, differential |

### 3. Protected mode and Override

- **Protected (default):** the ECU lowers boost until every part is within its limit. Strength parts now release real power.
- **Override:** the player takes the full power at once and pays in wear, using the existing wear system. This needs an ECU with engine protection control.

An NA engine has no boost to lower, so protection reduces the rev limit instead.

### 4. Space the limits out

Tested on the Supra in protected mode, up to 25 psi, always fixing the weakest part next:

| Step | Limits today | Limits spaced out |
|---|---|---|
| Stock internals | 466 hp | 466 hp |
| 1st upgrade | Pistons +21 | Pistons **+68** |
| 2nd upgrade | Block +8 | Rods **+47** |
| 3rd upgrade | Rods +15 | Block **+79** |
| 4th upgrade | Crank +150 | Not needed until more than 660 hp |

Spacing used here, relative to today's stock strength: pistons 1.00, rods 1.08, block 1.20, crank 1.30. These are trial values. The order should differ by engine, so each one has a known weak point and its own upgrade path.

### 5. Show the power being held back

After each pull, the dyno shows one card:

> **Held back: 194 hp**
> Weakest link: stock pistons (limit 11.5 psi, you asked for 25)
> Next: forged pistons **+68 hp**, then rods

The number comes from running the same model with that limit lifted, so it is never invented. The shop shows the same figure for **this car**, replacing fixed "+33 hp" text that may be untrue. If a part would do nothing yet, the shop says what it is waiting for.

## Power stages this creates

Trial targets for a six-cylinder turbo car, to be checked per engine:

| Stage | Main part | Support it needs |
|---|---|---|
| 1. Bolt-on | Reflash, downpipe, exhaust | None |
| 2. Full stock turbo | More boost | Injectors, pump, intercooler |
| 3. Big turbo | 6466 or 6766 | ECU, wastegate, manifold, clutch |
| 4. Built engine | More boost, E85 | Pistons, rods, block, larger fuel system |
| 5. Race | 7675 or larger | Crank, head and cam, axles, gearbox, ice box |

## Build order

1. **Held-back card and strength limit** in a separate research bench. No baseline change.
2. **Spaced limits** per engine, starting with 2JZ, N54 and LS.
3. **Clutch slip and repeat-pull heat.**
4. **Part audit:** run the 3% test across the whole catalog and list every failure.
5. Owner review, then promotion into the game engine.

The bench must keep the benchmark builds at their current calibration when limits are not active.

## Limits of this evidence

- Three builds, not the full catalog.
- Protected power was found by lowering boost in steps of 0.25 psi on the current engine. No protection code exists yet.
- On the turbo Camaro, removing the rods, pistons or crank overloads the engine even at minimum boost, because its cam and ECU raise the revs. Protection therefore needs a rev limit as well as a boost limit.
- Clutch slip, repeat-pull heat and blow-off valve benefits have not been simulated in this engine. The branch 06 bench covers the valve separately.
