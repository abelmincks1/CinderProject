"""Slim the parts catalog to about 115 plain-named parts with store descriptions.

Keeps one part per real step (small/medium/large turbo, street/race clutch...) and every part made for
specific engines (rotary, NA-only, boost-only, big-V8 drag blowers, autos, AWD). Brands are dropped.
Stats, fit rules and ids are kept, so the sim behaves exactly as before for the parts that remain.
Run from the project root:  python3 tools/slim_catalog.py
"""
import json, shutil, os

SRC = 'data/parts_database.json'
if not os.path.exists('backups/parts_database_full_470.json'):
    os.makedirs('backups', exist_ok=True); shutil.copy(SRC, 'backups/parts_database_full_470.json')
P = json.load(open('backups/parts_database_full_470.json'))

# id -> (new name, what it is / why you'd buy it)
KEEP = {
 # turbo
 'turbo_kt_25_street': ('Small Turbo', 'Quick-spooling turbo for small engines and mild builds.'),
 'turbo_kt_35_sport': ('Medium Turbo', 'All-round street turbo with a good mix of spool and top end.'),
 'turbo_kt_45_big_single': ('Large Turbo', 'Big single turbo for serious power; spools later than the smaller ones.'),
 'turbo_kt_30v_variable_vane': ('Variable-Vane Turbo', 'Moving vanes give fast spool and a wide powerband.'),
 'turbo_kt_76_drag_pro': ('Race Turbo', 'Drag-race turbo for fully built engines.'),
 'turbo_kt_94_colossus': ('Pro Mod Turbo', 'The biggest single turbo in the shop, for all-out builds.'),
 'turbo_twin_parallel_kit_kt_35_x2': ('Twin Turbo Kit', 'Two matched turbos, one per side or per bank.'),
 'turbo_sequential_twin_kt_30_kt_55': ('Sequential Twin Turbo', 'A small turbo for early boost, then a big one for top end.'),
 'turbo_tubular_equal_length_manifold': ('Tubular Turbo Manifold', 'Equal-length turbo manifold for street builds.'),
 'turbo_forward_mount_race_manifold': ('Race Turbo Manifold', 'Heavy-duty turbo manifold for big power.'),
 'turbo_wg_50_external_wastegate': ('External Wastegate', 'Steadier boost control and slightly faster spool.'),
 'turbo_atmospheric_race_blow_off': ('Blow-Off Valve', 'Vents boost between shifts, with the classic sound.'),
 'turbo_electronic_boost_controller': ('Electronic Boost Controller', 'Lets you raise and fine-tune boost.'),
 # supercharger
 'supercharger_rb_1_7_street_roots': ('Roots Supercharger', 'Instant boost and big low-end torque.'),
 'supercharger_ts_2_3_screw': ('Twin-Screw Supercharger', 'More efficient than a Roots, strong everywhere.'),
 'supercharger_cf_2_street_head_unit': ('Centrifugal Supercharger', 'Belt-driven blower that builds boost with rpm, like a turbo with no lag.'),
 'supercharger_8_71_style_drag_blower': ('8-71 Drag Blower', 'Classic top-mount drag blower for big V8s.'),
 'supercharger_14_71_style_drag_blower': ('14-71 Drag Blower', 'Huge top-mount blower for all-out big-V8 drag builds.'),
 'supercharger_blower_pulley_3_0in': ('Overdrive Blower Pulley', 'Smaller blower pulley spins the supercharger faster for more boost. Pair it with the crank pulley.'),
 'supercharger_crank_pulley_8_0in': ('Overdrive Crank Pulley', 'Bigger crank pulley spins the supercharger faster for more boost. Pair it with the blower pulley.'),
 'supercharger_impeller_80mm_race': ('Race Impeller', 'Bigger impeller for a centrifugal supercharger.'),
 'supercharger_step_up_gear_set_4_0_1': ('Step-Up Gear Set', 'Spins a centrifugal supercharger faster for more boost.'),
 'supercharger_scoop_hat_drag_kit': ('Blower Scoop & Hat', 'Drag scoop that feeds a supercharger cold air.'),
 # intercooler / nitrous
 'intercooler_front_mount_3in_core': ('Front-Mount Intercooler', 'Big front-mount core that keeps boosted air cool.'),
 'intercooler_top_mount_intercooler': ('Top-Mount Intercooler', 'Sits on top of the engine, like on boxer and some rally cars. Short pipes, quick response.'),
 'intercooler_air_to_water_compact_core': ('Air-to-Water Intercooler', 'Water-cooled core with short piping and strong cooling.'),
 'intercooler_air_to_water_ice_box_race_kit': ('Race Ice-Box Intercooler', 'Ice-water drag intercooler, the coldest charge in the shop.'),
 'nitrous_dry_75_shot': ('Dry Nitrous Kit', 'Simple starter nitrous kit.'),
 'nitrous_wet_plate_150_shot': ('Wet Nitrous Kit', 'Plate system that adds nitrous and fuel together.'),
 'nitrous_two_stage_direct_port_600_shot': ('Race Two-Stage Nitrous', 'Direct-port, two-stage drag system. Needs a very strong engine.'),
 # intake
 'intake_oiled_cotton_gauze_filter': ('Performance Air Filter', 'Higher-flow drop-in filter.'),
 'intake_cold_air_intake': ('Cold Air Intake', 'Pulls cooler air from outside the engine bay.'),
 'intake_carbon_ram_air_box': ('Ram-Air Intake', 'Sealed carbon airbox fed by a ram-air duct.'),
 'intake_90mm_throttle_body': ('Big Throttle Body', 'Larger throttle opening for more airflow.'),
 'intake_single_plane_race_manifold': ('Race Intake Manifold', 'High-rpm single-plane intake manifold.'),
 'intake_individual_throttle_bodies_kit': ('Individual Throttle Bodies', 'One throttle per cylinder: sharp response and a race sound.'),
 'intake_billet_boost_plenum': ('Boost Intake Plenum', 'Billet plenum built to handle boost.'),
 'intake_sheet_metal_drag_plenum': ('Drag Intake Plenum', 'Big fabricated plenum for drag builds.'),
 # fuel
 'fuel_550cc_injector_set': ('550cc Injectors', 'First injector step for light boost or big NA builds.'),
 'fuel_1000cc_injector_set': ('1000cc Injectors', 'Common choice for turbo and supercharged street builds.'),
 'fuel_1700cc_injector_set': ('1700cc Injectors', 'Large injectors for high-power and E85 builds.'),
 'fuel_2600cc_injector_set': ('2600cc Injectors', 'Massive injectors for race-fuel and methanol builds.'),
 'fuel_single_high_flow_in_tank_pump': ('High-Flow Fuel Pump', 'In-tank pump upgrade for light builds.'),
 'fuel_dual_in_line_race_pumps': ('Race Fuel Pumps', 'Dual in-line pumps for serious power.'),
 'fuel_belt_driven_mechanical_pump': ('Mechanical Drag Fuel Pump', 'Belt-driven pump that never runs out of flow.'),
 'fuel_return_style_race_fuel_system': ('Race Fuel System', 'Return-style lines, rails and regulator for stable fuel pressure.'),
 'fuel_e85_flex_fuel_kit': ('E85 Flex-Fuel Kit', 'Run E85 for more timing and a cooler charge; plan on bigger injectors.'),
 'fuel_race_gas_cell_kit': ('Race Gas Kit', 'Fuel cell and plumbing for high-octane race gas.'),
 'fuel_methanol_fuel_conversion': ('Methanol Conversion', 'Converts the fuel system to methanol, the drag-race fuel.'),
 'methanol_stage_2_water_methanol_kit': ('Water-Methanol Kit', 'Sprays water-methanol to cool the charge and stop knock.'),
 # exhaust
 'exhaust_long_tube_header_1_7_8in': ('Long-Tube Headers', 'Long primaries for more top-end power.'),
 'exhaust_stepped_competition_header': ('Race Headers', 'Stepped competition headers for built engines.'),
 'exhaust_3in_downpipe_catless': ('Catless Downpipe', 'Free-flowing downpipe for turbo cars; quicker spool.'),
 'exhaust_3in_cat_back': ('Cat-Back Exhaust', '3-inch cat-back with a sportier sound.'),
 'exhaust_titanium_race_exhaust': ('Titanium Race Exhaust', 'Light, free-flowing titanium race exhaust.'),
 'exhaust_burnout_cutouts': ('Exhaust Cutouts', 'Open the exhaust at the track, close it on the street. Loud.'),
 # electronics
 'ecu_stock_ecu_reflash': ('ECU Reflash', 'Stock computer with a performance tune.'),
 'ecu_tuned_stock_ecu': ('Tuned ECU', 'Fully tuned stock computer with boost and launch control.'),
 'ecu_full_standalone_ecu': ('Full Standalone ECU', 'Aftermarket computer with almost every tuning feature.'),
 'ecu_pro_mod_multi_map_ecu': ('Race ECU', 'Top-level race computer: every feature, multiple maps.'),
 'ecu_wideband_o2_sensor': ('Wideband O2 Sensor', 'Reads air-fuel ratio accurately for safer fueling.'),
 'ignition_performance_coil_packs': ('Performance Coil Packs', 'Stronger spark for more boost and timing.'),
 'ignition_multi_spark_ignition_box': ('Race Ignition Box', 'Multi-spark ignition for high boost and nitrous.'),
 # internals
 'internals_forged_domed_na_pistons': ('Forged NA Pistons', 'High-compression forged pistons for NA engines.'),
 'internals_forged_dished_boost_pistons': ('Forged Boost Pistons', 'Low-compression forged pistons built for boost.'),
 'internals_billet_drag_pistons': ('Billet Drag Pistons', 'Billet pistons for extreme boost.'),
 'internals_forged_h_beam_rods': ('Forged Rods', 'Forged H-beam rods, the first bottom-end step.'),
 'internals_billet_h_beam_rods': ('Billet Rods', 'Billet rods for high-power builds.'),
 'internals_stroker_6mm_forged_crank': ('Stroker Crankshaft', 'Longer stroke for more displacement and torque; lowers redline a little.'),
 'internals_billet_steel_crank': ('Billet Crankshaft', 'Billet crank for very high power.'),
 'internals_ductile_iron_sleeved_block': ('Sleeved Block', 'Iron-sleeved block for big boost.'),
 'internals_billet_race_block': ('Billet Race Block', 'Solid billet block for the most extreme builds.'),
 'internals_head_stud_kit': ('Head Stud Kit', 'Keeps the head sealed under high boost.'),
 'internals_stage_2_cam': ('Street Camshafts', 'Mild cams for more power and a slightly higher redline.'),
 'internals_stage_4_race_cam': ('Race Camshafts', 'Aggressive cams for top-end power; rough idle.'),
 'internals_turbo_specific_cam_low_overlap': ('Boost Camshafts', 'Low-overlap cams made for turbo and supercharged engines.'),
 'internals_titanium_retainers_springs': ('Titanium Valve Springs', 'Stronger springs and retainers for higher rpm.'),
 'internals_pro_race_lifters_pushrods': ('Race Lifters & Pushrods', 'Heavy-duty valvetrain for pushrod engines.'),
 'internals_ported_polished_head': ('Ported Cylinder Head', 'Ported and polished for better airflow.'),
 'internals_cnc_competition_head': ('Race Cylinder Head', 'CNC competition head with big airflow.'),
 'rotary_street_port_housing': ('Street Port Housing', 'Mild port job for rotary engines.'),
 'rotary_peripheral_port_housing': ('Peripheral-Port Housing', 'All-out race port for rotaries; huge top end, rough idle.'),
 'rotary_apex_seals_carbon_ceramic': ('Race Apex Seals', 'Carbon-ceramic apex seals that let a rotary hold big boost.'),
 # cooling
 'cooling_aluminum_radiator_3_row': ('Aluminum Radiator', 'Bigger aluminum radiator for more cooling.'),
 'cooling_triple_pass_race_radiator': ('Race Radiator', 'Triple-pass race radiator for high power.'),
 'cooling_dry_sump_oil_system': ('Dry-Sump Oil System', 'Race oiling that keeps oil pressure steady at high rpm.'),
 # drivetrain
 'drivetrain_stage_2_ceramic_clutch': ('Stage 2 Clutch', 'Stronger street clutch with better launches.'),
 'drivetrain_pro_drag_multi_disc': ('Race Multi-Disc Clutch', 'Multi-disc drag clutch for huge torque.'),
 'drivetrain_high_stall_converter_auto': ('High-Stall Converter', 'Lets an automatic launch higher in the rpm.'),
 'drivetrain_lightweight_flywheel': ('Lightweight Flywheel', 'Lighter flywheel so the engine revs quicker.'),
 'drivetrain_close_ratio_gear_set': ('Close-Ratio Gearbox', 'Tighter gear spacing keeps the engine in its powerband.'),
 'drivetrain_drag_gear_set_wide_first': ('Drag Gear Set', 'Drag gears with a tall first gear for big-power launches.'),
 'drivetrain_pro_auto_transbrake': ('Transbrake Automatic', 'Built automatic with a transbrake for drag launches.'),
 'drivetrain_dual_clutch_upgrade': ('Dual-Clutch Upgrade', 'Stronger clutch packs for dual-clutch gearboxes.'),
 'drivetrain_final_drive_4_10': ('Short Final Drive', '4.10 final drive for quicker acceleration.'),
 'drivetrain_final_drive_4_88': ('Drag Final Drive', '4.88 final drive for hard launches; lower top speed.'),
 'drivetrain_clutch_type_lsd': ('Limited-Slip Differential', 'Sends power to both wheels for better launches.'),
 'drivetrain_electronic_awd_torque_splitter_upgrade': ('AWD Torque Splitter', 'Smarter torque split for all-wheel-drive cars.'),
 'drivetrain_billet_9in_drag_rear_end': ('Billet 9-Inch Rear End', 'Bulletproof drag rear end for huge torque.'),
 'drivetrain_chromoly_axle_set': ('Chromoly Axles', 'Stronger axles for more torque.'),
 'drivetrain_billet_axle_set': ('Billet Axles', 'Billet axles for big-power launches.'),
 # chassis
 'suspension_coilover_street_kit': ('Coilovers', 'Adjustable street coilovers.'),
 'suspension_drag_coilover_kit_soft_rear': ('Drag Coilovers', 'Soft-rear drag setup that plants the rear tires.'),
 'suspension_wheelie_bars': ('Wheelie Bars', 'Keeps the front end down on hard launches.'),
 'weight_reduction_carbon_fiber_hood': ('Carbon-Fiber Hood', 'Lighter carbon hood.'),
 'weight_reduction_strip_interior_race_gutted': ('Stripped Interior', 'Removes seats, carpet and trim.'),
 'weight_reduction_full_roll_cage': ('Full Roll Cage', 'Safety cage that also stiffens the chassis.'),
 # wheels & tires
 'wheels_forged_lightweight_set': ('Forged Wheels', 'Light forged wheels, quicker to spin up.'),
 'wheels_drag_skinny_fronts_front': ('Skinny Front Wheels', 'Narrow, light drag front wheels.'),
 'wheels_beadlock_pro_set': ('Beadlock Wheels', 'Clamp the tire bead so low-pressure drag tires stay put.'),
 'tires_max_performance_summer_275': ('Performance Tires', 'Sticky summer tires for the street.'),
 'tires_drag_radial_275': ('Drag Radials', 'Street-legal drag tires with big launch grip.'),
 'tires_street_slick_dot_275': ('Street Slicks', 'DOT slicks: near-slick grip, still street legal.'),
 'tires_full_drag_slick_rear_315': ('Drag Slicks', 'Full drag slicks for the strip.'),
 'tires_pro_mod_slick_345': ('Pro Mod Slicks', 'The widest, stickiest slicks in the shop.'),
}

