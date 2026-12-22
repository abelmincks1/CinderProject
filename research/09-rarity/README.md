# Drop Lab: crate reel, slot machine and collector prestige

`CINDER-09-rarity.html` is one offline file. Open it from disk on a phone or a computer. It loads nothing from the network.

It is a research bench for Branch 09. No game code, saved build or shared module changes. Rarity and finishes are cosmetic: every stat multiplier is 1.00×.

## Use

1. **Drop Machine**: pick one of six crates, then Spin 1× or Spin 5×. Switch between the PCR Crate Reel and the 3-Reel Slot at any time. Both show the same drop. Skip ends an animation at once.
2. **Inventory & Craft**: search, filter, inspect and salvage your drops. Salvage Duplicates keeps one copy per item and finish, plus every numbered edition. Direct Craft makes any item and open finish at a fixed cost.
3. **Odds & Pity**: published odds beside the exact odds of your next spin, the pity rules, edition stock with a simulated sell-out, and a 10,000-spin audit.
4. **Collection**: lifetime prestige, unique discoveries, what you own now, completion by tier, the seed, JSON export and Reset Lab.

| Option | Effect |
|---|---|
| Fast Spins | Shortens the reel to about a second |
| Pity | Off uses fixed odds and holds the counters |
| Auto-Salvage Dupes | Turns repeat drops into Craft Credits (CC). Numbered copies are always kept |
| Category | Limits a parts crate to one shop category. If a tier has none, any category can drop and the card says so |
| Use Respin Token | Shown when you hold one. Spends it on one spin |
| Numbered copies only | Tiers with editions drop only those, and close when they sell out |
| ♪ | Sound. Always off when the page opens |

With reduced motion set on the device, results appear without any reel movement.

## How it works

- `core/rarity.js` (`CinderRarity`) decides every outcome, odd, payout and price. `app.js` has no random numbers and no odds of its own.

  | Page | Core call |
  |---|---|
  | Spin 1×, Spin 5×, respin | `spinBatch` |
  | Pity bars, odds table | `effectiveOdds` |
  | Audit | `runOddsAudit` |
  | Salvage, Salvage Duplicates | `salvageItem`, `salvageDuplicates` |
  | Craft, and which finishes are allowed | `craftItem` |
  | Prestige and totals | `prestigeSummary` |

- A spin is decided and saved before its animation starts. Skipping it or closing the page changes nothing.
- The reel shows `drop.tape` and stops on card 44. The slot shows `drop.reels` and stops on row 20.
- The core gets the catalog with the ten shop categories from `core/catalog-order.js` as `category`. A test confirms this changes no drop.
- Icons are drawn in code on a 24×24 grid: one per part type and one per swap engine. The finish colors them.
- The lab is kept in this browser under `cinder.rarity.v1`. A damaged save starts a fresh lab. If storage is blocked, the page still runs.

## Open design choices

- **Crate price.** Spins are free here because `D-P10` is open. Until crates cost something, a respin token saves nothing.
- **Craft ratio.** The brief says 4:1. The core charges 4.0 for Common and Uncommon, 3.8 for Rare, 3.7 for Epic, 3.5 for Legendary and 3.4 for Mythic. The page shows the core's numbers.
- **Spec and core differ.** `docs/RARITY-09-SPEC.md` lists other odds, pity ramps, prestige, salvage and craft values than `core/rarity.js`. This page follows the core. One of them needs updating.
- **Sell-out rule.** By default a sold-out edition does not close its tier, since ordinary finishes still drop. The odds move only with Numbered copies only turned on, so Simulate Sell-Out turns it on.
- **Junkyard Crate.** Its 70% Common share always lands on the one Common engine, Thunder TV8-57.
- **Spin 5×** plays the reel of the best drop first, which gives it away before the five cards open.
- **Mythic and Legendary overlap.** Prismatic Carbon exists at both tiers, so one discovery fills both completion bars. Prestige still counts it once, at the tier found first.

## Known limits

- Serials are unique within one saved lab only. A real cap needs a server.
- Catalog descriptions are left out, because some mention wear and durability is paused.
- Add 5,000 Test CC is a bench tool, not an economy proposal.
- Phone sizes are tested with touch in desktop Edge, not on a real phone. Sound is tested for errors, not by ear.

## Rebuild and check

```
PYTHONUTF8=0 python3 research/09-rarity/build.py [output.html]
node research/09-rarity/check.cjs             # logic tests
node research/09-rarity/check.cjs --browser   # plus Edge or Chrome at 390x844, 320x720, 844x390 and 1280x900, under a minute
```

`--size N` runs one browser size. `SHOTS=<folder>` saves screenshots. `BROWSER_PATH` picks another browser.
