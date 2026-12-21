"""Catalog expansion 3 (2026-12-19): shop-style brands on every part, wider intake / manifold / fuel / ignition /
exhaust / suspension / chassis / wheel lines, injectors named by type, rotary parts split out, supercharger
names and art notes, the user's own edits from the parts editor, and tiers tidied.
Runs after tools/apply_proposal.py (chained from tools/tier_catalog.py). All brand names are invented."""
import json, os, copy, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from catalog_text import stat_line, fit_line
SRC = os.path.join(ROOT, 'data', 'parts_database.json')
P = json.load(open(SRC))
parts = {p['id']: p for p in P['parts']}
order = [p['id'] for p in P['parts']]
CARS = json.load(open(os.path.join(ROOT, 'data', 'car_database.json')))
CARS = CARS['cars'] if isinstance(CARS, dict) else CARS
GROUP = P['engine_groups']['cars']
RARITY = {1: 'common', 2: 'uncommon', 3: 'rare', 4: 'epic', 5: 'legendary'}
LEVEL = {1: 1, 2: 9, 3: 17, 4: 25, 5: 33}
ACCENT = {int(k): v['name'] for k, v in P['tier_colors'].items()}
NO_EV = {'not_groups': ['ev'], 'why_not': 'Electric cars have no engine to fit this to'}
NO_DIESEL_EV = {'not_groups': ['diesel', 'ev'], 'why_not': 'For gasoline engines only'}

def cars_where(f): return sorted(c['id'] for c in CARS if f(c))
GM_RAM_AIR = cars_where(lambda c: (c['make'] == 'Chevrolet' and c['model'].split()[0] in ('Corvette', 'Camaro')) or (c['make'] == 'Cadillac' and 'CTS-V' in c['model']))
EU_TWIN = cars_where(lambda c: GROUP.get(c['id']) == 'eu_turbo' and c['aspiration'] in ('Twin turbo', 'Sequential twin turbo'))
JDM_TWIN = cars_where(lambda c: GROUP.get(c['id']) == 'jdm_turbo' and c['aspiration'] in ('Twin turbo', 'Sequential twin turbo'))

def finish(p, flavor=None):
    t = p['tier']; p['rarity'] = RARITY[t]; p['level_req'] = LEVEL[t]; p['art_accent'] = ACCENT[t]
    if flavor is not None:
        st, ft = stat_line(p), fit_line(p)
        p['description'] = ' '.join(x for x in [flavor, st + '.' if st else '', ft + '.' if ft else ''] if x)
    return p

def add(tmpl, pid, name, tier, price, flavor, art, stats=None, weight=None, fit='keep', brand=None, sub=None, sprite=None, **extra):
    assert pid not in parts, pid
    p = copy.deepcopy(parts[tmpl]); p['id'] = pid; p['name'] = name; p['tier'] = tier; p['price'] = price
    p['old_name'] = name
    if sub: p['subcategory'] = sub
    if stats is not None: p['stats'] = stats
    if weight is not None: p['weight_lb'] = weight
    if fit != 'keep':
        if fit: p['fit'] = fit
        else: p.pop('fit', None)
    for k in ('perks', 'note', 'rating'): p.pop(k, None)
    if brand: p['brand'] = brand
    p['art'] = art; p['art_sprite'] = sprite or tmpl; p['art_new'] = True
    p.update(extra)
    parts[pid] = p; order.append(pid)
    return finish(p, flavor)

def edit(pid, **kw):
    p = parts[pid]
    flavor = kw.pop('flavor', None)
    for k, v in kw.items(): p[k] = v
    return finish(p, flavor)

# ---------------------------------------------------------------- the user's own edits from the parts editor
for pid, nm in [('ecu_stock_ecu_reflash', 'Piggyback Tuner'), ('ecu_tuned_stock_ecu', 'ECU Unlock / Reflash'), ('ecu_plug_in_standalone_ecu', 'Tuned ECU'), ('internals_nitrided_cast_crank', 'Cast Crankshaft')]:
    parts[pid]['name'] = nm
edit('ecu_stock_ecu_reflash', flavor='Clips between the factory ECU and its sensors to add timing and boost without replacing the computer.')
edit('ecu_tuned_stock_ecu', flavor='Unlocks the factory ECU so a tuner can rewrite its fuel, spark and limiter maps.')

# ---------------------------------------------------------------- air filters
edit('intake_oiled_cotton_gauze_filter', brand='Greenleaf Filters')
for pid, nm, t, pr, g, art, fl in [
    ('intake_dry_panel_filter', 'Dry Panel Filter', 1, 55, 1, 'Flat rectangular panel filter, white dry pleats in a black rubber frame, seen at a slight angle.', 'Washable dry panel that drops into the factory airbox.'),
    ('intake_oiled_drop_in_filter', 'Drop-In Performance Filter', 1, 75, 2, 'Flat rectangular panel filter with red oiled cotton pleats and a blue rubber frame, seen at a slight angle.', 'Oiled cotton drop-in for the factory airbox. Reusable, a little more flow.'),
    ('intake_3in_cone_filter', '3" Cone Filter', 1, 70, 2, 'Small cone filter, red pleats, chrome top cap, short rubber neck with a hose clamp.', 'Small cone filter for a 3-inch intake tube.'),
    ('intake_3_5in_cone_filter', '3.5" Cone Filter', 1, 85, 3, 'Medium cone filter, red pleats, chrome top cap, rubber neck with a hose clamp.', 'Cone filter for a 3.5-inch tube.'),
    ('intake_4in_green_cone_filter', '4" Green Oiled Cone Filter', 2, 110, 4, 'Tall cone filter with bright green oiled pleats, polished top cap, rubber neck.', 'Classic green oiled cotton cone for a 4-inch tube.'),
    ('intake_5in_cone_filter', '5" Big-Flow Cone Filter', 2, 140, 5, 'Big wide cone filter, red pleats, flat chrome top with a small vent, thick rubber neck.', 'Large cone for big-tube intakes on V8s and big turbos.'),
    ('intake_6in_velocity_stack_filter', '6" Velocity-Stack Filter', 3, 190, 6, 'Huge cone filter with an internal flared velocity stack visible through the mesh, black pleats, billet top.', 'Oversized filter with a built-in velocity stack. For big-power builds.')]:
    add('intake_oiled_cotton_gauze_filter', pid, nm, t, pr, fl, art, stats={'response': 0, 'gain_hp': g}, weight=0, brand='Greenleaf Filters', fit=NO_EV)
