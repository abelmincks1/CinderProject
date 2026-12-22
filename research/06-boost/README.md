# Branch 06 boost hardware prototype

Research only. Proposal and decisions: [../../docs/BOOST-06-PROPOSAL-v01.md](../../docs/BOOST-06-PROPOSAL-v01.md). Nothing here is used by the game.

Open `CINDER-06-boost.html`. It is self-contained.

```sh
node check.cjs      # rule checks
node smoke.cjs      # page script in a simulated DOM (needs jsdom)
python3 build.py    # rebuild after editing headers.js, boost.js, app.js, shell.in or ../05-01/model.js
```

## How it works

`boost.js` uses `../05-01/model.js` for gas, fuel, heat and turbo solving. R2 accepts an optional `hw` object (header, downpipe, pipe drop). `hw.pipeDrop(kg/s)` returns Pa relative to R2's standard cooler (`1 psi` at `0.28 kg/s`, matching `STOCK_COOLER` at 350 hp / 0.80 g/s per hp), and R2 clamps the total cooler drop at or above zero. Without `hw`, R2's results are unchanged.

The shift test is new: charge pipe pressure fills from the compressor and drains through the valve, the throttle and, in surge, backwards through the compressor. Recovery in the next gear uses R2's own time step. For non-flat shifts, reopening the throttle assumes the charge pipe empties to ambient (a trial assumption calibrated for normal ~250 ms shifts).

## Headers

`headers.js` holds 126 designs: 14 engine layouts with 5 headers and 4 turbo headers each. Each layout has its collector type, the reason for it, and how strongly it responds. The parts impact bench uses the same file. Names and collector types are standard practice; the response values are trial values.

## Proposed values awaiting calibration

All header, downpipe, valve, spring, pipe volume and surge drag values in `boost.js`. Intercooler rated hp and pressure drop come from the catalog, scaled with flow squared.

## Not done yet

- Twin header slots follow the compressor choice; two separate turbo units cannot be mixed.
- Cooler effectiveness does not change with core size.
- Header volume is represented by low and high flow energy recovery, not a filling state.
- Electronic valve threshold, launch, 2-step and anti-lag.
