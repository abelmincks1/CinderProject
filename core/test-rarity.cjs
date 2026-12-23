'use strict';
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const R = require('./rarity.js'), M = require('./modifiers.js');
const crypto = require('node:crypto');
const partsDb = require('../game/data/parts_database.json'), swaps = require('../game/data/engine_swaps.json');
const catalog = { parts: partsDb.parts, engines: swaps.engines };
const catalogBefore = JSON.stringify(catalog);
const { RARITY_ORDER, RARITIES, FINISHES, MACHINES, PITY_RULES } = R;
const machineIds = Object.keys(MACHINES);
const isPanel = e => e.subcategory === 'weight_reduction' && ['hood', 'trunk', 'doors', 'bumpers', 'windows', 'interior', 'scoop'].includes(e.slot);
const panels = catalog.parts.filter(isPanel), engineIds = new Set(catalog.engines.map(e => e.id));
const byId = new Map([...catalog.parts, ...catalog.engines].map(e => [e.id, e]));
const total = odds => Object.values(odds).reduce((a, b) => a + b, 0);
const close = (a, b, eps = 1e-9, message) => assert.ok(Math.abs(a - b) < eps, message || `${a} != ${b}`);
const atLeast = (odds, tier) => total(Object.fromEntries(Object.entries(odds).filter(([r]) => RARITIES[r].rank >= RARITIES[tier].rank)));
const code = expected => error => error.code === expected;
const with_ = (changes, seed = 1, opts) => ({ ...R.initialState(seed, opts), ...changes });
function deepFrozen(o) { return !o || typeof o !== 'object' || (Object.isFrozen(o) && Object.values(o).every(deepFrozen)); }
let count = 0;
function test(name, fn) { fn(); console.log('PASS', name); count++; }

// ---- 1. Isolation ----

