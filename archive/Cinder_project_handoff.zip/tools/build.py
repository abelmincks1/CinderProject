import json, re
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

# make, model, gen/trim, chassis, y0, y1, origin, spec_market, body, drive, engine_code, layout, disp_L, aspiration, hp, tq_lbft, weight_lb, trans, tuner_popularity(1-5)
T, N = "Turbo", "NA"
CARS = [
# ---------------- JDM ----------------
("Toyota","Supra Turbo","A80","JZA80",1993,1998,"JDM","US","Coupe","RWD","2JZ-GTE","I6",3.0,"Twin turbo",320,315,3450,"6MT",5),
("Toyota","GR Supra 3.0","A90","DB",2020,2022,"JDM","US","Coupe","RWD","B58B30","I6",3.0,"Single turbo",335,365,3400,"8AT",4),
("Toyota","Sprinter Trueno / Corolla Levin","AE86","AE86",1983,1987,"JDM","JDM","Coupe","RWD","4A-GE","I4",1.6,N,128,108,2000,"5MT",5),
("Toyota","MR2 Turbo","SW20","SW20",1991,1995,"JDM","US","Coupe","RWD-Mid","3S-GTE","I4",2.0,"Single turbo",200,200,2900,"5MT",4),
("Toyota","Chaser Tourer V","JZX100","JZX100",1996,2001,"JDM","JDM","Sedan","RWD","1JZ-GTE","I6",2.5,"Single turbo",276,280,3400,"5MT",4),
("Toyota","GR86","ZN8","ZN8",2022,2024,"JDM","US","Coupe","RWD","FA24D","Flat-4",2.4,N,228,184,2850,"6MT",5),
("Toyota","GR Yaris","GXPA16","GXPA16",2020,2024,"JDM","EU","Hatchback","AWD","G16E-GTS","I3",1.6,"Single turbo",268,273,2950,"6MT",4),
("Toyota","Celica GT-Four","ST205","ST205",1994,1999,"JDM","JDM","Hatchback","AWD","3S-GTE","I4",2.0,"Single turbo",252,224,3100,"5MT",3),
("Toyota","Altezza RS200 / IS300","SXE10","SXE10",1998,2005,"JDM","JDM","Sedan","RWD","3S-GE","I4",2.0,N,200,148,2900,"6MT",3),
("Lexus","RC F","USC10","USC10",2015,2022,"JDM","US","Coupe","RWD","2UR-GSE","V8",5.0,N,467,389,3950,"8AT",3),
("Nissan","Skyline GT-R","R32","BNR32",1989,1994,"JDM","JDM","Coupe","AWD","RB26DETT","I6",2.6,"Twin turbo",276,260,3200,"5MT",5),
("Nissan","Skyline GT-R","R33","BCNR33",1995,1998,"JDM","JDM","Coupe","AWD","RB26DETT","I6",2.6,"Twin turbo",276,289,3500,"5MT",5),
("Nissan","Skyline GT-R","R34","BNR34",1999,2002,"JDM","JDM","Coupe","AWD","RB26DETT","I6",2.6,"Twin turbo",276,289,3450,"6MT",5),
("Nissan","GT-R","R35","R35",2009,2023,"JDM","US","Coupe","AWD","VR38DETT","V6",3.8,"Twin turbo",480,430,3850,"6DCT",5),
("Nissan","240SX / Silvia","S13","S13",1989,1994,"JDM","US","Coupe","RWD","SR20DET","I4",2.0,"Single turbo",197,195,2600,"5MT",5),
("Nissan","Silvia Spec-R","S15","S15",1999,2002,"JDM","JDM","Coupe","RWD","SR20DET","I4",2.0,"Single turbo",247,203,2750,"6MT",5),
("Nissan","350Z","Z33","Z33",2003,2008,"JDM","US","Coupe","RWD","VQ35DE","V6",3.5,N,306,268,3200,"6MT",4),
("Nissan","370Z","Z34","Z34",2009,2020,"JDM","US","Coupe","RWD","VQ37VHR","V6",3.7,N,332,270,3300,"6MT",4),
("Nissan","Z","RZ34","RZ34",2023,2024,"JDM","US","Coupe","RWD","VR30DDTT","V6",3.0,"Twin turbo",400,350,3500,"6MT",4),
("Nissan","Fairlady Z 240Z","S30","S30",1970,1973,"JDM","US","Coupe","RWD","L24","I6",2.4,N,151,146,2300,"4MT",3),
("Nissan","Skyline 2000GT-R","KPGC10","KPGC10",1970,1972,"JDM","JDM","Coupe","RWD","S20","I6",2.0,N,158,131,2380,"5MT",3),
("Nissan","Skyline GT-T","R34","ER34",1998,2001,"JDM","JDM","Coupe","RWD","RB25DET","I6",2.5,"Single turbo",276,260,2900,"5MT",4),
("Honda","Civic Type R","EK9","EK9",1997,2000,"JDM","JDM","Hatchback","FWD","B16B","I4",1.6,N,182,118,2400,"5MT",4),
("Honda","Integra Type R","DC2","DC2",1997,2001,"JDM","US","Coupe","FWD","B18C5","I4",1.8,N,195,130,2600,"5MT",5),
("Honda","S2000","AP1","AP1",2000,2003,"JDM","US","Roadster","RWD","F20C","I4",2.0,N,240,153,2800,"6MT",5),
("Honda","NSX","NA1","NA1",1991,2001,"JDM","US","Coupe","RWD-Mid","C30A","V6",3.0,N,270,210,3000,"5MT",4),
("Honda","Civic Type R","FK8","FK8",2017,2021,"JDM","US","Hatchback","FWD","K20C1","I4",2.0,"Single turbo",306,295,3100,"6MT",4),
("Honda","Civic Type R","FL5","FL5",2023,2024,"JDM","US","Hatchback","FWD","K20C1","I4",2.0,"Single turbo",315,310,3200,"6MT",4),
("Honda","Civic Si Hatch","EG","EG6",1992,1995,"JDM","US","Hatchback","FWD","B16A2","I4",1.6,N,160,111,2300,"5MT",5),
("Mazda","RX-7","FD3S","FD3S",1993,2002,"JDM","US","Coupe","RWD","13B-REW","Rotary (2-rotor)",1.3,"Sequential twin turbo",255,217,2800,"5MT",5),
("Mazda","RX-7 Turbo II","FC3S","FC3S",1986,1991,"JDM","US","Coupe","RWD","13B-T","Rotary (2-rotor)",1.3,"Single turbo",182,183,2900,"5MT",4),
("Mazda","RX-8","SE3P","SE3P",2004,2011,"JDM","US","Coupe","RWD","13B-MSP Renesis","Rotary (2-rotor)",1.3,N,232,159,3000,"6MT",3),
("Mazda","MX-5 Miata","NA","NA6CE",1990,1997,"JDM","US","Roadster","RWD","B6ZE","I4",1.6,N,116,100,2100,"5MT",5),
("Mazda","MX-5 Miata","ND","ND",2016,2024,"JDM","US","Roadster","RWD","PE-VPS","I4",2.0,N,155,148,2300,"6MT",5),
("Mazda","Mazdaspeed3","BL","BL",2010,2013,"JDM","US","Hatchback","FWD","MZR DISI L3-VDT","I4",2.3,"Single turbo",263,280,3200,"6MT",4),
("Subaru","WRX STI","GD","GDB",2004,2007,"JDM","US","Sedan","AWD","EJ257","Flat-4",2.5,"Single turbo",300,300,3263,"6MT",5),
("Subaru","Impreza 22B STI","GC8","GC8",1998,1998,"JDM","JDM","Coupe","AWD","EJ22G","Flat-4",2.2,"Single turbo",276,268,2940,"5MT",4),
("Subaru","WRX STI","VA","VAB",2015,2021,"JDM","US","Sedan","AWD","EJ257","Flat-4",2.5,"Single turbo",305,290,3400,"6MT",5),
("Subaru","BRZ","ZD8","ZD8",2022,2024,"JDM","US","Coupe","RWD","FA24D","Flat-4",2.4,N,228,184,2850,"6MT",4),
("Mitsubishi","Lancer Evolution IX MR","CT9A","CT9A",2006,2007,"JDM","US","Sedan","AWD","4G63","I4",2.0,"Single turbo",286,289,3290,"5MT",5),
("Mitsubishi","Lancer Evolution X GSR","CZ4A","CZ4A",2008,2015,"JDM","US","Sedan","AWD","4B11T","I4",2.0,"Single turbo",291,300,3500,"5MT",5),
("Mitsubishi","3000GT VR-4","Z16A","Z16A",1991,1999,"JDM","US","Coupe","AWD","6G72 TT","V6",3.0,"Twin turbo",320,315,3700,"6MT",3),
("Mitsubishi","Eclipse GSX","2G","D32A",1995,1999,"JDM","US","Coupe","AWD","4G63T","I4",2.0,"Single turbo",210,214,3100,"5MT",4),
# ---------------- US ----------------
("Ford","Mustang GT","S550","S550",2018,2023,"US","US","Coupe","RWD","Coyote Gen3","V8",5.0,N,460,420,3700,"6MT",5),
("Ford","Mustang 5.0 LX","Fox Body","Fox",1987,1993,"US","US","Coupe","RWD","5.0 HO","V8",5.0,N,205,270,3100,"5MT",5),
("Ford","Mustang Shelby GT500","S550","S550",2020,2022,"US","US","Coupe","RWD","5.2 Predator","V8",5.2,"Supercharged",760,625,4170,"7DCT",4),
("Ford","Mustang Shelby GT350","S550","S550",2016,2020,"US","US","Coupe","RWD","5.2 Voodoo","V8",5.2,N,526,429,3760,"6MT",4),
("Ford","Mustang Boss 302","1969","1969",1969,1970,"US","US","Coupe","RWD","302 Boss","V8",4.9,N,290,290,3200,"4MT",3),
("Ford","Focus RS","Mk3","Mk3",2016,2018,"US","US","Hatchback","AWD","EcoBoost 2.3","I4",2.3,"Single turbo",350,350,3500,"6MT",4),
("Ford","GT","Gen1","Gen1",2005,2006,"US","US","Coupe","RWD-Mid","5.4 SC","V8",5.4,"Supercharged",550,500,3400,"6MT",3),
("Chevrolet","Camaro SS","6th gen","A1XC",2016,2023,"US","US","Coupe","RWD","LT1","V8",6.2,N,455,455,3700,"6MT",5),
("Chevrolet","Camaro ZL1","6th gen","A1XC",2017,2023,"US","US","Coupe","RWD","LT4","V8",6.2,"Supercharged",650,650,3900,"6MT",4),
("Chevrolet","Camaro Z/28","1st gen","1969",1969,1969,"US","US","Coupe","RWD","302 Z/28","V8",4.9,N,290,290,3300,"4MT",4),
("Chevrolet","Corvette Z06","C5","C5",2001,2004,"US","US","Coupe","RWD","LS6","V8",5.7,N,405,400,3118,"6MT",4),
("Chevrolet","Corvette Z06","C6","C6",2006,2013,"US","US","Coupe","RWD","LS7","V8",7.0,N,505,470,3130,"6MT",5),
("Chevrolet","Corvette Z06","C7","C7",2015,2019,"US","US","Coupe","RWD","LT4","V8",6.2,"Supercharged",650,650,3524,"7MT",4),
("Chevrolet","Corvette Stingray","C8","C8",2020,2024,"US","US","Coupe","RWD-Mid","LT2","V8",6.2,N,490,465,3535,"8DCT",4),
("Chevrolet","Chevelle SS 454","LS6","1970",1970,1970,"US","US","Coupe","RWD","LS6 454","V8",7.4,N,450,500,3800,"4MT",4),
("Cadillac","CTS-V","3rd gen","A1SL",2016,2019,"US","US","Sedan","RWD","LT4","V8",6.2,"Supercharged",640,630,4144,"8AT",3),
("Dodge","Challenger SRT Hellcat","LC","LC",2015,2023,"US","US","Coupe","RWD","6.2 Hellcat","V8",6.2,"Supercharged",707,650,4450,"6MT",5),
("Dodge","Charger R/T 440","B-body","1969",1969,1970,"US","US","Coupe","RWD","440 Magnum","V8",7.2,N,375,480,3900,"4MT",4),
("Dodge","Viper SRT","VX I","VX",2013,2017,"US","US","Coupe","RWD","8.4 V10","V10",8.4,N,640,600,3380,"6MT",4),
("Buick","Grand National GNX","G-body","GNX",1987,1987,"US","US","Coupe","RWD","3.8 Turbo","V6",3.8,"Single turbo",276,360,3500,"4AT",4),
("Tesla","Model S Plaid","Gen1","Plaid",2021,2024,"US","US","Sedan","AWD","Tri-motor","Electric",0.0,"Electric",1020,1050,4766,"1-speed",3),
# ---------------- EU ----------------
("BMW","M3","E30","E30",1987,1991,"EU","EU","Coupe","RWD","S14B23","I4",2.3,N,197,177,2700,"5MT",4),
("BMW","M3","E36","E36",1995,1999,"EU","US","Coupe","RWD","S50B30US","I6",3.0,N,240,225,3200,"5MT",5),
("BMW","M3","E46","E46",2001,2006,"EU","US","Coupe","RWD","S54B32","I6",3.2,N,333,262,3415,"6MT",5),
("BMW","M3","E92","E92",2008,2013,"EU","US","Coupe","RWD","S65B40","V8",4.0,N,414,295,3704,"6MT",4),
("BMW","M3","F80","F80",2015,2018,"EU","US","Sedan","RWD","S55B30","I6",3.0,"Twin turbo",425,406,3540,"6MT",5),
("BMW","M3 Competition","G80","G80",2021,2024,"EU","US","Sedan","RWD","S58B30","I6",3.0,"Twin turbo",503,479,3900,"8AT",5),
("BMW","335i","E92","E92",2007,2010,"EU","US","Coupe","RWD","N54B30","I6",3.0,"Twin turbo",300,300,3600,"6MT",5),
("BMW","M5","E39","E39",1999,2003,"EU","US","Sedan","RWD","S62B50","V8",5.0,N,394,369,3850,"6MT",3),
("BMW","2002tii","E10","E10",1971,1974,"EU","EU","Coupe","RWD","M10","I4",2.0,N,128,131,2200,"4MT",3),
("Volkswagen","Golf GTI","Mk1","Typ 17",1983,1984,"EU","US","Hatchback","FWD","1.8 8V","I4",1.8,N,90,100,1800,"5MT",4),
("Volkswagen","Golf GTI","Mk7.5","Mk7",2018,2021,"EU","US","Hatchback","FWD","EA888 Gen3","I4",2.0,"Single turbo",220,258,3050,"6MT",5),
("Volkswagen","Golf R","Mk7","Mk7",2015,2019,"EU","US","Hatchback","AWD","EA888 Gen3","I4",2.0,"Single turbo",292,280,3400,"6MT",5),
("Volkswagen","Golf R","Mk8","Mk8",2022,2024,"EU","US","Hatchback","AWD","EA888 Gen4","I4",2.0,"Single turbo",315,310,3600,"6MT",4),
("Audi","RS3","8V","8V",2017,2020,"EU","EU","Sedan","AWD","DAZA 2.5 TFSI","I5",2.5,"Single turbo",400,354,3500,"7DCT",4),
("Audi","TT RS","8S","8S",2018,2023,"EU","US","Coupe","AWD","DAZA 2.5 TFSI","I5",2.5,"Single turbo",400,354,3300,"7DCT",3),
("Audi","R8 V10","Type 42","42",2010,2015,"EU","US","Coupe","AWD-Mid","5.2 FSI","V10",5.2,N,525,391,3600,"6MT",4),
("Audi","RS6 Avant","C7","C7",2014,2018,"EU","EU","Wagon","AWD","4.0 TFSI","V8",4.0,"Twin turbo",560,516,4400,"8AT",4),
("Audi","S4","B5","B5",2000,2002,"EU","US","Sedan","AWD","2.7T","V6",2.7,"Twin turbo",250,258,3600,"6MT",4),
("Porsche","911 Turbo","993","993",1996,1998,"EU","US","Coupe","AWD","M64/60","Flat-6",3.6,"Twin turbo",402,398,3200,"6MT",4),
("Porsche","911 GT3","997.2","997",2010,2011,"EU","US","Coupe","RWD-Rear","M97/76","Flat-6",3.8,N,435,317,3075,"6MT",4),
("Porsche","911 GT3","992","992",2022,2024,"EU","US","Coupe","RWD-Rear","MA1.76","Flat-6",4.0,N,502,346,3126,"6MT",4),
("Porsche","911 Turbo S","992","992",2021,2024,"EU","US","Coupe","AWD-Rear","MA1.01","Flat-6",3.7,"Twin turbo",640,590,3636,"8DCT",4),
("Porsche","718 Cayman GT4","982","982",2020,2024,"EU","US","Coupe","RWD-Mid","MA1.75","Flat-6",4.0,N,414,309,3200,"6MT",3),
("Porsche","944 Turbo","951","951",1986,1991,"EU","US","Coupe","RWD","M44/51","I4",2.5,"Single turbo",217,243,3000,"5MT",3),
("Porsche","911 Carrera RS 2.7","Classic","911",1973,1973,"EU","EU","Coupe","RWD-Rear","911/83","Flat-6",2.7,N,210,188,2400,"5MT",3),
("Mercedes-Benz","190E 2.5-16 Evo II","W201","W201",1990,1990,"EU","EU","Sedan","RWD","M102 2.5-16","I4",2.5,N,232,181,3000,"5MT",3),
("Mercedes-AMG","C63","W204","W204",2008,2014,"EU","US","Sedan","RWD","M156","V8",6.2,N,451,443,3900,"7AT",4),
("Mercedes-AMG","A45","W176","W176",2016,2018,"EU","EU","Hatchback","AWD","M133","I4",2.0,"Single turbo",375,350,3400,"7DCT",4),
("Mercedes-AMG","GT S","C190","C190",2016,2020,"EU","US","Coupe","RWD","M178","V8",4.0,"Twin turbo",503,479,3800,"7DCT",3),
("Lamborghini","Huracan LP610-4","LP610","LP610",2015,2019,"EU","US","Coupe","AWD-Mid","5.2 V10","V10",5.2,N,602,413,3422,"7DCT",3),
("Lamborghini","Gallardo LP560-4","L140","L140",2009,2013,"EU","US","Coupe","AWD-Mid","5.2 V10","V10",5.2,N,552,398,3400,"6MT",3),
("Ferrari","458 Italia","F142","F142",2010,2015,"EU","US","Coupe","RWD-Mid","F136 FB","V8",4.5,N,562,398,3274,"7DCT",3),
("Ferrari","F40","F40","F120",1987,1992,"EU","EU","Coupe","RWD-Mid","F120A","V8",2.9,"Twin turbo",471,426,2425,"5MT",3),
("McLaren","720S","P14","P14",2018,2022,"EU","US","Coupe","RWD-Mid","M840T","V8",4.0,"Twin turbo",710,568,3200,"7DCT",3),
("Lotus","Exige S","Series 3","Exige",2012,2015,"EU","US","Coupe","RWD-Mid","2GR-FE SC","V6",3.5,"Supercharged",345,295,2380,"6MT",4),
("Alfa Romeo","Giulia Quadrifoglio","952","952",2017,2024,"EU","US","Sedan","RWD","690T","V6",2.9,"Twin turbo",505,443,3800,"8AT",3),
("Ford","Focus RS","Mk2","Mk2",2010,2011,"EU","EU","Hatchback","FWD","Duratec RS 2.5","I5",2.5,"Single turbo",300,324,3300,"6MT",4),
("Renault","Megane RS 275 Trophy","Mk3","Mk3",2014,2016,"EU","EU","Hatchback","FWD","F4Rt","I4",2.0,"Single turbo",271,265,3100,"6MT",3),
("Mini","Cooper S","R53","R53",2002,2006,"EU","US","Hatchback","FWD","W11B16A","I4",1.6,"Supercharged",163,155,2700,"6MT",4),
("Peugeot","205 GTI 1.9","205","205",1988,1992,"EU","EU","Hatchback","FWD","XU9JA","I4",1.9,N,128,119,2000,"5MT",3),
("Fiat","500 Abarth","312","312",2012,2019,"EU","US","Hatchback","FWD","1.4 T-Jet","I4",1.4,"Single turbo",160,170,2500,"5MT",3),
]

