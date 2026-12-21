'use strict';
const $=id=>document.getElementById(id),E=EngineLab,F=(v,d=0)=>(Math.abs(v)<.5*10**(-d)?0:Number(v)).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={play:'M6 3 20 12 6 21Z',stop:'M5 5h14v14H5Z',reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',pin:'M16 3l5 5-4 1-5 5-1 5-6-6 5-1 5-5zM8 16l-5 5',log:'M5 4h14v16H5ZM9 9h6m-6 4h6m-6 4h4',graph:'M3 3v18h18M6 15l5-6 4 3 6-8',book:'M3 5q4-2 9 0 5-2 9 0v15q-5-2-9 0-5-2-9 0ZM12 5v15',sound:'M4 9h4l5-4v14l-5-4H4ZM16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h5l5-4v14l-5-4H3ZM17 9l5 6m0-6-5 6',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',tune:'M4 6h5m4 0h7M4 18h8m4 0h4M9 3v6h4V3zM12 15v6h4v-6z',air:'M4 12a8 8 0 1 1 8 8H3v-5h9a3 3 0 1 0-3-3m-5 0h7',fuel:'M4 21V4h10v17M2 21h14M5 10h8m1 3h2v4a2 2 0 1 0 4 0V8l-3-3',block:'M3 8h4l3-3h6l2 3h3v10H9l-3-3H3ZM10 2h6M1 10v5',cam:'M3 10l4-6h10l4 6-4 10H7zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',cell:'M3 17a10 10 0 1 1 18 0M12 15l5-7M6 17h12'};
const ico=k=>'<svg viewBox="0 0 24 24" class="ico" fill="'+(['play','stop'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=ico(i.dataset.i));
const seed=(id,name,changes)=>({...E.presets.find(p=>p.id===id),...changes,label:name});
const setups=[seed('lt1','LT1 · Street turbo',{sys:'mid',target:10,injector:1050,pump:420,hardware:'forged',lambda:.84}),seed('jz','2JZ · E85 single',{sys:'large',target:25,injector:1700,pump:495,cam:'sport',hardware:'forged',fuel:'e85',ic:85,lambda:.84}),seed('ls','5.3 LS · Turbo truck',{sys:'large',target:15,injector:1050,pump:450,hardware:'forged',cam:'boost',lambda:.84}),seed('lsa','LSA · Overdrive',{ratio:3.08,injector:1050,pump:450,hardware:'forged',lambda:.84,ic:85}),...E.presets];
const opt=(id,name)=>'<option value="'+esc(id)+'">'+esc(name)+'</option>';
$('profile').innerHTML='<optgroup label="Workshop builds">'+setups.slice(0,4).map((p,i)=>opt(i,p.label)).join('')+'</optgroup><optgroup label="Base configurations">'+setups.slice(4).map((p,i)=>opt(i+4,p.name)).join('')+'</optgroup>';
let c,b,test,rpm=4500,view='dyno',mode=0,run=null,pinned=null,history=[],states={},counter=0,meters={},replay=null,complete=false,toastTimer;
const key='Cinder.05.01.R1',persist=()=>{try{localStorage.setItem(key,JSON.stringify({history:history.map(({curve,...rest})=>rest),counter}))}catch(e){$('storage').textContent='Storage unavailable. Export to keep this review.'}};
try{const l=JSON.parse(localStorage.getItem(key));if(l){history=l.history.slice(0,20).map(r=>({...r,curve:E.ramp(E.build(r.c),r.initial)}));counter=l.counter}}catch(e){$('storage').textContent='Run history is temporary in this browser.'}
$('count').textContent=history.length;
function toast(t){$('pop').textContent=t;$('pop').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('pop').hidden=true,2600)}
function ask(t,p,fn){const d=$('confirm');$('confirmTitle').textContent=t;$('confirmText').textContent=p;d.returnValue='';d.onclose=()=>{if(d.returnValue==='yes')fn()};d.showModal()}
function dynoState(){if(states[c.id]?.ambient!==c.ambient)states[c.id]={...E.initialState(b),ambient:c.ambient};return states[c.id]}
function syncControls(){
 for(const input of document.querySelectorAll('[data-key]')){
  const k=input.dataset.key;
  if(input.type==='checkbox')input.checked=c[k];else input.value=c[k];
  if(input.type==='range'){input.style.setProperty('--p',100*(c[k]-input.min)/(input.max-input.min)+'%');$('out-'+k).textContent=F(c[k],input.dataset.d)+' '+input.dataset.unit}
 }
 const pd=c.sys==='pd',cent=c.sys==='cent',na=c.sys==='na';
 for(const [k,h] of Object.entries({rotor:!pd,ratio:!(pd||cent),target:na||pd,ic:na}))$('f-'+k).hidden=h;
 $('sysNote').textContent=na?'Ambient pressure and intake geometry set the charge.':pd?'Boost follows displaced air per turn and engine demand.':cent?'Reference head at 6,500 rpm and 2.10 drive. Actual pressure varies with speed.':'Boost request is upstream of the intake ports. Flow and shaft response limit delivered pressure.';
 $('camNote').textContent=b.g.duration+'° seat duration  ·  '+F(b.g.lift,1)+' mm lift  ·  '+b.g.close+'° closing ABDC';
 $('blockSpec').innerHTML=F(c.bore,2)+' × '+F(c.stroke,1)+' mm<br>'+F(c.cr,1)+' : 1 &nbsp; CR';
 $('lit').textContent=F(b.g.V*1000,1)+' L '+(c.cyl===8?'V8':'I'+c.cyl);
 $('title').textContent=c.name;
 $('subtitle').textContent=F(b.g.V*1000,1)+' L '+(c.cyl===8?'V8':'I'+c.cyl)+'   /   '+E.compressors[c.sys][0]+'   /   '+({gas:'93 AKI',e50:'E50',e85:'E85'})[c.fuel];
}
const slider=(k,label,min,max,step,unit='',d=0)=>'<div class="ctrl" id="f-'+k+'"><label for="c-'+k+'">'+label+'<output id="out-'+k+'"></output></label><input id="c-'+k+'" type="range" data-key="'+k+'" data-unit="'+unit+'" data-d="'+d+'" min="'+min+'" max="'+max+'" step="'+step+'"></div>';
const choice=(k,label,items)=>'<div class="ctrl" id="f-'+k+'"><label for="c-'+k+'">'+label+'</label><select id="c-'+k+'" data-key="'+k+'">'+Object.entries(items).map(([v,l])=>opt(v,Array.isArray(l)?l[0]:l)).join('')+'</select></div>';
function group(k,title,inner,open=false){return '<details class="group" '+(open?'open':'')+'><summary>'+ico(k)+title+'</summary><div>'+inner+'</div></details>'}
$('groups').innerHTML=group('air','Induction',choice('sys','Air supply',E.compressors)+slider('target','Boost request',0,40,.5,'psi',1)+slider('rotor','Rotor volume',1,4,.01,'L',2)+slider('ratio','Drive ratio',1.2,3.8,.01,'×',2)+slider('ic','Intercooler',0,95,1,'%')+'<div class="fieldnote" id="sysNote"></div>',true)+group('cam','Cam & cylinder heads',choice('cam','Profile',E.profiles)+'<div class="fieldnote" id="camNote"></div>'+slider('advance','Cam advance',-10,10,1,'°')+slider('head','Port flow area',70,135,1,'%')+slider('length','Intake runner',180,540,1,'mm')+slider('exhaust','Exhaust area',60,160,1,'%'),true)+group('fuel','Fuel & spark',choice('fuel','Fuel',{gas:'Pump gasoline · 93 AKI',e50:'E50 blend',e85:'E85 blend'})+slider('injector','Injector per cylinder',200,2600,5,'cc/min')+slider('pump','Fuel pump',130,850,5,'L/h')+slider('lambda','Target lambda',.7,1.1,.01,'λ',2)+slider('phase','50% burn angle',1,30,1,'° ATDC')+'<label class="bool"><input type="checkbox" data-key="protection">Automatic timing retard</label><p class="fieldnote">CA50 describes combustion phasing. Injector flow is a port-equivalent estimate.</p>')+group('block','Short block',choice('hardware','Internals',{standard:'Standard',forged:'Forged'})+slider('bore','Bore',75,112,.05,'mm',2)+slider('stroke','Stroke',70,115,.1,'mm',1)+slider('cr','Compression ratio',7.5,14,.1,': 1',1)+slider('red','Rev limit',5000,9800,100,'rpm')+'<p class="fieldnote">Strength raises the warning thresholds. Geometry changes are virtual and bypass catalog fitment.</p>')+group('cell','Test conditions',slider('rate','Sweep rate',500,2400,50,'rpm/s')+slider('load','Load command',30,100,1,'%')+slider('ambient','Ambient',-5,45,1,'°C')+slider('baro','Air pressure',75,105,.025,'kPa',3)+slider('wall','Wall heat loss',10,32,1,'%')+'<p class="fieldnote">Changing ambient starts a fresh thermal state. Other adjustments retain session heat.</p>');
$('groups').addEventListener('input',e=>{const a=e.target,k=a.dataset.key;if(!k||run)return;c[k]=a.type==='range'?+a.value:a.type==='checkbox'?a.checked:a.value;if(k==='ambient')delete states[c.id];preview()});
function setup(i){if(run)return;$('profile').value=i;c={...setups[i]};preview(true)}
$('profile').onchange=e=>setup(+e.target.value);$('reset').onclick=()=>{setup(+$('profile').value);toast('Selected setup restored.')};
function mobile(show){if(show)$('setupPanel').scrollTop=0;$('setupPanel').classList.toggle('open',show);$('mobileTune').innerHTML=ico('tune')+(show?'Close':'Setup');$('mobileTune').setAttribute('aria-expanded',show);if(!show&&(innerWidth<=850||innerHeight<520&&innerWidth<=1020))window.scrollTo(0,0)}
$('mobileTune').onclick=()=>mobile(!$('setupPanel').classList.contains('open'));$('done').onclick=()=>mobile(false);
function preview(change=false){
 replay=null;complete=false;b=E.build(c);syncControls();test=E.sweep(b,dynoState());if(change)comparisonOptions(true);
 rpm=Math.min(c.red,rpm);draw();
}
function comparisonOptions(reset=false){
 const v=$('compare').value,i=E.presets.findIndex(p=>p.id===c.id);
 $('compare').innerHTML=opt('','No overlay')+(refs.stocks[i]?opt('old','v0.4.11 · stock'):'')+opt('std','R1 · base setup')+(pinned?opt('pin','Pinned · '+pinned.c.name.split(' ·')[0]):'')+history.map(r=>opt('L'+r.id,'Pull '+r.id+' · '+r.c.name.split(' ·')[0])).join('');
 $('compare').value=reset?(pinned?'pin':''):[...$('compare').options].some(o=>o.value===v)?v:'';
}
let standardCurve,standardIndex;function overlay(){let v=$('compare').value,i=E.presets.findIndex(p=>p.id===c.id);
 if(v==='old')return refs.stocks[i];if(v==='std'){if(standardIndex!==i){standardIndex=i;standardCurve=E.sweep(E.build(E.presets[i]))}return standardCurve}
 if(v==='pin')return pinned.curve;return history.find(h=>'L'+h.id===v)?.curve}
