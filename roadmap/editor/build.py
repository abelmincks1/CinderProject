#!/usr/bin/env python3
"""Build the standalone offline CINDER-Roadmap-Editor.html.

Bundles:
- roadmap/project.json (as initial seed data)
- roadmap/editor/styles.css
- roadmap/editor/model.js
- roadmap/editor/bubble.js (zoomable bubble map, default view)
- roadmap/editor/app.js
- Barlow Condensed & Inter fonts from research/05-01/ when present (system fallback otherwise)
"""
import base64
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SEED_PATH = ROOT / 'roadmap' / 'project.json'
FONT_DIR = ROOT / 'research' / '05-01'

FONTS = [
    ('BarlowCondensed_700Bold.ttf', 'Barlow', 'normal', 700),
    ('BarlowCondensed_700Bold_Italic.ttf', 'Barlow', 'italic', 700),
    ('Inter_400Regular.ttf', 'Inter', 'normal', 400),
    ('Inter_700Bold.ttf', 'Inter', 'normal', 700),
]


def safe_json_blob(data):
    return json.dumps(data, ensure_ascii=True, separators=(',', ':')).replace('</', '<\\/')


def build_fonts_css():
    chunks = []
    licenses = []
    for filename, family, style, weight in FONTS:
        fpath = FONT_DIR / filename
        if fpath.is_file():
            b64 = base64.b64encode(fpath.read_bytes()).decode('ascii')
            chunks.append(
                "@font-face{font-family:'%s';font-style:%s;font-weight:%d;font-display:swap;"
                "src:url(data:font/ttf;base64,%s) format('truetype');}" % (family, style, weight, b64)
            )
    for lic in ('barlow-condensed-OFL.txt', 'inter-OFL.txt'):
        lpath = FONT_DIR / lic
        if lpath.is_file():
            text = lpath.read_text(encoding='utf-8').replace('--', '—')
            # Keep the credit but drop the scheme, so the page holds no external URLs.
            licenses.append(re.sub(r'https?://', '', text))
    return '\n'.join(chunks), '\n\n'.join(licenses)


def main():
    seed_data = json.loads(SEED_PATH.read_text(encoding='utf-8'))
    template = (HERE / 'index.in').read_text(encoding='utf-8')
    styles = (HERE / 'styles.css').read_text(encoding='utf-8')
    model_js = (HERE / 'model.js').read_text(encoding='utf-8')
    app_js = (HERE / 'app.js').read_text(encoding='utf-8')
    bubble_js = (HERE / 'bubble.js').read_text(encoding='utf-8')
    fonts_css, licenses = build_fonts_css()

    html = (
        template
        .replace('/*__FONTS__*/', fonts_css)
        .replace('/*__STYLES__*/', styles)
        .replace('/*__SEED__*/null', safe_json_blob(seed_data))
        .replace('/*__MODEL__*/', model_js)
        .replace('/*__BUBBLE__*/', bubble_js)
        .replace('/*__APP__*/', app_js)
    )
    if licenses:
        html += '\n<!--\n' + licenses + '\n-->\n'

    out_path = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'CINDER-Roadmap-Editor.html'
    # Fixed encoding and newlines give the same bytes on every platform and locale.
    out_path.write_text(html, encoding='utf-8', newline='\n')
    font_status = 'embedded' if fonts_css else 'system fallback'
    print(f'Built {out_path} ({len(html):,} bytes, fonts: {font_status})')


if __name__ == '__main__':
    main()
