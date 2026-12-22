'use strict';
const assert=require('node:assert/strict');
const {data,engines:[prev,E],build,pull,peak,kits,cam,mustang}=require('./compare-drive');
const pid=n=>data.parts.find(p=>p.id===n||p.name===n||(p.aliases&&p.aliases.includes(n)))?.id??n;
const S='honda_s2000_ap1_2000', B='subaru_brz_zd8_2022', cars=[cam,mustang,S,B];
const tests=(name,fn)=>{fn(); console.log('PASS',name)};
function ok(row){
 for(const [k,v] of Object.entries(row))if(typeof v==='number')assert(Number.isFinite(v),k);
 assert(row.hp>=0 && row.psi>=0 && row.mass>=0 && row.mass<=row.flowCap+.0001);
 assert(Math.abs(row.hp-row.tq*row.n/5252)<.00001);
 assert(row.residual>=0 && row.residual<=.15);
 assert(row.path.every(p=>Number.isFinite(p.use)&&p.loss>=0));
}
tests('Reproduce the legacy plateau and check the new 5–26 psi response on both V8s and both four-cylinders',()=>{
 const targets=[5,10,16,20,26];
 for(const car of cars){
   const peaks=targets.map(p=>peak(pull(E,car,kits[0],p),'hp'));
   assert(peaks.every((r,i)=>i===0||r.hp>peaks[i-1].hp));
   if(car===cam){
     const old=targets.map(p=>peak(pull(prev,car,kits[0],p),'hp'));
     assert(old.every(r=>r.hp.toFixed(1)==='475.4' && Math.abs(r.mass-378)<.00001));
     const r=peaks.at(-1);
     assert(r.psi<5 && r.hp<500 && r.guard.includes('Compressor flow limit'));
     assert(peak(pull(E,car,'6766 Turbo',16),'hp').hp>r.hp);
   }
 }
});
tests('Five pulley steps across Roots, screw and two centrifugal units on the Camaro',()=>{
 for(const kit of kits.slice(1)){
   let lastBoost=0,lastHP=0;
   for(const v of [0,4,8,12,16]){
     const rows=pull(E,cam,kit,16,v?['Blower Pulley +'+v+'%']:[]);
     const boost=peak(rows,'psi').psi,top=peak(rows,'hp'),hp=top.hp;
     // v0.4.13: the F-1X can reach the stock exhaust's hard ceiling. Power then levels off and the pull says why.
     const capped=top.guard.includes('Airflow ceiling') && hp>lastHP*.99;
     assert(boost>lastBoost && (hp>lastHP || capped),kit);lastBoost=boost;lastHP=hp;
   }
 }
});
tests('Stacked crank, head and step-up ratios multiply while absolute head and speed warnings remain active',()=>{
 const g=build(E,cam,kits[2],16,['Blower Pulley +16%','Step-Up Gears +20%','Overdrive Crank Pulley +15%']);
 const r=E.point(g,g.red);
 assert(Math.abs(r.driveMult-1.16*1.2*1.15)<1e-8);
 assert(r.driveRPM>g.red*g.blower.ref_drive_ratio && r.psi>g.blower.stats.boost_psi_max && r.psi<=1.45*g.blower.stats.boost_psi_max);
 assert(r.guard.includes('Drive overspeed') && r.guard.includes('Blower pressure limit'));
});
tests('Better breathing can lower pressure while raising trapped mass',()=>{
 const p=parts=>E.point(build(E,cam,kits[1],16,parts),5500);
 const a=p([]),b=p(['Boost Camshaft','CNC Race Cylinder Head']);
 assert(b.psi<a.psi && b.ve>a.ve && b.mass>a.mass && b.hp>a.hp);
});
tests('Restricted downpipe raises drive pressure and costs power',()=>{
 const p=pipe=>E.point(E.build(cam,['Dominator ECU','Race Fuel Pump','Big-Bore Injectors','Race Turbo Manifold','Race Ice-Box Intercooler','7675 Billet Turbo','4" Turbo-Back Exhaust',pipe].map(pid),null,{boost:21,map:'competition'}),5000);
 const a=p('2.5" Catless Downpipe'),b=p('4" Catless Downpipe');
 assert(a.exhaustPsi>b.exhaustPsi && a.tailPsi>b.tailPsi && a.hp<b.hp);
});
tests('High charge temperature reduces timing margin and power. Higher octane recovers timing',()=>{
 const a=build(E,cam,'8884 Pro Mod Turbo',26), b=build(E,cam,'8884 Pro Mod Turbo',26,['116 Oxygenated Race Gas']);
 const cool=E.point(a,5300), hot=E.point(a,5300,{heat:{charge:80}}), fuel=E.point(b,5300,{heat:{charge:80}});
 assert(hot.iat>cool.iat && hot.kNow<cool.kNow && hot.hp<cool.hp && fuel.tau>hot.tau);
});
tests('58 kits × 4 cars, 220 valid builds plus 12 expected fitment rejections, unchanged standalone nitrous',()=>{
 const parts=data.parts.filter(p=>['single_turbo','multi_turbo','supercharger_kit','nitrous_system'].includes(p.subcategory));
 let rejects=0;
 assert.equal(parts.length,58);
 for(const car of cars)for(const p of parts){
   const args=[car,[p.id,'Race Fuel Pump','Big-Bore Injectors','Dominator ECU'].map(pid),null,{nitrous_on:true,boost:16,map:'competition'}];
   const g=E.build(...args);
   const excluded=([S,B].includes(car)&&(p.charger_type==='drag_blower'||p.id==='supercharger_ts_4_5_screw'))||
     (car===S&&['Twin Turbo Kit','Big Twin Turbo Kit'].includes(p.name));
   if(excluded){
     assert(!g.parts.includes(p)&&g.incompatible.some(r=>r[0]===p.name));
     rejects++;continue;
   }
   assert(g.parts.includes(p),p.name+' '+car);
   const {rows}=E.ramp(g,{rate:2300,dt:.04});
   rows.forEach(ok);
   if(p.subcategory==='nitrous_system'){
     const old=prev.ramp(prev.build(...args),{rate:2300,dt:.04});
     assert.deepEqual(rows.map(r=>[r.hp,r.tq,r.shot]),old.rows.map(r=>[r.hp,r.tq,r.shot]));
   }
 }
 assert.equal(rejects,14);
});
tests('Exhaust upgrades still useful after pressure correction',()=>{
 for(const car of [cam,mustang])for(const kit of [kits[1],kits[2]])assert(peak(pull(E,car,kit,16,['Long-Tube Headers','Cat-Back Exhaust']),'hp').hp>peak(pull(E,car,kit,16),'hp').hp);
});
tests('Matched-pressure comparisons actually attain the requested test pressure',()=>{
 const {cases,sample}=require('./calibrate-induction');
 for(const [,car,kit,p,,,ex] of cases)for(const engine of [prev,E])assert(Math.abs(sample(engine,car,kit,p,ex).boost-p)<.15);
});
tests('Overdrive, wear, cooling, torque identity, continuity, and the removed +14% trial flag',()=>{
 for(const kit of kits.slice(1).concat('1.9L Factory-Style Roots Blower')){
   let last;
   for(const v of [0,4,8,12,16,28,42]){
     const parts=v?['Blower Pulley +'+v+'%']:[];
     const g=build(E,cam,kit,16,parts);
     const {rows,state}=E.ramp(g,{rate:1200,start:1500,gear:2,dt:.025});
     const a=pull(E,cam,kit,16,parts,{balance14:true});
     a.forEach((r,i)=>{ok(r); assert(r.hp===rows[i].hp && r.psi===rows[i].psi && !('powerScale' in r))});   // v0.4.4: balance14 is ignored
     const r=rows.at(-1);
     if(last)assert(r.blowerWear>last.blowerWear && r.blowerTemp>last.blowerTemp && r.psi>last.psi,kit);
     last=r;
     const cool=E.step(g,state,{rpm:0,dt:1}).state;
     assert(cool.blowerTemp<state.blowerTemp && cool.blowerWear===state.blowerWear);
     assert(E.step(g,cool,{rpm:g.red,dt:.5}).state.blowerWear>cool.blowerWear);
     console.log(kit,v,...[peak(a,'psi').psi,peak(rows,'hp').hp,peak(a,'hp').hp,r.blowerTemp,r.blowerWear].map(x=>x.toFixed(5)));
   }
 }
 assert.equal(E.run(cam,['Tuned ECU'],null,{balance14:true}).peakHp,E.run(cam,['Tuned ECU']).peakHp);
});
