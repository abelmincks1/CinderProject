# CINDER Roadmap Editor & Customizer

Standalone, offline, mobile-friendly visual editor for [`roadmap/project.json`](../project.json).

The roadmap is a project-planning tool for the studio, not a game feature. It opens on the **Map** tab: an interactive bubble graph of the whole project that you edit in place.

## Open / Use

Open `roadmap/editor/CINDER-Roadmap-Editor.html` directly in any modern desktop or mobile browser (no server or internet required).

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

`--browser` opens the page at 1280×900, 390×844, 320×720 and 844×390 side by side. It walks all seven tabs with real mouse or touch input and fails on console errors, sideways overflow, network requests, controls under 44px, or titles that touch a bubble. Set `BROWSER_PATH` to choose the browser, or `SHOTS=<folder>` to save screenshots.

### After exporting a new `roadmap/project.json`

Replace `roadmap/project.json` with your downloaded/saved export, then regenerate the roadmap graph and project map:

```bash
python3 tools/roadmap_graph.py && python3 tools/build_map.py
```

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
- **Import / Export / Diff**: `localStorage` autosave with timestamp, full Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), Reset to repo baseline, file-picker or paste JSON import with schema validation, live baseline diff view, Copy/Download JSON, Direct Save (`showSaveFilePicker` with download fallback), and Markdown summary export.

## Files

- `model.js` — Pure UMD/CJS state, CRUD, validation, cycle detection, diff, history & Markdown export module
- `styles.css` — Dark asphalt + ember-orange responsive UI (`320px`, `390px`, `844×390`, `1280px`)
- `index.in` — HTML shell template
- `bubble.js` — Bubble map: circle packing, zoom, drag and drop, and the inspector. Its layout functions are UMD so Node can test them
- `app.js` — Browser UI controller & inline SVG graph renderer
- `build.py` — Standalone single-file HTML builder
- `check.cjs` — Node verification test suite
- `CINDER-Roadmap-Editor.html` — Generated standalone editor
