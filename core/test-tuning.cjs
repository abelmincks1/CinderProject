// Run from anywhere: node core/test-tuning.cjs
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')), data = f => read('game/data/' + f);
const T = require('./tuning.js'), F = require('./fitment.js');
const PD = data('parts_database.json'), CD = data('car_database.json'), SW = data('engine_swaps.json'), SIM = read('game/web/sim_lab/data.json');
// Everything comes from game/data. The engine's fitment check also needs layout_mods and the feature labels, which only sim_lab/data.json has.
const DATA = { ...SIM, parts: PD.parts, cars: CD.cars, engines: SW.engines, bay: SW.car_bay_map, engine_groups: PD.engine_groups, factory_boost: data('factory_boost.json'), engine_specs: data('engine_specs.json') };
const E = require('../engine/cinder-engine.js').make(DATA, require('../game/web/sim_lab/engine.js'));
const untouched = JSON.stringify(DATA);

const tests = [], test = (name, fn) => tests.push([name, fn]);
const SUPRA = 'toyota_supra_turbo_a80_1993', CAMARO = 'chevrolet_camaro_ss_6th_gen_2016', MIATA = 'mazda_mx_5_miata_na_1990', TESLA = 'tesla_model_s_plaid_gen1_2021', M335 = 'bmw_335i_e92_2007', HELLCAT = 'dodge_challenger_srt_hellcat_lc_2015';
const T1 = 'ecu_stock_ecu_reflash', T2 = 'ecu_tuned_stock_ecu', T3 = 'ecu_plug_in_standalone_ecu', T4 = 'ecu_full_standalone_ecu', T5 = 'ecu_pro_mod_multi_map_ecu', ECUS = [T1, T2, T3, T4, T5];
const KT35 = 'turbo_kt_35_sport', KT70 = 'turbo_kt_70_drag_single', MBC = 'turbo_manual_boost_controller', NOS = 'nitrous_wet_plate_150_shot', RAMP = 'nitrous_progressive_controller', ROOTS = 'supercharger_rb_2_3_roots',
  TRANSBRAKE = 'drivetrain_pro_auto_transbrake', CLOSE = 'drivetrain_close_ratio_gear_set', DCT = 'drivetrain_dual_clutch_upgrade', CONVERTER = 'drivetrain_high_stall_converter_auto';
const KEYS = ['map', 'lambda', 'fuelMap', 'timing', 'sparkMap', 'revLimit', 'boost', 'boostMap', 'launchRpm', 'twoStep', 'antiLag', 'flatShift', 'tractionControl', 'transbrake', 'nitrousRpm', 'nitrousOff',
  'nitrousRamp', 'shiftRpm', 'gearRatios', 'finalDrive', 'protect', 'dataLogging'];
const B = (car, parts = [], engine = null) => ({ car, engine, parts });
const caps = (car, parts, engine) => T.capabilities(DATA, B(car, parts, engine));
const resolve = (car, parts, tune, engine, opts) => T.resolveTune(DATA, B(car, parts, engine), tune, opts);
/** Tune -> resolveTune -> real engine -> sweep -> diagnosis. */
function pull(car, parts, tune, engine = null, extra = {}) {
  const r = resolve(car, parts, tune, engine), g = E.build(car, parts, engine, r.engineTune), o = E.sweep(g, { ...r.sweepOptions, ...extra });
  return { r, g, o, d: T.diagnoseSweep(g, o, extra) };
}
const names = list => list.map(x => x.channel).sort(), codes = d => d.triggers.map(t => t.code), top = (o, k) => Math.max(...o.rows.map(r => r[k]));
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const WILD = { map: 'manual', boost: 45, lambda: 15, timing: 15, fuelMap: [9, 9, 9, 9], sparkMap: [9, 9, 9, 9], boostMap: [40, 60, 80, 90], protect: false, revLimit: 5000, launchRpm: 2500, twoStep: 3000, antiLag: true,
  flatShift: true, tractionControl: true, transbrake: true, nitrousRpm: 2000, nitrousOff: 5000, nitrousRamp: 4, nitrousOn: true, shiftRpm: 5000, gearRatios: [4, 3, 2, 1.5, 1.2, 1], finalDrive: 5, dataLogging: true };
// deterministic pseudo-random picks, so a failure can be repeated
function picker(seed) { let s = seed; return k => { s = s * 48271 % 2147483647; return Math.floor(s / 2147483647 * k); }; }

