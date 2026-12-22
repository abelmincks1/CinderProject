'use strict';
// v0.4.6: blower housing heat rebounds to 21 F (11.67 C) above ambient after throttle-down and stays there while the engine runs.
const assert = require('node:assert/strict');
const D = require('../game/web/sim_lab/data.json'), Fit = require('../game/web/sim_lab/engine.js');
const E = require('./cinder-engine.js').make(D, Fit);
const CAM = 'chevrolet_camaro_ss_6th_gen_2016', FLOOR = 20 + 21 * 5 / 9;
const kits = D.parts.filter(p => p.subcategory === 'supercharger_kit');
const tests = (name, fn) => { fn(); console.log('PASS', name) };
const pull = g => { let st = E.initialState(g), r; for (let i = 0; i < 80; i++) { r = E.step(g, st, { rpm: 2000 + i * 55, dt: .1 }); st = r.state } return { st, r };
};
tests('constant is 21 F above ambient and is exposed', () => assert(Math.abs(E.blowerIdleC - FLOOR) < 1e-12 && Math.abs((E.blowerIdleC - 20) * 9 / 5 - 21) < 1e-9));
tests('after a pull, lifting cools the housing to the floor and no lower while the engine runs; stopping cools it to ambient', () => {
  let checked = 0;
  for (const kit of kits.filter((_, i) => i % 3 === 0)) {
    const g = E.build(CAM, [kit.id], null, { map: 'competition', boost: 16 });
    if (!g.blower) continue;
    let { st } = pull(g);   // small units barely warm in a short pull. A running engine still holds the housing at the floor.
    const low = Math.min(st.blowerTemp, FLOOR);   // a housing already below the floor warms up to it; one above it cools down to it, never below
    for (let i = 0; i < 300; i++) { const r = E.step(g, st, { rpm: 1800, dt: 1, load: 0 }); st = r.state; assert(st.blowerTemp >= low - 1e-9, kit.name) }
    assert(Math.abs(st.blowerTemp - FLOOR) < .05, kit.name + ' ' + st.blowerTemp);
    for (let i = 0; i < 400; i++) st = E.step(g, st, { rpm: 0, dt: 1 }).state;
    assert(Math.abs(st.blowerTemp - 20) < .05, kit.name + ' ' + st.blowerTemp); checked++;
  }
  assert(checked >= 5);
});
tests('cooling after a lift is monotonic and the housing is within 0.5 C of the floor after two minutes', () => {
  const g = E.build(CAM, [kits.find(p => p.id === 'supercharger_ts_3_0_screw').id], null, { map: 'competition', boost: 16 });
  let { st } = pull(g), last = st.blowerTemp, t120; assert(last > FLOOR + 10, 'big unit is hot after a pull: ' + last);
  for (let i = 1; i <= 120; i++) { st = E.step(g, st, { rpm: 1800, dt: 1, load: 0 }).state; assert(st.blowerTemp <= last + 1e-9); last = st.blowerTemp; if (i === 120) t120 = st.blowerTemp }
  assert(t120 - FLOOR < .5, String(t120));   // housing time constant is 24 s, so two minutes leaves about 0.2 C
});
tests('turbo cars and engines without a blower carry no housing temperature', () => {
  const g = E.build('toyota_gr_supra_3_0_a90_2020', [], null, { map: 'base' }), st = E.initialState(g);
  assert(!('blowerTemp' in st) && !('blowerTemp' in E.step(g, st, { rpm: 3000, dt: .1 }).state));
});
