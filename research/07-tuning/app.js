/* CINDER 07 · Tuning and diagnostics dyno lab. Page controller only: no physics and no scaling here.
   One build and tune go through RaceLab.setup (ImpactLab + CinderEngine). The dyno sweeps the engine that setup returns,
   and RaceLab.run drives the quarter mile with the same one. CinderTuning decides what may change and explains the result. */
(()=>{
'use strict';
const M=ImpactLab.make(DATA,Sim,CinderEngine),R=RaceLab.make(M,Sim),T=CinderTuning,E=M.E;
const $=id=>document.getElementById(id);
const hot='#ff8053',mint='#70e6c3',amber='#edbd77',coral='#ff5a5a',cyan='#66d9ff',sub='#a6b3be';
const SHOWCASE=['toyota_supra_turbo_a80_1993','chevrolet_camaro_ss_6th_gen_2016','bmw_335i_e92_2007','mazda_rx_7_fd3s_1993'];
const SLOTS=[['ecu','ECU'],['induction','Power adder'],['boost_controller','Boost controller'],['wastegate','Wastegate'],['blower_pulley','Blower pulley'],
 ['fuel_type_kit','Fuel kit'],['injectors','Injectors'],['fuel_pump','Fuel pump'],['intercooler','Intercooler'],['transmission','Transmission'],
 ['final_drive','Final drive'],['nitrous_system','Nitrous'],['nitrous_controller','Nitrous controller']];
const TABS=['Basic','Fuel','Spark','Boost','Launch','Trans','Nitrous'];
// Settings RaceLab reads that core/tuning.js still marks as "saved only".
const RACE_READS=['antiLag','flatShift','tractionControl','transbrake','gearRatios','finalDrive'];
const NO_SHOT=20000,TIRE_M=.33;   // the largest start rpm RaceLab accepts, so the kit never sprays; RaceLab's tyre radius
const TAGS={INJECTOR_LIMIT:'FUEL',PUMP_LIMIT:'FUEL',KNOCK_RETARD:'KNOCK',KNOCK:'KNOCK',BOOST_CUT:'BOOST',BOOST_CREEP:'BOOST',COMPRESSOR_FLOW:'FLOW',AIRFLOW_CEILING:'FLOW',
 EXHAUST_BACKPRESSURE:'FLOW',DRIVE_OVERSPEED:'DRIVE',BLOWER_PRESSURE:'DRIVE',BLOWER_HEAT:'DRIVE',HEAT_TRIM:'HEAT',HEAT_UNPROTECTED:'HEAT',IGNITION_LIMIT:'HEAT',NITROUS_INHIBITED:'NOS',BOTTLE_EMPTY:'NOS'};

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const num=(x,d=0)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(x,d=0)=>(Number(x.toFixed(d))>0?'+':'')+num(Number(x.toFixed(d))+0,d);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const show=v=>v==null?'off':Array.isArray(v)?v.map(show).join(' / '):typeof v==='boolean'?(v?'on':'off'):typeof v==='number'?num(v,Number.isInteger(v)?0:2):String(v);
/** Element builder. Text always goes through textContent, so catalog names are never parsed as HTML. */
function el(tag,props={},...kids){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){
  if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k==='data')Object.assign(n.dataset,v);
  else if(k.startsWith('aria-')||k==='role'||k==='for'||k==='scope'||k==='inputmode')n.setAttribute(k,v);else n[k]=v;
 }
 n.append(...kids.filter(k=>k!=null));
 return n;
}
const tag=(text,tone='')=>el('span',{class:'tag '+tone,text});
const carName=c=>c.year_start+' '+c.make+' '+c.model;
const slotOf=p=>M.slotKey(p),inSlot=(cfg,slot)=>cfg.parts.find(id=>slotOf(M.byId[id])===slot);
const catalog=M.D.parts.filter(p=>!p.bench);
const tierFor=unlock=>Math.min(...catalog.filter(p=>p.subcategory==='ecu'&&p.unlocks.includes(unlock)).map(p=>p.ecu_tier));

// ---------- state ----------
// c.mode only satisfies RaceLab.validate. The real mode always follows the tune's protection setting: see raceBuild.
let c,raw={},V,view,pin=null,timed=false,anim=null,cursor=null,table=false,timer=null,dragged=null,panelFor=null;

/** The player's tune in the form RaceLab reads. Only settings this build may change, so nothing locked is sent. */
function raceTune(res){
 const ch=res.caps.channels,t=res.tune,changed=new Set(res.activeOverrides.map(o=>o.channel)),out={};
 for(const k of ['map','lambda','fuelMap','timing','sparkMap','protect'])if(ch[k].unlocked)out[k]=t[k];
 for(const k of ['boostMap','antiLag','flatShift','transbrake','gearRatios','finalDrive'])if(ch[k].unlocked&&changed.has(k))out[k]=t[k];
 if(ch.tractionControl.unlocked&&t.tractionControl)out.tractionControl=100;   // RaceLab wants a strength from 0 to 100
 return out;
}
function raceBuild(cfg,res){
 const t=res.tune,h=res.caps.hardware,b={car:cfg.car,engine:cfg.engine,parts:[...cfg.parts],mode:t.protect?'protected':'override',boost:h.turbo?t.boost:null};
 if(h.nitrousSystem)b.nos=t.nitrousOn?t.nitrousRpm:NO_SHOT;
 for(const k of ['sets','combos'])if(cfg[k]===false)b[k]=false;
 return b;
}
/** RaceLab accepts a slightly narrower range than core/tuning.js for two settings. */
function raceSafe(t){
 const out={...t};
 if(Array.isArray(out.boostMap)&&out.boostMap.every(Number.isFinite))out.boostMap=out.boostMap.map(v=>Math.max(30,v));
 if(Number.isFinite(out.finalDrive))out.finalDrive=Math.min(5.5,out.finalDrive);
 return out;
}
function solve(cfg,tuneIn){
 const res=T.resolveTune(M.D,cfg,raceSafe(tuneIn)),rb=raceBuild(cfg,res),rt=raceTune(res),t=res.tune;
 const ch=R.setup(rb,{tune:rt}),x=ch.x,top=Math.min(x.rpm,t.revLimit),set=k=>res.activeOverrides.some(o=>o.channel===k);
 const shiftHi=Math.max(ch.minShift,Math.min(ch.maxShift,t.revLimit-50));
 const launch=clamp(Math.round(set('launchRpm')?t.launchRpm:ch.autoLaunch),ch.minLaunch,ch.maxLaunch);
 const shiftAt=clamp(Math.round(set('shiftRpm')?t.shiftRpm:ch.autoShift),ch.minShift,shiftHi);
 const pass=R.run(rb,{tune:rt,launch,shiftAt,surface:'strip'});
 // The strip engine, plus the three settings only the dyno can show: pull gear, boost by gear and nitrous-off rpm.
 // resolveTune has already reported locked settings, and ImpactLab's own competition-map request is not the player's.
 const g={...x.g,tune:{...x.g.tune,gear:t.gear,boostMap:[...t.boostMap],nitrous_off:res.engineTune.nitrous_off,locked:[]}};
 return {res,rb,rt,ch,x,top,launch,shiftAt,shiftHi,pass,g,sweep:E.sweep(g,{rpm:top,load:x.load})};
}
/** One dyno result, steady or timed: rows with wheel power and load, peaks, and the diagnosis of those same rows. */
function analyse(v,rows,kind){
 const {g,x,rb}=v,best=k=>rows.reduce((a,r)=>r[k]>a[k]?r:a),hp=best('hp'),tq=best('tq');
 const over=kind==='sweep'&&x.creepPsi>0?{...g,tune:{...g.tune,boost:x.boost+x.creepPsi}}:null;   // loads are judged at wastegate overshoot, as in ImpactLab
 const weakest=Math.min(...Object.values(x.drive)),events={};
 for(const r of rows)for(const f of r.guard)if(!(f in events))events[f]=r.n;
 const extra=rows.map(r=>{
  const l=Object.entries(M.loads(rb,g,over?E.point(over,r.n,{load:x.load}):r)).reduce((a,[k,s])=>s.use>a.use?{k,use:s.use}:a,{k:null,use:0});
  return {wheelHp:M.delivery(r,x.hold,x.efficiency).wheelHp,capHp:M.delivery(r,x.hold,x.efficiency).hp,part:l,drive:r.tq/weakest,fuel:Math.max(r.duty,r.pumpDuty)};
 });
 const result={rows,peakHp:hp.hp,peakHpRpm:hp.n,peakTq:tq.tq,peakTqRpm:tq.n,peakBoost:Math.max(...rows.map(r=>r.psi)),redline:g.red,events};
 return {kind,result,rows,extra,wheelHp:Math.max(...extra.map(e=>e.wheelHp)),diag:T.diagnoseSweep(g,result,{load:x.load})};
}

