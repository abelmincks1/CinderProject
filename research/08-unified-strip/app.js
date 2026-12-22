/* CINDER unified drag strip. Page controller and drawing only: no physics and no power scaling here.
   RaceLab.setup (ImpactLab + CinderEngine) supplies the engine and gearbox, CinderSuspension everything from the axle to the road,
   CinderCatalogOrder the shop order. The player and the rival run the same solver. */
(()=>{
'use strict';
const M=ImpactLab.make(DATA,Sim,CinderEngine),R=RaceLab.make(M,Sim),S=CinderSuspension,C=CinderCatalogOrder,Fit=Sim(M.D);
const $=id=>document.getElementById(id);
const hot='#ff8053',mint='#70e6c3',amber='#edbd77',coral='#ff5a5a',cyan='#66d9ff',sub='#a6b3be',ink='#f2f5f6',dark='#0a1016';
const FT=.3048,IN=.0254,LB=.45359237,LBF=4.4482216,MPH=.44704,RAD=Math.PI/180,TAU=2*Math.PI,CAP=1.6,END=1320;
const LIMITS=S.TUNE_LIMITS,PRESETS=Object.keys(S.TRACK_PRESETS),MAX_SEED=2e9,STORE='cinder.unified.slips.v1',KEEP=60;
const mouse=!!globalThis.matchMedia?.('(pointer: fine)').matches,calm=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const isNum=Number.isFinite,plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const num=(x,d=0)=>!isNum(x)?'—':(Number(x.toFixed(d))+0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(x,d=0)=>!isNum(x)?'—':(Number(x.toFixed(d))>0?'+':'')+num(x,d).replace('-','−');
const money=x=>'$'+num(x);
/** Repeatable noise for textures, smoke and sparks. */
const hash=(a,b=0)=>{const x=Math.sin(a*127.1+b*311.7)*43758.5453;return x-Math.floor(x)};
/** Element builder. Text always goes through textContent, so catalog names are never parsed as HTML. */
function el(tag,props={},...kids){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){
  if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k==='data')Object.assign(n.dataset,v);
  else if(k.startsWith('aria-')||k==='role'||k==='scope')n.setAttribute(k,v);else n[k]=v;
 }
 n.append(...kids.filter(k=>k!=null));
 return n;
}
const pill=(text,tone='')=>el('span',{class:'tag '+tone,text}),press=(id,on)=>$(id).setAttribute('aria-pressed',String(!!on));
const cells=rows=>rows.map(([k,v])=>el('div',{},el('dt',{text:k}),el('dd',{text:v})));
const put=(id,text)=>{const n=$(id);if(n.textContent!==text)n.textContent=text};

// ---------- catalog ----------
const CAMARO='chevrolet_camaro_ss_6th_gen_2016';
/* The build core/test-suspension.cjs and the suspension lab use. check.cjs confirms the parts bench still finds the same list. */
const DRAG_KIT=['turbo_kt_55_pro_mod_lite','turbo_tubular_equal_length_manifold','exhaust_4in_downpipe_catless','exhaust_turbo_back','fuel_e85_flex_fuel_kit','intercooler_front_mount_4_5in_race_core',
 'fuel_1200cc_injector_set','fuel_dual_in_tank_pumps','internals_billet_pistons','ecu_tuned_stock_ecu','internals_billet_h_beam_rods','internals_closed_deck_block','drivetrain_pro_drag_multi_disc',
 'turbo_50mm_external_wastegate','internals_nitrided_cast_crank','drivetrain_billet_axle_set','tires_full_drag_slick_rear_315','suspension_pro_drag_coilover_kit','chassis_pro_4_link','suspension_wheelie_bars'];
const stock=car=>M.start(car,null,'factory'),BUDGET=C.STARTER_PRESETS.startingCash;
const NICK={ford_mustang_5_0_lx_fox_body_1987:'Mustang 5.0 LX',honda_civic_si_hatch_eg_1992:'Civic Si EG',toyota_altezza_rs200_is300_sxe10_1998:'Altezza RS200',nissan_350z_z33_2003:'Nissan 350Z'};
/* Prices and IDs come from the shared starter list, in its order, with the alternate after its main car. */
const STARTERS=C.STARTER_PRESETS.cars.flatMap(s=>[s,...(s.alternate?[{...s.alternate,label:s.label.replace(/ .*/,'')+' Alt'}]:[])])
 .map(s=>({key:s.id,title:s.label,note:(NICK[s.id]||M.CAR[s.id].model)+' · '+money(s.shop_price),build:()=>stock(s.id)}));
STARTERS.push({key:'drag',title:'1,016 hp Drag Camaro',note:'Turbo showcase',build:()=>({car:CAMARO,engine:null,parts:[...DRAG_KIT],mode:'protected',boost:18})});
const catalog=M.D.parts.filter(p=>!p.bench),byName=new Map(catalog.map(p=>[p.name,p]));
const carName=c=>c.year_start+' '+c.make+' '+c.model;
const combustion=M.D.cars.filter(c=>c.engine_layout!=='Electric').sort((a,b)=>carName(a).slice(5).localeCompare(carName(b).slice(5)));
const inSlot=(c,slot)=>c.parts.find(id=>C.slotKeyOf(M.byId[id])===slot);
const isTurbo=()=>V.x.g.m==='turbo';

/** One plain line on what a part does. Real units only. Chassis lines read the solver's own table, because the catalog's launch % is not used there. */
function effect(p){
 const s=p.stats||{},k=p.subcategory,label=p.rating?.label||'',out=[],body=S.BODY_PARTS[p.id]||{};
 if(k==='single_turbo'||k==='multi_turbo'||k==='supercharger_kit')out.push('Up to '+num(s.boost_psi_max,s.boost_psi_max%1?1:0)+' psi','flows about '+num(s.hp_ceiling)+' hp');
 else if(k==='boost_controller')out.push('Raises boost up to '+num(s.boost_psi_adjust_range)+' psi over the spring');
 else if(k==='wastegate')out.push('Holds boost steady to about '+num(s.gate_flow_hp)+' hp');
 else if(k==='turbo_manifold')out.push('Turbo spools a little sooner');
 else if(k==='blow_off_valve')out.push('Keeps the turbo spinning between shifts');
 else if(s.drive_mult)out.push('Spins the blower '+num((s.drive_mult-1)*100)+'% faster');
 else if(k==='nitrous_system')out.push('+'+num(s.hp_add)+' hp shot',num(s.bottle_seconds)+' s bottle');
 else if(k==='fuel_type_kit')out.push(num(s.octane_equiv)+' octane',s.fuel_mult>1?'needs '+num((s.fuel_mult-1)*100)+'% more fuel':'no extra fuel needed');
 else if(k==='ecu'){const t=[['boost_target','boost'],['launch_control','launch rpm'],['rev_limit','shift rpm'],['fuel_table','fuel'],['spark_table','spark']].filter(([u])=>p.unlocks?.includes(u)).map(u=>u[1]);out.push('ECU tier '+p.ecu_tier,'unlocks '+t.join(', '))}
 else if(k==='final_drive')out.push(num(s.final_drive,2)+':1 final drive');
 else if(s.torque_capacity_lbft)out.push('Holds '+num(s.torque_capacity_lbft)+' lb-ft');
 else if(k==='suspension'){const u=S.SUSPENSIONS[p.id];if(u)out.push('Springs '+num(u.hz[0],1)+' Hz front, '+num(u.hz[1],1)+' Hz rear',u.adjustable?'adjustable dampers':'fixed dampers')}
 else if(k==='tire')out.push(num(s.grip_mult,2)+'× grip',S.TIRES[S.TIRE_OF[p.id]?.kind]?.label.toLowerCase()||'');
 else if(p.id===S_BARS)out.push('Limits wheelstands','adjustable height');
 else if(LINK[p.id]){const l=S.LINKS[LINK[p.id]];out.push(num(l.antiSquatPct)+'% anti-squat',l.adjustable?'adjustable':'fixed')}
 else if(s.cosmetic)out.push('Looks only');
 else if(k==='weight_reduction'&&(s.chassis_stiffness||body.stiffness))out.push('+'+num(s.chassis_stiffness||body.stiffness)+' chassis stiffness');
 else if(body.bias<0&&!p.weight_lb)out.push('Moves weight to the rear');
 else if(s.durability_hp_limit)out.push(label||'Holds '+num(s.durability_hp_limit)+' hp');
 else if(!['weight_reduction','wheel','nitrous_controller','nitrous_support'].includes(k))out.push(/^\+\d+ hp/.test(label)?'Rated '+label:label);
 else if(!p.weight_lb||k.startsWith('nitrous'))out.push(p.description||label);
 if(p.weight_lb&&['weight_reduction','wheel'].includes(k))out.push(signed(p.weight_lb)+' lb');
 return out.filter(Boolean).join(' · ');
}
const S_BARS='suspension_wheelie_bars',LINK={chassis_traction_bars:'traction_bars',chassis_ladder_bars:'ladder_bars',chassis_4_link_conversion:'4_link',chassis_pro_4_link:'pro_4_link'};

// ---------- track and event tags ----------
const PATCH={prep:['[VHT]','#2c7565'],concrete:['[CONCRETE]','#7d8488'],groove:['[GROOVE]','#35557a'],asphalt:['[ASPHALT]','#48515a'],dust:['[DUST]','#94713a'],tar:['[TAR]','#1c1518'],paint:['[PAINT]','#c9cbc6'],heave:['[HEAVE]','#7c4f39'],dew:['[DEW]','#3a86a6']};
const EVENT={hook:['[HOOK]','ok'],spin:['[SPIN]','bad'],hop:['[HOP]','bad'],seam_bump:['[SEAM]',''],wheelie_bar:['[BARS]',''],shift:['[SHIFT]','mute']};
const TONE={ok:mint,bad:'#ff8a8a',mute:sub,'':amber};
const STATUS={'Wheelspin':EVENT.spin,'Wheel hop':EVENT.hop,'On the bars':EVENT.wheelie_bar,'Shifting':EVENT.shift,'Hooked':EVENT.hook};

// ---------- setup ----------
/* st  the setup: c build, tune chassis sliders the player moved, stage two-step seconds, driver throttle assist for the rival and variants,
       preset, seed, weather pins from a link, drive, tree and ai menus
   V   everything derived from it. B  the five-seed summary for this exact setup */
let st,V,B=null;
function solve(s){
 const ch=R.setup(s.c),x=ch.x,U=x.g.unlocks,t=s.c.tune||{},at=(on,v,lo,hi,auto)=>on&&isNum(v)?clamp(Math.round(v),lo,hi):auto;
 const launch=at(U.has('launch_control'),t.launchRpm,ch.minLaunch,ch.maxLaunch,ch.autoLaunch),shift=at(U.has('rev_limit'),t.shiftRpm,ch.minShift,ch.maxShift,ch.autoShift);
 const d=S.fromRaceLab(R,M,s.c,{launchRpm:launch,shiftAt:shift,stageSec:x.g.m==='turbo'?s.stage:0});
 // The fitment rules drop suspension no better than the factory's. The rig takes the fitted list itself, so all eight kits act.
 const parts=s.c.parts.map(id=>M.byId[id]),first=S.buildRig(d.chassisInfo,parts,s.tune);
 // Asking for every slider at its present value changes nothing, and makes rig.locked name every slider this build cannot use.
 const rig=S.buildRig(d.chassisInfo,parts,{...first.tune});
 return {ch,x,d,rig,launch,shift,track:S.generateTrack(s.preset,s.seed,s.weather),driven:rig.drive==='FWD'?['front']:rig.drive==='RWD'?['rear']:['rear','front']};
}
function message(text=''){$('message').textContent=text;$('message').hidden=!text}
function notice(title,items=[]){
 $('notice').hidden=!title;
 $('notice').replaceChildren(...(title?[el('b',{text:title}),items.length?el('ul',{},...items.map(t=>el('li',{text:t}))):null,el('button',{type:'button',text:'Dismiss',onclick:()=>notice('')})].filter(Boolean):[]));
}
let toastTimer=null;
function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;toastTimer=setTimeout(()=>{$('toast').hidden=true},3600)}
/** Solves the next state. If a module rejects it, the page keeps the last good one and says why. */
function apply(next){
 try{const v=solve(next);st=next;V=v;B=null}catch(e){message(e.message);return false}
 message();idle();render();return true;
}
const change=patch=>apply({...st,...patch});
const fresh=c=>({c,tune:{},stage:0,driver:true,preset:'prepped_strip',seed:1,weather:{},drive:'tap',tree:'sportsman',ai:'rookie',...(st?{preset:st.preset,seed:st.seed,weather:st.weather,drive:st.drive,tree:st.tree,ai:st.ai}:{})});
const passOpts=()=>st.driver?{}:{driver:false};

