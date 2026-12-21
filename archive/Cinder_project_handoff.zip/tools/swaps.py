import json
OUT = "/home/claude/cars"
# ref (dev-only reference), origin, layout, cyl, disp, asp, hp, tq, wt, redline, mount, bay, block_limit_hp, tier
E = [
 ("1.6L DOHC N/A","JDM","I4",4,1.6,"NA",128,108,230,7600,"front_long","compact",320,1),
 ("1.6L VTEC","JDM","I4",4,1.6,"NA",182,118,250,8400,"front_trans","compact",450,2),
 ("1.8L VTEC","JDM","I4",4,1.8,"NA",195,130,260,8400,"front_trans","compact",500,2),
 ("2.0L VTEC","JDM","I4",4,2.0,"NA",240,153,265,9000,"front_long","compact",600,3),
 ("2.0L i-VTEC","JDM","I4",4,2.0,"NA",220,152,270,8200,"front_trans","compact",600,2),
 ("2.4L i-VTEC","JDM","I4",4,2.4,"NA",205,170,285,7200,"front_trans","compact",650,2),
 ("2.0L Turbo (FWD hot hatch)","JDM","I4",4,2.0,"Single turbo",306,295,310,7000,"front_trans","compact",650,3),
 ("2.0L Turbo DOHC","JDM","I4",4,2.0,"Single turbo",247,203,290,7600,"front_long","compact",650,3),
 ("2.0L Turbo (rally)","JDM","I4",4,2.0,"Single turbo",286,289,330,7500,"front_trans","compact",850,3),
 ("2.0L Turbo (mid-engine)","JDM","I4",4,2.0,"Single turbo",252,224,300,7200,"mid_trans","compact",600,3),
 ("2.5L Boxer Turbo","JDM","Flat-4",4,2.5,"Single turbo",305,290,350,6800,"front_long","compact",550,3),
 ("2.4L Boxer N/A","JDM","Flat-4",4,2.4,"NA",228,184,320,7400,"front_long","compact",400,2),
 ("1.6L Turbo Triple","JDM","I3",3,1.6,"Single turbo",268,273,260,7000,"front_trans","compact",500,3),
 ("2.5L Straight-6 Turbo","JDM","I6",6,2.5,"Single turbo",276,260,430,7500,"front_long","mid",700,3),
 ("2.6L Twin-Turbo Straight-6","JDM","I6",6,2.6,"Twin turbo",276,260,480,8000,"front_long","mid",1000,4),
 ("3.0L Twin-Turbo Straight-6 (iron)","JDM","I6",6,3.0,"Twin turbo",320,315,520,7500,"front_long","mid",1500,5),
 ("3.0L Straight-6 N/A","JDM","I6",6,3.0,"NA",220,210,470,6800,"front_long","mid",1000,3),
 ("3.0L Turbo Straight-6 (modern)","JDM","I6",6,3.0,"Single turbo",382,369,430,7000,"front_long","mid",1000,4),
 ("3.5L V6 N/A","JDM","V6",6,3.5,"NA",306,268,400,7400,"front_long","mid",650,3),
 ("3.7L V6 N/A","JDM","V6",6,3.7,"NA",332,270,410,7500,"front_long","mid",650,3),
 ("3.8L V6 Twin-Turbo","JDM","V6",6,3.8,"Twin turbo",480,430,610,7000,"front_long","mid",1200,5),
 ("3.0L V6 Twin-Turbo","JDM","V6",6,3.0,"Twin turbo",400,350,430,7000,"front_long","mid",900,4),
 ("3.0L V6 Mid N/A","JDM","V6",6,3.0,"NA",270,210,350,8000,"mid_long","mid",600,3),
 ("2-Rotor 1.3L Sequential Turbo","JDM","Rotary (2-rotor)",2,1.3,"Sequential twin turbo",255,217,285,8000,"front_long","compact",600,4),
 ("2-Rotor 1.3L N/A","JDM","Rotary (2-rotor)",2,1.3,"NA",232,159,275,9000,"front_long","compact",450,3),
 ("3-Rotor 2.0L Turbo","JDM","Rotary (3-rotor)",3,2.0,"Twin turbo",350,300,380,8500,"front_long","mid",800,5),
 ("5.0L V8 N/A (Japanese luxury)","JDM","V8",8,5.0,"NA",467,389,500,7300,"front_long","large",800,4),
 ("5.7L Pushrod V8","US","V8",8,5.7,"NA",345,350,480,6200,"front_long","large",600,2),
 ("6.0L Pushrod V8 Truck","US","V8",8,6.0,"NA",300,360,520,5800,"front_long","large",700,2),
 ("6.2L Pushrod V8","US","V8",8,6.2,"NA",430,424,465,6600,"front_long","large",900,3),
 ("7.0L Pushrod V8","US","V8",8,7.0,"NA",505,470,470,7000,"front_long","large",1000,4),
 ("6.2L Pushrod V8 (modern)","US","V8",8,6.2,"NA",455,455,480,6600,"front_long","large",1000,4),
 ("6.2L Supercharged V8","US","V8",8,6.2,"Supercharged",650,650,520,6500,"front_long","large",1100,5),
 ("6.2L Supercharged V8 (Hellcat class)","US","V8",8,6.2,"Supercharged",707,650,560,6200,"front_long","large",1300,5),
 ("5.0L DOHC V8","US","V8",8,5.0,"NA",460,420,445,7500,"front_long","large",1000,4),
 ("5.2L Flat-Plane V8","US","V8",8,5.2,"NA",526,429,430,8250,"front_long","large",1000,5),
 ("5.2L Supercharged V8","US","V8",8,5.2,"Supercharged",760,625,520,7500,"front_long","large",1400,5),
 ("4.6L Modular V8","US","V8",8,4.6,"NA",260,302,450,6000,"front_long","large",550,1),
 ("5.0L Windsor V8 (small block)","US","V8",8,5.0,"NA",225,300,460,5500,"front_long","large",700,1),
 ("5.4L Supercharged V8","US","V8",8,5.4,"Supercharged",550,500,500,6500,"mid_long","large",1100,4),
 ("5.7L Hemi V8","US","V8",8,5.7,"NA",375,410,500,6000,"front_long","large",850,3),
 ("7.0L Big-Block V8","US","V8",8,7.4,"NA",450,500,650,5600,"front_long","xl",1000,3),
 ("7.0L Race Hemi V8","US","V8",8,7.0,"NA",425,490,650,6000,"front_long","xl",1200,4),
 ("8.4L V10","US","V10",10,8.4,"NA",640,600,700,6400,"front_long","xl",1100,5),
 ("3.8L Turbo V6 (classic)","US","V6",6,3.8,"Single turbo",276,360,380,5500,"front_long","mid",600,3),
 ("2.3L Turbo I4","US","I4",4,2.3,"Single turbo",350,350,330,6800,"front_trans","compact",600,3),
 ("2.0L Turbo I4 (modern)","EU","I4",4,2.0,"Single turbo",315,310,320,7000,"front_trans","compact",600,3),
 ("2.5L Turbo I5","EU","I5",5,2.5,"Single turbo",400,354,360,7000,"front_trans","compact",850,4),
 ("2.0L 16V N/A","EU","I4",4,2.0,"NA",232,181,270,7300,"front_long","compact",400,2),
 ("1.8L Turbo I4","EU","I4",4,1.8,"Single turbo",180,173,280,6500,"front_trans","compact",450,2),
 ("2.8L VR6","EU","V6",6,2.8,"NA",200,181,350,6300,"front_trans","compact",450,2),
 ("3.0L Straight-6 N/A (M)","EU","I6",6,3.0,"NA",240,225,430,7200,"front_long","mid",650,3),
 ("3.2L Straight-6 N/A (M)","EU","I6",6,3.2,"NA",333,262,420,8000,"front_long","mid",700,4),
 ("3.0L Twin-Turbo Straight-6 (N54-class)","EU","I6",6,3.0,"Twin turbo",300,300,430,7000,"front_long","mid",800,4),
 ("3.0L Twin-Turbo Straight-6 (S55-class)","EU","I6",6,3.0,"Twin turbo",425,406,440,7600,"front_long","mid",1000,4),
 ("3.0L Twin-Turbo Straight-6 (S58-class)","EU","I6",6,3.0,"Twin turbo",503,479,450,7200,"front_long","mid",1200,5),
 ("4.0L V8 N/A (high-rev)","EU","V8",8,4.0,"NA",414,295,445,8400,"front_long","large",800,4),
 ("5.0L V8 N/A (sport sedan)","EU","V8",8,5.0,"NA",394,369,480,7000,"front_long","large",700,3),
 ("6.2L V8 N/A (AMG-class)","EU","V8",8,6.2,"NA",451,443,520,7200,"front_long","large",900,4),
 ("4.0L Twin-Turbo V8","EU","V8",8,4.0,"Twin turbo",503,479,450,7000,"front_long","large",1200,5),
 ("4.5L Flat-Plane V8 N/A","EU","V8",8,4.5,"NA",562,398,430,9000,"mid_long","large",900,5),
 ("2.9L Twin-Turbo V8","EU","V8",8,2.9,"Twin turbo",471,426,440,7800,"mid_long","large",1000,5),
 ("5.2L V10 N/A","EU","V10",10,5.2,"NA",602,413,520,8700,"mid_long","large",1100,5),
 ("3.6L Flat-6 Twin-Turbo","EU","Flat-6",6,3.6,"Twin turbo",402,398,440,7200,"rear_long","mid",800,4),
 ("3.8L Flat-6 N/A","EU","Flat-6",6,3.8,"NA",435,317,420,8500,"rear_long","mid",700,4),
 ("4.0L Flat-6 N/A (high-rev)","EU","Flat-6",6,4.0,"NA",502,346,430,9000,"rear_long","mid",800,5),
 ("2.7L Flat-6 N/A (classic)","EU","Flat-6",6,2.7,"NA",210,188,350,6800,"rear_long","mid",400,2),
 ("Single-Motor Electric","JDM","Electric",0,0,"Electric",270,300,380,15000,"front_long","compact",900,3),
 ("Dual-Motor Electric","US","Electric",0,0,"Electric",670,700,780,16000,"front_long","mid",2000,4),
 ("Tri-Motor Electric","US","Electric",0,0,"Electric",1020,1050,900,17000,"front_long","large",2800,5),
]
NICK = {"JDM":"Kaze","US":"Thunder","EU":"Alpen"}
engs=[]; seen={}
for ref,orig,lay,cyl,d,asp,hp,tq,wt,red,mnt,bay,lim,tier in E:
    short={'NA':'NA','Single turbo':'T','Twin turbo':'TT','Sequential twin turbo':'ST','Supercharged':'SC','Electric':'EV'}[asp]
    nm=f"{NICK[orig]} {lay.replace(' (2-rotor)','-R2').replace(' (3-rotor)','-R3')} {d:.1f}L {short}" if d else f"{NICK[orig]} {ref.split()[0]}-Motor EV"
    seen[nm]=seen.get(nm,0)+1
    if seen[nm]>1: nm+=f" Mk{seen[nm]}"
    eid="eng_"+"".join(c if c.isalnum() else "_" for c in nm.lower()).strip("_")
    engs.append({"id":eid,"game_name":nm,"dev_reference":ref,"origin":orig,"layout":lay,"cylinders":cyl,"displacement_l":d,"aspiration":asp,
      "factory_hp":hp,"factory_torque_lbft":tq,"hp_per_liter":round(hp/d,1) if d else None,"weight_lb":wt,"redline_rpm":red,
      "native_mount":mnt,"bay_size":bay,"block_limit_hp":lim,"tier":tier,"rarity":["","common","uncommon","rare","epic","legendary"][tier],
      "price":int(1500+hp*9+tier*600),"swap_base_cost":int(1200+hp*2.2+tier*500),"swap_difficulty":min(5,max(1,tier)),
      "ecu_tier_required":2 if tier>=3 else 1,"valvetrain":("ohv" if (orig=="US" and lay in("V8","V6","V10") and "DOHC" not in ref and "Flat-Plane" not in ref and "Modular" not in ref and "Supercharged V8 (Hellcat" not in ref and "5.4L" not in ref and "5.2L" not in ref) else "dohc") if lay not in("Electric",) and not lay.startswith("Rotary") else ("n/a")})
