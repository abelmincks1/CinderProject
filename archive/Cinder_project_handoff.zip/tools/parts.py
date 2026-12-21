import json, re, math
OUT = "/home/claude/cars"

def slug(s): return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")
RARITY = {1: "common", 2: "uncommon", 3: "rare", 4: "epic", 5: "legendary"}
parts, ids = [], set()

def C(layouts="any", dmin=0.0, dmax=99.0, asp="any", excl=("Rotary (2-rotor)", "Electric")):
    return {"layouts": layouts, "displacement_l": [dmin, dmax], "aspiration": asp, "excludes_layouts": list(excl)}
ANY = C()
ICE_NA = C(asp="NA")
BOOSTED = C(asp=["Single turbo", "Twin turbo", "Sequential twin turbo", "Supercharged", "Turbo"])

def add(cat, sub, name, brand, tier, price, weight=0, stats=None, curve=None, compat=None, extra=None):
    pid = f"{cat}_{slug(name)}"
    assert pid not in ids, pid
    ids.add(pid)
    d = {"id": pid, "category": cat, "subcategory": sub, "name": name, "brand": brand, "tier": tier,
         "rarity": RARITY[tier], "level_req": (tier - 1) * 8 + 1, "price": int(price), "weight_lb": weight,
         "stats": stats or {}, "curve_bias": curve or {"low": 0, "mid": 0, "top": 0}, "compat": compat or ANY}
    if extra: d.update(extra)
    parts.append(d)

B = dict(turbo="Kestrel Turbo Works", sc="Ironbark Blowers", intake="Halcyon Intakes", cam="Redwood Cams",
         exh="Brimstone Exhaust", fuel="Quillon Fuel Systems", cool="Tidewater Cooling", int="Northgate Engineering",
         ecu="Cinder Motorsport", tire="Rook Tire Co.", wt="Featherlight Works", drv="Valkyr Drivetrain",
         meth="Mistral Injection", wheel="Halcyon Wheels", susp="Ironbark Suspension")

# ======================= TURBOS =======================
# name, type, inducer_mm, max_psi, hp_cap, spool_rpm @2.0L, eff, bearing, tier, extras
TURBOS = [
 ("KT-20 Micro","single",40,18,230,2300,0.66,"journal",1),
 ("KT-25 Street","single",44,20,290,2600,0.68,"journal",1),
 ("KT-28 Twin-Scroll","twin_scroll",47,22,350,2700,0.70,"journal",2),
 ("KT-30 Ball-Bearing","single",53,26,450,3100,0.72,"ball",2),
 ("KT-30V Variable-Vane","vnt",50,24,400,1900,0.64,"ball",2),
 ("KT-32 Twin-Scroll BB","twin_scroll",55,28,500,3000,0.74,"ball",3),
 ("KT-35 Sport","single",58,30,580,3500,0.75,"ball",3),
 ("KT-35R Race Twin-Scroll","twin_scroll",59,32,620,3400,0.76,"ball",3),
 ("KT-40 Street-Strip","single",62,34,700,3900,0.76,"ball",3),
 ("KT-42 Dual-Ball Twin-Scroll","twin_scroll",64,36,780,3800,0.77,"ball",3),
 ("KT-45 Big Single","single",67,38,880,4300,0.77,"ball",4),
 ("KT-50 Forged-Wheel","single",71,40,1000,4700,0.78,"ball",4),
 ("KT-55 Pro Mod Lite","single",76,42,1150,5000,0.78,"ball",4),
 ("KT-60 Pro Series","single",80,44,1350,5400,0.79,"ball",4),
 ("KT-70 Drag Single","single",88,46,1650,5900,0.79,"ball",5),
 ("KT-76 Drag Pro","single",94,50,1950,6300,0.80,"ball",5),
 ("KT-82 Mega","single",100,52,2300,6800,0.80,"ball",5),
 ("KT-88 Titan","single",106,56,2800,7300,0.80,"ball",5),
 ("KT-94 Colossus","single",112,60,3400,7800,0.80,"ball",5),
 ("KT-E Electric-Assist","electric_assist",52,26,480,1300,0.70,"ball",4),
]
turbo_ids = []
for n,t,ind,psi,hp,spool,eff,bear,tier in TURBOS:
    price = int(300 + hp * 2.6 + (500 if bear == "ball" else 0) + (1500 if t in ("vnt","electric_assist") else 0))
    add("turbo","single_turbo",n,B["turbo"],tier,price,weight=round(12+ind*0.35),
        stats={"boost_psi_max":psi,"hp_ceiling":hp,"efficiency":eff,"heat":round(3+psi/12,1)},
        compat=C(asp=["NA","Single turbo","Twin turbo","Supercharged"]),
        extra={"turbo_type":t,"inducer_mm":ind,"bearing":bear,"spool_rpm_ref_2L":spool,"shaft_limit_rpm":int(110000+ (150-ind)*600)})
    turbo_ids.append(len(parts)-1)

# multi-turbo kits (name, type, per-turbo ref index offset, psi, hp, spool, tier)
KITS = [
 ("Twin-Parallel Kit KT-28 x2","twin_parallel",47,20,520,2250,3,"V/boxer/I6 split"),
 ("Twin-Parallel Kit KT-35 x2","twin_parallel",58,26,880,2700,4,"V/boxer/I6 split"),
 ("Twin-Parallel Kit KT-50 x2","twin_parallel",71,34,1500,3900,4,"V/boxer/I6 split"),
 ("Twin-Parallel Kit KT-70 x2","twin_parallel",88,42,2600,5200,5,"V/boxer/I6 split"),
 ("Sequential Twin KT-25/KT-40","sequential_twin",44,28,720,1700,4,"small then large"),
 ("Sequential Twin KT-30/KT-55","sequential_twin",53,34,1200,2000,5,"small then large"),
 ("Compound KT-25 into KT-60","compound",80,60,1500,2100,5,"series compound"),
 ("Compound KT-35 into KT-82","compound",100,75,2600,2600,5,"series compound"),
]
for n,t,ind,psi,hp,spool,tier,note in KITS:
    add("turbo","multi_turbo",n,B["turbo"],tier,int(1500+hp*3.4),weight=round(30+ind*0.5),
        stats={"boost_psi_max":psi,"hp_ceiling":hp,"efficiency":0.75,"heat":round(4+psi/12,1)},
        compat=C(asp=["NA","Single turbo","Twin turbo","Supercharged"], dmin=1.6 if t!="twin_parallel" else 2.4),
        extra={"turbo_type":t,"inducer_mm":ind,"bearing":"ball","spool_rpm_ref_2L":spool,"note":note})

