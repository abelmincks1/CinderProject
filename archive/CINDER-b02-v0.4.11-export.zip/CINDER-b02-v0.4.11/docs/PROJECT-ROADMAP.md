# CINDER full project roadmap

Snapshot 2026-12-21. Covers the whole game, not only Build 02's simulation. The Build 02 sim detail is in [ROADMAP.md](ROADMAP.md).

**How to read this.**
- Feature IDs and states come from `Cinder-Design-Studio.html` (Draft 01): 11 branches, 59 features. Branch 12 (Graphics and assets) has its own studio page.
- A state such as "Proposed" or "Owner direction" is **not** approval. Your browser-local votes in the studio are not in the export, so I can't see which features you approved.
- Phases are a suggested order, not a commitment. Nothing here changes a feature ID.
- **[owner]** marks a decision only you can make.

## 1. Where the project stands

| Branch | Features | State today | Real progress |
|---|---|---|---|
| 01 Vision and core loop | 01-01 to 01-03 | Pillars Established; loop and progression Proposed | Loop defined on paper: buy, inspect, parts, install and tune, dyno, race, earn, improve or collect |
| 02 Garage and interface | 02-01 to 02-04 | Workshop and garage are Prototypes | HTML prototypes (Garage, Concept Garage, Bay Preview, Workshop Controls). Static environment is the newer direction |
| 03 Vehicles and customization | 03-01 to 03-05 | Roster and swaps Documented | 105 cars and 31 swap engines in data, with factory specs |
| 04 Parts store and fitment | 04-01 to 04-04 | Compatibility and pricing Established | 290 parts, red/amber fitment rules, store HTML, CSV and sprite imports |
| 05 Engine simulation | 05-01 to 05-06 | Torque/hp and fuel Documented | **Shared engine v0.4.6, calibrated.** Reliability (05-06) is the durability concept, not approved |
| 06 Forced induction | 06-01 to 06-07 | Headers and BOV are Owner direction | Turbo, blower, pulley and nitrous modelled in the shared engine |
| 07 Tuning and diagnostics | 07-01 to 07-06 | Dyno and logging Prototype | Tune maps in the engine; Engine Studio and Induction Lab as dyno prototypes |
| 08 Racing and physics | 08-01 to 08-06 | Quarter-mile Documented | **Racing still runs the Build 01 sim.** Launch, tires, formats, AI and records not built |
| 09 Rarity and progression | 09-01 to 09-06 | Performance rank is an Open decision | Design only |
| 10 Economy and online | 10-01 to 10-06 | Dealer pricing Open decision; On the Line Documented | Design only. Repair costs exist in the durability concept |
| 11 Production and quality | 11-01 to 11-06 | Art direction Established; calibration Documented | Calibration done for the engine; no save system, no mobile pass |
| 12 Graphics and assets | Studio page | Art submissions in review | Part sprites, store assets, art-submission tool |

**Summary:** the simulation core is the furthest along. Everything the player touches (garage, store flow, racing, economy, saves, mobile UI) is still prototype or paper.

## 2. Decisions that block the most work [owner]

Answer these first. Each one gates a phase below.

| # | Decision | Feature | Blocks | Options from the studio |
|---|---|---|---|---|
| P1 | **Target platform and runtime** | 11-06 | Everything playable | Mobile web or PWA, a native wrapper around the HTML/JS, or a game engine. Not decided anywhere in the export |
| P2 | **MVP scope** | 11-06 | Phase 2 | Which cars, parts, race formats and systems ship first |
| P3 | **Performance rank** | 09-01 | Pricing, matchmaking, formats | A: remove visible PR. B: informational PR only. C: race-based rating |
| P4 | **Dealer pricing without PR** | 10-01 | Economy | Base market values, condition and edition premiums; fixed or dynamic |
| P5 | **Progression model** | 01-03 | Content, economy | Career chapters, reputation, achievements, or free sandbox. No level walls on parts (owner direction) |
| P6 | **Save architecture** | 11-04 | Any persistence, wear, history | Offline-first, cloud sync, conflict policy |
| P7 | **Installation time** | 01-01, 02-03 | Garage flow | Instant install or timed |
| P8 | **Damage severity and protection** | 05-06, 07-06 | Durability build-in | See `WEAR-SYSTEM-PROPOSAL-v01.md` §12 |
| P9 | **On the Line** | 10-05 | Online | In-game currency only, pending legal and platform review. A non-wager alternative is an option. No real-money wagering |
| P10 | **Drops and crates** | 09-05 | Rarity, economy | Earned only with published odds; no paid randomized progression |

## 3. Phases

### Phase 0: Foundation (in progress)
Goal: one trusted simulation and clean data that every surface shares.
- Done: shared engine with calibration, swap data, repo and git, code graph.
- Remaining:
  - Close the four engine accuracy misses (ROADMAP.md §2a).
  - Rebuild Engine Studio redlines from data.
  - Recover the missing `Cinder.bundle` and `Cinder-Cloud.bundle` git histories and the ChatGPT review zip.
  - Answer P1 and P6.

