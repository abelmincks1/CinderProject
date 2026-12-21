# Shared induction and nitrous contract • v0.4

## Ownership

| Consumer | Inputs and outputs |
| --- | --- |
| Garage / 05 | Build once per configuration. Pass catalog IDs, swap ID and ECU settings. Check incompatible, unused and locked. Rebuild after edits. |
| 06 | Owns positive manifold pressure, turbo energy, belt response, shot request and available nitrous. Keep one state per car. |
| 07 / scanner | Observe returned rows. Neither the scanner nor UI replay may advance the state. Read psi, req, shaftFraction, iat, shotCmd, shot, duty, pumpDuty, knock, retard and guard. |
| Dyno | Use sweep for steady reference curves. Use ramp to compare time-sensitive runs at an identical programmed rate. A static sweep does not consume the bottle. |
| 08 / racing | The transmission supplies gear and actual engine RPM each tick. The driver supplies load and nitrous. Use the returned crank torque once, upstream of converter, gear ratio, losses, tire grip and vehicle mass. Do not reapply throttle, boost or shot bonuses. |
| PULLR / history | Log rows alongside build ID, part IDs, tune, model version, initial state, thermal conditions and driver inputs. Speed, distance and timed splits belong to the vehicle sim. |

### Node example from package root

```js
const data = require('./game/web/sim_lab/data.json');
const E = require('./engine/cinder-engine.js').make(data,require('./game/web/sim_lab/engine.js'));
const g = E.build('chevrolet_camaro_ss_6th_gen_2016',
  ['6766 Turbo','Dominator ECU','Big-Bore Injectors','Race Fuel Pump','Wet Nitrous 150 Shot'],
  null,{map:'competition',boost:16});
const reference = E.sweep(g);
const dyno = E.ramp(g,{start:1500,rate:1200,gear:2});
let state = E.initialState(g);
function tick(rpm,gear,load,nitrous,dt) {
  const frame = E.step(g,state,{rpm,gear,load,nitrous,dt});
  state = frame.state;
  return frame.row;
}
const pull = tick(5000,2,100,true,0.5);
const lift = tick(4300,3,0,false,0.15);
const recovery = tick(3600,3,100,false,0.1);
console.log(pull.tq,lift.psi,lift.shaftFraction,recovery.psi);
```

For classic browser scripts load the catalog as data, game/web/sim_lab/engine.js for Sim, then engine/cinder-engine.js. Call CinderEngine.make(data,Sim). The offline lab demonstrates this order.

### Time, units and lifecycle

- step takes seconds (0 < dt ≤ 1, minimum 1 microsecond). It divides the interval into steps no longer than 10 ms with constant inputs. Supply RPM within 0 to g.red, load 0–100, gear starting at 1, and a boolean nitrous button. Default load is 100. Gear 4 and above share the last boost cell. Use a fixed 10 ms tick for reproducible race logs. Do not feed pause time to the simulation.
- Returned row is the end of the interval. State is a new plain object. Reuse it across shifts, launch and cooldown. Zero RPM stops a combustion engine and resets shaft energy. Never share state across vehicles. Reset after a hardware change and explicitly carry over compatible remaining bottle capacity, stored in equivalent seconds at full rated shot. The caller owns refills and inventory. Pass initialState(g, remainingSeconds) to restore a bottle. If no kit is installed use zero.
- ramp takes an optional start, end, positive rate in RPM/s, sample dt (default 0.02 s), optional state and step options. The first sample is after the first interval. Result includes rows, peakHp, peakTq and final state. Maximum duration 120 seconds and 12,000 samples. It is an imposed acceleration rate. The racing consumer must compute acceleration from torque and inertia independently.
- n is RPM, hp is crank horsepower, tq is lb-ft, psi is positive gauge pressure, mass is g/s, cfm is intake-equivalent flow at 20 °C and 1 atm, iat is charge °C. req on a turbo is the ECU target, on a blower the drive-derived pressure request. compressorPsi is modeled available pressure head. shaftFraction and shaftEnergy are normalized estimates, not measured shaft RPM or joules. driveLoss is estimated mechanical HP. EV and engine-off rows omit inapplicable channels. Optional heat inputs (charge, coolant, oil, trans) are °C. Supply external thermal state and health each tick when available.
- shotCmd and shot represent nominal requested and delivered shot HP before combustion and mechanical corrections. Net gain is the difference between otherwise identical pulls. The standard fuel and protection logic applies. Wet kits require pump flow, dry kits require additional primary injector flow too. Fuel-inhibited shots consume no bottle and incur no nitrous knock penalty. Progressive control uses elapsed spray time with a compatible ECU. Without a time axis the static chart retains an RPM-based controller preview. The final partial dose cannot consume more than the remaining bottle.

## Model limits and calibration status

All new response constants are PROPOSED. This is a reduced-order game model. Factory anchors and the existing reference curves remain the full-load baseline. Turbo energy relaxes toward the gated pressure target with a size-dependent inertia term, estimated exhaust throughput and pressure work. On lift the manifold vents while the rotor coasts. This is a positive boost model without vacuum, cylinder pulses, actual turbine maps or calibrated shaft RPM. Twin setups use one effective shaft state. Compressor mass capacity is inferred from the catalog support rating. The shared intake path enforces local flow restrictions.

Centrifugal head varies with squared normalized speed including pulley and gear multipliers. Positive-displacement units use drive ratio, kit reference pressure, low-speed filling, displacement scaling for liter-rated kits, efficiency and parasitic load. Factory belt drive uses the existing stock reference. Nitrous consumption and ramp duration use catalog data. The last fifth of bottle capacity uses an estimated fade, reduced by heater fitment. No measured bottle pressure or ambient weather state is inferred.

The calibration suite tests steady-state HP. It does not validate spool seconds, pressure recovery, specific compressor maps, low-RPM belt losses or discharge traces. Before final balance compare matched RPM/time, throttle, boost, IAT and torque logs. Keep wheel and crank data separate. No real vehicle tuning settings are implied.
