"""
Simulation core for the racing/tuning game.
Chain: stock engine -> forced induction -> charge cooling -> fuel -> knock -> airflow caps ->
       tune capability -> heat -> drivetrain -> traction -> quarter-mile.
Parts change capacities; power comes out of the weakest link.
Reads car_database.json, parts_database.json, engine_swaps.json.
"""
import json, math, os, re

DATA = os.environ.get("GAME_DATA", os.path.dirname(os.path.abspath(__file__)))
def _load(n): return json.load(open(os.path.join(DATA, n)))
CARS = {c["id"]: c for c in _load("car_database.json")["cars"]}
_PJ = _load("parts_database.json")
PARTS = {p["id"]: p for p in _PJ["parts"]}
PARTS_BY_NAME = {name: p for p in _PJ["parts"] for name in [p["name"], *p.get("aliases", [])]}
TURBO_LAYOUT_MODS = _PJ["turbo_model"]["layout_mods"]
TUNE_FEATURE = _PJ["tune_setting_feature"]
# Factory baseline: performance cars ship with good bolt-ons, so equal or lesser parts do nothing.
BASE_FULL = {"air_intake", "air_filter", "throttle_body", "intake_manifold", "ignition", "suspension"}
BASE_EXH = {"header", "downpipe", "exhaust_system", "muffler", "catalytic"}
FACTORY_GRIP = [1.0, 1.0, 1.03, 1.07, 1.12]
FEATURES = _PJ["tuning_features"]
_SW = _load("engine_swaps.json")
ENGINES = {e["id"]: e for e in _SW["engines"]}
BAY = {b["car_id"]: b for b in _SW["car_bay_map"]}
GROUPS = _PJ.get("engine_groups", {"cars": {}, "swaps": {}})
# Build 02 step 1b: per-engine factory turbo boost (proposed values, see data/factory_boost.json)
FB = _load("factory_boost.json") if os.path.exists(os.path.join(DATA, "factory_boost.json")) else {"cars": {}, "swaps": {}}   # engine group of every car and swap engine (fitment)

clamp = lambda x, a, b: max(a, min(b, x))
smooth = lambda t: (lambda u: u * u * (3 - 2 * u))(clamp(t, 0, 1))
def interp(d, x):
    ks = sorted(d);
    if x <= ks[0]: return d[ks[0]]
    if x >= ks[-1]: return d[ks[-1]]
    for a, b in zip(ks, ks[1:]):
        if a <= x <= b: return d[a] + (d[b] - d[a]) * (x - a) / (b - a)

STOCK_BOOST = {"NA": 0.0, "Single turbo": 11.0, "Twin turbo": 12.0, "Sequential twin turbo": 12.0, "Supercharged": 9.0, "Electric": 0.0}
STOCK_IC_EFF = 0.55      # used only for the stock redline estimate
REF_IC_EFF = 0.75        # charge cooling of any boosted build while its intercooler (or the stock cooling) is within its rating
FI_PEAK_CAP = ("single_turbo", "multi_turbo", "supercharger_kit")
TURBO_ASP = ("Single turbo", "Twin turbo", "Sequential twin turbo")
# Build 02 step 1 (provisional values, pending calibration): a factory turbo can be turned up to 1.5x its stock boost
# and flows about 1.5x the engine's stock power before it runs out of compressor.
FACTORY_TURBO_BOOST_X = 1.5
FACTORY_TURBO_FLOW_X = 1.5
def is_rotary(layout): return str(layout).startswith("Rotary")

def dens(boost, ic_eff):
    """Air density gain from boost, reduced by charge heat."""
    return (1 + boost / 14.7) * (1 - 0.0045 * boost * (1 - ic_eff))

def default_tune():
    return {"boost_psi": None,           # None = use the kit's sensible default
            "afr_wot": None,             # None = pick by aspiration
            "timing_offset_deg": 0.0,    # + is more advance
            "fuel_trim": None,           # 8 rpm cells of % fuel (+ richer, - leaner); needs an ECU with the fuel table
            "timing_map": None,          # 8 rpm cells of degrees of advance; needs the spark table
            "octane": 93,
            "protect": True,             # ECU cuts power instead of running lean/knocking hard
            "launch_rpm": None, "shift_rpm": None, "gear_ratio_set": None}

