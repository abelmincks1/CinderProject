// Calibration benchmark: real-world builds with approximate crank-hp targets. Run: node engine/calibrate.js
// Targets are community and magazine figures, rounded; tolerance agreed with the owner: +/-10% (aim for +/-5%).
const path = require('path'), root = path.join(__dirname, '..', '..', '..');
const D = require(path.join(root, 'game/web/sim_lab/data.json')), E = require('../../../engine/cinder-engine.js').make(D, require(path.join(root, 'game/web/sim_lab/engine.js')));
const P = n => { const p = D.parts.find(p => p.name === n); if (!p) throw Error('no part ' + n); return p.id };
const CAM = 'chevrolet_camaro_ss_6th_gen_2016';
const B = [
 ['C6 Z06: long-tubes, exhaust, tune', 'chevrolet_corvette_z06_c6_2006', ['Long-Tube Headers', 'Titanium Race Exhaust', 'ECU Unlock / Reflash'], { map: 'competition' }, 560, 'owner brief benchmark'],
 ['Camaro SS: intake, long-tubes, cat-back, tune', CAM, ['Carbon Cold Air Intake', 'Long-Tube Headers', 'Cat-Back Exhaust', 'ECU Unlock / Reflash'], { map: 'competition' }, 505, 'LS3/L99 bolt-ons +10%'],
 ['Camaro SS: Stage 2 cam, tune', CAM, ['Stage 2 Camshafts', 'ECU Unlock / Reflash'], { map: 'competition' }, 510, 'LS cam-only swaps +45 to +65'],
 ['Camaro SS: heads, cam, bolt-ons, tune', CAM, ['CNC Race Cylinder Head', 'Stage 3 Camshafts', 'Long-Tube Headers', 'Cat-Back Exhaust', 'Carbon Cold Air Intake', 'High-Flow Injectors', 'Tuned ECU'], { map: 'competition' }, 610, 'LS3 heads/cam builds 580-640'],
 ['Camaro SS: 3.0L twin-screw kit', CAM, ['W185AX 3.0L Twin-Screw', 'Air-to-Water Intercooler', 'High-Flow Injectors', 'Dual Fuel Pumps', 'Tuned ECU', 'Long-Tube Headers', 'Cat-Back Exhaust'], { map: 'competition' }, 690, 'LS3 positive-displacement kits 650-720'],
 ['Camaro SS: single 6766 turbo at 12 psi', CAM, ['6766 Turbo', 'Tubular Turbo Manifold', '3.5" Catless Downpipe', '3.5" Front-Mount Intercooler', 'MV-R 44 mm Wastegate', 'Big-Bore Injectors', 'Race Fuel Pump', 'Tuned ECU', '4" Turbo-Back Exhaust'], { map: 'competition', boost: 12 }, 720, 'LS3 single turbo at 10-12 psi'],
 ['Camaro SS: 14-71 on E85, built', CAM, ['14-71 Drag Blower', 'CNC Race Cylinder Head', 'Boost Camshaft', 'ID2600-XDS Injectors', 'Mechanical Drag Fuel Pump', 'Dominator ECU', 'Stepped Race Headers', 'Titanium Race Exhaust', 'E85 Flex-Fuel Kit', 'Race Radiator', 'Billet Rods', 'Billet Pro Mod Pistons', 'Billet Race Block', 'Billet Crankshaft', 'Water-Methanol Kit'], { map: 'competition' }, 1000, 'owner brief: 900-1,100 hp (drag combo: heads, boost cam and water-meth, as real 14-71 cars run)'],
 ['Camaro SS: 150 wet shot', CAM, ['Wet Nitrous 150 Shot', 'High-Flow Fuel Pump'], { nitrous_on: true, nitrous_rpm: 3000 }, 600, 'shot rating at the crank'],
 ['A90 Supra: Reflash, 21 psi', 'toyota_gr_supra_3_0_a90_2020', ['ECU Unlock / Reflash'], { map: 'competition', boost: 21 }, 420, 'B58 stage 1, +25%'],
 ['A90 Supra: stage 2+ (DP, intake, E50, pump)', 'toyota_gr_supra_3_0_a90_2020', ['ECU Unlock / Reflash', '3.5" Catless Downpipe', 'Carbon Cold Air Intake', 'E50 Ethanol Blend', 'High-Flow Fuel Pump', 'High-Flow Injectors'], { map: 'competition', boost: 23 }, 475, 'B58 stage 2+ 470-500 bhp (real E50 builds upgrade fuelling)'],
 ['335i N54: tune, downpipe, FMIC, 18 psi', 'bmw_335i_e92_2007', ['ECU Unlock / Reflash', '3" Catless Downpipe', '3" Front-Mount Intercooler'], { map: 'competition', boost: 18 }, 410, 'N54 stock turbos 400-430'],
 ['A80 Supra: stock twins at 17 psi', 'toyota_supra_turbo_a80_1993', ['Tuned ECU', '3" Catless Downpipe', '3" Front-Mount Intercooler', 'High-Flow Injectors', 'High-Flow Fuel Pump', 'Cat-Back Exhaust'], { map: 'competition', boost: 17 }, 430, '2JZ twins 17-18 psi'],
 ['A80 Supra: 6766 single at 25 psi, E85', 'toyota_supra_turbo_a80_1993', ['6766 Turbo', 'Stage 2 Camshafts', 'Tubular Turbo Manifold', '3.5" Catless Downpipe', '4" Turbo-Back Exhaust', '4" Front-Mount Intercooler', '50mm External Wastegate', 'ID1700-XDS Injectors', 'Race Fuel Pump', 'Terminator X Max ECU', 'E85 Flex-Fuel Kit'], { map: 'competition', boost: 25 }, 700, 'Garrett: cammed 2JZ on E85, 613 hp at 25 psi (wheel); build includes cams'],
 ['STI GD: tune, 21 psi, DP, intake, fuel', 'subaru_wrx_sti_gd_2004', ['Tuned ECU', '3" Catless Downpipe', 'Top-Mount Intercooler', 'Cold Air Intake', 'High-Flow Injectors', 'High-Flow Fuel Pump'], { map: 'competition', boost: 21 }, 370, 'STI stock turbo stage 2: 300-330 whp on 93; 12-15% AWD loss = 340-390 crank, mid-range'],
 ['STI GD: stock ECU, intake, exhaust, FMIC, DP, 17.4 psi', 'subaru_wrx_sti_gd_2004', ['Cold Air Intake', 'Cat-Back Exhaust', '3" Front-Mount Intercooler', '3" Catless Downpipe', 'Manual Boost Controller'], { boost: 17.4 }, 340, 'DSPORT GDB test: 264 whp stock to 299 whp, same dyno (ratio x 300 hp)'],
 ['R34 GT-R: stock turbos at 16 psi', 'nissan_skyline_gt_r_r34_1999', ['Tuned ECU', '3" Front-Mount Intercooler', 'High-Flow Injectors', 'Cat-Back Exhaust'], { map: 'competition', boost: 16 }, 360, 'RB26 stock turbos ~1 bar'],
];
let inside5 = 0, inside10 = 0, worst = 0; const out = [];
for (const [name, car, parts, tune, target, basis] of B) {
  const o = E.run(car, parts.map(P), null, {...tune,balance14:true}), err = o.peakHp / target - 1;
  const notes = [...(o.incompatible || []).map(x => 'RED ' + x[0]), ...(o.unused || []).map(x => 'AMBER ' + x[0]), ...(o.locked || []).map(x => 'LOCK ' + x)];
  if (Math.abs(err) <= .05) inside5++; if (Math.abs(err) <= .10) inside10++; worst = Math.max(worst, Math.abs(err));
  out.push({ name, sim: Math.round(o.peakHp), target, err: Math.round(err * 1000) / 10, boost: Math.round(o.peakBoost * 10) / 10, limit: o.worst.k + ' ' + Math.round(o.worst.use * 100) + '%', events: Object.keys(o.events).join('/'), notes: notes.join('; '), basis });
  console.log(`${(Math.abs(err) <= .05 ? ' 5%' : Math.abs(err) <= .10 ? '10%' : 'OUT').padEnd(4)} ${name.padEnd(46)} sim ${String(Math.round(o.peakHp)).padStart(5)} target ${String(target).padStart(5)} (${err >= 0 ? '+' : ''}${(err * 100).toFixed(1)}%) boost ${o.peakBoost.toFixed(1)} ${Object.keys(o.events).join('/')} ${notes.join('; ')}`);
}
console.log(`within 5%: ${inside5}/${B.length}  within 10%: ${inside10}/${B.length}  worst ${(worst * 100).toFixed(1)}%`);
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