test('empty vm context runs the whole API with no host, clock or Math.random access', () => {
  const source = fs.readFileSync(require.resolve('./rarity.js'), 'utf8');
  // The CommonJS header may load the prefix tables. Nothing else may be required.
  const header = "factory(require('./modifiers.js'))";
  assert.equal(source.split(header).length, 2);
  assert.doesNotMatch(source.replace(header, ''), /\brequire\s*\(|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|\bprocess\b|\bfs\b|\bconsole\b|localeCompare/);
  const box = vm.createContext({});
  vm.runInContext('delete globalThis.Date; Math.random = () => { throw new Error("Math.random used"); };', box);
  vm.runInContext(fs.readFileSync(require.resolve('./modifiers.js'), 'utf8'), box);
  vm.runInContext(source, box);
  const V = box.CinderRarity;
  assert.deepEqual(Object.keys(V), Object.keys(R));
  const run = A => {
    const batch = A.spinBatch(catalog, 'pro_crate', A.initialState(77), 30, { autoSalvageDuplicates: true });
    const crafted = A.craftItem(catalog, { ...batch.state, credits: 9999 }, { itemId: 'ecu_pro_mod_multi_map_ecu', finishId: 'prismatic_carbon' });
    return JSON.stringify([batch, crafted, A.salvageDuplicates(crafted.state), A.prestigeSummary(crafted.state),
      A.effectiveOdds('street_crate', batch.state), A.runOddsAudit(catalog, 'vault_crate', 500, 3)]);
  };
  assert.equal(run(V), run(R));
});

test('published tables are frozen and match the specification and parts_database.json', () => {
  for (const table of [RARITY_ORDER, RARITIES, FINISHES, R.MOTOR_WEIGHT, MACHINES, PITY_RULES, R.EDITION_CHANCE, R.JACKPOTS]) assert.ok(deepFrozen(table));
  const row = r => [r.color, r.label, r.swatchName, r.rank, r.tag, r.prestige, r.statMult, r.salvageCredits, r.craftCost];
  assert.deepEqual(RARITY_ORDER.map(id => row(RARITIES[id])), [
    ['#8C96A0', 'Common', 'Gunmetal', 1, '[COM]', 10, 1, 20, 80],
    ['#4CB85A', 'Uncommon', 'Green', 2, '[UNC]', 25, 1, 45, 180],
    ['#3C82DC', 'Rare', 'Blue', 3, '[RARE]', 60, 1, 110, 420],
    ['#9A5BD8', 'Epic', 'Purple', 4, '[EPIC]', 140, 1, 260, 950],
    ['#E8A93A', 'Legendary', 'Gold', 5, '[LEG]', 320, 1, 600, 2100],
    ['#FF4D6D', 'Mythic', 'Ember-Crimson', 6, '[MYTH]', 750, 1, 1400, 4800]]);
  assert.deepEqual(Object.keys(RARITIES), [...RARITY_ORDER]);
  for (const [rank, t] of Object.entries(partsDb.tier_colors)) {
    assert.deepEqual([RARITIES[t.rarity].rank, RARITIES[t.rarity].color, RARITIES[t.rarity].swatchName], [+rank, t.hex, t.name]);
  }
});

// ---- 2. Odds tables ----

test('exactly three unified crates publish the specified odds, sum to 1 and state them exactly on the virtual reel', () => {
  assert.deepEqual(MACHINES.street_crate.odds, { common: 0.58, uncommon: 0.27, rare: 0.105, epic: 0.035, legendary: 0.009, mythic: 0.001 });
  assert.deepEqual(MACHINES.pro_crate.odds, { uncommon: 0.42, rare: 0.35, epic: 0.16, legendary: 0.062, mythic: 0.008 });
  assert.deepEqual(MACHINES.vault_crate.odds, { rare: 0.44, epic: 0.36, legendary: 0.165, mythic: 0.035 });
  assert.deepEqual(machineIds, ['street_crate', 'pro_crate', 'vault_crate']);
  assert.deepEqual(R.MOTOR_WEIGHT, { street_crate: 0.08, pro_crate: 0.10, vault_crate: 0.12 });
  for (const [id, m] of Object.entries(MACHINES)) {
    assert.equal(m.id, id);
    assert.ok(m.name && m.description);
    assert.deepEqual([m.kind, m.pityEnabled, m.motorWeight], ['unified', true, R.MOTOR_WEIGHT[id]]);
    close(total(m.odds), 1);
    assert.equal(total(m.virtualReel.stops), m.virtualReel.totalStops);
    for (const r of Object.keys(m.odds)) close(m.virtualReel.stops[r] / m.virtualReel.totalStops, m.odds[r]);
  }
});

test('retired engine crates are rejected by every entry point', () => {
  for (const id of ['junkyard_engine', 'builder_engine', 'legend_engine']) {
    assert.equal(MACHINES[id], undefined);
    for (const call of [() => R.spin(catalog, id, R.initialState()), () => R.spinBatch(catalog, id, R.initialState(), 5),
      () => R.effectiveOdds(id, R.initialState()), () => R.runOddsAudit(catalog, id, 10)]) assert.throws(call, code('UNKNOWN_MACHINE'));
  }
});

test('motorChance is exact with open editions, sold-out editions, category limits and one-sided catalogs', () => {
  const soldOut = R.defaultEditions().map(e => ({ ...e, issued: e.cap }));
  for (const id of machineIds) {
    const w = R.MOTOR_WEIGHT[id], base = MACHINES[id].odds, chance = (editions, opts) => R.effectiveOdds(id, R.initialState(), editions, { catalog, ...opts }).motorChance;
    for (const opts of [{}, { catalog: undefined }]) {
      const open = chance(undefined, opts), sold = chance(soldOut, opts);
      for (const r of Object.keys(base)) {
        // At Legendary one of the two open editions is an engine. Both Mythic editions are parts and always drop while open.
        close(open.byRarity[r], r === 'mythic' ? 0 : r === 'legendary' ? 0.1 * 0.5 + 0.9 * w : w);
        close(sold.byRarity[r], w);
      }
      close(open.total, Object.keys(base).reduce((a, r) => a + base[r] * open.byRarity[r], 0));
      close(sold.total, w);
    }
    close(chance(soldOut, { category: 'crate_motor' }).total, 1);
    close(chance(undefined, { category: 'crate_motor' }).byRarity.legendary, 1);
    close(chance(soldOut, { category: 'internals' }).total, 0);
    close(chance(soldOut, { catalog: { parts: catalog.parts } }).total, 0);
    close(chance(soldOut, { catalog: { engines: catalog.engines } }).total, 1);
  }
});

test('effective odds sum to 1 for every machine across the pity counter grid and sold-out editions', () => {
  const soldOut = R.defaultEditions().map(e => ({ ...e, issued: e.cap }));
  let checked = 0;
  for (const id of machineIds) for (const editions of [R.defaultEditions(), soldOut]) for (const requireEdition of [false, true])
    for (const pity of [true, false]) for (const sinceRare of [0, 3, 4, 9]) for (const sinceEpic of [0, 6, 7, 10, 11, 20])
      for (const sinceLegendary of [0, 23, 24, 38, 39, 60]) {
        const e = R.effectiveOdds(id, with_({ sinceRare, sinceEpic, sinceLegendary }), editions, { pity, requireEdition, catalog });
        close(total(e.odds), 1);
        assert.equal(e.total, 1);
        assert.ok(Object.values(e.odds).every(p => p >= 0 && p <= 1 + 1e-12));
        assert.deepEqual(e.baseOdds, MACHINES[id].odds);
        checked++;
      }
  assert.equal(checked, 3 * 2 * 2 * 2 * 4 * 6 * 6);
});

test('soft pity ramps by the published steps and hard pity removes every lower tier', () => {
  const street = changes => R.effectiveOdds('street_crate', with_(changes));
  assert.deepEqual(street({ sinceRare: 2, sinceEpic: 6, sinceLegendary: 23 }).odds, MACHINES.street_crate.odds);
  close(atLeast(street({ sinceRare: 3 }).odds, 'rare'), 0.15 + 0.20);
  for (let n = 7; n <= 10; n++) close(atLeast(street({ sinceEpic: n }).odds, 'epic'), 0.045 + 0.08 * (n - 6));
  for (let n = 24; n <= 38; n++) close(atLeast(street({ sinceLegendary: n }).odds, 'legendary'), 0.010 + 0.025 * (n - 23));
  const soft = street({ sinceRare: 3 });
  assert.equal(soft.pityTriggered, null);
  assert.equal(soft.softPity[0].rarity, 'rare');
  close(soft.softPity[0].bonusPct, 20);
  for (const [rarity, rule] of Object.entries(PITY_RULES)) for (const since of [rule.hardAt, rule.hardAt + 10]) {
    const e = street({ [rule.counter]: since });
    assert.equal(e.pityTriggered, rarity);
    for (const r of RARITY_ORDER) assert.equal(e.odds[r] > 0, RARITIES[r].rank >= RARITIES[rarity].rank);
    assert.deepEqual(R.effectiveOdds('street_crate', with_({ [rule.counter]: since }), undefined, { pity: false }).odds, MACHINES.street_crate.odds);
  }
  // A higher ramp never weakens a lower guarantee, and Vault needs no Rare pity.
  close(atLeast(street({ sinceRare: 4, sinceEpic: 8, sinceLegendary: 30 }).odds, 'rare'), 1);
  assert.equal(R.effectiveOdds('vault_crate', with_({ sinceRare: 9 })).pityTriggered, null);
});

// ---- 3. 09-02 cosmetic only ----

test('09-02 statMult is 1 for every rarity and finish, matching rarity_rolls', () => {
  for (const r of Object.values(RARITIES)) assert.equal(r.statMult, 1);
  for (const f of Object.values(FINISHES)) {
    assert.equal(f.statMult, 1);
    assert.ok(f.rarities.length && f.rarities.every(r => RARITY_ORDER.includes(r)));
  }
  for (const range of Object.values(partsDb.rarity_rolls)) assert.deepEqual(range, [1, 1]);
  for (const r of RARITY_ORDER) assert.ok(Object.values(FINISHES).some(f => f.homeRarity === r));
});

test('09-02 drops carry exact catalog specs from the rolled tier with a finish valid for that tier', () => {
  for (const id of machineIds) {
    const { drops } = R.spinBatch(catalog, id, R.initialState(21), 400);
    for (const { item, rarity } of drops) {
      assert.deepEqual(item.spec, byId.get(item.itemId));
      assert.notEqual(item.spec, byId.get(item.itemId));
      assert.equal(item.statMult, 1);
      assert.equal(item.rarity, rarity);
      // Mythic is an edition grade over Legendary items because the catalog has no Mythic entries.
      assert.equal(item.catalogRarity, rarity === 'mythic' ? 'legendary' : rarity);
      assert.equal(item.kind, engineIds.has(item.itemId) ? 'engines' : 'parts');
      assert.equal(item.category, item.kind === 'engines' ? 'crate_motor' : byId.get(item.itemId).category);
      assert.ok(FINISHES[item.finishId].rarities.includes(rarity));
      if (FINISHES[item.finishId].editionOnly) assert.ok(item.edition);
    }
  }
  assert.equal(JSON.stringify(catalog), catalogBefore);
});

// ---- 4. 09-03 serialized editions ----

test('09-03 default editions reference real items, valid finishes and independent copies', () => {
  const editions = R.defaultEditions();
  assert.equal(editions.length, 4);
  assert.equal(new Set(editions.map(e => e.id)).size, 4);
  for (const e of editions) {
    assert.ok(catalog[e.kind].some(p => p.id === e.itemId && p.rarity === 'legendary'));
    assert.ok(FINISHES[e.finishId].rarities.includes(e.rarity));
    assert.ok(e.cap > 0 && e.issued === 0);
  }
  editions[0].issued = 5;
  assert.equal(R.defaultEditions()[0].issued, 0);
  const mine = [{ ...editions[1] }], state = R.initialState(1, { editions: mine });
  state.editions[0].issued = 9;
  assert.equal(mine[0].issued, 0);
});

test('09-03 allocator issues 1..cap once each, never exceeds cap, then redistributes the odds', () => {
  for (const [machineId, spins] of [['vault_crate', 3000], ['pro_crate', 6000]]) {
    for (const opts of [{ visuals: false }, { visuals: false, requireEdition: true }]) {
      const { drops, state } = R.spinBatch(catalog, machineId, R.initialState(5), spins, opts);
      const serials = {};
      for (const { item } of drops) if (item.edition) (serials[item.edition.editionId] ||= []).push(item.edition.serial);
      const relevant = state.editions; // Parts and engine editions share every crate.
      assert.ok(serials.ed_founders_v10.length > 0);
      assert.ok(drops.every(d => d.item.edition?.editionId !== 'ed_founders_v10' || d.item.itemId === 'eng_f1_v10' && d.item.kind === 'engines' && d.rarity === 'legendary'));
      for (const e of relevant) {
        assert.ok(e.issued <= e.cap);
        assert.deepEqual(serials[e.id] || [], Array.from({ length: e.issued }, (_, i) => i + 1));
      }
      if (!opts.requireEdition) continue;
      assert.ok(relevant.every(e => e.issued === e.cap), 'every edition sells out in this run');
      const e = R.effectiveOdds(machineId, state, state.editions, { ...opts, pity: false });
      const gone = [...new Set(relevant.map(x => x.rarity))], left = 1 - total(Object.fromEntries(gone.map(r => [r, MACHINES[machineId].odds[r]])));
      close(total(e.odds), 1);
      assert.deepEqual(e.exhausted.map(x => x.rarity).sort(), gone.sort());
      for (const x of e.exhausted) {
        assert.equal(x.reason, 'editions_exhausted');
        close(x.redistributedPct, MACHINES[machineId].odds[x.rarity] * 100);
      }
      for (const [r, p] of Object.entries(MACHINES[machineId].odds)) close(e.odds[r], gone.includes(r) ? 0 : p / left);
      const after = R.spinBatch(catalog, machineId, state, 300, { ...opts, pity: false });
      assert.ok(after.drops.every(d => !d.item.edition && !gone.includes(d.rarity)));
      assert.deepEqual(after.state.editions, state.editions);
    }
  }
});

test('09-03 a salvaged serial is retired and unserialized drops continue after a sell-out', () => {
  const editions = [{ ...R.defaultEditions()[0], cap: 1 }];
  let s = R.initialState(8, { editions }), first;
  while (!first) {
    const r = R.spin(catalog, 'vault_crate', s, { visuals: false });
    s = r.state;
    if (r.drop.item.edition) first = r.drop;
  }
  const sold = R.salvageItem(s, first.item.instanceId);
  assert.equal(sold.salvaged.edition.serial, 1);
  assert.equal(sold.state.editions[0].issued, 1);
  const later = R.spinBatch(catalog, 'vault_crate', sold.state, 500, { visuals: false });
  assert.ok(later.drops.every(d => !d.item.edition));
  const mythics = later.drops.filter(d => d.rarity === 'mythic');
  assert.ok(mythics.length > 0 && mythics.every(d => d.item.finishId === 'prismatic_carbon'));
});

test('empty tier pools redistribute, category filters apply or fall back, and empty machines are rejected', () => {
  const noRare = { ...catalog, parts: catalog.parts.filter(p => p.rarity !== 'rare'), engines: catalog.engines.filter(p => p.rarity !== 'rare') };
  const e = R.effectiveOdds('street_crate', R.initialState(), undefined, { catalog: noRare });
  assert.deepEqual(e.exhausted.map(x => [x.rarity, x.reason]), [['rare', 'empty_pool']]);
  close(e.odds.common, 0.58 / 0.895);
  close(total(e.odds), 1);
  const batch = R.spinBatch(noRare, 'street_crate', R.initialState(4), 300);
  assert.ok(batch.drops.every(d => d.rarity !== 'rare' && d.tape.every(c => c.rarity !== 'rare')));
  for (const d of R.spinBatch(catalog, 'pro_crate', R.initialState(3), 200, { category: 'ecu' }).drops) {
    assert.equal(d.item.category, 'ecu');
    assert.equal(d.categoryFallback, false);
    assert.ok(d.tape.every(c => c.category === 'ecu'));
  }
  // Methanol exists only at Rare, so every other tier falls back to its full pool.
  const methanol = R.spinBatch(catalog, 'pro_crate', R.initialState(3), 100, { category: 'methanol', visuals: false }).drops;
  for (const d of methanol) assert.equal(d.categoryFallback, d.item.category !== 'methanol');
  assert.ok(methanol.some(d => d.categoryFallback) && methanol.some(d => !d.categoryFallback));
  // One empty side is not an empty tier. The other side fills it.
  const engineRares = { ...catalog, parts: noRare.parts };
  assert.deepEqual(R.effectiveOdds('street_crate', R.initialState(), undefined, { catalog: engineRares }).exhausted, []);
  const rares = R.spinBatch(engineRares, 'street_crate', R.initialState(4), 300, { visuals: false }).drops.filter(d => d.rarity === 'rare');
  assert.ok(rares.length > 10 && rares.every(d => d.item.kind === 'engines'));
  for (const d of R.spinBatch(catalog, 'street_crate', R.initialState(3), 200, { category: 'crate_motor' }).drops) {
    assert.deepEqual([d.item.kind, d.item.category], ['engines', 'crate_motor']);
    // No engine has a Mythic edition, so while part editions are open that tier pays an unserialized Mythic engine.
    assert.equal(d.categoryFallback, false);
    assert.ok(d.tape.every(c => c.category === 'crate_motor'));
  }
  // Editions respect the category too.
  const v10s = R.spinBatch(catalog, 'vault_crate', R.initialState(3), 400, { category: 'crate_motor', visuals: false }).drops.filter(d => d.item.edition);
  assert.ok(v10s.length > 0 && v10s.every(d => d.item.edition.editionId === 'ed_founders_v10'));
  assert.throws(() => R.spin({ parts: [], engines: [] }, 'street_crate', R.initialState()), code('MACHINE_EMPTY'));
  assert.throws(() => R.effectiveOdds('nope', R.initialState()), code('UNKNOWN_MACHINE'));
  assert.throws(() => R.spinBatch(catalog, 'street_crate', R.initialState(), 0), code('BAD_COUNT'));
  // A guarantee that cannot be met is reported instead of claimed.
  const low = { parts: catalog.parts.filter(p => p.rarity === 'common' || p.rarity === 'rare') };
  assert.deepEqual(R.effectiveOdds('street_crate', with_({ sinceEpic: 11 }), undefined, { catalog: low }).pityUnavailable, ['epic']);
});

// ---- 5. 09-04 prestige and salvage ----

test('09-04 duplicates, salvage, re-rolls and re-crafting never farm lifetime prestige', () => {
  const spec = { itemId: 'exhaust_titanium_race_exhaust', finishId: 'founders_gold_24k', rarity: 'legendary', kind: 'part' };
  let s = R.craftItem(catalog, with_({ credits: 1e6 }), spec).state;
  const start = R.prestigeSummary(s);
  assert.deepEqual([start.lifetimeDiscoveries, start.lifetimePrestige], [1, 320]);
  for (let i = 0; i < 10; i++) {
    s = R.salvageItem(s, s.owned[0].instanceId).state;
    assert.equal(R.prestigeSummary(s).lifetimePrestige, 320);
    s = R.craftItem(catalog, s, spec).state;
    s = R.craftItem(catalog, s, spec).state;
    s = R.salvageDuplicates(s).state;
    assert.equal(R.prestigeSummary(s).lifetimePrestige, 320);
    assert.equal(s.owned.length, 1);
  }
  // Across a long run, prestige equals the sum over first sightings and nothing else.
  const seen = new Set();
  let expected = 0;
  const run = R.spinBatch(catalog, 'pro_crate', R.initialState(12), 3000, { visuals: false });
  for (const d of run.drops) {
    const key = d.item.itemId + '::' + d.item.finishId;
    assert.equal(d.isNewDiscovery, !seen.has(key));
    if (!seen.has(key)) expected += RARITIES[d.rarity].prestige;
    assert.equal(d.prestigeGained, seen.has(key) ? 0 : RARITIES[d.rarity].prestige);
    seen.add(key);
  }
  const full = R.prestigeSummary(run.state);
  assert.deepEqual([full.lifetimeDiscoveries, full.lifetimePrestige, full.ownedCount], [seen.size, expected, 3000]);
  assert.equal(total(Object.fromEntries(Object.entries(full.byRarity).map(([r, v]) => [r, v.owned]))), 3000);
  const cleaned = R.salvageDuplicates(run.state).state, after = R.prestigeSummary(cleaned);
  assert.deepEqual([after.lifetimeDiscoveries, after.lifetimePrestige], [full.lifetimeDiscoveries, full.lifetimePrestige]);
  assert.equal(after.ownedUniqueCount, seen.size);
});

test('09-04 salvageDuplicates keeps one of each and every serialized edition', () => {
  const { state } = R.spinBatch(catalog, 'vault_crate', R.initialState(31), 2500, { visuals: false });
  const serialized = state.owned.filter(i => i.edition).map(i => i.instanceId);
  assert.ok(serialized.length > 50);
  const { state: next, creditsAwarded, salvaged } = R.salvageDuplicates(state);
  assert.deepEqual(next.owned.filter(i => i.edition).map(i => i.instanceId), serialized);
  assert.ok(salvaged.length > 0 && salvaged.every(i => !i.edition));
  assert.equal(next.owned.length + salvaged.length, state.owned.length);
  assert.equal(creditsAwarded, salvaged.reduce((a, i) => a + RARITIES[i.rarity].salvageCredits, 0));
  assert.equal(next.credits, state.credits + creditsAwarded);
  assert.equal(next.duplicatesSalvaged, salvaged.length);
  assert.equal(next.salvageCreditsEarned, creditsAwarded);
  const keys = i => i.itemId + '::' + i.finishId, plain = next.owned.filter(i => !i.edition).map(keys);
  assert.equal(new Set(plain).size, plain.length);
  assert.deepEqual(new Set(next.owned.map(keys)), new Set(state.owned.map(keys)));
  assert.equal(R.salvageDuplicates(next).salvaged.length, 0);
  // A Mythic copy outranks an older Legendary copy with the same item and finish.
  const make = (n, rarity) => ({ instanceId: 'x' + n, itemId: 'a', finishId: 'prismatic_carbon', rarity, edition: null });
  const mixed = R.salvageDuplicates(with_({ owned: [make(1, 'legendary'), make(2, 'mythic'), make(3, 'mythic')] }));
  assert.deepEqual(mixed.state.owned.map(i => i.instanceId), ['x2']);
});

test('salvageItem pays the published amount and autoSalvageDuplicates never touches serials or outcomes', () => {
  const { drop, state } = R.spin(catalog, 'street_crate', R.initialState(2));
  const sold = R.salvageItem(state, drop.item.instanceId);
  assert.equal(sold.creditsAwarded, RARITIES[drop.rarity].salvageCredits);
  assert.equal(sold.state.credits, state.credits + sold.creditsAwarded);
  assert.equal(sold.state.duplicatesSalvaged, 0);
  assert.deepEqual(sold.state.discoveredIds, state.discoveredIds);
  const missing = R.salvageItem(state, 'item-999');
  assert.deepEqual([missing.creditsAwarded, missing.salvaged, missing.state], [0, null, state]);

  const plain = R.spinBatch(catalog, 'vault_crate', R.initialState(9), 1500, { visuals: false });
  const auto = R.spinBatch(catalog, 'vault_crate', R.initialState(9), 1500, { visuals: false, autoSalvageDuplicates: true });
  assert.deepEqual(auto.drops.map(d => d.item), plain.drops.map(d => d.item));
  const removed = auto.drops.filter(d => d.autoSalvaged);
  assert.ok(removed.length > 0 && removed.every(d => !d.item.edition && !d.isNewDiscovery));
  assert.equal(auto.state.owned.length + removed.length, 1500);
  assert.equal(auto.state.duplicatesSalvaged, removed.length);
  assert.equal(auto.state.salvageCreditsEarned, removed.reduce((a, d) => a + d.autoSalvaged.credits, 0));
  assert.equal(auto.state.credits, plain.state.credits + auto.state.salvageCreditsEarned);
});

// ---- 6. 09-05 audit, pity, visuals, crafting, determinism ----

test('09-05 50,000-spin audit without pity is within 0.5 points of published odds and Crate Motor rate', () => {
  for (const id of machineIds) {
    const a = R.runOddsAudit(catalog, id, 50000, 1, { pity: false });
    assert.equal(total(a.counts), 50000);
    assert.equal(a.pity, false);
    for (const r of Object.keys(a.published)) {
      assert.ok(Math.abs(a.empirical[r] - a.published[r]) * 100 <= 0.5, `${id} ${r}: ${a.empirical[r]} vs ${a.published[r]}`);
    }
    assert.ok(a.maxErrorPct <= 0.5);
    close(a.totalEmpiricalPct, 100);
    assert.deepEqual(a.pityTriggers, { rare: 0, epic: 0, legendary: 0 });
    const epic = atLeast(MACHINES[id].odds, 'epic');
    if (epic) assert.ok(Math.abs(a.meanSpinsToEpic * epic - 1) < 0.1); else assert.equal(a.meanSpinsToEpic, null);
    assert.ok(Math.abs(a.motorRate - R.MOTOR_WEIGHT[id]) * 100 <= 0.5 && a.motorErrorPct <= 0.5, `${id} motors ${a.motorRate}`);
    assert.equal(a.motorWeight, R.MOTOR_WEIGHT[id]);
    close(total(a.motorCounts) / 50000, a.motorRate);
    console.log(`     ${id.padEnd(13)} rarity max error ${a.maxErrorPct.toFixed(3)} points | motors ${(a.motorRate * 100).toFixed(3)}% (expected ${(a.expectedMotorRate * 100).toFixed(3)}%)`);
  }
});

test('09-05 a 500,000-spin audit is within 0.25 points, so the result does not depend on a lucky seed', () => {
  for (const id of machineIds) {
    const a = R.runOddsAudit(catalog, id, 500000, 2026, { pity: false });
    assert.ok(a.maxErrorPct <= 0.25, id);
    assert.ok(a.motorErrorPct <= 0.25 && Math.abs(a.motorRate - R.MOTOR_WEIGHT[id]) * 100 <= 0.25, `${id} motors ${a.motorRate}`);
    // The share holds inside every tier with enough drops to measure, not only on average.
    for (const [r, n] of Object.entries(a.counts)) if (n > 20000) assert.ok(Math.abs(a.motorRateByRarity[r] - R.MOTOR_WEIGHT[id]) < 0.01, `${id} ${r}`);
    console.log(`     ${id.padEnd(13)} rarity max error ${a.maxErrorPct.toFixed(3)} points | motors ${(a.motorRate * 100).toFixed(3)}% (expected ${(a.expectedMotorRate * 100).toFixed(3)}%)`);
  }
});

test('no body panel ever drops, shows on a tape, carries an edition or crafts, and every other item can drop', () => {
  assert.equal(panels.length, 9);
  const seen = new Set();
  for (const id of machineIds) {
    const { drops } = R.spinBatch(catalog, id, R.initialState(61), 700), more = R.spinBatch(catalog, id, R.initialState(62), 6000, { visuals: false }).drops;
    for (const d of drops) for (const c of d.tape) { assert.ok(!isPanel(byId.get(c.itemId)), c.itemId); seen.add(c.itemId); }
    for (const d of [...drops, ...more]) { assert.ok(!isPanel(d.item.spec), d.item.itemId); seen.add(d.item.itemId); }
  }
  assert.equal(seen.size, 286 + 31);
  for (const p of panels) for (const rarity of [undefined, p.rarity, 'mythic']) for (const kind of [undefined, 'parts']) {
    assert.throws(() => R.craftItem(catalog, with_({ credits: 1e6 }), { itemId: p.id, finishId: 'satin_matte', rarity, kind }),
      error => error instanceof RangeError && error.code === 'EXCLUDED_FROM_RARITY');
  }
  assert.equal(R.craftItem(catalog, with_({ credits: 1e6 }), { itemId: 'intake_carbon_plenum', finishId: Object.values(FINISHES)
    .find(f => !f.editionOnly && f.rarities.includes(byId.get('intake_carbon_plenum').rarity)).id }).item.itemId, 'intake_carbon_plenum');
  const editions = [{ id: 'ed_hood', kind: 'parts', itemId: 'weight_reduction_carbon_fiber_hood', rarity: 'rare', finishId: 'anodized_ember', cap: 50, issued: 0 }];
  assert.ok(R.spinBatch(catalog, 'vault_crate', R.initialState(3, { editions }), 500, { visuals: false }).drops.every(d => !d.item.edition));
  // A panel owned in an older save can be salvaged but not worked on.
  const old = with_({ cash: 1e6, credits: 1e6, owned: [{ instanceId: 'item-1', itemId: panels[0].id, kind: 'parts', rarity: panels[0].rarity, finishId: 'satin_matte', edition: null }] });
  for (const call of [R.reforgeItem, R.gradeUpItem]) assert.throws(() => call(catalog, old, 'item-1'), code('EXCLUDED_FROM_RARITY'));
  assert.equal(R.salvageItem(old, 'item-1').state.owned.length, 0);
});

test('09-05 with pity on, results match the average effective odds and the audit equals real spins', () => {
  for (const id of machineIds) {
    const a = R.runOddsAudit(catalog, id, 50000, 1);
    assert.ok(a.motorErrorPct <= 0.5, id);
    assert.equal(a.pity, true);
    close(total(a.expected), 1, 1e-6);
    assert.ok(a.maxExpectedErrorPct <= 0.5, `${id} ${a.maxExpectedErrorPct}`);
    if (id !== 'vault_crate') assert.ok(a.pityTriggers.rare > 0);
  }
  const audit = R.runOddsAudit(catalog, 'street_crate', 2000, 6), live = R.spinBatch(catalog, 'street_crate', R.initialState(6), 2000, { visuals: false });
  for (const r of RARITY_ORDER) assert.equal(audit.counts[r], live.drops.filter(d => d.rarity === r).length);
});

test('09-05 hard pity guarantees Rare+ by spin 5, Epic+ by spin 12 and Legendary+ by spin 40', () => {
  const limits = { rare: 5, epic: 12, legendary: 40 }, longest = { rare: 0, epic: 0, legendary: 0 }, fired = new Set();
  for (const id of machineIds) for (let seed = 1; seed <= 40; seed++) {
    const dry = { rare: 0, epic: 0, legendary: 0 };
    const { drops, state } = R.spinBatch(catalog, id, R.initialState(seed), 600, { visuals: false });
    for (const d of drops) {
      if (d.odds.pityTriggered) fired.add(d.odds.pityTriggered);
      for (const r of Object.keys(limits)) {
        dry[r]++;
        if (RARITIES[d.rarity].rank < RARITIES[r].rank) continue;
        longest[r] = Math.max(longest[r], dry[r]);
        dry[r] = 0;
      }
    }
    assert.deepEqual([state.sinceRare, state.sinceEpic, state.sinceLegendary], [dry.rare, dry.epic, dry.legendary]);
  }
  for (const r of Object.keys(limits)) assert.ok(longest[r] <= limits[r], `${r} took ${longest[r]}`);
  assert.ok(fired.has('rare') && fired.has('epic'));
  // Force every guarantee from many generator positions.
  for (const [r, rule] of Object.entries(PITY_RULES)) for (let seed = 0; seed < 2000; seed++) {
    const { drop, state } = R.spin(catalog, 'street_crate', with_({ [rule.counter]: rule.hardAt }, seed), { visuals: false });
    assert.ok(RARITIES[drop.rarity].rank >= RARITIES[r].rank);
    assert.equal(state[rule.counter], 0);
  }
});

test('the three crates share one set of pity counters, and pity-off spins neither build nor spend pity', () => {
  const s = with_({ sinceRare: 2, sinceEpic: 5, sinceLegendary: 30 });
  for (const id of machineIds) {
    const { state } = R.spinBatch(catalog, id, s, 50, { pity: false, visuals: false });
    assert.deepEqual([state.sinceRare, state.sinceEpic, state.sinceLegendary], [2, 5, 30]);
  }
  let state = R.initialState(17), dry = 0;
  for (let i = 0; i < 600; i++) {
    const r = R.spin(catalog, machineIds[i % 3], state, { visuals: false });
    dry = RARITIES[r.drop.rarity].rank >= 4 ? 0 : dry + 1;
    state = r.state;
    assert.equal(state.sinceEpic, dry);
    assert.ok(dry < 12);
  }
});

test('09-05 the 56-card tape shows the exact drop at index 44 and only attainable neighbors', () => {
  for (const id of machineIds) for (const requireEdition of [false, true]) {
    for (const d of R.spinBatch(catalog, id, R.initialState(14), 80, { requireEdition }).drops) {
      assert.equal(d.tape.length, 56);
      assert.equal(d.winnerIndex, 44);
      const { instanceId, catalogRarity, statMult, spec, ...card } = d.item;
      assert.deepEqual(d.tape[d.winnerIndex], card);
      d.tape.forEach((c, i) => {
        const entry = byId.get(c.itemId);
        assert.ok(MACHINES[id].odds[c.rarity] > 0);
        assert.equal(entry.rarity, c.rarity === 'mythic' ? 'legendary' : c.rarity);
        assert.ok(FINISHES[c.finishId].rarities.includes(c.rarity));
        assert.equal(c.color, RARITIES[c.rarity].color);
        if (i !== 44 && c.edition) assert.equal(c.edition.serial, null);
      });
      assert.ok(new Set(d.tape.map(c => c.itemId)).size > 5);
    }
  }
});

test('09-05 tape neighbors follow the reel and Crate Motor weights with no inflated near misses', () => {
  for (const id of machineIds) {
    const { drops } = R.spinBatch(catalog, id, R.initialState(3), 2000, { pity: false }), odds = MACHINES[id].odds;
    const all = {}, beside = {}, reel = { n: 0, motors: 0 };
    let motors = 0;
    for (const d of drops) d.tape.forEach((c, i) => {
      if (i === 44) return;
      all[c.rarity] = (all[c.rarity] || 0) + 1;
      if (c.kind === 'engines') motors++;
      assert.equal(c.kind === 'engines', c.category === 'crate_motor');
      if (i === 43 || i === 45) beside[c.rarity] = (beside[c.rarity] || 0) + 1;
    });
    for (const d of drops) d.reels.strips[0].forEach((stop, i) => { if (i !== d.reels.stopIndex) { reel.n++; if (stop.value === 'crate_motor') reel.motors++; } });
    assert.ok(Math.abs(motors / 110000 - R.MOTOR_WEIGHT[id]) < 0.01, `${id} tape motors ${motors / 110000}`);
    assert.ok(Math.abs(reel.motors / reel.n - R.MOTOR_WEIGHT[id]) < 0.01, `${id} reel motors ${reel.motors / reel.n}`);
    for (const r of Object.keys(odds)) {
      assert.ok(Math.abs((all[r] || 0) / 110000 - odds[r]) < 0.01, `${id} ${r}`);
      assert.ok(Math.abs((beside[r] || 0) / 4000 - odds[r]) < 0.035, `${id} beside ${r}`);
    }
  }
});

test('09-05 slot reels mirror the drop, tease honestly and pay only credits or respins', () => {
  for (const j of Object.values(R.JACKPOTS)) assert.ok(['credits', 'respin'].includes(j.kind) && j.amount > 0 && j.label);
  let s = R.initialState(19), hits = 0, teases = 0, chance = 0;
  for (let i = 0; i < 4000; i++) {
    const { drop: d, state } = R.spin(catalog, 'pro_crate', { ...s, owned: [], discoveredIds: [] }, { visuals: i < 200 });
    const { reels, strips, stopIndex, tease, matchCount, jackpot } = d.reels;
    assert.deepEqual(reels.map(x => [x.kind, x.value]), [['category', d.item.category], ['rarity', d.rarity], ['finish', d.item.finishId]]);
    assert.ok(reels.every(x => x.label));
    if (strips) strips.forEach((strip, k) => {
      assert.deepEqual(strip[stopIndex], reels[k]);
      assert.ok(strip.every(x => x.kind === reels[k].kind && x.label));
    });
    assert.equal(matchCount, 4 - new Set(reels.map(x => x.tier)).size);
    assert.equal(tease, reels[0].tier === reels[1].tier && RARITIES[d.rarity].rank >= 3);
    assert.deepEqual(jackpot, matchCount === 3 ? { ...R.JACKPOTS[d.rarity] } : null);
    assert.equal(state.credits - s.credits, jackpot?.kind === 'credits' ? jackpot.amount : 0);
    assert.equal(state.respinTokens - s.respinTokens, jackpot?.kind === 'respin' ? jackpot.amount : 0);
    assert.equal(state.jackpots - s.jackpots, jackpot ? 1 : 0);
    assert.deepEqual(d.item.spec, byId.get(d.item.itemId));
    assert.equal(d.item.statMult, 1);
    hits += jackpot ? 1 : 0;
    teases += tease ? 1 : 0;
    chance += d.odds.jackpotChance;
    s = state;
  }
  assert.ok(teases > 0 && hits > 0);
  assert.ok(Math.abs(hits - chance) / 4000 < 0.02, `published jackpot chance ${chance / 4000}, observed ${hits / 4000}`);
});

test('respin tokens are spent once and rejected when absent', () => {
  const s = with_({ respinTokens: 1 }, 1);
  const { drop, state } = R.spin(catalog, 'street_crate', s, { useRespinToken: true });
  assert.equal(drop.usedRespinToken, true);
  assert.equal(state.respinTokens, drop.reels.jackpot?.kind === 'respin' ? 1 : 0);
  assert.throws(() => R.spin(catalog, 'street_crate', R.initialState(), { useRespinToken: true }), code('NO_RESPIN_TOKEN'));
  assert.equal(R.spin(catalog, 'street_crate', s).drop.usedRespinToken, false);
});

test('craftItem charges the published cost, returns the exact spec and rejects invalid requests', () => {
  const legend = catalog.parts.find(p => p.rarity === 'legendary');
  for (const r of RARITY_ORDER) {
    const entry = r === 'mythic' ? legend : catalog.parts.find(p => p.rarity === r);
    const finishId = Object.values(FINISHES).find(f => !f.editionOnly && f.rarities.includes(r)).id;
    const s = with_({ credits: RARITIES[r].craftCost }), request = { itemId: entry.id, finishId, rarity: r };
    const made = R.craftItem(catalog, s, request);
    assert.equal(made.state.credits, 0);
    assert.deepEqual(made.item.spec, entry);
    assert.deepEqual(made.state.discoveredIds, [entry.id + '::' + finishId]);
    assert.equal(made.state.rngState, s.rngState);
    assert.deepEqual(R.craftItem(catalog, s, request), made);
    assert.throws(() => R.craftItem(catalog, { ...s, credits: s.credits - 1 }, request), code('INSUFFICIENT_CREDITS'));
    assert.ok(RARITIES[r].salvageCredits < RARITIES[r].craftCost);
  }
  const rich = with_({ credits: 1e6 }), engine = catalog.engines.find(e => e.rarity === 'rare');
  assert.equal(R.craftItem(catalog, rich, { itemId: engine.id, finishId: 'brushed_billet', kind: 'engine' }).item.kind, 'engines');
  assert.throws(() => R.craftItem(catalog, rich, { itemId: 'nope', finishId: 'satin_matte' }), code('UNKNOWN_ITEM'));
  assert.throws(() => R.craftItem(catalog, rich, { itemId: engine.id, finishId: 'brushed_billet', kind: 'parts' }), code('UNKNOWN_ITEM'));
  assert.throws(() => R.craftItem(catalog, rich, { itemId: engine.id, finishId: 'nope' }), code('INVALID_FINISH'));
  assert.throws(() => R.craftItem(catalog, rich, { itemId: engine.id, finishId: 'founders_gold_24k' }), code('INVALID_FINISH'));
  assert.throws(() => R.craftItem(catalog, rich, { itemId: engine.id, finishId: 'founders_gold_24k', rarity: 'legendary' }), code('INVALID_RARITY'));
  assert.throws(() => R.craftItem(catalog, rich, { itemId: legend.id, finishId: 'serialized_mythic', rarity: 'mythic' }), code('INVALID_FINISH'));
});

test('same seed gives identical output, batches equal single spins and visuals never change outcomes', () => {
  for (const id of machineIds) {
    const s = R.initialState(99), a = R.spinBatch(catalog, id, s, 60), b = R.spinBatch(catalog, id, R.initialState(99), 60);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    let one = s;
    const drops = [];
    for (let i = 0; i < 60; i++) { const r = R.spin(catalog, id, one); drops.push(r.drop); one = r.state; }
    assert.deepEqual({ drops, state: one }, a);
    const bare = R.spinBatch(catalog, id, s, 60, { visuals: false });
    assert.deepEqual(bare.state, a.state);
    assert.notDeepEqual(R.spinBatch(catalog, id, R.initialState(100), 60).drops.map(d => d.item.itemId), a.drops.map(d => d.item.itemId));
  }
});

test('states are plain JSON and no function mutates its inputs', () => {
  const freezeAll = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freezeAll); Object.freeze(o); } return o; };
  const defaults = R.initialState();
  assert.deepEqual([defaults.seed, defaults.credits, defaults.nextInstanceNum, defaults.editions], [1, 600, 1, R.defaultEditions()]);
  assert.equal(R.initialState(1, { credits: 0 }).credits, 0);
  assert.throws(() => R.initialState(NaN), code('BAD_SEED'));
  const s = freezeAll({ ...R.spinBatch(catalog, 'vault_crate', R.initialState(7), 200, { visuals: false }).state, credits: 1e5, respinTokens: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.equal(s.history.length, 50);
  assert.equal(s.history.at(-1).spin, 200);
  const frozenCatalog = freezeAll(JSON.parse(catalogBefore));
  // Strict mode makes any write to a frozen input throw.
  R.effectiveOdds('vault_crate', s, s.editions, freezeAll({ requireEdition: true }));
  R.spinBatch(frozenCatalog, 'vault_crate', s, 50, freezeAll({ autoSalvageDuplicates: true, requireEdition: true }));
  R.spin(frozenCatalog, 'vault_crate', s, freezeAll({ useRespinToken: true }));
  R.salvageItem(s, s.owned[0].instanceId);
  R.salvageDuplicates(s);
  R.craftItem(frozenCatalog, s, freezeAll({ itemId: 'eng_f1_v10', finishId: 'titanium_heat_blued' }));
  R.prestigeSummary(s);
  R.runOddsAudit(frozenCatalog, 'vault_crate', 200, 1, { editions: s.editions });
  assert.equal(JSON.stringify(catalog), catalogBefore);
});

