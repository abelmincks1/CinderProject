# Branches 05, 06 and 07 • Shared engine v0.4.2

This is a proposed game calibration. The numbers below describe simulated crank power. Neither the flow envelopes nor the pressure estimates have been validated against instrumented traces of these exact kits. Keep old saves on the previous model until accepted. No catalog edits, new mandatory player controls or drivetrain changes.

## 475 hp reproduction

The old catalog support estimate was 450 hp × 0.84 = 378 g/s. In v0.4.1 every Camaro pull from 5 through 26 psi reached that same hard limit at peak HP. The stock reference air ratio then converted the same flow into practically identical power. The boost gauge was showing the maximum elsewhere in the pull.

The candidate estimates how much of the outer envelope is reachable at the current normalized shaft speed. It tapers available flow when the engine alone approaches the compressor's rating and rounds the transition into choke. There is no HP term based on the requested target. The target feeds shaft energy, which affects available pressure, effective flow capacity and heating. A physically limited setup can still plateau. Exhaust pressure at the top end and charge heating can cost power.

| Target, psi | v0.4.1 Camaro HP | Candidate HP | Peak psi | Psi at HP peak | Average HP | S2000 HP |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 475.4 | 416.8 | 5.0 | 0.0 | 342.4 | 324.6 |
| 10 | 475.4 | 429.7 | 10.0 | 1.6 | 365.4 | 385.3 |
| 16 | 475.4 | 441.5 | 15.7 | 2.0 | 383.1 | 417.8 |
| 20 | 475.4 | 448.0 | 19.2 | 2.2 | 391.3 | 423.5 |
| 26 | 475.4 | 456.6 | 23.6 | 2.6 | 400.7 | 430.2 |

Fixture uses the default competition map, upgraded fuel hardware, 1,500 RPM start, second gear, 1,200 RPM/s single pull, 20 °C input and no nitrous. See engine/compare-drive.js for the component list.

## Four calculations

| System | Calculation and outputs |
| --- | --- |
| 05 · Cylinder filling | Infer reference VE from the factory torque anchor, displacement, RPM and reference density. Apply cam profile, head flow, porting and boosted charge retention before path and fuel limits. The boost cam's previous direct HP bonus is removed. ve is a fraction based on delivered air mass and manifold density. referenceVE uses factory reference conditions. |
| 06 · Exhaust | Estimate tail pressure from downpipe and outlet losses. Add turbine work and throat restriction where applicable. The exhaust/intake absolute pressure ratio informs residual gas loss. Local volume sets the 150% hard ceiling. exhaustPsi and tailPsi are gauge estimates. residual is an estimated lost filling fraction. |
| 07 · Combustion | Trapped air per firing cycle relative to a peak torque reference influences low-RPM knock sensitivity and high-load spark delivery. Existing mixture, IAT, octane, ECU and fuel checks still apply. knockMargin and residence are degrees. sparkFactor and mixtureFactor are relative to factory efficiency. The new logic does not reinterpret diesel timing. |
| 06 · Drive & flow | Drive multipliers compose across head pulley, crank pulley and supported step-up gears. Centrifugal head follows squared relative speed. Positive displacement flow uses swept volume, reference drive and package delivery, then engine demand and fill. Use absolute pressure before converting to gauge. flowCap is current g/s, flowUse is delivered fraction. driveRPM is input speed with selected gearing, not a measured impeller RPM. sweptL is nominal liters per crank turn for displacement units. Drag kits use equivalent delivery. |

The product support figure is a provisional rated-speed flow reference for aftermarket blowers. Overdrive can use limited extra capacity up to the lower of 18% headroom or the catalog pressure-ratio-derived speed envelope. Stock anchors and the catalog maximum boost stay in force. More speed can trigger overspeed, thermal or airflow flags. Stacked hardware is intentionally allowed to show adverse consequences.

## Validation boundaries

All 105 factory and 31 swap reference curves remain unchanged. The 16 original benchmarks have 12 within 5% and 16 within 10%, worst error 7.0%. The older A90 free base-map torque target still misses. The separate matched-pressure comparison still has only two of five cases within 10%. The Mustang P-1X proxy at 8.5 psi is 20.9% low. At 7.6 psi the same proxy is 22.7% low. These alternative pressures are one observation. See [previous reference sources](CALIBRATION-v041.md). For the new comparisons both versions search their own test-only drive ratio to match the observed pressure. This does not adjust production pulleys. The 25.3 psi twin-turbo proxy is 10.5% low on boosted/base power ratio. These misses remain open.

The 232 fitment combinations consist of 220 installed kits and 12 expected blocked combinations. Full-load calibration does not validate elapsed spool time, residual gas pressure or overspeed thresholds. Inputs for actual compressor maps, measured blower speed limits, manifold pressure sensors and cylinder pressure are absent. Replace the proposed coefficients as those data arrive.

## Background references

- [Garrett • compressor maps, speed lines and choke](https://www.garrettmotion.com/wp-content/uploads/2018/05/Catalog-Volume-8_Full-Version_FINAL_web-version_pages.pdf#page=7)
- [ProCharger • drive speed and gear ratios](https://downloads.procharger.com/uploads/catalogs/2023%20Parts-Racing-Guide-FINAL-RETAIL.pdf#page=39)
- [Eaton • TVS swept volume and pulley-to-rotor ratio](https://www.eaton.com/us/en-us/catalog/engine-solutions/tvs-r1320.html)

These references informed model structure only. The kit-specific coefficients are game assumptions.
