/* Checks for the Branch 07 dyno lab. No packages needed.
   node check.cjs             bundle, page flows in a small DOM, model parity
   node check.cjs --browser   the same, plus real rendering in Edge or Chrome (set BROWSER_PATH to choose one) */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {execFileSync,spawnSync,spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const here=__dirname,root=path.join(here,'..','..'),T=require('../../core/tuning.js'),{M,R}=require('../08-racing/load.cjs');
const bundle=path.join(here,'CINDER-07-tuning.html'),text=f=>fs.readFileSync(path.join(here,f),'utf8');
const T3='ecu_plug_in_standalone_ecu',T4='ecu_full_standalone_ecu',T5='ecu_pro_mod_multi_map_ecu';
const CAMARO='chevrolet_camaro_ss_6th_gen_2016',SUPRA='toyota_supra_turbo_a80_1993',BMW='bmw_335i_e92_2007',RX7='mazda_rx_7_fd3s_1993';
const tests=[],test=(name,fn)=>tests.push([name,fn]);

// ---------- bundle ----------
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cinder07-'));
process.on('exit',()=>{try{fs.rmSync(temp,{recursive:true,force:true})}catch{}});
function python(){
 const own=process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Programs/Python/Python312/python.exe');
 return [process.env.PYTHON,own,'python3','python'].find(p=>p&&spawnSync(p,['-c','print(1)'],{encoding:'utf8'}).stdout?.trim()==='1')||assert.fail('Python 3 not found');
}
const html=fs.readFileSync(bundle,'utf8').replaceAll('\r\n','\n'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
test('build.py makes the committed page without the UTF-8 workaround',()=>{
 const out=path.join(temp,'lab.html');
 execFileSync(python(),[path.join(here,'build.py'),out],{cwd:temp,env:{...process.env,PYTHONUTF8:'0',PYTHONIOENCODING:'ascii'}});
 assert.equal(fs.readFileSync(out,'utf8'),html,'CINDER-07-tuning.html is stale: run build.py');
 assert(!html.includes('\uFFFD')&&html.includes('Dyno Session · Unlimited pulls, tuning &amp; owned swaps · Diagnostic only'));
});
test('the page is offline, complete and parses',()=>{
 assert.deepEqual(html.match(/https?:\/\/[^\s"']*/gi),null);
 assert(!/<(script|link|img|iframe)[^>]+(src|href)=/i.test(html));
 assert.deepEqual(html.match(/__[A-Z]{3,}__/g),null);
 assert.equal(scripts.length,9);
 for(const s of scripts)new vm.Script(s);
 const D=vm.runInNewContext(scripts[0]+';DATA'),raw=f=>JSON.parse(fs.readFileSync(path.join(root,'game/data',f),'utf8'));
 const plain=x=>JSON.parse(JSON.stringify(x));
 assert.deepEqual(plain(D.parts),raw('parts_database.json').parts);assert.deepEqual(plain(D.cars),raw('car_database.json').cars);assert.deepEqual(plain(D.engines),raw('engine_swaps.json').engines);
 assert.deepEqual(plain(D.engine_groups),raw('parts_database.json').engine_groups);assert.deepEqual(plain(D.engine_specs),raw('engine_specs.json'));assert.deepEqual(plain(D.factory_boost),raw('factory_boost.json'));
});
test('ids are unique, touch targets are 44px and names never become HTML',()=>{
 const shell=text('shell.in'),app=text('app.js'),ids=[...shell.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of app.matchAll(/\$\('([A-Za-z]+)'\)/g))assert(ids.includes(id[1]),'missing #'+id[1]);
 assert.match(shell,/select,input,button,\.btn\{[^}]*min-height:44px/);assert.match(shell,/summary\{min-height:44px/);assert.match(shell,/input\[type=range\]\{height:44px/);
 assert.doesNotMatch(app,/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/);
 assert.doesNotMatch(app,/localStorage|sessionStorage|fetch\(|XMLHttpRequest|CinderDurability|\.wear\(/);
});

// ---------- a small DOM, enough for this page ----------
class Node{
 constructor(tag){Object.assign(this,{tagName:tag.toUpperCase(),kids:[],parent:null,attrs:{},dataset:{},style:{},className:'',id:'',hidden:false,disabled:false,open:false})}
 get children(){return this.kids.filter(k=>k instanceof Node)}
 append(...list){for(const k of list){if(k instanceof Node){k.remove();k.parent=this}this.kids.push(k instanceof Node?k:String(k))}}
 replaceChildren(...list){for(const k of this.children)k.parent=null;this.kids=[];this.append(...list)}
 remove(){if(this.parent){this.parent.kids=this.parent.kids.filter(k=>k!==this);this.parent=null}}
 get textContent(){return this.kids.map(k=>k instanceof Node?k.textContent:k).join('')}
 set textContent(v){this.replaceChildren(...(v===''?[]:[String(v)]))}
 set innerHTML(v){throw Error('innerHTML used')}
 get options(){return this.all().filter(n=>n.tagName==='OPTION')}
 all(){return this.children.flatMap(k=>[k,...k.all()])}
 get value(){return this.tagName==='SELECT'?this.options.find(o=>o===this.picked)?.value??this.options[0]?.value??'':this._v??''}
 set value(v){if(this.tagName==='SELECT')this.picked=this.options.find(o=>o.value===String(v))||{};else this._v=String(v)}
 setAttribute(k,v){this.attrs[k]=v}
 getContext(){return new Proxy({},{get:(t,k)=>t[k]??(()=>({})),set:(t,k,v)=>{t[k]=v;return true}})}
 getBoundingClientRect(){return {left:0,top:0,width:340,height:240}}
 focus(){} setPointerCapture(){}
 click(){if(!this.disabled&&this.onclick)this.onclick()}
}
function parse(markup){
 const body=new Node('body'),stack=[body],src=markup.replace(/[\s\S]*?<body>/,'').replace(/<!--[\s\S]*?-->/g,'').replace('__SCRIPTS__','').replace(/<\/body>[\s\S]*/,'');
 for(const m of src.matchAll(/<(\/?)([a-z0-9]+)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)){
  const at=stack.at(-1),plain=s=>s.replaceAll('&amp;','&');
  if(m[4]){if(m[4].trim())at.append(plain(m[4]));continue}
  if(m[1]){assert.equal(at.tagName,m[2].toUpperCase(),'unbalanced '+m[0]);stack.pop();continue}
  const n=new Node(m[2]);
  for(const a of m[3].matchAll(/([a-z-]+)(?:="([^"]*)")?/gi)){if(a[1]==='id')n.id=a[2];else if(a[1]==='class')n.className=a[2];else if(['hidden','open','disabled'].includes(a[1]))n[a[1]]=true;else if(a[1]==='value')n.value=a[2];else n.setAttribute(a[1],a[2]??'')}
  at.append(n);if(!['input','br','meta'].includes(m[2]))stack.push(n);
 }
 assert.equal(stack.length,1);return body;
}
function open(hash=''){
 const body=parse(text('shell.in')),clock={now:0,frames:[],timers:new Map(),id:0},files=[],listeners={};
 const document={body,createElement:t=>new Node(t),getElementById:id=>body.all().find(n=>n.id===id)||null};
 const g={document,location:{hash},console,devicePixelRatio:1,innerWidth:390,addEventListener:(k,f)=>{listeners[k]=f},performance:{now:()=>clock.now},
  requestAnimationFrame:f=>{clock.frames.push([++clock.id,f]);return clock.id},cancelAnimationFrame:id=>{clock.frames=clock.frames.filter(f=>f[0]!==id)},
  setTimeout:f=>{clock.timers.set(++clock.id,f);return clock.id},clearTimeout:id=>clock.timers.delete(id),
  Blob:class{constructor(p,o){this.text=p.join('');this.type=o.type}},URL:{createObjectURL:b=>{files.push(b);return 'blob:x'},revokeObjectURL(){}}};
 g.window=g;vm.createContext(g);for(const s of scripts)vm.runInContext(s,g);
 const $=id=>document.getElementById(id)||assert.fail('no #'+id);
 const page={$,g,clock,listeners,
  set(node,v){node=typeof node==='string'?$(node):node;assert(!node.disabled,'disabled control '+(node.id||node.attrs['aria-label']));node.value=v;if(node.tagName==='SELECT')assert(node.picked.tagName&&!node.picked.disabled,(node.id||node.attrs['aria-label'])+' does not offer '+v);(node.onchange||assert.fail('no change handler'))();page.clean()},
  drag(node,v){node.value=v;node.oninput()},
  named:label=>body.all().find(n=>n.attrs['aria-label']===label)||assert.fail('no control '+label),
  click(id){const n=typeof id==='string'?$(id):id;assert(!n.disabled,'disabled '+n.id);n.click();page.clean()},
  frame(ms){clock.now+=ms;const f=clock.frames;clock.frames=[];for(const [,fn] of f)fn(clock.now)},
  timers(){const t=[...clock.timers.values()];clock.timers.clear();for(const f of t)f()},
  save(id){files.length=0;$(id).click();assert.equal(files.length,1);return files[0].text},
  csv(){const [head,...rows]=page.save('csv').split('\r\n').map(l=>l.split(','));return {head,rows:rows.map(r=>Object.fromEntries(head.map((h,i)=>[h,h==='guards'?r[i]:Number(r[i])])))}},
  build:()=>JSON.parse(decodeURIComponent($('race').href.split('#build=')[1])),
  /** The same link opened by the real race modules, with the launch and shift the page shows. */
  race(){const [,l,s]=/enter ([\d,]+) and ([\d,]+) rpm/.exec($('sendNote').textContent);return R.run(page.build(),{launch:+l.replace(',',''),shiftAt:+s.replace(',','')})},
  et:()=>$('strip').children[1].children[1].textContent,peak:()=>$('peaks').children[0].children[1].textContent,
  channel:k=>$('controls').all().concat($('groupTrans').all()).find(n=>n.dataset.channel===k)||assert.fail('no channel '+k),
  clean(){const t=body.textContent;assert.doesNotMatch(t,/NaN|undefined|Infinity|\[object/,/.{0,60}(NaN|undefined|Infinity|\[object).{0,20}/.exec(t)?.[0]);const ids=body.all().map(n=>n.id).filter(Boolean);assert.equal(new Set(ids).size,ids.length,'duplicate id')}};
 page.clean();return page;
}
const link=o=>'#build='+encodeURIComponent(JSON.stringify(o));
/** Dyno, strip and hand-off must all come from one engine. */
function parity(p,what){
 const v=p.race();
 assert.equal(p.et(),v.et==null?'DNF':v.et.toFixed(3),what+': strip time');
 const peak=Math.max(...p.csv().rows.map(r=>r.crank_hp));
 assert(Math.abs(peak-v.chassis.x.crankHp)<=.051,what+': dyno '+peak+' race '+v.chassis.x.crankHp);
 assert.match(p.$('parity').textContent,/^✓ Same engine/);
 return v;
}

// ---------- page flows ----------
test('opens on a tuned car with peaks, scanner, coach, gearing and parity',()=>{
 const p=open();
 assert.equal(p.$('car').value,SUPRA);assert(Number(p.peak())>300);
 assert.match(p.$('limiter').textContent,/Binding limiter\[(FUEL|KNOCK|BOOST|FLOW|DRIVE|HEAT|MECH|NOS)\]/);
 assert(p.$('scan').children.length===14&&p.$('gearRows').children.length>=3);
 assert.equal(p.$('ecuList').all().filter(n=>n.dataset.channel).length,Object.keys(T.ECU_CHANNELS).length);
 parity(p,'first load');
 const cars=p.$('car').options.map(o=>o.value);
 assert.equal(cars.length,M.D.cars.filter(c=>c.engine_layout!=='Electric').length);assert.equal(new Set(cars).size,cars.length);
});
test('all four showcase cars, factory and ready, agree with the race model',()=>{
 const p=open();
 for(const car of [CAMARO,SUPRA,BMW,RX7]){
  p.set('car',car);
  for(const start of ['factory','ready']){p.set('start',start);const v=parity(p,car+' '+start);console.log('   ',car,start,p.peak()+' hp',v.et.toFixed(3)+' s',/\[\w+\]|CLEAR/.exec(p.$('limiter').textContent)[0])}
 }
 p.set('start','factory');p.set('car',CAMARO);assert.equal(p.et(),R.run(M.start(CAMARO,null,'factory')).et.toFixed(3));
});
for(const half of [0,1])test('every combustion car loads as factory, half '+(half+1),()=>{
 const p=open();p.set('start','factory');
 for(const o of p.$('car').options.filter((_,i)=>i%2===half)){p.set('car',o.value);assert(p.$('message').hidden,o.value+': '+p.$('message').textContent);assert(Number(p.peak().replace(',',''))>20,o.value)}
});
test('locked channels stay visible with a badge and the exact reason',()=>{
 const p=open();p.set('start','factory');p.set('car',CAMARO);
 const caps=T.capabilities(M.D,{car:CAMARO,engine:null,parts:[]}).channels;
 for(const k of Object.keys(T.ECU_CHANNELS).filter(k=>k!=='dataLogging')){
  const box=p.channel(k),ch=caps[k];assert.equal(ch.unlocked,false,k);assert(box.textContent.includes(ch.reason),k);
  if(ch.ecuLocked)assert.match(box.textContent,/🔒 ECU T[1-5]/,k);if(ch.hardwareLocked)assert.match(box.textContent,/⚠ HW/,k);
  for(const n of box.all().filter(n=>['INPUT','SELECT','BUTTON'].includes(n.tagName)))assert(n.disabled,k+' is editable');
 }
 assert.equal(caps.dataLogging.unlocked,false);assert(p.$('ecuList').textContent.includes(caps.dataLogging.reason));
});
test('an ECU swap from tier 5 to stock follows migrateTuneOnSwap and says so',()=>{
 const p=open();p.set('swap-ecu',T5);p.set(p.named('Ignition timing (°)'),3);p.set(p.named('Boost target (psi)'),12);p.set(p.named('ECU protection'),'off');p.click(p.named('Anti-lag'));
 assert.equal(p.build().mode,'override');assert.equal(p.build().tune.antiLag,true);assert.equal(p.build().tune.timing,3);
 const old=p.build(),saved={...old.tune,boost:12},next=old.parts.filter(id=>id!==T5);
 const mig=T.migrateTuneOnSwap(M.D,{...old},{...old,parts:next},saved);
 p.set('swap-ecu','');
 const now=p.build(),said=p.$('notice').textContent;
 assert.deepEqual(now.parts,next);assert.equal(now.mode,'protected');assert.deepEqual(now.tune,{});assert.equal(now.boost,mig.tune.boost);
 for(const r of mig.reverted.filter(r=>r.tuned))assert(said.includes('Back to stock: '+T.ECU_CHANNELS[r.channel].label)&&said.includes(r.reason),r.channel);
 assert.match(said,/Now locked: /);assert(p.named('Ignition timing (°)').disabled&&p.named('ECU protection').disabled);
 assert.equal(p.$('ecuPill').textContent,'ECU T0');parity(p,'stock ECU');
 p.set('swap-ecu',T3);assert.match(p.$('notice').textContent,/Newly unlocked: .*Fuel table/);
 assert.equal(p.build().tune.timing,0,'a locked value must not wake up');
});
test('mixture, timing and boost by gear move the dyno and strip together',()=>{
 const p=open();p.set('swap-ecu',T5);p.set(p.named('Boost target (psi)'),9);
 const seen=new Set([p.et()]);
 for(const [label,v] of [['Ignition timing (°)',-6],['Mixture (0.01 λ from best)',-8],['Guided curve shape','top_end'],['Guided curve shape','launch_safe']]){
  p.set(p.named(label),v);const r=parity(p,label);assert(!seen.has(p.et())||label.startsWith('Guided'),label+' changed nothing');seen.add(p.et());
  assert.equal(p.build().tune.map,'manual');assert.equal(r.chassis.x.g.tune.map,'manual');
 }
 const t=p.build().tune;assert.deepEqual([t.lambda,t.fuelMap],[0,T.guidedToBands(-8,'launch_safe')]);assert.deepEqual([t.timing,t.sparkMap],[0,T.guidedToBands(-6,'launch_safe')]);
 // Dyno rows against CinderEngine directly.
 const x=p.race().chassis.x,o=M.E.sweep(x.g,{rpm:x.rpm,load:x.load}),csv=p.csv();
 assert.equal(p.save('csv'),T.exportCsv(o));assert.equal(csv.rows.length,o.rows.length);
 // Boost by gear reaches the dyno in the pull gear and every gear of the strip.
 const before=p.et(),hp=p.peak();p.set(p.named('Boost by gear (% of target), Gear 1 %'),40);
 assert.equal(p.peak(),hp);assert.notEqual(p.et(),before);assert.equal(p.et(),p.race().et.toFixed(3));
 p.set(p.named('Boost by gear (% of target), Gear 3 %'),40);assert.notEqual(p.peak(),hp);assert.equal(p.et(),p.race().et.toFixed(3));assert.match(p.$('parity').textContent,/gear 3 at 40% boost/);
});
test('the 4-band table and guided sliders are one curve, and the columns are the engine’s',()=>{
 const p=open();p.set(p.named('Ignition timing (°)'),4);p.click('modeTable');
 assert(p.channel('timing').hidden&&!p.channel('fuelMap').hidden);
 const heads=p.named('Timing table (°), 33% '+Math.round(T.capabilities(M.D,p.build()).hardware.factoryRedline/3).toLocaleString('en-US')+' rpm');
 assert.equal(heads.value,'4');p.set(heads,1.5);assert.deepEqual(p.build().tune.sparkMap,[4,1.5,4,4]);parity(p,'table edit');
 p.click(p.named('Timing table (°) up, 100%'));assert.deepEqual(p.build().tune.sparkMap,[4,1.5,4,4.5]);
 p.click('modeGuided');assert.equal(p.named('Guided curve shape').value,'custom');
 p.set(p.named('Guided curve shape'),'flat');assert.deepEqual(p.build().tune.sparkMap,[0,0,0,0]);
});
test('dragging waits for a pause, then applies once',()=>{
 const p=open(),was=p.build().tune.boost??p.build().boost;p.drag(p.named('Boost target (psi) slider'),10);p.drag(p.named('Boost target (psi) slider'),9);
 assert.equal(p.build().boost,was);assert.equal(p.clock.timers.size,1);p.timers();assert.equal(p.build().boost,9);
});
test('pin, cursor and every chart channel',()=>{
 const p=open();p.click('pin');const hp=p.csv().rows.reduce((m,r)=>Math.max(m,r.crank_hp),0),et=Number(p.et());p.set(p.named('Boost target (psi)'),8);
 const now=p.csv().rows.reduce((m,r)=>Math.max(m,r.crank_hp),0),delta=p.$('peaks').children[0].children[3].textContent;
 assert(Math.abs(Number(/Δ ([+-]?[\d.]+) hp/.exec(delta)[1])-(now-hp))<.11,delta);
 assert(Math.abs(Number(/Δ ([+-]?[\d.]+) s/.exec(p.$('strip').children[1].textContent)[1])-(Number(p.et())-et))<.0011);
 for(const ch of p.$('channel').options){p.set('channel',ch.value);assert(p.$('legend').textContent.includes('Pinned run'))}
 p.$('cursor').value=4000;p.$('cursor').oninput();
 const row=p.csv().rows.find(r=>r.rpm===4000);assert.equal(p.$('scan').children[0].textContent,'RPM4,000');assert.equal(p.$('scan').children[1].textContent,'Crank HP'+row.crank_hp.toFixed(1));
 p.$('chart').onpointerdown({pointerId:1,clientX:44});assert.equal(p.$('cursorText').textContent,'1,000 rpm');
 p.click('pin');assert.equal(p.$('peaks').children[0].children[3].textContent,'');
});
test('timed pull: replay, abort, and ramp against sweep',()=>{
 const p=open(),steady=p.save('csv');p.click('pull');p.frame(16);p.frame(1500);
 assert.match(p.$('pullStatus').textContent,/^Pulling/);assert(p.$('csv').disabled);p.click('pull');assert.match(p.$('pullStatus').textContent,/aborted/);assert.equal(p.save('csv'),steady);
 p.click('pull');p.frame(16);p.frame(60000);assert.match(p.$('pullStatus').textContent,/^Timed pull/);
 const x=p.race().chassis.x;assert.equal(p.save('csv'),T.exportCsv(M.E.ramp(x.g,{end:x.rpm,load:x.load})));
 assert(p.csv().rows.find(r=>r.rpm>3000).boost_psi<=p.g.CinderTuning.exportCsv(x.o).split('\r\n').slice(1).map(l=>l.split(',').map(Number)).find(r=>r[0]>3000)[3],'a turbo cannot spool faster than settled boost');
 p.click('modeSteady');assert.equal(p.save('csv'),steady);
 // With no turbo to spool, a ramp row equals the steady point at that rpm.
 const {g}=R.setup(M.start(CAMARO,null,'factory')).x;for(const r of M.E.ramp(g).rows)assert(Math.abs(r.hp-M.E.point(g,r.n).hp)<1e-9);
});
test('CSV header and JSON log',()=>{
 const p=open(),{head,rows}=p.csv();
 assert.equal(head.join(),'rpm,crank_hp,crank_tq_lbft,boost_psi,lambda_req,lambda_deliv,iat_c,timing_adv_deg,knock_deg,retard_deg,inj_duty_pct,pump_duty_pct,exhaust_psi,guards');
 for(const r of rows)assert(Math.abs(r.crank_hp-r.crank_tq_lbft*r.rpm/5252)<.2);
 const log=JSON.parse(p.save('json'));assert.equal(log.schema,'cinder.tune-log/1');assert.equal(log.rows.length,rows.length);assert(!Number.isNaN(Date.parse(log.timestamp)));
 const g=M.E.build(log.config.car,log.config.parts,log.config.engine,log.engineTune);assert.equal(g.tune.boost,log.engineTune.boost);
 assert.deepEqual(Object.keys(log.config).sort(),['car','engine','parts']);
});
test('gearing preview, live validation and trade-off',()=>{
 const p=open();p.set('start','factory');p.set('car',CAMARO);assert(p.named('Gear 1 ratio').disabled&&p.named('Final drive (:1)').disabled);
 p.set('swap-transmission','drivetrain_drag_gear_set_wide_first');p.set('swap-final_drive','drivetrain_final_drive_4_10');p.set('swap-ecu',T4);
 const et=p.et(),ch=R.setup(p.build()),a=T.analyzeGearing({gears:ch.gears,final:ch.final,redline:ch.x.rpm,shiftRpm:p.race().shiftAt,tireRadiusM:ch.radius});
 a.shifts.forEach((s,i)=>assert(p.$('gearRows').children[i].textContent.startsWith(s.from+'→'+s.to+s.shiftMph.toFixed(1)+Math.round(s.nextRpm).toLocaleString('en-US'))));
 p.set(p.named('Final drive (:1)'),5.2);assert.equal(p.build().tune.finalDrive,5.2);assert.notEqual(p.et(),et);assert.match(p.$('gearSummary').textContent,/default gearing: [+-][\d.]+ s, [+-]?\d shifts/);parity(p,'final drive');
 const good=p.et(),second=p.named('Gear 2 ratio');p.set(second,4.9);assert.equal(second.attrs['aria-invalid'],'true');assert.match(p.channel('gearRatios').textContent,/Not applied\. Gear 2 .* must be lower than gear 1/);assert.equal(p.et(),good);
 p.set(second,2.3);assert.equal(p.build().tune.gearRatios[1],2.3);parity(p,'gear ratios');
 p.set(p.named('Shift rpm'),5000);assert.equal(p.race().shiftAt,5000);parity(p,'shift rpm');
 p.click(p.$('groupTrans').children.at(-1));assert.equal(p.et(),et);
});
test('nitrous window, rev limit and Override say where dyno and strip part ways',()=>{
 const p=open();p.set('start','factory');p.set('car',CAMARO);p.set('swap-ecu',T5);p.set('swap-nitrous_system','nitrous_wet_100_shot');assert.match(p.$('notice').textContent,/off until you arm it/);
 assert.equal(p.build().nos,20000);const off=Number(p.et());p.click(p.named('Nitrous'));parity(p,'nitrous on');assert(Number(p.et())<off);
 p.set(p.named('Nitrous off at (rpm)'),5000);assert.match(p.$('parity').textContent,/^⚠ .*nitrous-off rpm/);assert.equal(p.et(),p.race().et.toFixed(3));
 p.set(p.named('Rev limit (rpm)'),6000);assert.match(p.$('parity').textContent,/lowered rev limiter/);assert.equal(p.csv().rows.at(-1).rpm,6000);
 p.set(p.named('ECU protection'),'off');assert(!p.$('override').hidden);assert.match(p.$('override').textContent,/protection is OFF/);assert.match(p.channel('protect').textContent,/⚠ Override/);
});
test('coach: ranks the engine diagnosis and the strength and driveline checks',()=>{
 const p=open(),b=p.build(),x=p.race().chassis.x;
 assert(x.action!=='none');assert.match(p.$('limiter').textContent+p.$('triggers').textContent,/\[MECH\] ?.* would reach \d+% of safe load .*Protected mode set/);
 p.set(p.named('ECU protection'),'off');assert.equal(p.build().boost,b.boost);assert.match(p.$('limiter').textContent+p.$('triggers').textContent,/\[MECH\] ?.* runs at \d+% of safe load/);
 // Fuel short: small injectors on the same request.
 p.set('swap-injectors','');assert.match(p.$('limiter').textContent+p.$('triggers').textContent,/\[FUEL\]/);
 assert.deepEqual(p.build().tune.fuelMap,[0,0,0,0]);
});
test('build links round-trip, re-validate and explain what was reverted',()=>{
 const a=open();a.set('swap-ecu',T5);a.set(a.named('Ignition timing (°)'),2);a.click(a.named('Traction control'));a.set(a.named('Boost by gear (% of target), Gear 1 %'),60);a.set(a.named('Launch rpm'),3000);
 assert.equal(a.build().tune.tractionControl,100);assert.equal(a.$('race').href.split('#')[1],a.$('impact').href.split('#')[1]);
 assert.deepEqual(Object.keys(a.build()).sort(),['boost','car','engine','mode','parts','tune']);assert(a.$('race').href.length<2500);
 const b=open('#'+a.$('race').href.split('#')[1]);assert.deepEqual(b.build(),a.build());assert.equal(b.et(),a.et());assert.equal(b.peak(),a.peak());assert.match(b.$('notice').textContent,/Every setting in the link is active/);
 const locked=open(link({car:SUPRA,engine:null,parts:[],mode:'override',boost:30,tune:{timing:9,antiLag:true,cash:5}}));
 assert.match(locked.$('notice').textContent,/Ignition timing 9 → 0.*Stock ECU does not unlock/);assert.match(locked.$('notice').textContent,/ECU protection off → on/);assert.match(locked.$('notice').textContent,/unknown settings: cash/);
 assert.equal(locked.build().mode,'protected');parity(locked,'locked link');
 // A link from the parts bench has no tune.
 const old={...M.start(BMW,null,'turbo')};old.parts=M.swap(old,[T4]).parts;const c=open(link(old));assert.equal(c.build().tune.map,'competition');assert.equal(c.et(),R.run(old).et.toFixed(3));
 const swap=open(link({car:CAMARO,engine:'eng_kaze_i6_3_0l_tt',parts:[T4],mode:'protected'}));assert.equal(swap.build().engine,'eng_kaze_i6_3_0l_tt');parity(swap,'engine swap');
 for(const bad of ['#build=%7Bbad',link({car:'__proto__',parts:[],mode:'protected'}),link({car:SUPRA,engine:null,parts:['nope'],mode:'protected'}),link({car:SUPRA,engine:null,parts:[],mode:'protected',tune:[1]})]){const d=open(bad);assert(!d.$('message').hidden);assert.match(d.$('message').textContent,/Could not load the build link/);assert.equal(d.$('car').value,SUPRA)}
 const e=open(link({car:SUPRA,engine:null,parts:[T4],mode:'protected',tune:{timing:'x',fuelMap:[1],finalDrive:9,gearRatios:[1,2]}}));assert.match(e.$('notice').textContent,/Not a finite number/);
});
for(const seed of [7,71,712,7123,71234])test('random swaps keep the page, model and link in step, seed '+seed,()=>{
 const p=open();let s=seed;const pick=k=>{s=s*48271%2147483647;return s%k};
 for(let i=0;i<12;i++){
  if(!i){p.set('start',pick(2)?'ready':'factory');p.set('car',p.$('car').options[pick(104)].value)}
  const slots=p.$('swaps').children.map(l=>l.children.at(-1)),sel=slots[pick(slots.length)],o=sel.options.filter(o=>!o.disabled);p.set(sel,o[pick(o.length)].value);
  assert(p.$('message').hidden,p.$('message').textContent);assert.equal(p.et(),p.race().et?.toFixed(3)??'DNF');
  const again=open('#'+p.$('race').href.split('#')[1]);assert.equal(again.et(),p.et());assert.deepEqual(again.build(),p.build());
 }
});

// ---------- real browser ----------
async function browser(){
 const exe=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&fs.existsSync(p))||assert.fail('No Edge or Chrome. Set BROWSER_PATH');
 const child=spawn(exe,['--headless=new','--remote-debugging-port=0','--no-first-run','--disable-extensions','--user-data-dir='+path.join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
 try{
  const ws=await new Promise((ok,no)=>{let s='';child.stderr.on('data',d=>{s+=d;const m=/listening on (ws:\S+)/.exec(s);if(m)ok(m[1])});setTimeout(()=>no(Error('browser did not start')),20000).unref()});
  const socket=new WebSocket(ws);await new Promise(ok=>socket.onopen=ok);
  let id=0;const waiting=new Map(),errors=[],requests=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)waiting.get(m.id)(m);else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error'||m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(JSON.stringify(m.params));else if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url)};
  const send=(method,params={},sessionId)=>new Promise((ok,no)=>{waiting.set(++id,m=>m.error?no(Error(method+': '+m.error.message)):ok(m.result));socket.send(JSON.stringify({id,method,params,sessionId}))});
  for(const [width,height] of [[1280,900],[390,844],[320,720],[844,390]]){
   const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),S=(m,p)=>send(m,p,sessionId);
   for(const d of ['Runtime','Log','Network','Page'])await S(d+'.enable');
   await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1000});
   const run=async f=>{const r=await S('Runtime.evaluate',{expression:'('+f+')()',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value};
   await S('Page.navigate',{url:pathToFileURL(bundle).href});
   for(let i=0;i<100&&!await run("()=>document.querySelectorAll('#peaks b').length===4");i++)await new Promise(r=>setTimeout(r,100));
   const shot=async name=>{if(!process.env.SHOTS)return;const {cssContentSize:z}=await S('Page.getLayoutMetrics');const r=await S('Page.captureScreenshot',{captureBeyondViewport:true,clip:{x:0,y:0,width,height:z.height,scale:1}});fs.writeFileSync(path.join(process.env.SHOTS,name+'-'+width+'.png'),Buffer.from(r.data,'base64'))};
   await shot('load');
   const layout=()=>run(`()=>{document.querySelectorAll('details').forEach(d=>d.open=true);
     const small=[...document.querySelectorAll('select,input,button,summary,a')].filter(n=>n.getClientRects().length&&n.getBoundingClientRect().height<43.9).map(n=>n.id||n.outerHTML.slice(0,80));
     const wide=[...document.querySelectorAll('main *')].filter(n=>n.getClientRects().length&&(n.getBoundingClientRect().right>innerWidth+1||n.scrollWidth>n.clientWidth+1&&!['SELECT','INPUT','OPTION','OPTGROUP'].includes(n.tagName)&&getComputedStyle(n).display!=='inline')).map(n=>n.tagName+'#'+n.id+'.'+n.className+n.textContent.slice(0,30));
     return {scroll:document.documentElement.scrollWidth,inner:innerWidth,small,wide}}`);
   const check=async what=>{const r=await layout();assert(r.scroll<=r.inner,what+' overflows '+JSON.stringify(r));assert.deepEqual(r.small,[],what+' small targets');assert.deepEqual(r.wide,[],what+' wide elements')};
   await check(width+' load');
   await run(`async()=>{const $=id=>document.getElementById(id),set=(n,v)=>{n.value=v;n.dispatchEvent(new Event('change'))};
     set($('swap-ecu'),'${T5}');$('pin').click();$('modeTable').click();set(document.querySelector('[aria-label="ECU protection"]'),'off');$('modeTimed').click();$('pull').click();await new Promise(r=>setTimeout(r,500));
     if(!/^Pulling/.test($('pullStatus').textContent))throw Error('no pull: '+$('pullStatus').textContent);$('pull').click();
     for(const o of $('channel').options)set($('channel'),o.value);
     const px=$('chart').getContext('2d').getImageData(0,0,$('chart').width,$('chart').height).data;if(!px.some((v,i)=>i%4===3&&v))throw Error('blank chart')}`);
   await check(width+' table, pinned, override');await shot('table');
   if(width===1280){
    // Follow both links into the real pages next door.
    const [race,impact]=await run("()=>[document.getElementById('race').href,document.getElementById('impact').href]"),sent=JSON.parse(decodeURIComponent(race.split('#build=')[1]));
    for(const url of [race,impact]){
     await S('Page.navigate',{url});for(let i=0;i<100&&!await run("()=>document.readyState==='complete'&&!!document.getElementById('car')?.value");i++)await new Promise(r=>setTimeout(r,100));
     const got=await run("()=>({car:document.getElementById('car').value,warn:document.getElementById('importWarning')?.textContent||'',mode:document.getElementById('mode').value,text:document.getElementById('loaded')?.textContent||''})");
     if(url===race){assert.equal(got.car,sent.car);assert.equal(got.warn,'');assert.equal(got.mode,sent.mode);assert(got.text.includes(sent.parts.length+' parts'))}
     console.log('PASS link',url===race?'08-racing loads the build':'04-parts-impact opens',JSON.stringify(got));
    }
   }
   assert.deepEqual(errors,[]);assert(requests.every(u=>u.startsWith('file:')||u.startsWith('data:')||u==='about:blank'),requests.join());
   console.log('PASS browser',width+'x'+height,'no console errors, no overflow, 44px targets, no network');
   await send('Target.closeTarget',{targetId});
  }
  await send('Browser.close').catch(()=>{});
 }finally{if(child.exitCode===null){await new Promise(r=>{child.once('exit',r);setTimeout(r,3000).unref()});if(child.exitCode===null)child.kill()}}
}
/* The tests share nothing, so a plain run splits them over a few processes. --part i/n runs one share. */
async function part(i,n){
 for(const [k,[name,fn]] of tests.entries()){
  if(k%n!==i)continue;
  const t=performance.now();
  try{await fn();console.log('PASS',name,'('+Math.round(performance.now()-t)+' ms)')}
  catch(e){console.log('FAIL',name,'\n'+String(e.stack).slice(0,1500));process.exitCode=1}
 }
}
async function all(){
 const n=Math.max(1,Math.min(5,os.availableParallelism()-2)),real=process.argv.includes('--browser');
 const child=args=>new Promise(ok=>{let out='';const c=spawn(process.execPath,[__filename,...args]);c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);c.on('close',code=>{process.stdout.write(out);ok(code===0)})});
 const ok=await Promise.all([...Array.from({length:n},(_,i)=>child(['--part',i+'/'+n])),...(real?[child(['--only-browser'])]:[])]);
 if(!real)console.log('Browser check skipped. Add --browser to run it.');
 if(ok.every(Boolean))console.log('ALL PASS ·',tests.length,'tests'+(real?' and the browser check':''));else{console.log('FAILED');process.exitCode=1}
}
const at=process.argv.indexOf('--part');
(at>0?part(...process.argv[at+1].split('/').map(Number)):process.argv.includes('--only-browser')?browser():all()).catch(e=>{console.error(String(e.stack).slice(0,1500));process.exitCode=1});
