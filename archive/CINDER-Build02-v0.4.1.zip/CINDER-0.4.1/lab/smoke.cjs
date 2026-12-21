// Offline smoke test with minimal controls. Exercises the exact inline code, not rendering.
const vm=require('node:vm'),assert=require('node:assert/strict');
const html=require('fs').readFileSync(__dirname+'/../Cinder-Induction-Lab-v0.4.1.html','utf8');
const els={};
class Option {constructor(text,value){this.text=text;this.value=value}}
for(const [,id] of html.matchAll(/\bid=(\w+)/g))els[id]={style:{},value:'',selectedOptions:[{text:'Camaro'}],replaceChildren(...a){this.value=a[0].value},setAttribute(){}};
Object.assign(els,{marker:{setAttribute(){}}});
for(const [id,value] of Object.entries({ex:'stock',car:'chevrolet_camaro_ss_6th_gen_2016',map:'competition',fuel:'up',boost:'16',rate:1200,kind:'pull'}))els[id].value=value;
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
