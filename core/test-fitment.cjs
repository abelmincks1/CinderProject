// Run from anywhere: node core/test-fitment.cjs
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), data = f => JSON.parse(fs.readFileSync(path.join(root, 'game/data', f), 'utf8'));
const F = require('./fitment.js');
const PD = data('parts_database.json'), CD = data('car_database.json'), SW = data('engine_swaps.json');
const DATA = { ...PD, cars: CD.cars, engines: SW.engines, car_bay_map: SW.car_bay_map, factory_baseline: CD.factory_baseline };
const untouched = JSON.stringify(DATA), K = F.normalizeCatalog(DATA);

const tests = [], test = (name, fn) => tests.push([name, fn]);
const SWAP_IDS = {
  B18: 'eng_kaze_i4_1_8l_na', K24: 'eng_kaze_i4_2_4l_na', SR20: 'eng_kaze_i4_2_0l_t_mk2', '4G63': 'eng_kaze_i4_2_0l_t_mk3',
  EJ25: 'eng_kaze_flat_4_2_5l_t', '1JZ': 'eng_kaze_i6_2_5l_t', RB26: 'eng_kaze_i6_2_6l_tt', '2JZ': 'eng_kaze_i6_3_0l_tt',
  B58: 'eng_kaze_i6_3_0l_t', J35: 'eng_kaze_v6_3_5l_na', VR38: 'eng_kaze_v6_3_8l_tt', '13B': 'eng_kaze_rotary_r2_1_3l_st',
  LS: 'eng_thunder_v8_6_2l_na', LT4: 'eng_thunder_v8_6_2l_sc', HEMI: 'eng_thunder_v8_6_2l_sc_mk2', Coyote: 'eng_thunder_v8_5_0l_na',
  Voodoo: 'eng_thunder_v8_5_2l_na', N54: 'eng_alpen_i6_3_0l_tt', 'TESRA EV': 'eng_thunder_dual_motor_motor_ev',
  '1UZ': 'eng_1uz', Barra: 'eng_barra', Godzilla: 'eng_godzilla', F20C: 'eng_f20c', '6BT': 'eng_6bt', Busa: 'eng_busa',
  SBC: 'eng_sbc', 'F1 V10': 'eng_f1_v10', 'CGT V10': 'eng_cgt_v10', '26B': 'eng_26b', W16: 'eng_w16', L539: 'eng_l539'
};
const swapId = name => SWAP_IDS[name] || SW.engines.find(e => e.game_name === name || e.id === name).id;
const B = (car, parts = [], engine = null) => ({ car, engine: engine && swapId(engine), parts });
const V = (car, parts, engine, opts) => F.validateBuild(K, B(car, parts, engine), opts);
const codes = v => v.diagnostics.map(d => d.code), codeOf = (v, id) => (v.diagnostics.find(d => d.part_id === id) || {}).code;
const sorted = a => [...a].sort();
// catalog with extra or changed rows, for rules the shipped data cannot trigger
const withParts = (...extra) => F.normalizeCatalog({ ...DATA, parts: [...PD.parts, ...extra] });
const like = (id, o) => ({ ...PD.parts.find(p => p.id === id), ...o });

const MIATA = 'mazda_mx_5_miata_na_1990', C7 = 'chevrolet_corvette_z06_c7_2015', R32 = 'nissan_skyline_gt_r_r32_1989', FC = 'mazda_rx_7_turbo_ii_fc3s_1986',
  RX8 = 'mazda_rx_8_se3p_2004', S13 = 'nissan_240sx_silvia_s13_1989', TESLA = 'tesla_model_s_plaid_gen1_2021', CIVIC = 'honda_civic_si_hatch_eg_1992',
  MUSTANG = 'ford_mustang_gt_s550_2018', SUPRA = 'toyota_supra_turbo_a80_1993', M3 = 'bmw_m3_e46_2001';
const TURBO = 'turbo_kt_35_sport', TWIN = 'turbo_twin_parallel_kit_kt_35_x2', ROOTS = 'supercharger_rb_2_3_roots', CENTRI = 'supercharger_cf_2_street_head_unit',
  HEADER = 'exhaust_long_tube_header_1_7_8in', CAI = 'intake_cold_air_intake', BOV = 'turbo_atmospheric_race_blow_off', TB = 'intake_90mm_throttle_body',
  ITB = 'intake_individual_throttle_bodies_kit', TOP = 'intercooler_top_mount_intercooler', RAM = 'intake_carbon_ram_air_box', JDM = 'intake_jdm_twin_intake',
  GEARS = 'supercharger_step_up_gears_10pct', PULLEY = 'supercharger_blower_pulley_12pct', HOOD = 'weight_reduction_carbon_fiber_hood', TRUNK = 'chassis_carbon_trunk',
  TRANSBRAKE = 'drivetrain_pro_auto_transbrake', CLUTCH = 'drivetrain_stage_2_ceramic_clutch', CONVERTER = 'drivetrain_high_stall_converter_auto',
  EBC = 'turbo_electronic_boost_controller', FMIC = 'intercooler_front_mount_3in_core',
  BOOST_CAM = 'internals_turbo_specific_cam_low_overlap', TIRE = 'tires_max_performance_summer_275';

