/* CINDER fitment and build contract. Standalone, for review: nothing in game/, engine/ or research/ uses it yet.
   Decides which parts fit, which do nothing, and what an engine swap changes. No physics, power or economy.
   Pure data in, plain objects out: no DOM, no file reads, inputs are never mutated.

   build       { car, engine: id | null (stock), parts: [id], ...anything else is carried through }
   diagnostic  { code, part_id, slot, severity: 'hard' | 'soft', reason }
   hard        the build is not valid as submitted. A part named by a hard diagnostic is left out of the result.
   soft        information. The part stays installed. If it is also in `unused` it adds no weight and enables nothing. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CinderFitment = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const CODES = Object.freeze(Object.fromEntries([
  // the build itself
  'INVALID_BUILD', 'UNKNOWN_CAR', 'UNKNOWN_ENGINE', 'UNKNOWN_PART', 'AMBIGUOUS_ALIAS', 'DUPLICATE_PART', 'DUPLICATE_SLOT', 'ELECTRIC_NOT_ALLOWED',
  // hard: the part does not fit
  'WRONG_ENGINE', 'WRONG_CHASSIS', 'WRONG_FUEL', 'WRONG_LAYOUT', 'WRONG_VALVETRAIN', 'WRONG_DISPLACEMENT', 'WRONG_ASPIRATION',
  'WRONG_DRIVETRAIN', 'WRONG_TRANS', 'FACTORY_ITB', 'TURBO_CONFLICT', 'MISSING_HOST',
  // soft: part is unused
  'NO_EFFECT', 'FACTORY_EQUIVALENT',
  // soft: warning only
  'NA_PART_ON_BOOSTED', 'NO_GEARBOX', 'DRIVELINE_CONVERSION',
  // soft by default, hard with enforceEcuTier / enforceValvetrain
  'ECU_TIER_TOO_LOW', 'VALVETRAIN_MISMATCH',
  // soft: an enforce option was asked for, but no part in the catalog carries the field it reads
  'MISSING_RULE_METADATA'
].map(c => [c, c])));

const dict = () => Object.create(null);            // no prototype, so ids such as "constructor" are never found by accident
const round = x => Math.round(x * 1000) / 1000;
const diag = (code, part, reason, severity = 'hard', extra) =>
  ({ code, part_id: part ? part.id : null, slot: part ? part.slot_key ?? null : null, severity, reason, ...extra });

class FitmentError extends Error {
  constructor(diagnostic) { super(diagnostic.reason); this.name = 'FitmentError'; this.code = diagnostic.code; this.diagnostic = diagnostic; }
}

// ---------- slots ----------
const INDUCTION = ['single_turbo', 'multi_turbo', 'supercharger_kit'];
/** One canonical key per physical slot. Works on raw catalog parts and on normalized ones. */
function slotKey(part) {
  if (INDUCTION.includes(part.subcategory)) return 'induction';
  if (part.subcategory === 'weight_reduction') return 'weight_reduction:' + (part.slot || 'unspecified');
  return part.subcategory;
}

// ---------- factory baseline ----------
// A factory part belongs to the engine or to the chassis. An engine swap brings a new engine side and keeps the chassis side.
// `margin` follows car_database.factory_baseline: exhaust parts only match the factory from two tiers up.
const FACTORY_SIDE = {
  air_intake: ['engine', 0], air_filter: ['engine', 0], throttle_body: ['engine', 0], intake_manifold: ['engine', 0], ignition: ['engine', 0],
  header: ['engine', 2], downpipe: ['engine', 2],
  exhaust_system: ['chassis', 2], muffler: ['chassis', 2], catalytic: ['chassis', 2], suspension: ['chassis', 0]
};
const FACTORY_GRIP = [1, 1, 1.03, 1.07, 1.12];
const DRIVELINE = ['clutch', 'flywheel', 'final_drive', 'differential', 'axles_driveshaft'];

// ---------- inferred capabilities ----------
/* The catalog leaves some facts out or states them only as lists of car ids. Every one filled in here is listed below and
   repeated in catalog.inferred. An explicit fuel, itb_factory or factory_tier field on a car or engine always wins.

   Cars
   - fuel            Electric layout is electric, engine group "diesel" is diesel, anything else is gasoline. Cars carry no fuel field.
   - itb_factory     true for cars in fit.not_cars of any throttle body. That list is the only place the catalog records it.
   Swap engines
   - itb_factory     true when the engine is the one an ITB car came with (see sameEngine). Today that is RB26 only.
   - factory_tier    0. A crate engine brings no factory intake, header or ignition worth protecting, and the
                     chassis tier describes the engine that was taken out.
   - trans type      an electric engine drives through a fixed gear, so the build's transmission type becomes "ev".
   Parts: the two tables below. */

