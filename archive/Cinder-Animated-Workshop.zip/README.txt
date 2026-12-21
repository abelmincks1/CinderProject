CINDER   /   FOUR-BAY GARAGE
Open index.html in a browser for a looping preview. Click or press Space to pause. The original 1751 × 898 art, four empty bays and anchor coordinates are intact. Everything is local. The animation is silent.

Phaser 3 integration
Load workshop.js, phaser-workshop.js and bay.js before creating the scene.
In preload:
  this.load.image('workshop-base','Cinder-Four-Bay.png')
  this.load.json('bays','slots.json')
In create:
  const room = this.add.container(0,0)
  const plate = mountAnimatedWorkshop(this,room)
  const scale = Math.min(this.scale.width/1751,this.scale.height/898)
  room.setScale(scale).setPosition((this.scale.width-1751*scale)/2,(this.scale.height-898*scale)/2)
  const slots = this.cache.json.get('bays').slots

Place existing HD cars only after preloading the selected texture keys:
  const activeCar = placeInBay(this,room,slots[2],textureKey)
  // activeCar.remove() clears that bay.

Keep overlays and cars separate. Render at 10 or 15 fps by passing a unique texture key and the frame rate as arguments 3 and 4 of mountAnimatedWorkshop. Profile the texture refresh on target phones. This kit is independent of the currently deployed game.

For simple web video playback the separate MP4 needs autoplay muted loop playsinline. Its extra pixel at the right is codec padding. The GIF loops automatically.
