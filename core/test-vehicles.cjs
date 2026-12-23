// Run from anywhere: node core/test-vehicles.cjs [text in a test name]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), data = f => JSON.parse(fs.readFileSync(path.join(root, 'game/data', f), 'utf8')), source = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const V = require('./vehicles.js'), F = require('./fitment.js'), S = require('./suspension.js'), M = require('./modifiers.js');
const PD = data('parts_database.json'), CD = data('car_database.json'), SW = data('engine_swaps.json');
const RAW = { cars: CD.cars, engines: SW.engines, parts: PD.parts, engine_groups: PD.engine_groups, car_bay_map: SW.car_bay_map, swap_rules: SW.swap_rules, transmission_swaps: SW.transmission_swaps, factory_baseline: CD.factory_baseline };
const rawBefore = JSON.stringify(RAW), C = V.prepareCatalog(RAW);

const only = process.argv[2], tests = [], notes = [], test = (name, fn) => tests.push([name, fn]);
const CIVIC = 'honda_civic_si_hatch_eg_1992', TESLA = 'tesla_model_s_plaid_gen1_2021', MUSTANG = 'ford_mustang_gt_s550_2018', MIATA = 'mazda_mx_5_miata_na_1990', R8 = 'audi_r8_v10_type_42_2010', GT3 = 'porsche_911_gt3_992_2022',
  GIULIA = 'alfa_romeo_giulia_quadrifoglio_952_2017', RS6 = 'audi_rs6_avant_c7_2014', FD = 'mazda_rx_7_fd3s_1993', FOX = 'ford_mustang_5_0_lx_fox_body_1987';
const HELLCAT = 'eng_thunder_v8_6_2l_sc_mk2', LS = 'eng_thunder_v8_6_2l_na', COYOTE = 'eng_thunder_v8_5_0l_na', K24 = 'eng_kaze_i4_2_4l_na', B18 = 'eng_kaze_i4_1_8l_na', W16 = 'eng_w16', DIESEL = 'eng_6bt', EV_UNIT = 'eng_thunder_dual_motor_motor_ev';
const CLUTCH = 'drivetrain_stage_2_ceramic_clutch', FLYWHEEL = 'drivetrain_lightweight_flywheel', CONVERTER = 'drivetrain_high_stall_converter_auto', BRAKE = 'drivetrain_pro_auto_transbrake', DCT_UP = 'drivetrain_dual_clutch_upgrade',
  CLOSE = 'drivetrain_close_ratio_gear_set', DRAG_SET = 'drivetrain_drag_gear_set_wide_first';
const carRow = id => CD.cars.find(c => c.id === id) || assert.fail('No car ' + id), engRow = id => SW.engines.find(e => e.id === id) || assert.fail('No engine ' + id), partRow = id => PD.parts.find(p => p.id === id) || assert.fail('No part ' + id),
  bayRow = id => SW.car_bay_map.find(b => b.car_id === id), transRow = id => SW.transmission_swaps.find(t => t.id === id) || assert.fail('No gearbox ' + id);
