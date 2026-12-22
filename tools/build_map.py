#!/usr/bin/env python3
"""Build index.html (project map and navigation) from roadmap/project.json.

Run from anywhere: python3 tools/build_map.py
Fails if any linked file is missing.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SHORT = {'01': 'Vision', '02': 'Garage', '03': 'Vehicles', '04': 'Parts store', '05': 'Engine sim',
         '06': 'Boost', '07': 'Tuning', '08': 'Racing', '09': 'Rarity', '10': 'Economy',
         '11': 'Production', '12': 'Graphics'}

# Owner handoff on 2026-12-22. See research/07-tuning/README.md and research/08-racing/README.md.
ACTIVE = ['07-01 · ECU unlocks and capability matrix', '07-05 · Dyno, diagnostics and data logging', '08-01 · Calibrate the quarter mile', '08-02 · Staging and driver inputs', '08-03 · Tire grip and weight transfer', '09-05 · Drops, crates and slot-machine RNG']


def s(name):
    return f'studio/{name}.html'


FILES = [
    ('Start here', '', [
        ('Project readme', 'README.md'), ('Roadmap bubble map (edit and brainstorm)', 'roadmap/editor/CINDER-Roadmap-Editor.html'), ('Handoff rules', 'AGENTS.md'),
        ('Prior decisions and requests', 'context/CINDER-Export/PRIOR_CONTEXT.md'),
        ('Original project brief', 'context/PROJECT_BRIEF (1).md')]),
    ('Current work', 'The preserved baseline and the isolated research bench.', [
        ('Branch 09 rarity & slot drop lab', 'research/09-rarity/CINDER-09-rarity.html'), ('Rarity & slot lab notes', 'research/09-rarity/README.md'), ('Branch 09 rarity & RNG spec', 'docs/RARITY-09-SPEC.md'),
        ('Branch 07 tuning & dyno lab', 'research/07-tuning/CINDER-07-tuning.html'), ('Tuning lab notes', 'research/07-tuning/README.md'), ('Branch 07 architecture & parity spec', 'docs/TUNING-07-SPEC.md'),
        ('Unified mobile strip & part picker', 'research/08-unified-strip/CINDER-08-unified-strip.html'), ('Unified strip notes', 'research/08-unified-strip/README.md'), ('MVP vertical slice & starter spec', 'docs/MVP-VERTICAL-SLICE-SPEC.md'),
        ('Branch 08 quarter mile', 'research/08-racing/CINDER-08-racing.html'), ('Racing model and tests', 'research/08-racing/README.md'),
        ('Branch 08 suspension & track lab', 'research/08-suspension/CINDER-08-suspension.html'), ('Suspension lab notes', 'research/08-suspension/README.md'), ('Branch 08-03 suspension & track spec', 'docs/SUSPENSION-08-03-SPEC.md'),
        ('Engine Lab R2 bench', 'research/05-01/CINDER-05-01.html'), ('R2 run and test notes', 'research/05-01/README.md'),
        ('R2 model, assumptions and misses', 'research/05-01/CINDER-05-01-R2.md'),
        ('Branch 05 owner decisions', 'research/05-01/CINDER-05-decisions.md'),
        ('Branch 06 boost bench', 'research/06-boost/CINDER-06-boost.html'), ('Branch 06 proposal', 'docs/BOOST-06-PROPOSAL-v01.md'), ('Power and performance map', 'docs/power-map.html'), ('Parts impact bench', 'research/04-parts-impact/CINDER-parts-impact.html'), ('Rotary limits', 'research/04-parts-impact/ROTARY.md'), ('Parts audit', 'research/04-parts-impact/AUDIT.md'), ('Parts impact proposal', 'docs/PARTS-IMPACT-PROPOSAL-v01.md'),
        ('Build 02 induction lab (baseline)', 'Cinder-Induction-Lab-v0.4.6.html'), ('Build 02 notes', 'BUILD02.md')]),
    ('Design studios by branch', '', [
        ('00 Home', s('Cinder-00-Home')), ('02 Garage', s('Cinder-02-Garage')), ('03 Vehicles', s('Cinder-03-Vehicles')),
        ('04 Parts store', s('Cinder-04-Parts-Store')), ('05 Engine simulation', s('Cinder-05-Engine-Simulation')),
        ('05 Bottom end', s('Cinder-05-Bottom-End')), ('06 Forced induction', s('Cinder-06-Forced-Induction')),
        ('07 Tuning', s('Cinder-07-Tuning')), ('08 Racing physics', s('Cinder-08-Racing-Physics')),
        ('09 Collectibles', s('Cinder-09-Collectibles')), ('10 Economy', s('Cinder-10-Economy-Progression')),
        ('12 Graphics and assets', s('Cinder-12-Graphics-and-Assets')), ('Design Studio (all branches)', s('Cinder-Design-Studio')),
        ('Concept garage', s('Cinder-Concept-Garage'))]),
    ('Tools and previews', '', [
        ('Engine Studio', s('Cinder-Engine-Studio')), ('Engine Studio live', s('Cinder-Engine-Live')),
        ('Parts editor', s('Cinder-Parts-Editor')), ('Premium parts review', s('Cinder-Premium-Review')),
        ('Store inventory', s('Cinder-Store')), ('Sprite selection', s('Cinder-Select')),
        ('Art references', s('Cinder-Art-Submission')), ('Garage', s('Cinder-Garage')),
        ('Four-bay preview', s('Cinder-Bay-Preview')), ('Workshop controls', s('Cinder-Workshop-Controls'))]),
    ('Code, data and documents', '', [
        ('Shared engine', 'engine/README.md'), ('Engine Studio source', 'engine_studio/README.md'),
        ('Parts catalog data', 'game/data/parts_database.json'), ('Roadmap data', 'roadmap/project.json'),
        ('Progress table', 'roadmap/PROGRESS.md'), ('Code graph', 'graphify-out/graph.html'),
        ('Source inventory', 'inventory.tsv')]),
    ('Older versions', 'Kept for comparison. Not the current work.', [
        ('Induction Lab 0.4', s('Cinder-Induction-Lab-v0.4')), ('Induction Lab 0.4.1', s('Cinder-Induction-Lab-v0.4.1')),
        ('Induction Lab 0.4.2', s('Cinder-Induction-Lab-v0.4.2')), ('Induction Lab 0.4.3', s('Cinder-Induction-Lab-v0.4.3')),
        ('Engine Lab R1', s('CINDER-05-01')), ('Engine Lab R1 mobile', s('CINDER-05-01-Mobile')),
        ('Build 01 playable prototype', 'legacy/cloud/web/game/index.html'),
        ('Build 01 tuning', 'legacy/cloud/web/tune_studio/index.html')]),
]


def main():
    data = json.load(open(os.path.join(ROOT, 'roadmap', 'project.json')))
    data.pop('_readme', None)
    for b in data['branches']:
        b['short'] = SHORT.get(b['id'], b['name'])
    data['active'] = ACTIVE
    data['files'] = [{'title': t, 'note': n, 'items': i} for t, n, i in FILES]
    paths = [p for g in data['files'] for _, p in g['items']]
    paths += [p for key in ('code', 'docs') for v in data[key].values() for p in v]
    missing = sorted({p for p in paths if not os.path.exists(os.path.join(ROOT, p))})
    if missing:
        sys.exit('Missing linked files: ' + ', '.join(missing))
    template = open(os.path.join(ROOT, 'tools', 'map_template.html'), encoding='utf-8').read()
    blob = json.dumps(data, separators=(',', ':')).replace('</', '<\\/')
    with open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8') as out:
        out.write(template.replace('/*DATA*/null', blob))
    print(f'index.html written, {len(paths)} links checked')


if __name__ == '__main__':
    main()
