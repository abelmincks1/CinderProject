/* CINDER tuning, ECU unlocks, gearing analyzer and tune diagnostics (07-01 to 07-06). Standalone: nothing in game/, engine/ or research/ uses it yet.
   Decides which settings a build may change and explains what the engine did with them. It computes no power: every number it
   diagnoses is read from CinderEngine rows. Pure data in, plain objects out: no DOM, no file reads, inputs are never mutated.

   catalog   raw game data { parts, cars, engines, factory_boost, engine_specs?, engine_groups? }. Lists or id-keyed maps.
             Pass engine_specs, or redlines fall back to the same estimate CinderEngine uses without it.
   config    { car, engine: id | null (stock), parts: [id] }
   tune      { [channel]: value } with the keys in ECU_CHANNELS, plus nitrousOn and gear. null or missing means stock.
   lambda, fuelMap   points of 0.01 lambda from the fuel's best mixture. Negative is richer.
   timing, sparkMap  degrees from the factory map. Positive is more advance. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CinderTuning = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const PSI = 14.696, NO_LIMIT = 99999;             // 99999 is the engine's "never switch off" value for nitrous_off
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round = (x, d = 0) => { const k = 10 ** d; return Math.round(x * k) / k + 0; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = v => Array.isArray(v) ? [...v] : v;
const finite = x => typeof x === 'number' && Number.isFinite(x);
const rpmText = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',') + ' rpm';

// ---------- channels ----------
/* unlock    ECU feature the channel needs (parts_database unlocks[])
   needs     hardware the channel needs, a key of HARDWARE_RULES
   model     who simulates the value today: 'engine' (CinderEngine), 'race' (RaceLab launch and shift options), null (saved only)
   Ranges here are UI limits, PROPOSED. Ranges that depend on the build are filled in by capabilities(). */
const ECU_CHANNELS = deepFreeze({
  map:             { label: 'Base map', tab: 'Basic', type: 'choice', unlock: 'fuel_table', needs: 'spark', model: 'engine', options: ['base', 'street', 'competition', 'manual'], stock: 'base' },
  lambda:          { label: 'Mixture', tab: 'Fuel', type: 'number', unit: '0.01 lambda from best', unlock: 'fuel_table', needs: 'spark', model: 'engine', min: -15, max: 15, step: 1, stock: 0 },
  fuelMap:         { label: 'Fuel table by rpm', tab: 'Fuel', type: 'table', length: 4, unit: '0.01 lambda from best', unlock: 'fuel_table', needs: 'spark', model: 'engine', min: -15, max: 15, step: 1, stock: [0, 0, 0, 0] },
  timing:          { label: 'Ignition timing', tab: 'Spark', type: 'number', unit: 'deg', unlock: 'spark_table', needs: 'spark', model: 'engine', min: -15, max: 15, step: .5, stock: 0 },
  sparkMap:        { label: 'Timing table by rpm', tab: 'Spark', type: 'table', length: 4, unit: 'deg', unlock: 'spark_table', needs: 'spark', model: 'engine', min: -15, max: 15, step: .5, stock: [0, 0, 0, 0] },
  revLimit:        { label: 'Rev limiter', tab: 'Basic', type: 'number', unit: 'rpm', unlock: 'rev_limit', needs: 'combustion', model: 'engine', step: 50 },
  boost:           { label: 'Boost target', tab: 'Boost', type: 'number', unit: 'psi', unlock: 'boost_target', needs: 'turbo', model: 'engine', step: .5 },
  boostMap:        { label: 'Boost by gear', tab: 'Boost', type: 'table', length: 4, unit: '% of target, gears 1 to 4+', unlock: 'boost_ramps', needs: 'turbo', model: 'engine', min: 0, max: 100, step: 5, stock: [100, 100, 100, 100] },
  launchRpm:       { label: 'Launch rpm', tab: 'Launch', type: 'number', unit: 'rpm', unlock: 'launch_control', needs: 'combustion', model: 'race', step: 50 },
  twoStep:         { label: '2-step rpm', tab: 'Launch', type: 'number', unit: 'rpm, null is off', unlock: 'two_step', needs: 'combustion', model: null, step: 50, stock: null },
  antiLag:         { label: 'Anti-lag', tab: 'Boost', type: 'toggle', unlock: 'anti_lag', needs: 'turbo', model: null, stock: false },
  flatShift:       { label: 'Flat-foot shifting', tab: 'Launch', type: 'toggle', unlock: 'flat_shift', needs: 'manual', model: null, stock: false },
  tractionControl: { label: 'Traction control', tab: 'Launch', type: 'toggle', unlock: 'traction_control', needs: 'combustion', model: null, stock: false },
  transbrake:      { label: 'Transbrake', tab: 'Trans', type: 'toggle', unlock: 'transbrake', needs: 'transbrake', model: null, stock: false },
  nitrousRpm:      { label: 'Nitrous on at', tab: 'Nitrous', type: 'number', unit: 'rpm', unlock: null, needs: 'nitrous', model: 'engine', step: 100 },
  nitrousOff:      { label: 'Nitrous off at', tab: 'Nitrous', type: 'number', unit: 'rpm', unlock: null, needs: 'nitrous', model: 'engine', step: 100 },
  nitrousRamp:     { label: 'Nitrous ramp time', tab: 'Nitrous', type: 'number', unit: 's', unlock: 'nitrous_ramps', needs: 'nitrousController', model: null, min: .5, max: 5, step: .1 },
  shiftRpm:        { label: 'Shift rpm', tab: 'Trans', type: 'number', unit: 'rpm', unlock: 'rev_limit', needs: 'gearbox', model: 'race', step: 50 },
  gearRatios:      { label: 'Gear ratios', tab: 'Trans', type: 'table', unit: ':1', unlock: null, needs: 'raceGearbox', model: null, min: .5, max: 5, step: .01 },
  finalDrive:      { label: 'Final drive', tab: 'Trans', type: 'number', unit: ':1', unlock: null, needs: 'finalDrive', model: null, min: 2.5, max: 6, step: .01 },
  protect:         { label: 'ECU protection', tab: 'Basic', type: 'toggle', unlock: 'ecu_protection', needs: 'combustion', model: 'engine', stock: true },
  dataLogging:     { label: 'Data logging', tab: 'Basic', type: 'toggle', unlock: 'data_logging', needs: 'combustion', model: null, stock: false }
});
const FEATURES = {
  fuel_table: 'the fuel table', spark_table: 'the ignition timing table', rev_limit: 'the rev limiter and shift point', boost_target: 'the boost target', launch_control: 'launch rpm',
  ecu_protection: 'turning protection off', boost_ramps: 'boost by gear', two_step: 'the 2-step', flat_shift: 'flat-foot shifting', traction_control: 'traction control',
  transbrake: 'transbrake tuning', nitrous_ramps: 'nitrous ramps', anti_lag: 'anti-lag', data_logging: 'data logging'
};
/* The engine reads fuelMap and sparkMap at rpm = 0, 1/3, 2/3 and 1 of the FACTORY redline, blends between them, and holds the last value above it.
   Label table columns with these, not with 25/50/75/100%. */
const BAND_FRACTIONS = deepFreeze([0, 1 / 3, 2 / 3, 1]);

function deepFreeze(o) { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; }

// ---------- catalog ----------
const TURBO_ASP = ['Single turbo', 'Twin turbo', 'Sequential twin turbo'], BOOSTED_ASP = [...TURBO_ASP, 'Supercharged'];
const STOCK_BOOST = { 'Single turbo': 11, 'Twin turbo': 12, 'Sequential twin turbo': 12, Supercharged: 9 };
const RACE_GEARBOX = ['drivetrain_close_ratio_gear_set', 'drivetrain_drag_gear_set_wide_first', 'drivetrain_pro_auto_transbrake', 'drivetrain_dual_clutch_upgrade'];
const TRANSBRAKE = 'drivetrain_pro_auto_transbrake', CONVERTER = 'drivetrain_high_stall_converter_auto';
const FACTORY_FINAL = 3.73, KIT_SPRING = 7;       // same values as the sim gearbox and CinderEngine.normalizeTune
const FACTORY_GEARS = { 4: [2.8, 1.6, 1, .7], 5: [3.45, 2, 1.35, 1, .78], 6: [3.62, 2.19, 1.54, 1.14, .91, .74], 7: [3.6, 2.4, 1.7, 1.3, 1, .82, .68], 8: [4.7, 3.1, 2.1, 1.7, 1.3, 1, .82, .64] };