const make = (car, build = {}, opts = {}) => { const v = V.createVehicleInstance(C, car, { seed: 1, owner: 'Ana', ...opts }); return { ...v, build: { ...v.build, ...build } }; };
const swap = (v, id, opts, garage = null) => { const r = V.applyEngineSwap(C, garage, v, id, opts); assert.equal(r.ok, true, JSON.stringify(r.diagnostics)); return r; };
const gear = (v, id, opts, garage = null) => { const r = V.applyTransmissionSwap(C, garage, v, id, opts); assert.equal(r.ok, true, JSON.stringify(r.diagnostics)); return r; };
const codes = q => q.diagnostics.map(d => d.code), ids = list => list.map(p => typeof p === 'string' ? p : p.id), moved = q => q.movedToGarageParts.map(p => p.partId), amount = (q, key) => q.breakdown.find(l => l.key === key).amount;
const mod = (q, kind, slot) => q.supportingMods.find(m => m.kind === kind && (!slot || m.slot === slot));
const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`);
const throwsCode = (fn, code) => assert.throws(fn, e => e.code === code);
const plain = x => JSON.parse(JSON.stringify(x));
/** Every number in a result is finite, and nothing is undefined. */
function sound(o, at = 'result') {
  if (typeof o === 'number') assert.ok(Number.isFinite(o), at + ' is ' + o);
  else if (o && typeof o === 'object') for (const k of Object.keys(o)) sound(o[k], at + '.' + k);
  else assert.notStrictEqual(o, undefined, at + ' is undefined');
}
function checkQuote(q, keys) {
  assert.equal(q.ok, true, JSON.stringify(q.diagnostics)); sound(q);
  assert.deepEqual(q.breakdown.map(l => l.key), keys);
  assert.equal(q.advertisedTotal, q.breakdown.reduce((s, l) => s + l.amount, 0));
  assert.ok(q.breakdown.every(l => Number.isInteger(l.amount) && l.amount >= 0 && l.label && l.note));
  assert.equal(q.installTimeSec, 0);
  assert.equal(q.weightDeltaLb, Math.round((q.chassisAfter.weight.totalWeightLb - q.chassisBefore.weight.totalWeightLb) * 10) / 10);
}
const ENGINE_KEYS = ['unit_price', 'swap_labor', 'mount_kit', 'oversize_fab', 'harness', 'driveline_conversion'], TRANS_KEYS = ['unit_price', 'adapter', 'transverse_adapter'];

// ---------- 1. loading ----------
test('1. runs in an empty VM and gives the same results as CommonJS', () => {
  const page = vm.createContext({}), run = code => vm.runInContext(code, page);
  run(source('vehicles.js'));                                                    // first on purpose: load order must not matter
  page.json = JSON.stringify(RAW);
  assert.equal(run('try { CinderVehicles.prepareCatalog(JSON.parse(json)); "no error" } catch (e) { e.code }'), 'FITMENT_MISSING');
  run(source('fitment.js'));
  const script = `(() => { const K = V.prepareCatalog(JSON.parse(json)); let v = V.createVehicleInstance(K, '${CIVIC}', { seed: 9, owner: 'Ana' });
    v = { ...v, build: { ...v.build, parts: ['turbo_kt_35_sport', '${CLUTCH}', 'suspension_track_coilovers', 'chassis_battery_relocation', 'wheels_forged_lightweight_set', 'chassis_half_cage'] } };
    const e = V.applyEngineSwap(K, null, v, '${HELLCAT}'), t = V.applyTransmissionSwap(K, e.garage, e.vehicle, 'trans_th400');
    return JSON.stringify([e, t, V.computeChassisSpecs(K, t.vehicle), V.toSuspensionChassisInfo(K, t.vehicle), V.toRaceOverrides(K, t.vehicle), V.publicProvenanceCard(t.vehicle, K)]); })()`;
  const here = new Function('V', 'json', 'return ' + script)(V, page.json), mirrored = run(script.replace(/V\./g, 'CinderVehicles.'));
  assert.equal(mirrored, here, 'without CinderSuspension the mirrored constants give the same numbers');
  run(source('suspension.js'));
  assert.equal(run(script.replace(/V\./g, 'CinderVehicles.')), here);
  assert.deepEqual(plain(run('Object.keys(CinderVehicles)')), Object.keys(V));
});
test('1. the source has no clock, unseeded randomness, DOM, file reads or wear hooks', () => {
  const code = source('vehicles.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const bad of [/Math\.random/, /Date\b/, /\bdocument\b/, /\bwindow\b/, /readFile/, /require\('fs'\)/, /durability/i, /CinderWear/, /setTimeout/]) assert.ok(!bad.test(code), String(bad));
  assert.equal(SW.swap_rules.swap_failure_rng.enabled, false);
});
test('1. mirrored suspension constants match core/suspension.js', () => {
  const X = V.SUSPENSION_MIRROR, pickKeys = (o, like) => Object.fromEntries(Object.keys(like).map(k => [k, o[k]]));
  for (const table of ['SUSPENSIONS', 'LINKS']) {
    assert.deepEqual(Object.keys(X[table]), Object.keys(S[table]));
    for (const k of Object.keys(X[table])) assert.deepEqual(plain(X[table][k]), plain(pickKeys(S[table][k], X[table][k])), k);
  }
  assert.deepEqual(plain(X.BODY_PARTS), plain(S.BODY_PARTS));
});
test('1. catalog maps, `bay`, and raw data are accepted; missing pieces give a clear error', () => {
  const map = (list, k) => Object.fromEntries(list.map(x => [x[k], x])), { car_bay_map: bay, ...rest } = RAW, v = make(CIVIC), want = V.quoteEngineSwap(C, v, HELLCAT);
  assert.deepEqual(V.quoteEngineSwap(RAW, v, HELLCAT), want);
  assert.deepEqual(V.quoteEngineSwap({ ...rest, bay }, v, HELLCAT), want);
  const bare = Object.fromEntries(bay.map(({ car_id, ...b }) => [car_id, b]));
  assert.deepEqual(V.quoteEngineSwap({ ...rest, bay: bare, cars: map(RAW.cars, 'id'), engines: map(RAW.engines, 'id'), parts: map(RAW.parts, 'id'), transmission_swaps: map(RAW.transmission_swaps, 'id') }, v, HELLCAT), want);
  throwsCode(() => V.prepareCatalog(null), 'CATALOG_INCOMPLETE');
  throwsCode(() => V.quoteEngineSwap({ ...RAW, swap_rules: null }, v, HELLCAT), 'CATALOG_INCOMPLETE');
  throwsCode(() => V.quoteEngineSwap(C, {}, HELLCAT), 'INVALID_VEHICLE');
});

// ---------- 2. every car ----------
test('2. all 105 cars: instance, chassis specs and a CinderSuspension rig', () => {
  assert.equal(CD.cars.length, 105); assert.equal(SW.car_bay_map.length, 105);
  const seen = new Set(), seenVin = new Set();
  for (const { car_id } of SW.car_bay_map) {
    const v = V.createVehicleInstance(C, car_id), car = carRow(car_id), s = V.computeChassisSpecs(C, v), info = V.toSuspensionChassisInfo(C, v);
    seen.add(v.identity.instanceId); seenVin.add(v.identity.vin); sound(s, car_id); sound(info, car_id);
    assert.match(v.identity.vin, /^CND[0-9A-HJ-NPR-Z]{14}$/);
    assert.equal(s.weight.totalWeightLb, car.curb_weight_lb); assert.equal(s.balance.frontPct, s.balance.stockFrontPct);
    near(s.balance.frontAxleLb + s.balance.rearAxleLb, s.weight.totalWeightLb, .11); near(s.balance.frontPct + s.balance.rearPct, 100, 1e-9);
    const midRear = /-(Mid|Rear)$/.test(car.drivetrain), a = V.AERO_DEFAULTS[car.body];
    near(s.aero.cd, a.cd - (midRear ? .02 : 0), 1e-9, car_id); near(s.aero.cdA, s.aero.cd * a.frontalAreaM2, 1e-4);
    const rig = S.buildRig(info, info.partIds.map(partRow)), bare = S.buildRig(car);
    near(rig.massKg, car.curb_weight_lb * .45359237, .01); near(rig.wheelbaseM, bare.wheelbaseM, 1e-3); near(rig.frontShare, bare.frontShare, 1e-9, car_id); near(rig.cgH, bare.cgH, 1e-9, car_id);
    near(s.suspension.frontWheelRateNPerM, rig.kFront, 1); near(s.suspension.rearWheelRateNPerM, rig.kRear, 1);
  }
  assert.equal(seen.size, 105); assert.equal(seenVin.size, 105);
});
test('2. specs of a modified car equal the rig CinderSuspension builds, for every kit, link and body part', () => {
  const kits = Object.keys(S.SUSPENSIONS).filter(k => k !== 'stock'), links = PD.parts.filter(p => p.slot === 'rear_link').map(p => p.id), body = Object.keys(S.BODY_PARTS).filter(id => !links.includes(id)), builds = [];
  for (const car of [MUSTANG, CIVIC, R8, FD]) for (const x of [...kits, ...links, ...body, 'wheels_forged_lightweight_set', 'suspension_wheelie_bars']) builds.push([car, [x]]);
  builds.push([MUSTANG, ['suspension_pro_drag_coilover_kit', 'chassis_pro_4_link', 'chassis_10_point_chromoly_cage', 'chassis_chromoly_back_half', 'chassis_battery_relocation', 'suspension_wheelie_bars', 'wheels_drag_skinny_fronts_front', 'chassis_carbon_doors']]);
  for (const [car, parts] of builds) for (const engineId of [null, HELLCAT]) {
    const v = make(car, { parts, engineId }), s = V.computeChassisSpecs(C, v), info = V.toSuspensionChassisInfo(C, v), rig = S.buildRig(info, info.partIds.map(partRow)), at = car + ' ' + parts;
    near(rig.frontShare * 100, s.balance.frontPct, .006, at); near(rig.cgH, s.balance.cgHeightM, 6e-5, at); near(rig.massKg, s.weight.totalMassKg, .006, at);
    near(rig.kFront, s.suspension.frontWheelRateNPerM, 1, at); near(rig.kRear, s.suspension.rearWheelRateNPerM, 1, at);
    assert.deepEqual([rig.suspension, rig.linkType, rig.antiSquatPct, rig.chassisStiffness, rig.hasWheelieBars], [s.suspension.kitId, s.suspension.linkType, s.suspension.antiSquatPct, s.suspension.chassisStiffness, s.suspension.hasWheelieBars], at);
  }
});

// ---------- 3. engine swap prices ----------
test('3. all 31 swap engines across every bay size and mount type', () => {
  assert.equal(SW.engines.length, 31);
  const cases = [CIVIC, MIATA, GIULIA, RS6, MUSTANG, R8, GT3, SW.car_bay_map.find(b => b.stock_mount === 'mid_trans').car_id], order = ['compact', 'mid', 'large', 'xl'];
  assert.deepEqual([...new Set(cases.map(c => bayRow(c).stock_bay))].sort(), [...order].sort());
  assert.deepEqual([...new Set(cases.map(c => bayRow(c).stock_mount))].sort(), ['front_long', 'front_trans', 'mid_long', 'mid_trans', 'rear_long']);
  const steps = new Set(), kinds = new Set();
  for (const car of cases) for (const e of SW.engines) {
    const q = V.quoteEngineSwap(C, make(car), e.id), bay = bayRow(car);
    if (e.layout === 'Electric') { assert.equal(q.ok, false); assert.ok(codes(q).includes('EV_ENGINE_LOCKED')); assert.deepEqual([q.advertisedTotal, q.breakdown], [0, []]); continue; }
    checkQuote(q, ENGINE_KEYS);
    const over = Math.max(0, order.indexOf(e.bay_size) - order.indexOf(bay.stock_bay)), side = /^(mid|rear)/.test(bay.stock_mount) || /^(mid|rear)/.test(e.native_mount) ? -1 : 1, across = m => m.endsWith('_trans');
    steps.add(over); kinds.add(q.mountCategory);
    assert.equal(q.oversizeSteps, over); assert.equal(amount(q, 'oversize_fab'), 2800 * over); near(q.chassisAfter.balance.oversizeBiasPct, side * 1.5 * over, 1e-9);
    assert.deepEqual([amount(q, 'unit_price'), amount(q, 'swap_labor'), amount(q, 'mount_kit'), amount(q, 'harness')], [e.price, e.swap_base_cost, SW.swap_rules.mount_cost[q.mountCategory], 900]);
    assert.equal(q.needsDrivelineConversion, across(bay.stock_mount) !== across(e.native_mount)); assert.equal(amount(q, 'driveline_conversion'), q.needsDrivelineConversion ? 3200 : 0);
    near(q.chassisAfter.balance.engineBiasDeltaPct, side * (e.weight_lb - bay.est_stock_engine_weight_lb) / carRow(car).curb_weight_lb * 35, .0051);
    near(q.weightDeltaLb, e.weight_lb - bay.est_stock_engine_weight_lb, 1e-9);
  }
  assert.deepEqual([...steps].sort(), [0, 1, 2, 3]);
  assert.deepEqual([...kinds].sort(), ['front_long_to_front_trans', 'front_to_mid', 'front_trans_to_front_long', 'mid_to_front', 'mid_to_mid_other', 'rear_to_front', 'rear_to_mid', 'same']);
});
test('3. every mount pair maps to a price in swap_rules', () => {
  const mounts = SW.swap_rules.mount_types.filter(m => m !== 'ev_chassis');
  for (const a of mounts) for (const b of mounts) assert.ok(V.mountCategory(a, b) in SW.swap_rules.mount_cost, `${a} ${b}`);
  assert.deepEqual([V.mountCategory('mid_long', 'mid_trans'), V.mountCategory('mid_trans', 'rear_long'), V.mountCategory('front_long', 'rear_long')], ['mid_to_mid_other', 'mid_to_rear', 'front_to_rear']);
});
test('3. unknown ids and buying the fitted engine again are refused, and the inputs come back untouched', () => {
  const v = make(CIVIC), g = { ownedEngines: [], cash: 5 };
  for (const [id, code] of [['nope', 'UNKNOWN_ENGINE'], ['constructor', 'UNKNOWN_ENGINE'], ['__proto__', 'UNKNOWN_ENGINE']]) {
    const r = V.applyEngineSwap(C, g, v, id);
    assert.deepEqual([r.ok, r.code, r.receipt], [false, code, null]); assert.equal(r.vehicle, v); assert.equal(r.garage, g);
  }
  assert.deepEqual(codes(V.quoteEngineSwap(C, swap(v, K24).vehicle, K24)), ['ALREADY_INSTALLED']);
  assert.equal(V.quoteEngineSwap(C, { ...v, identity: { ...v.identity, carId: 'nope' } }, K24).diagnostics[0].code, 'UNKNOWN_CAR');
});

// ---------- 4. transmissions ----------
test('4. all 12 gearboxes: family, adapter fees, drag tag and torque readout', () => {
  assert.equal(SW.transmission_swaps.length, 12);
  const dct = CD.cars.find(c => c.trans_type === 'dct' && !bayRow(c.id).stock_mount.endsWith('_trans')).id;
  for (const car of [CIVIC, MIATA, GIULIA, dct]) for (const t of SW.transmission_swaps) {
    const q = V.quoteTransmissionSwap(C, make(car), t.id), row = carRow(car), family = V.TRANS_FAMILY[t.type], pro = V.PRO_DRAG_TRANS_IDS.includes(t.id);
    checkQuote(q, TRANS_KEYS);
    assert.equal(q.transFamily, family); assert.equal(amount(q, 'unit_price'), t.price);
    assert.equal(amount(q, 'adapter'), pro ? 1100 : family === V.TRANS_FAMILY[row.trans_type] ? 0 : 650, `${car} ${t.id}`);
    assert.equal(amount(q, 'transverse_adapter'), bayRow(car).stock_mount.endsWith('_trans') ? 900 : 0);
    assert.equal(q.dragOnly, !!t.drag_only); assert.deepEqual(q.tags, t.drag_only ? ['drag_only'] : []); assert.equal(codes(q).includes('DRAG_ONLY'), !!t.drag_only);
    assert.deepEqual([q.torque.capacityLbft, q.torque.wearApplied], [t.torque_capacity_lbft, false]);
    near(q.weightDeltaLb, t.weight_lb - V.STOCK_TRANS_WEIGHT_LB[row.trans_type], 1e-9);
    assert.equal(q.transbrakeAllowed, family === 'auto');
  }
  assert.deepEqual(SW.transmission_swaps.filter(t => t.drag_only).map(t => t.id).sort(), ['trans_lenco', 'trans_powerglide', 'trans_rossler', 'trans_th400']);
  assert.deepEqual(['manual', 'dog_manual', 'sequential', 'auto', 'planetary', 'dct', 'ev'].map(t => V.TRANS_FAMILY[t]), ['manual', 'manual', 'manual', 'auto', 'auto', 'dct', 'ev']);
});
test('4. torque overload is a readout only', () => {
  const box = transRow('trans_r154'), at = tq => V.torqueDiagnostic(tq, box);
  assert.deepEqual([at(450).severity, at(451).severity, at(562).severity, at(563).severity], ['ok', 'warn', 'warn', 'critical']);
  assert.deepEqual([at(900).ratio, at(900).pct, at(900).overloaded, at(900).capacityLbft, at(900).peakTqLbft], [2, 200, true, 450, 900]);
  for (const tq of [0, 450, 5000]) assert.equal(at(tq).wearApplied, false);
  assert.equal(V.torqueDiagnostic(500, 400).overloaded, true); assert.equal(V.torqueDiagnostic(500, null).overloaded, false);
  assert.throws(() => V.torqueDiagnostic(NaN, 400), TypeError);
  const v = make(MIATA), strong = V.quoteTransmissionSwap(C, v, 'trans_r154', { peakTqLbft: 900 });
  assert.equal(strong.torque.pct, 200); assert.equal(strong.ok, true); assert.equal(mod(strong, 'drivetrain_torque').torque.wearApplied, false);
});
test('4. swap, keep and restore gearboxes; the factory box is bound to its car', () => {
  const a = make(MIATA, {}, { seed: 'a' }), b = make(MIATA, {}, { seed: 'b' }), one = gear(a, 'trans_t56'), oem = one.garage.ownedTransmissions[0];
  assert.deepEqual([oem.transmissionId, oem.oemBound, oem.originInstanceId, oem.originCarId, oem.type], [null, true, a.identity.instanceId, MIATA, 'manual']);
  assert.equal(one.receipt.charged, 4200); assert.equal(one.vehicle.build.transmissionId, 'trans_t56');
  assert.deepEqual(codes(V.quoteTransmissionSwap(C, one.vehicle, 'trans_t56')), ['ALREADY_INSTALLED']);
  const wrong = V.applyTransmissionSwap(C, one.garage, gear(b, 'trans_r154').vehicle, null, { ownedTransItem: oem });
  assert.deepEqual([wrong.ok, wrong.code], [false, 'OEM_TRANSMISSION_BOUND']);
  const back = gear(one.vehicle, null, {}, one.garage), kept = back.garage.ownedTransmissions;
  assert.equal(back.receipt.charged, 0); assert.equal(back.vehicle.build.transmissionId, null); assert.deepEqual(kept.map(t => [t.transmissionId, t.oemBound]), [['trans_t56', false]]);
  const again = gear(back.vehicle, 'trans_t56', { ownedTransItem: kept[0] }, back.garage);
  assert.equal(again.receipt.charged, 0); assert.deepEqual(again.garage.ownedTransmissions.map(t => t.oemBound), [true]);
  assert.equal(V.applyTransmissionSwap(C, again.garage, back.vehicle, 'trans_t56', { ownedTransItem: kept[0] }).code, 'NOT_FOUND', 'the same box cannot be used twice');
  assert.deepEqual([V.quoteTransmissionSwap(C, a, null).noChange, V.quoteTransmissionSwap(C, a, 'nope').diagnostics[0].code], [true, 'UNKNOWN_TRANSMISSION']);
});
test('4. toRaceOverrides for factory, swapped and upgraded gearboxes', () => {
  const v = make(MIATA), stock = V.toRaceOverrides(C, v), row = transRow('trans_lenco'), lenco = V.toRaceOverrides(C, gear(v, 'trans_lenco').vehicle);
  assert.deepEqual([stock.transmissionId, stock.transType, stock.transFamily, stock.gears, stock.gearRatios, stock.shiftTimeMs, stock.weightLb, stock.transWeightDeltaLb, stock.torqueCapacityLbft], [null, 'manual', 'manual', 5, null, null, 105, 0, Math.round(carRow(MIATA).factory_torque_lbft * 1.6)]);
  assert.deepEqual(lenco, { transmissionId: 'trans_lenco', transName: row.item_name, transType: 'planetary', transFamily: 'auto', gears: 5, gearRatios: row.gear_ratios, shiftTimeMs: 40, torqueCapacityLbft: 2500, weightLb: 165, transWeightDeltaLb: 60, clutchlessUpshift: true, dragOnly: true, transbrakeAllowed: true });
  const set = V.toRaceOverrides(C, make(MIATA, { parts: [CLOSE] }));
  assert.deepEqual([set.transmissionId, set.gearRatios, set.torqueCapacityLbft, set.transFamily], [null, partRow(CLOSE).gear_ratios, 800, 'manual']);
  for (const c of CD.cars) sound(V.toRaceOverrides(C, make(c.id)), c.id);
});

// ---------- 5. the owner's example ----------
const I4_TURBO = ['turbo_tubular_equal_length_manifold', 'exhaust_3in_downpipe_catless', 'turbo_kt_35_sport', 'fuel_550cc_injector_set', 'intake_stainless_plenum'], KEEP = [CLUTCH, 'chassis_battery_relocation'];
test('5. I4 turbo Civic to a 707 hp supercharged V8: I4 parts go to the garage and V8 parts are suggested', () => {
  const v = make(CIVIC, { parts: [...I4_TURBO, 'turbo_38mm_external_wastegate', ...KEEP] }), before = JSON.stringify(v);
  assert.equal(V.computeChassisSpecs(C, v).weight.partsDeltaLb, [...I4_TURBO, 'turbo_38mm_external_wastegate', ...KEEP].reduce((s, id) => s + (partRow(id).weight_lb || 0), 0), 'the I4 setup is active before the swap');
  const r = swap(v, HELLCAT), q = r.quote, stored = r.garage.ownedParts;
  checkQuote(q, ENGINE_KEYS);
  assert.deepEqual(q.breakdown.map(l => l.amount), [10863, 5255, 2400, 5600, 900, 3200]); assert.equal(q.advertisedTotal, 28218); assert.equal(r.receipt.charged, 28218);
  assert.deepEqual([q.oversizeSteps, q.bayFrom, q.bayTo, q.needsDrivelineConversion], [2, 'compact', 'large', true]);
  // Nothing made for the I4 stays on the car, and nothing is lost.
  assert.deepEqual(r.vehicle.build.parts, KEEP); assert.deepEqual(ids(stored).sort(), [...I4_TURBO, 'turbo_38mm_external_wastegate'].sort());
  for (const id of I4_TURBO) assert.deepEqual(stored.find(p => p.id === id).engineFit, { layout: 'I4', cylinders: 4, valvetrain: 'dohc', aspiration: 'NA' });
  assert.equal(new Set(stored.map(p => p.instanceId)).size, stored.length);
  assert.ok(q.movedToGarageParts.every(p => p.reason && p.code && p.slotKey && p.subcategory)); assert.deepEqual(q.keptParts.map(p => p.partId), KEEP);
  // V8 headers.
  const manifold = mod(q, 'architecture_replacement', 'turbo_manifold');
  assert.equal(manifold.message, 'Needs V8 headers (I4 turbo manifold/header removed)'); assert.deepEqual([manifold.fromLayout, manifold.toLayout, manifold.replacementSlot], ['I4', 'V8', 'header']);
  for (const id of ['exhaust_shorty_headers', 'exhaust_long_tube_header_1_7_8in']) assert.ok(manifold.candidates.some(c => c.id === id));
  assert.deepEqual(manifold.candidates[0], { id: 'exhaust_shorty_headers', name: 'Shorty Headers', price: 520, tier: 1 });
  assert.equal(q.supportingMods.filter(m => m.kind === 'architecture_replacement').length, I4_TURBO.length);
  assert.ok(mod(q, 'architecture_replacement', 'injectors').candidates.length); assert.ok(mod(q, 'architecture_replacement', 'intake_manifold').candidates.some(c => c.id === 'intake_ls_high_ram'));
  // Radiator, pump, pulleys, ECU, gearbox.
  const cool = mod(q, 'cooling_support'), fuel = mod(q, 'fuel_support'), air = mod(q, 'aspiration_change'), ecu = mod(q, 'ecu_support'), torque = mod(q, 'drivetrain_torque');
  assert.deepEqual([cool.required.radiatorTier, cool.current.radiatorTier, ids(cool.candidates)], [3, 0, ['cooling_triple_pass_race_radiator', 'cooling_dual_radiator_kit']]);
  assert.equal(fuel.required.hpSupport, 814); assert.ok(fuel.candidates.length && fuel.candidates.every(c => partRow(c.id).stats.hp_rating.gasoline.supercharged >= 814)); assert.ok(!ids(fuel.candidates).includes('fuel_single_high_flow_in_tank_pump'));
  assert.deepEqual([air.from, air.to], ['turbo', 'supercharged']); for (const s of ['blower_pulley', 'crank_pulley']) assert.ok(air.candidates.some(c => partRow(c.id).subcategory === s));
  assert.equal(ecu.required.ecuTier, 2); assert.deepEqual([torque.torque.overloaded, torque.torque.severity, torque.torque.wearApplied], [true, 'critical', false]);
  assert.equal(JSON.stringify(v), before);
});
test('5. the same swap with a header, instance objects, and parts tagged for another engine', () => {
  const header = { instanceId: 'h1', id: 'exhaust_shorty_headers', engineFit: { layout: 'I4', cylinders: 4, valvetrain: 'dohc', aspiration: 'NA' }, modifier: { label: 'Clean-Cast', deltas: { flowPct: 2 } }, finish: 'raw', serial: '#001/50' };
  const r = swap(make(CIVIC, { parts: [header, 'internals_forged_pistons', 'internals_stage_1_cam', ...KEEP] }), HELLCAT), m = mod(r.quote, 'architecture_replacement', 'header');
  assert.deepEqual(r.garage.ownedParts.find(p => p.id === header.id), header, 'prefix, finish, serial and engineFit survive');
  assert.equal(m.message, 'Needs V8 headers (I4 headers removed)'); assert.ok(m.candidates.length);
  for (const s of ['pistons', 'camshaft']) assert.ok(mod(r.quote, 'architecture_replacement', s).candidates.length, s);
  // An I4 header put on the V8 by hand is inactive and leaves with the next change.
  const forced = { ...r.vehicle, build: { ...r.vehicle.build, parts: [header, ...KEEP] } };
  assert.equal(V.computeChassisSpecs(C, forced).weight.partsDeltaLb, 2); assert.deepEqual(ids(gear(forced, 'trans_t56').garage.ownedParts), [header.id]);
  assert.deepEqual(V.normalizeParts(C, make(CIVIC, { parts: ['exhaust_shorty_headers', CLUTCH] })).map(p => [p.instanceId, p.id, p.engineFit && p.engineFit.layout]), [[null, 'exhaust_shorty_headers', 'I4'], [null, CLUTCH, null]]);
});
test('5. architecture rules: layout, valvetrain, rotary and induction', () => {
  const gone = (car, from, parts, to) => moved(V.quoteEngineSwap(C, make(car, { engineId: from, parts }), to)).sort();
  assert.deepEqual(gone(CIVIC, null, ['exhaust_shorty_headers', 'internals_forged_pistons'], K24), [], 'I4 dohc to I4 dohc keeps them');
  assert.deepEqual(gone(MUSTANG, LS, ['exhaust_shorty_headers'], COYOTE), ['exhaust_shorty_headers'], 'pushrod V8 to dohc V8');
  assert.match(mod(V.quoteEngineSwap(C, make(MUSTANG, { engineId: LS, parts: ['exhaust_shorty_headers'] }), COYOTE), 'architecture_replacement').message, /^Needs V8 DOHC headers \(V8 OHV headers removed\)$/);
  assert.deepEqual(gone(MUSTANG, LS, ['turbo_kt_55_pro_mod_lite', 'exhaust_4in_downpipe_catless', 'fuel_850cc_injector_set'], HELLCAT), ['exhaust_4in_downpipe_catless', 'turbo_kt_55_pro_mod_lite'], 'same V8 family, but turbo to supercharged');
  assert.deepEqual(gone(MIATA, null, ['internals_forged_pistons', 'internals_stage_1_cam'], 'eng_26b'), ['internals_forged_pistons', 'internals_stage_1_cam']);
  assert.deepEqual(gone(FD, null, ['rotary_dowel_kit', 'ignition_iridium_spark_plugs'], LS), ['ignition_iridium_spark_plugs', 'rotary_dowel_kit']);
  assert.deepEqual(gone(MUSTANG, null, ['supercharger_rb_2_3_roots', 'supercharger_blower_pulley_4pct'], LS), ['supercharger_blower_pulley_4pct', 'supercharger_rb_2_3_roots']);
  // A turbo kit bought for a factory-supercharged car stays when nothing about the engine changes.
  const srt = 'dodge_challenger_srt_hellcat_lc_2015';
  assert.equal(V.computeChassisSpecs(C, make(srt, { parts: ['turbo_kt_55_pro_mod_lite'] })).weight.partsDeltaLb, partRow('turbo_kt_55_pro_mod_lite').weight_lb);
  for (const sub of V.ENGINE_BOUND_SUBCATEGORIES) assert.ok(PD.parts.some(p => p.subcategory === sub), sub);
});
test('5. nothing incompatible stays active after any swap, and every recommendation really fits', () => {
  for (const car of [CIVIC, MUSTANG, FD, R8]) for (const e of SW.engines.filter(e => e.layout !== 'Electric')) {
    const start = make(car, { parts: car === FD ? ['rotary_dowel_kit', 'fuel_550cc_injector_set', 'turbo_44mm_external_wastegate'] : ['exhaust_shorty_headers', 'internals_forged_pistons', 'fuel_550cc_injector_set', 'intake_ported_stock_manifold', 'fuel_e85_flex_fuel_kit', ...KEEP] }), r = swap(start, e.id);
    assert.equal(r.vehicle.build.parts.length + r.garage.ownedParts.length, start.build.parts.length, 'no part is lost');
    const v = F.validateBuild(C.fit, { car, engine: e.id, parts: ids(r.vehicle.build.parts) });
    assert.equal(v.ok, true, `${car} ${e.id} ${JSON.stringify(v.diagnostics)}`);
    for (const m of r.quote.supportingMods.filter(m => m.kind !== 'drivetrain_torque')) for (const c of m.candidates.filter(c => c.fitsNow !== false)) {
      const row = partRow(c.id), parts = ids(r.vehicle.build.parts).filter(id => F.slotKey(partRow(id)) !== F.slotKey(row));
      assert.ok(F.validateBuild(C.fit, { car, engine: e.id, parts: [...parts, c.id] }).active.includes(c.id), `${car} ${e.id} ${c.id}`);
    }
  }
});
test('5. support checks: rules apply over stock power only, read the active hardware, and show what the catalog cannot meet', () => {
  const kinds = q => q.supportingMods.map(m => m.kind), ready = make(CIVIC, { parts: ['cooling_triple_pass_race_radiator', 'fuel_dual_in_tank_pumps', 'ecu_tuned_stock_ecu'] }), q = V.quoteEngineSwap(C, ready, HELLCAT);
  for (const k of ['cooling_support', 'fuel_support', 'ecu_support']) assert.ok(!kinds(q).includes(k), k);
  assert.ok(!kinds(V.quoteEngineSwap(C, make(GIULIA), B18)).some(k => /cooling|fuel/.test(k)), '195 hp in a 505 hp car');
  // The same pump supports less on E85: 868 hp still covers 814, the smaller one does not reach it.
  const e85 = parts => mod(V.quoteEngineSwap(C, make(CIVIC, { parts }), HELLCAT), 'fuel_support');
  assert.equal(e85(['fuel_dual_in_tank_pumps', 'fuel_e85_flex_fuel_kit']), undefined); assert.equal(e85(['fuel_single_high_flow_in_tank_pump', 'fuel_e85_flex_fuel_kit']).current.hpSupport, 492);
  assert.equal(e85(['fuel_dual_in_tank_pumps', 'fuel_methanol_fuel_conversion']).current.hpSupport, Math.floor(1128 / 2.2));
  const w16 = mod(V.quoteEngineSwap(C, make(MUSTANG), W16), 'cooling_support');
  assert.equal(w16.required.radiatorTier, 6); assert.match(w16.message, /No radiator in the catalog/); assert.deepEqual(w16.candidates.map(c => [c.id, c.meetsRequirement]), [['cooling_dual_radiator_kit', false]]);
  assert.equal(mod(V.quoteEngineSwap(C, make(CIVIC), 'eng_1uz'), 'fuel_support').required.hpSupport, 299, 'no rounding error in 260 x 1.15');
});

// ---------- 6. owned engines ----------
const spec = engRow(LS), crate = (o = {}) => ({ instanceId: 'item-7', itemId: LS, kind: 'engines', name: spec.game_name, rarity: 'legendary', finishId: 'neon', finish: 'neon', serial: '#007/25', modifier: M.rollModifier(spec, 'engines', 'legendary', .3, .3), reforgeCount: 0, ...o });
test('6. an owned Crate Motor costs no unit price and keeps its prefix, finish and serial', () => {
  const item = crate(), text = JSON.stringify(item), v = make(MUSTANG), r = swap(v, LS, { ownedEngineItem: item }), on = r.vehicle.build.engineItem;
  assert.ok(item.modifier.label && item.modifier.deltas);
  assert.equal(amount(r.quote, 'unit_price'), 0); assert.equal(r.quote.advertisedTotal, V.quoteEngineSwap(C, v, LS).advertisedTotal - spec.price);
  assert.deepEqual([on.modifier, on.finish, on.finishId, on.serial, on.instanceId, on.engineId], [item.modifier, 'neon', 'neon', '#007/25', 'item-7', LS]); assert.equal(r.receipt.usedInstanceId, 'item-7'); assert.equal(JSON.stringify(item), text);
  const pct = item.modifier.deltas.weightPct || 0, stock = bayRow(MUSTANG).est_stock_engine_weight_lb;
  near(r.quote.chassisAfter.weight.engineDeltaLb, spec.weight_lb * (1 + pct / 100) - stock, .051, 'a lighter crate motor weighs less'); assert.equal(r.quote.chassisAfter.weight.factoryHp, spec.factory_hp, 'no power is computed here');
  // Out to the garage and back in through its garage record.
  const out = swap(r.vehicle, null, {}, r.garage), rec = out.garage.ownedEngines[0];
  assert.deepEqual([out.garage.ownedEngines.length, rec.oemBound, rec.engineItem], [1, false, on]); assert.equal(out.vehicle.build.engineItem, null); assert.equal(out.receipt.charged, 0);
  const fake = { ...rec, engineItem: { ...rec.engineItem, serial: '#001/25' } }, back = swap(out.vehicle, LS, { ownedEngineItem: fake }, out.garage);
  assert.equal(back.vehicle.build.engineItem.serial, '#007/25', 'the garage record wins over an edited copy'); assert.deepEqual(back.garage.ownedEngines.map(e => e.oemBound), [true]);
  assert.equal(V.applyEngineSwap(C, back.garage, out.vehicle, LS, { ownedEngineItem: rec }).code, 'NOT_FOUND'); assert.equal(V.applyEngineSwap(C, out.garage, out.vehicle, K24, { ownedEngineItem: rec }).code, 'OWNED_ITEM_MISMATCH');
});
test('6. the factory engine belongs to its car and cannot be moved or sold', () => {
  const a = make(CIVIC, {}, { seed: 'a' }), b = make(CIVIC, {}, { seed: 'b' }), one = swap(a, K24), oem = one.garage.ownedEngines[0];
  assert.notEqual(a.identity.instanceId, b.identity.instanceId);
  assert.deepEqual([oem.engineId, oem.originCarId, oem.layout, oem.factoryHp, oem.oemBound, oem.originInstanceId, oem.sellPrice], [null, CIVIC, 'I4', 160, true, a.identity.instanceId, 0]);
  const other = swap(b, B18).vehicle;
  assert.deepEqual([V.applyEngineSwap(C, one.garage, other, null, { ownedEngineItem: oem }).code, V.quoteEngineSwap(C, other, null, { ownedEngineItem: oem }).diagnostics[0].code], ['OEM_ENGINE_BOUND', 'OEM_ENGINE_BOUND']);
  const sale = V.sellOwnedEngine(one.garage, oem.ownedId, C);
  assert.deepEqual([sale.ok, sale.code, sale.proceeds], [false, 'OEM_ENGINE_BOUND', 0]); assert.equal(sale.garage, one.garage); assert.equal(V.sellOwnedEngine(one.garage, 'nope', C).code, 'NOT_FOUND');
  const back = swap(one.vehicle, null, {}, one.garage);
  assert.deepEqual(back.garage.ownedEngines.map(e => e.engineId), [K24]); assert.deepEqual(back.vehicle.build, a.build); assert.equal(back.quote.advertisedTotal, 0); assert.deepEqual(back.quote.chassisAfter, V.computeChassisSpecs(C, a));
  const sold = V.sellOwnedEngine(back.garage, back.garage.ownedEngines[0].ownedId, C);
  assert.deepEqual([sold.ok, sold.proceeds, sold.garage.ownedEngines.length], [true, Math.round(engRow(K24).price * .7), 0]); assert.equal(back.garage.ownedEngines[0].sellPrice, sold.proceeds); assert.equal(back.garage.ownedEngines.length, 1);
});
test('6. swap to swap keeps both engines, never reuses ids, and restoring without the garage record is flagged', () => {
  let { garage, vehicle } = swap(make(CIVIC), K24); const seen = new Set([garage.ownedEngines[0].ownedId]);
  for (const id of [HELLCAT, B18, LS]) { ({ garage, vehicle } = swap(vehicle, id, {}, garage)); seen.add(garage.ownedEngines[garage.ownedEngines.length - 1].ownedId); }
  assert.deepEqual(garage.ownedEngines.map(e => e.engineId), [null, K24, HELLCAT, B18]); assert.equal(seen.size, 4);
  const lost = V.applyEngineSwap(C, null, vehicle, null); assert.equal(lost.ok, true); assert.ok(codes(lost.quote).includes('OEM_NOT_IN_GARAGE'));
  const same = V.applyEngineSwap(C, { cash: 3 }, make(CIVIC), null); assert.deepEqual([same.ok, same.quote.noChange, same.garage.ownedEngines.length, same.garage.cash, same.receipt.charged], [true, true, 0, 3, 0]);
});

// ---------- 7. electric ----------
test('7. electric cars and drive units are locked', () => {
  const ev = make(TESLA);
  for (const e of SW.engines) { const r = V.applyEngineSwap(C, null, ev, e.id); assert.deepEqual([r.ok, r.code], [false, 'EV_CHASSIS_LOCKED']); }
  for (const t of SW.transmission_swaps) assert.equal(V.applyTransmissionSwap(C, null, ev, t.id).code, 'EV_FIXED_GEAR');
  for (const c of CD.cars.filter(c => c.id !== TESLA)) assert.equal(V.applyEngineSwap(C, null, make(c.id), EV_UNIT).code, 'EV_ENGINE_LOCKED');
  assert.equal(V.quoteEngineSwap(C, ev, null).ok, true); assert.equal(V.quoteTransmissionSwap(C, ev, null).ok, true); assert.equal(V.toRaceOverrides(C, ev).transFamily, 'ev');
});

// ---------- 8. parts around the gearbox ----------
test('8. manual clutch and flywheel return to the garage on an automatic, with a converter suggested', () => {
  const v = make(MIATA, { parts: [CLUTCH, FLYWHEEL, 'drivetrain_clutch_type_lsd'] }), r = gear(v, 'trans_th400'), clutch = mod(r.quote, 'driveline_replacement', 'clutch');
  assert.deepEqual(r.vehicle.build.parts, ['drivetrain_clutch_type_lsd']); assert.deepEqual(ids(r.garage.ownedParts), [CLUTCH, FLYWHEEL]); assert.deepEqual(r.quote.movedToGarageParts.map(p => p.code), ['WRONG_TRANS', 'WRONG_TRANS']);
  assert.deepEqual(ids(clutch.candidates), [CONVERTER]); assert.deepEqual([clutch.fromFamily, clutch.toFamily], ['manual', 'auto']); assert.deepEqual(mod(r.quote, 'driveline_replacement', 'flywheel').candidates, []);
  assert.deepEqual(moved(V.quoteTransmissionSwap(C, v, 'trans_t56')), [], 'manual to manual keeps them');
  const auto = { ...r.vehicle, build: { ...r.vehicle.build, parts: [CONVERTER] } }, back = gear(auto, null, {}, r.garage);
  assert.deepEqual(back.vehicle.build.parts, []); assert.ok(ids(mod(back.quote, 'driveline_replacement', 'clutch').candidates).includes(CLUTCH));
});
test('8. gear sets and the dual-clutch upgrade give way to a complete gearbox', () => {
  const dct = CD.cars.find(c => c.trans_type === 'dct').id;
  for (const [car, part] of [[MIATA, CLOSE], [MIATA, DRAG_SET], [dct, DCT_UP], [dct, CLOSE]]) for (const box of ['trans_t56', 'trans_powerglide']) {
    const v = make(car, { parts: [part] }), r = gear(v, box);
    assert.equal(V.toRaceOverrides(C, v).torqueCapacityLbft, partRow(part).stats.torque_capacity_lbft, 'active before');
    assert.deepEqual([r.vehicle.build.parts, ids(r.garage.ownedParts), r.quote.movedToGarageParts[0].code], [[], [part], 'SUPERSEDED_BY_GEARBOX']);
    assert.deepEqual(ids(mod(r.quote, 'driveline_replacement', 'transmission').candidates), box === 'trans_powerglide' ? [BRAKE] : []);
  }
});
test('8. the transbrake works beside a swapped automatic and leaves with it', () => {
  for (const id of ['trans_th400', 'trans_powerglide', 'trans_lenco']) {
    const on = gear(make(MIATA), id), v = { ...on.vehicle, build: { ...on.vehicle.build, parts: [BRAKE, CONVERTER] } }, o = V.toRaceOverrides(C, v);
    assert.equal(V.computeChassisSpecs(C, v).weight.partsDeltaLb, partRow(BRAKE).weight_lb + partRow(CONVERTER).weight_lb, 'both are active');
    assert.deepEqual([o.transmissionId, o.gearRatios, o.torqueCapacityLbft, o.transbrakeAllowed], [id, transRow(id).gear_ratios, transRow(id).torque_capacity_lbft, true]);
    assert.deepEqual(moved(V.quoteTransmissionSwap(C, v, 'trans_4l80e')), [], 'automatic to automatic keeps it'); assert.deepEqual(moved(V.quoteEngineSwap(C, v, LS)), []);
    for (const next of ['trans_t56', 'trans_dogbox', null]) { const r = gear(v, next, {}, on.garage); assert.deepEqual(r.vehicle.build.parts, []); assert.deepEqual(ids(r.garage.ownedParts).sort(), [CONVERTER, BRAKE].sort()); }
  }
  assert.deepEqual(['auto', 'manual', 'dct', 'ev'].map(V.canFitTransbrake), [true, false, false, false]);
  const dct = CD.cars.find(c => c.trans_type === 'dct').id;
  for (const car of [MIATA, dct]) assert.equal(V.computeChassisSpecs(C, make(car, { parts: [BRAKE] })).weight.partsDeltaLb, 0, 'inactive on a factory manual or dual-clutch');
});

// ---------- 9. chassis numbers ----------
test('9. weight, balance, suspension and aero move the right way', () => {
  const stock = V.computeChassisSpecs(C, make(FOX)), heavy = V.computeChassisSpecs(C, make(FOX, { engineId: DIESEL })), parts = ['suspension_track_coilovers', 'weight_reduction_carbon_fiber_hood', 'chassis_carbon_trunk', 'chassis_battery_relocation'], low = V.computeChassisSpecs(C, make(FOX, { parts })), row = carRow(FOX), bay = bayRow(FOX);
  const extra = 1100 - bay.est_stock_engine_weight_lb;
  assert.equal(heavy.weight.engineDeltaLb, extra); assert.equal(heavy.weight.totalWeightLb, row.curb_weight_lb + extra); near(heavy.balance.engineBiasDeltaPct, extra / row.curb_weight_lb * 35, .0051); assert.ok(heavy.balance.frontPct > stock.balance.frontPct + 5);
  assert.equal(low.weight.partsDeltaLb, 1 - 22 - 18); near(low.balance.partsBiasPct, -.5 + .45 - 1, 1e-9); near(low.balance.frontPct, stock.balance.frontPct - 1.05, .011);
  assert.deepEqual([low.suspension.frontHz, low.suspension.rearHz, low.suspension.rideHeightDropMm], [2.1, 2.15, 25]); near(low.suspension.staticFrontSagMm, 9806.65 / (2 * Math.PI * 2.1) ** 2, .051); assert.ok(low.suspension.staticFrontSagMm < stock.suspension.staticFrontSagMm);
  assert.equal(low.aero.rideDropReductionPct, 3); near(low.aero.cdA, stock.aero.cdA * .97, 1e-4); near(stock.aero.cdA, .31 * 2.06, 1e-4); assert.ok(low.balance.cgHeightM < stock.balance.cgHeightM);
  assert.equal(stock.weight.hpPer1000Lb, Math.round(row.factory_hp / row.curb_weight_lb * 1e4) / 10);
  // A heavier engine behind the seats moves weight back, and a mid-mounted one does so even in a front-engine car.
  for (const [car, id] of [[R8, 'eng_godzilla'], [GT3, HELLCAT], [FOX, W16]]) assert.ok(V.computeChassisSpecs(C, make(car, { engineId: id })).balance.engineBiasDeltaPct < 0, car);
  const box = V.computeChassisSpecs(C, make(FOX, { transmissionId: 'trans_4l80e' }));
  assert.deepEqual([box.weight.transDeltaLb, box.weight.stockTransWeightLb, box.weight.currentTransWeightLb], [131, 105, 236]); assert.ok(box.balance.transBiasDeltaPct > 0 && box.balance.transBiasDeltaPct < .6);
  assert.deepEqual([stock.weight.proposed, stock.aero.proposed], [true, true]);
});
test('9. a part that does nothing adds no weight', () => {
  const row = carRow(CIVIC); assert.equal(row.factory_tier, 1);
  const s = V.computeChassisSpecs(C, make(CIVIC, { parts: ['suspension_street_coilovers', 'nitrous_bottle_heater'] }));
  assert.deepEqual([s.weight.partsDeltaLb, s.suspension.kitId, s.aero.rideDropReductionPct], [0, 'stock', 0]);
});

// ---------- 10. identity ----------
const EDITION = { id: 'ed_founders', label: 'Founders', serialNumber: 7, cap: 25 }, RED = { id: 'ember_red', label: 'Ember Red' };
test('10. identity is frozen, deterministic, and numbered like Branch 09', () => {
  const v = V.createVehicleInstance(C, CIVIC, { seed: 5, owner: 'Ana', edition: EDITION, originalFinish: RED, createdAt: '2026-12-22', origin: 'crate' }), again = V.createVehicleInstance(C, CIVIC, { seed: 5, owner: 'Ana', edition: EDITION, originalFinish: RED, createdAt: '2026-12-22', origin: 'crate' });
  assert.deepEqual(v, again); assert.notEqual(V.createVehicleInstance(C, CIVIC, { seed: 6 }).identity.vin, v.identity.vin);
  assert.ok([v.identity, v.identity.edition, v.identity.originalFinish].every(Object.isFrozen)); assert.throws(() => { v.identity.vin = 'x'; }, TypeError); assert.throws(() => { v.identity.edition.serialNumber = 1; }, TypeError);
  assert.equal(v.identity.edition.serialTag, '#007/25'); assert.deepEqual(v.provenance.history, [{ kind: 'minted', owner: 'Ana', at: '2026-12-22', note: null }]);
  assert.deepEqual(v.build, { engineId: null, engineItem: null, transmissionId: null, transItem: null, parts: [], tune: {} });
  assert.equal(V.createVehicleInstance(C, CIVIC, { edition: { id: 'e', serialNumber: 120, cap: 500 } }).identity.edition.serialTag, '#120/500');
  assert.deepEqual([V.createVehicleInstance(C, CIVIC, { instanceId: 'x1', vin: 'V1' }).identity.instanceId, V.createVehicleInstance(C, CIVIC, { instanceId: 'x1', vin: 'V1' }).identity.vin], ['x1', 'V1']);
  for (const bad of [{ serialNumber: 0 }, { serialNumber: 26 }, { serialNumber: 1.5 }, { cap: null }, { id: '' }]) throwsCode(() => V.createVehicleInstance(C, CIVIC, { edition: { ...EDITION, ...bad } }), 'INVALID_EDITION');
  throwsCode(() => V.createVehicleInstance(C, 'nope'), 'UNKNOWN_CAR'); assert.ok(!Object.isFrozen(EDITION) && !Object.isFrozen(RED), 'inputs are not frozen');
});
test('10. repaint and restore change the paint only', () => {
  const v = make(CIVIC, {}, { edition: EDITION, originalFinish: RED }), blue = V.repaintVehicle(v, { id: 'blue' }, { at: 'd1' }), back = V.restoreOriginalFinish(blue);
  assert.deepEqual([v.visual.isOriginalPaint, blue.visual.isOriginalPaint, back.visual.isOriginalPaint], [true, false, true]); assert.equal(blue.identity, v.identity); assert.deepEqual(back.visual.paint, RED); assert.equal(blue.identity.edition.serialTag, '#007/25');
  assert.equal(V.repaintVehicle(blue, { id: 'ember_red' }).visual.isOriginalPaint, true); assert.equal(v.provenance.history.length, 1); assert.equal(blue.provenance.history[1].kind, 'repaint');
  const text = V.createVehicleInstance(C, CIVIC, { originalFinish: 'White' }); assert.deepEqual([V.repaintVehicle(text, 'Black').visual.isOriginalPaint, V.repaintVehicle(text, 'White').visual.isOriginalPaint], [false, true]); throwsCode(() => V.repaintVehicle(v, ''), 'INVALID_PAINT');
});
test('10. records keep the best run and the setup that made it, across swaps', () => {
  const v = make(CIVIC), first = V.recordRun(v, { et: 15.9, trapMph: 89.6, sixtyFt: 2.4 }, C, { at: 'd1' }), built = gear(swap(first, HELLCAT, { ownedEngineItem: crate({ itemId: HELLCAT }) }).vehicle, 'trans_th400').vehicle;
  const second = V.recordRun(built, { et: 10.8, trapMph: 131, sixtyFt: 2.6 }, C, { at: 'd2' }), dyno = V.recordRun(second, { peakHp: 640, peakTqLbft: 590 }, C, { at: 'd3' }), slow = V.recordRun(dyno, { et: 12, trapMph: 120, peakHp: 100 }, C, { at: 'd4' }), t = slow.telemetry, r = t.records;
  assert.deepEqual([t.stripPasses, t.dynoPulls, t.odometerMiles], [3, 1, .75]); assert.deepEqual([r.bestEt.value, r.bestTrapMph.value, r.bestSixtyFt.value, r.peakHp.value, r.peakTqLbft.value], [10.8, 131, 2.4, 640, 590]);
  assert.deepEqual([r.bestSixtyFt.snapshot.engineId, r.bestSixtyFt.snapshot.recordedAt, r.bestSixtyFt.snapshot.weightLb], [null, 'd1', carRow(CIVIC).curb_weight_lb]);
  assert.deepEqual([r.bestEt.snapshot.engineId, r.bestEt.snapshot.transmissionId, r.bestEt.snapshot.transName, r.bestEt.snapshot.recordedAt], [HELLCAT, 'trans_th400', transRow('trans_th400').item_name, 'd2']);
  assert.ok(r.bestEt.snapshot.engineName.endsWith(engRow(HELLCAT).item_name)); assert.equal(r.bestEt.snapshot.weightLb, V.computeChassisSpecs(C, built).weight.totalWeightLb); assert.deepEqual(slow.build, built.build, 'no wear, nothing on the car changes');
  const short = V.recordRun(v, { et: 9.9, trapMph: 75, distanceFt: 660, sixtyFt: 2.3 }, C).telemetry; assert.deepEqual([short.records.bestEt, short.records.bestSixtyFt.value, short.odometerMiles], [null, 2.3, .125], 'an eighth mile is no quarter-mile record');
  assert.deepEqual(V.recordRun(v, { et: NaN, trapMph: -4, kind: 'strip' }, C).telemetry.records, v.telemetry.records); assert.equal(V.recordRun(v, { miles: 12.5 }, C).telemetry.odometerMiles, 12.5); assert.equal(v.telemetry.stripPasses, 0);
});
test('10. transfers only add history, and the public card hides what it should', () => {
  const v = make(CIVIC, {}, { edition: EDITION }), two = V.transferVehicle(V.transferVehicle(v, 'Ben', { at: 'd1', note: 'sold' }), 'Cleo'), p = two.provenance;
  assert.deepEqual([p.originalOwner, p.currentOwner, p.transferCount, p.history.map(h => h.kind)], ['Ana', 'Cleo', 2, ['minted', 'transfer', 'transfer']]); assert.deepEqual(p.history[1], { kind: 'transfer', from: 'Ana', to: 'Ben', at: 'd1', note: 'sold' }); assert.equal(two.identity, v.identity); assert.equal(v.provenance.history.length, 1);
  throwsCode(() => V.transferVehicle(two, 'Cleo'), 'INVALID_OWNER'); throwsCode(() => V.transferVehicle(two, ' '), 'INVALID_OWNER');
  const built = swap(two, LS, { ownedEngineItem: crate() }).vehicle, card = V.publicProvenanceCard(built, C); sound(card);
  assert.deepEqual([card.carId, card.carName, card.vin, card.serialTag, card.originalOwner, card.currentOwner, card.transferCount, card.isOriginalPaint], [CIVIC, carRow(CIVIC).game_name, v.identity.vin, '#007/25', 'Ana', 'Cleo', 2, true]);
  assert.equal(card.currentBuildLabel, `${crate().modifier.label} ${spec.item_name} · Factory 5MT`); assert.ok(!JSON.stringify(card).includes(v.identity.instanceId));
  const hidden = V.publicProvenanceCard({ ...built, provenance: { ...built.provenance, visibility: 'private' } }, C); assert.deepEqual([hidden.vin, hidden.currentOwner, hidden.originalOwner, hidden.serialTag], [null, null, null, '#007/25']);
});
test('10. saving and loading keeps everything, and freezes identity again', () => {
  const v = V.recordRun(swap(make(CIVIC, { parts: [{ instanceId: 'p1', id: 'exhaust_shorty_headers', engineFit: { layout: 'I4', cylinders: 4, valvetrain: 'dohc', aspiration: 'NA' } }, CLUTCH] }, { edition: EDITION, originalFinish: RED }), K24).vehicle, { et: 14 }, C), text = V.serializeVehicle(v), back = V.hydrateVehicle(text);
  assert.deepEqual(back, v); assert.ok(Object.isFrozen(back.identity) && Object.isFrozen(back.identity.edition)); assert.equal(back.build.parts[0].engineFit.layout, 'I4'); assert.equal(V.serializeVehicle(back), text);
  const raw = JSON.parse(text), again = V.hydrateVehicle(raw); assert.deepEqual(again, v); assert.ok(!Object.isFrozen(raw.identity), 'the parsed input is not frozen');
  const old = V.hydrateVehicle({ identity: { instanceId: 'i', carId: CIVIC, originalFinish: RED }, build: {} }); sound(old); assert.equal(old.telemetry.records.bestEt, null); assert.equal(V.computeChassisSpecs(C, old).weight.totalWeightLb, 2300);
  for (const bad of ['{', 'null', '{}', 7]) throwsCode(() => V.hydrateVehicle(bad), 'INVALID_VEHICLE');
});
test('11. no call mutates the catalog, the garage, the vehicle or the options', () => {
  const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  const v = freeze(make(CIVIC, { parts: [...I4_TURBO, CLUTCH, FLYWHEEL] })), r = swap(v, HELLCAT, freeze({ ownedEngineItem: crate({ itemId: HELLCAT }) }), freeze({ ownedParts: [], cash: 9 })), g = freeze(r.garage), car = freeze(r.vehicle);
  const t = gear(car, 'trans_powerglide', freeze({}), g); freeze(t); swap(t.vehicle, null, freeze({}), t.garage); gear(t.vehicle, null, freeze({}), t.garage);
  V.repaintVehicle(car, 'x'); V.recordRun(car, freeze({ et: 11 }), C); V.transferVehicle(car, 'Ben'); V.publicProvenanceCard(car, C); V.computeChassisSpecs(C, car); V.sellOwnedEngine(swap(t.vehicle, null, {}, t.garage).garage, 'x', C);
  assert.equal(t.garage.cash, 9); assert.equal(JSON.stringify(RAW), rawBefore);
  const a = swap(v, HELLCAT); a.vehicle.build.parts.push('x'); a.garage.ownedParts[0].engineFit.layout = 'zz'; a.quote.chassisBefore.weight.stockCurbLb = 0; assert.deepEqual(swap(v, HELLCAT).garage.ownedParts[0].engineFit.layout, 'I4');
});

let failed = 0, ran = 0;
for (const [name, fn] of tests) {
  if (only && !name.includes(only)) continue;
  ran++;
  try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.stack).split('\n').slice(0, 16).join('\n     ')}`); }
}
console.log(`\n${ran - failed}/${ran} vehicle tests passed`);
process.exitCode = failed || !ran ? 1 : 0;
