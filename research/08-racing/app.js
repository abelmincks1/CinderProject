(()=>{
'use strict';
const M=ImpactLab.make(DATA,Sim,CinderEngine),R=RaceLab.make(M,Sim);
const $=id=>document.getElementById(id);
const groups={
 'Induction & boost':'single_turbo multi_turbo supercharger_kit turbo_manifold wastegate boost_controller blow_off_valve blower_pulley crank_pulley drive_ratio_gears nitrous_system nitrous_controller',
 'Air, exhaust & cooling':'air_filter air_intake throttle_body intake_manifold header downpipe exhaust_system muffler intercooler radiator',
 'Fuel & electronics':'fuel_type_kit injectors fuel_pump methanol_system ecu ignition',
 'Engine internals':'camshaft cylinder_head pistons connecting_rods block_upgrade crankshaft apex_seals rotary_port_apex rotary_housing rotary_shaft',
 'Drivetrain & chassis':'clutch flywheel transmission final_drive differential axles_driveshaft suspension tire wheel weight_reduction'
};
const first='chevrolet_camaro_ss_6th_gen_2016';
const examples=[first,'bmw_335i_e92_2007','mazda_rx_7_fd3s_1993'];
const name=c=>c.year_start+' '+c.make+' '+c.model;
const fmt=(x,d=0)=>x==null?'—':x.toFixed(d);
const metric=(key,value)=>'<div><small>'+key+'</small><b>'+value+'</b></div>';
const mint='#70e6c3',hot='#ff8053',amber='#edbd77',cyan='#66d9ff';
const driveCaps=(x,mode)=>ImpactLab.DRIVE
 .filter(key=>(mode==='protected'||key==='clutch')&&x.drive[key]===x.hold)
 .map(key=>ImpactLab.LABEL[key].toLowerCase()).join(', ');
const engineActions={revs:'Rev limit lowered',nitrous:'Nitrous delayed',boost:'Boost target lowered',
 bypass:'Blower bypass opened',throttle:'Throttle reduced',override:'Engine overload allowed in Override'};
const paintColors=['#ff8053','#70e6c3','#5aa9ff','#e65c5c','#edbd77','#c5d1db'];
const carColor=id=>{let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))>>>0;return paintColors[h%paintColors.length]};

let c,pass,pin,frame,live,pcr,cachedSetup;
let particles=[],autoWheelAngle=0,autoPitch=0,autoFlame=0,autoLastGear=1,lastAnimMs=0;
let lastPointerShiftMs=0,traceStamp=0;
const touchHolds=new Map(),keyHolds=new Set();
const inp={throttle:0,clutch:false,brake:false,nitrous:false};

// Optional procedural Web Audio synth (off by default, guarded for headless/no-audio contexts)
const audio={
 on:false,ctx:null,engOsc:null,subOsc:null,engGain:null,engFilter:null,
 turboOsc:null,turboGain:null,noiseGain:null,prevBulbs:'',
 toggle(){
  this.on=!this.on;
  $('soundBtn').textContent=this.on?'Sound: On':'Sound: Off';
  if(!this.on){this.silence();return}
  this.ensure();
 },
 ensure(){
  if(!this.on)return;
  try{
   const AC=window.AudioContext||window.webkitAudioContext;
   if(!AC)return;
   if(!this.ctx){
    const ctx=new AC();
    const engFilter=ctx.createBiquadFilter();engFilter.type='lowpass';engFilter.frequency.value=320;
    const engGain=ctx.createGain();engGain.gain.value=0;
    const engOsc=ctx.createOscillator();engOsc.type='sawtooth';engOsc.frequency.value=55;
    const subOsc=ctx.createOscillator();subOsc.type='triangle';subOsc.frequency.value=27.5;
    engOsc.connect(engFilter);subOsc.connect(engFilter);engFilter.connect(engGain);engGain.connect(ctx.destination);
    const turboOsc=ctx.createOscillator();turboOsc.type='sine';turboOsc.frequency.value=1200;
    const turboGain=ctx.createGain();turboGain.gain.value=0;
    turboOsc.connect(turboGain);turboGain.connect(ctx.destination);
    const buf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const data=buf.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const noise=ctx.createBufferSource();noise.buffer=buf;noise.loop=true;
    const nf=ctx.createBiquadFilter();nf.type='bandpass';nf.frequency.value=1650;nf.Q.value=2.4;
    const noiseGain=ctx.createGain();noiseGain.gain.value=0;
    noise.connect(nf);nf.connect(noiseGain);noiseGain.connect(ctx.destination);
    engOsc.start();subOsc.start();turboOsc.start();noise.start();
    Object.assign(this,{ctx,engOsc,subOsc,engGain,engFilter,turboOsc,turboGain,noiseGain});
   }
   if(this.ctx.state==='suspended')this.ctx.resume();
  }catch{}
 },
 beep(freq,dur=.09,vol=.09){
  if(!this.on||!this.ctx)return;
  try{
   const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();
   o.type='square';o.frequency.value=freq;
   g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
   o.connect(g);g.connect(this.ctx.destination);o.start(t);o.stop(t+dur);
  }catch{}
 },
 update(vis,active){
  if(!this.on||!this.ctx)return;
  try{
   const t=this.ctx.currentTime;
   if(!active){this.silence();return}
   const isRotary=M.CAR[c.car]?.engine_layout==='Rotary';
   const baseHz=Math.max(24,(vis.rpm/60)*(isRotary?1.35:.85));
   this.engOsc.frequency.setTargetAtTime(baseHz,t,.025);
   this.subOsc.frequency.setTargetAtTime(baseHz*.5,t,.025);
   this.engFilter.frequency.setTargetAtTime(220+vis.rpm*.18+(inp.throttle?650:0),t,.03);
   this.engGain.gain.setTargetAtTime(.045+(inp.throttle||vis.phase==='running'?.045:0),t,.03);
   const psi=Math.max(0,vis.psi||0);
   this.turboOsc.frequency.setTargetAtTime(1150+psi*145,t,.04);
   this.turboGain.gain.setTargetAtTime(psi>1?Math.min(.04,psi*.0014):0,t,.04);
   this.noiseGain.gain.setTargetAtTime(vis.smoke>.06?Math.min(.06,vis.smoke*.06):0,t,.04);
   const b=vis.bulbs||{};
   const key=(b.amber1?'1':'')+(b.amber2?'2':'')+(b.amber3?'3':'')+(b.green?'G':'')+(b.red?'R':'');
   if(key!==this.prevBulbs){
    if(b.red&&!this.prevBulbs.includes('R'))this.beep(210,.26,.11);
    else if(b.green&&!this.prevBulbs.includes('G'))this.beep(880,.18,.11);
    else if(key.length>this.prevBulbs.length&&(b.amber1||b.amber2||b.amber3))this.beep(520,.08,.08);
    this.prevBulbs=key;
   }
  }catch{}
 },
 silence(){
  if(!this.ctx)return;
  try{
   const t=this.ctx.currentTime;
   this.engGain.gain.setTargetAtTime(0,t,.04);
   this.turboGain.gain.setTargetAtTime(0,t,.04);
   this.noiseGain.gain.setTargetAtTime(0,t,.04);
   this.prevBulbs='';
  }catch{}
 }
};

