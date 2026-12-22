'use strict';
// Tests for the heat and durability CONCEPT layer v0.3.2 (engine/cinder-durability.js). Run: node engine/test-durability.js
const assert = require('node:assert/strict');
const { U, E, D, build, CAM, SUP } = require('./durability-scenarios.js');
let n = 0; const tests = (name, fn) => { fn(); n++; console.log('PASS', name) };
const SUPPORT = ['14-71 Drag Blower', 'Dominator ECU', 'Big-Bore Injectors', 'Dual Race Fuel Pumps', 'Race Ice-Box Intercooler'];
const peakHp = rows => Math.max(...rows.map(r => r.hp));
const finite = o => { for (const [k, v] of Object.entries(o)) if (typeof v === 'number') assert(Number.isFinite(v), k) };
const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const EV = D.engines.find(e => e.aspiration === 'Electric'), ROT = D.engines.find(e => /rotary/i.test(e.id)), RX = 'mazda_rx_7_fd3s_1993';
const FLOOR = 20 + 21 * 5 / 9;
const session = (g, s, kind, o = {}, pullO = {}) => { U.begin(g, s, kind); U.pull(g, s, { airMph: 60, ...pullO }); return U.end(g, s, o) };

tests('fixtures exist (rotary, electric)', () => assert(D.cars.some(c => c.id === RX) && EV && ROT));

tests('with no wear and no soak the layer reproduces the engine row exactly (cars, swaps, EV, rotary; dyno and road with factory temps)', () => {
  const ids = [...new Set([...D.cars.map(c => c.id).filter((_, i) => i % 4 === 0), RX])]; let checked = 0;
  for (const id of ids) {
    const g = E.build(id, [], null, { map: 'base' }), rpm = Math.round(g.red * .8), a = E.step(g, E.initialState(g), { rpm, dt: .1 }).row;
    const b = U.step(g, U.newState(g, { mode: 'dyno' }), { rpm, dt: .1 }); assert.equal(b.hp, a.hp, id); assert.equal(b.soakEff, 1); finite(b); checked++;
  }
  for (const e of [...D.engines.filter((_, i) => i % 3 === 0), EV, ROT]) {
    const g = E.build(CAM, [], e.id, { map: 'base' }), rpm = Math.round(g.red * .7), a = E.step(g, E.initialState(g), { rpm, dt: .1 }).row;
    const b = U.step(g, U.newState(g, { mode: 'dyno' }), { rpm, dt: .1 }); assert.equal(b.hp, a.hp, e.id); finite(b); checked++;
  }
  assert(checked > 25, String(checked));
});

tests('durable parts only: components list and basis never include supporting mods', () => {
  const g = E.build(CAM, SUPPORT, null, { map: 'competition', boost: 16 });
  const c = U.components(g); assert(c.includes('drive') && c.includes('clutch') && c.includes('trans') && !c.includes('driveline') && !c.includes('cooling'), c.join());
  for (const bad of ['radiator', 'intercooler', 'exhaust', 'intake', 'ecu', 'fuel_injectors', 'fuel_pump', 'nitrous', 'downpipe', 'header', 'differential', 'axles_driveshaft', 'wastegate', 'pulley'])
    assert(!U.durable({ subcategory: bad }), bad);
  for (const ok of ['pistons', 'connecting_rods', 'crankshaft', 'camshaft', 'cylinder_head', 'block_upgrade', 'single_turbo', 'multi_turbo', 'supercharger_kit', 'apex_seals', 'clutch', 'transmission']) assert(U.durable({ subcategory: ok }), ok);
  const cats = new Set(D.parts.map(p => p.subcategory)); for (const sub of Object.values(require('./cinder-durability.js').BASIS).flat()) assert(cats.has(sub), 'catalog has ' + sub);
  assert.deepEqual(U.components(E.build(RX, [], null, { map: 'base' })), ['rotor', 'clutch', 'trans']);
  assert.deepEqual(U.components(E.build(CAM, [], EV.id, { map: 'base' })), ['motor', 'trans']);
  assert(!U.components(E.build(CAM, [], null, { map: 'base' })).includes('drive'));
  // an unrelated mod changes nothing about wear or price
  const a = U.newState(g), g2 = E.build(CAM, SUPPORT.concat('Dual Radiator Kit'), null, { map: 'competition', boost: 16 }); assert.deepEqual(Object.keys(a.cond), U.components(g2));
  assert.equal(U.quote(g, Object.assign(U.newState(g), { cond: { ...a.cond, piston: 50 } })).total, U.quote(g2, Object.assign(U.newState(g2), { cond: { ...a.cond, piston: 50 } })).total);
});

tests('a loaded dyno session costs about 1 point per durable part, and nothing breaks on the dyno', () => {
  const g = build(CAM, SUPPORT, { boost: 22 }), s = U.newState(g, { mode: 'dyno' });
  const r = session(g, s, 'dyno'); assert(r.loaded);
  for (const c in s.cond) { assert(Math.abs(s.cond[c] - 99) < 1e-9, c + ' ' + s.cond[c]); assert.equal(r.loss[c], 1) }
  for (let i = 0; i < 40; i++) session(g, s, 'dyno'); assert(!s.engineOut && Object.keys(s.failed).length === 0);
  assert(Math.abs(Math.min(...Object.values(s.cond)) - 59) < 1e-9, 'flat -1 even when overloaded: 41 sessions leave 59');
});

