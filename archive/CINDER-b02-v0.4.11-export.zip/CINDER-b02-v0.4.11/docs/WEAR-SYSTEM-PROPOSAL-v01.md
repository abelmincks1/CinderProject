# CINDER wear and durability system: playability proposal v0.1

**Status: PROPOSAL for owner review.** Nothing here is approved or implemented. It builds on durability concept v0.3.1 (`engine/cinder-durability.js`) and changes it only where marked. "Wear and durability" is a working title, not a registered feature ID. Assign one if you adopt it. Every number is a PROPOSED game estimate.

## 1. Design goals

1. **Wear is a story, not a chore.** A part's points should tell you how hard you have driven it. They should not nag you every race.
2. **Subtle until it matters.** Durability is quietly visible. Players who look can always see it. Nobody is pushed to look until a part reaches the line where it starts to cost them.
3. **One clear warning line.** A part warns at exactly the point where its first debuff starts. There is no hidden penalty above that line.
4. **Every part fails differently.** Each durable part has its own symptom, so a worn rod feels different from a worn turbo.
5. **Skill and choices move wear, not luck.** Winning, launching cleanly and staying inside your parts' limits are the levers. Randomness only appears in the red zone, where the player chose to keep racing.
6. **Repairs are a decision, not a tax.** Repairs are instant, cost cash and are cheaper than new parts. Racing on worn parts is a real risk and reward choice.

Confirmed by the owner, unchanged: the engine internals, the clutch, the transmission, and an aftermarket turbo or blower all wear. A factory turbo or blower and all supporting mods never wear. A failed part, the transmission included, stops the whole car. Nitrous is refilled, not repaired. Repairs are instant for cash.

## 2. The points scale

Every durable part has **100 points**. The scale has five bands:

| Points | Band | What the player sees | Effect |
|---|---|---|---|
| 100 to 76 | **Fresh** | A thin, muted strip under the part icon. | None. |
| 75 to 41 | **Seasoned** | The same strip, slightly shorter. No icon. | None. The part is fully healthy. This is the long, comfortable middle of a part's life. |
| **40** to 21 | **Worn**: the warning line | An amber wrench on the part card and on the car's garage badge. A one-time toast when the part crosses 40. | Its debuff begins at 0 and grows toward its "worn" value at 21. |
| 20 to 1 | **Critical** | A red wrench that pulses gently. A "Race anyway?" check before a race. | A larger debuff, plus a growing chance of failure in each race (section 5). |
| 0 | **Failed** | A broken-part icon. The car is towed. | The car will not run until the part is repaired. This applies to every part, the transmission included. |

Why the line is at 40: at the base rate of −1 per session, a part gives **60 sessions of carefree racing** before its first warning. It then gives 20 sessions of slowly growing debuff and up to 20 risky ones. That pacing makes the warning feel like news, not noise.

## 3. Subtle visibility

| Place | What shows |
|---|---|
| **Race HUD** | No durability meters at all. Wear only shows through sound and pixel cues: a tick, gear whine, a puff of smoke, the tach flaring when the clutch slips. Before the race, one small wrench icon shows if any part is worn or critical. |
| **Garage (car view)** | One badge on the car: nothing, amber wrench or red wrench. It shows the worst band on the car. |
| **Part card** | A thin condition strip with no number. It is muted while the part is Fresh or Seasoned, amber when Worn and red when Critical. |
| **Inspect panel** (tap a part) | A bar and points for each part and for the whole car (owner decision v0.2). The panel also shows the part's band, its exact current debuff ("−1.8% power"), sessions until the next band at the last race's rate, its history (section 8) and the repair price. |
| **Dyno sheet** | A footnote when any debuff is active, for example "Worn parts: −2.1%". Players then know why the number moved and never mistake wear for a bad tune. |
| **Toasts** | Only three events produce one: crossing 40 ("Pistons and rings are worn. Power −0.1% and rising. Repair $236"), crossing 20, and a failure. There are never repeated reminders. |

## 4. Symptoms and debuffs, part by part

A debuff starts at 0 at the warning line (40) and grows in a straight line to the **Worn** value at 21. From 20 it grows on to the **Critical** value at 1. Above 40 there is never a debuff.