const rows = x => Array.isArray(x) ? x : Object.values(x || {});
const byId = x => new Map(rows(x).map(r => [r.id, r]));
function readCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object' || !catalog.parts || !catalog.cars) throw new TypeError('A catalog needs parts and cars');
  const parts = rows(catalog.parts);
  if (parts.length && !parts.some(p => p.stats)) throw new TypeError('This catalog has no part stats or ECU unlocks. Pass the raw game data, not the output of CinderFitment.normalizeCatalog');
  return { parts, partMap: byId(parts), cars: byId(catalog.cars), engines: byId(catalog.engines), boost: catalog.factory_boost || { cars: {}, swaps: {} },
    specs: catalog.engine_specs || { cars: {}, swaps: {} }, groups: catalog.engine_groups || null };
}

/** The parts of the engine profile that tuning limits depend on. Follows profile() in engine/cinder-engine.js; test-tuning.cjs compares both on every car and swap. */
function engineProfile(cat, car, swap) {
  const at = t => (swap ? (t.swaps || {})[swap.id] : (t.cars || {})[car.id]);
  const src = swap || car, layout = swap ? swap.layout : car.engine_layout, asp = src.aspiration, spec = at(cat.specs) || {}, fb = at(cat.boost);
  const electric = asp === 'Electric' || layout === 'Electric', diesel = !!swap && swap.fuel === 'diesel';
  const hp = spec.real_hp || src.factory_hp, tq = spec.real_tq || src.factory_torque_lbft * hp / src.factory_hp;
  let red = spec.redline_rpm || (swap && swap.redline_rpm);
  if (!red) {
    const sb = STOCK_BOOST[asp] || 0, perLitre = hp / Math.max(car.displacement_l, .8);
    red = 6500 + clamp((perLitre / ((1 + sb / 14.7) * (1 - .0045 * sb * .45)) - 60) * 20, 0, 2500);
    red = Math.max(red, Math.ceil(hp * 5252 / tq / .91 / 100) * 100);
  }
  if (electric) red = 15500;
  const mode = TURBO_ASP.includes(asp) ? 'turbo' : asp === 'Supercharged' ? 'blower' : 'na';
  const boost = mode === 'turbo' ? (fb ? fb.stock_psi : STOCK_BOOST[asp]) : mode === 'blower' ? STOCK_BOOST.Supercharged : 0;
  const meet = Math.ceil(hp * 5252 / tq / 100) * 100;
  const peak = spec.hp_rpm ? clamp(Math.round(spec.hp_rpm / 100) * 100, meet, red) : Math.min(red, Math.max(meet, Math.round(red * (diesel ? .94 : .91) / 100) * 100));
  return { layout, asp, displacement: src.displacement_l || 0, valvetrain: src.valvetrain, electric, diesel, red, mode, boost, boostMax: mode === 'turbo' && fb ? fb.max_psi : boost * 1.5, peakHpRpm: peak, start: diesel ? 800 : 1000 };
}

// ---------- which listed parts work ----------
const INTAKE_SIDE = ['air_intake', 'air_filter', 'throttle_body', 'intake_manifold', 'ignition', 'suspension'], EXHAUST_SIDE = ['header', 'downpipe', 'exhaust_system', 'muffler', 'catalytic'];
/** Parts CinderEngine will use. Follows the check in game/web/sim_lab/engine.js, the one CinderEngine.build relies on, so a part it ignores
    cannot unlock a setting here. core/fitment.js stays the place to explain a bad fit to the player. */
function activeParts(cat, car, swap, prof, listed) {
  const last = (list, sub) => { const l = list.filter(p => p.subcategory === sub); return l.length ? l[l.length - 1] : null; };
  const turboOf = l => last(l, 'single_turbo') || last(l, 'multi_turbo');
  const stock = !swap, asp = prof.asp, factoryTurbo = TURBO_ASP.includes(asp);
  const group = (cat.groups && (swap ? cat.groups.swaps[swap.id] : cat.groups.cars[car.id])) || (prof.electric ? 'ev' : prof.diesel ? 'diesel' : null);
  const boosted = l => !!(turboOf(l) || last(l, 'supercharger_kit')) || BOOSTED_ASP.includes(asp);
  let trans = car.trans_type;
  for (const p of listed) if (p.sets_trans) trans = p.sets_trans;
  const anyTurbo = factoryTurbo || !!turboOf(listed), anyBoost = boosted(listed);
  const fits = p => {
    const f = p.fit || {}, c = p.compat || {}, not = f.not_groups || [];
    if ((f.groups || f.cars) && !(f.groups && (group == null || f.groups.includes(group))) && !(stock && f.cars && f.cars.includes(car.id))) return false;
    if (not.includes(group) || (stock && (f.not_cars || []).includes(car.id))) return false;
    if (f.not_turbo && anyTurbo && !(f.turbo_ok_groups || []).includes(group)) return false;
    if (f.layouts && !f.layouts.includes(prof.layout)) return false;
    if (f.valvetrain && prof.valvetrain !== f.valvetrain) return false;
    if (f.drivetrain && !f.drivetrain.includes(car.drivetrain.split('-')[0])) return false;
    if (f.trans && !f.trans.includes(trans)) return false;
    if ((c.excludes_layouts || []).includes(prof.layout) || (c.layouts && c.layouts !== 'any' && !c.layouts.includes(prof.layout))) return false;
    if (c.displacement_l && prof.displacement && !(c.displacement_l[0] <= prof.displacement && prof.displacement <= c.displacement_l[1])) return false;
    if (!c.aspiration || c.aspiration === 'any') return true;
    const a = [].concat(c.aspiration);
    return same(a, ['NA']) || a.includes(asp) || (anyBoost && a.includes('Turbo')) || (asp === 'Sequential twin turbo' && a.includes('Twin turbo'));
  };
  let parts = listed.filter(fits);
  const kit = last(parts, 'supercharger_kit'), turbo = turboOf(parts), centrifugal = !!kit && String(kit.charger_type).startsWith('centrifugal');
  const has = { turbo: !!turbo || factoryTurbo, supercharger: !!kit, centrifugal, pd_blower: !!kit && !centrifugal, boost: boosted(parts), nitrous: !!last(parts, 'nitrous_system') };
  parts = parts.filter(p => !p.needs || p.needs.any_of.some(k => has[k]));
  const tier = car.factory_tier || 0, grip = [1, 1, 1.03, 1.07, 1.12][tier];
  return parts.filter(p => !(p.subcategory === 'tire' && tier > 0 && ((p.stats || {}).grip_mult ?? 1) <= grip) &&
    !(INTAKE_SIDE.includes(p.subcategory) && p.tier <= tier) && !(EXHAUST_SIDE.includes(p.subcategory) && p.tier <= tier - 2) && !(kit && turbo && p.name === kit.name));
}

// ---------- fuel ----------
/* Stoichiometric air-fuel ratio per fuel, from the blend rule in CinderEngine.build: gasoline 14.7, ethanol 9.0, by ethanol share. */
const ethanol = v => round(14.7 * (1 - v) + 9 * v, 4);
const STOICH = Object.freeze({ gasoline: 14.7, pump: 14.7, race_gas: 14.7, e30: ethanol(.3), e50: ethanol(.5), e85: ethanol(.85), e98: ethanol(.98), methanol: 6.45, diesel: 14.5 });
function stoichOf(stoich = 14.7) {
  const v = typeof stoich === 'string' ? (Object.prototype.hasOwnProperty.call(STOICH, stoich.toLowerCase()) ? STOICH[stoich.toLowerCase()] : NaN) : stoich;
  return positive('stoich', v);
}
function positive(name, v) { if (!finite(v) || v <= 0) throw new RangeError(`${name} must be a positive number`); return v; }
/** stoich: a number or a STOICH key such as 'e85'. */
const lambdaToAfr = (lambda, stoich) => positive('lambda', lambda) * stoichOf(stoich);
const afrToLambda = (afr, stoich) => positive('afr', afr) / stoichOf(stoich);

function fuelOf(kit, prof) {
  if (prof.electric) return { id: null, name: 'Electric', stoich: null, lambdaBest: null };
  if (prof.diesel) return { id: null, name: 'Diesel', stoich: STOICH.diesel, lambdaBest: 1.38 };
  if (!kit) return { id: null, name: 'Pump gas', stoich: STOICH.gasoline, lambdaBest: .88 };
  const blend = /E(\d\d)/.exec(kit.name);
  if (/Methanol/i.test(kit.name)) return { id: kit.id, name: kit.name, stoich: STOICH.methanol, lambdaBest: .84 };
  return { id: kit.id, name: kit.name, stoich: blend ? ethanol(+blend[1] / 100) : STOICH.gasoline, lambdaBest: blend ? round(.88 - .03 * blend[1] / 100, 6) : .88 };
}

