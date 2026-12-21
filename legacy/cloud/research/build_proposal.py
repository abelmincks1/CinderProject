"""Builds research/proposed_parts.json from the current catalog plus the new part lines.
Read-only on data/: copies base fields (category, group, section, type_label, compat, needs) from an existing part of the same family."""
import json, copy, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(ROOT, 'data/parts_database.json')))
P = {p['id']: p for p in D['parts']}
RAR = {1: ('common', 1), 2: ('uncommon', 9), 3: ('rare', 17), 4: ('epic', 25), 5: ('legendary', 33)}
ACC = {1: 'Gunmetal', 2: 'Green', 3: 'Blue', 4: 'Purple', 5: 'Gold'}
BOOST = ["Single turbo", "Twin turbo", "Sequential twin turbo", "Supercharged", "Turbo"]
ANY = {"layouts": "any", "displacement_l": [0.0, 99.0], "aspiration": "any", "excludes_layouts": ["Electric"]}
ROT = ["Rotary (2-rotor)", "Rotary (3-rotor)", "Rotary (4-rotor)"]
NEEDS_TURBO = {"any_of": ["turbo"], "why": "Needs a turbo. Fit a turbo kit first, or use a car that came with one", "hard": True}
NEEDS_SC = {"any_of": ["supercharger"], "why": "Needs a supercharger kit. Fit one first", "hard": True}
NEEDS_CF = {"any_of": ["centrifugal"], "why": "Needs a centrifugal (head unit) supercharger kit. Fit one first", "hard": True}
NEEDS_NOS = {"any_of": ["nitrous"], "why": "Needs a nitrous kit. Fit one first", "hard": True}

new, modify = [], []
def part(pid, base, name, tier, price, stats, desc, art, weight=None, compat=None, needs='keep', sprite=None, extra=None, sub=None, type_label=None):
    b = copy.deepcopy(P[base]); existed = pid in P
    if existed: b = copy.deepcopy(P[pid])
    r, lv = RAR[tier]
    b.update(id=pid, name=name, tier=tier, rarity=r, level_req=lv, price=price, stats=stats, description=desc, art=art, art_accent=ACC[tier])
    if weight is not None: b['weight_lb'] = weight
    if compat is not None: b['compat'] = compat
    if needs != 'keep':
        if needs is None: b.pop('needs', None)
        else: b['needs'] = needs
    if sub:
        b['subcategory'] = sub
        for k in ('nitrous_type', 'consumable', 'stages', 'stage_hp', 'requires_ecu_tier'): b.pop(k, None)
    if type_label: b['type_label'] = type_label
    b['art_sprite'] = sprite or b.get('art_sprite') or pid
    b['art_new'] = not existed and sprite is None
    for k in ('rating', 'note', 'perks', 'old_name'): b.pop(k, None)
    if existed: b['old_name'] = P[pid]['name']
    if extra: b.update(extra)
    (modify if existed else new).append(b)
    return b

# ---------- throttle bodies (support NA + boost; small gains, response) ----------
TB = 'intake_90mm_throttle_body'
part('intake_ported_stock_throttle_body', TB, 'Ported Throttle Body', 1, 220, {"response": 1, "gain_hp": 3},
     'Stock throttle body with the bore opened up and the shaft knife-edged. A cheap first step: sharper response, a few hp.',
     'Throttle body: square cast body, round bore with a thin butterfly plate, polished bore edge. Accent ring on the inlet lip.', compat=ANY)
part(TB, TB, 'Big-Bore Throttle Body', 2, 420, {"response": 2, "gain_hp": 6},
     'One bore size up from stock in billet aluminum. Helps once intake and exhaust flow more.',
     'Throttle body: billet block, larger round bore, butterfly plate, cable/drive-by-wire box on the side.', compat=ANY)
part('intake_race_billet_throttle_body', TB, 'Race Throttle Body', 3, 640, {"response": 3, "gain_hp": 10},
     'Oversized billet throttle body for big-cam NA and boosted builds that outflow the stock bore.',
     'Throttle body: thick billet body with machined fins, extra-large round bore, bright butterfly.', compat=ANY)
part('intake_twin_throttle_body', TB, 'Twin Throttle Body', 4, 1100, {"response": 4, "gain_hp": 14},
     'Two throttle bodies side by side on an adapter. Removes the single-bore choke point on big V engines and high-boost builds.',
     'Throttle body: wide oval adapter with two round bores side by side, two butterflies, linked shaft.', compat=ANY)
