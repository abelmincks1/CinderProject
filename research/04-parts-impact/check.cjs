// node check.cjs [part] [of]: rules run in part 0; the sweep of every car and swap is shared between parts.
const assert=require('node:assert/strict'),L=require('./impact.js'),M=require('./load.cjs')(L),D=M.D,E=M.E;
const [part,of]=[+process.argv[2]||0,+process.argv[3]||1];
const CAM='chevrolet_camaro_ss_6th_gen_2016',SUP='toyota_supra_turbo_a80_1993',N54='bmw_335i_e92_2007',FD='mazda_rx_7_fd3s_1993',AE='toyota_sprinter_trueno_corolla_levin_ae86_1983';
const hosts=[...D.cars.filter(c=>c.engine_layout!=='Electric').map(c=>[c.id,null]),...D.engines.filter(e=>e.layout!=='Electric'&&e.aspiration!=='Electric').map(e=>[AE,e.id])];
let n=0;const ok=(name,fn)=>{fn();n++;console.log('PASS',name)},add=(c,...p)=>M.swap(c,p.map(M.id));
const FUEL=['ID2600-XDS Injectors','Dual Race Fuel Pumps','Terminator X Max ECU'];
if(part===0){
 ok('shared rotary parts fit rotary cars and swaps only, one per slot',()=>{
  const parts=D.parts.filter(p=>['rotary_housing','rotary_shaft'].includes(p.subcategory));
  assert.equal(parts.length,5);assert(parts.every(p=>!p.bench));
  assert.equal(new Set(D.parts.map(p=>p.id)).size,D.parts.length);
  for(const [car,engine] of hosts)for(const p of parts)
   assert.equal(M.fits({car,engine,parts:[]},p.id),!!E.profile(car,engine).rot,car+engine+p.id);
  const c=add(M.start(FD,null,'factory'),'Dowel Pin Kit','Balanced Shaft and Race Bearings');
  assert.deepEqual(add(c,'Race Studded Housings').parts,['rotary_balanced_shaft','rotary_race_housings']);
 });
 ok('combo range, required fuel and factory turbo rotary rebuild',()=>{
  assert(L.COMBOS.every(s=>s.size>=.03&&s.size<=.06));
  const c=M.start(FD,null,'factory'),s=M.combosOf(c)[0],d=M.complete(c,s).config;
  assert.equal(s.key,'rotary_factory');assert(M.combosOf(d)[0].done);
  for(const id of d.parts)assert(!M.combosOf({...d,parts:d.parts.filter(p=>p!==id)})[0].done);
  const v=M.start('ford_mustang_gt_s550_2018',null,'screw'),q=M.complete(v,M.combosOf(v)[0]).config;
  assert(M.combosOf(q)[0].done);assert(!M.combosOf(add(q,'E50 Ethanol Blend'))[0].done);
 });
 ok('every stock car and swap keeps its factory power, untouched by any limit',()=>{
  for(const [car,engine] of hosts){const x=M.solve({car,engine,parts:[],boost:null}),p=E.profile(car,engine);
   assert.equal(x.action,'none',car+engine);if(!engine)assert.equal(x.slip,null,car);assert(Math.abs(x.o.peakHp/p.hp-1)<.006,car+engine+x.hp)}
 });
 ok('automatics and dual-clutch cars can upgrade their clutch limit',()=>{
  for(const t of ['auto','dct'])for(const car of D.cars.filter(c=>c.trans_type===t))assert(M.options({car:car.id,engine:null,parts:[]},'clutch').length,car.id);
 });
 ok('strength and clutch parts add nothing until they are the limit',()=>{
  const c=M.start(CAM,null,'turbo'),x=M.solve(c).score;for(const p of ['Forged Rods','Forged Crankshaft','Closed-Deck Block','Race Multi-Disc Clutch'])assert(Math.abs(M.solve(add(c,p)).score-x)<1,p);
 });
 ok('a stronger rod, block, crank or seal never lowers protected power',()=>{
  for(const [car,sub] of [[CAM,'connecting_rods'],[SUP,'connecting_rods'],[CAM,'block_upgrade'],[SUP,'crankshaft'],[CAM,'crankshaft'],[FD,'apex_seals']]){
   const c=add(M.start(car,null,'turbo'),...FUEL);let prev=M.solve(c).score;
   for(const p of D.parts.filter(p=>p.subcategory===sub&&!/Stroker/.test(p.name)&&M.fits(c,p.id)).sort((a,b)=>a.tier-b.tier)){const s=M.solve(M.swap(c,[p.id])).score;assert(s>=prev*.99,car+p.name+prev+' '+s);prev=s}
  }
 });
 ok('engines have different first weak parts',()=>{
  const first=(car,engine)=>M.solve(add(M.start(car,engine,'turbo'),...FUEL)).limit.k; // what sets boost, once revs are held
  assert.deepEqual([first(SUP),first(N54),first(FD),first('nissan_skyline_gt_r_r34_1999')],['piston','rod','rotor','crank']);
 });
 ok('clutch caps torque in both modes; gearbox and axles only in Protected',()=>{
  const c=add(M.start(CAM,null,'turbo'),...FUEL,'Billet Rods','Billet Pistons','Sleeved Block','Billet Crankshaft');
  assert.equal(M.solve(c,new Set(),'override').slip.k,'clutch');const d=add(c,'Race Multi-Disc Clutch');
  assert(M.solve(d).slip.k!=='clutch');assert.equal(M.solve(d,new Set(),'override').slip,null);
 });
 ok('protection delays nitrous before it gives up power elsewhere',()=>{const x=M.solve(add(M.start(CAM,null,'nitrous'),...FUEL));assert.equal(x.action,'nitrous');assert(x.nos>3000)});
 ok('blowers protect with the bypass, never by lowering the pulley',()=>{const x=M.solve(add(M.start(CAM,null,'screw'),...FUEL));assert.equal(x.action,'bypass')});
 ok('a bigger wastegate never hurts and can help',()=>{const c=add(M.start(CAM,null,'turbo'),...FUEL,'Race Multi-Disc Clutch');let p=M.solve(c).score,s=p;for(const w of ['MV-S 38 mm Wastegate','MV-R 44 mm Wastegate','50mm External Wastegate','60mm External Wastegate']){const v=M.solve(add(c,w)).score;assert(v>=p-1);p=v}});
 ok('each radiator tier keeps more power hot',()=>{const c=add(M.start(CAM,null,'turbo'),...FUEL),k=r=>{const d=r?add(c,r):c;return M.heat(d,M.solve(d,M.all)).kept};const v=[null,'Aluminum Radiator','Race Radiator','Dual Radiator Kit'].map(k);v.slice(1).forEach((x,i)=>assert(x>v[i]))});
 ok('more overload always means more wear; none without overload',()=>{const c=add(M.start(SUP,null,'turbo'),...FUEL),w=boost=>M.wear({...c,boost}).points;assert(w(25)>w(18));assert.equal(w(11),1)});

 ok('stock cars get no bonus; a set needs two fitted parts and a combo three',()=>{
  for(const [car,engine] of hosts){const c={car,engine,parts:[]};assert.deepEqual(M.setsOf(c),{});assert(M.combosOf(c).every(s=>!s.done),car+engine);
   const d=M.start(car,engine,'na')||c;for(const s of Object.values(M.setsOf(d)))if(s.done)assert(s.have>=2,car+s.key);for(const s of M.combosOf(d))if(s.done)assert(s.have>=3,car+s.key)}
 });
 ok('every engine finds a combo for each induction, and recipes reach the right platforms',()=>{
  for(const [car,engine] of hosts)for(const kind of Object.keys(L.KINDS)){const c=M.start(car,engine,kind);if(c)assert(M.combosOf(c).length,M.code(c)+kind)}
  const key=(car,kind)=>M.combosOf(M.start(car,null,kind))[0].key;
  assert.equal(key('ford_mustang_gt_s550_2018','screw'),'coyote_blower');assert.equal(key('chevrolet_corvette_z06_c6_2006','na'),'ls_na');assert.equal(key(N54,'turbo'),'bmw_i6');
  assert.equal(key('chevrolet_chevelle_ss_454_ls6_1970','na'),'old_na');assert.equal(key('audi_r8_v10_type_42_2010','screw'),'any_blower');
  for(const s of L.COMBOS)if(!s.key.startsWith('any_'))assert(hosts.some(([car,engine])=>L.platform(M.code({car,engine})).includes(s)),s.key+' matches nothing');
 });
 ok('a finished combo gives a small bonus, 1 to 7% of power, only when every part is on',()=>{
  for(const [car,kind] of [['ford_mustang_gt_s550_2018','screw'],['chevrolet_corvette_z06_c6_2006','na'],[N54,'turbo'],[SUP,'turbo'],[FD,'turbo'],[CAM,'nitrous'],['subaru_wrx_sti_gd_2004','turbo'],['honda_s2000_ap1_2000','na'],['nissan_gt_r_r35_2009','na']]){
   const end=M.path(M.start(car,null,kind)).config,s=M.combosOf(end)[0],d=s.done?end:M.complete(end,s).config,g=M.comboGain(d),x=M.solve(d);
   assert(M.combosOf(d)[0].done);assert(g.gain/x.score>.01&&g.gain/x.score<.07,car+g.gain/x.score);
   const part=s.slots.flatMap(sl=>sl[1]).find(q=>q!=='single_turbo'&&d.parts.some(p=>M.byId[p].subcategory===q)),e={...d,parts:d.parts.filter(p=>M.byId[p].subcategory!==part)};assert(!M.combosOf(e).find(q=>q.key===s.key)?.done,car+part)}
 });
 ok('a finished bottom end lets the engine be turned up further',()=>{
  for(const car of [SUP,N54,FD,'subaru_wrx_sti_gd_2004']){const c=M.path(M.start(car,null,'turbo')).config,s=M.setsOf(c)[car===FD?'rotary':'bottom'],n=M.headroom(c,s);assert(n.extra>.03*M.solve(c).score,car+n.extra)}
 });
 ok('a set bonus still needs its support: a strong bottom end adds nothing while fuel is the limit',()=>{
  const c=add(M.start(CAM,null,'turbo'),'Billet Rods','Billet Pistons','Sleeved Block','Billet Crankshaft');assert(M.setsOf(c).bottom.done);
  assert(Math.abs(M.solve(c).score-M.solve({...c,sets:false}).score)<1);
 });
 ok('rotary: seals, then housings, then shaft; the RX-8 engine is weakest; four rotors hold more than two',()=>{
  const c=add(M.start(FD,null,'turbo'),...FUEL),lim=d=>M.solve(d).limit?.k;
  assert.equal(lim(c),'rotor');assert.equal(lim(add(c,'Race Apex Seals')),'housing');assert.equal(lim({...add(c,'Race Apex Seals','Billet Rotor Housings','7675 Billet Turbo'),boost:42}),'shaft');
  const seal=(car,engine)=>{const d={...add({car,engine,parts:[],boost:null},...FUEL)},x=M.solve(d,M.all);return Math.max(...x.rows.map(r=>r.tq/M.loads(d,x.g,{...r,n:1000,knock:0}).rotor.use))};
  const a=seal(FD,null),b=seal('mazda_rx_8_se3p_2004',null),q=seal(AE,'eng_26b');assert(b<.75*a,a+' '+b);assert(Math.abs(q/a-2)<.05,q/a+'');
 });
}
let steps=0,builds=0,small=0;const t=Date.now(),kinds=Object.keys(L.KINDS),weak={},sets={};
ok(`sweep ${part+1}/${of}: every upgrade path is finite, always gains, ends, and stays within limits`,()=>{
 hosts.forEach(([car,engine],i)=>{if(i%of!==part)return;
  for(const kind of [kinds[i%kinds.length],i%2?'turbo':'centrifugal']){
   const c=M.start(car,engine,kind);if(!c)continue;builds++;const q=M.path(c),tag=M.code(c)+' '+kind;
   for(const s of q.steps){steps++;if(s.gain<.03*s.to)small++;assert(s.gain>=1&&Number.isFinite(s.to),tag);for(const w of s.label.split(' + '))weak[w]=(weak[w]||0)+1}
   for(const s of [...Object.values(M.setsOf(q.config)),...M.combosOf(q.config).map(s=>({...s,key:'combo'}))])if(!s.done){const n=s.combo?M.complete(q.config,s):M.headroom(q.config,s);if(!n)continue;const r=sets[s.key]??=[0,0,0,9,-9],v=(s.combo?n.gain:n.total)/q.end.now.score;r[0]++;if(v>.01)r[1]++;if(v<-.01){r[2]++;console.log('  set lowers',tag,s.key,(v*100).toFixed(1)+'%',n.parts.map(p=>p.name).join(' + '))}assert(v>-.02,tag+' '+s.key);r[3]=Math.min(r[3],v);r[4]=Math.max(r[4],v)}
   assert(q.steps.length<14,tag+' too long');const x=q.end.now;
   assert(x.w.use<=1.0001||x.load<=10.5,tag+' '+x.w.use+x.action);assert(x.rows.every(r=>Number.isFinite(r.hp)),tag);
   assert(x.score<=q.end.free.score*1.005+1,tag);if(q.end.gap.gain>.08*x.score)console.log('  note',tag,'still held',q.end.gap.gain.toFixed(0),q.end.label);
  }})});
console.log(`${n} checks passed. ${builds} builds, ${steps} upgrade steps, ${small} under 3%. ${((Date.now()-t)/1000).toFixed(0)} s`,JSON.stringify(weak));for(const k in sets)console.log('set',k,'offered',sets[k][0],'over 1%',sets[k][1],'lowers',sets[k][2],'range',sets[k].slice(3).map(v=>(v*100).toFixed(1)+'%').join(' to '));
