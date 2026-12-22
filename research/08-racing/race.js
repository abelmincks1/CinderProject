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
 function setup(c){
  const b=validate(c),x=M.solve(c),g=x.g,car=b.car,drive=car.drivetrain.split('-')[0];
  const [ratios,shiftTime]=b.gears(),final=g.one('final_drive')?.stats.final_drive??3.73;
  // Contract the logarithmic gap between ratios while keeping first gear fixed.
  const gears=ratios.map(r=>ratios[0]*(r/ratios[0])**(1-g.buffs.gears));
  const sum=key=>g.parts.reduce((s,p)=>s+(p.stats[key]||0),0);
  const shift=Math.max(.04,shiftTime+sum('shift_ms')/1000);
  const mass=b.weight()*LB, radius=.33;
  // Additional rotational inertia only. Physical part weights are already in b.weight().
  const fly=g.one('flywheel')?.stats.rot_mass_lb||0;
  const crankI=Math.max(.04,.08+.022*g.e.lit-fly*LB*.12**2);
  const wheelMass=Math.max(0,.04*mass-(sum('rot_mass_lb')-fly)*LB*.7);
  const tire=g.one('tire'),grip=tire?.stats.grip_mult??[1,1,1.03,1.07,1.12][car.factory_tier||0];
  const roll=.015*(tire?.stats.rolling_resistance||1);
  const driven=drive==='AWD'?1:drive==='FWD' ? .5 : car.drivetrain.includes('-') ? .66 : .56;
  const launchBonus=sum('launch_pct')/100;
  const maxShift=x.rpm-50,minShift=Math.round(x.rpm*.65);
  const autoShift=clamp(x.o.peakHpRpm+500,minShift,maxShift);
  const minLaunch=Math.max(1200,g.e.start),maxLaunch=Math.floor(minShift*.92);
  const autoLaunch=clamp(Math.round(x.rpm*.5)+(g.one('clutch')?.id==='drivetrain_high_stall_converter_auto'?600:0),minLaunch,maxLaunch);
  return {x,car,drive,gears,final,shift,mass,radius,crankI,wheelMass,grip,roll,driven,launchBonus,
   minShift,maxShift,autoShift,minLaunch,maxLaunch,autoLaunch,warnings:b.warnings};
 }
 function* stream(c,opts={}){
  const chassis=setup(c);
  const {x,drive,gears,final,shift,mass,radius,crankI,wheelMass,grip,roll,driven,launchBonus}=chassis;
  const {surface='strip',launch=chassis.autoLaunch,shiftAt=chassis.autoShift,dt=.01}=opts;
  if(!Object.hasOwn(prep,surface)||!(dt===.01||dt===.005)||
     !Number.isFinite(launch)||launch<chassis.minLaunch||launch>chassis.maxLaunch||
     !Number.isFinite(shiftAt)||shiftAt<chassis.minShift||shiftAt>chassis.maxShift)throw Error('Check launch, shift and surface settings');
  const g=x.g, rows=[],rawTimes={},shifts=[];
  let state=M.E.initialState(g),overState=x.creepPsi>0?M.E.initialState(g):null,distance=0,v=0,gear=0,shiftEnd=0,shiftFrom=0,rollout=null;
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
   const step=M.E.step(g,state,{rpm,dt,gear:gear+1,load:cut?0:x.load,nitrous:!cut&&g.tune.nitrous_on});
   state=step.state;
   const r=step.row,delivered=M.delivery(r,x.hold,x.efficiency);
   // Wastegate overshoot never adds power or ET: power stays at target boost while actual manifold
   // boost and mechanical loads are evaluated at the creeping boost state.
   let overRow=null;
   if(overState){
    g.tune.boost=x.boost+x.creepPsi;
    try{
     const over=M.E.step(g,overState,{rpm,dt,gear:gear+1,load:cut?0:x.load,nitrous:!cut&&g.tune.nitrous_on});
     overState=over.state;overRow=over.row;
    }finally{g.tune.boost=x.boost}
   }
   const loadRow=overRow||r;
   // Launch holds the engine at the requested RPM until road speed catches up.
   const wheelTq=cut?0:delivered.tq*ratio*x.efficiency;
   const wheelHp=wheelTq*wheelRpm(v)/5252;
   const available=wheelTq*NM/radius;
   const normal=mass*G*clamp(driven+(drive==='AWD'?0:drive==='FWD'?-transfer:transfer),0,1);
   const traction=normal*grip*prep[surface]*(1+launchBonus*Math.max(0,1-v/(60*MPH)));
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
 return {run,stream,setup,validate};
}
return {make};
})();
if(typeof module!=='undefined')module.exports=RaceLab;