// ---------- race ----------
/* race.phase: idle, burnout, wait (staged, tree not started), tree, running, done. */
let race=null,replay=null,frameId=0,last=0,cam='auto',tab='race',tries=0;
const inp={throttle:0,clutch:false,brake:false,nitrous:false},touches=new Map(),keys=new Set();
const live=()=>!!race&&!['idle','done'].includes(race.phase);
function makeSession(startPhase){
 const base=V.d,meter={psi:0},turbo=isTurbo();
 // The snapshot has no boost reading, so note it where the engine step passes through.
 const d={...base,stepEngine(...a){const o=base.stepEngine(...a);meter.psi=o.psi||0;return o}};
 const session=S.createInteractiveSession(d,V.rig,V.track,{controlMode:st.drive,treeMode:st.tree,startPhase,launchCaptureSec:CAP,captureHz:120,traceHz:120,
  ...(turbo&&st.stage>0&&!V.ch.appliedTune.antiLag?{stageBoostEnergy:clamp(base.initialState(V.launch).energy||0,0,1)}:{})});
 const snap=session.snapshot(),f=snap.frame;
 V.free=Object.fromEntries(['front','rear'].map(k=>[k,f[k].z+f[k].tireDeflectMm/1000-f[k].groundY]));
 return {session,snap,meter,rest:f,phase:startPhase||'idle',clock:0,trail:[],trailAt:0,ai:null,wait:0,push:0,full:0,outcome:null};
}
function idle(){stopLoop();replay=null;race=makeSession();release()}
function stopLoop(){cancelAnimationFrame(frameId);frameId=0}
function startLoop(){stopLoop();last=0;frameId=requestAnimationFrame(tick)}
function release(){touches.clear();keys.clear();gasLevel=1;syncInputs()}
/** The rival drives an identical car: same parts, tune, track and solver. Skill sets reaction, launch rpm and shift rpm.
    A rookie also holds full throttle through wheelspin; the others ease off unless throttle assist is off. */
function makeRival(){return st.ai==='solo'?null:S.runAiOpponent(V.d,V.rig,V.track,{...(st.ai==='rookie'?{driver:false}:passOpts()),skill:st.ai,seed:st.seed+997*tries++})}
function begin(phase){
 if(tab!=='race')showTab('race');
 document.activeElement?.blur?.();message();$('toast').hidden=true;
 if(phase==='burnout'){replay=null;race=makeSession('burnout')}
 else{
  if(!race||race.phase!=='burnout'){replay=null;race=makeSession()}
  race.session.stage();race.snap=race.session.snapshot();race.trail=[];
  try{race.ai=makeRival()}catch(e){message('The rival could not start. '+e.message)}
  race.phase='wait';race.wait=.8+.6*Math.random();
 }
 window.scrollTo(0,0);audio.ensure();renderRace();startLoop();
}
function stop(note){if(!live())return;idle();renderRace();if(note)toast(note)}
function tick(now){
 const dt=last?clamp((now-last)/1000,0,.05):0;last=now;frameId=0;
 if(replay?.playing){
  replay.t=Math.min(CAP,replay.t+dt*replay.speed);if(replay.t>=CAP)replay.playing=false;
  renderReplay();paint();if(replay.playing)frameId=requestAnimationFrame(tick);return;
 }
 if(!live())return;
 advance(dt);paint();audio.update();
 if(live())frameId=requestAnimationFrame(tick);
}
function advance(dt){
 const was=race.snap,before=race.phase;
 race.clock+=dt;
 if(race.phase==='wait'&&(race.wait-=dt)<=0){race.session.startTree();race.phase='tree'}
 const x=race.snap=race.session.step(dt,inp);
 if(race.phase==='tree'&&x.phase==='running')race.phase='running';
 race.full=['shift','limiter'].includes(x.shiftLight)?race.full+dt:0;
 if(x.time>was.time){const accel=(x.mph-was.mph)*MPH/(x.time-was.time);race.push=lerp(race.push,Math.max(0,V.rig.massKg*(accel+V.rig.rollCoef*9.80665)),.45)}
 if(race.clock-race.trailAt>=1/31){race.trailAt=race.clock;race.trail.push({t:race.clock,f:x.frame});if(race.trail.length>40)race.trail.shift()}
 if(x.finished)finish();
 if(before!==race.phase)renderRace();
}
/** Wheelspin alone can fill the shift lights at walking pace. This is the solver's own rule for its computer drivers:
    shift once the road speed can pull the next gear, or short-shift out of a long spin. */
function shiftNow(){
 const x=race.snap,q=V.d.setup;if(!race.full||x.gear>=x.maxGear)return false;
 const next=x.mph*MPH/V.rig.radiusM*q.gears[x.gear]*q.final*30/Math.PI;
 return next>.42*x.redline||race.full>.35&&next>.2*x.redline;
}
function doShift(up){
 if(!live())return;
 const ok=up?race.session.shiftUp(inp.clutch):race.session.shiftDown(inp.clutch);if(!ok)return;
 audio.beep(up?320:240,.04,.05);
 const was=race.phase;race.snap=race.session.snapshot();
 if(was==='burnout')return begin('stage');                         // shift up in the burnout box rolls to the beams
 if(race.snap.phase==='running')race.phase='running';
 if(was!==race.phase)renderRace();
}
/** Seconds since green for the rival. The strip clock starts after 1 ft, so each car's rollout is blended out and the first car over the line is the winner. */
function sinceGreen(time,x,rollout){
 if(x.reactionTime==null)return x.phase==='tree'?x.treeTime-x.greenTime:-1;
 return x.reactionTime+time-(rollout?rollout*ease((time-rollout)/1.5):0);
}
function decide(r,ai){
 const total=r.et==null?null:r.reactionTime+r.et,out={total,margin:null,feet:null};
 if(!ai)return {...out,code:r.foul?'FOUL':total==null?'NO TIME':'SOLO'};
 if(total!=null&&ai.totalTime!=null){
  out.margin=ai.totalTime-total;                                    // positive: the player was first
  if(out.margin>=0)out.feet=END-ai.sampleAtTime(total).feet;
  else{const raw=ai.totalTime-r.reactionTime+(r.rollout||0),row=r.trace.findLast(q=>q.t<=raw);out.feet=END-(row?.feet||0)}
 }
 return {...out,code:r.foul?'FOUL':total==null?'NO TIME':ai.totalTime==null||out.margin>=0?'WIN':'LOSS'};
}
function finish(){
 const r=race.snap.result,o=race.outcome=decide(r,race.ai);race.phase='done';release();audio.silence();
 replay={r,t:0,playing:false,speed:.2,on:false};
 if(r.et!=null)save(makeSlip(r,o,race.ai));
 renderReplay();
}

// ---------- slips ----------
let store={slips:[],best:new Map()},storing=true,shownSlip=null,clearing=false;
const bestKey=s=>[s.car,s.engine||'',s.preset].join('|');
function noteBest(s){
 if(s.foul)return;
 const k=bestKey(s),b=store.best.get(k)||{};
 store.best.set(k,{et:Math.min(b.et??Infinity,s.et),sixty:isNum(s.sixty)?Math.min(b.sixty??Infinity,s.sixty):b.sixty??null});
}
function makeSlip(r,o,ai){
 const i=r.runInfo;
 return {at:new Date().toISOString(),car:st.c.car,engine:st.c.engine||null,partCount:st.c.parts.length,crankHp:V.x.crankHp,preset:st.preset,seed:st.seed,drive:r.controlMode,tree:r.treeMode,
  et:r.et,rawEt:r.rawEt,sixty:r.sixtyFt,trap:r.trap,eighthTrap:r.eighthTrap,rollout:r.rollout,times:{...r.times},rawTimes:{...r.rawTimes},rt:r.reactionTime,foul:r.foul,launchRpm:r.launchRpmActual,tireTempC:r.tireTempLaunch,
  outcome:o.code,margin:o.margin,ai:ai?{skill:ai.skill,rt:ai.reactionTime,et:ai.pass.et,total:ai.totalTime}:null,
  hook:i.hookScore,peakG:i.peakG,pitch:i.peakPitchDeg,wrap:i.peakWrinkleDeg,hop:i.wheelHopCount,bars:i.wheelieBarHits,spin:i.spinTimeSec,events:i.patchEvents.map(e=>({...e})),build:payload()};
}
const goodSlip=s=>plain(s)&&isNum(s.et)&&s.et>0&&typeof s.car==='string'&&Object.hasOwn(M.CAR,s.car)&&PRESETS.includes(s.preset)&&plain(s.times)&&plain(s.rawTimes)&&Array.isArray(s.events)&&s.events.every(e=>plain(e)&&Object.hasOwn(EVENT,e.kind));
function loadStore(){
 try{
  const raw=JSON.parse(localStorage.getItem(STORE)||'null');if(!plain(raw))return;
  store.slips=(Array.isArray(raw.slips)?raw.slips:[]).filter(goodSlip).slice(0,KEEP);
  for(const [k,b] of Array.isArray(raw.best)?raw.best.filter(Array.isArray):[])if(typeof k==='string'&&plain(b)&&isNum(b.et))store.best.set(k,{et:b.et,sixty:isNum(b.sixty)?b.sixty:null});
  store.slips.forEach(noteBest);
 }catch{storing=storageWorks()}
}
function storageWorks(){try{localStorage.setItem(STORE+'.test','1');localStorage.removeItem(STORE+'.test');return true}catch{return false}}
function writeStore(){try{localStorage.setItem(STORE,JSON.stringify({version:1,slips:store.slips,best:[...store.best]}));storing=true}catch{storing=false}}
function save(s){store.slips.unshift(s);store.slips.length=Math.min(store.slips.length,KEEP);noteBest(s);shownSlip=s;writeStore()}

