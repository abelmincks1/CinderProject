/* CINDER Branch 03 · Vehicle swap, chassis and identity lab.
   Lab  the bench state: wallet, garage and cars. No DOM. CinderVehicles decides every price, fit, weight and record.
        CinderEngine, ImpactLab and CinderSuspension supply power and times. Nothing here damages a part.
   Page the four tabs and the swap sheet. Names always go through textContent. */
const Lab = (() => {
'use strict';
const V = CinderVehicles, F = CinderFitment, S = CinderSuspension, K = CinderModifiers;
const C = V.prepareCatalog(DATA), FC = F.normalizeCatalog({ cars: DATA.cars, engines: DATA.engines, parts: DATA.parts, bay: DATA.bay, engine_groups: DATA.engine_groups, factory_baseline: DATA.factory_baseline });
const index = list => new Map(list.map(x => [x.id, x]));
const CAR = index(DATA.cars), ENG = index(DATA.engines), PART = index(DATA.parts), BOX = index(DATA.transmission_swaps);
const BRAKE = 'drivetrain_pro_auto_transbrake', START_CASH = 150000, MAX_LINK = 20000, STRIP = 'prepped_strip', STRIP_SEED = 1;
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o), money = n => '$' + Math.round(n).toLocaleString('en-US');
const no = (reason, more) => ({ ok: false, reason, ...more }), firstHard = q => q.diagnostics.find(d => d.severity === 'hard');

const paint = (id, label, hex) => ({ id, label, hex });
const PAINTS = [paint('renaissance_red', 'Renaissance Red', '#c1272d'), paint('ember_orange', 'Ember Orange', '#f06a28'), paint('signal_yellow', 'Signal Yellow', '#e8b923'), paint('pine_green', 'Pine Green', '#2f6b4f'),
  paint('harbor_blue', 'Harbor Blue', '#2f5f9e'), paint('asphalt_gray', 'Asphalt Gray', '#5b6166'), paint('chalk_white', 'Chalk White', '#e9e7e1'), paint('midnight_black', 'Midnight Black', '#17181a')];
const finish = id => ({ ...PAINTS.find(p => p.id === id) });
const PRESETS = [
  { key: 'civic', label: 'Civic Si EG', note: 'I4 turbo, ready for a Hellcat V8', car: 'honda_civic_si_hatch_eg_1992', opts: { originalFinish: finish('harbor_blue') },
    parts: ['turbo_tubular_equal_length_manifold', 'turbo_kt_35_sport', 'exhaust_3in_downpipe_catless', 'fuel_550cc_injector_set', 'intake_stainless_plenum'] },
  { key: 'fox', label: 'Fox Body 5.0 LX', note: 'Factory V8, manual', car: 'ford_mustang_5_0_lx_fox_body_1987', opts: { originalFinish: finish('asphalt_gray') } },
  { key: 'supra', label: 'Supra A80 #007/25', note: 'Collector edition', car: 'toyota_supra_turbo_a80_1993', opts: { originalFinish: finish('renaissance_red'), edition: { id: 'ed_lab_supra_a80', label: 'A80 Collector Series', serialNumber: 7, cap: 25 } } },
  { key: 'z33', label: '350Z Z33', note: 'Factory V6, manual', car: 'nissan_350z_z33_2003', opts: { originalFinish: finish('chalk_white') } },
  { key: 'plaid', label: 'Model S Plaid EV', note: 'Swaps are locked', car: 'tesla_model_s_plaid_gen1_2021', opts: { originalFinish: finish('midnight_black') } }
];
/** Sample Crate Motors in the item shape of core/rarity.js. */
const CRATES = [
  { engine: 'eng_thunder_v8_5_0l_na', prefix: 'engine_legendary_blueprinted', rarity: 'legendary', finishId: 'founders_gold_24k', finishLabel: '24K Founders Gold' },
  { engine: 'eng_kaze_i6_3_0l_tt', prefix: 'engine_epic_billet_milled', rarity: 'epic', finishId: 'titanium_heat_blued', finishLabel: 'Titanium Heat-Blued' }
];
const isEv = carId => CAR.get(carId).trans_type === 'ev';

// ---------- fit ----------
/** Which installed parts work. Quoting the gearbox already in the car returns the core's own verdict and changes nothing. */
function fitOf(v) {
  const id = v.build.transmissionId, q = V.quoteTransmissionSwap(C, v, id, id ? { ownedTransItem: { id } } : {});
  return { active: q.keptParts.map(p => p.partId), unused: q.unusedParts, moved: q.movedToGarageParts };
}
const engineSpec = (carId, engineId) => engineId ? FC.engines[engineId] : FC.cars[carId].engine;
const familyOf = v => V.toRaceOverrides(C, v).transFamily;
function whyNot(v, entry, rep) {
  const part = PART.get(entry.id), moved = rep.moved.find(m => m.partId === entry.id), idle = rep.unused.find(u => u.partId === entry.id);
  if (moved || idle) return (moved || idle).reason;
  if (entry.id === BRAKE && !V.canFitTransbrake(familyOf(v))) return 'The transbrake needs an automatic gearbox';
  const wrong = V.architectureMismatch(entry.engineFit, engineSpec(v.identity.carId, v.build.engineId), part.subcategory);
  if (wrong) return wrong;
  const d = F.validateBuild(FC, { car: v.identity.carId, engine: v.build.engineId, parts: v.build.parts.map(p => p.id) }).diagnostics.find(x => x.part_id === entry.id);
  return d ? d.reason : 'Does not fit this build';
}
const withParts = (v, parts) => ({ ...v, build: { ...v.build, parts } });
/** Fits one part, or takes one off. CinderFitment picks what shares the slot or loses its host. out lists the parts that leave the car. */
function changePart(v, partId, item, add) {
  const now = V.normalizeParts(C, v), build = { car: v.identity.carId, engine: v.build.engineId, parts: now.map(p => p.id) };
  const next = (add ? F.swapPart : F.removePart)(FC, build, partId).parts, stay = now.filter(p => next.includes(p.id) && !(add && p.id === partId));
  let car = withParts(v, add ? [...stay, item || { instanceId: null, id: partId }] : stay);
  car = withParts(car, V.normalizeParts(C, car));
  const rep = fitOf(car), good = new Set([...rep.active, ...rep.unused.map(u => u.partId)]);
  if (add && !rep.active.includes(partId)) return no(whyNot(car, car.build.parts.at(-1), rep), { noEffect: good.has(partId) });
  car = withParts(car, car.build.parts.filter(p => good.has(p.id)));
  return { ok: true, vehicle: car, out: now.filter(p => !car.build.parts.some(q => q.id === p.id)) };
}

// ---------- shared simulation ----------
/* RaceLab reads its gearbox from the transmission part slot, so each swap gearbox is shown to it as one. Tier 0 keeps it out of set bonuses.
   Ratings, ratios and shift times are the catalog's. Weight stays 0 here because CinderVehicles supplies the whole mass. */
const donor = DATA.parts.find(p => p.subcategory === 'transmission');
const boxParts = DATA.transmission_swaps.map(t => ({ ...donor, id: t.id, name: t.item_name, aliases: [], tier: 0, price: t.price, weight_lb: 0, fit: null, needs: undefined, perks: [], stats: { torque_capacity_lbft: t.torque_capacity_lbft },
  gear_ratios: t.gear_ratios, shift_time_ms: t.shift_time_ms, sets_trans: V.TRANS_FAMILY[t.type], bench: true }));
const benches = new Map();
/** One bench per engine prefix, so a Crate Motor runs with the ratings CinderModifiers gives it. */
function benchFor(v) {
  const id = v.build.engineId, mod = v.build.engineItem?.modifier || null, key = mod ? id + '|' + JSON.stringify(mod.deltas) : '';
  if (!benches.has(key)) {
    if (benches.size > 12) benches.clear();
    const engines = mod ? DATA.engines.map(e => e.id === id ? K.applyPartModifier(e, mod) : e) : DATA.engines;
    const M = ImpactLab.make({ ...DATA, engines, parts: [...DATA.parts, ...boxParts] }, Sim, CinderEngine);
    benches.set(key, { M, R: RaceLab.make(M, Sim), Fit: Sim(M.D) });
  }
  return benches.get(key);
}
/** The parts RaceLab accepts together, and the ones it does not. */
function accepted(Fit, car, engine, ids) {
  let list = [...ids]; const dropped = [];
  for (let b; (b = new Fit.Build(car, list, engine)).incompatible.length;) {
    const bad = new Set(b.incompatible.map(x => x[0]));
    dropped.push(...list.filter(id => bad.has((PART.get(id) || BOX.get(id)).name || BOX.get(id)?.item_name)));
    list = list.filter(id => !dropped.includes(id));
  }
  return { list, dropped };
}
const LINK_KEYS = ['mode', 'boost', 'nos', 'sets', 'combos', 'tune'];
const linkOf = v => plain(v.build.tune) && plain(v.build.tune.link) ? v.build.tune.link : {};
const simCache = new Map();
const simKey = v => JSON.stringify([v.identity.carId, v.build.engineId, v.build.engineItem?.modifier?.deltas, v.build.engineItem?.modifier?.id, v.build.transmissionId, v.build.transItem?.modifier?.deltas, v.build.parts, linkOf(v)]);
function cached(kind, v, make) {
  const key = kind + simKey(v);
  if (!simCache.has(key)) { if (simCache.size > 60) simCache.clear(); simCache.set(key, make()); }
  return simCache.get(key);
}
/** Power from the shared engine model, or null for an electric car. */
function power(v) {
  if (isEv(v.identity.carId)) return null;
  return cached('power', v, () => {
    const { M, R, Fit } = benchFor(v), info = V.toSuspensionChassisInfo(C, v), race = V.toRaceOverrides(C, v), own = race.transmissionId;
    const ids = own ? [...info.partIds.filter(id => PART.get(id).subcategory !== 'transmission'), own] : info.partIds, { list, dropped } = accepted(Fit, v.identity.carId, v.build.engineId, ids);
    const link = linkOf(v), build = { car: v.identity.carId, engine: v.build.engineId, parts: list, mode: 'protected', boost: null };
    for (const k of LINK_KEYS) if (link[k] != null) build[k] = link[k];
    const drive = S.fromRaceLab(R, M, build), { x } = drive.setup, top = (rows, f) => rows.reduce((a, r) => Math.max(a, f(r)), 0);
    return { drive, info, race, dropped, gears: drive.setup.gears, crankHp: x.crankHp, crankTq: x.engineTq, wheelHp: x.wheelHp, wheelTq: top(x.rows, r => r.wheelHp * 5252 / r.n), hold: x.hold,
      held: x.slip ? { by: ImpactLab.LABEL[x.slip.k] || x.slip.k, lbft: x.slip.hold } : null, action: x.action };
  });
}
/** One quarter mile in the 240 Hz chassis simulator, on the same prepared strip and seed every time. */
function strip(v) {
  const p = power(v);
  return p && cached('strip', v, () => {
    const rig = S.buildRig(p.info, p.info.partIds.map(id => PART.get(id))), pass = S.simulatePass(p.drive, rig, S.generateTrack(STRIP, STRIP_SEED));
    return { et: pass.et, sixtyFt: pass.sixtyFt, trapMph: pass.trap, rigCdA: rig.cdA };
  });
}
/** The factory gear ratios the shared simulation uses. The catalog has none for factory gearboxes. */
const factoryRatios = carId => isEv(carId) ? null : new (benchFor({ build: {} }).Fit.Build)(carId, [], null).gears()[0];

// ---------- #build= links ----------
/** The build in the form the 07 and 08 labs read, or null for an electric car. Their pages know no gearbox swap, so transSwapId and heldParts are extra fields they skip. */
function payload(v) {
  if (isEv(v.identity.carId)) return null;
  const { engineId, transmissionId } = v.build, ids = v.build.parts.map(p => p.id), link = linkOf(v);
  const asked = transmissionId ? ids.filter(id => PART.get(id).subcategory !== 'transmission') : ids, { list } = accepted(benchFor({ build: {} }).Fit, v.identity.carId, engineId, asked), held = ids.filter(id => !list.includes(id));
  const out = { car: v.identity.carId, engine: engineId, parts: list, mode: link.mode ?? 'protected', boost: link.boost ?? null };
  for (const k of [...LINK_KEYS.slice(2), 'suspension']) if (link[k] != null) out[k] = link[k];
  if (transmissionId) out.transSwapId = transmissionId;
  if (ids.includes(BRAKE)) out.transbrakeInstalled = true;
  if (held.length) out.heldParts = held;
  return out;
}
const encode = p => '#build=' + encodeURIComponent(JSON.stringify(p));
/** Reads a link from this lab or any other. Parts that are unknown, doubled or do not fit are left out and named. A broken car, engine or link is refused. */
function readLink(text, seed = 'link') {
  if (text.length > MAX_LINK) throw RangeError('The link is too long');
  const p = JSON.parse(decodeURIComponent(text.replace(/^#build=/, ''))), items = [];
  if (!plain(p) || !Array.isArray(p.parts) || p.parts.length > 100) throw TypeError('Invalid build');
  if (typeof p.car !== 'string' || !CAR.has(p.car)) throw Error('Unknown car');
  const engineId = p.engine ?? null; let transmissionId = p.transSwapId ?? null;
  if (isEv(p.car) ? engineId != null || transmissionId != null : engineId != null && !(ENG.has(engineId) && ENG.get(engineId).layout !== 'Electric')) throw Error('Invalid engine for this car');
  if (transmissionId != null && !BOX.has(transmissionId)) { items.push('Unknown gearbox left out'); transmissionId = null; }
  const ids = [], slots = new Set(), lost = [];
  for (const id of [...p.parts, ...(Array.isArray(p.heldParts) ? p.heldParts.slice(0, 40) : []), ...(p.transbrakeInstalled === true ? [BRAKE] : [])]) {
    if (ids.includes(id)) continue;
    if (typeof id !== 'string' || !PART.has(id)) { lost.push(String(id).slice(0, 40) + ' (not in the catalog)'); continue; }
    const slot = F.slotKey(PART.get(id)); if (slots.has(slot)) { lost.push(PART.get(id).name + ' (slot already used)'); continue; }
    slots.add(slot); ids.push(id);
  }
  const base = V.createVehicleInstance(C, p.car, { seed, owner: 'You', origin: 'link' }), link = {};
  for (const k of [...LINK_KEYS, 'suspension']) if (p[k] != null) link[k] = p[k];
  if (link.suspension && !plain(link.suspension)) delete link.suspension;
  let v = { ...base, build: { ...base.build, engineId, transmissionId, parts: ids.map(id => ({ instanceId: null, id })) } };
  v = withParts(v, V.normalizeParts(C, v));
  const rep = fitOf(v), good = new Set([...rep.active, ...rep.unused.map(u => u.partId)]);
  for (const e of v.build.parts) if (!good.has(e.id)) lost.push(PART.get(e.id).name + ' (' + whyNot(v, e, rep) + ')');
  v = withParts(v, v.build.parts.filter(e => good.has(e.id)));
  if (Object.keys(link).length) v.build.tune = { link };
  try { power(v); } catch (e) { v.build.tune = {}; items.push('Engine settings left out: ' + e.message); }
  if (lost.length) items.push('Parts left out: ' + lost.join('; '));
  return { vehicle: v, items };
}

// ---------- bench ----------
function create() {
  let S0, links = 0;
  const L = {};
  const reset = () => { S0 = { cash: START_CASH, carId: null, cars: {}, follow: {}, garage: { ownedEngines: [], ownedTransmissions: [], ownedParts: [], nextOwnedNum: 1 }, crates: 0 }; pickCar(PRESETS[0].car); };
  const car = () => S0.cars[S0.carId], put = v => { S0.cars[S0.carId] = v; };
  /** A car stays as you left it. Reset starts over. */
  function pickCar(carId) {
    if (!CAR.has(carId)) throw Error('Unknown car');
    if (!S0.cars[carId]) {
      const p = PRESETS.find(x => x.car === carId) || {}, v = V.createVehicleInstance(C, carId, { seed: 'lab', owner: 'You', ...p.opts });
      const kit = (p.parts || []).map(id => ({ instanceId: `kit-${p.key}-${id}`, id }));
      S0.cars[carId] = withParts(v, V.normalizeParts(C, withParts(v, kit)));
    }
    S0.carId = carId;
  }
  const short = (cost, what) => no(`${what} costs ${money(cost)} and you have ${money(S0.cash)}. Use +$50,000 to add test cash.`, { code: 'NO_CASH' });
  function store(g, parts) { for (const p of parts) g.ownedParts.push({ ...p, instanceId: p.instanceId ?? `part-${g.nextOwnedNum++}-lab` }); }
  /** The stored copy of a part that would work on this engine, or null. */
  const stored = (partId, engineId) => S0.garage.ownedParts.find(p => p.id === partId && !V.architectureMismatch(p.engineFit, engineSpec(S0.carId, engineId), PART.get(partId).subcategory)) || null;

  /** What fitting this part would take. */
  function offer(partId, item) {
    const v = car(), on = v.build.parts.find(p => p.id === partId);
    if (on) return { ok: true, fitted: true, price: 0 };
    const own = item || stored(partId, v.build.engineId), change = changePart(v, partId, own, true);
    return { ...change, fitted: false, owned: own, price: own ? 0 : PART.get(partId).price };
  }
  function buyPart(partId, item) {
    const o = offer(partId, item), name = PART.get(partId).name;
    if (o.fitted) return no(name + ' is already fitted');
    if (!o.ok) return no(name + ': ' + o.reason);
    if (o.price > S0.cash) return short(o.price, name);
    const g = { ...S0.garage, ownedParts: S0.garage.ownedParts.filter(p => p !== o.owned) };
    store(g, o.out); S0.cash -= o.price; S0.garage = g; put(o.vehicle);
    return { ok: true, name, charged: o.price, out: o.out.map(p => PART.get(p.id).name) };
  }
  function takeOff(partId) {
    const r = changePart(car(), partId, null, false), g = { ...S0.garage, ownedParts: [...S0.garage.ownedParts] };
    store(g, r.out); S0.garage = g; put(r.vehicle);
    return { ok: true, name: PART.get(partId).name, out: r.out.map(p => PART.get(p.id).name) };
  }

  const record = (list, ownedId) => ownedId ? S0.garage[list].find(o => o.ownedId === ownedId) || { ownedId } : null;
  const engineOpts = ownedId => ({ ownedEngineItem: record('ownedEngines', ownedId) });
  const peakTq = () => { try { return power(car())?.crankTq; } catch { return undefined; } };
  const transOpts = ownedId => ({ ownedTransItem: record('ownedTransmissions', ownedId), peakTqLbft: peakTq() });
  const quoteEngine = (id, ownedId) => V.quoteEngineSwap(C, car(), id, engineOpts(ownedId)), quoteTrans = (id, ownedId) => V.quoteTransmissionSwap(C, car(), id, transOpts(ownedId));
  const orderPrice = (order, engineId) => order.reduce((s, id) => s + (stored(id, engineId) ? 0 : PART.get(id).price), 0);
  /** Charges receipt.charged, then buys the ordered parts for the new setup. Everything is checked against the wallet first. */
  function swap(kind, id, ownedId, order) {
    const engine = kind === 'engine', q = engine ? quoteEngine(id, ownedId) : quoteTrans(id, ownedId);
    if (!q.ok) return no(firstHard(q).message, { code: firstHard(q).code });
    const total = q.advertisedTotal + orderPrice(order, engine ? id : car().build.engineId);
    if (total > S0.cash) return short(total, order.length ? 'This swap with its parts' : 'This swap');
    const r = engine ? V.applyEngineSwap(C, S0.garage, car(), id, engineOpts(ownedId)) : V.applyTransmissionSwap(C, S0.garage, car(), id, transOpts(ownedId));
    if (!r.ok) return no(r.diagnostics[0].message, { code: r.code });
    S0.cash -= r.receipt.charged; S0.garage = r.garage;
    const items = [], had = linkOf(r.vehicle);
    // Settings from a link were made for the old engine.
    if (engine && !r.receipt.noChange && Object.keys(had).length) { r.vehicle.build.tune = {}; items.push('Engine settings from the link were cleared for the new engine'); }
    put(r.vehicle);
    if (!r.receipt.noChange) (S0.follow[S0.carId] ||= {})[kind] = r.quote.supportingMods.filter(m => ['architecture_replacement', 'aspiration_change', 'driveline_replacement'].includes(m.kind) && m.candidates.length);
    const bought = [];
    for (const partId of order) { const b = buyPart(partId); if (b.ok) bought.push(b); else items.push('Not fitted: ' + b.reason); }
    return { ok: true, receipt: r.receipt, quote: r.quote, bought, items, notes: r.quote.diagnostics.filter(d => d.code === 'OEM_NOT_IN_GARAGE').map(d => d.message) };
  }
  /** Supporting parts still worth fitting: what the last swaps asked for and is not fitted, then a fresh check of the engine in the car. */
  function openMods() {
    const v = car(), slots = new Set(v.build.parts.map(p => F.slotKey(PART.get(p.id)))), f = S0.follow[S0.carId] || {}, id = v.build.engineId;
    const left = [...(f.engine || []), ...(f.trans || [])].filter(m => !m.candidates.some(c => slots.has(F.slotKey(PART.get(c.id)))));
    const fresh = id ? V.quoteEngineSwap(C, v, id, { ownedEngineItem: { id } }).supportingMods : [];
    return [...left, ...fresh];
  }
  function mint() {
    const n = S0.crates++, c = CRATES[n % CRATES.length], e = ENG.get(c.engine), serial = 7 + Math.floor(n / CRATES.length), cap = 50;
    if (serial > cap) return no('All 50 sample serials are out. Reset the lab to start again.');
    const mod = K.modifiersFor(e, 'engines', c.rarity).find(m => m.id === c.prefix), serialTag = `#${String(serial).padStart(3, '0')}/${cap}`;
    const item = { instanceId: `crate-${n + 1}`, id: e.id, itemId: e.id, kind: 'engines', name: e.item_name, category: 'crate_motor', rarity: c.rarity, finishId: c.finishId, finish: { id: c.finishId, label: c.finishLabel }, serial: serialTag,
      edition: { editionId: 'ed_lab_sample', name: 'Lab Sample Series', serial, cap }, source: 'lab_sample', modifier: K.markUpRoll(mod, c.rarity), reforgeCount: 0 };
    const g = { ...S0.garage, ownedEngines: [...S0.garage.ownedEngines] }, rec = { ownedId: `crate-own-${g.nextOwnedNum++}`, engineId: e.id, name: e.item_name, layout: e.layout, factoryHp: e.factory_hp, oemBound: false, engineItem: item };
    g.ownedEngines.push(rec); S0.garage = g;
    return { ok: true, record: rec, item };
  }
  /** The cash a sale would bring, or null for an engine that stays with its car. */
  const saleOf = ownedId => { const r = V.sellOwnedEngine(S0.garage, ownedId, C); return r.ok ? r.proceeds : null; };
  function sell(ownedId) {
    const r = V.sellOwnedEngine(S0.garage, ownedId, C);
    if (!r.ok) return no(r.diagnostics[0].message, { code: r.code });
    S0.garage = r.garage; S0.cash += r.proceeds;
    return { ok: true, proceeds: r.proceeds, name: r.sold.name };
  }
  const stockOf = v => ({ ...v, build: { engineId: null, engineItem: null, transmissionId: null, transItem: null, parts: [], tune: {} } });
  /** Logs a real shared-simulation pass and dyno pull onto the chassis. */
  function logRun(at) {
    const v = car(), p = power(v), s = strip(v);
    if (!p) return no('Electric cars have no shared powertrain model yet, so there is nothing to log.');
    const passed = V.recordRun(v, { kind: 'strip', distanceFt: 1320, et: s.et, trapMph: s.trapMph, sixtyFt: s.sixtyFt }, C, { at });
    put(V.recordRun(passed, { kind: 'dyno', peakHp: p.crankHp, peakTqLbft: p.crankTq }, C, { at }));
    return { ok: true, et: s.et, hp: p.crankHp };
  }
  function hydrate(text) {
    if (text.length > 300000) return no('This save is too long.');
    try {
      const v = V.hydrateVehicle(text);
      if (!CAR.has(v.identity.carId)) return no('Unknown car ' + String(v.identity.carId).slice(0, 60));
      if (!Array.isArray(v.build.parts) || !Array.isArray(v.provenance.history)) return no('This save has no part list or history.');
      const unknown = v.build.parts.map(p => typeof p === 'string' ? p : p?.id).filter(id => !PART.has(id)); if (unknown.length) return no('Unknown part ' + String(unknown[0]).slice(0, 60));
      if (isEv(v.identity.carId) && (v.build.engineId || v.build.transmissionId)) return no('Electric cars keep their factory drive units.');
      V.computeChassisSpecs(C, v); V.publicProvenanceCard(v, C); power(v);
      S0.cars[v.identity.carId] = v; S0.carId = v.identity.carId;
      return { ok: true, same: V.serializeVehicle(v) === text.trim() };
    } catch (e) { return no(e.message); }
  }
  function openLink(text) { const { vehicle, items } = readLink(text, 'link-' + ++links); S0.cars[vehicle.identity.carId] = vehicle; S0.carId = vehicle.identity.carId; delete S0.follow[S0.carId]; return items; }

  Object.assign(L, { reset, pickCar, car, put, offer, buyPart, takeOff, quoteEngine, quoteTrans, orderPrice, stored, swap, openMods, mint, saleOf, sell, stockOf, logRun, hydrate, openLink, peakTq,
    addCash: n => { S0.cash += n; }, state: () => S0,
    repaint: p => put(V.repaintVehicle(car(), p, { at: new Date().toISOString(), note: 'Repainted ' + p.label })),
    restorePaint: () => put(V.restoreOriginalFinish(car(), { at: new Date().toISOString(), note: 'Original finish restored' })),
    transfer: (owner, note) => { try { put(V.transferVehicle(car(), owner, { at: new Date().toISOString(), note: note || null })); return { ok: true }; } catch (e) { return no(e.message); } } });
  reset();
  return L;
}
return { create, PRESETS, PAINTS, CRATES, BRAKE, START_CASH, C, FC, CAR, ENG, PART, BOX, isEv, fitOf, familyOf, power, strip, factoryRatios, payload, encode, readLink, money, firstHard };
})();

if (typeof document !== 'undefined') (() => {
'use strict';
const V = CinderVehicles, F = CinderFitment, K = CinderModifiers, { PART, ENG, CAR, BOX, BRAKE, money } = Lab, L = Lab.create();
const $ = id => document.getElementById(id), finite = Number.isFinite;
const num = (x, d = 0) => !finite(x) ? '—' : (Number(x.toFixed(d)) + 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (x, d = 0) => !finite(x) ? '—' : (Number(x.toFixed(d)) > 0 ? '+' : '') + num(x, d);
/** Element builder. Text always goes through textContent, so catalog and player names are never parsed as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else if (k === 'k') n.dataset.k = v;
    else if (k.startsWith('aria-') || ['role', 'scope', 'colspan'].includes(k)) n.setAttribute(k, v); else if (k === 'width') n.style.width = v; else if (k === 'swatch') n.style.backgroundColor = v; else n[k] = v;
  }
  n.append(...kids.flat(Infinity).filter(k => k != null));
  return n;
}
const tag = (text, tone = '') => el('span', { class: 'tag ' + tone, text }), tags = (...list) => el('span', { class: 'tags' }, list), p = (text, cls = 'sub') => el('p', { class: cls, text });
const button = (k, text, onclick, more = {}) => el('button', { type: 'button', k, text, onclick, ...more });
const box = (title, ...kids) => el('section', { class: 'box' }, el('h2', { text: title }), kids);
const folds = new Map();
/** A section that stays open or closed when the page redraws. */
function fold(key, title, open, ...kids) {
  const n = el('details', { open: folds.get(key) ?? open }, el('summary', { text: title, k: 'fold:' + key }), kids);
  n.addEventListener('toggle', () => folds.set(key, n.open));
  return n;
}
/** Redraws without losing keyboard focus. */
function keepFocus(draw) {
  const k = document.activeElement?.dataset?.k; draw();
  if (k && document.activeElement?.dataset?.k !== k) document.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}
const carName = c => `${c.year_start} ${c.make} ${c.model}`, nameOf = id => PART.get(id)?.name || id, upper = s => String(s || '').toUpperCase();
const prefixed = (item, name) => item?.modifier?.label ? item.modifier.label + ' ' + name : name;
const factoryEngine = c => `Factory ${finite(c.displacement_l) && c.displacement_l ? c.displacement_l.toFixed(1) + 'L ' : ''}${c.engine_layout}`;
const BAY = { compact: 'Compact bay', mid: 'Mid bay', large: 'Large bay', xl: 'XL bay' }, MOUNT = { front_long: 'Front lengthwise', front_trans: 'Front sideways', mid_long: 'Mid lengthwise', mid_trans: 'Mid sideways', rear_long: 'Rear lengthwise', ev_chassis: 'EV floor' };
const FAMILY = { manual: 'Manual', auto: 'Automatic', dct: 'Dual-clutch', ev: 'Fixed gear' };
const induction = a => /turbo/i.test(a) ? 'turbo' : a === 'Supercharged' ? 'super' : a === 'Electric' ? 'ev' : 'na';
const chips = mod => K.formatDeltas(mod).map(d => tag(d.text, d.good ? 'ok' : 'bad'));

let tab = 'engines', filter = 'all', bay = 'any', sheet = null, armed = null, job = 0;
function say(title, items = [], bad = false) {
  const n = $('notice'); n.hidden = !title; if (!title) return n.replaceChildren();
  n.className = 'alert' + (bad ? ' bad' : ''); n.setAttribute('role', bad ? 'alert' : 'status');
  n.replaceChildren(el('b', { text: title }), ...(items.length ? [el('ul', {}, items.map(t => el('li', { text: t })))] : []), button('dismiss', 'Dismiss', () => say('')));
  n.scrollIntoView({ block: 'nearest' });
}
/** Runs a bench action, then redraws and reports. */
function act(result, title, items = []) { armed = null; render(); if (result.ok) say(title(result), items); else say(result.reason, [], true); return result.ok; }

// ---------- car and wallet ----------
function drawPresets() {
  $('presets').replaceChildren(...Lab.PRESETS.map(x => button('preset:' + x.key, '', () => { L.pickCar(x.car); $('search').value = ''; say(''); fillCars(); render(); }, { class: 'pick', id: 'preset-' + x.key })));
  Lab.PRESETS.forEach((x, i) => $('presets').children[i].append(el('b', { text: x.label }), el('small', { text: x.note })));
}
const allCars = [...CAR.values()].sort((a, b) => carName(a).slice(5).localeCompare(carName(b).slice(5)));
function fillCars() {
  const words = $('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean), id = L.car().identity.carId;
  const hits = allCars.filter(c => { const t = (carName(c) + ' ' + c.game_name + ' ' + c.engine_code + ' ' + c.chassis_code).toLowerCase(); return words.every(w => t.includes(w)); });
  const options = hits.map(c => el('option', { value: c.id, text: `${carName(c)} · ${c.game_name}` }));
  if (!hits.some(c => c.id === id)) options.unshift(el('option', { value: '', text: hits.length ? `Choose from ${hits.length} ${hits.length === 1 ? 'car' : 'cars'}` : 'No car matches' }));
  $('carSelect').replaceChildren(...options); $('carSelect').value = hits.some(c => c.id === id) ? id : ''; $('carCount').textContent = `${hits.length} of ${allCars.length} cars`;
}
function drawCar() {
  const v = L.car(), c = CAR.get(v.identity.carId), card = V.publicProvenanceCard(v, Lab.C), w = V.computeChassisSpecs(Lab.C, v).weight, g = L.state().garage, ev = Lab.isEv(c.id);
  for (const x of Lab.PRESETS) $('preset-' + x.key).setAttribute('aria-pressed', String(x.car === c.id));
  $('carKicker').textContent = c.game_name; $('carTitle').textContent = carName(c); $('buildLabel').textContent = card.currentBuildLabel;
  $('carTags').replaceChildren(tag(card.isOriginalPaint ? '[ORIG PAINT]' : '[REPAINTED]', card.isOriginalPaint ? 'ok' : ''), ...(card.serialTag ? [tag(card.serialTag, 'hot')] : []), ...(ev ? [tag('[EV LOCKED]', 'bad')] : []), ...(v.build.engineItem?.serial ? [tag('[CRATE] ' + v.build.engineItem.serial, 'hot')] : []), tag(num(w.totalWeightLb) + ' lb', 'mute'));
  $('cash').textContent = money(L.state().cash); $('nEngines').textContent = g.ownedEngines.length; $('nGearboxes').textContent = g.ownedTransmissions.length; $('nParts').textContent = g.ownedParts.length;
  drawLinks(v);
}
const LABS = [['tuning', '07 Tuning lab', '../07-tuning/CINDER-07-tuning.html'], ['racing', '08 Racing lab', '../08-racing/CINDER-08-racing.html'], ['suspension', '08 Suspension lab', '../08-suspension/CINDER-08-suspension.html'], ['strip', '08 Unified strip', '../08-unified-strip/CINDER-08-unified-strip.html']];
function drawLinks(v) {
  const load = Lab.payload(v), notes = [];
  if (!load) notes.push('[EV LOCKED] The other labs run combustion cars only.');
  else {
    if (load.transSwapId) notes.push('The other labs do not know gearbox swaps yet. They run the factory gearbox and skip the swap.');
    if (load.heldParts) notes.push('Held back from them: ' + load.heldParts.map(nameOf).join(', ') + '. This lab reads them again from the link.');
    if (v.build.engineItem?.modifier) notes.push('The Crate Motor prefix is not in the link. The other labs use the plain engine.');
  }
  $('labLinks').replaceChildren(...LABS.map(([key, label, href]) => el('a', { class: 'btn', id: 'link-' + key, k: 'link:' + key, text: load ? label : label + ' [LOCKED]', ...(load ? { href: href + Lab.encode(load) } : { role: 'link', 'aria-disabled': 'true' }) })));
  $('linkNotes').replaceChildren(...notes.map(t => p(t)));
}

// ---------- parts ----------
/** One part with its price and the button that fits, refits or removes it. */
function partRow(id, { item = null, key = 'row', note = '', extra = [] } = {}) {
  const part = PART.get(id), o = L.offer(id, item), k = `${key}:${item?.instanceId || id}`, name = item?.modifier ? prefixed(item, part.name) : part.name, bits = [note || `Tier ${part.tier} · ${signed(part.weight_lb, 1)} lb`];
  if (item?.engineFit) bits.push(`Made for ${item.engineFit.layout} ${upper(item.engineFit.valvetrain)}`);
  const go = () => act(L.buyPart(id, item), r => `Fitted ${r.name} for ${money(r.charged)}`, o.out?.length ? ['Moved to the garage: ' + o.out.map(x => nameOf(x.id)).join(', ')] : []);
  const btn = o.fitted ? button(k, 'Remove', () => act(L.takeOff(id), r => `${r.name} is in the garage`)) : !o.ok ? button(k, o.noEffect ? 'No gain here' : 'Does not fit', null, { disabled: true }) : button(k, o.owned ? 'Install owned · $0' : `Buy & install · ${money(o.price)}`, go, { class: 'primary' });
  return el('li', { class: 'part' }, el('div', {}, el('b', { text: name }), el('small', { text: bits.join(' · ') }), o.fitted ? tags(tag('[FITTED]', 'ok'), extra) : !o.ok ? tags(o.noEffect ? tag('[NO EFFECT]') : tag('[LOCKED]', 'bad'), extra) : extra.length ? tags(extra) : null, !o.fitted && !o.ok ? el('small', { text: o.reason }) : null), btn);
}
/** Parts one supporting-mod entry suggests. order is the list a swap sheet collects; without it the buttons buy at once. */
function modItem(m, seen, order) {
  const list = m.candidates || [], gearboxes = m.kind === 'drivetrain_torque', slot = list.map(c => c.id).join(), again = slot && seen.has(slot); seen.add(slot);
  const row = c => {
    if (c.fitsNow === false) return el('li', { class: 'part' }, el('div', {}, el('b', { text: c.name }), el('small', { text: `Tier ${c.tier} · needs a supercharger kit under the current fitment rules` }), tags(tag('[WARN] fitsNow: false', ''))), button('no:' + c.id, `Not yet · ${money(c.price)}`, null, { disabled: true }));
    const low = c.meetsRequirement === false ? [tag('[WARN] below the needed tier')] : [], note = `Tier ${c.tier}${c.hpSupport ? ` · supports ${num(c.hpSupport)} hp` : ''}`;
    if (!order) return partRow(c.id, { key: 'mod', note, extra: low });
    const on = order.includes(c.id), price = L.orderPrice([c.id], sheet.kind === 'engine' ? sheet.id : L.car().build.engineId);
    return el('li', { class: 'part' }, el('div', {}, el('b', { text: c.name }), el('small', { text: note }), low.length ? tags(low) : null), button('order:' + c.id, on ? `✓ In this order · ${money(price)}` : `Buy & install with swap · ${money(price)}`, () => toggleOrder(c.id), { 'aria-pressed': String(on) }));
  };
  const many = list.slice(3), key = `${order ? 'sheet' : 'open'}:${m.kind}:${m.slot || ''}`;
  const parts = gearboxes || again || !list.length ? [] : [el('ul', { class: 'list' }, list.slice(0, 3).map(row)), many.length ? fold(key, `${many.length} more`, false, el('ul', { class: 'list' }, many.map(row))) : null];
  return el('li', { class: 'mod' }, el('p', {}, tag('[WARN]'), ' ' + m.message), again ? p('Same parts as listed above.') : null, parts,
    gearboxes ? button('see-boxes' + (order ? '-sheet' : ''), `See ${list.length} gearboxes that hold it`, () => { closeSheet(); setTab('gearbox'); }) : null);
}

// ---------- tab 1: engines ----------
function engineRow(id) { const c = CAR.get(L.car().identity.carId), e = ENG.get(id); return e ? { hp: e.factory_hp, tq: e.factory_torque_lbft } : { hp: c.factory_hp, tq: c.factory_torque_lbft }; }
function priceTag(q, extra) { return el('span', { class: 'price', text: q.ok ? money(q.advertisedTotal) : '—' }, extra ? el('small', { text: extra }) : null); }
function lockTag(q) {
  const code = Lab.firstHard(q)?.code;
  return q.noChange ? tag('[INSTALLED]', 'ok') : !code ? null : /^EV_/.test(code) ? tag('[EV LOCKED]', 'bad') : code === 'ALREADY_INSTALLED' ? tag('[INSTALLED]', 'ok') : /^OEM_/.test(code) ? tag('[OEM BOUND]', 'bad') : tag('[LOCKED]', 'bad');
}
function engineCard(id, rec) {
  const q = L.quoteEngine(id, rec?.ownedId), v = L.car(), e = id ? ENG.get(id) : null, now = engineRow(v.build.engineId), to = rec?.oemBound ? { hp: rec.factoryHp, tq: null } : engineRow(id), item = rec?.engineItem, k = 'eng:' + (rec?.ownedId || id || 'stock');
  const title = rec ? prefixed(item, rec.name) : e ? e.item_name : factoryEngine(CAR.get(v.identity.carId));
  const head = [lockTag(q), rec?.oemBound ? tag('[OEM BOUND]') : null, item?.category === 'crate_motor' ? tag('[CRATE]', 'hot') : null, item?.serial ? tag(item.serial, 'hot') : null, rec && !rec.oemBound ? tag('[OWNED]', 'ok') : null].filter(Boolean).filter((t, i, a) => a.findIndex(x => x.textContent === t.textContent) === i);
  const delta = q.ok ? `${signed(to.hp - now.hp)} hp${to.tq == null ? '' : ` · ${signed(to.tq - now.tq)} lb-ft`} · ${signed(q.weightDeltaLb)} lb` : Lab.firstHard(q).message;
  const card = el('button', { type: 'button', class: 'card', k, onclick: () => openSheet('engine', id, rec?.ownedId) },
    el('span', { class: 'top' }, el('b', { text: title }), priceTag(q, q.ok && rec ? 'install only' : '')),
    el('span', { class: 'line', text: e ? `${num(e.factory_hp)} hp / ${num(e.factory_torque_lbft)} lb-ft · ${e.displacement_l ? e.displacement_l.toFixed(1) + 'L ' : ''}${e.layout} · ${e.aspiration} · ${num(e.weight_lb)} lb` : rec ? `${num(rec.factoryHp)} hp factory rating` : `${num(to.hp)} hp / ${num(to.tq)} lb-ft` }),
    el('span', { class: 'line strong', text: delta }), tags(head, e ? [tag(BAY[e.bay_size], 'mute'), tag(MOUNT[e.native_mount], 'mute')] : [], item?.modifier ? chips(item.modifier) : []));
  if (!rec) return card;
  const cash = L.saleOf(rec.ownedId), sure = armed === rec.ownedId;
  return el('div', { class: 'owned' }, card, cash == null ? p('Factory engines stay with their car and cannot be sold.') : button('sell:' + rec.ownedId, sure ? `Tap again to sell ${item?.serial || 'it'}` : `Sell for ${money(cash)} (70%)`, () => {
    if (item?.edition && !sure) { armed = rec.ownedId; return render(); }
    act(L.sell(rec.ownedId), r => `Sold ${r.name} for ${money(r.proceeds)}`);
  }));
}
function followBox() {
  const list = L.openMods(), seen = new Set();
  return list.length ? el('section', { class: 'box' }, fold('follow', `Supporting parts to consider (${list.length})`, true, p('Suggestions for the setup now in the car. None of them is required.'), el('ul', { class: 'list', id: 'openMods' }, list.map(m => modItem(m, seen, null))))) : null;
}
const FILTERS = [['all', 'All'], ['na', 'NA'], ['turbo', 'Turbo'], ['super', 'Supercharged'], ['owned', 'Owned']];
function drawEngines() {
  const v = L.car(), g = L.state().garage, ev = Lab.isEv(v.identity.carId), list = DATA.engines.filter(e => (filter === 'all' || induction(e.aspiration) === filter) && (bay === 'any' || e.bay_size === bay));
  const owned = g.ownedEngines.map(r => engineCard(r.oemBound ? null : r.engineId, r));
  const sizes = el('select', { k: 'bay', 'aria-label': 'Bay size', onchange: e => { bay = e.target.value; render(); } }, [['any', 'Any bay size'], ...Object.entries(BAY)].map(([value, text]) => el('option', { value, text }))); sizes.value = bay;
  $('panel-engines').replaceChildren(...[
    ev ? el('div', { class: 'alert bad' }, el('b', { text: '[EV LOCKED] Electric cars keep their factory drive units' }), p('No combustion engine fits this chassis. Pick another car to swap engines.', '')) : null, followBox(),
    box('Owned engines', p('Engines you pull or win wait here. An owned engine costs installation only.'), owned.length ? el('div', { class: 'cards', id: 'ownedEngines' }, owned) : p('None yet. Swap an engine or mint a sample Crate Motor.'), button('mint', 'Mint sample Crate Motor', () => act(L.mint(), r => `Minted ${prefixed(r.item, r.item.name)} ${r.item.serial}`, ['It is under Owned engines. Its unit price is $0, so you pay for installation only.']), { id: 'mint', class: 'primary' })),
    el('section', { class: 'box' }, el('h2', { text: 'Swap engines' }), p('Each price is the full total, installed. Changes compare catalog ratings and the whole car\'s weight with the setup in the car now.'),
      el('div', { class: 'filters', role: 'group', 'aria-label': 'Engine filter' }, FILTERS.map(([key, text]) => button('filter:' + key, text, () => { filter = key; render(); }, { 'aria-pressed': String(filter === key) }))), sizes,
      filter === 'owned' ? p(owned.length ? 'Your owned engines are listed above.' : 'You own no engines yet.') : el('div', { class: 'cards', id: 'engineCards' }, engineCard(null), list.map(e => engineCard(e.id))), filter !== 'owned' && !list.length ? p('No engine matches these filters.') : null)
  ].filter(Boolean));
}

// ---------- tab 2: gearboxes ----------
function meter(t, source) {
  const top = Math.max(125, t.pct || 0), word = { ok: '[OK]', warn: '[WARN]', critical: '[WARN] far over' }[t.severity];
  return el('div', { class: 'meterbox' }, tags(tag(word, t.severity === 'ok' ? 'ok' : t.severity === 'critical' ? 'bad' : ''), tag('Diagnostic Only · No Wear', 'mute')), el('div', { class: 'meter ' + t.severity, role: 'img', 'aria-label': t.message }, el('i', { width: (t.pct || 0) / top * 100 + '%' }), el('u', { width: 100 / top * 100 + '%' })), p(`${t.message}. ${source}`, ''));
}
function ladder(ratios, note) {
  if (!ratios) return p('One fixed gear.');
  return el('div', {}, el('ol', { class: 'ladder' }, ratios.map((r, i) => el('li', {}, el('span', { text: 'Gear ' + (i + 1) }), el('div', { class: 'bar' }, el('i', { width: r / ratios[0] * 100 + '%' })), el('b', { text: r.toFixed(2) }), el('small', { text: i ? `${num((1 - r / ratios[i - 1]) * 100)}% drop` : 'first' })))), note ? p(note) : null);
}
function transCard(id, rec) {
  const q = L.quoteTrans(id, rec?.ownedId), t = id ? BOX.get(id) : null, name = rec ? rec.name : t ? t.item_name : 'Factory ' + CAR.get(L.car().identity.carId).transmission;
  const head = [lockTag(q), rec?.oemBound ? tag('[OEM BOUND]') : null, rec && !rec.oemBound ? tag('[OWNED]', 'ok') : null, t?.drag_only ? tag('[DRAG ONLY]') : null, t ? tag(FAMILY[V.TRANS_FAMILY[t.type]], 'mute') : null, t?.clutchless_upshift ? tag('Clutchless upshift', 'mute') : null].filter(Boolean).filter((x, i, a) => a.findIndex(y => y.textContent === x.textContent) === i);
  return el('button', { type: 'button', class: 'card', k: 'trans:' + (rec?.ownedId || id || 'stock'), onclick: () => openSheet('trans', id, rec?.ownedId) },
    el('span', { class: 'top' }, el('b', { text: name }), priceTag(q, q.ok && rec ? 'install only' : '')),
    el('span', { class: 'line', text: t ? `${t.gears} gears · ${num(t.shift_time_ms)} ms shifts · holds ${num(t.torque_capacity_lbft)} lb-ft` : 'The gearbox this car was built with' }), el('span', { class: 'line strong', text: q.ok ? `${signed(q.weightDeltaLb)} lb` : Lab.firstHard(q).message }), tags(head));
}
const DRIVELINE = DATA.parts.filter(x => ['clutch', 'flywheel'].includes(x.subcategory) || x.subcategory === 'transmission' && x.id !== BRAKE);
function brakeBox() {
  const v = L.car(), family = Lab.familyOf(v), allowed = V.canFitTransbrake(family), on = v.build.parts.some(x => x.id === BRAKE), o = L.offer(BRAKE), part = PART.get(BRAKE);
  return box('Transbrake', tags(tag(on ? '[FITTED]' : allowed ? '[AVAILABLE]' : '[LOCKED]', on || allowed ? 'ok' : 'bad'), tag('Automatic only', 'mute')), p(allowed ? `${part.name} works beside this automatic gearbox. Holds the car on the line until you release it.` : `Needs an automatic gearbox. This car has: ${FAMILY[family]}.`),
    button('brake', on ? 'Remove transbrake' : !allowed ? 'Transbrake [LOCKED]' : o.owned ? 'Fit owned transbrake · $0' : `Fit transbrake · ${money(part.price)}`, () => on ? act(L.takeOff(BRAKE), () => 'Transbrake removed. It is in the garage') : act(L.buyPart(BRAKE), r => `Transbrake fitted for ${money(r.charged)}`), { id: 'transbrake', class: on || !allowed ? '' : 'primary', disabled: !on && !(allowed && o.ok), 'aria-pressed': String(on) }));
}
function drawGearbox() {
  const v = L.car(), g = L.state().garage, ev = Lab.isEv(v.identity.carId), race = V.toRaceOverrides(Lab.C, v), tq = L.peakTq(), live = finite(tq), peak = live ? tq : engineRow(v.build.engineId).tq;
  $('panel-gearbox').replaceChildren(...[
    ev ? el('div', { class: 'alert bad' }, el('b', { text: '[EV LOCKED] Electric cars have one fixed gear' }), p('They take no gearbox and no transbrake.', '')) : null, followBox(),
    el('section', { class: 'box', id: 'torqueMeter' }, el('h2', { text: 'Torque capacity' }), p(`${race.transName}${race.gears ? ` · ${race.gears} ${race.gears === 1 ? 'gear' : 'gears'}` : ''}`, 'strong'), meter(V.torqueDiagnostic(peak, race), live ? 'Peak torque comes from the shared engine simulation.' : 'Peak torque is the catalog rating.'), v.build.transmissionId ? null : p('[PROPOSED] A factory gearbox is rated at 1.6 times the torque of the engine the car was built with.')),
    ev ? null : brakeBox(),
    box('Swap gearboxes', p('Each price is the full total, installed. Adapter fees are [PROPOSED].'), g.ownedTransmissions.length ? el('div', { class: 'cards', id: 'ownedTrans' }, el('h3', { text: 'Owned gearboxes' }), g.ownedTransmissions.map(r => transCard(r.oemBound ? null : r.transmissionId, r))) : null, el('h3', { text: 'Catalog' }), el('div', { class: 'cards', id: 'transCards' }, transCard(null), DATA.transmission_swaps.map(t => transCard(t.id)))),
    ev ? null : el('section', { class: 'box' }, fold('driveline', 'Clutch, flywheel and gear sets', false, p('Parts for the gearbox now in the car.'), el('ul', { class: 'list', id: 'driveline' }, DRIVELINE.map(x => partRow(x.id, { key: 'drive' })))))
  ].filter(Boolean));
}

// ---------- tab 3: chassis ----------
function balance(label, b) {
  return el('div', { class: 'balance' }, el('b', { text: label }), el('div', { class: 'split', role: 'img', 'aria-label': `${label}: ${num(b.frontPct, 1)}% front, ${num(b.rearPct, 1)}% rear` }, el('i', { width: b.frontPct + '%', text: `F ${num(b.frontPct, 1)}%` }), el('u', { width: b.rearPct + '%', text: `R ${num(b.rearPct, 1)}%` })), el('small', { text: `Front axle ${num(b.frontAxleLb)} lb · rear axle ${num(b.rearAxleLb)} lb` }));
}
function table(caption, rows, id) {
  const cell = (x, d, unit) => typeof x === 'string' ? x : num(x, d) + unit;
  return el('table', { id }, el('caption', { text: caption }), el('thead', {}, el('tr', {}, ['', 'Stock', 'Now', 'Change'].map(text => el('th', { scope: 'col', text })))),
    el('tbody', {}, rows.map(([name, a, b, d = 0, unit = '']) => el('tr', {}, el('th', { scope: 'row', text: name }), el('td', { text: cell(a, d, unit) }), el('td', { text: cell(b, d, unit) }), el('td', { text: typeof a === 'number' && typeof b === 'number' ? Math.abs(b - a) < .5 / 10 ** d ? 'same' : signed(b - a, d) : a === b ? 'same' : 'changed' })))));
}
const bySub = f => DATA.parts.filter(f).sort((a, b) => a.price - b.price), KITS = bySub(x => x.subcategory === 'suspension'), RODS = bySub(x => x.slot === 'rear_link');
/** A slot picker. Choosing a part buys it, or refits one you own. */
function slotSelect(id, label, list, stock) {
  const fitted = L.car().build.parts.find(x => list.some(y => y.id === x.id))?.id || '';
  const options = list.map(x => { const o = L.offer(x.id); return el('option', { value: x.id, disabled: !o.fitted && !o.ok, text: o.fitted ? x.name + ' (fitted)' : o.ok ? `${x.name} · ${o.owned ? 'owned, $0' : money(o.price)}` : `${x.name} [LOCKED] ${o.noEffect ? 'no gain here' : 'does not fit'}` }); });
  const s = el('select', { id, k: id, onchange: e => { const to = e.target.value; if (to) act(L.buyPart(to), r => `Fitted ${r.name} for ${money(r.charged)}`); else act(L.takeOff(fitted), r => `${r.name} is in the garage`); } }, el('option', { value: '', text: stock }), options);
  s.value = fitted; return el('label', { text: label }, s);
}
function drawChassis() {
  const v = L.car(), stock = L.stockOf(v), a = V.computeChassisSpecs(Lab.C, stock), b = V.computeChassisSpecs(Lab.C, v), w = b.weight, x = b.balance;
  $('panel-chassis').replaceChildren(...[
    el('section', { class: 'box', id: 'livePreview' }, el('h2', { text: 'Power and quarter mile' }), el('div', { id: 'live' }, p('Running the shared simulation…'))),
    el('section', { class: 'box' }, el('h2', { text: 'Weight and balance' }), balance('Stock', a.balance), balance('Now', x),
      table('Weight', [['Curb', a.weight.stockCurbLb, w.stockCurbLb, 0, ' lb'], ['Engine', 0, w.engineDeltaLb, 1, ' lb'], ['Gearbox', 0, w.transDeltaLb, 1, ' lb'], ['Parts', 0, w.partsDeltaLb, 1, ' lb'], ['Total', a.weight.totalWeightLb, w.totalWeightLb, 1, ' lb'], ['Total mass', a.weight.totalMassKg, w.totalMassKg, 1, ' kg'], ['hp per 1,000 lb', a.weight.hpPer1000Lb, w.hpPer1000Lb, 1]], 'weightTable'),
      p(`[PROPOSED] The catalog has no factory gearbox weights. This car is assumed to have a ${num(w.stockTransWeightLb)} lb one. hp per 1,000 lb uses the engine's catalog rating.`),
      table('Balance', [['Front share', a.balance.frontPct, x.frontPct, 1, '%'], ['Engine shift', 0, x.engineBiasDeltaPct, 2, ' pts'], ['Oversize shift', 0, x.oversizeBiasPct, 2, ' pts'], ['Gearbox shift', 0, x.transBiasDeltaPct, 2, ' pts'], ['Body part shift', 0, x.partsBiasPct, 2, ' pts'], ['Wheelbase', a.balance.wheelbaseM, x.wheelbaseM, 3, ' m'], ['CG height', a.balance.cgHeightM, x.cgHeightM, 3, ' m']], 'balanceTable'), p('[PROPOSED] Front share, wheelbase and CG height are estimates by drivetrain, weight and body.')),
    el('section', { class: 'box' }, el('h2', { text: 'Suspension and stiffness' }), p('Choosing a part buys it, or refits one you own.'), el('div', { class: 'pair' }, slotSelect('kitSelect', 'Suspension', KITS, 'Factory suspension'), slotSelect('linkSelect', 'Rear links', RODS, 'Factory links')),
      el('ul', { class: 'list', id: 'quickParts' }, ['suspension_lowering_springs', 'chassis_battery_relocation', 'weight_reduction_carbon_fiber_hood', 'chassis_subframe_connectors'].map(id => partRow(id, { key: 'quick' }))),
      table('Suspension', [['Kit', a.suspension.kitLabel, b.suspension.kitLabel], ['Links', a.suspension.linkLabel, b.suspension.linkLabel], ['Front ride rate', a.suspension.frontHz, b.suspension.frontHz, 2, ' Hz'], ['Rear ride rate', a.suspension.rearHz, b.suspension.rearHz, 2, ' Hz'], ['Front wheel rate', a.suspension.frontWheelRateNPerM, b.suspension.frontWheelRateNPerM, 0, ' N/m'], ['Rear wheel rate', a.suspension.rearWheelRateNPerM, b.suspension.rearWheelRateNPerM, 0, ' N/m'],
        ['Front static sag', a.suspension.staticFrontSagMm, b.suspension.staticFrontSagMm, 1, ' mm'], ['Rear static sag', a.suspension.staticRearSagMm, b.suspension.staticRearSagMm, 1, ' mm'], ['Ride drop', a.suspension.rideHeightDropMm, b.suspension.rideHeightDropMm, 1, ' mm'], ['Stiffness points', a.suspension.chassisStiffness, b.suspension.chassisStiffness], ['Anti-squat', a.suspension.antiSquatPct, b.suspension.antiSquatPct, 0, '%']], 'suspTable'), p('Wheel rates cover both wheels of an axle.')),
    el('section', { class: 'box' }, el('h2', { text: 'Drag and aero' }), tags(tag('[PROPOSED]'), tag(b.aero.body, 'mute')), table('Aero', [['Cd', a.aero.cd, b.aero.cd, 3], ['Frontal area', a.aero.frontalAreaM2, b.aero.frontalAreaM2, 2, ' m²'], ['CdA', a.aero.cdA, b.aero.cdA, 3, ' m²'], ['Ride drop cut', a.aero.rideDropReductionPct, b.aero.rideDropReductionPct, 1, '%']], 'aeroTable'), p(`The simulator still uses a fixed 0.65 m² for every car. This car's proposed CdA is ${signed((b.aero.cdA / .65 - 1) * 100, 1)}% against that, and the quarter mile above does not use it until core/suspension.js reads it.`))
  ]);
  drawLive(v, stock);
}
function drawLive(v, stock) {
  const mine = ++job, slot = $('live');
  if (Lab.isEv(v.identity.carId)) return slot.replaceChildren(tags(tag('[EV LOCKED]', 'bad')), p('The shared engine model covers combustion engines only, so this car shows its specs without a power curve or quarter mile. Everything below is live.', ''));
  // Two passes take a moment on a phone, so the page draws first.
  setTimeout(() => {
    if (mine !== job || !slot.isConnected) return;
    try {
      const a = Lab.power(stock), b = Lab.power(v), sa = Lab.strip(stock), sb = Lab.strip(v), tile = (id, k, value, was) => el('div', {}, el('dt', { text: k }), el('dd', { id, text: value }), el('small', { text: 'stock ' + was }));
      slot.replaceChildren(...[el('dl', { class: 'tiles' }, tile('crankHp', 'Crank hp', num(b.crankHp), num(a.crankHp)), tile('crankTq', 'Crank lb-ft', num(b.crankTq), num(a.crankTq)), tile('wheelHp', 'Wheel hp', num(b.wheelHp), num(a.wheelHp)), tile('wheelTq', 'Wheel lb-ft', num(b.wheelTq), num(a.wheelTq)), tile('sixty', '60 ft', num(sb.sixtyFt, 3) + ' s', num(sa.sixtyFt, 3)), tile('quarter', 'Quarter mile', num(sb.et, 3) + ' s', num(sa.et, 3)), tile('trap', 'Trap', num(sb.trapMph, 1) + ' mph', num(sa.trapMph, 1))),
        b.held ? el('div', { class: 'alert' }, tag('[WARN]'), p(`The driveline holds delivered torque to ${num(b.held.lbft)} lb-ft at the ${b.held.by.toLowerCase()}, so wheel numbers stay low. Stronger driveline parts release the rest.`, '')) : null,
        b.dropped.length ? p('Left out of the simulation: ' + b.dropped.map(nameOf).join(', ')) : null,
        v.build.engineItem?.modifier ? p(`${v.build.engineItem.modifier.label} prefix is included, using the ratings core/modifiers.js gives it.`) : null,
        v.build.transmissionId && v.build.parts.some(x => x.id === BRAKE) ? p('The simulator has no transbrake launch for a swapped gearbox yet, so it changes nothing here except weight.') : null,
        p('Wheel torque is before gearing. Same prepared strip and automatic driver each time. Drag uses the simulator\'s fixed 0.65 m².')].filter(Boolean));
    } catch (e) { slot.replaceChildren(tags(tag('[WARN]')), p('This build could not be simulated: ' + e.message, '')); }
  }, 30);
}

// ---------- tab 4: identity ----------
const paintName = x => typeof x === 'string' ? x : String(x?.label ?? x?.id ?? 'Unnamed'), when = at => typeof at === 'string' ? at.slice(0, 16).replace('T', ' ') + ' UTC' : 'No date', who = o => typeof o === 'string' ? o : o == null ? 'Nobody' : String(o.name ?? o.id ?? 'Unnamed');
const RECORDS = [['bestEt', 'Quarter mile', 3, ' s'], ['bestTrapMph', 'Trap speed', 1, ' mph'], ['bestSixtyFt', '60 ft', 3, ' s'], ['peakHp', 'Crank hp', 0, ' hp'], ['peakTqLbft', 'Crank torque', 0, ' lb-ft']];
const EVENT = { minted: h => `Acquired by ${who(h.owner)}`, transfer: h => `${who(h.from)} to ${who(h.to)}`, repaint: h => `Painted ${paintName(h.paint)}` };
let draft = '';
function drawIdentity() {
  const v = L.car(), c = V.publicProvenanceCard(v, Lab.C), id = v.identity, now = v.visual.paint, orig = c.isOriginalPaint, ev = Lab.isEv(id.carId), facts = (...rows) => el('dl', { class: 'facts' }, rows.map(([k, x]) => el('div', {}, el('dt', { text: k }), el('dd', { text: x }))));
  const same = (a, b) => (a?.id ?? a) === (b?.id ?? b), choices = [id.originalFinish, ...Lab.PAINTS.filter(x => !same(x, id.originalFinish))];
  $('panel-identity').replaceChildren(
    el('section', { class: 'box plate', id: 'card' }, el('span', { class: 'kicker', text: 'Public provenance card' }), el('div', { class: 'row' }, el('h2', { text: c.carName }), c.serialTag ? el('strong', { class: 'serial', id: 'serial', text: c.serialTag }) : null), tags(tag(orig ? '[ORIG PAINT]' : '[REPAINTED]', orig ? 'ok' : ''), tag(c.visibility === 'public' ? 'Public' : 'Private', 'mute')),
      facts(['VIN', c.vin || 'Hidden'], ['Edition', c.edition ? `${c.edition.label}, ${c.edition.cap} made` : 'Open production'], ['Original finish', paintName(id.originalFinish)], ['Paint now', paintName(now)], ['Owner', who(c.currentOwner)], ['First owner', who(c.originalOwner)], ['Transfers', String(c.transferCount)], ['Build', c.currentBuildLabel])),
    box('Paint', p('Paint is cosmetic. The serial and original finish never change.'), el('div', { class: 'swatches', role: 'group', 'aria-label': 'Paint' }, choices.map(x => el('button', { type: 'button', k: 'paint:' + (x?.id ?? x), 'aria-pressed': String(same(x, now)), onclick: () => { L.repaint(x); render(); } }, el('i', { swatch: x?.hex }), el('span', { text: paintName(x) + (same(x, id.originalFinish) ? ' (original)' : '') })))), button('restore', 'Restore original finish', () => { L.restorePaint(); render(); say('Original finish restored'); }, { id: 'restorePaint', disabled: orig })),
    box('All-time chassis records', p('Each record keeps the engine, gearbox and weight that set it, whatever you swap later.'), el('table', { id: 'records', class: 'records' }, el('caption', { text: 'Records' }), el('tbody', {}, RECORDS.map(([key, label, d, unit]) => { const r = c.records[key]; return el('tr', {}, el('th', { scope: 'row', text: label }), el('td', {}, el('b', { text: r ? num(r.value, d) + unit : 'No run yet' }), r ? el('small', { text: `${r.snapshot?.engineName} · ${r.snapshot?.transName} · ${num(r.snapshot?.weightLb)} lb` }) : null)); }))),
      p(`Strip passes ${num(v.telemetry.stripPasses)} · Dyno pulls ${num(v.telemetry.dynoPulls)} · ${num(v.telemetry.odometerMiles, 2)} miles`), ev ? p('[EV LOCKED] No shared powertrain model covers electric cars yet, so there is nothing to log.') : null,
      button('log', 'Log Current Setup Pass / Dyno', () => { try { act(L.logRun(new Date().toISOString()), r => `Logged ${num(r.et, 3)} s and ${num(r.hp)} crank hp`); } catch (e) { say('This build could not be simulated: ' + e.message, [], true); } }, { id: 'logRun', class: 'primary', disabled: ev })),
    box('Transfer ownership', el('form', { onsubmit: e => { e.preventDefault(); const to = $('nextOwner').value.trim(); act(L.transfer(to, $('transferNote').value.trim()), () => 'Transferred to ' + to); } }, el('div', { class: 'pair' }, el('label', { text: 'New owner' }, el('input', { id: 'nextOwner', maxLength: 40, required: true, autocomplete: 'off' })), el('label', { text: 'Note (optional)' }, el('input', { id: 'transferNote', maxLength: 80, autocomplete: 'off' }))), el('button', { type: 'submit', id: 'transfer', k: 'transfer', text: 'Transfer ownership' }))),
    box('Provenance timeline', el('ol', { class: 'timeline', id: 'timeline' }, v.provenance.history.map(h => el('li', {}, el('b', { text: (EVENT[h?.kind] || (() => String(h?.kind ?? 'Event')))(h) }), el('small', { text: when(h?.at) + (h?.note ? ' · ' + String(h.note) : '') }))))),
    box('Save and load', p('Export copies this car as JSON. Load reads it back, checks it and freezes its identity again. The wallet and garage are not included.'), el('label', { text: 'Vehicle JSON' }, el('textarea', { id: 'json', rows: 5, spellcheck: false, value: draft, oninput: e => { draft = e.target.value; } })), el('div', { class: 'pair' }, button('export', 'Export this car', () => { draft = V.serializeVehicle(L.car()); $('json').value = draft; say(`Exported ${num(draft.length)} characters`); }, { id: 'exportJson' }), button('hydrate', 'Load JSON', () => { const r = L.hydrate($('json').value); if (r.ok) fillCars(); act(r, () => r.same ? 'Loaded. [MATCH] The save reads back exactly' : 'Loaded. Missing fields were filled in'); }, { id: 'hydrateJson' })))
  );
}

// ---------- garage ----------
function drawGarage() {
  const list = L.state().garage.ownedParts;
  $('garageBody').replaceChildren(fold('stored', `Stored parts (${list.length})`, false, list.length ? el('ul', { class: 'list', id: 'storedParts' }, list.map(x => partRow(x.id, { item: x, key: 'own' }))) : p('Parts that leave a car wait here with their engine tag.')));
}

// ---------- swap sheet ----------
function openSheet(kind, id, ownedId = null) { sheet = { kind, id: id ?? null, ownedId, order: [], error: '' }; drawSheet(); if (!$('sheet').open) $('sheet').showModal(); $('sheetBody').scrollTop = 0; $('sheetClose').focus({ preventScroll: true }); }
function closeSheet() { if ($('sheet').open) $('sheet').close(); }
function toggleOrder(id) {
  const slot = F.slotKey(PART.get(id)), on = sheet.order.includes(id);
  sheet.order = sheet.order.filter(x => x !== id && F.slotKey(PART.get(x)) !== slot); if (!on) sheet.order.push(id); sheet.error = ''; drawSheet();
}
const fitTag = f => f ? `${f.layout} · ${f.cylinders} cyl · ${upper(f.valvetrain)} · ${f.aspiration}` : '';
function drawSheet() {
  const engine = sheet.kind === 'engine', q = engine ? L.quoteEngine(sheet.id, sheet.ownedId) : L.quoteTrans(sheet.id, sheet.ownedId), v = L.car(), g = L.state().garage, rec = sheet.ownedId ? (engine ? g.ownedEngines : g.ownedTransmissions).find(o => o.ownedId === sheet.ownedId) : null, item = rec?.engineItem || rec?.transItem;
  const e = sheet.id && engine ? ENG.get(sheet.id) : null, t = sheet.id && !engine ? BOX.get(sheet.id) : null, c = CAR.get(v.identity.carId);
  $('sheetTitle').textContent = sheet.id ? prefixed(item, e ? e.item_name : t.item_name) : engine ? 'Restore ' + factoryEngine(c) : 'Restore factory ' + c.transmission;
  const hard = Lab.firstHard(q), total = q.advertisedTotal + L.orderPrice(sheet.order, engine ? sheet.id : v.build.engineId), cash = L.state().cash, seen = new Set(), body = [];
  if (hard) body.push(el('div', { class: 'alert' + (hard.code === 'ALREADY_INSTALLED' ? '' : ' bad') }, lockTag(q), p(hard.message, '')));
  else {
    const A = q.chassisBefore, B = q.chassisAfter, before = engine ? engineRow(v.build.engineId) : null, to = engine ? engineRow(sheet.id) : null;
    body.push(el('div', {}, tags(item?.category === 'crate_motor' ? tag('[CRATE]', 'hot') : null, item?.serial ? tag(item.serial, 'hot') : null, item?.finish ? tag(String(item.finish.label), 'mute') : null, item?.modifier ? chips(item.modifier) : null, q.dragOnly ? tag('[DRAG ONLY]') : null, e ? [tag(BAY[e.bay_size], 'mute'), tag(MOUNT[e.native_mount], 'mute')] : null),
      p(engine ? `${num(to.hp)} hp / ${num(to.tq)} lb-ft catalog rating, ${signed(to.hp - before.hp)} hp and ${signed(to.tq - before.tq)} lb-ft against the engine in the car.` : t ? `${FAMILY[q.transFamily]} · ${t.gears} gears · ${num(t.shift_time_ms)} ms shifts · holds ${num(t.torque_capacity_lbft)} lb-ft.` : 'The gearbox this car was built with.', '')));
    body.push(el('section', {}, el('h3', { text: 'Itemized price' }), el('table', { id: 'breakdown', class: 'money', 'aria-label': 'Itemized price' }, el('tbody', {}, q.breakdown.map(l => el('tr', {}, el('th', { scope: 'row' }, l.label, el('small', { text: l.note })), el('td', { text: money(l.amount) }))), sheet.order.map(id => el('tr', {}, el('th', { scope: 'row' }, nameOf(id), el('small', { text: 'Supporting part' })), el('td', { text: money(L.orderPrice([id], engine ? sheet.id : v.build.engineId)) }))),
      el('tr', { class: 'sum' }, el('th', { scope: 'row', text: 'Total' }), el('td', { id: 'sheetTotal', text: money(total) })), el('tr', {}, el('th', { scope: 'row', text: 'Install' }), el('td', { text: `Instant · ${q.installTimeSec} s` }))))));
    body.push(el('section', { id: 'beforeAfter' }, el('h3', { text: 'Weight and balance' }), balance(`Before · ${num(A.weight.totalWeightLb)} lb`, A.balance), balance(`After · ${num(B.weight.totalWeightLb)} lb (${signed(q.weightDeltaLb)})`, B.balance)));
    if (!engine) body.push(el('section', {}, el('h3', { text: 'Gear ratios' }), ladder(t ? t.gear_ratios : Lab.factoryRatios(c.id), t ? '' : 'The shared simulation\'s factory ratios.')), el('section', {}, el('h3', { text: 'Torque capacity' }), meter(q.torque, 'Peak torque is for the engine in the car.')));
    const names = list => list.map(x => nameOf(x.partId)).join(', ');
    body.push(el('section', { id: 'partsDiff' }, el('h3', { text: 'Parts on the car' }), p(q.keptParts.length ? `Kept (${q.keptParts.length}): ${names(q.keptParts)}` : 'Kept: none', ''), q.unusedParts.length ? p(`Kept but idle (${q.unusedParts.length}): ${names(q.unusedParts)}`, '') : null, p(q.movedToGarageParts.length ? `To the garage (${q.movedToGarageParts.length}), nothing is lost:` : 'To the garage: none', ''),
      q.movedToGarageParts.length ? el('ul', { class: 'list' }, q.movedToGarageParts.map(x => el('li', {}, el('b', { text: nameOf(x.partId) }), x.engineFit ? el('small', { text: 'Engine tag kept: ' + fitTag(x.engineFit) }) : null, el('small', { text: x.reason })))) : null));
    const notes = q.diagnostics.filter(d => d.severity === 'soft'); if (notes.length) body.push(el('section', {}, el('h3', { text: 'Notes' }), el('ul', { class: 'list' }, notes.map(d => el('li', { text: d.message })))));
    if (q.supportingMods.length) body.push(el('section', {}, el('h3', { text: `Supporting parts (${q.supportingMods.length})` }), p('Optional. Add any to this order, or buy them after the swap.'), el('ul', { class: 'list', id: 'sheetMods' }, q.supportingMods.map(m => modItem(m, seen, sheet.order)))));
  }
  const short = total > cash, can = !hard && !q.noChange;
  keepFocus(() => {
    const at = $('sheetBody').scrollTop; $('sheetBody').replaceChildren(...body); $('sheetBody').scrollTop = at;
    $('sheetMsg').textContent = sheet.error || (can ? short ? `You have ${money(cash)}, ${money(total - cash)} short.` : `You have ${money(cash)}, ${money(cash - total)} after this.` : hard ? hard.message : 'This is already in the car.'); $('sheetMsg').className = 'sub' + (short || sheet.error ? ' short' : '');
    $('confirm').textContent = can ? `${sheet.id ? engine ? 'Swap engine' : 'Swap gearbox' : 'Restore'} · ${money(total)}` : hard && hard.code !== 'ALREADY_INSTALLED' ? '[LOCKED]' : 'Already installed'; $('confirm').disabled = !can;
  });
}
function confirmSwap() {
  const { kind, id, ownedId, order } = sheet, r = L.swap(kind, id, ownedId, order);
  if (!r.ok) { sheet.error = r.reason; return drawSheet(); }
  closeSheet(); armed = null; render();
  const items = [`Charged ${money(r.receipt.charged)}. Installed instantly.`, ...r.notes, ...r.bought.map(b => `Fitted ${b.name} for ${money(b.charged)}`), ...r.items], n = r.quote.movedToGarageParts.length;
  if (n) items.splice(1, 0, `${n} ${n === 1 ? 'part' : 'parts'} moved to the garage.`);
  say(`${kind === 'engine' ? r.quote.engineName : r.quote.transName} is in the car`, items);
}

// ---------- page ----------
const TABS = { engines: drawEngines, gearbox: drawGearbox, chassis: drawChassis, identity: drawIdentity };
function render() { keepFocus(() => { job++; drawCar(); drawGarage(); TABS[tab](); }); }
function setTab(key, focus) {
  tab = key;
  for (const k of Object.keys(TABS)) { const on = k === key; $('tab-' + k).setAttribute('aria-selected', String(on)); $('tab-' + k).tabIndex = on ? 0 : -1; $('panel-' + k).hidden = !on; if (!on) $('panel-' + k).replaceChildren(); }
  if (focus) $('tab-' + key).focus(); render();
}
for (const k of Object.keys(TABS)) $('tab-' + k).onclick = () => { armed = null; say(''); setTab(k); };
$('tabs').onkeydown = e => { const keys = Object.keys(TABS), i = keys.indexOf(tab), to = { ArrowRight: i + 1, ArrowLeft: i + 3, Home: 0, End: 3 }[e.key]; if (to != null) { e.preventDefault(); setTab(keys[to % 4], true); } };
$('search').oninput = fillCars;
$('carSelect').onchange = e => { if (!e.target.value) return; L.pickCar(e.target.value); say(''); render(); };
$('addCash').onclick = () => { L.addCash(50000); render(); };
$('resetLab').onclick = () => { L.reset(); $('search').value = ''; draft = ''; filter = 'all'; bay = 'any'; armed = null; folds.clear(); fillCars(); render(); say('Lab reset. Cash, garage and cars are back to the start.'); };
$('confirm').onclick = confirmSwap; $('sheetClose').onclick = closeSheet;
$('sheet').onclick = e => { if (e.target === $('sheet')) closeSheet(); };
$('sheet').onclose = () => { if (!$('sheet').open) sheet = null; };
function fromHash() {
  if (!location.hash.startsWith('#build=')) return;
  let items; try { items = L.openLink(location.hash); } catch (e) { say('Could not load the build link', [e.message], true); return; }
  closeSheet(); fillCars(); render(); say('Build loaded from the link', items);
}
drawPresets(); fillCars(); setTab('engines'); fromHash();
window.addEventListener('hashchange', fromHash);
})();