| Part | Symptom (sound and look) | Worn (at 21) | Critical (at 1) | How it changes play |
|---|---|---|---|---|
| **Block and head** | Head gasket weep: faint steam at idle | Heat into coolant +10%; power −1% | Heat +25%; power −3% | It overheats sooner on hot days, so cooling parts and a short rest between races matter more. |
| **Pistons and rings** | Blow-by: a blue pixel puff on each shift | Power −2% | Power −6% | A plain power loss everywhere. It is the easiest symptom to understand. |
| **Rods and bearings** | Rod knock: a tick that speeds up with rpm | No power loss. Running above 95% of redline doubles the overload stress. | Above 92% of redline, stress ×3 | It teaches you to shift earlier. If you ignore that, you risk a rod. |
| **Crank and mains** | Vibration: the tach needle jitters | Power −1% above 80% of redline | −3% | A small top-end loss. |
| **Valvetrain** | Valve float: a chatter near redline | Power −3% above 90% of redline | −8% | The power curve falls off early, so the best shift point moves down. |
| **Turbo, aftermarket** | Shaft play: a raspy whistle | Spool time +10%; boost −5% of target | Spool +30%; boost −12% | Laggy launches and a softer top end. |
| **Blower, aftermarket** | Rotor and belt wear: a squeal | Boost −4%; housing +5 K | Boost −10%; housing +12 K | It heats up faster on back-to-back runs. |
| **Clutch** | Slip: the tach flares on launch and on shifts | Torque it can hold −10% | −35% | It only matters when the build is near its clutch limit. A stock car barely feels it, a big-power build feels it a lot. |
| **Transmission** | Gear whine at Worn, a grind on shifts at Critical | **No performance debuff** (owner decision) | No debuff, but it can fail (section 5) | It runs normally until it fails. The sound is the only warning, apart from the wrench. |
| **Apex seals** (rotary) | Rough idle, longer hot restarts | Power −3% | −8% | A classic rotary story. |
| **Motor** (EV) | Inverter hum | Thermal power limit starts 10% sooner | 30% sooner | Long pulls fade earlier. |

**Stacking.** Power debuffs multiply together, and the total power loss from wear is capped at **−15%**. A car with every part critical is slow and fragile, but it is never useless.

**This changes v0.3.1 in one place.** The worn-clutch torque loss started at 100 points in v0.3.1. Here it starts at the warning line (40), so the clutch follows the same "no hidden penalty" rule as every other part.

## 5. Failure

| Cause | When | Notes |
|---|---|---|
| **Critical-band risk** | Each race or road session at 20 points or below | The chance per race is `10% × ((20 − points) / 19)²`: about 0.3% at 18, 2.8% at 10 and 10% at 1. This is the "Race anyway?" gamble. |
| **Overload risk** | Any part pushed past its limit (stress ratio above 1) | The existing hazard model, unchanged. It grows faster on worn parts. This is how a 770 hp build on stock internals can break a fresh part. |
| **Worn out** | 0 points | The part fails for certain at the end of the session. |
| **On the dyno** | Never | The dyno is a safe tuning space (owner decision). |

Every failure stops the whole car (owner decision), and the transmission is no exception. The player gets a short, dramatic beat: a sound, a puff of pixel smoke, the car coasting to a stop and a "DNF" result. The car is then towed to the garage.

**Collateral damage (PROPOSED, the "rod through the block" moment).** Some failures damage other parts:

| Failed part | Damage to other parts |
|---|---|
| Rods and bearings | Block −25, pistons −15 |
| Valvetrain (dropped valve) | Pistons −20, block −10 |
| Pistons and rings | Block −10 |
| Turbo, aftermarket | Pistons −5 (debris) |
| Clutch | Transmission −10 |
| Transmission | Clutch −10 |
| Blower, crank, apex seals, block, EV motor | None |

Collateral damage makes ignoring a red wrench a story, not just a bill, and it rewards players who repair one part early.

## 6. How a race costs points

**Base (owner decision).** −1 per durable part for every loaded session. A session is a dyno visit (one charge per visit, however many pulls) or a race. An idle session, parking and road cruising cost nothing.

**Race modifiers (all PROPOSED dials; owner-approved in principle where noted):**

| Modifier | Effect | Applies to |
|---|---|---|
| Lost the race (owner) | ×0.5 | All parts |
| Overload streak (owner) | +2% per consecutive overloaded race, capped at +20%. One calm race resets it. | Each overloaded part |
| Raced overheated | ×1.10 | All parts |
| **Hard launch** (new) | +0.5 | Clutch only. Applies when the launch rpm is above 70% of redline. |
| **Burnout** (new) | +1 | Clutch only |
| **Bounced off the rev limiter or missed a shift** (new) | +0.25 each, at most +1 per race | Rods and valvetrain |
| **Money shift** (a downshift that over-revs, new) | +1 | Transmission and valvetrain |
| **Per-race ceiling** | Any one part loses at most **2.0** in a race, collateral damage and failures aside | All |
| Dyno | Always a flat −1. No modifiers at all (owner decision). | All |

