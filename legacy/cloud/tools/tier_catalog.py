"""Give every engine component a 5-tier upgrade ladder and give every part a pixel-art brief.

Input: the slim catalog (run tools/slim_catalog.py first) plus the full 470-part backup as a source of stats.
- Engine components get tiers 1-5 (rarity common..legendary). Most tiers of a part reuse ONE sprite and only
  recolor its accent region with the tier color, so 5 tiers cost 1 drawing.
- Turbos and superchargers get a new sprite per SIZE; the in-between "billet" step reuses the size's sprite
  with a machined billet wheel and a tier-colored accent.
- Every part gets: tier, rarity, description (store text), art (pixel-art brief), art_sprite (which drawing it
  uses), art_accent (tier color name) and art_new (True if it needs its own drawing).
Run from the project root:  python3 tools/tier_catalog.py   (it runs slim_catalog.py first)
"""
import json, copy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from catalog_text import stat_line, fit_line

SRC = 'data/parts_database.json'
import runpy; runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'slim_catalog.py'))  # start from the 115-part catalog every run
P = json.load(open(SRC))
FULL = {p['id']: p for p in json.load(open('backups/parts_database_full_470.json'))['parts']}
CUR = {p['id']: p for p in P['parts']}

TIER_COLOR = {1: ('Gunmetal', '#8C96A0'), 2: ('Green', '#4CB85A'), 3: ('Blue', '#3C82DC'), 4: ('Purple', '#9A5BD8'), 5: ('Gold', '#E8A93A')}
RARITY = {1: 'common', 2: 'uncommon', 3: 'rare', 4: 'epic', 5: 'legendary'}

ART_STYLE = {
 'canvas': '64x64 px shop icon on a transparent background; part centered with 4 px padding. A 128x128 version of the same design is used on the parts-store shelves.',
 'view': 'Three-quarter view from the front-left, slightly above. Same angle on every part so the shelves line up.',
 'outline': '1 px dark outline (#1A1D22) around the silhouette; no outline on inner details, use shading instead.',
 'light': 'Single light from the top-left. 3 shades per material (shadow, base, highlight) plus a 1 px specular glint on metal.',
 'palette': 'At most 16 colors per sprite. No brand names, logos or readable text on any part.',
 'materials': {
  'cast': 'matte mid-gray with a sparse 1 px speckle dither',
  'forged': 'smoother, brighter gray with soft wide highlights',
  'billet': 'bright machined silver with fine parallel or concentric tool-mark lines every 2 px',
  'titanium': 'warm gray with a blue-to-purple heat tint near the edges',
  'iron': 'dark charcoal with a faint rust-brown cast',
  'carbon': 'dark gray 2x2 checker weave with a soft gloss streak',
  'anodized': 'saturated tier color with one bright highlight row',
  'rubber': 'near-black (#202226) with no specular',
 },
 'tiers': 'Tier accent colors, shared by every part and by the menus: ' + ', '.join(f'T{t} {c[0]} {c[1]}' for t, c in TIER_COLOR.items()) + '. Unless a brief says otherwise, tiers of a part use the same sprite and only the accent region changes color.',
}

