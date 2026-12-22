const assert=require('node:assert/strict');
const {M,R}=require('./load.cjs');
const cam='chevrolet_camaro_ss_6th_gen_2016',sup='toyota_supra_turbo_a80_1993',bmw='bmw_335i_e92_2007';
const base=M.start(cam,null,'factory');
const fit=(c,...parts)=>M.swap(c,parts.map(M.id));
function near(a,b,tol=1e-7){assert(Math.abs(a-b)<tol,a+' vs '+b)}
function check(c,opts){
 const v=R.run(c,opts),x=M.solve(c);
 assert(Number.isFinite(v.et)&&v.et<40&&v.trap>0,c.car+' did not finish');
 assert.equal(v.chassis.x,x);
 for(const r of x.rows){
  near(r.crankHp,r.crankTq*r.n/5252);near(r.hp,r.tq*r.n/5252);
  near(r.wheelHp,r.hp*x.efficiency);
 }
 near(x.wheelHp,Math.max(...x.rows.map(r=>r.wheelHp)));
 let last=-1;
 for(const r of v.rows){
  assert(r.feet>=last&&Number.isFinite(r.psi)&&r.rpm<=x.rpm);
  last=r.feet;
  near(r.crankHp,r.crankTq*r.rpm/5252);
  near(r.wheelHp,r.wheelTq*r.wheelRpm/5252);
  assert(r.wheelHp<=r.crankHp+.01&&r.cappedTq<=x.hold);
  if(r.status==='Shifting')assert.equal(r.force,0);
 }
 for(const event of v.shifts)assert(event.to<event.from);
 near(v.trap,66*.3048/(v.et-v.times[1254])/.44704);
 near(v.trap,66*.3048/(v.rawEt-v.rawTimes[1254])/.44704);
 assert(v.rollout>0&&v.rollout<v.rawTimes[60]);
 near(v.et,v.rawEt-v.rollout);
 near(v.times[60],v.rawTimes[60]-v.rollout);
 if(v.zero60!=null)near(v.zero60,v.rawZero60-v.rollout);
 near(v.rows.at(-1).feet,1320);near(v.rows.at(-1).time,v.rawEt);
 const times=Object.values(v.times),rawTimes=Object.values(v.rawTimes);
 assert(times.length===7&&times.every((t,i)=>!i||t>times[i-1]));
 assert(rawTimes.length===7&&rawTimes.every((t,i)=>!i||t>rawTimes[i-1]));
 return v;
}
const stock=check(base),lsd=check(fit(base,'Limited-Slip Differential')),fly=check(fit(base,'Lightweight Flywheel'));
assert.deepEqual(stock.rows,R.run(base).rows);
near(stock.et,check(base,{dt:.005}).et,.04);
for(const v of [fly,lsd]){
 near(v.chassis.x.crankHp,stock.chassis.x.crankHp);
 near(v.chassis.x.wheelHp,stock.chassis.x.wheelHp);
 assert(v.et<stock.et);
}
assert(fly.chassis.crankI<stock.chassis.crankI);
assert(lsd.times[60]<stock.times[60]);
assert(check(base,{surface:'street'}).times[60]>check(base,{surface:'prepared'}).times[60]);
assert(check(fit(base,'Drag Final Drive')).shifts.length>stock.shifts.length);
const set=fit(base,'Race Multi-Disc Clutch','Drag Gear Set','Limited-Slip Differential','Billet Axles');
const a=check(set),b=check({...set,sets:false});
assert(a.shifts[0].to/a.shifts[0].from>b.shifts[0].to/b.shifts[0].from);
assert(a.chassis.x.drive.diff>b.chassis.x.drive.diff);
const cool=fit(M.start(sup,null,'turbo'),'Dual Radiator Kit');
assert(check(cool).chassis.x.g.buffs.cooling>1);
assert(M.heat(cool).kept>=M.heat({...cool,sets:false}).kept);
const swap=fit(M.start('toyota_sprinter_trueno_corolla_levin_ae86_1983','eng_thunder_v8_6_2l_na','factory'),'Race Multi-Disc Clutch','Drag Gear Set','Billet Axles');
const low=check(swap),high=check(fit(swap,'Limited-Slip Differential'));
near(low.chassis.x.crankHp,high.chassis.x.crankHp);assert(low.chassis.x.wheelHp<high.chassis.x.wheelHp&&low.capTime>0);
assert.throws(()=>R.run(fit(base,'AWD Torque Splitter')));
assert.throws(()=>R.run(fit(base,'Transbrake Automatic','Lightweight Flywheel')));
assert.throws(()=>R.run({...base,parts:['__proto__']}));
assert.throws(()=>R.run(base,{shiftAt:100}));
console.log('PASS dyno, time step, split interpolation, gearing, grip, flywheel, both sets, swap caps, validation');
for(const car of [cam,sup,bmw,'mazda_rx_7_fd3s_1993']){
 const c=M.path(M.start(car,null,'turbo')).config,v=check(c);
 console.log(car,Math.round(v.chassis.x.crankHp),'hp',v.et.toFixed(3),v.trap.toFixed(1),'mph',v.peakLoad.toFixed(3),'load');
}
for(const kind of ['screw','centrifugal','roots','nitrous'])check(M.start(cam,null,kind));
let n=0;
for(const car of M.D.cars.filter(car=>car.engine_layout!=='Electric')){
 const c=M.start(car.id,null,'factory');
 for(const [name,ok] of [['AWD Torque Splitter',car.drivetrain.startsWith('AWD')],['Billet 9-Inch Rear End',car.drivetrain.startsWith('RWD')],['Lightweight Flywheel',car.trans_type==='manual']]){
  assert.equal(M.fits(c,M.id(name)),ok,car.id+name);
 }
 check(c);n++;
}
console.log('PASS',n,'combustion cars, compatible drivetrain layouts and every induction type');
// Live race tracks wastegate overshoot boost and load without rewarding creep with free power or ET.
{
 const creepBuild={...fit(M.start(cam,null,'turbo'),'ID2600-XDS Injectors','Dual Race Fuel Pumps','Terminator X Max ECU'),boost:20,mode:'override'};
 const fixedGate=fit(creepBuild,'60mm External Wastegate');
 const x=M.solve(creepBuild),v=check(creepBuild),vFixed=check(fixedGate);
 const peakPsi=Math.max(...v.rows.map(r=>r.psi));
 assert(x.creepPsi>1&&peakPsi>=x.effectiveBoost-1,'overshoot psi '+peakPsi+' vs '+x.effectiveBoost);
 assert(v.peakLoad>vFixed.peakLoad+.1,'overshoot load '+v.peakLoad+' vs '+vFixed.peakLoad);
 assert(vFixed.et<=v.et+.05,'larger wastegate should not be slower than creeping build '+vFixed.et+' vs '+v.et);
 console.log('PASS live race wastegate overshoot',peakPsi.toFixed(1),'psi,',Math.round(v.peakLoad*100)+'% load');
}
