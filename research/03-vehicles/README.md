# Vehicle Lab: engine swaps, gearbox swaps, chassis specs and identity

`CINDER-03-vehicles.html` is one offline file. Open it from disk on a phone or a computer. It loads nothing from the network.

It is a research bench for Branch 03. No game code, saved build or shared module changes. Torque limits are shown as `Diagnostic Only · No Wear`: nothing here wears or breaks.

## Use

Pick a car at the top: five quick picks, or search all 105. You start with $150,000. **+$50,000** adds cash and **Reset Lab** starts over. Cash, pulled engines, gearboxes and parts are shared by every car in the lab.

1. **Engines** (03-02): each card shows one price, the full total installed, plus the change in catalog power and weight. Tap it for the itemized Buy Menu, warnings and supporting parts. Pulled engines wait at the top, to refit or sell. **Mint sample Crate Motor** adds a free one with a prefix and serial number.
2. **Gearbox** (03-03): swap gearboxes, read the torque meter, and fit or remove the transbrake (automatics only).
3. **Chassis**: stock against now for power, quarter mile, weight, balance, suspension and drag. Suspension parts can be fitted here.
4. **Identity** (03-05): the public provenance card, paint, all-time records, ownership transfer, timeline, and JSON export and load.

Installs are instant. Parts that leave a car go to the garage with their engine tag. They are never deleted.

| Badge | Meaning |
|---|---|
| `[LOCKED]`, `[EV LOCKED]` | Cannot be done. The card says why |
| `[WARN]` | Allowed, with something to know first |
| `[DRAG ONLY]` | Race gearbox |
| `[OEM BOUND]` | Factory unit. It fits only the car it came from and cannot be sold |
| `[CRATE]` | Crate Motor. Installation cost only |
| `[NO EFFECT]` | Would fit, but adds nothing here |
| `[ORIG PAINT]`, `[REPAINTED]` | Paint now against the original finish |
| `[PROPOSED]` | An estimate waiting for owner review |

**Open this build in another lab** links to the 07 Tuning, 08 Racing, 08 Suspension and 08 Unified Strip labs with a `#build=` address. Links from those labs open here too. Keep the repository's folders in place so the links resolve.

## How it works

`app.js` holds no prices, fit rules or physics. It calls the shared modules, which `build.py` bundles unchanged.

| Page | Shared call |
|---|---|
| Swap prices, warnings, supporting parts | `CinderVehicles.quoteEngineSwap`, `quoteTransmissionSwap` |
| Doing a swap, selling an engine | `applyEngineSwap`, `applyTransmissionSwap`, `sellOwnedEngine` |
| Weight, balance, drag | `computeChassisSpecs` |
| Torque meter, transbrake rule | `torqueDiagnostic`, `canFitTransbrake` |
| Paint, records, transfer, save | `repaintVehicle`, `recordRun`, `transferVehicle`, `serializeVehicle`, `hydrateVehicle` |
| Which parts fit | `CinderFitment.validateBuild` |
| Crank and wheel power | `ImpactLab` and `RaceLab` over `engine/cinder-engine.js` |
| Suspension and quarter mile | `CinderSuspension.buildRig`, `simulatePass` |

- A swapped gearbox enters the shared simulation as a transmission part, so its gears, shift time and torque limit are read by the same code as any other part. Its weight comes from `core/vehicles.js`.
- A Crate Motor's prefix is applied to the engine with `CinderModifiers.applyPartModifier` before the simulation runs.
- Every quarter mile uses the same prepared strip and seed, so two setups can be compared.
- Names always go on the page as text, never as HTML.

## Known limits

- **A big engine can be held back by the driveline.** The Civic with the $28,218 Hellcat V8 makes 707 crank hp but only about 189 wheel hp, because the shared model limits it to the 178 lb-ft its factory clutch holds. The page shows this as a warning. It is a result of the current model, not a display fault.
- **The other labs do not know gearbox swaps.** They run the factory gearbox and ignore `transSwapId`, `transbrakeInstalled` and `heldParts` in the link. This lab reads those fields back.
- **Crate Motor prefixes and serials are not in links.** Use JSON export to keep them.
- **Drag is not live yet.** `core/suspension.js` uses a fixed 0.65 m² for every car. The proposed figure is shown beside it and does not change the quarter mile.
- **The transbrake launch is not simulated** with a swapped gearbox.
- **Electric cars** have no power figure, quarter mile or links. No shared powertrain model covers them.
- **Gearboxes cannot be sold.** The core has no sell rule for them.
- **Some Crate Motor redline prefixes do nothing in the simulation**, because `engine_specs` fixes the redline on a few engines.
- Factory gearbox weight and torque rating, adapter fees, balance, wheelbase and body drag are `[PROPOSED]`.
- Reloading starts over. JSON export keeps one car, without the wallet or garage.
- Phone sizes are tested with touch in a desktop browser, not on a real phone.

## Rebuild and check

```
PYTHONUTF8=0 python3 research/03-vehicles/build.py [output.html]
node research/03-vehicles/check.cjs             # logic tests
node research/03-vehicles/check.cjs --browser   # plus Edge or Chrome at 1280x900, 390x844, 320x720 and 844x390, about 20 seconds
```

`--size N` runs one browser size. `SHOTS=<folder>` saves screenshots.