// ---------- #build= links ----------
function payload(){
 const {car,engine=null,parts,mode,boost=null,nos,sets,combos,tune}=st.c;
 return {car,engine,parts:[...parts],mode,boost,...(nos!=null?{nos}:{}),...(sets===false?{sets}:{}),...(combos===false?{combos}:{}),...(tune?{tune}:{}),
  suspension:{...st.tune,stageSec:st.stage,driver:st.driver,surfacePreset:st.preset,trackSeed:st.seed,...st.weather}};
}
const encode=p=>'#build='+encodeURIComponent(JSON.stringify(p));
const WEATHER={ambientTempC:[-30,55],trackTempC:[-20,75],windMph:[-40,40],gustMph:[0,25]};
/** Engine tune values pass through to the other benches, so keep any plain setting and drop everything else. */
function cleanTune(raw,items){
 if(raw==null)return null;
 if(!plain(raw))throw TypeError('Invalid tune');
 const out={},bad=[],ok=v=>isNum(v)||typeof v==='boolean'||typeof v==='string'&&/^[\w-]{1,24}$/.test(v)||Array.isArray(v)&&v.length<=16&&v.every(isNum);
 for(const [k,v] of Object.entries(raw))if(/^[a-z]\w{1,31}$/i.test(k)&&!(k in Object.prototype)&&ok(v))out[k]=v;else if(v!=null)bad.push(k.slice(0,32));
 if(typeof out.tractionControl==='boolean')out.tractionControl=out.tractionControl?100:0;
 if(bad.length)items.push('Ignored engine settings: '+bad.join(', '));
 return Object.keys(out).length?out:null;
}
/** Reads a link. Parts that are unknown, doubled or do not fit are left out and named. A broken car, engine or link is refused. */
function readLink(text){
 if(text.length>20000)throw RangeError('The link is too long');
 const p=JSON.parse(decodeURIComponent(text.slice(7))),items=[];
 if(!plain(p)||!Array.isArray(p.parts)||p.parts.length>100)throw TypeError('Invalid build');
 const c={car:p.car,engine:p.engine??null,parts:[],mode:p.mode??'protected',boost:p.boost??null},slots=new Set(),unknown=[],lost=[];
 if(p.nos!=null)c.nos=p.nos;
 R.validate(c);
 for(const id of p.parts){
  if(typeof id!=='string'||!Object.hasOwn(M.byId,id)||M.byId[id].bench){unknown.push(String(id).slice(0,40));continue}
  const slot=C.slotKeyOf(M.byId[id]);if(slots.has(slot)){lost.push(M.byId[id].name+' (slot already used)');continue}
  slots.add(slot);c.parts.push(id);
 }
 for(let b;(b=new Fit.Build(c.car,c.parts,c.engine)).incompatible.length;){const bad=new Map(b.incompatible);for(const [n,why] of bad)lost.push(n+' ('+why+')');c.parts=c.parts.filter(id=>!bad.has(M.byId[id].name))}
 if(unknown.length)items.push('Dropped unknown parts: '+unknown.join(', '));
 if(lost.length)items.push('Dropped parts: '+lost.join('; '));
 for(const k of ['sets','combos'])if(p[k]===false)c[k]=false;
 const tune=cleanTune(p.tune,items);if(tune)c.tune=tune;
 const next=fresh(c);
 if(p.suspension!=null){
  const s=p.suspension;if(!plain(s))throw TypeError('Invalid suspension settings');
  const known=new Set(['driver','surfacePreset']),skip=[],read=(k,lo,hi,put)=>{known.add(k);if(!Object.hasOwn(s,k)||s[k]==null)return;if(!isNum(s[k])){skip.push(k);return}const v=clamp(s[k],lo,hi);put(v);if(v!==s[k])items.push('Limited '+k+' to '+v)};
  const whole=(k,put)=>read(k,0,MAX_SEED,v=>Number.isInteger(v)?put(v):skip.push(k));
  for(const [k,l] of Object.entries(LIMITS))read(k,l.min,l.max,v=>{next.tune[k]=v});
  read('stageSec',0,8,v=>{next.stage=v});
  next.weather={};for(const [k,[lo,hi]] of Object.entries(WEATHER))read(k,lo,hi,v=>{next.weather[k]=v});
  whole('trackSeed',v=>{next.seed=v});whole('viewSeed',v=>{next.seed=v});   // the suspension lab shows viewSeed
  if(s.driver===false)next.driver=false;
  if(PRESETS.includes(s.surfacePreset))next.preset=s.surfacePreset;else if(s.surfacePreset!=null)skip.push('surfacePreset');
  skip.push(...Object.keys(s).filter(k=>!known.has(k)).map(k=>k.slice(0,32)));
  if(skip.length)items.push('Ignored suspension settings: '+skip.join(', '));
 }
 return {next,items};
}
function fromHash(){
 if(!location.hash.startsWith('#build='))return false;
 try{
  const {next,items}=readLink(location.hash);
  if(!apply(next))throw Error($('message').textContent);
  const t=next.c.tune||{},U=V.x.g.unlocks,locked=new Set(V.ch.appliedTune.locked);
  if('launchRpm' in t&&!U.has('launch_control'))locked.add('launchRpm');if('shiftRpm' in t&&!U.has('rev_limit'))locked.add('shiftRpm');
  if(locked.size)items.push('Locked by this ECU or gearbox, so not used: '+[...locked].join(', '));
  const slack=Object.keys(next.tune).filter(k=>V.rig.locked.includes(k));if(slack.length)items.push('No hardware for: '+slack.map(k=>SLIDERS[k][0]).join(', '));
  const unused=new Fit.Build(next.c.car,next.c.parts,next.c.engine).unused.filter(([n])=>byName.get(n)?.subcategory!=='suspension');if(unused.length)items.push('No effect on this car: '+unused.map(u=>u[0]).join(', '));
  notice('Build loaded from the link',items);
 }catch(e){const why=e.message;if(!V)apply(fresh(STARTERS[0].build()));message('Could not load the build link. '+why)}
 return true;
}