parts['intake_oiled_drop_in_filter']['art_sprite'] = 'intake_oiled_cotton_gauze_filter'

# ---------------------------------------------------------------- intake systems
edit('intake_cold_air_intake', brand='Zephyr Induction')
ram = parts[[i for i in order if parts[i]['subcategory'] == 'air_intake' and 'Ram-Air' in parts[i]['name']][0]]
ram['brand'] = 'Zephyr Induction'; ram['name'] = 'Ram-Air Intake'
ram['fit'] = {'cars': GM_RAM_AIR, 'why': 'Ram-air kits are made for the Corvette, Camaro and CTS-V'}
ram['art'] = 'Ram-air intake: a sealed black airbox with a forward-facing scoop snout and a short tube, made to sit behind a sports car grille.'
finish(ram, 'Sealed airbox fed by a front scoop, built for the Corvette, Camaro and CTS-V.')
ci = 'intake_cold_air_intake'
for pid, nm, t, pr, g, fit, brand, art, fl in [
    ('intake_short_ram_intake', 'Short-Ram Intake', 1, 180, 4, NO_EV, 'Zephyr Induction', 'Short polished aluminum tube with one bend ending in a red cone filter.', 'Short tube and cone filter right in the engine bay. Louder, quick to fit.'),
    ('intake_big_tube_cold_air', '4" Big-Tube Cold Air Intake', 2, 380, 8, NO_EV, 'Zephyr Induction', 'Long black 4-inch tube with two bends, heat shield box around a large cone filter.', 'Wide 4-inch tube and heat shield that pulls cooler air from the fender.'),
    ('intake_carbon_cold_air', 'Carbon Cold Air Intake', 3, 650, 9, NO_EV, 'Weavecraft Carbon', 'Glossy carbon-weave intake tube and sealed carbon airbox lid, cone filter peeking out.', 'Carbon-fiber tube and sealed airbox. Cooler air and lighter than aluminum.'),
    ('intake_eu_twin_intake', 'Twin-Inlet Intake Kit', 3, 720, 10, {'cars': EU_TWIN, 'why': 'Made for European twin-turbo cars (BMW N54, S55, S58)'}, 'Bavaro Tuning', 'Two matching intake tubes, one per turbo, each ending in a cone filter, joined by a heat shield plate.', 'Two separate intakes, one for each turbo, for twin-turbo BMWs.'),
    ('intake_jdm_twin_intake', 'Twin Pod Intake Kit', 3, 740, 10, {'cars': JDM_TWIN, 'why': 'Made for Japanese twin-turbo engines (RB26, 2JZ, VR38 and others)'}, 'Kumo Racing', 'Two pod filters on short aluminum pipes side by side, blue anodized couplers.', 'A pod filter for each turbo, for Japanese twin-turbo engines.'),
    ('intake_carbon_twin_intake', 'Carbon Twin Intake Kit', 4, 1250, 14, {'cars': EU_TWIN + JDM_TWIN, 'why': 'Made for twin-turbo cars'}, 'Weavecraft Carbon', 'Twin carbon-weave intake tubes with sealed carbon airboxes, mirror-image pair.', 'Twin carbon intakes with sealed boxes for twin-turbo cars. The top twin-turbo intake.')]:
    add(ci, pid, nm, t, pr, fl, art, stats={'response': 1, 'intake_temp_delta_f': -5 - t * 2, 'gain_hp': g}, weight=-1 - t, brand=brand, fit=fit)

# ---------------------------------------------------------------- intake manifolds and plenums
V8P = ['us_v8_pushrod']; V8 = ['us_v8_pushrod', 'us_v8_dohc']
edit('intake_single_plane_race_manifold', name='Single-Plane High-Rise Manifold', brand='Highrise Speed', fit={'groups': V8P, 'why': 'Pushrod V8 only (small-block and big-block style)'},
     art='Single-plane intake manifold: open plenum on top of tall straight runners, carb pad on top, cast aluminum.', flavor='Tall single-plane manifold for small-block style V8s. Big top-end, softer bottom.')
