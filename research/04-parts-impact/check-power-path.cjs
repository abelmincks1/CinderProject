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
