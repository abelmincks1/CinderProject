// Reports factory passes against published tests. It never tunes the model and
// exits 0 on a miss. Rollout: a strip clock starts after about 1 ft of movement.
const {M,R}=require('./load.cjs'),{cars}=require('./slips.json');
const mid=(refs,key)=>{const a=refs.map(r=>r[key]).filter(x=>x!=null);return a.length?(Math.min(...a)+Math.max(...a))/2:null};
const gap=(x,ref)=>ref==null?'  n/a':(x-ref>=0?'+':'')+(x-ref).toFixed(2);
const sum={raw:[],et:[],mph:[],zero60:[]};
console.log('Gaps are model minus the middle of the published range.');
console.log('car'.padEnd(34),'raw ET  ET-1ft    gap | trap     gap | 0-60-1ft  gap');
for(const [id,refs] of Object.entries(cars)){
 const v=R.run(M.start(id,null,'factory')),i=v.rows.findIndex(r=>r.feet>=1),a=v.rows[i-1],b=v.rows[i];
 const out=a.time+(b.time-a.time)*(1-a.feet)/(b.feet-a.feet);
 const got={raw:v.et,et:v.et-out,mph:v.trap,zero60:v.zero60-out};
 for(const key in sum){const ref=mid(refs,key==='raw'?'et':key);if(ref!=null)sum[key].push(got[key]-ref)}
 console.log(id.padEnd(34),got.raw.toFixed(2),' ',got.et.toFixed(2),' ',gap(got.et,mid(refs,'et')),'|',got.mph.toFixed(1),gap(got.mph,mid(refs,'mph')),'|',got.zero60.toFixed(2),'  ',gap(got.zero60,mid(refs,'zero60')));
}
for(const [key,a] of Object.entries(sum))console.log(key.padEnd(7),'mean gap',(a.reduce((s,x)=>s+x,0)/a.length).toFixed(2),'mean absolute',(a.reduce((s,x)=>s+Math.abs(x),0)/a.length).toFixed(2),'n',a.length);
