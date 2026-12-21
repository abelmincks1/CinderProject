from pathlib import Path
root=Path(__file__).resolve().parent.parent
s=(root/'lab/index.in').read_text()
for key,name in [('DATA','game/web/sim_lab/data.json'),('FIT','game/web/sim_lab/engine.js'),('ENGINE','engine/cinder-engine.js')]:
    s=s.replace('__'+key+'__',(root/name).read_text().replace('</script','<\\/script'))
(root/'Cinder-Induction-Lab-v0.4.1.html').write_text(s)
