// Cinder Sim Lab UI. Uses the Sim factory from engine.js and data.json.
let SIM, D, S;               // engine, data, state
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const money = n => "$" + Math.round(n).toLocaleString("en-US");
const sgn = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(Math.round(n));
const pretty = s => s.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

const CATS = [
  ["turbo", "Turbo"], ["supercharger", "Supercharger"], ["intake", "Intake"], ["exhaust", "Exhaust"], ["fuel", "Fuel"],
  ["ignition", "Ignition"], ["ecu", "ECU"], ["internals", "Engine internals"], ["rotary", "Rotary"], ["cooling", "Cooling"],
  ["intercooler", "Intercooler"], ["methanol", "Methanol"], ["nitrous", "Nitrous"], ["drivetrain", "Drivetrain"],
  ["suspension", "Suspension"], ["tires", "Tires"], ["wheels", "Wheels"], ["weight_reduction", "Weight reduction"]
];
const BN = { airflow: "Airflow", fuel: "Fuel", tune: "ECU control", heat: "Cooling", internals: "Engine strength", drivetrain: "Drivetrain" };
const BN_HELP = {
  airflow: "How freely air gets in and out: intake, exhaust and the turbo or blower's own limit.",
  fuel: "Injectors, pump and fuel type against the power being asked for.",
  tune: "Whether the ECU can control this much power.",
  heat: "Radiator, oil cooler and fans against the heat the engine makes.",
  internals: "Crank, rods, pistons and block against peak power.",
  drivetrain: "Clutch, gearbox, diff and axles against peak torque."
};
const CHAIN = ["14-71 Style Drag Blower", "1000cc Injector Set", "Dual In-Line Race Pumps", "Full Standalone ECU", "Sheet-Metal Drag Plenum", "Equal-Length 4-1 Race Header", "Titanium Race Exhaust", "Dual Radiator Kit", "Heat-Exchanger Drag Block", "Billet H-Beam Rods", "Billet Drag Pistons", "Ductile-Iron Sleeved Block", "Billet Steel Crank", "Stage 4 Triple-Disc", "Drag Gear Set (wide first)", "Billet 9in Drag Rear End", "Billet Axle Set"];
const SUP_CAM = ["14-71 Style Drag Blower", "1000cc Injector Set", "Dual In-Line Race Pumps", "Full Standalone ECU", "Billet H-Beam Rods", "Forged Low-Comp Pistons (-1.0)", "Billet Drag Pistons", "Ductile-Iron Sleeved Block", "Stage 4 Triple-Disc", "Billet 9in Drag Rear End", "Billet Axle Set", "Drag Radial Pro 315", "Drag Gear Set (wide first)", "Triple-Pass Race Radiator", "Oil Cooler 25-Row Thermostatic", "E85 Flex-Fuel Kit"];
const SUP_MIATA = ["KT-28 Twin-Scroll", "440cc Injector Set", "Dual In-Tank Pumps", "Full Standalone ECU", "Front-Mount 2.5in Core", "Forged H-Beam Rods", "Forged Low-Comp Pistons (-1.0)", "Stage 2 Ceramic Clutch", "WG-38 External Wastegate", "Tubular Equal-Length Manifold", "3in Downpipe (Catless)", "Aluminum Radiator 3-Row", "Drag Radial 205", "Chromoly Axle Set"];
const SUP_AE = ["Forged H-Beam Rods", "Stage 3 Twin-Disc", "Dual In-Tank Pumps", "Plug-In Standalone ECU", "Front-Mount 3in Core", "Aluminum Radiator 4-Row", "Helical LSD", "Drag Radial 255", "Chromoly Axle Set"];
const SCEN = [
  { t: "Camaro SS + biggest blower, nothing else", car: "chevrolet_camaro_ss", parts: ["14-71 Style Drag Blower"], note: "Should make LESS power than stock. Fuel, ECU, heat and airflow all choke it." },
  { t: "Camaro SS + blower + full support", car: "chevrolet_camaro_ss", parts: SUP_CAM, note: "Same blower, now the rest of the car can use it. Big jump." },
  { t: "Miata + huge turbo, nothing else", car: "mazda_mx_5_miata_na", parts: ["KT-50 Forged-Wheel"], note: "Oversized turbo on a stock 1.6L: small gain, laggy." },
  { t: "Miata + right-size turbo, supported", car: "mazda_mx_5_miata_na", parts: SUP_MIATA, note: "Sized to the engine with fuel, ECU, cooling and internals behind it." },
  { t: "Supra A80 + drag turbo, nothing else", car: "toyota_supra_turbo_a80", parts: ["KT-76 Drag Pro"], note: "A big turbo on a car already near its limits adds little." },
  { t: "AE86 + 3.0L twin-turbo swap only", car: "toyota_sprinter", engine: "Kaze I6 3.0L TT", parts: [], note: "Engine swap alone: the engine's own power arrives, drivetrain is the weak link." },
  { t: "AE86 swap + support", car: "toyota_sprinter", engine: "Kaze I6 3.0L TT", parts: SUP_AE, note: "Swap plus clutch, diff, axles, ECU and cooling." }
];

const defTune = () => ({ boost_psi: null, timing_offset_deg: 0, octane: 93, protect: true, nitrous_on: false, shift_rpm: null, launch_rpm: null });
const carByPrefix = p => D.cars.find(c => c.id.startsWith(p)).id;
const partByName = n => SIM.PBN[n];
const engByName = n => D.engines.find(e => e.game_name === n).id;
const partIds = () => Object.values(S.sel);

function selFromNames(names) { const o = {}; names.forEach(n => { const p = partByName(n); if (p) o[p.subcategory] = p.id; }); return o; }

function start(saved) {
  const first = saved && saved.car && SIM.CARS[saved.car];
  S = first ? { car: saved.car, engine: saved.engine || null, sel: saved.sel || {}, tune: Object.assign(defTune(), saved.tune || {}), tab: saved.tab || "garage", base: saved.base || null, open: (saved.open || []).map(k => ({ turbo: "induction", supercharger: "induction", intake: "induction", internals: "engine", ecu: "electronics", tires: "wheels_tires" }[k] || k)), q: "", origin: "All", sweep: null, chain: null }
    : { car: carByPrefix("chevrolet_camaro_ss"), engine: null, sel: selFromNames(["14-71 Style Drag Blower"]), tune: defTune(), tab: "garage", base: null, open: ["induction"], q: "", origin: "All", sweep: null, chain: null };
  shell(); render();
}

function save() { try { window.claude?.hot?.snapshot(() => ({ car: S.car, engine: S.engine, sel: S.sel, tune: S.tune, tab: S.tab, base: S.base, open: S.open })); } catch (e) {} }
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 1600); }