part('intake_twin_blade_billet_throttle_body', TB, 'Twin-Blade Billet Throttle Body', 5, 1650, {"response": 5, "gain_hp": 18},
     'Huge oval bore with two blades on one shaft. Made for supercharged V8s that need massive airflow; overkill on small engines.',
     'Throttle body: wide oval billet body, two half-moon blades on one shaft, chunky linkage. Accent on the bore lip.', compat=ANY)

# ---------- intercoolers: support only ----------
IC = 'intercooler_front_mount_3in_core'
icc = copy.deepcopy(P[IC]['compat'])
ics = [('intercooler_front_mount_2_5in_core', '2.5" Front-Mount Intercooler', 1, 650, 400, 15, 0.8, 4, 'Thin 2.5-inch core. Fine for small turbos and mild boost.'),
       (IC, '3" Front-Mount Intercooler', 2, 900, 600, 20, 1.0, 5, 'The common street size. Keeps charge air cool up to about 600 hp.'),
       ('intercooler_front_mount_3_5in_core', '3.5" Front-Mount Intercooler', 3, 1300, 850, 26, 1.3, 6, 'Thicker core for big single turbos and high-boost street builds.'),
       ('intercooler_front_mount_4in_core', '4" Front-Mount Intercooler', 4, 1800, 1100, 32, 1.6, 7, 'Big 4-inch core for four-figure builds. A little more pressure drop and lag.'),
       ('intercooler_front_mount_4_5in_race_core', '4.5" Race Intercooler', 5, 2400, 1400, 40, 1.9, 8, 'Thickest air-to-air core. Holds temps at drag-race boost.')]
for pid, nm, t, pr, hp, psi, dp, lag, d in ics:
    part(pid, IC, nm, t, pr, {"rated_hp": hp, "boost_support_psi": psi, "pressure_drop_psi": dp, "spool_lag_add": lag, "charge_cooling_eff": 0.75},
         d + f' Adds no power by itself: it supports up to {hp:,} hp and {psi} psi before charge temps climb and timing gets pulled.',
         f'Front-mount intercooler: flat bar-and-plate core, {nm.split()[0]} thick, end tanks, two round outlets. Thicker core each size.',
         compat=icc, sprite='intercooler_front_mount_3in_core' if pid != IC else None)
part('intercooler_top_mount_intercooler', IC, 'Top-Mount Intercooler', 1, 700, {"rated_hp": 420, "boost_support_psi": 18, "pressure_drop_psi": 0.7, "spool_lag_add": 0, "charge_cooling_eff": 0.75},
     'Sits on top of the engine under a hood scoop. Short piping, quick spool, but heat-soaks past about 420 hp.',
     'Top-mount intercooler: short wide core with a tank on each end, angled to sit under a hood scoop.', compat=icc)
part('intercooler_air_to_water_compact_core', IC, 'Air-to-Water Intercooler', 3, 1900, {"rated_hp": 950, "boost_support_psi": 30, "pressure_drop_psi": 0.7, "spool_lag_add": 2, "charge_cooling_eff": 0.75},
     'Water-cooled core with short charge piping. Quick response; supports about 950 hp and 30 psi.',
     'Air-to-water intercooler: compact brick core with two water hose barbs and a small pump.', compat=icc)
part('intercooler_air_to_water_ice_box_race_kit', IC, 'Race Ice-Box Intercooler', 5, 2900, {"rated_hp": 2000, "boost_support_psi": 50, "pressure_drop_psi": 0.9, "spool_lag_add": 2, "charge_cooling_eff": 0.75},
     'Ice-filled water tank feeding a big core. Supports about 2,000 hp and 50 psi for short passes.',
     'Ice-box intercooler: tall metal tank with a lid and ice inside, hoses to a big brick core.', compat=icc)

# ---------- headers (NA + supercharged; turbo cars use turbo manifolds) ----------
HD = 'exhaust_long_tube_header_1_7_8in'
hdc = dict(ANY, aspiration=["NA", "Supercharged"])
part('exhaust_shorty_headers', HD, 'Shorty Headers', 1, 520, {"tq_pct": 2, "gain_hp": 8},
     'Short 1-5/8" primaries that bolt where the factory manifold was. Easy fit, low-end torque gain.',
     'Headers: short stubby tubes from a flange plate into a small collector. Fewest bends of the set.', compat=hdc, extra={"primary_in": 1.625, "curve_bias": {"low": 2, "mid": 1, "top": 0}})
part('exhaust_mid_length_headers', HD, 'Mid-Length Headers', 2, 820, {"tq_pct": 2.5, "gain_hp": 14},
     '1-3/4" primaries of medium length. Most of a long-tube gain with easier fitment.',
     'Headers: medium tubes curving down into a collector, a little longer than the shorty.', compat=hdc, extra={"primary_in": 1.75, "curve_bias": {"low": 1, "mid": 2, "top": 1}})
