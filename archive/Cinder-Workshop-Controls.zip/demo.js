const get=id=>document.getElementById(id)
const effects={mechanic:true,screens:true,sign:true,dust:true,cars:true,glow:.85,speed:1,paused:false}
let changed=true
function configure(patch){
 Object.assign(effects,patch)
 for(const id of ['mechanic','screens','sign','dust','cars'])get(id).checked=effects[id]
 get('glow').value=Math.round(effects.glow*100)
 get('speed').value=effects.speed*100
 get('value').textContent=get('glow').value+'%'
 get('rate').textContent=effects.speed+'×'
 get('pause').textContent=effects.paused?'Resume':'Pause'
 changed=true
}
const defaults={...effects}
for(const id of ['mechanic','screens','sign','dust','cars'])get(id).onchange=e=>configure({[id]:e.target.checked})
for(const id of ['glow','speed'])get(id).oninput=e=>configure({[id]:Number(e.target.value)/100})
get('pause').onclick=()=>configure({paused:!effects.paused})
get('reset').onclick=()=>configure(defaults)

async function boot(){
 const images=await Promise.all(sources.map(async path=>{
  const image=new Image()
  image.src=path
  await image.decode()
  return image
 }))
 class Garage extends Phaser.Scene{
  create(){
   const room=this.add.container(0,0)
   this.surface=this.textures.createCanvas('animated-shop',layout.width,layout.height)
   this.paint=createWorkshop(this.surface.context,images[0])
   room.add(this.add.image(0,0,'animated-shop').setOrigin(0))
   this.fleet=this.add.container(0,0)
   room.add(this.fleet)
   layout.slots.forEach((slot,i)=>{
    const key='car-'+i
    this.textures.addImage(key,images[i+1])
    placeInBay(this,this.fleet,slot,key)
   })
   this.elapsed=0;this.last=-1
   get('error').hidden=true
  }
  update(now,delta){
   if(!effects.paused)this.elapsed=(this.elapsed+Math.min(delta,100)*effects.speed)%12000
   const step=Math.floor(this.elapsed/50)
   if(!changed&&step===this.last)return
   this.fleet.setVisible(effects.cars)
   this.paint(step/20,effects)
   this.surface.refresh()
   this.last=step;changed=false
  }
 }
 new Phaser.Game({type:Phaser.CANVAS,parent:'stage',width:layout.width,height:layout.height,
  scene:Garage,banner:false,audio:{noAudio:true},input:{keyboard:false,mouse:false,touch:false},
  fps:{target:40,forceSetTimeOut:true}})
}
boot().catch(error=>{get('error').textContent=error.message})
