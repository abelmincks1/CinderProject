"""Apply the researched part lines and the fitment (exclusivity) rules to the catalog.

Runs after tools/tier_catalog.py (which calls it at the end), so  python3 tools/tier_catalog.py  rebuilds
data/parts_database.json from scratch. Inputs:
  research/proposed_parts.json  new / modify / remove / move (from research/build_proposal.py)
  research/fitment_rules.json   engine groups for every car and swap engine, and the per-family rules
What it writes into each part:
  fit.groups / fit.cars       allow list: the part only fits these engine groups (or these stock cars)
  fit.not_groups / fit.not_cars   block list
  fit.not_turbo               the part doesn't fit a turbo engine (factory turbo or an added turbo kit)
  fit.turbo_ok_groups         ...except these groups (Subaru EJ equal-length headers)
  fit.why / why_not / why_cars / why_turbo   the text the player sees under "Won't fit"
and P['engine_groups'] = {cars: {car_id: group}, swaps: {engine_id: group}, labels: {...}} for the sim.
"""
import json, copy, os, re

SRC = 'data/parts_database.json'
P = json.load(open(SRC))
PROP = json.load(open('research/proposed_parts.json'))
FIT = json.load(open('research/fitment_rules.json'))
G = FIT['engine_groups']; R = FIT['rules']

US_V8 = ['us_v8_pushrod', 'us_v8_dohc', 'us_v10_pushrod']
LABELS = {'us_v8_pushrod': 'American pushrod V8', 'us_v10_pushrod': 'American pushrod V10', 'us_v8_dohc': 'American DOHC V8',
          'us_v6_pushrod_turbo': 'American turbo V6', 'eu_turbo': 'European turbo', 'jdm_turbo': 'Japanese turbo', 'subaru_turbo_boxer': 'Subaru turbo boxer',
          'other_turbo': 'Other turbo', 'sc_dohc_small': 'Small supercharged DOHC', 'na_i4': 'NA inline-4', 'na_boxer4': 'NA boxer-4', 'na_i6': 'NA inline-6',
          'na_v6': 'NA V6', 'na_flat6': 'NA flat-6', 'na_exotic_v8_v10_v12': 'NA exotic V8/V10/V12', 'rotary': 'Rotary', 'diesel': 'Diesel', 'ev': 'Electric'}

parts = {p['id']: p for p in P['parts']}
order = [p['id'] for p in P['parts']]

# --- remove ---
gone = set(PROP['remove']) | {i for i, p in parts.items() if p['subcategory'] == 'valvetrain'}
order = [i for i in order if i not in gone]
for i in gone: parts.pop(i, None)

# --- modify: the proposal object replaces the part; keep old_name history ---
for m in PROP['modify']:
    base = parts[m['id']]; q = copy.deepcopy(base); q.update(copy.deepcopy(m))
    if base['name'] != q['name']: q['old_name'] = base.get('old_name') or base['name']
    parts[m['id']] = q

# --- new ---
for n in PROP['new']:
    q = copy.deepcopy(n); q.setdefault('old_name', None); q.setdefault('note', ''); q.setdefault('rating', {})
    assert q['id'] not in parts, q['id']
    parts[q['id']] = q; order.append(q['id'])

# --- moves ---
for mv in PROP['move']:
    if 'id' in mv:
        q = parts[mv['id']]
        q['subcategory'] = mv['to_subcategory']; q['category'] = 'weight_reduction'; q['type_label'] = mv['type_label']
        q['stats'] = dict(mv['stats']); q['group'] = 'chassis'; q['section'] = 'weight_reduction'
        q['description'] = 'Scoop and hat for a top-mount blower. Pure looks: no real power, just the drag-car stance.'

# --- data cleanups the sim relies on ---
for q in parts.values():
    s = q['subcategory']
    if s == 'nitrous_system':
        q['stats'].pop('durability_hp_limit', None)
        q.setdefault('nitrous_type', 'dry' if 'Dry' in q['name'] else 'wet')
        q.setdefault('stages', 3 if 'Three-Stage' in q['name'] else 2 if 'Two-Stage' in q['name'] else 1)
        q['stats']['dry'] = 1 if q['nitrous_type'] == 'dry' else 0
        q['stats']['stages'] = q['stages']
        sh = q.get('stage_hp') or [q['stats']['hp_add']]
        q['stage_hp'] = sh
    if s in ('blower_pulley', 'crank_pulley', 'drive_ratio_gears'):
        assert 'drive_mult' in q['stats'], q['id']
    if s == 'downpipe':
        q['compat']['aspiration'] = 'any'
        q['needs'] = {'any_of': ['turbo'], 'hard': True, 'why': 'Downpipes bolt to a turbo. Fit a turbo kit first, or use a car that came with one'}
    if s == 'header':
        q['compat']['aspiration'] = 'any'

