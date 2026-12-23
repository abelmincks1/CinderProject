/* CINDER Branch 03: engine swaps (03-02), transmission swaps (03-03), vehicle identity and provenance (03-05), and chassis specs.
   Standalone, for review: nothing in game/, engine/ or research/ uses it yet.
   Pure data in, plain objects out: no DOM, no file reads, no clock, no unseeded randomness. Inputs are never mutated.

   Power     none here. CinderEngine and ImpactLab stay the only source of torque and horsepower. Catalog factory ratings are used for support checks only.
   Wear      none here. Torque overload and telemetry are readouts. Nothing in this file damages a part or changes a rating.
   Fit       CinderFitment decides what fits. This file adds three rules on top: engine-bound parts stay with their engine architecture,
             a swapped gearbox replaces gear-set parts, and the transbrake works on automatics only.
   Money     quotes carry one advertisedTotal, always the sum of breakdown[]. The caller owns the wallet and charges receipt.charged. Installing takes 0 s (D-P7).

   catalog   { cars, engines, parts, engine_groups, car_bay_map | bay, swap_rules, transmission_swaps, factory_baseline? }, or prepareCatalog() of it.
             Preparing takes a few ms, so prepare once when calling in a loop.
   vehicle   { identity (frozen), visual, build: { engineId, engineItem, transmissionId, transItem, parts, tune }, telemetry, provenance }.
             engineId and transmissionId are null for the factory unit. A part is an id, or { instanceId, id, engineFit?, modifier?, finish?, serial? }.
   garage    { ownedEngines, ownedTransmissions, ownedParts, nextOwnedNum }. Other fields are carried through.
   Results   quote and apply functions report game-rule failures as ok: false with diagnostics [{ code, severity, message }].
             They throw VehicleError only for malformed input or an incomplete catalog.

   PROPOSED  STOCK_TRANS_WEIGHT_LB, AERO_DEFAULTS, ADAPTER_FEES, TRANS_BIAS_COEF, STOCK_TRANS_TORQUE_FACTOR, OVERLOAD_CRITICAL, wheelbase, front share
             and CG height are estimates for owner review. The catalog has no measured values for them. */