The new skill modifiers give each part its own way of being abused. Players learn that launches eat clutches and over-revving eats valvetrains, the way real drivers do.

## 7. Repairs and the shop

All repairs are instant and paid in cash (owner decision).

| Option | Price | Use |
|---|---|---|
| **Repair a part** | 40% of the installed part's base price × the share of points missing. A failed part costs ×1.5. Minimum $20. | The standard option |
| **Service to 75** (new) | Restores the part only up to 75 points. It costs the same per point, so it is cheaper in total. | A budget option that clears the warning without paying for a perfect part |
| **Fix warnings** (new) | Repairs every part at 40 points or below | A one-tap fix before a big race |
| **Service all** | Repairs every eligible part to 100 | Full refresh |
| **Nitrous refill** | 10% of the kit price × the share of the bottle used. Minimum $10. | Not a repair: the kit never wears |
| **Replace** | Buying a new part at full price | A new part starts at 100 points with a clean history (section 8) |

**Example prices** (all parts at the warning line, 40 points):

| Car | Price |
|---|---|
| Stock Camaro SS | $2,740 for everything |
| Stock GR Supra | $1,492 for everything |
| 770 hp blower Camaro | $4,665. The aftermarket blower alone is $1,925. |

At 20 points the same cars cost about a third more, before any failure surcharge.

**Pre-race check.** If any part is critical, the race screen asks "Race anyway?" once and shows the failure chance in plain words ("about a 3% chance of failure"). It also offers a one-tap repair. Choosing to race on is the core risk and reward moment of the system.

## 8. Part history (PROPOSED, a hook for the collection branch)

Each part keeps a small history that shows in the Inspect panel. It records:
- races run
- wins
- dyno visits
- times repaired
- failures survived

For example: "Billet Pro Mod Pistons · 142 races · 98 wins · 2 rebuilds."

This gives collectors something to care about, such as a low-mileage legendary or a turbo with a famous win record. It also gives the rarity and collection branch data to build on, without this system deciding anything about value.

**Break-in (optional, PROPOSED).** A new or fully repaired part is "Breaking in" for its first 3 sessions. If none of those sessions are overloaded, the part earns a permanent "Broken in" tag: it wears at ×0.9 until it is replaced or fully repaired. This rewards patience with a new part. I've marked it optional because it is a small buff, and buffs may belong to the rarity branch.

## 9. Rarity and collection hooks (owned by that branch, listed only)

This system exposes three dials per part that the rarity and collection branch can set. It sets none of them itself.
- **Wear multiplier** (default 1.0). Example: legendary parts wear more slowly.
- **Debuff scale** (default 1.0). Example: rare parts age more gracefully.
- **Resale value by condition**. Example: value × (0.5 + 0.5 × points/100).

There is no condition ceiling and repair always restores to 100 (owner decision v0.2).

## 10. How long things last

| Player | Rate per race | First warning | Notes |
|---|---|---|---|
| Stock car, wins every race | 1.0 | Race 60 | Critical at 80, certain failure at 100. Expected failure around race 93 if never repaired. |
| Stock car, wins half its races | 0.75 | About race 80 | Losing is gentler. |
| 770 hp build on stock internals, wins every race | Starts at 1.02, settles at 1.20 by race 10 | About race 51 (engine parts) | The overload hazard can break a part well before this. In the seeded v0.3.1 run the block failed in race 42. |
| The same build launched hard every race | Clutch about 1.7 | About race 36 (clutch) | The clutch becomes the first wrench, as in real life. |
| A player who revs and money-shifts | Valvetrain and transmission up to 2.0 | About race 30 | Bad habits show up as specific wrenches. |

## 11. What would change in code (not done, needs your go-ahead)

1. Band thresholds (40, 20) and per-part debuff curves in `cinder-durability.js`. This also moves the clutch slip to start at 40.
2. The critical-band failure chance, collateral damage and the per-race ceiling.
3. Skill modifiers in `end()`. The game would pass in `{launchRpm, burnout, limiterHits, missedShifts, moneyShift}`.
4. Shop: "Service to 75" and "Fix warnings". Display: bands, an exact debuff line and a history record.
5. Tests for each of these, plus a printout of the section 10 table from the sim.

## 12. Decisions for you

1. Are the warning line at 40 and the critical line at 20 right? Moving them changes how long the carefree middle lasts.
2. Should wear debuffs show on the dyno with a footnote (proposed), or should the dyno ignore wear entirely?
3. Do you want collateral damage?
4. Do you want the skill modifiers (launch, burnout, limiter, money shift)?
5. Do you want break-in, or should it go to the rarity branch?
6. Should the transmission keep its critical-band failure chance, or fail only at 0?
7. Is the −15% total power debuff cap right?
