// CINDER Build 02 | Heat and durability CONCEPT layer, v0.3.2 (2026-12-22).
// STATUS: concept for owner review. Not approved, not wired into the game, no catalog edits, no new parts, no new engine inputs.
// Every constant below is PROPOSED. The layer only feeds the engine's existing `heat` and `health` inputs.
//
// Owner decisions folded in (2026-12-21), newest first:
//   - Clutch caps (owner, 2026-12-21): a worn clutch loses at most 20% of its holding torque, and the clutch loses at most 1.25 points per session.
//   - Overload decay starts slow (+2% per consecutive overloaded race) and caps lower (+20%). No overload effects on the dyno.
//   - Clutch and transmission are separate durable parts. A worn clutch caps usable torque (slip). A worn transmission has no debuff and wears to failure.
//   - Factory turbos and blowers do not wear. Only an aftermarket turbo or blower unit does.
//   - Nitrous does not wear. Its bottle is a resource and is refilled at the shop for cash. The dyno always has a full bottle and leaves yours alone.
//   - Repairs are instant for cash, priced at 40% of the part's base price at full wear (60% cheaper than buying it), scaled by wear.
//   - Durability is about -1 point per dyno session and per race, not a per-second physics rate. A dyno session is always a flat -1.
//     Race variances: losing costs less; constant overloading makes decay slightly faster; a race run overheated adds a small extra.
//   - Most supporting mods have no durability (they do not wear out). Only engine internals, the turbo or blower, and the clutch and
//     transmission wear. Intake, exhaust, intercooler, radiator, fuel system, ECU and similar parts never appear in the shop.
//   - Heat soak is a small efficiency modifier, not a charge-temperature change inside the engine.
//   - Heat never affects dyno tuning. Dyno wear is the same -1 per session. No random failure on the dyno.
//   - No condition ceiling. A failure fails the engine until repaired. Wear power debuffs belong to the rarity/collection branch (off here).
//   - Health is shown as a bar and points. Repairs cost cash at a shop, one part or all at once. No oil cooler.
//
// CONTRACT: core/wear.js states the wear, clutch, repair and refill rules. This file carries the same constants and formulas so it
// still loads alone in a browser. engine/test-durability.js fails if the two differ.
//
// GEARBOX TYPE: transmission heat needs manual or automatic, and the engine profile (g.e) does not carry it. The layer resolves it:
//   1. an explicit transType: step/pull/hold(g, s, { transType: car.trans_type }) or newState(g, { transType: car.trans_type })
//   2. a fitted gearbox that converts the car (catalog sets_trans, the Transbrake Automatic)
//   3. g.e.trans_type, g.trans_type, g.car.trans_type, for a future engine profile that carries it
//   4. the catalog car, E.CARS[g.e.carId].trans_type. Normal callers land here and pass nothing.
// An explicit value also beats a fitted conversion, so leave it out unless you mean that. An EV is always direct drive.
//
// CLEAN DYNO: heat, overload, results and failure never touch the dyno. Two wear effects still do by default: a worn clutch
// (clutchCapOnDyno) and a worn aftermarket blower (blowerWearOnDyno). Set both false for a dyno that ignores wear entirely.
// Which one the game wants is still open in D-WEAR.
//
// BLOWER STATE: E.initialState() always starts a blower at 20 C with 0 wear, because the engine knows nothing about part condition.
// This layer owns both. blowerWear is 100 - cond.drive from newState(), refit() and repair() onward, and again on every step. In dyno
// mode the housing starts at the engine's idle floor (blowerIdleC, 31.7 C), whether you call pull() or step().
//
// DIAGNOSTIC ONLY: diagnosticOnly: true in make(), newState() or one step/pull/hold/end/repair call (the call wins, then the state).
// Temperatures, hazard, projected wear and quotes are computed. Condition, streaks and failures never change, and wear never
// costs power (no clutch slip, no blower loss). The nitrous bottle still drains in a race: it is a resource. clone() the state first to avoid that.
// Design requests honoured: consolidated components (no separate gaskets, bearings, lifters or valve springs), game estimates only.
'use strict';
const CinderDurability = (function () {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const KW_PER_HP = .7457;
const COOLING_EFF = [.68, .72, .76, .80, .85, .92];                     // mirrors the engine's intercooler tiers

// ---------- PROPOSED constants ----------
const K = {
  // sessions: points lost per session at normal load. A race you lose costs less. Constant overloading speeds decay slightly.
  sessionLoss: { dyno: 1, race: 1 }, loseMod: .5, overloadStep: .02, overloadMax: .20, heatMod: 1.10, heatSeconds: 10,
  // heat (road and race only): share of crank power rejected to the coolant at full load, plus idle/friction heat per litre at redline
  coolantShare: .52, oilShare: .08, idleKwPerLitre: 1.5, driveShareManual: .035, driveShareAuto: .09,
  massCoolant: [40, 20], massOil: [40, 8], massTrans: [30, 0],            // kJ/K = a + b * litres
  radiatorUA: 3.6, radiatorStat: .035, fanAir: .35, thermostatOpen: 86, thermostatSpan: 8, thermostatBypass: .15,
  oilToCoolant: 1.4, oilToAir: .12, transToAir: .35, transBase: .05,
  // heat soak: a small efficiency loss, per kelvin of soak above ambient beyond a dead band, capped
  soakDead: 2, soakSlope: .0015, soakCap: .04,
  // failure: hazard per second grows with overload (stress ratio above 1) and with wear; a part at 0 condition always fails
  hazard: .004, hazardWorn: 25,
  // optional wear power debuff (off: owned by the rarity/collection branch). Kept as a hook.
  derateOn: false, derateAt: 95, derateSlope: .0016, derateMax: .12,
  // shop: full-repair price = part value * repairRate, scaled by how worn it is; failed parts cost more; minimum labor fee per part
  repairRate: .40, failSurcharge: 1.5, minFee: 20, refillRate: .10, refillMin: 10,   // repairRate .40 = 60% cheaper than the part's base price
  clutchCapOnDyno: true, blowerWearOnDyno: true,                           // wear that still shows on the dyno. Both false = dyno numbers untouched by wear
  clutchCapLoss: .20,                                                      // (a) owner 2026-12-21: a fully worn clutch holds at most 20% less torque
  clutchSessionMax: 1.25,                                                  // (b) owner 2026-12-21: the clutch loses at most this many points per session
  warnAt: 40, criticalAt: 20,                                              // display bands: worn at or below 40, critical at or below 20
  stressHealthFloor: .75,                                                  // the engine reports stress / (.75 + .25 * health/100). Mirrored so the layer can undo it
  diagnosticOnly: false,
  stockEngineShare: .08, stockEngineMin: 3000,                             // stock engine value when no swap price applies: this share of the car's price
  stockShare: { block: .22, piston: .10, rod: .08, crank: .12, cam: .14, drive: .14, rotor: .30, motor: .60 },
  stockClutch: .015, stockTrans: .025                                      // shares of the car's price
};
const LABEL = { block: 'Block and head', piston: 'Pistons and rings', rod: 'Rods and bearings', crank: 'Crank and mains', cam: 'Valvetrain',
  drive: 'Turbo or blower', rotor: 'Apex seals', clutch: 'Clutch', trans: 'Transmission', motor: 'Motor' };
// The only catalog subcategories that carry durability. Everything else (intake, exhaust, intercooler, radiator, injectors, pumps, ECU,
// headers, downpipes, wastegates, blow-off valves, fuel kits, nitrous hardware, pulleys, differential, axles, ...) never wears out.
const BASIS = { block: ['block_upgrade'], piston: ['pistons'], rod: ['connecting_rods'], crank: ['crankshaft'], cam: ['camshaft', 'cylinder_head'],
  drive: ['single_turbo', 'multi_turbo', 'supercharger_kit'], rotor: ['apex_seals'], clutch: ['clutch'], trans: ['transmission'] };
const DURABLE = new Set(Object.values(BASIS).flat());
const durable = part => DURABLE.has(part.subcategory);
const MODES = ['dyno', 'road', 'race'], KINDS = ['dyno', 'race'];

function make(E, params = {}) {
  const k = { ...K, ...params, sessionLoss: { ...K.sessionLoss, ...params.sessionLoss }, stockShare: { ...K.stockShare, ...params.stockShare } };
  const mass = (m, lit) => m[0] + m[1] * lit;
  const blowerIdle = E.blowerIdleC ?? 20 + 21 * 5 / 9;                     // the engine's own 21 F-above-ambient housing floor

  const famCap = (g, sub) => Math.max(g.e.stockTqCap || 0, ...g.parts.filter(p => p.subcategory === sub).map(p => p.stats.torque_capacity_lbft || 0));   // same rule as the engine's sweep()
  function components(g) {
    const c = g.e.ev ? ['motor', 'trans'] : g.e.rot ? ['rotor', 'clutch', 'trans'] : ['block', 'piston', 'rod', 'crank', 'cam', 'clutch', 'trans'];
    if (!g.e.ev && g.parts.some(p => BASIS.drive.includes(p.subcategory))) c.push('drive');   // factory turbos and blowers never wear
    return c;
  }
  const installed = (g, c) => g.parts.filter(p => (BASIS[c] || []).includes(p.subcategory)).map(p => p.id).sort().join('|');
  const isDiag = (s, o) => !!(o?.diagnosticOnly ?? s.diagnosticOnly ?? k.diagnosticOnly);
  const isAuto = (g, s, inp) => !g.e.ev && /auto|cvt|dct|dual.?clutch|torque/i.test(String(inp?.transType ?? s.transType
    ?? g.parts.find(p => p.subcategory === 'transmission' && p.sets_trans)?.sets_trans
    ?? g.e.trans_type ?? g.trans_type ?? g.car?.trans_type ?? E.CARS?.[g.e.carId]?.trans_type ?? ''));
  // one source of truth: the engine's blower efficiency follows durability
  const syncBlower = (s, off = false) => { if (s.eng.blowerWear != null) s.eng.blowerWear = off ? 0 : 100 - clamp(s.cond.drive ?? 100, 0, 100) };
  function newState(g, o = {}) {
    const amb = o.ambient ?? 20, warm = !!o.warm, mode = o.mode ?? 'road';
    if (!MODES.includes(mode)) throw new RangeError('mode is dyno, road or race');
    const cond = {}, streak = {}; for (const c of components(g)) { cond[c] = o.cond?.[c] ?? 100; streak[c] = 0 }
    const s = { t: 0, amb, mode, coolant: warm || mode === 'dyno' ? 88 : amb, oil: warm || mode === 'dyno' ? 92 : amb, charge: amb, trans: warm || mode === 'dyno' ? 74 : amb,
      cond, streak, eng: E.initialState(g), hazard: {}, failed: {}, engineOut: null, session: null, sessions: 0,
      log: { peak: { coolant: amb, oil: amb, charge: amb, trans: amb }, secOver: { coolant: 0, oil: 0 }, lastSession: null, soak: 1, derate: 1 } };
    if (o.transType != null) s.transType = o.transType;
    if (o.diagnosticOnly != null) s.diagnosticOnly = !!o.diagnosticOnly;
    dynoFresh(g, s, mode); syncBlower(s, isDiag(s));
    return s;
  }
  const clone = s => JSON.parse(JSON.stringify(s));
  const setMode = (s, mode) => { if (!MODES.includes(mode)) throw new RangeError('mode is dyno, road or race'); s.mode = mode; return s };
  const tempsOf = s => ({ coolant: s.coolant, oil: s.oil, charge: s.charge, trans: s.trans });
  // On the dyno each pull starts from rest with the blower housing at its idle floor, so repeat pulls match. The nitrous bottle is a resource and is left alone.
  const dynoFresh = (g, s, mode) => { if (mode !== 'dyno') return; Object.assign(s.eng, { energy: 0, psi: 0, shot: 0, spray: 0 }); if (s.eng.blowerTemp != null) s.eng.blowerTemp = blowerIdle };

  // ---- sessions (PROPOSED): a dyno session or a race costs about one point per durable part ----
  const nitrousCap = g => g.one?.('nitrous_system')?.stats.bottle_seconds || 0;
  function begin(g, s, kind) {
    if (!KINDS.includes(kind)) throw new RangeError('kind is dyno or race');
    if (s.session) throw new Error('a session is already open: call end() first');
    s.session = { kind, loaded: false, peak: {}, secHot: 0, t: 0 }; s.mode = kind;
    if (kind === 'dyno' && s.eng.bottle != null) { s.session.bottleKept = s.eng.bottle; s.eng.bottle = nitrousCap(g) }   // the dyno has its own full bottle
    dynoFresh(g, s, kind);
    return s;
  }
  function end(g, s, o = {}) {
    if (!s.session) throw new Error('no open session');
    const ss = s.session, won = o.won !== false, diag = isDiag(s, o), loss = {}, mods = {};
    const to = diag ? { cond: { ...s.cond }, streak: { ...s.streak }, failed: { ...s.failed }, engineOut: s.engineOut } : s;   // diagnostic: charge a copy
    for (const c in s.cond) {
      const race = ss.kind === 'race', over = race && (ss.peak[c] || 0) > 1;   // variances are race-only: a dyno session is a flat -1
      if (race) to.streak[c] = over ? to.streak[c] + 1 : 0;
      const result = race && !won ? k.loseMod : 1;
      const overload = race ? 1 + Math.min(k.overloadMax, k.overloadStep * to.streak[c]) : 1;
      const heat = race && ss.secHot >= k.heatSeconds ? k.heatMod : 1;
      mods[c] = { result, overload, heat, overloaded: over, streak: to.streak[c] };
      loss[c] = ss.loaded && !to.failed[c] ? k.sessionLoss[ss.kind] * result * overload * heat : 0;
      if (c === 'clutch') loss[c] = Math.min(loss[c], k.clutchSessionMax);
      to.cond[c] = clamp(to.cond[c] - loss[c], 0, 100);
      if (to.cond[c] <= 0 && !to.failed[c]) { to.failed[c] = true; to.engineOut = to.engineOut || LABEL[c] }
    }
    if (ss.bottleKept != null) s.eng.bottle = ss.bottleKept;
    if (!diag) s.sessions++;
    s.log.lastSession = { kind: ss.kind, won, loaded: ss.loaded, loss, mods, ...(diag ? { diagnosticOnly: true, projected: to } : {}) };
    s.session = null; s.mode = 'road';
    return s.log.lastSession;
  }

  // ---- one time step: heat, engine row, failure. input: { rpm, dt, load=100, airMph=0, gear?, nitrous?, rng?, transType?, diagnosticOnly? } ----
  function step(g, s, inp) {
    const { rpm, dt } = inp, load = inp.load ?? 100, air = clamp(inp.airMph ?? 0, 0, 250), mode = inp.mode ?? s.mode, dyno = mode === 'dyno', diag = isDiag(s, inp);
    if (s.engineOut) return { n: rpm, hp: 0, tq: 0, psi: 0, derate: 0, soakEff: 1, engineOut: s.engineOut, stress: {}, guard: ['Engine out: ' + s.engineOut], temps: tempsOf(s), cond: { ...s.cond } };
    const lit = g.lit || g.e.lit || 2, auto = isAuto(g, s, inp);
    // The engine sees ambient air and, on the road or in a race, the real coolant and oil temperatures. Dyno: factory temperatures always.
    // Heat soak is not fed to the engine. It is applied below as a small, separate efficiency modifier.
    const heat = dyno ? { coolant: 88, oil: 92, charge: s.amb, trans: 74 } : { coolant: s.coolant, oil: s.oil, charge: s.amb, trans: s.trans };
    const health = {}; for (const c in s.cond) health[c] = clamp(s.cond[c], 0, 100);
    syncBlower(s, diag || (dyno && !k.blowerWearOnDyno));
    const res = E.step(g, s.eng, { ...inp, load, heat, health });
    s.eng = res.state; const row = res.row;
    const P = row.hp * KW_PER_HP, h = rpm / g.red;

    let soakEff = 1;
    if (!dyno) {
      const airFactor = k.fanAir + (1 - k.fanAir) * Math.min(1, air / 60);
      const rad = g.one?.('radiator') ?? g.parts.find(p => p.subcategory === 'radiator');   // the last one fitted, as the engine reads every part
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
      if (!g.e.ev) soakEff = 1 - clamp((s.charge - s.amb - k.soakDead) * k.soakSlope, 0, k.soakCap);
    }
    s.log.soak = soakEff;

    // session exposure (for the end-of-session charge) and failure hazard
    const capC = famCap(g, 'clutch'), capT = famCap(g, 'transmission'), failedNow = [], ss = s.session;
    if (ss) { ss.t += dt; if (rpm > 0 && load >= 50) ss.loaded = true; if (s.coolant > 106 || s.oil > 126) ss.secHot += dt }
    for (const c in s.cond) {
      // Stress on a fresh part. The engine already divided its own rows by the wear factor, so undo that: wear alone never starts a
      // streak, and the hazard below counts wear once, through hazardWorn. Clutch and transmission ratios never had the factor.
      const use = c === 'clutch' || c === 'trans' ? (rpm ? row.tq / (c === 'clutch' ? capC : capT) : 0)
        : (row.stress?.[c]?.use ?? 0) * (k.stressHealthFloor + (1 - k.stressHealthFloor) * health[c] / 100);
      if (ss) ss.peak[c] = Math.max(ss.peak[c] || 0, use);
      const over = Math.max(0, use - 1), hz = dyno ? 0 : dt * k.hazard * over * over * (1 + (100 - s.cond[c]) / k.hazardWorn);
      s.hazard[c] = (s.hazard[c] || 0) + hz;
      if (!dyno && !diag && !s.failed[c] && inp.rng && hz > 0 && inp.rng() < 1 - Math.exp(-hz)) failedNow.push(c);
    }
    for (const c of failedNow) { s.failed[c] = true; s.cond[c] = 0 }
    if (failedNow.length) s.engineOut = LABEL[failedNow[0]];
    s.t += dt;
    const wear = Math.min(s.cond.piston ?? 100, s.cond.cam ?? 100, s.cond.rotor ?? 100);
    const derate = k.derateOn ? 1 - clamp((k.derateAt - wear) * k.derateSlope, 0, k.derateMax) : 1;
    s.log.derate = diag ? 1 : derate;
    // a worn clutch holds less torque: power above what it can hold is lost to slip. A worn transmission has no debuff, it wears until it fails.
    let slip = 1;
    if ('clutch' in s.cond && row.tq > 0 && (!dyno || k.clutchCapOnDyno)) {
      const others = Math.min(capT, famCap(g, 'differential'), famCap(g, 'axles_driveshaft')), worn = Math.min(capC * (1 - k.clutchCapLoss * (1 - clamp(s.cond.clutch, 0, 100) / 100)), others);
      if (worn < Math.min(capC, others) && row.tq > worn) slip = worn / row.tq;
    }
    const wearNow = diag ? { derate: 1, slip: 1 } : { derate, slip };             // diagnostic: report what wear would cost, take nothing
    const f = wearNow.derate * soakEff * wearNow.slip;
    const out = { ...row, hp: row.hp * f, tq: row.tq * f, ...wearNow, soakEff, temps: tempsOf(s), cond: { ...s.cond } };
    if (diag) Object.assign(out, { diagnosticOnly: true, projected: { derate, slip, hazard: { ...s.hazard } } });
    if (failedNow.length) { out.engineOut = s.engineOut; out.failed = failedNow; out.hp = 0; out.tq = 0; out.guard = [...(row.guard || []), 'Engine out: ' + s.engineOut] }
    return out;
  }

  // ---- a full-throttle pull. airMph is a number or (t, rpm) => mph. Stops at an engine failure. ----
  function pull(g, s, o = {}) {
    const start = o.start ?? g.e.start, end_ = o.end ?? g.red, rate = o.rate ?? 1200, dt = o.dt ?? .1, dur = (end_ - start) / rate;
    const n = Math.max(1, Math.ceil(dur / dt)), rows = [];
    dynoFresh(g, s, o.mode ?? s.mode);
    for (let i = 1; i <= n; i++) {
      const rpm = start + (end_ - start) * i / n, t = i * dur / n;
      const r = step(g, s, { ...o, rpm, dt: dur / n, load: o.load ?? 100, airMph: typeof o.airMph === 'function' ? o.airMph(t, rpm) : (o.airMph ?? 30) });
      rows.push(r); if (s.engineOut) break;
    }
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

  // ---- swapping parts: a newly fitted durable part starts at 100, and a part that is removed takes its wear with it ----
  function refit(gOld, gNew, s) {
    const next = components(gNew), changed = [];
    for (const c of next) {
      if (!(c in s.cond)) { s.cond[c] = 100; s.streak[c] = 0; changed.push(c) }
      else if (installed(gOld, c) !== installed(gNew, c)) { s.cond[c] = 100; s.streak[c] = 0; s.hazard[c] = 0; delete s.failed[c]; changed.push(c) }
    }
    for (const c of Object.keys(s.cond)) if (!next.includes(c)) { delete s.cond[c]; delete s.streak[c]; delete s.hazard[c]; delete s.failed[c] }
    s.eng = E.initialState(gNew); syncBlower(s, isDiag(s)); s.engineOut = Object.keys(s.failed).length ? LABEL[Object.keys(s.failed)[0]] : null;
    return changed;
  }

  // ---- the repair shop (PROPOSED). Only durable parts. Cost scales with the installed part's catalog price (so rarity and value carry through) and with wear. ----
  function basis(g, c) {
    const inst = g.parts.filter(p => (BASIS[c] || []).includes(p.subcategory));
    if (inst.length) return inst.reduce((a, p) => a + (p.price || 0), 0);
    const carPrice = E.CARS?.[g.e.carId]?.shop_price ?? 30000, swapPrice = E.ENG?.[g.e.engineId]?.price;
    if (c === 'clutch') return carPrice * k.stockClutch;
    if (c === 'trans') return carPrice * k.stockTrans;
    const engValue = Math.max(k.stockEngineMin, swapPrice ?? carPrice * k.stockEngineShare);
    return engValue * (k.stockShare[c] ?? .1);
  }
  const eligible = (s, c) => s.cond[c] < 100 || !!s.failed[c];
  function quote(g, s, which = 'all') {
    const kit = g.one?.('nitrous_system'), cap = nitrousCap(g), left = s.eng.bottle ?? cap;
    const list = which === 'all' ? Object.keys(s.cond).concat(kit ? ['nitrous'] : []) : [].concat(which);
    const items = [];
    for (const c of list) {
      if (c === 'nitrous') {                                                  // a refill, not a repair: the bottle is a resource, the kit does not wear
        if (!kit) throw new RangeError('No nitrous kit fitted');
        if (left >= cap - 1e-9) continue;
        const missing = (cap - left) / cap;
        items.push({ key: 'nitrous', name: 'Nitrous refill', points: Math.round(left / cap * 100), failed: false, refill: true, basis: Math.round(kit.price || 0), cost: Math.round(Math.max(k.refillMin, (kit.price || 0) * k.refillRate * missing)) });
        continue;
      }
      if (!(c in s.cond)) throw new RangeError('Unknown or non-durable component ' + c);
      if (!eligible(s, c)) continue;
      const wear = (100 - s.cond[c]) / 100, b = basis(g, c);
      const cost = Math.round(Math.max(k.minFee, b * k.repairRate * wear) * (s.failed[c] ? k.failSurcharge : 1));
      items.push({ key: c, name: LABEL[c], points: s.cond[c], failed: !!s.failed[c], basis: Math.round(b), cost });
    }
    items.sort((a, b) => a.points - b.points);
    return { items, total: items.reduce((a, i) => a + i.cost, 0) };
  }
  // Repair one part, a list, or 'all'. With `cash` it repairs worst-first, skipping anything it cannot afford. Returns what was done.
  // diagnosticOnly prices the same job and changes nothing: engineOut is then what it would be after the repair.
  function repair(g, s, which = 'all', cash = Infinity, o = {}) {
    const diag = isDiag(s, o), to = diag ? clone(s) : s, q = quote(g, s, which), done = [], skipped = [];
    let left = cash;
    for (const it of q.items) {
      if (it.cost > left) { skipped.push(it); continue }
      left -= it.cost; if (it.refill) { to.eng.bottle = nitrousCap(g); done.push(it); continue }
      to.cond[it.key] = 100; to.hazard[it.key] = 0; to.streak[it.key] = 0; delete to.failed[it.key]; done.push(it);
    }
    to.engineOut = Object.keys(to.failed).length ? LABEL[Object.keys(to.failed)[0]] : null; syncBlower(to, diag);
    return { repaired: done, skipped, spent: done.reduce((a, i) => a + i.cost, 0), cashLeft: left, engineOut: to.engineOut, ...(diag ? { diagnosticOnly: true } : {}) };
  }

  // failure chance so far, 0..1. With an rng () => [0,1) it also reports which parts would have failed.
  function failure(s, rng) {
    const p = {}, failed = [];
    for (const c in s.hazard) { p[c] = 1 - Math.exp(-s.hazard[c]); if (rng && rng() < p[c]) failed.push(c) }
    return { chance: p, failed };
  }
  // ---- display: every durable part and the whole engine as both a bar and points ----
  const band = pts => pts <= k.criticalAt ? 'critical' : pts <= k.warnAt ? 'worn' : 'good';
  const bar = (pts, w = 10) => { const f = Math.round(clamp(pts, 0, 100) / 100 * w); return '█'.repeat(f) + '░'.repeat(w - f) };
  function display(g, s) {
    const parts = Object.keys(s.cond).map(c => ({ key: c, name: LABEL[c], points: Math.round(s.cond[c] * 10) / 10, max: 100, fraction: s.cond[c] / 100, bar: bar(s.cond[c]), band: s.failed[c] ? 'failed' : band(s.cond[c]) }));
    const pts = Object.values(s.cond), min = Math.min(...pts), mean = pts.reduce((a, b) => a + b, 0) / pts.length, overall = s.engineOut ? 0 : .5 * min + .5 * mean;
    const kit = g.one?.('nitrous_system'), nitrous = kit ? { points: Math.round((s.eng.bottle ?? 0) / kit.stats.bottle_seconds * 100), seconds: s.eng.bottle, max: kit.stats.bottle_seconds, bar: bar((s.eng.bottle ?? 0) / kit.stats.bottle_seconds * 100) } : null;
    return { nitrous, overall: { points: Math.round(overall * 10) / 10, max: 100, fraction: overall / 100, bar: bar(overall), band: s.engineOut ? 'failed' : band(overall) }, parts, engineOut: s.engineOut };
  }
  function summary(g, s) {
    const last = s.log.lastSession;
    const parts = Object.keys(s.cond).map(c => {
      const per = last?.loss?.[c] || 0;
      return { key: c, name: LABEL[c], condition: s.cond[c], lastSessionLoss: per, sessionsLeft: per > 1e-9 ? s.cond[c] / per : Infinity };
    }).sort((a, b) => a.condition - b.condition);
    return { parts, weakest: parts[0], peaks: s.log.peak, secondsOver: s.log.secOver, failure: failure(s).chance, engineOut: s.engineOut, sessions: s.sessions, lastSession: last };
  }
  return { newState, setMode, begin, end, step, pull, hold, rest, refit, quote, repair, failure, display, summary, clone, components, durable, LABEL, MODES, K: k };
}
return { make, K, LABEL, BASIS, durable };
})();
if (typeof module !== 'undefined') module.exports = CinderDurability;