# EVs keep cooling, chassis, wheels, tires and suspension (fitment research): drop the blanket Electric exclusion there
EV_OK = {'radiator', 'oil_cooler', 'fan', 'cooling_support', 'weight_reduction', 'wheel', 'tire', 'suspension'}
for q in parts.values():
    if q['subcategory'] in EV_OK and q['id'] != 'supercharger_scoop_hat_drag_kit':
        q['compat']['excludes_layouts'] = [x for x in q['compat'].get('excludes_layouts', []) if x != 'Electric']

# --- fitment ---
def fit(q, **kw):
    f = q.get('fit') or {}
    for k in ('layouts', 'valvetrain') :           # replaced by engine groups
        if k in kw.get('drop', ()): f.pop(k, None)
    kw.pop('drop', None)
    f.update(kw); q['fit'] = f

NO_DIESEL = 'Diesel engines have no spark or throttle; this part is for gasoline engines'
ITB_CARS = R['itb']['factory_itb_cars']
for q in parts.values():
    s, nm = q['subcategory'], q['name']
    if s == 'header':
        fit(q, not_turbo=True, turbo_ok_groups=['subaru_turbo_boxer'], not_groups=['diesel', 'ev'],
            why_turbo='Turbo engines use a turbo manifold and downpipe instead of headers', why_not='Not made for this engine')
    elif s == 'downpipe':
        fit(q, not_groups=['ev'], why_not='Electric cars have no exhaust')
    elif s == 'camshaft':
        if nm.startswith('Stage'):
            fit(q, not_groups=['rotary', 'ev'], why_not='Rotary and electric engines have no camshafts')
        elif nm == 'Truck Cam':
            fit(q, groups=['us_v8_pushrod'], why='Truck cams are a pushrod V8 part (LS, small-block, Ford pushrod, HEMI)', drop=('valvetrain',))
        elif nm == 'Solid-Roller Race Camshaft':
            fit(q, groups=['us_v8_pushrod', 'us_v10_pushrod'], why='Solid-roller race cams are a pushrod V8/V10 drag part', drop=('valvetrain',))
        elif nm == 'Boost Camshaft':
            q['compat']['aspiration'] = 'any'
            q['needs'] = {'any_of': ['boost'], 'why': 'A boost cam only helps with a turbo or supercharger'}
            fit(q, groups=US_V8 + ['us_v6_pushrod_turbo'], why='Purpose-ground boost cams are an American V8 part (LS/LT, Coyote, HEMI, Buick turbo V6)', drop=('valvetrain',))
        elif nm == 'NA Camshaft':
            q['compat']['aspiration'] = 'NA'
            fit(q, groups=US_V8, why='Purpose-ground NA cams are an American V8 part (LS/LT, small-block, Coyote, HEMI)', drop=('valvetrain',))
        elif nm == 'Nitrous Camshaft':
            q['needs'] = {'any_of': ['nitrous'], 'why': 'A nitrous cam only pays off with a nitrous kit'}
            fit(q, groups=US_V8, why='Nitrous cams are an American V8 part (LS/LT, small-block, Coyote, HEMI)', drop=('valvetrain',))
    elif s in ('cylinder_head', 'connecting_rods', 'crankshaft', 'block_upgrade') or (s == 'pistons' and not q['id'].startswith('rotary_')):
        fit(q, not_groups=['rotary', 'ev'], why_not='Rotary and electric engines have no pistons, valves or crank')
    elif s == 'pistons' or s == 'rotary_port_apex':
        fit(q, groups=['rotary'], why='Rotary engines only', drop=('layouts',))
        q['compat']['layouts'] = 'any'
    elif s == 'throttle_body':
        rule = {'not_groups': ['ev', 'diesel'], 'why_not': 'No throttle body on this engine', 'not_cars': ITB_CARS,
                'why_cars': 'This car has individual throttle bodies from the factory; a single throttle body does not fit'}
        if nm == 'Twin Throttle Body': rule.update(groups=['us_v8_dohc', 'na_exotic_v8_v10_v12'], why='Twin throttle bodies need a V engine intake built for two throttles (Coyote/Voodoo style)')
        if nm.startswith('Twin-Blade'): rule.update(groups=US_V8, why='Twin-blade oval throttle bodies are made for American V8s')
        fit(q, **rule)
    elif s == 'intercooler':
        if nm == 'Top-Mount Intercooler':
            fit(q, groups=['subaru_turbo_boxer'], cars=['mini_cooper_s_r53_2002', 'mazda_rx_7_turbo_ii_fc3s_1986'], why='Top-mount intercoolers only fit Subaru turbo boxers, the R53 Mini and the FC RX-7')
    elif s == 'supercharger_kit':
        ct = q.get('charger_type', '')
        if ct == 'drag_blower':
            fit(q, groups=US_V8, why='Top-mount drag blowers bolt to an American V8 blower manifold', drop=('layouts',))
        elif ct.startswith('centrifugal'):
            fit(q, not_groups=['diesel', 'ev'], why_not='Not made for this engine')
        else:
            fit(q, not_groups=['rotary', 'diesel', 'ev'], why_not='Roots and twin-screw kits need a piston gasoline engine')
    elif s == 'nitrous_system':
        fit(q, not_groups=['diesel', 'ev'], why_not='Nitrous needs a spark-ignition gasoline engine')
    elif s in ('ignition', 'fuel_type_kit'):
        fit(q, not_groups=['diesel', 'ev'], why_not=NO_DIESEL)
    elif s in ('injectors', 'fuel_pump', 'ecu', 'exhaust_system', 'muffler', 'catalytic', 'air_intake', 'air_filter', 'intake_manifold', 'turbo_manifold'):
        fit(q, not_groups=['ev'], why_not='Electric cars have no engine to fit this to')
    elif s in ('nitrous_controller', 'nitrous_support'):
        q['needs'] = {'any_of': ['nitrous'], 'hard': True, 'why': 'Needs a nitrous kit. Fit one first'}
    if not q.get('fit'): q.pop('fit', None)