# ---------- engine components: 5-tier ladders ----------
# (tier, id, source id, name, price, stat overrides, extra overrides, flavor, tier look)
def L(*rows): return rows
LADDERS = {
 'pistons': ('Piston', 'A single piston at 3/4 view: domed crown with two valve reliefs, two ring grooves, a wrist pin through the skirt. Accent region: the two circlips on the wrist pin and a thin band on the top ring groove.', L(
   (1, 'internals_hypereutectic_pistons', 'internals_hypereutectic_pistons', 'Hypereutectic Pistons', 710, {'durability_hp_limit': 450}, {'compat.aspiration': 'any'}, 'Stronger-than-stock cast pistons for mild builds.', 'cast material'),
   (2, 'internals_forged_pistons', 'internals_stock_cast_pistons', 'Forged Pistons', 1250, {'durability_hp_limit': 700}, {}, 'Forged pistons, the first real bottom-end step.', 'forged material'),
   (3, 'internals_coated_race_pistons', 'internals_coated_race_pistons', 'Forged Race Pistons', 1650, {'durability_hp_limit': 1000}, {}, 'Coated forged race pistons for high power.', 'forged material, dark gray coated skirt'),
   (4, 'internals_billet_pistons', 'internals_stock_cast_pistons', 'Billet Pistons', 2050, {'durability_hp_limit': 1600}, {}, 'Billet pistons for big boost and nitrous.', 'billet material'),
   (5, 'internals_billet_drag_pistons', 'internals_billet_drag_pistons', 'Billet Pro Mod Pistons', 2450, {'durability_hp_limit': 2600, 'compression_delta': 0}, {'compat.aspiration': 'any'}, 'The strongest pistons in the shop, for all-out builds.', 'billet material, gold coated crown'),
   (0, 'internals_forged_domed_na_pistons', None, 'Forged NA Pistons', 1570, {}, {}, 'High-compression forged pistons for NA engines.', 'forged material, tall domed crown'),
   (0, 'internals_forged_dished_boost_pistons', None, 'Forged Boost Pistons', 2000, {}, {}, 'Low-compression forged pistons built for boost.', 'forged material, dished (sunken) crown'))),
 'connecting_rods': ('Connecting rod', 'One connecting rod standing upright: small end on top, big end with its split cap and two rod bolts at the bottom. Accent region: the two rod-bolt heads.', L(
   (1, 'internals_heavy_duty_i_beam_rods', None, 'Heavy-Duty Rods', 1260, {}, {}, 'Beefed-up I-beam rods for mild builds.', 'cast material, I-beam'),
   (2, 'internals_forged_h_beam_rods', None, 'Forged Rods', 1740, {}, {}, 'Forged H-beam rods.', 'forged material, H-beam'),
   (3, 'internals_billet_h_beam_rods', None, 'Billet Rods', 2220, {}, {}, 'Billet rods for high-power builds.', 'billet material, H-beam'),
   (4, 'internals_titanium_race_rods', None, 'Titanium Race Rods', 2700, {}, {}, 'Light titanium rods that let the engine rev higher.', 'titanium material, H-beam'),
   (5, 'internals_billet_pro_mod_rods', None, 'Billet Pro Mod Rods', 3200, {}, {}, 'Huge billet rods for the most extreme builds.', 'billet material, thicker beam'))),
 'crankshaft': ('Crankshaft', 'A crankshaft lying diagonally across the canvas: snout and keyway at the left, flange at the right, counterweights and rod journals between. Accent region: a thin painted stripe on the edge of each counterweight.', L(
   (1, 'internals_nitrided_cast_crank', None, 'Nitrided Crankshaft', 1390, {}, {}, 'Surface-hardened cast crank, a cheap first step.', 'cast material'),
   (2, 'internals_forged_steel_crank', None, 'Forged Crankshaft', 1910, {}, {}, 'Forged steel crank for strong street builds.', 'forged material'),
   (3, 'internals_billet_steel_crank', None, 'Billet Crankshaft', 2430, {}, {}, 'Billet crank for very high power.', 'billet material'),
   (4, 'internals_lightweight_billet_crank', 'internals_billet_steel_crank', 'Lightweight Billet Crankshaft', 2750, {'durability_hp_limit': 2000, 'redline_delta_rpm': 300}, {}, 'Knife-edged billet crank: stronger and quicker to rev.', 'billet material, counterweights cut to sharp knife edges'),
   (5, 'internals_billet_light_counter_crank', None, 'Pro Mod Billet Crankshaft', 3200, {}, {}, 'The strongest crank in the shop.', 'billet material, knife edges, gold journals'),
   (0, 'internals_stroker_6mm_forged_crank', None, 'Stroker Crankshaft', 2430, {}, {}, 'Longer stroke for more displacement and torque; lowers redline a little.', 'forged material, rod journals drawn farther from the center line than the normal crank'),
   (0, 'internals_stroker_10mm_billet_crank', None, 'Big Stroker Crankshaft', 2950, {}, {}, 'Even longer stroke for big torque; lowers redline more.', 'billet material, rod journals farthest from the center line'))),
 'block_upgrade': ('Engine block', 'A bare engine block at 3/4 view showing the deck with cylinder bores and head-bolt holes, freeze plugs on the side. Accent region: a small tag plate riveted to the side of the block.', L(
   (1, 'internals_block_guard', 'internals_closed_deck_block', 'Block Guard', 1800, {'durability_hp_limit': 650}, {}, 'Fills the water jacket at the top of the cylinders to stop them moving.', 'cast material, open deck with a thin ring insert in the water jacket'),
   (2, 'internals_closed_deck_block', None, 'Closed-Deck Block', 3800, {}, {}, 'Closed-deck block for big boost.', 'cast material, solid closed deck'),
   (3, 'internals_ductile_iron_sleeved_block', None, 'Sleeved Block', 6000, {}, {}, 'Iron-sleeved block for very big boost.', 'cast material, dark iron sleeve rings around each bore'),
   (4, 'internals_aluminum_race_block', None, 'Aluminum Race Block', 8000, {}, {}, 'Lightweight aluminum race block.', 'forged material, ribbed sides'),
   (5, 'internals_billet_race_block', None, 'Billet Race Block', 10000, {}, {}, 'Solid billet block for the most extreme builds.', 'billet material, solid machined sides with no water jacket'))),
 'bottom_end_support': ('Head studs & gaskets', 'A head gasket lying flat with a short row of head studs and nuts standing on it. Accent region: the stud nuts and the fire rings around the bores.', L(
   (1, 'internals_multi_layer_head_gasket', None, 'MLS Head Gasket', 340, {}, {}, 'Multi-layer steel head gasket.', 'gasket only, no studs'),
   (2, 'internals_head_stud_kit', None, 'Head Stud Kit', 560, {}, {}, 'Keeps the head clamped down under boost.', 'gasket plus studs'),
   (3, 'internals_copper_o_ring_head_gasket', None, 'O-Ring Head Gasket', 780, {}, {}, 'Copper gasket with o-rings around each cylinder.', 'copper-colored gasket plus studs'),
   (4, 'internals_billet_main_cap_girdle_kit', None, 'Main Girdle Kit', 1000, {}, {}, 'Ties the main caps together so the bottom end cannot flex.', 'adds a billet girdle bar behind the studs'),
   (5, 'internals_pro_mod_fire_ring_kit', 'internals_billet_main_cap_girdle_kit', 'Pro Mod Fire-Ring Kit', 1300, {'durability_hp_limit': 2800, 'reliability_pct': 30}, {}, 'Fire-ringed head, studs and girdle for all-out boost.', 'adds the girdle bar, studs drawn thicker'))),
 'overbore_kit': ('Overbore kit', 'One oversized cylinder sleeve standing next to a matching piston. Accent region: a thin band around the top lip of the sleeve.', L(
   (1, 'internals_overbore_0_5mm', None, 'Overbore +0.5mm', 1100, {}, {}, 'Bores the cylinders slightly bigger for a little more displacement.', 'cast sleeve'),
   (2, 'internals_overbore_1_0mm', None, 'Overbore +1.0mm', 1500, {}, {}, 'Bigger bores for more displacement.', 'cast sleeve'),
   (3, 'internals_overbore_1_5mm_sleeved', None, 'Overbore +1.5mm Sleeved', 1900, {}, {}, 'Sleeved overbore for more displacement.', 'iron sleeve'),
   (4, 'internals_overbore_2_0mm_sleeved', None, 'Overbore +2.0mm Sleeved', 2300, {}, {}, 'The biggest bore the block can take.', 'iron sleeve, drawn slightly wider'))),
 'camshaft': ('Camshaft', 'A pair of camshafts lying side by side diagonally, lobes visible along their length, a cam gear on one end. Accent region: the cam gear.', L(
   (1, 'internals_stage_1_cam', None, 'Stage 1 Camshafts', 640, {}, {}, 'Mild cams with a smooth idle.', 'forged material, small lobes'),
   (2, 'internals_stage_2_cam', None, 'Stage 2 Camshafts', 1000, {}, {}, 'More lift and a slightly higher redline.', 'forged material, small lobes'),
   (3, 'internals_stage_3_cam', None, 'Stage 3 Camshafts', 1360, {}, {}, 'Big street cams with a choppy idle.', 'forged material, taller lobes'),
   (4, 'internals_stage_4_race_cam', None, 'Stage 4 Race Camshafts', 1720, {}, {}, 'Aggressive race cams for top-end power; rough idle.', 'billet material, taller lobes'),
   (5, 'internals_solid_roller_race_cam', None, 'Stage 5 Solid-Roller Camshafts', 2080, {}, {}, 'Solid-roller race cams for the most rpm and power.', 'billet material, tallest lobes'),
   (0, 'internals_turbo_specific_cam_low_overlap', None, 'Boost Camshafts', 1360, {}, {}, 'Low-overlap cams made for turbo and supercharged engines.', 'forged material, small lobes, small turbo-snail icon etched on the gear (no text)'))),
 'valvetrain': ('Valve springs', 'Two valve springs standing upright, one with its valve and retainer fitted on top. Accent region: the retainers on top of the springs.', L(
   (1, 'internals_stiffer_valve_springs', None, 'Stiffer Valve Springs', 410, {}, {}, 'Firmer springs for a little more rpm.', 'single springs'),
   (2, 'internals_dual_valve_springs', None, 'Dual Valve Springs', 670, {}, {}, 'Dual springs for more rpm.', 'a second inner spring visible'),
   (3, 'internals_titanium_retainers_springs', None, 'Titanium Valve Springs', 930, {}, {}, 'Titanium retainers and stronger springs for higher rpm.', 'titanium retainers'),
   (4, 'internals_race_valvetrain_kit', 'internals_titanium_retainers_springs', 'Race Valvetrain Kit', 1250, {'redline_delta_rpm': 1300, 'durability_hp_limit': 1800, 'reliability_pct': 12}, {}, 'Springs, retainers and lightweight valves for race rpm.', 'titanium retainers, valve drawn with a thinner stem'),
   (5, 'internals_pro_mod_valvetrain_kit', 'internals_titanium_retainers_springs', 'Pro Mod Valvetrain Kit', 1600, {'redline_delta_rpm': 1600, 'durability_hp_limit': 2500, 'reliability_pct': 15}, {}, 'The highest-revving valvetrain in the shop.', 'titanium retainers and titanium valve'),
   (0, 'internals_pro_race_lifters_pushrods', None, 'Race Lifters & Pushrods', 1190, {}, {}, 'Heavy-duty valvetrain for pushrod engines.', 'own sprite: two long pushrods crossed behind two roller lifters')
 )),
 'cylinder_head': ('Cylinder head', 'A cylinder head at 3/4 view from the port side: row of intake ports, cam towers on top, spark-plug holes. Accent region: the cam-cap bolts along the top.', L(
   (1, 'internals_gasket_matched_stock_head', None, 'Port-Matched Cylinder Head', 1200, {}, {}, 'Ports matched to the gasket for smoother flow.', 'cast material'),
   (2, 'internals_ported_polished_head', None, 'Ported Cylinder Head', 1900, {}, {}, 'Ported and polished for better airflow.', 'cast material, ports drawn shiny inside'),
   (3, 'internals_big_valve_ported_head', None, 'Big-Valve Cylinder Head', 2600, {}, {}, 'Bigger valves and ported runners.', 'cast material, shiny ports, larger valve faces'),
   (4, 'internals_cnc_competition_head', None, 'CNC Race Cylinder Head', 3300, {}, {}, 'CNC-machined competition head with big airflow.', 'billet-looking machined ports'),
   (5, 'internals_titanium_valve_pro_head', None, 'Titanium-Valve Pro Head', 4000, {}, {}, 'Pro head with titanium valves for the most airflow and rpm.', 'billet ports, titanium valve faces'))),
 'rotary_port_apex': ('Rotary housing', 'A rotary rotor housing standing on edge with the triangular rotor inside, one apex seal visible at a tip. Accent region: the apex seals.', L(
   (1, 'rotary_street_port_housing', None, 'Street Port Kit', 1350, {}, {}, 'Mild port job for rotary engines.', 'cast housing, small side port'),
   (2, 'rotary_bridge_port_housing', None, 'Bridge Port Kit', 1850, {}, {}, 'Bridge port for more top end.', 'cast housing, bridged port'),
   (3, 'rotary_race_bridge_port_kit', 'rotary_bridge_port_housing', 'Race Bridge Port Kit', 2350, {'gain_hp': 60, 'durability_hp_limit': 1000}, {}, 'Bridge port with race apex seals for big boost.', 'cast housing, bridged port'),
   (4, 'rotary_peripheral_port_housing', None, 'Peripheral Port Kit', 2850, {'durability_hp_limit': 1300}, {}, 'All-out peripheral port with carbon apex seals; huge top end, rough idle.', 'machined housing, round port on the outer edge'),
   (5, 'rotary_pro_mod_peripheral_kit', 'rotary_peripheral_port_housing', 'Pro Mod Peripheral Port Kit', 3600, {'gain_hp': 100, 'durability_hp_limit': 1800}, {}, 'The most aggressive rotary build in the shop.', 'machined housing, round outer port'))),
 'injectors': ('Fuel injector', 'One fuel injector standing upright: black body, electrical connector on top, nozzle at the bottom, an o-ring at each end. All tiers are the same black injector. Accent region: the two o-rings.', L(
   (1, 'fuel_550cc_injector_set', None, '550cc Injectors', 422, {}, {}, 'First injector step for light boost or big NA builds.', 'same sprite'),
   (2, 'fuel_850cc_injector_set', None, '850cc Injectors', 587, {}, {}, 'For turbo and supercharged street builds.', 'same sprite'),
   (3, 'fuel_1200cc_injector_set', None, '1200cc Injectors', 780, {}, {}, 'For high-power and E85 builds.', 'same sprite'),
   (4, 'fuel_1700cc_injector_set', None, '1700cc Injectors', 1055, {}, {}, 'Large injectors for big boost on E85.', 'same sprite'),
   (5, 'fuel_2600cc_injector_set', None, '2600cc Injectors', 1550, {}, {}, 'Massive injectors for race fuel and methanol.', 'same sprite'))),
 'fuel_pump': ('Fuel pump', 'A cylindrical in-tank fuel pump at 3/4 view with a mesh sock filter at the bottom and a braided outlet hose fitting on top. Accent region: the outlet fitting.', L(
   (1, 'fuel_single_high_flow_in_tank_pump', None, 'High-Flow Fuel Pump', 406, {}, {}, 'In-tank pump upgrade for light builds.', 'one pump'),
   (2, 'fuel_dual_in_tank_pumps', None, 'Dual Fuel Pumps', 640, {}, {}, 'Two in-tank pumps for more flow.', 'two pumps side by side'),
   (3, 'fuel_in_line_race_pump', None, 'Race Fuel Pump', 820, {}, {}, 'In-line race pump with big flow.', 'one pump lying sideways with fittings on both ends'),
   (4, 'fuel_dual_in_line_race_pumps', None, 'Dual Race Fuel Pumps', 1180, {}, {}, 'Two in-line race pumps for serious power.', 'two in-line pumps on a bracket'),
   (5, 'fuel_belt_driven_mechanical_pump', None, 'Mechanical Drag Fuel Pump', 2080, {}, {}, 'Belt-driven pump that never runs out of flow.', 'own sprite: square billet pump body with a toothed belt pulley on the front'))),
 'fuel_system': ('Fuel rail', 'A straight fuel rail with four injector cups underneath and a pressure regulator on one end. Accent region: the anodized rail body.', L(
   (1, 'fuel_adjustable_fuel_pressure_regulator', None, 'Adjustable Fuel Regulator', 380, {}, {}, 'Lets you set fuel pressure.', 'regulator only, rail drawn faded'),
   (2, 'fuel_billet_fuel_rail_kit', None, 'Billet Fuel Rails', 660, {}, {}, 'Billet rails with steadier fuel pressure.', 'same sprite'),
   (3, 'fuel_dual_feed_fuel_rail_kit', None, 'Dual-Feed Fuel Rails', 940, {}, {}, 'Fuel fed from both ends for even pressure.', 'a second feed fitting on the other end'),
   (4, 'fuel_return_style_race_fuel_system', None, 'Race Fuel System', 1220, {}, {}, 'Return-style lines, rails and regulator for stable fuel pressure.', 'braided lines looping off both ends'),
   (5, 'fuel_port_direct_dual_injection_kit', None, 'Dual-Injection Fuel System', 1500, {}, {}, 'Adds port injectors on top of direct injection for the most fuel.', 'braided lines, a second row of injector cups'))),
 'ignition': ('Ignition', 'A coil pack standing upright with a spark plug lying in front of it. Accent region: the rubber boot at the bottom of the coil.', L(
   (1, 'ignition_iridium_spark_plugs', None, 'Iridium Spark Plugs', 240, {}, {}, 'Better plugs for a cleaner spark.', 'spark plugs only, two plugs crossed'),
   (2, 'ignition_performance_coil_packs', None, 'Performance Coil Packs', 420, {}, {}, 'Stronger spark for more boost and timing.', 'same sprite'),
   (3, 'ignition_coil_near_plug_kit', None, 'Race Coil Kit', 600, {}, {}, 'Coils mounted next to the plugs with short leads.', 'coil drawn shorter with a short lead to the plug'),
   (4, 'ignition_multi_spark_ignition_box', None, 'Race Ignition Box', 960, {}, {}, 'Multi-spark ignition for high boost and nitrous.', 'own sprite: small finned aluminum box with a plug wire bundle'),
   (5, 'ignition_cdi_drag_ignition', None, 'CDI Drag Ignition', 1150, {}, {}, 'Capacitive drag ignition, the hottest spark in the shop.', 'uses the T4 box sprite with heat-sink fins'))),
 'ecu': ('ECU', 'An engine computer box at 3/4 view with two wiring connectors on the front edge and a status light. Accent region: the status light and a thin stripe on the lid.', L(
   (1, 'ecu_stock_ecu_reflash', None, 'ECU Reflash', 950, {}, {}, 'Stock computer with a performance tune.', 'plain black stock box'),
   (2, 'ecu_tuned_stock_ecu', None, 'Tuned ECU', 1650, {}, {}, 'Fully tuned stock computer with boost and launch control.', 'same stock box with a small laptop cable plugged in'),
   (3, 'ecu_plug_in_standalone_ecu', None, 'Plug-In Standalone ECU', 2350, {}, {}, 'Aftermarket computer that plugs into the stock wiring.', 'aftermarket box, brushed aluminum lid'),
   (4, 'ecu_full_standalone_ecu', None, 'Full Standalone ECU', 3050, {}, {}, 'Aftermarket computer with almost every tuning feature.', 'aftermarket box, brushed lid, cooling fins'),
   (5, 'ecu_pro_mod_multi_map_ecu', None, 'Race ECU', 3750, {}, {}, 'Top-level race computer: every feature, multiple maps.', 'aftermarket box, fins, a small screen on the lid'))),
 'radiator': ('Radiator', 'A radiator at 3/4 view: fin core in the middle, end tanks on both sides, filler cap on top. Accent region: the filler cap and the end-tank caps.', L(
   (1, 'cooling_aluminum_radiator_3_row', None, 'Aluminum Radiator', 640, {}, {}, 'Bigger aluminum radiator with more cooling than stock.', 'medium core'),
   (3, 'cooling_triple_pass_race_radiator', None, 'Race Radiator', 1140, {}, {}, 'Triple-pass race radiator for big power.', 'thick core, polished tanks'),
   (5, 'cooling_dual_radiator_kit', None, 'Dual Radiator Kit', 1390, {}, {}, 'Two radiators for the most cooling.', 'two cores stacked front to back'))),
}

