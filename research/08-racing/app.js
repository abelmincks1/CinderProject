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
const mint='#70e6c3',hot='#ff8053';
const driveCaps=(x,mode)=>ImpactLab.DRIVE
 .filter(key=>(mode==='protected'||key==='clutch')&&x.drive[key]===x.hold)
 .map(key=>ImpactLab.LABEL[key].toLowerCase()).join(', ');
const engineActions={revs:'Rev limit lowered',nitrous:'Nitrous delayed',boost:'Boost target lowered',
 bypass:'Blower bypass opened',throttle:'Throttle reduced',override:'Engine overload allowed in Override'};
let c,pass,pin,frame,live;
function stop(){
 cancelAnimationFrame(frame);frame=null;live=null;
 $('play').textContent='Start race';
}
function fail(error){
 stop();$('message').textContent=error.message;ready();
}
function selectCar(){
 c={car:$('car').value,engine:null,parts:[],mode:'protected'};
 loadBuild();
}
function loadBuild(){
 $('mode').value=c.mode;$('boost').value=c.boost??'';
 controls(true);ready();
}
function ready(){
 stop();pass=null;
 $('title').textContent=name(M.CAR[c.car]);
 $('subtitle').textContent=M.code(c)+' · Ready to race';
 $('stats').replaceChildren();$('sample').textContent='Ready';
 for(const id of ['read','phase','peakAccel','notice','build'])$(id).textContent='';
 compare();chart();
}
function controls(reset){
 const setup=R.setup(c);
 $('loaded').textContent=M.code(c)+' · '+c.parts.length+' parts · '+(c.mode==='protected'?'Protected':'Override');
 for(const [id,lo,hi,value] of [['launch',setup.minLaunch,setup.maxLaunch,setup.autoLaunch],['shift',setup.minShift,setup.maxShift,setup.autoShift]]){
  const input=$(id);input.min=lo;input.max=hi;
  if(reset||!input.value||!input.checkValidity())input.value=Math.round(value);
 }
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
    try{R.validate(next)}catch(e){$('message').textContent=e.message;sel.value=current||'';return}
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
 stop();pass=null;
 for(const id of ['message','stats','build','notice','read','phase','peakAccel'])$(id).replaceChildren();
 $('sample').textContent='Staging';
 $('subtitle').textContent=M.code(c)+' · Running';
 $('play').textContent='Abort pass';
 const iterator=R.stream(c,{launch:Number($('launch').value),shiftAt:Number($('shift').value),surface:$('surface').value});
 live={rows:[],caps:driveCaps(M.solve(c),c.mode),peakAccel:-Infinity};compare();chart();
 const start=performance.now()+3000;
 function tick(now){
  try{
   const elapsed=(now-start)/1000;
   if(elapsed<0){
    $('sample').textContent='Launch in '+Math.ceil(-elapsed);
    frame=requestAnimationFrame(tick);return;
   }
   while(!live.rows.length||live.rows.at(-1).time<elapsed){
    const step=iterator.next();
    if(step.done){finish(step.value);return}
    live.rows.push(step.value);
    live.peakAccel=Math.max(live.peakAccel,step.value.acceleration);
   }
   chart();frame=requestAnimationFrame(tick);
  }catch(e){fail(e)}
 }
 frame=requestAnimationFrame(tick);
}
function finish(result){
 const {peakAccel,caps}=live;
 stop();
 try{
  pass={...result,peakAccel,caps};
  $('message').textContent='';$('results').hidden=false;
  const {x,car,drive,mass,gears,final,shift}=pass.chassis;
  $('title').textContent=name(car);
  $('subtitle').textContent=drive+' · '+M.code(c)+' · '+$('surface').selectedOptions[0].text;
  $('stats').innerHTML=metric('¼ mile · s',pass.et==null?'DNF':fmt(pass.et,3))+metric('Trap · mph',fmt(pass.trap,1))+
   metric('Dyno · crank hp',fmt(x.crankHp))+metric('Dyno · whp (locked)',fmt(x.wheelHp));
  const sets=c.sets===false?[]:Object.values(M.setsOf(c)).filter(s=>s.done).map(s=>s.name);
  const combos=c.combos===false?[]:M.combosOf(c).filter(s=>s.done).map(s=>s.name);
  const notes=[
   'Crank peak at '+x.o.peakHpRpm+' rpm · '+fmt(x.hp)+' hp after torque caps · '+fmt(x.efficiency*100)+'% drive efficiency.',
   fmt(mass/.45359237)+' lb · '+gears.map(r=>fmt(r,2)).join(' / ')+' · final '+fmt(final,2)+' · '+fmt(shift*1000)+' ms shifts.',
   'Active sets and combos · '+([...sets,...combos].join(', ')||'None'),
   'Selected parts · '+(c.parts.map(id=>M.byId[id].name).join(', ')||'Stock'),
   ...pass.shifts.map(s=>fmt(s.time,2)+' s · gear '+s.gear+' · '+fmt(s.from)+' → '+fmt(s.to)+' rpm')
  ];

  for(const note of notes){const p=document.createElement('p');p.textContent=note;$('build').append(p)}

  compare();chart();
 }catch(e){fail(e)}
}
function diagnostics(){
 const notice=$('notice');notice.replaceChildren();
 if(!pass)return;
 const {x,mass,roll,warnings}=pass.chassis;
 const list=document.createElement('ul');
 const add=(message,warning=false)=>{
  const item=document.createElement('li');item.textContent=message;
  if(warning)item.className='warning';
  list.append(item);
 };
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
 $('pin').disabled=!!live||(!pass&&!pin);
 $('pin').textContent=pin?'Clear pin':'Pin run';
 $('pinned').textContent=pin?'Pinned · '+name(pin.chassis.car)+' · '+fmt(pin.chassis.x.crankHp)+' hp · '+pin.surface+' · '+fmt(pin.et,3)+' s (raw '+fmt(pin.rawEt,3)+' s)':'';
 const clocks=[
  ['Strip clock · after 1 ft rollout',[
   ['60 ft',v=>v.times[60]],['330 ft',v=>v.times[330]],['⅛ mile',v=>v.times[660]],['⅛ mph',v=>v.eighthTrap,true],
   ['1,000 ft',v=>v.times[1000]],['¼ mile',v=>v.et],['¼ mph',v=>v.trap,true],['0–60 mph',v=>v.zero60]
  ]],
  ['Raw clock · from launch',[
   ['1 ft rollout',v=>v.rollout],['60 ft',v=>v.rawTimes[60]],['¼ mile',v=>v.rawEt],['0–60 mph',v=>v.rawZero60]
  ]]
 ];
 $('slip').innerHTML=clocks.map(([clock,splits])=>
  '<tr class="slip-group"><th colspan="4">'+clock+'</th></tr>'+splits.map(([label,get,speed=false])=>{
   const a=pass?get(pass):null,b=pin?get(pin):null,d=speed?1:3;
   const delta=a==null||b==null?null:Number((a-b).toFixed(d));
   const color=!delta?'':(delta>0)===speed?'mint':'hot';
   return '<tr><th scope="row">'+label+'</th><td>'+fmt(a,d)+'</td><td>'+fmt(b,d)+'</td><td class="'+color+'">'+(delta>0?'+':'')+fmt(delta,d)+'</td></tr>';
  }).join('')
 ).join('');
 diagnostics();
}
const canvas=$('trace'),ctx=canvas.getContext('2d');
function chart(){
 const current=live||pass;
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio||1;
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
 const key=$('channel').value,power=key==='power',series=power?['crankHp','wheelHp']:[key];
 $('legend').innerHTML=(power?'<span class="hot">Crank hp</span> · <span class="mint">Road whp</span>':'<span class="mint">Current</span>')+(pin?' · Dashed = pinned':'')+' · Seconds from launch';
 const end=Math.max(1,current?.rows.at(-1)?.time||0,pin?.rows.at(-1).time||0);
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
$('play').onclick=()=>{if(live)ready();else startRace()};
$('pin').onclick=()=>{pin=pin?null:pass;compare();chart()};
$('channel').onchange=chart;window.addEventListener('resize',chart);
$('car').onchange=selectCar;
$('reset').onclick=()=>{$('surface').value='strip';selectCar()};
for(const id of ['surface','launch','shift'])$(id).onchange=ready;
$('mode').onchange=$('boost').onchange=()=>{
 const next={...c,mode:$('mode').value,boost:$('boost').value===''?null:Number($('boost').value)};
 try{R.validate(next);c=next;$('message').textContent='';controls(false);ready()}catch(e){fail(e)}
};
$('shuffle').onclick=()=>{
 let candidate={...c,parts:[]};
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
 c=candidate;loadBuild();
};
let imported;
try{
 if(location.hash.startsWith('#build=')){
  imported=JSON.parse(decodeURIComponent(location.hash.slice(7)));
  R.validate(imported);
  const bench=imported.parts.map(id=>M.byId[id]).filter(p=>p.bench);
  if(bench.length){
   imported.parts=imported.parts.filter(id=>!M.byId[id].bench);
   $('importWarning').textContent='Bench-only '+(bench.length===1?'part':'parts')+' removed for race · '+bench.map(p=>p.name).join(', ');
  }
 }
}catch(e){imported=null;$('importWarning').textContent='Could not load the bench build. '+e.message}
for(const id of new Set([...examples,...(imported?[imported.car]:[])])){
 const car=M.CAR[id];$('car').add(new Option(name(car)+' · '+car.engine_code,id));
}
$('car').value=imported?.car||first;
if(imported){c=imported;loadBuild()}else selectCar();
})();