// ---------- capabilities (07-01) ----------
const HARDWARE_RULES = {
  combustion: h => h.electric ? 'Electric motors have no engine tune' : null,
  spark: h => h.electric ? 'Electric motors have no engine tune' : h.diesel ? 'Diesel engines have no spark or throttle map; the engine model runs a fixed diesel calibration' : null,
  turbo: h => h.electric ? 'Electric motors make no boost' : h.turbo ? null
    : h.induction === 'blower' ? 'Needs a turbo. This supercharger is belt driven, so its pulleys set the boost' : 'Needs a turbo. This engine is naturally aspirated and makes no boost',
  manual: h => h.trans === 'manual' ? null : `Needs a manual gearbox; this build has ${TRANS_NAME[h.trans] || 'no gearbox'}`,
  transbrake: h => h.transbrake ? null : h.trans === 'manual' ? 'A manual gearbox has no transbrake. Fit the Transbrake Automatic' : 'Needs the Transbrake Automatic gearbox',
  nitrous: h => h.nitrousSystem ? null : 'Needs a nitrous kit',
  nitrousController: h => !h.nitrousSystem ? 'Needs a nitrous kit and a nitrous controller' : !h.nitrousController ? 'Needs a nitrous controller' : null,
  gearbox: h => h.gears.length > 1 ? null : 'This drivetrain has a single fixed gear',
  raceGearbox: h => h.raceGearbox ? null : 'Factory gears are fixed. Fit an aftermarket gearbox to change ratios',
  finalDrive: h => h.finalDrive ? null : 'The factory final drive is fixed. Fit an aftermarket final drive to change it'
};
const TRANS_NAME = { manual: 'a manual gearbox', auto: 'an automatic gearbox', dct: 'a dual-clutch gearbox', ev: 'a fixed EV gear' };
const REQUIRED_HARDWARE = { combustion: 'combustion_engine', spark: 'spark_ignition_engine', turbo: 'turbo', manual: 'manual_transmission', transbrake: TRANSBRAKE, nitrous: 'nitrous_system',
  nitrousController: 'nitrous_controller', gearbox: 'multi_speed_gearbox', raceGearbox: 'transmission', finalDrive: 'final_drive' };

/** What this build may tune. opts.peakHpRpm: measured power peak, for a better automatic shift point.
    channels[key].unlocked is what the UI should enable. A boost controller unlocks boost without an ECU: then ecuLocked is true and max is what the valve can hold.
    hidden: do not show the control at all, the gearbox can never have it. */
function capabilities(catalog, config, opts = {}) {
  const cat = readCatalog(catalog);
  if (!config || typeof config !== 'object') throw new TypeError('A build needs a car id and a list of part ids');
  const car = cat.cars.get(config.car), swap = config.engine == null ? null : cat.engines.get(config.engine);
  if (!car) throw new RangeError('Unknown car ' + String(config.car));
  if (config.engine != null && !swap) throw new RangeError('Unknown engine ' + String(config.engine));
  const find = id => cat.partMap.get(id) || cat.parts.find(p => p.name === id || (p.aliases || []).includes(id));
  const ids = config.parts || [], listed = ids.map(find).filter(Boolean), prof = engineProfile(cat, car, swap), parts = activeParts(cat, car, swap, prof, listed);
  const one = sub => { const l = parts.filter(p => p.subcategory === sub); return l.length ? l[l.length - 1] : null; }, idOf = p => p ? p.id : null;

  const ecu = one('ecu'), unlocks = ecu ? [...ecu.unlocks] : [], turbo = one('single_turbo') || one('multi_turbo'), blower = turbo ? null : one('supercharger_kit');
  const kit = turbo || blower, induction = turbo ? 'turbo' : blower ? 'blower' : prof.electric ? 'ev' : prof.mode, controller = one('boost_controller');
  const box = one('transmission'), finalDrive = one('final_drive'), trans = prof.electric ? 'ev' : parts.reduce((t, p) => p.sets_trans || t, car.trans_type);
  const speeds = Number((/\d+/.exec(car.transmission || '') || [6])[0]), nitrous = one('nitrous_system'), nitrousController = one('nitrous_controller');
  const gears = [...(box ? box.gear_ratios : trans === 'ev' || speeds === 1 ? [1] : FACTORY_GEARS[speeds] || FACTORY_GEARS[6])];
  // rev limit, as CinderEngine.build works it out
  const delta = parts.map(p => (p.stats || {}).redline_delta_rpm || 0), up = delta.reduce((s, x) => s + Math.max(0, x), 0), down = delta.reduce((s, x) => s + Math.min(0, x), 0);
  const redline = Math.round(Math.min(Math.max(prof.red, unlocks.includes('rev_limit') ? ecu.stats.max_rpm_unlock : prof.red), prof.red + up) + down);
  const spring = kit ? KIT_SPRING : prof.boost, turboMax = turbo ? turbo.stats.boost_psi_max : induction === 'turbo' ? prof.boostMax : spring;
  const valveMax = Math.max(spring, Math.min(turboMax, spring + (controller ? controller.stats.boost_psi_adjust_range : 0)));

  const hardware = {
    electric: prof.electric, diesel: prof.diesel, induction, turbo: induction === 'turbo', factoryTurbo: induction === 'turbo' && !turbo, turboId: idOf(turbo), blower: induction === 'blower', blowerId: idOf(blower),
    boostController: idOf(controller), springPsi: spring, controllerMaxPsi: valveMax, turboMaxPsi: turboMax, nitrousSystem: idOf(nitrous), nitrousController: idOf(nitrousController),
    trans, manual: trans === 'manual', gearbox: idOf(box), raceGearbox: !!box && RACE_GEARBOX.includes(box.id), transbrake: !!box && box.id === TRANSBRAKE,
    showConverter: trans === 'auto', converter: trans === 'auto' && parts.some(p => p.id === CONVERTER), showTransbrake: trans === 'auto', gears, shiftMs: box ? box.shift_time_ms : null,
    finalDrive: idOf(finalDrive), final: finalDrive ? finalDrive.stats.final_drive : FACTORY_FINAL, fuelKit: idOf(one('fuel_type_kit')), fuel: fuelOf(one('fuel_type_kit'), prof),
    factoryRedline: prof.red, redline, activeParts: parts.map(p => p.id), inactiveParts: listed.filter(p => !parts.includes(p)).map(p => p.id), unknownParts: ids.filter(id => !find(id)).map(String)
  };

  // Launch and shift ranges are RaceLab.setup's, so a resolved tune is always accepted there.
  const minShift = Math.round(redline * .65), maxShift = redline - 50, minLaunch = Math.max(1200, prof.start), maxLaunch = Math.max(minLaunch, Math.floor(minShift * .92));
  const peak = finite(opts.peakHpRpm) ? opts.peakHpRpm : prof.peakHpRpm;
  const limits = {
    revLimit: { min: Math.round(redline * .7), max: redline, stock: redline },
    boost: { min: unlocks.includes('boost_target') ? 0 : spring, max: unlocks.includes('boost_target') ? turboMax : valveMax, stock: spring },
    launchRpm: { min: minLaunch, max: maxLaunch, stock: clamp(Math.round(redline * .5) + (hardware.converter ? 600 : 0), minLaunch, maxLaunch) },
    twoStep: { min: minLaunch, max: maxLaunch }, shiftRpm: { min: minShift, max: maxShift, stock: clamp(peak + 500, minShift, maxShift) },
    nitrousRpm: { min: prof.start, max: redline, stock: Math.min(3000, redline) }, nitrousOff: { min: prof.start, max: redline, stock: redline },
    nitrousRamp: { stock: nitrousController ? nitrousController.stats.ramp_seconds : null }, gearRatios: { stock: gears, length: gears.length }, finalDrive: { stock: hardware.final }
  };
  const firstEcu = f => cat.parts.filter(p => p.subcategory === 'ecu' && (p.unlocks || []).includes(f)).sort((a, b) => a.ecu_tier - b.ecu_tier)[0], ecuName = ecu ? ecu.name : 'Stock ECU';
  const channels = {};
  for (const [key, c] of Object.entries(ECU_CHANNELS)) {
    const noHardware = HARDWARE_RULES[c.needs](hardware), first = c.unlock && firstEcu(c.unlock), ecuLocked = !!c.unlock && !unlocks.includes(c.unlock);
    const ecuReason = ecuLocked ? `${ecuName} does not unlock ${FEATURES[c.unlock]}` + (first ? `. ${first.name} (tier ${first.ecu_tier}) is the first that does` : '') : null;
    const mechanical = key === 'boost' && !noHardware && ecuLocked && valveMax > spring;
    const reason = mechanical ? `${ecuReason}. The boost controller still adjusts ${spring} to ${valveMax} psi by hand`
      : noHardware ? noHardware + (ecuLocked ? `. ${ecuReason}` : '') : ecuReason || (c.unlock ? `Unlocked by ${ecuName}` : 'Available with the fitted hardware');
    const toggle = c.type === 'toggle' ? { min: 0, max: 1, step: 1 } : {}, lim = { min: null, max: null, step: null, ...c, ...toggle, ...limits[key] };
    channels[key] = {
      key, label: c.label, tab: c.tab, type: c.type, unit: c.unit || null, unlocked: !noHardware && (!ecuLocked || mechanical), reason, ecuLocked, hardwareLocked: !!noHardware, mechanical,
      hidden: (key === 'transbrake' && trans !== 'auto') || (key === 'flatShift' && trans !== 'manual'), requiredUnlock: c.unlock, requiredHardware: REQUIRED_HARDWARE[c.needs],
      min: lim.min, max: lim.max, step: lim.step, stock: copy(lim.stock), model: c.model, ...(c.options && { options: [...c.options] }), ...(c.type === 'table' && { length: lim.length })
    };
  }
  return { ecuTier: ecu ? ecu.ecu_tier : 0, ecuName, ecuId: idOf(ecu), unlocks, hardware, channels };
}

