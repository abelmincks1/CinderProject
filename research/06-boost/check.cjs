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
const COOLERS=[L.STOCK_COOLER,...require('../../game/data/parts_database.json').parts.filter(p=>p.subcategory==='intercooler')
 .map(p=>({id:p.id,name:p.name,rated_hp:p.stats.rated_hp,drop:p.stats.pressure_drop_psi}))];
// Not in the catalog: more restrictive than standard, so the drop is above zero.
const CHOKED={id:'choked',name:'Undersized test cooler',rated_hp:250,drop:1.5};
const flows=[0,.05,.1,.2,.4,.6,.8,1,1.2,1.6];
ok('no cooler gives pressure back: total drop is never negative, rises with flow, and freer cores drop less than standard',()=>{
 assert.equal(COOLERS.length,9);
 for(const c of [...COOLERS.slice(1),CHOKED]){
  const drop=L.setup({cooler:c.id},[...COOLERS,CHOKED]).b.c.hw.pipeDrop;
  const v=flows.map(m=>E.coolerDrop(m,{pipeDrop:drop})),stockV=flows.map(m=>E.coolerDrop(m));
  v.forEach((p,i)=>assert(p>=0&&(!i||p>=v[i-1]),c.id+v));
  if(c===CHOKED)assert(v[4]>stockV[4]+1000,'restriction must still cost pressure '+v[4]);
  else assert(v[4]<stockV[4],'upgraded cooler should drop less than standard '+c.id+' '+v[4]+' vs '+stockV[4]);
 }
});
ok('compressor never cools the air or makes power, with any cooler',()=>{
 for(const c of [...COOLERS,CHOKED])for(const o of [{engine:'ls7',sys:'race'},{engine:'ls7',sys:'cent'},{engine:'jz',sys:'mini'}])for(const target of [8,30]){
  const x=L.setup({...o,target,cooler:c.id},[...COOLERS,CHOKED]);
  for(const stopped of [false,true])for(const n of [1000,3000,5000,6000,7000].filter(n=>n<=x.b.c.red)){
   const r=E.point(x.b,n,{...E.initialState(x.b),stopped}),at=[c.id,o.engine,o.sys,target,n].join(' ');
   assert(r.tOut>=x.b.c.ambient-1e-6,at+' tOut '+r.tOut);assert(r.compressorW>=0,at+' W '+r.compressorW);
  }
 }
});
ok('LS7 with race twins: ice box beats standard without exceeding lossless ceiling, a choked cooler loses',()=>{
 const ICE='intercooler_air_to_water_ice_box_race_kit';
 const LOSSLESS={id:'lossless',name:'Zero-drop reference',rated_hp:1e9,drop:0};
 for(const target of [10,18,30])for(const n of [3000,5000,6000,6500,7000]){
  const at=cooler=>E.point(L.setup({engine:'ls7',sys:'race',target,cooler},[...COOLERS,CHOKED,LOSSLESS]).b,n);
  const s=at('stock'),i=at(ICE),c=at('choked'),z=at('lossless'),tag=[target,n].join(' ');
  assert(i.hp>=s.hp-1e-6&&i.hp<=z.hp+1e-6,tag+' '+s.hp+' '+i.hp+' '+z.hp);
  assert(i.psi>=s.psi-1e-6&&i.psi<=target+1e-6,tag+' '+s.psi+' '+i.psi);
  assert(c.hp<=s.hp+1e-6&&c.psi<=s.psi+1e-6,tag+' choked '+c.hp);
 }
});
ok('all 8 upgraded catalog coolers beat standard on steady pulls (2JZ 6466, 24 psi)',()=>{
 const base=L.pull(L.setup({engine:'jz',sys:'six4',target:24,cooler:'stock'},COOLERS)).peakHp;
 for(const c of COOLERS.slice(1)){
  const peak=L.pull(L.setup({engine:'jz',sys:'six4',target:24,cooler:c.id},COOLERS)).peakHp;
  assert(peak>base,c.id+' '+peak+' vs stock '+base);
 }
});
ok('a bigger valve never surges longer, slows the turbo more or recovers later',()=>{
 for(const o of [{sys:'six4'},{sys:'eight0'},{engine:'b58',sys:'twins'},{engine:'lt4',sys:'forty'},{engine:'lt1',sys:'cent'}])
  for(const target of o.sys==='six4'?[8,15,22,30]:[10,22])for(const control of o.sys==='six4'?['medium','stiff','electronic']:['medium']){
   const r=['none','small','medium','large'].map(valve=>sh({...o,target,control,valve})),tag=JSON.stringify([o,target,control]);
   r.slice(1).forEach((b,i)=>{const a=r[i];
    assert(b.surgeMs<=a.surgeMs,tag+' surge '+r.map(v=>v.surgeMs));
    assert(b.minKrpm>=a.minKrpm-1e-9,tag+' speed '+r.map(v=>v.minKrpm));
    assert(b.recoverMs!==null&&(a.recoverMs===null||b.recoverMs<=a.recoverMs),tag+' recovery '+r.map(v=>v.recoverMs))});
  }
});
ok('spare valve size adds nothing once surge is controlled',()=>{
 const [none,small,medium,large]=['none','small','medium','large'].map(valve=>sh({target:22,valve}));
 assert.deepEqual([small.surgeMs,small.recoverMs],[medium.surgeMs,medium.recoverMs]);
 assert.deepEqual([large.surgeMs,large.recoverMs],[medium.surgeMs,medium.recoverMs]);
 assert(medium.recoverMs<none.recoverMs);
});
console.log(n,'checks passed');