// ---- 7. Craftsmanship prefixes, reforge and grade-up ----

const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const findEntry = item => catalog[item.kind].find(e => e.id === item.itemId);
const poolIds = (item, rarity = item.rarity) => M.modifiersFor(findEntry(item), item.kind, rarity).map(m => m.id);
const rich = (seed = 1) => R.initialState(seed, { cash: 1e9, credits: 1e9 });
const craftOf = (state, rarity, itemId = catalog.parts.find(p => p.rarity === rarity).id) => R.craftItem(catalog, state, { itemId, rarity,
  finishId: Object.values(FINISHES).find(f => !f.editionOnly && f.rarities.includes(rarity)).id });

// rarity.js on its own, as a page that forgot modifiers.js would load it.
function bareRarity() {
  const box = vm.createContext({});
  vm.runInContext(fs.readFileSync(require.resolve('./rarity.js'), 'utf8'), box);
  return box.CinderRarity;
}
test('prefixes shift no outcome: items, finishes, serials, pity and visuals are the same with and without modifiers.js', () => {
  const run = A => machineIds.map(id => {
    const { drops, state } = A.spinBatch(catalog, id, A.initialState(4242), 400);
    return [drops.map(d => [d.roll, d.rarity, d.item.itemId, d.item.finishId, d.item.edition, d.reels.matchCount,
      d.tape.map(c => c.itemId + c.finishId), d.reels.strips.map(s => s.map(x => x.value + x.tier))]),
    state.rngState, state.sinceRare, state.sinceEpic, state.sinceLegendary, state.credits, state.editions, state.discoveredIds];
  });
  assert.equal(digest(run(bareRarity())), digest(run(R)));
  assert.equal(digest(run(R)), 'c6653dcf8a8b8a8d'); // Recorded when the three unified crates replaced the six machines.
});

