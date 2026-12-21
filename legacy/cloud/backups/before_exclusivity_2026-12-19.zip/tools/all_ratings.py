"""Give every part one clear shop rating: rating = {kind, value, unit, label} plus a plain note.
Kinds: gain (hp added), strength (hp it survives), torque (lb-ft it holds), shot (nitrous hp),
cooling (hp it can cool), fuel (hp it feeds), boost (psi), traction (% grip/launch), weight (lb), tune (ECU access), feature."""
import json, math
P = json.load(open("parts_database.json")); parts = P["parts"]
REF = 300
GAIN_SUBS = ("header", "downpipe", "exhaust_system", "muffler", "catalytic", "camshaft", "cylinder_head", "ignition",
             "overbore_kit", "flywheel", "rotary_port_apex", "pistons", "methanol_system")
# 1) convert remaining percent gains to hp on a ~300 hp engine (sim scales by engine size the same way as intakes)
for p in parts:
    s = p["stats"]
    if p["subcategory"] in GAIN_SUBS and "hp_pct" in s:
        s["gain_hp"] = round(s.pop("hp_pct") * REF / 100 / math.sqrt(1.0))  # 1% on 300 hp = 3 hp
def R(p, kind, value, unit, label, note):
    p["rating"] = {"kind": kind, "value": value, "unit": unit, "label": label}; p["note"] = note
