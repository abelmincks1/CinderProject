const sim=Sim(db),cars=db.cars.filter(c=>pictures[c.id]),startIndex=cars.findIndex(c=>c.id==="nissan_skyline_gt_r_r34_1999"),$=id=>document.getElementById(id),key='cinder.garage.v1'
const starter=['Cold Air Intake','3in Cat-Back','Stock ECU Reflash','Forged Lightweight Set','KT-35 Sport','1000cc Injector Set','Aluminum Radiator 4-Row','Stage 4 Triple-Disc','Drag Radial Pro 315','Carbon Driveshaft','Full Standalone ECU','14-71 Style Drag Blower'].map(n=>sim.PBN[n].id)
function initial(){return {index:startIndex,cash:48250,owned:[...starter],builds:{[cars[startIndex].id]:starter.slice(0,4)},best:{}}}
let state=initial(),persistent=true
try{let saved=JSON.parse(localStorage.getItem(key));if(saved&&saved.owned.every(p=>sim.PARTS[p])){state=saved;const id=saved.selectedId||db.cars[saved.index]?.id;state.index=cars.findIndex(c=>c.id===id);if(state.index<0)state.index=startIndex;for(const k in state.builds)if(!pictures[k])delete state.builds[k]}}catch{persistent=false}
let car,fit,report,page='',timer=0
const groups={induction:'Induction',exhaust:'Exhaust',fuel:'Fuel',engine:'Engine',electronics:'Electronics',cooling:'Cooling',drivetrain:'Drivetrain',chassis:'Chassis',wheels_tires:'Wheels & tires'}
const bayLayout={
  "background": "Cinder-Four-Bay.png",
  "width": 1751,
  "height": 898,
  "origin": "bottom-center",
  "slots": [
    {"id":"back-left","x":487,"y":637,"maxWidth":346,"maxHeight":116,"flipX":false},
    {"id":"back-right","x":1264,"y":637,"maxWidth":346,"maxHeight":116,"flipX":true},
    {"id":"front-left","x":389,"y":789,"maxWidth":406,"maxHeight":135,"flipX":false},
    {"id":"front-right","x":1362,"y":789,"maxWidth":406,"maxHeight":135,"flipX":true}
  ]
}

const home=$('home'),screenRoot=$('screen'),stage=$('stage')
let inGarage=location.hash==='#garage'
const homeIcon=(id,color)=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icon(id,0,0,24,color)+'</svg>'
const motion=matchMedia('(prefers-reduced-motion: reduce)')
let paused=motion.matches
const starterBays=['mitsubishi_lancer_evolution_ix_mr_ct9a_2006','porsche_911_gt3_992_2022',cars[startIndex].id,'ferrari_458_italia_f142_2010']
if(!Array.isArray(state.bays)||state.bays.length!==4||new Set(state.bays).size!==4||!state.bays.every(k=>pictures[k]))state.bays=starterBays.slice()
let selected=state.bays.indexOf(cars[state.index].id)
if(selected===-1)selected=2
function park(){
 const existing=state.bays.indexOf(car.id)
 if(existing!==-1)selected=existing
 else state.bays[selected]=car.id
}
function updateMode(){
 screenRoot.classList.toggle('inGarage',inGarage)
 home.inert=inGarage||!!page
 stage.inert=!inGarage||!!page
 $('return').textContent=inGarage?'‹ Garage':'‹ Home'
}
function goGarage(go){
 if(go===inGarage)return
 inGarage=go;updateMode();window.dispatchEvent(new CustomEvent('room-change',{detail:go}))
 if(go)stage.querySelector('[data-act="home"]')?.focus({preventScroll:true})
 else $('enterShop').focus({preventScroll:true})
}
function cycleCar(dir){
 if(inGarage)choose(state.index+dir)
 else pickBay((selected+dir+4)%4)
}
function pickBay(i){
 choose(cars.findIndex(c=>c.id===state.bays[i]))
}
function displayMotion(){
 const title=paused?'Resume animation':'Pause animation'
 $('motion').title=title;$('motion').setAttribute('aria-label',title)
 $('motion').innerHTML='<svg viewBox="0 0 24 24" fill="currentColor"><path d="'+(paused?'M6 3L21 12L6 21Z':'M5 4H10V20H5ZM14 4H19V20H14Z')+'"/></svg>'
}
home.innerHTML='<div id="wall"><canvas id="ambient" width="1314" height="674"></canvas><div id="bays"></div></div>'+
 '<div id="driver"><strong>24</strong> STREETKING_88</div>'+
 '<div id="funds">'+homeIcon('coin','#7de9b2')+'<span id="balance"></span><button id="motion"></button></div>'+
 '<nav id="homeNav"><button id="lineup" data-act="cars" aria-label="My cars"><span id="badge"></span><div><span class="detail" id="summary"></span><span class="model" id="nameplate"></span></div>'+homeIcon('grid',muted)+'</button>'+
 '<button id="enterShop" data-act="garage">'+homeIcon('garage',accent)+'GARAGE</button>'+
 '<button data-act="store">'+homeIcon('store',accent)+'PARTS STORE</button>'+
 '<button id="goRace" data-act="drive">DRIVE'+homeIcon('go',ink)+'</button></nav>'
