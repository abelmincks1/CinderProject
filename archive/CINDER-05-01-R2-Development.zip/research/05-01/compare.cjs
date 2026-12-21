// R2 verification runs. The model receives only builds, no rating, target result or previous curve.
const E=require('./model.js'),B=require('./baseline.json').stocks,R=require('./r1-traces.json'),assert=require('node:assert/strict');
const f=x=>+x.toFixed(3);
const compare=(rows,base)=>{
 const peak=k=>rows.reduce((a,z)=>z[k]>a[k]?z:a);
 const hp=peak('hp'),tq=peak('tq'),mae=base?.rows.reduce((a,x)=>a+Math.abs(rows.find(z=>z.n===x.n).tq-x.tq),0)/base?.rows.length;
 return {hp:f(hp.hp),rpm:f(hp.n),tq:f(tq.tq),t:f(tq.n),...(base?{mae:f(mae)}:{})};
};
const stock=B.map((s,i)=>{
 const r1=compare(R[i].rows,s),r2=compare(E.sweep(E.build(E.presets[i])).rows,s);
 assert(r2.mae<r1.mae);
 return {id:R[i].id,old:compare(s.rows),r1,r2};
});
const pull=c=>{
 const b=E.build(c),r=E.ramp(b),s=E.sweep(b);
 const top=r.rows.find(x=>x.hp===r.peakHp),x=E.compressors[b.c.sys][4]>0&&r.rows.find(x=>x.psi>=.95*b.c.target&&b.c.target>0);
 return {steady:compare(s.rows),timed:compare(r.rows),peakPsi:f(r.peakBoost),at95:x?Math.round(x.n):null,air:f(top.cfm),temp:f(top.iat),maxLoad:f(100*r.worst),wear:f(r.wear)};
};
const family={id:'lt1',sys:'large',target:15,cam:'sport',fuel:'e85',injector:2100,pump:825,hardware:'forged',ic:85,lambda:.84};
const tests={};
for(let cam of ['base','truck','sport','boost','race','roller'])tests['NA-'+cam]=pull({id:'lt1',cam});
for(let sys of ['billet','mid','six4','large','seven6','race'])tests['turbo-'+sys]=pull({...family,sys});
for(let p of [0,16,28,42])tests['pulley-'+p]=pull({id:'lsa',pulley:p,injector:1050,pump:450});
for(let k of ['standard','forged'])tests['block-'+k]=pull({...family,hardware:k});
assert(tests['block-standard'].wear>tests['block-forged'].wear);
assert.deepEqual(tests['block-standard'].timed,tests['block-forged'].timed);
const convergence=[];
for(const c of [family,{...family,id:'jz',target:25,taper:0},{...family,sys:'race',target:26,cam:'boost'}]){
 const b=E.build(c),r=E.ramp(b),steps=(r.rows.length-1)*2;
 let state=E.initialState(b),rows=[];
 for(let i=1;i<=steps;i++){
   const v=E.step(b,state,{rpm:1000+(b.c.red-1000)*i/steps,dt:r.duration/steps});
   state=v.state;rows.push(v.row)
 }
 const high=Math.max(...rows.map(x=>x.hp)),dpsi=Math.max(...r.rows.slice(1).map((x,i)=>Math.abs(x.psi-rows[i*2+1].psi)));
 convergence.push({id:b.c.id,sys:b.c.sys,peakHpDifference:f(high-r.peakHp),maxBoostDifference:f(dpsi)});
 assert(Math.abs(high-r.peakHp)<2&&dpsi<.5);
}
console.log(JSON.stringify({stock,tests,convergence},null,2));
