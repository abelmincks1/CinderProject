from pathlib import Path
from html import escape as E
from base64 import b64encode
import json
R=Path(__file__).resolve().parents[1]
changes=json.loads((R/'research/premium_names.json').read_text())
items=json.loads((R/'web/game/data.js').read_text().splitlines()[0].split('=',1)[1].rstrip(';'))['parts']
db={p['id']:p for p in items}
def name(p):return ' '.join(filter(None,[p['brand'],p['name']]))
def cat(p):
 return {'supercharger_kit':'Blowers','single_turbo':'Turbos','ecu':'ECUs','injectors':'Fuel','wastegate':'Boost control','boost_controller':'Boost control','blow_off_valve':'Boost control'}.get(p['subcategory'],'Other')
def img(p):
 return 'data:image/png;base64,'+b64encode((R/'web/game/art/128'/(p['icon']+'.png')).read_bytes()).decode()
def detail(p):
 s=p['stats']
 if p.get('inducer_mm'):return f"{p['inducer_mm']} mm · {s['boost_psi_max']} psi max · {p['spool_rpm_ref_2L']:,} rpm reference spool (2.0L)"
 if p.get('charger_type'):return f"{s['boost_psi_ref']} psi base · {s['parasitic_loss_pct']}% drive load · {p['weight_lb']} lb"
 if p.get('unlocks'):return f"{len(p['unlocks'])} tuning features · {s['max_rpm_unlock']:,} rpm limit"
 return p['type_label']
out=['''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cinder • Premium parts review</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;background:#101216;color:#f1f4fa;font:15px system-ui;max-width:1160px;padding:0 3vw 48px}header{padding:32px 0 4px}b,a{color:#ff9356}a{text-decoration:underline;text-underline-offset:3px}h1{font-size:clamp(27px,4vw,42px);letter-spacing:-.04em;margin:9px 0}p{max-width:80ch;line-height:1.5;color:#b8c1ce;margin:.45em 0}nav{display:flex;gap:8px;align-items:center;position:sticky;top:0;background:#101216;z-index:1;padding:12px 0;flex-wrap:wrap}select,input{font:inherit;background:#222933;color:white;padding:10px;border:1px solid #424a56;border-radius:5px;min-width:0}input{flex:1;min-width:165px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,410px),1fr));gap:12px}article{padding:17px;background:#1b2029;border-radius:9px;border:1px solid #333a44}img{width:82px;height:82px;image-rendering:pixelated;float:right;margin:0 0 8px 10px}h2{font-size:20px;margin:9px 0 5px}small{color:#c0c8d3;font-size:13px}strong{color:#87e2b5}details{border-top:1px solid #39414c;padding-top:10px;margin-top:13px}summary{cursor:pointer;color:#a7c7ee}code{word-break:break-all;font-size:12px}output{font-size:13px}header b{letter-spacing:.14em}article p{clear:both;font-size:14px}
</style><header><b>CINDER &nbsp; / &nbsp; 04</b><h1>Premium parts review</h1>
<p>25 renamed parts &nbsp; · &nbsp; 6 additions &nbsp; · &nbsp; 288 parts in the shop</p>
<p>Use the item numbers for feedback. Each card shows the in-game name, price and description. Expand a card for the original listing and the manufacturer reference. All ratings, prices and fitment are game values.</p></header>
<nav><input id="search" type="search" placeholder="Find a name, brand or size" aria-label="Search parts"><select id="group" aria-label="Category"><option value="">All categories</option><option>Blowers</option><option>Turbos</option><option>Boost control</option><option>ECUs</option><option>Fuel</option><option>Other</option></select><select id="kind" aria-label="Change"><option value="">All changes</option><option>New</option><option>Renamed</option></select><output id="count"></output></nav><main>''']
for n,row in enumerate(changes,1):
 p=db[row['id']]; assert p['name']==row['name'] and p['brand']==row['brand'] and row.get('source')
 new=not row['before'];kind='New' if new else 'Renamed'
 prev='New item. Reuses existing art. Price and calibration are provisional.' if new else 'Previously '+row['before_brand']+' · '+row['before']
 label='<strong>NEW</strong>' if new else 'RENAMED'
 out.append(f'''<article data-cat="{cat(p)}" data-kind="{kind}"><img src="{img(p)}" alt=""><small><b>#{n:02}</b> &nbsp; {label} · T{p['tier']} &nbsp; <strong>${p['price']:,}</strong></small>
<h2>{E(name(p))}</h2><small>{E(detail(p))}</small>
<p>{E(p['description'])}</p><details><summary>{E(row['reference'])} ↗</summary>
<p>{E(prev)}</p><p><a href="{E(row['source'])}" target="_blank" rel="noopener noreferrer">Manufacturer reference</a></p><code>{p['id']}</code></details></article>''')
out.append('''</main><script>
const el=id=>document.getElementById(id)
function filter(){
 const words=el('search').value.toLowerCase().trim().split(/\\s+/)
 let count=0
 for(const c of document.querySelectorAll('article')){
 const ok=words.every(w=>c.textContent.toLowerCase().includes(w))&&['group','kind'].every(k=>!el(k).value||el(k).value===c.dataset[k==='group'?'cat':'kind'])
 c.hidden=!ok
 if(ok)count++
 }
 el('count').textContent=count+' / 31'
}
document.addEventListener('input',filter);filter()
</script></html>''')
(R/'PREMIUM.html').write_text(''.join(out),encoding='utf8')
