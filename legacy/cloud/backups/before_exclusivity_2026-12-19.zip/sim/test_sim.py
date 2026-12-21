import sys; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sim_engine import *
bad=[]
# 1) every stock car reproduces its factory power
worst=0
for cid,c in CARS.items():
    r=run(cid); err=abs(r['peak_hp']-c['factory_hp'])/c['factory_hp']; worst=max(worst,err)
    if err>0.03: bad.append(("stock hp",cid,r['peak_hp'],c['factory_hp']))
    if r['flags']: bad.append(("stock flags",cid,r['flags']))
print("stock cars checked:",len(CARS),"worst hp error: %.1f%%"%(worst*100))
# 2) a huge power adder on a stock car must NOT gain much (weakest link)
tests=0
for cid,c in CARS.items():
    if c['engine_layout'] in('Rotary (2-rotor)','Electric') or c['displacement_l']<1.6: continue
    kit = "14-71 Drag Blower" if c['displacement_l']>=4.5 and c['aspiration']=="NA" else None
    if kit:
        r=run(cid,[kit]); tests+=1
        if r['peak_hp']>c['factory_hp']*1.30: bad.append(("big blower gained too much",cid,r['peak_hp'],c['factory_hp']))
    if c['aspiration'] in ("NA",) and c['displacement_l']<=4.0:
        r=run(cid,["Pro Mod Turbo"]); tests+=1
        if r['peak_hp']>c['factory_hp']*1.30: bad.append(("big turbo gained too much",cid,r['peak_hp'],c['factory_hp']))
print("big-adder-on-stock tests:",tests)
# 3) support mods never reduce power (monotonic) on a representative build chain
cid=[k for k in CARS if k.startswith('chevrolet_camaro_ss')][0]
chain=["14-71 Drag Blower","1200cc Injectors","Dual Race Fuel Pumps","Full Standalone ECU","Drag Intake Plenum","Race Headers","Titanium Race Exhaust","Race Radiator","Race Ice-Box Intercooler","Billet Rods","Billet Pro Mod Pistons","Sleeved Block","Billet Crankshaft","Race Multi-Disc Clutch","Drag Gear Set","Billet 9-Inch Rear End","Billet Axles"]
prev=0
for i in range(len(chain)+1):
    r=run(cid,chain[:i])
    if i>=1 and r['peak_hp']<prev-1 and i>1: bad.append(("support reduced hp",chain[i-1],r['peak_hp'],prev))
    prev=r['peak_hp']
    print(f" {i:2d} {chain[i-1] if i else 'stock':34s} {r['peak_hp']:4d} hp  ET {r['et']:5.2f}  limiting: {r['weakest'] if 'weakest' in r else ''}  flags:{len(r['flags'])}")
# 4) swap sanity
ae=[k for k in CARS if 'sprinter' in k][0]
for eid,e in ENGINES.items():
    r=run(ae,[],engine=eid)
    if abs(r['peak_hp']-e['factory_hp'])/e['factory_hp']>0.04: bad.append(("swap hp",e['game_name'],r['peak_hp'],e['factory_hp']))
print("swap engines checked:",len(ENGINES))
print("PROBLEMS:",len(bad)); [print(" ",b) for b in bad[:25]]

# 5) realism: bolt-on gains stay in real-world ranges
typical=['Cold Air Intake','Long-Tube Headers','Titanium Race Exhaust','Tuned ECU']
z='chevrolet_corvette_z06_c6_2006'
zt=run(z,typical)['peak_hp']
if not 540<=zt<=600: bad.append(("C6 Z06 typical bolt-ons outside 540-600 crank hp (real ~500 whp)",zt))
import statistics
na=[run(c,typical)['peak_hp']/run(c)['peak_hp']-1 for c,v in CARS.items() if v['aspiration']=='NA' and v['engine_layout']!='Electric']
if statistics.median(na)>0.15: bad.append(("NA typical bolt-on median gain over 15%",round(statistics.median(na)*100,1)))
if max(na)>0.20: bad.append(("an NA car gains over 20% from typical bolt-ons",round(max(na)*100,1)))
print("realism: Z06 typical bolt-ons",zt,"hp | NA bolt-on median %+.0f%%"%(statistics.median(na)*100))
print("PROBLEMS:",len(bad)); [print(" ",b) for b in bad]
