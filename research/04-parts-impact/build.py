#!/usr/bin/env python3
"""Build the self-contained bench: python3 build.py [output.html]"""
import sys
from pathlib import Path
here = Path(__file__).resolve().parent
read = lambda p: (here / p).read_text().replace('</script', '<\\/script')
page = (here / 'shell.in').read_text()
for key, name in [('FIT', '../../game/web/sim_lab/engine.js'), ('ENGINE', '../../engine/cinder-engine.js'), ('DATA', '../../game/web/sim_lab/data.json'),
                  ('HEADERS', '../06-boost/headers.js'), ('COMBOS', 'combos.js'), ('IMPACT', 'impact.js'), ('APP', 'app.js')]:
    page = page.replace(f'__{key}__', read(name))
Path(sys.argv[1] if len(sys.argv) > 1 else here / 'CINDER-parts-impact.html').write_text(page)