// ---------- slots (bug 1) ----------
test('slotKey joins induction and splits weight reduction', () => {
  for (const s of ['single_turbo', 'multi_turbo', 'supercharger_kit']) assert.equal(F.slotKey({ subcategory: s }), 'induction');
  assert.equal(F.slotKey({ subcategory: 'weight_reduction', slot: 'hood' }), 'weight_reduction:hood');
  assert.equal(F.slotKey({ subcategory: 'header' }), 'header');
  for (const p of PD.parts) assert.equal(F.slotKey(p), F.slotKey(K.parts[p.id]));
});
test('turbo and supercharger replace each other', () => {
  const start = B(MUSTANG, [TURBO, HOOD, CAI]), sc = F.swapPart(K, start, ROOTS);
  assert.deepEqual(sc.parts, [HOOD, CAI, ROOTS]);
  assert.deepEqual(F.swapPart(K, sc, TWIN).parts, [HOOD, CAI, TWIN]);
  assert.deepEqual(start.parts, [TURBO, HOOD, CAI]);
  const both = V(MUSTANG, [TURBO, ROOTS]), d = both.diagnostics[0];
  assert.equal(both.ok, false);
  assert.deepEqual([d.code, d.part_id, d.slot, d.severity, d.conflicts_with], ['DUPLICATE_SLOT', TURBO, 'induction', 'hard', ROOTS]);
});
test('hood and trunk are separate; hood replaces hood', () => {
  const b = F.swapPart(K, B(MIATA, [HOOD]), TRUNK);
  assert.deepEqual(b.parts, [HOOD, TRUNK]);
  assert.equal(F.validateBuild(K, b).ok, true);
  assert.deepEqual(F.swapPart(K, b, 'chassis_fiberglass_cowl_hood').parts, [TRUNK, 'chassis_fiberglass_cowl_hood']);
});
test('swapPart keeps other build fields and rejects unknown parts with a code', () => {
  assert.equal(F.swapPart(K, { ...B(MIATA), boost: 9 }, HOOD).boost, 9);
  assert.throws(() => F.swapPart(K, B(MIATA), 'nope'), e => e instanceof F.FitmentError && e.code === 'UNKNOWN_PART' && e.diagnostic.part_id === 'nope');
});


// ---------- accessories that lose their host (QA M2) ----------
const SCOOP = 'supercharger_scoop_hat_drag_kit', CRANK = 'supercharger_crank_pulley_5pct', GATE = 'turbo_44mm_external_wastegate', DOWNPIPE = 'exhaust_3in_downpipe_catless',
  MANIFOLD = 'turbo_tubular_equal_length_manifold', NOS = 'nitrous_wet_plate_150_shot', NOS_CTRL = 'nitrous_progressive_controller', NOS_HEAT = 'nitrous_bottle_heater';
const frozen = b => Object.freeze({ ...b, parts: Object.freeze([...b.parts]) });
const swapped = (car, parts, id, engine) => F.swapPart(K, frozen(B(car, parts, engine)), id);
test('swapping the power adder drops the accessories only the old one hosted', () => {
  const centriAcc = [HOOD, PULLEY, CRANK, GEARS, CAI], pdAcc = [HOOD, PULLEY, CRANK, SCOOP, CAI], turbo = [BOV, GATE, EBC, DOWNPIPE, MANIFOLD, CAI, FMIC];
  for (const kit of [TURBO, TWIN]) {
    const b = swapped(MUSTANG, [CENTRI, ...centriAcc], kit);
    assert.deepEqual(b.parts, [HOOD, CAI, kit]);
    assert.equal(F.validateBuild(K, b).ok, true);
    const p = swapped(MUSTANG, [ROOTS, ...pdAcc], kit);
    assert.deepEqual(p.parts, [HOOD, CAI, kit]);
    assert.equal(F.validateBuild(K, p).ok, true);
  }
  assert.equal(codeOf(V(MUSTANG, [CENTRI, SCOOP]), SCOOP), 'MISSING_HOST');
  const roots = swapped(MUSTANG, [TURBO, ...turbo], ROOTS), centri = swapped(MUSTANG, [TURBO, ...turbo], CENTRI);
  assert.deepEqual([roots.parts, centri.parts], [[CAI, FMIC, ROOTS], [BOV, CAI, FMIC, CENTRI]]);
  assert.deepEqual([F.validateBuild(K, roots).ok, F.validateBuild(K, centri).ok], [true, true]);
  assert.deepEqual(swapped(MUSTANG, [CENTRI, BOV, GEARS, PULLEY], ROOTS).parts, [PULLEY, ROOTS]);      // both superchargers, only one centrifugal
  assert.deepEqual(swapped(MUSTANG, [CENTRI, BOV], TURBO).parts, [BOV, TURBO]);
  assert.deepEqual(swapped(MUSTANG, [TURBO, ...turbo], TWIN).parts, [...turbo, TWIN]);
});
test('factory induction keeps hosting, and only parts that had a host are dropped', () => {
  assert.deepEqual(swapped(SUPRA, [TURBO, BOV, GATE], ROOTS).parts, [BOV, GATE, ROOTS]);              // the factory engine is turbocharged
  assert.deepEqual(swapped(SUPRA, [TURBO, BOV, GATE], ROOTS, 'LS').parts, [ROOTS]);                   // the swapped one is not
  assert.deepEqual(swapped(MUSTANG, [PULLEY], TURBO).parts, [PULLEY, TURBO]);                          // already without a host: left for validateBuild
  assert.deepEqual(swapped(MUSTANG, [TURBO], PULLEY).parts, [TURBO, PULLEY]);                          // the part asked for is always fitted
  assert.deepEqual(swapped(MUSTANG, ['nope', ROOTS, PULLEY], TURBO).parts, ['nope', TURBO]);
  assert.deepEqual(F.swapPart(K, B('nope', [ROOTS, PULLEY]), TURBO).parts, [PULLEY, TURBO]);           // unknown car: nothing is guessed
});
test('removePart drops the part and what it hosted', () => {
  const b = frozen({ ...B(MUSTANG, [NOS, NOS_CTRL, NOS_HEAT, HOOD]), boost: 9 });
  assert.deepEqual(F.removePart(K, b, NOS), { ...B(MUSTANG, [HOOD]), boost: 9 });
  assert.deepEqual(F.removePart(K, b, HOOD).parts, [NOS, NOS_CTRL, NOS_HEAT]);
  assert.deepEqual(F.removePart(K, b, 'nope'), b);
  assert.deepEqual(F.swapPart(K, b, 'nitrous_wet_100_shot').parts, [NOS_CTRL, NOS_HEAT, HOOD, 'nitrous_wet_100_shot']);
  assert.deepEqual(F.removePart(K, B(MUSTANG, [TURBO, BOV, GATE, CAI]), TURBO).parts, [CAI]);
  assert.deepEqual(F.removePart(K, B(SUPRA, [TURBO, BOV, GATE]), TURBO).parts, [BOV, GATE]);
});