edit('intake_billet_boost_plenum', brand='Plenumworks'); edit('intake_sheet_metal_drag_plenum', brand='Plenumworks'); edit('intake_individual_throttle_bodies_kit', brand='Highrise Speed')
im = 'intake_single_plane_race_manifold'
for pid, nm, t, pr, g, tq, bias, asp, fit, brand, art, fl in [
    ('intake_ported_stock_manifold', 'Ported Stock Intake Manifold', 1, 300, 5, 1, (0, 1, 2), 'any', NO_EV, 'Highrise Speed', 'Stock cast intake manifold with smoothed, polished runner openings shown at the flange.', 'Factory manifold with ported and smoothed runners.'),
    ('intake_dual_plane_low_rise', 'Dual-Plane Low-Rise Manifold', 1, 420, 6, 4, (6, 1, -3), 'NA', {'groups': V8P, 'why': 'Pushrod V8 only'}, 'Highrise Speed', 'Low dual-plane V8 manifold, divided plenum, carb pad, cast aluminum finish.', 'Low-rise street manifold that builds torque down low.'),
    ('intake_short_runner_manifold', 'Short-Runner Race Manifold', 3, 1150, 12, 1, (-6, 1, 9), 'any', {'not_groups': ['us_v8_pushrod', 'us_v10_pushrod', 'ev', 'diesel', 'rotary'], 'why_not': 'For overhead-cam engines'}, 'Highrise Speed', 'Fabricated manifold with short polished runners in a row feeding a log plenum, for inline and V engines.', 'Short runners for big top-end on overhead-cam engines.'),
    ('intake_ls_high_ram', 'High-Ram Intake', 4, 1650, 18, 2, (-4, 2, 9), 'any', {'groups': V8P, 'why': 'Made for LS-style pushrod V8s'}, 'Highrise Speed', 'Tall fabricated V8 intake: a big box plenum riding high on long runners, front-facing throttle body flange, bare aluminum welds.', 'Tall fabricated EFI intake for LS-style V8s. Works NA or boosted.'),
    ('intake_carbon_v8_manifold', 'Carbon Fiber Intake Manifold', 4, 1900, 16, 2, (-2, 2, 7), 'any', {'groups': V8, 'why': 'Made for American V8s (LS, Coyote, Hemi style)'}, 'Weavecraft Carbon', 'Carbon-weave V8 intake manifold with a gloss finish and a billet throttle body flange.', 'Carbon composite V8 intake. Light, cool-running runners.'),
    ('intake_stainless_plenum', 'Fabricated Stainless Plenum', 3, 1100, 10, 2, (-2, 2, 6), ['Turbo', 'Supercharged', 'Single turbo', 'Twin turbo', 'Sequential twin turbo'], NO_EV, 'Plenumworks', 'Hand-welded stainless steel box plenum with brushed finish and visible TIG weld beads, short runners below.', 'Welded stainless plenum built for boost.'),
    ('intake_carbon_plenum', 'Carbon Fiber Plenum', 5, 2400, 15, 2, (-2, 2, 8), ['Turbo', 'Supercharged', 'Single turbo', 'Twin turbo', 'Sequential twin turbo'], NO_EV, 'Weavecraft Carbon', 'Carbon-weave boost plenum with a billet aluminum base flange and a large front inlet.', 'Carbon plenum for high-boost race builds.')]:
    add(im, pid, nm, t, pr, fl, art, stats={'tq_pct': tq, 'response': 2, 'gain_hp': g}, weight=-2 - (4 if 'Carbon' in nm else 0), brand=brand, fit=fit,
        curve_bias={'low': bias[0], 'mid': bias[1], 'top': bias[2]}, compat=dict(parts[im]['compat'], aspiration=asp))

# ---------------------------------------------------------------- throttle bodies: brand only
for i in order:
    if parts[i]['subcategory'] == 'throttle_body': parts[i]['brand'] = 'Bore & Blade'

# ---------------------------------------------------------------- injectors named by type, not cc
for pid, nm, fl in [('fuel_550cc_injector_set', 'Street Injectors', 'First step up from stock for light boost or big NA builds'),
                    ('fuel_850cc_injector_set', 'High-Flow Injectors', 'For turbo and supercharged street builds'),
                    ('fuel_1200cc_injector_set', 'Big-Bore Injectors', 'For serious boost or E85'),
                    ('fuel_1700cc_injector_set', 'Race Injectors', 'For big-power race builds and E85'),
                    ('fuel_2600cc_injector_set', 'Drag Race Injectors', 'For methanol and four-digit power')]:
    cc = parts[pid]['stats']['flow_cc_min']
    edit(pid, name=nm, brand='Mistral Fuel Systems', flavor=f'{fl}. Flows {cc} cc/min.')

# ---------------------------------------------------------------- fuels
FK = 'fuel_e85_flex_fuel_kit'
edit(FK, brand='Rattler Race Fuels'); parts[FK]['stats']['fuel_mult'] = 1.30
rg = [i for i in order if parts[i]['subcategory'] == 'fuel_type_kit' and 'Race Gas' in parts[i]['name']][0]
edit(rg, name='110 Leaded Race Gas', brand='Rattler Race Fuels', flavor='Classic leaded race fuel. Takes lots of timing with no extra fuel flow.'); parts[rg]['stats']['fuel_mult'] = 1.0
mk = [i for i in order if parts[i]['subcategory'] == 'fuel_type_kit' and 'Methanol' in parts[i]['name']][0]
edit(mk, brand='Rattler Race Fuels'); parts[mk]['stats']['fuel_mult'] = 2.2
for pid, nm, t, pr, oct_, tim, cool, mult, art, fl in [
    ('fuel_e30_blend', 'E30 Ethanol Blend', 1, 450, 96, 1.2, 1, 1.12, 'Fuel jug with a yellow cap and a band marked E30, small funnel beside it.', 'Mild ethanol blend. A little more timing with barely any extra fuel.'),
    ('fuel_e50_blend', 'E50 Ethanol Blend', 2, 800, 100, 2.4, 2, 1.20, 'Fuel jug with an orange cap and a band marked E50.', 'Half ethanol. A good jump in knock resistance.'),
    ('fuel_e98_race_ethanol', 'E98 Race Ethanol', 4, 1500, 108, 5.0, 4, 1.35, 'Fuel drum with a green cap and a band marked E98, race-fuel stencil.', 'Nearly pure ethanol. Huge knock margin and cooling; needs lots of fuel flow.'),
    ('fuel_100_unleaded_race', '100 Unleaded Race Gas', 2, 700, 100, 2.0, 0, 1.0, 'Fuel jug with a blue cap and a band marked 100.', 'Pump-legal-feel unleaded race fuel. More timing, same fuel flow.'),
    ('fuel_116_oxygenated_race', '116 Oxygenated Race Gas', 5, 1900, 116, 5.5, 1, 1.08, 'Fuel drum with a purple cap and a band marked 116, oxygenated warning label.', 'Top-shelf oxygenated race fuel for maximum boost and timing.')]:
    add(FK, pid, nm, t, pr, fl, art, stats={'octane_equiv': oct_, 'timing_gain_pct': tim, 'charge_cooling': cool, 'fuel_mult': mult}, brand='Rattler Race Fuels', fit=NO_DIESEL_EV)

