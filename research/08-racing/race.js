// Branch 08-01. SI inside the chassis solver. All engine samples come from
// the same protected build used by the parts bench. No saved wear or rewards.
const RaceLab=(()=>{
'use strict';
const FT=.3048, LB=.45359237, MPH=.44704, NM=1.355818, G=9.80665;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const beams=[60,330,594,660,1000,1254,1320];
const prep={street:.86,strip:1.05,prepared:1.24};
function make(M,Sim){
 const fit=Sim(M.D);
 // Only catalog inputs cross the bench boundary, never serialized engine state.
 function validate(c){
  if(!c||typeof c.car!=='string'||!Object.hasOwn(M.CAR,c.car)||M.CAR[c.car].engine_layout==='Electric'||
     (c.engine!=null&&(typeof c.engine!=='string'||!Object.hasOwn(M.ENG,c.engine)||M.ENG[c.engine].layout==='Electric'))||
     !Array.isArray(c.parts)||c.parts.length>100||!['protected','override'].includes(c.mode)||
     (c.boost!=null&&(!Number.isFinite(c.boost)||c.boost<0||c.boost>60))||
     (c.nos!=null&&(!Number.isFinite(c.nos)||c.nos<0||c.nos>20000)))throw Error('Invalid combustion build');
  const slots=new Set();
  for(const id of c.parts){
   if(typeof id!=='string'||!Object.hasOwn(M.byId,id))throw Error('Unknown part');
   const p=M.byId[id],s=p.subcategory;
   const key=['single_turbo','multi_turbo','supercharger_kit'].includes(s)?'induction':s==='weight_reduction'?s+p.slot:s;
   if(slots.has(key))throw Error('Duplicate slot: '+key);
   slots.add(key);
  }
  const b=new fit.Build(c.car,c.parts,c.engine);
  if(b.incompatible.length)throw Error(b.incompatible.map(pair=>pair.join(' · ')).join(', '));
  return b;
 }
 const adjustableGears=new Set(['drivetrain_close_ratio_gear_set','drivetrain_drag_gear_set_wide_first',
  'drivetrain_pro_auto_transbrake','drivetrain_dual_clutch_upgrade']);
 const adjustableDiffs=new Set(['drivetrain_clutch_type_lsd','drivetrain_spool_drag_lock',
  'drivetrain_billet_9in_rear_end','drivetrain_billet_9in_drag_rear_end']);
 const channels={map:'fuel_table',lambda:'fuel_table',fuelMap:'fuel_table',timing:'spark_table',sparkMap:'spark_table',protect:'ecu_protection'};
 function resolveTune(c,opts,g,transType,count){
  const box=g.one('transmission')?.id,turbo=g.m==='turbo',has=k=>g.unlocks.has(k);
  const allowed={
   gearRatios:adjustableGears.has(box),finalDrive:!!g.one('final_drive')||adjustableDiffs.has(g.one('differential')?.id),
   transbrake:box==='drivetrain_pro_auto_transbrake'&&has('transbrake'),antiLag:turbo&&has('anti_lag'),
   boostMap:turbo&&has('boost_ramps'),tractionControl:has('traction_control'),flatShift:transType==='manual'&&has('flat_shift')
  };
  for(const [key,unlock] of Object.entries(channels))allowed[key]=has(unlock);
  for(const t of [c.tune,opts.tune])if(t!=null&&(typeof t!=='object'||Array.isArray(t)))throw TypeError('Invalid tune');
  const requested={...c.tune,...opts.tune},appliedTune={locked:[]},calibration={};
  // Ignore locked inputs before validation, including old settings from a different gearbox.
  for(const key of Object.keys(allowed)){
   if(!Object.hasOwn(requested,key))continue;
   if(!allowed[key]){appliedTune.locked.push(key);continue}
   let v=requested[key];
   if(Object.hasOwn(channels,key))calibration[key]=v;
   else if(key==='gearRatios'){
    if(!Array.isArray(v)||v.length!==count||Array.from(v).some((r,i)=>!Number.isFinite(r)||r<.45||r>5.5||(i&&r>=v[i-1])))
     throw RangeError('gearRatios must contain '+count+' strictly descending ratios in 0.45..5.50');
    v=v.slice();
   }else if(key==='boostMap'){
    if(!Array.isArray(v)||v.length!==4||Array.from(v).some(p=>!Number.isFinite(p)))throw RangeError('boostMap needs four finite percentages');
    v=v.map(p=>clamp(p,30,100));
   }else if(key==='finalDrive'){
    if(!Number.isFinite(v)||v<2.5||v>5.5)throw RangeError('finalDrive must be in 2.50..5.50');
   }else if(key==='tractionControl'){
    if(!Number.isFinite(v))throw RangeError('Invalid tractionControl');
    v=clamp(v,0,100);
   }else if(typeof v!=='boolean')throw TypeError('Invalid '+key);
   appliedTune[key]=v;
  }
  return {calibration,features:{appliedTune,canTuneGears:allowed.gearRatios,canTuneFinalDrive:allowed.finalDrive,
   canTransbrake:allowed.transbrake,canAntiLag:allowed.antiLag,canBoostByGear:allowed.boostMap,
   canTractionControl:allowed.tractionControl,canFlatShift:allowed.flatShift}};
 }
 // Keep the bench's fitted hardware, header and combo adjustments and accepted limits.
 // A calibration may need additional throttle protection, but never relaxes those limits.
 function calibrate(c,x,calibration,applied){
  if(!Object.keys(calibration).length)return x;
  // The engine reads trims and tables only on the manual map. Explicit presets win.
  if(!Object.hasOwn(calibration,'map')&&Object.keys(calibration).some(k=>k!=='protect'))calibration.map='manual';
  const {tune}=M.E.build(c.car,c.parts,c.engine||null,{...x.g.tune,...calibration});
  for(const k of Object.keys(calibration))applied[k]=tune[k];
  const g={...x.g,tune},rpm=x.rpm;
  function sample(load){
   const o=M.E.sweep(g,{rpm,load});
   const creepPsi=g.m==='turbo'?clamp((o.peakHp/x.gateHp-1)*8,0,10):0;
   const over=creepPsi?M.E.sweep({...g,tune:{...tune,boost:x.boost+creepPsi}},{rpm,load}):o;
   let w={use:0,k:null,n:0};
   for(const r of over.rows)for(const [k,l] of Object.entries(M.loads(c,g,r)))if(l.use>w.use)w={...l,k,n:r.n};
   return {load,o,w,creep:creepPsi,creepPsi,effectiveBoost:over.peakBoost};
  }
  let result=sample(x.load),action=c.mode==='override'?(result.w.use>1?'override':'none'):x.action,limit=x.limit;
  if(c.mode==='protected'&&result.w.use>1){
   action='throttle';limit=result.w;
   let hi=x.load;
   result=sample(0);
   while(hi-result.load>.5){
    const trial=sample((hi+result.load)/2);
    if(trial.w.use>1)hi=trial.load;
    else result=trial;
   }
  }
  const {hold,efficiency}=x,{o}=result;
  const rows=o.rows.map(r=>({...r,...M.delivery(r,hold,efficiency),crankHp:r.hp,crankTq:r.tq,...(r.tq>hold?{free:r.hp}:{})}));
  const hp=Math.max(...rows.map(r=>r.hp)),avg=M.usable(rows,1.4-g.buffs.gears);
  const engineTq=o.peakTq,tq=Math.min(engineTq,hold);
  const k=Object.keys(x.drive).find(key=>x.drive[key]===hold);
  return {...x,...result,g,action,limit,rows,hp,avg,score:(hp+avg)/2,crankHp:o.peakHp,wheelHp:hp*efficiency,tq,engineTq,
   slip:engineTq>hold+.5?{k,hold,over:engineTq/hold}:null};
 }
 function setup(c,opts={}){
  const b=validate(c),bench=M.solve(c),car=b.car,drive=car.drivetrain.split('-')[0],transType=b.transType();
  const [ratios,shiftTime]=b.gears();
  const {calibration,features}=resolveTune(c,opts,bench.g,transType,ratios.length),t=features.appliedTune;
  const x=calibrate(c,bench,calibration,t),g=x.g;
  const final=t.finalDrive??g.one('final_drive')?.stats.final_drive??3.73;
  // Contract the logarithmic gap between ratios while keeping first gear fixed.
  const gears=t.gearRatios??ratios.map(r=>ratios[0]*(r/ratios[0])**(1-g.buffs.gears));
  const sum=key=>g.parts.reduce((s,p)=>s+(p.stats[key]||0),0);
  const shift=Math.max(.04,(shiftTime+sum('shift_ms')/1000)*(t.flatShift ? .82 : 1));
  const mass=b.weight()*LB, radius=.33;
  // Additional rotational inertia only. Physical part weights are already in b.weight().
  const fly=g.one('flywheel')?.stats.rot_mass_lb||0;
  const crankI=Math.max(.04,.08+.022*g.e.lit-fly*LB*.12**2);
  const wheelMass=Math.max(0,.04*mass-(sum('rot_mass_lb')-fly)*LB*.7);
  const tire=g.one('tire'),grip=tire?.stats.grip_mult??[1,1,1.03,1.07,1.12][car.factory_tier||0];
  const roll=.015*(tire?.stats.rolling_resistance||1);
  const driven=drive==='AWD'?1:drive==='FWD' ? .5 : car.drivetrain.includes('-') ? .66 : .56;
  const launchBonus=sum('launch_pct')/100+(t.transbrake ? .04 : 0);
  const maxShift=x.rpm-50,minShift=Math.round(x.rpm*.65);
  const autoShift=clamp(x.o.peakHpRpm+500,minShift,maxShift);
  const minLaunch=Math.max(1200,g.e.start),maxLaunch=t.transbrake?minShift:Math.floor(minShift*.92);
  const autoLaunch=clamp(Math.round(x.rpm*.5)+(g.one('clutch')?.id==='drivetrain_high_stall_converter_auto'?600:0),minLaunch,maxLaunch);
  const hasNitrous=g.parts.some(p=>p.subcategory==='nitrous_system');
  const hasWheelieBars=g.parts.some(p=>p.id==='suspension_wheelie_bars');
  return {...features,x,car,drive,gears,final,shift,mass,radius,crankI,wheelMass,grip,roll,driven,launchBonus,
   minShift,maxShift,autoShift,minLaunch,maxLaunch,autoLaunch,hasNitrous,hasWheelieBars,transType,warnings:b.warnings};
 }
 // Per-pass engine views keep even suspended streams and simultaneous sessions isolated.
 // The overshoot view only supplies boost and load diagnostics, never drive torque.
 function powertrain({x,appliedTune:t},preStaged=false){
  const g=t.boostMap?{...x.g,tune:{...x.g.tune,boostMap:t.boostMap}}:x.g;
  const over=x.creepPsi>0?{...g,tune:{...g.tune,boost:x.boost+x.creepPsi}}:null;
  const state=M.E.initialState(g),overState=over?M.E.initialState(over):null;
  function spool(engine,s,amount){
   const max=engine.turbo?.stats.boost_psi_max??engine.e.boostMax;
   const target=.55*clamp(engine.tune.boost*engine.tune.boostMap[0]/100/max,0,1);
   s.energy+=Math.max(0,target-s.energy)*amount;
  }
  if(preStaged&&t.antiLag){
   spool(g,state,1);
   if(over)spool(over,overState,1);
  }
  function advance(engine,s,input,phase){
   if(phase==='twoStep'&&t.antiLag)spool(engine,s,1-Math.exp(-input.dt/.12));
   const next=M.E.step(engine,s,input);
   // A flat upshift cuts drive but retains more turbine momentum under open throttle.
   if(phase==='upshift'&&t.flatShift&&engine.m==='turbo')next.state.energy+=.75*(s.energy-next.state.energy);
   Object.assign(s,next.state);
   return next.row;
  }
  function step(input,phase){
   const row=advance(g,state,input,phase);
   const loadRow=over&&phase!=='burnout'?advance(over,overState,input,phase):row;
   return {row,loadRow};
  }
  return {step,state};
 }
 function controlTorque(torque,traction,radius,strength){
  if(!strength||torque*NM/radius<=traction)return torque;
  return torque+(.97*traction*radius/NM-torque)*strength/100;
 }
 function* stream(c,opts={}){
  const chassis=setup(c,opts);
  const {x,drive,gears,final,shift,mass,radius,crankI,wheelMass,grip,roll,driven,launchBonus}=chassis;
  const {surface='strip',launch=chassis.autoLaunch,shiftAt=chassis.autoShift,dt=.01}=opts;
  if(!Object.hasOwn(prep,surface)||!(dt===.01||dt===.005)||
     !Number.isFinite(launch)||launch<chassis.minLaunch||launch>chassis.maxLaunch||
     !Number.isFinite(shiftAt)||shiftAt<chassis.minShift||shiftAt>chassis.maxShift)throw Error('Check launch, shift and surface settings');
  const g=x.g, rows=[],rawTimes={},shifts=[];
  const engine=powertrain(chassis,true);
  let distance=0,v=0,gear=0,shiftEnd=0,shiftFrom=0,rollout=null;
  let gripTime=0,capTime=0,rawZero60=null,peakLoad=0,peakKey='',transfer=0;
  const wheelRpm=v=>v*60/(2*Math.PI*radius);
  for(let i=0;i*dt<40;i++){
   // Append a display sample exactly at the interpolated finish beam.
   const finished=rawTimes[1320]!=null;
   const time=finished?rawTimes[1320]:i*dt;
   let ratio=gears[gear]*final,locked=wheelRpm(v)*ratio;
   if(!finished&&time>=shiftEnd&&locked>=shiftAt&&gear+1<gears.length){
    shiftFrom=locked; shiftEnd=time+shift;
    ratio=gears[++gear]*final;locked=wheelRpm(v)*ratio;
    shifts.push({time,gear:gear+1,from:shiftFrom,to:locked});
   }
   const shifting=time<shiftEnd,limiter=locked>=x.rpm;
   const rpm=clamp(shifting?locked+(shiftFrom-locked)*(shiftEnd-time)/shift:
     Math.max(locked,gear===0?launch:g.e.start),g.e.start,x.rpm);
   const cut=shifting||limiter;
   const {row:r,loadRow}=engine.step({rpm,dt,gear:gear+1,load:cut?0:x.load,nitrous:!cut&&g.tune.nitrous_on},shifting?'upshift':'running');
   const delivered=M.delivery(r,x.hold,x.efficiency);
   // Launch holds the engine at the requested RPM until road speed catches up.
   const normal=mass*G*clamp(driven+(drive==='AWD'?0:drive==='FWD'?-transfer:transfer),0,1);
   const traction=normal*grip*prep[surface]*(1+launchBonus*Math.max(0,1-v/(60*MPH)));
   const wheelTq=cut?0:controlTorque(delivered.tq*ratio*x.efficiency,traction,radius,chassis.appliedTune.tractionControl);
   const wheelHp=wheelTq*wheelRpm(v)/5252;
   const available=wheelTq*NM/radius;
   const force=Math.min(traction,available),gripLimited=available>traction;
   const drag=.5*1.2*.65*v*v,rolling=roll*mass*G;
   const effective=mass+wheelMass+(cut||locked<rpm?0:crankI*(ratio/radius)**2);
   const acceleration=(force-drag-rolling)/effective;
   transfer+=(.18*acceleration/G-transfer)*(1-Math.exp(-dt/.12));

   for(const [key,load] of Object.entries(M.loads(c,g,loadRow))){
    if(load.use>peakLoad){peakLoad=load.use;peakKey=key}
   }
   const row={time,feet:distance/FT,mph:v/MPH,gear:gear+1,rpm,crankHp:r.hp,crankTq:r.tq,
    cappedTq:delivered.tq,wheelTq,wheelHp,wheelRpm:wheelRpm(v),psi:loadRow.psi,force,drag,rolling,acceleration,
    status:shifting?'Shifting':limiter?'Rev limit':gripLimited?'Grip limited':r.tq>x.hold?'Torque capped':locked<rpm?'Launching':'Hooked'};
   rows.push(row);
   yield row;
   if(finished)break;
   const nextV=Math.max(0,v+acceleration*dt),nextD=distance+(v+nextV)*dt/2;
   if(rollout===null&&distance<FT&&nextD>=FT)rollout=time+dt*(FT-distance)/(nextD-distance);
   for(const ft of beams)if(distance<ft*FT&&nextD>=ft*FT)rawTimes[ft]=time+dt*(ft*FT-distance)/(nextD-distance);
   if(rawZero60===null&&nextV>=60*MPH)rawZero60=time+dt*(60*MPH-v)/(nextV-v);
   const elapsed=rawTimes[1320]!=null?rawTimes[1320]-time:dt;
   if(gripLimited)gripTime+=elapsed;
   if(r.tq>x.hold)capTime+=elapsed;
   if(rawZero60>rawTimes[1320])rawZero60=null;
   v+=(nextV-v)*elapsed/dt;distance=Math.min(1320*FT,nextD);
  }
  // Strip clock starts after 1 ft of rollout; rawTimes keep elapsed time from first movement.
  const times={};
  if(rollout!=null)for(const ft of beams)if(rawTimes[ft]!=null)times[ft]=rawTimes[ft]-rollout;
  const zero60=rawZero60!=null&&rollout!=null&&rawZero60>=rollout?rawZero60-rollout:null;
  const trap=ft=>times[ft]?66*FT/(times[ft]-times[ft-66])/MPH:null;
  return {chassis,config:{...c,parts:[...c.parts]},surface,launch,shiftAt,rows,rollout,
   times,rawTimes,shifts,zero60,rawZero60,
   et:times[1320]??null,rawEt:rawTimes[1320]??null,trap:trap(1320),eighthTrap:trap(660),
   gripTime,capTime,peakLoad,peakKey};
 }
 function run(c,opts){
  const pass=stream(c,opts);
  let step=pass.next();
  while(!step.done)step=pass.next();
  return step.value;
 }
 // Interactive Pixel-Car-Racer-style drag session (08-02 / 08-03):
 // burnout tire heating, Christmas tree & reaction time, red-light fouls,
 // independent driven wheel spin/slip, manual shifting, 2-step launch and chassis pitch.
 function tireGripFactor(tempC){
  if(tempC<75)return .90+.14*clamp((tempC-30)/45,0,1);
  if(tempC<=105)return 1.04;
  return Math.max(.86,1.04-.18*clamp((tempC-105)/50,0,1));
 }
 function createSession(c,opts={}){
  const chassis=setup(c,opts),tune=chassis.appliedTune;
  const {x,drive,gears,final,shift,mass,radius,crankI,wheelMass,grip,roll,driven,launchBonus,hasNitrous,hasWheelieBars,transType}=chassis;
  const surface=opts.surface||'strip';
  const controlMode=opts.controlMode||'tap'; // 'tap' (Neutral->1st on green) or 'clutch' (hold clutch in 1st, dump on green)
  const treeMode=opts.treeMode||'sportsman'; // 'sportsman' (3x0.5s) or 'pro' (0.4s)
  const dtStep=opts.dt===.005?.005:.01;
  const twoStepRpm=clamp(opts.launch??chassis.autoLaunch,chassis.minLaunch,chassis.maxLaunch);
  if(!Object.hasOwn(prep,surface))throw Error('Invalid surface');
  if(!['tap','clutch'].includes(controlMode))throw Error('Invalid control mode');
  if(!['sportsman','pro'].includes(treeMode))throw Error('Invalid tree mode');
  const g=x.g, greenTime=treeMode==='pro'?.4:1.5;
  const engine=powertrain(chassis);
  let phase=opts.startPhase==='burnout'?'burnout':'staged';
  let gear=phase==='staged'&&controlMode==='clutch'?1:0; // 0 = Neutral, 1..gears.length = drive gears
  let rpm=g.e.start, wheelV=0, v=0, distance=0, time=0, treeTime=0;
  let shiftEnd=0, shiftFrom=0, shiftDir=0, limiterTimer=0;
  let rollout=null, rawZero60=null, reactionTime=null, foul=false, launchRpmActual=null, tireTempLaunch=null;
  let tireTemp=clamp(opts.tireTemp??30,20,160), smoke=0, transfer=0, wheelAngle=0;
  let pitchDeg=0, pitchVel=0, flaming=0, peakAccel=0, gripTime=0, capTime=0, peakLoad=0, peakKey='';
  let callout={text:'',tone:'mint',until:0};
  const rows=[], rawTimes={}, shifts=[], shiftGrades=[];
  const wheelRpmOf=speed=>speed*60/(2*Math.PI*radius);
  const setCallout=(text,tone='mint',dur=1.1)=>{callout={text,tone,until:time+dur}};
  let lastRow=null, result=null;

  function launchNow(fromTime){
   if(phase==='running'||phase==='finished')return;
   if(phase==='tree'){
    const rt=treeTime-greenTime;
    reactionTime=rt;
    if(rt<0){foul=true;setCallout('RED LIGHT FOUL!','hot',1.8)}
    else if(rt<=.06){setCallout('PERFECT TREE · '+rt.toFixed(3)+'s','mint',1.4)}
    else if(rt<=.18){setCallout('SHARP LAUNCH · '+rt.toFixed(3)+'s','mint',1.2)}
    else{setCallout('LAUNCH · '+rt.toFixed(3)+'s','amber',1.1)}
   }else{
    reactionTime=0;
   }
   launchRpmActual=rpm;
   tireTempLaunch=tireTemp;
   phase='running';
   time=0;
   flaming=.12;
  }

  function startBurnout(){
   if(phase==='running'||phase==='finished')return;
   phase='burnout';gear=1;v=0;distance=0;wheelV=0;treeTime=0;foul=false;reactionTime=null;
   setCallout('BURNOUT · HOLD GAS TO HEAT TIRES','amber',1.5);
  }
  function stage(){
   if(phase==='running'||phase==='finished')return;
   phase='staged';v=0;distance=0;wheelV=0;treeTime=0;foul=false;reactionTime=null;
   gear=controlMode==='clutch'?1:0;
   rpm=g.e.start;smoke=0;pitchDeg=0;pitchVel=0;
   setCallout(controlMode==='clutch'?'STAGED · HOLD CLUTCH + GAS':'STAGED · REV IN NEUTRAL, SHIFT+ ON GREEN','mint',1.6);
  }
  function startTree(){
   if(phase==='running'||phase==='finished')return;
   if(phase==='burnout')stage();
   gear=controlMode==='clutch'?1:0;
   phase='tree';treeTime=0;foul=false;reactionTime=null;
   setCallout(treeMode==='pro'?'PRO TREE · WATCH AMBERS':'SPORTSMAN TREE · WATCH AMBERS','amber',1.2);
  }
  function shiftUp(clutchDown=false){
   if(phase==='finished')return false;
   if(phase==='burnout'){stage();return true}
   if(phase==='staged'||phase==='tree'){
    if(gear===0){
     gear=1;
     if(phase==='tree')launchNow();
     else if(controlMode==='tap')setCallout('IN 1ST · PRESS STAGE TREE TO LAUNCH','amber',1.2);
     return true;
    }
    return false;
   }
   if(phase!=='running')return false;
   if(gear>=gears.length||time<shiftEnd)return false;
   const fromRpm=rpm, ratioBefore=gears[Math.max(0,gear-1)]*final;
   const manualGrind=controlMode==='clutch'&&transType==='manual'&&!clutchDown;
   const shiftDur=shift+(manualGrind?.09:0);
   // Grade shift timing against optimal powerband
   let grade='good';
   if(manualGrind){grade='grind';setCallout('NO CLUTCH · GRIND!','hot',1.0)}
   else if(fromRpm>=x.rpm-80){grade='late';setCallout('HIT LIMITER!','hot',1.0)}
   else if(Math.abs(fromRpm-chassis.autoShift)<=320){grade='perfect';setCallout('PERFECT SHIFT!','mint',1.0)}
   else if(fromRpm<chassis.autoShift-320){grade='early';setCallout('EARLY SHIFT','amber',.9)}
   else{grade='good';setCallout('GOOD SHIFT','mint',.8)}
   shiftFrom=fromRpm;
   gear++;
   shiftEnd=time+shiftDur;
   shiftDir=1;
   flaming=.14;
   const nextRatio=gears[gear-1]*final;
   const toRpm=clamp(fromRpm*(nextRatio/ratioBefore),g.e.start,x.rpm);
   shifts.push({time,gear,from:fromRpm,to:toRpm,grade});
   shiftGrades.push(grade);
   return true;
  }
  function shiftDown(clutchDown=false){
   if(phase==='finished')return false;
   if(phase==='staged'||phase==='tree'){
    if(gear>0){gear--;return true}
    return false;
   }
   if(phase!=='running'||gear<=1||time<shiftEnd)return false;
   shiftFrom=rpm;
   gear--;
   shiftEnd=time+shift*.85;
   shiftDir=-1;
   shifts.push({time,gear,from:shiftFrom,to:clamp(wheelRpmOf(wheelV)*gears[gear-1]*final,g.e.start,x.rpm),grade:'down'});
   return true;
  }

  function bulbs(){
   if(phase==='burnout')return {preStage:false,stage:false,amber1:false,amber2:false,amber3:false,green:false,red:false};
   if(phase==='staged')return {preStage:true,stage:true,amber1:false,amber2:false,amber3:false,green:false,red:false};
   const t=phase==='tree'?treeTime:greenTime+time;
   if(treeMode==='pro'){
    const amb=t>=0&&t<greenTime;
    return {preStage:true,stage:true,amber1:amb,amber2:amb,amber3:amb,green:!foul&&t>=greenTime,red:foul};
   }
   return {preStage:true,stage:true,amber1:t>=0&&t<.5,amber2:t>=.5&&t<1,amber3:t>=1&&t<1.5,green:!foul&&t>=1.5,red:foul};
  }

  function substep(dt,inp){
   const throttle=clamp(Number(inp.throttle)||0,0,1);
   const clutch=!!inp.clutch;
   const brake=!!inp.brake;
   const nosReq=hasNitrous&&!!inp.nitrous&&phase==='running'&&throttle>.85&&gear>=1&&time>=shiftEnd;
   flaming=Math.max(0,flaming-dt);

   if(phase==='finished')return;

   // Burnout box: car held at 0 ft by line lock, spinning driven tires builds tire temperature
   if(phase==='burnout'){
    const ratio=gears[0]*final;
    const targetRpm=g.e.start+throttle*(x.rpm-250-g.e.start);
    rpm=clamp(rpm+(targetRpm-rpm)*(1-Math.exp(-dt*(throttle>.1?7:4.5))),g.e.start,x.rpm);
    const spinV=throttle>.15?Math.max(0,(rpm/ratio)*(2*Math.PI*radius)/60):0;
    wheelV=wheelV+(spinV-wheelV)*(1-Math.exp(-dt*9));
    wheelAngle+=wheelV/radius*dt;
    if(wheelV>2){
     tireTemp=clamp(tireTemp+dt*(4.2+wheelV*.85),20,160);
     smoke=clamp(smoke+dt*2.4,0,1);
    }else{
     tireTemp=clamp(tireTemp-dt*1.2,25,160);
     smoke=Math.max(0,smoke-dt*2.2);
    }
    const {row:r}=engine.step({rpm,dt,gear:1,load:throttle*x.load,nitrous:false},'burnout');
    pitchDeg+=(.6*throttle-pitchDeg)*(1-Math.exp(-dt*10));
    lastRow={time:0,feet:0,mph:0,gear:1,rpm,crankHp:r.hp,crankTq:r.tq,cappedTq:r.tq,wheelTq:0,wheelHp:0,
     wheelRpm:wheelRpmOf(wheelV),psi:r.psi,force:0,drag:0,rolling:0,acceleration:0,status:'Burnout'};
    return;
   }

   // Staged / Christmas Tree countdown
   if(phase==='staged'||phase==='tree'){
    if(phase==='tree')treeTime+=dt;
    // In clutch mode, releasing clutch while in gear with gas (or past green) launches immediately!
    if(phase==='tree'&&controlMode==='clutch'&&gear>=1&&!clutch&&(throttle>.1||treeTime>=greenTime)){
     launchNow();
    }else if(phase==='tree'&&controlMode==='tap'&&gear>=1){
     launchNow();
    }
    if(phase!=='running'){
     // Free-rev on staging line (bounces crisply off 2-step launch RPM when holding throttle in tree/clutch/neutral)
     const useTwoStep=tune.transbrake||controlMode==='tap'||(controlMode==='clutch'&&clutch)||phase==='tree';
     const capRpm=useTwoStep?twoStepRpm:x.rpm-100;
     if(throttle>.05){
      const revRate=(2600+throttle*5800)/(1+crankI*2.5);
      rpm+=revRate*dt;
      if(rpm>=capRpm){
       limiterTimer+=dt;
       rpm=capRpm-(!tune.transbrake&&Math.sin(limiterTimer*48)>0?110:0);
       if(useTwoStep&&Math.sin(limiterTimer*48)>0.7)flaming=.06;
      }
     }else{
      rpm=Math.max(g.e.start,rpm-3800*dt);
      limiterTimer=0;
     }
     rpm=clamp(rpm,g.e.start,x.rpm);
     // Step engine so turbo spools slightly on 2-step!
     const loadCmd=throttle>.1?(useTwoStep&&rpm>=capRpm-150?x.load*.72:throttle*x.load*.45):0;
     const staging=useTwoStep&&rpm>=capRpm-150&&throttle>.1;
     if(tune.antiLag&&staging)flaming=.08;
     const st=engine.step({rpm,dt,gear:1,load:loadCmd,nitrous:false},staging?'twoStep':'staged');
     tireTemp=clamp(tireTemp-dt*.45,25,160);
     smoke=Math.max(0,smoke-dt*2.5);
     const r=st.row;
     lastRow={time:0,feet:0,mph:0,gear,rpm,crankHp:r.hp,crankTq:r.tq,cappedTq:0,wheelTq:0,wheelHp:0,
      wheelRpm:0,psi:r.psi,force:0,drag:0,rolling:0,acceleration:0,status:phase==='tree'?'Tree':'Staged'};
     return;
    }
   }

   // Live pass ('running')
   const finished=rawTimes[1320]!=null;
   const tNow=finished?rawTimes[1320]:time;
   const activeGear=Math.max(1,gear);
   const ratio=gears[activeGear-1]*final;
   const shifting=tNow<shiftEnd;
   const freeClutch=gear===0||(controlMode==='clutch'&&clutch);
   const roadLocked=wheelRpmOf(v)*ratio;
   const tireLocked=wheelRpmOf(Math.max(v,wheelV))*ratio;

   if(shifting){
    const targetTo=clamp(tireLocked,g.e.start,x.rpm);
    const frac=clamp((shiftEnd-tNow)/Math.max(.02,shift),0,1);
    rpm=clamp(targetTo+(shiftFrom-targetTo)*frac,g.e.start,x.rpm);
   }else if(freeClutch){
    if(throttle>.05)rpm=Math.min(x.rpm,rpm+(3200+throttle*5600)*dt);
    else rpm=Math.max(g.e.start,rpm-3800*dt);
   }else{
    // Engaged in gear: engine speed follows driven wheel speed (with launch slip floor in 1st at low road speed)
    const launchFloor=activeGear===1&&v<8&&throttle>.15?Math.max(g.e.start,rpm-(tune.transbrake?3000:2400)*dt):g.e.start;
    rpm=clamp(Math.max(tireLocked,launchFloor),g.e.start,x.rpm);
   }

   const hitLimiter=!shifting&&!freeClutch&&rpm>=x.rpm-5;
   if(hitLimiter){
    limiterTimer+=dt;
    if(Math.sin(limiterTimer*55)>0)flaming=.05;
   }else limiterTimer=0;
   const cut=shifting||freeClutch||hitLimiter||(throttle<.04);

   const engLoad=cut?0:throttle*x.load;
   const upshift=shifting&&shiftDir===1&&throttle>.85;
   const {row:r,loadRow}=engine.step({rpm,dt,gear:activeGear,load:engLoad,nitrous:nosReq&&!cut},upshift?'upshift':'running');
   const delivered=M.delivery(r,x.hold,x.efficiency);
   const normal=mass*G*clamp(driven+(drive==='AWD'?0:drive==='FWD'?-transfer:transfer),0,1);
   const tempMult=tireGripFactor(tireTemp);
   const peakTraction=normal*grip*prep[surface]*tempMult*(1+launchBonus*Math.max(0,1-v/(60*MPH)));

   // Separate wheel speed vs road speed -> real slip ratio & wheelspin traction drop
   const slipRatio=clamp((wheelV-v)/Math.max(v,3.2),0,2.5);
   const slipPenalty=slipRatio>.22?1-.16*clamp((slipRatio-.22)/.85,0,1):1;
   const traction=peakTraction*slipPenalty;
   const wheelTq=cut?0:controlTorque(delivered.tq*ratio*x.efficiency,traction,radius,tune.tractionControl);
   const wheelHp=wheelTq*wheelRpmOf(v)/5252;
   const available=wheelTq*NM/radius;
   const force=Math.min(traction,available);
   const gripLimited=available>traction+50;

   // Update independent wheel speed (spins up under excess force, hooks back down to ground speed when traction wins)
   if(cut){
    wheelV=v+(wheelV-v)*Math.exp(-dt*18);
   }else if(available>traction){
    const spinAccel=(available-traction)/Math.max(25,wheelMass+18);
    const maxWheelV=(x.rpm/ratio)*(2*Math.PI*radius)/60;
    wheelV=Math.min(maxWheelV,Math.max(v,wheelV+spinAccel*dt*.38));
   }else{
    wheelV=v+(wheelV-v)*Math.exp(-dt*22);
   }
   wheelAngle+=Math.max(v,wheelV)/radius*dt;

   // Tire heating from spin & cooling from speed
   const spinDelta=Math.max(0,wheelV-v);
   if(spinDelta>.8){
    tireTemp=clamp(tireTemp+dt*(1.8+spinDelta*.55),20,160);
    smoke=clamp(smoke+dt*3.2,0,1);
   }else{
    tireTemp=clamp(tireTemp-dt*(.35+v*.025),25,160);
    smoke=Math.max(0,smoke-dt*3.0);
   }

   const brakeForce=brake?mass*G*.95:0;
   const drag=.5*1.2*.65*v*v, rolling=roll*mass*G;
   const effective=mass+wheelMass+(cut||roadLocked<rpm?0:crankI*(ratio/radius)**2);
   const acceleration=(force-drag-rolling-brakeForce)/effective;
   transfer+=(.18*acceleration/G-transfer)*(1-Math.exp(-dt/.12));

   // Spring-damper chassis pitch (squat on launch, nose dip on shifts, wheelie bar cap)
   const pitchCap=hasWheelieBars?2.2:5.8;
   const driveBias=drive==='RWD'?1.15:drive==='AWD'?.85:.55;
   const targetPitch=clamp((acceleration/G)*2.5*driveBias-(shifting?.7:0),-1.8,pitchCap);
   const pitchAccel=(targetPitch-pitchDeg)*52-pitchVel*10.2;
   pitchVel+=pitchAccel*dt;
   pitchDeg=clamp(pitchDeg+pitchVel*dt,-2.2,pitchCap+.4);
   if(acceleration>peakAccel)peakAccel=acceleration;

   for(const [key,load] of Object.entries(M.loads(c,g,loadRow))){
    if(load.use>peakLoad){peakLoad=load.use;peakKey=key}
   }
   const status=shifting?'Shifting':hitLimiter?'Rev limit':spinDelta>1.8||gripLimited?'Wheelspin':r.tq>x.hold?'Torque capped':roadLocked<rpm-150?'Launching':'Hooked';
   const row={time:tNow,feet:distance/FT,mph:v/MPH,gear:activeGear,rpm,crankHp:r.hp,crankTq:r.tq,
    cappedTq:delivered.tq,wheelTq,wheelHp,wheelRpm:wheelRpmOf(v),psi:loadRow.psi,force,drag,rolling,acceleration,
    tireTemp,slipRatio,pitchDeg,status};
   rows.push(row);
   lastRow=row;

   if(finished){
    finishSession();
    return;
   }
   const nextV=Math.max(0,v+acceleration*dt), nextD=distance+(v+nextV)*dt/2;
   if(rollout===null&&distance<FT&&nextD>=FT)rollout=tNow+dt*(FT-distance)/(nextD-distance);
   for(const ft of beams)if(distance<ft*FT&&nextD>=ft*FT)rawTimes[ft]=tNow+dt*(ft*FT-distance)/(nextD-distance);
   if(rawZero60===null&&nextV>=60*MPH)rawZero60=tNow+dt*(60*MPH-v)/(nextV-v);
   const elapsed=rawTimes[1320]!=null?rawTimes[1320]-tNow:dt;
   if(gripLimited||spinDelta>1.2)gripTime+=elapsed;
   if(r.tq>x.hold)capTime+=elapsed;
   if(rawZero60>rawTimes[1320])rawZero60=null;
   v+=(nextV-v)*elapsed/dt;
   distance=Math.min(1320*FT,nextD);
   time+=dt;
   if(time>=40&&rawTimes[1320]==null)finishSession();
  }

  function finishSession(){
   if(phase==='finished')return;
   phase='finished';
   const times={};
   if(rollout!=null)for(const ft of beams)if(rawTimes[ft]!=null)times[ft]=rawTimes[ft]-rollout;
   const zero60=rawZero60!=null&&rollout!=null&&rawZero60>=rollout?rawZero60-rollout:null;
   const trap=ft=>times[ft]?66*FT/(times[ft]-times[ft-66])/MPH:null;
   result={chassis,config:{...c,parts:[...c.parts]},surface,launch:Math.round(launchRpmActual??twoStepRpm),shiftAt:chassis.autoShift,
    rows,rollout,times,rawTimes,shifts,zero60,rawZero60,
    et:times[1320]??null,rawEt:rawTimes[1320]??null,trap:trap(1320),eighthTrap:trap(660),
    gripTime,capTime,peakLoad,peakKey,peakAccel,
    interactive:true,controlMode,treeMode,reactionTime,foul,launchRpmActual,tireTempLaunch,shiftGrades};
  }

  function stepFrame(dt,inp={}){
   let rem=clamp(Number(dt)||0,0,.05);
   while(rem>1e-9&&phase!=='finished'){
    const h=Math.min(dtStep,rem);
    substep(h,inp);
    rem-=h;
   }
   return snapshot();
  }

  function snapshot(){
   const b=bulbs();
   const shiftLight=rpm>=x.rpm-80?'limiter':rpm>=chassis.autoShift-120?'shift':rpm>=chassis.autoShift-700?'warn':'off';
   const stripTime=rollout!=null?Math.max(0,time-rollout):0;
   const kitBottle=g.one('nitrous_system')?.stats.bottle_seconds||0;
   return {
    phase,bulbs:b,treeTime,greenTime,reactionTime,foul,controlMode,treeMode,
    gear,maxGear:gears.length,rpm,redline:x.rpm,autoShift:chassis.autoShift,twoStepRpm,
    mph:v/MPH,wheelSpeedMph:wheelV/MPH,feet:distance/FT,time,stripTime,
    tireTemp,tireGripFactor:tireGripFactor(tireTemp),smoke,pitchDeg,wheelAngle,
    flaming:flaming>0,shiftLight,hasNitrous,bottlePct:kitBottle?engine.state.bottle/kitBottle:0,
    callout:time<=callout.until?callout:null,
    row:lastRow,rows,finished:phase==='finished',result
   };
  }

  return {chassis,startBurnout,stage,startTree,shiftUp,shiftDown,step:stepFrame,snapshot};
 }
 return {run,stream,setup,validate,createSession,tireGripFactor};
}
return {make};
})();
if(typeof module!=='undefined')module.exports=RaceLab;
