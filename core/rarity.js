/* CINDER Branch 09: rarity, drop machines, pity, serialized editions and collector prestige.
   Rarity and finish are cosmetic. Nothing here changes a part or engine spec. Rarity only unlocks a craftsmanship prefix band
   in modifiers.js, and every number a prefix changes is listed on item.modifier. item.spec stays the exact catalog entry.

   Every outcome comes from effectiveOdds() plus the seeded generator held in state.rngState. Tape and reel
   visuals use a forked generator, so drawing or skipping them never changes a result.
   Prefixes also use a forked generator, so rolling, reforging or grading up never changes a later drop.
   Every crate drops parts and swap engines together. Body panels are cash-shop items and never drop or craft.
   In a browser, load modifiers.js first. Without it items carry modifier: null and the machine shop is closed.
   Serial numbers are unique within one state. A global production cap needs one server-owned state.
   Machines have no price. The caller charges for a spin unless drop.usedRespinToken is true. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./modifiers.js'));
  else root.CinderRarity = factory(root.CinderModifiers);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Mods) {
'use strict';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
const clone = value => JSON.parse(JSON.stringify(value));
const sum = values => values.reduce((a, b) => a + b, 0);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function fail(code, message) {
  const error = new RangeError(message);
  error.code = code;
  throw error;
}

// ---- Published tables ----

const RARITY_ORDER = freeze(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']);
const RARITIES = freeze(Object.fromEntries([
  ['common', '#8C96A0', 'Common', 'Gunmetal', '[COM]', 10, 20, 80],
  ['uncommon', '#4CB85A', 'Uncommon', 'Green', '[UNC]', 25, 45, 180],
  ['rare', '#3C82DC', 'Rare', 'Blue', '[RARE]', 60, 110, 420],
  ['epic', '#9A5BD8', 'Epic', 'Purple', '[EPIC]', 140, 260, 950],
  ['legendary', '#E8A93A', 'Legendary', 'Gold', '[LEG]', 320, 600, 2100],
  ['mythic', '#FF4D6D', 'Mythic', 'Ember-Crimson', '[MYTH]', 750, 1400, 4800]
].map(([id, color, label, swatchName, tag, prestige, salvageCredits, craftCost], i) =>
  [id, { id, color, label, swatchName, rank: i + 1, tag, prestige, statMult: 1, salvageCredits, craftCost }])));
const rankOf = rarity => RARITIES[rarity].rank;

// homeRarity is the top tier that can roll a finish. The third slot reel shows it as the finish's tier.
const FINISHES = freeze(Object.fromEntries([
  ['factory_cast', 'Factory Cast', ['common'], '#7D858D', 'As-cast surface with light tooling texture.'],
  ['satin_matte', 'Satin Matte', ['common', 'uncommon'], '#4A5058', 'Even low-sheen coating.'],
  ['brushed_billet', 'Brushed Billet', ['uncommon', 'rare'], '#C3CAD1', 'Fine parallel machining lines.'],
  ['anodized_ember', 'Anodized Ember', ['rare', 'epic'], '#E2592B', 'Deep orange anodizing.'],
  ['titanium_heat_blued', 'Titanium Heat-Blued', ['epic', 'legendary'], '#5B6FD6', 'Blue-to-purple heat tint.'],
  ['founders_gold_24k', '24K Founders Gold', ['legendary'], '#F2C14E', 'Polished gold plating.'],
  ['prismatic_carbon', 'Prismatic Carbon', ['legendary', 'mythic'], '#6FE3D6', 'Carbon weave under color-shift clear.'],
  ['serialized_mythic', 'Serialized Mythic', ['mythic'], '#FF4D6D', 'Numbered plate. Issued only with a serial.', true]
].map(([id, label, rarities, swatch, description, editionOnly = false]) =>
  [id, { id, label, rarities, homeRarity: rarities[rarities.length - 1], swatch, description, editionOnly, statMult: 1 }])));
const openFinishes = freeze(Object.fromEntries(RARITY_ORDER.map(r =>
  [r, Object.values(FINISHES).filter(f => !f.editionOnly && f.rarities.includes(r)).map(f => f.id)])));

// Every published weight is a whole number of thousandths, so a 1000-stop reel states the odds exactly.
const REEL_STOPS = 1000;
// Share of each tier's unserialized drops that are Crate Motors. The rarity roll comes first, so this never changes rarity odds.
const MOTOR_WEIGHT = freeze({ street_crate: 0.08, pro_crate: 0.10, vault_crate: 0.12 });
function machine(id, name, description, odds) {
  const stops = Object.fromEntries(Object.entries(odds).map(([r, p]) => [r, Math.round(p * REEL_STOPS)]));
  const oneIn = Object.fromEntries(Object.entries(odds).map(([r, p]) => [r, Math.round(100 / p) / 100]));
  return [id, { id, name, kind: 'unified', description, pityEnabled: true, motorWeight: MOTOR_WEIGHT[id], odds,
    virtualReel: { totalStops: REEL_STOPS, stops, oneIn } }];
}
const MACHINES = freeze(Object.fromEntries([
  machine('street_crate', 'Street Crate', 'Every tier, weighted toward everyday parts. 8% Crate Motors.',
    { common: 0.58, uncommon: 0.27, rare: 0.105, epic: 0.035, legendary: 0.009, mythic: 0.001 }),
  machine('pro_crate', 'Pro Crate', 'No Common items. Better odds from Rare up. 10% Crate Motors.',
    { uncommon: 0.42, rare: 0.35, epic: 0.16, legendary: 0.062, mythic: 0.008 }),
  machine('vault_crate', 'Vault Crate', 'Rare or better on every spin. 12% Crate Motors.',
    { rare: 0.44, epic: 0.36, legendary: 0.165, mythic: 0.035 })
]));

// Counters hold dry spins so far. softFrom adds softStep (probability points) to the tier-or-better chance,
// growing by softStep per further dry spin. At hardAt the next spin is guaranteed.
const PITY_RULES = freeze({
  rare: { counter: 'sinceRare', softFrom: 3, softStep: 0.20, hardAt: 4 },
  epic: { counter: 'sinceEpic', softFrom: 7, softStep: 0.08, hardAt: 11 },
  legendary: { counter: 'sinceLegendary', softFrom: 24, softStep: 0.025, hardAt: 39 }
});

// Once a tier is rolled and has an open edition, this is the chance that the drop is that numbered edition.
const EDITION_CHANCE = freeze({ common: 0.1, uncommon: 0.1, rare: 0.1, epic: 0.1, legendary: 0.1, mythic: 1 });

// Three matching reel tiers pay one of these. Rewards are only Craft Credits or respin tokens.
const JACKPOTS = freeze({
  common: { kind: 'credits', amount: 5, label: '+5 Craft Credits' },
  uncommon: { kind: 'credits', amount: 15, label: '+15 Craft Credits' },
  rare: { kind: 'respin', amount: 1, label: 'Free Respin Token' },
  epic: { kind: 'credits', amount: 150, label: '+150 Craft Credits' },
  legendary: { kind: 'credits', amount: 500, label: '+500 Craft Credits' },
  mythic: { kind: 'credits', amount: 1500, label: '+1500 Craft Credits' }
});

const TAPE_LENGTH = 56, WINNER_INDEX = 44, STRIP_LENGTH = 24, STRIP_STOP_INDEX = 20, HISTORY_LIMIT = 50;

// Mythic editions are numbered finishes on real Legendary catalog items.
function defaultEditions() {
  return [
    { id: 'ed_colossus_ember', name: 'Colossus Ember Series', kind: 'parts', itemId: 'turbo_kt_94_colossus',
      rarity: 'mythic', finishId: 'serialized_mythic', cap: 25, issued: 0 },
    { id: 'ed_apex_pro_signature', name: 'Apex-Pro Signature Series', kind: 'parts', itemId: 'ecu_pro_mod_multi_map_ecu',
      rarity: 'mythic', finishId: 'serialized_mythic', cap: 50, issued: 0 },
    { id: 'ed_founders_block', name: 'Founders Billet Block', kind: 'parts', itemId: 'internals_billet_race_block',
      rarity: 'legendary', finishId: 'founders_gold_24k', cap: 100, issued: 0 },
    { id: 'ed_founders_v10', name: 'Founders V10', kind: 'engines', itemId: 'eng_f1_v10',
      rarity: 'legendary', finishId: 'founders_gold_24k', cap: 50, issued: 0 }
  ];
}

function initialState(seed = 1, opts = {}) {
  if (!Number.isFinite(seed)) fail('BAD_SEED', 'Seed must be a finite number');
  return {
    seed, rngState: seed >>> 0, cash: opts.cash ?? 10000, credits: opts.credits ?? 600, respinTokens: 0, totalSpins: 0,
    sinceRare: 0, sinceEpic: 0, sinceLegendary: 0, nextInstanceNum: 1,
    discoveredIds: [], discoveredRarity: {}, // Tier at first discovery, keyed like discoveredIds.
    owned: [], duplicatesSalvaged: 0, salvageCreditsEarned: 0, reforges: 0, gradeUps: 0, jackpots: 0, history: [],
    editions: opts.editions ? clone(opts.editions) : defaultEditions()
  };
}

// ---- Seeded generator ----

function mulberry32(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    state: () => a
  };
}
// Separate { uPick, uBand } draws per item and shop visit. They read the seed but never move rngState, so drop odds cannot shift.
function modifierDraw(s, instanceNum, visit) {
  let h = 0x43494E44;
  for (const part of [s.seed >>> 0, instanceNum, visit]) {
    h = Math.imul(h ^ part, 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    h ^= h >>> 16;
  }
  const rng = mulberry32(h);
  return { uPick: rng.next(), uBand: rng.next() };
}
const at = (list, u) => list[Math.floor(u * list.length)];
function pickWeighted(weights, u) {
  let left = 0, last = null;
  for (const r of RARITY_ORDER) if (weights[r] > 0) left += weights[r];
  left *= u;
  for (const r of RARITY_ORDER) if (weights[r] > 0) {
    if ((left -= weights[r]) < 0) return r;
    last = r;
  }
  return last; // Reached only by floating-point rounding.
}

// ---- Catalog access ----

const CRATE_MOTOR = 'crate_motor';
const categoryOf = (entry, kind) => kind === 'engines' ? CRATE_MOTOR : entry.category;
const nameOf = (entry, kind) => kind === 'engines' ? entry.game_name : entry.name;
function categoryLabel(category) {
  if (category === 'ecu') return 'ECU';
  return category.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
const kindOf = kind => ({ part: 'parts', parts: 'parts', engine: 'engines', engines: 'engines' })[kind]
  || fail('UNKNOWN_KIND', 'Unknown item kind ' + kind);
// The same rule as modifiers.js, kept here so body panels stay out even when that file is not loaded. The tests compare the two.
const BODY_SLOTS = ['hood', 'trunk', 'doors', 'bumpers', 'windows', 'interior', 'scoop'];
const isEligible = Mods ? Mods.isDropEligible
  : (entry, kind) => kind === 'engines' || !(entry.subcategory === 'weight_reduction' && BODY_SLOTS.includes(entry.slot));
// The catalogs stop at Legendary, so Mythic is an edition grade over Legendary items until native ones exist.
function poolsOf(catalog, kind) {
  const pools = Object.fromEntries(RARITY_ORDER.map(r => [r, []]));
  for (const entry of Object.values((catalog && catalog[kind]) || {})) {
    if (own(pools, entry.rarity) && isEligible(entry, kind)) pools[entry.rarity].push(entry);
  }
  if (!pools.mythic.length) pools.mythic = pools.legendary;
  return pools;
}
const KINDS = ['parts', 'engines'];
const cratePools = catalog => ({ parts: poolsOf(catalog, 'parts'), engines: poolsOf(catalog, 'engines') });
function machineOf(id) {
  return own(MACHINES, id) ? MACHINES[id] : fail('UNKNOWN_MACHINE', 'Unknown machine ' + id);
}

// ---- Odds ----

/* What each tier can currently pay. The roll, the visuals and the published odds all read this.
   items holds the parts and the engines separately. motorWeight is the engine share of a drop that is not an edition:
   the crate's own weight, or 0 or 1 when only one kind is available. */