part(HD, HD, 'Long-Tube Headers', 3, 1160, {"tq_pct": 3, "gain_hp": 21},
     '1-7/8" long primaries merging far downstream. Strong mid and top-end gains, hardest to install.',
     'Headers: long sweeping tubes into a 4-into-1 collector with a flange.', compat=hdc, extra={"primary_in": 1.875})
part('exhaust_stepped_competition_header', HD, 'Stepped Race Headers', 4, 1800, {"tq_pct": 4, "gain_hp": 33},
     'Primaries that step up in size along the way (1-7/8" to 2"). Built for big-cam, high-rpm and blown engines.',
     'Headers: long tubes with visible step rings partway down, big merge collector. Accent on the step rings.', compat=hdc, extra={"primary_in": 2.0})

# ---------- downpipes (turbo only): size x cat ----------
DP = 'exhaust_3in_downpipe_catless'
dpc = copy.deepcopy(P[DP]['compat'])
for size, t, cap, g, spool, price in [(2.5, 1, 350, 8, -3, 420), (3.0, 2, 600, 15, -5, 640), (3.5, 3, 850, 20, -6, 880), (4.0, 4, 1200, 26, -7, 1150)]:
    sz = f'{size:g}'
    for cat in (True, False):
        pid = f'exhaust_{sz.replace(".", "_")}in_downpipe_{"catted" if cat else "catless"}'
        nm = f'{sz}" {"High-Flow Catted" if cat else "Catless"} Downpipe'
        tier = t if cat else min(5, t + 1) if size == 4.0 else t
        st = {"gain_hp": g - (2 if cat else 0), "spool_shift_pct": spool + (1 if cat else 0), "rated_hp": cap}
        d = (f'{sz}-inch downpipe with a high-flow cat. Flows enough for about {cap:,} hp; quieter and cleaner, almost no power lost.' if cat else
             f'{sz}-inch straight pipe, no cat. Flows enough for about {cap:,} hp; loud, and can cause boost creep with a small wastegate.')
        part(pid, DP, nm, tier, price if not cat else int(price * 1.35), st, d,
             f'Downpipe: bent {sz}" pipe with a turbo flange on one end{", a fat cat canister in the middle" if cat else ""}, flange on the other.',
             compat=dpc, sprite='exhaust_3in_downpipe_catless', extra={"pipe_diameter_in": size, "catted": cat})

# ---------- superchargers: extra sizes ----------
def sc(pid, base, name, tier, price, ref, mx, ceil, par, eff, heat, gain, ratio, size, desc):
    part(pid, base, name, tier, price, {"boost_psi_ref": ref, "boost_psi_max": mx, "hp_ceiling": ceil, "parasitic_loss_pct": par, "efficiency": eff, "heat": heat, "rated_gain_hp": gain},
         desc, P[base]['art'].replace(P[base]['name'], name) if P[base].get('art') else '', sprite=P[base]['art_sprite'], extra={"ref_drive_ratio": ratio, "size": size})
sc('supercharger_rb_1_3_roots', 'supercharger_rb_1_0_mini_roots', '1.3L Roots Supercharger', 1, 2250, 9.5, 12.8, 340, 6, 0.57, 4.2, 140, 2.1, '1.3L/rev',
   'Small 1.3-liter roots blower for 3.0 to 4.5-liter engines. Boost right off idle.')
sc('supercharger_rb_1_9_roots', 'supercharger_rb_1_7_street_roots', '1.9L Roots Supercharger', 2, 2780, 12, 16.2, 500, 8, 0.59, 4.6, 290, 2.25, '1.9L/rev',
   'Mid-size 1.9-liter roots blower. The step between street and big V8 kits.')
sc('supercharger_rb_2_65_roots', 'supercharger_rb_2_9_big_roots', '2.65L Roots Supercharger', 4, 3340, 15.5, 21, 690, 10, 0.6, 5.0, 455, 2.35, '2.65L/rev',
   'Large 2.65-liter roots blower for big V8s. Huge low-end torque.')
sc('supercharger_ts_4_5_screw', 'supercharger_ts_4_0_pro_screw', '4.5L Twin-Screw Supercharger', 5, 5900, 26, 35.1, 1450, 11, 0.78, 6.4, 1120, 2.7, '4.5L/rev',
   'Biggest twin-screw. Made for large-displacement V8s chasing four-figure power.')

