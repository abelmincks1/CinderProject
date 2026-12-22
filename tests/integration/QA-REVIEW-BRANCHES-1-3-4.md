# Cross-branch QA review: Branches 1, 3 and 4

Reviewed 22 December 2026 against base `4a8b849`.

| Branch | Commit | Verdict |
|---|---|---|
| 1 · fitment and build contract | `abea6bd` | **APPROVE WITH FOLLOW-UPS** |
| 3 · boost and impact physics | `2c5398a` | **APPROVE WITH FOLLOW-UPS** |
| 4 · mobile race diagnostics | `730156a` | **APPROVE WITH FOLLOW-UPS** |

There are no critical findings and nothing has to change before merging. The three bench pages must be rebuilt right after (H1). Branch 1 must not be wired into the bench data until H2 is fixed.

## Scope

- Each commit sits directly on the base. They touch 2, 4 and 3 files, with no overlap.
- Nothing under `engine/`, `game/`, `art/`, `roadmap/` or `research/05-01/` changed.
- All three merged cleanly together in a scratch clone.

## High

**H1. All three bench pages are out of date after the merge.** Branch 3 changed `boost.js` and `impact.js` without rebuilding, as its commit message says. Branch 4's `730156a:research/08-racing/CINDER-08-racing.html` matches its own sources byte for byte, but it contains the old `impact.js`. Fix: the rebuild commands below.

**H2. Fitment silently loses rules when given `data.json`.** `abea6bd:core/fitment.js:182` says it accepts the shape the sim already has. `4a8b849:game/web/sim_lab/build_data.py:5` drops `requires_ecu_tier`, `valvetrain_req` and `old_name`. An electronic boost controller with no ECU is refused with `enforceEcuTier` on `game/data`, and accepted on `data.json`. `normalizeCatalog` reports no issue. Fix: keep the three fields in `build_data.py` before wiring fitment in, or have fitment report that they are missing.

## Medium

**M1. Every intercooler now makes the same power on the 06 bench.** `2c5398a:research/06-boost/boost.js:54`. Removing the negative drop is right: the old code took an LS7 with race twins from 1,213 to as much as 1,911 hp through a cooler swap alone. The standard cooler is now the best case, so all nine choices make 462 hp on the default build. Larger ones only recover later, 400 to 520 ms. A code comment says this; the README and the page do not. Fix: note it there, and give R2 an absolute standard drop later.

**M2. Swapping the power adder leaves its accessories behind.** `2c5398a:research/04-parts-impact/impact.js:252` and `abea6bd:core/fitment.js:406` behave the same way. Blower to turbo keeps the blower pulley. Turbo to blower keeps the blow-off valve and wastegate. The race lab then refuses the build (`4a8b849:research/08-racing/race.js:27`), fitment reports `MISSING_HOST`, and `ImpactLab.solve` ignores the part without saying so. 2,512 builds produced by the bench's own suggestions were all raceable, so this affects code that calls `swap` directly. Fix: a `previewPartSwap` beside `previewEngineSwap`.

**M3. Fitment and the race lab disagree on some builds.** Across 991,200 car, engine and single-part combinations, every difference follows a rule documented in Branch 1. Fitment accepts 1,096 that the race lab refuses:

- 1,050 twin intakes on twin-turbo swaps
- 41 chassis kits kept with the same kind of engine
- 5 centrifugal kits on 1.3 L rotaries

It also accepts a blow-off valve on a centrifugal kit. Branch 1's own parity test covers stock engines only. Fix: replace both checks together when wiring, not one at a time.

**M4. The live race leaves out wastegate overshoot.** Branch 3 now reports it, but `4a8b849:research/08-racing/race.js:78` runs at the target boost, and Branch 4 does not show the new fields. A Camaro in Override at 20 psi is judged at 26.7 psi and 195% load on the bench. The race shows 20.0 psi and 169%. This gap is older than all three branches. Fix: show `creepPsi` in the diagnostics, or model it in the race.

**M5. Recovery after a lift rests on one assumption.** `2c5398a:research/06-boost/boost.js:133` empties the charge pipe after every lift. That is reasonable for the normal 250 ms shift, and the comment states it. It has no lower limit: a 1 ms lift costs 100 ms, up from 10. Without this line, the "bigger valve never recovers later" check fails. The README does not list it as a trial value. Fix: list it, or mix pipe and manifold air by volume.

