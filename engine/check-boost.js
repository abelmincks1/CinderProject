// Proxy for the 6.0 L LQ4 dyno series. Compare RATIOS because the 6.2 L baseline differs.
const {C,engines}=require('./calibrate-induction');
const E=engines[1];
const parts=['Dominator ECU','ID2600-XDS Injectors','Mechanical Drag Fuel Pump','116 Oxygenated Race Gas','CNC Race Cylinder Head','Stage 3 Camshafts','Hi-Ram LS Intake'];
let base;
console.log('Big twin turbo proxy | psi | source hp | sim hp | error in boosted/NA ratio (%)');
for(const [boost,actual] of [[0,529],[10.8,914],[12.9,974],[14.6,1054],[20,1277],[25.3,1435]]){
 const kit=boost?['Race Ice-Box Intercooler','Big Twin Turbo Kit','Race Turbo Manifold','4" Catless Downpipe','4" Turbo-Back Exhaust','60mm External Wastegate']:['Long-Tube Headers','Titanium Race Exhaust'];
 const g=E.build(C,[...parts,...kit], 'eng_thunder_v8_6_2l_na',{boost,map:'competition'});
 const o=E.sweep(g);
 if(o.unused.length || o.incompatible.length)throw Error('Inactive fixture parts');
 if(!boost)base=o.peakHp;
 console.log(boost,actual,o.peakHp.toFixed(1),((o.peakHp/base/(actual/529)-1)*100).toFixed(1));
}
const setup=['Dominator ECU','Race Fuel Pump','Big-Bore Injectors'];
const off=E.run(C,setup,null,{map:'competition'});
const on=E.run(C,[...setup,'Wet Nitrous 100 Shot'],null,{map:'competition',nitrous_on:true});
console.log('LT1 wet 100 | measured steady gain 100 hp | sim peak gain', (on.peakHp-off.peakHp).toFixed(1));