// ---------- coach: engine findings plus ImpactLab strength and driveline checks ----------
function benchFindings(v,a){
 const {x,rb,rt,res}=v,out=[],label=k=>ImpactLab.LABEL[k]||'Part',rpm=n=>num(n)+' rpm';
 const add=(tag,severity,lostHp,measured,threshold,unit,n,message,suggestion,cost)=>out.push({cost,tag,severity,lostHp,measured,threshold,unit,rpm:n,message,suggestion});
 if(!['none','override'].includes(x.action)){
  const free=R.setup({...rb,mode:'override'},{tune:rt}).x,w=free.w.use>1?free.w:x.limit||x.w,did=[];
  if(x.rpm<x.g.red)did.push('the rev limit to '+rpm(x.rpm));
  if(res.tune.nitrousOn&&x.nos>res.tune.nitrousRpm)did.push(x.shotOff?'nitrous to off':'the nitrous start to '+rpm(x.nos));
  if(x.ask!=null&&x.boost<x.ask-.05)did.push('boost from '+num(x.ask,1)+' to '+num(x.boost,1)+' psi');
  if(x.load<100)did.push((x.g.m==='blower'?'blower bypass flow to ':'throttle to ')+num(x.load)+'%');
  add('MECH','warning',Math.max(0,free.crankHp-x.crankHp),w.use*100,100,'% of safe load',w.n,
   label(w.k)+' would reach '+num(w.use*100)+'% of safe load at '+rpm(w.n)+' ('+(w.cause||'load').toLowerCase()+'). Protected mode set '+(did.join(', ')||'a lower output'),
   'Fit stronger '+label(w.k).toLowerCase()+' in the parts bench, or lower '+(x.g.m==='turbo'?'the boost target':'the rev limit'),'of peak power');
 }
 if(x.w.use>1.001)add('MECH','critical',0,x.w.use*100,100,'% of safe load',x.w.n,label(x.w.k)+' runs at '+num(x.w.use*100)+'% of safe load at '+rpm(x.w.n)+'. Override lets it',
  'Turn protection back on, lower output, or fit stronger '+label(x.w.k).toLowerCase());
 if(x.creepPsi>.05)add('BOOST','warning',0,x.creepPsi,0,'psi over target',a.result.peakHpRpm,'The wastegate cannot hold the target: boost can climb '+num(x.creepPsi,1)+' psi past it, so part loads are judged at '+num(x.effectiveBoost,1)+' psi','Fit a bigger wastegate, or lower the boost target');
 let worst=null;
 a.rows.forEach((r,i)=>{const lost=r.hp-a.extra[i].capHp;if(lost>.5&&(!worst||lost>worst.lost))worst={lost,r}});
 if(worst){
  const k=Object.keys(x.drive).find(k=>x.drive[k]===x.hold);
  add('DRIVE','warning',worst.lost,worst.r.tq,x.hold,'lb-ft',worst.r.n,'The engine makes '+num(worst.r.tq)+' lb-ft; the '+label(k).toLowerCase()+' carries '+num(x.hold)+' at '+rpm(worst.r.n),'Fit a stronger '+label(k).toLowerCase()+', or trim boost in the midrange');
 }
 return out;
}
/** Engine triggers keep the order core/tuning.js ranks them in. A bench finding goes above the first one that costs less. */
function findings(v,a){
 const list=a.diag.triggers.map(t=>({...t,tag:TAGS[t.code]||'INFO'}));
 for(const f of benchFindings(v,a)){const i=list.findIndex(t=>(t.lostHp||0)<f.lostHp);if(i<0||!f.lostHp)list.push(f);else list.splice(i,0,f)}
 return list;
}

// ---------- updates ----------
function message(text=''){$('message').textContent=text;$('message').hidden=!text}
function notice(title,items=[]){
 $('notice').hidden=!title;
 if(!title)return $('notice').replaceChildren();
 $('notice').replaceChildren(el('b',{text:title}),el('ul',{},...items.map(t=>el('li',{text:t}))),el('button',{type:'button',text:'Dismiss',onclick:()=>notice('')}));
}
/** Tries a build and tune. If the model rejects them the page keeps the last good state and says why. */
function apply(nextC,nextRaw){
 clearTimeout(timer);dragged=null;
 try{
  const v=solve(nextC,nextRaw),a=analyse(v,v.sweep.rows,'sweep');
  if(anim)cancelAnimationFrame(anim.frame);
  anim=null;c=nextC;raw=nextRaw;V=v;view=V.steady=a;message();render();return true;
 }catch(e){message(e.message);panelFor=null;if(V)refresh();return false}
}
const edit=(patch,later)=>{
 const next={...raw,...dragged,...patch};
 if(!later)return apply(c,next);
 dragged={...dragged,...patch};clearTimeout(timer);timer=setTimeout(()=>apply(c,next),70);   // dragging a slider
};
/** Fuel and timing only act on the manual map, so touching them selects it. */
const calibrate=(patch,later)=>edit({...patch,...(V.res.caps.channels.map.unlocked?{map:'manual'}:{})},later);
const channelName=k=>k==='nitrousOn'?'Nitrous':T.ECU_CHANNELS[k]?.label||k;

function swapPart(slot,id){
 if(id===(inSlot(c,slot)||''))return;
 const next=id?M.swap(c,[id]):M.remove(c,[inSlot(c,slot)]);
 try{R.validate(next)}catch(e){message(e.message);panelFor=null;return refresh()}
 const mig=T.migrateTuneOnSwap(M.D,c,next,raw),items=[],before=c;
 for(const k of mig.kept)items.push('✓ Kept: '+channelName(k.channel)+' '+show(k.value));
 for(const k of mig.adjusted)items.push('⚠ Adjusted: '+channelName(k.channel)+' '+show(k.from)+' → '+show(k.to)+'. '+k.reason);
 for(const k of mig.reverted.filter(r=>r.tuned))items.push('↺ Back to stock: '+channelName(k.channel)+' '+show(k.from)+' → '+show(k.to)+'. '+k.reason);
 const locked=mig.reverted.filter(r=>!r.tuned).map(r=>channelName(r.channel)),opened=mig.unlocked.map(u=>channelName(u.channel));
 if(opened.length)items.push('✓ Newly unlocked: '+opened.join(', '));
 if(locked.length)items.push('🔒 Now locked: '+locked.join(', '));
 const gone=before.parts.filter(p=>!next.parts.includes(p)&&slotOf(M.byId[p])!==slot);
 if(gone.length)items.push('Removed with it: '+gone.map(p=>M.byId[p].name).join(', '));
 if(slot==='nitrous_system'&&id&&!mig.tune.nitrousOn)items.push('Nitrous is off until you arm it.');
 if(!items.length)items.push('No tune settings were affected.');
 const carried=Object.fromEntries(mig.after.activeOverrides.map(o=>[o.channel,o.applied]));
 if(mig.tune.nitrousOn)carried.nitrousOn=true;
 if(raw.gear!=null)carried.gear=mig.tune.gear;
 if(apply(next,carried))notice((id?'Fitted '+M.byId[id].name:'Removed '+M.byId[inSlot(before,slot)].name),items);
}
function newCar(car,start){
 let next={car,engine:null,parts:[],mode:'protected'},tune={};
 if(start==='ready'){
  const kit=M.start(car,null,'turbo');
  if(kit){
   next.parts=kit.parts;
   for(const id of ['ecu_full_standalone_ecu','fuel_1700cc_injector_set','fuel_in_line_race_pump','drivetrain_final_drive_4_10'])if(M.fits(next,id))next=M.swap(next,[id]);
   tune={map:'street',boost:kit.boost};
  }
 }
 if(apply(next,tune))notice(start==='ready'&&!next.parts.length?'No turbo kit fits this car, so it starts as factory':'');
}