// ---------- which part keeps a contested slot (QA L1) ----------
test('in a contested slot the last part that fits is kept, and the build stays invalid', () => {
  const dup = v => v.diagnostics.filter(d => d.code === 'DUPLICATE_SLOT').map(d => [d.part_id, d.conflicts_with, d.severity]);
  for (const parts of [[TWIN, TURBO, BOV], [TURBO, TWIN, BOV]]) {                                      // the twin kit does not fit a 1.6 L
    const v = V(MIATA, parts);
    assert.deepEqual([v.ok, v.active, v.incompatible, dup(v)], [false, [TURBO, BOV], [], [[TWIN, TURBO, 'hard']]]);
  }
  for (const [a, b] of [[TURBO, ROOTS], [ROOTS, TURBO]]) {                                             // both fit: same survivor as swapPart
    const v = V(MUSTANG, [a, b]);
    assert.deepEqual([v.ok, v.active, dup(v)], [false, F.swapPart(K, B(MUSTANG, [a]), b).parts, [[a, b, 'hard']]]);
  }
  const small = withParts(like(TWIN, { id: 'other_twin' })), none = F.validateBuild(small, B(MIATA, [TWIN, 'other_twin']));
  assert.deepEqual([none.ok, none.active, none.incompatible], [false, [], ['other_twin']]);
  const k = withParts(like(SCOOP, { id: 'hood_scoop', slot: 'hood' }));                                 // needs a blower, so without one it does not count as fitting
  assert.deepEqual([F.validateBuild(k, B(MUSTANG, [HOOD, 'hood_scoop'])).active, F.validateBuild(k, B(MUSTANG, [HOOD, 'hood_scoop', ROOTS])).active], [[HOOD], ['hood_scoop', ROOTS]]);
  assert.deepEqual(codes(V('nope', [TURBO, ROOTS])), ['UNKNOWN_CAR', 'DUPLICATE_SLOT']);
  const p = F.previewEngineSwap(K, B(MIATA, [TURBO, TWIN]), null);
  assert.deepEqual([p.nextBuild.parts, F.validateBuild(K, p.nextBuild).ok], [[TURBO], true]);
});

