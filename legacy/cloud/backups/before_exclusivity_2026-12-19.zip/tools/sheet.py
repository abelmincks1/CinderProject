import json
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
P=json.load(open('parts_database.json')); parts=P['parts']
S=json.load(open('engine_swaps.json'))
NAMES={"turbo":"Turbos","supercharger":"Superchargers","intake":"Intake","internals":"Engine Internals","rotary":"Rotary","exhaust":"Exhaust","fuel":"Fuel",
 "cooling":"Cooling","intercooler":"Intercoolers","methanol":"Methanol","nitrous":"Nitrous","ecu":"ECU","ignition":"Ignition","drivetrain":"Drivetrain",
 "suspension":"Suspension","tires":"Tires","wheels":"Wheels","weight_reduction":"Weight Reduction"}
BASE=["subcategory","name","brand","tier","rarity","level_req","price","weight_lb"]
def fmt(v):
    if isinstance(v,(list,tuple)): return ", ".join(str(x) for x in v)
    if isinstance(v,dict) and "label" in v: return v["label"]
    if isinstance(v,dict): return ", ".join(f"{k}={x}" for k,x in v.items())
    return v
def hdr(ws,widths=None):
    f=PatternFill("solid",fgColor="1F2937")
    for c in ws[1]: c.font=Font(bold=True,color="FFFFFF"); c.fill=f; c.alignment=Alignment(wrap_text=True,vertical="center")
    for i in range(1,ws.max_column+1):
        w=max((len(str(ws.cell(r,i).value or "")) for r in range(1,min(ws.max_row,60)+1)),default=8)
        ws.column_dimensions[get_column_letter(i)].width=max(9,min(34,w+2))
    ws.freeze_panes="C2"; ws.auto_filter.ref=ws.dimensions; ws.row_dimensions[1].height=32
wb=Workbook(); ov=wb.active; ov.title="Overview"
ov.append(["Sheet","Category","Parts","Subcategories"])
sheets=[]
ov.cell(1,2).value="Group"; ov.cell(1,4).value="Sections and part types"
TL={t["id"]:t["label"] for G in P["catalog_tree"] for sec in G["sections"] for t in sec["types"]}
SL={sec["id"]:sec["label"] for G in P["catalog_tree"] for sec in G["sections"]}
SKIP=("id","category","subcategory","name","brand","tier","rarity","level_req","price","weight_lb","stats","curve_bias","compat","engine_fit","group","section","type_label","note","rating")
for G in P["catalog_tree"]:
    order={t["id"]:(si,ti) for si,sec in enumerate(G["sections"]) for ti,t in enumerate(sec["types"])}
    rows=[p for p in parts if p["group"]==G["id"]]
    rows.sort(key=lambda p:(order[p["subcategory"]],p["tier"],p["price"]))
    sk=[];ek=[]
    for p in rows:
        for k in p["stats"]:
            if k not in sk and k!="hp_rating": sk.append(k)
        for k in p:
            if k not in SKIP and k not in ek: ek.append(k)
    cols=["Section","Part type","Part","Rating","Price","Tier","Rarity","Weight lb","Brand","Note"]+sk+ek+["curve_low","curve_mid","curve_top","compat_aspiration","compat_displacement_l","id"]
    ws=wb.create_sheet(G["label"].replace("&","and")); ws.append(cols)
    for p in rows:
        r=[SL[p["section"]],p["type_label"],p["name"],p["rating"]["label"],p["price"],p["tier"],p["rarity"],p["weight_lb"],p["brand"],p.get("note","")]
        r+=[fmt(p["stats"].get(k)) for k in sk]+[fmt(p.get(k)) for k in ek]
        r+=[p["curve_bias"]["low"],p["curve_bias"]["mid"],p["curve_bias"]["top"],fmt(p["compat"]["aspiration"]),fmt(p["compat"]["displacement_l"]),p["id"]]
        ws.append(r)
    hdr(ws); ws.freeze_panes="D2"; ws.column_dimensions["C"].width=36; ws.column_dimensions["J"].width=60
    ov.append([ws.title,G["label"],len(rows),"; ".join(sec["label"]+": "+", ".join(t["label"] for t in sec["types"]) for sec in G["sections"])])