# ---------- turbos and superchargers: a sprite per size, billet step in between ----------
# (tier, id, name, price, flavor, sprite, art brief, art_new)
TURBO = 'A turbocharger at 3/4 view: cast aluminum compressor cover facing the viewer with its round inlet, an iron turbine housing (snail shape) behind it, a V-band clamp between them. Plain cast inlet lip and cast compressor wheel, no accent color.'
BILLET = lambda size: f'Same sprite as the {size} Turbo, but the compressor wheel visible in the inlet is bright machined billet with thin curved blades, and the inlet lip ring is painted in the tier accent color (the {size} Turbo itself has a plain cast lip and a cast wheel).'
SIZED = {
 'single_turbo': [
  (1, 'turbo_kt_25_street', 'Small Turbo', 1054, 'Quick-spooling turbo for small engines and mild builds.', 'turbo_small', TURBO + ' Small size: fits in about 36x36 px of the canvas, short compressor cover, small inlet.', True),
  (1, 'turbo_kt_30_ball_bearing', 'Small Billet Turbo', 1970, 'The small turbo with a billet wheel and ball bearings: spools faster, makes more.', 'turbo_small', BILLET('Small'), False),
  (2, 'turbo_kt_35_sport', 'Medium Turbo', 2308, 'All-round street turbo with a good mix of spool and top end.', 'turbo_medium', TURBO + ' Medium size: about 44x44 px, taller compressor cover, larger inlet.', True),
  (2, 'turbo_kt_42_dual_ball_twin_scroll', 'Medium Billet Turbo', 2828, 'The medium turbo with a billet wheel: more top end, same spool.', 'turbo_medium', BILLET('Medium'), False),
  (3, 'turbo_kt_45_big_single', 'Large Turbo', 3088, 'Big single turbo for serious power; spools later.', 'turbo_large', TURBO + ' Large size: about 50x50 px, wide compressor cover with an anti-surge ring around the inlet.', True),
  (3, 'turbo_kt_55_pro_mod_lite', 'Large Billet Turbo', 3790, 'The large turbo with a billet wheel for even more power.', 'turbo_large', BILLET('Large'), False),
  (4, 'turbo_kt_60_pro_series', 'Race Turbo', 4310, 'Huge race turbo for fully built engines.', 'turbo_race', TURBO + ' Race size: about 56x56 px, very large inlet with a wire mesh guard, polished compressor cover, braided oil line on the center section.', True),
  (4, 'turbo_kt_70_drag_single', 'Race Billet Turbo', 5090, 'The race turbo with a billet wheel, built for drag racing.', 'turbo_race', BILLET('Race'), False),
  (5, 'turbo_kt_82_mega', 'Pro Mod Turbo', 6780, 'Massive Pro Mod turbo for all-out builds.', 'turbo_promod', TURBO + ' Pro Mod size: fills about 60x60 px, oversized inlet with a mesh guard, stainless turbine housing with heat tint, twin braided oil lines.', True),
  (5, 'turbo_kt_94_colossus', 'Pro Mod Billet Turbo', 9640, 'The biggest turbo in the shop, with a billet wheel.', 'turbo_promod', BILLET('Pro Mod'), False),
  (0, 'turbo_kt_30v_variable_vane', 'Variable-Vane Turbo', 3340, 'Moving vanes give fast spool and a wide powerband.', 'turbo_vgt', TURBO + ' Medium size, plus a small vane actuator can and rod on the turbine housing.', True)],
 'multi_turbo': [
  (3, 'turbo_twin_parallel_kit_kt_35_x2', 'Twin Turbo Kit', 4492, 'Two matched turbos, one per side or per bank.', 'turbo_twin', 'Two medium turbos side by side, slightly overlapping, joined by a short crossover pipe.', True),
  (4, 'turbo_sequential_twin_kt_30_kt_55', 'Sequential Twin Turbo', 5580, 'A small turbo for early boost, then a big one for top end.', 'turbo_sequential', 'A small turbo in front of a large turbo, joined by a pipe, the small one slightly lower.', True),
  (5, 'turbo_twin_parallel_kit_kt_50_x2', 'Big Twin Turbo Kit', 6600, 'Two large turbos for huge power.', 'turbo_twin', 'Same sprite as the Twin Turbo Kit with large billet wheels visible and tier-colored inlet rings.', False)],
 'supercharger_kit': [
  (1, 'supercharger_rb_1_0_mini_roots', '1.0L Roots Supercharger', 2006, '1.0-liter Roots blower: instant boost for small engines.', 'sc_roots_compact', 'A Roots supercharger at 3/4 view: finned cast aluminum case with the two-lobe rotor bulge on top, a ribbed belt pulley on the front, throttle inlet on the back. Compact size: case about 34 px long. Plain cast finish, no accent.', True),
  (2, 'supercharger_rb_1_7_street_roots', '1.7L Roots Supercharger', 2502, '1.7-liter Roots blower with big low-end torque.', 'sc_roots_compact', 'Same sprite as the 1.0L Roots with the pulley and the rotor bulge painted in the tier accent color.', False),
  (3, 'supercharger_rb_2_3_roots', '2.3L Roots Supercharger', 3060, '2.3-liter Roots blower for V6 and V8 builds.', 'sc_roots_large', 'A Roots supercharger at 3/4 view: finned cast aluminum case with the two-lobe rotor bulge on top, a ribbed belt pulley on the front, throttle inlet on the back. Large size: case about 48 px long with taller fins. Plain cast finish, no accent.', True),
  (4, 'supercharger_rb_2_9_big_roots', '2.9L Roots Supercharger', 3618, '2.9-liter Roots blower, the biggest Roots in the shop.', 'sc_roots_large', 'Same sprite as the 2.3L Roots with the pulley and the rotor bulge painted in the tier accent color.', False),
  (2, 'supercharger_ts_1_6_screw', '1.6L Twin-Screw Supercharger', 2502, '1.6-liter twin-screw: efficient boost for small engines.', 'sc_twinscrew_compact', 'A twin-screw supercharger at 3/4 view: smooth rounded case with two long bulges showing the screw rotors, ribbed pulley on the front, intercooler bricks along the bottom edge. Compact size: case about 36 px long. Plain cast finish, no accent.', True),
  (3, 'supercharger_ts_2_3_screw', '2.3L Twin-Screw Supercharger', 3184, '2.3-liter twin-screw, strong everywhere.', 'sc_twinscrew_compact', 'Same sprite as the 1.6L twin-screw with the pulley and the rotor bulges painted in the tier accent color.', False),
  (4, 'supercharger_ts_3_0_screw', '3.0L Twin-Screw Supercharger', 3990, '3.0-liter twin-screw for big V8 power.', 'sc_twinscrew_large', 'A twin-screw supercharger at 3/4 view: smooth rounded case with two long bulges showing the screw rotors, ribbed pulley on the front, intercooler bricks along the bottom edge. Large size: case about 50 px long and taller. Plain cast finish, no accent.', True),
  (5, 'supercharger_ts_4_0_pro_screw', '4.0L Twin-Screw Supercharger', 5075, '4.0-liter race twin-screw, the biggest in the shop.', 'sc_twinscrew_large', 'Same sprite as the 3.0L twin-screw in machined billet with the pulley painted in the tier accent color.', False),
  (2, 'supercharger_cf_1_compact_head_unit', 'Small Centrifugal Supercharger', 2502, 'Compact centrifugal blower that builds boost with rpm, like a turbo with no lag.', 'sc_centrifugal_small', 'A centrifugal supercharger at 3/4 view: snail-shaped compressor housing like a turbo, a round gearcase behind it, a ribbed belt pulley on the side. Small size: housing about 32 px across. Plain cast finish, no accent.', True),
  (3, 'supercharger_cf_2_street_head_unit', 'Medium Centrifugal Supercharger', 3215, 'Mid-size centrifugal blower for street builds.', 'sc_centrifugal_small', 'Same sprite as the small centrifugal with a machined compressor wheel in the inlet and the pulley painted in the tier accent color.', False),
  (4, 'supercharger_cf_3_pro_head_unit', 'Large Centrifugal Supercharger', 4145, 'Big centrifugal blower for serious power.', 'sc_centrifugal_large', 'A centrifugal supercharger at 3/4 view: snail-shaped compressor housing like a turbo, a round gearcase behind it, a ribbed belt pulley on the side. Large size: housing about 46 px across with a bigger inlet. Plain cast finish, no accent.', True),
  (5, 'supercharger_cf_4_drag_head_unit', 'Race Centrifugal Supercharger', 5385, 'Race centrifugal blower with a billet wheel.', 'sc_centrifugal_large', 'Same sprite as the large centrifugal with a billet compressor wheel in the inlet and the pulley painted in the tier accent color.', False),
  (3, 'supercharger_6_71_style_drag_blower', '6-71 Drag Blower', 3990, 'Classic top-mount drag blower for big V8s. The first number is its size.', 'sc_drag_671', 'A top-mount drag blower at 3/4 view: tall polished case with ribbed sides, a wide toothed belt and two pulleys on the front, sitting on a short intake manifold. 6-71 size: case about 36 px long. Polished finish, no accent.', True),
  (4, 'supercharger_8_71_style_drag_blower', '8-71 Drag Blower', 4920, 'Longer top-mount drag blower for big V8s.', 'sc_drag_871', 'A top-mount drag blower at 3/4 view: tall polished case with ribbed sides, a wide toothed belt and two pulleys on the front, sitting on a short intake manifold. 8-71 size: case about 44 px long.', True),
  (4, 'supercharger_10_71_style_drag_blower', '10-71 Drag Blower', 6160, 'Bigger drag blower for built big V8s.', 'sc_drag_871', 'Same sprite as the 8-71 drawn 4 px longer, with the pulleys painted in the tier accent color.', False),
  (5, 'supercharger_14_71_style_drag_blower', '14-71 Drag Blower', 8020, 'Huge top-mount blower for all-out big-V8 drag builds.', 'sc_drag_1471', 'A top-mount drag blower at 3/4 view: tall polished case with ribbed sides, a wide toothed belt and two pulleys on the front, sitting on a short intake manifold. 14-71 size: case very long and tall, filling the canvas width.', True),
  (5, 'supercharger_billet_14_71_pro_mod_blower', 'Billet 14-71 Pro Mod Blower', 10500, 'The biggest blower in the shop, machined from billet.', 'sc_drag_1471', 'Same sprite as the 14-71 in machined billet with the pulleys and belt guard painted in the tier accent color.', False)],
}

