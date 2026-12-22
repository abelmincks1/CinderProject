/* CINDER 05-01 • isolated research model R2. SI internally. No production dependencies.
   Four-stroke SI engines only. All maps, dimensions and example parts are review assumptions.
   The integrator never sees the archived power, torque, peak RPM or vehicle rating. */
const EngineLab=(()=>{
'use strict';
const PI=Math.PI,rad=PI/180,R=287.05,psi=6894.757293,hpW=745.699872,lbft=1.355817948;
const cap=(x,l,h)=>Math.max(l,Math.min(x,h)),sq=x=>x*x,relax=(x,y,dt,t)=>y+(x-y)*Math.exp(-dt/t);
const fuels={gas:[14.7,43e6,745,93],e50:[11.77,34.67e6,767,99],e85:[9.81,29.11e6,782.4,105]};
// Label, corrected kg/s at zero head, reference boost envelope (psi), best compressor
// efficiency, rotor energy at map speed (J), aggregate turbine flow scale kg/s,
// map speed (krpm), catalog ID if mapped. Twin rows already include both rotors.
const compressors={
 na:['Naturally aspirated',0,0,1,0,0,0],
 small:['Compact twins',.415,24,.70,3900,.09,182],
 oe:['Compact single',.427,28,.71,4700,.079,168],
 mini:['Small turbo',.30,20,.68,2800,.061,190,'turbo_kt_25_street'],
 billet:['Small billet',.39,26,.72,3700,.083,182,'turbo_kt_30_ball_bearing'],
 mid:['Street single · G30-770',.565,30,.75,6700,.12,155,'turbo_kt_35_sport'],
 street9:['G30-900',.635,34,.76,8100,.133,152,'turbo_kt_40_street_strip'],
 six4:['6466 billet',.70,36,.77,9700,.15,135,'turbo_kt_42_dual_ball_twin_scroll'],
 large:['6766 single',.77,38,.77,11500,.16,129,'turbo_kt_45_big_single'],
 six8:['6870 billet',.815,38.5,.773,12300,.175,126,'turbo_68_70_billet'],
 forty:['G40-1150',.88,40,.78,14700,.189,118,'turbo_kt_50_forged_wheel'],
 seven6:['7675 billet',.98,42,.78,18200,.217,108,'turbo_kt_55_pro_mod_lite'],
 eight0:['8085 sportsman',1.12,44,.79,22500,.252,99,'turbo_kt_60_pro_series'],
 twins:['Street twins',1.03,26,.75,13200,.216,155,'turbo_twin_parallel_kit_kt_35_x2'],
 race:['Big twins',1.45,34,.75,23400,.30,132,'turbo_twin_parallel_kit_kt_50_x2'],
 pd:['Roots blower',.70,34,.63,0,0,19],
 screw:['Twin-screw blower',.96,37,.73,0,0,18],
 cent:['Centrifugal',.91,36,.76,0,0,65]
};
// id, label, cylinders, bore, stroke, CR, redline, intake valves/cyl, diameter, lift, seat duration, IVC, runner length,
// runner ID, compressor, request psi, injectors cc/min, pump L/h, pressure rating bar, piston speed rating, rotor L/rev, drive ratio
const entries=[
 ['lt1','LT1 · Camaro SS',8,103.25,92,11.5,6600,1,54,13.5,263,53,370,44,'na',12,480,255,17,22,2.3,2.25],
 ['lt4','LT4 · CTS-V',8,103.25,92,10,6500,1,54,14,270,58,335,46,'pd',10,690,340,23,23,1.74,2.9],
 ['jz','2JZ-GTE · Supra A80',6,86,86,8.5,6800,2,33.5,8.5,236,43,355,37,'small',11,550,230,22,23,1.3,2.1],
 ['n54','N54 · BMW 335i',6,84,89.6,10.2,7000,2,32,9.7,248,46,350,36,'small',9,500,230,21,23,1.3,2.1],
 ['b58','B58 · Supra A90',6,82,94.6,11,7000,2,32,10,250,48,340,36,'oe',16,620,260,26,24,1.3,2.1],
 ['coyote','Coyote · Mustang GT',8,93,92.7,12,7500,2,37,13,276,58,333,39,'na',12,475,255,18,25,2.3,1.9],
 ['f20','F20C · S2000',4,87,84,11,9000,2,36,12,284,64,261,35,'na',14,410,190,17,26,1,1.9],
 ['ls7','LS7 · Corvette Z06',8,104.8,101.6,11,7000,1,56,15,273,59,357,47,'na',12,535,270,17,25,2.65,2.1],
 ['ls','5.3 LS · Workshop',8,96,92,9.5,6400,1,48,11.5,254,49,412,40,'na',12,370,215,16,21,1.9,2.3],
 ['lsa','LSA · Workshop',8,103.25,92,9.1,6500,1,55,12.3,266,55,360,45,'pd',10,620,320,22,23,1.9,2.48],
 ['ej','EJ257 · STI GD',4,99.5,79,8.2,7000,2,36,9.7,252,51,362,39,'oe',15,600,230,24,23,1.3,2.1],
 ['rb','RB26 · Skyline R34',6,86,73.7,8.5,8000,2,34.5,9,246,48,326,36,'small',14.5,475,225,23,23,1.3,2.1]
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
 // Flow-area setting scales combined CdA. Physical curtain and throat remain the bounds before port efficiency.
 const throat=PI*sq(.86*d)/4,cd=(c.valves===1?.66:.73)*c.head/100;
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
const presets=entries.map(a=>({...Object.fromEntries(fields.map((k,i)=>[k,a[i]])),fuel:'gas',cam:'base',ambient:20,baro:101.325,ic:a[0]==="b58"?78:75,lambda:a[14]==='na'?.88:.83,phase:9,hardware:'standard',head:100,exhaust:100,rate:1050,wall:({ls7:22,lt4:19,coyote:19,jz:21,b58:21})[a[0]]||20,advance:0,load:100,protection:true,housing:.82,taper:({jz:4,n54:3.5,b58:7,ej:5,rb:5})[a[0]]||0,pulley:0,crankPulley:0}));
const standards={rho:101325/(R*293.15),ft3:.028316846592};
function config(x){
 const y=presets.find(e=>e.id===x.id); if(!y)throw Error('Unknown profile');
 let c={...y,...x};for(const k in y)if(typeof y[k]==='number'&&!Number.isFinite(c[k]))throw Error('Non-finite '+k);
 if(x.sys!==undefined&&x.sys!==y.sys&&x.taper===undefined)c.taper=0;
 if(!['standard','forged'].includes(c.hardware)||!['housing','cyl','port','bore','stroke','head','length','exhaust','rotor','ratio','injector','pump','lambda','rate','load','baro','diameter','lift','duration','speed','rating'].every(k=>c[k]>0)||c.cr<=1||c.red<1000||c.red>12000||c.ambient<=-273.15||c.wall<0||c.wall>=100||c.target<0||c.pulley<0||c.crankPulley<0||c.taper<0)throw RangeError('Invalid physical input');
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
 const port=runner*N*intake.duration/720;
 // Closing ramp below 1.27 mm at the valve carries little flow. One acoustic
 // transit gives the moving column additional time to fill after BDC.
 const closingRamp=(intake.duration-intake.check)/2;
 const delay=.52*closingRamp+6*n*c.length*.001/a;
 const trapped=vol(180+Math.max(0,close-delay))-rc;
 const resonantRPM=120*a/(4*c.length*.001*5.1)*(intake.shut/233),detune=(n/resonantRPM-1)/.25;
 const dynamic=.5*rho*sq(flow/(runner*N)*4)*loadP;
 const ram=cap(dynamic*(c.sys==='na'?2.5:1.0)*(1-detune)/(1+sq(detune)),-.20*pc,.22*pc);
 const velocity=m/(rho*intake.effective);
 const drop=.5*rho*(sq(velocity)*(1+sq(velocity/a))+.35*sq(m/(rho*port)))+ (c.sys==='na'?0:.65*dynamic);
 const pIn=Math.max(.10*pc,pc*loadP-drop+ram);
 // Exhaust valve loss is a separate pumping path, upstream of the turbine.
 const displacedGas=Math.min(exMass,flow*pe/(R*te));
 const exDrop=.5*sq(displacedGas/exhaust.effective)*R*te/pe;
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
const KNOCK_RATE=.022; // indicated work lost per degree of unprotected knock
// Physical loads and provisional material limits. Ratings never feed the gas solver.
// Pressure in bar, forces in kN. Crank capacity uses original swept volume.
const capacity={
 lt1:[110,36],lt4:[165,39],jz:[162,30],n54:[155,31],b58:[192,33],coyote:[113,38],
 f20:[112,43],ls7:[111,42],ls:[106,34],lsa:[153,38],ej:[158,34],rb:[150,31]
};
function mechanical(b,n,x,air,peak,peakAt,torque,vp,risk){
 const {c,g,ref}=b,[pRated,tensionRated]=capacity[c.id],forged=c.hardware==='forged';
 const scale=forged?1.65:1,spin=forged?1.15:1;
 const inertia=.59*sq(c.bore/90)*g.s/2*sq(PI*n/30)/1000;
 const rodPull=inertia*(1+1/3.36);
 const rodPush=Math.max(0,(peak-c.baro*1000)*g.A/1000-inertia*(Math.cos(peakAt*rad)+Math.cos(2*peakAt*rad)/3.36));
 const pressureUse=peak/1e5/(pRated*scale);
 const speedUse=vp/(c.speed*spin);
 const rodUse=Math.max(rodPull/(tensionRated*sq(spin)),rodPush/(pRated*100*ref.A*scale));
 const crankUse=Math.max(Math.abs(torque)/(c.rating*1e5*ref.V/(4*PI)*scale),sq(n/((ref.red+500)*spin)));
 const valveAccel=Math.max(...[g.cam.intake,g.cam.exhaust].map(l=>2*sq(PI)*l.lift*.001*sq(6*n/l.duration)));
 // Each cam kit includes matched springs, sized from the host's stock acceleration.
 const valveUse=valveAccel/(ref.accel*sq((ref.red+g.cam.margin+250)/ref.red));
 const heatUse=Math.max((x.coolant-88)/27,(x.oil-92)/43,0);
 const driveUse=Math.max(air.driveUse/(air.turbo?1.04:1),(air.tOut-273.15)/210);
 const knockUse=c.protection?0:risk/3;
 const loads=[pressureUse,speedUse,rodUse,crankUse,valveUse,air.turbo||air.pd||air.cent?driveUse:0,heatUse,knockUse];
 const use=Math.max(...loads),over=Math.max(0,use-1);
 const exposureRates=loads.map(u=>sq(Math.max(0,u-1)));
 return {pressureUse,speedUse,rodUse,crankUse,valveUse,unitUse:loads[5],heatUse,knockUse,use,over,loads,exposureRates,engineUse:Math.max(...loads.slice(0,5)),
   peakBar:peak/1e5,peakAt,rodPull,rodPush,valveAccel,weak:loadNames[loads.indexOf(use)],pressureLimit:pRated*scale};
}
const loadNames=['Cylinder pressure','Piston speed','Rod load','Crank load','Valve control','Induction unit','Fluid heat','Knock exposure'];
function build(x){
 const c=config(x),g=geom(c),p=presets.find(y=>y.id===c.id);
 const A=PI*sq(p.bore*.001)/4,V=A*p.stroke*.001*p.cyl;
 const ref={A,V,red:p.red,accel:2*sq(PI)*p.lift*.001*sq(6*p.red/p.duration)};
 return {c,g,ref};
}
function initialState(b){return {coolant:88,oil:92,core:b.c.ambient,shaft:0,time:0,exposure:0,channels:loadNames.map(()=>0)}}
function fueling(b,n,m,boost){
 const {c}=b,[stoich,lhv,rhoFuel]=fuels[c.fuel];
 const inj=c.injector*1e-6*c.cyl*rhoFuel/60,pump=c.pump*.001*rhoFuel/3600*cap(1-.008*boost,.50,1);
 const need=m/(stoich*c.lambda),fuel=Math.min(need,.90*inj,pump);
 const lambda=m/(stoich*fuel),fuelUse=Math.max(need/(.90*inj),need/pump);
 const mixture=cap(1-1.6*sq(lambda-.88)-.8*Math.max(0,lambda-1.12),0,1);
 const chemical=fuel*lhv,burn=Math.min(fuel,m/stoich)*lhv*mixture*.98;
 return {inj,pump,need,fuel,lambda,fuelUse,chemical,burn,release:burn*(1-c.wall/100)**((4500/n)**.58)};
}
// Compressor head (gauge / barometric) and surge line at a corrected flow ratio.
const headAt=(maxHead,ratio)=>ratio>=1-1e-12?0:maxHead*(1-ratio**3);
const surgeAt=(maxHead,ratio)=>maxHead*sq(ratio/.31);
// Standard charge cooler and pipes: 1 psi at .28 kg/s, about 350 crank hp at .80 g/s per hp. Loss rises
// with flow squared. PROVISIONAL project assumption shared with the branch 06 standard cooler, not measured.
const STD_COOLER={dropPa:psi,refFlow:.28};
// Total loss (Pa) between compressor outlet and manifold. hw.pipeDrop(kg/s) is the difference from the
// standard cooler and may be negative for a freer core. The total never drops below zero.
const coolerDrop=(m,hw)=>Math.max(0,STD_COOLER.dropPa*sq(m/STD_COOLER.refFlow)+(hw?.pipeDrop?.(m)??0));
// Solve the exhaust manifold and rotor for each air-flow trial, before reversion and filling.
// A Stodola-type flow relation approximates the turbine. The wastegate is an ideal bypass.
function airPath(b,n,m,x,dt){
 const {c,g}=b,T0=c.ambient+273.15,p0=c.baro*1000,rho0=p0/(R*T0);
 const [,flowLimit,maxPsi,eff0,Emax,turbineFlow,mapSpeed]=compressors[c.sys];
 const turbo=Emax>0,pd=c.sys==='pd'||c.sys==='screw',cent=c.sys==='cent',forced=turbo||pd||cent;
 const corrected=m*Math.sqrt(T0/288.15)*101325/p0;
 const drive=c.ratio*(1+c.pulley/100)*(1+c.crankPulley/100);
 const rpmDrive=pd?n*drive:cent?n*drive*4.1:0;
 const use=rpmDrive/(mapSpeed*1000||1);
 const ratio=forced?corrected/(pd?flowLimit*c.rotor/2:flowLimit):0;
 const maxHead=maxPsi*psi/101325;
 const head=headAt(maxHead,ratio);
 const surge=surgeAt(maxHead,ratio);
 const command=Math.max(0,c.target-c.taper*cap((n/c.red-.75)/.25,0,1));
 // Light throttle opens the wastegate or the blower bypass, so pressure upstream of the throttle falls
 // with load instead of holding the full-load value. Linear valve schedule, provisional. Exactly 1 at full load.
 // A positive-displacement rotor builds pressure back as its bypass opens, so that valve follows load squared.
 const valve=Math.min(1,c.load/100);
 const req=turbo?command*valve*psi/p0:0;
 const displacement=c.rotor*.001*drive*n/60*rho0*(.96-.23*Math.exp(-n/2100))/(1+1.36*use**6)**(1/6);
 // Recirculated air leaves the driven compressor unloaded at partial throttle.
 const inletDemand=m/(.32+.68*c.load/100);
 const pdHead=pd?Math.max(0,(displacement-inletDemand)/(.115*displacement)):0;
 // Optional bolt-on hardware (branch 06 bench). Absent values mean the standard parts.
 const hw=c.hw||{};
 const pipeDrop=turbo||cent?coolerDrop(m,hw)/p0:0;
 const pulse=()=>{const u=cap(exMass/(3*turbineFlow||1),0,1);return (hw.pulseLo??1)*(1-u)+(hw.pulseHi??1)*u};
 // Pressure between the exhaust valves and the turbine, relative to the standard header.
 const headerDrop=p=>turbo&&hw.headerScale!==undefined?(hw.headerScale-1)*.5*sq(exMass/(g.N*g.runner*.32))*R*te/p:0;
 // Heads here are at the compressor outlet, so they can never be negative. The manifold sits pipeDrop lower,
 // which is a slight vacuum when the compressor makes no pressure.
 const capHead=turbo&&x.stopped?0:turbo?Math.min(head,surge,req+pipeDrop):pd?sq(valve)*Math.min(maxHead,pdHead):
   cent?valve*Math.min(maxHead,Math.max(0,maxHead*(sq(use)-(ratio/(.32+.68*c.load/100))**3))):0;

 const exhaustArea=g.N*g.runner*.32*c.exhaust/100;
 const areaScale=turbo?turbineFlow*(c.housing/.82):1;
 const oldEnergy=dt?Emax*sq(x.shaft):0;
 let feed,exMass,te,tail,pc,tOut,eta,compressorW,shaft,drag,storeW,demand,maxWork;
 function trial(h){
  // The floor only keeps oversized air-flow trials finite.
  pc=p0*Math.max(.05,1+h-pipeDrop);
  eta=forced?cap(eff0-.26*sq(ratio-.66)-.05*sq(h/maxHead-.6)-.32*sq(Math.max(0,use-.87)),.40,.82):1;
  tOut=T0*(1+((1+h)**(2/7)-1)/eta);
  compressorW=m*1005*(tOut-T0);
  feed=fueling(b,n,m,(pc-p0)/psi);
  exMass=m+feed.fuel;
  // A fixed share of released heat supplies pre-turbine exhaust enthalpy.
  te=T0+.425*feed.release/(1150*exMass);
  tail=p0+.5*sq(exMass/exhaustArea)*R*te/p0*(hw.tailScale??1);
  shaft=turbo&&head>0?Math.sqrt(h/head):0;
  drag=turbo?.093*Emax*sq(shaft):0;
  storeW=dt?(Emax*sq(shaft)-oldEnergy)/dt:0;
  demand=turbo?Math.max(0,compressorW+drag+storeW):0;
  maxWork=turbo?turbine(1):0;
  return demand<=maxWork;
 }
 function inlet(q){return Math.hypot(tail,101325*exMass*q*Math.sqrt(te/1000)/areaScale)}
 function turbine(q){
  return exMass*q*1150*te*.68*.96*pulse()*(1-(tail/inlet(q))**(.33/1.33));
 }
 // Backward energy step limits pressure by actual available work. Steady points have dE/dt=0.
 let limited=!trial(capHead);
 if(limited){
  let lo=0,hi=capHead;
  for(let j=0;j<29;j++){const z=(lo+hi)*.5;if(trial(z))lo=z;else hi=z}
  trial(lo);
 }
 let fraction=0;
 if(turbo&&demand>0){
  let lo=0,hi=1;
  for(let j=0;j<26;j++){const q=(lo+hi)*.5;if(turbine(q)<demand)lo=q;else hi=q}
  fraction=(lo+hi)*.5;
 }
 const inletP=turbo?inlet(fraction):tail;
 const pe=Math.max(tail,inletP+headerDrop(inletP));
 const turbineW=turbo?turbine(fraction):0;
 const reject=turbo?Math.max(0,-(compressorW+drag+storeW)):0;
 const t=forced?tOut+(x.core+273.15-tOut)*c.ic/100:T0+.06*(x.coolant-c.ambient);
 const driveRpm=turbo?shaft*mapSpeed*1000*Math.sqrt(T0/288.15):rpmDrive;
 const bound=turbo&&x.stopped?'Spooling':!forced?'Ambient':!turbo&&valve<1?'Part-load bypass':pd?(pdHead>maxHead?'Bypass':'Displacement'):cent?'Drive ratio':
    limited?(storeW>1?'Spooling':'Turbine energy'):req+pipeDrop<=capHead?'Target':head<=surge?'Flow envelope':'Surge margin';
 return {pc,eta,tOut,t,pe,te,tail,feed,exMass,shaft,compressorW,turbineW,storeW,drag,reject,maxWork,
   fraction,ratio,corrected,driveRpm,drive,driveUse:forced?driveRpm/(1000*mapSpeed):0,
   bound,energy:Emax*sq(shaft),turbo,cent,pd,req:req*p0/psi,capPsi:(capHead-pipeDrop)*p0/psi,pipeDrop:pipeDrop*p0};
}
function point(b,n,state=null,dt=0){
 const {c,g}=b,{V,s,rc,vol}=g;
 if(!(n>=800&&n<=c.red&&dt>=0&&dt<=1))throw RangeError('RPM or step out of range');
 const T0=c.ambient+273.15,p0=c.baro*1000,rho0=p0/(R*T0),flow=V*n/120,vp=s*n/30,f=n/120;
 const oct=fuels[c.fuel][3],x=state||initialState(b),loadP=.32+.68*c.load/100;
 let m,air,breath,lo=0,hi=flow*rho0*9;
 for(let i=0;i<33;i++){
   m=(lo+hi)/2;
   air=airPath(b,n,m,x,dt);
   breath=breathe(b,n,m,air.pc,air.t,air.pe,air.te,air.exMass,loadP);
   if(m>breath.next)hi=m;else lo=m;
 }
 // Beyond the turbo's zero-head corrected flow, boost is exhausted. Use
 // pressure as the remaining unknown so engine demand equals choked supply.
 let chokeDrop=0;
 if(air.turbo&&air.ratio>1){
   m=compressors[c.sys][1]*p0/101325/Math.sqrt(T0/288.15);
   air=airPath(b,n,m,x,dt);
   let low=.001,high=p0;
   for(let j=0;j<34;j++){
     const p=(low+high)/2;
     breath=breathe(b,n,m,p,air.t,air.pe,air.te,air.exMass,loadP);
     if(breath.next>m)high=p;else low=p;
     air.pc=p;
   }
   chokeDrop=p0-air.pc;
   air.bound='Inlet choke';
 }
 const {pc,t,pe,eta,tOut,shaft,compressorW,pd,cent,turbo,req,ratio,feed}=air;
 const {inj,pump,need,fuel,lambda,fuelUse,chemical,release}=feed;
 const {pIn,ram:ramp,drop:runLoss,crit,next:massNext}=breath;
 const ve=m/(flow*pc/(R*t)),boost=(pc-p0)/psi;
 // End-gas screening proxy. It is a game signal, not safe calibration advice.
 const ecr=g.geometricDCR;
 const tend=t*ecr**.31,pend=m*R*tend/(flow*rc*1e5);
 const index=(pend/30)**1.25*Math.exp(4800*(1/645-1/tend))*Math.sqrt(4000/n)*Math.exp(-.065*(oct-93)+1.9*(lambda-.88));
 const risk=cap(Math.log(Math.max(1e-10,index))*7+9-c.phase,0,28);
 const retard=c.protection?risk:0, ca50=c.phase+retard;
 // Unprotected knock keeps its advanced timing but loses work: autoignition strips the wall boundary
 // layer and the released heat goes to coolant. 2.2% per degree over the knock line is the Build 02
 // unprotected rate. Controlled retard costs at most about 1.05% per degree here, so skipping it never pays.
 // The loss follows ignition, so the pressure trace below keeps the full release. Provisional.
 const knockLoss=c.protection?0:1-Math.exp(-KNOCK_RATE*risk);
 // Integrated expansion of 40 heat packets, centered on the 50% burn angle.
 const width=34+.002*n+18*Math.abs(lambda-.88);
 // Pressure trace shares the same packet angles and release as the work integral.
 let cycle=0,heatMoment=0,peak=0,peakAt=0;
 const pressureAt=v=>pend*1e5*(rc/v)**1.31+.32*heatMoment/(flow*v**1.32);
 let crossed=false;
 for(let j=0;j<40;j++){
   const xj=(j+.5)/40,theta=ca50+width*(Math.acos(1-2*xj)/PI-.5);
   if(theta>=0&&!crossed){crossed=true;peak=Math.max(peak,pressureAt(rc))}
   const v=vol(theta);
   heatMoment+=release/40*v**.32;
   cycle+=Math.max(0,1-(v/g.endExpansion)**.32)/40;
   const p=pressureAt(v);
   if(p>peak){peak=p;peakAt=theta}
 }
 const worked=release*(1-knockLoss),gross=worked*cycle;
 const frictionP=(.42+.024*vp+.0016*vp*vp)*1e5;
 const friction=frictionP*flow,pumping=(breath.pEx-pIn+ramp)*flow;
 const belt=(pd||cent)?compressorW/.94:0;
 const brake=gross-friction-pumping-belt;
 const work=brake/f,torque=work/(4*PI);
 const hp=brake/hpW,tq=torque/lbft,bar=work/V/1e5;
 const stress=mechanical(b,n,x,air,peak,peakAt,torque,vp,risk);
 const guard=loadNames.filter((k,i)=>stress.loads[i]>1);
 if(need>inj*.90)guard.push('Injector limit');
 if(need>pump)guard.push('Pump limit');
 if(retard>.1)guard.push('Timing retard');
 if(!c.protection&&risk>.1&&risk<=3)guard.push('Knock risk');
 if(turbo&&boost+.1<req&&air.bound!=='Spooling')guard.push(air.bound);
 if(pd&&air.bound==='Bypass')guard.push('Bypass open');
 if(m>=crit*.999)guard.push('Valve choke');
 if(Math.abs(massNext-m)>.00001)guard.push('Solver residual');
 if(hp<0)guard.push('Net drag');
 return {n,hp,tq,psi:boost,iat:t-273.15,mass:m*1000,cfm:m/standards.rho*60/standards.ft3,ve,lambda,
  fuel:fuel*1000,demand:need*1000,injDuty:fuel/inj,pumpDuty:fuel/pump,fuelUse,
  retard,risk,knockLoss,ca50,cycle,eta,bar,vp,...stress,guard,shaft,chemical:chemical/hpW,
  gross:gross/hpW,friction:friction/hpW,pumping:pumping/hpW,belt:belt/hpW,work,
  bte:brake/chemical,bsfc:brake>0?fuel*3.6e9/brake:null,ratio,boostCommand:req,chargeP:pIn/1000,exhaustP:pe/1000,
  drop:runLoss/1000,ram:ramp/1000,manifold:pc/1000,tOut:tOut-273.15,compressor:compressorW/hpW,
  fuelEnergy:chemical/1000,lag:dt,time:x.time+dt,residualFlow:Math.abs(massNext-m)*1000,
  chokeDrop:chokeDrop/1000,boostMap:(pc*loadP-p0)/psi,pressureRatio:pc/p0,mapP:pc*loadP/1000,exValveDrop:breath.exDrop/1000,reversion:breath.exchange,residual:breath.residual,trapped:breath.trapped,
  shaftRpm:air.driveRpm,driveUse:air.driveUse,drive:air.drive,energy:air.energy,exMass:air.exMass*1000,
  turbineW:air.turbineW,compressorW,storageW:air.storeW,bearingW:air.drag,reliefW:air.reject,
  bypass:turbo?1-air.fraction:0,turbineMaxW:air.maxWork,exTemp:air.te-273.15,tail:air.tail/1000,
  limiter:air.bound,corrected:air.corrected*1000,capPsi:air.capPsi,releaseKW:worked/1000,
  coolerDrop:air.pipeDrop/1000,core:x.core,coolant:x.coolant,oil:x.oil,exposure:x.exposure,heatLoss:(chemical-gross)/1000,wallKW:(feed.burn-worked)/1000};
}
function step(b,state,{rpm,dt}){
 const r=point(b,rpm,state,dt),c=b.c,lit=b.g.V*1000;
 const q=r.wallKW, oilHeat=.72*r.friction*hpW/1000,oilTransfer=.8*(state.oil-state.coolant);
 const sink=Math.max(0,(state.coolant-c.ambient)*cap((state.coolant-86)/9,0,1)*lit*.50);
 const coolant=state.coolant+dt*(q+.28*r.friction*hpW/1000+oilTransfer-sink)/(44+lit*18);
 const oil=state.oil+dt*(oilHeat-oilTransfer-.03*(state.oil-c.ambient))/(15+lit*5);
 const heat=1.005*(r.mass/1000)*(r.tOut-r.iat);
 const core=state.core+dt*((c.sys==='na'?0:heat)-.85*(state.core-c.ambient))/12;
 // Dominant exposure only. Channel diagnostics may overlap and are never added together.
 const exposure=state.exposure+dt*r.over*r.over;
 const channels=r.exposureRates.map((v,i)=>(state.channels?.[i]||0)+dt*v);
 return {state:{oil,coolant,core,exposure,channels,time:r.time,shaft:r.shaft},row:{...r,exposure}};
}
function summary(rows){const top=k=>rows.reduce((a,b)=>b[k]>a[k]?b:a);return {rows,peakHp:top('hp').hp,peakHpRpm:top('hp').n,peakTq:top('tq').tq,peakTqRpm:top('tq').n,peakBoost:top('psi').psi,worst:top('use').use,events:[...new Set(rows.flatMap(r=>r.guard))]}}
function sweep(b,state=initialState(b)){
 const rows=[];for(let n=1000;n<b.c.red;n+=100)rows.push(point(b,n,state));rows.push(point(b,b.c.red,state));return summary(rows);
}
// Heat and exposure carry over from the starting state. Rows and wear cover this pull only; the returned
// state holds the running total. A fresh session starts from initialState, which clears both (05-D06).
function ramp(b,start=initialState(b)){
 let state={...start,shaft:0,time:0,exposure:0,channels:loadNames.map(()=>0)},rows=[],duration=(b.c.red-1000)/b.c.rate,steps=Math.ceil(duration/.02);
 rows.push(point(b,1000,{...state,stopped:true}));
 for(let i=1;i<=steps;i++){let t=step(b,state,{rpm:1000+(b.c.red-1000)*i/steps,dt:duration/steps});state=t.state;rows.push(t.row)}
 const wear=state.exposure;
 state={...state,exposure:(start.exposure||0)+wear,channels:state.channels.map((v,i)=>(start.channels?.[i]||0)+v)};
 return {...summary(rows),state,duration,wear};
}
function cool(b,x,dt){if(!Number.isFinite(dt)||dt<0)throw RangeError('Invalid cooling time');return {...x,shaft:0,core:relax(x.core,b.c.ambient,dt,12/.85),coolant:relax(x.coolant,88,dt,40),oil:relax(x.oil,92,dt,65)}}
return {headAt,surgeAt,coolerDrop,loadNames,breathe,camCard,lobeLift,presets,profiles,compressors,fuels,config,build,point,sweep,initialState,step,ramp,cool,summary};
})();
if(typeof module!=='undefined')module.exports=EngineLab;