// ---------- drawing ----------
const mix=(a,b,u)=>typeof a==='number'?typeof b==='number'?a+(b-a)*u:a:Array.isArray(a)?b?a.map((v,i)=>mix(v,b[i],u)):a:a&&typeof a==='object'?b?Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k],u)])):a:a;
/** Row at time t between two samples of a 120 Hz list. */
function rowAt(list,t){
 const i=clamp(Math.floor(t*120+1e-6),0,Math.max(0,list.length-2)),a=list[i],b=list[i+1]||a,u=b.t>a.t?clamp((t-a.t)/(b.t-a.t),0,1):0;
 return u?{...mix(a,b,u),gear:a.gear}:a;
}
/** Sizes the canvas to its box and clears it. */
function fit(canvas){
 const w=canvas.clientWidth||340,h=canvas.clientHeight||240,dpr=Math.min(2,globalThis.devicePixelRatio||1),g=canvas.getContext('2d');
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.lineJoin=g.lineCap='round';g.setLineDash([]);g.globalAlpha=1;
 return {g,w,h};
}
function line(g,pts,color,width=2,dash=[]){g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();g.setLineDash([])}
function disc(g,x,y,r,fill,stroke,width=1.5){g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}}
function words(g,text,x,y,{color=ink,align='left',size=12,bold=false}={}){
 g.font=(bold?'700 ':'')+size+'px system-ui,sans-serif';g.textAlign=align;const w=g.measureText(text).width||0;
 g.fillStyle='rgba(8,13,18,.72)';g.fillRect(align==='right'?x-w-4:align==='center'?x-w/2-4:x-4,y-size,w+8,size+5);
 g.fillStyle=color;g.fillText(text,x,y);
}
function arrow(g,x0,y0,x1,y1,color){
 const a=Math.atan2(y1-y0,x1-x0),s=7;if(Math.hypot(x1-x0,y1-y0)<3)return;
 line(g,[[x0,y0],[x1,y1]],color,4);line(g,[[x1-s*Math.cos(a-.5),y1-s*Math.sin(a-.5)],[x1,y1],[x1-s*Math.cos(a+.5),y1-s*Math.sin(a+.5)]],color,3);
}
/** Surface pattern, fixed to the road so it scrolls with the car. Each kind has its own mark, so color is never the only cue. */
function texture(g,kind,X,a,b,top,bottom){
 const px=X(1)-X(0),step=2**Math.ceil(Math.log2(9/px)),h=bottom-top;
 g.save();g.beginPath();g.rect(X(a),top,X(b)-X(a),h);g.clip();g.lineWidth=1.5;
 if(kind==='groove'){g.strokeStyle='rgba(10,14,20,.7)';for(const y of [.3,.62]){g.lineWidth=h*.14;g.beginPath();g.moveTo(X(a),top+h*y);g.lineTo(X(b),top+h*y);g.stroke()}}
 for(let i=Math.floor(a/step)-1;i*step<b;i++){
  const x=X(i*step),y=top+h*(.12+.8*hash(i,3)),s=step*px;
  g.beginPath();
  if(kind==='prep'||kind==='dew'){g.strokeStyle=kind==='prep'?'rgba(160,255,225,.38)':'rgba(190,240,255,.45)';g.moveTo(x,bottom);g.lineTo(x+h*.6,top);if(kind==='dew'){g.moveTo(x,top);g.lineTo(x+h*.6,bottom)}g.stroke()}
  else if(kind==='tar'){g.strokeStyle='#8d6d62';g.moveTo(x,top+h*.45);g.quadraticCurveTo(x+s*.25,top+h*.15,x+s*.5,top+h*.45);g.quadraticCurveTo(x+s*.75,top+h*.75,x+s,top+h*.45);g.stroke()}
  else if(kind==='paint'){if(i%2===0){g.fillStyle='rgba(20,26,32,.55)';g.fillRect(x,top,s,h)}}
  else if(kind==='heave'){g.strokeStyle='rgba(255,206,170,.5)';g.moveTo(x-s*.5,top+h*.7);g.quadraticCurveTo(x,top+h*.1,x+s*.5,top+h*.7);g.stroke()}
  else{const dust=kind==='dust',r=dust?2.6:1.8;g.fillStyle=dust?'rgba(255,214,140,.85)':kind==='concrete'?'rgba(20,26,32,.4)':'rgba(205,216,224,.28)';for(let j=0;j<(dust?3:2);j++)g.fillRect(x+s*hash(i,j),top+h*(.1+.8*hash(i,j+9)),r,r);if(!dust&&kind!=='concrete')g.fillRect(x,y,s*.3,1)}
 }
 g.restore();
}
/** Road in section from its surface down to `bottom`. X takes meters, Y height in meters, up is how many times real height is drawn. */
function road(g,w,bottom,X,Y,x0,x1,up,named=true){
 const {track}=V,Xf=ft=>X(ft*FT),a=x0/FT,b=x1/FT,z=ft=>Y(track.sampleAt(ft).elevationM*up),pts=[],end=track.patches.length-1;
 for(let px=0;px<=w+3;px+=4)pts.push([px,z(a+(b-a)*px/w)]);
 const top=Y(0)-1;
 g.save();g.beginPath();g.moveTo(0,bottom);for(const p of pts)g.lineTo(...p);g.lineTo(w,bottom);g.closePath();g.clip();
 g.fillStyle='#2a3138';g.fillRect(0,top-30,w,bottom-top+30);
 for(const p of track.patches){
  const s=Math.max(a,p.id?p.startFt:-1e3),e=Math.min(b,p.id===end?1e6:p.endFt);if(e<=s)continue;
  g.fillStyle=PATCH[p.kind][1];g.fillRect(Xf(s),top-30,Xf(e)-Xf(s)+1,bottom-top+30);texture(g,p.kind,Xf,s,e,top-2,Math.min(bottom,top+24));
 }
 g.restore();line(g,pts,'#dfe7ec',2);
 for(const f of track.features)if(f.ft>a&&f.ft<b)line(g,[[Xf(f.ft),z(f.ft)-4],[Xf(f.ft),z(f.ft)+16]],amber,f.kind==='seam'?3:1.5,f.kind==='seam'?[]:[3,3]);
 // The label stays on screen for as long as its patch does.
 if(named)for(const p of track.patches){const s=Xf(p.id?Math.max(a,p.startFt):a),e=Xf(p.id===end?b:Math.min(b,p.endFt));if(e-s>70)words(g,PATCH[p.kind][0]+(e-s>200?' '+p.label+' · grip ':' ')+p.gripMult.toFixed(2),Math.max(6,s+5),bottom-7,{size:11})}
}
/* Original side silhouettes. u runs from the rear axle (0) to the front axle (1), z is meters above the ground. */
const TAIL=[[-.33,.25],[-.36,.5],[-.345,.82]],NOSE=[[1.05,.89],[1.25,.77],[1.33,.6],[1.345,.36],[1.29,.22],[.5,.19]];
const SHAPES={
 Coupe:[[...TAIL,[-.28,.95],[-.08,1.0],[.1,1.2],[.25,1.32],[.42,1.34],[.58,1.24],[.78,.98],...NOSE],[[0,1.0],[.14,1.2],[.27,1.28],[.41,1.29],[.54,1.2],[.7,.99]]],
 Sedan:[[...TAIL,[-.26,1.0],[-.12,1.03],[.03,1.28],[.16,1.42],[.45,1.44],[.62,1.32],[.82,1.02],...NOSE],[[-.03,1.05],[.08,1.27],[.19,1.36],[.44,1.38],[.57,1.28],[.74,1.03]]],
 Hatchback:[[[-.27,.25],[-.3,.5],[-.3,.9],[-.23,1.12],[-.12,1.38],[.05,1.45],[.42,1.45],[.6,1.32],[.82,1.02],...NOSE],[[-.15,1.08],[-.06,1.33],[.07,1.39],[.41,1.39],[.55,1.29],[.74,1.03]]],
 Wagon:[[[-.35,.25],[-.38,.5],[-.37,.95],[-.32,1.3],[-.24,1.44],[.0,1.47],[.42,1.47],[.6,1.34],[.82,1.03],...NOSE],[[-.28,1.05],[-.22,1.36],[.0,1.41],[.41,1.41],[.56,1.3],[.74,1.04]]],
 Roadster:[[...TAIL,[-.28,.93],[.0,.97],[.12,1.1],[.2,1.0],[.5,.97],[.6,1.2],[.63,1.19],[.72,.98],...NOSE],[[.52,1.0],[.59,1.16],[.69,.99]]]
};
/** The body, in the solver's body frame, so squat and pitch need no extra math. */
function drawBody(g,f,X,Y,k,{lift=0,tilt=0,fill='#2c3d4d',edge='#8ba0b2',stripe=hot}={}){
 const r=V.rig,[body,glass]=SHAPES[V.ch.car.body]||SHAPES.Coupe,L=r.wheelbaseM,at=([u,z])=>[u*L-r.cgToRear,z-r.cgSprung];
 const trace=list=>{const p=list.map(at),n=p.length,m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];g.beginPath();g.moveTo(...m(p[n-1],p[0]));p.forEach((q,i)=>g.quadraticCurveTo(...q,...m(q,p[(i+1)%n])));g.closePath()};
 g.save();g.translate(X(f.chassis.x),Y(f.chassis.z+lift));g.scale(k,-k);g.rotate(f.chassis.pitchDeg*RAD+tilt);g.lineWidth=2/k;
 trace(body);if(fill){g.fillStyle=fill;g.fill()}g.strokeStyle=edge;g.stroke();
 trace(glass);if(fill){g.fillStyle='#101b25';g.fill()}g.stroke();
 if(fill){g.save();trace(body);g.clip();g.fillStyle=stripe;g.fillRect(-r.cgToRear-.9,.60-r.cgSprung,L+1.9,.045);for(const x of [-r.cgToRear,r.cgToFront]){g.beginPath();g.arc(x,r.radiusM+.02-r.cgSprung,r.radiusM+.05,0,TAU);g.fillStyle=dark;g.fill()}g.restore()}
 g.restore();
}
const RIM={street:.72,performance:.7,radial:.62,street_slick:.58,drag_slick:.56,pro_mod_slick:.52};
/** One tire. The outline flattens on the real road height, and the tread lags the rim by the solver's own wrap angle. fine adds the sidewall cords. */
function drawTire(g,X,Y,k,W,free,kind,{up=1,fine=false,tempC=null}={}){
 const {track,rig}=V,cx=X(W.x),cz=W.z+W.groundY*(up-1),cy=Y(cz),rim=rig.radiusM*RIM[kind],phi=W.wrinkleDeg*RAD;
 // th is measured from straight down, positive toward the nose. Rolling forward carries the bottom of the tire backward.
 const reach=th=>{const c=Math.cos(th);if(c<.3)return free;let q=free;for(let i=0;i<2;i++){const ground=track.sampleAt((W.x+q*Math.sin(th))/FT).elevationM*up;q=Math.min(free,Math.max(rim*1.02,(cz-ground)/c))}return q};
 const spot=(th,q)=>[cx+q*Math.sin(th)*k,cy+q*Math.cos(th)*k],n=fine?72:36;
 g.beginPath();for(let i=0;i<=n;i++){const th=-Math.PI+TAU*i/n;g.lineTo(...spot(th,reach(th)))}g.closePath();
 const [cold,greasy]=S.TIRES[kind].warm;
 g.fillStyle='#1b2026';g.fill();g.strokeStyle=tempC==null?'#5c6873':tempC<cold?'#6fa8d8':tempC>greasy?coral:mint;g.lineWidth=fine?4:2;g.stroke();
 const turn=-W.wheelAngle;
 if(fine){
  // Sidewall cords from rim to tread. Unloaded they are straight. Torque sweeps them back and folds them where the tire is squashed.
  for(let i=0;i<36;i++){
   const a=turn+TAU*i/36,near=Math.exp(-((Math.atan2(Math.sin(a+phi),Math.cos(a+phi))/.75)**2)),out=reach(a+phi)-.012,pts=[];
   for(let j=0;j<=8;j++){const s=j/8,fold=Math.sin(TAU*s)*near*phi*.55;pts.push(spot(a+phi*s+fold,rim+(out-rim)*s))}
   line(g,pts,near>.3&&Math.abs(phi)>.05?'rgba(237,189,119,'+clamp(.25+near*Math.abs(phi)*2.4,0,.95)+')':'rgba(166,179,190,.38)',near>.3?2:1.2);
  }
 }
 disc(g,cx,cy,rim*k,'#39454f','#aab6bf',fine?3:1.5);disc(g,cx,cy,rim*.84*k,'#222b33');
 for(let i=0;i<5;i++){const a=turn+TAU*i/5;line(g,[spot(a,rim*.16),spot(a,rim*.86)],'#8d9aa5',Math.max(1.5,rim*k*.13))}
 disc(g,cx,cy,rim*.2*k,'#c3ccd3');
 if(!fine)return;
 // Index marks: they line up at rest, so the gap between them is the wrap.
 line(g,[spot(turn,rim*.8),spot(turn,rim)],hot,5);line(g,[spot(turn+phi,reach(turn+phi)-.05),spot(turn+phi,reach(turn+phi))],hot,5);
 if(W.normalLb>0){const half=W.patchLengthMm/2000,y=Y(track.sampleAt(W.x/FT).elevationM*up)+2;line(g,[[X(W.x-half),y],[X(W.x+half),y]],hot,5)}
}
/** Coil between two points, seen from the side, with the damper inside it. */
function drawCoil(g,p,q,k,hit){
 const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len,on=(s,o)=>[p[0]+dx*s-uy*o,p[1]+dy*s+ux*o],r=.052*k,turns=7;
 line(g,[on(0,0),on(1,0)],'#d4dce2',Math.max(2,.018*k));line(g,[on(.5,0),on(1,0)],'#55636f',Math.max(4,.05*k));
 for(const back of [true,false])for(let i=0;i<turns;i++){const a=.1+.76*i/turns,b=.76/turns;line(g,back?[on(a+b/2,r),on(a+b,-r)]:[on(a,-r),on(a+b/2,r)],back?'#8a4a35':hit?amber:hot,Math.max(2,.019*k))}
 for(const s of [.08,.88])line(g,[on(s,-r*1.25),on(s,r*1.25)],'#c3ccd3',Math.max(2,.018*k));
 for(const e of [p,q])disc(g,...e,Math.max(3,.018*k),'#d4dce2',dark);
}
function rod(g,p,q,k,color){line(g,[p,q],dark,Math.max(5,.04*k));line(g,[p,q],color,Math.max(3,.026*k));for(const e of [p,q])disc(g,...e,Math.max(3,.02*k),'#d4dce2',dark)}
/** Smoke from slipping driven tires, over the last .9 s of the trail. */
function smoke(g,X,Y,k,v){
 v.trail.forEach(({t,f},i)=>{
  const age=v.now-t;if(age<0||age>.9||calm&&i%3)return;
  for(const key of V.driven){const W=f[key],s=clamp((W.slip-.3)/.7,0,1);if(!s||!W.normalLb)continue;const r=hash(Math.round(t*30),key.length);disc(g,X(W.x-.2+age*f.mph*.05-r*.2-age*.25),Y(.08+age*(.5+r*.5)),(.07+age*(.5+.3*r))*k,'rgba(214,222,228,'+(.3*s*(1-age/.9))+')')}
 });
}
/** Sparks where the wheelie-bar casters press on the road. */
function sparks(g,X,Y,v){
 for(const {t,f} of v.trail){
  const a=v.now-t,bar=f.links.wheelieBar;if(a<0||a>.3||!bar||!(f.links.barForceLb>0))continue;
  for(let j=0;j<(calm?2:8);j++){
   const i=Math.round(t*30),b=a+hash(i,j+11)*.033,vx=f.mph*MPH*.35-1.2-2*hash(i,j),vz=.8+2.2*hash(i,j+5),pos=q=>[X(bar[1].x+vx*q),Y(Math.max(.005,bar[1].z+.02+vz*q-4.9*q*q))];
   line(g,[pos(b),pos(Math.max(0,b-.014))],hash(i,j+7)>.5?amber:'#ffd9a8',2);
  }
 }
}
function drawCloseup(v){
 const {g,w,h}=fit($('view')),{rig}=V,{f}=v,axle=V.driven[0],front=axle==='front',W=f[axle],link=f.links,bars=!front&&link.wheelieBar;
 const k=Math.min(w/(bars?2.35:1.95),h/1.2),mid=W.x+(bars?-.4:front?-.1:.3),gy=h-50,X=x=>(x-mid)*k+w/2,Y=z=>gy-z*k,P=p=>[X(p.x),Y(p.z)],x0=mid-w/2/k,x1=mid+w/2/k;
 road(g,w,h,X,Y,x0,x1,1);
 for(let ft=Math.ceil(x0/FT);ft<x1/FT;ft++)line(g,[[X(ft*FT),gy-2],[X(ft*FT),gy-(ft%5?6:14)]],'rgba(223,231,236,.5)',1);
 drawBody(g,f,X,Y,k,{fill:null,edge:'#3d4d5a'});
 const coil=front?link.coilFront:link.coilRear;
 // Frame rail: joins the pick-up points that ride on the body.
 if(!front)line(g,[P(link.lower[1]),P(link.upper[1]),P(link.coilRear[0])],'#4d5f6e',Math.max(6,.05*k));
 smoke(g,X,Y,k,v);
 drawTire(g,X,Y,k,W,V.free[axle],rig.tireKind,{fine:true,tempC:v.temp});
 if(front)rod(g,[X(W.x),Y(W.z)],P(coil[1]),k,'#8ba0b2');            // the solver has no front link points, so only the strut is drawn
 else{
  // Axle housing: turns with the links, and the snout points at the gearbox.
  g.save();g.translate(X(W.x),Y(W.z));g.scale(k,-k);g.rotate(W.housingDeg*RAD);g.fillStyle='#53636f';g.strokeStyle='#c3ccd3';g.lineWidth=2/k;
  for(const shape of [[[-.035,-.1],[.03,-.1],[.012,.15],[-.045,.15]],[[.05,-.05],[.2,-.028],[.2,.028],[.05,.05]]]){g.beginPath();shape.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fill();g.stroke()}
  g.beginPath();g.arc(0,0,.085,0,TAU);g.fill();g.stroke();g.restore();
  const ic=P(link.instantCenter),seen=ic[0]<w-80;
  for(const key of ['upper','lower']){line(g,[P(link[key][1]),ic],cyan,1.5,[6,5]);rod(g,P(link[key][0]),P(link[key][1]),k,key==='upper'?cyan:'#4fb0d4')}
  if(ic[0]<w-8){g.save();g.translate(...ic);g.rotate(Math.PI/4);g.fillStyle=cyan;g.fillRect(-5,-5,10,10);g.restore()}
  if(seen)words(g,'Instant center',ic[0],Math.min(gy-8,ic[1]+20),{align:'center',color:cyan,size:11});
  words(g,'Anti-squat '+num(rig.antiSquatPct)+'%'+(seen?'':' · center →'),w-8,36,{align:'right',color:cyan,size:11});
  if(bars){
   const tip=link.wheelieBar[1],c=[X(tip.x),Y(tip.z+.05)],load=link.barForceLb;rod(g,P(link.wheelieBar[0]),c,k,amber);disc(g,...c,.05*k,'#1b2026',load>0?hot:'#c3ccd3',3);sparks(g,X,Y,v);
   if(load>0){const y=Math.max(76,c[1]-14-load*.00016*k);arrow(g,c[0],c[1]-8,c[0],y,amber);words(g,'Bars '+num(load)+' lb',Math.max(8,c[0]-20),y-12,{color:amber,size:11})}
  }
 }
 drawCoil(g,P(coil[0]),P(coil[1]),k,W.compressionMm>(front?rig.bumpFrontM:rig.bumpRearM)*1000-8);
 // Forces at the contact patch.
 const base=Y(W.groundY),xN=X(W.x),xL=X(W.x-V.free[axle]-.08);
 if(W.normalLb>0){const y=Math.max(76,base-8-W.normalLb*.00017*k);arrow(g,xL,base-4,xL,y,mint);words(g,num(W.normalLb)+' lb load',Math.max(46,xL),y-8,{align:'center',color:mint,size:11})}else words(g,'Tire in the air',xN,base-12,{align:'center',color:amber});
 if(v.thrustLb>20){arrow(g,xN,base+11,Math.min(w-14,xN+v.thrustLb*.00011*k),base+11,hot);words(g,(v.replay?'':'≈')+num(v.thrustLb)+' lb thrust'+(rig.drive==='AWD'?', both axles':''),xN-8,base+16,{align:'right',color:hot,size:11})}
 const tag=STATUS[f.status]||['['+f.status.toUpperCase()+']','ok'];
 words(g,v.time.toFixed(2)+' s · '+num(f.mph,1)+' mph',8,18,{bold:true});
 words(g,'Wrap '+num(W.wrinkleDeg,1)+'° · slip '+num(W.slip*100)+'%',8,36);
 words(g,(W.compressionMm>=0?'Squat ':'Extension ')+num(Math.abs(W.compressionMm)/25.4,2)+' in',8,54);
 words(g,tag[0],w-8,18,{align:'right',color:TONE[tag[1]],bold:true});
}
const BOARDS=[[0,'START'],[60,'60 ft'],[330,'330 ft'],[660,'⅛ mile'],[1000,'1000 ft'],[END,'¼ mile']];
/** Drawable frame for the rival, from its trace row and this car's resting heights. */
function rivalFrame(row){
 const r=V.rig,rest=race.rest,x=row.feet*FT,pitch=(row.pitchDeg||0)*RAD,fc=(row.frontCompMm||0)/1000,rc=(row.rearCompMm||0)/1000;
 const wheel=(key,x,driven)=>({x,z:rest[key].z-rest[key].groundY+V.track.sampleAt(x/FT).elevationM,groundY:V.track.sampleAt(x/FT).elevationM,wheelAngle:row.feet*FT/r.radiusM,wrinkleDeg:driven?row.wrinkleDeg||0:0,normalLb:1});
 return {chassis:{x:x-r.cgToFront*Math.cos(pitch),z:r.cgSprung-(fc*r.cgToRear+rc*r.cgToFront)/r.wheelbaseM,pitchDeg:row.pitchDeg||0},front:wheel('front',x,V.driven.includes('front')),rear:wheel('rear',x-r.wheelbaseM,V.driven.includes('rear'))};
}
function drawStrip(v){
 const {g,w,h}=fit($('view')),{f}=v,up=10,dual=st.ai!=='solo',row=dual?race.ai&&v.green>0?race.ai.sampleAtTime(v.green):{feet:0,mph:0}:null,rival=dual?rivalFrame(row):null;
 // After the auto-cut the camera pulls back from the axle.
 const yP=h-32,yA=dual?Math.round(h*.5):yP,wide=Math.min(w/(w<520?7.4:10.5),dual?(yP-yA)/1.5:(h-76)/1.8),pull=cam==='auto'&&!calm&&v.moving?ease((v.time-CAP)/.5):1;
 const k=lerp(wide*1.7,wide,pull),mid=lerp(f.rear.x+1,(f.front.x+f.rear.x)/2+.6,pull),X=x=>(x-mid)*k+w/2,x0=mid-w/2/k,x1=mid+w/2/k,Yp=z=>yP-z*k,Ya=z=>yA-z*k;
 // Wall and light poles, at half speed so they read as far away.
 const wall=Math.min(yA-34,1.05*k);g.fillStyle='#111a22';g.fillRect(0,yA-wall,w,wall);line(g,[[0,yA-wall],[w,yA-wall]],'#2b3945',2);
 for(let i=Math.floor((x0*.5-9)/9);i<=(x0*.5+(x1-x0)+9)/9;i++){const x=(i*9-x0*.5)*k;line(g,[[x,yA-wall],[x,26]],'#22303b',3);line(g,[[x-14,26],[x+14,26]],'#5a6b78',4)}
 for(const [ft,name] of BOARDS){const x=X(ft*FT);if(x<-60||x>w+60)continue;const y=Math.max(64,yA-1.6*k);if(!ft&&yA-1.6*k<58){line(g,[[x,yA],[x,y]],'#c3ccd3',3);continue}   // no room above the cars: the painted line marks the start
  line(g,[[x,yA],[x,y]],'#c3ccd3',3);words(g,name,x,y-3,{align:'center',bold:true,size:13,color:ft===END?hot:ink})}
 const heave=c=>{const a=c.rear.groundY*(up-1),b=c.front.groundY*(up-1),r=V.rig;return {lift:(a*r.cgToFront+b*r.cgToRear)/r.wheelbaseM,tilt:(b-a)/r.wheelbaseM}};
 const kindOf=key=>V.driven.includes(key)?V.rig.tireKind:'street',car=(c,Y,look)=>{drawBody(g,c,X,Y,k,{...heave(c),...look});for(const key of ['rear','front'])drawTire(g,X,Y,k,c[key],V.free[key],kindOf(key),{up})};
 if(dual){
  g.fillStyle='#1a2229';g.fillRect(0,yA,w,yP-yA);road(g,w,Math.min(yA+18,yP),X,Ya,x0,x1,up,false);
  car(rival,Ya,{fill:'#3a3340',edge:'#a79bb0',stripe:cyan});
  const x=X(rival.chassis.x),gap=row.feet-f.feet,far=x<-20||x>w+20;
  words(g,far?(gap>0?'Rival +'+num(gap)+' ft →':'← Rival −'+num(-gap)+' ft'):'Rival',far?gap>0?w-8:8:clamp(x,24,w-24),far?yA-10:Math.max(80,yA-1.42*k),{color:cyan,size:12,align:far?gap>0?'right':'left':'center'});
 }
 road(g,w,h,X,Yp,x0,x1,up);
 for(const [ft] of [[0],[END]]){const x=X(ft*FT);if(x>-10&&x<w+10)for(let i=0;i<12;i++){g.fillStyle=(i%2)===(ft?0:1)?ink:dark;g.fillRect(x-3,yA+(h-yA)*i/12,6,(h-yA)/12)}}
 smoke(g,X,Yp,k,v);car(f,Yp,{});
 if(f.links.wheelieBar){const [a,b]=f.links.wheelieBar,lift=f.rear.groundY*(up-1);line(g,[[X(a.x),Yp(a.z+lift)],[X(b.x),Yp(b.z+lift+.05)]],amber,3);disc(g,X(b.x),Yp(b.z+lift+.05),Math.max(2.5,.05*k),dark,'#c3ccd3');sparks(g,X,Yp,v)}
 // Whole strip along the top, with both cars on it.
 const mw=w-16;for(const p of V.track.patches){g.fillStyle=PATCH[p.kind][1];g.fillRect(8+p.startFt/END*mw,6,(p.endFt-p.startFt)/END*mw+.5,8)}
 if(dual)disc(g,8+clamp(row.feet/END,0,1)*mw,10,5,cyan,dark,2);disc(g,8+clamp(f.feet/END,0,1)*mw,10,6,hot,ink,2);
 words(g,num(f.feet)+' ft · '+num(f.mph,1)+' mph',8,34,{bold:true});const tag=STATUS[f.status]||['['+f.status.toUpperCase()+']','ok'];words(g,tag[0],w-8,34,{align:'right',color:TONE[tag[1]],bold:true});
}