test('every drop, owned instance and craft carries a prefix from a band its rarity can roll', () => {
  const defaults = R.initialState();
  assert.deepEqual([defaults.cash, defaults.reforges, defaults.gradeUps, R.initialState(1, { cash: 0 }).cash], [10000, 0, 0, 0]);
  for (const id of machineIds) {
    const { drops, state } = R.spinBatch(catalog, id, R.initialState(8), 300, { visuals: false }), seen = new Set();
    drops.forEach(({ item, rarity }, i) => {
      const { band, upRolled, upRollSteps } = item.modifier;
      assert.ok(poolIds(item, upRolled ? band : rarity).includes(item.modifier.id), item.itemId + ' ' + item.modifier.id);
      assert.ok(band in M.UPROLL_ODDS[rarity]);
      assert.equal(upRollSteps, rarity === 'mythic' ? 0 : RARITIES[band].rank - RARITIES[rarity].rank);
      assert.equal(upRolled, upRollSteps > 0);
      assert.equal(item.reforgeCount, 0);
      assert.deepEqual([state.owned[i].modifier, state.owned[i].reforgeCount], [item.modifier, 0]);
      assert.deepEqual(item.spec, findEntry(item)); // The prefix is never baked into the spec.
      assert.equal(item.statMult, 1);
      seen.add(item.modifier.id);
    });
    assert.ok(seen.size > 10);
  }
  const a = craftOf(rich(), 'epic'), b = craftOf(a.state, 'epic');
  assert.equal(a.item.modifier.band, 'epic');
  assert.equal(a.item.reforgeCount, 0);
  assert.deepEqual(a.state.owned[0].modifier, a.item.modifier);
  assert.deepEqual(craftOf(rich(), 'epic'), a);
  assert.equal(b.state.rngState, a.state.rngState);
});