// fit.cars mixes two meanings. These lists name an ENGINE type: every factory twin-turbo engine of a region.
// They follow the engine into any chassis. All other fit.cars lists name a CHASSIS feature.
const TWIN = g => 'factory_twin_turbo:' + g;
const ENGINE_BOUND = {
  intake_jdm_twin_intake: [TWIN('jdm_turbo')],
  intake_eu_twin_intake: [TWIN('eu_turbo')],                         // N54 swap by name; W16 by the same rule
  intake_carbon_twin_intake: [TWIN('jdm_turbo'), TWIN('eu_turbo')]
};
// Readable names for the chassis features. Unlisted parts get "fits:<part id>".
const CHASSIS_TAG = { intake_carbon_ram_air_box: 'ram_air_nose', intercooler_top_mount_intercooler: 'top_mount_intercooler_bay' };

const isCentrifugal = p => String(p.charger_type || '').startsWith('centrifugal');
const PART_INFERENCES = [
  { field: 'fuel', why: 'Diesel engines have no throttle, so there is no surge for a blow-off valve to vent',
    basis: 'Throttle bodies already exclude diesel with "No throttle body on this engine"',
    when: p => p.subcategory === 'blow_off_valve', apply: r => drop(r.fuel, 'diesel') },
  { field: 'fuel', why: 'Diesel engines have no throttle, so individual throttle bodies do not fit',
    basis: 'Same throttle rule. The kit sits in intake_manifold and only excludes ev',
    when: p => p.id === 'intake_individual_throttle_bodies_kit', apply: r => drop(r.fuel, 'diesel') },
  { field: 'needs', why: 'A centrifugal supercharger also vents through a blow-off valve',
    basis: 'needs.any_of lists turbo only',
    when: p => p.subcategory === 'blow_off_valve', apply: (r, n) => { if (n && !n.any_of.includes('centrifugal')) n.any_of.push('centrifugal'); } },
  { field: 'displacement_range_l', why: 'Centrifugal kits fit rotaries whatever their displacement',
    basis: 'Roots and twin-screw kits exclude rotary, centrifugal kits leave it out on purpose, yet the 1.4 L piston minimum blocks every 1.3 L rotary',
    when: p => p.subcategory === 'supercharger_kit' && isCentrifugal(p), apply: r => { r.displacement_exempt_valvetrain = ['rotary']; } }
];
function drop(list, value) { const i = list.indexOf(value); if (i >= 0) list.splice(i, 1); }

// Optional rules and the raw part field each one reads. Projections such as sim_lab/data.json can leave these fields out.
const RULE_FIELDS = { enforceEcuTier: 'requires_ecu_tier', enforceValvetrain: 'valvetrain_req' };

// ---------- normalizing ----------
const FUELS = ['gasoline', 'diesel', 'electric'];
const isTurbo = aspiration => /turbo/i.test(aspiration || '');

/** I4, V12, W16, Flat-6: the number. Rotary (n-rotor): rotors. Electric: 0. Unknown: null. */
function cylindersOf(layout) {
  if (layout === 'Electric') return 0;
  const m = /^(?:I|V|W|Flat-)(\d+)$/.exec(layout || '') || /^Rotary \((\d+)-rotor\)$/.exec(layout || '');
  return m ? Number(m[1]) : null;
}
/** Cars say "rotary" and "electric", swap engines say "n/a" for both. */
function valvetrainOf(value, layout) {
  if (String(layout).startsWith('Rotary')) return 'rotary';
  if (layout === 'Electric') return 'electric';
  const v = String(value || '').toLowerCase();
  return v && v !== 'n/a' ? v : null;
}
/** True when a swap engine is the one this car came with: same layout and size, and the car's engine code starts with the swap's name. */
function sameEngine(swap, car) {
  return swap.layout === car.engine_layout && Math.abs((swap.displacement_l || 0) - car.displacement_l) < .05 &&
    String(car.engine_code).toUpperCase().startsWith(String(swap.game_name).toUpperCase());
}

function normalizeEngine(e) {
  const tags = e.group ? [e.group] : [];
  if (e.aspiration === 'Twin turbo') tags.push(TWIN(e.group));
  const cylinders = cylindersOf(e.layout) ?? e.cylinders ?? null;
  return {
    id: e.id, source: e.source, name: e.name, layout: e.layout, cylinders, displacement_l: e.displacement_l || 0,
    aspiration: e.aspiration, turbo: isTurbo(e.aspiration), boosted: isTurbo(e.aspiration) || e.aspiration === 'Supercharged',
    fuel: e.fuel || (e.layout === 'Electric' ? 'electric' : e.group === 'diesel' ? 'diesel' : 'gasoline'),
    valvetrain: valvetrainOf(e.valvetrain, e.layout), itb_factory: e.itb_factory, factory_tier: e.factory_tier || 0,
    engine_group: e.group || null, engine_tags: tags, weight_lb: e.weight_lb ?? null,
    native_mount: e.mount || null, ecu_tier_required: e.ecu_tier_required ?? null
  };
}

