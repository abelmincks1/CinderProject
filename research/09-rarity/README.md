# Drop Lab: crate reel, slot machine, Machine Shop and collector prestige

`CINDER-09-rarity.html` is one offline file. Open it from disk on a phone or a computer. It loads nothing from the network.

It is a research bench for Branch 09. No game code, saved build or shared module changes. Rarity and finish are always 1.00×. An item's craftsmanship prefix can move its ratings, and the page lists every number it moves.

## Use

1. **Drop Machine**: pick the Street, Pro or Vault Crate, then Spin 1× or Spin 5×. Every crate drops parts and Crate Motors together, and each button shows its live Crate Motor chance. Switch between the PCR Crate Reel and the 3-Reel Slot at any time. Both show the same drop. Skip ends an animation at once.
2. **Inventory & Craft**: search, filter, inspect and salvage your drops. Salvage Duplicates keeps the best copy per item and finish, plus every numbered edition. Direct Craft makes any of the 286 eligible parts or 31 Crate Motors in an open finish at a fixed cost, and rolls its prefix. Every owned item has a **Machine Shop** button.
3. **Odds & Pity**: published odds beside the exact odds of your next spin, the Crate Motor chance by tier, the sleeper up-roll table, the pity rules, edition stock with a simulated sell-out, and a 10,000-spin audit of rarity and Crate Motors.
4. **Collection**: lifetime prestige, unique discoveries, what you own now, completion by tier, the seed, JSON export and Reset Lab.

| Option | Effect |
|---|---|
| Fast Spins | Shortens the reel to about a second |
| Pity | Off uses fixed odds and holds the counters |
| Auto-Salvage Dupes | Turns repeat drops into Craft Credits (CC). Numbered copies, sleepers and better prefixes are always kept |
| Category pills | Limit any crate to one category, Crate Motors included. If a tier has none, any category can drop and the card says so. Inventory and Direct Craft have the same pills |
| Use Respin Token | Shown when you hold one. Spends it on one spin |
| Numbered copies only | Tiers with editions drop only those, and close when they sell out |
| ♪ | Sound. Always off when the page opens |

With reduced motion set on the device, results appear without any reel movement.

## Prefixes and the Machine Shop

This is the owner-approved Hybrid 1 + 2 system from `docs/RARITY-09-SPEC.md`, section 5.

- **Hero card.** The reveal, the Spin 5× cards and inventory rows share one layout. Badges for rarity, tier and prefix band come first. The prefix then leads the item name in its band's color, followed by the numbers and a small finish line.
- **Arrows.** ▲ helps and ▼ hurts, as in section 6.2.1 of the spec. So `-12% heat` is ▲ and `+5% weight` is ▼. A solid or dashed border repeats it, so color is never the only cue.
- **Rarity band.** Rarity decides which prefixes can roll. Common includes bad ones. Mythic rolls from the better half of the Legendary pool, so it has no higher ceiling. Its cards say `Capped at Legendary Spec · Zero P2W`.
- **Sleepers.** A Common, Uncommon or Rare item can roll a prefix from a higher band. Its card shows `★ SLEEPER UP-ROLL (+1)` or `(+2)`. Nothing below Legendary can reach the Legendary band.
- **No spoilers.** Tape and reel cards never show a prefix.
- **Body panels.** The nine hoods, trunks, doors and similar panels never drop and cannot be crafted. The five carbon intake parts can.

The Machine Shop opens from any owned item, or from the reveal card while you still hold the drop.

| Tool | What it does | Limits |
|---|---|---|
| Reforge Prefix | Rolls a different prefix at the item's own rarity odds, for cash or CC. Lists the exact pool by band | +0 prestige. Works on numbered copies. A sleeper shows a warning and needs a second tap. A tap within 0.4 seconds of the first is ignored |
| Blueprint Grade-Up | Raises rarity one step for cash and CC, and rolls a fresh prefix there. A sleeper prefix is kept. The finish stays | +0 prestige. Stops at Legendary. Numbered copies are locked |
| Ignore Modifiers | Switches the listed ratings between the prefix and Spec-Class 1.00× | A preview only. Nothing is saved |

You start with $10,000. **Add $10,000 Test Cash** and **Add 5,000 Test CC** sit in Inventory & Craft.

## How it works

