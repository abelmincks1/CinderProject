// Run from any directory with Node. Compare crank output at identical RPM and tune.
const assert=require('node:assert/strict');
const M=require('./load.cjs')(), E=M.E, data=require('../../game/web/sim_lab/data.json');
const legacy=require('../../game/web/sim_lab/engine.js')(data);
const groups='clutch flywheel transmission final_drive differential axles_driveshaft suspension tire wheel weight_reduction'.split(' ');
const parts=data.parts.filter(p=>groups.includes(p.subcategory));
const contexts=data.cars.map(car=>[car.id,[]]);
contexts.push(['chevrolet_camaro_ss_6th_gen_2016',[M.id('1.0L Compact Roots Blower')]]);
const covered=new Set(), failures=[], counts={};
for(const [car,kit] of contexts){
  const base=E.build(car,kit,null,{}), ref=E.sweep(base);
  for(const p of parts){
    const g=E.build(car,[...kit,p.id],null,{});
    if(!g.parts.some(x=>x.id===p.id))continue;
    covered.add(p.id);
    counts[p.subcategory]=(counts[p.subcategory]||0)+1;
    const x=E.sweep(g);
    if(x.rows.length!==ref.rows.length||x.rows.some(({n,hp,tq},i)=>{
      const b=ref.rows[i];
      return n!==b.n||Math.abs(hp-b.hp)>1e-8||Math.abs(tq-b.tq)>1e-8;
    }))failures.push([car,p.id,x.peakHp-ref.peakHp]);
  }
}
console.log({counts,pairs:Object.values(counts).reduce((a,b)=>a+b,0),covered:covered.size,untested:parts.filter(p=>!covered.has(p.id)).map(p=>p.id),failures:failures.length},failures.slice(0,8));
const car='chevrolet_camaro_ss_6th_gen_2016';
for(const name of ['Stock','Limited-Slip Differential','Billet 9-Inch Rear End']){
  const ids=name==='Stock'?[]:[M.id(name)],race=legacy.run(car,ids);
  assert.equal(race.incompatible.length,0);
  const x=M.solve({car,engine:null,parts:ids,boost:null});
  console.log(name,{crank:x.o.peakHp,capped:x.hp,diffCapacity:x.drive.diff,legacyHp:race.peak_hp,legacyET:race.et});
}
assert.equal(failures.length,0);
assert.equal(covered.size,parts.length);
assert.equal(legacy.run(car,[M.id('Lightweight Flywheel')]).peak_hp,legacy.run(car,[]).peak_hp);
const swap={car:'toyota_sprinter_trueno_corolla_levin_ae86_1983',engine:'eng_thunder_v8_6_2l_na',
  parts:['Race Multi-Disc Clutch','Drag Gear Set','Billet Axles'].map(M.id),sets:false};
const before=M.solve(swap),after=M.solve(M.swap(swap,[M.id('Limited-Slip Differential')]));
console.log('AE86 V8 [crank, capped, diff capacity]',[before,after].map(x=>[x.o.peakHp,x.hp,x.drive.diff]));
assert.equal(before.o.peakHp,after.o.peakHp);
assert.equal(before.slip.k,'diff');
assert(after.hp>before.hp);

// Slot keys: one power adder at a time, one weight part per panel.
const SC='1.0L Compact Roots Blower';
const camaro=(...names)=>({car,engine:null,parts:names.map(M.id),boost:null}),fit=(c,...names)=>M.swap(c,names.map(M.id));
const has=(c,...names)=>assert.deepEqual([...c.parts].sort(),names.map(M.id).sort());
const single=data.parts.find(p=>p.subcategory==='single_turbo').name,twin=data.parts.find(p=>p.subcategory==='multi_turbo').name;
const adders=[single,twin,SC];
for(const a of adders)for(const b of adders)has(fit(camaro(a,'Cat-Back Exhaust'),b),'Cat-Back Exhaust',b);
has(fit(camaro(),single,SC),SC);
const HOOD='Carbon-Fiber Hood',COWL='Fiberglass Cowl Hood',TRUNK='Carbon-Fiber Trunk Lid';
has(fit(camaro(HOOD),TRUNK),HOOD,TRUNK);
has(fit(camaro(TRUNK),HOOD),HOOD,TRUNK);
has(fit(camaro(HOOD,TRUNK),COWL),COWL,TRUNK);
console.log('PASS swap: power adders replace each other, panels are kept, same panel is replaced');

