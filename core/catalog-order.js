/* CINDER shop display order. Complexity describes installation and setup, never a purchase lock. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CinderCatalogOrder = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const CATEGORIES = freeze([
  { id: 'air_intake', label: 'Air & Intake', description: 'From drop-in filters to complete intake manifolds.',
    subcategories: ['air_filter', 'air_intake', 'throttle_body', 'intake_manifold'] },
  { id: 'exhaust', label: 'Exhaust', description: 'Change how exhaust leaves the engine and turbo.',
    subcategories: ['muffler', 'exhaust_system', 'header', 'downpipe'] },
  { id: 'fueling', label: 'Fueling', description: 'Supply fuel and match the system to your fuel blend.',
    subcategories: ['fuel_pump', 'injectors', 'fuel_type_kit', 'methanol_system'] },
  { id: 'cooling', label: 'Cooling', description: 'Manage coolant and intake air temperatures.',
    subcategories: ['radiator', 'intercooler'] },
  { id: 'power_adder', label: 'Power Adders', description: 'Choose nitrous, turbo or supercharger hardware and controls.',
    subcategories: ['nitrous_system', 'nitrous_support', 'nitrous_controller', 'single_turbo', 'turbo_manifold', 'wastegate',
      'boost_controller', 'blow_off_valve', 'multi_turbo', 'supercharger_kit', 'blower_pulley', 'crank_pulley', 'drive_ratio_gears'] },
  { id: 'electronics', label: 'Ignition & ECU', description: 'Upgrade spark delivery and unlock tuning controls.',
    subcategories: ['ignition', 'ecu'] },
  { id: 'internals', label: 'Engine Internals', description: 'Build the valvetrain, rotating assembly or rotary engine.',
    subcategories: ['camshaft', 'cylinder_head', 'pistons', 'connecting_rods', 'crankshaft', 'block_upgrade', 'apex_seals',
      'rotary_port_apex', 'rotary_housing', 'rotary_shaft'] },
  { id: 'drivetrain', label: 'Drivetrain', description: 'Set gearing and carry torque to the wheels.',
    subcategories: ['flywheel', 'final_drive', 'differential', 'axles_driveshaft', 'clutch', 'transmission'] },
  { id: 'chassis', label: 'Suspension & Chassis', description: 'Tune weight transfer, reduce mass and stiffen the chassis.',
    subcategories: ['suspension', 'weight_reduction'] },
  { id: 'wheels_tires', label: 'Wheels & Tires', description: 'Match tire grip and wheel weight to the surface.',
    subcategories: ['tire', 'wheel'] }
]);
const ranks = ids => Object.freeze(Object.fromEntries(ids.map((id, i) => [id, i])));
const categoryRank = ranks(CATEGORIES.map(c => c.id));
const SUBCATEGORY_ORDER = freeze(Object.fromEntries(CATEGORIES.flatMap(c =>
  c.subcategories.map((id, rank) => [id, { categoryId: c.id, rank }]))));
const WEIGHT_SLOT_ORDER = ranks(['battery', 'hood', 'trunk', 'bumpers', 'interior', 'connectors', 'doors', 'windows',
  'scoop', 'rear_link', 'wheelie_bars', 'cage', 'back_half']);

const STARTER_PRESETS = freeze({
  startingCash: 27500, installTimeSec: 0, installCost: 0, // D-P7
  cars: [
    { label: 'NA V8', id: 'ford_mustang_5_0_lx_fox_body_1987', shop_price: 19500 },
    { label: 'JDM 4-Cyl', id: 'honda_civic_si_hatch_eg_1992', shop_price: 15500,
      alternate: { label: 'JDM 4-Cyl', id: 'toyota_altezza_rs200_is300_sxe10_1998', shop_price: 18500 } },
    { label: 'Import V6', id: 'nissan_350z_z33_2003', shop_price: 26000 }
  ]
});

const labels = ['Basic', 'Street', 'Sport', 'Race', 'Pro'];
function complexityLabel(rank) { return labels[rank - 1]; }
function complexityOf(part) {
  const name = part.name || '', price = part.price || 0;
  // Use tier as a floor. Price and specialist hardware can move a part up even within a tier.
  const cost = price >= 5500 ? 5 : price >= 3500 ? 4 : price >= 2000 ? 3 : price >= 900 ? 2 : 1;
  let hardware = 1;
  if (/\b(pro[ -]mod|pro .*4[ -]link|back[ -]half|solid[ -]roller|transbrake|sequential|three[ -]stage)\b/i.test(name)) hardware = 5;
  else if (/\b(4[ -]link|standalone|multi[ -]stage|direct[ -]port)\b/i.test(name)) hardware = 4;
  else if (part.subcategory === 'multi_turbo' || /\b(twin(?!-scroll)|two[ -]stage)\b/i.test(name)) hardware = 3;
  return Math.min(5, Math.max(hardware, cost, Math.trunc(part.tier) || 1));
}

function slotKeyOf(part) {
  const sub = part.subcategory;
  if (['single_turbo', 'multi_turbo', 'supercharger_kit'].includes(sub)) return 'induction';
  return sub === 'weight_reduction' ? 'weight_reduction:' + (part.slot || 'unspecified') : sub;
}
const alphabetical = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const weightRank = p => p.subcategory === 'weight_reduction' ? WEIGHT_SLOT_ORDER[p.slot] ?? Infinity : 0;
function compareParts(a, b) {
  const x = SUBCATEGORY_ORDER[a.subcategory], y = SUBCATEGORY_ORDER[b.subcategory];
  return (categoryRank[x?.categoryId] ?? Infinity) - (categoryRank[y?.categoryId] ?? Infinity)
    || x?.rank - y?.rank || weightRank(a) - weightRank(b)
    || complexityOf(a) - complexityOf(b) || a.tier - b.tier || a.price - b.price
    || alphabetical(a.name.toLowerCase(), b.name.toLowerCase()) || alphabetical(a.name, b.name) || alphabetical(a.id, b.id);
}

function groupCatalogParts(parts, opts = {}) {
  const groups = CATEGORIES.map(({ id, label, description }) => ({ id, label, description, parts: [] }));
  for (const part of parts) {
    if (opts.filter && !opts.filter(part)) continue;
    const group = groups[categoryRank[SUBCATEGORY_ORDER[part.subcategory]?.categoryId]];
    if (!group) throw new RangeError('Unmapped part subcategory ' + part.subcategory);
    group.parts.push(part);
  }
  for (const group of groups) group.parts.sort(compareParts);
  return opts.includeEmpty ? groups : groups.filter(g => g.parts.length);
}

// A short shopping list of standalone upgrades for the four stock gasoline cars.
// Check these combinations against fitment in the tests, keeping its rules in one place.
const starterIds = new Set(['exhaust_burnout_cutouts', 'exhaust_axle_back', 'fuel_single_high_flow_in_tank_pump',
  'cooling_aluminum_radiator_3_row', 'chassis_battery_relocation', 'chassis_subframe_connectors',
  'tires_max_performance_summer_275', 'wheels_classic_5_spoke_mags']);
function starterBudgetCheck(catalog) {
  const { startingCash, cars: presets } = STARTER_PRESETS;
  const stock = new Map(Object.values(catalog.cars).map(c => [c.id, c]));
  const basics = Object.values(catalog.parts).filter(p => starterIds.has(p.id) && complexityOf(p) <= 2
    && Number.isFinite(p.price) && p.price >= 0).sort(compareParts);
  const cars = presets.concat(presets.filter(c => c.alternate).map(c => c.alternate)).map(({ id, label, shop_price: expected }) => {
    const car = stock.get(id), shop_price = car?.shop_price ?? null;
    const cashRemaining = Number.isFinite(shop_price) ? startingCash - shop_price : null;
    const upgrades = basics.filter(p => cashRemaining != null && p.price <= cashRemaining);
    const basket = upgrades.slice().sort((a, b) => a.price - b.price).slice(0, 2);
    const cost = basket.reduce((sum, p) => sum + p.price, 0);
    return { id, label, exists: !!car, shop_price, cashRemaining, upgrades, basket, cost,
      ok: shop_price === expected && basket.length === 2 && cost <= cashRemaining };
  });
  return { startingCash, cars, ok: cars.every(c => c.ok) };
}

return { CATEGORIES, SUBCATEGORY_ORDER, WEIGHT_SLOT_ORDER, STARTER_PRESETS, complexityOf, complexityLabel,
  slotKeyOf, compareParts, groupCatalogParts, starterBudgetCheck };
});
