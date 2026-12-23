/* CINDER Drop Lab. Page controller, pixel icons and sound only.
   CinderRarity decides every outcome, odd, payout and price. CinderModifiers owns every prefix, delta and shop price.
   This file never rolls anything itself.
   Each spin is decided and saved before its animation starts, so skipping or closing the page changes nothing. */
(() => {
'use strict';
const M = CinderModifiers, R = CinderRarity, C = CinderCatalogOrder;
const $ = id => document.getElementById(id);
// The storage key predates later save versions and stays, so older labs are found and moved forward.
const STORE = 'cinder.rarity.v1', SAVE_VERSION = 3, DEFAULT_SEED = 9, MAX_SEED = 4294967295, AUDIT_SPINS = 10000, TEST_CREDITS = 5000, TEST_CASH = 10000, PAGE = 40, RECENT = 12;
const calm = globalThis.matchMedia('(prefers-reduced-motion: reduce)');

// ---------- small helpers ----------
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
const sum = list => list.reduce((a, b) => a + b, 0);
const num = x => x.toLocaleString('en-US');
const count = (n, one, many = one + 's') => num(n) + ' ' + (n === 1 ? one : many);
const money = x => '$' + num(x);
const pct = x => (x * 100).toFixed(2) + '%';
/** A published rate without trailing zeros, such as 4.2%. */
const share = x => +(x * 100).toFixed(2) + '%';
/** Element builder. Text always goes through textContent, so catalog names are never parsed as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  if (tag === 'button') n.type = 'button';
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else if (k === 'data') Object.assign(n.dataset, v);
    else if (k === 'r') { n.dataset.r = v; n.style.setProperty('--r', R.RARITIES[v].color); }
    else if (k === 'band') { n.dataset.band = v; n.style.setProperty('--b', R.RARITIES[v].color); }
    else if (k.startsWith('aria-') || k === 'role' || k === 'scope') n.setAttribute(k, v);
    else n[k] = v;
  }
  n.append(...kids.flat().filter(k => k != null));
  return n;
}
/** Percentages at two decimals that add up to exactly 100.00 when the odds add up to 1. */
function percents(odds) {
  const ids = Object.keys(odds), raw = ids.map(r => odds[r] * 10000), cut = raw.map(x => Math.floor(x + 1e-7));
  let left = Math.round(sum(raw)) - sum(cut);
  for (const i of ids.map((_, i) => i).sort((a, b) => (raw[b] - cut[b]) - (raw[a] - cut[a]))) if (left > 0) { cut[i]++; left--; }
  return Object.fromEntries(ids.map((r, i) => [r, (cut[i] / 100).toFixed(2) + '%']));
}

// ---------- catalog ----------
/* The page groups items by its own twelve categories, so the core receives the catalog with those ids as `category`.
   They are the shop's, with Suspension & Chassis split in two and Crate Motors added. The core files engines under crate_motor itself.
   Order, ids and rarities stay as they are, so no outcome moves. Reveal cards read the raw records. */
const shopCategory = p => { const id = C.SUBCATEGORY_ORDER[p.subcategory].categoryId; return id === 'chassis' ? M.groupOf(p, 'parts') : id; };
const catalog = { parts: DATA.parts.map(p => ({ ...p, category: shopCategory(p) })), engines: DATA.engines };
const byId = { parts: new Map(DATA.parts.map(p => [p.id, p])), engines: new Map(DATA.engines.map(e => [e.id, e])) };
const CATEGORIES = C.CATEGORIES.flatMap(c => c.id === 'chassis' ? [{ id: 'suspension', label: 'Suspension & Links' }, { id: 'cage_chassis', label: 'Cage & Chassis Fab' }] : [{ id: c.id, label: c.label }])
  .concat({ id: 'crate_motor', label: 'Crate Motors' });
// Body panels stay in the cash shop. This heading only shows for panels kept from an older save.
const categoryName = { ...Object.fromEntries(CATEGORIES.map(c => [c.id, c.label])), body_aero: 'Body Panels' };
const categoryOf = (entry, kind) => kind === 'engines' ? 'crate_motor' : shopCategory(entry);
const kindOf = itemId => byId.parts.has(itemId) ? 'parts' : 'engines';
const tierName = r => R.RARITIES[r].label;
const nameOf = (entry, kind) => kind === 'engines' ? entry.game_name : entry.name;
const typeOf = (entry, kind) => kind === 'engines' ? entry.engine_type : entry.type_label;
const rank = r => R.RARITIES[r].rank;
const keyOf = i => i.itemId + '::' + i.finishId;
const serialText = e => '#' + String(e.serial).padStart(3, '0') + '/' + e.cap;
const sortedParts = C.groupCatalogParts(DATA.parts).flatMap(g => g.parts), sortedEngines = DATA.engines.slice().sort((a, b) =>
  a.tier - b.tier || a.price - b.price || (a.game_name < b.game_name ? -1 : 1));
/** Shop order for both kinds, with a heading for each group. Only the last group holds items that cannot drop or be crafted. */
const SHOP = Object.keys(categoryName).map(id => ({ id, label: categoryName[id], kind: id === 'crate_motor' ? 'engines' : 'parts',
  items: id === 'crate_motor' ? sortedEngines : sortedParts.filter(p => shopCategory(p) === id) }));
const droppable = (entry, kind) => M.isDropEligible(entry, kind);

// ---------- saved lab ----------
const DEFAULTS = { machineId: 'street_crate', view: 'pcr', category: '', pity: true, auto: false, fast: false, editionOnly: false };
let lab = freshLab(DEFAULT_SEED), saveState = '';
function freshLab(seed) { return { state: R.initialState(seed), prefs: { ...DEFAULTS }, before: null }; }

/** The prefix that changes nothing. Items saved before prefixes existed get it, because their stats were exactly 1.00x. */
const stockModifier = (entry, kind) => M.modifiersFor(entry, kind, 'common').find(m => !Object.keys(m.deltas).length);
// Engine crates were folded into the three unified crates. Anything saved under one now belongs to the Street Crate.
const RETIRED_CRATES = ['junkyard_engine', 'builder_engine', 'legend_engine'];
/** Finds a saved prefix in the core's own table and marks it as a sleeper or not. Only the id is trusted.
    Version 2 kept suspension, cage and tire prefixes in one chassis_grip group. They move to the same name in the new group, or
    to the closest score in the same band when the new group has no such name. Body panels have no prefix. */
function readModifier(saved, entry, kind, rarity, version) {
  if (!droppable(entry, kind)) return null;
  const stock = stockModifier(entry, kind), own = M.effectiveBand(rarity), pool = band => M.modifiersFor(entry, kind, band === own ? rarity : band);
  const find = () => {
    if (version === 1 || saved == null) return stock;
    const known = [stock, ...Object.keys(M.UPROLL_ODDS[rarity]).flatMap(pool)].find(m => m.id === saved.id);
    if (known || version !== 2) return known;
    const [, band, name] = /^chassis_grip_([a-z]+)_(\w+)$/.exec(saved.id) || [];
    if (band === 'common' && name === 'stock_spec') return stock;
    if (band !== own || !plain(saved.deltas)) return undefined;
    const off = m => Math.abs(M.scoreModifier(m) - M.scoreModifier(saved));
    return pool(own).find(m => m.id === [m.group, band, name].join('_')) || pool(own).reduce((a, b) => off(b) < off(a) ? b : a);
  };
  const mod = find();
  if (!mod) throw new Error('bad save');
  return M.markUpRoll(mod, rarity);
}
/** Rebuilds a saved lab from checked values only. Returns null when anything looks wrong.
    Version 1 saves have no cash, prefixes or shop counts. They keep the starting values from initialState. */
function readLab(raw) {
  const whole = (x, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(x) && x >= 0 && x <= max;
  const need = ok => { if (!ok) throw new Error('bad save'); };
  try {
    const saved = JSON.parse(raw), s = saved.state;
    need(plain(saved) && [1, 2, SAVE_VERSION].includes(saved.v) && plain(s) && plain(saved.prefs));
    const old = saved.v === 1, crateOf = id => saved.v < 3 && RETIRED_CRATES.includes(id) ? 'street_crate' : id;
    need(whole(s.seed, MAX_SEED) && whole(s.rngState, MAX_SEED) && Array.isArray(s.owned) && Array.isArray(s.discoveredIds) && plain(s.discoveredRarity) && Array.isArray(s.history));
    const next = R.initialState(s.seed);
    next.rngState = s.rngState;
    for (const k of ['credits', 'respinTokens', 'totalSpins', 'sinceRare', 'sinceEpic', 'sinceLegendary', 'nextInstanceNum', 'duplicatesSalvaged', 'salvageCreditsEarned', 'jackpots']) {
      need(whole(s[k])); next[k] = s[k];
    }
    if (!old) for (const k of ['cash', 'reforges', 'gradeUps']) { need(whole(s[k])); next[k] = s[k]; }
    const caps = new Map(next.editions.map(e => [e.id, e.cap]));
    const issued = list => { need(plain(list)); return Object.fromEntries(next.editions.map(e => { need(whole(list[e.id], e.cap)); return [e.id, list[e.id]]; })); };
    const now = issued(Object.fromEntries(s.editions.map(e => [e.id, e.issued])));
    for (const e of next.editions) e.issued = now[e.id];
    const edition = e => {
      if (e === null) return null;
      need(plain(e) && caps.has(e.editionId) && whole(e.serial, caps.get(e.editionId)) && e.serial > 0);
      return { editionId: e.editionId, serial: e.serial, cap: caps.get(e.editionId) };
    };
    const known = i => need(plain(i) && has(R.RARITIES, i.rarity) && has(R.FINISHES, i.finishId));
    const seen = new Set();
    next.owned = s.owned.map(i => {
      known(i); need(has(byId, i.kind) && byId[i.kind].has(i.itemId) && /^item-\d+$/.test(i.instanceId) && !seen.has(i.instanceId));
      need(Number(i.instanceId.slice(5)) < s.nextInstanceNum && (i.source === 'craft' || has(R.MACHINES, crateOf(i.source))));
      seen.add(i.instanceId);
      const reforgeCount = old ? 0 : i.reforgeCount ?? 0;
      need(whole(reforgeCount));
      const entry = byId[i.kind].get(i.itemId);
      return { instanceId: i.instanceId, itemId: i.itemId, kind: i.kind, name: nameOf(entry, i.kind), category: categoryOf(entry, i.kind),
        rarity: i.rarity, finishId: i.finishId, edition: edition(i.edition), source: crateOf(i.source),
          modifier: readModifier(i.modifier, entry, i.kind, i.rarity, saved.v), reforgeCount };
    });
    for (const key of new Set(s.discoveredIds)) {
      const [itemId, finishId, more] = String(key).split('::');
      need(more === undefined && (byId.parts.has(itemId) || byId.engines.has(itemId)) && has(R.FINISHES, finishId) && has(s.discoveredRarity, key) && has(R.RARITIES, s.discoveredRarity[key]));
      next.discoveredIds.push(key); next.discoveredRarity[key] = s.discoveredRarity[key];
    }
    next.history = s.history.slice(-50).map(h => {
      known(h); need(has(R.MACHINES, crateOf(h.machineId)) && byId[kindOf(h.itemId)].has(h.itemId) && whole(h.spin));
      need(h.pityTriggered === null || has(R.PITY_RULES, h.pityTriggered));
      return { spin: h.spin, machineId: crateOf(h.machineId), itemId: h.itemId, finishId: h.finishId, rarity: h.rarity, edition: edition(h.edition), pityTriggered: h.pityTriggered };
    });
    const p = saved.prefs, prefs = { ...DEFAULTS };
    if (has(R.MACHINES, crateOf(p.machineId))) prefs.machineId = crateOf(p.machineId);
    if (p.view === 'slot') prefs.view = 'slot';
    if (CATEGORIES.some(c => c.id === p.category)) prefs.category = p.category;
    for (const k of ['pity', 'auto', 'fast', 'editionOnly']) if (typeof p[k] === 'boolean') prefs[k] = p[k];
    const before = saved.before == null ? null : { issued: issued(saved.before.issued), editionOnly: saved.before.editionOnly === true };
    return { state: next, prefs, before, old: saved.v !== SAVE_VERSION };
  } catch { return null; }
}
function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw === null) return;
    const saved = readLab(raw);
    if (saved) { const { old, ...rest } = saved; lab = rest; if (old) save(); }
    else saveState = 'The saved lab could not be read, so this is a fresh one.';
  } catch { saveState = 'blocked'; }
}
function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify({ v: SAVE_VERSION, state: lab.state, prefs: lab.prefs, before: lab.before }));
    if (saveState === 'blocked') saveState = '';
  } catch { saveState = 'blocked'; }
}
function commit(state) {
  lab.state = state; save();
  // The latest drops follow later shop work. A salvaged one keeps the last state it had.
  if (shown) for (const d of shown.drops) {
    const now = ownedNow(d.item.instanceId);
    if (now) Object.assign(d.item, { rarity: now.rarity, modifier: now.modifier, reforgeCount: now.reforgeCount });
  }
}

const machine = () => R.MACHINES[lab.prefs.machineId];
/** The same options go to spins, odds and audits, so all three always describe the same rules. */
const options = () => ({ pity: lab.prefs.pity, requireEdition: lab.prefs.editionOnly, category: lab.prefs.category || undefined });
const oddsFor = machineId => R.effectiveOdds(machineId, lab.state, lab.state.editions, { ...options(), catalog }), oddsNow = () => oddsFor(lab.prefs.machineId);
const chanceOf = (odds, tier) => sum(Object.keys(odds).filter(r => rank(r) >= rank(tier)).map(r => odds[r]));