# ---------- pulleys and step-up gears: multipliers ----------
BP, CP, GR = 'supercharger_blower_pulley_3_0in', 'supercharger_crank_pulley_8_0in', 'supercharger_step_up_gear_set_4_0_1'
for pid, m, t, pr in [('supercharger_blower_pulley_4pct', 1.04, 1, 140), (BP, 1.08, 2, 190), ('supercharger_blower_pulley_12pct', 1.12, 3, 240), ('supercharger_blower_pulley_16pct', 1.16, 4, 300)]:
    part(pid, BP, f'Blower Pulley +{round((m-1)*100)}%', t, pr, {"drive_mult": m},
         f'Smaller pulley on the blower: spins it {round((m-1)*100)}% faster, about {round((m**1.1-1)*100)}% more boost from whatever blower you run. Bigger blower, bigger gain.',
         'Supercharger pulley: small ribbed pulley with bolt holes, ribs around the edge. Smaller each step; accent on the hub.',
         needs=NEEDS_SC, extra={"for_type": "belt_driven"})
for pid, m, t, pr in [('supercharger_crank_pulley_5pct', 1.05, 2, 290), (CP, 1.10, 3, 360), ('supercharger_crank_pulley_15pct', 1.15, 4, 460)]:
    part(pid, CP, f'Overdrive Crank Pulley +{round((m-1)*100)}%', t, pr, {"drive_mult": m},
         f'Larger crank pulley: drives the blower {round((m-1)*100)}% faster. Stacks with a blower pulley; watch for belt slip past about +25% total.',
         'Crank pulley: large ribbed pulley with a damper ring inside. Bigger each step; accent on the ring.',
         needs=NEEDS_SC, extra={"for_type": "belt_driven"})
for pid, m, t, pr in [('supercharger_step_up_gears_5pct', 1.05, 2, 1100), ('supercharger_step_up_gears_10pct', 1.10, 3, 1550), (GR, 1.15, 4, 2100), ('supercharger_step_up_gears_20pct', 1.20, 5, 2700)]:
    part(pid, GR, f'Step-Up Gears +{round((m-1)*100)}%', t, pr, {"drive_mult": m, "durability_hp_limit": int(900 + (m - 1) * 4000)},
         f'Internal gear set for centrifugal head units: impeller spins {round((m-1)*100)}% faster for about {round((m**1.1-1)*100)}% more boost.',
         'Gear set: two meshing spur gears, one big one small, on a flat plate. Accent on the small gear.',
         needs=NEEDS_CF)

# ---------- nitrous ----------
NB = 'nitrous_dry_75_shot'
def nos(pid, base, name, t, price, shot, typ, stages, desc, art, sprite):
    part(pid, base, name, t, price, {"hp_add": shot, "bottle_seconds": round(10950 / shot)}, desc, art, sprite=sprite,
         extra={"nitrous_type": typ, "stages": stages, "stage_hp": None, "consumable": True})
for shot, t, pr, pid in [(50, 1, 450, 'nitrous_dry_50_shot'), (75, 1, 525, NB), (100, 2, 620, 'nitrous_dry_100_shot'), (150, 3, 760, 'nitrous_dry_150_shot')]:
    nos(pid, NB, f'Dry Nitrous {shot} Shot', t, pr, shot, 'dry', 1,
        f'Single nozzle sprays nitrous only; the ECU and injectors add the fuel. +{shot} hp. Needs injector headroom.',
        'Nitrous kit: blue bottle with a gauge, one small solenoid and a single nozzle with a braided line.', 'nitrous_dry_75_shot')
for shot, t, pr, pid in [(100, 2, 700, 'nitrous_wet_100_shot'), (150, 2, 750, 'nitrous_wet_plate_150_shot'), (200, 3, 900, 'nitrous_wet_200_shot'), (250, 3, 1050, 'nitrous_wet_250_shot'), (300, 4, 1250, 'nitrous_wet_plate_300_shot')]:
    nos(pid, 'nitrous_wet_plate_150_shot', f'Wet Nitrous {shot} Shot', t, pr, shot, 'wet', 1,
        f'Plate or nozzle that sprays nitrous and its own fuel together. +{shot} hp; needs fuel pump headroom, not injector headroom.',
        'Nitrous kit: bottle, two solenoids (nitrous and fuel) and a spray plate with jets.', 'nitrous_wet_plate_150_shot')
nos('nitrous_two_stage_dry_125', NB, 'Two-Stage Dry Nitrous 50+75', 2, 980, 125, 'dry', 2,
    'Two dry stages: 50 at the launch, the full 125 once the tires hook. Less wheelspin than one big hit.',
    'Nitrous kit: bottle with two solenoids side by side and two nozzles.', 'nitrous_dry_75_shot')
