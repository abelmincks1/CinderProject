"""Bundle the raw parts and engine catalogs, the shared rarity modules and the page into one offline file.

python build.py [output path]
All text is read and written as UTF-8, so Windows needs no PYTHONUTF8.
"""
import base64
import json
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parents[1]


def read(name):
    return (root / name).read_text(encoding='utf-8')


def inline(source):
    return '<script>' + source.replace('</script', '<\\/script') + '</script>'


parts = json.loads(read('game/data/parts_database.json'))
swaps = json.loads(read('game/data/engine_swaps.json'))
# Every raw part and engine field is kept.
data = {'parts': parts['parts'], 'engines': swaps['engines']}
scripts = ['const DATA=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')]
scripts += [read(m) for m in ['core/catalog-order.js', 'core/modifiers.js', 'core/rarity.js', 'research/09-rarity/app.js']]

face = base64.b64encode((root / 'research/05-01/BarlowCondensed_700Bold.ttf').read_bytes()).decode('ascii')
licence = read('research/05-01/barlow-condensed-OFL.txt').replace('--', '—')
page = read('research/09-rarity/shell.in').replace('__FONT__', face)
page = page.replace('__SCRIPTS__', '\n'.join(inline(s) for s in scripts))
page += '\n<!-- ' + licence + ' -->\n'
# The font licence cites web pages. Keep the citations as text, without a scheme, so the page holds no external link.
page = page.replace('https://', '').replace('http://', '')
out = Path(sys.argv[1]) if len(sys.argv) > 1 else here / 'CINDER-09-rarity.html'
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write(page)
