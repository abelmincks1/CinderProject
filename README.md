# CINDER

Mobile pixel racing, engine simulation and tuning. Start here when opening this repository in T3 Code.

| Workspace | Entry point |
| --- | --- |
| Engine Lab R2 | [Bench](research/05-01/CINDER-05-01.html) · [Run and test](research/05-01/README.md) |
| Build 02 | [Baseline notes](BUILD02.md) · [Shared engine](engine/) · [Catalog](game/data/) |
| Design | [Studio home](studio/Cinder-00-Home.html) · [Prior decisions and requests](context/CINDER-Export/PRIOR_CONTEXT.md) |
| Build 01 | [Playable prototype](legacy/cloud/web/game/index.html) · [Tuning](legacy/cloud/web/tune_studio/index.html) |
| Archive | [Source inventory](inventory.tsv) · [Original art](art/) |

## Start a session

Open this repository in a two-core Codespace. Run `bash start-t3.sh` in its terminal. Complete the official Codex device login privately when prompted. Open the private forwarded port 3773 in your browser. Select this repository folder and Codex. Keep all ports private and never share a pairing link. Stop the Codespace after use. Commit and push work before deleting any Codespace.

For a preview, run `python3 -m http.server 8080 --bind 127.0.0.1` in a second terminal and open the private port 8080. Navigate to the HTML paths above. GitHub's file viewer shows source.

## First task for T3

Read AGENTS.md and context/CINDER-Export/PRIOR_CONTEXT.md. Summarize the current R2 model, remaining calibration misses and the test evidence. Keep the baseline unchanged. Wait for a design decision before promoting research into gameplay.

No game release or public deployment is implied. Reference art and third-party components retain their respective rights and require review before redistribution in a game.
