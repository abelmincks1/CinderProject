# Induction calibration • v0.4.1 candidate

This branch changes aftermarket belt drives only. Keep v0.4 as baseline. All new coefficients and assumptions are proposals. Original benchmark targets, ECU tables, parts and factory ratings are unchanged.

## Reading the numbers

The lab reports crank horsepower. Test rig runs start at 1,500 RPM in second gear at 1,200 RPM/s, sampling every 25 ms or less, with upgraded fuel support, air-to-water cooling and the competition map. Factory exhaust stays selected by default. The new exhaust selector can add headers and a cat-back independently. The turbo preset already has its own manifold, downpipe and exhaust. Peak boost and peak power may occur at different times. See the scanner for pressure at peak power.

In the Camaro, the F-1X hits the exhaust ceiling at 5,730 RPM, 18.0 psi and 783 hp. Boost continues to 23.9 psi. With long tubes and cat-back the peak increases to 863 hp. A different test fixture with a 3 L twin-screw, headers and cat-back was already in the original benchmark suite. Its v0.4 result of 709 hp should not be compared directly to the 615 hp lab run on factory exhaust.

## Model changes

1. Treat blower catalog HP support as net crank capacity. Estimate the gross intake mass budget by dividing the old budget by one minus rated drive loss. Actual belt load still comes out of crank output. Catalog semantics and gas flow remain estimates.
2. Use the charge temperature rise and nominal intercooler effectiveness for a first-order pressure ceiling correction. Final air mass still uses the full cooling path and hard flow limit.
3. For belt kits scale only incremental header and exhaust pressure-loss terms above the reference loss by the squared ratio of reference to operating absolute manifold pressure. This is an empirical correction to the quadratic path model. It is not an exhaust gas pressure measurement. Header and exhaust hardware still matter, and the 150% flow ceiling is unchanged.

A linear pressure ratio correction left the Camaro P-1SC-1 about 4.6% low and Mustang TVS about 11.3% low. The squared version reduced those gaps to 3.3% and 8.7%. Using the stock exhaust reference also avoided applying a second credit to freer-flowing hardware. The stock car curves and the 16 historical checks were retained as constraints. These comparisons helped select the calibration and do not constitute a blind validation.

## Dyno comparisons

For paired chassis dyno readings use stock game HP times the ratio of modified to baseline wheel HP. This assumes similar fractional drivetrain losses between pulls. The result is a comparison target in game units, not measured crank HP. Test-only drive ratios match reported peak boost as closely as possible. The shipped presets use catalog drive ratios. The original v0.4 and candidate use identical test settings. Full data are in induction-results.txt.

| Reference | Baseline → modified wheel HP | Game target | v0.4 → candidate | Interpretation |
| --- | ---: | ---: | ---: | --- |
| [2016 Camaro P-1SC-1](https://www.motortrend.com/how-to/1607-bolt-on-supercharger-for-your-2016-ss-camaro) | 420 → 559 | 606 | 567 → 586 | 7.9 psi, closest hardware match |
| [2019 Camaro LT1](https://www.hotrod.com/how-to/stock-6th-gen-camaro-gains-177-hp-procharger-supercharger) | 416.06 → 593.06 | 649 | 558 → 572 | 7 psi, 2016 car and P-1SC-1 proxy |
| [2018 Mustang TVS 2650](https://lmr.com/products/2018-mustang-gt-roush-phase-1-supercharger-dyno) | 415 → 641 | 711 | 561 → 649 | 12 psi kit spec, baseline run cut at 6,600 RPM |
| [Mustang 3 L](https://www.lethalperformance.com/pages/2018-mustang-gt) | 423 → 755 | 821 | 706 → 706 | Full exhaust. [Reported 11–12 psi](https://www.fordnxt.com/tech-stories/power-adders/2018-mustang-gets-a-lethal-upgrade-from-whipple-to-over-755-rwhp/), modeled at 11.5. |
| [Mustang Stage 2 P-1X](https://www.motortrend.com/how-to/1806-procharger-adds-276-wheel-horsepower-to-a-2018-mustang) | 400 → 676 | 777 | 591 → 615 | D-1X proxy. The article quotes both 8.5 and 7.6 psi. At 7.6 the candidate makes 600. Count as one observation. |

Two of the five comparison points are now within 10%. The remaining three are approximately 12–21% low using 8.5 psi for the P-1X proxy. The strongest mismatch needs the actual head-unit map, RPM trace and tune. No direct F-1X result was used. Its revised lab reading is a prediction.

## Cross-checks without calibration changes

- [Twin turbo LQ4 engine dyno](https://www.hotrod.com/how-to/much-boost-can-6l-ls-truck-short-block-take). The 6.2 L game proxy on 116 fuel differs from the 6.0 L test on 118. Its NA baseline is 581 versus 529 hp. Compare boosted/NA ratios to remove that baseline error. Gains run 4–7% low through 14.6 psi, about 12–13% low at 20–25.3 psi. This is insufficient to change all turbo kits. No dynamic spool or recovery trace was available.
- [LT1 wet nitrous](https://www.hotrod.com/how-to/install-nitrous-kit-lt1). The reported sustained gain was 100 hp. The game gain between peak readings is 98.3 hp. This does not validate the initial activation spike or bottle drain.
- The original steady-state suite stays at 12/16 within 5%, 16/16 within 10%, worst 8.5%. The A90 23 psi base tune torque miss remains. The suite is separate from the new comparisons.
- Regression tests cover all stock curves and 58 kits on each lab car. The lab smoke check uses mock controls. It checks the bundled code, not browser rendering.