tests('dyno heat: no heat effect on power, repeat pulls identical, ambient and cooling parts do not matter', () => {
  const g = build(CAM, [...SUPPORT, 'Race Multi-Disc Clutch'], { boost: 20 }), s = U.newState(g, { mode: 'dyno', ambient: 40 });   // clutch out of the way: its wear cap is a separate rule
  const hp = []; for (let i = 0; i < 6; i++) { U.begin(g, s, 'dyno'); hp.push(peakHp(U.pull(g, s, { airMph: 0 }))); U.end(g, s) }
  for (const h of hp.slice(1)) assert(Math.abs(h - hp[0]) / hp[0] < 1e-3, hp.join());   // only the 1 point of unit wear per session shows
  assert.equal(s.log.soak, 1); assert(s.coolant === 88 && s.log.peak.coolant === 40);
});

tests('wear needs real load: an idle or parked session costs nothing, and a road drive costs nothing', () => {
  const g = E.build(CAM, [], null, { map: 'base' }), s = U.newState(g, { mode: 'race' });
  U.begin(g, s, 'race'); U.rest(g, s, 30); const r = U.end(g, s); assert(!r.loaded); for (const c in s.cond) assert.equal(s.cond[c], 100);
  const s2 = U.newState(g, { mode: 'road', warm: true }); U.pull(g, s2, { airMph: 60 }); U.hold(g, s2, 60, { rpm: 3000, load: 40 }); for (const c in s2.cond) assert.equal(s2.cond[c], 100);
});

tests('losing a race costs less than winning; the loss modifier is the constant', () => {
  const g = E.build(CAM, [], null, { map: 'base' }), w = U.newState(g, { mode: 'race' }), l = U.newState(g, { mode: 'race' });
  session(g, w, 'race', { won: true }); session(g, l, 'race', { won: false });
  for (const c in w.cond) assert(Math.abs((100 - l.cond[c]) / (100 - w.cond[c]) - U.K.loseMod) < 1e-9, c);
  assert(U.K.loseMod < 1);
  const d = U.newState(g, { mode: 'dyno' }); session(g, d, 'dyno', { won: false }); for (const c in d.cond) assert(Math.abs(d.cond[c] - w.cond[c]) < 1e-9, 'dyno ignores won');
});

tests('constant overloading nudges decay up (capped), and one calm session resets it', () => {
  const g = build(CAM, SUPPORT, { boost: 28, fuel: 'E85' }), s = U.newState(g, { mode: 'race' }), loss = [];
  for (let i = 0; i < 12; i++) { const r = session(g, s, 'race'); loss.push(r.loss.piston); assert(r.mods.piston.overloaded, 'build is overloaded') }
  assert(loss[1] > loss[0] && loss[3] > loss[1], loss.map(x => x.toFixed(3)).join());
  const base = U.K.sessionLoss.race * (1 + U.K.overloadMax); assert(loss.at(-1) >= base - 1e-9 && loss.at(-1) <= base * U.K.heatMod + 1e-9, 'capped at +20% (plus the heat bump if it ran hot): ' + loss.at(-1));
  const calm = E.build(CAM, [], null, { map: 'base' }), c = U.newState(calm, { mode: 'race' }); c.streak.piston = 6;
  const r = session(calm, c, 'race'); assert.equal(r.mods.piston.overload, 1); assert.equal(c.streak.piston, 0);
  const dy = U.newState(g, { mode: 'dyno' }); for (let i = 0; i < 5; i++) session(g, dy, 'dyno'); assert.equal(dy.streak.piston, 0, 'dyno never builds an overload streak');
});

tests('a stock car never starts an overload streak, even when its parts are well worn', () => {
  for (const id of [CAM, SUP, RX]) {
    const g = E.build(id, [], null, { map: 'base' }), s = U.newState(g, { mode: 'race', cond: { block: 40, piston: 40, rod: 40, crank: 40, cam: 40, clutch: 40, trans: 40, drive: 40, rotor: 40 } });
    for (const c of Object.keys(s.cond)) if (!U.components(g).includes(c)) delete s.cond[c];
    for (let i = 0; i < 6; i++) { const r = session(g, s, 'race'); for (const c in s.cond) assert(!r.mods[c].overloaded && r.mods[c].overload === 1, id + ' ' + c) }
  }
});

tests('overheating adds a small wear bump to the session (heat mod), and only in road/race', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g, { warm: true, ambient: 40, mode: 'race' });
  U.begin(g, s, 'race'); U.hold(g, s, 120, { rpm: 5200, airMph: 20 }); const r = U.end(g, s);
  assert(s.log.peak.coolant > 106 && r.mods.piston.heat === U.K.heatMod, String(s.log.peak.coolant));
  const d = U.newState(g, { mode: 'dyno' }); U.begin(g, d, 'dyno'); U.hold(g, d, 120, { rpm: 5200, airMph: 0 }); assert.equal(U.end(g, d).mods.piston.heat, 1);   // dyno is flat
});

tests('heat soak is a small, capped efficiency modifier; the engine is not fed soak', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g, { warm: true, ambient: 35, mode: 'road' });
  const a = U.hold(g, s, 5, { rpm: 5200, airMph: 40 }).at(-1); const b = U.hold(g, s, 240, { rpm: 5200, airMph: 20 }).at(-1);
  assert(b.soakEff < a.soakEff && b.soakEff >= 1 - U.K.soakCap - 1e-12, a.soakEff + ' ' + b.soakEff);
  assert(s.log.soak === b.soakEff && b.soakEff > .95);
  const e = E.step(g, s.eng, { rpm: 5200, dt: .001, load: 100, heat: { coolant: s.coolant, oil: s.oil, charge: s.amb, trans: s.trans } }).row;   // engine row at ambient charge
  assert(Math.abs(b.hp / b.soakEff - e.hp) / e.hp < .02, 'only the modifier differs from an ambient-charge engine row');
  const ev = E.build(CAM, [], EV.id, { map: 'base' }), se = U.newState(ev, { warm: true, mode: 'road' }); U.hold(ev, se, 60, { rpm: 6000 }); assert.equal(se.log.soak, 1);
});

