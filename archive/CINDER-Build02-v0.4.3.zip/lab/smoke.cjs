// Offline smoke test with minimal controls. Exercises the exact inline code, not rendering.
const vm=require('node:vm'),assert=require('node:assert/strict');
const html=require('fs').readFileSync(__dirname+'/../Cinder-Induction-Lab-v0.4.3.html','utf8');
const els={};
class Option {constructor(text,value){this.text=text;this.value=value}}
for(const [,id] of html.matchAll(/\bid=(\w+)/g))els[id]={style:{},value:'',selectedOptions:[{text:'Camaro'}],replaceChildren(...a){this.value=a[0].value},setAttribute(){}};
Object.assign(els,{marker:{setAttribute(){}},dMarker:{setAttribute(){}}});
for(const [id,value] of Object.entries({heat:20,hdr:'Tubular Turbo Manifold',down:'3.5" Catless Downpipe',gate:'MV-R 44 mm Wastegate',tail:'4" Turbo-Back Exhaust',ic:'auto',ex:'stock',car:'chevrolet_camaro_ss_6th_gen_2016',map:'competition',fuel:'up',boost:'16',rate:1200,kind:'pull'}))els[id].value=value;
const ctx=vm.createContext({console,Option,document:{getElementById:id=>els[id],querySelectorAll:()=>[]},cancelAnimationFrame(){}});
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(script,ctx);
function test(code){return vm.runInContext(code,ctx)}
assert(els.chart.innerHTML.includes('polyline'));
els.pin.onclick();
for(const mode of ['turbo','cent','pd','nit']){
  test("family('"+mode+"')");
  for(const cycle of ['pull','shift']){
    els.kind.value=cycle;test('calculate()');
    assert(test('run.top.hp>0 && run.rows.every(r=>Number.isFinite(r.hp))'));
    assert(!els.chart.innerHTML.includes('NaN'));
    if(cycle==='shift')assert(test('run.rows.some(r=>r.hp===0)'));
    console.log(mode,cycle,test('run.top.hp.toFixed(1)'),els.feedback.textContent);
  }
}
els.clear.onclick();
els.kind.value='pull';
test("family('pd')");
const factory=test('run.top.hp');
els.ex.value='street';test('calculate()');
assert(test('run.top.hp')>factory);
console.log('PASS independent exhaust selection');
els.ex.value='stock';
for(const mode of ['turbo','cent','pd','nit']){
  test("family('"+mode+"')");
  for(let j=0;j<4;j++){
    test('pickPanel('+j+')');
    els.branchScrub.value=45;
    els.branchScrub.oninput();
    assert.equal(els.scrub.value,45);
    assert(els.detailGraph.innerHTML.includes('polyline'));
    assert(!/NaN|undefined/.test(els.detailGraph.innerHTML+els.detailStats.innerHTML));
  }
  if(mode!=='nit'){
    const before=test('run.top.hp'),id=mode==='turbo'?'boost':'drive',old=els[id].value;
    els.scan.onclick();
    assert.equal(+test('run.top.hp'),before);
    assert.equal(els[id].value,old);
    assert(els.results.innerHTML.includes('Avg HP'));
    assert(!/NaN|undefined/.test(els.results.innerHTML));
  }
}
test("family('turbo')");
els.kit.value='Big Twin Turbo Kit';
els.car.value='honda_s2000_ap1_2000';els.car.onchange();
assert.equal(els.kit.value,'Small Billet Turbo');
assert(els.kitNotice.textContent.includes('does not fit'));
els.car.value='chevrolet_camaro_ss_6th_gen_2016';els.car.onchange();
els.boost.value=16;
els.boost.oninput();
els.pin.onclick();
els.boost.value=26;els.boost.oninput();
assert(test('run.top.hp>pin.top.hp'));
assert(els.compare.textContent.includes('Pinned'));
els.pin.onclick();
els.head.value='CNC Race Cylinder Head';
els.cam.value='Boost Camshaft';els.heat.value=60;
test('calculate()');
assert(els.compare.textContent.includes('CNC Race Cylinder Head'));
assert(test('run.rows.every(r=>r.iat>=60) && run.rows.some(r=>r.iat>60)'));
console.log('PASS all branch displays, linked time cursor, comparison sweeps, fitment switch and pinned changes');
test("family('cent')");
els.drive.value='Blower Pulley +42%';
els.balance.value='reference';test('calculate()');
const baseHP=test('run.top.hp');
els.balance.value='trial';test('calculate();scan()');
assert(Math.abs(test('run.top.hp')-baseHP*1.14)<1e-7);
assert(els.results.innerHTML.includes('+42%')&&els.results.innerHTML.includes('Wear')&&!els.results.innerHTML.includes('NaN'));
console.log('PASS +14% switch and pulley table');
