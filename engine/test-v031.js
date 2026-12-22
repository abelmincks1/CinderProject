'use strict';
const assert = require('node:assert/strict');
const data = require('../game/web/sim_lab/data.json');
const fit = require('../game/web/sim_lab/engine.js');
const E = require('./cinder-engine.js').make(data, fit);
const previous = require('../backup_misc/engine-history/cinder-engine.v03-previous.js').make(data, fit);
const supra = 'toyota_gr_supra_3_0_a90_2020', camaro = 'chevrolet_camaro_ss_6th_gen_2016';
const ecu = 'Tuned ECU', swapCar = 'toyota_sprinter_trueno_corolla_levin_ae86_1983';
let passed = 0;
function test(name, run) { run(); console.log('PASS', name); passed++; }
function near(actual, expected) { assert(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected); }
function finite(row) {
  if (typeof row === 'number') assert(Number.isFinite(row));
  else if (row && typeof row === 'object') Object.values(row).forEach(finite);
}
function shotAt(kit, enabled, parts = []) {
  return E.point(E.build(camaro, [ecu, kit, ...parts], null,
    { map: 'competition', nitrous_on: enabled }), 5000);
}
test('002 · blocked shot has no combustion or fuel effects', () => {
  const kit = 'Direct-Port Nitrous 500 Shot', off = shotAt(kit, false), on = shotAt(kit, true);
  assert.equal(on.shotCmd, 500);
  assert.equal(on.shot, 0);
  assert(on.guard.includes('Nitrous inhibited'));
  for (const k of ['hp','tq','tau','kNow','knock','duty','pumpDuty','demand']) near(on[k], off[k]);
});
test('003 · bad inputs fail explicitly, including sparse and non-finite cells', () => {
  for (const t of [{ boost:-20 }, { boost:Infinity }, { gear:1.5 }, { gear:0 }, { map:'invalid' },
    { fuelMap:[] }, { sparkMap:Array(4) }, { boostMap:[100,-1,100,100] }, { timing:NaN },
    { nitrous_on:'false' }, { nitrous_off:100, nitrous_rpm:200 }]) {
    assert.throws(() => E.build(supra, [ecu], null, t), /Invalid/);
  }
  const g = E.build(supra);
  for (const o of [{load:101}, {heat:{charge:NaN}}, {health:{rod:-1}}, {rpm:-1}])
    assert.throws(() => E.sweep(g, o), /Invalid/);
  assert.throws(() => E.point(g, NaN), /rpm/);
});
test('003 · stock ECU and controller enforce both bounds', () => {
  for (const [parts,target,allowed] of [[[],0,16],[[],28,16],[['Manual Boost Controller'],3,16],
    [['Manual Boost Controller'],35,22]]) {
    const g = E.build(supra, parts, null, {boost:target});
    assert.equal(g.tune.boost, allowed);
    assert(g.tune.locked.includes('boost'));
  }
  assert.equal(E.build(supra, [ecu], null, {boost:10}).tune.boost, 10);
});
test('003 · partial heat input, zero RPM and high gears', () => {
  const g = E.build(supra, [ecu], null, {gear:6,boostMap:[20,40,60,80]});
  const r = E.point(g, 5000, {heat:{charge:20}});
  assert.deepEqual(r,E.point(g,5000));
  near(r.req,12.8);
  const off = E.sweep(g,{rpm:0});
  finite(off);
  assert.equal(off.peakHp,0);
  assert.equal(off.peakTq,0);
  assert.equal(off.peakBoost,0);
  finite(E.point(E.build('tesla_model_s_plaid_gen1_2021'),0));
});
test('004 · direct points equal dyno rows including swaps', () => {
  const g = E.build(supra,['3" Catless Downpipe']);
  assert(E.point(g,6000).hp > E.point(E.build(supra),6000).hp);
  for (const b of [g,...data.engines.map(s => E.build(swapCar,['Cold Air Intake'],s.id))]) {
    const stockPath = E.build(b.e.carId,[],b.e.engineId);
    for (const row of E.sweep(b).rows) {
      assert.deepEqual(E.point(b,row.n),row);
      near(E.point(b,row.n,{stockPath}).hp,row.hp);
    }
  }
});
test('005 · wet fuel bypasses primary injectors, both systems consume pump flow', () => {
  const pump = ['Race Fuel Pump'];
  const off = shotAt('Wet Nitrous 150 Shot',false,pump);
  const wet = shotAt('Wet Nitrous 150 Shot',true,pump);
  const dry = shotAt('Dry Nitrous 150 Shot',true,pump);
  assert.equal(wet.shot,150);
  assert.equal(dry.shot,150);
  near(wet.duty,off.duty);
  assert(dry.duty > wet.duty);
  near(wet.pumpDuty,dry.pumpDuty);
  assert(wet.pumpDuty > off.pumpDuty);
  const big = shotAt('Wet Nitrous 250 Shot',true,pump);
  assert.equal(big.shot,250);
  assert(!big.guard.includes('Fuel trim'));
  near(big.delivered,big.lambda);
  near(big.stress.fuel.use,Math.max(big.duty,big.pumpDuty));
});
test('005 · dry shot blocked when only the pump has headroom', () => {
  for (const type of ['Dry','Wet']) {
    const g = E.build(camaro,[ecu,type+' Nitrous 150 Shot','Race Fuel Pump'],null,
      {nitrous_on:true,map:'competition'});
    g.injector = shotAt('Wet Nitrous 150 Shot',false).injectorDemand * 1.05;
    assert.equal(E.point(g,5000).shot,type === 'Dry' ? 0 : 150);
  }
});
test('006 · restricted inlet plateaus at 150% and compressed stages respect local flow', () => {
  const g = E.build(supra);
  for (const key of ['filter','tb']) {
    const old = g.cap[key];
    g.cap[key] = key === 'filter' ? 120 : 57;   // v0.4.13: stock intakes lose more pressure, so a ceiling needs a tighter part
    for (const rpm of [3000,4000,5000,6000]) {
      const r = E.point(g,rpm);
      assert(r.guard.includes('Airflow ceiling'));
      near(r.cfm / (key === 'tb' ? 1+r.psi/14.696 : 1),1.5*g.cap[key]);
    }
    g.cap[key] = old;
  }
});
test('007 · full angle correction at partial load, protection off still works', () => {
  for (const protect of [true,false]) {
    const g = E.build(supra,[ecu],null,{map:'manual',timing:16,protect});
    for (const load of [0,10,50,100]) {
      const r = E.point(g,5000,{load});
      assert(r.tau > r.kNow);
      near(r.knock,(r.tau-r.kNow)*load/100);
      if (protect && load) near(r.tau-r.retard,r.kNow);
      else near(r.retard,0);
    }
  }
});
test('v0.3 stock power, torque and boost curves unchanged for '+data.cars.length+' cars and '+data.engines.length+' swaps', () => {
  for (const args of [...data.cars.map(c=>[c.id]),...data.engines.map(s=>[swapCar,[],s.id])]) {
    const current=E.run(...args);
    finite(current.rows);
    const old=previous.run(...args).curve;
    assert.equal(current.curve.length,old.length);
    // Rounding only: the loss table changed in v0.4.13, and stock losses cancel.
    current.curve.forEach((r,i)=>{for(const k in old[i])assert(Math.abs(r[k]-old[i][k])<=1e-9*Math.max(1,Math.abs(old[i][k])),args[0]+' '+k)});
  }
});
console.log(passed+' regression groups passed.');
