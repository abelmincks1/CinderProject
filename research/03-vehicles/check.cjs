/* Checks for the vehicle lab. No packages needed.
   node check.cjs             bundle, source rules and the bench logic behind the page
   node check.cjs --browser   the same, plus the real page in Edge or Chrome at four sizes (set BROWSER_PATH to choose one)
   SHOTS=<folder> saves screenshots. --size N runs one browser size. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { execFileSync, spawnSync, spawn } = require('node:child_process'), { pathToFileURL } = require('node:url');
const here = __dirname, root = path.join(here, '..', '..'), bundle = path.join(here, 'CINDER-03-vehicles.html');
const lf = s => s.replaceAll('\r\n', '\n'), text = f => lf(fs.readFileSync(path.join(root, f), 'utf8')), plain = x => JSON.parse(JSON.stringify(x));
const raw = f => JSON.parse(text('game/data/' + f + '.json'));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinder03-'));
process.on('exit', () => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch {} });
const tests = [], test = (name, fn) => tests.push([name, fn]);
const MODULES = ['game/web/sim_lab/engine.js', 'engine/cinder-engine.js', 'core/fitment.js', 'core/suspension.js', 'core/modifiers.js', 'core/vehicles.js', 'research/06-boost/headers.js', 'research/04-parts-impact/combos.js', 'research/04-parts-impact/impact.js', 'research/08-racing/race.js', 'research/03-vehicles/app.js'];
const html = lf(fs.readFileSync(bundle, 'utf8')), scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

// The page's own scripts, without a document, so the bench half runs as it does in the browser.
const page = vm.createContext({ console });
for (const s of scripts) vm.runInContext(s, page);
const { Lab, V, S, R, Fit } = vm.runInContext('(()=>{const M=ImpactLab.make(DATA,Sim,CinderEngine);return {Lab,V:CinderVehicles,S:CinderSuspension,R:RaceLab.make(M,Sim),Fit:Sim(DATA)}})()', page);
const CIVIC = 'honda_civic_si_hatch_eg_1992', FOX = 'ford_mustang_5_0_lx_fox_body_1987', SUPRA = 'toyota_supra_turbo_a80_1993', Z33 = 'nissan_350z_z33_2003', PLAID = 'tesla_model_s_plaid_gen1_2021';
const HELLCAT = 'eng_thunder_v8_6_2l_sc_mk2', COYOTE = 'eng_thunder_v8_5_0l_na', K20 = 'eng_kaze_i4_2_0l_t_mk3';
const CLUTCH = 'drivetrain_stage_2_ceramic_clutch', FLYWHEEL = 'drivetrain_lightweight_flywheel', CONVERTER = 'drivetrain_high_stall_converter_auto', BRAKE = 'drivetrain_pro_auto_transbrake';
const KIT = ['turbo_tubular_equal_length_manifold', 'turbo_kt_35_sport', 'exhaust_3in_downpipe_catless', 'fuel_550cc_injector_set', 'intake_stainless_plenum'];
const bench = car => { const L = Lab.create(); if (car) L.pickCar(car); return L; }, ids = v => plain(v.build.parts.map(p => p.id)), ok = r => { assert.equal(r.ok, true, r.reason); return r; }, cash = L => L.state().cash, AT = '2026-12-22T00:00:00.000Z';
const strip = f => text(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// ---------- bundle and source ----------
function python() {
  const local = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs/Python/Python312/python.exe');
  return [process.env.PYTHON, local, 'python3', 'python'].find(p => p && spawnSync(p, ['-c', 'print(1)'], { encoding: 'utf8' }).stdout?.trim() === '1') || assert.fail('Python 3 not found');
}
test('build.py remakes the committed page byte for byte with PYTHONUTF8=0', () => {
  const py = python(), outs = ['a.html', 'b.html'].map(f => path.join(temp, f));
  for (const out of outs) execFileSync(py, [path.join(here, 'build.py'), out], { cwd: temp, env: { ...process.env, PYTHONUTF8: '0', PYTHONIOENCODING: 'ascii' } });
  assert(fs.readFileSync(outs[0]).equals(fs.readFileSync(outs[1])));
  assert.equal(fs.readFileSync(outs[0], 'utf8'), html, 'CINDER-03-vehicles.html is stale: run build.py');
  assert(!html.includes('\uFFFD') && !html.includes('\r'));
  for (const call of text('research/03-vehicles/build.py').match(/(read_text|open)\([^)]*\)/g)) assert.match(call, /encoding='utf-8'/);
});
test('the page is offline, complete, parses, and bundles the shared modules unchanged', () => {
  assert.deepEqual(html.match(/https?:\/\//gi), null);
  assert(!/<(script|link|img|iframe)[^>]+(src|href)=/i.test(html)); assert.deepEqual(html.match(/__[A-Z]{3,}__/g), null);
  assert.equal(scripts.length, MODULES.length + 1);
  for (const s of scripts) new vm.Script(s);
  MODULES.forEach((f, i) => assert.equal(scripts[i + 1], text(f).replace(/https?:\/\//g, ''), f));
  const data = plain(vm.runInContext('DATA', page)), swaps = raw('engine_swaps');
  assert.deepEqual([data.cars.length, data.engines.length, data.transmission_swaps.length], [105, 31, 12]);
  assert.deepEqual(data.swap_rules, swaps.swap_rules); assert.deepEqual(data.transmission_swaps, swaps.transmission_swaps); assert.deepEqual(data.factory_baseline, raw('car_database').factory_baseline);
});
test('ids are unique, names never become HTML, and prices, fit and physics stay in the shared modules', () => {
  const shell = text('research/03-vehicles/shell.in'), app = text('research/03-vehicles/app.js'), code = strip('research/03-vehicles/app.js'), list = [...shell.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(list).size, list.length);
  assert.doesNotMatch(app, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|Math\.random/);
  for (const f of ['quoteEngineSwap', 'applyEngineSwap', 'sellOwnedEngine', 'quoteTransmissionSwap', 'applyTransmissionSwap', 'torqueDiagnostic', 'toRaceOverrides', 'computeChassisSpecs', 'toSuspensionChassisInfo', 'createVehicleInstance', 'repaintVehicle', 'restoreOriginalFinish', 'recordRun', 'transferVehicle', 'publicProvenanceCard', 'serializeVehicle', 'hydrateVehicle', 'canFitTransbrake']) assert(app.includes('V.' + f + '('), f);
  // No swap price rule, weight table or wear hook of its own.
  assert.doesNotMatch(code, /swap_base_cost|mount_cost|oversize_cost|harness_cost|ADAPTER_FEES|SELL_BACK_PCT|STOCK_TRANS_WEIGHT|AERO_DEFAULTS|est_stock_engine|\b2800\b|\b3200\b|\b1100\b|\.45359237/);
  assert.doesNotMatch(code, /durab|CinderWear|CinderDurability/i); assert(!MODULES.some(m => /wear|durability/.test(m)));
  assert.deepEqual(code.match(/\bwear\b/gi), ['Wear'], 'only the No Wear badge names it');
});

// ---------- bench ----------
test('Civic I4 turbo to Hellcat V8: $28,218, supporting parts, and I4 parts kept with their tag', () => {
  const L = bench(), q = L.quoteEngine(HELLCAT), msg = plain(q.supportingMods.map(m => m.message));
  assert.deepEqual(ids(L.car()), KIT); assert.equal(q.advertisedTotal, 28218); assert.equal(q.breakdown.reduce((s, l) => s + l.amount, 0), 28218); assert.equal(q.breakdown.length, 6); assert.equal(q.installTimeSec, 0);
  assert(msg.some(m => m.startsWith('Needs V8 headers'))); assert(msg.some(m => /tier 3 radiator/.test(m))); assert(msg.some(m => /814 hp/.test(m))); assert(msg.some(m => /tier 2 ECU/.test(m)));
  const pulleys = q.supportingMods.find(m => m.kind === 'aspiration_change'); assert(pulleys.candidates.length && pulleys.candidates.every(c => c.fitsNow === false));
  const torque = q.supportingMods.find(m => m.kind === 'drivetrain_torque').torque; assert.equal(torque.wearApplied, false); assert.equal(torque.overloaded, true);
  const r = ok(L.swap('engine', HELLCAT, null, ['exhaust_shorty_headers', 'cooling_triple_pass_race_radiator'])), g = L.state().garage;
  assert.equal(r.receipt.charged, 28218); assert.equal(cash(L), 150000 - 28218 - 520 - 1140); assert.deepEqual(ids(L.car()).sort(), ['cooling_triple_pass_race_radiator', 'exhaust_shorty_headers']);
  assert.deepEqual(plain(g.ownedParts.map(p => p.id)).sort(), [...KIT].sort()); assert(g.ownedParts.every(p => p.engineFit.layout === 'I4' && p.instanceId));
  const left = L.openMods().map(m => m.message).join(); assert(!/headers|radiator/.test(left) && /814 hp/.test(left));
  // The stored I4 parts refuse the V8 and go back on an I4 for nothing.
  assert.equal(L.buyPart(KIT[1], g.ownedParts.find(p => p.id === KIT[1])).ok, false);
  ok(L.swap('engine', null, null, [])); const before = cash(L); assert.equal(ok(L.buyPart(KIT[1])).charged, 0); assert.equal(cash(L), before);
});
test('a swap or part the wallet cannot cover is refused and changes nothing', () => {
  const L = bench(); while (cash(L) > 28000) ok(L.swap('engine', L.car().build.engineId === K20 ? HELLCAT : K20, null, []));
  const was = JSON.stringify(L.state()), id = L.car().build.engineId === HELLCAT ? 'eng_f1_v10' : HELLCAT, r = L.swap('engine', id, null, []);
  assert.equal(r.code, 'NO_CASH'); assert.match(r.reason, /costs \$[\d,]+ and you have \$/); assert.equal(JSON.stringify(L.state()), was);
  L.addCash(50000); ok(L.swap('engine', id, null, []));
});
test('a Crate Motor costs no unit price and keeps prefix and serial; pulled engines sell at 70%, factory ones never', () => {
  const L = bench(), { record, item } = ok(L.mint()), second = ok(L.mint()), q = L.quoteEngine(COYOTE, record.ownedId), full = L.quoteEngine(COYOTE), price = Lab.ENG.get(COYOTE).price;
  assert.deepEqual([item.serial, item.modifier.label, second.item.itemId, second.item.serial], ['#007/50', 'Blueprinted', 'eng_kaze_i6_3_0l_tt', '#007/50']);
  assert.equal(q.breakdown.find(l => l.key === 'unit_price').amount, 0); assert.equal(full.advertisedTotal - q.advertisedTotal, price);
  ok(L.swap('engine', COYOTE, record.ownedId, [])); const on = L.car().build.engineItem;
  assert.deepEqual([on.modifier.label, on.serial, on.edition.serial], ['Blueprinted', '#007/50', 7]); assert.match(V.publicProvenanceCard(L.car(), Lab.C).currentBuildLabel, /^Blueprinted /);
  const oem = L.state().garage.ownedEngines.find(o => o.oemBound); assert.equal(L.saleOf(oem.ownedId), null); assert.equal(L.sell(oem.ownedId).code, 'OEM_ENGINE_BOUND');
  L.pickCar(FOX); assert.equal(L.quoteEngine(null, oem.ownedId).diagnostics[0].code, 'OEM_ENGINE_BOUND'); L.pickCar(CIVIC);
  ok(L.swap('engine', HELLCAT, null, [])); const back = L.state().garage.ownedEngines.find(o => o.engineId === COYOTE), had = cash(L);
  assert.deepEqual([back.engineItem.modifier.label, back.engineItem.serial], ['Blueprinted', '#007/50']); assert.equal(ok(L.sell(back.ownedId)).proceeds, Math.round(price * .7)); assert.equal(cash(L), had + Math.round(price * .7));
});
test('TH400 in a manual car: clutch and flywheel to the garage, converter suggested, transbrake on automatics only', () => {
  const L = bench(FOX); assert.equal(L.buyPart(BRAKE).ok, false); ok(L.buyPart(CLUTCH)); ok(L.buyPart(FLYWHEEL)); assert.equal(L.buyPart(CONVERTER).ok, false);
  const q = L.quoteTrans('trans_th400'), had = cash(L); assert.deepEqual([q.advertisedTotal, q.dragOnly, q.torque.wearApplied], [2900 + 1100, true, false]);
  assert(q.supportingMods.some(m => m.kind === 'driveline_replacement' && m.candidates.some(c => c.id === CONVERTER)));
  ok(L.swap('trans', 'trans_th400', null, [CONVERTER])); assert.equal(cash(L), had - 4000 - 2070); assert.deepEqual(plain(L.state().garage.ownedParts.map(p => p.id)).sort(), [CLUTCH, FLYWHEEL].sort());
  ok(L.buyPart(BRAKE)); assert.deepEqual(ids(L.car()).sort(), [CONVERTER, BRAKE].sort());
  const p = Lab.power(L.car()), race = V.toRaceOverrides(Lab.C, L.car()); assert.deepEqual(plain(p.gears), plain(race.gearRatios)); assert.equal(p.drive.setup.transType, 'auto'); assert.equal(p.drive.setup.shift, race.shiftTimeMs / 1000);
  ok(L.swap('trans', null, null, [])); assert.deepEqual(ids(L.car()), []); assert(L.state().garage.ownedParts.some(x => x.id === BRAKE));
});
test('the electric car locks both swaps, still shows its specs, and links nowhere', () => {
  const L = bench(PLAID); assert.equal(L.quoteEngine(HELLCAT).diagnostics[0].code, 'EV_CHASSIS_LOCKED'); assert.equal(L.quoteTrans('trans_t56').diagnostics[0].code, 'EV_FIXED_GEAR');
  assert.equal(L.swap('engine', HELLCAT, null, []).code, 'EV_CHASSIS_LOCKED'); assert.equal(L.swap('trans', 'trans_t56', null, []).code, 'EV_FIXED_GEAR'); assert.equal(cash(L), 150000);
  assert.deepEqual([Lab.power(L.car()), Lab.strip(L.car()), Lab.payload(L.car())], [null, null, null]); assert.equal(L.logRun(AT).ok, false); assert.equal(V.computeChassisSpecs(Lab.C, L.car()).weight.totalWeightLb, 4766);
});
test('paint never touches the serial; records keep their setup; transfers append; saves read back', () => {
  const L = bench(SUPRA), id = JSON.stringify(L.car().identity); assert.equal(L.car().identity.edition.serialTag, '#007/25');
  L.repaint(Lab.PAINTS[4]); assert.equal(L.car().visual.isOriginalPaint, false); assert.equal(JSON.stringify(L.car().identity), id); L.restorePaint(); assert.equal(L.car().visual.isOriginalPaint, true); assert.equal(L.car().identity.originalFinish.label, 'Renaissance Red');
  const run = ok(L.logRun(AT)), first = plain(L.car().telemetry.records); assert(run.et > 5 && run.et < 25); assert.equal(first.bestEt.value, run.et); assert.equal(first.bestEt.snapshot.engineId, null);
  // A heavy, slow setup cannot beat the record, and must not rewrite it.
  ok(L.swap('engine', 'eng_kaze_i4_1_8l_na', null, [])); ok(L.swap('trans', 'trans_4l80e', null, [])); assert.deepEqual(plain(L.car().telemetry.records), first); ok(L.logRun(AT)); assert.deepEqual(plain(L.car().telemetry.records.peakHp), first.peakHp); assert.equal(L.car().telemetry.stripPasses, 2);
  const events = L.car().provenance.history.length; ok(L.transfer('Mika <b>', 'Sold')); assert.equal(L.car().provenance.history.length, events + 1); assert.equal(L.car().provenance.currentOwner, 'Mika <b>'); assert.equal(L.transfer('Mika <b>').ok, false); assert.equal(L.transfer('').ok, false);
  const save = V.serializeVehicle(L.car()), M = bench(); assert.equal(ok(M.hydrate(save)).same, true); assert.equal(V.serializeVehicle(M.car()), save); assert(Object.isFrozen(M.car().identity));
  for (const bad of ['', '{', '{}', '[]', 'null', save.replace(SUPRA, 'nope'), save.replace('"parts":[]', '"parts":["nope"]')]) { const was = JSON.stringify(M.state()); assert.equal(M.hydrate(bad).ok, false, bad.slice(0, 20)); assert.equal(JSON.stringify(M.state()), was); }
});
test('chassis changes and the live preview come from CinderSuspension and the shared engine', () => {
  const L = bench(FOX), a = V.computeChassisSpecs(Lab.C, L.car()), slow = Lab.strip(L.car());
  for (const id of ['suspension_track_coilovers', 'chassis_4_link_conversion', 'chassis_battery_relocation', 'weight_reduction_carbon_fiber_hood']) ok(L.buyPart(id));
  const b = V.computeChassisSpecs(Lab.C, L.car()); assert(b.suspension.frontHz > a.suspension.frontHz && b.suspension.antiSquatPct === 102 && b.suspension.rideHeightDropMm === 25 && b.balance.frontPct < a.balance.frontPct && b.aero.cdA < a.aero.cdA);
  // The same factory car through RaceLab and CinderSuspension directly, without this lab.
  const d = S.fromRaceLab(R, vm.runInContext('ImpactLab.make(DATA,Sim,CinderEngine)', page), { car: FOX, engine: null, parts: [], mode: 'protected', boost: null }), pass = S.simulatePass(d, S.buildRig(d.chassisInfo, []), S.generateTrack('prepped_strip', 1));
  assert(Math.abs(pass.et - slow.et) < .002, pass.et + ' ' + slow.et); assert.equal(slow.rigCdA, .65); assert.equal(Lab.power(L.stockOf(L.car())).crankHp, d.setup.x.crankHp);
});
test('#build= links work in the other labs and come back whole', () => {
  const L = bench(), check = () => {
    const v = L.car(), p = plain(Lab.payload(v)), link = Lab.encode(p), sent = JSON.parse(decodeURIComponent(link.slice(7))); assert.deepEqual(sent, p); R.validate(sent); assert.doesNotThrow(() => R.setup(sent));
    const { vehicle, items } = Lab.readLink(link); assert.deepEqual(plain(items), []); assert.deepEqual(ids(vehicle).sort(), ids(v).sort()); assert.deepEqual([vehicle.build.engineId, vehicle.build.transmissionId], [v.build.engineId, v.build.transmissionId]); assert.deepEqual(plain(Lab.payload(vehicle)), p); return p;
  };
  assert.deepEqual(check(), { car: CIVIC, engine: null, parts: KIT, mode: 'protected', boost: null });
  ok(L.swap('engine', HELLCAT, null, ['exhaust_shorty_headers'])); check(); ok(L.swap('trans', 'trans_th400', null, [])); ok(L.buyPart(CONVERTER)); ok(L.buyPart(BRAKE));
  const p = check(); assert.deepEqual([p.transSwapId, p.transbrakeInstalled, p.heldParts.sort()], ['trans_th400', true, [CONVERTER, BRAKE].sort()]); assert.deepEqual(p.parts, ['exhaust_shorty_headers']);
  // Settings from the other labs pass through until the engine changes.
  const tuned = { car: CIVIC, engine: null, parts: [...KIT, 'ecu_full_standalone_ecu'], mode: 'protected', boost: 14, tune: { map: 'street', finalDrive: 4.1 }, suspension: { tirePsi: 20 } };
  assert.deepEqual(plain(L.openLink(Lab.encode(tuned))), []); assert.deepEqual(plain(Lab.payload(L.car())), tuned); ok(L.swap('engine', K20, null, [])); assert.equal(Lab.payload(L.car()).tune, undefined);
  const odd = Lab.readLink(Lab.encode({ car: FOX, engine: null, parts: ['nope', CLUTCH, CONVERTER, 'chassis_half_cage'], mode: 'protected' })); assert.deepEqual(ids(odd.vehicle), [CLUTCH, 'chassis_half_cage']); assert.match(odd.items.join(), /nope.*Converter/i);
  const was = JSON.stringify(L.state().cars); for (const bad of ['#build=%', '#build=1', Lab.encode({ car: 'nope', parts: [] }), Lab.encode({ car: FOX, engine: 'nope', parts: [] }), Lab.encode({ car: PLAID, engine: HELLCAT, parts: [] }), Lab.encode({ car: FOX }), '#build=' + 'x'.repeat(30000)]) assert.throws(() => L.openLink(bad)); assert.equal(JSON.stringify(L.state().cars), was);
});
test('all 105 cars open, link, and run in the shared simulation', () => {
  const L = bench(); let ran = 0;
  for (const id of Lab.CAR.keys()) { L.pickCar(id); const p = Lab.power(L.car()); assert.equal(p === null, id === PLAID); if (p) { ran++; assert(p.crankHp > 40 && p.wheelTq > 0, id); R.validate(plain(Lab.payload(L.car()))); } L.quoteEngine(HELLCAT); L.quoteTrans('trans_t56'); }
  assert.equal(ran, 104); assert.deepEqual([Lab.PRESETS.map(p => p.car).join()], [[CIVIC, FOX, SUPRA, Z33, PLAID].join()]);
});

// ---------- real browser ----------
const SIZES = [[1280, 900], [390, 844], [320, 720], [844, 390]];
async function browser(sizes) {
  const exe = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p)) || assert.fail('No Edge or Chrome. Set BROWSER_PATH');
  const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-extensions', '--user-data-dir=' + path.join(temp, 'profile'), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const ws = await new Promise((yes, stop) => { let s = ''; child.stderr.on('data', d => { s += d; const m = /listening on (ws:\S+)/.exec(s); if (m) yes(m[1]); }); setTimeout(() => stop(Error('browser did not start')), 20000).unref(); });
    const socket = new WebSocket(ws); await new Promise(yes => { socket.onopen = yes; });
    let id = 0; const waiting = new Map(), errors = [], requests = [];
    socket.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id) waiting.get(m.id)(m);
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' || m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(JSON.stringify(m.params));
      else if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
    };
    const send = (method, params = {}, sessionId) => new Promise((yes, stop) => { waiting.set(++id, m => m.error ? stop(Error(method + ': ' + m.error.message)) : yes(m.result)); socket.send(JSON.stringify({ id, method, params, sessionId })); });
    for (const [width, height] of sizes) await visit(width, height, send, errors, requests);
    await send('Browser.close').catch(() => {});
  } finally {
    if (child.exitCode === null) { await new Promise(r => { child.once('exit', r); setTimeout(r, 3000).unref(); }); if (child.exitCode === null) child.kill(); }
  }
}
async function visit(width, height, send, errors, requests) {
  const size = width + 'x' + height, touch = width < 1000, t0 = Date.now(); let targets = 0, looks = 0;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), P = (m, p) => send(m, p, sessionId);
  for (const d of ['Runtime', 'Log', 'Network', 'Page']) await P(d + '.enable');
  await P('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch }); await P('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const run = async (body, ...args) => {
    const r = await P('Runtime.evaluate', { expression: '(async(...args)=>{const $=id=>document.getElementById(id),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],shown=n=>n.getClientRects().length>0;' + body + '})(' + args.map(a => JSON.stringify(a)).join(',') + ')', awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(size + ' ' + body.slice(0, 160) + ' ' + JSON.stringify(args).slice(0, 200) + '\n' + r.exceptionDetails.exception.description);
    return r.result.value;
  };
  const ready = async (what, body) => { for (let i = 0; i < 300; i++) { if (await run('return !!(' + body + ')')) return; await sleep(40); } throw Error(size + ' timed out: ' + what); };
  const read = id => run('return $(args[0]).textContent', id), has = async (id, want) => { const t = await read(id); assert(want instanceof RegExp ? want.test(t) : t.includes(want), size + ' #' + id + ' lacks ' + want + ': ' + t.slice(0, 600)); };
  /** A real tap or click in the middle of the element, so covered controls fail. */
  const tap = async selector => {
    const at = await run('const n=q(args[0]);if(!n)throw Error("no "+args[0]);if(n.disabled)throw Error(args[0]+" is disabled");n.scrollIntoView({block:"center",behavior:"instant"});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);if(!n.contains(hit))throw Error(args[0]+" is covered by "+(hit&&(hit.id||hit.className)));return {x,y}', selector);
    if (touch) { await P('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await P('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else for (const type of ['mousePressed', 'mouseReleased']) await P('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await sleep(60);
  };
  const k = key => `[data-k="${key}"]`, choose = (id, value) => run('const s=$(args[0]);s.value=args[1];if(s.value!==args[1])throw Error("no option "+args[1]);s.dispatchEvent(new Event("change",{bubbles:true}))', id, value), type = (id, value) => run('const n=$(args[0]);n.value=args[1];n.dispatchEvent(new Event("input",{bubbles:true}))', id, value);
  const live = () => ready('live preview', '$("quarter")?.textContent.endsWith(" s")');
  /** Overflow, tap sizes and broken words, with every fold open. */
  const look = async what => {
    looks++; const r = await run(`all('details').forEach(d=>d.open=true);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const dialog=q('dialog[open]'),name=n=>(n.id||n.dataset.k||n.className||n.tagName)+':'+n.textContent.slice(0,24),live=[...(dialog||document).querySelectorAll('button,a,select,input,textarea,summary')].filter(shown),ids=all('[id]').map(n=>n.id),view=dialog?dialog.getBoundingClientRect():{left:0,right:innerWidth};
      return {scroll:document.documentElement.scrollWidth,inner:innerWidth,targets:live.length,dupes:ids.filter((x,i)=>ids.indexOf(x)!==i),small:live.filter(n=>{const b=n.getBoundingClientRect();return b.height<43.9||b.width<43.9}).map(name),
       wide:[...(dialog||document.body).querySelectorAll('*')].filter(n=>shown(n)&&(n.getBoundingClientRect().right>view.right+.6||n.getBoundingClientRect().left<view.left-.6)).map(name).slice(0,8),
       cut:all('button,.tag,td,th,dd,.price,summary,h1,h2').filter(n=>shown(n)&&n.scrollWidth>n.clientWidth+1&&n.clientWidth>0&&getComputedStyle(n).display!=='inline').map(name).slice(0,8),body:$('sheetBody').scrollWidth-$('sheetBody').clientWidth,
       banned:/[Dd]urab|undefined|\\bNaN\\b|\\[object|Infinity/.exec(document.body.innerText)?.[0]||null}`);
    assert.equal(r.banned, null, size + ' ' + what); assert(r.scroll <= r.inner && r.body <= 0, size + ' ' + what + ' overflows ' + JSON.stringify(r));
    for (const key of ['small', 'wide', 'cut', 'dupes']) assert.deepEqual(r[key], [], size + ' ' + what + ' ' + key);
    targets += r.targets;
    if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); const metrics = await run('return document.documentElement.scrollHeight'), sheet = await run('return !!q("dialog[open]")'); const { data } = await P('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !sheet, ...(sheet ? {} : { clip: { x: 0, y: 0, width, height: Math.min(metrics, 3600), scale: 1 } }) }); fs.writeFileSync(path.join(process.env.SHOTS, `${size}-${String(looks).padStart(2, '0')}-${what.replace(/\W+/g, '-')}.png`), Buffer.from(data, 'base64')); }
  };
  const open = async hash => { await P('Page.navigate', { url: 'about:blank' }); await P('Page.navigate', { url: pathToFileURL(bundle).href + hash }); await ready('load', '$("carSelect")?.options.length===105&&$("cash").textContent'); };

  // Engines: the owner's Hellcat demo, with one part added to the order.
  await open(''); await has('cash', '$150,000'); await look('engines');
  assert.equal(await run('return $("engineCards").children.length'), 32); await has('engineCards', '$28,218');
  await tap(k('eng:' + HELLCAT)); await has('sheetTotal', '$28,218'); await has('breakdown', 'Instant · 0 s'); await has('sheetMods', 'Needs V8 headers'); await has('sheetMods', 'fitsNow: false'); await has('sheetMods', 'tier 3 radiator'); await has('sheetMods', '814 hp'); await has('sheetMods', 'tier 2 ECU'); await has('partsDiff', 'I4 · 4 cyl'); await look('hellcat sheet');
  await tap(k('order:exhaust_shorty_headers')); await has('sheetTotal', '$28,738'); await tap('#confirm'); await ready('sheet closed', '!$("sheet").open'); await has('cash', '$121,262'); await has('nParts', '5'); await has('nEngines', '1'); await has('ownedEngines', '[OEM BOUND]'); await has('buildLabel', 'Bison'); await look('after hellcat');
  await tap(k('mod:cooling_triple_pass_race_radiator')); await has('cash', '$120,122'); assert(!/tier 3 radiator/.test(await read('openMods')));
  // Crate Motor on, then off, then sold with a second tap.
  await tap('#mint'); await has('ownedEngines', '#007/50'); const crate = await run('return all("#ownedEngines .card").find(n=>n.textContent.includes("[CRATE]")).dataset.k'); await tap(k(crate)); await has('breakdown', 'Already owned'); await look('crate sheet'); await tap('#confirm'); await has('carTags', '#007/50'); await has('buildLabel', 'Blueprinted');
  await tap(k('eng:' + HELLCAT + '')).catch(e => { throw e; }); await tap('#sheetClose');
  await tap(k('eng:stock')); await tap('#confirm'); const sale = await run('return all("#ownedEngines button").find(n=>/^Sell/.test(n.textContent)&&n.parentElement.textContent.includes("#007/50")).dataset.k'), had = await read('cash'); await tap(k(sale)); await has('ownedEngines', 'Tap again to sell #007/50'); assert.equal(await read('cash'), had); await tap(k(sale)); assert.notEqual(await read('cash'), had);
  for (const f of ['na', 'turbo', 'super', 'owned', 'all']) await tap(k('filter:' + f));
  // Out of cash: a clear message and no change.
  await run('for(let i=0;i<60&&parseInt($("cash").textContent.replace(/\\D/g,""))>40000;i++){q("[data-k=\\"eng:eng_f1_v10\\"]").click();if($("confirm").disabled){$("sheetClose").click();q("[data-k=\\"eng:eng_w16\\"]").click()}$("confirm").click();if($("sheet").open)break}if($("sheet").open)$("sheetClose").click()');
  const low = await read('cash'), dear = await run('return all("#engineCards .card").filter(n=>parseInt(n.querySelector(".price").textContent.replace(/\\D/g,""))>parseInt($("cash").textContent.replace(/\\D/g,"")))[0]?.dataset.k'); assert(dear, size + ' something is out of reach'); await tap(k(dear)); await has('sheetMsg', 'short'); await tap('#confirm'); await has('sheetMsg', 'Use +$50,000'); assert.equal(await read('cash'), low); await tap('#sheetClose');
  await tap('#addCash'); assert.notEqual(await read('cash'), low); await tap('#resetLab'); await has('cash', '$150,000'); await has('nEngines', '0');

  // Gearbox: clutch out, converter in, then the transbrake.
  await tap('#preset-fox'); await tap('#tab-gearbox'); assert.equal(await run('return $("transbrake").disabled'), true); await has('torqueMeter', 'Diagnostic Only · No Wear'); assert.equal(await run('return $("transCards").children.length'), 13); await look('gearbox');
  await tap(k('drive:' + CLUTCH)); await tap(k('drive:' + FLYWHEEL)); await tap(k('trans:trans_th400')); await has('sheetTotal', '$4,000'); await has('sheetBody', '[DRAG ONLY]'); await has('sheetBody', 'Gear 3'); await has('sheetMods', 'High-Stall Converter'); await look('th400 sheet');
  await tap(k('order:' + CONVERTER)); await tap('#confirm'); await has('nGearboxes', '1'); await has('nParts', '2'); await tap('#transbrake'); assert.equal(await run('return $("transbrake").getAttribute("aria-pressed")'), 'true'); await look('transbrake on'); await tap('#transbrake'); assert.equal(await run('return $("transbrake").getAttribute("aria-pressed")'), 'false');

  // Chassis: specs, quick parts and the shared simulation.
  await tap('#tab-chassis'); await live(); const et = await read('quarter'); await choose('kitSelect', 'suspension_track_coilovers'); await choose('linkSelect', 'chassis_4_link_conversion'); await tap(k('quick:chassis_battery_relocation')); await live(); await has('suspTable', 'Track coilovers'); await has('suspTable', '102%'); await has('balanceTable', '-1.00'); await has('panel-chassis', '0.65 m²'); assert.notEqual(await read('quarter'), et); await look('chassis');
  await tap('#preset-plaid'); await has('live', '[EV LOCKED]'); await look('plaid chassis'); await tap('#tab-engines'); await has('panel-engines', 'Electric cars keep their factory drive units'); await tap(k('eng:' + HELLCAT)); assert.equal(await run('return $("confirm").disabled'), true); await has('sheetBody', '[EV LOCKED]'); await tap('#sheetClose'); assert.equal(await run('return all("#labLinks a[href]").length'), 0); await look('plaid engines'); await tap('#tab-gearbox'); await has('panel-gearbox', '[EV LOCKED]'); await look('plaid gearbox');

  // Identity: paint, records that outlive a swap, transfer and save.
  await tap('#preset-supra'); await tap('#tab-identity'); await has('serial', '#007/25'); await has('card', 'Renaissance Red'); await tap(k('paint:harbor_blue')); await has('card', '[REPAINTED]'); await has('serial', '#007/25'); await tap('#restorePaint'); await has('card', '[ORIG PAINT]');
  await tap('#logRun'); await ready('record', '/Factory 3.0L I6/.test($("records").textContent)'); const first = await run('return $("records").rows[0].textContent'); await look('identity');
  await tap('#tab-engines'); await tap(k('eng:eng_kaze_i4_1_8l_na')); await tap('#confirm'); await tap('#tab-identity'); assert.equal(await run('return $("records").rows[0].textContent'), first);
  await type('nextOwner', '<img src=x onerror=alert(1)>'); await tap('#transfer'); await has('timeline', 'You to <img src=x'); assert.equal(await run('return all("img").length'), 0); await tap('#exportJson'); await tap('#hydrateJson'); await has('notice', '[MATCH]'); await type('json', '{bad'); await tap('#hydrateJson'); await has('notice', 'not valid JSON'); await look('identity after');

  // Search, links out and links in.
  await type('search', 'miata'); assert(await run('return $("carSelect").options.length') < 10); await choose('carSelect', 'mazda_mx_5_miata_na_1990'); await has('carTitle', 'Miata'); await type('search', '');
  await tap('#preset-civic'); await tap('#tab-gearbox'); await tap(k('trans:trans_dogbox')); await tap('#confirm'); const hrefs = await run('return all("#labLinks a").map(a=>a.getAttribute("href"))'), hash = hrefs[0].slice(hrefs[0].indexOf('#')); assert.equal(hrefs.length, 4); assert(hrefs.every(h => /^\.\.\/0[78]-[a-z-]+\/CINDER-[a-z0-9-]+\.html#build=/.test(h) && h.endsWith(hash) && fs.existsSync(path.join(here, h.split('#')[0]))));
  await open(hash); await has('notice', 'Build loaded'); await has('buildLabel', 'Dog Box'); assert.equal(await run('return $("link-tuning").getAttribute("href")'), hrefs[0]); await run('location.hash="#build=%7Bbad"'); await ready('bad link', '/Could not load/.test($("notice").textContent)'); await look('linked');
  // The other labs take the same link.
  if (width === 1280) for (const h of hrefs) { await P('Page.navigate', { url: new URL(h, pathToFileURL(bundle)).href }); await ready('sibling lab', 'document.readyState==="complete"'); await sleep(600); assert(!await run('return /Could not load/.test(document.body.innerText)'), h.slice(0, 60)); }
  assert.deepEqual(errors, []); assert.deepEqual(requests.filter(u => !/^(file:|data:|blob:|about:)/.test(u)), []);
  console.log('PASS browser', size + ':', touch ? 'touch' : 'mouse', 'input,', looks, 'views, 0 console errors, 0 overflow, 0 network requests,', targets, 'targets all at least 44px,', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  await send('Target.closeTarget', { targetId });
}

(async () => {
  const at = process.argv.indexOf('--size'), real = at > 0 || process.argv.includes('--browser'); let failed = 0;
  if (at > 0) { await browser([SIZES[Number(process.argv[at + 1])]]); return; }
  // The browsers start first and run beside the logic tests, one process and profile per size.
  const pages = real ? SIZES.map((_, i) => new Promise(yes => {
    let out = ''; const c = spawn(process.execPath, [__filename, '--size', String(i)]); c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', status => yes([status === 0, out]));
  })) : [];
  for (const [name, fn] of tests) {
    const t = performance.now();
    try { await fn(); console.log('PASS', name, '(' + Math.round(performance.now() - t) + ' ms)'); } catch (e) { failed++; console.log('FAIL', name + '\n' + String(e.stack).slice(0, 1500)); }
  }
  if (real) for (const [good, out] of await Promise.all(pages)) { process.stdout.write(out); if (!good) failed++; }
  else console.log('Browser check skipped. Add --browser to run it.');
  if (failed) { console.log('FAILED', failed, 'of', tests.length + (real ? SIZES.length : 0)); process.exitCode = 1; } else console.log('ALL PASS:', tests.length + ' tests' + (real ? ' and ' + SIZES.length + ' browser sizes' : ''));
})().catch(e => { console.error('FAIL browser\n' + String(e.stack).slice(0, 2500)); process.exitCode = 1; });
