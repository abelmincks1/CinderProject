# CINDER • Build 02 • Shared engine v0.4.1

See [calibration data, sources and limitations](docs/CALIBRATION-v041.md) and [test rig output](docs/induction-results.txt). Use the exhaust selector with belt drives or nitrous. The v0.4 baseline is retained as engine/cinder-engine.v04-previous.js.
Open **Cinder-Induction-Lab-v0.4.1.html** in a browser with JavaScript enabled. Everything is included. No server, external assets or installation required.

## First comparison

1. Keep the Camaro, 6766 Turbo, 16 psi and 1,200 RPM/s. Pin the run.
2. Select the 8884 Pro Mod Turbo. Compare the first 10 psi reading and the power curves against elapsed time. Both use the same engine, tune and supporting hardware.
3. Choose Pull + shift. Replay or scrub across the lift. Watch manifold pressure fall while the normalized turbo speed stays above zero. The test uses a scripted 200 ms lift and a gear change to 68% of redline.
4. Compare the centrifugal and twin-screw examples at low RPM. Change one pulley at a time. The test setup lists fitted parts.
5. Select nitrous. Compare 150 wet and dry shots with the same fuel system. Try the progressive controller, then a 500 shot with factory fuel support. Watch the shot requested, delivered, remaining bottle and injector usage.

The lab is a controlled experiment on two V8 platforms. Hardware changes recompute the entire trace with a fresh state, including a full bottle. Replay only moves the cursor. Pinned HP is aligned by seconds. CSV logs cover the current run only. Parts are catalog examples, with no inventory or currency changes.

## Integration

The embeddable model is **engine/cinder-engine.js**. See [consumer contract](docs/INDUCTION-v04.md) for timing, units, data ownership and an example. The lab embeds the same code. It does not fork the equations. The old Studio, game, Sim Lab and quarter-mile code remain separate. No save migration is necessary.

## Verification

Run from this directory with Node 18+ and Python 3. No packages are required.

```sh
node engine/test.js
node engine/test-v031.js
node engine/test-v04.js
node engine/test-v041.js
node engine/calibrate-induction.js
node engine/check-boost.js
node engine/calibrate.js
GAME_DATA=game/data python3 game/sim/test_sim.py
GAME_DATA=game/data python3 game/sim/test_build02_step1.py
(cd engine_studio && node test.cjs)
python3 lab/build.py
node lab/smoke.cjs
```

[Rule results](engine/test-results.txt) · [Benchmark results](engine/calibration-results.txt) · [Regression and integration checks](docs/V041-TESTS.txt)

The original 16 benchmark summaries keep the same rounded HP. Some limiting components and warnings changed. The existing A90 base-map 23 psi torque target remains below its proposed band. The 58-kit test uses one Camaro fixture. The stock curve checks cover all 105 cars and 31 swaps. The HTML smoke test runs inline scripts with mock controls, without a browser layout engine.

The review brief is the historical v0.3 source request. Earlier modules are preserved in engine/. To roll back the shared module replace cinder-engine.js with cinder-engine.v04-previous.js. The v0.4 lab and dynamic API require v0.4.