// ---------- one painted moment ----------
/** What the cameras need, from the live session or from the recorded launch. */
function moment(){
 const x=race.snap;
 if(replay?.on){
  const {r,t}=replay,f=rowAt(r.launchFrames,t),tr=rowAt(r.trace,t),trail=[];
  for(let i=Math.floor(Math.max(0,t-.9)*30)*4;i<=t*120&&i<r.launchFrames.length;i+=4)trail.push({t:r.launchFrames[i].t,f:r.launchFrames[i]});
  return {replay:true,f,temp:tr.tireTempC,thrustLb:tr.forceN/LBF,time:t,moving:true,now:t,trail,green:sinceGreen(t,x,t>r.rollout?r.rollout:0)};
 }
 return {replay:false,f:x.frame,temp:x.tireTempC,thrustLb:x.phase==='running'?race.push/LBF:0,time:x.time,moving:x.phase==='running'||x.finished,now:race.clock,trail:race.trail,green:sinceGreen(x.time,x,x.stripTime>0?x.time-x.stripTime:0)};
}
const closeNow=v=>cam==='close'||cam==='auto'&&(v.moving?v.time<=CAP+1e-9:live());
const BULBS={bulbPre:'preStage',bulbStage:'stage',bulb1:'amber1',bulb2:'amber2',bulb3:'amber3',bulbGreen:'green',bulbRed:'red'},LAMP={bulbPre:'white',bulbStage:'white',bulbGreen:'green',bulbRed:'red'};
let leds=null;
function paint(){
 if(tab!=='race')return;
 const v=moment(),x=race.snap,close=closeNow(v);
 if(close)drawCloseup(v);else drawStrip(v);
 $('view').dataset.camera=close?'close':'strip';
 const tree=['wait','tree'].includes(race.phase)||race.phase==='running'&&x.time<1.2;$('tree').hidden=!tree;
 if(tree){for(const [id,key] of Object.entries(BULBS))$(id).className=(LAMP[id]||'')+(x.bulbs[key]?' on':'');$('tree').setAttribute('aria-label','Christmas tree: '+(x.bulbs.red?'red light':x.bulbs.green?'green':x.bulbs.amber3?'last amber':x.bulbs.amber1||x.bulbs.amber2?'amber':'staged'))}
 const say=live()?x.callout:null;$('callout').hidden=!say;if(say){put('callout',say.text);$('callout').className=say.tone}
 const f=v.f,rpm=v.replay?f.rpm:x.rpm;
 leds??=[...$('leds').children];
 const lit=clamp(Math.round((rpm-x.shiftAt+2200)/220),0,10);leds.forEach((n,i)=>{n.className=i<lit?'on'+(i>7?' high':i>4?' mid':''):''});
 const spin=race.phase==='running'&&race.full>0&&x.gear<x.maxGear&&!shiftNow();$('leds').className=spin?'spin':live()&&x.shiftLight==='limiter'?'limit':'';
 $('tachFill').style.transform='scaleX('+clamp(rpm/x.redline,0,1).toFixed(3)+')';$('tachMark').style.left=clamp(x.shiftAt/x.redline*100,0,100).toFixed(1)+'%';
 const psi=v.replay?rowAt(replay.r.trace,replay.t).psi:race.meter.psi,[lo,hi]=S.TIRES[V.rig.tireKind].warm;
 put('rpm',num(rpm)+(spin?' rpm · SPINNING, WAIT':' rpm'));put('readGear',String((v.replay?f.gear:x.gear)||'N'));put('readMph',num(f.mph));put('readPsi',num(Math.max(0,psi),1));put('readTemp',num(v.temp)+'°C');put('readTempNote',v.temp<lo?'cold':v.temp>hi?'too hot':'ready');
 $('readTemp').className=v.temp<lo?'':v.temp>hi?'hot':'mint';
 pedals();
}
const HELD={gasBtn:'throttle',nosBtn:'nitrous'};
function pedals(){
 put('gasBtn',inp.throttle>0&&inp.throttle<1?'GAS '+num(inp.throttle*100)+'%':'GAS');
 const x=race?.snap;for(const [id,k] of Object.entries(HELD))$(id).className='pedal'+(inp[k]?' held':'');
 $('clutchBtn').className='pedal'+(inp.clutch||inp.brake?' held':'');
 $('shiftUpBtn').className='pedal'+(x&&live()&&(race.phase==='tree'&&st.drive==='tap'&&x.bulbs.green||race.phase==='running'&&shiftNow())?' ready':'');
}
const HINT={
 idle:()=>'Burnout first: tires start cold. Then stage.',burnout:()=>'Hold GAS until the tires read ready, then press 2.',
 wait:()=>st.drive==='clutch'?'Hold CLUTCH and GAS. Release the clutch on green.':'Hold GAS. Press SHIFT + on green.',
 running:()=>(st.drive==='clutch'?'Clutch in, shift on the glow. ':'Shift when SHIFT + glows. ')+(mouse?'Hold S to ease off.':'Slide GAS to ease.'),done:()=>''};
/** Buttons, hint and result. Runs when the phase changes, not every frame. */
function renderRace(){
 const p=race.phase,busy=live(),done=p==='done';
 $('race').className=p;
 for(const [id,k] of [['driveMode','drive'],['treeMode','tree'],['aiMode','ai']])$(id).value=st[k];
 $('raceOptions').hidden=busy;$('stageButtons').hidden=$('pads').hidden=done;$('burnoutBtn').disabled=busy;$('stageBtn').disabled=busy&&p!=='burnout';$('stopBtn').disabled=!busy;
 $('burnoutBtn').className=p==='idle'?'primary':'';$('stageBtn').className=p==='burnout'?'primary':'';
 $('hint').textContent=(HINT[p]||HINT.wait)();$('hint').hidden=done;$('clutchBtn').textContent=st.drive==='clutch'?'CLUTCH':'BRAKE';$('nosBtn').hidden=!V.ch.hasNitrous;
 $('result').hidden=!done;$('replay').hidden=!done;
 for(const [id,k] of [['camAuto','auto'],['camClose','close'],['camStrip','strip']])press(id,cam===k);
 if(done){
  const o=race.outcome,r=race.snap.result,ai=race.ai,by=o.margin==null?'':num(Math.abs(o.margin),3)+' s ('+num(o.feet)+' ft)';
  $('outcome').textContent={WIN:'WIN',LOSS:'LOSS',FOUL:'RED LIGHT FOUL',SOLO:'RUN COMPLETE','NO TIME':'NO TIME'}[o.code];
  $('result').className='box '+(o.code==='WIN'?'win':o.code==='SOLO'?'':'lose');
  $('margin').textContent=o.code==='FOUL'?'You left '+num(Math.abs(r.reactionTime),3)+' s before green.'+(ai?' The '+ai.skill+' rival wins'+(o.margin==null?'.':'. You crossed '+by+(o.margin>=0?' ahead':' behind')+'.'):' The time does not count as a best.')
   :o.code==='NO TIME'?'The car did not reach the finish in time.':!ai?'Solo pass. Pick a rival to race.':(o.code==='WIN'?'You beat':'You lost to')+' the '+ai.skill+' rival by '+by+'. Rival: '+num(ai.reactionTime,3)+' reaction, '+num(ai.pass.et,3)+' ET.';
  $('resultTiles').replaceChildren(...[['ET',num(r.et,3)],['60 ft',num(r.sixtyFt,3)],['Reaction',num(r.reactionTime,3)],['Trap mph',num(r.trap,1)]].map(([k,v])=>el('div',{},el('b',{text:v}),el('span',{class:'sub',text:k}))));
  $('slipBtn').disabled=r.et==null;renderReplay();
 }
 paint();
}
function renderReplay(){
 if(!replay)return;
 $('playBtn').textContent=replay.playing?'Pause':'Play';put('replayClock',replay.t.toFixed(3)+' of 1.600 s');$('scrub').value=Math.round(replay.t*1000);$('scrub').setAttribute('aria-valuetext',replay.t.toFixed(3)+' seconds');
 for(const [id,s] of SPEEDS)press(id,replay.speed===s);
}
const SPEEDS=[['speed20',.2],['speed50',.5],['speed100',1]];
function playReplay(on,from){if(!replay)return;if(from!=null)replay.t=from;else if(on&&replay.t>=CAP)replay.t=0;replay.on=true;replay.playing=on;renderReplay();paint();if(on)startLoop();else stopLoop()}

