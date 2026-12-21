# Cinder garage animation controls

Run a static server in this directory and open index.html, or open the separate self-contained HTML directly in your browser. Phaser 3.90 runs locally. No save file or account is required. Only four demonstration cars are bundled.

- workshop.js paints the background and individual effects. All motion uses the same 12-second clock. The glow control adjusts the extra animated light over the original artwork.
- demo.js sets up Phaser, keeps cars on a separate layer and wires up the controls. The room animation updates at 20 frames per second at normal speed. For mobile performance tests, replace 50 with 100 and step/20 with step/10 to sample at 10 frames per second.
- config.js contains the four positions and image paths used at runtime. slots.json is the matching reference file. bay.js scales each car uniformly.
- To trigger a change from game logic, call configure({screens:true,glow:1}) in this demo. For the real game, pass an effects object to the workshop renderer directly from the scene. Keep the current garage menus and car saves separate. This demo does not change the live game.
