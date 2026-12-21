from pathlib import Path as P
import base64
font=P('BarlowCondensed_700Bold.ttf').read_bytes()
head=P('index.in').read_text().replace('FONT64',base64.b64encode(font).decode())
js='\n'.join(P(f+'.js').read_text() for f in ['catalog','model','ui','guide'])
assert '</script' not in js.lower()
p=P('Cinder-Engine-Studio.html')
p.write_text(head+js+'\n</script><!--\n'+P('OFL.txt').read_text().replace('--','–')+'\n--></body></html>\n')
P('engine.cjs').write_text(P('catalog.js').read_text()+'\n'+P('model.js').read_text()+"""
module.exports={CAT,slots,keys,ids,engines,fresh,preset,build,point,sweep,finish,cool,failed,normalize,baseFit:fullFit,singleFit:fit,exclude,inv,cost,setPart,bottom,clone,kind,stressNames};
""")
