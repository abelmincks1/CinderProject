const ink='#0d1016',white='#f5f6fa',accent='#ff7839',muted='#aab5c6'
const money=n=>'$'+n.toLocaleString('en-US')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
 car:'M2 17V11L5 5H19L22 11V17H2ZM3 11H21M6 14H7M17 14H18M4 18V20M20 18V20',
 garage:'M2 20V7L12 2L22 7V20M6 20V10H18V20M7 14H17M7 18H17',
 box:'M2 7L12 2L22 7V17L12 22L2 17ZM2 7L12 12L22 7M12 12V22M7 4.5L17 9.5V14',
 store:'M3 10V21H21V10M2 9L4 3H20L22 9Q20 14 17 10Q14.5 14 12 10Q9.5 14 7 10Q4 14 2 9ZM9 21V15H15V21',
 dyno:'M3 19A10 10 0 1 1 21 19ZM12 15L17 9M12 6V8M5 10L7 11M10.5 15A1.5 1.5 0 1 0 13.5 15A1.5 1.5 0 1 0 10.5 15',
 go:'M4 6L10 12L4 18M13 6L19 12L13 18',
 next:'M9 5L16 12L9 19',prev:'M15 5L8 12L15 19',
 coin:'M2 5H22V19H2ZM9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12M5 12H6M18 12H19',
 grid:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z'
}
function icon(key,x,y,d=22,color=white){return '<path transform="translate('+x+' '+y+') scale('+d/24+')" d="'+paths[key]+'" fill="none" stroke="'+color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'}
function label(x,y,str,n=16,color=white,anchor='start',space=0){return '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+n+'" text-anchor="'+anchor+'" letter-spacing="'+space+'">'+esc(str)+'</text>'}
const rect=(x,y,w,h,f,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'"/>'
const btn=(k,title,inside)=>'<g tabindex="0" role="button" aria-label="'+title+'" data-act="'+k+'">'+inside+'</g>'
function scene(bg,sprite,c,r,cash,n,index){
let t='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 844 390" width="1688" height="780" font-family="Barlow Condensed, sans-serif" font-weight="700"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#060a10" stop-opacity=".42"/><stop offset=".47" stop-color="#0b121a" stop-opacity=".08"/><stop offset="1" stop-color="#03060b" stop-opacity=".55"/></linearGradient><radialGradient id="shadow"><stop stop-color="#000"/><stop offset=".76" stop-color="#000" stop-opacity=".9"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><linearGradient id="panel" x2="0" y2="1"><stop stop-color="#1c222e"/><stop offset="1" stop-color="#10141b"/></linearGradient></defs>'
t+='<g class="backdrop">'+rect(0,0,844,390,ink)+'<image width="635" height="326" preserveAspectRatio="xMidYMid slice" xlink:href="'+bg+'"/>'+rect(0,0,635,326,'url(#shade)')+'</g>'
t+=btn('home','Back to home','<path d="M0 0H133L116 44H0Z" fill="#0d1119"/><path d="M133 0L116 44H120L137 0Z" fill="'+accent+'"/>'+icon('prev',12,10,23,accent)+label(42,30,'HOME',22,white,'start',1))
t+='<path d="M509 0H635V40H494Z" fill="#0d1119"/>'+icon('coin',521,10,20,'#75e5ad')+label(618,27,money(cash),19,white,'end')
t+='<ellipse class="contact" cx="318" cy="259" rx="148" ry="9" fill="url(#shadow)"/><image class="pixel" x="173" y="155" width="289" height="105" preserveAspectRatio="xMidYMax meet" xlink:href="'+sprite+'"/>'
for(let [k,x] of [['prev',14],['next',575]])t+=btn(k,k==='prev'?'Previous car':'Next car',rect(x,176,46,52,'#121a27',6)+icon(k,x+10,189,26))
t+=btn('cars','Select car',rect(242,277,151,43,'#0e141f',5)+icon('grid',257,290,16,accent)+label(281,304,'MY CARS',16)+label(381,304,(index+1)+' / '+cars.length,14,muted,'end'))
t+=rect(635,0,209,326,'url(#panel)')+rect(635,0,1,326,'#4b5665')
let title=c.model.split(' / ')[0].toUpperCase()
t+=label(651,25,c.year_start+'   '+c.make.toUpperCase(),14,accent,'start',1.2)+label(651,55,title,Math.min(29,342/title.length))
t+=label(651,75,c.generation+'   /   '+c.engine_code,14,muted)
t+=rect(651,88,33,28,accent,3)+label(667.5,109,r.cls,21,ink,'middle')+label(693,108,'PR '+r.rating,19)+label(828,107,c.drivetrain.split('-')[0]+'  ·  '+c.transmission,15,muted,'end')
let stats=[['POWER',r.peak_hp,'HP'],['TORQUE',r.peak_tq,'LB-FT'],['WEIGHT',r.weight_lb.toLocaleString('en-US'),'LB'],['0–60 MPH',r.zero_60.toFixed(2),'SEC'],['¼ MILE',r.et.toFixed(2),'SEC']]
stats.forEach(([k,v,u],i)=>{let y=126+i*38;t+=rect(651,y,177,1,'#343d4b')+label(651,y+25,k,15,muted,'start',.55)+label(828-u.length*6-11,y+26,v,22,white,'end')+label(828,y+25,u,13,muted,'end')})
t+=rect(0,326,844,64,'#0a0e14')+rect(0,326,844,1,'#485261')
for(let [key,ic,x,w,name] of [['owned','box',10,205,'OWNED PARTS'],['store','store',222,213,'PARTS STORE'],['dyno','dyno',442,184,'DYNO'],['drive','go',634,200,'DRIVE']]){
 let drive=key==='drive',owned=key==='owned'
 let face=rect(x,335,w,47,drive?accent:'#222a36',5)
 face+=icon(ic,drive?x+134:owned?x+15:key==='dyno'?x+52:x+39,346,25,drive?ink:accent)
 face+=label(x+(drive?55:owned?48:key==='dyno'?86:75),366,name,drive?24:19,drive?ink:white,'start',.55)
 if(owned)face+=rect(x+162,347,30,23,'#101620',4)+label(x+177,364,n,15,white,'middle')
 t+=btn(key,name,face)
}
return t+'</svg>'
}
