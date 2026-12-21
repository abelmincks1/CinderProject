import sys, json, random
sys.path.insert(0,'../../sim')
from sim_engine import *
random.seed(7)
cars=list(CARS); eng=list(ENGINES); parts=list(PARTS.values())
subs={}
for p in parts: subs.setdefault(p['subcategory'],[]).append(p)
cases=[]
for i in range(400):
    c=random.choice(cars); e=random.choice(eng) if random.random()<0.3 else None
    chosen=[]
    for s,l in subs.items():
        if random.random()<random.choice([0.05,0.15,0.3]): chosen.append(random.choice(l)['id'])
    tune={}
    if random.random()<0.4: tune['boost_psi']=random.choice([8,14,20,30])
    if random.random()<0.3: tune['timing_offset_deg']=random.choice([-4,2,5])
    if random.random()<0.3: tune['octane']=random.choice([87,91,100])
    if random.random()<0.3: tune['protect']=False
    if random.random()<0.3: tune['nitrous_on']=True
    if random.random()<0.2: tune['shift_rpm']=6500
    r=run(c,chosen,e,tune); r.pop('factors',None)
    cases.append(dict(car=c,parts=chosen,engine=e,tune=tune,exp=r))
json.dump(cases,open('cases.json','w'))
print(len(cases))
