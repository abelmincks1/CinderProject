# Branch 09 (`Rarity & progression`) — Canonical Architecture & Economy Specification

**Status:** Canonical design & architecture spec for Branch `09` (`09-01`..`09-06`), pure-JS rarity/RNG/prestige logic, and the standalone offline Rarity & Drop Machine Lab (`research/09-rarity/CINDER-09-rarity.html`).
**Runtime Stack:** Pure HTML / JS / Node (zero external runtime dependencies; no Godot — `roadmap/project.json:D-P1`).
**Grounding Sources (Verified):** `game/data/parts_database.json` (295 parts; `rarity_rolls:L3-24`, `rarity_drop_weight:L25-31`, `tier_colors:L19565-19591`), `game/data/engine_swaps.json` (31 engines; `engine_crates.engine_crate_tiers:L99-127`), `game/data/car_database.json` (105 cars; `rating_config:L3-15`, `car_economy:L3843-3854`), `roadmap/project.json` (Branch `09:L429-488`, `D-P3:L737-746`, `D-P10:L792-798`), `schema/parts.schema.json`, `schema/engines.schema.json`, `schema/cars.schema.json`, `AGENTS.md:L13`.

---

## 1. Locked Foundation Rules (`09-01`, `09-02`)

### 1.1 Feature-to-Module Scope (`roadmap/project.json:429-488`)

| Feature | Title | Phase | Roadmap `depends` | Canonical Responsibility |
|---|---|---|---|---|
| `09-01` | Performance rank decision | `P3` | Feeds `10-01` (`L956-959`); unlocked by `D-P3` (`L737-746`) | Cosmetic-only rank; zero impact on pricing, baseline tier, part eligibility, or engine physics |
| `09-02` | Vehicle and part rarity | `P3` | Depends on `04-03` (`L976-979`); feeds `09-03`, `09-04`, `09-05`, `10-03` | 6-tier cosmetic/availability taxonomy (`Common`..`Mythic`); strict `statMult = 1.0` |
| `09-03` | Limited editions | `P3` | Depends on `09-02` (`L980-983`) | Immutable `editionId`, global `cap`, atomic serials `1..cap`, permanent burn on salvage, provenance persistence (`03-05`) |
| `09-04` | Collector prestige | `P3` | Depends on `09-02` (`L984-987`) | Lifetime unique discovery ledger (`${itemId}::${finishId}`) decoupled from owned inventory count |
| `09-05` | Drops and crates | `P4` | Depends on `09-02` (`L988-991`); gated by `D-P10` (`L792-798`) | Deterministic seeded `mulberry32` virtual-reel RNG, published `100.00%` odds, soft/hard pity, duplicate salvage & direct craft |
| `09-06` | Achievements and mastery | `P3` | Depends on `08-06` (`L992-995`) | One-time non-repeatable claim ledger (`claimedAchievementIds`) granting cosmetic rewards & Craft Credits only |

### 1.2 Four-Axis Separation Rule (`AGENTS.md:13`, `09-01`, `09-02`)

CINDER strictly separates four concepts that legacy drag racers often conflate:

| Axis | Source Field | Scope | Alters Mechanical Output? | Gate Mechanism |
|---|---|---|---|---|
| **1. Part Quality / Mechanical Tier** | `part.tier` (`1..5`), `engine.tier` (`1..5`), `car.factory_tier` (`0..4`) | Hardware capability (`hp_ceiling`, `boost_psi_max`, `grip_mult`, `durability_hp_limit`, ECU unlocks) | **YES** — sole driver of physical capability in `engine/cinder-engine.js` & `core/suspension.js` | Cash price (`04-03`); zero level walls |
| **2. Modifiers / Functional Perks** | `part.stats`, `part.perks`, `part.curve_bias` | Explicit mechanical properties (e.g., `shift_ms`, `spool_pct`, `anti-squat`) | **YES** — only when fitment is `ACTIVE` (`core/fitment.js`) | Hardware fitment + ECU tier |
| **3. Rarity & Cosmetic Finishes** | `rarity` (`common`..`mythic`), `finishId`, `editionId` | Availability, visual finish (anodized, forged carbon, heat-blued titanium, ember prismatic), drop scarcity, collector prestige | **NO — `statMult === 1.0` strictly** (matches locked `rarity_rolls: [1, 1]` at `parts_database.json:3-24`) | Earned drops, Craft Credits, or limited-edition supply |
| **4. Collector Rank / Legacy PR** | `collectorRank` (`09-04`), legacy `car.base_rating` (`09-01`) | Prestige badge / visual flex (`D-P3`: cosmetic only; decoupled from `shop_price` and `factory_tier` at `car_database.json:3844,3856`) | **NO** — `0` HP, `0` torque, `0` grip, `0` matchmaking lock | Lifetime unique discoveries (`09-04`) |

> **Hard Invariant (`09-02` test):** For any base part/engine/car `X` and any cosmetic finish or limited edition `F`, `simulate(X, F) === simulate(X, 'factory')` bit-for-bit across RPM, torque, HP, boost, 60-ft, and 1/4-mile ET.

### 1.3 Canonical 6-Tier Rarity & Economy Table