function normalizePart(p, inferred) {
  const c = p.compat || {}, f = p.fit || {}, blockedTags = [...(f.not_groups || [])], fuel = [...FUELS];
  const blockedLayouts = [...(c.excludes_layouts || [])];
  // Diesel and electric are fuels, not engine families, so they become a fuel rule.
  if (blockedTags.includes('diesel')) { drop(fuel, 'diesel'); drop(blockedTags, 'diesel'); }
  if (blockedTags.includes('ev') || blockedLayouts.includes('Electric')) { drop(fuel, 'electric'); drop(blockedTags, 'ev'); drop(blockedLayouts, 'Electric'); }
  let aspiration = c.aspiration == null || c.aspiration === 'any' ? null : [].concat(c.aspiration);
  const naOnly = !!aspiration && aspiration.length === 1 && aspiration[0] === 'NA';
  const acceptsBoost = !!aspiration && aspiration.includes('Turbo');       // "Turbo" means any boosted engine, factory or kit
  if (aspiration) {
    aspiration = aspiration.filter(a => a !== 'Turbo');
    if (aspiration.includes('Twin turbo') && !aspiration.includes('Sequential twin turbo')) aspiration.push('Sequential twin turbo');
  }
  const bound = ENGINE_BOUND[p.id], throttle = p.subcategory === 'throttle_body';
  const requires = {
    fuel, valvetrain: f.valvetrain ? [].concat(f.valvetrain) : null, itb_factory: throttle && f.not_cars ? false : null,
    engine_tags: f.groups || bound ? [...(f.groups || []), ...(bound || [])] : null, engine_tags_blocked: blockedTags,
    chassis_tags: f.cars && !bound ? [CHASSIS_TAG[p.id] || 'fits:' + p.id] : null,
    chassis_blocked: !throttle && f.not_cars ? [...f.not_cars] : [],
    layouts: [f.layouts, c.layouts === 'any' ? null : c.layouts].filter(Boolean).map(l => [...l]), layouts_blocked: blockedLayouts,
    displacement_range_l: c.displacement_l ? [...c.displacement_l] : null, displacement_exempt_valvetrain: [],
    aspiration_allowed: aspiration, aspiration_accepts_boost_kit: acceptsBoost, na_preferred: naOnly,
    turbo_blocked: !!f.not_turbo, turbo_ok_tags: [...(f.turbo_ok_groups || [])],
    drivetrain: f.drivetrain ? [...f.drivetrain] : null, trans: f.trans ? [...f.trans] : null,
    ecu_tier: p.requires_ecu_tier || 0, valvetrain_req: p.valvetrain_req ? [].concat(p.valvetrain_req) : null
  };
  const needs = p.needs ? { any_of: [...p.needs.any_of], hard: !!p.needs.hard, why: p.needs.why } : null;
  const out = {
    id: p.id, name: p.name, category: p.category, subcategory: p.subcategory, slot: p.slot || null, slot_key: slotKey(p), tier: p.tier,
    type_label: p.type_label || p.subcategory, weight_lb: p.weight_lb || 0, requires, needs,
    reasons: { allow: f.why, block: f.why_not || (f.not_groups ? f.why : null), cars: f.why_cars || f.why, turbo: f.why_turbo || f.why, diesel: null },
    ecu_tier: p.ecu_tier || 0, sets_trans: p.sets_trans || null, grip_mult: (p.stats && p.stats.grip_mult) ?? 1,
    // what the part lets other parts rely on, while it is active
    provides: INDUCTION.includes(p.subcategory)
      ? p.subcategory === 'supercharger_kit' ? ['supercharger', 'boost', ...(isCentrifugal(p) ? ['centrifugal'] : ['pd_blower'])] : ['turbo', 'boost']
      : p.subcategory === 'nitrous_system' ? ['nitrous'] : []
  };
  for (const rule of PART_INFERENCES) if (rule.when(p)) {
    rule.apply(requires, needs);
    if (rule.field === 'fuel') out.reasons.diesel = rule.why;
    inferred.push({ kind: 'part', id: p.id, field: rule.field, reason: rule.why, basis: rule.basis });
  }
  return out;
}

/** data: { cars, engines, parts, engine_groups, bay | car_bay_map, factory_baseline? }, the shape SIMDATA already has.
    Returns { cars, engines, parts, names, inferred, issues, missing_fields }. `issues` lists catalog problems; nothing is dropped silently.
    missing_fields: the RULE_FIELDS no part carries, so the option that reads them cannot check anything. */
