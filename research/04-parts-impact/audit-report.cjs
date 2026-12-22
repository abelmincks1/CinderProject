// node audit-report.cjs file... : pass if 3% on its own job, or 0.05 s in the quarter mile.
const fs=require('fs');const r=process.argv.slice(2).flatMap(f=>fs.readFileSync(f,'utf8').trim().split('\n').map(JSON.parse));
const ok=x=>x.gain>=.03||x.et>=.05,by={};for(const x of r)(by[x.sub]??=[]).push(x);
console.log(`${r.filter(ok).length} of ${r.length} parts pass\n`);
console.log('| Category | Pass | Best effect | Parts that fail |\n|---|---|---|---|');
for(const [s,l] of Object.entries(by).sort((a,b)=>a[0].localeCompare(b[0]))){const t=l.reduce((a,x)=>x.gain>a.gain?x:a),e=Math.max(...l.map(x=>x.et));
 console.log(`| ${s.replace(/_/g,' ')} | ${l.filter(ok).length}/${l.length} | ${t.gain>.001?`+${(t.gain*100).toFixed(0)}% ${t.job}`:''}${e>=.01?` ${e.toFixed(2)} s`:''} | ${l.filter(x=>!ok(x)).map(x=>`${x.name} (${(x.gain*100).toFixed(1)}%)`).join(', ')} |`)}
const flat=r.filter(x=>x.step!==null&&x.step<.01);console.log('\nNo stronger than the tier below: '+(flat.map(x=>x.name).join(', ')||'none'));
