# CINDER · Build 02 · Shared engine v0.3.1

This is a source package. The patched module is [engine/cinder-engine.js](engine/cinder-engine.js). The included Studio HTML remains the separate design preview. Its simulator has not been replaced.

## Branch decision · 20 December 2026

**06-02 · CINDER-REV-001 · Approved for future design, implementation deferred.** Model manifold pressure separately from turbocharger energy. This should eventually let pressure drop on lift while turbo speed decays over time. The current RPM-based boost calculation still reports positive boost at zero load. No pressure or energy simulator, spool calibration, preload mode or new tuning control ships here. Future acceptance checks should cover throttle sweeps, lift and reapplication, gear changes and unchanged full-load reference curves.

## What changed

| Review ID | Shared engine change |
| --- | --- |
| 002 | A blocked nitrous request remains visible in shotCmd and the guard list. Only the delivered shot affects combustion. |
| 003 | Validate maps, pressures, gear indices, temperatures, health, load and RPM. Enforce the stock or wastegate floor on locked controls. Merge partial heat settings. Stopped combustion engines return zero output. |
| 004 | Direct calls and sweeps use the same cached stock reference for the car and swap. Callers may still provide stockPath. |
| 005 | Both shot types use the common pump. Only dry kits draw additional fuel through primary injectors. A wet kit still requires enough injector capacity to run the engine itself. |
| 006 | Enforce the documented 150% path ceiling on delivered mass using local pressure at each stage. |
| 007 | Protected ignition corrects the full timing overshoot whenever firing. Severity remains load-weighted. No change to knock coefficients. |

### Integration notes

- Malformed tuning data raises RangeError or TypeError. Catch these before committing an imported tune. A tune map has four finite numeric cells. Gears are positive integers with the fourth ramp used for fourth gear and above. Boost and ramp percentages cannot be negative. Load and health use 0–100. Temperatures are in Celsius. Missing heat channels use the original defaults.
- Treat built configurations as read-only. Rebuild after editing parts or tunes. The internal stock reference follows the lifetime of the built configuration.
- Fuel flow is in g/s. demand covers engine and delivered shot. injectorDemand covers the main injectors only. duty and pumpDuty are separate utilization fractions. supply is still the primary circuit limit. Use the higher duty fraction for total fuel stress.
- Path rows describe requested flow before losses. The final delivered values are mass and cfm. The airflow ceiling guard appears only when the cap actually clips delivery.
- The original review brief and previous changelog entries describe earlier builds. Feature IDs, provisional constants, vehicle specs, parts, Python/JS fitment code and the studio model remain untouched.

## Verification

Run from this folder using Node 18+ and Python 3. No package installation is required.

```sh
node engine/test.js
node engine/test-v031.js
node engine/calibrate.js
GAME_DATA=game/data python3 game/sim/test_sim.py
GAME_DATA=game/data python3 game/sim/test_build02_step1.py
(cd engine_studio && node test.cjs)
```

See [verification](docs/V031-TESTS.txt) for the recorded output. The original 16 benchmark summaries are unchanged. The known A90 free base tune torque target at 23 psi still misses. No targets were relaxed.

For a v0.3 checkout of this review pack, replace only the shared engine module to adopt the fixes. Keep test-v031.js and cinder-engine.v03-previous.js together for regression checks. To roll back, copy cinder-engine.v03-previous.js over cinder-engine.js. The original v0.2 reference is also retained.
