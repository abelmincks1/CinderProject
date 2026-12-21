// CINDER Build 02 | Heat and durability CONCEPT layer, v0.2 (2026-12-21).
// STATUS: concept for owner review. Not approved, not wired into the game, no catalog edits, no new parts, no new engine inputs.
// Every constant below is PROPOSED. With the layer off, cinder-engine.js output is unchanged. The layer only feeds the engine's existing
// `heat` and `health` inputs.
//
// Owner decisions folded in (2026-12-21):
//   - Heat must not affect dyno tuning. Dyno sessions pin temperatures at their factory values. Heat matters on the road and in races,
//     where higher-hp builds need more cooling.
//   - Dyno wear exists but is tiny. No random failure on the dyno.
//   - No condition ceiling and no refinish ceiling drop: parts will carry rarities and values, so repair restores full condition.
//   - A failure fails the engine (nothing runs until repaired). Wear-based power debuffs belong to the rarity/collection branch, so they are
//     off here (derateOn) and kept only as an optional hook.
//   - Health is shown as both a bar and points, per component and overall.
//   - Repairs cost cash, are made at a shop, and can be done one part at a time or all at once. No oil cooler is modeled or proposed.
// Design requests honoured: consolidated components (no separate gaskets, bearings, lifters or valve springs), game estimates only.
'use strict';
const CinderDurability = (function () {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const KW_PER_HP = .7457;
const COOLING_EFF = [.68, .72, .76, .80, .85, .92];                     // mirrors the engine's intercooler tiers

// ---------- PROPOSED constants ----------
const K = {
  // heat: share of crank power rejected to the coolant at full load, plus idle/friction heat per litre at redline
  coolantShare: .52, oilShare: .08, idleKwPerLitre: 1.5, driveShareManual: .035, driveShareAuto: .09,
  massCoolant: [40, 20], massOil: [40, 8], massTrans: [30, 0],            // kJ/K = a + b * litres
  radiatorUA: 3.6, radiatorStat: .035, fanAir: .35, thermostatOpen: 86, thermostatSpan: 8, thermostatBypass: .15,
  oilToCoolant: 1.4, oilToAir: .12, transToAir: .35, transBase: .05,
  // wear: condition points per second at stress ratio 1.0, times ratio^10 (a 10 s full pull at ratio 1.0 costs 0.25 point = 400 pulls)
  exponent: 10, floorUse: .5,
  rate: { block: .025, piston: .025, rod: .025, crank: .025, cam: .025, drive: .025, rotor: .025, driveline: .015, cooling: .02, motor: .01 },
  coolantRef: 100, coolantDouble: 12, oilRef: 110, oilDouble: 15, transRef: 105, transDouble: 15, thermalCap: 16,
  coldOil: 60, coldPenalty: .8, knockPerDeg: .35, leanPerUnit: 6, overheatC: 109, overheatPerC: .35,
  // where each mode applies. dyno: no heat effects, wear scaled down, no failure. road and race: everything on.
  dynoWear: .01,
  // failure: hazard per second grows with overload (ratio above 1) and with wear; a part at 0 condition always fails
  hazard: .004, hazardWorn: 25,
  // optional wear power debuff (off: owned by the rarity/collection branch). Kept as a hook.
  derateOn: false, derateAt: 95, derateSlope: .0016, derateMax: .12,
  // shop: full-repair price = basis * repairRate, scaled by how worn the part is; failed parts cost more; one minimum labor fee per part
  repairRate: .30, failSurcharge: 1.5, minFee: 50,
  stockEngineShare: .08, stockEngineMin: 3000,                             // stock engine value when no swap price applies: this share of the car's price
  stockShare: { block: .22, piston: .10, rod: .08, crank: .12, cam: .14, drive: .14, cooling: .05, rotor: .30, motor: .60 },
  stockDriveline: .04                                                      // share of the car's price
};
const LABEL = { block: 'Block and head', piston: 'Pistons and rings', rod: 'Rods and bearings', crank: 'Crank and mains', cam: 'Valvetrain',
  drive: 'Turbo or blower', rotor: 'Apex seals', cooling: 'Cooling system', driveline: 'Clutch and transmission', motor: 'Motor' };
// catalog subcategories whose installed price sets a component's repair basis
const BASIS = { block: ['block_upgrade'], piston: ['pistons'], rod: ['connecting_rods'], crank: ['crankshaft'], cam: ['camshaft', 'cylinder_head'],
  drive: ['single_turbo', 'multi_turbo', 'supercharger_kit'], rotor: ['rotary_port_apex', 'apex_seals'], cooling: ['radiator'],
  driveline: ['clutch', 'transmission', 'differential', 'axles_driveshaft'] };
const MODES = ['dyno', 'road', 'race'];

function make(E, params = {}) {
  const k = { ...K, ...params };
  const mass = (m, lit) => m[0] + m[1] * lit;

  function driveCap(g) {                                                     // same rule as the engine's sweep(): weakest of four driveline families
    return Math.min(...BASIS.driveline.map(sub =>
      Math.max(g.e.stockTqCap || 0, ...g.parts.filter(p => p.subcategory === sub).map(p => p.stats.torque_capacity_lbft || 0))));
  }
  function components(g) {
    const c = g.e.ev ? ['motor', 'cooling', 'driveline'] : g.e.rot ? ['rotor', 'cooling', 'driveline'] : ['block', 'piston', 'rod', 'crank', 'cam', 'cooling', 'driveline'];
    if (!g.e.ev && (g.turbo || g.blower || g.e.mode === 'turbo' || g.e.mode === 'blower')) c.push('drive');
    return c;
  }
  function newState(g, o = {}) {
    const amb = o.ambient ?? 20, warm = !!o.warm, mode = o.mode ?? 'road';
    if (!MODES.includes(mode)) throw new RangeError('mode is dyno, road or race');
    const cond = {}; for (const c of components(g)) cond[c] = o.cond?.[c] ?? 100;
    return { t: 0, amb, mode, coolant: warm || mode === 'dyno' ? 88 : amb, oil: warm || mode === 'dyno' ? 92 : amb, charge: amb, trans: warm || mode === 'dyno' ? 74 : amb,
      cond, eng: E.initialState(g), hazard: {}, failed: {}, engineOut: null, pulls: 0,
      log: { peak: { coolant: amb, oil: amb, charge: amb, trans: amb }, secOver: { coolant: 0, oil: 0 }, damage: {}, lastPull: {}, derate: 1 } };
  }
  const clone = s => JSON.parse(JSON.stringify(s));
  const setMode = (s, mode) => { if (!MODES.includes(mode)) throw new RangeError('mode is dyno, road or race'); s.mode = mode; return s };

  // ---- one time step: heat, engine row, wear, failure. input: { rpm, dt, load=100, airMph=0, gear?, nitrous?, rng? } ----
  function step(g, s, inp) {
    const { rpm, dt } = inp, load = inp.load ?? 100, air = clamp(inp.airMph ?? 0, 0, 250), mode = inp.mode ?? s.mode, dyno = mode === 'dyno';
    if (s.engineOut) return { n: rpm, hp: 0, tq: 0, psi: 0, derate: 0, engineOut: s.engineOut, stress: {}, guard: ['Engine out: ' + s.engineOut], temps: tempsOf(s), cond: { ...s.cond } };
    const lit = g.lit || g.e.lit || 2, auto = /auto|cvt|dct|torque/i.test(String(g.e.trans_type || g.trans_type || ''));
    // Heat reaches the engine only on the road and in races. On the dyno the engine sees its factory temperatures, so tuning is never skewed.
    const heat = dyno ? { coolant: 88, oil: 92, charge: s.amb, trans: 74 } : { coolant: s.coolant, oil: s.oil, charge: s.charge, trans: s.trans };
    const health = {}; for (const c in s.cond) health[c] = clamp(s.cond[c], 0, 100);
    const res = E.step(g, s.eng, { ...inp, load, heat, health });
    s.eng = res.state; const row = res.row;
    const P = row.hp * KW_PER_HP, h = rpm / g.red;

    if (!dyno) {
      const airFactor = k.fanAir + (1 - k.fanAir) * Math.min(1, air / 60);
      const rad = g.parts.find(p => p.subcategory === 'radiator');
      const ua = k.radiatorUA * (1 + k.radiatorStat * (rad?.stats.cooling || 0)) * airFactor;
      const open = k.thermostatBypass + (1 - k.thermostatBypass) * clamp((s.coolant - k.thermostatOpen) / k.thermostatSpan, 0, 1);
      const qIn = g.e.ev ? .09 * P : k.coolantShare * P + k.idleKwPerLitre * lit * h;
      const qOut = ua * open * Math.max(0, s.coolant - s.amb);
      const qOilIn = g.e.ev ? 0 : k.oilShare * P + .25 * k.idleKwPerLitre * lit * h;
      const qOilCool = k.oilToCoolant * (s.oil - s.coolant), qOilAir = k.oilToAir * airFactor * Math.max(0, s.oil - s.amb);
      const driveP = row.tq * rpm / 5252 * KW_PER_HP;
      const qTrans = (auto ? k.driveShareAuto : k.driveShareManual) * driveP * (rpm ? 1 : 0);
      const transOut = (k.transBase + k.transToAir * airFactor) * Math.max(0, s.trans - s.amb);
      // charge soak: manifold, intercooler core and under-hood air soak toward a share of the real charge heating, slowly, faster with airflow
      const icEff = g.ic ? COOLING_EFF[g.ic.tier] : g.kitted ? .28 : .71;
      const soakTarget = s.amb + .10 * (s.coolant - s.amb) + .35 * (1 - icEff) * Math.max(0, (row.iat || s.amb) - s.amb) * (rpm ? 1 : 0);
      const tauSoak = 30 + 90 / (1 + air / 15);
      s.coolant += dt * (qIn - qOut + qOilCool) / mass(k.massCoolant, lit);        // oil hotter than coolant gives its heat to the coolant
      s.oil += dt * (qOilIn - qOilCool - qOilAir) / mass(k.massOil, lit);
      s.trans += dt * (qTrans - transOut) / mass(k.massTrans, lit);
      s.charge += (soakTarget - s.charge) * (1 - Math.exp(-dt / tauSoak));
      for (const key of ['coolant', 'oil', 'trans', 'charge']) { s[key] = clamp(s[key], s.amb - 1, 250); s.log.peak[key] = Math.max(s.log.peak[key], s[key]) }
      if (s.coolant > 106) s.log.secOver.coolant += dt; if (s.oil > 126) s.log.secOver.oil += dt;
    }

    // wear. On the dyno it runs at a tiny fraction, with factory temperatures.
    const wearScale = dyno ? k.dynoWear : 1;
    const cold = 1 + k.coldPenalty * clamp((k.coldOil - s.oil) / 40, 0, 1) * clamp((h - .4) / .3, 0, 1);
    const therm = (t, ref, dbl) => Math.min(k.thermalCap, 2 ** (Math.max(0, t - ref) / dbl));
    const knock = 1 + k.knockPerDeg * (row.knock || 0);
    const fuelRatio = 1 / Math.max(1, row.duty || 0, row.pumpDuty || 0), lean = 1 + k.leanPerUnit * Math.max(0, 1 - fuelRatio);
    const cw = therm(s.coolant, k.coolantRef, k.coolantDouble), ow = therm(s.oil, k.oilRef, k.oilDouble);
    const mult = { block: cw * cold, piston: cw * cold * knock * lean, rod: ow * cold * knock * lean, crank: ow * cold, cam: Math.sqrt(ow) * cold, drive: ow,
      rotor: cw * cold * lean, motor: cw, driveline: therm(s.trans, k.transRef, k.transDouble), cooling: 1 };
    const cap = driveCap(g), failedNow = [];
    for (const c in s.cond) {
      let law, hz = 0;
      if (c === 'cooling') law = dyno ? 0 : Math.max(0, s.coolant - k.overheatC) * k.overheatPerC;
      else {
        const use = c === 'driveline' ? (rpm ? row.tq / cap : 0) : (row.stress?.[c]?.use ?? 0);
        law = use < k.floorUse ? 0 : use ** k.exponent;
        const over = Math.max(0, use - 1);
        hz = dyno ? 0 : dt * k.hazard * over * over * (1 + (100 - s.cond[c]) / k.hazardWorn);
      }
      let dw = (k.rate[c] ?? .025) * law * (mult[c] ?? 1) * dt * wearScale;
      if (c === 'drive' && g.blower && !dyno && s.eng.blowerWear != null) { s.cond[c] = Math.min(s.cond[c], 100 - s.eng.blowerWear); dw = 0 }  // the engine already ages blowers
      s.cond[c] = clamp(s.cond[c] - dw, 0, 100);
      s.log.damage[c] = (s.log.damage[c] || 0) + dw;
      s.hazard[c] = (s.hazard[c] || 0) + hz;
      // failure: a part at zero fails, and (when the caller supplies a random source) the hazard rolls
      if (!dyno && !s.failed[c] && (s.cond[c] <= 0 || (inp.rng && hz > 0 && inp.rng() < 1 - Math.exp(-hz)))) failedNow.push(c);
    }
    for (const c of failedNow) { s.failed[c] = true; s.cond[c] = 0 }
    if (failedNow.length) s.engineOut = LABEL[failedNow[0]];
    s.t += dt;
    const wear = Math.min(s.cond.piston ?? 100, s.cond.cam ?? 100, s.cond.rotor ?? 100);
    const derate = k.derateOn ? 1 - clamp((k.derateAt - wear) * k.derateSlope, 0, k.derateMax) : 1;
    s.log.derate = derate;
    const out = { ...row, hp: row.hp * derate, tq: row.tq * derate, derate, temps: tempsOf(s), cond: { ...s.cond } };
    if (failedNow.length) { out.engineOut = s.engineOut; out.failed = failedNow; out.hp = 0; out.tq = 0; out.guard = [...(row.guard || []), 'Engine out: ' + s.engineOut] }
    return out;
  }
  const tempsOf = s => ({ coolant: s.coolant, oil: s.oil, charge: s.charge, trans: s.trans });
  // On the dyno each pull starts from rest, and the engine's own blower housing heat and wear (v0.4.3) must not carry over, or repeat pulls would drift.
  // The nitrous bottle is a resource, so it is left alone.
  const dynoFresh = (g, s, mode) => { if (mode !== 'dyno') return; Object.assign(s.eng, { energy: 0, psi: 0, shot: 0, spray: 0 }); if (s.eng.blowerTemp != null) { s.eng.blowerTemp = 20; s.eng.blowerWear = 0 } };

  // ---- a full-throttle pull. airMph is a number or (t, rpm) => mph. Stops at an engine failure. ----
  function pull(g, s, o = {}) {
    const start = o.start ?? g.e.start, end = o.end ?? g.red, rate = o.rate ?? 1200, dt = o.dt ?? .1, dur = (end - start) / rate;
    const n = Math.max(1, Math.ceil(dur / dt)), before = { ...s.cond }, rows = [];
    dynoFresh(g, s, o.mode ?? s.mode);
    for (let i = 1; i <= n; i++) {
      const rpm = start + (end - start) * i / n, t = i * dur / n;
      const r = step(g, s, { ...o, rpm, dt: dur / n, load: o.load ?? 100, airMph: typeof o.airMph === 'function' ? o.airMph(t, rpm) : (o.airMph ?? 30) });
      rows.push(r); if (s.engineOut) break;
    }
    s.pulls++; for (const c in s.cond) s.log.lastPull[c] = before[c] - s.cond[c];
    return rows;
  }
  function hold(g, s, seconds, o = {}) {                                     // hold one rpm and load (track lap, long climb)
    const dt = o.dt ?? .5, rows = [];
    dynoFresh(g, s, o.mode ?? s.mode);
    for (let t = 0; t < seconds; t += dt) { rows.push(step(g, s, { ...o, rpm: o.rpm ?? g.red * .8, dt: Math.min(dt, seconds - t), load: o.load ?? 100, airMph: o.airMph ?? 40 })); if (s.engineOut) break }
    return rows;
  }
  function rest(g, s, seconds, o = {}) {                                     // idle (engine on, 0% load) or parked (engine off)
    const idle = o.engineOn === false ? 0 : Math.max(g.e.start ? g.e.start * .4 : 800, 700), dt = o.dt ?? 1;
    for (let t = 0; t < seconds; t += dt) step(g, s, { rpm: idle, dt: Math.min(dt, seconds - t), load: 0, airMph: o.airMph ?? 0 });
  }

  // ---- the repair shop (PROPOSED). Cost scales with the installed part's catalog price (so rarity and value carry through) and with wear. ----
  function basis(g, c) {
    const installed = g.parts.filter(p => (BASIS[c] || []).includes(p.subcategory));
    if (installed.length) return installed.reduce((a, p) => a + (p.price || 0), 0);
    const carPrice = E.CARS?.[g.e.carId]?.shop_price ?? 30000, swapPrice = E.ENG?.[g.e.engineId]?.price;
    if (c === 'driveline') return carPrice * k.stockDriveline;
    const engValue = Math.max(k.stockEngineMin, swapPrice ?? carPrice * k.stockEngineShare);
    return engValue * (k.stockShare[c] ?? .1);
  }
  const eligible = (s, c) => s.cond[c] < 100 || !!s.failed[c];
  function quote(g, s, which = 'all') {
    const list = which === 'all' ? Object.keys(s.cond) : [].concat(which);
    const items = [];
    for (const c of list) {
      if (!(c in s.cond)) throw new RangeError('Unknown component ' + c);
      if (!eligible(s, c)) continue;
      const wear = (100 - s.cond[c]) / 100, b = basis(g, c);
      const cost = Math.round(Math.max(k.minFee, b * k.repairRate * wear) * (s.failed[c] ? k.failSurcharge : 1));
      items.push({ key: c, name: LABEL[c], points: s.cond[c], failed: !!s.failed[c], basis: Math.round(b), cost });
    }
    items.sort((a, b) => a.points - b.points);
    return { items, total: items.reduce((a, i) => a + i.cost, 0) };
  }
  // Repair one part, a list, or 'all'. With `cash` it repairs worst-first and stops when it cannot pay. Returns what was done.
  function repair(g, s, which = 'all', cash = Infinity) {
    const q = quote(g, s, which), done = [], skipped = [];
    let left = cash;
    for (const it of q.items) {
      if (it.cost > left) { skipped.push(it); continue }
      left -= it.cost; s.cond[it.key] = 100; s.hazard[it.key] = 0; delete s.failed[it.key]; done.push(it);
    }
    if (!Object.keys(s.failed).length) s.engineOut = null;
    else s.engineOut = LABEL[Object.keys(s.failed)[0]];
    return { repaired: done, skipped, spent: done.reduce((a, i) => a + i.cost, 0), cashLeft: left, engineOut: s.engineOut };
  }

  // failure chance so far, 0..1. With an rng () => [0,1) it also reports which parts would have failed.
  function failure(s, rng) {
    const p = {}, failed = [];
    for (const c in s.hazard) { p[c] = 1 - Math.exp(-s.hazard[c]); if (rng && rng() < p[c]) failed.push(c) }
    return { chance: p, failed };
  }
  // ---- display: every part and the whole engine as both a bar and points ----
  const band = pts => pts >= 70 ? 'good' : pts >= 35 ? 'worn' : 'critical';
  const bar = (pts, w = 10) => { const f = Math.round(clamp(pts, 0, 100) / 100 * w); return '█'.repeat(f) + '░'.repeat(w - f) };
  function display(g, s) {
    const parts = Object.keys(s.cond).map(c => ({ key: c, name: LABEL[c], points: Math.round(s.cond[c] * 10) / 10, max: 100, fraction: s.cond[c] / 100, bar: bar(s.cond[c]), band: s.failed[c] ? 'failed' : band(s.cond[c]) }));
    const pts = Object.values(s.cond), min = Math.min(...pts), mean = pts.reduce((a, b) => a + b, 0) / pts.length, overall = s.engineOut ? 0 : .5 * min + .5 * mean;
    return { overall: { points: Math.round(overall * 10) / 10, max: 100, fraction: overall / 100, bar: bar(overall), band: s.engineOut ? 'failed' : band(overall) }, parts, engineOut: s.engineOut };
  }
  function summary(g, s) {
    const parts = Object.keys(s.cond).map(c => {
      const per = s.log.lastPull[c] || 0;
      return { key: c, name: LABEL[c], condition: s.cond[c], wearPerPull: per, pullsLeft: per > 1e-6 ? s.cond[c] / per : Infinity };
    }).sort((a, b) => a.condition - b.condition);
    return { parts, weakest: parts[0], peaks: s.log.peak, secondsOver: s.log.secOver, failure: failure(s).chance, engineOut: s.engineOut, pulls: s.pulls };
  }
  return { newState, setMode, step, pull, hold, rest, quote, repair, failure, display, summary, clone, components, LABEL, MODES, K: k };
}
return { make, K, LABEL, BASIS };
})();
if (typeof module !== 'undefined') module.exports = CinderDurability;
