# CINDER • Build 02 • Induction lab v0.4.6

Open **Cinder-Induction-Lab-v0.4.6.html** in a JavaScript-enabled browser. It embeds the catalog, fitment code and shared engine. It runs without a server or install. It opens on a Camaro SS and Small Billet Turbo.

## v0.4.7 changes

Heat and durability concept v0.3.1 ([docs/DURABILITY-CONCEPT-v031.md](docs/DURABILITY-CONCEPT-v031.md)): gentler overload decay, clutch and transmission as separate durable parts (worn clutch caps torque, worn transmission wears to failure), no wear on factory turbos, nitrous bottle refills at the shop, repairs at 40% of part price. Not approved and not wired in. The engine and lab are unchanged from v0.4.6.

## v0.4.6 changes

The blower housing now cools to 21 F above ambient (31.67 °C) after a lift and holds there while the engine runs. It falls to ambient only with the engine off. The heat and durability concept is now v0.3 ([docs/DURABILITY-CONCEPT-v03.md](docs/DURABILITY-CONCEPT-v03.md)): about -1 point per loaded dyno session or race, losing a race costs less, constant overloading speeds decay slightly, only internals, the turbo or blower, and the clutch and transmission wear, and heat soak is a small capped efficiency modifier. It is not approved and not wired into the engine, lab or studios.

## v0.4.4 changes

The +14% output trial is removed. The lab and the shared module use reference output only. See [docs/POWER-PROGRESSION-v044.md](docs/POWER-PROGRESSION-v044.md) for why and for two reward-side options that await owner approval. The five swap redlines in `engine_swaps.json` (SR20, 4G63, EJ25, 1JZ, 2JZ) are corrected. A heat and durability **concept** (v0.2) is in `engine/cinder-durability.js` ([docs/DURABILITY-CONCEPT-v02.md](docs/DURABILITY-CONCEPT-v02.md)). It is not approved and not wired into the engine, the lab or any studio. The v0.4.3 lab file and engine are preserved.

## Overdrive and wear (from v0.4.3)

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
- [Shared JS module](engine/cinder-engine.js) and [preserved v0.4.1](backup_misc/engine-history/cinder-engine.v041-previous.js)
- [Heat and durability concept v0.3.1](docs/DURABILITY-CONCEPT-v031.md) and [shared module](engine/cinder-durability.js)
- [Drive comparison](docs/DRIVE-COMPARISON.txt) and [reference comparisons](docs/INDUCTION-REFERENCE-v042.txt)
- [Rules](engine/test-results.txt), [benchmarks](engine/calibration-results.txt), [legacy checks](docs/V042-TESTS.txt) and [v0.4.2 regression checks](docs/V042-INDUCTION-TESTS.txt)

## Studio hub (bubbles)

An editable bubble map of the whole project: https://claude.ai/artifact/Mb91c4FanvuSmyZEMKhNMZ (private to the owner). Click a bubble to zoom in. Each feature bubble holds its design, options, rules and notes. Set progress or design state, add notes, rules, ideas or tasks, and see progress per branch. Edits save in the hub's own database (collection `nodes`, one document per bubble).

- Source: `roadmap/hub/index.html`. Starting bubbles: `roadmap/hub/seed/` (built from `roadmap/project.json`).
- Claude can read the hub's database back to update `roadmap/project.json` and the roadmap graph.

## Project roadmap graph

The whole-game roadmap is data in `roadmap/project.json`: 12 branches, 59 features with their Design Studio state and build progress, 6 phases, 13 decisions, feature dependencies and links to code and docs. Edit that file, then run:

```sh
python3 tools/roadmap_graph.py --merge
```

This writes:
- `roadmap/graphify-out/graph.html`: the roadmap only (branches, features, phases, decisions).
- `roadmap/merged/graphify-out/graph.html`: the roadmap joined to the code graph, so features link to the files that implement them.
- `roadmap/PROGRESS.md`: progress per branch and the open decisions.

Query it like the code graph:

```sh
graphify query "what blocks racing" --graph roadmap/graphify-out/graph.json
graphify path "05-06 Reliability" "08-01 Quarter-mile simulation" --graph roadmap/graphify-out/graph.json --undirected
graphify explain "Decision D-P1: Target platform and runtime [open]" --graph roadmap/graphify-out/graph.json
```

Labels end in `[done]`, `[wip]` or `[todo]` (build progress). The state word (Proposed, Prototype and so on) comes from the Design Studio and is not an approval.

## Code graph (Graphify)

The project has a Graphify code knowledge graph in `graphify-out/` (`graph.html`, `GRAPH_REPORT.md`, `graph.json`). It is built with the Graphify CLI (`pip` package `graphifyy`, command `graphify`, v0.9.132, MIT). It needs no LLM.

```sh
uv tool install graphifyy        # or: pipx install graphifyy
graphify update .                # rebuild the code graph after edits
graphify god-nodes               # most connected modules
graphify query "where is X used"
graphify def NAME                # where a symbol is defined
graphify callers NAME
```

The graph covers code only. Docs, papers and images need `/graphify` run inside an AI assistant.

## Reproduction

Run at the extracted root with Node 18+ and Python 3. No dependencies.

```sh
node engine/test.js
node engine/test-v031.js
node engine/test-v04.js
node engine/test-v041.js
node engine/test-v042.js
node engine/test-v043.js
node engine/test-v046.js
node engine/test-durability.js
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
