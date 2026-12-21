# Cinder fitment research: which parts fit which engines

The machine-readable version is `fitment_rules.json`, built by `build_fitment.py` from `data/car_database.json` and `data/engine_swaps.json`. Every one of the 105 cars (by engine code) and all 31 swap engines belong to exactly one engine group.

## Engine groups

| Group | Cars | Swaps | Examples |
|---|---|---|---|
| us_v8_pushrod | 13 | 5 | LS/LT Corvettes and Camaros, Chevelle 454, Hellcat, Charger 440, Fox 5.0, Boss 302; swaps LS, LT4, HEMI, Godzilla, SBC |
| us_v10_pushrod | 1 | 0 | Viper 8.4 |
| us_v8_dohc | 4 | 2 | Coyote, Voodoo, Predator, Ford GT 5.4 SC |
| us_v6_pushrod_turbo | 1 | 0 | Buick GNX |
| eu_turbo | 22 | 3 | N54/S55/S58/B58 (Supra A90 too), EA888, 2.5 TFSI, AMG M133/M178, 911 Turbo, 720S, F40; swaps N54, B58, W16 |
| jdm_turbo | 20 | 6 | SR20, RB26/RB25, 2JZ/1JZ, VR38, 4G63, 4B11, 3S-GTE, K20C1, G16E |
| subaru_turbo_boxer | 3 | 1 | EJ22G/EJ257, EJ25 swap |
| other_turbo | 1 | 1 | Focus RS mk3 EcoBoost, Barra |
| sc_dohc_small | 2 | 0 | Mini R53, Lotus Exige S |
| na_i4 | 13 | 4 | Honda B/F, BMW S14, 4A-GE, 3S-GE, Miata; swaps B18, K24, F20C, Busa |
| na_boxer4 | 2 | 0 | BRZ/GR86 FA24 |
| na_i6 | 4 | 0 | S50 (US), S54, L24, S20 |
| na_v6 | 3 | 1 | NSX, 350Z, 370Z; J35 |
| na_flat6 | 4 | 0 | GT3s, GT4, 911 RS 2.7 |
| na_exotic_v8_v10_v12 | 8 | 4 | R8, Gallardo, Huracán, 458, S62/S65, M156, 2UR; 1UZ, F1 V10, CGT V10, L539 |
| rotary | 3 | 2 | RX-7 FC/FD, RX-8; 13B, 26B |
| diesel | 0 | 1 | 6BT |
| ev | 1 | 1 | Tesla Plaid, TESRA EV |

## Key rules

1. **Headers vs downpipes.** Headers are for NA and supercharged engines. On turbo engines, factory or added, a turbo manifold and downpipe take the header's place. The one exception is Subaru EJ turbo cars, which get an equal-length header with an up-pipe. The downpipe is the headline exhaust mod on European turbo cars, offered as high-flow catted or catless and sized by engine: 3 in, 3.5 in, twin downpipes, or 4 in. On the N54, a catless pipe is worth about 15–25 whp and a catted one about 10–15 whp.
2. **Purpose-ground cams are American V8 only.** The NA cam, boost cam (wide LSA of 112–118°, low overlap), nitrous cam and truck cam go only on the us_v8_pushrod, us_v8_dohc and us_v10 groups. The Buick GNX gets the boost cam only. Every other piston engine gets Stage 1–3 cams, which is how DOHC cams are sold for Honda, Toyota, Nissan, Subaru and BMW. Solid-roller race cams are pushrod only.
3. **Cylinder heads fit every piston engine.** That includes the diesel; only rotaries and EVs are left out.
4. **Rotary parts are rotary only.** Apex seals move to the Piston shelf, and port kits replace cam and head work. Pistons, rods, crank, cams, heads and block upgrades exclude rotaries and EVs.
5. **ITBs.** ITBs fit any NA gasoline engine, rotaries included. Ten cars already have individual throttles from the factory: E30, E46 and E92 M3, E39 M5, R32–R34 GT-R, 992 GT3, KPGC10 and 911 RS 2.7. On those cars a single throttle body doesn't fit, and the upgrade is a race ITB kit. The US E36 M3 has a single throttle.
6. **Throttle bodies.** There are four steps: stock, upgraded, twin and twin-blade oval. The twin-blade oval body (Kenne Bell style) is for US V8s, mainly supercharged ones. The twin throttle body is for Coyote/Voodoo dual-TB intakes. Diesels, EVs and factory-ITB cars are excluded.
7. **Intercoolers.** Intercoolers only fit boosted engines; they support boost and add no power. The top-mount is exclusive to Subaru EJ turbo cars, the Mini R53 and the FC RX-7. Air-to-water is typical on factory supercharged V8s and roots or twin-screw kits.
8. **Superchargers.**
   - Roots and twin-screw kits fit piston gasoline engines that are NA or factory supercharged.
   - Centrifugal kits also fit rotaries.
   - Drag blowers (6-71 up to the billet 14-71) are US V8 only, 4.5 L and up.
   - Blower and crank pulleys and step-up gears multiply boost and need a blower fitted.
   - The scoop and hat is cosmetic and moves to Chassis.
