import json, subprocess, os, sys
from pathlib import Path
for f in ['test_sim.py','test_premium.py']:
 r=subprocess.check_output([sys.executable,f],cwd='sim',env=dict(os.environ,GAME_DATA='../data'),text=True)
 print(r[-180:])
 if f=='test_sim.py': assert 'PROBLEMS: 0' in r
for i in range(13):
 assert len(list(Path('studio').glob(f'Cinder-{i:02}-*.html')))==1
 assert Path(f'systems/{i:02}/README.md').exists()
for a,b,v in json.load(open('studio/dependencies.json')):
 assert 0<=int(a)<=12 and 0<=int(b)<=12 and v
db=json.load(open('data/parts_database.json'))
assert len(db['parts'])==db['part_count']
assert json.load(open('studio/variables.json'))=={k:db[k] for k in ('stat_keys','rating_kinds','perk_keys')}
