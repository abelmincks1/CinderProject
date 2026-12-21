# Builds research/fitment_rules.json from the car and engine data plus the hand-written rules below.
import json, os
R = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(R, '..', 'data')
cars = json.load(open(os.path.join(D, 'car_database.json')))['cars']
sw = json.load(open(os.path.join(D, 'engine_swaps.json')))['engines']

# Engine groups by engine code (cars) and swap id. One group per engine.
G = {
 'us_v8_pushrod':      dict(codes=['LT1','302 Z/28','LT4','LS6 454','LT2','LS6','LS7','6.2 Hellcat','440 Magnum','5.0 HO','302 Boss'], swaps=['eng_thunder_v8_6_2l_na','eng_thunder_v8_6_2l_sc','eng_thunder_v8_6_2l_sc_mk2','eng_godzilla','eng_sbc']),
 'us_v10_pushrod':     dict(codes=['8.4 V10'], swaps=[]),
 'us_v8_dohc':         dict(codes=['Coyote Gen3','5.2 Voodoo','5.2 Predator','5.4 SC'], swaps=['eng_thunder_v8_5_0l_na','eng_thunder_v8_5_2l_na']),
 'us_v6_pushrod_turbo':dict(codes=['3.8 Turbo'], swaps=[]),
 'diesel':             dict(codes=[], swaps=['eng_6bt']),
 'ev':                 dict(codes=['Tri-motor'], swaps=['eng_thunder_dual_motor_motor_ev']),
 'rotary':             dict(codes=['13B-REW','13B-T','13B-MSP Renesis'], swaps=['eng_kaze_rotary_r2_1_3l_st','eng_26b']),
 'subaru_turbo_boxer': dict(codes=['EJ22G','EJ257'], swaps=['eng_kaze_flat_4_2_5l_t']),
 'eu_turbo':           dict(codes=['690T','DAZA 2.5 TFSI','4.0 TFSI','2.7T','N54B30','S55B30','S58B30','F120A','1.4 T-Jet','Duratec RS 2.5','M840T','M133','M178','M64/60','MA1.01','M44/51','F4Rt','EA888 Gen3','EA888 Gen4','B58B30'], swaps=['eng_alpen_i6_3_0l_tt','eng_kaze_i6_3_0l_t','eng_w16']),
 'jdm_turbo':          dict(codes=['K20C1','MZR DISI L3-VDT','6G72 TT','4G63T','4G63','4B11T','SR20DET','VR38DETT','RB26DETT','RB25DET','VR30DDTT','3S-GTE','1JZ-GTE','G16E-GTS','2JZ-GTE'], swaps=['eng_kaze_i4_2_0l_t_mk2','eng_kaze_i4_2_0l_t_mk3','eng_kaze_i6_2_5l_t','eng_kaze_i6_2_6l_tt','eng_kaze_i6_3_0l_tt','eng_kaze_v6_3_8l_tt']),
 'other_turbo':        dict(codes=['EcoBoost 2.3'], swaps=['eng_barra']),
 'sc_dohc_small':      dict(codes=['W11B16A','2GR-FE SC'], swaps=[]),
 'na_i4':              dict(codes=['M10','S14B23','M102 2.5-16','XU9JA','1.8 8V','B16A2','B16B','B18C5','F20C','B6ZE','PE-VPS','3S-GE','4A-GE'], swaps=['eng_kaze_i4_1_8l_na','eng_kaze_i4_2_4l_na','eng_f20c','eng_busa']),
 'na_boxer4':          dict(codes=['FA24D'], swaps=[]),
 'na_i6':              dict(codes=['S50B30US','S54B32','L24','S20'], swaps=[]),
 'na_v6':              dict(codes=['C30A','VQ35DE','VQ37VHR'], swaps=['eng_kaze_v6_3_5l_na']),
 'na_flat6':           dict(codes=['MA1.75','911/83','M97/76','MA1.76'], swaps=[]),
 'na_exotic_v8_v10_v12':dict(codes=['5.2 FSI','S65B40','S62B50','F136 FB','5.2 V10','M156','2UR-GSE'], swaps=['eng_1uz','eng_f1_v10','eng_cgt_v10','eng_l539']),
}
code2g = {c: g for g, v in G.items() for c in v['codes']}
sw2g = {s: g for g, v in G.items() for s in v['swaps']}
groups = {g: {'cars': [], 'swaps': list(v['swaps']), 'engine_codes': list(v['codes'])} for g, v in G.items()}
miss = []
for c in cars:
    g = code2g.get(c['engine_code'])
    if not g: miss.append(c['id']); continue
    groups[g]['cars'].append(c['id'])