# ---------------------------------------------------------------- ignition
for i in order:
    if parts[i]['subcategory'] == 'ignition': parts[i]['brand'] = 'Voltline Ignition'
rb = [i for i in order if parts[i]['subcategory'] == 'ignition' and parts[i]['name'] == 'Race Ignition Box']
if rb: edit(rb[0], name='Digital Ignition Box', flavor='Capacitive-discharge box with a hotter, longer spark at high rpm and boost.')
ig = 'ignition_multi_spark_ignition_box' if 'ignition_multi_spark_ignition_box' in parts else rb[0]
add(ig, 'ignition_2_step_launch_box', '2-Step Launch Box', 3, 520, 'Holds the engine on a launch rev limit on the line so it leaves at the same rpm every time.',
    'Small rectangular ignition module with a red anodized case, two rotary rpm dials on top and a wiring pigtail.', stats={'detonation_margin': 0.2, 'gain_hp': 0, 'launch_pct': 3}, brand='Voltline Ignition', fit=NO_DIESEL_EV)
add(ig, 'ignition_timing_retard_box', 'Boost Timing Retard Box', 4, 780, 'Pulls timing as boost or nitrous comes in, so you can run more without knock.',
    'Black ignition module with a single rotary dial, a boost line nipple and a row of status LEDs.', stats={'detonation_margin': 1.2, 'gain_hp': 0}, brand='Voltline Ignition', fit=NO_DIESEL_EV)

# ---------------------------------------------------------------- exhaust
for i in order:
    s = parts[i]['subcategory']
    if s in ('header', 'exhaust_system', 'muffler', 'downpipe'): parts[i]['brand'] = 'Titanide' if 'Titanium' in parts[i]['name'] else 'Rumbleworks'
cb = 'exhaust_3in_cat_back'
for pid, nm, t, pr, g, snd, w, fit, art, fl in [
    ('exhaust_axle_back', 'Axle-Back Exhaust', 1, 420, 5, 4, -6, NO_EV, 'Short muffler section with twin polished tips, seen from the side.', 'Swaps just the rear mufflers. Better sound, small gain.'),
    ('exhaust_valved_cat_back', 'Valved Cat-Back Exhaust', 3, 1350, 14, 7, -12, NO_EV, 'Cat-back with two mufflers and a small electric valve actuator on the pipe, quad tips.', 'Electric valves switch between quiet street and open race modes.'),
    ('exhaust_straight_pipe', '3.5" Straight-Pipe Exhaust', 3, 760, 16, 10, -25, NO_EV, 'Straight 3.5-inch pipe with no mufflers, single big turndown tip.', 'No mufflers, no restrictions. Very loud.'),
    ('exhaust_side_exit', 'Side-Exit Exhaust', 3, 980, 14, 9, -18, NO_EV, 'Short pipes that exit just ahead of the rear wheels, flared chrome side tips.', 'Pipes dump out the sides ahead of the rear wheels. Short, light and loud.'),
    ('exhaust_turbo_back', '4" Turbo-Back Exhaust', 4, 1700, 18, 8, -15, {'not_groups': ['ev'], 'why_not': 'Electric cars have no engine to fit this to'}, 'Full 4-inch system from the turbo flange back, one muffler, big polished tip.', 'Full 4-inch system from the turbo back for big turbo builds.'),
    ('exhaust_fender_exit', 'Fender Exit', 5, 1500, 22, 10, -30, NO_EV, 'Short stainless pipe that exits through a cutout in the front fender, flame-scorched tip.', 'Short pipes dump out the front fender. Almost no back pressure. Race only.'),
    ('exhaust_hood_exit', 'Hood Exit', 4, 1250, 20, 10, -28, NO_EV, 'Short stainless stack pipes that poke up through a vent in the hood, heat-blued tips.', 'Exhaust stacks straight up through the hood. Shortest possible path.')]:
    add(cb, pid, nm, t, pr, fl, art, stats={'sound_level': snd, 'pipe_diameter_in': 3.5 if t >= 3 else 3.0, 'gain_hp': g}, weight=w, brand='Rumbleworks', fit=fit)
hd = 'exhaust_stepped_competition_header'
add(hd, 'exhaust_zoomie_headers', 'Zoomie Headers', 5, 2100, 'Open headers that sweep up and out of the engine bay. Pure race, pure noise.',
    'Headers with each tube curving upward and ending open behind the front wheel, no collector, heat-blued steel.', stats=dict(parts[hd]['stats'], gain_hp=round(parts[hd]['stats'].get('gain_hp', 30) * 1.15)), weight=-40, brand='Rumbleworks')
