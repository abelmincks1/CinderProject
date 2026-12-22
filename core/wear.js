/* CINDER wear and durability contract. The one authoritative statement of the wear rules.
   Pure data in, new plain objects out: no DOM, no file reads, no requires, inputs are never mutated.
   engine/cinder-durability.js carries the same constants and formulas so it still loads on its own in a browser;
   engine/test-durability.js fails if the two ever differ. Change a rule here first, then there.

   snapshot  { kind: 'dyno' | 'race', cond: { piston: 0..100, ... },      one row per durable part (see durableComponents)
               loaded = true, won = true, overheated | secHot,            what happened in the session
               peak: { piston: 1.2 },  highest stress ratio judged on a FRESH part (see freshStress). Above 1 is overloaded
               streak: { piston: 3 }, failed: { piston: true } }

   diagnosticOnly (in the snapshot or cfg): the projection is still computed in full, but the values to write back
   (cond, streak, failed) equal the input, and computeClutchCap returns the unworn capacity so the clutch never slips. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CinderWear = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const freeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o) };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- constants ----------
const DEFAULT_WEAR_CONFIG = freeze({
  // Points per loaded session. The dyno is always this flat amount: no overload, heat, result or failure effect.
  sessionLoss: { dyno: 1, race: 1 },
  loseMod: .5,                                   // a lost race costs half
  overloadStep: .02, overloadMax: .20,           // +2% per consecutive overloaded race, capped at +20%. One calm race resets it
  heatMod: 1.10, heatSeconds: 10,                // a race with this many seconds overheated costs 10% more
  // D-CLUTCH, decided by the owner 2026-12-21
  clutchCapLoss: .20,                            // a fully worn clutch holds at most 20% less torque
  clutchSessionMax: 1.25,                        // the clutch loses at most 1.25 points per session, whatever the modifiers say
  // Display bands: at or below 40 is the warning, at or below 20 is critical. Labels only, they change no number.
  warnAt: 40, criticalAt: 20,
  // Failure hazard per second, races and road only: hazard * over^2 * (1 + points missing / hazardWorn)
  hazard: .004, hazardWorn: 25,
  stressHealthFloor: .75,                        // cinder-engine.js reports stress / (.75 + .25 * health/100). freshStress undoes it
  diagnosticOnly: false
});
const REPAIR_CONFIG = freeze({
  repairRate: .40,                               // full repair = 40% of the part's base price, 60% cheaper than buying it
  failSurcharge: 1.5, minFee: 20,                // failed parts cost 1.5x. $20 labor minimum, before the surcharge
  refillRate: .10, refillMin: 10,                // nitrous: 10% of the kit price per full bottle, $10 minimum
  // Factory parts have no catalog price, so they are valued as a share of the car or swap engine.
  stockEngineShare: .08, stockEngineMin: 3000,
  stockShare: { block: .22, piston: .10, rod: .08, crank: .12, cam: .14, drive: .14, rotor: .30, motor: .60 },
  stockClutch: .015, stockTrans: .025
});
// Component row -> the catalog subcategories that belong to it. Nothing outside this list ever wears: not intake, exhaust,
// intercooler, radiator, fuel, ECU, pulleys, differential, axles or nitrous hardware.
const DURABLE_COMPONENTS = freeze({
  block: ['block_upgrade'], piston: ['pistons'], rod: ['connecting_rods'], crank: ['crankshaft'], cam: ['camshaft', 'cylinder_head'],
  drive: ['single_turbo', 'multi_turbo', 'supercharger_kit'], rotor: ['apex_seals'], clutch: ['clutch'], trans: ['transmission'], motor: []
});
const DURABLE_SUBCATEGORIES = Object.freeze(Object.values(DURABLE_COMPONENTS).flat());

// ---------- helpers ----------
const wearConfig = cfg => ({ ...DEFAULT_WEAR_CONFIG, ...cfg, sessionLoss: { ...DEFAULT_WEAR_CONFIG.sessionLoss, ...cfg?.sessionLoss } });
const repairConfig = cfg => ({ ...REPAIR_CONFIG, ...cfg, stockShare: { ...REPAIR_CONFIG.stockShare, ...cfg?.stockShare } });
const number = (name, x, lo = 0, hi = Infinity) => {
  if (!Number.isFinite(x)) throw new TypeError(name + ' must be a finite number');
  if (x < lo || x > hi) throw new RangeError(`${name} must be ${lo} to ${hi}`);
  return x;
};
const known = c => { if (!Object.hasOwn(DURABLE_COMPONENTS, c)) throw new RangeError('Unknown or non-durable component ' + c); return c };
const rowsOf = cond => {
  if (!cond || typeof cond !== 'object') throw new TypeError('cond must be an object of component points');
  return Object.keys(cond).map(c => [known(c), number('cond.' + c, cond[c], 0, 100)]);
};
const isDurable = part => DURABLE_SUBCATEGORIES.includes(part?.subcategory);

/** The rows a car carries. A factory turbo or blower is exempt: `drive` exists only when an aftermarket unit is fitted. */
function durableComponents({ parts = [], ev = false, rotary = false } = {}) {
  const rows = ev ? ['motor', 'trans'] : rotary ? ['rotor', 'clutch', 'trans'] : ['block', 'piston', 'rod', 'crank', 'cam', 'clutch', 'trans'];
  if (!ev && parts.some(p => DURABLE_COMPONENTS.drive.includes(p.subcategory))) rows.push('drive');
  return rows;
}
function band(points, failed = false, cfg) {
  const k = wearConfig(cfg);
  return failed ? 'failed' : points <= k.criticalAt ? 'critical' : points <= k.warnAt ? 'worn' : 'good';
}
/** Engine stress with the engine's own wear factor removed. Clutch and transmission ratios (torque / capacity) never had it. */
const freshStress = (use, points, cfg) => { const f = wearConfig(cfg).stressHealthFloor; return use * (f + (1 - f) * clamp(points, 0, 100) / 100) };
/** Failure hazard per second. `use` is the fresh-part stress ratio: wear is counted here, once. Always 0 on the dyno. */
function hazardRate(use, points, kind = 'race', cfg) {
  const k = wearConfig(cfg), over = Math.max(0, use - 1);
  return kind === 'dyno' ? 0 : k.hazard * over * over * (1 + (100 - points) / k.hazardWorn);
}