// ---------- sound ----------
/** Optional synth: engine note, turbo whistle, tire hiss and tree beeps. Off by default. A browser without audio just stays silent. */
const audio={
 on:false,ctx:null,lamp:'',
 toggle(){this.on=!this.on;$('soundBtn').textContent=this.on?'Sound on':'Sound off';press('soundBtn',this.on);if(this.on)this.ensure();else this.silence()},
 ensure(){
  if(!this.on)return;
  try{
   if(!this.ctx){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    const a=new AC(),gain=()=>{const n=a.createGain();n.gain.value=0;n.connect(a.destination);return n},osc=(type,to)=>{const n=a.createOscillator();n.type=type;n.connect(to);n.start();return n};
    const engGain=gain(),filter=a.createBiquadFilter();filter.type='lowpass';filter.connect(engGain);const eng=osc('sawtooth',filter),low=osc('triangle',filter),turboGain=gain(),turbo=osc('sine',turboGain);
    const hissGain=gain(),band=a.createBiquadFilter();band.type='bandpass';band.frequency.value=1650;band.Q.value=2.4;band.connect(hissGain);
    const buf=a.createBuffer(1,a.sampleRate,a.sampleRate),data=buf.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const noise=a.createBufferSource();noise.buffer=buf;noise.loop=true;noise.connect(band);noise.start();
    Object.assign(this,{ctx:a,engGain,filter,eng,low,turboGain,turbo,hissGain});
   }
   if(this.ctx.state==='suspended')this.ctx.resume();
  }catch{}
 },
 beep(freq,sec=.09,vol=.09){
  if(!this.on||!this.ctx)return;
  try{const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='square';o.frequency.value=freq;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+sec);o.connect(g);g.connect(this.ctx.destination);o.start(t);o.stop(t+sec)}catch{}
 },
 update(){
  if(!this.on||!this.ctx||!live())return;
  try{
   const t=this.ctx.currentTime,x=race.snap,psi=Math.max(0,race.meter.psi),hz=Math.max(24,x.rpm/60*(/Rotary/.test(V.ch.car.engine_layout)?1.35:.85)),to=(p,v,tau=.03)=>p.setTargetAtTime(v,t,tau);
   to(this.eng.frequency,hz);to(this.low.frequency,hz/2);to(this.filter.frequency,220+x.rpm*.18+(inp.throttle?650:0));to(this.engGain.gain,inp.throttle||race.phase==='running'?.09:.045);
   to(this.turbo.frequency,1150+psi*145);to(this.turboGain.gain,psi>1?Math.min(.04,psi*.0014):0);to(this.hissGain.gain,x.smoke>.06?Math.min(.06,x.smoke*.06):0);
   const b=x.bulbs,lamp=b.red?'R':b.green?'G':b.amber3?'3':b.amber2?'2':b.amber1?'1':'';
   if(lamp&&lamp!==this.lamp)this.beep(lamp==='R'?210:lamp==='G'?880:520,lamp>'3'?.2:.08,.1);this.lamp=lamp;
  }catch{}
 },
 silence(){this.lamp='';if(!this.ctx)return;try{for(const g of [this.engGain,this.turboGain,this.hissGain])g.gain.setTargetAtTime(0,this.ctx.currentTime,.04)}catch{}}
};