function shell() {
  $("#app").innerHTML = `
  <div class="dock">
    <div class="read" id="read"></div><div class="cap" id="cap"></div>
    <div class="tabs" role="tablist" id="tabs">
      ${[["garage", "Garage"], ["parts", "Parts"], ["tune", "Tune"], ["dyno", "Dyno"], ["live", "Live"], ["tests", "Tests"]].map(([k, l]) => `<button role="tab" data-tab="${k}" id="tab-${k}">${l}</button>`).join("")}
    </div>
  </div>
  ${["garage", "parts", "tune", "dyno", "live", "tests"].map(k => `<section class="panel" id="p-${k}" role="tabpanel"></section>`).join("")}`;
  $("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; S.tab = b.dataset.tab; save(); showTab(); });
}

function showTab() {
  document.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === "p-" + S.tab));
  if (S.tab !== "live") liveStop(); else liveStart();
  window.scrollTo({ top: 0 });
}

let R, ST;
function compute() {
  R = SIM.run(S.car, partIds(), S.engine, S.tune);
  ST = SIM.run(S.car, [], null, {});
}

function render() {
  compute();
  renderRead(); renderGarage(); renderParts(); renderTune(); renderDyno(); renderLive(); renderTests(); showTab(); save();
}
function rerenderResults() { compute(); renderRead(); renderGarage(true); renderDyno(); liveSync(); renderTests(true); save(); }

function delta(a, b, unit = "", dec = 0, invert = false) {
  const d = a - b; if (Math.abs(d) < Math.pow(10, -dec) / 2) return `<span class="d">no change</span>`;
  const good = invert ? d < 0 : d > 0;
  return `<span class="d ${good ? "up" : "dn"}">${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(dec)}${unit}</span>`;
}
function renderRead() {
  const base = S.base || ST;
  $("#read").innerHTML = `
   <div><div class="k">Peak HP</div><div class="v">${R.peak_hp}</div>${delta(R.peak_hp, base.peak_hp)}</div>
   <div><div class="k">Peak TQ</div><div class="v">${R.peak_tq}</div>${delta(R.peak_tq, base.peak_tq)}</div>
   <div><div class="k">¼ mile</div><div class="v">${R.et.toFixed(2)}s</div>${delta(R.et, base.et, "s", 2, true)}</div>
   <div><div class="k">Class</div><div class="v">${R.rating}<span class="cls">${R.cls}</span></div><span class="d">${R.zero_60.toFixed(1)}s 0-60</span></div>`;
  $("#cap").textContent = S.base ? "Changes are compared to your pinned build." : "Changes are compared to the stock car.";
}

// ---------- Garage ----------
function swapInfo() {
  if (!S.engine) return null;
  const e = D.engines.find(x => x.id === S.engine), bay = D.bay.find(b => b.car_id === S.car);
  const steps = Math.max(0, D.bay_order.indexOf(e.bay_size) - D.bay_order.indexOf(bay.stock_bay));
  const cost = e.price + e.swap_base_cost + steps * 2800;
  return { e, steps, cost, bay };
}
function renderGarage(light) {
  const c = SIM.CARS[S.car], P = $("#p-garage");
  if (light) { const el = $("#garageSummary"); if (el) el.innerHTML = garageSummary(); return; }
  const origins = ["All", "JDM", "EU", "US"];
  const q = S.q.toLowerCase();
  const list = D.cars.filter(x => (S.origin === "All" || x.origin === S.origin) && (`${x.make} ${x.model} ${x.generation} ${x.year_start}`).toLowerCase().includes(q));
  const engs = ["JDM", "EU", "US"].map(o => `<optgroup label="${o}">${D.engines.filter(e => e.origin === o).sort((a, b) => a.factory_hp - b.factory_hp).map(e => `<option value="${e.id}" ${e.id === S.engine ? "selected" : ""}>${esc(e.game_name)} · ${e.factory_hp}hp ${e.aspiration}</option>`).join("")}</optgroup>`).join("");
  P.innerHTML = `
   <div class="card"><h2>Car</h2>
    <input type="search" id="q" placeholder="Search make or model" value="${esc(S.q)}" aria-label="Search cars">
    <div class="chips">${origins.map(o => `<button class="chip" data-origin="${o}" aria-pressed="${S.origin === o}">${o}</button>`).join("")}</div>
    <div class="list" id="carlist">${list.map(x => `<button class="item" data-car="${x.id}" aria-current="${x.id === S.car}"><b>${esc(x.make)} ${esc(x.model)} <span style="font-weight:400">${esc(x.generation)}</span></b><span>${x.year_start} · ${x.factory_hp}hp</span></button>`).join("") || `<div class="item muted">No match</div>`}</div>
   </div>
   <div class="card" id="garageSummary">${garageSummary()}</div>
   <div class="card"><h2>Engine swap</h2>
    <select id="eng" aria-label="Engine swap"><option value="">Stock engine</option>${engs}</select>
    <div id="swapnote" class="small muted" style="margin-top:8px"></div>
   </div>
   <div class="card"><h2>Reset</h2><div class="row"><button class="btn" id="clr">Remove all parts</button><button class="btn" id="rst">Reset tune</button></div></div>`;
  $("#swapnote").innerHTML = swapNote();
  $("#q").addEventListener("input", e => { S.q = e.target.value; const l = D.cars.filter(x => (S.origin === "All" || x.origin === S.origin) && (`${x.make} ${x.model} ${x.generation} ${x.year_start}`).toLowerCase().includes(S.q.toLowerCase())); $("#carlist").innerHTML = l.map(x => `<button class="item" data-car="${x.id}" aria-current="${x.id === S.car}"><b>${esc(x.make)} ${esc(x.model)} <span style="font-weight:400">${esc(x.generation)}</span></b><span>${x.year_start} · ${x.factory_hp}hp</span></button>`).join("") || `<div class="item muted">No match</div>`; });
  P.onclick = garageClick;
  $("#eng").addEventListener("change", e => { S.engine = e.target.value || null; render(); });
}
function garageSummary() {
  const c = SIM.CARS[S.car];
  return `<h2>${esc(c.make)} ${esc(c.model)}</h2><div class="muted small">${esc(c.generation)} · ${c.year_start}-${c.year_end} · ${esc(c.body)}</div>
   <div class="stats">
    <div class="stat"><div class="k">Engine</div><div class="v" style="font-size:16px">${esc(c.engine_code)}</div></div>
    <div class="stat"><div class="k">Layout</div><div class="v">${esc(c.engine_layout)}</div></div>
    <div class="stat"><div class="k">Size</div><div class="v">${c.displacement_l}L ${c.aspiration === "NA" ? "NA" : "boost"}</div></div>
    <div class="stat"><div class="k">Factory</div><div class="v">${c.factory_hp}hp / ${c.factory_torque_lbft}tq</div></div>
    <div class="stat"><div class="k">Weight</div><div class="v">${c.curb_weight_lb.toLocaleString()} lb</div></div>
    <div class="stat"><div class="k">Drive</div><div class="v">${esc(c.drivetrain)}</div></div>
    <div class="stat"><div class="k">Gearbox</div><div class="v">${esc(c.transmission || "-")}</div></div>
    <div class="stat"><div class="k">Build cost</div><div class="v">${money(totalCost())}</div></div>
   </div>`;
}
function swapNote() {
  const s = swapInfo(); if (!s) return "Stock engine installed. Pick another engine to simulate a swap. The sim takes the new engine's power, redline, weight and strength.";
  return `<b>${esc(s.e.game_name)}</b>: ${s.e.factory_hp}hp, ${s.e.weight_lb} lb, redline ${s.e.redline_rpm.toLocaleString()}, block limit ${s.e.block_limit_hp}hp.<br>Estimated swap cost ${money(s.cost)} (engine ${money(s.e.price)} + install ${money(s.e.swap_base_cost)}${s.steps ? ` + ${s.steps} bay step${s.steps > 1 ? "s" : ""} to fit a ${s.e.bay_size} engine in a ${s.bay.stock_bay} bay` : ""}).`;
}
function totalCost() { const s = swapInfo(); return (s ? s.cost : 0) + R.curve.length * 0 + partIds().reduce((a, id) => a + (SIM.PARTS[id] ? SIM.PARTS[id].price : 0), 0); }
function garageClick(e) {
  const car = e.target.closest("[data-car]"), o = e.target.closest("[data-origin]");
  if (car) { S.car = car.dataset.car; S.engine = null; S.sweep = null; S.chain = null; render(); toast("Car changed. Parts kept where they fit."); }
  else if (o) { S.origin = o.dataset.origin; renderGarage(); }
  else if (e.target.id === "clr") { S.sel = {}; render(); toast("Parts removed"); }
  else if (e.target.id === "rst") { S.tune = defTune(); render(); toast("Tune reset"); }
}

