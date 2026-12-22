/* Checks for the unified drag strip. No packages needed.
   node check.cjs             bundle, page flows in a small DOM, parity with the shared modules
   node check.cjs --browser   the same, plus real rendering and a real touch pass in Edge or Chrome (set BROWSER_PATH to choose one) */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {execFileSync,spawnSync,spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const here=__dirname,root=path.join(here,'..','..'),S=require('../../core/suspension.js'),C=require('../../core/catalog-order.js'),{M,R}=require('../08-racing/load.cjs');
const Fit=require('../../game/web/sim_lab/engine.js')(M.D),bundle=path.join(here,'CINDER-08-unified-strip.html'),text=f=>fs.readFileSync(path.join(here,f),'utf8').replaceAll('\r\n','\n');
const CAMARO='chevrolet_camaro_ss_6th_gen_2016',PRESETS=['prepped_strip','club_strip','no_prep','street','dewy_night'],STORE='cinder.unified.slips.v1';
const STARTERS=[['ford_mustang_5_0_lx_fox_body_1987',19500,'NA V8'],['honda_civic_si_hatch_eg_1992',15500,'JDM 4-Cyl'],['toyota_altezza_rs200_is300_sxe10_1998',18500,'JDM Alt'],['nissan_350z_z33_2003',26000,'Import V6']];
const stock=id=>M.start(id,null,'factory'),DRAG=M.swap(M.path(M.start(CAMARO,null,'turbo')).config,['tires_full_drag_slick_rear_315','suspension_pro_drag_coilover_kit','chassis_pro_4_link','suspension_wheelie_bars']);
const catalog=M.D.parts.filter(p=>!p.bench),tests=[],test=(name,fn)=>tests.push([name,fn]),f3=x=>x.toFixed(3),us=(x,d=0)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});

