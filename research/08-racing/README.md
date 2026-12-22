# CINDER · Branch 08 racing lab

**08-01 / 08-02 / 08-03, research prototype · 22 December 2026.** [Open the offline quarter mile](CINDER-08-racing.html). The original Build 02 baseline, isolated R2 model and older quarter-mile simulator remain available. No persistent wear, inventory, purchases, records or rewards.

## Two ways to run a pass

- **Start race (Auto benchmark):** deterministic 3-second countdown and repeatable auto-shift pass (`RaceLab.stream` / `RaceLab.run`) for apples-to-apples part comparisons and pinning.
- **Drag strip · Manual drive (Pixel Car Racer concept):** interactive quarter-mile prototype (`RaceLab.createSession`) with burnout tire heating, live Sportsman (`0.5s`) and Pro (`0.4s`) Christmas trees, reaction time & red-light foul detection, two-thumb touch pedals + desktop keyboard controls, independent driven-wheel spin/slip traction drop, chassis squat/pitch (with wheelie-bar pitch cap), optional Web Audio engine/turbo/tree synth, and full time-slip comparison against pinned Auto or Manual runs.

### Manual PCR driving flow
1. Choose **Tap-Shift (N → 1st)** or **Manual + Clutch**, and **Sportsman** or **Pro** tree.
2. Tap **1. Burnout** (`B`) and hold **GAS** (`W` / `↑`) to spin the driven wheels and heat tires into the **75–105 °C Optimal (+4% grip)** window (cold 30 °C tires start at −10% grip; overheating past 115 °C loses grip again).
3. Tap **2. Stage & Tree** (`R`) to carry your warmed tires onto the starting line.
   - **Tap-Shift:** hold **GAS** on the 2-step rev limiter in Neutral, then tap **LAUNCH / SHIFT +** (`E` / `→` / `Shift`) right on Green. Watch the LED shift light and tap **SHIFT +** through the gears.
   - **Manual + Clutch:** hold **CLUTCH** (`Space`) + **GAS** in 1st gear, dump **CLUTCH** on Green, and press **CLUTCH** on upshifts (no-clutch shifts on manual gearboxes incur a `GRIND!` delay).
   - **Nitrous:** if a nitrous kit is fitted, hold **NITROUS** (`N`) at full throttle down the strip.
4. Pin an Auto benchmark first, then try to beat it manually with a clean burnout, sharp reaction time, and timed shifts.

## First comparison

1. Start a race in the factory 2016 Camaro SS, then pin the completed run.
2. Open **Drivetrain & chassis**, select the limited-slip differential and start another run. Compare 60 ft and quarter ET with the pinned run. The crank and wheel dyno peaks stay put.
3. Select the lightweight flywheel or drag tires. Watch the live chart to see where grip, shifting or a torque cap affects the pass. The dashed trace is the pinned run. The start button stages a three-second countdown. The trace updates from the simulation as the run happens, and the time slip appears at the finish.
4. For an exact build, open the [parts bench](../04-parts-impact/CINDER-parts-impact.html) and use **Race this build**. Keep the pages in their repository folders. The link carries car, swap, part IDs, requested settings and mode in its URL fragment. It contains no account or save data. The stand-alone racing file also works without the parts page.

The Camaro SS (LT1 V8), BMW 335i (N54 inline-six) and RX-7 (13B rotary) start with factory equipment. Choose parts slot by slot across the full compatible catalog. Fitting a turbo or supercharger opens its supporting slots. Randomize parts samples a fresh compatible build with up to 12 installed parts. Balance and bottlenecks vary by draw. Imported builds keep the chosen mode. Reset restores the factory setup for the selected car. Pinning is local to the open page.

## Branch 07 ↔ 08 tune handoff

Keep the two offline pages in their repository folders. **Open in Tuning Lab** sends the current car, engine and part IDs, protection mode, boost target and optional tune to [Branch 07](../07-tuning/CINDER-07-tuning.html) in the `#build=` fragment. No account or save data travels with the link. Older links without a tune still use the default race settings.

Under **Track & shifts → Race tune**, a T3 ECU enables traction control, boost by gear with a turbo, and flat-foot shifting with a manual. T4 adds turbo anti-lag and transbrake with the Pro Auto gearbox. Imported four-gear boost ramps stay custom until you choose a preset. Custom gearing comes from Branch 07 and requires an adjustable gearbox for ratios or compatible final-drive or differential hardware for the final drive.

Racing accepts camelCase and spec-style snake_case tune fields. It clamps imported launch and auto-shift RPM to the fitted setup, lists ignored channels in amber, and records the applied tune in the run diagnostics and shift log. Changing cars or pressing **Reset** clears the tune.

## What the numbers mean