for shot, a, b, t, pr, pid in [(250, 100, 150, 3, 1350, 'nitrous_two_stage_wet_250'), (350, 150, 200, 4, 1700, 'nitrous_two_stage_wet_350')]:
    nos(pid, 'nitrous_wet_plate_150_shot', f'Two-Stage Wet Nitrous {a}+{b}', t, pr, shot, 'wet', 2,
        f'Two wet stages: {a} hp off the line, {shot} hp total once traction allows.',
        'Nitrous kit: bottle, four solenoids and a stacked double spray plate.', 'nitrous_wet_plate_150_shot')
for shot, t, pr, pid in [(300, 4, 1600, 'nitrous_direct_port_300'), (400, 4, 1900, 'nitrous_direct_port_400'), (500, 5, 2300, 'nitrous_direct_port_500')]:
    nos(pid, 'nitrous_two_stage_direct_port_600_shot', f'Direct-Port Nitrous {shot} Shot', t, pr, shot, 'direct_port', 1,
        f'A nozzle in every intake runner for even mixture in each cylinder. +{shot} hp single stage.',
        'Nitrous kit: bottle feeding a distribution block with one braided line per cylinder.', 'nitrous_two_stage_direct_port_600_shot')
nos('nitrous_two_stage_direct_port_600_shot', 'nitrous_two_stage_direct_port_600_shot', 'Two-Stage Direct-Port Nitrous 600', 5, 2700, 600, 'direct_port', 2,
    'Direct-port nozzles on two stages: 300 then 600 hp. Race engines only.',
    'Nitrous kit: two bottles, two distribution blocks, a nozzle per runner.', None)
nos('nitrous_three_stage_direct_port_900', 'nitrous_two_stage_direct_port_600_shot', 'Three-Stage Direct-Port Nitrous 900', 5, 3600, 900, 'direct_port', 3,
    'Three stacked direct-port stages up to 900 hp. Needs a stout bottom end and a nitrous controller to put it down.',
    'Nitrous kit: twin bottles, three solenoid banks and a dense web of lines.', 'nitrous_two_stage_direct_port_600_shot')
for p in new + modify:
    if p.get('nitrous_type') and p.get('stages', 1) > 1:
        s = p['stages']; tot = p['stats']['hp_add']
        p['stage_hp'] = {2: [round(tot * 0.4), tot], 3: [round(tot / 3), round(tot * 2 / 3), tot]}[s]
    elif p.get('nitrous_type'): p['stage_hp'] = [p['stats']['hp_add']]
# nitrous support: new subcategory
part('nitrous_progressive_controller', NB, 'Progressive Nitrous Controller', 2, 480, {"ramp_start_pct": 40, "ramp_seconds": 1.5, "launch_pct": 4},
     'Ramps the shot in from 40% to full over 1.5 seconds instead of hitting all at once. Fewer spun tires, same top-end.',
     'Controller: small black box with a two-digit screen, two knobs and a wiring pigtail.', needs=NEEDS_NOS, sub='nitrous_controller', type_label='Nitrous controllers', sprite=None)
part('nitrous_multi_stage_controller', NB, 'Multi-Stage Nitrous Controller', 4, 950, {"ramp_start_pct": 25, "ramp_seconds": 2.5, "launch_pct": 7, "timing_retard_auto": 1, "stage_rpm_window": 1},
     'Programmable controller: ramps each stage, times them by rpm and gear, and pulls timing per stage for safety.',
     'Controller: billet-cased box with a bigger screen and a row of buttons.', needs=NEEDS_NOS, sub='nitrous_controller', type_label='Nitrous controllers')
part('nitrous_bottle_heater', NB, 'Nitrous Bottle Heater', 1, 220, {"shot_consistency_pct": 6},
     'Keeps bottle pressure near 900-950 psi so the shot is the same on every pass, hot or cold.',
     'Bottle heater: flat heating band wrapped around a blue bottle with a thermostat wire.', needs=NEEDS_NOS, sub='nitrous_support', type_label='Nitrous support')
part('nitrous_purge_kit', NB, 'Nitrous Purge Kit', 1, 160, {"launch_pct": 1},
     'Vents air out of the lines before a run so the first second of spray is clean, not a rich bog. Big white cloud.',
     'Purge kit: small solenoid with a nozzle shooting a white vapor plume.', needs=NEEDS_NOS, sub='nitrous_support', type_label='Nitrous support')

