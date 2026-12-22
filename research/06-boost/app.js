(()=>{
const L=BoostLab,E=L.E,$=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fill=(id,list)=>$(id).innerHTML=list.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
const names=o=>Object.entries(o).map(([k,v])=>[k,v.name]);
fill('engine',E.presets.map(p=>[p.id,p.name]));
fill('sys',Object.keys(E.compressors).filter(L.boosted).map(k=>[k,E.compressors[k][0]]));
fill('pipe',names(L.PIPES));fill('valve',names(L.VALVES));fill('control',names(L.CONTROLS));
fill('cooler',COOLERS.map(c=>[c.id,c.name]));
const keys=['engine','sys','target','header','pipe','cooler','valve','control'];
// Header names follow the engine layout.
const headers=()=>{const v=$('header').value||L.DEFAULTS.header,k=L.LAYOUT[$('engine').value];fill('header',Object.keys(L.HEADERS).map(t=>[t,L.headerFor(k,t).name]));$('header').value=v};
$('engine').value=L.DEFAULTS.engine;headers();
for(const k of keys)$(k).value=L.DEFAULTS[k];
let pin=null,now=null;

function chart(box,title,unit,xLabel,series){
 const W=340,H=220,l=40,r=8,t=8,b=28,all=series.flatMap(s=>s.data);
 const xs=all.map(d=>d[0]),ys=all.map(d=>d[1]);
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(0,...ys),y1=Math.max(1,...ys)*1.05;
 const X=v=>l+(v-x0)/(x1-x0||1)*(W-l-r),Y=v=>H-b-(v-y0)/(y1-y0||1)*(H-t-b);
 let svg='';
 for(let i=0;i<=4;i++){const v=y0+(y1-y0)*i/4;svg+=`<line class="grid" x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l-5}" y="${Y(v)+4}" text-anchor="end">${Math.round(v)}</text>`}
 for(let i=0;i<=3;i++){const v=x0+(x1-x0)*i/3;svg+=`<text x="${X(v)}" y="${H-12}" text-anchor="${i?i===3?'end':'middle':'start'}">${x1<20?v.toFixed(2):Math.round(v)}</text>`}
 svg+=`<text x="${(W+l)/2}" y="${H-1}" text-anchor="middle">${xLabel}</text>`;
 for(const s of [...series].reverse())svg+=`<polyline fill="none" stroke="var(--${s.pin?'pin':'cur'})" stroke-width="2" ${s.pin?'stroke-dasharray="5 4"':''} points="${s.data.map(d=>X(d[0]).toFixed(1)+','+Y(d[1]).toFixed(1)).join(' ')}"/>`;
 svg+=`<line class="cursor" y1="${t}" y2="${H-b}" stroke="var(--mute)" visibility="hidden"/>`;
 const card=document.createElement('div');card.className='card';
 card.innerHTML=`${esc(title)}, ${unit}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)} chart">${svg}</svg><small>Touch or hover for values</small>`;
 const el=card.querySelector('svg'),line=card.querySelector('.cursor'),read=card.querySelector('small');
 const move=e=>{const box=el.getBoundingClientRect(),k=Math.min(box.width/W,box.height/H),px=(e.clientX-box.left-(box.width-W*k)/2)/k;
  const v=Math.max(x0,Math.min(x1,x0+(px-l)/(W-l-r)*(x1-x0)));
  line.setAttribute('x1',X(v));line.setAttribute('x2',X(v));line.setAttribute('visibility','visible');
  read.textContent=`${x1<20?v.toFixed(2):Math.round(v)} ${xLabel}: `+series.map(s=>{const d=s.data.reduce((a,c)=>Math.abs(c[0]-v)<Math.abs(a[0]-v)?c:a);return`${s.pin?'pinned':'current'} ${d[1].toFixed(1)} ${unit}`}).join(' · ')};
 el.addEventListener('pointermove',move);el.addEventListener('pointerdown',move);
 $(box).appendChild(card);
}
function run(){
 headers();
 const input={flat:$('flat').checked};
 for(const k of keys)input[k]=$(k).value;
 input.target=Math.max(4,Math.min(40,Number(input.target)||L.DEFAULTS.target));
 const turbo=L.boosted(input.sys)==='turbo';
 $('header').disabled=$('pipe').disabled=!turbo;
 try{
  const x=L.setup(input,COOLERS),pull=L.pull(x),sh=L.shift(x);
  now={x,pull,sh,name:`${E.compressors[input.sys][0]} · ${input.target} psi`};
 }catch(e){$('notes').innerHTML=`<li>${esc(e.message)}</li>`;return}
 draw();
}
function draw(){
 const {x,pull,sh}=now,s=x.s;
 $('design').textContent=x.kind==='turbo'?`${x.family}: ${L.H.SPEC[x.family].why}`:'';
 const stat=(label,value,old,digits,unit)=>{const d=pin&&value!=null&&old!=null?value-old:null;
  return`<div class="card"><small>${label}</small><b>${value==null?'—':value.toFixed(digits)} ${unit}</b><small>${d===null?'&nbsp;':(d>=0?'+':'')+d.toFixed(digits)+' vs pinned'}</small></div>`};
 $('stats').innerHTML=stat('Peak power',pull.peakHp,pin?.pull.peakHp,0,'hp')+stat('Peak torque',pull.peakTq,pin?.pull.peakTq,0,'lb-ft')
  +stat('Peak boost',pull.peakBoost,pin?.pull.peakBoost,1,'psi')+stat('Surge on shift',sh.surgeMs,pin?.sh.surgeMs,0,'ms')
  +stat('Boost back after shift',sh.recoverMs,pin?.sh.recoverMs,0,'ms')
  +(x.kind==='turbo'?stat('Lowest turbo speed',sh.minKrpm,pin?.sh.minKrpm,0,'krpm'):'');
 $('notes').innerHTML=L.coach(x,pull,sh).map(n=>`<li>${esc(n)}</li>`).join('');
 $('pinkey').hidden=!pin;
 $('pinkey').lastChild.textContent=pin?`Pinned: ${pin.name}`:'Pinned';
 $('shiftinfo').textContent=`Full throttle at ${sh.r1} rpm, ${s.flat?'ignition cut':'throttle lift'} for ${Math.round(sh.duration*1000)} ms, back on at ${sh.r2} rpm. Recovery means 90% of pipe pressure in the next gear.`;
 $('pull').innerHTML=$('shift').innerHTML='';
 const series=f=>[{data:f(now)},...(pin?[{data:f(pin),pin:true}]:[])];
 chart('pull','Power','hp','rpm',series(o=>o.pull.rows.map(r=>[r.n,r.hp])));
 chart('pull','Torque','lb-ft','rpm',series(o=>o.pull.rows.map(r=>[r.n,r.tq])));
 chart('pull','Boost','psi','rpm',series(o=>o.pull.rows.map(r=>[r.n,r.psi])));
 chart('shift','Charge pipe pressure','psi','seconds',series(o=>o.sh.trace.map(r=>[r.t,r.psi])));
 chart('shift',x.kind==='turbo'?'Turbo speed':'Blower speed','krpm','seconds',series(o=>o.sh.trace.map(r=>[r.t,r.krpm])));
 const rows=pull.rows.filter((r,i)=>i%10===0||i===pull.rows.length-1);
 $('table').innerHTML='<table><tr><th>rpm</th><th>hp</th><th>lb-ft</th><th>psi</th></tr>'+rows.map(r=>`<tr><td>${Math.round(r.n)}</td><td>${r.hp.toFixed(0)}</td><td>${r.tq.toFixed(0)}</td><td>${r.psi.toFixed(1)}</td></tr>`).join('')+'</table>';
}
for(const k of [...keys,'flat'])$(k).addEventListener('change',run);
$('pin').onclick=()=>{if(now){pin=now;draw()}};
$('unpin').onclick=()=>{pin=null;if(now)draw()};
run();
})();
