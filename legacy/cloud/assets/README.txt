CINDER   /   42 CAR SPRITES
Extract the whole ZIP and open index.html in a modern browser. Search by name, year or generation. Garage size switches to the larger PNGs. Spin wheels switches to the 320 x 128 view.

Import options
1. sprites/ contains individual transparent PNGs named by the original database ID. Right-facing. Use nearest-neighbor sampling. The ground line is y=118, immediately below the last tire pixel. Anchor at (160,118) measured from the upper left edge.
2. Cinder-42.png and Cinder-42.json are a 6-column, 7-row atlas and frame map. Each cell is one vehicle, with no gutters. Use clamp, nearest filtering and no mipmaps to avoid adjacent texture bleed. Order follows the filtered database order. originalNumber preserves the previous roster number.
3. hd/ contains tight transparent garage portraits at varying native sizes with 2 px of padding. Same IDs.
4. bodies.png shares the atlas layout. wheels.png contains two circular 64 x 64 tiles per vehicle. Read manifest.json by ID. Draw the body using frame, then draw each wheel using wheels[].frame as the source rectangle. Place pivot (32.5,32.5) at (cx,cy) relative to the body frame. Rotate about that pivot. Wheel faces include baked brake details. The tire outline stays on the body. For an opaque backing under rotating edges, draw the complete car instead of the cutout body as in the gallery.

Development artwork
These are original concept interpretations. Model names are database references. Paint, trim, glass and lights are flattened. Wheel positions are estimated from the art. No extra roster entries or original game data changes.
