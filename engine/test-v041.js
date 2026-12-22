// Historical v0.4 -> v0.4.1 invariants include byte-identical turbo rows. See test-v042 for current fixtures.
const assert=require('node:assert/strict');
const {engines:[old,now],C,M,F,T,sample,cases}=require('./calibrate-induction-v041');
const D=require('../game/web/sim_lab/data.json');
const pid=n=>D.parts.find(p=>p.id===n||p.name===n||(p.aliases&&p.aliases.includes(n)))?.id??n;
let tested=0;
for(const car of [C,M]) for(const p of D.parts.filter(p=>['supercharger_kit','single_turbo','multi_turbo','nitrous_system'].includes(p.subcategory))){
 const parts=[p.id,'Race Fuel Pump','Big-Bore Injectors','Dominator ECU'].map(pid);
 const params=[car,parts,null,{nitrous_on:true,boost:16,map:'competition'}];
 const g=now.build(...params);
 assert(g.parts.includes(p));
 const pull=now.ramp(g);
 if(!g.blower) assert.deepEqual(pull,old.ramp(old.build(...params)));
 else for(const row of pull.rows){
   assert(row.hp>=0 && Number.isFinite(row.hp));
   assert(row.mass<=g.airCap+.0001);
   assert(row.driveLoss>=0);
   for(const stage of row.path)assert(stage.loss>=0);
 }
 tested++;
}
console.log('PASS',tested,'kit and vehicle combinations, including unchanged turbo and nitrous traces');
for(const car of [C,M])for(const k of [F,T]){
 const factory=sample(now,car,k);
 assert(sample(now,car,k,null,true).hp>factory.hp);
}
console.log('PASS exhaust support still helps both drive families on both cars');
for(const [label,c,k,p,base,mod,ex] of cases){
 const target=now.profile(c).hp*mod/base;
 const a=sample(old,c,k,p,ex),b=sample(now,c,k,p,ex);
 assert(Math.abs(b.hp-target)<=Math.abs(a.hp-target)+0.1,label);
 assert(Math.abs(b.boost-p)<.15,label);
}
console.log('PASS no wider absolute errors at comparison pressures within 0.1 hp rounding');
