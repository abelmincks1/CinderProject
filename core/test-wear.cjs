// Run from anywhere: node core/test-wear.cjs
// Unit tests of the contract alone. engine/test-durability.js checks that the engine layer gives the same numbers.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const file = path.join(__dirname, 'wear.js'), W = require(file), C = W.DEFAULT_WEAR_CONFIG, R = W.REPAIR_CONFIG;
const parts = JSON.parse(fs.readFileSync(path.join(__dirname, '../game/data/parts_database.json'), 'utf8')).parts;
const tests = [], test = (name, fn) => tests.push([name, fn]);
const near = (a, b, msg) => assert(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} vs ${b}`);
const freeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o) };
const ALL = { block: 100, piston: 100, rod: 100, crank: 100, cam: 100, clutch: 100, trans: 100, drive: 100 };
const race = (o = {}, cfg) => W.estimateSessionWear({ kind: 'race', cond: ALL, ...o }, cfg);

test('owner decisions are the constants, and nobody can change them by accident', () => {
  assert.deepEqual([C.clutchCapLoss, C.clutchSessionMax], [.20, 1.25], 'D-CLUTCH');
  assert.deepEqual([C.sessionLoss.dyno, C.sessionLoss.race, C.loseMod, C.overloadStep, C.overloadMax, C.heatMod], [1, 1, .5, .02, .20, 1.10]);
  assert.deepEqual([C.warnAt, C.criticalAt, C.diagnosticOnly], [40, 20, false]);
  assert.deepEqual([R.repairRate, R.failSurcharge, R.minFee, R.refillRate, R.refillMin], [.40, 1.5, 20, .10, 10]);
  for (const o of [C, C.sessionLoss, R, R.stockShare, W.DURABLE_SUBCATEGORIES, W.DURABLE_COMPONENTS, W.DURABLE_COMPONENTS.cam]) assert(Object.isFrozen(o));
});
test('a dyno session is a flat -1 whatever happened, and leaves streaks alone', () => {
  const r = W.estimateSessionWear({ kind: 'dyno', cond: ALL, won: false, overheated: true, peak: { piston: 3, clutch: 2 }, streak: { piston: 7 } });
  for (const c in ALL) { assert.equal(r.loss[c], 1); assert.equal(r.cond[c], 99); assert.equal(r.risk[c].hazardPerSecond, 0) }
  assert.equal(r.streak.piston, 7); assert(!r.mods.piston.overloaded);
});
test('a race costs 1, half when lost, 10% more when overheated, nothing when never loaded', () => {
  assert.equal(race().loss.rod, 1); assert.equal(race({ won: false }).loss.rod, .5); near(race({ overheated: true }).loss.rod, 1.1);
  near(race({ secHot: 10 }).loss.rod, 1.1); assert.equal(race({ secHot: 9.9 }).loss.rod, 1); near(race({ won: false, overheated: true }).loss.rod, .55);
  const idle = race({ loaded: false }); assert(Object.values(idle.loss).every(x => x === 0)); assert.deepEqual(idle.cond, ALL);
});
test('overload streak: +2% per race, +20% at most, per part, reset by one calm race', () => {
  let streak = {}, cond = ALL; const m = [];
  for (let i = 0; i < 14; i++) { const r = race({ cond, streak, peak: { piston: 1.5 } }); ({ streak, cond } = r); m.push(r.mods.piston.overload); assert.equal(r.mods.rod.overload, 1) }
  near(m[0], 1.02); near(m[4], 1.10); near(m[9], 1.20); near(m[13], 1.20);
  assert.equal(race({ streak, peak: { piston: 1 } }).streak.piston, 0, 'exactly at the limit is not overloaded');
});
test('D-CLUTCH: the clutch never loses more than 1.25 points in a session', () => {
  const r = race({ peak: { clutch: 2, trans: 2 }, streak: { clutch: 20, trans: 20 }, overheated: true });
  assert.equal(r.loss.clutch, 1.25); near(r.loss.trans, 1.32);
});
test('D-CLUTCH: a worn clutch holds at most 20% less torque, in a straight line', () => {
  assert.equal(W.computeClutchCap(500, 100), 500); assert.equal(W.computeClutchCap(500, 0), 400); near(W.computeClutchCap(500, 50), 450);
  assert.equal(W.computeClutchCap(500, 0, { diagnosticOnly: true }), 500, 'diagnostic mode never slips');
  assert.throws(() => W.computeClutchCap(500, NaN), TypeError); assert.throws(() => W.computeClutchCap(500, 101), RangeError);
});
test('a part that reaches 0 fails for certain; a failed part stops wearing', () => {
  const r = race({ cond: { trans: .5, rod: 50 } }); assert.deepEqual(r.failed, { trans: true }); assert.equal(r.cond.trans, 0); assert.equal(r.projected.band.trans, 'failed');
  assert.equal(race({ cond: { rod: 50 }, failed: { rod: true } }).loss.rod, 0);
});
test('hazard counts wear once and is zero at or under the limit and on the dyno', () => {
  near(W.hazardRate(1.5, 100), .001); near(W.hazardRate(1.5, 20), .0042); assert.equal(W.hazardRate(1, 0), 0); assert.equal(W.hazardRate(2, 0, 'dyno'), 0);
  for (const p of [100, 60, 20, 0]) near(W.freshStress(1.2 / (.75 + .25 * p / 100), p), 1.2);
});
test('diagnosticOnly projects everything and changes nothing, from the snapshot or the config', () => {
  const snap = { cond: { piston: .5, clutch: 30 }, peak: { piston: 1.4 }, streak: { piston: 2 } }, live = race(snap);
  for (const d of [race({ ...snap, diagnosticOnly: true }), race(snap, { diagnosticOnly: true })]) {
    assert.deepEqual([d.cond, d.streak, d.failed], [snap.cond, snap.streak, {}]);
    assert.deepEqual([d.loss, d.projected, d.risk], [live.loss, live.projected, live.risk]); assert(d.projected.failed.piston && d.risk.piston.hazardPerSecond > 0);
  }
  assert.equal(live.cond.piston, 0); assert(!race({ ...snap, diagnosticOnly: false }, { diagnosticOnly: true }).diagnosticOnly, 'the snapshot wins');
});
test('inputs are never mutated and outputs share nothing with them', () => {
  const snap = freeze({ kind: 'race', cond: { ...ALL, piston: 1 }, peak: { piston: 2 }, streak: { piston: 1 }, failed: { rod: true }, diagnosticOnly: true });
  const r = W.estimateSessionWear(snap); r.cond.piston = 5; r.failed.x = 1; r.projected.cond.block = 0;
  W.computeRepairQuote(freeze([{ subcategory: 'pistons', price: 100 }]), freeze({ piston: 50 }), freeze({ piston: true }));
  const live = race(); live.cond.block = 1; assert.equal(live.projected.cond.block, 99);
});
test('bands: worn at 40, critical at 20, failed wins', () => {
  assert.deepEqual([100, 40.01, 40, 20.01, 20, 0].map(p => W.band(p)), ['good', 'good', 'worn', 'worn', 'critical', 'critical']); assert.equal(W.band(100, true), 'failed');
});
test('durable parts only: catalog check, factory turbos exempt', () => {
  const subs = new Set(parts.map(p => p.subcategory)); for (const s of W.DURABLE_SUBCATEGORIES) assert(subs.has(s), s);
  for (const s of ['air_intake', 'exhaust_system', 'intercooler', 'radiator', 'injectors', 'fuel_pump', 'ecu', 'crank_pulley', 'blower_pulley', 'differential', 'axles_driveshaft', 'nitrous_system', 'wastegate']) { assert(subs.has(s), s); assert(!W.isDurable({ subcategory: s }), s) }
  assert(!W.durableComponents({ parts: [] }).includes('drive')); assert(W.durableComponents({ parts: [{ subcategory: 'single_turbo' }] }).includes('drive'));
  assert.deepEqual(W.durableComponents({ rotary: true }), ['rotor', 'clutch', 'trans']); assert.deepEqual(W.durableComponents({ ev: true }), ['motor', 'trans']);
  for (const bad of ['radiator', 'nitrous', 'constructor']) assert.throws(() => race({ cond: { [bad]: 50 } }), RangeError);
});
test('repair quote: 40% at full wear, 1.5x when failed, $20 minimum, worst first', () => {
  const q = (p, c, f, k) => W.computeRepairQuote(p, c, f, k), rods = { subcategory: 'connecting_rods', price: 2000 };
  assert.equal(q([rods], { rod: 0 }).total, 800); assert.equal(q([rods], { rod: 50 }).total, 400); assert.equal(q([rods], { rod: 0 }, { rod: true }).total, 1200); assert.equal(q({ rod: 2000 }, { rod: 0 }, ['rod']).total, 1200);
  assert.equal(q([rods], { rod: 99.9 }).total, 20); assert.equal(q([rods], { rod: 99.9 }, ['rod']).total, 30, 'surcharge applies to the minimum'); assert.equal(q([rods], { rod: 100 }).total, 0);
  const all = q([rods, { subcategory: 'pistons', price: 1000 }, { subcategory: 'radiator', price: 9e9 }], { rod: 60, piston: 10 }); assert.deepEqual(all.items.map(i => i.key), ['piston', 'rod']); assert.equal(all.total, 360 + 320);
  assert.equal(q([{ subcategory: 'camshaft', price: 500 }, { subcategory: 'cylinder_head', price: 1500 }], { cam: 0 }).total, 800, 'cams and heads share a row');
});
test('repair quote: factory parts are valued from the car or swap, and an unpriced part throws', () => {
  const q = (c, k) => W.computeRepairQuote([], c, {}, k).total;
  assert.equal(q({ clutch: 0 }, { carPrice: 40000 }), 240); assert.equal(q({ trans: 0 }, { carPrice: 40000 }), 400);
  assert.equal(q({ block: 0 }, { carPrice: 10000 }), 264, '$3,000 engine floor'); assert.equal(q({ block: 0 }, { swapPrice: 10000 }), 880);
  assert.throws(() => q({ block: 0 }), /No base price/); assert.throws(() => q({ drive: 50 }, { carPrice: 40000 }), /factory units never wear/);
});
test('nitrous refill: 10% of the kit by the share used, $10 minimum, free when full', () => {
  const kit = { price: 1500 }; assert.deepEqual([0, 50, 99, 100].map(p => W.computeRefillCost(kit, p)), [150, 75, 10, 0]);
  assert.throws(() => W.computeRefillCost(null, 50), /No nitrous kit/); assert.throws(() => W.computeRefillCost(kit, 120), RangeError);
});
test('impact.js comparison: same at the limit, impact runs away, the streak model stays bounded', () => {
  const at = x => W.compareImpactFormula(x), src = fs.readFileSync(path.join(__dirname, '../research/04-parts-impact/impact.js'), 'utf8');
  assert(/WEAR_K=20/.test(src) && /1\+WEAR_K\*over\*over/.test(src), 'impact.js still uses the formula compared here');
  for (const x of [-1, 0]) { const r = at(x); assert.deepEqual([r.impact.pointsPerRace, r.unified.firstRace, r.impact.racesToWarning, r.unified.racesToWarning], [1, 1, 60, 60]) }
  near(at(.1).ratioAtCap, 1); near(at(.5).impact.pointsPerRace, 6); assert.equal(at(.5).impact.racesToWarning, 10);
  for (const x of [.01, .5, 3]) { near(at(x).unified.firstRace, 1.02); near(at(x).unified.cappedRace, 1.2); assert.equal(at(x).unified.racesToWarning, 51) }
  assert(at(1).unified.hazardPerSecond > at(.5).unified.hazardPerSecond); assert.throws(() => at(NaN), TypeError);
});
test('bad input is loud', () => {
  assert.throws(() => W.estimateSessionWear({ kind: 'road', cond: ALL }), RangeError); assert.throws(() => race({ cond: null }), TypeError);
  assert.throws(() => race({ cond: { rod: NaN } }), TypeError); assert.throws(() => race({ peak: { rod: NaN } }), TypeError); assert.throws(() => race({ streak: { rod: -1 } }), RangeError);
});
test('standalone: no requires, and it loads as a plain browser script', () => {
  const src = fs.readFileSync(file, 'utf8'); assert(!/\brequire\s*\(|\bdocument\b|\bwindow\b/.test(src));
  const ctx = vm.createContext({}); vm.runInContext(src, ctx); assert.equal(ctx.CinderWear.computeClutchCap(100, 0), 80); assert.deepEqual(Object.keys(ctx.CinderWear), Object.keys(W));
});

let bad = 0; for (const [name, fn] of tests) { try { fn(); console.log('PASS', name) } catch (e) { bad++; console.log('FAIL', name, '\n    ', e.stack.split('\n').slice(0, 4).join('\n     ')) } }
console.log(`\n${tests.length - bad}/${tests.length} passed`); process.exitCode = bad ? 1 : 0;
