// Tests every catalog part on its own job. node audit.cjs [part] [of] > lines of JSON. merge: audit-report.cjs
const L=require('./impact.js'),M=require('./load.cjs')(L),D=M.D,Sim=require('../../game/web/sim_lab/engine.js')(D);
const [at,of]=[+process.argv[2]||0,+process.argv[3]||1];
const AE='toyota_sprinter_trueno_corolla_levin_ae86_1983',CAM='chevrolet_camaro_ss_6th_gen_2016',SUP='toyota_supra_turbo_a80_1993';
const base=[[CAM,null,'turbo'],[SUP,null,'turbo'],['honda_s2000_ap1_2000',null,'turbo'],['mazda_rx_7_fd3s_1993',null,'turbo'],[CAM,null,'centrifugal'],[CAM,null,'screw'],[CAM,null,'roots'],[CAM,null,'nitrous'],
 ['honda_s2000_ap1_2000',null,'na'],[CAM,null,'na'],['subaru_wrx_sti_gd_2004',null,'turbo'],['bmw_335i_e92_2007',null,'turbo'],['toyota_gr_supra_3_0_a90_2020',null,'turbo'],['chevrolet_camaro_z_28_1st_gen_1969',null,'na'],[AE,'eng_kaze_i6_3_0l_tt','turbo']]
 .map(([car,engine,kind])=>M.start(car,engine,kind)).filter(Boolean);
const big=(c,turbo,boost)=>({...M.swap(c,[M.id(turbo),M.id('4.5" Race Intercooler')]),boost});
base.push(big(base[0],'Pro Mod Billet Turbo',50),big(base[0],'8884 Pro Mod Turbo',35),big(base[1],'8884 Pro Mod Turbo',45),big(base[3],'8085 Sportsman Turbo',40));
for(const [car,engine] of [[CAM,null],[SUP,null],['honda_s2000_ap1_2000',null],['ford_mustang_gt_s550_2018',null],['mazda_rx_7_fd3s_1993',null],[AE,null],[AE,'eng_thunder_v8_6_2l_na']])base.push({car,engine,parts:[],boost:null,mode:'protected'});
// Parts that only matter while another limit is active are tested on supplied builds with that limit left in place.
const tuned=(c,...n)=>M.swap(c,['Terminator X Max ECU','ID2600-XDS Injectors','Dual Race Fuel Pumps',...n].map(M.id));
const LIFT={wastegate:M.without([...L.STRENGTH,'gate']),nitrous_controller:M.without(L.STRENGTH),boost_controller:M.without(['control'])};
const extra=[base[0],base[1],base[7],base[10],base[11]].flatMap(c=>[tuned(c),tuned(c,'Forged Rods','Forged Race Pistons','Forged Crankshaft','Closed-Deck Block')]);
const keyOf=Object.fromEntries(Object.entries(L.PARTS_OF).map(([k,s])=>[s,k]));
const CHASSIS=['weight_reduction','suspension','tire','wheel','final_drive','flywheel'];
const drop=(c,sub)=>({...c,parts:c.parts.filter(p=>M.byId[p].subcategory!==sub)});
const memo=new Map(),val=(c,lift)=>{const k=[c.car,c.engine,c.boost,[...c.parts].sort(),[...lift]].join('|');if(!memo.has(k)){const x=M.solve(c,lift);
  const lo=x.rows.filter(r=>r.n>=x.g.red*.35&&r.n<=x.g.red*.55);memo.set(k,{score:x.score,low:lo.reduce((a,r)=>a+r.hp,0)/lo.length,heat:M.heat(c,x).kept})}return memo.get(k)};
const et=(car,parts)=>Sim.run(car,parts);
const chassisCars=[[CAM,[]],[CAM,['7675 Billet Turbo','Dominator ECU','ID1700-XDS Injectors','Dual Race Fuel Pumps','Billet Rods','Billet Pistons','Sleeved Block','Billet Crankshaft','Race Multi-Disc Clutch','Drag Gear Set','Billet Axles','Billet 9-Inch Rear End'].map(M.id)],['honda_s2000_ap1_2000',[]],['subaru_wrx_sti_gd_2004',[]]];
D.parts.filter((_,i)=>i%of===at).forEach(p=>{
 const sub=p.subcategory,k=keyOf[sub];let best={v:0,job:'none'},step=null,where='';
 const see=(v,job,w)=>{if(v>best.v){best={v,job};where=w}};
 const own=(LIFT[sub]?[...base,...extra]:base).filter(c=>M.fits(drop(c,sub),p.id));
 // No test car takes it (factory part already as good): use the first cars that do.
 if(!own.length)for(const x of D.cars){if(own.length>5)break;if(x.engine_layout!=='Electric'&&M.fits({car:x.id,engine:null,parts:[]},p.id))own.push(...[M.start(x.id,null,'na'),M.start(x.id,null,'turbo')].filter(c=>c&&M.fits(drop(c,sub),p.id)))}
 for(const c0 of own){
  const c=drop(c0,sub),d=M.swap(c,[p.id]);if(!M.fits(c,p.id))continue;
  const lift=LIFT[sub]||(k?M.without([k,'gate']):M.all),a=val(c,lift),b=val(d,lift),w=M.code(c)+(c.parts[0]?' + '+M.byId[c.parts[0]].name:' stock');
  see(b.score/a.score-1,k||LIFT[sub]?'unlock':'power',w);if(!k)see(b.low/a.low-1,'low-rpm power',w);
  if(sub==='radiator'||sub==='intercooler'||sub==='methanol_system'){const h=q=>M.heat(q,M.solve(q,M.all)).kept;see(h(d)-h(c),'repeat pulls',w)}
  if(k){const under=D.parts.filter(q=>q.subcategory===sub&&q.tier<p.tier&&M.fits(c,q.id)).map(q=>val(M.swap(c,[q.id]),lift).score);
   if(under.length)step=Math.max(step??-1,b.score/Math.max(...under)-1)}
 }
 let dt=0;for(const [car,parts] of chassisCars){const bare=parts.filter(q=>M.byId[q].subcategory!==sub),a=et(car,bare),b=et(car,[...bare,p.id]);if(b.incompatible.length>a.incompatible.length||b.unused.length)continue;dt=Math.max(dt,a.et-b.et)}
 console.log(JSON.stringify({id:p.id,name:p.name,sub,tier:p.tier,price:p.price,job:best.job,gain:best.v,where,step,et:dt}));
});
