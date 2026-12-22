// Cross-branch checks for Branches 1, 3 and 4. Reads committed versions from git into a temp folder; never writes to the repo.
//   node tests/integration/check-branches.cjs              base 4a8b849 plus the three reviewed commits
//   node tests/integration/check-branches.cjs --ref main   the same checks on one revision, for use after merging
//   add --full to include the long 04-parts-impact/check.cjs suite
// PASS and FAIL are checks. KNOWN is a reported gap that still exists; FIXED means it is gone and the report can be updated.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { execFileSync, spawn } = require('node:child_process');
const repo = path.join(__dirname, '../..'), argv = process.argv.slice(2), ref = argv.includes('--ref') ? argv[argv.indexOf('--ref') + 1] : null;
const BASE = '4a8b849';
const BRANCHES = {
  1: { sha: 'abea6bd', files: ['core/fitment.js', 'core/test-fitment.cjs'] },
  3: { sha: '2c5398a', files: ['research/04-parts-impact/check-power-path.cjs', 'research/04-parts-impact/impact.js', 'research/06-boost/boost.js', 'research/06-boost/check.cjs'] },
  4: { sha: '730156a', files: ['research/08-racing/CINDER-08-racing.html', 'research/08-racing/app.js', 'research/08-racing/shell.in'] }
};
const git = (...a) => execFileSync('git', a, { cwd: repo, maxBuffer: 1 << 28 });
const lines = (...a) => git(...a).toString().trim().split('\n').filter(Boolean);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinder-integration-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
function extract(rev, dir, paths) {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-x', '-C', dir], { input: git('archive', rev, ...paths), maxBuffer: 1 << 28 });
}
const statusBefore = git('status', '--porcelain').toString();
const DIRS = ['engine', 'game/data', 'game/web/sim_lab', 'research'], T = path.join(tmp, 'merged');
extract(ref || BASE, T, ref ? [...DIRS, 'core'] : DIRS);
if (!ref) for (const b of Object.values(BRANCHES)) extract(b.sha, T, b.files);
const at = f => path.join(T, f), src = f => fs.readFileSync(at(f), 'utf8'), load = f => require(at(f));

const count = { pass: 0, fail: 0, known: 0, fixed: 0 };
async function check(name, fn) {
  try { const note = await fn(); count.pass++; console.log('PASS ', name + (note ? ' · ' + note : '')); }
  catch (e) { count.fail++; console.log('FAIL ', name + '\n      ' + String(e.message).split('\n').slice(0, 10).join('\n      ')); }
  await new Promise(setImmediate);                 // lets finished suites hand over to the next one
}
/** fn returns a description while the reported gap exists, or a falsy value once it is gone. */
const known = (id, fn) => {
  let d; try { d = fn(); } catch (e) { count.fail++; return console.log('FAIL ', id + ' probe crashed\n      ' + String(e.message).split('\n')[0]); }
  count[d ? 'known' : 'fixed']++; console.log(d ? 'KNOWN' : 'FIXED', id + (d ? ' · ' + d : ''));
};

// ---------- existing suites, one per CPU, while the checks below run ----------
const suites = [['research/06-boost/check.cjs'], ['research/08-racing/check.cjs'], ['research/04-parts-impact/check-power-path.cjs'], ['core/test-fitment.cjs']];
if (argv.includes('--full')) suites.push(...[0, 1, 2, 3].map(i => ['research/04-parts-impact/check.cjs', i, 4]));
const suiteResults = [], queue = [...suites];
const run = ([file, ...args]) => new Promise(done => {
  const t = Date.now(), p = spawn(process.execPath, [at(file), ...args.map(String)], { cwd: T }); let out = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => { suiteResults.push({ name: [file, ...args].join(' '), code, out, s: ((Date.now() - t) / 1000).toFixed(1) }); done(); });
});
const worker = async () => { while (queue.length) await run(queue.shift()); };
const pool = Promise.all(Array.from({ length: os.availableParallelism() }, worker));