// ---------- isolation ----------
test('loads in an empty context without require, DOM, clock or randomness', () => {
  const source = fs.readFileSync(path.join(__dirname, 'tuning.js'), 'utf8'), box = vm.createContext({});
  vm.runInContext('delete globalThis.Date; Math.random = () => { throw Error("random"); };', box);
  vm.runInContext(source, box);
  assert.deepEqual(vm.runInContext('Object.keys(CinderTuning)', box).join(), Object.keys(T).join());
  assert.doesNotMatch(source, /\brequire\s*\(|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|\bprocess\b/);
  box.DATA = DATA;
  const run = 'JSON.stringify(CinderTuning.resolveTune(DATA, { car: "' + SUPRA + '", parts: ["' + T3 + '"] }, { map: "manual", timing: 3 }))';
  assert.equal(vm.runInContext(run, box), JSON.stringify(resolve(SUPRA, [T3], { map: 'manual', timing: 3 })));
});

// ---------- 07-01 capabilities ----------
test('covers every tuning channel with a complete entry', () => {
  assert.deepEqual(Object.keys(T.ECU_CHANNELS), KEYS);
  for (const [car, parts, engine] of [[SUPRA, []], [CAMARO, [T5]], [TESLA, []], [MIATA, [T4, KT35, NOS, RAMP, TRANSBRAKE]], [CAMARO, [T5], 'eng_6bt']]) {
    const { channels } = caps(car, parts, engine);
    assert.deepEqual(Object.keys(channels), KEYS);
    for (const c of Object.values(channels)) {
      for (const k of ['unlocked', 'reason', 'requiredUnlock', 'requiredHardware', 'min', 'max', 'step', 'stock', 'tab', 'label']) assert.ok(k in c && c[k] !== undefined, `${c.key}.${k}`);
      assert.ok(c.reason.length > 5 && !/undefined|null|NaN/.test(c.reason), c.reason);
      if (c.type === 'number' && c.stock !== null) assert.ok(c.stock >= c.min && c.stock <= c.max || c.key === 'boost' && !c.unlocked, `${c.key} stock ${c.stock} in ${c.min}..${c.max}`);
    }
  }
});
test('the five ECUs unlock exactly what the catalog lists', () => {
  const all = [NOS, RAMP, TRANSBRAKE];                                          // turbo car, so only the ECU decides
  ECUS.forEach((id, i) => {
    const part = PD.parts.find(p => p.id === id), c = caps(SUPRA, [id, ...all]);
    assert.deepEqual([c.ecuTier, c.ecuName, c.unlocks], [i + 1, part.name, part.unlocks]);
    for (const ch of Object.values(c.channels)) if (ch.requiredUnlock && !ch.hardwareLocked) assert.equal(ch.unlocked, part.unlocks.includes(ch.requiredUnlock), `${part.name} ${ch.key}`);
  });
  const features = new Set(PD.parts.flatMap(p => p.unlocks || []));
  // the base map and the shift point share an unlock with a control on another tab
  for (const [k, c] of Object.entries(T.ECU_CHANNELS)) if (c.unlock) { assert.ok(features.has(c.unlock), k); if (k !== 'map' && k !== 'shiftRpm') assert.equal(SIM.features[c.unlock].tab, c.tab, k); }
  const stock = caps(SUPRA, []);
  assert.deepEqual([stock.ecuTier, stock.ecuName, stock.unlocks], [0, 'Stock ECU', []]);
  assert.match(stock.channels.timing.reason, /Stock ECU does not unlock the ignition timing table. Piggyback Tuner \(tier 1\)/);
});
test('limits and working parts match CinderEngine on every car, every swap and 1500 random builds', () => {
  const same = (car, parts, engine = null) => {
    const g = E.build(car, parts, engine), { hardware: h, unlocks } = caps(car, parts, engine), where = [car, engine, ...parts].join(' ');
    assert.deepEqual([h.redline, h.factoryRedline, h.induction, h.springPsi], [g.red, g.e.red, g.m, g.tune.boost], where);
    assert.deepEqual([h.activeParts, unlocks], [g.parts.map(p => p.id), [...g.unlocks]], where);
    if (h.turbo) assert.equal(h.turboMaxPsi, g.turbo ? g.turbo.stats.boost_psi_max : g.e.boostMax, where);
    if (!h.electric) { near(h.fuel.stoich, g.fuel[0]); near(h.fuel.lambdaBest, g.fuel[4]); }
  };
  for (const c of CD.cars) same(c.id, []);
  for (const e of SW.engines) for (const car of [SUPRA, TESLA]) same(car, [], e.id);
  for (const k of PD.parts.filter(p => p.subcategory === 'fuel_type_kit')) same(CAMARO, [k.id]);
  const r = picker(7);
  for (let i = 0; i < 1500; i++) same(CD.cars[r(CD.cars.length)].id, Array.from({ length: 8 }, () => PD.parts[r(PD.parts.length)].id), r(2) ? SW.engines[r(SW.engines.length)].id : null);
});
test('hardware still matters with a Race ECU', () => {
  const na = caps(CAMARO, [T5]).channels, turbo = caps(CAMARO, [T5, KT35]).channels, blown = caps(HELLCAT, [T5]).channels;
  for (const k of ['boost', 'boostMap', 'antiLag']) {
    assert.deepEqual([na[k].unlocked, na[k].hardwareLocked, na[k].ecuLocked, na[k].requiredHardware], [false, true, false, 'turbo'], k);
    assert.match(na[k].reason, /Needs a turbo.*naturally aspirated/);
    assert.match(blown[k].reason, /Needs a turbo.*pulleys/);
    assert.equal(turbo[k].unlocked, true);
  }
  assert.equal(na.boost.stock, 0);
  assert.deepEqual([turbo.boost.min, turbo.boost.max, turbo.boost.stock], [0, 30, 7]);
  for (const k of ['nitrousRpm', 'nitrousOff', 'nitrousRamp']) { assert.equal(na[k].unlocked, false); assert.match(na[k].reason, /Needs a nitrous kit/); }
  const nos = caps(CAMARO, [T5, NOS]).channels;
  assert.deepEqual([nos.nitrousRpm.unlocked, nos.nitrousOff.unlocked, nos.nitrousRamp.unlocked], [true, true, false]);
  assert.match(nos.nitrousRamp.reason, /nitrous controller/);
  assert.deepEqual([caps(CAMARO, [T5, NOS, RAMP]).channels.nitrousRamp.unlocked, caps(CAMARO, [T3, NOS, RAMP]).channels.nitrousRamp.unlocked], [true, false]);
});
test('gearbox type decides transbrake, flat shift and ratio tuning', () => {
  const manual = caps(MIATA, [T5]), brake = caps(MIATA, [T5, TRANSBRAKE]), close = caps(MIATA, [CLOSE]);
  assert.equal(manual.hardware.trans, 'manual');
  assert.deepEqual([manual.channels.transbrake.unlocked, manual.channels.transbrake.hidden, manual.channels.flatShift.unlocked, manual.hardware.showTransbrake, manual.hardware.showConverter], [false, true, true, false, false]);
  assert.match(manual.channels.transbrake.reason, /manual gearbox has no transbrake/);
  assert.deepEqual([brake.hardware.trans, brake.channels.transbrake.unlocked, brake.channels.transbrake.hidden, brake.channels.flatShift.unlocked, brake.hardware.showConverter], ['auto', true, false, false, true]);
  assert.equal(caps(MIATA, [T3, TRANSBRAKE]).channels.transbrake.unlocked, false);
  const auto8 = CD.cars.find(c => c.trans_type === 'auto').id, a = caps(auto8, [T5]);
  assert.deepEqual([a.channels.transbrake.unlocked, a.channels.transbrake.hidden, a.channels.flatShift.hidden], [false, false, true]);
  assert.equal(caps(auto8, [CONVERTER]).hardware.converter, true);
  assert.equal(caps(MIATA, [CONVERTER]).hardware.converter, false);
  const dct = CD.cars.find(c => c.trans_type === 'dct').id;
  assert.equal(caps(dct, [DCT]).channels.gearRatios.unlocked, true);
  assert.equal(caps(MIATA, [DCT]).channels.gearRatios.unlocked, false, 'the dual-clutch kit does not fit a manual');
  assert.deepEqual([manual.channels.gearRatios.unlocked, close.channels.gearRatios.unlocked, close.channels.gearRatios.stock], [false, true, [3.4, 2.4, 1.8, 1.4, 1.12, .9]]);
  assert.deepEqual([manual.channels.finalDrive.unlocked, manual.channels.finalDrive.stock, caps(MIATA, ['drivetrain_final_drive_4_10']).channels.finalDrive.stock], [false, 3.73, 4.1]);
});
test('electric and diesel builds lock what their engine cannot use', () => {
  const ev = caps(TESLA, [T5, NOS]);
  assert.deepEqual([ev.ecuTier, ev.hardware.inactiveParts.sort()], [0, [T5, NOS].sort()]);
  for (const c of Object.values(ev.channels)) assert.equal(c.unlocked, false, c.key);
  const diesel = caps(CAMARO, [T5], 'eng_6bt').channels;
  for (const k of ['map', 'lambda', 'fuelMap', 'timing', 'sparkMap']) { assert.equal(diesel[k].unlocked, false); assert.match(diesel[k].reason, /Diesel/); }
  assert.equal(diesel.boost.unlocked, true);
});
test('list and id-keyed catalogs agree; unusable input is refused', () => {
  const keyed = { ...DATA, parts: Object.fromEntries(PD.parts.map(p => [p.id, p])), cars: Object.fromEntries(CD.cars.map(c => [c.id, c])), engines: Object.fromEntries(SW.engines.map(e => [e.id, e])) };
  assert.deepEqual(T.capabilities(keyed, B(SUPRA, [T3])), caps(SUPRA, [T3]));
  const minimal = { parts: PD.parts, cars: CD.cars, engines: SW.engines, factory_boost: DATA.factory_boost };
  assert.equal(T.capabilities(minimal, B(SUPRA, [T3])).channels.boost.max, 18);
  assert.throws(() => T.capabilities(F.normalizeCatalog({ ...DATA, car_bay_map: SW.car_bay_map }), B(SUPRA)), /raw game data/);
  assert.throws(() => caps('nope', []), /Unknown car/);
  assert.throws(() => caps(SUPRA, [], 'nope'), /Unknown engine/);
  assert.deepEqual(caps(SUPRA, ['nope']).hardware.unknownParts, ['nope']);
  assert.throws(() => resolve(SUPRA, [], 'fast'), /must be an object/);
});

// ---------- 07-01 locked settings cannot change the simulation ----------
test('stock ECU: an aggressive tune sweeps bit for bit like the stock tune', () => {
  for (const car of [SUPRA, CAMARO, M335, HELLCAT, MIATA]) {
    const wild = pull(car, [], WILD), stock = E.sweep(E.build(car));
    assert.deepStrictEqual(wild.o, stock);
    const c = wild.r.caps.channels;
    assert.deepEqual(names(wild.r.reverted), [...KEYS.filter(k => JSON.stringify(WILD[k]) !== JSON.stringify(c[k].stock)), 'nitrousOn'].sort());
    for (const x of wild.r.reverted) { assert.equal(x.code, 'LOCKED'); assert.ok(x.reason); assert.deepEqual(x.requested, WILD[x.channel]); assert.deepEqual(x.applied, x.channel === 'nitrousOn' ? false : c[x.channel].stock); }
    assert.deepEqual([wild.r.sweepOptions, wild.r.activeOverrides, wild.g.tune.locked], [{}, [], []]);
  }
});
test('T1 ECU: locked channels change nothing, unlocked ones do', () => {
  const { map, lambda, timing, fuelMap, sparkMap, revLimit, shiftRpm, ...locked } = WILD, stock = E.sweep(E.build(SUPRA, [T1]));
  const a = pull(SUPRA, [T1], locked);
  assert.deepStrictEqual(a.o, stock);
  for (const k of ['boost', 'boostMap', 'protect', 'antiLag', 'launchRpm', 'twoStep']) assert.ok(names(a.r.reverted).includes(k), k);
  // the same locked requests on top of a legal tune also change nothing
  const legal = { map, lambda: 2, timing: -3 };
  assert.deepStrictEqual(pull(SUPRA, [T1], { ...locked, ...legal }).o, pull(SUPRA, [T1], legal).o);
  assert.notEqual(pull(SUPRA, [T1], legal).o.peakHp, stock.peakHp);
});
test('every channel of every ECU tier: locked means no effect on the engine', () => {
  for (const [car, extra] of [[SUPRA, []], [CAMARO, [KT35]], [CAMARO, [NOS]]]) for (const ecu of [null, ...ECUS]) {
    const parts = [...extra, ...(ecu ? [ecu] : [])], c = caps(car, parts).channels, base = resolve(car, parts, {}).engineTune;
    for (const k of KEYS) if (!c[k].unlocked) {
      const r = resolve(car, parts, { [k]: WILD[k] });
      assert.deepEqual([r.engineTune, r.tune[k], r.sweepOptions], [base, c[k].stock, {}], `${car} ${ecu} ${k}`);
    }
  }
});
test('the engine never has to lock anything itself after resolveTune', () => {
  const r = picker(3), pick = l => l[r(l.length)], sub = s => PD.parts.filter(p => p.subcategory === s).map(p => p.id), kits = [...sub('single_turbo'), ...sub('supercharger_kit')], extras = [...sub('boost_controller'), ...sub('nitrous_system'), ...sub('fuel_type_kit')];
  for (let i = 0; i < 600; i++) {
    const car = pick(CD.cars).id, parts = [pick([...ECUS, T1]), ...(r(2) ? [pick(kits)] : []), pick(extras)].slice(r(2));
    const g = E.build(car, parts, null, resolve(car, parts, WILD).engineTune);
    assert.deepEqual(g.tune.locked, [], [car, ...parts].join(' '));
  }
});
test('a boost controller turns boost up by hand without an ECU unlock', () => {
  for (const parts of [[MBC], [T1, MBC]]) {
    const c = caps(SUPRA, parts).channels.boost;                                 // 11 psi spring, +6 psi valve, 18 psi turbos
    assert.deepEqual([c.unlocked, c.mechanical, c.ecuLocked, c.min, c.max, c.stock], [true, true, true, 11, 17, 11]);
    assert.match(c.reason, /does not unlock the boost target.*boost controller still adjusts 11 to 17 psi/);
    const r = resolve(SUPRA, parts, { boost: 30 });
    assert.deepEqual([r.engineTune.boost, names(r.clamped), r.reverted], [17, ['boost'], []]);
    assert.equal(E.build(SUPRA, parts, null, { boost: 30 }).tune.boost, 17, 'same as the engine');
  }
  const kit = caps(CAMARO, [KT35, 'turbo_race_boost_controller']).channels.boost;
  assert.deepEqual([kit.min, kit.max], [7, 27]);
  const ecu = caps(SUPRA, [T2]).channels.boost;
  assert.deepEqual([ecu.unlocked, ecu.mechanical, ecu.max], [true, false, 18]);
  assert.equal(caps(SUPRA, [T1]).channels.boost.unlocked, false);
});

// ---------- resolving values ----------
test('out-of-range values are clamped with a note, bad values are refused', () => {
  const r = resolve(SUPRA, [T5], { map: 'manual', timing: 99, lambda: -99, boost: 60, boostMap: [50, 100, 100, 180], launchRpm: 1, revLimit: 99999 });
  assert.deepEqual([r.tune.timing, r.tune.lambda, r.tune.boost, r.tune.boostMap], [15, -15, 18, [50, 100, 100, 100]]);
  assert.deepEqual(names(r.clamped), ['boost', 'boostMap', 'lambda', 'launchRpm', 'revLimit', 'timing']);
  for (const c of r.clamped) assert.ok(c.reason && c.requested != null && c.applied != null && c.min != null && c.max != null, c.channel);
  for (const bad of [NaN, Infinity, -Infinity, '5', {}, [1], true]) {
    const x = resolve(SUPRA, [T5], { map: 'manual', timing: bad });
    assert.equal(x.tune.timing, 0);
    assert.deepEqual([x.reverted.length, x.reverted[0].channel, x.reverted[0].code, x.clamped.length], [1, 'timing', 'INVALID', 0]);
    assert.deepEqual(JSON.parse(JSON.stringify(x.reverted)), x.reverted);
    assert.ok(E.sweep(E.build(SUPRA, [T5], null, x.engineTune)).peakHp > 0);
  }
  for (const [k, bad] of [['sparkMap', [1, 2, NaN, 4]], ['sparkMap', [1, 2, 3]], ['fuelMap', new Array(4)], ['map', 'race'], ['map', 'constructor'], ['protect', 'no'], ['gear', 2.5], ['nitrousOn', 1]])
    assert.deepEqual(resolve(SUPRA, [T5], { [k]: bad }).reverted.map(x => [x.channel, x.code]), [[k, 'INVALID']], k);
  assert.deepEqual(resolve(SUPRA, [T5], { nope: 1, toString: 2 }).unknown, ['nope', 'toString']);
});
test('empty, null and engine-format tunes resolve to stock without notes', () => {
  const engineFormat = { boost: null, lambda: 0, timing: 0, fuelMap: [0, 0, 0, 0], sparkMap: [0, 0, 0, 0], boostMap: [100, 100, 100, 100], gear: 3, protect: true, nitrous_on: false, nitrous_rpm: 3000, nitrous_off: 99999, map: 'base' };
  for (const car of [SUPRA, CAMARO, HELLCAT, TESLA]) for (const tune of [undefined, null, {}, car === TESLA ? {} : engineFormat]) {
    const r = resolve(car, [], tune);
    assert.deepEqual([r.reverted, r.clamped, r.unknown, r.activeOverrides, r.inactive], [[], [], [], [], []], car);
    assert.deepStrictEqual(E.sweep(E.build(car, [], null, r.engineTune)), E.sweep(E.build(car)));
  }
  const again = resolve(SUPRA, [T5], resolve(SUPRA, [T5], WILD).tune);
  assert.deepEqual([again.reverted, again.clamped], [[], []], 'resolving twice changes nothing');
});
test('settings that limit each other stay consistent', () => {
  const r = resolve(SUPRA, [T5, NOS], { revLimit: 5500, shiftRpm: 6400, nitrousRpm: 4000, nitrousOff: 3000, nitrousOn: true, gear: 9 });
  assert.deepEqual([r.tune.shiftRpm, r.tune.nitrousOff, r.tune.gear, r.sweepOptions], [5450, 4000, r.caps.hardware.gears.length, { rpm: 5500 }]);
  assert.deepEqual(names(r.clamped), ['gear', 'nitrousOff', 'shiftRpm']);
  const g = E.build(SUPRA, [T5, NOS], null, r.engineTune);                       // the engine throws when off is below on
  assert.equal(E.sweep(g, r.sweepOptions).rows.at(-1).n, 5500);
  const low = resolve(SUPRA, [T5], { revLimit: 5000 });
  assert.deepEqual([low.clamped, names(low.activeOverrides), low.tune.shiftRpm], [[], ['revLimit'], 4950], 'the automatic shift point follows quietly');
});
test('07-03: boost by gear and the nitrous window reach the engine; values nothing simulates are flagged', () => {
  const at = gear => pull(SUPRA, [T3], { boost: 18, boostMap: [50, 70, 85, 100], gear }).o.peakTq;
  assert.ok(at(1) < at(2) && at(2) < at(3) && at(3) < at(4), 'less torque in the low gears');
  const n = pull(CAMARO, ['nitrous_dry_50_shot', T3], { nitrousOn: true, nitrousRpm: 3500, nitrousOff: 5000 });
  for (const r of n.o.rows) assert.equal(r.shotCmd > 0, r.n >= 3500 && r.n <= 5000, String(r.n));
  const quiet = resolve(SUPRA, [T5], { timing: 3, antiLag: true, launchRpm: 4000 });
  assert.deepEqual(names(quiet.inactive), ['antiLag', 'timing']);
  assert.deepEqual(names(quiet.activeOverrides), ['antiLag', 'launchRpm', 'timing']);
  assert.deepStrictEqual(E.sweep(E.build(SUPRA, [T5], null, quiet.engineTune)).rows, E.sweep(E.build(SUPRA, [T5])).rows);
});
test('custom gear ratios are checked before they are accepted', () => {
  const ok = resolve(MIATA, [CLOSE], { gearRatios: [3.2, 2.2, 1.7, 1.3, 1.05, .85] });
  assert.deepEqual([ok.tune.gearRatios[0], ok.reverted], [3.2, []]);
  for (const bad of [[3.2, 3.2, 1.7, 1.3, 1.05, .85], [3.2, 2.2, 1.7, 1.3, 1.05, -1], [3.2, 2.2, 1.7], [9, 8, 7, 6, 5, 4]]) {
    const r = resolve(MIATA, [CLOSE], { gearRatios: bad });
    assert.deepEqual([r.reverted.map(x => x.code), r.tune.gearRatios], [['INVALID'], [3.4, 2.4, 1.8, 1.4, 1.12, .9]]);
  }
});

// ---------- 07-01 swapping parts ----------
test('T5 down to T1 reports every setting that was lost', () => {
  const tune = { map: 'manual', timing: -3, boost: 17, boostMap: [60, 80, 100, 100], protect: false, launchRpm: 3000, twoStep: 2500, antiLag: true, tractionControl: true, dataLogging: true, revLimit: 6000 }, saved = JSON.stringify(tune);
  const m = T.migrateTuneOnSwap(DATA, B(SUPRA, [T5]), B(SUPRA, [T1]), tune), before = caps(SUPRA, [T5]).channels, after = caps(SUPRA, [T1]).channels;
  assert.deepEqual(names(m.reverted), KEYS.filter(k => before[k].unlocked && !after[k].unlocked).sort());
  assert.deepEqual(names(m.reverted.filter(x => x.tuned)), ['antiLag', 'boost', 'boostMap', 'dataLogging', 'launchRpm', 'protect', 'tractionControl', 'twoStep']);
  for (const x of m.reverted) { assert.match(x.reason, /Piggyback Tuner does not unlock/); assert.deepEqual(x.to, after[x.channel].stock); }
  assert.deepEqual(names(m.kept), ['map', 'revLimit', 'timing']);
  assert.deepEqual([m.unlocked, m.adjusted], [[], []]);
  assert.deepStrictEqual(E.sweep(E.build(SUPRA, [T1], null, m.engineTune), m.sweepOptions), pull(SUPRA, [T1], { map: 'manual', timing: -3, revLimit: 6000 }).o);
  assert.equal(JSON.stringify(tune), saved);
});
test('T1 up to T5 unlocks channels at stock; an old locked value is offered, not applied', () => {
  const m = T.migrateTuneOnSwap(DATA, B(SUPRA, [T1]), B(SUPRA, [T5]), { map: 'manual', timing: -3, boost: 18, protect: false }), boost = m.unlocked.find(x => x.channel === 'boost');
  assert.deepEqual([m.tune.boost, m.tune.protect, m.tune.timing, boost.savedValue, boost.stock], [11, true, -3, 18, 11]);
  assert.ok(['boost', 'boostMap', 'protect', 'antiLag', 'launchRpm', 'dataLogging'].every(k => names(m.unlocked).includes(k)));
  assert.deepEqual(m.reverted, []);
});
test('hardware swaps: losing the turbo, gaining a gearbox, a smaller valve range', () => {
  const na = T.migrateTuneOnSwap(DATA, B(CAMARO, [T5, KT35]), B(CAMARO, [T5]), { boost: 20, antiLag: true });
  assert.deepEqual(names(na.reverted), ['antiLag', 'boost', 'boostMap']);
  assert.ok(na.reverted.every(x => /Needs a turbo/.test(x.reason)));
  const valve = T.migrateTuneOnSwap(DATA, B(SUPRA, [T5, MBC]), B(SUPRA, [T1, MBC]), { boost: 18 });
  assert.deepEqual(valve.adjusted.map(x => [x.channel, x.from, x.to]), [['boost', 18, 17]]);
  const box = T.migrateTuneOnSwap(DATA, B(MIATA, [CLOSE, T3]), B(MIATA, [TRANSBRAKE, T3]), { gearRatios: [3.2, 2.2, 1.7, 1.3, 1.05, .85], flatShift: true });
  assert.deepEqual(names(box.reverted), ['flatShift', 'gearRatios']);
  assert.match(box.reverted.find(x => x.channel === 'gearRatios').reason, /Expected 3 values/);
  const nos = T.migrateTuneOnSwap(DATA, B(CAMARO, [NOS]), B(CAMARO, []), { nitrousOn: true, nitrousRpm: 4000 });
  assert.deepEqual([names(nos.reverted), nos.engineTune.nitrous_on], [['nitrousOff', 'nitrousOn', 'nitrousRpm'], false]);
  const still = T.migrateTuneOnSwap(DATA, B(SUPRA, []), B(SUPRA, [T1]), { boost: 18 });
  assert.deepEqual(names(still.stayedLocked), ['boost']);
});

// ---------- 07-02 fuel and ignition ----------
test('no slider is best at its maximum: timing and mixture both peak in the middle', () => {
  for (const [car, parts, boost] of [[SUPRA, [T3, KT35], 14], [CAMARO, [T3, KT35], 10], [CAMARO, [T3, KT35, 'fuel_e85_flex_fuel_kit', 'fuel_1700cc_injector_set', 'fuel_in_line_race_pump'], 12]]) {
    const hp = tune => { const { o } = pull(car, parts, { map: 'manual', boost, ...tune }); return { hp: o.peakHp, retard: top(o, 'retard') }; };
    const sweepOf = (key, base) => { const list = []; for (let v = -15; v <= 15; v++) list.push({ v, ...hp({ ...base, [key]: v }) }); return list; };
    const best = l => l.reduce((a, b) => b.hp > a.hp ? b : a), timing = sweepOf('timing', {}), t = best(timing), lambda = sweepOf('lambda', { timing: t.v }), l = best(lambda);
    for (const [list, peak] of [[timing, t], [lambda, l]]) {
      assert.ok(peak.v > -15 && peak.v < 15, `best is inside the range, got ${peak.v}`);
      assert.ok(peak.hp > list[0].hp * 1.01 && peak.hp > list.at(-1).hp * 1.01, `${list[0].hp} < ${peak.hp} > ${list.at(-1).hp}`);
    }
    assert.ok(timing.at(-1).retard > t.retard + 5, 'more timing past knock only adds retard');
  }
});
test('with protection off, too much timing costs more', () => {
  const on = pull(SUPRA, [T3, KT35], { map: 'manual', boost: 14, timing: 10 }).o, off = pull(SUPRA, [T3, KT35], { map: 'manual', boost: 14, timing: 10, protect: false }).o;
  assert.ok(off.peakHp < on.peakHp && top(off, 'retard') === 0 && top(off, 'knock') > 5);
});
test('guided sliders fill the four table columns', () => {
  assert.deepEqual(T.guidedToBands(4, 'flat'), [4, 4, 4, 4]);
  assert.deepEqual(T.guidedToBands(4, 'top_end'), [0, 1, 2.8, 4]);
  assert.deepEqual(T.guidedToBands(-4, 'midrange'), [-1, -4, -3.2, -1]);
  assert.deepEqual(T.guidedToBands(4, 'launch_safe'), [0, 2, 4, 4]);
  for (const s of Object.keys(T.GUIDED_SHAPES)) { assert.deepEqual(T.guidedToBands(0, s), [0, 0, 0, 0]); assert.ok(T.guidedToBands(-3, s).every(v => !Object.is(v, -0))); assert.deepEqual(resolve(SUPRA, [T3], { map: 'manual', sparkMap: T.guidedToBands(-3, s) }).reverted, []); }
  assert.throws(() => T.guidedToBands(NaN, 'flat'), RangeError);
  assert.throws(() => T.guidedToBands(1, 'toString'), RangeError);
});
test('BAND_FRACTIONS is where the engine really reads the table columns', () => {
  const tau = (spark, n) => E.point(E.build(SUPRA, [T3], null, { map: 'manual', sparkMap: spark }), n).advance, red = E.profile(SUPRA).red;
  T.BAND_FRACTIONS.forEach((f, i) => { const map = [0, 0, 0, 0]; map[i] = -4; T.BAND_FRACTIONS.forEach((g, k) => near(tau(map, Math.max(g * red, 1e-6)), i === k ? -4 : 0, 1e-6)); });
});
test('lambda and AFR convert both ways for every fuel', () => {
  near(T.lambdaToAfr(1), 14.7); near(T.lambdaToAfr(.85, 14.7), 12.495); near(T.lambdaToAfr(.8, 'e85'), 7.884); near(T.lambdaToAfr(1, 'E50'), 11.85); near(T.lambdaToAfr(1, 'methanol'), 6.45); near(T.lambdaToAfr(1, 'diesel'), 14.5);
  for (const s of [...Object.keys(T.STOICH), 14.7, 9]) for (const l of [.66, .88, 1, 1.38]) near(T.afrToLambda(T.lambdaToAfr(l, s), s), l);
  for (const bad of [0, -1, NaN, null, '14.7']) assert.throws(() => T.lambdaToAfr(bad), RangeError);
  assert.throws(() => T.lambdaToAfr(1, 'kerosene'), RangeError);
});

// ---------- 07-04 gearing ----------
const BOX = { gears: [3.4, 2.4, 1.8, 1.4, 1.12, .9], final: 3.73, redline: 7000, shiftRpm: 6800, peakHpRpm: 6400, peakTqRpm: 4200, tireRadiusM: .33 };
test('shift drops, speeds and the finish line', () => {
  const a = T.analyzeGearing({ ...BOX, trapMph: 120 }), mph = (rpm, ratio) => rpm / (ratio * 3.73) * 2 * Math.PI * .33 * 60 / 1609.344;
  assert.equal(a.ok, true);
  assert.deepEqual([a.gears.length, a.shifts.length, a.gears[5].shiftMph], [6, 5, null]);
  a.shifts.forEach((s, i) => { near(s.nextRpm, 6800 * BOX.gears[i + 1] / BOX.gears[i]); near(s.dropRpm, 6800 - s.nextRpm); near(s.shiftMph, mph(6800, BOX.gears[i])); });
  near(a.shifts[0].nextRpm, 4800);
  near(a.averageDropRpm, a.shifts.reduce((s, x) => s + x.dropRpm, 0) / 5);
  a.gears.forEach((g, i) => near(g.redlineMph, mph(7000, BOX.gears[i])));
  near(a.topSpeedMph, mph(7000, .9));
  // the car is in the first gear that still reaches 120 mph before its shift point
  assert.equal(a.trap.gear, BOX.gears.findIndex(r => mph(6800, r) >= 120) + 1);
  near(mph(a.trap.rpm, BOX.gears[a.trap.gear - 1]), 120);
  assert.equal(a.trap.overRedline, false);
  const fast = T.analyzeGearing({ ...BOX, trapMph: 260 });
  assert.deepEqual([fast.trap.gear, fast.trap.overRedline], [6, true]);
  assert.match(fast.warnings.join(), /runs out of gear/);
  const wide = T.analyzeGearing({ ...BOX, gears: [2.8, 1.6, 1], peakTqRpm: 4500 });
  assert.deepEqual(wide.shifts.map(s => s.belowPeakTorque), [true, true]);
});
test('a shorter final drive needs more shifts before the line', () => {
  const tall = T.analyzeGearing({ ...BOX, trapMph: 120 }), short = T.analyzeGearing({ ...BOX, final: 4.88, trapMph: 120 });
  assert.ok(short.trap.gear > tall.trap.gear && short.topSpeedMph < tall.topSpeedMph);
});
test('ratios must be positive and descending', () => {
  assert.deepEqual(T.validateGearRatios([3, 2, 1]), { ok: true, errors: [] });
  assert.equal(T.validateGearRatios([1]).ok, true);
  for (const [bad, code, gear] of [[[3, 3, 1], 'NOT_DESCENDING', 2], [[3, 2, 2.5], 'NOT_DESCENDING', 3], [[3, 0, 1], 'NOT_POSITIVE', 2], [[3, 2, -1], 'NOT_POSITIVE', 3], [[NaN, 1], 'NOT_POSITIVE', 1], [[3, '2'], 'NOT_POSITIVE', 2], [[], 'NO_RATIOS', null], [null, 'NO_RATIOS', null]]) {
    const v = T.validateGearRatios(bad);
    assert.deepEqual([v.ok, v.errors[0].code, v.errors[0].gear], [false, code, gear]);
    const a = T.analyzeGearing({ ...BOX, gears: bad });
    assert.deepEqual([a.ok, a.shifts, a.trap], [false, [], null]);
  }
  for (const p of PD.parts) if (p.gear_ratios) assert.equal(T.validateGearRatios(p.gear_ratios).ok, true, p.id);
  for (const k of ['final', 'redline', 'shiftRpm', 'tireRadiusM', 'trapMph']) assert.throws(() => T.analyzeGearing({ ...BOX, [k]: -1 }), RangeError);
});
test('converter and transbrake controls are hidden on a manual', () => {
  const show = (car, parts) => T.analyzeGearing({ ...BOX, trans: caps(car, parts).hardware.trans }).controls;
  assert.deepEqual(show(MIATA, []), { clutch: true, converter: false, transbrake: false });
  assert.deepEqual(show(MIATA, [TRANSBRAKE]), { clutch: false, converter: true, transbrake: true });
});
test('every build has a usable gearbox for the analyzer', () => {
  for (const c of CD.cars) { const h = caps(c.id, []).hardware; assert.equal(T.analyzeGearing({ gears: h.gears, final: h.final, redline: h.redline }).ok, true, c.id); }
});

// ---------- 07-06 protection and coach ----------
test('a healthy stock car has nothing to report', () => {
  for (const car of [SUPRA, CAMARO, TESLA]) { const { d } = pull(car, []); assert.deepEqual([d.triggers, d.binding, d.protectionActive, d.derating, d.overrideWarning], [[], null, true, false, null]); assert.match(d.summary, /No protection or limit/); }
});
test('knock: reports the pulled timing, its rpm and a fix that works', () => {
  const tune = { map: 'manual', boost: 14, timing: 6 }, { o, d } = pull(SUPRA, [T3, KT35], tune), k = d.binding;
  assert.deepEqual([k.code, k.guard, k.mode, k.severity, k.unit, k.binding], ['KNOCK_RETARD', 'Timing pulled', 'protected', 'warning', 'deg', true]);
  near(k.measured, o.rows.find(r => r.n === k.rpm).retard, .001);
  assert.equal(k.fromRpm, o.events['Timing pulled']);
  assert.match(d.coach[0].message, /Take out [\d.]+ deg of timing/);
  const [, less, rpm] = /Take out ([\d.]+) deg of timing at ([\d,]+) rpm/.exec(d.coach[0].message), after = pull(SUPRA, [T3, KT35], { ...tune, timing: tune.timing - less }), at = x => x.o.rows.find(r => r.n === k.rpm);
  assert.equal(Number(rpm.replace(',', '')), k.rpm);
  assert.ok(at(after).knock === 0 && at(after).hp > at({ o }).hp && after.o.peakHp > o.peakHp, 'following the coach stops the knock there and makes more power');
});
test('fuel starvation: small injectors and a small pump on big boost', () => {
  const inj = pull(CAMARO, [T3, KT70, 'fuel_550cc_injector_set', 'fuel_belt_driven_mechanical_pump'], { map: 'competition', boost: 25 });
  assert.deepEqual([inj.d.binding.code, inj.d.binding.guard, inj.d.binding.threshold], ['INJECTOR_LIMIT', 'Fuel trim', 100]);
  near(inj.d.binding.measured, inj.o.rows.find(r => r.n === inj.d.binding.rpm).duty * 100, .001);
  assert.ok(!codes(inj.d).includes('PUMP_LIMIT') && inj.d.derating);
  const pump = pull(CAMARO, [T3, KT70, 'fuel_2600cc_injector_set'], { map: 'competition', boost: 25 });
  assert.equal(pump.d.binding.code, 'PUMP_LIMIT');
  const both = pull(CAMARO, [T3, KT70, 'fuel_550cc_injector_set'], { map: 'competition', boost: 25 });
  assert.ok(codes(both.d).includes('INJECTOR_LIMIT') && codes(both.d).includes('PUMP_LIMIT'));
  const fixed = pull(CAMARO, [T3, KT70, 'fuel_2600cc_injector_set', 'fuel_belt_driven_mechanical_pump'], { map: 'competition', boost: 25 });
  assert.ok(fixed.o.peakHp > pump.o.peakHp && !fixed.o.events['Fuel trim']);
});
const FED = [T3, KT70, 'fuel_2600cc_injector_set', 'fuel_belt_driven_mechanical_pump', 'intercooler_front_mount_4_5in_race_core', 'fuel_e85_flex_fuel_kit'];
test('airflow restriction: names the part that chokes the engine', () => {
  const { o, d } = pull(CAMARO, FED, { map: 'competition', boost: 30 }), a = d.binding, row = o.rows.find(r => r.n === a.rpm), tight = row.path.reduce((x, y) => y.use > x.use ? y : x);
  assert.deepEqual([a.code, a.guard], ['AIRFLOW_CEILING', 'Airflow ceiling']);
  near(a.measured, tight.use * 100, .001);
  assert.ok(a.message.startsWith(tight.label) && d.bottlenecks[0].label === tight.label);
  const freed = pull(CAMARO, [...FED, 'exhaust_4in_downpipe_catless', 'exhaust_hood_exit'], { map: 'competition', boost: 30 });
  assert.ok(freed.o.peakHp > o.peakHp);
});
test('overlapping limits are all logged and exactly one is binding', () => {
  const parts = [T3, KT70, 'intercooler_front_mount_4_5in_race_core', 'fuel_e85_flex_fuel_kit', 'fuel_belt_driven_mechanical_pump'], small = [...parts, 'fuel_850cc_injector_set'], tune = { map: 'manual', boost: 35 };
  const { o, d } = pull(CAMARO, small, tune), gain = (p, t) => pull(CAMARO, p, { ...tune, ...t }).o.peakHp - o.peakHp;
  assert.deepEqual(codes(d).sort(), ['AIRFLOW_CEILING', 'INJECTOR_LIMIT', 'KNOCK_RETARD']);
  assert.ok(top(o, 'duty') > 1 && top(o, 'retard') > 0 && o.events['Airflow ceiling']);
  assert.equal(d.triggers.filter(t => t.binding).length, 1);
  assert.deepEqual([d.binding, d.binding.code], [d.triggers[0], 'INJECTOR_LIMIT']);
  assert.match(d.summary, /^Injectors need \d+% duty at [\d,]+ rpm\. .*main limit; 2 other limits are active too/);
  // Fix each one in the real engine. Only the binding limit is worth real power, and about as much as the diagnosis says.
  const fuel = gain([...parts, 'fuel_2600cc_injector_set']);
  assert.ok(fuel > 10 * Math.max(gain([...small, 'exhaust_4in_downpipe_catless', 'exhaust_hood_exit']), gain(small, { timing: -6 }), 1), String(fuel));
  near(d.binding.lostHp, fuel, 5);
});
test('binding is the limit that costs the most when each one is undone in the engine', () => {
  const r = picker(3), pick = l => l[r(l.length)], sub = s => PD.parts.filter(p => p.subcategory === s).map(p => p.id), kits = ['single_turbo', 'supercharger_kit', 'multi_turbo'].map(sub);
  const extras = ['injectors', 'fuel_pump', 'fuel_type_kit', 'intercooler', 'exhaust_system', 'downpipe', 'ignition', 'pistons'].map(sub), area = o => o.rows.reduce((a, x) => a + Math.max(0, x.hp), 0);
  const family = { INJECTOR_LIMIT: 'fuel', PUMP_LIMIT: 'fuel', KNOCK: 'knock', KNOCK_RETARD: 'knock', COMPRESSOR_FLOW: 'compressor', AIRFLOW_CEILING: 'air' };
  const undo = { fuel: g => { g.injector *= 100; g.pump *= 100; }, knock: g => { g.fuel = [...g.fuel]; g.fuel[3] += 200; }, compressor: g => { g.airCap *= 20; g.ratedFlow *= 20; },
    air: (g, o) => { g.cap = { ...g.cap }; for (const k of Object.keys(g.cap)) if (o.rows.some(x => x.path.some(p => p.key === k && p.use > 1.25))) g.cap[k] *= 50; } };
  let seen = 0, right = 0;
  while (seen < 150) {
    const car = pick(CD.cars).id, parts = [T4, pick(pick(kits)), ...extras.filter(() => r(2)).map(pick)], tune = { map: pick(['base', 'manual', 'manual']), boost: 10 + r(35), timing: r(20) - 8, protect: !!r(3) };
    const { r: res, o, d } = pull(car, parts, tune), active = [...new Set(codes(d).map(c => family[c]).filter(Boolean))];
    if (active.length < 2 || !family[d.binding.code]) continue;
    const gains = Object.fromEntries(active.map(k => { const g = E.build(car, parts, null, res.engineTune); undo[k](g, o); return [k, area(E.sweep(g)) - area(o)]; }));
    seen++; if (gains[family[d.binding.code]] * 1.25 >= Math.max(...Object.values(gains))) right++;
  }
  assert.ok(right / seen >= .9, `${right} of ${seen}`);     // an estimate, not an identity: 97% over 13,000 builds
});
test('protection off: faults are critical, uncorrected and flagged', () => {
  const tune = { map: 'manual', boost: 30, timing: 6 }, on = pull(SUPRA, [T3, KT35], tune).d, off = pull(SUPRA, [T3, KT35], { ...tune, protect: false });
  assert.deepEqual([on.protectionActive, on.overrideWarning, on.derating], [true, null, true]);
  assert.ok(on.triggers.every(t => t.mode !== 'unprotected' && t.severity !== 'critical'));
  assert.deepEqual([off.d.protectionActive, off.d.derating], [false, false]);
  assert.match(off.d.overrideWarning, /protection is OFF.*Knock.*Lean delivery/);
  for (const g of ['Knock', 'Lean delivery']) { const t = off.d.triggers.find(x => x.guard === g); assert.deepEqual([t.mode, t.severity], ['unprotected', 'critical']); assert.ok(off.o.events[g]); }
  assert.deepEqual(off.d.coach[0].code, 'PROTECTION_OFF');
  assert.match(pull(SUPRA, [T3], { protect: false }).d.overrideWarning, /if they appear/);
});
test('heat: trimmed with protection on, flagged with it off', () => {
  const heat = { coolant: 116, oil: 100 }, on = pull(SUPRA, [T3], {}, null, { heat }), off = pull(SUPRA, [T3], { protect: false }, null, { heat }), t = on.d.triggers.find(x => x.guard === 'Heat trim');
  assert.deepEqual([t.code, t.measured, t.threshold, t.mode], ['HEAT_TRIM', 116, 106, 'protected']);
  near(t.lossPct, 12, .01);
  assert.deepEqual(T.diagnoseSweep(on.g, on.o).triggers.find(x => x.code === 'HEAT_TRIM').measured, 116, 'read back from the row when heat is not passed');
  assert.deepEqual([off.d.triggers[0].code, off.d.triggers[0].severity], ['HEAT_UNPROTECTED', 'critical']);
  assert.equal(pull(SUPRA, [T3], {}, null, { heat: { coolant: 90, oil: 134 } }).d.binding.measured, 134);
  assert.equal(pull(TESLA, [], {}, null, { heat: { coolant: 112, oil: 90 } }).d.binding.guard, 'Heat');
});
test('locked requests reach the coach when the engine was built without resolveTune', () => {
  const g = E.build(SUPRA, [T1], null, { boost: 30, protect: false }), d = T.diagnoseSweep(g, E.sweep(g));
  assert.match(d.coach.find(c => c.code === 'LOCKED_REQUEST').message, /ignored: protect, boost/);
});
test('diagnosePoint agrees with the row it was given', () => {
  const { g, o } = pull(SUPRA, [T3, KT35], { map: 'manual', boost: 30, timing: 6 });
  for (const row of o.rows) {
    const d = T.diagnosePoint(g, row);
    assert.deepEqual([...new Set(d.triggers.map(t => t.guard))].sort(), [...row.guard].sort());
    assert.ok(d.triggers.every(t => t.rpm === row.n && t.lossPct <= d.binding.lossPct + 1e-9));
  }
  assert.deepEqual(T.diagnosePoint(g, E.point(g, 0)).triggers, []);
});
test('300 random builds: every engine guard is explained with real numbers, nothing is changed', () => {
  const r = picker(177), pick = l => l[r(l.length)], sub = s => PD.parts.filter(p => p.subcategory === s).map(p => p.id), seen = new Set();
  const kits = [sub('single_turbo'), sub('supercharger_kit'), sub('multi_turbo'), sub('nitrous_system')], extras = ['injectors', 'fuel_pump', 'fuel_type_kit', 'wastegate', 'exhaust_system', 'ignition', 'pistons', 'nitrous_system', 'blower_pulley'].map(sub);
  for (let i = 0; i < 300; i++) {
    const car = pick(CD.cars).id, parts = [pick([T3, T4, T5]), pick(pick(kits)), ...extras.filter(() => !r(3)).map(pick)];
    const { r: res, g, o } = pull(car, parts, { map: pick(['base', 'street', 'competition', 'manual']), boost: r(50), timing: r(30) - 15, lambda: r(30) - 15, protect: !!r(2), nitrousOn: !!r(2) });
    const tune = JSON.stringify(g.tune), rows = JSON.stringify(o), d = T.diagnoseSweep(g, o), guards = new Set(d.triggers.map(t => t.guard));
    assert.equal(JSON.stringify(g.tune) + JSON.stringify(o), tune + rows);
    for (const k of Object.keys(o.events)) { seen.add(k); assert.ok(guards.has(k), k); }
    for (const t of d.triggers) {
      assert.notEqual(t.code, 'ENGINE_GUARD');
      assert.ok(Number.isFinite(t.measured) && t.measured >= t.threshold && t.rpm >= t.fromRpm && t.rpm <= t.toRpm, JSON.stringify(t));
      assert.doesNotMatch(t.message + t.suggestion, /NaN|undefined|Infinity/);
    }
    const s = T.createLogSnapshot(B(car, parts), res, o, d);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), s);
  }
  for (const k of ['Timing pulled', 'Knock', 'Fuel trim', 'Lean delivery', 'Compressor flow limit', 'Airflow ceiling', 'Nitrous inhibited', 'Drive overspeed']) assert.ok(seen.has(k), k + ' was exercised');
});

