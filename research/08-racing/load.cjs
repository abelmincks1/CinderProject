const M=require('../04-parts-impact/load.cjs')();
const R=require('./race.js').make(M,require('../../game/web/sim_lab/engine.js'));
module.exports={M,R};