function syncInputs(){
 const has=role=>{
  for(const v of touchHolds.values())if(v===role)return true;
  if(role==='gas')return keyHolds.has('KeyW')||keyHolds.has('ArrowUp');
  if(role==='clutch')return keyHolds.has('Space');
  if(role==='nos')return keyHolds.has('KeyN');
  return false;
 };
 const isClutch=$('driveMode').value==='clutch';
 inp.throttle=has('gas')?1:0;
 inp.clutch=isClutch&&has('clutch');
 inp.brake=!isClutch&&has('clutch');
 inp.nitrous=has('nos');
 updatePedalClasses();
}
function updatePedalClasses(){
 const isClutch=$('driveMode').value==='clutch';
 const snap=pcr?pcr.snap:null;
 const shiftHot=snap&&(
  (snap.phase==='tree'&&!isClutch&&snap.bulbs.green)||
  (snap.phase==='running'&&(snap.shiftLight==='shift'||snap.shiftLight==='limiter'))
 );
 $('gasBtn').className='pedal pedal-gas'+(inp.throttle?' held':'');
 $('clutchBtn').className='pedal pedal-clutch'+((inp.clutch||inp.brake)?' held':'');
 $('clutchBtn').textContent=isClutch?'CLUTCH':'BRAKE';
 $('shiftUpBtn').className='pedal pedal-shift'+(shiftHot?' ready':'');
 $('shiftUpBtn').textContent=snap&&(snap.phase==='staged'||snap.phase==='tree')&&!isClutch?'LAUNCH (1ST)':'SHIFT +';
 $('nosBtn').className='pedal pedal-nos'+(inp.nitrous?' held':'');
}
function stop(){
 cancelAnimationFrame(frame);frame=null;live=null;pcr=null;
 touchHolds.clear();keyHolds.clear();
 inp.throttle=0;inp.clutch=false;inp.brake=false;inp.nitrous=false;
 $('play').textContent='Start race';
 $('pcrStopBtn').hidden=true;
 audio.silence();
 updatePedalClasses();
}
function fail(error){
 stop();$('message').textContent=error.message;ready();
}
// Only forward channels supported by RaceLab. The engine measures mixture in hundredths of lambda.
function normalizeTune(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw TypeError('Invalid tune');
 const aliases={
  boostMap:'boost_map_pct',fuelMap:'fuel_map',sparkMap:'spark_map',timing:'timing_deg',lambda:'lambda_offset',
  gearRatios:'gear_ratios',finalDrive:'final_drive',antiLag:'anti_lag',flatShift:'flat_shift',
  tractionControl:'traction_control',transbrake:'transbrake',protect:'protect',map:'map'
 };
 const tune={};
 for(const [key,alias] of Object.entries(aliases)){
  if(Object.hasOwn(raw,key))tune[key]=raw[key];
  else if(Object.hasOwn(raw,alias))tune[key]=key==='lambda'&&Number.isFinite(raw[alias])?raw[alias]*100:raw[alias];
 }
 if(typeof tune.tractionControl==='boolean')tune.tractionControl=tune.tractionControl?100:0;
 const launch=raw.launchRpm??raw.launch??raw.launch_rpm,shift=raw.shiftRpm??raw.shiftAt??raw.shift_rpm;
 if(Number.isFinite(launch))tune.launchRpm=launch;
 if(Number.isFinite(shift))tune.shiftRpm=shift;
 return tune;
}
const raceControls=[
 ['boostRamp','boostMap','canBoostByGear'],['antiLagSel','antiLag','canAntiLag'],
 ['transbrakeSel','transbrake','canTransbrake'],['tcSel','tractionControl','canTractionControl'],
 ['flatShiftSel','flatShift','canFlatShift']
];
const presets={boostRamp:[...$('boostRamp').options],tcSel:[...$('tcSel').options]};
function setTune(tune){
 if(Object.keys(tune).length)c.tune=tune;
 else delete c.tune;
}
function checkParts(next){
 const build=R.validate(next);
 if(next.tune?.gearRatios&&next.tune.gearRatios.length!==build.gears()[0].length){
  next.tune={...next.tune};delete next.tune.gearRatios;
  $('importWarning').textContent='Custom ratios cleared for the new gear count.';
 }
}
function tuneSummary(t){
 if(!t)return '';
 const items=[];
 if(t.map)items.push(t.map+' map');
 if(t.fuelMap||t.lambda!=null)items.push('fuel trim');
 if(t.sparkMap||t.timing!=null)items.push('spark trim');
 if(t.protect!=null)items.push('protection '+(t.protect?'on':'off'));
 if(t.boostMap)items.push('boost '+t.boostMap.join('/')+'%');
 if(t.antiLag)items.push('anti-lag');
 if(t.transbrake)items.push('transbrake');
 if(t.tractionControl)items.push('traction control '+t.tractionControl+'%');
 if(t.flatShift)items.push('flat-foot shift');
 if(t.gearRatios)items.push('custom gears');
 if(t.finalDrive!=null)items.push('final '+fmt(t.finalDrive,2));
 if(t.launchRpm)items.push('launch '+t.launchRpm+' rpm');
 if(t.shiftRpm)items.push('auto shift '+t.shiftRpm+' rpm');
 return 'Race tune · '+(items.join(' · ')||'assists off');
}
function syncTune(setup,reset){
 const {locked,...applied}=setup.appliedTune;
 if(locked.length){
  const warning=$('importWarning');
  warning.textContent=[warning.textContent,'Locked tune channels ignored by ECU/hardware · '+locked.join(', ')].filter(Boolean).join(' · ');
 }
 // Use the solver's clamped values. Dropping locked channels also prevents stale ratios after a swap.
 for(const [id,key,lo,hi,auto] of [['launch','launchRpm',setup.minLaunch,setup.maxLaunch,setup.autoLaunch],
                                  ['shift','shiftRpm',setup.minShift,setup.maxShift,setup.autoShift]]){
  const input=$(id);input.min=lo;input.max=hi;
  if(c.tune?.[key]!=null){
   applied[key]=Math.max(lo,Math.min(hi,Math.round(c.tune[key])));
   input.value=applied[key];
  }else if(reset||!input.value||!input.checkValidity())input.value=Math.round(auto);
 }
 setTune(applied);
 for(const [id,key,gate] of raceControls){
  const el=$(id),v=applied[key];
  el.disabled=!setup[gate];
  const value=key==='boostMap'?(v?.some(p=>p!==100)?v.join(','):''):String(Number(v??0));
  if(presets[id]){
   el.replaceChildren(...presets[id]);
   if(!presets[id].some(o=>o.value===value))el.add(new Option('Custom ('+value.replaceAll(',',' / ')+'%)',value));
  }
  el.value=value;
 }
}
function updateTuneLink(){
 const {car,engine=null,parts,mode,boost=null,tune}=c;
 const payload={car,engine,parts,mode,boost,...(tune?{tune}:{})};
 $('tuneLink').href='../07-tuning/CINDER-07-tuning.html#build='+encodeURIComponent(JSON.stringify(payload));
}
function selectCar(){
 c={car:$('car').value,engine:null,parts:[],mode:'protected',boost:null};
 $('importWarning').textContent='';
 loadBuild();
}
function loadBuild(setup){
 $('message').textContent='';
 $('mode').value=c.mode;$('boost').value=c.boost??'';
 controls(true,setup);ready();
}
function ready(){
 stop();pass=null;particles=[];autoWheelAngle=0;autoPitch=0;autoFlame=0;autoLastGear=1;
 updateTuneLink();
 $('title').textContent=name(M.CAR[c.car]);
 $('subtitle').textContent=M.code(c)+' · Ready to race';
 $('stats').replaceChildren();$('sample').textContent='Ready';
 $('nosBtn').hidden=!cachedSetup.hasNitrous;
 for(const id of ['read','phase','peakAccel','notice','build'])$(id).textContent='';
 compare();chart();renderStripAndTach(idleVisual());
}
function controls(reset,setup=R.setup(c)){
 cachedSetup=setup;
 $('nosBtn').hidden=!setup.hasNitrous;
 $('loaded').textContent=M.code(c)+' · '+c.parts.length+' parts · '+(c.mode==='protected'?'Protected':'Override');
 syncTune(setup,reset);
 const panel=$('parts');
 const opened=new Set([...panel.querySelectorAll('details[open]')].map(el=>el.dataset.group));
 panel.replaceChildren();
 const scope=p=>p.subcategory==='weight_reduction'?'weight_reduction:'+p.slot:
  ['single_turbo','multi_turbo','supercharger_kit'].includes(p.subcategory)?'induction':p.subcategory;
 const buckets=new Map();
 for(const p of M.D.parts){
  if(p.bench)continue;
  const key=scope(p);
  if(!buckets.has(key))buckets.set(key,[]);
  buckets.get(key).push(p);
 }
 for(const [group,types] of Object.entries({...groups,Other:''})){
  const section=document.createElement('details');
  section.dataset.group=group;section.open=opened.has(group);
  const title=document.createElement('summary');title.textContent=group;section.append(title);
  for(const [key,choices] of buckets){
   const listed=Object.values(groups).some(list=>choices.some(p=>list.split(' ').includes(p.subcategory)));
   if(group==='Other'?listed:!choices.some(p=>types.split(' ').includes(p.subcategory)))continue;
   const rest=c.parts.filter(id=>scope(M.byId[id])!==key);
   const current=c.parts.find(id=>scope(M.byId[id])===key);
   const sel=document.createElement('select');sel.dataset.slot=key;sel.id=key;
   sel.add(new Option('Factory / none',''));
   for(const p of choices.sort((a,b)=>a.tier-b.tier||a.price-b.price)){
    try{R.validate({...c,parts:[...rest,p.id]})}catch{continue}
    sel.add(new Option(p.name+' · $'+p.price.toLocaleString(),p.id));
   }
   if(sel.options.length===1)continue;
   sel.value=current||'';
   sel.onchange=()=>{
    const next={...c,parts:sel.value?[...rest,sel.value]:rest};
    try{checkParts(next)}catch(e){$('message').textContent=e.message;sel.value=current||'';return}
    c=next;$('message').textContent='';controls(false);ready();
    document.getElementById(key)?.focus({preventScroll:true});
   };
   const label=document.createElement('label');
   label.textContent=(key==='induction'?'Power adder':key.replaceAll('_',' ').replace(':',' · '));
   label.append(sel);section.append(label);
  }
  if(section.childElementCount>1)panel.append(section);
 }
}
function startRace(){
 stop();pass=null;particles=[];autoWheelAngle=0;autoPitch=0;autoFlame=0;autoLastGear=1;
 for(const id of ['message','stats','build','notice','read','phase','peakAccel'])$(id).replaceChildren();
 $('sample').textContent='Staging';
 $('subtitle').textContent=M.code(c)+' · Running';
 $('play').textContent='Abort pass';
 const launchRpm=Number($('launch').value);
 const iterator=R.stream(c,{launch:launchRpm,shiftAt:Number($('shift').value),surface:$('surface').value});
 const setup=R.setup(c);cachedSetup=setup;
 live={rows:[],caps:driveCaps(setup.x,c.mode),peakAccel:-Infinity,setup,launchRpm};compare();chart();
 const start=performance.now()+3000;
 lastAnimMs=performance.now();
 function tick(now){
  try{
   const dt=Math.min(.05,Math.max(.001,(now-lastAnimMs)/1000));lastAnimMs=now;
   const elapsed=(now-start)/1000;
   if(elapsed<0){
    $('sample').textContent='Launch in '+Math.ceil(-elapsed);
    const cd=-elapsed;
    const vis={
     phase:'tree',gear:1,maxGear:setup.gears.length,
     rpm:cd<1.6?setup.x.g.e.start+(launchRpm-setup.x.g.e.start)*(1-cd/1.6):setup.x.g.e.start,
     redline:setup.x.rpm,autoShift:setup.autoShift,twoStepRpm:launchRpm,
     mph:0,feet:0,time:0,stripTime:0,psi:0,tireTemp:85,tireGripFactor:1.04,
     smoke:0,pitchDeg:0,wheelAngle:0,flaming:cd<.25,shiftLight:'off',
     bulbs:{preStage:true,stage:true,amber1:cd<=2.1&&cd>1.4,amber2:cd<=1.4&&cd>.7,amber3:cd<=.7&&cd>0,green:false,red:false},
     callout:{text:'AUTO STAGING · '+Math.ceil(cd),tone:'amber'},reactionTime:null,foul:false,nosActive:false
    };
    renderStripAndTach(vis,dt);audio.update(vis,true);
    frame=requestAnimationFrame(tick);return;
   }
   while(!live.rows.length||live.rows.at(-1).time<elapsed){
    const step=iterator.next();
    if(step.done){finish(step.value);return}
    live.rows.push(step.value);
    live.peakAccel=Math.max(live.peakAccel,step.value.acceleration);
   }
   const r=live.rows.at(-1);
   if(r.gear>autoLastGear){autoFlame=.14;autoLastGear=r.gear}
   autoFlame=Math.max(0,autoFlame-dt);
   autoWheelAngle+=(r.mph*0.44704/0.33)*dt;
   const pitchCap=setup.hasWheelieBars?2.2:5.5;
   const targetP=Math.max(-1.4,Math.min(pitchCap,(r.acceleration/9.80665)*2.4-(r.status==='Shifting'?.8:0)));
   autoPitch+=(targetP-autoPitch)*(1-Math.exp(-dt*10));
   const smoke=r.status==='Grip limited'?.75:0;
   const vis={
    phase:'running',gear:r.gear,maxGear:setup.gears.length,rpm:r.rpm,
    redline:setup.x.rpm,autoShift:setup.autoShift,twoStepRpm:launchRpm,
    mph:r.mph,feet:r.feet,time:r.time,stripTime:r.time,psi:r.psi,
    tireTemp:85,tireGripFactor:1.04,smoke,pitchDeg:autoPitch,wheelAngle:autoWheelAngle,
    flaming:autoFlame>0,shiftLight:r.rpm>=setup.autoShift-120?'shift':r.rpm>=setup.autoShift-700?'warn':'off',
    bulbs:{preStage:true,stage:true,amber1:false,amber2:false,amber3:false,green:true,red:false},
    callout:r.status==='Grip limited'?{text:'WHEELSPIN',tone:'amber'}:null,reactionTime:0,foul:false,nosActive:false
   };
   renderStripAndTach(vis,dt);audio.update(vis,true);
   chart();frame=requestAnimationFrame(tick);
  }catch(e){fail(e)}
 }
 frame=requestAnimationFrame(tick);
}

