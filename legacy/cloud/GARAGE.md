> **Historical:** this describes web/garage/, which was deleted on 2026-12-19. The current build is web/game/ (see HANDOFF.md).

# Cinder home and garage

Serve the project from its root using a local web server. Start at web/garage/index.html. The default screen is the four-bay workshop. The design folder holds earlier concepts. Use #garage for the single-car work area.

Select any parked car. The lower left button opens My Cars to choose from 42 illustrated vehicles. A car already parked is selected in place. Other choices replace the active spot. Garage opens the selected car, build stats and controls. Use Home or Escape to return. The store and Drive are accessible from either screen. Local browser storage cinder.garage.v1 holds the arrangement and selected ID alongside cash, inventory and builds.

The four-bay room uses a Canvas 2D background with time-driven effects in workshop.js. app.js positions the four interactive HD images. The original slot data is in slots.json with a copy in app.js. home.css controls the layout and transition. The single car is rendered by Phaser in garage-scene.js with an SVG fallback. view.js draws its HUD. The inline database in index.html is a snapshot, and engine.js is shared by design with Sim Lab.

The player starts with 12 demo parts, 4 fitted to the R34, and $48,250 simulated cash. The level badge and handle are demo values. Drive provides simulated results, not an interactive race.