// ---------- pixel icons ----------
/* Each icon is drawn on a 24x24 grid from blocks, discs and lines of a few materials. The bevel and the outline
   are added per pixel afterwards. Material `a` takes the finish color, `f` a color per engine family. */
const GRID = 24;
const METALS = { s: '#97a3ad', d: '#59646e', r: '#31373c', k: '#0d1114', o: '#c4773f', y: '#dcb552', b: '#4b93d8', g: '#4fae6a', e: '#d64a42', w: '#e8edf0' };
function pen() {
  const px = Array(GRID * GRID).fill('');
  const dot = (x, y, m) => { x = Math.round(x); y = Math.round(y); if (x > 0 && y > 0 && x < GRID - 1 && y < GRID - 1) px[y * GRID + x] = m; };
  const p = {
    px,
    box(x, y, w, h, m) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, m); return p; },
    disc(cx, cy, rad, m) { for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) dot(x, y, m); return p; },
    line(x0, y0, x1, y1, w, m) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1; for (let i = 0; i <= n; i++) p.box(Math.round(x0 + (x1 - x0) * i / n - (w - 1) / 2), Math.round(y0 + (y1 - y0) * i / n - (w - 1) / 2), w, w, m); return p; },
    /** Same shape at n even steps around a center. */
    spin(cx, cy, rad, n, draw, turn = 0) { for (let i = 0; i < n; i++) { const a = (i / n + turn) * 2 * Math.PI; draw(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } return p; },
    gear(cx, cy, rad, teeth, m, bore = 2) { p.spin(cx, cy, rad, teeth, (x, y) => p.box(x - .5, y - .5, 2, 2, m)); return p.disc(cx, cy, rad - .6, m).disc(cx, cy, bore, 'k'); },
    turbo(cx, cy, rad, m = 'a') { p.box(cx, cy - rad, rad + 3, Math.max(3, rad * .7), 's').disc(cx, cy, rad, 's').disc(cx, cy, rad * .66, 'k').spin(cx, cy, rad * .4, 6, (x, y) => p.line(cx, cy, x, y, 1, m)); return p.disc(cx, cy, 1, 'w'); }
  };
  return p;
}
const PARTS = {
  air_filter: p => { for (let i = 0; i < 12; i++) p.box(9 - (i >> 1), 4 + i, 7 + (i >> 1) * 2, 1, 'e'); for (let x = 5; x < 20; x += 3) p.line(x, 15, 9 + (x - 4) * .4, 5, 1, 'r'); p.box(8, 2, 9, 3, 'a').box(3, 16, 19, 4, 's'); },
  air_intake: p => p.line(5, 19, 5, 10, 5, 'a').line(5, 9, 14, 9, 5, 'a').box(2, 18, 7, 3, 's').box(15, 4, 6, 11, 'e').box(17, 4, 1, 11, 'r').box(19, 4, 1, 11, 'r').box(13, 6, 2, 7, 'd'),
  throttle_body: p => p.box(3, 3, 18, 18, 'a').disc(11.5, 11.5, 7, 's').disc(11.5, 11.5, 5.6, 'k').line(8, 15, 15, 8, 2, 'y').box(4, 4, 2, 2, 'k').box(18, 4, 2, 2, 'k').box(4, 18, 2, 2, 'k').box(18, 18, 2, 2, 'k'),
  intake_manifold: p => { p.box(2, 3, 20, 7, 'a').box(4, 5, 16, 1, 'k'); for (const x of [3, 8, 13, 18]) p.box(x, 10, 3, 8, 's'); p.box(2, 18, 20, 3, 'd'); },
  muffler: p => p.box(1, 10, 5, 4, 's').box(5, 6, 13, 12, 'a').box(4, 8, 15, 8, 'a').box(8, 6, 1, 12, 'd').box(15, 6, 1, 12, 'd').box(18, 8, 5, 3, 's').box(18, 13, 5, 3, 's'),
  exhaust_system: p => p.line(2, 5, 8, 5, 3, 's').line(8, 5, 13, 12, 3, 's').box(11, 9, 9, 9, 'a').box(20, 10, 3, 3, 'w').box(20, 14, 3, 3, 'w').box(4, 3, 2, 5, 'd'),
  header: p => { p.box(2, 2, 20, 3, 'd'); for (const x of [4, 9, 14, 19]) p.line(x, 5, x, 9, 3, 'a').line(x, 9, 11.5, 17, 3, 'a'); p.box(9, 16, 6, 5, 's').box(7, 20, 10, 2, 'd'); },
  downpipe: p => p.box(2, 3, 5, 9, 'd').line(7, 7, 13, 8, 5, 'a').line(13, 8, 15, 17, 5, 'a').box(11, 18, 9, 3, 'd').box(3, 5, 1, 1, 'k').box(3, 9, 1, 1, 'k').disc(13, 7, 1, 'y'),
  fuel_pump: p => p.box(8, 6, 8, 14, 'a').box(8, 9, 8, 1, 'd').box(8, 17, 8, 1, 'd').box(6, 4, 12, 3, 's').box(10, 1, 3, 3, 'o').box(17, 3, 4, 2, 'e').box(9, 20, 6, 2, 'r'),
  injectors: p => { p.box(2, 3, 20, 4, 'a'); for (const x of [3, 8, 13, 18]) p.box(x, 7, 3, 3, 'r').box(x, 10, 3, 6, 'g').box(x + 1, 16, 1, 4, 's'); },
  fuel_type_kit: p => p.box(4, 7, 15, 14, 'a').box(6, 3, 9, 2, 'a').box(6, 4, 2, 3, 'a').box(13, 4, 2, 3, 'a').line(7, 10, 15, 18, 1, 'k').line(15, 10, 7, 18, 1, 'k').box(17, 4, 4, 4, 'y'),
  methanol_system: p => p.box(3, 8, 12, 13, 'w').box(4, 12, 10, 8, 'b').box(6, 5, 5, 3, 'a').line(15, 18, 20, 18, 1, 'r').line(20, 18, 20, 11, 1, 'r').box(18, 7, 5, 4, 'a').box(19, 3, 1, 2, 'b').box(17, 4, 1, 2, 'b').box(21, 4, 1, 2, 'b'),
  radiator: p => { p.box(2, 4, 3, 17, 'a').box(19, 4, 3, 17, 'a').box(5, 5, 14, 15, 'd'); for (let y = 6; y < 20; y += 3) p.box(5, y, 14, 1, 's'); p.box(9, 2, 6, 3, 'a').box(10, 1, 4, 1, 'y'); },
  intercooler: p => { p.box(5, 7, 14, 11, 's'); for (let x = 6; x < 19; x += 2) p.box(x, 8, 1, 9, 'd'); p.box(2, 7, 4, 11, 'a').box(18, 7, 4, 11, 'a').box(2, 3, 4, 4, 'a').box(18, 18, 4, 4, 'a'); },
  nitrous_system: p => p.box(7, 6, 10, 16, 'a').box(8, 5, 8, 1, 'a').box(10, 3, 4, 2, 'y').box(8, 1, 8, 2, 'd').box(7, 11, 10, 6, 'w').line(9, 15, 9, 12, 1, 'e').line(14, 15, 14, 12, 1, 'e').line(9, 12, 14, 15, 1, 'e'),
  nitrous_support: p => p.box(3, 8, 8, 14, 'a').box(5, 5, 4, 3, 'y').box(2, 11, 10, 2, 'd').box(2, 17, 10, 2, 'd').disc(17, 9, 5, 's').disc(17, 9, 3.6, 'w').line(17, 9, 19, 7, 1, 'e').line(9, 6, 13, 6, 1, 'o').box(16, 14, 2, 6, 'o'),
  nitrous_controller: p => p.box(3, 4, 18, 14, 'a').box(5, 6, 14, 5, 'k').box(6, 9, 2, 1, 'g').box(9, 8, 2, 2, 'g').box(12, 7, 2, 3, 'y').box(15, 7, 2, 3, 'e').disc(7, 14, 1, 'g').disc(11, 14, 1, 'y').disc(15, 14, 1, 'e').box(9, 18, 6, 4, 'r'),
  single_turbo: p => p.turbo(10, 12.5, 9).box(18, 2, 4, 7, 'a'),
  multi_turbo: p => { p.turbo(7, 8, 5.6).turbo(13, 16, 5.6); },
  turbo_manifold: p => { p.box(1, 3, 22, 3, 'd'); for (const x of [2, 8, 14, 19]) p.box(x, 6, 3, 5, 'o'); p.box(2, 10, 20, 5, 'a').box(8, 15, 7, 3, 'a').box(6, 18, 11, 3, 's').box(7, 19, 1, 1, 'k').box(15, 19, 1, 1, 'k'); },
  wastegate: p => p.disc(11.5, 8, 6, 'a').box(5, 8, 14, 2, 'd').box(9, 10, 6, 7, 's').box(15, 12, 6, 4, 's').box(6, 17, 12, 4, 's').box(10, 1, 3, 2, 'y'),
  boost_controller: p => p.box(2, 5, 20, 14, 'a').disc(8, 12, 5, 'k').disc(8, 12, 3.9, 'w').line(8, 12, 10, 9, 1, 'e').box(15, 8, 5, 3, 'k').box(16, 9, 3, 1, 'g').disc(17, 15, 1.6, 'd'),
  blow_off_valve: p => p.box(5, 2, 14, 3, 'a').box(7, 5, 10, 3, 'a').box(8, 8, 8, 8, 's').box(8, 11, 8, 1, 'd').box(10, 16, 5, 5, 'r').box(16, 11, 5, 4, 's'),
  supercharger_kit: p => { p.box(6, 6, 16, 10, 'a'); for (let x = 8; x < 21; x += 3) p.box(x, 6, 1, 9, 'd'); p.box(9, 2, 10, 4, 's').box(10, 3, 8, 1, 'k').disc(5, 12, 4.4, 'd').disc(5, 12, 1.6, 'y').box(7, 17, 14, 4, 's'); },
  blower_pulley: p => p.disc(11.5, 11.5, 8, 'a').disc(11.5, 11.5, 6, 'd').disc(11.5, 11.5, 4.4, 'a').disc(11.5, 11.5, 2, 'k'),
  crank_pulley: p => p.disc(11.5, 11.5, 10, 'r').disc(11.5, 11.5, 8.4, 'a').spin(11.5, 11.5, 5, 5, (x, y) => p.disc(x, y, 1.7, 'k')).disc(11.5, 11.5, 2, 's').box(11, 1, 2, 3, 'w'),
  drive_ratio_gears: p => p.gear(8, 9, 6, 11, 'a').gear(17, 17, 4, 8, 's', 1),
  ignition: p => p.box(10, 1, 4, 3, 's').box(9, 4, 6, 7, 'w').box(9, 6, 6, 1, 'd').box(6, 11, 12, 4, 'a').box(9, 15, 6, 4, 's').box(9, 17, 6, 1, 'd').box(11, 19, 2, 2, 'w').box(14, 19, 1, 3, 's').box(11, 22, 4, 1, 's').box(17, 19, 3, 1, 'y').box(18, 18, 1, 3, 'y'),
  ecu: p => { p.box(3, 4, 18, 13, 'a').box(7, 7, 9, 7, 'k').box(9, 9, 5, 3, 'g'); for (let x = 4; x < 20; x += 3) p.box(x, 17, 2, 4, 'y'); p.box(4, 5, 1, 1, 'k').box(19, 5, 1, 1, 'k'); },
  camshaft: p => { p.box(1, 11, 22, 3, 's'); for (const [x, y] of [[3, 6], [8, 11], [13, 6], [18, 11]]) p.box(x, y, 3, 8, 'a').box(x, y === 6 ? 5 : 19, 3, 1, 'w'); },
  cylinder_head: p => { p.box(1, 7, 22, 11, 'a').box(1, 16, 22, 3, 'd'); for (const x of [3, 9, 15]) p.box(x, 10, 5, 4, 'k').box(x, 3, 2, 4, 's').box(x + 3, 3, 2, 4, 's'); },
  pistons: p => p.box(5, 3, 14, 9, 'a').box(5, 5, 14, 1, 'k').box(5, 7, 14, 1, 'k').box(6, 12, 12, 5, 'a').disc(11.5, 13, 2.5, 'k').disc(11.5, 13, 1.5, 's').box(6, 17, 3, 4, 'a').box(15, 17, 3, 4, 'a'),
  connecting_rods: p => p.line(17, 6, 7, 17, 4, 'a').line(16, 7, 9, 15, 1, 'd').disc(17.5, 5.5, 4, 's').disc(17.5, 5.5, 1.8, 'k').disc(6.5, 16.5, 5.4, 's').disc(6.5, 16.5, 2.8, 'k'),
  crankshaft: p => { p.box(1, 11, 22, 3, 's'); for (const [x, y] of [[3, 4], [9, 11], [15, 4]]) p.box(x, y, 2, 10, 'a').box(x + 3, y, 2, 10, 'a').box(x + 2, y === 4 ? 5 : 17, 1, 3, 'w'); },
  block_upgrade: p => { p.box(2, 4, 20, 16, 'a'); for (const [x, y] of [[7, 8.5], [16, 8.5], [7, 15.5], [16, 15.5]]) p.disc(x, y, 3, 's').disc(x, y, 2, 'k'); p.box(11, 5, 2, 2, 'k').box(11, 17, 2, 2, 'k'); },
  apex_seals: p => rotor(p, 11.5, 13, 9).spin(11.5, 13, 9, 3, (x, y) => p.disc(x, y, 1.8, 'y'), -.25),
  rotary_port_apex: p => { housing(p); rotor(p, 11.5, 12, 5); p.box(17, 9, 5, 6, 'o'); },
  rotary_housing: p => { housing(p); p.spin(11.5, 11.5, 9.6, 10, (x, y) => p.box(x, y, 1, 1, 'k')); },
  rotary_shaft: p => p.box(1, 11, 22, 3, 's').disc(8, 10, 5, 'a').disc(16, 14, 5, 'a').disc(8, 10, 1.4, 'd').disc(16, 14, 1.4, 'd'),
  flywheel: p => p.gear(11.5, 11.5, 10, 26, 'd').disc(11.5, 11.5, 8, 'a').spin(11.5, 11.5, 5, 6, (x, y) => p.disc(x, y, 1, 'k')).disc(11.5, 11.5, 2, 'k'),
  final_drive: p => p.gear(9, 13, 8, 18, 'a', 3).box(17, 2, 5, 9, 's').box(17, 4, 5, 1, 'd').box(17, 7, 5, 1, 'd').box(19, 11, 2, 5, 's'),
  differential: p => p.box(1, 10, 22, 4, 's').disc(11.5, 12, 7.4, 'a').disc(11.5, 12, 5, 'd').spin(11.5, 12, 6.3, 8, (x, y) => p.box(x, y, 1, 1, 'k')).disc(11.5, 12, 2.6, 'a').box(1, 8, 2, 8, 'd').box(21, 8, 2, 8, 'd'),
  axles_driveshaft: p => p.line(4, 19, 19, 4, 4, 'a').disc(5, 18, 4, 's').disc(18, 5, 4, 's').disc(5, 18, 1.4, 'k').disc(18, 5, 1.4, 'k').line(10, 13, 13, 10, 1, 'w'),
  clutch: p => p.disc(11.5, 11.5, 10, 'o').spin(11.5, 11.5, 8.5, 12, (x, y) => p.box(x, y, 1, 1, 'k')).disc(11.5, 11.5, 6.4, 'a').spin(11.5, 11.5, 4, 4, (x, y) => p.disc(x, y, 1.3, 'y')).disc(11.5, 11.5, 1.6, 'k'),
  transmission: p => p.box(2, 5, 6, 15, 'a').box(8, 7, 8, 11, 'a').box(16, 9, 5, 7, 's').box(21, 11, 2, 3, 'd').box(10, 7, 1, 11, 'd').box(13, 7, 1, 11, 'd').box(11, 3, 2, 4, 's').disc(12, 2, 1.4, 'e').box(8, 18, 8, 2, 'd'),
  suspension: p => { p.box(10, 2, 4, 20, 's').box(6, 2, 12, 2, 'd').box(9, 15, 6, 5, 'd'); for (const y of [5, 8, 11, 14]) p.line(6, y, 17, y + 1, 2, 'a'); p.disc(11.5, 21, 1.6, 's'); },
  weight_reduction: p => p.box(3, 4, 18, 16, 'a').box(5, 6, 14, 5, 'k').disc(8, 15, 1.8, 'k').disc(12, 15, 1.8, 'k').disc(16, 15, 1.8, 'k').box(16, 12, 3, 1, 's'),
  slot_battery: p => p.box(3, 8, 18, 12, 'a').box(3, 8, 18, 3, 'r').box(5, 4, 4, 4, 'y').box(15, 4, 4, 4, 's').box(6, 14, 4, 1, 'w').box(14, 14, 4, 1, 'w').box(15, 13, 1, 3, 'w').box(16, 13, 1, 3, 'w'),
  slot_connectors: p => p.box(3, 2, 4, 20, 'a').box(17, 2, 4, 20, 'a').box(7, 5, 10, 3, 's').box(7, 16, 10, 3, 's').box(4, 4, 2, 2, 'k').box(18, 4, 2, 2, 'k').box(4, 18, 2, 2, 'k').box(18, 18, 2, 2, 'k'),
  slot_cage: p => p.line(3, 21, 6, 4, 2, 'a').line(20, 21, 17, 4, 2, 'a').line(6, 4, 17, 4, 2, 'a').line(4, 15, 19, 15, 2, 's').line(6, 5, 18, 20, 2, 's').line(17, 5, 5, 20, 2, 's').box(1, 20, 6, 2, 'd').box(17, 20, 6, 2, 'd'),
  slot_rear_link: p => p.line(5, 7, 18, 5, 3, 'a').line(5, 18, 18, 16, 3, 'a').disc(4, 7, 3, 's').disc(4, 7, 1.2, 'k').disc(19, 5, 3, 's').disc(19, 5, 1.2, 'k').disc(4, 18, 3, 's').disc(4, 18, 1.2, 'k').disc(19, 16, 3, 's').disc(19, 16, 1.2, 'k'),
  tire: p => { p.disc(11.5, 11.5, 10.5, 'r').spin(11.5, 11.5, 9.6, 18, (x, y) => p.box(x, y, 1, 1, 'k')).disc(11.5, 11.5, 6, 'a').disc(11.5, 11.5, 4.4, 'k').spin(11.5, 11.5, 4, 5, (x, y) => p.line(11.5, 11.5, x, y, 1, 's')); },
  wheel: p => { p.disc(11.5, 11.5, 10.4, 'a').disc(11.5, 11.5, 8.4, 'k').spin(11.5, 11.5, 8, 5, (x, y) => p.line(11.5, 11.5, x, y, 3, 'a'), -.05).disc(11.5, 11.5, 2.6, 's').disc(11.5, 11.5, 1, 'k'); }
};
PARTS.slot_back_half = PARTS.slot_cage; PARTS.slot_wheelie_bars = PARTS.slot_rear_link;
const shapeOf = entry => has(PARTS, 'slot_' + entry.slot) ? 'slot_' + entry.slot : entry.subcategory;
function rotor(p, cx, cy, rad) {
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const a = Math.atan2(y - cy, x - cx), d = Math.hypot(x - cx, y - cy);
    if (d <= rad * (.8 + .2 * Math.cos(3 * (a + Math.PI / 2)))) p.box(x, y, 1, 1, 'a');
  }
  return p.disc(cx, cy, rad * .36, 'k').disc(cx, cy, rad * .2, 's');
}
function housing(p) {
  p.disc(11.5, 7.5, 7, 'a').disc(11.5, 15.5, 7, 'a').disc(11.5, 11.5, 8.6, 'a');
  return p.disc(11.5, 8.5, 5, 'k').disc(11.5, 14.5, 5, 'k');
}
function engineIcon(p, entry) {
  const layout = entry.layout, n = entry.cylinders || 0;
  const boosted = /turbo/i.test(entry.aspiration), twin = /twin/i.test(entry.aspiration);
  if (layout === 'Electric') {
    p.box(3, 6, 14, 12, 'a').box(17, 10, 5, 4, 's').box(5, 18, 10, 2, 'd').box(8, 3, 5, 3, 'f');
    for (let x = 5; x < 16; x += 3) p.box(x, 7, 1, 10, 'd');
    p.line(11, 8, 8, 12, 1, 'y').line(8, 12, 12, 12, 1, 'y').line(12, 12, 9, 16, 1, 'y');
  } else if (/^Rotary/.test(layout)) {
    const four = layout.includes('4');
    for (const x of four ? [2, 7, 12, 17] : [3, 12]) p.box(x, 5, four ? 4 : 8, 14, 'a').disc(x + (four ? 1.5 : 3.5), 11.5, four ? 1.5 : 2.8, 'k');
    p.box(1, 10, 22, 2, 'f').box(2, 19, 20, 2, 'd').box(4, 2, 16, 2, 's');
  } else if (layout === 'Flat-4') {
    p.box(8, 6, 8, 12, 'd').box(1, 6, 7, 5, 'a').box(1, 13, 7, 5, 'a').box(16, 6, 7, 5, 'a').box(16, 13, 7, 5, 'a').box(2, 6, 2, 12, 'f').box(20, 6, 2, 12, 'f').box(9, 3, 6, 3, 's');
  } else if (/^I/.test(layout)) {
    p.box(3, 9, 18, 9, 's').box(3, 4, 18, 5, 'a').box(5, 5, 14, 1, 'f').box(4, 18, 16, 3, 'd');
    for (let i = 0; i < n; i++) p.box(4 + i * 16 / n, 11, 2, 5, 'k');
    p.disc(3, 15, 2.4, 'd');
  } else {
    // V and W engines: two leaning banks on a shared case, with one stack per cylinder pair.
    for (let i = 0; i < 8; i++) p.box(1 + i * .75, 5 + i, 7, 1, i < 3 ? 'a' : 's').box(16 - i * .75, 5 + i, 7, 1, i < 3 ? 'a' : 's');
    p.box(2, 5, 5, 1, 'f').box(17, 5, 5, 1, 'f').box(6, 13, 12, 6, 's').box(7, 19, 10, 2, 'd').disc(11.5, 16, 2.4, 'd');
    if (layout[0] === 'W') p.box(8, 3, 3, 8, 'a').box(13, 3, 3, 8, 'a');
    else if (!/supercharged/i.test(entry.aspiration)) for (let i = 0; i < Math.min(5, n / 2); i++) p.box(8 + i * 8 / Math.max(3, n / 2), 7, 1, 4, 'o');
  }
  if (/supercharged/i.test(entry.aspiration)) p.box(7, 2, 10, 6, 'a').box(9, 3, 1, 4, 'k').box(12, 3, 1, 4, 'k').box(15, 3, 1, 4, 'k').disc(7, 6, 2, 'y');
  if (boosted) { p.disc(19, 17, 3.6, 's').disc(19, 17, 1.7, 'k'); if (twin) p.disc(4, 17, 3.6, 's').disc(4, 17, 1.7, 'k'); }
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hsl = (h, s, l) => [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); });
/** Finish color at one pixel: machining lines, heat tint, polish and color shift show up inside the icon itself. */
function finishColor(id, x, y) {
  const base = rgb(R.FINISHES[id].swatch);
  if (id === 'brushed_billet') return base.map(c => c * (y % 2 ? .86 : 1));
  if (id === 'factory_cast') return base.map(c => c * ((x * 7 + y * 13) % 5 ? 1 : .84));
  if (id === 'titanium_heat_blued') return hsl((400 - (x + y) * 4) % 360, .56, .6);
  if (id === 'founders_gold_24k') return base.map(c => c * ((x + y) % 9 < 2 ? 1.25 : 1));
  if (id === 'prismatic_carbon') return hsl((x * 11 + y * 17 + 150) % 360, .6, (x + y) % 2 ? .7 : .58);
  if (id === 'serialized_mythic') return base.map(c => c * ((x - y + 48) % 8 < 2 ? .5 : 1));
  return base;
}
const iconCache = new Map();
function iconUrl(entry, kind, finishId) {
  const key = (kind === 'engines' ? entry.id : shapeOf(entry)) + '|' + finishId;
  if (iconCache.has(key)) return iconCache.get(key);
  const p = pen();
  if (kind === 'engines') engineIcon(p, entry); else PARTS[shapeOf(entry)](p);
  const hue = [...String(entry.family || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  const c = document.createElement('canvas');
  c.width = c.height = GRID;
  const g = c.getContext('2d'), image = g.createImageData(GRID, GRID), at = (x, y) => x < 0 || y < 0 || x >= GRID || y >= GRID ? '' : p.px[y * GRID + x];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const m = at(x, y), o = (y * GRID + x) * 4;
    if (!m) {
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) image.data.set([6, 8, 10, 255], o);
      continue;
    }
    const light = m === 'k' ? 1 : at(x, y - 1) !== m || at(x - 1, y) !== m ? 1.32 : at(x, y + 1) !== m || at(x + 1, y) !== m ? .66 : 1;
    const color = m === 'a' ? finishColor(finishId, x, y) : m === 'f' ? hsl(hue, .62, .55) : rgb(METALS[m]);
    image.data.set(color.map(v => Math.max(0, Math.min(255, v * light))).concat(255), o);
  }
  g.putImageData(image, 0, 0);
  const url = c.toDataURL('image/png');
  iconCache.set(key, url);
  return url;
}
const icon = (itemId, kind, finishId) => el('img', { class: 'px', src: iconUrl(byId[kind].get(itemId), kind, finishId), alt: '', draggable: false });

