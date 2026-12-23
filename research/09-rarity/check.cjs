/* Checks for the Drop Lab. No packages needed.
   node check.cjs             bundle, source rules and the core behavior the page depends on
   node check.cjs --browser   the same, plus the real page in Edge or Chrome at four sizes (set BROWSER_PATH to choose one)
   SHOTS=<folder> saves screenshots. --size N runs one browser size, and --part drops or --part shop runs half of it. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { execFileSync, spawnSync, spawn } = require('node:child_process'), { pathToFileURL } = require('node:url');
const here = __dirname, root = path.join(here, '..', '..'), bundle = path.join(here, 'CINDER-09-rarity.html');
const M = require('../../core/modifiers.js'), R = require('../../core/rarity.js'), C = require('../../core/catalog-order.js');
const lf = s => s.replaceAll('\r\n', '\n'), text = f => lf(fs.readFileSync(path.join(root, f), 'utf8'));
const raw = f => JSON.parse(text('game/data/' + f + '.json')), plain = x => JSON.parse(JSON.stringify(x));
const source = { parts: raw('parts_database').parts, engines: raw('engine_swaps').engines };
// The page's own category rule, read out of app.js, so the tests see the catalog exactly as the core does.
const shopCategory = vm.runInNewContext('(C, M) => (' + /const shopCategory = (.*);\n/.exec(text('research/09-rarity/app.js'))[1] + ')')(C, M);
const catalog = { parts: source.parts.map(p => ({ ...p, category: shopCategory(p) })), engines: source.engines };
const CATEGORIES = ['air_intake', 'exhaust', 'fueling', 'cooling', 'power_adder', 'electronics', 'internals', 'drivetrain', 'suspension', 'cage_chassis', 'wheels_tires', 'crate_motor'];
const panels = catalog.parts.filter(p => !M.isDropEligible(p, 'parts')), RETIRED = ['junkyard_engine', 'builder_engine', 'legend_engine'];
const MACHINES = Object.keys(R.MACHINES), STORE = 'cinder.rarity.v1', sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const keyOf = i => i.itemId + '::' + i.finishId, code = fn => { try { fn(); } catch (e) { return e.code; } return null; };
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinder09-'));
process.on('exit', () => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch {} });
const tests = [], test = (name, fn) => tests.push([name, fn]);

// ---------- bundle and source ----------
const html = lf(fs.readFileSync(bundle, 'utf8')), scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
function python() {
  const local = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs/Python/Python312/python.exe');
  return [process.env.PYTHON, local, 'python3', 'python'].find(p => p && spawnSync(p, ['-c', 'print(1)'], { encoding: 'utf8' }).stdout?.trim() === '1') || assert.fail('Python 3 not found');
}
test('build.py remakes the committed page byte for byte with PYTHONUTF8=0', () => {
  const py = python(), outs = ['a.html', 'b.html'].map(f => path.join(temp, f));
  for (const out of outs) execFileSync(py, [path.join(here, 'build.py'), out], { cwd: temp, env: { ...process.env, PYTHONUTF8: '0', PYTHONIOENCODING: 'ascii' } });
  assert(fs.readFileSync(outs[0]).equals(fs.readFileSync(outs[1])));
  assert.equal(fs.readFileSync(outs[0], 'utf8'), html, 'CINDER-09-rarity.html is stale: run build.py');
  assert(!html.includes('\uFFFD') && !html.includes('\r'));
  for (const call of text('research/09-rarity/build.py').match(/(read_text|open)\([^)]*\)/g)) assert.match(call, /encoding='utf-8'/);
});
test('the page is offline, complete and parses', () => {
  assert.deepEqual(html.match(/https?:\/\//gi), null);
  assert(!/<(script|link|img|iframe)[^>]+(src|href)=/i.test(html));
  assert.deepEqual(html.match(/__[A-Z]{3,}__/g), null);
  assert.equal(scripts.length, 5);
  for (const s of scripts) new vm.Script(s);
  const data = plain(vm.runInNewContext(scripts[0] + ';DATA'));
  assert.deepEqual(data, source);
  ['core/catalog-order.js', 'core/modifiers.js', 'core/rarity.js', 'research/09-rarity/app.js'].forEach((f, i) => assert.equal(scripts[i + 1], text(f), f));
});
test('ids are unique, names never become HTML and the page rolls nothing itself', () => {
  const shell = text('research/09-rarity/shell.in'), app = text('research/09-rarity/app.js'), ids = [...shell.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of app.matchAll(/\$\('([A-Za-z0-9]+)'\)/g)) assert(ids.includes(id) || id === 'sheetTitle', 'missing #' + id);
  assert.doesNotMatch(app, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
  assert.doesNotMatch(app, /Math\.random|getRandomValues|mulberry|Math\.imul/);
  assert.doesNotMatch(app + shell, /\bwear\b|\bdamage\b|\brepair\b|durab/i);
  for (const f of ['effectiveOdds', 'spinBatch', 'salvageItem', 'salvageDuplicates', 'craftItem', 'prestigeSummary', 'runOddsAudit', 'initialState']) assert(app.includes('R.' + f + '('), f);
  for (const f of ['isDropEligible', 'markUpRoll']) assert(app.includes('M.' + f + '('), f);
  for (const f of ['reforgeItem', 'gradeUpItem']) assert(app.includes('R.' + f + '('), f);
  for (const f of ['formatDeltas', 'scoreModifier', 'modifiersFor', 'reforgeCost', 'gradeUpInfo', 'applyPartModifier']) assert(app.includes('M.' + f + '('), f);
  // Prices, odds of a prefix and its numbers stay in the core. The tape builder never reads a prefix.
  assert.doesNotMatch(app, /REFORGE_CONFIG|GRADE_UP_COSTS|DELTA_BOUNDS|M\.MODIFIERS|rollModifier|reforgeModifier/);
  const tape = app.slice(app.indexOf('function fillCard('), app.indexOf('function buildReels(')); assert(tape.length > 200); assert.doesNotMatch(tape, /modifier|face\(|prefix|chips|sleeper/i);
  assert.deepEqual(new Set(Object.keys(C.SUBCATEGORY_ORDER).filter(s => !new RegExp('^  ' + s + ': p =>', 'm').test(app))), new Set(), 'every part type has an icon');
});

// ---------- core behavior the page shows ----------
test('3 unified crates only, with 8, 10 and 12% Crate Motors', () => {
  assert.deepEqual(MACHINES, ['street_crate', 'pro_crate', 'vault_crate']); assert(Object.values(R.MACHINES).every(m => m.kind === 'unified' && m.pityEnabled));
  assert.deepEqual(plain(R.MOTOR_WEIGHT), { street_crate: .08, pro_crate: .1, vault_crate: .12 });
  for (const id of MACHINES) { const s = R.initialState(1), { motorChance } = R.effectiveOdds(id, s, s.editions, { catalog }); assert(Math.abs(motorChance.total - R.MOTOR_WEIGHT[id]) < .005, id); }
  for (const id of RETIRED) assert.equal(code(() => R.spin(catalog, id, R.initialState(1))), 'UNKNOWN_MACHINE');
});
test('body panels never drop or craft, and carbon intakes stay in', () => {
  assert.equal(panels.length, 9); assert.deepEqual(new Set(panels.map(p => p.slot)), new Set(M.EXCLUDED_BODY_SLOTS));
  const carbon = ['intake_carbon_cold_air', 'intake_carbon_twin_intake', 'intake_carbon_v8_manifold', 'intake_carbon_plenum', 'intake_carbon_ram_air_box'].map(id => catalog.parts.find(p => p.id === id));
  assert(carbon.every(p => p && M.isDropEligible(p, 'parts') && p.category === 'air_intake')); assert(source.engines.every(e => M.isDropEligible(e, 'engines'))); assert.equal(source.engines.length, 31);
  const banned = new Set(panels.map(p => p.id)), seen = new Set();
  for (const id of MACHINES) for (let seed = 1; seed <= 10; seed++) for (const { item } of R.spinBatch(catalog, id, R.initialState(seed), 300, { visuals: false }).drops) { assert(!banned.has(item.itemId)); seen.add(item.itemId); }
  for (const { tape } of R.spinBatch(catalog, 'street_crate', R.initialState(6), 60).drops) assert(tape.every(c => !banned.has(c.itemId)));
  assert(carbon.every(p => seen.has(p.id))); assert(source.engines.filter(e => seen.has(e.id)).length > 25);
  for (const p of panels) assert.equal(code(() => R.craftItem(catalog, { ...R.initialState(1), credits: 1e6 }, { itemId: p.id, finishId: 'satin_matte' })), 'EXCLUDED_FROM_RARITY');
});
test('chassis splits into Suspension & Links and Cage & Chassis Fab', () => {
  const slots = id => new Set(catalog.parts.filter(p => p.category === id).map(p => p.subcategory === 'weight_reduction' ? p.slot : p.subcategory));
  assert.deepEqual(slots('suspension'), new Set(['suspension', 'rear_link', 'wheelie_bars'])); assert.deepEqual(slots('cage_chassis'), new Set(['connectors', 'cage', 'back_half', 'battery'])); assert.deepEqual(slots('wheels_tires'), new Set(['tire', 'wheel']));
  assert.deepEqual(slots('body_aero'), new Set(M.EXCLUDED_BODY_SLOTS)); assert.deepEqual(new Set(catalog.parts.map(p => p.category)), new Set([...CATEGORIES.slice(0, -1), 'body_aero']));
});
test('3 crates: tape[44] is the drop, reels stop on it and every stat multiplier is 1', () => {
  for (const id of MACHINES) {
    let s = R.initialState(77);
    for (let i = 0; i < 60; i++) {
      const { drop, state } = R.spin(catalog, id, s);
      s = state;
      assert.equal(drop.tape.length, 56); assert.equal(drop.winnerIndex, 44);
      const card = drop.tape[44];
      for (const k of ['itemId', 'finishId', 'rarity', 'name']) assert.equal(card[k], drop.item[k]);
      drop.reels.strips.forEach((strip, r) => assert.deepEqual(strip[drop.reels.stopIndex], drop.reels.reels[r]));
      assert.equal(drop.item.statMult, 1); assert.equal(R.RARITIES[drop.rarity].statMult * R.FINISHES[drop.item.finishId].statMult, 1);
      assert.equal(drop.reels.matchCount === 3, !!drop.reels.jackpot);
    }
  }
});
test('the shop category view changes no outcome', () => {
  const strip = d => [d.item.itemId, d.item.finishId, d.rarity, d.roll, d.item.modifier, d.item.edition, d.reels.jackpot, d.prestigeGained];
  for (const id of MACHINES) {
    const a = R.spinBatch(catalog, id, R.initialState(5), 1000, { visuals: false }).drops, b = R.spinBatch(source, id, R.initialState(5), 1000, { visuals: false }).drops;
    assert.deepEqual(a.map(strip), b.map(strip));
  }
  for (const id of CATEGORIES) {
    const { drops } = R.spinBatch(catalog, 'pro_crate', R.initialState(8), 60, { category: id, visuals: false }); assert(drops.some(d => d.item.category === id), id);
    for (const d of drops) { assert(d.categoryFallback || d.item.category === id); assert.equal(d.item.kind === 'engines', d.item.category === 'crate_motor'); }
  }
});
test('odds add up to 100.00% through soft pity, hard pity and an edition sell-out', () => {
  const full = s => ({ ...s, editions: s.editions.map(e => ({ ...e, issued: e.cap })) });
  for (const id of MACHINES) for (const [r, e, l] of [[0, 0, 0], [3, 3, 3], [4, 4, 4], [0, 7, 7], [0, 11, 11], [0, 0, 24], [4, 11, 39]]) for (const requireEdition of [false, true]) for (const sold of [false, true]) {
    let s = { ...R.initialState(1), sinceRare: r, sinceEpic: e, sinceLegendary: l };
    if (sold) s = full(s);
    const o = R.effectiveOdds(id, s, s.editions, { catalog, requireEdition });
    assert(Math.abs(sum(o.odds) - 1) < 1e-9); assert.equal((sum(o.odds) * 100).toFixed(2), '100.00');
  }
  const at = o => R.effectiveOdds('street_crate', { ...R.initialState(1), ...o }, undefined, { catalog });
  assert.equal(at({ sinceRare: 3 }).softPity[0].rarity, 'rare'); assert.equal(at({ sinceRare: 4 }).pityTriggered, 'rare');
  assert.equal(at({ sinceEpic: 11 }).pityTriggered, 'epic'); assert.equal(at({ sinceLegendary: 39 }).pityTriggered, 'legendary');
  const s = full(R.initialState(1)), o = R.effectiveOdds('vault_crate', s, s.editions, { catalog, requireEdition: true });
  assert.equal(o.odds.mythic, 0); assert.equal(o.odds.legendary, 0); assert(Math.abs(o.odds.rare - .44 / .8) < 1e-12);
});
test('duplicate salvage keeps one copy per item and finish and every numbered edition', () => {
  const { state } = R.spinBatch(catalog, 'vault_crate', R.initialState(3), 600, { visuals: false }), out = R.salvageDuplicates(state);
  const numbered = l => l.filter(i => i.edition).map(i => i.instanceId);
  assert(out.salvaged.length > 0 && numbered(state.owned).length > 1);
  assert.deepEqual(numbered(out.state.owned), numbered(state.owned)); assert(out.salvaged.every(i => !i.edition));
  assert.deepEqual(new Set(out.state.owned.map(keyOf)), new Set(state.owned.map(keyOf)));
  const loose = out.state.owned.filter(i => !i.edition).map(keyOf); assert.equal(new Set(loose).size, loose.length);
  // Anti-farm: salvaging never moves lifetime prestige, and a craft of something already found adds nothing.
  assert.equal(R.prestigeSummary(out.state).lifetimePrestige, R.prestigeSummary(state).lifetimePrestige);
  const gone = R.salvageItem(out.state, out.state.owned[0].instanceId), i = gone.salvaged;
  if (R.FINISHES[i.finishId].editionOnly) return;
  const back = R.craftItem(catalog, { ...gone.state, credits: 1e6 }, { itemId: i.itemId, kind: i.kind, rarity: i.rarity, finishId: i.finishId });
  assert.equal(R.prestigeSummary(back.state).lifetimePrestige, R.prestigeSummary(state).lifetimePrestige);
});
test('crafting charges the published cost and rejects Serialized Mythic', () => {
  const s = { ...R.initialState(1), credits: 5000 }, item = catalog.parts.find(p => p.rarity === 'legendary').id;
  const ok = R.craftItem(catalog, s, { itemId: item, rarity: 'mythic', finishId: 'prismatic_carbon' });
  assert.equal(ok.state.credits, 5000 - R.RARITIES.mythic.craftCost); assert.equal(ok.item.statMult, 1); assert.equal(ok.item.catalogRarity, 'legendary');
  assert.equal(code(() => R.craftItem(catalog, s, { itemId: item, rarity: 'mythic', finishId: 'serialized_mythic' })), 'INVALID_FINISH');
  assert.equal(code(() => R.craftItem(catalog, { ...s, credits: 10 }, { itemId: item, finishId: 'prismatic_carbon' })), 'INSUFFICIENT_CREDITS');
});

// ---------- prefixes and the machine shop ----------
const everything = [...catalog.parts.filter(p => M.isDropEligible(p, 'parts')).map(e => [e, 'parts']), ...catalog.engines.map(e => [e, 'engines'])];
const rich = (state, more) => ({ ...state, cash: 1e7, credits: 1e6, ...more }), bad = m => { const d = M.formatDeltas(m); return d.length > 0 && d.every(x => !x.good); };
const rankOf = band => M.BANDS.indexOf(band);
test('every drop has a real prefix, only tape[44] names it, and Mythic never passes Legendary', () => {
  let lows = 0, mythics = 0;
  for (const id of MACHINES) {
    let s = R.initialState(21);
    for (let i = 0; i < 80; i++) {
      const { drop, state } = R.spin(catalog, id, s), { item } = drop, entry = everything.find(([e]) => e.id === item.itemId)[0]; s = state;
      assert.deepEqual(drop.tape.map((c, n) => 'modifier' in c ? n : -1).filter(n => n >= 0), [44]); assert.deepEqual(drop.tape[44].modifier, item.modifier);
      assert.deepEqual(Object.keys(item.modifier), ['id', 'label', 'band', 'group', 'deltas', 'upRolled', 'upRollSteps']); assert.equal(item.reforgeCount, 0);
      const { band, upRolled, upRollSteps } = item.modifier, own = M.effectiveBand(item.rarity); assert(band in M.UPROLL_ODDS[item.rarity]); assert.deepEqual([upRollSteps, upRolled], [rankOf(band) - rankOf(own), band !== own]);
      assert(M.modifiersFor(entry, item.kind, band === own ? item.rarity : band).some(m => m.id === item.modifier.id));
      if (item.rarity === 'common' && bad(item.modifier)) lows++;
    }
  }
  for (const { item } of R.spinBatch(catalog, 'vault_crate', R.initialState(3), 600, { visuals: false }).drops) if (item.rarity === 'mythic') { mythics++; assert.equal(item.modifier.band, 'legendary'); }
  assert(lows > 5 && mythics > 0, lows + ' ' + mythics);
  for (const [e, kind] of everything) {
    const ids = r => M.modifiersFor(e, kind, r).map(m => m.id), top = ids('legendary');
    assert(ids('mythic').every(id => top.includes(id)), e.id); assert(M.modifiersFor(e, kind, 'common').some(bad), e.id);
    // Version 1 items move to this one.
    assert.equal(M.modifiersFor(e, kind, 'common').filter(m => !Object.keys(m.deltas).length).map(m => m.label).join(), 'Stock-Spec');
  }
});
test('the Spec-Class preview names every rating a prefix can move', () => {
  const STATS = plain(vm.runInNewContext('(' + /const STATS = (\{[\s\S]*?\n\});/.exec(text('research/09-rarity/app.js'))[1] + ')')), used = new Set();
  const moved = (a, b, at = '') => a && typeof a === 'object' ? Object.keys({ ...a, ...b }).flatMap(k => moved(a[k], b?.[k], at + '.' + k)) : a === b ? [] : [at.slice(1)];
  for (const [e, kind] of everything) for (const rarity of R.RARITY_ORDER) for (const m of M.modifiersFor(e, kind, rarity)) {
    assert.deepEqual(M.applyPartModifier(e, m, { ignoreModifiers: true }), e);
    for (const p of moved(e, M.applyPartModifier(e, m))) {
      const known = Object.keys(STATS).find(k => p === k || p.replace(/^engine_fit\.\d+/, 'engine_fit') === k || p.startsWith(k + '.')); assert(known, e.id + ' ' + p); used.add(known);
    }
  }
  assert.deepEqual(new Set(Object.keys(STATS)), used);
});
test('reforge: cash or CC, never a repeat, +0 prestige, serials kept', () => {
  const { state } = R.spinBatch(catalog, 'vault_crate', R.initialState(3), 60, { visuals: false }), life = R.prestigeSummary(state).lifetimePrestige;
  const numbered = state.owned.find(i => i.edition), loose = state.owned.find(i => !i.edition); assert(numbered && loose);
  for (const { instanceId } of [numbered, loose]) for (const currency of ['cash', 'credits']) {
    let s = rich(state);
    for (let i = 0; i < 25; i++) {
      const out = R.reforgeItem(catalog, s, instanceId, { currency }), was = s.owned.find(o => o.instanceId === instanceId), entry = everything.find(([e]) => e.id === was.itemId)[0];
      assert.notEqual(out.item.modifier.id, was.modifier.id); assert.equal(out.item.reforgeCount, i + 1); assert.equal(out.prestigeGained, 0);
      assert.equal(s[currency] - out.state[currency], M.reforgeCost(entry, was.rarity, R.RARITIES[was.rarity].salvageCredits)[currency]);
      for (const k of ['rarity', 'finishId', 'edition']) assert.deepEqual(out.item[k], was[k]);
      s = out.state;
    }
    assert.equal(R.prestigeSummary(s).lifetimePrestige, life); assert.equal(s.reforges, 25);
  }
});
test('grade-up: Common to Legendary, then refused, and serials are locked', () => {
  let s = rich(R.spin(catalog, 'street_crate', R.initialState(seedFor('street_crate', d => d.rarity === 'common').seed)).state);
  const life = R.prestigeSummary(s).lifetimePrestige, [{ instanceId, finishId }] = s.owned, path = [];
  for (;;) {
    const info = M.gradeUpInfo(s.owned[0].rarity); if (!info) break;
    const out = R.gradeUpItem(catalog, s, instanceId); path.push(out.to);
    assert.deepEqual([s.cash - out.state.cash, s.credits - out.state.credits, out.prestigeGained, out.item.finishId, out.item.modifier.band], [info.cash, info.credits, 0, finishId, out.to]); s = out.state;
  }
  assert.deepEqual(path, ['uncommon', 'rare', 'epic', 'legendary']); assert.equal(R.prestigeSummary(s).lifetimePrestige, life);
  assert.equal(code(() => R.gradeUpItem(catalog, s, instanceId)), 'MAX_GRADE');
  const v = rich(R.spinBatch(catalog, 'vault_crate', R.initialState(3), 300, { visuals: false }).state), of = f => v.owned.find(f).instanceId;
  assert.equal(code(() => R.gradeUpItem(catalog, v, of(i => i.edition))), 'EDITION_LOCKED');
  assert.equal(code(() => R.gradeUpItem(catalog, { ...v, owned: v.owned.map(i => ({ ...i, edition: null })) }, of(i => i.rarity === 'mythic'))), 'MAX_GRADE');
});
test('10,000-spin audits land within 2 points on rarity and 1 point on Crate Motors', () => {
  for (const id of MACHINES) for (const pity of [true, false]) {
    const a = R.runOddsAudit(catalog, id, 10000, 9, { pity });
    assert.equal(sum(a.counts), 10000); assert(a.maxExpectedErrorPct < 2, id + ' ' + a.maxExpectedErrorPct);
    assert.equal(a.motorWeight, R.MOTOR_WEIGHT[id]); assert(a.motorErrorPct < 1, id + ' motors ' + a.motorErrorPct); assert(Math.abs(a.motorRate - a.motorWeight) < .01); assert.equal(sum(a.motorCounts), Math.round(a.motorRate * 10000));
    if (pity) console.log('     ' + id + ': rarity max error ' + a.maxExpectedErrorPct.toFixed(2) + ' points, Crate Motors ' + (a.motorRate * 100).toFixed(2) + '% against ' + (a.expectedMotorRate * 100).toFixed(2) + '% expected');
    if (!a.pity) assert(a.maxErrorPct < 2);
  }
});

// ---------- scenarios found with the real core, then replayed through the page ----------
const save = (state, prefs = {}, before = null) => JSON.stringify({ v: 3, state, prefs, before });
/** The version 2 lab: engine crates, engine layouts as categories, no up-roll fields and one chassis_grip prefix group. */
const saveV2 = (state, prefs) => {
  const s = plain(state);
  for (const i of s.owned) if (i.modifier) {
    delete i.modifier.upRolled; delete i.modifier.upRollSteps;
    if (['suspension', 'cage_chassis', 'wheels_tires'].includes(i.modifier.group)) { i.modifier.id = i.modifier.id.replace(i.modifier.group, 'chassis_grip'); i.modifier.group = 'chassis_grip'; }
  }
  return JSON.stringify({ v: 2, state: s, prefs, before: null });
};
/** An owned body panel, as an older release could drop it. */
const panelItem = (n, p, more) => ({ instanceId: 'item-' + n, itemId: p.id, kind: 'parts', name: p.name, category: 'chassis', rarity: p.rarity, finishId: Object.values(R.FINISHES).find(f => f.rarities.includes(p.rarity)).id, edition: null, source: 'pro_crate',
  modifier: { id: 'chassis_grip_' + p.rarity + '_featherweight', label: 'Featherweight', band: p.rarity, group: 'chassis_grip', deltas: { weightPct: -10 } }, reforgeCount: 2, ...more });