function normalizeCatalog(data) {
  const issues = [], inferred = [], cars = dict(), engines = dict(), parts = dict(), bays = dict();
  const issue = (kind, id, reason) => issues.push({ kind, id, reason });
  const groups = data.engine_groups || { cars: {}, swaps: {} }, rawParts = data.parts || [], rawCars = data.cars || [];
  const add = (map, kind, row) => { if (row.id in map) issue(kind, row.id, 'Duplicate id, first entry kept'); else map[row.id] = row; };
  for (const b of data.bay || data.car_bay_map || []) bays[b.car_id] = b;
  const grip = (data.factory_baseline && data.factory_baseline.factory_grip) || FACTORY_GRIP;

  const itb = new Set(), chassisTags = dict();
  for (const p of rawParts) {
    const f = p.fit || {};
    if (p.subcategory === 'throttle_body') (f.not_cars || []).forEach(id => itb.add(id));
    if (f.cars && !ENGINE_BOUND[p.id]) for (const id of f.cars) (chassisTags[id] = chassisTags[id] || new Set()).add(CHASSIS_TAG[p.id] || 'fits:' + p.id);
    add(parts, 'part', normalizePart(p, inferred));
    if (p.subcategory === 'weight_reduction' && !p.slot) issue('part', p.id, 'weight_reduction part has no slot');
  }

  const check = (kind, e) => {
    if (!e.engine_group) issue(kind, e.id, 'No engine group');
    if (e.cylinders == null) issue(kind, e.id, 'Unknown engine layout ' + e.layout);
    if (!e.valvetrain) issue(kind, e.id, 'No valvetrain');
  };
  for (const c of rawCars) {
    const bay = bays[c.id], tier = c.factory_tier || 0;
    if (!bay) issue('car', c.id, 'No engine bay entry, so swapped weight is unknown');
    const engine = normalizeEngine({ id: null, source: 'car', name: c.engine_code, layout: c.engine_layout, displacement_l: c.displacement_l, aspiration: c.aspiration,
      fuel: c.fuel, valvetrain: c.valvetrain, itb_factory: c.itb_factory ?? itb.has(c.id), factory_tier: tier, group: groups.cars[c.id],
      weight_lb: bay && bay.est_stock_engine_weight_lb, mount: bay && bay.stock_mount });
    check('car', { ...engine, id: c.id });
    if (c.fuel == null) inferred.push({ kind: 'car', id: c.id, field: 'fuel', value: engine.fuel });
    if (c.itb_factory == null && engine.itb_factory) inferred.push({ kind: 'car', id: c.id, field: 'itb_factory', value: true });
    add(cars, 'car', { id: c.id, drivetrain: c.drivetrain, drivetrain_base: String(c.drivetrain).split('-')[0], trans_type: c.trans_type, factory_tier: tier,
      factory_grip: tier > 0 ? grip[tier] ?? 1 : null, curb_weight_lb: c.curb_weight_lb, stock_mount: engine.native_mount,
      chassis_tags: [...(chassisTags[c.id] || [])], engine });
  }
  for (const e of data.engines || []) {
    const donor = rawCars.some(c => (c.itb_factory ?? itb.has(c.id)) && sameEngine(e, c));
    const engine = normalizeEngine({ ...e, source: 'swap', name: e.game_name, itb_factory: e.itb_factory ?? donor, group: groups.swaps[e.id], mount: e.native_mount });
    check('engine', engine);
    if (e.cylinders && e.cylinders !== engine.cylinders) issue('engine', e.id, `cylinders ${e.cylinders} disagrees with layout ${e.layout}`);
    if (e.itb_factory == null && donor) inferred.push({ kind: 'engine', id: e.id, field: 'itb_factory', value: true });
    if (e.factory_tier == null) inferred.push({ kind: 'engine', id: e.id, field: 'factory_tier', value: 0 });
    add(engines, 'engine', engine);
  }
  for (const p of rawParts) for (const id of [...((p.fit || {}).cars || []), ...((p.fit || {}).not_cars || [])])
    if (!(id in cars)) issue('part', p.id, 'fit names unknown car ' + id);

  const missing_fields = Object.values(RULE_FIELDS).filter(f => !rawParts.some(p => p[f] != null));
  if (rawParts.length) for (const f of missing_fields) issue('catalog', f, `No part carries ${f}, so its optional check does nothing`);

  // Old saves only. validateBuild never looks at names.
  const names = [dict(), dict(), dict()];
  const name = (map, key, id) => { if (key) (map[key] = map[key] || []).includes(id) || map[key].push(id); };
  for (const p of rawParts) { name(names[0], p.name, p.id); (p.aliases || []).forEach(a => name(names[1], a, p.id)); name(names[2], p.old_name, p.id); }
  return { cars, engines, parts, names, inferred, issues, missing_fields };
}

/** Turns names from old saves into ids. Current name wins over alias, alias over old_name.
    Returns { ids, resolved: [{ from, to, via }], diagnostics }. Unresolved entries are reported and left out of ids. */