// ---------- shared pieces ----------
const tag = r => el('span', { class: 'tag', r, text: R.RARITIES[r].tag });
function swatch(id) {
  const n = el('i', { class: 'fin', data: { f: id } });
  n.style.setProperty('--f', R.FINISHES[id].swatch);
  return n;
}
const badge = (text, tone = '') => el('span', { class: 'badge ' + tone, text });
/* The item face: badges, headline, numbers, then the finish. The sheet, Spin 5× cards and inventory rows all use it.
   Never used on tape cards, since a prefix there would give the drop away. */
const flat = mod => !M.formatDeltas(mod).length;
const prefix = mod => el('b', { class: 'prefix', band: mod.band, data: { prefix: mod.id }, text: mod.label });
const prefixText = mod => (mod.upRolled ? 'Sleeper up-roll, ' : '') + mod.label + ' ' + (M.formatDeltas(mod).map(d => (d.good ? '▲ ' : '▼ ') + d.text).join(', ') || '0%');
/** One chip per delta, in the core's own words. ▲ helps and ▼ hurts, so -12% heat is ▲. A solid or dashed border repeats it. */
const chip = (tone, mark, text, spoken, key) => el('span', { class: 'buff ' + tone, data: key && { delta: key } }, el('i', { 'aria-hidden': 'true', text: mark }), el('span', { text }), spoken ? el('span', { class: 'sr', text: spoken }) : null);
const chips = mod => flat(mod) ? [chip('flat', '—', 'Stock tolerance (0%)')] : M.formatDeltas(mod).map(d => chip(d.good ? 'good' : 'bad', d.good ? '▲' : '▼', d.text, d.good ? ', better' : ', worse', d.key));
function axes(item) {
  const entry = byId[item.kind].get(item.itemId), mod = item.modifier, axis = (name, text, more) => el('span', { class: 'axis', data: { axis: name }, text, ...more });
  return el('span', { class: 'axes' }, axis('rarity', R.RARITIES[item.rarity].tag + ' ' + tierName(item.rarity), { r: item.rarity }), axis('tier', (item.kind === 'engines' ? 'Crate Motor · T' : 'Tier T') + entry.tier),
    mod ? axis('band', 'Prefix: ' + tierName(mod.band) + ' band', { band: mod.band }) : droppable(entry, item.kind) ? null : axis('panel', 'Body panel'));
}
const sleeper = mod => mod && mod.upRolled ? el('b', { class: 'sleeper', data: { steps: mod.upRollSteps }, text: '★ Sleeper Up-Roll (+' + mod.upRollSteps + ')' }) : null;
const headline = (item, node, props) => el(node, { class: 'headline', ...props }, item.modifier ? [prefix(item.modifier), ' '] : null, el('span', { class: 'nm', text: nameOf(byId[item.kind].get(item.itemId), item.kind) }));
/** The only place that states the finish. Rarity and finish multiply to 1.00×, read from the core rather than assumed. */
const finishLine = item => el('span', { class: 'finish' }, el('span', {}, swatch(item.finishId), 'Finish: ' + R.FINISHES[item.finishId].label + ' · ' + (R.FINISHES[item.finishId].statMult * R.RARITIES[item.rarity].statMult).toFixed(2) + '× Cosmetic Only'),
  item.rarity === 'mythic' ? el('span', { class: 'honest', text: 'Capped at Legendary Spec · Zero P2W' }) : null);