// Interactive Pixel Car Racer driving session loop
function startPcr(modePhase){
 const prevTire=pcr&&pcr.snap&&pcr.snap.phase==='burnout'&&modePhase==='staged'?pcr.snap.tireTemp:30;
 if(pcr&&modePhase==='staged'&&pcr.snap.phase==='burnout'){
  pcr.session.stage();
  pcr.autoTreeAt=performance.now()+650;
  pcr.snap=pcr.session.snapshot();
  renderStripAndTach(pcrVisual(pcr.snap),.016);
  updatePedalClasses();
  return;
 }
 if(pcr&&modePhase==='staged'&&pcr.snap.phase==='staged'){
  pcr.autoTreeAt=null;
  pcr.session.startTree();
  pcr.snap=pcr.session.snapshot();
  renderStripAndTach(pcrVisual(pcr.snap),.016);
  updatePedalClasses();
  return;
 }
 stop();pass=null;particles=[];
 for(const id of ['message','stats','build','notice','read','phase','peakAccel'])$(id).replaceChildren();
 const controlMode=$('driveMode').value,treeMode=$('treeMode').value;
 const session=R.createSession(c,{
  controlMode,treeMode,surface:$('surface').value,
  launch:Number($('launch').value),startPhase:modePhase==='burnout'?'burnout':'staged',tireTemp:prevTire
 });
 cachedSetup=session.chassis;
 pcr={
  session,caps:driveCaps(session.chassis.x,c.mode),peakAccel:0,
  autoTreeAt:modePhase==='staged'?performance.now()+650:null,
  snap:session.snapshot()
 };
 $('subtitle').textContent=M.code(c)+' · Manual PCR ('+(controlMode==='clutch'?'Clutch':'Tap-Shift')+')';
 $('sample').textContent=modePhase==='burnout'?'Burnout box — hold GAS to heat tires':'Staged — get ready for the tree';
 $('pcrStopBtn').hidden=false;
 compare();chart();
 updatePedalClasses();
 renderStripAndTach(pcrVisual(pcr.snap),.016);
 lastAnimMs=performance.now();traceStamp=lastAnimMs;
 function loop(now){
  if(!pcr)return;
  try{
   const dt=Math.min(.05,Math.max(.001,(now-lastAnimMs)/1000));lastAnimMs=now;
   if(pcr.autoTreeAt&&now>=pcr.autoTreeAt&&pcr.snap.phase==='staged'){
    pcr.autoTreeAt=null;
    pcr.session.startTree();
   }
   const snap=pcr.session.step(dt,inp);
   pcr.snap=snap;
   const vis=pcrVisual(snap);
   renderStripAndTach(vis,dt);
   audio.update(vis,true);
   updatePedalClasses();
   if(snap.row&&snap.row.acceleration>pcr.peakAccel)pcr.peakAccel=snap.row.acceleration;
   if(snap.phase==='running'&&now-traceStamp>50){
    traceStamp=now;
    live={rows:snap.rows,caps:pcr.caps,peakAccel:pcr.peakAccel};
    chart();
   }else if(snap.phase!=='running'){
    $('sample').textContent=snap.phase==='burnout'
     ?'Burnout · Tires '+Math.round(snap.tireTemp)+'°C ('+tireBand(snap.tireTemp).label+')'
     :snap.phase==='tree'?'Christmas tree · '+(snap.controlMode==='clutch'?'Release CLUTCH on Green':'Tap SHIFT + on Green')
     :'Staged · Hold GAS'+(snap.controlMode==='clutch'?' + CLUTCH':'');
   }
   if(snap.finished){
    live={rows:snap.result.rows,caps:pcr.caps,peakAccel:snap.result.peakAccel};
    finish(snap.result);
    return;
   }
   frame=requestAnimationFrame(loop);
  }catch(e){fail(e)}
 }
 frame=requestAnimationFrame(loop);
}
function pcrVisual(s){
 return {
  phase:s.phase,gear:s.gear,maxGear:s.maxGear,rpm:s.rpm,redline:s.redline,
  autoShift:s.autoShift,twoStepRpm:s.twoStepRpm,mph:s.mph,feet:s.feet,
  time:s.time,stripTime:s.stripTime,psi:s.row?s.row.psi:0,
  tireTemp:s.tireTemp,tireGripFactor:s.tireGripFactor,smoke:s.smoke,
  pitchDeg:s.pitchDeg,wheelAngle:s.wheelAngle,flaming:s.flaming,
  shiftLight:s.shiftLight,bulbs:s.bulbs,callout:s.callout,
  reactionTime:s.reactionTime,foul:s.foul,nosActive:s.hasNitrous&&inp.nitrous&&s.phase==='running'&&inp.throttle>.85,
  bottlePct:s.bottlePct
 };
}
function idleVisual(){
 const s=cachedSetup||R.setup(c);
 const isClutch=$('driveMode').value==='clutch';
 const last=pass?pass.rows.at(-1):null;
 if(pass&&last){
  return {
   phase:'finished',gear:last.gear,maxGear:s.gears.length,rpm:last.rpm,redline:s.x.rpm,
   autoShift:s.autoShift,twoStepRpm:Number($('launch').value)||s.autoLaunch,
   mph:pass.trap||last.mph,feet:1320,time:pass.rawEt||last.time,stripTime:pass.et||last.time,
   psi:last.psi,tireTemp:pass.tireTempLaunch||85,tireGripFactor:R.tireGripFactor(pass.tireTempLaunch||85),
   smoke:0,pitchDeg:0,wheelAngle:autoWheelAngle,flaming:false,shiftLight:'off',
   bulbs:{preStage:true,stage:true,amber1:false,amber2:false,amber3:false,green:!pass.foul,red:!!pass.foul},
   callout:pass.foul?{text:'RED LIGHT FOUL · '+fmt(pass.et,3)+' s',tone:'hot'}:
    pass.et!=null?{text:'FINISH · '+fmt(pass.et,3)+' s @ '+fmt(pass.trap,1)+' mph',tone:'mint'}:null,
   reactionTime:pass.reactionTime??null,foul:!!pass.foul,nosActive:false
  };
 }
 return {
  phase:'idle',gear:isClutch?1:0,maxGear:s.gears.length,rpm:s.x.g.e.start,redline:s.x.rpm,
  autoShift:s.autoShift,twoStepRpm:Number($('launch').value)||s.autoLaunch,
  mph:0,feet:0,time:0,stripTime:0,psi:0,tireTemp:30,tireGripFactor:R.tireGripFactor(30),
  smoke:0,pitchDeg:0,wheelAngle:0,flaming:false,shiftLight:'off',
  bulbs:{preStage:false,stage:false,amber1:false,amber2:false,amber3:false,green:false,red:false},
  callout:null,reactionTime:null,foul:false,nosActive:false
 };
}
function tireBand(temp){
 if(temp>=75&&temp<=105)return {label:'Optimal',color:mint};
 if(temp>115)return {label:'Overheated',color:hot};
 if(temp>=62)return {label:'Warm',color:amber};
 return {label:'Cold',color:'#8ba0b2'};
}