add('exhaust_burnout_cutouts', 'exhaust_header_dumps', 'Header Dumps', 4, 450,
    'Bolt-on dumps right at the header collectors. Small gains on a 300 hp engine, decent gains on small engines, almost nothing on a big-power build.',
    'Header collector with a short turned-down dump pipe and a bolt-on block-off plate, heat-blued.', stats={'sound_level': 10, 'gain_hp': 10, 'gain_scale': 'inverse'}, weight=-35, brand='Rumbleworks',
    fit={'not_groups': ['diesel', 'ev'], 'not_turbo': True, 'turbo_ok_groups': [], 'why_not': 'Not made for this engine', 'why_turbo': 'Turbo engines dump at the wastegate, not at headers'})

# ---------------------------------------------------------------- rotary parts get their own type
for i in order:
    p = parts[i]
    if p['subcategory'] == 'pistons' and p.get('fit', {}).get('groups') == ['rotary']: p['subcategory'] = 'apex_seals'; p['brand'] = 'Tri-Point Rotary'
    if p['subcategory'] == 'rotary_port_apex': p['brand'] = 'Tri-Point Rotary'

# ---------------------------------------------------------------- superchargers: brands, specific names, new art notes
SC = [i for i in order if parts[i]['subcategory'] == 'supercharger_kit']
for i in SC:
    p = parts[i]; ct = p.get('charger_type', ''); nm = p['name']
    if 'Drag Blower' in nm or 'Pro Mod Blower' in nm or '-71' in nm:
        p['brand'] = 'Big Iron Blower Co.'
        p['art'] = 'Classic drag blower: a long ribbed GMC-style rotor case sitting on a manifold, cogged belt down to the crank, polished front snout. Size sets the case length.'
    elif ct == 'roots':
        p['brand'] = 'Roundhouse Blowers'
        sz = nm.split('L')[0]; size = float(sz)
        if size <= 1.3:
            p['name'] = f'{sz}L Compact Roots Blower'; p['art'] = 'Compact roots blower: small finned rotor case with a short front snout and pulley, sits on a small four-cylinder intake.'
        elif size <= 1.7:
            p['name'] = f'{sz}L Street Roots Blower'; p['art'] = 'Street roots blower: medium rotor case with long cooling fins, front snout and ribbed pulley, satin aluminum.'
        elif size <= 2.3:
            p['name'] = f'{sz}L Factory-Style Roots Blower'; p['art'] = 'Factory-style V8 roots blower: rectangular rotor case hidden under a wide finned intercooler lid, coolant lines on the sides, snout and pulley at the front, painted silver like a modern muscle car.'
        else:
            p['name'] = f'{sz}L Low-Profile Roots Blower'; p['art'] = 'Low-profile roots blower: a flat, wide case that sits low in the V of the engine, intercooler bricks built in under a smooth top, short front snout.'
    elif ct == 'twin_screw':
        p['brand'] = 'Corkscrew Power'; sz = nm.split('L')[0]; size = float(sz)
        if size >= 3.0:
            p['name'] = f'{sz}L Big-Inlet Twin-Screw'; p['art'] = 'Big twin-screw supercharger: tall rotor case with a huge oval billet inlet facing forward and a large twin-blade throttle body, polished aluminum.'
        else:
            p['name'] = f'{sz}L Twin-Screw Blower'; p['art'] = 'Twin-screw supercharger: smooth rounded rotor case with a round front inlet and throttle body, belt pulley on the side.'
    elif ct.startswith('centrifugal'):
        p['brand'] = 'Cyclonix'
        lvl = {'Small': 'C1 Street', 'Medium': 'C2 Sport', 'Large': 'C3 Pro', 'Race': 'C4 Race'}
        for k, v in lvl.items():
            if nm.startswith(k): p['name'] = f'{v} Centrifugal Head Unit'
        p['art'] = 'Gear-driven centrifugal head unit: a polished round compressor volute on a gearcase, cogged belt pulley, a blow-off valve and an outlet pipe to the intercooler. Bigger tiers get a larger volute.'
    p['art_new'] = True
    finish(p)
for i in order:
    s = parts[i]['subcategory']
    if s in ('blower_pulley', 'crank_pulley'): parts[i]['brand'] = 'Roundhouse Blowers'
    if s == 'drive_ratio_gears': parts[i]['brand'] = 'Cyclonix'
    if s == 'sc_accessory': parts[i]['brand'] = 'Big Iron Blower Co.'

# ---------------------------------------------------------------- suspension: many coilovers, with tunability for the coming suspension tuning screen
SUS = 'suspension_coilover_street_kit'
edit(SUS, name='Sport Coilovers', brand='Strutline', suspension_tune={'ride_height_drop_in': 1.5, 'damping': '1-way', 'clicks': 16, 'spring_rate': 'street'},
     art='Coilover pair: red springs on black shock bodies with a threaded height collar, 16-click knob on top.', flavor='Height-adjustable coilovers with 16 damping clicks.')