// ---------- Parts ----------
let incompatCache = null;
function incompatSet() {
  const key = S.car + "|" + S.engine + "|" + JSON.stringify(S.sel);
  if (incompatCache && incompatCache.key === key) return incompatCache.set;
  const set = new Set();
  for (const p of D.parts) {
    const others = Object.entries(S.sel).filter(([s]) => s !== p.subcategory).map(([, id]) => id);
    const b = new SIM.Build(S.car, [...others, p.id], S.engine);
    if (b.incompatible.some(x => x[0] === p.name)) set.add(p.id);
  }
  incompatCache = { key, set }; return set;
}
function renderParts() {
  const P = $("#p-parts"), bad = incompatSet(), ign = Object.fromEntries(R.incompatible), unu = Object.fromEntries(R.unused || []);
  const byType = {}; D.parts.forEach(p => (byType[p.subcategory] = byType[p.subcategory] || []).push(p));
  const slot = (t) => {
    const list = (byType[t.id] || []).slice().sort((a, b) => a.price - b.price), cur = S.sel[t.id], p = cur && SIM.PARTS[cur];
    return `<div class="slot"><label for="s-${t.id}">${esc(t.label)}</label>
     <select id="s-${t.id}" data-sub="${t.id}"><option value="">Stock</option>${list.map(x => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${bad.has(x.id) ? "✕ Won't fit · " : ""}${esc(x.name)} · ${x.rating ? esc(x.rating.label) + " · " : ""}${money(x.price)}</option>`).join("")}</select>
     ${p && ign[p.name] ? `<div class="warnbox bad">✕ <b>Not compatible:</b> ${esc(ign[p.name])}. It's in the build list but does nothing.</div>` : ""}
     ${p && unu[p.name] ? `<div class="warnbox">⚠ <b>Not needed:</b> ${esc(unu[p.name])}.</div>` : ""}
     ${p && p.perks ? `<div class="chips" style="margin:6px 0 0">${p.perks.map(k => `<span class="chip" style="cursor:default;font-size:12px">${esc(k)}</span>`).join("")}</div>` : ""}${p && p.note ? `<div class="small muted" style="margin-top:4px">${esc(p.note)}</div>` : ""}</div>`;
  };
  P.innerHTML = `<div class="card"><div class="small muted">Any part can be bought at any time. Parts marked ✕ won't fit this engine or gearbox; you can still pick them, and the build will warn you. Total build cost: <b id="tc">${money(totalCost())}</b></div>${R.incompatible.length || (R.unused || []).length ? `<div class="warnbox bad" style="margin-top:8px">${R.incompatible.length} part${R.incompatible.length === 1 ? "" : "s"} not compatible, ${(R.unused || []).length} not needed. See the notes under each part.</div>` : ""}</div>` +
    D.tree.map(G => {
      const types = G.sections.flatMap(s => s.types), n = types.filter(t => S.sel[t.id]).length;
      const w = types.filter(t => { const q = S.sel[t.id] && SIM.PARTS[S.sel[t.id]]; return q && (ign[q.name] || unu[q.name]); }).length;
      return `<details class="cat" data-cat="${G.id}" ${S.open.includes(G.id) ? "open" : ""}><summary>${esc(G.label)}<span class="n ${n ? "has" : ""}">${w ? `<span style="color:var(--bad)">⚠ ${w}</span> · ` : ""}${n ? n + " fitted" : types.reduce((a, t) => a + t.count, 0) + " parts"}</span></summary>
       ${G.sections.map(sec => `${G.sections.length > 1 || sec.label !== G.label ? `<div class="sec">${esc(sec.label)}</div>` : ""}${sec.types.map(slot).join("")}`).join("")}</details>`;
    }).join("");
  P.onchange = e => { const sel = e.target.closest("select[data-sub]"); if (!sel) return; if (sel.value) S.sel[sel.dataset.sub] = sel.value; else delete S.sel[sel.dataset.sub]; render(); };
  P.querySelectorAll("details.cat").forEach(d => d.addEventListener("toggle", () => { const k = d.dataset.cat; S.open = S.open.filter(x => x !== k); if (d.open) S.open.push(k); save(); }));
}