// ---------- #build= links ----------
function payload(){
 const o=Object.fromEntries(V.res.activeOverrides.map(a=>[a.channel,a.applied])),t=V.res.tune;
 const tune={...o,...V.rt};
 if(V.res.caps.hardware.nitrousSystem)tune.nitrousOn=t.nitrousOn;
 if(raw.gear!=null)tune.gear=t.gear;
 return {...V.rb,tune};
}
const encode=p=>'#build='+encodeURIComponent(JSON.stringify(p));
function importBuild(hash){
 const p=JSON.parse(decodeURIComponent(hash.slice(7)));
 R.validate(p);
 if(p.tune!=null&&(typeof p.tune!=='object'||Array.isArray(p.tune)))throw TypeError('Invalid tune');
 const items=[],bench=p.parts.filter(id=>M.byId[id].bench);
 if(bench.length)items.push('Bench-only parts removed: '+bench.map(id=>M.byId[id].name).join(', '));
 const next={car:p.car,engine:p.engine??null,parts:p.parts.filter(id=>!bench.includes(id)),mode:'protected'};
 for(const k of ['sets','combos'])if(p[k]===false)next[k]=false;
 const tune={...p.tune},caps=T.capabilities(M.D,next);
 if(typeof tune.tractionControl==='number')tune.tractionControl=tune.tractionControl>0;
 // Links from the older benches carry these at the top level.
 if(tune.boost==null&&p.boost!=null)tune.boost=p.boost;
 if(tune.protect==null&&p.mode==='override')tune.protect=false;
 if(p.tune==null&&caps.channels.map.unlocked)tune.map='competition';       // the map both benches use for a link without a tune
 if(caps.hardware.nitrousSystem){
  if(tune.nitrousOn==null)tune.nitrousOn=!(p.nos>=NO_SHOT);
  if(tune.nitrousRpm==null&&p.nos!=null&&p.nos<NO_SHOT)tune.nitrousRpm=p.nos;
 }
 const res=T.resolveTune(M.D,next,raceSafe(tune));
 for(const r of res.reverted)items.push('↺ '+channelName(r.channel)+' '+show(r.requested)+' → '+show(r.applied)+'. '+r.reason);
 for(const r of res.clamped)items.push('⚠ '+channelName(r.channel)+' '+show(r.requested)+' → '+show(r.applied)+'. '+r.reason);
 if(res.unknown.length)items.push('Ignored unknown settings: '+res.unknown.join(', '));
 const kept=Object.fromEntries(res.activeOverrides.map(o=>[o.channel,o.applied]));
 if(res.tune.nitrousOn)kept.nitrousOn=true;
 if(tune.gear!=null)kept.gear=res.tune.gear;
 if(!apply(next,kept))throw Error($('message').textContent);
 notice('Build loaded from the link',items.length?items:['✓ Every setting in the link is active.']);
}

// ---------- timed pull ----------
/** Redraw. A pull in progress is dropped first, so half a run is never shown as a result. */
function refresh(status){if(anim){cancelAnimationFrame(anim.frame);anim=null;view=V.steady}render(status)}
function startPull(){
 if(anim)return refresh('Pull aborted. Nothing was recorded.');
 if(dragged)apply(c,{...raw,...dragged});
 timed=true;
 const rows=E.ramp(V.g,{end:V.top,load:V.x.load}).rows,full=analyse(V,rows,'ramp'),began=performance.now();
 anim={frame:0};
 const tick=now=>{
  if(!anim)return;
  const t=(now-began)/1000,n=rows.findIndex(r=>r.time>t),done=n<0,count=done?rows.length:Math.max(2,n);
  if(done){anim=null;view=full;cursor=full.result.peakHpRpm;render();return}
  cursor=rows[count-1].n;
  view={...full,rows:rows.slice(0,count),extra:full.extra.slice(0,count)};
  drawDyno();scan();
  $('pullStatus').textContent='Pulling · '+num(cursor)+' rpm';
  anim.frame=requestAnimationFrame(tick);
 };
 view={...full,rows:rows.slice(0,2),extra:full.extra.slice(0,2)};
 $('modeSteady').setAttribute('aria-pressed','false');$('modeTimed').setAttribute('aria-pressed','true');
 $('pull').textContent='Abort pull';$('pin').disabled=$('csv').disabled=$('json').disabled=true;
 anim.frame=requestAnimationFrame(tick);
}

