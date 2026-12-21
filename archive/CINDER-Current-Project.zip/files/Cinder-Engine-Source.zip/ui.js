const $=id=>document.getElementById(id), set=(id,v)=>$(id).textContent=v, put=(id,v)=>$(id).innerHTML=v;
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'—',pct=(x,d=0)=>fmt(x*100,d)+'%',sig=(x,d=1)=>(x>0?'+':'')+fmt(x,d),cash=x=>'$'+fmt(x);
const tone=u=>u>=1?'red':u>=.9?'gold':'green', fullName=(e)=>e.ev?'TESRA EV':e.label+(e.i===156?'':' · '+e.lit.toFixed(1)+'L');
const table=(h,rows,wide=false)=>'<div class="table '+(wide?'wide':'')+'"><table><thead><tr>'+h.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const cells=arr=>'<div class="readings">'+arr.map(([k,v])=>'<div class="card"><small>'+k+'</small><output>'+v+'</output></div>').join('')+'</div>';
const opts=(a,cur,key)=>a.map(([v,l])=>'<button data-'+key+'="'+v+'" class="'+(v===cur?'on':'')+'" aria-pressed="'+(v===cur)+'">'+l+'</button>').join('');
const block=(heading,content)=>'<div class="rule"><h3>'+heading+'</h3>'+content+'</div>';
const two=(a,b)=>'<div class="two">'+a+b+'</div>';
const choices=(a,sel)=>a.map(([k,name,locked])=>'<option value="'+k+'" '+(String(k)===String(sel)?'selected ':'')+(locked?'disabled':'')+'>'+esc(name)+'</option>').join('');
const row=(key,name,vals,value,disabled=false)=>'<label>'+name+'<select data-key="'+key+'" '+(disabled?'disabled':'')+'>'+choices(vals,value)+'</select></label>';
const check=(key,name,yes,disabled=false)=>row(key,name,[[0,'Off'],[1,'On']],+yes,disabled);
const help=s=>'<p class="mini">'+s+'</p>';
const presets=['5.3 • Single turbo','6.2 LS • High RPM','2JZ • Parallel twins','LT4 • Pulley swap','Coyote • Wet nitrous','13B • Bridge port','6BT • Turbo diesel','TESRA • Electric'];
const installModes=['factory','na','turbo','blower'],tunes=['base','street','competition','manual'],decision=['Open','Keep','Revise','Later'];
const dbKey='cinder.engine.studio.02.1',setup=preset(0);
let db={version:'Cinder.Engine.2',active:setup,history:[],pin:null,reviews:{},events:[],balance:15000,shelf:{},visit:false,pulls:0},s=setup,o,baseline,at=4300,panel='short',tab='limits',view='bench',offer=null,noticeTimer,runTimer=0;
function notify(t){set('notice',t);clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>set('notice',''),5100)}
function save(){
 db.active=s;
 try{localStorage.setItem(dbKey,JSON.stringify(db));set('storage','Saved on this device')}catch{set('storage','Session only · export to save')}
}
function validState(v){
 if(!v||!ids.includes(v.id)||!installModes.includes(v.mode)||!tunes.includes(v.tune))return false;
 let a=fresh(v.id);
 if(Object.keys(v).sort().join()!==Object.keys(a).sort().join())return false;
 for(let field of ['heat','health','parts'])if(!v[field]||Object.keys(v[field]).sort().join()!==Object.keys(a[field]).sort().join())return false;
 for(let [k,t] of Object.entries(a)){
  let z=v[k];if(typeof z!==typeof t)return false;
  if(typeof t==='number'&&(!Number.isFinite(z)||Math.abs(z)>100000))return false;
  if(Array.isArray(t)&&(!Array.isArray(z)||t.length!==z.length||z.some(x=>!Number.isFinite(x)||Math.abs(x)>150)))return false
 }
 if(!v.parts||!v.heat||!v.health||!keys.every(k=>{let x=v.parts[k];return x===-1||Number.isInteger(x)&&x>=slots[k][1]&&x<=slots[k][2]&&!exclude(v,k,x)}))return false;
 if(!healthKeys.every(k=>Number.isFinite(v.health[k])&&v.health[k]>=0&&v.health[k]<=100)||!Object.keys(newTemp()).every(k=>Number.isFinite(v.heat[k])&&v.heat[k]>=0&&v.heat[k]<=200))return false;
 if(!Number.isInteger(v.rarity)||!Number.isInteger(v.gear)||!v.mods.every(x=>Number.isInteger(x)&&x>=0&&x<=5))return false;
 let ranges={rpm:[2000,maxRev(v)],gear:[1,4],bore:[0,maxBore(v)],boost:[0,60],pipe:[2,5],gate:[30,75],load:[10,100],drive:[70,130],loss:[0,35],ratio:[.5,5],next:[.4,4],serial:[0,999],fill:[0,100],rarity:[0,5],progress:[0,100],lambda:[-15,15],timing:[-15,15],bov:[0,100]};
 return Object.entries(ranges).every(([k,[min,max]])=>v[k]>=min&&v[k]<=max)&&v.fuelMap.every(x=>Math.abs(x)<=10)&&v.sparkMap.every(x=>Math.abs(x)<=10)&&v.boostMap.every(x=>x>=20&&x<=100)&&v.rpm>=engines[v.id].start&&JSON.stringify(normalizeCheck(v))===JSON.stringify(v)
}
function normalizeCheck(v){let q=clone(v);normalize(q);return q}
function valid(d){
 return d?.version==='Cinder.Engine.2'&&validState(d.active)&&(!d.pin||validState(d.pin))&&Array.isArray(d.history)&&d.history.every(h=>validState(h.state)&&typeof h.name==='string'&&typeof h.date==='string'&&typeof h.paid==='boolean')&&typeof d.visit==='boolean'&&Number.isInteger(d.pulls)&&d.pulls>=0&&Number.isFinite(d.balance)&&d.balance>=0&&d.shelf&&typeof d.shelf==='object'&&Object.values(d.shelf).every(n=>n===1||n===2)&&d.reviews&&Object.entries(d.reviews).every(([k,v])=>/^(SIM-\d\d|05-0[1-7])$/.test(k)&&typeof v.note==='string'&&decision.includes(v.status))&&Array.isArray(d.events)&&d.events.every(x=>typeof x==='string')
}
try{let d=JSON.parse(localStorage.getItem(dbKey));if(valid(d)){db=d;s=d.active}}catch{}
function remember(q){for(let x of inv(q))db.shelf[x.id]=Math.max(db.shelf[x.id]||0,x.qty)}
function allowed(q){return !db.visit||inv(q).every(x=>(db.shelf[x.id]||0)>=x.qty)}
function describe(q){const e=engines[q.id];return fullName(e)+' · '+({ev:'Electric',na:'NA',turbo:q.twins?'Twin turbo':'Turbo',blower:'Supercharged'})[kind(q)]+' · '+fmt(q.rpm)+' RPM'}
function picture(i,size=''){return '<img alt="" '+size+' src="'+CAT[i].img+'">'}
function part(k){
 const [label,lo,hi]=slots[k], i=s.parts[k],lock=(k==='header'||k==='turbo')&&s.mode==='turbo'||k==='blower'&&s.mode==='blower';
 let z=['bottle','valve','control','scoop','water','pulley'].includes(k)?'None':k==='fuel'?'Gasoline':k==='cooler'&&s.mode!=='factory'?'Basic core':k==='ecu'?'Factory ECU':'Factory';
 let arr=[[-1,z,lock],...seq(lo,hi).map(n=>{
  let why=exclude(s,k,n);
  if(!why&&db.visit&&!(db.shelf[CAT[n].id]>=((k==='turbo'&&s.twins&&n<11)?2:1)))why='not owned';
  return [n,nameOf(n)+(why?' · '+why:''),!!why]
 })];
 return '<div class="part">'+picture(i===-1?lo:i)+'<div><div class="spread"><small>'+label+'</small><small>'+(i<0?'—':(count(s,k)>1?'2 × ':'')+cash(CAT[i].price))+'</small></div><select aria-label="'+label+'" data-part="'+k+'">'+choices(arr,i)+'</select></div></div>'
}
const parts=(...ks)=>ks.map(part).join('');
function val(k,obj=s){let [a,j]=k.split(':');return j===undefined?obj[a]:obj[a][j]}
function assign(q,k,v){let [a,j]=k.split(':');if(j===undefined)q[a]=v;else q[a][j]=v}
const r=(k,l,min,max,step=1,u='',d=0,lock=false)=>'<label class="topspace"><span class="spread">'+l+'<output data-v="'+k+'" data-dec="'+d+'" data-u="'+u+'">'+fmt(val(k),d)+u+'</output></span><input type="range" aria-label="'+l+'" data-slide="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val(k)+'" '+(lock?'disabled':'')+'></label>';
const sections=[['short','Internals'],['top','Air path'],['drive','Induction'],['fuel','Fuel & N₂O'],['tune','Tuning'],['heat','Condition'],['roll','Variation']];
const scopes=[['limits','Limits'],['data','Telemetry'],['flow','Air path'],['shift','Shift'],['geometry','Geometry']];
function heading(){
 let e=engines[s.id];$('engineArt').src=CAT[e.i===156?169:e.i].img;
 set('kicker',view==='bench'?'Build 02   /   '+(db.visit?'Dyno session':'Calibration lab'):'Cinder   /   Engine simulation');
 set('title',view==='bench'?fullName(e)+'  ·  '+({na:'NA',turbo:s.twins?'Twins':'Turbo',blower:'Blower',ev:'EV'})[kind(s)]:view==='log'?'Build log':'Math & review');
 set('lead',view==='bench'?e.type+' · '+(s.swap?'Swapped':'Original')+' · '+fmt(e.hp)+' hp stock reference':view==='log'?'Every saved pull includes its exact starting state.':'Thirteen simulation models and seven branch decisions.');
 set('enter',db.visit?'Leave dyno':'Enter dyno · $250');
 set('pin',db.pin?'Replace pin':'Pin baseline');
 $('enter').disabled=!!runTimer; $('pin').disabled=!!runTimer;$('logit').disabled=!!runTimer;
}
function controls(){
 let e=engines[s.id],m=kind(s),p=s.parts;
 heading();put('scenario',choices([[-1,'Choose a test…'],...presets.map((x,i)=>[i,x])],-1));
 put('profile',choices(ids.map(i=>[i,fullName(engines[i])]),s.id));
 $('install').value=+s.swap;
 for(let k of ['scenario','profile','install','reset'])$(k).disabled=db.visit||!!runTimer;
 if(e.rot||e.ev)$('install').disabled=true;
 let max=maxRev(s);
 put('quick',r('rpm','Sweep to',Math.min(3000,e.red-300),max,100,' rpm')+
  (m==='turbo'?r('boost','Boost target',0,Math.ceil(p.control===17?19:Math.max(30,sp(p.turbo).maxBoostPsi||0)),1,' psi',0,!canTune(s,69)&&p.control<0)+(!canTune(s,69)&&p.control<0?help('Tuned ECU or controller required for boost adjustment.'):''):m==='blower'?r('drive','Drive ratio trim',70,130,1,'%'):'')+r('load',e.ev?'Motor demand':'Throttle',10,100,5,'%'));
 set('access',db.visit?'Shelf only':'Free preview');
 if(e.ev&&!['heat','tune'].includes(panel))panel='tune';
 if(e.rot&&panel==='short')panel='top';
 put('sections',opts(sections.filter(([id])=>e.ev?['heat','tune'].includes(id):!e.rot||id!=='short'),panel,'section'));
 let v='';
 if(panel==='short'){
  v='<h3>Bottom end</h3><div class="opts">'+opts(packNames.map((n,i)=>[i,n]),packs.findIndex(a=>a.every((n,i)=>p[bottomKeys[i]]===n)),'pack')+'</div>'+
  help(s.swap?'Stroke follows the crank. Compression follows fitted pistons.':'Original geometry locked. Swap unlocks bore, stroker cranks and compression pistons.')+
  parts('block','piston','rod','crank')+(s.swap?r('bore','Overbore',0,maxBore(s),.5,' mm',1):'')+
  block('Top end',parts('cam','head')+help('Each cam kit includes springs and lifters. Pins, bearings and gaskets stay with the parent assembly.'))
 }
 if(panel==='top'){
  v='<h3>Breathing</h3>'+(e.rot?part('port'):e.diesel?part('head'):parts('cam','head'))+part('filter')+(e.diesel?'':parts('intake','tb'))+
  (m==='turbo'?(s.mode==='turbo'?part('header'):'')+part('down'):part('headers'))+part('tail')+help('Airflow depends on demand. Check Air path in the scanner to see which restriction matters at the selected RPM.')
 }
 if(panel==='drive'){
  v=row('mode','Induction layout',[['factory','Original · '+({na:'NA',turbo:'turbo',blower:'supercharged'})[e.mode]],['na','Naturally aspirated'],['turbo','Turbo conversion'],['blower','Supercharger conversion']],s.mode);
  if(m==='turbo'){
   if(s.mode==='turbo')v+=part('header')+row('twins','Manifold outlets',[[0,'Single'],[1,'Parallel twins']],+s.twins,p.turbo>=11)+part('turbo')+help(p.turbo>=11?'Twin kit includes both units. Select an individual turbo to switch back to single.':s.twins?'Two matched units. Each counts in the shelf and price.':'One compressor on a single outlet.');
   v+=parts('down','valve','control')+r('gate','Wastegate size',32,66,2,' mm',0,s.mode==='factory')+r('bov','BOV preload',0,100,5,'%',0,p.valve<0)+help('A controller caps the request at 19 psi in this test. Remove it to use the supported ECU strategy. BOV effects are visible on the Shift tab.')
  }
  if(m==='blower')v+=(s.mode==='blower'?part('blower'):'')+part('pulley')+(p.blower>=30?part('scoop'):'')+help('The pulley and drive trim change speed, boost, heat and shaft losses.');
  if(boosted(s))v+=block('Charge system',parts('cooler','water')+r('pipe','Charge tube',2,5,.5,' in',1));
  v+=help('Conversions include a matched flange, wastegate, lines and mounts. A blank optional slot retains compatible standard equipment. Incompatible upgrades return to the preview shelf.')
 }
 if(panel==='fuel'){
  v='<h3>Supply</h3>'+parts('injector','pump')+(e.diesel?help('Diesel fuel and compression ignition are fixed.'):parts('fuel','spark')+
    block('Nitrous',part('bottle')+(p.bottle>=0?check('armed','System',s.armed)+r('on','Activate',1500,9000,100,' rpm')+r('off','Cut off',2000,12000,100,' rpm')+r('progress','Starting shot',10,100,5,'%',0,!canTune(s,71))+help('Requires more than 85% throttle, bottle supply and adequate fuel. A Full Standalone or Race ECU unlocks progressive delivery. Stage two begins halfway through the window.'):'    ')))
 }
 if(panel==='tune'){
  v=e.ev?help('This drive follows a torque plateau and then a constant-power band. Use load and driveline loss to test it.'):part('ecu')+
  '<div class="opts">'+opts(tunes.map((t,i)=>[t,['Base','Street','Competition','Manual'][i]]),s.tune,'tune')+'</div>'+
  help('Base is free. Street costs $500 and Competition costs $1,500 in test funds. A reflash unlocks the editor. No ECU awards flat horsepower.');
  if(s.tune==='manual'){
   v+=r('lambda','Target λ trim',-15,15,1,' × .01')+(!e.diesel?r('timing','Timing correction',-12,12,1,'°'):'')+
   '<details class="rule"><summary>RPM tables</summary>'+help('Corrections interpolate across the factory speed range. Values above redline use the last cell.')+
   seq(0,3).map(j=>block(fmt(e.red*j/3)+' RPM',r('fuelMap:'+j,'Fuel λ',-10,10,1,' × .01')+(!e.diesel?r('sparkMap:'+j,'Spark',-10,10,1,'°'):''))).join('')+'</details>'
  }
  if(!e.ev)v+=check('protect','Knock, fuel & heat protection',s.protect,!canTune(s,70))+help('Plug-In Standalone or higher unlocks protection controls. Mechanical overloads stay visible with either setting.');
  if(m==='turbo'&&canTune(s,70))v+=block('Boost by gear',r('gear','Active gear',1,4)+seq(0,3).map(j=>r('boostMap:'+j,'Gear '+(j+1),20,100,5,'%')).join(''));
  v+=block('Power at the wheels',r('loss','Driveline loss',0,35,1,'%')+r('ratio','Current ratio',.5,5,.05,':1',2)+r('next','Next ratio',.4,4,.05,':1',2))
 }
 if(panel==='heat'){
  v=(e.ev?'':part('radiator'))+r('heat:coolant',e.ev?'Inverter cooling':'Coolant',88,150,1,' °C')+r('heat:oil','Oil',92,185,1,' °C')+(!e.ev?r('heat:charge','Heat-soaked inlet',20,118,1,' °C'):'')+r('heat:trans','Transmission',74,150,1,' °C');
  v+=block('Assembly condition',Object.keys(sweep(s).peaks).filter(k=>k!=='fuel').map(k=>r('health:'+k,stressNames[k],0,100,1,'%',1)).join('')+
  help('Test wear without spending dyno credits. A failure blocks the next pull. Repair preserves the roll.')+'<button id="wear">Simulate 10 pulls</button>')
 }
 if(panel==='roll'){
  v=r('serial','Manufacturing sample',0,999)+check('blueprint','Correct tolerances',s.blueprint)+help('Sample 0 uses nominal parts. Blueprinting corrects a sample without rerolling it.')+
    block('Test a drop',row('rarity','Maximum eligible tier',[[0,'No roll'],[1,'Common · I'],[2,'Uncommon · II'],[3,'Rare · III'],[4,'Epic · IV'],[5,'Legendary · V']],s.rarity)+
    [0,1,2].slice(0,[0,1,1,2,2,3][s.rarity]).map(j=>row('mods:'+j,['Overbuilt · rods','High Flow · compressor','Enduring · wear resistance'][j],seq(0,s.rarity).map(t=>[t,t?'Tier '+t+' · '+(j===2?'−':'+')+[3,1,4][j]*t+'%':'Empty']),s.mods[j],(j===0&&e.rot)||(j===1&&!boosted(s)))).join('')+
    help('The drop preview applies to the matching assembly. Rarity opens slots and tiers only. Disabled modifiers have no effect.'))
 }
 if(panel==='roll')v+=block('Measured variation','<div id="varValues"></div>');
 put('edit',v);
}
const channel={
 power:['Crank hp','lb-ft',x=>x.hp,x=>x.tq],
 air:['Request · psi','Actual · psi',x=>x.req,x=>x.psi],
 fuel:['Requested · g/s','Available · g/s',x=>x.demand,x=>x.supply],
 stress:['Highest load %','Fuel demand %',x=>x.max.use*100,x=>(x.stress.fuel?.use||0)*100],
 spark:['Timing trim °','Retard °',x=>x.advance,x=>x.retard]
};
const nearest=(a,n)=>a.reduce((x,y)=>Math.abs(x.n-n)<Math.abs(y.n-n)?x:y);
function graph(){
 let key=$('chart').value||'power',c=channel[key],f=c[2],g=c[3],pin=baseline,p=nearest(o.rows,at);
 const lo=Math.min(o.rows[0].n,pin?.rows[0].n??Infinity),hi=Math.max(s.rpm,pin?.s.rpm||0);
 const yvals=o.rows.flatMap(x=>[f(x),g(x)]).concat(pin?pin.rows.map(f):[]);
 const step=Math.max(1,Math.ceil((Math.max(1,...yvals)-Math.min(0,...yvals))/4/5)*5);
 const low=Math.floor(Math.min(0,...yvals)/step)*step,high=step*Math.ceil(Math.max(1,...yvals)/step),left=56,wide=623;
 const X=n=>left+wide*(n-lo)/(hi-lo),Y=v=>207-187*(v-low)/(high-low);
 const line=(x1,y1,x2,y2,color)=>'<path d="M'+x1+','+y1+'L'+x2+','+y2+'" stroke="'+color+'" stroke-width="1.2"/>';
 const label=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="#a9b7c1" font-family="monospace" font-size="16">'+t+'</text>';
 const curve=(list,map,col,attr='')=>'<path d="'+list.map((pt,i)=>(i?'L':'M')+X(pt.n).toFixed(2)+','+Y(map(pt)).toFixed(2)).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="3.5" stroke-linejoin="round" '+attr+'/>';
 let svg='';
 for(let y=low;y<=high;y+=step)svg+=line(left,Y(y),left+wide,Y(y),'#30363b')+label(left-7,Y(y)+5,y,'end');
 const tick=hi-lo>9000?3000:hi-lo>6000?1500:hi-lo>3200?1000:500;
 for(let n=Math.ceil(lo/tick)*tick;n<=hi;n+=tick)svg+=line(X(n),20,X(n),207,'#242b31')+label(X(n),234,n/1000+'k');
 for(let i=0;i<o.rows.length;i++)if(o.rows[i].max.use>=1){
   let x0=X(Math.max(lo,o.rows[i].n-50)),x1=X(Math.min(hi,o.rows[i].n+50));
   svg+='<rect x="'+x0+'" width="'+(x1-x0+.3)+'" y="20" height="187" fill="#ff6a581c"/>'
 }
 if(key==='stress'&&high>=100)svg+=line(left,Y(100),left+wide,Y(100),'#ee8469');
 const series=runTimer?o.rows.filter(r=>r.n<=p.n):o.rows;
 svg+=curve(series,g,'#68dfc2')+curve(series,f,'#ff8c51');
 if(pin)svg+=curve(pin.rows,f,'#f3efe5','stroke-dasharray="6 8" stroke-width-adjust="2"');
 svg+=line(X(p.n),8,X(p.n),211,'#ced9e5');
 for(let [fn,col] of [[g,'#68dfc2'],[f,'#ff8c51']])svg+='<circle cx="'+X(p.n)+'" cy="'+Y(fn(p))+'" r="5.4" stroke="#121719" fill="'+col+'"/>';
 put('plot',svg);$('plot').dataset.lo=lo;$('plot').dataset.hi=hi;
 set('orangeKey',c[0]);set('mintKey',c[1]);$('pinnedKey').hidden=!pin;
 set('cursorVal',fmt(p.n)+' rpm');$('cursor').value=p.n;
 put('scanline','<span class="orange">'+fmt(f(p),1)+' '+c[0]+'</span><span class="green">'+fmt(g(p),1)+' '+c[1]+'</span><span>'+fmt(p.whp)+' whp</span>');
 $('plot').setAttribute('aria-label',c[0]+' and '+c[1]+' by engine speed. '+fmt(p.n)+' rpm, '+fmt(f(p),1)+' and '+fmt(g(p),1)+'. Shading marks overloaded samples.');
 if(!runTimer||tab==='data'||tab==='flow')inspect(p);
}
function inspect(x){
 let g=o.g,e=g.e;
 put('scope',opts(scopes.filter(([k])=>!e.ev||!['geometry','flow'].includes(k)),tab,'tab'));
 let out='';
 set('scanMode',tab==='limits'?'Full sweep':fmt(x.n)+' RPM');
 if(tab==='limits'){
  out=table(['Assembly','Limit mode','RPM','Load','Health'],Object.values(o.peaks).sort((a,b)=>b.use-a.use).map(q=>[stressNames[q.k],q.cause,'<button data-rpm="'+q.n+'">'+fmt(q.n)+'</button>','<b class="'+tone(q.use)+'">'+pct(q.use,1)+'</b>',q.k==='fuel'?'—':fmt(s.health[q.k],1)+'%']));
  out+=help('Shading marks points at or above 100% load. Tap a speed to see telemetry. Structural overload remains visible even when ECU protection is active.');
  let entries=Object.entries(o.events);if(entries.length)out+=block('First intervention',table(['Event','RPM'],entries.map(([k,n])=>[k,fmt(n)])));
  if(!e.rot&&!e.ev){
    let res=bottomKeys.map(k=>o.peaks[k]).sort((a,b)=>b.use-a.use)[0];
    out+=block('Bottom-end comparison',table(['Set','Cost','Peak hp','Weakest','Load'],packs.map((a,i)=>{
      let q=clone(s);bottom(q,i);q.mods[0]=0;let t=sweep(q),top=weakest(Object.fromEntries(bottomKeys.map(k=>[k,t.peaks[k]])));
      return [packNames[i]+'<em>'+fmt(t.g.lit,2)+' L</em>',cash(a.reduce((v,j)=>v+(CAT[j]?.price||0),0)),fmt(t.hp.hp,1),stressNames[top.k],'<b class="'+tone(top.use)+'">'+pct(top.use,1)+'</b>']
    })) +help('Fresh standard-stroke sets with matched compression, no rod roll and the same supporting parts. Overbore is clamped to fit. Current bottom end peaks at '+pct(res.use,1)+' on '+stressNames[res.k]+'.'))
  }
 }else if(tab==='data'){
  let list=[['Crank power',fmt(x.hp,1)+' hp'],['Wheel power',fmt(x.whp,1)+' hp'],['Torque',fmt(x.tq,1)+' lb-ft'],['Output',fmt(x.kw,1)+' kW']];
  if(!e.ev)list.push(['BMEP index',fmt(x.bar,2)+' bar'],['Charge air',fmt(x.iat,1)+' °C'],['Air mass',fmt(x.flow,1)+' g/s'],['Target boost',fmt(x.req,1)+' psi'],['Actual boost',fmt(x.psi,2)+' psi'],['Shaft load',pct(x.shaft)],['Spool',pct(x.spool)],['Blower draw',fmt(x.driveLoss,1)+' hp'],['N₂O output',fmt(x.shot,1)+' hp'],['λ requested',fmt(x.lambda,3)],['λ delivered',fmt(x.delivered,3)],['Fuel demand',fmt(x.demand,1)+' g/s'],['Injector cap',fmt(x.injector,1)+' g/s'],['Pump cap',fmt(x.pump,1)+' g/s'],['Injector use',pct(x.duty,1)],['Timing trim',fmt(x.advance,1)+'°'],['Retard',fmt(x.retard,1)+'°'],['Oil pressure',fmt(x.oilP,1)+' bar']);
  out=cells(list)+help(x.guard.join(' · ')||'No ECU intervention at this point.')+table(['Assembly','Governing mode','Load'],Object.values(x.stress).map(z=>[stressNames[z.k],z.cause,'<b class="'+tone(z.use)+'">'+pct(z.use,1)+'</b>']))
 }else if(tab==='flow'){
  out=cells([['Volume demand',fmt(x.cfm)+' CFM'],['Cylinder fill',pct(x.ve,1)],['Air mass',fmt(x.flow,1)+' g/s'],['Boost',fmt(x.psi,1)+' psi'],['Path factor',fmt(x.pathFactor,3)],['Charge air',fmt(x.iat,1)+' °C']])+
  table(['Section','Flow*','Ref.*','Loss index'],x.path.map(r=>[r.key,fmt(r.flow),fmt(r.capacity),fmt(r.loss,4)]))+
  help('*Equivalent g/s at reference density. The loss index is a relative restriction term. Compare rows at the same RPM. Boosted charge sections use density-adjusted volume. The head index uses the full valve lift curve.');
  if(boosted(s))out+=cells([['Air ceiling',fmt(g.airCap,1)+' g/s'],['Compressor η',pct(x.eff)],['Temp rise',fmt(x.heatRise,1)+' °C']])
 }else if(tab==='shift'){
  let a=o.shift;out=cells([['Shift point',fmt(s.rpm)+' rpm'],['Recovery',fmt(o.shiftRpm)+' rpm'],['Below peak TQ',fmt(Math.max(0,o.tq.n-o.shiftRpm))+' rpm']]);
  out+=a?table(['Value','Before shift','After shift'],[['Ratio',fmt(s.ratio,2),fmt(s.next,2)],['Crank hp',fmt(o.rows.at(-1).hp,1),fmt(a.hp,1)],['Crank lb-ft',fmt(o.rows.at(-1).tq,1),fmt(a.tq,1)],['At gearbox exit · lb-ft',fmt(o.rows.at(-1).tq*s.ratio),fmt(a.tq*s.next)]])+
    (g.m==='turbo'?help('Throttle-lift model · '+pct(o.restored)+' pressure retained, about '+fmt(o.recovery*1000)+' ms to recover. BOV preload and tube volume act here, away from peak power.'):''):help('Set a taller next gear within the engine range.');
  out+=help('Use Tuning to edit ratios. The after-shift estimate uses steady demand and the remaining bottle. No tire or road forces are included.')
 }else{
  out=e.rot?cells([['Displacement',fmt(e.lit,1)+' L'],['Rotors',e.cyl],['Port package',nameOf(s.parts.port)]])+help('The rotor model uses an intake event per eccentric shaft revolution and a separate seal load.') :
   cells([['Displacement',fmt(g.lit,3)+' L'],['Bore',fmt(g.b,2)+' mm'],['Stroke',fmt(g.st,2)+' mm'],['Static CR',fmt(g.cr,2)+':1'],['Effective CR',fmt(g.dyn,2)+':1'],['Clearance',fmt(g.cc,2)+' cc'],['Piston speed',fmt(x.speed,2)+' m/s'],['Rod tension',fmt(x.force,2)+' kN'],['Recip. mass',fmt(g.mRec*1000,1)+' g'],['Inertia',fmt(g.J,4)+' kg·m²'],['Spin energy',fmt(.5*g.J*(x.n*Math.PI/30)**2/1000,1)+' kJ'],['Cam threshold',fmt(g.speed[3])+' rpm']])+
   table(['Cam & head','Value'],[['Duration at .050 in',g.cam[0]+' / '+g.cam[1]+'°'],['Lift · in',g.cam[2]+' / '+g.cam[3]],['Lobe separation',g.cam[4]+'°'],['Flow at .100 to .700 in',g.head.join(' · ')+' CFM'],['Valve flow index',fmt(g.flow,3)]]);
  out+=help('Generated geometry and stress envelopes are provisional. The catalog specifies displacement, peak power, torque and redline, not measured curves or individual dimensions.')
 }
 put('detail',out)
}
function diff(){
 let b=baseline;
 if(!b){put('diff','<h2>Compare two builds</h2>'+help('Pin this baseline, change a part and inspect the dashed line. Use Build log to compare saved pulls.')+'<button data-action="pin">Pin this setup</button>');return}
 const qs=[b.s,s],a=qs.map(describe);
 const details=(v,k)=>nameOf(v.parts[k])+(count(v,k)>1?' ×2':'');
 let lines=[['Peak crank hp',fmt(b.hp.hp,1),fmt(o.hp.hp,1)],['Torque · lb-ft',fmt(b.tq.tq,1),fmt(o.tq.tq,1)],['Peak load',pct(b.worst.use,1),pct(o.worst.use,1)],['Parts subtotal',cash(cost(b.s)),cash(cost(s))]];
 let ds=[['Engine',a[0],a[1]],['Modifiers',rollName(b.s),rollName(s)],...keys.map(k=>[slots[k][0],...qs.map(q=>details(q,k))]),...Object.keys(s).filter(k=>!['id','parts'].includes(k)).map(k=>[k,...qs.map(q=>typeof q[k]==='object'?JSON.stringify(q[k],(nm,v)=>typeof v==='number'?+v.toFixed(2):v):String(q[k]))])].filter(([,a,b])=>a!==b);
 put('diff','<div class="spread"><h2>Change vs. pin</h2><button id="clear" class="short">Clear pin</button></div><p class="eq">'+sig(o.hp.hp-b.hp.hp)+' hp · '+sig(o.tq.tq-b.tq.tq)+' lb-ft</p>'+help('Pinned · '+a[0])+'<div class="file">'+table(['Measure','Pinned','Current'],lines)+
 '<details class="rule"><summary>'+ds.length+' changed settings and parts</summary>'+table(['Item','Pinned','Current'],ds.map(row=>row.map(esc)))+'</details></div>')
}
function recalc(){
 o=sweep(s);baseline=db.pin?sweep(db.pin):null;offer=null;
 let e=o.g.e,top=o.worst;
 const card=(l,n,u,sub,c='')=>'<div class="card"><small>'+l+'</small><span class="metric '+c+'">'+n+'<i> '+u+'</i></span><div class="mini">'+sub+'</div></div>';
 put('metrics',card(e.ev?'Shaft':'Crank',fmt(o.hp.hp),'hp',fmt(o.hp.n)+' rpm','orange')+card('Torque',fmt(o.tq.tq),'lb-ft',fmt(o.tq.n)+' rpm','green')+card('Wheels',fmt(o.hp.whp),'hp',fmt((1-o.hp.whp/o.hp.hp)*100,1)+'% loss')+card('Peak load',pct(top.use),'',stressNames[top.k],tone(top.use)));
 set('price',inv(s).length+' selected upgrades · '+cash(cost(s)));
 set('buySummary',e.ev?'DUAL MOTOR':s.tune.toUpperCase()+' MAP');set('credit',cash(db.balance)+' test funds');
 set('session',db.visit?'This visit · '+db.pulls+' pulls · unlimited runs · shelf parts only. Leave to shop.':'Free preview. Selected parts join your test shelf. Enter to run a timed sweep with heat and wear.');
 set('profileText',e.ev?'Dual motor':fmt(o.g.lit,3)+' L · '+fmt(o.g.cr,2)+':1 · '+fmt(e.red)+' rpm stock');
 set('stateLabel',failed(s)?'Failure · repair required':(s.armed?'Nitrous armed':'Static air · 20 °C'));
 set('runTitle',db.visit?'Next pull preview':'Predicted sweep');
 $('cursor').min=e.start;$('cursor').max=s.rpm;$('cursor').step=s.rpm%100?50:100;
 $('refill').hidden=s.parts.bottle<0;$('run').disabled=failed(s);set('run',db.visit?'Run pull':'Enter & run');
 if(e.ev){if(!['power','stress'].includes($('chart').value))$('chart').value='power';if(!['limits','data','shift'].includes(tab))tab='limits'}
 for(let opt of $('chart').options)opt.disabled=e.ev&&!['power','stress'].includes(opt.value);
 at=clamp(at,e.start,s.rpm);graph();
 const tips={fuel:'The ECU sees demand above delivery. Compare pump and injector capacity in Telemetry.',block:'Lower cylinder load or raise block capacity.',piston:'Compare crown load against piston speed at this RPM.',rod:'Check rod inertia and pressure separately. Lowering RPM reduces inertia.',crank:'Check both torque and rotational loading before changing crankshafts.',cam:'Reduce sweep RPM or fit a cam kit with more valve control.',head:'Check head sealing and cylinder pressure.',drive:'Check compressor size, manifold rating or pulley speed.',cooling:'Cool down, then review heat after another pass.',rotor:'Check port and seal capacity.',motor:'Cool the inverter or reduce demand.'};
 put('message','<b class="'+tone(top.use)+'">'+(failed(s)?'Failed · repair required':o.first?'First limit at '+fmt(o.first.n)+' rpm':'All assemblies below limit')+'</b><p>Highest load · '+stressNames[top.k]+' at '+pct(top.use,1)+' ('+top.cause.toLowerCase()+') at '+fmt(top.n)+' rpm. '+(top.use>=1?tips[top.k]:'')+'</p>'+(Object.keys(o.events).length?help('ECU · '+Object.keys(o.events).join(' / ')):''));
 put('temp',cellsArray([['Coolant',s.heat.coolant],['Oil',s.heat.oil],['Inlet',s.heat.charge],['Transmission',s.heat.trans],['Bottle',s.parts.bottle>=0?s.fill:null],['Pulls logged',db.history.filter(x=>x.paid).length]]));
 if(panel==='roll'&&!e.ev){
   const delta=(k,m)=>sig(tolerance(s,k)*(s.blueprint?0:m),2);
   put('varValues',table(['Term','Delta'],[
    ['Chamber',delta('head',.5)+' cc'],['Airflow',delta('head',1.5)+'%'],['Injector delivery',delta('injector',1)+'%'],
    ...(!e.rot?[['Piston package',delta('piston',1)+'%']]:[]),['Drive efficiency',delta('crank',.7)+'%'],
    ...(boosted(s)?[['Compressor',delta(o.g.m==='turbo'?'turbo':'blower',1)+'%']]:[])
   ]))
 }
 set('recommend','');$('fitBtn').hidden=true;diff();save()
}
function cellsArray(list){return list.map(([k,v],i)=>'<div class="card"><small>'+k+'</small><output>'+(v==null?'—':fmt(v,i===5?0:1)+(i<4?' °C':i===4?'%':''))+'</output></div>').join('')}
function show(v){
 view=v;
 for(let k of ['bench','log','guide'])$(k).hidden=v!==k;
 document.querySelectorAll('[data-view]').forEach(el=>{el.className=el.dataset.view===v?'on':'';el.setAttribute('aria-pressed',el.dataset.view===v)});
 if(v==='log')historyPage();if(v==='guide')guide();
 heading();window.scrollTo(0,0)
}
function refresh(){
 if(!db.visit)remember(s);
 controls();recalc()
}
function change(q,keep=false){
 let notes=normalize(q);
 if(!allowed(q)){notify('This needs a part outside your test shelf. Leave the dyno to add it.');refresh();return}
 s=q;if(notes.length)notify(notes.join(' · '));
 if(keep){recalc();return}
 refresh()
}
function snapshot(s,paid,name){
 let p=sweep(s);return {name:name||'Run '+(db.history.length+1)+' · '+p.g.e.label,date:new Date().toLocaleString(),paid,state:clone(s),parts:inv(s),results:{hp:p.hp.hp,torque:p.tq.tq,whp:p.hp.whp,limiting:p.worst,first:p.first?.n??null,wear:p.wear,remaining:p.rem}}
}
function logSetup(paid=false,name=''){
 db.history.unshift(snapshot(s,paid,name));if(paid)db.pulls++;
 if(view==='log')historyPage();save();
 if(!paid)notify('Setup saved to Build log.')
}
function rollName(q){return ['No roll','Common','Uncommon','Rare','Epic','Legendary'][q.rarity]+' · '+['Overbuilt','High Flow','Enduring'].map((x,i)=>q.mods[i]?x+' '+['','I','II','III','IV','V'][q.mods[i]]+' '+(i===2?'−':'+')+q.mods[i]*[3,1,4][i]+'%':'').filter(Boolean).join(' · ')}
function historyPage(){
 put('history',db.history.length?db.history.map((h,i)=>{
 let t=sweep(h.state),q=t.s;
 return '<div class="file rule"><div class="spread"><div class="fill"><small>'+(h.paid?'DYNO':'SETUP')+' · '+esc(h.date)+'</small><h3>'+esc(h.name)+'</h3><p class="mini">'+describe(q)+'</p></div><button data-baseline="'+i+'">Pin</button><button data-restore="'+i+'" '+(db.visit?'disabled':'')+'>Load</button></div><span class="orange">'+fmt(t.hp.hp,1)+' hp</span> · '+fmt(t.hp.whp,1)+' whp · '+fmt(t.tq.tq,1)+' lb-ft · '+pct(t.worst.use,1)+' '+stressNames[t.worst.k]+'<details><summary>Installed parts &amp; conditions</summary>'+help(rollName(q))+
 table(['Slot','Fitted','Value'],inv(q).map(r=>[slots[r.slot][0],r.name+(r.qty===2?' ×2':''),cash(r.total)]))+help('Unlisted slots used their original equipment or no optional item. Heat at start · '+Object.entries(q.heat).map(([k,v])=>k+' '+fmt(v,1)+' °C').join(' / '))+table(['Assembly','Starting condition','Projected wear'],Object.keys(t.wear).map(k=>[stressNames[k],fmt(q.health[k],2)+'%',fmt(t.wear[k],3)+' pts']))+'</details></div>'
 }).join(''):'<p class="rule">Save a setup or finish a dyno pull to create the first entry.</p>')
}
function enter(){
 if(db.balance<250){notify('Test credit depleted. Reset funds in Math & review.');return false}
 remember(s);db.balance-=250;db.visit=true;db.pulls=0;refresh();show('bench');return true
}
function doRun(){
 if(failed(s)||runTimer)return;
 if(!db.visit&&!enter())return;
 const t=Date.now(),before=o;
 $('editor').inert=true;$('basecard').inert=true;$('cursor').disabled=true;
 document.querySelectorAll('button').forEach(b=>{if(!b.disabled){b.disabled=true;b.dataset.busy='1'}});
 set('runTitle','Pull in progress');
 runTimer=setInterval(()=>{
  const progress=clamp((Date.now()-t)/8000,0,1);
  at=before.g.e.start+progress*(s.rpm-before.g.e.start);graph();set('run','Pull '+Math.round(progress*100)+'%');
  if(progress>=1){
   clearInterval(runTimer);runTimer=0;
   document.querySelectorAll('[data-busy]').forEach(b=>{b.disabled=false;delete b.dataset.busy});
   $('editor').inert=$('basecard').inert=$('cursor').disabled=false;
   logSetup(true);db.pin=clone(s);s=finish(before);refresh();
   notify('Logged '+fmt(before.hp.hp,1)+' hp. Dashed curve = last pull. Solid = next pull with heat and wear.')
  }
 },80)
}
function findFit(){
 offer=fullFit(o);
 if(offer.tip){set('recommend',offer.tip);return}
 let q=offer.s,more=offer.next.use>=1?' Next limit · '+stressNames[offer.next.k]+'.':' No other overload detected at this sample spacing.';
 set('recommend',offer.edits.map(nameOf).join(' + ')+' · '+cash(offer.spent)+' · '+stressNames[offer.target]+' falls to '+pct(offer.after,1)+'.'+more+(allowed(q)?'':' Leave the session to add missing parts.'));
 $('fitBtn').hidden=!allowed(q)
}
function pinned(q){db.pin=clone(q);recalc();heading();notify('Pinned '+describe(q))}
function pickValue(k,v){
 let q=clone(s);
 if(k==='mode'){
  q.mode=v;q.twins=false;q.parts.turbo=q.parts.blower=q.parts.header=-1;
  q.boost=v==='turbo'?9:v==='factory'?engines[q.id].boost:0;
  if(db.visit&&v==='turbo'){
    for(let z of ['header','turbo'])q.parts[z]=matches(q,z).find(i=>db.shelf[CAT[i].id])??-1
  }
  if(db.visit&&v==='blower')q.parts.blower=matches(q,'blower').find(i=>db.shelf[CAT[i].id])??-1
 }else{
  let old=val(k,q);assign(q,k,typeof old==='boolean'?!!+v:+v)
 }
 if(q.parts.control===17)q.boost=Math.min(q.boost,19);
 change(q)
}
document.addEventListener('input',e=>{
 if(runTimer)return;
 let el=e.target,k=el.dataset.slide;
 if(k){
  let q=clone(s);assign(q,k,+el.value);
  let label=document.querySelector('[data-v="'+k+'"]');if(label)label.textContent=fmt(+el.value,+label.dataset.dec)+label.dataset.u;
  change(q,true)
 }
 if(el.id==='cursor'){at=+el.value;graph()}
 if(el.dataset.note){let id=el.dataset.note;(db.reviews[id]??={status:'Open',note:''}).note=el.value;save()}
});
document.addEventListener('change',e=>{
 if(runTimer)return;
 let el=e.target,d=el.dataset,v=el.value;
 if(d.part){
  let q=clone(s);const name=d.part;
  q.parts[name]=+v;
  if(name==='control'&&+v===17)q.boost=Math.min(q.boost,19);
  if(name==='bottle'&&!db.visit)q.fill=100;
  if(name==='ecu'&&+v<70)q.tune='base';
  change(q);
 }
 if(d.key)pickValue(d.key,v);
 if(el.id==='scenario'&&!db.visit&&+v>=0){panel='short';tab='limits';change(preset(+v))}
 if(el.id==='profile'&&!db.visit){panel='short';tab='limits';change(fresh(+v))}
 if(el.id==='install'&&!db.visit)pickValue('swap',v);
 if(el.id==='chart')graph();
 if(d.vote){
  let x=db.reviews[d.vote]??={status:'Open',note:''};db.events.unshift(new Date().toLocaleString()+' · '+d.vote+' · '+x.status+' → '+v);x.status=v;
  events();save()
 }
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||runTimer||b.disabled)return;
 const d=b.dataset,id=d.action||b.id;
 if(d.view)show(d.view);
 if(d.section){panel=d.section;controls();if(panel==='roll')recalc()}
 if(d.tab){tab=d.tab;graph()}
 if(d.rpm){at=+d.rpm;tab='data';graph()}
 if(d.pack!=null){let q=clone(s);bottom(q,+d.pack);q.health=clone(s.health);change(q)}
 if(d.tune){
  let t=d.tune,price=({street:500,competition:1500})[t]||0;
  if(s.tune===t)return;
  if(t!=='base'&&!canTune(s,68)){notify('Fit a reflash or higher to unlock this calibration.');return}
  if(price>0){
    if(db.balance<price){notify('Insufficient test funds.');return}
    if(!confirm('Spend '+cash(price)+' in simulated funds on this calibration?'))return;
    db.balance-=price
  }
  s.tune=t;refresh()
 }
 if(d.baseline!=null)pinned(db.history[+d.baseline].state);
 if(d.restore!=null&&!db.visit){panel='short';tab='limits';change(clone(db.history[+d.restore].state));show('bench')}
 switch(id){
  case 'reset':if(!db.visit){panel='short';tab='limits';change(fresh(s.id))}break;
  case 'partsJump':$('editor').scrollIntoView({behavior:'smooth'});break;
  case 'back':$('dyno').scrollIntoView({behavior:'smooth'});break;
  case 'clear':db.pin=null;recalc();heading();break;
  case 'pin':pinned(s);break;
  case 'logit':logSetup();break;
  case 'named':logSetup(false,$('tag').value.trim());$('tag').value='';break;
  case 'enter':
   if(db.visit){
    if(!confirm('End this visit? Re-entry costs $250 in simulated funds.'))return;
    db.visit=false;refresh();if(view==='log')historyPage()
   }else enter();break;
  case 'run':doRun();break;
  case 'hint':findFit();break;
  case 'fitBtn':if(offer?.s&&allowed(offer.s)){db.pin=clone(s);let q=clone(offer.s);if(db.visit)q.health=clone(s.health);change(q)}break;
  case 'repair':s.health=fullHealth();refresh();notify('Repaired. Rarity and modifiers retained.');break;
  case 'refill':s.fill=100;refresh();notify('Bottle full.');break;
  case 'cool':cool(s);refresh();notify('Returned to test temperatures.');break;
  case 'wear':{let j=0;for(;j<10&&!failed(s);j++)s=finish(sweep(s));refresh();notify(j+' accelerated wear cycles applied. No credits spent.');break}
  case 'sandbox':db.balance=15000;recalc();notify('Playtest funds restored.');break;
  case 'save':save();download('Cinder-Engine-Review.json',JSON.stringify({...db,build:snapshot(s,false,'Current')},null,2),'application/json');break;
  case 'import':$('upload').click();break;
  case 'csv':exportCSV();break
 }
});
$('plot').onclick=e=>{
 if(runTimer)return;let el=$('plot'),bounds=el.getBoundingClientRect();
 at=+el.dataset.lo+clamp(((e.clientX-bounds.left)*700/bounds.width-56)/623,0,1)*(el.dataset.hi-el.dataset.lo);graph()
};
function download(name,raw,type){
 let u=URL.createObjectURL(new Blob([raw],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)
}
function exportCSV(){
 const vals=['n','hp','whp','tq','kw','bar','psi','iat','flow','cfm','lambda','delivered','demand','injector','pump','advance','retard','knock','speed','force','shot','oilP','driveLoss'];
 let rows=[['rpm','crank_hp','wheel_hp','lb_ft','kW','bmep_bar','boost_psi','iat_c','air_g_s','cfm','lambda_target','lambda_actual','fuel_req_g_s','injector_cap_g_s','pump_cap_g_s','timing_trim_deg','retard_deg','knock_index','piston_m_s','rod_kN','nitrous_hp','oil_bar','drive_hp',...healthKeys.map(k=>k+'_pct'),'events']];
 for(let x of o.rows)rows.push([...vals.map(k=>x[k]),...healthKeys.map(k=>x.stress[k]?100*x.stress[k].use:null),x.guard.join(' / ')]);
 download('Cinder-Engine-Sweep.csv',rows.map(a=>a.map(v=>typeof v==='number'?+v.toFixed(5):v).join(',')).join('\r\n'),'text/csv')
}
// Read the original Bottom-End review format as a separate translated test. Never overwrite the source.
function legacy(v){
 let t=fresh(v.family===1?169:156);
 if(!Array.isArray(v.parts)||v.parts.length!==10||!Array.isArray(v.condition)||v.condition.length!==4)throw Error();
 ['block','piston','rod','crank','cam','head','turbo','cooler','injector','pump'].forEach((k,i)=>t.parts[k]=v.parts[i]);
 bottomKeys.forEach((k,i)=>t.health[k]=v.condition[i]);
 Object.assign(t,{swap:v.swap,bore:v.bore,rpm:v.limit,boost:v.boost,mode:t.parts.turbo>=0?'turbo':'factory',rarity:v.roll||0,mods:[v.roll||0,0,0]});
 t.heat.charge+=v.heat;t.parts.ecu=72;if(t.mode==='turbo')t.parts.header=15;
 normalize(t);if(!validState(t))throw Error();return t
}
$('upload').onchange=async e=>{
 let file=e.target.files[0];if(!file)return;
 try{
  if(db.visit){notify('End this visit to load an external setup.');return}
  const v=JSON.parse(await file.text());
  if(v?.version===1&&v.active?.parts?.length===10){const q=legacy(v.active);change(q);show('bench');notify('Older active setup translated with a Race ECU and matching turbo manifold if required. Recalculated with the new model.');return}
  if(!valid(v))throw Error();
  if(!confirm('Replace the current studio state, notes and history? Export first if you want a backup.'))return;
  db=v;s=db.active;panel='short';tab='limits';refresh();show('bench');notify('Review restored.')
 }catch{notify('Unrecognized or incomplete Cinder review. No import made.')}finally{e.target.value=''}
}
