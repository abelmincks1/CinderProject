// Independent comparison. Hold the kit and drive ratio constant between versions.
// Ratios avoid treating measured wheel horsepower as crank horsepower.
const D=require('../game/web/sim_lab/data.json'), fit=require('../game/web/sim_lab/engine');
const engines=['../backup_misc/engine-history/cinder-engine.v04-previous.js','../backup_misc/engine-history/cinder-engine.v041-previous.js'].map(x=>require(x).make(D,fit));
const C='chevrolet_camaro_ss_6th_gen_2016', M='ford_mustang_gt_s550_2018';
const P='P-1SC-1 Centrifugal', R='TVS 2650 Roots', T='W185AX 3.0L Twin-Screw', F='F-1X Centrifugal';
const cases=[
  ['Camaro P1', C,P,7.9,420,559],
  ['Camaro LT1 proxy', C,P,7,416.06,593.06],
  ['Mustang TVS', M,R,12,415,641],
  ['Mustang Whipple',M,T,11.5,423,755,true],
  ['Mustang P1X proxy',M,'D-1X Centrifugal',8.5,400,676],
  ['Mustang P1X low',M,'D-1X Centrifugal',7.6,400,676]
];
const pid=n=>D.parts.find(p=>p.id===n||p.name===n||(p.aliases&&p.aliases.includes(n)))?.id??n;
const support=['Dominator ECU','Race Fuel Pump','Big-Bore Injectors'];
function sample(E,car,kit,psi,exhaust=false,rate=1200){
 const parts=[kit,...support];
 if(!kit.includes('Nitrous'))parts.push('Air-to-Water Intercooler');
 if(exhaust)parts.push('Long-Tube Headers','Cat-Back Exhaust');
 const g=E.build(car,parts.map(pid),null,{map:'competition',nitrous_on:true});
 if(g.incompatible.length||g.unused.length)throw Error(JSON.stringify([g.incompatible,g.unused]));
 if(psi){ // Calibration rig only, no player part changes
   const k=g.blower,cent=k.charger_type==='centrifugal_front';
   const ref=k.stats.boost_psi_ref;
   g.driveMult=(psi/ref)**(cent ? .5 : 1/1.4);
 }
 const rows=E.ramp(g,{rate,start:1500,dt:.025,gear:2}).rows;
 const peak=rows.reduce((a,b)=>a.hp>b.hp?a:b);
 return {hp:peak.hp,rpm:peak.n,boost:Math.max(...rows.map(r=>r.psi)),psiAtHP:peak.psi,iat:peak.iat,drive:peak.driveLoss,guard:peak.guard.join('|')};
}
const round=n=>Math.round(n*10)/10;
if(require.main===module){
 console.log('External references | target | v0.4 | new | error % old -> new | measured sim max PSI');
 for(const [label,c,k,p,base,mod,ex] of cases) {
  const target=engines[0].profile(c).hp*mod/base;
  const [a,b]=engines.map(E=>sample(E,c,k,p,ex));
  console.log(label,...[target,a.hp,b.hp,(a.hp/target-1)*100,(b.hp/target-1)*100,b.boost].map(round));
 }
 for(const c of [C,M]){
 console.log(c,'| v0.4 | new | new + headers and cat-back | peak psi | drive hp | peak flags');
 for(const k of [P,F,T,R,'14-71 Drag Blower','Wet Nitrous 150 Shot']) {
 const [a,b]=engines.map(E=>sample(E,c,k));const x=sample(engines[1],c,k,null,true);
 console.log(k,...[a.hp,b.hp,x.hp,b.boost,b.drive].map(round),b.guard);
 }}
}
module.exports={sample,engines,cases,C,M,P,F,T,R};