# ---------- wastegates and boost controllers ----------
BC = 'turbo_electronic_boost_controller'
for pid, nm, t, pr, ctl, flow, d in [
    ('turbo_upgraded_wastegate_actuator', 'Upgraded Wastegate Actuator', 1, 260, 4, 450, 'Stiffer actuator for the internal wastegate. Holds a few more psi without creep on small turbos.'),
    ('turbo_38mm_external_wastegate', '38mm External Wastegate', 2, 520, 8, 550, 'Small external gate for 1.6 to 2.0-liter engines and small turbos.'),
    ('turbo_44mm_external_wastegate', '44mm External Wastegate', 3, 690, 11, 800, 'The usual street size for single turbos on 2.0 to 3.0-liter engines.'),
    ('turbo_50mm_external_wastegate', '50mm External Wastegate', 4, 860, 14, 1100, 'Big gate for large turbos or big engines that overflow a 44mm.'),
    ('turbo_60mm_external_wastegate', '60mm External Wastegate', 5, 1100, 18, 1600, 'Huge gate for big sixes, V8s and drag builds.')]:
    part(pid, BC, nm, t, pr, {"boost_control": ctl, "gate_flow_hp": flow}, d + f' Controls boost up to about {flow:,} hp of exhaust flow; past that, boost creeps.',
         'Wastegate: round dome housing on a short flanged pipe with a small vacuum nipple on top. Bigger dome each size; accent on the dome cap.',
         needs=NEEDS_TURBO, sub='wastegate', type_label='Wastegates', extra={"twin_needs_pair": True, "section": "turbo"})
part('turbo_manual_boost_controller', BC, 'Manual Boost Controller', 1, 120, {"boost_psi_adjust_range": 6, "spool_pct": -2},
     'Simple bleed valve with a knob. Raises boost up to 6 psi over stock control.',
     'Boost controller: small brass valve with a round knob and two hose barbs.', needs=NEEDS_TURBO, extra={"requires_ecu_tier": 0})
part(BC, BC, 'Electronic Boost Controller', 3, 600, {"boost_psi_adjust_range": 12, "spool_pct": -5},
     'Solenoid controller with a screen. Up to 12 psi over stock control and faster spool.',
     'Boost controller: small screen unit with a solenoid block and two hoses.', needs=NEEDS_TURBO)
part('turbo_race_boost_controller', BC, 'Race Boost Controller', 5, 1150, {"boost_psi_adjust_range": 20, "spool_pct": -7, "launch_pct": 3},
     'Closed-loop controller with boost by gear and by time. Up to 20 psi over stock and boost control off the line.',
     'Boost controller: billet box with a large screen, CO2 bottle fitting and a solenoid pair.', needs=NEEDS_TURBO, extra={"requires_ecu_tier": 3})

# ---------- camshafts ----------
CAM = 'internals_stage_1_cam'; camc = copy.deepcopy(P[CAM]['compat'])
OHV = {"valvetrain": "ohv", "why": "Pushrod (OHV) V8 cam: LS, small-block, Ford pushrod and HEMI-style engines only"}
part(CAM, CAM, 'Stage 1 Camshafts', 1, 640, P[CAM]['stats'], 'Mild cam with a smooth idle. Fits almost any piston engine.', P[CAM]['art'])
part('internals_stage_2_cam', CAM, 'Stage 2 Camshafts', 2, 1000, P['internals_stage_2_cam']['stats'], 'More lift and duration: more top end, a lopey idle.', P['internals_stage_2_cam']['art'])
part('internals_stage_3_cam', CAM, 'Stage 3 Camshafts', 3, 1360, P['internals_stage_3_cam']['stats'], 'Aggressive street/strip cam. Big top end, rough idle, needs supporting mods.', P['internals_stage_3_cam']['art'])
part('internals_truck_cam', CAM, 'Truck Cam', 1, 380, {"tq_pct": 2, "redline_delta_rpm": 200, "idle_quality": 0, "gain_hp": 14},
     'A factory high-lift cam from a truck engine dropped into a pushrod V8. Cheap, stock-like idle, a real gain.',
     'Camshaft: long single cam with many lobes (pushrod style), plain steel finish, small timing gear.', extra={"fit": OHV, "cam_kind": "truck"}, sprite='camshaft')
part('internals_na_cam', CAM, 'NA Camshaft', 3, 1250, {"tq_pct": 4, "redline_delta_rpm": 600, "idle_quality": -4, "gain_hp": 36, "lsa_deg": 112},
     'Tight-LSA cam ground for naturally aspirated pushrod V8s. Big overlap, chop at idle, big top end. Not for boost.',
     'Camshaft: long pushrod cam with tall pointed lobes, timing gear. Accent stripe on the core.',
     compat=dict(camc, aspiration="NA"), extra={"fit": OHV, "cam_kind": "na"}, sprite='camshaft')
