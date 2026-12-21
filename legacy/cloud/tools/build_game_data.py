"""Regenerate web/game/data.js from web/sim_lab/data.json, keeping the car pictures map and swapExtras.

Adds an `icon` field to every part: the first of (its own id, its art_sprite, a part of the same type)
that has a 64 px picture in web/game/art/64, so new parts that reuse a sprite show it and no request 404s.
Run from the project root after web/sim_lab/build_data.py:  python3 tools/build_game_data.py
"""
import json, os, re

GAME = 'web/game'
src = open(f'{GAME}/data.js').read()
lines = {m.group(1): m.group(2) for m in re.finditer(r'^const (\w+)=(.*?);?$', src, re.M)}
pictures, extras = lines['pictures'], lines['swapExtras']
D = json.load(open('web/sim_lab/data.json'))
have = {f[:-4] for f in os.listdir(f'{GAME}/art/64') if f.endswith('.png')}
by_sub = {}
for p in D['parts']:
    if p['id'] in have: by_sub.setdefault(p['subcategory'], p['id'])
FALLBACK = {'pistons': 'internals_forged_pistons', 'camshaft': 'internals_stage_2_cam', 'supercharger_kit': 'supercharger_rb_2_3_roots',
            'wastegate': 'turbo_electronic_boost_controller', 'nitrous_controller': 'nitrous_wet_plate_150_shot', 'nitrous_support': 'nitrous_dry_75_shot', 'apex_seals': 'rotary_street_port_housing'}
miss = []
for p in D['parts']:
    for cand in (p['id'], p.get('art_sprite'), by_sub.get(p['subcategory']), FALLBACK.get(p['subcategory'])):
        if cand in have: p['icon'] = cand; break
    else: miss.append(p['id'])
with open(f'{GAME}/data.js', 'w') as f:
    f.write('const db=' + json.dumps(D, separators=(',', ':')) + ';\n')
    f.write('const pictures=' + pictures.rstrip(';') + ';\n')
    f.write('const swapExtras=' + extras.rstrip(';') + ';\n')
print('game data:', len(D['parts']), 'parts,', len(miss), 'without an icon', miss[:5])
