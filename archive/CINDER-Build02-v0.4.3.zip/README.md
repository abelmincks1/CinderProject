# CINDER • Build 02 • Induction lab v0.4.3

Open **Cinder-Induction-Lab-v0.4.3.html** in a JavaScript-enabled browser. It embeds the catalog, fitment code and shared engine. It runs without a server or install. It opens on a Camaro SS and Small Billet Turbo.

## Overdrive trial

The lab opens with the +14% output trial. Switch Game power calibration to Reference for normal output. The shared module defaults to reference. The optional balance14 flag scales net crank power and torque on combustion builds with fitted parts, including spray, before stress calculation. It does not increase airflow or fuel consumption. Keep it out of production rewards and part pricing. Benchmarks within ±10% fell from 16/16 to 4/16. See docs/reference43.txt and docs/trial43.txt. The separate legacy 23 psi A90 torque check still misses its goal.

Upper pulley percentages describe speed relative to standard. +28% and +42% correspond to about 78% and 70% of original upper diameter with the same lower pulley. The two trial parts reuse the +16% sprite. Catalog pressure is a warning threshold. The proposed outer limits are 145% of catalog pressure and 140% of reference flow. Stacking drives can lose power through heat, ignition retard and drive loss.

Timed pulls model housing temperature in °C and wear in percentage points. Overspeed accelerates wear and sustained heat reduces efficiency. Pass returned state into the next step for the same blower. Reset on replacement. The lab starts fresh each comparison and carries state through shifts. Garage persistence is pending. Rates are gameplay estimates without measured compressor maps or lifespan data.

The v042 suite now loads its archived module because its hard pressure cap was superseded. The v043 suite retains the other checks and tests the new envelope. Numeric rows in docs/test-v043.js.log give kit, drive increase %, peak psi, reference HP, trial HP, final housing °C and wear %. Prior reports below remain historical.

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
node engine/test-v043.js
node engine/trial.js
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
