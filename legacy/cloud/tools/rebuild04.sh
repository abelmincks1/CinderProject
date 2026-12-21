#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
python3 tools/tier_catalog.py
(cd web/sim_lab && python3 build_data.py)
python3 tools/build_game_data.py
for target in game app; do cp web/sim_lab/engine.js web/$target/engine.js; done
python3 - <<'PY'
from pathlib import Path
game=Path('web/game/data.js').read_text().splitlines()[0]
app=Path('web/app/data.js')
app.write_text(game+'\n'+app.read_text().split('\n',1)[1])
PY
python3 tools/build_editor.py
python3 tools/review04.py
python3 tools/portable_editor.py