dc = 'suspension_drag_coilover_kit_soft_rear'
edit(dc, name='Drag Coilovers', brand='Kodiak Ride', suspension_tune={'ride_height_drop_in': 1.0, 'damping': '2-way', 'clicks': 24, 'spring_rate': 'drag soft rear'})
for pid, nm, t, pr, lp, wt, w, tune, brand, art, fl in [
    ('suspension_lowering_springs', 'Lowering Springs', 1, 280, 1, 1, 0, {'ride_height_drop_in': 1.0, 'damping': 'none', 'clicks': 0, 'spring_rate': 'sport'}, 'Strutline', 'Four short progressive springs in bright yellow, stacked in a pair.', 'Drops the car about an inch. Firmer, flatter launches.'),
    ('suspension_street_coilovers', 'Street Coilovers', 1, 620, 2, 2, 2, {'ride_height_drop_in': 1.25, 'damping': '1-way', 'clicks': 10, 'spring_rate': 'street'}, 'Strutline', 'Coilover pair: black springs on silver shock bodies with a threaded height collar.', 'Basic height-adjustable coilovers with 10 damping clicks.'),
    ('suspension_track_coilovers', 'Track Coilovers', 3, 1450, 4, 4, 1, {'ride_height_drop_in': 2.0, 'damping': '2-way', 'clicks': 24, 'spring_rate': 'track'}, 'Nagare Suspension', 'Coilover pair: purple springs, gold anodized shock bodies, separate bump and rebound knobs.', '2-way adjustable coilovers: set bump and rebound separately.'),
    ('suspension_pro_3_way_coilovers', 'Pro 3-Way Coilovers', 4, 2600, 5, 5, 0, {'ride_height_drop_in': 2.5, 'damping': '3-way', 'clicks': 32, 'spring_rate': 'race'}, 'Nagare Suspension', 'Coilover pair with remote reservoir canisters on braided lines, blue springs, three adjuster knobs.', 'Remote-reservoir 3-way coilovers. The most tuning range.'),
    ('suspension_double_adjustable_drag_shocks', 'Double-Adjustable Drag Shocks', 4, 1900, 8, 8, 1, {'ride_height_drop_in': 1.0, 'damping': '2-way drag', 'clicks': 32, 'spring_rate': 'drag soft rear'}, 'Kodiak Ride', 'Rear drag shock pair with big silver bodies, white springs and two knurled knobs each.', 'Rear shocks tuned to let the car squat and hook. Separate extension and compression.'),
    ('suspension_pro_drag_coilover_kit', 'Pro Drag Coilover Kit', 5, 3200, 10, 10, -2, {'ride_height_drop_in': 1.5, 'damping': '3-way drag', 'clicks': 40, 'spring_rate': 'drag'}, 'Kodiak Ride', 'Full set of four drag coilovers, front ones tall and skinny, rear ones fat with remote reservoirs, chrome springs.', 'Front and rear drag coilovers that control weight transfer for the hardest launches.')]:
    add(SUS, pid, nm, t, pr, fl, art, stats={'launch_pct': lp, 'weight_transfer': wt}, weight=w, brand=brand, fit=None, suspension_tune=tune)

# ---------------------------------------------------------------- chassis (body & structure): several can be fitted, one per slot
WR = 'weight_reduction_carbon_fiber_hood'
slot = {'weight_reduction_carbon_fiber_hood': 'hood', 'weight_reduction_strip_interior_race_gutted': 'interior', 'weight_reduction_full_roll_cage': 'cage', 'supercharger_scoop_hat_drag_kit': 'scoop'}
for i, s in slot.items():
    if i in parts: parts[i]['slot'] = s; parts[i]['brand'] = 'Iron Mile Chassis' if s in ('cage',) else 'Weavecraft Carbon' if s == 'hood' else 'Big Iron Blower Co.' if s == 'scoop' else 'Iron Mile Chassis'
