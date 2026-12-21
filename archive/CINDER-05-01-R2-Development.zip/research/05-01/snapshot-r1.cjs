// Invoke with R1 model.js exported from commit a0c20b9. Archived curves enter only the renderer.
const E=require(require('path').resolve(process.argv[2]));
console.log(JSON.stringify(E.presets.map(c=>{
 const q=E.sweep(E.build(c));
 return {id:c.id,peakHp:q.peakHp,rows:q.rows.map(({n,hp,tq,mass,cfm,fuel,demand,psi})=>({n,hp,tq,mass,cfm,fuel,demand,psi}))};
}),(_k,v)=>typeof v==='number'?+v.toFixed(5):v));
