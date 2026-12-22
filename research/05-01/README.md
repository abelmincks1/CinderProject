# CINDER • Engine Lab R2

The review build lives only in research/05-01. The game baseline is v0.4.11 at 33f79f2. The R1 mobile revision is a0c20b9. See CINDER-05-01-R2.md for operating instructions, assumptions, examples, engineering references and misses. The earlier R1 review is archived in CINDER-05-01-Audit.md.

## Run

Open CINDER-05-01.html in a JavaScript-enabled browser. This is a self-contained file. For phones that disable scripts in file previews, use the private site linked inside the preview. Open Setup to choose a workshop engine or calibration case. Pin holds a curve across edits. The cursor and Trace this calculation show the same row. Run log stores settings for up to 20 completed pulls locally where storage is available, then reconstructs R2 traces on demand. R1 data uses a separate key. The CSV records each sample. Export log includes settings and traces. Any old manual setup edits are lost on reload unless recorded in a completed pull.

A fresh session resets thermal state for all engines. Wear index is a diagnostic within the page only. Simulated pressures, flow, parts, limits and exposure are provisional for gameplay. There are no production catalog changes, persistent damage, commitments to tunable rewards or economic actions.

## Reproduce

Run the following from research/05-01 with Node 20+ and Python 3. No dependencies to install.

```sh
node check-cams.cjs
node check-air.cjs
node check-load.cjs
node edge.cjs
node verify.cjs
node calibrate.cjs ./model.js /tmp/calibrated.json
cmp calibrated.json /tmp/calibrated.json
node compare.cjs > /tmp/review.json
cmp review.json /tmp/review.json
python3 build.py /tmp/bench.html
cmp CINDER-05-01.html /tmp/bench.html
```

Node 24.24.0 and Python 3.12.16 were used here. The full grid may take several minutes. Tiny differences in platform math can affect exact comparisons. verify.cjs writes validation.json. The three component tests, comparison runs and randomized cases are additional to the full grid. To refresh bench reports after model changes, regenerate calibrated.json and review.json, update the human-readable analysis and rebuild. Version the log key when physics changes.

The branch 06 bench in ../06-boost passes an optional hw object (tailScale, headerScale, pulseLo, pulseHi, pipeDrop) in the config. hw.pipeDrop(kg/s) returns Pa relative to R2's standard cooler (1 psi at 0.28 kg/s) and may be negative for a freer core; R2 clamps the total cooler drop >= 0. Without hw, results use the standard cooler and pipes.

The solver API is EngineLab.build(config), point(build,rpm), sweep(build), initialState(build), step(build,state,{rpm,dt}), ramp(build,state) and cool(build,state,seconds). Use the bounded inputs from the UI. Mass outputs are g/s. SCFM uses the 20 °C reference. Pressures ending in P are absolute kPa, psi is compressor gauge pressure, power fields ending in W are watts, crank, gross, belt, friction and pumping are hp. Thermal fields in each row give the entering state. The returned step state is advanced. Model and browser consume the same JavaScript. No game runtime imports the research model.

## Files and provenance

- model.js holds cam, geometry, air, fuel, combustion, mechanics, heat and solver code. app.js and shell.in hold the interface. build.py embeds both, fonts, fixed curves, reports and read-only source views.
- The eight reference curves are in baseline.json, extracted by baseline.cjs using the supplied checkout. benchmarks.json preserves the existing modified results. fixtures.json contains the explicit R2 input translations or null for unsupported cases.
- before.json records the first integrated solve with preliminary fixtures at b58ae6f. calibrated.json records the revised model and mappings. review.json holds the R1 versus R2 curve errors, selected comparisons and numerical convergence. validation-r1.json is the archived numerical run. The evidence subfolder contains the old v0.4.11 audit logs.
- To regenerate r1-traces.json from the Git bundle, run git show a0c20b9:research/05-01/model.js > /tmp/r1.cjs and node snapshot-r1.cjs /tmp/r1.cjs > /tmp/check-r1.json. To reproduce v0.4.11 probes, run node baseline.cjs ../.. from the cloned branch.
- CINDER-05-decisions.md preserves the supplied owner register. R2-plan.md records the order of development. Feature IDs and earlier history remain available in Git. The planning commit eb34bb6 was absent from the provided game export.
