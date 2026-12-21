"""Run from sim with GAME_DATA=../data python3 test_premium.py"""
import json
from pathlib import Path
import sim_engine as S
rows=json.loads((Path(__file__).resolve().parents[1]/'research/premium_names.json').read_text())
for row in rows:
    id=row['id']; p=S.PARTS[id]
    assert S.PARTS_BY_NAME[row['name']]['id']==id
    if row['before']: assert S.PARTS_BY_NAME[row['before']]['id']==id
    else:
        r=S.run('chevrolet_camaro_ss_6th_gen_2016',[id])
        assert not r['incompatible'] and not r['unused'] and r['peak_boost']>0, (id,r['incompatible'])
        r=S.run('tesla_model_s_plaid_gen1_2021',[id])
        assert p['name'] in dict(r['incompatible']),id
assert 'Hi-Ram LS Intake' in dict(S.run('toyota_gr_supra_3_0_a90_2020',['High-Ram Intake'])['incompatible'])
assert '6766 Turbo' in dict(S.run('tesla_model_s_plaid_gen1_2021',['Large Turbo'])['incompatible'])
print(len(rows),'entries verified, including fit tests for all additions and two legacy names.')