# --- catalog tree ---
cnt = {}
for i in order: cnt[parts[i]['subcategory']] = cnt.get(parts[i]['subcategory'], 0) + 1
tree = P['catalog_tree']
def section(sid):
    for g in tree:
        for s in g['sections']:
            if s['id'] == sid: return s
types = {t['id'] for g in tree for s in g['sections'] for t in s['types']}
for tid, label, sid in [('wastegate', 'Wastegates', 'turbo'), ('nitrous_controller', 'Nitrous controllers', 'nitrous'), ('nitrous_support', 'Bottle heaters & purge', 'nitrous')]:
    if tid not in types: section(sid)['types'].append({'id': tid, 'label': label, 'count': 0})
for g in tree:
    for s in g['sections']:
        for t in s['types']:
            t['count'] = cnt.get(t['id'], 0)
            if t['id'] == 'weight_reduction': t['label'] = 'Body & weight'
            if t['id'] == 'pistons': t['label'] = 'Pistons & apex seals'
            if t['id'] == 'rotary_port_apex': t['label'] = 'Rotary port kits'
        s['types'] = [t for t in s['types'] if t['count']]
    g['sections'] = [s for s in g['sections'] if s['types']]
missing = set(cnt) - {t['id'] for g in tree for s in g['sections'] for t in s['types']}
assert not missing, missing

P['parts'] = [parts[i] for i in order]
P['part_count'] = len(P['parts'])
P['engine_groups'] = {'cars': {c: g for g, v in G.items() for c in v['cars']}, 'swaps': {e: g for g, v in G.items() for e in v['swaps']}, 'labels': LABELS}
P['fit_rules']['groups'] = 'fit.groups / fit.cars: allow list (engine group of the car, or a stock car id); fit.not_groups / fit.not_cars: block list; fit.not_turbo: not on a turbo engine (factory or kit) unless the group is in fit.turbo_ok_groups'
P['fit_rules']['soft'] = 'needs.any_of (turbo, supercharger, centrifugal, boost, nitrous): part installs but is flagged no effect'
P['_note'] = P['_note'].split(' | Fitment')[0] + f' | Fitment: engine groups and exclusivity from research/fitment_rules.json, new part lines from research/proposed_parts.json (tools/apply_proposal.py), {len(P["parts"])} parts.'
ids = [p['id'] for p in P['parts']]; assert len(ids) == len(set(ids))
json.dump(P, open(SRC, 'w'), indent=1, ensure_ascii=False)
print('apply_proposal:', len(P['parts']), 'parts,', sum(1 for p in P['parts'] if p.get('fit')), 'with fit rules')
