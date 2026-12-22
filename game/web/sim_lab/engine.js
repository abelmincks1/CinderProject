// Cinder sim core (JS port of sim_engine.py). Needs global SIMDATA = {cars,parts,engines,bay,layout_mods}.
const Sim=(function(D){
const CARS={},PARTS={},PBN={},ENG={},BAY={};
D.cars.forEach(c=>CARS[c.id]=c);D.parts.forEach(p=>{PARTS[p.id]=p;PBN[p.name]=p;for(const old of p.aliases||[])PBN[old]=p});
D.engines.forEach(e=>ENG[e.id]=e);D.bay.forEach(b=>BAY[b.car_id]=b);
const FB=D.factory_boost||{cars:{},swaps:{}};// Build 02 step 1b: per-engine factory turbo boost (proposed)
const LM=D.layout_mods,TF=D.tune_feature,FEAT=D.features,GROUPS=D.engine_groups||{cars:{},swaps:{}};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>{const u=clamp(t,0,1);return u*u*(3-2*u)};
function interp(d,x){const ks=Object.keys(d).map(Number).sort((a,b)=>a-b);
 if(x<=ks[0])return d[ks[0]];if(x>=ks[ks.length-1])return d[ks[ks.length-1]];
 for(let i=0;i<ks.length-1;i++){const a=ks[i],b=ks[i+1];if(a<=x&&x<=b)return d[a]+(d[b]-d[a])*(x-a)/(b-a)}}
const STOCK_BOOST={"NA":0,"Single turbo":11,"Twin turbo":12,"Sequential twin turbo":12,"Supercharged":9,"Electric":0};
const STOCK_IC=0.55,REF_IC=0.75;
const BASE_FULL=["air_intake","air_filter","throttle_body","intake_manifold","ignition","suspension"],BASE_EXH=["header","downpipe","exhaust_system","muffler","catalytic"],FACTORY_GRIP=[1.0,1.0,1.03,1.07,1.12];
const BG=[["air_intake","air_filter","throttle_body","intake_manifold"],["header","downpipe","exhaust_system","muffler","catalytic"],["camshaft","cylinder_head","pistons","overbore_kit","rotary_port_apex","apex_seals"],["ecu","ignition","flywheel"]];
const dens=(b,ic)=>(1+b/14.7)*(1-0.0045*b*(1-ic));
const TURBO_ASP=["Single turbo","Twin turbo","Sequential twin turbo"];
// Build 02 step 1 (provisional values, pending calibration): factory turbos turn up to 1.5x stock boost and flow about 1.5x stock power.
const FACTORY_TURBO_BOOST_X=1.5,FACTORY_TURBO_FLOW_X=1.5;const isRotary=l=>String(l).startsWith("Rotary");
const CYL={"I3":3,"I4":4,"Flat-4":4,"I5":5,"I6":6,"V6":6,"Flat-6":6,"V8":8,"V10":10};
const defaultTune=()=>({boost_psi:null,afr_wot:null,timing_offset_deg:0,fuel_trim:null,timing_map:null,octane:93,protect:true,launch_rpm:null,shift_rpm:null,gear_ratio_set:null,nitrous_on:false});
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const truthy=v=>!!v;
class Build{
 constructor(carId,partIds=[],engineId=null,tune=null){
  this.car=CARS[carId];this.bay=BAY[carId];
  this.parts=partIds.map(i=>PARTS[i]||PBN[i]).filter(Boolean);
  this.tune=Object.assign(defaultTune(),tune||{});
  this.warnings=[];this.incompatible=[];
  const c=this.car;this.stock=!engineId;this.group=engineId?GROUPS.swaps[engineId]:GROUPS.cars[carId];
  if(engineId){const e=ENG[engineId];
   this.eng={layout:e.layout,disp:e.displacement_l||0,asp:e.aspiration,hp:e.factory_hp,tq:e.factory_torque_lbft,redline:e.redline_rpm,limit:e.block_limit_hp,cyl:e.cylinders||4,name:e.game_name,weight:e.weight_lb,vt:e.valvetrain};
   this.swap_weight=e.weight_lb-this.bay.est_stock_engine_weight_lb;
  }else{
   const hpl=c.factory_hp/Math.max(c.displacement_l,0.8);
   const cyl=CYL[c.engine_layout]??(c.engine_layout.startsWith("Rotary")?2:4);
   this.eng={layout:c.engine_layout,disp:c.displacement_l,asp:c.aspiration,hp:c.factory_hp,tq:c.factory_torque_lbft,redline:6500+Math.min(2500,Math.max(0,(hpl/dens(STOCK_BOOST[c.aspiration],STOCK_IC)-60)*20)),limit:c.factory_hp*(c.aspiration==="NA"?2.0:1.8),cyl,name:c.engine_code,weight:this.bay.est_stock_engine_weight_lb,vt:c.valvetrain};
   this.swap_weight=0;
  }
  {const fb=engineId?FB.swaps[engineId]:FB.cars[carId];
   if(TURBO_ASP.includes(this.eng.asp)&&fb)Object.assign(this.eng,{sb:fb.stock_psi,sb_max:fb.max_psi,sb_taper:fb.taper_psi});
   else{const sb=STOCK_BOOST[this.eng.asp]??0;Object.assign(this.eng,{sb,sb_max:sb*FACTORY_TURBO_BOOST_X,sb_taper:sb*FACTORY_TURBO_BOOST_X})}}
  this._cat();this._check();this._gate();
 }
 perk(k){const un=new Set((this.unused||[]).map(u=>u[0]));return sum(this.parts.filter(p=>!un.has(p.name)),p=>p.stats[k]||0)}
 unlocks(){const e=this.one("ecu");return new Set(e?e.unlocks:[])}
 _gate(){const u=this.unlocks(),d=defaultTune();this.locked=[];
  for(const [k,f] of Object.entries(TF)){const v=this.tune[k];if(v!==undefined&&v!==null&&JSON.stringify(v)!==JSON.stringify(d[k])&&!u.has(f)){this.locked.push([k,FEAT[f].label]);this.tune[k]=d[k]}}
  for(const [k,l] of this.locked)this.warnings.push(`${l} is locked on this ECU (setting ignored)`)}
 pct(p){const st=p.stats;if("gain_hp" in st){const nak=(!this.boostedFinal&&(BG[0].includes(p.subcategory)||BG[1].includes(p.subcategory)))?0.6:1.0;const sc=st.gain_scale==="inverse"?clamp(Math.sqrt(300/this.eng.hp),0.25,1.6):clamp(Math.sqrt(this.eng.hp/300),0.5,1.6);return st.gain_hp*nak*sc/this.eng.hp*100}return st.hp_pct||0}
 breathingPct(subs){let tot=0;const W=[1.0,0.35,0.2,0.1,0.05,0.05];for(const grp of BG){const g=this.parts.filter(p=>grp.includes(p.subcategory)&&subs.includes(p.subcategory)&&this.live(p)).map(p=>this.pct(p)).sort((a,b)=>b-a);g.forEach((v,i)=>{if(i<W.length)tot+=v*W[i]})}return tot}
 _cat(){this.by={};this.parts.forEach(p=>{(this.by[p.subcategory]=this.by[p.subcategory]||[]).push(p)})}
 live(p){return !(this.unused||[]).some(u=>u[0]===p.name)}
 best(sub,key,fn=Math.max,def=null){const v=(this.by[sub]||[]).filter(p=>key in p.stats&&this.live(p)).map(p=>p.stats[key]);return v.length?fn(...v):def}
 one(sub){const l=this.by[sub];return l&&l.length?l[l.length-1]:null}
 sumstat(key,subs=null){return sum(this.parts.filter(p=>!subs||subs.includes(p.subcategory)),p=>p.stats[key]||0)}
 fi(){for(const s of ["single_turbo","multi_turbo","supercharger_kit"])if(this.by[s])return this.by[s][this.by[s].length-1];return null}
 get boostedFinal(){return this.fi()!==null||["Single turbo","Twin turbo","Sequential twin turbo","Supercharged"].includes(this.eng.asp)}
 transType(){let t=this.car.trans_type;for(const p of this.parts)if(p.sets_trans)t=p.sets_trans;return t}
 fitWhy(f,turboAny){const g=this.group,ag=f.groups,ac=f.cars;
  if(ag!=null||ac!=null){if(!((ag!=null&&ag.includes(g))||(ac!=null&&this.stock&&ac.includes(this.car.id))))return f.why}
  if((f.not_groups||[]).includes(g))return f.why_not??f.why;
  if(this.stock&&(f.not_cars||[]).includes(this.car.id))return f.why_cars??f.why;
  if(f.not_turbo&&turboAny&&!(f.turbo_ok_groups||[]).includes(g))return f.why_turbo??f.why;
  return null}
 _check(){const e=this.eng,tt=this.transType();const g=v=>String(+(+v).toFixed(2));
  const turboAny=["Single turbo","Twin turbo","Sequential twin turbo"].includes(this.eng.asp)||this.parts.some(p=>p.subcategory==="single_turbo"||p.subcategory==="multi_turbo");
  for(const p of this.parts){const c=p.compat,f=p.fit;
   if(f){const w=this.fitWhy(f,turboAny);if(w){this.incompatible.push([p.name,w]);continue}
    if(f.layouts&&!f.layouts.includes(e.layout)){this.incompatible.push([p.name,f.why]);continue}
    if(f.valvetrain&&e.vt!==f.valvetrain){this.incompatible.push([p.name,f.why]);continue}
    if(f.drivetrain&&!f.drivetrain.includes(this.car.drivetrain.split("-")[0])){this.incompatible.push([p.name,f.why]);continue}
    if(f.trans&&!f.trans.includes(tt)){this.incompatible.push([p.name,f.why]);continue}}
   if((c.excludes_layouts||[]).includes(e.layout)){this.incompatible.push([p.name,`Doesn't fit ${e.layout} engines`]);continue}
   const [lo,hi]=c.displacement_l;
   if(e.disp&&!(lo<=e.disp&&e.disp<=hi)){this.incompatible.push([p.name,`Made for ${g(lo)}-${g(hi)}L engines; this engine is ${e.disp}L`]);continue}
   if(c.layouts!=="any"&&!c.layouts.includes(e.layout)){this.incompatible.push([p.name,`Made for ${c.layouts.join(" / ")} engines`]);continue}
   let a=c.aspiration;
   if(a!=="any"){a=Array.isArray(a)?a:[a];
    const bkw=a.includes("Turbo");const ok=a.includes(e.asp)||(this.boostedFinal&&bkw)||(e.asp==="Sequential twin turbo"&&a.includes("Twin turbo"));
    const isNA=a.length===1&&a[0]==="NA";
    if(isNA&&this.boostedFinal)this.warnings.push(`${p.name} is an NA part on a boosted engine (little benefit)`);
    else if(!ok&&!isNA)this.incompatible.push([p.name,(a.some(x=>["Turbo","Supercharged","Single turbo"].includes(x))&&e.asp==="NA")?"Needs a boosted engine (turbo or supercharger); this engine is NA":`Made for ${a.join(" / ")} engines; this engine is ${e.asp}`]);
   }}
  const bad=new Set(this.incompatible.map(x=>x[0]));
  this.parts=this.parts.filter(p=>!bad.has(p.name));this._cat();this._needs();
 }
 _needs(){this.unused=[];const tk=this.by.single_turbo||this.by.multi_turbo,sc=this.by.supercharger_kit;
  const has={turbo:!!tk||["Single turbo","Twin turbo","Sequential twin turbo"].includes(this.eng.asp),supercharger:!!sc,centrifugal:!!sc&&sc[sc.length-1].charger_type.startsWith("centrifugal"),pd_blower:!!sc&&!sc[sc.length-1].charger_type.startsWith("centrifugal"),boost:this.boostedFinal,nitrous:!!this.by.nitrous_system};
  const hard=this.parts.filter(p=>p.needs&&p.needs.hard&&!p.needs.any_of.some(k=>has[k]));
  if(hard.length){for(const p of hard)this.incompatible.push([p.name,p.needs.why]);const gone=new Set(hard.map(p=>p.name));this.parts=this.parts.filter(p=>!gone.has(p.name));this._cat()}
  for(const p of this.parts){const n=p.needs;if(n&&!n.hard&&!n.any_of.some(k=>has[k]))this.unused.push([p.name,n.why])}
  const ft=this.car.factory_tier||0;
  for(const p of this.parts){const sb=p.subcategory;if(sb==="tire"&&ft>0&&(p.stats.grip_mult??1)<=FACTORY_GRIP[ft]){this.unused.push([p.name,"No more grip than the factory tires on this car"]);continue}if((BASE_FULL.includes(sb)&&p.tier<=ft)||(BASE_EXH.includes(sb)&&p.tier<=ft-2))this.unused.push([p.name,`The factory ${p.type_label.toLowerCase()} on this car is already as good (factory tier ${ft})`])}
  if(sc&&tk)this.unused.push([sc[sc.length-1].name,"Only one power adder works at a time; the turbo is being used"]);
  for(const [n,w] of this.unused)this.warnings.push(`${n}: ${w} (no effect)`);
  if(sc&&this.driveMult()>1.25)this.warnings.push(`Belt slip risk: the pulleys spin the blower ${Math.round((this.driveMult()-1)*100)}% faster, past the belt's limit (about 25%)`)}
 driveMult(){const sc=this.by.supercharger_kit;let m=1.0;if(!sc)return m;
  for(const s of ["blower_pulley","crank_pulley"]){const x=this.one(s);if(x)m*=x.stats.drive_mult??1.0}
  const gr=this.one("drive_ratio_gears");if(gr&&sc[sc.length-1].charger_type.startsWith("centrifugal"))m*=gr.stats.drive_mult??1.0;return m}
 red(){const r=this.eng.redline+this.sumstat("redline_delta_rpm");const ecu=this.one("ecu");
  const cap=ecu?Math.max(this.eng.redline,ecu.stats.max_rpm_unlock):this.eng.redline;return Math.min(r,cap)}
 stockBoost(r){const sb=this.eng.sb;return sb?sb*smooth((r-2200)/1500):0}
 baseCurve(rpms){const red0=this.eng.redline,delta=Math.max(0,this.red()-red0);
  const shp=(r,dl)=>{const v=0.62+0.38*Math.exp(-(((r-(0.62*red0+0.35*dl))/(0.45*red0))**2)),end=red0+0.7*dl;return v*dens(this.stockBoost(r),REF_IC)*(r<=end?1:Math.max(0.2,1-(r-end)/1500))};
  const pk=Math.max(...rpms.filter(r=>r<=red0).map(r=>shp(r,0)*r/5252));const k=this.eng.hp/pk;
  const out={};for(const r of rpms)out[r]=shp(r,delta)*k/dens(this.stockBoost(r),REF_IC);return out}
 boostModel(red){const fp=this.fi();const e=this.eng;
  if(!fp){if(!TURBO_ASP.includes(e.asp))return null;const sb=e.sb,mx=e.sb_max,tp=e.sb_taper,r0=e.redline,shape=r=>smooth((r-2200)/1500),avail=r=>mx-(mx-tp)*clamp((r-0.7*r0)/(0.3*r0),0,1);
   return {kind:"turbo",factory:true,shape,avail,pot:r=>avail(r)*shape(r),max:mx,default:sb,cap_hp:e.hp*FACTORY_TURBO_FLOW_X,eff:null,fit:"factory",spool:2200,mult:1}}
  const st=fp.stats;
  if(fp.subcategory==="single_turbo"||fp.subcategory==="multi_turbo"){
   let band=fp.engine_fit.find(b=>b.displacement_band_l[0]<=e.disp&&e.disp<b.displacement_band_l[1]);
   if(!band)band=e.disp>=9?fp.engine_fit[fp.engine_fit.length-1]:fp.engine_fit[0];
   const lm=LM[e.layout]||{spool:1,peak:1};const tm=this.one("turbo_manifold"),dp=this.one("downpipe");
   const shift=(tm?(tm.stats.spool_shift_pct||0):0)+(dp?(dp.stats.spool_shift_pct||0):0)+this.perk("spool_pct");
   const ic=this.one("intercooler");const lag=ic?(ic.stats.spool_lag_add||0):0;
   const spool=band.spool_rpm*lm.spool*(1+shift/100)*(1+lag/400);
   const peak=Math.min(band.peak_boost_psi,st.boost_psi_max);const full=spool*1.35;
   const pot=r=>{let b=peak*smooth((r-spool)/(full-spool));const fo=band.boost_falloff_rpm;
    if(r>fo)b*=1-(band.fit==="choked"?0.5:0.2)*clamp((r-fo)/Math.max(500,red-fo),0,1);return b};
   return {kind:"turbo",pot,max:peak,cap_hp:e.hp+st.rated_gain_hp,eff:st.efficiency,fit:band.fit,spool,mult:band.peak_hp_mult*lm.peak}}
  const kit=fp,dm=this.driveMult();
  let psi=kit.stats.boost_psi_ref*Math.pow(dm,1.1);
  const typ=kit.charger_type,maxp=kit.stats.boost_psi_max;const cen=typ.startsWith("centrifugal");
  psi=Math.min(psi,maxp);
  const pot=r=>{if(cen)return psi*clamp((r/(0.9*red))**2,0,1);if(typ==="drag_blower")return psi*Math.min(1,(r/1500)**0.4);return psi*Math.min(1,(r/1800)**0.5)};
  const hpcap=e.hp+kit.stats.rated_gain_hp;
  return {kind:"sc",pot,max:psi,cap_hp:hpcap,eff:kit.stats.efficiency,par:kit.stats.parasitic_loss_pct*dm*dm,fit:"n/a",spool:0,mult:1}}
 dyno(){const e=this.eng,t=this.tune;const red=this.red();const stock_hp=e.hp,sbp=e.sb;
  const rpms=[];for(let r=1500;r<=Math.floor(red);r+=250)rpms.push(r);
  const base=this.baseCurve(rpms);const fi=this.boostModel(red);
  const ecu=this.one("ecu");const ecuTier=ecu?ecu.ecu_tier:0;const icp=this.one("intercooler");
  const icRated=icp?(icp.stats.rated_hp??stock_hp*1.35):stock_hp*1.35,icPsi=icp?(icp.stats.boost_support_psi??sbp+6):sbp+6;
  const pdrop=icp?icp.stats.pressure_drop_psi:0;
  let meth=this.one("methanol_system");if(meth&&!this.live(meth))meth=null;const methDet=meth?meth.stats.detonation_margin:0;
  const na=["camshaft","cylinder_head","intake_manifold","throttle_body","air_intake","air_filter","header","exhaust_system","muffler","catalytic","downpipe","ignition","overbore_kit","flywheel","ecu","pistons","rotary_port_apex","apex_seals"];
  let pct=this.breathingPct(na);
  if(meth&&this.boostedFinal)pct+=this.pct(meth);
  const pctEff=35*(1-Math.exp(-Math.max(pct,0)/35));
  const strokePct=sum(this.parts.filter(p=>p.subcategory==="crankshaft"),p=>p.stats.tq_pct||0)*0.9;
  const bias={};for(const k of ["low","mid","top"])bias[k]=sum(this.parts.filter(p=>na.concat(["crankshaft"]).includes(p.subcategory)&&this.live(p)),p=>p.curve_bias[k]);
  for(const k of ["low","mid","top"])bias[k]=clamp(bias[k]*0.35,-5,3);
  const biasAt=r=>interp({0.25:bias.low,0.6:bias.mid,0.9:bias.top},r/red)/100;
  const boostedStock=e.asp!=="NA";const airBase=stock_hp*(boostedStock?1.4:1.9);
  const sumSub=(subs)=>sum(this.parts.filter(p=>subs.includes(p.subcategory)&&this.live(p)),p=>this.pct(p));
  const intakePct=sumSub(["air_intake","air_filter","throttle_body","intake_manifold"]);
  const exhPct=sumSub(["header","exhaust_system","downpipe","muffler","catalytic"]);
  const intakeCap=airBase*(1+intakePct/100*3.5),exhaustCap=airBase*(1+exhPct/100*3.5);
  const compCap=fi?fi.cap_hp:Infinity;let airCap=Math.min(compCap,intakeCap,exhaustCap);
  const dp=this.one("downpipe");const turboNow=(fi&&fi.kind==="turbo")||(!fi&&["Single turbo","Twin turbo","Sequential twin turbo"].includes(e.asp));
  const dpCap=(dp&&turboNow)?Math.max(dp.stats.rated_hp??1e9,airBase):Infinity;airCap=Math.min(airCap,dpCap);
  const inj=this.one("injectors"),pump=this.one("fuel_pump"),ftk=this.one("fuel_type_kit");
  const scBuild=(fi&&fi.kind==="sc")||(!fi&&e.asp==="Supercharged");const bsfc=!this.boostedFinal?0.50:(scBuild?0.65:0.60);
  const injN=isRotary(e.layout)?e.cyl*2:e.cyl;const injHp=inj?inj.stats.flow_cc_min/10.5*0.85/bsfc*injN:0;const pumpHp=pump?pump.stats.flow_lph*1.63*0.75/bsfc:0;
  const stockFuel=stock_hp*(boostedStock?1.15:1.3);let penalty=1.0,octane=t.octane;
  if(ftk){const nm=ftk.name;octane=Math.max(octane,ftk.stats.octane_equiv);
   penalty=ftk.stats.fuel_mult||(nm.includes("E30")?1.12:nm.includes("E50")?1.20:nm.includes("E85")?1.30:nm.includes("Methanol")?2.2:1.0)}
  const fuelCap=Math.min(Math.max(stockFuel,injHp),Math.max(stockFuel,pumpHp))/penalty*(1+this.perk("fuel_cap_pct")/100);
  const ecuCap=stock_hp*(1.12+0.30*ecuTier);
  const mech=(isRotary(e.layout)?["apex_seals"]:["crankshaft","connecting_rods","pistons","block_upgrade"]).map(s=>{const l=this.by[s];return l?Math.max(e.limit,...l.map(p=>p.stats.durability_hp_limit)):e.limit});
  const mechLimit=Math.min(...mech);
  const stockTq=this.car.factory_torque_lbft*1.6;
  const comps=["clutch","transmission","differential","axles_driveshaft"].map(s=>{const l=this.by[s];return l?Math.max(stockTq,...l.map(p=>p.stats.torque_capacity_lbft)):stockTq});
  const drvCap=Math.min(...comps);
  const wg=this.one("wastegate"),bc=this.one("boost_controller");let ctrlCap,creep;
  if(fi&&fi.kind==="turbo"){const spring=Math.max(sbp,6)+3;const ecuCtl=ecuTier<3?sbp+3+5*ecuTier:99;
   let hw=spring+(wg?4+wg.stats.boost_control*0.4:0);
   if(bc)hw=Math.max(hw,sbp+3+bc.stats.boost_psi_adjust_range+(bc.tier>=3?8:0));
   ctrlCap=Math.max((wg||bc)?hw:spring,ecuTier?ecuCtl:0);
   creep=(wg&&wg.stats.gate_flow_hp)?clamp((fi.cap_hp/wg.stats.gate_flow_hp-1)*8,0,10):0}else{ctrlCap=99;creep=0}
  let tgt=t.boost_psi;if((tgt===null||tgt===undefined)&&fi)tgt=("default" in fi)?fi.default:fi.max*(fi.kind==="turbo"?0.85:1.0);
  const potential=ic=>{const pts=[];
   for(const r of rpms){let b=(fi&&fi.factory)?Math.min(fi.avail(r),tgt+creep,ctrlCap+creep)*fi.shape(r):fi?Math.min(fi.pot(r),tgt+creep,ctrlCap+creep):this.stockBoost(r);
    b=Math.max(0,b-0.5*pdrop*(b/20));const dn=dens(b,b>0?ic:0);
    let tq=base[r]*(1+pctEff/100+strokePct/100)*(1+biasAt(r))*dn;
    if(r>e.redline+500&&!this.parts.some(p=>truthy(p.stats.redline_delta_rpm)))tq*=0.9;
    pts.push({r,boost:b,hp_pot:tq*r/5252})}return pts};
  let pts=potential(REF_IC);let boostPk=Math.max(...pts.map(p=>p.boost));
  const icLoad=boostPk>0?Math.max(Math.min(Math.max(...pts.map(p=>p.hp_pot)),airCap,fuelCap,ecuCap)/icRated,boostPk/icPsi):0;
  const icEff=REF_IC*Math.exp(-1.2*Math.max(0,icLoad-1));
  if(icEff!==REF_IC)pts=potential(icEff);
  const peakPot=Math.max(...pts.map(p=>p.hp_pot));boostPk=Math.max(...pts.map(p=>p.boost));
  const compDelta=sum(this.parts.filter(p=>p.subcategory==="pistons"&&this.live(p)),p=>p.stats.compression_delta||0);
  const kb=Math.max(0,boostPk-(e.sb-(STOCK_BOOST[e.asp]??0)));const knockIdx=0.35*kb+1.1*compDelta+Math.max(0,t.timing_offset_deg);
  let margin=4.0+(octane-93)*0.25+6*(boostPk>0?icEff:0.5)+1.2*methDet+0.5*sum((this.by.ignition||[]).filter(p=>this.live(p)),p=>p.stats.detonation_margin||0)+0.5*ecuTier;
  if(ftk)margin+=ftk.stats.charge_cooling*0.6;
  margin+=this.perk("knock_margin");
  const k0=0.35*kb+1.1*compDelta;
  const fuelTrim=t.fuel_trim||[0,0,0,0,0,0,0,0],spark=t.timing_map||[0,0,0,0,0,0,0,0];
  const cell=(tab,r)=>{const u=clamp((r-1500)/Math.max(1,red-1500)*7,0,7),i=Math.min(6,Math.floor(u)),f=u-i;return tab[i]+(tab[i+1]-tab[i])*f};
  const boostedNow=this.boostedFinal,bestAfr=boostedNow?11.8:12.8,baseAfr=bestAfr-(boostedNow?0.8:0.5),mbt=boostedNow?2.5:3.5;
  const fAfr=a=>{const d=a-bestAfr;return d<=0?1-0.03*d*d:(d<=0.5?1+0.006*d:1.003-0.04*(d-0.5)**2)},fAfrBase=fAfr(baseAfr);
  const fSpark=(a,m)=>{if(a<=0)return 1+0.008*a;const c=Math.min(a,m);return 1+0.008*c*(1-0.15*c/Math.max(m,0.5))-0.0015*Math.max(0,a-m)**2};
  let retard=Math.max(0,knockIdx-margin)*1.2;let knockF=1-0.012*retard;
  const rad=this.best("radiator","cooling",Math.max,0),oil=this.best("oil_cooler","cooling",Math.max,0),fan=this.best("fan","cooling",Math.max,0);
  const sup=sum(this.by.cooling_support||[],p=>p.stats.cooling||0);
  const coolCap=Math.max(stock_hp*1.6,rad*75)+oil*20+fan*15+sup*12;
  const soft=(p,cap,keep)=>p<=cap?p:cap+keep*(p-cap);
  const leanKeep=t.protect?0.10:0.6;
  const pre=soft(soft(soft(peakPot,airCap,0.25),fuelCap,leanKeep),ecuCap,0.20);
  const heatDem=pre*(1+boostPk/60*(1-0.5*icEff));
  const heatF=heatDem<=coolCap?1.0:clamp(1-0.25*(1-coolCap/heatDem),0.8,1.0);const out=[];const rf=r=>clamp(r/(0.85*e.redline),0.25,1.0);
  let maxRetard=0;const leanPts=[];
  const nit=this.one("nitrous_system");let nosLean=false,shot=0;
  if(nit&&t.nitrous_on){const ctl=this.one("nitrous_controller");shot=nit.stats.hp_add*(1+this.perk("nitrous_bonus_pct")/100)*((ctl&&ctl.stats.timing_retard_auto)?1.0:0.95)}const tqPk=Math.max(...pts.map(q=>q.hp_pot/q.r));
  for(const q of pts){const r=q.r,k=rf(r);let p=q.hp_pot;
   p=soft(p,airCap*k,0.25);
   const trim=cell(fuelTrim,r),afrCmd=baseAfr/(1+trim/100),capF=fuelCap*k*(afrCmd/baseAfr);
   const afr=afrCmd*Math.max(1,p/capF),duty=Math.min(100,85*p/capF);
   p=soft(p,capF,leanKeep);p=soft(p,ecuCap*k,0.20);
   let par=0;if(fi&&fi.kind==="sc")par=fi.par/100*p*clamp(q.boost/Math.max(1,fi.max),0.3,1.0);
   const adv=t.timing_offset_deg+cell(spark,r),leanKnock=Math.max(0,afr-bestAfr-0.3)*2.0;
   const tqn=(q.hp_pot/r)/tqPk,k0r=adv>0?k0*(0.8+0.3*tqn):k0;const ret=Math.max(0,k0r+Math.max(0,adv)*(0.7+0.5*tqn)+leanKnock-margin)*1.2;maxRetard=Math.max(maxRetard,ret);
   if(afr>bestAfr+0.8)leanPts.push([r,afr]);
   const mbtR=mbt*(0.55+0.9*r/red);let hp=(p-par)*(1-0.012*ret)*heatF*fSpark(adv,mbtR)*fAfr(afr)/fAfrBase;
   const baseAdv=!boostedNow?28:Math.max(10,22-0.4*q.boost);
   const egt=1250+9*q.boost+140*Math.max(0,afr-bestAfr)-35*Math.max(0,bestAfr-afr)+6*adv+20*ret;
   var efi={afr:Math.round(afr*100)/100,duty:Math.round(duty*10)/10,timing:Math.round((baseAdv+adv-ret)*10)/10,knock:Math.round(ret*10)/10,egt:Math.round(egt)};
   let nos=0;
   if(nit&&t.nitrous_on){nos=shot;if(nit.stats.dry){const head=Math.max(0,capF-p);if(nos>head){nos=head+0.5*(nos-head);nosLean=true}}hp+=nos}
   out.push({r,hp,tq:hp*5252/r,boost:q.boost,pot:q.hp_pot,nos,...efi})}
  retard=maxRetard;knockF=1-0.012*retard;
  const pk=out.reduce((a,b)=>b.hp>a.hp?b:a),pt=out.reduce((a,b)=>b.tq>a.tq?b:a);
  const slipF=pt.tq<=drvCap?1.0:Math.pow(clamp(drvCap/pt.tq,0.5,1.0),0.8);
  const r3=x=>Math.round(x*1000)/1000;
  const notes={airflow:r3(Math.min(1,airCap/peakPot)),fuel:r3(Math.min(1,fuelCap/peakPot)),tune:r3(Math.min(1,ecuCap/peakPot)),heat:r3(Math.min(1,coolCap/heatDem)),internals:r3(Math.min(1,mechLimit/pk.hp)),drivetrain:r3(Math.min(1,drvCap/pt.tq)),knock_retard_deg:Math.round(retard*10)/10};
  let weakest=null,wv=Infinity;for(const k of Object.keys(notes)){if(k==="knock_retard_deg")continue;if(notes[k]<wv){wv=notes[k];weakest=k}}
  const breakRisk=clamp((pk.hp/mechLimit-1.05)*3,0,1)*clamp(1-this.perk("reliability_pct")/100,0.25,1);const flags=[];
  if(fuelCap<peakPot*0.95&&peakPot>stock_hp*1.1)flags.push(!t.protect?"LEAN under boost":"FUEL limit (ECU cutting power)");
  if(retard>3)flags.push(`KNOCK retard ${retard.toFixed(1)} deg`);
  if(leanPts.length)flags.push(`LEAN AFR ${Math.max(...leanPts.map(x=>x[1])).toFixed(1)} near ${leanPts[0][0]} rpm`);
  if(breakRisk>0)flags.push(`ENGINE OVER LIMIT (risk ${Math.round(breakRisk*100)}% per run)`);
  if(slipF<1)flags.push("CLUTCH/DRIVETRAIN slipping");
  if(heatF<1)flags.push("HEAT SOAK");
  if(ecuCap<peakPot*0.95&&peakPot>stock_hp*1.1)flags.push("ECU cannot control this power");
  if(airCap<peakPot*0.95&&peakPot>stock_hp*1.1)flags.push("AIRFLOW restriction");
  if(icLoad>1)flags.push(icp?`INTERCOOLER undersized (rated ${icp.stats.rated_hp} hp / ${icp.stats.boost_support_psi} psi)`:"NO INTERCOOLER: charge heat is costing power");
  if(dpCap<peakPot*0.95&&dpCap<1e8)flags.push(`DOWNPIPE too small (rated ${dp.stats.rated_hp} hp)`);
  if(creep>0.5)flags.push(`BOOST CREEP +${creep.toFixed(1)} psi (wastegate too small)`);
  if(nosLean)flags.push("LEAN on nitrous (dry kit needs bigger injectors)");
  return {curve:out,peak_hp:pk.hp,peak_hp_rpm:pk.r,peak_tq:pt.tq,peak_tq_rpm:pt.r,peak_boost:boostPk,redline:red,factors:{knock:knockF,heat:heatF,drivetrain_slip:slipF},bottlenecks:notes,weakest,flags,break_risk:breakRisk,mech_limit:mechLimit,drv_cap:drvCap,ic_eff:icEff,fit:fi?fi.fit:null,caps:{air:airCap,fuel:fuelCap,ecu:ecuCap,cooling:coolCap,mech:mechLimit,drivetrain_tq:drvCap,peakPot,peak_pot:peakPot,heat_dem:heatDem,intake:intakeCap,exhaust:exhaustCap,comp:fi?compCap:null,inj:Math.max(stockFuel,injHp)/penalty*(1+this.perk("fuel_cap_pct")/100),pump:Math.max(stockFuel,pumpHp)/penalty*(1+this.perk("fuel_cap_pct")/100)}}}
 weight(){return this.car.curb_weight_lb+this.swap_weight+sum(this.parts,p=>p.weight_lb)}
 gears(){const tr=this.one("transmission");if(tr)return [tr.gear_ratios,tr.shift_time_ms/1000];
  const T=this.car.transmission||"";const m=T.match(/\d+/g);const n=m?parseInt(m[0]):6;if(n===1)return [[1.0],0.3];
  const tab={4:[2.8,1.6,1.0,0.7],5:[3.45,2.0,1.35,1.0,0.78],6:[3.62,2.19,1.54,1.14,0.91,0.74],7:[3.6,2.4,1.7,1.3,1.0,0.82,0.68],8:[4.7,3.1,2.1,1.7,1.3,1.0,0.82,0.64]};
  return [tab[n]||tab[6],T.includes("DCT")?0.12:0.25]}
 quarterMile(d){d=d||this.dyno();const W=this.weight()*0.4536,m=W,g=9.81;let [gears,shiftT]=this.gears();
  shiftT=Math.max(0.04,shiftT+this.perk("shift_ms")/1000);const mAcc=Math.max(0.5*m,m-this.perk("rot_mass_lb")*0.4536*1.5);
  const fd=this.one("final_drive");const final=fd?fd.stats.final_drive:3.73;const dr=this.car.drivetrain.split("-")[0];
  const eta={RWD:0.87,FWD:0.90,AWD:0.82}[dr];const tire=this.best("tire","grip_mult",Math.max,FACTORY_GRIP[this.car.factory_tier||0]),rr=this.best("tire","rolling_resistance",Math.max,1.0);
  let mu=1.05*tire;const launch=sum(this.parts.filter(p=>this.live(p)),p=>p.stats.launch_pct||0);mu*=1+clamp(launch,0,60)/100*0.6;
  let nfrac={RWD:0.56,FWD:0.50,AWD:1.0}[dr];
  if(this.car.drivetrain.includes("Mid")||this.car.drivetrain.includes("Rear"))nfrac={RWD:0.66,AWD:1.0}[dr];
  const rw=0.33;const cv=d.curve;const rmin=cv[0].r,rmax=cv[cv.length-1].r;
  const cm={},nm={};cv.forEach(c=>{cm[c.r]=c.tq;nm[c.r]=(c.nos||0)*5252/c.r});
  const nit=this.one("nitrous_system"),ctl=this.one("nitrous_controller");const hasNos=Object.values(nm).some(v=>v>0);
  const nosFrac=t=>{if(ctl)return ctl.stats.ramp_start_pct/100+(1-ctl.stats.ramp_start_pct/100)*clamp(t/ctl.stats.ramp_seconds,0,1);
   const sh=(nit.stage_hp&&nit.stage_hp.length)?nit.stage_hp:[nit.stats.hp_add];return sh[Math.min(sh.length-1,Math.floor(t/0.6))]/sh[sh.length-1]};
  const tqAt=(r,t)=>{let q=interp(cm,clamp(r,rmin,rmax));if(hasNos)q-=(1-nosFrac(t))*interp(nm,clamp(r,rmin,rmax));return q*d.factors.drivetrain_slip};
  const red=d.redline-150;const shiftRpm=Math.min(this.tune.shift_rpm||d.peak_hp_rpm+500,red);
  const launchRpm=this.tune.launch_rpm||Math.min(0.65*red,5000);
  let v=0,x=0,t=0,gi=0,shifting=0,dt=0.004,sixty=null,ft60=null,spun=0;
  while(x<1320*0.3048&&t<40){const wr=v/rw*60/(2*Math.PI);let er=wr*gears[gi]*final;let F;
   if(shifting>0){shifting-=dt;F=0}
   else{if(gi===0&&er<launchRpm)er=launchRpm;
    if(er>=shiftRpm&&gi<gears.length-1){gi++;shifting=shiftT;F=0}
    else{const T=tqAt(er,t)*1.3558;F=T*gears[gi]*final*eta/rw;const cap=mu*m*g*nfrac;if(F>cap){F=cap*0.97;spun+=dt}}}
   const drag=0.5*1.2*0.65*v*v+0.015*rr*m*g;v+=(F-drag)/mAcc*dt;v=Math.max(v,0);x+=v*dt;t+=dt;
   if(ft60===null&&x>=60*0.3048)ft60=t;if(sixty===null&&v>=26.82)sixty=t}
  return {et:t,trap_mph:v*2.237,sixty_ft:ft60,zero_60:sixty,wheelspin_s:spun,shift_s:shiftT}}
 rating(d){d=d||this.dyno();const w=this.weight(),dr=this.car.drivetrain;
  const trac={RWD:1.0,FWD:0.94,AWD:1.08}[dr.split("-")[0]]+((dr.includes("Mid")||dr.includes("Rear"))?0.03:0);
  const eff=(0.7*d.peak_hp/w*1000+0.3*d.peak_tq/w*1000)*trac;const x=Math.pow(Math.max(0,(eff-40)/190),0.6);
  const pr=Math.round(clamp(Math.round(100+x*899),100,999));
  const cls=[["D",100,299],["C",300,399],["B",400,499],["A",500,599],["S",600,699],["R",700,799],["P",800,899],["X",900,999]].find(c=>pr>=c[1]&&pr<=c[2])[0];return [pr,cls]}
 report(){const d=this.dyno(),q=this.quarterMile(d),[pr,cls]=this.rating(d);
  return {car:this.car.id,engine:this.eng.name,weight_lb:Math.round(this.weight()),peak_hp:Math.round(d.peak_hp),peak_hp_rpm:d.peak_hp_rpm,peak_tq:Math.round(d.peak_tq),peak_boost:Math.round(d.peak_boost*10)/10,et:Math.round(q.et*100)/100,trap_mph:Math.round(q.trap_mph*10)/10,zero_60:Math.round((q.zero_60||0)*100)/100,shift_s:Math.round(q.shift_s*1000)/1000,rating:pr,cls,bottlenecks:d.bottlenecks,weakest:d.weakest,flags:d.flags,stock_hp:this.eng.hp,incompatible:this.incompatible,unused:this.unused,locked:this.locked,unlocks:[...this.unlocks()],warnings:this.warnings,curve:d.curve,caps:d.caps,redline:d.redline,peak_tq_rpm:d.peak_tq_rpm,factors:d.factors,fit:d.fit,break_risk:d.break_risk,mech_limit:d.mech_limit,drv_cap:d.drv_cap}}
}
return {Build,CARS,PARTS,PBN,ENG,BAY,run:(c,p,e,t)=>new Build(c,p,e,t).report()};
});
if(typeof module!=="undefined")module.exports=Sim;