# ------- rating config -------
CFG = dict(w_hp=0.70, w_tq=0.30, trac_RWD=1.00, trac_FWD=0.94, trac_AWD=1.08,
           mid_bonus=0.03, pw_floor=40.0, pw_ceiling=230.0, curve_exp=0.60, rating_min=100, rating_max=999)
CLASSES = [("D",100,299),("C",300,399),("B",400,499),("A",500,599),("S",600,699),("R",700,799),("P",800,899),("X",900,999)]

def trac(drive):
    base = drive.split("-")[0]
    t = CFG["trac_"+base]
    if "Mid" in drive or "Rear" in drive: t += CFG["mid_bonus"]
    return t

def rating(hp,tq,w,drive):
    eff = (CFG["w_hp"]*hp/w*1000 + CFG["w_tq"]*tq/w*1000) * trac(drive)
    x = max(0,(eff-CFG["pw_floor"])/(CFG["pw_ceiling"]-CFG["pw_floor"]))**CFG["curve_exp"]
    return max(CFG["rating_min"], min(CFG["rating_max"], round(CFG["rating_min"] + x*(CFG["rating_max"]-CFG["rating_min"]))))

def cls(r):
    for c,a,b in CLASSES:
        if a<=r<=b: return c
    return "X"

def slug(*p): return re.sub(r"[^a-z0-9]+","_","_".join(str(x) for x in p).lower()).strip("_")

