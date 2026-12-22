/* Checks for the Branch 08-03 suspension lab. No packages needed.
   node check.cjs             bundle, page flows in a small DOM, parity with core/suspension.js
   node check.cjs --browser   the same, plus real rendering in Edge or Chrome (set BROWSER_PATH to choose one) */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {execFileSync,spawnSync,spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const here=__dirname,root=path.join(here,'..','..'),S=require('../../core/suspension.js'),{M,R}=require('../08-racing/load.cjs');
const bundle=path.join(here,'CINDER-08-suspension.html'),text=f=>fs.readFileSync(path.join(here,f),'utf8');
const CAMARO='chevrolet_camaro_ss_6th_gen_2016',PRESETS=['prepped_strip','club_strip','no_prep','street','dewy_night'];
const KIT=['tires_full_drag_slick_rear_315','suspension_pro_drag_coilover_kit','chassis_pro_4_link','suspension_wheelie_bars'];
const SHOW={turbo:M.swap(M.path(M.start(CAMARO,null,'turbo')).config,KIT),camaro:M.start(CAMARO,null,'factory'),supra:M.start('toyota_supra_turbo_a80_1993',null,'factory'),bmw:M.start('bmw_335i_e92_2007',null,'factory'),
 rx7:M.start('mazda_rx_7_fd3s_1993',null,'factory'),gtr:M.start('nissan_gt_r_r35_2009',null,'factory'),typer:M.start('honda_civic_type_r_fk8_2017',null,'factory')};
const tests=[],test=(name,fn)=>tests.push([name,fn]),f3=x=>x==null?'—':x.toFixed(3);

/** The same setup, straight through the shared modules. The page must agree with this. */
function direct(config,{preset='prepped_strip',seed=1,tune={},stageSec=0,opts={},weather={}}={}){
 const d=S.fromRaceLab(R,M,config,{stageSec}),rig=S.buildRig(d.chassisInfo,config.parts.map(id=>M.byId[id]),tune);
 return {d,rig,pass:S.simulatePass(d,rig,S.generateTrack(preset,seed,weather),opts),batch:()=>S.runVariants(d,rig,preset,[0,1,2,3,4].map(i=>seed+i),{...opts,track:weather})};
}

// ---------- bundle ----------
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cinder08s-'));
process.on('exit',()=>{try{fs.rmSync(temp,{recursive:true,force:true})}catch{}});
function python(){
 const own=process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Programs/Python/Python312/python.exe');
 return [process.env.PYTHON,own,'python3','python'].find(p=>p&&spawnSync(p,['-c','print(1)'],{encoding:'utf8'}).stdout?.trim()==='1')||assert.fail('Python 3 not found');
}
const html=fs.readFileSync(bundle,'utf8').replaceAll('\r\n','\n'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
test('build.py makes the committed page without the UTF-8 workaround',()=>{
 const out=path.join(temp,'lab.html');
 execFileSync(python(),[path.join(here,'build.py'),out],{cwd:temp,env:{...process.env,PYTHONUTF8:'0',PYTHONIOENCODING:'ascii'}});
 assert.equal(fs.readFileSync(out,'utf8'),html,'CINDER-08-suspension.html is stale: run build.py');
 assert(!html.includes('\uFFFD')&&html.includes('⅛ mile')&&html.includes('Suspension, tire &amp; track lab'));
 // Every text read and write names its encoding.
 for(const call of text('build.py').match(/(read_text|open)\([^)]*\)/g))assert.match(call,/encoding='utf-8'/);
});
test('the page is offline, complete and parses',()=>{
 assert.deepEqual(html.match(/https?:\/\/[^\s"']*/gi),null);
 assert(!/<(script|link|img|iframe)[^>]+(src|href)=/i.test(html));
 assert.deepEqual(html.match(/__[A-Z]{3,}__/g),null);
 assert.equal(scripts.length,9);
 for(const s of scripts)new vm.Script(s);
 const D=vm.runInNewContext(scripts[0]+';DATA'),raw=f=>JSON.parse(fs.readFileSync(path.join(root,'game/data',f),'utf8')),plain=x=>JSON.parse(JSON.stringify(x));
 assert.deepEqual(plain(D.parts),raw('parts_database.json').parts);assert.deepEqual(plain(D.cars),raw('car_database.json').cars);assert.deepEqual(plain(D.engines),raw('engine_swaps.json').engines);
 assert.deepEqual(plain(D.engine_groups),raw('parts_database.json').engine_groups);assert.deepEqual(plain(D.engine_specs),raw('engine_specs.json'));assert.deepEqual(plain(D.factory_boost),raw('factory_boost.json'));
 // The shared modules go in as they are, apart from the scheme of cited addresses.
 const same=(i,f)=>assert.equal(scripts[i],fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n').replace(/https?:\/\//g,''),f);
 same(2,'engine/cinder-engine.js');same(5,'research/04-parts-impact/impact.js');same(6,'research/08-racing/race.js');same(7,'core/suspension.js');
});
test('ids are unique, touch targets are 44px and names never become HTML',()=>{
 const shell=text('shell.in'),app=text('app.js'),ids=[...shell.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of app.matchAll(/\$\('([A-Za-z0-9]+)'\)/g))assert(ids.includes(id[1]),'missing #'+id[1]);
 assert.match(shell,/select,input,button,\.btn\{[^}]*min-height:44px/);assert.match(shell,/summary\{min-height:44px/);assert.match(shell,/input\[type=range\]\{height:44px/);
 assert.doesNotMatch(app,/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
 assert.doesNotMatch(app,/localStorage|sessionStorage|fetch\(|XMLHttpRequest|WebSocket/);
});

// ---------- a small DOM, enough for this page ----------
let draws=0;
const context=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?s=>({width:String(s).length*6}):(...a)=>{draws++;for(const v of a)if(typeof v==='number')assert(Number.isFinite(v),'canvas '+String(k)+' got '+v)},set:(t,k,v)=>{t[k]=v;return true}});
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
 all(out=[]){for(const k of this.kids)if(k instanceof Node){out.push(k);k.all(out)}return out}
 get value(){return this.tagName==='SELECT'?this.options.find(o=>o===this.picked)?.value??this.options[0]?.value??'':this._v??''}
 set value(v){if(this.tagName==='SELECT')this.picked=this.options.find(o=>o.value===String(v))||{};else this._v=String(v)}
 setAttribute(k,v){this.attrs[k]=v}
 getContext(){return this.ctx??=context()}
 getBoundingClientRect(){return {left:0,top:0,width:340,height:240}}
 focus(){}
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
function open(hash='',{width=1280,calm=true}={}){
 const body=parse(text('shell.in')),clock={now:0,frames:[],timers:new Map(),id:0},listeners={};
 const index=new Map(),attached=n=>{while(n&&n!==body)n=n.parent;return !!n};
 const find=id=>{let n=index.get(id);if(!n||!attached(n)){index.clear();for(const k of body.all())if(k.id)index.set(k.id,k);n=index.get(id)}return n||null};
 const document={body,activeElement:null,createElement:t=>new Node(t),getElementById:find};
 const g={document,location:{hash},console,devicePixelRatio:1,innerWidth:width,matchMedia:()=>({matches:calm}),addEventListener:(k,f)=>{listeners[k]=f},
  requestAnimationFrame:f=>{clock.frames.push([++clock.id,f]);return clock.id},cancelAnimationFrame:id=>{clock.frames=clock.frames.filter(f=>f[0]!==id)},
  setTimeout:f=>{clock.timers.set(++clock.id,f);return clock.id},clearTimeout:id=>clock.timers.delete(id)};
 g.window=g;vm.createContext(g);for(const s of scripts)vm.runInContext(s,g);
 const $=id=>document.getElementById(id)||assert.fail('no #'+id),dl=id=>Object.fromEntries($(id).children.map(c=>[c.children[0].textContent,c.children[1].textContent]));
 const page={$,g,clock,listeners,dl,
  set(id,v){const n=$(id);assert(!n.disabled,'disabled control '+id);n.value=v;if(n.tagName==='SELECT')assert(n.picked.tagName&&!n.picked.disabled,id+' does not offer '+v);n.onchange();page.clean()},
  drag(id,v){$(id).value=v;$(id).oninput()},
  click(n){n=typeof n==='string'?$(n):n;assert(!n.disabled,'disabled '+n.id);n.click();page.clean()},
  frame(ms){clock.now+=ms;const f=clock.frames;clock.frames=[];for(const [,fn] of f)fn(clock.now)},
  timers(){const t=[...clock.timers.values()];clock.timers.clear();for(const f of t)f()},
  seek(v){page.drag('scrub',v)},
  build:()=>JSON.parse(decodeURIComponent($('tuneLink').href.split('#build=')[1])),
  tile:i=>$('tiles').children[i].children[1].textContent,et:()=>page.tile(0),sixty:()=>page.tile(1),
  runs:()=>$('runs').all().filter(n=>n.tagName==='BUTTON'),
  pins:()=>Object.fromEntries($('pinRows').children.map(r=>[r.children[0].textContent,r.children.slice(1).map(c=>c.textContent)])),
  clean(){const t=body.textContent;assert.doesNotMatch(t,/NaN|undefined|Infinity|\[object|\bnull\b/,/.{0,60}(NaN|undefined|Infinity|\[object|\bnull\b).{0,20}/.exec(t)?.[0]);const ids=body.all().map(n=>n.id).filter(Boolean);assert.equal(new Set(ids).size,ids.length,'duplicate id')}};
 page.clean();assert($('message').hidden||hash,$('message').textContent);return page;
}
const link=o=>'#build='+encodeURIComponent(JSON.stringify(o));
function agrees(p,x,what){
 const i=x.pass.runInfo,info=p.dl('info');
 assert.deepEqual([p.et(),p.sixty(),p.tile(2),p.tile(3)],[f3(x.pass.et),f3(x.pass.sixtyFt),x.pass.trap.toFixed(1),i.hookScore.toFixed(0)],what);
 assert.equal(info['Peak g'],i.peakG.toFixed(2));assert.equal(info['Peak pitch'],i.peakPitchDeg.toFixed(2)+'°');assert.equal(info['Front lift'],i.maxFrontLiftIn.toFixed(2)+' in');assert.equal(info['Front tire air'],i.maxFrontTireAirIn.toFixed(2)+' in');
 assert.equal(info['Rear squat'],i.maxRearSquatIn.toFixed(2)+' in');assert.equal(info['Peak wrap'],i.peakWrinkleDeg.toFixed(1)+'°');assert.equal(info['Wheel hop'],i.wheelHopCount+' cycles');assert.equal(info['Anti-squat'],i.antiSquatPct.toFixed(0)+'%');
 assert.equal(info['Wheelie bars'],x.rig.hasWheelieBars?i.wheelieBarHits+' hits · '+i.wheelieBarPeakLb.toLocaleString('en-US')+' lb':'Not fitted');assert(info['Worst patch'].startsWith(i.worstPatch.label));
 assert.equal(p.$('summary').textContent,i.summary);assert.equal(p.$('events').children.length,i.patchEvents.length);
 i.patchEvents.forEach((e,n)=>{const t=p.$('events').children[n].textContent;assert(t.includes({hook:'[HOOK]',spin:'[SPIN]',hop:'[HOP]',seam_bump:'[SEAM]',wheelie_bar:'[BARS]',shift:'[SHIFT]'}[e.kind])&&t.includes(e.detail),t)});
}

// ---------- page flows ----------
test('opens on the 1,016 hp Camaro drag kit, on its wheelie bars, with a wrapped sidewall',()=>{
 const p=open();assert.equal(p.$('showcase').value,'turbo');assert.equal(p.$('power').textContent,'1,016.6 hp');assert.equal(R.setup(SHOW.turbo).x.crankHp.toFixed(1),'1016.6');
 const x=direct(SHOW.turbo),sent=p.build();agrees(p,x,'default');
 // The stored part list is still what the parts bench's search finds.
 assert.deepEqual({car:sent.car,engine:sent.engine,parts:sent.parts,mode:sent.mode,boost:sent.boost},SHOW.turbo);
 assert(x.pass.runInfo.wheelieBarHits>0&&x.pass.runInfo.peakWrinkleDeg>12);assert.equal(p.dl('gauges').Status,'On the bars');
 // The default kit is also exactly what fromRaceLab's own parts list gives.
 assert.equal(S.simulatePass(x.d,S.buildRig(x.d.chassisInfo,x.d.parts),S.generateTrack('prepped_strip',1)).et,x.pass.et);
 assert.equal(p.$('car').options.length,104);assert.equal(new Set(p.$('car').options.map(o=>o.value)).size,104);
 // Without reduced motion it plays by itself.
 const q=open('',{calm:false});assert.equal(q.$('play').textContent,'Pause');q.frame(16);q.frame(100);assert.match(q.$('clock').textContent,/^0\.025 s/);
});
test('all seven showcase builds agree with core/suspension.js and the race lab',()=>{
 const p=open();
 for(const [key,config] of Object.entries(SHOW)){
  if(key!=='turbo')p.set('showcase',key);
  const x=direct(config),lab=R.run(config,{surface:'prepared',launch:x.pass.launchRpm,shiftAt:x.pass.shiftAt});agrees(p,x,key);
  const slip=p.$('slip').children.map(r=>r.children.map(c=>c.textContent));
  assert.deepEqual(slip[5],['¼ mile s',f3(x.pass.times[1320]),f3(x.pass.rawTimes[1320]),f3(lab.et),(x.pass.et-lab.et>0?'+':'')+f3(x.pass.et-lab.et)]);assert.equal(slip[0][2],f3(x.pass.rollout));assert.equal(slip[1][3],f3(lab.times[60]));
  assert.match(p.$('closeupNote').textContent,x.rig.drive==='FWD'?/^Front-wheel drive: the front tires do the work/:/links|4-link/);
  assert.equal(p.$(x.rig.drive==='FWD'?'axleFront':'axleRear').attrs['aria-pressed'],'true',key);
  console.log('   ',key.padEnd(7),Math.round(x.d.setup.x.crankHp)+' hp','ET '+f3(x.pass.et),'60 ft '+f3(x.pass.sixtyFt),'1D '+f3(lab.et));
 }
});
for(const half of [0,1,2,3])test('every combustion car loads and draws, part '+(half+1)+' of 4',()=>{
 const p=open();
 for(const [i,o] of p.$('car').options.entries()){if(i%4!==half||o.value===CAMARO)continue;p.set('car',o.value);assert(p.$('message').hidden,o.value+': '+p.$('message').textContent);assert.notEqual(p.et(),'—',o.value);p.seek(300);p.seek(800)}
});
test('five surfaces simulate, list every patch and seam, and seeds differ',()=>{
 const p=open();
 for(const preset of PRESETS){
  if(preset!=='prepped_strip')p.set('preset',preset);
  const seen=new Set();
  for(const seed of [3,4,77]){
   p.set('seed',seed);const x=direct(SHOW.turbo,{preset,seed}),t=S.generateTrack(preset,seed);agrees(p,x,preset+' '+seed);seen.add(p.et());
   const rows=p.$('patches').children.map(n=>n.textContent);assert.equal(rows.length,t.patches.length+t.features.length);
   t.patches.forEach((q,i)=>assert(rows[i].includes(q.label)&&rows[i].includes(q.gripMult.toFixed(3))&&/^\[[A-Z]+\]/.test(rows[i]),rows[i]));
   assert(p.$('weather').textContent.includes(t.trackTempC.toFixed(1)));
   p.drag('inspect',Math.ceil(t.patches[1].startFt+1));assert(p.$('inspectText').textContent.includes(t.patches[1].label));
  }
  assert.equal(seen.size,3,preset+' seeds');p.set('seed',1);
 }
 for(const bad of ['1.5','-2','','9e15']){p.$('seed').value=bad;p.$('seed').onchange();assert(!p.$('message').hidden);assert.equal(p.$('seed').attrs['aria-invalid'],'true');assert.equal(p.build().suspension.trackSeed,1)}
 p.set('seed',5);assert(p.$('message').hidden);p.click('newSeed');assert(Number.isInteger(p.build().suspension.trackSeed)&&p.build().suspension.trackSeed!==5);
});
test('weather pins reach the track, clamp, and clear',()=>{
 const p=open(),free=p.et();p.set('pin-windMph',25);agrees(p,direct(SHOW.turbo,{weather:{windMph:25}}),'headwind');assert.notEqual(p.et(),free);assert.match(p.$('weather').textContent,/headwind 25\.0 mph/);
 p.set('pin-windMph',-25);assert.match(p.$('weather').textContent,/tailwind 25\.0 mph/);p.set('pin-trackTempC',500);assert.equal(p.build().suspension.trackTempC,75);assert.equal(p.$('pin-trackTempC').value,'75');
 p.set('pin-trackTempC','');p.set('pin-windMph','');assert.equal(p.et(),free);
});
test('pressure, shocks, anti-squat and bar height change the numbers and the frames',()=>{
 const p=open();p.click('viewClose');
 for(const [k,v,cell] of [['tirePsi',26,'Peak wrap'],['frontReboundClicks',10,'Front lift'],['rearBumpClicks',1,'Peak g'],['rearReboundClicks',10,'Peak g'],['antiSquatPct',70,'Rear squat'],['wheelieBarHeightIn',7,'Peak pitch'],['tireTempC',25,'Peak g']]){
  const was=p.dl('info')[cell],gauge=JSON.stringify(p.dl('gauges')),et=p.et();p.set('tune-'+k,v);agrees(p,direct(SHOW.turbo,{tune:{[k]:v}}),k);
  assert(p.dl('info')[cell]!==was||p.et()!==et,k+' changed nothing');assert.notEqual(JSON.stringify(p.dl('gauges')),gauge,k+' left the frame alone');
  p.click('resetTune');assert.equal(p.et(),et);
 }
 p.set('tune-stageSec',2);agrees(p,direct(SHOW.turbo,{stageSec:2}),'boost at the line');p.click('driver');agrees(p,direct(SHOW.turbo,{stageSec:2,opts:{driver:false}}),'full throttle');
 // Dragging waits for a pause, then applies once.
 p.click('resetTune');const et=p.et();p.drag('tune-tirePsi',20);p.drag('tune-tirePsi',24);assert.equal(p.et(),et);assert.equal(p.clock.timers.size,1);p.timers();agrees(p,direct(SHOW.turbo,{tune:{tirePsi:24}}),'drag');
});
test('sliders without the hardware are disabled and say why',()=>{
 const p=open();p.set('showcase','camaro');
 const {rig}=direct(SHOW.camaro,{tune:{frontReboundClicks:9,rearBumpClicks:9,rearReboundClicks:9,antiSquatPct:120,wheelieBarHeightIn:5,tirePsi:30,tireTempC:60}});assert.equal(rig.locked.length,5);
 for(const k of Object.keys(S.TUNE_LIMITS)){const n=p.$('tune-'+k);assert.equal(n.disabled,rig.locked.includes(k),k);if(n.disabled)assert.match(n.parent.textContent,/Locked\. .*(Fit|No)/,k)}
 assert(p.$('tune-stageSec').disabled);assert.match(p.$('tune-antiSquatPct').parent.textContent,/45 %/);
 p.set('showcase','typer');assert.match(p.$('tune-wheelieBarHeightIn').parent.textContent,/RWD cars only/);assert(p.$('swap-weight_reduction-wheelie_bars').options.find(o=>o.value===KIT[3]).disabled);
 p.set('showcase','camaro');p.set('swap-suspension',KIT[1]);assert(!p.$('tune-rearBumpClicks').disabled);p.set('swap-weight_reduction-wheelie_bars',KIT[3]);assert(!p.$('tune-wheelieBarHeightIn').disabled);p.set('swap-weight_reduction-rear_link',KIT[2]);assert(!p.$('tune-antiSquatPct').disabled);
});
test('all eight suspension kits act, and a new tire starts at its own pressure',()=>{
 const p=open();p.set('showcase','camaro');const ets=new Set(),kits=p.$('swap-suspension').options.map(o=>o.value).filter(Boolean);assert.equal(kits.length,8);
 for(const id of kits){p.set('swap-suspension',id);agrees(p,direct(M.swap(SHOW.camaro,[id])),id);ets.add(p.et())}
 assert.equal(ets.size,8);p.set('swap-suspension','suspension_lowering_springs');assert.match(p.$('partsNote').textContent,/still simulates/);
 p.set('showcase','turbo');
 assert.equal(p.$('swap-weight_reduction-rear_link').options.length,5);assert.equal(p.$('swap-tire').options.length,6);
 p.set('tune-tirePsi',20);p.set('swap-tire','tires_drag_radial_275');assert.equal(p.build().suspension.tirePsi,undefined);assert.match(p.$('notice').textContent,/Back to default: Tire pressure/);assert.equal(p.$('tune-tirePsi').value,'18');
});
const PARTS=4;for(let n=0;n<PARTS;n++)test('every catalog option in every slot runs, part '+(n+1)+' of '+PARTS,()=>{
 const p=open(),slots=p.$('swaps').all().filter(n=>n.tagName==='SELECT').map(n=>n.id);assert.equal(slots.length,14);let i=0;
 for(const id of slots){const was=p.$(id).value;for(const o of p.$(id).options.filter(o=>!o.disabled).map(o=>o.value)){if(i++%PARTS!==n)continue;p.set(id,o);assert(p.$('message').hidden,o+' '+p.$('message').textContent);assert.notEqual(p.et(),'—',o)}if(p.$(id).value!==was)p.set(id,was)}
});
test('Run 5 Variants matches runVariants, and a row loads that pass',()=>{
 const p=open();p.set('preset','club_strip');p.set('seed',11);p.click('runBatch');
 const v=direct(SHOW.turbo,{preset:'club_strip',seed:11}).batch(),s=v.stats,b=p.dl('batchStats');
 assert.deepEqual(b,{'Best ET':f3(s.bestEt)+' s','Median ET':f3(s.medianEt)+' s','Worst ET':f3(s.worstEt)+' s','ET spread':f3(s.etSpread)+' s','Std dev':s.etStdDev.toFixed(4)+' s','60 ft spread':f3(s.sixtySpread)+' s',Consistency:s.consistencyGrade});
 assert.equal(p.$('grade').textContent,'Grade '+s.consistencyGrade);assert.equal(p.runs().length,5);
 for(const [i,r] of v.runs.entries()){
  assert(p.runs()[i].textContent.includes(f3(r.et))&&p.runs()[i].textContent.includes(r.headlineEvent));
  p.click(p.runs()[i]);agrees(p,direct(SHOW.turbo,{preset:'club_strip',seed:11+i}),'row '+i);assert.equal(p.runs()[i].attrs['aria-pressed'],'true');assert.equal(p.dl('batchStats')['Best ET'],b['Best ET']);
  assert.match(p.$('subtitle').textContent,new RegExp('seed '+(11+i)+'$'));
 }
 p.set('tune-tirePsi',22);assert.equal(p.runs().length,0,'a stale batch must go');
});
test('Pin Setup compares on the same five seeds, also after a track change',()=>{
 const p=open();p.set('preset','no_prep');p.click('pin');
 const avg=(v,k)=>v.runs.reduce((a,r)=>a+r[k],0)/5,sign=(x,d)=>{const s=(Number(x.toFixed(d))+0).toFixed(d);return Number(s)>0?'+'+s:s};
 const same=(a,b)=>{const t=p.pins();for(const [name,get,d] of [['Best ET',v=>v.stats.bestEt,3],['Median ET',v=>v.stats.medianEt,3],['ET spread',v=>v.stats.etSpread,3],['Average 60 ft',v=>avg(v,'sixtyFt'),3],['60 ft spread',v=>v.stats.sixtySpread,3],['Average hook score',v=>avg(v,'hookScore'),1]])assert.deepEqual(t[name],[get(a).toFixed(d),get(b).toFixed(d),sign(get(b)-get(a),d)],name)};
 const pinned=o=>direct(SHOW.turbo,o).batch(),radial=M.swap(SHOW.turbo,['tires_drag_radial_275']);
 same(pinned({preset:'no_prep'}),pinned({preset:'no_prep'}));
 p.set('swap-tire','tires_drag_radial_275');same(pinned({preset:'no_prep'}),direct(radial,{preset:'no_prep'}).batch());
 p.set('tune-tirePsi',30);same(pinned({preset:'no_prep'}),direct(radial,{preset:'no_prep',tune:{tirePsi:30}}).batch());
 p.set('seed',40);p.set('preset','street');same(pinned({preset:'street',seed:40}),direct(radial,{preset:'street',seed:40,tune:{tirePsi:30}}).batch());
 const a=direct(SHOW.turbo,{preset:'street',seed:42}).pass,b=direct(radial,{preset:'street',seed:42,tune:{tirePsi:30}}).pass;p.click(p.runs()[2]);assert(p.$('tiles').children[0].textContent.includes('Δ '+sign(b.et-a.et,3)));
 p.click('pin');assert(p.$('pinBox').hidden);assert(!p.$('tiles').textContent.includes('Δ'));
});
test('auto-cut, camera modes, speeds, scrubbing and event jumps',()=>{
 const p=open('',{width:390}),on=()=>['closeupBox','stripBox'].filter(id=>!p.$(id).hidden).join();
 p.seek(0);assert.equal(on(),'closeupBox');p.seek(500);assert.match(p.$('clock').textContent,/^1\.600 s/);assert.equal(on(),'closeupBox');p.seek(501);assert.equal(on(),'stripBox');
 const end=direct(SHOW.turbo).pass.rawEt;p.seek(1000);assert(Math.abs(parseFloat(p.$('clock').textContent)-end)<.01);assert.match(p.dl('gauges').Speed,/^14\d/);
 p.click('viewClose');assert.equal(on(),'closeupBox');assert.equal(p.$('autoCut').attrs['aria-pressed'],'false');p.seek(100);p.click('viewStrip');assert.equal(on(),'stripBox');p.click('viewSplit');assert.equal(on(),'closeupBox,stripBox');
 p.click('autoCut');assert.equal(p.$('closeupBox').className,'live');p.seek(700);assert.equal(p.$('stripBox').className,'live');
 for(const [id,rate] of [['speed10',.1],['speed25',.25],['speed50',.5],['speed100',1]]){p.seek(0);p.click(id);p.click('play');p.frame(16);p.frame(100);assert.equal(parseFloat(p.$('clock').textContent),Number((rate*.1).toFixed(3)),id);p.click('play');assert.equal(p.$('play').textContent,'Play')}
 p.seek(0);p.click('next');assert.match(p.$('clock').textContent,/^0\.008 s/);p.click('back');assert.match(p.$('clock').textContent,/^0\.000 s/);
 const e=direct(SHOW.turbo).pass.runInfo.patchEvents[4];p.click(p.$('events').children[4].children[0]);assert.equal(parseFloat(p.$('clock').textContent),e.time);
 // A tap on an event pin in the ribbon does the same.
 const first=direct(SHOW.turbo).pass.runInfo.patchEvents[0];p.$('ribbon').onpointerdown({clientX:36+first.feet/1320*(340-44),clientY:54});assert.equal(parseFloat(p.$('clock').textContent),first.time);
 // It stops at the finish and starts again from zero.
 p.seek(1000);p.click('play');p.frame(16);p.frame(50);assert.match(p.$('clock').textContent,/^0\.05/);
});
test('frames of every showcase build and of pinned, bar-less builds draw with finite coordinates',()=>{
 const p=open(),visit=what=>{for(const axle of ['axleRear','axleFront']){p.click(axle);for(let v=0;v<=1000;v+=what==='turbo'?9:37)p.seek(v)}};draws=0;
 for(const key of Object.keys(SHOW)){if(p.$('showcase').value!==key)p.set('showcase',key);visit(key)}
 p.set('showcase','turbo');p.set('swap-weight_reduction-wheelie_bars','');assert.equal(p.dl('info')['Wheelie bars'],'Not fitted');visit('no bars');p.click('pin');
 p.set('swap-weight_reduction-rear_link','chassis_ladder_bars');p.set('preset','street');p.set('tune-tirePsi',36);visit('ladder, pinned');p.clean();assert(draws>1e5);
});
test('build links round-trip and stay readable for the other benches',()=>{
 const a=open();a.set('preset','street');a.set('seed',900);a.set('tune-tirePsi',12.5);a.set('tune-antiSquatPct',120);a.set('tune-stageSec',1.5);a.set('pin-windMph',-6);a.click('driver');a.click('runBatch');a.click(a.runs()[3]);
 const b=open('#'+a.$('selfLink').href.split('#')[1]);assert.deepEqual(b.build(),a.build());assert.equal(b.et(),a.et());assert.equal(b.$('closeupNote').textContent,a.$('closeupNote').textContent);
 assert.deepEqual(b.build().suspension,{tirePsi:12.5,antiSquatPct:120,stageSec:1.5,driver:false,surfacePreset:'street',trackSeed:900,viewSeed:903,windMph:-6});
 assert.match(a.$('tuneLink').href,/^\.\.\/07-tuning\/CINDER-07-tuning\.html#build=/);assert.match(a.$('raceLink').href,/^\.\.\/08-racing\/CINDER-08-racing\.html#build=/);assert.equal(a.$('tuneLink').href.split('#')[1],a.$('raceLink').href.split('#')[1]);
 assert.equal(R.run(a.build()).et,R.run(SHOW.turbo).et);
 // A tuned link in the shape 07-tuning sends. The engine tune drives this page and leaves unchanged.
 const parts=[...M.swap(SHOW.turbo,['ecu_full_standalone_ecu','drivetrain_final_drive_4_10']).parts],tune={map:'manual',lambda:0,fuelMap:[0,0,0,0],timing:0,sparkMap:[1,1,0,0],protect:true,finalDrive:3.9,launchRpm:3000,shiftRpm:6200},sent={car:CAMARO,engine:null,parts,mode:'protected',boost:14,tune};
 const c=open(link(sent));assert.deepEqual(c.build().tune,tune);assert.deepEqual(c.build().parts,parts);assert.equal(c.build().boost,14);assert.match(c.$('buildLine').textContent,/launch 3,000 rpm/);
 const d=S.fromRaceLab(R,M,sent,{launchRpm:3000,shiftAt:6200}),x=S.simulatePass(d,S.buildRig(d.chassisInfo,parts.map(id=>M.byId[id])),S.generateTrack('prepped_strip',1));assert.equal(c.et(),f3(x.et));
 // Swapping a part keeps the engine tune.
 c.set('swap-tire','tires_drag_radial_275');assert.deepEqual(c.build().tune,tune);
 // hashchange loads the next link.
 c.g.location.hash=link(SHOW.gtr);c.listeners.hashchange();assert.equal(c.$('showcase').value,'gtr');
});
test('bad links are refused, odd values are dropped, limited and reported',()=>{
 for(const bad of ['#build=%7Bbad','#build=%E0%A4%A','#build=null',link({car:'__proto__',parts:[],mode:'protected'}),link({...SHOW.camaro,parts:['nope']}),link({...SHOW.camaro,parts:[KIT[0],KIT[0]]}),link({...SHOW.typer,parts:[KIT[3]]}),link({...SHOW.camaro,tune:[1]}),link({...SHOW.camaro,suspension:'x'}),'#build='+'a'.repeat(30000)]){
  const p=open(bad);assert.match(p.$('message').textContent,/^Could not load the build link\. /,bad.slice(0,60));assert.equal(p.$('showcase').value,'turbo');
 }
 const p=open(link({...SHOW.turbo,parts:[...SHOW.turbo.parts.filter(id=>id!=='turbo_tubular_equal_length_manifold'),'turbo_manifold_cast'],tune:{note:'<img src=x onerror=1>',timing:{a:1}},extra:1,suspension:{tirePsi:500,rearBumpClicks:'9',antiSquatPct:null,surfacePreset:'__proto__',trackSeed:1.5,viewSeed:99,constructor:3,'<b>':1}}));
 const said=p.$('notice').textContent;assert.match(said,/Limited tirePsi to 36/);assert.match(said,/Ignored engine settings: note, timing/);assert.match(said,/Bench-only parts removed/);for(const k of ['rearBumpClicks','trackSeed','surfacePreset','constructor'])assert(said.includes(k),k);
 assert.deepEqual(p.build().suspension,{tirePsi:36,stageSec:0,driver:true,surfacePreset:'prepped_strip',trackSeed:1,viewSeed:1});assert.equal(p.build().tune,undefined);assert(!('extra' in p.build()));
 // A setting for hardware the build lacks is named, not applied.
 const q=open(link({...SHOW.camaro,suspension:{rearBumpClicks:9}}));assert.match(q.$('notice').textContent,/No hardware for: Rear bump/);assert.equal(q.et(),f3(direct(SHOW.camaro).pass.et));
});

// ---------- real browser ----------
const SIZES=[[1280,900],[390,844],[320,720],[844,390]];
async function browser(sizes){
 const exe=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&fs.existsSync(p))||assert.fail('No Edge or Chrome. Set BROWSER_PATH');
 const child=spawn(exe,['--headless=new','--remote-debugging-port=0','--no-first-run','--disable-extensions','--user-data-dir='+path.join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
 try{
  const ws=await new Promise((ok,no)=>{let s='';child.stderr.on('data',d=>{s+=d;const m=/listening on (ws:\S+)/.exec(s);if(m)ok(m[1])});setTimeout(()=>no(Error('browser did not start')),20000).unref()});
  const socket=new WebSocket(ws);await new Promise(ok=>socket.onopen=ok);
  let id=0;const waiting=new Map(),errors=[],requests=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)waiting.get(m.id)(m);else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error'||m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(JSON.stringify(m.params));else if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url)};
  const send=(method,params={},sessionId)=>new Promise((ok,no)=>{waiting.set(++id,m=>m.error?no(Error(method+': '+m.error.message)):ok(m.result));socket.send(JSON.stringify({id,method,params,sessionId}))});
  for(const [width,height] of sizes){
   const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),P=(m,p)=>send(m,p,sessionId);
   for(const d of ['Runtime','Log','Network','Page'])await P(d+'.enable');
   await P('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1000});
   const run=async f=>{const r=await P('Runtime.evaluate',{expression:'('+f+')()',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value};
   const ready=async test=>{for(let i=0;i<150&&!await run(test);i++)await new Promise(r=>setTimeout(r,100))};
   await P('Page.navigate',{url:pathToFileURL(bundle).href});await ready("()=>document.querySelectorAll('#tiles b').length===4");
   const shot=async name=>{if(!process.env.SHOTS)return;const {cssContentSize:z}=await P('Page.getLayoutMetrics');const r=await P('Page.captureScreenshot',{captureBeyondViewport:true,clip:{x:0,y:0,width,height:z.height,scale:1}});fs.writeFileSync(path.join(process.env.SHOTS,name+'-'+width+'.png'),Buffer.from(r.data,'base64'))};
   const layout=()=>run(`()=>{document.querySelectorAll('details').forEach(d=>d.open=true);
     const targets=[...document.querySelectorAll('select,input,button,summary,a')].filter(n=>n.getClientRects().length),small=targets.filter(n=>{const r=n.getBoundingClientRect();return r.height<43.9||r.width<43.9}).map(n=>n.id||n.outerHTML.slice(0,80));
     const wide=[...document.querySelectorAll('main *')].filter(n=>n.getClientRects().length&&(n.getBoundingClientRect().right>innerWidth+1||n.scrollWidth>n.clientWidth+1&&!['SELECT','INPUT','OPTION','OPTGROUP'].includes(n.tagName)&&getComputedStyle(n).display!=='inline')).map(n=>n.tagName+'#'+n.id+'.'+n.className+n.textContent.slice(0,30));
     return {scroll:document.documentElement.scrollWidth,inner:innerWidth,small,wide,targets:targets.length}}`);
   const check=async what=>{const r=await layout();assert(r.scroll<=r.inner,what+' overflows '+JSON.stringify(r));assert.deepEqual(r.small,[],what+' small targets');assert.deepEqual(r.wide,[],what+' wide elements');return r.targets};
   const helpers=`const $=id=>document.getElementById(id),set=(id,v)=>{$(id).value=v;$(id).dispatchEvent(new Event('change'))},go=v=>{$('scrub').value=v;$('scrub').dispatchEvent(new Event('input'))},
     ink=id=>{const c=$(id),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0,n=0;const seen=new Set();for(let i=0;i<d.length;i+=4){const v=d[i]<<16|d[i+1]<<8|d[i+2];h=(h*31+v)|0;if(d[i+3])n++;seen.add(v)}if(seen.size<40||n<d.length/40)throw Error('blank '+id+' '+seen.size);return h};`;
   // Playback moves by itself, and one drawn frame stays well inside a display refresh.
   const pace=await run(`async()=>{${helpers}const a=$('clock').textContent;await new Promise(r=>setTimeout(r,500));if($('clock').textContent===a)throw Error('not playing');$('viewSplit').click();const t=performance.now();for(let i=0;i<60;i++)go(i*8);return (performance.now()-t)/60}`);
   await run(`()=>{${helpers}go(104)}`);await shot('launch');await check(width+' load');
   await run(`()=>{${helpers}$('viewClose').click();go(104);let base,was;for(let i=0;i<8;i++){was=base;go(104);base=ink('closeupCanvas')}if(was!==base)throw Error('drawing does not repeat');   // the browser may change how it draws after the first read-backs
     const differ=(what,f,back)=>{f();go(104);if(ink('closeupCanvas')===base)throw Error(what+' did not change the picture');back();go(104);if(ink('closeupCanvas')!==base)throw Error(what+' did not return')};
     const reset=()=>$('resetTune').click();
     for(const [k,v] of [['tirePsi',30],['frontReboundClicks',10],['rearReboundClicks',10],['antiSquatPct',70],['wheelieBarHeightIn',7]])differ(k,()=>set('tune-'+k,v),reset);
     differ('wheelie bars off',()=>set('swap-weight_reduction-wheelie_bars',''),()=>set('swap-weight_reduction-wheelie_bars','suspension_wheelie_bars'));
     $('viewSplit').click();const roads=new Set();for(const o of [...$('preset').options]){set('preset',o.value);go(450);ink('closeupCanvas');ink('stripCanvas');roads.add(ink('ribbon'))}if(roads.size!==5)throw Error('ribbons look alike');
     set('preset','street');$('pin').click();set('swap-tire','tires_drag_radial_275');if($('pinBox').hidden||$('pinRows').children.length!==6||$('runs').children.length!==5)throw Error('no comparison');
     $('runs').querySelectorAll('button')[3].click();go(700)}`);
   const targets=await check(width+' street, pinned, batch');await shot('street');
   await run(`()=>{${helpers}set('showcase','typer');go(150);ink('closeupCanvas');$('axleRear').click();ink('closeupCanvas');$('axleFront').click()}`);await check(width+' FWD');await shot('fwd');
   if(width===1280){
    // Follow both links into the real pages next door, then come back from the tuning lab.
    await run(`()=>{${helpers}set('showcase','turbo');set('swap-ecu','')}`).catch(()=>{});
    const [tune,race]=await run("()=>[document.getElementById('tuneLink').href,document.getElementById('raceLink').href]"),sent=JSON.parse(decodeURIComponent(race.split('#build=')[1]));
    await P('Page.navigate',{url:tune});await ready("()=>document.querySelectorAll('#peaks b').length===4");
    const t=await run("()=>({car:document.getElementById('car').value,bad:document.getElementById('message').hidden,said:document.getElementById('notice').textContent,back:document.getElementById('race').href})"),back=JSON.parse(decodeURIComponent(t.back.split('#build=')[1]));
    assert.equal(t.car,sent.car);assert(t.bad);assert.match(t.said,/Build loaded/);assert.deepEqual(back.parts,sent.parts);
    await P('Page.navigate',{url:race});await ready("()=>document.readyState==='complete'&&!!document.getElementById('car')?.value");
    const r=await run("()=>({car:document.getElementById('car').value,warn:document.getElementById('importWarning').textContent,text:document.getElementById('loaded').textContent,back:document.getElementById('tuneLink').href})");
    assert.equal(r.car,sent.car);assert.equal(r.warn,'');assert(r.text.includes(sent.parts.length+' parts'));
    for(const url of [t.back,r.back]){
     await P('Page.navigate',{url:'about:blank'});await P('Page.navigate',{url:pathToFileURL(bundle).href+'#'+url.split('#')[1]});await ready("()=>document.querySelectorAll('#tiles b').length===4");
     const got=await run("()=>({bad:document.getElementById('message').hidden,sent:document.getElementById('raceLink').href})");assert(got.bad);assert.deepEqual(JSON.parse(decodeURIComponent(got.sent.split('#build=')[1])).parts,sent.parts);
    }
    console.log('PASS links to and from 07-tuning and 08-racing carry',sent.parts.length,'parts');
   }
   assert.deepEqual(errors,[]);assert(requests.every(u=>u.startsWith('file:')||u.startsWith('data:')||u==='about:blank'),requests.join());
   console.log('PASS browser',width+'x'+height,'no console errors, no overflow,',targets,'targets of 44px or more, no network,',pace.toFixed(1)+' ms a frame');
   await send('Target.closeTarget',{targetId});
  }
  await send('Browser.close').catch(()=>{});
 }finally{if(child.exitCode===null){await new Promise(r=>{child.once('exit',r);setTimeout(r,3000).unref()});if(child.exitCode===null)child.kill()}}
}
/* The tests share nothing, so a plain run gives each test and each browser size its own process, a few at a time.
   --test i runs one test, --size i one browser size. */
async function one(i){
 const [name,fn]=tests[i],t=performance.now();
 try{await fn();console.log('PASS',name,'('+Math.round(performance.now()-t)+' ms)')}
 catch(e){console.log('FAIL',name,'\n'+String(e.stack).slice(0,1500));process.exitCode=1}
}
async function all(){
 const real=process.argv.includes('--browser'),jobs=[...(real?SIZES.map((_,i)=>['--size',i]):[]),...tests.map((_,i)=>['--test',i])],count=jobs.length;let good=0;
 const run=args=>new Promise(ok=>{let out='';const c=spawn(process.execPath,[__filename,...args.map(String)]);c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);c.on('close',code=>{process.stdout.write(out);ok(code===0)})});
 const worker=async()=>{while(jobs.length)if(await run(jobs.shift()))good++};
 await Promise.all(Array.from({length:Math.max(1,Math.min(8,os.availableParallelism()-2))},worker));
 if(!real)console.log('Browser check skipped. Add --browser to run it.');
 if(good===count)console.log('ALL PASS ·',tests.length,'tests'+(real?' and '+SIZES.length+' browser sizes':''));else{console.log('FAILED',count-good,'of',count);process.exitCode=1}
}
const arg=k=>{const i=process.argv.indexOf(k);return i>0?Number(process.argv[i+1]):null};
(arg('--test')!=null?one(arg('--test')):arg('--size')!=null?browser([SIZES[arg('--size')]]):all()).catch(e=>{console.error('FAIL browser\n'+String(e.stack).slice(0,1500));process.exitCode=1});