for s in sw:
    if s['id'] not in sw2g: miss.append(s['id'])
assert not miss, miss

FORCED = ['Single turbo', 'Twin turbo', 'Sequential twin turbo', 'Supercharged', 'Turbo']
TURBO_G = ['eu_turbo', 'jdm_turbo', 'other_turbo', 'subaru_turbo_boxer', 'us_v6_pushrod_turbo', 'diesel']
ICE_GAS = [g for g in G if g not in ('ev', 'diesel')]
PISTON_GAS = [g for g in ICE_GAS if g != 'rotary']
US_V8 = ['us_v8_pushrod', 'us_v8_dohc', 'us_v10_pushrod']

rules = {
 'header': {'groups': [g for g in ICE_GAS], 'aspiration': ['NA', 'Supercharged'], 'also_if_group': ['subaru_turbo_boxer'],
   'blocked_when': 'engine is turbocharged (factory or added turbo kit): the turbo manifold replaces the header',
   'why': 'Headers replace the exhaust manifold on NA and supercharged engines; turbo engines use a turbo manifold and downpipe instead',
   'ladder': ['Shorty headers', 'Mid-length headers', 'Long-tube headers', 'Stepped race headers'],
   'notes': 'Subaru EJ turbo exception: equal-length header + up-pipe sits before the turbo. Mid/rear-engine exotics mostly get shorty or equal-length.'},
 'downpipe': {'needs': 'turbo', 'groups': TURBO_G + ['rotary'], 'why': 'Bolts to the turbo outlet; only exists on turbo engines (factory or added kit)',
   'ladder': ['High-flow catted downpipe', 'Catless downpipe', 'Big catless downpipe (4 in)'],
   'size_by_engine': {'3 in': 'I3/I4/flat-4/rotary', '3.5 in': 'I5/I6/V6 single turbo', 'twin downpipes': 'twin-turbo V6/V8/I6 (N54, VR38, RS6, AMG GT, 720S, 911 Turbo)', '4 in': 'big single conversions, diesel'},
   'flavor': 'Headline exhaust mod for European turbo cars (BMW N54/B58/S55/S58, VW/Audi EA888 and 2.5 TFSI, AMG M133/M178)'},
 'turbo_manifold': {'needs': 'turbo', 'groups': TURBO_G + PISTON_GAS, 'why': 'Mounts the turbo; part of any turbo conversion', 'notes': 'Twin-to-single conversion (2JZ, 1JZ, RB26, N54) uses a tubular single-turbo manifold'},
 'camshaft_stage': {'parts': ['Stage 1', 'Stage 2', 'Stage 3'], 'groups': PISTON_GAS + ['diesel'], 'why': 'Every piston engine has stage cams; DOHC engines (Honda K/B, 2JZ, RB, EJ, BMW S) are sold this way',
   'diesel_note': 'Diesel gets one street/tow cam only'},
 'camshaft_purpose': {'parts': ['NA camshaft', 'Boost camshaft', 'Nitrous camshaft', 'Truck/torque camshaft'], 'groups': US_V8 + ['us_v6_pushrod_turbo'],
   'why': 'Purpose-ground cams (wide-LSA boost cams, NA cams, nitrous cams, truck cams) are an American V8 thing: LS/LT, SBC/BBC, Ford pushrod and Coyote/Voodoo/Predator, Gen III Hemi',
   'per_part': {'NA camshaft': {'aspiration': ['NA']}, 'Boost camshaft': {'needs': 'boost', 'lsa': '112-118 deg, low overlap'},
     'Nitrous camshaft': {'needs': 'nitrous', 'note': 'more exhaust duration, wide LSA'}, 'Truck/torque camshaft': {'groups': ['us_v8_pushrod'], 'note': 'LS truck cam style, low-rpm torque'}},
   'exception': 'us_v6_pushrod_turbo (Buick GN) gets the Boost camshaft only'},
 'camshaft_solid_roller': {'valvetrain': 'ohv', 'groups': ['us_v8_pushrod', 'us_v10_pushrod'], 'why': 'Solid-roller race cams are a pushrod drag-engine part'},
 'cylinder_head': {'groups': PISTON_GAS + ['diesel'], 'why': 'Universal for piston engines (user rule)'},
 'valvetrain': {'remove': True, 'why': 'User: useless part, remove Race Lifters & Pushrods'},
 'rotary_only': {'parts': ['Apex seals (all tiers)', 'Street/bridge/peripheral port kits'], 'groups': ['rotary'], 'shelf': 'Piston',
   'why': 'Rotaries have no pistons, rods, cams or valves; apex seals take the piston slot and porting replaces cam/head work'},
 'piston_engine_only': {'subcategories': ['pistons', 'connecting_rods', 'crankshaft', 'camshaft', 'cylinder_head', 'block_upgrade'], 'excludes_groups': ['rotary', 'ev'],
   'diesel': 'allowed except Forged NA Pistons'},
 'itb': {'aspiration': ['NA'], 'groups': PISTON_GAS + ['rotary'], 'why': 'ITB kits exist for most NA engines (Honda B/K/F, Toyota 4A-GE/3S-GE, BMW, Nissan SR/RB/L, LS V8 stack kits)',
   'factory_itb_cars': ['bmw_m3_e30_1987', 'bmw_m3_e46_2001', 'bmw_m5_e39_1999', 'bmw_m3_e92_2008', 'nissan_skyline_gt_r_r32_1989', 'nissan_skyline_gt_r_r33_1995', 'nissan_skyline_gt_r_r34_1999', 'porsche_911_gt3_992_2022', 'nissan_skyline_2000gt_r_kpgc10_1970', 'porsche_911_carrera_rs_2_7_classic_1973'],
   'factory_itb_rule': 'Already on individual throttles: single throttle-body upgrades do not fit; offer the race ITB kit (bigger bores) as the upgrade',
   'notes': 'US E36 M3 S50B30US has a single throttle (Euro S50 had ITBs). RB26 cars are turbo but factory ITB: allow the race ITB kit there as an exception. KPGC10 S20 and 911 RS 2.7 count as factory individual throttles (triple carbs / mechanical injection stacks).'},
 'throttle_body': {'ladder': {'Stock throttle body': 'baseline, all gasoline engines with a single throttle', 'Upgraded throttle body': 'all gasoline single-throttle engines',
     'Twin throttle bodies': 'us_v8_dohc (Coyote/Voodoo dual-TB intakes) and V engines with two throttles', 'Twin-blade oval throttle body': 'US V8s, mainly supercharged (Mustang 5.0/Coyote/Predator, LS/LT, Hemi): Kenne Bell-style oval twin-blade'},
   'excludes_groups': ['ev', 'diesel'], 'excludes_cars_factory_itb': True, 'twin_blade_groups': US_V8},
 'intercooler': {'needs': 'boost', 'why': 'Only boosted engines; supports boost, adds no power (user rule)',
   'top_mount_groups': ['subaru_turbo_boxer', 'sc_dohc_small:mini_cooper_s_r53_2002', 'rotary:mazda_rx_7_turbo_ii_fc3s_1986'],
   'air_to_water_typical': 'factory supercharged V8s (LT4, Hellcat, Predator, Ford GT) and roots/twin-screw kits', 'front_mount': 'everything else turbo'},
 'supercharger_pd': {'types': ['Roots', 'Twin-screw'], 'groups': PISTON_GAS, 'aspiration': ['NA', 'Supercharged'], 'why': 'Positive-displacement kits sit on the intake; not for rotary, diesel or EV',
   'common_platforms': 'LS/LT, Coyote, Hemi, Miata, 86/BRZ, Honda K/S2000, Mini (factory), Lotus 2GR (factory)'},
 'supercharger_centrifugal': {'groups': PISTON_GAS + ['rotary'], 'aspiration': ['NA', 'Supercharged'], 'why': 'Belt-driven compressor, fits almost anything with a front belt drive'},
 'drag_blower': {'parts': ['6-71', '8-71', '10-71', '14-71', 'Billet 14-71'], 'groups': US_V8, 'displacement_l': [4.5, 99], 'why': 'GMC-style drag blowers on blower manifolds: American V8 drag cars'},
 'blower_pulley': {'needs': 'supercharger_pd_or_drag', 'why': 'Smaller pulley spins the blower faster: boost multiplier'},
 'crank_pulley': {'needs': 'supercharger', 'why': 'Overdrive crank pulley: boost multiplier with any belt-driven blower'},
 'step_up_gears': {'needs': 'centrifugal', 'why': 'Gear ratio inside centrifugal head units'},
 'scoop_hat': {'move_to': 'Chassis', 'needs': 'drag_blower', 'cosmetic': True, 'why': 'User: cosmetic, no real power'},
 'wastegate': {'needs': 'turbo', 'groups': TURBO_G + PISTON_GAS, 'why': 'Controls boost on any turbo; external gates for turbo kits and single conversions'},
 'nitrous': {'groups': ICE_GAS, 'why': 'Spark-ignition gasoline engines (piston and rotary); most popular on NA V8s',
   'dry_needs_port_injection': {'optional': True, 'di_only_codes': ['N54B30', 'S55B30', 'S58B30', 'B58B30', '690T', '4.0 TFSI', 'M133', 'M178', 'MA1.01', 'K20C1', 'MZR DISI L3-VDT', 'EcoBoost 2.3', 'VR30DDTT', 'LT1', 'LT2', 'LT4'],
      'rule': 'Direct-injection-only engines get wet kits only (dry kits rely on the port injectors for extra fuel)'}},
 'nitrous_controller': {'needs': 'nitrous'},
 'ignition': {'excludes_groups': ['ev', 'diesel'], 'why': 'Diesels have no spark'},
 'fuel_type_kit': {'excludes_groups': ['ev', 'diesel'], 'why': 'E85, race gas and methanol are gasoline-engine conversions'},
 'injectors_fuel_pump': {'excludes_groups': ['ev'], 'diesel': 'separate diesel injector + injection pump ladder (fuel plate, governor springs)'},
 'ecu': {'excludes_groups': ['ev']},
 'exhaust_system_muffler': {'excludes_groups': ['ev']},
 'cooling': {'groups': 'all', 'note': 'EV keeps radiators (battery/inverter cooling)'},
 'clutch_flywheel_gearsets': {'excludes_groups': ['ev'], 'note': 'already handled by fit.trans in the sim'},
}