function resolveLegacyAliases(catalog, ids) {
  const out = { ids: [], resolved: [], diagnostics: [] };
  for (const from of ids) {
    if (typeof from === 'string' && from in catalog.parts) { out.ids.push(from); continue; }
    const level = typeof from === 'string' ? catalog.names.findIndex(m => from in m) : -1;
    const found = level < 0 ? [] : catalog.names[level][from];
    if (found.length === 1) { out.ids.push(found[0]); out.resolved.push({ from, to: found[0], via: ['name', 'alias', 'old_name'][level] }); }
    else out.diagnostics.push(found.length ? diag(CODES.AMBIGUOUS_ALIAS, { id: from }, `"${from}" could be ${found.join(' or ')}`) : unknownPart(from));
  }
  return out;
}
const unknownPart = id => diag(CODES.UNKNOWN_PART, { id: typeof id === 'string' ? id : String(id) }, `Unknown part ${String(id)}`);

// ---------- compatibility ----------
const has = (list, values) => values.some(v => list.includes(v));

/** First reason a part cannot go on this car and engine, or null. Ignores `needs`, which depend on other parts. */
function mismatch(part, env, opts) {
  const r = part.requires, e = env.engine, car = env.car, why = part.reasons;
  const no = (code, reason) => ({ code, reason });
  if (r.engine_tags || r.chassis_tags) {
    const byEngine = r.engine_tags && has(e.engine_tags, r.engine_tags);
    // A chassis kit still connects to the engine, so after a swap it needs the same kind of engine: same group and layout.
    const byChassis = r.chassis_tags && has(car.chassis_tags, r.chassis_tags) && env.sameKind;
    if (!byEngine && !byChassis) return no(r.chassis_tags && !r.engine_tags ? CODES.WRONG_CHASSIS : CODES.WRONG_ENGINE, why.allow);
  }
  if (!r.fuel.includes(e.fuel)) return no(CODES.WRONG_FUEL, (e.fuel === 'diesel' && why.diesel) || why.block || `Doesn't fit ${e.fuel} engines`);
  if (has(e.engine_tags, r.engine_tags_blocked)) return no(CODES.WRONG_ENGINE, why.block);
  if (r.itb_factory === false && e.itb_factory) return no(CODES.FACTORY_ITB, e.source === 'car' ? why.cars : 'This engine has individual throttle bodies from the factory; a single throttle body does not fit');
  if (r.chassis_blocked.includes(car.id) && env.sameKind) return no(CODES.WRONG_CHASSIS, why.cars);
  if (r.turbo_blocked && env.turbo && !has(e.engine_tags, r.turbo_ok_tags)) return no(CODES.TURBO_CONFLICT, why.turbo);
  if (r.layouts_blocked.includes(e.layout)) return no(CODES.WRONG_LAYOUT, `Doesn't fit ${e.layout} engines`);
  for (const l of r.layouts) if (!l.includes(e.layout)) return no(CODES.WRONG_LAYOUT, why.allow || `Made for ${l.join(' / ')} engines`);
  if (r.valvetrain && !r.valvetrain.includes(e.valvetrain)) return no(CODES.WRONG_VALVETRAIN, why.allow || `Made for ${r.valvetrain.join(' / ')} engines`);
  if (r.valvetrain_req && opts.enforceValvetrain && !r.valvetrain_req.includes(e.valvetrain)) return no(CODES.VALVETRAIN_MISMATCH, valvetrainReason(part, e));
  if (r.drivetrain && !r.drivetrain.includes(car.drivetrain_base)) return no(CODES.WRONG_DRIVETRAIN, why.allow);
  if (r.trans && !r.trans.includes(env.trans)) return no(CODES.WRONG_TRANS, why.allow);
  if (r.displacement_range_l && e.displacement_l && !r.displacement_exempt_valvetrain.includes(e.valvetrain)) {
    const [lo, hi] = r.displacement_range_l;
    if (e.displacement_l < lo || e.displacement_l > hi) return no(CODES.WRONG_DISPLACEMENT, `Made for ${lo}-${hi}L engines; this engine is ${e.displacement_l}L`);
  }
  if (r.aspiration_allowed && !r.na_preferred && !r.aspiration_allowed.includes(e.aspiration) && !(r.aspiration_accepts_boost_kit && env.boosted))
    return no(CODES.WRONG_ASPIRATION, r.aspiration_accepts_boost_kit ? `Needs a boosted engine (turbo or supercharger); this engine is ${e.aspiration}`
      : `Made for ${r.aspiration_allowed.join(' / ')} engines; this engine is ${e.aspiration}`);
  return null;
}
const valvetrainReason = (part, e) => `Made for ${part.requires.valvetrain_req.join(' / ')} valvetrains; this engine is ${e.valvetrain}`;

/** Why a fitting part does nothing because the factory part is as good, or null. */
function factoryEquivalent(part, env) {
  if (part.subcategory === 'tire') return env.car.factory_grip != null && part.grip_mult <= env.car.factory_grip ? 'No more grip than the factory tires on this car' : null;
  const [side, margin] = FACTORY_SIDE[part.subcategory] || [];
  if (!side) return null;
  const tier = side === 'engine' ? env.engine.factory_tier : env.car.factory_tier;
  return part.tier <= tier - margin ? `The factory ${part.type_label.toLowerCase()} on this ${side === 'engine' ? 'engine' : 'car'} is already as good (factory tier ${tier})` : null;
}

