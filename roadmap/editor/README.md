# CINDER Roadmap Editor & Customizer

Standalone, offline, mobile-friendly visual editor for [`roadmap/project.json`](../project.json).

The roadmap is a project-planning tool for the studio, not a game feature. It opens on the **Map** tab: an interactive bubble graph of the whole project that you edit in place.

## Open / Use

Open `roadmap/editor/CINDER-Roadmap-Editor.html` directly in any modern desktop or mobile browser (no server or internet required).

To have every edit written straight to `roadmap/project.json`, start the local save server and open the editor through it:

```bash
python tools/roadmap_server.py                 # then open 127.0.0.1:4173/roadmap/editor/CINDER-Roadmap-Editor.html
python tools/roadmap_server.py --port 4180     # another port. --dir picks another project folder
```

It serves the whole project, so the Drop Lab and `index.html` work on the same port. It needs only Python 3.

### Rebuild after editing editor sources

```bash
python3 roadmap/editor/build.py
```

`build.py` bundles:
- `roadmap/project.json` as the embedded baseline seed
- `roadmap/editor/styles.css`
- `roadmap/editor/model.js` (pure UMD/CJS data module, zero DOM dependencies)
- `roadmap/editor/bubble.js`
- `roadmap/editor/app.js`
- `Barlow Condensed` and `Inter` fonts from `research/05-01/` (falls back cleanly to system fonts if unavailable)

### Verify with Node

```bash
node roadmap/editor/check.cjs             # data, layout, contrast and SVG geometry
node roadmap/editor/check.cjs --browser   # the same, plus the built page in headless Edge or Chrome
```

`--browser` opens the page at 1280×900, 390×844, 320×720 and 844×390 side by side. It walks all seven tabs with real mouse or touch input and fails on console errors, sideways overflow, network requests, controls under 44px, or titles that touch a bubble. A second run per size types text and reloads without sending or leaving the field, presses `Esc` in the editors, restores snapshots and links a file. A third edits through `tools/roadmap_server.py`, changes the file from outside, and stops the server. Everything that writes to disk uses a temporary copy of the project. Set `BROWSER_PATH` to choose the browser, or `SHOTS=<folder>` to save screenshots.

### After exporting a new `roadmap/project.json`

Replace `roadmap/project.json` with your downloaded/saved export, then regenerate the roadmap graph and project map:

```bash
python3 tools/roadmap_graph.py && python3 tools/build_map.py
```

## Autosave and recovery

Nothing you type needs a save button. The pill in the header shows where your work is.

| What | Saved when | Where |
|---|---|---|
| Edits in the inspector | 350 ms after a keystroke, at least every 1.5 s, and when you leave the field, tab or page | Browser, then disk |
| Text not sent yet: the brainstorm box, every `+ Idea` box, and the idea, feature and decision editors | On each keystroke | Browser scratchpad |
| The last 15 versions | At most every 30 s while you edit, and before a restore, import or reset | IndexedDB |
| `roadmap/project.json` | About 1 s after an edit, and on closing the page | Disk, with the server or a linked file |

- **Typing** keeps your focus and caret. Continuous typing in one field is one undo step. A 4 second pause or leaving the field ends it.
- **Unsent text** comes back after a reload, crash or `Esc`. A bar offers **Open editor**, **Save as idea** or **Discard**. Closing an editor keeps what you changed in it, and reopening it restores that with a button to discard.
- **Browser storage** uses `localStorage` (`cinder_roadmap_editor_draft_v1`, `cinder_roadmap_composer_v1`) and a copy in IndexedDB (`cinder_roadmap_autosave_v1`). IndexedDB carries on when `localStorage` is full, and the newer copy wins at start-up. Storage is separate for each address, so `file://` and `127.0.0.1:4173` do not share drafts.
- **Auto-Snapshots** in the Sync tab preview what a restore would change. Restoring can be undone.

### Saving to disk

- **With the server** the pill shows `Saved to project.json`, `Saving…` or `Disk offline · saved in browser` with **Retry**. Each save keeps the previous file in `roadmap/.project.autosave.bak.json` (ignored by Git), replaces `project.json` in one step, and refreshes `roadmap/PROGRESS.md` and `index.html`. The server listens on this computer only, writes no other project data, and refuses requests from other sites. It does not rebuild the Graphify graph or this page.
- **Without the server** use **Link project.json for Auto-Save** in the Sync tab (Chrome and Edge). The browser empties the file you pick, so the roadmap on screen is written to it straight away. Load the current `project.json` first if it is newer. The link is remembered, though the browser may ask for permission again on the next visit.
- **If the file changed elsewhere** or your browser draft is newer, disk saves pause and a bar asks which version to keep. The other one goes to Auto-Snapshots. A newer file with no newer draft loads by itself.
- The browser asks before leaving only while the file on disk is behind.

