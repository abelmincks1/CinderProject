const E=require('./model.js'),assert=require('node:assert/strict');
const test=(c,n=4400)=>E.point(E.build({id:'jz',sys:'large',target:25,injector:1700,pump:550,...c}),n);
let count=0,err=0;
for(const [k,def] of Object.entries(E.compressors)){
 const b=E.build({id:'lt1',sys:k,target:21,pump:600,injector:1400});
 const run=E.ramp(b);
 let prev=0;
 for(const r of run.rows){
  assert(Math.abs(r.exMass-r.mass-r.fuel)<1e-8);
  assert(r.residualFlow<.01);
  if(def[4]){
   const residual=Math.abs(r.turbineW-r.compressorW-r.bearingW-r.storageW-r.reliefW);
   err=Math.max(err,residual);
   assert(residual<.1&&r.turbineW<=r.turbineMaxW+.1&&r.belt===0);
   assert(r.exhaustP>=r.tail-1e-8&&r.psi<=b.c.target+1e-8&&r.bypass>=0&&r.bypass<=1);
   assert(Math.abs(prev+r.storageW*r.lag-r.energy)<1e-7);
   prev=r.energy;
  }else{
   assert(r.turbineW===0&&r.storageW===0);
   assert(Math.abs(r.compressorW/.94-r.belt*745.699872)<1e-7);
  }
  count++;
 }
}
assert(test({sys:'billet'},2600).psi>test({sys:'large'},2600).psi);
assert(test({housing:.65},3000).psi>test({housing:1.1},3000).psi);
assert(test({sys:'billet',target:20},3500).psi>test({sys:'billet',target:8},3500).psi);
assert(test({cam:'sport'},3000).turbineW!==test({cam:'race'},3000).turbineW);
assert(test({injector:200,pump:130}).turbineW<test({}).turbineW);
const b=E.build({id:'jz',sys:'large',target:25,pump:495,injector:1700});
const reach=rate=>E.ramp(E.build({...b.c,rate})).rows.find(r=>r.psi>=12)?.n;
assert(reach(500)<reach(2000));
for(let sys of ['pd','cent','screw']){
 const a=test({sys}),z=test({sys,pulley:28});
 assert(z.shaftRpm>a.shaftRpm&&z.psi>a.psi&&z.tOut>a.tOut);
}
console.log('PASS',count,'induction points. Worst shaft residual W',err);
const choke=test({id:'ls7',sys:'mini'},7000);
assert(choke.chokeDrop>0&&choke.psi<0&&choke.compressorW===0&&choke.limiter==='Inlet choke');
assert(Math.abs(choke.corrected-300)<1e-6&&choke.residualFlow<.001);
console.log('PASS • turbo choke uses intake depression at fixed corrected flow');

// Standard cooler: 1 psi at .28 kg/s, rising with flow squared. The total is never negative whatever hw.pipeDrop asks for.
const PSI=6894.757293,flows=[0,.05,.14,.28,.56,1.2];
flows.forEach(m=>assert(Math.abs(E.coolerDrop(m)-PSI*(m/.28)**2)<1e-6));
const extra=k=>({pipeDrop:m=>k*PSI*(m/.28)**2});
for(const m of flows)for(const k of [-1e6,-1,-.5,0,2])assert(Math.abs(E.coolerDrop(m,extra(k))-Math.max(0,1+k)*PSI*(m/.28)**2)<1e-6);
let cooled=0;
for(const c of [{id:'jz',sys:'mini'},{id:'lt1',sys:'large'},{id:'ls7',sys:'race'},{id:'ls7',sys:'mini'},{id:'lt1',sys:'cent'}])for(const target of [0,12,30])for(const load of [20,100]){
 const list=[-1e6,-.6,0,1.5].map(k=>E.build({injector:1700,pump:600,...c,target,load,hw:extra(k)}));
 for(const n of [1000,2500,4000,5500,7000].filter(n=>n<=list[0].c.red))for(const stopped of [false,true]){
  const r=list.map(b=>E.point(b,n,{...E.initialState(b),stopped}));
  for(const x of r){
   assert(x.coolerDrop>=0&&x.compressorW>=0&&x.tOut>=list[0].c.ambient-1e-9&&(c.sys==='cent'||x.psi<=target+1e-8)&&x.residualFlow<.01);
   if(c.sys!=='cent')assert(Math.abs(x.turbineW-x.compressorW-x.bearingW-x.storageW-x.reliefW)<.1);
   cooled++;
  }
  // A freer core never costs air or power. Standard hw equals no hw.
  r.slice(1).forEach((x,i)=>assert(x.hp<=r[i].hp+1e-3&&x.mass<=r[i].mass+1e-3,[JSON.stringify(c),target,load,n,stopped,r.map(v=>v.hp)].join(' ')));
  const plain=E.build({injector:1700,pump:600,...c,target,load});
  assert.deepStrictEqual(r[2],E.point(plain,n,{...E.initialState(plain),stopped}));
 }
}
for(const sys of ['na','pd','screw'])assert(E.point(E.build({id:'lt1',sys}),5000).coolerDrop===0);
console.log('PASS',cooled,'cooler points • drop, head, work and outlet temperature stay non-negative');