// ---------- a DOM small enough to run the bundled page scripts without packages ----------
function page(html, { hash = '', edit } = {}) {
  const ids = new Map(), writes = []; let now = 0, frames = [];
  class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.style = {}; this.attributes = {}; this._text = ''; this._value = ''; this.open = this.hidden = this.disabled = false; this.className = ''; this.clientWidth = 340; this.clientHeight = 200; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    set textContent(v) { this.children = []; this._text = String(v); }
    set innerHTML(v) { this.children = []; writes.push(String(v)); this._text = String(v).replace(/<[^>]*>/g, ' '); this._html = String(v); }
    get innerHTML() { return this._html || ''; }
    append(...n) { for (const c of n) this.children.push(typeof c === 'string' ? Object.assign(new El('#text'), { _text: c }) : c); }
    replaceChildren(...n) { this.children = []; this._text = this._html = ''; this.append(...n); }
    add(o) { this.children.push(o); if (this.children.length === 1) this._value = o.value; }
    get options() { return this.children; } get childElementCount() { return this.children.length; }
    get value() { return this._value; } set value(v) { this._value = String(v ?? ''); }
    get selectedOptions() { return [this.children.find(o => o.value === this._value) || this.children[0]]; }
    all() { return this.children.flatMap(c => [c, ...c.all()]); }
    querySelectorAll(q) { assert.equal(q, 'details[open]'); return this.all().filter(e => e.tagName === 'DETAILS' && e.open); }
    checkValidity() { const v = Number(this._value); return v >= Number(this.min) && v <= Number(this.max); }
    getContext() { return new Proxy({}, { get: (t, k) => k in t ? t[k] : () => {}, set: (t, k, v) => (t[k] = v, true) }); }
    focus() {}
  }
  const body = html.split('<body>')[1].split('<script>')[0];
  for (const m of body.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)) { assert(!ids.has(m[2]), 'duplicate id ' + m[2]); ids.set(m[2], new El(m[1])); }
  for (const m of body.matchAll(/<select[^>]*\bid="([^"]+)"[^>]*>(.*?)<\/select>/g)) for (const o of m[2].matchAll(/value="([^"]*)"[^>]*>([^<]*)/g)) ids.get(m[1]).add(Object.assign(new El('option'), { value: o[1], _text: o[2] }));
  const find = id => ids.get(id) || [...ids.values()].flatMap(e => e.all()).find(e => e.id === id) || null;
  const ctx = vm.createContext({ console, location: { hash }, devicePixelRatio: 1, performance: { now: () => now },
    document: { getElementById: find, createElement: t => new El(t) }, Option: function (text, value) { return Object.assign(new El('option'), { value, _text: text }); },
    requestAnimationFrame: f => frames.push(f), cancelAnimationFrame: () => { frames = []; }, addEventListener() {} });
  ctx.window = ctx;
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1].replaceAll('<\\/script', '</script'));
  scripts.forEach((s, i) => { if (edit && i === 1) edit(vm.runInContext('DATA', ctx)); new vm.Script(s, { filename: 'bundle-script-' + i }).runInContext(ctx); });
  const text = id => find(id).textContent, fire = (id, k = 'onchange') => find(id)[k]();
  const race = () => { fire('play', 'onclick'); for (let i = 0; i < 400 && !text('stats'); i++) { now += 500; frames.splice(0).forEach(f => f(now)); } assert(text('stats'), 'race never finished: ' + text('message')); };
  return { ctx, find, text, fire, race, writes, scripts, notes: () => find('notice').all().filter(e => e.tagName === 'LI').map(e => e.textContent), set: (id, v) => { find(id).value = v; fire(id); } };
}
const link = c => '#build=' + encodeURIComponent(JSON.stringify(c));