// ---------- the contract ----------
/** What one finished session costs. Write back `cond`, `streak` and `failed`; `projected` holds the would-be values in either mode. */
function estimateSessionWear(snapshot, cfg) {
  const k = wearConfig(cfg), { kind, peak = {}, streak = {}, failed = {} } = snapshot;
  if (kind !== 'dyno' && kind !== 'race') throw new RangeError('kind is dyno or race');
  const race = kind === 'race', loaded = snapshot.loaded !== false, won = snapshot.won !== false;
  const hot = snapshot.overheated ?? number('secHot', snapshot.secHot ?? 0) >= k.heatSeconds;
  const diagnosticOnly = !!(snapshot.diagnosticOnly ?? k.diagnosticOnly);
  const loss = {}, mods = {}, risk = {}, next = { cond: {}, streak: {}, failed: { ...failed }, band: {} };
  for (const [c, points] of rowsOf(snapshot.cond)) {
    const use = number('peak.' + c, peak[c] ?? 0), overloaded = race && use > 1;
    const run = number('streak.' + c, streak[c] ?? 0);
    next.streak[c] = race ? (overloaded ? run + 1 : 0) : run;
    const result = race && !won ? k.loseMod : 1;
    const overload = race ? 1 + Math.min(k.overloadMax, k.overloadStep * next.streak[c]) : 1;
    const heat = race && hot ? k.heatMod : 1;
    mods[c] = { result, overload, heat, overloaded, streak: next.streak[c] };
    loss[c] = loaded && !failed[c] ? k.sessionLoss[kind] * result * overload * heat : 0;
    if (c === 'clutch') loss[c] = Math.min(loss[c], k.clutchSessionMax);   // D-CLUTCH
    next.cond[c] = clamp(points - loss[c], 0, 100);
    if (next.cond[c] <= 0) next.failed[c] = true;                          // worn out: certain, not random
    next.band[c] = band(next.cond[c], next.failed[c], k);
    risk[c] = { peak: use, over: Math.max(0, use - 1), hazardPerSecond: hazardRate(use, points, kind, k) };   // while held at that peak
  }
  const keep = diagnosticOnly ? { cond: { ...snapshot.cond }, streak: { ...streak }, failed: { ...failed } }
    : { cond: { ...next.cond }, streak: { ...next.streak }, failed: { ...next.failed } };
  return { kind, won, loaded, diagnosticOnly, loss, mods, risk, projected: next, ...keep };
}

/** Torque a clutch at `cond` points can hold. D-CLUTCH: never less than 80% of the unworn capacity. */
function computeClutchCap(baseCap, cond, cfg) {
  const k = wearConfig(cfg);
  number('baseCap', baseCap); number('cond', cond, 0, 100);
  return k.diagnosticOnly ? baseCap : baseCap * (1 - k.clutchCapLoss * (1 - cond / 100));
}