Aligned directly to `game/data/parts_database.json:19565-19591` (`tier_colors`) and `art_style.tiers` (`L19563`) for Tiers 1–5, plus Tier 6 (`Mythic`, proposed by `09-02`) styled to CINDER's dark-asphalt and ember-orange UI palette (`11-01`). Every tier pairs color with a **color-independent text tag** and **distinct border pattern** (`11-03`).

| # | Rarity Tier | Code Tag | Hex (`parts_database.json:19565-19591`) | Color Name | Color-Independent Border / Style | Cosmetic Finish Family (`statMult: 1.0`) | 1st-Discovery Prestige | Duplicate Salvage (`CC`) | Direct Craft Cost (`CC`) |
|---:|---|---|---|---|---|---|---:|---:|---:|
| **1** | **Common** | `[COM]` | `#8C96A0` | Gunmetal *(T1)* | `1px solid` | Raw Cast / Bead-Blast OEM | `10` | `15` | `60` |
| **2** | **Uncommon** | `[UNC]` | `#4CB85A` | Green *(T2)* | `1px dashed` | Matte Powdercoat / Satin Street | `25` | `35` | `140` |
| **3** | **Rare** | `[RARE]` | `#3C82DC` | Blue *(T3)* | `2px solid` | Machined Billet / Anodized Accent | `60` | `90` | `360` |
| **4** | **Epic** | `[EPIC]` | `#9A5BD8` | Purple *(T4)* | `2px double` | Heat-Blued Titanium / Forged Carbon | `150` | `225` | `900` |
| **5** | **Legendary** | `[LEG]` | `#E8A93A` | Gold *(T5)* | `2px beveled + corner ticks` | 24K Gold-Leaf / Works Motorsport | `400` | `600` | `2,400` |
| **6** | **Mythic** | `[MYTH]` | `#FF4D2E` *(proposed new)* | Ember Crimson | `2px notched + ember shimmer` | Prismatic Cinder Ember / Serialized 1-of-N | `1,000` | `1,500` | `6,000`* |

*\*Direct Craft applies to all **non-limited** Mythic cosmetic finishes (`6,000 CC`); retired or serialized Limited Editions (`09-03`) are never craftable.*

### 1.4 Catalog Rarity Grounding Audit (All 431 Entries Verified)

Direct inspection of the three canonical JSON catalogs surfaced **three concrete catalog gaps** that `09-rarity` and follow-up data migrations must handle transparently without silent hacks:

| Catalog File | Total | `common` | `uncommon` | `rare` | `epic` | `legendary` | `mythic` | Price Range | Verified Findings |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| `game/data/parts_database.json` | **295** | `49` (`16.6%`) | `56` (`19.0%`) | `72` (`24.4%`) | `66` (`22.4%`) | `52` (`17.6%`) | **`0`** | `$55 – $10,500` | **Finding A (1:1 Tier Lockstep):** 100% of parts couple `tier` directly to `rarity` (`T1:common=49`, `T2:uncommon=56`, `T3:rare=72`, `T4:epic=66`, `T5:legendary=52`). `rarity_rolls` is already locked `[1, 1]` (`L3-24`). `drivetrain` has `0` common parts; `cooling` has `0` uncommon/epic parts. |
| `game/data/engine_swaps.json` | **31** | **`1`** (`3.2%`) | `5` (`16.1%`) | `9` (`29.0%`) | `6` (`19.4%`) | `10` (`32.3%`) | **`0`** | `$4,455 – $50,760` | **Finding B (Junkyard Bottleneck & Mismatch):** Only **1** engine is `common` (`eng_sbc`, *Thunder TV8-57*, T1, `$6,040`), yet `Junkyard Crate` (`L102-108`) gives `common` `70%` odds — meaning `70%` of pulls hit `eng_sbc` unless finishes diversify drops or more common engines are added. Also `eng_godzilla` (*Valiant VV8-73*, T3, `$7,620`) is tagged `uncommon` while all other T3 engines are `rare`. |
| `game/data/car_database.json` | **105** | `3` (`2.9%`) | `29` (`27.6%`) | `37` (`35.2%`) | `22` (`21.0%`) | `14` (`13.3%`) | **`0`** | `$11,000 – $650,000` | **Finding C (Partial Decoupling + Zero Mythic):** Car rarity already overlaps `dealer_tier` (`Street` spans uncommon/rare/epic; `Pro` spans rare/epic/legendary), and `shop_price`/`factory_tier` are already decoupled from PR (`L3844,3856`). Only 3 `common` cars exist (Mk1 GTI, NA Miata, R53 Mini) and **0 `mythic`** entries across all 431 catalog records (`schema/*.schema.json` currently lists 5 rarities). |

> **Design implication for `research/09-rarity/`:** Because all 3 catalogs currently contain `0` base `mythic` items, the Mythic tier in `street_crate`, `pro_crate`, and `vault_crate` is populated by **Mythic Cosmetic Finishes** (`statMult: 1.0`, applicable to any catalog part/car) and **Serialized Mythic Limited Editions (`09-03`)** — while `engine_crate_tiers` keep `0.00%` Mythic verbatim until owner sign-off (§6).

---

## 2. Slot-Machine Virtual-Reel RNG, Published Odds & Pity Math (`09-05`)