# ---------- art briefs for the remaining (single-step) parts ----------
ART_ITEM = {
 'turbo_tubular_equal_length_manifold': 'Turbo manifold: four curved steel runners merging into a square turbo flange, heat-tinted near the collector.',
 'turbo_forward_mount_race_manifold': 'Race turbo manifold: thick stainless runners sweeping forward to a big V-band flange, strong blue-purple heat tint.',
 'turbo_wg_50_external_wastegate': 'External wastegate: short cylinder with a domed top cap and an outlet pipe at the bottom; the cap is anodized blue.',
 'turbo_atmospheric_race_blow_off': 'Blow-off valve: small cylinder with a trumpet-shaped open outlet on top and a hose stub at the base; the top cap is anodized.',
 'turbo_electronic_boost_controller': 'Boost controller: small rectangular box with a round knob and a two-digit LED display showing only lit segments (no numbers), plus a vacuum line.',
 'supercharger_crank_pulley_8_0in': 'Crank pulley: large ribbed belt pulley seen at an angle, center bolt, polished face.',
 'supercharger_blower_pulley_3_0in': 'Blower pulley: small ribbed belt pulley seen at an angle, a bright machined face.',
 'supercharger_impeller_80mm_race': 'Impeller: a billet compressor wheel seen at 3/4 with many curved blades, bright machined silver.',
 'supercharger_step_up_gear_set_4_0_1': 'Step-up gear set: a large gear meshing with a small gear, both polished steel.',
 'supercharger_scoop_hat_drag_kit': 'Blower scoop: a tall open-mouthed drag scoop with butterfly flaps visible inside, polished aluminum.',
 'intercooler_front_mount_3in_core': 'Front-mount intercooler: wide flat bar-and-plate core with end tanks and two round pipe outlets.',
 'intercooler_top_mount_intercooler': 'Top-mount intercooler: a short wide core with a hood-scoop-shaped duct sitting on top.',
 'intercooler_air_to_water_compact_core': 'Air-to-water intercooler: a compact box core with two small water hose fittings and two large air pipes.',
 'intercooler_air_to_water_ice_box_race_kit': 'Ice-box intercooler: a square aluminum tank with a lid, ice cubes visible through the open top, two big air pipes.',
 'nitrous_dry_75_shot': 'Nitrous bottle: one blue bottle standing upright with a valve on top and a short braided line.',
 'nitrous_wet_plate_150_shot': 'Wet nitrous kit: the blue bottle plus a thin flat plate with two solenoids.',
 'nitrous_two_stage_direct_port_600_shot': 'Race nitrous: two blue bottles on a bracket with a polished distribution block and several thin braided lines.',
 'intake_oiled_cotton_gauze_filter': 'Air filter: a cone filter with pleats and a rubber base clamp; pleats drawn in red.',
 'intake_cold_air_intake': 'Cold air intake: a long curved aluminum tube ending in a cone filter.',
 'intake_carbon_ram_air_box': 'Ram-air intake: a sealed carbon-fiber airbox with a forward-facing duct.',
 'intake_90mm_throttle_body': 'Throttle body: a round aluminum body with the butterfly plate visible inside and a small linkage on the side.',
 'intake_single_plane_race_manifold': 'Race intake manifold: a low V8 manifold with a single open plenum and eight runners, cast aluminum.',
 'intake_individual_throttle_bodies_kit': 'Individual throttle bodies: a row of four short polished velocity stacks on throttle barrels joined by one linkage bar.',
 'intake_billet_boost_plenum': 'Boost plenum: a boxy billet intake plenum with short runners and a large throttle flange.',
 'intake_sheet_metal_drag_plenum': 'Drag plenum: a tall fabricated sheet-metal plenum with weld seams and a huge throttle flange.',
 'fuel_e85_flex_fuel_kit': 'E85 kit: a small fuel sensor with two hose ends and a green fuel jug beside it.',
 'fuel_race_gas_cell_kit': 'Race gas kit: a red race fuel can and a small square fuel cell.',
 'fuel_methanol_fuel_conversion': 'Methanol conversion: a white jug with a blue cap beside a large-bore braided fuel line.',
 'methanol_stage_2_water_methanol_kit': 'Water-methanol kit: a small clear tank of blue liquid, a pump and a single spray nozzle.',
 'ecu_wideband_o2_sensor': 'Wideband sensor: a round gauge face with a needle only (no numbers) and an O2 sensor on a wire.',
 'exhaust_long_tube_header_1_7_8in': 'Long-tube headers: four long steel tubes curving into one collector, heat tint near the flange.',
 'exhaust_stepped_competition_header': 'Race headers: four stepped stainless tubes, larger near the collector, strong heat tint.',
 'exhaust_3in_downpipe_catless': 'Downpipe: a short curved 3-inch pipe with a turbo flange at one end.',
 'exhaust_3in_cat_back': 'Cat-back exhaust: a pipe running into a round muffler with a polished tip.',
 'exhaust_titanium_race_exhaust': 'Titanium race exhaust: a straight pipe into a short muffler, burnt blue-purple titanium tip.',
 'exhaust_burnout_cutouts': 'Exhaust cutouts: a Y-pipe with a round cutout valve and a small cap hanging open.',
 'cooling_dry_sump_oil_system': 'Dry-sump system: a tall oil tank with braided lines and a multi-stage belt pump beside it.',
 'drivetrain_stage_2_ceramic_clutch': 'Clutch: a pressure plate with a clutch disc in front showing ceramic pucks.',
 'drivetrain_pro_drag_multi_disc': 'Multi-disc clutch: a thick stack of three thin discs in a billet cover.',
 'drivetrain_high_stall_converter_auto': 'Torque converter: a round donut-shaped converter with mounting studs on the face.',
 'drivetrain_lightweight_flywheel': 'Flywheel: a flat ring with gear teeth around the edge and lightening holes, machined silver.',
 'drivetrain_close_ratio_gear_set': 'Gearbox: a manual transmission case with a shifter on top.',
 'drivetrain_drag_gear_set_wide_first': 'Drag gear set: three straight-cut gears on a shaft, polished.',
 'drivetrain_pro_auto_transbrake': 'Transbrake automatic: an automatic transmission case with a deep pan and a small solenoid wire.',
 'drivetrain_dual_clutch_upgrade': 'Dual-clutch upgrade: two concentric clutch packs on one hub.',
 'drivetrain_final_drive_4_10': 'Final drive: a ring and pinion gear set, ring gear seen at an angle.',
 'drivetrain_final_drive_4_88': 'Drag final drive: the same ring and pinion drawn with a larger ring gear and darker steel.',
 'drivetrain_clutch_type_lsd': 'Limited-slip differential: a round differential case with bolts around the flange.',
 'drivetrain_electronic_awd_torque_splitter_upgrade': 'AWD torque splitter: a compact transfer case with an electrical connector.',
 'drivetrain_billet_9in_drag_rear_end': 'Billet 9-inch rear end: a drag axle housing with a big round center section and axle tubes to each side.',
 'drivetrain_chromoly_axle_set': 'Axles: two axle shafts crossed, splined ends visible.',
 'drivetrain_billet_axle_set': 'Billet axles: the same two axle shafts in bright machined billet.',
 'suspension_coilover_street_kit': 'Coilover: one shock with a coil spring around it and an adjuster knob on top; spring painted red.',
 'suspension_drag_coilover_kit_soft_rear': 'Drag coilover: a longer shock with a soft, long spring and a double adjuster knob.',
 'suspension_wheelie_bars': 'Wheelie bars: two long tubes meeting at a small wheel at the back.',
 'weight_reduction_carbon_fiber_hood': 'Carbon hood: a car hood seen from above at an angle, carbon weave with a gloss streak.',
 'weight_reduction_strip_interior_race_gutted': 'Stripped interior: a single light race bucket seat on a bare metal floor panel.',
 'weight_reduction_full_roll_cage': 'Roll cage: a full tube cage frame seen from the side, painted gray tubes.',
 'wheels_forged_lightweight_set': 'Forged wheel: one five-spoke wheel at 3/4 view, machined silver face.',
 'wheels_drag_skinny_fronts_front': 'Skinny front wheel: a very narrow wheel with a thin tire, spindle-mount style.',
 'wheels_beadlock_pro_set': 'Beadlock wheel: a wide wheel with a bolted ring around the outer lip.',
 'tires_max_performance_summer_275': 'Performance tire: one tire standing up at 3/4 view with a sporty tread pattern.',
 'tires_drag_radial_275': 'Drag radial: one tire with a nearly smooth center and shallow grooves near the shoulders.',
 'tires_street_slick_dot_275': 'Street slick: one tire with a smooth tread and two thin grooves.',
 'tires_full_drag_slick_rear_315': 'Drag slick: a tall, wide smooth tire with soft wrinkled sidewall lines.',
 'tires_pro_mod_slick_345': 'Pro Mod slick: the widest, tallest smooth tire, deep wrinkled sidewall lines.',
}

