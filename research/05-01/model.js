/* CINDER 05-01 • isolated research model R2. SI internally. No production dependencies.
   Four-stroke SI engines only. All maps, dimensions and example parts are review assumptions.
   The integrator never sees the archived power, torque, peak RPM or vehicle rating. */
const EngineLab=(()=>{
'use strict';
const PI=Math.PI,rad=PI/180,R=287.05,psi=6894.757293,hpW=745.699872,lbft=1.355817948;
const cap=(x,l,h)=>Math.max(l,Math.min(x,h)),sq=x=>x*x,relax=(x,y,dt,t)=>y+(x-y)*Math.exp(-dt/t);
const fuels={gas:[14.7,43e6,745,93],e50:[11.77,34.67e6,767,99],e85:[9.81,29.11e6,782.4,105]};
const compressors={
 na:['Naturally aspirated',0,0,1,0],small:['Compact twins',.28,24,.70,.20],oe:['Compact single',.36,28,.71,.22],
 mid:['Street single',.56,32,.74,.32],large:['Large single',.82,38,.76,.49],race:['Race twins',1.19,44,.75,.56],
 pd:['Roots blower',.60,25,.63,0],cent:['Centrifugal',.84,35,.76,0]
};
// id, label, cylinders, bore, stroke, CR, redline, intake valves/cyl, diameter, lift, seat duration, IVC, runner length,
// runner ID, compressor, request psi, injectors cc/min, pump L/h, pressure rating bar, piston speed rating, rotor L/rev, drive ratio
const entries=[
 ['lt1','LT1 · Camaro SS',8,103.25,92,11.5,6600,1,54,13.5,263,53,370,44,'na',12,480,255,17,22,2.3,2.25],
 ['lt4','LT4 · CTS-V',8,103.25,92,10,6500,1,54,14,270,58,335,46,'pd',10,690,340,23,23,1.74,2.88],
 ['jz','2JZ-GTE · Supra A80',6,86,86,8.5,6800,2,33.5,8.5,236,43,355,37,'small',11,550,230,22,23,1.3,2.1],
 ['n54','N54 · BMW 335i',6,84,89.6,10.2,7000,2,32,9.7,248,46,350,36,'small',9,500,230,21,23,1.3,2.1],
 ['b58','B58 · Supra A90',6,82,94.6,11,7000,2,32,10,250,48,340,36,'oe',16,620,260,26,24,1.3,2.1],
 ['coyote','Coyote · Mustang GT',8,93,92.7,12,7500,2,37,13,276,58,300,41,'na',12,475,255,18,25,2.3,1.9],
 ['f20','F20C · S2000',4,87,84,11,9000,2,36,12,284,64,216,38,'na',14,410,190,17,26,1,1.9],
 ['ls7','LS7 · Corvette Z06',8,104.8,101.6,11,7000,1,56,15,273,59,365,47,'na',12,535,270,17,25,2.65,2.1],
 ['ls','5.3 LS · Workshop',8,96,92,9.5,6400,1,48,11.5,254,49,412,40,'na',12,370,215,16,21,1.9,2.3],
 ['lsa','LSA · Workshop',8,103.25,92,9.1,6500,1,55,12.3,266,55,360,45,'pd',10,620,320,22,23,1.9,2.68]
];
const fields='id name cyl bore stroke cr red valves diameter lift duration close length port sys target injector pump rating speed rotor ratio'.split(' ');
// Cam card offsets from the host head. Durations and phasing in crank degrees, lift in mm.
// name, intake/exhaust duration delta, lift deltas, lobe separation angle, ground advance, kit speed margin, catalog ID
const profiles={
 base:['Standard',0,0,0,0,null,0,0,null],
 truck:['Truck',6,8,.8,.8,114,5,200,'internals_truck_cam'],
 street:['Street · Stage 1',12,14,1.1,1.1,114,3,0,'internals_stage_1_cam'],
 sport:['Sport · Stage 2',24,26,1.95,1.8,112,2,300,'internals_stage_2_cam'],
 race:['Race · Stage 3',36,38,2.65,2.35,110,1,500,'internals_stage_3_cam'],
 boost:['Boost · Low overlap',19,24,1.75,1.9,120,4,300,'internals_turbo_specific_cam_low_overlap'],
 na:['NA · High lift',32,30,2.85,2.5,109,2,600,'internals_na_cam'],
 nitrous:['Nitrous · Split duration',26,40,2.2,2.6,116,2,400,'internals_nitrous_cam'],
 roller:['Solid roller',50,52,3.65,3.3,110,0,1200,'internals_solid_roller_race_cam']
};
const lobeLift=(l,a)=>a<=l.open||a>=l.shut?0:l.lift*sq(Math.sin(PI*(a-l.open)/l.duration));
function lobe(center,duration,lift,diameter,c){
 // Angle zero is overlap TDC. Intake moves positive and exhaust center is negative.
 const d=diameter*.001,open=center-duration/2,shut=center+duration/2;
 const event={center,duration,lift,open,shut,diameter};
 const throat=PI*sq(.86*d)/4*c.head/100,cd=c.valves===1?.66:.73;
 const areaAt=a=>Math.min(PI*d*.001*lobeLift(event,a),throat)*c.valves*cd;
 let sum=0;
 for(let i=0;i<96;i++)sum+=areaAt(open+duration*(i+.5)/96);
 const check=duration*(1-2/PI*Math.asin(Math.sqrt(1.27/lift)));
 return {...event,check,areaAt,mean:sum/96,effective:sum/96*c.cyl*duration/720};
}
function camCard(c){
 const [name,di,de,li,le,lsa,ground,margin,id]=profiles[c.cam];
 const stockCenter=180+c.close-c.duration/2;
 const separation=lsa??(stockCenter+(c.valves===1?118:116))/2;
 const center=(lsa===null?stockCenter:separation-ground)-c.advance;
 const intake=lobe(center,c.duration+di,c.lift+li,c.diameter,c);
 const exhaust=lobe(center-2*separation,c.duration+8+de,c.lift*.96+le,c.diameter*(c.valves===1?.78:.86),c);
 const overlap=Math.max(0,exhaust.shut-intake.open);
 let overlapArea=0;
 for(let i=0;i<64;i++){
   const a=intake.open+(i+.5)*overlap/64;
   const u=intake.areaAt(a),v=exhaust.areaAt(a);
   overlapArea+=(u*v/Math.max(1e-12,Math.hypot(u,v)))*overlap/64;
 }
 return {name,id,intake,exhaust,separation,overlap,overlapArea,margin,
  ivo:-intake.open,ivc:intake.shut-180,evo:-180-exhaust.open,evc:exhaust.shut};
}
const presets=entries.map(a=>({...Object.fromEntries(fields.map((k,i)=>[k,a[i]])),fuel:'gas',cam:'base',ambient:20,baro:101.325,ic:75,lambda:a[14]==='na'?.88:.83,phase:9,hardware:'standard',head:100,exhaust:100,rate:1050,wall:20,advance:0,load:100,protection:true}));
const standards={rho:101325/(R*293.15),ft3:.028316846592};
function config(x){
 const y=presets.find(e=>e.id===x.id); if(!y)throw Error('Unknown profile');
 let c={...y,...x};for(const k in y)if(typeof y[k]==='number'&&!Number.isFinite(c[k]))throw Error('Non-finite '+k);
 if(!Object.hasOwn(compressors,c.sys)||!Object.hasOwn(fuels,c.fuel)||!Object.hasOwn(profiles,c.cam))throw Error('Unknown configuration');
 return c;
}
function geom(c){
 const b=c.bore*.001,s=c.stroke*.001,N=c.cyl,A=PI*b*b/4,V=A*s*N,rc=1/(c.cr-1),L=3.36;
 const vol=deg=>{const a=deg*rad;return rc+.5*(1-Math.cos(a)+L-Math.sqrt(L*L-sq(Math.sin(a))))};
 const cam=camCard(c),{intake,exhaust}=cam;
 const runner=PI*sq(c.port*.001)/4;
 const endExpansion=vol(180-cam.evo+.095*exhaust.duration);
 return {s,N,A,V,rc,vol,cam,duration:intake.duration,lift:intake.lift,close:cam.ivc,valve:intake.mean,runner,
    endExpansion,geometricDCR:vol(intake.shut)/rc};
}
// Pa, K, kg/s. Both paths use the same time-averaged valve areas and current gas density.
function breathe(b,n,m,pc,t,pe,te,exMass,loadP){
 const {c,g}=b,{V,N,runner,cam,close,vol,rc}=g;
 const flow=V*n/120,rho=pc/(R*t),a=Math.sqrt(1.4*R*t);
 const {intake,exhaust}=cam;
 const port=runner*N*intake.duration/720,U=flow/port;
 // Closing ramp below 1.27 mm at the valve carries little flow. One acoustic
 // transit gives the moving column additional time to fill after BDC.
 const closingRamp=(intake.duration-intake.check)/2;
 const delay=closingRamp+6*n*c.length*.001/a;
 const trapped=vol(180+Math.max(0,close-delay))-rc;
 const resonantRPM=120*a/(4*c.length*.001*6),detune=(n/resonantRPM-1)/.27;
 const dynamic=.5*rho*sq(flow/(runner*N)*4);
 const ram=cap(dynamic*1.6*(1-detune)/(1+sq(detune)),-.20*pc,.22*pc);
 const velocity=m/(rho*intake.effective);
 const drop=.5*rho*(sq(velocity)*(1+sq(velocity/a))+.35*sq(m/(rho*port)));
 const pIn=Math.max(.10*pc,pc*loadP-drop+ram);
 // Exhaust valve loss is a separate pumping path, upstream of the turbine.
 const exDrop=.5*sq(exMass/exhaust.effective)*R*te/pe;
 const pEx=pe+exDrop;
 const carry=rc*Math.max(0,pEx/pIn-1)*t/te;
 // Estimate reversion by integrating two valve curtains in series. Pressure sign selects the donor.
 const back=pe>pc*loadP,donor=back?pe:pc*loadP,rhod=donor/(R*(back?te:t));
 const flux=Math.min(Math.sqrt(2*rhod*Math.abs(pe-pc*loadP)),.68*Math.sqrt(rhod*donor));
 const exchange=cam.overlapArea*flux/(6*n)/(V/N*pIn/(R*t));
 const residual=back?carry+exchange:Math.max(0,carry-exchange);
 const crit=intake.effective*pc*Math.sqrt(1.4/(R*t))*(2/2.4)**3;
 const next=Math.min(crit,flow*pIn/(R*t)*Math.max(.10,trapped-residual));
 return {next,crit,pIn,pEx,ram,drop,exDrop,trapped,residual,exchange:back?exchange:-exchange};
}
function build(x){const c=config(x);return {c,g:geom(c)}}
function initialState(b){return {coolant:88,oil:92,core:b.c.ambient,shaft:0,time:0,exposure:0}}
function point(b,n,state=null,dt=0){
 const {c,g}=b,{V,A,N,s,rc,vol,duration,lift,close,runner,valve}=g;
 if(!(n>=800&&n<=c.red&&dt>=0&&dt<=1))throw RangeError('RPM or step out of range');
 const T0=c.ambient+273.15,p0=c.baro*1000,rho0=p0/(R*T0),flow=V*n/120,vp=s*n/30,f=n/120;
 const [stoich,lhv,rhoFuel,oct]=fuels[c.fuel], [,maxFlow,maxPsi,eff0,lag]=compressors[c.sys];
 const turbo=lag>0,pd=c.sys==='pd',cent=c.sys==='cent',forced=pd||cent||turbo,th=c.load/100;
 const x=state||initialState(b),core=x.core+273.15,loadP=.32+.68*th;
 const unboosted=flow*rho0*loadP,ratioCorr=Math.sqrt(T0/288.15)*101325/p0;
 // Exhaust flow threshold and first-order machinery response, pending measured compressor maps.
 const spoolX=turbo?cap((unboosted*ratioCorr/maxFlow-.066)/.233,0,1):0;
 const spool=spoolX**2*(3-2*spoolX),shaft=turbo?(dt?relax(x.shaft,spool,dt,lag):spool):0;
 const req=turbo?shaft*c.target:cent?c.target*sq(n/6500*c.ratio/2.1):0;
 const massBlower=c.rotor*.001*c.ratio*n/60*rho0*(.92-.19*Math.exp(-n/2100))*th;
 let breath;
 let m=unboosted,pc=p0,t=T0,pIn=p0,pe=p0,eta=1,tOut=T0,compressorW=0,ve=1,crit=0,
  ramp=0,massNext=0,ratio=0,runLoss=0;
 // Coupled compressor, valve and exhaust calculation. Bisection on air mass.
 let lo=0,hi=flow*rho0*6;
 for(let i=0;i<26;i++){
   m=(lo+hi)/2;
   ratio=forced?m*ratioCorr/maxFlow:0;
   const head=maxPsi*psi*Math.max(0,1-ratio**3);
   const pressure=pd?cap((massBlower-m)*p0/(.10*unboosted),0,head):Math.min(head,req*psi*th);
   pc=p0+pressure;
   eta=forced?cap(eff0-.26*sq(ratio-.66)-.05*sq(pressure/(psi*maxPsi)-.6),.45,.82):1;
   tOut=T0*(1+((pc/p0)**(2/7)-1)/eta);
   t=forced?tOut+(core-tOut)*c.ic/100:T0+.06*(x.coolant-c.ambient);
   compressorW=m*1005*(tOut-T0);
   const exhaustArea=N*runner*.32*c.exhaust/100;
   const tail=p0+.5*sq(m*1.07/exhaustArea)/(p0/(R*1000));
   const extraction=turbo?cap(compressorW/(Math.max(m,1e-9)*1.07*1150*1000*.68*.96),0,.55):0;
   pe=tail*(1-extraction)**(-1.33/.33)+(turbo?p0*.33*ratio**2:0);
   breath=breathe(b,n,m,pc,t,pe,1000,m*1.07,loadP);
   ({pIn,ram:ramp,drop:runLoss,crit,next:massNext}=breath);
   if(m>massNext)hi=m;else lo=m;
 }
 ve=m/(flow*pc/(R*t));
 const boost=(pc-p0)/psi;
 const inj=c.injector*1e-6*N*rhoFuel/60, pump=c.pump*.001*rhoFuel/3600*cap(1-.008*boost,.50,1);
 const need=m/(stoich*c.lambda),fuel=Math.min(need,.90*inj,pump);
 const lambda=m/(stoich*fuel),fuelUse=Math.max(need/(.90*inj),need/pump);
 const mixture=cap(1-1.6*sq(lambda-.88)-.8*Math.max(0,lambda-1.12),0,1);
 // End-gas screening proxy. It is a game signal, not safe calibration advice.
 const ecr=vol(180+close)/rc;
 const tend=t*ecr**.31,pend=pIn/1e5*ecr**1.31;
 const index=(pend/30)**1.25*Math.exp(4800*(1/675-1/tend))*Math.sqrt(4000/n)*Math.exp(-.065*(oct-93)+1.9*(lambda-.88));
 const risk=cap(Math.log(Math.max(1e-10,index))*7+9-c.phase,0,28);
 const retard=c.protection?risk:0, ca50=c.phase+retard;
 // Integrated expansion of 40 heat packets, centered on the 50% burn angle.
 const width=34+.002*n+18*Math.abs(lambda-.88);
 let cycle=0;
 for(let j=0;j<40;j++){
   const xj=(j+.5)/40,theta=ca50+width*(Math.acos(1-2*xj)/PI-.5);
   cycle+=Math.max(0,1-(vol(theta)/g.endExpansion)**.32)/40;
 }
 const thermal=(1-c.wall/100)*.98, chemical=fuel*lhv,usable=Math.min(fuel,m/stoich)*lhv;
 const gross=usable*thermal*mixture*cycle;
 const frictionP=(.42+.024*vp+.0016*vp*vp)*1e5;
 const friction=frictionP*flow,pumping=(breath.pEx-pIn+ramp)*flow;
 const belt=(pd||cent)?compressorW/.94:0;
 const brake=gross-friction-pumping-belt;
 const work=brake/f,torque=work/(4*PI);
 const hp=brake/hpW,tq=torque/lbft,bar=work/V/1e5;
 const limit=c.hardware==='forged'?1.65:1;
 const pressureUse=Math.max(0,bar)/(c.rating*limit),speedUse=vp/(c.speed*(limit>1?1.15:1));
 const use=Math.max(pressureUse,speedUse),over=Math.max(0,use-1);
 const guard=[];
 if(pressureUse>1)guard.push('Cylinder load');
 if(speedUse>1)guard.push('Piston speed');
 if(need>inj*.90)guard.push('Injector limit');
 if(need>pump)guard.push('Pump limit');
 if(retard>.1)guard.push('Timing retard');
 if(!c.protection&&risk>.1)guard.push('Knock risk');
 if(turbo||cent){if(boost+.1<req*th)guard.push('Compressor flow')}
 if(pd&&massBlower-m>.10*unboosted*boost*psi/p0+.0001)guard.push('Bypass open');
 if(m>=crit*.999)guard.push('Valve choke');
 if(Math.abs(massNext-m)>.00001)guard.push('Solver residual');
 if(hp<0)guard.push('Net drag');
 return {n,hp,tq,psi:boost,iat:t-273.15,mass:m*1000,cfm:m/standards.rho*60/standards.ft3,ve,lambda,
  fuel:fuel*1000,demand:need*1000,injDuty:fuel/inj,pumpDuty:fuel/pump,fuelUse,
  retard,risk,ca50,cycle,eta,bar,vp,pressureUse,speedUse,use,over,guard,shaft,chemical:chemical/hpW,
  gross:gross/hpW,friction:friction/hpW,pumping:pumping/hpW,belt:belt/hpW,work,
  bte:brake/chemical,bsfc:brake>0?fuel*3.6e9/brake:null,ratio,boostCommand:req,chargeP:pIn/1000,exhaustP:pe/1000,
  drop:runLoss/1000,ram:ramp/1000,manifold:pc/1000,tOut:tOut-273.15,compressor:compressorW/hpW,
  fuelEnergy:chemical/1000,lag:dt,time:x.time+dt,residualFlow:Math.abs(massNext-m)*1000,
  core:x.core,coolant:x.coolant,oil:x.oil,exposure:x.exposure,heatLoss:(chemical-gross)/1000};
}
function step(b,state,{rpm,dt}){
 const r=point(b,rpm,state,dt),c=b.c,lit=b.g.V*1000;
 const q=Math.max(0,r.heatLoss), oilHeat=.72*r.friction*hpW/1000,oilTransfer=.8*(state.oil-state.coolant);
 const sink=Math.max(0,(state.coolant-c.ambient)*cap((state.coolant-86)/9,0,1)*lit*.50);
 const coolant=state.coolant+dt*(.27*q+oilTransfer-sink)/(44+lit*18);
 const oil=state.oil+dt*(oilHeat-oilTransfer-.03*(state.oil-c.ambient))/(15+lit*5);
 const heat=1.005*(r.mass/1000)*(r.tOut-r.iat);
 const core=state.core+dt*((c.sys==='na'?0:heat)-.85*(state.core-c.ambient))/12;
 const exposure=state.exposure+dt*r.over*r.over;
 return {state:{oil,coolant,core,exposure,time:r.time,shaft:r.shaft},row:r};
}
function summary(rows){const top=k=>rows.reduce((a,b)=>b[k]>a[k]?b:a);return {rows,peakHp:top('hp').hp,peakHpRpm:top('hp').n,peakTq:top('tq').tq,peakTqRpm:top('tq').n,peakBoost:top('psi').psi,worst:top('use').use,events:[...new Set(rows.flatMap(r=>r.guard))]}}
function sweep(b,state=initialState(b)){
 const rows=[];for(let n=1000;n<b.c.red;n+=100)rows.push(point(b,n,state));rows.push(point(b,b.c.red,state));return summary(rows);
}
function ramp(b,start=initialState(b)){
 let state={...start,shaft:0,time:0,exposure:0},rows=[],duration=(b.c.red-1000)/b.c.rate,steps=Math.ceil(duration/.02);
 rows.push({...point(b,1000,state,.000001),time:0});
 for(let i=1;i<=steps;i++){let t=step(b,state,{rpm:1000+(b.c.red-1000)*i/steps,dt:duration/steps});state=t.state;rows.push(t.row)}
 return {...summary(rows),state,duration,wear:state.exposure};
}
function cool(b,x,dt){return {...x,shaft:0,core:relax(x.core,b.c.ambient,dt,12/.85),coolant:relax(x.coolant,88,dt,40),oil:relax(x.oil,92,dt,65)}}
return {breathe,camCard,lobeLift,presets,profiles,compressors,fuels,config,build,point,sweep,initialState,step,ramp,cool,summary};
})();
if(typeof module!=='undefined')module.exports=EngineLab;