const face = item => el('span', { class: 'face' }, axes(item), sleeper(item.modifier), headline(item, 'span'), item.modifier ? el('span', { class: 'buffs' }, chips(item.modifier)) : null, finishLine(item));
/** Category pills. A row that scrolls sideways on phones and wraps on wide screens. Crate Motors comes first, so it shows without scrolling. */
function categoryPills(id, pick) {
  $(id).replaceChildren(...[{ id: '', label: 'All' }, ...CATEGORIES.slice(-1), ...CATEGORIES.slice(0, -1)].map(c => el('button', { data: { category: c.id }, text: c.label, onclick: () => pick(c.id) })));
}
function markPills(id, value) {
  const row = $(id);
  for (const b of row.children) pressed(b, b.dataset.category === value);
  const on = row.querySelector('[aria-pressed=true]'), end = on.offsetLeft + on.offsetWidth;
  if (on.offsetLeft < row.scrollLeft || end > row.scrollLeft + row.clientWidth - 28) row.scrollLeft = on.offsetLeft - 24;
}
const pressed = (n, on) => n.setAttribute('aria-pressed', String(!!on));
const toggle = (id, on) => { pressed($(id), on); $(id).querySelector('b').textContent = on ? 'ON' : 'OFF'; };
const pairs = rows => rows.filter(Boolean).map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v })));
let toastTimer = 0;
function toast(text) {
  $('toast').textContent = text; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}
/** First tap asks, second tap within `wait` does it. A second tap sooner than `hold` is an accidental double tap, so it is ignored. */
function twoTap(button, ask, act, { hold = 0, wait = 4000 } = {}) {
  let timer = 0, label = '', armedAt = 0;
  const rest = () => { clearTimeout(timer); timer = 0; button.textContent = label; button.classList.remove('armed'); };
  button.addEventListener('click', () => {
    if (timer) { if (Date.now() - armedAt >= hold) { rest(); act(); } return; }
    label = button.textContent; button.textContent = ask; button.classList.add('armed');
    armedAt = Date.now(); timer = setTimeout(rest, wait);
  });
}

// ---------- sound: off until asked for ----------
let audio = null, soundOn = false;
function tone(freq, length, { type = 'square', gain = .05, delay = 0, to = freq } = {}) {
  if (!soundOn || !audio) return;
  try {
    const t = audio.currentTime + delay, osc = audio.createOscillator(), vol = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    vol.gain.setValueAtTime(gain, t);
    vol.gain.exponentialRampToValueAtTime(.0001, t + length);
    osc.connect(vol).connect(audio.destination);
    osc.start(t); osc.stop(t + length + .02);
  } catch { /* Sound is optional. */ }
}
const sounds = {
  tick: () => tone(1500, .022, { gain: .03, to: 700 }),
  thud: () => tone(130, .13, { type: 'triangle', gain: .22, to: 52 }),
  tease: () => tone(330, 1.7, { type: 'triangle', gain: .06, to: 760 }),
  chime: r => [523, 659, 784, 1047, 1319, 1568].slice(0, rank(r)).forEach((f, i) => tone(f, .3, { type: 'triangle', gain: .08, delay: i * .08 })),
  jackpot: () => [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => tone(f, .16, { gain: .045, delay: .1 + i * .09 }))
};
async function setSound(on) {
  soundOn = false;
  if (on) {
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      audio ||= new Audio();
      soundOn = true;
      await audio.resume();
    } catch { soundOn = false; toast('Sound is not available here.'); }
  }
  pressed($('soundBtn'), soundOn);
  $('soundBtn').textContent = soundOn ? '♪ On' : '♪ Off';
}

// ---------- drop stage ----------
let shown = null;      // { drops, best } from the latest spin, or null.
let running = null;    // The animation in progress. running.finish() jumps to its end.
let batchOpen = false;

function fillCard(card) {
  const n = el('div', { class: 'card edge', r: card.rarity, data: { item: card.itemId } });
  n.append(...[icon(card.itemId, card.kind, card.finishId), el('span', { class: 'nm', text: card.name }), card.kind === 'engines' ? el('span', { class: 'motor', text: 'Crate Motor' }) : null,
    el('span', { class: 'base' }, el('span', { class: 'tag', text: card.tag }), swatch(card.finishId))].filter(Boolean));
  return n;
}
function buildTape(drop) {
  // Before the first spin the tape lists what this crate can pay. It is not a drawn result.
  const cards = drop ? drop.tape.map(fillCard) : Object.keys(machine().odds).map(r =>
    el('div', { class: 'card edge', r }, el('span', { class: 'big tag', text: R.RARITIES[r].tag }), el('span', { class: 'nm', text: R.RARITIES[r].label }), el('span', { class: 'base', text: pct(machine().odds[r]) })));
  $('tape').replaceChildren(...cards);
}
/** A plain factory-finish picture for the category reel. It names the category, not the prize. */
function crest(category) {
  const group = SHOP.find(g => g.id === category);
  return icon(group.items[0].id, group.kind, 'factory_cast');
}
function buildReels(drop) {
  const idle = () => { const tiers = Object.keys(machine().odds); return [0, 1, 2].map(i => ({ kind: 'rarity', value: tiers[Math.min(i, tiers.length - 1)], tier: tiers[Math.min(i, tiers.length - 1)] })); };
  const reels = [...document.querySelectorAll('.reel')], strips = drop ? drop.reels.strips : [idle(), idle(), idle()];
  reels.forEach((reel, i) => {
    reel.className = 'reel';
    reel.firstElementChild.replaceChildren(...strips[i].map(stop => {
      const n = el('div', { class: 'stop', r: stop.tier, data: { value: stop.value } });
      const line = stop.kind === 'rarity' ? el('span', { class: 'big tag', text: R.RARITIES[stop.value].tag }) : el('span', { class: 'nm', text: stop.kind === 'category' ? categoryName[stop.value] : stop.label });
      if (stop.kind === 'category') n.append(crest(stop.value));
      n.append(...(stop.kind === 'finish' ? [swatch(stop.value)] : []), line, stop.kind === 'rarity' ? el('span', { class: 'nm', text: R.RARITIES[stop.value].label }) : tag(stop.tier));
      return n;
    }));
  });
}
const tapeAt = i => { const c = $('tape').children[i]; return $('tapeWin').clientWidth / 2 - c.offsetLeft - c.offsetWidth / 2; };
const moveTape = x => { $('tape').style.transform = 'translate3d(' + x + 'px,0,0)'; };
const reelNodes = () => [...document.querySelectorAll('.reel')];
/** Puts stop i on the payline. Strips are built upward, so a rising i makes the symbols fall. */
function moveReel(reel, i) {
  const strip = reel.firstElementChild, h = strip.firstElementChild.offsetHeight;
  strip.style.transform = 'translate3d(0,' + (i * h - (reel.clientHeight - h) / 2) + 'px,0)';
}
/** Shows the latest result, or the idle stage, with nothing moving. */
function restStage() {
  const drop = shown && shown.drops[shown.best], slot = lab.prefs.view === 'slot';
  $('tapeWin').hidden = slot; $('slotWin').hidden = !slot; $('batch').hidden = !batchOpen;
  $('stage').classList.toggle('jackpot', !!(drop && drop.reels.jackpot)); $('stage').classList.toggle('list', batchOpen);
  if (slot) reelNodes().forEach((reel, i) => {
    moveReel(reel, drop ? drop.reels.stopIndex : 1);
    reel.classList.toggle('locked', !!drop); reel.classList.remove('tease');
    if (drop) reel.style.setProperty('--r', R.RARITIES[drop.reels.reels[i].tier].color);
  });
  else {
    moveTape(tapeAt(drop ? drop.winnerIndex : Math.floor(($('tape').children.length - 1) / 2)));
    if (drop) $('tape').children[drop.winnerIndex].classList.add('win');
  }
}
function note(text, gold = false) { $('stageNote').textContent = text; $('stageNote').classList.toggle('gold', gold); }
function restNote() {
  if (!shown) { note('Spins are free in this lab. Pick a crate and spin.'); return; }
  const { drops, best } = shown, drop = drops[best], jackpots = drops.filter(d => d.reels.jackpot);
  const paid = jackpots.map(d => d.reels.jackpot.label).join(', ');
  if (drops.length > 1) note((jackpots.length ? '3-match jackpot: ' + paid + '. ' : '') + '+' + sum(drops.map(d => d.prestigeGained)) + ' prestige. Tap a drop to inspect it.', !!jackpots.length);
  else note((jackpots.length ? '3-match jackpot: ' + paid + '. ' : '') + R.RARITIES[drop.rarity].tag + ' ' + drop.item.name, !!jackpots.length);
}

const easeOut = (t, power = 3) => 1 - (1 - t) ** power;
/** Runs draw(ms) each frame until length, then done(). Reduced motion goes straight to done(). */
function animate(length, draw, done) {
  const job = { frame: 0, finish() { if (running !== job) return; running = null; cancelAnimationFrame(job.frame); done(); } };
  running = job;
  if (calm.matches) { job.finish(); return; }
  let start = null;
  const step = now => {
    if (running !== job) return;
    start ??= now;
    if (now - start >= length) { job.finish(); return; }
    draw(now - start);
    job.frame = requestAnimationFrame(step);
  };
  draw(0);
  job.frame = requestAnimationFrame(step);
}
function playTape(drop, done) {
  const settle = 260, roll = lab.prefs.fast ? 850 : 3700, from = tapeAt(2), to = tapeAt(drop.winnerIndex), past = 11;
  const pitch = $('tape').children[1].offsetLeft - $('tape').children[0].offsetLeft;
  let last = -1;
  animate(roll + settle, ms => {
    // The roll runs slightly past the winner's center. The settle eases it back.
    const x = ms < roll ? from + (to - past - from) * easeOut(ms / roll) : to - past * (1 - easeOut((ms - roll) / settle));
    moveTape(x);
    const slot = Math.floor((from - x) / pitch + .5);
    if (slot !== last) { if (last >= 0) sounds.tick(); last = slot; }
  }, done);
}
function playReels(drop, done) {
  const { stopIndex, tease, reels: stops } = drop.reels, reels = reelNodes(), quick = lab.prefs.fast ? .4 : 1;
  const ends = [1100, 1800, tease ? 4300 : 2600].map(ms => ms * quick), locked = [false, false, false], last = [1, 1, 1];
  reels.forEach(r => { r.className = 'reel'; });
  animate(ends[2] + 120, ms => reels.forEach((reel, i) => {
    if (locked[i]) return;
    const t = Math.min(1, ms / ends[i]), at = 1 + (stopIndex - 1) * easeOut(t);
    moveReel(reel, at);
    if (Math.floor(at) !== last[i]) { last[i] = Math.floor(at); if (i === locked.indexOf(false)) sounds.tick(); }
    if (t < 1) return;
    locked[i] = true;
    reel.classList.remove('tease'); reel.classList.add('locked');
    reel.style.setProperty('--r', R.RARITIES[stops[i].tier].color);
    sounds.thud();
    if (i === 1 && tease) { reels[2].classList.add('tease'); sounds.tease(); note('Two tiers match. Reel 3 decides the jackpot.', true); }
  }), done);
}