// ---------- input ----------
/* Full throttle on touch. Sliding the thumb down eases the pedal to 20%; S or the down arrow holds 60%. */
const KEY={KeyW:'gas',ArrowUp:'gas',KeyS:'ease',ArrowDown:'ease',Space:'clutch',KeyN:'nos'},EASE_PX=90;
let gasFrom=0,gasLevel=1;
function syncInputs(){
 const held=new Set([...touches.values(),...[...keys].map(k=>KEY[k])]),clutch=st.drive==='clutch';
 inp.throttle=!held.has('gas')?0:held.has('ease')?Math.min(.6,gasLevel):gasLevel;inp.clutch=clutch&&held.has('clutch');inp.brake=!clutch&&held.has('clutch');inp.nitrous=held.has('nos')&&V.ch.hasNitrous;pedals();
}
function bindPedal(id,down,up){
 const n=$(id),start=e=>{e.preventDefault();try{n.setPointerCapture(e.pointerId)}catch{}audio.ensure();down(e)};
 n.addEventListener('pointerdown',start);n.addEventListener('contextmenu',e=>e.preventDefault());
 for(const k of ['pointerup','pointercancel','lostpointercapture'])n.addEventListener(k,e=>up?.(e));
}
for(const [id,role] of [['gasBtn','gas'],['clutchBtn','clutch'],['nosBtn','nos']])bindPedal(id,e=>{touches.set(e.pointerId,role);if(role==='gas'){gasFrom=e.clientY||0;gasLevel=1}syncInputs()},e=>{if(touches.delete(e.pointerId)){if(role==='gas')gasLevel=1;syncInputs()}});
$('gasBtn').addEventListener('pointermove',e=>{if(touches.get(e.pointerId)!=='gas')return;gasLevel=clamp(Math.round((1-.8*(e.clientY-gasFrom)/EASE_PX)*20)/20,.2,1);syncInputs()});
// A pointer shifts on touch-down. detail 0 is a click from a keyboard or a screen reader.
for(const [id,up] of [['shiftUpBtn',true],['shiftDownBtn',false]]){bindPedal(id,()=>doShift(up));$(id).onclick=e=>{if(e?.detail===0)doShift(up)}}
const typing=()=>/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName||'');
window.addEventListener('keydown',e=>{
 if(tab!=='race'||typing()||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.code,shift={KeyE:1,ArrowRight:1,ShiftLeft:1,ShiftRight:1,KeyQ:-1,ArrowLeft:-1}[k];
 if(KEY[k]){if(!live())return;e.preventDefault();keys.add(k);syncInputs()}
 else if(shift){if(!live())return;e.preventDefault();if(!e.repeat)doShift(shift>0)}
 else if(!e.repeat&&k==='KeyB'&&!live())begin('burnout');
 else if(!e.repeat&&k==='KeyR'&&(!live()||race.phase==='burnout'))begin('stage');
});
window.addEventListener('keyup',e=>{if(keys.delete(e.code)){e.preventDefault();syncInputs()}});
window.addEventListener('blur',release);

// ---------- parts ----------
let cat=C.CATEGORIES[0].id,only=true,query='',type='',checks=new Map(),checkedFor=null,deltaTimer=null;
/** installed, ok (fits), amber (fits, no effect here) or red (does not fit), with the shared fitment rules' own reason. */
function check(p){
 if(checkedFor!==st.c){checkedFor=st.c;checks=new Map()}
 if(!checks.has(p.id))checks.set(p.id,look(p));
 return checks.get(p.id);
}
function look(p){
 const c=st.c,slot=C.slotKeyOf(p),old=inSlot(c,slot),has=old===p.id;
 const parts=has?c.parts:M.swap(c,[p.id]).parts,b=new Fit.Build(c.car,parts,c.engine),find=list=>list.find(u=>u[0]===p.name)?.[1];
 const own=find(b.incompatible);if(own)return {kind:'red',why:own};
 if(b.incompatible.length)return {kind:'red',why:'Remove '+b.incompatible[0][0]+' first. '+b.incompatible[0][1]};
 // The rig simulates every suspension kit, also those the fitment rules rate no better than the factory's.
 const idle=p.subcategory==='suspension'?null:find(b.unused);
 return {kind:has?'installed':idle?'amber':'ok',why:idle||'',old:has?null:old||null};
}
const matches=(p,words)=>{const text=[p.name,p.type_label,p.brand,...(p.aliases||[])].join(' ').toLowerCase();return words.every(w=>text.includes(w))};
const shows=p=>{const k=check(p).kind;return k==='installed'||!only||k==='ok'};
const ENGINE_CATS=new Set(['air_intake','exhaust','fueling','cooling','power_adder','electronics','internals']);
const countIn=id=>st.c.parts.filter(p=>C.SUBCATEGORY_ORDER[M.byId[p].subcategory]?.categoryId===id).length;
const slotName=s=>(s||'').replace(/_/g,' ').replace(/^./,x=>x.toUpperCase());
function card(p){
 const {kind,why,old}=check(p),rank=C.complexityOf(p),name=el('h4',{text:p.name});
 const status={installed:['Installed','ok'],ok:old?['Replaces current','']:['Fits','mute'],amber:['Amber: no effect','warn'],red:['Red: incompatible','bad']}[kind];
 const [label,act]=kind==='installed'?['Remove',()=>removePart(p.id)]:[old?'Swap':'Install',()=>fitPart(p.id)];
 return el('article',{class:'card '+kind,data:{id:p.id,kind,rank:String(rank)}},el('div',{class:'head'},name,el('span',{class:'price',text:money(p.price)})),
  el('div',{class:'tags'},pill(C.complexityLabel(rank),'c'+rank),pill(...status),p.subcategory==='weight_reduction'?pill(slotName(p.slot),'mute'):null),
  el('p',{},effect(p),el('span',{class:'delta'})),
  why||old?el('div',{class:'why',text:why||'Now fitted: '+M.byId[old].name}):null,
  el('button',{type:'button',text:kind==='red'?'Does not fit':label,class:kind==='installed'||kind==='red'?'':'go',disabled:kind==='red',onclick:act,'aria-label':(kind==='red'?'Does not fit':label)+' '+p.name}));
}
/** Power change on this build, from the shared engine. A few cards at a time, so the list appears at once. */
function fillDeltas(list){
 clearTimeout(deltaTimer);const todo=list.filter(([p])=>{const k=check(p).kind;return k==='ok'&&ENGINE_CATS.has(C.SUBCATEGORY_ORDER[p.subcategory].categoryId)}),base=V.x.crankHp;
 const some=()=>{
  for(const [p,node] of todo.splice(0,8)){
   let d;try{d=R.setup(M.swap(st.c,[p.id])).x.crankHp-base}catch{continue}
   node.children[2].children[0].textContent=Math.abs(d)<.5?' · no peak power change by itself':' · '+signed(d,1)+' hp on this build';
  }
  if(todo.length)deltaTimer=setTimeout(some,0);
 };
 if(todo.length)deltaTimer=setTimeout(some,0);
}
function renderList(){
 const wordsIn=query.toLowerCase().split(/\s+/).filter(Boolean),groups=C.groupCatalogParts(catalog,{filter:p=>wordsIn.length?matches(p,wordsIn):C.SUBCATEGORY_ORDER[p.subcategory].categoryId===cat});
 const all=groups.flatMap(g=>g.parts),types=[...new Map(all.filter(shows).map(p=>[p.subcategory,p.type_label])).entries()];
 if(!types.some(([k])=>k===type))type='';
 $('partType').replaceChildren(el('option',{value:'',text:'All types'}),...types.map(([k,t])=>el('option',{value:k,text:SUB_NAME[k]||t})));$('partType').value=type;$('partType').disabled=types.length<2;
 const list=all.filter(p=>shows(p)&&(!type||p.subcategory===type)),kinds=all.map(p=>check(p).kind),red=kinds.filter(k=>k==='red').length,idle=kinds.filter(k=>k==='amber').length;
 const nodes=[],made=[];let head='';
 for(const p of list){if(p.subcategory!==head){head=p.subcategory;nodes.push(el('h3',{text:SUB_NAME[head]||p.type_label}))}const n=card(p);nodes.push(n);made.push([p,n])}
 if(!list.length)nodes.push(el('p',{class:'note',text:wordsIn.length?'No part matches this search.':'Nothing here fits this build.'}));
 $('cards').replaceChildren(...nodes);
 $('listNote').textContent=(wordsIn.length?'Search · ':C.CATEGORIES.find(c=>c.id===cat).description+' ')+list.length+(list.length===1?' part':' parts')+(only&&red+idle?' · '+(red+idle)+' hidden ('+[red?red+' do not fit':'',idle?idle+' have no effect':''].filter(Boolean).join(', ')+')':'');
 press('compatBtn',only);$('compatBtn').textContent=only?'Compatible only':'Showing all';
 for(const n of $('cats').children)n.setAttribute('aria-pressed',String(!wordsIn.length&&n.dataset.cat===cat));
 const on=[...$('cats').children].find(n=>n.dataset.cat===cat);if(on&&!wordsIn.length)$('cats').scrollLeft=on.offsetLeft-($('cats').clientWidth-on.offsetWidth)/2;
 if(tab==='parts')fillDeltas(made);
}
/* Two rotary groups share vague catalog labels, and wheelie bars sit under weight parts. */
const SUB_NAME={apex_seals:'Apex seals',rotary_port_apex:'Rotary ports',weight_reduction:'Chassis and weight'};
function limitText(){
 const x=V.x,k=x.limit?.k,out=[];
 if(x.action!=='none'&&x.action!=='override'&&k)out.push(({control:'ECU control'}[k]||ImpactLab.LABEL[k])+' limit this build'+(x.action==='boost'?': boost is held at '+num(x.boost,1)+' of '+num(x.ask,1)+' psi':x.action==='revs'?': revs are held at '+num(x.rpm):x.action==='nitrous'?': nitrous starts at '+num(x.nos)+' rpm':': the throttle is held at '+num(x.load)+'%')+'.');
 if(x.slip)out.push(ImpactLab.LABEL[x.slip.k]+' passes '+num(x.hold)+' of '+num(x.engineTq)+' lb-ft.');
 return out.join(' ');
}
function renderParts(){
 const c=st.c,car=V.ch.car,cost=c.parts.reduce((a,id)=>a+(M.byId[id].price||0),0),total=car.shop_price+cost,left=BUDGET-total;
 const same=s=>{const b=s.build();return b.car===c.car&&(b.engine||null)===(c.engine||null)&&(s.key!=='drag'||[...b.parts].sort().join()===[...c.parts].sort().join())};
 for(const n of $('starters').children)n.setAttribute('aria-pressed',String(same(STARTERS.find(s=>s.key===n.dataset.key))));
 $('car').value=c.car;$('crankHp').textContent=num(V.x.crankHp)+' hp';$('wheelHp').textContent=num(V.x.wheelHp)+' hp';$('partCount').textContent=String(c.parts.length);
 $('budgetFill').style.transform='scaleX('+clamp(total/BUDGET,0,1).toFixed(3)+')';$('budgetFill').className=left<0?'over':'';
 $('budgetCost').textContent=money(car.shop_price)+' car + '+money(cost)+' parts';$('budgetLeft').textContent=left>=0?money(left)+' left of '+money(BUDGET):money(-left)+' over '+money(BUDGET)+' · test freely';$('budgetLeft').className='tag '+(left>=0?'ok':'warn');
 $('limitNote').textContent=limitText();$('limitNote').hidden=!$('limitNote').textContent;$('resetBtn').disabled=!c.parts.length&&!c.tune&&c.boost==null&&!c.engine;
 for(const n of $('cats').children){const count=countIn(n.dataset.cat),badge=n.children[0];badge.textContent=String(count);badge.hidden=!count;n.setAttribute('aria-label',C.CATEGORIES.find(k=>k.id===n.dataset.cat).label+', '+count+' fitted')}
 renderList();
}
/** Changes the build at once and free of charge (D-P7), then says what else moved with it. */
function setBuild(c,slot,title){
 const items=[],tune={...st.tune},was=st.c,cards=$('cards'),at=id=>[...cards.children].find(n=>n.dataset.id===id),focus=document.activeElement?.parentNode?.dataset?.id,top=focus&&at(focus)?.getBoundingClientRect().top;
 const gone=was.parts.filter(p=>!c.parts.includes(p)&&C.slotKeyOf(M.byId[p])!==slot);
 if(gone.length)items.push('Also removed '+gone.map(p=>M.byId[p].name).join(', ')+'.');
 const reset=keys=>{for(const k of keys)delete tune[k]};
 if(slot==='tire')reset(['tirePsi','tireTempC']);                    // each tire and link kit has its own default
 if(slot==='weight_reduction:rear_link')reset(['antiSquatPct']);
 if(slot==='induction')c={...c,boost:null};
 if(!apply({...st,c,tune}))return toast($('message').textContent);
 if(slot==='induction'&&isTurbo()&&c.parts.some(p=>C.slotKeyOf(M.byId[p])==='induction'))items.push('Boost starts at '+num(V.x.boost,1)+' psi.');
 toast([title,...items].join(' '));
 const now=focus&&at(focus);if(now){const d=now.getBoundingClientRect().top-top;if(d)window.scrollBy(0,d);now.children[now.children.length-1].focus({preventScroll:true})}
}
function fitPart(id){const p=M.byId[id],k=check(p);if(k.kind==='red'||k.kind==='installed')return;setBuild(M.swap(st.c,[id]),C.slotKeyOf(p),(k.old?'Swapped in ':'Installed ')+p.name+'.')}
function removePart(id){if(st.c.parts.includes(id))setBuild(M.remove(st.c,[id]),C.slotKeyOf(M.byId[id]),'Removed '+M.byId[id].name+'.')}
function newCar(c){if(apply(fresh(c))){notice('');toast(carName(V.ch.car)+' ready.')}}

// ---------- tune and track ----------
const SLIDERS={tirePsi:['Tire pressure','Driven tires. Low wraps more; too low folds the shoulders.'],frontReboundClicks:['Front rebound','1 lets the nose rise freely, 10 holds it down.'],
 rearBumpClicks:['Rear bump','1 soft, 10 stiff.'],rearReboundClicks:['Rear rebound','1 soft, 10 stiff. Too soft lets the axle hop.'],antiSquatPct:['Anti-squat','Moves the instant center up or down.'],
 wheelieBarHeightIn:['Wheelie bar height','Lower bars catch the nose sooner.'],tireTempC:['Tire temperature','For the rival and the variants. Your own tires start at 30 °C and warm in the burnout.'],
 stageSec:['Two-step spool','Boost built at the line. Hold gas on the tree to reach it.'],boost:['Boost target',''],launchRpm:['Launch rpm','Two-step limit at the line.'],shiftRpm:['Shift rpm','Sets the shift light, your perfect window and the rival’s shifts.']};
/** Why a slider in rig.locked does nothing on this build. */
const lockReason=(k,rig)=>k==='antiSquatPct'?(rig.drive==='RWD'?rig.linkLabel+' have no adjustment. Fit ladder bars or a 4-link.':'Adjustable rear links fit RWD cars only.'):
 k==='wheelieBarHeightIn'?(rig.drive==='RWD'?'No wheelie bars fitted.':'Wheelie bars fit RWD cars only.'):
 (rig.suspension==='stock'?'Factory shocks have':rig.suspensionLabel+' have')+' no adjusters. Fit coilovers or drag shocks.';
const needsEcu=(key,what)=>{const p=catalog.filter(p=>p.subcategory==='ecu'&&p.unlocks?.includes(key)).sort((a,b)=>a.ecu_tier-b.ecu_tier)[0];return 'This ECU locks '+what+'. Fit the '+p.name+' or better.'};
/** Range, value, unit and lock reason for one slider on the present build. */
function control(k){
 const {ch,x,rig}=V,U=x.g.unlocks,turbo=isTurbo(),t=st.c.tune||{};
 if(LIMITS[k])return {...LIMITS[k],value:rig.tune[k],why:rig.locked.includes(k)?lockReason(k,rig):''};
 if(k==='stageSec')return {min:0,max:8,step:.25,unit:'s',value:turbo?st.stage:0,why:turbo?ch.appliedTune.antiLag?'Anti-lag already holds boost at the line.':'':'This engine has no turbo to spool.'};
 if(k==='boost'){
  const max=Math.min(60,x.g.turbo?.stats.boost_psi_max??x.g.e.boostMax??0),spring=x.g.kitted?7:x.g.e.boost||0,ask=turbo?x.ask:0;
  return {min:Math.min(Math.floor(spring),max),max:Math.max(max,1),step:.5,unit:'psi',value:turbo?Math.min(ask,max||ask):0,why:!turbo?'This engine has no turbo.':U.has('boost_target')?'':needsEcu('boost_target','the boost target'),
   note:'Peak '+num(x.o.peakBoost,1)+' psi on this build.'+(x.action!=='none'?' '+limitText():'')};
 }
 return k==='launchRpm'?{min:ch.minLaunch,max:ch.maxLaunch,step:50,unit:'rpm',value:V.launch,why:U.has('launch_control')?'':needsEcu('launch_control','launch rpm')}
  :{min:ch.minShift,max:ch.maxShift,step:50,unit:'rpm',value:V.shift,why:U.has('rev_limit')?'':needsEcu('rev_limit','the shift point')};
}
function setControl(k,v){
 if(LIMITS[k])return change({tune:{...st.tune,[k]:v}});
 if(k==='stageSec')return change({stage:v});
 change({c:k==='boost'?{...st.c,boost:v}:{...st.c,tune:{...st.c.tune,[k]:v}}});
}
const sliders=Object.entries(SLIDERS).map(([k,[name,note]])=>{
 const out=el('span'),hint=el('div',{class:'note'}),input=el('input',{type:'range',id:'tune-'+k,'aria-label':name}),box=el('div',{class:'ctl'},el('div',{class:'head'},el('b',{text:name}),out),input,hint);
 const text=(v,c)=>num(v,c.unit==='rpm'?0:c.step===.25?2:c.step%1?1:0)+' '+c.unit;
 input.oninput=()=>{out.textContent=text(Number(input.value),control(k))};input.onchange=()=>setControl(k,Number(input.value));$('sliders').append(box);
 return ()=>{const c=control(k);input.min=Math.min(c.min,c.value);input.max=Math.max(c.max,c.value);input.step=c.unit==='rpm'?1:c.step;input.disabled=!!c.why;input.value=c.value;out.textContent=text(c.value,c);box.className='ctl'+(c.why?' locked':'');hint.textContent=c.why||[note,c.note].filter(Boolean).join(' ')};
});
function drawRibbon(){
 const {g,w}=fit($('ribbon')),{track}=V,L=30,X=ft=>L+ft/END*(w-L-8);
 for(const p of track.patches){
  g.fillStyle=PATCH[p.kind][1];g.fillRect(X(p.startFt),4,X(p.endFt)-X(p.startFt),36);texture(g,p.kind,X,p.startFt,p.endFt,4,40);line(g,[[X(p.startFt),4],[X(p.startFt),40]],dark,1);
  g.font='11px system-ui,sans-serif';const tag=PATCH[p.kind][0];if(X(p.endFt)-X(p.startFt)>(g.measureText(tag).width||60)+10)words(g,tag,X(p.startFt)+5,27,{size:11});
 }
 for(const f of track.features)line(g,[[X(f.ft),f.kind==='seam'?0:22],[X(f.ft),43]],amber,f.kind==='seam'?2.5:1);
 const plot=(top,bottom,lo,hi,get,color,name,marks)=>{
  const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top),pts=[];
  for(const m of marks){line(g,[[L,y(m)],[w-8,y(m)]],'#22303b',1);g.font='11px system-ui,sans-serif';g.textAlign='right';g.fillStyle=sub;g.fillText(String(m),L-5,y(m)+4)}
  for(let x=L;x<=w-8;x++)pts.push([x,y(clamp(get(track.sampleAt((x-L)/(w-L-8)*END)),lo,hi))]);line(g,pts,color,1.8);words(g,name,L+4,top+9,{size:11,color});
 };
 plot(52,94,.5,1.4,s=>s.gripMult,mint,'Grip',[.6,1,1.3]);
 const high=Math.max(6,...track.patches.map(p=>Math.abs(p.bumpMm)+3));plot(106,146,-high,high,s=>s.elevationM*1000,amber,'Height mm',[-Math.floor(high/2),Math.floor(high/2)]);
 g.font='11px system-ui,sans-serif';g.fillStyle=sub;for(const [ft,name] of BOARDS){if(ft===60||ft===1000&&w<400)continue;g.textAlign=ft===END?'right':ft?'center':'left';g.fillText(ft?name:'0',X(ft),163)}
}
function renderTune(){
 const {track}=V,pinned=Object.keys(st.weather).length,seams=track.features.filter(f=>f.kind==='seam');
 $('preset').value=st.preset;$('seed').value=st.seed;$('seed').setAttribute('aria-invalid','false');$('unpin').hidden=!pinned;
 $('weather').textContent=num(track.ambientTempC)+' °C air · '+num(track.trackTempC)+' °C track · '+num(Math.abs(track.windMph),1)+' mph '+(track.windMph<0?'tailwind':'headwind')+(pinned?' · pinned':'');
 $('trackNote').textContent=S.TRACK_PRESETS[st.preset].description;
 $('ribbonNote').textContent=track.patches.length+' patches'+(seams.length?' · seam at '+seams.map(s=>num(s.ft)+' ft').join(', '):'')+' · average grip '+track.baseGrip.toFixed(2);
 for(const f of sliders)f();
 press('driver',st.driver);$('driver').textContent='Throttle assist '+(st.driver?'on':'off');$('driverNote').textContent=(st.driver?'Club and Pro rivals and the variants ease off when the tires spin. A rookie never does.':'Every rival and the variants hold full throttle, spin or not.')+' You always drive your own throttle.';
 renderBatch();if(tab==='tune')drawRibbon();
}
function renderBatch(){
 const s=B?.stats;$('grade').hidden=!s;
 $('batchNote').textContent=(s?'Seeds ':'Runs this setup on seeds ')+st.seed+' to '+(st.seed+4)+(s?' on '+V.track.name+', with a computer driver.':', with a computer driver.');
 if(s){$('grade').textContent='Grade '+s.consistencyGrade;$('grade').className='tag '+(/A/.test(s.consistencyGrade)?'ok':/D|n/.test(s.consistencyGrade)?'bad':'')}
 $('batchStats').replaceChildren(...(s?cells([['Best ET',num(s.bestEt,3)+' s'],['Median ET',num(s.medianEt,3)+' s'],['Worst ET',num(s.worstEt,3)+' s'],['Spread',num(s.etSpread,3)+' s'],['Grade',s.consistencyGrade]]):[]));
}

