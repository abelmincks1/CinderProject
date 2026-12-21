"""Engine-style fit rules.
Hard fit (part can't be used, sim ignores it): p["fit"] = {layouts, valvetrain, trans}
Soft needs (installs but does nothing without another part): p["needs"] = {"any_of": [...], "why": "..."}
Also tags every car with valvetrain (ohv/dohc/rotary/electric) and trans_type (manual/auto/dct/ev)."""
import json
P = json.load(open("parts_database.json")); parts = P["parts"]
CJ = json.load(open("car_database.json")); cars = CJ["cars"]
OHV = {"LT1", "LT4", "LT2", "LS6", "LS7", "302 Z/28", "LS6 454", "6.2 Hellcat", "440 Magnum", "5.0 HO", "302 Boss", "8.4 V10", "3.8 Turbo"}
for c in cars:
    L = c["engine_layout"]
    c["valvetrain"] = "electric" if L == "Electric" else "rotary" if L.startswith("Rotary") else "ohv" if c["engine_code"] in OHV else "dohc"
    t = c["transmission"] or ""
    c["trans_type"] = "ev" if t == "1-speed" else "dct" if "DCT" in t else "auto" if "AT" in t else "manual"
V8ish = ["V8", "V10"]
for p in parts:
    n, sub = p["name"], p["subcategory"]; fit = {}; c = p["compat"]
    if "Rotary (2-rotor)" in c.get("excludes_layouts", []) and "Rotary (3-rotor)" not in c["excludes_layouts"]: c["excludes_layouts"].append("Rotary (3-rotor)")
    # engine style
    if p.get("charger_type") == "drag_blower": fit["layouts"] = V8ish; fit["why"] = "Top-mount drag blowers bolt to a V8 or V10 blower manifold"
    if n in ("Dual-Plane Street Manifold", "Single-Plane Race Manifold", "Tunnel Ram Manifold"): fit["layouts"] = ["V8"]; fit["why"] = "V8-only carb-style manifold"
    if n == "Sheet-Metal Drag Plenum": fit["layouts"] = ["V6", "V8", "V10"]; fit["why"] = "Made for V-engines"
    if "V8 sidepipes" in n: fit["layouts"] = ["V8"]; fit["why"] = "V8 headers"
    if n in ("Equal-Length 4-2-1 Header", "Tri-Y Header"): fit["layouts"] = ["I4", "Flat-4"]; fit["why"] = "4-cylinder header"
    # valvetrain
    vr = p.get("valvetrain_req")
    if n in ("Pro Race Lifters/Pushrods", "Roller Rocker Arms", "Drag Cam (big-lope)"): vr = "ohv"
    if vr: fit["valvetrain"] = vr; fit.setdefault("why", "Pushrod (OHV) engines only" if vr == "ohv" else "Overhead-cam (DOHC) engines only")
    # gearbox
    if sub == "clutch": fit["trans"] = ["auto"] if "Converter" in n else ["manual"]; fit.setdefault("why", "Needs an automatic gearbox" if "Converter" in n else "Needs a manual gearbox")
    if n == "Dual-Clutch Upgrade": fit["trans"] = ["dct"]; fit["why"] = "Needs a dual-clutch gearbox"
    if n in ("Close-Ratio Gear Set", "Drag Gear Set (wide first)"): fit["trans"] = ["manual", "dct"]; fit["why"] = "Gear sets fit manual and dual-clutch boxes"
    if n in ("Built Auto Transmission", "Pro Auto + Transbrake"): p["sets_trans"] = "auto"
    if n == "Dog-Box Sequential": p["sets_trans"] = "manual"
    if fit: p["fit"] = fit
    else: p.pop("fit", None)
    # soft needs
    need = None
    if sub in ("turbo_manifold", "wastegate", "boost_controller", "blow_off_valve"): need = (["turbo"], "Only works with a turbo")
    if sub in ("crank_pulley", "blower_pulley"): need = (["supercharger"], "Only changes boost with a supercharger fitted, and needs both a crank and a blower pulley")
    if sub in ("impeller_turbine", "drive_ratio_gears"): need = (["centrifugal"], "Only works with a centrifugal (head unit) supercharger")
    if sub == "sc_accessory": need = (["supercharger"], "Only works with a supercharger")
    if sub == "intercooler": need = (["boost"], "Does nothing on an engine without boost")
    if sub == "methanol_system": need = (["boost"], "Only adds power on a boosted engine")
    if need: p["needs"] = {"any_of": need[0], "why": need[1]}
    else: p.pop("needs", None)
P["fit_rules"] = {"hard": "fit.layouts / fit.valvetrain / fit.trans: part is ignored and flagged 'won't fit'",
                  "soft": "needs.any_of (turbo, supercharger, centrifugal, boost): part installs but is flagged 'no effect'",
                  "trans_types": ["manual", "auto", "dct", "ev"], "sets_trans": "transmission parts that convert the gearbox type"}
json.dump(P, open("parts_database.json", "w"), indent=1); json.dump(CJ, open("car_database.json", "w"), indent=2)
print("hard rules:", sum("fit" in p for p in parts), "soft rules:", sum("needs" in p for p in parts))
import collections; print(collections.Counter(c["valvetrain"] for c in cars), collections.Counter(c["trans_type"] for c in cars))
