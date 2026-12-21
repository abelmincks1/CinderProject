const S=require('./engine.js')(require('./data.json'));const cases=require('./cases.json');
let bad=0;
for(const c of cases){const r=S.run(c.car,c.parts,c.engine,c.tune);const e=c.exp;
 for(const k of ['peak_hp','peak_tq','rating','weight_lb','peak_hp_rpm']){if(Math.abs(r[k]-e[k])>(k==='peak_hp'||k==='peak_tq'?1:0)){bad++;console.log('DIFF',k,r[k],e[k],c.car,c.parts.length);break}}
 if(Math.abs(r.et-e.et)>0.02){bad++;console.log('ET',r.et,e.et)}
 if(r.weakest!==e.weakest){bad++;console.log('weak',r.weakest,e.weakest)}
 if(JSON.stringify(r.flags)!==JSON.stringify(e.flags)){bad++;console.log('flags',r.flags,e.flags)}
 if(JSON.stringify(r.locked)!==JSON.stringify(e.locked)){bad++;console.log('locked',r.locked,e.locked)}
 if(JSON.stringify(r.warnings)!==JSON.stringify(e.warnings)){bad++;console.log('warn')}
 if(JSON.stringify(r.unused)!==JSON.stringify(e.unused)||JSON.stringify(r.incompatible)!==JSON.stringify(e.incompatible)){bad++;console.log('fit',r.incompatible,e.incompatible,r.unused,e.unused)}
 if(Math.abs(r.shift_s-e.shift_s)>0.001){bad++;console.log('shift')}
 if(r.cls!==e.cls){bad++;console.log('cls')}
 if(r.incompatible.length!==e.incompatible.length){bad++;console.log('incompat')}
}
console.log('cases',cases.length,'mismatches',bad);