tests('a blower heats and rebounds to 21 F above ambient between pulls; its wear follows the unit condition', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g, { warm: true, mode: 'race' });
  U.begin(g, s, 'race'); U.pull(g, s, { airMph: 60 }); U.end(g, s); assert(s.eng.blowerTemp > FLOOR + 10, String(s.eng.blowerTemp));
  U.rest(g, s, 120, { airMph: 0 }); assert(Math.abs(s.eng.blowerTemp - FLOOR) < .5 && s.eng.blowerTemp >= FLOOR - 1e-9, String(s.eng.blowerTemp));
  s.cond.drive = 60; U.step(g, s, { rpm: 4000, dt: .1 }); assert(Math.abs(s.eng.blowerWear - 40) < .01, String(s.eng.blowerWear));   // overwritten from condition every step
  const d = U.newState(g, { mode: 'dyno' }); U.begin(g, d, 'dyno'); U.pull(g, d, {}); assert(Math.abs(d.eng.blowerTemp) > 0); U.end(g, d);
});

tests('hot-day heat: stock radiator vs dual radiator on a 770 hp build, road mode', () => {
  const run = parts => { const g = build(CAM, parts, { boost: 20 }), s = U.newState(g, { warm: true, ambient: 38, mode: 'road' }); U.hold(g, s, 110, { rpm: 5200, airMph: 40 }); return s.coolant };
  const a = run(SUPPORT), b = run(SUPPORT.concat('Dual Radiator Kit')); assert(a > b + 8 && a > 106, a + ' ' + b);
  const g = E.build(CAM, [], null, { map: 'base' }), s = U.newState(g, { warm: true, mode: 'road' }); U.hold(g, s, 600, { rpm: 3600, load: 70, airMph: 80 }); assert(s.coolant < 100 && s.coolant > 80, String(s.coolant));
});

tests('failure fails the engine: all output stops, state is kept, only a repair clears it; no failure on the dyno', () => {
  const g = build(CAM, SUPPORT, { boost: 26 }), s = U.newState(g, { warm: true, mode: 'race' }); let i = 0;
  for (; i < 600 && !s.engineOut; i++) { U.begin(g, s, 'race'); U.pull(g, s, { airMph: 60, rng: lcg(43 + i) }); U.end(g, s) }   // seed chosen so one part breaks from overload before the others wear out
  assert(s.engineOut, 'failed within 600 passes'); const failedKey = Object.keys(s.failed)[0];
  const r = U.step(g, s, { rpm: 4000, dt: .1 }); assert.equal(r.hp, 0); assert(r.guard.some(x => /Engine out/.test(x)));
  assert.equal(s.cond[failedKey], 0); const q = U.quote(g, s), it = q.items.find(x => x.key === failedKey); assert(it.failed && it.cost > 0);
  U.repair(g, s, failedKey); assert(!s.engineOut && !s.failed[failedKey] && U.step(g, s, { rpm: 4000, dt: .1 }).hp > 0);
  const d = build(CAM, SUPPORT, { boost: 30 }), sd = U.newState(d, { mode: 'dyno' }); for (let k = 0; k < 40; k++) session(d, sd, 'dyno', {}, { rng: lcg(k) }); assert(!sd.engineOut);
});

tests('a worn part that is overloaded fails sooner (hazard rises with wear)', () => {
  const g = build(CAM, SUPPORT, { boost: 24 }), rate = cond => { const s = U.newState(g, { warm: true, mode: 'race', cond: { piston: cond } }); U.pull(g, s, { airMph: 60 }); return s.hazard.piston };
  const a = rate(100), b = rate(20); assert(b > a * 1.5 && a > 0, a + ' ' + b);
});

tests('no wear power debuff by default (rarity/collection branch owns it)', () => {
  const g = E.build(CAM, [], null, { map: 'base' }), s = U.newState(g, { mode: 'race', cond: { block: 10, piston: 10, rod: 10, crank: 10, cam: 10, clutch: 10, trans: 10 } });
  const r = U.step(g, s, { rpm: 4500, dt: .1 }), ref = E.step(g, E.initialState(g), { rpm: 4500, dt: .1 }).row; assert.equal(r.derate, 1);
  assert(r.hp <= ref.hp && r.hp > ref.hp * .5, 'health factor in the engine may trim stress only');
});

tests('display: overall and every durable part show both a bar and points; failed parts show failed', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g, { mode: 'race', cond: { piston: 40, rod: 12 } }); const d = U.display(g, s);
  assert.equal(d.parts.length, Object.keys(s.cond).length); assert(typeof d.overall.bar === 'string' && d.overall.bar.length === 10 && d.overall.points < 100);
  const p = d.parts.find(x => x.key === 'piston'); assert.equal(p.points, 40); assert.equal(p.band, 'worn'); assert.equal(d.parts.find(x => x.key === 'rod').band, 'critical');
  s.failed.rod = true; s.cond.rod = 0; s.engineOut = 'Rods and bearings'; const f = U.display(g, s); assert.equal(f.parts.find(x => x.key === 'rod').band, 'failed'); assert.equal(f.overall.band, 'failed');
});

