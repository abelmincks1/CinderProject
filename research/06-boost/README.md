# Branch 06 boost hardware prototype

Research only. Proposal and decisions: [../../docs/BOOST-06-PROPOSAL-v01.md](../../docs/BOOST-06-PROPOSAL-v01.md). Nothing here is used by the game.

Open `CINDER-06-boost.html`. It is self-contained.

```sh
node check.cjs          # all rule checks
node check.cjs 0 4      # one of four shares; run 0 to 3 in parallel for the same coverage sooner
node smoke.cjs          # page script in a simulated DOM (needs jsdom)
python3 build.py [out]  # rebuild after editing headers.js, boost.js, app.js, shell.in or ../05-01/model.js
```

## How it works

`boost.js` uses `../05-01/model.js` for gas, fuel, heat and turbo solving. R2 accepts an optional `hw` object (header, downpipe, pipe drop). `hw.pipeDrop(kg/s)` returns Pa relative to R2's standard cooler (`1 psi` at `0.28 kg/s`, matching `STOCK_COOLER` at 350 hp / 0.80 g/s per hp), and R2 clamps the total cooler drop at or above zero. With standard hardware the pull is R2's own `ramp`, row for row.

There is no global power multiplier. Each part changes a pressure, a flow, a volume, a temperature or a delay.

## Setup inputs

`BoostLab.setup(input, coolers)` throws `RangeError` with a player-readable message when the hardware does not fit. All new inputs are optional.

| Input | Values | Default | Needs |
|---|---|---|---|
| `headerConfig` | `'single'`, `'twin'` | `twin` for `small`, `twins`, `race` or when `sys2` is set, otherwise `single` | A turbo |
| `sys2` | A turbo ID | none | Twin header, and the same turbo as `sys` |
| `pipeSize` | `'2.5'`, `'3.0'`, `'3.5'` | `'3.0'` (the pipe bundled with the cooler) | |
| `preloadPsi` | 4 to 60 | From the chosen spring: 14, 24 or 45 | Mechanical valve, no ECU |
| `ecuThresholdPsi` | 0 to 40 | 0 | `control: 'electronic'` |
| `launchRpm` | 1500 to redline | off | |
| `antiLag` | true, false | false | `launchRpm` |

`shift(x).launch` holds the launch result, or null when `launchRpm` is not set. `launch(x)` runs it alone. `pairing({sys, sys2, headerConfig})` checks the turbo slots without building.

## Equations

**Twin header (06-01).** Two equal units in parallel each take half the flow at the same pressure ratio and shaft speed. Compressor flow, rotor energy and turbine flow double; pressure, efficiency and map speed do not change. `small`, `twins` and `race` already describe both turbos, so one choice fills both slots. The pair is added to R2's table at run time as a hidden row; `model.js` is not edited.

**Header volume (06-01).** Only the volume beyond the standard manifold adds delay:

```
dP/dt = R * Te / V * (engine exhaust flow - turbine flow(P))
turbine energy available = work(P) / work(filled header)
```

Turbine flow and work use R2's own relations, so a filled header gives exactly R2's steady result. The state runs through the pull, the shift recovery and the launch. It starts empty after a throttle lift and charged with cooler gas after a flat shift. The header still flows and recovers energy by tier as before, so a log spools first and a tubular header makes more at the top.

**Cooler size (06-03).** `effectiveness = 1 - exp(-NTU)`, with NTU growing as `(rated hp / 350)^0.35` from R2's own cooler. The same factor scales core mass and heat rejection, so big cores warm up less over a pull.

**Charge pipe (06-03).** One metre of pipe is resized. Loss is `(f * L / D + K) * rho * v^2 / 2`; volume follows the bore. A larger pipe can save at most half of what the cooler and pipes lose now, so it never creates pressure.

**Downpipes (06-03).** Turbine outlet pressure relative to standard: 0.80, 0.68, 0.59, 0.53. Race was 0.52 and Custom Titanium 0.42; at those values Race gained more than Test Pipe did, so the tiers did not have diminishing returns.

**Valve (06-05).** Preload sets the boost where the spring starts to leak under load and, through a straight line between the soft, medium and stiff springs, its opening delay. The electronic valve has no delay and no leak; on a lift it stays open while the pipe is above the ECU threshold. A high threshold keeps charge in the pipe until it causes surge.

**Reopening the throttle (06-05).** The pipe and a manifold under vacuum share their air:

```
P = (P_pipe * V_pipe + P_manifold * V_manifold) / (V_pipe + V_manifold)
```

If that is below ambient, outside air refills the pipe through the compressor in less than one 10 ms step, so ambient is the floor. This replaces emptying the pipe on every lift.

**2-step launch.** The engine is held at `launchRpm` for 1.5 s with part of the turbine energy, then released with the clutch holding that speed. The result is compared with going to full throttle from a turbo at rest.

## Headers

`headers.js` holds 126 designs: 14 engine layouts with 5 headers and 4 turbo headers each. Each layout has its collector type, the reason for it, and how strongly it responds. The parts impact bench uses the same file. Names and collector types are standard practice; the response values are trial values.

## Proposed values awaiting calibration

None of these come from measurements.

| Value | Trial setting |
|---|---|
| Header volume, L per L of displacement | standard 0.50, tiers 0.55, 0.80, 1.15, 1.50 |
| Cooler size exponent | 0.35, capped at 8 times the standard rating |
| Charge pipe | 1 m, friction 0.02, bend loss 0.8, density 2.3 kg/m3 |
| Manifold on a lift | 2.0 L per L of displacement (with runners and ports), 30 kPa absolute |
| Turbine energy on an ignition cut | 0.35, or 0.70 with anti-lag |
| Spring delay | 15, 35 and 70 ms at 14, 24 and 45 psi |

All header flow and pulse, downpipe, valve size, pipe volume and surge drag values in `boost.js` are also trial values. Intercooler rated hp and pressure drop come from the catalog, scaled with flow squared.

## Known limits

- The manifold volume was chosen so that a larger valve does not lose to a smaller one with the standard cooler. With a very large charge pipe (15 L), an oversized valve can still recover up to 20 ms later than a smaller one, because it empties more of the pipe.
- A belt-driven blower keeps its speed through surge. With the same large pipe, no valve at all can recover one 10 ms step sooner than a fitted valve. It still surges.
- The recovery fills the charge pipe only; the manifold is counted when the throttle opens, not afterwards.
- Header filling does not lower engine back pressure while the header is still filling, and the wastegate does not drain it.
- Cooler effectiveness depends on core rating, not on air flow or vehicle speed.
- Launch holds engine speed constant. There is no tire, clutch or vehicle model, and anti-lag has no heat or wear cost while durability is paused.
- Two different turbos on one header are refused, not simulated. Sequential and compound setups are out of scope.