// Accessories leave with the power adder that hosted them, and the race lab accepts what is left.
const F=require('../../core/fitment.js'),R=require('../08-racing/load.cjs').R,KF=F.normalizeCatalog(M.D);
const pid=(sub,test=()=>true)=>M.D.parts.find(p=>p.subcategory===sub&&test(p)).id,kit=t=>pid('supercharger_kit',p=>p.charger_type.startsWith(t)&&M.fits(camaro(),p.id));
const TURBO=M.id(single),ROOTS=M.id(SC),SCREW=kit('twin_screw'),CENTRI=kit('centrifugal'),CAT=M.id('Cat-Back Exhaust');
const SCOOP='supercharger_scoop_hat_drag_kit',ONCENTRI=[pid('blower_pulley'),pid('crank_pulley'),pid('drive_ratio_gears')],ONPD=[pid('blower_pulley'),pid('crank_pulley'),SCOOP],BOV=pid('blow_off_valve');
const ONTURBO=['wastegate','boost_controller','downpipe','turbo_manifold'].map(s=>pid(s)),NOS=pid('nitrous_system'),ONNOS=[pid('nitrous_controller'),pid('nitrous_support')];
const built=(host,parts,engine=null)=>Object.freeze({car:host,engine,parts:Object.freeze([...parts]),boost:null,mode:'protected'}),to=(parts,...ids)=>M.swap(built(car,parts),ids).parts;
assert.deepEqual(to([CENTRI,...ONCENTRI,CAT],TURBO),[CAT,TURBO]);
assert.deepEqual(to([ROOTS,...ONPD,CAT],TURBO),[CAT,TURBO]);
for(const pd of [ROOTS,SCREW])assert.deepEqual(to([TURBO,...ONTURBO,BOV,CAT],pd),[CAT,pd]);
assert.deepEqual(to([TURBO,...ONTURBO,BOV,CAT],CENTRI),[BOV,CAT,CENTRI]);
assert.deepEqual(to([CENTRI,BOV,...ONCENTRI],ROOTS),[ONCENTRI[0],ONCENTRI[1],ROOTS]);
assert.deepEqual(to([ROOTS,ONPD[0]],TURBO,BOV),[TURBO,BOV]);
assert.deepEqual(to([ONPD[0]],TURBO),[ONPD[0],TURBO]); // had no host before the swap either
assert.deepEqual(M.remove(built(car,[NOS,...ONNOS,CAT]),[NOS]).parts,[CAT]);
const SUPRA='toyota_supra_turbo_a80_1993';
assert.deepEqual(M.swap(built(SUPRA,[TURBO,...ONTURBO]),[ROOTS]).parts,[...ONTURBO,ROOTS]); // factory turbos still host them
for(const [parts,next] of [[[ROOTS,...ONPD,CAT],TURBO],[[TURBO,...ONTURBO,BOV,CAT],ROOTS],[[TURBO,...ONTURBO,BOV,CAT],SCREW],[[CENTRI,...ONCENTRI,CAT],TURBO]]){
  const c=M.swap(built(car,parts),[next]);R.validate(c);assert(F.validateBuild(KF,c).ok);
}
console.log('PASS swap: accessories leave with their host, factory turbos keep hosting, inputs are untouched');

// core/fitment.js and this bench must give the same parts for every swap and removal.
{
 let s=11,pruned=0;const n=4000,rnd=k=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return Math.floor(s/2**32*k)},pick=a=>a[rnd(a.length)];
 const hosts=M.D.parts.filter(p=>['single_turbo','multi_turbo','supercharger_kit','nitrous_system'].includes(p.subcategory)),guests=M.D.parts.filter(p=>p.needs),near=[...hosts,...guests];
 for(let i=0;i<n;i++){
  const slots=new Map();for(const p of [pick(hosts),pick(hosts),...Array.from({length:12},()=>pick(guests)),pick(M.D.parts)])slots.set(M.slotKey(p),p.id);
  const c=built(pick(M.D.cars).id,slots.values(),rnd(2)?pick(M.D.engines).id:null),p=pick(near).id,gone=pick(c.parts),tag=JSON.stringify([c,p,gone]);
  const a=M.swap(c,[p]).parts,b=M.remove(c,[gone]).parts;
  assert.deepEqual(a,F.swapPart(KF,c,p).parts,tag);assert.deepEqual(b,F.removePart(KF,c,gone).parts,tag);
  pruned+=c.parts.filter(q=>q!==p&&M.slotKey(M.byId[q])!==M.slotKey(M.byId[p])&&!a.includes(q)).length;
 }
 for(const p of M.D.parts)assert.equal(M.slotKey(p),F.slotKey(p));
 assert(pruned>n/4);console.log('PASS core and bench agree on swaps and removals',{builds:n,pruned});
}

// Every apex seal tier allows more speed than the one below.
const {ROTARY}=require('./impact.js');
assert.equal(ROTARY.speed.length,6);
ROTARY.speed.slice(1).forEach((v,i)=>assert(v>ROTARY.speed[i],`seal tier ${i+1}`));
console.log('PASS seal speed margin rises at every tier',ROTARY.speed);

// Wastegate overshoot is reported, and only when the gate is too small.
const FUEL=['ID2600-XDS Injectors','Dual Race Fuel Pumps','Terminator X Max ECU'];
let crept=0,held=0;
for(const host of [car,'toyota_supra_turbo_a80_1993'])for(const boost of [8,14,20])for(const gate of [[],['60mm External Wastegate']])for(const mode of ['override','protected']){
  const x=M.solve(fit({...M.start(host,null,'turbo'),boost},...FUEL,...gate),new Set(),mode);
  assert.equal(x.creepPsi,x.creep);
  assert.equal(x.creepPsi,x.o.peakHp>x.gateHp?Math.min(10,(x.o.peakHp/x.gateHp-1)*8):0);
  assert(Number.isFinite(x.effectiveBoost));
  if(x.creepPsi>0){assert(x.effectiveBoost>x.o.peakBoost&&x.effectiveBoost<=x.o.peakBoost+x.creepPsi+1e-6,[host,boost,mode,x.o.peakBoost,x.creepPsi,x.effectiveBoost].join());if(mode==='override')crept++}
  else{assert.equal(x.effectiveBoost,x.o.peakBoost);held++}
}
assert(crept&&held);
assert.equal(M.solve(camaro(),new Set(),'override').creepPsi,0);
console.log('PASS override reports wastegate overshoot',{crept,held});
