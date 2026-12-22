/* CINDER 08-03 · Suspension, tire and track lab. Page controller and drawing only: no physics and no power scaling here.
   RaceLab.setup (ImpactLab + CinderEngine) supplies the engine and gearbox, CinderSuspension supplies everything from the axle to the road.
   Every picture is drawn from the solver's own frames. Smoke and sparks are placed from the frames too, so scrubbing back shows the same thing. */
(()=>{
'use strict';
const M=ImpactLab.make(DATA,Sim,CinderEngine),R=RaceLab.make(M,Sim),S=CinderSuspension;
const $=id=>document.getElementById(id);
const hot='#ff8053',mint='#70e6c3',amber='#edbd77',coral='#ff8a8a',cyan='#66d9ff',sub='#a6b3be',ink='#f2f5f6',dark='#0a1016';
const FT=.3048,IN=.0254,LBF=4.4482216,RAD=Math.PI/180,TAU=2*Math.PI,CAP=1.6,END=1320;
const LIMITS=S.TUNE_LIMITS,PRESETS=Object.keys(S.TRACK_PRESETS),MAX_SEED=2e9;
const calm=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const isNum=Number.isFinite,plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const num=(x,d=0)=>!isNum(x)?'—':(Number(x.toFixed(d))+0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(x,d=0)=>!isNum(x)?'—':(Number(x.toFixed(d))>0?'+':'')+num(x,d);
const mean=list=>list.length&&list.every(isNum)?list.reduce((a,b)=>a+b,0)/list.length:null;
/** Repeatable noise for textures, smoke and sparks. */
const hash=(a,b=0)=>{const x=Math.sin(a*127.1+b*311.7)*43758.5453;return x-Math.floor(x)};
/** Element builder. Text always goes through textContent, so catalog names are never parsed as HTML. */
function el(tag,props={},...kids){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){
  if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k==='data')Object.assign(n.dataset,v);
  else if(k.startsWith('aria-')||k==='role'||k==='scope'||k==='inputmode')n.setAttribute(k,v);else n[k]=v;
 }
 n.append(...kids.filter(k=>k!=null));
 return n;
}
const pill=([text,tone])=>el('span',{class:'tag '+tone,text}),press=(id,on)=>$(id).setAttribute('aria-pressed',String(!!on));
const cells=rows=>rows.map(([k,v])=>el('div',{},el('dt',{text:k}),el('dd',{text:v})));

// ---------- catalog ----------
const CAMARO='chevrolet_camaro_ss_6th_gen_2016';
/* The build core/test-suspension.cjs uses: the parts bench's turbo path for this car, then the drag chassis kit. The search behind that
   path takes over a second, so its result is kept here. check.cjs confirms it still matches. */
const DRAG_KIT=['turbo_kt_55_pro_mod_lite','turbo_tubular_equal_length_manifold','exhaust_4in_downpipe_catless','exhaust_turbo_back','fuel_e85_flex_fuel_kit','intercooler_front_mount_4_5in_race_core',
 'fuel_1200cc_injector_set','fuel_dual_in_tank_pumps','internals_billet_pistons','ecu_tuned_stock_ecu','internals_billet_h_beam_rods','internals_closed_deck_block','drivetrain_pro_drag_multi_disc',
 'turbo_50mm_external_wastegate','internals_nitrided_cast_crank','drivetrain_billet_axle_set','tires_full_drag_slick_rear_315','suspension_pro_drag_coilover_kit','chassis_pro_4_link','suspension_wheelie_bars'];
const SHOWCASE=[['turbo','2016 Camaro SS · 1,016 hp Turbo Drag Kit',CAMARO],['camaro','Factory 2016 Camaro SS',CAMARO],['supra','1993 Supra Turbo','toyota_supra_turbo_a80_1993'],
 ['bmw','2007 BMW 335i','bmw_335i_e92_2007'],['rx7','1993 RX-7','mazda_rx_7_fd3s_1993'],['gtr','GT-R AWD','nissan_gt_r_r35_2009'],['typer','Civic Type R FWD','honda_civic_type_r_fk8_2017']];
/* Slots in M.slotKey form. */
const SLOTS=[['suspension','Suspension'],['weight_reduction:rear_link','Rear links'],['tire','Tires'],['wheel','Wheels'],['weight_reduction:wheelie_bars','Wheelie bars'],
 ['weight_reduction:battery','Battery position'],['weight_reduction:connectors','Subframe connectors'],['weight_reduction:cage','Cage'],['weight_reduction:back_half','Back half'],['weight_reduction:hood','Hood'],
 ['differential','Differential'],['axles_driveshaft','Axles'],['induction','Power adder'],['nitrous_system','Nitrous']];
const catalog=M.D.parts.filter(p=>!p.bench),slotOf=id=>M.slotKey(M.byId[id]),inSlot=(c,slot)=>c.parts.find(id=>slotOf(id)===slot);
const carName=c=>c.year_start+' '+c.make+' '+c.model;
const combustion=M.D.cars.filter(c=>c.engine_layout!=='Electric').sort((a,b)=>carName(a).slice(5).localeCompare(carName(b).slice(5)));
const SLIDERS={tirePsi:['Tire pressure','Driven tires. Low wraps more, too low folds the shoulders.'],frontReboundClicks:['Front rebound','1 lets the nose rise freely, 10 holds it down.'],
 rearBumpClicks:['Rear bump','1 soft, 10 stiff.'],rearReboundClicks:['Rear rebound','1 soft, 10 stiff. Too soft lets the axle hop.'],antiSquatPct:['Anti-squat','Moves the instant center up or down.'],
 wheelieBarHeightIn:['Wheelie bar height','Lower bars catch the nose sooner.'],tireTempC:['Tire temperature','Driven tires at the start line.']};
/** Why a slider in rig.locked does nothing on this build. */
const lockReason=(k,rig)=>k==='antiSquatPct'?(rig.drive==='RWD'?rig.linkLabel+' have no adjustment. Fit ladder bars or a 4-link.':'Adjustable rear links fit RWD cars only.'):
 k==='wheelieBarHeightIn'?(rig.drive==='RWD'?'No wheelie bars fitted.':'Wheelie bars fit RWD cars only.'):
 (rig.suspension==='stock'?'Factory shocks have':rig.suspensionLabel+' have')+' no adjusters. Fit coilovers or drag shocks.';

// ---------- track and event tags ----------
const PATCH={prep:['[VHT]','#2c7565'],concrete:['[CONCRETE]','#7d8488'],groove:['[GROOVE]','#35557a'],asphalt:['[ASPHALT]','#48515a'],dust:['[DUST]','#94713a'],tar:['[TAR]','#1c1518'],paint:['[PAINT]','#c9cbc6'],heave:['[HEAVE]','#7c4f39'],dew:['[DEW]','#3a86a6']};
const FEATURE={seam:'[SEAM]',joint:'[JOINT]'};
const PIN={hook:'H',spin:'S',hop:'P',seam_bump:'~',wheelie_bar:'B'};           // a shift shows its new gear
const EVENT={hook:['[HOOK]','ok'],spin:['[SPIN]','bad'],hop:['[HOP]','bad'],seam_bump:['[SEAM]',''],wheelie_bar:['[BARS]',''],shift:['[SHIFT]','mute']};
const TONE={ok:mint,bad:coral,mute:sub,'':amber};
const STATUS={'Wheelspin':EVENT.spin,'Wheel hop':EVENT.hop,'On the bars':EVENT.wheelie_bar,'Shifting':EVENT.shift,'Hooked':EVENT.hook};
const LAB={prepped_strip:'prepared',club_strip:'strip',no_prep:'street',street:'street',dewy_night:'strip'};

// ---------- model ----------
/* st   the setup: c build, tune sliders the player moved, stage two-step seconds, driver throttle control, preset, seed first of five, active seed on screen, weather pins
   V    the solved pass on screen.   B  five-seed batch for this exact setup.   pin  a frozen setup with its own batch on the same track and seeds */
let st,V,B=null,pin=null,timer=null;
const seedsOf=s=>[0,1,2,3,4].map(i=>s.seed+i),trackKey=s=>JSON.stringify([s.preset,s.seed,s.weather]),setupKey=s=>JSON.stringify([s.c,s.tune,s.stage,s.driver]);
/** fromRaceLab leaves out suspension the fitment rules rate no better than the factory's. The rig takes the fitted list itself, so all eight kits act. */
function couple(s){
 const ch=R.setup(s.c),t=s.c.tune||{},at=(v,lo,hi)=>v==null?undefined:clamp(Math.round(v),lo,hi);
 const d=S.fromRaceLab(R,M,s.c,{launchRpm:at(t.launchRpm,ch.minLaunch,ch.maxLaunch),shiftAt:at(t.shiftRpm,ch.minShift,ch.maxShift),stageSec:ch.x.g.m==='turbo'?s.stage:0});
 const parts=s.c.parts.map(id=>M.byId[id]),first=S.buildRig(d.chassisInfo,parts,s.tune);
 // Asking for every slider at its present value changes nothing, and makes rig.locked name every slider this build cannot use.
 return {d,rig:S.buildRig(d.chassisInfo,parts,{...first.tune})};
}
const passOpts=s=>s.driver?{}:{driver:false};
function solve(s){
 const {d,rig}=couple(s),track=S.generateTrack(s.preset,s.active,s.weather),pass=S.simulatePass(d,rig,track,{...passOpts(s),launchCaptureSec:40});   // frames for the whole pass, so the close-up works past 1.6 s
 return {d,rig,track,pass};
}
function batch(s){const {d,rig}=couple(s);return S.runVariants(d,rig,s.preset,seedsOf(s),{...passOpts(s),track:s.weather})}
const labRun=(s,v)=>R.run(s.c,{surface:LAB[s.preset],launch:clamp(v.pass.launchRpm,v.d.setup.minLaunch,v.d.setup.maxLaunch),shiftAt:clamp(v.pass.shiftAt,v.d.setup.minShift,v.d.setup.maxShift)});

let swapsFor=null;
function message(text=''){if(text)swapsFor=null;$('message').textContent=text;$('message').hidden=!text}
function notice(title,items=[]){
 $('notice').hidden=!title;
 $('notice').replaceChildren(...(title?[el('b',{text:title}),items.length?el('ul',{},...items.map(t=>el('li',{text:t}))):null,el('button',{type:'button',text:'Dismiss',onclick:()=>notice('')})].filter(Boolean):[]));
}
/** Solves the next state. If a module rejects it, the page keeps the last good one and says why. quick skips the pinned comparison while a slider moves. */
function apply(next,quick=false){
 clearTimeout(timer);timer=null;
 try{
  const v=solve(next),same=st&&setupKey(st)===setupKey(next)&&trackKey(st)===trackKey(next),b=same?B:null;
  v.lab=labRun(next,v);v.radius=freeRadius(v.pass.launchFrames[0]);
  let p=pin;
  if(p&&!quick){const s={...p.s,preset:next.preset,seed:next.seed,active:next.active,weather:next.weather};if(trackKey(s)!==trackKey(p.s))p={...p,s,batch:batch(s),pass:solve(s).pass};else if(s.active!==p.s.active)p={...p,s,pass:solve(s).pass}}
  B=b||(p&&!quick?batch(next):null);st=next;V=v;pin=p;
  message();render();return true;
 }catch(e){message(e.message);if(V)render();return false}
}
const freeRadius=f=>Object.fromEntries(['front','rear'].map(k=>[k,f[k].z+f[k].tireDeflectMm/1000-f[k].groundY]));
const change=patch=>apply({...st,...patch});
const dragSet=patch=>{const next={...st,...patch};clearTimeout(timer);timer=setTimeout(()=>apply(next,true),60)};

function swapPart(slot,id){
 const old=inSlot(st.c,slot);if((old||'')===id)return;
 let c=id?M.swap(st.c,[id]):M.remove(st.c,[old]);const items=[],tune={...st.tune};
 try{R.validate(c)}catch(e){message(e.message);return render()}
 const gone=st.c.parts.filter(p=>p!==old&&!c.parts.includes(p));
 if(gone.length)items.push('Removed with it: '+gone.map(p=>M.byId[p].name).join(', '));
 const reset=(keys,why)=>{const had=keys.filter(k=>k in tune);for(const k of had)delete tune[k];if(had.length)items.push('Back to default: '+had.map(k=>SLIDERS[k][0]).join(', ')+'. '+why)};
 if(slot==='tire')reset(['tirePsi','tireTempC'],'Each tire has its own.');
 if(slot==='weight_reduction:rear_link')reset(['antiSquatPct'],'Each link kit has its own.');
 if(slot==='induction'&&!['single_turbo','multi_turbo'].includes(M.byId[id]?.subcategory))c={...c,boost:null};
 const from=V.d.setup.x.crankHp;
 if(!apply({...st,c,tune}))return;
 const to=V.d.setup.x.crankHp;if(Math.abs(to-from)>=1)items.push('Engine: '+num(from)+' to '+num(to)+' hp at the crank'+(slot==='induction'&&id?'. Set boost and fuel in the tuning lab':''));
 notice((id?'Fitted '+M.byId[id].name:'Removed '+M.byId[old].name),items);
}
const fresh=c=>({c,tune:{},stage:0,driver:true,preset:st?.preset||'prepped_strip',seed:st?.seed??1,active:st?.active??1,weather:st?.weather||{}});
function showcase(key){
 const car=SHOWCASE.find(s=>s[0]===key)[2];
 return key==='turbo'?{car,engine:null,parts:[...DRAG_KIT],mode:'protected',boost:18}:M.start(car,null,'factory');
}
const sameBuild=(a,b)=>a.car===b.car&&a.engine===b.engine&&!a.tune&&[...a.parts].sort().join()===[...b.parts].sort().join();
const kits=Object.fromEntries(SHOWCASE.map(([k])=>[k,showcase(k)]));

// ---------- #build= links ----------
function payload(){
 const {car,engine=null,parts,mode,boost=null,nos,sets,combos,tune}=st.c;
 return {car,engine,parts,mode,boost,...(nos!=null?{nos}:{}),...(sets===false?{sets}:{}),...(combos===false?{combos}:{}),...(tune?{tune}:{}),
  suspension:{...st.tune,stageSec:st.stage,driver:st.driver,surfacePreset:st.preset,trackSeed:st.seed,viewSeed:st.active,...st.weather}};
}
const encode=p=>'#build='+encodeURIComponent(JSON.stringify(p));
const WEATHER={ambientTempC:['Air °C',-30,55],trackTempC:['Track °C',-20,75],windMph:['Wind mph',-40,40],gustMph:['Gust mph',0,25]};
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
function readLink(hashText){
 if(hashText.length>20000)throw RangeError('The link is too long');
 const p=JSON.parse(decodeURIComponent(hashText.slice(7))),items=[];
 R.validate(p);
 const bench=p.parts.filter(id=>M.byId[id].bench),tune=cleanTune(p.tune,items);
 if(bench.length)items.push('Bench-only parts removed: '+bench.map(id=>M.byId[id].name).join(', '));
 const c={car:p.car,engine:p.engine??null,parts:p.parts.filter(id=>!bench.includes(id)),mode:p.mode,boost:p.boost??null};
 if(p.nos!=null)c.nos=p.nos;
 for(const k of ['sets','combos'])if(p[k]===false)c[k]=false;
 if(tune)c.tune=tune;
 const next=fresh(c);
 if(p.suspension!=null){
  if(!plain(p.suspension))throw TypeError('Invalid suspension settings');
  const known=new Set(),skip=[],read=(k,lo,hi,put)=>{known.add(k);if(!Object.hasOwn(p.suspension,k)||p.suspension[k]==null)return;const v=p.suspension[k];if(!isNum(v)){skip.push(k);return}put(clamp(v,lo,hi));if(clamp(v,lo,hi)!==v)items.push('Limited '+k+' to '+clamp(v,lo,hi))};
  const whole=(k,put)=>read(k,0,MAX_SEED,v=>Number.isInteger(v)?put(v):skip.push(k));
  for(const [k,l] of Object.entries(LIMITS))read(k,l.min,l.max,v=>{next.tune[k]=v});
  read('stageSec',0,8,v=>{next.stage=v});
  next.weather={};for(const [k,[,lo,hi]] of Object.entries(WEATHER))read(k,lo,hi,v=>{next.weather[k]=v});
  whole('trackSeed',v=>{next.seed=next.active=v});whole('viewSeed',v=>{if(v>=next.seed&&v<=next.seed+4)next.active=v});
  for(const k of ['driver','surfacePreset'])known.add(k);
  if(p.suspension.driver===false)next.driver=false;
  const at=p.suspension.surfacePreset;if(PRESETS.includes(at))next.preset=at;else if(at!=null)skip.push('surfacePreset');
  skip.push(...Object.keys(p.suspension).filter(k=>!known.has(k)).map(k=>k.slice(0,32)));
  if(skip.length)items.push('Ignored suspension settings: '+skip.join(', '));
 }
 return {next,items};
}
function fromHash(){
 if(!location.hash.startsWith('#build='))return false;
 try{
  const {next,items}=readLink(location.hash),keep=pin;pin=null;
  if(!apply(next)){pin=keep;throw Error($('message').textContent)}
  const locked=V.d.setup.appliedTune.locked;if(locked.length)items.push('Locked by this ECU or gearbox, so not used: '+locked.join(', '));
  const slack=Object.keys(next.tune).filter(k=>V.rig.locked.includes(k));if(slack.length)items.push('No hardware for: '+slack.map(k=>SLIDERS[k][0]).join(', '));
  if(!V.d.setup.x.g.parts.length&&next.c.parts.length)items.push('No part in the link affects this engine.');
  notice('Build loaded from the link',items);
 }catch(e){if(!V)apply(fresh(kits.turbo));message('Could not load the build link. '+e.message)}
 return true;
}

// ---------- playback ----------
let time=0,playing=false,speed=.25,frameId=0,last=0,view='split',auto=true,axle='rear',axleFor='';
const endTime=()=>V.pass.launchFrames.at(-1).t;
const toTime=v=>v<=500?v/500*CAP:CAP+(v-500)/500*(endTime()-CAP),toScrub=t=>t<=CAP?t/CAP*500:500+(t-CAP)/(endTime()-CAP)*500;
const mix=(a,b,u)=>typeof a==='number'?typeof b==='number'?a+(b-a)*u:a:Array.isArray(a)?b?a.map((v,i)=>mix(v,b[i],u)):a:a&&typeof a==='object'?b?Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k],u)])):a:a;
/** Row at time t between two samples of a list with a fixed step. */
function at(list,hz,t){
 const i=clamp(Math.floor(t*hz+1e-6),0,Math.max(0,list.length-2)),a=list[i],b=list[i+1]||a,u=b.t>a.t?clamp((t-a.t)/(b.t-a.t),0,1):0;
 return u?{...mix(a,b,u),gear:a.gear}:a;
}
const frameAt=(pass,t)=>at(pass.launchFrames,120,t),traceAt=(pass,t)=>at(pass.trace,48,t);
function play(on){
 cancelAnimationFrame(frameId);playing=on;$('play').textContent=on?'Pause':'Play';
 if(!on)return;
 if(time>=endTime()-1e-6)time=0;
 last=0;frameId=requestAnimationFrame(tick);
}
function tick(now){
 if(!playing)return;
 const dt=last?Math.min(.1,(now-last)/1000):0;last=now;
 time=Math.min(endTime(),time+dt*speed);paint();
 if(time>=endTime())return play(false);
 frameId=requestAnimationFrame(tick);
}
function seek(t){play(false);time=clamp(t,0,endTime());paint()}

