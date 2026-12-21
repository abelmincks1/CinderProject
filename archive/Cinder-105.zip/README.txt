Cinder • Prototype 01 | Original stylized placeholders, shared body families. Development labels only.
Extract then open index.html. Select a sprite to view its PNG.
Copy cars/ to your asset root. Use cars/sprites/{id}.png or composite cars/layers/{id}/{layer}.png in manifest order at (0,0). Right facing, nearest neighbor, 320x128, tire baseline y=118. Wheel centers and radii in pixels. Wings optional. Shell includes paint and arches.
To regenerate with Python and Pillow: python build.py /absolute/path/to/car_database.json (original database order required). Gallery is static.