/** What `needs` can rely on: the engine's own induction plus whatever these parts bring. */
function providedBy(engine, parts) {
  const has = { turbo: engine.turbo, supercharger: false, centrifugal: false, pd_blower: false, boost: engine.boosted, nitrous: false };
  for (const p of parts) for (const k of p.provides) has[k] = true;
  return has;
}
const needMet = (p, has) => !p.needs || p.needs.any_of.some(k => has[k]);

/** Sorts one part per slot into active, unused and incompatible. The result does not depend on part order.
    1 transmission, 2 induction, 3 everything else against the settled gearbox and boost, 4 `needs` until nothing changes.
    If step 4 removes a part that steps 1-2 relied on, start over without it, so parts it had blocked get another look. */
function resolve(car, engine, parts, opts) {
  const lost = new Map();                          // gearbox or induction parts removed in step 4 of an earlier pass
  for (;;) {
    const bad = new Map(lost), unused = new Map(), live = p => !bad.has(p.id) && !unused.has(p.id);
    const env = { car, engine, trans: engine.fuel === 'electric' ? 'ev' : car.trans_type, turbo: engine.turbo, boosted: engine.boosted,
      sameKind: engine.source === 'car' || (!!engine.engine_group && engine.engine_group === car.engine.engine_group && engine.layout === car.engine.layout) };
    const test = p => { if (bad.has(p.id)) return; const m = mismatch(p, env, opts); if (m) bad.set(p.id, diag(m.code, p, m.reason)); };
    const gearbox = parts.filter(p => p.sets_trans), induction = parts.filter(p => p.slot_key === 'induction');
    gearbox.forEach(test);
    for (const p of gearbox) if (live(p)) env.trans = p.sets_trans;
    induction.forEach(test);
    for (const p of induction) if (live(p)) { env.boosted = true; if (p.provides.includes('turbo')) env.turbo = true; }
    for (const p of parts) if (!gearbox.includes(p) && !induction.includes(p)) test(p);
    const reliedOn = [...gearbox, ...induction].filter(live);

    let provided, ecuTier, changed = true;
    while (changed) {
      changed = false;
      const on = parts.filter(live);
      provided = providedBy(engine, on);
      ecuTier = Math.max(0, ...on.map(p => p.ecu_tier));
      for (const p of on) {
        const unmet = !needMet(p, provided), factory = factoryEquivalent(p, env);
        if (unmet && p.needs.hard) bad.set(p.id, diag(CODES.MISSING_HOST, p, p.needs.why));
        else if (opts.enforceEcuTier && p.requires.ecu_tier > ecuTier) bad.set(p.id, diag(CODES.ECU_TIER_TOO_LOW, p, ecuReason(p, ecuTier)));
        else if (unmet) unused.set(p.id, diag(CODES.NO_EFFECT, p, p.needs.why, 'soft'));
        else if (factory) unused.set(p.id, diag(CODES.FACTORY_EQUIVALENT, p, factory, 'soft'));
        else continue;
        changed = true;
      }
    }
    const providers = reliedOn.filter(p => !live(p));
    if (providers.length) { providers.forEach(p => lost.set(p.id, bad.get(p.id) || unused.get(p.id))); continue; }

    // A lost provider may only be unused, not incompatible.
    for (const [id, d] of [...bad]) if (d.severity === 'soft') { bad.delete(id); unused.set(id, d); }
    const warnings = [];
    for (const p of parts.filter(live)) {
      if (p.requires.na_preferred && env.boosted) warnings.push(diag(CODES.NA_PART_ON_BOOSTED, p, `${p.name} is an NA part on a boosted engine (little benefit)`, 'soft'));
      if (p.requires.ecu_tier > ecuTier) warnings.push(diag(CODES.ECU_TIER_TOO_LOW, p, ecuReason(p, ecuTier), 'soft'));
      if (p.requires.valvetrain_req && !p.requires.valvetrain_req.includes(engine.valvetrain)) warnings.push(diag(CODES.VALVETRAIN_MISMATCH, p, valvetrainReason(p, engine), 'soft'));
    }
    if (engine.fuel !== 'electric' && env.trans === 'ev') warnings.push(diag(CODES.NO_GEARBOX, null, 'This chassis has a fixed EV gear; a combustion engine needs a gearbox', 'soft'));
    return { bad, unused, warnings, env, provided, ecuTier };
  }
}
const ecuReason = (p, tier) => `Needs a tier ${p.requires.ecu_tier} ECU; ${tier ? 'this ECU is tier ' + tier : 'no aftermarket ECU is fitted'}`;

