# 05 · Engine Simulation

[Review studio](../../studio/Cinder-05-Engine-Simulation.html)

## Data exchanged

- Forced Induction → Engine Simulation — Delivered reference CFM, mass flow, restriction, VE
- Engine Simulation → Racing & Physics — Shared build ID and full-load airflow sweep
- Vehicles & Customization → Engine Simulation — Displacement, compression, engine ID
- Parts & Store → Engine Simulation — Cam profile, head flow, injector capacity, cooling capacity
- Forced Induction → Engine Simulation — Actual boost (psi), charge temperature, parasitic load, nitrous flow
- Engine Simulation → Forced Induction — Previous step RPM, exhaust flow, engine load
- Tuning & Diagnostics → Engine Simulation — Target lambda, spark advance, rev limit, protection thresholds
- Engine Simulation → Tuning & Diagnostics — Dyno curve, fuel pressure, knock, temperature, injector duty
- Engine Simulation → Racing & Physics — Torque by RPM, limiter state, failure flag
- Racing & Physics → Engine Simulation — Next step RPM, throttle, load, elapsed time
- Engine Simulation → Economy & Progression — Wear and repair estimate

## Decision log

Append dated approvals with feature ID and evidence here.