# turbo fit tables: engine displacement bands -> spool/boost/hp
BANDS = [(1.0,1.6,1.3),(1.6,2.2,1.9),(2.2,3.2,2.7),(3.2,4.5,3.8),(4.5,6.5,5.5),(6.5,9.0,7.5)]
REF_REDLINE = 7000
def fit_table(p):
    ex = p["stats"]; psi=ex["boost_psi_max"]; cap=ex["hp_ceiling"]; eff=ex["efficiency"]
    spool_ref=p["spool_rpm_ref_2L"]; t=p["turbo_type"]; out=[]
    for lo,hi,D in BANDS:
        d_eff = D/2 if t=="twin_parallel" else D     # each turbo sees half the engine
        spool = spool_ref*(2.0/d_eff)**0.75
        if t=="sequential_twin": spool = spool_ref*(2.0/D)**0.75          # small turbo handles low rpm
        spool = max(1000, min(8000, spool))
        engine_ref_hp = D*100*(1+0.85*psi/14.7*eff)
        ratio = cap/engine_ref_hp
        reach = max(0.15, min(1.0, (REF_REDLINE-spool)/(0.35*REF_REDLINE)))
        psi_ach = psi*reach if t not in ("sequential_twin","compound","electric_assist") else psi*max(reach,0.8)
        if ratio < 1.0: fit="choked"
        elif ratio > 1.8: fit="oversized"
        else: fit="matched"
        mult = 1+0.85*psi_ach/14.7*eff
        mult_cap = 1+ (cap/(D*100) -1)     # cannot exceed turbo flow ceiling
        peak_mult = round(max(1.05, min(mult, mult_cap, 3.0)),3)
        falloff = int(REF_REDLINE*(0.72+0.28*min(1,ratio)))
        lag = round(min(100,max(0,(spool-1200)/55)),0)
        out.append({"displacement_band_l":[lo,hi],"ref_displacement_l":D,"spool_rpm":int(spool),
                    "full_boost_rpm":int(spool*1.35),"boost_falloff_rpm":falloff,"peak_boost_psi":round(psi_ach,1),
                    "peak_hp_mult":peak_mult,"lag_rating":lag,"fit":fit})
    return out
for p in parts:
    if p["category"]=="turbo" and "spool_rpm_ref_2L" in p:
        p["engine_fit"]=fit_table(p)
LAYOUT_MODS = {"I3":{"spool":1.05,"peak":1.0},"I4":{"spool":1.0,"peak":1.0},"I5":{"spool":0.97,"peak":1.0},"I6":{"spool":0.96,"peak":1.02},
 "V6":{"spool":1.0,"peak":1.0},"V8":{"spool":0.92,"peak":1.03},"V10":{"spool":0.90,"peak":1.03},"Flat-4":{"spool":1.05,"peak":0.98},
 "Flat-6":{"spool":1.0,"peak":1.0},"Rotary (2-rotor)":{"spool":0.82,"peak":1.04},"Rotary (3-rotor)":{"spool":0.80,"peak":1.04}}

# turbo accessories
for n,s,hp,tier in [("Internal Wastegate Spring Kit",0,0,1)]:
    pass
for n,mm,tier in [("WG-38 External Wastegate",38,2),("WG-44 External Wastegate",44,3),("WG-50 External Wastegate",50,3),("WG-60 External Wastegate",60,4),("WG-66 Dual-Port",66,5)]:
    add("turbo","wastegate",n,B["turbo"],tier,150+mm*8,weight=2,stats={"boost_control":mm/10,"response":+1},extra={"valve_mm":mm})
for n,tier,resp in [("Recirculating Blow-Off Valve",1,1),("Dual-Stage Blow-Off Valve",2,2),("Atmospheric Race Blow-Off",3,3),("Large-Port Drag BOV",4,3)]:
    add("turbo","blow_off_valve",n,B["turbo"],tier,90+tier*70,weight=1,stats={"response":resp,"compressor_surge_protect":tier})
for n,tier,mx in [("Manual Boost Controller",1,2),("Electronic Boost Controller",3,4),("Gear/Speed-Based Boost Controller",4,6)]:
    add("turbo","boost_controller",n,B["turbo"],tier,60+tier*180,weight=1,stats={"boost_psi_adjust_range":mx*3},extra={"requires_ecu_tier":0 if tier<3 else 2})
for n,tier,spool,dur in [("Cast Log Manifold",1,0,350),("Tubular Equal-Length Manifold",2,-1,500),("Divided Twin-Scroll Manifold",3,-3,700),("Top-Mount V-Band Manifold",3,-1,800),
                       ("Forward-Mount Race Manifold",4,-2,1200),("Mild-Steel Pro Mod Manifold",5,0,2000)]:
    add("turbo","turbo_manifold",n,B["turbo"],tier,300+tier*320,weight=14-tier,stats={"spool_shift_pct":spool,"durability_hp_limit":dur,"heat":tier},compat=BOOSTED)

