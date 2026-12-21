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
chain=["14-71 Drag Blower","Big-Bore Injectors","Dual Race Fuel Pumps","Full Standalone ECU","Drag Intake Plenum","Stepped Race Headers","Titanium Race Exhaust","Race Radiator","Race Ice-Box Intercooler","Billet Rods","Billet Pro Mod Pistons","Sleeved Block","Billet Crankshaft","Race Multi-Disc Clutch","Drag Gear Set","Billet 9-Inch Rear End","Billet Axles"]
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

# 5) realism: bolt-on gains stay in real-world ranges
typical=['Cold Air Intake','Long-Tube Headers','Titanium Race Exhaust','ECU Unlock / Reflash']
z='chevrolet_corvette_z06_c6_2006'
zt=run(z,typical)['peak_hp']
if not 540<=zt<=600: bad.append(("C6 Z06 typical bolt-ons outside 540-600 crank hp (real ~500 whp)",zt))
import statistics
na=[run(c,typical)['peak_hp']/run(c)['peak_hp']-1 for c,v in CARS.items() if v['aspiration']=='NA' and v['engine_layout']!='Electric']
if statistics.median(na)>0.15: bad.append(("NA typical bolt-on median gain over 15%",round(statistics.median(na)*100,1)))
if max(na)>0.20: bad.append(("an NA car gains over 20% from typical bolt-ons",round(max(na)*100,1)))
print("realism: Z06 typical bolt-ons",zt,"hp | NA bolt-on median %+.0f%%"%(statistics.median(na)*100))
print("PROBLEMS:",len(bad)); [print(" ",b) for b in bad]

# 6) fitment / exclusivity
def fits(car, part, engine=None, extra=()):
    r = run(car, list(extra) + [part], engine)
    target = (PARTS.get(part) or PARTS_BY_NAME[part])['id']
    return not any(PARTS_BY_NAME[n]['id'] == target for n, _ in r['incompatible'])
ls, b58, n54, fd, tesla, gt3, civic = 'chevrolet_corvette_z06_c6_2006', 'toyota_gr_supra_3_0_a90_2020', 'bmw_335i_e92_2007', 'mazda_rx_7_fd3s_1993', 'tesla_model_s_plaid_gen1_2021', 'porsche_911_gt3_992_2022', 'honda_civic_type_r_ek9_1997'
checks = [("LS gets the NA cam", fits(ls, 'NA Camshaft'), True), ("B58 can't take the NA cam", fits(b58, 'NA Camshaft'), False),
          ("LS gets the truck cam", fits(ls, 'Truck Cam'), True), ("N54 can't take the truck cam", fits(n54, 'Truck Cam'), False),
          ("B58 gets Stage 2 cams", fits(b58, 'Stage 2 Camshafts'), True), ("LS swap into a Civic gets the NA cam", fits(civic, 'NA Camshaft', 'eng_thunder_v8_6_2l_na'), True),
          ("turbo car can't take headers", fits(n54, 'Long-Tube Headers'), False), ("NA car with a turbo kit can't take headers", fits(ls, 'Long-Tube Headers', extra=['Large Turbo']), False),
          ("NA car takes headers", fits(ls, 'Long-Tube Headers'), True), ("NA car can't take a downpipe", fits(ls, '3" Catless Downpipe'), False),
          ("turbo car takes a downpipe", fits(n54, '3" Catless Downpipe'), True), ("rotary gets apex seals", fits(fd, 'Ceramic Apex Seals'), True),
          ("piston engine can't take apex seals", fits(ls, 'Ceramic Apex Seals'), False), ("rotary can't take forged pistons", fits(fd, 'Forged Pistons'), False),
          ("rotary can't take cams", fits(fd, 'Stage 1 Camshafts'), False), ("EV takes no cams", fits(tesla, 'Stage 1 Camshafts'), False),
          ("EV takes no turbo", fits(tesla, 'Large Turbo'), False), ("EV keeps tires", fits(tesla, 'Drag Radials'), True),
          ("factory-ITB car can't take a single throttle body", fits(gt3, 'Big-Bore Throttle Body'), False), ("factory-ITB car takes ITBs", fits(gt3, 'Individual Throttle Bodies'), True),
          ("cylinder heads fit a B58", fits(b58, 'Ported Cylinder Head'), True), ("drag blower is US V8 only", fits(n54, '14-71 Drag Blower'), False),
          ("twin-blade throttle body on an LS", fits(ls, 'Twin-Blade Billet Throttle Body'), True), ("twin-blade throttle body not on a Civic", fits(civic, 'Twin-Blade Billet Throttle Body'), False),
          ("nitrous controller needs nitrous", fits(ls, 'Progressive Nitrous Controller'), False), ("nitrous controller with a kit", fits(ls, 'Progressive Nitrous Controller', extra=['Wet Nitrous 150 Shot']), True),
          ("ram-air fits a Corvette", fits(ls, 'Ram-Air Intake'), True), ("ram-air not on a BMW", fits(n54, 'Ram-Air Intake'), False),
          ("twin-inlet intake on a 335i", fits(n54, 'Twin-Inlet Intake Kit'), True), ("twin-inlet intake not on an LS", fits(ls, 'Twin-Inlet Intake Kit'), False),
          ("JDM twin intake on an R34", fits('nissan_skyline_gt_r_r34_1999', 'Twin Pod Intake Kit'), True), ("high-ram on an LS", fits(ls, 'High-Ram Intake'), True),
          ("high-ram not on a B58", fits(b58, 'High-Ram Intake'), False), ("header dumps not on a turbo car", fits(n54, 'Header Dumps'), False),
          ("E98 not on an EV", fits(tesla, 'E98 Race Ethanol'), False), ("coilovers on an EV", fits(tesla, 'Track Coilovers'), True)]
