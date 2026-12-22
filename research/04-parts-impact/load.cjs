const r='../../';
module.exports=(L=require('./impact.js'))=>L.make(require(r+'game/web/sim_lab/data.json'),require(r+'game/web/sim_lab/engine.js'),require(r+'engine/cinder-engine.js'));