(async () => {
console.log(ref ? `Checking ${ref}` : `Checking ${BASE} + ${Object.values(BRANCHES).map(b => b.sha).join(' + ')}`);
const F = load('core/fitment.js'), L = load('research/04-parts-impact/impact.js'), B = load('research/06-boost/boost.js'), { M, R } = load('research/08-racing/load.cjs'), Sim = load('game/web/sim_lab/engine.js');
const json = f => JSON.parse(src(f)), PD = json('game/data/parts_database.json'), CD = json('game/data/car_database.json'), SW = json('game/data/engine_swaps.json'), SIM = json('game/web/sim_lab/data.json');
const DATA = { ...PD, cars: CD.cars, engines: SW.engines, car_bay_map: SW.car_bay_map, factory_baseline: CD.factory_baseline };
const K = F.normalizeCatalog(DATA), KS = F.normalizeCatalog(SIM), KB = F.normalizeCatalog(M.D);
const CAM = 'chevrolet_camaro_ss_6th_gen_2016', AE = 'toyota_sprinter_trueno_corolla_levin_ae86_1983', SUPRA = 'toyota_supra_turbo_a80_1993', MIATA = 'mazda_mx_5_miata_na_1990';
const TURBO = 'turbo_kt_35_sport', TWIN = 'turbo_twin_parallel_kit_kt_35_x2', BOV = 'turbo_atmospheric_race_blow_off', PULLEY = 'supercharger_blower_pulley_3_0in', ROOTS = 'supercharger_rb_1_0_mini_roots', CENTRI = 'supercharger_cf_1_compact_head_unit';
const FUEL = ['ID2600-XDS Injectors', 'Dual Race Fuel Pumps', 'Terminator X Max ECU'].map(M.id);
const build = (car, parts, o) => ({ car, engine: null, parts, mode: 'protected', boost: null, ...o }), rejects = c => { try { R.validate(c); return null; } catch (e) { return e.message; } };

// ---------- 1. scope ----------
if (!ref) await check('each commit sits on the base, touches only its own files, and none overlap', () => {
  const all = [];
  for (const b of Object.values(BRANCHES)) {
    assert.deepEqual(lines('rev-parse', b.sha + '^'), lines('rev-parse', BASE));
    const files = lines('diff', '--name-only', BASE, b.sha); assert.deepEqual(files.sort(), [...b.files].sort()); all.push(...files);
  }
  assert.equal(new Set(all).size, all.length);
  assert(!all.some(f => /^(engine|game|art|roadmap|research\/05-01)\//.test(f)));
  return all.length + ' files';
});

// ---------- 2. module isolation ----------
await check('module isolation: fitment imports nothing, research modules import only what they should, no cycles', () => {
  const bare = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), needs = f => [...bare(src(f)).matchAll(/require\(\s*'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(needs('core/fitment.js'), []);
  assert(!/\b(document|window|process|fetch|localStorage|Date|Math\.random|import)\b/.test(bare(src('core/fitment.js')).replace(/'[^'\n]*'|`[^`]*`/g, '')));
  assert.deepEqual(needs('research/06-boost/boost.js').sort(), ['../05-01/model.js', './headers.js']);
  assert.deepEqual(needs('research/04-parts-impact/impact.js').sort(), ['../06-boost/headers.js', './combos.js']);
  for (const f of ['research/06-boost/boost.js', 'research/04-parts-impact/impact.js', 'research/08-racing/race.js']) assert(!/\b(document|window|localStorage)\s*[.[]/.test(bare(src(f))), f);
  const walk = (f, seen) => { assert(!seen.includes(f), 'cycle ' + [...seen, f].join(' > ')); for (const n of needs(f)) if (n.startsWith('.')) walk(path.posix.join(path.posix.dirname(f), n), [...seen, f]); };
  for (const f of ['core/fitment.js', 'research/06-boost/boost.js', 'research/04-parts-impact/impact.js', 'research/08-racing/race.js']) walk(f, []);
  const empty = vm.createContext({}); vm.runInContext(src('core/fitment.js'), empty);
  assert.deepEqual(Object.keys(empty.CinderFitment), Object.keys(F));
});

// ---------- 3. slot contract ----------
await check('slot contract: core swapPart, ImpactLab.swap and race.validate agree on every pair of parts', () => {
  assert.equal(PD.parts.length, 295); assert.deepEqual(M.D.parts.filter(p => p.bench).length, 2); assert.equal(M.D.parts.length, 297);
  const before = JSON.stringify(M.D.parts); let pairs = 0;
  for (const a of M.D.parts) for (const b of M.D.parts) {
    const c = Object.freeze({ ...build(CAM, Object.freeze([a.id])) }), tag = a.id + ' + ' + b.id, same = F.slotKey(a) === F.slotKey(b);
    const mine = F.swapPart(KB, c, b.id).parts; assert.deepEqual(M.swap(c, [b.id]).parts, mine, tag);
    assert.deepEqual(mine, same ? [b.id] : [a.id, b.id], tag);
    if (a !== b) assert.equal(/^Duplicate slot/.test(rejects(build(CAM, [a.id, b.id])) || ''), same, tag);
    pairs++;
  }
  assert.equal(JSON.stringify(M.D.parts), before);
  return `${pairs} pairs, ${new Set(M.D.parts.map(F.slotKey)).size} slots`;
});
known('swap leaves orphaned accessories', () => {
  const a = M.swap(build(CAM, [ROOTS, PULLEY]), [TURBO]), b = M.swap(build(CAM, [TURBO, BOV]), [ROOTS]);
  return rejects(a) && rejects(b) && !F.validateBuild(KB, a).ok && M.solve(a).hp > 0 && 'blower to turbo keeps the pulley and turbo to blower keeps the valve; race.validate throws, core reports MISSING_HOST, ImpactLab.solve drops them silently';
});
known('conflicting power adders resolve differently', () => {
  const none = F.validateBuild(KB, build(MIATA, [TWIN, TURBO])).active, one = F.validateBuild(KB, build(MIATA, [TURBO, TWIN])).active;
  return !none.length && one[0] === TURBO && 'core keeps the first listed even if it does not fit, so [misfit, good] loses both; ImpactLab.swap keeps the last';
});

// ---------- 4. fitment ----------
await check('fitment: terminates, ignores part order, never mutates, and previews validate, on random builds', () => {
  let s = 7; const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 2 ** 32), pick = a => a[Math.floor(rnd() * a.length)];
  const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; }; freeze(K);
  const ids = Object.keys(K.parts), engines = [null, ...Object.keys(K.engines)], cars = Object.keys(K.cars), sorted = a => [...a].sort(), n = 6000; let worst = 0;
  for (let i = 0; i < n; i++) {
    const used = new Set(), parts = []; for (let j = 0; j < 30; j++) { const id = pick(ids), k = K.parts[id].slot_key; if (!used.has(k)) { used.add(k); parts.push(id); } }
    const b = freeze({ car: pick(cars), engine: pick(engines), parts }), opts = { enforceEcuTier: rnd() < .5, enforceValvetrain: rnd() < .5 }, t = performance.now();
    const v = F.validateBuild(K, b, opts), r = F.validateBuild(K, { ...b, parts: [...parts].reverse() }, opts); worst = Math.max(worst, performance.now() - t);
    for (const k of ['active', 'unused', 'incompatible']) assert.deepEqual(sorted(v[k]), sorted(r[k]), JSON.stringify(b));
    const p = F.previewEngineSwap(K, b, pick(engines), opts); assert(F.validateBuild(K, p.nextBuild, opts).ok, JSON.stringify(b));
  }
  return `${n} builds, slowest pair ${worst.toFixed(1)} ms`;
});
await check('fitment and the race bench agree on every car, engine and single part, except documented rules', () => {
  const sim = Sim(SIM), engineSide = new Set(['air_intake', 'air_filter', 'throttle_body', 'intake_manifold', 'ignition', 'header', 'downpipe']); let cells = 0; const diff = {};
  const why = (c, e, p, s, f) => {
    if (e && s === 'unused' && f === 'fits' && engineSide.has(p.subcategory) && c.factory_tier > 0) return 'crate engine has no factory intake';
    if (p.subcategory === 'throttle_body' && f === 'bad' && KS.engines[e]?.itb_factory) return 'engine has factory ITBs';
    if (s === 'fits' && f === 'bad' && KS.engines[e]?.fuel === 'diesel' && (p.subcategory === 'blow_off_valve' || p.id === 'intake_individual_throttle_bodies_kit')) return 'diesel has no throttle';
    if (e && s === 'bad' && f === 'fits' && /twin_intake$/.test(p.id)) return 'twin intake follows a twin-turbo engine';
    if (s === 'bad' && f === 'fits' && /^centrifugal/.test(p.charger_type || '') && /^Rotary/.test(c.engine_layout) && !e) return 'centrifugal on a 1.3 L rotary';
    if (e && s === 'bad' && f === 'fits' && KS.parts[p.id].requires.chassis_tags && KS.engines[e].layout === c.engine_layout && KS.engines[e].engine_group === KS.cars[c.id].engine.engine_group) return 'chassis kit kept with the same kind of engine';
  };
  for (const c of SIM.cars) for (const e of [null, ...SIM.engines.map(x => x.id)]) for (const p of SIM.parts) {
    const b = new sim.Build(c.id, [p.id], e), v = F.validateBuild(KS, { car: c.id, engine: e, parts: [p.id] }), of = x => x.incompatible.length ? 'bad' : x.unused.length ? 'unused' : 'fits'; cells++;
    if (of(b) !== of(v)) { const w = why(c, e, p, of(b), of(v)); assert(w, `undocumented: ${c.id} ${e} ${p.id} bench=${of(b)} core=${of(v)}`); diff[w] = (diff[w] || 0) + 1; }
  }
  return `${cells} cells; ` + Object.entries(diff).map(([k, n]) => `${n} ${k}`).join(', ');
});
await check('fitment and the race bench refuse the same electric builds', () => {
  for (const c of SIM.cars) for (const e of [null, ...SIM.engines.map(x => x.id)]) assert.equal(!!F.checkCombustion(KB, build(c.id, [], { engine: e })), rejects(build(c.id, [], { engine: e })) === 'Invalid combustion build', c.id + e);
});
known('data.json drops fields fitment needs', () => {
  const b = build(SUPRA, ['turbo_electronic_boost_controller']), o = { enforceEcuTier: true };
  return !F.validateBuild(K, b, o).ok && F.validateBuild(KS, b, o).ok && !KS.issues.length && 'requires_ecu_tier, valvetrain_req and old_name are missing, so enforceEcuTier and enforceValvetrain do nothing there and no issue is reported';
});
known('blow-off valve on a centrifugal kit', () => { const b = build(CAM, [CENTRI, BOV]); return F.validateBuild(KB, b).ok && rejects(b) && 'core accepts it, race.validate rejects it'; });

// ---------- 5. boost and impact physics ----------
const coolers = [B.STOCK_COOLER, ...PD.parts.filter(p => p.subcategory === 'intercooler').map(p => ({ id: p.id, name: p.name, rated_hp: p.stats.rated_hp, drop: p.stats.pressure_drop_psi }))];
await check('cooler drop is finite and never negative from zero to absurd flow, for every cooler', () => {
  const test = { id: 'choked', name: 'x', rated_hp: 250, drop: 1.5 };
  for (const c of [...coolers.slice(1), test]) { const f = B.setup({ cooler: c.id }, [...coolers, test]).b.c.hw.pipeDrop, drop = B.E.coolerDrop ? m => B.E.coolerDrop(m, { pipeDrop: f }) : f; let last = 0; for (const m of [0, 1e-300, 1e-9, .01, .5, 1, 5, 50, 1e3, 1e6]) { const v = drop(m); assert(Number.isFinite(v) && v >= last, c.id + ' ' + m + ' ' + v); last = v; } }
});
known('intercoolers tie in steady state', () => {
  const r = coolers.map(c => { const x = B.setup({ cooler: c.id }, coolers); return [B.pull(x).peakHp, B.shift(x).recoverMs]; });
  return new Set(r.map(v => v[0])).size === 1 && `all ${r.length} make ${r[0][0].toFixed(0)} hp on the 06 bench, and larger ones only recover later (${Math.min(...r.map(v => v[1]))} to ${Math.max(...r.map(v => v[1]))} ms)`;
});
await check('overshoot fields agree in both modes; only the target reaches power', () => {
  let over = 0;
  for (const car of [CAM, SUPRA]) for (const boost of [8, 14, 20, 25]) for (const mode of ['protected', 'override']) {
    const c = { ...M.swap(M.start(car, null, 'turbo'), FUEL), boost, mode }, x = M.solve(c);
    assert.equal(x.creepPsi, x.creep); assert(x.o.peakHp > x.gateHp ? x.creepPsi > 0 && x.effectiveBoost > x.o.peakBoost : x.creepPsi === 0 && x.effectiveBoost === x.o.peakBoost);
    assert(x.o.peakBoost <= boost + 1e-6); if (mode === 'override') { assert.equal(x.hold, x.drive.clutch); over += x.creepPsi > 0; }
  }
  assert(over > 0); L.ROTARY.speed.slice(1).forEach((v, i) => assert(v > L.ROTARY.speed[i]));
  return over + ' overshooting override builds';
});
known('the live race leaves out wastegate overshoot', () => {
  const c = { ...M.swap(M.start(CAM, null, 'turbo'), FUEL), boost: 20, mode: 'override' }, x = M.solve(c), v = R.run(c), psi = Math.max(...v.rows.map(r => r.psi));
  return x.creepPsi > 1 && psi < x.effectiveBoost - 1 && `bench judges ${x.effectiveBoost.toFixed(1)} psi and ${(x.w.use * 100).toFixed(0)}% load, race shows ${psi.toFixed(1)} psi and ${(v.peakLoad * 100).toFixed(0)}%`;
});

// ---------- 6. rebuilt pages ----------
const bundle = (dir, root = T) => { const out = path.join(tmp, `${path.basename(root)}-${dir}.html`); execFileSync('python3', [path.join(root, 'research', dir, 'build.py'), out]); return fs.readFileSync(out, 'utf8'); };
const PAGES = { '04-parts-impact': 'CINDER-parts-impact.html', '06-boost': 'CINDER-06-boost.html', '08-racing': 'CINDER-08-racing.html' }, built = {};
await check('all three pages rebuild outside the repo from the merged sources, with valid scripts', () => {
  for (const dir in PAGES) { built[dir] = bundle(dir); const s = [...built[dir].matchAll(/<script>([\s\S]*?)<\/script>/g)]; assert(s.length); for (const m of s) new vm.Script(m[1]); assert(!/__[A-Z]{3,}__/.test(built[dir].replace(/<script>[\s\S]*?<\/script>/g, '')), dir); }
  for (const f of ['04-parts-impact/impact.js', '08-racing/race.js', '08-racing/app.js']) assert(built['08-racing'].includes(src('research/' + f)), f);
});
if (!ref) await check('Branch 4 committed exactly what its own sources build', () => {
  const only = path.join(tmp, 'branch4'); extract(BASE, only, DIRS); extract(BRANCHES[4].sha, only, BRANCHES[4].files);
  assert(bundle('08-racing', only) === fs.readFileSync(path.join(only, 'research/08-racing', PAGES['08-racing']), 'utf8'));
});
known('committed pages are stale', () => { const old = Object.keys(PAGES).filter(d => built[d] !== src(`research/${d}/${PAGES[d]}`)); return old.length && 'rebuild ' + old.join(', '); });

// ---------- 7. the race page on the merged code ----------
const html = built['08-racing'];
await check('page: smoke.cjs selectors, no bench parts offered, labels, and results equal to RaceLab.run', () => {
  const p = page(html); assert.equal(p.find('car').options.length, 3);
  for (const g of ['Drivetrain & chassis', 'Induction & boost']) assert(p.find('parts').children.some(e => e.dataset.group === g), g);
  const offered = p.find('parts').all().filter(e => e.tagName === 'OPTION').map(e => e.value); assert(p.find('differential') && p.find('induction') && offered.length > 100);
  // Turbo manifolds only fit a boosted engine, so look for bench parts on one.
  const boosted = page(html, { hash: link(build(CAM, [TURBO])) }).find('turbo_manifold').options.map(o => o.value); assert(boosted.length > 1);
  for (const q of M.D.parts.filter(q => q.bench)) assert(!boosted.includes(q.id) && !rejects(build(CAM, [TURBO, q.id])), q.id);
  p.race(); const v = R.run(build(CAM, [])); assert(p.text('stats').includes(v.et.toFixed(3)) && p.text('stats').includes(v.chassis.x.wheelHp.toFixed(0)));
  assert.match(p.text('stats'), /Dyno · whp \(locked\)/); assert.match(p.text('read'), /Road · whp/); assert.match(p.text('legend'), /Road whp/);
  assert.equal(p.text('peakAccel'), 'Peak ' + (Math.max(...v.rows.map(r => r.acceleration)) / 9.80665).toFixed(2) + ' g');
  assert(!/NaN|undefined|Infinity/.test(['stats', 'read', 'slip', 'notice', 'build', 'phase', 'pinned'].map(p.text).join()));
});
await check('page: torque cap names every binding part, and only the clutch in Override', () => {
  const swap = M.swap(build(AE, [], { engine: 'eng_thunder_v8_6_2l_na' }), ['Race Multi-Disc Clutch', 'Drag Gear Set', 'Billet Axles'].map(M.id)), strong = M.swap(M.start(CAM, null, 'turbo'), [...FUEL, ...['Billet Rods', 'Billet Pistons', 'Sleeved Block', 'Billet Crankshaft'].map(M.id)]);
  // A dual-clutch gearbox carries its own clutches, so in this build clutch and gearbox reach the same 1,500 lb-ft cap.
  const tie = build('audi_rs3_8v_2017', ['drivetrain_dual_clutch_upgrade', 'turbo_kt_82_mega', 'fuel_2600cc_injector_set', 'fuel_dual_in_line_race_pumps', 'ecu_full_standalone_ecu', 'intercooler_front_mount_4_5in_race_core', 'fuel_e85_flex_fuel_kit', 'turbo_60mm_external_wastegate'],
    { engine: 'eng_thunder_v8_6_2l_sc_mk2', boost: 60, mode: 'override' }), tied = M.solve(tie);
  assert.equal(tied.drive.clutch, tied.drive.gearbox); const seen = [];
  for (const c of [swap, { ...strong, mode: 'override' }, { ...strong, mode: 'protected' }, tie]) {
    const x = M.solve(c), p = page(html, { hash: link(c) }); assert.equal(p.text('importWarning'), ''); p.race();
    const parts = L.DRIVE.filter(k => (c.mode === 'protected' || k === 'clutch') && x.drive[k] === x.hold).map(k => L.LABEL[k].toLowerCase()).join(', '), notes = p.notes();
    assert(parts && notes.some(t => t.startsWith(`Torque capped · ${parts} · ${x.hold.toFixed(0)} lb-ft`)), notes.join(' | '));
    assert.equal(notes.includes('Override leaves only clutch slip active.'), c.mode === 'override'); seen.push(c.mode + ': ' + parts);
  }
  return seen.join('; ');
});
await check('page: pin comparison reports weight and unchanged power, and stays quiet about itself', () => {
  const p = page(html); p.race(); p.fire('pin', 'onclick'); assert(!p.notes().some(t => /pin/.test(t)));
  const cage = M.D.parts.filter(q => q.subcategory === 'weight_reduction' && q.weight_lb > 0 && M.fits(build(CAM, []), q.id)).sort((a, b) => b.weight_lb - a.weight_lb)[0], key = F.slotKey(cage);
  p.set(key, cage.id); p.race(); const notes = p.notes();
  assert(notes.some(t => t.includes(`+${Math.round(cage.weight_lb)} lb heavier`)), notes.join(' | ')); assert(notes.includes('Peak dyno power matches the pin at the crank and wheels.'));
});
await check('page: imported bench manifold is dropped with a warning; bad links are refused', () => {
  const p = page(html, { hash: link(build(CAM, [TURBO, 'turbo_manifold_equal'], { boost: 18 })) }); assert.match(p.text('importWarning'), /Equal-Length Turbo Manifold/); p.race(); assert(!p.text('build').includes('Manifold'));
  for (const c of [build(CAM, ['<img>']), build('__proto__', []), build(CAM, [PULLEY, TURBO])]) assert.match(page(html, { hash: link(c) }).text('importWarning'), /^Could not load/);
});
await check('page: catalog names never reach innerHTML', () => {
  const evil = '<img src=x onerror=alert(1)>', p = page(html, { edit: D => { for (const c of D.cars) c.model = evil; for (const q of D.parts) q.name += evil; } });
  p.set('differential', 'drivetrain_clutch_type_lsd'); p.race(); p.fire('pin', 'onclick');
  assert(p.text('title').includes(evil) && p.text('build').includes(evil)); assert(p.writes.length > 10 && p.writes.every(w => !w.includes('<img')));
});
await check('page: 44 px touch rules are present for every kind of control', () => {
  const css = html.split('<style>')[1].split('</style>')[0];
  for (const r of [/select,input,button\{[^}]*min-height:44px/, /summary\{[^}]*min-height:44px/, /footer a\{[^}]*min-height:44px/, /@media\(max-width:380px\)/]) assert.match(css, r);
});

// ---------- 8. existing suites ----------
await pool;
for (const s of suiteResults) await check(`suite ${s.name} (${s.s} s)`, () => { assert.equal(s.code, 0, s.out.slice(-900)); return s.out.trim().split('\n').filter(l => /passed|^PASS \d+ combustion|^PASS override/.test(l)).at(-1)?.slice(0, 110); });
await check('repository files untouched', () => assert.equal(git('status', '--porcelain').toString(), statusBefore));
console.log(`\n${count.pass} passed, ${count.fail} failed, ${count.known} known gaps, ${count.fixed} fixed`);
process.exitCode = count.fail ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