part('internals_turbo_specific_cam_low_overlap', CAM, 'Boost Camshaft', 4, 1500, {"tq_pct": 6, "redline_delta_rpm": 300, "idle_quality": -1, "gain_hp": 22, "lsa_deg": 116},
     'Wide-LSA, exhaust-biased cam for turbo and supercharged pushrod V8s. Low overlap so boost stays in the cylinder.',
     'Camshaft: long pushrod cam with broad rounded lobes, exhaust lobes slightly wider. Accent stripe on the core.',
     compat=dict(camc, aspiration=BOOST), extra={"fit": OHV, "cam_kind": "boost"}, sprite='camshaft')
part('internals_nitrous_cam', CAM, 'Nitrous Camshaft', 4, 1500, {"tq_pct": 4, "redline_delta_rpm": 400, "idle_quality": -2, "gain_hp": 20, "lsa_deg": 114, "nitrous_bonus_pct": 8},
     'Wide-LSA cam with extra exhaust duration to clear the big nitrous charge. Makes the shot hit about 8% harder.',
     'Camshaft: long pushrod cam with long exhaust lobes, small blue frost accent.', extra={"fit": OHV, "cam_kind": "nitrous"}, sprite='camshaft')
part('internals_solid_roller_race_cam', CAM, 'Solid-Roller Race Camshaft', 5, 2080, P['internals_solid_roller_race_cam']['stats'],
     'Solid-roller race cam for high-rpm pushrod V8s. The top pushrod cam.', P['internals_solid_roller_race_cam']['art'])

# ---------- crankshafts (6) ----------
for pid, nm, t, pr, dur, stroke, tq, red, d in [
    ('internals_nitrided_cast_crank', 'Nitrided Cast Crankshaft', 1, 1100, 600, 0, 0, 0, 'Factory-style cast crank with a hardened surface. Cheap insurance up to about 600 hp.'),
    ('internals_forged_steel_crank', 'Forged Crankshaft', 2, 1800, 1000, 0, 0, 0, 'Forged 4340 steel. The usual choice up to about 1,000 hp.'),
    ('internals_stroker_6mm_forged_crank', 'Forged Stroker Crankshaft', 3, 2300, 950, 6, 5.4, -360, 'Forged crank with 6 mm more stroke: more displacement and torque, a little less rev.'),
    ('internals_billet_steel_crank', 'Billet Crankshaft', 4, 2900, 1600, 0, 0, 300, 'Machined from solid bar, light and very strong. Holds about 1,600 hp and revs a bit higher.'),
    ('internals_stroker_10mm_billet_crank', 'Billet Stroker Crankshaft', 5, 3400, 1800, 10, 9, -500, 'Billet crank with 10 mm more stroke for big-cube builds. Huge torque.'),
    ('internals_billet_light_counter_crank', 'Pro Mod Billet Crankshaft', 5, 3800, 2600, 0, 0, 300, 'Premium billet for the top of the ladder: about 2,600 hp.')]:
    part(pid, pid, nm, t, pr, {"durability_hp_limit": dur, "stroke_delta_mm": stroke, "tq_pct": tq, "redline_delta_rpm": red}, d, P[pid].get('art', ''))

# ---------- apex seals: rotary-only piston-shelf parts ----------
PIS = 'internals_forged_pistons'
rc = {"layouts": ROT, "displacement_l": [0.0, 99.0], "aspiration": "any", "excludes_layouts": []}
for pid, nm, t, pr, dur, d in [
    ('rotary_reinforced_apex_seals', 'Reinforced Apex Seals', 1, 650, 450, 'Thicker cast seals for a rebuilt rotary. Survive mild boost.'),
    ('rotary_ceramic_apex_seals', 'Ceramic Apex Seals', 2, 1100, 600, 'Ceramic seals that resist chipping and heat.'),
    ('rotary_steel_3mm_apex_seals', '3mm Steel Apex Seals', 3, 1500, 800, 'Wide 3 mm steel seals for big-boost street rotaries.'),
    ('rotary_race_apex_seals', 'Race Apex Seals', 4, 2000, 1100, 'Coated two-piece race seals for high-rpm, high-boost rotaries.'),
    ('rotary_billet_apex_seals', 'Billet Pro Mod Apex Seals', 5, 2600, 1600, 'The strongest seals for drag rotaries.')]:
    part(pid, PIS, nm, t, pr, {"durability_hp_limit": dur, "compression_delta": 0, "gain_hp": 0}, d + ' Rotary engines only; they take the place of pistons.',
         'Apex seals: a row of three thin metal strips with springs, shown with a triangular rotor outline behind them. Accent on the strips.',
         compat=rc, extra={"fit": {"layouts": ROT, "why": "Rotary engines only"}}, sprite=None)

