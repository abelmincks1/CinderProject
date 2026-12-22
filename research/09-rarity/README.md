# Drop Lab: crate reel, slot machine, Machine Shop and collector prestige

`CINDER-09-rarity.html` is one offline file. Open it from disk on a phone or a computer. It loads nothing from the network.

It is a research bench for Branch 09. No game code, saved build or shared module changes. Rarity and finish are always 1.00×. An item's craftsmanship prefix can move its ratings, and the page lists every number it moves.

## Use

1. **Drop Machine**: pick one of six crates, then Spin 1× or Spin 5×. Switch between the PCR Crate Reel and the 3-Reel Slot at any time. Both show the same drop. Skip ends an animation at once.
2. **Inventory & Craft**: search, filter, inspect and salvage your drops. Salvage Duplicates keeps one copy per item and finish, plus every numbered edition. Direct Craft makes any item and open finish at a fixed cost and rolls its prefix. Every owned item has a **Machine Shop** button.
3. **Odds & Pity**: published odds beside the exact odds of your next spin, the pity rules, edition stock with a simulated sell-out, and a 10,000-spin audit.
4. **Collection**: lifetime prestige, unique discoveries, what you own now, completion by tier, the seed, JSON export and Reset Lab.

| Option | Effect |
|---|---|
| Fast Spins | Shortens the reel to about a second |
| Pity | Off uses fixed odds and holds the counters |
| Auto-Salvage Dupes | Turns repeat drops into Craft Credits (CC). Numbered copies and better prefixes are always kept |
| Category | Limits a parts crate to one shop category. If a tier has none, any category can drop and the card says so |
| Use Respin Token | Shown when you hold one. Spends it on one spin |
| Numbered copies only | Tiers with editions drop only those, and close when they sell out |
| ♪ | Sound. Always off when the page opens |

With reduced motion set on the device, results appear without any reel movement.

## Prefixes and the Machine Shop

This is the owner-approved Hybrid 1 + 2 system from `docs/RARITY-09-SPEC.md`, section 5.

- **Prefix.** Every drop and craft rolls one, such as Rough-Cast, Stock-Spec, Quick-Spool or Blueprinted. Each delta is a pill with its sign, a ✓ or ✕, and a solid or dashed border, so color is never the only cue.
- **Rarity band.** Rarity decides which prefixes can roll. Common includes bad ones. Mythic rolls from the better half of the Legendary pool, so it has no higher ceiling. Its cards say `Capped at Legendary Spec · Zero P2W`.
- **No spoilers.** Tape and reel cards never show a prefix. It appears on the reveal card, the Spin 5× cards, inventory rows and the Machine Shop.

The Machine Shop opens from any owned item, or from the reveal card while you still hold the drop.

| Tool | What it does | Limits |
|---|---|---|
| Reforge Prefix | Rolls a different prefix at the same rarity, for cash or CC. Lists the exact pool first | +0 prestige. Works on numbered copies |
| Blueprint Grade-Up | Raises rarity one step for cash and CC, and rolls a fresh prefix there. The finish stays | +0 prestige. Stops at Legendary. Numbered copies are locked |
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
  | Prefix pills, pool list, shop prices | `formatDeltas`, `modifiersFor`, `reforgeCost`, `gradeUpInfo` |
  | Spec-Class preview | `applyPartModifier` |

- A spin is decided and saved before its animation starts. Skipping it or closing the page changes nothing.
- The reel shows `drop.tape` and stops on card 44. The slot shows `drop.reels` and stops on row 20.
- The core gets the catalog with the ten shop categories from `core/catalog-order.js` as `category`. A test confirms this changes no drop.
- Icons are drawn in code on a 24×24 grid: one per part type and one per swap engine. The finish colors them.
- The lab is kept in this browser under `cinder.rarity.v1`. A damaged save starts a fresh lab. If storage is blocked, the page still runs.
- **Save version 2** adds cash, prefixes, reforge counts and shop totals. The storage key did not change, so a version 1 lab is found, moved forward and saved again. It keeps its items, serials, discoveries, history and pity, and gets $10,000. Its items had plain catalog ratings, so each becomes Stock-Spec. A reforge then rolls from the item's own rarity.
- Only a prefix's id is read from a save. Its name and numbers come from the core, so editing them does nothing. An id the item cannot roll counts as damage.

## Open design choices

- **Crate price.** Spins are free here because `D-P10` is open. Until crates cost something, a respin token saves nothing.
- **Craft ratio.** The brief says 4:1. The core charges 4.0 for Common and Uncommon, 3.8 for Rare, 3.7 for Epic, 3.5 for Legendary and 3.4 for Mythic. The page shows the core's numbers.
- **Sell-out rule.** By default a sold-out edition does not close its tier, since ordinary finishes still drop. The odds move only with Numbered copies only turned on, so Simulate Sell-Out turns it on.
- **Junkyard Crate.** Its 70% Common share always lands on the one Common engine, Thunder TV8-57.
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
node research/09-rarity/check.cjs --browser   # plus Edge or Chrome at 390x844, 320x720, 844x390 and 1280x900, under a minute
```

`--size N` runs one browser size, and `--part drops` or `--part shop` runs half of it. `SHOTS=<folder>` saves screenshots. `BROWSER_PATH` picks another browser.