# ======================= SUPERCHARGERS =======================
# type, name, max_psi at ref ratio, hp cap, parasitic loss %, eff, shape, tier, size, ref_ratio
SCS = [
 ("roots","RB-1.0 Mini Roots",8,260,5,0.55,"flat_torque",1,"1.0L/rev",2.0),
 ("roots","RB-1.7 Street Roots",11,420,7,0.58,"flat_torque",2,"1.7L/rev",2.2),
 ("roots","RB-2.3 Roots",14,600,9,0.60,"flat_torque",3,"2.3L/rev",2.3),
 ("roots","RB-2.9 Big Roots",17,780,11,0.60,"flat_torque",4,"2.9L/rev",2.4),
 ("twin_screw","TS-1.6 Screw",12,420,7,0.74,"early_flat",2,"1.6L/rev",2.2),
 ("twin_screw","TS-2.3 Screw",16,640,8,0.76,"early_flat",3,"2.3L/rev",2.3),
 ("twin_screw","TS-3.0 Screw",20,900,9,0.77,"early_flat",4,"3.0L/rev",2.4),
 ("twin_screw","TS-4.0 Pro Screw",24,1250,10,0.78,"early_flat",5,"4.0L/rev",2.6),
 ("centrifugal_front","CF-1 Compact Head Unit",9,420,4,0.72,"rising",2,"small",2.8),
 ("centrifugal_front","CF-2 Street Head Unit",13,650,5,0.74,"rising",3,"medium",3.0),
 ("centrifugal_front","CF-3 Pro Head Unit",18,950,6,0.75,"rising",4,"large",3.2),
 ("centrifugal_front","CF-4 Drag Head Unit",24,1350,6,0.76,"rising",5,"xl",3.4),
 ("centrifugal_side","SM-2 Side-Mount Street",12,620,5,0.74,"rising",3,"medium",3.0),
 ("centrifugal_side","SM-3 Side-Mount Pro",17,900,6,0.75,"rising",4,"large",3.2),
 ("centrifugal_side","SM-4 Side-Mount Drag",23,1300,6,0.76,"rising",5,"xl",3.4),
 ("drag_blower","6-71 Style Drag Blower",14,900,14,0.55,"massive_low_end",3,"6-71",1.0),
 ("drag_blower","8-71 Style Drag Blower",18,1200,16,0.55,"massive_low_end",4,"8-71",1.0),
 ("drag_blower","10-71 Style Drag Blower",22,1600,18,0.55,"massive_low_end",4,"10-71",1.0),
 ("drag_blower","14-71 Style Drag Blower",28,2200,21,0.55,"massive_low_end",5,"14-71",1.0),
 ("drag_blower","Billet 14-71 Pro Mod Blower",36,3000,24,0.56,"massive_low_end",5,"14-71 billet",1.0),
]
sc_curve = {"flat_torque":{"low":+9,"mid":+2,"top":-11},"early_flat":{"low":+7,"mid":+3,"top":-10},
            "rising":{"low":-9,"mid":+1,"top":+8},"massive_low_end":{"low":+12,"mid":0,"top":-12}}
for typ,n,psi,hp,par,eff,shape,tier,size,rr in SCS:
    add("supercharger","supercharger_kit",n,B["sc"],tier,int(1200+hp*3.1),weight=round(35+hp/18),
        stats={"boost_psi_ref":psi,"boost_psi_max":round(psi*1.35,1),"hp_ceiling":hp,"parasitic_loss_pct":par,"efficiency":eff,"heat":round(3+psi/8,1)},
        curve=sc_curve[shape],compat=C(asp=["NA","Supercharged"],dmin=1.4 if typ!="drag_blower" else 4.5),
        extra={"charger_type":typ,"size":size,"boost_shape":shape,"ref_drive_ratio":rr,"boost_starts_rpm":0 if typ not in ("centrifugal_front","centrifugal_side") else 2500,
               "uses_pulleys":True,"uses_intercooler_slot":typ!="drag_blower"})
# pulleys: crank pulley dia, blower pulley dia -> ratio = crank/blower ; boost = boost_ref*(ratio/ref_ratio)^1.1
for d,tier in [(5.5,1),(6.0,1),(6.5,2),(7.0,2),(7.5,3),(8.0,3),(8.5,4),(9.0,4),(9.5,5)]:
    add("supercharger","crank_pulley",f"Crank Pulley {d:.1f}in",B["sc"],tier,80+d*35,weight=round(d*0.5,1),stats={"pulley_diameter_in":d},extra={"role":"crank"})
for d,tier in [(2.4,5),(2.6,4),(2.8,4),(3.0,3),(3.2,3),(3.4,2),(3.6,2),(3.8,1),(4.0,1),(4.4,1)]:
    add("supercharger","blower_pulley",f"Blower Pulley {d:.1f}in",B["sc"],tier,70+(5-d)*60,weight=round(d*0.3,1),stats={"pulley_diameter_in":d},extra={"role":"blower"})
for r,tier,gain,lim in [(2.8,1,0,500),(3.2,2,3,700),(3.6,3,6,950),(4.0,4,10,1300),(4.4,5,14,1800)]:
    add("supercharger","drive_ratio_gears",f"Step-Up Gear Set {r:.1f}:1",B["sc"],tier,500+r*400,weight=6,stats={"gear_ratio":r,"durability_hp_limit":lim},extra={"for_type":"centrifugal"})
for n,tier,mm,psi,hp in [("Impeller 62mm Cast",1,62,12,520),("Impeller 68mm Billet",2,68,16,700),("Impeller 74mm Billet",3,74,20,900),("Impeller 80mm Race",4,80,25,1200),("Impeller 88mm Pro",5,88,31,1600),("Impeller 96mm Drag",5,96,38,2000)]:
    add("supercharger","impeller_turbine",n,B["sc"],tier,400+hp*1.8,weight=4,stats={"impeller_mm":mm,"boost_psi_max":psi,"hp_ceiling":hp,"efficiency":0.72+tier*0.01},extra={"for_type":"centrifugal"})
for n,tier in [("Blower Bypass Valve",1),("Billet Injector Hat",3),("Scoop & Hat Drag Kit",4)]:
    add("supercharger","sc_accessory",n,B["sc"],tier,150+tier*220,weight=3+tier,stats={"response":tier})

# ======================= INTAKE =======================
for n,tier,hp,tq,low,mid,top,resp,asp in [
 ("Cast Short-Runner Manifold",1,2,1,-2,0,+2,1,"NA"),("Long-Runner Torque Manifold",2,2,3,+5,0,-5,0,"NA"),
 ("Dual-Plane Street Manifold",2,3,4,+5,+1,-6,1,"NA"),("Single-Plane Race Manifold",3,5,3,-7,0,+8,2,"NA"),
 ("Tunnel Ram Manifold",4,7,3,-10,-2,+14,3,"NA"),("Sheet-Metal Drag Plenum",4,6,5,-6,+3,+3,3,"any"),
 ("Individual Throttle Bodies Kit",5,8,4,-6,+2,+6,5,"NA"),("Billet Boost Plenum",3,3,3,-1,+1,0,2,"Turbo"),
 ("Large-Volume Turbo Plenum",4,4,4,0,+2,-1,2,"Turbo"),("Variable-Runner Manifold",4,5,5,+3,+2,-1,3,"NA")]:
    add("intake","intake_manifold",n,B["intake"],tier,200+tier*380,weight=-2*tier+4,stats={"hp_pct":hp,"tq_pct":tq,"response":resp},curve={"low":low,"mid":mid,"top":top},
        compat=C() if asp=="any" else (ICE_NA if asp=="NA" else BOOSTED))