function finish(result){
 const peakAccel=live?live.peakAccel:(result.peakAccel||0);
 const caps=live?live.caps:driveCaps(result.chassis.x,c.mode);
 stop();
 try{
  pass={...result,peakAccel,caps};
  $('message').textContent='';$('results').hidden=false;
  const {x,car,drive,mass,gears,final,shift}=pass.chassis;
  $('title').textContent=name(car);
  $('subtitle').textContent=drive+' · '+M.code(c)+' · '+$('surface').selectedOptions[0].text+(pass.interactive?' · Manual PCR':'');
  $('stats').innerHTML=metric('¼ mile · s',pass.et==null?'DNF':fmt(pass.et,3))+metric('Trap · mph',fmt(pass.trap,1))+
   metric('Dyno · crank hp',fmt(x.crankHp))+metric('Dyno · whp (locked)',fmt(x.wheelHp));
  const sets=c.sets===false?[]:Object.values(M.setsOf(c)).filter(s=>s.done).map(s=>s.name);
  const combos=c.combos===false?[]:M.combosOf(c).filter(s=>s.done).map(s=>s.name);
  const notes=[
   'Crank peak at '+x.o.peakHpRpm+' rpm · '+fmt(x.hp)+' hp after torque caps · '+fmt(x.efficiency*100)+'% drive efficiency.',
   fmt(mass/.45359237)+' lb · '+gears.map(r=>fmt(r,2)).join(' / ')+' · final '+fmt(final,2)+' · '+fmt(shift*1000)+' ms shifts.',
   'Active sets and combos · '+([...sets,...combos].join(', ')||'None'),
   'Selected parts · '+(c.parts.map(id=>M.byId[id].name).join(', ')||'Stock'),
   ...pass.shifts.map(s=>fmt(s.time,2)+' s · gear '+s.gear+' · '+fmt(s.from)+' → '+fmt(s.to)+' rpm'+(s.grade?' · '+s.grade:''))
  ];
  $('build').textContent=tuneSummary(pass.config.tune);
  for(const note of notes){const p=document.createElement('p');p.textContent=note;$('build').append(p)}
  compare();chart();renderStripAndTach(idleVisual());
 }catch(e){fail(e)}
}
function diagnostics(){
 const notice=$('notice');notice.replaceChildren();
 if(!pass){
  $('build').textContent=notice.textContent=tuneSummary(c.tune);
  return;
 }
 const {x,mass,roll,warnings}=pass.chassis;
 const list=document.createElement('ul');
 const add=(message,warning=false)=>{
  const item=document.createElement('li');item.textContent=message;
  if(warning)item.className='warning';
  list.append(item);
 };
 if(pass.config.tune)add(tuneSummary(pass.config.tune));
 if(pass.interactive){
  if(pass.foul)add('Red light foul · launched '+fmt(Math.abs(pass.reactionTime),3)+' s before Green.',true);
  else if(pass.reactionTime!=null)add('Reaction time · '+fmt(pass.reactionTime,3)+' s'+(pass.reactionTime<=.06?' (razor sharp tree!)':''));
  if(pass.tireTempLaunch!=null){
   const gMult=R.tireGripFactor(pass.tireTempLaunch),pct=Math.round((gMult-1)*100);
   const band=tireBand(pass.tireTempLaunch).label;
   add('Launch tires · '+Math.round(pass.tireTempLaunch)+'°C · '+band+' ('+(pct>=0?'+':'')+pct+'% grip)'+(pass.tireTempLaunch<65?' — use Burnout first to hook harder':''),pass.tireTempLaunch<60||pass.tireTempLaunch>118);
  }
  if(pass.shiftGrades&&pass.shiftGrades.length){
   const counts={};for(const gr of pass.shiftGrades)counts[gr]=(counts[gr]||0)+1;
   const summary=Object.entries(counts).map(([k,v])=>v+' '+k).join(', ');
   add('Manual shifts · '+summary,!!(counts.grind||counts.late));
  }
 }
 if(pass.et==null)add('Did not finish within 40 seconds.',true);
 if(pass.capTime>0){
  add('Torque capped · '+pass.caps+' · '+fmt(x.hold)+' lb-ft for '+fmt(pass.capTime,2)+' s',true);
  if(pass.config.mode==='override')add('Override leaves only clutch slip active.');
 }
 if(pass.gripTime>0)add('Grip limited for '+fmt(pass.gripTime,2)+' s.');
 if(pin&&pass!==pin){
  if(pass.et!=null&&pin.et!=null&&pass.et>pin.et){
   const heavier=Math.round((mass-pin.chassis.mass)/.45359237);
   const extraShifts=pass.shifts.length-pin.shifts.length;
   const changes=[];
   if(heavier>0)changes.push('+'+heavier+' lb heavier');
   if(extraShifts>0)changes.push('+'+extraShifts+(extraShifts===1?' shift':' shifts'));
   if(changes.length)add('Compared with pin · '+changes.join(' · '));
   if(pass.gripTime===0&&roll>pin.chassis.roll&&x.g.one('tire')){
    add('More tire rolling drag with no grip limit. Try a lower-resistance tire.');
   }
  }
  const sameCrank=fmt(x.crankHp)===fmt(pin.chassis.x.crankHp),sameWheel=fmt(x.wheelHp)===fmt(pin.chassis.x.wheelHp);
  if(sameCrank&&sameWheel)add('Peak dyno power matches the pin at the crank and wheels.');
  else if(sameCrank)add('Peak dyno crank hp matches the pin.');
  else if(sameWheel)add('Peak dyno wheel hp matches the pin.');
 }
 for(const warning of new Set(warnings))add(warning,true);
 if(x.action!=='none'){
  const part=ImpactLab.LABEL[x.limit?.k||x.w?.k];
  const action=x.shotOff?'Nitrous disabled':engineActions[x.action];
  add(action+(part?' · '+part:''),true);
 }
 if(x.creepPsi>0)add('Wastegate overshoot · +'+fmt(x.creepPsi,1)+' psi past target (judged at '+fmt(x.effectiveBoost,1)+' psi; fit a larger wastegate).',true);
 for(const flag of Object.keys(x.o.events))add('Dyno · '+flag,true);
 if(pass.peakLoad>1.001)add(ImpactLab.LABEL[pass.peakKey]+' reached '+fmt(pass.peakLoad*100)+'% load in the live run.',true);
 if(!list.childElementCount)add('No grip or torque limit during this pass.');
 const title=document.createElement('h3');title.textContent='Run diagnostics';
 notice.append(title,list);
}
function compare(){
 $('pin').disabled=!!live||!!pcr||(!pass&&!pin);
 $('pin').textContent=pin?'Clear pin':'Pin run';
 $('pinned').textContent=pin?'Pinned · '+name(pin.chassis.car)+' · '+fmt(pin.chassis.x.crankHp)+' hp · '+pin.surface+(pin.interactive?' · Manual':'')+' · '+fmt(pin.et,3)+' s (raw '+fmt(pin.rawEt,3)+' s)':'';
 const clocks=[];
 if((pass&&pass.interactive)||(pin&&pin.interactive)){
  clocks.push(['Driver · PCR manual',[
   ['Reaction (s)',v=>v.interactive?v.reactionTime:null],
   ['Launch tire (°C)',v=>v.interactive?v.tireTempLaunch:null,true]
  ]]);
 }
 clocks.push(
  ['Strip clock · after 1 ft rollout',[
   ['60 ft',v=>v.times[60]],['330 ft',v=>v.times[330]],['⅛ mile',v=>v.times[660]],['⅛ mph',v=>v.eighthTrap,true],
   ['1,000 ft',v=>v.times[1000]],['¼ mile',v=>v.et],['¼ mph',v=>v.trap,true],['0–60 mph',v=>v.zero60]
  ]],
  ['Raw clock · from launch',[
   ['1 ft rollout',v=>v.rollout],['60 ft',v=>v.rawTimes[60]],['¼ mile',v=>v.rawEt],['0–60 mph',v=>v.rawZero60]
  ]]
 );
 $('slip').innerHTML=clocks.map(([clock,splits])=>
  '<tr class="slip-group"><th colspan="4">'+clock+'</th></tr>'+splits.map(([label,get,speed=false])=>{
   const a=pass?get(pass):null,b=pin?get(pin):null,d=speed?1:3;
   const delta=a==null||b==null?null:Number((a-b).toFixed(d));
   const color=!delta?'':(delta>0)===speed?'mint':'hot';
   const aText=label==='Reaction (s)'&&pass?.foul?'FOUL '+fmt(a,d):fmt(a,d);
   const bText=label==='Reaction (s)'&&pin?.foul?'FOUL '+fmt(b,d):fmt(b,d);
   return '<tr><th scope="row">'+label+'</th><td>'+aText+'</td><td>'+bText+'</td><td class="'+color+'">'+(delta>0?'+':'')+fmt(delta,d)+'</td></tr>';
  }).join('')
 ).join('');
 diagnostics();
}

