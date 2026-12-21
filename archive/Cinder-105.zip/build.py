from PIL import Image,ImageDraw
import json,math,random,os,sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
cars=json.load(open(sys.argv[1]))['cars']
colors='b32730 737e93 2667bf 576575 c6ced9 879499 eb8132 294478 e0312d 3363c3 bbaa39 f0f2f4 4377be 187252 35425c e22b19 ea3321 d9dcd7 2798d0 feb02a 96c92c efcd25 fa7318 919dac 373c48 e2bb38 343844 b72c2e d62732 36a8bd deded7 4b80ce b8bccc 954070 849192 ad2026 e4c62b c82630 e2e6e9 254c92 244abe 2a777d ece9db f3f1ec c6242a eeece6 dd2924 f2c528 295bba b9212e 9a1931 b52c29 fbd135 f1f2ef b81726 d53834 2b6098 e5e6e7 cf2528 668184 d96627 454c5a e58125 848d96 e0e3e4 a4a5ad 434655 563b67 2156c4 9ca1aa ebc52d 3450a2 214eae 2251aa 254bc2 c7cbda 315881 e3e5e2 dd3530 e2e6ec b52b2b da3225 ecf1ed de7e2a 30313a 4a515d 2865ae e8681c 3a414a 972435 f18c23 e6cb29 cf2134 2863a9 804293 323339 a51c22 3354ad 6388a9 b22332 e1aa2a 337163 e4e8ea 225cbd 963139'.split()
manifest={}
K='#080c14';W='#ebf6ff'
for i,c in enumerate(cars):
 id=c['id'];rng=random.Random(id);j=rng.randint
 layers={}
 def layer(n):
  global im,d
  im=layers[n]=Image.new('RGBA',(320,128));d=ImageDraw.Draw(im)
 def poly(f,*p):d.polygon(p,fill=f)
 def line(f,*p):d.line(p,fill=f)
 def rect(f,x,y,u,v):d.rectangle((x,y,u,v),fill=f)
 def circle(f,x,y,r):d.ellipse((x-r,y-r,x+r,y+r),fill=f)
 base=bytes.fromhex(colors[i])
 def paint(k):return tuple(int(v*k if k<=1 else v+(255-v)*(k-1)) for v in base)
 a,b,e,f,h,l=[paint(x) for x in (.32,.53,.76,1,1.32,1.68)]
 year=c['year_start'];old=year<1992;classic=year<1977;sed=c['body']=='Sedan';hat=c['body'] in ('Hatchback','Wagon') and i!=76;road=c['body']=='Roadster';mid=i in [1,15,16,19,20,21,22,46,81,90,98];rr=29<=i<=34;mus=84<=i<=103 and i not in [85,90,91,92,93,96,97,98]
 L=(30 if hat and i!=3 or road else 9 if mus or sed else 15)+j(-4,4);R=320-L
 x=L+(37 if hat else 54 if mus else 47)+j(-4,4);z=R-(39 if mid else 48)+j(-4,4)
 r=(19 if old else 22)+j(-1,1);y=118-r
 T=(22 if hat else 29 if sed or old and not rr else 48 if mid else 41 if rr or road else 35)+j(-3,3)
 B=(62 if mid or rr or road else 49 if mus and not old else 54)+j(-3,3)
 T=min(T,B-(16 if mid or rr else 20))
 A=(L+j(9,26) if hat else 111 if mid else 86 if sed or old else 99)+j(-7,7)
 C=(202 if mid or rr else 182 if sed or hat else 164 if mus or road else 173)+j(-6,6)
 P=C+(34 if old else 49)+j(-5,5);Q=L+4 if hat else A-(31 if old else 54)+j(-6,5)
 H=B+(4 if old else 7);N=H+(5 if old else 11 if not mid else 14)+j(-2,2)
 layer('shell')
 path=[(L,100),(L+2,B+5),(Q,B),(A-12,T+4),(A,T),(C-15,T),(C,T+3),(P,H),(R-24,H+3),(R-6,N),(R,N+6),(R,105),(L+21,105)]
 d.polygon(path,f,K);line(l,*path[1:10]);poly(e,(L+1,B+8),(P,H+3),(R-1,N+8),(R,102),(L,99))
 if road:poly((0,0,0,0),(L,0),(R,0),(R,B+5),(P,H-1),(Q,B-1),(L,B-1))
 poly(b,(L,81),(x,78),(z,90),(R,82),(R,104),(L+10,102))
 line(h,(L+2,B+8),(x+8,B+6),(z,H+6),(R-4,N+3))
 line(a,(L+2,B+10),(z,H+8),(R-2,N+5))
 poly(a,(L,94),(x,93),(x+34,98),(z-28,96),(z,89),(R,97),(R,105),(L+14,105))
 rect(K,L+14,103,R+1,106);rect(e,x,99,z,102);line(h,(x,99),(z,98))
 for u in (x,z):
  for rad,col in [(r+5,h),(r+4,e),(r+2,a),(r+1,K)]:
   circle(col,u,y,rad);rect(col,u-rad,y,u+rad,106)
  circle((0,0,0,0),u,y,r);rect((0,0,0,0),u-r,y,u+r,108)
 layer('glass')
 if not road:
  s=max(Q+8,A-32);v=A+6
  poly(K,(s,B-2),(v-10,T+8),(v,T+4),(C-4,T+6),(P-5,H-1))
  poly('#18283b',(s+5,B-4),(v-6,T+8),(C-6,T+8),(P-13,H-4))
  poly('#395673',(s+5,B-4),(v-5,T+8),(C-7,T+8),(C+2,T+12),(v+17,T+13))
  line('#86a3bb',(v-4,T+7),(C-6,T+7),(P-10,H-3))
  M=(149 if sed or hat else A+22)+j(-6,6)
  poly(K,(M,T+5),(M+5,T+5),(M+2,B+1),(M-3,B))
  if mid:poly(a,(Q,B),(A,T+6),(A-12,B))
 else:
  line(K,(Q,B),(P,H))
  poly('#293949',(C-5,T),(P,H),(P-13,H),(C-4,T+5))
  rect(K,A+7,T+4,A+18,B+2)
 layer('trim')
 F=P-8;D=M if not road else A+21
 for u in ([D,x+12] if sed or hat and i in [3,18,23,38,39,40,43,44,51,97] else [D]):
  line(a,(u,B+1),(u+1,81),(u+8,96),(F-6,96))
  rect(a,u+5,B+11,u+16,B+13);line(l,(u+6,B+11),(u+14,B+11))
 line(a,(F,H),(F-2,88),(F-6,96))
 rect(K,F-12,H-6,F-2,H);rect(f,F-13,H-7,F-3,H-4);rect(h,F-12,H-8,F-5,H-8)
 if mid or rr or i in [25,91,92,93,96,78]:
  u=x+r+6 if mid or rr else z-r-6
  poly(K,(u-5,74),(u+9,71),(u-1,92));line(h,(u+10,71),(u,93))
 if old:rect(K,L-1,83,L+16,88);rect(K,R-15,85,R+1,90);line(W,(R-15,85),(R,85))
 if classic:rect('#abb6c2',x+r+3,85,z-r-3,86)
 poly(K,(R-18,90),(R-1,88),(R-2,100),(R-14,100));line('#465264',(R-14,94),(R-3,94))
 rect('#687288',L,99,L+9,102)
 layer('lamps')
 n=j(10,20);m=j(8,18)
 poly(K,(R-n,N-3),(R,N+2),(R,N+10),(R-n+5,N+6))
 poly('#a4bbcb',(R-n+2,N-1),(R-1,N+3),(R-2,N+7),(R-n+6,N+5))
 line(W,(R-n+3,N),(R-2,N+4));rect('#ffad33',R-n+4,N+2,R-n+6,N+4)
 rect('#611327',L+2,B+7,L+m,B+14);rect('#fc2736',L+2,B+8,L+m-2,B+10);rect('#ffac96',L+3,B+8,L+m-4,B+8)
 layer('wing')
 if i in [8,16,26,29,30,31,32,42,43,44,45,46,55,57,58,63,64,66,67,68,72,73,74,76,81,83,88,103] or hat:
  U=T if hat else B-j(10,19);V=A if hat else max(19,L+15)
  poly(a,(V-7,U),(V,U),(V+5,T+7 if hat else B+6),(V,T+7 if hat else B+6));rect(K,V-18,U,V+8,U+3);rect(h,V-18,U,V+8,U+1)
 for u,name in [(x,'rear'),(z,'front')]:
  layer(name);q=r-(6 if old else 4)
  for rad,col in [(r,K),(r-2,'#232634'),(r-3,'#11131b'),(q,'#bac5d3'),(q-1,'#57606e'),(q-2,'#141824'),(q-4,'#373b47')]:circle(col,u,y,rad)
  rect('#c83421',u+q-7,y-4,u+q-3,y+4)
  count=[5,6,7,8,10][i%5]
  for k in range(count):
   t=k*math.tau/count
   for off,col in [(1,'#444959'),(0,'#acb6c4'),(-1,'#d7e0ee')]:line(col,(u,y+off),(round(u+(q-1)*math.cos(t)),round(y+(q-1)*math.sin(t))+off))
  circle('#616979',u,y,4);circle(K,u,y,2)
 out=Image.new('RGBA',im.size);os.makedirs('cars/layers/'+id,exist_ok=True)
 for name,img in layers.items():
  if img.getbbox():img.save('cars/layers/'+id+'/'+name+'.png');out.alpha_composite(img)
 out.save('cars/sprites/'+id+'.png')
 manifest[id]=dict(label=f"{year} {c['make']} {c['model']} {c['generation']}",layers=[n for n,vv in layers.items() if vv.getbbox()],rear=[x,y],front=[z,y],radius=r)
json.dump(manifest,open('cars/manifest.json','w'),indent=2)