// ---------- bundle ----------
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cinder08u-'));
process.on('exit',()=>{try{fs.rmSync(temp,{recursive:true,force:true})}catch{}});
function python(){
 const own=process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Programs/Python/Python312/python.exe');
 return [process.env.PYTHON,own,'python3','python'].find(p=>p&&spawnSync(p,['-c','print(1)'],{encoding:'utf8'}).stdout?.trim()==='1')||assert.fail('Python 3 not found');
}
const html=fs.readFileSync(bundle,'utf8').replaceAll('\r\n','\n'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
test('build.py makes the committed page without the UTF-8 workaround',()=>{
 const out=path.join(temp,'strip.html');
 execFileSync(python(),[path.join(here,'build.py'),out],{cwd:temp,env:{...process.env,PYTHONUTF8:'0',PYTHONIOENCODING:'ascii'}});
 assert.equal(fs.readFileSync(out,'utf8'),html,'CINDER-08-unified-strip.html is stale: run build.py');
 assert(!html.includes('\uFFFD')&&html.includes('⅛ mile')&&html.includes('Tune &amp; Track'));
 for(const call of text('build.py').match(/(read_text|open)\([^)]*\)/g))assert.match(call,/encoding='utf-8'/);
});
test('the page is offline, complete and parses',()=>{
 assert.deepEqual(html.match(/https?:\/\/[^\s"']*/gi),null);
 assert(!/<(script|link|img|iframe)[^>]+(src|href)=/i.test(html));assert.deepEqual(html.match(/__[A-Z]{3,}__/g),null);
 assert.equal(scripts.length,10);for(const s of scripts)new vm.Script(s);
 const D=vm.runInNewContext(scripts[0]+';DATA'),raw=f=>JSON.parse(fs.readFileSync(path.join(root,'game/data',f),'utf8')),plain=x=>JSON.parse(JSON.stringify(x));
 assert.deepEqual(plain(D.parts),raw('parts_database.json').parts);assert.deepEqual(plain(D.cars),raw('car_database.json').cars);assert.deepEqual(plain(D.engines),raw('engine_swaps.json').engines);
 assert.deepEqual(plain(D.engine_groups),raw('parts_database.json').engine_groups);assert.deepEqual(plain(D.engine_specs),raw('engine_specs.json'));assert.deepEqual(plain(D.factory_boost),raw('factory_boost.json'));
 // Shared modules go in as they are, apart from the scheme of cited addresses.
 ['game/web/sim_lab/engine.js','engine/cinder-engine.js','research/06-boost/headers.js','research/04-parts-impact/combos.js','research/04-parts-impact/impact.js','research/08-racing/race.js','core/suspension.js','core/catalog-order.js','research/08-unified-strip/app.js']
  .forEach((f,i)=>assert.equal(scripts[i+1],fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n').replace(/https?:\/\//g,''),f));
});
test('ids are unique, touch rules are present and names never become HTML',()=>{
 const shell=text('shell.in'),app=text('app.js'),ids=[...shell.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);for(const id of app.matchAll(/\$\('([A-Za-z0-9]+)'\)/g))assert(ids.includes(id[1]),'missing #'+id[1]);
 assert.match(shell,/select,input,button,\.btn\{[^}]*min-height:44px/);assert.match(shell,/input\[type=range\]\{height:44px/);assert.match(shell,/\.pedal\{min-height:54px;touch-action:none/);assert.match(shell,/\.card button\{min-height:48px/);
 assert.doesNotMatch(app,/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket/);
 assert.doesNotMatch(app+shell,/\bwear\b|\bdamage\b|\brepair\b/i);
});

// ---------- a small DOM, enough for this page ----------
let draws=0;
const context=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?s=>({width:String(s).length*6}):(...a)=>{draws++;for(const v of a)if(typeof v==='number')assert(Number.isFinite(v),'canvas '+String(k)+' got '+v)},set:(t,k,v)=>{t[k]=v;return true}});
class Node{
 constructor(tag){Object.assign(this,{tagName:tag.toUpperCase(),kids:[],parent:null,attrs:{},dataset:{},style:{},className:'',id:'',hidden:false,disabled:false,on:{}})}
 get children(){return this.kids.filter(k=>k instanceof Node)}
 get parentNode(){return this.parent}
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
 addEventListener(k,f){(this.on[k]??=[]).push(f)}
 fire(k,e={}){for(const f of this.on[k]||[])f({preventDefault(){},stopPropagation(){},pointerId:1,...e})}
 focus(){this.doc.activeElement=this}
 blur(){this.doc.activeElement=null}
 click(){if(!this.disabled&&this.onclick)this.onclick()}
}
function parse(markup){
 const body=new Node('body'),stack=[body],src=markup.replace(/[\s\S]*?<body>/,'').replace(/<!--[\s\S]*?-->/g,'').replace('__SCRIPTS__','').replace(/<\/body>[\s\S]*/,'');
 for(const m of src.matchAll(/<(\/?)([a-z0-9]+)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)){
  const at=stack.at(-1),plain=s=>s.replaceAll('&amp;','&');
  if(m[4]){if(m[4].trim())at.append(plain(m[4]));continue}
  if(m[1]){assert.equal(at.tagName,m[2].toUpperCase(),'unbalanced '+m[0]);stack.pop();continue}
  const n=new Node(m[2]);
  for(const a of m[3].matchAll(/([a-z-]+)(?:="([^"]*)")?/gi)){if(a[1]==='id')n.id=a[2];else if(a[1]==='class')n.className=a[2];else if(a[1]==='hidden')n.hidden=true;else if(a[1]==='value')n.value=a[2];else n.setAttribute(a[1],a[2]??'')}
  at.append(n);if(n.tagName!=='INPUT')stack.push(n);
 }
 assert.equal(stack.length,1);return body;
}
const memory=(start={})=>{const m=new Map(Object.entries(start));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),map:m}};
function open(hash='',{storage=memory(),calm=true}={}){
 const body=parse(text('shell.in')),clock={now:0,frames:[],timers:new Map(),id:0},listeners={},index=new Map(),attached=n=>{while(n&&n!==body)n=n.parent;return !!n};
 const find=id=>{let n=index.get(id);if(!n||!attached(n)){index.clear();for(const k of body.all())if(k.id)index.set(k.id,k);n=index.get(id)}return n||null};
 const document={body,activeElement:null,createElement:t=>new Node(t),getElementById:find};Node.prototype.doc=document;
 const g={document,location:{hash},console,devicePixelRatio:1,matchMedia:()=>({matches:calm}),addEventListener:(k,f)=>{(listeners[k]??=[]).push(f)},scrollTo(){},scrollBy(){},
  requestAnimationFrame:f=>{clock.frames.push([++clock.id,f]);return clock.id},cancelAnimationFrame:id=>{clock.frames=clock.frames.filter(f=>f[0]!==id)},
  setTimeout:f=>{clock.timers.set(++clock.id,f);return clock.id},clearTimeout:id=>clock.timers.delete(id)};
 if(storage==='blocked')Object.defineProperty(g,'localStorage',{get(){throw Error('blocked')}});else g.localStorage=storage;
 g.window=g;vm.createContext(g);vm.runInContext('Math.random=()=>.5',g);
 // Note every call the page makes on a session, so the same pass can be repeated on the shared module directly.
 const log=[];
 for(const [i,s] of scripts.entries()){
  vm.runInContext(s,g);
  if(i===7){const real=g.CinderSuspension;g.CinderSuspension={...real,createInteractiveSession(...a){
   const s=real.createInteractiveSession(...a),calls=[];log.push({opts:a[3],calls});
   return Object.fromEntries(Object.keys(s).map(k=>[k,k==='snapshot'?s[k]:(...b)=>{calls.push([k,...b.map(x=>x&&typeof x==='object'?{...x}:x)]);return s[k](...b)}]))}}}
 }
 const $=id=>document.getElementById(id)||assert.fail('no #'+id);
 const page={$,g,clock,listeners,storage,log,dl:id=>Object.fromEntries($(id).children.map(c=>[c.children[0].textContent,c.children[1].textContent])),
  set(id,v){const n=$(id);assert(!n.disabled,'disabled control '+id);n.value=v;if(n.tagName==='SELECT')assert(n.picked.tagName,id+' does not offer '+v);n.onchange();page.clean()},
  click(n){n=typeof n==='string'?$(n):n;assert(!n.disabled,'disabled '+(n.id||n.textContent));n.click();page.clean()},
  frame(ms=1000/60){clock.now+=ms;const f=clock.frames;clock.frames=[];for(const [,fn] of f)fn(clock.now)},
  timers(){for(let n=0;clock.timers.size&&n<100;n++){const t=[...clock.timers.values()];clock.timers.clear();for(const f of t)f()}},
  key(type,code,o={}){let stopped=false;for(const f of listeners[type]||[])f({code,preventDefault(){stopped=true},...o});return stopped},
  down(id,pointerId=1){$(id).fire('pointerdown',{pointerId})},up(id,pointerId=1){$(id).fire('pointerup',{pointerId})},
  cards:()=>$('cards').children.filter(n=>n.tagName==='ARTICLE'),card:id=>page.cards().find(n=>n.dataset.id===id),
  part(id,verb){page.pick(C.SUBCATEGORY_ORDER[M.byId[id].subcategory].categoryId);const n=page.card(id)||assert.fail('no card '+id),b=n.children.at(-1);assert.equal(b.textContent,verb,id);page.click(b)},
  pick(cat){page.click($('cats').children.find(n=>n.dataset.cat===cat))},
  build:()=>JSON.parse(decodeURIComponent($('tuneLink').href.split('#build=')[1])),slips:()=>JSON.parse(storage.getItem(STORE)||'{"slips":[]}').slips,
  clean(){const t=body.textContent;assert.doesNotMatch(t,/NaN|undefined|Infinity|\[object|\bnull\b/,/.{0,60}(NaN|undefined|Infinity|\[object|\bnull\b).{0,20}/.exec(t)?.[0]);const ids=body.all().map(n=>n.id).filter(Boolean);assert.equal(new Set(ids).size,ids.length,'duplicate id')}};
 page.clean();assert($('message').hidden||hash,$('message').textContent);return page;
}
const link=o=>'#build='+encodeURIComponent(JSON.stringify(o)),starter=(p,id)=>p.click(p.$('starters').children.find(n=>n.dataset.key===id));
/** Drives like a player: watches the bulbs and the shift button, and holds pedals. react is seconds after green, negative for a red light. */
function drive(p,{burn=3,react=.1,grind=false}={}){
 const clutch=p.$('driveMode').value==='clutch',pro=p.$('treeMode').value==='pro',on=id=>/\bon\b/.test(p.$(id).className),lit=[];
 if(burn){p.click('burnoutBtn');assert.equal(p.$('race').className,'burnout');p.down('gasBtn',1);const cold=parseFloat(p.$('readTemp').textContent);for(let i=0;i<burn*60;i++)p.frame();assert(parseFloat(p.$('readTemp').textContent)>cold+20,'burnout must heat the tires');}
 p.click('stageBtn');p.down('gasBtn',1);if(clutch)p.down('clutchBtn',2);
 let n=0,since=null;const go=()=>clutch?p.up('clutchBtn',2):p.down('shiftUpBtn',3);
 for(;p.$('race').className!=='running';n++){
  assert(n<400,'never launched');p.frame();
  const now=['bulb1','bulb2','bulb3','bulbGreen','bulbRed'].filter(on).join();if(now&&now!==lit.at(-1))lit.push(now);
  if(p.$('race').className==='tree'){since=since==null?0:since+1;if(since/60>=(pro?.4:1.5)+react-1e-9)go()}
 }
 for(n=0;p.$('race').className==='running';n++){
  assert(n<2500,'never finished');
  if(/ready/.test(p.$('shiftUpBtn').className)){if(clutch&&!grind)p.down('clutchBtn',2);p.down('shiftUpBtn',3);if(clutch&&!grind)p.up('clutchBtn',2)}
  p.frame();
 }
 assert.equal(p.$('race').className,'done');p.clean();return lit;
}
/** The same setup, straight through the shared modules. */
function direct(config,{preset='prepped_strip',seed=1,tune={},race={},weather={}}={}){
 const d=S.fromRaceLab(R,M,config,race),rig=S.buildRig(d.chassisInfo,config.parts.map(id=>M.byId[id]),tune);return {d,rig,track:S.generateTrack(preset,seed,weather)};
}
function replayed(p,x){
 const {opts,calls}=p.log.at(-1),s=S.createInteractiveSession(x.d,x.rig,x.track,opts);for(const [k,...a] of calls)s[k](...a);
 return s.snapshot().result||assert.fail('the repeated pass did not finish');
}

// ---------- parts ----------
test('opens on the NA V8 starter, and the four starters show the $27,500 budget',()=>{
 const p=open(),keys=p.$('starters').children;assert.equal(keys.length,5);assert.equal(p.$('car').options.length,104);assert.equal(C.starterBudgetCheck(M.D).ok,true);
 STARTERS.forEach(([id,price,label],i)=>{
  if(i)p.click(keys[i]);assert(keys[i].textContent.startsWith(label)&&keys[i].textContent.includes('$'+us(price)),keys[i].textContent);assert.equal(keys[i].attrs['aria-pressed'],'true');
  assert.equal(p.build().car,id);assert.equal(p.$('budgetCost').textContent,'$'+us(price)+' car + $0 parts');assert.equal(p.$('budgetLeft').textContent,'$'+us(27500-price)+' left of $27,500');
  const x=R.setup(stock(id)).x;assert.equal(p.$('crankHp').textContent,us(x.crankHp)+' hp');assert.equal(p.$('wheelHp').textContent,us(x.wheelHp)+' hp');
 });
 p.click(keys[4]);const b=p.build();assert.deepEqual({car:b.car,engine:b.engine,parts:b.parts,mode:b.mode,boost:b.boost},DRAG,'the stored list is still what the parts bench finds');
 assert.match(p.$('crankHp').textContent,/^1,01[67] hp$/);assert.equal(p.$('partCount').textContent,'20');assert.match(p.$('budgetLeft').textContent,/over \$27,500 · test freely/);
});
test('ten categories in shop order, with simple parts before complex ones',()=>{
 const p=open();assert.deepEqual(p.$('cats').children.map(n=>n.dataset.cat),C.CATEGORIES.map(c=>c.id));
 p.$('cats').children.forEach((n,i)=>assert(n.textContent.startsWith(C.CATEGORIES[i].label)));
 for(const id of ['compat','all']){
  if(id==='all')p.click('compatBtn');let total=0;
  for(const group of C.groupCatalogParts(catalog)){
   p.pick(group.id);const shown=p.cards().map(n=>n.dataset.id),want=group.parts.map(q=>q.id).filter(q=>shown.includes(q));assert.deepEqual(shown,want,group.id);if(id==='all')assert.equal(shown.length,group.parts.length);
   total+=shown.length;const last={};
   for(const n of p.cards()){
    const q=M.byId[n.dataset.id],rank=C.complexityOf(q),slot=q.subcategory+'|'+(q.slot||'');assert(rank>=(last[slot]||0),q.id);last[slot]=rank;
    assert.equal(n.children[0].children[0].textContent,q.name);assert.equal(n.children[0].children[1].textContent,'$'+us(q.price));assert.equal(n.children[1].children[0].textContent,C.complexityLabel(rank));assert(n.children[2].textContent.trim().length>3,q.id+' needs an effect line');
   }
   // Type headings come once each, in the shared subcategory order.
   assert.equal(p.$('cards').children.filter(n=>n.tagName==='H3').length,new Set(shown.map(q=>M.byId[q].subcategory)).size);
  }
  if(id==='all')assert.equal(total,295);
 }
});
test('Compatible only is on by default and agrees with core/fitment.js',()=>{
 const F=require('../../core/fitment.js'),known=new Set();
 for(const c of [...STARTERS.map(s=>stock(s[0])),DRAG,stock('mazda_rx_7_fd3s_1993')]){
  const p=open(link(c));assert.equal(p.$('compatBtn').attrs['aria-pressed'],'true');const good=new Set();
  for(const {id} of C.CATEGORIES){p.pick(id);for(const n of p.cards()){assert(['ok','installed'].includes(n.dataset.kind),n.dataset.id);good.add(n.dataset.id)}}
  p.click('compatBtn');let red=0,idle=0;
  for(const {id} of C.CATEGORIES){
   p.pick(id);
   for(const n of p.cards()){
    const q=M.byId[n.dataset.id],k=n.dataset.kind;assert.equal(good.has(q.id),k==='ok'||k==='installed',q.id);
    const words={installed:'Installed',ok:/Fits|Replaces current/,amber:'Amber: no effect',red:'Red: incompatible'}[k];assert.match(n.children[1].children[1].textContent,typeof words==='string'?new RegExp(words):words);
    if(k==='red'){red++;assert(n.children.at(-1).disabled&&n.children[3].textContent.length>8,q.id)}if(k==='amber'){idle++;assert(n.children[3].textContent.length>8)}
    // The same verdict from the shared fitment module, for parts that do not displace anything.
    if(k!=='installed'&&F.validateBuild){const next=M.swap(c,[q.id]);if(next.parts.length===c.parts.length+1)known.add(k)}
   }
  }
  assert(red>20&&idle>0);
 }
 assert(known.has('ok')&&known.has('red'));
});
test('install, swap and remove act at once and update power, cost, counts and orphans',()=>{
 const p=open(),price=id=>M.byId[id].price;let c=stock(STARTERS[0][0]);
 const agrees=what=>{const x=R.setup(c).x,cost=c.parts.reduce((a,id)=>a+price(id),0);assert.deepEqual(p.build().parts,c.parts,what);assert.equal(p.$('crankHp').textContent,us(x.crankHp)+' hp',what);assert.equal(p.$('budgetCost').textContent,'$19,500 car + $'+us(cost)+' parts');assert.equal(p.$('partCount').textContent,String(c.parts.length))};
 p.part('exhaust_axle_back','Install');c=M.swap(c,['exhaust_axle_back']);agrees('install');assert.match(p.$('toast').textContent,/^Installed Axle-Back Exhaust\./);assert.equal(p.card('exhaust_axle_back').dataset.kind,'installed');
 const badge=p.$('cats').children.find(n=>n.dataset.cat==='exhaust').children[0];assert(!badge.hidden&&badge.textContent==='1');
 p.part('exhaust_3in_cat_back','Swap');c=M.swap(c,['exhaust_3in_cat_back']);agrees('swap');assert.equal(c.parts.length,1);assert.match(p.card('exhaust_axle_back').textContent,/Replaces current.*Now fitted: Cat-Back Exhaust/);
 // A wastegate needs a turbo, so it leaves with it.
 p.part('turbo_kt_55_pro_mod_lite','Install');p.part('turbo_50mm_external_wastegate','Install');c=M.swap(M.swap(c,['turbo_kt_55_pro_mod_lite']),['turbo_50mm_external_wastegate']);agrees('turbo');
 p.part('turbo_kt_55_pro_mod_lite','Remove');c=M.remove(c,['turbo_kt_55_pro_mod_lite']);agrees('orphan');assert.equal(c.parts.length,1);assert.match(p.$('toast').textContent,/Also removed .*Wastegate/);
 // The preview on a card is the change the engine then reports.
 p.click('tabParts');let gains=0;
 for(const cat of ['air_intake','exhaust','internals']){
  p.pick(cat);p.timers();const was=R.setup(c).x.crankHp;
  for(const n of p.cards().filter(n=>n.dataset.kind==='ok')){const by=R.setup(M.swap(c,[n.dataset.id])).x.crankHp-was,say=n.children[2].children[0].textContent;assert.equal(say,Math.abs(by)<.5?' · no peak power change by itself':' · '+(by<0?'−':'+')+Math.abs(by).toFixed(1)+' hp on this build',n.dataset.id);if(by>=.5)gains++}
 }
 assert(gains>3,gains+' parts add power');
 p.click('resetBtn');c=stock(STARTERS[0][0]);agrees('reset');assert(p.$('resetBtn').disabled);
 // Names are typed as text, and the clock never moved.
 assert.equal(p.clock.now,0);
});
test('search spans every category, and the type menu narrows a long one',()=>{
 const p=open();p.$('search').value='coilover';p.$('search').oninput();assert(p.cards().length>=4&&p.cards().every(n=>/coilover/i.test(n.textContent)));assert(p.$('cats').children.every(n=>n.attrs['aria-pressed']==='false'));
 p.$('search').value='<img src=x>';p.$('search').oninput();assert.equal(p.cards().length,0);assert.match(p.$('cards').textContent,/No part matches/);
 p.pick('power_adder');const all=p.cards().length;p.set('partType','single_turbo');assert(p.cards().length>5&&p.cards().length<all&&p.cards().every(n=>M.byId[n.dataset.id].subcategory==='single_turbo'));p.pick('cooling');assert.equal(p.$('partType').value,'');
});
for(const part of [0,1])test('every combustion car loads, lists parts and draws, part '+(part+1)+' of 2',()=>{
 const p=open();for(const [i,o] of p.$('car').options.entries()){if(i%2!==part)continue;p.set('car',o.value);assert(p.$('message').hidden,o.value+' '+p.$('message').textContent);assert(p.cards().length>0,o.value);p.click('camStrip');p.click('camClose');p.click('camAuto');p.click('burnoutBtn');p.down('gasBtn');for(let k=0;k<6;k++)p.frame();p.click('stopBtn')}
});

// ---------- race ----------
for(const [mode,tree,ai] of [['tap','sportsman','club'],['clutch','pro','rookie'],['clutch','sportsman','pro']])test('burnout, tree and a full '+mode+' pass on a '+tree+' tree against the '+ai+' rival',()=>{
 const p=open('',{calm:mode==='tap'});starter(p,'drag');p.set('preset','club_strip');for(const [id,v] of [['driveMode',mode],['treeMode',tree],['aiMode',ai]])p.set(id,v);assert.equal(p.$('clutchBtn').textContent,mode==='tap'?'BRAKE':'CLUTCH');
 draws=0;const lit=drive(p);assert.deepEqual(lit.slice(0,tree==='pro'?1:3),tree==='pro'?['bulb1,bulb2,bulb3']:['bulb1','bulb2','bulb3']);
 const x=direct(DRAG,{preset:'club_strip'}),r=replayed(p,x),s=p.slips()[0];
 assert.deepEqual([s.et,s.rawEt,s.sixty,s.rt,s.trap],[r.et,r.rawEt,r.sixtyFt,r.reactionTime,r.trap]);assert.deepEqual(s.events,r.runInfo.patchEvents);assert(!r.foul&&r.reactionTime>=.05&&r.reactionTime<.2);
 // The rival is the shared solver's own opponent in the same car.
 const seeds=[0,1,2,3].map(i=>1+997*i),rival=seeds.map(seed=>S.runAiOpponent(x.d,x.rig,x.track,{skill:ai,seed,...(ai==='rookie'?{driver:false}:{})})).find(a=>a.reactionTime===s.ai.rt);assert(rival);assert.equal(s.ai.et,rival.pass.et);
 const margin=rival.totalTime-(r.reactionTime+r.et);assert.equal(s.margin,margin);assert.equal(p.$('outcome').textContent,margin>=0?'WIN':'LOSS');assert(p.$('margin').textContent.includes(f3(Math.abs(margin))+' s'));
 assert.deepEqual(p.$('resultTiles').children.map(n=>n.children[0].textContent),[f3(r.et),f3(r.sixtyFt),f3(r.reactionTime),r.trap.toFixed(1)]);assert(!p.$('result').hidden&&p.$('pads').hidden);assert(draws>5e4);
 assert(r.shiftGrades.length>2&&!r.shiftGrades.includes('grind'));console.log('   ',mode,tree,ai,'ET',f3(r.et),'60 ft',f3(r.sixtyFt),'RT',f3(r.reactionTime),p.$('outcome').textContent,f3(margin));
});
test('red light is a foul and a loss, and Stop returns to idle',()=>{
 const p=open();p.set('aiMode','rookie');drive(p,{burn:0,react:-.2});assert.equal(p.$('outcome').textContent,'RED LIGHT FOUL');assert.match(p.$('margin').textContent,/before green\. The rookie rival wins/);assert.equal(p.slips()[0].outcome,'FOUL');
 p.click('slipBtn');assert.equal(p.dl('best')['Best ET'],'No pass yet','a foul is no personal best');p.click('tabRace');
 p.click('againBtn');assert.equal(p.$('race').className,'burnout');p.click('stopBtn');assert.equal(p.$('race').className,'idle');
});
test('solo has no rival, and a bad shift costs time',()=>{
 const p=open();p.set('aiMode','solo');drive(p);assert.equal(p.$('outcome').textContent,'RUN COMPLETE');assert.equal(p.slips()[0].ai,null);
 p.set('driveMode','clutch');drive(p);const clean=p.slips()[0].et;p.click('againBtn');p.click('stopBtn');drive(p,{grind:true});assert(p.slips()[0].et>clean);
});
test('win and loss both happen, with the margin measured from green',()=>{
 const seen=new Set();for(const [ai,react] of [['rookie',.02],['pro',.6]]){const p=open();p.set('aiMode',ai);drive(p,{react});const s=p.slips()[0];seen.add(s.outcome);assert(Math.abs(s.margin-(s.ai.total-s.rt-s.et))<1e-12)}
 assert.deepEqual([...seen],['WIN','LOSS']);
});
test('SHIFT + glows only when the car can pull the next gear, not on wheelspin alone',()=>{
 const p=open(),x=direct(stock(STARTERS[0][0])),q=x.d.setup;p.click('stageBtn');p.down('gasBtn',1);
 while(!/on/.test(p.$('bulbGreen').className))p.frame();p.down('shiftUpBtn',2);p.up('shiftUpBtn',2);let waited=0,glow=null;
 for(let i=0;i<240&&!glow;i++){p.frame();const mph=parseFloat(p.$('readMph').textContent);if(/SPINNING, WAIT/.test(p.$('rpm').textContent)){waited++;assert.equal(p.$('leds').className,'spin');assert(!/ready/.test(p.$('shiftUpBtn').className))}if(/ready/.test(p.$('shiftUpBtn').className))glow=mph}
 assert(waited>10,'the stock tires spin first');assert(glow>10,'glowed at '+glow+' mph');
});
test('sliding GAS down eases the throttle, and S does the same on a keyboard',()=>{
 const p=open(),gas=p.$('gasBtn'),passes=()=>p.log.at(-1).calls.filter(c=>c[0]==='step').at(-1)[2].throttle;
 p.click('burnoutBtn');gas.fire('pointerdown',{pointerId:1,clientY:300});p.frame();assert.equal(passes(),1);assert.equal(gas.textContent,'GAS');
 for(const [y,want] of [[345,.6],[390,.2],[900,.2],[250,1]]){gas.fire('pointermove',{pointerId:1,clientY:y});p.frame();assert.equal(passes(),want);assert.equal(gas.textContent,want<1?'GAS '+want*100+'%':'GAS')}
 gas.fire('pointermove',{pointerId:7,clientY:390});p.frame();assert.equal(passes(),1,'another finger does not move the pedal');gas.fire('pointerup',{pointerId:1});p.frame();assert.equal(passes(),0);
 p.key('keydown','KeyW');p.key('keydown','KeyS');p.frame();assert.equal(passes(),.6);p.key('keyup','KeyS');p.frame();assert.equal(passes(),1);p.key('keyup','KeyW');p.frame();assert.equal(passes(),0);
});
test('auto-cut shows the close-up for 1.6 s, then the strip, and manual cameras hold',()=>{
 const p=open();starter(p,'drag');assert.equal(p.$('view').dataset.camera,'strip');p.click('stageBtn');p.down('gasBtn');const cams=[];
 for(let i=0,t=0;p.$('race').className!=='done'&&i<900;i++){p.frame();const run=p.$('race').className==='running';if(p.$('race').className==='tree'&&/on/.test(p.$('bulbGreen').className))p.down('shiftUpBtn',2);if(run)cams.push(p.$('view').dataset.camera);if(/ready/.test(p.$('shiftUpBtn').className)&&run)p.down('shiftUpBtn',2)}
 const cut=cams.indexOf('strip');assert(Math.abs(cut/60-1.6)<.05,'cut at '+cut/60);assert(cams.slice(0,cut).every(c=>c==='close')&&cams.slice(cut).every(c=>c==='strip'));
 p.click('camClose');assert.equal(p.$('view').dataset.camera,'close');p.click('camStrip');assert.equal(p.$('view').dataset.camera,'strip');p.click('camAuto');
});
test('slow-mo replay scrubs, plays at three speeds and draws finite frames in both cameras',()=>{
 const p=open('',{calm:false});starter(p,'drag');drive(p);draws=0;
 for(const camera of ['camAuto','camClose','camStrip']){p.click(camera);for(let t=0;t<=1600;t+=25){p.$('scrub').value=t;p.$('scrub').oninput();assert(p.$('replayClock').textContent.startsWith((t/1000).toFixed(3)))}}
 assert(draws>4e4);p.clean();
 for(const [id,rate] of [['speed20',.2],['speed50',.5],['speed100',1]]){p.$('scrub').value=0;p.$('scrub').oninput();p.click(id);p.click('playBtn');p.frame();for(let i=0;i<10;i++)p.frame(20);assert.equal(parseFloat(p.$('replayClock').textContent),Number((.2*rate).toFixed(3)),id);p.click('playBtn');assert.equal(p.$('playBtn').textContent,'Play')}
 p.click('replayBtn');p.frame();for(let i=0;i<200;i++)p.frame(50);assert(p.$('replayClock').textContent.startsWith('1.600'));assert.equal(p.$('playBtn').textContent,'Play');
});
for(const [kind,car] of [['a front-drive','honda_civic_type_r_fk8_2017'],['an all-wheel-drive','nissan_gt_r_r35_2009']])test(kind+' car replays its launch',()=>{
 const p=open('',{calm:false});{draws=0;p.set('car',car);p.click('tabRace');drive(p);p.click('camClose');for(let t=0;t<=1600;t+=100){p.$('scrub').value=t;p.$('scrub').oninput()}assert(draws>1e4);p.clean()}
});
test('keyboard drives a pass, is ignored while typing, and leaving the tab stops the pass',()=>{
 const p=open();p.key('keydown','KeyB');assert.equal(p.$('race').className,'burnout');assert(p.key('keydown','KeyW'));for(let i=0;i<90;i++)p.frame();assert(parseFloat(p.$('readTemp').textContent)>35);
 p.key('keydown','KeyR');assert.equal(p.$('race').className,'wait');for(let i=0;i<300&&!/on/.test(p.$('bulbGreen').className);i++)p.frame();p.key('keydown','KeyE');assert.equal(p.$('race').className,'running');p.frame();p.frame();
 for(let i=0;i<60;i++)p.frame();const rolling=parseFloat(p.$('readMph').textContent);assert(rolling>5,'rolling at '+rolling);assert(p.key('keydown','Space'),'Space must not press a button');assert(/held/.test(p.$('clutchBtn').className));for(let i=0;i<30;i++)p.frame();assert(parseFloat(p.$('readMph').textContent)<rolling);
 for(const f of p.listeners.blur)f();assert(!/held/.test(p.$('gasBtn').className+p.$('clutchBtn').className));
 p.click('tabParts');assert.equal(p.$('race').className,'idle');assert.match(p.$('toast').textContent,/stopped/);p.key('keydown','KeyB');assert.equal(p.$('race').className,'idle');
 p.click('tabRace');p.$('car').focus();p.key('keydown','KeyB');assert.equal(p.$('race').className,'idle');p.$('car').blur();p.key('keydown','KeyB',{ctrlKey:true});assert.equal(p.$('race').className,'idle');
});
test('the nitrous pedal appears with a kit and adds power only while held',()=>{
 const p=open();assert(p.$('nosBtn').hidden);p.part('nitrous_dry_75_shot','Install');p.click('tabRace');assert(!p.$('nosBtn').hidden);p.set('aiMode','solo');
 drive(p);const dry=p.slips()[0].et;p.click('againBtn');p.click('stopBtn');p.key('keydown','KeyB');p.click('stopBtn');
 const go=p.down;p.down=(id,n)=>{go(id,n);if(id==='shiftUpBtn')go('nosBtn',9)};drive(p);assert(p.slips()[0].et<dry-.1);
});
test('sound is off by default and a missing or broken audio engine is harmless',()=>{
 const p=open();assert.equal(p.$('soundBtn').attrs['aria-pressed'],'false');p.click('soundBtn');assert.equal(p.$('soundBtn').textContent,'Sound on');p.g.AudioContext=class{constructor(){throw Error('no device')}};p.click('burnoutBtn');p.down('gasBtn');for(let i=0;i<5;i++)p.frame();p.click('stopBtn');p.click('soundBtn');
});

// ---------- slips ----------
test('slips persist, personal bests follow car and surface, and history clears on a second tap',()=>{
 const storage=memory(),p=open('',{storage});drive(p,{react:.3});p.click('slipBtn');const first=p.slips()[0];assert.equal(p.dl('best')['Best ET'],f3(first.et)+' s');assert.equal(p.dl('best')['Best 60 ft'],f3(first.sixty)+' s');
 assert.equal(p.$('slipRows').children[6].children[1].textContent,f3(first.et));assert.equal(p.$('slipRows').children[6].children[2].textContent,f3(first.rawEt));assert.equal(p.$('slipEvents').children.length,first.events.length);
 const tags={hook:'[HOOK]',spin:'[SPIN]',hop:'[HOP]',seam_bump:'[SEAM]',wheelie_bar:'[BARS]',shift:'[SHIFT]'};first.events.forEach((e,i)=>assert(p.$('slipEvents').children[i].textContent.startsWith(tags[e.kind])));assert(first.events.every((e,i,a)=>!i||e.time>=a[i-1].time));
 p.part('tires_drag_radial_275','Install');p.click('tabRace');drive(p);const quick=p.slips()[0];assert(quick.et<first.et);p.click('slipBtn');assert.equal(p.dl('best')['Best ET'],f3(quick.et)+' s');
 p.set('preset','street');p.click('tabSlips');assert.equal(p.dl('best')['Best ET'],'No pass yet');
 const q=open('',{storage});q.click('tabSlips');assert.equal(q.$('history').children.length,2);assert.equal(q.dl('best')['Best ET'],f3(quick.et)+' s');q.click(q.$('history').children[1].children[0]);assert.equal(q.$('slipTitle').textContent,'Time slip');
 q.click('clearBtn');assert.equal(q.$('history').children.length,2);q.click('clearBtn');assert.equal(q.$('history').children.length,0);assert.equal(storage.getItem(STORE),null);assert(!q.$('slipEmpty').hidden);
});
test('broken or blocked storage never stops the page',()=>{
 const good={at:'x',car:CAMARO,preset:'street',et:12,rawEt:12.2,sixty:null,times:{},rawTimes:{},events:[{kind:'spin',time:1,feet:2,detail:'<img src=x onerror=1>'}],outcome:'constructor',ai:{skill:'<b>'}};
 for(const bad of ['{','[]','null','{"slips":{}}',JSON.stringify({slips:[null,1,{et:9},{...good,car:'__proto__'},{...good,events:[{kind:'toString'}]}],best:[1,['a'],[2,{et:3}]]})]){const p=open('',{storage:memory({[STORE]:bad})});p.click('tabSlips');assert.equal(p.$('history').children.length,0)}
 const p=open('',{storage:memory({[STORE]:JSON.stringify({slips:[good]})})});p.click('tabSlips');assert.equal(p.$('history').children.length,1);assert(p.$('slipEvents').textContent.includes('<img src=x'));
 const q=open('',{storage:'blocked'});drive(q);q.click('slipBtn');assert.equal(q.$('history').children.length,1);assert(!q.$('storeNote').hidden);
});

// ---------- tune ----------
test('sliders reach the solver, and locked ones say which part they need',()=>{
 const p=open();const {rig}=direct(stock(STARTERS[0][0]),{tune:{frontReboundClicks:9,rearBumpClicks:9,rearReboundClicks:9,antiSquatPct:120,wheelieBarHeightIn:5}});
 for(const k of Object.keys(S.TUNE_LIMITS)){const n=p.$('tune-'+k);assert.equal(n.disabled,rig.locked.includes(k),k);if(n.disabled)assert.match(n.parent.textContent,/Fit|fitted/)}
 for(const k of ['stageSec','boost','launchRpm','shiftRpm'])assert(p.$('tune-'+k).disabled,k);assert.match(p.$('tune-launchRpm').parent.textContent,/This ECU locks launch rpm\. Fit the ECU Unlock/);assert.match(p.$('tune-boost').parent.textContent,/no turbo/);
 p.set('car','honda_civic_type_r_fk8_2017');assert.match(p.$('tune-wheelieBarHeightIn').parent.textContent,/RWD cars only/);assert.match(p.$('tune-boost').parent.textContent,/ECU locks the boost target/);
 starter(p,'drag');for(const k of [...Object.keys(S.TUNE_LIMITS),'stageSec','boost','launchRpm','shiftRpm'])assert(!p.$('tune-'+k).disabled,k);
 for(const [k,v] of [['tirePsi',16],['antiSquatPct',120],['stageSec',2],['boost',14],['launchRpm',3000],['shiftRpm',6000]])p.set('tune-'+k,v);
 const b=p.build(),c={...DRAG,boost:14,tune:{launchRpm:3000,shiftRpm:6000}};assert.equal(b.boost,14);assert.deepEqual(b.tune,c.tune);assert.equal(b.suspension.stageSec,2);assert.equal(p.$('crankHp').textContent,us(R.setup(c).x.crankHp)+' hp');
 const x=direct(c,{tune:{tirePsi:16,antiSquatPct:120},race:{launchRpm:3000,shiftAt:6000,stageSec:2}});p.click('runBatch');const s=S.runVariants(x.d,x.rig,'prepped_strip',[1,2,3,4,5]).stats;
 assert.deepEqual(p.dl('batchStats'),{'Best ET':f3(s.bestEt)+' s','Median ET':f3(s.medianEt)+' s','Worst ET':f3(s.worstEt)+' s',Spread:f3(s.etSpread)+' s',Grade:s.consistencyGrade});
 p.click('driver');assert.equal(p.$('batchStats').children.length,0,'a stale summary must go');p.click('runBatch');assert.equal(p.dl('batchStats')['Best ET'],f3(S.runVariants(x.d,x.rig,'prepped_strip',[1,2,3,4,5],{driver:false}).stats.bestEt)+' s');
 p.click('tabRace');drive(p);const r=replayed(p,x);assert.equal(p.slips()[0].et,r.et);assert.equal(r.launchRpm,3000);
 // A new tire starts at its own pressure.
 p.part('tires_drag_radial_275','Swap');assert.equal(p.build().suspension.tirePsi,undefined);assert.equal(p.$('tune-tirePsi').value,'18');p.click('resetTune');assert.equal(p.build().tune,undefined);assert.equal(p.build().boost,18);
});
test('five surfaces and any seed match generateTrack, and bad seeds are refused',()=>{
 const p=open();p.click('tabTune');assert.deepEqual(p.$('preset').options.map(o=>o.value),PRESETS);
 for(const preset of PRESETS)for(const seed of [1,77]){p.set('preset',preset);p.set('seed',seed);const t=S.generateTrack(preset,seed);assert(p.$('ribbonNote').textContent.startsWith(t.patches.length+' patches'));assert(p.$('ribbonNote').textContent.endsWith(t.baseGrip.toFixed(2)));assert(p.$('weather').textContent.includes(Math.abs(t.windMph).toFixed(1)+' mph'))}
 for(const bad of ['1.5','-2','','9e15']){p.$('seed').value=bad;p.$('seed').onchange();assert(!p.$('message').hidden);assert.equal(p.build().suspension.trackSeed,77)}p.click('newSeed');assert(p.$('message').hidden&&p.build().suspension.trackSeed!==77);
});

// ---------- links ----------
test('build links round-trip and work on the other benches',()=>{
 const a=open();starter(a,'drag');for(const [k,v] of [['preset','street'],['seed',900],['tune-tirePsi',12.5],['tune-stageSec',1.5],['tune-boost',15],['tune-launchRpm',3100]])a.set(k,v);a.click('driver');
 const b=open('#'+a.$('selfLink').href.split('#')[1]);assert.deepEqual(b.build(),a.build());assert.equal(b.$('crankHp').textContent,a.$('crankHp').textContent);assert.deepEqual(b.build().suspension,{tirePsi:12.5,stageSec:1.5,driver:false,surfacePreset:'street',trackSeed:900});assert.match(b.$('notice').textContent,/^Build loaded from the link/);
 for(const [id,file] of [['tuneLink','07-tuning/CINDER-07-tuning'],['raceLink','08-racing/CINDER-08-racing'],['suspLink','08-suspension/CINDER-08-suspension']]){const [f,h]=a.$(id).href.split('#');assert.equal(f,'../'+file+'.html');assert(fs.existsSync(path.join(here,f)));assert.equal(h,a.$('selfLink').href.split('#')[1])}
 assert(R.run(a.build(),{launch:3100}).et<12);
 b.g.location.hash=link(stock(STARTERS[3][0]));for(const f of b.listeners.hashchange)f();assert.equal(b.build().car,STARTERS[3][0]);
});
test('bad links are refused; misfits, locked settings and odd values are dropped and named',()=>{
 for(const bad of ['#build=%7Bbad','#build=%E0%A4%A','#build=null',link({car:'__proto__',parts:[],mode:'protected'}),link({...DRAG,parts:'x'}),link({...DRAG,engine:'nope'}),link({...DRAG,tune:[1]}),link({...DRAG,suspension:'x'}),link({...DRAG,boost:1e9}),'#build='+'a'.repeat(30000)]){const p=open(bad);assert.match(p.$('message').textContent,/^Could not load the build link\. /,bad.slice(0,50));assert.equal(p.build().car,STARTERS[0][0])}
 const civic=stock('honda_civic_type_r_fk8_2017'),p=open(link({...civic,parts:['suspension_wheelie_bars','<img src=x>','tires_drag_radial_275','tires_full_drag_slick_rear_315','intake_dry_panel_filter','turbo_manifold_cast'].filter(id=>id!=='intake_dry_panel_filter'),tune:{launchRpm:3000,note:'<b>',lambda:.02},suspension:{tirePsi:500,antiSquatPct:120,surfacePreset:'__proto__',trackSeed:1.5,'<i>':1}})),said=p.$('notice').textContent;
 assert.deepEqual(p.build().parts,['tires_drag_radial_275']);for(const w of [/Dropped unknown parts: <img src=x>, turbo_manifold_cast/,/Dropped parts: .*Drag Slicks?.*slot already used.*Wheelie Bars/i,/Ignored engine settings: note/,/Locked by this ECU or gearbox, so not used: .*launchRpm/,/Limited tirePsi to 36/,/No hardware for: Anti-squat/,/Ignored suspension settings: .*trackSeed.*surfacePreset.*<i>/])assert.match(said,w);
 assert.equal(p.$('tune-tirePsi').value,'36');
});

// ---------- real browser ----------
const SIZES=[[390,844],[320,720],[844,390],[1280,900]];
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
   const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),P=(m,p)=>send(m,p,sessionId),size=width+'x'+height,touch=width<1000;
   for(const d of ['Runtime','Log','Network','Page'])await P(d+'.enable');
   await P('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});await P('Emulation.setTouchEmulationEnabled',{enabled:touch,maxTouchPoints:5});
   const run=async f=>{const r=await P('Runtime.evaluate',{expression:'('+f+')()',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value},sleep=ms=>new Promise(r=>setTimeout(r,ms));
   const ready=async(what,test,tries=300)=>{for(let i=0;i<tries;i++){if(await run(test))return;await sleep(50)}throw Error('timed out: '+what)};
   await P('Page.navigate',{url:pathToFileURL(bundle).href});await ready('load',"()=>document.querySelectorAll('.card').length>5");
   const shot=async(name,full=true)=>{if(!process.env.SHOTS)return;const {cssContentSize:z}=await P('Page.getLayoutMetrics');const r=await P('Page.captureScreenshot',full?{captureBeyondViewport:true,clip:{x:0,y:0,width,height:Math.min(z.height,2600),scale:1}}:{});fs.writeFileSync(path.join(process.env.SHOTS,name+'-'+width+'.png'),Buffer.from(r.data,'base64'))};
   let targets=0;
   const check=async what=>{
    const r=await run(`()=>{const shown=n=>n.getClientRects().length,all=[...document.querySelectorAll('select,input,button,a')].filter(shown),name=n=>(n.id||n.className)+':'+n.textContent.slice(0,24);
     const small=all.filter(n=>{const b=n.getBoundingClientRect(),min=n.classList.contains('pedal')?54:n.closest('.card')?48:44;return b.height<min-.1||b.width<43.9}).map(name);
     const wide=[...document.querySelectorAll('body *')].filter(n=>shown(n)&&!n.closest('.cats')&&(n.getBoundingClientRect().right>innerWidth+1||n.scrollWidth>n.clientWidth+1&&!['SELECT','INPUT','OPTION'].includes(n.tagName)&&!['carPill','parts'].includes(n.id)&&getComputedStyle(n).display!=='inline')).map(name);
     return {scroll:document.documentElement.scrollWidth,inner:innerWidth,small,wide,targets:all.length}}`);
    assert(r.scroll<=r.inner,size+' '+what+' overflows '+JSON.stringify(r));assert.deepEqual(r.small,[],size+' '+what+' small targets');assert.deepEqual(r.wide,[],size+' '+what+' wide elements');targets+=r.targets;
   };
   const painted=`const painted=id=>{const c=document.getElementById(id),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();for(let i=0;i<d.length;i+=16)seen.add(d[i]<<16|d[i+1]<<8|d[i+2]);if(seen.size<40)throw Error('blank '+id+' '+seen.size)};`,$='const $=id=>document.getElementById(id);';
   await check('race');await run(`()=>{${painted}painted('view')}`);await shot('race');
   // All pedals of a phone in portrait fit on the first screen, next to the picture.
   const low=await run(`()=>Math.max(...[...document.querySelectorAll('.pedal')].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect().bottom))`);
   for(const [tab,at] of [['tabParts','parts'],['tabTune','tune'],['tabSlips','slips']]){await run(`()=>{${$}$('${tab}').click()}`);await check(at);await shot(at)}
   await run(`()=>{${$}$('tabParts').click();$('compatBtn').click()}`);
   for(let i=0;i<10;i++){await run(`()=>{document.querySelectorAll('#cats button')[${i}].click()}`);await check('category '+i)}
   const cols=await run(`()=>getComputedStyle(document.getElementById('cards')).gridTemplateColumns.split(' ').length`);assert.equal(cols,width>=900?2:1);await shot('all');
   await run(`()=>{${$}$('compatBtn').click();[...document.querySelectorAll('#starters button')].at(-1).click();document.querySelectorAll('#cats button')[8].click()}`);await check('drag parts');await shot('drag');
   for(const preset of PRESETS)await run(`()=>{${$}${painted}$('tabTune').click();$('preset').value='${preset}';$('preset').dispatchEvent(new Event('change'));painted('ribbon')}`);
   await run(`()=>{${$}$('preset').value='club_strip';$('preset').dispatchEvent(new Event('change'));$('runBatch').click()}`);await check('tune drag');await shot('tuned');
   // A real pass: real touches on phones, real keys on the desktop, watched through the page.
   await run(`()=>{${$}$('tabRace').click();$('aiMode').value='club';$('aiMode').dispatchEvent(new Event('change'))}`);
   const mid=async b=>run(`()=>{const r=document.getElementById('${b}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,bottom:r.bottom}}`),held=new Map();
   const down=async(b,key)=>{if(!touch){await P('Input.dispatchKeyEvent',{type:'keyDown',code:key,key});return}const {x,y}=await mid(b);held.set(b,{x,y,id:b==='gasBtn'?1:2});await P('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[...held.values()]})};
   const up=async(b,key)=>{if(!touch){await P('Input.dispatchKeyEvent',{type:'keyUp',code:key,key});return}const lifted=held.get(b);held.delete(b);await P('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[lifted]})};
   await run(`()=>{${$}$('burnoutBtn').click()}`);const seen=await mid('gasBtn');assert(seen.bottom<=height,size+' gas pedal is below the screen at '+seen.bottom);
   await down('gasBtn','KeyW');await ready('hot tires',"()=>parseFloat(document.getElementById('readTemp').textContent)>75");await shot('burnout',false);await check('burnout');
   await run(`()=>{${$}$('stageBtn').click()}`);await ready('tree',"()=>document.getElementById('bulb2').className.includes('on')");await shot('tree',false);await ready('green',"()=>document.getElementById('bulbGreen').className.includes('on')",600);
   await down('shiftUpBtn','KeyE');await up('shiftUpBtn','KeyE');await ready('launch',"()=>document.getElementById('race').className==='running'");await sleep(450);assert(await run("()=>document.getElementById('gasBtn').className.includes('held')"),size+' GAS let go when another finger lifted');await shot('launch',false);let shots=0,frames=await run("()=>{let n=0;const f=()=>{n++;window.__n=n;requestAnimationFrame(f)};f();window.__t=performance.now()}");
   for(let i=0;i<900;i++){const s=await run(`()=>{${$}return [$('race').className,$('shiftUpBtn').className,parseFloat($('readMph').textContent)]}`);if(s[0]==='done')break;if(/ready/.test(s[1])){await down('shiftUpBtn','KeyE');await up('shiftUpBtn','KeyE')}if(s[2]>70&&!shots){shots=1;await shot('strip',false);await check('running');const b=(await mid('gasBtn')).bottom;assert(b<=height,size+' the pedals end below the screen at '+b)}await sleep(15);assert(i<899,'no finish')}
   await up('gasBtn','KeyW');const fps=await run("()=>window.__n/(performance.now()-window.__t)*1000");await check('result');await shot('result');
   const out=await run(`()=>{${$}const s=JSON.parse(localStorage.getItem('${STORE}')).slips[0];return {outcome:$('outcome').textContent,margin:$('margin').textContent,et:s.et,rt:s.rt,feet:s.events.length}}`);assert(['WIN','LOSS'].includes(out.outcome)&&out.et>8&&out.et<14,JSON.stringify(out));
   await run(`()=>{${$}${painted}for(const c of ['camClose','camStrip'])for(const t of [0,300,800,1600]){$(c).click();$('scrub').value=t;$('scrub').dispatchEvent(new Event('input'));painted('view')}$('camAuto').click()}`);
   await run(`()=>{${$}$('slipBtn').click()}`);await check('slip');await shot('slip');
   if(width===1280){
    // Follow the links into the real pages next door.
    const links=await run("()=>['tuneLink','raceLink','suspLink','selfLink'].map(i=>document.getElementById(i).href)"),sent=JSON.parse(decodeURIComponent(links[0].split('#build=')[1]));
    for(const [url,car] of links.map((u,i)=>[u,i])){await P('Page.navigate',{url:'about:blank'});await P('Page.navigate',{url});await ready('bench '+car,"()=>document.readyState==='complete'&&!!document.getElementById('car')?.value");const r=await run("()=>({car:document.getElementById('car').value,bad:document.getElementById('message')?.hidden===false?document.getElementById('message').textContent:document.getElementById('importWarning')?.textContent||'',back:(document.getElementById('raceLink')||document.getElementById('race')||document.getElementById('tuneLink'))?.href||''})");assert.equal(r.car,sent.car);assert.equal(r.bad,'')}
    console.log('PASS links open in 07-tuning, 08-racing, 08-suspension and here with',sent.parts.length,'parts');
   }
   assert.deepEqual(errors,[]);assert(requests.every(u=>u.startsWith('file:')||u.startsWith('data:')||u.startsWith('blob:')||u==='about:blank'),requests.join());
   console.log('PASS browser',size,'4 tabs, no console errors, no overflow, no network,',targets,'targets measured; pedals end at',Math.round(low)+'px;',touch?'touch':'keyboard','pass',f3(out.et),out.outcome+',',Math.round(fps),'fps');
   await send('Target.closeTarget',{targetId});
  }
  await send('Browser.close').catch(()=>{});
 }finally{if(child.exitCode===null){await new Promise(r=>{child.once('exit',r);setTimeout(r,3000).unref()});if(child.exitCode===null)child.kill()}}
}
/* The tests share nothing, so each runs in its own process, a few at a time. The four browser sizes follow together once the processor is free, because they drive in real time.
   --test i runs one test, --size i one browser size. */
async function one(i){
 const [name,fn]=tests[i],t=performance.now();
 try{await fn();console.log('PASS',name,'('+Math.round(performance.now()-t)+' ms)')}catch(e){console.log('FAIL',name,'\n'+String(e.stack).slice(0,1500));process.exitCode=1}
}
async function all(){
 const real=process.argv.includes('--browser'),jobs=tests.map((_,i)=>['--test',i]),count=jobs.length+(real?SIZES.length:0);let good=0;
 const run=args=>new Promise(ok=>{let out='';const c=spawn(process.execPath,[__filename,...args.map(String)]);c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);c.on('close',code=>{process.stdout.write(out);ok(code===0)})});
 const worker=async()=>{while(jobs.length)if(await run(jobs.shift()))good++};
 await Promise.all(Array.from({length:Math.max(1,Math.min(8,os.availableParallelism()-2))},worker));
 if(real)good+=(await Promise.all(SIZES.map((_,i)=>run(['--size',i])))).filter(Boolean).length;else console.log('Browser check skipped. Add --browser to run it.');
 if(good===count)console.log('ALL PASS ·',tests.length,'tests'+(real?' and '+SIZES.length+' browser sizes':''));else{console.log('FAILED',count-good,'of',count);process.exitCode=1}
}
const arg=k=>{const i=process.argv.indexOf(k);return i>0?Number(process.argv[i+1]):null};
(arg('--test')!=null?one(arg('--test')):arg('--size')!=null?browser([SIZES[arg('--size')]]):all()).catch(e=>{console.error('FAIL browser\n'+String(e.stack).slice(0,1500));process.exitCode=1});
