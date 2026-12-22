'use strict';
// Prints worked scenarios for the heat and durability concept. Usage: node engine/durability-scenarios.js
const D = require('../game/web/sim_lab/data.json'), Fit = require('../game/web/sim_lab/engine.js');
const E = require('./cinder-engine.js').make(D, Fit), U = require('./cinder-durability.js').make(E);
const pid = n => D.parts.find(p => p.id === n || p.name === n || (p.aliases && p.aliases.includes(n))).id;
const build = (car, parts, tune) => E.build(car, parts.map(pid), null, { map: 'competition', boost: 16, ...tune });
const f = (x, d = 0) => x.toFixed(d);
const CAM = 'chevrolet_camaro_ss_6th_gen_2016', SUP = 'toyota_gr_supra_3_0_a90_2020';
function races(title, g, n, o = {}) {                       // n race sessions with the given result pattern, prints the weakest part as it wears
  const s = U.newState(g, { warm: true, mode: 'race', ...o.state });
  console.log('\n' + title); console.log('race  peakHP  coolant  blower  weakest part   points   loss this race');
  for (let i = 1; i <= n && !s.engineOut; i++) {
    U.begin(g, s, 'race'); const rows = U.pull(g, s, { airMph: 60, rng: o.rng ? o.rng(i) : undefined }); const hp = Math.max(...rows.map(r => r.hp));
    const r = U.end(g, s, { won: o.won ? o.won(i) : true }), sm = U.summary(g, s);
    if (i <= 3 || i % Math.max(1, Math.round(n / 6)) === 0 || i === n) console.log(String(i).padStart(4), f(hp).padStart(7), f(s.coolant).padStart(8), s.eng.blowerTemp != null ? f(s.eng.blowerTemp).padStart(7) : '      -', ' ', sm.weakest.name.padEnd(15), f(sm.weakest.condition, 1).padStart(6), f(r.loss[sm.weakest.key], 2).padStart(8));
    U.rest(g, s, o.gap ?? 60, { airMph: 0 });
  }
  return s;
}
if (require.main === module) {
  const SUPPORT = ['14-71 Drag Blower', 'Dominator ECU', 'Big-Bore Injectors', 'Dual Race Fuel Pumps', 'Race Ice-Box Intercooler'];
  const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const money = x => '$' + Math.round(x).toLocaleString('en-US');
  // 1. dyno: flat -1 per session, heat never touches power
  const gd = build(CAM, SUPPORT, { boost: 20 }), sd = U.newState(gd, { mode: 'dyno' });
  const dy = []; for (let i = 0; i < 20; i++) { U.begin(gd, sd, 'dyno'); dy.push(Math.max(...U.pull(gd, sd, { airMph: 0 }).map(r => r.hp))); U.end(gd, sd) }
  console.log('DYNO  770 hp build, no cooling parts, 20 sessions back to back with no fan');
  console.log('  peak hp session 1 / 10 / 20:', f(dy[0], 1), f(dy[9], 1), f(dy[19], 1), '| coolant', f(sd.coolant), '| piston condition', f(sd.cond.piston, 1), '(flat -1 per session)');
  // 2. blower housing rebound
  const gb = build(CAM, SUPPORT, { boost: 20 }), sb = U.newState(gb, { warm: true, mode: 'race' });
  U.begin(gb, sb, 'race'); U.pull(gb, sb, { airMph: 60 }); U.end(gb, sb); const t0 = sb.eng.blowerTemp; const marks = [];
  for (const sec of [10, 20, 30, 60]) { U.rest(gb, sb, sec); marks.push(f(sb.eng.blowerTemp, 1)) }
  console.log('\nBLOWER  housing after a pull ' + f(t0, 1) + ' C, then +10 / +30 / +60 / +120 s lifted:', marks.join(' / '), '| floor ' + f(E.blowerIdleC, 2) + ' C (ambient + 21 F)');
  // 3. road: same build on a hot day, stock radiator vs dual radiator, with the soak modifier
  for (const [label, parts] of [['stock radiator', SUPPORT], ['dual radiator', SUPPORT.concat('Dual Radiator Kit')]]) {
    const g = build(CAM, parts, { boost: 20 }), s = U.newState(g, { warm: true, ambient: 38, mode: 'road' });
    const a = U.hold(g, s, 10, { rpm: 5200, airMph: 40 }).at(-1).hp; U.hold(g, s, 100, { rpm: 5200, airMph: 40 }); const b = U.hold(g, s, 10, { rpm: 5200, airMph: 40 }).at(-1);
    console.log('ROAD  hot day (38 C), 40 mph, full throttle 2 min,', label + ':', 'coolant', f(b.temps.coolant), 'C | hp', f(a), '->', f(b.hp), '| soak modifier', f((1 - b.soakEff) * 100, 1) + '%');
  }
  // 4. race wear: a stock-internals 770 hp build vs a fitted build, winning and losing
  const hot = build(CAM, SUPPORT.concat('Dual Radiator Kit'), { boost: 20 });
  races('RACE  770 hp build on stock internals, 30 races, win every one', hot, 30);
  races('RACE  same build, lose every other race', hot, 30, { won: i => i % 2 === 1 });
  const stock = build(CAM, [], { map: 'base' }); races('RACE  stock Camaro, 60 races', stock, 60);
  // 5. failure, display and shop
  const s = U.newState(hot, { warm: true, mode: 'race' }); let i = 0;
  for (; i < 600 && !s.engineOut; i++) { U.begin(hot, s, 'race'); U.pull(hot, s, { airMph: 60, rng: lcg(11 + i) }); U.end(hot, s) }
  console.log('\nFAILURE  770 hp build on stock internals failed in race', i, '->', s.engineOut || 'no failure');
  const show = d => { console.log('  Overall', d.overall.bar, d.overall.points + '/100', d.overall.band); for (const p of d.parts) console.log('  ' + p.name.padEnd(26), p.bar, String(p.points).padStart(5) + '/100', p.band) };
  show(U.display(hot, s));
  const q = U.quote(hot, s); console.log('  Shop quote:', q.items.map(x => x.name + ' ' + money(x.cost) + (x.failed ? ' (failed)' : '')).join(', '), '| all:', money(q.total));
  const r = U.repair(hot, s, 'all', 100); console.log('  Repair all with $100: repaired', r.repaired.map(x => x.name).join(', ') || 'nothing', '| spent', money(r.spent), '| still out of action:', r.engineOut || 'no');
  const r2 = U.repair(hot, s, 'all'); console.log('  Then the rest (' + r2.repaired.length + ' parts):', money(r2.spent), '| engine out:', r2.engineOut || 'no');
}
module.exports = { U, E, D, build, pid, races, CAM, SUP };
