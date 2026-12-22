/* CINDER 06 • boost hardware prototype. Research only. Gas, fuel, heat and turbo solving come
   from ../05-01/model.js. This file adds hardware choices and the gear-shift transient.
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
// tail: exhaust back pressure relative to standard. Size follows the turbine, so this is relative.
const PIPES={
 stock:{name:'Standard downpipe',tail:1},
 cat:{name:'Cat Delete',tail:.80},
 test:{name:'Test Pipe',tail:.68},
 race:{name:'Race Downpipe',tail:.52},
 ti:{name:'Custom Titanium Downpipe',tail:.42}};
const LAYOUT={lt1:'V8',lt4:'V8',jz:'I6',n54:'I6',b58:'I6',coyote:'V8',f20:'I4',ls7:'V8',ls:'V8',lsa:'V8',ej:'Flat-4',rb:'I6'};
// Charge pipe volume (L) comes bundled with the intercooler. Rated hp and drop come from the catalog.
const VOLUME={stock:6,intercooler_top_mount_intercooler:5,intercooler_front_mount_2_5in_core:7,intercooler_front_mount_3in_core:9,
 intercooler_front_mount_3_5in_core:11,intercooler_front_mount_4in_core:13,intercooler_front_mount_4_5in_race_core:15,
 intercooler_air_to_water_compact_core:5,intercooler_air_to_water_ice_box_race_kit:7};
const STOCK_COOLER={id:'stock',name:'Standard cooler and pipes',rated_hp:350,drop:1};
const VALVES={none:{name:'No valve',cfm:0},small:{name:'Small · 350 CFM',cfm:350},medium:{name:'Medium · 700 CFM',cfm:700},large:{name:'Large · 1300 CFM',cfm:1300}};
// lag: seconds to open on lift. leak: gauge psi where the spring starts to be pushed open under load.
const CONTROLS={soft:{name:'Soft spring',lag:.015,leak:14},medium:{name:'Medium spring',lag:.035,leak:24},stiff:{name:'Stiff spring',lag:.07,leak:45},electronic:{name:'Electronic (standalone ECU)',lag:0,leak:Infinity}};
const DEFAULTS={engine:'jz',sys:'six4',target:18,header:'stock',pipe:'stock',cooler:'stock',valve:'medium',control:'medium',flat:false};
const boosted=sys=>{const c=E.compressors[sys];return c[4]>0?'turbo':sys==='cent'?'cent':null};

// Air flow per rated crank hp (kg/s). Same .80 g/s per hp the shared engine uses for every rated_hp part
// (GS_PER_CFM lines in engine/cinder-engine.js). Was .00075 here.
const FLOW_PER_HP=.00080;
// Pressure lost beyond the standard cooler at this air flow (Pa), never below zero. Loss rises with flow squared.
// R2 treats the standard cooler as lossless: compressor outlet pressure equals manifold pressure. A cooler with less
// restriction than standard therefore has nothing left to give back. A negative drop would put the manifold above the
// compressor outlet, which is free boost and negative compressor work. It cannot be a smaller credit either: R2 passes
// only air flow, so any credit still goes below zero head when boost is near zero (spooling or past the flow limit).
// Cost: a cooler that beats the standard one ties with it in steady state. Rewarding it needs an absolute standard
// drop inside R2, with recalibration.
function dropFn(cooler){
 if(cooler.id==='stock')return undefined;
 const loss=(c,m)=>c.drop*(m/(FLOW_PER_HP*c.rated_hp))**2;
 return m=>PSI*Math.max(0,loss(cooler,m)-loss(STOCK_COOLER,m));
}
function setup(input,coolers=[STOCK_COOLER]){
 const s={...DEFAULTS,...input};
 const kind=boosted(s.sys);
 if(!kind)throw RangeError('This bench covers turbo and centrifugal systems');
 const cooler=coolers.find(c=>c.id===s.cooler);
 if(!cooler||!HEADERS[s.header]||!PIPES[s.pipe]||!VALVES[s.valve]||!CONTROLS[s.control])throw RangeError('Unknown part');
 const notes=[];
 let target=s.target;
 const leak=CONTROLS[s.control].leak;
 if(s.valve!=='none'&&target>leak){target=leak+.5*(target-leak);notes.push(`${CONTROLS[s.control].name} leaks above ${leak} psi under load`)}
 const hw={pipeDrop:dropFn(cooler)};
 if(kind==='turbo'){
  const h=headerFor(LAYOUT[s.engine],s.header);
  if(s.header!=='stock')Object.assign(hw,{headerScale:h.loss,pulseLo:h.lo,pulseHi:h.hi});
  if(s.pipe!=='stock')hw.tailScale=PIPES[s.pipe].tail;
 }else if(s.header!=='stock'||s.pipe!=='stock')notes.push('Turbo header and downpipe have no effect on a centrifugal kit');
 // Fuel system and rotating parts are held well above demand so only branch 06 hardware differs.
 const b=E.build({id:s.engine,sys:s.sys,target,injector:1700,pump:600,hardware:'forged',hw});
 return {s,b,kind,cooler,notes,family:LAYOUT[s.engine]};
}
const pull=x=>E.ramp(x.b);

// Full throttle, lift (or flat shift) for one shift, then full throttle again in the next gear.
function shift(x,{dt=.001,hold=.25,cut=.1}={}){
 const {b,kind,s}=x,c=b.c;
 const [,flowLimit,maxPsi,,Emax,,mapSpeed]=E.compressors[s.sys];
 const p0=c.baro*1000,T0=c.ambient+273.15,maxHead=maxPsi*PSI/101325;
 const corr=Math.sqrt(T0/288.15)*101325/p0,drop=dropFn(x.cooler);
 const r1=Math.round(c.red*.9),r2=Math.round(c.red*.65);
 const a=E.point(b,r1),z=E.point(b,r2);
 const pipeOf=q=>Math.max(p0,p0+q.psi*PSI+(drop?drop(q.mass/1000):0));
 const vol=VOLUME[x.cooler.id]/1000,T=a.iat+273.15,valve=VALVES[s.valve],ctl=CONTROLS[s.control];
 const rated=valve.cfm*.028316846592/60*(101325/(R*293.15));
 const flat=!!s.flat,duration=flat?cut:hold;
 let P=pipeOf(a),energy=a.energy,t=0,surge=0,bursts=0,surging=false,peak=P;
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
   if(kind==='turbo'){work=a.compressorW;energy=Math.max(0,energy+dt*(.35*a.turbineW-work-.093*energy));P=p0+(pipeOf(a)-p0)*Math.min(1,energy/a.energy)}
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
   const out=(i*dt>=ctl.lag&&h>.03?rated*Math.sqrt((P-p0)/(15*PSI)):0)+.02*a.mass/1000*(P-p0)/Math.max(1,pipeOf(a)-p0);
   P=Math.max(p0,P+dt*R*T/vol*(flow-out));
   if(kind==='turbo')energy=Math.max(0,energy-dt*(work+.093*energy));
  }
  if(sg){surge+=dt;if(!surging)bursts++}
  surging=sg;peak=Math.max(peak,P);t+=dt;
  log(speed,sg);
 }
 const minSpeed=kind==='turbo'?Math.sqrt(energy/Emax):speed0*r2/r1;
 // Back on throttle in the next gear. The R2 solver advances the turbo; pipe volume adds its fill time.
 const goal=pipeOf(z),level=p0+.9*(goal-p0);
 // After a lift the intake manifold is under vacuum, so reopening the throttle spends whatever charge is left in the
 // pipe. Every lift refills from ambient; otherwise a small valve is rewarded for leaving pressure behind.
 // A flat shift never shuts the throttle and keeps its pipe pressure. Assumes a manifold about as large as the pipe.
 if(!flat)P=p0;
 let state={...E.initialState(b),shaft:kind==='turbo'?minSpeed:0},recover=null,back=0;
 const step=.01;
 // The pipe holds its pressure only while the throttle stays open.
 while(back<3){
  const {state:ns,row}=E.step(b,state,{rpm:r2,dt:step});state=ns;
  const want=pipeOf(row),tau=Math.max(.002,P*vol/(R*T*Math.max(.02,row.mass/1000)));
  P=want+(P-want)*Math.exp(-step/tau);
  back+=step;t+=step;
  trace.push({t,psi:gauge(P),krpm:(kind==='turbo'?row.shaft:speed0*r2/r1)*mapSpeed,surge:false});
  if(recover===null&&P>=level)recover=back;
  if(recover!==null&&back>=Math.max(.6,recover+.2))break;
 }
 return {trace,surgeMs:Math.round(surge*1000),bursts,peakPsi:gauge(peak),startPsi:gauge(pipeOf(a)),goalPsi:gauge(goal),
   startKrpm:speed0*mapSpeed,minKrpm:minSpeed*mapSpeed,recoverMs:recover===null?null:Math.round(recover*1000),duration,r1,r2};
}
function coach(x,run,sh){
 const out=[...x.notes];
 if(sh.surgeMs>0)out.push(x.s.valve==='none'?`Compressor surge on lift (${sh.surgeMs} ms): no blow-off valve`:`Surge on lift (${sh.surgeMs} ms): valve too small or spring too stiff`);
 if(sh.recoverMs===null)out.push('Boost did not recover within 3 s');
 if(run.events.includes('Turbine energy'))out.push('Turbine energy limits boost in part of the pull');
 if(run.events.includes('Flow envelope')||run.events.includes('Surge margin'))out.push('Compressor limits the pull: a bigger pipe or header cannot fix that');
 return out;
}
return {E,H,HEADERS,headerFor,PIPES,VALVES,CONTROLS,VOLUME,STOCK_COOLER,LAYOUT,DEFAULTS,boosted,setup,pull,shift,coach};
})();
if(typeof module!=='undefined')module.exports=BoostLab;