# drawings that are not the type's shared sprite
SPRITE = {'ignition_multi_spark_ignition_box': 'ignition_box', 'ignition_cdi_drag_ignition': 'ignition_box',
          'fuel_belt_driven_mechanical_pump': 'fuel_pump_mechanical', 'internals_pro_race_lifters_pushrods': 'valvetrain_pushrod',
          'internals_stroker_6mm_forged_crank': 'crankshaft_stroker', 'internals_stroker_10mm_billet_crank': 'crankshaft_stroker'}
VARIANT = set()

def setpath(d, dotted, v):
    k = dotted.split('.'); [d := d.setdefault(x, {}) for x in k[:-1]]; d[k[-1]] = v

out, seen_sprites = [], set()
def finish(p, tier, name, price, flavor, art, sprite, new):
    p['name'] = name; p['price'] = price; p.pop('brand', None)
    if tier:
        p['tier'] = tier; p['rarity'] = RARITY[tier]
    p['old_name'] = p.get('old_name') or FULL.get(p['id'], {}).get('name', name)
    st, ft = stat_line(p), fit_line(p)
    p['description'] = ' '.join(x for x in [flavor, st + '.' if st else '', ft + '.' if ft else ''] if x)
    t = p.get('tier', 1)
    p['art_accent'] = TIER_COLOR[t][0]; p['art_sprite'] = sprite; p['art_new'] = new
    p['art'] = art
    out.append(p)