- `core/rarity.js` (`CinderRarity`) decides every outcome, odd and payout. `core/modifiers.js` (`CinderModifiers`) owns every prefix, delta and shop price, and must load first. `app.js` has no random numbers, odds or prices of its own.

  | Page | Core call |
  |---|---|
  | Spin 1×, Spin 5×, respin | `spinBatch` |
  | Pity bars, odds table | `effectiveOdds` |
  | Audit | `runOddsAudit` |
  | Salvage, Salvage Duplicates | `salvageItem`, `salvageDuplicates` |
  | Craft, and which finishes are allowed | `craftItem` |
  | Prestige and totals | `prestigeSummary` |
  | Reforge, Grade-Up | `reforgeItem`, `gradeUpItem` |
  | Prefix chips, pool list, shop prices | `formatDeltas`, `modifiersFor`, `reforgeCost`, `gradeUpInfo` |
  | Body panel rule, sleeper marks | `isDropEligible`, `markUpRoll` |
  | Spec-Class preview | `applyPartModifier` |

- A spin is decided and saved before its animation starts. Skipping it or closing the page changes nothing.
- The reel shows `drop.tape` and stops on card 44. The slot shows `drop.reels` and stops on row 20.
- The core gets the catalog with this page's categories as `category`. They are the shop categories from `core/catalog-order.js`, with Suspension & Chassis split into **Suspension & Links** and **Cage & Chassis Fab**. The core files engines under `crate_motor`. A test confirms this changes no drop.
- Icons are drawn in code on a 24×24 grid: one per part type, one per kind of chassis part and one per swap engine. The finish colors them.
- The lab is kept in this browser under `cinder.rarity.v1`. A damaged save starts a fresh lab. If storage is blocked, the page still runs.
- **Save version 3** covers the unified crates. The storage key did not change, so version 1 and 2 labs are found, moved forward and saved again. They keep their items, serials, discoveries, history and pity.
  - The three retired engine crates become the Street Crate, in settings, history and item sources.
  - Version 1 items had plain catalog ratings, so each becomes Stock-Spec. The lab gets $10,000.
  - Version 2 kept suspension, cage and tire prefixes in one group. Each moves to the same name in its new group. If that group has no such name, it takes the closest prefix in the same band.
  - An owned body panel loses its prefix. It can be kept or salvaged, and its shop tools say `Excluded from Machine Shop`.
- Only a prefix's id is read from a save. Its name and numbers come from the core, so editing them does nothing. Sleeper marks are worked out again too. An id the item cannot roll counts as damage.

## Open design choices

- **Crate price.** Spins are free here because `D-P10` is open. Until crates cost something, a respin token saves nothing.
- **Craft ratio.** The brief says 4:1. The core charges 4.0 for Common and Uncommon, 3.8 for Rare, 3.7 for Epic, 3.5 for Legendary and 3.4 for Mythic. The page shows the core's numbers.
- **Sell-out rule.** By default a sold-out edition does not close its tier, since ordinary finishes still drop. The odds move only with Numbered copies only turned on, so Simulate Sell-Out turns it on.
- **Spin 5×** plays the reel of the best drop first, which gives it away before the five cards open.
- **Mythic and Legendary overlap.** Prismatic Carbon exists at both tiers, so one discovery fills both completion bars. Prestige still counts it once, at the tier found first.

## Known limits

- **Not every rating reaches the dyno yet.** Prefixes change the part's real ratings, but the Build 02 solver (`engine/cinder-engine.js`) does not read all of them. Checked by running it:
  - A turbo's own spool rating. Spool on manifolds and downpipes does count, and so do a turbo's flow and boost cap.
  - Part heat ratings.
  - `gain_hp`, which most bolt-ons use for flow.
  - Redline on five swap engines, because `engine_specs` sets a fixed one: Kaze K4-20T, K4-20TR, KZ-25T, KZ-30TT and Hoshi B4-25T.
- Serials are unique within one saved lab only. A real cap needs a server.
- Catalog descriptions are left out, because some mention wear and durability is paused.
- The two Add Test buttons are bench tools, not an economy proposal.
- Phone sizes are tested with touch in desktop Edge, not on a real phone. Sound is tested for errors, not by ear.

## Rebuild and check

```
PYTHONUTF8=0 python3 research/09-rarity/build.py [output.html]
node research/09-rarity/check.cjs             # logic tests
node research/09-rarity/check.cjs --browser   # plus Edge or Chrome at 390x844, 320x720, 844x390 and 1280x900, about a minute
```

`--size N` runs one browser size, and `--part drops` or `--part shop` runs half of it. `SHOTS=<folder>` saves screenshots. `BROWSER_PATH` picks another browser.