// ---------- charts ----------
function nice(lo,hi,n=4){
 const raw=(hi-lo)/n||1,p=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].find(m=>m*p>=raw)*p,out=[];
 for(let v=Math.ceil(lo/step)*step;v<=hi+step*1e-6;v+=step)out.push(Number(v.toFixed(6)));
 return out;
}
/** Stacked panels on one x axis. Two units never share a panel. */
function plot(canvas,{x0,x1,xUnit,panels,at=null,dots=true}){
 const w=canvas.clientWidth||340,h=canvas.clientHeight||240,dpr=globalThis.devicePixelRatio||1,g=canvas.getContext('2d');
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);g.scale(dpr,dpr);
 const L=44,Rr=10,B=24,gap=24,ph=(h-B-panels.length*gap)/panels.length,X=x=>L+(x-x0)/(x1-x0||1)*(w-L-Rr);
 g.font='11px system-ui,sans-serif';g.lineJoin='round';
 panels.forEach((p,i)=>{
  const top=gap+i*(ph+gap),Y=y=>top+ph-(y-p.y0)/(p.y1-p.y0||1)*ph;
  g.fillStyle=sub;g.textAlign='left';g.fillText(p.title,8,top-9);
  if(p.band){g.fillStyle='rgba(112,230,195,.13)';const a=Y(p.band[1]),b=Y(p.band[0]);g.fillRect(L,a,w-L-Rr,Math.max(2,b-a))}
  g.lineWidth=1;g.setLineDash([]);
  for(const y of nice(p.y0,p.y1,ph<90?2:4)){g.strokeStyle='#1d2a34';g.beginPath();g.moveTo(L,Y(y));g.lineTo(w-Rr,Y(y));g.stroke();g.fillStyle=sub;g.textAlign='right';g.fillText(num(y,Math.abs(y)<10&&y%1?2:0),L-6,Y(y)+4)}
  for(const r of p.refs||[]){g.strokeStyle=r.color;g.setLineDash(r.dash||[]);g.beginPath();g.moveTo(L,Y(r.y));g.lineTo(w-Rr,Y(r.y));g.stroke();g.setLineDash([]);g.fillStyle='#f2f5f6';g.textAlign='left';g.fillText(r.label,L+4,Y(r.y)-4)}
  g.save();g.beginPath();g.rect(L,top-2,w-L-Rr,ph+4);g.clip();
  for(const s of p.series){g.strokeStyle=s.color;g.lineWidth=s.width||2;g.globalAlpha=s.alpha||1;g.setLineDash(s.dash||[]);g.beginPath();s.pts.forEach(([x,y],j)=>j?g.lineTo(X(x),Y(y)):g.moveTo(X(x),Y(y)));g.stroke()}
  g.restore();g.globalAlpha=1;g.setLineDash([]);
  if(at!=null){
   g.strokeStyle='#8ba0b2';g.lineWidth=1;g.beginPath();g.moveTo(X(at),top);g.lineTo(X(at),top+ph);g.stroke();
   if(dots)for(const s of p.series.filter(s=>!s.pinned)){const q=s.pts.reduce((a,b)=>Math.abs(b[0]-at)<Math.abs(a[0]-at)?b:a);g.fillStyle='#0a1016';g.beginPath();g.arc(X(q[0]),Y(clamp(q[1],p.y0,p.y1)),6,0,7);g.fill();g.fillStyle=s.color;g.beginPath();g.arc(X(q[0]),Y(clamp(q[1],p.y0,p.y1)),4,0,7);g.fill()}
  }
 });
 g.fillStyle=sub;
 for(const x of nice(x0,x1,w<420?4:7)){const e=X(x);g.textAlign=e>w-34?'right':'center';g.fillText(num(x),e>w-34?w-Rr:e,h-7)}
 g.textAlign='left';g.fillText(xUnit,8,h-7);
}
const DASH=[6,4],DOT=[2,4],pct=x=>x*100;
/* Panels per channel. get(row, extra). An unpinned dash marks a target; the pinned run is always the long dash. */
const CHARTS={
 power:[{title:'Crank hp / lb-ft',zero:true,series:[['Crank hp',hot,r=>r.hp,0],['Torque lb-ft',mint,r=>r.tq,0]]}],
 boost:[{title:'psi',zero:true,min:5,series:[['Boost psi',cyan,r=>r.psi,1],['Target psi',amber,r=>r.req,1,DOT]]}],
 fuel:[{title:'λ',series:[['λ delivered',hot,r=>r.delivered,3],['λ requested',mint,r=>r.lambda,3,DOT]]},{title:'Duty %',zero:true,min:110,ref:true,series:[['Injectors %',amber,r=>pct(r.duty),0],['Fuel pump %',cyan,r=>pct(r.pumpDuty),0]]}],
 combustion:[{title:'Degrees',series:[['Timing vs factory °',hot,r=>r.advance,1],['Knock °',amber,r=>r.knock,1]]},{title:'Intake air °C',series:[['Intake air °C',cyan,r=>r.iat,0]]}],
 stress:[{title:'% of safe cap',zero:true,min:110,ref:true,series:[['Hardest-worked engine part %',hot,(r,e)=>pct(e.part.use),0],['Driveline torque %',mint,(r,e)=>pct(e.drive),0],['Fuel supply %',amber,(r,e)=>pct(e.fuel),0]]}]
};
const nearest=(rows,n)=>rows.reduce((b,r,i)=>Math.abs(r.n-n)<Math.abs(rows[b].n-n)?i:b,0);
function drawDyno(){
 const full=V.sweep.rows,i=nearest(view.rows,cursor),row=view.rows[i],legend=[];
 const panels=CHARTS[$('channel').value].map(p=>{
  const series=p.series.flatMap(([name,color,get,d,dash])=>{
   const line=v=>v.rows.map((r,j)=>[r.n,get(r,v.extra[j])]),out=[{pts:line(view),color,dash}];
   legend.push([name,color,num(get(row,view.extra[i]),d),dash]);
   if(pin)out.unshift({pts:line(pin.view),color,dash:DASH,width:1.5,alpha:.8,pinned:true});
   return out;
  });
  // Scale to the whole steady sweep too, so a timed pull does not rescale while it runs.
  const steady=V.steady.rows.flatMap((r,j)=>p.series.map(s=>s[2](r,V.steady.extra[j])));
  const all=[...series.flatMap(s=>s.pts.map(q=>q[1])),...steady].filter(Number.isFinite);
  let lo=p.zero?Math.min(0,...all):Math.min(...all),hi=Math.max(p.min||-Infinity,...all);
  const pad=Math.max((hi-lo)*.07,p.title==='λ'?.02:.5);
  return {title:p.title,series,y0:p.zero&&lo>=0?0:lo-pad,y1:hi+pad,refs:p.ref?[{y:100,label:'100% limit',color:coral}]:[]};
 });
 plot($('chart'),{x0:full[0].n,x1:Math.max(full.at(-1).n,pin?pin.view.rows.at(-1).n:0),xUnit:'rpm',panels,at:row.n});
 $('legend').replaceChildren(...legend.map(([name,color,value,dash])=>{const key=el('i');key.style.borderTopColor=color;if(dash)key.style.borderTopStyle='dotted';return el('span',{},key,name+' ',el('b',{text:value}))}),
  ...(pin?[(()=>{const key=el('i');key.style.borderTopStyle='dashed';return el('span',{},key,'Pinned run')})()]:[]));
 const input=$('cursor');input.min=view.rows[0].n;input.max=view.rows.at(-1).n;input.value=Math.round(row.n);
 input.setAttribute('aria-valuetext',num(row.n)+' rpm');$('cursorText').textContent=num(row.n)+' rpm';
}
function scan(){
 const i=nearest(view.rows,cursor),r=view.rows[i],e=view.extra[i],fuel=V.res.caps.hardware.fuel.stoich,d=T.diagnosePoint(V.g,r,{load:V.x.load}),afr=l=>num(T.lambdaToAfr(l,fuel),1);
 const cell=(k,v,wide)=>el('div',{class:wide?'wide':''},el('dt',{text:k}),el('dd',{text:v}));
 $('scan').replaceChildren(cell('RPM',num(r.n)),cell('Crank HP',num(r.hp,1)),cell('Wheel HP',num(e.wheelHp,1)),cell('Torque lb-ft',num(r.tq,1)),cell('Boost psi',num(r.psi,1)),cell('IAT °C',num(r.iat)),
  cell('λ requested',num(r.lambda,2)+' · '+afr(r.lambda)+' AFR'),cell('λ delivered',num(r.delivered,2)+' · '+afr(r.delivered)+' AFR'),cell('Timing / Knock / Retard °',num(r.advance,1)+' / '+num(r.knock,1)+' / '+num(r.retard,1)),
  cell('Injector / Pump duty',num(pct(r.duty))+'% / '+num(pct(r.pumpDuty))+'%'),cell('Exhaust psi',num(r.exhaustPsi,1)),cell('Hardest-worked part',e.part.k?ImpactLab.LABEL[e.part.k]+' '+num(pct(e.part.use))+'%':'—'),
  cell('Active guards',d.triggers.length?d.triggers.map(t=>'['+(TAGS[t.code]||'INFO')+'] '+(t.guard||t.message)).join(' · '):'None',true),cell('At this rpm',d.summary,true));
}