function setBusy(on) {
  $('spin1').hidden = $('spin5').hidden = on;
  $('skipBtn').hidden = !on;
  for (const n of document.querySelectorAll('#machines button,#views button,#category button,#optBox button,#tokenBtn')) n.disabled = on;
}
function spinNow(spins, useRespinToken = false) {
  if (running) return;
  const before = lab.state;
  let result;
  try {
    result = R.spinBatch(catalog, lab.prefs.machineId, before, spins, { ...options(), autoSalvageDuplicates: lab.prefs.auto, useRespinToken });
  } catch (error) { toast(error.message); return; }
  const { drops, state } = result;
  commit(state);
  // Five spins play the reel of the best drop, then open all five.
  const best = drops.reduce((b, d, i) => rank(d.rarity) > rank(drops[b].rarity) ? i : b, 0);
  // Copies held just before each drop, for the duplicate badge.
  const held = new Map();
  for (const i of before.owned) held.set(keyOf(i), (held.get(keyOf(i)) || 0) + 1);
  shown = { drops, best, held: drops.map(d => { const n = held.get(keyOf(d.item)) || 0; if (!d.autoSalvaged) held.set(keyOf(d.item), n + 1); return n; }) };
  batchOpen = false;
  buildTape(drops[best]); buildReels(drops[best]);
  setBusy(true); note('');
  restStageHidden();
  $('skipBtn').focus({ preventScroll: true });
  (lab.prefs.view === 'slot' ? playReels : playTape)(drops[best], () => land(spins));
}
/** Correct view visible, glow off, before the motion starts. */
function restStageHidden() {
  const slot = lab.prefs.view === 'slot';
  $('tapeWin').hidden = slot; $('slotWin').hidden = !slot; $('batch').hidden = true;
  $('stage').classList.remove('jackpot', 'list');
}
function land(spins) {
  const { drops, best } = shown, drop = drops[best];
  setBusy(false);
  if (spins > 1) { batchOpen = true; buildBatch(); }
  restStage(); restNote(); renderAll();
  sounds.chime(drop.rarity);
  if (drops.some(d => d.reels.jackpot)) sounds.jackpot();
  $('live').textContent = drops.map(d => tierName(d.rarity) + ': ' + d.item.name + ', ' + prefixText(d.item.modifier) + ', ' + d.item.finishLabel + (d.reels.jackpot ? ', jackpot ' + d.reels.jackpot.label : '')).join('. ');
  if (spins === 1) {
    const mine = shown;
    // A short look at the landed card before the reveal covers it.
    setTimeout(() => { if (shown === mine && !running && !$('drop').hidden && !$('sheet').open) openReveal(0); }, calm.matches ? 0 : lab.prefs.fast ? 180 : 480);
  } else $('batch').firstElementChild.focus({ preventScroll: true });
}
const ownedNow = instanceId => lab.state.owned.find(i => i.instanceId === instanceId);
function fate(i) {
  const d = shown.drops[i], credits = R.RARITIES[d.item.rarity].salvageCredits;
  if (d.autoSalvaged) return ['Auto-salvaged +' + num(d.autoSalvaged.credits) + ' CC', 'dupe', '+' + num(d.autoSalvaged.credits)];
  if (!ownedNow(d.item.instanceId)) return ['Salvaged +' + num(credits) + ' CC', 'dupe', '+' + num(credits)];
  if (d.isNewDiscovery) return ['New Discovery +' + num(d.prestigeGained) + ' prestige', 'new', 'NEW'];
  return shown.held[i] ? ['Duplicate, salvage for +' + num(credits) + ' CC', 'dupe', 'DUPE'] : ['Found before, no copy held', 'dupe', 'BACK'];
}
function buildBatch() {
  $('batch').replaceChildren(...shown.drops.map((d, i) => {
    const [text, tone, short] = fate(i);
    const tier = R.RARITIES[d.item.rarity], b = el('button', { class: 'edge pop', r: d.item.rarity, 'aria-label': [tier.label, d.item.name, prefixText(d.item.modifier), d.item.finishLabel, text, d.reels.jackpot && 'Jackpot ' + d.reels.jackpot.label].filter(Boolean).join(', '), onclick: () => openReveal(i) },
      icon(d.item.itemId, d.item.kind, d.item.finishId), face(d.item),
      el('span', { class: 'end' }, el('em', { class: tone, text: d.item.edition ? '#' + d.item.edition.serial : short }), d.reels.jackpot ? el('em', { class: 'new', text: '3 MATCH' }) : null));
    b.style.animationDelay = i * 70 + 'ms';
    return b;
  }));
}

// ---------- reveal and inspect sheet ----------
function specRows(entry, kind) {
  const common = [['Shop price', money(entry.price)], ['Catalog rarity', R.RARITIES[entry.rarity].tag + ' ' + R.RARITIES[entry.rarity].label], ['Quality tier', 'T' + entry.tier]];
  if (kind === 'engines') return [['Engine', entry.engine_type], ['Aspiration', entry.aspiration], ['Power', num(entry.factory_hp) + ' hp'], ['Torque', num(entry.factory_torque_lbft) + ' lb-ft'],
    ['Redline', num(entry.redline_rpm) + ' rpm'], ['Weight', num(entry.weight_lb) + ' lb'], ...common];
  return [['Type', entry.type_label], entry.rating && entry.rating.label ? ['Rating', entry.rating.label] : null, entry.weight_lb > 0 ? ['Weight', num(entry.weight_lb) + ' lb'] : null, ...common];
}
/** Hero card, badges and specs shared by the reveal, the Machine Shop and the craft sheet. `middle` goes above the factory specs. */
function sheetParts(item, badges, burst, ...middle) {
  const entry = byId[item.kind].get(item.itemId), mod = item.modifier;
  const numbers = mod ? [...chips(mod), flat(mod) ? null : el('small', { class: 'key', 'aria-hidden': 'true', text: '▲ helps · ▼ hurts' })] : droppable(entry, item.kind) ? [chip('flat', '?', 'Prefix rolls when you craft it')] : [chip('flat', '—', 'No prefix')];
  const hero = el('div', { class: 'hero' }, axes(item), sleeper(mod), el('div', { class: 'lead' }, el('div', { class: 'art' }, burst ? el('div', { class: 'rays' }) : null, icon(item.itemId, item.kind, item.finishId)), headline(item, 'h2', { id: 'sheetTitle' })),
    el('div', { class: 'buffs' }, numbers), finishLine(item));
  const edition = item.edition && lab.state.editions.find(e => e.id === item.edition.editionId);
  const body = el('div', { class: 'body' },
    el('div', { class: 'badges' }, item.edition ? el('span', { class: 'badge serial', text: serialText(item.edition) }) : null, ...badges),
    edition ? el('p', { class: 'note mt', text: edition.name + '. ' + edition.cap + ' will ever exist.' }) : null,
    item.rarity !== entry.rarity ? el('p', { class: 'note mt', text: 'The catalog lists this item as ' + R.RARITIES[entry.rarity].tag + ' ' + tierName(entry.rarity) + '. This copy is ' + tierName(item.rarity) + ', which only sets its finish and prefix band.' }) : null,
    ...middle, el('h3', { class: 'mt', text: 'Factory Specs' }), el('dl', { class: 'specs' }, pairs(specRows(entry, item.kind))));
  return { hero, body };
}
function openSheet(rarity, reveal, ...content) {
  const sheet = $('sheet'), inner = $('sheetIn');
  sheet.style.setProperty('--r', R.RARITIES[rarity].color);
  sheet.className = reveal ? 'reveal' : '';
  inner.className = 'edge'; inner.dataset.r = rarity;
  inner.replaceChildren(...content.filter(Boolean));
  if (!sheet.open) sheet.showModal();
  inner.scrollTop = 0;
  (inner.querySelector('.acts button:not(:disabled)') || inner.querySelector('button')).focus({ preventScroll: true });
}
const closeSheet = () => $('sheet').close();
function salvageOne(instanceId) {
  const { state, creditsAwarded, salvaged } = R.salvageItem(lab.state, instanceId);
  if (!salvaged) return;
  commit(state);
  toast('+' + num(creditsAwarded) + ' CC');
  if (batchOpen) buildBatch();
  renderAll();
}
/** Salvaging a numbered copy retires its serial, so that one asks twice. */
function salvageButton(item, done = () => {}) {
  const act = () => { salvageOne(item.instanceId); done(); }, credits = R.RARITIES[item.rarity].salvageCredits;
  const b = el('button', { data: { act: 'salvage' }, text: 'Salvage +' + num(credits) + ' CC' });
  if (item.edition) twoTap(b, 'Retire ' + serialText(item.edition) + ' for good?', act); else b.addEventListener('click', act);
  return b;
}
function openReveal(i) {
  const d = shown.drops[i], [text, tone] = fate(i), jackpot = d.reels.jackpot, here = ownedNow(d.item.instanceId);
  const extra = [badge(text, tone), d.odds.pityTriggered ? badge(R.RARITIES[d.odds.pityTriggered].label + '+ pity', 'new') : null, d.usedRespinToken ? badge('Respin token used') : null,
    d.categoryFallback ? badge('No ' + tierName(d.rarity) + ' in this category, so any category') : null];
  const { hero, body } = sheetParts(d.item, extra, true);
  if (jackpot) body.prepend(el('p', { class: 'jack' }, '3-Match Jackpot: ' + jackpot.label, el('span', { text: 'Already added to your balance. It pays no stats.' })));
  const acts = el('div', { class: 'acts' }, el('button', { class: 'primary', data: { act: 'keep' }, text: here ? 'Keep' : 'Continue', onclick: closeSheet }), here ? el('button', { data: { act: 'shop' }, text: 'Machine Shop', onclick: () => openOwned(d.item.instanceId) }) : null, here ? salvageButton(d.item, closeSheet) : null,
    shown.drops.length === 1 ? el('button', { data: { act: 'again' }, text: here ? 'Keep And Spin Again' : 'Spin Again', onclick: () => { closeSheet(); spinNow(1); } }) : null);
  openSheet(d.item.rarity, true, hero, body, acts);
}

// ---------- machine shop: inspect, reforge, grade up and Spec-Class ----------
/* Every rating a prefix can move: label, unit, and 1 when lower is better. Paths read a catalog record.
   The numbers always come from applyPartModifier. A test checks that no changed rating is missing here. */
const STATS = {
  factory_hp: ['Power', ' hp'], factory_torque_lbft: ['Torque', ' lb-ft'], hp_per_liter: ['Power per liter', ' hp'], redline_rpm: ['Redline', ' rpm'],
  'stats.hp_ceiling': ['Power ceiling', ' hp'], 'stats.rated_gain_hp': ['Rated power gain', ' hp'], 'stats.gain_hp': ['Power gain', ' hp'], 'stats.hp_pct': ['Power gain', '%'], 'stats.tq_pct': ['Torque gain', '%'],
  'stats.rated_hp': ['Flow rating', ' hp'], 'stats.gate_flow_hp': ['Gate flow', ' hp'], 'stats.airflow_rel': ['Relative airflow', '×'],
  'stats.boost_psi_max': ['Max boost', ' psi'], 'stats.boost_psi_adjust_range': ['Boost range', ' psi'], 'stats.boost_control': ['Boost control rating', ''], 'stats.drive_mult': ['Drive ratio', '×'],
  spool_rpm_ref_2L: ['Spool onset at 2.0 L', ' rpm', 1], 'engine_fit.spool_rpm': ['Spool onset by engine size', ' rpm', 1], 'engine_fit.full_boost_rpm': ['Full boost by engine size', ' rpm', 1],
  'stats.spool_shift_pct': ['Spool onset shift', '%', 1], 'stats.spool_pct': ['Spool onset shift', '%', 1],
  'stats.flow_cc_min': ['Fuel flow', ' cc/min'], 'stats.flow_lb_hr': ['Fuel flow', ' lb/hr'], 'stats.flow_lph': ['Fuel flow', ' L/h'], 'stats.hp_rating': ['Power support by engine and fuel', ' hp'],
  'stats.cooling': ['Cooling rating', ''], 'stats.charge_cooling': ['Charge cooling rating', ''], 'stats.charge_cooling_eff': ['Charge cooling efficiency', ''], 'stats.charge_temp_delta_f': ['Charge temperature', ' °F', 1],
  'stats.intake_temp_delta_f': ['Intake temperature', ' °F', 1], 'stats.heat': ['Heat rating', '', 1],
  'stats.redline_delta_rpm': ['Redline change', ' rpm'], 'stats.max_rpm_unlock': ['Rev ceiling', ' rpm'],
  shift_time_ms: ['Shift time', ' ms', 1], 'stats.shift_ms': ['Shift time change', ' ms', 1], 'stats.launch_pct': ['Launch', '%'], 'stats.weight_transfer': ['Weight transfer rating', ''], 'stats.grip_mult': ['Grip', '×'],
  'stats.chassis_stiffness': ['Stiffness rating', ''], stage_hp: ['Stage power', ' hp'], 'stats.hp_add': ['Shot size', ' hp'], 'stats.ramp_start_pct': ['Shot starts at', '%'], 'stats.shot_consistency_pct': ['Shot consistency', '%'],
  weight_lb: ['Weight', ' lb', 1], 'stats.rot_mass_lb': ['Rotating weight removed', ' lb']
};
const numbers = v => typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : [];
/** Every number at a path. A rating the catalog leaves out counts as 0, which is how the core treats it. */
function ratings(entry, path) {
  const found = numbers(path.split('.').reduce((v, k) => Array.isArray(v) ? v.map(x => x[k]) : v && v[k], entry));
  return found.length ? found : [0];
}
const digits = x => x.toLocaleString('en-US', { maximumSignificantDigits: 5 });
const signed = x => (x > 0 ? '+' : '') + digits(x);
const span = (list, unit) => { const lo = Math.min(...list), hi = Math.max(...list); return (lo === hi ? digits(lo) : digits(lo) + '–' + digits(hi)) + unit; };
function specClass(entry, mod) {
  const factory = M.applyPartModifier(entry, mod, { ignoreModifiers: true }), built = M.applyPartModifier(entry, mod, { ignoreModifiers: false });
  const live = shop.ignore ? factory : built;
  const rows = Object.entries(STATS).flatMap(([path, [label, unit, lower]]) => {
    const was = ratings(factory, path), open = ratings(built, path), now = ratings(live, path);
    if (String(was) === String(open)) return [];
    const change = now[0] - was[0], good = lower ? change < 0 : change > 0;
    // A rating with many values moves by one percentage, so the row states that.
    const text = !change ? '1.00×, no change' : was.length > 1 ? signed(+(change / was[0] * 100).toFixed(2)) + '%' : signed(+change.toFixed(4)) + unit;
    return [el('div', { data: { stat: path } }, el('dt', { text: label }), el('dd', { text: span(now, unit) }), el('dd', { class: 'was', text: 'Spec-Class ' + span(was, unit) }), el('dd', { class: 'pill ' + (!change ? 'flat' : good ? 'good' : 'bad'), text }))];
  });
  const button = el('button', { class: 'tog', 'aria-pressed': String(shop.ignore), data: { act: 'spec-class' }, onclick: () => { shop.ignore = !shop.ignore; drawShop('spec-class'); } }, el('span', { text: 'Ignore Modifiers' }), el('b', { text: shop.ignore ? 'ON' : 'OFF' }));
  return el('section', { class: 'shop', data: { shop: 'spec' } }, el('h3', { text: 'Spec-Class Preview' }), button,
    el('p', { class: 'note', text: shop.ignore ? 'Spec-Class 1.00×: factory ratings only. The prefix stays on the item.' : rows.length ? 'Ratings with ' + mod.label + ' applied. Build 02 does not read all of them yet.' : mod.label + ' changes nothing, so this already matches Spec-Class 1.00×.' }),
    rows.length ? el('dl', { class: 'compare' }, rows) : null);
}

