const L=require('./boost.js'),E=L.E,assert=require('node:assert/strict');
const cool=[L.STOCK_COOLER];
const set=o=>L.setup(o,cool);
const hp=o=>L.pull(set(o)).peakHp,sh=(o,q)=>L.shift(set(o),q);
let n=0;const ok=(name,fn)=>{fn();n++;console.log('PASS',name)};

ok('standard hardware matches the R2 model exactly',()=>{
 const a=L.pull(set({valve:'none'})).rows,b=E.ramp(E.build({id:'jz',sys:'six4',target:18,injector:1700,pump:600,hardware:'forged'})).rows;
 assert.deepEqual(a,b);
});
ok('every engine layout in the catalog has 5 headers and 4 turbo headers with unique IDs',()=>{
 const H=L.H,D=require('../../game/web/sim_lab/data.json');
 for(const [layout,code] of [...D.cars.map(c=>[c.engine_layout,c.engine_code]),...D.engines.map(e=>[e.layout,e.game_name])]){
  const k=H.layoutOf(layout,code);if(!k)continue;
  assert.equal(H.DESIGNS.filter(d=>d.layout===k&&d.kind==='na').length,5);assert.equal(H.DESIGNS.filter(d=>d.layout===k&&d.kind==='turbo').length,4);
 }
 assert.equal(new Set(H.DESIGNS.map(d=>d.id)).size,H.LAYOUTS.length*9);
 for(const k of H.LAYOUTS)for(const h of ['t1','t2','t3','t4']){const x=L.headerFor(k,h);assert(x.loss<1&&x.loss>.3&&x.lo>.85&&x.hi<1.15,k+h)}
});
ok('downpipe tiers never lower turbine-limited boost',()=>{
 const psi=Object.keys(L.PIPES).map(pipe=>E.point(set({pipe}).b,3500).psi);
 psi.slice(1).forEach((v,i)=>assert(v>=psi[i]-1e-6,psi.join()));
});
ok('header trade-off: compact log leads low down, tubular race leads up top',()=>{
 const at=(header,rpm)=>E.point(set({header}).b,rpm);
 assert(at('t1',3000).psi>at('t4',3000).psi);
 assert(at('t4',6500).hp>at('t1',6500).hp);
});
ok('best header and pipe cannot make a small turbo act like a big one',()=>{
 assert(hp({sys:'mini',header:'t4',pipe:'ti',target:30})<hp({sys:'six4',target:30}));
});
ok('a valve changes no steady-state result unless it leaks',()=>{
 const rows=o=>JSON.stringify(L.pull(set(o)).rows);
 const base=rows({valve:'none'});
 for(const valve of ['small','medium','large'])assert.equal(rows({valve}),base);
 assert(hp({control:'soft'})<hp({control:'medium'}));
});
ok('no valve surges; a fitted electronic valve does not',()=>{
 assert(sh({valve:'none'}).surgeMs>5*sh({}).surgeMs);
 assert.equal(sh({control:'electronic'}).surgeMs,0);
});
ok('valve size follows airflow',()=>{
 const big={sys:'eight0',target:30,control:'electronic'};
 assert(sh({...big,valve:'small'}).surgeMs>sh({...big,valve:'medium'}).surgeMs);
 assert(sh({...big,valve:'large'}).surgeMs>=sh({...big,valve:'medium'}).surgeMs-1);
});
ok('centrifugal kits surge without a valve',()=>{
 const c={engine:'lt1',sys:'cent'};
 assert(sh({...c,valve:'none'}).surgeMs>5*sh(c).surgeMs);
});
ok('flat shift never opens the valve',()=>{
 assert.deepEqual(sh({flat:true,valve:'none'}),sh({flat:true,valve:'large'}));
});
ok('time step convergence and replay',()=>{
 for(const o of [{},{valve:'none'},{engine:'lt1',sys:'cent'}]){
  const a=sh(o,{dt:.001}),b=sh(o,{dt:.00025});
  assert(Math.abs(a.minKrpm-b.minKrpm)<.03*b.minKrpm,'speed '+a.minKrpm+' '+b.minKrpm);
  assert(Math.abs(a.surgeMs-b.surgeMs)<=Math.max(6,.15*b.surgeMs),'surge '+a.surgeMs+' '+b.surgeMs);
  assert.deepEqual(sh(o),sh(o));
 }
});
ok('every turbo and centrifugal choice stays finite',()=>{
 for(const p of E.presets)for(const sys of Object.keys(E.compressors).filter(L.boosted)){
  const x=set({engine:p.id,sys,header:'t4',pipe:'ti'}),s=L.shift(x);
  assert(L.pull(x).rows.every(r=>Number.isFinite(r.hp)));
  assert(s.trace.every(r=>Number.isFinite(r.psi)&&Number.isFinite(r.krpm)),p.id+sys);
 }
});
console.log(n,'checks passed');