// ---------- controls ----------
const syncs=[];
const lockTags=ch=>[ch.ecuLocked&&!ch.mechanical?tag('🔒 ECU T'+tierFor(ch.requiredUnlock),'mute'):null,ch.hardwareLocked?tag('⚠ HW'):null].filter(Boolean);
/** Frame shared by every control: label, state badge, note. A locked channel stays visible with its reason. */
function frame(group,key,label,body,note,when=()=>true){
 const badge=el('span'),line=el('div',{class:'note'}),box=el('div',{class:'ctl',data:{channel:key}},el('div',{class:'head'},el('b',{text:label}),badge),body,line);
 $(group).append(box);
 return v=>{
  const ch=v.res.caps.channels[key==='nitrousOn'?'nitrousRpm':key];
  box.hidden=!when();box.className='ctl'+(ch.unlocked?'':' locked');
  badge.replaceChildren(...(ch.unlocked?[tag(ch.mechanical?'✓ BY HAND':'✓ ACTIVE','ok')]:lockTags(ch)));
  line.textContent=ch.unlocked?(ch.mechanical?ch.reason+'. ':'')+(note?note(v,ch):''):ch.reason;
  return ch;
 };
}
/** Slider plus number box. read(v, ch) gives { value, min, max }. */
function numberControl(group,key,label,{read,write,note,when,step}){
 const range=el('input',{type:'range','aria-label':label+' slider'}),box=el('input',{type:'number',inputmode:'decimal','aria-label':label}),sync=frame(group,key,label,el('div',{class:'slide'},range,box),note,when);
 const send=(input,later)=>{const v=Number(input.value);if(input.value===''||!Number.isFinite(v))return refresh();const lo=Number(box.min),hi=Number(box.max);(input===range?box:range).value=clamp(v,lo,hi);write(clamp(v,lo,hi),later)};
 range.oninput=()=>send(range,true);range.onchange=()=>send(range);box.onchange=()=>send(box);
 syncs.push(v=>{
  const ch=sync(v),s=read(v,ch),st=step||ch.step||1;
  for(const i of [range,box]){i.min=s.min??0;i.max=s.max??0;i.step=i===range?st:'any';i.value=s.value??'';i.disabled=!ch.unlocked}
 });
}
function toggleControl(group,key,label,note){
 const b=el('button',{type:'button','aria-label':label}),sync=frame(group,key,label,b,note);
 b.onclick=()=>edit({[key]:!V.res.tune[key]});
 syncs.push(v=>{const ch=sync(v),on=!!v.res.tune[key];b.disabled=!ch.unlocked;b.textContent=on?'On':'Off';b.setAttribute('aria-pressed',String(on))});
}
/** Four columns with a stepper above and below each value. */
function bandControl(group,key,label,{heads,read,write,step,min,max,note,when}){
 const cells=[0,1,2,3].map(i=>{
  const head=el('div'),input=el('input',{type:'number',inputmode:'decimal'}),more=el('button',{type:'button',text:'+'}),less=el('button',{type:'button',text:'−'});
  const set=v=>{const next=[...read(V)];next[i]=clamp(Number(v.toFixed(2)),min,max);write(next)};
  more.onclick=()=>set(read(V)[i]+step);less.onclick=()=>set(read(V)[i]-step);
  input.onchange=()=>input.value!==''&&Number.isFinite(Number(input.value))?set(Number(input.value)):refresh();
  return {head,input,more,less,box:el('div',{class:'cell'},head,more,input,less)};
 });
 const sync=frame(group,key,label,el('div',{class:'bands'},...cells.map(x=>x.box)),note,when);
 syncs.push(v=>{
  const ch=sync(v),h=heads(v),vals=read(v);
  cells.forEach((x,i)=>{
   x.head.replaceChildren(el('b',{text:h[i][0]}),el('small',{text:h[i][1]}));
   x.input.value=Number(vals[i].toFixed(2));x.input.min=min;x.input.max=max;x.input.step='any';
   x.input.setAttribute('aria-label',label+', '+h[i].join(' '));x.more.setAttribute('aria-label',label+' up, '+h[i][0]);x.less.setAttribute('aria-label',label+' down, '+h[i][0]);
   for(const b of [x.input,x.more,x.less])b.disabled=!ch.unlocked;
  });
 });
}
/* Guided sliders and the 4-band table are two views of one curve: whole-map offset + band values. */
const effective=(v,k)=>v.res.tune[k==='lambda'?'fuelMap':'sparkMap'].map(b=>b+v.res.tune[k]);
const fitShape=(bands,shape)=>{const v=Number(bands[T.GUIDED_SHAPES[shape].indexOf(1)].toFixed(2));return same(T.guidedToBands(v,shape),bands.map(b=>Number(b.toFixed(2))))?v:null};
let wanted='flat';   // the shape picked while both sliders sit at 0, where every shape looks the same
function shapeOf(v){
 const all=['lambda','timing'].map(k=>effective(v,k));
 return [wanted,...Object.keys(T.GUIDED_SHAPES)].find(s=>s!=='custom'&&all.every(b=>fitShape(b,s)!=null))||'custom';
}
const guidedValue=(v,k)=>{const s=shapeOf(v);return s==='custom'?v.res.tune[k]:fitShape(effective(v,k),s)};
function guidedPatch(k,value,shape){
 const mapKey=k==='lambda'?'fuelMap':'sparkMap';
 return shape==='custom'?{[k]:value}:shape==='flat'?{[k]:value,[mapKey]:[0,0,0,0]}:{[k]:0,[mapKey]:T.guidedToBands(value,shape)};
}
const manualNote=v=>v.res.tune.map==='manual'?'':' The '+v.res.tune.map+' map sets its own. Moving this selects Manual.';
const lambdaAt=(v,offset)=>clamp(v.res.caps.hardware.fuel.lambdaBest+offset*.01,.66,1.15);