function tiersOf(m, editions, opts, pools) {
  return Object.fromEntries(Object.keys(m.odds).map(rarity => {
    const all = editions.filter(e => KINDS.includes(e.kind) && e.rarity === rarity);
    const itemOf = e => pools && pools[e.kind][rarity].find(p => p.id === e.itemId);
    let items = { parts: pools ? pools.parts[rarity] : [], engines: pools ? pools.engines[rarity] : [] };
    const isEmpty = lists => !lists.parts.length && !lists.engines.length;
    let open = all.filter(e => e.issued < e.cap && (!pools || itemOf(e)));
    const editionRequired = !!opts.requireEdition && all.length > 0;
    const reason = pools && isEmpty(items) ? 'empty_pool'
      : editionRequired && !open.length ? 'editions_exhausted' : null;
    let categoryFallback = false;
    if (opts.category && pools) {
      const openMatches = open.filter(e => categoryOf(itemOf(e), e.kind) === opts.category);
      const matches = Object.fromEntries(KINDS.map(k => [k, items[k].filter(p => categoryOf(p, k) === opts.category)]));
      categoryFallback = editionRequired ? !openMatches.length : isEmpty(matches);
      if (!categoryFallback) {
        items = matches;
        open = openMatches;
      }
    }
    const motorWeight = !pools || items.parts.length && items.engines.length ? m.motorWeight : items.engines.length ? 1 : 0;
    return [rarity, { items, open, reason, categoryFallback, motorWeight,
      editionChance: !open.length ? 0 : editionRequired ? 1 : EDITION_CHANCE[rarity] }];
  }));
}