test('initial prefixes are uniform over the published pool of the rolled band', () => {
  const item = catalog.parts.find(p => p.subcategory === 'single_turbo' && p.rarity === 'common'), counts = {};
  let s = rich(), sleepers = 0;
  for (let i = 0; i < 4000; i++) {
    const made = craftOf({ ...s, owned: [] }, 'common', item.id);
    if (made.item.modifier.upRolled) sleepers++;
    else counts[made.item.modifier.id] = (counts[made.item.modifier.id] || 0) + 1;
    s = made.state;
  }
  const pool = M.modifiersFor(item, 'parts', 'common');
  assert.equal(Object.keys(counts).length, pool.length);
  for (const n of Object.values(counts)) assert.ok(Math.abs(n / (4000 - sleepers) - 1 / pool.length) < 0.03);
  assert.ok(Math.abs(sleepers / 4000 - 0.05) < 0.014, 'crafts up-roll at the same odds, got ' + sleepers / 4000);
});

test('Mythic drops roll only top Legendary prefixes and never exceed the Legendary ceiling', () => {
  const { drops } = R.spinBatch(catalog, 'vault_crate', R.initialState(5), 3000, { visuals: false });
  const mythic = drops.filter(d => d.rarity === 'mythic');
  assert.ok(mythic.length > 50);
  for (const { item } of mythic) {
    const legendary = M.modifiersFor(findEntry(item), item.kind, 'legendary');
    assert.ok(legendary.some(m => m.id === item.modifier.id));
    assert.ok(M.scoreModifier(item.modifier) <= Math.max(...legendary.map(M.scoreModifier)));
    const beaten = legendary.filter(m => M.scoreModifier(m) > M.scoreModifier(item.modifier)).length;
    assert.ok(beaten < Math.max(2, Math.ceil(legendary.length / 2)), 'a top prefix');
  }
});