tests('shop: individual or all, cash-limited, worst first, price follows the installed part; supporting mods are never listed', () => {
  const g = build(CAM, SUPPORT.concat('Billet Rods', 'Billet Pro Mod Pistons'), { boost: 20 }), s = U.newState(g, { cond: { piston: 30, rod: 60, block: 90, clutch: 80 } });
  const q = U.quote(g, s); assert.deepEqual(q.items.map(i => i.key), ['piston', 'rod', 'clutch', 'block']); assert(q.items.every(i => i.cost >= U.K.minFee));
  assert.deepEqual(U.quote(g, s, 'rod').items.map(i => i.key), ['rod']);
  const stock = E.build(CAM, [], null, { map: 'base' }), ss = U.newState(stock, { cond: { piston: 30 } });
  assert(U.quote(g, s, 'piston').total > U.quote(stock, ss, 'piston').total, 'billet pistons cost more to restore than stock');
  const cash = Math.round(q.total * .5), r = U.repair(g, s, 'all', cash); assert(r.spent <= cash && r.repaired.length >= 1 && r.cashLeft === cash - r.spent);
  assert.throws(() => U.quote(g, s, 'cooling'), /non-durable|Unknown/);
  const all = U.repair(g, s, 'all'); for (const c in s.cond) assert.equal(s.cond[c], 100); assert.equal(U.quote(g, s).total, 0); assert(all.spent >= 0);
});

tests('refit: a changed durable part starts fresh, an unchanged one keeps its wear, a removed turbo drops its row', () => {
  const g1 = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g1, { cond: { piston: 50, rod: 50, drive: 70 } });
  const g2 = build(CAM, SUPPORT.concat('Billet Pro Mod Pistons'), { boost: 20 }); const ch = U.refit(g1, g2, s);
  assert(ch.includes('piston') && s.cond.piston === 100 && s.cond.rod === 50 && s.cond.drive === 70);
  const g3 = E.build(CAM, [], null, { map: 'base' }); U.refit(g2, g3, s); assert(!('drive' in s.cond) && s.cond.rod === 50);
});

tests('rotary and EV: own durable rows, finite output, wear and failure work', () => {
  for (const [g, rows] of [[E.build(RX, [], null, { map: 'base' }), ['rotor', 'clutch', 'trans']], [E.build(CAM, [], EV.id, { map: 'base' }), ['motor', 'trans']]]) {
    const s = U.newState(g, { mode: 'race' }); assert.deepEqual(Object.keys(s.cond), rows); session(g, s, 'race'); for (const c of rows) assert(s.cond[c] < 100 && s.cond[c] > 97, c);
    const o = U.summary(g, s); finite(o.weakest); assert(U.display(g, s).parts.length === rows.length);
  }
});

tests('state is plain data: clone and JSON round trip give identical results', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g, { warm: true, mode: 'race' }); session(g, s, 'race');
  const c = U.clone(s), j = JSON.parse(JSON.stringify(s)); const a = U.pull(g, s, {}).at(-1), b = U.pull(g, c, {}).at(-1), d = U.pull(g, j, {}).at(-1);
  assert.equal(a.hp, b.hp); assert.equal(a.hp, d.hp);
});

tests('input errors are loud: bad mode, bad session kind, double begin, end without begin', () => {
  const g = E.build(CAM, [], null, { map: 'base' }), s = U.newState(g);
  assert.throws(() => U.newState(g, { mode: 'bogus' }), RangeError); assert.throws(() => U.setMode(s, 'x'), RangeError);
  assert.throws(() => U.begin(g, s, 'road'), RangeError); U.begin(g, s, 'dyno'); assert.throws(() => U.begin(g, s, 'race'), /already open/); U.end(g, s); assert.throws(() => U.end(g, s), /no open session/);
});

tests('summary reports sessions left per part from the last session', () => {
  const g = E.build(CAM, [], null, { map: 'base' }), s = U.newState(g, { mode: 'race' }); session(g, s, 'race'); const sm = U.summary(g, s);
  assert(sm.sessions === 1 && sm.weakest.sessionsLeft > 50 && sm.weakest.sessionsLeft < 120, JSON.stringify(sm.weakest));
});

tests('overload decay is gradual: +2% on the first overloaded race, +2% more each, capped at +20%; never on the dyno', () => {
  assert.equal(U.K.overloadStep, .02); assert.equal(U.K.overloadMax, .20);
  const g = build(CAM, SUPPORT, { boost: 28, fuel: 'E85' }), s = U.newState(g, { mode: 'race' }), m = [];
  for (let i = 0; i < 14; i++) m.push(session(g, s, 'race').mods.piston.overload);
  assert(Math.abs(m[0] - 1.02) < 1e-9 && Math.abs(m[1] - 1.04) < 1e-9 && Math.abs(m[4] - 1.10) < 1e-9 && Math.abs(m[9] - 1.20) < 1e-9 && m[13] === 1.2, m.join());
  const d = U.newState(g, { mode: 'dyno' }); for (let i = 0; i < 12; i++) { const r = session(g, d, 'dyno'); assert.equal(r.mods.piston.overload, 1); assert.equal(r.loss.piston, 1) }
});

tests('factory turbos and blowers never wear; an aftermarket turbo or blower unit does', () => {
  for (const id of [SUP, RX, 'nissan_skyline_gt_r_r34_1999']) assert(!U.components(E.build(id, [], null, { map: 'base' })).includes('drive'), id);
  const g = build(SUP, ['Small Billet Turbo'].filter(n => D.parts.some(p => p.name === n)), {}), has = U.components(g).includes('drive');
  assert(has === D.parts.some(p => p.name === 'Small Billet Turbo' && p.subcategory === 'single_turbo'), 'aftermarket single turbo gives a drive row when it fits');
  const gb = build(CAM, SUPPORT, { boost: 20 }); assert(U.components(gb).includes('drive'));
});