// Reel weights with unavailable tiers taken out, so the visuals never show a prize that cannot drop.
function reelWeights(m, tiers) {
  return Object.fromEntries(Object.entries(m.virtualReel.stops).map(([r, n]) => [r, tiers[r].reason ? 0 : n]));
}

function oddsFor(m, state, tiers, opts) {
  const baseOdds = { ...m.odds }, exhausted = [], softPity = [], pityUnavailable = [];
  let odds = { ...m.odds }, pityTriggered = null;
  const tierIds = Object.keys(odds);
  for (const r of tierIds) if (tiers[r].reason) {
    exhausted.push({ rarity: r, reason: tiers[r].reason, redistributedPct: m.odds[r] * 100 });
    odds[r] = 0;
  }
  const normalize = () => {
    const mass = sum(Object.values(odds));
    odds = Object.fromEntries(tierIds.map(r => [r, odds[r] / mass]));
  };
  if (exhausted.length === tierIds.length) fail('MACHINE_EMPTY', m.id + ' has no available tier');
  if (exhausted.length) normalize();

  if (m.pityEnabled && opts.pity !== false) {
    // Ascending order: raising a higher tier never lowers the chance of meeting a lower guarantee.
    for (const [rarity, rule] of Object.entries(PITY_RULES)) {
      const since = state[rule.counter] || 0;
      if (since < rule.softFrom) continue;
      const above = tierIds.filter(r => rankOf(r) >= rankOf(rarity)), below = tierIds.filter(r => rankOf(r) < rankOf(rarity));
      const from = sum(above.map(r => odds[r])), rest = sum(below.map(r => odds[r]));
      if (!rest) continue; // Already certain.
      if (!from) { pityUnavailable.push(rarity); continue; }
      const hard = since >= rule.hardAt;
      const to = hard ? 1 : Math.min(1, from + rule.softStep * (since - rule.softFrom + 1));
      for (const r of above) odds[r] *= to / from;
      for (const r of below) odds[r] *= (1 - to) / rest;
      normalize();
      if (hard) pityTriggered = rarity;
      else softPity.push({ rarity, since, bonusPct: (to - from) * 100, from, to });
    }
  }

  // Chance that a drop of each tier is a Crate Motor, numbered editions included.
  const motorByRarity = Object.fromEntries(tierIds.map(r => {
    const { open, editionChance, motorWeight, reason } = tiers[r];
    const editionShare = open.length ? open.filter(e => e.kind === 'engines').length / open.length : 0;
    return [r, reason ? 0 : editionChance * editionShare + (1 - editionChance) * motorWeight];
  }));
  return { odds, baseOdds, total: 1, pityTriggered, softPity, exhausted, pityUnavailable,
    editionChance: Object.fromEntries(tierIds.map(r => [r, tiers[r].editionChance])),
    motorChance: { total: sum(tierIds.map(r => odds[r] * motorByRarity[r])), byRarity: motorByRarity } };
}