function buildControls(){
 // Map and protection
 const map=el('select',{'aria-label':'Preset map'},...[['base','Base'],['street','Street'],['competition','Competition'],['manual','Manual']].map(([value,text])=>el('option',{value,text}))),mapSync=frame('groupBasic','map','Preset map',map,v=>({base:'Factory-style mixture and timing.',street:'A little timing and mixture, with extra knock margin.',competition:'Runs close to the knock line.',manual:'Uses your fuel and timing settings.'})[v.res.tune.map]);
 map.onchange=()=>edit({map:map.value});syncs.push(v=>{const ch=mapSync(v);map.value=v.res.tune.map;map.disabled=!ch.unlocked});
 numberControl('groupBasic','revLimit','Rev limit (rpm)',{read:(v,ch)=>({value:v.res.tune.revLimit,min:ch.min,max:ch.max}),write:(x,l)=>edit({revLimit:x},l),
  note:v=>v.x.rpm<v.res.tune.revLimit?'Protected mode holds the engine to '+num(v.x.rpm)+' rpm.':'Hardware and ECU allow '+num(v.res.caps.hardware.redline)+' rpm.'});
 const protect=el('select',{'aria-label':'ECU protection'},el('option',{value:'on',text:'Protected'}),el('option',{value:'off',text:'Override'})),protectSync=frame('groupBasic','protect','Protection',protect,v=>v.res.tune.protect?'Pulls timing, trims output for short fuel, and keeps parts inside their limits.':'⚠ Override: nothing corrects knock or lean fuel, and overloaded parts are allowed. Diagnostic only on this dyno.');
 protect.onchange=()=>edit({protect:protect.value==='on'});syncs.push(v=>{const ch=protectSync(v);protect.value=v.res.tune.protect?'on':'off';protect.disabled=!ch.unlocked});
 // Fuel and ignition
 const guided=()=>!table;
 numberControl('groupFuel','lambda','Mixture (0.01 λ from best)',{when:guided,read:(v,ch)=>({value:guidedValue(v,'lambda'),min:ch.min,max:ch.max}),write:(x,l)=>calibrate(guidedPatch('lambda',x,shapeOf(V)),l),
  note:v=>{const f=v.res.caps.hardware.fuel,l=lambdaAt(v,guidedValue(v,'lambda'));return 'λ '+num(l,2)+' = '+num(T.lambdaToAfr(l,f.stoich),1)+' AFR on '+f.name+'. Negative is richer.'+manualNote(v)}});
 numberControl('groupFuel','timing','Ignition timing (°)',{when:guided,read:(v,ch)=>({value:guidedValue(v,'timing'),min:ch.min,max:ch.max}),write:(x,l)=>calibrate(guidedPatch('timing',x,shapeOf(V)),l),note:v=>'Degrees from the factory map. Positive is more advance.'+manualNote(v)});
 const shape=el('select',{'aria-label':'Guided curve shape'},...[['flat','Flat: same at every rpm'],['top_end','Top end: grows with rpm'],['midrange','Midrange: strongest at 33% and 67%'],['launch_safe','Launch safe: leaves 0 rpm at stock'],['custom','Custom table']].map(([value,text])=>el('option',{value,text})));
 const shapeSync=frame('groupFuel','sparkMap','Curve shape',shape,v=>shapeOf(v)==='custom'?'The table does not match a shape. The sliders move the whole table.':'Sets how much of each slider applies along the rev range.',guided);
 shape.onchange=()=>{
  if(shape.value==='custom')return refresh();
  const s=shape.value,a=guidedValue(V,'lambda'),b=guidedValue(V,'timing');wanted=s;
  if(a||b||shapeOf(V)==='custom')calibrate({...guidedPatch('lambda',a,s),...guidedPatch('timing',b,s)});else refresh();
 };
 syncs.push(v=>{const ch=shapeSync(v),s=shapeOf(v);shape.value=s;shape.disabled=!ch.unlocked;[...shape.children].at(-1).disabled=s!=='custom'});
 const heads=v=>T.BAND_FRACTIONS.map(f=>[Math.round(f*100)+'%',num(f*v.res.caps.hardware.factoryRedline)+' rpm']);
 bandControl('groupFuel','fuelMap','Fuel table (0.01 λ from best)',{when:()=>table,heads,read:v=>effective(v,'lambda'),write:b=>calibrate({lambda:0,fuelMap:b}),step:1,min:-15,max:15,
  note:v=>'AFR '+effective(v,'lambda').map(o=>num(T.lambdaToAfr(lambdaAt(v,o),v.res.caps.hardware.fuel.stoich),1)).join(' / ')+'. Columns are shares of the factory redline.'+manualNote(v)});
 bandControl('groupFuel','sparkMap','Timing table (°)',{when:()=>table,heads,read:v=>effective(v,'timing'),write:b=>calibrate({timing:0,sparkMap:b}),step:.5,min:-15,max:15,note:v=>'The engine blends between columns.'+manualNote(v)});
 // Boost
 numberControl('groupBoost','boost','Boost target (psi)',{read:(v,ch)=>({value:v.res.tune.boost,min:ch.min,max:ch.max}),write:(x,l)=>edit({boost:x},l),note:v=>'Peak '+num(v.steady.result.peakBoost,1)+' psi in this pull.'+(v.x.ask!=null&&v.x.boost<v.x.ask-.05?' Protected mode lowered the target to '+num(v.x.boost,1)+'.':'')});
 bandControl('groupBoost','boostMap','Boost by gear (% of target)',{heads:()=>['1','2','3','4+'].map(n=>['Gear '+n,'%']),read:v=>v.res.tune.boostMap,write:b=>edit({boostMap:b}),step:5,min:30,max:100,note:()=>'The strip uses every gear. The dyno shows the pull gear below.'});
 const gear=el('select'),gearBox=el('label',{class:'ctl'},'Dyno pull gear',gear);$('groupBoost').append(gearBox);
 gear.onchange=()=>edit({gear:Number(gear.value)});
 syncs.push(v=>{gear.replaceChildren(...v.res.caps.hardware.gears.map((_,i)=>el('option',{value:String(i+1),text:'Gear '+(i+1)})));gear.value=String(v.res.tune.gear)});
 toggleControl('groupBoost','antiLag','Anti-lag',()=>'Keeps the turbo spinning on the start line. Strip only.');
 // Launch and drive
 numberControl('groupLaunch','launchRpm','Launch rpm',{read:v=>({value:v.launch,min:v.ch.minLaunch,max:v.ch.maxLaunch}),write:(x,l)=>edit({launchRpm:x},l),note:v=>'Automatic launch is '+num(v.ch.autoLaunch)+' rpm.'});
 const two=el('button',{type:'button','aria-label':'2-step on or off'});
 numberControl('groupLaunch','twoStep','2-step rpm',{read:(v,ch)=>({value:v.res.tune.twoStep,min:ch.min,max:ch.max}),write:(x,l)=>edit({twoStep:x},l),note:v=>(v.res.tune.twoStep==null?'Off. ':'')+'Saved with the tune. The strip launches at the launch rpm above.'});
 $('groupLaunch').append(el('div',{class:'ctl'},two));
 two.onclick=()=>edit({twoStep:V.res.tune.twoStep==null?V.launch:null});
 syncs.push(v=>{const on=v.res.tune.twoStep!=null;two.disabled=!v.res.caps.channels.twoStep.unlocked;two.textContent=on?'2-step: On':'2-step: Off';two.setAttribute('aria-pressed',String(on))});
 toggleControl('groupLaunch','tractionControl','Traction control',()=>'Cuts torque to what the tyres hold. Strip only.');
 toggleControl('groupLaunch','flatShift','Flat-foot shift',()=>'Shorter shifts that hold more boost. Strip only.');
 toggleControl('groupLaunch','transbrake','Transbrake',()=>'Holds the car on the line for a harder launch. Strip only.');
 // Nitrous
 toggleControl('groupNitrous','nitrousOn','Nitrous',v=>v.res.tune.nitrousOn?'Armed. The kit sprays at full throttle inside the window.':'Off.');
 numberControl('groupNitrous','nitrousRpm','Nitrous on at (rpm)',{read:(v,ch)=>({value:v.res.tune.nitrousRpm,min:ch.min,max:ch.max}),write:(x,l)=>edit({nitrousRpm:x},l)});
 numberControl('groupNitrous','nitrousOff','Nitrous off at (rpm)',{read:(v,ch)=>({value:v.res.tune.nitrousOff,min:ch.min,max:ch.max}),write:(x,l)=>edit({nitrousOff:x},l),note:()=>'Dyno only. The strip sprays to the rev limit.'});
 numberControl('groupNitrous','nitrousRamp','Nitrous ramp (s)',{read:(v,ch)=>({value:v.res.tune.nitrousRamp,min:ch.min,max:ch.max}),write:(x,l)=>edit({nitrousRamp:x},l),note:()=>'Saved with the tune. The model still uses the controller’s own ramp time.'});
 // Transmission
 numberControl('groupTrans','shiftRpm','Shift rpm',{read:v=>({value:v.shiftAt,min:v.ch.minShift,max:v.shiftHi}),write:(x,l)=>edit({shiftRpm:x},l),note:v=>'Automatic shift is '+num(Math.min(v.ch.autoShift,v.shiftHi))+' rpm.'});
 numberControl('groupTrans','finalDrive','Final drive (:1)',{read:(v,ch)=>({value:v.ch.final,min:ch.min,max:Math.min(5.5,ch.max)}),write:(x,l)=>edit({finalDrive:x},l),note:()=>'Higher numbers accelerate harder and run out of speed sooner.'});
 const list=el('div',{class:'gears'}),error=el('div',{role:'alert',class:'note'}),reset=el('button',{type:'button',text:'Reset gearing'});let inputs=[];
 const gearSync=frame('groupTrans','gearRatios','Gear ratios (:1)',el('div',{},list,error),()=>'Each gear must be lower than the one before, from 5.00 to 0.50.');
 $('groupTrans').append(reset);reset.onclick=()=>edit({gearRatios:null,finalDrive:null,shiftRpm:null});
 const commit=()=>{
  const next=inputs.map(i=>i.value===''?NaN:Number(i.value)),check=T.validateGearRatios(next),errors=[...check.errors];
  next.forEach((r,i)=>{if(r>0&&(r<.5||r>5))errors.push({gear:i+1,message:'Gear '+(i+1)+' must be between 0.50 and 5.00'})});
  inputs.forEach((i,k)=>i.setAttribute('aria-invalid',String(errors.some(e=>e.gear===k+1))));
  error.textContent=errors.length?'⚠ Not applied. '+errors.map(e=>e.message).join('. '):'';
  if(!errors.length)edit({gearRatios:next});
 };
 syncs.push(v=>{
  const ch=gearSync(v),gears=v.ch.gears;
  if(inputs.length!==gears.length){inputs=gears.map((_,i)=>el('input',{type:'number',inputmode:'decimal',step:'0.01',min:.5,max:5,onchange:commit,'aria-label':'Gear '+(i+1)+' ratio'}));list.replaceChildren(...inputs.map((n,i)=>el('label',{},'Gear '+(i+1),n)))}
  inputs.forEach((n,i)=>{n.value=Number(gears[i].toFixed(2));n.disabled=!ch.unlocked;n.setAttribute('aria-invalid','false')});error.textContent='';
  reset.disabled=!['gearRatios','finalDrive','shiftRpm'].some(k=>v.res.activeOverrides.some(o=>o.channel===k));
 });
}