ids=[e["id"] for e in engs]; assert len(ids)==len(set(ids)),[i for i in ids if ids.count(i)>1]

# ---------- car bay map ----------
cars=json.load(open(f"{OUT}/car_database.json"))["cars"]
TRANS_AWD=("Golf R","GR Yaris","Focus RS","RS3","A45","TT RS")
MID_TRANS=("MR2","Exige")
def mount(c):
    dr=c["drivetrain"]; m=c["model"]
    if "Rear" in dr: return "rear_long"
    if "Mid" in dr: return "mid_trans" if any(x in m for x in MID_TRANS) else "mid_long"
    if dr=="FWD" or any(x in (c["make"]+" "+m) for x in TRANS_AWD) or "Civic" in m or "Golf" in m:
        return "front_trans"
    return "front_long"
def bay(c):
    if c["engine_layout"]=="Electric": return "large"
    d=c["displacement_l"]; lay=c["engine_layout"]
    if lay in("V10",) or d>=6.5: return "xl"
    if lay=="V8": return "large"
    if lay in("I6","V6","Rotary (2-rotor)","Flat-6") and d>=2.5: return "mid"
    if "Mid" in c["drivetrain"] and lay in ("V8","V10"): return "large"
    return "compact"
def est_wt(c):
    d=c["displacement_l"] or 0
    f=0.9 if c["engine_layout"].startswith("Rotary") else 1.0
    if c["engine_layout"]=="Electric": return 700
    return int((135+58*d)*f)
