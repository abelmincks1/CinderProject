(() => {
 if (!window.Phaser) return
 const screen=document.getElementById('screen')
 class Workshop extends Phaser.Scene {
  constructor(){super('workshop')}
  preload(){this.load.image('room',workshop)}
  create(){
   if(!this.textures.exists('room'))return
   let room=this.add.image(635,326,'room')
   room.setScale(Math.max(1270/room.width,652/room.height))
   const shade=this.textures.createCanvas('lights',1270,652), ctx=shade.context
   const g=ctx.createLinearGradient(0,0,0,652)
   g.addColorStop(0,'rgba(6,10,16,.42)');g.addColorStop(.47,'rgba(11,18,26,.08)');g.addColorStop(1,'rgba(3,6,11,.55)')
   ctx.fillStyle=g;ctx.fillRect(0,0,1270,652)
   shade.refresh();this.add.image(0,0,'lights').setOrigin(0)
   const shadow=this.textures.createCanvas('contactShadow',600,40),s=shadow.context
   s.scale(300,20)
   let grad=s.createRadialGradient(1,1,0,1,1,1)
   grad.addColorStop(0,'black');grad.addColorStop(.76,'rgba(0,0,0,.9)');grad.addColorStop(1,'transparent')
   s.fillStyle=grad;s.fillRect(0,0,2,2);shadow.refresh()
   this.shadow=this.add.image(635,518,'contactShadow')
   this.cacheKeys=[]
   this.load.on('filecomplete',(id)=>{
    if(!pictures[id])return
    this.cacheKeys.push(id)
    if(id===this.selected)this.displayCar(id)
    while(this.cacheKeys.length>6){
     const i=this.cacheKeys.findIndex(k=>k!==this.vehicle?.texture.key&&k!==this.selected)
     this.textures.remove(this.cacheKeys.splice(i,1)[0])
    }
   })
   const listener=e=>{if(inGarage)this.selectCar(e.detail)}
   window.addEventListener('garage-select',listener)
   this.events.once('shutdown',()=>window.removeEventListener('garage-select',listener))
   this.selectCar(car.id)
   const switchView=()=>{this.scene.setVisible(inGarage);if(inGarage){if(this.vehicle?.texture.key!==car.id)screen.classList.remove('rendered');this.selectCar(car.id)}}
   switchView()
   window.addEventListener('room-change',switchView)
   this.events.once('shutdown',()=>window.removeEventListener('room-change',switchView))
  }
  selectCar(id){
   if(this.selected===id)return
   this.selected=id
   if(this.textures.exists(id))this.displayCar(id)
   else{
    screen.classList.remove('rendered')
    this.load.image(id,pictures[id]);this.load.start()
   }
  }
  displayCar(id){
   if(this.vehicle)this.vehicle.setTexture(id)
   else this.vehicle=this.add.sprite(635,520,id).setOrigin(.5,1)
   let v=this.vehicle
   v.setScale(Math.min(578/v.width,210/v.height))
   this.shadow.displayWidth=v.displayWidth*1.035
   this.game.events.once('postrender',()=>{if(this.selected===id)screen.classList.add('rendered')})
  }
 }
 new Phaser.Game({type:Phaser.CANVAS,parent:'world',width:1270,height:652,backgroundColor:'#0d1016',scene:Workshop,banner:false,audio:{noAudio:true},input:{keyboard:false,mouse:false,touch:false,gamepad:false},fps:{target:30,forceSetTimeOut:true},callbacks:{postBoot(game){game.canvas.addEventListener('webglcontextlost',()=>screen.classList.remove('rendered'))}}})
})()
