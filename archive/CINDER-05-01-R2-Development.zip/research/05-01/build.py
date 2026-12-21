from pathlib import Path
import base64,json,sys
here=Path(__file__).resolve().parent
r=lambda n:(here/n).read_text()
q=lambda data:json.dumps(data,ensure_ascii=True,separators=(',',':')).replace('</','<\\/')
s=r('shell.in')
css=''
for font,name,style,weight in [('BarlowCondensed_700Bold','Barlow','normal',700),('BarlowCondensed_700Bold_Italic','Barlow','italic',700),('Inter_400Regular','Inter','normal',400),('Inter_700Bold','Inter','normal',700)]:
 css+="@font-face{font-family:"+name+";font-style:"+style+";font-weight:"+str(weight)+";src:url(data:font/ttf;base64,"+base64.b64encode((here/(font+'.ttf')).read_bytes()).decode()+") format('truetype')}"
s=s.replace('__FONTS__',css).replace('__DATA__',q({'stocks':json.loads(r('baseline.json'))['stocks'],'cal':json.loads(r('calibrated.json')),'r1':json.loads(r('r1-traces.json')),'fixtures':json.loads(r('fixtures.json')),'modified':json.loads(r('benchmarks.json'))})).replace('__REPORT__',q(r('CINDER-05-01-R2.md')+'\n\n## Archived R1 audit · superseded proposal\n\n'+r('CINDER-05-01-Audit.md').replace('\n## ','\n### '))).replace('__OLD__',q(r('cinder-engine.reference.txt'))).replace('__SOLVER__',q(r('model.js'))).replace('__MODEL__',r('model.js')).replace('__APP__',r('app.js'))
s+='\n<!-- '+(r('barlow-condensed-OFL.txt')+'\n'+r('inter-OFL.txt')).replace('--','—')+' -->'
Path(sys.argv[1] if len(sys.argv)>1 else here/'CINDER-05-01.html').write_text(s)
