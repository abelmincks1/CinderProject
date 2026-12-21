"""Real-world fuel ratings for injectors and pumps.
Injector hp = (cc/min / 10.5 lb/hr) x 0.85 duty / BSFC x cylinders
Pump hp     = (lph x 1.63 lb/L gasoline) x 0.75 (flow lost to pressure under boost) / BSFC
BSFC (lb/hp/hr): NA 0.50, turbo 0.60, supercharged 0.65. E85 needs ~1.4x the fuel of gasoline."""
import json
DUTY, CC_PER_LB = 0.85, 10.5
BSFC = {"NA": 0.50, "turbo": 0.60, "supercharged": 0.65}
FUEL = {"gasoline": 1.0, "e85": 1.3}
CYLS = [3, 4, 5, 6, 8, 10, 12]
def inj_hp(cc, cyl, asp="turbo", fuel="gasoline"): return cc / CC_PER_LB * DUTY / (BSFC[asp] * FUEL[fuel]) * cyl
def pump_hp(lph, asp="turbo", fuel="gasoline"): return lph * 1.63 * 0.75 / (BSFC[asp] * FUEL[fuel])
P = json.load(open("parts_database.json"))
for p in P["parts"]:
    s = p["stats"]
    if p["subcategory"] == "injectors":
        cc = s["flow_cc_min"]
        for k in ("hp_support_gas", "hp_support_e85"): s.pop(k, None)
        s["flow_lb_hr"] = round(cc / CC_PER_LB, 1)
        s["hp_rating"] = {f: {a: {str(c): round(inj_hp(cc, c, a, f)) for c in CYLS} for a in BSFC} for f in FUEL}
        p["note"] = f"Rated {s['hp_rating']['gasoline']['turbo']['4']} hp on a turbo 4-cyl, {s['hp_rating']['gasoline']['turbo']['8']} hp on a turbo V8 (gasoline, 85% duty)."
    elif p["subcategory"] == "fuel_pump":
        lph = s["flow_lph"]; s.pop("hp_support_gas", None)
        s["hp_rating"] = {f: {a: round(pump_hp(lph, a, f)) for a in BSFC} for f in FUEL}
        p["note"] = f"Feeds about {s['hp_rating']['gasoline']['turbo']} hp turbo / {s['hp_rating']['gasoline']['NA']} hp NA on gasoline, {s['hp_rating']['e85']['turbo']} hp turbo on E85."
P["fuel_model"] = {"injector_formula": "hp = cc/10.5 * duty / BSFC * cylinders", "pump_formula": "hp = lph*1.63*0.75 / BSFC",
                   "duty_cycle": DUTY, "bsfc": BSFC, "fuel_multiplier": FUEL}
json.dump(P, open("parts_database.json", "w"), indent=1)
for p in P["parts"]:
    if p["subcategory"] in ("injectors", "fuel_pump"): print(p["name"], "|", p["note"])