// Drag Strip + Tachometer Canvas Rendering (no gradients -> works cleanly in minimal Proxy contexts too)
const stripCanvas=$('strip'),sctx=stripCanvas.getContext('2d');
const tachCanvas=$('tach'),tctx=tachCanvas.getContext('2d');
function renderStripAndTach(vis,dt=.016){
 // Update readout tiles
 $('pcrGear').textContent=vis.gear===0?'N':String(vis.gear);
 $('pcrMph').textContent=fmt(vis.mph,1)+' mph';
 $('pcrBoost').textContent=fmt(vis.psi,1)+' psi';
 const tb=tireBand(vis.tireTemp);
 $('pcrTire').textContent=Math.round(vis.tireTemp)+'°C · '+tb.label;
 $('pcrTire').style.color=tb.color;
 if(cachedSetup?.hasNitrous&&vis.bottlePct!=null){
  $('nosBtn').textContent='NITROUS · '+Math.round(vis.bottlePct*100)+'%';
 }
 drawStrip(vis,dt);
 drawTach(vis);
}
function drawStrip(vis,dt){
 const w=stripCanvas.clientWidth||340,h=stripCanvas.clientHeight||168,dpr=devicePixelRatio||1;
 stripCanvas.width=w*dpr;stripCanvas.height=h*dpr;sctx.scale(dpr,dpr);
 const setup=cachedSetup||R.setup(c);
 const scale=Math.max(.64,Math.min(1,w/520));
 const pxPerFt=6.2*scale;
 const roadY=h-30,wallY=h-76;
 const carXBase=Math.min(w*.28,130);
 const camFt=Math.max(0,vis.feet-14);
 const xOf=ft=>carXBase+(ft-camFt)*pxPerFt;

 // Night sky + horizon band
 sctx.fillStyle='#0a1118';sctx.fillRect(0,0,w,wallY);
 sctx.fillStyle='#101b25';sctx.fillRect(0,wallY-24,w,24);

 // Parallax stadium light poles
 const poleSpace=120;
 const firstPole=Math.floor((camFt*.5)/poleSpace)*poleSpace;
 for(let pf=firstPole;pf<=firstPole+poleSpace*6;pf+=poleSpace){
  const px=carXBase+(pf-camFt*.5)*pxPerFt;
  if(px<-20||px>w+20)continue;
  sctx.fillStyle='#1f2e3a';sctx.fillRect(px-1.5,14,3,wallY-14);
  sctx.fillStyle='#354959';sctx.fillRect(px-10,12,20,5);
  sctx.fillStyle='#ffe8b3';sctx.fillRect(px-8,17,16,3);
 }

 // Track barrier wall with speed-cue blocks
 sctx.fillStyle='#192530';sctx.fillRect(0,wallY,w,12);
 const segFt=18,segStart=Math.floor(camFt/segFt)*segFt;
 for(let sf=segStart;sf<camFt+w/pxPerFt+segFt;sf+=segFt){
  const sx=xOf(sf);
  if(Math.round(sf/segFt)%2===0){sctx.fillStyle='#243544';sctx.fillRect(sx,wallY+2,segFt*pxPerFt*.55,8)}
 }
 sctx.fillStyle='#2b3d4c';sctx.fillRect(0,wallY+12,w,2);

 // Asphalt surface
 sctx.fillStyle='#131a21';sctx.fillRect(0,wallY+14,w,h-(wallY+14));
 sctx.fillStyle='#1b242d';sctx.fillRect(0,roadY+2,w,h-(roadY+2));
 sctx.fillStyle='#3a4c5b';sctx.fillRect(0,roadY+1,w,1.5);

 // Lane dashes
 sctx.fillStyle='#2b3945';
 const dashSpace=24,dStart=Math.floor(camFt/dashSpace)*dashSpace;
 for(let df=dStart;df<camFt+w/pxPerFt+dashSpace;df+=dashSpace){
  sctx.fillRect(xOf(df),roadY-14,10*scale,2);
 }

 // Distance markers & ¼-mile checkered finish gantry
 const marks=[[0,'START'],[60,'60 FT'],[330,'330'],[660,'⅛ MI'],[1000,'1000'],[1320,'¼ MI']];
 sctx.font='700 '+Math.round(10*scale+1)+'px system-ui';sctx.textAlign='center';
 for(const [ft,lbl] of marks){
  const mx=xOf(ft);
  if(mx<-40||mx>w+40)continue;
  if(ft===0){
   sctx.fillStyle='#ff8053';sctx.fillRect(mx,wallY+14,2,roadY-wallY-12);
  }else if(ft===1320){
   // Checkered finish gantry
   for(let row=0;row<6;row++){
    sctx.fillStyle=row%2===0?'#f2f5f6':'#141e26';
    sctx.fillRect(mx-3,wallY+14+row*7,6,7);
   }
   sctx.fillStyle=mint;sctx.fillRect(mx-1,26,2,wallY-26);
   sctx.fillStyle='#16232d';sctx.fillRect(mx-22,22,44,16);
   sctx.strokeStyle=mint;sctx.strokeRect(mx-22,22,44,16);
   sctx.fillStyle=mint;sctx.fillText(lbl,mx,34);
  }else{
   sctx.fillStyle='#2a3b48';sctx.fillRect(mx,wallY+14,1.5,roadY-wallY-13);
   sctx.fillStyle='#16222c';sctx.fillRect(mx-18,wallY-16,36,14);
   sctx.fillStyle='#9eb0be';sctx.fillText(lbl,mx,wallY-6);
  }
 }

 // Update & draw tire smoke particles
 const carX=xOf(vis.feet);
 const rearWheelX=carX-24*scale,frontWheelX=carX+26*scale;
 if(vis.smoke>.06){
  const spawnAt=wx=>{
   if(particles.length<65)particles.push({
    x:wx+(Math.random()-.5)*6,y:roadY-2,
    vx:-(28+vis.mph*1.4+Math.random()*26),vy:-(10+Math.random()*22),
    r:(4+Math.random()*4)*scale,life:1
   });
  };
  if(setup.drive!=='FWD')spawnAt(rearWheelX);
  if(setup.drive!=='RWD')spawnAt(frontWheelX);
 }
 for(let i=particles.length-1;i>=0;i--){
  const p=particles[i];
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=14*dt*scale;p.life-=dt*1.5;
  if(p.life<=0){particles.splice(i,1);continue}
  sctx.globalAlpha=Math.max(0,p.life*.42);
  sctx.fillStyle='#cfd9e2';
  sctx.beginPath();sctx.arc(p.x,p.y,p.r,0,Math.PI*2);sctx.fill();
 }
 sctx.globalAlpha=1;

 // Draw side-profile car with live chassis pitch around rear tire contact patch
 const bodyCol=carColor(c.car);
 const wheelR=10.5*scale;
 sctx.save();
 sctx.translate(rearWheelX,roadY);
 sctx.rotate(-(vis.pitchDeg||0)*Math.PI/180);
 // Wheelie bars when installed!
 if(setup.hasWheelieBars){
  sctx.strokeStyle='#a8bac8';sctx.lineWidth=2*scale;
  sctx.beginPath();sctx.moveTo(-12*scale,-10*scale);sctx.lineTo(-34*scale,-3.5*scale);
  sctx.moveTo(-8*scale,-15*scale);sctx.lineTo(-34*scale,-3.5*scale);sctx.stroke();
  sctx.fillStyle='#edbd77';sctx.beginPath();sctx.arc(-35*scale,-3.5*scale,3*scale,0,Math.PI*2);sctx.fill();
 }
 // Exhaust backfire flame / nitrous burst
 if(vis.flaming||vis.nosActive){
  const flen=(14+Math.random()*14)*scale;
  sctx.fillStyle=vis.nosActive?cyan:hot;
  sctx.beginPath();
  sctx.moveTo(-19*scale,-9*scale);
  sctx.lineTo(-19*scale-flen,-12*scale);
  sctx.lineTo(-19*scale-flen*.75,-6*scale);
  sctx.closePath();sctx.fill();
  sctx.fillStyle='#fff3c4';
  sctx.beginPath();
  sctx.moveTo(-19*scale,-9*scale);
  sctx.lineTo(-19*scale-flen*.5,-10.5*scale);
  sctx.lineTo(-19*scale-flen*.4,-7.5*scale);
  sctx.closePath();sctx.fill();
 }
 // Shadow under car
 sctx.fillStyle='#080d12';sctx.fillRect(-19*scale,-5*scale,90*scale,5*scale);
 // Lower body chassis
 sctx.fillStyle=bodyCol;
 sctx.beginPath();
 sctx.moveTo(-20*scale,-9*scale);
 sctx.lineTo(-18*scale,-22*scale);
 sctx.lineTo(-4*scale,-24*scale);
 sctx.lineTo(12*scale,-34*scale); // roof rear
 sctx.lineTo(36*scale,-34*scale); // roof front
 sctx.lineTo(50*scale,-23*scale); // hood base
 sctx.lineTo(71*scale,-20*scale); // nose
 sctx.lineTo(73*scale,-10*scale);
 sctx.lineTo(-20*scale,-9*scale);
 sctx.closePath();sctx.fill();
 // Cabin glass
 sctx.fillStyle='#13222e';
 sctx.beginPath();
 sctx.moveTo(2*scale,-23*scale);
 sctx.lineTo(14*scale,-31.5*scale);
 sctx.lineTo(35*scale,-31.5*scale);
 sctx.lineTo(46*scale,-23*scale);
 sctx.closePath();sctx.fill();
 // Rear wing on strong builds
 if(setup.x.crankHp>520){
  sctx.fillStyle='#1c2a35';
  sctx.fillRect(-18*scale,-28*scale,3*scale,7*scale);
  sctx.fillRect(-23*scale,-30*scale,13*scale,3*scale);
 }
 // Blower scoop / intercooler visual cue
 if(setup.x.g.one('supercharger_kit')){
  sctx.fillStyle='#cfd9e2';sctx.fillRect(52*scale,-27*scale,12*scale,5*scale);
  sctx.fillStyle='#ff8053';sctx.fillRect(62*scale,-26*scale,3*scale,3*scale);
 }
 if(setup.x.g.one('intercooler')||setup.x.g.one('single_turbo')||setup.x.g.one('multi_turbo')){
  sctx.fillStyle='#b8cad8';sctx.fillRect(68*scale,-16*scale,4*scale,5*scale);
 }
 // Headlight & brake/taillight
 sctx.fillStyle='#fff4cc';sctx.fillRect(69*scale,-19*scale,4*scale,3.5*scale);
 sctx.fillStyle=inp.brake?'#ff3b3b':'#a83232';sctx.fillRect(-20*scale,-20*scale,3.5*scale,4.5*scale);
 // Spinning wheels (rear at x=0, front at x=50*scale)
 for(const wx of [0,50*scale]){
  sctx.fillStyle='#0c1116';sctx.beginPath();sctx.arc(wx,-wheelR,wheelR,0,Math.PI*2);sctx.fill();
  sctx.strokeStyle='#435362';sctx.lineWidth=1.5*scale;sctx.stroke();
  sctx.fillStyle='#96a9b8';sctx.beginPath();sctx.arc(wx,-wheelR,wheelR*.56,0,Math.PI*2);sctx.fill();
  sctx.strokeStyle='#141e26';sctx.lineWidth=1.6*scale;
  for(let sp=0;sp<5;sp++){
   const a=vis.wheelAngle+sp*(Math.PI*2/5);
   sctx.beginPath();sctx.moveTo(wx,-wheelR);
   sctx.lineTo(wx+Math.cos(a)*wheelR*.54,-wheelR+Math.sin(a)*wheelR*.54);sctx.stroke();
  }
 }
 sctx.restore();

 // Christmas Tree HUD overlay (always clear on staging/tree/launch)
 if(vis.phase!=='running'||vis.feet<110){
  const tx=w-42,ty=30;
  sctx.fillStyle='#101921';sctx.fillRect(tx-15,ty,30,114);
  sctx.strokeStyle='#31404c';sctx.lineWidth=1;sctx.strokeRect(tx-15,ty,30,114);
  const b=vis.bulbs||{};
  const lamps=[
   [ty+11,b.preStage,'#f2f5f6',4],
   [ty+23,b.stage,'#f2f5f6',4],
   [ty+41,b.amber1,amber,6],
   [ty+57,b.amber2,amber,6],
   [ty+73,b.amber3,amber,6],
   [ty+91,b.green,'#38e89e',6.5],
   [ty+106,b.red,'#ff4d4d',5.5]
  ];
  for(const [ly,lit,col,r] of lamps){
   if(lit){sctx.globalAlpha=.3;sctx.fillStyle=col;sctx.beginPath();sctx.arc(tx,ly,r+4,0,Math.PI*2);sctx.fill();sctx.globalAlpha=1}
   sctx.fillStyle=lit?col:'#202d38';
   sctx.beginPath();sctx.arc(tx,ly,r,0,Math.PI*2);sctx.fill();
  }
 }

 // Top-left strip clock / phase badge
 sctx.fillStyle='#0c141c';sctx.fillRect(8,8,150,24);
 sctx.strokeStyle='#2b3c4a';sctx.lineWidth=1;sctx.strokeRect(8,8,150,24);
 sctx.font='700 12px system-ui';sctx.textAlign='left';
 let clockText='READY · 0.000 s',clockCol='#f2f5f6';
 if(vis.phase==='burnout'){clockText='BURNOUT · '+Math.round(vis.tireTemp)+'°C';clockCol=amber}
 else if(vis.phase==='staged'){clockText='STAGED';clockCol=mint}
 else if(vis.phase==='tree'){clockText='TREE · WATCH LIGHTS';clockCol=amber}
 else if(vis.phase==='running'||vis.phase==='finished'){
  clockText=fmt(vis.stripTime,3)+' s'+(vis.foul?' · FOUL':vis.reactionTime!=null?' · RT '+fmt(vis.reactionTime,3):'');
  clockCol=vis.foul?hot:mint;
 }
 sctx.fillStyle=clockCol;sctx.fillText(clockText,15,24);

 // Top-right distance progress bar
 const barW=Math.min(130,w*.32),bx=w-barW-8;
 sctx.fillStyle='#0c141c';sctx.fillRect(bx,8,barW,16);
 sctx.strokeStyle='#2b3c4a';sctx.strokeRect(bx,8,barW,16);
 const prog=Math.max(0,Math.min(1,vis.feet/1320));
 sctx.fillStyle=mint;sctx.fillRect(bx+2,10,(barW-4)*prog,12);
 sctx.fillStyle='#f2f5f6';sctx.font='700 10px system-ui';sctx.textAlign='center';
 sctx.fillText(Math.round(vis.feet)+' / 1320 ft',bx+barW/2,20);

 // Center callout banner
 if(vis.callout&&vis.callout.text){
  const col=vis.callout.tone==='hot'?hot:vis.callout.tone==='amber'?amber:mint;
  sctx.font='700 12px system-ui';sctx.textAlign='center';
  const tw=Math.min(w-24,Math.max(150,vis.callout.text.length*7.4+22));
  const cx=(w-tw)/2,cy=38;
  sctx.fillStyle='#0c151e';sctx.fillRect(cx,cy,tw,24);
  sctx.strokeStyle=col;sctx.lineWidth=1.5;sctx.strokeRect(cx,cy,tw,24);
  sctx.fillStyle=col;sctx.fillText(vis.callout.text,w/2,cy+16);
 }

 // Burnout sweet-spot tire temperature gauge (75-105 °C target zone)
 if(vis.phase==='burnout'){
  const gx=12,gy=68,gw=Math.min(180,w*.48),gh=12;
  sctx.fillStyle='#0c141c';sctx.fillRect(gx,gy,gw,gh);
  sctx.strokeStyle='#2b3c4a';sctx.lineWidth=1;sctx.strokeRect(gx,gy,gw,gh);
  const pos=t=>gx+Math.max(0,Math.min(1,(t-20)/140))*gw;
  // Highlight 75-105 °C mint target band
  sctx.fillStyle='#194238';sctx.fillRect(pos(75),gy+1,pos(105)-pos(75),gh-2);
  // Fill current tire temp
  const tb=tireBand(vis.tireTemp);
  sctx.fillStyle=tb.color;sctx.fillRect(gx+1,gy+2,Math.max(2,pos(vis.tireTemp)-gx-1),gh-4);
  sctx.font='700 10px system-ui';sctx.textAlign='left';sctx.fillStyle=tb.color;
  sctx.fillText('TIRE HEAT · '+Math.round(vis.tireTemp)+'°C ('+tb.label+')',gx,gy-4);
 }
}