test('reforgeItem charges cash or credits, always changes the prefix and leaves odds, rarity and prestige alone', () => {
  let s = R.spinBatch(catalog, 'vault_crate', { ...rich(3), editions: R.defaultEditions() }, 60, { visuals: false }).state;
  const before = R.prestigeSummary(s), start = s;
  for (const { instanceId } of s.owned) for (const currency of [undefined, 'cash', 'credits']) {
    const was = s.owned.find(i => i.instanceId === instanceId), r = R.reforgeItem(catalog, s, instanceId, currency && { currency });
    const price = M.reforgeCost(findEntry(was), was.rarity, RARITIES[was.rarity].salvageCredits), paid = currency || 'cash';
    assert.deepEqual(r.cost, { [paid]: price[paid] });
    assert.equal(s[paid] - r.state[paid], price[paid]);
    const other = paid === 'cash' ? 'credits' : 'cash';
    assert.equal(r.state[other], s[other]);
    assert.notEqual(r.item.modifier.id, was.modifier.id);
    assert.ok(r.item.modifier.band in M.UPROLL_ODDS[was.rarity]);
    assert.ok(poolIds(was, r.item.modifier.upRolled ? r.item.modifier.band : was.rarity).includes(r.item.modifier.id));
    assert.equal(r.downgradedUpRoll, was.modifier.upRolled && r.item.modifier.upRollSteps < was.modifier.upRollSteps);
    assert.deepEqual(r.previousModifier, was.modifier);
    assert.equal(r.prestigeGained, 0);
    const now = r.state.owned.find(i => i.instanceId === instanceId);
    assert.deepEqual(now, { ...was, modifier: r.item.modifier, reforgeCount: was.reforgeCount + 1 });
    assert.equal(r.state.reforges, s.reforges + 1);
    s = r.state;
  }
  assert.deepEqual(R.prestigeSummary(s), before);
  assert.equal(s.rngState, start.rngState);
  // The next drops are the same whether or not the player used the shop.
  const next = state => R.spinBatch(catalog, 'vault_crate', state, 40, { visuals: false }).drops.map(d => d.item);
  assert.deepEqual(next(s), next(start));
});

