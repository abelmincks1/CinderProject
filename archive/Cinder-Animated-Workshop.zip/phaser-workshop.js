// Load workshop.js first, then this script. Preload the unmodified background PNG as "workshop-base".
function mountAnimatedWorkshop(scene,room,key='cinder-workshop-loop',fps=20){
 const base=scene.textures.get('workshop-base').getSourceImage()
 const tex=scene.textures.createCanvas(key,1751,898)
 const draw=createWorkshop(tex.context,base)
 const plate=scene.add.image(0,0,key).setOrigin(0)
 room.addAt(plate,0)
 let time=0,prev=-1
 function update(now,delta){
  time=(time+delta)%12000
  const step=Math.floor(time*fps/1000)
  if(prev!==step){draw(step/fps);tex.refresh();prev=step}
 }
 update(0,0)
 scene.events.on('update',update)
 plate.once('destroy',()=>{
   scene.events.off('update',update)
   if(scene.textures.exists(key)) scene.textures.remove(key)
 })
 return plate
}
