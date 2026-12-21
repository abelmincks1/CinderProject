// Cinder 05 design model 2.0. Units at the UI boundary: rpm, crank hp, lb-ft, °C, kPa and psi.
// Product keys are indexes into the fixed Build 01 snapshot. Exported builds include the original IDs.
const clone=o=>JSON.parse(JSON.stringify(o)), clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), seq=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const mix=(a,b,t)=>a+(b-a)*clamp(t,0,1);
function interp(a,x){x=clamp(x,0,a.length-1);let i=Math.floor(x);return mix(a[i],a[i+1]??a[i],x-i)}
const sp=i=>CAT[i]?.specs||{}, nameOf=i=>CAT[i]?.name||'Factory';
const slots={
 block:['Block',103,107],piston:['Pistons',84,90],rod:['Connecting rods',91,95],crank:['Crankshaft',96,102],cam:['Cam kit',108,113],head:['Cylinder heads',115,119],port:['Port & seals',120,124],
 filter:['Air inlet',46,48],intake:['Intake manifold',49,51],tb:['Throttle body',52,53],headers:['Exhaust headers',81,82],tail:['Exhaust',78,80],
 header:['Turbo manifold',14,15],turbo:['Turbo',0,13],valve:['Bypass valve',16,16],control:['Boost controller',17,17],down:['Downpipe',83,83],
 blower:['Supercharger',18,34],pulley:['Pulley or gears',35,37],scoop:['Inlet hat',38,38],cooler:['Intercooler',42,45],water:['Water injection',67,67],
 bottle:['Nitrous system',39,41],injector:['Injectors',54,58],pump:['Fuel pump',59,63],fuel:['Fuel conversion',64,66],spark:['Ignition',73,77],ecu:['Engine controller',68,72],radiator:['Radiator',140,142]
};
const keys=Object.keys(slots),bottomKeys=keys.slice(0,4),packs=[[-1,-1,-1,-1],[104,85,92,97],[107,89,93,98]],packNames=['Stock','Forged','Billet'];
const ids=[156,...seq(157,187)];
const engines=Object.fromEntries(ids.map(i=>{
 const spec=i===156?{configuration:'5.3L naturally aspirated pushrod V8',displacementLiters:5.327,hp:321,torqueLbFt:338,redlineRpm:6000}:sp(i);
 const label=i===156?'5.3 V8 · Test mule':nameOf(i),type=spec.configuration,rot=/rotor/.test(type),diesel=i===180,ev=i===175,ohv=/pushrod/.test(type);
 const cyl=rot?(i===168?2:4):+(type.match(/(?:V|I|Flat-|W)(\d+)/)?.[1]||0),red=spec.redlineRpm||15500,lit=spec.displacementLiters||0,hp=spec.hp,tq=spec.torqueLbFt;
 const mode=/supercharged/.test(type)?'blower':/turbo/.test(type)?'turbo':'na';
 const boost=mode==='na'?0:diesel?17:mode==='blower'?11:12;
 const b=i===156?96:i===169?103.25:cyl&&!rot?Math.round(Math.cbrt(lit*4e6/(Math.PI*cyl*(diesel?1.2:ohv?.92:red>9500?.62:1)))*100)/100:0;
 const stroke=rot||ev?0:[156,169].includes(i)?92:lit*4e6/(Math.PI*cyl*b*b);
 const cr=i===156?9.5:i===169?10.7:diesel?17.5:rot?9:ev?0:boost?9.6:11;
 const peakN=Math.min(red,Math.max(Math.ceil(hp*5252/tq/100)*100,Math.round(red*(diesel?.94:.91)/100)*100));
 const peakT=Math.min(peakN-100,Math.round(red*(diesel?.53:mode==='turbo'?.51:ohv?.67:.7)/100)*100);
 return [i,{i,label,type,cyl,rot,diesel,ev,ohv,red,lit,hp,tq,mode,boost,b,stroke,cr,peakN,peakT,start:diesel?800:1000}];
}));
const blocks=[[17.1],[21],[28],[41],[44],[64]];
const pistons=[[562,16.4,21.2],[555,18.4,21.8],[550,23.8,24],[536,23.8,24],[531,29.5,25.8],[563,35,25.6],[558,40,26],[595,54,27]];
const rods=[[627,17.4,23.6],[659,20.5,25.4],[650,27,28.2],[684,37,35],[490,39,33],[785,60,40]];
const cranks=[[23,640,7100,0],[23,740,7500,0],[24,995,8050,0],[25,1470,8500,0],[25.5,1090,7900,6],[20.5,1700,9200,0],[27.8,1300,8100,10],[28.5,2220,9150,0]];
const data=[blocks,pistons,rods,cranks];
const cams=[
 [200,207,.49,.49,116,54,0,[1,1,1,1,1,1]],
 [212,218,.55,.55,115,57,100,[.986,1,1.004,1.028,1.08,1.14]],
 [222,230,.6,.6,113,61,300,[.92,.976,1.006,1.066,1.18,1.25]],
 [232,244,.63,.625,112,66,500,[.83,.91,.993,1.09,1.32,1.43]],
 [224,240,.61,.61,118,63,300,[.94,.975,.995,1.041,1.14,1.24]],
 [242,254,.66,.65,110,72,800,[.75,.85,.962,1.095,1.48,1.69]],
 [254,266,.72,.70,109,78,1200,[.65,.78,.90,1.079,1.58,1.92]]
];
const heads=[[65,135,195,250,285,300,302],[66,137,198,254,289,304,307],[68,142,208,267,302,320,325],[70,148,218,278,315,335,345],[72,152,225,292,332,355,370],[74,156,232,301,345,370,390]];
function area(cam,h){let integral=0;for(let i=0;i<48;i++){let lift=cam[2]*Math.sin(Math.PI*(i+.5)/48)**2;integral+=interp([0,...h],lift*10)}return integral*cam[0]/48}
const area0=area(cams[0],heads[0]);
const newTemp=()=>({coolant:88,oil:92,charge:20,trans:74});
const healthKeys=['block','piston','rod','crank','cam','head','drive','fuel','cooling','rotor','motor'];
const fullHealth=()=>Object.fromEntries(healthKeys.map(k=>[k,100]));
const coeff={regular:[14.7,43,.745,0,.88],64:[9.8,29,.79,5,.85],65:[14.7,43,.745,7,.88],66:[6.45,20,.792,9,.84],diesel:[14.5,42.6,.83,0,1.38]};
function fresh(id=169){
 const e=engines[id];return {id,parts:Object.fromEntries(keys.map(k=>[k,-1])),swap:false,bore:0,mode:'factory',twins:false,boost:e.boost,pipe:3,gate:44,bov:50,stage:100,
  rpm:e.red,load:100,gear:3,ratio:1.5,next:1,loss:14,tune:'base',lambda:0,timing:0,protect:true,boostMap:[100,100,100,100],sparkMap:[0,0,0,0],fuelMap:[0,0,0,0],
  on:3300,off:6500,fill:100,armed:false,progress:100,
  heat:newTemp(),health:fullHealth(),serial:0,blueprint:false,rarity:0,mods:[0,0,0],drive:100,wind:0}
}
function kind(s){let e=engines[s.id];return e.ev?'ev':s.mode==='factory'?e.mode:s.mode}
function boosted(s){return ['turbo','blower'].includes(kind(s))}
const maxBore=s=>!s.swap||engines[s.id].rot||engines[s.id].ev?0:[105,106,107].includes(s.parts.block)?2:1;
const maxRev=s=>{let e=engines[s.id];return e.ev?e.red:Math.min(20500,Math.max(e.red,Math.min(sp(s.parts.ecu).maxRpm||0,e.red+(e.diesel?1200:3000))))};
const canTune=(s,lv)=>s.parts.ecu>=lv;
function exclude(s,k,i){
 if(i===-1)return '';
 const e=engines[s.id],m=kind(s),a=s.parts,b=boosted(s);
 if(e.ev)return 'electric drive';
 if(e.rot&&keys.slice(0,6).includes(k))return 'rotary';
 if(!e.rot&&k==='port')return 'rotary only';
 if(e.diesel&&['spark','fuel','bottle','tb','intake','cam'].includes(k))return 'diesel';
 if([86,88,99,101].includes(i)&&!s.swap)return 'swap only';
 if([49,52,86].includes(i)&&b)return 'NA only';
 if([50,67,88,111].includes(i)&&!b)return 'boost only';
 if(sp(i).minimumLiters>e.lit)return 'too small';
 if(sp(i).layouts&&!sp(i).layouts.some(x=>e.type.includes(x)))return 'layout';
 if(i===113&&!e.ohv)return 'pushrod only';
 if(['header','turbo','down','valve','control'].includes(k)&&m!=='turbo')return 'turbo only';
 if(['blower','pulley','scoop'].includes(k)&&m!=='blower')return 'blower only';
 if(i===37&&!(a.blower>=26&&a.blower<=29))return 'centrifugal only';
 if(i===38&&a.blower<30)return 'drag blower';
 if(k==='cooler'&&!b)return 'boost only';
 if(m==='turbo'&&k==='headers')return 'use turbo manifold';
 if(['turbo','header','blower'].includes(k)&&s.mode==='factory')return 'select new induction';
 return ''
}
function normalize(s){
 const e=engines[s.id],p=s.parts,msg=[];
 if(e.ev||e.rot){s.swap=false}
 if(e.ev)s.mode='factory';
 for(let k of keys){if(exclude(s,k,p[k])){msg.push(nameOf(p[k])+' removed');p[k]=-1}}
 if(s.mode==='turbo'){if(p.turbo<0)p.turbo=2;if(p.header<0)p.header=14}
 if(s.mode==='blower'&&p.blower<0)p.blower=20;
 if(p.turbo>=11)s.twins=true;
 if(kind(s)!=='turbo'||s.mode==='factory')s.twins=false;
 s.bore=Math.min(maxBore(s),s.bore);s.rpm=clamp(s.rpm,Math.min(3000,e.red-300),maxRev(s));
 if(!boosted(s))s.boost=0;
 // Build 02 step 1: the controller's 19 psi limit (7 psi spring + 12 psi adjustment) applies only when no tunable ECU (Tuned ECU or higher) controls boost.
 if(p.control===17&&!canTune(s,69))s.boost=Math.min(19,s.boost);
 if(p.bottle<0)s.armed=false;
 if(!canTune(s,70))s.protect=true;
 if(!canTune(s,68))s.tune='base';
 if(s.mode==='factory'&&((!canTune(s,69)&&p.control<0)||kind(s)==='blower'))s.boost=e.boost;
 if(!e.ev&&s.mode==='turbo'&&!canTune(s,69)&&p.control<0)s.boost=7;
 s.mods=s.mods.map((v,i)=>i>=[0,1,1,2,2,3][s.rarity]?0:Math.min(v,s.rarity));
 return msg
}
function preset(i){
 let s=fresh([156,169,164,170,172,168,180,175][i]),p=s.parts;
 if(i===0){s.mode='turbo';s.boost=9;s.rpm=6200;Object.assign(p,{cam:111,turbo:5,header:15,injector:55,pump:59,cooler:43,ecu:70,control:17,valve:16})}
 if(i===1){s.swap=true;s.rpm=7600;Object.assign(p,{block:105,piston:87,rod:94,crank:100,cam:113,head:118,injector:55,pump:59,ecu:71,headers:82,tail:79})}
 if(i===2){s.mode='turbo';s.twins=true;s.boost=19;Object.assign(p,{turbo:1,header:15,control:17,valve:16,injector:56,pump:60,cooler:43,ecu:72,down:83})}
 if(i===3){Object.assign(p,{pulley:35,injector:55,pump:60,cooler:44,ecu:70,radiator:141})}
 if(i===4){Object.assign(p,{bottle:40,injector:55,pump:60,ecu:71});s.armed=true;s.progress=70}
 if(i===5){Object.assign(p,{port:121,ecu:70,injector:58,pump:60})}
 normalize(s);return s
}
function count(s,k){return k==='turbo'&&s.twins&&s.parts.turbo<11?2:1}
const inv=s=>keys.filter(k=>s.parts[k]>=0).map(k=>({slot:k,id:CAT[s.parts[k]].id,name:nameOf(s.parts[k]),qty:count(s,k),total:count(s,k)*CAT[s.parts[k]].price}));
const cost=s=>inv(s).reduce((v,i)=>v+i.total,0);
function anchor(e,n){
 if(e.ev)return Math.min(e.tq,e.hp*5252/n)*clamp(1-Math.max(0,n/e.red-.86)*1.25,.5,1);
 const peak=e.peakN,t=e.peakT,target=e.hp*5252/peak;
 if(n<t)return e.tq*interp([e.mode==='turbo'?.47:.63,.72,.9,1],3*n/t);
 if(n<=peak)return Math.min(e.hp*5252/n,mix(e.tq,target,(n-t)/(peak-t)));
 return target*(peak/n)*clamp(1-.57*(n-peak)/peak-2.7*((n-peak)/peak)**2,.18,1);
}
function tolerance(s,key){
 if(!s.serial||s.blueprint)return 0;
 let x=s.serial*71+s.id*131+(s.parts[key]??-1)*53+keys.indexOf(key)*101;
 x=Math.sin(x*12.9898)*43758.5453;return 2*(x-Math.floor(x)) -1
}
function build(s){
 const e=engines[s.id],p=s.parts,m=kind(s);
 if(e.ev)return {e,m,lit:0,J:0,cr:0,dyn:0};
 const ix=k=>p[k]<0?0:p[k]-slots[k][1]+1;
 let [bc]=blocks[ix('block')],[pm,pc,ps]=pistons[ix('piston')],[rm,rc,rt]=rods[ix('rod')],[km,kt,kr,ext]=cranks[ix('crank')];
 const b=e.b+s.bore,st=e.stroke+ext, r=st/2000, rod=e.stroke*.00168;
 const lit=e.rot?e.lit:Math.PI*b*b*st*e.cyl/4e6,stockLit=e.rot?e.lit:Math.PI*e.b**2*e.stroke*e.cyl/4e6;
 const cam=cams[ix('cam')],head=heads[ix('head')],flow=area(cam,head)/area0;
 const machining=tolerance(s,'head')*.5,baseCC=1000*lit/e.cyl/(e.cr+(sp(p.piston).compressionChange||0)-1),cc=baseCC+machining;
 const cr=1+1000*lit/e.cyl/cc,ang=(180+cam[5])*Math.PI/180;
 const dyn=e.rot?cr:1+(cr-1)*(r*(1-Math.cos(ang))+rod-Math.sqrt(rod*rod-(r*Math.sin(ang))**2))/(2*r);
 const size=lit/stockLit,load=e.tq*1.355818*.04*Math.PI/stockLit;
 // Adapt provisional V8 part envelopes to each engine family so factory output always fits.
 const scale=Math.max(1,load/12),rpmScale=Math.max(1,e.red/6600);
 const massScale=clamp(stockLit/e.cyl/.7,.17,1.8),mRec=(pm*(1+.01*tolerance(s,'piston'))+rm/3)*massScale/1000;
 const J=e.rot?.025*e.cyl:km*(e.cyl/8)*massScale*.053**2+e.cyl*r*r*(rm*2*massScale/3000+mRec/2);
 const refR=e.stroke/2000,refForce=.771*massScale*refR*(Math.PI*e.red/30)**2*1.298/1000;
 const pressure=[bc*scale*(1-.04*s.bore),pc*scale,rc*scale*(1+.03*s.mods[0]),kt*Math.max(1,e.tq*1.355818/532)];
 const speed=[ps*Math.max(1,e.stroke*e.red/30000/19.5),rt*(1+.03*s.mods[0])*Math.max(1,refForce/20),kr*Math.sqrt(23/km)*rpmScale*(e.stroke||1)/(st||1),e.red+250+cam[6]];
 const fuel=coeff[e.diesel?'diesel':p.fuel<0?'regular':p.fuel];
 const factoryNeed=e.hp*.86/(e.diesel?16.2:12.7);
 const injector=p.injector<0?factoryNeed*1.23* fuel[2]/(e.diesel?.83:.745):sp(p.injector).flowCcMin*(e.rot?e.cyl*2:e.cyl)*fuel[2]*.88/60; // rotaries: two injectors per rotor (Build 02 step 1)
 const pump=p.pump<0?factoryNeed*1.27*fuel[2]/(e.diesel?.83:.745):sp(p.pump).flowLph*1000*fuel[2]*.92/3600;
 const charge=m==='blower'?sp(p.blower):sp(p.turbo),paired=p.turbo>=11?1:s.twins?2:1,airCap=(charge.supportedHp||e.hp*1.45)*.84*paired*(1+.01*s.mods[1])*(1+.01*tolerance(s,m==='blower'?'blower':'turbo'));
 const offset=[tolerance(s,'head')*.015,tolerance(s,'injector')*.01,tolerance(s,'crank')*.007];
 return {e,m,b,st,r,rod,lit,size,cr,dyn,cc,cam,head,flow,ix,pm,rm,km,mRec,J,pressure,speed,fuel,injector,pump,charge,airCap,offset,paired}
}
function boostAt(s,g,n,at,raw){
 const {m,e,charge:c}=g,p=s.parts,h=n/e.red,hot=s.heat.charge-20;
 let req=0,limit=0,shaft=0,drive=0,eff=.72,superRatio=1,gate=0,spool=0;
 if(m==='turbo'){
  const per=p.turbo>=11?c.supportedHp/2:c.supportedHp;
  const size=per?clamp(per/(e.lit/(s.twins?2:1)),45,650):120;
  const response=p.turbo===12?.6:p.turbo===4?.78:1;
  const threshold=e.red*clamp((.1+size*.0006)*response,.1,.65);
  spool=s.mode==='factory'?clamp((h-.14)/.34,0,1):clamp((n-threshold)/(e.red*(.19+size*.00038)*(1+.06*(s.pipe-3))),0,1);
  req=(p.control===17&&!canTune(s,69)?Math.min(s.boost,19):s.boost);
  if(canTune(s,70))req*=s.boostMap[s.gear-1]/100;
  let max=c.maxBoostPsi||e.boost*1.45;
  gate=s.mode==='factory'?0:clamp((raw/(s.gate**2*.28*(s.twins?2:1))-1)*3,0,5);
  limit=(Math.min(max,req)+gate)*spool;
  shaft=limit/max;
  eff=clamp(.76-.18*(shaft-.65)**2-.09*(s.mode==='factory'?anchor(e,n)*n/5252/(e.hp*1.45):raw/g.airCap)**2,.49,.76)
 }
 if(m==='blower'){
  const centrifugal=p.blower>=26&&p.blower<=29;
  superRatio=(p.pulley===35?1.16:p.pulley===36?1.12:p.pulley===37?1.18:1)*s.drive/100;
  const volume=c.displacementLiters?clamp((5/g.lit)**.36,.65,1.48):1;
  shaft=h*superRatio/1.13;
  req=(c.boostPsi||e.boost)*volume*superRatio**(centrifugal?2:1.4);
  limit=req*(centrifugal?h*h:clamp(.76+.5*h,0,1));
  eff=centrifugal?.75:p.blower>=22&&p.blower<=25?.73:.61;
  drive=(c.driveLossPct||9)/100*superRatio*clamp(.45+.6*h,.3,1.3)
 }
 let ic=sp(p.cooler),cool=ic.efficiencyPct?ic.efficiencyPct/100:(s.mode==='factory'?.71:.28);
 let psi=Math.min(limit,Math.max(0,g.airCap/Math.max(1,raw)-1)*14.696)*at;
 const outlet=293.15*((1+psi/14.696)**.286-1)/eff;
 cool*=clamp((ic.ratedHp||e.hp*1.55)*.95/Math.max(raw*(1+psi/14.696),1),.53,1);
 let iat=Math.max(20,20+hot+outlet*(1-cool)-(p.water===67?Math.min(33,outlet*.42):0));
 return {req,psi,spool,iat,outlet,shaft,drive,gate,eff}
}
function referenceBoost(e,n){let h=n/e.red;return e.boost*(e.mode==='turbo'?clamp((h-.14)/.34,0,1):clamp(.76+.5*h,0,1))}
function airPath(s,g,mass,psi,n){
 const p=s.parts,boost=1+psi/14.696;
 const caps=Math.max(175,g.e.hp*1.03), m=g.m,charge=mass/boost;
 const list=[];
 function item(key,flow,mul,weight){
  const capacity=caps*mul,ratio=flow/capacity,loss=weight*ratio*ratio;
  list.push({key,flow,capacity,ratio,loss})
 }
 item('Air filter',mass,p.filter===46?1.15:p.filter===47?1.35:p.filter===48?1.45:1,.013);
 if(m==='blower'&&p.scoop===38)list[0].loss*=.52;
 if(m==='turbo'||m==='blower'){
  item('Charge tube',charge,(s.pipe/3)**2,.014);
  item('Intercooler',mass,p.cooler<0?1.2:sp(p.cooler).ratedHp/g.e.hp,.012);
 }
 item('Throttle',charge,p.tb===52?1.5:p.tb===53?1.32:1,.02);
 item('Plenum',charge,p.intake===49?1.28:p.intake===50?1.48:p.intake===51?1.64:1,.016);
 item('Head / ports',charge,g.flow||1,.013);
 item(m==='turbo'?'Turbo header':'Headers',mass,m==='turbo'?(p.header===14?1.28:p.header===15?2:1):p.headers===81?1.26:p.headers===82?1.55:1,.019);
 if(m==='turbo')item('Downpipe',mass,p.down===83?1.78:1,.02);
 item('Exhaust',mass,p.tail===78?1.26:p.tail===79?1.7:p.tail===80?2.1:1,.018);
 return list
}
const stressNames={block:'Block',piston:'Pistons',rod:'Rods',crank:'Crankshaft',cam:'Valvetrain',head:'Head seal',drive:'Induction',cooling:'Cooling & oil',fuel:'Fuel demand',rotor:'Rotor seals',motor:'Motor & inverter'};
function weakest(st){return Object.values(st).reduce((a,b)=>a.use>b.use?a:b)}
function point(s,g,n,rem=1){
 const e=g.e,p=s.parts,m=g.m,h=n/e.red,t=s.heat,at=s.load/100;
 let stress={};function add(k,cause,use){use/=k==='fuel'?1:.75+.25*s.health[k]/100;if(!stress[k]||stress[k].use<use)stress[k]={k,cause,use,n}}
 const ref=anchor(e,n),th=clamp(1-Math.max(0,t.coolant-106)*.012-Math.max(0,t.oil-126)*.006,.55,1);
 if(e.ev){
  let tq=ref*at*th,hp=tq*n/5252;
  add('motor','Inverter load',Math.max(tq/(e.tq*1.18),t.coolant/118,h*.89));
  return {n,ref,tq,hp,whp:hp*(1-s.loss/100-clamp((t.trans-110)*.001,0,.06)),stress,max:weakest(stress),thermal:th,bar:0,psi:0,iat:t.charge,shot:0,flow:0,path:[],useBottle:0,guard:th<1?['Heat']:[],kw:hp*.7457}
 }
 const {lit,size,cam,flow,cr,ix,fuel,offset}=g;
 let high=clamp((h-.25)/.78,0,1);
 const breathe=e.rot?1+ix('port')*(.055*high-.03*(1-high)):interp(cam[7],(h*6600-1500)/1500)*(1+.245*(flow-1)*high-.005*ix('head')*(1-high))/(1+.31*Math.max(0,size-1)*high);
 const refPsi=referenceBoost(e,n),refEff=e.mode==='blower'?.61:clamp(.76-.18*(refPsi/(e.boost*1.45||1)-.65)**2-.09*(ref*n/5252/(e.hp*1.45))**2,.49,.76);
 const refIAT=20+293.15*((1+refPsi/14.696)**.286-1)/refEff*.29;
 const refDensity=(1+refPsi/14.696)*293.15/(273.15+refIAT);
 const refMass=ref*n/5252*(e.diesel?.85:.80),vol=lit*n/(e.rot?60:120);
 const raw=refMass/refDensity*size*breathe*(1+offset[0])*at;
 let z=boostAt(s,g,n,at,raw),{psi,iat}=z;
 const dens=(1+psi/14.696)*293.15/(273.15+iat);
 const air0=raw*dens;
 const path=airPath(s,g,air0,psi,n), refCharge=refMass/(1+refPsi/14.696),cap=Math.max(175,e.hp*1.03);
 const stockLoss=(.013+.019+.018+(e.mode==='turbo'?.02:0)+(e.boost?.012/1.2**2:0))*(refMass/cap)**2+(.02+.016+.013+(e.boost?.014:0))*(refCharge/cap)**2;
 const drop=path.reduce((a,x)=>a+x.loss,0);
 const pathFactor=clamp(Math.sqrt((1+stockLoss)/(1+drop)),.48,1.16);
 const mass=air0*pathFactor;
 const idx=h*3,manual=s.tune==='manual',pro=s.tune==='competition',street=s.tune==='street';
 const lambda0=fuel[4],lambda=clamp(lambda0+(manual?(s.lambda+interp(s.fuelMap,idx))*.01:street?.02:0),e.diesel?1.1:.66,e.diesel?1.8:1.15);
 const demand=mass/(fuel[0]*lambda);
 const injector=g.injector*(1+offset[1]),pump=g.pump*clamp(1-.007*Math.max(0,psi-e.boost),.5,1);
 const supply=Math.min(pump,injector),canSpray=s.armed&&p.bottle>=0&&rem>0&&n>=s.on&&n<=s.off&&at>.85;
 const ramp=canTune(s,71)?mix(s.progress/100,1,(n-s.on)/Math.max(100,s.off-s.on)):1;
 const portion=canSpray?(p.bottle===41&&n<(s.on+s.off)/2?.5:1)*ramp:0;
 const shotCmd=(sp(p.bottle).shotHp||0)*portion;
 const shotFuel=shotCmd*.81/(fuel[0]*lambda),shot=shotCmd&&supply>=demand+shotFuel?shotCmd:0;
 const useBottle=shot?portion/sp(p.bottle).secondsPerBottle:0;
 const allDemand=demand+(shot?shotFuel:0),fuelRatio=Math.min(1,supply/Math.max(.0001,allDemand));
 const changed=s.mode!=='factory'||p.cam>=0||p.port>=0||p.head>=0||p.pulley>=0||s.boost>e.boost||s.bore>0||Math.abs(size-1)>.005;
 const reserve=changed?4.8*at:0;
 const advance=e.diesel?0:manual?s.timing+interp(s.sparkMap,idx):pro?Math.min(.85,Math.max(-6,2.8-(psi-refPsi)*.32-(iat-refIAT)*.095+fuel[3])):street?-reserve*.45:-reserve;
 const knock=e.diesel?0:Math.max(0,((psi-refPsi)*.32+(cr-e.cr)*2.4+(iat-refIAT)*.095+advance+shot/120-fuel[3]-(p.spark>=0?ix('spark')*.35:0)-3)*at);
 const safety=s.protect,retard=safety?knock:0;
 const delivered=lambda/(safety?1:Math.max(.01,fuelRatio));
 const efficiency=clamp((1+.022*(cr-e.cr))*(1+.002*(advance-retard)-.001*(advance-retard)**2)*(1-1.25*(lambda-lambda0)**2)* (1-(safety?.008:.022)*knock),.48,1.11);
 const hot=safety?th:1,ign=clamp(1-Math.max(0,psi-e.boost-16-ix('spark')*2.2)*.007,.72,1);
 const refDrive=e.mode==='blower'?.09*clamp(.45+.6*h,.3,1.3):0;
 const driv=(1-z.drive)/(1-refDrive),composition=(fuel[1]/fuel[0])/(e.diesel?(42.6/14.5):(43/14.7));
 const cleanPower=ref*n/5252*(mass/refMass)*clamp(composition,.95,1.06)*(p.cam===111?1+.025*psi/14:1)*(1+offset[2]);
 let rawHp=(cleanPower*driv+shot)*efficiency*ign*fuelRatio;
 const nGuard=canTune(s,70)&&s.protect&&psi>z.req+2&&m==='turbo'?.90:1;
 let hp=rawHp*hot*nGuard, tq=hp*5252/n, whp=hp*(1-s.loss/100-clamp((t.trans-110)*.001,0,.06));
 const nm=tq*1.355818,bar=(e.rot?.02:.04)*Math.PI*nm/lit;
 const oilP=clamp((1.2+4.2*Math.min(1,h*1.8))*(1-.009*Math.max(0,t.oil-105)),.3,6);
 let speed=0,force=0;
 const spike=1+.035*knock+.14*(1-fuelRatio)*(safety?0:1);
 if(e.rot){add('rotor','Seal load',Math.max(h**2*.9,bar/(e.tq*1.355818*.02*Math.PI/e.lit*1.24))*spike/(1+.06*ix('port')))}
 else{
  let load=bar*(g.b/e.b)**2*spike;speed=g.st*n/30000;force=g.mRec*g.r*(n*Math.PI/30)**2*(1+g.r/g.rod)/1000;
  add('block','Cylinder loading',bar*spike/g.pressure[0]);add('piston','Crown load',load/g.pressure[1]);add('piston','Piston speed',speed/g.speed[0]);
  add('rod','Compression',load/g.pressure[2]);add('rod','TDC inertia',force/g.speed[1]);
  add('crank','Torque',nm/g.pressure[3]);add('crank','Rotating load',(n/g.speed[2])**2);
  add('cam','Valve control',(n/g.speed[3])**2);
  add('head','Sealing load',bar*spike/(Math.max(21,e.tq*1.355818*.04*Math.PI/e.lit*1.45)*(1+.10*ix('head'))))
 }
 if(boosted(s)){
   add('drive',m==='turbo'?'Compressor flow':'Blower flow',air0/g.airCap);
   add('drive','Shaft speed',z.shaft);
   if(p.header>=0)add('drive','Manifold load',hp/sp(p.header).strengthHp)
 }
 add('cooling','Coolant heat',t.coolant/119);add('cooling','Oil heat',t.oil/140);add('cooling','Oil pressure',(1+1.9*h)/oilP);
 add('fuel',injector<pump?'Injector delivery':'Pump delivery',allDemand/supply);
 let guard=[];
 if(fuelRatio<1)guard.push(safety?'Fuel trim':'Lean delivery');
 if(shotCmd&&!shot)guard.push('Nitrous inhibited');
 if(retard>.01)guard.push('Timing pulled');else if(knock>0)guard.push('Knock');
 if(nGuard<1)guard.push('Boost cut');
 if(hot<1)guard.push('Heat trim');
 return {n,ref,tq,hp,whp,kw:hp*.7457,stress,max:weakest(stress),thermal:hot,psi,iat,bar,flow:mass,ve:raw/(1.204*vol),cfm:raw/1.204*60/28.31685,
  path,pathFactor,demand:allDemand,injector,pump,supply,lambda,delivered,duty:allDemand/injector,advance,retard,knock,shot,shotCmd,useBottle,speed,force,oilP,guard,
  driveLoss:cleanPower*z.drive/(1-refDrive),req:z.req,spool:z.spool,shaft:z.shaft,gate:z.gate,heatRise:z.outlet,eff:z.eff}
}
const best=(a,k)=>a.reduce((m,p)=>p[k]>m[k]?p:m);
function sweep(s){
 const g=build(s),rows=[],peaks={},events={},start=g.e.start;
 let rem=s.fill/100;let ns=seq(start/100,Math.floor(s.rpm/100)).map(x=>x*100);
 if(ns.at(-1)!==s.rpm)ns.push(s.rpm);
 for(let n of ns){
  let pt=point(s,g,n,rem);
  const needed=pt.useBottle*8/ns.length;
  if(needed>rem&&needed>0){pt=point(s,g,n,0)}
  rem=Math.max(0,rem-pt.useBottle*8/ns.length);
  rows.push(pt);
  for(let k in pt.stress)if(!peaks[k]||peaks[k].use<pt.stress[k].use)peaks[k]=pt.stress[k];
  for(let flag of pt.guard)if(!events[flag])events[flag]=n
 }
 const hp=best(rows,'hp'),tq=best(rows,'tq'),worst=weakest(peaks),first=rows.find(r=>r.max.use>=1);
 const wear={};for(let k in peaks)if(k!=='fuel'){
  wear[k]=(1-.04*s.mods[2])*rows.reduce((a,r)=>a+.17*(1+25*Math.max(0,r.stress[k].use-.85)**2)*(1+Math.max(0,r.iat-45)/100+Math.max(0,s.heat.oil-105)*.02+(!s.protect?Math.max(0,(r.knock||0))*.1:0)),0)/rows.length
 }
 const avg=rows.reduce((a,r)=>a+r.hp,0)/rows.length, rad=sp(s.parts.radiator).cooling||0,heat=s.heat;
 const rate=clamp(avg/g.e.hp,.05,4),rejection=1/(1+.07*rad);
 const nextHeat={
 coolant:clamp(88+.82*(heat.coolant-88)+rate*5*rejection,88,150),
 oil:clamp(92+.87*(heat.oil-92)+rate*6*rejection,92,185),
 charge:clamp(20+.75*(heat.charge-20)+rate*(boosted(s)?8:3)*rejection,20,118),
 trans:clamp(74+.87*(heat.trans-74)+rate*s.loss*.36,74,150)};
 const shiftRpm=Math.round(s.rpm*s.next/s.ratio);
 const shift=shiftRpm>=start&&shiftRpm<=s.rpm?point(s,g,shiftRpm,rem):null;
 let restored=0,recovery=0;
 if(shift&&g.m==='turbo'){
  restored=clamp(.42+(s.parts.valve>=0?.26:0)-.002*Math.abs(s.bov-50),.15,.84);
  recovery=(1-restored)*(.35+.45*(1-shift.spool))*(s.pipe/3)**1.3
 }
 return {s,g,rows,peaks,hp,tq,worst,first,events,wear,rem,nextHeat,shift,shiftRpm,restored,recovery}
}
function finish(o){
 let s=clone(o.s);s.heat=o.nextHeat;s.fill=Math.max(0,o.rem*100);
 for(let k in o.wear)s.health[k]=Math.max(0,s.health[k]-o.wear[k]);
 return s
}
const failed=s=>Object.values(s.health).some(v=>v<=0);
function cool(s){s.heat=newTemp()}
function setPart(s,k,i){
 s.parts[k]=i;
 if(healthKeys.includes(k)&&k!=='fuel')s.health[k]=100;
 if(k==='turbo'||k==='blower')s.health.drive=100;
 if(k==='bottle')s.fill=100;
 return normalize(s)
}
function bottom(s,index){
 bottomKeys.forEach((k,j)=>{s.parts[k]=packs[index][j];s.health[k]=100});
 return normalize(s)
}
function matches(s,k){
 let [,lo,hi]=slots[k];return seq(lo,hi).filter(i=>!exclude(s,k,i))
}
function fit(o){
 let {s,g}=o;
 if(g.e.ev)return {tip:'Let the drive cool or reduce load. Combustion parts are excluded.'};
 if(failed(s))return {tip:'Repair the failed assembly first.'};
 if(o.worst.use<1&&!o.events['Nitrous inhibited'])return {tip:'No extra part is needed to finish this sweep below the limits.'};
 if(o.peaks.cooling?.use>=1)return {tip:'Cool the engine first. A radiator reduces heat on future pulls.'};
 const target=o.peaks.fuel.use>=1||o.events['Nitrous inhibited']?'fuel':o.worst.k;
 const group={fuel:['injector','pump'],block:['block'],piston:['piston'],rod:['piston','rod'],crank:['crank'],cam:['cam'],head:['head'],rotor:['port'],drive:['header','turbo','blower']}[target];
 if(!group)return {tip:'Reduce the requested load and retest.'};
 let result=null;
 function visit(j,q,spent,edits){
  if(result&&result.spent<=spent)return;
  if(j<group.length){
   let k=group[j];visit(j+1,q,spent,edits);
   if(target==='drive'&&k!=='header')return;
   for(let i of matches(q,k)){
    if(q.parts[k]===i||[86,88,99,101].includes(i)||[86,88,99,101].includes(q.parts[k]))continue;
    let t=clone(q);setPart(t,k,i);t.health=clone(q.health);if(t.bore!==s.bore)continue;
    visit(j+1,t,spent+CAT[i].price,[...edits,i])
   }return
  }
  if(!edits.length)return;
  const newO=sweep(q);
  if(newO.peaks[target]?.use<1&&!(target==='fuel'&&newO.events['Nitrous inhibited'])&&newO.hp.hp>=.99*o.hp.hp)
    result={s:q,spent,edits,target,after:newO.peaks[target].use,next:newO.worst}
 }
 visit(0,s,0,[]);
 return result||{tip:'No compatible catalog change in this group resolves the limit at similar power. Reduce the request or change the operating range.'}
}
// Follow the binding assembly until a complete fit is reached, or report the unresolved one.
function fullFit(o){
 let w=o, list=[],first=null,seen=new Set();
 for(let step=0;step<9;step++){
  const r=fit(w);
  if(!r.s||seen.has(r.target)){
    if(!first)return r;
    break
  }
  if(!first)first=r;
  seen.add(r.target);list.push(r.target);w=sweep(r.s)
  if(w.worst.use<1&&!w.events['Nitrous inhibited'])break
 }
 const edits=keys.filter(k=>w.s.parts[k]!==o.s.parts[k]).map(k=>w.s.parts[k]);
 if(!first||!edits.length)return {tip:'No matching support package found.'};
 return {s:w.s,spent:edits.reduce((n,id)=>n+CAT[id].price,0),edits,target:first.target,after:w.peaks[first.target].use,next:w.worst,groups:list}
}