// ---------- resolving a tune (07-01 to 07-03) ----------
const ALIASES = { nitrous_rpm: 'nitrousRpm', nitrous_off: 'nitrousOff', nitrous_on: 'nitrousOn' };   // tunes saved in the engine's own format
const printable = v => typeof v === 'number' && !Number.isFinite(v) ? String(v) : Array.isArray(v) ? v.map(printable) : v === undefined ? null : v;

/** Checks one value against its channel. Returns { value, clamped } or { error }. */
function readValue(ch, raw) {
  if (ch.type === 'toggle') return typeof raw === 'boolean' ? { value: raw } : { error: 'Expected true or false' };
  if (ch.type === 'choice') return ch.options.includes(raw) ? { value: raw } : { error: 'Expected one of ' + ch.options.join(', ') };
  if (ch.type === 'number') return finite(raw) ? { value: clamp(raw, ch.min, ch.max) + 0, clamped: raw < ch.min || raw > ch.max } : { error: 'Not a finite number' };
  if (!Array.isArray(raw) || raw.length !== ch.length) return { error: `Expected ${ch.length} values` };
  if (!Array.from(raw).every(finite)) return { error: 'Every value must be a finite number' };
  if (ch.key === 'gearRatios') { const v = validateGearRatios(raw); if (!v.ok) return { error: v.errors[0].message }; }
  const value = raw.map(v => clamp(v, ch.min, ch.max) + 0);
  if (ch.key === 'gearRatios' && !validateGearRatios(value).ok) return { error: `Ratios must stay between ${ch.min} and ${ch.max}` };
  return { value, clamped: raw.some(v => v < ch.min || v > ch.max) };
}

/** The tune the build will really run.
    reverted    [{ channel, requested, applied, reason, code: 'LOCKED' | 'INVALID' }] settings put back to stock
    clamped     [{ channel, requested, applied, min, max, reason }]
    inactive    [{ channel, reason }] accepted, but nothing simulates them with the rest of this tune
    engineTune  pass to CinderEngine.build. sweepOptions: pass to CinderEngine.sweep, it carries a lowered rev limit.
    opts        gear: gear of the dyno pull, for boostMap. peakHpRpm: see capabilities. */
function resolveTune(catalog, config, rawTune, opts = {}) {
  if (rawTune != null && (typeof rawTune !== 'object' || Array.isArray(rawTune))) throw new TypeError('A tune must be an object');
  const caps = capabilities(catalog, config, opts), ch = caps.channels, tune = {}, reverted = [], clamped = [], inactive = [], unknown = [], raw = {};
  for (const [k, v] of Object.entries(rawTune || {})) {
    const key = Object.prototype.hasOwnProperty.call(ALIASES, k) ? ALIASES[k] : k;
    if (!(Object.prototype.hasOwnProperty.call(ch, key) || key === 'nitrousOn' || key === 'gear')) unknown.push(k);
    else if (v != null && !(key === 'nitrousOff' && v === NO_LIMIT) && !(key !== k && rawTune[key] != null)) raw[key] = v;
  }
  const revert = (channel, requested, applied, reason, code) => reverted.push({ channel, requested: printable(copy(requested)), applied: copy(applied), reason, code });
  const limit = (channel, requested, applied, min, max, reason) => clamped.push({ channel, requested: printable(copy(requested)), applied: copy(applied), min, max, reason });
  for (const [key, c] of Object.entries(ch)) {
    tune[key] = copy(c.stock);
    if (!(key in raw)) continue;
    if (!c.unlocked) { if (!same(raw[key], c.stock)) revert(key, raw[key], c.stock, c.reason, 'LOCKED'); continue; }
    const r = readValue(c, raw[key]);
    if (r.error) { revert(key, raw[key], c.stock, r.error, 'INVALID'); continue; }
    tune[key] = r.value;
    if (r.clamped) limit(key, raw[key], r.value, c.min, c.max, c.mechanical ? c.reason : `${c.label} range is ${c.min} to ${c.max}${c.unit ? ' ' + c.unit : ''}`);
  }
  // settings that limit each other
  const shiftMax = tune.revLimit - 50;
  if (ch.shiftRpm.unlocked && tune.shiftRpm > shiftMax) {
    if ('shiftRpm' in raw) limit('shiftRpm', raw.shiftRpm, shiftMax, ch.shiftRpm.min, shiftMax, 'The shift point must sit below the rev limiter');
    tune.shiftRpm = shiftMax;
  }
  if (tune.nitrousOff < tune.nitrousRpm) {
    limit('nitrousOff', raw.nitrousOff, tune.nitrousRpm, tune.nitrousRpm, ch.nitrousOff.max, 'Nitrous cannot switch off below the rpm it switches on');
    tune.nitrousOff = tune.nitrousRpm;
  }
  tune.nitrousOn = false; tune.gear = 3;           // the engine's own defaults
  if ('nitrousOn' in raw) {
    if (typeof raw.nitrousOn !== 'boolean') revert('nitrousOn', raw.nitrousOn, false, 'Expected true or false', 'INVALID');
    else if (raw.nitrousOn && !caps.hardware.nitrousSystem) revert('nitrousOn', true, false, 'Needs a nitrous kit', 'LOCKED');
    else tune.nitrousOn = raw.nitrousOn;
  }
  const gear = opts.gear ?? raw.gear;
  if (gear != null) {
    if (!Number.isSafeInteger(gear)) revert('gear', gear, 3, 'Gear must be a whole number', 'INVALID');
    else { tune.gear = clamp(gear, 1, caps.hardware.gears.length); if (tune.gear !== gear) limit('gear', gear, tune.gear, 1, caps.hardware.gears.length, `This gearbox has ${caps.hardware.gears.length} gears`); }
  }

  // an automatic shift point that followed the rev limiter down is not the player's setting
  const activeOverrides = Object.keys(ch).filter(k => ch[k].unlocked && !same(tune[k], ch[k].stock) && (k !== 'shiftRpm' || k in raw)).map(k => ({ channel: k, applied: copy(tune[k]), stock: copy(ch[k].stock) }));
  for (const { channel } of activeOverrides) {
    if (['lambda', 'fuelMap', 'timing', 'sparkMap'].includes(channel) && tune.map !== 'manual') inactive.push({ channel, reason: `Only the manual map uses this; the ${tune.map} map sets its own` });
    else if (!ch[channel].model) inactive.push({ channel, reason: 'Saved with the tune. No simulation reads it yet' });
  }
  const engineTune = {
    map: tune.map, boost: ch.boost.hardwareLocked ? null : tune.boost, lambda: tune.lambda, timing: tune.timing, fuelMap: [...tune.fuelMap], sparkMap: [...tune.sparkMap], boostMap: [...tune.boostMap],
    gear: tune.gear, protect: tune.protect, nitrous_on: tune.nitrousOn, nitrous_rpm: ch.nitrousRpm.unlocked ? tune.nitrousRpm : 3000,
    nitrous_off: ch.nitrousOff.unlocked && tune.nitrousOff < ch.nitrousOff.max ? tune.nitrousOff : NO_LIMIT
  };
  return { caps, tune, engineTune, sweepOptions: tune.revLimit < ch.revLimit.stock ? { rpm: tune.revLimit } : {}, reverted, clamped, inactive, unknown, activeOverrides };
}

