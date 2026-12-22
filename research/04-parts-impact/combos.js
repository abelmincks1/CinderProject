/* Platform combos: well-known part recipes. Research only. Equip the whole recipe for a small bonus.
   m: engine codes. on: induction it needs. slots: [label, subcategories, name test, lowest tier].
   checked: a source describes this approach for this platform. The others are common practice, not looked up. */
const ComboLab=(()=>{
'use strict';
const BOOSTCAM=/Boost/,NACAM=/^(?!.*(Boost|Nitrous|Truck))/,NAPISTON=/NA|Forged|Billet/;
const s={
 turbo:['Turbo',['single_turbo','multi_turbo'],null,1],single:['Single turbo',['single_turbo'],null,1],blower:['Supercharger',['supercharger_kit'],null,1],pulley:['Smaller pulley',['blower_pulley'],null,1],
 man:['Turbo header',['turbo_manifold'],null,2],down:['Downpipe',['downpipe'],null,3],exh:['Exhaust',['exhaust_system'],null,2],cooler:['Intercooler',['intercooler'],null,2],
 inj:['Injectors',['injectors'],null,2],pump:['Fuel pump',['fuel_pump'],null,1],fuel:['E85 or race fuel',['fuel_type_kit'],/E85|Race Gas|E98/,2],ecu:['ECU',['ecu'],null,2],
 pistons:['Forged pistons',['pistons'],/Forged|Billet/,2],rods:['Forged rods',['connecting_rods'],null,2],crank:['Stronger crank',['crankshaft'],null,2],
 bcam:['Boost cam',['camshaft'],BOOSTCAM,1],cam:['Cam',['camshaft'],NACAM,2],head:['Ported heads',['cylinder_head'],null,2],header:['Headers',['header'],null,2],intake:['Intake manifold',['intake_manifold'],null,2],
 air:['Intake',['air_intake'],null,2],tb:['Throttle body',['throttle_body'],null,2],hicomp:['High-compression pistons',['pistons'],NAPISTON,2],gate:['Wastegate',['wastegate'],null,2],
 seals:['Apex seals',['apex_seals'],null,2],port:['Porting',['rotary_port_apex'],null,1],dowel:['Dowelled housings',['rotary_housing'],null,2],
 shot:['Nitrous kit',['nitrous_system'],null,1],ctrl:['Nitrous controller',['nitrous_controller'],null,1],bottle:['Bottle support',['nitrous_support'],null,1],clutch:['Clutch',['clutch'],null,2]
};
const pick=k=>k.split(' ').map(x=>s[x]||(()=>{throw Error('slot '+x)})());
const C=(key,name,m,on,slots,size,why,url)=>({key,name,m,on,slots:pick(slots),size,why,url:url||null,checked:!!url});
const OLD=/^(LS6 454|440|302|5\.0 HO|SBC)/;
const LIST=[
 // Ford modular
 C('coyote_blower','Coyote boost and fuel',/^(Coyote|5\.2 (Voodoo|Predator)|Voodoo|5\.4 SC)/,'blower','blower inj pump fuel ecu',.04,'The stock Coyote long-block takes a lot of boost. The factory fuel system runs out first, so the classic recipe is a blower, big injectors, pumps and E85.','https://www.fordmuscle.com/?p=894926'),
 C('coyote_turbo','Coyote turbo and fuel',/^(Coyote|5\.2 (Voodoo|Predator)|Voodoo|5\.4 SC)/,'turbo','turbo man inj pump fuel ecu',.04,'Same idea as the blower cars: boost plus the fuel to feed it.','https://www.enginelabs.com/?p=238508'),
 C('coyote_na','Coyote bolt-ons and E85',/^(Coyote|5\.2 Voodoo|Voodoo)/,'na','intake tb header fuel ecu',.05,'Four-cam heads already flow well, so intake manifold, long tubes and E85 come before cams.'),
 // Old V8s before LS so the 454 LS6 is not read as a modern LS6
 C('old_na','Classic heads, cam and intake',OLD,'na','head cam intake header',.05,'The original hot-rod recipe: a matched top end and long tubes.'),
 C('old_blower','Street blower V8',OLD,'blower','blower bcam head header inj pump',.04,'Blower with a mild boost cam, better heads and enough fuel.'),
 // GM LS and LT
 C('ls_na','LS heads, cam and intake',/^(LS|LT)/,'na','head cam intake header ecu',.06,'Matched heads, cam, intake and long tubes. Tuners and dyno tests report about 100 to 150 hp from this package.','https://holley.com/blog/post/ls_motor_dyno_test_do_normal_bolt-ons_matter_with_a_turbo_/'),
 C('ls_blower','LS blower and cam',/^(LS|LT)/,'blower','blower bcam header inj pump',.04,'Blower cam, long tubes and fuel.'),
 C('ls_turbo','Turbo LS',/^(LS|LT)/,'turbo','turbo man bcam inj pump fuel',.04,'Turbo cam, flipped or forward-facing headers and a big fuel system.'),
 // Mopar
 C('hemi_blower','HEMI pulley and fuel',/Hellcat|HEMI/,'blower','blower pulley inj pump fuel',.04,'Hellcat owners fit a smaller pulley, bigger injectors, more pump and E85.','https://nationalspeedinc.com/?p=16349'),
 // BMW
 C('bmw_i6','BMW top-mount build',/^(N54|B58|S55|S58)/,'turbo','single man inj pump rods pistons',.04,'Top-mount single, extra fuel, then forged rods and pistons because the stock rods bend.','https://palenonperformance.com/blogs/news/building-a-reliable-900hp-bmw-n54-or-n55-engine'),
 C('bmw_fbo','BMW full bolt-on',/^(N54|B58|S55|S58)/,'factory','air down cooler fuel ecu',.04,'Intake, downpipes, intercooler, ethanol blend and a flash on the factory turbos.'),
 C('bmw_na','BMW M all-motor',/^(S14|S50|S54|S65|S62|M10)/,'na','cam intake header air ecu',.05,'Cams, a big plenum or individual throttles, a stepped header and a tune.'),
 // Japanese sixes
 C('jz_single','JZ single conversion',/^[12]JZ/,'turbo','single man down inj pump fuel ecu',.04,'Twins off, big single on, with injectors and pump. The stock bottom end stays until later.','https://www.fastcar.co.uk/tuning/how-to-tune-a-toyota-2jz-gte-engine/'),
 C('rb_single','RB single and strong bottom end',/^RB/,'turbo','single man inj pump pistons rods crank',.05,'Single conversion with a prepared crank and forged pistons and rods.'),
 C('barra_turbo','Barra turbo and fuel',/^Barra/,'turbo','single down cooler inj pump rods',.04,'Bigger turbo and fuel, then rods.'),
 // Japanese fours
 C('evo_4g63','4G63 cams, turbo and E85',/^(4G63|4B11)/,'turbo','turbo bcam man inj pump fuel',.04,'Cams help even with the factory turbo, and E85 needs much bigger injectors.','https://dsportmag.com/the-tech/showcase/camshafts-mitsubishi-4g63-evo/engine-build/'),
 C('sr20','SR20 turbo and cams',/^(SR20|3S-GTE)/,'turbo','turbo man bcam inj pump ecu',.04,'Tubular manifold, bigger turbo, cams and fuel.'),
 C('ej_build','EJ forged pistons and header',/^EJ/,'turbo','turbo man down gate inj pump pistons',.04,'Cast pistons are the weak point, so forged pistons join the header, downpipe, external gate and fuel.','https://crawfordperformance.com/blogs/news/ej257-400whp-engine'),
 C('honda_na','Honda all-motor',/^(B1[68]|F20C|K2[04]|C30A|J35|Busa|4A-GE|3S-GE|B6ZE)/,'na','cam hicomp intake header ecu',.06,'High-lift cams, high compression, a short-runner intake and a tuned header.','https://www.drifted.com/?p=45592'),
 C('honda_turbo','Honda turbo and internals',/^(B1[68]|F20C|K2[04]|C30A|J35|Busa)/,'turbo','turbo man inj pump pistons rods',.04,'Turbo, fuel and forged internals inside a small, high-revving engine.'),
 // Nissan V6
 C('gtr_fbo','GT-R full bolt-on and E85',/^(VR38|VR30)/,'factory','air down inj pump fuel ecu',.05,'Intakes, downpipes, injectors, pumps and E85 on the factory turbos.','https://jspec-garage.com/blogs/jdm-build-guides/nissan-gt-r-r35-vr38dett-build-guide'),
 C('gtr_built','GT-R turbos and rods',/^(VR38|VR30)/,'turbo','turbo down inj pump fuel rods',.04,'The stock rods bend first, so bigger turbos come with forged rods.','https://jspec-garage.com/blogs/jdm-build-guides/nissan-gt-r-r35-vr38dett-build-guide'),
 C('vq_na','VQ breathing kit',/^VQ/,'na','intake header exh air ecu',.05,'Plenum, long tubes, intakes and exhaust.'),
 // Europe
 C('vag_fbo','Turbo bolt-on and flash',/^(EA888|DAZA|2\.7T|4\.0 TFSI|K20C|F4Rt|EcoBoost|M133|MZR|Duratec|1\.4|G16E|FA24F)/,'factory','air down cooler fuel ecu',.04,'Intake, downpipe, intercooler, ethanol blend and a flash.'),
 C('flat6_na','Flat-six breathing kit',/^(MA1\.7|911|M97)/,'na','header exh air tb ecu',.05,'Race headers, exhaust, intake and throttle body on a high-revving flat six.'),
 // Rotary
 C('rotary_factory','13B factory-turbo rebuild',/^13B/,'factory','seals dowel pump ecu',.03,'Keep the factory turbo. Pair stronger seals and housing dowels with a fuel pump and ECU for a street rebuild.'),
 C('rotary_street','Rotary street-port single',/^(13B|26B)/,'turbo','single man port inj pump seals',.05,'Street port, single turbo, plenty of fuel and stronger seals. Fuel comes first because lean running kills seals.','https://jspec-garage.com/blogs/jdm-build-guides/fd-rx7-13b-rew-engine-parts-everything-you-need-for-a-reliable-build'),
 C('rotary_na','Rotary ported all-motor',/^(13B|26B)/,'na','port header exh air ecu',.06,'Porting and a long-primary exhaust matter more on a rotary than on any piston engine.','https://engineswapdepot.com/?p=86992'),
 // Diesel
 C('cummins','Cummins turbo and fuel',/^6BT/,'turbo','turbo man inj pump down',.04,'More air and much more fuel.'),
 // Fallbacks, used only when no recipe above fits this engine and induction
 C('any_turbo','Big turbo package',/./,'turbo','turbo man down inj pump ecu',.03,'A matched turbo, hot side and fuel system.'),
 C('any_factory','Turbo bolt-on package',/./,'factory','air down cooler ecu',.03,'Intake, downpipe, intercooler and tune.'),
 C('any_blower','Blower package',/./,'blower','blower header inj pump ecu',.03,'Blower, headers and fuel.'),
 C('any_na','All-motor package',/./,'na','cam intake header ecu',.04,'Cam, intake, headers and tune.'),
 C('any_nitrous','Nitrous package',/./,'nitrous','shot ctrl bottle pump',.05,'A controller, steady bottle pressure and enough fuel for the shot.')
];
// Recipes for this engine and induction; the general ones only when nothing specific exists.
const platform=code=>LIST.filter(c=>!c.key.startsWith('any_')&&(OLD.test(code)?c.m===OLD:c.m.test(code)));
const find=(code,on)=>{const own=platform(code).filter(c=>c.on===on);return own.length?own:LIST.filter(c=>c.key==='any_'+on)};
return {LIST,find,platform};
})();
if(typeof module!=='undefined')module.exports=ComboLab;