// ---------- two-phase check (bug 2) ----------
test('an invalid twin turbo on a 1.6 L Miata does not reject a valid header', () => {
  for (const parts of [[TWIN, HEADER], [HEADER, TWIN]]) {
    const v = V(MIATA, parts);
    assert.deepEqual([v.incompatible, v.active, v.boosted, v.has.turbo], [[TWIN], [HEADER], false, false]);
    assert.deepEqual(codes(v), ['WRONG_DISPLACEMENT']);
  }
});
test('a turbo that does fit still blocks the header', () => assert.equal(codeOf(V(MIATA, [TURBO, HEADER]), HEADER), 'TURBO_CONFLICT'));
test('an invalid kit cannot host its accessories or make the engine boosted', () => {
  const v = V(MIATA, [TWIN, BOV, FMIC]);
  assert.deepEqual([codeOf(v, BOV), codeOf(v, FMIC)], ['MISSING_HOST', 'NO_EFFECT']);
  const v8 = V(MUSTANG, [BOOST_CAM]);
  assert.deepEqual([v8.ok, v8.unused, codes(v8)], [true, [BOOST_CAM], ['NO_EFFECT']]);
});
test('the gearbox is settled before gearbox-dependent parts', () => {
  const v = V(S13, [CONVERTER, TRANSBRAKE]);
  assert.deepEqual([v.ok, v.trans_type], [true, 'auto']);
  assert.equal(codeOf(V(S13, [CLUTCH, TRANSBRAKE]), CLUTCH), 'WRONG_TRANS');
  const wrong = V(S13, [CLUTCH, 'drivetrain_dual_clutch_upgrade']);
  assert.deepEqual([wrong.active, wrong.trans_type], [[CLUTCH], 'manual']);
});
test('removing a power adder in the needs step frees what it blocked', () => {
  const k = withParts(like(TURBO, { id: 'strict_turbo', requires_ecu_tier: 3 }));
  const b = B(MUSTANG, ['strict_turbo', HEADER, BOV]);
  assert.deepEqual(F.validateBuild(k, b).incompatible, [HEADER]);
  const v = F.validateBuild(k, b, { enforceEcuTier: true });
  assert.deepEqual([v.active, sorted(v.incompatible), v.boosted], [[HEADER], sorted(['strict_turbo', BOV]), false]);
});

// ---------- strict ids (bugs 3 and 4) ----------
test('repeated parts and stacked slots are rejected and counted once', () => {
  const one = V(MIATA, [HOOD]), twice = V(MIATA, [HOOD, HOOD]), stacked = V(MIATA, [CAI, 'intake_short_ram_intake']);
  assert.deepEqual([twice.ok, codes(twice), twice.weight_lb], [false, ['DUPLICATE_PART'], one.weight_lb]);
  assert.deepEqual([stacked.ok, codes(stacked), stacked.installed], [false, ['DUPLICATE_SLOT'], ['intake_short_ram_intake']]);
});
test('unknown ids, names and bad builds give structured errors, never throws', () => {
  const v = V(MIATA, ['nope', 'Long-Tube Headers', 'constructor', '__proto__', 7, null]);
  assert.equal(v.ok, false);
  assert.deepEqual(codes(v), Array(6).fill('UNKNOWN_PART'));
  for (const d of v.diagnostics) assert.deepEqual([typeof d.part_id, d.slot, d.severity, typeof d.reason], ['string', null, 'hard', 'string']);
  assert.deepEqual(codes(F.validateBuild(K, { car: 'nope', engine: 'nope', parts: [] })), ['UNKNOWN_CAR', 'UNKNOWN_ENGINE']);
  for (const bad of [null, undefined, 5, {}, { car: MIATA }, { car: MIATA, parts: 'x' }]) assert.deepEqual(codes(F.validateBuild(K, bad)), ['INVALID_BUILD']);
});
test('resolveLegacyAliases handles ids, names, aliases and old names, and reports the rest', () => {
  const r = F.resolveLegacyAliases(K, [TURBO, 'Long-Tube Headers', 'Medium Turbo', 'KT-35 Sport', 'nope', null]);
  assert.deepEqual(r.ids, [TURBO, HEADER, TURBO, TURBO]);
  assert.deepEqual(r.resolved.map(x => x.via), ['name', 'alias', 'old_name']);
  assert.deepEqual(r.diagnostics.map(d => [d.code, d.part_id]), [['UNKNOWN_PART', 'nope'], ['UNKNOWN_PART', 'null']]);
  const k = withParts(like(CAI, { id: 'a', name: 'A', aliases: ['Twice'] }), like(CAI, { id: 'b', name: 'B', aliases: ['Twice'] }));
  assert.deepEqual(F.resolveLegacyAliases(k, ['Twice']).diagnostics.map(d => d.code), ['AMBIGUOUS_ALIAS']);
  for (const p of PD.parts) for (const n of [p.name, ...(p.aliases || [])]) assert.deepEqual(F.resolveLegacyAliases(K, [n]).ids, [p.id]);
});

// ---------- unused parts (bug 5) ----------
test('unused parts add no weight', () => {
  for (const id of ['suspension_coilover_street_kit', 'exhaust_axle_back']) {     // one adds weight, one saves it
    const v = V(C7, [id, HOOD]), w = K.parts[id].weight_lb;
    assert.ok(w !== 0);
    assert.deepEqual([v.ok, v.unused, v.installed, v.weight_lb], [true, [id], [id, HOOD], K.cars[C7].curb_weight_lb + K.parts[HOOD].weight_lb]);
    assert.equal(V(MIATA, [id]).weight_lb, K.cars[MIATA].curb_weight_lb + w);        // tier 0 car: the same part counts
  }
});
test('tires no better than the factory set are unused, engine swap or not', () => {
  const k = withParts(like(TIRE, { id: 'weak_tire', stats: { grip_mult: 1.05 } }));
  for (const engine of [null, 'LS']) assert.deepEqual(F.validateBuild(k, B(C7, ['weak_tire'], engine)).unused, ['weak_tire']);
  assert.deepEqual(F.validateBuild(k, B(MIATA, ['weak_tire'])).active, ['weak_tire']);
});
test('a rejected supercharger next to a turbo hosts nothing', () => {
  const v = V(MUSTANG, [CENTRI, TURBO, PULLEY, GEARS]);
  assert.deepEqual([v.has.supercharger, v.has.centrifugal, codeOf(v, PULLEY), codeOf(v, GEARS)], [false, false, 'MISSING_HOST', 'MISSING_HOST']);
});
test('an unused part enables nothing', () => {
  // nitrous made unused by an unmet soft need: its controller loses its host
  const k = withParts(like('nitrous_wet_plate_150_shot', { id: 'soft_nos', needs: { any_of: ['boost'], why: 'test' } }));
  const v = F.validateBuild(k, B(MUSTANG, ['nitrous_progressive_controller', 'soft_nos']));
  assert.deepEqual([v.unused, v.incompatible, v.has.nitrous], [['soft_nos'], ['nitrous_progressive_controller'], false]);
});

