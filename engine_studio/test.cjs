'use strict';
// Deterministic model checks and an offline DOM harness. Run with Node 20+.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const page=fs.readFileSync('Cinder-Engine-Studio.html','utf8'),source=page.split('<script>')[1].split('</script>')[0];
let local=null,files=[],interval,clock=0;
function boot(){
 const el={},views=[],callbacks={},values={},buttons=[];
 class E{
   constructor(id='',dataset={}){Object.assign(this,{id,dataset,disabled:false,value:'',hidden:false,textContent:'',options:[]})}
   set innerHTML(v){this.markup=v;parse(v)}
   get innerHTML(){return this.markup}
   setAttribute(k,v){this[k]=v}
   scrollIntoView(){} remove(){} closest(){return this}
   click(){if(this.disabled)return;if(this.download)files.push(this.download);if(this.onclick)this.onclick({target:this});callbacks.click({target:this})}
 }
 function parse(s){
  for(let [,attrs] of s.matchAll(/<[a-zA-Z0-9]+\b([^>]*?)>/g)){
   let id=attrs.match(/\bid="([^"]+)"/)?.[1],view=attrs.match(/data-view="([^"]+)"/)?.[1],v=attrs.match(/data-v="([^"]+)"/)?.[1];
   if(id){el[id]=new E(id);if(id==='chart'){el[id].value='power';el[id].options=['power','air','fuel','stress','spark'].map(value=>({value}))}}
   if(view)views.push(new E('',{view}));
   if(v)values[v]=new E('',{dec:attrs.match(/data-dec="(\d)"/)?.[1]||'0',u:''})
  }
 }
 parse(page.split('<script>')[0]);
 const document={getElementById(k){assert.ok(el[k],'Missing '+k);return el[k]},createElement(){return new E()},body:{appendChild(){}},querySelectorAll(q){return q==='[data-view]'?views:buttons},querySelector(q){return values[q.split('"')[1]]},addEventListener(k,fn){callbacks[k]=fn}};
 class DateSim extends Date{static now(){return clock}}
 const sandbox={document,assert,console,window:{scrollTo(){}},localStorage:{getItem(){return local},setItem(k,v){local=v}},clearTimeout(){},setTimeout(){},clearInterval(){interval=undefined},setInterval(f){interval=f;return 1},advance(){clock+=8100;interval()},Date:DateSim,confirm(){return true},URL,Blob,click:id=>el[id].click(),fire:(kind,ds,value='',id='')=>callbacks[kind]({target:Object.assign(new E(id,ds),{value})}),files};
 const ctx=vm.createContext(sandbox);
 vm.runInContext(source,ctx);
 return code=>vm.runInContext(code,ctx)
}
let run=boot();
run(`
assert.ok(valid(db));assert.equal(Object.keys(CAT).length,159);assert.equal(ids.length,32);
let total=0,tested=new Set();
for(let i of ids){
 let q=fresh(i),t=sweep(q),e=t.g.e;
 assert.ok(validState(q));assert.ok(Math.abs(t.hp.hp-e.hp)<.01,e.label+' hp '+t.hp.hp);assert.ok(Math.abs(t.tq.tq-e.tq)<.01,e.label+' torque');
 assert.ok(!t.first,'factory overloaded '+e.label);
 for(let v of t.rows)assert.ok(Math.abs(v.hp-v.tq*v.n/5252)<.00001);
 s=q;panel='short';tab='limits';refresh();
 for(let k of ['data','shift','flow','geometry','limits']){if(e.ev&&['flow','geometry'].includes(k))continue;tab=k;graph()}
 for(let pair of sections){panel=pair[0];controls()}
 for(let mode of (e.ev?['factory']:installModes)){
   let x=fresh(i);x.mode=mode;x.swap=!e.ev&&!e.rot;x.parts.ecu=e.ev?-1:72;x.boost=11;normalize(x);
   for(let k of keys)for(let j of matches(x,k)){
    let z=clone(x);setPart(z,k,j);
    assert.ok(validState(z),'state '+i+' '+mode+' '+k+' '+j);
    let w=sweep(z);assert.ok(w.rows.every(px=>Number.isFinite(px.hp)&&px.hp>=0&&Number.isFinite(px.max.use)),'output '+i+' '+k);
    tested.add(j);total++
   }
 }
}
console.log('All 32 factory profiles match advertised hp and torque within 0.01. No stock overloads.');
console.log('Compatible single-item sweeps',total,'unique upgrades in base pass',tested.size);
for(let i=0;i<8;i++){
 let q=preset(i);assert.ok(validState(q));let t=sweep(q);console.log(i,describe(q),t.hp.hp.toFixed(1),t.tq.tq.toFixed(1),t.worst.k,t.worst.use.toFixed(3));
 let hot=finish(t);assert.ok(validState(hot));assert.ok(hot.heat.coolant>=q.heat.coolant);
}
let countSweeps=0;
for(let family of [156,169])for(let b of [-1,...seq(103,107)])for(let p of [-1,...seq(84,90)])for(let r of [-1,...seq(91,95)])for(let a of [-1,...seq(96,102)]){
 let z=fresh(family);z.swap=true;z.parts.block=b;z.parts.piston=p;z.parts.rod=r;z.parts.crank=a;
 z.parts.ecu=72;z.rpm=9000;z.bore=maxBore(z);if(p!==86){z.mode='turbo';z.boost=12}normalize(z);
 let w=sweep(z);
 assert.ok(validState(z));assert.ok(Number.isFinite(w.hp.hp));assert.ok(Math.abs(w.rows[70].force/w.rows[50].force-16/9)<.0001);
 countSweeps++
}
console.log('Bottom-end sweeps',countSweeps);
`);
run(`
function dispatch(ds){fire('click',ds)}
function changeKey(key,value){fire('change',{key},String(value))}
function partKey(key,value){fire('change',{part:key},String(value))}
function slide(key,value){fire('input',{slide:key},String(value))}
s=preset(0);db.shelf={};panel='short';tab='limits';refresh();
const testStart=clone(s);
assert.equal(o.g.e.i,156);assert.equal(o.worst.k,'crank');assert.ok(o.worst.use>1);
const hp0=o.hp.hp;click('hint');assert.ok(offer.s);click('fitBtn');assert.equal(o.hp.hp,hp0);
assert.ok(db.pin);assert.equal(db.pin.parts.crank,-1);dispatch({pack:'1'});assert.equal(o.hp.hp,hp0);assert.ok(o.worst.use<1);
dispatch({pack:'2'});assert.equal(o.hp.hp,hp0);assert.ok(o.worst.use<1);
dispatch({pack:'0'});assert.ok(o.worst.use>1);
dispatch({section:'tune'});dispatch({tune:'manual'});slide('timing',1);slide('fuelMap:1',-1);slide('gear',2);slide('boostMap:1',85);assert.equal(s.boostMap[1],85);
dispatch({section:'roll'});changeKey('rarity',5);changeKey('mods:0',5);changeKey('mods:1',4);changeKey('mods:2',3);slide('serial',123);const varied=o.hp.hp;changeKey('blueprint',1);let nominal=o.hp.hp;
assert.notEqual(varied,nominal);slide('serial',456);assert.equal(o.hp.hp,nominal);assert.ok(valid(db));
dispatch({view:'guide'});assert.equal(chapters.length,20);
fire('change',{vote:'SIM-01'},'Keep');fire('input',{note:'SIM-01'},'ok');assert.equal(db.reviews['SIM-01'].note,'ok');assert.equal(db.events.length,1);
dispatch({view:'bench'});click('enter');assert.equal(db.balance,14750);assert.ok(db.visit);
partKey('crank',102);assert.equal(s.parts.crank,-1);
dispatch({pack:'1'});assert.equal(s.parts.crank,97);click('run');assert.ok(runTimer);advance();assert.ok(!runTimer);assert.equal(db.history.length,1);assert.equal(db.history[0].results.hp,sweep(db.history[0].state).hp.hp);
let firstHeat=s.heat.coolant;click('run');advance();assert.ok(firstHeat<s.heat.coolant);assert.equal(db.balance,14750);assert.equal(db.pulls,2);
click('enter');assert.ok(!db.visit);click('enter');assert.equal(db.balance,14500);click('enter');
dispatch({view:'log'});dispatch({baseline:'0'});dispatch({restore:'1'});assert.equal(db.pin.rpm,s.rpm);assert.equal(o.hp.hp,db.history[1].results.hp);
click('cool');click('repair');assert.equal(s.health.rod,100);
click('save');click('csv');assert.equal(files.length,2);assert.ok(valid(db));
const prev=legacy({parts:[-1,-1,-1,-1,111,-1,5,43,55,59],condition:[100,100,100,100],family:0,swap:false,bore:0,limit:6200,boost:9,heat:0,roll:0});assert.ok(validState(prev));
console.log('Workshop, dyno visits, heat, snapshots, decisions and exports passed.');
`);
run=boot();run(`
assert.equal(db.history.length,2);assert.equal(db.balance,14500);assert.equal(db.reviews['SIM-01'].status,'Keep');
for(let [mode,partKey,partID,compKey,compID] of [['blower','blower',27,'pulley',37],['blower','blower',32,'scoop',38]]){
 const q=fresh(169);q.mode=mode;q.parts[partKey]=partID;q.parts[compKey]=compID;normalize(q);assert.ok(validState(q));assert.ok(sweep(q).hp.hp>0);assert.equal(q.parts[compKey],compID)
}
let c=preset(4),nit=sweep(c);assert.ok(nit.rem<1);c.fill=0;assert.ok(sweep(c).rows.every(x=>x.shot===0));c.fill=100;c.parts.injector=54;c.parts.bottle=41;assert.ok(sweep(c).events['Nitrous inhibited']);
let x=preset(2);assert.equal(count(x,'turbo'),2);let pair=sweep(x);x.twins=false;assert.notEqual(sweep(x).hp.hp,pair.hp.hp);
x.twins=true;x.parts.valve=-1;let noValve=sweep(x);assert.equal(pair.hp.hp,noValve.hp.hp);assert.ok(noValve.recovery>pair.recovery);
x=fresh(169);x.parts.crank=99;normalize(x);assert.equal(x.parts.crank,-1);x.swap=true;x.parts.crank=101;normalize(x);assert.equal(build(x).st,102);
let y=preset(0);let k=sweep(y);let fit1=fit(k);assert.ok(fit1.after<1);assert.equal(fit1.s.parts.crank,96);
for(let i=0;i<8;i++){
 const q=preset(i);let t=sweep(q);for(let j=0;j<12;j++)t=sweep(finish(t));assert.ok(t.s.heat.coolant>88);assert.ok(t.s.heat.oil>92);assert.ok(validState(t.s)); 
}
console.log('Cross-system tests passed, including two additional conditional catalog items. ID 114 is bundled.');
`);
run(`
let startPack=preset(0),rec=fullFit(sweep(startPack));
assert.equal(rec.spent,2100);assert.ok(rec.next.use<1);
assert.equal(sweep(rec.s).hp.hp,sweep(startPack).hp.hp);
for(let i of ids){
 let a=fresh(i);normalize(a);assert.ok(validState(a));let b=finish(sweep(a));assert.ok(validState(b));
}
for(let i=0;i<8;i++){
 s=preset(i);refresh();for(let section of sections){panel=section[0];controls();recalc()}
 for(let k of Object.keys(channel)){ $('chart').value=k;recalc();assert.ok(!$('plot').innerHTML.includes('NaN'))}
}
console.log('Preview channels, UI panels and complete fit passed.');
`)
