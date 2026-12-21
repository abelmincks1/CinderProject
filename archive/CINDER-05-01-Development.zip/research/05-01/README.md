# CINDER · 05-01 · Engine Lab R1

**Start here.** Open CINDER-05-01.html in a JavaScript-enabled browser. On phones use the private live site if the built-in file preview does not execute JavaScript. Tap Setup to see the engine and modifiers. Sound is optional and synthesized. No engine data goes to an external API.

This is an isolated candidate for engineering review. No game runtime imports it. The supplied v0.4.11 archive contains Git master at 33f79f2. The earlier local planning commit eb34bb6 is absent. This independent checkout uses the original baseline and the supplied decision register. The branch includes only additions under research/05-01. It neither rewrites past history nor asserts that a rebuilt graph or an owner approval exists.

## Review sequence

1. Pin the opening 6.2 L LT1 Street turbo. Switch internals from Forged to Standard in Short block. Power stays the same while pressure warnings can appear. Load shows the proposed mechanical ratios.
2. Select N54 in Base configurations. Choose v0.4.11 stock in Compare. The dashed lines are fixed archived estimates. The comparison only supplies archived Output and Airflow channels. A different build, state or ramp is a different experiment.
3. Select the 2JZ E85 single. Choose New session and run the dyno. The sweep takes about 5.52 seconds. Re-run it while hot. Pin one, select the other from the run log and compare. Click or drag on the graph, or adjust the RPM slider. Trace this calculation shows the intermediate values.
4. Export the sweep as CSV or save the latest 20 timed pulls as a JSON log from Run log. Reloading the browser resets working heat, pins and overload exposure. Local storage holds the run configurations and their initial states where supported. There is no cloud sync, real shop, payment or garage save.
5. Open Math audit for source ranges, original benchmark results, derived formulae and assumptions. Change one input at a time. Please use the model only for CINDER.

## Reproduce with Node 20+ and Python 3

Run from the directory containing this file. No dependencies to install. Node 24.24.0 and Python 3.12.16 were used for the delivered checks. The build script embeds the fonts, fixed reference traces, report and both source views. The old engine source is displayed as text and never executed in the review UI.

```sh
node verify.cjs
python3 build.py
```

To repeat the archive-only probes, point the script at the extracted project root. Within the Git branch the relative root is ../..

```sh
node baseline.cjs ../.. > /tmp/cinder-recheck.json
cmp baseline.json /tmp/cinder-recheck.json
```

The evidence folder holds the original console output from the shared engine, archived regression scripts, Python tests, lab smoke and Engine Studio. The main test's separately reported A90 miss remains. Validate printed counts even if the process exits 0. Run the original suite on a scratch copy. The project includes tests that rely on archived versions.

## File map

| File | Role |
|---|---|
| model.js | Independent physical model. All profile, cam, fuel, compressor and proposal constants are here. |
| app.js and shell.in | Browser interaction, sound, SVG visualization, responsive layout, exports and report rendering. |
| build.py | Assembles the self-contained offline HTML. |
| baseline.cjs and baseline.json | Read-only extraction and reproducible counterfactuals from the export. |
| cinder-engine.reference.txt | Unchanged, numbered on display, for audit review. |
| benchmarks.json | Results of the unmodified 16-case calibration script. |
| verify.cjs and validation.json | R1 numerical checks and in-sample comparison. |
| CINDER-05-decisions.md | Owner register. These directions outrank early proposals. |
| CINDER-05-01-Audit.md | Technical review, validation and proposed migration criteria. |
| Font files and OFL notices | Subsets of Barlow Condensed and Inter embedded for offline display. |

The reusable API consists of EngineLab.build(config), point(build,rpm), sweep(build), initialState(build), step(build,state,{rpm,dt}), ramp(build,state) and cool(build,state,seconds). Inputs are intended to come from the bounded UI. It is not a drop-in replacement for the old part-ID interface. Temperatures in the UI are °C. Internal energy rates use W with explicit kW fields for heat. The row names hp, tq, psi, mass, cfm, lambda, bar and work are crank hp, lb-ft, gauge psi, g/s, reference CFM, relative mixture, BMEP in bar and J/cycle. The thermal state in each sampled row is the entering state. The returned final state is advanced.

The 5.3 and LSA are example builds. R1 is limited to four-stroke spark-ignition engines. Direct injection is approximated by equivalent flow. It contains no rotary, diesel, EV, nitrous, driveline, final reliability, ECU fitment or pricing implementation. No global output bonus is enabled. Model R1 is provisional until matched curves and hardware data are available.