# turbo fit
ws=wb.create_sheet("Turbo Engine Fit")
ws.append(["turbo","type","engine_band_l","ref_displacement_l","spool_rpm","full_boost_rpm","boost_falloff_rpm","peak_boost_psi","peak_hp_mult","lag_rating","fit"])
for p in sorted([p for p in parts if "engine_fit" in p],key=lambda p:(p["tier"],p["name"])):
    for b in p["engine_fit"]:
        ws.append([p["name"],p["turbo_type"],f'{b["displacement_band_l"][0]}-{b["displacement_band_l"][1]}',b["ref_displacement_l"],b["spool_rpm"],b["full_boost_rpm"],b["boost_falloff_rpm"],b["peak_boost_psi"],b["peak_hp_mult"],b["lag_rating"],b["fit"]])
hdr(ws); ws.freeze_panes="B2"
ov.append(["Turbo Engine Fit","derived","","Spool/boost/hp per engine-size band for every turbo"])
# engines
ws=wb.create_sheet("Engine Swaps")
ek=["game_name","origin","layout","cylinders","displacement_l","aspiration","factory_hp","factory_torque_lbft","hp_per_liter","weight_lb","redline_rpm","native_mount","bay_size","block_limit_hp","tier","rarity","price","swap_base_cost","swap_difficulty","ecu_tier_required","valvetrain","dev_reference","id"]
ws.append(ek)
for e in sorted(S["engines"],key=lambda e:(e["origin"],e["layout"],e["displacement_l"])): ws.append([e[k] for k in ek])
hdr(ws); ws.freeze_panes="B2"
ov.append(["Engine Swaps","swap","%d"%len(S["engines"]),"dev_reference is for development only; remove before shipping"])
ov.append([]); ov.append(["Total parts",len(parts)])
hdr(ov); ov.freeze_panes="A2"; ov.column_dimensions["D"].width=90

# ---- Fuel Ratings: real-world hp each injector set / pump supports ----
fr=wb.create_sheet("Fuel Ratings")
fm=P["fuel_model"] if "fuel_model" in P else json.load(open("parts_database.json"))["fuel_model"]
fr.append(["Injector hp = cc/min / 10.5 x 0.85 duty / BSFC x cylinders. BSFC: NA 0.50, turbo 0.60, supercharged 0.65. E85 needs 1.3x the fuel."]); fr.append([])
for fuel,asp,label in [("gasoline","turbo","Gasoline, turbo"),("gasoline","supercharged","Gasoline, supercharged"),("gasoline","NA","Gasoline, NA"),("e85","turbo","E85, turbo")]:
    fr.append([f"Injectors: {label}"]); fr.append(["Injector set","Price","lb/hr","3 cyl","4 cyl","5 cyl","6 cyl","8 cyl","10 cyl","12 cyl"])
    for p in [x for x in parts if x["subcategory"]=="injectors"]:
        h=p["stats"]["hp_rating"][fuel][asp]
        fr.append([p["name"],p["price"],p["stats"]["flow_lb_hr"]]+[h[c] for c in ("3","4","5","6","8","10","12")])
    fr.append([])
fr.append(["Fuel pumps (whole car)"]); fr.append(["Pump","Price","LPH","Gas NA hp","Gas turbo hp","Gas supercharged hp","E85 turbo hp"])
for p in [x for x in parts if x["subcategory"]=="fuel_pump"]:
    h=p["stats"]["hp_rating"]; fr.append([p["name"],p["price"],p["stats"]["flow_lph"],h["gasoline"]["NA"],h["gasoline"]["turbo"],h["gasoline"]["supercharged"],h["e85"]["turbo"]])
from openpyxl.styles import Font
for row in fr.iter_rows():
    if row[0].value and (str(row[0].value).startswith(("Injectors:","Fuel pumps","Injector set","Pump","Injector hp"))): 
        for c in row: c.font=Font(bold=True)
fr.column_dimensions["A"].width=30
ov.append(["Fuel Ratings","fuel","","HP each injector set supports by cylinder count, aspiration and fuel; pump ratings"])
wb.save("parts_catalog.xlsx"); print([ws.title for ws in wb], len(parts))
