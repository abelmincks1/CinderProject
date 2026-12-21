"""Secondary effects ("perks") for supporting parts. Stored in stats so the sim can use them, and listed in p["perks"] for the shop.
shift_ms: faster shifts (ms, negative = quicker)    spool_pct: turbo spools sooner (negative = sooner)
rot_mass_lb: less rotating mass (acts like weight)   knock_margin: more timing/boost before knock
fuel_cap_pct: steadier fuel delivery, more fuel headroom   reliability_pct: lower chance of breaking parts"""
import json
P = json.load(open("parts_database.json")); parts = P["parts"]
def T(p, table):  # pick by tier 1..5
    return table[min(len(table), p["tier"]) - 1]
for p in parts:
    s, sub, n = p["stats"], p["subcategory"], p["name"]; k = {}
    if sub == "clutch" and "Converter" not in n:
        k["shift_ms"] = {"Stock Clutch": 0, "Stage 1 Organic Clutch": -10, "Stage 2 Ceramic Clutch": -20, "Stage 3 Twin-Disc": -35, "Stage 4 Triple-Disc": -45, "Pro Drag Multi-Disc": -60}.get(n, 0)
    if sub == "clutch" and "Lock-Up" in n: k["shift_ms"] = -20
    if sub == "flywheel": k.update({"Lightweight Flywheel": {"shift_ms": -10, "rot_mass_lb": 6}, "Billet Chromoly Flywheel": {"shift_ms": -15, "rot_mass_lb": 8},
                                    "Aluminum Race Flywheel": {"shift_ms": -25, "rot_mass_lb": 12}}.get(n, {}))
    if sub == "differential": k["reliability_pct"] = T(p, [10, 15, 20, 25, 30])
    if sub == "axles_driveshaft": k["reliability_pct"] = T(p, [15, 20, 30, 35, 40]); k["rot_mass_lb"] = 3 if "Carbon" in n or "Billet" in n else 0
    if sub == "wastegate": k["spool_pct"] = -round(s["boost_control"] * 0.6); k["reliability_pct"] = 5
    if sub == "boost_controller": k["spool_pct"] = -round(2 + s["boost_psi_adjust_range"] / 4)
    if sub == "blow_off_valve": k["shift_ms"] = -5 * s["response"]; k["reliability_pct"] = 5 * s["compressor_surge_protect"]
    if sub == "sc_accessory": k["shift_ms"] = -4 * s["response"]
    if sub == "fuel_system": k["fuel_cap_pct"] = round(2.5 * s["fuel_stability"], 1); k["reliability_pct"] = 3 * s["fuel_stability"]
    if sub == "ecu_support":
        k.update({"Wideband O2 Sensor": {"knock_margin": 0.5, "fuel_cap_pct": 2}, "Boost Gauge + Pressure Sensor": {"reliability_pct": 5},
                  "Knock Sensor Kit": {"knock_margin": 1.5, "reliability_pct": 10}, "Data Logger": {"reliability_pct": 10, "knock_margin": 0.5},
                  "Dyno Tune Session (consumable)": {"knock_margin": 1.0, "fuel_cap_pct": 3}, "Drag Pro Tune Session (consumable)": {"knock_margin": 1.5, "fuel_cap_pct": 5}}.get(n, {}))
    if sub in ("radiator", "oil_cooler", "fan", "cooling_support"): k["reliability_pct"] = T(p, [5, 8, 12, 16, 20])
    if sub == "bottom_end_support": k["reliability_pct"] = T(p, [10, 15, 20, 25, 25])
    if sub == "valvetrain": k["reliability_pct"] = T(p, [5, 8, 10, 12, 15])
    if sub == "wheel": k["rot_mass_lb"] = {0: 0, 1: 4, 2: 7, 3: 10, 4: 14}.get(s.get("response", 0), 0)
    if sub == "ignition": k["knock_margin"] = 0  # ignition already adds knock margin through detonation_margin
    k = {a: b for a, b in k.items() if b}
    for a, b in k.items(): s[a] = b
    TXT = {"shift_ms": lambda v: f"Shifts {abs(v)} ms faster", "spool_pct": lambda v: f"Turbo spools {abs(v)}% sooner", "rot_mass_lb": lambda v: f"−{v} lb rotating mass (quicker to rev and accelerate)",
           "knock_margin": lambda v: f"+{v}° knock margin", "fuel_cap_pct": lambda v: f"+{v}% fuel headroom", "reliability_pct": lambda v: f"{v}% less chance of breakage"}
    perks = [TXT[a](b) for a, b in k.items()]
    if s.get("launch_pct") and sub in ("clutch", "differential", "suspension"): perks.insert(0, f"Launch traction +{s['launch_pct']}%")
    if p.get("gear_ratios") and p.get("shift_time_ms"): perks.append(f"{p['shift_time_ms']} ms shifts")
    if s.get("redline_delta_rpm"): perks.append(f"Rev limit +{s['redline_delta_rpm']} rpm")
    if s.get("detonation_margin") and sub in ("ignition", "methanol_system"): perks.append(f"+{s['detonation_margin']} knock margin")
    if s.get("spool_shift_pct") and s["spool_shift_pct"] < 0 and sub in ("turbo_manifold", "downpipe"): perks.append(f"Turbo spools {abs(s['spool_shift_pct'])}% sooner")
    if perks:
        p["perks"] = perks
        if p["rating"]["kind"] in ("feature", "boost", "torque", "strength", "cooling", "fuel", "traction", "weight") and k:
            p["note"] = p["note"].rstrip(".") + ". Also: " + "; ".join(perks) + "."
    else: p.pop("perks", None)
P["perk_keys"] = {"shift_ms": "added to shift time (ms)", "spool_pct": "turbo spool rpm %", "rot_mass_lb": "rotating mass removed (lb)", "knock_margin": "knock margin (deg)",
                  "fuel_cap_pct": "fuel capacity %", "reliability_pct": "break risk reduced %"}
json.dump(P, open("parts_database.json", "w"), indent=1)
print("parts with perks:", sum("perks" in p for p in parts))
for nm in ("Stage 4 Triple-Disc", "Aluminum Race Flywheel", "WG-66 Dual-Port", "Large-Port Drag BOV", "Knock Sensor Kit", "Carbon Wheel Set", "Billet Pro Mod Driveshaft"):
    p = next(x for x in parts if x["name"] == nm); print(nm, "→", p["perks"])
