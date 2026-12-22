'use strict';
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const C = require('./catalog-order.js'), fitment = require('./fitment.js');
const catalog = { ...require('../game/data/car_database.json'), ...require('../game/data/parts_database.json') };
const { parts, cars } = catalog, before = JSON.stringify({ parts, cars });
const labels = ['Air & Intake', 'Exhaust', 'Fueling', 'Cooling', 'Power Adders', 'Ignition & ECU',
  'Engine Internals', 'Drivetrain', 'Suspension & Chassis', 'Wheels & Tires'];
const sequence = [
  'air_filter air_intake throttle_body intake_manifold', 'muffler exhaust_system header downpipe',
  'fuel_pump injectors fuel_type_kit methanol_system', 'radiator intercooler',
  'nitrous_system nitrous_support nitrous_controller single_turbo turbo_manifold wastegate boost_controller blow_off_valve multi_turbo supercharger_kit blower_pulley crank_pulley drive_ratio_gears',
  'ignition ecu', 'camshaft cylinder_head pistons connecting_rods crankshaft block_upgrade apex_seals rotary_port_apex rotary_housing rotary_shaft',
  'flywheel final_drive differential axles_driveshaft clutch transmission', 'suspension weight_reduction', 'tire wheel'
];
const ids = rows => rows.map(p => p.id);
let count = 0;
function test(name, fn) { fn(); console.log('PASS', name); count++; }

test('isolated script and CommonJS expose the same deterministic catalog', () => {
  const box = vm.createContext({}), source = fs.readFileSync(require.resolve('./catalog-order.js'), 'utf8');
  assert.doesNotMatch(source, /\brequire\s*\(|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|\bprocess\b|\bfs\b|localeCompare/);
  vm.runInContext('delete globalThis.Date; delete Math.random;', box);
  vm.runInContext(source, box);
  assert.deepEqual(Object.keys(box.CinderCatalogOrder), Object.keys(C));
  assert.equal(JSON.stringify(box.CinderCatalogOrder.groupCatalogParts(parts)), JSON.stringify(C.groupCatalogParts(parts)));
  assert.ok(box.CinderCatalogOrder.starterBudgetCheck(catalog).ok);
  for (const object of [C.CATEGORIES, ...C.CATEGORIES, C.CATEGORIES[0].subcategories, C.SUBCATEGORY_ORDER,
    C.WEIGHT_SLOT_ORDER, C.STARTER_PRESETS, C.STARTER_PRESETS.cars[1].alternate]) assert.ok(Object.isFrozen(object));
});

const groups = C.groupCatalogParts(parts), sorted = groups.flatMap(g => g.parts);
test('all 295 parts appear exactly once in the ten ordered categories and match fitment slots', () => {
  assert.equal(parts.length, 295);
  assert.deepEqual(ids(sorted).sort(), ids(parts).sort());
  assert.equal(new Set(ids(sorted)).size, 295);
  assert.deepEqual(groups.map(g => g.label), labels);
  assert.deepEqual(ids(groups), 'air_intake exhaust fueling cooling power_adder electronics internals drivetrain chassis wheels_tires'.split(' '));
  groups.forEach(({ id, description, parts }, i) => {
    assert.ok(description);
    assert.equal([...new Set(parts.map(p => p.subcategory))].join(' '), sequence[i]);
    sequence[i].split(' ').forEach((sub, rank) => assert.deepEqual(C.SUBCATEGORY_ORDER[sub], { categoryId: id, rank }));
  });
  for (const p of parts) assert.equal(C.slotKeyOf(p), fitment.slotKey(p));
});

test('simple hardware precedes complex hardware within every subcategory and physical weight slot', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(C.complexityLabel), ['Basic', 'Street', 'Sport', 'Race', 'Pro']);
  const weight = sorted.filter(p => p.subcategory === 'weight_reduction');
  const slots = 'battery hood trunk bumpers interior connectors doors windows scoop rear_link wheelie_bars cage back_half'.split(' ');
  assert.deepEqual([...new Set(weight.map(p => p.slot))], slots);
  slots.forEach((slot, i) => assert.equal(C.WEIGHT_SLOT_ORDER[slot], i));
  for (const group of groups) {
    let previous, increases = 0;
    for (const p of group.parts) {
      const rank = C.complexityOf(p);
      assert.ok(Number.isInteger(rank) && rank >= 1 && rank <= 5);
      if (previous && p.subcategory === previous.subcategory && p.slot === previous.slot) {
        const delta = rank - C.complexityOf(previous);
        assert.ok(delta >= 0, p.id);
        if (delta > 0) increases++;
        if (!delta) assert.ok(p.tier > previous.tier || p.tier === previous.tier && p.price >= previous.price);
      }
      previous = p;
    }
    assert.ok(increases, group.label);
  }
  const rank = (name, price = 150) => C.complexityOf({ name, tier: 1, price });
  for (const name of ['Twin Turbo', 'Multi-Stage', 'Pro 4-Link', 'Back-Half', 'Solid Roller', 'Pro Mod', 'Standalone', 'Transbrake', 'Sequential'])
    assert.ok(rank(name) > rank('Street Springs'), name);
  assert.ok(rank('Kit', 5600) > rank('Kit', 100));
});