tests('clutch is its own durable part: a worn clutch caps usable torque, a worn transmission does not', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), cond = { block: 100, piston: 100, rod: 100, crank: 100, cam: 100, drive: 100, clutch: 100, trans: 100 };
  const pk = c => { const s = U.newState(g, { mode: 'race', warm: true, cond: { ...cond, ...c } }); return Math.max(...U.pull(g, s, { airMph: 60 }).map(r => r.hp)) };
  const fresh = pk({}), clutchWorn = pk({ clutch: 0 }), transWorn = pk({ trans: 0 });
  assert(Math.abs(transWorn - fresh) / fresh < 1e-9, 'worn transmission: no debuff');
  const stockg = E.build(CAM, [], null, { map: 'base' }), ss = U.newState(stockg, { mode: 'race', cond: { clutch: 0 } });
  const a = U.step(stockg, ss, { rpm: 4500, dt: .1 }), b = U.step(stockg, U.newState(stockg, { mode: 'race' }), { rpm: 4500, dt: .1 });
  assert.equal(a.hp, b.hp, 'a stock car is nowhere near its clutch limit, so a worn clutch costs it nothing');
  const cap = Math.max(stockg.e.stockTqCap || 0), big = build(CAM, ['14-71 Drag Blower', 'Dominator ECU', 'Big-Bore Injectors', 'Dual Race Fuel Pumps', 'Race Ice-Box Intercooler'], { boost: 20 });
  const w = pk({ clutch: 50 }); assert(clutchWorn < w && w < fresh && clutchWorn < fresh * .97, 'a 770 hp build on the stock clutch is capped by wear: ' + [fresh, w, clutchWorn].join());
  const sw = U.newState(g, { mode: 'race', warm: true, cond: { ...cond, clutch: 0 } }), rows = U.pull(g, sw, { airMph: 60 });
  assert(rows.every(r => r.slip <= 1 && r.slip > .5) && (clutchWorn === fresh || rows.some(r => r.slip < 1)));
  const ts = U.newState(g, { mode: 'race', warm: true, cond: { ...cond, trans: 30 } }); assert(U.pull(g, ts, { airMph: 60 }).every(r => r.slip === 1));
});

tests('a transmission wears to failure like other parts and fails the car when it reaches 0', () => {
  const g = E.build(CAM, [], null, { map: 'base' }), s = U.newState(g, { mode: 'race', cond: { trans: .5 } });
  session(g, s, 'race'); assert(s.failed.trans && s.engineOut === 'Transmission' && U.step(g, s, { rpm: 3000, dt: .1 }).hp === 0);
  assert(U.repair(g, s, 'trans').repaired.length === 1 && !s.engineOut);
});

tests('nitrous never wears: the kit has no condition row, the bottle is refilled for cash, the dyno has its own full bottle', () => {
  const g = build(CAM, ['Wet Nitrous 150 Shot'], { map: 'base', nitrous_on: true }), s = U.newState(g, { mode: 'race', warm: true }), kit = g.one('nitrous_system');
  assert(!Object.keys(s.cond).includes('nitrous') && !Object.keys(s.cond).includes('nitrous_system'));
  U.begin(g, s, 'race'); U.hold(g, s, 8, { rpm: 5000 }); U.end(g, s); const used = s.eng.bottle; assert(used < kit.stats.bottle_seconds, 'race uses the bottle');
  U.begin(g, s, 'dyno'); assert.equal(s.eng.bottle, kit.stats.bottle_seconds); U.hold(g, s, 8, { rpm: 5000, mode: 'dyno' }); U.end(g, s); assert.equal(s.eng.bottle, used, 'dyno leaves the player bottle alone');
  const q = U.quote(g, s, 'nitrous'); assert(q.items[0].refill && q.items[0].cost >= U.K.refillMin && q.items[0].cost <= kit.price * U.K.refillRate);
  assert(U.quote(g, s).items.some(i => i.key === 'nitrous'));
  const r = U.repair(g, s, 'nitrous'); assert.equal(s.eng.bottle, kit.stats.bottle_seconds); assert.equal(r.repaired.length, 1); assert.equal(U.quote(g, s, 'nitrous').items.length, 0);
  assert.throws(() => U.quote(E.build(CAM, [], null, { map: 'base' }), U.newState(E.build(CAM, [], null, { map: 'base' })), 'nitrous'), /No nitrous kit/);
  assert(U.display(g, s).nitrous.bar.length === 10);
});

