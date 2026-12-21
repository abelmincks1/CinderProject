# Cinder

Mobile landscape drag racing and tuning prototype. The garage uses Phaser 3.90 with HTML and SVG controls.

Run `python -m http.server 8000 --bind 127.0.0.1` from this folder, then open http://127.0.0.1:8000/web/garage/ in your browser. Use the arrows or swipe to change cars. Demo progress is stored in the browser.

- [Garage notes](GARAGE.md)
- [Sprite atlas and gallery](assets/)
- [Sim Lab](web/sim_lab/)
- [Tune Studio prototype](web/tune_studio/)

Run `cd sim` then `GAME_DATA=../data python3 test_sim.py` on Linux or macOS. Keep the Python engine and both JavaScript copies in sync. The canonical parts catalog is data/parts_database.json. The legacy generators in tools can overwrite catalog changes and are unnecessary for running the game.

Vehicle names are development references. Review naming and art permissions before release. Bundled Phaser and font licenses are in web/garage.