// ---------- rendering ----------
function setupPanel(){
 const h=V.res.caps.hardware,car=M.CAR[c.car];
 $('car').value=c.car;
 $('buildLine').textContent=(c.engine?'Swap: '+(M.ENG[c.engine].item_name||M.ENG[c.engine].game_name)+' · ':'')+car.drivetrain+' · '+c.parts.length+' parts · '+h.fuel.name+' · '+V.res.caps.ecuName;
 $('title').textContent=carName(car);
 $('subtitle').textContent=M.code(c)+' · Build 02 engine';
 $('swaps').replaceChildren(...SLOTS.map(([slot,label])=>{
  const now=inSlot(c,slot)||'',choices=catalog.filter(p=>slotOf(p)===slot).sort((a,b)=>a.tier-b.tier||a.price-b.price);
  const ok=choices.filter(p=>{if(p.id===now)return true;try{const n=M.swap(c,[p.id]);R.validate(n);return M.fits(c,p.id)}catch{return false}});
  const sel=el('select',{id:'swap-'+slot,data:{slot}},el('option',{value:'',text:slot==='ecu'?'T0 · Stock ECU':'Stock / none'}),
   ...ok.map(p=>el('option',{value:p.id,text:(slot==='ecu'?'T'+p.ecu_tier+' · ':slot==='induction'?({single_turbo:'Single turbo · ',multi_turbo:'Twin turbo · ',supercharger_kit:'Blower · '})[p.subcategory]:'')+p.name})));
  if(ok.length<choices.length)sel.append(el('option',{value:'-',disabled:true,text:(choices.length-ok.length)+' more do not fit this build'}));
  sel.value=now;sel.onchange=()=>{swapPart(slot,sel.value);$('swap-'+slot)?.focus({preventScroll:true})};
  return el('label',{},el('span',{text:label}),sel);
 }));
 const off=[...h.inactiveParts];
 $('fitted').replaceChildren(...(c.parts.length?c.parts.map(id=>el('li',{text:M.byId[id].name+(off.includes(id)?' · fitted but does nothing on this build':'')})):[el('li',{text:'Factory parts only'})]));
}
const tile=(label,value,note,delta)=>el('div',{},el('small',{text:label}),el('b',{text:value}),el('small',{text:note||''}),el('div',{class:'delta',text:delta||''}));
function peaks(){
 const r=view.result,p=pin&&pin.view.result,d=(a,b,n,unit)=>pin?'Δ '+signed(a-b,n)+' '+unit:'';
 $('peaks').replaceChildren(tile('Crank power',num(r.peakHp),'hp at '+num(r.peakHpRpm)+' rpm',p&&d(r.peakHp,p.peakHp,1,'hp')),tile('Wheel power',num(view.wheelHp),'whp, estimated',p&&d(view.wheelHp,pin.view.wheelHp,1,'whp')),
  tile('Torque',num(r.peakTq),'lb-ft at '+num(r.peakTqRpm)+' rpm',p&&d(r.peakTq,p.peakTq,1,'lb-ft')),tile('Peak boost',num(r.peakBoost,1),'psi',p&&d(r.peakBoost,p.peakBoost,1,'psi')));
 const s=V.pass,q=pin&&pin.pass,both=(a,b,n,u)=>q&&a!=null&&b!=null?'Δ '+signed(a-b,n)+' '+u:'';
 $('strip').replaceChildren(tile('60 ft',num(s.times[60],3),'s',both(s.times[60],q?.times[60],3,'s')),tile('¼ mile ET',s.et==null?'DNF':num(s.et,3),'s after 1 ft rollout',both(s.et,q?.et,3,'s')),tile('Trap',num(s.trap,1),'mph',both(s.trap,q?.trap,1,'mph')));
 $('live').textContent=num(r.peakHp)+' hp · '+num(r.peakTq)+' lb-ft · ¼ mile '+(s.et==null?'DNF':num(s.et,3)+' s');
 const t=V.res.tune,only=[],fastest=Math.max(...s.rows.map(r=>r.rpm));
 if(t.revLimit<V.x.rpm)only.push('the lowered rev limiter'+(fastest>t.revLimit+1?' (top gear runs to '+num(fastest)+' rpm on the strip)':''));
 if(t.nitrousOn&&t.nitrousOff<Math.min(V.x.rpm,V.res.caps.channels.nitrousOff.max))only.push('the nitrous-off rpm');
 const share=t.boostMap[Math.min(t.gear,4)-1];
 $('parity').textContent=(only.length?'⚠ The strip model does not read '+only.join(' or ')+', so the two can differ. ':share<100?'The dyno pull is in gear '+t.gear+' at '+share+'% boost. The strip applies boost by gear in every gear. ':
  Math.abs(V.sweep.peakHp-V.x.crankHp)<1e-6?'✓ Same engine. The strip pass and the steady sweep both peak at '+num(V.x.crankHp,1)+' crank hp. ':'⚠ Dyno and strip peaks differ: '+num(V.sweep.peakHp,1)+' and '+num(V.x.crankHp,1)+' hp. ')+
  'Launch '+num(V.launch)+' rpm, shift '+num(V.shiftAt)+' rpm.';
}
function coach(){
 const list=findings(V,view),first=list.find(f=>f.severity!=='info'),d=view.diag;
 const where=f=>f.fromRpm!=null&&f.toRpm>f.fromRpm?num(f.fromRpm)+' to '+num(f.toRpm)+' rpm, worst at '+num(f.rpm):num(f.rpm)+' rpm';
 const facts=f=>(f.measured==null?'':'Measured '+num(f.measured,Math.abs(f.measured)<20?1:0)+', limit '+num(f.threshold,f.threshold%1?1:0)+' '+f.unit+' · ')+where(f)+(f.lostHp>=.5?' · costs about '+num(f.lostHp)+' hp '+(f.cost||'there'):'');
 $('override').hidden=!d.overrideWarning;$('override').textContent=d.overrideWarning?'⚠ '+d.overrideWarning:'';
 $('limiter').className='limiter'+(first?'':' ok');
 $('limiter').replaceChildren(...(first?[el('span',{class:'kicker',text:'Binding limiter'}),el('div',{},tag('['+first.tag+']',first.severity==='critical'?'bad':'')),el('strong',{text:first.message+'.'}),el('div',{class:'sub',text:facts(first)}),el('p',{text:'Fix: '+first.suggestion+'.'})]
  :[tag('✓ CLEAR','ok'),el('strong',{text:'No protection or limit is active in this pull.'})]));
 const rest=list.filter(f=>f!==first);
 $('triggers').replaceChildren(...(rest.length?rest.map(f=>el('li',{},tag('['+f.tag+']',f.severity==='critical'?'bad':''),' '+f.message+'. ',el('span',{class:'sub',text:facts(f)}),el('div',{text:'Fix: '+f.suggestion+'.'}))):[el('li',{text:'None'})]));
 const seen=new Set(d.triggers.map(t=>t.code)),tips=d.coach.filter(x=>!seen.has(x.code)&&x.code!=='PROTECTION_OFF'&&!x.code.startsWith('LOAD_'));
 $('tips').replaceChildren(...(tips.length?tips.map(x=>el('li',{text:x.message+(/[.!]$/.test(x.message)?'':'.')})):[el('li',{text:'No spare timing or mixture found at full load.'})]));
}
function drawer(){
 const all=Object.values(V.res.caps.channels),open=all.filter(x=>x.unlocked).length;
 $('ecuCount').textContent=V.res.caps.ecuName+' · tier '+V.res.caps.ecuTier+' · '+open+' of '+all.length+' channels active';
 $('ecuList').replaceChildren(...TABS.flatMap(t=>[el('h3',{text:t}),el('ul',{class:'list'},...all.filter(x=>x.tab===t).map(x=>{
  const state=x.unlocked?[tag('✓ ACTIVE','ok')]:x.ecuLocked?lockTags(x):[tag('⚠ NEEDS HW')];
  const saved=!x.model&&!RACE_READS.includes(x.key)?' Saved only: no simulation reads it yet.':'';
  return el('li',{data:{channel:x.key}},el('b',{text:x.label+' '}),...state,el('div',{class:'sub',text:x.reason+'.'+saved}));
 }))]));
}
function gearing(){
 const s=V.steady.result,a=T.analyzeGearing({gears:V.ch.gears,final:V.ch.final,redline:V.top,shiftRpm:V.shiftAt,peakHpRpm:s.peakHpRpm,peakTqRpm:s.peakTqRpm,tireRadiusM:TIRE_M,trapMph:V.pass.trap,trans:V.ch.transType==='ev'?null:V.ch.transType});
 const last=a.gears.length-1,mphAt=(rpm,i)=>a.gears[i].mphPer1000Rpm*rpm/1000;
 const pts=[[0,0]];
 a.gears.forEach((g,i)=>{if(i)pts.push([a.shifts[i-1].shiftMph,a.shifts[i-1].nextRpm]);pts.push(i<last?[g.shiftMph,V.shiftAt]:[g.redlineMph,V.top])});
 const rest=a.gears.map((g,i)=>({pts:[[0,0],[mphAt(V.top,i),V.top]],color:'#4e6474',width:1}));
 plot($('gearChart'),{x0:0,x1:Math.max(a.topSpeedMph,V.pass.trap||0)*1.02,xUnit:'mph',at:V.pass.trap,dots:false,panels:[{title:'Engine rpm',y0:0,y1:V.top*1.12,band:[Math.min(s.peakTqRpm,s.peakHpRpm),Math.max(s.peakTqRpm,s.peakHpRpm)],
  series:[...rest,{pts,color:hot,width:2.5}],refs:[{y:V.top,label:'Redline',color:coral},{y:V.shiftAt,label:'',color:amber,dash:DASH}]}]});
 const key=(color,style,text)=>{const i=el('i');i.style.borderTopColor=color;i.style.borderTopStyle=style;return el('span',{},i,text)};
 $('gearLegend').replaceChildren(key(hot,'solid','Gear used'),key('#4e6474','solid','Each gear'),key(amber,'dashed','Shift '+num(V.shiftAt)),key(coral,'solid','Redline '+num(V.top)),key(mint,'double','Powerband '+num(Math.min(s.peakTqRpm,s.peakHpRpm))+' to '+num(Math.max(s.peakTqRpm,s.peakHpRpm))),key('#8ba0b2','solid','Trap '+num(V.pass.trap,1)+' mph'));
 $('gearRows').replaceChildren(...a.shifts.map(x=>el('tr',{},el('th',{scope:'row',text:x.from+'→'+x.to}),el('td',{text:num(x.shiftMph,1)}),el('td',{text:num(x.nextRpm)}),el('td',{text:'−'+num(x.dropRpm)}),el('td',{text:x.nextRpm<s.peakTqRpm?'⚠ Below':'✓ In'}))));
 const narrow=Math.abs(s.peakHpRpm-s.peakTqRpm)<400?' Torque and power peak almost together here, so the powerband is very narrow.':'';
 let text='Finish line: '+(a.trap?'gear '+a.trap.gear+' at '+num(a.trap.rpm)+' rpm':'not reached')+'. '+V.pass.shifts.length+' shifts in the quarter. Average drop '+num(a.averageDropRpm)+' rpm.'+narrow;
 if(V.res.activeOverrides.some(o=>['gearRatios','finalDrive','shiftRpm'].includes(o.channel))){
  const {gearRatios,finalDrive,...rt}=V.rt,base=R.setup(V.rb,{tune:rt}),stock=R.run(V.rb,{tune:rt,launch:V.launch,shiftAt:clamp(Math.round(base.autoShift),base.minShift,V.shiftHi)});
  text+=' Against this build’s default gearing: '+(V.pass.et!=null&&stock.et!=null?signed(V.pass.et-stock.et,3)+' s':'no finish')+', '+signed(V.pass.shifts.length-stock.shifts.length)+' shifts.';
 }
 $('gearSummary').textContent=text;
 $('gearWarnings').replaceChildren(...a.warnings.filter(w=>!/shift lands at/.test(w)).map(w=>el('li',{text:'⚠ '+w+'.'})));
}
function links(){
 const hash=encode(payload());
 $('race').href='../08-racing/CINDER-08-racing.html'+hash;$('impact').href='../04-parts-impact/CINDER-parts-impact.html'+hash;
 $('sendNote').textContent='The race page keeps launch and shift in its own boxes. To match this pass, enter '+num(V.launch)+' and '+num(V.shiftAt)+' rpm there. The parts bench does not read build links yet, so it opens on its own starting build. Exports hold the '+(view.kind==='ramp'?'timed pull':'steady sweep')+' shown above.';
}
function render(status){
 const pressed=(id,on)=>$(id).setAttribute('aria-pressed',String(on));
 pressed('modeSteady',!timed);pressed('modeTimed',timed);pressed('modeGuided',!table);pressed('modeTable',table);
 $('pull').textContent='Start pull';$('pin').textContent=pin?'Clear pin':'Pin run';
 for(const id of ['pin','csv','json'])$(id).disabled=false;
 $('pullStatus').textContent=status||(view.kind==='ramp'?'Timed pull · '+num(view.rows.at(-1).time,1)+' s at 1,200 rpm/s, with turbo lag. Steady peak is '+num(V.steady.result.peakHp)+' hp.':timed?'Showing the steady sweep. Start the pull to record a timed run.':'Steady sweep · settled boost at every rpm.')+(pin?' Pinned: '+pin.label+'.':'');
 if(cursor==null||cursor<view.rows[0].n||cursor>view.rows.at(-1).n)cursor=view.result.peakHpRpm;
 if(panelFor!==c){setupPanel();panelFor=c}
 $('ecuPill').textContent='ECU T'+V.res.caps.ecuTier;for(const s of syncs)s(V);
 peaks();drawDyno();scan();coach();drawer();gearing();links();
}
function download(name,type,text){
 const url=URL.createObjectURL(new Blob([text],{type})),a=el('a',{href:url,download:name});
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// ---------- events ----------
$('car').append(...[['Showcase',SHOWCASE.map(id=>M.CAR[id])],['All combustion cars',M.D.cars.filter(x=>x.engine_layout!=='Electric'&&!SHOWCASE.includes(x.id)).sort((a,b)=>(a.make+a.model).localeCompare(b.make+b.model))]].map(([label,cars])=>el('optgroup',{label},...cars.map(x=>el('option',{value:x.id,text:carName(x)+' ('+x.engine_code+')'})))));
$('car').onchange=()=>newCar($('car').value,$('start').value);
$('start').onchange=()=>newCar(c.car,$('start').value);
$('resetTune').onclick=()=>{wanted='flat';if(apply(c,{}))notice('Tune reset to stock settings')};
$('modeSteady').onclick=()=>{timed=false;view=V.steady;refresh()};
$('modeTimed').onclick=()=>{timed=true;if(!anim)render()};
$('modeGuided').onclick=()=>{table=false;refresh()};
$('modeTable').onclick=()=>{table=true;refresh()};
$('pull').onclick=startPull;
$('pin').onclick=()=>{pin=pin?null:{view,pass:V.pass,label:carName(M.CAR[c.car])+(view.kind==='ramp'?', timed pull':', steady sweep')};render()};
$('channel').onchange=()=>drawDyno();
const moveCursor=n=>{if(anim)return;cursor=clamp(n,view.rows[0].n,view.rows.at(-1).n);drawDyno();scan()};
$('cursor').oninput=()=>moveCursor(Number($('cursor').value));
const point=e=>{const b=$('chart').getBoundingClientRect(),rows=V.sweep.rows,x1=Math.max(rows.at(-1).n,pin?pin.view.rows.at(-1).n:0);moveCursor(rows[0].n+(e.clientX-b.left-44)/(b.width-54)*(x1-rows[0].n))};
$('chart').onpointerdown=e=>{$('chart').setPointerCapture?.(e.pointerId);point(e)};
$('chart').onpointermove=e=>{if(e.buttons||e.pointerType==='mouse')point(e)};
$('csv').onclick=()=>download('CINDER-07-dyno.csv','text/csv;charset=utf-8',T.exportCsv(view.result));
// engineTune in the log is what the engine really ran, after any Protected-mode change.
$('json').onclick=()=>download('CINDER-07-dyno-log.json','application/json',JSON.stringify(T.createLogSnapshot(c,{...V.res,engineTune:V.g.tune,sweepOptions:{rpm:V.top,load:V.x.load}},view.result,view.diag,new Date().toISOString()),null,1));
let width=0;
window.addEventListener('resize',()=>{if(!V||width===window.innerWidth)return;width=window.innerWidth;drawDyno();gearing()});

buildControls();
if(window.innerWidth<=860)$('swapPanel').open=false;
function fromHash(){
 if(!location.hash.startsWith('#build='))return false;
 try{importBuild(location.hash);return true}catch(e){if(!V)newCar(SHOWCASE[0],'ready');message('Could not load the build link. '+e.message);return true}
}
window.addEventListener('hashchange',fromHash);
if(!fromHash())newCar(SHOWCASE[0],'ready');
})();
