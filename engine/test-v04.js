'use strict';
const assert=require('node:assert/strict');
const D=require('../game/web/sim_lab/data.json');
const E=require('./cinder-engine.js').make(D,require('../game/web/sim_lab/engine.js'));
const cam='chevrolet_camaro_ss_6th_gen_2016', supra='toyota_gr_supra_3_0_a90_2020';
const base=['Dominator ECU','Race Fuel Pump','Big-Bore Injectors'];
const build=(parts,tune={})=>E.build(cam,[...base,...parts],null,{boost:16,map:'competition',...tune});
function check(name,f){ f(); console.log('PASS',name); }
function near(a,b,tol=.00001){assert(Math.abs(a-b)<tol,a+' vs '+b)}
function finite(r){for(const x of Object.values(r)) if(typeof x==='number')assert(Number.isFinite(x))}
const turbo=build(['6766 Turbo']), large=build(['8884 Pro Mod Turbo']);
const run=(g,s=E.initialState(g),dt=.5,load=100)=>E.step(g,s,{rpm:5000,dt,load});
check('No positive pressure on lift, independent turbo energy, faster reapplication',()=>{
  for(const g of [turbo,E.build(supra)]){
    const hot=run(g,undefined,1), lift=run(g,hot.state,.16,0);
    assert.equal(lift.row.psi,0); assert.equal(lift.row.hp,0);
    assert(lift.state.energy>0 && lift.state.energy<hot.state.energy);
    assert(run(g,lift.state,.08).row.psi>run(g,undefined,.08).row.psi);
    const a=[0,5,35,60,100].map(load=>E.point(g,5000,{load}).psi);
    assert(a[0]===0 && a[1]===0 && a[2]<a[3] && a[3]<a[4]);
  }
});
check('Turbo size and RPM ramp change response',()=>{
  const at10=(g,rate)=>E.ramp(g,{rate}).rows.find(r=>r.psi>=10).n;
  assert(at10(turbo,1200)<at10(large,1200));
  assert(at10(turbo,800)<at10(turbo,2400));
});
check('Same inputs converge across tick sizes, old state remains untouched',()=>{
  const s=E.initialState(turbo), a=run(turbo,Object.freeze(s),.5);
  let b={state:s};
  for(let i=0;i<50;i++) b=run(turbo,b.state,.01);
  near(a.row.hp,b.row.hp); near(a.row.psi,b.row.psi);
  assert.deepEqual(a,run(turbo,JSON.parse(JSON.stringify(s)),.5));
  assert.throws(()=>run(turbo,s,-1));
});
check('Boost by gear reaches different regulated pressures',()=>{
  const g=build(['6766 Turbo'],{boostMap:[50,75,100,100]});
  const req=gear=>E.step(g,E.initialState(g),{rpm:5000,dt:.2,gear}).row.req;
  assert.equal(req(1),8);assert.equal(req(3),16);
});
check('Centrifugal speed squared, positive displacement low end, drive losses and gearing',()=>{
  const cent=build(['F-1X Centrifugal']),pd=build(['W185AX 3.0L Twin-Screw']);
  const geared=build(['F-1X Centrifugal','Step-Up Gears +15%']);
  near(E.point(cent,4000).psi/E.point(cent,2000).psi,4);
  assert(E.point(geared,4000).psi>E.point(cent,4000).psi);
  assert(E.point(pd,2000).psi>E.point(cent,2000).psi);
  for(const g of [cent,pd]) {
    assert(E.point(g,4000).driveLoss>0);
    assert.equal(run(g,run(g).state,.1,0).row.psi,0);
  }
});
check('Progressive time, bottle depletion, cutoff, re-arm, shared fuel budget',()=>{
  const g=build(['Wet Nitrous 150 Shot','Progressive Nitrous Controller'],{nitrous_on:true});
  const a=run(g,undefined,.1), b=run(g,a.state,1), c=run(g,b.state,.1,0);
  assert(a.row.shot<b.row.shot && b.row.shot<=150);
  assert.equal(c.row.shot,0); assert.equal(c.state.bottle,b.state.bottle);
  near(run(g,c.state,.1).row.shot,a.row.shot);
  const empty=run(g,E.initialState(g,.01),.2);
  assert.equal(empty.state.bottle,0);assert(empty.row.guard.includes('Bottle empty'));
  const blocked=E.build(cam,['Direct-Port Nitrous 500 Shot'],null,{nitrous_on:true});
  const r=run(blocked);
  assert.equal(r.row.shot,0); assert.equal(r.state.bottle,E.initialState(blocked).bottle);
  const combo=build(['6766 Turbo','Dry Nitrous 75 Shot']);
  const both=E.step(combo,E.initialState(combo),{rpm:5000,dt:.5,nitrous:true});
  assert(both.row.shot>0 && both.row.psi>0);
});
check('Every stock engine settles to the same full-load result as the dyno',()=>{
  for(const args of [...D.cars.map(c=>[c.id]),...D.engines.map(e=>[cam,[],e.id])]){
    const g=E.build(...args),rpm=g.e.peakN;
    let result={state:E.initialState(g)};
    for(let i=0;i<6;i++)result=E.step(g,result.state,{rpm,dt:1});
    near(result.row.hp,E.point(g,rpm).hp,.15);
  }
});
const parts=D.parts.filter(p=>['single_turbo','multi_turbo','supercharger_kit','nitrous_system'].includes(p.subcategory));
check(parts.length+' catalog kits on Camaro, no skipped installations, finite and consistent output',()=>{
  for(const p of parts){
    const g=build([p.id],{nitrous_on:true});
    assert(g.parts.includes(p),p.name);
    for(const r of E.ramp(g,{rate:2300,dt:.04}).rows){
      finite(r); assert(r.hp>=0 && r.psi>=0); near(r.hp,r.tq*r.n/5252);
      if(g.m!=='na')assert(r.mass<=g.airCap+.0001);
    }
  }
});