# part types cut from the catalog (owner call): head gaskets/studs, valve springs, fuel rails, overbores.
# Pushrod lifters stay as the only valvetrain part.
DROP = {'bottom_end_support', 'overbore_kit', 'fuel_system'}
for k in DROP: LADDERS.pop(k, None)
LADDERS['valvetrain'] = (LADDERS['valvetrain'][0], LADDERS['valvetrain'][1], tuple(r for r in LADDERS['valvetrain'][2] if r[1] == 'internals_pro_race_lifters_pushrods'))
handled = set(LADDERS) | set(SIZED) | DROP
# single parts cut by the owner (2026-12-19): wideband sensor, wastegate, race impeller, dry-sump
DROP_IDS = {'ecu_wideband_o2_sensor', 'turbo_wg_50_external_wastegate', 'supercharger_impeller_80mm_race', 'cooling_dry_sump_oil_system'}
RENAME = {'intake_oiled_cotton_gauze_filter': ('Honeycomb Air Filter', 'Free-flowing green filter with a honeycomb element.')}
ART_ITEM['intake_oiled_cotton_gauze_filter'] = 'Air filter: a cone filter whose element is a green honeycomb mesh (hex cells drawn as a 2 px pattern), with a polished aluminum top cap and a rubber base clamp.'
# keep every slim part that is not in a laddered or sized type
for p in P['parts']:
    if p['subcategory'] in handled or p['id'] in DROP_IDS: continue
    q = copy.deepcopy(p)
    nm, fl = RENAME.get(q['id'], (q['name'], None))
    finish(q, None, nm, q['price'], fl or q['description'].split('. ')[0].rstrip('.') + '.', ART_ITEM.get(q['id'], q['name']), q['id'], True)
    if not fl: q['description'] = p['description']