// ---------- Tune ----------
function renderTune() {
  const t = S.tune, P = $("#p-tune"), auto = t.boost_psi === null;
  const shown = auto ? R.peak_boost : t.boost_psi;
  P.innerHTML = ecuCard() + `<div class="card"><h2>Tune</h2>
   <div class="ctl" data-feat="boost_target"><div class="h"><b>Boost target</b><span class="val" id="v-boost">${auto ? "Auto · " : ""}${(+shown).toFixed(1)} psi</span></div>
    <p>The most boost you ask for. The turbo, wastegate and ECU still cap it, so asking for more than the setup can control does nothing.</p>
    <input type="range" id="boost" min="0" max="40" step="0.5" value="${shown}" aria-label="Boost target psi">
    <label class="switch"><input type="checkbox" id="boostAuto" ${auto ? "checked" : ""}> Auto (kit's default)</label></div>
   <div class="ctl" data-feat="spark_table"><div class="h"><b>Timing offset</b><span class="val" id="v-timing">${t.timing_offset_deg > 0 ? "+" : ""}${t.timing_offset_deg}°</span></div>
    <p>Positive adds spark advance. More advance can add a little power until the engine starts to knock, then it costs power.</p>
    <input type="range" id="timing" min="-6" max="6" step="1" value="${t.timing_offset_deg}" aria-label="Timing offset degrees"></div>
   <div class="ctl"><div class="h"><b>Fuel octane</b><span class="val" id="v-oct">${t.octane}</span></div>
    <p>Higher octane resists knock, which matters most under heavy boost. E85 and other fuel kits override this.</p>
    <div class="chips" id="oct">${[87, 91, 93, 100].map(o => `<button class="chip" data-oct="${o}" aria-pressed="${t.octane === o}">${o}</button>`).join("")}</div></div>
   <div class="ctl" data-feat="ecu_protection"><div class="h"><b>ECU protection</b><span class="val">${t.protect ? "On" : "Off"}</span></div>
    <p>On: the ECU cuts power if fuel or knock limits are exceeded. Off: you keep more power but risk lean running.</p>
    <label class="switch"><input type="checkbox" id="protect" ${t.protect ? "checked" : ""}> Keep protection on</label></div>
   <div class="ctl"><div class="h"><b>Nitrous</b><span class="val">${t.nitrous_on ? "Armed" : "Off"}</span></div>
    <p>Adds the fitted nitrous kit's power in the dyno and the run. Needs a nitrous system in Parts.</p>
    <label class="switch"><input type="checkbox" id="nos" ${t.nitrous_on ? "checked" : ""}> Arm nitrous</label></div>
   <div class="ctl" data-feat="rev_limit"><div class="h"><b>Shift point</b><span class="val" id="v-shift">${t.shift_rpm ? t.shift_rpm + " rpm" : "Auto"}</span></div>
    <p>Where the car shifts during the quarter mile. Auto shifts just past peak power.</p>
    <input type="range" id="shift" min="4000" max="10000" step="100" value="${t.shift_rpm || Math.round(R.peak_hp_rpm + 500)}" aria-label="Shift rpm">
    <label class="switch"><input type="checkbox" id="shiftAuto" ${t.shift_rpm ? "" : "checked"}> Auto</label></div>
   <div class="ctl" data-feat="launch_control"><div class="h"><b>Launch rpm</b><span class="val" id="v-launch">${t.launch_rpm ? t.launch_rpm + " rpm" : "Auto"}</span></div>
    <p>Engine speed at the start. Too high spins the tires, too low bogs the car.</p>
    <input type="range" id="launch" min="1500" max="8000" step="100" value="${t.launch_rpm || 4000}" aria-label="Launch rpm">
    <label class="switch"><input type="checkbox" id="launchAuto" ${t.launch_rpm ? "" : "checked"}> Auto</label></div>
   </div>`;
  lockControls();
  const live = () => { rerenderResults(); };
  $("#boost").oninput = e => { S.tune.boost_psi = +e.target.value; $("#boostAuto").checked = false; $("#v-boost").textContent = (+e.target.value).toFixed(1) + " psi"; live(); };
  $("#boostAuto").onchange = e => { S.tune.boost_psi = e.target.checked ? null : +$("#boost").value; render(); };
  $("#timing").oninput = e => { S.tune.timing_offset_deg = +e.target.value; $("#v-timing").textContent = (+e.target.value > 0 ? "+" : "") + e.target.value + "°"; live(); };
  $("#oct").onclick = e => { const b = e.target.closest("[data-oct]"); if (!b) return; S.tune.octane = +b.dataset.oct; render(); };
  $("#protect").onchange = e => { S.tune.protect = e.target.checked; render(); };
  $("#nos").onchange = e => { S.tune.nitrous_on = e.target.checked; render(); };
  $("#shift").oninput = e => { S.tune.shift_rpm = +e.target.value; $("#shiftAuto").checked = false; $("#v-shift").textContent = e.target.value + " rpm"; live(); };
  $("#shiftAuto").onchange = e => { S.tune.shift_rpm = e.target.checked ? null : +$("#shift").value; render(); };
  $("#launch").oninput = e => { S.tune.launch_rpm = +e.target.value; $("#launchAuto").checked = false; $("#v-launch").textContent = e.target.value + " rpm"; live(); };
  $("#launchAuto").onchange = e => { S.tune.launch_rpm = e.target.checked ? null : +$("#launch").value; render(); };
}

function ecuFor(feat) { return D.parts.filter(p => p.subcategory === "ecu" && p.unlocks.includes(feat)).sort((x, y) => x.price - y.price)[0]; }
function ecuCard() {
  const ecu = S.sel.ecu && SIM.PARTS[S.sel.ecu], u = new Set(R.unlocks);
  const groups = {};
  Object.entries(D.features).forEach(([k, v]) => (groups[v.tab] = groups[v.tab] || []).push([k, v.label]));
  return `<div class="card"><h2>ECU access</h2>
   <div class="small"><b>${ecu ? esc(ecu.name) : "Stock ECU"}</b> · ${ecu ? esc(ecu.access_level) : "Locked: nothing can be changed"}</div>
   <div class="small muted" style="margin:4px 0 8px">The ECU decides what you can tune. Change it in Parts → ECU. Locked settings stay at stock.</div>
   ${Object.entries(groups).map(([g, l]) => `<div class="small" style="margin-top:6px"><b>${g}</b></div><div class="chips">${l.map(([k, lab]) => `<span class="chip" style="cursor:default;${u.has(k) ? "background:var(--good);color:#fff;border-color:var(--good)" : "opacity:.55"}">${u.has(k) ? "✓" : "🔒"} ${esc(lab)}</span>`).join("")}</div>`).join("")}
  </div>`;
}
function lockControls() {
  const u = new Set(R.unlocks);
  document.querySelectorAll("#p-tune .ctl[data-feat]").forEach(c => {
    const f = c.dataset.feat; if (u.has(f)) return;
    c.style.opacity = ".5";
    c.querySelectorAll("input").forEach(i => i.disabled = true);
    const need = ecuFor(f);
    c.insertAdjacentHTML("beforeend", `<div class="small" style="color:var(--bad)">🔒 Locked. Needs ${need ? esc(need.name) + " (" + need.access_level + ")" : "a better ECU"} or better.</div>`);
  });
}