// Chance that all three reel tiers match: rarity roll, category badge and finish.
function jackpotChanceOf(m, tiers, odds) {
  const reel = reelWeights(m, tiers), reelTotal = sum(Object.values(reel));
  const homeShare = (finishIds, r) => finishIds.filter(id => FINISHES[id].homeRarity === r).length / (finishIds.length || 1);
  return sum(Object.keys(odds).map(r => odds[r] * reel[r] / reelTotal
    * (tiers[r].editionChance * homeShare(tiers[r].open.map(e => e.finishId), r)
      + (1 - tiers[r].editionChance) * homeShare(openFinishes[r], r))));
}

/* The exact odds of the next spin. Pass opts.catalog to also detect empty tiers and category-limited editions.
   opts.requireEdition: a tier with editions drops only numbered copies and closes once they are all issued.
   Tiers that never had an edition are unaffected.
   motorChance.total is the chance of a Crate Motor on this spin. motorChance.byRarity is that chance once the tier is known. */
function effectiveOdds(machineId, state, editions, opts = {}) {
  const m = machineOf(machineId), s = state || {};
  const tiers = tiersOf(m, editions || s.editions || [], opts, opts.catalog ? cratePools(opts.catalog) : null);
  const result = oddsFor(m, s, tiers, opts);
  return { ...result, jackpotChance: jackpotChanceOf(m, tiers, result.odds) };
}

// ---- Spinning ----

const keyOf = (itemId, finishId) => itemId + '::' + finishId;

function pickPrize(tier, rarity, pools, uEdition, uMotor, uItem, uFinish) {
  if (uEdition < tier.editionChance) {
    const edition = at(tier.open, uItem);
    return { kind: edition.kind, entry: pools[edition.kind][rarity].find(p => p.id === edition.itemId), finishId: edition.finishId, edition };
  }
  const kind = uMotor < tier.motorWeight ? 'engines' : 'parts';
  return { kind, entry: at(tier.items[kind], uItem), finishId: at(openFinishes[rarity], uFinish), edition: null };
}
function makeCard(rarity, { kind, entry, finishId }, edition) {
  return { itemId: entry.id, kind, name: nameOf(entry, kind), category: categoryOf(entry, kind), rarity, finishId,
    finishLabel: FINISHES[finishId].label, color: RARITIES[rarity].color, tag: RARITIES[rarity].tag, edition };
}
const categoryStop = (category, tier) => ({ kind: 'category', value: category, label: categoryLabel(category), tier });
const rarityStop = r => ({ kind: 'rarity', value: r, label: RARITIES[r].label, tier: r });
const finishStop = id => ({ kind: 'finish', value: id, label: FINISHES[id].label, tier: FINISHES[id].homeRarity });