// ---------- slips tab ----------
const outcomeOf=s=>Object.hasOwn(OUTCOME,s.outcome)?OUTCOME[s.outcome]:['Pass','mute'],OUTCOME={WIN:['Win','ok'],LOSS:['Loss','bad'],FOUL:['Red light foul','bad'],SOLO:['Solo','mute']},when=s=>{const d=new Date(s.at);return isNaN(d)?'':d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})};
function renderSlips(){
 const best=store.best.get(bestKey({car:st.c.car,engine:st.c.engine,preset:st.preset})),s=shownSlip||store.slips[0];
 $('bestFor').textContent=carName(V.ch.car)+' on '+V.track.name+'. Red-light passes do not count.';
 $('best').replaceChildren(...cells([['Best ET',best?num(best.et,3)+' s':'No pass yet'],['Best 60 ft',best?num(best.sixty,3)+' s':'No pass yet']]));
 $('slipEmpty').hidden=!!s;$('slipBox').hidden=!s;
 if(s){
  const [name,tone]=outcomeOf(s),ai=plain(s.ai)?s.ai:null;
  $('slipTitle').textContent=s===store.slips[0]?'Latest time slip':'Time slip';$('slipOutcome').textContent=name;$('slipOutcome').className='tag '+tone;
  $('slipCar').textContent=[carName(M.CAR[s.car]),num(s.crankHp)+' hp',S.TRACK_PRESETS[s.preset].name,'seed '+num(s.seed).replace(/,/g,''),when(s)].filter(Boolean).join(' · ');
  const row=(k,a,b,d)=>el('tr',{},el('td',{text:k}),el('td',{text:num(a,d)}),el('td',{text:num(b,d)}));
  $('slipRows').replaceChildren(row('Reaction',s.rt,null,3),row('Rollout',null,s.rollout,3),...[[60,'60 ft'],[330,'330 ft'],[660,'⅛ mile'],[1000,'1000 ft'],[1320,'¼ mile']].map(([ft,k])=>row(k,s.times[ft],s.rawTimes[ft],3)),row('⅛ mile mph',s.eighthTrap,null,1),row('¼ mile mph',s.trap,null,1));
  $('slipInfo').replaceChildren(...cells([...(ai?[['Rival','' +(['rookie','club','pro'].includes(ai.skill)?slotName(ai.skill):'—')+' · '+num(ai.et,3)+' s'],['Rival reaction',num(ai.rt,3)+' s'],['Finish margin',isNum(s.margin)?num(Math.abs(s.margin),3)+' s '+(s.margin>=0?'ahead':'behind'):'—']]:[]),
   ['Hook score',num(s.hook)+' of 100'],['Peak g',num(s.peakG,2)],['Peak pitch',num(s.pitch,1)+'°'],['Peak sidewall wrap',num(s.wrap,1)+'°'],['Wheel hop',num(s.hop)+' cycles'],['Wheelie bar hits',num(s.bars)],['Wheelspin',num(s.spin,2)+' s'],['Launch',num(s.launchRpm)+' rpm · '+num(s.tireTempC)+' °C']]));
  $('slipEvents').replaceChildren(...s.events.map(e=>el('li',{class:'event'},pill(...EVENT[e.kind]),el('span',{text:num(e.time,2)+' s · '+num(e.feet)+' ft · '+String(e.detail??'')}))));
 }
 $('historyCount').textContent=store.slips.length+(store.slips.length===1?' pass':' passes');
 $('history').replaceChildren(...store.slips.map(p=>{const [name,tone]=outcomeOf(p),b=el('button',{type:'button',class:'past',onclick:()=>{shownSlip=p;renderSlips();$('slipBox').scrollIntoView?.()}},el('b',{text:num(p.et,3)}),el('span',{class:'sub',text:carName(M.CAR[p.car])+' · '+S.TRACK_PRESETS[p.preset].name}),pill(name,tone));b.setAttribute('aria-pressed',String(p===s));return el('li',{},b)}));
 $('storeNote').hidden=storing;$('storeNote').textContent=storing?'':'This browser blocks storage, so slips last only until the page closes.';
 $('exportBtn').disabled=$('clearBtn').disabled=!store.slips.length&&!store.best.size;$('clearBtn').textContent=clearing?'Tap again to clear':'Clear History';
 const link=encode(payload());$('tuneLink').href='../07-tuning/CINDER-07-tuning.html'+link;$('raceLink').href='../08-racing/CINDER-08-racing.html'+link;$('suspLink').href='../08-suspension/CINDER-08-suspension.html'+link;$('selfLink').href='CINDER-08-unified-strip.html'+link;
}
function exportSlips(){
 try{
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,slips:store.slips,best:[...store.best]},null,1)],{type:'application/json'})),a=el('a',{href:url,download:'cinder-time-slips.json'});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Exported '+store.slips.length+(store.slips.length===1?' slip.':' slips.'));
 }catch{toast('This browser could not save the file.')}
}
function clearSlips(){
 if(!clearing){clearing=true;setTimeout(()=>{clearing=false;$('clearBtn').textContent='Clear History'},4000);return renderSlips()}
 clearing=false;store={slips:[],best:new Map()};shownSlip=null;try{localStorage.removeItem(STORE)}catch{storing=false}renderSlips();toast('History cleared.');
}

// ---------- page ----------
const TABS={race:'tabRace',parts:'tabParts',tune:'tabTune',slips:'tabSlips'};
function render(){
 const hp=num(V.x.crankHp)+' hp';$('carPill').textContent=V.ch.car.model+' · '+hp+' · '+V.track.name;$('carPill').title=carName(V.ch.car)+' · '+hp+' · '+V.track.name;
 renderRace();renderParts();renderTune();renderSlips();
}
function showTab(name){
 if(name!=='race'){stop('Pass stopped.');if(replay)replay.playing=false;stopLoop()}
 tab=name;for(const [k,id] of Object.entries(TABS)){$(k).hidden=k!==name;$(id).setAttribute('aria-selected',String(k===name));$(id).tabIndex=k===name?0:-1}
 window.scrollTo(0,0);
 if(name==='race')renderRace();else if(name==='parts')renderParts();else if(name==='tune')renderTune();else renderSlips();
}
for(const [k,id] of Object.entries(TABS)){
 $(id).onclick=()=>showTab(k);
 $(id).addEventListener('keydown',e=>{const step={ArrowRight:1,ArrowLeft:-1}[e.code];if(!step||live())return;e.preventDefault();e.stopPropagation();const names=Object.keys(TABS),next=names[(names.indexOf(k)+step+4)%4];showTab(next);$(TABS[next]).focus()});
}
$('starters').append(...STARTERS.map(s=>el('button',{type:'button',data:{key:s.key},onclick:()=>newCar(s.build())},s.title,el('small',{text:s.note}))));
$('cats').append(...C.CATEGORIES.map(c=>el('button',{type:'button',data:{cat:c.id},onclick:()=>{cat=c.id;query=$('search').value='';type='';renderList();const box=$('parts').getBoundingClientRect?.(),list=$('cards').getBoundingClientRect();if(box&&list.top<0)$('listNote').scrollIntoView?.()}},c.label,el('span',{hidden:true}))));
$('car').append(...combustion.map(c=>el('option',{value:c.id,text:carName(c)+' · '+c.drivetrain})));
$('preset').append(...PRESETS.map(id=>el('option',{value:id,text:S.TRACK_PRESETS[id].name})));
$('car').onchange=()=>newCar(stock($('car').value));
$('resetBtn').onclick=()=>{if(apply({...st,c:stock(st.c.car),tune:{},stage:0}))toast('Back to stock.')};
$('search').oninput=()=>{query=$('search').value.slice(0,60);type='';renderList()};
$('partType').onchange=()=>{type=$('partType').value;renderList()};
$('compatBtn').onclick=()=>{only=!only;renderList()};
$('preset').onchange=()=>change({preset:$('preset').value});
$('seed').onchange=()=>{const text=$('seed').value.trim(),v=text===''?NaN:Number(text);if(!Number.isInteger(v)||v<0||v>MAX_SEED){$('seed').setAttribute('aria-invalid','true');return message('The seed must be a whole number from 0 to '+num(MAX_SEED)+'.')}change({seed:v})};
$('newSeed').onclick=()=>change({seed:1+Math.floor(Math.random()*999995)});
$('unpin').onclick=()=>change({weather:{}});
$('runBatch').onclick=()=>{try{B=S.runVariants(V.d,V.rig,st.preset,[0,1,2,3,4].map(i=>st.seed+i),{...passOpts(),track:st.weather});renderBatch()}catch(e){message(e.message)}};
$('driver').onclick=()=>change({driver:!st.driver});
$('resetTune').onclick=()=>{const c={...st.c},t={...c.tune};delete t.launchRpm;delete t.shiftRpm;if(Object.keys(t).length)c.tune=t;else delete c.tune;const drag=STARTERS.at(-1).build();c.boost=c.car===drag.car&&c.parts.includes(DRAG_KIT[0])?drag.boost:null;change({c,tune:{},stage:0,driver:true})};
for(const [id,k] of [['driveMode','drive'],['treeMode','tree'],['aiMode','ai']])$(id).onchange=()=>{st={...st,[k]:$(id).value};$(id).blur?.();idle();renderRace()};
$('burnoutBtn').onclick=()=>begin('burnout');$('stageBtn').onclick=()=>begin('stage');$('stopBtn').onclick=()=>stop();
for(const [id,k] of [['camAuto','auto'],['camClose','close'],['camStrip','strip']])$(id).onclick=()=>{cam=k;for(const [i,q] of [['camAuto','auto'],['camClose','close'],['camStrip','strip']])press(i,q===k);paint()};
$('againBtn').onclick=()=>begin('burnout');$('replayBtn').onclick=()=>{playReplay(true,0);$('view').scrollIntoView?.({block:'nearest'})};$('slipBtn').onclick=()=>{shownSlip=store.slips[0]||null;showTab('slips')};
$('playBtn').onclick=()=>playReplay(!replay?.playing);$('scrub').oninput=()=>playReplay(false,clamp(Number($('scrub').value)/1000,0,CAP));
for(const [id,s] of SPEEDS)$(id).onclick=()=>{if(replay){replay.speed=s;renderReplay()}};
$('soundBtn').onclick=()=>audio.toggle();$('exportBtn').onclick=exportSlips;$('clearBtn').onclick=clearSlips;
let resized=null;window.addEventListener('resize',()=>{clearTimeout(resized);resized=setTimeout(()=>{if(!V)return;if(tab==='race'&&!live())paint();if(tab==='tune')drawRibbon()},80)});
window.addEventListener('hashchange',fromHash);
loadStore();
$('race').hidden=false;for(const [k,id] of Object.entries(TABS))$(id).setAttribute('aria-selected',String(k==='race'));
if(!fromHash())apply(fresh(STARTERS[0].build()));
})();