test('reforgeItem rejects unknown items, unknown currencies and short funds without touching the state', () => {
  const { state, item } = craftOf(rich(), 'rare'), price = M.reforgeCost(findEntry(item), 'rare', RARITIES.rare.salvageCredits);
  const attempt = (changes, opts) => () => R.reforgeItem(catalog, { ...state, ...changes }, item.instanceId, opts);
  assert.throws(() => R.reforgeItem(catalog, state, 'item-999'), code('UNKNOWN_INSTANCE'));
  assert.throws(attempt({}, { currency: 'gems' }), code('UNKNOWN_CURRENCY'));
  assert.throws(attempt({ cash: price.cash - 1 }), code('INSUFFICIENT_CASH'));
  assert.throws(attempt({ cash: undefined }), code('INSUFFICIENT_CASH'));
  assert.throws(attempt({ credits: price.credits - 1 }, { currency: 'credits' }), code('INSUFFICIENT_CREDITS'));
  assert.throws(attempt({ cash: 0 }), error => error instanceof RangeError);
  assert.equal(attempt({ cash: price.cash, credits: 0 })().state.cash, 0);
  assert.equal(attempt({ cash: 0, credits: price.credits }, { currency: 'credits' })().state.credits, 0);
});

test('gradeUpItem climbs common to legendary at the published cost, then refuses', () => {
  let { state: s, item } = craftOf(rich(), 'common');
  const { instanceId } = item, before = R.prestigeSummary(s), rng = s.rngState;
  for (const [from, to, cash, credits] of [['common', 'uncommon', 500, 60], ['uncommon', 'rare', 1200, 160], ['rare', 'epic', 2800, 400], ['epic', 'legendary', 6000, 900]]) {
    assert.throws(() => R.gradeUpItem(catalog, { ...s, cash: cash - 1 }, instanceId), code('INSUFFICIENT_CASH'));
    assert.throws(() => R.gradeUpItem(catalog, { ...s, credits: credits - 1 }, instanceId), code('INSUFFICIENT_CREDITS'));
    const r = R.gradeUpItem(catalog, s, instanceId);
    assert.deepEqual([r.from, r.to, r.cost, r.prestigeGained], [from, to, { cash, credits }, 0]);
    assert.deepEqual([s.cash - r.state.cash, s.credits - r.state.credits, r.state.gradeUps - s.gradeUps], [cash, credits, 1]);
    if (!r.keptUpRoll) assert.ok(r.item.modifier.band in M.UPROLL_ODDS[to]);
    assert.ok(poolIds(r.item, r.item.modifier.band).includes(r.item.modifier.id));
    assert.deepEqual([r.item.rarity, r.item.catalogRarity, r.item.finishId, r.item.statMult], [to, 'common', item.finishId, 1]);
    assert.deepEqual(r.item.spec, findEntry(item));
    assert.ok(credits > RARITIES[to].salvageCredits - RARITIES[from].salvageCredits, 'grading up then salvaging must lose credits');
    s = r.state;
  }
  assert.throws(() => R.gradeUpItem(catalog, s, instanceId), code('MAX_GRADE'));
  const mythic = craftOf(s, 'mythic', catalog.parts.find(p => p.rarity === 'legendary').id);
  assert.throws(() => R.gradeUpItem(catalog, mythic.state, mythic.item.instanceId), code('MAX_GRADE'));
  assert.throws(() => R.gradeUpItem(catalog, s, 'item-999'), code('UNKNOWN_INSTANCE'));
  assert.equal(s.rngState, rng);
  const after = R.prestigeSummary(s);
  assert.deepEqual([after.lifetimePrestige, after.lifetimeDiscoveries], [before.lifetimePrestige, before.lifetimeDiscoveries]);
});

test('serialized editions can be reforged but never graded up, at any rarity', () => {
  const editions = [{ ...R.defaultEditions()[2], id: 'ed_rare', itemId: catalog.parts.find(p => p.rarity === 'rare').id, rarity: 'rare', finishId: 'anodized_ember', cap: 5 }, ...R.defaultEditions()];
  const { state } = R.spinBatch(catalog, 'vault_crate', { ...rich(2), editions }, 400, { requireEdition: true, visuals: false });
  const serialized = state.owned.filter(i => i.edition);
  assert.deepEqual([...new Set(serialized.map(i => i.rarity))].sort(), ['legendary', 'mythic', 'rare']);
  for (const i of serialized) {
    assert.throws(() => R.gradeUpItem(catalog, state, i.instanceId), code('EDITION_LOCKED'));
    assert.deepEqual(R.reforgeItem(catalog, state, i.instanceId).item.edition, i.edition);
  }
});

test('sleeper up-rolls drop at the published odds and never reach Legendary from below', () => {
  const seen = {};
  for (const id of machineIds) for (let seed = 1; seed <= 24; seed++) {
    for (const { rarity, item } of R.spinBatch(catalog, id, R.initialState(seed * 7919), 1000, { visuals: false, pity: false }).drops) {
      const row = seen[rarity] ||= { n: 0 };
      row.n++;
      row[item.modifier.band] = (row[item.modifier.band] || 0) + 1;
    }
  }
  for (const r of RARITY_ORDER) {
    const { n, ...bands } = seen[r], odds = M.UPROLL_ODDS[r];
    assert.deepEqual(Object.keys(bands).sort(), Object.keys(odds).sort(), r);
    for (const [band, p] of Object.entries(odds)) assert.ok(Math.abs(bands[band] / n - p) <= 4 * Math.sqrt(p * (1 - p) / n), `${r} to ${band}: ${bands[band]} of ${n}`);
    console.log(`     ${r.padEnd(10)} ${Object.keys(odds).map(b => `${b} ${(bands[b] / n * 100).toFixed(2)}%`).join(', ')} of ${n}`);
  }
});

/** An owned item of this rarity holding the first prefix of a band its part supports. */
function owning(rarity, band, seed = 1, itemId = catalog.parts.find(p => p.subcategory === 'single_turbo' && p.rarity === rarity).id) {
  const { state } = craftOf(rich(seed), rarity, itemId), item = state.owned[0];
  item.modifier = M.markUpRoll(M.modifiersFor(findEntry(item), 'parts', band)[0], rarity);
  return { state, id: item.instanceId, item };
}

test('gradeUpItem never downgrades a sleeper prefix and restates its steps', () => {
  for (const [rarity, band, to, steps] of [['common', 'uncommon', 'uncommon', 0], ['common', 'rare', 'uncommon', 1], ['uncommon', 'rare', 'rare', 0],
    ['uncommon', 'epic', 'rare', 1], ['rare', 'epic', 'epic', 0]]) {
    const { state, id, item } = owning(rarity, band), r = R.gradeUpItem(catalog, state, id);
    assert.deepEqual([r.keptUpRoll, r.to], [true, to]);
    assert.deepEqual(r.item.modifier, { ...item.modifier, upRolled: steps > 0, upRollSteps: steps });
    assert.deepEqual(r.state.owned[0].modifier, r.item.modifier);
  }
  // Below the new band the item rolls fresh, with a sleeper chance of its own.
  let sleepers = 0;
  for (let seed = 1; seed <= 2000; seed++) {
    const { state, id } = owning('common', 'common', seed), r = R.gradeUpItem(catalog, state, id);
    assert.equal(r.keptUpRoll, false);
    assert.ok(r.item.modifier.band in M.UPROLL_ODDS.uncommon);
    if (r.item.modifier.upRolled) sleepers++;
  }
  assert.ok(Math.abs(sleepers / 2000 - 0.05) < 0.02, sleepers / 2000);
  // Prefixes saved before up-rolls existed have no flags and still work.
  const old = owning('common', 'common');
  delete old.item.modifier.upRolled;
  delete old.item.modifier.upRollSteps;
  assert.equal(R.gradeUpItem(catalog, old.state, old.id).keptUpRoll, false);
});