test('filtering, empty categories, ties, reversed input and unknown subcategories', () => {
  assert.deepEqual(ids(parts.slice().reverse().sort(C.compareParts)), ids(sorted));
  assert.deepEqual(ids(C.groupCatalogParts(parts.slice().reverse()).flatMap(g => g.parts)), ids(sorted));
  const filter = p => p.subcategory === 'air_filter';
  assert.equal(C.groupCatalogParts(parts, { filter }).length, 1);
  assert.equal(C.groupCatalogParts(parts, { filter, includeEmpty: true }).length, 10);
  assert.deepEqual(C.groupCatalogParts([]), []);
  assert.throws(() => C.groupCatalogParts([{ subcategory: 'unknown' }]), /Unmapped/);
  const tied = ['Zeta', 'beta', 'Alpha'].map(name => ({ ...parts[0], name }));
  assert.deepEqual(tied.sort(C.compareParts).map(p => p.name), ['Alpha', 'beta', 'Zeta']);
});

test('three stock starters and the alternate can buy two active upgrades together with free installation', () => {
  const presets = C.STARTER_PRESETS, normalized = fitment.normalizeCatalog(catalog), report = C.starterBudgetCheck(catalog);
  assert.deepEqual([presets.startingCash, presets.installTimeSec, presets.installCost, presets.cars.length], [27500, 0, 0, 3]);
  assert.ok(report.ok);
  assert.deepEqual(ids(report.cars), ['ford_mustang_5_0_lx_fox_body_1987', 'honda_civic_si_hatch_eg_1992',
    'nissan_350z_z33_2003', 'toyota_altezza_rs200_is300_sxe10_1998']);
  assert.deepEqual(report.cars.map(c => c.shop_price), [19500, 15500, 26000, 18500]);
  for (const row of report.cars) {
    assert.ok(row.ok && row.exists);
    assert.equal(row.cashRemaining, 27500 - row.shop_price);
    assert.equal(row.basket.length, 2);
    assert.equal(row.cost, row.basket.reduce((s, p) => s + p.price, 0));
    assert.ok(row.cost <= row.cashRemaining);
    for (const p of row.upgrades) assert.ok(C.complexityOf(p) <= 2 && p.price <= row.cashRemaining);
    for (const list of [row.upgrades, row.basket]) {
      const check = fitment.validateBuild(normalized, { car: row.id, parts: ids(list) });
      assert.ok(check.ok);
      assert.deepEqual(check.active, ids(list));
    }
    console.log(' ', row.id, 'price', row.shop_price, 'remaining', row.cashRemaining, 'two upgrades', row.cost);
  }
  assert.equal(C.starterBudgetCheck({ cars: [], parts }).ok, false);
  assert.equal(C.starterBudgetCheck({ cars, parts: [] }).ok, false);
  assert.equal(C.starterBudgetCheck({ cars: cars.map(c => ({ ...c, shop_price: 10000 })), parts }).ok, false);
  assert.equal(JSON.stringify({ parts, cars }), before);
});
console.log(count, 'tests passed');