KEYS = ["make","model","generation","chassis_code","year_start","year_end","origin","spec_market","body","drivetrain",
        "engine_code","engine_layout","displacement_l","aspiration","factory_hp","factory_torque_lbft","curb_weight_lb",
        "transmission","tuner_popularity"]
rows=[]; seen=set()
for c in CARS:
    d=dict(zip(KEYS,c))
    i=slug(d["make"],d["model"],d["generation"],d["year_start"])
    assert i not in seen, i; seen.add(i)
    d["id"]=i
    d["hp_per_liter"]= round(d["factory_hp"]/d["displacement_l"],1) if d["displacement_l"] else None
    d["hp_per_1000lb"]=round(d["factory_hp"]/d["curb_weight_lb"]*1000,1)
    d["base_rating"]=rating(d["factory_hp"],d["factory_torque_lbft"],d["curb_weight_lb"],d["drivetrain"])
    d["base_class"]=cls(d["base_rating"])
    d["game_name"]=""   # fill with your own fictional name before shipping
    rows.append(d)
rows.sort(key=lambda r:(r["origin"],r["make"],r["model"],r["year_start"]))
ORDER=["id","game_name"]+KEYS+["hp_per_liter","hp_per_1000lb","base_rating","base_class"]
rows=[{k:r[k] for k in ORDER} for r in rows]

