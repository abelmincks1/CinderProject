"""ECU tuning access + rated horsepower gains.
- Each ECU lists the tuning features it unlocks. Stock ECU (none fitted) unlocks nothing.
- Intake parts get gain_hp: what they add on a typical ~300 hp engine with nothing else limiting.
- Turbos/superchargers get rated_gain_hp: the most they can add over stock with full support (45 to 2500 hp)."""
import json
P = json.load(open("parts_database.json")); parts = P["parts"]
FEATURES = {
 "fuel_table":     ("Fuel table (AFR)", "Fuel"),
 "spark_table":    ("Ignition timing table", "Spark"),
 "rev_limit":      ("Rev limiter / shift point", "Basic"),
 "boost_target":   ("Boost target", "Boost"),
 "launch_control": ("Launch rpm (single-step)", "Launch"),
 "ecu_protection": ("Turn off ECU protection", "Basic"),
 "boost_ramps":    ("Boost ramps / boost by gear", "Boost"),
 "two_step":       ("2-step rpm range", "Launch"),
 "flat_shift":     ("Flat-foot shifting", "Launch"),
 "traction_control":("Traction control", "Launch"),
 "transbrake":     ("Transbrake tuning", "Trans"),
 "nitrous_ramps":  ("Nitrous ramps / progressive", "Nitrous"),
 "anti_lag":       ("Anti-lag", "Boost"),
 "flex_fuel":      ("Flex-fuel blending", "Fuel"),
 "gear_timing":    ("Timing by gear", "Spark"),
 "multi_stage_boost":("Multi-stage boost / time-based", "Boost"),
 "data_logging":   ("Data logging", "Basic"),
}
T1 = ["fuel_table", "spark_table", "rev_limit"]
T2 = T1 + ["boost_target", "launch_control"]
T3 = T2 + ["ecu_protection", "boost_ramps", "two_step", "flat_shift", "traction_control"]
T4 = T3 + ["transbrake", "nitrous_ramps", "anti_lag", "flex_fuel"]
T5 = T4 + ["gear_timing", "multi_stage_boost", "data_logging"]
UNLOCKS = {"Stock ECU Reflash": T1, "Piggyback Controller": ["fuel_table", "boost_target"], "Tuned Stock ECU": T2,
           "Plug-In Standalone ECU": T3, "Full Standalone ECU": T4, "Pro Race ECU + Data Logger": T5, "Pro Mod Multi-Map ECU": T5}
ACCESS = {"Stock ECU Reflash": "Unlocked", "Piggyback Controller": "Unlocked", "Tuned Stock ECU": "Unlocked+",
          "Plug-In Standalone ECU": "Standalone", "Full Standalone ECU": "Standalone", "Pro Race ECU + Data Logger": "Race standalone", "Pro Mod Multi-Map ECU": "Race standalone"}
for p in parts:
    if p["subcategory"] == "ecu":
        p["unlocks"] = UNLOCKS[p["name"]]; p["access_level"] = ACCESS[p["name"]]
        p.pop("features", None)
        p["note"] = f"{ACCESS[p['name']]}: unlocks " + ", ".join(FEATURES[f][0] for f in p["unlocks"]) + "."
# intake gains, by subcategory and tier (hp on a ~300 hp engine)
GAIN = {"air_intake": {1: 6, 2: 14, 3: 22, 4: 32, 5: 35}, "air_filter": {1: 2, 2: 4, 3: 6, 4: 8, 5: 10},
        "throttle_body": {1: 3, 2: 6, 3: 10, 4: 15, 5: 20}, "intake_manifold": {1: 8, 2: 15, 3: 25, 4: 40, 5: 55}}
for p in parts:
    g = GAIN.get(p["subcategory"])
    if g:
        base = g[p["tier"]]
        if p["subcategory"] == "air_intake" and p["tier"] == 1 and "Short" in p["name"]: base = 5
        p["stats"].pop("hp_pct", None); p["stats"]["gain_hp"] = base
        p["note"] = f"About +{base} hp on a typical 300 hp engine. Smaller engines gain less, bigger ones more. Only counts if airflow is what's holding the car back."
for p in parts:
    if p["subcategory"] in ("single_turbo", "multi_turbo", "supercharger_kit"):
        g = int(round(min(2500, max(45, 45 + (p["stats"]["hp_ceiling"] - 230) * 0.8875)) / 5) * 5)
        p["stats"]["rated_gain_hp"] = g
        p["note"] = f"Up to +{g} hp over stock with full support (fuel, ECU, internals, cooling, drivetrain). Alone on a stock car it gains little or loses power."
P["tuning_features"] = {k: {"label": v[0], "tab": v[1]} for k, v in FEATURES.items()}
P["tune_setting_feature"] = {"afr_wot": "fuel_table", "timing_offset_deg": "spark_table", "shift_rpm": "rev_limit", "boost_psi": "boost_target",
                             "launch_rpm": "launch_control", "protect": "ecu_protection"}
P["intake_gain_scaling"] = "actual = gain_hp * clamp(sqrt(stock_hp/300), 0.5, 1.6)"
json.dump(P, open("parts_database.json", "w"), indent=1)
fi = sorted([p for p in parts if "rated_gain_hp" in p["stats"]], key=lambda p: p["stats"]["rated_gain_hp"])
print("FI range:", fi[0]["name"], fi[0]["stats"]["rated_gain_hp"], "->", fi[-1]["name"], fi[-1]["stats"]["rated_gain_hp"])
for p in parts:
    if p["subcategory"] == "ecu": print(p["note"])
