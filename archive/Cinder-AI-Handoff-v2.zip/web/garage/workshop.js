// Cinder four-bay workshop. Pass a 1751 x 898 canvas context and loaded background.
// All animation uses elapsed seconds and an exact 12-second period.
function createWorkshop(c,base){
 const W=1751,H=898,T=12,tau=2*Math.PI,{sin,cos,round,abs,floor}=Math
 const rect=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(round(x),round(y),w,h)}
 function glow(x,y,w,h,rgb,a){
  if(a<=0)return
  c.save();c.translate(x,y);c.scale(w,h)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(.5,'rgba('+rgb+','+a*.34+')');g.addColorStop(1,'rgba('+rgb+',0)')
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 const blue='12,201,255',ice='140,210,255',hot='255,107,10',gold='255,178,42',dark='#080d17',slate='#283649',silver='#91abc9',cyan='#48eaff',orange='#fc5718'
 function seg(x,y,X,Y,w,color){
  let d=Math.max(abs(x-X),abs(y-Y),1)
  for(let j=0;j<=d;j++)rect(x+(X-x)*j/d-w/2,y+(Y-y)*j/d-w/2,w,w,color)
 }
 const pulse=(a,b)=>.5-.5*cos(tau*Math.min(1,Math.max(0,(a-b)/.7)))
 const smooth=q=>q<=0?0:q>=1?1:q*q*(3-2*q)
 const bump=(t,x,w)=>Math.exp(-(((t-x)/w)**2))
 function monitor(x,y,angle,side,k){
  c.save();c.translate(x,y);c.rotate(angle);rect(-15,-11,31,22,'#031935')
  for(let i=-10;i<=10;i+=5)rect(-15,i,30,1,'#0b3a58')
  for(let x=-12;x<=14;x+=6)rect(x,-10,1,21,'#10506d')
  if(!side){
   for(let i=-15;i<=14;i++){
    let j=round((sin(i*.48+k*9)*3.2+sin(i*.88+k*17)*1.8)*(1+.35*cos(k*5)))
    rect(i,j,1,3,'#12dfff');rect(i,j,1,1,'#f2ffff')
   }
   rect(-15+floor(30*(k*5/tau%1)),-10,2,21,'#4bf6ff74')
   rect(-14,-9,5,2,cyan);rect(-7,-9,4,2,'#47c4ee')
  }else{
   for(let i=0;i<7;i++){
    let n=round(8+4*sin(k*6+i)+3*sin(k*9-i*.7))
    rect(-13+i*4,8-n,3,n,'#0489bd')
    rect(-13+i*4,7-n,3,2,n>11?'#ff8845':'#77faff')
   }
   rect(-14,9,29,1,cyan)
  }
  c.restore();glow(x,y,55,39,blue,.16+.07*cos(5*k+side))
 }
 function desk(k){
  rect(448,291,79,42,dark);rect(452,295,70,37,slate)
  for(let yy=297;yy<330;yy+=8){rect(453,yy,67,6,'#92201e');rect(454,yy,64,1,'#fa5847');rect(459,yy+1,52,1,silver)}
  rect(444,286,86,7,dark);rect(444,286,86,2,silver)
  rect(455,277,7,8,'#eb6829');rect(455,277,7,2,'#ffd7ad')
  rect(475,261,28,24,dark);rect(476,262,26,21,'#526680');rect(478,264,23,17,'#092842')
  for(let i=0;i<4;i++)rect(480,266+3*i,round(10+5*sin(6*k+i*2)),1,cyan)
  rect(480,278,19,2,'#1093ac');rect(480,278,round(18*(k*3/tau%1)),2,'#96ffff')
  rect(474,284,47,2,'#bbd7e7');glow(497,272,40,32,blue,.16+.08*sin(k*6))
 }
 function tech(t,k){
  // 2px drawing grid. Left-facing walk, work, return to the keypad.
  let out=t>=7.1&&t<9.3,back=t>=.45&&t<2.65
  let progress=back?(t-.45)/2.2:out?(t-7.1)/2.2:0
  let s=progress<.12?progress*progress/.2112:progress>.88?1-(1-progress)**2/.2112:(progress-.06)/.88
  let X=back?678-139*s:out?539+139*s:t>=2.65&&t<7.1?539:678
  let walk=back||out,dir=t>=7.1&&t<11.86?-1:1
  let phase=s*tau*3,step=sin(phase),lean=smooth((t-2.65)/.5)*(1-smooth((t-6.5)/.5))
  let reach=smooth((t-9.7)/.5)*(1-smooth((t-10.9)/.4))
  let bob=walk?-round(abs(cos(phase))):round(.55*sin(3*k))
  let q=round(lean*(3+.55*sin(4*k))),torso=22+bob,neck=9+bob+round(lean)
  c.save();c.translate(round(X),253);c.scale(dir*2,2)
  const stripe='#f26823',edge='#45566c',body='#1a2534'
  for(let a of [1,-1]){
   let x=walk?round(step*6*a):a*3,up=walk?round(3*Math.max(0,cos(phase)*a)):0
   let knee=round(x*.55-up*.8)
   seg(a,torso-1,knee,30-up,6,dark);seg(knee,30-up,x,37-up,5,dark)
   seg(a,torso-1,knee,30-up,4,a===1?body:slate);seg(knee,30-up,x,37-up,3,a===1?body:slate)
   rect(x-4,37-up,7,3,dark);rect(x-3,37-up,4,1,edge)
  }
  seg(0,torso-3,-q,neck+3,13,dark);seg(0,torso-3,-q,neck+3,11,body)
  rect(-5-q,neck+1,11,4,edge);rect(-6-q,neck+2,12,2,stripe)
  rect(-5,torso-2,11,2,dark);rect(3,torso-2,2,2,'#8198ae')
  rect(4,torso-1,2,4,'#7b412c')
  // head and cap
  let hx=-q-round(lean)-1,hy=neck-8+round(lean)
  rect(hx-4,hy,8,8,dark);rect(hx-4,hy+3,6,4,'#c38155');rect(hx-5,hy+5,3,1,'#efb177')
  rect(hx-4,hy+7,4,1,'#77422e');rect(hx-3,hy+4,1,1,dark);rect(hx,hy+4,2,2,'#eaa074')
  rect(hx-3,hy-1,6,2,'#aa2917');rect(hx-4,hy,8,3,'#e44516');rect(hx-3,hy,5,1,'#ff9750')
  rect(hx-6,hy+2,8,1,'#ff7022');rect(hx-5,hy+3,5,1,'#67312a')
  rect(hx-2,hy+8,4,1,'#854633')
  function arm(v){
   let ax=walk?round(v*step*5):round(-4-lean*(8+v*2)-reach*8)
   let ay=walk?22+bob-round(abs(step)):round(21+bob-lean*(6+sin(t*13+v)*.65)-reach*8)
   let ex=round((ax-q)*.35)+1,ey=round((ay+neck)*.5)+3
   seg(1-q,neck+3,ex,ey,5,dark);seg(ex,ey,ax,ay,4,dark)
   seg(1-q,neck+3,ex,ey,3,v===1?'#38485b':'#182333');seg(ex,ey,ax,ay,2,'#52657a')
   rect(ax-2,ay-1,3,2,'#e49561')
   rect(-2-q,neck+3,4,1,stripe)
  }
  if(lean>.2)arm(1);arm(-1)
  c.restore()
  // glass, then front edge and vertical stanchions
  rect(440,294,282,40,'#0c40635e')
  function strip(x,y,w,h){c.drawImage(base,x,y,w,h,x,y,w,h)}
  strip(440,287,282,8);strip(440,333,282,6)
  for(let x of [445,507,565,627,687]){strip(x-3,294,7,39);strip(x-8,296,16,8);strip(x-8,322,16,7)}
  if(reach>.1)glow(700,280,17,18,blue,reach*.46)
 }
 let seed=999
 const rng=()=>((seed=seed*16807%2147483647)/2147483647)
 let dust=Array.from({length:130},()=>[rng()*W,144+rng()*451,rng()*tau,1+floor(3*rng()),1+floor(2*rng())])
 return function render(seconds,fx={}){
  let t=(seconds%T+T)%T,k=t*tau/T
  c.drawImage(base,0,0)
  c.save();c.globalAlpha=fx.glow??1
  for(let [i,x,y] of [[0,185,425],[1,354,413],[2,439,413],[3,1200,413],[4,1340,413],[5,1570,425]]){
   let l=.55+.25*sin(3*k+i*2)+.15*sin(k*7+i*3)-((i===1||i===2)?(.74*bump(t,4.25,.13)+.4*bump(t,4.55,.08)):0)
   glow(x,y,83,27,hot,.58*l);glow(x,y+32,84,70,hot,l*.23)
   glow(x,y+170,59,16,hot,l*.18)
   if(l<.15)rect(x-27,y-3,54,6,'rgba(108,50,26,'+Math.max(0,.45-l)+')')
  }
  for(let [i,x,y] of [[0,200,78],[1,409,192],[2,642,64],[3,1109,64],[4,1342,192],[5,1548,78],[6,875,121]]){
   let l=.5+.38*sin(2*k+i*1.4)+.12*sin(5*k-i)
   glow(x,y,67,48,ice,.47*l);glow(x,y+59,100,118,ice,.16*l)
   glow(875+(x-875)*.8,586+13*i,45,103,ice,l*.16)
  }
  if(fx.sign!==false)for(let i of [0,1,2]){
   let b=.15+.85*Math.pow(.5+.5*cos(4*k-i*1.35),5)
   glow(978+i*17,358,44,32,hot,.39*b)
   c.save();c.globalAlpha*=b*.75;seg(969+i*17,369,986+i*17,347,6,'#ffb83e');c.restore()
  }
  for(let x of [729,1024])glow(x,422,46,35,gold,.15+.14*sin(k*3))
  for(let i=0;i<6;i++){
    let l=.5+.5*sin(k*4-i*.92)
    glow(876,405+i*8,100-i*10,19,ice,.37*l)
    glow(876,514+i*22,32+i*3,27,blue,.14*l)
  }
  c.restore();if(fx.screens!==false){
  monitor(184,508,-.18,0,k);monitor(1639,511,.125,1,k)
  for(let i=0;i<3;i++){
   const x=[106,238,108][i],y=[525,511,534][i]
   for(let a=0;a<3;a++){let on=sin(k*(6+i)+i+a*1.5)>0
    rect(x+a*5,y,3,2,on?['#59ffbb','#ffaf33',cyan][a]:'#152e3c')
    if(on)glow(x+a*5,y,9,6,a===1?hot:blue,.44)}
  }
  }
  if(fx.mechanic!==false){desk(fx.screens===false?0:k);tech(t,k)}
  if(fx.dust!==false)for(let [x,y,p,j,size] of dust){
   let a=.5+.5*sin(k*j+p)
   if(a<.45)continue
   rect(x+sin(k+p)*24,y+cos(k*j+p)*17,size,size,'rgba(213,232,255,'+(a-.45)*.9+')')
  }
 }
}
