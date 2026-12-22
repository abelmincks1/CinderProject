(()=>{
const L=BoostLab,E=L.E,$=id=>document.getElementById(id);
// Every name reaches the page as text, never as markup.
function el(tag,props={},...kids){const e=document.createElement(tag);Object.assign(e,props);e.append(...kids);return e}
function svgEl(tag,attrs={},text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!=null)e.textContent=text;return e}
const fill=(id,list)=>$(id).replaceChildren(...list.map(([v,n])=>el('option',{value:v,textContent:n})));
const names=o=>Object.entries(o).map(([k,v])=>[k,v.name]);
const systems=Object.keys(E.compressors).filter(L.boosted),isSet=k=>L.SETS.includes(k);
fill('engine',E.presets.map(p=>[p.id,p.name]));
fill('sys',systems.map(k=>[k,E.compressors[k][0]+(isSet(k)?' · matched pair':'')]));
fill('sys2',[['','Empty'],...systems.filter(k=>L.boosted(k)==='turbo'&&!isSet(k)).map(k=>[k,E.compressors[k][0]])]);
fill('headerConfig',names(L.HEADER_CONFIGS));
fill('pipe',names(L.PIPES));fill('pipeSize',names(L.PIPE_SIZES));fill('valve',names(L.VALVES));fill('control',names(L.CONTROLS));
fill('cooler',COOLERS.map(c=>[c.id,c.name]));
const keys=['engine','sys','target','header','pipe','cooler','pipeSize','valve','control'];
const extras=['headerConfig','sys2','preloadPsi','ecuThresholdPsi','launchRpm'],checks=['flat','twoStep','antiLag'];
// Header names follow the engine layout.
const headers=()=>{const v=$('header').value||L.DEFAULTS.header,k=L.LAYOUT[$('engine').value];fill('header',Object.keys(L.HEADERS).map(t=>[t,L.headerFor(k,t).name]));$('header').value=v};
$('engine').value=L.DEFAULTS.engine;headers();
for(const k of keys)$(k).value=L.DEFAULTS[k];
$('headerConfig').value='single';$('preloadPsi').value=L.CONTROLS[L.DEFAULTS.control].leak;$('ecuThresholdPsi').value=0;$('launchRpm').value=4000;
let pin=null,now=null;

function chart(box,title,unit,xLabel,series){
 const W=340,H=220,l=40,r=8,t=8,b=30,all=series.flatMap(s=>s.data);
 const xs=all.map(d=>d[0]),ys=all.map(d=>d[1]);
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(0,...ys),y1=Math.max(1,...ys)*1.05;
 const X=v=>l+(v-x0)/(x1-x0||1)*(W-l-r),Y=v=>H-b-(v-y0)/(y1-y0||1)*(H-t-b);
 const svg=svgEl('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':title+' chart'});
 for(let i=0;i<=4;i++){const v=y0+(y1-y0)*i/4;svg.append(svgEl('line',{class:'grid',x1:l,x2:W-r,y1:Y(v),y2:Y(v)}),svgEl('text',{x:l-5,y:Y(v)+4,'text-anchor':'end'},y1<10?v.toFixed(1):Math.round(v)))}
 for(let i=0;i<=3;i++){const v=x0+(x1-x0)*i/3;svg.append(svgEl('text',{x:X(v),y:H-15,'text-anchor':i?i===3?'end':'middle':'start'},x1<20?v.toFixed(2):Math.round(v)))}
 svg.append(svgEl('text',{x:(W+l)/2,y:H-3,'text-anchor':'middle'},xLabel));
 for(const s of [...series].reverse())svg.append(svgEl('polyline',{fill:'none',stroke:`var(--${s.pin?'mint':'hot'})`,'stroke-width':2,...(s.pin?{'stroke-dasharray':'5 4'}:{}),points:s.data.map(d=>X(d[0]).toFixed(1)+','+Y(d[1]).toFixed(1)).join(' ')}));
 const line=svgEl('line',{class:'cursor',y1:t,y2:H-b,visibility:'hidden'}),read=el('small',{textContent:'Touch or hover for values'});
 svg.append(line);
 const move=e=>{const box=svg.getBoundingClientRect(),k=Math.min(box.width/W,box.height/H),px=(e.clientX-box.left-(box.width-W*k)/2)/k;
  const v=Math.max(x0,Math.min(x1,x0+(px-l)/(W-l-r)*(x1-x0)));
  line.setAttribute('x1',X(v));line.setAttribute('x2',X(v));line.setAttribute('visibility','visible');
  read.textContent=`${x1<20?v.toFixed(2):Math.round(v)} ${xLabel}: `+series.map(s=>{const d=s.data.reduce((a,c)=>Math.abs(c[0]-v)<Math.abs(a[0]-v)?c:a);return`${s.pin?'pinned':'current'} ${d[1].toFixed(1)} ${unit}`}).join(' · ')};
 svg.addEventListener('pointermove',move);svg.addEventListener('pointerdown',move);
 $(box).append(el('div',{className:'card'},`${title}, ${unit}`,svg,read));
}
// Read a number field, keep it inside its limits and show the value actually used.
function number(id,fallback,lo,hi){const raw=$(id).value.trim(),v=raw===''?NaN:Number(raw),n=Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):fallback;$(id).value=n;return n}
// Show only the controls the current hardware can use.
function fit(changed){
 headers();
 const sys=$('sys').value,turbo=L.boosted(sys)==='turbo',set=isSet(sys);
 if(changed==='sys')$('headerConfig').value=set?'twin':$('sys2').value?'twin':'single';
 if(changed==='headerConfig'&&!set)$('sys2').value=$('headerConfig').value==='twin'?sys:'';
 if(changed==='control'&&$('control').value!=='electronic')$('preloadPsi').value=L.CONTROLS[$('control').value].leak;
 if(set||!turbo)$('sys2').value='';
 $('header').disabled=$('pipe').disabled=!turbo;$('headerConfig').disabled=!turbo||set;
 $('sys2Box').hidden=!turbo||set||$('headerConfig').value!=='twin';
 const fitted=$('valve').value!=='none',ecu=$('control').value==='electronic';
 $('control').disabled=!fitted;$('preloadBox').hidden=!fitted||ecu;$('thresholdBox').hidden=!fitted||!ecu;
 $('launchBox').hidden=!$('twoStep').checked;$('antiLagBox').hidden=!$('twoStep').checked||!turbo;
}
function run(changed){
 fit(changed);
 const input={flat:$('flat').checked};
 for(const k of keys)input[k]=$(k).value;
 input.target=number('target',L.DEFAULTS.target,4,40);
 if(L.boosted(input.sys)==='turbo'){input.headerConfig=$('headerConfig').value;if($('sys2').value)input.sys2=$('sys2').value}
 if(!$('preloadBox').hidden)input.preloadPsi=number('preloadPsi',L.CONTROLS[input.control].leak,...L.LIMITS.preloadPsi);
 if(!$('thresholdBox').hidden)input.ecuThresholdPsi=number('ecuThresholdPsi',0,...L.LIMITS.ecuThresholdPsi);
 if($('twoStep').checked){input.launchRpm=number('launchRpm',4000,L.LIMITS.launchRpm[0],E.presets.find(p=>p.id===input.engine).red);input.antiLag=!$('antiLagBox').hidden&&$('antiLag').checked}
 try{
  const x=L.setup(input,COOLERS),pull=L.pull(x),sh=L.shift(x);
  now={x,pull,sh,name:`${x.compressor[0]} · ${input.target} psi`};
 }catch(e){
  // Hardware that does not fit gets the reason and no stale numbers.
  if(!(e instanceof RangeError))console.error(e);
  now=null;$('result').hidden=true;$('pin').disabled=true;$('design').textContent='';
  $('verdict').textContent='This combination does not fit';$('notes').replaceChildren(el('li',{textContent:e.message}));$('bar').textContent=e.message;return;
 }
 $('result').hidden=false;$('pin').disabled=false;draw();
}
function draw(){
 const {x,pull,sh}=now,s=x.s,before=pin?.sh.launch,l=sh.launch;
 $('design').textContent=x.kind==='turbo'?`${x.family}: ${L.H.SPEC[x.family].why}`:'';
 const stat=(label,value,old,digits,unit)=>{const d=pin&&value!=null&&old!=null?value-old:null;
  return el('div',{className:'card'},el('small',{textContent:label}),el('b',{textContent:`${value==null?'—':value.toFixed(digits)} ${unit}`}),el('small',{textContent:d===null?'\u00a0':(d>=0?'+':'')+d.toFixed(digits)+' vs pinned'}))};
 $('stats').replaceChildren(stat('Peak power',pull.peakHp,pin?.pull.peakHp,0,'hp'),stat('Peak torque',pull.peakTq,pin?.pull.peakTq,0,'lb-ft'),
  stat('Peak boost',pull.peakBoost,pin?.pull.peakBoost,1,'psi'),stat('Surge on shift',sh.surgeMs,pin?.sh.surgeMs,0,'ms'),
  stat('Boost back after shift',sh.recoverMs,pin?.sh.recoverMs,0,'ms'),
  ...(x.kind==='turbo'?[stat('Lowest turbo speed',sh.minKrpm,pin?.sh.minKrpm,0,'krpm')]:[]),
  stat('Charge pipe volume',x.volume,pin?.x.volume,1,'L'),stat('Cooler effectiveness',x.effectiveness,pin?.x.effectiveness,0,'%'),
  ...(l?[stat('Boost held on 2-step',l.preloadPsi,before?.preloadPsi,1,'psi'),stat('Boost after launch',l.recoverMs,before?.recoverMs,0,'ms')]:[]));
 const notes=L.coach(x,pull,sh);
 $('verdict').textContent=notes.length?'What is limiting this setup':'No bottleneck found';
 $('notes').replaceChildren(...notes.map(n=>el('li',{textContent:n})));
 $('bar').textContent=`${pull.peakHp.toFixed(0)} hp · ${pull.peakBoost.toFixed(1)} psi · surge ${sh.surgeMs} ms · back in ${sh.recoverMs??'—'} ms`;
 $('pinkey').hidden=!pin;
 $('pinkey').lastChild.textContent=pin?`Pinned: ${pin.name}`:'Pinned';
 $('shiftinfo').textContent=`Full throttle at ${sh.r1} rpm, ${s.flat?'ignition cut':'throttle lift'} for ${Math.round(sh.duration*1000)} ms, back on at ${sh.r2} rpm. Recovery means 90% of pipe pressure in the next gear.`;
 $('pull').replaceChildren();$('shift').replaceChildren();$('launch').replaceChildren();
 const series=f=>[{data:f(now)},...(pin?[{data:f(pin),pin:true}]:[])];
 chart('pull','Power','hp','rpm',series(o=>o.pull.rows.map(r=>[r.n,r.hp])));
 chart('pull','Torque','lb-ft','rpm',series(o=>o.pull.rows.map(r=>[r.n,r.tq])));
 chart('pull','Boost','psi','rpm',series(o=>o.pull.rows.map(r=>[r.n,r.psi])));
 chart('shift','Charge pipe pressure','psi','seconds',series(o=>o.sh.trace.map(r=>[r.t,r.psi])));
 chart('shift',x.kind==='turbo'?'Turbo speed':'Blower speed','krpm','seconds',series(o=>o.sh.trace.map(r=>[r.t,r.krpm])));
 $('launchPart').hidden=!l;
 if(l){
  $('launchinfo').textContent=`Held at ${l.rpm} rpm for ${(l.holdMs/1000).toFixed(1)} s on the ignition cut${l.antiLag?' with anti-lag':''}, then released with the clutch holding that speed. Target pipe pressure there is ${l.goalPsi.toFixed(1)} psi.`;
  const both=f=>[{data:f(l)},...(before?[{data:f(before),pin:true}]:[])];
  chart('launch','Launch pipe pressure','psi','seconds',both(o=>o.trace.map(r=>[r.t,r.psi])));
  chart('launch',x.kind==='turbo'?'Launch turbo speed':'Launch blower speed','krpm','seconds',both(o=>o.trace.map(r=>[r.t,r.krpm])));
 }
 const row=(tag,cells)=>el('tr',{},...cells.map(c=>el(tag,{textContent:c})));
 $('table').replaceChildren(el('table',{},row('th',['rpm','hp','lb-ft','psi']),...pull.rows.filter((r,i)=>i%10===0||i===pull.rows.length-1).map(r=>row('td',[Math.round(r.n),r.hp.toFixed(0),r.tq.toFixed(0),(Math.round(r.psi*10)/10+0).toFixed(1)]))));
}
for(const k of [...keys,...extras,...checks])$(k).addEventListener('change',()=>run(k));
$('pin').onclick=()=>{if(now){pin=now;draw()}};
$('unpin').onclick=()=>{pin=null;if(now)draw()};
run();
})();
