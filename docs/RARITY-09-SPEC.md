# Branch 09 (`Rarity & progression`) — Canonical Architecture & Economy Specification

**Status:** Canonical design & architecture spec for Branch `09` (`09-01`..`09-06`), pure-JS rarity/RNG/prestige logic (`core/rarity.js`), the owner-approved **Hybrid 1 + 2 Terraria Craftsmanship Prefix + Rarity Band + Machine Shop** layer (`core/modifiers.js`), and the standalone offline Rarity & Drop Machine Lab (`research/09-rarity/CINDER-09-rarity.html`).
**Runtime Stack:** Pure HTML / JS / Node (zero external runtime dependencies; no Godot — `roadmap/project.json:D-P1`).
**Grounding Sources (Verified):** `core/rarity.js`, `game/data/parts_database.json` (295 parts; `rarity_rolls:L3-24`, `rarity_drop_weight:L25-31`, `tier_colors:L19565-19591`), `game/data/engine_swaps.json` (31 engines; `engine_crates.engine_crate_tiers:L99-127`), `game/data/car_database.json` (105 cars; `rating_config:L3-15`, `car_economy:L3843-3854`), `roadmap/project.json` (Branch `09:L429-488`, `D-P3:L737-746`, `D-P10:L792-798`), `schema/parts.schema.json`, `schema/engines.schema.json`, `schema/cars.schema.json`, `context/CINDER-Export/PRIOR_CONTEXT.md:L12`, `AGENTS.md:L7,L13`.

---

## 1. Locked Foundation Rules (`09-01`, `09-02`)

### 1.1 Feature-to-Module Scope (`roadmap/project.json:429-488`)

| Feature | Title | Phase | Roadmap `depends` | Canonical Responsibility |
|---|---|---|---|---|
| `09-01` | Performance rank decision | `P3` | Feeds `10-01` (`L956-959`); unlocked by `D-P3` (`L737-746`) | Cosmetic-only rank; zero impact on pricing, baseline tier, part eligibility, or engine physics |
| `09-02` | Vehicle and part rarity | `P3` | Depends on `04-03` (`L976-979`); feeds `09-03`, `09-04`, `09-05`, `10-03` | 6-tier cosmetic/availability & prefix-band taxonomy (`Common`..`Mythic`); `rarity.statMult` stays strictly `1.0` (zero hidden multiplier), while rarity gates which bounded Terraria craftsmanship prefix band an item can roll (§5) |
| `09-03` | Limited editions | `P3` | Depends on `09-02` (`L980-983`) | Immutable `editionId`, global `cap`, atomic serials `1..cap`, permanent burn on salvage, provenance persistence (`03-05`) |
| `09-04` | Collector prestige | `P3` | Depends on `09-02` (`L984-987`) | Lifetime unique discovery ledger (`${itemId}::${finishId}`) decoupled from owned inventory count |
| `09-05` | Drops and crates | `P4` | Depends on `09-02` (`L988-991`); gated by `D-P10` (`L792-798`) | Deterministic seeded `mulberry32` virtual-reel RNG, published `100.00%` odds, soft/hard pity, duplicate salvage & direct craft |
| `09-06` | Achievements and mastery | `P3` | Depends on `08-06` (`L992-995`) | One-time non-repeatable claim ledger (`claimedAchievementIds`) granting cosmetic rewards & Craft Credits only |

### 1.2 Four-Axis Separation Rule (`AGENTS.md:L13`, `PRIOR_CONTEXT.md:L12`, `09-01`, `09-02`)

**Owner Decision (`09-02` — Hybrid 1 + 2 Architecture):** CINDER adopts the **Hybrid 1 + 2 Terraria Craftsmanship Prefix + Rarity Band + Machine Shop Reforge & Blueprint Grade-Up** model (grounded in `context/CINDER-Export/PRIOR_CONTEXT.md:L12`). It keeps four concepts strictly separate so hardware progression stays cash-purchasable, rarity carries zero hidden raw multipliers, craftsmanship modifiers are explicit and bounded in real units, and Collector Rank remains pure cosmetic flex:

| Axis | Source Field | Scope | Alters Mechanical Output? | Gate Mechanism |
|---|---|---|---|---|
| **1. Part Quality (`Tier 1–5`)** | `part.tier` (`1..5`), `engine.tier` (`1..5`), `car.factory_tier` (`0..4`) | Base physical hardware specs (`hp_ceiling`, `boost_psi_max`, `grip_mult`, ECU unlocks; durability/wear is PAUSED) | **YES** — primary driver of physical capability in `engine/cinder-engine.js` & `core/suspension.js` | **Always cash-purchasable** (`04-03`); zero level walls |
| **2. Rarity (`Common–Mythic`)** | `rarity` (`common`..`mythic`), `finishId`, `editionId` | Cosmetic finish, collector prestige, serialized runs, and **which craftsmanship prefix tier band the item can roll** (`Mythic` shares `Legendary`'s exact ceiling) | **NO hidden raw multiplier — `rarity.statMult === 1.0` strictly** (matches locked `rarity_rolls: [1, 1]` at `parts_database.json:3-24`); mechanical variance comes only from Axis 3 | Earned drops, Craft Credits, Machine Shop Blueprint Grade-Up (up to `Legendary`), or limited-edition supply |
| **3. Modifier / Prefix (Terraria Layer)** | `item.modifier` / `prefixId` (`core/modifiers.js`) alongside hardware `part.stats`, `part.perks`, `part.curve_bias` | Bounded, real-unit numeric craftsmanship traits & trade-offs shown explicitly on the part card (7 hardware groups, strict `DELTA_BOUNDS`, `<= +6%` max delta; §5) | **YES (bounded & explicit)** — applied only when fitment is `ACTIVE` (`core/fitment.js`) and `ignoreModifiers !== true` | Rolled within item's rarity band; adjustable via Machine Shop `reforgeItem()` / `gradeUpItem()` |
| **4. Collector Rank (`09-04` / `D-P3`)** | `collectorRank` (`09-04`), legacy `car.base_rating` (`09-01`) | Strictly cosmetic flex / prestige badge (`D-P3`: decoupled from `shop_price` and `factory_tier` at `car_database.json:3844,3856`) | **NO — strictly `0 HP`**, `0` torque, `0` grip, `0` matchmaking lock | Lifetime unique discoveries (`09-04`) |

> **Hard Invariants (`09-02` tests):**
> 1. **Zero Hidden Rarity/Finish Multiplier:** For any base part/engine/car `X`, any cosmetic finish or limited edition `F`, and identical craftsmanship prefix `P`, `simulate(X, F, P) === simulate(X, 'factory_cast', P)` bit-for-bit (`rarity.statMult === 1.0`, `finish.statMult === 1.0`).
> 2. **Spec-Class Parity (`ignoreModifiers: true`) & Mythic Anti-P2W Guard:** Stripping prefixes with `ignoreModifiers: true` yields exact `1.00×` factory hardware output (`simulate(X, F, P, { ignoreModifiers: true }) === simulate(X, 'factory_cast', null)`), and `Mythic` never exceeds `Legendary`'s mechanical prefix ceiling (§5.1, §5.5).

### 1.3 Canonical 6-Tier Rarity & Economy Table

Aligned directly to `game/data/parts_database.json:19565-19591` (`tier_colors`) and `art_style.tiers` (`L19563`) for Tiers 1–5, plus Tier 6 (`Mythic`, proposed by `09-02`) styled to CINDER's dark-asphalt and ember-orange UI palette (`11-01`). Every tier pairs color with a **color-independent text tag** and **distinct border pattern** (`11-03`).

| # | Rarity Tier | Code Tag | Hex (`parts_database.json:19565-19591`) | Color Name | Color-Independent Border / Style | Cosmetic Finish Family (`statMult: 1.0`) | Prefix Band Role (§5.1) | 1st-Discovery Prestige | Duplicate Salvage (`CC`) | Direct Craft Cost (`CC`) |
|---:|---|---|---|---|---|---|---|---:|---:|---:|
| **1** | **Common** | `[COM]` | `#8C96A0` | Gunmetal *(T1)* | `1px solid` | Factory Cast / Satin Matte | Negative low rolls, neutral & light cleanup | `10` | `20` | `80` |
| **2** | **Uncommon** | `[UNC]` | `#4CB85A` | Green *(T2)* | `1px dashed` | Satin Matte / Brushed Billet | Clean street tolerances (`+0.5%`..`+2.5%`, no pure negatives) | `25` | `45` | `180` |
| **3** | **Rare** | `[RARE]` | `#3C82DC` | Blue *(T3)* | `2px solid` | Brushed Billet / Anodized Ember | Specialist trade-offs (zero trash rolls) | `60` | `110` | `420` |
| **4** | **Epic** | `[EPIC]` | `#9A5BD8` | Purple *(T4)* | `2px double` | Anodized Ember / Titanium Heat-Blued | Race-machined (`+3.0%`..`+4.5%`, minimal/zero downside) | `140` | `260` | `950` |
| **5** | **Legendary** | `[LEG]` | `#E8A93A` | Gold *(T5)* | `2px beveled + corner ticks` | Titanium Heat-Blued / 24K Founders Gold / Prismatic Carbon | Master blueprinted multi-stat synergy (`<= +6%` cap) | `320` | `600` | `2,100` |
| **6** | **Mythic** | `[MYTH]` | `#FF4D6D` *(implemented)* | Ember-Crimson | `2px notched + ember shimmer` | Prismatic Carbon / Serialized Mythic *(edition-only)* | Shares `Legendary` prefix ceiling (anti-P2W guard) | `750` | `1,400` | `4,800`* |

*\*Synced to `core/rarity.js` (`RARITIES`): craft cost starts at `4.0×` salvage on Common/Uncommon and tapers slightly to `3.43×` on Mythic. Direct Craft applies to all **non-limited** finishes (`"Serialized Mythic"` is `editionOnly: true` and never craftable).*

### 1.4 Catalog Rarity Grounding Audit (All 431 Entries Verified)

Direct inspection of the three canonical JSON catalogs surfaced **three concrete catalog gaps** that `09-rarity` and follow-up data migrations must handle transparently without silent hacks:

| Catalog File | Total | `common` | `uncommon` | `rare` | `epic` | `legendary` | `mythic` | Price Range | Verified Findings |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| `game/data/parts_database.json` | **295** | `49` (`16.6%`) | `56` (`19.0%`) | `72` (`24.4%`) | `66` (`22.4%`) | `52` (`17.6%`) | **`0`** | `$55 – $10,500` | **Finding A (1:1 Tier Lockstep):** 100% of parts couple `tier` directly to `rarity` (`T1:common=49`, `T2:uncommon=56`, `T3:rare=72`, `T4:epic=66`, `T5:legendary=52`). `rarity_rolls` is already locked `[1, 1]` (`L3-24`). `drivetrain` has `0` common parts; `cooling` has `0` uncommon/epic parts. |
| `game/data/engine_swaps.json` | **31** | **`1`** (`3.2%`) | `5` (`16.1%`) | `9` (`29.0%`) | `6` (`19.4%`) | `10` (`32.3%`) | **`0`** | `$4,455 – $50,760` | **Finding B (Junkyard Bottleneck & Mismatch):** Only **1** engine is `common` (`eng_sbc`, *Thunder TV8-57*, T1, `$6,040`), yet `Junkyard Crate` (`L102-108`) gives `common` `70%` odds — meaning `70%` of pulls hit `eng_sbc` unless finishes diversify drops or more common engines are added. Also `eng_godzilla` (*Valiant VV8-73*, T3, `$7,620`) is tagged `uncommon` while all other T3 engines are `rare`. |
| `game/data/car_database.json` | **105** | `3` (`2.9%`) | `29` (`27.6%`) | `37` (`35.2%`) | `22` (`21.0%`) | `14` (`13.3%`) | **`0`** | `$11,000 – $650,000` | **Finding C (Partial Decoupling + Zero Mythic):** Car rarity already overlaps `dealer_tier` (`Street` spans uncommon/rare/epic; `Pro` spans rare/epic/legendary), and `shop_price`/`factory_tier` are already decoupled from PR (`L3844,3856`). Only 3 `common` cars exist (Mk1 GTI, NA Miata, R53 Mini) and **0 `mythic`** entries across all 431 catalog records (`schema/*.schema.json` currently lists 5 rarities). |

> **Design implication for `research/09-rarity/`:** Because all 3 catalogs currently contain `0` base `mythic` items, the Mythic tier in `street_crate`, `pro_crate`, and `vault_crate` is populated by **Mythic Cosmetic Finishes** (`statMult: 1.0`, applicable to any catalog part/car) and **Serialized Mythic Limited Editions (`09-03`)** — pre-rolling from the `Legendary` craftsmanship prefix ceiling (§5.1) — while `engine_crate_tiers` keep `0.00%` Mythic verbatim until owner sign-off (§7).

---

## 2. Slot-Machine Virtual-Reel RNG, Published Odds & Pity Math (`09-05`)

### 2.1 Published Odds Table — All 6 Drop Machines (`REEL_STOPS = 1000`, `100.00%`)

Synced to `core/rarity.js` (`MACHINES`). Every published weight is a whole number of thousandths (`REEL_STOPS = 1000`), so the virtual reel states the published odds exactly without rounding drift (`09-05` test).

- **Part & Cosmetic Finish Crates (3 machines, `pityEnabled: true`):** Weighted around `parts_database.json:25-31` (`rarity_drop_weight: {common:60, uncommon:25, rare:10, epic:4, legendary:1}`) with `pro_crate` and `vault_crate` mirroring the `Uncommon+` and `Rare+` tier floors of `engine_crate_tiers`.
- **Engine Swap Crates (3 machines, `pityEnabled: false`):** Match `game/data/engine_swaps.json:100-125` (`engine_crate_tiers`) **verbatim**. Every engine remains directly purchasable for list cash (`engine_swaps.json:126`).

| Machine ID | Display Name | Pool Source | `Common` | `Uncommon` | `Rare` | `Epic` | `Legendary` | `Mythic` | Exact Sum (`stops` / `%`) | Base `E[CC]` (if dupe) |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `street_crate` | Street Crate | 295 Parts + Finishes + Editions | `58.0%` *(580)* | `27.0%` *(270)* | `10.5%` *(105)* | `3.5%` *(35)* | `0.9%` *(9)* | `0.1%` *(1)* | `1000` / **`100.00%`** | `51.20 CC` |
| `pro_crate` | Pro Crate | 295 Parts + Finishes + Editions | `0.0%` *(0)* | `42.0%` *(420)* | `35.0%` *(350)* | `16.0%` *(160)* | `6.2%` *(62)* | `0.8%` *(8)* | `1000` / **`100.00%`** | `147.40 CC` |
| `vault_crate` | Vault Crate | 295 Parts + Finishes + Editions | `0.0%` *(0)* | `0.0%` *(0)* | `44.0%` *(440)* | `36.0%` *(360)* | `16.5%` *(165)* | `3.5%` *(35)* | `1000` / **`100.00%`** | `290.00 CC` |
| `junkyard_engine` | Junkyard Crate *(verbatim)* | 31 Swap Engines (`L102-108`) | `70.0%` *(700)* | `25.0%` *(250)* | `5.0%` *(50)* | `0.0%` *(0)* | `0.0%` *(0)* | `0.0%` *(0)* | `1000` / **`100.00%`** | `30.75 CC` |
| `builder_engine` | Builder Crate *(verbatim)* | 31 Swap Engines (`L110-116`) | `0.0%` *(0)* | `45.0%` *(450)* | `40.0%` *(400)* | `15.0%` *(150)* | `0.0%` *(0)* | `0.0%` *(0)* | `1000` / **`100.00%`** | `103.25 CC` |
| `legend_engine` | Legend Crate *(verbatim)* | 31 Swap Engines (`L118-124`) | `0.0%` *(0)* | `0.0%` *(0)* | `45.0%` *(450)* | `40.0%` *(400)* | `15.0%` *(150)* | `0.0%` *(0)* | `1000` / **`100.00%`** | `243.50 CC` |

### 2.2 Exact Proportional Re-Normalization (Empty / Exhausted Tier Rule)

Before applying pity or rolling the virtual reel, `tiersOf()` evaluates each tier's availability. Ordinary non-edition finishes keep a tier open after its numbered edition sells out unless `requireEdition: true` is active (`Simulate Sell-Out` toggles `requireEdition` in `research/09-rarity/` so testers can observe a sold-out tier drop to `0.00%` and redistribute proportionally to `100.00%`):

$$\tilde{w}_r = w_r \cdot a_r, \qquad W = \sum_{j \in \mathcal{R}} \tilde{w}_j, \qquad p_r^{(0)} = \frac{\tilde{w}_r}{W} \quad (\text{for } W > 0)$$

- **Zero-pool guard ($W = 0$):** If every eligible tier in a machine is empty or sold out, `core/rarity.js` throws `MACHINE_EMPTY` (`canSpin: false`), never substituting lower-tier filler or charging the player.
- **Worked example (`vault_crate` with `requireEdition: true` and Mythic editions sold out, $a_{\text{mythic}} = 0$):**
  - Active mass $W = 440 + 360 + 165 = 965\text{ stops}$.
  - Effective base odds become: `Rare = 440/965 = 45.60%`, `Epic = 360/965 = 37.31%`, `Legendary = 165/965 = 17.10%`, `Mythic = 0.00%` (`Sum = 100.00%`).
  - The `Odds & Pity` tab displays both `Published Base Odds` and `Effective Odds` alongside an exhausted-tier notice.

### 2.3 Soft & Hard Pity Math (`PITY_RULES` in `core/rarity.js`)

Pity counters (`sinceRare`, `sinceEpic`, `sinceLegendary`) hold **consecutive dry spins so far** and are **shared across the 3 parts crates** (`pityEnabled: true`). Engine crates and `pity: false` spins neither build nor spend pity:

| Pity Track | Target Tail Set $T$ | Counter | `softFrom` *(spin)* | `softStep` | `hardAt` *(spin)* | Counter Reset Rule |
|---|---|---|---:|---:|---:|---|
| **Rare+ Pity** | `{rare, epic, legendary, mythic}` | `sinceRare` | `3` *(spin 4)* | `+20.0 pp` (`0.20`) | `4` *(spin 5)* | Resets `sinceRare = 0` on any `Rare+` pull |
| **Epic+ Pity** | `{epic, legendary, mythic}` | `sinceEpic` | `7` *(spin 8)* | `+8.0 pp` (`0.08`) | `11` *(spin 12)* | Resets `sinceEpic = 0` & `sinceRare = 0` on any `Epic+` pull |
| **Legendary+ Pity** | `{legendary, mythic}` | `sinceLegendary` | `24` *(spin 25)* | `+2.5 pp` (`0.025`) | `39` *(spin 40)* | Resets all three on `Legendary` or `Mythic` |

**Additive-Step Redistribution Formula & Precedence (`oddsFor`):**
1. Evaluate pity tracks in **ascending order**: `rare` → `epic` → `legendary`, so raising a higher tier never lowers the chance of meeting a lower guarantee.
2. A track applies iff `since >= softFrom`, the tail mass $M_T > 0$, and the non-tail mass $1 - M_T > 0$ (`vault_crate` and `legend_engine` already have $M_R = 1.0$; `junkyard_engine` has `pityEnabled: false`).
3. Compute boosted tail mass and re-normalize:
   $$M'_T = \begin{cases} 1.0 & \text{if } \text{since} \ge \text{hardAt} \\ \min\!\bigl(1.0,\; M_T + \text{softStep} \cdot (\text{since} - \text{softFrom} + 1)\bigr) & \text{otherwise} \end{cases}$$
   $$p_r = \begin{cases} p_r^{(0)} \cdot \dfrac{M'_T}{M_T} & r \in T \\[8pt] p_r^{(0)} \cdot \dfrac{1 - M'_T}{1 - M_T} & r \notin T \end{cases}$$
4. **Long-run impact disclosure:** With pity enabled, `street_crate` long-run Legendary frequency rises from `0.9%` published base to ~`4.1%` effective average, so the UI always displays `effectiveOdds()` alongside `baseOdds`, and `runOddsAudit()` reports both `expected` and `published`.

**Verified Worked Pity Snapshots (`street_crate`, base `58.00 / 27.00 / 10.50 / 3.50 / 0.90 / 0.10`):**

| Counter State (`sinceR, sinceE, sinceL`) | Active Track | `Common` | `Uncommon` | `Rare` | `Epic` | `Legendary` | `Mythic` | Sum |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Base `(0, 0, 0)` | None | `58.00%` | `27.00%` | `10.50%` | `3.50%` | `0.90%` | `0.10%` | `100.00%` |
| Rare+ Soft — Spin 4 `(3, 3, 3)` | `Rare+` (`+20 pp` → `35%`) | `44.35%` | `20.65%` | `24.50%` | `8.17%` | `2.10%` | `0.23%` | `100.00%` |
| Rare+ Hard — Spin 5 `(4, 4, 4)` | `Rare+` (`100%`) | `0.00%` | `0.00%` | `70.00%` | `23.33%` | `6.00%` | `0.67%` | `100.00%` |
| Epic+ Soft — Spin 8 `(0, 7, 7)` | `Epic+` (`+8 pp` → `12.5%`) | `53.14%` | `24.74%` | `9.62%` | `9.72%` | `2.50%` | `0.28%` | `100.00%` |
| Epic+ Hard — Spin 12 `(0, 11, 11)` | `Epic+` (`100%`) | `0.00%` | `0.00%` | `0.00%` | `77.78%` | `20.00%` | `2.22%` | `100.00%` |
| Leg+ Soft — Spin 25 `(0, 0, 24)` | `Leg+` (`+2.5 pp` → `3.5%`) | `56.54%` | `26.32%` | `10.23%` | `3.41%` | `3.15%` | `0.35%` | `100.00%` |
| Leg+ Hard — Spin 40 `(0, 0, 39)` | `Leg+` (`100%`) | `0.00%` | `0.00%` | `0.00%` | `0.00%` | `90.00%` | `10.00%` | `100.00%` |

### 2.4 Single Seeded `mulberry32` Roll Driving BOTH Visual Modes

Every spin uses a deterministic 32-bit `mulberry32(seed)` PRNG so QA suites, replay inspection, and both presentation views resolve to the **exact same outcome**. Presentation layers **never** mutate RNG outcome or skip pity updates.

```js
// Canonical 32-bit deterministic PRNG (pure JS, zero external deps)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

**Implemented Per-Spin Draw Separation (`core/rarity.js`):**

Outcome resolution consumes **exactly 5 deterministic `mulberry32` draws (`u[0..4]`)** before any visuals are built; tape and reel neighbor strips use a **forked generator**, so drawing or skipping animations never changes an outcome, pity counter, or serial:

| Draw # | Variable | Purpose |
|---:|---|---|
| 1 | `u[0]` | **Rarity Tier Roll** against `effectiveOdds().odds` |
| 2 | `u[1]` | **Edition Roll** against `EDITION_CHANCE` (`0.10` Common–Legendary, `1.0` Mythic when an edition is open) |
| 3 | `u[2]` | **Catalog Item / Edition Pick** uniformly from the eligible pool |
| 4 | `u[3]` | **Cosmetic Finish Pick** uniformly from open finishes valid for that tier (`statMult: 1`) |
| 5 | `u[4]` | **Reel-1 Category Badge Tier** for the 3-reel slot display |

**Dual-View Parity Contract:**
1. **56-Slot PCR Horizontal Crate Tape (`TAPE_LENGTH = 56`, `WINNER_INDEX = 44`):**
   - Array length = **`56`** with the exact rolled drop at index **`44`**.
   - Neighbor slots are fresh honest draws from the machine's valid `virtualReel` weights (`reelWeights`) with no inflated near-misses and no unattainable tiers.
2. **3-Reel Vertical Slot Display (`STRIP_LENGTH = 24`, `STRIP_STOP_INDEX = 20`):**
   - Displays the exact same outcome across three `tier`-tagged stops: Reel 1 (Category badge), Reel 2 (Rolled rarity), Reel 3 (Finish `homeRarity`).
   - **Honest 3-Match Jackpot Bonus (Cosmetic / Economic Only — Zero Stat Boosts):** When all three reel tiers match (`JACKPOTS` in `core/rarity.js`, ~`17–28%` depending on machine): `Common +5 CC`, `Uncommon +15 CC`, `Rare 1 Free Respin Token`, `Epic +150 CC`, `Legendary +500 CC`, `Mythic +1,500 CC`.
   - **Honest Reel-3 Tease:** Triggers strictly when the first two reels naturally match (`reels.tease === true`); zero fake near-miss weighting.

---

## 3. Serialized Limited Editions (`09-03`) & Anti-Farm Collector Prestige (`09-04`)

### 3.1 Serialized Limited Edition Schema & Default Prototype Editions (`09-03`)

Every Limited Edition represents a numbered cosmetic/collector run sharing **identical base hardware specs (`statMult: 1.0`)** with its base catalog item. Under Hybrid 1 + 2 (§5), `Mythic` editions pre-roll from the `Legendary` craftsmanship prefix band (zero Mythic-exclusive power) and are locked from `gradeUpItem()` (`EDITION_LOCKED`) so edition supply and provenance remain immutable. `core/rarity.js` (`defaultEditions()`) ships four catalog-grounded prototype runs (`EDITION_CHANCE`: `0.10` for Common–Legendary, `1.0` for Mythic):

| `editionId` | Name | Kind / Base Item | Rarity / Finish | Cap |
|---|---|---|---|---:|
| `ed_colossus_ember` | Colossus Ember Series | `parts` · `turbo_kt_94_colossus` | `mythic` · `serialized_mythic` | `25` |
| `ed_apex_pro_signature` | Apex-Pro Signature Series | `parts` · `ecu_pro_mod_multi_map_ecu` | `mythic` · `serialized_mythic` | `50` |
| `ed_founders_block` | Founders Billet Block | `parts` · `internals_billet_race_block` | `legendary` · `founders_gold_24k` | `100` |
| `ed_founders_v10` | Founders V10 | `engines` · `eng_f1_v10` | `legendary` · `founders_gold_24k` | `50` |

Representative record shape (extended with Phase 4 timestamps when promoted to `game/`):

```json
{
  "editionId": "ed_cinder_launch_supra_a80_ember",
  "baseItemId": "toyota_supra_turbo_a80_1993",
  "itemType": "car",
  "rarity": "mythic",
  "finishId": "finish_cinder_ember_prismatic",
  "displayName": "Kaze Apex-93 · Founder Ember Edition",
  "cap": 100,
  "mintedCount": 0,
  "burnedSerials": [],
  "releaseAt": "2027-01-01T00:00:00Z",
  "retireAt": "2027-03-31T23:59:59Z",
  "serialPolicy": "sequential",
  "statMult": 1.0
}
```

**Atomic Serial Allocation Invariants (Zero Duplicates, Zero Overruns):**
1. **Strict Bounds:** Every issued serial satisfies `1 <= serialNumber <= edition.cap` and is formatted as `#001/100` (zero-padded to `String(cap).length`).
2. **Atomic Mint Contract:**
   - *Offline Research Sandbox (`research/09-rarity/`):* Synchronous atomic check-and-allocate inside `EditionLedger.mint(editionId)`:
     ```js
     if (now < releaseAt || now > retireAt) throw new Error('EDITION_INACTIVE');
     if (ed.mintedCount >= ed.cap) throw new Error('EDITION_EXHAUSTED');
     const serial = ++ed.mintedCount; // monotonic; never decremented
     if (ed.issuedSet.has(serial)) throw new Error('DUPLICATE_SERIAL_INVARIANT');
     ed.issuedSet.add(serial);
     ```
   - *Phase 4 Authoritative Server (`10-03`/`10-06`):* Enforced by a database transaction with `UNIQUE(edition_id, serial_number)`, `CHECK(serial_number BETWEEN 1 AND cap)`, and `SELECT ... FOR UPDATE` row locking on the edition counter.
3. **Permanent Burn on Salvage (No Serial Reuse):** Salvaging or deleting `#042/100` pushes `42` into `burnedSerials` and grants `1.5×` tier Craft Credits (`2,250 CC` for Mythic, `900 CC` for Legendary). `mintedCount` **never decrements** — serial `#042/100` is permanently retired so supply can never exceed `cap`.
4. **Exhausted-Pool Transparency:** The moment `mintedCount === cap`, `remaining === 0` flips the edition's availability `a = 0`, triggers §2.2 proportional re-normalization, stamps `[SOLD OUT · 100/100 MINTED]` across `Odds & Pity` and `Collection`, and disables edition-only machines.
5. **Provenance Persistence (`03-05`):** Repainting, swapping engines, or changing hardware on a serialized vehicle/part never clears `editionId`, `serialNumber`, `mintedAt`, or `originalFinish`.

### 3.2 Anti-Farm Collector Prestige (`09-04`) & One-Time Achievements (`09-06`)

To satisfy `09-04` (*"Trading and duplicate purchases cannot farm points"*) while still giving collectors satisfying garage tracking, CINDER maintains **two strictly separated counters**:

| Metric | Key / Formula | Drives Collector Rank? | Mutated When Selling / Salvaging? |
|---|---|---:|---:|
| **`lifetimePrestige`** *(Authoritative Rank Score)* | Sum of `prestigePoints[rarity]` over deduplicated `discoveredKeys` (`Set<"${itemId}::${finishId}">`) + one-time `+25%` first-edition bonus (`discoveredEditionIds`) + one-time `claimedSetIds` bonuses | **YES** (Cosmetic Collector Rank only — `0 HP`) | **NO** (monotonic lifetime record; prevents sell→rebuy farming) |
| **`ownedCollectionCount`** *(Informational Vault)* | Count of distinct `"${itemId}::${finishId}"` entries currently held in inventory (`ownedUnique / catalogTotal`) + live count of held serialized editions | **NO** (informational vault showcase only) | **YES** (reflects current garage/inventory accurately) |

**Composite Discovery Key:**
$$\text{discoveryKey} = \texttt{"\$\{itemId\}::\$\{finishId\}"}$$
- First time `discoveryKey` is added to `discoveredKeys`: `lifetimePrestige += TIER_PRESTIGE[rarity]` (plus `Math.round(TIER_PRESTIGE[rarity] * 0.25)` once if `editionId && !discoveredEditionIds.has(editionId)`).
- Every subsequent pull, purchase, trade, or second serial of the same `${itemId}::${finishId}`: **`+0` Prestige**.

**Collector Rank Cosmetic Ladder (Zero Mechanical Perks):**

| Collector Rank | Title | Required `lifetimePrestige` | Cosmetic Unlock Only |
|---:|---|---:|---|
| `1` | Garage Regular | `0` | Default Asphalt Nameplate |
| `2` | Parts Hunter | `250` | Gunmetal Wrench Crest |
| `3` | Street Archivist | `1,000` | Anodized Blue Profile Trim |
| `4` | Dyno Curator | `3,000` | Forged Carbon Garage Banner |
| `5` | Paddock Historian | `7,500` | Gold-Leaf Collector Plate |
| `6` | Cinder Apex Collector | `15,000` | Ember Crimson Animated Emblem |

**Formal Anti-Farm Proof (4 Exploit Vectors Blocked):**
1. **Duplicate Crate Spam:** Pulling `turbo_kt_45_big_single::finish_billet` 20× adds `discoveredKeys` once on pull #1 → `+0` prestige on pulls #2–#20 (converts cleanly to Craft Credits instead).
2. **Buy–Sell–Rebuy Loop:** Selling an item decrements `ownedCollectionCount` only; `discoveredKeys` retains the key permanently, so re-buying yields `+0` prestige.
3. **Serial Hoarding:** Acquiring `#001/100`, `#002/100`, and `#003/100` of the same `editionId` registers `editionId` in `discoveredEditionIds` once → `+0` prestige for extra serials.
4. **Two-Account Trade Ping-Pong (Phase 4 `10-03`):** Each account's `discoveredKeys` can credit a key at most once per account lifetime; moreover, `claimedSetIds` and `claimedAchievementIds` (`09-06`) are immutable append-only claim sets so no set or achievement can ever be re-claimed.

---

## 4. Duplicate Salvage & Direct Crafting Loop (Zero Hard RNG Wall)

CINDER's collectible economy must feel generous and player-respecting — **never a hard RNG lock**:

1. **Ordinary Hardware Stays Cash-Purchasable (`04-03`, `engine_swaps.json:126`):** All 295 catalog parts, 31 swap engines, and 105 cars remain directly purchasable with in-game race cash in the Store / Dealership (`sell_back_pct: 70%`). Crates never hold exclusive horsepower or mandatory upgrades.
2. **Direct Craft Guarantee (Zero Hard RNG Wall):** Every non-limited item and cosmetic finish across all 6 tiers is directly craftable at any time using **Craft Credits (`CC`)** at the published `core/rarity.js` costs in §1.3 (`80 / 180 / 420 / 950 / 2,100 / 4,800 CC`). `"Serialized Mythic"` is `editionOnly: true` and rejected by `craftItem()`.
3. **Clean Duplicate Handling:**
   - **Auto-Salvage Option:** When `autoSalvageDuplicates` is enabled, duplicate non-serialized pulls convert immediately into their tier Salvage `CC` (`20 / 45 / 110 / 260 / 600 / 1,400 CC`); numbered editions are never auto-salvaged.
   - **Manual Duplicate Salvage:** `salvageDuplicates()` keeps one copy of every `(itemId, finishId)` pair and preserves all serialized editions, paying tier `CC` for excess copies.
   - **Craft Credit Progression Pace (Verified from §2.1 `E[CC]`):**
     - `street_crate` (`51.20 CC/dupe` base, higher with pity & 3-reel jackpots): ~`8` dupes crafts any targeted `Rare` (`420 CC`), ~`19` crafts any targeted `Epic` (`950 CC`).
     - `pro_crate` (`147.40 CC/dupe`): ~`6–7` dupes crafts any targeted `Epic`, ~`14` crafts any targeted `Legendary` (`2,100 CC`).
     - `vault_crate` (`290.00 CC/dupe`): ~`7–8` dupes crafts any targeted `Legendary`, ~`17` crafts any targeted non-limited `Mythic` finish (`4,800 CC`).
   - **Junkyard Engine Crate Mitigation (Addresses Catalog Finding B):** Because `eng_sbc` drops on `70%` of `junkyard_engine` spins, every duplicate `eng_sbc` awards `20 CC` (and if rolled with an Uncommon/Rare finish variant in cosmetic mode, awards finish discovery prestige once + higher salvage `CC`).

---

## 5. Terraria Craftsmanship Prefixes & Machine Shop (Hybrid 1 + 2)

Adopted by owner decision (`09-02`, grounded in `context/CINDER-Export/PRIOR_CONTEXT.md:L12`), the **Hybrid 1 + 2** layer gives parts and engines tangible workshop character without breaking CINDER's four-axis separation:

- **Hybrid 1 (Terraria Craftsmanship Prefixes):** Every rolled or crafted hardware instance receives a named craftsmanship prefix displaying explicit, real-unit numeric deltas and trade-offs directly on the part card (`rarity.statMult` itself stays `1.0` — zero hidden multipliers).
- **Hybrid 2 (Rarity Prefix Bands + Machine Shop):** Item rarity determines which prefix band the item can roll from (`Common`..`Legendary`, with `Mythic` sharing `Legendary`'s exact ceiling), while the **Machine Shop** lets any player re-roll prefixes (`reforgeItem`) or blueprint-upgrade non-serialized items up to `Legendary` (`gradeUpItem`) using in-game cash and Craft Credits.

### 5.1 Six Rarity Prefix Bands (Anti-P2W Ceiling Guard)

| Rarity Band | Craftsmanship Profile | Roll Range & Downside Policy | Representative Prefixes |
|---|---|---|---|
| **`Common`** | Factory foundry variance (Terraria-style low rolls alongside stock & quick cleanup) | Includes **negative low rolls** (`-3%` to `-1.5%` primary / `+3%` to `+6%` weight), **neutral** (`0%`), and **light cleanup** (`+1%`) | *Rough-Cast*, *Heavy-Wall*, *Sloppy-Fit* (negative); *Stock-Spec* (`0%`); *Deburred* (`+1%`) |
| **`Uncommon`** | Clean street tolerances | **`+0.5%` to `+2.5%`**, **zero pure-negative rolls** | Clean street-honed / balanced tolerance rolls |
| **`Rare`** | Specialist trade-offs (build-shaping choices) | **No trash rolls** — targeted upside paired with an authentic, readable mechanical trade-off | *Quick-Spool*, *Port-Matched*, *Featherweight*, *Thermal-Wrap*, *Snap-Shift*, *Soft-Bite* |
| **`Epic`** | Race-machined workshop hardware | **`+3.0%` to `+4.5%`** focused buffs with minimal or zero downside | CNC-ported, race-balanced, cryogenic/heat-treated rolls |
| **`Legendary`** | Master blueprinted multi-stat synergy | Multi-stat synergy strictly capped at **`<= +6%` max mechanical delta** (always within `DELTA_BOUNDS`) | Master-blueprinted multi-axis rolls (`<= +6%` primary ceiling) |
| **`Mythic`** | **Anti-P2W Ceiling Parity** — identical mechanical ceiling to `Legendary` | Pre-rolls a top **`Legendary`-band prefix** alongside exclusive cosmetic finishes & serialized runs; **zero Mythic-exclusive mechanical stats** | Top `Legendary`-band prefixes + Prismatic / Serialized Mythic finish |

### 5.2 Seven Hardware Groups

Every catalog part and swap engine maps deterministically to one of **7 hardware groups** so prefixes only roll physically meaningful, real-unit traits (e.g., tires never roll `spoolPct`, ECUs never roll `gripPct`):

| # | Hardware Group | Mapped Catalog Subcategories (`GROUPS` in `core/modifiers.js`) | Primary Real-Unit Delta Axes |
|---:|---|---|---|
| **1** | `induction` | `air_filter`, `air_intake`, `throttle_body`, `intake_manifold`, `single_turbo`, `multi_turbo`, `supercharger_kit`, `wastegate`, `boost_controller`, `blow_off_valve`, `blower_pulley`, `crank_pulley`, `drive_ratio_gears` | `flowPct`, `spoolPct`, `boostCapPct`, `heatPct`, `shiftMsPct`, `weightPct` |
| **2** | `exhaust` | `header`, `turbo_manifold`, `downpipe`, `exhaust_system`, `muffler` | `flowPct`, `spoolPct`, `heatPct`, `weightPct` |
| **3** | `engine` | `camshaft`, `cylinder_head`, `pistons`, `connecting_rods`, `crankshaft`, `block_upgrade`, `apex_seals`, `rotary_port_apex`, `rotary_housing`, `rotary_shaft`, plus swap engines | `flowPct`, `boostCapPct`, `heatPct`, `weightPct`, `revDeltaRpm` |
| **4** | `fuel_cooling` | `fuel_pump`, `injectors`, `fuel_type_kit`, `methanol_system`, `radiator`, `intercooler`, `nitrous_system`, `nitrous_support` | `fuelFlowPct`, `coolingPct`, `heatPct`, `nitrousPct`, `weightPct` |
| **5** | `electronics` | `ecu`, `ignition`, `nitrous_controller` | `flowPct`, `boostCapPct`, `spoolPct`, `revDeltaRpm`, `shiftMsPct` |
| **6** | `drivetrain` | `clutch`, `flywheel`, `transmission`, `final_drive`, `differential`, `axles_driveshaft` | `shiftMsPct`, `weightPct`, `stiffnessPct` |
| **7** | `chassis_grip` | `suspension`, `weight_reduction`, `tire`, `wheel` | `gripPct`, `stiffnessPct`, `weightPct`, `heatPct` |

### 5.3 Exact `DELTA_BOUNDS` (Verbatim) & Durability Exclusion

Every prefix definition and modifier aggregator in `core/modifiers.js` is strictly validated against the following canonical bounds. No prefix—at any rarity, including `Legendary` and `Mythic`—may exceed `DELTA_BOUNDS`:

```js
const DELTA_BOUNDS = {
  flowPct:      [-3,   +5.5], // % airflow / VE / CFM delta
  spoolPct:     [-3,   +6  ], // % turbo / induction spool response delta
  boostCapPct:  [-2.5, +5  ], // % safe boost-pressure ceiling delta
  fuelFlowPct:  [-3,   +5.5], // % injector / pump fuel-flow headroom delta
  coolingPct:   [-3,   +6  ], // % heat-rejection / cooling capacity delta
  heatPct:      [-18,  +4  ], // % heat generation / soak delta (negative = cooler)
  weightPct:    [-12,  +6  ], // % component mass delta (negative = lighter)
  shiftMsPct:   [-8,   +4  ], // % shift-duration delta (negative = faster)
  gripPct:      [-2,   +4  ], // % tire / chassis traction delta
  stiffnessPct: [-4,   +6  ], // % chassis / spring / drivetrain stiffness delta
  nitrousPct:   [-2.5, +5  ], // % nitrous shot delivery efficiency delta
  revDeltaRpm:  [-100, +250]  // flat RPM redline / valvetrain stability delta
};
```

> **Explicit Exclusion — Durability / Wear (`PAUSED`):** Durability, wear rate, and part-degradation deltas are **strictly excluded** from `DELTA_BOUNDS` and all prefix tables while wear remains diagnostic-only / PAUSED (`AGENTS.md:L7`).

### 5.4 Machine Shop: Reforge Prefix (`reforgeItem`) & Blueprint Grade-Up (`gradeUpItem`)

The Machine Shop turns low rolls (such as `Common` *Rough-Cast* or *Heavy-Wall*) into an engaging, deterministic tuning sink while preventing prestige exploits and Mythic inflation.

#### A. Reforge Prefix (`reforgeItem`)
- **Behavior:** Re-rolls an owned item's craftsmanship prefix strictly within its **current rarity band** (`Mythic` re-rolls within the `Legendary` prefix band ceiling).
- **Non-Repeat Guarantee:** Never repeats the item's existing `prefixId` whenever the eligible pool for `(hardwareGroup, band)` has `pool.length > 1`.
- **Cash Cost Formula:**
  $$\text{cashCost} = \max\!\left(\text{floor}[r],\; \operatorname{round}\!\left(\frac{\text{price} \cdot \text{mult}[r]}{10}\right) \cdot 10\right)$$
- **Optional Craft Credit (`CC`) Cost Formula:**
  $$\text{ccCost} = \max\!\left(15,\; \operatorname{round}(\text{salvageCredits}[r] \cdot 0.5)\right)$$
- **Prestige & Provenance:** Grants **`+0` prestige**. Preserves `finishId`, `editionId`, and `serialNumber`.

| Rarity Band (`r`) | `mult[r]` | `floor[r]` (Cash) | `salvageCredits[r]` (`core/rarity.js`) | Optional `CC` Cost (`max(15, round(salvage * 0.5))`) | Prestige Delta |
|---|---:|---:|---:|---:|---:|
| `common` | `0.08` | `$120` | `20 CC` | `15 CC` | `+0` |
| `uncommon` | `0.10` | `$200` | `45 CC` | `23 CC` | `+0` |
| `rare` | `0.14` | `$350` | `110 CC` | `55 CC` | `+0` |
| `epic` | `0.18` | `$600` | `260 CC` | `130 CC` | `+0` |
| `legendary` | `0.22` | `$1,000` | `600 CC` | `300 CC` | `+0` |
| `mythic` | `0.22` | `$1,000` | `1,400 CC` | `700 CC` | `+0` |

#### B. Blueprint Grade-Up (`gradeUpItem`)
- **Behavior:** Upgrades a **non-serialized** item exactly one rarity band upward and rolls a fresh prefix from the target band.
- **Exact Cost Ladder:**

| Upgrade Step | Cash Cost | Craft Credit Cost | Result Prefix Band | Prestige Delta |
|---|---:|---:|---|---:|
| `Common → Uncommon` | `$500` | `60 CC` | `Uncommon` (zero pure-negative rolls) | `+0` *(no prestige farm)* |
| `Uncommon → Rare` | `$1,200` | `160 CC` | `Rare` (specialist trade-offs) | `+0` *(no prestige farm)* |
| `Rare → Epic` | `$2,800` | `400 CC` | `Epic` (race-machined) | `+0` *(no prestige farm)* |
| `Epic → Legendary` | `$6,000` | `900 CC` | `Legendary` (master blueprinted `<= +6%` cap) | `+0` *(no prestige farm)* |

- **Hard Guards (Enforced by `gradeUpItem`):**
  1. **`MAX_GRADE`:** Never mints `Mythic`. Calling `gradeUpItem()` on a `Legendary` or `Mythic` item fails with `code: 'MAX_GRADE'` (`Legendary` already reaches the full mechanical prefix ceiling).
  2. **`EDITION_LOCKED`:** Never mutates serialized limited editions (`item.edition != null`). Calling `gradeUpItem()` on a serialized item fails with `code: 'EDITION_LOCKED'`, preserving cap integrity and provenance (`09-03`).
  3. **Anti-Prestige-Farm Guard:** `gradeUpItem()` grants **`+0` Collector Prestige** and never re-credits `discoveredIds` / `discoveredRarity`, blocking buy-common → grade-up prestige farming loops (`09-04`).

### 5.5 Spec-Class Parity Rule (`ignoreModifiers: true`)

Any competitive race format, tournament bracket, spec-class event, or factory dyno baseline check can pass **`ignoreModifiers: true`** into the modifier/physics bridge (`core/modifiers.js`):
- Cleanly strips all craftsmanship prefix deltas back to exact **`1.00×` factory hardware specs** (`0` RPM offset, `0%` delta on every `DELTA_BOUNDS` axis).
- Non-destructive: the player's saved part instance retains its prefix, finish, and provenance for open street/drag progression.
- Guarantees competitive skill/tuning parity while letting RPG builds enjoy Machine Shop craftsmanship.

---

## 6. Visual & Mobile UX Blueprint for `research/09-rarity/CINDER-09-rarity.html`

### 6.1 Implemented Module Architecture (`core/rarity.js`, `core/modifiers.js` & `research/09-rarity/`)

Following `AGENTS.md` (*"Do not silently promote candidates into game code"*) and the proven pattern of `research/07-tuning/` and `research/08-unified-strip/`:

- **`core/rarity.js` + `core/test-rarity.cjs`:** Pure-JS UMD/CJS module (zero DOM, zero file I/O, deterministic `mulberry32`). Exports:
  - Tables: `RARITY_ORDER`, `RARITIES`, `FINISHES`, `MACHINES`, `PITY_RULES`, `EDITION_CHANCE`, `JACKPOTS`, `TAPE_LENGTH`, `WINNER_INDEX`
  - State & Odds: `defaultEditions()`, `initialState(seed, opts)`, `effectiveOdds(machineId, state, editions?, opts?)`
  - Spins, Inventory, Machine Shop & Audit: `spin(catalog, machineId, state, opts)`, `spinBatch(catalog, machineId, state, count, opts)`, `salvageItem(state, instanceId)`, `salvageDuplicates(state)`, `craftItem(catalog, state, req)`, `reforgeItem(catalog, state, instanceId, opts?)`, `gradeUpItem(catalog, state, instanceId)`, `prestigeSummary(state)`, `runOddsAudit(catalog, machineId, spins, seed, opts)`
- **`core/modifiers.js` + `core/test-modifiers.cjs`:** Pure-JS UMD/CJS Terraria craftsmanship prefix & Machine Shop module (zero DOM, zero file I/O, deterministic seeded draws, strict `DELTA_BOUNDS` enforcement). Exports:
  - Tables & Mapping: `GROUPS`, `BANDS`, `MODIFIERS`, `REFORGE_CONFIG`, `GRADE_UP_COSTS`, `DELTA_BOUNDS`, `effectiveBand`, `groupOf`, `modifiersFor`
  - Prefix Rolling, Scoring & Spec-Class Parity: `rollModifier`, `reforgeModifier` (non-repeat guarantee when pool `> 1`), `reforgeCost`, `gradeUpInfo`, `scoreModifier`, `formatDeltas`, `applyPartModifier(part, modifier, { ignoreModifiers })` (`1.00×` factory baseline when `ignoreModifiers: true`)
  - Automated Node Suite (`core/test-modifiers.cjs`): Verifies all 5 mechanical bands (with `Mythic === Legendary` ceiling parity), 7 hardware groups across all 295 parts & 31 swap engines, strict `DELTA_BOUNDS` adherence, exclusion of durability/wear keys, exact Reforge/Grade-Up costs, dyno/1/4-mile integration ordering, and `ignoreModifiers: true` baseline parity.
- **`research/09-rarity/` (`shell.in`, `app.js`, `build.py`, `check.cjs`, `README.md`, `CINDER-09-rarity.html`):** Self-contained single-file offline HTML bench built with `PYTHONUTF8=0 python research/09-rarity/build.py` embedding `game/data/parts_database.json`, `game/data/engine_swaps.json`, `core/catalog-order.js`, `core/modifiers.js` (**before** `core/rarity.js`), `core/rarity.js`, `app.js`, and the Barlow font from `research/05-01/`.
- **`research/09-rarity/check.cjs --browser`:** Automated Node + headless Edge CDP verification suite across `1280×900`, `320×720`, `844×390`, and `390×844` checking offline reproducibility, zero `http(s)` links, zero `innerHTML` catalog interpolation, `tape[44]` alignment, `rarity.statMult === 1`, craftsmanship prefix badges & numeric delta display, Machine Shop Reforge & Blueprint Grade-Up flows (`MAX_GRADE` / `EDITION_LOCKED`), jackpots, respin tokens, soft/hard pity & sell-out redistribution to `100.00%`, duplicate salvage preserving serials, direct crafting rejecting `"Serialized Mythic"`, `10,000`-spin audits, and blocked `localStorage` resilience.

### 6.2 Dual-Mode Drop Stage & Procedural Pixel Art

The drop stage uses CINDER's dark-asphalt (`#121417`) / carbon-panel (`#1B1F24`) / ember-orange (`#FF5A1F`) aesthetic (`11-01`) with a top mode pill switching seamlessly between two views backed by the **exact same `spin()` result**:

1. **Mode A — PCR Horizontal Crate Tape (`56` Slots, `winnerIndex: 44`):**
   - Horizontal scrolling ribbon with crisp `2px` pixel-art borders, top/bottom anodized tier accent bar (`tier_colors`), centered vertical ember needle (`#FF5A1F`) with top/bottom triangular pointers, and subtle dark edge vignette.
   - **Procedural 16-Bit Pixel-Art Silhouettes (Zero External Images):** Compact offscreen `<canvas>` / crisp `image-rendering: pixelated` SVG sprite generator drawing recognizable category silhouettes (`turbo snail`, `V8 block`, `supercharger blower`, `ECU box`, `coilover`, `slick wheel`, `nitrous bottle`, `coupe profile`) tinted with the item's cosmetic finish gradient & `tier_colors` highlight row (`parts_database.json:19561`).
   - **Prefix & Numeric Delta Reveal:** Scrolling tape cards intentionally omit prefix badges (only `tape[44]` carries `modifier`, so the tape never spoils the winner while spinning). Once stopped, the reveal card, `Spin 5×` stacked rows, Inventory rows, and Machine Shop drawer display the rolled **Craftsmanship Prefix badge** (e.g. `[Rough-Cast]`, `[Quick-Spool]`, `[Blueprinted]`) alongside explicit real-unit numeric deltas from `formatDeltas()`, color-independent rarity tag (`[COM]`..`[MYTH]`), and explicit `rarity.statMult: 1.00×` transparency.
   - **Animation Timing:** `3.6 s` cubic-out deceleration from high-speed blur into slot `44` with sub-slot offset landing (`u_offset`) + gentle `120 ms` spring center-snap on reveal.
2. **Mode B — 3-Reel Vertical Slot Machine:**
   - Three vertical mechanical-drum windows framed in machined gunmetal housing with side payout indicator LEDs:
     - **Reel 1:** Category / Origin Crest (`JDM`, `US`, `EU`, `INDUCTION`, `ENGINE`, `CHASSIS`)
     - **Reel 2:** Procedural Pixel-Art Part / Engine Silhouette
     - **Reel 3:** Rarity Crest (`[COM]`..`[MYTH]`) + Cosmetic Finish Seal
   - **Prefix & Numeric Delta Reveal:** Upon final reel lock, the synchronized reveal banner displays the exact same **Craftsmanship Prefix badge** and real-unit numeric deltas as Mode A (zero divergence between views).
   - **Sequential Stop & Reel-3 Suspense Slowdown:** Reel 1 locks at `0.70 s`, Reel 2 locks at `1.30 s`. If Reels 1 & 2 align on `Epic+` (`TEASE_2MATCH` or `JACKPOT_3MATCH`), Reel 3 enters **Suspense Mode**: `+650 ms` eased decel, pulsing ember-gold frame glow, and rising tick frequency. On `JACKPOT_3MATCH`, a non-stat bonus banner flashes (`+50% BONUS CRAFT CREDITS` or `+1 FREE RESPIN`).
3. **Action Bar (`Spin 1×` / `Spin 5×` / `Skip`):**
   - **`Spin 1×`:** Primary ember CTA (`>= 48px` height), plays active stage mode.
   - **`Spin 5×`:** Secondary CTA (`>= 44px` height), executes 5 sequential pity-aware spins, animates the **highest-rarity pull** on the stage, and expands a crisp 5-tile summary strip with prefix tags, real numeric deltas, and batch `+CC` / `+Prestige` totals.
   - **`Skip`:** Immediately visible during any active animation (`>= 44px`), cancels RAF animation on click/tap and displays the already-computed reveal card with zero RNG alteration.

### 6.3 Accessibility, Reduced Motion & Optional Web Audio (`11-03`)

- **`prefers-reduced-motion: reduce` (plus manual toggle in header):** Disables continuous tape/reel scrolling, strobe glow, and camera shake; substitutes a clean `150 ms` fade-in directly onto the resolved winner card and static aligned reels.
- **Optional Muted-by-Default Web Audio Synthesizer:**
  - Defaults to **`Audio: OFF`** (respects mobile browsers and quiet sessions; unlocks `AudioContext` strictly on explicit user toggle).
  - Synthesized via Web Audio oscillators/noise bursts (zero audio asset files): `45 ms` crisp click on tape slot boundary ticks, `90 Hz` mechanical thud on reel locks, ascending triangle sweep during Reel-3 suspense slowdown, and tier-scaled reveal chime (`Common` single ping → `Legendary` warm major triad → `Mythic` ember arpeggio).
- **Color-Independent Visual Grammar:** Every card and badge displays `[COM]`..`[MYTH]` text tags, distinct border geometry (§1.3), explicit `+/-` signed numeric prefix badges (never relying solely on red/green hue), and WCAG AA (`>= 4.5:1`) contrast against `#121417`.

### 6.4 Four Mobile Tabs & Responsive Zero-Overflow Matrix

Bottom-anchored tab bar on portrait phones (sticky top bar on landscape/desktop) with 4 tabs, all `>= 44px` tall:

| Tab | Core Panels & Interactive Features |
|---|---|
| **1. `Drop Machine`** | Machine selector pills (`3 Part Crates` / `3 Engine Crates`), Dual-Mode toggle (`PCR Tape` / `3-Reel Slot`), Seeded QA control (collapsible), Drop Stage, `Spin 1×` / `Spin 5×` / `Skip`, Compact Live Pity Pills (`Rare 2/5 · Epic 6/12 · Leg 14/40`), Reveal Card (Craftsmanship Prefix badge + explicit real-unit numeric deltas, `rarity.statMult: 1.00×`, Serial `#014/100` badge if limited, `+Prestige` or `+CC Duplicate` delta). |
| **2. `Inventory & Craft`** | Cash & Craft Credit (`CC`) balance header, owned items & finishes list with rarity/category/hardware-group filter pills showing each item's **Prefix badge & numeric deltas**, duplicate counters with one-tap `Salvage (+CC)` button, **Machine Shop drawer/controls** per owned item (**`Reforge Prefix`** with Cash or optional `CC` payment & non-repeat guarantee, and **`Blueprint Grade-Up`** showing exact `Common→Legendary` Cash + `CC` step cost plus disabled `MAX_GRADE` / `EDITION_LOCKED` badges on Legendary, Mythic, and serialized items), and **Direct Craft Catalog** allowing instant zero-RNG crafting of any non-limited item/finish (with `Craft · 420 CC` CTA and `Limited Edition — Uncraftable` lock badges where applicable). |
| **3. `Odds & Pity`** | Published `100.00%` odds table comparing `Base Odds` vs `Live Pity + Re-Normalized Odds`, exact pity counter breakdown (`soft/hard` progress bars), **Live `10,000-Spin` Monte Carlo Verifier** button (shows Theoretical % vs Empirical % delta in real time), and **Limited Edition Supply Ledger** (`Minted / Cap`, `Remaining`, `Burned`, `SOLD OUT` state). |
| **4. `Collection`** | Cosmetic Collector Rank progress header (`0 HP — Cosmetic Flex Only`), split readout comparing **`Lifetime Unique Discoveries` (`lifetimePrestige`)** vs **`Currently Owned Vault` (`ownedCollectionCount`)**, Collection Set completion cards (`claimedSetIds` one-time badges), and an interactive **Anti-Farm Audit Log** showing live `discoveryKey` (`itemId::finishId`) deduplication on duplicate pulls, Machine Shop reforges/grade-ups (`+0` prestige), and salvage/rebuy tests. |

**Mandatory Breakpoint & Touch Rules (Zero Horizontal Overflow: `scrollWidth <= clientWidth`):**

| Viewport | Layout Structure | Stage Height / Scale | Touch Targets & Safe Areas |
|---|---|---|---|
| **`320 × 568`** *(Compact Portrait)* | 1-column stack; scrollable pill bar (`scroll-snap-type: x proximity`); 4-icon+short-label bottom tab bar | Tape shows `3` visible slots (`92px` cards); 3-Reel shows `3 × 88px` compact drums | All buttons/tabs `>= 44px` tall; `Spin 1×` `>= 48px`; `8px` min gap; zero text clipping |
| **`390 × 844`** *(Standard Portrait)* | 1-column stack; full machine switcher + pity pill strip + reveal card visible without scrolling | Tape shows `3.5` visible slots (`104px` cards); 3-Reel shows `3 × 106px` drums | `>= 44px` controls; `env(safe-area-inset-bottom)` padding on bottom tab bar |
| **`844 × 390`** *(Mobile Landscape)* | **2-column split** (`60%` Drop Stage left, `40%` Controls + Live Pity + Reveal Card right); compact `44px` top tab bar | Tape `128px` tall (`4.5` visible slots); 3-Reel `150px` tall | `env(safe-area-inset-left/right)` respected; zero vertical trap or horizontal overflow |
| **`1280 × 800`** *(Desktop / Tablet)* | **2-column workspace** (`66%` Stage + Action Bar left, `34%` Persistent Live Odds/Pity & Recent Pulls rail right); top nav bar | Tape `168px` tall (`7` visible slots, full `winnerIndex: 44` sweep); 3-Reel `210px` tall | Consistent `>= 44px` controls + visible `:focus-visible` keyboard rings + Spacebar spin shortcut |

---

## 7. Decided Rules vs. Open Owner Decisions (`D-P10` & Branch 09 Gates)

Per `AGENTS.md` and `roadmap/project.json`, design proposals are kept strictly distinct from formal approvals.

### 7.1 Already Decided / Owner-Approved (Implement Without Re-Asking)

| ID / Source | Locked / Owner-Approved Rule |
|---|---|
| **`D-P3` (`roadmap/project.json:737`)** | Performance / Collector Rank is **strictly cosmetic (`0 HP`)**; decoupled from dealer pricing (`car_database.json:3844`) and factory baseline (`L3856`). |
| **`09-02` Hybrid 1 + 2 (`PRIOR_CONTEXT.md:L12`, `AGENTS.md:L13`)** | **Owner-approved Hybrid 1 + 2 Terraria Craftsmanship Prefix + Rarity Band + Machine Shop architecture:** Part Quality (`Tier 1–5`, cash-purchasable), Rarity (`Common–Mythic`, `rarity.statMult === 1.0`, gates prefix band + finishes/serials), Bounded Terraria Prefixes (`core/modifiers.js`, 7 hardware groups, strict `DELTA_BOUNDS`, explicit real-unit numeric deltas on card, `<= +6%` max mechanical delta, durability/wear excluded), and Collector Rank (`0 HP`) stay strictly separate. `Mythic` shares `Legendary`'s exact prefix ceiling (anti-P2W guard). Spec-class formats can strip prefixes cleanly to `1.00×` via `ignoreModifiers: true`. |
| **`09-02` Common Low Rolls** | **Owner-approved:** `Common` prefix band includes Terraria-style negative low rolls (*Rough-Cast*, *Heavy-Wall*, *Sloppy-Fit*: `-3%` to `-1.5%` primary / `+3%` to `+6%` weight) alongside neutral (*Stock-Spec* `0%`) and light cleanup (*Deburred* `+1%`). `Uncommon` has zero pure-negative rolls; `Rare` has zero trash rolls. |
| **`09-02` Machine Shop (`reforgeItem` & `gradeUpItem`)** | **Owner-approved:** In-game **Reforge Prefix** re-rolls within current rarity band (`Cash` or optional `CC`, non-repeating when pool `> 1`, `+0` prestige); **Blueprint Grade-Up** upgrades non-serialized items one band at a time (`Common → Uncommon → Rare → Epic → Legendary`) and is **strictly capped at `Legendary`** (`MAX_GRADE` blocks `Mythic`, `EDITION_LOCKED` protects serialized runs, `+0` prestige prevents prestige farming). |
| **`04-03` & `engine_swaps.json:126`** | Ordinary parts, swap engines, and cars remain directly purchasable with race cash (no level walls, no hard RNG paywalls). |
| **`09-05` & `11-03`** | Published odds must sum to exact `100.00%`; exhausted pools handled transparently; mobile touch (`>= 44px`), reduced motion, and color-independent tags required. |
| **`AGENTS.md:L7-9`** | Keep Branch 09 research isolated in `research/09-rarity/`; do not silently promote into `game/` or alter `schema/*.schema.json` before owner approval. |

### 7.2 Open Owner Decisions (Require Explicit Owner Sign-Off Before `game/` Promotion)

| Gate ID | Feature(s) | Open Decision Question | Concrete Options for Owner |
|---|---|---|---|
| **`D-P10`** *(Roadmap Open)* | `09-05` | **Crate acquisition & monetization model** (`docs/PROJECT-ROADMAP.md:45,119`) | **A (Recommended):** Earned-only via racing milestones, achievements & cash/tokens (zero real-money crates; cleanest legal/platform path). **B:** Earned crates + optional cosmetic-only store crates (requires regional odds disclosure & age/platform compliance review before release). |
| **`09-01` Display** | `09-01` | **Legacy PR number visibility** (`roadmap/project.json:434-436`) | **A:** Remove visible `PR 100–999` completely and show Collector Rank + real HP/ET only. **B:** Retain `base_rating` as an informational-only badge. **C:** Replace with ET-bracket rating (`10-sec`, `9-sec`, etc.). |
| **`09-02` Mythic & Schema** | `09-02` | **6th tier (`Mythic`) catalog & schema adoption** (`docs/CATALOG-AUDIT-REGISTER.md:212,246`) | **A (Recommended):** Keep 5 base catalog tiers in `parts_database.json` / `engine_swaps.json` / `car_database.json`, and reserve `Mythic` (`#FF4D6D`) exclusively for **Cosmetic Finishes & Serialized Limited Editions** sharing `Legendary`'s prefix ceiling (zero disruption to existing 431 catalog records). **B:** Add `"mythic"` to `schema/*.schema.json` and promote halo Hypercars (`ferrari_f40`, `mclaren_720s`) & exotic swap engines (`eng_w16`, `eng_f1_v10`, `eng_l539`) to base Mythic. |
| **`09-02` Catalog Cleanup** | `09-02`, `09-05` | **Part `tier:rarity` decoupling & Engine Crate pool balance** (Catalog Findings A & B) | Decide whether to (1) decouple `part.rarity` from the 1:1 `part.tier` lockstep across 295 parts, (2) fix `eng_godzilla` (`T3` currently tagged `uncommon`), and (3) add 3–5 additional `common` swap engines so `Junkyard Crate`'s `70%` common weight does not land solely on `eng_sbc`. |
| **`09-03` Caps & Reruns** | `09-03` | **Limited Edition cap sizes, retirement windows & rerun policy** | Choose standard cap bands (e.g., `Mythic: 50–100`, `Legendary: 250–500`), quantity-limited vs seasonal time-limited retirement, and strict **never-rerun** vs **distinct Series-2 finish rerun** (preserving Series-1 serial scarcity). |
| **`09-04` Trade Attribution** | `09-04`, `10-03` | **Prestige credit for player-traded items** | **A (Recommended):** Traded items grant lifetime discovery once per account (capped by `discoveredKeys`) but display a `Traded` provenance tag instead of `Original Owner`. **B:** Only self-pulled/earned/crafted items grant Collector Prestige; marketplace trades count toward `ownedCollectionCount` only. |
| **`09-03` Phase 4 Server** | `09-03`, `10-03`, `10-06` | **Authoritative cross-account serial server (Phase 4 online)** | Defer online mint authority until Phase 4 (`D-P6` cloud save); require transactional `UNIQUE(edition_id, serial_number)` storage, server-side RNG seed/receipt audit log, and atomic escrow transfers before enabling marketplace trading (`10-03`). |