for p in parts:
    s, sub, n = p["stats"], p["subcategory"], p["name"]
    if sub in ("air_intake", "air_filter", "throttle_body", "intake_manifold") or sub in GAIN_SUBS and "gain_hp" in s:
        g = s.get("gain_hp", 0)
        extra = ""
        if sub == "camshaft" and s.get("redline_delta_rpm"): extra = f" Raises the rev limit {s['redline_delta_rpm']} rpm."
        if sub == "pistons": extra = f" Holds {s['durability_hp_limit']} hp. Compression {s['compression_delta']:+}."
        if sub == "cylinder_head": extra = f" Holds {s['durability_hp_limit']} hp."
        if sub == "ignition": extra = f" Adds knock margin."
        if sub == "methanol_system": extra = f" Boosted engines only. Cools intake air {abs(s['charge_temp_delta_f'])}°F and adds knock margin. {s['tank_runtime_min']} min tank."
        if sub in ("downpipe",) and s.get("spool_shift_pct"): extra = f" Spools the turbo {abs(s['spool_shift_pct'])}% sooner."
        if sub == "rotary_port_apex": extra = f" Rotary only. Holds {s['durability_hp_limit']} hp."
        if sub == "overbore_kit": extra = f" Holds {s['durability_hp_limit']} hp."
        if g == 0 and sub == "pistons":
            R(p, "strength", s["durability_hp_limit"], "hp", f"Holds {s['durability_hp_limit']} hp", f"Holds up to {s['durability_hp_limit']} hp before risk of failure. Compression {s['compression_delta']:+}, lower compression takes more boost."); continue
        if g == 0: R(p, "feature", 0, "", "Stock-equivalent", "Replacement part. No power gain."+extra); continue
        R(p, "gain", g, "hp", f"+{g} hp", f"About +{g} hp on a typical 300 hp engine. Smaller engines gain less, bigger ones more. Only counts when this stage is what's holding the car back."+extra)
    elif sub in ("crankshaft", "connecting_rods", "block_upgrade", "bottom_end_support", "valvetrain", "turbo_manifold", "drive_ratio_gears", "cooling_support") and sub not in ("cooling_support",):
        h = s["durability_hp_limit"]; extra = ""
        if s.get("redline_delta_rpm"): extra += f" Raises the rev limit {s['redline_delta_rpm']} rpm."
        if s.get("tq_pct"): extra += f" Stroker: about +{round(s['tq_pct'])}% torque."
        if sub == "turbo_manifold" and s.get("spool_shift_pct"): extra += f" Spool {s['spool_shift_pct']:+}%."
        if sub == "drive_ratio_gears": extra += f" Gear ratio {s['gear_ratio']}:1 spins the centrifugal head faster for more boost."
        R(p, "strength", h, "hp", f"Holds {h} hp", f"Holds up to {h} hp before risk of failure. Your engine is only as strong as its weakest internal part."+extra)
    elif sub in ("clutch", "transmission", "differential", "axles_driveshaft"):
        t = s["torque_capacity_lbft"]; extra = f" Improves launch {s['launch_pct']}%." if s.get("launch_pct") else ""
        if sub == "transmission" and p.get("gear_ratios"): extra += f" {len(p['gear_ratios'])} speeds, {p.get('shift_time_ms')} ms shifts."
        R(p, "torque", t, "lb-ft", f"Holds {t} lb-ft", f"Holds up to {t} lb-ft before it slips or breaks."+extra)
    elif sub == "nitrous_system":
        R(p, "shot", s["hp_add"], "hp", f"+{s['hp_add']} hp shot", f"Adds {s['hp_add']} hp while sprayed. Needs internals rated for {s['durability_hp_limit']} hp. Bottle lasts about {s['bottle_seconds']} seconds of spray.")
    elif sub in ("radiator", "oil_cooler", "fan", "cooling_support"):
        c = s["cooling"]; k = {"radiator": 75, "oil_cooler": 20, "fan": 15, "cooling_support": 12}[sub]
        hp = c * k; base = "Cools up to" if sub == "radiator" else "Adds cooling for about"
        extra = f" Holds {s['durability_hp_limit']} hp." if sub == "cooling_support" else ""
        if sub == "oil_cooler": extra = f" Drops oil temp {abs(s['oil_temp_delta_f'])}°F."
        R(p, "cooling", hp, "hp", f"{'Cools' if sub=='radiator' else '+'}{hp} hp", f"{base} {hp} hp of heat. Stock cooling handles about 1.6x the car's stock power."+extra)
    elif sub == "intercooler":
        eff = s["charge_cooling_eff"]; hp = int(round((300 + (eff - 0.55) / 0.37 * 1700) / 50) * 50)
        s["rated_hp"] = hp
        R(p, "cooling", hp, "hp", f"Rated {hp} hp", f"Sized for about {hp} hp. Cools the charge {round(eff*100)}% (stock is about 55%), which adds power and knock margin. Costs {s['pressure_drop_psi']} psi of boost{', slows spool a little' if s['spool_lag_add'] else ''}.")
    elif sub == "wastegate":
        psi = round(max(11, 6) + 3 + 4 + s["boost_control"] * 0.4, 1)
        R(p, "boost", s["boost_control"], "psi", f"Control {s['boost_control']}", f"Lets a turbo run past its stock spring, about {psi} psi on a typical turbo car without an ECU. A better ECU raises the limit further.")
    elif sub == "boost_controller":
        r = s["boost_psi_adjust_range"]; R(p, "boost", r, "psi", f"+{r} psi range", f"Raises the boost you can run by up to {r} psi over stock control.")
    elif sub in ("blow_off_valve", "sc_accessory"):
        R(p, "feature", s["response"], "", f"Response +{s['response']}", "Improves throttle response between shifts and protects the compressor. No peak power gain.")
    elif sub in ("crank_pulley", "blower_pulley"):
        d = s["pulley_diameter_in"]
        R(p, "boost", d, "in", f"{d} in", f"{'Bigger crank' if sub=='crank_pulley' else 'Smaller blower'} pulley = more boost. Fit both to set the drive ratio (crank ÷ blower). Boost rises about 1.1x faster than the ratio.")
    elif sub == "impeller_turbine":
        g = int(round(min(2500, 45 + (s["hp_ceiling"] - 180) * 0.8875) / 5) * 5); s["rated_gain_hp"] = g
        R(p, "boost", s["boost_psi_max"], "psi", f"{s['boost_psi_max']} psi, up to +{g} hp", f"Centrifugal head unit only. Raises max boost to {s['boost_psi_max']} psi and supports up to +{g} hp over stock.")
    elif sub == "fuel_system":
        R(p, "fuel", s["fuel_stability"], "", f"Stability +{s['fuel_stability']}", "Keeps fuel pressure steady under boost so the injectors deliver their rated flow. Needed on big-power builds.")
    elif sub == "fuel_type_kit":
        mult = 1.12 if "E30" in n else 1.20 if "E50" in n else 1.30 if "E85" in n else 2.2 if "Methanol" in n else 1.0
        R(p, "fuel", s["octane_equiv"], "octane", f"{s['octane_equiv']} octane", f"Runs like {s['octane_equiv']} octane: more timing and boost before knock. Needs {round((mult-1)*100)}% more fuel, so upgrade injectors and pump to match.")
    elif sub == "ecu_support":
        R(p, "feature", s["tuning_headroom_bonus"], "", "Tuning aid", "Tuning aid. Shows live readings in the tuner and makes the tune coach more accurate.")
    elif sub == "suspension":
        R(p, "traction", s["launch_pct"], "%", f"Launch +{s['launch_pct']}%", f"Improves weight transfer and launch traction by about {s['launch_pct']}%.")
    elif sub == "tire":
        g = round((s["grip_mult"] - 1) * 100)
        R(p, "traction", g, "%", f"Grip {g:+}%", f"Grip {g:+}% vs a normal street tire. Rolling drag x{s['rolling_resistance']}.{' Drag strip only.' if p.get('drag_only') else ''}")
    elif sub == "final_drive":
        R(p, "traction", s["final_drive"], ":1", f"{s['final_drive']}:1", f"{s['final_drive']}:1 final drive. Higher numbers launch harder but run out of gear sooner.")
    elif sub in ("wheel", "weight_reduction"):
        w = -p["weight_lb"] if p["weight_lb"] < 0 else 0
        R(p, "weight", w, "lb", f"−{w} lb" if w else "Looks", f"Saves {w} lb, roughly {w/1000:.2f}s off the quarter mile on a 3,000 lb car." if w else "Mostly cosmetic. Small response gain.")
    elif sub in ("ecu",):
        R(p, "tune", len(p["unlocks"]), "features", p["access_level"], p["note"])
    elif sub in ("injectors",):
        h = s["hp_rating"]["gasoline"]["turbo"]
        R(p, "fuel", h["8"], "hp", f"{h['4']} hp 4-cyl / {h['8']} hp V8", p["note"])
    elif sub == "fuel_pump":
        h = s["hp_rating"]["gasoline"]["turbo"]; R(p, "fuel", h, "hp", f"Feeds {h} hp", p["note"])
    elif sub in ("single_turbo", "multi_turbo", "supercharger_kit"):
        g = s["rated_gain_hp"]; R(p, "gain", g, "hp", f"Up to +{g} hp", p["note"])
missing = [p["name"] for p in parts if "rating" not in p]
P["rating_kinds"] = {"gain": "hp added", "strength": "hp it survives", "torque": "lb-ft it holds", "shot": "nitrous hp", "cooling": "hp it can cool",
                     "fuel": "hp it can feed / fuel quality", "boost": "boost control", "traction": "grip or launch", "weight": "lb saved", "tune": "ECU access", "feature": "utility"}
json.dump(P, open("parts_database.json", "w"), indent=1)
import collections
print("parts:", len(parts), "missing rating:", missing)
print(collections.Counter(p["rating"]["kind"] for p in parts))
for sub in ("header", "camshaft", "crankshaft", "clutch", "radiator", "intercooler", "tire", "weight_reduction", "nitrous_system", "wastegate"):
    l = [p for p in parts if p["subcategory"] == sub]; print(sub, "|", l[0]["name"], "→", l[0]["rating"]["label"], "|", l[-1]["name"], "→", l[-1]["rating"]["label"])
