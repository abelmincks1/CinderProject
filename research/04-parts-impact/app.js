(()=>{
const L=ImpactLab,M=L.make(DATA,Sim,CinderEngine),$=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=n=>'$'+n.toLocaleString('en-US'),opt=(v,t,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(t)}</option>`;
const MAIN={factory:[],turbo:['single_turbo','multi_turbo'],centrifugal:['supercharger_kit'],screw:['supercharger_kit'],roots:['supercharger_kit'],nitrous:['nitrous_system'],na:['camshaft']};
const FIRST='toyota_supra_turbo_a80_1993';
$('car').innerHTML=DATA.cars.filter(c=>c.engine_layout!=='Electric').sort((a,b)=>(a.make+a.model).localeCompare(b.make+b.model)).map(c=>opt(c.id,`${c.make} ${c.model} ${c.generation||''} · ${c.engine_code}`,c.id===FIRST)).join('');
$('engine').innerHTML=opt('','Factory engine')+DATA.engines.filter(e=>e.aspiration!=='Electric'&&e.layout!=='Electric').map(e=>opt(e.id,'Swap: '+e.game_name)).join('');
$('kind').innerHTML=Object.entries({...L.KINDS,factory:'Factory induction'}).map(([k,n])=>opt(k,n)).join('');
let c=null;
const sub=p=>M.byId[p].subcategory;
// Headers show the design made for this engine layout.
const nm=p=>(p.subcategory==='header'||p.subcategory==='turbo_manifold'?M.header(c,p).name:p.name)+(p.bench?' (bench only)':'');
function reset(){
 const n=M.start($('car').value,$('engine').value||null,$('kind').value);
 if(!n){$('race').hidden=true;c=null;$('held').textContent='No kit of this type fits this engine. Pick another build.';for(const i of ['stats','wear','heat','combos','others','sets','chart','parts','bars','path','fixed'])$(i).innerHTML='';return}
 c=n;$('boostbox').hidden=c.boost==null;$('boost').value=c.boost??'';slots();draw();
}
function slots(){
 const list=[['Main part',MAIN[$('kind').value]],['Flywheel',['flywheel']],...L.LIFTS.map(k=>[L.LABEL[k],[L.PARTS_OF[k]]]),['Intercooler',['intercooler']],['Radiator',['radiator']],['Air filter',['air_filter']],['Intake',['air_intake']],['Throttle body',['throttle_body']],['Intake manifold',['intake_manifold']],['Header',['header']],['Turbo manifold',['turbo_manifold']],['Downpipe',['downpipe']],['Exhaust',['exhaust_system']],['Fuel type',['fuel_type_kit']],['Camshaft',['camshaft']],['Cylinder head',['cylinder_head']],['Blower pulley',['blower_pulley']],['Rotary port',['rotary_port_apex']],['Nitrous controller',['nitrous_controller']],['Nitrous support',['nitrous_support']]].filter((x,i,a)=>!i||!x[1].some(s=>a[0][1].includes(s)));
 $('parts').innerHTML=list.map(([name,subs],i)=>{
  const ps=M.D.parts.filter(p=>subs.includes(p.subcategory)&&(c.parts.includes(p.id)||M.fits(c,p.id))).sort((a,b)=>a.tier-b.tier||a.price-b.price),now=c.parts.find(p=>subs.includes(sub(p)));
  return ps.length?`<label>${name}<select data-subs="${subs.join()}">${i?opt('','Stock',!now):''}${ps.map(p=>opt(p.id,`${nm(p)} · ${money(p.price)}`,p.id===now)).join('')}</select></label>`:''}).join('');
 for(const s of $('parts').querySelectorAll('select'))s.onchange=()=>{const subs=s.dataset.subs.split(',');const next={...c,parts:c.parts.filter(p=>!subs.includes(sub(p))).concat(s.value||[])};
  const conflicts=M.E.build(next.car,next.parts,next.engine).incompatible;
  if(conflicts.length){$('conflict').textContent=conflicts.map(x=>x.join(' · ')).join(', ')+'. Remove that part first.';slots();return}
  c=next;slots();draw()};
 const shown=new Set(list.flatMap(x=>x[1]));$('fixed').textContent=c.parts.some(p=>!shown.has(sub(p)))?'Also fitted: '+c.parts.filter(p=>!shown.has(sub(p))).map(p=>nm(M.byId[p])).join(', '):'';
}
function fit(ids){c=M.swap(c,ids);slots();draw()}
function chart(now,all){
 const W=340,H=220,l=40,r=8,t=8,b=28,pts=[...now.rows,...all.rows],x1=Math.max(...pts.map(p=>p.n)),x0=Math.min(...pts.map(p=>p.n)),y1=Math.max(...pts.map(p=>p.hp))*1.05;
 const X=v=>l+(v-x0)/(x1-x0)*(W-l-r),Y=v=>H-b-v/y1*(H-t-b);let g='';
 for(let i=0;i<=4;i++){const v=y1*i/4;g+=`<line class="grid" x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l-5}" y="${Y(v)+4}" text-anchor="end">${Math.round(v)}</text>`}
 for(let i=0;i<=3;i++){const v=x0+(x1-x0)*i/3;g+=`<text x="${X(v)}" y="${H-12}" text-anchor="${i?i===3?'end':'middle':'start'}">${Math.round(v)}</text>`}
 const line=(o,a)=>`<polyline fill="none" stroke-width="2" ${a} points="${o.rows.map(p=>X(p.n).toFixed(1)+','+Y(p.hp).toFixed(1)).join(' ')}"/>`;
 g+=`<text x="${(W+l)/2}" y="${H-1}" text-anchor="middle">rpm</text>`+line(all,'stroke="var(--accent)" stroke-dasharray="5 4"')+line(now,'stroke="var(--cur)"')+`<line id="cursor" y1="${t}" y2="${H-b}" stroke="var(--mute)" visibility="hidden"/>`;
 $('chart').innerHTML=`Power after torque caps, before losses (hp)<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Power against rpm, this setup and with every limit lifted">${g}</svg><small id="read">Touch or hover for values</small>`;
 const el=$('chart').querySelector('svg'),at=(o,v)=>o.rows.reduce((a,p)=>Math.abs(p.n-v)<Math.abs(a.n-v)?p:a);
 el.onpointermove=el.onpointerdown=e=>{const q=el.getBoundingClientRect(),k=Math.min(q.width/W,q.height/H),v=Math.max(x0,Math.min(x1,x0+((e.clientX-q.left-(q.width-W*k)/2)/k-l)/(W-l-r)*(x1-x0)));
  const m=$('cursor');m.setAttribute('x1',X(v));m.setAttribute('x2',X(v));m.setAttribute('visibility','visible');
  $('read').textContent=`${Math.round(v)} rpm: this setup ${v>now.rpm+50?'at rev limit':at(now,v).hp.toFixed(0)+' hp'} · lifted ${at(all,v).hp.toFixed(0)} hp`};
}
function detail(now,h){
 const k=h.keys,out=[],manual=M.CAR[c.car].trans_type==='manual';
 if(k.includes('control'))out.push(now.ask!=null&&now.ask<c.boost?`You asked for ${c.boost} psi. This ECU allows ${now.ask.toFixed(1)}.`:'The stock ECU cannot run a performance map.');
 if(k.includes('injector')||k.includes('pump'))out.push('The engine needs more fuel than the system can deliver.');
 if(k.some(q=>L.DRIVE.includes(q))&&now.slip)out.push(`The engine makes ${now.engineTq.toFixed(0)} lb-ft. The ${L.LABEL[now.slip.k].toLowerCase()} holds ${now.slip.hold.toFixed(0)}, so ${now.slip.k==='clutch'?(manual?'it slips':'the gearbox clutches slip'):'torque is trimmed'}.`);
 if(k.includes('gate'))out.push(`Boost can overshoot by ${now.creep.toFixed(1)} psi, so protection leaves that much room.`);
 if(k.some(q=>L.STRENGTH.includes(q)))out.push({revs:`Protection is holding revs to ${now.rpm} rpm.`,boost:`Protection is holding boost to ${now.boost?.toFixed(1)} psi.`,nitrous:now.shotOff?'Protection is keeping the nitrous off.':`Protection is holding the nitrous until ${Math.round(now.nos)} rpm.`,
  throttle:`Protection is closing the throttle to ${Math.round(now.load)}%.`,bypass:`Protection is opening the blower bypass, to ${Math.round(now.load)}% load.`}[now.action]||'');
 return out.join(' ');
}
const plus=v=>(v<0?'':'+')+v.toFixed(0);
function sets(h){
 const pct=(x,t)=>'+'+(x*100).toFixed(1).replace('.0','')+'% '+t,code=M.code(c),mine=M.combosOf(c),jobs=[];
 const button=(text,config)=>{jobs.push(config);return `<button data-job="${jobs.length-1}">${text}</button>`};
 const src=s=>s.key==='rotary_factory'?'CINDER trial recipe.':s.url?` <a href="${esc(s.url)}" target="_blank" rel="noopener">Source</a>`:' Common practice, no source checked.';
 $('combos').innerHTML=mine.map(s=>{
  const list=s.slots.map(sl=>{const p=s.parts.find(p=>sl[1].includes(p.subcategory)),open=s.open.includes(sl);return `<li class="${open?'':'have'}">${sl[0]}${p&&!open?': '+esc(nm(p)):open?'':': factory part is already as good'}</li>`}).join('');
  const head=`<div class="card${s.done?' done':''}"><b>${s.name}${s.done?': complete':`: ${s.have} of ${s.need}`}</b>${esc(s.why)}<ul>${list}</ul>`,foot=`<small>${src(s)}</small></div>`;
  if(s.done){const g=M.comboGain(c);return head+`Combo bonus: <strong>${plus(g.hp)} hp peak, ${plus(g.avg)} hp usable</strong><br>`+foot}
  const n=M.complete(c,s);if(!n)return head+'<small>No catalog part finishes this combo on this car.</small>'+foot;
  const g=M.comboGain(n.config);
  return head+`${n.parts.map(p=>esc(nm(p))).join(' + ')} for ${money(n.price)}<br><strong>${plus(n.hp)} hp peak, ${plus(n.avg)} hp usable</strong><br>The combo bonus is ${plus(g.hp)} hp of that.<br>${button('Finish combo',n.config)}<br>`+foot}).join('')||'<p class="sub">No combo fits this setup.</p>';
 const other=L.platform(code).filter(s=>!mine.some(m=>m.key===s.key));
 $('others').innerHTML=other.length?`Other known combos for the ${esc(code)}: `+other.map(s=>`<strong>${s.name}</strong> (${s.slots.map(x=>x[0].toLowerCase()).join(', ')})`).join('; ')+'.':'';
 const up=M.turnUp(c);
 $('sets').innerHTML=(up?`<div class="card"><b>Room to turn up</b>${esc(up.label)}${up.price?' for '+money(up.price):''}<br>${gain(up)}<br>${button('Turn it up',up.config)}</div>`:'')+Object.values(M.setsOf(c)).map(s=>{
  const bonus=x=>pct(s.size*x,s.text)+(s.also?` and ${s.also}`:'');
  if(s.done)return `<div class="card done"><b>${s.name}: complete</b>${bonus(s.buff/s.size)}</div>`;
  const n=M.headroom(c,s),head=`<div class="card"><b>${s.name}: ${s.have} of ${s.need}</b>`;
  if(!n)return head+'<small>No catalog part completes this set on this car.</small></div>';
  const then=n.up?` and ${esc(n.up.label.replace(/^(Set|Fit)/,m=>m.toLowerCase()))}`:'',price=n.price+(n.up?.price||0);
  const worth=n.total>=1?`<strong>${plus(n.totalHp)} hp peak, ${plus(n.totalAvg)} hp usable</strong>`+(n.plain>1?`<br>Turning up without this set gives ${plus(n.plainHp)} hp.`:''):n.hot&&n.hot[1]-n.hot[0]>1?'':h.keys.length?`No power yet: ${esc(h.label.toLowerCase())} is the limit.`:'No power on this build: something else is maxed out.';
  return head+`${n.parts.map(p=>esc(nm(p))).join(' + ')}${then} for ${money(price)}<br>${worth}${n.hot&&n.hot[1]-n.hot[0]>1?`<br>Fifth pull in a row: <strong>${n.hot[0].toFixed(0)} to ${n.hot[1].toFixed(0)} hp</strong>`:''}<br><small>Set bonus: ${bonus(n.buff/s.size)}</small>${button(n.up?'Fit and turn up':'Complete set',n.config)}</div>`}).join('')||'<p class="sub">Fit one part of a set to start it.</p>';
 for(const b of document.querySelectorAll('[data-job]'))b.onclick=()=>{c={...jobs[b.dataset.job]};if(c.boost!=null)$('boost').value=c.boost;slots();draw()};
}
const gain=n=>`<strong>+${n.hp.toFixed(0)} hp peak, +${n.avg.toFixed(0)} hp usable</strong>`;
function draw(){
 if(!c)return;
 $('conflict').textContent='';
 c.mode=$('mode').value;
 $('race').hidden=false;
 $('race').href='../08-racing/CINDER-08-racing.html#build='+encodeURIComponent(JSON.stringify(c));
 const over=c.mode==='override',now=M.solve(c),prot={...c,mode:'protected'},h=M.held(c),n=M.next(c,h);
 const stat=(a,b,s='')=>`<div class="card"><small>${a}</small><b>${b}</b><small>${s||'&nbsp;'}</small></div>`;
 $('stats').innerHTML=stat('Crank power',now.crankHp.toFixed(0)+' hp','Before driveline cap')+stat('Usable power',now.avg.toFixed(0)+' hp','Average across one gear')+stat('Capped power',now.hp.toFixed(0)+' hp','Before driveline losses')+stat('Wheel power',now.wheelHp.toFixed(0)+' whp',Math.round(now.efficiency*100)+'% efficiency')+stat('Capped torque',now.tq.toFixed(0)+' lb-ft',now.slip?`${L.LABEL[now.slip.k]} limit`:'')
  +(now.o.peakBoost>.5?stat('Peak boost',now.o.peakBoost.toFixed(1)+' psi',c.boost!=null?`Asked for ${c.boost}`:''):'')+stat('Rev limit',now.rpm+' rpm');
 $('held').innerHTML=`<small>Held back · before driveline losses</small><b>${h.keys.length?h.gap.hp.toFixed(0)+' hp peak':'0 hp'}</b>`+(h.keys.length?`Weakest link: <strong>${esc(h.label)}</strong><br>${esc(detail(now,h))}`:h.gap.gain>5?'The last few hp need several stronger parts at once.':'Nothing: this setup delivers all it can.')+
  (n?`<p>Next: ${n.parts.map(p=>esc(nm(p))).join(' + ')} for ${money(n.price)}<br>${gain(n)}</p><button class="primary" id="fit">Fit it</button>`:h.keys.length?'<p>No single catalog step fixes this.</p>':'');
 if(n)$('fit').onclick=()=>fit(n.parts.map(p=>p.id));
 const w=over?M.wear(c):null;
 $('wear').innerHTML=!w?'':w.use>1?`<div class="card held"><small>Override cost</small><b>${w.points.toFixed(1)} points per race</b>${esc(L.LABEL[w.k])} at ${(w.use*100).toFixed(0)}% load. Normal wear is 1 point. A fresh part reaches its warning line in about ${w.races} races.</div>`:'<p class="sub">Every part is within its limit, so Override costs nothing extra.</p>';
 const t=M.heat(c,now),nc=M.nextCooling(c,now);
 $('heat').innerHTML=`<small>Five pulls back to back</small><b>${t.pulls.map(p=>p.toFixed(0)).join(' · ')} hp</b>`+(t.weak?`Heat costs ${((1-t.kept)*100).toFixed(0)}% by the last pull. Weakest link: <strong>${t.weak}</strong>.`:'Pull five matches pull one.')+(nc?`<p>Next: ${esc(nc.part.name)} for ${money(nc.part.price)}, keeps <strong>${(nc.kept*100).toFixed(0)}%</strong></p><button id="cool">Fit it</button>`:'');
 if(nc)$('cool').onclick=()=>fit([nc.part.id]);
 chart(now,h.free);sets(h);
 const max={};for(const r of now.rows){const l=M.loads(c,now.g,r);for(const k in l)max[k]=Math.max(max[k]||0,l[k].use)}
 for(const k of L.DRIVE)max[k]=(k==='clutch'?now.engineTq:Math.min(now.engineTq,now.drive.clutch))/now.drive[k];
 $('bars').innerHTML=Object.keys(max).map(k=>`<div>${L.LABEL[k]} <strong>${(max[k]*100).toFixed(0)}%</strong>${max[k]>1.005?' over limit':''}<meter min="0" max="2" high="1.005" optimum="0.5" value="${max[k]}" aria-label="${L.LABEL[k]} load"></meter></div>`).join('');
 const q=M.path(prot);
 $('path').innerHTML=(q.steps.length?`From ${M.solve(prot).hp.toFixed(0)} hp in Protected mode, fixing the weakest link each time:<ol>`+q.steps.map(s=>`<li>${gain(s)}<br>${s.parts.map(p=>esc(nm(p))).join(' + ')} (${money(s.price)}) → ${s.to.toFixed(0)} hp</li>`).join('')+'</ol>':'')+'<small>After that, the main part, its pipework and the boost you ask for set the power.</small>';
}
$('car').onchange=$('engine').onchange=$('kind').onchange=$('reset').onclick=reset;
$('mode').onchange=draw;
$('boost').onchange=()=>{if(!c)return;c.boost=Math.max(5,Math.min(60,Number($('boost').value)||25));$('boost').value=c.boost;draw()};
reset();
})();
