# Rotary limits, in depth

The five housing and shaft parts are in the [shared catalog](../../game/data/parts_database.json). The bench reads fitted ratings from that catalog. Stock limits and load calculations remain in [impact.js](impact.js). All values are trial values unless marked.

## What was wrong

The shared engine judges a rotary with one number, "seal load". Three problems followed:

1. **Seals barely mattered.** Each seal tier raised the limit by about 12% of stock, so $2,600 billet seals held only about 1.6 times stock.
2. **The limit was tied to stock torque.** The 26B and RX-8 engines make little torque from the factory, so they were rated weak however strong their parts were. The 26B stopped at 1,334 of 1,793 hp.
3. **Porting added strength.** A port moves more air. It does not make seals stronger.

## New limits

| Part | What loads it | Stock | Upgrades (hp for two rotors at 6,800 rpm) | Four rotors hold |
|---|---|---|---|---|
| Apex seals | Chamber pressure per rotor, plus 8% per degree of knock | 340 | 450, 600, 800, 1,100, 1,600 | 2x |
| Rotor housings | Torque twisting the bolted stack | 430 | 640 dowel pins, 1,150 studded, 2,000 billet | 1.7x |
| Eccentric shaft | Flex under torque | 540 | 820 balanced, 1,900 billet | 1.5x |

- The seal upgrade numbers are the catalog's own ratings. They were ignored before.
- The load is torque, so the same part holds more power at high rpm. That is why a high-revving four-rotor gets further on the same parts.
- Seals also have a speed limit. Stock seals allow about 5% over the stock redline, billet seals about 22%.
- Knock counts more than twice as much as on a piston engine, so fuel and tune come before seals.
- The RX-8 Renesis holds 70% of the RX-7 figure for seals and housings, because of its side exhaust ports and higher compression.
- Porting now only changes airflow.

## Results in Protected mode

| Engine and turbo | Start | Upgrade order (peak hp gained) | End |
|---|---|---|---|
| 13B-REW, G30-900 | 218 | Pump and injectors +53, ECU +51, ceramic seals +75, dowel pins +59, clutch +27 | 483 |
| Renesis, G30-770 | 193 | Pump and injectors +80, race seals +56, studded housings +29, ECU +78, clutch +76, then driveline and wastegate | 579 |
| 26B, Pro Mod | 296 | Driveline +285, fuel +257, 3 mm seals and studded housings +161, billet shaft +69, ECU +682 | 1,750 |

Finishing the rotary bottom end on the RX-7 and turning it up from 25 to 34 psi adds 64 hp. Without it, more boost adds nothing.

## New parts

The shared catalog now includes Dowel Pin Kit ($900), Race Studded Housings ($2,600), Billet Rotor Housings ($6,500), Balanced Shaft and Race Bearings ($1,500) and Billet Eccentric Shaft ($4,200). The three housing choices replace one another. The two shaft choices occupy a separate slot. Prices and ratings remain provisional.

## Basic rebuild

Select the FC or FD RX-7 and **Factory induction**. The trial 13B rebuild recipe needs tier 2 or better apex seals, the dowel kit or stronger housings, a fuel pump and a tier 2 or better ECU. Completing it adds a 3% matching bonus to the underlying capacities. The dyno isolates the resulting horsepower from the parts' individual gains. Removing any required part cancels the bonus.

A shaft upgrade is optional for this recipe. With seals and housings already fitted, adding the balanced shaft completes the rotary bottom end and increases the load the assembly can carry. The single-turbo and naturally aspirated porting recipes stay separate. No rarity bonuses apply.

## Evidence

- One [13B-REW parts guide](https://jspec-garage.com/blogs/jdm-build-guides/fd-rx7-13b-rew-engine-parts-everything-you-need-for-a-reliable-build) puts stock seals at about 400 whp and says aftermarket seals reach 500 whp. The trial stock limit is lower, like the other engines' trial limits.
- [A twin-turbo 26B](https://engineswapdepot.com/?p=71074) is reported at 1,187 hp on 28 psi. [A peripheral-port 26B without a turbo](https://engineswapdepot.com/?p=86992) made 623 hp at the wheels.
- [Billet 26B shafts](https://www.billetrotary.com.au/product-page/26b-large-centre-bearing-x40-billet-eccentric-shaft-kit) are sold as a product.
- [MotoIQ](https://motoiq.com/rotary-radness-mazdatrixs-13b-rew-msp-hybrid/) says the Renesis side ports removed overlap and limit its power.
- No source was found for housing or shaft power limits. Those are guesses.

Sources were read as search summaries, not full pages.

## Still open

- With a full build and the same boost, the Renesis ends above the RX-7, which does not match its reputation. It starts from a higher non-turbo output in the shared engine and keeps that breathing under boost. Fixing it needs an engine change, not a strength limit.
- The 26B's 1,750 hp is well above the 1,187 hp example. The bench turbo is larger, and no measured build was used to calibrate it.
- Heat, oiling and seal wear over time are not modelled.
