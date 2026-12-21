# Removing the +14% trial: what changed and what is left to decide

**v0.4.4 removes the +14% output trial.** The engine, the lab and the tests now use the reference calibration only. The `balance14` setting is ignored if a caller still sends it (test-v043 checks that), and the output field `powerScale` is gone. The v0.4.3 engine is kept as `engine/cinder-engine.v043-previous.js`, the old trial script is in `docs/archive/trial-v043.js`, and the v0.4.3 results (`docs/trial43.txt`, `docs/reference43.txt`) stay as history.

## Why

Against the 16 real-world benchmark builds the trial left 4 within 10% and none within 5%, with the worst at +21.6%. It was applied after the airflow and fuel calculations, so a fuel-limited build gained power without gaining fuel. It also gave a no-effect part a bonus: a Tuned ECU on the base map did nothing in reference mode (455 hp) and +14% (518.7 hp) in the trial. That broke the Build 02 rule that a no-effect part must not change a car's dyno curve.

Reference mode: 12 of 16 within 5%, 16 of 16 within 10%, worst 7.0%. Unchanged by this release.

## The owner's goal is still open

The request behind the trial was rewarding power progression. That goal is not solved by removing the flag. Two ways to meet it without bending the physics. **Neither is implemented. Both need owner approval.**

| Option | How it works | Trade-off |
|---|---|---|
| A. Reward-side scaling | Pay cash and EXP by relative gain (power over stock, or over the car's class) so a 30% gain pays like a big win. Physics stays honest. | Does not change how fast a car feels. Needs the economy branch (10) to define payouts. |
| B. Per-part-type tuning, in the engine | Add a documented, per-category factor (for example cams, blowers, turbos) so a category that tests low gets lifted, with each factor shown in the benchmark table. | Must be re-checked against the 16 builds so it cannot drift back to a flat bonus. Each factor is a new PROPOSED constant. |

A flat multiplier is what failed. If power should feel bigger, A is the safer first step and B is the way to do it inside the sim.
