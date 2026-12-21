# Cinder four-bay garage

Use Cinder-Four-Bay.png as an empty plate. The dimensions are 1751 × 898. The four coordinates in slots.json are bottom-center anchors, in pixels from the top left. Right-side cars face inward. Scale the entire scene uniformly, including the background and cars. In the existing 1270 × 652 garage canvas this is very close to a perfect fit.

Load the PNG under the texture key shop, slots.json as bays and the desired HD car textures from the existing garage. Include bay.js before your scene. In create(), with the four selected texture keys in carKeys, use the following example.

```js
const layout = this.cache.json.get('bays')
const room = this.add.container(0, 0)
room.add(this.add.image(0, 0, 'shop').setOrigin(0))
const cars = layout.slots.map((slot, i) => carKeys[i] ?
  placeInBay(this, room, slot, carKeys[i]) : null)
const scale = Math.min(this.scale.width/layout.width, this.scale.height/layout.height)
room.setScale(scale).setPosition((this.scale.width-layout.width*scale)/2,
                                (this.scale.height-layout.height*scale)/2)
```

This is a standalone scene asset. Replace the existing single-car placement and its fallback when integrating. The previous central car selector may need to move if it covers the floor.