// ---------- Dyno ----------
function chartSVG(r, base, basedLabel) {
  const W = 360, H = 220, L = 38, Rr = 10, T = 12, B = 26;
  const xs = [...r.curve, ...base.curve].map(c => c.r), x0 = 1500, x1 = Math.ceil(Math.max(...xs) / 500) * 500;
  const ymax0 = Math.max(...r.curve.map(c => Math.max(c.hp, c.tq)), ...base.curve.map(c => Math.max(c.hp, c.tq)));
  const step = ymax0 > 600 ? 200 : ymax0 > 300 ? 100 : 50, y1 = Math.ceil(ymax0 / step) * step;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - Rr), Y = v => T + (1 - v / y1) * (H - T - B);
  const path = (c, k) => c.map((p, i) => (i ? "L" : "M") + X(p.r).toFixed(1) + " " + Y(p[k]).toFixed(1)).join("");
  let g = "";
  for (let v = 0; v <= y1; v += step) g += `<line class="g" x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 5}" y="${Y(v) + 3}" text-anchor="end">${v}</text>`;
  for (let v = 2000; v <= x1; v += 1000) g += `<text class="ax" x="${X(v)}" y="${H - 8}" text-anchor="middle">${v / 1000}k</text>`;
  const pk = { x: X(r.peak_hp_rpm), y: Y(r.peak_hp) };
  const lab = pk.x > W * 0.7 ? "end" : "start", lx = pk.x > W * 0.7 ? pk.x - 6 : pk.x + 6;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Dyno curve: peak ${r.peak_hp} horsepower at ${r.peak_hp_rpm} rpm">${g}
   <path class="l-b" d="${path(base.curve, "hp")}"/><path class="l-b" d="${path(base.curve, "tq")}" opacity=".5"/>
   <path class="l-tq" d="${path(r.curve, "tq")}"/><path class="l-hp" d="${path(r.curve, "hp")}"/>
   <circle cx="${pk.x}" cy="${pk.y}" r="4" fill="var(--accent)"/><text class="ax" style="fill:var(--ink)" x="${lx}" y="${Math.max(12, pk.y - 8)}" text-anchor="${lab}">${r.peak_hp} hp @ ${r.peak_hp_rpm}</text></svg>`;
}
function renderDyno() {
  const P = $("#p-dyno"), base = S.base || ST, r = R;
  const barClass = v => v >= 0.99 ? "" : v >= 0.8 ? "w" : "b";
  const bars = Object.keys(BN).map(k => {
    const v = r.bottlenecks[k], lim = r.weakest === k && v < 0.99;
    return `<div class="bar ${barClass(v)}" title="${esc(BN_HELP[k])}"><span>${BN[k]}${lim ? `<span class="tag">limiting</span>` : ""}</span><div class="t"><i style="width:${Math.max(3, v * 100)}%"></i></div><em>${v.toFixed(2)}</em></div>`;
  }).join("");
  const c = r.caps;
  P.innerHTML = `
   <div class="card"><h2>Dyno</h2>
    <div class="chartbox">${chartSVG(r, base)}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Horsepower</span><span><i style="background:var(--steel)"></i>Torque</span><span><i style="background:var(--mute)"></i>${S.base ? "Pinned build" : "Stock car"}</span></div>
    <div class="stats">
     <div class="stat"><div class="k">Peak HP</div><div class="v">${r.peak_hp} @ ${r.peak_hp_rpm}</div></div>
     <div class="stat"><div class="k">Peak TQ</div><div class="v">${r.peak_tq} @ ${r.peak_tq_rpm}</div></div>
     <div class="stat"><div class="k">Boost</div><div class="v">${r.peak_boost.toFixed(1)} psi</div></div>
     <div class="stat"><div class="k">Redline</div><div class="v">${Math.round(r.redline).toLocaleString()}</div></div>
     <div class="stat"><div class="k">Weight</div><div class="v">${r.weight_lb.toLocaleString()} lb</div></div>
     <div class="stat"><div class="k">Trap speed</div><div class="v">${r.trap_mph} mph</div></div>
     <div class="stat"><div class="k">Shift time</div><div class="v">${Math.round(r.shift_s * 1000)} ms</div></div>
     <div class="stat"><div class="k">Break risk</div><div class="v">${Math.round(r.break_risk * 100)}% / run</div></div>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn" id="pin">${S.base ? "Re-pin this build" : "Pin as comparison"}</button>${S.base ? `<button class="btn" id="unpin">Compare to stock</button>` : ""}<button class="btn" id="copy">Copy build</button></div>
   </div>
   <div class="card"><h2>Weakest link</h2>
    <div class="small muted" style="margin-bottom:10px">1.00 means that stage is not holding the build back. Lower means it is capping power. The limiting stage is explained below the bars.</div>
    <div class="bars">${bars}</div>
    ${r.weakest && r.bottlenecks[r.weakest] < 0.99 ? `<div class="small" style="margin-top:10px"><b>${BN[r.weakest]}:</b> ${esc(BN_HELP[r.weakest])}</div>` : ""}
    ${r.bottlenecks.knock_retard_deg > 0 ? `<div class="small muted" style="margin-top:10px">Knock retard: ${r.bottlenecks.knock_retard_deg}°</div>` : ""}
    <div class="flags">${r.flags.length ? r.flags.map(f => `<div class="flag ${/OVER LIMIT|LEAN|slipping/.test(f) ? "bad" : ""}">${esc(f)}</div>`).join("") : `<div class="flag" style="border-left-color:var(--good)">No warnings</div>`}
     ${r.incompatible.map(([n, why]) => `<div class="flag bad">${esc(n)} ignored: ${esc(why)}</div>`).join("")}
     ${r.warnings.map(w => `<div class="flag">${esc(w)}</div>`).join("")}</div>
   </div>
   <div class="card"><h2>Stage capacities</h2><div class="small muted" style="margin-bottom:8px">What each stage can pass, in horsepower. The build wants ${Math.round(c.peakPot)} hp before limits.</div>
    <div class="scroll"><table><tr><th>Stage</th><th class="n">Capacity</th></tr>
     <tr><td>Airflow (intake, exhaust, turbo or blower)</td><td class="n">${Math.round(c.air)} hp</td></tr>
     <tr><td>Fuel system</td><td class="n">${Math.round(c.fuel)} hp</td></tr>
     <tr><td>ECU control</td><td class="n">${Math.round(c.ecu)} hp</td></tr>
     <tr><td>Cooling</td><td class="n">${Math.round(c.cooling)} hp</td></tr>
     <tr><td>Engine strength</td><td class="n">${Math.round(c.mech)} hp</td></tr>
     <tr><td>Drivetrain</td><td class="n">${Math.round(c.drivetrain_tq)} lb-ft</td></tr></table></div></div>`;
  $("#pin").onclick = () => { S.base = { peak_hp: R.peak_hp, peak_tq: R.peak_tq, et: R.et, curve: R.curve.map(c => ({ r: c.r, hp: c.hp, tq: c.tq })) }; render(); toast("Pinned. Changes now compare to this build."); };
  const un = $("#unpin"); if (un) un.onclick = () => { S.base = null; render(); };
  $("#copy").onclick = async () => {
    const txt = JSON.stringify({ car: S.car, engine: S.engine, parts: partIds().map(id => SIM.PARTS[id].name), tune: S.tune, result: { hp: R.peak_hp, tq: R.peak_tq, et: R.et, rating: R.rating, cls: R.cls, weakest: R.weakest, flags: R.flags } }, null, 1);
    try { await navigator.clipboard.writeText(txt); toast("Build copied"); } catch (e) { toast("Copy blocked here"); }
  };
}


// ---------- Live dyno ----------
// Real-time engine on a load dyno: throttle lever drives rpm through inertia; turbo boost lags behind.
const LV = { on: false, raf: 0, t: 0, rpm: 900, thr: 0, boost: 0, hpNow: 0, tqNow: 0, trace: [], best: null, limiter: 0, audio: null, sound: false, held: false };
function liveCurve() {
  const c = R.curve, idle = 900, red = R.redline;
  const at = (arr, k, r) => { if (r <= arr[0].r) return arr[0][k] * Math.max(0.35, r / arr[0].r); if (r >= arr[arr.length - 1].r) return arr[arr.length - 1][k];
    for (let i = 0; i < arr.length - 1; i++) if (r <= arr[i + 1].r) { const f = (r - arr[i].r) / (arr[i + 1].r - arr[i].r); return arr[i][k] + (arr[i + 1][k] - arr[i][k]) * f; } };
  return { idle, red, tqAt: r => at(c, "tq", r), boostAt: r => at(c, "boost", r), fi: R.peak_boost > 0.5, lag: R.fit === "choked" ? 1.4 : R.peak_boost > 30 ? 1.0 : 0.55 };
}
function renderLive() {
  const P = $("#p-live");
  P.innerHTML = `
  <div class="card"><h2>Live dyno</h2>
   <div class="small muted" style="margin-bottom:8px">Hold the lever up for full throttle and watch the engine pull to redline. The curve draws as it goes. Boost builds with real turbo lag; blowers make boost right away.</div>
   <div class="lv">
    <div class="lv-gauges"><canvas id="lvG" width="640" height="340" aria-label="Live tachometer and boost gauge"></canvas>
     <div class="lv-nums">
      <div><span class="k">RPM</span><b id="lvR">0</b></div><div><span class="k">HP</span><b id="lvH">0</b></div>
      <div><span class="k">TQ</span><b id="lvT">0</b></div><div><span class="k">Boost</span><b id="lvB">0.0</b></div>
     </div></div>
    <div class="lv-lever"><div class="k">Throttle</div>
     <div class="lever" id="lever" role="slider" tabindex="0" aria-label="Throttle" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="lever-fill" id="leverFill"></div><div class="lever-knob" id="leverKnob"></div></div>
     <b id="lvP">0%</b></div>
   </div>
   <div class="row" style="margin-top:10px"><button class="btn pri" id="lvPull">Auto pull (WOT to redline)</button><button class="btn" id="lvClr">Clear trace</button><button class="btn" id="lvSnd">Sound: off</button></div>
  </div>
  <div class="card"><h2>Pull trace</h2>
   <canvas id="lvC" width="720" height="380" style="width:100%;height:auto" aria-label="Live dyno trace"></canvas>
   <div class="legend"><span><i style="background:var(--accent)"></i>HP this pull</span><span><i style="background:var(--steel)"></i>TQ this pull</span><span><i style="background:var(--mute)"></i>Best pull</span></div>
   <div class="small" id="lvBest" style="margin-top:6px"></div>
  </div>`;
  const lever = $("#lever");
  const setFromY = y => { const r = lever.getBoundingClientRect(); LV.thr = Math.max(0, Math.min(1, 1 - (y - r.top) / r.height)); };
  lever.addEventListener("pointerdown", e => { lever.setPointerCapture(e.pointerId); LV.held = true; setFromY(e.clientY); audioOn(); });
  lever.addEventListener("pointermove", e => { if (LV.held) setFromY(e.clientY); });
  const up = () => { LV.held = false; LV.auto = false; LV.thr = 0; };
  lever.addEventListener("pointerup", up); lever.addEventListener("pointercancel", up);
  lever.addEventListener("keydown", e => { if (e.key === "ArrowUp") LV.thr = Math.min(1, LV.thr + 0.1); else if (e.key === "ArrowDown") LV.thr = Math.max(0, LV.thr - 0.1); else if (e.key === " ") LV.thr = 1; else return; e.preventDefault(); });
  lever.addEventListener("keyup", e => { if (e.key === " ") LV.thr = 0; });
  $("#lvPull").onclick = () => { audioOn(); LV.trace = []; LV.rpm = Math.max(LV.rpm, 2000); LV.auto = true; LV.thr = 1; };
  $("#lvClr").onclick = () => { LV.trace = []; LV.best = null; $("#lvBest").textContent = ""; };
  $("#lvSnd").onclick = () => { LV.sound = !LV.sound; $("#lvSnd").textContent = "Sound: " + (LV.sound ? "on" : "off"); if (LV.sound) audioOn(); else audioOff(); };
  LV.best = null; LV.trace = [];
  if (S.tab === "live") liveStart();
}
function liveSync() { LV.best = null; LV.trace = []; const b = $("#lvBest"); if (b) b.textContent = "Build changed. Make a new pull."; }
function liveStart() { if (LV.on || !$("#lvG")) return; LV.on = true; LV.last = performance.now(); LV.raf = requestAnimationFrame(liveTick); }
function liveStop() { LV.on = false; cancelAnimationFrame(LV.raf); LV.thr = 0; LV.auto = false; audioOff(); }
function liveTick(now) {
  if (!LV.on) return;
  const dt = Math.min(0.05, (now - LV.last) / 1000); LV.last = now;
  const E = liveCurve();
  const thr = LV.auto ? 1 : LV.thr;
  // boost target follows the throttle; turbos lag, blowers don't
  const bt = E.boostAt(LV.rpm) * thr;
  const blower = R.curve.length && R.curve[0].boost > 0.5;
  const k = !E.fi ? 10 : blower ? 10 : 1.6 / E.lag;
  LV.boost += (bt - LV.boost) * Math.min(1, k * dt);
  const bFull = Math.max(0.01, E.boostAt(LV.rpm));
  const dens = b => (1 + b / 14.7);
  const boostShare = E.fi ? dens(LV.boost) / dens(bFull) : 1;
  const thrEff = Math.pow(thr, 0.7);
  let tq = E.tqAt(LV.rpm) * thrEff * Math.min(1.05, boostShare);
  if (LV.limiter > 0) { LV.limiter -= dt; tq = 0; }
  if (LV.rpm >= E.red) { LV.limiter = 0.06; if (LV.auto) { LV.auto = false; LV.thr = 0; finishPull(); } }
  // dyno inertia sized so a full-throttle pull from 2,000 rpm to redline takes about 4.5 s (heavier cars a bit longer)
  const pullS = 4.0 + 1.2 * Math.min(1.5, R.weight_lb / 3500);
  const I = (0.85 * R.peak_tq) / Math.max(800, (E.red - 2000) / pullS);
  const offDecel = 2200 * (0.3 + 0.7 * LV.rpm / E.red);           // rpm/s it drops with the throttle shut
  const rate = tq / I - offDecel * (1 - thr) - 60;
  LV.rpm += rate * dt;
  if (thr < 0.02 && LV.rpm < E.idle + 40) LV.rpm += (E.idle - LV.rpm) * Math.min(1, 4 * dt);
  LV.rpm = Math.max(E.idle * 0.9, Math.min(E.red + 120, LV.rpm));
  LV.tqNow = tq; LV.hpNow = tq * LV.rpm / 5252; LV.thrShown = thr;
  if (thr > 0.95 && LV.limiter <= 0 && LV.rpm > 1500) {
    const last = LV.trace[LV.trace.length - 1];
    if (!last || LV.rpm - last.r > 25) LV.trace.push({ r: LV.rpm, hp: LV.hpNow, tq: LV.tqNow, b: LV.boost });
  } else if (!LV.auto && LV.trace.length > 8 && thr < 0.5) finishPull();
  drawGauges(E); drawTrace(E); audioTick(thr);
  LV.raf = requestAnimationFrame(liveTick);
}
function finishPull() {
  if (LV.trace.length < 6) return;
  const pk = LV.trace.reduce((a, b) => b.hp > a.hp ? b : a), pt = LV.trace.reduce((a, b) => b.tq > a.tq ? b : a);
  if (!LV.best || pk.hp > LV.best.hp) LV.best = { trace: LV.trace.slice(), hp: pk.hp, hpR: pk.r, tq: pt.tq, tqR: pt.r };
  $("#lvBest").innerHTML = `Last pull: <b>${Math.round(pk.hp)} hp</b> @ ${Math.round(pk.r / 50) * 50} · <b>${Math.round(pt.tq)} lb-ft</b> @ ${Math.round(pt.r / 50) * 50}. Best: ${Math.round(LV.best.hp)} hp.`;
}
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function drawGauges(E) {
  const cv = $("#lvG"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height;
  const ink = css("--ink"), mute = css("--mute"), line = css("--line"), acc = css("--accent"), bad = css("--bad"), surf = css("--surface2");
  g.clearRect(0, 0, W, H);
  const dial = (cx, cy, rad, val, max, redFrom, ticks, label, fmt) => {
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = v => a0 + (a1 - a0) * Math.max(0, Math.min(1, v / max));
    g.lineWidth = rad * 0.11; g.lineCap = "butt";
    g.strokeStyle = surf; g.beginPath(); g.arc(cx, cy, rad, a0, a1); g.stroke();
    if (redFrom < max) { g.strokeStyle = bad; g.beginPath(); g.arc(cx, cy, rad, ang(redFrom), a1); g.stroke(); }
    g.strokeStyle = acc; g.beginPath(); g.arc(cx, cy, rad, a0, ang(val)); g.stroke();
    g.fillStyle = mute; g.font = `${Math.round(rad * 0.13)}px IBM Plex Mono, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let i = 0; i <= ticks; i++) { const v = max * i / ticks, a = ang(v); g.fillText(fmt(v), cx + Math.cos(a) * rad * 0.72, cy + Math.sin(a) * rad * 0.72); }
    const a = ang(val); g.strokeStyle = ink; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rad * 0.9, cy + Math.sin(a) * rad * 0.9); g.stroke();
    g.fillStyle = ink; g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = mute; g.font = `600 ${Math.round(rad * 0.14)}px Barlow Condensed, sans-serif`; g.fillText(label, cx, cy + rad * 0.48);
  };
  const maxR = Math.ceil((E.red + 500) / 1000) * 1000;
  dial(210, 180, 150, LV.rpm, maxR, E.red, maxR / 1000, "RPM ×1000", v => Math.round(v / 1000));
  const bmax = Math.max(10, Math.ceil((R.peak_boost + 3) / 5) * 5);
  dial(505, 200, 105, Math.max(0, LV.boost), bmax, bmax + 1, 5, "BOOST PSI", v => Math.round(v));
  if (LV.limiter > 0) { g.fillStyle = bad; g.font = "700 26px Barlow Condensed, sans-serif"; g.fillText("REV LIMIT", 210, 300); }
  $("#lvR").textContent = Math.round(LV.rpm / 10) * 10; $("#lvH").textContent = Math.round(LV.hpNow); $("#lvT").textContent = Math.round(LV.tqNow); $("#lvB").textContent = Math.max(0, LV.boost).toFixed(1);
  const p = Math.round((LV.thrShown || 0) * 100); $("#lvP").textContent = p + "%"; $("#leverFill").style.height = p + "%"; $("#leverKnob").style.bottom = `calc(${p}% - 14px)`; $("#lever").setAttribute("aria-valuenow", p);
}
function drawTrace(E) {
  const cv = $("#lvC"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height, L = 52, Rr = 14, T = 16, B = 34;
  const ink = css("--ink"), mute = css("--mute"), line = css("--line"), acc = css("--accent"), stl = css("--steel");
  g.clearRect(0, 0, W, H);
  const x0 = 1500, x1 = Math.ceil((E.red + 250) / 1000) * 1000;
  const ymax0 = Math.max(R.peak_hp, R.peak_tq) * 1.1, step = ymax0 > 900 ? 300 : ymax0 > 450 ? 150 : ymax0 > 200 ? 50 : 25, y1 = Math.ceil(ymax0 / step) * step;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - Rr), Y = v => T + (1 - v / y1) * (H - T - B);
  g.font = "13px IBM Plex Mono, monospace"; g.fillStyle = mute; g.strokeStyle = line; g.lineWidth = 1; g.textBaseline = "middle";
  for (let v = 0; v <= y1; v += step) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - Rr, Y(v)); g.stroke(); g.textAlign = "right"; g.fillText(v, L - 6, Y(v)); }
  g.textAlign = "center"; for (let v = 2000; v <= x1; v += 1000) g.fillText(v / 1000 + "k", X(v), H - 14);
  const path = (arr, k, col, w, dash) => { if (arr.length < 2) return; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); arr.forEach((p, i) => i ? g.lineTo(X(p.r), Y(p[k])) : g.moveTo(X(p.r), Y(p[k]))); g.stroke(); g.setLineDash([]); };
  if (LV.best) { path(LV.best.trace, "hp", mute, 2, [6, 5]); path(LV.best.trace, "tq", mute, 1.5, [6, 5]); }
  path(LV.trace, "tq", stl, 3); path(LV.trace, "hp", acc, 3);
  g.strokeStyle = ink; g.globalAlpha = .35; g.beginPath(); g.moveTo(X(Math.max(x0, LV.rpm)), T); g.lineTo(X(Math.max(x0, LV.rpm)), H - B); g.stroke(); g.globalAlpha = 1;
}
// synthesized engine note (original sound, made from the rpm): firing frequency = rpm/60 * cylinders/2
function audioOn() {
  if (!LV.sound) return;
  try {
    if (!LV.audio) {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), gn = ac.createGain();
      o1.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.Q.value = 6; gn.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(gn); gn.connect(ac.destination); o1.start(); o2.start();
      LV.audio = { ac, o1, o2, f, gn };
    }
    LV.audio.ac.resume();
  } catch (e) { LV.sound = false; const b = $("#lvSnd"); if (b) b.textContent = "Sound unavailable"; }
}
function audioOff() { if (LV.audio) try { LV.audio.gn.gain.setTargetAtTime(0, LV.audio.ac.currentTime, 0.05); } catch (e) {} }
function audioTick(thr) {
  if (!LV.sound || !LV.audio) return;
  const A = LV.audio, t = A.ac.currentTime, cyl = (SIM.CARS[S.car] && (S.engine ? (D.engines.find(e => e.id === S.engine) || {}).cylinders : null)) || ({ I3: 3, I4: 4, "Flat-4": 4, I5: 5, I6: 6, V6: 6, "Flat-6": 6, V8: 8, V10: 10 }[SIM.CARS[S.car].engine_layout] || 4);
  const fire = LV.rpm / 60 * cyl / 2;
  A.o1.frequency.setTargetAtTime(fire, t, 0.02); A.o2.frequency.setTargetAtTime(fire / 2, t, 0.02);
  A.f.frequency.setTargetAtTime(300 + 2600 * thr + LV.rpm * 0.15, t, 0.03);
  A.gn.gain.setTargetAtTime(LV.limiter > 0 ? 0.02 : 0.05 + 0.13 * thr, t, 0.03);
}