/** Carries a saved tune across a change of ECU or parts. Only settings that were in effect on the old build move over. A value that was
    locked before does not wake up on a better ECU: the channel starts at stock and the old value is offered as savedValue. savedTune is not changed.
    kept        [{ channel, value }]                        same value before and after
    adjusted    [{ channel, from, to, reason }]             still tunable, limited by the new hardware
    reverted    [{ channel, from, to, reason, tuned }]      no longer tunable, or not valid any more. tuned: the player had changed it
    unlocked    [{ channel, stock, reason, savedValue }]    newly tunable
    stayedLocked [{ channel, requested, reason }]           saved values that were locked and still are */
function migrateTuneOnSwap(catalog, oldConfig, newConfig, savedTune, opts = {}) {
  const before = resolveTune(catalog, oldConfig, savedTune, opts), carried = Object.fromEntries(before.activeOverrides.map(o => [o.channel, copy(o.applied)]));
  if (before.tune.nitrousOn) carried.nitrousOn = true;
  if ((savedTune || {}).gear != null) carried.gear = before.tune.gear;
  const after = resolveTune(catalog, newConfig, carried, opts), kept = [], adjusted = [], reverted = [], unlocked = [], stayedLocked = [];
  const note = (list, k) => list.find(x => x.channel === k);
  for (const k of Object.keys(ECU_CHANNELS)) {
    const a = before.caps.channels[k], b = after.caps.channels[k], tuned = k in carried, from = copy(before.tune[k]), to = copy(after.tune[k]), was = note(before.reverted, k);
    if (a.unlocked && !b.unlocked) reverted.push({ channel: k, from, to, reason: b.reason, tuned });
    else if (!a.unlocked && b.unlocked) unlocked.push({ channel: k, stock: to, reason: b.reason, savedValue: was ? copy(was.requested) : null });
    else if (!a.unlocked && was) stayedLocked.push({ channel: k, requested: copy(was.requested), reason: b.reason });
    else if (tuned) {
      const lost = note(after.reverted, k), cut = note(after.clamped, k);
      if (lost) reverted.push({ channel: k, from, to, reason: lost.reason, tuned });
      else if (cut) adjusted.push({ channel: k, from, to, reason: cut.reason });
      else kept.push({ channel: k, value: to });
    }
  }
  if (before.tune.nitrousOn && !after.tune.nitrousOn) reverted.push({ channel: 'nitrousOn', from: true, to: false, reason: 'Needs a nitrous kit', tuned: true });
  return { before, after, tune: after.tune, engineTune: after.engineTune, sweepOptions: after.sweepOptions, kept, adjusted, reverted, unlocked, stayedLocked };
}

// ---------- guided sliders (07-02) ----------
/* Share of the slider at each of the four table columns (see BAND_FRACTIONS). PROPOSED.
   launch_safe leaves the launch column alone, so more advance or a leaner mixture never lands at launch rpm. */
const GUIDED_SHAPES = deepFreeze({ flat: [1, 1, 1, 1], top_end: [0, .25, .7, 1], midrange: [.25, 1, .8, .25], launch_safe: [0, .5, 1, 1] });
function guidedToBands(sliderValue, shape = 'flat') {
  if (!finite(sliderValue)) throw new RangeError('The slider value must be a finite number');
  if (!Object.prototype.hasOwnProperty.call(GUIDED_SHAPES, shape)) throw new RangeError('Unknown shape ' + String(shape));
  return GUIDED_SHAPES[shape].map(w => round(sliderValue * w, 2));
}

// ---------- gearing (07-04) ----------
/** { ok, errors: [{ code, gear, message }] }. Ratios must be positive and each gear taller than the one before. */
function validateGearRatios(ratios) {
  if (!Array.isArray(ratios) || !ratios.length) return { ok: false, errors: [{ code: 'NO_RATIOS', gear: null, message: 'A gearbox needs at least one ratio' }] };
  const errors = [], good = Array.from(ratios, r => finite(r) && r > 0);
  good.forEach((ok, i) => {
    if (!ok) errors.push({ code: 'NOT_POSITIVE', gear: i + 1, message: `Gear ${i + 1} needs a positive ratio` });
    else if (i && good[i - 1] && ratios[i - 1] <= ratios[i]) errors.push({ code: 'NOT_DESCENDING', gear: i + 1, message: `Gear ${i + 1} (${ratios[i]}) must be lower than gear ${i} (${ratios[i - 1]})` });
  });
  return { ok: !errors.length, errors };
}

/** Speeds and rpm drops for a gearbox. No slip: a locked clutch or converter and no wheelspin. Speeds in mph, tireRadiusM in metres.
    trapMph (optional): adds `trap`, the gear and rpm at the finish line for a driver who shifts at shiftRpm.
    trans (optional 'manual' | 'auto' | 'dct'): adds `controls`, what the transmission tab should show.
    Bad ratios give ok: false with errors and no numbers. Other bad inputs throw. */
function analyzeGearing({ gears, final, redline, shiftRpm = redline, peakHpRpm = null, peakTqRpm = null, tireRadiusM = .33, trapMph = null, trans = null }) {
  for (const [k, v] of Object.entries({ final, redline, shiftRpm, tireRadiusM })) positive(k, v);
  for (const [k, v] of Object.entries({ peakHpRpm, peakTqRpm, trapMph })) if (v != null) positive(k, v);
  const check = validateGearRatios(gears), controls = trans && { clutch: trans === 'manual', converter: trans === 'auto', transbrake: trans === 'auto' };
  if (!check.ok) return { ok: false, errors: check.errors, gears: [], shifts: [], averageDropRpm: null, topSpeedMph: null, trap: null, warnings: [], controls };
  const perRpm = 2 * Math.PI * tireRadiusM * 60 / 1609.344, mph = (rpm, ratio) => rpm * perRpm / (ratio * final), last = gears.length - 1, warnings = [];
  const table = gears.map((ratio, i) => ({ gear: i + 1, ratio, overall: ratio * final, mphPer1000Rpm: mph(1000, ratio), shiftMph: i < last ? mph(shiftRpm, ratio) : null, redlineMph: mph(redline, ratio) }));
  const shifts = gears.slice(1).map((next, i) => {
    const nextRpm = shiftRpm * next / gears[i];
    return { from: i + 1, to: i + 2, shiftRpm, nextRpm, dropRpm: shiftRpm - nextRpm, dropPct: (1 - next / gears[i]) * 100, shiftMph: mph(shiftRpm, gears[i]),
      belowPeakTorque: peakTqRpm == null ? null : nextRpm < peakTqRpm };
  });
  if (shiftRpm > redline) warnings.push('The shift point is above the redline');
  if (peakHpRpm != null && shiftRpm < peakHpRpm) warnings.push(`Shifting at ${rpmText(shiftRpm)} is before the power peak at ${rpmText(peakHpRpm)}`);
  for (const s of shifts) if (s.belowPeakTorque) warnings.push(`The ${s.from}-${s.to} shift lands at ${rpmText(s.nextRpm)}, below the torque peak at ${rpmText(peakTqRpm)}`);
  let trap = null;
  if (trapMph != null) {
    const i = gears.findIndex((r, k) => k === last || mph(shiftRpm, r) >= trapMph), rpm = trapMph * gears[i] * final / perRpm;
    trap = { mph: trapMph, gear: i + 1, rpm, overRedline: rpm > redline, atPowerPeakPct: peakHpRpm == null ? null : rpm / peakHpRpm * 100 };
    if (trap.overRedline) warnings.push(`Top gear would need ${rpmText(rpm)} for ${round(trapMph, 1)} mph. The car runs out of gear first`);
  }
  return { ok: true, errors: [], gears: table, shifts, averageDropRpm: shifts.length ? shifts.reduce((s, x) => s + x.dropRpm, 0) / shifts.length : 0, topSpeedMph: table[last].redlineMph, trap, warnings, controls };
}

