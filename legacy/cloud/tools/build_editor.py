#!/usr/bin/env python3
"""Build web/editor/index.html: the Cinder parts editor and prompt maker.

Re-run after any catalog change:  python3 tools/build_editor.py
Reads data/parts_database.json, data/engine_swaps.json and the shelf layout
(UNITS / FLOOR) from web/game/index.html. Copies icons and fonts next to the page.
"""
import json, os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'web', 'editor')
TEMPLATE = os.path.join(ROOT, 'tools', 'editor_template.html')


def load_shelves():
    """Parse the game's shelf layout so the editor groups parts the same way."""
    src = open(os.path.join(ROOT, 'web', 'game', 'index.html'), encoding='utf-8').read()
    units = re.search(r'const UNITS=(\[.*?\]\]\]\])\s*\n', src, re.S).group(1)
    floor = re.search(r'const FLOOR=(\[.*?\]\])\s*\n', src, re.S).group(1)
    to_json = lambda s: json.loads(s.replace("'", '"'))
    units, floor = to_json(units), to_json(floor)
    shelves = []  # [unit, item, [subcategories] or None]
    for unit, items in units:
        for name, types in items:
            shelves.append([unit, name, types])
    for name, types in floor:
        shelves.append(['Floor', name, types])
    return shelves


def main():
    parts_db = json.load(open(os.path.join(ROOT, 'data', 'parts_database.json'), encoding='utf-8'))
    swaps = json.load(open(os.path.join(ROOT, 'data', 'engine_swaps.json'), encoding='utf-8'))
    shelves = load_shelves()
    sub_to_shelf = {}
    for unit, name, types in shelves:
        for t in types or []:
            sub_to_shelf.setdefault(t, [unit, name])

    items = []
    for p in parts_db['parts']:
        unit, shelf = sub_to_shelf.get(p.get('subcategory'), ['Other', 'Other'])
        items.append({'id': p['id'], 'kind': 'part', 'unit': unit, 'shelf': shelf, 'data': p})
    for e in swaps.get('engines', []):
        items.append({'id': e['id'], 'kind': 'engine', 'unit': 'Floor', 'shelf': 'Engines', 'data': e})
    for t in swaps.get('transmission_swaps', []):
        items.append({'id': t['id'], 'kind': 'trans', 'unit': 'Swaps', 'shelf': 'Transmissions', 'data': t})
    for c in (swaps.get('engine_crates') or {}).get('engine_crate_tiers', []):
        cid = 'crate_' + c['crate'].split()[0].lower()
        items.append({'id': cid, 'kind': 'crate', 'unit': 'Swaps', 'shelf': 'Crates', 'data': c})

    payload = {
        'items': items,
        'shelves': shelves + [['Swaps', 'Transmissions', None], ['Swaps', 'Crates', None]],
        'artStyle': parts_db.get('art_style', {}),
        'tierColors': parts_db.get('tier_colors', {}),
        'subcategories': sorted({p.get('subcategory') for p in parts_db['parts'] if p.get('subcategory')}),
        'typeLabels': {p['subcategory']: p.get('type_label', '') for p in parts_db['parts']},
    }
    blob = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    html = open(TEMPLATE, encoding='utf-8').read().replace('__CINDER_DATA__', blob)
    # Same fallback icons as the game: parts without their own drawing borrow one (from web/game/data.js).
    import subprocess
    js = "eval(require('fs').readFileSync(process.argv[1],'utf8').replace('const db=','global.db=').replace('const pictures=','global.pictures=').replace('const swapExtras=','global.swapExtras='));const m={};for(const p of db.parts)if(p.icon&&p.icon!==p.id)m[p.id]=p.icon;console.log(JSON.stringify(m))"
    try:
        fb = subprocess.run(['node', '-e', js, os.path.join(ROOT, 'web', 'game', 'data.js')], capture_output=True, text=True, check=True).stdout.strip() or '{}'
    except Exception:
        fb = '{}'
    html = html.replace('__FALLBACK_ICONS__', fb.replace('<', '\\u003c'))

    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)

    # Icons (real files, not links, so they publish) and fonts.
    src_art = os.path.join(ROOT, 'web', 'app', 'art', '64')
    dst_art = os.path.join(OUT, 'art', '64')
    if os.path.islink(dst_art):
        os.unlink(dst_art)
    os.makedirs(dst_art, exist_ok=True)
    have = set(os.listdir(src_art))
    copied = 0
    for it in items:
        f = it['id'] + '.png'
        if f in have:
            shutil.copy2(os.path.join(src_art, f), os.path.join(dst_art, f))
            copied += 1
    for f in os.listdir(dst_art):  # drop icons for items that no longer exist
        if f[:-4] not in {it['id'] for it in items}:
            os.remove(os.path.join(dst_art, f))
    src_fonts = os.path.join(ROOT, 'web', 'game', 'fonts')
    os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)
    for f in os.listdir(src_fonts):
        shutil.copy2(os.path.join(src_fonts, f), os.path.join(OUT, 'fonts', f))
    kinds = {}
    for it in items:
        kinds[it['kind']] = kinds.get(it['kind'], 0) + 1
    print(f"editor: {len(items)} items {kinds}, {copied} icons -> {OUT}")


if __name__ == '__main__':
    main()
