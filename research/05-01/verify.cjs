const E=require('./model.js'),assert=require('node:assert/strict'),B=require('./baseline.json'),fs=require('fs');
const compare=[],fmt=x=>+x.toFixed(3);let rows=0,res=0,peak=0;
function check(r){
 assert(r.loads.every(Number.isFinite)&&r.exposureRates.every(Number.isFinite));
 assert(r.releaseKW>=0&&r.releaseKW*.575+1e-8>=r.gross*.745699872);
 assert(r.peakBar>=0&&r.energy>=0&&r.bypass>=0&&r.bypass<=1);
 for(const [k,v] of Object.entries(r)) if(typeof v==='number')assert(Number.isFinite(v),k);
 assert(Math.abs(r.hp-r.tq*r.n/(745.699872*30/(Math.PI*1.355817948)))<1e-8);
 assert(Math.abs(r.hp-r.gross+r.pumping+r.belt+r.friction)<1e-8);
 assert(r.fuel<=r.demand+1e-7&&r.injDuty<=.90001&&r.pumpDuty<=1.00001);
 assert(r.gross<=r.chemical&&r.mass>0&&r.pressureUse>=0&&r.eta<=1&&r.cycle>0);
 assert(Math.abs(r.mass-r.cfm*101325/(287.05*293.15)*.028316846592*1000/60)<1e-7);
 assert(r.residualFlow<.01);res=Math.max(res,r.residualFlow);peak=Math.max(peak,r.hp);rows++;
}
// Skipping knock control never adds power, on any engine or air supply. Runs before the full grid.
let knocking=0;
for(const c of E.presets)for(const sys of ['na','oe','six4','large','race','screw','cent'])for(const target of [12,28]){
 const x={...c,sys,target,ambient:35,injector:1800,pump:660,taper:0},on=E.sweep(E.build(x)),off=E.sweep(E.build({...x,protection:false}));
 assert(off.peakHp<=on.peakHp+1e-9&&off.peakTq<=on.peakTq+1e-9);
 off.rows.forEach((r,j)=>{check(r);assert(r.hp<=on.rows[j].hp+1e-9);if(r.risk>1){knocking++;assert(r.hp<on.rows[j].hp)}});
}
assert(knocking>500);
for(const [i,c] of E.presets.entries()){
 const b=E.build(c),s=E.sweep(b),base=B.stocks[i],init=E.initialState(b),run=E.ramp(b,init);
 assert.deepStrictEqual(E.initialState(b),init);
 assert.deepStrictEqual(E.ramp(b),run);
 assert.deepStrictEqual(s,E.sweep(E.build({...c,factory_hp:5000,factory_torque_lbft:50,rarity:3})));
 assert.deepStrictEqual(s.rows.map(r=>r.hp),E.sweep(E.build({...c,hardware:'forged'})).rows.map(r=>r.hp));
 assert.deepStrictEqual(s.rows[1],E.point(b,1100,init));
 s.rows.concat(run.rows).forEach(check);
 compare.push({id:c.id,hp:fmt(s.peakHp),n:s.peakHpRpm,tq:fmt(s.peakTq),t:s.peakTqRpm,psi:fmt(s.peakBoost),oldHP:base?.hp??null,oldTQ:base?.tq??null,hpDelta:base?fmt((s.peakHp/base.hp-1)*100):null,tqDelta:base?fmt((s.peakTq/base.tq-1)*100):null,timed:fmt(run.peakHp)});
 for(let sys of Object.keys(E.compressors))for(let cam of Object.keys(E.profiles))for(let fuel of Object.keys(E.fuels)){
 const x=E.build({...c,sys,cam,fuel,target:24,ratio:3});E.sweep(x).rows.forEach(check)}
}
const p=E.presets[0],s=x=>E.sweep(E.build({...p,...x})),pk=s({});
assert(s({ambient:40}).peakHp<pk.peakHp);assert(s({baro:85}).peakHp<pk.peakHp);
assert(s({cam:'race'}).rows[5].tq<pk.rows[5].tq);assert(s({cam:'race'}).peakHp>pk.peakHp);
assert(s({sys:'large',target:26,injector:1800,pump:620}).worst>1);
assert(s({sys:'large',target:26,injector:1800,pump:620}).peakHp>s({sys:'large',target:26,injector:310,pump:190}).peakHp);
const t=E.build({...p,sys:'large',target:26,injector:1800,pump:620}),hot=E.ramp(t);
assert(hot.wear>0&&hot.state.core>p.ambient&&hot.state.coolant>88);
assert(E.cool(t,hot.state,60).core<hot.state.core);assert(E.ramp(t,hot.state).peakHp<hot.peakHp);
assert.throws(()=>E.build({...p,bore:NaN}));assert.throws(()=>E.point(t,0));
assert(compare.filter(a=>a.oldHP!==null).every(a=>Math.abs(a.hpDelta)<5&&Math.abs(a.tqDelta)<5));
console.table(compare);console.log({rows,res,peak});console.log('PASS • identities, finite output, rated-output independence, strength-only invariance, sessions, overload, limits, altitude, heat, cam and deterministic replay');
fs.writeFileSync('validation.json',JSON.stringify({compare,rows,res},null,2));
