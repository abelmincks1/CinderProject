from pathlib import Path
import re, json,base64
def uri(p,mime):
 return 'data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode('ascii')
base=Path(__file__).resolve().parents[1]
ed=base/'web/editor'
icons={p.stem:uri(p,'image/png') for p in (ed/'art/64').glob('*.png')}
src=(ed/'index.html').read_text()
src=re.sub(r'url\((fonts/[^)]+)\)',lambda m:'url('+uri(ed/m.group(1),'font/woff2')+')',src)
src=src.replace('function iconOf(id)', 'const EMBEDDED='+json.dumps(icons)+'\nfunction iconOf(id)').replace("return 'art/64/'+(FALLBACK_ICON[k]||k)+'.png'","return EMBEDDED[k]||EMBEDDED[FALLBACK_ICON[k]]||'data:,'")
(base/'Cinder-Parts-Editor.html').write_text(src)