// Neighbors are fresh honest draws. Only an adjacent repeat of the same item is redrawn. The redraw keeps the tier and the
// part, motor or edition result, so the tape shows Crate Motors exactly as often as they drop.
function buildVisuals(m, pools, tiers, winnerCard, reels, rng) {
  const weights = reelWeights(m, tiers);
  const neighbor = (previous, next) => {
    const rarity = pickWeighted(weights, rng.next());
    const uEdition = rng.next(), uMotor = rng.next();
    let prize;
    for (let tries = 0; tries < 6; tries++) {
      prize = pickPrize(tiers[rarity], rarity, pools, uEdition, uMotor, rng.next(), rng.next());
      if (prize.entry.id !== previous && prize.entry.id !== next) break;
    }
    const e = prize.edition;
    return makeCard(rarity, prize, e && { editionId: e.id, serial: null, cap: e.cap });
  };
  const tape = [];
  for (let i = 0; i < TAPE_LENGTH; i++) {
    tape.push(i === WINNER_INDEX ? clone(winnerCard)
      : neighbor(i && tape[i - 1].itemId, i === WINNER_INDEX - 1 && winnerCard.itemId));
  }
  const strip = (stop, make) => Array.from({ length: STRIP_LENGTH }, (_, i) => i === STRIP_STOP_INDEX ? { ...stop } : make());
  const strips = [
    strip(reels[0], () => categoryStop(neighbor().category, pickWeighted(weights, rng.next()))),
    strip(reels[1], () => rarityStop(pickWeighted(weights, rng.next()))),
    strip(reels[2], () => finishStop(neighbor().finishId))
  ];
  return { tape, strips };
}

function discover(s, itemId, finishId, rarity) {
  const key = keyOf(itemId, finishId);
  if (s.discoveredIds.includes(key)) return false;
  s.discoveredIds.push(key);
  s.discoveredRarity[key] = rarity;
  return true;
}
function creditSalvage(s, items, duplicates) {
  const credits = sum(items.map(i => RARITIES[i.rarity].salvageCredits));
  s.credits += credits;
  s.salvageCreditsEarned += credits;
  s.duplicatesSalvaged += duplicates;
  return credits;
}
const sameKey = (a, b) => a.itemId === b.itemId && a.finishId === b.finishId;
const scoreOf = item => Mods ? Mods.scoreModifier(item.modifier) : 0;
const bandRank = band => own(RARITIES, band) ? rankOf(band) : 0;
const bandRankOf = item => item.modifier ? bandRank(item.modifier.band) : 0;
// A sleeper counts as the tier of its prefix, so a plain copy never replaces it.
const keepRankOf = item => Math.max(rankOf(item.rarity), bandRankOf(item));
function firstModifier(s, entry, kind, rarity, instanceNum) {
  if (!Mods) return null;
  const { uPick, uBand } = modifierDraw(s, instanceNum, 0);
  return Mods.rollModifier(entry, kind, rarity, uPick, uBand);
}

const catalogFields = entry => ({ catalogRarity: entry.rarity, statMult: 1, spec: clone(entry) });

// Decides an outcome using exactly six draws. Changes only the generator, pity counters and edition counts.
function rollOutcome(s, m, pools, opts) {
  const tiers = tiersOf(m, s.editions, opts, pools), odds = oddsFor(m, s, tiers, opts);
  const rng = mulberry32(s.rngState), u = Array.from({ length: 6 }, () => rng.next());
  s.rngState = rng.state();
  s.totalSpins++;
  const rarity = pickWeighted(odds.odds, u[0]);
  const prize = pickPrize(tiers[rarity], rarity, pools, u[1], u[2], u[3], u[4]);
  let serial = null;
  if (prize.edition) serial = { editionId: prize.edition.id, serial: ++prize.edition.issued, cap: prize.edition.cap };
  // Pity counts only spins that pity can affect. All three crates share the counters.
  if (m.pityEnabled && opts.pity !== false) for (const [r, rule] of Object.entries(PITY_RULES)) {
    s[rule.counter] = rankOf(rarity) >= rankOf(r) ? 0 : s[rule.counter] + 1;
  }
  return { tiers, odds, rarity, prize, serial, roll: u[0], uBadge: u[5] };
}

