/* CINDER 06 • boost hardware prototype. Research only. Gas, fuel, heat and turbo solving come
   from ../05-01/model.js. This file adds hardware choices and the shift and launch transients.
   Every part coefficient below is PROPOSED and uncalibrated. */
const BoostLab=(()=>{
'use strict';
const E=typeof module!=='undefined'?require('../05-01/model.js'):EngineLab,H=typeof module!=='undefined'?require('./headers.js'):HeaderLab;
const PSI=6894.757293,R=287.05,cap=(x,l,h)=>Math.max(l,Math.min(x,h));
const SURGE_DRAG=1.5; // shaft power while surging, as a multiple of the power before the lift
// Least stable flow as a share of zero-head flow at the same speed: where the head curve 1-u^3 meets the surge
// line (u/.31)^2, both from R2's headAt and surgeAt. The share is the same at every speed.
const STABLE=(()=>{let lo=0,hi=1;for(let i=0;i<40;i++){const u=(lo+hi)/2;if(E.surgeAt(1,u)<E.headAt(1,u))lo=u;else hi=u}return lo})();
// loss: exhaust-port restriction relative to standard. lo/hi: turbine energy recovery at low and high exhaust flow.
const HEADERS={
 stock:{name:'Standard manifold',loss:1,lo:1,hi:1},
 t1:{name:'Basic turbo header',loss:.95,lo:1.06,hi:.95},
 t2:{name:'Upgraded turbo header',loss:.82,lo:1.03,hi:.99},
 t3:{name:'Race header',loss:.64,lo:.98,hi:1.05},
 t4:{name:'Tubular race header',loss:.52,lo:.95,hi:1.08}};
// An engine layout scales the tier: flow scales the loss saved, pulse scales the energy that reaches the turbine.
const headerFor=(layout,tier)=>{const h=HEADERS[tier];if(tier==='stock')return h;const {flow,pulse}=H.SPEC[layout];
 return {...h,...H.design(layout,'turbo',+tier.slice(1)),loss:1-(1-h.loss)*flow,lo:h.lo*(1+.2*(pulse-1)),hi:h.hi*(1+.2*(pulse-1))}};
// tail: exhaust back pressure relative to standard. Size follows the turbine outlet, so this is relative.
// Steps shrink up the range because the turbine outlet itself remains: each tier gains less than the one before.
const PIPES={
 stock:{name:'Standard downpipe',tail:1},
 cat:{name:'Cat Delete',tail:.80},
 test:{name:'Test Pipe',tail:.68},
 race:{name:'Race Downpipe',tail:.59},
 ti:{name:'Custom Titanium Downpipe',tail:.53}};
const LAYOUT={lt1:'V8',lt4:'V8',jz:'I6',n54:'I6',b58:'I6',coyote:'V8',f20:'I4',ls7:'V8',ls:'V8',lsa:'V8',ej:'Flat-4',rb:'I6'};
// Charge pipe volume (L) comes bundled with the intercooler. Rated hp and drop come from the catalog.
const VOLUME={stock:6,intercooler_top_mount_intercooler:5,intercooler_front_mount_2_5in_core:7,intercooler_front_mount_3in_core:9,
 intercooler_front_mount_3_5in_core:11,intercooler_front_mount_4in_core:13,intercooler_front_mount_4_5in_race_core:15,
 intercooler_air_to_water_compact_core:5,intercooler_air_to_water_ice_box_race_kit:7};
const STOCK_COOLER={id:'stock',name:'Standard cooler and pipes',rated_hp:350,drop:1};
const VALVES={none:{name:'No valve',cfm:0},small:{name:'Small · 350 CFM',cfm:350},medium:{name:'Medium · 700 CFM',cfm:700},large:{name:'Large · 1300 CFM',cfm:1300}};
// lag: seconds to open on lift. leak: gauge psi where the spring starts to be pushed open under load.
const CONTROLS={soft:{name:'Soft spring',lag:.015,leak:14},medium:{name:'Medium spring',lag:.035,leak:24},stiff:{name:'Stiff spring',lag:.07,leak:45},electronic:{name:'Electronic (standalone ECU)',lag:0,leak:Infinity}};
const DEFAULTS={engine:'jz',sys:'six4',target:18,header:'stock',pipe:'stock',cooler:'stock',pipeSize:'3.0',valve:'medium',control:'medium',flat:false,antiLag:false};
const boosted=sys=>{const c=E.compressors[sys];return c[4]>0?'turbo':sys==='cent'?'cent':null};

// ---------- 06-01 header slots and header volume ----------
const HEADER_CONFIGS={single:{name:'Single · one turbo',slots:1},twin:{name:'Twin · two matching turbos',slots:2}};
// These R2 rows already describe both turbos of a matched pair, so one choice fills both slots.
const SETS=['small','twins','race'];
/** Which turbos sit on the header. Returns {ok, headerConfig, turbos, set} or {ok:false, message}. */
function pairing({sys,sys2,headerConfig}){
 const known=k=>typeof k==='string'&&Object.prototype.propertyIsEnumerable.call(E.compressors,k)&&boosted(k),no=message=>({ok:false,message});
 const name=k=>E.compressors[k][0],second=sys2||null;
 if(!known(sys))return no('This bench covers turbo and centrifugal systems');
 if(second&&!known(second))return no('Unknown part in the second turbo slot');
 if(headerConfig!=null&&!Object.hasOwn(HEADER_CONFIGS,headerConfig))return no('Unknown header type: choose single or twin');
 if(boosted(sys)==='cent')return second?no('A centrifugal kit has no second turbo slot'):{ok:true,headerConfig:null,turbos:[sys],set:false};
 const set=SETS.includes(sys),config=headerConfig??(set||second?'twin':'single');
 if(config==='single'){
  if(set)return no(`Single header has one turbo slot: ${name(sys)} is a matched pair and needs a twin header`);
  if(second)return no(`Single header has one turbo slot: remove ${name(second)} or fit a twin header`);
  return {ok:true,headerConfig:config,turbos:[sys],set};
 }
 if(!set&&!second)return no(`Twin header requires two matching turbos: slot 1 has ${name(sys)}, slot 2 is empty`);
 if(second&&second!==sys)return no(`Twin header requires two matching turbos: slot 1 has ${name(sys)}, slot 2 has ${name(second)}`);
 return {ok:true,headerConfig:config,turbos:[sys,sys],set};
}
// Two equal units in parallel: each takes half the flow at the same pressure ratio and shaft speed, so flow, rotor
// energy and turbine flow double and nothing else changes. R2 looks rows up by id, so the pair is added as a hidden
// (non-enumerable) row: lists of compressors, every existing row and model.js itself stay as they were.
function pairRow(sys){
 const id=sys+'+'+sys;
 if(!Object.hasOwn(E.compressors,id)){
  const [name,flow,maxPsi,eff,energy,turbine,speed]=E.compressors[sys];
  Object.defineProperty(E.compressors,id,{value:Object.freeze(['Twin '+name,2*flow,maxPsi,eff,2*energy,2*turbine,speed])});
 }
 return id;
}
// Header gas volume in litres per litre of engine displacement, runners and collector, shared by all turbos on it.
// Only the volume beyond the standard manifold adds delay, so R2's own pull stays the reference.
const HEADER_VOLUME={stock:.50,t1:.55,t2:.80,t3:1.15,t4:1.50};
// Turbine energy left when ignition is cut (flat shift and 2-step), and with anti-lag burning fuel in the header.
const CUT_HEAT=.35,ANTI_LAG_HEAT=.70;

// ---------- 06-03 cooler size and charge pipe ----------
// Effectiveness 1-exp(-NTU). NTU grows with (rated hp / standard rated hp)^.35 from R2's own cooler effectiveness.
// The same factor scales core mass and heat rejection, so a bigger core soaks more slowly and sheds more.
const coreScale=cooler=>cooler.id==='stock'?1:cap(cooler.rated_hp/STOCK_COOLER.rated_hp,.1,8)**.35;
const effectiveness=(ic,scale)=>scale===1?ic:100*(1-(1-ic/100)**scale);
// One metre of resizable pipe, inside diameter in inches. 3.0 is the pipe already counted in VOLUME and the rated drop.
const PIPE_SIZES={'2.5':{name:'2.5 in · small',inches:2.5},'3.0':{name:'3.0 in · standard',inches:3},'3.5':{name:'3.5 in · large',inches:3.5}};
const PIPE_RUN={length:1,friction:.02,bends:.8,density:2.3};
const pipeArea=d=>Math.PI*(d*.0254)**2/4;
const pipeLoss=d=>(PIPE_RUN.friction*PIPE_RUN.length/(d*.0254)+PIPE_RUN.bends)/(2*PIPE_RUN.density*pipeArea(d)**2); // Pa per (kg/s)^2
const pipeLitres=d=>1000*PIPE_RUN.length*pipeArea(d);

// ---------- 06-05 valve settings ----------
const LIMITS={preloadPsi:[4,60],ecuThresholdPsi:[0,40],launchRpm:[1500,Infinity]};
const SHUT=.03; // valve closes below this share of barometric pressure, about .4 psi
// Opening delay for a spring set to any preload, on straight lines through the soft, medium and stiff springs.
function springLag(psi){
 const p=[CONTROLS.soft,CONTROLS.medium,CONTROLS.stiff],[a,b]=psi<=p[1].leak?p:p.slice(1);
 return Math.max(.004,a.lag+(b.lag-a.lag)*(psi-a.leak)/(b.leak-a.leak));
}
function valveControl(s){
 const base=CONTROLS[s.control],electronic=s.control==='electronic';
 if(s.preloadPsi!=null&&electronic)throw RangeError('Spring preload needs a mechanical valve: the electronic valve uses an ECU threshold');
 if(s.ecuThresholdPsi!=null&&!electronic)throw RangeError('ECU threshold requires an electronic valve and a standalone ECU');
 if(s.preloadPsi!=null)return {name:'Adjustable spring',lag:springLag(s.preloadPsi),leak:s.preloadPsi,thresholdPsi:0,electronic};
 return {...base,thresholdPsi:s.ecuThresholdPsi??0,electronic};
}
// Reopening the throttle joins two volumes at the same temperature: the charge pipe and an intake manifold under vacuum.
// Trial values: manifold, runners and ports in litres per litre of displacement, and absolute pressure during a lift.
// A smaller manifold would reward an undersized valve for trapping charge (see check.cjs and README limits).
const MANIFOLD={volume:2,kPa:30};
const equilibrate=(P,pipe,manP,man)=>(P*pipe+manP*man)/(pipe+man);

// Air flow per rated crank hp (kg/s). Same .80 g/s per hp the shared engine uses for every rated_hp part
// (GS_PER_CFM lines in engine/cinder-engine.js). Was .00075 here.
const FLOW_PER_HP=.00080;
// Difference from R2's standard cooler drop at this air flow (Pa). Negative for a freer core;
// R2 adds STD_COOLER (1 psi at 0.28 kg/s, matching STOCK_COOLER) and clamps the total >= 0.
// A smaller pipe adds its extra loss. A larger one can save at most half of what the cooler and pipes lose now.
function dropFn(cooler,size='3.0'){
 if(cooler.id==='stock'&&size==='3.0')return undefined;
 const loss=(c,m)=>c.drop*(m/(FLOW_PER_HP*c.rated_hp))**2;
 if(size==='3.0')return m=>PSI*(loss(cooler,m)-loss(STOCK_COOLER,m));
 const extra=Math.max(pipeLoss(PIPE_SIZES[size].inches)-pipeLoss(3),-.5*PSI*loss(cooler,1));
 return m=>PSI*(loss(cooler,m)-loss(STOCK_COOLER,m))+extra*m*m;
}
/** Build the bench setup. Throws RangeError with a player-readable message when the hardware does not fit. */
function setup(input,coolers=[STOCK_COOLER]){
 const s={...DEFAULTS,...input},slots=pairing(s);
 if(!slots.ok)throw RangeError(slots.message);
 const kind=boosted(s.sys),cooler=coolers.find(c=>c.id===s.cooler),preset=E.presets.find(p=>p.id===s.engine);
 const has=(o,k)=>Object.hasOwn(o,k);
 if(!cooler||!preset||!has(HEADERS,s.header)||!has(PIPES,s.pipe)||!has(PIPE_SIZES,s.pipeSize)||!has(VALVES,s.valve)||!has(CONTROLS,s.control))throw RangeError('Unknown part');
 for(const [k,[lo,hi]] of Object.entries(LIMITS)){const top=Math.min(hi,k==='launchRpm'?preset.red:hi);
  if(s[k]!=null&&!(typeof s[k]==='number'&&s[k]>=lo&&s[k]<=top))throw RangeError(`${k} must be from ${lo} to ${top}`)}
 if(s.antiLag&&s.launchRpm==null)throw RangeError('Anti-lag needs a 2-step launch rpm');
 const notes=[],valve=valveControl(s);
 let target=s.target,leakFrom=null;
 if(s.valve!=='none'&&target>valve.leak){leakFrom=valve.leak;target=leakFrom+.5*(target-leakFrom);notes.push(`BOV spring leaking at ${+leakFrom.toFixed(1)} psi: ${s.target} psi requested, ${target.toFixed(1)} psi held. Add preload`)}
 const hw={pipeDrop:dropFn(cooler,s.pipeSize)},litres=preset.cyl*Math.PI/4*preset.bore**2*preset.stroke/1e6;
 const plenum={litres:0,extra:0};
 if(kind==='turbo'){
  const h=headerFor(LAYOUT[s.engine],s.header);
  if(s.header!=='stock')Object.assign(hw,{headerScale:h.loss,pulseLo:h.lo,pulseHi:h.hi});
  if(s.pipe!=='stock')hw.tailScale=PIPES[s.pipe].tail;
  plenum.litres=HEADER_VOLUME[s.header]*litres;plenum.extra=(HEADER_VOLUME[s.header]-HEADER_VOLUME.stock)*litres;
 }else{
  if(s.header!=='stock'||s.pipe!=='stock')notes.push('Turbo header and downpipe have no effect on a centrifugal kit');
  if(s.headerConfig!=null)notes.push('A centrifugal kit is belt driven and does not use turbo header slots');
  if(s.antiLag)notes.push('Anti-lag has no effect on a belt-driven centrifugal kit');
 }
 const scale=coreScale(cooler),sysId=slots.turbos.length===2&&!slots.set?pairRow(s.sys):s.sys;
 // Fuel system and rotating parts are held well above demand so only branch 06 hardware differs.
 const b=E.build({id:s.engine,sys:sysId,target,injector:1700,pump:600,hardware:'forged',hw,...(scale===1?{}:{ic:effectiveness(preset.ic,scale)})});
 const volume=(VOLUME[cooler.id]??VOLUME.stock)+(pipeLitres(PIPE_SIZES[s.pipeSize].inches)-pipeLitres(3));
 return {s,b,kind,cooler,notes,family:LAYOUT[s.engine],headerConfig:slots.headerConfig,turbos:slots.turbos,sysId,compressor:E.compressors[sysId],
  plenum,valve,leakFrom,coreScale:scale,effectiveness:b.c.ic,volume,manifoldVolume:MANIFOLD.volume*litres};
}

// ---------- header filling ----------
// Mass balance on the header volume beyond standard, with the wastegate shut: dP/dt = R*Te/V*(engine flow - turbine flow).
// Turbine flow and work per kg use R2's own relations, so the filled header gives back exactly R2's turbine energy.
// share is the turbine energy available now relative to that filled state.
function fillHeader(x,P,row,dt){
 const te=row.exTemp+273.15,m=row.exMass/1000,tail=row.tail*1000,V=x.plenum.extra/1000;
 const k=101325*Math.sqrt(te/1000)/x.compressor[5],full=Math.hypot(tail,k*m),out=p=>Math.sqrt(Math.max(0,p*p-tail*tail))/k;
 const work=p=>p>tail?out(p)*(1-(tail/p)**(.33/1.33)):0;
 for(let i=0,n=Math.ceil(dt/.001);i<n&&Math.abs(full-P)>1;i++)P=full+(P-full)*Math.exp(-dt/n*R*te/V*(m-out(P))/(full-P));
 return {P,share:work(full)>0?Math.min(1,work(P)/work(full)):1};
}
const scaled=(b,k)=>k===1?b:{...b,c:{...b.c,hw:{...b.c.hw,pulseLo:(b.c.hw.pulseLo??1)*k,pulseHi:(b.c.hw.pulseHi??1)*k}}};
// One R2 time step with header filling, core size and any ignition-cut heat share. With standard parts it is E.step.
// head carries the header pressure (Pa) and the previous row, whose exhaust gas fills the header.
function advance(x,state,head,rpm,dt,heat=1){
 let share=1;
 if(x.plenum.extra>0){const f=fillHeader(x,head.P,head.row||E.point(x.b,rpm,state,dt),dt);head.P=f.P;share=f.share}
 const {state:next,row}=E.step(scaled(x.b,share*heat),state,{rpm,dt});
 if(x.coreScale!==1){const heatIn=1.005*(row.mass/1000)*(row.tOut-row.iat);
  next.core=state.core+dt*(heatIn/x.coreScale-.85*(state.core-x.b.c.ambient))/12}
 head.row=row;head.share=share;
 return {state:next,row};
}
// Same rpm schedule as E.ramp, which is used directly when no transient part differs from standard.
function pull(x){
 const {b}=x,c=b.c;
 if(!(x.plenum.extra>0)&&x.coreScale===1)return E.ramp(b);
 let state=E.initialState(b);
 const duration=(c.red-1000)/c.rate,steps=Math.ceil(duration/.02),rows=[E.point(b,1000,{...state,stopped:true})],head={P:c.baro*1000,row:rows[0]};
 for(let i=1;i<=steps;i++){const t=advance(x,state,head,1000+(c.red-1000)*i/steps,duration/steps);state=t.state;rows.push(t.row)}
 return {...E.summary(rows),state,duration,wear:state.exposure};
}

// ---------- charge pipe ----------
const pipeOf=(x,q)=>{const p0=x.b.c.baro*1000;return Math.max(p0,p0+q.psi*PSI+q.coolerDrop*1000)};
const STEP=.01;
// The pipe follows the pressure the turbo can hold, delayed by the time engine flow needs to change its contents.
function fillPipe(x,P,row,T){
 const want=pipeOf(x,row),tau=Math.max(.002,P*(x.volume/1000)/(R*T*Math.max(.02,row.mass/1000)));
 return want+(P-want)*Math.exp(-STEP/tau);
}
// Full throttle at one engine speed until the pipe is back at level. turbo is when the turbo alone could hold it,
// header is when the header is back to 90% of its turbine energy.
function reapply(x,{P,state,head,rpm,level,T}){
 let recover=null,turbo=null,header=null,back=0;const rows=[];
 while(back<3){
  const {state:ns,row}=advance(x,state,head,rpm,STEP);state=ns;
  P=fillPipe(x,P,row,T);back+=STEP;rows.push({back,P,row});
  if(header===null&&head.share>=.9)header=back;
  if(turbo===null&&pipeOf(x,row)>=level)turbo=back;
  if(recover===null&&P>=level)recover=back;
  if(recover!==null&&back>=Math.max(.6,recover+.2))break;
 }
 const ms=v=>v===null?null:Math.round(v*1000);
 return {rows,recoverMs:ms(recover),turboMs:ms(turbo),headerFillMs:x.plenum.extra>0?ms(header):0};
}

// Full throttle, lift (or flat shift) for one shift, then full throttle again in the next gear.
function shift(x,{dt=.001,hold=.25,cut=.1}={}){
 const {b,kind,s}=x,c=b.c;
 const [,flowLimit,maxPsi,,Emax,turbineFlow,mapSpeed]=x.compressor;
 const p0=c.baro*1000,T0=c.ambient+273.15,maxHead=maxPsi*PSI/101325;
 const corr=Math.sqrt(T0/288.15)*101325/p0;
 const r1=Math.round(c.red*.9),r2=Math.round(c.red*.65);
 const a=E.point(b,r1),z=E.point(b,r2);
 const vol=x.volume/1000,T=a.iat+273.15,valve=VALVES[s.valve],ctl=x.valve,shut=Math.max(SHUT,ctl.thresholdPsi*PSI/p0);
 const rated=valve.cfm*.028316846592/60*(101325/(R*293.15));
 const flat=!!s.flat,duration=flat?cut:hold,start=pipeOf(x,a);
 let P=start,energy=a.energy,t=0,surge=0,early=0,bursts=0,surging=false,peak=P;
 const speed0=kind==='turbo'?Math.sqrt(a.energy/Emax):a.shaftRpm/(mapSpeed*1000);
 const trace=[],gauge=p=>(p-p0)/PSI;
 let next=0;
 const log=(speed,sg)=>{if(t+1e-9>=next){trace.push({t,psi:gauge(P),krpm:speed*mapSpeed,surge:sg});next+=.01}};
 let speed=speed0;
 log(speed,false);
 const n=Math.round(duration/dt);
 for(let i=0;i<n;i++){
  const h=(P-p0)/p0;
  speed=kind==='turbo'?Math.sqrt(energy/Emax):speed0*(1+(r2/r1-1)*i/n);
  let sg=false,work=0;
  // Shaft work per kg follows tip speed squared, matched to the steady point before the lift.
  const scale=speed0>0?(speed/speed0)**2:0,perKg=a.compressorW/(a.mass/1000)*scale;
  if(flat){
   // Throttle stays open, so the valve never sees vacuum. Cut ignition keeps part of the turbine energy.
   if(kind==='turbo'){work=a.compressorW;energy=Math.max(0,energy+dt*(CUT_HEAT*a.turbineW-work-.093*energy));P=p0+(start-p0)*Math.min(1,energy/a.energy)}
  }else{
   const full=speed*speed*maxHead;
   const ratio=h<full?speed*Math.cbrt(1-h/full):0;
   sg=h>.02&&E.surgeAt(maxHead,ratio)<h;
   // In surge the flow reverses through the compressor, dropping pipe pressure until it can pump again.
   const flow=sg?-.31*Math.sqrt(h/maxHead)*flowLimit/corr:ratio*flowLimit/corr;
   // With the throttle shut the shaft only has to pump the least flow the compressor can hold without surging.
   // Anything the valve passes beyond that is a short circuit: it empties the pipe and leaves at falling pressure, so it
   // is not charged to the shaft. Charging it at full-boost work per kg made an oversized valve brake the turbo.
   // Idealized: losses near choke are left out, and vented and recirculated air cost the same.
   const stable=STABLE*speed*flowLimit/corr;
   work=sg?SURGE_DRAG*a.compressorW*scale:perKg*Math.min(flow,stable);
   // The valve is open once its delay has passed and while the pipe is above its closing pressure or ECU threshold.
   const out=(i*dt>=ctl.lag&&h>shut?rated*Math.sqrt((P-p0)/(15*PSI)):0)+.02*a.mass/1000*(P-p0)/Math.max(1,start-p0);
   P=Math.max(p0,P+dt*R*T/vol*(flow-out));
   if(kind==='turbo')energy=Math.max(0,energy-dt*(work+.093*energy));
  }
  if(sg){surge+=dt;if(i*dt<ctl.lag)early+=dt;if(!surging)bursts++}
  surging=sg;peak=Math.max(peak,P);t+=dt;
  log(speed,sg);
 }
 const minSpeed=kind==='turbo'?Math.sqrt(energy/Emax):speed0*r2/r1;
 // Back on throttle in the next gear. The R2 solver advances the turbo; pipe volume adds its fill time.
 const goal=pipeOf(x,z),level=p0+.9*(goal-p0),trapped=P;
 // After a lift the manifold is under vacuum, so opening the throttle shares the pipe's charge between both volumes.
 // If that lands below ambient, the spinning compressor passes outside air until the pipe is back at ambient. That
 // takes less than one recovery step at these volumes, so it is treated as immediate.
 // A flat shift never shuts the throttle and keeps its pipe pressure.
 const mixed=flat?P:equilibrate(P,x.volume,MANIFOLD.kPa*1000,x.manifoldVolume);
 P=Math.max(p0,mixed);
 // The header empties during a lift. Under an ignition cut it stays charged with cooler gas.
 const cool=T0+CUT_HEAT*(z.exTemp+273.15-T0);
 const head={P:flat?Math.hypot(z.tail*1000,101325*z.exMass/1000*Math.sqrt(cool/1000)/(turbineFlow||1)):p0};
 const back=reapply(x,{P,state:{...E.initialState(b),shaft:kind==='turbo'?minSpeed:0},head,rpm:r2,level,T});
 for(const q of back.rows)trace.push({t:t+q.back,psi:gauge(q.P),krpm:(kind==='turbo'?q.row.shaft:speed0*r2/r1)*mapSpeed,surge:false});
 return {trace,surgeMs:Math.round(surge*1000),earlySurgeMs:Math.round(early*1000),bursts,peakPsi:gauge(peak),startPsi:gauge(start),goalPsi:gauge(goal),
   trappedPsi:gauge(trapped),mixedPsi:gauge(mixed),startKrpm:speed0*mapSpeed,minKrpm:minSpeed*mapSpeed,
   recoverMs:back.recoverMs,turboMs:back.turboMs,headerFillMs:back.headerFillMs,duration,r1,r2,launch:s.launchRpm==null?null:launch(x)};
}
// 2-step launch: wide open against an ignition cut at launchRpm, then the cut ends with the clutch still holding that
// engine speed. Compared with going to full throttle at the same speed from a turbo at rest.
function launch(x,{hold=1.5}={}){
 const {b,s}=x,rpm=s.launchRpm,p0=b.c.baro*1000;
 if(rpm==null)throw RangeError('Choose a launch rpm first');
 const steady=E.point(b,rpm),goal=pipeOf(x,steady),level=p0+.9*(goal-p0),T=steady.iat+273.15,mapSpeed=x.compressor[6];
 const gauge=p=>(p-p0)/PSI,krpm=row=>row.shaftRpm/1000,trace=[{t:0,psi:0,krpm:0}];
 const rest=()=>({P:p0,state:E.initialState(b),head:{P:p0}});
 let {P,state,head}=rest();
 for(let i=1,n=Math.round(hold/STEP);i<=n;i++){
  const {state:ns,row}=advance(x,state,head,rpm,STEP,s.antiLag?ANTI_LAG_HEAT:CUT_HEAT);state=ns;
  P=fillPipe(x,P,row,T);trace.push({t:i*STEP,psi:gauge(P),krpm:krpm(row)});
 }
 const preload=gauge(P),on=reapply(x,{P,state,head,rpm,level,T}),off=reapply(x,{...rest(),rpm,level,T});
 for(const q of on.rows)trace.push({t:hold+q.back,psi:gauge(q.P),krpm:krpm(q.row)});
 return {rpm,antiLag:!!s.antiLag,holdMs:Math.round(hold*1000),preloadPsi:preload,goalPsi:gauge(goal),recoverMs:on.recoverMs,withoutMs:off.recoverMs,mapSpeed,trace};
}
function coach(x,run,sh){
 const out=[...x.notes],s=x.s,v=x.valve;
 if(sh.surgeMs>=10){ // shorter is one brief reversal, not worth trading boost for
  const ms=`${sh.surgeMs} ms`;
  if(s.valve==='none')out.push(`Compressor surge on lift (${ms}): no blow-off valve`);
  else if(sh.earlySurgeMs>=sh.surgeMs/2)out.push(`BOV spring slow to open: surge on lift (${ms}), valve opens after ${Math.round(v.lag*1000)} ms. Reduce preload`);
  else if(v.thresholdPsi*PSI/(x.b.c.baro*1000)>SHUT)out.push(`BOV threshold holds ${+v.thresholdPsi.toFixed(1)} psi in the pipe: surge on lift (${ms}). Lower the ECU threshold`);
  else out.push(`BOV too small for this airflow: surge on lift (${ms})`);
 }
 if(sh.recoverMs===null)out.push('Boost did not recover within 3 s');
 else if(sh.turboMs!==null&&sh.recoverMs-sh.turboMs>=70)out.push(`Charge pipe volume delaying recovery: ${sh.recoverMs-sh.turboMs} ms to fill ${x.volume.toFixed(1)} L`);
 if(sh.headerFillMs>=30)out.push(`Header volume delaying spool: ${sh.headerFillMs} ms to refill after the lift`);
 if(x.kind==='turbo'&&s.pipe!=='ti'){
  const r=run.rows.reduce((a,q)=>q.tail>a.tail?q:a),psi=(r.tail-x.b.c.baro)*1000/PSI;
  if(psi>=5)out.push(`Downpipe raising turbine outlet pressure: ${psi.toFixed(1)} psi at ${Math.round(r.n)} rpm`);
 }
 if(run.events.includes('Turbine energy'))out.push('Turbine energy limits boost in part of the pull');
 if(run.events.includes('Flow envelope')||run.events.includes('Surge margin'))out.push('Compressor limits the pull: a bigger pipe or header cannot fix that');
 const l=sh.launch;
 if(l)out.push(l.goalPsi<1?`Launch at ${l.rpm} rpm is below the boost range: raise the 2-step rpm`:
  l.recoverMs===null?`Boost did not arrive within 3 s of the launch at ${l.rpm} rpm`:
  `2-step holds ${l.preloadPsi.toFixed(1)} psi at ${l.rpm} rpm: boost ${l.recoverMs} ms after release${l.withoutMs===null?', not within 3 s without it':`, ${l.withoutMs} ms without it`}`);
 return out;
}
return {E,H,HEADERS,headerFor,PIPES,VALVES,CONTROLS,VOLUME,STOCK_COOLER,LAYOUT,DEFAULTS,boosted,setup,pull,shift,coach,
 HEADER_CONFIGS,HEADER_VOLUME,PIPE_SIZES,LIMITS,SETS,pairing,dropFn,MANIFOLD,equilibrate,springLag,launch};
})();
if(typeof module!=='undefined')module.exports=BoostLab;
