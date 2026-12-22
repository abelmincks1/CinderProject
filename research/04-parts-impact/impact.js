/* CINDER parts impact bench. Research only. Wraps the unchanged shared engine with strength, torque,
   wastegate and heat limits, Protected and Override modes, and a "held back" calculation.
   Every constant here is a trial value. */
const ImpactLab=(()=>{
'use strict';
const node=typeof module!=='undefined',CB=node?require('./combos.js'):ComboLab,HD=node?require('../06-boost/headers.js'):HeaderLab;
const PARTS_OF={control:'ecu',injector:'injectors',pump:'fuel_pump',piston:'pistons',rod:'connecting_rods',block:'block_upgrade',crank:'crankshaft',
 cam:'camshaft',rotor:'apex_seals',housing:'rotary_housing',shaft:'rotary_shaft',clutch:'clutch',gearbox:'transmission',diff:'differential',axle:'axles_driveshaft',gate:'wastegate'};
const LABEL={control:'ECU control',injector:'Injectors',pump:'Fuel pump',piston:'Pistons',rod:'Rods',block:'Block',crank:'Crank',cam:'Valvetrain',
 rotor:'Apex seals',housing:'Rotor housings',shaft:'Eccentric shaft',clutch:'Clutch',gearbox:'Gearbox',diff:'Differential',axle:'Axles',gate:'Wastegate'};
const LIFTS=Object.keys(PARTS_OF),STRENGTH=['piston','rod','block','crank','cam','rotor','housing','shaft'],DRIVE=['clutch','gearbox','diff','axle'];
const SPEED=new Set(['Piston speed','TDC inertia','Rotating load','Valve control']);
// Strength relative to the shared engine's own rating, for stock and upgraded parts alike.
const SPREAD={
 pistons:{piston:1,rod:1.08,block:1.25,crank:1.35},
 rods:{rod:1,piston:1.2,block:1.35,crank:1.45},
 block:{block:1,piston:1.2,rod:1.25,crank:1.35},
 crank:{crank:1,piston:1.25,rod:1.3,block:1.4}
};
const EXACT={'2JZ-GTE':{piston:1,rod:1.08,block:1.25,crank:1.35},LT1:{piston:1,rod:1.08,block:1.3,crank:1.45},EJ257:{piston:1,rod:1.1,block:1.2,crank:1.35}};
// First match wins. Only 2JZ, N54, LT1 and EJ257 were checked against published reports; the rest are design guesses.
const WEAK=[[/^(4G63|RB2|S55|1JZ|S20)/,'crank'],[/^(5\.0 HO|302|B16|B18|F20C|SBC|S14|VQ35|C30A|M10|K24)/,'block'],
 [/^(N54|B58|S58|SR20|VR38|VR30|EA888|DAZA|K20C|FA24|LS|Coyote|Godzilla|S5|S6|4B11|EcoBoost|4A-GE|2\.7T|Barra|J35)/,'rods']];
const weakOf=(code,cr,mode)=>(WEAK.find(([r])=>r.test(code))||[0,mode==='na'&&cr<10.5?'rods':'pistons'])[1];
// Factory driveline torque, as a multiple of the car's own 1.6 x stock torque allowance.
const DRIVE_SPREAD={clutch:1,axle:1.2,gearbox:1.4,diff:1.6};
const WEAR_K=20,PULLS=5,WINDOW=1.4,KIT_GATE=.5; // a kit's own wastegate controls half its rated power
const cap=(x,l,h)=>Math.max(l,Math.min(h,x));
// Headroom sets (trial). They let the engine survive or feed more power, so their value shows once you turn it up.
const slot=(...subs)=>['',subs,null,1];
const SETS={
 fuel:{name:'Fuel system',slots:[slot('injectors'),slot('fuel_pump'),slot('ecu')],effect:'fuel',size:.12,text:'fuel flow'},
 bottom:{name:'Bottom end',slots:[slot('pistons'),slot('connecting_rods'),slot('crankshaft'),slot('block_upgrade')],effect:'strength',size:.15,text:'engine strength'},
 rotary:{name:'Rotary bottom end',slots:[slot('apex_seals'),slot('rotary_housing'),slot('rotary_shaft')],effect:'strength',size:.15,text:'engine strength'},
 driveline:{name:'Driveline',slots:[slot('clutch'),slot('transmission'),slot('differential'),slot('axles_driveshaft')],effect:'torque',size:.15,text:'torque capacity',also:'closer gears',extra:.12},
 cooling:{name:'Cooling',slots:[slot('intercooler'),slot('radiator')],effect:'cooling',size:.15,text:'heat capacity',also:'denser air',extra:.02}
};
// extra: a finished driveline narrows the rev drop between gears; finished cooling makes every pull breathe denser air, with as much extra strength margin because the charge is cooler.
const TIER_SHARE=[.6,.6,.7,.8,.9,1];
// Rotary limits (trial). Three separate parts carry the load, each rated in hp for a two-rotor at 6800 rpm, by part tier.
const ROTARY={
 ref:6800,
 stock:{rotor:340,housing:430,shaft:540}, // fitted ratings come from the shared catalog
 speed:[1,1.05,1.15,1.20,1.25,1.35],  // seal speed margin by seal tier. Bench trial, no source: tier 3 is set midway between its neighbours (was 1.15, tied with tier 2)
 knock:.08,                           // extra seal load per degree of knock. Piston engines use .035
 long:{rotor:1,housing:.75,shaft:.6}, // how each limit grows with rotor count: seals share fully, a longer stack and shaft do not
 side:.7                              // Renesis: side exhaust ports, more side seals and higher compression make it the weakest rotary under boost
};
// Bench-only parts. The game catalog does not have them yet.
const like=(D,from,o)=>({...D.parts.find(p=>p.id===from),art_sprite:null,note:'',rating:{},perks:[],bench:true,...o});
const EXTRA=D=>[
 ...[['turbo_manifold_cast',"High-Flow Turbo Manifold",1,480,300],['turbo_manifold_equal','Equal-Length Turbo Manifold',3,1260,850]].map(([id,name,tier,price,hp])=>like(D,'turbo_tubular_equal_length_manifold',{id,name,tier,price,stats:{spool_shift_pct:-tier/2,durability_hp_limit:hp,heat:tier}}))
];
const SPOOL=1.5; // percent earlier spool per turbo header tier, scaled by how clean the layout's pulses are
function make(D0,Fit,Engine){
 const D={...D0,parts:[...D0.parts,...EXTRA(D0)]};
 const E=Engine.make(D,Fit),byId=Object.fromEntries(D.parts.map(p=>[p.id,p])),ENG=Object.fromEntries(D.engines.map(e=>[e.id,e])),CAR=Object.fromEntries(D.cars.map(c=>[c.id,c]));
 const id=x=>byId[x]?x:(D.parts.find(p=>p.name===x||(p.aliases&&p.aliases.includes(x)))||(()=>{throw Error('Unknown part '+x)})()).id;
 const SWAP_PLATFORM={eng_kaze_i4_1_8l_na:'B18',eng_kaze_i4_2_4l_na:'K24',eng_kaze_i4_2_0l_t_mk2:'SR20',eng_kaze_i4_2_0l_t_mk3:'4G63',eng_kaze_flat_4_2_5l_t:'EJ25',eng_kaze_i6_2_5l_t:'1JZ',eng_kaze_i6_2_6l_tt:'RB26',eng_kaze_i6_3_0l_tt:'2JZ',eng_kaze_i6_3_0l_t:'B58',eng_kaze_v6_3_5l_na:'J35',eng_kaze_v6_3_8l_tt:'VR38',eng_kaze_rotary_r2_1_3l_st:'13B',eng_thunder_v8_6_2l_na:'LS',eng_thunder_v8_6_2l_sc:'LT4',eng_thunder_v8_6_2l_sc_mk2:'HEMI',eng_thunder_v8_5_0l_na:'Coyote',eng_thunder_v8_5_2l_na:'Voodoo',eng_alpen_i6_3_0l_tt:'N54',eng_1uz:'1UZ',eng_barra:'Barra',eng_godzilla:'Godzilla',eng_f20c:'F20C',eng_6bt:'6BT',eng_busa:'Busa',eng_sbc:'SBC',eng_f1_v10:'F1 V10',eng_cgt_v10:'CGT V10',eng_26b:'26B',eng_w16:'W16',eng_l539:'L539'};
 const code=c=>c.engine?(SWAP_PLATFORM[c.engine]||ENG[c.engine].game_name):CAR[c.car].engine_code;
 const spreads={};
 const spread=c=>spreads[c.car+c.engine]??=EXACT[code(c)]||SPREAD[weakOf(code(c),E.profile(c.car,c.engine).cr,E.profile(c.car,c.engine).mode)];
 // Only headroom sets allow factory equivalents. A slot counts as filled by a fitted part, or by a factory part no catalog part improves on.
 // Factory parts must not carry a set alone: at least two parts have to be fitted, three for a combo.
 const factory=new Map(),INDUCTION=['single_turbo','multi_turbo','supercharger_kit'];
 const okFor=([,subs,test,min],p)=>subs.includes(p.subcategory)&&p.tier>=min&&(!test||test.test(p.name));
 function goodAsStock(c,sl){
  const subs=sl[1],key=[c.car,c.engine,...c.parts.filter(p=>INDUCTION.includes(byId[p].subcategory)||byId[p].sets_trans),subs,sl[2],sl[3]].join('|');
  if(!factory.has(key)){const bare={...c,parts:c.parts.filter(q=>!subs.includes(byId[q].subcategory))};factory.set(key,!D.parts.some(p=>okFor(sl,p)&&fits(bare,p.id)))}
  return factory.get(key);
 }
 function status(c,s,least){
  const fitted=s.slots.map(sl=>c.parts.map(p=>byId[p]).find(p=>okFor(sl,p))),parts=fitted.filter(Boolean);
  const open=s.slots.filter((sl,i)=>!fitted[i]&&(s.on||!goodAsStock(c,sl)));
  return {...s,parts,open,have:parts.length,need:parts.length+open.length,done:!open.length&&parts.length>=least,possible:parts.length+open.length>=least};
 }
 function setsOf(c){
  const out={};
  for(const [k,s] of Object.entries(SETS)){
   const x=status(c,s,2);if(!x.have||!x.possible)continue;
   const tier=Math.min(...x.parts.map(p=>p.tier));const share=x.done?TIER_SHARE[tier]:0;out[k]={...x,key:k,tier,buff:s.size*share,bonus:(s.extra||0)*share};
  }
  return out;
 }
 // What feeds the engine: a kit, nitrous, the factory turbo or blower, or nothing.
 function induction(c){
  const has=s=>c.parts.some(p=>byId[p].subcategory===s);
  if(has('single_turbo')||has('multi_turbo'))return 'turbo';if(has('supercharger_kit'))return 'blower';if(has('nitrous_system'))return 'nitrous';
  const m=E.profile(c.car,c.engine).mode;return m==='na'?'na':m==='turbo'?'factory':'blower';
 }
 const combosOf=c=>CB.find(code(c),induction(c)).map(s=>status(c,s,3)).filter(s=>s.possible).map(s=>({...s,combo:true,tier:2,buff:s.done?s.size:0}));
 // Only the best finished combo counts. It is a matched package: a little more air with the fuel and strength to use it.
 function buffs(c){
  const out={airflow:1,fuel:1,strength:1,torque:1,cooling:1,shot:1};let gears=0;
  if(c.sets!==false)for(const s of Object.values(setsOf(c))){out[s.effect]+=s.buff;if(s.key==='cooling')for(const k of ['airflow','fuel','strength'])out[k]+=s.bonus;if(s.key==='driveline')gears=s.bonus}
  if(c.combos!==false){const f=1+Math.max(0,...combosOf(c).map(s=>s.buff));for(const k in out)out[k]*=f}
  out.gears=gears;return out;
 }
 const comboGain=c=>GAIN(solve(c),solve({...c,combos:false}));
 // Cheapest parts that finish a set or combo: keep its tier if that costs no power, else step down a tier.
 function complete(c,s){
  const parts=[];let cur=c;const avoid=s.combo&&(s.on==='na')?/Boost|Nitrous|Stroker|Truck/:/\bNA\b|Domed|Stroker/;
  for(const sl of s.open){
   const list=D.parts.filter(p=>okFor(sl,p)&&!avoid.test(p.name)&&fits(cur,p.id)).sort((a,b)=>a.price-b.price);
   const base=solve(cur).score,up=list.filter(p=>p.tier>=s.tier),keeps=p=>solve(swap(cur,[p.id])).score>=.995*base,p=up.find(keeps)||list.filter(p=>p.tier<s.tier).sort((a,b)=>b.tier-a.tier).find(keeps)||up[0]||list.at(-1);if(!p)return null;
   parts.push(p);cur=swap(cur,[p.id]);
  }
  return {parts,config:cur,price:parts.reduce((a,p)=>a+p.price,0),...GAIN(solve(cur),solve(c)),buff:s.combo?s.size:setsOf(cur)[s.key]?.buff||0};
 }
 // The next setting up: more boost on a turbo, a smaller pulley on a blower, a bigger shot on nitrous.
 function turnUp(c){
  const on=induction(c),now=solve(c),tries=[];
  if(on==='turbo'&&c.boost!=null){const max=now.g.turbo.stats.boost_psi_max;for(const d of [3,6,10,15,22])tries.push({config:{...c,boost:Math.min(max,c.boost+d)},label:`Set boost to ${Math.min(max,c.boost+d)} psi`,price:0})}
  else if(on==='blower'||on==='nitrous'){
   const sub=on==='blower'?'blower_pulley':'nitrous_system',cur=now.g.one(sub),v=p=>on==='blower'?p.stats.drive_mult:p.stats.hp_add;
   for(const p of D.parts.filter(p=>p.subcategory===sub&&!p.stats.dry&&!/Stage/.test(p.name)&&(!cur||v(p)>v(cur))&&fits(c,p.id)))tries.push({config:swap(c,[p.id]),label:`Fit ${p.name}`,price:p.price,part:p});
  }
  let best=null;for(const t of tries){const g=GAIN(solve(t.config),now);if(!best||g.gain>best.gain+.003*now.score)best={...t,...g}}
  return best&&best.gain>Math.max(2,.005*now.score)?best:null;
 }
 // What a headroom set is worth: finish it, turn the engine up, and compare with turning up without it.
 function headroom(c,s){
  const n=complete(c,s);if(!n)return null;
  const up=turnUp(n.config),plain=turnUp(c),total=n.gain+(up?.gain||0);
  return {...n,up,total,totalHp:n.hp+(up?.hp||0),totalAvg:n.avg+(up?.avg||0),hot:s.key==='cooling'?[c,n.config].map(q=>heat(q).pulls.at(-1)):null,plain:plain?.gain||0,plainHp:plain?.hp||0,extra:total-(plain?.gain||0),config:up?up.config:n.config};
 }
 function prepare(c,lift){
  const g=E.build(c.car,c.parts,c.engine||null,{boost:c.boost??null,map:'competition',nitrous_on:c.parts.some(p=>byId[p].subcategory==='nitrous_system')});
  if(g.e.ev)throw RangeError('Electric cars have no combustion limits');
  g.buffs=buffs(c);
  // Headers: the layout decides how much each tier helps, and how much sooner the turbo spools.
  const hl=HD.SPEC[HD.layoutOf(g.e.layout||(c.engine?ENG[c.engine].layout:CAR[c.car].engine_layout),code(c))],stockMan=E.build(c.car,[],c.engine||null).cap.manifold;
  g.cap.manifold=stockMan+(g.cap.manifold-stockMan)*hl.flow;
  const mi=g.parts.findIndex(p=>p.subcategory==='turbo_manifold');if(mi>=0){const p=g.parts[mi];g.parts[mi]={...p,stats:{...p.stats,spool_shift_pct:-SPOOL*p.tier*hl.pulse}}}
  g.size*=g.buffs.airflow;g.airCap*=g.buffs.airflow;g.ratedFlow*=g.buffs.airflow;g.injector*=g.buffs.fuel;g.pump*=g.buffs.fuel;
  if(g.buffs.shot>1){
   const i=g.parts.findIndex(p=>p.subcategory==='nitrous_system'),n=g.parts[i];
   if(n)g.parts[i]={...n,stats:{...n.stats,hp_add:n.stats.hp_add*g.buffs.shot},...(n.stage_hp?{stage_hp:n.stage_hp.map(v=>v*g.buffs.shot)}:{})};
  }
  if(lift.has('control')){g.tune.map='competition';if(g.m==='turbo'&&c.boost!=null)g.tune.boost=c.boost}
  if(lift.has('injector'))g.injector=1e9;
  if(lift.has('pump'))g.pump=1e9;
  return g;
 }
 // Load ratings scale by engine. Speed ratings do not.
 const useOf=(c,k,s,b=buffs(c))=>s.use/(SPEED.has(s.cause)?1:(spread(c)[k]||1)*b.strength);
 // A rotary has no pistons or rods. Seals carry chamber pressure and speed, housings carry twist, the shaft carries flex.
 function rotary(c,g,r){
  const fitted=k=>g.parts.find(p=>p.subcategory===PARTS_OF[k]);
  const rating=k=>fitted(k)?.stats.durability_hp_limit??ROTARY.stock[k];
  const rotors=g.e.lit/.654,knock=1+ROTARY.knock*(r.knock||0),side=/Renesis/.test(code(c))?ROTARY.side:1;
  const load=k=>r.tq/(rating(k)*5252/ROTARY.ref*(rotors/2)**ROTARY.long[k]);
  const press={use:load('rotor')*knock/side/g.buffs.strength,cause:'Chamber pressure'},speed={use:.9*(r.n/g.e.red)**2/ROTARY.speed[fitted('rotor')?.tier??0],cause:'Seal speed'};
  return {rotor:press.use>=speed.use?press:speed,housing:{use:load('housing')/side/g.buffs.strength,cause:'Housing twist'},shaft:{use:load('shaft')/g.buffs.strength,cause:'Shaft flex'}};
 }
 const loads=(c,g,r)=>{if(g.e.rot)return rotary(c,g,r);const out={};for(const k of STRENGTH)if(r.stress[k])out[k]={use:useOf(c,k,r.stress[k],g.buffs),cause:r.stress[k].cause};return out};
 function worst(c,g,rows,lift){
  let top={use:0,k:null,n:0};
  for(const r of rows){const l=loads(c,g,r);for(const k in l)if(!lift.has(k)&&l[k].use>top.use)top={use:l[k].use,k,n:r.n,cause:l[k].cause}}
  return top;
 }
 // Torque each driveline part can hold.
 function driveline(c,g){const out={};
  for(const k of DRIVE)out[k]=Math.max(g.e.stockTqCap*DRIVE_SPREAD[k],...g.parts.filter(p=>p.subcategory===PARTS_OF[k]).map(p=>p.stats.torque_capacity_lbft||0));
  // Automatics and dual-clutch gearboxes carry their own clutches.
  if((g.one('transmission')?.sets_trans||CAR[c.car].trans_type)!=='manual')out.clutch=Math.max(out.clutch,...g.parts.filter(p=>p.subcategory==='transmission').map(p=>p.stats.torque_capacity_lbft||0));
  for(const k of DRIVE)out[k]*=g.buffs.torque;
  return out;
 }
 // Same driveline boundary for a steady dyno sample and a live race step.
 // Ratings are engine-side equivalents. Wheel power assumes a coupled clutch.
 function delivery(row,hold,efficiency){
  const tq=Math.min(row.tq,hold),hp=tq*row.n/5252;
  return {tq,hp,wheelHp:hp*efficiency};
 }
 // Usable power: average over the best rev window one gear change wide.
 function usable(rows,window=WINDOW){
  let best=0;
  for(let i=0;i<rows.length;i++){const lo=rows[i].n/window;let s=0,n=0;for(let j=i;j>=0&&rows[j].n>=lo;j--){s+=rows[j].hp;n++}if(rows[0].n<=lo)best=Math.max(best,s/n)}
  return best;
 }
 const memo=new Map();
 function solve(c,lift=new Set(),mode=c.mode||'protected'){
  const key=[c.car,c.engine,c.boost,c.nos,c.sets,c.combos,mode,[...c.parts].sort(),[...lift].sort()].join('|');
  if(!memo.has(key)){if(memo.size>400)memo.clear();memo.set(key,solveNew(c,lift,mode))}
  return memo.get(key);
 }
 function solveNew(c,lift,mode){
  const g=prepare(c,lift),turbo=g.m==='turbo',ask=turbo?g.tune.boost:null,nit=g.tune.nitrous_on;
  const gateHp=g.turbo&&!lift.has('gate')?Math.max(g.supported*KIT_GATE,g.wg?.stats.gate_flow_hp||0):Infinity;
  const sweep=x=>{if(turbo)g.tune.boost=x.boost;g.tune.nitrous_rpm=x.nos;return E.sweep(g,{rpm:x.rpm,load:x.load})};
  const run=x=>{
   const o=sweep(x);let w=worst(c,g,o.rows,lift),creep=0,effectiveBoost=o.peakBoost;
   // A small wastegate lets boost climb past target, so the limit is judged at the overshoot.
   if(o.peakHp>gateHp&&turbo){creep=cap((o.peakHp/gateHp-1)*8,0,10);const over=sweep({...x,boost:x.boost+creep});w=worst(c,g,over.rows,lift);effectiveBoost=over.peakBoost}
   // creepPsi: overshoot past the target. effectiveBoost: peak boost with that overshoot, which is what loads and wear
   // are judged at. Same in both modes. Power, rows and peakBoost stay at the target, so overshoot never adds hp.
   return {...x,o,w,creep,creepPsi:creep,effectiveBoost,gateHp};
  };
  const done=(x,action)=>{
   const lim=driveline(c,g);let k=null,hold=Infinity;
   for(const d of DRIVE)if(!lift.has(d)&&(mode==='protected'||d==='clutch')&&lim[d]<hold){hold=lim[d];k=d}
   const efficiency={RWD:.87,FWD:.90,AWD:.82}[CAR[c.car].drivetrain.split('-')[0]];
   const tq0=x.o.peakTq,rows=x.o.rows.map(r=>({...r,...delivery(r,hold,efficiency),crankHp:r.hp,crankTq:r.tq,...(r.tq>hold?{free:r.hp}:{})}));
   // A binary search may have finished on a rejected setting. Keep the
   // accepted one with the build for subsequent transient samples.
   if(turbo)g.tune.boost=x.boost;
   g.tune.nitrous_rpm=x.nos;
   const top=q=>rows.reduce((a,r)=>Math.max(a,r[q]),0),hp=top('hp'),avg=usable(rows,WINDOW-g.buffs.gears);
   return {...x,action,ask,g,rows,hp,hold,efficiency,wheelHp:top('wheelHp'),crankHp:x.o.peakHp,tq:top('tq'),avg,score:(hp+avg)/2,engineTq:tq0,slip:tq0>hold+.5?{k,hold,over:tq0/hold}:null,drive:lim};
  };
  const x0={boost:ask,rpm:g.red,load:100,nos:c.nos||3000};
  const full=run(x0);
  if(mode==='override'||full.w.use<=1)return done(full,full.w.use>1?'override':'none');
  // Largest value in [lo,hi] that keeps every part within its limit. `make` builds a setting from that value.
  const seek=(make,lo,hi,tol)=>{let best=run(make(lo)),limit=full.w;while(Math.abs(hi-lo)>tol){const z=(lo+hi)/2,t=run(make(z));if(t.w.use<=1){lo=z;best=t}else{hi=z;limit=t.w}}return{...best,limit}};
  // 1. Revs: highest speed the parts survive with no combustion load.
  const speedOk=n=>worst(c,g,[E.point(g,n,{load:0})],lift).use<=1;
  let x={...x0};
  if(!speedOk(g.red)){let lo=g.e.start,hi=g.red;while(hi-lo>5){const z=(lo+hi)/2;if(speedOk(z))lo=z;else hi=z}x.rpm=Math.floor(lo)}
  let r=run(x);if(r.w.use<=1)return done({...r,limit:full.w},'revs');
  // 2. Nitrous: start it later, or not at all.
  if(nit){
   const off={...x,nos:x.rpm+1};r=run(off);
   if(r.w.use<=1){const s=seek(v=>({...x,nos:v}),x.rpm+1,x.nos,25);return done({...s,shotOff:s.nos>x.rpm},'nitrous')}
   x=off;
  }
  // 3. Boost: down to the wastegate spring.
  if(turbo){
   const floor=Math.min(ask,g.kitted?7:g.e.boost);r=run({...x,boost:floor});
   if(r.w.use<=1)return done(seek(v=>({...x,boost:v}),floor,ask,.1),'boost');
   x.boost=floor;
  }
  // 4. Throttle, or the bypass on a blower.
  return done(seek(v=>({...x,load:v}),10,100,.5),g.m==='blower'?'bypass':'throttle');
 }
 const all=new Set(LIFTS),without=ks=>new Set(LIFTS.filter(k=>!ks.includes(k)));
 const GAIN=(b,a)=>({gain:b.score-a.score,hp:b.hp-a.hp,avg:b.avg-a.avg});
 // Every limit is judged alone: the ceiling each would set if nothing else were in the way.
 function held(c){
  const now=solve(c),free=solve(c,all),gap=GAIN(free,now);
  let keys=[];const caps=LIFTS.map(k=>({k,score:solve(c,without([k])).score})).sort((a,b)=>a.score-b.score);
  if(gap.gain>Math.max(3,.01*now.score)){
   for(const x of caps){if(x.score>=free.score-.5)break;keys.push(x.k);if(solve(c,new Set(keys)).score-now.score>.08*gap.gain)break}
   // Boost overshoot only bites together with a strength limit, so it never shows up alone.
   if(solve(c,new Set(['gate'])).score-now.score>Math.max(3,.5*gap.gain))keys=['gate'];
  }
  return {now,free,gap,keys,caps,label:keys.length?keys.map(k=>LABEL[k]).join(' + '):'Nothing: this setup delivers all it can'};
 }
 // Parts with the same slot key replace one another: one power adder at a time, and one weight part per panel.
 // Same keys as the duplicate check in ../08-racing/race.js. If two new parts share a slot, the last one wins.
 const slotKey=p=>INDUCTION.includes(p.subcategory)?'induction':p.subcategory==='weight_reduction'?'weight_reduction:'+p.slot:p.subcategory;
 // Accessories that lose their host leave with it: hard needs met by the old parts and not by the new ones. Parts being
 // fitted stay, and so does a part that had no host before. Same rule as pruneOrphans in ../../core/fitment.js.
 const provides=(c,parts)=>{
  const asp=(c.engine?ENG[c.engine]:CAR[c.car]).aspiration,turbo=/turbo/i.test(asp),has={turbo,boost:turbo||asp==='Supercharged'};
  for(const {subcategory:s,charger_type:t} of parts.map(p=>byId[p])){
   if(INDUCTION.includes(s)){has.boost=true;has[s==='supercharger_kit'?'supercharger':'turbo']=true;if(s==='supercharger_kit')has[/^centrifugal/.test(t||'')?'centrifugal':'pd_blower']=true}
   else if(s==='nitrous_system')has.nitrous=true;
  }
  return has;
 };
 // The catalog lists blow-off valves for turbos only. Branch 06 and core/fitment.js also allow them on a centrifugal.
 const hosted=(p,has)=>!p.needs?.hard||p.needs.any_of.some(k=>has[k])||p.subcategory==='blow_off_valve'&&!!has.centrifugal;
 const prune=(c,parts,asked=[])=>{const was=provides(c,c.parts),now=provides(c,parts);return{...c,parts:parts.filter(p=>asked.includes(p)||!hosted(byId[p],was)||hosted(byId[p],now))}};
 const swap=(c,parts)=>{const last=new Map(parts.map(p=>[slotKey(byId[p]),p])),asked=[...last.values()];return prune(c,[...c.parts.filter(p=>!last.has(slotKey(byId[p]))),...asked],asked)};
 const remove=(c,parts)=>prune(c,c.parts.filter(p=>!parts.includes(p)));
 const fits=(c,p)=>{
  const build=E.build(c.car,swap(c,[p]).parts,c.engine||null,{});
  // A transmission conversion cannot silently discard an installed clutch or flywheel.
  return build.parts.some(q=>q.id===p)&&!(byId[p].subcategory==='transmission'&&build.incompatible.length);
 };
 const SPECIAL=/\bNA\b|Nitrous|Domed|Stroker/;
 const options=(c,k)=>D.parts.filter(p=>(p.subcategory===PARTS_OF[k]||k==='clutch'&&p.subcategory==='transmission'&&CAR[c.car].trans_type!=='manual')&&!c.parts.includes(p.id)&&!SPECIAL.test(p.name)&&fits(c,p.id));
 // Cheapest real part for each weak link that will not be the limit again at this request.
 function next(c,h=held(c)){
  if(!h.keys.length)return null;
  const parts=[];
  for(const k of h.keys){
   const only=k==='gate'?new Set():without([k,'gate']),base=solve(c,only,'protected').score,list=options(c,k).map(p=>({p,score:solve(swap(c,[p.id]),only,'protected').score})).filter(o=>o.score>base+1);
   if(!list.length)continue;
   const top=Math.max(...list.map(o=>o.score));parts.push(list.filter(o=>o.score>=.99*top).sort((a,b)=>a.p.price-b.p.price)[0].p);
  }
  if(!parts.length)return null;
  const g=GAIN(solve(swap(c,parts.map(p=>p.id))),h.now);
  return g.gain<1?null:{parts,price:parts.reduce((a,p)=>a+p.price,0),...g};
 }
 function path(c,max=14){
  const steps=[];let cur={...c,mode:'protected'},h=held(cur);
  for(let i=0;i<max;i++){const n=next(cur,h);if(!n)break;cur=swap(cur,n.parts.map(p=>p.id));const label=h.label;h=held(cur);steps.push({...n,label,to:h.now.hp})}
  return {steps,config:cur,end:h};
 }
 // Heat after back-to-back pulls. The loss formula follows the Python sim. Trial: each radiator point adds 25 hp
 // of cooling to the stock allowance, and heat builds up over the pulls.
 // Kept different from sim_lab on purpose. It uses max(stock x 1.6, radiator x 75), where a radiator does nothing
 // until it beats the stock allowance: on a 455 hp car (728) the 6-point radiator (450) would be worthless.
 // Adding to stock keeps every radiator tier useful. Oil cooler, fan and support parts are not counted here.
 function heat(c,x=solve(c)){
  const g=x.g,p=x.o.peakBoost,ic=g.one('intercooler'),rad=g.one('radiator'),meth=g.parts.some(q=>q.subcategory==='methanol_system')?.5:1;
  const load=x.hp*(1+Math.max(0,p)/60*.625),coolCap=(g.e.hp*1.6+(rad?.stats.cooling||0)*25)*g.buffs.cooling;
  const icCap=(ic?ic.stats.rated_hp:g.e.hp*1.35)*g.buffs.cooling;
  const coolant=.25*Math.max(0,1-coolCap/load),charge=p>1?.25*Math.max(0,1-icCap/x.hp)*meth:0;
  const loss=1-(1-coolant)*(1-charge),keep=i=>1-loss*(1-Math.exp(-(i)/1.5));
  return {pulls:Array.from({length:PULLS},(_,i)=>x.hp*keep(i)),kept:keep(PULLS-1),coolant,charge,weak:loss<.005?null:coolant>=charge?'radiator':'intercooler'};
 }
 // Judged as if every power limit were already fixed, so the part bought now still copes later.
 function nextCooling(c,x=solve(c)){
  const h=heat(c,x);if(!h.weak)return null;
  const free=solve(c,all),now=heat(c,free).kept;
  const list=D.parts.filter(p=>p.subcategory===h.weak&&!c.parts.includes(p.id)&&fits(c,p.id)).map(p=>{const d=swap(c,[p.id]);return{p,kept:heat(d,solve(d,all)).kept}}).filter(o=>o.kept>now+.003);
  if(!list.length)return null;
  const top=Math.max(...list.map(o=>o.kept)),o=list.filter(o=>o.kept>=top-.005).sort((a,b)=>a.p.price-b.p.price)[0];
  return {part:o.p,from:h.kept,kept:heat(swap(c,[o.p.id])).kept};
 }
 function wear(c){
  const x=solve(c,new Set(),'override');let use=x.w.use,k=x.w.k;
  for(const d of DRIVE)if(d!=='clutch'){const t=Math.min(x.engineTq,x.drive.clutch)/x.drive[d];if(t>use){use=t;k=d}}
  if(x.slip&&x.slip.over>use){use=x.slip.over;k='clutch'}
  const over=Math.max(0,use-1),points=1+WEAR_K*over*over;return{use,k,points,races:Math.ceil(60/points)};
 }
 // Starting builds: the power adder, its pipework and fuel type. Every limit is left stock.
 function start(car,engine,kind){
  const e=E.profile(car,engine||null),c={car,engine:engine||null,parts:[],mode:'protected',boost:null};
  const add=(...names)=>{for(const n of names){const p=id(n);if(fits(c,p))Object.assign(c,swap(c,[p]))}};
  const pick=(list,want)=>{const ok=list.filter(p=>fits(c,p.id)).sort((a,b)=>a.stats.hp_ceiling-b.stats.hp_ceiling);const p=ok.find(p=>p.stats.hp_ceiling>=want)||ok.at(-1);if(p)Object.assign(c,swap(c,[p.id]));return p};
  const cooler=hp=>add(hp>1050?'4.5" Race Intercooler':hp>800?'4" Front-Mount Intercooler':hp>560?'3.5" Front-Mount Intercooler':'3" Front-Mount Intercooler');
  if(kind==='factory')return c;
  let main=null;
  if(kind==='turbo'){
   main=pick(D.parts.filter(p=>p.subcategory==='single_turbo'&&!/Variable/.test(p.name)),e.hp*2.5);c.boost=e.lit>=4?18:25;
   if(main){add('Tubular Turbo Manifold','4" Catless Downpipe','4" Turbo-Back Exhaust','E85 Flex-Fuel Kit');cooler(main.stats.hp_ceiling)}
  }else if(kind==='centrifugal'||kind==='screw'||kind==='roots'){
   const type={centrifugal:/^centrifugal/,screw:/^twin_screw/,roots:/^roots/}[kind];
   main=pick(D.parts.filter(p=>p.subcategory==='supercharger_kit'&&type.test(p.charger_type||'')),e.hp*1.9);
   if(main){add('Long-Tube Headers','Cat-Back Exhaust','E85 Flex-Fuel Kit');cooler(main.stats.hp_ceiling)}
  }else if(kind==='nitrous'){
   const want=e.hp*.6,list=D.parts.filter(p=>p.subcategory==='nitrous_system'&&!p.stats.dry&&!/Stage/.test(p.name)&&fits(c,p.id)).sort((a,b)=>a.stats.hp_add-b.stats.hp_add);
   main=list.find(p=>p.stats.hp_add>=want)||list.at(-1);if(main)Object.assign(c,swap(c,[main.id]));add('Long-Tube Headers','Cat-Back Exhaust');
  }else{
   add('Long-Tube Headers','Cat-Back Exhaust','Hi-Ram LS Intake','Short-Runner Race Manifold','CNC Race Cylinder Head',e.rot?'Bridge Port Kit':'Stage 3 Camshafts');main=true;
  }
  return main?c:null;
 }
 return {E,D,delivery,id,byId,CAR,ENG,code,spread,solve,held,next,path,slotKey,swap,remove,wear,fits,loads,induction,combosOf,comboGain,turnUp,headroom,header:(c,p)=>HD.design(HD.layoutOf(c.engine?ENG[c.engine].layout:CAR[c.car].engine_layout,code(c)),p.subcategory==='header'?'na':'turbo',p.tier),heat,nextCooling,start,options,driveline,usable,without,all,setsOf,complete};
}
const KINDS={turbo:'Big turbo',centrifugal:'Centrifugal supercharger',screw:'Twin-screw supercharger',roots:'Roots supercharger',nitrous:'Nitrous',na:'Naturally aspirated'};
return {make,LABEL,PARTS_OF,STRENGTH,DRIVE,LIFTS,KINDS,PULLS,SETS,ROTARY,COMBOS:CB.LIST,platform:CB.platform,HEADERS:HD};
})();
if(typeof module!=='undefined')module.exports=ImpactLab;