Before committing an edited `project.json`, run `build.py` so the embedded copy matches.

## Features

- **Map (default)**: Zoomable bubble graph. Branches hold feature bubbles, and the Decisions and Idea board groups hold their own bubbles. Tap a bubble to glide in and select it, tap the background or press `Esc` to step out, and use the breadcrumbs to jump back. The inspector edits everything in place: title, progress, design state, phases, design/options/test text, notes, priority, owner, tags, dependencies (needs / needed by), blocking decisions, code and docs links, branch flow and ordering. You can add branches, features, decisions and ideas, delete them with confirmation, and undo. Colour bubbles by progress, design state or phase. Link arrows show the selected bubble's dependencies, decision blocks or branch flow, or every dependency at once. Search dims non-matching bubbles, and `Enter` jumps to the first match.
  - **Pan and zoom**: drag the background (or any spot with the middle button) to pan. Scroll, pinch with two fingers, or use the `+` / `−` buttons to zoom, and `⌂` to fit the whole project. With the map focused, `+`, `-`, `0` and the arrow keys do the same.
  - **Drag and drop**: drop a feature on a branch to move it (its ID stays the same), on another feature to add a dependency (loops are refused), or on a decision to toggle a block. Drop an idea on a branch to file it there, or on the Idea board to unfile it.
  - **Brainstorm**: the box under the map adds an idea to the branch you are viewing, or to the Idea board. Ideas have no length limit. `Enter` adds, `Shift+Enter` starts a new line, and `⤢` opens the full idea editor. Ideas are stored in an optional top-level `ideas` array (`{id, title, note?, branch?}`), which `tools/roadmap_graph.py` ignores. **Promote** turns an idea into a Proposed feature with the next free ID. A long idea becomes a short title, with the full text in its design notes.
- **Overview & Phase Board**: Summary KPIs, live phase progress bars, unassigned feature warnings, phase CRUD/reordering, touch-friendly Up/Down & dropdown moves, and desktop drag-and-drop across/within phase lanes.
- **Features & Branches**: Full search & filtering (branch, phase, design state, progress, blocked by open decision, priority, custom tags). Add/edit/reorder/delete branches and features including optional custom fields (`owner`, `priority`, `tags`, `notes`, and arbitrary JSON keys). Renaming a feature ID cascades across `phases`, `decisions.blocks`, `depends`, `flow`, `code`, and `docs`.
- **Decisions**: Add/edit/delete decisions, custom statuses, searchable multi-select `blocks` feature picker, and clickable reverse links.
- **Dependencies & Flow**: Add/remove/inspect `depends` and `flow` edges with an offline inline SVG graph preview, zoom, `Fit` (or `Ctrl`+scroll) & node focus controls, whole-chain highlighting when you tap a feature, DFS cycle detection with exact cycle paths, orphan-ID checks, and advisory warnings when a feature ID appears in `flow` (`tools/roadmap_graph.py` expects branch IDs in `flow`).
- **Code & Docs Links**: Inspect/add/edit/reorder/delete `code` and `docs` arrays verbatim, plus orphan-key cleanup.
- **Import / Export / Diff**: Autosave status, linked file and Auto-Snapshots (see above), full Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), Reset to the repo baseline or loaded file, file-picker or paste JSON import with schema validation, live baseline diff view, Copy/Download JSON, and Markdown summary export.

### Future features

Set a feature's **Design state** to `Future (post-1.0 release)` to park it until after 1.0. Filter by it on the Features tab, or colour the map by **Design** to see these bubbles in pink. The state does not change a feature's phase or progress, so future features still count in the totals.

## Files

- `model.js` — Pure UMD/CJS state, CRUD, validation, cycle detection, diff, history & Markdown export module
- `styles.css` — Dark asphalt + ember-orange responsive UI (`320px`, `390px`, `844×390`, `1280px`)
- `index.in` — HTML shell template
- `bubble.js` — Bubble map: circle packing, zoom, drag and drop, and the inspector. Its layout functions are UMD so Node can test them
- `app.js` — Browser UI controller, autosave and recovery, & inline SVG graph renderer
- `build.py` — Standalone single-file HTML builder
- `check.cjs` — Node verification test suite
- `../../tools/roadmap_server.py` — Local server that saves edits to `roadmap/project.json`
- `CINDER-Roadmap-Editor.html` — Generated standalone editor
