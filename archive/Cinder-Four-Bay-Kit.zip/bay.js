// Use a Phaser container with the background at origin (0,0).
// Parent container coordinates match the native size of the PNG.
// Pass the full texture of a tight-cropped garage car, not the race atlas.
function placeInBay(scene, room, slot, textureKey) {
  const car = scene.add.image(slot.x, slot.y, textureKey).setOrigin(0.5, 1)
  car.setScale(Math.min(slot.maxWidth/car.width, slot.maxHeight/car.height))
  car.setFlipX(slot.flipX)
  const shadow = scene.add.ellipse(slot.x, slot.y-1, car.displayWidth*0.97, car.displayHeight*0.085, 0x04060a, 0.8)
  room.add([shadow, car])
  return {car, shadow, remove(){ car.destroy(); shadow.destroy() }}
}