// ---------- engine swaps (bug 6) ----------
test('B18 in a C7: engine parts judged by the engine, chassis parts by the car', () => {
  assert.equal(codeOf(V(C7, [CAI]), CAI), 'FACTORY_EQUIVALENT');
  const v = V(C7, [CAI, 'suspension_lowering_springs', 'exhaust_axle_back'], 'B18');
  assert.deepEqual(v.active.includes(CAI), true);
  assert.deepEqual([v.engine.factory_tier, v.car.factory_tier], [0, 4]);
  assert.ok(v.unused.includes('suspension_lowering_springs') && v.unused.includes('exhaust_axle_back'));
});
test('RB26 in an R32 keeps its twin intake and its individual throttle bodies', () => {
  for (const engine of [null, 'RB26']) {
    const v = V(R32, [JDM, TB], engine);
    assert.deepEqual([v.active, codeOf(v, TB)], [[JDM], 'FACTORY_ITB']);
  }
  const ls = V(R32, [JDM, TB], 'LS');
  assert.deepEqual([ls.active, codeOf(ls, JDM)], [[TB], 'WRONG_ENGINE']);
  assert.equal(codeOf(V(R32, [JDM], '4G63'), JDM), 'WRONG_ENGINE');                 // same group, single turbo
  assert.deepEqual(V(MIATA, [JDM, TB], 'RB26').active, [JDM]);                      // both facts follow the engine
});
test('13B in an FC keeps the top-mount intercooler; other engines and chassis do not', () => {
  assert.deepEqual(V(FC, [TOP]).active, [TOP]);
  assert.deepEqual(V(FC, [TOP], '13B').active, [TOP]);
  assert.equal(codeOf(V(FC, [TOP], 'LS'), TOP), 'WRONG_ENGINE');
  assert.equal(codeOf(V(FC, [TOP], '26B'), TOP), 'WRONG_ENGINE');
  assert.equal(codeOf(V(S13, [TOP], '13B'), TOP), 'WRONG_ENGINE');
  assert.deepEqual(V(S13, [TOP], 'EJ25').active, [TOP]);                            // Subaru engines are allowed by group
});
test('LS in a C7 keeps ram air; a B18 there or an LS in a Miata does not', () => {
  assert.deepEqual([V(C7, [RAM], 'LS').active, codeOf(V(C7, [RAM], 'B18'), RAM), codeOf(V(MIATA, [RAM], 'LS'), RAM)], [[RAM], 'WRONG_CHASSIS', 'WRONG_CHASSIS']);
});
test('engine-bound tags match the fit.cars lists they replace', () => {
  for (const id of [JDM, 'intake_eu_twin_intake', 'intake_carbon_twin_intake']) {
    const listed = PD.parts.find(p => p.id === id).fit.cars, tags = K.parts[id].requires.engine_tags;
    assert.deepEqual(sorted(CD.cars.filter(c => K.cars[c.id].engine.engine_tags.some(t => tags.includes(t))).map(c => c.id)), sorted(listed));
  }
});

