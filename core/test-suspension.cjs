// Run from anywhere: node core/test-suspension.cjs [text in a test name, or a shard such as 2/4 to run parts side by side]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), S = require('./suspension.js');
// The real shared engine, parts bench and race lab, loaded the way Branch 08 loads them.
const { M, R } = require('../research/08-racing/load.cjs');
const CATALOG = JSON.parse(fs.readFileSync(path.join(root, 'game/data/parts_database.json'), 'utf8')).parts, part = id => CATALOG.find(p => p.id === id) || assert.fail('No catalog part ' + id);

const tests = [], test = (name, fn) => tests.push([name, fn]), notes = [], note = s => notes.push(s);
const PRESETS = ['prepped_strip', 'club_strip', 'no_prep', 'street', 'dewy_night'], SEEDS = [1, 2, 3, 4, 5];
const CAMARO = 'chevrolet_camaro_ss_6th_gen_2016', SUPRA = 'toyota_supra_turbo_a80_1993', E92 = 'bmw_335i_e92_2007', RX7 = 'mazda_rx_7_fd3s_1993', GTR = 'nissan_gt_r_r35_2009', TYPE_R = 'honda_civic_type_r_fk8_2017';
const RADIAL = 'tires_drag_radial_275', SLICK = 'tires_full_drag_slick_rear_315', PRO_KIT = 'suspension_pro_drag_coilover_kit', PRO_4 = 'chassis_pro_4_link', BARS = 'suspension_wheelie_bars';
const stock = car => M.start(car, null, 'factory'), boosted = car => M.path(M.start(car, null, 'turbo')).config, fit = (c, ...ids) => M.swap(c, ids);
const BIG = boosted(CAMARO), couple = (config, tune, raceOpts) => { const d = S.fromRaceLab(R, M, config, raceOpts); return { d, rig: S.buildRig(d.chassisInfo, d.parts, tune) }; };
const track = (preset, seed = 1, opts) => S.generateTrack(preset, seed, opts);
const pass = (config, preset, seed = 1, tune, opts) => { const { d, rig } = couple(config, tune); return S.simulatePass(d, rig, track(preset, seed), opts); };
const variants = (config, preset, tune, seeds = SEEDS, opts) => { const { d, rig } = couple(config, tune); return S.runVariants(d, rig, preset, seeds, opts); };
const avg = (v, k) => v.runs.reduce((s, r) => s + (r[k] ?? r.pass.runInfo[k]), 0) / v.runs.length, near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`);
const f3 = x => x.toFixed(3);
/** Every number anywhere in a result must be finite. null is allowed. */
function allFinite(o, at = 'result') {
  if (typeof o === 'number') assert.ok(Number.isFinite(o), at + ' is ' + o);
  else if (o && typeof o === 'object') for (const k of Object.keys(o)) allFinite(o[k], at + '.' + k);
  else assert.notStrictEqual(o, undefined, at + ' is undefined');
}
/** Clock, bounds, geometry and summary checks shared by every live pass. */
function checkPass(p, rig, captureSec = 1.6) {
  allFinite(p);
  assert.ok(p.et > 4 && p.et < 40 && p.trap > 40 && p.trap < 300, `finish ${p.et} at ${p.trap}`);
  assert.deepEqual(Object.keys(p.times).map(Number), [...S.BEAMS]); assert.deepEqual(Object.keys(p.rawTimes).map(Number), [...S.BEAMS]);
  S.BEAMS.forEach((ft, i) => { near(p.times[ft], p.rawTimes[ft] - p.rollout, 1e-9, 'strip clock'); if (i) assert.ok(p.times[ft] > p.times[S.BEAMS[i - 1]]); });
  assert.ok(p.rollout > 0 && p.rollout < p.rawTimes[60]); near(p.et, p.rawEt - p.rollout, 1e-9); near(p.trap, 66 * .3048 / (p.times[1320] - p.times[1254]) / .44704, 1e-6); near(p.eighthTrap, 66 * .3048 / (p.times[660] - p.times[594]) / .44704, 1e-6);
  if (p.zero60 != null) near(p.zero60, p.rawZero60 - p.rollout, 1e-9);
  assert.equal(p.trace[0].feet, 0); assert.equal(p.trace[p.trace.length - 1].feet, 1320); near(p.trace[p.trace.length - 1].t, p.rawEt, 1e-3);
  p.trace.forEach((r, i) => { if (i) assert.ok(r.t > p.trace[i - 1].t && r.feet >= p.trace[i - 1].feet); });
  for (const r of p.trace) {
    assert.ok(Math.abs(r.frontCompMm) < 260 && Math.abs(r.rearCompMm) < 260, `travel ${r.frontCompMm} / ${r.rearCompMm} mm`);
    assert.ok(r.pitchDeg > -8 && r.pitchDeg < 30 && Math.abs(r.wrinkleDeg) < 35 && r.frontNormalLb >= 0 && r.rearNormalLb >= 0);
  }
  const F = p.launchFrames; assert.ok(F.length >= captureSec * 60, F.length + ' launch frames'); assert.equal(F[0].t, 0); near(F[F.length - 1].t, captureSec, .02);
  for (const f of F) for (const k of ['upper', 'lower', 'coilRear', 'coilFront']) assert.equal(f.links[k].length, 2);
  const i = p.runInfo; assert.ok(i.hookScore >= 0 && i.hookScore <= 100 && i.peakG > .1 && i.peakG < 6 && i.summary.length > 40 && i.worstPatch.label);
  assert.ok(i.patchEvents.length > 0); for (const e of i.patchEvents) { assert.ok(['hook', 'spin', 'hop', 'seam_bump', 'wheelie_bar', 'shift'].includes(e.kind) && e.patchLabel && e.detail.length > 10 && !/undefined|NaN|null/.test(e.detail), JSON.stringify(e)); }
  assert.equal(i.patchEvents.filter(e => e.kind === 'shift').length, p.shifts.length); if (rig) assert.equal(i.antiSquatPct, rig.antiSquatPct);
  return p;
}
function picker(seed) { const r = S.mulberry32(seed); return list => list[Math.floor(r() * list.length)]; }

// ---------- 1. isolation ----------
test('loads and runs in an empty context without require, DOM, clock or unseeded randomness', () => {
  const source = fs.readFileSync(path.join(__dirname, 'suspension.js'), 'utf8'), box = vm.createContext({});
  assert.equal(source.match(/\brequire\s*\(|\bdocument\b|\bwindow\b|\bDate\b|Math\.random|\bprocess\b/), null);
  vm.runInContext('delete globalThis.Date; Math.random = () => { throw Error("random"); };', box); vm.runInContext(source, box);
  assert.equal(vm.runInContext('Object.keys(CinderSuspension).join()', box), Object.keys(S).join());
  const run = `(S => { const d = { gears: [3.6, 2.2, 1.5, 1.1, .9], final: 3.73, shiftTime: .2, redline: 6800, shiftAt: 6500, launchRpm: 3500, efficiency: .87, drive: 'RWD', massKg: 1500, wheelRadiusM: .33, crankI: .16, torqueAt: (rpm, gear, load) => 380 * load / 100 };
    const p = S.simulatePass(d, S.buildRig(d, ['${SLICK}', '${PRO_4}']), S.generateTrack('club_strip', 7)); return JSON.stringify([p.et, p.times, p.runInfo, p.launchFrames[50]]); })`;
  assert.equal(vm.runInContext(run + '(CinderSuspension)', box), eval(run)(S));
});

// ---------- 2. track ----------
test('the same preset and seed give a byte-identical track, and seeds differ', () => {
  for (const preset of PRESETS) {
    const key = seed => JSON.stringify(track(preset, seed)), profile = seed => { const t = track(preset, seed); return Array.from({ length: 1321 }, (_, ft) => { const s = t.sampleAt(ft); return [s.elevationM, s.gripMult]; }); };
    assert.equal(key(1), key(1)); assert.deepEqual(profile(3), profile(3));
    const all = [1, 2, 3, 4, 5, 6]; assert.equal(new Set(all.map(key)).size, 6); assert.equal(new Set(all.map(s => JSON.stringify(profile(s)))).size, 6);
    assert.ok(new Set(all.map(s => track(preset, s).patches.map(p => p.startFt).join())).size > 1, preset + ' patch placement'); assert.ok(new Set(all.map(s => track(preset, s).windMph)).size > 1);
  }
});
test('every surface is continuous and finite from 0 to 1320 ft', () => {
  for (const preset of PRESETS) for (let seed = 1; seed <= 12; seed++) {
    const t = track(preset, seed); assert.equal(t.lengthFt, 1320); assert.equal(t.patches[0].startFt, 0); assert.equal(t.patches[t.patches.length - 1].endFt, 1320);
    t.patches.forEach((p, i) => { assert.equal(p.id, i); assert.ok(p.endFt > p.startFt); if (i) assert.equal(p.startFt, t.patches[i - 1].endFt); for (const k of ['kind', 'label', 'colorHint']) assert.ok(p[k]); for (const k of ['gripMult', 'bumpMm', 'wavelengthFt', 'roughness']) assert.ok(Number.isFinite(p[k])); });
    let last = t.sampleAt(0);
    for (let ft = .05; ft <= 1320; ft += .05) {
      const s = t.sampleAt(ft); assert.ok(Number.isFinite(s.elevationM) && Number.isFinite(s.slopeRad) && s.gripMult > .5 && s.gripMult < 1.35 && t.patches[s.patchIndex] === s.patch);
      assert.ok(Math.abs(s.elevationM - last.elevationM) < .0016, `${preset} ${seed} steps ${(s.elevationM - last.elevationM) * 1000} mm at ${ft}`); assert.ok(Math.abs(s.gripMult - last.gripMult) < .035, `${preset} ${seed} grip jumps at ${ft}`); last = s;
    }
    // The reported slope is the slope of the reported height.
    for (let ft = 1.013; ft < 1319; ft += 3.37) { const h = 1e-4, d = (t.sampleAt(ft + h).elevationM - t.sampleAt(ft - h).elevationM) / (2 * h * .3048); near(Math.tan(t.sampleAt(ft).slopeRad), d, 2e-3, preset + ' slope at ' + ft); }
  }
});
test('the five environments have the grip, bumps and weather they promise', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const [prep, club, bare, street, dewy] = PRESETS.map(p => track(p, seed)), grips = (t, kinds) => t.patches.filter(p => kinds.includes(p.kind)).map(p => p.gripMult), within = (list, a, b) => { assert.ok(list.length); for (const x of list) assert.ok(x >= a - 1e-9 && x <= b + 1e-9, `${x} outside ${a}..${b}`); };
    within(grips(prep, ['prep']), 1.24, 1.30); assert.ok(prep.patches.filter(p => p.kind === 'prep').at(-1).endFt >= 320);
    const lip = club.features.find(f => f.kind === 'seam'); assert.ok(lip.heightMm >= 3 && lip.heightMm <= 6 && lip.ft >= 100 && lip.ft <= 140); assert.ok(club.patches.filter(p => p.startFt >= 300 && p.endFt <= 850).length >= 4);
    within(grips(bare, ['concrete', 'asphalt']), .86, .96); const joints = bare.features.filter(f => f.kind === 'joint'); assert.ok(joints.length > 8); joints.forEach((j, i) => { if (i) { const gap = j.ft - joints[i - 1].ft; assert.ok(gap > 39.9 && gap < 55.1); } }); assert.ok(grips(bare, ['dust']).length >= 3 && Math.min(...grips(bare, ['dust'])) < .89);
    within(grips(street, ['asphalt']), .72, .85); within(grips(street, ['tar', 'paint']), .60, .70); const heaves = street.patches.filter(p => p.kind === 'heave'); assert.ok(heaves.length >= 3); for (const p of heaves) { assert.ok(Math.abs(p.bumpMm) >= 8 && Math.abs(p.bumpMm) <= 16); near(p.wavelengthFt * .3048, 4.5, 1.51); }
    assert.ok(dewy.ambientTempC >= 12 && dewy.ambientTempC <= 16 && dewy.trackTempC >= 14 && dewy.trackTempC <= 18 && dewy.gustMph >= 3); assert.ok(dewy.patches.filter(p => p.kind === 'dew').every(p => p.startFt > 400));
    assert.ok(prep.baseGrip > club.baseGrip && club.baseGrip > bare.baseGrip && bare.baseGrip > street.baseGrip);
  }
});
test('a track survives JSON, accepts pinned weather and rejects bad input', () => {
  const t = track('street', 9), back = JSON.parse(JSON.stringify(t)), { d, rig } = couple(stock(CAMARO)), restored = S.attachSampler(JSON.parse(JSON.stringify(t)));
  assert.deepEqual(restored.sampleAt(333.3), t.sampleAt(333.3)); assert.equal(S.simulatePass(d, rig, back).et, S.simulatePass(d, rig, t).et);
  const calm = track('street', 9, { windMph: 0, gustMph: 0 }), head = track('street', 9, { windMph: 25, gustMph: 0 }), prepped = w => track('prepped_strip', 1, { windMph: w, gustMph: 0 });
  assert.equal(calm.windMph, 0); assert.deepEqual(calm.features, head.features); assert.ok(S.simulatePass(d, rig, prepped(25)).trap < S.simulatePass(d, rig, prepped(-25)).trap - 2, 'a headwind costs trap speed');
  assert.throws(() => track('ice')); assert.throws(() => track('__proto__')); assert.throws(() => track('street', 1.5)); assert.throws(() => track('street', 1, { windMph: NaN }));
});

// ---------- catalog and rig ----------
test('part ids, tire grip and stiffness points match the live catalog', () => {
  for (const [id, t] of Object.entries(S.TIRE_OF)) { assert.equal(part(id).stats.grip_mult, t.grip, id); assert.equal(part(id).stats.rolling_resistance, t.roll, id); }
  assert.deepEqual(CATALOG.filter(p => p.subcategory === 'tire').map(p => p.id).sort(), Object.keys(S.TIRE_OF).sort());
  assert.deepEqual(CATALOG.filter(p => p.subcategory === 'suspension').map(p => p.id).sort(), Object.keys(S.SUSPENSIONS).filter(k => k !== 'stock').sort());
  for (const [id, b] of Object.entries(S.BODY_PARTS)) assert.equal(part(id).stats.chassis_stiffness || 0, b.stiffness || 0, id);
  for (const p of CATALOG.filter(p => p.stats.chassis_stiffness)) assert.equal(S.BODY_PARTS[p.id]?.stiffness, p.stats.chassis_stiffness, p.id);
  assert.deepEqual(CATALOG.filter(p => p.subcategory === 'axles_driveshaft').map(p => p.id).sort(), Object.keys(S.SHAFT_PARTS).sort());
  for (const p of CATALOG.filter(p => p.slot === 'rear_link')) assert.notEqual(S.buildRig({ massKg: 1500, drive: 'RWD' }, [p]).linkType, 'stock', p.id);
});
test('parts become springs, dampers, links, mass and geometry', () => {
  const car = { massKg: 1600, drive: 'RWD', body: 'Coupe' }, rig = (ids = [], tune) => S.buildRig(car, ids.map(part), tune), base = rig();
  near(base.mSprung + base.mFront + base.mRear, 1600, 1e-9); near(base.cgToFront + base.cgToRear, base.wheelbaseM, 1e-9); assert.ok(base.wheelbaseM >= 2.6 && base.wheelbaseM <= 2.9 && base.cgH >= .48 && base.cgH <= .56);
  const drag = rig([PRO_KIT]), track3 = rig(['suspension_track_coilovers']); assert.ok(drag.cFrontRebound < .5 * base.cFrontRebound && drag.cRearRebound > base.cRearRebound && drag.droopFrontM > base.droopFrontM); assert.ok(track3.kFront > 2 * base.kFront);
  assert.equal(new Set(Object.keys(S.SUSPENSIONS).map(id => JSON.stringify([S.buildRig(car, [id]).kFront, S.buildRig(car, [id]).cRearBump]))).size, 9);
  for (const id of ['chassis_battery_relocation', 'chassis_chromoly_back_half', 'wheels_drag_skinny_fronts_front', 'weight_reduction_carbon_fiber_hood']) assert.ok(rig([id]).frontShare < base.frontShare, id);
  const squat = ['chassis_traction_bars', 'chassis_ladder_bars', 'chassis_4_link_conversion', PRO_4].map(id => rig([id])); assert.deepEqual(squat.map(r => r.linkType), ['traction_bars', 'ladder_bars', '4_link', 'pro_4_link']);
  for (const r of [base, ...squat]) near(r.icHeightM / r.icLengthM / (r.cgH / r.wheelbaseM) * 100, r.antiSquatPct, 1e-9, 'anti-squat from the instant center');
  assert.ok(rig(['chassis_10_point_chromoly_cage']).twistLoss < .8 * base.twistLoss); assert.ok(rig([SLICK], { tirePsi: 10 }).kTire < rig([SLICK], { tirePsi: 30 }).kTire && rig([SLICK]).kWrinkle < .5 * base.kWrinkle);
  assert.equal(S.buildRig({ massKg: 1500, drive: 'FWD' }, [PRO_4, BARS]).linkType, 'stock'); assert.equal(S.buildRig({ massKg: 1500, drive: 'FWD' }, [BARS]).hasWheelieBars, false);
  const row = M.CAR[CAMARO], raw = S.buildRig(row, [part(SLICK)]); near(raw.massKg, (row.curb_weight_lb + part(SLICK).weight_lb) * .45359237, 1e-6);
  allFinite(base); assert.throws(() => S.buildRig({})); assert.throws(() => S.buildRig(null)); assert.throws(() => S.buildRig(car, 'x')); assert.throws(() => rig([], { tirePsi: NaN }));
});
test('setup sliders clamp, and lock without the hardware', () => {
  const car = { massKg: 1600, drive: 'RWD' }, wild = { tirePsi: 99, frontReboundClicks: -3, rearBumpClicks: 50, rearReboundClicks: 0, antiSquatPct: 900, wheelieBarHeightIn: 0, tireTempC: 500 };
  const full = S.buildRig(car, [SLICK, PRO_KIT, PRO_4, BARS], wild), bare = S.buildRig(car, [], wild), plain = S.buildRig(car, []);
  assert.deepEqual(full.tune, { tirePsi: 36, frontReboundClicks: 1, rearBumpClicks: 10, rearReboundClicks: 1, antiSquatPct: 150, wheelieBarHeightIn: 2.5, tireTempC: 130 }); assert.deepEqual(full.locked, []);
  assert.deepEqual(bare.locked.sort(), ['antiSquatPct', 'frontReboundClicks', 'rearBumpClicks', 'rearReboundClicks', 'wheelieBarHeightIn']); assert.equal(bare.cRearBump, plain.cRearBump); assert.equal(bare.antiSquatPct, plain.antiSquatPct);
});

// ---------- 3. organic variation ----------
test('seeds spread ET and 60 ft on the club strip and the street, from surface and air alone', () => {
  for (const [name, config] of [['stock Camaro', stock(CAMARO)], ['1,016 hp Camaro on slicks', fit(BIG, SLICK, PRO_KIT, PRO_4)]]) for (const preset of ['club_strip', 'street']) {
    const v = variants(config, preset), s = v.stats; assert.equal(s.count, 5); assert.ok(s.etSpread > .01 && s.sixtySpread > .001 && s.etStdDev > 0, `${name} ${preset} ${s.etSpread} ${s.sixtySpread}`); assert.equal(new Set(v.runs.map(r => r.et)).size, 5);
    near(s.etSpread, s.worstEt - s.bestEt, 1e-12); assert.ok(s.bestEt <= s.medianEt && s.medianEt <= s.worstEt && s.bestSixty <= s.worstSixty && /^(A\+|A|B|C|D)$/.test(s.consistencyGrade));
    for (const r of v.runs) { assert.ok(r.headlineEvent.length > 10); assert.equal(r.et, r.pass.et); assert.equal(r.sixtyFt, r.pass.times[60]); }
    note(`${name}, ${preset}: ET ${f3(s.bestEt)} to ${f3(s.worstEt)} s (spread ${f3(s.etSpread)}), 60 ft spread ${f3(s.sixtySpread)}, grade ${s.consistencyGrade}`);
  }
  // Take the differences away and the spread goes with them.
  const { d, rig } = couple(stock(CAMARO)), flat = seed => { const t = JSON.parse(JSON.stringify(track('club_strip', 1))); t.seed = seed; return S.simulatePass(d, rig, t).et; }; assert.equal(flat(1), flat(2));
});
test('the prepped strip beats no-prep and the street for every seed', () => {
  for (const config of [stock(CAMARO), fit(BIG, SLICK, PRO_KIT, PRO_4), stock(GTR), stock(TYPE_R)]) {
    const [a, b, c] = ['prepped_strip', 'no_prep', 'street'].map(p => variants(config, p).stats); assert.ok(a.worstSixty < b.bestSixty && a.worstSixty < c.bestSixty && a.worstEt < b.bestEt && a.worstEt < c.bestEt, JSON.stringify([a, b, c]));
  }
});
test('surface features act on the suspension: the seam and the heaves move tire load', () => {
  const p = pass(stock(CAMARO), 'club_strip', 2), q = pass(stock(CAMARO), 'street', 2); assert.ok(p.runInfo.patchEvents.some(e => e.kind === 'seam_bump' && /lip/.test(e.detail))); assert.ok(q.runInfo.patchEvents.filter(e => e.kind === 'seam_bump').length >= 3);
  const { d, rig } = couple(stock(CAMARO)), smooth = JSON.parse(JSON.stringify(track('street', 2))); smooth.features = []; smooth.roughMm = 0; for (const s of smooth.patches) s.bumpMm = 0;
  const range = p => { const n = p.trace.filter(r => r.gear === 4 && r.status === 'Hooked').map(r => r.rearNormalLb); return Math.max(...n) - Math.min(...n); }; assert.ok(range(q) > 3 * range(S.simulatePass(d, rig, smooth)));
});

// ---------- 4. tires ----------
test('drag slicks at 14 psi wrap and beat street tires and 34 psi slicks', () => {
  const kit = [PRO_KIT, PRO_4], [soft, hard, street] = [variants(fit(BIG, SLICK, ...kit), 'club_strip', { tirePsi: 14 }), variants(fit(BIG, SLICK, ...kit), 'club_strip', { tirePsi: 34 }), variants(fit(BIG, ...kit), 'club_strip')];
  assert.ok(avg(soft, 'peakWrinkleDeg') > 12 && avg(soft, 'peakWrinkleDeg') < 20); assert.ok(avg(soft, 'peakWrinkleDeg') > 1.6 * avg(hard, 'peakWrinkleDeg') && avg(hard, 'peakWrinkleDeg') > avg(street, 'peakWrinkleDeg'));
  assert.ok(avg(soft, 'sixtyFt') < avg(hard, 'sixtyFt') - .15 && avg(hard, 'sixtyFt') < avg(street, 'sixtyFt') - .2);
  note(`1,016 hp Camaro 60 ft on the club strip: slicks 14 psi ${f3(avg(soft, 'sixtyFt'))} s and ${avg(soft, 'peakWrinkleDeg').toFixed(1)} deg, slicks 34 psi ${f3(avg(hard, 'sixtyFt'))} s and ${avg(hard, 'peakWrinkleDeg').toFixed(1)} deg, street tires ${f3(avg(street, 'sixtyFt'))} s and ${avg(street, 'peakWrinkleDeg').toFixed(1)} deg`);
});
test('pressure and temperature each have a sweet spot', () => {
  for (const [kind, t] of Object.entries(S.TIRES)) { const at = psi => S.tirePressureFactor(kind, psi); assert.equal(at(t.best), 1); assert.ok(at(36) < 1 && at(10) < 1 || kind === 'street' || at(36) < 1); for (const psi of [10, 13, 20, 28, 36]) assert.ok(at(psi) <= 1 && at(psi) > .6); }
  for (const kind of Object.keys(S.TIRES)) assert.ok(S.tireTempFactor(kind, 85) >= .99 && S.tireTempFactor(kind, 25) < .97 && S.tireTempFactor(kind, 130) < .95);
  const sixty = tune => avg(variants(fit(BIG, SLICK, PRO_KIT, PRO_4), 'no_prep', tune, [1, 2, 3]), 'sixtyFt'); assert.ok(sixty({ tirePsi: 14 }) < sixty({ tirePsi: 10 }) && sixty({ tirePsi: 14 }) < sixty({ tirePsi: 24 })); assert.ok(sixty({}) < sixty({ tireTempC: 25 }) && sixty({}) < sixty({ tireTempC: 130 }));
});

// ---------- 5. suspension ----------
test('pro coilovers and a pro 4-link hook better than stock on a strong car', () => {
  for (const preset of ['club_strip', 'no_prep', 'street']) {
    const a = variants(fit(BIG, RADIAL), preset), b = variants(fit(BIG, RADIAL, PRO_KIT, PRO_4), preset); assert.ok(avg(b, 'sixtyFt') < avg(a, 'sixtyFt') - .015 && avg(b, 'hookScore') > avg(a, 'hookScore') && avg(b, 'et') < avg(a, 'et'), preset);
    if (preset === 'club_strip') note(`1,016 hp Camaro on drag radials, club strip: stock suspension ${f3(avg(a, 'sixtyFt'))} s 60 ft, hook ${avg(a, 'hookScore').toFixed(0)}; pro coilovers and 4-link ${f3(avg(b, 'sixtyFt'))} s, hook ${avg(b, 'hookScore').toFixed(0)}`);
  }
});
test('each rear link step helps, and more anti-squat means less squat', () => {
  const run = id => variants(id ? fit(BIG, RADIAL, id) : fit(BIG, RADIAL), 'club_strip'), steps = [null, 'chassis_traction_bars', 'chassis_ladder_bars', 'chassis_4_link_conversion', PRO_4].map(run), t = steps.map(v => avg(v, 'sixtyFt'));
  t.forEach((x, i) => { if (i) assert.ok(x < t[i - 1] + .004, 'link steps ' + t.map(f3)); }); assert.ok(t[4] < t[0] - .05);
  const squat = pct => pass(fit(BIG, SLICK, PRO_KIT, PRO_4), 'prepped_strip', 1, { antiSquatPct: pct }).runInfo.maxRearSquatIn; assert.ok(squat(65) > squat(105) + .3 && squat(105) >= squat(150));
});
test('loose valving and soft factory links bring real wheel hop, and hard extreme setups spin', () => {
  // Hop is a stick-slip cycle of the half-shafts, links and sidewall. It needs sticky tires at their limit and too little damping.
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8], tuned = variants(fit(BIG, RADIAL, PRO_KIT, PRO_4), 'club_strip', {}, seeds), loose = variants(fit(BIG, RADIAL, PRO_KIT, PRO_4), 'club_strip', { rearBumpClicks: 1, rearReboundClicks: 1 }, seeds), factory = variants(fit(BIG, RADIAL), 'club_strip', {}, seeds);
  const hops = v => avg(v, 'wheelHopCount'); assert.ok(hops(loose) >= hops(tuned) + .5 && hops(factory) >= hops(tuned) + .5, [tuned, loose, factory].map(hops).join()); assert.ok(avg(loose, 'sixtyFt') > avg(tuned, 'sixtyFt') + .02 && avg(loose, 'hookScore') < avg(tuned, 'hookScore') && avg(loose, 'spinTimeSec') > avg(tuned, 'spinTimeSec'));
  const events = [...loose.runs, ...factory.runs].flatMap(r => r.pass.runInfo.patchEvents).filter(e => e.kind === 'hop'); assert.ok(events.length); for (const e of events) { const hz = Number(/at (\d+) Hz/.exec(e.detail)[1]); assert.ok(hz >= 5 && hz <= 36, e.detail); }
  const car = fit(BIG, SLICK, PRO_KIT, PRO_4), good = variants(car, 'street'), poor = variants(car, 'street', { antiSquatPct: 150, rearBumpClicks: 10, rearReboundClicks: 10, frontReboundClicks: 10, tirePsi: 36 });
  assert.ok(avg(poor, 'spinTimeSec') > 1.5 * avg(good, 'spinTimeSec') && avg(poor, 'sixtyFt') > avg(good, 'sixtyFt') + .1 && avg(poor, 'hookScore') < avg(good, 'hookScore') - 5);
  note(`Hop on the club strip, 1,016 hp on drag radials, 8 seeds: tuned ${hops(tuned).toFixed(1)} cycles and ${f3(avg(tuned, 'sixtyFt'))} s 60 ft, rear shocks at 1/1 ${hops(loose).toFixed(1)} and ${f3(avg(loose, 'sixtyFt'))}, factory links and shocks ${hops(factory).toFixed(1)} and ${f3(avg(factory, 'sixtyFt'))}`);
  note(`Street, 1,016 hp on slicks: tuned ${avg(good, 'spinTimeSec').toFixed(2)} s spin, ${f3(avg(good, 'sixtyFt'))} s 60 ft; 36 psi, 150% anti-squat and every shock at 10: ${avg(poor, 'spinTimeSec').toFixed(2)} s, ${f3(avg(poor, 'sixtyFt'))} s`);
});
test('stiffer axles wind up less', () => {
  const k = ids => S.buildRig({ massKg: 1600, drive: 'RWD' }, ids).shaft.k; assert.ok(k(['drivetrain_billet_axle_set']) > k(['drivetrain_chromoly_axle_set']) && k(['drivetrain_chromoly_axle_set']) > k([]) && k([PRO_4]) > k([]));
});
test('front rebound sets how far the nose comes up', () => {
  const lift = clicks => pass(fit(BIG, SLICK, PRO_KIT, PRO_4), 'prepped_strip', 1, { frontReboundClicks: clicks }).launchFrames.find(f => f.t >= .25).front.compressionMm; assert.ok(lift(1) < lift(5) - 5 && lift(5) < lift(10) - 5, [1, 5, 10].map(lift).join());
});

// ---------- 6. wheelie bars ----------
test('wheelie bars touch the ground, push back and cap pitch', () => {
  const car = fit(BIG, SLICK, PRO_KIT, PRO_4), free = pass(car, 'prepped_strip'), held = pass(fit(car, BARS), 'prepped_strip'), a = free.runInfo, b = held.runInfo;
  assert.ok(R.setup(car).x.crankHp > 1000); assert.ok(b.wheelieBarHits > 0 && b.wheelieBarPeakLb > 100); assert.equal(a.wheelieBarHits, 0); assert.equal(a.wheelieBarPeakLb, 0); assert.ok(b.peakPitchDeg < a.peakPitchDeg - 1 && b.maxFrontLiftIn < a.maxFrontLiftIn - .8 && b.maxFrontTireAirIn < a.maxFrontTireAirIn);
  assert.ok(b.patchEvents.some(e => e.kind === 'wheelie_bar')); assert.equal(free.launchFrames[0].links.wheelieBar, null);
  // Force only while the caster is on the ground.
  const touching = held.launchFrames.filter(f => f.links.barForceLb > 0); assert.ok(touching.length > 3); for (const f of touching) near(f.links.wheelieBar[1].z, 0, .004); for (const f of held.launchFrames) assert.ok(f.links.wheelieBar[1].z > -.004 && (f.links.barForceLb === 0 || f.links.wheelieBar[1].z < .004));
  const pitch = inches => pass(fit(car, BARS), 'prepped_strip', 1, { wheelieBarHeightIn: inches }).runInfo.peakPitchDeg; assert.ok(pitch(2.5) < pitch(4) && pitch(4) < pitch(6));
  note(`Prepped strip, 1,016 hp on slicks: pitch ${a.peakPitchDeg} deg and nose lift ${a.maxFrontLiftIn} in without bars; ${b.peakPitchDeg} deg and ${b.maxFrontLiftIn} in with bars, ${b.wheelieBarHits} hits, ${b.wheelieBarPeakLb} lb peak`);
});

// ---------- solver ----------
test('the car settles at its static weight, and thrust transfers load by F h / L', () => {
  const { d, rig } = couple(stock(CAMARO)), t = track('prepped_strip', 1), p = S.simulatePass(d, rig, t), f = p.launchFrames[0], lb = kg => kg * 9.80665 / 4.4482216;
  near(f.front.normalLb + f.rear.normalLb, lb(rig.massKg), 25, 'static weight'); near(f.front.normalLb / (f.front.normalLb + f.rear.normalLb), rig.frontShare, .01, 'front share'); near(f.chassis.pitchDeg, 0, .05);
  const steady = p.trace.filter(r => r.gear === 3 && r.status === 'Hooked' && r.feet < 900).slice(12, 60), mean = k => steady.reduce((s, r) => s + r[k], 0) / steady.length;
  near(mean('rearNormalLb') - lb(rig.massKg * (1 - rig.frontShare)), mean('forceN') / 4.4482216 * rig.cgH / rig.wheelbaseM, 45, 'load transfer');
});
test('halving the step changes almost nothing', () => {
  for (const [config, tune] of [[stock(CAMARO)], [fit(BIG, SLICK, PRO_KIT, PRO_4, BARS)], [stock(GTR)], [stock(TYPE_R)]]) for (const preset of ['prepped_strip', 'club_strip', 'street']) {
    const [a, b] = [1 / 240, 1 / 480].map(dt => pass(config, preset, 1, tune, { dt })); near(a.et, b.et, .05, preset + ' ET'); near(a.sixtyFt, b.sixtyFt, .025, preset + ' 60 ft'); near(a.runInfo.peakPitchDeg, b.runInfo.peakPitchDeg, .15, 'pitch');
  }
});
test('launch frames carry usable part positions: rigid bars, tires on the road, 120 Hz', () => {
  for (const ids of [[], [SLICK], [SLICK, PRO_KIT, PRO_4, BARS], [SLICK, 'chassis_ladder_bars']]) {
    const p = pass(ids.length ? fit(BIG, ...ids) : stock(CAMARO), 'club_strip'), F = p.launchFrames, len = ([a, b]) => Math.hypot(a.x - b.x, a.z - b.z); assert.equal(F.length, 193); near(F[1].t - F[0].t, 1 / 120, 1e-3);
    for (const f of F) {
      for (const k of ['upper', 'lower']) near(len(f.links[k]), len(F[0].links[k]), .0006, k + ' bar length'); assert.ok(len(f.links.coilRear) > .3 && len(f.links.coilRear) < .7 && len(f.links.coilFront) > .3 && len(f.links.coilFront) < .8);
      near(f.front.x - f.rear.x, F[0].front.x - F[0].rear.x, .12, 'wheelbase'); near(f.rear.z + f.rear.tireDeflectMm / 1000 - f.rear.groundY, F[0].rear.z + F[0].rear.tireDeflectMm / 1000 - F[0].rear.groundY, .06, 'tire radius'); if (f.rear.normalLb > 0) assert.ok(f.rear.tireDeflectMm > 0 && f.rear.patchLengthMm > 0);
      for (const k of ['rpm', 'gear', 'mph', 'feet', 'status']) assert.ok(k in f); assert.ok(f.patch.label && f.patch.kind && f.patch.gripMult > 0);
    }
    for (let i = 1; i < F.length; i++) assert.ok(F[i].rear.wheelAngle >= F[i - 1].rear.wheelAngle && F[i].chassis.x >= F[i - 1].chassis.x);
  }
  const { d, rig } = couple(stock(CAMARO)), long = S.simulatePass(d, rig, track('club_strip', 1), { launchCaptureSec: 3, captureHz: 60, traceHz: 40 }); assert.equal(long.launchFrames.length, 181); near(long.trace[1].t, 1 / 40, 1e-3);
});
test('a plain torque function works, is repeatable, and nothing is mutated', () => {
  const custom = { gears: [2.9, 1.8, 1.3, 1], final: 3.9, shiftTime: .15, redline: 7000, shiftAt: 6800, launchRpm: 4000, efficiency: .88, drive: 'RWD', massKg: 1400, wheelRadiusM: .34, crankI: .15, torqueAt: (rpm, gear, load) => (300 + 150 * Math.sin(Math.PI * rpm / 8000)) * load / 100 };
  const rig = S.buildRig(custom, [SLICK, PRO_4]), t = track('no_prep', 4), before = JSON.stringify([custom, rig, t]), a = checkPass(S.simulatePass(custom, rig, t), rig), b = S.simulatePass(custom, rig, t); assert.deepEqual(a, b); assert.equal(JSON.stringify([custom, rig, t]), before);
  assert.equal(rig.radiusM, .34); for (const r of a.trace) assert.ok(r.rpm <= 7000); const weak = checkPass(S.simulatePass({ ...custom, torqueAt: () => 60 }, rig, t)); assert.ok(weak.et > a.et + 4);
  const stepped = { ...custom, torqueAt: undefined, initialState: { n: 0 }, stepEngine: (rpm, gear, load, dt, state) => ({ tq: load * 4, state: { n: state.n + dt } }) }; assert.deepEqual(S.simulatePass(stepped, rig, t).times, S.simulatePass(stepped, rig, t).times); assert.equal(stepped.initialState.n, 0);
  assert.throws(() => S.simulatePass({ ...custom, torqueAt: null }, rig, t)); assert.throws(() => S.simulatePass({ ...custom, torqueAt: () => NaN }, rig, t)); assert.throws(() => S.simulatePass({ ...custom, gears: [] }, rig, t)); assert.throws(() => S.simulatePass(custom, null, t)); assert.throws(() => S.simulatePass(custom, rig, {})); assert.throws(() => S.runVariants(custom, rig, 'street', []));
});

// ---------- 7. live coupling ----------
test('real engine, parts bench and race lab builds run on every surface', () => {
  const builds = [['2016 Camaro SS', stock(CAMARO)], ['Camaro turbo, slicks, full drag kit', fit(BIG, SLICK, PRO_KIT, PRO_4, BARS)], ['1993 Supra Turbo', stock(SUPRA)], ['2007 BMW 335i', stock(E92)], ['1993 RX-7', stock(RX7)], ['GT-R (AWD)', stock(GTR)], ['Civic Type R (FWD)', stock(TYPE_R)]];
  for (const [name, config] of builds) {
    const { d, rig } = couple(config), out = PRESETS.map(preset => checkPass(S.simulatePass(d, rig, track(preset, 1)), rig)), lab = R.run(config); assert.equal(rig.massKg, d.setup.mass); assert.equal(rig.tireGrip, d.setup.grip);
    // Trap speed depends on power, mass and drag, which this module shares with RaceLab. On the prepped strip the two must agree.
    near(out[0].trap, lab.trap, 4, name + ' trap'); note(`${name}: prepped ${f3(out[0].sixtyFt)} / ${f3(out[0].et)} s at ${out[0].trap.toFixed(1)} mph, club ${f3(out[1].et)}, no-prep ${f3(out[2].et)}, street ${f3(out[3].et)}, dewy ${f3(out[4].et)}. RaceLab strip ${f3(lab.times[60])} / ${f3(lab.et)} at ${lab.trap.toFixed(1)}`);
  }
  assert.ok(R.setup(builds[1][1]).x.crankHp > 1000); assert.equal(couple(stock(GTR)).rig.drive, 'AWD'); assert.equal(couple(stock(TYPE_R)).rig.drive, 'FWD');
});
test('the shared engine drives the wheels and is left untouched', () => {
  const config = fit(BIG, SLICK), { d, rig } = couple(config), x = d.setup.x, before = JSON.stringify([x.g.tune, x.rows[20], M.solve(config).crankHp]), p = S.simulatePass(d, rig, track('prepped_strip', 1)); assert.equal(JSON.stringify([x.g.tune, x.rows[20], M.solve(config).crankHp]), before);
  assert.deepEqual(p, S.simulatePass(d, rig, track('prepped_strip', 1)), 'turbo state must not leak between passes'); assert.ok(Math.max(...p.trace.map(r => r.crankHp)) <= x.crankHp * 1.005 && Math.max(...p.trace.map(r => r.psi)) > 10); for (const r of p.trace) assert.ok(r.rpm <= x.rpm && r.axleTorqueNm <= x.hold * 1.355818 * d.setup.gears[0] * d.setup.final * x.efficiency + 1);
  const ecu = fit(BIG, 'ecu_full_standalone_ecu'), run = tune => { const c = couple(ecu, {}, { tune }); return S.simulatePass(c.d, c.rig, track('club_strip', 1), { driver: false }); }, wild = run({}), tc = run({ tractionControl: 100 }); assert.ok(tc.runInfo.spinTimeSec < wild.runInfo.spinTimeSec && tc.sixtyFt < wild.sixtyFt, 'traction control');
  const staged = couple(config, {}, { stageSec: 2 }), hot = S.simulatePass(staged.d, staged.rig, track('prepped_strip', 1)); assert.ok(hot.trace[1].psi > p.trace[1].psi); assert.throws(() => S.fromRaceLab({}, M, config));
});

// ---------- 8. stress ----------
test('50 random cars, surfaces and setups stay finite, bounded and finish', () => {
  const pick = picker(20261222), cars = M.D.cars.filter(c => c.engine_layout !== 'Electric'), tires = [null, ...Object.keys(S.TIRE_OF)], susp = [null, ...Object.keys(S.SUSPENSIONS).filter(k => k !== 'stock')], links = [null, 'chassis_traction_bars', 'chassis_ladder_bars', 'chassis_4_link_conversion', PRO_4], body = [null, null, BARS, 'chassis_battery_relocation', 'chassis_chromoly_back_half', 'chassis_10_point_chromoly_cage', 'wheels_drag_skinny_fronts_front'];
  const slowest = { et: 0 }, drives = new Set(); let hops = 0;
  for (let i = 0; i < 50; i++) {
    const car = pick(cars), kind = pick(['factory', 'turbo', 'nitrous']); let config = M.start(car.id, null, kind); for (const id of [pick(tires), pick(susp), pick(links), pick(body), pick(body)]) if (id && M.fits(config, id)) config = fit(config, id);
    const n = (a, b) => pick(Array.from({ length: 21 }, (_, k) => a + (b - a) * k / 20)), tune = { tirePsi: n(10, 36), frontReboundClicks: n(1, 10), rearBumpClicks: n(1, 10), rearReboundClicks: n(1, 10), antiSquatPct: n(65, 150), wheelieBarHeightIn: n(2.5, 8), tireTempC: n(25, 130) }, preset = pick(PRESETS), seed = pick([1, 7, 42, 1234, 99991]);
    // Raw catalog parts, so suspension the fitment rules would call unused is exercised too.
    const d = S.fromRaceLab(R, M, config), rig = S.buildRig(d, config.parts.map(id => M.byId[id]), tune), at = `#${i} ${car.id} ${kind} ${config.parts.join()} ${preset} ${seed} ${JSON.stringify(tune)}`;
    try { const p = checkPass(S.simulatePass(d, rig, track(preset, seed), pick([{}, { driver: false }, { launchRampSec: .02 }])), rig); drives.add(rig.drive); hops += p.runInfo.wheelHopCount; if (p.et > slowest.et) Object.assign(slowest, { et: p.et, car: car.id }); } catch (e) { e.message = at + '\n' + e.message; throw e; }
  }
  assert.equal(drives.size, 3); note(`Stress: 50 of 50 finished, slowest ${f3(slowest.et)} s (${slowest.car}), ${hops} hop cycles in total`);
});

let failed = 0, ran = 0; const only = process.argv[2] || '', shard = /^(\d+)\/(\d+)$/.exec(only);
for (const [i, [name, fn]] of tests.entries()) { if (shard ? i % shard[2] !== shard[1] - 1 : !name.includes(only)) continue; ran++; try { fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name + '\n     ' + String(e.stack || e).slice(0, 700)); } }
console.log('\nModel numbers (uncalibrated):'); for (const n of notes) console.log('  ' + n);
console.log(`\n${ran} of ${tests.length} tests run, ${failed} failed`); process.exitCode = failed ? 1 : 0;
