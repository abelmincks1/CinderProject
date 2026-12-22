# CINDER Roadmap Editor & Customizer

Standalone, offline, mobile-friendly visual editor for [`roadmap/project.json`](../project.json).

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
- `roadmap/editor/app.js`
- `Barlow Condensed` and `Inter` fonts from `research/05-01/` (falls back cleanly to system fonts if unavailable)

### Verify with Node

```bash
node roadmap/editor/check.cjs
```

### After exporting a new `roadmap/project.json`

Replace `roadmap/project.json` with your downloaded/saved export, then regenerate the roadmap graph and project map:

```bash
python3 tools/roadmap_graph.py && python3 tools/build_map.py
```

## Features

- **Overview & Phase Board**: Summary KPIs, live phase progress bars, unassigned feature warnings, phase CRUD/reordering, touch-friendly Up/Down & dropdown moves, and desktop drag-and-drop across/within phase lanes.
- **Features & Branches**: Full search & filtering (branch, phase, design state, progress, blocked by open decision, priority, custom tags). Add/edit/reorder/delete branches and features including optional custom fields (`owner`, `priority`, `tags`, `notes`, and arbitrary JSON keys). Renaming a feature ID cascades across `phases`, `decisions.blocks`, `depends`, `flow`, `code`, and `docs`.
- **Decisions**: Add/edit/delete decisions, custom statuses, searchable multi-select `blocks` feature picker, and clickable reverse links.
- **Dependencies & Flow**: Add/remove/inspect `depends` and `flow` edges with an offline inline SVG graph preview, zoom & node focus controls, DFS cycle detection with exact cycle paths, orphan-ID checks, and advisory warnings when a feature ID appears in `flow` (`tools/roadmap_graph.py` expects branch IDs in `flow`).
- **Code & Docs Links**: Inspect/add/edit/reorder/delete `code` and `docs` arrays verbatim, plus orphan-key cleanup.
- **Import / Export / Diff**: `localStorage` autosave with timestamp, full Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), Reset to repo baseline, file-picker or paste JSON import with schema validation, live baseline diff view, Copy/Download JSON, Direct Save (`showSaveFilePicker` with download fallback), and Markdown summary export.

## Files

- `model.js` — Pure UMD/CJS state, CRUD, validation, cycle detection, diff, history & Markdown export module
- `styles.css` — Dark asphalt + ember-orange responsive UI (`320px`, `390px`, `844×390`, `1280px`)
- `index.in` — HTML shell template
- `app.js` — Browser UI controller & inline SVG graph renderer
- `build.py` — Standalone single-file HTML builder
- `check.cjs` — Node verification test suite
- `CINDER-Roadmap-Editor.html` — Generated standalone editor