wb = parts.pop('suspension_wheelie_bars'); order.remove('suspension_wheelie_bars')
wb.update(subcategory='weight_reduction', slot='wheelie_bars', brand='Kodiak Ride'); parts[wb['id']] = wb; order.append(wb['id']); finish(wb)
for pid, nm, t, pr, w, stats, sl, brand, art, fl in [
    ('chassis_fiberglass_cowl_hood', 'Fiberglass Cowl Hood', 2, 380, -15, {'chassis_stiffness': 0, 'comfort': 0}, 'hood', 'Iron Mile Chassis', 'Car hood with a raised cowl bulge, white gelcoat fiberglass, seen from above at an angle.', 'Light fiberglass hood with a cowl for engine clearance.'),
    ('chassis_carbon_trunk', 'Carbon-Fiber Trunk Lid', 3, 520, -18, {'chassis_stiffness': 0, 'comfort': 0}, 'trunk', 'Weavecraft Carbon', 'Car trunk lid in glossy carbon weave with a small lip spoiler.', 'Carbon trunk lid. Takes weight off the back.'),
    ('chassis_carbon_doors', 'Carbon-Fiber Doors', 4, 1400, -70, {'chassis_stiffness': 0, 'comfort': -3}, 'doors', 'Weavecraft Carbon', 'Pair of car doors in raw carbon weave with no trim panels inside, simple pull straps.', 'Carbon doors with no glass motors or trim. Big weight savings.'),
    ('chassis_lexan_windows', 'Lexan Windows', 3, 650, -25, {'chassis_stiffness': 0, 'comfort': -2}, 'windows', 'Iron Mile Chassis', 'Clear polycarbonate side window panel with a bolted edge and a small sliding vent.', 'Polycarbonate side and rear windows replace the glass.'),
    ('chassis_fiberglass_bumpers', 'Fiberglass Bumpers', 2, 450, -20, {'chassis_stiffness': 0, 'comfort': 0}, 'bumpers', 'Iron Mile Chassis', 'Front bumper cover in plain white fiberglass with a wide lower opening.', 'Light fiberglass front and rear bumpers.'),
    ('chassis_back_seat_delete', 'Back Seat Delete', 2, 260, -45, {'chassis_stiffness': 0, 'comfort': -4}, 'interior', 'Iron Mile Chassis', 'Flat aluminum panel covering where the rear seat was, riveted edges.', 'Pulls the rear seat and covers the hole with a panel.'),
    ('chassis_battery_relocation', 'Battery Relocation Kit', 1, 220, 0, {'chassis_stiffness': 0, 'comfort': 0, 'launch_pct': 1}, 'battery', 'Iron Mile Chassis', 'Small sealed race battery in a black box with a red cutoff switch and a long cable.', 'Moves the battery to the trunk to put weight on the rear tires.'),
    ('chassis_subframe_connectors', 'Subframe Connectors', 1, 260, 8, {'chassis_stiffness': 4, 'comfort': 0}, 'connectors', 'Iron Mile Chassis', 'Two long black square steel tubes with welded end plates.', 'Ties the front and rear subframes together so the body does not twist on launch.'),
    ('chassis_half_cage', 'Half Cage', 3, 650, 45, {'chassis_stiffness': 4, 'comfort': 0}, 'cage', 'Iron Mile Chassis', 'Roll bar hoop behind the seats with two rear braces, gray steel tubes, seen from the side.', 'Main hoop and rear braces. The first step to a full cage.'),
    ('chassis_10_point_chromoly_cage', '10-Point Chromoly Cage', 5, 2400, 70, {'chassis_stiffness': 12, 'comfort': -2}, 'cage', 'Iron Mile Chassis', 'Full roll cage of thin gold-tinted chromoly tubes with door bars and a halo, seen from the side.', 'Certified chromoly cage. Lighter than steel and much stiffer.'),
    ('chassis_chromoly_back_half', 'Chromoly Back-Half', 5, 4200, -60, {'chassis_stiffness': 10, 'comfort': -6, 'launch_pct': 6}, 'back_half', 'Iron Mile Chassis', 'Rear tube frame of chromoly tubing with a 4-link bracket and big wheel tubs, bare metal.', 'Cuts out the rear floor and replaces it with a chromoly tube frame and big tubs.'),
    ('chassis_traction_bars', 'Traction Bars', 1, 240, 6, {'chassis_stiffness': 0, 'comfort': 0, 'launch_pct': 2}, 'rear_link', 'Kodiak Ride', 'Pair of short steel bars with rubber snubbers that bolt under a rear leaf spring.', 'Stops axle wrap so the rear tires stay planted.'),
    ('chassis_ladder_bars', 'Ladder Bars', 3, 780, 12, {'chassis_stiffness': 1, 'comfort': 0, 'launch_pct': 4}, 'rear_link', 'Kodiak Ride', 'Two long triangular ladder-shaped steel bars with adjustment holes, black powder coat.', 'Fixed ladder bars that plant the rear axle on launch.'),
    ('chassis_4_link_conversion', '4-Link Conversion', 4, 1650, 10, {'chassis_stiffness': 2, 'comfort': -1, 'launch_pct': 6}, 'rear_link', 'Kodiak Ride', 'Rear axle housing with four adjustable link bars and brackets with many holes, silver steel.', 'Swaps the rear suspension to an adjustable 4-link for tunable launches.'),
    ('chassis_pro_4_link', 'Pro Double-Adjustable 4-Link', 5, 2600, 8, {'chassis_stiffness': 3, 'comfort': -1, 'launch_pct': 8}, 'rear_link', 'Kodiak Ride', 'Chromoly 4-link with double-adjustable rod ends and an anti-roll bar, gold anodized parts.', 'Chromoly 4-link with fine adjustment for the best 60-foot times.')]:
    spr = {'cage': 'weight_reduction_full_roll_cage', 'back_half': 'weight_reduction_full_roll_cage', 'interior': 'weight_reduction_strip_interior_race_gutted',
           'rear_link': 'suspension_wheelie_bars', 'connectors': 'suspension_wheelie_bars'}.get(sl, WR)
    add(WR, pid, nm, t, pr, fl, art, stats=stats, weight=w, brand=brand, fit=None, slot=sl, compat=dict(parts[WR]['compat'], excludes_layouts=[]), sprite=spr)

# ---------------------------------------------------------------- wheels: a proper catalog
WH = 'wheels_forged_lightweight_set'
edit(WH, name='Monoblock Forged Wheels', brand='Coldforge Wheels', art='Single-piece forged 5-spoke wheel, brushed silver, thin spokes, seen face-on.')
edit('wheels_drag_skinny_fronts_front', name='Spindle-Mount Skinny Fronts', brand='Dragstar Wheels', art='Very narrow polished front-runner wheel with many thin spokes and a tall skinny tire.')
edit('wheels_beadlock_pro_set', name='Beadlock Drag Wheels', brand='Dragstar Wheels')
for pid, nm, t, pr, w, rot, resp, brand, art, fl in [
    ('wheels_flow_formed', 'Flow-Formed Wheels', 1, 780, -12, 3, 1, 'Coldforge Wheels', 'Simple 10-spoke wheel in gunmetal paint, seen face-on.', 'Lighter than cast wheels for a fair price.'),
    ('wheels_classic_5_spoke_mags', 'Classic 5-Spoke Mags', 1, 650, -6, 2, 1, 'Iron Mile Wheels', 'Old-school polished 5-spoke muscle car wheel with a chrome lip and a small center cap.', 'Muscle-car style mags. A little lighter than steel wheels.'),
    ('wheels_5_star_drag', '5-Star Drag Wheels', 2, 980, -18, 4, 1, 'Dragstar Wheels', 'Polished 5-spoke drag wheel with wide flat star-shaped spokes and a deep rear barrel, seen face-on.', 'Lightweight star-spoke drag wheels, the classic look for street-strip cars.'),
    ('wheels_lite_drag', 'Lite-Series Drag Wheels', 3, 1500, -28, 6, 2, 'Dragstar Wheels', 'Polished drag wheel with many thin spokes and drilled lightening holes, very shiny.', 'Very light polished drag wheels for fast 60-foot times.'),
    ('wheels_split_5_spoke', 'Split 5-Spoke Wheels', 2, 1100, -16, 4, 1, 'Coldforge Wheels', 'Modern split 5-spoke wheel (10 thin spokes in pairs), satin black, seen face-on.', 'Street wheels with a sporty split-spoke design.'),
    ('wheels_jdm_mesh', 'Cross-Spoke Mesh Wheels', 2, 1150, -14, 4, 1, 'Hikari Wheels', 'Classic mesh wheel with crossing thin spokes and a polished lip, gold finish.', 'Classic JDM-style mesh wheels with a polished lip.'),
    ('wheels_jdm_6_spoke', '6-Spoke Forged Racing Wheels', 3, 1700, -26, 6, 2, 'Hikari Wheels', 'Forged racing wheel with six straight thick spokes and a machined lip, bronze finish.', 'Forged six-spoke racing wheels. Very light and strong.'),
    ('wheels_jdm_deep_dish', 'Deep-Dish 3-Piece Wheels', 3, 1900, -10, 3, 1, 'Hikari Wheels', 'Three-piece wheel with a very deep stepped chrome lip, small gold center face and visible rim bolts.', 'Flashy deep-dish wheels with a huge chrome lip.'),
    ('wheels_super_concave', 'Super-Concave Forged Wheels', 4, 2400, -24, 6, 2, 'Hikari Wheels', 'Forged wheel with deeply curved concave spokes swooping into the center, gloss black with a red pinstripe.', 'Show-stopping concave forged wheels, still race-light.')]:
    add(WH, pid, nm, t, pr, fl, art, stats={'response': resp, 'rot_mass_lb': rot}, weight=w, brand=brand, fit=None, sprite='wheels_beadlock_pro_set' if brand == 'Dragstar Wheels' else WH)