const priceText = price => [has(price, 'cash') ? money(price.cash) : null, has(price, 'credits') ? num(price.credits) + ' CC' : null].filter(Boolean).join(' + ');
/** A shop button that states its price, or what is missing. */
function payButton(act, label, price, run) {
  const s = lab.state, missing = Object.fromEntries(Object.entries(price).filter(([k, v]) => v > s[k]).map(([k, v]) => [k, v - s[k]])), poor = Object.keys(missing).length > 0;
  return el('button', { data: { act }, disabled: poor, onclick: run }, label + ' (' + priceText(price) + ')', poor ? el('small', { text: 'Need ' + priceText(missing) + ' more' }) : null);
}
/** Every prefix an item can roll at a rarity, by band, with the core's chance for each band. */
function poolList(key, heading, entry, kind, rarity, currentId) {
  const bands = Object.entries(M.UPROLL_ODDS[rarity]).map(([band, chance]) => ({ band, chance, pool: M.modifiersFor(entry, kind, band === M.effectiveBand(rarity) ? rarity : band) }));
  return el('details', { open: shop.open[key], data: { pool: key }, ontoggle: e => { shop.open[key] = e.target.open; } }, el('summary', { text: heading + ' (' + sum(bands.map(b => b.pool.length)) + ')' }),
    el('p', { class: 'note', text: 'Within a band, each is equally likely.' + (currentId ? ' A reforge never repeats the one you have.' : '') }),
    bands.map(({ band, chance, pool }) => [el('p', { class: 'share', band }, el('b', { text: share(chance) }), ' ' + tierName(band) + ' band' + (band === M.effectiveBand(rarity) ? '' : ', sleeper')),
      el('ul', { class: 'pool' }, pool.map(m => el('li', { data: { mod: m.id } }, prefix(m), chips(m), m.id === currentId ? el('span', { class: 'note', text: 'Fitted now' }) : null)))]).flat());
}
/** What the last visit changed. Scores only rank prefixes on the same catalog item, so this names a direction and no number. */
function shopResult(act) {
  const d = shop.done;
  if (!d || d.act !== act) return null;
  const before = d.previousModifier, now = d.item.modifier, step = M.scoreModifier(now) - M.scoreModifier(before);
  return el('div', { class: 'result', role: 'status' }, d.from ? el('p', {}, tag(d.from), ' → ', tag(d.to)) : null,
    d.keptUpRoll ? el('p', { data: { kept: now.id } }, el('b', { text: 'Upgraded to ' + tierName(d.to) + ' — kept superior ' + now.label + ' sleeper roll!' }))
      : el('p', {}, el('b', { text: (before ? before.label : 'No prefix') + ' → ' + now.label }), ' ' + (step > 0 ? 'Better roll' : step < 0 ? 'Weaker roll' : 'Even roll')),
    d.downgradedUpRoll ? el('p', { class: 'lost', text: 'Sleeper lost: ' + tierName(before.band) + ' prefix down to ' + tierName(now.band) + '.' }) : null,
    now.upRolled && !d.keptUpRoll ? sleeper(now) : null,
    el('p', { class: 'buffs' }, chips(now)), el('p', { class: 'note', text: 'Paid ' + priceText(d.cost) + '. +' + d.prestigeGained + ' Prestige.' }));
}
let shop = null; // The item on the bench: { id, ignore, open, done }.
function visitShop(act, work) {
  let done;
  try { done = work(lab.state, shop.id); } catch (error) { toast(error.message); return; }
  commit(done.state);
  shop.done = { ...done, act: act.startsWith('reforge') ? 'reforge' : act };
  if (batchOpen) buildBatch();
  renderAll(); drawShop(act);
}
const CLOSED = 'Excluded from Machine Shop';
const closedPanel = (id, title, act) => el('section', { class: 'shop', data: { shop: id } }, el('h3', { text: title }), el('button', { data: { act }, disabled: true, text: CLOSED }));
function reforgePanel(item, entry) {
  if (!droppable(entry, item.kind)) return closedPanel('reforge', 'Reforge Prefix', 'reforge-cash');
  const cost = M.reforgeCost(entry, item.rarity, R.RARITIES[item.rarity].salvageCredits), lucky = item.modifier.upRolled;
  const button = (act, currency) => {
    const price = { [currency]: cost[currency] }, run = () => visitShop(act, (s, id) => R.reforgeItem(catalog, s, id, { currency }));
    const b = payButton(act, 'Reforge', price, lucky ? null : run);
    if (lucky && !b.disabled) twoTap(b, 'Confirm Reforge (' + priceText(price) + ')', run, { hold: 400, wait: 8000 });
    return b;
  };
  return el('section', { class: 'shop', data: { shop: 'reforge' } }, el('h3', { text: 'Reforge Prefix' }), el('p', { class: 'note', text: 'Rolls another prefix. Rarity, finish and any serial stay. +0 Prestige.' }), shopResult('reforge'),
    lucky ? el('p', { class: 'warn', text: 'Lucky Sleeper Roll! Reforging rolls at ' + tierName(item.rarity) + ' odds and may downgrade this ' + tierName(item.modifier.band) + ' prefix.' }) : null,
    el('div', { class: 'two' }, button('reforge-cash', 'cash'), button('reforge-cc', 'credits')), el('p', { class: 'note', data: { count: item.reforgeCount }, text: 'Reforge count: ' + num(item.reforgeCount) }),
    poolList('pool', 'What it can roll', entry, item.kind, item.rarity, item.modifier.id));
}
function gradePanel(item, entry) {
  if (!droppable(entry, item.kind)) return closedPanel('grade', 'Blueprint Grade-Up', 'grade-up');
  // Same order as the core: a serial locks the item first, then the top grade does.
  const info = item.edition ? null : M.gradeUpInfo(item.rarity), stop = item.edition ? 'Edition Locked — Serial Preserved' : 'Max Grade — Capped at Legendary';
  // The core keeps a sleeper prefix through a grade-up, because its band is always at least the next rarity.
  const kept = item.modifier.upRolled;
  return el('section', { class: 'shop', data: { shop: 'grade' } }, el('h3', { text: 'Blueprint Grade-Up' }), shopResult('grade-up'),
    info ? [el('p', {}, tag(item.rarity), ' ' + tierName(item.rarity) + ' → ', tag(info.to), ' ' + tierName(info.to)),
      el('p', { class: 'note', text: (kept ? 'Keeps your ' + item.modifier.label + ' sleeper prefix.' : 'Rolls a fresh ' + tierName(info.to) + ' prefix.') + ' The finish stays. +0 Prestige.' }),
      payButton('grade-up', 'Grade Up', { cash: info.cash, credits: info.credits }, () => visitShop('grade-up', (s, id) => R.gradeUpItem(catalog, s, id))), kept ? null : poolList('next', 'What ' + tierName(info.to) + ' can roll', entry, item.kind, info.to)]
      : el('button', { data: { act: 'grade-up' }, disabled: true, text: stop }));
}
function openOwned(instanceId) {
  if (!ownedNow(instanceId)) return;
  shop = { id: instanceId, ignore: false, open: { pool: false, next: false }, done: null };
  drawShop();
}
/** Redraws the sheet. After a shop action the same control keeps its place and focus, so it can be used again. */
function drawShop(act) {
  const item = ownedNow(shop.id), entry = byId[item.kind].get(item.itemId), inner = $('sheetIn'), find = () => inner.querySelector('[data-act="' + act + '"]');
  const top = act && find().getBoundingClientRect().top, scroll = inner.scrollTop;
  const copies = lab.state.owned.filter(i => keyOf(i) === keyOf(item)).length;
  const { hero, body } = sheetParts(item, [badge(copies > 1 ? copies + ' copies held' : 'Only copy', 'dupe'), badge(item.source === 'craft' ? 'Crafted' : R.MACHINES[item.source].name, 'dupe')], false,
    el('div', { class: 'row till' }, el('h2', { text: 'Machine Shop' }), el('p', { text: 'You have ' + money(lab.state.cash) + ' and ' + num(lab.state.credits) + ' CC' })),
    droppable(entry, item.kind) ? null : el('p', { class: 'note mt', text: 'Body panels now sell in the cash shop only. You can keep or salvage this one.' }), reforgePanel(item, entry), gradePanel(item, entry), item.modifier ? specClass(entry, item.modifier) : null);
  openSheet(item.rarity, false, hero, body, el('div', { class: 'acts' }, el('button', { class: 'primary', data: { act: 'keep' }, text: 'Keep', onclick: closeSheet }), salvageButton(item, closeSheet)));
  if (!act) return;
  inner.scrollTop = scroll;
  inner.scrollTop += find().getBoundingClientRect().top - top;
  if (!find().disabled) find().focus({ preventScroll: true });
}

// ---------- direct craft ----------
/** Asks the core which tier and finish pairs it would accept, by trying each on a copy with enough credits.
    The answer never changes, so each item is asked about once. */
const choiceCache = new Map();
function craftChoices(itemId, kind) {
  if (choiceCache.has(itemId)) return choiceCache.get(itemId);
  const rich = { ...R.initialState(0), credits: 1e9 }, choices = [];
  for (const rarity of R.RARITY_ORDER) for (const finish of Object.values(R.FINISHES)) {
    if (!finish.rarities.includes(rarity)) continue;
    let ok = true;
    try { R.craftItem(catalog, rich, { itemId, kind, rarity, finishId: finish.id }); }
    catch (error) { if (error.code !== 'INVALID_FINISH') continue; ok = false; }
    choices.push({ rarity, finish, ok });
  }
  choiceCache.set(itemId, choices);
  return choices;
}
function openCraft(itemId, kind, pick) {
  const entry = byId[kind].get(itemId), choices = craftChoices(itemId, kind);
  const chosen = pick || choices.find(c => c.ok), cost = R.RARITIES[chosen.rarity].craftCost, short = cost - lab.state.credits;
  if (!pick) shop = { open: { craft: false } };
  const { hero, body } = sheetParts({ itemId, kind, rarity: chosen.rarity, finishId: chosen.finish.id, edition: null }, [badge(lab.state.discoveredIds.includes(itemId + '::' + chosen.finish.id) ? 'Already discovered' : 'New Discovery +' + num(R.RARITIES[chosen.rarity].prestige) + ' prestige', 'new')], false,
    poolList('craft', 'What it can roll', entry, kind, chosen.rarity));
  const grid = el('div', { class: 'choices', role: 'group', 'aria-label': 'Finish' }, choices.map(c => {
    const on = c.rarity === chosen.rarity && c.finish.id === chosen.finish.id;
    return el('button', { disabled: !c.ok, 'aria-pressed': c.ok ? String(on) : null, data: { finish: c.finish.id, tier: c.rarity }, onclick: () => openCraft(itemId, kind, c) }, swatch(c.finish.id),
      el('span', {}, c.finish.label, el('small', { text: R.RARITIES[c.rarity].tag + ' ' + (c.ok ? num(R.RARITIES[c.rarity].craftCost) + ' CC' : 'Not craftable. Numbered drops only.') })));
  }));
  body.prepend(el('h3', { text: 'Finish' }), grid);
  openSheet(chosen.rarity, false, hero, body, el('div', { class: 'acts' },
    el('button', { class: 'primary', data: { act: 'craft' }, disabled: short > 0, text: short > 0 ? 'Need ' + num(short) + ' more CC' : 'Craft for ' + num(cost) + ' CC', onclick: () => {
      let made;
      try { made = R.craftItem(catalog, lab.state, { itemId, kind, rarity: chosen.rarity, finishId: chosen.finish.id }); }
      catch (error) { toast(error.message); return; }
      commit(made.state); closeSheet(); toast('Crafted ' + nameOf(entry, kind) + ': ' + prefixText(made.item.modifier)); renderAll();
    } }), el('button', { text: 'Cancel', onclick: closeSheet })));
}