meta={"_note":"Factory specs compiled from general knowledge; approximate and market/year dependent. Verify against manufacturer data before shipping. hp = SAE-style crank hp; weight = curb weight in lb.",
      "rating_config":CFG,"classes":[{"class":c,"min":a,"max":b} for c,a,b in CLASSES],"cars":rows}
json.dump(meta,open("/home/claude/cars/car_database.json","w"),indent=2)

# ------- xlsx -------
wb=Workbook()
cfg=wb.active; cfg.title="Config"
cfg.append(["Parameter","Value","Notes"])
notes={"w_hp":"Weight of hp-per-weight in rating","w_tq":"Weight of torque-per-weight","trac_RWD":"Traction factor RWD","trac_FWD":"Traction factor FWD","trac_AWD":"Traction factor AWD","mid_bonus":"Added to traction for mid/rear-engine layouts","curve_exp":"Curve exponent (<1 spreads low/mid cars apart)","pw_floor":"Effective power/weight mapped to min rating","pw_ceiling":"Effective power/weight mapped to max rating","rating_min":"Lowest rating","rating_max":"Highest rating"}
ref={}
for r,(k,v) in enumerate(CFG.items(),start=2):
    cfg.append([k,v,notes[k]]); ref[k]=f"Config!$B${r}"
