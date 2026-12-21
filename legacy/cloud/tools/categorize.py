"""Shop catalog tree: group -> section -> part type (subcategory). Adds group, section, type_label to every part."""
import json
TREE = [
 ("induction", "Induction", [
   ("air_intake", "Air intake", [("air_intake", "Intakes"), ("air_filter", "Air filters"), ("throttle_body", "Throttle bodies"), ("intake_manifold", "Intake manifolds")]),
   ("turbo", "Turbo", [("single_turbo", "Single turbos"), ("multi_turbo", "Twin, sequential & compound turbos"), ("turbo_manifold", "Turbo manifolds"),
                       ("wastegate", "Wastegates"), ("boost_controller", "Boost controllers"), ("blow_off_valve", "Blow-off valves")]),
   ("supercharger", "Supercharger", [("supercharger_kit", "Supercharger kits"), ("crank_pulley", "Crank pulleys"), ("blower_pulley", "Blower pulleys"),
                                     ("impeller_turbine", "Centrifugal impellers"), ("drive_ratio_gears", "Step-up gear sets"), ("sc_accessory", "Blower accessories")]),
   ("charge_cooling", "Intercooling", [("intercooler", "Intercoolers")]),
   ("nitrous", "Nitrous", [("nitrous_system", "Nitrous kits")]),
 ]),
 ("exhaust", "Exhaust", [
   ("exhaust", "Exhaust", [("header", "Headers"), ("downpipe", "Downpipes"), ("catalytic", "Catalytic converters"), ("exhaust_system", "Exhaust systems"), ("muffler", "Mufflers")]),
 ]),
 ("fuel", "Fuel", [
   ("delivery", "Fuel delivery", [("injectors", "Injectors"), ("fuel_pump", "Fuel pumps"), ("fuel_system", "Rails, regulators & lines")]),
   ("fuel_type", "Fuel type", [("fuel_type_kit", "Ethanol & race fuel kits"), ("methanol_system", "Water-methanol injection")]),
 ]),
 ("engine", "Engine", [
   ("top_end", "Top end", [("cylinder_head", "Cylinder heads"), ("camshaft", "Camshafts"), ("valvetrain", "Valvetrain")]),
   ("bottom_end", "Bottom end", [("crankshaft", "Crankshafts"), ("connecting_rods", "Connecting rods"), ("pistons", "Pistons"), ("overbore_kit", "Overbore kits"),
                                 ("block_upgrade", "Blocks"), ("bottom_end_support", "Head gaskets, studs & girdles")]),
   ("rotary", "Rotary", [("rotary_port_apex", "Ports & apex seals")]),
 ]),
 ("electronics", "Electronics", [
   ("engine_management", "Engine management", [("ecu", "ECUs"), ("ecu_support", "Sensors & tune sessions")]),
   ("ignition", "Ignition", [("ignition", "Ignition")]),
 ]),
 ("cooling", "Cooling", [
   ("cooling", "Cooling", [("radiator", "Radiators"), ("oil_cooler", "Oil coolers"), ("fan", "Fans"), ("cooling_support", "Water pumps & oiling")]),
 ]),
 ("drivetrain", "Drivetrain", [
   ("clutch_trans", "Clutch & transmission", [("clutch", "Clutches & converters"), ("flywheel", "Flywheels"), ("transmission", "Transmissions")]),
   ("rear_end", "Rear end", [("final_drive", "Final drive gears"), ("differential", "Differentials"), ("axles_driveshaft", "Axles & driveshafts")]),
 ]),
 ("chassis", "Chassis", [
   ("suspension", "Suspension", [("suspension", "Suspension")]),
   ("weight", "Weight reduction", [("weight_reduction", "Weight reduction")]),
 ]),
 ("wheels_tires", "Wheels & tires", [
   ("tires", "Tires", [("tire", "Tires")]),
   ("wheels", "Wheels", [("wheel", "Wheels")]),
 ]),
]
P = json.load(open("parts_database.json")); parts = P["parts"]
where = {}
for g, gl, secs in TREE:
    for s, sl, types in secs:
        for t, tl in types: where[t] = (g, gl, s, sl, tl)
missing = sorted({p["subcategory"] for p in parts} - set(where))
assert not missing, missing
for p in parts:
    g, gl, s, sl, tl = where[p["subcategory"]]
    p["group"], p["section"], p["type_label"] = g, s, tl
cnt = {}
for p in parts: cnt[p["subcategory"]] = cnt.get(p["subcategory"], 0) + 1
P["catalog_tree"] = [{"id": g, "label": gl, "sections": [{"id": s, "label": sl, "types": [{"id": t, "label": tl, "count": cnt.get(t, 0)} for t, tl in types]} for s, sl, types in secs]} for g, gl, secs in TREE]
json.dump(P, open("parts_database.json", "w"), indent=1)
for G in P["catalog_tree"]:
    print(f"{G['label']} ({sum(t['count'] for s in G['sections'] for t in s['types'])})")
    for s in G["sections"]: print("   ", s["label"] + ":", ", ".join(f"{t['label']} {t['count']}" for t in s["types"]))