function spinInto(s, m, pools, opts) {
  const usedRespinToken = !!opts.useRespinToken;
  if (usedRespinToken) {
    if (s.respinTokens < 1) fail('NO_RESPIN_TOKEN', 'No respin token available');
    s.respinTokens--;
  }
  // Visuals need the tiers as they stood before this spin issued a serial.
  const before = opts.visuals === false ? null : tiersOf(m, clone(s.editions), opts, pools);
  const { tiers, odds, rarity, prize, serial, roll, uBadge } = rollOutcome(s, m, pools, opts);
  const instanceNum = s.nextInstanceNum++, modifier = firstModifier(s, prize.entry, prize.kind, rarity, instanceNum);
  // Only the winning card names a prefix. Tape neighbors have none because they were never rolled.
  const card = { ...makeCard(rarity, prize, serial), modifier, reforgeCount: 0 };
  const instance = { instanceId: 'item-' + instanceNum, itemId: card.itemId, kind: card.kind, name: card.name,
    category: card.category, rarity, finishId: card.finishId, edition: serial && { ...serial }, source: m.id,
    modifier: clone(modifier), reforgeCount: 0 };

  const badge = pickWeighted(reelWeights(m, tiers), uBadge); // Independent tier badge on the category reel.
  const reels = [categoryStop(card.category, badge), rarityStop(rarity), finishStop(card.finishId)];
  const matchCount = Math.max(...reels.map(a => reels.filter(b => b.tier === a.tier).length));
  const jackpot = matchCount === 3 ? { ...JACKPOTS[rarity] } : null;
  if (jackpot) {
    s.jackpots++;
    if (jackpot.kind === 'credits') s.credits += jackpot.amount;
    else s.respinTokens += jackpot.amount;
  }

  const isNewDiscovery = discover(s, card.itemId, card.finishId, rarity);
  // A better prefix is not a duplicate, so auto-salvage never destroys the best roll. It never takes a sleeper at all.
  const sleeper = !!modifier && modifier.upRolled;
  const duplicate = !sleeper && s.owned.some(i => sameKey(i, instance) && keepRankOf(i) >= rankOf(rarity)
    && (i.edition || rankOf(i.rarity) > rankOf(rarity) || scoreOf(i) >= scoreOf(instance)));
  let autoSalvaged = null;
  if (opts.autoSalvageDuplicates && duplicate && !serial) autoSalvaged = { credits: creditSalvage(s, [instance], 1) };
  else s.owned.push(instance);
  s.history.push({ spin: s.totalSpins, machineId: m.id, itemId: card.itemId, finishId: card.finishId, rarity,
    edition: serial && { ...serial }, pityTriggered: odds.pityTriggered });
  if (s.history.length > HISTORY_LIMIT) s.history.splice(0, s.history.length - HISTORY_LIMIT);

  const visuals = before ? buildVisuals(m, pools, before, card, reels, mulberry32(s.rngState ^ 0x9E3779B9)) : { tape: null, strips: null };
  return {
    machineId: m.id, spin: s.totalSpins, roll, rarity, odds: { ...odds, jackpotChance: jackpotChanceOf(m, tiers, odds.odds) },
    item: { instanceId: instance.instanceId, ...card, ...catalogFields(prize.entry) },
    isNewDiscovery, prestigeGained: isNewDiscovery ? RARITIES[rarity].prestige : 0,
    autoSalvaged, usedRespinToken, categoryFallback: tiers[rarity].categoryFallback,
    tape: visuals.tape, winnerIndex: WINNER_INDEX,
    reels: { reels, strips: visuals.strips, stopIndex: STRIP_STOP_INDEX,
      tease: reels[0].tier === reels[1].tier && rankOf(rarity) >= RARITIES.rare.rank, matchCount, jackpot }
  };
}

/* opts: pity, category, requireEdition, autoSalvageDuplicates, useRespinToken,
   visuals (false skips the tape and strips without changing any outcome). */
function spinBatch(catalog, machineId, state, count, opts = {}) {
  const m = machineOf(machineId);
  if (!Number.isInteger(count) || count < 1) fail('BAD_COUNT', 'Spin count must be a positive integer');
  const pools = cratePools(catalog), next = clone(state), drops = [];
  for (let i = 0; i < count; i++) drops.push(spinInto(next, m, pools, opts));
  return { drops, state: next };
}
function spin(catalog, machineId, state, opts = {}) {
  const batch = spinBatch(catalog, machineId, state, 1, opts);
  return { drop: batch.drops[0], state: batch.state };
}

// ---- Inventory ----

// Discoveries stay when an item is salvaged. A salvaged serial is retired, never issued again.
function salvageItem(state, instanceId) {
  const next = clone(state), index = next.owned.findIndex(i => i.instanceId === instanceId);
  if (index < 0) return { state: next, creditsAwarded: 0, salvaged: null };
  const [salvaged] = next.owned.splice(index, 1);
  const creditsAwarded = creditSalvage(next, [salvaged], next.owned.some(i => sameKey(i, salvaged)) ? 1 : 0);
  return { state: next, creditsAwarded, salvaged };
}

// Keeps every serialized copy. Without one, keeps the copy whose rarity or prefix band is highest, then the best prefix,
// then the higher rarity, then the oldest.
function betterCopy(a, b) {
  if (a.edition || b.edition) return !!a.edition - !!b.edition;
  return keepRankOf(a) - keepRankOf(b) || scoreOf(a) - scoreOf(b) || rankOf(a.rarity) - rankOf(b.rarity);
}
function salvageDuplicates(state) {
  const next = clone(state), kept = new Map();
  for (const item of next.owned) {
    const key = keyOf(item.itemId, item.finishId), best = kept.get(key);
    if (!best || betterCopy(item, best) > 0) kept.set(key, item);
  }
  const keep = i => i.edition || kept.get(keyOf(i.itemId, i.finishId)) === i;
  const salvaged = next.owned.filter(i => !keep(i));
  next.owned = next.owned.filter(keep);
  return { state: next, creditsAwarded: creditSalvage(next, salvaged, salvaged.length), salvaged };
}

const entryOf = (catalog, kind, itemId) => Object.values((catalog && catalog[kind]) || {}).find(p => p.id === itemId);

