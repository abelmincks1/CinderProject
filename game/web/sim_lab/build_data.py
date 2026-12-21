import json
P=json.load(open('../../data/parts_database.json'))
C=json.load(open('../../data/car_database.json'))['cars']
S=json.load(open('../../data/engine_swaps.json'))
keep=['aliases','id','category','subcategory','name','tier','rarity','price','weight_lb','stats','curve_bias','compat','engine_fit','ref_drive_ratio','charger_type','gear_ratios','shift_time_ms','ecu_tier','brand','note','unlocks','access_level','rating','group','section','type_label','fit','needs','sets_trans','charger_type','perks','description','stage_hp','nitrous_type','art_sprite','art_accent','art_new','slot','suspension_tune']
parts=[{k:p[k] for k in keep if k in p} for p in P['parts']]
cars=[{k:c[k] for k in ['id','make','model','generation','year_start','year_end','origin','drivetrain','engine_code','engine_layout','displacement_l','aspiration','factory_hp','factory_torque_lbft','curb_weight_lb','transmission','body','valvetrain','trans_type','shop_price','dealer_tier','rarity','sell_back_pct','factory_tier']} for c in C]
eng=[{k:e.get(k) for k in ['id','game_name','origin','layout','cylinders','displacement_l','aspiration','factory_hp','factory_torque_lbft','weight_lb','redline_rpm','block_limit_hp','bay_size','native_mount','price','swap_base_cost','swap_difficulty','ecu_tier_required','valvetrain','item_name','engine_type','fuel','description','rarity','holy_grail']} for e in S['engines']]
D=dict(cars=cars,parts=parts,engines=eng,bay=S['car_bay_map'],layout_mods=P['turbo_model']['layout_mods'],bay_order=S['swap_rules']['bay_order'],tune_feature=P['tune_setting_feature'],features=P['tuning_features'],tree=P['catalog_tree'],engine_groups=P['engine_groups'],factory_boost=json.load(open('../../data/factory_boost.json')),engine_specs=json.load(open('../../data/engine_specs.json')))
json.dump(D,open('data.json','w'),separators=(',',':'))
import os;print(os.path.getsize('data.json'))
