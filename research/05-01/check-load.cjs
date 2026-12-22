const E=require('./model.js'),assert=require('node:assert/strict');
const p={id:'lt1',sys:'large',target:27,injector:1800,pump:660,fuel:'e85',red:7800};
const stock=E.build(p),built=E.build({...p,hardware:'forged'}),a=E.ramp(stock),b=E.ramp(built);
assert(a.wear>b.wear&&a.wear>0);
assert.strictEqual(a.peakHp,b.peakHp);
const sum=fn=>a.rows.reduce((v,r)=>v+r.lag*fn(r),0);
assert(Math.abs(a.wear-sum(r=>r.over**2))<1e-9);
for(let i=0;i<E.loadNames.length;i++)assert(Math.abs(a.state.channels[i]-sum(r=>r.exposureRates[i]))<1e-9);
assert(a.wear<=a.state.channels.reduce((x,y)=>x+y,0)+1e-9);
assert(a.rows.some(r=>r.valveUse>1)&&a.rows.some(r=>r.crankUse>1));
assert(a.rows.every((r,i)=>r.peakBar===b.rows[i].peakBar&&r.pressureUse>b.rows[i].pressureUse));
const top=E.point(stock,6000),low=E.point(stock,3000);
assert(Math.abs(top.rodPull/low.rodPull-4)<1e-9);
assert(Math.abs(top.valveAccel/low.valveAccel-4)<1e-9);
assert(top.peakBar>top.bar&&top.rodPush>0&&top.rodPull>0);
const h=E.point(stock,5000,{...a.state,oil:160,coolant:126});
assert(h.heatUse>1&&h.guard.includes('Fluid heat'));
const unsafe=E.point(E.build({...p,cr:14,ambient:45,ic:5,protection:false,fuel:'gas'}),5400);
assert(unsafe.knockUse>1&&unsafe.retard===0);
const normal=E.initialState(stock),z=E.ramp(stock,normal),cool=E.cool(stock,z.state,30);
assert(normal.core===stock.c.ambient&&normal.oil===92&&normal.coolant===88&&normal.exposure===0);
assert(z.state.core>normal.core&&cool.core<z.state.core&&z.state.oil>normal.oil);
assert(E.ramp(stock,z.state).state.core>z.state.core);
assert.deepStrictEqual(E.ramp(stock),z);
console.log('PASS • strength independence, overload, channel integrals, piston and valve inertia, heat, protection, reset and replay');

// Unprotected knock: advanced timing never pays, the lost work shows up as wall heat, and protection is unaffected.
let severe=0;
for(const id of ['lt1','coyote','b58','ls7'])for(const target of [10,20,30])for(const n of [2500,4000,5500]){
 const c={id,sys:'large',target,injector:1800,pump:660,ambient:35},on=E.point(E.build(c),n),off=E.point(E.build({...c,protection:false}),n);
 assert(on.knockLoss===0&&off.retard===0&&on.risk===off.risk&&Math.abs(on.mass-off.mass)<1e-9);
 assert(Math.abs(off.knockLoss-(1-Math.exp(-.022*off.risk)))<1e-12);
 assert(off.hp<=on.hp+1e-9);
 if(off.risk>1){severe++;assert(off.hp<on.hp&&off.wallKW>on.wallKW&&off.knockUse>on.knockUse&&off.peakBar>on.peakBar)}
}
assert(severe>10);
const greedy={id:'lt1',sys:'large',target:20,injector:1800,pump:660,hardware:'forged'};
assert(E.sweep(E.build({...greedy,protection:false})).peakHp<=E.sweep(E.build(greedy)).peakHp);
assert(E.ramp(E.build({...greedy,protection:false})).state.coolant>E.ramp(E.build(greedy)).state.coolant);
console.log('PASS • unprotected knock costs more than retard at',severe,'severe points');

// Light throttle opens the wastegate or bypass. Upstream pressure, belt load and power rise steadily with load.
const at=(c,load)=>E.point(E.build({...c,load}),4000);
for(const c of [{id:'lt1',sys:'large',target:15,injector:1400,pump:600},{id:'lt4'},{id:'lt1',sys:'screw'},{id:'lt1',sys:'cent'}]){
 const full=at(c,100),r=[20,40,60,80].map(l=>at(c,l)).concat(full);
 r.slice(1).forEach((z,i)=>assert(z.psi>r[i].psi&&z.hp>r[i].hp&&z.mapP>r[i].mapP&&z.belt>=r[i].belt));
 assert(r[0].psi<.3*full.psi&&r[0].mapP<65&&r[0].belt<=.2*full.belt);
 assert.deepStrictEqual(at(c,100),E.point(E.build(c),4000));
}
const boosted={id:'lt1',sys:'large',target:15,injector:1400,pump:600},hotRun=E.build(boosted),shut=E.build({...boosted,load:20});
const spun=E.step(hotRun,{...E.initialState(hotRun),shaft:E.point(hotRun,4000).shaft},{rpm:4000,dt:.02}).state,lift=E.step(shut,spun,{rpm:4000,dt:.02}).row;
assert(lift.psi<=3+1e-8&&lift.reliefW>0&&lift.storageW<0&&Math.abs(lift.turbineW-lift.compressorW-lift.bearingW-lift.storageW-lift.reliefW)<.1);
console.log('PASS • part-load unloading, monotonic load response and throttle lift');

// Exposure accumulates over consecutive pulls. Rows and wear stay per pull. A fresh session clears heat and exposure.
let held=E.initialState(stock),total=0;const each=E.loadNames.map(()=>0);
for(let i=0;i<3;i++){
 const y=E.ramp(stock,held);
 assert(y.rows[0].exposure===0&&Math.abs(y.rows.at(-1).exposure-y.wear)<1e-12&&y.wear>0);
 total+=y.wear;y.rows.forEach(r=>r.exposureRates.forEach((v,j)=>each[j]+=r.lag*v));
 held=y.state;
 assert(Math.abs(held.exposure-total)<1e-9&&held.channels.every((v,j)=>Math.abs(v-each[j])<1e-9));
 held=E.cool(stock,held,30);assert(held.exposure===y.state.exposure);
}
const fresh=E.initialState(stock);
assert(fresh.exposure===0&&fresh.channels.every(v=>v===0)&&fresh.core===stock.c.ambient&&fresh.coolant===88&&fresh.oil===92);
assert.deepStrictEqual(E.ramp(stock,fresh),z);
console.log('PASS • exposure carries across pulls, session reset intact');