$('compare').onchange=()=>draw();
$('pin').onclick=()=>{pinned={c:{...c},curve:test};comparisonOptions();$('compare').value='pin';draw();toast('Curve pinned. Change a setting to compare.')};
const pairs=[[['hp','Power','hp',0],['tq','Torque','lb-ft',0]],[['mass','Air','g/s',1],['cfm','Flow','SCFM',0]],[['demand','Requested','g/s',1],['fuel','Delivered','g/s',1]],[['pressureUse','Cylinder','%',0],['speedUse','Speed','%',0]]];
const colors=['#ff703e','#64d2ff'],value=(r,k)=>r[k]*(k.endsWith('Use')?100:1);
$('modes').onclick=e=>{if(!e.target.dataset.m)return;mode=+e.target.dataset.m;for(let a of $('modes').children)a.classList.toggle('active',+a.dataset.m===mode);draw()};
const near=(rows,n)=>rows.reduce((a,z)=>Math.abs(n-a.n)<=Math.abs(n-z.n)?a:z);
const coord=()=>near(test.rows,rpm);
let axis,plotWidth;
function renderGraph(data){
 const w=$('graph').clientWidth,h=$('graph').clientHeight;if(!w)return;
 const p=pairs[mode],left=w<500?40:50,top=39,bot=h-29,right=w-18,
 over=overlay(),ov=over?.rows.filter(r=>r.n<=c.red&&Number.isFinite(r[p[0][0]]))||[];
 const all=test.rows.concat(ov).flatMap(r=>p.map(([k])=>value(r,k))),high=Math.max(1,...all,mode===3?105:0),rough=high/5,mag=10**Math.floor(Math.log10(rough));
 const step=mag*[1,1.5,2,2.5,3,4,5,6,8,10].find(x=>x>=rough/mag),max=step*Math.ceil(high*1.025/step),low=Math.min(0,step*Math.floor(Math.min(...all)/step));
 const X=n=>left+(n-1000)*(right-left)/(c.red-1000),Y=v=>bot-(v-low)*(bot-top)/(max-low);
 axis={X,Y,w,h,left,top,bot,right};plotWidth=w;
 const txt=(x,y,str,col='#aab0b9',anchor='middle',size=12)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+col+'" text-anchor="'+anchor+'">'+str+'</text>';
 const line=(a,b,d,e,col,dash='')=>'<path stroke="'+col+'" stroke-dasharray="'+dash+'" d="M'+a+' '+b+'L'+d+' '+e+'"/>';
 let s='<svg width="'+w+'" height="'+h+'" font-family="ui-monospace,Consolas,monospace"><defs><linearGradient id="wash" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#ff6228" stop-opacity=".17"/><stop offset="1" stop-color="#ff6228" stop-opacity=".005"/></linearGradient></defs>';
 for(let v=low;v<=max+.001;v+=step)s+=line(left,Y(v),right,Y(v),'#363940')+txt(left-8,Y(v)+4,F(v,step<1?1:0),'#9da4ae','end',w<500?11:12);
 const ns=w<510?2000:1000;
 for(let n=1000;n<=c.red;n+=ns){if(c.red-n<.55*ns)break;s+=line(X(n),top,X(n),bot,'#303339','3 4')+txt(X(n),bot+20,F(n))}
 s+=line(right,top,right,bot,'#a15644','4 4')+txt(right-1,bot+20,F(c.red),'#ff916c','end');
 if(mode===3)s+=line(left,Y(100),right,Y(100),'#e2b674','5 4');
 if(low<0)s+=line(left,Y(0),right,Y(0),'#868c92');
 const path=(arr,k)=>arr.map((r,i)=>(i?'L':'M')+X(r.n).toFixed(2)+' '+Y(value(r,k)).toFixed(2)).join(' ');
 if(data.length>1)s+='<path fill="url(#wash)" d="'+path(data,p[0][0])+'L'+X(data.at(-1).n)+' '+Y(0)+'H'+left+'Z"/>';
 for(let i=0;i<2;i++){
  const [k,name,u,d]=p[i],a=left+i*(w<500?(right-left)/2:200);
  if(ov.length)s+='<path d="'+path(ov,k)+'" class="plotline" stroke="'+colors[i]+'" stroke-dasharray="5 5" stroke-opacity=".52" stroke-width="1.7"/>';
  s+='<path d="'+path(data,k)+'" class="plotline" stroke="'+colors[i]+'" stroke-width="2.8"/>';
  s+=line(a,16,a+12,16,colors[i])+txt(a+17,20,(w<430?([['Power','Torque'],['Air','Flow'],['Need','Actual'],['Load','Speed']][mode][i]):name)+' '+F(value(coord(),k),d)+' '+u,colors[i],'start',w<400?11:13);
 }
 if(!run&&over&&!ov.length)s+=txt((left+right)/2,top+17,'No archived channel for this view','#ffc687');
 const r=coord();s+=line(X(r.n),top,X(r.n),bot,'#d9dce2','4 4');
 p.forEach(([k],i)=>s+='<circle cx="'+X(r.n)+'" cy="'+Y(value(r,k))+'" r="4.8" fill="'+colors[i]+'" stroke="#151619" stroke-width="2"/>');
 $('graph').innerHTML=s+'</svg>';
}
function inspect(n){if(run)return;rpm=near(test.rows,n).n;renderGraph(test.rows);scanner()}
$('cursor').oninput=e=>inspect(test.rows[+e.target.value].n);
function drag(e){if(!axis||run)return;const {left,right} =axis;inspect(1000+(c.red-1000)*(e.clientX-$('graph').getBoundingClientRect().left-left)/(right-left))}
$('graph').onpointerdown=drag;$('graph').onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)drag(e)};
function piston(angle){
 const mm=angle*2*Math.PI;
 const cylinder=(x,y,a,p)=>{const phi=p+mm,h=38-11*Math.cos(phi)-Math.sqrt(28**2-(11*Math.sin(phi))**2)+17;return '<g transform="translate('+x+' '+y+') rotate('+a+' 21 68)"><path d="M0 5H42V60H36V13H6V60H0Z" fill="#454c54" stroke="#858e98"/><path fill="#24292e" d="M6 13H36V60H6Z"/><path d="M21 '+(h+6)+' L'+(21+11*Math.sin(phi))+' '+(66-11*Math.cos(phi))+'" stroke="#a7b1bb" stroke-width="6"/><rect x="7" y="'+h+'" width="28" height="14" rx="1" fill="#d5dbe0"/><path stroke="#525b63" stroke-width="2" d="M7 '+(h+3)+'h28M7 '+(h+7)+'h28"/><rect x="-3" y="0" width="48" height="8" rx="1" fill="#ff6937"/><path stroke="#ffae84" d="M-2 1H44"/></g>'};
 const v=c.cyl===8;
 $('engine').innerHTML=(v?cylinder(54,10,-42,0)+cylinder(54,10,42,Math.PI):[0,1,2].map(i=>cylinder(7+i*46,10,0,i*PI2/3)).join(''))+'<g fill="#30373d" stroke="#98a3ae" stroke-width="3"><rect x="43" y="72" width="64" height="18" rx="6"/><circle cx="75" cy="77" r="19"/><circle cx="75" cy="77" r="9" fill="#191c1f" stroke="#ff713e"/></g><path d="M75 65v7" stroke="#fff" stroke-width="3" transform="rotate('+angle*360+' 75 77)"/>';
}
const PI2=Math.PI*2;
function scanner(){
 const r=coord(),v=F(r.n)+' RPM';
 const ov=overlay(),rr=ov?.rows||[];
 const a=rr.length&&r.n<=rr.at(-1).n?near(rr,r.n):null;
 $('calc').innerHTML='<div class="tablewrap"><table><tr><th>Step</th><th>At '+v+'</th><th>Result</th></tr>'+[
 ['Swept volume','π B² S × cylinders / 4',F(b.g.V*1000,3)+' L'],
 ['Charge pressure',F(r.manifold,2)+' × '+F(.32+.68*c.load/100,3)+' − '+F(r.drop,2)+' + ('+F(r.ram,2)+')',F(r.chargeP,2)+' kPa'],
 ['Air mass','V × rpm / 120 × ρ × filling',F(r.mass,2)+' g/s'],
 ['Fuel supply',F(r.demand,2)+' g/s requested',F(r.fuel,2)+' g/s'],
 ['Fuel energy','Delivered fuel × LHV',F(r.fuelEnergy,2)+' kW'],
 ['Heat release','Median combustion angle',F(r.ca50,2)+'° ATDC'],
 ['Expansion','40 weighted heat packets',F(100*r.cycle,2)+'%'],
 ['Net work','Brake watts × 120 / rpm',F(r.work,1)+' J/cycle'],
 ['Torque','Cycle work / 4π',F(r.tq*1.355817948,2)+' N·m'],
 ['Crank power',F(r.tq,2)+' × '+F(r.n)+' / 5,252.11',F(r.hp,2)+' hp'],
 ['Brake efficiency','Crank power / fuel power',F(r.bte*100,2)+'%'],
 ['Fuel consumption','Fuel rate / brake power',r.bsfc?F(r.bsfc,1)+' g/kWh':'No net output'],
 ['Mass residual','Difference at final iteration',F(r.residualFlow,6)+' g/s']
 ].map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</table></div>';
 $('delta').hidden=!ov;
 if(ov)$('delta').textContent=a?'Overlay at '+F(a.n)+' rpm  ·  '+F(a.hp,1)+' hp  /  '+F(a.tq,1)+' lb-ft  ·  Current difference '+(r.hp>=a.hp?'+':'')+F(r.hp-a.hp,1)+' hp':'Outside overlay range';$('spot').textContent=v;$('speed').textContent=v;
 $('cursor').max=test.rows.length-1;$('cursor').value=test.rows.indexOf(r);$('cursor').style.setProperty('--p',100*(r.n-1000)/(c.red-1000)+'%');
 const fields=[['Power',r.hp,'hp'],['Torque',r.tq,'lb-ft'],['Boost',r.psi,'psi',1],['Charge air',r.iat,'°C',1],['Mass flow',r.mass,'g/s',1],['Airflow',r.cfm,'SCFM'],['Filling',r.ve*100,'%',1],['Lambda',r.lambda,'λ',3],['Brake MEP',r.bar,'bar',1],['Piston speed',r.vp,'m/s',1],['Retard',r.retard,'°',1],['Fuel rate',r.fuel,'g/s',1]];
 $('scan').innerHTML=fields.map(([k,v,u,d])=>'<div><small>'+k+'</small><b>'+F(v,d)+'</b><span>'+u+'</span></div>').join('');
 const meter=(label,v)=>'<div class="between"><span>'+label+'</span><code>'+F(v*100,1)+'%</code></div><div class="meter"><i style="width:'+Math.min(100,v*100)+'%;background:'+(v>1?'#ff8a4e':'#64cffa')+'"></i></div>';
 $('balance').innerHTML='<div><div class="label">Crank balance · hp</div>'+[['Gross indicated',r.gross],['Gas exchange',-r.pumping],['Friction',-r.friction],['Belt drive',-r.belt],['Brake output',r.hp]].map(([a,z])=>'<div class="between"><span>'+a+'</span><code>'+F(z,1)+'</code></div>').join('')+'</div><div><div class="label">Capacity used</div>'+meter('Cylinder load',r.pressureUse)+meter('Piston speed',r.speedUse)+meter('Fuel demand',r.fuelUse)+'</div>';
 piston(run?r.time*4.5:r.n/1400);
}
function metrics(o){
 const compare=overlay(),offset=compare?o.peakHp-(compare.peakHp??compare.hp):0;
 $('stats').innerHTML=[['Peak power',o.peakHp,'HP',o.peakHpRpm,'orange'],['Peak torque',o.peakTq,'LB-FT',o.peakTqRpm,'ice'],['Peak boost',o.peakBoost,'PSI',o.rows.find(r=>r.psi===o.peakBoost)?.n,'']].map(([k,x,u,n,col],i)=>'<div class="stat"><div class="row">'+(i===2?ico('cell'):'<i class="marker '+col+'"></i>')+k+'</div><strong class="'+col+'">'+F(x,i===2?1:0)+'</strong><span>'+u+'</span><small>'+(i===2&&x===0?'Unboosted':'at '+F(n)+' rpm')+'</small></div>').join('');
 $('plotStatus').textContent=(run?'Recording · '+F(rpm)+' rpm':complete?(replay?'Replay #'+replay+' · ':'Timed pull · ')+F(test.duration,2)+' s':'Steady preview')+(compare&&!run?'  /  '+(offset>=0?'+':'')+F(offset,1)+' hp vs overlay':'');
}
const notes={'Cylinder load':'Pressure exceeds the proposed BMEP rating. Stronger internals raise capacity without adding power.','Piston speed':'Mean speed exceeds the assembly rating. Shorten stroke or lower the rev limit.','Injector limit':'Demand exceeds 90% injector duty. Delivered lambda rises.','Pump limit':'The pump cannot supply the requested fuel at this boost.','Timing retard':'The knock proxy delayed combustion. Inspect charge temperature and phase.','Knock risk':'Protection is disabled. The model reports risk without cutting output.','Compressor flow':'The compressor cannot sustain requested pressure at this flow.','Bypass open':'Excess rotor delivery exceeds the pressure envelope.','Valve choke':'Valve flow reached the modeled sonic limit.','Net drag':'At this point the cell drives the engine. Negative brake output is retained.'};
function warnings(o){
 const ev=o.events.map(k=>'<p><b>'+esc(k)+' · '+F(o.rows.find(r=>r.guard.includes(k)).n)+' rpm</b> &nbsp;'+(notes[k]||'Review this operating point.')+'</p>');
 $('warnings').innerHTML=ev.join('')||'<p class="green">No modeled limits crossed in this curve.</p>';
}
function temps(x){$('temps').innerHTML=['Coolant','Oil','Core'].map(k=>k+' <b>'+F(x[k.toLowerCase()],1)+' °C</b>').join(' ')+'<span title="Cumulative overload wear exposure, in equivalent seconds">'+(replay&&!run?'Pull wear':'Wear index')+' <b>'+F(replay&&!run?x.exposure:((meters[c.id]||0)+(run?x.exposure:0)),3)+'</b></span>'}
function draw(){if(!test||view!=='dyno'||run)return;rpm=coord().n;metrics(test);renderGraph(test.rows);scanner();warnings(test);temps(replay?test.state:dynoState());$('chartTitle').textContent=['Power curve','Intake air','Fuel flow','Load ratios'][mode]}
window.addEventListener('resize',()=>{if(!run)draw()});
let audio=null,enabled=false,voice;
function audioBtn(){for(let a of ['audio','audioM']){$(a).innerHTML=ico(enabled?'sound':'mute')+(a==='audio'?(enabled?'Sound on':'Sound off'):'');$(a).ariaLabel=enabled?'Mute pull audio':'Enable pull audio'}}
function off(){if(!voice)return;const v=voice;voice=null;v.gain.gain.setTargetAtTime(0,audio.currentTime,.04);v.nodes.forEach(o=>o.stop(audio.currentTime+.23))}
function sound(){
 if(!enabled||voice)return;
 const gain=audio.createGain(),filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=750;gain.gain.value=.001;filter.connect(gain).connect(audio.destination);
 const nodes=[.5,1,1.005,2,3].map((h,i)=>{let a=audio.createOscillator(),g=audio.createGain();a.type=i===1?'sawtooth':'triangle';g.gain.value=[.52,.42,.28,.15,.11][i];a.connect(g).connect(filter);a.h=h;a.start();return a});
 voice={gain,nodes,filter};
}
function tone(n){if(!voice)return;const t=audio.currentTime;voice.nodes.forEach(o=>o.frequency.setTargetAtTime(n*c.cyl/120*o.h,t,.03));voice.gain.gain.setTargetAtTime(.11,t,.04);voice.filter.frequency.setTargetAtTime(280+n*.2,t,.04)}
$('audio').onclick=$('audioM').onclick=()=>{try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume();enabled=!enabled;if(!enabled)off();else if(run)sound();audioBtn()}catch(e){toast('Pull audio unavailable here.')}};audioBtn();
function lock(state){
 for(const a of document.querySelectorAll('#setupPanel input,#setupPanel select,#setupPanel button,.tabs button,#pin,#session,#csv,#cool,#newS,#mobileTune,#cursor,#compare,#modes button'))a.disabled=state;
 $('pull').classList.toggle('running',state);$('pull').innerHTML=state?ico('stop')+'Stop':ico('play')+'Run dyno'
}
function saveRun(r){
 history.unshift(r);history=history.slice(0,20);$('count').textContent=history.length;persist();comparisonOptions()
}
function tick(t){
 if(!run)return;
 if(run.start==null)run.start=t;
 let fraction=Math.min(1,(t-run.start)/1000/test.duration),last=Math.floor((test.rows.length-1)*fraction);
 if(run.i!==last&&(last===test.rows.length-1||t-run.draw>=32||!run.draw)){
  run.i=last;run.draw=t;const r=test.rows[last];rpm=r.n;
  const o=E.summary(test.rows.slice(0,last+1));renderGraph(o.rows);metrics(o);scanner();warnings(o);temps(r);tone(rpm);
 }
 if(fraction<1){run.frame=requestAnimationFrame(tick);return}
 const completed=run;run=null;lock(false);off();complete=true;states[c.id]={...test.state,ambient:c.ambient};meters[c.id]=(meters[c.id]||0)+test.wear;replay=null;
 saveRun({id:++counter,c:{...c},curve:test,initial:completed.initial,stamp:new Date().toISOString()});rpm=test.peakHpRpm;draw();toast('Pull '+counter+' saved · '+F(test.peakHp,1)+' hp')
}
$('pull').onclick=()=>{
 if(run){cancelAnimationFrame(run.frame);test=run.old;complete=run.last;run=null;lock(false);off();draw();toast('Pull discarded. Heat and wear restored.');return}
 mobile(false);const initial={...dynoState()};run={old:test,last:complete,initial};test=E.ramp(b,initial);lock(true);sound();run.frame=requestAnimationFrame(tick);
};
$('cool').onclick=()=>{states[c.id]=E.cool(b,dynoState(),30);preview();toast('30 seconds of simulated cooling')};
$('session').onclick=$('newS').onclick=()=>{states={};preview();show('dyno');toast('Temperatures reset. Run log and wear index retained.')};
function show(id){
 if(run)return;view=id;for(const v of ['math','dyno','log'])$(v).hidden=v!==id;
 document.querySelectorAll('[data-view]').forEach(el=>{el.classList.toggle('active',id===el.dataset.view);el.setAttribute('aria-pressed',el.classList.contains('active'))});
 if(view==='dyno')draw();if(view==='log')showLog();window.scrollTo(0,0)
}
document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>show(el.dataset.view));
function download(name,data,type){let a=document.createElement('a');const url=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
function csv(o){
 const keys=Object.keys(o.rows[0]),lines=o.rows.map(r=>keys.map(k=>typeof r[k]==='number'?+r[k].toFixed(7):Array.isArray(r[k])?r[k].join('|'):'').join(','));
 download('CINDER-05-01-'+(o.duration?'pull':'preview')+'.csv',[keys.join(','),...lines].join('\r\n'),'text/csv')
}
$('csv').onclick=()=>csv(test);
$('json').onclick=()=>download('CINDER-05-01-runs.json',JSON.stringify({version:'05-01.R1',history},null,1),'application/json');
$('clear').onclick=()=>ask('Clear the run log?','This removes recorded pulls from this browser. Pinned curves and current session temperatures stay available.',()=>{history=[];persist();comparisonOptions();$('count').textContent=0;showLog()});
function showLog(){
 $('json').disabled=$('clear').disabled=!history.length;
 $('history').innerHTML=history.length?'<p class="dim">Latest 20 pulls on this browser. Replay shows the recorded trace. Load restores its settings with current session heat.</p>'+history.map((r,i)=>{
 const o=r.curve;return '<article class="panel pad logitem"><div class="grow" style="min-width:210px"><h3>#'+r.id+' &nbsp;'+esc(r.c.name)+'</h3><small>'+esc(E.compressors[r.c.sys][0])+' · '+esc(E.profiles[r.c.cam][0])+' · '+esc(r.c.fuel.toUpperCase())+' · '+F(o.duration,2)+' s<br>'+new Date(r.stamp).toLocaleString()+' · Wear +'+F(o.wear,3)+'</small></div><div><div class="fig orange">'+F(o.peakHp,1)+' hp</div><small>'+F(o.peakTq,1)+' lb-ft · '+F(o.peakBoost,1)+' psi</small></div><div class="actions">'+['Replay','Load','Compare','CSV'].map(action=>'<button data-action="'+action+'" data-id="'+i+'">'+action+'</button>').join('')+'</div></article>'}).join(''):'<div class="empty panel"><h2>No pulls recorded</h2><p>Run the dyno to save a trace. Steady previews stay out of the log.</p><button data-action="dyno">Open dyno</button></div>'
}
$('history').onclick=e=>{
 const a=e.target.closest('button');if(!a)return;const k=a.dataset.action,r=history[+a.dataset.id];
 if(k==='CSV'){csv(r.curve);return}
 if(k==='Compare'){$('compare').value='L'+r.id}
 if(k==='Load'||k==='Replay'){
   c={...r.c};$('profile').value=Math.max(0,setups.findIndex(p=>p.id===c.id&&p.label===c.label));preview(true);
   if(k==='Replay'){test=r.curve;complete=true;replay=r.id;rpm=test.peakHpRpm}
 }
 show('dyno');if(k==='Replay'){$('plotStatus').textContent='Replay · pull '+r.id+' · '+F(test.duration,2)+' s';temps(test.state);toast('Recorded trace loaded. Scrub to inspect.')}
}
function inline(s){return esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g,'<a rel="noreferrer" target="_blank" href="$2">$1</a>')}
function format(md){
 let out='',opened=false,table=false,pre=false;for(let s of md.split('\n')){
  if(s.startsWith('```')){out+=pre?'</pre>':'<pre>';pre=!pre;continue}
  if(pre){out+=esc(s)+'\n';continue}
  if(s.startsWith('|')){
   if(s.includes('---'))continue;
   let tag=table?'td':'th';if(!table)out+='<div class="tablewrap"><table>';table=true;
   out+='<tr>'+s.slice(1,-1).split('|').map(cell=>'<'+tag+'>'+inline(cell.trim())+'</'+tag+'>').join('')+'</tr>';continue
  }
  if(table){out+='</table></div>';table=false}
  if(s.startsWith('## ')){if(opened)out+='</div></details>';out+='<details class="panel" '+(opened?'':'open')+'><summary>'+inline(s.slice(3))+'</summary><div class="chapter">';opened=true}
  else if(s.startsWith('### '))out+='<h3>'+inline(s.slice(4))+'</h3>';
  else if(s&&!s.startsWith('# '))out+='<p>'+inline(s)+'</p>';
 }
 if(table)out+='</table></div>';return out+(opened?'</div></details>':'')
}
$('report').innerHTML=format(reportText);$('reportSave').onclick=()=>download('CINDER-05-01-Audit.md',reportText,'text/markdown');
for(const [id,str] of [['raw',oldSource],['proposed',modelSource]])$(id).textContent=str.split('\n').map((s,i)=>String(i+1).padStart(4)+'  '+s).join('\n');
setup(0);
$('launch').remove();
if(document.fonts)document.fonts.ready.then(draw);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('setupPanel').classList.contains('open'))mobile(false)});