function drawTach(vis){
 const w=tachCanvas.clientWidth||340,h=tachCanvas.clientHeight||52,dpr=devicePixelRatio||1;
 tachCanvas.width=w*dpr;tachCanvas.height=h*dpr;tctx.scale(dpr,dpr);
 tctx.fillStyle='#0b1218';tctx.fillRect(0,0,w,h);
 const maxRpm=Math.max(5000,vis.redline+300);
 const pct=Math.max(0,Math.min(1,vis.rpm/maxRpm));

 // Top 10 shift-light LEDs
 const leds=10,pad=8,gap=4,ledW=(w-pad*2-gap*(leds-1))/leds;
 const startRpm=vis.autoShift*.62;
 const span=Math.max(500,vis.autoShift-startRpm);
 const litCount=vis.rpm<=startRpm?0:Math.ceil(((vis.rpm-startRpm)/span)*leds);
 const flash=vis.shiftLight==='shift'||vis.shiftLight==='limiter';
 for(let i=0;i<leds;i++){
  const lx=pad+i*(ledW+gap);
  const col=i<4?mint:i<7?amber:hot;
  const isLit=flash||i<litCount;
  tctx.fillStyle=isLit?(vis.shiftLight==='limiter'?'#ff4040':col):'#1c2832';
  tctx.fillRect(lx,6,ledW,10);
 }

 // RPM bar
 const by=22,bh=h-28,bw=w-pad*2;
 tctx.fillStyle='#141f29';tctx.fillRect(pad,by,bw,bh);
 // Redline zone shading
 const redX=pad+(Math.max(0,vis.redline-400)/maxRpm)*bw;
 tctx.fillStyle='#331a1a';tctx.fillRect(redX,by,pad+bw-redX,bh);
 // Fill bar
 tctx.fillStyle=vis.shiftLight==='limiter'?'#ff4040':vis.shiftLight==='shift'?hot:vis.shiftLight==='warn'?amber:mint;
 tctx.fillRect(pad,by,bw*pct,bh);
 // 2-step launch marker (amber) & Optimal shift marker (mint)
 const twoX=pad+(vis.twoStepRpm/maxRpm)*bw;
 const optX=pad+(vis.autoShift/maxRpm)*bw;
 tctx.fillStyle=amber;tctx.fillRect(twoX-1,by-2,2,bh+4);
 tctx.fillStyle='#f2f5f6';tctx.fillRect(optX-1,by-2,2,bh+4);
 // RPM text
 tctx.font='700 13px system-ui';tctx.textAlign='left';tctx.fillStyle='#f2f5f6';
 tctx.fillText(Math.round(vis.rpm)+' RPM',pad+6,by+bh-6);
 tctx.textAlign='right';tctx.fillStyle='#a6b3be';
 tctx.fillText('Shift '+Math.round(vis.autoShift)+' · Red '+Math.round(vis.redline),pad+bw-6,by+bh-6);
}

