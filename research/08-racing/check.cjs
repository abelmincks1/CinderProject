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
// Interactive PCR driving session: tire temp, burnout, trees, fouls, tap-shift, manual+clutch, shift timing, wheelie bars.
{
 // 1. Tire temperature grip curve: optimal 75-105 C beats cold and overheated.
 assert(R.tireGripFactor(90)>R.tireGripFactor(30)&&R.tireGripFactor(90)>R.tireGripFactor(145));
 near(R.tireGripFactor(90),1.04,1e-6);

 // 2. Burnout heats tires while keeping distance at 0 ft and raising smoke.
 const bo=R.createSession(base,{controlMode:'tap',startPhase:'burnout'});
 const t0=bo.snapshot().tireTemp;
 for(let i=0;i<90;i++)bo.step(.05,{throttle:1});
 const afterBo=bo.snapshot();
 assert(afterBo.phase==='burnout'&&afterBo.feet===0&&afterBo.tireTemp>t0+20&&afterBo.smoke>.4&&afterBo.wheelAngle>10);

 // Helper to drive a full quarter-mile interactive session cleanly.
 function drivePass(cfg,opts){
  const s=R.createSession(cfg,opts);
  s.stage();
  s.startTree();
  const mode=opts.controlMode||'tap';
  const shiftAt=opts.shiftAt||s.chassis.autoShift;
  const rtTarget=opts.rtTarget??.04;
  let launched=false,snap=s.snapshot();
  for(let i=0;i<2000&&!snap.finished;i++){
   const isTree=snap.phase==='tree';
   const holdClutch=mode==='clutch'&&(isTree&&!launched);
   if(isTree&&!launched&&snap.treeTime>=snap.greenTime+rtTarget){
    launched=true;
    if(mode==='tap')s.shiftUp(false);
   }
   const clutchInput=mode==='clutch'&&!launched;
   snap=s.step(.02,{throttle:1,clutch:clutchInput,nitrous:!!opts.nitrous});
   if(snap.phase==='running'&&snap.gear<snap.maxGear&&snap.rpm>=shiftAt){
    s.shiftUp(opts.useClutchOnShift!==false);
   }
  }
  assert(snap.finished&&snap.result&&Number.isFinite(snap.result.et),'interactive pass did not finish');
  return snap.result;
 }

 // 3. Warm tires after burnout launch quicker (60 ft) than cold 30 C tires on factory Camaro SS.
 const cold=drivePass(base,{controlMode:'tap',tireTemp:30});
 const warm=drivePass(base,{controlMode:'tap',tireTemp:90});
 assert(warm.times[60]<cold.times[60],'warm 60ft '+warm.times[60]+' should beat cold '+cold.times[60]);
 assert(!warm.foul&&warm.reactionTime>=0&&warm.reactionTime<.08);

 // 4. Sportsman (1.5s) & Pro (0.4s) red-light foul detection.
 const foulPass=drivePass(base,{controlMode:'tap',treeMode:'pro',rtTarget:-.12});
 assert(foulPass.foul===true&&foulPass.reactionTime<0,'expected pro-tree red light foul');
 const proClean=drivePass(base,{controlMode:'tap',treeMode:'pro',rtTarget:.05});
 assert(proClean.foul===false&&proClean.reactionTime>=.04);

 // 5. Manual + Clutch mode works and no-clutch shifting on a manual gearbox grades 'grind'.
 const clutchClean=drivePass(base,{controlMode:'clutch',treeMode:'sportsman',tireTemp:90,useClutchOnShift:true});
 const clutchGrind=drivePass(base,{controlMode:'clutch',treeMode:'sportsman',tireTemp:90,useClutchOnShift:false});
 assert(clutchClean.shiftGrades.length>0&&!clutchClean.shiftGrades.includes('grind'));
 assert(clutchGrind.shiftGrades.includes('grind')&&clutchGrind.et>clutchClean.et,'grind should slow ET');

 // 6. Early shifting slows ET without altering steady dyno power.
 const early=drivePass(base,{controlMode:'tap',tireTemp:90,shiftAt:4200});
 assert(early.et>warm.et+.15,'early shift '+early.et+' should be slower than optimal '+warm.et);
 near(early.chassis.x.crankHp,warm.chassis.x.crankHp);
 near(early.chassis.x.wheelHp,warm.chassis.x.wheelHp);

 // 7. Wheelie bars cap chassis pitch on a slick-hooked high-power RWD launch.
 const highHp=fit(M.path(M.start(cam,null,'turbo')).config,'Drag Slicks');
 const noBars=drivePass(highHp,{controlMode:'tap',tireTemp:92,surface:'prepared'});
 const withBars=drivePass(fit(highHp,'Wheelie Bars'),{controlMode:'tap',tireTemp:92,surface:'prepared'});
 const maxPitchNo=Math.max(...noBars.rows.map(r=>r.pitchDeg));
 const maxPitchYes=Math.max(...withBars.rows.map(r=>r.pitchDeg));
 assert(maxPitchNo>maxPitchYes+.8,'wheelie bars should cap pitch: '+maxPitchYes.toFixed(2)+' vs '+maxPitchNo.toFixed(2));
 console.log('PASS interactive PCR session (burnout, tree/foul, tap+clutch, shifts, wheelie bars)',warm.et.toFixed(3),'s warm vs',cold.et.toFixed(3),'s cold · pitch',maxPitchNo.toFixed(1)+'° -> '+maxPitchYes.toFixed(1)+'°');

 // Branch 07. Compare complete timed runs, including launch and shift telemetry.
 const full='ecu_full_standalone_ecu',boostMap=[55,80,100,100],gearRatios=[3.6,2.6,1.95,1.55,1.2,1];
 const calibration={map:'manual',timing:-4,lambda:2,fuelMap:[0,1,2,3],sparkMap:[-2,-1,0,1],protect:false};
 const all={...calibration,gearRatios,finalDrive:4.3,boostMap,antiLag:true,flatShift:true,transbrake:true,tractionControl:100};
 function identical(a,b){
  assert.equal(a.et,b.et);assert.equal(a.trap,b.trap);assert.deepEqual(a.rows,b.rows);
 }
 const locked=R.run(base,{tune:all});
 identical(stock,locked);
 assert.deepEqual(locked.chassis.appliedTune.locked.slice().sort(),Object.keys(all).sort());
 identical(warm,drivePass({...base,tune:all},{tireTemp:90}));
 const factoryTurbo=M.start(sup,null,'factory');
 identical(R.run(factoryTurbo),R.run(factoryTurbo,{tune:all}));
 identical(R.run(fit(base,full)),R.run(fit(base,full),{tune:{antiLag:true,boostMap,transbrake:true,gearRatios:[NaN]}}));
 console.log('PASS 07-01 locked controls leave stock and incompatible race rows unchanged');

 const turbo=fit(highHp,full),strip={surface:'strip',tireTemp:90};
 const spinning=drivePass(turbo,strip),ramped=drivePass(turbo,{...strip,tune:{boostMap}});
 const controlled=drivePass(turbo,{...strip,tune:{tractionControl:100}});
 assert(spinning.chassis.canBoostByGear&&spinning.chassis.canTractionControl);
 assert(ramped.rows[0].psi<spinning.rows[0].psi);
 for(const v of [ramped,controlled]){
  assert(v.gripTime<spinning.gripTime&&v.times[60]<spinning.times[60]&&v.et<spinning.et);
  for(const r of v.rows)near(r.wheelHp,r.wheelTq*r.wheelRpm/5252);
 }
 assert(Math.max(...controlled.rows.map(r=>r.slipRatio))<.22);
 const fullPass=R.run(turbo),lateRamp=R.run(turbo,{tune:{boostMap:[100,100,100,40]}});
 assert.deepEqual(fullPass.rows.filter(r=>r.gear<4),lateRamp.rows.filter(r=>r.gear<4));
 for(const gear of [4,5]){
  const peak=v=>Math.max(...v.rows.filter(r=>r.gear===gear).map(r=>r.psi));
  assert(peak(lateRamp)>0&&peak(lateRamp)<peak(fullPass));
 }
 const tc=R.run(turbo,{tune:{tractionControl:100}});
 assert(tc.gripTime<fullPass.gripTime);
 identical(fullPass,R.run(turbo,{tune:{tractionControl:0,antiLag:false,flatShift:false}}));
 const times=v=>[v.gripTime,v.times[60],v.et].map(s=>s.toFixed(3)).join('/');
 console.log('PASS 07-03 interactive strip wheelspin/60ft/ET (s) full',times(spinning),'ramped',times(ramped),'TC',times(controlled));

 const big=fit(M.path(M.start(sup,null,'turbo')).config,full,'Drag Slicks');
 for(const run of [R.run,drivePass]){
  const off=run(big,{...strip,tune:{antiLag:false}}),on=run(big,{...strip,tune:{antiLag:true}});
  assert(on.chassis.canAntiLag&&on.rows[0].psi>off.rows[0].psi&&on.times[60]<off.times[60]);
  console.log('PASS 07-03 anti-lag',on.interactive?'interactive':'stream','launch psi',off.rows[0].psi.toFixed(2),'->',on.rows[0].psi.toFixed(2),'60ft',off.times[60].toFixed(3),'->',on.times[60].toFixed(3));
 }
 const auto=fit(base,full,'Transbrake Automatic'),plain=R.setup(auto);
 const braked=R.createSession(auto,{launch:plain.minShift,tune:{transbrake:true}});
 assert(plain.canTransbrake&&!plain.canFlatShift&&!R.setup(big).canTransbrake);
 assert(!R.setup(fit(base,'Transbrake Automatic')).canTransbrake);
 const plugIn=fit(big,'ecu_plug_in_standalone_ecu');
 assert(R.setup(plugIn).canBoostByGear&&!R.setup(plugIn).canAntiLag);
 identical(R.run(plugIn),R.run(plugIn,{tune:{antiLag:true}}));
 const staged=R.createSession(big,{tune:{antiLag:true}});
 for(let i=0;i<40;i++)staged.step(.05,{throttle:1});
 assert(staged.snapshot().flaming&&staged.snapshot().feet===0);
 near(braked.chassis.launchBonus,plain.launchBonus+.04);
 assert.equal(braked.chassis.maxLaunch,plain.minShift);
 assert.throws(()=>R.run(auto,{launch:plain.minShift}));
 for(let i=0;i<50;i++)braked.step(.05,{throttle:1});
 assert.equal(braked.snapshot().rpm,plain.minShift);assert.equal(braked.snapshot().feet,0);
 identical(R.run(auto),R.run(auto,{tune:{flatShift:true}}));
 const manual=R.run(big),flat=R.run(big,{tune:{flatShift:true}});
 assert(flat.chassis.canFlatShift);near(flat.chassis.shift,manual.chassis.shift*.82);
 const afterShift=v=>v.rows.find(r=>r.gear===2&&r.status!=='Shifting');
 assert(afterShift(flat).psi>afterShift(manual).psi);
 console.log('PASS 07-03 transbrake hold, gearbox gates and flat-shift boost retention');

 const drag=fit(base,'Drag Gear Set','Drag Slicks'),prepared={surface:'prepared'};
 const normal=R.run(drag,prepared),short=R.run(drag,{...prepared,tune:{gearRatios}});
 assert(short.chassis.canTuneGears&&!short.chassis.canTuneFinalDrive);
 assert.deepEqual(short.chassis.gears,gearRatios);
 assert(short.times[60]<normal.times[60]&&short.shifts.length>normal.shifts.length);
 for(const bad of [[],[3,2,2,1,.9,.8],[3,2,2.1,1,.9,.8],[6,2,1.5,1,.9,.8],[3,2,1.5,1,.9,.4],[3,2,1.5,1,.9,NaN]])
  assert.throws(()=>R.setup(drag,{tune:{gearRatios:bad}}),RangeError);
 for(const part of ['Limited-Slip Differential','Billet 9-Inch Rear End','Drag Final Drive']){
  const cfg=fit(base,part),ch=R.setup(cfg,{tune:{finalDrive:4.25}});
  assert(ch.canTuneFinalDrive&&ch.final===4.25);
  assert.throws(()=>R.setup(cfg,{tune:{finalDrive:5.6}}),RangeError);
 }
 assert.deepEqual(R.setup(turbo,{tune:{boostMap:[-5,40,80,130]}}).appliedTune.boostMap,[30,40,80,100]);
 for(const tune of [{boostMap:[50]},{boostMap:[30,40,50,Infinity]},{tractionControl:NaN},{antiLag:1},{fuelMap:[1]},{timing:NaN}])
  assert.throws(()=>R.setup(turbo,{tune}));
 console.log('PASS 07-04 custom gearing, final drive and validation, shifts',normal.shifts.length,'->',short.shifts.length);

 const kit=fit(M.start(cam,null,'turbo'),full,'ID2600-XDS Injectors','Dual Race Fuel Pumps');
 const cfg={...kit,mode:'override'},before=R.run(cfg),cached=M.solve(cfg),original=structuredClone(cached.g.tune);
 const tuned=R.run({...cfg,tune:{...calibration,timing:3}},{tune:{timing:calibration.timing}});
 const x=tuned.chassis.x;
 assert.notEqual(x.g,cached.g);assert.notEqual(x.crankHp,cached.crankHp);
 for(const key of Object.keys(calibration))assert.deepEqual(x.g.tune[key],calibration[key]);
 assert.deepEqual(x.o.rows,M.E.sweep(x.g,{rpm:x.rpm,load:x.load}).rows);
 const first=M.E.step(x.g,M.E.initialState(x.g),{rpm:tuned.launch,dt:.01,gear:1,load:x.load}).row;
 assert.equal(tuned.rows[0].crankTq,first.tq);assert.equal(tuned.rows[0].crankHp,first.hp);
 const unsafe={map:'manual',timing:6,protect:false};
 const guarded=R.setup(kit,{tune:unsafe}).x,override=R.setup(cfg,{tune:unsafe}).x;
 assert(guarded.w.use<=1&&guarded.load<M.solve(kit).load&&override.load===100&&override.w.use>1);
 assert.equal(guarded.hold,M.solve(kit).hold);
 assert(cached.creepPsi>0);
 const live=R.stream(cfg,{tune:{boostMap}});
 assert(live.next().value.psi<before.rows[0].psi);
 identical(before,R.run(cfg));live.return();
 R.run(cfg,{tune:{...calibration,boostMap,flatShift:true,antiLag:true}});
 assert.deepEqual(cached.g.tune,original);
 identical(before,R.run(cfg));
 console.log('PASS 07-02 dyno and race calibration, protected limits, override, interleaving and cache isolation');
}