- **Steady dyno** uses the same protected configuration and RPM samples as the parts bench. Crank power is engine output before the driveline cap. The clutch and protected drivetrain have engine-side torque ratings in lb-ft. At each sample, capped HP = min(crank torque, active cap) × crank RPM / 5,252. Estimated wheel HP = capped HP × drive efficiency. RWD, FWD and AWD use the previous simulator's provisional 87%, 90% and 82%. These are estimates, not chassis dyno measurements.
- **Live race** calls the shared engine's step function every 10 ms with current RPM, gear, load and nitrous command. It uses the same delivery function and cap as the dyno. The engine carries boost, blower temperature and bottle state through shifts. The dyno's steady peak may never occur in a pass. Safety settings come from the bench sweep. The diagnostic flags transient overloads without applying persistent damage.
- **Gears** multiply transmitted torque by the selected ratio, final drive and efficiency. The live wheel HP trace uses axle torque and road-equivalent wheel RPM, so it starts at zero even when the engine is revving. It shows available power before the tire force limit. The tire model has no separate spinning-wheel state yet. During a shift drive force falls to zero while RPM falls toward the next gear. The rev limiter cuts drive at the top of the last gear.
- **Launch and grip** use a launch RPM floor in first gear, a driven-axle load estimate with delayed weight transfer, tire grip and surface. Launch perks taper to zero at 60 mph. A differential's grip and capacity can improve performance without adding engine power. The lightweight flywheel's physical weight, rotational inertia and shift time are separate effects.
- **Motion** uses the lesser of available force and traction, minus rolling resistance and aerodynamic drag, divided by vehicle mass plus reflected inertia. Launch acceleration uses a slipping clutch until RPM catches up. The 0.33 m rolling radius, 0.65 m² drag area, 3.73 stock final drive, gear-count tables, inertia, staging, surface coefficients and load transfer are gameplay assumptions. Chassis weight includes fitted parts and a swap weight adjustment.
- **Time slip** starts after 1 ft of rollout, matching a drag strip clock. Launch-to-finish (`raw`) splits and the rollout time are shown alongside it for comparison. Distance crossings are interpolated within the fixed step. Trap is average speed over the final 66 ft of each measured distance (unchanged by rollout). The live trace still plots seconds from launch. A pass times out at 40 s. A missing split remains blank. Interactive Manual PCR passes also record **Reaction time** (with red-light foul flags), **Launch tire temperature**, and **Shift grades** without modifying the deterministic Auto benchmark path.
- **Sets** retain the parts bench's approved cooling and driveline features. Cooling retains heat headroom and its matched-air bonus. The five-pull heat test remains on the parts page. Passes start fresh. A complete driveline raises capacity and tightens gear spacing by contracting logarithmic gaps from first gear, with no extra engine HP. The bench's usable HP is a summary of a gear window and is never added again.

## Reproducible checks

These are model results on the standard strip with the default shift and launch settings. Times use the 1 ft rollout strip clock; raw launch-to-finish times are shown in parentheses. They have not been matched to measured time slips.

| Camaro SS 2016 | Crank hp | Wheel hp | 60 ft (s) | Quarter (s) |
| --- | ---: | ---: | ---: | ---: |
| Factory | 455 | 396 | 2.032 (2.341) | 12.518 (12.827) |
| Limited-slip differential only | 455 | 396 | 1.987 (2.288) | 12.430 (12.731) |
| Manual lightweight flywheel only | 455 | 396 | 2.023 (2.332) | 12.440 (12.749) |

The V8-swapped AE86 stress case uses an upgraded clutch, gearbox and axles. Both runs produce 430 crank hp. The differential cap holds delivery to about 347 hp before losses on the stock unit. Fitting the limited-slip unit restores transmission of the full 430 hp before losses.

## Compared with published tests

Run `node compare-slips.cjs`. It compares eight factory cars with [published figures](slips.json) and changes nothing in the power or grip model. The strip clock now starts after 1 ft of rollout (about 0.3 s here), and both rollout-adjusted and raw launch-to-finish times are displayed on the time slip and in the script output. The published figures come from search summaries, and most do not state whether rollout was used.

## Limits and next work

The live chassis still needs calibration against recorded slips. The shared engine suite retains the A90 Supra reflash torque miss at 23 psi. The RX-8 versus RX-7 comparison also remains open. No global power scaling was introduced. Electric cars are outside this combustion prototype.

08-02 and 08-03 now include the interactive Pixel Car Racer driving feel prototype (burnout tire temp, Sportsman/Pro tree, reaction time & fouls, Tap-Shift & Manual+Clutch controls, independent wheelspin/slip-ratio traction loss, and spring-damper pitch/wheelie-bar preview). Next architectural milestone logged for `08-03` / `12`: keep Engine + Drivetrain as shared analytical equations feeding axle torque into a dedicated spring-damper / soft-body chassis, suspension, tire-sidewall and track-surface physics layer for organic run-to-run ET variation and close-up suspension-hook camera cuts. No AI, weather, saved wear or event rules have been promoted.

## Reproduce from the repository root

```sh
(cd game/web/sim_lab && python3 build_data.py)
python3 lab/build.py
python3 research/04-parts-impact/build.py
python3 research/08-racing/build.py
node research/04-parts-impact/check-power-path.cjs
node research/08-racing/check.cjs
python3 tools/build_map.py
```

The Node check exercises all 104 combustion cars, supported turbo examples including 2JZ and N54, blowers, nitrous, a V8 swap, transfer limits, time-step sensitivity, repeatability, wrong-layout rejection and same-sample power identities. The browser page bundles the same modules. No runtime network or install is required.

For optional browser testing, make Playwright Core available to Node and set `CHROMIUM_PATH` to a Chromium executable, or provide `@sparticuz/chromium` on Linux. Run `node research/08-racing/smoke.cjs`. This exercises portrait and desktop widths, tap controls, live timing, pinning, manual parts selection and random builds.

The [pre-08 source checkpoint](../../backup_misc/engine-history/pre-08-source.zip) contains the prior engine, catalog, bench sources, tests and offline build inputs. Extract into a separate directory to reproduce earlier behavior. SHA-256 `a2d8db1b6fd94dc703ddcb6090ce912d93da324e7b319a828f4db52eb12f0cb9`.