### 2.1 Published Odds Table — All 6 Drop Machines (`10,000 bp = 100.00%`)

All probabilities are stored internally as **exact integer basis points (`0..10000`)** so floating-point drift can never break the `100.00%` sum invariant (`09-05` test).

- **Part & Cosmetic Finish Crates (3 machines):** Anchored to `parts_database.json:25-31` (`rarity_drop_weight: {common:60, uncommon:25, rare:10, epic:4, legendary:1}`). `street_crate` preserves `25% / 10% / 4% / 1%` verbatim and carves `0.25%` (`1-in-400`) from Common for Mythic finishes/editions; `pro_crate` and `vault_crate` mirror the `Uncommon+` and `Rare+` tier floors of `engine_crate_tiers`.
- **Engine Swap Crates (3 machines):** Match `game/data/engine_swaps.json:100-125` (`engine_crate_tiers`) **verbatim**. Every engine remains directly purchasable for list cash (`engine_swaps.json:126`).

| Machine ID | Display Name | Pool Source | `Common` | `Uncommon` | `Rare` | `Epic` | `Legendary` | `Mythic` | Exact Sum (`bp` / `%`) | Base `E[CC]` (if dupe) |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `street_crate` | Street Drop Crate | 295 Parts + Finishes + Editions | `59.75%` *(5975)* | `25.00%` *(2500)* | `10.00%` *(1000)* | `4.00%` *(400)* | `1.00%` *(100)* | `0.25%` *(25)* | `10000` / **`100.00%`** | `45.46 CC` |
| `pro_crate` | Pro Tuner Crate | 295 Parts + Finishes + Editions | `0.00%` *(0)* | `42.00%` *(4200)* | `36.00%` *(3600)* | `16.00%` *(1600)* | `5.00%` *(500)* | `1.00%` *(100)* | `10000` / **`100.00%`** | `128.10 CC` |
| `vault_crate` | Collector Vault Crate | 295 Parts + Finishes + Editions | `0.00%` *(0)* | `0.00%` *(0)* | `44.00%` *(4400)* | `37.00%` *(3700)* | `15.00%` *(1500)* | `4.00%` *(400)* | `10000` / **`100.00%`** | `272.85 CC` |
| `junkyard_engine` | Junkyard Crate *(verbatim)* | 31 Swap Engines (`L102-108`) | `70.00%` *(7000)* | `25.00%` *(2500)* | `5.00%` *(500)* | `0.00%` *(0)* | `0.00%` *(0)* | `0.00%` *(0)* | `10000` / **`100.00%`** | `23.75 CC` |
| `builder_engine` | Builder Crate *(verbatim)* | 31 Swap Engines (`L110-116`) | `0.00%` *(0)* | `45.00%` *(4500)* | `40.00%` *(4000)* | `15.00%` *(1500)* | `0.00%` *(0)* | `0.00%` *(0)* | `10000` / **`100.00%`** | `85.50 CC` |
| `legend_engine` | Legend Crate *(verbatim)* | 31 Swap Engines (`L118-124`) | `0.00%` *(0)* | `0.00%` *(0)* | `45.00%` *(4500)* | `40.00%` *(4000)* | `15.00%` *(1500)* | `0.00%` *(0)* | `10000` / **`100.00%`** | `220.50 CC` |

### 2.2 Exact Proportional Re-Normalization (Empty / Exhausted Tier Rule)

Before applying pity or rolling the virtual reel, every machine evaluates tier availability $a_r \in \{0, 1\}$, where $a_r = 1$ iff tier $r$ has at least one unexhausted eligible item or edition (`poolCount(r) > 0`):

$$\tilde{w}_r = w_r \cdot a_r, \qquad W = \sum_{j \in \mathcal{R}} \tilde{w}_j, \qquad p_r^{(0)} = \frac{\tilde{w}_r}{W} \quad (\text{for } W > 0)$$

- **Zero-pool guard ($W = 0$):** If every eligible tier in a machine is empty or sold out, the machine **locks** (`canSpin: false`, `"POOL EXHAUSTED — NO CREDITS CHARGED"`). It never silently substitutes lower-tier filler or charges the player.
- **Worked example (`vault_crate` when Mythic limited pool is sold out, $a_{\text{mythic}} = 0$):**
  - Active mass $W = 4400 + 3700 + 1500 = 9600\text{ bp}$.
  - Effective base odds become: `Rare = 4400/9600 = 45.8333%`, `Epic = 3700/9600 = 38.5417%`, `Legendary = 1500/9600 = 15.6250%`, `Mythic = 0.0000%` (`Sum = 100.0000%`).
  - The `Odds & Pity` tab displays both `Base Odds` and `Live Effective Odds` with an explicit amber `[RE-NORMALIZED: Mythic pool sold out]` notice.

### 2.3 Soft & Hard Pity Math (`Rare+` 4/5, `Epic+` 8/12, `Legendary+` 25/40)

Pity tracks consecutive misses per machine pool using three non-negative counters: `sinceRare`, `sinceEpic`, `sinceLegendary`. On the upcoming spin, the 1-indexed dry-streak spin number is $k_t = \text{since}_t + 1$:

| Pity Track | Target Tail Set $T$ | Soft Start $s$ | Hard Guarantee $h$ | Ramp Fraction $\alpha(k)$ for $s \le k \le h$ | Counter Reset Rule |
|---|---|---:|---:|---|---|
| **Rare+ Pity** | `{rare, epic, legendary, mythic}` | `4` *(after 3 misses)* | `5` *(after 4 misses)* | $\alpha_R = \frac{k_R - 3}{2} \in \{0.50,\, 1.00\}$ | Resets `sinceRare = 0` on any `Rare+` pull |
| **Epic+ Pity** | `{epic, legendary, mythic}` | `8` *(after 7 misses)* | `12` *(after 11 misses)* | $\alpha_E = \frac{k_E - 7}{5} \in \{0.20, 0.40, 0.60, 0.80, 1.00\}$ | Resets `sinceEpic = 0` & `sinceRare = 0` on any `Epic+` pull |
| **Legendary+ Pity** | `{legendary, mythic}` | `25` *(after 24 misses)* | `40` *(after 39 misses)* | $\alpha_L = \frac{k_L - 24}{16} \in \{\frac{1}{16}, \dots, \frac{16}{16}\}$ | Resets **all three** (`sinceLegendary = sinceEpic = sinceRare = 0`) on `Legendary` or `Mythic` |

