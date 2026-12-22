const L=require('./boost.js'),E=L.E,assert=require('node:assert/strict');
const cool=[L.STOCK_COOLER];
const set=o=>L.setup(o,cool);
const hp=o=>L.pull(set(o)).peakHp,sh=(o,q)=>L.shift(set(o),q);
// node check.cjs runs everything. node check.cjs 0 4 runs the first of four shares, so four processes cover it all.
const [part,parts]=process.argv.length>3?process.argv.slice(2).map(Number):[0,1];
assert(Number.isInteger(part)&&Number.isInteger(parts)&&part>=0&&part<parts,'usage: node check.cjs [share shares]');
let n=0,seen=0;
const ok=(name,fn)=>{if(seen++%parts!==part)return;fn();n++;console.log('PASS',name)};
// A long check over a list: every share runs its own part of the list.
const okEach=(name,list,fn)=>{list.filter((_,i)=>i%parts===part).forEach(fn);if(seen++%parts===part)n++;console.log('PASS',name,parts>1?`(share ${part+1} of ${parts})`:'')};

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
okEach('every turbo and centrifugal choice stays finite',E.presets,p=>{
 for(const sys of Object.keys(E.compressors).filter(L.boosted)){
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
// ---------- 06-01 header slots and header volume ----------
const near=(rows,n)=>rows.reduce((a,r)=>Math.abs(r.n-n)<Math.abs(a.n-n)?r:a);
const rejects=(o,re)=>assert.throws(()=>L.setup(o,COOLERS),e=>e instanceof RangeError&&re.test(e.message),JSON.stringify(o));
ok('header slots: singles and matched pairs keep working, wrong pairings are refused with a reason',()=>{
 const at=o=>{const x=set(o);return [x.headerConfig,x.turbos.join(),x.sysId]};
 assert.deepEqual(at({sys:'six4'}),['single','six4','six4']);
 for(const sys of L.SETS){assert.deepEqual(at({sys}),['twin',sys+','+sys,sys]);assert.deepEqual(at({sys,headerConfig:'twin'}),at({sys}))}
 assert.deepEqual(at({sys:'mid',sys2:'mid',headerConfig:'twin'}),['twin','mid,mid','mid+mid']);
 assert.deepEqual(at({sys:'mid',sys2:'mid'}),['twin','mid,mid','mid+mid']);
 assert.equal(set({engine:'lt1',sys:'cent'}).headerConfig,null);
 rejects({sys:'six4',headerConfig:'twin'},/^Twin header requires two matching turbos: .*slot 2 is empty/);
 rejects({sys:'six4',sys2:'mid',headerConfig:'twin'},/^Twin header requires two matching turbos: slot 1 has 6466 billet, slot 2 has Street single/);
 rejects({sys:'twins',sys2:'mid'},/two matching turbos/);
 rejects({sys:'six4',sys2:'six4',headerConfig:'single'},/^Single header has one turbo slot/);
 rejects({sys:'twins',headerConfig:'single'},/matched pair and needs a twin header/);
 rejects({engine:'lt1',sys:'cent',sys2:'cent'},/no second turbo slot/);
 for(const o of [{headerConfig:'quad'},{headerConfig:'constructor'},{sys:'nope'},{sys:'na'},{sys:'mid',sys2:'nope'},{sys:'mid+mid'},{engine:'nope'},{pipeSize:'4.0'},{header:'constructor'}])rejects(o,/Unknown|covers turbo/);
});
ok('a paired turbo doubles flow, inertia and turbine size only, and stays out of compressor lists',()=>{
 const before=Object.keys(E.compressors),one=E.compressors.mini,two=set({sys:'mini',sys2:'mini'}).compressor;
 assert.deepEqual(two.slice(1),[2*one[1],one[2],one[3],2*one[4],2*one[5],one[6]]);
 assert.deepEqual(Object.keys(E.compressors),before);
 const single=L.pull(set({sys:'mini'})),pair=L.pull(set({sys:'mini',sys2:'mini'}));
 assert(pair.peakHp>single.peakHp&&near(pair.rows,3000).psi<near(single.rows,3000).psi,'two need more exhaust to spool, then flow more');
});
ok('header volume delays spool: more litres fill slower, and the steady point is untouched',()=>{
 const TIERS=['t1','t2','t3','t4'],vol=TIERS.map(header=>set({header}).plenum.extra);
 assert.equal(set({}).plenum.extra,0);vol.forEach((v,i)=>assert(v>(i?vol[i-1]:0)));
 const cost=TIERS.map(header=>{const x=set({header}),lag=near(L.pull(x).rows,3500).psi;return near(E.ramp(x.b).rows,3500).psi-lag});
 cost.forEach((c,i)=>assert(c>(i?cost[i-1]:0),'psi lost at 3500 rpm '+cost));
 const fill=TIERS.map(header=>sh({header}).headerFillMs);assert(fill[3]>fill[0],fill.join());assert.equal(sh({}).headerFillMs,0);
 // Trade-off in the real pull: log leads while spooling, tubular leads at the top.
 const log=L.pull(set({header:'t1'})),race=L.pull(set({header:'t4'}));
 assert(near(log.rows,3000).psi>near(race.rows,3000).psi&&race.peakHp>log.peakHp);
 // Held at one speed, the filled header reaches R2's own steady boost.
 const x=set({header:'t4',launchRpm:4500}),l=L.launch(x);assert(Math.abs(l.trace.at(-1).psi-l.goalPsi)<.1*l.goalPsi);
});
// ---------- 06-03 downpipes, cooler size and charge pipe ----------
ok('downpipe tiers: each gains something, and less than the tier before',()=>{
 for(const [engine,sys] of [['jz','six4'],['ls7','race'],['jz','large']])for(const f of [x=>E.point(x.b,3500).psi,x=>E.point(x.b,6500).hp]){
  const v=Object.keys(L.PIPES).map(pipe=>f(set({engine,sys,pipe,target:30}))),gain=v.slice(1).map((q,i)=>q-v[i]);
  gain.forEach((g,i)=>assert(g>0&&(!i||g<gain[i-1]),[engine,sys]+' '+gain));
 }
});
ok('cooler effectiveness rises with core rating and stays below 100%, and bigger cores resist heat soak',()=>{
 const x=[...COOLERS].sort((a,b)=>a.rated_hp-b.rated_hp).map(c=>L.setup({cooler:c.id,target:24},COOLERS)),v=x.map(q=>q.effectiveness);
 assert.equal(v[0],E.presets.find(p=>p.id==='jz').ic);v.slice(1).forEach((e,i)=>assert(e>v[i]&&e<100,v.join()));
 const end=x.map(q=>L.pull(q)),core=end.map(r=>r.state.core),iat=end.map(r=>r.rows.at(-1).iat);
 core.slice(1).forEach((c,i)=>assert(c<core[i],'core '+core));iat.slice(1).forEach((c,i)=>assert(c<iat[i],'intake air '+iat));
 assert(core.every(c=>c>20));
});
ok('charge pipe: 3.0 in is the bundled pipe, smaller costs pressure, larger costs fill time',()=>{
 for(const c of COOLERS){
  const x=['2.5','3.0','3.5'].map(pipeSize=>L.setup({cooler:c.id,pipeSize},COOLERS)),d=x.map(q=>E.coolerDrop(.4,q.b.c.hw));
  assert(d[0]>d[1]&&d[1]>d[2]&&d[2]>0,c.id+' '+d);assert(x[0].volume<x[1].volume&&x[1].volume<x[2].volume&&x[0].volume>2);
  assert.equal(x[1].volume,L.VOLUME[c.id]);
 }
 assert.deepEqual(L.pull(set({pipeSize:'3.0'})).rows,L.pull(set({})).rows);
 for(const sys of ['oe','six4','eight0']){
  const p=['2.5','3.0','3.5'].map(pipeSize=>hp({sys,target:30,pipeSize})),t=['2.5','3.0','3.5'].map(pipeSize=>sh({sys,pipeSize}).recoverMs);
  assert(p[0]<p[1]&&p[1]<p[2],sys+' hp '+p);assert(t[0]<=t[1]&&t[1]<=t[2]&&t[0]<t[2],sys+' recovery '+t);
 }
});
// ---------- 06-05 valve preload, ECU threshold and equilibration ----------
ok('spring preload: the named springs are points on the same line, soft leaks and stiff surges',()=>{
 for(const k of ['soft','medium','stiff']){const c=L.CONTROLS[k],o={preloadPsi:c.leak,target:22};
  assert(Math.abs(L.springLag(c.leak)-c.lag)<1e-12);assert.deepEqual(L.pull(set(o)).rows,L.pull(set({control:k,target:22})).rows);assert.deepEqual(sh(o),sh({control:k,target:22}))}
 const P=[8,12,18,30,45,60],x=P.map(preloadPsi=>set({preloadPsi})),power=x.map(q=>L.pull(q).peakHp),surge=x.map(q=>L.shift(q).surgeMs);
 assert(power[0]<power[1]&&power[1]<power[2]);assert.equal(power[2],power[5]);
 surge.slice(1).forEach((v,i)=>assert(v>=surge[i],'surge '+surge));assert(surge[5]>2*surge[2],'surge '+surge);
 const say=q=>L.coach(q,L.pull(q),L.shift(q)).join('\n');
 assert.match(say(x[0]),/BOV spring leaking at 8 psi/);assert.doesNotMatch(say(x[0]),/Reduce preload/);assert.match(say(x[5]),/BOV spring slow to open/);
 rejects({preloadPsi:8,control:'electronic'},/mechanical valve/);for(const preloadPsi of [0,61,NaN,'20'])rejects({preloadPsi},/preloadPsi must be/);
});
ok('ECU threshold: needs the electronic valve, never leaks, and set too high it surges',()=>{
 const e=ecuThresholdPsi=>set({control:'electronic',ecuThresholdPsi});
 assert.deepEqual(L.shift(e(0)),sh({control:'electronic'}));assert.equal(L.pull(e(2)).peakHp,hp({valve:'none'}));
 const r=[0,5,12,18,40].map(v=>L.shift(e(v)));assert.equal(r[1].surgeMs,0);
 r.slice(1).forEach((q,i)=>assert(q.surgeMs>=r[i].surgeMs));assert(r[3].surgeMs>100);
 assert.equal(r[4].surgeMs,sh({valve:'none'}).surgeMs,'a valve that never opens is no valve');
 const x=e(18);assert.match(L.coach(x,L.pull(x),L.shift(x)).join('\n'),/ECU threshold/);
 rejects({ecuThresholdPsi:8},/requires an electronic valve/);
});
ok('reopening the throttle mixes pipe and manifold by volume, between the two pressures',()=>{
 assert.equal(L.equilibrate(2e5,6,2e5,3),2e5);assert.equal(L.equilibrate(2e5,6,5e4,3),1.5e5);
 for(const o of [{},{valve:'none'},{engine:'lt1',sys:'cent'},{control:'electronic',ecuThresholdPsi:10}]){
  const x=set(o),r=L.shift(x),p0=x.b.c.baro*1000,psi=6894.757293;
  assert(r.mixedPsi<r.trappedPsi&&r.mixedPsi>-p0/psi);
  const want=(((r.trappedPsi*psi+p0)*x.volume+L.MANIFOLD.kPa*1000*x.manifoldVolume)/(x.volume+x.manifoldVolume)-p0)/psi;
  assert(Math.abs(r.mixedPsi-want)<1e-9);
  // The first recovery sample can only start from the mixed pressure, or ambient if that is higher.
  assert(r.trace.find(q=>q.t>r.duration+1e-9).psi>=Math.max(0,r.mixedPsi)-1e-9);
 }
 const f=sh({flat:true});assert.equal(f.mixedPsi,f.trappedPsi);
 // Trapped charge is worth something when the pipe is large.
 assert(L.shift(L.setup({cooler:'intercooler_front_mount_4_5in_race_core',control:'electronic',ecuThresholdPsi:8},COOLERS)).mixedPsi>0);
});
// A belt-driven blower keeps its speed through surge, so with a 15 L pipe the charge a missing valve leaves behind can
// win one 10 ms step. A turbo always loses more to surge than it keeps.
ok('any fitted valve recovers a turbo at least as fast as none, and a blower within one step',()=>{
 for(const cooler of ['stock','intercooler_front_mount_4_5in_race_core'])for(const o of [{},{sys:'eight0'},{engine:'lt4',sys:'forty'},{engine:'lt1',sys:'cent'}])for(const target of [10,22]){
  const r=['none','small','medium','large'].map(valve=>L.shift(L.setup({...o,target,cooler,valve},COOLERS)).recoverMs??3000);
  assert(r.slice(1).every(v=>v<=r[0]+(o.sys==='cent'?10:0)),JSON.stringify([cooler,o,target,r]));
 }
});
// ---------- launch ----------
ok('2-step holds boost for the launch, anti-lag holds more, and the shift test is unchanged by it',()=>{
 for(const sys of ['oe','six4'])for(const launchRpm of [4000,5000]){
  const [a,b]=[false,true].map(antiLag=>sh({sys,launchRpm,antiLag}).launch);
  assert(a.preloadPsi>0&&b.preloadPsi>a.preloadPsi&&b.preloadPsi<=b.goalPsi+1e-6);
  assert(a.recoverMs<a.withoutMs&&b.recoverMs<a.recoverMs&&a.withoutMs===b.withoutMs,JSON.stringify([a.recoverMs,b.recoverMs,a.withoutMs]));
 }
 const base=sh({}),{launch,...rest}=sh({launchRpm:4000}),{launch:none,...plain}=base;
 assert.equal(none,null);assert(launch);assert.deepEqual(rest,plain);
 assert(L.launch(set({engine:'lt1',sys:'cent',launchRpm:4000})).trace.every(r=>Number.isFinite(r.psi)&&Number.isFinite(r.krpm)));
 rejects({antiLag:true},/needs a 2-step/);rejects({launchRpm:20000},/launchRpm must be/);
});
// ---------- page ----------
ok('the built page is current, offline, and never writes markup from names',()=>{
 const read=f=>require('node:fs').readFileSync(require('node:path').join(__dirname,f),'utf8').replace(/\r\n/g,'\n'),page=read('CINDER-06-boost.html');
 for(const f of ['../05-01/model.js','headers.js','boost.js','app.js'])assert(page.includes(read(f)),'rebuild the page: '+f);
 assert(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(read('app.js')+read('shell.in')));
 assert.deepEqual([...new Set(page.match(/https?:\/\/[^'"\s)]+/g))],['http://www.w3.org/2000/svg']);
 assert(!/<link|<img|@import|\bfetch\(|XMLHttpRequest/.test(page));
});
console.log(n,'checks passed');