### Phase 1: Complete the simulation (05, 06, 07, 08)
Goal: every number the player sees comes from the shared engine.
- 05-02, 05-03: blocks, internals, heads and cams fully in the shared engine (valve springs folded into cams and heads; no separate bearings, gaskets, wrist pins or lifters).
- 05-05, 05-06: cooling and the durability concept, after P8.
- 06-01 to 06-07: modular turbo headers with single and twin slots, the four manifold tiers, downpipe names, BOV sized by airflow, turbo choices for 500 to 1,200 hp, then 800 to 1,400 and 1,500 to 2,500.
- 07-01 to 07-06: ECU unlocks, fuel and ignition maps, launch control, transmission tuning, tune protection; dyno session as a paid visit with unlimited pulls.
- **08-01 to 08-03: move racing onto the shared engine.** Quarter-mile, launch and shifting, tires (305/35/17 format, 15 to 22-inch wheels), weight transfer, wheelies, line lock, tire temperature.
- Exit test: the same build gives the same power in the dyno, the lab, Engine Studio and a race.

### Phase 2: Playable vertical slice (01, 02, 04, 07-05, 08, 10-02, 11-03, 11-04)
Goal: one complete loop on a phone.
- One starter car class, about 30 parts, one dyno, two race formats (for example dig and roll).
- Garage: home workshop and single-car garage (02-01, 02-02), inventory and install (02-03).
- Store with fitment colors (04-01, 04-02).
- Dyno session (07-05): pay once, unlimited pulls, swap owned parts, leave to buy.
- Race: a drag race with the tree, burnout, shift and finish camera (08-02).
- Payout and expenses (10-02), including repairs if durability is approved.
- Save and load (11-04) with versioned data.
- Mobile layout: landscape touch, safe areas, readable text (11-03). Desktop works, mobile was reported broken, so this needs real-device testing.
- Exit test: a new player can buy, build, dyno, race and earn without help, on a phone.

### Phase 3: Content and progression (03, 04, 08, 09, 10-01)
Goal: enough depth to keep playing.
- Full roster (03-01), engine and transmission swaps (03-02, 03-03), visual customization and identity (03-04, 03-05).
- Full catalog with art (04-03, 04-04).
- Race formats (08-04): open, N/A, turbo, supercharged, small tire, budget, stock block, bracket, index, roll, no-prep. AI opponents with real builds (08-05). Time slips and records (08-06).
- Rarity Common to Legendary, separate from grade and from buffs (09-02); limited editions, collector prestige and achievements (09-03, 09-04, 09-06). Collector rank as a flex system, not a performance gate.
- Dealer pricing replacing PR (10-01), after P3 and P4.
- Build presets (02-04).

### Phase 4: Online and live (10-03 to 10-06, 09-05)
Goal: players compete and trade.
- Online rank (10-04) with server-side validation of results (route through branch 11 security).
- Marketplace (10-03) with provenance, condition and serials.
- On the Line (10-05), only after legal and platform review.
- Drops and crates (09-05), earned only, with published odds.
- Live content (10-06).

### Phase 5: Release readiness (11, 12)
- Art direction and assets (11-01, branch 12): fictional brands, original sprites.
- Audio (11-02): engine, turbo, blower, failure cues.
- Accessibility (11-03): reduced motion, color-independent warnings, scalable controls.
- Release audit (11-06): performance, saves, economy balance, multiplayer security, naming and IP, platform compliance.

## 4. Cross-cutting tracks (run alongside every phase)

| Track | What it covers |
|---|---|
| **Simulation calibration** (11-05) | Every engine or race change re-runs the benchmark suite; targets stay within 10%, most within 5% |
| **Data integrity** | Stable IDs, versioned catalog, no re-running `tools/parts.py`, catalog-to-engine checks |
| **IP and naming** | Original or licensed art, fictional brands, no copied Pixel Car Racer content |
| **Economy balance** | Income against part, repair, dyno and entry costs; simulated player journeys |
| **Testing** | Node and Python suites, lab smoke test, real-device mobile testing |
| **Docs and decisions** | Changelog per release, Design Studio states kept current, decisions logged with alternatives |

## 5. Risks

- **No platform decision (P1).** The prototypes are HTML; a phone release may need a different runtime. Deciding late means rework.
- **Mobile is unproven.** Desktop works; mobile was reported problematic and is untested.
- **Simulation versus fun.** The engine is realistic; Phase 2 must prove that tuning feels good, not only accurate.
- **Economy without PR.** Pricing currently depends on PR; removing it needs a replacement before content scales.
- **Online and wagering.** On the Line and crates carry legal and platform risk; keep them behind review.
- **Lost history.** Two git bundles and the review zip are missing from the export.
- **Browser-local decisions.** Studio votes and notes live in browsers; export them, or approvals can be lost.

## 6. Suggested next five steps

1. Export your Design Studio review JSON so approvals are on record.
2. Decide P1 (platform) and P2 (MVP scope).
3. Close the engine accuracy misses and finish Phase 0.
4. Move racing (08-01 to 08-03) onto the shared engine.
5. Build the Phase 2 slice around one car class.