// ---------- 07-05 logs ----------
const HEADER = 'rpm,crank_hp,crank_tq_lbft,boost_psi,lambda_req,lambda_deliv,iat_c,timing_adv_deg,knock_deg,retard_deg,inj_duty_pct,pump_duty_pct,exhaust_psi,guards';
test('CSV has one record per row and the exact header', () => {
  const { o } = pull(SUPRA, [T3, KT35], { map: 'manual', boost: 30, timing: 6 }), lines = T.exportCsv(o).split('\r\n');
  assert.equal(lines[0], HEADER);
  assert.equal(lines.length, o.rows.length + 1);
  o.rows.forEach((r, i) => { const f = lines[i + 1].split(','); assert.equal(f.length, 14); assert.equal(Number(f[0]), r.n); near(Number(f[1]), r.hp, .051); near(Number(f[9]), r.retard, .0051); assert.equal(f[13], r.guard.join('; ')); });
  const ev = T.exportCsv(E.sweep(E.build(TESLA))).split('\r\n')[1].split(',');
  assert.deepEqual([ev.length, ev[5], ev[10]], [14, '', '']);
  const odd = T.exportCsv({ rows: [{ n: 1000, guard: ['a,b', 'say "hi"'] }] }, { columns: { run: 'line\nbreak', car: 'x' } }).split('\r\n');
  assert.equal(odd[0], HEADER + ',run,car');
  assert.ok(odd[1].endsWith(',"a,b; say ""hi""","line\nbreak",x'));
});
test('snapshot survives JSON, is repeatable and stores only the timestamp it is given', () => {
  const parts = [T3, KT35], { r, o, d } = pull(SUPRA, parts, { map: 'manual', boost: 60, timing: 6, antiLag: true }), make = t => T.createLogSnapshot(B(SUPRA, parts), r, o, d, t), s = make('2026-12-22T10:00:00Z');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), s);
  assert.deepStrictEqual(make('2026-12-22T10:00:00Z'), s);
  assert.deepEqual([s.timestamp, make().timestamp, s.rows.length, s.peaks.peakHp, s.diagnosis.binding.code], ['2026-12-22T10:00:00Z', null, o.rows.length, o.peakHp, d.binding.code]);
  assert.deepEqual([names(s.reverted), names(s.clamped)], [['antiLag'], ['boost']]);
  const again = E.sweep(E.build(s.config.car, s.config.parts, s.config.engine, s.engineTune), s.sweepOptions);
  assert.equal(again.peakHp, s.peaks.peakHp, 'the saved run can be repeated');
  s.config.parts.push('x'); s.tune.sparkMap[0] = 99;
  assert.deepEqual([parts.length, r.tune.sparkMap[0]], [2, 0]);
});
test('game data was not changed by any test', () => assert.equal(JSON.stringify(DATA), untouched));

let failed = 0;
for (const [name, fn] of tests) try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e.stack || e).split('\n').slice(0, 12).join('\n     ')); }
console.log(`\n${tests.length - failed} of ${tests.length} passed`);
process.exitCode = failed ? 1 : 0;