for sub, (label, base, rows) in LADDERS.items():
    for tier, pid, src, name, price, stats, extra, flavor, look in rows:
        p = copy.deepcopy(CUR.get(pid) or FULL.get(src or pid))
        assert p, (pid, src)
        p['id'] = pid
        p['stats'].update(stats)
        for k, v in extra.items(): setpath(p, k, v)
        one_off = tier == 0
        if one_off: tier = p.get('tier', 3)
        sprite = SPRITE.get(pid, sub + ('_variant' if one_off and pid in VARIANT else ''))
        new = sprite not in seen_sprites; seen_sprites.add(sprite)
        acc = f"{TIER_COLOR[tier][0].lower()} ({TIER_COLOR[tier][1]})"
        if look.startswith('own sprite'): art = f"{label}, own sprite: {look[12:]}. Accent region painted {acc}."
        elif look.startswith('uses the T4'): art = f"{label}: {look}. Accent region painted {acc}."
        elif one_off: art = f"{base.split(' Accent region')[0]} Variant: {look}. Accent region painted {acc}."
        else: art = f"{base} T{tier} look: {look}; accent painted {acc}."
        finish(p, tier, name, price, flavor, art, sprite, new)

for sub, rows in SIZED.items():
    for tier, pid, name, price, flavor, sprite, art, new in rows:
        p = copy.deepcopy(CUR.get(pid) or FULL[pid]); one_off = tier == 0
        if one_off: tier = p.get('tier', 2)
        finish(p, tier, name, price, flavor, art + ('' if new else f' Accent: {TIER_COLOR[tier][0].lower()} ({TIER_COLOR[tier][1]}).'), sprite, new)