// ---------- normalized fields (bugs 7 and 9) ----------
test('cylinders, valvetrain and fuel are explicit for every engine', () => {
  const e = n => K.engines[swapId(n)];
  assert.deepEqual([e('L539').cylinders, e('W16').cylinders, e('F1 V10').cylinders, e('26B').cylinders, e('13B').cylinders, e('TESRA EV').cylinders], [12, 16, 10, 4, 2, 0]);
  assert.deepEqual([e('13B').valvetrain, e('26B').valvetrain, e('TESRA EV').valvetrain, e('LS').valvetrain], ['rotary', 'rotary', 'electric', 'ohv']);
  assert.deepEqual([e('6BT').fuel, e('TESRA EV').fuel, e('LS').fuel, K.cars[TESLA].engine.fuel, K.cars[FC].engine.valvetrain], ['diesel', 'electric', 'gasoline', 'electric', 'rotary']);
  assert.deepEqual([K.cars[C7].engine.cylinders, K.cars['audi_r8_v10_type_42_2010'].drivetrain_base], [8, 'AWD']);
  for (const x of [...Object.values(K.engines), ...Object.values(K.cars).map(c => c.engine)]) {
    assert.ok(['gasoline', 'diesel', 'electric'].includes(x.fuel) && ['dohc', 'sohc', 'ohv', 'rotary', 'electric'].includes(x.valvetrain), x.name);
    assert.ok(Number.isInteger(x.cylinders) && typeof x.itb_factory === 'boolean' && Number.isInteger(x.factory_tier), x.name);
  }
});
test('individual throttle bodies are explicit on factory-ITB engines', () => {
  assert.deepEqual(sorted(Object.values(K.engines).filter(e => e.itb_factory).map(e => e.id)), sorted(['eng_kaze_i6_2_6l_tt', 'eng_busa', 'eng_f1_v10', 'eng_26b']));
  assert.equal(codeOf(V(M3, [TB]), TB), 'FACTORY_ITB');
  assert.equal(codeOf(V(MIATA, [TB], 'F1 V10'), TB), 'FACTORY_ITB');
});
test('diesel: no spark, throttle, nitrous or blow-off valve; turbo parts still fit', () => {
  const v = V(S13, ['ignition_iridium_spark_plugs', TB, 'nitrous_wet_plate_150_shot', 'fuel_e85_flex_fuel_kit', BOV, 'turbo_44mm_external_wastegate', TURBO], '6BT');
  assert.deepEqual(v.active, ['turbo_44mm_external_wastegate', TURBO]);
  assert.ok(v.incompatible.every(id => codeOf(v, id) === 'WRONG_FUEL'));
  assert.match(v.diagnostics.find(d => d.part_id === BOV).reason, /no throttle/);
  assert.equal(codeOf(V(S13, [ITB], '6BT'), ITB), 'WRONG_FUEL');
});
test('rotary: apex seals yes, cams and pistons no, and centrifugal kits fit a 1.3 L', () => {
  const v = V(RX8, ['rotary_race_apex_seals', 'internals_stage_2_cam', 'internals_forged_pistons', CENTRI, GEARS]);
  assert.deepEqual([v.active, sorted(v.incompatible)], [['rotary_race_apex_seals', CENTRI, GEARS], sorted(['internals_stage_2_cam', 'internals_forged_pistons'])]);
  assert.equal(codeOf(V(RX8, [ROOTS]), ROOTS), 'WRONG_ENGINE');
  assert.equal(codeOf(V(MIATA, ['rotary_race_apex_seals']), 'rotary_race_apex_seals'), 'WRONG_ENGINE');
  assert.equal(codeOf(V(MIATA, [CENTRI], 'Busa'), CENTRI), 'WRONG_DISPLACEMENT');   // 1.3 L piston engine: minimum still applies
});
test('a blow-off valve works with a turbo or a centrifugal, not with roots', () => {
  assert.deepEqual([V(MUSTANG, [BOV, CENTRI]).ok, V(MUSTANG, [BOV, TURBO]).ok, V(SUPRA, [BOV]).ok], [true, true, true]);
  assert.deepEqual([codeOf(V(MUSTANG, [BOV, ROOTS]), BOV), codeOf(V(MUSTANG, [BOV]), BOV)], ['MISSING_HOST', 'MISSING_HOST']);
});
test('part descriptors expose the capability checks', () => {
  const r = K.parts[CENTRI].requires;
  assert.deepEqual([r.fuel, r.displacement_range_l, r.aspiration_allowed], [['gasoline'], [1.4, 99], ['NA', 'Supercharged']]);
  assert.deepEqual([K.parts[RAM].requires.chassis_tags, K.cars[C7].chassis_tags, K.parts[TB].requires.itb_factory], [['ram_air_nose'], ['ram_air_nose'], false]);
  assert.ok(K.inferred.some(i => i.id === BOV && i.basis));
});
test('NA part on a boosted engine warns but stays active', () => {
  const v = V(MUSTANG, ['internals_na_cam', TURBO]);
  assert.deepEqual([v.ok, codes(v), v.active.length], [true, ['NA_PART_ON_BOOSTED'], 2]);
});