**Exact Redistribution Formula & Precedence:**
1. Evaluate pity tracks in strict **highest-tier-first precedence**: `Legendary+` → `Epic+` → `Rare+`.
2. A track is **eligible** on the current machine iff $0 < M_T < 1$, where $M_T = \sum_{r \in T} p_r^{(0)}$ is the re-normalized base probability of tail set $T$. (Thus `vault_crate` and `legend_engine` naturally skip `Rare+` pity since $M_R = 1.0$; `junkyard_engine` naturally skips `Epic+`/`Legendary+` pity since $M_E = M_L = 0$.)
3. For the highest eligible active track ($k \ge s$), compute boosted tail mass $M'_T$ and re-scale tail vs non-tail tiers proportionally:
   $$M'_T = M_T + \alpha(k)\cdot(1 - M_T), \qquad p_r = \begin{cases} p_r^{(0)} \cdot \dfrac{M'_T}{M_T} & r \in T \\[8pt] p_r^{(0)} \cdot \dfrac{1 - M'_T}{1 - M_T} & r \notin T \end{cases}$$
4. **Invariants:** $\sum_{r \in \mathcal{R}} p_r \equiv 1.0000$ on every spin; internal ratios within $T$ (e.g., `Legendary : Mythic = 4 : 1` on `street_crate`) stay untouched; at hard pity ($\alpha = 1$), all non-tail tiers drop to exact `0.00%`.

**Verified Worked Pity Snapshots (`street_crate`):**

| Spin State (`sinceR, sinceE, sinceL`) | Active Track ($\alpha$) | `Common` | `Uncommon` | `Rare` | `Epic` | `Legendary` | `Mythic` | Sum |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Base `(0, 0, 0)` | None (`0.00`) | `59.75%` | `25.00%` | `10.00%` | `4.00%` | `1.00%` | `0.25%` | `100.00%` |
| Rare+ Soft — Spin 4 `(3, 3, 3)` | `Rare+` (`0.50`) | `29.88%` | `12.50%` | `37.79%` | `15.11%` | `3.78%` | `0.94%` | `100.00%` |
| Rare+ Hard — Spin 5 `(4, 4, 4)` | `Rare+` (`1.00`) | `0.00%` | `0.00%` | `65.57%` | `26.23%` | `6.56%` | `1.64%` | `100.00%` |
| Epic+ Soft — Spin 8 `(0, 7, 7)` | `Epic+` (`0.20`) | `47.80%` | `20.00%` | `8.00%` | `18.44%` | `4.61%` | `1.15%` | `100.00%` |
| Epic+ Hard — Spin 12 `(0, 11, 11)` | `Epic+` (`1.00`) | `0.00%` | `0.00%` | `0.00%` | `76.19%` | `19.05%` | `4.76%` | `100.00%` |
| Leg+ Soft — Spin 25 `(0, 0, 24)` | `Legendary+` (`0.0625`) | `56.02%` | `23.44%` | `9.38%` | `3.75%` | `5.94%` | `1.48%` | `100.00%` |
| Leg+ Mid — Spin 32 `(0, 0, 31)` | `Legendary+` (`0.50`) | `29.88%` | `12.50%` | `5.00%` | `2.00%` | `40.50%` | `10.12%` | `100.00%` |
| Leg+ Hard — Spin 40 `(0, 0, 39)` | `Legendary+` (`1.00`) | `0.00%` | `0.00%` | `0.00%` | `0.00%` | `80.00%` | `20.00%` | `100.00%` |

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

**Fixed Per-Spin Draw Budget (Outcome Locked Before Frame 1):**

| Draw # | Variable | Purpose | Deterministic Mapping |
|---:|---|---|---|
| 1 | `u_tier` | **Virtual-Reel Tier Stop** | `stop = Math.floor(u_tier * 10000)` mapped against cumulative integer virtual-reel stops of effective `p_r` |
| 2 | `u_item` | **Item / Edition Pick** | Uniform index into eligible unexhausted catalog items + active Limited Editions in winning tier `r*` |
| 3 | `u_finish` | **Cosmetic Finish Pick** | Selects cosmetic finish `finishId` appropriate to `r*` (always `statMult: 1.0`) |
| 4 | `u_reel` | **3-Reel Pattern & Bonus** | Resolves 3-reel alignment (`JACKPOT_3MATCH` vs `TEASE_2MATCH` vs `STANDARD_3DIFF`) and bonus payout |
| 5 | `u_offset` | **Tape Stop Sub-Pixel Offset** | `needleOffsetPct = (u_offset - 0.5) * 0.64` (`±32%` of slot width inside `winnerIndex: 44`) |
| 6..60 | `u_decoy[i]` | **Purely Visual Tape Decoys** | Populates the 55 decorative slots (`0..43` and `45..55`) sampled strictly from the machine's **valid non-zero** tiers |

**Dual-View Parity Contract:**
1. **56-Slot PCR Horizontal Crate Tape (`winnerIndex: 44`):**
   - Array length = **`56`** (`0..43` lead-in, **`44` locked winner**, `45..55` post-stop tail so the viewport never exposes blank tape edge even on `1280px` desktop).
   - Decoy slots sample exclusively from tiers with `p_r > 0` on the active machine (never displays fake Mythic tiles on `junkyard_engine`!).
   - Travel distance aligns center needle to `slot[44].centerX + needleOffsetPct * slotWidth` over `3.6 s` with cubic-out ease (`1 - (1 - t)^3`), firing a subtle audio/visual tick on each slot boundary crossing.
2. **3-Reel Vertical Slot Display:**
   - Displays the **exact same winning `(r*, itemId, finishId)`**:
     - **Reel 1:** Category / Platform Crest + Tier Ring (stops at `0.70 s`).
     - **Reel 2:** Procedural Pixel-Art Part / Engine Silhouette (stops at `1.30 s`).
     - **Reel 3:** Rarity Seal & Cosmetic Finish Swatch (stops at `2.10 s`, or **`2.75 s`** when Reel-3 Tease triggers).
   - **3-Match Jackpot Bonus (Cosmetic / Economic Only — Zero Stat Boosts):**
     - `Legendary` / `Mythic`: `100%` 3-match crest alignment → awards **`+50%` Bonus Craft Credits** (or **`+1 Free Respin Token`** if `u_reel >= 0.50`).
     - `Rare` / `Epic`: `12%` 3-match alignment (`u_reel < 0.12`) → awards **`+30%` Bonus Craft Credits**.
     - `Common` / `Uncommon`: `5%` 3-match alignment (`u_reel < 0.05`) → awards **`+25 CC` Lucky Spark** bonus.
   - **Ethical Near-Miss / Tease Rule:**
     - A `TEASE_2MATCH` (Reels 1 & 2 lock matching `Epic+` crests, triggering `+650 ms` Reel-3 suspense deceleration + rising tone + ember border pulse) occurs naturally on `18%` of non-jackpot rolls ONLY when the machine actually contains `Epic+` in its active pool. It is explicitly labeled `"Visual reel flourish — odds unchanged"` in `Odds & Pity`.

---

## 3. Serialized Limited Editions (`09-03`) & Anti-Farm Collector Prestige (`09-04`)

### 3.1 Serialized Limited Edition Schema & Atomic Allocation (`09-03`)

Every Limited Edition represents a numbered cosmetic/collector run sharing **identical mechanical specs (`statMult: 1.0`)** with its base catalog item:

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
2. **Direct Craft Guarantee (Zero Hard RNG Wall):** Every non-limited item and cosmetic finish across all 6 tiers is directly craftable at any time using **Craft Credits (`CC`)** at the fixed 4:1 ratio in §1.3 (`60 / 140 / 360 / 900 / 2,400 / 6,000 CC`).
3. **Clean Duplicate Handling:**
   - **Cosmetic Finishes:** Because a finish unlock per item is binary (owned once), any duplicate finish drop **auto-salvages** on reveal for `100%` of its tier Salvage `CC` (`15 / 35 / 90 / 225 / 600 / 1,500 CC`) with a clear `+90 CC (DUPLICATE SALVAGED)` badge.
   - **Functional Parts & Swap Engines:** Players may legitimately want two copies (e.g., twin turbos or installing across two garage cars). Crate drops land in Inventory (`qty += 1`); players can **keep** or **one-tap Salvage** any excess copy for its tier `CC` (or `70%` cash sell-back in the shop).
   - **Craft Credit Progression Pace (Verified from §2.1 `E[CC]`):**
     - `street_crate` (`45.46 CC/dupe` base, higher with pity & 3-reel jackpots): ~`8` dupes crafts any targeted `Rare` (`360 CC`), ~`20` crafts any targeted `Epic` (`900 CC`).
     - `pro_crate` (`128.10 CC/dupe`): ~`7` dupes crafts any targeted `Epic`, ~`19` crafts any targeted `Legendary` (`2,400 CC`).
     - `vault_crate` (`272.85 CC/dupe`): ~`9` dupes crafts any targeted `Legendary`, ~`22` crafts any targeted non-limited `Mythic` finish (`6,000 CC`).
   - **Junkyard Engine Crate Mitigation (Addresses Catalog Finding B):** Because `eng_sbc` drops on `70%` of `junkyard_engine` spins, every duplicate `eng_sbc` awards `15 CC` (and if rolled with an Uncommon/Rare finish variant in cosmetic mode, awards finish discovery prestige once + higher salvage `CC`).

---

## 5. Visual & Mobile UX Blueprint for `research/09-rarity/CINDER-09-rarity.html`

### 5.1 Module Architecture (Isolated in `research/09-rarity/`)

Following `AGENTS.md` (*"Do not silently promote candidates into game code"*) and the proven pattern of `research/07-tuning/` and `research/08-unified-strip/`:

- **`core/rarity.js` (or `research/09-rarity/rarity.js`):** Pure-JS UMD module (zero DOM, zero file I/O, deterministic `mulberry32`). Exports:
  - `TIERS`, `MACHINES`, `FINISHES`, `LIMITED_EDITIONS`, `COLLECTION_SETS`
  - `computeEffectiveOdds(machineId, pityState, editionLedger)` → `{ baseOdds, effectiveOdds, sumBp, renormalized, activePity, canSpin }`
  - `spin(machineId, state, rng)` → deterministic `{ outcome, tape56, reel3, jackpotBonus, pityBefore, pityAfter, prestigeDelta, ccDelta }`
  - `spinBatch(machineId, count, state, rng)` → sequential `5×` resolution updating pity & serial ledger between each spin
  - `craftItem(itemId, finishId, state)` / `salvageItem(instanceId, state)` / `verifyOddsMonteCarlo(machineId, n, seed)`
- **`research/09-rarity/app.js` + `build.cjs` → `research/09-rarity/CINDER-09-rarity.html`:** Self-contained single-file offline HTML bench embedding the verified catalog slices (`295` parts, `31` engines, `105` cars), procedural pixel-art silhouette renderer, Web Audio synth, and local `localStorage` save + JSON export/import.
- **`research/09-rarity/check.cjs`:** Automated Node verification suite checking:
  1. All 6 machines sum to exact `10000 bp` (`100.00%`).
  2. `statMult === 1.0` across 100% of drops/finishes/editions.
  3. Exact soft & hard pity triggers at spins `4/5`, `8/12`, `25/40` and higher-tier reset precedence.
  4. Exhausted-tier proportional re-normalization & zero-pool spin lock.
  5. `10,000-spin` seeded Monte Carlo convergence within `±3σ` of published odds.
  6. Atomic `1..cap` serial uniqueness, zero overruns, permanent burn on salvage.
  7. Anti-farm prestige invariance under duplicate pulls, sell→rebuy loops, and multi-serial ownership.

### 5.2 Dual-Mode Drop Stage & Procedural Pixel Art

The drop stage uses CINDER's dark-asphalt (`#121417`) / carbon-panel (`#1B1F24`) / ember-orange (`#FF5A1F`) aesthetic (`11-01`) with a top mode pill switching seamlessly between two views backed by the **exact same `spin()` result**:

1. **Mode A — PCR Horizontal Crate Tape (`56` Slots, `winnerIndex: 44`):**
   - Horizontal scrolling ribbon with crisp `2px` pixel-art borders, top/bottom anodized tier accent bar (`tier_colors`), centered vertical ember needle (`#FF5A1F`) with top/bottom triangular pointers, and subtle dark edge vignette.
   - **Procedural 16-Bit Pixel-Art Silhouettes (Zero External Images):** Compact offscreen `<canvas>` / crisp `image-rendering: pixelated` SVG sprite generator drawing recognizable category silhouettes (`turbo snail`, `V8 block`, `supercharger blower`, `ECU box`, `coilover`, `slick wheel`, `nitrous bottle`, `coupe profile`) tinted with the item's cosmetic finish gradient & `tier_colors` highlight row (`parts_database.json:19561`).
   - **Animation Timing:** `3.6 s` cubic-out deceleration from high-speed blur into slot `44` with sub-slot offset landing (`u_offset`) + gentle `120 ms` spring center-snap on reveal.
2. **Mode B — 3-Reel Vertical Slot Machine:**
   - Three vertical mechanical-drum windows framed in machined gunmetal housing with side payout indicator LEDs:
     - **Reel 1:** Category / Origin Crest (`JDM`, `US`, `EU`, `INDUCTION`, `ENGINE`, `CHASSIS`)
     - **Reel 2:** Procedural Pixel-Art Part / Engine Silhouette
     - **Reel 3:** Rarity Crest (`[COM]`..`[MYTH]`) + Cosmetic Finish Seal
   - **Sequential Stop & Reel-3 Suspense Slowdown:** Reel 1 locks at `0.70 s`, Reel 2 locks at `1.30 s`. If Reels 1 & 2 align on `Epic+` (`TEASE_2MATCH` or `JACKPOT_3MATCH`), Reel 3 enters **Suspense Mode**: `+650 ms` eased decel, pulsing ember-gold frame glow, and rising tick frequency. On `JACKPOT_3MATCH`, a non-stat bonus banner flashes (`+50% BONUS CRAFT CREDITS` or `+1 FREE RESPIN`).
3. **Action Bar (`Spin 1×` / `Spin 5×` / `Skip`):**
   - **`Spin 1×`:** Primary ember CTA (`>= 48px` height), plays active stage mode.
   - **`Spin 5×`:** Secondary CTA (`>= 44px` height), executes 5 sequential pity-aware spins, animates the **highest-rarity pull** on the stage, and expands a crisp 5-tile summary strip with batch `+CC` and `+Prestige` totals.
   - **`Skip`:** Immediately visible during any active animation (`>= 44px`), cancels RAF animation on click/tap and displays the already-computed reveal card with zero RNG alteration.

### 5.3 Accessibility, Reduced Motion & Optional Web Audio (`11-03`)

- **`prefers-reduced-motion: reduce` (plus manual toggle in header):** Disables continuous tape/reel scrolling, strobe glow, and camera shake; substitutes a clean `150 ms` fade-in directly onto the resolved winner card and static aligned reels.
- **Optional Muted-by-Default Web Audio Synthesizer:**
  - Defaults to **`Audio: OFF`** (respects mobile browsers and quiet sessions; unlocks `AudioContext` strictly on explicit user toggle).
  - Synthesized via Web Audio oscillators/noise bursts (zero audio asset files): `45 ms` crisp click on tape slot boundary ticks, `90 Hz` mechanical thud on reel locks, ascending triangle sweep during Reel-3 suspense slowdown, and tier-scaled reveal chime (`Common` single ping → `Legendary` warm major triad → `Mythic` ember arpeggio).
- **Color-Independent Visual Grammar:** Every card and badge displays `[COM]`..`[MYTH]` text tags, distinct border geometry (§1.3), and WCAG AA (`>= 4.5:1`) contrast against `#121417`.

### 5.4 Four Mobile Tabs & Responsive Zero-Overflow Matrix

Bottom-anchored tab bar on portrait phones (sticky top bar on landscape/desktop) with 4 tabs, all `>= 44px` tall:

| Tab | Core Panels & Interactive Features |
|---|---|
| **1. `Drop Machine`** | Machine selector pills (`3 Part Crates` / `3 Engine Crates`), Dual-Mode toggle (`PCR Tape` / `3-Reel Slot`), Seeded QA control (collapsible), Drop Stage, `Spin 1×` / `Spin 5×` / `Skip`, Compact Live Pity Pills (`Rare 2/5 · Epic 6/12 · Leg 14/40`), Reveal Card (`statMult: 1.00× Cosmetic Only`, Serial `#014/100` badge if limited, `+Prestige` or `+CC Duplicate` delta). |
| **2. `Inventory & Craft`** | Craft Credit balance header (`CC`), owned items & finishes list with rarity/category filter pills, duplicate counters with one-tap `Salvage (+CC)` button, and **Direct Craft Catalog** allowing instant zero-RNG crafting of any non-limited item/finish (with `Craft · 360 CC` CTA and `Limited Edition — Uncraftable` lock badges where applicable). |
| **3. `Odds & Pity`** | Published `100.00%` odds table comparing `Base Odds` vs `Live Pity + Re-Normalized Odds`, exact pity counter breakdown (`soft/hard` progress bars), **Live `10,000-Spin` Monte Carlo Verifier** button (shows Theoretical % vs Empirical % delta in real time), and **Limited Edition Supply Ledger** (`Minted / Cap`, `Remaining`, `Burned`, `SOLD OUT` state). |
| **4. `Collection`** | Cosmetic Collector Rank progress header (`0 HP — Cosmetic Flex Only`), split readout comparing **`Lifetime Unique Discoveries` (`lifetimePrestige`)** vs **`Currently Owned Vault` (`ownedCollectionCount`)**, Collection Set completion cards (`claimedSetIds` one-time badges), and an interactive **Anti-Farm Audit Log** showing live `discoveryKey` (`itemId::finishId`) deduplication on duplicate pulls & salvage/rebuy tests. |

**Mandatory Breakpoint & Touch Rules (Zero Horizontal Overflow: `scrollWidth <= clientWidth`):**

| Viewport | Layout Structure | Stage Height / Scale | Touch Targets & Safe Areas |
|---|---|---|---|
| **`320 × 568`** *(Compact Portrait)* | 1-column stack; scrollable pill bar (`scroll-snap-type: x proximity`); 4-icon+short-label bottom tab bar | Tape shows `3` visible slots (`92px` cards); 3-Reel shows `3 × 88px` compact drums | All buttons/tabs `>= 44px` tall; `Spin 1×` `>= 48px`; `8px` min gap; zero text clipping |
| **`390 × 844`** *(Standard Portrait)* | 1-column stack; full machine switcher + pity pill strip + reveal card visible without scrolling | Tape shows `3.5` visible slots (`104px` cards); 3-Reel shows `3 × 106px` drums | `>= 44px` controls; `env(safe-area-inset-bottom)` padding on bottom tab bar |
| **`844 × 390`** *(Mobile Landscape)* | **2-column split** (`60%` Drop Stage left, `40%` Controls + Live Pity + Reveal Card right); compact `44px` top tab bar | Tape `128px` tall (`4.5` visible slots); 3-Reel `150px` tall | `env(safe-area-inset-left/right)` respected; zero vertical trap or horizontal overflow |
| **`1280 × 800`** *(Desktop / Tablet)* | **2-column workspace** (`66%` Stage + Action Bar left, `34%` Persistent Live Odds/Pity & Recent Pulls rail right); top nav bar | Tape `168px` tall (`7` visible slots, full `winnerIndex: 44` sweep); 3-Reel `210px` tall | Consistent `>= 44px` controls + visible `:focus-visible` keyboard rings + Spacebar spin shortcut |

---

## 6. Decided Rules vs. Open Owner Decisions (`D-P10` & Branch 09 Gates)

Per `AGENTS.md` and `roadmap/project.json`, design proposals are kept strictly distinct from formal approvals.

### 6.1 Already Decided / Locked (Implement Without Re-Asking)

| ID / Source | Locked Rule |
|---|---|
| **`D-P3` (`roadmap/project.json:737`)** | Performance rank is **cosmetic only**; decoupled from dealer pricing (`car_database.json:3844`) and factory baseline (`L3856`). |
| **`AGENTS.md:13` & `09-02`** | Rarity, modifiers, and part quality stay strictly separate. Rarity and cosmetic finishes **never** increase mechanical performance (`statMult === 1.0`, matching `rarity_rolls: [1, 1]` at `parts_database.json:3-24`). |
| **`04-03` & `engine_swaps.json:126`** | Ordinary parts, swap engines, and cars remain directly purchasable with race cash (no level walls, no hard RNG paywalls). |
| **`09-05` & `11-03`** | Published odds must sum to exact `100.00%`; exhausted pools handled transparently; mobile touch (`>= 44px`), reduced motion, and color-independent tags required. |
| **`AGENTS.md:7-9`** | Keep Branch 09 research isolated in `research/09-rarity/`; do not silently promote into `game/` or alter `schema/*.schema.json` before owner approval. |

### 6.2 Open Owner Decisions (Require Explicit Owner Sign-Off Before `game/` Promotion)

| Gate ID | Feature(s) | Open Decision Question | Concrete Options for Owner |
|---|---|---|---|
| **`D-P10`** *(Roadmap Open)* | `09-05` | **Crate acquisition & monetization model** (`docs/PROJECT-ROADMAP.md:45,119`) | **A (Recommended):** Earned-only via racing milestones, achievements & cash/tokens (zero real-money crates; cleanest legal/platform path). **B:** Earned crates + optional cosmetic-only store crates (requires regional odds disclosure & age/platform compliance review before release). |
| **`09-01` Display** | `09-01` | **Legacy PR number visibility** (`roadmap/project.json:434-436`) | **A:** Remove visible `PR 100–999` completely and show Collector Rank + real HP/ET only. **B:** Retain `base_rating` as an informational-only badge. **C:** Replace with ET-bracket rating (`10-sec`, `9-sec`, etc.). |
| **`09-02` Mythic & Schema** | `09-02` | **6th tier (`Mythic`) catalog & schema adoption** (`docs/CATALOG-AUDIT-REGISTER.md:212,246`) | **A (Recommended):** Keep 5 base catalog tiers in `parts_database.json` / `engine_swaps.json` / `car_database.json`, and reserve `Mythic` (`#FF4D2E`) exclusively for **Cosmetic Finishes & Serialized Limited Editions** (zero disruption to existing 431 catalog records). **B:** Add `"mythic"` to `schema/*.schema.json` and promote halo Hypercars (`ferrari_f40`, `mclaren_720s`) & exotic swap engines (`eng_w16`, `eng_f1_v10`, `eng_l539`) to base Mythic. |
| **`09-02` Catalog Cleanup** | `09-02`, `09-05` | **Part `tier:rarity` decoupling & Engine Crate pool balance** (Catalog Findings A & B) | Decide whether to (1) decouple `part.rarity` from the 1:1 `part.tier` lockstep across 295 parts, (2) fix `eng_godzilla` (`T3` currently tagged `uncommon`), and (3) add 3–5 additional `common` swap engines so `Junkyard Crate`'s `70%` common weight does not land solely on `eng_sbc`. |
| **`09-03` Caps & Reruns** | `09-03` | **Limited Edition cap sizes, retirement windows & rerun policy** | Choose standard cap bands (e.g., `Mythic: 50–100`, `Legendary: 250–500`), quantity-limited vs seasonal time-limited retirement, and strict **never-rerun** vs **distinct Series-2 finish rerun** (preserving Series-1 serial scarcity). |
| **`09-04` Trade Attribution** | `09-04`, `10-03` | **Prestige credit for player-traded items** | **A (Recommended):** Traded items grant lifetime discovery once per account (capped by `discoveredKeys`) but display a `Traded` provenance tag instead of `Original Owner`. **B:** Only self-pulled/earned/crafted items grant Collector Prestige; marketplace trades count toward `ownedCollectionCount` only. |
| **`09-03` Phase 4 Server** | `09-03`, `10-03`, `10-06` | **Authoritative cross-account serial server (Phase 4 online)** | Defer online mint authority until Phase 4 (`D-P6` cloud save); require transactional `UNIQUE(edition_id, serial_number)` storage, server-side RNG seed/receipt audit log, and atomic escrow transfers before enabling marketplace trading (`10-03`). |