9. **Nitrous.** Nitrous fits spark-ignition gasoline engines, piston and rotary, and is most at home on NA V8s. Nitrous controllers need nitrous fitted. As an optional rule, direct-injection-only engines (N54, B58, S55/S58, K20C1, LT1/LT2/LT4, EcoBoost and others listed in the JSON) could be limited to wet kits.
10. **Diesel and EV.** The 6BT can't take ignition parts, fuel-type kits, throttle bodies, nitrous, superchargers or headers. Instead it gets a fuel plate with governor springs, injectors, a turbo, a compound turbo and an intercooler. EVs take no engine, fuel or exhaust parts, but they keep cooling, chassis, wheels, tires and suspension.

## Model exclusives worth adding

These are listed in `exclusives` in the JSON:
- IS38 turbo for the Mk7.5 GTI, and a hybrid IS38 for the Golf R
- Single-turbo conversion for the 2JZ, 1JZ, RB26 and N54
- Hybrid turbos and a port-injection kit for BMW turbo sixes
- Subaru equal-length header and top-mount intercooler
- Pulley reduction for the Mini and Lotus
- Bigger factory blower for the Hellcat, LT4, Predator and Ford GT
- LS truck cam
- MDS/AFM delete
- Coyote dual-TB intake
- Diesel fuel plate and compound turbo
- Rotary bridge or peripheral port

## Data flags

The car data marks five engines as DOHC that are actually SOHC: M10, XU9JA, the Golf Mk1 1.8 8V, L24 and the 911 RS 2.7. This doesn't affect the rules.

## Sources

- [Howards: forced-induction cam design (LSA 112–118 vs 106–114)](https://www.enginelabs.com/?p=6967)
- [Howards Boost cams for LS](https://www.enginelabs.com/?p=293725)
- [Comp Cams Coyote cam lines incl. blower grinds](https://www.enginelabs.com/?p=7553)
- [6.4 Hemi cam guide: NA vs SC grinds, stages](https://8020automotive.com/6-4-hemi-camshaft-upgrade-guide/)
- [N54 downpipe guide: catless vs catted](https://bmwtuning.co/bmw-n54-downpipes-upgrade-guide/)
- [B58 downpipe guide](https://bmwtuning.co/bmw-b58-upgraded-downpipe-guide/)
- [Long tube vs shorty headers (Holley)](https://www.Holley.com/blog/post/long_tube_vs_short_tube_headers_which_is_right_for_you_/)
- [Coyote header design test](https://www.enginelabs.com/?p=7302)
- [Factory ITB engine list (HP Academy)](https://hpacademy.com/blog/the-complete-list-of-factory-fitted-itb-engines)
- [Porsche 911 GT3: six individual throttle valves](https://newsroom.porsche.com/en/press-kits/911-GT3/Powertrain-and-performance.html)
- [Rotary porting explained](https://speed.academy/how-rotary-engine-porting-works/)
- [Coyote dual throttle bodies](https://www.fordmuscle.com/?p=990818)
- [Mustang 87mm throttle body (Ford Performance)](https://performanceparts.ford.com/part/M-9926-M50B)
- [Nitrous 101 (Holley)](https://www.holley.com/blog/post/nitrous_101_the_basics_of_spray/)
- [Subaru equal-length header & up-pipe](https://maperformance.com/products/map-subaru-4-1-equal-length-header-2004-2020-subaru-sti-sub-elh-rev2)
- [IS38 upgrade for Mk7 GTI](https://blog.ecstuning.com/how-to-add-over-100-horsepower-to-your-vw-mk7-gti/)
- [2JZ/1JZ single turbo conversion](https://nzperformance.co.nz/blogs/build-guides/single-turbo-conversion-2jz-1jz)
- [Mechanical Cummins power mods](https://dieselpowerproducts.com/blogs/blogs/how-to-add-300hp-to-mechanical-cummins)
- [BRZ supercharger vs turbo](https://crawfordperformance.com/blogs/news/brz-supercharger-vs-turbo)
- [S550 Mustang superchargers](https://steeda.com/best-superchargers-s550-mustang)