// ---------- diagnostics (07-05, 07-06) ----------
/* Every trigger reports a guard the engine raised or a limit read from the same row. `loss` is the estimated share of output it costs, worked out from
   that row. It ranks overlapping limits and is never fed back into a simulation. */
const RANK = { critical: 3, warning: 2, info: 1 }, FULL_LOAD_HEAT = { coolant: 106, oil: 126 };
const sparkEff = a => a <= 0 ? 1 - .0006 * a * a : 1 - .0015 * a * a;           // same curve as CinderEngine: degrees from best timing
/** The engine's combustion efficiency for this row at another amount of knock. Same terms and limits as combustionAt. */
function efficiencyAt(g, row, knock) {
  const safe = g.tune.protect !== false, spark = sparkEff(row.tau - (safe ? knock : 0)) / sparkEff(row.tauF);
  return clamp((1 + .022 * (g.cr - g.e.cr)) * spark * row.mixtureFactor * (1 - (safe ? .008 : .022) * knock), .48, 1.15);
}
const AIR_LIMITS = ['COMPRESSOR_FLOW', 'AIRFLOW_CEILING', 'EXHAUST_BACKPRESSURE'];
const UPGRADE = { filter: 'air filter', tube: 'intake', cooler: 'intercooler', charge: 'charge pipe', tb: 'throttle body', plenum: 'intake manifold', manifold: 'exhaust manifold or header', down: 'downpipe', exhaust: 'exhaust system' };
const STRESS = { block: 'Block', piston: 'Pistons', rod: 'Connecting rods', crank: 'Crankshaft', cam: 'Valvetrain', rotor: 'Rotor seals' };
const unlocked = (g, f) => !!g.unlocks && g.unlocks.has(f);
const less = (g, options) => options.filter(([ok]) => ok).map(([, text]) => text).join(', or ');

function heatOf(row, ctx) {
  if (ctx.heat) return { coolant: ctx.heat.coolant ?? 88, oil: ctx.heat.oil ?? 92 };
  const c = (row.stress || {}).cooling;            // stress keeps only the hotter of the two, as a share of its limit
  return !c ? {} : c.cause === 'Oil heat' ? { oil: c.use * 140 } : { coolant: c.use * 119 };
}

/** Raw findings of one row, unsorted. */
function pointTriggers(g, row, ctx) {
  const out = [], guards = row.guard || [], safe = g.tune.protect !== false, turbo = g.m === 'turbo', spark = unlocked(g, 'spark_table') && !g.e.diesel, at = ' at ' + rpmText(row.n);
  // message: what was measured. note: what the ECU does about it, placed after the rpm
  const add = (code, guard, channel, measured, threshold, unit, loss, message, suggestion, severity = 'warning', mode = 'limit', note = '') =>
    out.push({ code, guard, severity, mode, channel, measured: finite(measured) ? round(measured, 3) : null, threshold: round(threshold, 3), unit, rpm: row.n, loss: finite(loss) ? clamp(loss, 0, .99) : 0, message: message + at + note, suggestion: suggestion[0].toUpperCase() + suggestion.slice(1) });
  const mode = safe ? 'protected' : 'unprotected', level = safe ? 'warning' : 'critical';
  const lowerBoost = [turbo, 'lower the boost target'], blowerDown = [!!g.blower, 'fit a larger blower pulley'];
  const heat = heatOf(row, ctx), hot = heat.coolant > FULL_LOAD_HEAT.coolant || heat.oil > FULL_LOAD_HEAT.oil;
  const heatTrigger = (code, guard, m, lvl) => {
    const coolant = !(heat.oil - FULL_LOAD_HEAT.oil > (heat.coolant ?? 0) - FULL_LOAD_HEAT.coolant), v = coolant ? heat.coolant : heat.oil, limit = coolant ? FULL_LOAD_HEAT.coolant : FULL_LOAD_HEAT.oil;
    const loss = 1 - clamp(1 - Math.max(0, (heat.coolant ?? 0) - 106) * .012 - Math.max(0, (heat.oil ?? 0) - 126) * .006, .55, 1);
    add(code, guard, 'protect', v, limit, 'C', m === 'unprotected' ? 0 : loss, `${coolant ? 'Coolant' : 'Oil'} is ${finite(v) ? round(v) + ' C' : 'too hot'}; the limit is ${limit} C`, 'Let it cool down before the next pull, or fit a bigger radiator', lvl, m);
  };
  const knockLoss = less => 1 - efficiencyAt(g, row, row.knock) / efficiencyAt(g, row, Math.max(0, row.knock - less));   // output lost to the last `less` degrees
  // Unprotected lean fuel moves the knock line 1 deg per .05 lambda, so that share of the knock belongs to the fuel.
  const leanKnock = safe || !row.knock ? 0 : Math.min(row.knock, (row.delivered - row.lambda) * 20), fuelLoss = use => 1 - (1 - knockLoss(leanKnock)) / use;
  for (const guard of guards) switch (guard) {
    case 'Fuel trim': case 'Lean delivery': {
      const lean = safe ? '. The ECU trims output to match the fuel' : `. The mixture runs lean: lambda ${round(row.delivered, 2)} instead of ${round(row.lambda, 2)}`;
      const fix = part => `Fit ${part}, or ` + (less(g, [lowerBoost, blowerDown]) || 'use a fuel that needs less volume');
      if (row.duty > 1) add('INJECTOR_LIMIT', guard, 'lambda', row.duty * 100, 100, '% duty', fuelLoss(row.duty), `Injectors need ${round(row.duty * 100)}% duty`, fix('bigger injectors'), level, mode, lean);
      if (row.pumpDuty > 1) add('PUMP_LIMIT', guard, 'lambda', row.pumpDuty * 100, 100, '% of pump flow', fuelLoss(row.pumpDuty), `The fuel pump needs ${round(row.pumpDuty * 100)}% of its flow`, fix('a bigger fuel pump'), level, mode, lean);
      break;
    }
    case 'Timing pulled':
      add('KNOCK_RETARD', guard, 'timing', row.retard, 0, 'deg', knockLoss(row.knock), `Knock: the ECU pulled ${round(row.retard, 1)} deg of timing`,
        less(g, [[spark && g.tune.map === 'manual', `take out ${round(row.retard + .5, 1)} deg of timing${at}`], [true, 'use higher octane fuel'], lowerBoost, blowerDown]), 'warning', 'protected');
      break;
    case 'Knock':                                  // with protection on, the engine only reports this for 0.01 deg or less
      add('KNOCK', guard, 'timing', row.knock, 0, 'deg', 1 - (1 - knockLoss(row.knock)) / (1 - knockLoss(leanKnock)), `Knock: timing is ${round(row.knock, safe ? 3 : 1)} deg past the knock line`,
        less(g, [[spark && g.tune.map === 'manual', `take out ${round(row.knock + .5, 1)} deg of timing${at}`], [!safe, 'turn ECU protection back on'], [true, 'use higher octane fuel'], lowerBoost, blowerDown]), safe ? 'info' : 'critical', mode, safe ? '' : '. Nothing pulls it back');
      break;
    case 'Compressor flow limit': {
      const load = clamp(((ctx.load ?? 100) / 100 - .12) / .88, 0, 1), asked = (row.compressorPsi || 0) * load, held = row.psi, s = (row.stress || {}).drive, short = asked > held + .05;
      // More boost also moves the knock line 9.1 deg per unit of ln(pressure ratio), which takes some of the gain back on an engine already at it.
      const ratio = (PSI + asked) / (PSI + held), after = row.knock > 0 ? efficiencyAt(g, row, row.knock + 9.1 * Math.log(Math.max(1, ratio))) / efficiencyAt(g, row, row.knock) : 1;
      const loss = Math.max(short ? 1 - 1 / (ratio * after) : 0, s && / flow$/.test(s.cause) && s.use > 1 ? 1 - 1 / s.use : 0), name = turbo ? 'turbo' : g.m === 'blower' ? 'supercharger' : 'engine';
      const text = short ? `The ${name} was asked for ${round(asked, 1)} psi and can only flow enough for ${round(held, 1)}` : `The ${name} is at ${round(row.flowUse * 100)}% of its flow limit`;
      add('COMPRESSOR_FLOW', guard, 'boost', short ? asked : row.flowUse * 100, short ? held : 94.6, short ? 'psi' : '% of flow limit', loss, text, g.m === 'na' ? 'Fit a turbo or supercharger for more air' : less(g, [lowerBoost, [true, `fit a bigger ${name}`]]));
      break;
    }
    case 'Drive overspeed':
      add('DRIVE_OVERSPEED', guard, 'boost', row.shaftFraction * 100, 100, '% shaft speed', 0, `The ${turbo ? 'turbo shaft' : 'supercharger'} turns at ${round(row.shaftFraction * 100)}% of its rated speed`, less(g, [lowerBoost, [!turbo, 'fit a larger blower pulley']]));
      break;
    case 'Blower pressure limit':
      add('BLOWER_PRESSURE', guard, 'boost', row.req, g.blower ? g.blower.stats.boost_psi_max : row.psi, 'psi', 0, `The pulleys ask for ${round(row.req, 1)} psi, more than this supercharger is rated for`, 'Fit a larger blower pulley');
      break;
    case 'Exhaust backpressure':
      add('EXHAUST_BACKPRESSURE', guard, 'boost', row.residual * 100, 2.5, '% trapped exhaust', row.residual, `${round(row.exhaustPsi, 1)} psi of exhaust pressure traps ${round(row.residual * 100, 1)}% exhaust in the cylinders`,
        less(g, [[true, turbo ? 'fit a freer downpipe or a bigger turbo' : 'fit a freer exhaust'], lowerBoost]));
      break;
    case 'Ignition limit':
      add('IGNITION_LIMIT', guard, 'timing', (1 - row.ignitionFactor) * 100, .1, '% output lost', 1 - row.ignitionFactor, 'The spark is too weak for this much cylinder pressure', 'Fit a stronger ignition system');
      break;
    case 'Boost cut':
      add('BOOST_CUT', guard, 'boost', row.psi, row.req + 2, 'psi', .1, `Boost overshot to ${round(row.psi, 1)} psi; the ECU cuts output past ${round(row.req + 2, 1)}`, 'Fit a bigger wastegate', 'warning', 'protected');
      break;
    case 'Heat trim': case 'Heat': heatTrigger('HEAT_TRIM', guard, 'protected', 'warning'); break;
    case 'Airflow ceiling': {
      // The engine caps flow at 1.5x a part's rating before a correction of up to 1.2x, so the cap can start at 125% use.
      const path = row.path || [], choked = path.filter(p => p.use > 1.25).sort((a, b) => b.use - a.use), p = choked[0] || { use: 0, label: 'Air path' };
      // Cost: capped flow against the flow with the choked parts freed. The factory path loses about .4 at peak airflow (sum of the engine's PATH losses).
      const factory = .4 * (row.mass / row.chargeRatio / g.size / (g.e.hp * .8)) ** 2, rest = path.reduce((sum, x) => sum + (choked.includes(x) ? 0 : x.loss), 0);
      const loss = 1 - 1.5 / p.use / Math.min(1.2, Math.sqrt((1 + factory) / (1 + rest)));
      add('AIRFLOW_CEILING', guard, null, p.use * 100, 125, '% of rated flow', loss, `${p.label} is at ${round(p.use * 100)}% of its rated flow and cannot pass more air`, 'Fit a bigger ' + (choked.map(x => UPGRADE[x.key]).join(' and ') || 'part here'));
      break;
    }
    case 'Nitrous inhibited': {
      const need = row.demand + row.shotCmd * .81 / (g.fuel[0] * row.lambda), pump = row.demand / row.pumpDuty, kit = g.one('nitrous_system'), dry = !!kit && !!kit.stats.dry, byPump = need / pump, byInjector = (dry ? need : row.demand) / g.injector;   // a wet kit brings its own fuel but still needs the injectors to keep up
      const injectors = byInjector > byPump;
      add('NITROUS_INHIBITED', guard, 'nitrousRpm', Math.max(byPump, byInjector) * 100, 100, injectors ? '% duty' : '% of pump flow', row.shotCmd / Math.max(1, row.hp + row.shotCmd),
        `Nitrous stayed off: the ${injectors ? 'injectors' : 'fuel pump'} would need ${round(Math.max(byPump, byInjector) * 100)}%`, `Fit ${injectors ? 'bigger injectors' : 'a bigger fuel pump'}, or a smaller shot`, 'warning', 'protected');
      break;
    }
    case 'Bottle empty': add('BOTTLE_EMPTY', guard, 'nitrousRpm', 0, 0, 's left', row.shotCmd / Math.max(1, row.hp + row.shotCmd), 'The nitrous bottle is empty', 'Refill the bottle, or switch nitrous on later'); break;
    case 'Blower heat': add('BLOWER_HEAT', guard, 'boost', row.blowerTemp, 100, 'C', 0, `The supercharger housing is ${round(row.blowerTemp)} C`, 'Let it cool down, or fit a larger blower pulley'); break;
    default: add('ENGINE_GUARD', guard, null, null, 0, null, 0, `Engine guard: ${guard}`, 'Check this rpm in the log', 'info');
  }
  // More air is only worth as much as the fuel left to burn it. Once fuel is short, an air limit costs nothing until the fuel is fixed.
  const fuelLeft = clamp(1 - Math.max(row.duty || 0, row.pumpDuty || 0), 0, 1);
  for (const t of out) if (AIR_LIMITS.includes(t.code)) t.loss = Math.min(t.loss, fuelLeft);
  // faults the engine applies without raising a guard
  if (!safe && hot) heatTrigger('HEAT_UNPROTECTED', null, 'unprotected', 'critical');
  if (turbo && row.psi > row.req + 2 && !guards.includes('Boost cut'))
    add('BOOST_CREEP', null, 'boost', row.psi, row.req + 2, 'psi', 0, `Boost crept to ${round(row.psi, 1)} psi over a ${round(row.req, 1)} psi target and nothing cuts it`, 'Fit a bigger wastegate', safe ? 'warning' : 'critical', safe ? 'limit' : 'unprotected');
  return out;
}

