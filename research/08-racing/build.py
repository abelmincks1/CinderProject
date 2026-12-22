"""Bundle the real catalog and shared modules into a single offline page."""
import base64
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
def read(name):
    return (here / name).read_text(encoding='utf-8')

fonts = '../05-01/'
face = base64.b64encode((here / fonts / 'BarlowCondensed_700Bold.ttf').read_bytes()).decode()
page = read('shell.in').replace('__FONT__', face)
modules = [
    '../../game/web/sim_lab/engine.js', '../../engine/cinder-engine.js',
    '../06-boost/headers.js', '../04-parts-impact/combos.js',
    '../04-parts-impact/impact.js', 'race.js', 'app.js']
scripts = ['const DATA=' + read('../../game/web/sim_lab/data.json')] + [read(m) for m in modules]
page = page.replace('__SCRIPTS__', '\n'.join('<script>' + s.replace('</script','<\\/script') + '</script>' for s in scripts))
page += '\n<!-- ' + read(fonts+'barlow-condensed-OFL.txt').replace('--','—') + ' -->'
Path(sys.argv[1] if len(sys.argv)>1 else here/'CINDER-08-racing.html').write_text(page, encoding='utf-8')