// ---------- public checks ----------
/** Car and engine descriptors for a build, or the diagnostics that say why there are none. */
function lookup(catalog, build) {
  if (!build || typeof build !== 'object' || !Array.isArray(build.parts)) return { diagnostics: [diag(CODES.INVALID_BUILD, null, 'A build needs a car id and a list of part ids')] };
  const car = typeof build.car === 'string' ? catalog.cars[build.car] : null, diagnostics = [];
  if (!car) diagnostics.push(diag(CODES.UNKNOWN_CAR, null, `Unknown car ${String(build.car)}`));
  const engine = build.engine == null ? car && car.engine : typeof build.engine === 'string' ? catalog.engines[build.engine] : null;
  if (build.engine != null && !engine) diagnostics.push(diag(CODES.UNKNOWN_ENGINE, null, `Unknown engine ${String(build.engine)}`));
  return { car, engine, diagnostics };
}

/** For combustion-only callers such as the race bench: a diagnostic when the chassis or the engine is electric, else null. */
function checkCombustion(catalog, build) {
  const { car, engine, diagnostics } = lookup(catalog, build);
  if (diagnostics.length) return diagnostics[0];
  const what = car.engine.fuel === 'electric' ? 'car' : engine.fuel === 'electric' ? 'engine' : null;
  return what && diag(CODES.ELECTRIC_NOT_ALLOWED, null, `This needs a combustion build; the ${what} is electric`);
}

/** One part per slot. In a contested slot the last listed part that works on this car wins, as if the parts had been fitted in
    order with swapPart; when none works the last listed stays, to report why. Gearbox and induction go first: the rest depends on them. */
function settleSlots(car, engine, listed, opts) {
  const bySlot = dict(), rank = k => k === 'transmission' ? 0 : k === 'induction' ? 1 : 2;
  for (const p of listed) (bySlot[p.slot_key] = bySlot[p.slot_key] || []).push(p);
  const contested = Object.keys(bySlot).filter(k => bySlot[k].length > 1).sort((a, b) => rank(a) - rank(b));
  const kept = listed.filter(p => bySlot[p.slot_key].length === 1), winners = dict();
  for (const k of contested) {
    const rivals = [...bySlot[k]].reverse();
    winners[k] = (car && engine && rivals.find(p => !resolve(car, engine, [...kept, p], opts).bad.has(p.id))) || rivals[0];
    kept.push(winners[k]);
  }
  return { parts: listed.filter(p => kept.includes(p)), losers: listed.filter(p => !kept.includes(p)).map(p => [p, winners[p.slot_key]]) };
}

/** Strict check by id. Never throws on bad input.
    opts: enforceEcuTier, enforceValvetrain (turn those soft warnings hard and remove the part), combustionOnly.
    ok is false when there is any hard diagnostic. Parts competing for a slot are always a hard DUPLICATE_SLOT;
    see settleSlots for the one kept for the rest of the check. MISSING_RULE_METADATA (soft) means an enforce option had no catalog data to use.
    installed = active + unused. weight_lb counts active parts only; null when the catalog lacks the stock engine weight. */
function validateBuild(catalog, build, opts = {}) {
  const { car, engine, diagnostics } = lookup(catalog, build);
  const listed = [], seen = new Set();
  for (const id of build && Array.isArray(build.parts) ? build.parts : []) {
    const p = typeof id === 'string' ? catalog.parts[id] : null;
    if (!p) diagnostics.push(unknownPart(id));
    else if (seen.has(id)) diagnostics.push(diag(CODES.DUPLICATE_PART, p, `${p.name} is listed more than once`));
    else { seen.add(id); listed.push(p); }
  }
  const { parts, losers } = settleSlots(car, engine, listed, opts);
  for (const [p, winner] of losers) diagnostics.push(diag(CODES.DUPLICATE_SLOT, p, `${p.name} and ${winner.name} use the same slot`, 'hard', { conflicts_with: winner.id }));
  for (const [option, field] of Object.entries(RULE_FIELDS)) if (opts[option] && catalog.missing_fields.includes(field))
    diagnostics.push(diag(CODES.MISSING_RULE_METADATA, null, `${option} checked nothing: no part in this catalog carries ${field}`, 'soft', { field }));
  if (!car || !engine) return { ok: false, diagnostics, car: car || null, engine: engine || null, swapped: false, trans_type: null, boosted: false, has: null, ecu_tier: 0,
    installed: [], active: [], unused: [], incompatible: [], slots: dict(), weight_lb: null };
  if (opts.combustionOnly) { const d = checkCombustion(catalog, build); if (d) diagnostics.push(d); }

  const r = resolve(car, engine, parts, opts), ids = list => list.map(p => p.id);
  const active = parts.filter(p => !r.bad.has(p.id) && !r.unused.has(p.id)), swapped = engine.source === 'swap';
  for (const p of parts) { const d = r.bad.get(p.id) || r.unused.get(p.id); if (d) diagnostics.push(d); }
  diagnostics.push(...r.warnings);
  const known = !swapped || (engine.weight_lb != null && car.engine.weight_lb != null);
  return {
    ok: !diagnostics.some(d => d.severity === 'hard'), diagnostics, car, engine, swapped,
    trans_type: r.env.trans, boosted: r.env.boosted, has: r.provided, ecu_tier: r.ecuTier,
    installed: ids(parts.filter(p => !r.bad.has(p.id))), active: ids(active), unused: ids(parts.filter(p => r.unused.has(p.id))), incompatible: ids(parts.filter(p => r.bad.has(p.id))),
    slots: Object.assign(dict(), Object.fromEntries(active.map(p => [p.slot_key, p.id]))),
    weight_lb: known ? round(car.curb_weight_lb + (swapped ? engine.weight_lb - car.engine.weight_lb : 0) + active.reduce((s, p) => s + p.weight_lb, 0)) : null
  };
}