function craftItem(catalog, state, { itemId, finishId, rarity, kind } = {}) {
  const kinds = kind ? [kindOf(kind)] : KINDS;
  const found = kinds.map(k => ({ k, entry: entryOf(catalog, k, itemId) })).find(f => f.entry);
  if (!found) fail('UNKNOWN_ITEM', 'Unknown item ' + itemId);
  const { k, entry } = found, tier = rarity || entry.rarity;
  if (!isEligible(entry, k)) fail('EXCLUDED_FROM_RARITY', itemId + ' is a body panel. Body panels have no rarity and cannot be crafted');
  if (!own(RARITIES, tier) || !poolsOf(catalog, k)[tier].includes(entry)) {
    fail('INVALID_RARITY', itemId + ' cannot be crafted as ' + tier);
  }
  if (!openFinishes[tier].includes(finishId)) fail('INVALID_FINISH', finishId + ' cannot be crafted as ' + tier);
  const cost = RARITIES[tier].craftCost;
  if (state.credits < cost) fail('INSUFFICIENT_CREDITS', 'Needs ' + cost + ' Craft Credits');
  const next = clone(state);
  next.credits -= cost;
  const instanceNum = next.nextInstanceNum++;
  const item = { instanceId: 'item-' + instanceNum, itemId, kind: k, name: nameOf(entry, k),
    category: categoryOf(entry, k), rarity: tier, finishId, edition: null, source: 'craft',
    modifier: firstModifier(next, entry, k, tier, instanceNum), reforgeCount: 0 };
  next.owned.push(item);
  discover(next, itemId, finishId, tier);
  return { state: next, item: { ...clone(item), ...catalogFields(entry) } };
}

// ---- Machine shop ----

// A copy of the state plus the owned item and its catalog entry, for one shop visit.
function shopVisit(catalog, state, instanceId) {
  if (!Mods) fail('MODIFIERS_UNAVAILABLE', 'Load modifiers.js before rarity.js to use the machine shop');
  const next = clone(state), item = next.owned.find(i => i.instanceId === instanceId);
  if (!item) fail('UNKNOWN_INSTANCE', 'No owned item ' + instanceId);
  const entry = entryOf(catalog, item.kind, item.itemId) || fail('UNKNOWN_ITEM', 'Unknown item ' + item.itemId);
  // A panel in an older save can still be salvaged.
  if (!isEligible(entry, item.kind)) fail('EXCLUDED_FROM_RARITY', item.itemId + ' is a body panel and has no prefix to work on');
  return { next, item, entry, previousModifier: item.modifier || null };
}
// Saves from before the machine shop have no cash, so they start at zero here.
function pay(s, price) {
  for (const [currency, code, unit] of [['cash', 'INSUFFICIENT_CASH', 'cash'], ['credits', 'INSUFFICIENT_CREDITS', 'Craft Credits']]) {
    if ((s[currency] || 0) < (price[currency] || 0)) fail(code, 'Needs ' + price[currency] + ' ' + unit);
  }
  for (const currency of Object.keys(price)) s[currency] = (s[currency] || 0) - price[currency];
}
const shopDraw = (s, item) => modifierDraw(s, Number(item.instanceId.replace(/\D/g, '')), s.reforges + s.gradeUps);

/* Rolls a different prefix with the item's own UPROLL_ODDS. opts.currency: 'cash' (default) or 'credits'.
   A sleeper prefix is not protected here. downgradedUpRoll is true when the visit replaced one with a lower band.
   Serialized items can be reforged. Rarity, finish, serial and prestige never change. */
function reforgeItem(catalog, state, instanceId, opts = {}) {
  const currency = opts.currency ?? 'cash';
  if (currency !== 'cash' && currency !== 'credits') fail('UNKNOWN_CURRENCY', 'Unknown currency ' + currency);
  const { next, item, entry, previousModifier } = shopVisit(catalog, state, instanceId);
  const cost = { [currency]: Mods.reforgeCost(entry, item.rarity, RARITIES[item.rarity].salvageCredits)[currency] };
  pay(next, cost);
  next.reforges = (next.reforges || 0) + 1;
  next.gradeUps = next.gradeUps || 0;
  const { uPick, uBand } = shopDraw(next, item), previousRank = bandRankOf(item);
  item.modifier = Mods.reforgeModifier(entry, item.kind, item.rarity, previousModifier && previousModifier.id, uPick, uBand);
  const downgradedUpRoll = previousRank > rankOf(item.rarity) && bandRankOf(item) < previousRank;
  item.reforgeCount = (item.reforgeCount || 0) + 1;
  return { state: next, item: { ...clone(item), ...catalogFields(entry) }, cost, previousModifier, downgradedUpRoll, prestigeGained: 0 };
}

/* Raises an unserialized item one rarity and rolls a fresh prefix there, up to Legendary. Costs cash and Craft Credits.
   A sleeper prefix already in the new band or above is kept as it is, and keptUpRoll is true.
   The finish stays, even one the new rarity cannot drop, so the discovery key is unchanged and no prestige is earned.
   Every step costs more Craft Credits than it adds to the salvage value. */
