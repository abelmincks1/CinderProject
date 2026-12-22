// Shared engine v0.3 checks. Run: node engine/test.js (from build02/)
const path = require('path'), root = path.join(__dirname, '..');
const D = require(path.join(root, 'game/web/sim_lab/data.json'));
const Fit = require(path.join(root, 'game/web/sim_lab/engine.js'));
const E = require('./cinder-engine.js').make(D, Fit);
let bad = 0, cal = 0; const check = (name, ok, info = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!ok) bad++ };
// calibration targets are real-world ranges (PROPOSED); a miss is reported for step 3, not counted as a rule failure
const target = (name, ok, info = '') => { console.log((ok ? 'cal ok   ' : 'cal MISS ') + name + (info ? '  (' + info + ')' : '')); if (!ok) cal++ };
const P = n => (D.parts.find(p => p.id === n || p.name === n || (p.aliases && p.aliases.includes(n))) || {}).id;
const fx = (x, d = 0) => x.toFixed(d);
// 1. factory power for every car and swap engine
let worst = 0, wc = '';
for (const c of D.cars) { const pr = E.profile(c.id), o = E.run(c.id); const err = Math.max(Math.abs(o.peakHp - pr.hp) / pr.hp, Math.abs(o.peakTq - pr.tq) / pr.tq); if (err > worst) { worst = err; wc = c.id } }
check('every stock car makes factory hp and torque (measured output where the rating is known to be low)', worst < .005, `worst ${fx(worst * 100, 2)}% ${wc}`);
worst = 0;
for (const s of D.engines) { const o = E.run('toyota_sprinter_trueno_corolla_levin_ae86_1983', [], s.id), hp0 = E.profile('toyota_sprinter_trueno_corolla_levin_ae86_1983', s.id).hp; const err = Math.abs(o.peakHp - hp0) / hp0; if (err > worst) { worst = err; wc = s.id } }
check('every swap engine makes factory hp', worst < .005, `worst ${fx(worst * 100, 2)}% ${wc}`);
let over = D.cars.filter(c => E.run(c.id).worst.use >= 1).map(c => c.id);
check('no stock car overloads a part', !over.length, over.slice(0, 4).join(', '));
// 2. nothing negative or NaN for any single part on any car
let neg = [], nan = [];
for (const c of D.cars) for (const p of D.parts) { const o = E.run(c.id, [p.id]); if (o.rows.some(r => !Number.isFinite(r.hp))) nan.push(c.id + '+' + p.name); else if (o.rows.some(r => r.hp < 0)) neg.push(c.id + '+' + p.name) }
check('no single part makes any curve NaN', !nan.length, nan.slice(0, 3).join(', '));
check('no single part makes any curve negative', !neg.length, neg.slice(0, 3).join(', '));
// 3. bolt-ons, cams, heads (realism targets from the audit; PROPOSED)
const z06 = 'chevrolet_corvette_z06_c6_2006', z0 = E.run(z06).peakHp;
const typical = ['Cold Air Intake', 'Long-Tube Headers', 'Titanium Race Exhaust'].map(P).filter(Boolean);
const zt = E.run(z06, typical).peakHp;
target('C6 Z06 headers and exhaust gain 3-10% (its factory intake is already as good)', zt / z0 - 1 > .03 && zt / z0 - 1 < .10, `${fx(z0)} -> ${fx(zt)} hp`);
const na = D.cars.filter(c => c.aspiration === 'NA' && c.engine_layout !== 'Electric').map(c => E.run(c.id, typical).peakHp / E.run(c.id).peakHp - 1).sort((a, b) => a - b);
target('NA cars: median bolt-on gain 4-12%', na[na.length >> 1] > .04 && na[na.length >> 1] < .12, `median ${fx(na[na.length >> 1] * 100, 1)}%, max ${fx(na[na.length - 1] * 100, 1)}%`);
const cam = 'chevrolet_camaro_ss_6th_gen_2016';
const camRow = [];
for (const n of ['Stage 1 Camshafts', 'Stage 2 Camshafts', 'Stage 3 Camshafts', 'Stage 4 Race Camshafts']) { const id = P(n); if (!id) continue; const ecu = P('ECU Unlock / Reflash'); const o = E.run(cam, [id, ecu], null, { map: 'competition' }); camRow.push(`${n.replace(' Camshafts', '')} ${fx(o.peakHp - E.run(cam, [ecu], null, { map: 'competition' }).peakHp)} hp @${o.peakHpRpm}`) }
console.log('     Camaro SS cams (tuned):', camRow.join(' | '));
// 4. support never lowers power on the blower build chain
const chain = ['14-71 Drag Blower', 'Big-Bore Injectors', 'Dual Race Fuel Pumps', 'Dominator ECU', 'Drag Intake Plenum', 'Stepped Race Headers', 'Titanium Race Exhaust', 'Race Radiator', 'Race Ice-Box Intercooler', 'Billet Rods', 'Billet Pro Mod Pistons', 'Billet Race Block', 'Billet Crankshaft'].map(n => [n, P(n)]).filter(x => x[1]);
let prev = E.run(cam).peakHp, drops = [], line = [];
for (let i = 1; i <= chain.length; i++) { const o = E.run(cam, chain.slice(0, i).map(x => x[1])); line.push(`${chain[i - 1][0]} ${fx(o.peakHp)}`); if (i > 1 && o.peakHp < prev - 1) drops.push(chain[i - 1][0]); prev = o.peakHp }
console.log('     Camaro SS blower chain: stock ' + fx(E.run(cam).peakHp) + ' | ' + line.join(' | '));
check('support parts never lower power on the blower chain', !drops.length, drops.join(', '));
// 5. factory turbo tuning and boost controller
const sup = 'toyota_gr_supra_3_0_a90_2020', ecu2 = P('ECU Unlock / Reflash');
const s0 = E.run(sup), s1 = E.run(sup, [ecu2], null, { boost: 23 });
target('A90 Supra: Reflash at 23 psi gains 15-45% torque and 5-30% hp', s1.peakTq / s0.peakTq - 1 > .15 && s1.peakTq / s0.peakTq - 1 < .45 && s1.peakHp / s0.peakHp - 1 > .05 && s1.peakHp / s0.peakHp - 1 < .3, `${fx(s0.peakHp)} hp ${fx(s0.peakTq)} lb-ft -> ${fx(s1.peakHp)} hp ${fx(s1.peakTq)} lb-ft, ${fx(s1.peakBoost, 1)} psi`);
const s2 = E.run(sup, [P('Manual Boost Controller')], null, { boost: 30 });
check('stock ECU + manual controller: boost limited to stock + controller range', s2.peakBoost <= 16 + 6 + .1, `${fx(s2.peakBoost, 1)} psi`);
// 6. internals raise strength, timing affects knock
const ls = E.run(cam, chain.slice(0, 9).map(x => x[1])), lsb = E.run(cam, chain.map(x => x[1]));
check('billet internals lower bottom-end load on the blower build', lsb.peaks.rod.use < ls.peaks.rod.use && lsb.peaks.piston.use < ls.peaks.piston.use, `rod ${fx(ls.peaks.rod.use * 100)}% -> ${fx(lsb.peaks.rod.use * 100)}%`);
const s13 = 'nissan_240sx_silvia_s13_1989', kit = ['6766 Turbo', 'Dominator ECU', 'Big-Bore Injectors', 'Race Fuel Pump'].map(P);
const k0 = E.run(s13, kit, null, { boost: 28, map: 'manual', timing: 0, protect: true }), k1 = E.run(s13, kit, null, { boost: 28, map: 'manual', timing: -6, protect: true });
const kn = o => Math.max(...o.rows.map(r => r.knock));
check('pulling timing reduces knock', kn(k1) < kn(k0), `${fx(kn(k0), 1)} -> ${fx(kn(k1), 1)}`);
// 7. FD RX-7 single turbo; Plaid
const fd = E.run('mazda_rx_7_fd3s_1993', ['6766 Turbo', 'Tuned ECU', 'Big-Bore Injectors', 'Race Fuel Pump', '3" Front-Mount Intercooler'].map(P), null, { boost: 20 });
check('FD RX-7 takes a single turbo', !fd.incompatible.length && fd.peakHp > 300, `${fx(fd.peakHp)} hp at ${fx(fd.peakBoost, 1)} psi`);
const ev = E.run('tesla_model_s_plaid_gen1_2021');
check('EV makes full torque from low rpm', ev.rows[0].tq > ev.peakTq * .99, `${fx(ev.rows[0].tq)} lb-ft at ${ev.rows[0].n} rpm`);
// 8. v0.4.12: an upgrade is never weaker than the part it replaces
let weaker = [], inlet = [];
for (const c of D.cars) { const s = E.build(c.id); if (s.e.ev || s.e.rot) continue;
  for (const p of D.parts.filter(p => ['crankshaft', 'pistons', 'connecting_rods', 'block_upgrade'].includes(p.subcategory))) { const g = E.build(c.id, [p.id]); if (g.pressure.some((v, i) => v < s.pressure[i] - 1e-6)) weaker.push(c.id + '+' + p.name) }
  const kit = E.build(c.id, [P('6766 Turbo')]); if (kit.kitted) for (const n of ['Cold Air Intake', '3" Cone Filter']) { const g = E.build(c.id, [P('6766 Turbo'), P(n)]); if (g.cap.tube < kit.cap.tube || g.cap.filter < kit.cap.filter) inlet.push(c.id + '+' + n) } }
check('no strength part holds less than the stock part', !weaker.length, weaker.slice(0, 3).join(', '));
check('no intake part shrinks a kit inlet', !inlet.length, inlet.slice(0, 3).join(', '));
console.log('PROBLEMS:', bad, '| calibration misses (step 3):', cal);
