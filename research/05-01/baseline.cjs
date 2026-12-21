'use strict';
// Reads the chosen export. All output goes to stdout.
const root=require('path').resolve(process.argv[2]||'../..');
const data=require(root+'/game/web/sim_lab/data.json'),fit=require(root+'/game/web/sim_lab/engine.js');
const make=d=>require(root+'/engine/cinder-engine.js').make(d,fit), E=make(data);
const ids=['chevrolet_camaro_ss_6th_gen_2016','cadillac_cts_v_3rd_gen_2016','toyota_supra_turbo_a80_1993','bmw_335i_e92_2007','toyota_gr_supra_3_0_a90_2020','ford_mustang_gt_s550_2018','honda_s2000_ap1_2000','chevrolet_corvette_z06_c6_2006'];
const [lt,lt4,jz,n54,a90]=ids;
function row(r){return Object.fromEntries(['n','hp','tq','psi','iat','mass','cfm','ve','lambda','delivered','duty','pumpDuty','tau','tauF','kNow','retard','fuelRatio','combustionFactor','driveLoss','guard'].map(k=>[k,r[k]]))}
function peek(x){return row(x.rows.find(r=>r.tq===x.peakTq))}
const stocks=ids.map(id=>{const o=E.run(id);const e=E.profile(id);
return {id,code:E.CARS[id].engine_code,red:e.red,cr:e.cr,stock:e.boost,rated:e.rated,ratedTq:e.ratedTq,hp:o.peakHp,tq:o.peakTq,rows:o.rows.map(({n,hp,tq,psi,mass,cfm,iat})=>({n,hp,tq,psi,mass,cfm,iat}))}});
const b=E.build(a90,['ECU Unlock / Reflash'],null,{boost:23});
const cases=[E.run(a90),E.sweep(b),E.run(a90,['ECU Unlock / Reflash'],null,{boost:23,map:'competition'})];
const delta=structuredClone(data),fake=delta.cars.find(c=>c.id===lt);fake.factory_hp*=1.1;fake.factory_torque_lbft*=1.1;
const eg=make(delta),test1=eg.run(lt);
const kit=E.build(lt,['6766 Turbo','Dominator ECU','Race Fuel Pump','Big-Bore Injectors','Race Ice-Box Intercooler'],null,{boost:12,map:'competition'});
const times=[25,50,75,100].map(load=>{
 let state=E.initialState(kit),r;
 for(let i=0;i<10;i++){r=E.step(kit,state,{rpm:4000,dt:1,load});state=r.state}
 return {load,steady:row(E.point(kit,4000,{load})),settled:row(r.row)}
});
const na=E.build(lt),ice=[0,20,40].map(charge=>row(E.point(na,6000,{heat:{charge}})));
const g=E.build(lt,['Stage 3 Camshafts','ECU Unlock / Reflash'],null,{map:'competition'}),varied=[];
for(const c of [na,g])for(const n of [1500,4500,6000,6500]){
 const a=E.point(c,n);varied.push([n,c.cam[0],a.breathe,a.mass,a.hp,a.ve])}
const kit2=E.run(lt,['14-71 Drag Blower']);const weak=kit2.rows.reduce((a,b)=>a.duty>b.duty?a:b);
const qu=E.run(lt,['Stage 2 Camshafts','Stage 2 Camshafts','Dominator ECU']);
const su=E.run(lt,['Stage 2 Camshafts','Dominator ECU']);
const ds=require(root+'/engine/cinder-durability.js').make(E);
const out={stocks,counts:[data.cars.length,data.engines.length,data.parts.length],probes:{a90:cases.map(o=>({peakHp:o.peakHp,peakTq:o.peakTq,atPeak:peek(o),at3500:row(o.rows.find(r=>r.n===3500))})),factoryPlus10:[test1.peakHp,test1.peakTq],times,ice,varied,weak:row(weak),duplicateCam:[su.redline,qu.redline],kitInvalid:kit.incompatible,kitSkipped:kit.unused,auto:E.CARS[lt].trans_type,gAuto:na.e.trans_type??null}};
console.log(JSON.stringify(out,(_k,x)=>typeof x==='number'?+x.toFixed(6):x));