cfg.append([]); cfg.append(["Class","Min","Max"])
c0=cfg.max_row+1
for c,a,b in CLASSES: cfg.append([c,a,b])
cls_rng=f"Config!$A${c0}:$C${c0+len(CLASSES)-1}"

ws=wb.create_sheet("Cars")
heads=[h for h in ORDER]
ws.append(heads)
col={h:get_column_letter(i+1) for i,h in enumerate(heads)}
for n,r in enumerate(rows,start=2):
    vals=[r[h] for h in heads]
    ws.append(vals)
    hp,tq,w,dr=(f"{col[k]}{n}" for k in ("factory_hp","factory_torque_lbft","curb_weight_lb","drivetrain"))
    ws[f"{col['hp_per_1000lb']}{n}"]=f"=ROUND({hp}/{w}*1000,1)"
    if r["displacement_l"]:
        ws[f"{col['hp_per_liter']}{n}"]=f"=ROUND({hp}/{col['displacement_l']}{n},1)"
    t=(f'IF(LEFT({dr},3)="RWD",{ref["trac_RWD"]},IF(LEFT({dr},3)="FWD",{ref["trac_FWD"]},{ref["trac_AWD"]}))'
       f'+IF(OR(ISNUMBER(SEARCH("Mid",{dr})),ISNUMBER(SEARCH("Rear",{dr}))),{ref["mid_bonus"]},0)')
    eff=f'(({ref["w_hp"]}*{hp}/{w}*1000+{ref["w_tq"]}*{tq}/{w}*1000)*({t}))'
    x=f'POWER(MAX(0,({eff}-{ref["pw_floor"]})/({ref["pw_ceiling"]}-{ref["pw_floor"]})),{ref["curve_exp"]})'
    ws[f"{col['base_rating']}{n}"]=(f'=MAX({ref["rating_min"]},MIN({ref["rating_max"]},ROUND({ref["rating_min"]}+{x}*({ref["rating_max"]}-{ref["rating_min"]}),0)))')
    ws[f"{col['base_class']}{n}"]=f'=LOOKUP({col["base_rating"]}{n},Config!$B${c0}:$B${c0+len(CLASSES)-1},Config!$A${c0}:$A${c0+len(CLASSES)-1})'