# ---------------------------------------------------------------- brands for every other part, so the store reads like a parts catalog
BRAND = {'single_turbo': 'Spoolhaus', 'multi_turbo': 'Spoolhaus', 'turbo_manifold': 'Boostline', 'wastegate': 'Gatekeeper', 'boost_controller': 'Gatekeeper',
         'blow_off_valve': 'Hisswerks', 'intercooler': 'Coldfront Cores', 'nitrous_system': 'Frostbite Nitrous', 'nitrous_controller': 'Frostbite Nitrous',
         'nitrous_support': 'Frostbite Nitrous', 'fuel_pump': 'Mistral Fuel Systems', 'methanol_system': 'Coolshot', 'ecu': 'Mapworks', 'camshaft': 'Lobe Logic',
         'cylinder_head': 'Headstrong', 'crankshaft': 'Forgeright', 'connecting_rods': 'Forgeright', 'pistons': 'Forgeright', 'block_upgrade': 'Ironclad Blocks',
         'radiator': 'Coldfront Cores', 'clutch': 'Gripworks', 'flywheel': 'Gripworks', 'transmission': 'Gearhaus', 'final_drive': 'Rear Guard Gears',
         'differential': 'Rear Guard Gears', 'axles_driveshaft': 'Torsion Bros.', 'tire': 'Hookline Tires', 'air_intake': 'Zephyr Induction', 'air_filter': 'Greenleaf Filters',
         'intake_manifold': 'Highrise Speed', 'suspension': 'Strutline', 'weight_reduction': 'Iron Mile Chassis', 'wheel': 'Coldforge Wheels'}
for i in order:
    p = parts[i]
    if not p.get('brand'): p['brand'] = BRAND.get(p['subcategory'], 'Cinder Speed')
    finish(p)

# ---------------------------------------------------------------- catalog tree: new types
tree = P['catalog_tree']
def section(sid):
    for g in tree:
        for s in g['sections']:
            if s['id'] == sid: return s
types = {t['id'] for g in tree for s in g['sections'] for t in s['types']}
if 'apex_seals' not in types: section('rotary')['types'].append({'id': 'apex_seals', 'label': 'Apex seals', 'count': 0})
cnt = {}
for i in order: cnt[parts[i]['subcategory']] = cnt.get(parts[i]['subcategory'], 0) + 1
for g in tree:
    for s in g['sections']:
        for t in s['types']:
            t['count'] = cnt.get(t['id'], 0)
            if t['id'] == 'pistons': t['label'] = 'Pistons'
            if t['id'] == 'weight_reduction': t['label'] = 'Body & chassis'
            if t['id'] == 'fuel_type_kit': t['label'] = 'Fuels'
        s['types'] = [t for t in s['types'] if t['count']]
    g['sections'] = [s for s in g['sections'] if s['types']]
missing = set(cnt) - {t['id'] for g in tree for s in g['sections'] for t in s['types']}
assert not missing, missing

P['parts'] = [parts[i] for i in order]
P['part_count'] = len(P['parts'])
P['brands_note'] = 'Every brand name in this catalog is invented for Cinder. Check them against a trademark search before release.'
P['slot_rule'] = 'Parts replace others in the same subcategory, except weight_reduction (body & chassis), where they replace only parts with the same slot.'
P['_note'] = P['_note'].split(' | Expansion 3')[0] + f' | Expansion 3: brands, wider lines, user edits (tools/expand_catalog_3.py), {len(P["parts"])} parts.'
ids = [p['id'] for p in P['parts']]; assert len(ids) == len(set(ids))
json.dump(P, open(SRC, 'w'), indent=1, ensure_ascii=False)
print('expand_catalog_3:', len(P['parts']), 'parts;', len(GM_RAM_AIR), 'ram-air cars,', len(EU_TWIN), 'EU twin,', len(JDM_TWIN), 'JDM twin')