for mm,tier in [(60,1),(65,1),(70,2),(75,2),(80,3),(85,3),(90,3),(100,4),(110,4),(120,5)]:
    add("intake","throttle_body",f"{mm}mm Throttle Body",B["intake"],tier,120+mm*5,weight=1,stats={"hp_pct":round(mm/60*0.8,1),"response":2+tier//2},
        compat=C(dmin=max(1.0,mm/50-0.8)))
for n,tier,hp,res,dur in [("Short Ram Intake",1,1.0,1,0),("Cold Air Intake",1,1.5,1,0),("Sealed Airbox Intake",2,2.0,1,0),("Carbon Ram-Air Box",3,2.5,2,0),
                        ("Velocity-Stack Open Intake",4,3.0,3,0),("Hood-Scoop Ram Air",3,2.2,1,0),("Dual-Snorkel Race Intake",4,3.0,2,0),("Forward-Facing Drag Scoop",3,2.8,1,0)]:
    add("intake","air_intake",n,B["intake"],tier,90+tier*140,weight=-1,stats={"hp_pct":hp,"response":res,"intake_temp_delta_f":-4-tier})
for n,tier,hp,flow in [("Paper OEM-Plus Filter",1,0.3,1.0),("Oiled Cotton Gauze Filter",1,0.8,1.2),("Dry Synthetic Filter",2,0.9,1.25),("Foam Race Filter",2,1.0,1.3),
                      ("Mesh Pod Filter",3,1.3,1.5),("Billet Dust-Shielded Filter",3,1.5,1.55),("Competition Mesh Stack",4,1.8,1.7),("Dyno Cell Open Filter",5,2.2,1.9)]:
    add("intake","air_filter",n,B["intake"],tier,30+tier*55,weight=-0.5,stats={"hp_pct":hp,"airflow_rel":flow,"filtration":max(1,6-tier)})

# ======================= BOTTOM END =======================
CR = {"asp":"any"}
for n,tier,stroke,limit,wt in [("Stock Cast Crank",1,0.0,450,0),("Nitrided Cast Crank",2,0.0,600,0),("Forged Steel Crank",3,0.0,900,0),("Billet Steel Crank",4,0.0,1500,2),
                              ("Billet Light-Counter Crank",5,0.0,2400,-4),("Stroker +3mm Forged Crank",3,3.0,900,1),("Stroker +6mm Forged Crank",4,6.0,1100,2),
                              ("Stroker +10mm Billet Crank",4,10.0,1400,3),("Destroker High-Rev Crank",3,-4.0,1000,-2),("Stroker +15mm Billet Crank",5,15.0,2000,5)]:
    add("internals","crankshaft",n,B["int"],tier,350+tier*520,weight=wt,stats={"durability_hp_limit":limit,"stroke_delta_mm":stroke,"tq_pct":round(stroke*0.9,1),"redline_delta_rpm":-int(stroke*60) if stroke>0 else int(-stroke*150)})
for n,tier,limit,wt,rpm in [("Stock Cast Rods",1,380,0,0),("Heavy-Duty I-Beam Rods",2,550,0,0),("Forged H-Beam Rods",3,900,0,200),("Forged I-Beam Rods",3,850,0,200),
                           ("Billet H-Beam Rods",4,1500,-1,400),("Titanium Race Rods",5,1800,-6,900),("Billet Drag Rods (long)",4,2200,0,0),("Billet Pro Mod Rods",5,3000,0,200)]:
    add("internals","connecting_rods",n,B["int"],tier,300+tier*480,weight=wt,stats={"durability_hp_limit":limit,"redline_delta_rpm":rpm})
for n,tier,limit,cr,wt,asp in [("Stock Cast Pistons",1,350,0,0,"any"),("Hypereutectic Pistons",1,420,0,0,"NA"),("Forged High-Comp Pistons (+1.0)",3,600,1.0,0,"NA"),
                              ("Forged Low-Comp Pistons (-1.0)",3,1000,-1.0,0,"boost"),("Forged Dished Boost Pistons",4,1300,-1.5,-1,"boost"),("Forged Domed NA Pistons",3,700,1.5,0,"NA"),
                              ("Coated Race Pistons",4,1500,0,-1,"any"),("Billet Drag Pistons",5,2600,-1.0,0,"boost"),("Lightweight Rev Pistons",4,900,0.5,-2,"NA")]:
    c = ICE_NA if asp=="NA" else (BOOSTED if asp=="boost" else C())
    add("internals","pistons",n,B["int"],tier,280+tier*430,weight=wt,stats={"durability_hp_limit":limit,"compression_delta":cr,"hp_pct":round(cr*1.2,1) if asp=="NA" else 0},compat=c)
for n,tier,mm,hp in [("Overbore +0.5mm",2,0.5,1.0),("Overbore +1.0mm",2,1.0,2.0),("Overbore +1.5mm Sleeved",3,1.5,3.0),("Overbore +2.0mm Sleeved",4,2.0,4.0)]:
    add("internals","overbore_kit",n,B["int"],tier,500+tier*400,weight=0,stats={"bore_delta_mm":mm,"hp_pct":hp,"durability_hp_limit":600+tier*200})
for n,tier,limit,wt in [("Stock Block",1,450,0),("Closed-Deck Block",3,900,1),("Ductile-Iron Sleeved Block",4,1600,6),("Billet Race Block",5,3500,-8),("Aluminum Race Block",4,1800,-25)]:
    add("internals","block_upgrade",n,B["int"],tier,1000+tier*1800,weight=wt,stats={"durability_hp_limit":limit})
for n,tier,hp,tq,low,mid,top,redl,idle,lim in [
 ("Stock-Plus Cam",1,2,1,+1,+1,0,0,0,"any"),("Stage 1 Cam",1,4,3,0,+2,0,0,-1,"any"),("Stage 2 Cam",2,7,4,-2,+1,+4,300,-2,"any"),
 ("Stage 3 Cam",3,10,5,-5,0,+8,500,-3,"any"),("Stage 4 Race Cam",4,14,5,-9,-2,+14,800,-5,"any"),("Solid-Roller Race Cam",5,18,6,-11,-1,+16,1200,-6,"ohv"),
 ("Turbo-Specific Cam (low overlap)",3,6,6,+2,+2,-3,0,0,"boost"),("Boost Torque Cam",3,6,7,+4,+2,-5,0,0,"boost"),
 ("Drag Cam (big-lope)",4,16,6,-10,-2,+13,400,-9,"any"),("VVT-Tuned Cam Set",4,9,6,+4,+3,+2,300,-1,"dohc"),("Rev-Happy Short-Duration Cam",3,6,2,-3,+1,+5,900,-2,"NA")]:
    add("internals","camshaft",n,B["cam"],tier,280+tier*360,weight=0,stats={"hp_pct":hp,"tq_pct":tq,"redline_delta_rpm":redl,"idle_quality":idle},curve={"low":low,"mid":mid,"top":top},
        compat=C(asp="NA") if lim=="NA" else (BOOSTED if lim=="boost" else C()),extra={"valvetrain_req":None if lim in("any","boost","NA") else lim})
for n,tier,rpm,lim in [("Stiffer Valve Springs",1,300,500),("Dual Valve Springs",2,600,800),("Titanium Retainers & Springs",3,1000,1300),("Roller Rocker Arms",3,300,900),("Pro Race Lifters/Pushrods",4,800,2000),("Solid Lifter Kit",3,400,900)]:
    add("internals","valvetrain",n,B["cam"],tier,150+tier*260,weight=-1,stats={"redline_delta_rpm":rpm,"durability_hp_limit":lim})
for n,tier,hp,tq,low,mid,top,lim in [
 ("Gasket-Matched Stock Head",1,1,1,0,+1,0,"any"),("Ported & Polished Head",2,4,3,0,+2,+2,"any"),("Big-Valve Ported Head",3,7,4,-2,+1,+5,"any"),
 ("Aluminum Aftermarket Head",3,9,5,0,+2,+3,"any"),("CNC Competition Head",4,13,6,-3,+1,+9,"any"),("Titanium-Valve Pro Head",5,17,7,-4,0,+12,"any"),
 ("Boost-Flow Head (small chamber)",3,5,6,+2,+2,-2,"boost"),("Hemi-Chamber Race Head",4,12,6,-4,0,+9,"ohv"),("Cathedral-Port Street Head",2,5,5,+2,+1,-2,"ohv")]:
    add("internals","cylinder_head",n,B["int"],tier,500+tier*700,weight=(0 if tier<3 else -6),stats={"hp_pct":hp,"tq_pct":tq,"durability_hp_limit":500+tier*300},curve={"low":low,"mid":mid,"top":top},
        compat=BOOSTED if lim=="boost" else C(),extra={"valvetrain_req":lim if lim=="ohv" else None})
for n,tier,hp in [("Multi-Layer Head Gasket",1,0),("Copper O-Ring Head Gasket",3,0),("Head Stud Kit",2,0),("Billet Main Cap/Girdle Kit",4,0)]:
    add("internals","bottom_end_support",n,B["int"],tier,120+tier*220,stats={"durability_hp_limit":500+tier*400})
# rotary-specific
for n,tier,hp,tq,low,mid,top,lim in [("Street Port Housing",2,8,3,-1,+2,+2,500),("Bridge-Port Housing",3,16,3,-6,0,+10,700),("Peripheral-Port Housing",5,28,0,-14,-2,+20,900),
                                    ("Apex Seals (Race)",3,0,0,0,0,0,800),("Apex Seals (Carbon-Ceramic)",4,0,0,0,0,0,1300),("Rotor Lightening Kit",4,2,0,0,+1,+1,900)]:
    add("rotary","rotary_port_apex",n,B["int"],tier,350+tier*500,stats={"hp_pct":hp,"tq_pct":tq,"durability_hp_limit":lim},curve={"low":low,"mid":mid,"top":top},
        compat=C(layouts=["Rotary (2-rotor)","Rotary (3-rotor)"],excl=()))

# ======================= EXHAUST =======================
for n,tier,hp,tq,low,mid,top,wt,asp in [("Shorty Header",1,2,1,0,+1,+1,-4,"NA"),("Long-Tube Header 1-3/4in",2,5,3,-2,+1,+4,-4,"NA"),("Long-Tube Header 1-7/8in",3,7,3,-3,+1,+6,-5,"NA"),
    ("Equal-Length 4-2-1 Header",3,6,4,+1,+2,+3,-4,"NA"),("Tri-Y Header",3,5,4,+3,+1,0,-4,"NA"),("Equal-Length 4-1 Race Header",4,9,3,-4,0,+8,-6,"NA"),
    ("Stepped Competition Header",5,11,4,-3,+1,+10,-7,"NA"),("Stainless Race Headers (V8 sidepipes)",4,8,3,-2,+1,+6,-5,"NA")]:
    add("exhaust","header",n,B["exh"],tier,200+tier*320,weight=wt,stats={"hp_pct":hp,"tq_pct":tq},curve={"low":low,"mid":mid,"top":top},compat=C())
for n,tier,hp,spool,lim in [("3in Downpipe (Cat)",1,3,-3,0),("3in Downpipe (Catless)",2,5,-5,0),("3.5in Catless Downpipe",3,7,-6,0),("4in Race Downpipe",4,9,-6,0),("5in Drag Downpipe",5,11,-4,0),("Test Pipe",1,4,-3,0),("Divorced Wastegate Dump",4,6,-5,0)]:
    add("exhaust","downpipe",n,B["exh"],tier,150+tier*260,weight=-3,stats={"hp_pct":hp,"spool_shift_pct":spool},compat=BOOSTED)
for n,tier,hp,sound,dia,low,mid,top in [("2.25in Cat-Back",1,2,3,2.25,0,+1,+1),("2.5in Cat-Back",2,3,4,2.5,0,+1,+2),("3in Cat-Back",2,4,5,3.0,-1,+1,+3),("3.5in Cat-Back",3,5,6,3.5,-2,+1,+4),
                                  ("Dual 2.5in True Dual",3,5,6,2.5,0,+1,+3),("Dual 3in True Dual",4,7,7,3.0,-1,+1,+5),("Straight-Pipe Race",4,8,10,4.0,-3,0,+6),("Titanium Race Exhaust",5,9,8,3.0,-1,+1,+6)]:
    add("exhaust","exhaust_system",n,B["exh"],tier,180+tier*350,weight=-8-tier,stats={"hp_pct":hp,"sound_level":sound,"pipe_diameter_in":dia},curve={"low":low,"mid":mid,"top":top})
for n,tier,sound,hp in [("Chambered Muffler",1,5,1.0),("Straight-Through Muffler",2,7,2.0),("Resonator Delete",1,7,1.0),("Titanium Race Muffler",4,8,2.5),("Burnout Cutouts",2,9,3.0)]:
    add("exhaust","muffler",n,B["exh"],tier,70+tier*130,weight=-3,stats={"hp_pct":hp,"sound_level":sound})
for n,tier,hp in [("High-Flow Cat",1,1.0),("Sport Cat 200-cell",2,2.0),("Metallic Race Cat",3,3.0)]:
    add("exhaust","catalytic",n,B["exh"],tier,120+tier*140,weight=-2,stats={"hp_pct":hp,"emissions_ok":True})

# ======================= FUEL =======================
for cc in [220,300,440,550,650,750,850,1000,1200,1500,1700,2000,2600]:
    t = 1 if cc<=440 else 2 if cc<=750 else 3 if cc<=1000 else 4 if cc<=1700 else 5
    add("fuel","injectors",f"{cc}cc Injector Set",B["fuel"],t,120+cc*0.55,weight=0,stats={"flow_cc_min":cc,"hp_support_gas":round(cc*0.62*8/ 8.0 *1.0,0)*1.0, "hp_support_e85":round(cc*0.62*1.3)},extra={"note":"hp_support = approx whole-engine hp for 8 injectors @ ~85% duty"})
for n,gph,tier in [("Stock-Plus In-Tank Pump",255,1),("Single High-Flow In-Tank Pump",340,2),("Dual In-Tank Pumps",600,3),("In-Line Race Pump",800,3),("Dual In-Line Race Pumps",1200,4),("Triple Pump Drag Kit",1800,5),("Belt-Driven Mechanical Pump",2200,5)]:
    add("fuel","fuel_pump",n,B["fuel"],tier,100+gph*0.9,weight=2,stats={"flow_lph":gph,"hp_support_gas":int(gph*1.05)})
for n,tier in [("Adjustable Fuel Pressure Regulator",1),("Billet Fuel Rail Kit",2),("Dual-Feed Fuel Rail Kit",3),("Braided Line & Surge Tank Kit",3),("Return-Style Race Fuel System",4),("Direct-Injection High-Pressure Pump Upgrade",4),("Port + Direct Dual-Injection Kit",5)]:
    add("fuel","fuel_system",n,B["fuel"],tier,100+tier*280,weight=1,stats={"fuel_stability":tier})
for n,pct,tier in [("E30 Flex-Fuel Kit",30,2),("E50 Flex-Fuel Kit",50,3),("E85 Flex-Fuel Kit",85,3),("Methanol Fuel Conversion",100,4),("Race Gas Cell Kit",100,3)]:
    add("fuel","fuel_type_kit",n,B["fuel"],tier,300+tier*300,weight=3,stats={"octane_equiv":{30:97,50:100,85:105}.get(pct,110),"timing_gain_pct":round(pct*0.05,1),"charge_cooling":{30:1,50:2,85:3}.get(pct,4)})

# ======================= COOLING =======================
for n,tier,cap,wt in [("Aluminum Radiator 2-Row",1,4,-3),("Aluminum Radiator 3-Row",2,6,-2),("Aluminum Radiator 4-Row",3,8,0),("Triple-Pass Race Radiator",4,10,2),("Drag Race Radiator + Overflow",4,9,1),("Dual Radiator Kit",5,14,10)]:
    add("cooling","radiator",n,B["cool"],tier,140+tier*250,weight=wt,stats={"cooling":cap})
for n,tier,cap in [("Oil Cooler 10-Row",1,2),("Oil Cooler 19-Row",2,3),("Oil Cooler 25-Row Thermostatic",3,4),("Dual Oil Cooler Kit",4,5),("Oil/Water Heat Exchanger",3,4)]:
    add("cooling","oil_cooler",n,B["cool"],tier,110+tier*210,weight=3,stats={"cooling":cap,"oil_temp_delta_f":-8*cap})
for n,tier,cap in [("Slim Electric Fan",1,1),("High-Flow Dual Fan",2,2),("Shrouded Pro Fan Kit",3,3)]:
    add("cooling","fan",n,B["cool"],tier,90+tier*140,weight=-1,stats={"cooling":cap})
for n,tier in [("Lightweight Water Pump",1),("Electric Race Water Pump",3),("Low-Temp Thermostat",1),("Baffled Oil Pan",2),("Dry-Sump Oil System",5),("Trans Cooler",2),("Diff Cooler",3),("Heat-Wrapped Manifold Kit",1)]:
    add("cooling","cooling_support",n,B["cool"],tier,100+tier*180,weight=1,stats={"cooling":tier,"durability_hp_limit":400+tier*150})
# intercoolers
for n,typ,tier,eff,drop,lag,wt in [("Stock-Mount Upgrade Intercooler","air_to_air_smic",1,0.60,1.0,0,+3),("Top-Mount Intercooler","air_to_air_tmic",1,0.58,0.9,0,+4),("Side-Mount Intercooler","air_to_air_smic",2,0.66,1.2,0,+5),
    ("Front-Mount 2.5in Core","air_to_air_fmic",2,0.70,1.5,4,+7),("Front-Mount 3in Core","air_to_air_fmic",3,0.75,1.8,6,+10),("Big Bar-and-Plate FMIC","air_to_air_fmic",4,0.80,2.2,8,+14),
    ("Air-to-Water Compact Core","air_to_water",3,0.78,1.4,2,+22),("Air-to-Water Ice-Box Race Kit","air_to_water",5,0.92,1.6,2,+55),("Dual FMIC Twin-Turbo Kit","air_to_air_fmic",4,0.82,2.0,7,+18),
    ("Supercharger Air-to-Water Core","air_to_water",3,0.80,1.0,0,+20),("Heat-Exchanger Drag Block","air_to_water",5,0.90,1.1,0,+60)]:
    add("intercooler","intercooler",n,B["cool"],tier,300+tier*520,weight=wt,stats={"charge_cooling_eff":eff,"pressure_drop_psi":drop,"spool_lag_add":lag},compat=BOOSTED,extra={"intercooler_type":typ})

# ======================= METHANOL / NITROUS =======================
for n,tier,flow,cool,hp in [("Stage 1 Water-Methanol Kit",2,0.7,1.0,3),("Stage 2 Water-Methanol Kit",3,1.4,2.0,5),("Stage 3 Dual-Nozzle Methanol Kit",4,2.6,3.0,8),("Pro Methanol Injection (progressive)",5,4.5,4.0,12),("Drag Alcohol Direct Port Injection",5,8.0,5.0,15)]:
    add("methanol","methanol_system",n,B["meth"],tier,350+tier*420,weight=8,stats={"charge_temp_delta_f":-20*tier,"detonation_margin":cool,"hp_pct":hp,"tank_runtime_min":12*tier},compat=BOOSTED)
for n,typ,shot,tier in [("Dry Nitrous 50-shot","dry",50,1),("Wet Single-Nozzle 100-shot","wet",100,2),("Wet Plate 150-shot","wet",150,3),("Direct-Port 250-shot","direct_port",250,4),
                       ("Direct-Port Progressive 400-shot","direct_port",400,5),("Two-Stage Direct Port 600-shot","direct_port",600,5),("Dry 75-shot","dry",75,1),("Wet 125-shot","wet",125,2)]:
    add("nitrous","nitrous_system",n,B["meth"],tier,300+shot*3,weight=14,stats={"hp_add":shot,"durability_hp_limit":300+shot*3,"bottle_seconds":max(8,int(220/ (shot/50)))},extra={"nitrous_type":typ,"consumable":True})

# ======================= ECU / IGNITION =======================
ECU = [("Stock ECU Reflash",1,2,0,["rev_limit_raise"]),("Piggyback Controller",1,3,0,["boost_trim"]),("Tuned Stock ECU",2,4,1,["rev_limit_raise","boost_control","launch_control"]),
       ("Plug-In Standalone ECU",3,6,2,["launch_control","boost_by_gear","flat_shift","traction_control"]),("Full Standalone ECU",4,8,3,["launch_control","boost_by_gear","flat_shift","traction_control","anti_lag","two_step","flex_fuel","wideband_closed_loop"]),
       ("Pro Race ECU + Data Logger",5,10,4,["launch_control","boost_by_gear","flat_shift","traction_control","anti_lag","two_step","flex_fuel","wideband_closed_loop","nitrous_staging","gear_by_gear_timing","data_logging"]),
       ("Pro Mod Multi-Map ECU",5,12,5,["all_features","drag_race_mode","transbrake_control","multi_stage_boost","per_cylinder_trim"])]
for n,tier,hp,k,feat in ECU:
    add("ecu","ecu",n,B["ecu"],tier,250+tier*700,weight=0,stats={"hp_pct":hp,"tuning_headroom":k,"max_rpm_unlock":6500+tier*600},extra={"ecu_tier":tier,"features":feat})
for n,tier in [("Wideband O2 Sensor",1),("Boost Gauge + Pressure Sensor",1),("Knock Sensor Kit",2),("Data Logger",3),("Dyno Tune Session (consumable)",3),("Drag Pro Tune Session (consumable)",4)]:
    add("ecu","ecu_support",n,B["ecu"],tier,60+tier*150,weight=0,stats={"tuning_headroom_bonus":tier//2})
for n,tier,hp,lim in [("Iridium Spark Plugs",1,0.5,0),("Colder Race Plugs",2,0.5,0),("Performance Coil Packs",2,1.0,0),("Coil-Near-Plug Kit",3,1.5,0),("Magneto Ignition",4,2.5,0),("Multi-Spark Ignition Box",5,3.0,0),("CDI Drag Ignition",5,3.5,0)]:
    add("ignition","ignition",n,B["ecu"],tier,60+tier*180,weight=0,stats={"hp_pct":hp,"detonation_margin":tier*0.4})

# ======================= DRIVETRAIN =======================
for n,tier,lim,wt,eng in [("Stock Clutch",1,350,0,0),("Stage 1 Organic Clutch",1,450,0,0),("Stage 2 Ceramic Clutch",2,650,2,0),("Stage 3 Twin-Disc",3,900,4,0),("Stage 4 Triple-Disc",4,1400,6,0),("Pro Drag Multi-Disc",5,2500,8,0),("Lock-Up Torque Converter (Auto)",3,1200,10,0),("High-Stall Converter (Auto)",4,1800,12,0)]:
    add("drivetrain","clutch",n,B["drv"],tier,150+tier*480,weight=wt,stats={"torque_capacity_lbft":lim,"launch_pct":tier*0.6})
for n,tier,wt,resp in [("Stock Flywheel",1,0,0),("Lightweight Flywheel",2,-8,2),("Billet Chromoly Flywheel",3,-11,3),("Aluminum Race Flywheel",4,-14,4)]:
    add("drivetrain","flywheel",n,B["drv"],tier,120+tier*220,weight=wt,stats={"response":resp,"hp_pct":0.5*resp})
for n,tier,lim,ratios,wt in [("Stock Gearbox",1,400,[3.62,2.19,1.54,1.14,0.91,0.74],0),("Close-Ratio Gear Set",3,800,[3.40,2.40,1.80,1.40,1.12,0.90],0),("Drag Gear Set (wide first)",4,1400,[3.10,2.15,1.60,1.25,1.0,0.80],0),
                           ("Dog-Box Sequential",5,2200,[3.20,2.20,1.70,1.35,1.08,0.88],-10),("Built Auto Transmission",3,1000,[3.06,1.63,1.00,0.70],8),("Pro Auto + Transbrake",5,2600,[2.80,1.60,1.0],10),("Dual-Clutch Upgrade",5,1500,[3.5,2.4,1.7,1.3,1.0,0.8,0.65],12)]:
    add("drivetrain","transmission",n,B["drv"],tier,500+tier*1100,weight=wt,stats={"torque_capacity_lbft":lim},extra={"gear_ratios":ratios,"shift_time_ms":{1:300,3:220,4:180,5:90}.get(tier,200)})
for n,tier,final in [("Final Drive 3.54",1,3.54),("Final Drive 3.90",2,3.90),("Final Drive 4.10",2,4.10),("Final Drive 4.56",3,4.56),("Final Drive 4.88",3,4.88),("Final Drive 5.13",4,5.13)]:
    add("drivetrain","final_drive",n,B["drv"],tier,200+tier*220,weight=0,stats={"final_drive":final})
for n,tier,launch,lim in [("Helical LSD",2,3,500),("Clutch-Type LSD",3,5,900),("Spool/Locker Drag Diff",4,8,1600),("Billet 9in Drag Rear End",5,8,3000),("Electronic AWD Torque Splitter Upgrade",4,6,1200)]:
    add("drivetrain","differential",n,B["drv"],tier,350+tier*450,weight=6,stats={"launch_pct":launch,"torque_capacity_lbft":lim})
for n,tier,lim in [("Chromoly Axle Set",2,600),("Billet Axle Set",4,1500),("Carbon Driveshaft",3,900),("Billet Pro Mod Driveshaft",5,2500)]:
    add("drivetrain","axles_driveshaft",n,B["drv"],tier,180+tier*340,weight=-4,stats={"torque_capacity_lbft":lim})
# suspension
for n,tier,launch,wt in [("Sport Springs",1,1,0),("Coilover Street Kit",2,3,2),("Drag Coilover Kit (soft rear)",3,7,2),("Four-Link Rear Suspension",4,10,15),("Wheelie Bars",3,3,10),("Pro Drag Shocks/Struts",4,8,-4),("Ladder Bars",3,6,12),("Anti-Roll Delete Kit",1,2,-6)]:
    add("suspension","suspension",n,B["susp"],tier,150+tier*320,weight=wt,stats={"launch_pct":launch,"weight_transfer":launch})

# ======================= TIRES / WHEELS =======================
TIRES = [("All-Season Touring",1,0.85,1.0),("Summer Performance",2,1.00,1.0),("Max-Performance Summer",2,1.10,1.1),("200-Treadwear Track",3,1.20,1.2),
         ("Semi-Slick",3,1.32,1.3),("Drag Radial",4,1.50,1.5),("Drag Radial Pro",4,1.62,1.5),("Street Slick DOT",4,1.45,1.4),("Full Drag Slick (rear)",5,1.80,1.9),("Pro Mod Slick",5,2.00,2.4)]
for n,tier,grip,rr in TIRES:
    for w in ([205,225,255,275,295,315,345] if tier>=2 else [195,215,235,255]):
        w_ = {195:0.9,205:0.95,215:0.97,225:1.0,235:1.02,255:1.07,275:1.12,295:1.17,315:1.22,345:1.28}[w]
        g = round(grip*w_,3)
        add("tires","tire",f"{n} {w}",B["tire"],tier,int(80+tier*60+w*0.55),weight=round(w*0.045,1),stats={"grip_mult":g,"rolling_resistance":rr,"treadwear":max(40,int(600/grip**2))},extra={"width_mm":w,"drag_only":tier>=5})
for n,tier,wt in [("Steel Wheel Set",1,0),("Cast Alloy Set",1,-10),("Flow-Formed Set",2,-20),("Forged Lightweight Set",3,-30),("Magnesium Race Set",4,-40),("Drag Skinny Fronts (front)",3,-45),("Beadlock Pro Set",4,-25),("Carbon Wheel Set",5,-55)]:
    add("wheels","wheel",n,B["wheel"],tier,200+tier*480,weight=wt,stats={"response":max(0,-wt//12)})

# ======================= WEIGHT REDUCTION =======================
for n,tier,wt,note in [("Remove Rear Seats",1,-40,""),("Remove Spare & Jack",1,-30,""),("Lightweight Battery",1,-18,""),("Remove Sound Deadening/Carpet",2,-45,""),("Carbon-Fiber Hood",3,-22,""),
    ("Fiberglass Hood",2,-18,""),("Carbon-Fiber Trunk Lid",3,-12,""),("Polycarbonate Windows",3,-30,""),("Lightweight Bucket Seats",2,-25,""),("Delete AC/Power Steering",2,-35,""),
    ("Carbon Doors & Fenders Set",4,-60,""),("Strip Interior (race gutted)",4,-120,""),("Titanium Bolt Kit",4,-8,""),("Carbon Monocoque Panels",5,-150,""),("Half Roll Cage (adds stiffness)",3,+45,"adds weight"),
    ("Full Roll Cage",4,+90,"adds weight"),("Parachute Kit (drag)",3,+12,"")]:
    add("weight_reduction","weight_reduction",n,B["wt"],tier,60+abs(wt)*7+tier*120,weight=wt,stats={"comfort":-max(0,-wt//10),"chassis_stiffness":8 if "Cage" in n else 0},extra={"note":note} if note else None)

# ======================= META =======================
CATS = {}
for p in parts: CATS.setdefault(p["category"],{}).setdefault(p["subcategory"],0); CATS[p["category"]][p["subcategory"]]+=1
meta = {
 "_note":"Original part catalog: all brand and part names are invented. Numbers are game-balance values, not real products. Tune freely.",
 "rarity_rolls":{"common":[0.92,1.04],"uncommon":[0.94,1.06],"rare":[0.96,1.08],"epic":[0.97,1.10],"legendary":[0.98,1.12]},
 "rarity_drop_weight":{"common":60,"uncommon":25,"rare":10,"epic":4,"legendary":1},
 "stat_keys":{"hp_pct":"% of engine hp","tq_pct":"% of engine torque","hp_add":"flat hp added","curve_bias":"low/mid/top rpm-band redistribution in % (low <40% redline, mid 40-75%, top >75%)",
  "durability_hp_limit":"hp the part is rated for; build limit = min across installed engine parts","boost_psi_max":"max boost the unit can make","hp_ceiling":"hp the unit flows before choking",
  "weight_lb":"vehicle weight delta (negative saves weight)","grip_mult":"traction multiplier","launch_pct":"launch/traction bonus %","cooling":"heat removed (0-14)","heat":"heat added (0-10)"},
 "turbo_model":{"ref_redline_rpm":REF_REDLINE,"layout_mods":LAYOUT_MODS,"how_to_use":[
   "Pick the engine_fit band containing the engine displacement; use its spool_rpm, peak_boost_psi, boost_falloff_rpm, peak_hp_mult.",
   "Multiply spool_rpm by layout_mods[layout].spool and peak_hp_mult-1 by layout_mods[layout].peak.",
   "Boost(rpm) = 0 below spool_rpm, rises smoothly to peak_boost_psi at full_boost_rpm, and decays after boost_falloff_rpm when fit is choked.",
   "Final hp = min(engine_hp*peak_hp_mult, turbo hp_ceiling*1.05) before wastegate/boost controller/intercooler/ECU adjustments."]},
 "supercharger_model":{"boost_formula":"boost_psi = kit.boost_psi_ref * (crank_pulley_in / blower_pulley_in / kit.ref_drive_ratio)^1.1 (clamped to kit.boost_psi_max); centrifugal kits also scale with gear ratio parts and impeller",
   "parasitic_loss":"subtract kit.parasitic_loss_pct of crank hp before boost gain",
   "boost_shapes":{"flat_torque":"roots: boost from idle, strong low end, fades up top","early_flat":"twin-screw: efficient, early and flat","rising":"centrifugal: boost rises with rpm squared","massive_low_end":"drag blower: huge low end, big parasitic loss"}},
 "categories":CATS,"part_count":len(parts),
}
json.dump({**meta,"parts":parts},open(f"{OUT}/parts_database.json","w"),indent=1)
print(len(parts),"parts");
for c,v in CATS.items(): print(c,sum(v.values()),dict(v))
