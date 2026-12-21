let E=require('./model.js');
let seed=28184,rand=()=>((seed=seed*16807%2147483647)/2147483647),p=a=>a[Math.floor(rand()*a.length)],span=(a,b)=>a+(b-a)*rand();
let worst=[],maxratio=0,nan=0;
for(let i=0;i<10000;i++){
 let b=E.build({...p(E.presets),bore:span(75,112),stroke:span(70,115),cr:span(7.5,14),advance:span(-10,10),head:span(70,135),length:span(180,540),exhaust:span(60,160),sys:p(Object.keys(E.compressors)),cam:p(Object.keys(E.profiles)),fuel:p(Object.keys(E.fuels)),target:span(0,44),load:span(30,100),ratio:span(1.2,3.8),housing:span(.55,1.25),pulley:p([0,4,16,28,42]),ic:span(0,95),red:9800,ambient:span(-5,45),baro:span(75,105),lambda:span(.7,1.1),wall:span(10,32),injector:span(200,2600),pump:span(130,850)});
 let n=span(1000,9800),r=E.point(b,n,{...E.initialState(b),shaft:rand()},p([0,.02,.1]));
 if(r.residualFlow>.01)worst.push([r.residualFlow,b.c.sys,r.psi,n]);
 if(E.compressors[b.c.sys][4])maxratio=Math.max(maxratio,r.ratio);
 if(Object.values(r).some(x=>typeof x==='number'&&!Number.isFinite(x)))nan++;
}
console.log({maxratio,nan,worst:worst.length},worst.sort((a,b)=>b[0]-a[0]).slice(0,6));
require('node:assert/strict')(nan===0&&worst.length===0&&maxratio<=1.00000001);
