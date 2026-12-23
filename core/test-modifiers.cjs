// node core/test-modifiers.cjs
'use strict';
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const M = require('./modifiers.js'), S = require('./suspension.js');
const { SUBCATEGORY_ORDER } = require('./catalog-order.js');
const partsDb = require('../game/data/parts_database.json'), swaps = require('../game/data/engine_swaps.json');
// The shared engine, parts bench and race lab, loaded the way Branch 08 loads them.
const DATA = require('../game/web/sim_lab/data.json'), Fit = require('../game/web/sim_lab/engine.js'), Engine = require('../engine/cinder-engine.js');
const Impact = require('../research/04-parts-impact/impact.js'), Race = require('../research/08-racing/race.js');
const { BANDS, MODIFIERS, DELTA_BOUNDS } = M;
const RARITIES = [...BANDS, 'mythic'], parts = partsDb.parts, engines = swaps.engines;
const everything = [...parts.map(entry => ({ entry, kind: 'parts' })), ...engines.map(entry => ({ entry, kind: 'engines' }))];
// Items that can carry a prefix. Body panels cannot.
const items = everything.filter(({ entry, kind }) => M.isDropEligible(entry, kind));
const part = id => parts.find(p => p.id === id) || assert.fail('No part ' + id);
const mod = id => MODIFIERS[id] || assert.fail('No modifier ' + id);
const lowerIsBetter = ['heatPct', 'weightPct', 'shiftMsPct'], good = (k, v) => lowerIsBetter.includes(k) ? v < 0 : v > 0;
const top = (entry, kind, rarity) => Math.max(...M.modifiersFor(entry, kind, rarity).map(M.scoreModifier));
const code = expected => error => error instanceof RangeError && error.code === expected;
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const deepFrozen = o => !o || typeof o !== 'object' || (Object.isFrozen(o) && Object.values(o).every(deepFrozen));
const freezeAll = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freezeAll); Object.freeze(o); } return o; };
const before = JSON.stringify([partsDb, swaps, DATA]);
let count = 0;
function test(name, fn) { fn(); console.log('PASS', name); count++; }

// ---- 1. Isolation and tables ----