// ---------- Tests ----------
function scenarioResult(s) {
  const car = carByPrefix(s.car), eng = s.engine ? engByName(s.engine) : null;
  const ids = s.parts.map(n => partByName(n)).filter(Boolean).map(p => p.id);
  return { car, eng, ids, st: SIM.run(car, [], null, {}), r: SIM.run(car, ids, eng, {}) };
}
function renderTests(light) {
  const P = $("#p-tests");
  if (light) { const w = $("#sweepOut"); const c = $("#chainOut"); if (w && S.sweep) w.innerHTML = sweepHTML(); if (c && S.chain) c.innerHTML = chainHTML(); return; }
  P.innerHTML = `
   <div class="card"><h2>Scenarios</h2><div class="small muted">Tap Load to put a scenario in the garage, then change things in Parts and Tune.</div></div>
   ${SCEN.map((s, i) => { const x = scenarioResult(s), d = x.r.peak_hp - x.st.peak_hp; return `<div class="sc"><h3>${esc(s.t)}</h3><div class="small muted">${esc(s.note)}</div>
    <div class="res">${x.st.peak_hp} hp stock → <b>${x.r.peak_hp} hp</b> <span class="${d >= 0 ? "up" : "dn"}">(${sgn(d)})</span> · ${x.st.et.toFixed(2)}s → <b>${x.r.et.toFixed(2)}s</b> · limiting: ${x.r.weakest}</div>
    <button class="btn pri" data-load="${i}">Load</button></div>`; }).join("")}
   <div class="card"><h2>Big-adder sweep</h2><div class="small muted">Fits every turbo and supercharger kit alone on the car in your garage, with no support parts. If the engine is working, none of them should make a huge gain.</div>
    <div class="row" style="margin:10px 0"><button class="btn pri" id="sweep">Run sweep</button></div><div id="sweepOut" class="scroll">${S.sweep ? sweepHTML() : ""}</div></div>
   <div class="card"><h2>Support walk</h2><div class="small muted">Starts with a big blower, then adds fuel, ECU, airflow, cooling, internals and drivetrain one at a time on the car in your garage. Power should climb as each limit is lifted. Parts that do not fit the engine are skipped.</div>
    <div class="row" style="margin:10px 0"><button class="btn pri" id="chain">Run walk</button></div><div id="chainOut">${S.chain ? chainHTML() : ""}</div></div>`;
  P.onclick = e => {
    const l = e.target.closest("[data-load]");
    if (l) { const s = SCEN[+l.dataset.load], x = scenarioResult(s); S.car = x.car; S.engine = x.eng; S.sel = {}; x.ids.forEach(id => S.sel[SIM.PARTS[id].subcategory] = SIM.PARTS[id].id); S.tune = defTune(); S.sweep = S.chain = null; S.tab = "dyno"; render(); }
    else if (e.target.id === "sweep") { runSweep(); }
    else if (e.target.id === "chain") { runChain(); }
  };
}
function runSweep() {
  const kits = D.parts.filter(p => ["single_turbo", "multi_turbo", "supercharger_kit"].includes(p.subcategory));
  const st = SIM.run(S.car, [], S.engine, {});
  const rows = kits.map(p => { const r = SIM.run(S.car, [p.id], S.engine, {}); return { p, r, ok: !r.incompatible.length }; }).filter(x => x.ok);
  S.sweep = { st, rows: rows.sort((a, b) => b.r.peak_hp - a.r.peak_hp) }; $("#sweepOut").innerHTML = sweepHTML();
}
function sweepHTML() {
  const { st, rows } = S.sweep;
  if (!rows.length) return `<div class="muted small">No kit fits this engine.</div>`;
  const best = rows[0], worst = rows[rows.length - 1];
  return `<div class="small" style="margin-bottom:8px">Stock: <b>${st.peak_hp} hp</b>. Best single kit: <b>${best.r.peak_hp}</b> (${sgn(best.r.peak_hp - st.peak_hp)}). Worst: <b>${worst.r.peak_hp}</b> (${sgn(worst.r.peak_hp - st.peak_hp)}). ${rows.length} kits fit.</div>
   <table><tr><th>Kit</th><th class="n">HP</th><th class="n">Δ</th><th>Limit</th></tr>${rows.map(({ p, r }) => `<tr><td>${esc(p.name)}</td><td class="n">${r.peak_hp}</td><td class="n ${r.peak_hp >= st.peak_hp ? "up" : "dn"}">${sgn(r.peak_hp - st.peak_hp)}</td><td>${BN[r.weakest]}</td></tr>`).join("")}</table>`;
}
function runChain() {
  const steps = [], ids = [];
  const st = SIM.run(S.car, [], S.engine, {}); steps.push({ n: "Stock", r: st });
  const fit = SIM.run(S.car, [], S.engine, {});
  CHAIN.forEach(name => {
    const p = partByName(name); if (!p) return;
    const test = SIM.run(S.car, [...ids, p.id], S.engine, {});
    if (test.incompatible.length) return;
    ids.push(p.id); steps.push({ n: name, r: test });
  });
  S.chain = steps; $("#chainOut").innerHTML = chainHTML();
}
function chainHTML() {
  const steps = S.chain, mx = Math.max(...steps.map(s => s.r.peak_hp));
  const final = steps[steps.length - 1];
  return `<div class="small" style="margin-bottom:8px">${steps[0].r.peak_hp} hp stock → <b>${final.r.peak_hp} hp</b> after ${steps.length - 1} parts · ${steps[0].r.et.toFixed(2)}s → <b>${final.r.et.toFixed(2)}s</b>.</div>` +
    steps.map((s, i) => `<div class="hbar"><b>${i}</b><div class="t"><i style="width:${s.r.peak_hp / mx * 100}%"></i></div><span class="n" style="font-family:var(--mono);text-align:right">${s.r.peak_hp} hp</span><span class="nm">${esc(s.n)}${i ? ` · limiting: ${BN[s.r.weakest]}` : ""} · ${s.r.et.toFixed(2)}s</span></div>`).join("");
}

// ---------- boot ----------
(async function () {
  try {
    D = await (await fetch("data.json")).json();
    SIM = Sim(D);
  } catch (e) { $("#app").innerHTML = `<div class="loading">Could not load the data files. Reload the page.</div>`; return; }
  const h = window.claude && window.claude.hot;
  if (h && h.ready) h.ready(d => start(d)); else start({});
})();
