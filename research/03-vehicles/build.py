"""Bundle the raw game catalog and the shared modules into one offline page.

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


def game(name):
    return json.loads(read('game/data/' + name + '.json'))


def inline(source):
    return '<script>' + source.replace('</script', '<\\/script') + '</script>'


parts, cars, swaps = game('parts_database'), game('car_database'), game('engine_swaps')
# Same keys as research/07-tuning/build.py, plus the three CinderVehicles needs. Every raw row is kept.
data = {
    'cars': cars['cars'], 'parts': parts['parts'], 'engines': swaps['engines'],
    'bay': swaps['car_bay_map'], 'bay_order': swaps['swap_rules']['bay_order'],
    'layout_mods': parts['turbo_model']['layout_mods'], 'tune_feature': parts['tune_setting_feature'],
    'features': parts['tuning_features'], 'tree': parts['catalog_tree'], 'engine_groups': parts['engine_groups'],
    'factory_boost': game('factory_boost'), 'engine_specs': game('engine_specs'),
    'swap_rules': swaps['swap_rules'], 'transmission_swaps': swaps['transmission_swaps'], 'factory_baseline': cars['factory_baseline'],
}
modules = [
    'game/web/sim_lab/engine.js', 'engine/cinder-engine.js', 'core/fitment.js', 'core/suspension.js', 'core/modifiers.js', 'core/vehicles.js',
    'research/06-boost/headers.js', 'research/04-parts-impact/combos.js', 'research/04-parts-impact/impact.js',
    'research/08-racing/race.js', 'research/03-vehicles/app.js']
scripts = ['const DATA=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')]
scripts += [read(m) for m in modules]

face = base64.b64encode((root / 'research/05-01/BarlowCondensed_700Bold.ttf').read_bytes()).decode('ascii')
licence = read('research/05-01/barlow-condensed-OFL.txt').replace('--', '—')
page = read('research/03-vehicles/shell.in').replace('__FONT__', face)
page = page.replace('__SCRIPTS__', '\n'.join(inline(s) for s in scripts))
page += '\n<!-- ' + licence + ' -->\n'
# combos.js and the font licence cite web pages. Keep the citations as text, without a scheme, so the page holds no external link.
page = page.replace('https://', '').replace('http://', '')
out = Path(sys.argv[1]) if len(sys.argv) > 1 else here / 'CINDER-03-vehicles.html'
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write(page)