const canvas=$('trace'),ctx=canvas.getContext('2d');
function chart(){
 const current=live||pass;
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio||1;
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
 const key=$('channel').value,power=key==='power',series=power?['crankHp','wheelHp']:[key];
 $('legend').innerHTML=(power?'<span class="hot">Crank hp</span> · <span class="mint">Road whp</span>':'<span class="mint">Current</span>')+(pin?' · Dashed = pinned':'')+' · Seconds from launch';
 const end=Math.max(1,current?.rows.at(-1)?.time||0,pin?.rows.at(-1)?.time||0);
 let top=1;
 for(const v of [current,pin])if(v)for(const r of v.rows)for(const k of series)top=Math.max(top,r[k]);
 const unit=top>2000?1000:top>100?50:5;
 top=Math.ceil(top/unit)*unit;
 const X=t=>40+t/end*(w-56),Y=n=>h-22-n/top*(h-40);
 ctx.font='11px system-ui';ctx.fillStyle='#afbdc9';ctx.textAlign='right';ctx.strokeStyle='#32404b';
 for(let i=0;i<=4;i++){
  const n=i*top/4;ctx.fillText(fmt(n,top<30?1:0),34,Y(n)+4);
  ctx.beginPath();ctx.moveTo(40,Y(n));ctx.lineTo(w-16,Y(n));ctx.stroke();
 }
 ctx.textAlign='center';
 for(let i=0;i<=4;i++)ctx.fillText(fmt(i*end/4,1),X(i*end/4),h-4);
 for(const v of [pin,current])if(v)for(const k of series){
  ctx.strokeStyle=k==='crankHp'?hot:mint;ctx.lineWidth=v===pin?1.6:2;
  ctx.setLineDash(v===pin?[4,4]:[]);ctx.globalAlpha=v===pin ? .55 : 1;ctx.beginPath();
  for(const r of v.rows)ctx.lineTo(X(r.time),Y(r[k]));
  ctx.stroke();
 }
 ctx.globalAlpha=1;ctx.setLineDash([]);
 const r=current?.rows.at(-1);
 if(!r)return;
 $('sample').textContent=fmt(r.time,3)+' s · '+fmt(r.feet)+' ft · Gear '+r.gear;
 $('phase').textContent=r.status==='Torque capped'?'Torque capped · '+current.caps:r.status;
 $('peakAccel').textContent='Peak '+fmt(current.peakAccel/9.80665,2)+' g';
 $('read').innerHTML=[['Speed · mph',r.mph,1],['RPM',r.rpm],['Boost · psi',r.psi,1],['Accel · g',r.acceleration/9.80665,2],['Crank · hp',r.crankHp],['Crank · lb-ft',r.crankTq],['Road · whp',r.wheelHp],['Wheel · lb-ft',r.wheelTq]].map(([k,v,d])=>metric(k,fmt(v,d))).join('');
}