## Low

- **L1.** Of two parts in one slot, fitment keeps the first even if it does not fit (`abea6bd:core/fitment.js:382`). A 1.6 L Miata listing the twin kit and then a turbo that fits loses both. `ImpactLab.swap` keeps the last. This matters for old saves.
- **L2.** Two parts of the boost fix have no effect today. `Math.min(flow,stable)` at `boost.js:118` can be replaced by `stable`, and `FLOW_PER_HP` at `boost.js:43` can go back to `.00075`, with all 17 checks still passing.
- **L3.** The tier 3 seal change (`impact.js:44`) altered none of 150 rotary builds tried. Its test checks only the table. It does not contradict `ROTARY.md`, and the comment marks it as unsourced.
- **L4.** `previewEngineSwap` promises that its result always validates (`abea6bd:core/fitment.js:414`). That held for 15,000 random builds on the real catalog. It failed for 108 of 15,000 on a catalog with invented dependency chains.
- **L5.** The import warning says bench parts are "ignored by fitment" (`730156a:research/08-racing/app.js:283`). Fitment accepts them; the page removes them. The race therefore differs from the bench build.
- **L6.** In Override, "Engine overload allowed" never names the part, because `x.limit` is not set in that mode (`730156a:research/08-racing/app.js:184`). `x.w.k` has it.
- **L7.** The pin comparison explains only slower runs, and only by weight, shift count and tire drag (`730156a:research/08-racing/app.js:166`). It ignores a changed surface or launch RPM, and reports power only when it matches.
- **L8.** `4a8b849:research/04-parts-impact/AUDIT.md:47` lists multi turbo at +26%. The audit now gives +77%, because kits no longer stack.
- **L9.** `ImpactLab.swap` throws a `TypeError` on an unknown part id. Fitment reports a code.
- **L10.** The slot rule now exists in four places: fitment, `impact.js`, `race.js` and the race page. They agree today.

## What was confirmed

- **Branch 1:** `resolve` cannot loop forever, since each restart removes a gearbox or power adder for good. Part order does not matter when each slot is used once. Frozen inputs are never changed. It imports nothing and touches no DOM or files. Inferred capabilities are listed in the code and in `catalog.inferred`.
- **Slots:** fitment, `ImpactLab.swap` and `race.validate` agree on all 88,209 pairs of the 295 catalog parts and 2 bench manifolds.
- **Branch 3:** pipe drop stays finite and at or above zero from no flow to absurd flow. A cooler rated 0 hp would give `NaN`; the catalog has none. The old `boost.js` fails all 5 new checks. Overshoot fields agree in both modes and never add power. The arithmetic behind the `heat()` comment is right, and it matches the sim's formula.
- **Branch 4:** no simulation math moved into the page. Dyno and road power are labelled apart. The torque cap names every part that binds, and only the clutch in Override. Catalog names never reach `innerHTML`.
- **Browser:** `smoke.cjs` passed in Chromium on the merged, rebuilt page at 1280, 320 and 390 px. At 320x640, 390x844, 844x390, 768x1024 and 1280x800 there was no overflow, no clipped text and no control under 44 px. This was not tried on a physical phone or with a screen reader.

## After merging

```sh
python3 research/06-boost/build.py
python3 research/04-parts-impact/build.py
python3 research/08-racing/build.py
node tests/integration/check-branches.cjs --ref HEAD   # after committing the pages
```

The last command should report the stale pages as `FIXED`. Then, in order: H2 before wiring fitment, the M1 and M5 notes in the 06 README, then M2 to M4.

## Running the checks

`node tests/integration/check-branches.cjs` needs Node, Python 3, git and tar. It reads the committed versions from git into a temporary folder and leaves the repository alone. It takes about a minute on two cores. `--full` adds the long parts-impact suite, about 2.5 minutes.

`KNOWN` lines are the gaps above that still exist. They do not fail the run, and they change to `FIXED` once solved.

| Run | Result |
|---|---|
| Default | 21 passed, 0 failed, 7 known gaps |
| `--full` | 25 passed, 0 failed, 7 known gaps |
| `--ref` on a scratch merge with rebuilt pages | 19 passed, 0 failed, 6 known gaps, 1 fixed |
| Six regressions planted on purpose | all six caught |

Existing suites on the merged code: fitment 37/37, boost 17/17, parts impact 20/20, power path and racing passed.