hf=PatternFill("solid",fgColor="1F2937")
for s in (cfg,ws):
    for c in s[1] if s is ws else (s[1],):
        pass
for cell in ws[1]+cfg[1]:
    cell.font=Font(bold=True,color="FFFFFF"); cell.fill=hf; cell.alignment=Alignment(wrap_text=True,vertical="center")
for i,h in enumerate(heads,start=1):
    ws.column_dimensions[get_column_letter(i)].width=max(11,min(26,len(h)+4))
ws.column_dimensions["A"].width=34; ws.column_dimensions["C"].width=16; ws.column_dimensions["D"].width=22
ws.freeze_panes="E2"; ws.auto_filter.ref=ws.dimensions
cfg.column_dimensions["A"].width=16; cfg.column_dimensions["C"].width=52

dd=wb.create_sheet("Field Dictionary")
dd.append(["Field","Meaning"])
for k,v in [("id","Stable unique key for code"),("game_name","Your own fictional in-game name (fill before shipping)"),("origin","JDM / US / EU grouping for game regions"),("spec_market","Market the factory numbers describe"),("drivetrain","FWD / RWD / AWD, with -Mid or -Rear for engine position"),("engine_layout","Cylinder layout: I4, I6, V8, Flat-6, Rotary, Electric"),("aspiration","NA, single/twin turbo, supercharged, electric"),("factory_hp / torque","Stock output, hp and lb-ft"),("curb_weight_lb","Approximate stock curb weight"),("tuner_popularity","1-5 subjective aftermarket/tuning scene popularity"),("hp_per_1000lb","Derived power-to-weight"),("base_rating / base_class","Derived stock Performance Rating 100-999 and class; edit Config to retune")]:
    dd.append([k,v])
dd.column_dimensions["A"].width=26; dd.column_dimensions["B"].width=80
for cell in dd[1]: cell.font=Font(bold=True)
wb.move_sheet("Cars",offset=-1)
wb.save("/home/claude/cars/car_database.xlsx")

from collections import Counter
print(len(rows),"cars", Counter(r["origin"] for r in rows))
print(sorted(Counter(r["base_class"] for r in rows).items()))
for r in sorted(rows,key=lambda r:r["base_rating"]):
    if r["make"] in ("Toyota","Nissan","Dodge","Tesla","Ferrari","McLaren","Mazda","Honda") : print(r["base_rating"],r["base_class"],r["make"],r["model"],r["generation"])