displayMotion()
$('motion').onclick=()=>{paused=!paused;displayMotion()}
const bayButtons=bayLayout.slots.map((s,i)=>{
 const b=document.createElement('button')
 b.className='bay'
 b.style.cssText='left:'+s.x/1751*100+'%;top:'+(s.y/898*122.2-14.8)+'%;width:'+s.maxWidth/1751*100+'%;height:'+s.maxHeight/898*122.2+'%'
 b.innerHTML='<img alt="" draggable="false" style="transform:scaleX('+(s.flipX?-1:1)+')">'
 b.onclick=()=>pickBay(i)
 $('bays').append(b)
 return b
})
function renderHome(){
 bayButtons.forEach((b,i)=>{
  const c=sim.CARS[state.bays[i]],image=b.firstChild
  if(image.getAttribute('src')!==pictures[c.id])image.src=pictures[c.id]
  b.setAttribute('aria-label','Select '+c.year_start+' '+c.make+' '+c.model)
  b.setAttribute('aria-pressed',i===selected?'true':'false')
 })
 const s=bayLayout.slots[selected]
 home.style.transformOrigin=(s.x/1751*100)+'% '+((s.y-60)/898*102.65-12.43)+'%'
 $('balance').textContent=money(state.cash)
 $('badge').textContent=report.cls
 $('summary').textContent=car.year_start+' '+car.make.toUpperCase()+'  ·  PR '+report.rating
 $('nameplate').textContent=car.model.split(' / ')[0].toUpperCase()
 updateMode()
}
const base=new Image()
base.onload=()=>{
 const area=$('ambient'),ctx=area.getContext('2d')
 ctx.setTransform(area.width/1751,0,0,area.height/898,0,0)
 const draw=createWorkshop(ctx,base)
 let time=0,prev=performance.now(),last=0
 draw(0)
 function animate(){
  let now=performance.now(),delta=Math.min(120,now-prev);prev=now
  if(!inGarage&&!paused&&!page&&!document.hidden){
   time=(time+delta)%12000
   const tick=Math.floor(time/50)
   if(tick!==last){draw(tick/20);last=tick}
  }
  setTimeout(animate,(inGarage||paused||page||document.hidden)?160:48)
 }
 animate()
}
base.src='Cinder-Four-Bay.png'