import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from catalog_text import stat_line, fit_line

parts = []
for p in P['parts']:
    if p['id'] not in KEEP: continue
    name, flavor = KEEP[p['id']]
    q = dict(p); q['name'] = name; q.pop('brand', None)
    q['old_name'] = p['name']
    st, ft = stat_line(q), fit_line(q)
    q['description'] = ' '.join(x for x in [flavor, (st + '.') if st else '', (ft + '.') if ft else ''] if x)
    parts.append(q)

missing = set(KEEP) - {p['id'] for p in parts}
assert not missing, missing
P['parts'] = parts
P['part_count'] = len(parts)
P['_note'] = (P.get('_note', '') + ' | Slimmed to %d plain-named parts with descriptions (tools/slim_catalog.py); full 470-part list in backups/parts_database_full_470.json.' % len(parts)).strip(' |')
cnt = {}
for p in parts: cnt[p['subcategory']] = cnt.get(p['subcategory'], 0) + 1
for g in P['catalog_tree']:
    for s in g['sections']:
        for t in s['types']: t['count'] = cnt.get(t['id'], 0)
        for t in s['types']:
            if t['id'] == 'multi_turbo': t['label'] = 'Twin & sequential turbos'
        s['types'] = [t for t in s['types'] if t['count']]
    g['sections'] = [s for s in g['sections'] if s['types']]
json.dump(P, open(SRC, 'w'), indent=1, ensure_ascii=False)
print(len(parts), 'parts kept from', len(json.load(open('backups/parts_database_full_470.json'))['parts']))