exclusives = [
 {'name': 'IS38 turbo upgrade', 'cars': ['volkswagen_golf_gti_mk7_5_2018'], 'why': 'Golf R turbo bolts onto the GTI EA888 Gen3'},
 {'name': 'Hybrid IS38 turbo', 'cars': ['volkswagen_golf_r_mk7_2015'], 'why': 'Upgraded-wheel IS38 for cars that already have one'},
 {'name': 'Single-turbo conversion', 'cars': ['toyota_supra_turbo_a80_1993', 'toyota_chaser_tourer_v_jzx100_1996', 'nissan_skyline_gt_r_r32_1989', 'nissan_skyline_gt_r_r33_1995', 'nissan_skyline_gt_r_r34_1999', 'bmw_335i_e92_2007'], 'swaps': ['eng_kaze_i6_3_0l_tt', 'eng_kaze_i6_2_6l_tt', 'eng_alpen_i6_3_0l_tt'], 'why': 'Classic twin-to-single swap on 2JZ, RB26, N54'},
 {'name': 'Hybrid turbo upgrade', 'codes': ['B58B30', 'S55B30', 'S58B30'], 'why': 'Upgraded-wheel factory turbos for BMW turbo sixes'},
 {'name': 'Port injection kit', 'codes': ['N54B30', 'B58B30', 'S55B30', 'S58B30'], 'why': 'Adds port injectors to DI-only BMW engines for E85'},
 {'name': 'Equal-length header & up-pipe', 'groups': ['subaru_turbo_boxer'], 'why': 'Subaru EJ boxer rumble delete, spools faster'},
 {'name': 'Top-mount intercooler', 'groups': ['subaru_turbo_boxer'], 'cars': ['mini_cooper_s_r53_2002', 'mazda_rx_7_turbo_ii_fc3s_1986'], 'why': 'Factory TMIC layout'},
 {'name': 'Supercharger pulley reduction', 'cars': ['mini_cooper_s_r53_2002', 'lotus_exige_s_series_3_2012'], 'why': 'Small factory blowers, cheapest boost'},
 {'name': 'Bigger factory blower', 'codes': ['6.2 Hellcat', 'LT4', '5.2 Predator', '5.4 SC'], 'why': 'Upgrade the factory supercharger to a larger one'},
 {'name': 'LS truck cam', 'groups': ['us_v8_pushrod'], 'why': 'Cheap junkyard-hero cam'},
 {'name': 'MDS/AFM delete', 'codes': ['6.2 Hellcat', 'LT1', 'LT4', 'LT2'], 'swaps': ['eng_thunder_v8_6_2l_sc_mk2'], 'why': 'Removes cylinder deactivation for cams'},
 {'name': 'Dual throttle-body intake', 'groups': ['us_v8_dohc'], 'why': 'Coyote dual-TB conversion'},
 {'name': 'Fuel plate & governor springs', 'groups': ['diesel'], 'why': 'Classic 12-valve Cummins power mod'},
 {'name': 'Compound turbo kit', 'groups': ['diesel'], 'why': 'Two-stage turbo for diesels'},
 {'name': 'Bridge / peripheral port', 'groups': ['rotary'], 'why': 'Rotary-only porting'},
]
data_flags = {'sohc_in_reality_but_marked_dohc': ['bmw_2002tii_e10_1971 (M10)', 'peugeot_205_gti_1_9_205_1988 (XU9JA 8v)', 'volkswagen_golf_gti_mk1_1983 (1.8 8V)', 'nissan_fairlady_z_240z_s30_1970 (L24)', 'porsche_911_carrera_rs_2_7_classic_1973 (911/83, SOHC per bank)'],
  'note': 'Car data says dohc for these; real engines are SOHC. Harmless for stage-cam rules.'}

out = {'_note': 'Cinder fitment research. groups map every car (by engine code) and swap engine (by id) to one engine group. rules key part families to allowed/excluded groups, aspiration, and needs. Proposed schema for parts: fit.groups (allow list) and fit.not_groups, with why; resolve a car or swap engine to its group via engine_groups.',
  'engine_groups': {g: dict(v, count=len(v['cars']) + len(v['swaps'])) for g, v in groups.items()}, 'rules': rules, 'exclusives': exclusives, 'data_flags': data_flags}
json.dump(out, open(os.path.join(R, 'fitment_rules.json'), 'w'), indent=1)
for g, v in groups.items(): print(g, len(v['cars']), len(v['swaps']))