(function (root, factory) {
  const cjs = typeof module === 'object' && !!module.exports;
  const find = (name, load) => {
    if (root && root[name]) return root[name];
    if (!cjs || typeof require !== 'function') return null;
    try { return load(); } catch (e) { if (e && e.code === 'MODULE_NOT_FOUND') return null; throw e; }
  };
  // Looked up on use, so script order on a page does not matter.
  const api = factory({
    fitment: () => find('CinderFitment', () => require('./fitment.js')),
    suspension: () => find('CinderSuspension', () => require('./suspension.js'))
  });
  if (cjs) module.exports = api;
  else root.CinderVehicles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (deps) {
'use strict';

// ---------- helpers ----------
const LB = .45359237, G = 9.80665, TAU = 2 * Math.PI;
const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const dict = () => Object.create(null);
const finite = x => typeof x === 'number' && Number.isFinite(x);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round = (x, d = 0) => { const k = 10 ** d; return Math.round(x * k) / k + 0; };
const money = n => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, ',');
function freeze(o) { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; }
function clone(v) {
  if (Array.isArray(v)) return v.map(clone);
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const k of Object.keys(v)) if (k !== '__proto__') out[k] = clone(v[k]);
  return out;
}
class VehicleError extends Error { constructor(code, message) { super(message); this.name = 'VehicleError'; this.code = code; } }
const fail = (code, message) => { throw new VehicleError(code, message); };
/** Small deterministic generator, the same one CinderSuspension uses. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hash(text) { let h = 0x811C9DC5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return h >>> 0; }
const draw = (rnd, alphabet, n) => Array.from({ length: n }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('');

// ---------- published constants ----------
const CODES = freeze(Object.fromEntries([
  // hard, engine
  'UNKNOWN_CAR', 'UNKNOWN_ENGINE', 'EV_CHASSIS_LOCKED', 'EV_ENGINE_LOCKED', 'ALREADY_INSTALLED', 'OEM_ENGINE_BOUND', 'OWNED_ITEM_MISMATCH', 'NOT_FOUND',
  // hard, transmission
  'UNKNOWN_TRANSMISSION', 'EV_FIXED_GEAR', 'OEM_TRANSMISSION_BOUND',
  // soft
  'NO_CHANGE', 'OEM_NOT_IN_GARAGE', 'DRAG_ONLY',
  // why a part went to the garage, besides the CinderFitment codes
  'ENGINE_ARCHITECTURE', 'SUPERSEDED_BY_GEARBOX', 'WRONG_TRANS', 'DUPLICATE_PART',
  // thrown
  'FITMENT_MISSING', 'CATALOG_INCOMPLETE', 'INVALID_VEHICLE', 'INVALID_EDITION', 'INVALID_OWNER', 'INVALID_PAINT'
].map(c => [c, c])));

const TRANS_FAMILY = freeze({ manual: 'manual', dog_manual: 'manual', sequential: 'manual', auto: 'auto', planetary: 'auto', dct: 'dct', ev: 'ev' });
const PRO_DRAG_TRANS_IDS = freeze(['trans_dogbox', 'trans_jerico', 'trans_powerglide', 'trans_th400', 'trans_lenco', 'trans_rossler']);
const ADAPTER_FEES = freeze({ sameFamily: 0, crossFamily: 650, proDrag: 1100, transverse: 900 });
const SELL_BACK_PCT = .70;
/** Parts machined for one engine architecture. They never carry over to a different one. */
const ENGINE_BOUND_SUBCATEGORIES = freeze(['header', 'turbo_manifold', 'downpipe', 'intake_manifold', 'single_turbo', 'multi_turbo', 'supercharger_kit', 'intercooler',
  'block_upgrade', 'pistons', 'connecting_rods', 'crankshaft', 'cylinder_head', 'camshaft', 'rotary_port_apex', 'apex_seals', 'rotary_housing', 'rotary_shaft', 'injectors', 'ignition']);

/** PROPOSED typical weights of a factory gearbox with its fluid. The catalog lists weights for swap gearboxes only. */
const STOCK_TRANS_WEIGHT_LB = freeze({ manual: 105, auto: 155, dct: 145, ev: 75 });
/** Same factor as stockTqCap in CinderEngine. It uses the torque of the engine the car was built with, so a swap engine brings no gearbox strength. */
const STOCK_TRANS_TORQUE_FACTOR = 1.6;
/** Overloads up to this ratio are a warning, above it critical. Both are readouts. */
const OVERLOAD_CRITICAL = 1.25;
/** PROPOSED class baselines. Mid and rear engine cars get MID_REAR_CD on top. */
const AERO_DEFAULTS = freeze({
  Roadster: { cd: .34, frontalAreaM2: 1.88, downforceCoef: .05 }, Coupe: { cd: .31, frontalAreaM2: 2.06, downforceCoef: .06 }, Sedan: { cd: .32, frontalAreaM2: 2.22, downforceCoef: .04 },
  Hatchback: { cd: .33, frontalAreaM2: 2.15, downforceCoef: .03 }, Wagon: { cd: .34, frontalAreaM2: 2.30, downforceCoef: .03 }
});
const MID_REAR_CD = -.02, DROP_CDA_PER_MM = .0012, DROP_CDA_MAX = .04;
/** swap_rules.weight_distribution: percent of front share per unit of (engine weight change / curb weight). */
const ENGINE_BIAS_COEF = 35;
/** PROPOSED, the same idea for the gearbox. A longitudinal box sits mid-car, a transaxle sits on its driven axle. */
const TRANS_BIAS_COEF = freeze({ front_long: 12, front_trans: 35, mid_long: -40, mid_trans: -40, rear_long: -30, ev_chassis: 0 });

/* Copies of CinderSuspension constants. FRONT_SHARE and CG_HEIGHT are private there. MIRROR is used only when that file is not loaded.
   test-vehicles.cjs compares all of them with the real module. */
const FRONT_SHARE = freeze({ RWD: .53, 'RWD-Mid': .42, 'RWD-Rear': .39, FWD: .62, AWD: .56, 'AWD-Mid': .43, 'AWD-Rear': .39 }), ROTARY_FRONT_SHARE = .505;
const CG_HEIGHT = freeze({ Sedan: .535, Coupe: .515, Wagon: .555, Hatchback: .535, Roadster: .48 });
const susp = (label, hz, lower) => ({ label, hz, lower }), link = (label, antiSquatPct) => ({ label, antiSquatPct });
const MIRROR = freeze({
  SUSPENSIONS: {
    stock: susp('Stock suspension', [1.35, 1.45], 0), suspension_lowering_springs: susp('Lowering springs', [1.6, 1.75], .022), suspension_street_coilovers: susp('Street coilovers', [1.7, 1.85], .02),
    suspension_coilover_street_kit: susp('Street coilover kit', [1.65, 1.85], .02), suspension_track_coilovers: susp('Track coilovers', [2.1, 2.15], .025),
    suspension_pro_3_way_coilovers: susp('3-way coilovers', [1.9, 2.05], .02), suspension_drag_coilover_kit_soft_rear: susp('Soft-rear drag coilovers', [1.35, 1.6], .01),
    suspension_double_adjustable_drag_shocks: susp('Double-adjustable drag shocks', [1.35, 1.65], .005), suspension_pro_drag_coilover_kit: susp('Pro drag coilovers', [1.2, 1.75], .01)
  },
  LINKS: { stock: link('Stock links', 45), traction_bars: link('Traction bars', 68), ladder_bars: link('Ladder bars', 95), '4_link': link('4-link', 102), pro_4_link: link('Pro 4-link', 108) },
  BODY_PARTS: {
    chassis_battery_relocation: { bias: -.010 }, chassis_chromoly_back_half: { bias: -.012, stiffness: 10, unsprungRearKg: -6 }, wheels_drag_skinny_fronts_front: { bias: -.008, unsprungFrontKg: -18 },
    weight_reduction_carbon_fiber_hood: { bias: -.005 }, chassis_fiberglass_cowl_hood: { bias: -.0035 }, chassis_carbon_trunk: { bias: .0045 }, chassis_subframe_connectors: { stiffness: 4 }, chassis_half_cage: { stiffness: 4 },
    weight_reduction_full_roll_cage: { stiffness: 8, cg: .004 }, chassis_10_point_chromoly_cage: { stiffness: 12, cg: .003 }, chassis_ladder_bars: { stiffness: 1, unsprungRearKg: 4 },
    chassis_4_link_conversion: { stiffness: 2, unsprungRearKg: 3 }, chassis_pro_4_link: { stiffness: 3, unsprungRearKg: 2 }
  }
});
const LINK_OF = freeze({ chassis_traction_bars: 'traction_bars', chassis_ladder_bars: 'ladder_bars', chassis_4_link_conversion: '4_link', chassis_pro_4_link: 'pro_4_link' });
const WHEELIE_BARS = 'suspension_wheelie_bars', SKINNY_FRONTS = 'wheels_drag_skinny_fronts_front', TRANSBRAKE = 'drivetrain_pro_auto_transbrake';

// ---------- catalog ----------
const PREPARED = new WeakSet();
/** Lists stay lists. Maps of id to row become lists, with the key filled in when the row leaves its id out. */
const rows = (x, key) => !x ? [] : Array.isArray(x) ? x : Object.keys(x).map(k => has(x[k], key) ? x[k] : { ...x[k], [key]: k });
const byId = (list, key) => { const m = dict(); for (const r of list) if (!(r[key] in m)) m[r[key]] = r; return m; };

function prepareCatalog(data) {
  if (!data || typeof data !== 'object') fail('CATALOG_INCOMPLETE', 'A catalog object is required');
  if (PREPARED.has(data)) return data;
  const F = deps.fitment();
  if (!F || typeof F.normalizeCatalog !== 'function') fail('FITMENT_MISSING', 'CinderVehicles needs CinderFitment. Load core/fitment.js first');
  const cars = rows(data.cars, 'id'), engines = rows(data.engines, 'id'), parts = rows(data.parts, 'id'), bay = rows(data.bay || data.car_bay_map, 'car_id');
  if (!cars.length || !bay.length) fail('CATALOG_INCOMPLETE', 'The catalog needs cars and car_bay_map');
  const ctx = { F, cars: byId(cars, 'id'), engines: byId(engines, 'id'), parts: byId(parts, 'id'), bays: byId(bay, 'car_id'), trans: byId(rows(data.transmission_swaps, 'id'), 'id'),
    rules: data.swap_rules || null, fit: F.normalizeCatalog({ cars, engines, parts, bay, engine_groups: data.engine_groups, factory_baseline: data.factory_baseline }) };
  PREPARED.add(ctx);
  return ctx;
}

// ---------- engines ----------
const isRotary = layout => /^Rotary/.test(layout || '');
const isTransverse = mount => /_trans$/.test(mount || '');
const isMidRear = mount => /^(mid|rear)_/.test(mount || '');
const factoryName = car => car.displacement_l ? `Factory ${Number(car.displacement_l).toFixed(1)}L ${car.engine_layout}` : `Factory ${car.engine_layout}`;

/** One shape for the factory engine (id null) and swap engines. null when the id is unknown. */
function engineOf(ctx, car, id) {
  const bay = ctx.bays[car.id];
  if (!bay) fail('CATALOG_INCOMPLETE', `No car_bay_map entry for ${car.id}`);
  if (id == null) {
    const n = ctx.fit.cars[car.id].engine;
    return { id: null, name: factoryName(car), layout: n.layout, cylinders: n.cylinders, valvetrain: n.valvetrain, aspiration: n.aspiration, turbo: n.turbo, hp: car.factory_hp, torque: car.factory_torque_lbft,
      weightLb: bay.est_stock_engine_weight_lb, mount: bay.stock_mount, bay: bay.stock_bay, ecuTier: 0, price: 0, labor: 0 };
  }
  const e = typeof id === 'string' ? ctx.engines[id] : null;
  if (!e) return null;
  const n = ctx.fit.engines[id];
  return { id, name: e.item_name || e.game_name, layout: n.layout, cylinders: n.cylinders, valvetrain: n.valvetrain, aspiration: n.aspiration, turbo: n.turbo, hp: e.factory_hp, torque: e.factory_torque_lbft,
    weightLb: e.weight_lb, mount: e.native_mount, bay: e.bay_size, ecuTier: e.ecu_tier_required || 0, price: e.price, labor: e.swap_base_cost };
}
const engineFitOf = e => ({ layout: e.layout, cylinders: e.cylinders, valvetrain: e.valvetrain, aspiration: e.aspiration });
/** 'turbo', 'supercharged' or 'na', from a catalog aspiration string. */
const inductionOf = aspiration => /turbo/i.test(aspiration || '') ? 'turbo' : aspiration === 'Supercharged' ? 'supercharged' : 'na';
const TURBO_HARDWARE = ['turbo_manifold', 'downpipe', 'single_turbo', 'multi_turbo'];

/** Why an engine-bound part made for `fit` cannot go on `engine` ({ layout, valvetrain, aspiration }), or null. Fields missing from `fit` are not compared. */
function architectureMismatch(fit, engine, subcategory) {
  if (!fit || !ENGINE_BOUND_SUBCATEGORIES.includes(subcategory)) return null;
  if (fit.layout && isRotary(fit.layout) !== isRotary(engine.layout)) return `Made for a ${isRotary(fit.layout) ? 'rotary' : 'piston'} engine; this engine is ${engine.layout}`;
  if (fit.layout && fit.layout !== engine.layout) return `Made for ${fit.layout} engines; this engine is ${engine.layout}`;
  if (fit.valvetrain && engine.valvetrain && String(fit.valvetrain).toLowerCase() !== engine.valvetrain) return `Made for ${fit.valvetrain} valvetrains; this engine is ${engine.valvetrain}`;
  // Compared only when the induction changed, so a turbo kit bought for a supercharged car keeps working there.
  const to = inductionOf(engine.aspiration);
  if (fit.aspiration && inductionOf(fit.aspiration) !== to) {
    if (to === 'supercharged' && TURBO_HARDWARE.includes(subcategory)) return 'Turbo hardware does not carry over to an engine with its own supercharger';
    if (to === 'turbo' && subcategory === 'supercharger_kit') return 'A supercharger kit does not carry over to an engine with its own turbo';
  }
  return null;
}

// ---------- transmissions ----------
const familyOf = type => has(TRANS_FAMILY, type) ? TRANS_FAMILY[type] : null;
/** The transbrake is an automatic-only part. It works next to a swapped automatic, which fills transmissionId instead of the part slot. */
const canFitTransbrake = family => family === 'auto';
const stockSpeeds = car => { const m = /^\d+/.exec(car.transmission || ''); return m ? Number(m[0]) : null; };

/** The gearbox itself, without parts. null when the id is unknown. */
function gearboxOf(ctx, car, id) {
  if (id == null) return { id: null, source: 'stock', name: `Factory ${car.transmission}`, type: car.trans_type, family: familyOf(car.trans_type), gears: stockSpeeds(car), ratios: null, shiftMs: null,
    capacity: round(car.factory_torque_lbft * STOCK_TRANS_TORQUE_FACTOR), weightLb: STOCK_TRANS_WEIGHT_LB[car.trans_type], price: 0, dragOnly: false, clutchless: false };
  const t = typeof id === 'string' ? ctx.trans[id] : null;
  return t && { id, source: 'swap', name: t.item_name, type: t.type, family: familyOf(t.type), gears: t.gears, ratios: [...t.gear_ratios], shiftMs: t.shift_time_ms, capacity: t.torque_capacity_lbft,
    weightLb: t.weight_lb, price: t.price, dragOnly: !!t.drag_only, clutchless: !!t.clutchless_upshift };
}
/** The gearbox as it works with the active parts: a gear set or gearbox upgrade changes the factory box, never a swapped one. */
function workingGearbox(ctx, box, active) {
  const part = box.source === 'stock' && active.map(e => e.part).find(p => p.subcategory === 'transmission');
  if (!part) return box;
  return { ...box, source: 'part', name: part.name, gears: part.gear_ratios.length, ratios: [...part.gear_ratios], shiftMs: part.shift_time_ms, capacity: part.stats.torque_capacity_lbft };
}
function gearboxMismatch(part, box) {
  if (part.id === TRANSBRAKE) return canFitTransbrake(box.family) ? null : { code: 'WRONG_TRANS', reason: 'The transbrake needs an automatic gearbox' };
  if (part.subcategory === 'transmission' && box.source === 'swap') return { code: 'SUPERSEDED_BY_GEARBOX', reason: `${box.name} is a complete gearbox with its own gears` };
  return null;
}

/** Diagnostic only. transOrCapacity is a number or any object with a torque capacity. An unknown capacity is never an overload. */
function torqueDiagnostic(peakTqLbft, transOrCapacity) {
  if (!finite(peakTqLbft) || peakTqLbft < 0) throw new TypeError('peakTqLbft must be a non-negative number');
  const t = transOrCapacity, raw = t && typeof t === 'object' ? t.torqueCapacityLbft ?? t.torque_capacity_lbft ?? t.capacityLbft ?? t.capacity : t;
  const capacityLbft = finite(raw) && raw > 0 ? raw : null, ratio = capacityLbft && peakTqLbft / capacityLbft, overloaded = !!capacityLbft && ratio > 1;
  return { capacityLbft, peakTqLbft, ratio: ratio == null ? null : round(ratio, 3), pct: ratio == null ? null : round(ratio * 100), overloaded,
    severity: !overloaded ? 'ok' : ratio > OVERLOAD_CRITICAL ? 'critical' : 'warn',
    message: !capacityLbft ? 'Gearbox torque capacity is unknown' : overloaded ? `${round(peakTqLbft)} lb-ft is ${round(ratio * 100)}% of the ${round(capacityLbft)} lb-ft this gearbox holds`
      : `Within the ${round(capacityLbft)} lb-ft this gearbox holds (${round(ratio * 100)}%)`,
    wearApplied: false };
}

// ---------- parts on a build ----------
const partIdOf = raw => typeof raw === 'string' ? raw : raw && (raw.id ?? raw.partId ?? raw.itemId);
/** Installed parts in one shape. A part without engineFit takes it from `engine`, the engine it is mounted on. */
function entriesOf(ctx, parts, engine) {
  return (parts || []).map(raw => {
    const id = partIdOf(raw);
    if (typeof id !== 'string') fail('INVALID_VEHICLE', 'Every installed part needs an id');
    const part = ctx.parts[id] || null, bound = !!part && ENGINE_BOUND_SUBCATEGORIES.includes(part.subcategory), own = typeof raw === 'object' ? raw : {};
    return { raw, id, part, bound, instanceId: own.instanceId ?? null, engineFit: own.engineFit ? clone(own.engineFit) : bound ? engineFitOf(engine) : null, modifier: own.modifier || null };
  });
}
/** build.parts as instance objects with engineFit filled in. Everything else on an instance is kept. */
function normalizeParts(catalog, vehicle) {
  const ctx = prepareCatalog(catalog), { engine, entries } = current(ctx, vehicle);
  return entries.map(e => instanceOf(e, e.instanceId));
}
const instanceOf = (e, instanceId) => ({ ...(typeof e.raw === 'object' ? clone(e.raw) : {}), instanceId, id: e.id, engineFit: clone(e.engineFit) });
const describe = (ctx, e) => ({ partId: e.id, slotKey: e.part ? ctx.F.slotKey(e.part) : null, subcategory: e.part ? e.part.subcategory : null, instanceId: e.instanceId, engineFit: clone(e.engineFit) });
const byModifier = (lb, item) => { const pct = item && item.modifier && item.modifier.deltas && item.modifier.deltas.weightPct; return finite(pct) ? lb + Math.abs(lb) * pct / 100 : lb; };   // as CinderModifiers does

/** Sorts installed parts for one engine and gearbox: active, unused (installed, does nothing) and moved (cannot stay).
    CinderFitment gets a one-car catalog view whose gearbox type is the fitted one, so its own trans rules apply to swapped gearboxes. */
function settle(ctx, car, engine, box, entries, fromEngineId = engine.id) {
  const moved = [], staying = [], seen = new Set();
  for (const e of entries) {
    const wrong = e.bound && architectureMismatch(e.engineFit, engine, e.part.subcategory), gear = e.part && gearboxMismatch(e.part, box);
    if (seen.has(e.id)) moved.push({ e, code: 'DUPLICATE_PART', reason: 'This part is already fitted' });
    else if (wrong) moved.push({ e, code: 'ENGINE_ARCHITECTURE', reason: wrong });
    else if (gear) moved.push({ e, ...gear });
    else { seen.add(e.id); staying.push(e); }
  }
  const view = { ...ctx.fit, cars: Object.assign(dict(), { [car.id]: { ...ctx.fit.cars[car.id], trans_type: box.family } }) };
  const p = ctx.F.previewEngineSwap(view, { car: car.id, engine: fromEngineId, parts: staying.map(e => e.id) }, engine.id);
  if (!p.nextBuild) fail('INVALID_VEHICLE', p.warnings.map(w => w.reason).join('. '));
  const gone = byId(p.removed, 'part_id'), idle = byId(p.unused, 'part_id'), active = [], unused = [];
  for (const e of staying) {
    if (gone[e.id]) moved.push({ e, code: gone[e.id].code, reason: gone[e.id].reason });
    else if (idle[e.id]) unused.push({ e, code: idle[e.id].code, reason: idle[e.id].reason });
    else active.push(e);
  }
  const installed = staying.filter(e => !gone[e.id]);
  return { active, unused, moved, installed, warnings: p.warnings, view, state: ctx.F.validateBuild(view, { car: car.id, engine: engine.id, parts: installed.map(e => e.id) }) };
}

function checkVehicle(v) {
  if (!v || typeof v !== 'object' || !v.identity || typeof v.identity.carId !== 'string' || !v.identity.instanceId || !v.build || typeof v.build !== 'object')
    fail('INVALID_VEHICLE', 'A vehicle needs identity.carId, identity.instanceId and build');
}
/** The parts of a vehicle most functions start from. */
function current(ctx, vehicle) {
  checkVehicle(vehicle);
  const car = ctx.cars[vehicle.identity.carId];
  if (!car) fail('UNKNOWN_CAR', `Unknown car ${vehicle.identity.carId}`);
  const b = vehicle.build, engine = engineOf(ctx, car, b.engineId), box = gearboxOf(ctx, car, b.transmissionId);
  if (!engine) fail('UNKNOWN_ENGINE', `Unknown engine ${b.engineId}`);
  if (!box) fail('UNKNOWN_TRANSMISSION', `Unknown transmission ${b.transmissionId}`);
  return { car, engine, box, engineItem: b.engineItem || null, transItem: b.transItem || null, entries: entriesOf(ctx, b.parts, engine) };
}
/** A new vehicle that shares nothing with the old one except the frozen identity. */
function copyVehicle(v) {
  checkVehicle(v);
  const { identity, ...rest } = v;
  return { identity: Object.isFrozen(identity) ? identity : freeze(clone(identity)), ...clone(rest) };
}

// ---------- chassis ----------
/** Steps by which an engine is larger than the bay the car was built with. */
function oversizeSteps(ctx, car, engine) {
  if (engine.id == null) return 0;
  const order = rulesOf(ctx).bay_order;
  return Math.max(0, order.indexOf(engine.bay) - order.indexOf(ctx.bays[car.id].stock_bay));
}
const rulesOf = ctx => ctx.rules || fail('CATALOG_INCOMPLETE', 'The catalog has no swap_rules');

/* Mass, geometry and spring formulas follow CinderSuspension.buildRig, so a rig built from toSuspensionChassisInfo has the same numbers.
   The wheelbase comes from the factory weight and stays fixed: taking the seats out does not shorten the car. */
function chassisSpecs(ctx, { car, engine, box, engineItem, transItem }, active) {
  const S = deps.suspension() || MIRROR, bay = ctx.bays[car.id], curb = car.curb_weight_lb, ids = active.map(e => e.id), drive = car.drivetrain.split('-')[0];
  const extra = k => ids.reduce((a, id) => a + (has(S.BODY_PARTS, id) && S.BODY_PARTS[id][k] || 0), 0);

  const engineDelta = engine.id == null ? 0 : byModifier(engine.weightLb, engineItem) - bay.est_stock_engine_weight_lb;
  const stockTrans = STOCK_TRANS_WEIGHT_LB[car.trans_type], transWeight = byModifier(box.weightLb, transItem), transDelta = transWeight - stockTrans;
  const partsDelta = active.reduce((a, e) => a + byModifier(e.part.weight_lb || 0, e), 0), total = curb + engineDelta + transDelta + partsDelta, mass = total * LB;

  const side = isMidRear(bay.stock_mount) || isMidRear(engine.mount) ? -1 : 1, steps = oversizeSteps(ctx, car, engine);
  const stockFront = 100 * (isRotary(car.engine_layout) && car.drivetrain === 'RWD' ? ROTARY_FRONT_SHARE : FRONT_SHARE[car.drivetrain]);
  const engineBias = side * engineDelta / curb * ENGINE_BIAS_COEF, oversizeBias = steps ? side * steps * rulesOf(ctx).oversize_front_weight_bias_pct_per_step : 0;
  const transBias = transDelta / curb * TRANS_BIAS_COEF[bay.stock_mount], partsBias = 100 * extra('bias'), front = clamp(stockFront + engineBias + oversizeBias + transBias + partsBias, 30, 70);

  const kitId = ids.find(id => has(S.SUSPENSIONS, id)) || 'stock', kit = S.SUSPENSIONS[kitId], linkId = ids.find(id => has(LINK_OF, id));
  const linkType = linkId && (drive === 'RWD' || linkId === 'chassis_traction_bars') ? LINK_OF[linkId] : 'stock', links = S.LINKS[linkType], share = front / 100;
  const wheels = active.filter(e => e.part.subcategory === 'wheel' && e.id !== SKINNY_FRONTS).reduce((a, e) => a + (e.part.weight_lb || 0), 0) * LB / 2;
  const mFront = clamp(.045 * mass + extra('unsprungFrontKg') + wheels, 32, 120), mRear = clamp((drive === 'RWD' ? .054 : .042) * mass + extra('unsprungRearKg') + wheels, 34, 140);
  const rate = (sprung, hz) => round(sprung * (TAU * hz) ** 2), sag = hz => round(G / (TAU * hz) ** 2 * 1000, 1), dropMm = kit.lower * 1000;

  const base = AERO_DEFAULTS[car.body] || fail('CATALOG_INCOMPLETE', `No aero baseline for body ${car.body}`), cd = round(base.cd + (/-(Mid|Rear)$/.test(car.drivetrain) ? MID_REAR_CD : 0), 3);
  const dropCut = clamp(dropMm * DROP_CDA_PER_MM, 0, DROP_CDA_MAX), cgBase = CG_HEIGHT[car.body], frontAxle = round(total * share, 1);
  const specs = {
    weight: { stockCurbLb: curb, engineDeltaLb: round(engineDelta, 1), transDeltaLb: round(transDelta, 1), partsDeltaLb: round(partsDelta, 1), totalWeightLb: round(total, 1), totalMassKg: round(mass, 2),
      factoryHp: engine.hp, hpPer1000Lb: round(engine.hp / total * 1000, 1), stockTransWeightLb: stockTrans, currentTransWeightLb: round(transWeight, 1), proposed: true },
    balance: { stockFrontPct: round(stockFront, 2), frontPct: round(front, 2), rearPct: round(100 - front, 2), frontAxleLb: frontAxle, rearAxleLb: round(round(total, 1) - frontAxle, 1),
      engineBiasDeltaPct: round(engineBias, 2), oversizeBiasPct: round(oversizeBias, 2), transBiasDeltaPct: round(transBias, 2), partsBiasPct: round(partsBias, 2),
      cgHeightM: round(clamp(cgBase - kit.lower * .8 + extra('cg'), .35, .8), 4), wheelbaseM: round(clamp(2.60 + (curb * LB - 1250) * .00042, 2.60, 2.90), 3) },
    // Rates are per axle at the wheel, both sides together, as in CinderSuspension.
    suspension: { kitId, kitLabel: kit.label, linkType, linkLabel: links.label, frontHz: kit.hz[0], rearHz: kit.hz[1],
      frontWheelRateNPerM: rate(mass * share - mFront, kit.hz[0]), rearWheelRateNPerM: rate(mass * (1 - share) - mRear, kit.hz[1]), staticFrontSagMm: sag(kit.hz[0]), staticRearSagMm: sag(kit.hz[1]),
      rideHeightDropMm: round(dropMm, 1), chassisStiffness: extra('stiffness'), antiSquatPct: links.antiSquatPct, hasWheelieBars: drive === 'RWD' && ids.includes(WHEELIE_BARS) },
    // cd is before the ride height cut. cdA includes it.
    aero: { body: car.body, cd, frontalAreaM2: base.frontalAreaM2, cdA: round(cd * base.frontalAreaM2 * (1 - dropCut), 4), downforceCoef: base.downforceCoef, rideDropReductionPct: round(dropCut * 100, 2), proposed: true }
  };
  return { specs, rig: { massKg: mass, frontShare: share - partsBias / 100, cgHeightM: cgBase, wheelbaseM: specs.balance.wheelbaseM, cdA: specs.aero.cdA, hasWheelieBars: specs.suspension.hasWheelieBars } };
}
function specsOf(catalog, vehicle) {
  const ctx = prepareCatalog(catalog), now = current(ctx, vehicle), { active } = settle(ctx, now.car, now.engine, now.box, now.entries);
  return { car: now.car, active, ...chassisSpecs(ctx, now, active) };
}

/** Weight, balance, suspension and aero of the car as built. Parts that do not fit or do nothing add no weight, as in CinderFitment. */
function computeChassisSpecs(catalog, vehicle) { return specsOf(catalog, vehicle).specs; }

/** Chassis input for CinderSuspension.buildRig(info, parts), with the catalog parts named in partIds (bare ids lose the wheel weight).
    buildRig applies the weight shift and lowering of those parts itself, so frontShare and cgHeightM leave them out here. massKg already includes every part. buildRig ignores cdA today and uses its own .65. */
function toSuspensionChassisInfo(catalog, vehicle) {
  const { car, active, rig } = specsOf(catalog, vehicle);
  return { massKg: rig.massKg, frontShare: rig.frontShare, cgHeightM: rig.cgHeightM, wheelbaseM: rig.wheelbaseM, drivetrain: car.drivetrain, body: car.body, factory_tier: car.factory_tier, cdA: rig.cdA,
    hasWheelieBars: rig.hasWheelieBars, wheelRadiusM: .33, partIds: active.map(e => e.id) };
}

// ---------- quotes, shared ----------
const issue = (code, message, severity = 'hard', extra) => ({ code, severity, message, ...extra });
const line = (key, label, amount, note) => ({ key, label, amount, note });
const totalOf = breakdown => breakdown.reduce((s, l) => s + l.amount, 0);
const isOk = diagnostics => !diagnostics.some(d => d.severity === 'hard');
const blocked = (diagnostics, extra) => ({ ok: false, diagnostics, advertisedTotal: 0, breakdown: [], installTimeSec: 0, noChange: false, ...extra, weightDeltaLb: 0, frontBiasDeltaPct: 0,
  chassisBefore: null, chassisAfter: null, keptParts: [], movedToGarageParts: [], unusedParts: [], supportingMods: [] });

/** Everything a quote says about the car before and after. `next` has the shape current() returns. */
function compare(ctx, now, next, noChange) {
  const before = settle(ctx, now.car, now.engine, now.box, now.entries), after = noChange ? { ...before, moved: [] } : settle(ctx, now.car, next.engine, next.box, now.entries, now.engine.id);
  const chassisBefore = chassisSpecs(ctx, now, before.active).specs, chassisAfter = noChange ? clone(chassisBefore) : chassisSpecs(ctx, next, after.active).specs;
  return { fit: after, report: {
    weightDeltaLb: round(chassisAfter.weight.totalWeightLb - chassisBefore.weight.totalWeightLb, 1), frontBiasDeltaPct: round(chassisAfter.balance.frontPct - chassisBefore.balance.frontPct, 2), chassisBefore, chassisAfter,
    keptParts: after.active.map(e => describe(ctx, e)), movedToGarageParts: after.moved.map(m => ({ ...describe(ctx, m.e), reason: m.reason, code: m.code })),
    unusedParts: after.unused.map(u => ({ ...describe(ctx, u.e), reason: u.reason, code: u.code }))
  } };
}
const softWarnings = (now, fit) => fit.warnings.map(w => issue(w.code, w.reason, 'soft', { partId: w.part_id }));

const pick = p => ({ id: p.id, name: p.name, price: p.price, tier: p.tier });
const cheapFirst = (a, b) => a.tier - b.tier || a.price - b.price || (a.id < b.id ? -1 : 1);
const slotParts = (ctx, sub) => Object.values(ctx.parts).filter(p => p.subcategory === sub).sort(cheapFirst);
/** Catalog parts of one slot that would work on the car after the change. */
function candidatesFor(ctx, next, fit, sub, test = () => true) {
  if (inductionOf(next.engine.aspiration) === 'supercharged' && TURBO_HARDWARE.includes(sub)) return [];
  return slotParts(ctx, sub).filter(p => {
    if (!test(p) || gearboxMismatch(p, next.box)) return false;
    const others = fit.active.filter(e => ctx.F.slotKey(e.part) !== ctx.F.slotKey(p)).map(e => e.id);
    return ctx.F.validateBuild(fit.view, { car: next.car.id, engine: next.engine.id, parts: [...others, p.id] }).active.includes(p.id);
  }).map(pick);
}
function torqueWarning(ctx, next, fit, peakTq) {
  const box = workingGearbox(ctx, next.box, fit.active), torque = torqueDiagnostic(peakTq, box);
  return { torque, mods: !torque.overloaded ? [] : [{ kind: 'drivetrain_torque', severity: 'warn', slot: 'transmission', required: { torqueCapacityLbft: peakTq }, current: { transmissionId: next.box.id, transName: box.name, torqueCapacityLbft: box.capacity },
    message: `${torque.message}. Shown for information, nothing breaks`, torque,
    candidates: Object.values(ctx.trans).filter(t => t.torque_capacity_lbft >= peakTq).sort((a, b) => a.price - b.price).map(t => ({ id: t.id, name: t.item_name, price: t.price, tier: null, torqueCapacityLbft: t.torque_capacity_lbft })) }] };
}

// ---------- garage ----------
function copyGarage(garage) {
  const g = clone(garage || {});
  for (const k of ['ownedEngines', 'ownedTransmissions', 'ownedParts']) g[k] = g[k] || [];
  g.nextOwnedNum = Number.isSafeInteger(g.nextOwnedNum) && g.nextOwnedNum > 0 ? g.nextOwnedNum : 1;
  return g;
}
/** The counter never goes back, so an id is not reused after the item is sold. */
function newOwnedId(g, kind, seed) {
  const taken = new Set([...g.ownedEngines, ...g.ownedTransmissions].map(o => o.ownedId).concat(g.ownedParts.map(p => p.instanceId)));
  for (;;) {
    const n = g.nextOwnedNum++, id = `${kind}-${n}-${draw(mulberry32(hash(`${kind}|${n}|${seed}`)), '0123456789abcdef', 6)}`;
    if (!taken.has(id)) return id;
  }
}
function storeParts(g, vehicle, moved) {
  const ids = [];
  for (const { e } of moved) {
    const instanceId = e.instanceId ?? newOwnedId(g, 'part', `${vehicle.identity.instanceId}|${e.id}`);
    g.ownedParts.push(instanceOf(e, instanceId)); ids.push(instanceId);
  }
  return ids;
}
/* Engines and gearboxes share the same ownership rules. A unit is either a garage record { ownedId, [id], oemBound, [item] },
   or an outside instance such as a Branch 09 Crate Motor { instanceId, itemId, modifier, ... }. */
const ENGINE_UNIT = { list: 'ownedEngines', id: 'engineId', item: 'engineItem', prefix: 'eng', bound: 'OEM_ENGINE_BOUND', word: 'engine' };
const TRANS_UNIT = { list: 'ownedTransmissions', id: 'transmissionId', item: 'transItem', prefix: 'trans', bound: 'OEM_TRANSMISSION_BOUND', word: 'gearbox' };
const unitId = (U, o) => o.oemBound ? null : o[U.id] ?? (o[U.item] && partIdOf(o[U.item])) ?? partIdOf(o) ?? null;

/** Why this owned unit cannot be used here, or null. */
function unitProblem(U, unit, wantedId, vehicle) {
  if (!unit) return null;
  if (typeof unit !== 'object') return issue('OWNED_ITEM_MISMATCH', `The owned ${U.word} must be an object`);
  if (unit.oemBound && unit.originInstanceId !== vehicle.identity.instanceId) return issue(U.bound, `This factory ${U.word} belongs to another car`);
  if (unitId(U, unit) !== wantedId) return issue('OWNED_ITEM_MISMATCH', `The owned ${U.word} is not the one requested`);
  return null;
}
/** Matches the caller's unit with the garage. The garage record wins, so an edited copy changes nothing. index is -1 for an outside instance. */
function claimUnit(U, g, vehicle, wantedId, given) {
  const list = g[U.list];
  if (!given) {
    if (wantedId != null) return { unit: null, index: -1 };
    const index = list.findIndex(o => o.oemBound && o.originInstanceId === vehicle.identity.instanceId);
    return { unit: index < 0 ? null : list[index], index, note: index < 0 && vehicle.build[U.id] != null ? issue('OEM_NOT_IN_GARAGE', `The factory ${U.word} was not in this garage and was restored anyway`, 'soft') : null };
  }
  const own = given[U.item] || given, index = list.findIndex(o => given.ownedId != null ? o.ownedId === given.ownedId : own.instanceId != null && o[U.item] && o[U.item].instanceId === own.instanceId);
  if (index < 0 && given.ownedId != null) return { error: issue('NOT_FOUND', `This ${U.word} is not in the garage`) };
  return { unit: index < 0 ? given : list[index], index };
}
/** What goes on the car: the instance with its prefix, finish and serial, or null for a plain catalog unit. */
function installedItem(U, unit, id) {
  if (!unit || unit.oemBound) return null;
  if (has(unit, U.item)) return clone(unit[U.item]);
  return unit.ownedId != null ? null : { ...clone(unit), [U.id]: id };
}
/** Shared tail of both apply functions: takes the new unit from the garage, stores the old one and the parts that cannot stay. */
function commit(U, g, vehicle, plan, claim, oldUnit) {
  const next = copyVehicle(vehicle), { quote, fit } = plan;
  const receipt = { kind: U.word === 'engine' ? 'engine_swap' : 'transmission_swap', from: vehicle.build[U.id] ?? null, to: plan.id, charged: quote.advertisedTotal, breakdown: clone(quote.breakdown), installTimeSec: 0, noChange: quote.noChange,
    storedOwnedId: null, storedPartInstanceIds: [], usedOwnedId: null, usedInstanceId: null };
  if (claim.note) quote.diagnostics.push(claim.note);
  if (quote.noChange) return { ok: true, garage: g, vehicle: next, quote, receipt };
  const unit = claim.unit, item = installedItem(U, unit, plan.id);
  if (unit) { receipt.usedOwnedId = unit.ownedId ?? null; receipt.usedInstanceId = item && item.instanceId || null; }
  if (claim.index >= 0) g[U.list].splice(claim.index, 1);
  receipt.storedOwnedId = newOwnedId(g, U.prefix, `${vehicle.identity.instanceId}|${receipt.from}`);
  g[U.list].push({ ownedId: receipt.storedOwnedId, ...oldUnit });
  receipt.storedPartInstanceIds = storeParts(g, vehicle, fit.moved);
  next.build = { ...next.build, [U.id]: plan.id, [U.item]: item, parts: fit.installed.map(e => clone(e.raw)) };
  return { ok: true, garage: g, vehicle: next, quote, receipt };
}
const refused = (garage, vehicle, quote) => ({ ok: false, code: quote.diagnostics.find(d => d.severity === 'hard').code, diagnostics: quote.diagnostics, garage, vehicle, quote, receipt: null });

// ---------- 03-02 engine swaps ----------
/** Key into swap_rules.mount_cost for putting an engine with mount `to` into a car built for mount `from`. */
function mountCategory(from, to) {
  if (from === to) return 'same';
  const a = from.split('_')[0], b = to.split('_')[0];
  return a !== b ? `${a}_to_${b}` : a === 'front' ? `${from}_to_${to}` : 'mid_to_mid_other';
}

const NOUN = { header: 'headers', turbo_manifold: 'turbo manifold', downpipe: 'downpipe', intake_manifold: 'intake manifold', single_turbo: 'turbo kit', multi_turbo: 'turbo kit', supercharger_kit: 'supercharger kit',
  intercooler: 'intercooler', block_upgrade: 'block', pistons: 'pistons', connecting_rods: 'connecting rods', crankshaft: 'crankshaft', cylinder_head: 'cylinder head', camshaft: 'camshafts', rotary_port_apex: 'port kit',
  apex_seals: 'apex seals', rotary_housing: 'rotor housings', rotary_shaft: 'eccentric shaft', injectors: 'injectors', ignition: 'ignition', clutch: 'clutch', flywheel: 'flywheel', transmission: 'gear set' };
const TURBO_SET = ['wastegate', 'blow_off_valve', 'boost_controller', ...TURBO_HARDWARE], BLOWER_SET = ['supercharger_kit', 'blower_pulley', 'crank_pulley', 'drive_ratio_gears'];
const PULLEYS = ['blower_pulley', 'crank_pulley'];

function architectureMods(ctx, next, fit) {
  return fit.moved.filter(m => m.e.bound && m.code !== CODES.DUPLICATE_PART).map(({ e }) => {
    const sub = e.part.subcategory, turbo = fit.state.has.turbo, from = e.engineFit.layout || 'Previous engine', to = next.engine.layout;
    // Exhaust sides swap names with the induction: a turbo engine has a manifold and downpipe where others have headers.
    const slot = !turbo && (sub === 'turbo_manifold' || sub === 'downpipe') ? 'header' : turbo && sub === 'header' ? 'turbo_manifold' : sub;
    const candidates = candidatesFor(ctx, next, fit, slot), sameLayout = from === to, tag = (layout, vt) => sameLayout && vt ? `${layout} ${String(vt).toUpperCase()}` : layout;
    const removed = `${tag(from, e.engineFit.valvetrain)} ${sub === 'turbo_manifold' && slot === 'header' ? 'turbo manifold/header' : NOUN[sub]} removed`, target = tag(to, next.engine.valvetrain);
    return { kind: 'architecture_replacement', severity: 'warn', slot: sub, replacementSlot: slot, removedPartId: e.id, removedPartName: e.part.name, fromLayout: from, toLayout: to,
      message: candidates.length ? `Needs ${target} ${NOUN[slot]} (${removed})` : `No ${target} ${NOUN[slot]} to fit here (${removed})`, candidates };
  });
}
function aspirationMods(ctx, next, fit) {
  const to = inductionOf(next.engine.aspiration), out = [];
  const lost = set => fit.moved.filter(m => m.e.part && set.includes(m.e.part.subcategory)).map(m => m.e.id);
  const add = (from, ids, message, slots, candidates) => out.push({ kind: 'aspiration_change', severity: 'warn', from, to, removedPartIds: ids, slots, message, candidates });
  const turbo = lost(TURBO_SET), blower = lost(BLOWER_SET);
  if (turbo.length && to === 'supercharged') {
    // CinderFitment hosts pulleys on supercharger kits only, so on a factory blower they are listed but marked as not fitting yet.
    const list = PULLEYS.flatMap(sub => { const ok = new Set(candidatesFor(ctx, next, fit, sub).map(c => c.id)); return slotParts(ctx, sub).map(p => ok.has(p.id) ? pick(p) : { ...pick(p), fitsNow: false, blockedBy: 'MISSING_HOST' }); });
    add('turbo', turbo, `${next.engine.name} is supercharged: turbo parts are in the garage, and boost now comes from blower and crank pulleys${list.some(c => c.blockedBy) ? '. Pulleys need a supercharger kit under the current fitment rules' : ''}`, [...PULLEYS], list);
  } else if (turbo.length && to === 'na') add('turbo', turbo, `${next.engine.name} has no turbo: turbo parts are in the garage. Headers suit this engine`, ['header'], candidatesFor(ctx, next, fit, 'header'));
  if (blower.length && to !== 'supercharged') {
    const slots = to === 'turbo' ? ['wastegate', 'boost_controller', 'blow_off_valve'] : ['header'];
    add('supercharged', blower, `${next.engine.name} is ${to === 'turbo' ? 'turbocharged' : 'naturally aspirated'}: supercharger parts are in the garage`, slots, slots.flatMap(s => candidatesFor(ctx, next, fit, s)));
  }
  return out;
}
/** Pump rating for the fuel and induction of the build. The catalog rates gasoline and E85. Other fuels use the gasoline column over their fuel_mult. */
function pumpSupport(pump, fuelKit, column) {
  const r = pump.stats.hp_rating;
  return fuelKit && /e85/.test(fuelKit.id) ? r.e85[column] : Math.floor(r.gasoline[column] / (fuelKit && fuelKit.stats.fuel_mult || 1));
}
/** swap_rules.required_support_if_hp_over_stock: radiator and pump checks apply only when the engine makes more than the car did. */
function supportMods(ctx, next, fit) {
  const { car, engine } = next, out = [], one = sub => (fit.active.find(e => e.part.subcategory === sub) || {}).part || null;
  const support = (kind, slot, required, now, message, candidates) => out.push({ kind, severity: 'warn', slot, required, current: now, message, candidates });
  if (engine.id != null && engine.hp > car.factory_hp) {
    const need = Math.ceil(engine.hp / 250), radiator = one('radiator'), tier = radiator ? radiator.tier : 0;
    if (tier < need) {
      const fits = candidatesFor(ctx, next, fit, 'radiator'), enough = fits.filter(p => p.tier >= need);
      support('cooling_support', 'radiator', { radiatorTier: need }, { radiatorTier: tier, radiatorId: radiator && radiator.id },
        `${engine.hp} hp calls for a tier ${need} radiator; this car has ${tier ? 'tier ' + tier : 'the factory one'}${enough.length ? '' : '. No radiator in the catalog reaches that tier'}`,
        enough.length ? enough : fits.slice(-1).map(p => ({ ...p, meetsRequirement: false })));
    }
    // Rounded first, so binary fractions cannot add a horsepower.
    const hp = Math.ceil(round(engine.hp * 1.15, 6)), pump = one('fuel_pump'), kit = one('fuel_type_kit'), h = fit.state.has, column = h.turbo ? 'turbo' : h.boost ? 'supercharged' : 'NA', now = pump ? pumpSupport(pump, kit, column) : 0;
    if (now < hp) support('fuel_support', 'fuel_pump', { hpSupport: hp }, { hpSupport: now, fuelPumpId: pump && pump.id, column, fuelKitId: kit && kit.id }, `Needs a fuel pump rated for ${hp} hp; this car has ${pump ? `one rated for ${now} hp` : 'the factory pump'}`,
      candidatesFor(ctx, next, fit, 'fuel_pump', p => pumpSupport(p, kit, column) >= hp).map(p => ({ ...p, hpSupport: pumpSupport(ctx.parts[p.id], kit, column) })));
  }
  const ecu = fit.state.ecu_tier;
  if (engine.ecuTier > ecu) support('ecu_support', 'ecu', { ecuTier: engine.ecuTier }, { ecuTier: ecu }, `Runs on the bundled harness; tuning it needs a tier ${engine.ecuTier} ECU, and this car has ${ecu ? 'tier ' + ecu : 'none fitted'}`,
    candidatesFor(ctx, next, fit, 'ecu', p => p.ecu_tier >= engine.ecuTier));
  return out;
}

function planEngineSwap(ctx, vehicle, nextEngineId, opts) {
  checkVehicle(vehicle);
  const id = nextEngineId ?? null, unit = opts.ownedEngineItem || null, car = ctx.cars[vehicle.identity.carId], diagnostics = [];
  const stop = (...d) => ({ quote: blocked(d, { oversizeSteps: 0, mountCategory: null, needsDrivelineConversion: false, bayFrom: car ? ctx.bays[car.id].stock_bay : null, bayTo: null }) });
  if (!car) return stop(issue('UNKNOWN_CAR', `Unknown car ${vehicle.identity.carId}`));
  const now = current(ctx, vehicle), engine = engineOf(ctx, car, id), R = rulesOf(ctx), bay = ctx.bays[car.id];
  if (!engine) return stop(issue('UNKNOWN_ENGINE', `Unknown engine ${String(id)}`));
  if (id != null) {
    if (car.trans_type === 'ev' || bay.stock_mount === 'ev_chassis') diagnostics.push(issue('EV_CHASSIS_LOCKED', 'Electric cars keep their factory drive units'));
    if (engine.layout === 'Electric' || engine.mount === 'ev_chassis') diagnostics.push(issue('EV_ENGINE_LOCKED', 'Electric drive units do not fit combustion cars'));
  }
  const problem = unitProblem(ENGINE_UNIT, unit, id, vehicle), same = id === now.engine.id;
  if (problem) diagnostics.push(problem);
  if (same && id != null && !unit) diagnostics.push(issue('ALREADY_INSTALLED', `${engine.name} is already in this car`));
  if (!isOk(diagnostics)) return stop(...diagnostics);

  const noChange = same && id == null, swap = id != null, steps = oversizeSteps(ctx, car, engine), category = mountCategory(bay.stock_mount, engine.mount), convert = isTransverse(bay.stock_mount) !== isTransverse(engine.mount);
  if (!has(R.mount_cost, category)) fail('CATALOG_INCOMPLETE', `swap_rules.mount_cost has no ${category}`);
  if (noChange) diagnostics.push(issue('NO_CHANGE', 'The factory engine is already in this car', 'soft'));
  const factory = 'Factory engine goes back in at no cost';
  const breakdown = [
    line('unit_price', 'Engine', swap && !unit ? engine.price : 0, !swap ? factory : unit ? 'Already owned' : engine.name),
    line('swap_labor', 'Installation labor', swap ? engine.labor : 0, swap ? 'Instant install' : factory),
    line('mount_kit', 'Mount kit', swap ? R.mount_cost[category] : 0, category === 'same' ? 'Fits the factory mount type' : `${bay.stock_mount} car, ${engine.mount} engine`),
    line('oversize_fab', 'Bay fabrication', steps * R.oversize_cost_per_step, steps ? `${steps} bay ${steps === 1 ? 'size' : 'sizes'} over, ${money(R.oversize_cost_per_step)} each` : 'Fits the bay'),
    line('harness', 'Wiring harness', swap ? R.harness_cost : 0, swap ? 'Running harness and ECU connection' : factory),
    line('driveline_conversion', 'Driveline conversion', convert ? R.drivetrain_conversion.cost : 0, convert ? 'Engine and car mount in different directions' : 'Not needed')
  ];
  const next = { ...now, engine, engineItem: installedItem(ENGINE_UNIT, unit, id) }, { fit, report } = compare(ctx, now, next, noChange);
  if (!noChange) diagnostics.push(...softWarnings(now, fit));
  const { mods } = torqueWarning(ctx, next, fit, finite(opts.peakTqLbft) ? opts.peakTqLbft : engine.torque);
  return { id, fit, now, quote: { ok: true, diagnostics, advertisedTotal: totalOf(breakdown), breakdown, installTimeSec: 0, noChange, engineId: id, engineName: engine.name, oversizeSteps: steps, mountCategory: category,
    needsDrivelineConversion: convert, bayFrom: bay.stock_bay, bayTo: engine.bay, ...report,
    supportingMods: noChange ? [] : [...architectureMods(ctx, next, fit), ...aspirationMods(ctx, next, fit), ...supportMods(ctx, next, fit), ...mods] } };
}

/** Price and consequences of an engine swap. nextEngineId null puts the factory engine back.
    opts: ownedEngineItem (no unit price), peakTqLbft (a CinderEngine result for the torque readout; the catalog rating is used without it). */
function quoteEngineSwap(catalog, vehicle, nextEngineId, opts = {}) { return planEngineSwap(prepareCatalog(catalog), vehicle, nextEngineId, opts || {}).quote; }

/** Returns new { ok, garage, vehicle, quote, receipt }. When refused, garage and vehicle are the ones passed in and receipt is null. */
function applyEngineSwap(catalog, garage, vehicle, nextEngineId, opts = {}) {
  const ctx = prepareCatalog(catalog), g = copyGarage(garage), o = opts || {};
  checkVehicle(vehicle);
  const claim = claimUnit(ENGINE_UNIT, g, vehicle, nextEngineId ?? null, o.ownedEngineItem);
  if (claim.error) return refused(garage, vehicle, blocked([claim.error]));
  const plan = planEngineSwap(ctx, vehicle, nextEngineId, { ...o, ownedEngineItem: claim.unit });
  if (!plan.quote.ok) return refused(garage, vehicle, plan.quote);
  const old = plan.now.engine, own = { name: old.name, layout: old.layout, factoryHp: old.hp };
  return commit(ENGINE_UNIT, g, vehicle, plan, claim, old.id == null
    ? { engineId: null, originCarId: vehicle.identity.carId, ...own, oemBound: true, originInstanceId: vehicle.identity.instanceId, sellPrice: 0 }
    : { engineId: old.id, ...own, oemBound: false, engineItem: clone(plan.now.engineItem), sellPrice: round(old.price * SELL_BACK_PCT) });
}

/** Sells a pulled swap engine for 70% of its catalog price. Factory engines stay with their car. */
function sellOwnedEngine(garage, ownedId, catalog) {
  const ctx = prepareCatalog(catalog), g = copyGarage(garage), index = g.ownedEngines.findIndex(o => o.ownedId === ownedId), unit = g.ownedEngines[index];
  const no = (code, message) => ({ ok: false, code, diagnostics: [issue(code, message)], garage, proceeds: 0, sold: null });
  if (index < 0) return no('NOT_FOUND', 'This engine is not in the garage');
  if (unit.oemBound) return no('OEM_ENGINE_BOUND', 'A factory engine stays with its car and cannot be sold');
  const e = ctx.engines[unit.engineId];
  if (!e) return no('NOT_FOUND', `Unknown engine ${String(unit.engineId)}`);
  g.ownedEngines.splice(index, 1);
  return { ok: true, diagnostics: [], garage: g, proceeds: round(e.price * SELL_BACK_PCT), sold: unit };
}

// ---------- 03-03 transmission swaps ----------
function drivelineMods(ctx, now, next, fit) {
  const family = next.box.family;
  return fit.moved.filter(m => m.e.part && ['clutch', 'flywheel', 'transmission'].includes(m.e.part.subcategory)).map(({ e, reason }) => {
    const sub = e.part.subcategory, candidates = candidatesFor(ctx, next, fit, sub), noun = sub === 'clutch' && family === 'auto' ? 'torque converter' : sub === 'transmission' && family === 'auto' ? 'transbrake' : NOUN[sub];
    return { kind: 'driveline_replacement', severity: 'warn', slot: sub, removedPartId: e.id, removedPartName: e.part.name, fromFamily: now.box.family, toFamily: family,
      message: candidates.length ? `${reason}. ${next.box.name} takes a ${noun} instead` : `${reason}. No replacement needed`, candidates };
  });
}
function planTransSwap(ctx, vehicle, nextTransId, opts) {
  checkVehicle(vehicle);
  const id = nextTransId ?? null, unit = opts.ownedTransItem || null, car = ctx.cars[vehicle.identity.carId], diagnostics = [];
  const stop = (...d) => ({ quote: blocked(d, { transmissionId: id, transFamily: null, stockFamily: car ? familyOf(car.trans_type) : null, dragOnly: false, tags: [], torque: null, transbrakeAllowed: false }) });
  if (!car) return stop(issue('UNKNOWN_CAR', `Unknown car ${vehicle.identity.carId}`));
  const now = current(ctx, vehicle), box = gearboxOf(ctx, car, id), stock = familyOf(car.trans_type), swap = id != null;
  if (!box) return stop(issue('UNKNOWN_TRANSMISSION', `Unknown transmission ${String(id)}`));
  if (swap && stock === 'ev') diagnostics.push(issue('EV_FIXED_GEAR', 'Electric cars have one fixed gear and take no gearbox'));
  const problem = unitProblem(TRANS_UNIT, unit, id, vehicle), same = id === now.box.id;
  if (problem) diagnostics.push(problem);
  if (same && swap && !unit) diagnostics.push(issue('ALREADY_INSTALLED', `${box.name} is already in this car`));
  if (!isOk(diagnostics)) return stop(...diagnostics);

  const noChange = same && !swap, pro = PRO_DRAG_TRANS_IDS.includes(id), cross = box.family !== stock, transverse = swap && isTransverse(ctx.bays[car.id].stock_mount), factory = 'Factory gearbox goes back in at no cost';
  if (noChange) diagnostics.push(issue('NO_CHANGE', 'The factory gearbox is already in this car', 'soft'));
  if (box.dragOnly) diagnostics.push(issue('DRAG_ONLY', `${box.name} is built for the strip. It can still be used anywhere`, 'soft'));
  const breakdown = [
    line('unit_price', 'Gearbox', swap && !unit ? box.price : 0, !swap ? factory : unit ? 'Already owned' : box.name),
    line('adapter', 'Adapter kit', !swap ? 0 : pro ? ADAPTER_FEES.proDrag : cross ? ADAPTER_FEES.crossFamily : ADAPTER_FEES.sameFamily,
      !swap ? factory : pro ? 'Race gearbox bellhousing and mounts' : cross ? `${stock} car, ${box.family} gearbox` : 'Same gearbox type as the factory'),
    line('transverse_adapter', 'Transverse adapter', transverse ? ADAPTER_FEES.transverse : 0, transverse ? 'This car mounts its engine sideways' : 'Not needed')
  ];
  const next = { ...now, box, transItem: installedItem(TRANS_UNIT, unit, id) }, { fit, report } = compare(ctx, now, next, noChange);
  if (!noChange) diagnostics.push(...softWarnings(now, fit));
  const { torque, mods } = torqueWarning(ctx, next, fit, finite(opts.peakTqLbft) ? opts.peakTqLbft : now.engine.torque);
  return { id, fit, now, quote: { ok: true, diagnostics, advertisedTotal: totalOf(breakdown), breakdown, installTimeSec: 0, noChange, transmissionId: id, transName: box.name, transFamily: box.family, stockFamily: stock,
    dragOnly: box.dragOnly, tags: box.dragOnly ? ['drag_only'] : [], torque, transbrakeAllowed: canFitTransbrake(box.family), ...report, supportingMods: noChange ? [] : [...drivelineMods(ctx, now, next, fit), ...mods] } };
}

/** Price and consequences of a gearbox swap. nextTransId null puts the factory gearbox back. opts: ownedTransItem, peakTqLbft. */
function quoteTransmissionSwap(catalog, vehicle, nextTransId, opts = {}) { return planTransSwap(prepareCatalog(catalog), vehicle, nextTransId, opts || {}).quote; }

/** Same contract as applyEngineSwap. */
function applyTransmissionSwap(catalog, garage, vehicle, nextTransId, opts = {}) {
  const ctx = prepareCatalog(catalog), g = copyGarage(garage), o = opts || {};
  checkVehicle(vehicle);
  const claim = claimUnit(TRANS_UNIT, g, vehicle, nextTransId ?? null, o.ownedTransItem);
  if (claim.error) return refused(garage, vehicle, blocked([claim.error]));
  const plan = planTransSwap(ctx, vehicle, nextTransId, { ...o, ownedTransItem: claim.unit });
  if (!plan.quote.ok) return refused(garage, vehicle, plan.quote);
  const old = plan.now.box, own = { name: old.name, type: old.type, family: old.family };
  return commit(TRANS_UNIT, g, vehicle, plan, claim, old.id == null
    ? { transmissionId: null, originCarId: vehicle.identity.carId, ...own, oemBound: true, originInstanceId: vehicle.identity.instanceId }
    : { transmissionId: old.id, ...own, oemBound: false, transItem: clone(plan.now.transItem) });
}

/** Gearbox data for the race simulation. gearRatios and shiftTimeMs are null on a factory gearbox: keep the simulation's own factory values. */
function toRaceOverrides(catalog, vehicle) {
  const ctx = prepareCatalog(catalog), now = current(ctx, vehicle), { active } = settle(ctx, now.car, now.engine, now.box, now.entries), box = workingGearbox(ctx, now.box, active);
  const part = box.source === 'part' ? active.find(e => e.part.subcategory === 'transmission') : null, weight = byModifier(box.weightLb, now.transItem) + (part ? byModifier(part.part.weight_lb || 0, part) : 0);
  return { transmissionId: box.id, transName: box.name, transType: box.type, transFamily: box.family, gears: box.gears, gearRatios: box.ratios, shiftTimeMs: box.shiftMs, torqueCapacityLbft: box.capacity,
    weightLb: round(weight, 1), transWeightDeltaLb: round(weight - STOCK_TRANS_WEIGHT_LB[now.car.trans_type], 1), clutchlessUpshift: box.clutchless, dragOnly: box.dragOnly, transbrakeAllowed: canFitTransbrake(box.family) };
}

// ---------- 03-05 identity and provenance ----------
const VIN_CHARS = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ';          // no I, O or Q, as on real plates
const DEFAULT_FINISH = freeze({ id: 'factory', label: 'Factory finish' });
const paintKey = p => typeof p === 'string' ? p : p && p.id != null ? p.id : JSON.stringify(p);
const samePaint = (a, b) => paintKey(a) === paintKey(b);
const checkPaint = p => (typeof p === 'string' && p) || (p && typeof p === 'object') ? clone(p) : fail('INVALID_PAINT', 'A paint is a name or an object with an id');
const checkOwner = o => (typeof o === 'string' && o.trim()) || (o && typeof o === 'object') ? clone(o) : fail('INVALID_OWNER', 'An owner is a name or an object');

function editionOf(e) {
  if (e == null) return null;
  const id = e.id ?? e.editionId, serialNumber = e.serialNumber ?? e.serial, cap = e.cap;
  if (typeof id !== 'string' || !id) fail('INVALID_EDITION', 'An edition needs an id');
  if (!Number.isSafeInteger(cap) || !Number.isSafeInteger(serialNumber) || serialNumber < 1 || serialNumber > cap) fail('INVALID_EDITION', 'An edition needs a serial number from 1 to its cap');
  return { id, label: e.label ?? e.name ?? id, serialNumber, cap, serialTag: `#${String(serialNumber).padStart(3, '0')}/${cap}` };
}
const newBuild = () => ({ engineId: null, engineItem: null, transmissionId: null, transItem: null, parts: [], tune: {} });
const newTelemetry = () => ({ odometerMiles: 0, dynoPulls: 0, stripPasses: 0, records: { bestEt: null, bestTrapMph: null, bestSixtyFt: null, peakHp: null, peakTqLbft: null } });

/** opts: { seed, instanceId, vin, edition, originalFinish, paint, owner, createdAt, origin, visibility, note }. Dates come from the caller; there is no clock here.
    Without an explicit instanceId, two cars with the same model, seed, owner and edition get the same id, so pass a unique seed such as a garage counter. */
function createVehicleInstance(catalog, carId, opts = {}) {
  const ctx = prepareCatalog(catalog), o = opts || {};
  if (typeof carId !== 'string' || !ctx.cars[carId]) fail('UNKNOWN_CAR', `Unknown car ${String(carId)}`);
  const edition = editionOf(o.edition), owner = o.owner ?? o.originalOwner ?? null, originalOwner = owner == null ? null : checkOwner(owner), originalFinish = checkPaint(o.originalFinish ?? o.paint ?? DEFAULT_FINISH);
  const rnd = mulberry32(hash([carId, o.seed ?? '', JSON.stringify(originalOwner), edition ? edition.id + edition.serialTag : ''].join('|'))), drawnId = 'veh-' + draw(rnd, '0123456789abcdef', 12), drawnVin = 'CND' + draw(rnd, VIN_CHARS, 14);
  const createdAt = o.createdAt ?? null, paint = checkPaint(o.paint ?? originalFinish);
  return {
    identity: freeze({ instanceId: o.instanceId ?? drawnId, carId, vin: o.vin ?? drawnVin, edition, originalFinish, createdAt, origin: o.origin ?? 'dealer' }),
    visual: { paint, isOriginalPaint: samePaint(paint, originalFinish) }, build: newBuild(), telemetry: newTelemetry(),
    provenance: { visibility: o.visibility ?? 'public', originalOwner, currentOwner: clone(originalOwner), transferCount: 0, history: [{ kind: 'minted', owner: clone(originalOwner), at: createdAt, note: o.note ?? null }] }
  };
}

/** opts: { at, note }. With a date or a note the repaint is also added to the history. */
function repaintVehicle(vehicle, nextPaint, opts = {}) {
  const v = copyVehicle(vehicle), o = opts || {}, paint = checkPaint(nextPaint);
  v.visual = { ...v.visual, paint, isOriginalPaint: samePaint(paint, v.identity.originalFinish) };
  if (v.provenance && (o.at != null || o.note != null)) v.provenance.history.push({ kind: 'repaint', paint: clone(paint), at: o.at ?? null, note: o.note ?? null });
  return v;
}
const restoreOriginalFinish = (vehicle, opts = {}) => { checkVehicle(vehicle); return repaintVehicle(vehicle, vehicle.identity.originalFinish, opts); };

const withPrefix = (item, name) => item && item.modifier && item.modifier.label ? `${item.modifier.label} ${name}` : name;
const QUARTER_FT = 1320;
/** metrics: { kind: 'strip' | 'dyno' | 'drive', miles, distanceFt, et, trapMph, sixtyFt, peakHp, peakTqLbft }. Without kind, a time makes it a strip pass and a peak a dyno pull.
    ET and trap records count quarter miles only. Every record keeps the engine, gearbox and weight that set it. A tie keeps the older record. opts: { at }. */
function recordRun(vehicle, metrics, catalog, opts = {}) {
  const ctx = prepareCatalog(catalog), now = current(ctx, vehicle), v = copyVehicle(vehicle), m = metrics || {}, good = x => finite(x) && x > 0;
  const kind = m.kind || (good(m.et) || good(m.trapMph) || good(m.sixtyFt) ? 'strip' : good(m.peakHp) || good(m.peakTqLbft) ? 'dyno' : 'drive');
  if (!['strip', 'dyno', 'drive'].includes(kind)) throw new TypeError('Unknown run kind ' + String(kind));
  const feet = good(m.distanceFt) ? m.distanceFt : QUARTER_FT, miles = good(m.miles) ? m.miles : kind === 'strip' ? feet / 5280 : 0, blank = newTelemetry(), t = v.telemetry = { ...blank, ...v.telemetry };
  t.records = { ...blank.records, ...t.records };
  t.odometerMiles = round(t.odometerMiles + miles, 3);
  if (kind === 'strip') t.stripPasses++;
  if (kind === 'dyno') t.dynoPulls++;
  const snapshot = { engineId: now.engine.id, engineName: withPrefix(now.engineItem, now.engine.name), transmissionId: now.box.id, transName: withPrefix(now.transItem, now.box.name),
    weightLb: computeChassisSpecs(ctx, vehicle).weight.totalWeightLb, recordedAt: (opts && opts.at) ?? m.at ?? null };
  const keep = (key, value, better) => { if (good(value) && (!t.records[key] || better(value, t.records[key].value))) t.records[key] = { value, snapshot: { ...snapshot } }; };
  const lower = (a, b) => a < b, higher = (a, b) => a > b;
  if (feet === QUARTER_FT) { keep('bestEt', m.et, lower); keep('bestTrapMph', m.trapMph, higher); }
  keep('bestSixtyFt', m.sixtyFt, lower); keep('peakHp', m.peakHp, higher); keep('peakTqLbft', m.peakTqLbft, higher);
  return v;
}

/** opts: { at, note }. History entries are only ever added. */
function transferVehicle(vehicle, nextOwner, opts = {}) {
  const v = copyVehicle(vehicle), o = opts || {}, to = checkOwner(nextOwner), p = v.provenance = { visibility: 'public', originalOwner: null, currentOwner: null, transferCount: 0, history: [], ...v.provenance };
  if (JSON.stringify(to) === JSON.stringify(p.currentOwner)) fail('INVALID_OWNER', 'This owner already has the car');
  p.history.push({ kind: 'transfer', from: p.currentOwner, to: clone(to), at: o.at ?? null, note: o.note ?? null });
  p.currentOwner = to; p.transferCount++;
  return v;
}

/** What other players may see. Names are the fictional game names. A car that is not public shows no owners and no VIN. The instance id is never included. */
function publicProvenanceCard(vehicle, catalog) {
  const ctx = prepareCatalog(catalog), { car, engine, box, engineItem, transItem } = current(ctx, vehicle), id = vehicle.identity, p = vehicle.provenance || {}, visibility = p.visibility || 'public', open = visibility === 'public';
  return { visibility, carId: id.carId, carName: car.game_name, vin: open ? id.vin : null, serialTag: id.edition ? id.edition.serialTag : null, edition: clone(id.edition), originalOwner: open ? clone(p.originalOwner ?? null) : null,
    currentOwner: open ? clone(p.currentOwner ?? null) : null, transferCount: p.transferCount || 0, isOriginalPaint: samePaint(vehicle.visual && vehicle.visual.paint, id.originalFinish),
    records: clone({ ...newTelemetry().records, ...(vehicle.telemetry && vehicle.telemetry.records) }), currentBuildLabel: `${withPrefix(engineItem, engine.name)} · ${withPrefix(transItem, box.name)}` };
}

const serializeVehicle = vehicle => { checkVehicle(vehicle); return JSON.stringify(vehicle); };
/** Accepts the JSON text or the parsed object. Fields missing from an old save get their defaults. */
function hydrateVehicle(json) {
  let raw = json;
  if (typeof json === 'string') try { raw = JSON.parse(json); } catch (e) { fail('INVALID_VEHICLE', 'The saved vehicle is not valid JSON'); }
  const v = copyVehicle(raw), t = newTelemetry(), finish = v.identity.originalFinish;
  v.build = { ...newBuild(), ...v.build };
  v.telemetry = { ...t, ...v.telemetry, records: { ...t.records, ...(v.telemetry && v.telemetry.records) } };
  v.visual = { paint: clone(finish ?? null), isOriginalPaint: true, ...v.visual };
  v.provenance = { visibility: 'public', originalOwner: null, currentOwner: null, transferCount: 0, history: [], ...v.provenance };
  return v;
}

return { CODES, VehicleError, TRANS_FAMILY, ENGINE_BOUND_SUBCATEGORIES, AERO_DEFAULTS, STOCK_TRANS_WEIGHT_LB, STOCK_TRANS_TORQUE_FACTOR, TRANS_BIAS_COEF, PRO_DRAG_TRANS_IDS, ADAPTER_FEES, SELL_BACK_PCT, SUSPENSION_MIRROR: MIRROR,
  prepareCatalog, normalizeParts, architectureMismatch, mountCategory, canFitTransbrake, quoteEngineSwap, applyEngineSwap, sellOwnedEngine, quoteTransmissionSwap, applyTransmissionSwap, torqueDiagnostic, toRaceOverrides,
  computeChassisSpecs, toSuspensionChassisInfo, createVehicleInstance, repaintVehicle, restoreOriginalFinish, recordRun, transferVehicle, publicProvenanceCard, serializeVehicle, hydrateVehicle, mulberry32 };
});