// ---------- inventory tab ----------
let mode = 'owned', limit = PAGE, only = '';
const matches = (entry, kind, words) => { const text = [nameOf(entry, kind), typeOf(entry, kind), entry.layout, categoryName[categoryOf(entry, kind)], kind === 'engines' ? 'engine' : ''].join(' ').toLowerCase(); return words.every(w => text.includes(w)); };
function itemRow(open, act, more = '') { return el('div', { class: 'item ' + more }, open, act); }
function renderInventory() {
  const owned = mode === 'owned', words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean), tier = $('rarity').value;
  markPills('invCategory', only);
  pressed($('modeOwned'), owned); pressed($('modeCraft'), !owned);
  $('ownedTools').hidden = !owned; $('craftTools').hidden = owned;
  const dupes = R.salvageDuplicates(lab.state);
  $('dupesBtn').disabled = !dupes.salvaged.length;
  $('dupesBtn').textContent = dupes.salvaged.length ? 'Salvage Duplicates: ' + num(dupes.salvaged.length) + ' for +' + num(dupes.creditsAwarded) + ' CC' : 'No Duplicates To Salvage';
  const held = new Map();
  if (owned) for (const i of lab.state.owned) if (!tier || i.rarity === tier) held.set(i.itemId, (held.get(i.itemId) || []).concat(i));
  let total = 0, room = limit;
  const out = [];
  for (const group of SHOP) {
    if (only && group.id !== only) continue;
    const rows = [];
    for (const entry of group.items) {
      if (!owned && !droppable(entry, group.kind) || !matches(entry, group.kind, words)) continue;
      if (owned) {
        const copies = (held.get(entry.id) || []).sort((a, b) => rank(a.rarity) - rank(b.rarity) || (a.finishId < b.finishId ? -1 : a.finishId > b.finishId ? 1 : 0));
        for (const i of copies) { total++; if (room-- > 0) rows.push(ownedRow(i)); }
      } else if (!tier || entry.rarity === tier || craftChoices(entry.id, group.kind).some(c => c.ok && c.rarity === tier)) { total++; if (room-- > 0) rows.push(craftRow(entry, group.kind)); }
    }
    if (rows.length) out.push(el('h3', { class: 'group', text: group.label }), el('div', { class: 'items' }, rows));
  }
  $('list').replaceChildren(...out);
  $('listNote').textContent = total ? num(total) + (owned ? ' owned' : ' craftable') : owned && !lab.state.owned.length ? 'Nothing owned yet. Spin a crate or craft an item.' : 'Nothing matches these filters.';
  $('moreBtn').hidden = total <= limit;
}
function ownedRow(i) {
  const open = el('button', { class: 'open', r: i.rarity, data: { instance: i.instanceId }, onclick: () => openOwned(i.instanceId) }, icon(i.itemId, i.kind, i.finishId),
    face(i), i.edition ? el('b', { class: 'new', text: serialText(i.edition) }) : null);
  const shopButton = el('button', { class: 'act', 'aria-label': 'Machine Shop for ' + i.name, text: 'Machine Shop', onclick: () => openOwned(i.instanceId) });
  // Numbered copies are salvaged from the sheet, which asks twice.
  const act = el('div', { class: 'side' }, shopButton, i.edition ? null : el('button', { class: 'act', 'aria-label': 'Salvage ' + i.name + ' for ' + R.RARITIES[i.rarity].salvageCredits + ' CC', data: { act: 'salvage' }, text: 'Salvage +' + num(R.RARITIES[i.rarity].salvageCredits), onclick: () => salvageOne(i.instanceId) }));
  return itemRow(open, act, 'own');
}
function craftRow(entry, kind) {
  const first = Object.values(R.FINISHES).find(f => f.rarities.includes(entry.rarity)), go = () => openCraft(entry.id, kind);
  return itemRow(el('button', { class: 'open', r: entry.rarity, data: { craft: entry.id }, onclick: go }, icon(entry.id, kind, first.id),
    el('span', { class: 'txt' }, el('span', { class: 'nm', text: nameOf(entry, kind) }), el('span', { class: 'meta' }, tag(entry.rarity), el('span', { text: 'T' + entry.tier + ' ' + typeOf(entry, kind) })))),
  el('button', { class: 'act', 'aria-label': 'Craft ' + nameOf(entry, kind), text: num(R.RARITIES[entry.rarity].craftCost) + ' CC', onclick: go }));
}

// ---------- drop tab panels ----------
/** A chance as a whole percent. ~ marks a rounded one, so 0% and 100% are always exact. The Odds tab has two decimals. */
const roughly = x => x < 1e-9 ? '0%' : x > 1 - 1e-9 ? '100%' : '~' + Math.min(99, Math.max(1, Math.round(x * 100))) + '%';
function renderDrop() {
  const m = machine(), p = lab.prefs, odds = oddsNow();
  for (const b of $('machines').children) {
    pressed(b, b.dataset.id === p.machineId);
    b.querySelector('.motors').textContent = roughly(oddsFor(b.dataset.id).motorChance.total) + ' Motors';
  }
  $('machineNote').textContent = m.description;
  markPills('category', p.category);
  pressed($('viewPcr'), p.view === 'pcr'); pressed($('viewSlot'), p.view === 'slot');
  toggle('fastBtn', p.fast); toggle('pityBtn', p.pity); toggle('autoBtn', p.auto);
  $('tokenBtn').hidden = !lab.state.respinTokens;
  $('tokenBtn').textContent = 'Use Respin Token (' + lab.state.respinTokens + ')';
  $('meters').replaceChildren(...Object.entries(R.PITY_RULES).map(([r, rule]) => meter(r, rule, m, odds)));
  $('pityNote').textContent = p.pity ? 'All three crates share these counters.' : 'Pity is off. Spins use fixed odds and the counters hold.';
  const recent = lab.state.history.slice(-RECENT).reverse();
  $('recentNone').hidden = !!recent.length;
  $('recent').replaceChildren(...recent.map(h => {
    const kind = kindOf(h.itemId), name = nameOf(byId[kind].get(h.itemId), kind);
    return el('li', { class: 'edge', r: h.rarity, title: name }, icon(h.itemId, kind, h.finishId), tag(h.rarity), el('span', { class: 'sr', text: name + ', ' + R.FINISHES[h.finishId].label }));
  }));
}
function meter(r, rule, m, odds) {
  const since = lab.state[rule.counter], cap = rule.hardAt + 1, live = lab.prefs.pity, chance = chanceOf(odds.odds, r);
  const always = chanceOf(m.odds, r) > 1 - 1e-9, sure = chance > 1 - 1e-9, soft = odds.softPity.some(s => s.rarity === r);
  const text = !live ? 'On hold' : always ? 'Every spin here' : odds.pityUnavailable.includes(r) ? 'Tier sold out' : sure ? 'NEXT GUARANTEED' : (soft ? 'Soft pity: ' : 'Next: ') + (chance * 100).toFixed(1) + '%';
  const bar = el('div', { class: 'track', role: 'progressbar', 'aria-label': R.RARITIES[r].label + ' or better pity', 'aria-valuemin': '0', 'aria-valuemax': String(cap), 'aria-valuenow': String(Math.min(since, cap)), 'aria-valuetext': since + ' of ' + cap + '. ' + text }, el('i'), el('u'));
  bar.firstElementChild.style.width = Math.min(1, since / rule.hardAt) * 100 + '%';
  bar.lastElementChild.style.left = rule.softFrom / rule.hardAt * 100 + '%';
  return el('div', { class: 'meter ' + (!live ? 'off' : always ? '' : sure ? 'hard' : soft ? 'soft' : ''), r, data: { r, tier: r } }, el('p', {}, R.RARITIES[r].label + '+ ', el('b', { text: since + '/' + cap })), bar, el('p', { class: 'state', text }));
}

// ---------- odds tab ----------
let auditText = null;
function table(node, heads, rows, foot) {
  node.replaceChildren(el('thead', {}, el('tr', {}, heads.map(h => el('th', { scope: 'col', text: h })))), el('tbody', {}, rows),
    ...(foot ? [el('tfoot', {}, el('tr', {}, foot.map((f, i) => el(i ? 'td' : 'th', { text: f }))))] : []));
}
function renderOdds() {
  const m = machine(), odds = oddsNow(), base = percents(odds.baseOdds), live = percents(odds.odds), total = o => pct(sum(Object.values(o)));
  $('oddsMachine').value = m.id;
  table($('oddsTable'), ['Tier', 'Published', 'Effective'], Object.keys(m.odds).map(r => {
    const change = odds.odds[r] - m.odds[r];
    return el('tr', { r, class: odds.odds[r] ? '' : 'zero' }, el('td', {}, tag(r), ' ' + R.RARITIES[r].label), el('td', { text: base[r] }),
      el('td', { class: change > 1e-9 ? 'up' : '', text: live[r] + (change > 1e-9 ? ' ▲' : change < -1e-9 ? ' ▼' : '') }));
  }), ['Total:', total(odds.baseOdds), total(odds.odds)]);
  const lines = ['Effective Odds are for your very next spin on this crate.'];
  if (lab.prefs.category) lines.push('The ' + categoryName[lab.prefs.category] + ' filter is on. It picks the item, not the tier. A tier with none of that category drops from any.');
  if (!lab.prefs.pity) lines.push('Pity is off.');
  else if (odds.pityTriggered) lines.push('Hard pity: the next spin is ' + R.RARITIES[odds.pityTriggered].label + ' or better.');
  for (const s of odds.softPity) lines.push('Soft pity: ' + R.RARITIES[s.rarity].label + ' or better is up ' + s.bonusPct.toFixed(2) + ' points to ' + pct(s.to) + '.');
  for (const x of odds.exhausted) lines.push(R.RARITIES[x.rarity].label + ' is sold out. Its ' + x.redistributedPct.toFixed(2) + '% went to the open tiers in proportion.');
  for (const r of odds.pityUnavailable) lines.push(R.RARITIES[r].label + '+ pity cannot pay while that tier is sold out.');
  lines.push('3-match jackpot chance: ' + pct(odds.jackpotChance) + '. Jackpots pay Craft Credits or a respin token, never stats.');
  $('oddsLines').replaceChildren(...lines.map(text => el('p', { text })));
  const { total: motors, byRarity } = odds.motorChance, perSpin = percents(Object.fromEntries(Object.keys(m.odds).map(r => [r, odds.odds[r] * byRarity[r]])));
  table($('motorTable'), ['Tier', 'Share Of Tier', 'Per Spin'], Object.keys(m.odds).map(r => el('tr', { r, class: byRarity[r] ? '' : 'zero' }, el('td', {}, tag(r), ' ' + tierName(r)), el('td', { text: pct(byRarity[r]) }), el('td', { text: perSpin[r] }))), ['Total:', '', pct(motors)]);
  $('motorNote').textContent = 'Crate weight: ' + share(R.MOTOR_WEIGHT[m.id]) + ' of drops that are not numbered editions. Editions pay their own item, so the live chance can sit slightly above or below it. The tier is always rolled first.';
  $('pityRules').replaceChildren(...Object.entries(R.PITY_RULES).map(([r, rule]) => el('li', { r }, tag(r), ' ' + R.RARITIES[r].label + ' or better: after ' + rule.softFrom + ' misses the chance rises by ' + +(rule.softStep * 100).toFixed(1) + ' points per miss. Spin ' + (rule.hardAt + 1) + ' is guaranteed.')),
    el('li', { text: 'A drop at a tier or better resets that counter. All three crates share the counters, and Crate Motors count the same as parts.' }),
    el('li', { text: 'The tape and reels show a result that is already decided. Skipping never changes it.' }));
  $('editions').replaceChildren(...lab.state.editions.map(e => {
    const left = e.cap - e.issued;
    return el('div', { class: 'ed edge', r: e.rarity, data: { r: e.rarity, edition: e.id } }, icon(e.itemId, e.kind, e.finishId), el('div', {}, el('b', { text: e.name }), el('span', { class: 'note' }, tag(e.rarity), ' ' + nameOf(byId[e.kind].get(e.itemId), e.kind) + (e.kind === 'engines' ? ' · Crate Motor' : '')),
      el('p', { text: e.issued + ' / ' + e.cap + (left ? ' minted' : ' SOLD OUT') })));
  }));
  toggle('editionOnlyBtn', lab.prefs.editionOnly);
  $('sellBtn').disabled = !!lab.before; $('restockBtn').disabled = !lab.before;
  $('stockNote').textContent = lab.before ? 'Simulated sell-out. Reset brings back the real minted counts, so no serial repeats.' : 'Simulate Sell-Out also turns on Numbered copies only, so you can watch the odds move.';
  $('audit').replaceChildren(...(auditText || []));
}
function runAudit() {
  const id = lab.prefs.machineId, a = R.runOddsAudit(catalog, id, AUDIT_SPINS, lab.state.seed, { ...options(), editions: lab.state.editions });
  const t = el('table', { id: 'auditTable' }), hit = percents(a.empirical), want = percents(a.expected), base = percents(a.published);
  table(t, ['Tier', 'Empirical', 'Expected', 'Published'], Object.keys(a.published).map(r => el('tr', { r }, el('td', {}, tag(r)), el('td', { text: hit[r] }), el('td', { text: want[r] }), el('td', { text: base[r] }))),
    ['Total', a.totalEmpiricalPct.toFixed(2) + '%', pct(sum(Object.values(a.expected))), pct(sum(Object.values(a.published)))]);
  const tiles = el('dl', { class: 'stats', id: 'auditTiles' }, pairs([['Rarity max error, points', a.maxExpectedErrorPct.toFixed(2)], ['Crate Motors, empirical', pct(a.motorRate)], ['Crate Motors, expected', pct(a.expectedMotorRate)]]));
  const lines = [R.MACHINES[id].name + ', ' + num(a.spins) + ' spins, seed ' + a.seed + ', pity ' + (a.pity ? 'on' : 'off') + '.',
    'Max error against Expected: ' + a.maxExpectedErrorPct.toFixed(2) + ' points.', 'Max error against Published: ' + a.maxErrorPct.toFixed(2) + ' points.',
    'Crate Motors: ' + num(sum(Object.values(a.motorCounts))) + ' of ' + num(a.spins) + ', ' + a.motorErrorPct.toFixed(2) + ' points from Expected. Crate weight ' + share(a.motorWeight) + '.' + (lab.prefs.category ? ' The ' + categoryName[lab.prefs.category] + ' filter is on, which changes this.' : ''),
    a.pity ? 'Expected includes pity, so it is the fair comparison. Pity lifts results above the published table.' : 'With no pity, Expected follows the published table unless a tier sells out.'];
  if (a.pity) lines.push('Hard pity hits: Rare ' + num(a.pityTriggers.rare) + ', Epic ' + num(a.pityTriggers.epic) + ', Legendary ' + num(a.pityTriggers.legendary) + '.');
  auditText = [tiles, t, el('div', { class: 'lines' }, lines.map(text => el('p', { text })))];
  $('audit').replaceChildren(...auditText);
}