test('reforgeItem uses UPROLL_ODDS, reports a lost sleeper and never repeats a prefix', () => {
  const bands = { uncommon: 0, rare: 0, epic: 0 };
  for (let seed = 1; seed <= 3000; seed++) {
    const { state, id, item } = owning('uncommon', 'rare', seed), r = R.reforgeItem(catalog, state, id), { band } = r.item.modifier;
    bands[band]++;
    assert.notEqual(r.item.modifier.id, item.modifier.id);
    assert.equal(r.downgradedUpRoll, band === 'uncommon');
  }
  for (const [band, p] of Object.entries(M.UPROLL_ODDS.uncommon)) assert.ok(Math.abs(bands[band] / 3000 - p) <= 4 * Math.sqrt(p * (1 - p) / 3000), band);
  const plain = owning('uncommon', 'uncommon');
  assert.equal(R.reforgeItem(catalog, plain.state, plain.id).downgradedUpRoll, false);
  for (const rarity of ['rare', 'epic']) for (let seed = 1; seed <= 500; seed++) {
    const { state, id } = owning(rarity, rarity, seed);
    assert.notEqual(R.reforgeItem(catalog, state, id).item.modifier.band, 'legendary');
  }
});

test('auto-salvage and salvageDuplicates never lose a sleeper to a plain duplicate', () => {
  let sleepers = 0, salvaged = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const { drops, state } = R.spinBatch(catalog, 'street_crate', R.initialState(seed), 2500, { visuals: false, autoSalvageDuplicates: true });
    const owned = new Set(state.owned.map(i => i.instanceId));
    for (const d of drops) {
      if (d.autoSalvaged) salvaged++;
      if (!d.item.modifier.upRolled) continue;
      sleepers++;
      assert.ok(!d.autoSalvaged && owned.has(d.item.instanceId));
    }
    // After a cleanup every item and finish still has a copy in its best band.
    const best = list => list.reduce((map, i) => {
      const key = i.itemId + '::' + i.finishId;
      map[key] = Math.max(map[key] || 0, RARITIES[i.rarity].rank, RARITIES[i.modifier.band].rank);
      return map;
    }, {});
    assert.deepEqual(best(R.salvageDuplicates(state).state.owned), best(state.owned));
  }
  assert.ok(sleepers > 300 && salvaged > 3000);

  const turbo = catalog.parts.find(p => p.subcategory === 'single_turbo'), pool = band => M.modifiersFor(turbo, 'parts', band).sort((a, b) => M.scoreModifier(a) - M.scoreModifier(b));
  const make = (n, rarity, modifier, edition = null) => ({ instanceId: 'x' + n, itemId: 'a', finishId: 'satin_matte', rarity, edition, modifier: M.markUpRoll(modifier, rarity), reforgeCount: 0 });
  const kept = (...owned) => R.salvageDuplicates(with_({ owned })).state.owned.map(i => i.instanceId);
  const sleeper = make(1, 'common', pool('rare')[0]); // The weakest Rare prefix.
  assert.deepEqual(kept(sleeper, make(2, 'common', pool('common').at(-1))), ['x1']);
  assert.deepEqual(kept(make(2, 'common', pool('common').at(-1)), sleeper), ['x1']);
  assert.deepEqual(kept(sleeper, make(2, 'uncommon', pool('uncommon').at(-1))), ['x1']);
  assert.deepEqual(kept(sleeper, make(2, 'rare', pool('rare').at(-1))), ['x2']); // Same band, better prefix.
  assert.deepEqual(kept(sleeper, make(2, 'rare', pool('rare')[0])), ['x2']); // Same prefix, higher rarity.
  assert.deepEqual(kept(sleeper, make(2, 'common', pool('common')[0], { editionId: 'e', serial: 1, cap: 1 })), ['x2']);
});

test('09-04 reforge, grade-up, salvage and re-craft loops earn no prestige and no credits', () => {
  let s = rich(6);
  const parts = ['common', 'uncommon', 'rare', 'epic'].map(r => catalog.parts.find(p => p.rarity === r));
  for (const p of parts) s = craftOf(s, p.rarity, p.id).state;
  const base = R.prestigeSummary(s);
  assert.equal(base.lifetimePrestige, 10 + 25 + 60 + 140);
  s = { ...s, owned: [] };
  for (let loop = 0; loop < 5; loop++) for (const p of parts) {
    const credits = s.credits;
    let r = craftOf(s, p.rarity, p.id);
    while (r.item.rarity !== 'legendary') r = R.gradeUpItem(catalog, R.reforgeItem(catalog, r.state, r.item.instanceId).state, r.item.instanceId);
    s = R.salvageItem(r.state, r.item.instanceId).state;
    assert.ok(s.credits < credits);
    const now = R.prestigeSummary(s);
    assert.deepEqual([now.lifetimePrestige, now.lifetimeDiscoveries], [base.lifetimePrestige, base.lifetimeDiscoveries]);
  }
});

test('salvageDuplicates and auto-salvage keep the best prefix, after serials and rarity', () => {
  const pool = M.modifiersFor(catalog.parts.find(p => p.subcategory === 'single_turbo'), 'parts', 'legendary').sort((a, b) => M.scoreModifier(a) - M.scoreModifier(b));
  const low = pool[0], high = pool.at(-1);
  const make = (n, rarity, modifier, edition = null) => ({ instanceId: 'x' + n, itemId: 'a', finishId: 'prismatic_carbon', rarity, edition, modifier, reforgeCount: 0 });
  const kept = (...owned) => R.salvageDuplicates(with_({ owned })).state.owned.map(i => i.instanceId);
  assert.deepEqual(kept(make(1, 'legendary', low), make(2, 'legendary', high), make(3, 'legendary', low)), ['x2']);
  assert.deepEqual(kept(make(1, 'legendary', high), make(2, 'legendary', high)), ['x1']);
  assert.deepEqual(kept(make(1, 'legendary', high), make(2, 'mythic', low)), ['x2']);
  assert.deepEqual(kept(make(1, 'mythic', high), make(2, 'legendary', low, { editionId: 'e', serial: 1, cap: 1 })), ['x2']);
  // Items saved before prefixes existed count as stock.
  const old = make(1, 'legendary');
  delete old.modifier;
  assert.deepEqual(kept(old, make(2, 'legendary', low)), ['x2']);

  const opts = { visuals: false, category: 'methanol' }, plain = R.spinBatch(catalog, 'pro_crate', R.initialState(4), 1500, opts);
  const auto = R.spinBatch(catalog, 'pro_crate', R.initialState(4), 1500, { ...opts, autoSalvageDuplicates: true });
  const best = state => {
    const map = {};
    for (const i of state.owned) {
      const key = i.itemId + '::' + i.finishId + '::' + i.rarity;
      map[key] = Math.max(map[key] ?? -Infinity, M.scoreModifier(i.modifier));
    }
    return map;
  };
  assert.deepEqual(best(auto.state), best(plain.state));
  assert.ok(auto.state.owned.length < plain.state.owned.length / 2);
});

test('shop calls return plain JSON and never mutate the state or the catalog', () => {
  const freezeAll = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freezeAll); Object.freeze(o); } return o; };
  const frozen = freezeAll(JSON.parse(catalogBefore)), s = freezeAll(craftOf(rich(), 'rare').state), id = s.owned[0].instanceId;
  for (const run of [() => R.reforgeItem(frozen, s, id, freezeAll({ currency: 'credits' })), () => R.gradeUpItem(frozen, s, id)]) {
    const r = run();
    assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
    assert.deepEqual(run(), r);
    r.item.modifier.deltas.flowPct = 99; // The returned item is a copy, not a handle on the save.
    assert.notDeepEqual(r.state.owned[0].modifier, r.item.modifier);
  }
  assert.equal(JSON.stringify(catalog), catalogBefore);
});

test('without modifiers.js drops still work, carry no prefix and the shop explains why it is closed', () => {
  const V = bareRarity(), batch = V.spinBatch(catalog, 'vault_crate', V.initialState(3), 200, { autoSalvageDuplicates: true });
  assert.ok(batch.drops.every(d => d.item.modifier === null && d.item.reforgeCount === 0));
  const withPrefixes = R.spinBatch(catalog, 'vault_crate', R.initialState(3), 200);
  const ids = b => b.drops.map(d => d.item.itemId).join();
  assert.equal(ids(batch), ids(withPrefixes));
  // Its built-in copy of the body panel rule matches modifiers.js.
  for (const p of panels) assert.throws(() => V.craftItem(catalog, batch.state, { itemId: p.id, finishId: 'satin_matte' }), error => error.code === 'EXCLUDED_FROM_RARITY');
  assert.deepEqual(panels.map(p => p.id), catalog.parts.filter(p => !M.isDropEligible(p, 'parts')).map(p => p.id));
  V.salvageDuplicates(batch.state);
  const id = batch.state.owned[0].instanceId;
  for (const call of [V.reforgeItem, V.gradeUpItem]) assert.throws(() => call(catalog, batch.state, id), error => error.code === 'MODIFIERS_UNAVAILABLE');
});

console.log(`\n${count}/${count} rarity tests passed`);
