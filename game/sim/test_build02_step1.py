"""Build 02 step 1 regression checks. Run from sim/ with GAME_DATA=../data python3 test_build02_step1.py
Each check matches one numbered finding in the CINDER simulation math audit."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sim_engine import *

bad = []
def check(name, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""))
    if not ok: bad.append(name)

def strongest(car, subs):
    out = []
    for sub in subs:
        fit = [p for p in PARTS.values() if p["subcategory"] == sub and not Build(car, [p["id"]]).incompatible]
        if fit: out.append(max(fit, key=lambda p: p["stats"].get("durability_hp_limit", 0))["id"])
    return out

# Finding 1: internals raise the mechanical limit (piston engines and rotaries)
cam = "chevrolet_camaro_ss_6th_gen_2016"
m0 = Build(cam).dyno()["mech_limit"]
m1 = Build(cam, strongest(cam, ["crankshaft", "connecting_rods", "pistons", "block_upgrade"])).dyno()["mech_limit"]
check("billet internals raise the Camaro SS limit", m1 > m0 * 2, f"{m0:.0f} -> {m1:.0f} hp")
one = Build(cam, strongest(cam, ["connecting_rods"])).dyno()["mech_limit"]
check("one strong part alone does not raise the limit (weakest link)", one == m0, f"rods only: {one:.0f} hp")
fc = "mazda_rx_7_turbo_ii_fc3s_1986"
r0 = Build(fc).dyno()["mech_limit"]; r1 = Build(fc, strongest(fc, ["apex_seals"])).dyno()["mech_limit"]
check("apex seals raise a rotary's limit", r1 > r0, f"{r0:.0f} -> {r1:.0f} hp")

# Finding 4: sequential twin-turbo engines (FD RX-7) take turbo kits and twin-turbo parts
fd = "mazda_rx_7_fd3s_1993"
kits = [p for p in PARTS.values() if p["subcategory"] in ("single_turbo", "multi_turbo")]
blocked = [p["name"] for p in kits if any("Sequential" in w for _, w in Build(fd, [p["id"]]).incompatible)]
check("FD RX-7 is not blocked from any turbo kit by its aspiration", not blocked, ", ".join(blocked[:3]))

# Finding 3: factory-turbo cars respond to boost target, wastegate and controller
sup = "toyota_gr_supra_3_0_a90_2020"; fb = FB["cars"][sup]
s0 = run(sup, ["ECU Unlock / Reflash"]); s1 = run(sup, ["ECU Unlock / Reflash"], tune={"boost_psi": 20})
check("factory turbo runs its own stock boost without a tune", abs(s0["peak_boost"] - fb["stock_psi"]) < 0.05, f"{s0['peak_boost']} psi")
check("factory turbo follows a raised boost target", s1["peak_boost"] > 19 and s1["peak_hp"] > s0["peak_hp"], f"{s1['peak_boost']} psi, {s0['peak_hp']} -> {s1['peak_hp']} hp")
s2 = Build(sup, ["ECU Unlock / Reflash"], tune={"boost_psi": 40}).dyno()
top = s2["curve"][-1]["boost"]
check("factory turbo stops at its max and fades near redline", s2["peak_boost"] <= fb["max_psi"] + 0.05 and top <= fb["taper_psi"] + 1, f"peak {s2['peak_boost']:.1f}, at redline {top:.1f} psi")
bad_stock = [c for c in CARS if abs(run(c)["peak_hp"] - CARS[c]["factory_hp"]) > 0.5]
check("every stock car still makes factory hp with per-engine boost", not bad_stock, ", ".join(bad_stock))
s3 = run(sup, ["Manual Boost Controller"]); s4 = run(sup, ["Manual Boost Controller"], tune={"boost_psi": 15})
check("boost target stays locked on a stock ECU", s4["locked"] and s4["peak_boost"] == s3["peak_boost"], f"{s4['peak_boost']} psi")

# Finding 7: a no-effect part changes nothing
changed = []
for cid in CARS:
    base = Build(cid).dyno()["curve"]
    for p in PARTS.values():
        b = Build(cid, [p["id"]])
        if b.unused and not b.incompatible:
            d = b.dyno()["curve"]
            if max(abs(x["hp"] - y["hp"]) for x, y in zip(base, d)) > 0.01 or max(abs(x["knock"] - y["knock"]) for x, y in zip(base, d)) > 0.01:
                changed.append((cid, p["name"]))
check("no amber (no-effect) part changes any stock car's dyno curve", not changed, f"{len(changed)} pairs, e.g. {changed[:2]}")

# Finding 9: an engine swap keeps the car's own drivetrain strength
mi = "mazda_mx_5_miata_na_1990"
d0 = Build(mi).dyno()["drv_cap"]; d1 = Build(mi, [], "eng_thunder_v8_6_2l_sc_mk2").dyno()
check("Miata drivetrain stays at its own rating after a V8 swap", d1["drv_cap"] == d0 and d1["factors"]["drivetrain_slip"] < 1, f"cap {d0:.0f} lb-ft, slip factor {d1['factors']['drivetrain_slip']:.2f}")

# Finding 14: rotaries count two injectors per rotor
b = Build(fc, ["ID2600-XDS Injectors", "Mechanical Drag Fuel Pump"]); d = b.dyno()
check("rotary injector support uses 4 injectors on a 2-rotor", abs(d["caps"]["inj"] - 2600 / 10.5 * 0.85 / 0.60 * 4) < 1, f"{d['caps']['inj']:.0f} hp")

# Branch 08 handoff: chassis fitment is independent of the installed engine.
for part, drive in [("AWD Torque Splitter", "AWD"), ("Billet 9-Inch Rear End", "RWD")]:
    mismatches = [cid for cid, car in CARS.items() if car["engine_layout"] != "Electric"
                  and bool(Build(cid, [part]).parts) != car["drivetrain"].startswith(drive)]
    check(part + " only fits " + drive, not mismatches, str(mismatches))
check("V8 swap preserves the rear-drive chassis rule",
      not Build(mi, ["AWD Torque Splitter"], "eng_thunder_v8_6_2l_sc_mk2").parts)
check("automatic conversion rejects the manual flywheel",
      bool(Build(cam, ["Transbrake Automatic", "Lightweight Flywheel"]).incompatible))
check("light flywheel changes inertia without adding crank hp",
      Build(cam, ["Lightweight Flywheel"]).dyno()["peak_hp"] == Build(cam).dyno()["peak_hp"])

print("PROBLEMS:", len(bad))
