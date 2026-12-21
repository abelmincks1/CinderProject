# Engine Lab R2 • implementation order

Development session 2026-12-21. Start at a0c20b9, the mobile R1 on feature/05-unified-simulation. Preserve game v0.4.11 at 33f79f2. Only research/05-01 changes in the game checkout. The private bench can be updated. Keep the R1 file, logs and math audit available separately.

All six foundation choices remain as recorded. No output scale, persistent damage, paid dyno or change to the game save. Provisional parts and wear values are review inputs.

1. 05-03. Resolve both valve lobes from a single cam choice and the engine. Integrate curtain flow over angle, compute overlap, intake trapping and exhaust restriction, use crank angles consistently. Test advance, checking height, reversion and head limits. Keep rev limit independent of repeated part selection.
2. 06 and 05-01 C/G. Use this breathing model to solve compressor work, fuel-dependent exhaust flow, turbine expansion and rotating energy together. Use the same charge temperature and density for fueling and knock. Model driven compressors with one belt deduction. Compare sizes, boost requests, pulley speeds, heat and slower versus faster pulls.
3. 05-02/05/06. Derive component loads from these same operating points. Screen pressure, rod tension, piston speed, valve control, induction speed, heat and unprotected knock. Track per-channel exposure by time during completed pulls. Keep strength independent of power and confirm stop, cooling, replay and session rules.
4. 05-01 H. Freeze the engineering chain, record pre-calibration outputs, then adjust identifiable physical estimates only. Compare stock peaks, locations and curve errors against eight saved curves. Map existing 16 benchmarks where possible and disclose approximations and misses. Use archived R1 as a control, never as an input. Check modified builds, extreme settings, conservation, deterministic replay, convergence, UI and offline bundle. Review remaining uncertainties before game integration.
