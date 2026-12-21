// CINDER shared engine model, Build 02 v0.3.1 (2026-12-20).
// One engine for dyno, tuning and racing. Physics from Engine Studio model 2.0 (air mass -> torque, fuel lambda,
// knock, heat, stress, wear); part-by-part airflow path in intake-equivalent CFM from Cinder.Airflow/1;
// parts by ID from the 288-part catalog; red/amber fitment and ECU unlocks from the fixed Build 01 sim.
// Units: rpm, crank hp, lb-ft, psi gauge, deg C, g/s air and fuel, CFM at 20 C and 1 atm.
// Values marked PROPOSED are first-pass calibration and need owner sign-off.
'use strict';
const CinderEngine = (function () {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
const interp = (a, x) => { x = clamp(x, 0, a.length - 1); const i = Math.floor(x); return mix(a[i], a[i + 1] ?? a[i], x - i) };
// Reject malformed saved settings before interpolating or computing pressures.
// Safe-integer magnitude is a numeric guard, not a gameplay tuning limit.
function numeric(key, v, lo = -Number.MAX_SAFE_INTEGER, hi = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(v) || v < lo || v > hi) throw new RangeError('Invalid ' + key);
  return v;
}
const DEFAULT_HEAT = { coolant: 88, oil: 92, charge: 20, trans: 74 };
const PSI = 14.696, GS_PER_CFM = 1.204 * 28.317 / 60;         // 1 CFM of intake-equivalent air = 0.568 g/s
const STOCK_BOOST = { 'Single turbo': 11, 'Twin turbo': 12, 'Sequential twin turbo': 12, 'Supercharged': 9 };
const TURBO_ASP = ['Single turbo', 'Twin turbo', 'Sequential twin turbo'];
const CYL = { I3: 3, I4: 4, I5: 5, I6: 6, V6: 6, 'Flat-4': 4, 'Flat-6': 6, V8: 8, V10: 10, V12: 12, W16: 16 };

// ---------- Engine Studio part envelopes (pressure in bar BMEP-equivalent, mass in g, speed limits), indexed by tier ----------
const BLOCKS = [17.1, 21, 28, 41, 44, 64];                                  // stock, T1..T5
const PISTONS = [[562, 16.4, 21.2], [555, 18.4, 21.8], [550, 23.8, 24], [531, 29.5, 25.8], [558, 40, 26], [595, 54, 27]];
const RODS = [[627, 17.4, 23.6], [659, 20.5, 25.4], [650, 27, 28.2], [684, 37, 35], [490, 39, 33], [785, 60, 40]];
const CRANKS = [[23, 640, 7100], [23, 740, 7500], [24, 995, 8050], [25, 1470, 8500], [20.5, 1700, 9200], [28.5, 2220, 9150]];
// cams: duration, lift, seat closing ABDC, breathing multipliers at 1500..9000 rpm on a 6,600 rpm reference engine
const CAMS = { 0: [200, .49, 54, [1, 1, 1, 1, 1, 1]], 1: [212, .55, 57, [.986, 1, 1.004, 1.028, 1.08, 1.14]], 2: [222, .6, 61, [.92, .976, 1.006, 1.066, 1.18, 1.25]],
  3: [232, .63, 66, [.83, .91, .993, 1.09, 1.32, 1.43]], boost: [224, .61, 63, [.94, .975, .995, 1.041, 1.14, 1.24]], 4: [242, .66, 72, [.75, .85, .962, 1.095, 1.48, 1.69]], 5: [254, .72, 78, [.65, .78, .90, 1.079, 1.58, 1.92]] };
const HEADS = [[65, 135, 195, 250, 285, 300, 302], [66, 137, 198, 254, 289, 304, 307], [68, 142, 208, 267, 302, 320, 325], [70, 148, 218, 278, 315, 335, 345], [72, 152, 225, 292, 332, 355, 370], [74, 156, 232, 301, 345, 370, 390]];
function area(cam, h) { let s = 0; for (let i = 0; i < 48; i++) { const lift = cam[1] * Math.sin(Math.PI * (i + .5) / 48) ** 2; s += interp([0, ...h], lift * 10) } return s * cam[0] / 48 }
const AREA0 = area(CAMS[0], HEADS[0]);

// ---------- airflow path: stock headroom and loss at capacity (PROPOSED) ----------
const PATH = {   // key: [label, stock capacity as multiple of stock peak demand, loss at capacity (fraction of pressure), subcategories]
  filter: ['Air filter', 1.3, .030, ['air_filter']], tube: ['Intake tube', 1.3, .030, ['air_intake']],
  cooler: ['Intercooler', 1.3, .030, ['intercooler']], charge: ['Charge pipe', 1.4, .020, []],
  tb: ['Throttle body', 1.3, .030, ['throttle_body']], plenum: ['Intake manifold', 1.3, .030, ['intake_manifold']],
  manifold: ['Exhaust manifold', 1.3, .140, ['header', 'turbo_manifold']], down: ['Downpipe', 1.3, .040, ['downpipe']],
  exhaust: ['Exhaust', 1.3, .160, ['exhaust_system', 'muffler', 'catalytic']] };
const TIER_FLOW = [1, 1.35, 1.7, 2.05, 2.4, 2.75];
const DOWNPIPE_LOSS = .10;                                                  // PROPOSED: turbo cars lose more through the downpipe than the PATH default (.04)                           // capacity multiple of an upgrade by tier (PROPOSED)
// ---- knock and timing (v0.3, PROPOSED). Timing is measured in degrees from best timing (MBT).
// Knock index = pressure ratio x (compression / 10)^1.3 x (charge K / 313)^2: how hard the end gas is squeezed and heated.
// Knock starts KNOCK_K x ln(index / KNOCK_LIM) degrees before best timing on 93 octane; fuel, mixture and ignition move that line.
const KNOCK_K = 9.1, KNOCK_LIM = .70;
const NA_MARGIN = 4, FACTORY_SAFETY = 2, BASE_KIT_RESERVE = 2;              // the factory map was never calibrated for a kit or new pistons: 2 deg extra                                     // factory maps sit 4 deg short of best timing at least, and 2 deg inside knock
const STOCK_LAMBDA = { turbo: .78, blower: .80, na: .88 };                   // factory full-load mixture: boosted engines run rich for heat and knock
const RICH_KNOCK = 12, LAMBDA_CURVE = 3;                                     // 0.1 lambda richer = 1.2 deg of knock margin; power falls 3% at 0.1 from best
const kIndex = (pr, cr, iat) => pr * (cr / 10) ** 1.3 * ((273.15 + iat) / 313.15) ** 2;
const knockLine = (I, bonus) => -KNOCK_K * Math.log(I / KNOCK_LIM) + bonus;
const sparkEff = a => a <= 0 ? 1 - .0006 * a * a : 1 - .0015 * a * a;      // a = degrees from best timing
const FUELS = { gas: [14.7, 43, .745, 0, .88], methanol: [6.45, 20, .792, 9, .84], diesel: [14.5, 42.6, .83, 0, 1.38] };

function make(D, Fit) {
  const CARS = {}, ENG = {}, PARTS = {};
  D.cars.forEach(c => CARS[c.id] = c); D.engines.forEach(e => ENG[e.id] = e); D.parts.forEach(p => PARTS[p.id] = p);
  const FB = D.factory_boost || { cars: {}, swaps: {} }, SPEC = D.engine_specs || { cars: {}, swaps: {} };
  const fit = Fit ? Fit(D) : null;

  // ---------- engine profile from a car or a swap engine ----------
  function profile(carId, engineId) {
    const c = CARS[carId], s = engineId ? ENG[engineId] : null;
    const layout = s ? s.layout : c.engine_layout, asp = s ? s.aspiration : c.aspiration, lit = s ? (s.displacement_l || 0) : c.displacement_l;
    const sp = (engineId ? SPEC.swaps[engineId] : SPEC.cars[carId]) || {};
    const rated = s ? s.factory_hp : c.factory_hp, ratedTq = s ? s.factory_torque_lbft : c.factory_torque_lbft;
    const hp = sp.real_hp || rated, tq = sp.real_tq || ratedTq * hp / rated;      // measured output where the rating is known to be low
    const rot = String(layout).startsWith('Rotary'), ev = asp === 'Electric' || layout === 'Electric', diesel = !!(s && s.fuel === 'diesel');
    const ohv = (s ? s.valvetrain : c.valvetrain) === 'ohv';
    const cyl = rot ? (s ? s.cylinders || 2 : 2) : (s ? s.cylinders : CYL[layout]) || 4;
    let red;
    if (sp.redline_rpm) red = sp.redline_rpm; else if (s) red = s.redline_rpm; else {                                         // Build 01 estimate (cars carry no redline)
      const sb0 = STOCK_BOOST[asp] || 0, hpl = hp / Math.max(lit, .8), d0 = (1 + sb0 / 14.7) * (1 - .0045 * sb0 * .45);
      red = 6500 + Math.min(2500, Math.max(0, (hpl / d0 - 60) * 20));
    }
    if (!s && !ev && !sp.redline_rpm) red = Math.max(red, Math.ceil(hp * 5252 / tq / .91 / 100) * 100);   // a car must rev past where factory torque meets factory power
    if (ev) red = 15500;
    const mode = TURBO_ASP.includes(asp) ? 'turbo' : asp === 'Supercharged' ? 'blower' : 'na';
    const fb = (engineId ? FB.swaps[engineId] : FB.cars[carId]);
    const boost = mode === 'turbo' ? (fb ? fb.stock_psi : STOCK_BOOST[asp]) : mode === 'blower' ? STOCK_BOOST.Supercharged : 0;
    const boostMax = mode === 'turbo' && fb ? fb.max_psi : boost * 1.5, boostTaper = mode === 'turbo' && fb ? fb.taper_psi : boost * 1.5;
    const k = diesel ? 1.2 : ohv ? .92 : red > 9500 ? .62 : 1;
    const b = rot || ev ? 0 : Math.cbrt(lit * 4e6 / (Math.PI * cyl * k));
    const stroke = rot || ev ? 0 : lit * 4e6 / (Math.PI * cyl * b * b);
    const cr = sp.compression || (diesel ? 17.5 : rot ? 9 : ev ? 0 : mode !== 'na' ? 9.6 : 11);
    const meet = Math.ceil(hp * 5252 / tq / 100) * 100;                         // power peak can't sit below where peak torque meets peak power
    const peakN = sp.hp_rpm ? clamp(Math.round(sp.hp_rpm / 100) * 100, meet, red) : Math.min(red, Math.max(meet, Math.round(red * (diesel ? .94 : .91) / 100) * 100));
    const lam0 = diesel ? 1.38 : STOCK_LAMBDA[mode] || .88;
    const peakT = Math.min(peakN - 100, Math.floor(hp * 5252 / tq / 100) * 100, Math.round(red * (diesel ? .53 : mode === 'turbo' ? .51 : ohv ? .67 : .7) / 100) * 100);   // torque peak must sit where it fits under factory hp
    return { carId, engineId, layout, asp, lit, hp, tq, rated, ratedTq, red, lam0, spec: sp, rot, ev, diesel, ohv, cyl, mode, boost, boostMax, boostTaper, b, stroke, cr, peakN, peakT, start: diesel ? 800 : 1000,
      stockTqCap: c.factory_torque_lbft * 1.6, weight: c.curb_weight_lb };
  }
  // reference (factory) torque curve; `shift` carries the power peak higher when the valvetrain allows more rpm
  function anchor(e, n, shift = 0) {
    if (e.ev) return Math.min(e.tq, e.hp * 5252 / n) * clamp(1 - Math.max(0, n / e.red - .86) * 1.25, .5, 1);
    const peak = e.peakN, t = e.peakT, target = e.hp * 5252 / peak;
    if (n < t) return e.tq * interp([e.mode === 'turbo' ? .47 : .63, .72, .9, 1], 3 * n / t);
    if (n <= peak) return Math.min(e.hp * 5252 / n, mix(e.tq, target, (n - t) / (peak - t)));
    if (n <= peak + shift) return target * peak / n;                             // power holds while the cam and springs keep up
    const x = (n - peak - shift) / peak;
    return target * (peak / n) * clamp(1 - .57 * x - 2.7 * x * x, .18, 1);
  }
  const STOCK_FADE = .15;                                                    // PROPOSED: a factory turbo on its stock tune loses 15% of its boost from 75% of redline to redline
const stockFade = h => 1 - STOCK_FADE * clamp((h - .75) / .25, 0, 1);
function referenceBoost(e, n) { const h = n / e.red; return e.boost * (e.mode === 'turbo' ? clamp((h - .14) / .34, 0, 1) * stockFade(h) : clamp(.76 + .5 * h, 0, 1)) }

  // ---------- build: fitment, then the physical description of every installed part ----------
  function build(carId, partIds = [], engineId = null, tune = {}) {
    const e = profile(carId, engineId);
    let parts = partIds.map(id => PARTS[id] || D.parts.find(p => p.name === id)).filter(Boolean), incompatible = [], unused = [], warnings = [];
    if (fit) {
      const f = new fit.Build(carId, parts.map(p => p.id), engineId);
      incompatible = f.incompatible; unused = f.unused || []; warnings = f.warnings;
      const gone = new Set([...incompatible, ...unused].map(x => x[0]));
      parts = parts.filter(p => !gone.has(p.name));                             // red and amber parts do nothing
    }
    const one = sub => { const l = parts.filter(p => p.subcategory === sub); return l.length ? l[l.length - 1] : null };
    const all = sub => parts.filter(p => p.subcategory === sub);
    const ecu = one('ecu'), unlocks = new Set(ecu ? ecu.unlocks : []);
    const turbo = one('single_turbo') || one('multi_turbo'), blower = turbo ? null : one('supercharger_kit');
    const m = e.ev ? 'ev' : turbo ? 'turbo' : blower ? 'blower' : e.mode;
    const kitted = !!(turbo || blower);
    // fuel (PROPOSED blend values: stoich AFR, MJ/kg, g/cc and knock bonus by ethanol share)
    const ftk = one('fuel_type_kit'); let fuel = e.diesel ? FUELS.diesel : FUELS.gas;
    if (ftk && !e.diesel) {
      const nm = ftk.name, ex = /E(\d\d)/.exec(nm), oct = ftk.stats.octane_equiv || 93;
      if (/Methanol/i.test(nm)) fuel = FUELS.methanol;
      else if (ex) { const v = +ex[1] / 100; fuel = [14.7 * (1 - v) + 9.0 * v, 43 * (1 - v) + 26.8 * v, .745 * (1 - v) + .789 * v, (oct - 93) * .45, .88 - .03 * v] }
      else fuel = [14.7, 43, .745, (oct - 93) * .45, .88];
    }
    // breathing
    const camP = one('camshaft'), headP = one('cylinder_head'), portP = one('rotary_port_apex');
    const camKey = !camP ? 0 : /boost/i.test(camP.name) ? 'boost' : camP.tier, cam = CAMS[camKey], head = HEADS[headP ? headP.tier : 0];
    const flow = area(cam, head) / AREA0;
    const crank = one('crankshaft'), pistons = one('pistons'), rods = one('connecting_rods'), block = one('block_upgrade'), seals = one('apex_seals');
    const st = e.stroke + (crank ? crank.stats.stroke_delta_mm || 0 : 0), r = st / 2000, rodL = e.stroke * .00168;
    const lit = e.rot || e.ev ? e.lit : Math.PI * e.b * e.b * st * e.cyl / 4e6, size = e.rot || e.ev ? 1 : st / e.stroke;
    const cr = e.cr + (pistons ? pistons.stats.compression_delta || 0 : 0) + (seals ? seals.stats.compression_delta || 0 : 0);
    // rev limit: valvetrain and rotating parts raise it, the ECU must allow it
    const revUp = parts.reduce((a, p) => a + Math.max(0, p.stats.redline_delta_rpm || 0), 0), revDown = parts.reduce((a, p) => a + Math.min(0, p.stats.redline_delta_rpm || 0), 0);
    const camRev = camP ? Math.max(0, camP.stats.redline_delta_rpm || 0) : 0;
    const ecuMax = ecu && unlocks.has('rev_limit') ? ecu.stats.max_rpm_unlock : e.red;
    const red = Math.round(Math.min(Math.max(e.red, ecuMax), e.red + revUp) + revDown);
    // strength envelopes, scaled to the engine family so factory output always fits (Engine Studio rule)
    const stockNm = e.tq * 1.355818, stockLit = e.rot || e.ev ? e.lit : Math.PI * e.b ** 2 * e.stroke * e.cyl / 4e6, load = stockNm * .04 * Math.PI / stockLit;
    const scale = Math.max(1, load / 12), rpmScale = Math.max(1, e.red / 6600), massScale = clamp(stockLit / e.cyl / .7, .17, 1.8);
    const [pm, pc, ps] = PISTONS[pistons ? pistons.tier : 0], [rm, rc, rt] = RODS[rods ? rods.tier : 0], [km, kt, kr] = CRANKS[crank ? crank.tier : 0];
    const mRec = (pm + rm / 3) * massScale / 1000, refForce = .771 * massScale * (e.stroke / 2000) * (Math.PI * e.red / 30) ** 2 * 1.298 / 1000;
    const crankNm = Math.max(kt * Math.max(1, stockNm / 532), crank ? 0 : stockNm * 1.5);   // PROPOSED: a stock crank holds 1.5x stock torque
    const pressure = [BLOCKS[block ? block.tier : 0] * scale, pc * scale, rc * scale, crankNm];
    const speed = [ps * Math.max(1, e.stroke * e.red / 30000 / 19.5), rt * Math.max(1, refForce / 20), kr * Math.sqrt(23 / km) * rpmScale * (e.stroke || 1) / (st || 1), e.red + 250 + camRev];
    // fuel system (g/s)
    const inj = one('injectors'), pump = one('fuel_pump'), injN = e.rot ? e.cyl * 2 : e.cyl;
    const need = e.hp * .86 / (e.diesel ? 16.2 : 12.7);
    const injector = inj ? inj.stats.flow_cc_min * injN * fuel[2] * .88 / 60 : need * 1.23 * fuel[2] / (e.diesel ? .83 : .745);
    const pumpGs = pump ? pump.stats.flow_lph * 1000 * fuel[2] * .92 / 3600 : need * 1.27 * fuel[2] / (e.diesel ? .83 : .745);
    // compressor
    const tw = turbo && turbo.subcategory === 'multi_turbo';
    const supported = turbo ? turbo.stats.hp_ceiling : blower ? blower.stats.hp_ceiling : e.hp * 1.5;    // PROPOSED: factory turbo flows 1.5x stock hp
    const airCap = supported * .84;
    const driveMult = blower ? ['blower_pulley', 'crank_pulley'].reduce((a, s) => a * (one(s) ? one(s).stats.drive_mult : 1), 1) * (/centrifugal/.test(blower.charger_type) && one('drive_ratio_gears') ? one('drive_ratio_gears').stats.drive_mult : 1) : 1;
    // airflow path capacities in CFM (stock = headroom x stock peak demand)
    const qStock = e.hp * .80 / GS_PER_CFM, wg = one('wastegate'), bc = one('boost_controller'), ic = one('intercooler');
    const cap = {};
    for (const [k, [, head0, , subs]] of Object.entries(PATH)) {
      let c = qStock * head0;
      for (const s of subs) for (const p of all(s)) {
        let v = qStock * head0 * TIER_FLOW[p.tier];
        if (s === 'downpipe' && p.stats.rated_hp) v = Math.max(qStock * head0, p.stats.rated_hp * .80 / GS_PER_CFM);
        if (s === 'intercooler' && p.stats.rated_hp) v = Math.max(qStock * head0, p.stats.rated_hp * .80 / GS_PER_CFM * 1.2);
        if (k === 'exhaust') c = Math.max(c, v); else c = v;                  // muffler or cat can only help the system they sit in
      }
      if ((k === 'filter' || k === 'tube') && (turbo || blower) && !all(subs[0]).length) c = Math.max(c, supported * .80 / GS_PER_CFM * 1.15);   // kits bring their own inlet
      cap[k] = c;
    }
    const tunedBy = unlocks;
    return { e, m, kitted, parts, incompatible, unused, warnings, one, ecu, unlocks: tunedBy, turbo, blower, tw, fuel, cam, camRev, flow, lit, size, st, r, rodL, cr, red,
      pressure, speed, mRec, injector, pump: pumpGs, airCap, supported, driveMult, cap, wg, bc, ic, port: portP, seals, tune: normalizeTune(tune, tunedBy, e, m, kitted, bc) };
  }
  // ---------- tune: what the fitted ECU lets the player change ----------
  function normalizeTune(t, U, e, m, kitted, bc) {
    const o = { boost: null, lambda: 0, timing: 0, fuelMap: [0, 0, 0, 0], sparkMap: [0, 0, 0, 0], boostMap: [100, 100, 100, 100], gear: 3, protect: true, nitrous_on: false, nitrous_rpm: 3000, nitrous_off: 99999, map: 'base', ...t };
    if (!['base', 'street', 'competition', 'manual'].includes(o.map)) throw new RangeError('Invalid map');
    if (!Number.isSafeInteger(o.gear) || o.gear < 1) throw new RangeError('Invalid gear');
    for (const k of ['protect', 'nitrous_on']) if (typeof o[k] !== 'boolean') throw new TypeError('Invalid ' + k);
    for (const k of ['timing', 'lambda']) numeric(k, o[k]);
    numeric('nitrous_rpm', o.nitrous_rpm, 0);
    numeric('nitrous_off', o.nitrous_off, o.nitrous_rpm);
    if (o.boost != null) numeric('boost', o.boost, 0);
    for (const k of ['fuelMap', 'sparkMap', 'boostMap']) {
      if (!Array.isArray(o[k]) || o[k].length !== 4) throw new RangeError('Invalid ' + k);
      o[k] = Array.from(o[k], v => numeric(k, v, k === 'boostMap' ? 0 : undefined));
    }
    const locked = [];
    const lock = (k, ok, v) => { if (!ok && JSON.stringify(o[k]) !== JSON.stringify(v)) { locked.push(k); o[k] = v } };
    lock('lambda', U.has('fuel_table'), 0); lock('fuelMap', U.has('fuel_table'), [0, 0, 0, 0]);
    lock('timing', U.has('spark_table'), 0); lock('sparkMap', U.has('spark_table'), [0, 0, 0, 0]);
    lock('protect', U.has('ecu_protection'), true); lock('boostMap', U.has('boost_ramps'), [100, 100, 100, 100]);
    if (o.map !== 'base' && !U.has('fuel_table')) { locked.push('map'); o.map = 'base' }
    // boost: ECU target if unlocked, else the boost controller's range above the spring, else the spring (kits) or stock (factory)
    const spring = kitted ? 7 : e.boost;
    const hw = bc ? spring + bc.stats.boost_psi_adjust_range : spring;
    if (o.boost == null) o.boost = spring;
    if (!U.has('boost_target')) {
      const allowed = clamp(o.boost, spring, hw);
      if (allowed !== o.boost) locked.push('boost');
      o.boost = allowed;
    }
    o.locked = locked; return o;
  }
  // ---------- boost and charge temperature at one rpm ----------
  function boostAt(g, n, raw, heat, refLoad) {
    const { e, m, tune: t } = g, h = n / e.red; let req = 0, limit = 0, shaft = 0, drive = 0, eff = .72, spool = 0, gate = 0;
    if (m === 'turbo') {
      req = t.boost * (g.unlocks.has('boost_ramps') ? t.boostMap[clamp(t.gear, 1, 4) - 1] / 100 : 1);
      if (g.turbo) {
        const swept = e.rot ? e.lit * 2 : e.lit;                                  // a rotary breathes like a piston engine of twice its listed size
        const per = g.tw ? g.supported / 2 : g.supported, sz = clamp(per / (swept / (g.tw ? 2 : 1)), 45, 650);
        const resp = /Sequential/.test(g.turbo.name) ? .6 : /Variable/.test(g.turbo.name) ? .78 : 1;
        const thr = e.red * clamp((.1 + sz * .0006) * resp, .1, .65), shift = 1 + (g.one('turbo_manifold') ? (g.one('turbo_manifold').stats.spool_shift_pct || 0) : 0) / 100 + (g.one('downpipe') ? g.one('downpipe').stats.spool_shift_pct || 0 : 0) / 100;
        spool = clamp((n - thr * shift) / (e.red * (.19 + sz * .00038)), 0, 1);
        const max = g.turbo.stats.boost_psi_max, gateCap = (g.wg ? g.wg.stats.gate_flow_hp : g.supported * .7) * .8;
        gate = clamp((raw / gateCap - 1) * 3, 0, 5);
        limit = (Math.min(max, req) + gate) * spool; shaft = limit / max; eff = clamp(g.turbo.stats.efficiency - .18 * (shaft - .65) ** 2 - .09 * (raw / g.airCap) ** 2, .49, .8);
      } else {                                                                   // factory turbo: stock spool, per-engine max that fades near redline
        spool = clamp((h - .14) / .34, 0, 1);
        const avail = e.boostMax - (e.boostMax - e.boostTaper) * clamp((n - .7 * e.red) / (.3 * e.red), 0, 1);
        const tgt = req * mix(stockFade(n / e.red), 1, (req - e.boost) / 2);   // a tuner holds boost up top; the stock tune lets it fade
        limit = Math.min(avail, tgt) * spool; shaft = limit / Math.max(1, e.boostMax);
        eff = clamp(.76 - .18 * (shaft - .65) ** 2 - .09 * refLoad ** 2, .49, .76);     // same reference as the stock curve
      }
    }
    if (m === 'blower') {
      const k = g.blower, cent = k ? /centrifugal/.test(k.charger_type) : false, ratio = g.driveMult;
      // PROPOSED: a sized positive-displacement kit is rated on a 5.0 L engine; pressure ratio scales with 5.0 / engine litres
      const ref0 = k ? k.stats.boost_psi_ref : e.boost, sized = k && !cent && /\d\.\dL/.test(k.name);
      const ref = sized ? Math.max(0, (1 + ref0 / PSI) * clamp(5 / g.lit, .6, 1.8) - 1) * PSI : ref0;
      req = Math.min(ref * ratio ** (cent ? 2 : 1.4), k ? k.stats.boost_psi_max : e.boost * 1.5);
      limit = req * (cent ? h * h : clamp(.76 + .5 * h, 0, 1)); shaft = h * ratio / 1.13;
      eff = k ? k.stats.efficiency : .61; drive = (k ? k.stats.parasitic_loss_pct : 9) / 100 * ratio * clamp(.45 + .6 * h, .3, 1.3);
    }
    let cool = g.ic ? [.68, .72, .76, .80, .85, .92][g.ic.tier] : (g.kitted ? .28 : .71);  // PROPOSED cooler efficiency by tier
    const psi = Math.min(limit, Math.max(0, g.airCap / Math.max(1, raw) - 1) * PSI);
    const outlet = 293.15 * ((1 + psi / PSI) ** .286 - 1) / eff;
    cool *= clamp((g.ic ? g.ic.stats.rated_hp : e.hp * 1.55) * .95 / Math.max(raw * (1 + psi / PSI), 1), .53, 1);
    const ftk = g.one('fuel_type_kit'), evap = ftk && psi > 0 ? Math.min((heat + outlet * (1 - cool)) * .6, (ftk.stats.charge_cooling || 0) * 20) : 0;   // PROPOSED: alcohol fuels cool the charge (E85 up to 60 K), at most 60% of the heat left after the intercooler
    const water = (g.one('methanol_system') ? Math.min(33, outlet * .42) : 0) + evap;
    return { req, psi, spool, shaft, drive, gate, eff, outlet, iat: Math.max(20, 20 + heat + outlet * (1 - cool) - water) };
  }
  // ---------- airflow path loss (Engine Studio relative-pressure form, CFM capacities, hard ceiling) ----------
  function pathLoss(g, massGs, psi) {
    const pr = 1 + psi / PSI, q = massGs / GS_PER_CFM, rows = [], boosted = g.m === 'turbo' || g.m === 'blower';
    for (const [k, [label, , w]] of Object.entries(PATH)) {
      if ((k === 'cooler' || k === 'charge') && !boosted) continue;
      if (k === 'down' && g.m !== 'turbo') continue;
      // after the compressor (and before the turbine) the gas is compressed: the part sees flow / pressure ratio
      const post = (['cooler', 'charge', 'tb', 'plenum'].includes(k) && boosted) || (k === 'manifold' && g.m === 'turbo');
      const flowQ = post ? q / pr : q, c = g.cap[k], ratio = flowQ / c;
      const wt = k === 'down' ? DOWNPIPE_LOSS : w;                       // right after the turbine, the downpipe sets turbine back pressure
      rows.push({ key: k, label, capacity: c, flow: flowQ, use: ratio, loss: wt * ratio * ratio });
    }
    const drop = rows.reduce((a, x) => a + x.loss, 0), worstUse = Math.max(...rows.map(x => x.use));
    return { rows, drop, worstUse };
  }
  // Keep the stock path private and share it across repeated point and dyno calls.
  const references = new WeakMap();
  function stockReference(g) {
    if (!references.has(g)) references.set(g, build(g.e.carId, [], g.e.engineId));
    return references.get(g);
  }
  // ---------- one operating point ----------
  function point(g, n, o = {}) {
    numeric('rpm', n, 0);
    const { e, m, tune: t } = g, h = n / e.red, at = numeric('load', o.load ?? 100, 0, 100) / 100;
    const heat = o.heat ? { ...DEFAULT_HEAT, ...o.heat } : DEFAULT_HEAT, health = o.health || {};
    if (o.heat) for (const k in DEFAULT_HEAT) numeric(k, heat[k], -273.15);
    if (o.health) for (const k of Object.keys(health)) numeric(k, health[k], 0, 100);
    if (n === 0 && !e.ev) return {
      n, hp: 0, tq: 0, psi: 0, req: 0, iat: heat.charge, spool: 0, mass: 0, cfm: 0,
      lambda: 0, delivered: 0, demand: 0, supply: 0, duty: 0, pumpDuty: 0, injectorDemand: 0,
      advance: 0, tau: 0, tauF: 0, kNow: 0, retard: 0, knock: 0, shot: 0, shotCmd: 0,
      path: [], stress: {}, guard: [], driveLoss: 0
    };
    const stress = {}; const add = (k, cause, use) => { use /= k === 'fuel' ? 1 : .75 + .25 * (health[k] ?? 100) / 100; if (!stress[k] || stress[k].use < use) stress[k] = { k, cause, use, n } };
    const th = clamp(1 - Math.max(0, heat.coolant - 106) * .012 - Math.max(0, heat.oil - 126) * .006, .55, 1);
    const shift = .7 * g.camRev * clamp((g.red - e.red) / Math.max(1, g.camRev), 0, 1);
    const ref = anchor(e, n, shift);
    if (e.ev) { const tq = ref * at * th, hp = tq * n / 5252; add('motor', 'Inverter load', Math.max(tq / (e.tq * 1.18), heat.coolant / 118, h * .89)); return { n, tq, hp, psi: 0, iat: heat.charge, stress, guard: th < 1 ? ['Heat'] : [], lambda: 0, knock: 0 } }
    const high = clamp((h - .25) / .78, 0, 1);
    const breathe = e.rot ? 1 + (g.port ? g.port.tier : 0) * (.055 * high - .03 * (1 - high))
      : interp(g.cam[3], (h * 6600 - 1500) / 1500) * (1 + .245 * (g.flow - 1) * high) / (1 + .31 * Math.max(0, g.size - 1) * high);
    const refPsi = referenceBoost(e, n), refEff = e.mode === 'blower' ? .61 : clamp(.76 - .18 * (refPsi / (e.boostMax || 1) - .65) ** 2 - .09 * (ref * n / 5252 / (e.hp * 1.5)) ** 2, .49, .76);
    const refIAT = 20 + 293.15 * ((1 + refPsi / PSI) ** .286 - 1) / refEff * .29, refDensity = (1 + refPsi / PSI) * 293.15 / (273.15 + refIAT);
    const refMass = ref * n / 5252 * (e.diesel ? .85 : .80);
    const raw = refMass / refDensity * g.size * breathe * at;
    const z = boostAt(g, n, raw, heat.charge - 20, ref * n / 5252 / (e.hp * 1.5) * raw / Math.max(1e-9, refMass / refDensity));
    const dens = (1 + z.psi / PSI) * 293.15 / (273.15 + z.iat);
    let air0 = raw * dens;
    // path: stock losses cancel; upgrades remove restriction; a part far too small becomes a hard ceiling
    const stockG = o.stockPath ?? stockReference(g), lossNow = pathLoss(g, air0, z.psi), lossStock = pathLoss(stockG, refMass, refPsi);
    let mass = air0 * clamp(Math.sqrt((1 + lossStock.drop) / (1 + lossNow.drop)), .48, 1.2);
    // worstUse was measured at air0, before the stock-relative pressure correction.
    const ceiling = lossNow.worstUse > 0 && mass * lossNow.worstUse > 1.5 * air0;
    if (ceiling) mass = 1.5 * air0 / lossNow.worstUse;
    // fuel and nitrous
    const manual = t.map === 'manual', comp = t.map === 'competition', street = t.map === 'street', idx = h * 3, fuel = g.fuel;
    // mixture: the factory map on a boosted engine runs rich; a tune leans it toward best power
    const lamBest = fuel[4], boosting = z.psi > .5, shiftF = lamBest - (e.diesel ? 1.38 : .88);
    const lamMap = e.diesel ? lamBest : manual ? lamBest + (t.lambda + interp(t.fuelMap, idx)) * .01 : comp ? lamBest - (boosting ? .03 : 0)
      : street ? lamBest + .02 - (boosting ? .04 : 0) : (e.mode !== 'na' && !g.kitted ? e.lam0 + shiftF : boosting ? lamBest - .08 : lamBest);
    const lambda = clamp(lamMap, e.diesel ? 1.1 : .66, e.diesel ? 1.8 : 1.15);
    const demand = mass / (fuel[0] * lambda), pump = g.pump * clamp(1 - .007 * Math.max(0, z.psi - 12), .5, 1), supply = Math.min(pump, g.injector);
    const nit = g.one('nitrous_system'), ctl = g.one('nitrous_controller');
    let shotCmd = 0;
    if (nit && t.nitrous_on && n >= t.nitrous_rpm && n <= t.nitrous_off && at > .85) {
      const sh = nit.stage_hp || [nit.stats.hp_add], u = clamp((n - t.nitrous_rpm) / Math.max(500, g.red - t.nitrous_rpm), 0, 1);
      shotCmd = ctl && g.unlocks.has('nitrous_ramps') ? nit.stats.hp_add * mix(ctl.stats.ramp_start_pct / 100, 1, u) : sh[Math.min(sh.length - 1, Math.floor(u * sh.length))];
    }
    // All shots share the pump. Only a dry shot needs additional main injector flow.
    const shotFuel = shotCmd * .81 / (fuel[0] * lambda), dry = nit && nit.stats.dry;
    const shot = pump >= demand + shotFuel && g.injector >= demand + (dry ? shotFuel : 0) ? shotCmd : 0;
    const allDemand = demand + (shot ? shotFuel : 0), injectorDemand = dry ? allDemand : demand;
    const duty = injectorDemand / g.injector, pumpDuty = allDemand / pump;
    const fuelRatio = 1 / Math.max(1, duty, pumpDuty);
    // spark, knock, efficiency: timing in degrees from best timing (MBT)
    const boostUp = z.psi > refPsi + .5 || g.kitted || g.cr > e.cr + .05;      // only knock-relevant changes cost timing on the free base map
    const spark = g.one('ignition');
    const lean = Math.max(0, lambda / Math.max(fuelRatio, .01) - lambda) * 20;   // a lean mixture knocks
    const kStock = knockLine(kIndex(1 + refPsi / PSI, e.cr, refIAT), RICH_KNOCK * Math.max(0, .88 - e.lam0));
    const tauF = Math.min(-NA_MARGIN, kStock - FACTORY_SAFETY);                 // the factory map at this rpm
    const kNow = knockLine(kIndex(1 + z.psi / PSI, g.cr, z.iat), fuel[3] + (spark ? spark.tier * .35 : 0) + RICH_KNOCK * Math.max(0, lamBest - lambda) - shot / 120 - (t.protect ? 0 : lean));
    const tau = e.diesel ? tauF : manual ? tauF + t.timing + interp(t.sparkMap, idx) : comp ? clamp(Math.min(-1, kNow - .5), -30, 0)
      : street ? Math.min(tauF + Math.min(1.5, Math.max(0, fuel[3])), kNow - 1.5)
      : Math.min(tauF, kNow - FACTORY_SAFETY - (g.kitted || g.cr > e.cr + .05 ? BASE_KIT_RESERVE : 0));   // the factory map follows its load table: more boost, less timing
    // Weight severity by load, but correct the full angular overshoot when firing.
    const excess = e.diesel || !at ? 0 : Math.max(0, tau - kNow);
    const knock = excess * at;
    const safety = t.protect, retard = safety ? excess : 0, advance = tau - tauF;       // advance is reported against the factory map
    const lamEff = l => 1 - LAMBDA_CURVE * (l - lamBest) ** 2, lamRef = 1 - LAMBDA_CURVE * (e.lam0 - (e.diesel ? 1.38 : .88)) ** 2;
    const efficiency = clamp((1 + .022 * (g.cr - e.cr)) * sparkEff(tau - retard) / sparkEff(tauF) * lamEff(lambda) / lamRef * (1 - (safety ? .008 : .022) * knock), .48, 1.15);
    const ign = clamp(1 - Math.max(0, z.psi - Math.max(12, e.boost) - 16 - (spark ? spark.tier : 0) * 2.2) * .007, .72, 1);
    const refDrive = e.mode === 'blower' ? .09 * clamp(.45 + .6 * h, .3, 1.3) : 0, driv = (1 - z.drive) / (1 - refDrive);
    const composition = clamp((fuel[1] / fuel[0]) / (e.diesel ? 42.6 / 14.5 : 43 / 14.7), .95, 1.06);
    const clean = ref * n / 5252 * (mass / refMass) * composition * (g.cam === CAMS.boost ? 1 + .025 * z.psi / 14 : 1);
    const guardBoost = g.unlocks.has('ecu_protection') && safety && z.psi > z.req + 2 && m === 'turbo' ? .9 : 1;
    const hp = (clean * driv + shot) * efficiency * ign * fuelRatio * (safety ? th : 1) * guardBoost, tq = hp * 5252 / n;
    // stresses
    const nm = tq * 1.355818, bar = (e.rot ? .02 : .04) * Math.PI * nm / g.lit, spike = 1 + .035 * knock + .14 * (1 - fuelRatio) * (safety ? 0 : 1);
    if (e.rot) add('rotor', 'Seal load', Math.max(h ** 2 * .9, bar / (e.tq * 1.355818 * .02 * Math.PI / e.lit * 1.24)) * spike / (1 + .06 * ((g.port ? g.port.tier : 0) + (g.seals ? g.seals.tier * 2 : 0))));
    else {
      const ld = bar * spike, vp = g.st * n / 30000, force = g.mRec * g.r * (n * Math.PI / 30) ** 2 * (1 + g.r / g.rodL) / 1000;
      add('block', 'Cylinder loading', ld / g.pressure[0]); add('piston', 'Crown load', ld / g.pressure[1]); add('piston', 'Piston speed', vp / g.speed[0]);
      add('rod', 'Compression', ld / g.pressure[2]); add('rod', 'TDC inertia', force / g.speed[1]);
      add('crank', 'Torque', nm / g.pressure[3]); add('crank', 'Rotating load', (n / g.speed[2]) ** 2); add('cam', 'Valve control', (n / g.speed[3]) ** 2);
    }
    if (m === 'turbo' || m === 'blower') { add('drive', m === 'turbo' ? 'Compressor flow' : 'Blower flow', air0 / g.airCap); add('drive', 'Shaft speed', z.shaft) }
    add('fuel', duty > pumpDuty ? 'Injector delivery' : 'Pump delivery', Math.max(duty, pumpDuty));
    add('cooling', 'Coolant heat', heat.coolant / 119); add('cooling', 'Oil heat', heat.oil / 140);
    const guard = [];
    if (fuelRatio < 1) guard.push(safety ? 'Fuel trim' : 'Lean delivery'); if (shotCmd && !shot) guard.push('Nitrous inhibited');
    if (retard > .01) guard.push('Timing pulled'); else if (knock > 0) guard.push('Knock'); if (guardBoost < 1) guard.push('Boost cut');
    if (safety && th < 1) guard.push('Heat trim'); if (ceiling) guard.push('Airflow ceiling');
    return { n, hp, tq, psi: z.psi, req: z.req, iat: z.iat, spool: z.spool, mass, cfm: mass / GS_PER_CFM, lambda, delivered: lambda / Math.max(fuelRatio, .01), demand: allDemand, supply,
      duty, pumpDuty, injectorDemand, advance, tau, tauF, kNow, retard, knock, shot, shotCmd, path: lossNow.rows, stress, guard, driveLoss: clean * z.drive };
  }
  // ---------- full sweep, as the dyno and the race both read it ----------
  function sweep(g, o = {}) {
    const stockPath = o.stockPath ?? stockReference(g);
    const top = Math.min(numeric('rpm', o.rpm ?? g.red, 0), g.red), ns = [];
    for (let n = g.e.start; n <= top; n += 100) ns.push(n); if (ns[ns.length - 1] !== top) ns.push(top);
    const rows = ns.map(n => point(g, n, { ...o, stockPath }));
    const best = k => rows.reduce((a, b) => b[k] > a[k] ? b : a);
    const peaks = {}; for (const r of rows) for (const k in r.stress) if (!peaks[k] || peaks[k].use < r.stress[k].use) peaks[k] = r.stress[k];
    const worst = Object.values(peaks).reduce((a, b) => a.use > b.use ? a : b, { use: 0 });
    const events = {}; for (const r of rows) for (const f of r.guard) if (!(f in events)) events[f] = r.n;
    const hp = best('hp'), tq = best('tq'), drv = parts => Math.max(g.e.stockTqCap, ...g.parts.filter(p => ['clutch', 'transmission', 'differential', 'axles_driveshaft'].includes(p.subcategory) && p.subcategory === parts).map(p => p.stats.torque_capacity_lbft || 0));
    const drivetrain = Math.min(...['clutch', 'transmission', 'differential', 'axles_driveshaft'].map(drv));
    return { rows, peakHp: hp.hp, peakHpRpm: hp.n, peakTq: tq.tq, peakTqRpm: tq.n, peakBoost: Math.max(...rows.map(r => r.psi)), redline: g.red, worst, peaks, events, drivetrainTq: drivetrain,
      curve: rows.map(r => ({ n: r.n, hp: r.hp, tq: r.tq, psi: r.psi })), incompatible: g.incompatible, unused: g.unused, locked: g.tune.locked, warnings: g.warnings };
  }
  return { profile, anchor, build, point, sweep, run: (car, parts, engine, tune, o) => sweep(build(car, parts, engine, tune), o), CARS, PARTS, ENG };
}
return { make, PATH, TIER_FLOW };
})();
if (typeof module !== 'undefined') module.exports = CinderEngine;
