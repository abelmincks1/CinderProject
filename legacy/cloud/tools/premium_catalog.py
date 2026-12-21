"""Cinder 04. Preserve player inventory IDs and add named performance options."""
from pathlib import Path
from collections import Counter
from copy import deepcopy
import json
root=Path(__file__).resolve().parents[1]
file=root/'data/parts_database.json'
D=json.loads(file.read_text(encoding='utf8'))
P={p['id']:p for p in D['parts']}
backup={p['id']:p for p in json.loads((root/'backups/parts_database_full_470.json').read_text(encoding='utf8'))['parts']}
def add(p,icon,price):
    p.update(art_sprite=icon,art_new=False,price=price,old_name=None)
    p.pop('aliases',None)
    v=p['stats']['rated_gain_hp']
    p['rating']=dict(kind='gain',value=v,unit='hp',label=f'Up to +{v:,} hp')
    p['note']=f'Up to +{v:,} hp with supporting fuel, airflow, tune and drivetrain. Actual gain depends on the build.'
    P[p['id']]=p

def turbo(ref,id,price):
    p=deepcopy(P[ref])
    src=backup[id]
    for key in ('id','stats','weight_lb','turbo_type','inducer_mm','bearing','spool_rpm_ref_2L','shaft_limit_rpm','curve_bias','engine_fit'):
        p[key]=deepcopy(src[key])
    add(p,ref,price)
turbo('turbo_kt_35_sport','turbo_kt_40_street_strip',2580)
turbo('turbo_kt_45_big_single','turbo_kt_50_forged_wheel',3510)
# A third compressor uses 67 and 71 mm neighbors. Interpolate each displacement band separately.
a,b=P['turbo_kt_45_big_single'],P['turbo_kt_50_forged_wheel']
p=deepcopy(a)
def blend(x,y):return round(x*.75+y*.25,3)
p.update(id='turbo_68_70_billet',inducer_mm=68,weight_lb=round(blend(a['weight_lb'],b['weight_lb'])),spool_rpm_ref_2L=4400,shaft_limit_rpm=round(blend(a['shaft_limit_rpm'],b['shaft_limit_rpm'])))
p['stats'].update(boost_psi_max=38.5,hp_ceiling=910,rated_gain_hp=648,efficiency=.773,heat=6.23)
for f,g in zip(p['engine_fit'],b['engine_fit']):
    assert f['displacement_band_l']==g['displacement_band_l']
    for key in ('spool_rpm','full_boost_rpm','boost_falloff_rpm','lag_rating','peak_boost_psi','peak_hp_mult'):
        value=blend(f[key],g[key])
        f[key]=value if key.startswith('peak_') else round(value)
p['art']='Billet compressor wheel inside a blue-ring 68 mm inlet, silver anti-surge housing and dark turbine scroll.'
add(p,a['id'],3260)
def blower(ref,id,size,price,wt,psi,ceiling,gain,loss,eff,heat,drive):
    p=deepcopy(P[ref])
    p.update(id=id,size=size,weight_lb=wt,ref_drive_ratio=drive)
    p['stats'].update(boost_psi_ref=psi,boost_psi_max=round(psi*1.35,1),hp_ceiling=ceiling,rated_gain_hp=gain,parasitic_loss_pct=loss,efficiency=eff,heat=heat)
    add(p,ref,price)
blower('supercharger_ts_3_0_screw','sc_screw_29', '2.9L/rev',3750,85,18.5,835,585,8.5,.76,5.3,2.35)
blower('supercharger_ts_4_0_pro_screw','sc_screw_38','3.8L/rev',4760,99,22.5,1150,860,9.5,.78,5.8,2.55)
blower('supercharger_cf_4_drag_head_unit','sc_centrifugal_f2','xxl',6490,121,27,1600,1260,7,.77,6.4,3.6)
changes=json.loads((root/'research/premium_names.json').read_text(encoding='utf8'))
for row in changes:
    p=P[row['id']]
    if row['before']:
        assert p['name'] in (row['before'],row['name']), p['id']
        p['aliases']=[row['before']]
    p.update({k:row[k] for k in ('brand','name','description')})
D['parts']=list(P.values())
D['part_count']=len(P)
assert len(P)==288 and len(set(p['name'] for p in P.values()))==len(P)
counts=Counter(p['subcategory'] for p in P.values())
for g in D['catalog_tree']:
    for s in g['sections']:
        for item in s['types']:item['count']=counts[item['id']]
D['categories']={cat:dict(Counter(p['subcategory'] for p in P.values() if p['category']==cat)) for cat in sorted({p['category'] for p in P.values()})}
D['brands_note']='Development names include fictional variants and real model designations. No affiliation implied. Performance and pricing are game values.'
D['_note']='Cinder 04. 288 parts. See tools/premium_catalog.py and research/premium_names.json for the premium line.'
file.write_text(json.dumps(D,indent=1,ensure_ascii=False),encoding='utf8')
print(len(changes),'premium entries,',len(P),'parts')
