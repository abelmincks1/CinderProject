"""Store-description text for parts: key numbers and what a part fits. Shared by slim_catalog.py and tier_catalog.py."""

BOOST = {'Single turbo', 'Twin turbo', 'Sequential twin turbo', 'Supercharged', 'Turbo'}

def n(x): return f'{x:,.0f}' if isinstance(x, (int, float)) and abs(x) >= 1000 else f'{x:g}'

def stat_line(p):
    s, sub = p['stats'], p['subcategory']
    g = s.get('gain_hp')
    if sub in ('single_turbo', 'multi_turbo'): return f"Up to {n(s['boost_psi_max'])} psi, supports about {n(s['hp_ceiling'])} hp"
    if sub == 'supercharger_kit': return f"About {n(s['boost_psi_ref'])} psi, supports about {n(s['hp_ceiling'])} hp, takes {n(s['parasitic_loss_pct'])}% of power to drive"
    if sub == 'impeller_turbine': return f"{n(s['impeller_mm'])} mm, up to {n(s['boost_psi_max'])} psi, supports about {n(s['hp_ceiling'])} hp"
    if sub == 'drive_ratio_gears': return f"{n(s['gear_ratio'])}:1 ratio, holds up to {n(s['durability_hp_limit'])} hp"
    if sub in ('blower_pulley', 'crank_pulley'): return f"{n(s['pulley_diameter_in'])} in pulley"
    if sub == 'turbo_manifold': return f"Holds up to {n(s['durability_hp_limit'])} hp"
    if sub == 'boost_controller': return f"Adjust boost by up to {n(s['boost_psi_adjust_range'])} psi"
    if sub in ('blow_off_valve', 'sc_accessory'): return f"Shaves {n(abs(s.get('shift_ms', 0)))} ms off each shift"
    if sub == 'intercooler': return f"{round(s['charge_cooling_eff']*100)}% cooling efficiency, rated for {n(s['rated_hp'])} hp"
    if sub == 'nitrous_system': return f"{n(s['hp_add'])} hp shot, about {n(s['bottle_seconds'])} s per bottle"
    if sub == 'injectors':
        r = s['hp_rating']['gasoline']['NA']; return f"{n(s['flow_cc_min'])} cc/min, fuels about {n(r['4'])} hp on a 4-cylinder or {n(r['8'])} hp on a V8 (gasoline)"
    if sub == 'fuel_pump': return f"Flows {n(s['flow_lph'])} L/h, supports about {n(s['hp_rating']['gasoline']['NA'])} hp on gasoline"
    if sub == 'fuel_system': return f"+{n(s['fuel_cap_pct'])}% fuel capacity"
    if sub == 'fuel_type_kit': return f"{n(s['octane_equiv'])} octane equivalent"
    if sub == 'methanol_system': return f"Cools intake air by {n(abs(s['charge_temp_delta_f']))}°F, about +{n(g)} hp"
    if sub == 'ecu':
        return f"+{n(s['hp_pct'])}% power, rev limit up to {n(s['max_rpm_unlock'])} rpm, {len(p.get('unlocks', []))} tuning features"
    if sub == 'ecu_support': return "Adds knock margin and fueling headroom"
    if sub == 'ignition': return f"About +{n(g)} hp, more knock margin"
    if sub in ('pistons', 'connecting_rods', 'block_upgrade', 'bottom_end_support'):
        x = f"Holds up to {n(s['durability_hp_limit'])} hp"
        if s.get('compression_delta'): x += f", {'+' if s['compression_delta'] > 0 else ''}{n(s['compression_delta'])} compression"
        if s.get('redline_delta_rpm'): x += f", +{n(s['redline_delta_rpm'])} rpm redline"
        return x
    if sub == 'crankshaft':
        x = f"Holds up to {n(s['durability_hp_limit'])} hp"
        if s.get('tq_pct'): x += f", +{n(s['tq_pct'])}% torque, {n(s['redline_delta_rpm'])} rpm redline"
        return x
    if sub == 'valvetrain': return f"+{n(s['redline_delta_rpm'])} rpm redline, holds up to {n(s['durability_hp_limit'])} hp"
    if sub == 'camshaft':
        x = f"About +{n(g)} hp"; return x + (f", +{n(s['redline_delta_rpm'])} rpm redline" if s.get('redline_delta_rpm') else '')
    if sub in ('radiator', 'oil_cooler', 'fan', 'cooling_support'): return f"Cooling +{n(s['cooling'])}"
    if sub in ('clutch', 'transmission', 'differential', 'axles_driveshaft'): return f"Holds {n(s['torque_capacity_lbft'])} lb-ft" + (f", {n(p['shift_time_ms'])} ms shifts" if p.get('shift_time_ms') else '')
    if sub == 'flywheel': return f"{n(s.get('rot_mass_lb', 0))} lb less rotating weight"
    if sub == 'final_drive': return f"{n(s['final_drive'])}:1 ratio"
    if sub == 'suspension': return f"+{n(s['launch_pct'])}% launch traction"
    if sub == 'weight_reduction':
        w = p.get('weight_lb', 0); return (f"Saves {n(-w)} lb" if w < 0 else f"Adds {n(w)} lb") + (f", +{n(s['chassis_stiffness'])} chassis stiffness" if s.get('chassis_stiffness') else '')
    if sub == 'wheel': return f"{n(s.get('rot_mass_lb', 0))} lb less rotating weight" if s.get('rot_mass_lb') else 'Lighter wheels'
    if sub == 'tire': return f"Grip {s['grip_mult']:.2f}x"
    if g: return f"About +{n(g)} hp"
    return ''

def fit_line(p):
    c, out = p['compat'], []
    a = c.get('aspiration')
    nd = p.get('needs') or {}
    if a == 'NA' or a == ['NA']: out.append('NA engines only')
    elif isinstance(a, list) and set(a) <= BOOST and not nd.get('hard'): out.append('For turbo or supercharged builds')
    if nd.get('hard'):
        k = (nd.get('any_of') or [''])[0]
        out.append({'turbo': 'Needs a turbo', 'supercharger': 'Needs a supercharger', 'centrifugal': 'Needs a centrifugal supercharger'}.get(k, 'Needs a power adder'))
    lo, hi = (c.get('displacement_l') or [0, 99])
    if lo >= 1.5: out.append(f'{lo:g}L engines and up')
    if c.get('layouts') != 'any' and c.get('layouts'): out.append('Rotary engines only' if all(x.startswith('Rotary') for x in c['layouts']) else 'For ' + ' / '.join(c['layouts']))
    elif any(x.startswith('Rotary') for x in c.get('excludes_layouts', [])): pass
    f = p.get('fit') or {}
    if f.get('trans'): out.append({'auto': 'Automatics only', 'dct': 'Dual-clutch gearboxes only', 'manual': 'Manual gearboxes only'}.get(f['trans'][0], '') if len(f['trans']) == 1 else '')
    if f.get('valvetrain') == 'ohv': out.append('Pushrod engines only')
    if f.get('layouts'): out.append('For ' + ' / '.join(f['layouts']))
    return '. '.join(x for x in out if x)