// ---------- drawing ----------
/** Sizes the canvas to its box and clears it. */
function fit(canvas){
 const w=canvas.clientWidth||340,h=canvas.clientHeight||240,dpr=Math.min(2,globalThis.devicePixelRatio||1),g=canvas.getContext('2d');
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.lineJoin=g.lineCap='round';g.setLineDash([]);g.globalAlpha=1;
 return {g,w,h};
}
function line(g,pts,color,width=2,dash=[]){g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();g.setLineDash([])}
function disc(g,x,y,r,fill,stroke,width=1.5){g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}}
function words(g,text,x,y,{color=ink,align='left',size=12,back=true,bold=false}={}){
 g.font=(bold?'700 ':'')+size+'px system-ui,sans-serif';g.textAlign=align;const w=g.measureText(text).width||0;
 if(back){g.fillStyle='rgba(8,13,18,.72)';g.fillRect(align==='right'?x-w-4:align==='center'?x-w/2-4:x-4,y-size,w+8,size+5)}
 g.fillStyle=color;g.fillText(text,x,y);
}
/** Arrow along one axis with a value. */
function arrow(g,x0,y0,x1,y1,color,dash){
 const a=Math.atan2(y1-y0,x1-x0),s=7;if(Math.hypot(x1-x0,y1-y0)<3)return;
 line(g,[[x0,y0],[x1,y1]],color,4,dash);line(g,[[x1-s*Math.cos(a-.5),y1-s*Math.sin(a-.5)],[x1,y1],[x1-s*Math.cos(a+.5),y1-s*Math.sin(a+.5)]],color,3);
}
/** Surface pattern, fixed to the road so it scrolls with the car. X maps feet to pixels. Each kind has its own mark, so color is never the only cue. */
function texture(g,kind,X,a,b,top,bottom){
 const px=X(1)-X(0),step=2**Math.ceil(Math.log2(9/px)),h=bottom-top;
 g.save();g.beginPath();g.rect(X(a),top,X(b)-X(a),h);g.clip();g.lineWidth=1.5;
 if(kind==='groove'){g.strokeStyle='rgba(10,14,20,.7)';for(const y of [.3,.62]){g.lineWidth=h*.14;g.beginPath();g.moveTo(X(a),top+h*y);g.lineTo(X(b),top+h*y);g.stroke()}g.restore();return}
 for(let i=Math.floor(a/step)-1;i*step<b;i++){
  const x=X(i*step),r=hash(i,3),y=top+h*(.12+.8*r),s=step*px;
  g.beginPath();
  if(kind==='prep'){g.strokeStyle='rgba(160,255,225,.38)';g.moveTo(x,bottom);g.lineTo(x+h*.6,top);g.stroke()}
  else if(kind==='dew'){g.strokeStyle='rgba(190,240,255,.45)';g.moveTo(x,bottom);g.lineTo(x+h*.6,top);g.moveTo(x,top);g.lineTo(x+h*.6,bottom);g.stroke()}
  else if(kind==='tar'){g.strokeStyle='#8d6d62';g.moveTo(x,top+h*.45);g.quadraticCurveTo(x+s*.25,top+h*.15,x+s*.5,top+h*.45);g.quadraticCurveTo(x+s*.75,top+h*.75,x+s,top+h*.45);g.stroke()}
  else if(kind==='paint'){if(i%2===0){g.fillStyle='rgba(20,26,32,.55)';g.fillRect(x,top,s,h)}}
  else if(kind==='heave'){g.strokeStyle='rgba(255,206,170,.5)';g.moveTo(x-s*.5,top+h*.7);g.quadraticCurveTo(x,top+h*.1,x+s*.5,top+h*.7);g.stroke()}
  else{g.fillStyle=kind==='dust'?'rgba(255,214,140,.85)':kind==='concrete'?'rgba(20,26,32,.4)':'rgba(205,216,224,.28)';for(let j=0;j<(kind==='dust'?3:2);j++)g.fillRect(x+s*hash(i,j),top+h*(.1+.8*hash(i,j+9)),kind==='dust'?2.6:1.8,kind==='dust'?2.6:1.8)}
 }
 g.restore();
}
/** Road in section. X takes meters, Y takes height in meters, up is how many times real height is drawn. */
function road(g,w,h,X,Y,x0,x1,up){
 const {track}=V,Xf=ft=>X(ft*FT),a=x0/FT,b=x1/FT,z=ft=>Y(track.sampleAt(ft).elevationM*up),pts=[];
 for(let px=0;px<=w;px+=4){const ft=a+(b-a)*px/w;pts.push([px,z(ft)])}
 const top=Y(0)-1,clipRoad=()=>{g.beginPath();g.moveTo(0,h);for(const p of pts)g.lineTo(...p);g.lineTo(w,h);g.closePath()};
 g.save();clipRoad();g.clip();
 g.fillStyle='#2a3138';g.fillRect(0,0,w,h);
 for(const p of track.patches){
  const s=Math.max(a,p.id?p.startFt:-1e3),e=Math.min(b,p.id===track.patches.length-1?1e6:p.endFt);if(e<=s)continue;
  g.fillStyle=PATCH[p.kind][1];g.fillRect(Xf(s),top-30,Xf(e)-Xf(s)+1,h);texture(g,p.kind,Xf,s,e,top-2,Math.min(h,top+26));
 }
 g.fillStyle='rgba(8,13,18,.55)';g.fillRect(0,top+26,w,h);g.restore();
 line(g,pts,'#dfe7ec',2);
 for(const f of track.features)if(f.ft>a&&f.ft<b){const x=Xf(f.ft);line(g,[[x,z(f.ft)-4],[x,z(f.ft)+24]],amber,f.kind==='seam'?3:1.5,f.kind==='seam'?[]:[3,3]);words(g,FEATURE[f.kind],x+4,h-24,{color:amber,size:11})}
 // The label stays on screen for as long as its patch does.
 for(const p of track.patches){const s=Xf(p.id?Math.max(a,p.startFt):a),e=Xf(p.id===track.patches.length-1?b:Math.min(b,p.endFt));if(e-s>70)words(g,PATCH[p.kind][0]+(e-s>200?' '+p.label+' · grip '+p.gripMult.toFixed(2):' '+p.gripMult.toFixed(2)),Math.max(6,s+5),h-7,{size:11})}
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
/** The body, in the solver's body frame, so squat and pitch need no extra math. lift moves it with an exaggerated road. */
function drawBody(g,v,f,X,Y,k,{lift=0,tilt=0,fill='#2c3d4d',edge='#8ba0b2',alpha=1}={}){
 const r=v.rig,[body,glass]=SHAPES[v.d.setup.car.body]||SHAPES.Coupe,L=r.wheelbaseM,at=([u,z])=>[u*L-r.cgToRear,z-r.cgSprung];
 const trace=list=>{const p=list.map(at),n=p.length;g.beginPath();const m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];g.moveTo(...m(p[n-1],p[0]));p.forEach((q,i)=>g.quadraticCurveTo(...q,...m(q,p[(i+1)%n])));g.closePath()};
 g.save();g.globalAlpha=alpha;g.translate(X(f.chassis.x),Y(f.chassis.z+lift));g.scale(k,-k);g.rotate(f.chassis.pitchDeg*RAD+tilt);g.lineWidth=2/k;
 trace(body);if(fill){g.fillStyle=fill;g.fill()}g.strokeStyle=edge;g.stroke();
 trace(glass);if(fill){g.fillStyle='#101b25';g.fill()}g.stroke();
 if(fill){g.save();trace(body);g.clip();g.fillStyle=hot;g.fillRect(-r.cgToRear-.9,.60-r.cgSprung,L+1.9,.045);for(const x of [-r.cgToRear,r.cgToFront]){g.beginPath();g.arc(x,r.radiusM+.02-r.cgSprung,r.radiusM+.05,0,TAU);g.fillStyle=dark;g.fill()}g.restore()}
 g.restore();
}
const RIM={street:.72,performance:.7,radial:.62,street_slick:.58,drag_slick:.56,pro_mod_slick:.52};
/** One tire. The outline flattens on the real road height, and the tread lags the rim by the solver's own wrap angle. fine adds the sidewall lines. */
function drawTire(g,X,Y,k,W,free,kind,{up=1,fine=false,tempC=null}={}){
 const {track}=V,cx=X(W.x),cz=W.z+W.groundY*(up-1),cy=Y(cz),rim=V.rig.radiusM*RIM[kind],phi=W.wrinkleDeg*RAD;
 // th is measured from straight down, positive toward the nose. Rolling forward carries the bottom of the tire backward.
 const reach=th=>{const c=Math.cos(th);if(c<.3)return free;let q=free;for(let i=0;i<2;i++){const ground=track.sampleAt((W.x+q*Math.sin(th))/FT).elevationM*up;q=Math.min(free,Math.max(rim*1.02,(cz-ground)/c))}return q};
 const spot=(th,q)=>[cx+q*Math.sin(th)*k,cy+q*Math.cos(th)*k];
 g.beginPath();for(let i=0;i<=72;i++){const th=-Math.PI+TAU*i/72;g.lineTo(...spot(th,reach(th)))}g.closePath();
 g.fillStyle='#1b2026';g.fill();g.strokeStyle=tempC==null?'#5c6873':tempC<60?'#6fa8d8':tempC>115?coral:mint;g.lineWidth=fine?4:2;g.stroke();
 const turn=-W.wheelAngle;
 if(fine){
  // Sidewall cords from rim to tread. Unloaded they are straight. Torque sweeps them back and folds them where the tire is squashed.
  const n=40;
  for(let i=0;i<n;i++){
   const a=turn+TAU*i/n,near=Math.exp(-((Math.atan2(Math.sin(a+phi),Math.cos(a+phi))/.75)**2)),out=reach(a+phi)-.012,pts=[];
   for(let j=0;j<=8;j++){const s=j/8,fold=Math.sin(TAU*s)*near*phi*.55;pts.push(spot(a+phi*s+fold,rim+(out-rim)*s))}
   line(g,pts,near>.3&&Math.abs(phi)>.05?'rgba(237,189,119,'+clamp(.25+near*Math.abs(phi)*2.4,0,.95)+')':'rgba(166,179,190,.38)',near>.3?2:1.2);
  }
 }
 disc(g,cx,cy,rim*k,'#39454f','#aab6bf',fine?3:1.5);disc(g,cx,cy,rim*.84*k,'#222b33');
 for(let i=0;i<5;i++){const a=turn+TAU*i/5;line(g,[spot(a,rim*.16),spot(a,rim*.86)],'#8d9aa5',Math.max(1.5,rim*k*.13))}
 disc(g,cx,cy,rim*.2*k,'#c3ccd3');
 // Index marks: they line up at rest, so the gap between them is the wrap.
 if(fine){line(g,[spot(turn,rim*.8),spot(turn,rim)],hot,5);line(g,[spot(turn+phi,reach(turn+phi)-.05),spot(turn+phi,reach(turn+phi))],hot,5)}
 if(W.normalLb>0&&fine){const half=W.patchLengthMm/2000,y=Y(track.sampleAt(W.x/FT).elevationM*up)+2;line(g,[[X(W.x-half),y],[X(W.x+half),y]],hot,5)}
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
/** Smoke from slipping driven tires, from the last .9 s of frames. */
function smoke(g,X,Y,k,t,keys){
 const F=V.pass.launchFrames,now=Math.floor(t*120+1e-6);
 for(let i=now-now%(calm?12:4);i>=0&&i>now-108;i-=calm?12:4){
  const f=F[i];if(!f)continue;const age=t-f.t;
  for(const key of keys){const W=f[key],s=clamp((W.slip-.3)/.7,0,1);if(!s||!W.normalLb||age<0)continue;const r=hash(i,key.length);disc(g,X(W.x-.2+age*f.mph*.05-r*.2),Y(.08+age*(.5+r*.5)),(.07+age*(.5+.3*r))*k,'rgba(214,222,228,'+(.3*s*(1-age/.9))+')')}
 }
}
/** Sparks where the wheelie-bar casters press on the road, from the last .3 s of frames. */
function sparks(g,X,Y,t){
 const F=V.pass.launchFrames,now=Math.floor(t*120+1e-6);
 for(let i=now;i>=0&&i>now-36;i-=calm?4:1){
  const f=F[i],bar=f?.links.wheelieBar;if(!bar||!(f.links.barForceLb>0))continue;
  for(let j=0;j<3;j++){
   const a=t-f.t,vx=f.mph*.447*.35-1.2-2*hash(i,j),vz=.8+2.2*hash(i,j+5),pos=a=>[X(bar[1].x+vx*a),Y(Math.max(.005,bar[1].z+.02+vz*a-4.9*a*a))];
   if(a>=0)line(g,[pos(a),pos(Math.max(0,a-.014))],hash(i,j+7)>.5?amber:'#ffd9a8',2);
  }
 }
}
const driven=v=>v.rig.drive==='FWD'?['front']:v.rig.drive==='RWD'?['rear']:['rear','front'];
function drawCloseup(f,tr){
 const {g,w,h}=fit($('closeupCanvas')),{rig}=V,front=axle==='front',W=f[axle],bars=!front&&f.links.wheelieBar,isDriven=driven(V).includes(axle);
 const k=Math.min(w/(bars?2.35:1.95),h/1.2),mid=W.x+(bars?-.4:front?-.1:.3),gy=h-58,X=x=>(x-mid)*k+w/2,Y=z=>gy-z*k,P=p=>[X(p.x),Y(p.z)],x0=mid-w/2/k,x1=mid+w/2/k;
 road(g,w,h,X,Y,x0,x1,1);
 for(let ft=Math.ceil(x0/FT);ft<x1/FT;ft++)line(g,[[X(ft*FT),gy-2],[X(ft*FT),gy-(ft%5?6:14)]],'rgba(223,231,236,.5)',1);
 drawBody(g,V,f,X,Y,k,{fill:null,edge:'#3d4d5a'});
 const link=f.links,coil=front?link.coilFront:link.coilRear;
 if(!front){
  // Frame rail: joins the pick-up points that ride on the body.
  line(g,[P(link.lower[1]),P(link.upper[1]),P(link.coilRear[0])],'#4d5f6e',Math.max(6,.05*k));
 }
 if(isDriven)smoke(g,X,Y,k,f.t,[axle]);
 drawTire(g,X,Y,k,W,V.radius[axle],isDriven?rig.tireKind:'street',{fine:true,tempC:isDriven?tr.tireTempC:null});
 if(front){
  // The solver has no front link points, so only the strut is drawn.
  rod(g,[X(W.x),Y(W.z)],P(coil[1]),k,'#8ba0b2');
 }else{
  // Axle housing: turns with the links, and the snout points at the gearbox.
  g.save();g.translate(X(W.x),Y(W.z));g.scale(k,-k);g.rotate(W.housingDeg*RAD);g.fillStyle='#53636f';g.strokeStyle='#c3ccd3';g.lineWidth=2/k;
  g.beginPath();g.moveTo(-.035,-.1);g.lineTo(.03,-.1);g.lineTo(.012,.15);g.lineTo(-.045,.15);g.closePath();g.fill();g.stroke();
  g.beginPath();g.moveTo(.05,-.05);g.lineTo(.2,-.028);g.lineTo(.2,.028);g.lineTo(.05,.05);g.closePath();g.fill();g.stroke();
  g.beginPath();g.arc(0,0,.085,0,TAU);g.fill();g.stroke();g.fillStyle='#c3ccd3';for(let i=0;i<8;i++){g.beginPath();g.arc(.064*Math.cos(TAU*i/8),.064*Math.sin(TAU*i/8),.007,0,TAU);g.fill()}
  g.restore();
  const ic=P(link.instantCenter);
  for(const key of ['upper','lower']){line(g,[P(link[key][1]),ic],cyan,1.5,[6,5]);rod(g,P(link[key][0]),P(link[key][1]),k,key==='upper'?cyan:'#4fb0d4')}
  if(ic[0]<w-8){g.save();g.translate(...ic);g.rotate(Math.PI/4);g.fillStyle=cyan;g.fillRect(-5,-5,10,10);g.restore()}
  if(ic[0]<w-70)words(g,'Instant center',ic[0],Math.min(gy-8,ic[1]+20),{align:'center',color:cyan,size:11});
  words(g,'Anti-squat '+num(rig.antiSquatPct)+'%'+(ic[0]<w-70?'':' · center →'),w-8,54,{align:'right',color:cyan,size:11});
  if(bars){
   const tip=link.wheelieBar[1],c=[X(tip.x),Y(tip.z+.05)];rod(g,P(link.wheelieBar[0]),c,k,amber);disc(g,...c,.05*k,'#1b2026',link.barForceLb>0?hot:'#c3ccd3',3);sparks(g,X,Y,f.t);
   if(link.barForceLb>0){arrow(g,c[0],c[1]-8,c[0],c[1]-14-link.barForceLb*.00016*k,amber);words(g,'Bars '+num(link.barForceLb)+' lb',Math.max(8,c[0]-20),c[1]-26-link.barForceLb*.00016*k,{color:amber,size:11})}
  }
 }
 const stops=(front?rig.bumpFrontM:rig.bumpRearM)*1000;
 drawCoil(g,P(coil[0]),P(coil[1]),k,W.compressionMm>stops-8);
 // Forces at the contact patch.
 const base=Y(W.groundY),lift=W.normalLb*.00017*k,xN=X(W.x),xL=X(W.x-V.radius[axle]-.08);
 if(W.normalLb>0){arrow(g,xL,base-4,xL,base-8-lift,mint);words(g,num(W.normalLb)+' lb load',Math.max(46,xL),base-lift-16,{align:'center',color:mint,size:11})}else words(g,'Tire in the air',xN,base-12,{align:'center',color:amber});
 if(isDriven){
  const thrust=tr.forceN/LBF,ask=tr.axleTorqueNm/rig.radiusM/LBF,both=rig.drive==='AWD'?', both axles':'',reach=lb=>Math.min(w-14,xN+lb*.00011*k);
  if(ask>thrust*1.08&&/spin|hop/i.test(f.status))arrow(g,xN,base+11,reach(ask),base+11,amber,[7,6]);
  if(thrust>20){arrow(g,xN,base+11,reach(thrust),base+11,hot);words(g,num(thrust)+' lb thrust'+both,xN-8,base+16,{align:'right',color:hot,size:11})}
 }
 const tag=STATUS[f.status]||['['+f.status.toUpperCase()+']','ok'];
 words(g,f.t.toFixed(3)+' s · '+num(f.mph,1)+' mph',8,18,{bold:true});
 words(g,'Wrap '+num(W.wrinkleDeg,1)+'° · slip '+num(W.slip*100)+'%',8,36);
 words(g,(W.compressionMm>=0?'Squat ':'Extension ')+num(Math.abs(W.compressionMm)/25.4,2)+' in',8,54);
 words(g,tag[0],w-8,18,{align:'right',color:TONE[tag[1]],bold:true});
 words(g,(front?'Front':'Rear')+' axle · '+(isDriven?'driven':'rolls free'),w-8,36,{align:'right',size:11});
}
const BOARDS=[[0,'START'],[60,'60 ft'],[330,'330 ft'],[660,'⅛ mile'],[1000,'1000 ft'],[1320,'¼ mile']];
function drawStrip(f,tr){
 const {g,w,h}=fit($('stripCanvas')),up=10;
 // After the auto-cut the camera pulls back from the axle.
 const pull=auto&&!calm&&view!=='split'?ease((f.t-CAP)/.5):1,wide=Math.min(w/(w<520?7.4:9.5),(h-60)/2.2),k=lerp(wide*1.9,wide,pull),mid=lerp(f.rear.x,(f.front.x+f.rear.x)/2+.5,pull),gy=h-58;
 const X=x=>(x-mid)*k+w/2,Y=z=>gy-z*k,x0=mid-w/2/k,x1=mid+w/2/k;
 // Wall and light poles, at half speed so they read as far away.
 g.fillStyle='#111a22';g.fillRect(0,gy-1.05*k,w,1.05*k);line(g,[[0,gy-1.05*k],[w,gy-1.05*k]],'#2b3945',2);
 for(let i=Math.floor((x0*.5-9)/9);i<=(x0*.5+(x1-x0)+9)/9;i++){const x=(i*9-x0*.5)*k;line(g,[[x,gy-1.05*k],[x,34]],'#22303b',3);line(g,[[x-14,34],[x+14,34]],'#5a6b78',4)}
 for(const [ft,name] of BOARDS){const x=X(ft*FT);if(x<-60||x>w+60)continue;const y=gy-1.75*k;line(g,[[x,gy],[x,y]],'#c3ccd3',3);words(g,name,x,y-4,{align:'center',bold:true,size:14,color:ft===END?hot:ink});if(ft===END)for(let i=0;i<10;i++){g.fillStyle=i%2?ink:dark;g.fillRect(x+2,gy-i*.16*k-.16*k,7,.16*k)}}
 road(g,w,h,X,Y,x0,x1,up);
 const car=(v,f,look)=>{const a=f.rear.groundY*(up-1),b=f.front.groundY*(up-1);drawBody(g,v,f,X,Y,k,{lift:(a*v.rig.cgToFront+b*v.rig.cgToRear)/v.rig.wheelbaseM,tilt:(b-a)/v.rig.wheelbaseM,...look})};
 if(pin){const p=frameAt(pin.pass,Math.min(f.t,pin.pass.launchFrames.at(-1).t));car(pin.v,p,{fill:null,edge:mint,alpha:.75});const x=X(p.chassis.x);words(g,x<0?'← Pinned':x>w?'Pinned →':'Pinned',clamp(x,8,w-60),gy-1.42*k,{color:mint,size:11})}
 smoke(g,X,Y,k,f.t,driven(V));
 car(V,f,{});
 for(const key of ['rear','front'])drawTire(g,X,Y,k,f[key],V.radius[key],driven(V).includes(key)?V.rig.tireKind:'street',{up});
 if(f.links.wheelieBar){const [a,b]=f.links.wheelieBar,lift=f.rear.groundY*(up-1);line(g,[[X(a.x),Y(a.z+lift)],[X(b.x),Y(b.z+lift+.05)]],amber,3);disc(g,X(b.x),Y(b.z+lift+.05),Math.max(2.5,.05*k),dark,'#c3ccd3',1.5);sparks(g,X,Y,f.t)}
 const air=f.front.z-V.radius.front-f.front.groundY;if(air>.003)words(g,num(air/IN,1)+' in of air',clamp(X(f.front.x),40,w-40),gy-.85*k,{align:'center',color:amber,size:11});
 // Whole strip along the top.
 const M0=8,mw=w-16;for(const p of V.track.patches){g.fillStyle=PATCH[p.kind][1];g.fillRect(M0+p.startFt/END*mw,6,(p.endFt-p.startFt)/END*mw+.5,7)}
 disc(g,M0+clamp(f.feet/END,0,1)*mw,9.5,6,hot,ink,2);
 words(g,num(f.feet)+' ft · '+num(f.mph,1)+' mph',8,32,{bold:true});const tag=STATUS[f.status]||['['+f.status.toUpperCase()+']','ok'];words(g,tag[0],w-8,32,{align:'right',color:TONE[tag[1]],bold:true});
}

// ---------- track ribbon ----------
const RL=36,ribbonX=(ft,w)=>RL+ft/END*(w-RL-8);
let pins=[];
function drawRibbon(){
 const {g,w}=fit($('ribbon')),{track,pass}=V,X=ft=>ribbonX(ft,w),band=[4,40];
 for(const p of track.patches){
  g.fillStyle=PATCH[p.kind][1];g.fillRect(X(p.startFt),band[0],X(p.endFt)-X(p.startFt),band[1]-band[0]);texture(g,p.kind,X,p.startFt,p.endFt,...band);
  line(g,[[X(p.startFt),band[0]],[X(p.startFt),band[1]]],dark,1);
  g.font='11px system-ui,sans-serif';const tag=PATCH[p.kind][0],room=X(p.endFt)-X(p.startFt);if(room>(g.measureText(tag).width||60)+10)words(g,tag,X(p.startFt)+5,26,{size:11});
 }
 for(const f of track.features)line(g,[[X(f.ft),f.kind==='seam'?0:band[0]+18],[X(f.ft),band[1]+3]],amber,f.kind==='seam'?2.5:1);
 // Event pins, stacked when they crowd.
 pins=[];
 for(const e of pass.runInfo.patchEvents){
  const x=X(clamp(e.feet,0,END)),row=[0,1,2].find(r=>!pins.some(p=>p.row===r&&Math.abs(p.x-x)<17))??2,y=54+row*17,tone=EVENT[e.kind][1],mark=PIN[e.kind]||/Shift to (\d+)/.exec(e.detail)?.[1]||'?';
  pins.push({x,row,y,e});disc(g,x,y,7.5,dark,TONE[tone],2);g.font='700 10px system-ui,sans-serif';g.textAlign='center';g.fillStyle=TONE[tone];g.fillText(mark,x,y+3.5);
 }
 const plot=(top,bottom,lo,hi,get,color,name,marks)=>{
  const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  for(const m of marks){line(g,[[RL,y(m)],[w-8,y(m)]],'#22303b',1);g.font='11px system-ui,sans-serif';g.textAlign='right';g.fillStyle=sub;g.fillText(String(m),RL-5,y(m)+4)}
  const pts=[];for(let x=RL;x<=w-8;x++)pts.push([x,y(clamp(get(track.sampleAt((x-RL)/(w-RL-8)*END)),lo,hi))]);line(g,pts,color,1.8);words(g,name,RL+4,top+9,{size:11,color});
 };
 plot(110,150,.5,1.4,s=>s.gripMult,mint,'Grip',[.6,1,1.3]);
 const high=Math.max(6,...track.patches.map(p=>Math.abs(p.bumpMm)+3));plot(164,206,-high,high,s=>s.elevationM*1000,amber,'Height mm',[-Math.floor(high/2),Math.floor(high/2)]);
 g.font='11px system-ui,sans-serif';g.fillStyle=sub;for(const [ft,name] of BOARDS){if(ft===60&&w<700)continue;g.textAlign=ft===END?'right':ft?'center':'left';g.fillText(ft?name:'0',X(ft),226)}
}
function inspect(ft){
 const s=V.track.sampleAt(ft),p=s.patch,f=V.track.features.filter(f=>Math.abs(f.ft-ft)<=4).sort((a,b)=>Math.abs(a.ft-ft)-Math.abs(b.ft-ft))[0];
 $('inspect').value=Math.round(ft);$('inspectAt').textContent=num(ft)+' ft';$('inspect').setAttribute('aria-valuetext',num(ft)+' feet, '+p.label);
 $('inspectText').replaceChildren(pill([PATCH[p.kind][0],'']),' '+p.label+', '+num(p.startFt,1)+' to '+num(p.endFt,1)+' ft. Grip '+p.gripMult.toFixed(3)+', height '+num(s.elevationM*1000,1)+' mm.'+(f?' '+FEATURE[f.kind]+' '+f.label+', '+num(f.heightMm,1)+' mm at '+num(f.ft,1)+' ft.':''));
}
$('ribbon').onpointerdown=e=>{
 const box=$('ribbon').getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top,near=pins.map(p=>({p,d:Math.hypot(p.x-x,p.y-y)})).sort((a,b)=>a.d-b.d)[0];
 if(near&&near.d<20){seek(near.p.e.time);inspect(near.p.e.feet)}else inspect(clamp((x-RL)/(box.width-RL-8)*END,0,END));
};
$('inspect').oninput=()=>inspect(Number($('inspect').value));

// ---------- per frame ----------
const shown=()=>view==='split'||!auto?view:time<=CAP+1e-9?'close':'strip';
function paint(){
 const f=frameAt(V.pass,time),tr=traceAt(V.pass,time),now=shown(),split=now==='split',onAir=split?(auto?time<=CAP+1e-9?'close':'strip':''):now;
 $('views').dataset.view=now;$('closeupBox').hidden=!split&&now!=='close';$('stripBox').hidden=!split&&now!=='strip';
 $('closeupBox').className=onAir==='close'?'live':'';$('stripBox').className=onAir==='strip'?'live':'';
 press('viewClose',now==='close');press('viewStrip',now==='strip');press('viewSplit',split);press('autoCut',auto);
 if(!$('closeupBox').hidden)drawCloseup(f,tr);
 if(!$('stripBox').hidden)drawStrip(f,tr);
 const clock=V.pass.rollout==null?null:time-V.pass.rollout,text=time.toFixed(3)+' s from launch'+(clock>0?' · strip clock '+clock.toFixed(3):'');
 $('clock').textContent=text;$('scrub').value=Math.round(toScrub(time));$('scrub').setAttribute('aria-valuetext',text);
 $('ribbonNow').style.left=ribbonX(clamp(f.feet,0,END),$('ribbon').clientWidth||340)+'px';
 const main=f[driven(V)[0]];
 $('gauges').replaceChildren(...cells([['Speed',num(f.mph,1)+' mph'],['Engine',num(f.rpm)+' rpm · gear '+f.gear],['Boost',num(tr.psi,1)+' psi'],['Acceleration',num(tr.accelG,2)+' g'],['Pitch',num(f.chassis.pitchDeg,2)+'°'],
  ['Slip',num(main.slip*100)+'%'],['Sidewall wrap',num(main.wrinkleDeg,1)+'°'],['Contact patch',num(main.patchLengthMm)+' mm'],['Rear load',num(f.rear.normalLb)+' lb'],['Front load',num(f.front.normalLb)+' lb'],['Throttle',num(tr.pedalPct)+'%'],['Tire temp',num(tr.tireTempC)+' °C'],['Status',f.status],['Surface',f.patch.label]]));
}

// ---------- panels ----------
const sliders={};
for(const [k,l] of Object.entries({...LIMITS,stageSec:{min:0,max:8,step:.25,unit:'s'}})){
 const [name,note]=SLIDERS[k]||['Two-step hold','Builds boost at the line before launch.'],out=el('span'),line=el('div',{class:'note'}),input=el('input',{type:'range',min:l.min,max:l.max,step:l.step,'aria-label':name});
 const patch=()=>k==='stageSec'?{stage:Number(input.value)}:{tune:{...st.tune,[k]:Number(input.value)}},text=v=>num(v,l.step%1?(l.step===.25?2:1):0)+' '+l.unit;
 input.id='tune-'+k;input.oninput=()=>{out.textContent=text(Number(input.value));dragSet(patch())};input.onchange=()=>change(patch());
 const box=el('div',{class:'ctl'},el('div',{class:'head'},el('b',{text:name}),out),input,line);$('sliders').append(box);
 sliders[k]=()=>{
  const turbo=V.d.setup.x.g.m==='turbo',locked=k==='stageSec'?!turbo:V.rig.locked.includes(k),v=k==='stageSec'?(turbo?st.stage:0):V.rig.tune[k];
  input.min=Math.min(l.min,v);input.disabled=locked;input.value=v;out.textContent=text(v);box.className='ctl'+(locked?' locked':'');line.textContent=locked?'Locked. '+(k==='stageSec'?'This engine has no turbo to spool.':lockReason(k,V.rig)):note;
 };
}
$('driver').onclick=()=>change({driver:!st.driver});
$('resetTune').onclick=()=>change({tune:{},stage:0,driver:true});
const weatherInputs=Object.entries(WEATHER).map(([k,[name,lo,hi]])=>{
 const input=el('input',{type:'number',min:lo,max:hi,step:.1,id:'pin-'+k});$('weatherPins').append(el('label',{text:name},input));
 input.onchange=()=>{const weather={...st.weather};if(input.value.trim()==='')delete weather[k];else{const v=Number(input.value);if(!isNum(v))return change({});weather[k]=clamp(v,lo,hi)}change({weather})};
 return ()=>{input.value=st.weather[k]??'';input.placeholder=num(V.track[k],1)};
});
/** The menus depend on the build alone. A rejected swap clears swapsFor, so its menu goes back. */
function renderSwaps(){
 if(swapsFor===st.c)return;
 swapsFor=st.c;
 const focus=document.activeElement?.id,c=st.c;
 $('swaps').replaceChildren(...SLOTS.map(([slot,name])=>{
  const now=inSlot(c,slot)||'',list=catalog.filter(p=>M.slotKey(p)===slot).sort((a,b)=>a.tier-b.tier||a.name.localeCompare(b.name));
  const sel=el('select',{id:'swap-'+slot.replace(':','-')},el('option',{value:'',text:['suspension','weight_reduction:rear_link','tire','wheel','differential','axles_driveshaft'].includes(slot)?'Factory':'None'}),...list.map(p=>{
   let ok=p.id===now;if(!ok)try{const next=M.swap(c,[p.id]);R.validate(next);ok=slot==='suspension'||M.fits(c,p.id)}catch{}
   return el('option',{value:p.id,text:p.name+(ok?'':' · does not fit'),disabled:!ok});
  }));
  sel.value=now;sel.onchange=()=>swapPart(slot,sel.value);return el('label',{class:'mt',text:name},sel);
 }));
 if(focus?.startsWith('swap-'))$(focus)?.focus({preventScroll:true});
 const unused=V.rig.suspension!=='stock'&&!V.d.parts.some(p=>p.id===V.rig.suspension);
 $('partsNote').textContent=(unused?'The shared fitment rules rate '+M.byId[V.rig.suspension].name+' no better than this car’s factory suspension. This bench still simulates its springs and dampers. ':'')+(V.rig.drive==='RWD'?'':'Ladder bars, 4-links, the back half and wheelie bars fit RWD cars only.');
}
function renderPins(){
 const stats=B?.stats;$('grade').hidden=!stats;if(stats){$('grade').textContent='Grade '+stats.consistencyGrade;$('grade').className='tag '+(/A/.test(stats.consistencyGrade)?'ok':/D|n/.test(stats.consistencyGrade)?'bad':'')}
 const seeds=seedsOf(st);$('batchNote').textContent=B?'Seeds '+seeds[0]+' to '+seeds[4]+' on '+V.track.name+'. Tap a run to load it.':'Runs this setup on seeds '+seeds[0]+' to '+seeds[4]+'.';
 $('batchStats').replaceChildren(...(stats?cells([['Best ET',num(stats.bestEt,3)+' s'],['Median ET',num(stats.medianEt,3)+' s'],['Worst ET',num(stats.worstEt,3)+' s'],['ET spread',num(stats.etSpread,3)+' s'],['Std dev',num(stats.etStdDev,4)+' s'],['60 ft spread',num(stats.sixtySpread,3)+' s'],['Consistency',stats.consistencyGrade]]):[]));
 $('runs').replaceChildren(...(B?B.runs.map(r=>{const row=el('button',{type:'button',class:'item run',data:{seed:r.seed},onclick:()=>change({active:r.seed})},el('span',{text:'Seed '+r.seed}),el('b',{text:num(r.et,3)}),el('span',{text:'60 ft '+num(r.sixtyFt,3)}),el('span',{text:'Hook '+num(r.hookScore)}),el('span',{class:'note',text:r.headlineEvent}));row.setAttribute('aria-pressed',String(r.seed===st.active));return el('li',{},row)}):[]));
 $('pin').textContent=pin?'Unpin':'Pin Setup';$('pinBox').hidden=!(pin&&B);
 if(!pin||!B)return;
 $('pinTitle').textContent='Pinned: '+pin.label;
 const row=v=>({'Best ET':[v.stats.bestEt,3],'Median ET':[v.stats.medianEt,3],'ET spread':[v.stats.etSpread,3],'Average 60 ft':[mean(v.runs.map(r=>r.sixtyFt)),3],'60 ft spread':[v.stats.sixtySpread,3],'Average hook score':[mean(v.runs.map(r=>r.hookScore)),1]}),a=row(pin.batch),b=row(B);
 $('pinRows').replaceChildren(...Object.keys(a).map(k=>{const d=a[k][1],delta=isNum(a[k][0])&&isNum(b[k][0])?b[k][0]-a[k][0]:null,better=k.includes('hook')?1:-1,flat=delta==null||!Number(delta.toFixed(d));
  return el('tr',{},el('td',{text:k}),el('td',{text:num(a[k][0],d)}),el('td',{text:num(b[k][0],d)}),el('td',{},el('span',{class:'tag '+(flat?'mute':delta*better>0?'ok':'bad'),text:signed(delta,d)})))}));
}
/** Redraws everything from st, V, B and pin. */
function render(){
 const {rig,track,pass,d,lab}=V,i=pass.runInfo,car=d.setup.car,x=d.setup.x,p=pin&&pin.pass;
 if(axleFor!==car.id){axleFor=car.id;axle=driven(V)[0]}
 time=Math.min(time,endTime());
 $('showcase').value=SHOWCASE.find(([k])=>sameBuild(kits[k],st.c))?.[0]||'';$('car').value=car.id;
 $('title').textContent=carName(car);$('subtitle').textContent=track.name+' · seed '+st.active;$('power').textContent=num(x.crankHp,1)+' hp';
 $('buildLine').textContent=M.code(st.c)+' · '+num(rig.massKg/.45359237)+' lb · '+rig.layout+' · launch '+num(pass.launchRpm)+' rpm. '+rig.suspensionLabel+', '+rig.linkLabel.toLowerCase()+', '+rig.tireLabel.toLowerCase()+'.';
 const tile=(name,v,d,unit,was)=>el('div',{},el('span',{class:'sub',text:name}),el('b',{text:num(v,d)}),el('div',{class:'delta sub',text:p&&isNum(v)&&isNum(was)?'Δ '+signed(v-was,d)+' '+unit:unit}));
 $('tiles').replaceChildren(tile('¼ mile ET',pass.et,3,'s',p?.et),tile('60 ft',pass.sixtyFt,3,'s',p?.sixtyFt),tile('Trap',pass.trap,1,'mph',p?.trap),tile('Hook score',i.hookScore,0,'of 100',p?.runInfo.hookScore));
 $('live').textContent='ET '+num(pass.et,3)+' · 60 ft '+num(pass.sixtyFt,3)+' · Hook '+num(i.hookScore);
 for(const k in sliders)sliders[k]();
 press('driver',st.driver);$('driverNote').textContent=st.driver?'On. The driver eases off when the tires spin.':'Off. Full throttle for the whole pass, spin or not.';
 renderSwaps();
 // axle and captions
 const free=rig.drive==='FWD'?'rear':rig.drive==='RWD'?'front':'';
 for(const [id,key,name] of [['axleRear','rear','Rear axle'],['axleFront','front','Front axle']]){$(id).textContent=name+(key===free?' · rolls free':' · driven');press(id,axle===key)}
 $('closeupNote').textContent=(axle==='rear'?(rig.drive==='FWD'?'Front-wheel drive: this is the rear axle, which only rolls. ':'')+rig.linkLabel+(rig.hasWheelieBars?' with wheelie bars at '+num(rig.tune.wheelieBarHeightIn,2)+' in':rig.drive==='RWD'?', no wheelie bars fitted':'')+'. ':(rig.drive==='FWD'?'Front-wheel drive: the front tires do the work. ':'')+'Front strut only; the model has no front link points. ')+'Orange marks on rim and tread line up at rest, so their gap is the sidewall wrap.';
 $('stripNote').textContent='Road height is drawn 10 times too tall. Body and tires are to scale.'+(pin?' The outline is the pinned setup.':'');
 // track
 $('preset').value=st.preset;$('seed').value=st.seed;$('seed').setAttribute('aria-invalid','false');for(const f of weatherInputs)f();
 $('weather').textContent='Air '+num(track.ambientTempC,1)+' °C · track '+num(track.trackTempC,1)+' °C · '+(track.windMph<0?'tailwind ':'headwind ')+num(Math.abs(track.windMph),1)+' mph · gusts '+num(track.gustMph,1)+' mph';
 $('trackNote').textContent=S.TRACK_PRESETS[st.preset].description+(st.active===st.seed?'':' Showing seed '+st.active+'.')+(Object.keys(st.weather).length?' Weather pinned.':'');
 drawRibbon();inspect(Number($('inspect').value));
 $('patchCount').textContent='Every patch ('+track.patches.length+') and seam or joint ('+track.features.length+')';
 $('patches').replaceChildren(...track.patches.map(q=>el('li',{class:'note'},pill([PATCH[q.kind][0],'']),' '+q.label+' · '+num(q.startFt,1)+'–'+num(q.endFt,1)+' ft · grip '+q.gripMult.toFixed(3)+(q.bumpMm?' · '+num(q.bumpMm,1)+' mm':''))),...track.features.map(f=>el('li',{class:'note'},pill([FEATURE[f.kind],'mute']),' '+f.label+' · '+num(f.ft,1)+' ft · '+num(f.heightMm,1)+' mm')));
 renderPins();
 // run info
 $('summary').textContent=i.summary;
 $('info').replaceChildren(...cells([['Hook score',num(i.hookScore,1)],['Peak g',num(i.peakG,2)],['Peak pitch',num(i.peakPitchDeg,2)+'°'],['Front lift',num(i.maxFrontLiftIn,2)+' in'],['Front tire air',num(i.maxFrontTireAirIn,2)+' in'],['Rear squat',num(i.maxRearSquatIn,2)+' in'],['Peak wrap',num(i.peakWrinkleDeg,1)+'°'],['Wheelspin',num(i.spinTimeSec,2)+' s'],['Wheel hop',num(i.wheelHopCount)+' cycles'],
  ['Wheelie bars',rig.hasWheelieBars?num(i.wheelieBarHits)+' hits · '+num(i.wheelieBarPeakLb)+' lb':'Not fitted'],['Anti-squat',num(i.antiSquatPct)+'%'],['Worst patch',i.worstPatch.label+' · '+num(i.worstPatch.startFt)+' ft']]));
 $('events').replaceChildren(...i.patchEvents.map(e=>el('li',{},el('button',{type:'button',class:'item',onclick:()=>{seek(e.time);inspect(e.feet)}},pill(EVENT[e.kind]),el('span',{text:num(e.time,2)+' s · '+num(e.feet)+' ft'}),el('span',{text:e.detail})))));
 // time slip
 const row=(name,a,raw,b,d)=>el('tr',{},el('td',{text:name}),el('td',{text:num(a,d)}),el('td',{text:num(raw,d)}),el('td',{text:num(b,d)}),el('td',{text:isNum(a)&&isNum(b)?signed(a-b,d):'—'}));
 $('slip').replaceChildren(row('Rollout s',null,pass.rollout,null,3),...[[60,'60 ft s'],[330,'330 ft s'],[660,'⅛ mile s'],[1000,'1000 ft s'],[1320,'¼ mile s']].map(([ft,name])=>row(name,pass.times[ft],pass.rawTimes[ft],lab.times[ft],3)),row('0–60 mph s',pass.zero60,pass.rawZero60,lab.zero60,3),row('⅛ mile mph',pass.eighthTrap,null,lab.eighthTrap,1),row('¼ mile mph',pass.trap,null,lab.trap,1));
 $('slipNote').textContent='Strip times start after 1 ft of rollout. Raw times start at the launch. The 1D column is the race lab’s flat-track model on its “'+lab.surface+'” surface, with the same engine, launch and shift rpm. It has no patches, wind or suspension.';
 const link=encode(payload());$('tuneLink').href='../07-tuning/CINDER-07-tuning.html'+link;$('raceLink').href='../08-racing/CINDER-08-racing.html'+link;$('selfLink').href='CINDER-08-suspension.html'+link;
 $('scrubEnd').textContent=num(endTime(),2)+' s';paint();
}

// ---------- wiring ----------
$('showcase').append(el('option',{value:'',text:'Custom build',disabled:true}),...SHOWCASE.map(([k,name])=>el('option',{value:k,text:name})));
$('car').append(...combustion.map(c=>el('option',{value:c.id,text:carName(c)+' · '+c.drivetrain})));
$('preset').append(...PRESETS.map(id=>el('option',{value:id,text:S.TRACK_PRESETS[id].name})));
const newCar=c=>{if(apply(fresh(c)))notice('')};
$('showcase').onchange=()=>newCar(kits[$('showcase').value]);$('car').onchange=()=>newCar(M.start($('car').value,null,'factory'));
$('preset').onchange=()=>change({preset:$('preset').value});
$('seed').onchange=()=>{const v=$('seed').value.trim()===''?NaN:Number($('seed').value);if(!Number.isInteger(v)||v<0||v>MAX_SEED){$('seed').setAttribute('aria-invalid','true');return message('The seed must be a whole number from 0 to '+num(MAX_SEED)+'.')}change({seed:v,active:v})};
$('newSeed').onclick=()=>{const v=1+Math.floor(Math.random()*999995);change({seed:v,active:v})};
$('runBatch').onclick=()=>{try{B=batch(st);renderPins()}catch(e){message(e.message)}};
$('pin').onclick=()=>{
 if(pin)pin=null;
 else{B=B||batch(st);pin={s:st,v:V,pass:V.pass,batch:B,label:carName(V.d.setup.car)+', '+V.rig.suspensionLabel.toLowerCase()+', '+V.rig.linkLabel.toLowerCase()+', '+V.rig.tireLabel.toLowerCase()+' at '+num(V.rig.tirePsi,1)+' psi'}}
 render();
};
$('viewClose').onclick=()=>{view='close';auto=false;paint()};$('viewStrip').onclick=()=>{view='strip';auto=false;paint()};
$('viewSplit').onclick=()=>{view='split';paint()};$('autoCut').onclick=()=>{auto=!auto;if(!auto&&view!=='split')view=time<=CAP?'close':'strip';paint()};
$('axleRear').onclick=()=>{axle='rear';render()};$('axleFront').onclick=()=>{axle='front';render()};
$('play').onclick=()=>play(!playing);$('back').onclick=()=>seek(time-1/120);$('next').onclick=()=>seek(time+1/120);
$('scrub').oninput=()=>seek(toTime(Number($('scrub').value)));
const SPEEDS=[['speed10',.1],['speed25',.25],['speed50',.5],['speed100',1]],setSpeed=v=>{speed=v;for(const [id,s] of SPEEDS)press(id,s===v)};
for(const [id,v] of SPEEDS)$(id).onclick=()=>setSpeed(v);
setSpeed(.25);
if((globalThis.innerWidth||0)<=700)view='close';               // phones show one camera at a time and let the auto-cut switch it
if((globalThis.innerWidth||0)>860)$('partsPanel').open=true;
let resized=null;window.addEventListener('resize',()=>{clearTimeout(resized);resized=setTimeout(()=>{if(V){drawRibbon();paint()}},80)});
window.addEventListener('hashchange',fromHash);
if(!fromHash())apply(fresh(kits.turbo));
if(!calm)play(true);else seek(.33);                              // the drag kit is on its bars here
})();