/** Parts at or near their limit in one row, whether or not the engine raised a guard. */
function pointBottlenecks(g, row) {
  const out = [], add = (code, label, measured, threshold, unit, loss, suggestion) => { if (finite(measured) && measured > threshold) out.push({ code, label, measured, threshold, unit, use: measured / threshold, lossPct: round(loss * 100, 2), rpm: row.n, suggestion }); };
  for (const p of row.path || []) add('PATH_' + p.key.toUpperCase(), p.label, p.use * 100, 100, '% of rated flow', p.loss, `Fit a bigger ${UPGRADE[p.key] || p.label.toLowerCase()}`);
  add('INJECTORS', 'Injectors', row.duty * 100, 90, '% duty', 0, 'Fit bigger injectors');
  add('FUEL_PUMP', 'Fuel pump', row.pumpDuty * 100, 90, '% of pump flow', 0, 'Fit a bigger fuel pump');
  if (g.kitted || g.m === 'turbo') add('COMPRESSOR', g.m === 'turbo' ? 'Turbo' : 'Supercharger', row.flowUse * 100, 90, '% of flow limit', 0, 'Fit a bigger one for more air');
  add('WASTEGATE', 'Wastegate', row.gateCreep * (row.spool ?? 1), .5, 'psi of creep', 0, 'Fit a bigger wastegate');
  for (const [k, label] of Object.entries(STRESS)) { const s = (row.stress || {})[k]; if (s) add('LOAD_' + k.toUpperCase(), `${label} (${s.cause.toLowerCase()})`, s.use * 100, 100, '% of rated load', 0, 'Lower the output or rev limit, or fit a stronger part'); }
  return out;
}

const cost = row => t => t.loss / (1 - t.loss) * Math.max(0, row.hp || 0);        // hp the limit takes away at this row
const strongest = (a, b) => b.weight - a.weight || RANK[b.severity] - RANK[a.severity] || a.rpm - b.rpm;
const publish = (t, binding) => { const { loss, weight, ...rest } = t; return { ...rest, lossPct: round(loss * 100, 2), binding }; };