tests('repair is instant cash and costs 40% of the installed part base price at full wear (60% cheaper than buying it)', () => {
  assert.equal(U.K.repairRate, .40);
  const g = E.build(CAM, ['Billet Pro Mod Pistons'].map(n => D.parts.find(p => p.name === n).id), null, { map: 'base' });
  const part = g.parts.find(p => p.subcategory === 'pistons'), s = U.newState(g, { cond: { piston: 0 } }); s.cond.piston = 0;
  const it = U.quote(g, s, 'piston').items[0]; assert.equal(it.cost, Math.round(part.price * .40), part.price + ' ' + it.cost);
  s.cond.piston = 50; assert.equal(U.quote(g, s, 'piston').items[0].cost, Math.round(part.price * .40 * .5));
  const r = U.repair(g, s, 'piston', 1e9); assert.equal(s.cond.piston, 100); assert.equal(r.repaired.length, 1);
});
tests('the dyno clutch cap is a switch: on by default, off keeps dyno power untouched by a worn clutch', () => {
  const g = build(CAM, SUPPORT, { boost: 20 }), pk = (par, c) => { const U2 = require('./cinder-durability.js').make(E, par), s = U2.newState(g, { mode: 'dyno', cond: { clutch: c } }); U2.begin(g, s, 'dyno'); return Math.max(...U2.pull(g, s, {}).map(r => r.hp)) };
  assert(pk({}, 0) < pk({}, 100) * .97); assert(Math.abs(pk({ clutchCapOnDyno: false }, 0) - pk({ clutchCapOnDyno: false }, 100)) / pk({}, 100) < 1e-9);
});
tests('clutch caps: worn torque loss at most 20%, clutch wear at most 1.25 points per session', () => {
  assert.equal(U.K.clutchCapLoss, .20); assert.equal(U.K.clutchSessionMax, 1.25);
  const g = build(CAM, SUPPORT, { boost: 28, fuel: 'E85' }), s = U.newState(g, { mode: 'race', warm: true, ambient: 40 });
  for (let i = 0; i < 14; i++) { U.begin(g, s, 'race'); U.hold(g, s, 30, { rpm: 5500, airMph: 20 }); const r = U.end(g, s); assert(r.loss.clutch <= 1.25 + 1e-12, String(r.loss.clutch)); assert(r.loss.piston >= r.loss.clutch - 1e-12) }
  const s0 = U.newState(g, { mode: 'race', warm: true, cond: { clutch: 0 } }), rows = U.pull(g, s0, { airMph: 60 });
  assert(Math.min(...rows.map(r => r.slip)) >= .5 - 1e-9);
  const fresh = Math.max(...U.pull(g, U.newState(g, { mode: 'race', warm: true }), { airMph: 60 }).map(r => r.tq)), worn = Math.max(...rows.map(r => r.tq));
  const cap = Math.max(g.e.stockTqCap || 0); assert(worn >= Math.min(fresh, cap) * .80 - 1e-6, worn + ' vs ' + fresh + ' cap ' + cap);
});
// ---------- v0.3.2 regressions and the core/wear.js contract ----------
const W = require('../core/wear.js'), MOD = require('./cinder-durability.js');
const near = (a, b, msg, tol = 1e-9) => assert(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${msg}: ${a} vs ${b}`);
const AUTO = 'toyota_gr_supra_3_0_a90_2020', ids = names => names.map(n => D.parts.find(p => p.id === n || p.name === n || (p.aliases && p.aliases.includes(n))).id);
const transHeat = (g, stateO = {}, stepO = {}) => { const s = U.newState(g, { warm: true, mode: 'road', ...stateO }), t0 = s.trans; U.step(g, s, { rpm: 4500, dt: .1, airMph: 40, ...stepO }); return s.trans - t0 };

tests('bug 1: auto and dual-clutch cars use the automatic transmission heat share, without any caller change', () => {
  // The heat put into the gearbox, with the fixed air loss added back, must be exactly the documented share of driveline power.
  const share = (id, parts = [], engine = null, o = {}, i = {}) => {
    const g = E.build(id, ids(parts), engine, { map: 'base' }), s = U.newState(g, { warm: true, mode: 'road', ...o }), t0 = s.trans, k = U.K;
    const r = U.step(g, s, { rpm: Math.round(g.red * .6), dt: .1, airMph: 60, ...i });
    const kw = r.tq / r.soakEff / r.slip * Math.round(g.red * .6) / 5252 * .7457, out = (k.transBase + k.transToAir) * (t0 - s.amb);
    return ((s.trans - t0) / .1 * (k.massTrans[0] + k.massTrans[1] * g.lit) + out) / kw;
  };
  for (const type of ['auto', 'dct', 'manual']) { const c = D.cars.find(x => x.trans_type === type); near(share(c.id), type === 'manual' ? U.K.driveShareManual : U.K.driveShareAuto, c.id + ' ' + type, 1e-6) }
  assert.equal(D.cars.find(c => c.id === CAM).trans_type, 'manual');
  near(share(CAM, [], null, { transType: 'cvt' }), .09, 'state option', 1e-6); near(share(CAM, [], null, {}, { transType: 'auto' }), .09, 'step option', 1e-6);
  near(share(AUTO, [], null, {}, { transType: 'manual' }), .035, 'an explicit manual beats the catalog', 1e-6);
  near(share(CAM, ['Transbrake Automatic']), .09, 'a fitted automatic converts a manual car', 1e-6);
  near(share(AUTO, [], EV.id), .035, 'an electric swap is direct drive in any car', 1e-6);
  const g = E.build(CAM, [], null, { map: 'base' }), hot = transHeat({ ...g, car: { trans_type: 'dct' } });
  assert(hot > transHeat(g) && hot === transHeat({ ...g, trans_type: 'auto' }) && hot === transHeat({ ...g, e: { ...g.e, trans_type: 'auto' } }), 'g.e, g and g.car are all read');
  const s = U.newState(g, { transType: 'dct' }); assert.equal(U.clone(s).transType, 'dct'); assert(!('transType' in U.newState(g)));
});

tests('bug 2: failure hazard counts wear once', () => {
  const g = build(CAM, SUPPORT, { boost: 24 });
  const hz = (c, points) => { const s = U.newState(g, { warm: true, mode: 'race', cond: { [c]: points } }); U.step(g, s, { rpm: 5500, dt: .1 }); return s.hazard[c] };
  for (const c of ['piston', 'block', 'rod']) { assert(hz(c, 100) > 0, c + ' is overloaded'); for (const p of [80, 50, 20, 0]) near(hz(c, p) / hz(c, 100), 1 + (100 - p) / U.K.hazardWorn, c + ' at ' + p, 1e-9) }
  // a worn part that a fresh one would survive has no overload hazard at all
  const calm = E.build(CAM, [], null, { map: 'base' }), s = U.newState(calm, { mode: 'race', warm: true, cond: { rod: 0, piston: 0, crank: 0, block: 0, cam: 0 } }); let engineOver = false;
  for (const r of U.pull(calm, s, { airMph: 60 })) for (const c of ['rod', 'piston', 'crank', 'block', 'cam']) engineOver ||= r.stress[c].use > 1;
  assert(engineOver, 'the engine row itself reports the worn part as over its limit'); for (const c of ['rod', 'piston', 'crank', 'block', 'cam']) assert.equal(s.hazard[c], 0, c);
});

tests('bug 3: with two radiators the last one cools, matching how the engine reads every other part', () => {
  const [small, big] = ids(['Aluminum Radiator', 'Dual Radiator Kit']).map(id => D.parts.find(p => p.id === id)), g0 = build(CAM, SUPPORT, { boost: 20 });
  const withRads = (...r) => { const parts = [...g0.parts, ...r]; return { ...g0, parts, one: sub => parts.filter(p => p.subcategory === sub).at(-1) || null } };
  const run = g => { const s = U.newState(g, { warm: true, ambient: 38, mode: 'road' }); U.hold(g, s, 40, { rpm: 5200, airMph: 40 }); return s.coolant };
  assert.equal(run(withRads(small, big)), run(withRads(big))); assert.equal(run(withRads(big, small)), run(withRads(small))); assert(run(withRads(big)) < run(withRads(small)));
  const { one, ...bare } = withRads(big); const s = U.newState(g0, { warm: true, ambient: 38, mode: 'road' }); U.hold({ ...bare, one: sub => sub === 'radiator' ? undefined : one(sub) }, s, 40, { rpm: 5200, airMph: 40 }); assert.equal(s.coolant, run(withRads(big)), 'falls back to the parts list');
});

tests('bug 4: dyno blower state is the same from newState, begin, pull and step; both wear switches off give a clean dyno', () => {
  assert.equal(U.K.clutchCapOnDyno, true); assert.equal(U.K.blowerWearOnDyno, true);
  const g = build(CAM, SUPPORT, { boost: 20 }), s = U.newState(g, { mode: 'dyno', cond: { drive: 60 } });
  assert.equal(E.initialState(g).blowerTemp, 20); near(s.eng.blowerTemp, FLOOR, 'dyno starts at the idle floor'); assert.equal(s.eng.blowerWear, 40, 'wear follows condition before the first step');
  assert.equal(U.newState(g, { mode: 'road' }).eng.blowerTemp, 20, 'a cold road start is still cold');
  const hot = U.newState(g, { mode: 'race', warm: true }); U.begin(g, hot, 'race'); U.pull(g, hot, { airMph: 60 }); U.end(g, hot); hot.cond.drive = hot.cond.clutch = 100;
  U.begin(g, hot, 'dyno'); near(hot.eng.blowerTemp, FLOOR, 'a dyno visit does not inherit race heat');
  const direct = U.newState(g, { mode: 'dyno' }); assert.equal(U.step(g, hot, { rpm: 5000, dt: .1 }).hp, U.step(g, direct, { rpm: 5000, dt: .1 }).hp, 'a single step reads the same either way');
  const worn = { drive: 0, clutch: 0, piston: 0, block: 0, rod: 0, crank: 0, cam: 0, trans: 0 }, pk = (par, cond) => { const V = MOD.make(E, par), t = V.newState(g, { mode: 'dyno', cond }); return peakHp(V.pull(g, t)) };
  const clean = { clutchCapOnDyno: false, blowerWearOnDyno: false }; assert.equal(pk(clean, worn), pk(clean, {}), 'nothing worn reaches a clean dyno');
  assert(pk({ clutchCapOnDyno: false }, worn) < pk(clean, {}), 'the clutch switch alone leaves the blower'); assert.equal(pk({}, {}), pk(clean, {}));
  const g2 = build(CAM, SUPPORT.concat('Billet Pro Mod Pistons'), { boost: 20 }); s.cond.drive = 60; U.refit(g, g2, s); assert.equal(s.eng.blowerWear, 40, 'refit keeps the blower wear');
  U.repair(g2, s, 'drive'); assert.equal(s.eng.blowerWear, 0);
});

tests('diagnosticOnly: projections, risk and quotes, but no wear, no failure and no slip', () => {
  const g = build(CAM, SUPPORT, { boost: 26 }), cond = { block: 50, piston: 1, rod: 30, crank: 30, cam: 30, drive: 40, clutch: 0, trans: 30 };
  const real = U.newState(g, { mode: 'race', warm: true, cond }), s = U.newState(g, { mode: 'race', warm: true, cond, diagnosticOnly: true }), fresh = U.newState(g, { mode: 'race', warm: true });
  U.begin(g, s, 'race'); U.begin(g, real, 'race'); U.begin(g, fresh, 'race');
  const rows = U.pull(g, s, { airMph: 60, rng: () => 0 }), want = U.pull(g, fresh, { airMph: 60 }); U.pull(g, real, { airMph: 60 });
  assert(!s.engineOut && !Object.keys(s.failed).length, 'rng 0 always fails a live part'); assert.equal(peakHp(rows), peakHp(want), 'power is that of an unworn car');
  assert(rows.every(r => r.slip === 1 && r.diagnosticOnly) && rows.some(r => r.projected.slip < 1), 'slip is reported, not applied'); assert(rows.at(-1).projected.hazard.piston > 0 && s.hazard.piston > 0);
  const r = U.end(g, s), live = U.end(g, real); assert.deepEqual(r.loss, live.loss); assert.deepEqual(r.projected.cond, real.cond); assert.deepEqual(r.projected.failed, real.failed); assert(r.projected.failed.piston);
  assert.deepEqual(s.cond, cond); assert(Object.values(s.streak).every(x => x === 0) && !s.engineOut && s.sessions === 0 && s.session === null);
  const before = JSON.stringify(s), q = U.quote(g, s), rep = U.repair(g, s, 'all'); assert.equal(rep.spent, q.total); assert(rep.diagnosticOnly && rep.repaired.length === q.items.length); assert.equal(JSON.stringify(s), before);
  // per call on a live state, and an explicit false on a diagnostic one
  const t = U.newState(g, { mode: 'race', warm: true, cond }); U.begin(g, t, 'race'); U.pull(g, t, { rng: () => 0, diagnosticOnly: true }); U.end(g, t, { diagnosticOnly: true }); U.repair(g, t, 'all', Infinity, { diagnosticOnly: true }); assert.deepEqual(t.cond, cond); assert(!t.engineOut);
  U.repair(g, s, 'piston', Infinity, { diagnosticOnly: false }); assert.equal(s.cond.piston, 100);
  const V = MOD.make(E, { diagnosticOnly: true }), v = V.newState(g, { mode: 'race' }); V.begin(g, v, 'race'); V.pull(g, v); V.end(g, v); assert(Object.values(v.cond).every(x => x === 100));
});

tests('contract: every core/wear.js constant equals this layer, and the durable parts are the same', () => {
  for (const [name, set] of [['wear', W.DEFAULT_WEAR_CONFIG], ['repair', W.REPAIR_CONFIG]]) for (const key in set) assert.deepEqual(MOD.K[key], set[key], name + ' ' + key);
  for (const c in W.DURABLE_COMPONENTS) assert.deepEqual(W.DURABLE_COMPONENTS[c], MOD.BASIS[c] || [], c); assert.deepEqual(Object.keys(MOD.BASIS).filter(c => !(c in W.DURABLE_COMPONENTS)), []);
  for (const [id, parts, eng] of [[CAM, SUPPORT, null], [CAM, [], null], [RX, [], null], [SUP, [], null], [CAM, [], EV.id]]) { const g = E.build(id, ids(parts), eng, { map: 'base' }); assert.deepEqual(W.durableComponents({ parts: g.parts, ev: g.e.ev, rotary: g.e.rot }), U.components(g), id) }
});

tests('contract: sessions, hazard, clutch slip, quotes and refills match core/wear.js number for number', () => {
  const g = build(CAM, SUPPORT, { boost: 28, fuel: 'E85' }), s = U.newState(g, { mode: 'race', warm: true, ambient: 38 }); let hot = 0;
  for (let i = 0; i < 16; i++) {                                              // mixed wins, losses, dyno visits, idle sessions, hot and cool races
    const kind = i % 5 === 4 ? 'dyno' : 'race', won = i % 3 !== 0; U.begin(g, s, kind);
    if (i === 7) U.rest(g, s, 5); else if (i % 4 === 1) U.hold(g, s, 25, { rpm: 5400, airMph: 10, dt: 1 }); else U.pull(g, s, { airMph: 60 });
    const snap = U.clone({ kind, won, loaded: s.session.loaded, secHot: s.session.secHot, peak: s.session.peak, cond: s.cond, streak: s.streak, failed: s.failed }), r = U.end(g, s, { won }), e = W.estimateSessionWear(snap);
    assert.deepEqual(e.loss, r.loss, 'loss ' + i); assert.deepEqual(e.mods, r.mods, 'mods ' + i); assert.deepEqual(e.cond, s.cond); assert.deepEqual(e.streak, s.streak); assert.deepEqual(e.failed, s.failed); hot += r.mods.piston.heat > 1;
  }
  assert(hot > 0, 'a hot race was covered');
  for (const p of [100, 73, 40, 5]) {
    const t = U.newState(g, { mode: 'race', warm: true, cond: { piston: p, clutch: p } }), r = U.step(g, t, { rpm: 4500, dt: .1 });
    near(t.hazard.piston, .1 * W.hazardRate(W.freshStress(r.stress.piston.use, p), p), 'hazard ' + p);
    const cap = g.e.stockTqCap, tq = r.tq / r.slip / r.soakEff; assert(tq > cap); near(r.slip, p === 100 ? 1 : W.computeClutchCap(cap, p) / tq, 'slip ' + p);
  }
  const kit = build(CAM, SUPPORT.concat('Billet Rods', 'Wet Nitrous 150 Shot'), { boost: 20 });
  for (const [b, parts, eng] of [[kit, kit.parts, null], [E.build(RX, [], null, { map: 'base' }), [], null], [E.build(CAM, [], EV.id, { map: 'base' }), [], EV.id]]) {
    const t = U.newState(b); Object.keys(t.cond).forEach((c, i) => { t.cond[c] = 95 - i * 13 }); t.failed.trans = true; const q = U.quote(b, t), items = q.items.filter(i => !i.refill);
    const w = W.computeRepairQuote(parts, t.cond, t.failed, { carPrice: E.CARS[b.e.carId].shop_price, swapPrice: E.ENG[b.e.engineId]?.price });
    assert.deepEqual(w.items.map(i => [i.key, i.points, i.failed, i.basis, i.cost]), items.map(i => [i.key, i.points, i.failed, i.basis, i.cost]));
    const d = U.display(b, t); for (const i of w.items) assert.equal(i.band, d.parts.find(p => p.key === i.key).band, i.key);
  }
  const n2o = kit.one('nitrous_system'), t = U.newState(kit); for (const pct of [0, 1, 37, 99]) { t.eng.bottle = n2o.stats.bottle_seconds * pct / 100; assert.equal(U.quote(kit, t, 'nitrous').total, W.computeRefillCost(n2o, pct), 'refill ' + pct) }
});

tests('the layer still loads alone, as a browser script without core/wear.js', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, 'cinder-durability.js'), 'utf8'); assert(!/\brequire\s*\(/.test(src));
  const api = require('vm').runInNewContext(src + '\n;CinderDurability'); const V = api.make(E), g = E.build(CAM, [], null, { map: 'base' }); assert(V.step(g, V.newState(g), { rpm: 4000, dt: .1 }).hp > 0);
});
console.log('\n' + n + ' groups passed');