function gradeUpItem(catalog, state, instanceId) {
  const { next, item, entry, previousModifier } = shopVisit(catalog, state, instanceId);
  if (item.edition) fail('EDITION_LOCKED', 'Serialized items cannot be graded up');
  const info = Mods.gradeUpInfo(item.rarity) || fail('MAX_GRADE', RARITIES[item.rarity].label + ' is the highest grade the shop can make');
  const from = item.rarity, cost = { cash: info.cash, credits: info.credits };
  pay(next, cost);
  next.gradeUps = (next.gradeUps || 0) + 1;
  next.reforges = next.reforges || 0;
  item.rarity = info.to;
  const keptUpRoll = bandRankOf(item) >= rankOf(item.rarity), { uPick, uBand } = shopDraw(next, item);
  item.modifier = keptUpRoll ? Mods.markUpRoll(previousModifier, item.rarity) : Mods.rollModifier(entry, item.kind, item.rarity, uPick, uBand);
  return { state: next, item: { ...clone(item), ...catalogFields(entry) }, from, to: info.to, cost, previousModifier, keptUpRoll, prestigeGained: 0 };
}

function prestigeSummary(state) {
  const byRarity = Object.fromEntries(RARITY_ORDER.map(r => [r, { discoveries: 0, prestige: 0, owned: 0 }]));
  const discoveries = new Set(state.discoveredIds);
  for (const key of discoveries) {
    // Without a recorded tier, use the finish's lowest one so prestige is never overstated.
    const finish = FINISHES[key.split('::')[1]];
    const r = (state.discoveredRarity || {})[key] || (finish ? finish.rarities[0] : 'common');
    byRarity[r].discoveries++;
    byRarity[r].prestige += RARITIES[r].prestige;
  }
  for (const item of state.owned) byRarity[item.rarity].owned++;
  return {
    lifetimeDiscoveries: discoveries.size, lifetimePrestige: sum(Object.values(byRarity).map(r => r.prestige)),
    ownedCount: state.owned.length, ownedUniqueCount: new Set(state.owned.map(i => keyOf(i.itemId, i.finishId))).size,
    duplicatesSalvaged: state.duplicatesSalvaged, salvageCreditsEarned: state.salvageCreditsEarned,
    jackpots: state.jackpots, byRarity
  };
}

/* Runs the live outcome code without inventory or visuals. empirical, published and expected are fractions.
   published is the machine's base table. expected averages the odds actually used, so it includes pity.
   Compare maxErrorPct (percentage points) when pity is off, and maxExpectedErrorPct when it is on.
   motorRate is the share of drops that were Crate Motors. expectedMotorRate averages motorChance.total, so it includes editions.
   motorRateByRarity is null for a tier that never dropped. */
function runOddsAudit(catalog, machineId, spins = 10000, seed = 1, opts = {}) {
  const m = machineOf(machineId), tierIds = Object.keys(m.odds);
  if (!Number.isInteger(spins) || spins < 1) fail('BAD_COUNT', 'Spin count must be a positive integer');
  const s = initialState(seed, { editions: opts.editions }), pools = cratePools(catalog);
  const zero = () => Object.fromEntries(tierIds.map(r => [r, 0]));
  const counts = zero(), motorCounts = zero(), expected = zero(), pityTriggers = { rare: 0, epic: 0, legendary: 0 };
  const hits = { epic: 0, legendary: 0 }, last = { epic: 0, legendary: 0 };
  let expectedMotorRate = 0;
  for (let i = 1; i <= spins; i++) {
    const { rarity, odds, prize } = rollOutcome(s, m, pools, opts);
    counts[rarity]++;
    if (prize.kind === 'engines') motorCounts[rarity]++;
    expectedMotorRate += odds.motorChance.total / spins;
    for (const r of tierIds) expected[r] += odds.odds[r] / spins;
    if (odds.pityTriggered) pityTriggers[odds.pityTriggered]++;
    for (const r of ['epic', 'legendary']) if (rankOf(rarity) >= rankOf(r)) { hits[r]++; last[r] = i; }
  }
  const empirical = Object.fromEntries(tierIds.map(r => [r, counts[r] / spins]));
  const worst = target => Math.max(...tierIds.map(r => Math.abs(empirical[r] - target[r]) * 100));
  const motorRate = sum(Object.values(motorCounts)) / spins;
  const mean = r => hits[r] ? last[r] / hits[r] : null; // Mean gap between tier-or-better hits.
  return {
    machineId, spins, seed, pity: m.pityEnabled && opts.pity !== false, counts, empirical, published: { ...m.odds }, expected,
    maxErrorPct: worst(m.odds), maxExpectedErrorPct: worst(expected), pityTriggers,
    motorWeight: m.motorWeight, motorRate, expectedMotorRate, motorErrorPct: Math.abs(motorRate - expectedMotorRate) * 100, motorCounts,
    motorRateByRarity: Object.fromEntries(tierIds.map(r => [r, counts[r] ? motorCounts[r] / counts[r] : null])),
    meanSpinsToEpic: mean('epic'), meanSpinsToLegendary: mean('legendary'),
    totalEmpiricalPct: sum(Object.values(counts)) / spins * 100
  };
}

return { RARITY_ORDER, RARITIES, FINISHES, MOTOR_WEIGHT, MACHINES, PITY_RULES, EDITION_CHANCE, JACKPOTS,
  TAPE_LENGTH, WINNER_INDEX, defaultEditions, initialState, effectiveOdds, spin, spinBatch,
  salvageItem, salvageDuplicates, craftItem, reforgeItem, gradeUpItem, prestigeSummary, runOddsAudit };
});