bay_map=[{"car_id":c["id"],"stock_bay":bay(c),"stock_mount":mount(c),"stock_drivetrain":c["drivetrain"],"est_stock_engine_weight_lb":est_wt(c)} for c in cars]

rules={
 "bay_order":["compact","mid","large","xl"],
 "mount_types":["front_long","front_trans","mid_long","mid_trans","rear_long"],
 "all_swaps_allowed":True,
 "cost_formula":"total = engine.price + engine.swap_base_cost + mount_cost[car_mount][engine_mount] + oversize_steps*oversize_cost + drivetrain_conversion_cost + harness_cost",
 "oversize_cost_per_step":2800,"oversize_difficulty_per_step":1,"oversize_front_weight_bias_pct_per_step":1.5,
 "harness_cost":900,
 "mount_cost":{
   "same":0,
   "front_long_to_front_trans":2400,"front_trans_to_front_long":2400,
   "front_to_mid":6500,"front_to_rear":7500,"mid_to_front":6500,"mid_to_mid_other":2200,"rear_to_front":7500,"rear_to_mid":8500,"mid_to_rear":8500},
 "mount_difficulty_add":{"same":0,"front_long_to_front_trans":1,"front_to_mid":2,"front_to_rear":3,"mid_to_front":2,"rear_to_front":3,"mid_to_rear":3,"rear_to_mid":3},
 "drivetrain_conversion":{"description":"If engine native mount is transverse and car is RWD/AWD-long (or vice versa) a transaxle/driveline conversion is bundled","cost":3200,"difficulty_add":1},
 "auto_bundled_parts":["engine_mount_kit","wiring_harness","driveshaft_or_axle_adapter","ecu_minimum_tier = engine.ecu_tier_required"],
 "required_support_if_hp_over_stock":{"radiator_tier_min":"ceil(engine.factory_hp/250)","fuel_pump_hp_support_min":"engine.factory_hp*1.15"},
 "stat_transfer":{"hp":"engine.factory_hp","torque":"engine.factory_torque_lbft","redline_rpm":"engine.redline_rpm","aspiration":"engine.aspiration","layout":"engine.layout",
   "weight_delta_lb":"engine.weight_lb - car.est_stock_engine_weight_lb","engine_displacement":"engine.displacement_l","build_hp_limit":"engine.block_limit_hp (raised by block/internals parts)"},
 "swap_resets_parts":["turbo","supercharger","intake(manifold)","internals","exhaust(header)","intercooler(if aspiration changes)","fuel(injectors)","ecu(mapping only)","rotary"],
 "swap_keeps_parts":["tires","wheels","weight_reduction","suspension","drivetrain(clutch/diff/axles if torque capacity ok)","cooling(radiator)","exhaust(catback/muffler)","ecu(unit)"],
 "weight_distribution":"front_bias_pct = 50ish + (engine_weight_delta / car_weight)*35; oversize adds bias; mid/rear swaps shift opposite",
 "aspiration_note":"Engine keeps its own factory_hp as the base; parts then add on top. Engine aspiration decides whether turbo/supercharger kits are compatible (NA engines accept either).",
 "swap_failure_rng":{"enabled":False,"idea":"optional 'rough swap' roll: hp_mult 0.97-1.03 and reliability quirk at rare tiers"},
}
crates={"engine_crate_tiers":[{"crate":"Junkyard Crate","odds":{"common":0.70,"uncommon":0.25,"rare":0.05}},{"crate":"Builder Crate","odds":{"uncommon":0.45,"rare":0.40,"epic":0.15}},{"crate":"Legend Crate","odds":{"rare":0.45,"epic":0.40,"legendary":0.15}}],
        "note":"Optional RNG: engines can also be bought directly with in-game cash at list price. Show odds in-app."}