// Multi-touch pedal bindings (guarded for fake DOM compatibility)
function bindHold(el,role){
 if(!el||!el.addEventListener)return;
 const down=e=>{
  if(e.preventDefault)e.preventDefault();
  if(el.setPointerCapture&&e.pointerId!=null)try{el.setPointerCapture(e.pointerId)}catch{}
  touchHolds.set(e.pointerId??role,role);
  if(audio.on)audio.ensure();
  syncInputs();
 };
 const up=e=>{
  touchHolds.delete(e.pointerId??role);
  syncInputs();
 };
 el.addEventListener('pointerdown',down);
 el.addEventListener('pointerup',up);
 el.addEventListener('pointercancel',up);
 el.addEventListener('lostpointercapture',up);
}
bindHold($('gasBtn'),'gas');
bindHold($('clutchBtn'),'clutch');
bindHold($('nosBtn'),'nos');

function doShift(dir){
 if(!pcr)return;
 const ok=dir>0?pcr.session.shiftUp(inp.clutch):pcr.session.shiftDown(inp.clutch);
 if(ok&&audio.on)audio.beep(dir>0?320:240,.04,.05);
 pcr.snap=pcr.session.snapshot();
 updatePedalClasses();
}
for(const [id,dir] of [['shiftUpBtn',1],['shiftDownBtn',-1]]){
 const el=$(id);
 if(el&&el.addEventListener){
  el.addEventListener('pointerdown',e=>{
   if(e.preventDefault)e.preventDefault();
   lastPointerShiftMs=performance.now();
   doShift(dir);
  });
 }
 el.onclick=()=>{if(performance.now()-lastPointerShiftMs>350)doShift(dir)};
}

// Keyboard controls (ignored while typing inside inputs/selects)
window.addEventListener('keydown',e=>{
 const tag=(document.activeElement&&document.activeElement.tagName)||'';
 if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA')return;
 const code=e.code;
 if(['KeyW','ArrowUp','Space','KeyN'].includes(code)){
  if(pcr&&e.preventDefault)e.preventDefault();
  keyHolds.add(code);syncInputs();
 }else if(!e.repeat&&['KeyE','ArrowRight','ShiftLeft','ShiftRight'].includes(code)){
  if(pcr&&e.preventDefault)e.preventDefault();
  doShift(1);
 }else if(!e.repeat&&['KeyQ','ArrowLeft'].includes(code)){
  if(pcr&&e.preventDefault)e.preventDefault();
  doShift(-1);
 }else if(!e.repeat&&code==='KeyB'){startPcr('burnout')}
 else if(!e.repeat&&code==='KeyR'){startPcr('staged')}
});
window.addEventListener('keyup',e=>{
 if(keyHolds.delete(e.code))syncInputs();
});
window.addEventListener('blur',()=>{
 touchHolds.clear();keyHolds.clear();syncInputs();
});

$('play').onclick=()=>{if(live||pcr)ready();else startRace()};
$('pin').onclick=()=>{pin=pin?null:pass;compare();chart()};
$('burnoutBtn').onclick=()=>startPcr('burnout');
$('stageBtn').onclick=()=>startPcr('staged');
$('pcrStopBtn').onclick=()=>ready();
$('soundBtn').onclick=()=>audio.toggle();
$('driveMode').onchange=()=>{if(pcr)ready();else{updatePedalClasses();renderStripAndTach(idleVisual())}};
$('treeMode').onchange=()=>{if(pcr)ready()};
$('channel').onchange=chart;
window.addEventListener('resize',()=>{chart();renderStripAndTach(pcr?pcrVisual(pcr.snap):idleVisual())});
$('car').onchange=selectCar;
$('reset').onclick=()=>{$('surface').value='strip';selectCar()};
$('surface').onchange=ready;
for(const [id,key,auto] of [['launch','launchRpm','autoLaunch'],['shift','shiftRpm','autoShift']]){
 $(id).onchange=()=>{
  const tune={...c.tune},input=$(id);
  if(input.value&&input.checkValidity()&&Number(input.value)!==cachedSetup[auto])tune[key]=Number(input.value);
  else delete tune[key];
  setTune(tune);ready();
 };
}
for(const [id,key] of raceControls){
 $(id).onchange=()=>{
  const el=$(id);if(el.disabled)return;
  const tune={...c.tune};
  if(!el.value||el.value==='0')delete tune[key];
  else if(key==='boostMap')tune[key]=el.value.split(',').map(Number);
  else tune[key]=key==='tractionControl'?Number(el.value):true;
  setTune(tune);
  cachedSetup=R.setup(c);syncTune(cachedSetup,false);ready();
 };
}
$('mode').onchange=$('boost').onchange=()=>{
 const next={...c,mode:$('mode').value,boost:$('boost').value===''?null:Number($('boost').value)};
 try{R.validate(next);c=next;$('message').textContent='';controls(false);ready()}catch(e){fail(e)}
};
$('shuffle').onclick=()=>{
 let candidate={...c,parts:[]};
 $('importWarning').textContent='';
 // Sample the compatible catalog in dependency order, with empty slots left between upgrades.
 const choices=M.D.parts.filter(p=>!p.bench);
 const priority=p=>p.subcategory==='transmission'?0:['single_turbo','multi_turbo','supercharger_kit','nitrous_system'].includes(p.subcategory)?1:2;
 const order=choices.map(p=>({p,roll:Math.random()})).sort((a,b)=>priority(a.p)-priority(b.p)||a.roll-b.roll);
 for(const {p} of order){
  if(candidate.parts.length>=12)break;
  if(Math.random()>.09)continue;
  const next={...candidate,parts:[...candidate.parts,p.id]};
  try{R.validate(next);if(M.fits(candidate,p.id))candidate=next}catch{}
 }
 checkParts(candidate);c=candidate;loadBuild();
};
let imported,importSetup,importError;
try{
 if(location.hash.startsWith('#build=')){
  imported=JSON.parse(decodeURIComponent(location.hash.slice(7)));
  R.validate(imported);
  if(imported.tune!=null)imported.tune=normalizeTune(imported.tune);
  const bench=imported.parts.map(id=>M.byId[id]).filter(p=>p.bench);
  if(bench.length){
   imported.parts=imported.parts.filter(id=>!M.byId[id].bench);
   $('importWarning').textContent='Bench-only '+(bench.length===1?'part':'parts')+' removed for race · '+bench.map(p=>p.name).join(', ');
  }
  importSetup=R.setup(imported);
 }
}catch(e){imported=null;importError='Could not load the bench build. '+e.message}
for(const id of new Set([...examples,...(imported?[imported.car]:[])])){
 const car=M.CAR[id];$('car').add(new Option(name(car)+' · '+car.engine_code,id));
}
$('car').value=imported?.car||first;
if(imported){c=imported;loadBuild(importSetup)}else selectCar();
if(importError)$('importWarning').textContent=importError;
})();