// ---------- collection tab ----------
/** Every item and finish pair that can exist at each tier, straight from the finish table and the core's craft rules.
    Built when the tab first opens, since it asks about the whole catalog. */
let possibleSets = null;
function possible() {
  if (possibleSets) return possibleSets;
  const out = Object.fromEntries(R.RARITY_ORDER.map(r => [r, new Set()]));
  for (const kind of ['parts', 'engines']) for (const entry of DATA[kind]) if (droppable(entry, kind)) for (const c of craftChoices(entry.id, kind)) if (c.ok) out[c.rarity].add(entry.id + '::' + c.finish.id);
  for (const e of R.defaultEditions()) out[e.rarity].add(e.itemId + '::' + e.finishId);
  return possibleSets = out;
}
function renderCollection() {
  const sets = possible();
  const s = R.prestigeSummary(lab.state);
  $('stats').replaceChildren(...[['Lifetime prestige', s.lifetimePrestige], ['Unique discoveries', s.lifetimeDiscoveries], ['Currently owned, unique', s.ownedUniqueCount], ['Copies held', s.ownedCount], ['Duplicates salvaged', s.duplicatesSalvaged], ['Jackpots', s.jackpots]]
    .map(([k, v]) => { const n = pairs([[k, num(v)]])[0]; n.dataset.stat = k; return n; }));
  const all = new Set(Object.values(sets).flatMap(set => [...set])), open = kind => DATA[kind].filter(e => droppable(e, kind)).length;
  $('bodyNote').textContent = 'Found ' + num(lab.state.discoveredIds.filter(k => all.has(k)).length) + ' of ' + num(all.size) + ' pairs, across ' + open('parts') + ' parts and ' + open('engines') + ' Crate Motors. Body panels sell in the cash shop and do not count.';
  $('bars').replaceChildren(...R.RARITY_ORDER.map(r => {
    const found = lab.state.discoveredIds.filter(k => sets[r].has(k)).length, total = sets[r].size;
    const bar = el('div', { class: 'track', role: 'progressbar', 'aria-label': R.RARITIES[r].label + ' completion', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(found) }, el('i'));
    bar.firstElementChild.style.width = found / total * 100 + '%';
    return el('div', { r }, el('p', {}, el('span', {}, tag(r), ' ' + R.RARITIES[r].label), el('span', { text: found + ' / ' + total + ', ' + num(s.byRarity[r].prestige) + ' prestige' })), bar);
  }));
  $('seed').value = String(lab.state.seed);
  $('seedNote').textContent = 'Spin ' + num(lab.state.totalSpins) + ' so far. Apply Seed restarts the number sequence and keeps your drops, pity and stock. Reset Lab clears everything and keeps the seed. The same seed, crates and settings from a reset give the same drops.';
  $('saveNote').textContent = saveState === 'blocked' ? 'This browser blocks storage. The lab works, but closing the page loses it.' : saveState || 'Saved in this browser.';
}

// ---------- everything ----------
const TABS = [['tabDrop', 'drop', renderDrop], ['tabInv', 'inv', renderInventory], ['tabOdds', 'odds', renderOdds], ['tabColl', 'coll', renderCollection]];
function renderAll() {
  $('cash').textContent = money(lab.state.cash);
  $('credits').textContent = num(lab.state.credits);
  $('tokens').textContent = num(lab.state.respinTokens);
  $('tokenWord').textContent = lab.state.respinTokens === 1 ? 'respin' : 'respins';
  TABS.find(([, panel]) => !$(panel).hidden)[2]();
}
function showTab(id) {
  if (running) running.finish();
  for (const [tab, panel] of TABS) {
    const on = tab === id;
    $(panel).hidden = !on; $(tab).setAttribute('aria-selected', String(on)); $(tab).tabIndex = on ? 0 : -1;
  }
  renderAll();
  if (id === 'tabDrop') restStage();
  scrollTo(0, 0);
}
/** Changing the crate, or resetting, returns the stage to idle. */
function idleStage() { shown = null; batchOpen = false; buildTape(null); buildReels(null); restStage(); restNote(); }
function setPref(key, value) { lab.prefs[key] = value; auditText = null; save(); renderAll(); }
function setMachine(id) { setPref('machineId', id); idleStage(); }

function exportLab() {
  const text = JSON.stringify({ lab: 'CINDER 09 Drop Lab', v: SAVE_VERSION, exportedAt: new Date().toISOString(), summary: R.prestigeSummary(lab.state), state: lab.state, prefs: lab.prefs, before: lab.before }, null, 1);
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = el('a', { href: url, download: 'cinder-drop-lab-seed-' + lab.state.seed + '.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Export ready');
  } catch { toast('This browser blocked the download.'); }
}

function start() {
  load();
  $('machines').replaceChildren(...Object.values(R.MACHINES).map(m => {
    return el('button', { data: { id: m.id }, onclick: () => setMachine(m.id) }, m.name, el('small', { text: tierName(Object.keys(m.odds)[0]) + '+' }), el('small', { class: 'motors' }));
  }));
  $('oddsMachine').append(...Object.values(R.MACHINES).map(m => el('option', { value: m.id, text: m.name })));
  categoryPills('category', id => setPref('category', id)); categoryPills('invCategory', id => { only = id; limit = PAGE; renderInventory(); });
  // One row per item rarity, one column per prefix band. Published once, since it never changes.
  table($('uprollTable'), ['Item', ...M.BANDS.map(b => R.RARITIES[b].tag)], Object.entries(M.UPROLL_ODDS).map(([r, odds]) => el('tr', { r }, el('td', {}, tag(r)),
    M.BANDS.map(b => el('td', { class: has(odds, b) ? rank(b) > rank(M.effectiveBand(r)) ? 'up' : '' : 'none', text: has(odds, b) ? share(odds[b]) : '—' })))));
  $('rarity').append(el('option', { value: '', text: 'All tiers' }), ...R.RARITY_ORDER.map(r => el('option', { value: r, text: R.RARITIES[r].tag + ' ' + R.RARITIES[r].label })));
  $('craftRates').textContent = 'Craft cost and salvage in CC: ' + R.RARITY_ORDER.map(r => R.RARITIES[r].tag + ' ' + num(R.RARITIES[r].craftCost) + ' / ' + num(R.RARITIES[r].salvageCredits)).join(', ') + '.';

  TABS.forEach(([tab], i) => {
    $(tab).addEventListener('click', () => showTab(tab));
    $(tab).addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = TABS[(i + step + TABS.length) % TABS.length][0];
      showTab(next); $(next).focus();
    });
  });
  const on = (id, fn, event = 'click') => $(id).addEventListener(event, fn);
  on('spin1', () => spinNow(1)); on('spin5', () => spinNow(5)); on('tokenBtn', () => spinNow(1, true));
  on('skipBtn', () => { if (running) running.finish(); });
  for (const [id, view] of [['viewPcr', 'pcr'], ['viewSlot', 'slot']]) on(id, () => { batchOpen = false; setPref('view', view); restStage(); restNote(); });
  on('fastBtn', () => setPref('fast', !lab.prefs.fast)); on('pityBtn', () => setPref('pity', !lab.prefs.pity)); on('autoBtn', () => setPref('auto', !lab.prefs.auto));
  on('soundBtn', () => setSound(!soundOn));
  on('modeOwned', () => { mode = 'owned'; limit = PAGE; renderInventory(); }); on('modeCraft', () => { mode = 'craft'; limit = PAGE; renderInventory(); });
  on('search', () => { limit = PAGE; renderInventory(); }, 'input'); on('rarity', () => { limit = PAGE; renderInventory(); }, 'change');
  on('moreBtn', () => { limit += PAGE; renderInventory(); });
  on('dupesBtn', () => { const { state, creditsAwarded, salvaged } = R.salvageDuplicates(lab.state); commit(state); toast(count(salvaged.length, 'duplicate') + ' salvaged for +' + num(creditsAwarded) + ' CC'); if (batchOpen) buildBatch(); renderAll(); });
  on('grantBtn', () => { commit({ ...lab.state, credits: lab.state.credits + TEST_CREDITS }); renderAll(); });
  on('cashBtn', () => { commit({ ...lab.state, cash: lab.state.cash + TEST_CASH }); renderAll(); });
  on('oddsMachine', e => setMachine(e.target.value), 'change');
  on('editionOnlyBtn', () => setPref('editionOnly', !lab.prefs.editionOnly));
  on('sellBtn', () => {
    lab.before = { issued: Object.fromEntries(lab.state.editions.map(e => [e.id, e.issued])), editionOnly: lab.prefs.editionOnly };
    lab.state = { ...lab.state, editions: lab.state.editions.map(e => ({ ...e, issued: e.cap })) };
    setPref('editionOnly', true);
  });
  on('restockBtn', () => {
    const { issued, editionOnly } = lab.before;
    lab.before = null;
    lab.state = { ...lab.state, editions: lab.state.editions.map(e => ({ ...e, issued: issued[e.id] })) };
    setPref('editionOnly', editionOnly);
  });
  on('auditBtn', () => { $('auditBtn').disabled = true; $('audit').textContent = 'Running…'; setTimeout(() => { try { runAudit(); } catch (error) { $('audit').textContent = error.message; } $('auditBtn').disabled = false; }, 30); });
  on('seedBtn', () => {
    const text = $('seed').value.trim(), seed = Number(text), ok = /^\d+$/.test(text) && seed <= MAX_SEED;
    $('seed').setAttribute('aria-invalid', String(!ok));
    if (!ok) { toast('Use a whole number from 0 to ' + num(MAX_SEED) + '.'); return; }
    commit({ ...lab.state, seed, rngState: R.initialState(seed).rngState }); auditText = null; renderAll(); toast('Seed ' + seed + ' applied');
  });
  on('exportBtn', exportLab);
  twoTap($('resetBtn'), 'Tap again to erase', () => { lab = freshLab(lab.state.seed); saveState = saveState === 'blocked' ? 'blocked' : ''; auditText = null; save(); idleStage(); renderAll(); toast('Lab reset'); });
  $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
  // Focus goes back to the control that makes sense, since a salvage may have removed the row that opened the sheet.
  $('sheet').addEventListener('close', () => {
    if (!$('drop').hidden && !running) (batchOpen ? $('batch').firstElementChild : $('spin1')).focus({ preventScroll: true });
    const row = !$('inv').hidden && shop && shop.id && $('list').querySelector('[data-instance="' + shop.id + '"]');
    if (row) row.focus({ preventScroll: true });
  });
  addEventListener('resize', () => { if (!running && !$('drop').hidden) restStage(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) running.finish(); });

  idleStage(); renderAll();
}
start();
})();
