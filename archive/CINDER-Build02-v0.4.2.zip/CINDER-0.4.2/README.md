# CINDER • Build 02 • Induction lab v0.4.2

Open **Cinder-Induction-Lab-v0.4.2.html** in a JavaScript-enabled browser. It embeds the catalog, fitment code and shared engine. It runs without a server or install. It opens on a Camaro SS and Small Billet Turbo.

## Try these comparisons

1. Choose **Compare targets**. Read peak psi and psi at peak HP separately. Try the S2000 at the same settings. On the 6.2 L Camaro, an undersized turbo can trade top-end power for earlier torque.
2. Select **Centrifugal** and **P-1SC-1**. Compare pulleys. Pin a run, then change the crank pulley and step-up gears under Drive & flow. The comparison sweep changes only the head unit pulley. It keeps the selected crank and gear settings.
3. Select **Supercharger**, W185AX and the standard drive. Pin a run. Change heads or cam in Cylinder filling. A better breathing engine can take in more air at lower gauge pressure.
4. Run a 7675 turbo with different downpipes in Exhaust. Compare pressure and torque on both sides of the shift.
5. In Combustion, change charge input or fuel one at a time. Inspect fuel demand, timing margin and power. The selector simulates a thermal input in a fixed environment.

The two cursors inspect the same row. The pinned trace uses elapsed time. Average HP weights the whole programmed cycle by time, including lift. CSV records the active trace. The four systems use the same engine as each other. Branch 08, PULLR and the earlier Studio remain separate consumers awaiting integration.

## Files

- [Model notes, results and limitations](docs/INDUCTION-v042.md)
- [Timed integration contract and example](docs/INDUCTION-v04.md)
- [Shared JS module](engine/cinder-engine.js) and [preserved v0.4.1](engine/cinder-engine.v041-previous.js)
- [Drive comparison](docs/DRIVE-COMPARISON.txt) and [reference comparisons](docs/INDUCTION-REFERENCE-v042.txt)
- [Rules](engine/test-results.txt), [benchmarks](engine/calibration-results.txt), [legacy checks](docs/V042-TESTS.txt) and [v0.4.2 regression checks](docs/V042-INDUCTION-TESTS.txt)

## Reproduction

Run at the extracted root with Node 18+ and Python 3. No dependencies.

```sh
node engine/test.js
node engine/test-v031.js
node engine/test-v04.js
node engine/test-v041.js
node engine/test-v042.js
node engine/calibrate.js
node engine/calibrate-induction.js
node engine/check-boost.js
node engine/compare-drive.js
GAME_DATA=game/data python3 game/sim/test_sim.py
GAME_DATA=game/data python3 game/sim/test_build02_step1.py
(cd engine_studio && node test.cjs)
python3 lab/build.py
node lab/smoke.cjs
```

The v0.4.1 test is intentionally historical. Its byte-identical turbo assertion compares frozen v0.4 and v0.4.1. v0.4.2 changes turbo response and extends every combustion row, so the current fixtures validate new behavior separately. The v0.3.1 and v0.4 suites run against the current module. Read the printed rule counts as well as exit codes. The lab smoke check runs the embedded JavaScript with mock controls. It does not test browser rendering.

Original review brief, data, legacy Studio and older decision records are included for context. Older notes describe the models at those versions. Nothing in this package overwrites existing files automatically.