class Build:
    def __init__(self, car_id, part_ids=(), engine_id=None, tune=None):
        self.car = CARS[car_id]; self.bay = BAY[car_id]
        self.parts = [PARTS[i] if i in PARTS else PARTS_BY_NAME[i] for i in part_ids]
        self.tune = {**default_tune(), **(tune or {})}
        self.warnings, self.incompatible = [], []
        c = self.car
        self.stock = engine_id is None
        self.group = GROUPS["swaps"].get(engine_id) if engine_id else GROUPS["cars"].get(car_id)
        if engine_id:
            e = ENGINES[engine_id]
            self.eng = dict(layout=e["layout"], disp=e["displacement_l"] or 0.0, asp=e["aspiration"], hp=e["factory_hp"], tq=e["factory_torque_lbft"],
                            redline=e["redline_rpm"], limit=e["block_limit_hp"], cyl=e["cylinders"] or 4, name=e["game_name"], weight=e["weight_lb"], vt=e["valvetrain"])
            self.swap_weight = e["weight_lb"] - self.bay["est_stock_engine_weight_lb"]
        else:
            hpl = c["factory_hp"] / max(c["displacement_l"], 0.8)
            cyl = {"I3": 3, "I4": 4, "Flat-4": 4, "I5": 5, "I6": 6, "V6": 6, "Flat-6": 6, "V8": 8, "V10": 10}.get(c["engine_layout"], 2 if c["engine_layout"].startswith("Rotary") else 4)
            self.eng = dict(layout=c["engine_layout"], disp=c["displacement_l"], asp=c["aspiration"], hp=c["factory_hp"], tq=c["factory_torque_lbft"],
                            redline=6500 + min(2500, max(0, (hpl / dens(STOCK_BOOST[c["aspiration"]], STOCK_IC_EFF) - 60) * 20)), limit=c["factory_hp"] * (2.0 if c["aspiration"] == "NA" else 1.8), cyl=cyl, name=c["engine_code"], weight=self.bay["est_stock_engine_weight_lb"], vt=c["valvetrain"])
            self.swap_weight = 0.0
        fb = FB["swaps"].get(engine_id) if engine_id else FB["cars"].get(car_id)
        if self.eng["asp"] in TURBO_ASP and fb:
            self.eng.update(sb=fb["stock_psi"], sb_max=fb["max_psi"], sb_taper=fb["taper_psi"])
        else:
            sb = STOCK_BOOST.get(self.eng["asp"], 0.0)
            self.eng.update(sb=sb, sb_max=sb * FACTORY_TURBO_BOOST_X, sb_taper=sb * FACTORY_TURBO_BOOST_X)
        self.by_cat = {}
        for p in self.parts: self.by_cat.setdefault(p["subcategory"], []).append(p)
        self._check_compat()
        self._gate_tune()

    # ----- helpers -----
    def live(self, p): return p["name"] not in {n for n, _ in getattr(self, "unused", [])}
    def best(self, sub, key, fn=max, default=None):
        v = [p["stats"][key] for p in self.by_cat.get(sub, []) if key in p["stats"] and self.live(p)]
        return fn(v) if v else default
    def one(self, sub, key=None):
        l = self.by_cat.get(sub, [])
        return l[-1] if l else None
    def sumstat(self, key, subs=None):
        return sum(p["stats"].get(key, 0) for p in self.parts if subs is None or p["subcategory"] in subs)
    def fi_part(self):
        for s in ("single_turbo", "multi_turbo", "supercharger_kit"):
            if s in self.by_cat: return self.by_cat[s][-1]
    @property
    def boosted_final(self):
        return self.fi_part() is not None or self.eng["asp"] in ("Single turbo", "Twin turbo", "Sequential twin turbo", "Supercharged")

    def trans_type(self):
        t = self.car["trans_type"]
        for p in self.parts:
            if p.get("sets_trans"): t = p["sets_trans"]
        return t
    def fit_why(self, f, turbo_any):
        """Why a part with fit rules can't go on this engine (None if it fits)."""
        g = self.group; allow_g = f.get("groups"); allow_c = f.get("cars")
        if allow_g is not None or allow_c is not None:
            if not ((allow_g is not None and g in allow_g) or (allow_c is not None and self.stock and self.car["id"] in allow_c)): return f["why"]
        if g in f.get("not_groups", []): return f.get("why_not", f.get("why"))
        if self.stock and self.car["id"] in f.get("not_cars", []): return f.get("why_cars", f.get("why"))
        if f.get("not_turbo") and turbo_any and g not in f.get("turbo_ok_groups", []): return f.get("why_turbo", f.get("why"))
        return None
    def _check_compat(self):
        e = self.eng; tt = self.trans_type()
        turbo_any = self.eng["asp"] in ("Single turbo", "Twin turbo", "Sequential twin turbo") or any(p["subcategory"] in ("single_turbo", "multi_turbo") for p in self.parts)
        for p in self.parts:
            c = p["compat"]; f = p.get("fit")
            if f:
                w = self.fit_why(f, turbo_any)
                if w: self.incompatible.append((p["name"], w)); continue
                if "layouts" in f and e["layout"] not in f["layouts"]: self.incompatible.append((p["name"], f["why"])); continue
                if "valvetrain" in f and e["vt"] != f["valvetrain"]: self.incompatible.append((p["name"], f["why"])); continue
                if "drivetrain" in f and self.car["drivetrain"].split("-")[0] not in f["drivetrain"]:
                    self.incompatible.append((p["name"], f["why"]))
                    continue
                if "trans" in f and tt not in f["trans"]: self.incompatible.append((p["name"], f["why"])); continue
            if e["layout"] in c.get("excludes_layouts", []): self.incompatible.append((p["name"], f"Doesn't fit {e['layout']} engines")); continue
            lo, hi = c["displacement_l"]
            if e["disp"] and not (lo <= e["disp"] <= hi): self.incompatible.append((p["name"], f"Made for {lo:g}-{hi:g}L engines; this engine is {e['disp']:g}L")); continue
            if c["layouts"] != "any" and e["layout"] not in c["layouts"]: self.incompatible.append((p["name"], f"Made for {' / '.join(c['layouts'])} engines")); continue
            a = c["aspiration"]
            if a != "any":
                a = a if isinstance(a, list) else [a]
                boost_kw = any(x in ("Turbo",) for x in a)
                ok = (e["asp"] in a) or (self.boosted_final and boost_kw) or (e["asp"] == "Sequential twin turbo" and "Twin turbo" in a)
                if a == ["NA"] and self.boosted_final: self.warnings.append(f"{p['name']} is an NA part on a boosted engine (little benefit)")
                elif not ok and a != ["NA"]: self.incompatible.append((p["name"], "Needs a boosted engine (turbo or supercharger); this engine is NA" if set(a) & {"Turbo", "Supercharged", "Single turbo"} and e["asp"] == "NA" else f"Made for {' / '.join(a)} engines; this engine is {e['asp']}"))
        bad = {n for n, _ in self.incompatible}
        self.parts = [p for p in self.parts if p["name"] not in bad]
        self.by_cat = {}
        for p in self.parts: self.by_cat.setdefault(p["subcategory"], []).append(p)
        self._check_needs()

    def _check_needs(self):
        """Parts that install but do nothing on this build."""
        self.unused = []
        turbo_kit = self.by_cat.get("single_turbo") or self.by_cat.get("multi_turbo")
        sc = self.by_cat.get("supercharger_kit")
        has = {"turbo": bool(turbo_kit) or self.eng["asp"] in ("Single turbo", "Twin turbo", "Sequential twin turbo"),
               "supercharger": bool(sc), "centrifugal": bool(sc) and sc[-1]["charger_type"].startswith("centrifugal"),
               "pd_blower": bool(sc) and not sc[-1]["charger_type"].startswith("centrifugal"), "boost": self.boosted_final,
               "nitrous": bool(self.by_cat.get("nitrous_system"))}
        # hard needs: accessories without their power adder are not compatible and are ignored
        hard = [p for p in self.parts if p.get("needs", {}).get("hard") and not any(has[k] for k in p["needs"]["any_of"])]
        if hard:
            self.incompatible += [(p["name"], p["needs"]["why"]) for p in hard]
            gone = {p["name"] for p in hard}
            self.parts = [p for p in self.parts if p["name"] not in gone]
            self.by_cat = {}
            for p in self.parts: self.by_cat.setdefault(p["subcategory"], []).append(p)
        for p in self.parts:
            n = p.get("needs")
            if n and not n.get("hard") and not any(has[k] for k in n["any_of"]): self.unused.append((p["name"], n["why"]))
        ft = self.car.get("factory_tier", 0)
        for p in self.parts:
            sub = p["subcategory"]
            if sub == "tire" and p["stats"].get("grip_mult", 1.0) <= FACTORY_GRIP[ft] and ft > 0:
                self.unused.append((p["name"], "No more grip than the factory tires on this car")); continue
            if (sub in BASE_FULL and p["tier"] <= ft) or (sub in BASE_EXH and p["tier"] <= ft - 2):
                self.unused.append((p["name"], f"The factory {p['type_label'].lower()} on this car is already as good (factory tier {ft})"))
        if sc and turbo_kit: self.unused.append((sc[-1]["name"], "Only one power adder works at a time; the turbo is being used"))
        for n, why in self.unused: self.warnings.append(f"{n}: {why} (no effect)")
        if sc and self.drive_mult() > 1.25: self.warnings.append(f"Belt slip risk: the pulleys spin the blower {round((self.drive_mult() - 1) * 100)}% faster, past the belt's limit (about 25%)")

    def drive_mult(self):
        """Blower speed multiplier: blower pulley x crank pulley (any belt-driven blower) x step-up gears (centrifugal only)."""
        sc = self.by_cat.get("supercharger_kit"); m = 1.0
        if not sc: return m
        for s in ("blower_pulley", "crank_pulley"):
            x = self.one(s)
            if x: m *= x["stats"].get("drive_mult", 1.0)
        gr = self.one("drive_ratio_gears")
        if gr and sc[-1]["charger_type"].startswith("centrifugal"): m *= gr["stats"].get("drive_mult", 1.0)
        return m
    def perk(self, key):
        """Sum of a secondary effect from fitted parts that are actually doing something."""
        un = {n for n, _ in getattr(self, "unused", [])}
        return sum(p["stats"].get(key, 0) for p in self.parts if p["name"] not in un)
    def unlocks(self):
        ecu = self.one("ecu"); return set(ecu["unlocks"]) if ecu else set()
    def _gate_tune(self):
        """Settings the fitted ECU can't change fall back to stock and are reported."""
        u = self.unlocks(); d = default_tune(); self.locked = []
        for k, f in TUNE_FEATURE.items():
            if self.tune.get(k) != d.get(k) and f not in u:
                self.locked.append((k, FEATURES[f]["label"])); self.tune[k] = d[k]
        for k, lab in self.locked: self.warnings.append(f"{lab} is locked on this ECU (setting ignored)")
    def pct(self, p):
        """Percent gain a part gives this engine. Intake parts are rated in hp on a ~300 hp engine."""
        st = p["stats"]
        if "gain_hp" in st:
            # NA engines respond less to intake and exhaust parts than boosted ones
            na_k = 0.6 if (not self.boosted_final and p["subcategory"] in self.BREATH_GROUPS[0] + self.BREATH_GROUPS[1]) else 1.0
            # most parts gain more on bigger engines; gain_scale "inverse" parts (e.g. header dumps) help small engines most
            sc = clamp(math.sqrt(300 / self.eng["hp"]), 0.25, 1.6) if st.get("gain_scale") == "inverse" else clamp(math.sqrt(self.eng["hp"] / 300), 0.5, 1.6)
            return st["gain_hp"] * na_k * sc / self.eng["hp"] * 100
        return st.get("hp_pct", 0)

    BREATH_GROUPS = (("air_intake", "air_filter", "throttle_body", "intake_manifold"), ("header", "downpipe", "exhaust_system", "muffler", "catalytic"),
                     ("camshaft", "cylinder_head", "pistons", "overbore_kit", "rotary_port_apex", "apex_seals"), ("ecu", "ignition", "flywheel"))
    def breathing_pct(self, subs):
        """Bolt-ons overlap: in each group the biggest gain counts fully, the next 35%, then 20%, 10%, 5%."""
        tot = 0.0
        for grp in self.BREATH_GROUPS:
            g = sorted((self.pct(p) for p in self.parts if p["subcategory"] in grp and p["subcategory"] in subs and self.live(p)), reverse=True)
            tot += sum(v * w for v, w in zip(g, (1.0, 0.35, 0.2, 0.1, 0.05, 0.05)))
        return tot

    # ----- stock engine curve -----
    def red(self):
        r = self.eng["redline"] + self.sumstat("redline_delta_rpm")
        ecu = self.one("ecu")
        cap = max(self.eng["redline"], ecu["stats"]["max_rpm_unlock"]) if ecu else self.eng["redline"]
        return min(r, cap)
    def stock_boost(self, r):
        sb = self.eng["sb"]
        return sb * smooth((r - 2200) / 1500) if sb else 0.0
    def base_curve(self, rpms):
        """NA-equivalent torque shape scaled so the unmodified engine hits its factory hp at peak.
        Parts that raise the rev limit (cams, springs, ECU) carry the curve higher: the torque peak moves up
        a little and the fall-off starts later, so the extra revs make real power."""
        red0 = self.eng["redline"]; delta = max(0.0, self.red() - red0)
        def shp(r, dl):
            v = 0.62 + 0.38 * math.exp(-((r - (0.62 * red0 + 0.35 * dl)) / (0.45 * red0)) ** 2)
            end = red0 + 0.7 * dl
            return v * dens(self.stock_boost(r), REF_IC_EFF) * (1 if r <= end else max(0.2, 1 - (r - end) / 1500))
        pk = max(shp(r, 0) * r / 5252 for r in rpms if r <= red0)
        k = self.eng["hp"] / pk
        # NA-equivalent: divide stock boost gain back out
        return {r: shp(r, delta) * k / dens(self.stock_boost(r), REF_IC_EFF) for r in rpms}

    # ----- forced induction -----
    def boost_model(self, red):
        fp = self.fi_part()
        e = self.eng
        if not fp:
            if e["asp"] not in TURBO_ASP: return None
            # factory turbo: same spool shape as the stock curve, scaled to the boost target, so stock output is unchanged
            sb, mx, tp, r0 = e["sb"], e["sb_max"], e["sb_taper"], e["redline"]
            avail = lambda r: mx - (mx - tp) * clamp((r - 0.7 * r0) / (0.3 * r0), 0, 1)   # a maxed factory turbo fades toward redline
            return dict(kind="turbo", factory=True, shape=lambda r: smooth((r - 2200) / 1500), avail=avail, pot=lambda r: avail(r) * smooth((r - 2200) / 1500),
                        max=mx, default=sb, cap_hp=e["hp"] * FACTORY_TURBO_FLOW_X, eff=None, fit="factory", spool=2200, mult=1)
        st = fp["stats"]
        if fp["subcategory"] in ("single_turbo", "multi_turbo"):
            band = next((b for b in fp["engine_fit"] if b["displacement_band_l"][0] <= e["disp"] < b["displacement_band_l"][1]), fp["engine_fit"][-1] if e["disp"] >= 9 else fp["engine_fit"][0])
            lm = TURBO_LAYOUT_MODS.get(e["layout"], {"spool": 1, "peak": 1})
            tm = self.one("turbo_manifold"); dp = self.one("downpipe")
            shift = (tm["stats"].get("spool_shift_pct", 0) if tm else 0) + (dp["stats"].get("spool_shift_pct", 0) if dp else 0) + self.perk("spool_pct")
            ic = self.one("intercooler"); lag = ic["stats"].get("spool_lag_add", 0) if ic else 0
            spool = band["spool_rpm"] * lm["spool"] * (1 + shift / 100) * (1 + lag / 400)
            peak = min(band["peak_boost_psi"], st["boost_psi_max"])
            full = spool * 1.35
            def pot(r):
                b = peak * smooth((r - spool) / (full - spool))
                fo = band["boost_falloff_rpm"]
                if r > fo: b *= 1 - (0.5 if band["fit"] == "choked" else 0.2) * clamp((r - fo) / max(500, red - fo), 0, 1)
                return b
            return dict(kind="turbo", pot=pot, max=peak, cap_hp=e["hp"] + st["rated_gain_hp"], eff=st["efficiency"], fit=band["fit"], spool=spool, mult=band["peak_hp_mult"] * lm["peak"])
        # supercharger
        kit = fp; dm = self.drive_mult()
        psi = kit["stats"]["boost_psi_ref"] * dm ** 1.1        # smaller pulleys / step-up gears spin the blower faster
        typ = kit["charger_type"]; maxp = kit["stats"]["boost_psi_max"]
        psi = min(psi, maxp)                                   # ...but the blower's size sets the ceiling
        def pot(r):
            if typ.startswith("centrifugal"): return psi * clamp((r / (0.9 * red)) ** 2, 0, 1)
            if typ == "drag_blower": return psi * min(1, (r / 1500) ** 0.4)
            return psi * min(1, (r / 1800) ** 0.5)
        hpcap = e["hp"] + kit["stats"]["rated_gain_hp"]
        return dict(kind="sc", pot=pot, max=psi, cap_hp=hpcap, eff=kit["stats"]["efficiency"], par=kit["stats"]["parasitic_loss_pct"] * dm * dm, fit="n/a", spool=0, mult=1)

    # ----- the run -----
    def dyno(self):
        e, t = self.eng, self.tune
        red = self.red(); stock_hp = e["hp"]; stock_boost_peak = e["sb"]
        rpms = list(range(1500, int(red) + 1, 250))
        base = self.base_curve(rpms)
        fi = self.boost_model(red)
        ecu = self.one("ecu"); ecu_tier = ecu["ecu_tier"] if ecu else 0
        ic_part = self.one("intercooler")
        # intercoolers add no power: every boosted build cools at REF_IC_EFF until it goes past its intercooler's rating
        ic_rated = ic_part["stats"].get("rated_hp", stock_hp * 1.35) if ic_part else stock_hp * 1.35
        ic_psi = ic_part["stats"].get("boost_support_psi", stock_boost_peak + 6) if ic_part else stock_boost_peak + 6
        pdrop = ic_part["stats"]["pressure_drop_psi"] if ic_part else 0.0
        meth = self.one("methanol_system")
        if meth and not self.live(meth): meth = None          # a no-effect part gives no perks
        meth_det = meth["stats"]["detonation_margin"] if meth else 0
        # --- NA-style breathing mods ---
        na_subs = ("camshaft", "cylinder_head", "intake_manifold", "throttle_body", "air_intake", "air_filter", "header", "exhaust_system", "muffler", "catalytic", "downpipe",
                   "ignition", "overbore_kit", "flywheel", "ecu", "pistons", "rotary_port_apex", "apex_seals")
        pct = self.breathing_pct(na_subs)
        if meth and self.boosted_final: pct += self.pct(meth)
        pct_eff = 35 * (1 - math.exp(-max(pct, 0) / 35))
        stroke_pct = sum(p["stats"].get("tq_pct", 0) for p in self.parts if p["subcategory"] == "crankshaft") * 0.9
        bias = {k: sum(p["curve_bias"][k] for p in self.parts if p["subcategory"] in na_subs + ("crankshaft",) and self.live(p)) for k in ("low", "mid", "top")}
        # curve bias only reshapes the curve (where in the rev range the gain shows up); it is scaled down and capped so it can't stack into extra peak power
        bias = {k: clamp(v * 0.35, -5, 3) for k, v in bias.items()}
        bias_at = lambda r: interp({0.25: bias["low"], 0.6: bias["mid"], 0.9: bias["top"]}, r / red) / 100
        # --- stage capacities, in hp-equivalent at peak flow ---
        boosted_stock = e["asp"] != "NA"
        air_base = stock_hp * (1.4 if boosted_stock else 1.9)       # stock intake/exhaust flow more than stock power
        intake_pct = sum(self.pct(p) for p in self.parts if self.live(p) and p["subcategory"] in ("air_intake", "air_filter", "throttle_body", "intake_manifold"))
        exh_pct = sum(self.pct(p) for p in self.parts if self.live(p) and p["subcategory"] in ("header", "exhaust_system", "downpipe", "muffler", "catalytic"))
        intake_cap = air_base * (1 + intake_pct / 100 * 3.5)
        exhaust_cap = air_base * (1 + exh_pct / 100 * 3.5)
        comp_cap = fi["cap_hp"] if fi else float("inf")
        air_cap = min(comp_cap, intake_cap, exhaust_cap)
        dp = self.one("downpipe")
        turbo_now = (fi and fi["kind"] == "turbo") or (not fi and e["asp"] in ("Single turbo", "Twin turbo", "Sequential twin turbo"))
        dp_cap = max(dp["stats"].get("rated_hp", 1e9), air_base) if (dp and turbo_now) else float("inf")   # a small downpipe chokes a big turbo
        air_cap = min(air_cap, dp_cap)
        # fuel
        inj = self.one("injectors"); pump = self.one("fuel_pump"); ftk = self.one("fuel_type_kit")
        # real-world sizing: hp = lb/hr x duty / BSFC x cylinders (BSFC by how the build is fed air)
        sc_build = (fi and fi["kind"] == "sc") or (not fi and e["asp"] == "Supercharged")
        bsfc = 0.50 if not self.boosted_final else (0.65 if sc_build else 0.60)
        inj_n = e["cyl"] * 2 if is_rotary(e["layout"]) else e["cyl"]     # rotaries run two injectors per rotor
        inj_hp = (inj["stats"]["flow_cc_min"] / 10.5 * 0.85 / bsfc * inj_n) if inj else 0
        pump_hp = (pump["stats"]["flow_lph"] * 1.63 * 0.75 / bsfc) if pump else 0
        stock_fuel = stock_hp * (1.15 if boosted_stock else 1.3)
        penalty = 1.0; octane = t["octane"]
        if ftk:
            nm = ftk["name"]; octane = max(octane, ftk["stats"]["octane_equiv"])
            penalty = ftk["stats"].get("fuel_mult") or (1.12 if "E30" in nm else 1.20 if "E50" in nm else 1.30 if "E85" in nm else 2.2 if "Methanol" in nm else 1.0)
        fuel_cap = min(max(stock_fuel, inj_hp), max(stock_fuel, pump_hp)) / penalty * (1 + self.perk("fuel_cap_pct") / 100)
        # ECU
        ecu_cap = stock_hp * (1.12 + 0.30 * ecu_tier)
        # mechanical: weakest of crank/rods/pistons/block, each stock unless upgraded
        mech = []
        for s in (("apex_seals",) if is_rotary(e["layout"]) else ("crankshaft", "connecting_rods", "pistons", "block_upgrade")):
            l = self.by_cat.get(s)
            mech.append(max(e["limit"], max(p["stats"]["durability_hp_limit"] for p in l)) if l else e["limit"])
        mech_limit = min(mech)
        # drivetrain torque capacity: weakest of clutch/trans/diff/axles
        stock_tq_cap = self.car["factory_torque_lbft"] * 1.6      # the car's own drivetrain, also after an engine swap
        comps = []
        for s in ("clutch", "transmission", "differential", "axles_driveshaft"):
            l = self.by_cat.get(s)
            comps.append(max(stock_tq_cap, max(p["stats"]["torque_capacity_lbft"] for p in l)) if l else stock_tq_cap)
        drv_cap = min(comps)
        # --- boost controls ---
        wg = self.one("wastegate"); bc = self.one("boost_controller")
        if fi and fi["kind"] == "turbo":
            spring = max(stock_boost_peak, 6) + 3
            ecu_ctl = stock_boost_peak + 3 + 5 * ecu_tier if ecu_tier < 3 else 99
            hw = spring + (4 + wg["stats"]["boost_control"] * 0.4 if wg else 0)
            if bc: hw = max(hw, stock_boost_peak + 3 + bc["stats"]["boost_psi_adjust_range"] + (8 if bc["tier"] >= 3 else 0))
            ctrl_cap = max(hw if (wg or bc) else spring, ecu_ctl if ecu_tier else 0)
            creep = clamp((fi["cap_hp"] / wg["stats"]["gate_flow_hp"] - 1) * 8, 0, 10) if (wg and wg["stats"].get("gate_flow_hp")) else 0.0   # gate too small: boost creeps
        else:
            ctrl_cap = 99; creep = 0.0
        tgt = t["boost_psi"]
        if tgt is None and fi: tgt = fi["default"] if "default" in fi else fi["max"] * (0.85 if fi["kind"] == "turbo" else 1.0)
        # --- per-rpm potential ---
        def potential(ic_eff):
            pts = []
            for r in rpms:
                if fi and fi.get("factory"): b = min(fi["avail"](r), tgt + creep, ctrl_cap + creep) * fi["shape"](r)
                else: b = min(fi["pot"](r), tgt + creep, ctrl_cap + creep) if fi else self.stock_boost(r)
                b = max(0.0, b - 0.5 * pdrop * (b / 20))
                d_new = dens(b, ic_eff if b > 0 else 0)
                tq = base[r] * (1 + pct_eff / 100 + stroke_pct / 100) * (1 + bias_at(r)) * d_new
                if r > e["redline"] + 500 and not any(p["stats"].get("redline_delta_rpm") for p in self.parts): tq *= 0.9
                pts.append(dict(r=r, boost=b, hp_pot=tq * r / 5252))
            return pts
        pts = potential(REF_IC_EFF)
        boost_pk = max(p["boost"] for p in pts)
        ic_load = max(min(max(p["hp_pot"] for p in pts), air_cap, fuel_cap, ecu_cap) / ic_rated, boost_pk / ic_psi) if boost_pk > 0 else 0.0
        ic_eff = REF_IC_EFF * math.exp(-1.2 * max(0.0, ic_load - 1))   # past the rating the charge heats up
        if ic_eff != REF_IC_EFF: pts = potential(ic_eff)
        peak_pot = max(p["hp_pot"] for p in pts)
        boost_pk = max(p["boost"] for p in pts)
        # --- knock ---
        comp_delta = sum(p["stats"].get("compression_delta", 0) for p in self.parts if p["subcategory"] == "pistons" and self.live(p))
        # each factory calibration is knock-safe at its own stock boost: measure boost against the old 11-12 psi reference
        kb = max(0.0, boost_pk - (e["sb"] - STOCK_BOOST.get(e["asp"], 0.0)))
        knock_idx = 0.35 * kb + 1.1 * comp_delta + max(0, t["timing_offset_deg"])
        margin = 4.0 + (octane - 93) * 0.25 + 6 * (ic_eff if boost_pk > 0 else 0.5) + 1.2 * meth_det \
                 + 0.5 * sum(p["stats"].get("detonation_margin", 0) for p in self.by_cat.get("ignition", []) if self.live(p)) + 0.5 * ecu_tier
        if ftk: margin += ftk["stats"]["charge_cooling"] * 0.6
        margin += self.perk("knock_margin")
        k0 = 0.35 * kb + 1.1 * comp_delta
        # --- live EFI: fuel table (% fuel trim) and spark table (degrees) across 8 rpm cells ---
        fuel_trim = t.get("fuel_trim") or [0] * 8; spark = t.get("timing_map") or [0] * 8
        def cell(tab, r):
            u = clamp((r - 1500) / max(1, red - 1500) * 7, 0, 7); i = min(6, int(u)); f = u - i
            return tab[i] + (tab[i + 1] - tab[i]) * f
        boosted_now = self.boosted_final
        best_afr = 11.8 if boosted_now else 12.8                       # best-power AFR (gasoline scale)
        base_afr = best_afr - (0.8 if boosted_now else 0.5)             # stock tunes run a little rich for safety
        mbt = 2.5 if boosted_now else 3.5                               # degrees of advance a stock tune leaves on the table
        def f_afr(a):
            d = a - best_afr
            return 1 - 0.03 * d * d if d <= 0 else (1 + 0.006 * d if d <= 0.5 else 1.003 - 0.04 * (d - 0.5) ** 2)
        f_afr_base = f_afr(base_afr)
        def f_spark(a, m):
            # advance gains up to this rpm's sweet spot m, then fades
            if a <= 0: return 1 + 0.008 * a
            g = 0.008 * min(a, m) * (1 - 0.15 * min(a, m) / max(m, 0.5))
            return 1 + g - 0.0015 * max(0.0, a - m) ** 2
        retard = max(0.0, knock_idx - margin) * 1.2
        knock_f = 1 - 0.012 * retard
        # --- heat ---
        rad = self.best("radiator", "cooling", default=0); oil = self.best("oil_cooler", "cooling", default=0); fan = self.best("fan", "cooling", default=0)
        sup = sum(p["stats"].get("cooling", 0) for p in self.by_cat.get("cooling_support", []))
        cool_cap = max(stock_hp * 1.6, rad * 75) + oil * 20 + fan * 15 + sup * 12
        def soft(p, cap, keep): return p if p <= cap else cap + keep * (p - cap)
        lean_keep = 0.10 if t["protect"] else 0.6
        _pre = soft(soft(soft(peak_pot, air_cap, 0.25), fuel_cap, lean_keep), ecu_cap, 0.20)
        heat_dem = _pre * (1 + boost_pk / 60 * (1 - 0.5 * ic_eff))
        heat_f = 1.0 if heat_dem <= cool_cap else clamp(1 - 0.25 * (1 - cool_cap / heat_dem), 0.8, 1.0)
        out = []; rf = lambda r: clamp(r / (0.85 * e["redline"]), 0.25, 1.0)   # stock redline, so raising the rev limit never shrinks the caps
        max_retard = 0.0; lean_pts = []
        nit = self.one("nitrous_system"); nos_lean = False
        if nit and t.get("nitrous_on"):
            ctl = self.one("nitrous_controller")
            shot = nit["stats"]["hp_add"] * (1 + self.perk("nitrous_bonus_pct") / 100) * (1.0 if (ctl and ctl["stats"].get("timing_retard_auto")) else 0.95)
        tq_pk = max(q["hp_pot"] / q["r"] for q in pts)
        for q in pts:
            r = q["r"]; k = rf(r); p = q["hp_pot"]
            p = soft(p, air_cap * k, 0.25)
            trim = cell(fuel_trim, r); afr_cmd = base_afr / (1 + trim / 100)
            cap_f = fuel_cap * k * (afr_cmd / base_afr)                 # running richer burns more fuel per hp
            afr = afr_cmd * max(1.0, p / cap_f)                          # injectors maxed out: the mixture goes lean
            duty = min(100.0, 85 * p / cap_f)
            p = soft(p, cap_f, lean_keep)
            p = soft(p, ecu_cap * k, 0.20)
            par = 0.0
            if fi and fi["kind"] == "sc": par = fi["par"] / 100 * p * clamp(q["boost"] / max(1, fi["max"]), 0.3, 1.0)
            adv = t["timing_offset_deg"] + cell(spark, r)
            lean_knock = max(0.0, afr - best_afr - 0.3) * 2.0
            tqn = (q["hp_pot"] / r) / tq_pk                              # knock is most likely near peak torque
            k0r = k0 * (0.8 + 0.3 * tqn) if adv > 0 else k0
            ret = max(0.0, k0r + max(0.0, adv) * (0.7 + 0.5 * tqn) + lean_knock - margin) * 1.2
            max_retard = max(max_retard, ret)
            if afr > best_afr + 0.8: lean_pts.append((r, afr))
            mbt_r = mbt * (0.55 + 0.9 * r / red)                         # best timing climbs with rpm
            hp = (p - par) * (1 - 0.012 * ret) * heat_f * f_spark(adv, mbt_r) * f_afr(afr) / f_afr_base
            base_adv = 28 if not boosted_now else max(10, 22 - 0.4 * q["boost"])
            egt = 1250 + 9 * q["boost"] + 140 * max(0.0, afr - best_afr) - 35 * max(0.0, best_afr - afr) + 6 * adv + 20 * ret
            efi = dict(afr=round(afr, 2), duty=round(duty, 1), timing=round(base_adv + adv - ret, 1), knock=round(ret, 1), egt=round(egt))
            nos = 0.0
            if nit and t.get("nitrous_on"):
                nos = shot
                if nit["stats"].get("dry"):                                  # a dry kit adds its fuel through the injectors
                    head = max(0.0, cap_f - p)
                    if nos > head: nos = head + 0.5 * (nos - head); nos_lean = True
                hp += nos
            out.append(dict(r=r, hp=hp, tq=hp * 5252 / r, boost=q["boost"], pot=q["hp_pot"], nos=nos, **efi))
        retard = max_retard; knock_f = 1 - 0.012 * retard
        pk = max(out, key=lambda x: x["hp"]); pt = max(out, key=lambda x: x["tq"])
        slip_f = 1.0 if pt["tq"] <= drv_cap else clamp(drv_cap / pt["tq"], 0.5, 1.0) ** 0.8
        # --- bottleneck scores (1.0 = not limiting) ---
        notes = {"airflow": round(min(1.0, air_cap / peak_pot), 3), "fuel": round(min(1.0, fuel_cap / peak_pot), 3), "tune": round(min(1.0, ecu_cap / peak_pot), 3),
                 "heat": round(min(1.0, cool_cap / heat_dem), 3), "internals": round(min(1.0, mech_limit / pk["hp"]), 3), "drivetrain": round(min(1.0, drv_cap / pt["tq"]), 3),
                 "knock_retard_deg": round(retard, 1)}
        weakest = min((v, k) for k, v in notes.items() if k != "knock_retard_deg")
        break_risk = clamp((pk["hp"] / mech_limit - 1.05) * 3, 0, 1) * clamp(1 - self.perk("reliability_pct") / 100, 0.25, 1)
        flags = []
        if fuel_cap < peak_pot * 0.95 and peak_pot > stock_hp * 1.1: flags.append("LEAN under boost" if not t["protect"] else "FUEL limit (ECU cutting power)")
        if retard > 3: flags.append(f"KNOCK retard {retard:.1f} deg")
        if lean_pts: flags.append(f"LEAN AFR {max(a for _, a in lean_pts):.1f} near {lean_pts[0][0]} rpm")
        if break_risk > 0: flags.append(f"ENGINE OVER LIMIT (risk {break_risk:.0%} per run)")
        if slip_f < 1: flags.append("CLUTCH/DRIVETRAIN slipping")
        if heat_f < 1: flags.append("HEAT SOAK")
        if ecu_cap < peak_pot * 0.95 and peak_pot > stock_hp * 1.1: flags.append("ECU cannot control this power")
        if air_cap < peak_pot * 0.95 and peak_pot > stock_hp * 1.1: flags.append("AIRFLOW restriction")
        if ic_load > 1: flags.append(f"INTERCOOLER undersized (rated {ic_part['stats']['rated_hp']} hp / {ic_part['stats']['boost_support_psi']} psi)" if ic_part else "NO INTERCOOLER: charge heat is costing power")
        if dp_cap < peak_pot * 0.95 and dp_cap < 1e8: flags.append(f"DOWNPIPE too small (rated {dp['stats']['rated_hp']} hp)")
        if creep > 0.5: flags.append(f"BOOST CREEP +{creep:.1f} psi (wastegate too small)")
        if nos_lean: flags.append("LEAN on nitrous (dry kit needs bigger injectors)")
        return dict(curve=out, peak_hp=pk["hp"], peak_hp_rpm=pk["r"], peak_tq=pt["tq"], peak_tq_rpm=pt["r"], peak_boost=boost_pk, redline=red,
                    factors=dict(knock=knock_f, heat=heat_f, drivetrain_slip=slip_f), bottlenecks=notes, weakest=weakest[1],
                    flags=flags, break_risk=break_risk, mech_limit=mech_limit, drv_cap=drv_cap, ic_eff=ic_eff, fit=(fi or {}).get("fit"),
                    caps=dict(air=air_cap, fuel=fuel_cap, ecu=ecu_cap, cooling=cool_cap, mech=mech_limit, drivetrain_tq=drv_cap, peak_pot=peak_pot, heat_dem=heat_dem,
                              intake=intake_cap, exhaust=exhaust_cap, comp=comp_cap if fi else None,
                              inj=max(stock_fuel, inj_hp) / penalty * (1 + self.perk("fuel_cap_pct") / 100), pump=max(stock_fuel, pump_hp) / penalty * (1 + self.perk("fuel_cap_pct") / 100)))

    # ----- weight / traction / quarter mile -----
    def weight(self):
        return self.car["curb_weight_lb"] + self.swap_weight + sum(p["weight_lb"] for p in self.parts)
    def gears(self):
        tr = self.one("transmission")
        if tr: return tr["gear_ratios"], tr["shift_time_ms"] / 1000
        n = int(re.findall(r"\d+", self.car["transmission"] or "6")[0]) if re.findall(r"\d+", self.car["transmission"] or "") else 6
        if n == 1: return [1.0], 0.3
        tab = {4: [2.8, 1.6, 1.0, 0.7], 5: [3.45, 2.0, 1.35, 1.0, 0.78], 6: [3.62, 2.19, 1.54, 1.14, 0.91, 0.74], 7: [3.6, 2.4, 1.7, 1.3, 1.0, 0.82, 0.68],
               8: [4.7, 3.1, 2.1, 1.7, 1.3, 1.0, 0.82, 0.64]}
        t = self.car["transmission"] or ""
        return tab.get(n, tab[6]), (0.12 if "DCT" in t else 0.25)
    def quarter_mile(self, d=None):
        d = d or self.dyno()
        W = self.weight() * 0.4536; m = W; g = 9.81
        gears, shift_t = self.gears()
        shift_t = max(0.04, shift_t + self.perk("shift_ms") / 1000)
        m_acc = max(0.5 * m, m - self.perk("rot_mass_lb") * 0.4536 * 1.5)   # rotating mass counts extra when accelerating
        fd = self.one("final_drive"); final = fd["stats"]["final_drive"] if fd else 3.73
        dr = self.car["drivetrain"].split("-")[0]
        eta = {"RWD": 0.87, "FWD": 0.90, "AWD": 0.82}[dr]
        tire = self.best("tire", "grip_mult", default=FACTORY_GRIP[self.car.get("factory_tier", 0)]); rr = self.best("tire", "rolling_resistance", default=1.0)
        mu = 1.05 * tire
        launch = sum(p["stats"].get("launch_pct", 0) for p in self.parts if self.live(p))
        mu *= 1 + clamp(launch, 0, 60) / 100 * 0.6
        nfrac = {"RWD": 0.56, "FWD": 0.50, "AWD": 1.0}[dr]
        if "Mid" in self.car["drivetrain"] or "Rear" in self.car["drivetrain"]: nfrac = {"RWD": 0.66, "AWD": 1.0}[dr]
        rwheel = 0.33
        curve = {c["r"]: c["tq"] for c in d["curve"]}
        nos_tq = {c["r"]: c.get("nos", 0) * 5252 / c["r"] for c in d["curve"]}
        nit = self.one("nitrous_system"); ctl = self.one("nitrous_controller")
        has_nos = any(v > 0 for v in nos_tq.values())
        def nos_frac(t):
            """Share of the nitrous shot that is on t seconds after launch: a controller ramps it in, stages come in one by one."""
            if ctl: return ctl["stats"]["ramp_start_pct"] / 100 + (1 - ctl["stats"]["ramp_start_pct"] / 100) * clamp(t / ctl["stats"]["ramp_seconds"], 0, 1)
            sh = nit.get("stage_hp") or [nit["stats"]["hp_add"]]
            return sh[min(len(sh) - 1, int(math.floor(t / 0.6)))] / sh[-1]
        rmin, rmax = min(curve), max(curve)
        def tq_at(r, t):
            q = interp(curve, clamp(r, rmin, rmax))
            if has_nos: q -= (1 - nos_frac(t)) * interp(nos_tq, clamp(r, rmin, rmax))
            return q * d["factors"]["drivetrain_slip"] * 1.0
        red = d["redline"] - 150
        shift_rpm = min(self.tune['shift_rpm'] or d['peak_hp_rpm'] + 500, red)
        launch_rpm = self.tune["launch_rpm"] or min(0.65 * red, 5000)
        v = x = t = 0.0; gi = 0; shifting = 0.0; dt = 0.004; sixty = None; ft60 = None; spun = 0
        while x < 1320 * 0.3048 and t < 40:
            wheel_rpm = v / rwheel * 60 / (2 * math.pi)
            eng_rpm = wheel_rpm * gears[gi] * final
            if shifting > 0:
                shifting -= dt; F = 0.0
            else:
                if gi == 0 and eng_rpm < launch_rpm: eng_rpm = launch_rpm
                if eng_rpm >= shift_rpm and gi < len(gears) - 1: gi += 1; shifting = shift_t; F = 0
                else:
                    T = tq_at(eng_rpm, t) * 1.3558
                    F = T * gears[gi] * final * eta / rwheel
                    cap = mu * m * g * nfrac
                    if F > cap: F = cap * 0.97; spun += dt
            drag = 0.5 * 1.2 * 0.65 * v * v + 0.015 * rr * m * g
            v += (F - drag) / m_acc * dt
            v = max(v, 0)
            x += v * dt; t += dt
            if ft60 is None and x >= 60 * 0.3048: ft60 = t
            if sixty is None and v >= 26.82: sixty = t
        return dict(et=t, trap_mph=v * 2.237, sixty_ft=ft60, zero_60=sixty, wheelspin_s=spun, shift_s=shift_t)

    def rating(self, d=None):
        d = d or self.dyno(); w = self.weight(); dr = self.car["drivetrain"]
        trac = {"RWD": 1.0, "FWD": 0.94, "AWD": 1.08}[dr.split("-")[0]] + (0.03 if ("Mid" in dr or "Rear" in dr) else 0)
        grip = self.best("tire", "grip_mult", default=1.0)
        eff = (0.7 * d["peak_hp"] / w * 1000 + 0.3 * d["peak_tq"] / w * 1000) * trac
        x = max(0, (eff - 40) / 190) ** 0.6
        pr = int(clamp(round(100 + x * 899), 100, 999))
        cls = next(c for c, a, b in [("D", 100, 299), ("C", 300, 399), ("B", 400, 499), ("A", 500, 599), ("S", 600, 699), ("R", 700, 799), ("P", 800, 899), ("X", 900, 999)] if a <= pr <= b)
        return pr, cls

    def report(self):
        d = self.dyno(); q = self.quarter_mile(d); pr, cls = self.rating(d)
        return dict(car=self.car["id"], engine=self.eng["name"], weight_lb=round(self.weight()), peak_hp=round(d["peak_hp"]), peak_hp_rpm=d["peak_hp_rpm"],
                    peak_tq=round(d["peak_tq"]), peak_boost=round(d["peak_boost"], 1), et=round(q["et"], 2), trap_mph=round(q["trap_mph"], 1),
                    zero_60=round(q["zero_60"] or 0, 2), shift_s=round(q["shift_s"], 3), break_risk=round(d["break_risk"], 3), rating=pr, cls=cls, bottlenecks=d["bottlenecks"], weakest=d["weakest"], flags=d["flags"],
                    stock_hp=self.eng["hp"], incompatible=self.incompatible, unused=self.unused, locked=self.locked, unlocks=sorted(self.unlocks()), warnings=self.warnings, factors={k: round(v, 3) for k, v in d["factors"].items()})

def run(car, parts=(), engine=None, tune=None):
    return Build(car, parts, engine, tune).report()