function refresh(){
 car=cars[state.index];state.selectedId=car.id;fit=state.builds[car.id]||=[];report=sim.run(car.id,fit)
 park();renderHome()
 try{localStorage.setItem(key,JSON.stringify(state))}catch{persistent=false}
 $('stage').innerHTML=scene(workshop,pictures[car.id],car,report,state.cash,state.owned.length,state.index)+'<div id="hint">Rotate your phone for the landscape garage.</div>'
 window.dispatchEvent(new CustomEvent("garage-select",{detail:car.id}))
 $('wallet').textContent=money(state.cash);$('metrics').textContent=report.peak_hp+' HP   /   PR '+report.rating
}
function closeMenu(){
 clearInterval(timer);page='';$('overlay').hidden=true;updateMode();$('list').innerHTML=''
}
function choose(i){state.index=(i+cars.length)%cars.length;closeMenu();refresh()}
function note(t){$('status').innerHTML=t;$('status').hidden=!t}
function openMenu(k){
 clearInterval(timer);page=k;updateMode();$('overlay').hidden=false
 $('title').textContent=({cars:'My cars',owned:'Owned parts',store:'Parts store',dyno:'Dyno',drive:'Drive'})[k]
 let parts=k==='owned'||k==='store',tools=$('tools')
 tools.hidden=!parts&&k!=='cars';tools.innerHTML=tools.hidden?'':'<input id="q" type="search" placeholder="Search '+(parts?'parts':'cars')+'" aria-label="Search">'+(parts?'<select id="group" aria-label="Part group"><option value="">All groups</option>'+Object.entries(groups).map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')+'</select><button data-act="'+(k==='store'?'owned':'store')+'">'+(k==='store'?'Owned parts':'Parts store')+'</button>':'')+'<span id="count"></span>'
 $('list').className=k==='cars'?'cars':''
 $('list').innerHTML='';$('list').scrollTop=0
 note('')
 if(!tools.hidden){$('q').oninput=()=>renderList();if(parts)$('group').onchange=()=>renderList();renderList()}
 if(k==='dyno')dyno()
 if(k==='drive')drive()
 $('list').focus()
}
function owner(id){return cars.find(c=>state.builds[c.id]?.includes(id))}
const slot=p=>['single_turbo','multi_turbo'].includes(p.subcategory)?'turbo':p.subcategory
function testPart(p){
 let old=fit.find(id=>slot(sim.PARTS[id])===slot(p)),build=fit.filter(id=>id!==old).concat(p.id)
 let tmp=new sim.Build(car.id,build)
 return {old,build,bad:tmp.incompatible.find(v=>v[0]===p.name),idle:tmp.unused.find(v=>v[0]===p.name)}
}
function warning(a,b){return a?'<span class="bad">Not compatible · '+esc(a[1])+'</span>':b?'<span class="warn">Not needed / no effect · '+esc(b[1])+'</span>':''}
function renderList(msg='',keep=false){
 const q=$('q').value.trim().toLowerCase(),list=$('list'),y=keep?list.scrollTop:0
 if(page==='cars'){
 let opts=cars.map((c,i)=>({c,i})).filter(({c})=>(c.year_start+' '+c.make+' '+c.model+' '+c.generation).toLowerCase().includes(q))
 $('count').textContent=opts.length+' / '+cars.length
 list.innerHTML=opts.map(({c,i})=>'<button data-act="select" data-id="'+i+'" class="'+(i===state.index?'chosen':'')+'"><img loading="lazy" alt="" src="'+pictures[c.id]+'">'+esc(c.make+' '+c.model)+'<br><small>'+esc(c.year_start+' · '+c.generation)+'</small></button>').join('')||'No matching cars.'
 note('Demo garage · All 42 illustrated cars are available.');return
 }
 let group=$('group').value,store=page==='store'
 let opts=db.parts.filter(p=>(store||state.owned.includes(p.id))&&(!group||p.group===group)&&[p.name,p.brand,p.type_label,p.section].join(' ').toLowerCase().includes(q))
 if(!store)opts.sort((a,b)=>Number(fit.includes(b.id))-Number(fit.includes(a.id)))
 $('count').textContent=opts.length+' / '+(store?db.parts.length:state.owned.length)
 list.innerHTML=opts.map(p=>{
 let own=state.owned.includes(p.id),on=fit.includes(p.id),who=owner(p.id),{bad,idle,old}=testPart(p)
 let button=store?(own?'Owned':money(p.price)):on?'Remove':who?'Move here':'Install'
 let disabled=store?(own||state.cash<p.price):(!on&&bad)
 let loc=on?'<em>Installed · </em>':who?'<b>'+esc(who.model)+' · </b>':''
 let info=warning(bad,idle)
 let swap=!store&&!on&&!bad&&old?'Replaces '+esc(sim.PARTS[old].name):''
 return '<div class="row"><div>'+loc+esc(p.name)+'<small>'+esc(groups[p.group]+' · '+p.type_label+' · '+p.brand)+'</small><small>'+[info,swap].filter(Boolean).join(' · ')+'</small></div><div><b>'+esc(p.rating.label)+'</b></div><button data-act="'+(store?'buy':'toggle')+'" data-id="'+p.id+'" '+(disabled?'disabled':'')+' class="'+(!on&&!disabled?'primary':'')+'">'+button+'</button></div>'
 }).join('')||'No matching parts.'
 list.scrollTop=y
 note(msg||esc(car.model)+' · '+fit.length+' installed · '+(store?'Prices use demo cash. Purchases go to Owned Parts.':'Install a part to update the dyno and performance stats.')+(!persistent?' Session only.':''))
}
function buy(p){
 if(state.owned.includes(p.id)||state.cash<p.price)return
 state.cash-=p.price;state.owned.push(p.id);refresh()
 renderList('<em>Purchased '+esc(p.name)+'.</em> Open Owned Parts to install it.',true)
}
function toggle(p){
 if(!state.owned.includes(p.id))return
 let hp=report.peak_hp,on=fit.includes(p.id),candidate=testPart(p)
 if(on)fit.splice(fit.indexOf(p.id),1)
 else{
 if(candidate.bad)return
 let prev=owner(p.id)
 if(prev)state.builds[prev.id]=state.builds[prev.id].filter(id=>id!==p.id)
 state.builds[car.id]=candidate.build
 }
 refresh()
 let d=report.peak_hp-hp
 let alerts=report.incompatible.map(v=>warning(v)).concat(report.unused.map(v=>warning(null,v)))
 renderList((on?'Removed ':'Installed ')+esc(p.name)+' · <b>'+(d>0?'+':'')+d+' HP</b> · '+report.rating+' PR '+alerts.join(' '),true)
}
function dyno(){
 let r=report,cv=r.curve,max=Math.ceil(Math.max(...cv.flatMap(p=>[p.hp,p.tq]))/100)*100
 let x=p=>42+386*(p.r-cv[0].r)/(cv[cv.length-1].r-cv[0].r),y=v=>188-164*v/max
 let grid=''
 for(let i=0;i<=4;i++){
 let b=y(max*i/4)
 grid+='<path d="M42 '+b+'H428" stroke="#344152"/>'+label(34,b+5,Math.round(max*i/4),14,muted,'end')
 }
 for(let i=0;i<=3;i++){let p=cv[Math.round(i*(cv.length-1)/3)];grid+=label(x(p),208,p.r,14,muted,'middle')}
 let traces=['hp','tq'].map((v,i)=>'<polyline fill="none" stroke="'+(i?'#61ceef':accent)+'" stroke-width="3" points="'+cv.map(p=>x(p)+','+y(p[v])).join(' ')+'"/>').join('')
 $('list').innerHTML='<div class="split"><svg viewBox="0 0 455 236" role="img" aria-label="Power and torque by engine speed">'+grid+traces+label(235,230,'RPM',14,muted,'middle')+'</svg><aside><h2>'+esc(car.model)+'</h2><h3>'+r.peak_hp+' HP at '+r.peak_hp_rpm+' RPM</h3><h3 style="color:#61ceef">'+r.peak_tq+' LB-FT at '+r.peak_tq_rpm+' RPM</h3><p>'+r.peak_boost+' PSI peak boost · '+r.weight_lb+' lb</p><p>Redline '+Math.round(r.redline)+' RPM</p><button data-act="owned">Owned parts</button></aside></div>'
 note('Simulated engine output · '+fit.length+' installed parts. '+r.flags.map(esc).join(' '))
}
function drive(){
 $('list').innerHTML='<div class="split"><div><img alt="" src="'+pictures[car.id]+'"></div><aside><h2>'+esc(car.make+' '+car.model)+'</h2><p>Choose a quarter-mile simulation.</p><div class="inline"><button class="primary" data-act="trial">Time trial</button><button data-act="race">Race stock build</button></div><div id="run"></div></aside></div>'
 note('Personal best · '+(state.best[car.id]?state.best[car.id].toFixed(2)+' s':'No runs yet'))
}
function run(race){
 clearInterval(timer)
 let r=report,stock=race?sim.run(car.id,[]):null,started=Date.now()
 $('run').innerHTML='<progress max="1" value="0" aria-label="Simulating pass"></progress>'
 timer=setInterval(()=>{
 let pct=Math.min(1,(Date.now()-started)/1250)
 $('run').firstChild.value=pct
 if(pct<1)return
 clearInterval(timer)
 state.best[car.id]=Math.min(r.et,state.best[car.id]||Infinity)
 $('run').innerHTML='<h3>'+r.et.toFixed(2)+' s · '+r.trap_mph+' MPH</h3><p>'+(race?(r.et<stock.et?'Win':r.et===stock.et?'Tie':'Loss')+' · Stock '+stock.et.toFixed(2)+' s':'0–60 MPH in '+r.zero_60.toFixed(2)+' s')+'</p>'
 note('Personal best · '+state.best[car.id].toFixed(2)+' s');refresh()
 },30)
}
function action(el){
 const k=el.dataset.act,id=el.dataset.id
 if(k==='garage'||k==='home')goGarage(k==='garage')
 else if(k==='back')closeMenu()
 else if(k==='select')choose(+id)
 else if(k==='prev'||k==='next')choose(state.index+(k==='next'?1:-1))
 else if(k==='buy')buy(sim.PARTS[id])
 else if(k==='toggle')toggle(sim.PARTS[id])
 else if(k==='trial'||k==='race')run(k==='race')
 else openMenu(k)
}
document.addEventListener('click',e=>{let a=e.target.closest('[data-act]');if(a&&!a.disabled)action(a);else if(e.target===$('overlay'))closeMenu()})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(page)closeMenu();else goGarage(false)}
 if(!page&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();cycleCar(e.key==='ArrowRight'?1:-1)}
 if(e.target.matches('g[data-act]')&&[' ','Enter'].includes(e.key)){e.preventDefault();action(e.target)}
})
refresh()
if(typeof location!=='undefined'&&['#drive','#store','#dyno','#owned'].includes(location.hash))openMenu(location.hash.slice(1))
let startTouch
$('stage').addEventListener('touchstart',event=>{if(event.touches.length===1)startTouch=event.touches[0]},{passive:true})
$('stage').addEventListener('touchend',event=>{
 if(!startTouch||page)return
 let t=event.changedTouches[0],dx=t.clientX-startTouch.clientX,dy=t.clientY-startTouch.clientY
 startTouch=null
 if(matchMedia('(orientation:portrait)').matches)[dx,dy]=[dy,-dx]
 if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)choose(state.index+(dx<0?1:-1))
},{passive:true})
