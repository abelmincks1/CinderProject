#!/usr/bin/env python3
"""Build the self-contained bench: python3 build.py [output.html]"""
import json, sys
from pathlib import Path
here = Path(__file__).resolve().parent
read = lambda p: (here / p).read_text(encoding='utf-8')
parts = json.loads(read('../../game/data/parts_database.json'))['parts']
coolers = [{'id': 'stock', 'name': 'Standard cooler and pipes', 'rated_hp': 350, 'drop': 1}]
coolers += sorted(({'id': p['id'], 'name': p['name'], 'rated_hp': p['stats']['rated_hp'], 'drop': p['stats']['pressure_drop_psi']}
                   for p in parts if p['subcategory'] == 'intercooler'), key=lambda c: c['rated_hp'])
page = read('shell.in')
for key, value in [('__COOLERS__', json.dumps(coolers).replace('</', '<\\/')), ('__MODEL__', read('../05-01/model.js')),
                   ('__BOOST__', read('headers.js') + read('boost.js')), ('__APP__', read('app.js'))]:
    page = page.replace(key, value)
Path(sys.argv[1] if len(sys.argv) > 1 else here / 'CINDER-06-boost.html').write_text(page, encoding='utf-8')