// ---------- optional checks (bug 8) and electric ----------
test('requires_ecu_tier warns by default and is hard on request', () => {
  const soft = V(SUPRA, [EBC]), hard = V(SUPRA, [EBC], null, { enforceEcuTier: true });
  assert.deepEqual([soft.ok, soft.active, soft.diagnostics[0].code, soft.diagnostics[0].severity], [true, [EBC], 'ECU_TIER_TOO_LOW', 'soft']);
  assert.deepEqual([hard.ok, hard.incompatible, hard.diagnostics[0].severity], [false, [EBC], 'hard']);
  for (const [ecu, ok] of [['ecu_stock_ecu_reflash', false], ['ecu_tuned_stock_ecu', true]]) assert.equal(V(SUPRA, [EBC, ecu], null, { enforceEcuTier: true }).ok, ok);
  assert.deepEqual(codes(V(SUPRA, ['turbo_manual_boost_controller'], null, { enforceEcuTier: true })), []);
});
test('valvetrain_req warns by default and is hard on request', () => {
  const k = withParts(like('internals_stage_1_cam', { id: 'pushrod_cam', valvetrain_req: 'ohv' })), b = B(MUSTANG, ['pushrod_cam']);
  const soft = F.validateBuild(k, b), hard = F.validateBuild(k, b, { enforceValvetrain: true });
  assert.deepEqual([soft.ok, codes(soft), hard.ok, codes(hard)], [true, ['VALVETRAIN_MISMATCH'], false, ['VALVETRAIN_MISMATCH']]);
  assert.deepEqual(codes(F.validateBuild(k, B(C7, ['pushrod_cam']), { enforceValvetrain: true })), []);
});
test('an enforce option with no catalog data to read says so', () => {
  const strip = (...keys) => F.normalizeCatalog({ ...DATA, parts: PD.parts.map(p => { const q = { ...p }; keys.forEach(k => delete q[k]); return q; }) });
  const both = { enforceEcuTier: true, enforceValvetrain: true }, b = B(SUPRA, [EBC]);
  const stripped = strip('requires_ecu_tier', 'valvetrain_req');
  const v = F.validateBuild(stripped, b, both);
  assert.deepEqual([v.ok, v.active], [true, [EBC]]);
  assert.deepEqual(v.diagnostics.map(d => [d.code, d.severity, d.part_id, d.field]), [['MISSING_RULE_METADATA', 'soft', null, 'requires_ecu_tier'], ['MISSING_RULE_METADATA', 'soft', null, 'valvetrain_req']]);
  assert.deepEqual(codes(F.validateBuild(stripped, b)), []);                                                // only when asked for
  assert.deepEqual(stripped.issues.map(i => [i.kind, i.id]), [['catalog', 'requires_ecu_tier'], ['catalog', 'valvetrain_req']]);
  assert.ok(F.previewEngineSwap(stripped, b, swapId('LS'), both).warnings.some(d => d.code === 'MISSING_RULE_METADATA'));
  const sim = F.normalizeCatalog(JSON.parse(fs.readFileSync(path.join(root, 'game/web/sim_lab/data.json'), 'utf8')));
  assert.ok(!codes(F.validateBuild(sim, b, both)).includes('MISSING_RULE_METADATA'));                       // H2 fixed: data.json keeps both fields
  const one = F.validateBuild(strip('valvetrain_req'), b, both);
  assert.deepEqual([one.ok, sorted(codes(one))], [false, ['ECU_TIER_TOO_LOW', 'MISSING_RULE_METADATA']]);
  assert.ok(!codes(F.validateBuild(K, b, both)).includes('MISSING_RULE_METADATA'));
});
test('electric builds are refused where combustion is required', () => {
  assert.equal(F.checkCombustion(K, B(MIATA)), null);
  for (const b of [B(TESLA), B(MIATA, [], 'TESRA EV'), B(TESLA, [], 'LS')]) {
    assert.equal(F.checkCombustion(K, b).code, 'ELECTRIC_NOT_ALLOWED');
    assert.equal(F.validateBuild(K, b).ok, true);
    assert.equal(F.validateBuild(K, b, { combustionOnly: true }).ok, false);
  }
  assert.equal(F.checkCombustion(K, B('nope')).code, 'UNKNOWN_CAR');
  assert.deepEqual([codeOf(V(TESLA, [TURBO]), TURBO), codes(V(TESLA, [], 'LS'))], ['WRONG_FUEL', ['NO_GEARBOX']]);
});

// ---------- previewEngineSwap ----------
test('previewEngineSwap sorts every part and leaves its input alone', () => {
  const b = { ...B(MIATA, [HEADER, CLUTCH, HOOD, FMIC, 'internals_forged_pistons', 'nope', HOOD]), boost: 5 }, copy = JSON.stringify(b);
  const p = F.previewEngineSwap(K, b, swapId('13B'));
  assert.equal(JSON.stringify(b), copy);
  assert.deepEqual(p.nextBuild, { car: MIATA, engine: swapId('13B'), parts: [CLUTCH, HOOD, FMIC], boost: 5 });
  assert.deepEqual([p.kept, p.unused], [[CLUTCH, HOOD, FMIC], []]);
  assert.deepEqual(sorted(p.removed.map(d => d.code)), sorted(['TURBO_CONFLICT', 'WRONG_ENGINE', 'UNKNOWN_PART', 'DUPLICATE_PART']));
  assert.deepEqual([p.drivetrainRetained, p.transRetained], [true, true]);
  // the intercooler did not fit before the swap and does after it; header and pistons are gone
  const w = id => K.parts[id].weight_lb, stock = K.cars[MIATA].engine.weight_lb;
  assert.equal(p.weightDeltaLb, K.engines[swapId('13B')].weight_lb - stock + w(FMIC) - w(HEADER) - w('internals_forged_pistons'));
});
test('previewEngineSwap reports unused parts, lost gearboxes, conversions and bad ids', () => {
  const na = F.previewEngineSwap(K, B(C7, [BOOST_CAM, FMIC, CLUTCH]), swapId('LS'));
  assert.deepEqual([na.unused.map(d => d.part_id), na.kept, na.removed.map(d => d.part_id), na.nextBuild.parts], [[BOOST_CAM, FMIC], [CLUTCH], [], [BOOST_CAM, FMIC, CLUTCH]]);
  const ev = F.previewEngineSwap(K, B(S13, [TRANSBRAKE, 'drivetrain_clutch_type_lsd']), swapId('TESRA EV'));
  assert.deepEqual([ev.transRetained, ev.drivetrainRetained], [false, false]);
  assert.ok(F.previewEngineSwap(K, B(CIVIC), swapId('LS')).warnings.some(d => d.code === 'DRIVELINE_CONVERSION'));
  assert.deepEqual(F.previewEngineSwap(K, B(CIVIC), swapId('B18')).warnings, []);
  const bad = F.previewEngineSwap(K, B(MIATA, [HOOD]), 'nope');
  assert.deepEqual([bad.nextBuild, bad.warnings[0].code], [null, 'UNKNOWN_ENGINE']);
  const back = F.previewEngineSwap(K, B(MIATA, [HOOD], 'LS'), null);
  assert.deepEqual([back.nextBuild, back.weightDeltaLb], [B(MIATA, [HOOD]), K.cars[MIATA].engine.weight_lb - K.engines[swapId('LS')].weight_lb]);
});