json.dump({"_note":"Original engine-swap system. 'dev_reference' names the real-world engine each entry is inspired by; REMOVE it before shipping and use game_name only.",
           "swap_rules":rules,"engine_crates":crates,"engines":engs,"car_bay_map":bay_map},open(f"{OUT}/engine_swaps.json","w"),indent=1)

# ---------- sanity: example swaps ----------
bm={b["car_id"]:b for b in bay_map}; cm={c["id"]:c for c in cars}
def cost(car_id,eng):
    b=bm[car_id]; steps=max(0,rules["bay_order"].index(eng["bay_size"])-rules["bay_order"].index(b["stock_bay"]))
    cm_=b["stock_mount"]; em=eng["native_mount"]
    if cm_==em: mc=0
    elif cm_.startswith("front") and em.startswith("front"): mc=2400
    elif cm_.startswith("front") and em.startswith("mid"): mc=6500
    elif cm_.startswith("front") and em.startswith("rear"): mc=7500
    elif cm_.startswith("mid") and em.startswith("front"): mc=6500
    elif cm_.startswith("mid") and em.startswith("mid"): mc=2200
    elif cm_.startswith("rear") and em.startswith("front"): mc=7500
    else: mc=8500
    return eng["price"]+eng["swap_base_cost"]+mc+steps*2800+900
ae=[k for k in cm if "ae86" in k.lower() or "sprinter" in k][0]
sup=[e for e in engs if "I6" in e["layout"] and e["aspiration"]=="Twin turbo" and e["displacement_l"]==3.0 and e["origin"]=="JDM"][0]
print(len(engs),"engines;",len(bay_map),"cars mapped")
print("example:",cm[ae]["model"],"<-",sup["game_name"],"cost",cost(ae,sup),"oversize steps",max(0,["compact","mid","large","xl"].index(sup["bay_size"])-0))
from collections import Counter
print(Counter(b["stock_bay"] for b in bay_map),Counter(b["stock_mount"] for b in bay_map))