/** The same lab as the first release saved it: no cash, prefixes or shop counts. */
const saveV1 = state => {
  const { cash, reforges, gradeUps, ...rest } = plain(state);
  return JSON.stringify({ v: 1, state: { ...rest, owned: rest.owned.map(({ modifier, reforgeCount, ...i }) => i) }, prefs: { machineId: 'pro_crate' }, before: null });
};
const priceOf = i => M.reforgeCost(everything.find(([e]) => e.id === i.itemId)[0], i.rarity, R.RARITIES[i.rarity].salvageCredits);
function seedFor(machineId, want, view) {
  for (let seed = 1; seed < 60000; seed++) {
    const { drop } = R.spin(catalog, machineId, R.initialState(seed), { visuals: false });
    if (want(drop)) return { seed, machineId, view, drop };
  }
  return assert.fail('no seed for ' + machineId);
}

const motorBadge = x => (x < 1e-9 ? '0' : x > 1 - 1e-9 ? '100' : '~' + Math.min(99, Math.max(1, Math.round(x * 100)))) + '% Motors';

// ---------- real browser ----------
const SIZES = [[390, 844], [320, 720], [844, 390], [1280, 900]];
async function browser(sizes, part) {
  const exe = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p)) || assert.fail('No Edge or Chrome. Set BROWSER_PATH');
  const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-extensions', '--user-data-dir=' + path.join(temp, 'profile'), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const ws = await new Promise((ok, no) => { let s = ''; child.stderr.on('data', d => { s += d; const m = /listening on (ws:\S+)/.exec(s); if (m) ok(m[1]); }); setTimeout(() => no(Error('browser did not start')), 20000).unref(); });
    const socket = new WebSocket(ws); await new Promise(ok => { socket.onopen = ok; });
    let id = 0; const waiting = new Map(), errors = [], requests = [];
    socket.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id) waiting.get(m.id)(m);
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' || m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(JSON.stringify(m.params));
      else if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
    };
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, m => m.error ? no(Error(method + ': ' + m.error.message)) : ok(m.result)); socket.send(JSON.stringify({ id, method, params, sessionId })); });
    for (const [width, height] of sizes) await page(width, height, part, send, errors, requests);
    await send('Browser.close').catch(() => {});
  } finally {
    if (child.exitCode === null) { await new Promise(r => { child.once('exit', r); setTimeout(r, 3000).unref(); }); if (child.exitCode === null) child.kill(); }
  }
}
async function page(width, height, part, send, errors, requests) {
  const size = width + 'x' + height, touch = width < 1000, t0 = Date.now();
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), P = (m, p) => send(m, p, sessionId);
  for (const d of ['Runtime', 'Log', 'Network', 'Page']) await P(d + '.enable');
  await P('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
  await P('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const run = async (body, ...args) => {
    const r = await P('Runtime.evaluate', { expression: '(async(...args)=>{const $=id=>document.getElementById(id),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],shown=n=>n.getClientRects().length>0,saved=()=>JSON.parse(localStorage.getItem("' + STORE + '"));' + body + '})(' + args.map(a => JSON.stringify(a)).join(',') + ')', awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(size + ' ' + body.slice(0, 120) + '\n' + r.exceptionDetails.exception.description);
    return r.result.value;
  };
  const ready = async (what, body, tries = 240) => { for (let i = 0; i < tries; i++) { if (await run('return !!(' + body + ')')) return; await sleep(40); } throw Error(size + ' timed out: ' + what); };
  const open = async stored => {
    // A page that is already open can take the new save directly.
    if (stored === undefined || !await run('return location.protocol==="file:"&&!!$("machines")')) await P('Page.navigate', { url: pathToFileURL(bundle).href });
    await ready('load', '$("machines")?.children.length===3');
    if (stored === undefined) return;
    await run('if(args[0]===null)localStorage.removeItem("' + STORE + '");else localStorage.setItem("' + STORE + '",args[0])', stored);
    await P('Page.navigate', { url: 'about:blank' });
    await P('Page.navigate', { url: pathToFileURL(bundle).href }); await ready('reload', '$("machines")?.children.length===3');
  };
  const calm = on => P('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] });
  /** A real tap or click in the middle of the element, so covered controls fail. */
  const tap = async selector => {
    const at = await run('const n=q(args[0]);if(!n)throw Error("no "+args[0]);n.scrollIntoView({block:"center",behavior:"instant"});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);if(!n.contains(hit))throw Error(args[0]+" is covered by "+(hit&&(hit.id||hit.className)));return {x,y}', selector);
    if (touch) { await P('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await P('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else for (const type of ['mousePressed', 'mouseReleased']) await P('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await sleep(touch ? 60 : 20);
  };
  const shot = async (name, full = false) => {
    if (!process.env.SHOTS) return;
    if (full) await run('scrollTo(0,0)');
    const { cssContentSize: z } = await P('Page.getLayoutMetrics');
    const r = await P('Page.captureScreenshot', full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(z.height, 2400), scale: 1 } } : {});
    fs.writeFileSync(path.join(process.env.SHOTS, name + '-' + width + '.png'), Buffer.from(r.data, 'base64'));
  };
  let targets = 0;
  const check = async what => {
    // Targets are measured at rest, after any one-off pop-in has ended.
    await run('await Promise.all(document.getAnimations().filter(a=>a.effect.getComputedTiming().endTime!==Infinity).map(a=>a.finished.catch(()=>{})))');
    const r = await run(`const name=n=>(n.id||n.className||n.tagName)+':'+n.textContent.slice(0,24),live=all('button,select,input,a,summary,[tabindex]').filter(n=>shown(n)&&n.tagName!=='SECTION');
      const clipped=n=>{for(let p=n.parentElement;p&&p!==document.body;p=p.parentElement)if(getComputedStyle(p).overflowX!=='visible')return true;return false};
      const ids=all('[id]').map(n=>n.id);
      return {scroll:document.documentElement.scrollWidth,inner:innerWidth,targets:live.length,dupes:ids.filter((x,i)=>ids.indexOf(x)!==i),
       small:live.filter(n=>{const b=n.getBoundingClientRect();return b.height<43.9||b.width<43.9}).map(name),
       wide:all('body *').filter(n=>shown(n)&&!clipped(n)&&!n.classList.contains('sr')&&(n.getBoundingClientRect().right>innerWidth+1||n.getBoundingClientRect().left<-1)).map(name),
       cut:all('button,.badge,.tag,.chip,.pill,.axis,.sleeper,.buff,.headline,.finish,.warn,.motors,.motor,.compare dd,summary,td,th').filter(n=>shown(n)&&n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).display!=='inline').map(name),
       banned:/\\bwear\\b|durab|undefined|NaN|\\[object/i.test(document.body.innerText),inner2:$('sheet').open&&$('sheetIn').scrollWidth>$('sheetIn').clientWidth+1}`);
    assert(!r.banned, size + ' ' + what + ' shows a paused or broken word');
    assert(r.scroll <= r.inner && !r.inner2, size + ' ' + what + ' overflows ' + JSON.stringify(r));
    for (const k of ['small', 'wide', 'cut', 'dupes']) assert.deepEqual(r[k], [], size + ' ' + what + ' ' + k);
    targets += r.targets;
  };
  /** The landed card under the needle, or the three stops on the payline, must be the saved drop. */
  const aligned = async (view, drop) => {
    const r = await run(`const mid=n=>{const b=n.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]};
      if(args[0]==='pcr'){const card=$('tape').children[44];return {off:mid(card)[0]-mid($('needle'))[0],item:card.dataset.item,n:$('tape').children.length}}
      return {offs:all('.reel').map(r=>mid(r.querySelectorAll('.stop')[20])[1]-mid($('payline'))[1]),values:all('.reel').map(r=>r.querySelectorAll('.stop')[20].dataset.value)}`, view);
    if (view === 'pcr') { assert(Math.abs(r.off) < 1, size + ' needle is off by ' + r.off); assert.equal(r.item, drop.tape[44].itemId); assert.equal(r.n, 56); }
    else { for (const o of r.offs) assert(Math.abs(o) < 1.5, size + ' payline is off by ' + r.offs); assert.deepEqual(r.values, drop.reels.reels.map(s => s.value)); }
  };
  /** The whole item face, read back from the page and compared with the core: badges, sleeper banner, headline order, colors, numbers and finish. */
  const faced = async (selector, item, what) => {
    const r = await run(`const n=q(args[0]),own=e=>e.childNodes.length?[...e.childNodes].filter(c=>!c.classList?.contains("sr")).map(c=>c.textContent).join("|"):"",h=n.querySelector(".headline"),p=h.querySelector(".prefix"),box=e=>e.getBoundingClientRect();
      const kids=[...n.querySelectorAll(".axes,.sleeper,.headline,.buffs,.finish")],tops=kids.map(k=>box(k).top);
      return {axes:[...n.querySelectorAll(".axis")].map(a=>a.dataset.axis+": "+a.textContent),sleeper:n.querySelector(".sleeper")?.textContent??null,headline:h.textContent,first:h.firstChild===p,upper:getComputedStyle(p).textTransform,bold:getComputedStyle(p).fontWeight,
       tint:p.style.getPropertyValue("--b"),apart:getComputedStyle(p).color!==getComputedStyle(h).color,buffs:[...n.querySelectorAll(".buff")].map(b=>[own(b),b.classList[1],getComputedStyle(b).borderStyle]),finish:n.querySelector(".finish").textContent,
       ordered:tops.every((t,i)=>!i||t>tops[i-1]),sizes:[h,n.querySelector(".buff"),n.querySelector(".finish")].map(e=>parseFloat(getComputedStyle(e).fontSize))}`, selector);
    const mod = item.modifier, entry = everything.find(([e]) => e.id === item.itemId)[0], name = entry.name || entry.game_name, deltas = M.formatDeltas(mod);
    assert(r.sizes[0] > r.sizes[1] && r.sizes[1] > r.sizes[2], what + ' type sizes ' + r.sizes); delete r.sizes;
    assert.deepEqual(r, { axes: ['rarity: ' + R.RARITIES[item.rarity].tag + ' ' + R.RARITIES[item.rarity].label, 'tier: ' + (item.kind === 'engines' ? 'Crate Motor · T' : 'Tier T') + entry.tier, 'band: Prefix: ' + R.RARITIES[mod.band].label + ' band'],
      sleeper: mod.upRolled ? '★ Sleeper Up-Roll (+' + mod.upRollSteps + ')' : null, headline: mod.label + ' ' + name, first: true, upper: 'uppercase', bold: '700', tint: R.RARITIES[mod.band].color, apart: true,
      buffs: deltas.length ? deltas.map(d => [d.text, d.good ? 'good' : 'bad', d.good ? 'solid' : 'dashed']) : [['—|Stock tolerance (0%)', 'flat', 'dotted']],
      finish: 'Finish: ' + R.FINISHES[item.finishId].label + ' · 1.00× Cosmetic Only' + (item.rarity === 'mythic' ? 'Capped at Legendary Spec · Zero P2W' : ''), ordered: true }, size + ' ' + what);
  };
  /** The name, prefix and first number are on screen without scrolling the sheet. */
  const heroFits = async what => assert(await run('const b=q("#sheet .buff").getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight'), size + ' ' + what + ' hero numbers are below the fold');
  /** No tape card may hint at a prefix, on the winner or on a neighbor. */
  const unspoiled = async drop => assert.deepEqual(await run('return [$("tape").querySelectorAll(".prefix,.buff,.axis,.sleeper,.face").length,$("slotWin").querySelectorAll(".prefix,.buff,.axis,.sleeper,.face").length,[...$("tape").children].map(c=>c.textContent)]'), [0, 0, drop.tape.map(c => c.name + (c.kind === 'engines' ? 'Crate Motor' : '') + c.tag)], size + ' tape says more than name, kind and tier');
  const sheet = () => run('return {text:$("sheet").innerText,rarity:$("sheetIn").dataset.r,open:$("sheet").open}');

  const vault = R.spinBatch(catalog, 'vault_crate', R.initialState(3), 400, { visuals: false }).state;
  let s;
  if (part !== 'shop') {
  await open(null); await check('idle'); await shot('idle', true);
  if (touch && height > width) assert(await run('return $("spin1").getBoundingClientRect().bottom<=innerHeight'), size + ' Spin is below the first screen by ' + await run('return $("spin1").getBoundingClientRect().bottom-innerHeight'));
  assert.equal(await run('return $("soundBtn").getAttribute("aria-pressed")'), 'false');

  // Three unified crates with a live Crate Motor chance on each.
  assert.deepEqual(await run('return all("#machines button").map(b=>[b.dataset.id,b.querySelector(".motors").textContent])'), [['street_crate', '~8% Motors'], ['pro_crate', '~10% Motors'], ['vault_crate', '~12% Motors']]);
  for (const id of ['category', 'invCategory']) assert.deepEqual(await run('return [...$(args[0]).children].map(b=>b.dataset.category)', id), ['', 'crate_motor', ...CATEGORIES.slice(0, -1)]);
  assert.deepEqual(await run('return [...$("category").children].map(b=>b.textContent)').then(t => [...t.slice(0, 2), ...t.slice(-3)]), ['All', 'Crate Motors', 'Suspension & Links', 'Cage & Chassis Fab', 'Wheels & Tires']);

  // Three crates, both views, twice, instant. Every result is compared with the core run from the same state.
  await calm(true); await open(save(R.initialState(41)));
  let state = R.initialState(41), n = 0;
  for (const machineId of [...MACHINES, ...MACHINES]) {
    await tap('#machines button[data-id=' + machineId + ']');
    for (const view of ['pcr', 'slot']) {
      await tap(view === 'pcr' ? '#viewPcr' : '#viewSlot');
      const want = R.spin(catalog, machineId, state, { pity: true, requireEdition: false }); state = want.state; n++;
      await tap('#spin1'); await ready('reveal', '$("sheet").open');
      assert.deepEqual(await run('return saved().state'), plain(state), size + ' ' + machineId + ' ' + view);
      await aligned(view, want.drop);
      const s = await sheet(); assert.equal(s.rarity, want.drop.rarity); await faced('#sheet .hero', want.drop.item, 'reveal'); await heroFits('reveal'); await unspoiled(want.drop); assert.match(s.text, want.drop.isNewDiscovery ? /New Discovery \+\d+ prestige/ : /Duplicate|Found before/);
      if (n < 3) await check('reveal ' + view);
      await tap('#sheet [data-act=keep]');
    }
  }
  assert.equal(await run('return $("recent").children.length'), 12);
  await check('after 12 spins'); await shot('after', true);

  // Each category pill limits the next drop, and the motor chance follows it.
  for (const [i, category] of ['suspension', 'cage_chassis', 'wheels_tires', 'crate_motor'].entries()) {
    const start = R.initialState(50 + i), want = R.spin(catalog, 'pro_crate', start, { category }); await open(save(start, { machineId: 'pro_crate' })); await tap('#category [data-category=' + category + ']');
    assert.deepEqual(await run('return all("#category [aria-pressed=true]").map(b=>b.dataset.category)'), [category]); assert.equal(await run('return q("#machines [data-id=pro_crate] .motors").textContent'), { suspension: '0% Motors', cage_chassis: null, wheels_tires: '0% Motors', crate_motor: '100% Motors' }[category] ?? motorBadge(R.effectiveOdds('pro_crate', start, start.editions, { catalog, category }).motorChance.total));
    await tap('#spin1'); await ready(category, '$("sheet").open'); assert.deepEqual(await run('return saved().state'), plain(want.state)); assert(want.drop.categoryFallback || want.drop.item.category === category);
    await faced('#sheet .hero', want.drop.item, category); await unspoiled(want.drop); if (category === 'crate_motor') { assert.equal(want.drop.item.kind, 'engines'); await check('motor reveal'); await shot('motor'); } await tap('#sheet [data-act=keep]');
    if (category === 'crate_motor') { await tap('#viewSlot'); assert.equal(await run('return all(".reel")[0].querySelectorAll(".stop")[20].querySelector(".nm").textContent'), 'Crate Motors'); await check('motor slot'); await shot('motor-slot'); }
  }

  // A +2 and a +1 sleeper: the banner shows on the reveal, never on the tape.
  for (const steps of [2, 1]) {
    const lucky = seedFor('street_crate', d => d.item.modifier.upRollSteps === steps && d.rarity === 'common'); await open(save(R.initialState(lucky.seed))); await tap('#spin1'); await ready('sleeper', '$("sheet").open');
    await faced('#sheet .hero', lucky.drop.item, 'sleeper'); await heroFits('sleeper'); assert.match((await sheet()).text, new RegExp('★ SLEEPER UP-ROLL \\(\\+' + steps + '\\)')); assert.notEqual(await run('return getComputedStyle(q("#sheet .sleeper")).boxShadow'), 'none');
    await unspoiled(R.spin(catalog, 'street_crate', R.initialState(lucky.seed)).drop); await check('sleeper'); await shot('sleeper-' + steps);
  }

  // Mythic edition on a Legendary part, two-tap salvage, retired serial.
  const edition = seedFor('vault_crate', d => d.item.edition && d.rarity === 'mythic'), minted = R.spin(catalog, 'vault_crate', R.initialState(edition.seed)).drop.item;
  await open(save(R.initialState(edition.seed), { machineId: 'vault_crate' })); await tap('#spin1'); await ready('edition', '$("sheet").open');
  s = await sheet(); assert(s.text.includes('#001/' + minted.edition.cap)); assert.match(s.text, /catalog lists this item as \[LEG\] Legendary\. This copy is Mythic/); assert.match(s.text, /Capped at Legendary Spec · Zero P2W/); assert.equal(minted.modifier.band, 'legendary'); await faced('#sheet .hero', minted, 'Mythic reveal'); await check('edition'); await shot('edition');
  await tap('#sheet [data-act=salvage]'); assert.equal((await run('return saved().state.owned.length')), 1); await tap('#sheet [data-act=salvage]');
  assert.deepEqual(await run('const s=saved().state;return [s.owned.length,s.editions.find(e=>e.id===args[0]).issued,s.credits,$("sheet").open]', minted.edition.editionId), [0, 1, 600 + R.RARITIES.mythic.salvageCredits, false]);

  // Real motion: PCR reel to its end, then a skipped one, then a slot tease that ends in a jackpot.
  await calm(false); await open(save(R.initialState(12)));
  const roll = R.spin(catalog, 'street_crate', R.initialState(12)); await tap('#spin1');
  assert.deepEqual(await run('return [shown($("skipBtn")),shown($("spin1")),$("credits").textContent]'), [true, false, '600']);
  const seen = await run('const w=[];for(let i=0;i<6;i++){w.push(new DOMMatrix(getComputedStyle($("tape")).transform).m41);await new Promise(r=>setTimeout(r,60))}return w'); assert(seen.every((x, i) => !i || x <= seen[i - 1]) && seen[5] < seen[0] - 200, 'tape moves ' + seen);
  await unspoiled(roll.drop); assert.equal(await run('return [$("live").textContent,$("stageNote").textContent].join("")'), ''); await shot('rolling'); await check('rolling');
  await ready('landing', 'shown($("spin1"))', 200); await aligned('pcr', roll.drop); await ready('reveal', '$("sheet").open'); await shot('reveal'); await tap('#sheet [data-act=again]');
  await sleep(200); const second = R.spin(catalog, 'street_crate', roll.state); await tap('#skipBtn'); assert(await run('return shown($("spin1"))')); await aligned('pcr', second.drop); await ready('reveal', '$("sheet").open');
  assert.deepEqual(await run('return saved().state'), plain(second.state), 'skipping changes nothing'); await tap('#sheet [data-act=keep]');

  const jack = seedFor('pro_crate', d => d.reels.tease && d.reels.jackpot?.kind === 'respin'), won = R.spin(catalog, jack.machineId, R.initialState(jack.seed));
  await open(save(R.initialState(jack.seed), { machineId: jack.machineId, view: 'slot' })); await tap('#spin1');
  await ready('tease', 'q(".reel.tease")', 120); assert.deepEqual(await run('return all(".reel").map(r=>r.classList.contains("locked"))'), [true, true, false]); assert.match(await run('return $("stageNote").textContent'), /Two tiers match/); await shot('tease');
  await ready('jackpot', '$("sheet").open', 200); await aligned('slot', won.drop); s = await sheet(); assert.match(s.text, /3-Match Jackpot: Free Respin Token/); await check('jackpot'); await shot('jackpot');
  await tap('#sheet [data-act=keep]'); await shot('jackpot-stage'); await calm(true); assert.match(await run('return $("tokenBtn").textContent'), /\(1\)/); await tap('#tokenBtn'); await ready('token spin', '$("sheet").open');
  assert.deepEqual(await run('return saved().state'), plain(R.spin(catalog, jack.machineId, won.state, { useRespinToken: true }).state)); assert.match((await sheet()).text, /Respin token used/); await tap('#sheet [data-act=keep]');

  // Spin 5x, inspect one, auto-salvage.
  await open(save(R.initialState(9), { machineId: 'street_crate', category: 'crate_motor', auto: true }));
  const five = R.spinBatch(catalog, 'street_crate', R.initialState(9), 5, { autoSalvageDuplicates: true, category: 'crate_motor' }); await tap('#spin5'); await ready('batch', 'shown($("batch"))');
  assert.deepEqual(await run('return saved().state'), plain(five.state)); assert.equal(await run('return $("batch").children.length'), 5); assert(five.drops.some(d => d.autoSalvaged)); await check('batch'); await shot('batch', true);
  for (let i = 0; i < 5; i++) await faced('#batch button:nth-child(' + (i + 1) + ')', five.drops[i].item, 'batch card');
  const batchOf = want => { for (let seed = 1; seed < 60000; seed++) if (R.spinBatch(catalog, 'street_crate', R.initialState(seed), 5, { visuals: false }).drops.some(want)) return seed; };
  for (let i = 0; i < 5; i++) { await tap('#batch button:nth-child(' + (i + 1) + ')'); s = await sheet(); assert(s.text.includes(five.drops[i].item.name)); assert.match(s.text, five.drops[i].autoSalvaged ? /Auto-salvaged/ : /New Discovery|Duplicate/); assert.equal(await run('return !!q("#sheet [data-act=shop]")'), !five.drops[i].autoSalvaged); await tap('#sheet [data-act=keep]'); }

  const pack = batchOf(d => d.item.modifier.upRollSteps === 2), packed = R.spinBatch(catalog, 'street_crate', R.initialState(pack), 5).drops; await open(save(R.initialState(pack))); await tap('#spin5'); await ready('sleeper batch', 'shown($("batch"))');
  for (let i = 0; i < 5; i++) await faced('#batch button:nth-child(' + (i + 1) + ')', packed[i].item, 'sleeper batch'); await check('sleeper batch'); await shot('sleeper-batch', true);

  // Pity bars: soft, then guaranteed. Off holds them. Crate Motors use them too.
  await open(save({ ...R.initialState(4), sinceRare: 3, sinceEpic: 11, sinceLegendary: 30 }));
  let meters = await run('return all(".meter").map(m=>m.innerText.replace(/\\s+/g," "))'); assert.match(meters[0], /Rare\+ 3\/5/); assert.match(meters[1], /Epic\+ 11\/12 NEXT GUARANTEED/); assert.match(meters[2], /Legendary\+ 30\/40 Soft pity/);
  await tap('#pityBtn'); assert((await run('return all(".meter .state").map(m=>m.textContent)')).every(t => t === 'On hold')); await tap('#pityBtn');
  await tap('#spin1'); await ready('pity', '$("sheet").open'); assert.match((await sheet()).text, /Epic\+ pity/); await tap('#sheet [data-act=keep]');
  assert.match(await run('return $("pityNote").textContent'), /All three crates share/);

  }
  if (part !== 'drops') {
  await calm(true);
  // Inventory: bulk salvage, filters, craft.
  const expected = R.salvageDuplicates(vault);
  await open(save(vault)); await tap('#tabInv'); await check('inventory'); assert(await run('const r=document.createRange();r.selectNodeContents(q(".logo"));const a=r.getBoundingClientRect(),b=q(".chip").getBoundingClientRect();return a.right<=b.left||a.bottom<=b.top'), size + ' title runs into the balances'); await shot('inventory', true);
  await tap('#list .act[data-act=salvage]'); assert.equal(await run('return saved().state.owned.length'), vault.owned.length - 1); await open(save(vault)); await tap('#tabInv');
  await tap('#dupesBtn'); assert.deepEqual(await run('return saved().state'), plain(expected.state)); assert(await run('return $("dupesBtn").disabled')); await check('salvaged');
  await tap('#moreBtn'); await run('$("rarity").value="mythic";$("rarity").dispatchEvent(new Event("change"))'); assert.equal(await run('return all("#list .item").length'), expected.state.owned.filter(i => i.rarity === 'mythic').length);
  await tap('#list .open'); assert.match((await sheet()).text, /1\.00× Cosmetic Only[\s\S]*Capped at Legendary Spec · Zero P2W/); await check('inspect'); await tap('#sheet [data-act=keep]');
  await run('$("rarity").value="";$("rarity").dispatchEvent(new Event("change"));$("search").value="colossus";$("search").dispatchEvent(new Event("input"))'); await tap('#modeCraft'); await check('craft'); await shot('craft', true); await tap('#list .open');
  assert.deepEqual(await run('const b=q("[data-finish=serialized_mythic]");return [b.disabled,/Not craftable/.test(b.textContent)]'), [true, true]); await check('craft sheet'); await shot('craft-sheet');
  await tap('[data-finish=prismatic_carbon][data-tier=mythic]'); const funds = await run('return saved().state.credits');
  if (funds >= R.RARITIES.mythic.craftCost) { await tap('#sheet [data-act=craft]'); assert.deepEqual(await run('const s=saved().state;return [s.credits,s.owned.at(-1).source,s.owned.at(-1).rarity]'), [funds - R.RARITIES.mythic.craftCost, 'craft', 'mythic']); const made = await run('return [$("toast").textContent,saved().state.owned.at(-1).modifier]'); assert(made[0].includes(': ' + made[1].label), made[0]); } else assert.fail('test save should afford a Mythic');
  await open(save({ ...R.initialState(1), credits: 0 })); await tap('#tabInv'); await tap('#modeCraft'); await tap('#list .open'); assert(await run('return q("#sheet [data-act=craft]").disabled')); await tap('#sheet .acts button:last-child'); await tap('#grantBtn'); assert.equal(await run('return saved().state.credits'), 5000);
  await tap('#cashBtn'); assert.deepEqual(await run('return [saved().state.cash,$("cash").textContent]'), [20000, '$20,000']);

  // Direct Craft: every category lists exactly its eligible items, body panels nowhere, all 31 Crate Motors, and one can be crafted.
  const listed = () => run('while(shown($("moreBtn")))$("moreBtn").click();return all("#list [data-craft]").map(n=>n.dataset.craft).sort()'), ids = list => list.map(e => e.id).sort();
  await open(save(rich(R.initialState(1)))); await tap('#tabInv'); await tap('#modeCraft'); assert.deepEqual(await listed(), ids(everything.map(([e]) => e))); assert.equal(await run('return $("listNote").textContent'), '317 craftable');
  for (const c of ['suspension', 'cage_chassis', 'wheels_tires', 'crate_motor']) { await tap('#invCategory [data-category=' + c + ']'); assert.deepEqual(await listed(), ids(c === 'crate_motor' ? catalog.engines : catalog.parts.filter(p => p.category === c))); if (c === 'cage_chassis') { await check('cage craft'); await shot('cage', true); } }
  await tap('#invCategory [data-category=""]'); for (const [words, n] of [['carbon hood', 0], ['lexan', 0], ['crate motors', 31]]) { await run('$("search").value=args[0];$("search").dispatchEvent(new Event("input"))', words); assert.equal((await listed()).length, n, words); }
  await tap('#list .open'); await tap('#sheet [data-act=craft]'); assert.deepEqual(await run('const i=saved().state.owned.at(-1);return [i.kind,i.category,i.source]'), ['engines', 'crate_motor', 'craft']);

  // Machine Shop from the reveal: reforge with cash and CC, grade a Common up to Legendary. Every step matches the core.
  const low = seedFor('street_crate', d => d.rarity === 'common' && bad(d.item.modifier) && d.item.modifier.label === 'Rough-Cast' && d.item.kind === 'parts'), one = () => run('return saved().state');
  let mine = rich(R.initialState(low.seed)); await open(save(mine)); await tap('#spin1'); await ready('low roll', '$("sheet").open'); const first = R.spin(catalog, 'street_crate', mine); mine = first.state;
  const bench = mine.owned[0].instanceId, prestige = R.prestigeSummary(mine).lifetimePrestige; await faced('#sheet .hero', first.drop.item, 'low roll'); await check('low roll'); await shot('low-roll');
  await tap('#sheet [data-act=shop]'); await check('machine shop'); await shot('shop');
  const entry = everything.find(([e]) => e.id === mine.owned[0].itemId)[0], poolIds = k => run('return all("[data-pool="+args[0]+"] li").map(n=>[n.dataset.mod,[...n.querySelectorAll(".buff")].map(p=>[...p.childNodes].filter(c=>!c.classList?.contains("sr")).map(c=>c.textContent).join(""))])', k);
  /** Every band the published table allows, in order, with exact numbers. */
  const poolRows = (e, kind, rarity) => Object.keys(M.UPROLL_ODDS[rarity]).flatMap(b => M.modifiersFor(e, kind, b === M.effectiveBand(rarity) ? rarity : b)).map(m => [m.id, M.formatDeltas(m).length ? M.formatDeltas(m).map(d => d.text) : ['—Stock tolerance (0%)']]);
  /** A sleeper asks for a second, later tap. Anything else reforges at once. */
  const reforge = async (act, lucky) => { await tap('#sheet [data-act=' + act + ']'); if (lucky) { await sleep(450); await tap('#sheet [data-act=' + act + ']'); } };
  assert.deepEqual(await poolIds('pool'), poolRows(entry, 'parts', 'common'));
  for (const [act, currency, text] of [['reforge-cash', 'cash', x => '$' + x.toLocaleString('en-US')], ['reforge-cc', 'credits', x => x + ' CC'], ['reforge-cash', 'cash', x => '$' + x.toLocaleString('en-US')]]) {
    const was = mine.owned[0], out = R.reforgeItem(catalog, mine, bench, { currency }); mine = out.state;
    assert.equal(await run('return q("[data-act="+args[0]+"]").textContent', act), 'Reforge (' + text(priceOf(was)[currency]) + ')');
    await reforge(act, was.modifier.upRolled); assert.deepEqual(await one(), plain(mine)); await faced('#sheet .hero', out.item, act);
    s = await sheet(); assert(s.text.includes(was.modifier.label + ' → ' + out.item.modifier.label)); assert.match(s.text, /\+0 Prestige/); assert(s.text.includes('Reforge count: ' + out.item.reforgeCount)); assert.notEqual(was.modifier.id, out.item.modifier.id);
    assert.equal(await run('return document.activeElement.dataset.act'), act);
  }
  await check('reforged'); await shot('reforged');
  for (const to of ['uncommon', 'rare', 'epic', 'legendary']) {
    const info = M.gradeUpInfo(mine.owned[0].rarity), kept = mine.owned[0].modifier.upRolled, out = R.gradeUpItem(catalog, mine, bench); mine = out.state;
    assert.deepEqual(await poolIds('next'), kept ? [] : poolRows(entry, 'parts', to));
    assert.equal(await run('return q("[data-act=grade-up]").textContent'), 'Grade Up ($' + info.cash.toLocaleString('en-US') + ' + ' + info.credits + ' CC)'); await tap('#sheet [data-act=grade-up]');
    assert.deepEqual(await one(), plain(mine)); s = await sheet(); assert.equal(s.rarity, to); await faced('#sheet .hero', out.item, to); if (to === 'rare') { await check('graded up'); await shot('graded'); }
  }
  const lock = () => run('const b=q("[data-act=grade-up]");return [b.disabled,b.textContent]');
  assert.deepEqual(await lock(), [true, 'Max Grade — Capped at Legendary']); assert.equal(R.prestigeSummary(await one()).lifetimePrestige, prestige); await check('max grade');

  // Spec-Class: the toggle shows factory ratings, off shows the prefix, and nothing is saved either way.
  const compare = () => run('return all(".compare [data-stat]").map(n=>[n.dataset.stat,...[...n.children].slice(1).map(c=>c.textContent),n.lastChild.className])'), built = M.applyPartModifier(entry, mine.owned[0].modifier);
  const on = await compare(); assert(on.length > 0); for (const [, now, was, change, tone] of on) { assert.notEqual(now, was.replace('Spec-Class ', '')); assert.match(change, /^[+-]/); assert.match(tone, /good|bad/); }
  const single = on.find(r => r[0] === 'weight_lb' || /^stats\.\w+$/.test(r[0]) && typeof entry.stats[r[0].slice(6)] === 'number'), read = e => single[0] === 'weight_lb' ? e.weight_lb : e.stats[single[0].slice(6)] || 0;
  if (single) assert.deepEqual([parseFloat(single[1].replaceAll(',', '')), parseFloat(single[2].replace('Spec-Class ', '').replaceAll(',', ''))], [read(built), read(entry)].map(x => Number(x.toPrecision(5))));
  await tap('#sheet [data-act=spec-class]'); const off = await compare(); assert.deepEqual(off.map(r => r[0]), on.map(r => r[0])); for (const [, now, was, change] of off) { assert.equal('Spec-Class ' + now, was); assert.equal(change, '1.00×, no change'); }
  assert.match((await sheet()).text, /Spec-Class 1\.00×: factory ratings only/); assert.deepEqual(await one(), plain(mine)); await check('spec class'); await shot('spec-class'); await tap('#sheet [data-act=spec-class]'); assert.deepEqual(await compare(), on);
  await tap('#sheet [data-act=keep]'); assert.equal(await run('return $("sheet").open'), false);

  // Sleepers: an amber warning, a deliberate second tap for cash and CC, a clear loss, and a grade-up that keeps the prefix.
  const lucky = seedFor('street_crate', d => d.rarity === 'common' && d.item.modifier.upRollSteps === 2), owned = rich(R.spin(catalog, 'street_crate', R.initialState(lucky.seed)).state), it = owned.owned[0].instanceId, was = owned.owned[0].modifier;
  const say = b => R.RARITIES[b].label, label = act => run('return q("#sheet [data-act="+args[0]+"]").textContent', act);
  for (const [act, currency] of [['reforge-cash', 'cash'], ['reforge-cc', 'credits']]) {
    await open(save(owned)); await tap('#tabInv'); await faced('#list .item', owned.owned[0], 'sleeper row'); await tap('#list .act');
    assert.equal(await run('return q("#sheet .warn").textContent'), 'Lucky Sleeper Roll! Reforging rolls at Common odds and may downgrade this ' + say(was.band) + ' prefix.');
    if (currency === 'cash') { await check('sleeper shop'); await shot('sleeper-shop'); }
    await run('const b=q("#sheet [data-act="+args[0]+"]");b.click();b.click()', act); assert.deepEqual(await one(), plain(owned), 'a double tap never reforges a sleeper'); assert.match(await label(act), /^Confirm Reforge \(/); await check('armed'); if (currency === 'cash') await shot('sleeper-armed');
    await sleep(450); await tap('#sheet [data-act=' + act + ']'); const out = R.reforgeItem(catalog, owned, it, { currency }); assert.deepEqual(await one(), plain(out.state)); await faced('#sheet .hero', out.item, 'sleeper reforged');
    assert.equal(out.downgradedUpRoll, /Sleeper lost: Rare prefix down to/.test((await sheet()).text)); assert.equal(await run('return !!q("#sheet .warn")'), out.item.modifier.upRolled);
  }
  await open(save(owned)); await tap('#tabInv'); await tap('#list .act'); let climb = owned;
  for (const to of ['uncommon', 'rare']) {
    const out = R.gradeUpItem(catalog, climb, it); climb = out.state; assert(out.keptUpRoll); assert.match((await sheet()).text, new RegExp('Keeps your ' + was.label + ' sleeper prefix')); await tap('#sheet [data-act=grade-up]'); assert.deepEqual(await one(), plain(climb));
    assert((await sheet()).text.includes('Upgraded to ' + say(to) + ' — kept superior ' + was.label + ' sleeper roll!')); await faced('#sheet .hero', out.item, 'kept at ' + to); if (to === 'uncommon') { await check('kept'); await shot('kept'); }
  }

  // Numbered copy: reforge works, grade-up is locked. Mythic pool stays inside Legendary. Too little money disables the buttons.
  const numbered = vault.owned.find(i => i.edition && i.rarity === 'mythic'), solo = { ...vault, owned: [numbered] };
  await open(save(solo)); await tap('#tabInv'); await faced('#list .item', numbered, 'inventory row'); await tap('#list .act'); assert.deepEqual(await lock(), [true, 'Edition Locked — Serial Preserved']);
  const top = M.modifiersFor(everything.find(([e]) => e.id === numbered.itemId)[0], numbered.kind, 'legendary').map(m => m.id), can = (await poolIds('pool')).map(p => p[0]); assert(can.length > 1 && can.every(id => top.includes(id)));
  const kept = R.reforgeItem(catalog, solo, numbered.instanceId); await tap('#sheet [data-act=reforge-cash]'); assert.deepEqual(await one(), plain(kept.state)); assert((await sheet()).text.includes('#' + String(numbered.edition.serial).padStart(3, '0') + '/' + numbered.edition.cap)); await check('edition shop'); await shot('edition-shop');
  await tap('#sheet [data-act=keep]'); assert.equal(await run('return document.activeElement.dataset.instance'), numbered.instanceId);
  await open(save({ ...solo, cash: 0, credits: 0 })); await tap('#tabInv'); await tap('#list .act'); assert.deepEqual(await run('return ["reforge-cash","reforge-cc"].map(a=>{const b=q("[data-act="+a+"]");return [b.disabled,/Need .+ more/.test(b.textContent)]})'), [[true, true], [true, true]]); await check('no money');

  // A version 1 lab with retired crates and an owned panel: keeps everything, gets $10,000 and Stock-Spec prefixes, and is saved again as version 3.
  const bare = o => o.map(({ modifier, reforgeCount, ...i }) => i), motorIds = new Set(catalog.engines.map(e => e.id)), hood = panels.find(p => p.slot === 'hood'), gone = plain(vault);
  gone.owned.push(panelItem(gone.nextInstanceNum++, hood)); gone.discoveredIds.push(keyOf(gone.owned.at(-1))); gone.discoveredRarity[keyOf(gone.owned.at(-1))] = hood.rarity;
  gone.owned.forEach((i, n) => { if (motorIds.has(i.itemId)) { i.source = RETIRED[n % 3]; i.category = 'V8'; } }); gone.history.forEach((h, n) => { if (motorIds.has(h.itemId)) h.machineId = RETIRED[n % 3]; }); assert(gone.history.some(h => RETIRED.includes(h.machineId)));
  const newer = list => list.map(i => ({ ...i, category: motorIds.has(i.itemId) ? 'crate_motor' : catalog.parts.find(p => p.id === i.itemId).category, source: RETIRED.includes(i.source) ? 'street_crate' : i.source }));
  await open(saveV1(gone).replace('"machineId":"pro_crate"}', '"machineId":"builder_engine","category":"chassis"}')); const moved = await run('return saved()');
  assert.equal(moved.v, 3); assert.deepEqual([moved.prefs.machineId, moved.prefs.category], ['street_crate', '']); assert.deepEqual([moved.state.cash, moved.state.reforges, moved.state.gradeUps], [10000, 0, 0]); assert.deepEqual(bare(moved.state.owned), plain(newer(bare(gone.owned))));
  assert(moved.state.owned.every(i => i.itemId === hood.id ? i.modifier === null : i.modifier.label === 'Stock-Spec' && !Object.keys(i.modifier.deltas).length && !i.modifier.upRolled && i.reforgeCount === 0));
  for (const k of ['discoveredIds', 'discoveredRarity', 'editions', 'credits', 'rngState', 'nextInstanceNum']) assert.deepEqual(moved.state[k], gone[k], k);
  assert.deepEqual(moved.state.history, gone.history.map(h => ({ ...h, machineId: RETIRED.includes(h.machineId) ? 'street_crate' : h.machineId })));
  assert.equal(await run('return $("cash").textContent'), '$10,000'); await tap('#tabInv'); await tap('#list .act'); await tap('#sheet [data-act=reforge-cash]'); assert.equal((await one()).reforges, 1); await tap('#sheet [data-act=keep]');

  // A version 2 lab: every prefix keeps its name through the group split, a name its new group lacks moves within its band, and panels lose theirs.
  const mixed = R.spinBatch(catalog, 'street_crate', R.initialState(31), 250, { visuals: false }).state; mixed.owned = mixed.owned.filter(i => !i.modifier.upRolled); assert(['suspension', 'cage_chassis', 'wheels_tires', 'engine'].every(g => mixed.owned.some(i => i.modifier.group === g)));
  const coil = catalog.parts.find(p => p.subcategory === 'suspension' && p.rarity === 'rare'), orphan = panelItem(9000, coil, { modifier: { id: 'chassis_grip_rare_sure_foot', label: 'Sure-Foot', band: 'rare', group: 'chassis_grip', deltas: { gripPct: 2.5 } } });
  const dated = { ...mixed, nextInstanceNum: 9100, owned: [...mixed.owned, orphan, ...panels.map((p, n) => panelItem(9001 + n, p, n ? {} : { source: 'legend_engine' }))] };
  await open(saveV2(dated, { machineId: 'legend_engine', auto: true })); const two = await run('return saved()'), kin = two.state.owned.slice(mixed.owned.length); assert.deepEqual([two.v, two.prefs.machineId, two.prefs.auto], [3, 'street_crate', true]);
  assert.deepEqual(two.state.owned.slice(0, mixed.owned.length), plain(mixed.owned)); assert.deepEqual([kin[0].modifier.group, kin[0].modifier.band, kin[0].modifier.upRolled], ['suspension', 'rare', false]); assert(kin.slice(1).every(i => i.modifier === null && i.category === 'body_aero' && i.reforgeCount === 2)); assert.equal(kin[1].source, 'street_crate');
  for (const k of ['cash', 'credits', 'reforges', 'gradeUps', 'rngState', 'discoveredIds']) assert.deepEqual(two.state[k], plain(dated[k]), k);
  await tap('#tabInv'); await run('$("search").value="body panels";$("search").dispatchEvent(new Event("input"))'); assert.equal(await run('return all("#list .item").length'), 9); await check('owned panels'); await shot('panels', true); await tap('#list .act');
  assert.deepEqual(await run('return ["reforge-cash","grade-up"].map(a=>{const b=q("#sheet [data-act="+a+"]");return [b.disabled,b.textContent]})'), [[true, 'Excluded from Machine Shop'], [true, 'Excluded from Machine Shop']]); assert.equal(await run('return all("#sheet [data-shop=spec],#sheet .prefix,#sheet .warn").length'), 0); await check('panel shop'); await shot('panel-shop');
  const lost = await run('return q("#list .open").dataset.instance'), scrap = R.salvageItem(two.state, lost); await tap('#sheet [data-act=salvage]'); assert.deepEqual(await one(), plain(scrap.state)); assert(scrap.creditsAwarded > 0);
  await tap('#modeCraft'); assert.equal(await run('return all("#list .item").length'), 0);

  // Sleeper marks are worked out again from the prefix id, so a save cannot hide or fake one.
  const faked = plain(owned); faked.owned[0].modifier.upRolled = false; faked.owned[0].modifier.upRollSteps = 0; await open(save(faked)); await tap('#fastBtn'); assert.deepEqual((await one()).owned, plain(owned.owned));
  // A version 3 save survives a reload unchanged, and edited deltas are replaced by the core's own numbers.
  const cheat = plain(kept.state); cheat.owned[0].modifier.deltas = { flowPct: 500 }; cheat.owned[0].modifier.label = '<b>x</b>'; await open(save(cheat)); await tap('#fastBtn'); assert.deepEqual((await one()).owned, plain(kept.state.owned));

  // Odds, sell-out, audit.
  await open(save({ ...vault, sinceRare: 0, sinceEpic: 0, sinceLegendary: 0 }, { machineId: 'vault_crate' })); await tap('#tabOdds');
  const foot = () => run('return all("#oddsTable tfoot td").map(t=>t.textContent)'), rows = () => run('return all("#oddsTable tbody tr").map(r=>[...r.children].slice(1).map(c=>parseFloat(c.textContent)))');
  const totals = async () => { assert.deepEqual(await foot(), ['100.00%', '100.00%']); for (const c of [0, 1]) assert.equal((await rows()).reduce((a, r) => a + r[c], 0).toFixed(2), '100.00'); };
  await totals(); await check('odds');
  // Crate Motor chance by tier, the up-roll table and the ledger, each read back against the core.
  const vaultNow = { ...vault, sinceRare: 0, sinceEpic: 0, sinceLegendary: 0 }, live = R.effectiveOdds('vault_crate', vaultNow, vault.editions, { catalog }), two2 = x => (x * 100).toFixed(2) + '%';
  assert.deepEqual(await run('return all("#motorTable tbody tr").map(r=>r.children[1].textContent)'), Object.values(live.motorChance.byRarity).map(two2)); assert.equal(await run('return q("#motorTable tfoot td:last-child").textContent'), two2(live.motorChance.total));
  assert.equal(await run('return all("#motorTable tbody tr").reduce((a,r)=>a+parseFloat(r.children[2].textContent),0).toFixed(2)+"%"'), two2(live.motorChance.total));
  assert.deepEqual(await run('return all("#uprollTable tbody tr").map(r=>[...r.children].map(c=>c.textContent))'), Object.entries(M.UPROLL_ODDS).map(([r, o]) => [R.RARITIES[r].tag, ...M.BANDS.map(b => b in o ? +(o[b] * 100).toFixed(2) + '%' : '—')]));
  assert.equal(await run('return q("[data-edition=ed_founders_v10] .note").textContent'), '[LEG] ' + catalog.engines.find(e => e.id === 'eng_f1_v10').game_name + ' · Crate Motor'); assert.equal(await run('return $("oddsMachine").options.length'), 3);
  await tap('#auditBtn'); await ready('live audit', '$("auditTiles")'); const audited = R.runOddsAudit(catalog, 'vault_crate', 10000, vault.seed, { pity: true, requireEdition: false, editions: vault.editions });
  assert.deepEqual(await run('return all("#auditTiles dd").map(n=>n.textContent)'), [audited.maxExpectedErrorPct.toFixed(2), two2(audited.motorRate), two2(audited.expectedMotorRate)]); assert(audited.motorErrorPct < 1); await check('live audit'); await shot('odds-live', true);
  await tap('#sellBtn'); await totals(); assert.deepEqual((await rows()).map(r => r[1]), [55, 45, 0, 0]);
  assert.equal(await run('return all("#editions .ed").filter(e=>/SOLD OUT/.test(e.textContent)).length'), 4); assert.match(await run('return $("oddsLines").textContent'), /Mythic is sold out/); await check('sold out');
  await tap('#auditBtn'); await ready('audit', '$("auditTable")'); assert.match(await run('return $("audit").textContent'), /10,000 spins.*Max error against Expected: [01]\.\d\d/); assert.equal(await run('return all("#auditTable tfoot td").every(t=>t.textContent==="100.00%")'), true); await check('audit'); await shot('odds', true);
  await tap('#restockBtn'); await totals(); assert.deepEqual(await run('const s=saved();return [s.state.editions.map(e=>e.issued),s.before,s.prefs.editionOnly]'), [vault.editions.map(e => e.issued), null, false]);
  for (const m of MACHINES) { await run('$("oddsMachine").value=args[0];$("oddsMachine").dispatchEvent(new Event("change"))', m); await totals(); }

  // Collection: lifetime prestige stays through salvage. Seed, export, reset.
  const stat = k => run('return q(`[data-stat="${args[0]}"] dd`).textContent.replaceAll(",","")', k), life = R.prestigeSummary(vault);
  await tap('#tabColl'); assert.equal(await stat('Lifetime prestige'), String(life.lifetimePrestige)); assert.match(await run('return $("bodyNote").textContent'), /across 286 parts and 31 Crate Motors/); await check('collection'); await shot('collection', true);
  await tap('#tabInv'); await tap('#dupesBtn'); await tap('#list .open'); await tap('#sheet [data-act=salvage]'); if (await run('return $("sheet").open')) await tap('#sheet [data-act=salvage]');
  await tap('#tabColl'); assert.equal(await stat('Lifetime prestige'), String(life.lifetimePrestige)); assert.equal(await stat('Unique discoveries'), String(life.lifetimeDiscoveries)); assert.equal(await stat('Currently owned, unique'), String(life.ownedUniqueCount - 1));
  await run('$("seed").value="-3"'); await tap('#seedBtn'); assert.equal(await run('return $("seed").getAttribute("aria-invalid")'), 'true'); await run('$("seed").value="123"'); await tap('#seedBtn'); assert.deepEqual(await run('return [saved().state.seed,saved().state.rngState]'), [123, 123]);
  const file = await run('let blob;const make=URL.createObjectURL;URL.createObjectURL=b=>{blob=b;return make.call(URL,b)};HTMLAnchorElement.prototype.click=function(){window.__name=this.download};$("exportBtn").click();return [window.__name,JSON.parse(await blob.text())]');
  assert.equal(file[0], 'cinder-drop-lab-seed-123.json'); assert.deepEqual(file[1].state, await run('return saved().state'));
  await tap('#resetBtn'); assert(await run('return saved().state.owned.length') > 0); await tap('#resetBtn'); assert.deepEqual(await run('return saved().state'), plain(R.initialState(123)));

  // Arrow keys move between tabs. Sound turns on and off only when asked.
  await run('$("tabColl").focus();$("tabColl").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight"}))'); assert.equal(await run('return document.activeElement.id'), 'tabDrop');
  await tap('#soundBtn'); assert.equal(await run('return $("soundBtn").textContent'), '♪ On'); await tap('#spin1'); await ready('sound spin', '$("sheet").open'); await tap('#sheet [data-act=keep]'); await tap('#soundBtn');

  // Broken saves give a fresh lab. A name from a tampered save is never trusted.
  for (const bad of ['{', '[]', 'null', '{"v":1}', save({ ...R.initialState(1), credits: -5 }), save({ ...R.initialState(1), owned: [{ instanceId: 'item-1', kind: 'parts', itemId: '<img src=x>', rarity: 'common', finishId: 'satin_matte', edition: null }] }), save({ ...R.initialState(1), cash: 1.5 }), save({ ...R.initialState(1), reforges: null }),
    save({ ...solo, owned: [{ ...numbered, modifier: { id: 'engine_mythic_godlike', label: 'Godlike', deltas: { flowPct: 99 } } }] }), save({ ...solo, owned: [{ ...numbered, reforgeCount: -1 }] }), save(R.initialState(1)).replace('"v":3', '"v":4'), saveV1({ ...solo, owned: [{ ...numbered, rarity: 'godlike' }] }), save({ ...owned, owned: [{ ...owned.owned[0], source: 'mystery_crate' }] })]) {
    await open(bad); assert.deepEqual(await run('return [$("credits").textContent,$("cash").textContent]'), ['600', '$10,000']); await tap('#tabColl'); assert.match(await run('return $("saveNote").textContent'), /could not be read/);
  }
  const { identifier } = await P('Page.addScriptToEvaluateOnNewDocument', { source: 'Object.defineProperty(window,"localStorage",{get(){throw new DOMException("blocked","SecurityError")}})' });
  await P('Page.navigate', { url: 'about:blank' }); await P('Page.navigate', { url: pathToFileURL(bundle).href }); await ready('blocked storage', '$("machines")?.children.length===3');
  await tap('#spin5'); await ready('blocked batch', 'shown($("batch"))'); await tap('#tabInv'); assert((await run('return all("#list .item").length')) > 0); await tap('#tabColl'); assert.match(await run('return $("saveNote").textContent'), /blocks storage/);
  await P('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }

  assert.deepEqual(errors, []);
  const outside = requests.filter(u => !/^(file:|data:|blob:|about:)/.test(u)); assert.deepEqual(outside, []);
  console.log('PASS browser', size + (part ? ' ' + part : '') + ':', touch ? 'touch' : 'mouse', 'input, 0 console errors, 0 overflow, 0 network requests,', targets, 'targets all at least 44px,', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  await send('Target.closeTarget', { targetId });
}

(async () => {
  const at = process.argv.indexOf('--size'), half = process.argv.indexOf('--part'), real = at > 0 || process.argv.includes('--browser');
  let failed = 0;
  if (at > 0) await browser([SIZES[Number(process.argv[at + 1])]], half > 0 ? process.argv[half + 1] : '');
  // Two independent halves per size, each with its own browser and profile. Half the cores run them, so animation timing stays honest.
  const jobs = ['drops', 'shop'].flatMap(part => SIZES.map((_, i) => ({ i, part }))), queue = at < 0 && real ? [...jobs] : [], results = [];
  const lane = async () => {
    for (let job; (job = queue.shift());) results.push(await new Promise(ok => {
      let out = '';
      const c = spawn(process.execPath, [__filename, '--size', String(job.i), '--part', job.part]);
      c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
      c.on('close', status => ok([status === 0, out.replace('ALL PASS: one browser size\n', '')]));
    }));
  };
  const pages = Array.from({ length: Math.max(2, Math.floor(os.availableParallelism() / 2)) }, lane);
  if (at < 0) for (const [name, fn] of tests) {
    const t = performance.now();
    try { await fn(); console.log('PASS', name, '(' + Math.round(performance.now() - t) + ' ms)'); } catch (e) { failed++; console.log('FAIL', name + '\n' + String(e.stack).slice(0, 1500)); }
  }
  await Promise.all(pages);
  for (const [good, out] of results) { process.stdout.write(out); if (!good) failed++; }
  if (!real) console.log('Browser check skipped. Add --browser to run it.');
  if (failed) { console.log('FAILED', failed, 'of', tests.length + (real ? jobs.length : 0)); process.exitCode = 1; } else console.log('ALL PASS:', at > 0 ? 'one browser size' : tests.length + ' tests' + (real ? ' and ' + SIZES.length + ' browser sizes' : ''));
})().catch(e => { console.error('FAIL browser\n' + String(e.stack).slice(0, 2500)); process.exitCode = 1; });