// ---------- whole catalog ----------
const LOADOUT = [HEADER, TB, BOV, EBC, FMIC, CLUTCH, TRANSBRAKE, JDM, HOOD, 'rotary_race_apex_seals', 'internals_stage_2_cam', 'internals_forged_pistons',
  'nitrous_wet_plate_150_shot', 'nitrous_progressive_controller', 'suspension_lowering_springs', TIRE, 'ecu_tuned_stock_ecu', 'cooling_aluminum_radiator_3_row'];
test('the catalog normalizes without issues', () => {
  assert.deepEqual(K.issues, []);
  assert.deepEqual([Object.keys(K.cars).length, Object.keys(K.engines).length, Object.keys(K.parts).length], [105, 31, PD.parts.length]);
  const k = F.normalizeCatalog({ cars: [{ id: 'x', engine_layout: 'X9', drivetrain: 'RWD' }, { id: 'x', engine_layout: 'I4', drivetrain: 'RWD' }], parts: [], engines: [] });
  assert.ok(['Duplicate id', 'No engine bay', 'No engine group', 'Unknown engine layout', 'No valvetrain'].every(t => k.issues.some(i => i.reason.startsWith(t))));
});
test('105 cars x stock + 31 swaps: sorted completely, order-independent, previews validate', () => {
  let builds = 0;
  for (const c of CD.cars) for (const e of [null, ...SW.engines.map(x => x.id)]) for (const kit of [TURBO, ROOTS, TWIN]) {
    const b = { car: c.id, engine: e, parts: [kit, ...LOADOUT] }, v = F.validateBuild(K, b), r = F.validateBuild(K, { ...b, parts: [...b.parts].reverse() }), at = `${c.id} ${e} ${kit}`;
    assert.deepEqual(sorted([...v.active, ...v.unused, ...v.incompatible]), sorted(b.parts), at);
    for (const k of ['active', 'unused', 'incompatible']) assert.deepEqual(sorted(v[k]), sorted(r[k]), at);
    assert.ok(Number.isFinite(v.weight_lb) && v.diagnostics.every(d => d.reason && F.CODES[d.code] && (d.slot || d.code === 'NO_GEARBOX')), at);
    const p = F.previewEngineSwap(K, { ...b, engine: null }, e, { enforceEcuTier: true });
    assert.ok(F.validateBuild(K, p.nextBuild, { enforceEcuTier: true }).ok, at);
    assert.deepEqual(sorted(p.nextBuild.parts), sorted([...p.kept, ...p.unused.map(d => d.part_id)]), at);
    builds++;
  }
  assert.equal(builds, 105 * 32 * 3);
});
test('stock cars agree with the current sim on every single part, except documented inferences', () => {
  const sim = require('../game/web/sim_lab/engine.js')({ ...DATA, bay: SW.car_bay_map, layout_mods: PD.turbo_model.layout_mods, tune_feature: PD.tune_setting_feature, features: PD.tuning_features });
  const changed = new Set(K.inferred.filter(i => i.kind === 'part').map(i => i.id));
  for (const c of CD.cars) for (const p of PD.parts) {
    if (changed.has(p.id)) continue;
    const s = new sim.Build(c.id, [p.id]), v = V(c.id, [p.id]), named = l => l.some(x => x[0] === p.name);
    assert.equal(v.incompatible.length ? 'bad' : v.unused.length ? 'unused' : 'fits', named(s.incompatible) ? 'bad' : named(s.unused) ? 'unused' : 'fits', `${c.id} ${p.id}`);
  }
});
test('inputs are never mutated, and the file loads as a plain script', () => {
  assert.equal(JSON.stringify(DATA), untouched);
  const page = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'fitment.js'), 'utf8'), page);
  assert.deepEqual(Object.keys(page.CinderFitment), Object.keys(F));
});

let failed = 0;
for (const [name, fn] of tests) try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 14).join('\n     ')}`); }
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exitCode = failed ? 1 : 0;
