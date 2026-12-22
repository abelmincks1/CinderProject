const data=require('../game/web/sim_lab/data.json'),fit=require('../game/web/sim_lab/engine');
const cam='chevrolet_camaro_ss_6th_gen_2016', mustang='ford_mustang_gt_s550_2018';
const engines=['../backup_misc/engine-history/cinder-engine.v041-previous.js','./cinder-engine.js'].map(x=>require(x).make(data,fit));
const pid=n=>data.parts.find(p=>p.id===n||p.name===n||(p.aliases&&p.aliases.includes(n)))?.id??n;
const turboKit=['3.5" Front-Mount Intercooler','Tubular Turbo Manifold','3.5" Catless Downpipe','MV-R 44 mm Wastegate','4" Turbo-Back Exhaust'];
const build=(E,car,kit,boost,parts=[],tune={})=>E.build(car,[kit,'Dominator ECU','Race Fuel Pump','Big-Bore Injectors',...kit.includes('Turbo')?turboKit:['Air-to-Water Intercooler'],...parts].map(pid),null,{map:'competition',boost,...tune});
const pull=(E,...args)=>E.ramp(build(E,...args),{rate:1200,start:1500,gear:2,dt:.025}).rows;
const peak=(a,k)=>a.reduce((b,r)=>r[k]>b[k]?r:b);
const kits=['Small Billet Turbo','W185AX 3.0L Twin-Screw','F-1X Centrifugal','P-1SC-1 Centrifugal','TVS 2650 Roots'];
if(require.main===module)for(const c of [cam,mustang]) for(const k of kits){
console.log(c.slice(0,4),k,'| target or drive | peak HP, torque, peak psi, psi at HP peak, peak mass g/s');
for(const v of k===kits[0]?[5,10,16,20,26]:[0,8,16]){
const args=[c,k,k===kits[0]?v:16,k===kits[0]||!v?[]:['Blower Pulley +'+v+'%']];
console.log(v,engines.map(E=>{const a=pull(E,...args),r=peak(a,'hp');return [r.hp,peak(a,'tq').tq,peak(a,'psi').psi,r.psi,peak(a,'mass').mass].map(x=>x.toFixed(1)).join(' ')}).join(' -> '))
}}
module.exports={data,engines,build,pull,peak,kits,cam,mustang};