test('empty vm context runs the whole API with no host, clock or Math.random access', () => {
  const source = fs.readFileSync(require.resolve('./modifiers.js'), 'utf8');
  assert.doesNotMatch(source, /\brequire\s*\(|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|\bprocess\b|\bfs\b|\bconsole\b|localeCompare/);
  const box = vm.createContext({});
  vm.runInContext('delete globalThis.Date; Math.random = () => { throw new Error("Math.random used"); };', box);
  vm.runInContext(source, box);
  const V = box.CinderModifiers;
  assert.equal(Object.keys(V).join(), Object.keys(M).join());
  const run = A => JSON.stringify(items.flatMap(({ entry, kind }) => RARITIES.map(r => {
    const rolled = A.rollModifier(entry, kind, r, .6, .97), again = A.reforgeModifier(entry, kind, r, rolled.id, .6, .5);
    return [A.groupOf(entry, kind), A.isDropEligible(entry, kind), A.rollBand(r, .999), rolled, again, A.rollModifier(entry, kind, r, .6), A.scoreModifier(again), A.formatDeltas(again), A.applyPartModifier(entry, again),
      A.reforgeCost(entry, r, 110), A.gradeUpInfo(r)];
  })));
  assert.equal(run(V), run(M));
});

test('tables are frozen and hold exactly the specified bounds and shop prices', () => {
  assert.deepEqual(Object.keys(M).sort(), ['BANDS', 'DELTA_BOUNDS', 'EXCLUDED_BODY_SLOTS', 'GRADE_UP_COSTS', 'GROUPS', 'MODIFIERS', 'REFORGE_CONFIG', 'UPROLL_ODDS',
    'applyPartModifier', 'effectiveBand', 'formatDeltas', 'gradeUpInfo', 'groupOf', 'isDropEligible', 'markUpRoll', 'modifiersFor', 'reforgeCost', 'reforgeModifier',
    'rollBand', 'rollModifier', 'scoreModifier']);
  for (const table of [M.EXCLUDED_BODY_SLOTS, M.UPROLL_ODDS, M.GROUPS, BANDS, MODIFIERS, M.REFORGE_CONFIG, M.GRADE_UP_COSTS, DELTA_BOUNDS]) assert.ok(deepFrozen(table));
  assert.deepEqual(DELTA_BOUNDS, { flowPct: [-3, 5.5], spoolPct: [-3, 6], boostCapPct: [-2.5, 5], fuelFlowPct: [-3, 5.5], coolingPct: [-3, 6],
    heatPct: [-18, 4], weightPct: [-12, 6], shiftMsPct: [-8, 4], gripPct: [-2, 4], stiffnessPct: [-4, 6], nitrousPct: [-2.5, 5], revDeltaRpm: [-100, 250] });
  assert.deepEqual(M.REFORGE_CONFIG.multipliers, { common: .08, uncommon: .10, rare: .14, epic: .18, legendary: .22, mythic: .22 });
  assert.deepEqual(M.REFORGE_CONFIG.cashFloors, { common: 120, uncommon: 200, rare: 350, epic: 600, legendary: 1000, mythic: 1000 });
  assert.deepEqual(M.GRADE_UP_COSTS, { common: { to: 'uncommon', cash: 500, credits: 60 }, uncommon: { to: 'rare', cash: 1200, credits: 160 },
    rare: { to: 'epic', cash: 2800, credits: 400 }, epic: { to: 'legendary', cash: 6000, credits: 900 }, legendary: null, mythic: null });
});

test('all 286 eligible parts and all 31 engines map to one of 9 groups', () => {
  assert.deepEqual([parts.length, engines.length, items.length], [295, 31, 286 + 31]);
  assert.deepEqual(Object.keys(M.GROUPS), ['induction', 'exhaust', 'engine', 'fuel_cooling', 'electronics', 'drivetrain', 'suspension', 'cage_chassis', 'wheels_tires']);
  // weight_reduction is the one subcategory grouped by slot.
  const listed = [...Object.values(M.GROUPS).flatMap(g => g.subcategories), 'weight_reduction'];
  assert.equal(listed.length, 49);
  assert.deepEqual([...new Set(listed)].sort(), [...new Set(parts.map(p => p.subcategory))].sort());
  assert.deepEqual([...listed].sort(), Object.keys(SUBCATEGORY_ORDER).sort());
  for (const { entry, kind } of items) {
    const group = M.groupOf(entry, kind);
    assert.ok(M.GROUPS[group]);
    if (kind === 'engines') assert.equal(group, 'engine');
    // The Drop Lab replaces category with a shop category, so only the subcategory may decide.
    assert.equal(M.groupOf({ ...entry, category: 'power_adder' }, kind), group);
    assert.equal(M.groupOf(entry), group);
  }
  assert.throws(() => M.groupOf({ subcategory: 'flux_capacitor' }, 'parts'), code('UNMAPPED_SUBCATEGORY'));
  assert.throws(() => M.groupOf({ subcategory: 'weight_reduction', slot: 'sunroof' }, 'parts'), code('UNMAPPED_SLOT'));
  assert.throws(() => M.groupOf(null, 'parts'), code('UNKNOWN_ITEM'));
});

test('body panels are excluded, map to body_aero without throwing, and carbon intakes and every engine stay eligible', () => {
  assert.deepEqual(M.EXCLUDED_BODY_SLOTS, ['hood', 'trunk', 'doors', 'bumpers', 'windows', 'interior', 'scoop']);
  const panels = everything.filter(({ entry, kind }) => !M.isDropEligible(entry, kind)).map(i => i.entry);
  assert.deepEqual(panels.map(p => p.id).sort(), ['chassis_back_seat_delete', 'chassis_carbon_doors', 'chassis_carbon_trunk', 'chassis_fiberglass_bumpers',
    'chassis_fiberglass_cowl_hood', 'chassis_lexan_windows', 'supercharger_scoop_hat_drag_kit', 'weight_reduction_carbon_fiber_hood', 'weight_reduction_strip_interior_race_gutted']);
  for (const p of panels) {
    assert.equal(M.groupOf(p, 'parts'), 'body_aero');
    for (const r of RARITIES) assert.deepEqual(M.modifiersFor(p, 'parts', r), []);
    assert.throws(() => M.rollModifier(p, 'parts', 'rare', .5), code('EXCLUDED_FROM_RARITY'));
    assert.throws(() => M.reforgeModifier(p, 'parts', 'rare', null, .5, .5), code('EXCLUDED_FROM_RARITY'));
  }
  for (const slot of M.EXCLUDED_BODY_SLOTS) assert.equal(M.isDropEligible({ subcategory: 'weight_reduction', slot }, 'parts'), false);
  for (const id of ['intake_carbon_cold_air', 'intake_carbon_twin_intake', 'intake_carbon_v8_manifold', 'intake_carbon_plenum', 'intake_carbon_ram_air_box']) {
    assert.equal(M.isDropEligible(part(id), 'parts'), true);
    assert.equal(M.groupOf(part(id), 'parts'), 'induction');
  }
  assert.ok(engines.every(e => M.isDropEligible(e, 'engines') === true));
});

test('suspension, cage_chassis and wheels_tires split 13 / 6 / 17, and only wheels and tires roll grip', () => {
  const inGroup = g => parts.filter(p => M.isDropEligible(p, 'parts') && M.groupOf(p, 'parts') === g);
  assert.deepEqual(['suspension', 'cage_chassis', 'wheels_tires'].map(g => inGroup(g).length), [13, 6, 17]);
  assert.deepEqual(inGroup('cage_chassis').map(p => p.id).sort(), ['chassis_10_point_chromoly_cage', 'chassis_battery_relocation', 'chassis_chromoly_back_half',
    'chassis_half_cage', 'chassis_subframe_connectors', 'weight_reduction_full_roll_cage']);
  for (const id of ['suspension_wheelie_bars', 'chassis_traction_bars', 'chassis_ladder_bars', 'chassis_4_link_conversion', 'chassis_pro_4_link']) {
    assert.equal(M.groupOf(part(id), 'parts'), 'suspension');
  }
  const keys = g => [...new Set(Object.values(MODIFIERS).filter(m => m.group === g).flatMap(m => Object.keys(m.deltas)))].sort();
  assert.deepEqual(['suspension', 'cage_chassis', 'wheels_tires'].map(keys), [['stiffnessPct', 'weightPct'], ['stiffnessPct', 'weightPct'], ['gripPct', 'weightPct']]);
  assert.ok(Object.values(MODIFIERS).every(m => m.group !== 'chassis_grip'));
});

// ---- 2. Prefix rules ----

test('every delta is inside DELTA_BOUNDS and no prefix touches wear, durability or reliability', () => {
  for (const [id, m] of Object.entries(MODIFIERS)) {
    assert.equal(m.id, id);
    assert.ok(m.label && M.GROUPS[m.group] && BANDS.includes(m.band));
    for (const [k, v] of Object.entries(m.deltas)) assert.ok(v !== 0 && v >= DELTA_BOUNDS[k][0] && v <= DELTA_BOUNDS[k][1], `${id} ${k} ${v}`);
  }
  assert.doesNotMatch(JSON.stringify(MODIFIERS), /wear|durab|reliab|limit/i);
  for (const { entry, kind } of items) for (const r of RARITIES) for (const m of M.modifiersFor(entry, kind, r)) {
    const out = M.applyPartModifier(entry, m);
    for (const k of ['durability_hp_limit', 'reliability_pct', 'torque_capacity_lbft']) assert.equal(out.stats?.[k], entry.stats?.[k]);
    for (const k of ['block_limit_hp', 'price', 'tier', 'rarity', 'id']) assert.equal(out[k], entry[k]);
  }
});

test('each band keeps its character: rough commons, clean uncommons, rare trade-offs, focused epics, capped legendaries', () => {
  const inBand = band => Object.values(MODIFIERS).filter(m => m.band === band);
  const values = m => Object.entries(m.deltas), pct = m => values(m).filter(([k]) => k !== 'revDeltaRpm');
  const bad = m => values(m).length > 0 && values(m).every(([k, v]) => !good(k, v)), clean = m => values(m).every(([k, v]) => good(k, v));
  for (const group of Object.keys(M.GROUPS)) {
    const common = inBand('common').filter(m => m.group === group);
    assert.ok(common.filter(bad).length >= 2 && common.some(m => m.label === 'Stock-Spec' && !values(m).length));
    assert.ok(common.some(m => values(m).length && clean(m)), group + ' needs a light cleanup prefix');
    assert.ok(inBand('rare').some(m => m.group === group && !clean(m)), group + ' needs a trade-off');
  }
  for (const m of inBand('common')) if (!bad(m)) assert.ok(pct(m).every(([, v]) => Math.abs(v) <= 1) && (m.deltas.revDeltaRpm || 0) <= 25);
  for (const m of inBand('uncommon')) assert.ok(values(m).length && clean(m) && pct(m).every(([, v]) => Math.abs(v) >= .5 && Math.abs(v) <= 2.5));
  for (const band of ['rare', 'epic', 'legendary']) for (const m of inBand(band)) assert.ok(values(m).length && !bad(m) && M.scoreModifier(m) > 0, m.id);
  for (const m of [...inBand('epic'), ...inBand('legendary')]) assert.ok(clean(m), m.id);
  // Weight, heat and shift time are reductions with their own wider bounds.
  for (const m of inBand('epic')) for (const [k, v] of pct(m)) if (!lowerIsBetter.includes(k)) assert.ok(v >= 3 && v <= 4.5, m.id);
  for (const m of inBand('legendary')) for (const [k, v] of pct(m)) if (!lowerIsBetter.includes(k)) assert.ok(v <= 6, m.id);
  const rare = (group, name) => mod(group + '_rare_' + name).deltas;
  assert.deepEqual(rare('induction', 'quick_spool'), { spoolPct: 5, flowPct: -2 });
  assert.deepEqual(rare('exhaust', 'port_matched'), { flowPct: 4, spoolPct: -2 });
  assert.deepEqual(rare('suspension', 'featherweight'), { weightPct: -10 });
  assert.deepEqual(rare('exhaust', 'thermal_wrap'), { heatPct: -12 });
  assert.deepEqual(rare('drivetrain', 'snap_shift'), { shiftMsPct: -6, weightPct: 1 });
  assert.deepEqual(rare('wheels_tires', 'soft_bite'), { gripPct: 2.5, weightPct: 2 });
});

test('every item has at least two distinct prefixes per band, and each step up is better on average', () => {
  for (const { entry, kind } of items) {
    let last = -Infinity;
    for (const band of BANDS) {
      const pool = M.modifiersFor(entry, kind, band), scores = pool.map(M.scoreModifier), mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      const label = `${entry.id} ${band}`;
      assert.ok(pool.length >= 2, label);
      assert.equal(new Set(pool.map(m => JSON.stringify(m.deltas))).size, pool.length, label + ' has two identical prefixes');
      assert.ok(mean > last, label + ' is not better than the band below');
      if (band === 'common') assert.ok(scores.some(s => s < 0) && scores.includes(0), label);
      else assert.ok(scores.every(s => s > 0), label);
      last = mean;
    }
  }
});

test('every delta in an item pool really moves that item, so no displayed number is dead', () => {
  for (const { entry, kind } of items) for (const r of RARITIES) for (const m of M.modifiersFor(entry, kind, r)) for (const [k, v] of Object.entries(m.deltas)) {
    assert.notDeepEqual(M.applyPartModifier(entry, { ...m, deltas: { [k]: v } }), entry, `${entry.id} ${m.id} ${k}`);
  }
});

test('Mythic rolls only top Legendary prefixes and has exactly the Legendary ceiling', () => {
  assert.equal(M.effectiveBand('mythic'), 'legendary');
  for (const band of BANDS) assert.equal(M.effectiveBand(band), band);
  assert.throws(() => M.effectiveBand('divine'), code('UNKNOWN_RARITY'));
  assert.ok(Object.values(MODIFIERS).every(m => m.band !== 'mythic'));
  for (const { entry, kind } of items) {
    const legendary = M.modifiersFor(entry, kind, 'legendary'), mythic = M.modifiersFor(entry, kind, 'mythic');
    assert.equal(top(entry, kind, 'mythic'), top(entry, kind, 'legendary'));
    assert.ok(mythic.length >= 2);
    for (const m of mythic) assert.ok(legendary.some(l => JSON.stringify(l) === JSON.stringify(m)));
    const left = legendary.filter(l => !mythic.some(m => m.id === l.id)).map(M.scoreModifier);
    assert.ok(left.every(s => s <= Math.min(...mythic.map(M.scoreModifier))));
  }
});

// ---- 3. Rolling and prices ----

test('rollModifier is uniform, deterministic and returns fresh plain objects', () => {
  const entry = part('turbo_kt_45_big_single'), pool = M.modifiersFor(entry, 'parts', 'rare'), hits = {};
  for (let i = 0; i < pool.length * 100; i++) {
    const m = M.rollModifier(entry, 'parts', 'rare', (i + .5) / (pool.length * 100));
    hits[m.id] = (hits[m.id] || 0) + 1;
  }
  assert.deepEqual(Object.values(hits), pool.map(() => 100));
  const a = M.rollModifier(entry, 'part', 'rare', .2), b = M.rollModifier(entry, 'parts', 'rare', .2);
  assert.deepEqual(a, b);
  assert.deepEqual(Object.keys(a), ['id', 'label', 'band', 'group', 'deltas', 'upRolled', 'upRollSteps']);
  assert.deepEqual([a.band, a.upRolled, a.upRollSteps], ['rare', false, 0]);
  a.deltas.flowPct = 50; // Not a handle on the table.
  assert.deepEqual(M.rollModifier(entry, 'parts', 'rare', .2), b);
  assert.ok(M.rollModifier(entry, 'parts', 'rare', 1).id);
  for (const u of [-.1, 1.1, NaN, undefined]) assert.throws(() => M.rollModifier(entry, 'parts', 'rare', u), code('BAD_DRAW'));
});

test('UPROLL_ODDS sum to 1, cap Rare at Epic and keep Legendary prefixes for Legendary and Mythic', () => {
  assert.deepEqual(M.UPROLL_ODDS, { common: { common: .95, uncommon: .042, rare: .008 }, uncommon: { uncommon: .95, rare: .044, epic: .006 },
    rare: { rare: .965, epic: .035 }, epic: { epic: 1 }, legendary: { legendary: 1 }, mythic: { legendary: 1 } });
  for (const r of RARITIES) {
    const odds = M.UPROLL_ODDS[r], n = 100000, hits = {};
    near(Object.values(odds).reduce((a, b) => a + b, 0), 1, 1e-12);
    if (!['legendary', 'mythic'].includes(r)) assert.ok(!('legendary' in odds), r);
    for (let i = 0; i < n; i++) { const b = M.rollBand(r, (i + .5) / n); hits[b] = (hits[b] || 0) + 1; }
    assert.deepEqual(Object.keys(hits).sort(), Object.keys(odds).sort());
    for (const b of Object.keys(odds)) near(hits[b] / n, odds[b], 2e-5);
    assert.equal(M.rollBand(r, 0), M.effectiveBand(r));
    assert.equal(M.rollBand(r, 1), Object.keys(odds).at(-1));
    for (const u of [-.1, 1.1, NaN, undefined]) assert.throws(() => M.rollBand(r, u), code('BAD_DRAW'));
  }
  assert.throws(() => M.rollBand('divine', .5), code('UNKNOWN_RARITY'));
});

test('uBand picks the band for every item, flags sleepers, and leaving it out stays in the own band', () => {
  const steps = { common: [0, 1, 2], uncommon: [0, 1, 2], rare: [0, 1], epic: [0], legendary: [0], mythic: [0] };
  for (const { entry, kind } of items) for (const r of RARITIES) {
    const seen = new Set();
    for (const uBand of [0, .5, .94, .96, .97, .993, .999, 1]) for (const u of [0, .5, 1]) for (const m of [M.rollModifier(entry, kind, r, u, uBand), M.reforgeModifier(entry, kind, r, null, u, uBand)]) {
      assert.equal(m.band, M.rollBand(r, uBand));
      assert.equal(m.upRollSteps, BANDS.indexOf(m.band) - BANDS.indexOf(M.effectiveBand(r)));
      assert.equal(m.upRolled, m.upRollSteps > 0);
      assert.ok(M.modifiersFor(entry, kind, r === 'mythic' ? r : m.band).some(p => p.id === m.id));
      if (!['legendary', 'mythic'].includes(r)) assert.notEqual(m.band, 'legendary');
      seen.add(m.upRollSteps);
    }
    assert.deepEqual([...seen].sort(), steps[r]);
    const { upRolled, upRollSteps, ...own } = M.rollModifier(entry, kind, r, .4);
    assert.deepEqual([upRolled, upRollSteps, own.band], [false, 0, M.effectiveBand(r)]);
  }
  const sleeper = freezeAll(M.rollModifier(part('turbo_kt_25_street'), 'parts', 'common', .5, .999));
  assert.deepEqual([sleeper.band, sleeper.upRolled, sleeper.upRollSteps], ['rare', true, 2]);
  assert.deepEqual([M.markUpRoll(sleeper, 'uncommon').upRollSteps, M.markUpRoll(sleeper, 'rare').upRolled, M.markUpRoll(sleeper, 'epic').upRollSteps], [1, false, 0]);
});

test('reforgeModifier never repeats the current prefix and can reach every other one', () => {
  for (const { entry, kind } of items) for (const r of RARITIES) {
    const pool = M.modifiersFor(entry, kind, r);
    for (const current of pool) {
      const seen = new Set();
      for (let i = 0; i < pool.length - 1; i++) seen.add(M.reforgeModifier(entry, kind, r, current.id, (i + .5) / (pool.length - 1)).id);
      assert.ok(!seen.has(current.id) && M.reforgeModifier(entry, kind, r, current.id, 1).id !== current.id);
      assert.equal(seen.size, pool.length - 1);
    }
    assert.ok(M.reforgeModifier(entry, kind, r, null, .5).id);
  }
});

test('reforge and grade-up prices follow the published formulas', () => {
  const credits = { common: 20, uncommon: 45, rare: 110, epic: 260, legendary: 600, mythic: 1400 }, c = M.REFORGE_CONFIG;
  for (const { entry } of items) for (const r of RARITIES) {
    assert.deepEqual(M.reforgeCost(entry, r, credits[r]), {
      cash: Math.max(c.cashFloors[r], Math.round(entry.price * c.multipliers[r] / 10) * 10), credits: Math.max(15, Math.round(credits[r] * .5)) });
  }
  assert.deepEqual(M.reforgeCost({ price: 9640 }, 'legendary', 600), { cash: 2120, credits: 300 });
  assert.deepEqual(M.reforgeCost({}, 'common', 20), { cash: 120, credits: 15 });
  assert.deepEqual(M.gradeUpInfo('rare'), { to: 'epic', cash: 2800, credits: 400 });
  assert.equal(M.gradeUpInfo('legendary'), null);
  assert.equal(M.gradeUpInfo('mythic'), null);
});

test('scoreModifier and formatDeltas rank and describe a roll', () => {
  for (const none of [null, undefined, {}, mod('induction_common_stock_spec')]) {
    assert.equal(M.scoreModifier(none), 0);
    assert.deepEqual(M.formatDeltas(none), []);
  }
  const s = id => M.scoreModifier(mod(id));
  assert.ok(s('induction_common_rough_cast') < 0 && s('induction_rare_quick_spool') > 0);
  assert.ok(s('induction_legendary_blueprinted') > s('induction_epic_cnc_ported') && s('induction_epic_cnc_ported') > s('induction_uncommon_clean_cast'));
  assert.deepEqual(M.formatDeltas(mod('induction_rare_quick_spool')), [
    { key: 'spoolPct', label: 'spool', value: 5, text: '+5% spool', good: true }, { key: 'flowPct', label: 'flow', value: -2, text: '-2% flow', good: false }]);
  assert.deepEqual(M.formatDeltas(mod('engine_epic_billet_milled')).map(d => [d.text, d.good]), [['-11% weight', true], ['+150 rpm redline', true]]);
});

// ---- 4. Applying ----

test('applyPartModifier moves the named stats by the stated amount, with the right sign', () => {
  const apply = (id, deltas) => M.applyPartModifier(part(id), { deltas }), was = id => part(id).stats;
  const turbo = apply('turbo_kt_60_pro_series', { flowPct: 5, boostCapPct: 4, heatPct: -10, weightPct: -10, spoolPct: 5 }), t = part('turbo_kt_60_pro_series');
  near(turbo.stats.hp_ceiling, t.stats.hp_ceiling * 1.05);
  near(turbo.stats.boost_psi_max, t.stats.boost_psi_max * 1.04);
  near(turbo.stats.heat, t.stats.heat * .9);
  near(turbo.weight_lb, t.weight_lb * .9);
  near(turbo.spool_rpm_ref_2L, t.spool_rpm_ref_2L * .95);
  near(turbo.engine_fit[2].spool_rpm, t.engine_fit[2].spool_rpm * .95);
  assert.equal(turbo.stats.efficiency, t.stats.efficiency);
  // Lighter always means less car weight, on parts that add weight and on parts that remove it.
  for (const { entry, kind } of items) if (entry.weight_lb) assert.ok(M.applyPartModifier(entry, { deltas: { weightPct: -10 } }).weight_lb < entry.weight_lb, entry.id + kind);
  near(apply('wheels_forged_lightweight_set', { weightPct: -10 }).weight_lb, -33);
  near(apply('wheels_forged_lightweight_set', { weightPct: -10 }).stats.rot_mass_lb, was('wheels_forged_lightweight_set').rot_mass_lb * 1.1);
  near(apply('exhaust_3in_downpipe_catless', { spoolPct: 5 }).stats.spool_shift_pct, was('exhaust_3in_downpipe_catless').spool_shift_pct - 5);
  near(apply('supercharger_blower_pulley_12pct', { boostCapPct: 5 }).stats.drive_mult, 1.126);
  near(apply('drivetrain_close_ratio_gear_set', { shiftMsPct: -5 }).shift_time_ms, 209);
  near(apply('drivetrain_stage_2_ceramic_clutch', { shiftMsPct: -6 }).stats.shift_ms, was('drivetrain_stage_2_ceramic_clutch').shift_ms - 3);
  near(apply('internals_forged_pistons', { revDeltaRpm: 200 }).stats.redline_delta_rpm, 200);
  near(apply('ecu_full_standalone_ecu', { revDeltaRpm: 200 }).stats.max_rpm_unlock, was('ecu_full_standalone_ecu').max_rpm_unlock + 200);
  near(apply('chassis_10_point_chromoly_cage', { stiffnessPct: 5 }).stats.chassis_stiffness, 12.6);
  near(apply('suspension_pro_drag_coilover_kit', { stiffnessPct: 5 }).stats.weight_transfer, was('suspension_pro_drag_coilover_kit').weight_transfer * 1.05);
  near(apply('chassis_pro_4_link', { stiffnessPct: 5 }).stats.launch_pct, was('chassis_pro_4_link').launch_pct * 1.05);
  near(apply('chassis_battery_relocation', { stiffnessPct: 5 }).stats.launch_pct, 1.05);
  near(apply('methanol_stage_2_water_methanol_kit', { coolingPct: 5 }).stats.charge_temp_delta_f, -63);
  const inj = apply('fuel_1200cc_injector_set', { fuelFlowPct: 5 });
  near(inj.stats.flow_cc_min, 1260);
  near(inj.stats.hp_rating.e85.turbo[8], was('fuel_1200cc_injector_set').hp_rating.e85.turbo[8] * 1.05);
  const staged = parts.find(p => p.stage_hp && p.stage_hp.length > 1), shot = M.applyPartModifier(staged, { deltas: { nitrousPct: 5 } });
  shot.stage_hp.forEach((v, i) => near(v, staged.stage_hp[i] * 1.05));
  const v8 = engines.find(e => e.layout === 'V8'), built = M.applyPartModifier(v8, { deltas: { flowPct: 5, weightPct: -10, revDeltaRpm: 200 } });
  near(built.factory_hp, v8.factory_hp * 1.05);
  near(built.weight_lb, v8.weight_lb * .9);
  assert.equal(built.redline_rpm, v8.redline_rpm + 200);
  const electric = engines.find(e => e.layout === 'Electric');
  assert.ok(M.modifiersFor(electric, 'engines', 'legendary').every(m => !('revDeltaRpm' in m.deltas)));
});

test('applyPartModifier never mutates input, and ignoreModifiers returns the exact catalog entry', () => {
  for (const { entry, kind } of items) {
    const frozen = freezeAll(JSON.parse(JSON.stringify(entry))), m = freezeAll(M.rollModifier(entry, kind, 'mythic', .3)), text = JSON.stringify(entry);
    const out = M.applyPartModifier(frozen, m), spec = M.applyPartModifier(frozen, m, { ignoreModifiers: true });
    assert.notEqual(JSON.stringify(out), text);
    assert.equal(JSON.stringify(spec), text);
    assert.notEqual(spec, frozen);
    for (const none of [null, undefined, mod('engine_common_stock_spec')]) assert.equal(JSON.stringify(M.applyPartModifier(frozen, none)), text);
    assert.deepEqual(JSON.parse(JSON.stringify(out)), out);
  }
  assert.equal(JSON.stringify([partsDb, swaps, DATA]), before);
});

test('an edited save cannot exceed the published bounds or inject other stats', () => {
  const t = part('turbo_kt_60_pro_series');
  const cheat = M.applyPartModifier(t, { deltas: { flowPct: 900, heatPct: -900, durability_hp_limit: 9e9, constructor: 5, boostCapPct: NaN } });
  near(cheat.stats.hp_ceiling, t.stats.hp_ceiling * 1.055);
  near(cheat.stats.heat, t.stats.heat * .82);
  assert.equal(cheat.stats.boost_psi_max, t.stats.boost_psi_max);
  assert.equal(cheat.stats.durability_hp_limit, undefined);
});

// ---- 5. Real engine and suspension ----

/** The shared engine and race lab over a catalog where mods maps item ids to a modifier. */
function lab(mods, opts) {
  const fit = list => list.map(p => mods[p.id] ? M.applyPartModifier(p, mods[p.id], opts) : p);
  const bench = Impact.make({ ...DATA, parts: fit(DATA.parts), engines: fit(DATA.engines) }, Fit, Engine);
  return { bench, race: Race.make(bench, Fit) };
}
function quarter({ bench, race }, config) {
  const d = S.fromRaceLab(race, bench, config), p = S.simulatePass(d, S.buildRig(d.chassisInfo, d.parts), S.generateTrack('prepped_strip', 1));
  return { et: p.et, trap: p.trap, hp: bench.solve(config).crankHp };
}
const CAMARO = 'chevrolet_camaro_ss_6th_gen_2016', plain = lab({});
const support = ['fuel_2600cc_injector_set', 'fuel_belt_driven_mechanical_pump', 'ecu_pro_mod_multi_map_ecu', 'intercooler_front_mount_4_5in_race_core'];
const dyno = ({ bench }, turbo, boost) => bench.E.run(CAMARO, [turbo, ...support], null, { map: 'competition', boost }).peakHp;
const turboBuild = turbo => ({ car: CAMARO, engine: null, mode: 'protected', boost: 18, parts: [turbo, 'turbo_tubular_equal_length_manifold', 'exhaust_4in_downpipe_catless',
  'exhaust_turbo_back', 'fuel_e85_flex_fuel_kit', 'intercooler_front_mount_4_5in_race_core', 'fuel_1200cc_injector_set', 'fuel_dual_in_tank_pumps', 'internals_billet_pistons',
  'ecu_tuned_stock_ecu', 'internals_billet_h_beam_rods', 'internals_closed_deck_block', 'drivetrain_pro_drag_multi_disc', 'turbo_50mm_external_wastegate',
  'internals_nitrided_cast_crank', 'drivetrain_billet_axle_set', 'tires_full_drag_slick_rear_315', 'suspension_pro_drag_coilover_kit', 'chassis_pro_4_link'] });

test('dyno at rated boost: Rough-Cast < Stock-Spec < Blueprinted on turbos that limit the engine, and a Tier 1 Legendary stays below Tier 4', () => {
  for (const id of ['turbo_kt_25_street', 'turbo_kt_30_ball_bearing', 'turbo_kt_35_sport', 'turbo_kt_45_big_single']) {
    const boost = part(id).stats.boost_psi_max, run = name => dyno(lab({ [id]: mod('induction_' + name) }), id, boost);
    const row = { rough: run('common_rough_cast'), stock: run('common_stock_spec'), blueprinted: run('legendary_blueprinted') };
    assert.equal(row.stock, dyno(plain, id, boost));
    assert.ok(row.rough < row.stock && row.stock < row.blueprinted, id + JSON.stringify(row));
    assert.ok(row.rough > row.stock * .96 && row.blueprinted < row.stock * 1.06, id + JSON.stringify(row));
    console.log(`     ${id.padEnd(26)} ${row.rough.toFixed(1)} < ${row.stock.toFixed(1)} < ${row.blueprinted.toFixed(1)} hp`);
  }
  // Here the engine is the limit, not the Tier 4 turbo. Extra compressor flow must then stay worth almost nothing, either way.
  const big = 'turbo_kt_60_pro_series', tier4 = dyno(plain, big, part(big).stats.boost_psi_max);
  for (const name of ['common_rough_cast', 'legendary_blueprinted']) for (const boost of [30, part(big).stats.boost_psi_max]) {
    const change = dyno(lab({ [big]: mod('induction_' + name) }), big, boost) / dyno(plain, big, boost) - 1;
    assert.ok(Math.abs(change) < .005, 'oversized turbo ' + change);
  }
  assert.equal(part(big).tier, 4);
  for (const id of ['turbo_kt_25_street', 'turbo_kt_30_ball_bearing']) {
    assert.equal(part(id).tier, 1);
    for (const m of M.modifiersFor(part(id), 'parts', 'mythic')) assert.ok(dyno(lab({ [id]: m }), id, part(id).stats.boost_psi_max) < tier4 * .95);
  }
});

test('swap engines: output follows the prefix within its bounds', () => {
  const id = 'eng_kaze_i6_2_6l_tt', run = name => lab({ [id]: mod('engine_' + name) }).bench.E.run('nissan_350z_z33_2003', [], id);
  const rough = run('common_rough_cast'), stock = run('common_stock_spec'), built = run('legendary_blueprinted');
  assert.ok(rough.peakHp < stock.peakHp && stock.peakHp < built.peakHp);
  assert.ok(rough.peakHp / stock.peakHp > .965 && built.peakHp / stock.peakHp < 1.055);
  assert.equal(built.redline - stock.redline, 225);
});

test('quarter mile: a flow-limited turbo and a whole car both order Rough-Cast, stock, Blueprinted with small gaps', () => {
  const pickBy = (band, best) => Object.fromEntries(parts.map(p => {
    const pool = M.modifiersFor(p, 'parts', band).sort((a, b) => M.scoreModifier(a) - M.scoreModifier(b)); // Empty for body panels.
    return [p.id, best ? pool.at(-1) : pool[0]];
  }));
  const small = 'turbo_kt_30_ball_bearing', one = name => ({ [small]: mod('induction_' + name) });
  for (const [name, turbo, rough, built, maxEt] of [
    ['turbo only', small, one('common_rough_cast'), one('legendary_blueprinted'), .4],
    ['every part', 'turbo_kt_55_pro_mod_lite', pickBy('common', false), pickBy('legendary', true), .1]]) {
    const config = turboBuild(turbo), [a, b, c] = [rough, {}, built].map(mods => quarter(lab(mods), config));
    console.log(`     ${name}: ${[a, b, c].map(r => `${r.et.toFixed(3)} s @ ${r.trap.toFixed(1)} mph, ${r.hp.toFixed(0)} hp`).join(' | ')}`);
    assert.ok(a.hp < b.hp && b.hp < c.hp && a.et > b.et && b.et > c.et && a.trap < b.trap && b.trap < c.trap, name);
    assert.ok(a.et - c.et < maxEt && a.hp > b.hp * .96 && c.hp < b.hp * 1.06, name);
  }
  // The engine model gives a bigger compressor more lag, so extra flow on a turbo with flow to spare can cost a few milliseconds.
  const big = 'turbo_kt_55_pro_mod_lite', config = turboBuild(big), run = mods => quarter(lab(mods), config);
  assert.ok(Math.abs(run({ [big]: mod('induction_legendary_blueprinted') }).et - run({}).et) < .02);
});

test('Spec Class: a car full of Legendary prefixes with ignoreModifiers runs the baseline bit for bit', () => {
  const all = Object.fromEntries(items.filter(i => i.kind === 'parts').map(({ entry: p }) => [p.id, M.rollModifier(p, 'parts', 'legendary', .5)])), config = turboBuild('turbo_kt_55_pro_mod_lite');
  assert.deepEqual(quarter(lab(all, { ignoreModifiers: true }), config), quarter(plain, config));
  assert.notDeepEqual(quarter(lab(all), config), quarter(plain, config));
});

test('suspension: stiffness and grip prefixes reach the rig', () => {
  const rig = mods => S.buildRig({ massKg: 1500, drive: 'RWD' }, ['chassis_10_point_chromoly_cage', 'tires_drag_radial_275'].map(id => M.applyPartModifier(part(id), mods[id])));
  const stock = rig({}), built = rig({ chassis_10_point_chromoly_cage: mod('cage_chassis_legendary_strip_matched'), tires_drag_radial_275: mod('wheels_tires_legendary_blueprinted') });
  near(built.chassisStiffness, stock.chassisStiffness * 1.06);
  near(built.tireGrip, stock.tireGrip * 1.04);
});

test('race lab: suspension stiffness prefixes move the launch bonus the race model reads', () => {
  const ids = ['suspension_pro_drag_coilover_kit', 'chassis_pro_4_link'], config = turboBuild('turbo_kt_55_pro_mod_lite');
  const run = name => lab(Object.fromEntries(ids.map(id => [id, mod('suspension_' + name)]))).race.setup(config).launchBonus;
  const soft = run('common_rough_cast'), stock = run('common_stock_spec'), stiff = run('legendary_strip_matched');
  console.log('     launch bonus ' + [soft, stock, stiff].map(v => v.toFixed(4)).join(' < '));
  assert.ok(soft < stock && stock < stiff);
});

console.log(`\n${count}/${count} modifier tests passed`);