for name, got, want in checks:
    if got != want: bad.append(("fitment", name, got))
print("fitment checks:", len(checks), "failed:", sum(g != w for _, g, w in checks))
# 7) new models behave: intercoolers support, pulleys multiply, nitrous adds
ic0 = run(n54, ['Large Turbo', 'Race Injectors', 'Dual Race Fuel Pumps', 'Full Standalone ECU'])['peak_hp']
ic1 = run(n54, ['Large Turbo', 'Race Injectors', 'Dual Race Fuel Pumps', 'Full Standalone ECU', '4" Front-Mount Intercooler'])['peak_hp']
if ic1 < ic0: bad.append(("intercooler lowered power on a big turbo build", ic0, ic1))
sc = ['2.3L Twin-Screw Blower', 'Big-Bore Injectors', 'Dual Race Fuel Pumps', 'Full Standalone ECU', '3.5" Front-Mount Intercooler']
p0 = run(ls, sc)['peak_boost']; p1 = run(ls, sc + ['Blower Pulley +8%'])['peak_boost']; p2 = run(ls, sc + ['Blower Pulley +8%', 'Overdrive Crank Pulley +10%'])['peak_boost']
if not p0 < p1 < p2: bad.append(("pulleys don't stack boost", p0, p1, p2))
n0 = run(ls, ['Wet Nitrous 150 Shot', 'Race Fuel Pump'], tune={'nitrous_on': True}); n_off = run(ls, ['Wet Nitrous 150 Shot', 'Race Fuel Pump'])
if not n0['peak_hp'] > n_off['peak_hp'] + 100: bad.append(("nitrous shot missing", n_off['peak_hp'], n0['peak_hp']))
print(f"intercooler {ic0}->{ic1} hp | boost {p0}/{p1}/{p2} psi with pulleys | nitrous {n_off['peak_hp']}->{n0['peak_hp']} hp")
print("PROBLEMS:",len(bad)); [print(" ",b) for b in bad]