remove = ['internals_pro_race_lifters_pushrods', 'internals_stage_4_race_cam', 'internals_lightweight_billet_crank']
move = [
    {"id": "supercharger_scoop_hat_drag_kit", "to_subcategory": "weight_reduction", "to_shelf": "Chassis", "type_label": "Body & cosmetic",
     "stats": {"comfort": 0, "chassis_stiffness": 0, "cosmetic": 1}, "why": "Cosmetic: no real power. Keeps needs-supercharger."},
    {"subcategory": "rotary_port_apex", "to_shelf": "Piston", "type_label": "Rotary port kits", "why": "Apex Seal shelf item removed; rotary port kits and the new apex seals sit under Piston, rotary-only."},
    {"subcategory": "wastegate", "to_shelf": "Turbo", "why": "Wastegates return (were cut earlier)."},
    {"subcategory": "nitrous_controller", "to_shelf": "Nitrous bottle", "why": "New: nitrous controllers."},
    {"subcategory": "nitrous_support", "to_shelf": "Nitrous bottle", "why": "New: bottle heater and purge (optional)."},
]
sim_notes = {
    "intercooler_support_only": "Use one reference cooling efficiency (0.75) for every boosted build. Each intercooler only sets limits: load = max(hp/rated_hp, boost/boost_support_psi). If load<=1 there is no loss; above it charge temps rise: eff = 0.75*exp(-1.2*(load-1)) and knock margin falls. No intercooler on a boosted car: rated_hp = 1.35 x factory hp, boost_support_psi = stock boost + 6. So an intercooler never adds peak power; it removes the heat-soak penalty.",
    "pulley_multiplier": "drive_mult = blower_pulley.drive_mult * crank_pulley.drive_mult * gears.drive_mult (gears for centrifugal only; pulleys for any belt-driven kit). boost = kit.boost_psi_ref * drive_mult^1.1, clamped to kit.boost_psi_max. Parasitic loss scales by drive_mult^2, heat by drive_mult. Each pulley works alone (drop the needs-both rule). Belt slip warning past drive_mult 1.25 on belt-driven kits.",
    "nitrous": "hp_add arrives per stage_hp: stage 1 at launch, next stages after ~0.6 s each (or rpm window with the multi-stage controller). Progressive controller ramps each stage from ramp_start_pct to 100% over ramp_seconds and adds launch_pct. Dry kits raise injector duty by shot/injector_hp; wet and direct-port raise fuel pump demand instead. Rule of thumb timing pull ~2 deg per 50 hp of shot (auto with the multi-stage controller). Nitrous cam multiplies hp_add by 1+nitrous_bonus_pct/100. Existing nitrous kits carry durability_hp_limit equal to their price (data bug, unused by the sim); dropped here.",
    "wastegate": "Turbo boost control cap uses boost_control as today. New gate_flow_hp: if turbo exhaust demand (hp) > gate_flow_hp, boost creeps above target by (hp/gate_flow_hp-1)*8 psi, which raises knock risk and makes low boost targets unreachable. Twin and sequential turbos need a pair (price x1.6). Catless downpipes add +5% creep demand.",
    "downpipe_headers": "Downpipe rated_hp caps turbo flow (choke above it). Headers are NA/supercharged only; turbo cars use turbo manifolds.",
    "needs_nitrous": "Nitrous controllers and support items use needs.any_of ['nitrous'], a new needs key the sim must learn (today: turbo, supercharger, centrifugal, boost).",
    "throttle_body": "Small gain_hp + response as today; twin and twin-blade bodies gain more on boosted V engines (fitment fork decides layouts).",
}
out = {"_note": "Proposal only. 'new' parts do not exist yet; 'modify' replaces the existing part of the same id (old_name = current name). Prices follow the catalog's tier pattern.",
       "new": new, "modify": modify, "remove": remove, "move": move, "sim_notes": sim_notes}
json.dump(out, open(os.path.join(ROOT, 'research/proposed_parts.json'), 'w'), indent=1)
import collections
c = collections.Counter(p['subcategory'] for p in new); m = collections.Counter(p['subcategory'] for p in modify)
print('new', len(new), dict(c)); print('modify', len(modify), dict(m)); print('remove', remove)
ids = [p['id'] for p in new + modify]; assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
