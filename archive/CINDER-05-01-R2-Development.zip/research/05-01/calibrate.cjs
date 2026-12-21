const E=require(process.argv[2]||'./model.js'),fs=require('fs'),base=require('./baseline.json').stocks,B=require('./benchmarks.json'),fixtures=require('./fixtures.json');
const f=x=>+x.toFixed(2),delta=(s,b)=>f(100*(s/b-1)),peak=(rows,k)=>rows.reduce((a,b)=>a[k]>=b[k]?a:b).n;
const res={stock:[],modified:[]};
for(let [i,p] of E.presets.entries()){
 const b=base[i],s=E.sweep(E.build(p)),t=s.rows.find(r=>r.n===s.peakHpRpm);
 const a={id:p.id,hp:f(s.peakHp),n:s.peakHpRpm,tq:f(s.peakTq),t:s.peakTqRpm,psi:f(s.peakBoost)};
 if(b){
 const errors=s.rows.flatMap(r=>b.rows.filter(o=>o.n===r.n).map(o=>Math.abs(r.tq-o.tq)));
 Object.assign(a,{hpErr:delta(s.peakHp,b.hp),tqErr:delta(s.peakTq,b.tq),dn:a.n-peak(b.rows,'hp'),dt:a.t-peak(b.rows,'tq'),mae:f(errors.reduce((x,y)=>x+y)/errors.length)});
 }
 res.stock.push(a);
 console.log([a.id,a.hp,a.n,a.tq,a.t,a.psi,a.hpErr,a.tqErr,a.dn,a.dt,a.mae,'@P',f(t.ve),f(t.psi),f(t.retard),f(t.pumping),f(t.belt),f(t.fuelUse)].join(' '));
}
for(let [i,c] of fixtures.entries()){
 const target=B[i].target;
 if(!c){res.modified.push({idx:i+1,target,hp:null});continue}
 const s=E.sweep(E.build(c)),t=s.rows.find(r=>r.n===s.peakHpRpm);
 const a={idx:i+1,id:c.id,target,hp:f(s.peakHp),n:s.peakHpRpm,err:delta(s.peakHp,target),psi:f(s.peakBoost)};
 res.modified.push(a); console.log(...Object.values(a),'@P',f(t.ve),f(t.psi),f(t.retard),f(t.pumping),f(t.belt),f(t.fuelUse));
}
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(res,null,2)+'\n');