function report(g, raw, bottlenecks, tips, where) {
  const sorted = raw.map((t, i) => [t, i]).sort((a, b) => strongest(a[0], b[0]) || a[1] - b[1]).map(x => x[0]), triggers = sorted.map((t, i) => publish(t, i === 0)), first = triggers[0];
  const safe = g.tune.protect !== false, faults = triggers.filter(t => t.mode === 'unprotected');
  const overrideWarning = safe ? null : 'ECU protection is OFF. ' + (faults.length ? `Nothing is correcting: ${[...new Set(faults.map(t => t.guard || t.code))].join(', ')}` : 'Knock, lean fuel and heat will not be corrected if they appear');
  const coach = [], say = (code, message, channel = null, rpm = null) => { if (!coach.some(c => c.message === message)) coach.push({ code, message, channel, rpm }); };
  if (overrideWarning) say('PROTECTION_OFF', overrideWarning, 'protect');
  for (const t of triggers) say(t.code, t.suggestion, t.channel, t.rpm);
  const ignored = g.tune.locked || [];
  if (ignored.length) say('LOCKED_REQUEST', `This ECU ignored: ${ignored.join(', ')}`, ignored[0]);
  if (!triggers.length) for (const b of bottlenecks.slice(0, 2)) say(b.code, b.suggestion, null, b.rpm);
  tips.forEach(t => say(...t));
  const others = triggers.length - 1;
  const summary = first ? `${first.message}. This is the main limit${others ? `; ${others} other ${others > 1 ? 'limits are' : 'limit is'} active too` : ''}.${safe ? '' : ' ECU protection is off.'}`
    : `No protection or limit is active ${where}.${safe ? '' : ' ECU protection is off.'}`;
  return { binding: first ? { ...first } : null, triggers, bottlenecks, coach, summary, protectionActive: safe, derating: triggers.some(t => t.mode === 'protected'), overrideWarning };
}

/** Room left in the calibration, from rows at real load. Only for spark engines with nothing pulling timing or trimming fuel. */
function tuningTips(g, list) {
  if (g.e.ev || g.e.diesel || !list.length) return [];
  const tips = [], manual = g.tune.map === 'manual', how = f => unlocked(g, f) ? manual ? '' : ' Use the manual map to change it.' : ' That needs an ECU that unlocks it.';
  const peak = list.reduce((a, b) => b.hp > a.hp ? b : a), room = Math.min(...list.map(r => Math.min(r.knockMargin - 1, -(r.tau - r.retard))));
  if (!list.some(r => r.knock > 0) && room >= 1) tips.push(['TIMING_ROOM', `There is room for about ${round(Math.floor(room * 2) / 2, 1)} deg more timing before knock.${how('spark_table')}`, 'timing', peak.n]);
  const off = round(peak.lambda - g.fuel[4], 3);
  if (Math.abs(off) >= .03) tips.push([off < 0 ? 'RICH' : 'LEAN', `The mixture at peak power is lambda ${round(peak.lambda, 2)}; this fuel makes best power at ${round(g.fuel[4], 2)}.${off < 0 ? ' Richer resists knock, so lean it out in small steps.' : ' Richen it.'}${how('fuel_table')}`, 'lambda', peak.n]);
  return tips;
}

/** What limits one CinderEngine point row. ctx (optional): { load, heat } as passed to CinderEngine.point.
    binding: the trigger that costs the most output here. Nothing is mutated. */
function diagnosePoint(g, row, ctx = {}) {
  const weigh = cost(row), raw = pointTriggers(g, row, ctx).map(t => ({ ...t, weight: weigh(t) }));
  return report(g, raw, pointBottlenecks(g, row).sort((a, b) => b.use - a.use), (ctx.load ?? 100) >= 85 && row.n > 0 ? tuningTips(g, [row]) : [], 'at ' + rpmText(row.n));
}

/** What limits a whole CinderEngine sweep. Each trigger is reported once, at the rpm where it costs the most, with the range it covers.
    binding: the trigger that costs the most power added up over the sweep. extra (optional): { load, heat } as passed to CinderEngine.sweep. */
function diagnoseSweep(g, sweepResult, extra = {}) {
  const found = new Map(), tight = new Map(), all = sweepResult.rows || [];
  for (const row of all) {
    const weigh = cost(row);
    for (const t of pointTriggers(g, row, extra)) {
      const w = weigh(t), k = t.code, e = found.get(k);
      if (!e) found.set(k, { ...t, weight: w, worst: w, fromRpm: row.n, toRpm: row.n, samples: 1 });
      else { const seen = { weight: e.weight + w, fromRpm: e.fromRpm, toRpm: row.n, samples: e.samples + 1 }; found.set(k, w > e.worst || (w === e.worst && Math.abs(t.measured) > Math.abs(e.measured)) ? { ...t, worst: w, ...seen } : { ...e, ...seen }); }
    }
    for (const b of pointBottlenecks(g, row)) if (!tight.has(b.code) || tight.get(b.code).use < b.use) tight.set(b.code, b);
  }
  const raw = [...found.values()].map(({ worst, ...t }) => ({ ...t, lostHp: round(worst, 1) })), full = all.filter(r => r.n >= .5 * g.red);
  return report(g, raw, [...tight.values()].sort((a, b) => b.use - a.use), (extra.load ?? 100) >= 85 ? tuningTips(g, full) : [], 'in this sweep');
}

// ---------- logs (07-05) ----------
const pct = x => finite(x) ? x * 100 : null;
/* [header, value from a row, decimals]. timing_adv_deg is the commanded advance from the factory map, before retard_deg is taken off. */
const CSV_COLUMNS = [
  ['rpm', r => r.n, 0], ['crank_hp', r => r.hp, 1], ['crank_tq_lbft', r => r.tq, 1], ['boost_psi', r => r.psi, 2], ['lambda_req', r => r.lambda, 3], ['lambda_deliv', r => r.delivered, 3], ['iat_c', r => r.iat, 1],
  ['timing_adv_deg', r => r.advance, 2], ['knock_deg', r => r.knock, 2], ['retard_deg', r => r.retard, 2], ['inj_duty_pct', r => pct(r.duty), 1], ['pump_duty_pct', r => pct(r.pumpDuty), 1], ['exhaust_psi', r => r.exhaustPsi, 2],
  ['guards', r => (r.guard || []).join('; '), null]
];
const csvField = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** RFC 4180 text: CRLF between records, none after the last. A value the engine does not report, such as lambda on an electric car, stays empty.
    meta.columns (optional): { header: value } added as constant columns at the end, for joining several runs in one sheet. */
function exportCsv(sweepResult, meta = {}) {
  const extra = Object.entries((meta && meta.columns) || {}), head = [...CSV_COLUMNS.map(c => c[0]), ...extra.map(e => e[0])];
  const body = sweepResult.rows.map(r => [...CSV_COLUMNS.map(([, get, d]) => { const v = get(r); return d === null ? v : finite(v) ? round(v, d) : ''; }), ...extra.map(e => e[1])]);
  return [head, ...body].map(line => line.map(csvField).join(',')).join('\r\n');
}

/** A copy JSON can hold exactly: no undefined, NaN, -0 or functions. */
function plain(v) {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v + 0 : null;
  if (Array.isArray(v)) return v.map(x => x === undefined ? null : plain(x));
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && typeof x !== 'function').map(([k, x]) => [k, plain(x)]));
  return null;
}
/** One saved dyno run as plain data. timestamp: whatever the caller wants stored, null when left out. This module never reads a clock. */
function createLogSnapshot(config, resolved, sweepResult, diag, timestamp = null) {
  const r = resolved || {}, s = sweepResult, keep = ['peakHp', 'peakHpRpm', 'peakTq', 'peakTqRpm', 'peakBoost', 'redline'];
  return plain({
    schema: 'cinder.tune-log/1', timestamp, config: { car: config.car, engine: config.engine ?? null, parts: [...(config.parts || [])] },
    ecu: r.caps ? { tier: r.caps.ecuTier, name: r.caps.ecuName } : null, tune: r.tune || null, engineTune: r.engineTune || null, sweepOptions: r.sweepOptions || {}, reverted: r.reverted || [], clamped: r.clamped || [],
    peaks: Object.fromEntries(keep.map(k => [k, s[k]])), events: s.events || {},
    rows: s.rows.map(row => Object.fromEntries(CSV_COLUMNS.map(([k, get]) => [k, k === 'guards' ? [...(row.guard || [])] : get(row) ?? null]))),
    diagnosis: diag || null
  });
}

return { ECU_CHANNELS, BAND_FRACTIONS, GUIDED_SHAPES, STOICH, capabilities, resolveTune, migrateTuneOnSwap, guidedToBands, lambdaToAfr, afrToLambda, validateGearRatios, analyzeGearing,
  diagnosePoint, diagnoseSweep, exportCsv, createLogSnapshot };
});