ids = [p['id'] for p in out]; assert len(ids) == len(set(ids)), 'duplicate ids'
P['parts'] = out; P['part_count'] = len(out); P['art_style'] = ART_STYLE
P['tier_colors'] = {str(t): {'name': c[0], 'hex': c[1], 'rarity': RARITY[t]} for t, c in TIER_COLOR.items()}
cnt = {}
for p in out: cnt[p['subcategory']] = cnt.get(p['subcategory'], 0) + 1
full_tree = json.load(open('backups/parts_database_full_470.json'))['catalog_tree']
for g in full_tree:
    for s in g['sections']:
        for t in s['types']:
            t['count'] = cnt.get(t['id'], 0)
            if t['id'] == 'multi_turbo': t['label'] = 'Twin & sequential turbos'
        s['types'] = [t for t in s['types'] if t['count']]
    g['sections'] = [s for s in g['sections'] if s['types']]
P['catalog_tree'] = full_tree
P['_note'] = P['_note'].split(' | Tiered')[0] + f' | Tiered: engine components have 5-tier ladders and every part has a pixel-art brief (tools/tier_catalog.py), {len(out)} parts.'
json.dump(P, open(SRC, 'w'), indent=1, ensure_ascii=False)
print(len(out), 'parts;', sum(p['art_new'] for p in out), 'new sprites')

runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'apply_proposal.py'))  # new part lines + fitment rules (research/)
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'expand_catalog_3.py'))  # brands, wider lines, editor edits (2026-12-19)

runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'premium_catalog.py'))