/** Repair prices, worst part first. A quote never repairs anything, so it is the same in diagnostic mode.
    parts   installed catalog parts [{ subcategory, price }] (others are ignored), or base prices by component { piston: 1300 }
    failed  { rod: true } or ['rod']
    cfg     REPAIR_CONFIG overrides, plus { carPrice, swapPrice } to value factory parts. A part that cannot be priced throws. */
function computeRepairQuote(parts, cond, failed = {}, cfg) {
  const k = repairConfig(cfg), out = Array.isArray(failed) ? Object.fromEntries(failed.map(c => [known(c), true])) : failed || {};
  const car = (c, why) => { if (cfg?.carPrice == null) throw new RangeError(`No base price for ${c}: pass ${why}`); return number('carPrice', cfg.carPrice) };
  const base = c => {
    if (Array.isArray(parts)) {
      const fitted = parts.filter(p => DURABLE_COMPONENTS[c].includes(p.subcategory));
      if (fitted.length) return fitted.reduce((a, p) => a + (p.price || 0), 0);
    } else if (parts?.[c] != null) return number('price of ' + c, parts[c]);
    if (c === 'drive') throw new RangeError('No aftermarket turbo or blower fitted: factory units never wear');
    if (c === 'clutch') return car(c, 'carPrice') * k.stockClutch;
    if (c === 'trans') return car(c, 'carPrice') * k.stockTrans;
    return Math.max(k.stockEngineMin, cfg?.swapPrice ?? car(c, 'carPrice or swapPrice') * k.stockEngineShare) * k.stockShare[c];
  };
  const items = [];
  for (const [c, points] of rowsOf(cond)) {
    if (points >= 100 && !out[c]) continue;
    const basis = base(c), cost = Math.round(Math.max(k.minFee, basis * k.repairRate * ((100 - points) / 100)) * (out[c] ? k.failSurcharge : 1));
    items.push({ key: c, points, failed: !!out[c], band: band(points, out[c], cfg), basis: Math.round(basis), cost });
  }
  items.sort((a, b) => a.points - b.points);
  return { items, total: items.reduce((a, i) => a + i.cost, 0) };
}

/** Price to fill a nitrous bottle that is `bottlePct` (0..100) full. The bottle is a resource: the kit never wears.
    Only the player's own bottle is billed. The dyno runs on its own full bottle, so never pass a dyno reading here. */
function computeRefillCost(nitrousPart, bottlePct, cfg) {
  const k = repairConfig(cfg);
  if (!nitrousPart) throw new RangeError('No nitrous kit fitted');
  const missing = 1 - number('bottlePct', bottlePct, 0, 100) / 100;
  return missing <= 1e-9 ? 0 : Math.round(Math.max(k.refillMin, (nitrousPart.price || 0) * k.refillRate * missing));
}

/** Migration aid for research/04-parts-impact/impact.js, which charges 1 + 20 * over^2 points per race. Diagnostic only:
    nothing here feeds wear. `over` is the overload above the limit (stress ratio - 1), the same number impact.js uses.
    impact.js makes overload depth the price, so one hard build can empty a part in a handful of races. The owner chose a
    small, bounded price for repeated overloading instead. Depth still matters, but only through the failure hazard. */
const IMPACT_WEAR_K = 20;
function compareImpactFormula(over, cfg) {
  const k = wearConfig(cfg), x = Math.max(0, number('over', over, -Infinity)), life = 100 - k.warnAt;
  const perRace = n => k.sessionLoss.race * (x > 0 ? 1 + Math.min(k.overloadMax, k.overloadStep * n) : 1);
  const impact = 1 + IMPACT_WEAR_K * x * x;
  let races = perRace(1) > 0 ? 0 : Infinity; for (let left = life; left > 1e-9 && races < Infinity; races++) left -= perRace(races + 1);
  return {
    over: x,
    impact: { formula: '1 + 20 * over^2', pointsPerRace: impact, racesToWarning: Math.ceil(life / impact), bounded: false },
    unified: { formula: '1 + min(20%, 2% * consecutive overloaded races)', firstRace: perRace(1), cappedRace: perRace(Infinity), racesToWarning: races, bounded: true,
      hazardPerSecond: hazardRate(1 + x, 100, 'race', k) },
    ratioAtCap: impact / perRace(Infinity),
    migration: 'Replace wear(c).points with estimateSessionWear({ kind: "race", cond, peak, streak }).loss and show depth as risk[c].hazardPerSecond.'
  };
}

return { DEFAULT_WEAR_CONFIG, REPAIR_CONFIG, DURABLE_SUBCATEGORIES, DURABLE_COMPONENTS, isDurable, durableComponents, band, freshStress, hazardRate,
  estimateSessionWear, computeClutchCap, computeRepairQuote, computeRefillCost, compareImpactFormula };
});
