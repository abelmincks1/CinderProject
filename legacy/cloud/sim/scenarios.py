import sys, json
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sim_engine import *
def show(title, r):
    print(f"\n== {title}")
    print(f" {r['engine']} | {r['weight_lb']} lb | {r['peak_hp']} hp @ {r['peak_hp_rpm']} (stock {round(r['stock_hp'])}) | {r['peak_tq']} tq | boost {r['peak_boost']} psi")
    print(f" ET {r['et']}s @ {r['trap_mph']} mph | 0-60 {r['zero_60']}s | rating {r['rating']} {r['cls']}")
    print(" bottlenecks:", {k:v for k,v in r['bottlenecks'].items()}, "| flags:", r['flags'])
    if r['incompatible']: print(" incompatible:", r['incompatible'])
miata=[c for c in CARS if c.startswith('mazda_mx_5_miata_na')][0]
cam=[c for c in CARS if c.startswith('chevrolet_camaro_ss')][0]
ae=[c for c in CARS if 'sprinter' in c][0]
supra=[c for c in CARS if c.startswith('toyota_supra_turbo_a80')][0]
print(miata,cam,ae,supra)
show("Miata NA stock", run(miata))
show("Miata + KT-50 big turbo ONLY (stock ECU/fuel/internals)", run(miata,["KT-50 Forged-Wheel"]))
full=["KT-28 Twin-Scroll","440cc Injector Set","Dual In-Tank Pumps","Full Standalone ECU","Front-Mount 2.5in Core","Forged H-Beam Rods","Forged Low-Comp Pistons (-1.0)","Stage 2 Ceramic Clutch","WG-38 External Wastegate","Tubular Equal-Length Manifold","3in Downpipe (Catless)","Aluminum Radiator 3-Row","Drag Radial 205","Chromoly Axle Set"]
show("Miata + KT-28 with full support", run(miata,full))
show("Camaro SS stock", run(cam))
show("Camaro SS + 14-71 blower ONLY", run(cam,["14-71 Style Drag Blower"]))
sup=["14-71 Style Drag Blower","1000cc Injector Set","Dual In-Line Race Pumps","Full Standalone ECU","Billet H-Beam Rods","Forged Low-Comp Pistons (-1.0)","Billet Drag Pistons","Ductile-Iron Sleeved Block","Stage 4 Triple-Disc","Billet 9in Drag Rear End","Billet Axle Set","Drag Radial Pro 315","Drag Gear Set (wide first)","Triple-Pass Race Radiator","Oil Cooler 25-Row Thermostatic","E85 Flex-Fuel Kit"]
show("Camaro SS + 14-71 blower, full support", run(cam,sup))
e=[k for k,v in ENGINES.items() if v['game_name']=='Kaze I6 3.0L TT'][0]
show("AE86 stock", run(ae))
show("AE86 + 3.0L TT swap only", run(ae,[],engine=e))
show("AE86 + swap + support", run(ae,["Forged H-Beam Rods","Stage 3 Twin-Disc","Dual In-Tank Pumps","Plug-In Standalone ECU","Front-Mount 3in Core","Aluminum Radiator 4-Row","Helical LSD","Drag Radial 255","Chromoly Axle Set"],engine=e))
show("Supra A80 stock", run(supra))
show("Supra A80 stock + KT-76 drag turbo only", run(supra,["KT-76 Drag Pro"]))