/** Drops the accessories a change left without a host: hard `needs` met by the old parts and not by the new ones.
    A part that had no host before stays, for validateBuild to report, and so does the part being fitted (`asked`).
    ImpactLab.swap in research/04-parts-impact/impact.js follows the same rule. */
function pruneOrphans(catalog, build, next, asked) {
  const { engine } = lookup(catalog, build);
  if (!engine) return next;                        // factory induction unknown, so nothing can be called an orphan
  const known = ids => ids.map(id => catalog.parts[id]).filter(Boolean), before = providedBy(engine, known(build.parts));
  for (;;) {
    const after = providedBy(engine, known(next));
    const stays = next.filter(id => { const p = catalog.parts[id]; return !p || id === asked || !p.needs || !p.needs.hard || !needMet(p, before) || needMet(p, after); });
    if (stays.length === next.length) return next;
    next = stays;
  }
}

/** A copy of the build with this part in its slot, replacing what shares that slot and dropping accessories that lose their host
    (blower to turbo drops the pulleys, for example). Does not check fit.
    Throws FitmentError for an unknown part. Unknown ids already in the build stay, for validateBuild to report. */
function swapPart(catalog, build, partId) {
  const part = typeof partId === 'string' ? catalog.parts[partId] : null;
  if (!part) throw new FitmentError(unknownPart(partId));
  const stays = id => { const p = catalog.parts[id]; return !p || p.slot_key !== part.slot_key; };
  return { ...build, parts: pruneOrphans(catalog, build, [...build.parts.filter(stays), partId], partId) };
}

/** A copy of the build without this part and without the accessories that only it hosted. An id that is not installed changes nothing. */
function removePart(catalog, build, partId) {
  return { ...build, parts: pruneOrphans(catalog, build, build.parts.filter(id => id !== partId)) };
}

/** What changing the engine does to a build. nextEngineId null puts the stock engine back.
    removed / unused: diagnostics. kept: ids that still work. nextBuild.parts = kept + unused, and always passes validateBuild with the same opts,
    apart from combustionOnly. nextBuild is null, with the cause in warnings, when the car or either engine is unknown.
    drivetrainRetained: every clutch, flywheel, final drive, differential and axle part survives. The driven wheels always come from the chassis.
    transRetained: same gearbox type and no gearbox part lost. weightDeltaLb: new weight minus old, null when unknown. */
function previewEngineSwap(catalog, build, nextEngineId, opts = {}) {
  const before = validateBuild(catalog, build, opts), next = { ...build, engine: nextEngineId ?? null };
  const after = validateBuild(catalog, next, opts), broken = [before, after].find(v => !v.car || !v.engine);
  if (broken) return { nextBuild: null, removed: [], unused: [], kept: [], warnings: broken.diagnostics, weightDeltaLb: null, drivetrainRetained: false, transRetained: false };
  const gone = after.diagnostics.filter(d => d.severity === 'hard' && d.part_id != null), unusedIds = new Set(after.unused);
  const lost = new Set(before.installed.filter(id => !after.installed.includes(id)).map(id => catalog.parts[id].slot_key));
  const warnings = after.diagnostics.filter(d => !gone.includes(d) && !unusedIds.has(d.part_id));
  const across = m => /_trans$/.test(m || ''), from = after.car.stock_mount, to = after.engine.native_mount;
  if (from && to && across(from) !== across(to))
    warnings.push(diag(CODES.DRIVELINE_CONVERSION, null, `${after.engine.name} mounts ${across(to) ? 'sideways' : 'lengthwise'}; this chassis needs a driveline conversion`, 'soft'));
  return {
    nextBuild: { ...next, parts: after.installed }, removed: gone, unused: after.diagnostics.filter(d => unusedIds.has(d.part_id) && !gone.includes(d)), kept: after.active, warnings,
    weightDeltaLb: before.weight_lb == null || after.weight_lb == null ? null : round(after.weight_lb - before.weight_lb),
    drivetrainRetained: !DRIVELINE.some(s => lost.has(s)), transRetained: before.trans_type === after.trans_type && !lost.has('transmission')
  };
}

return { CODES, FitmentError, slotKey, normalizeCatalog, resolveLegacyAliases, validateBuild, checkCombustion, swapPart, removePart, previewEngineSwap };
});
