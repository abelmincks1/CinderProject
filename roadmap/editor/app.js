(function () {
  'use strict';

  var M = window.CinderRoadmapModel;
  var STORAGE_KEY = 'cinder_roadmap_editor_draft_v1';
  var STORAGE_META_KEY = 'cinder_roadmap_editor_meta_v1';

  var ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function progressLabel(p) {
    if (p === 'done') return '✓ done';
    if (p === 'in_progress') return '◐ wip';
    if (p === 'not_started') return '○ todo';
    return String(p || 'unknown');
  }

  function nextProgress(p) {
    if (p === 'not_started') return 'in_progress';
    if (p === 'in_progress') return 'done';
    return 'not_started';
  }

  function statusClass(s) {
    var k = String(s || '').toLowerCase();
    if (k === 'open' || k === 'decided' || k === 'deferred') return k;
    return 'not_started';
  }

  function formatTime(iso) {
    if (!iso) return 'Not saved yet';
    try {
      var d = new Date(iso);
      return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) {
      return String(iso);
    }
  }

  function shortText(val, max) {
    var s = typeof val === 'string' ? val : JSON.stringify(val);
    if (s == null) return 'undefined';
    if (s.length > (max || 140)) return s.slice(0, max || 140) + '…';
    return s;
  }

  function slugFileDate() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // ===== App State =====
  var seedBaseline = M.deepClone(window.__CINDER_ROADMAP_SEED__);
  var baseline = M.deepClone(seedBaseline);
  var lastSavedAt = null;
  var restoredDraft = false;

  function loadInitialDraft() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var metaRaw = localStorage.getItem(STORAGE_META_KEY);
      if (metaRaw) {
        var meta = JSON.parse(metaRaw);
        if (meta && meta.savedAt) lastSavedAt = meta.savedAt;
      }
      if (raw) {
        var parsed = M.parseProjectJson(raw);
        if (parsed.ok) {
          var diff = M.diffProjects(seedBaseline, parsed.data);
          if (diff.hasChanges) restoredDraft = true;
          return parsed.data;
        }
      }
    } catch (e) {
      // Ignore storage access errors in restricted private browsing
    }
    return M.deepClone(seedBaseline);
  }

  var initialData = loadInitialDraft();
  var history = M.createHistory(initialData, 100);
  var state = {
    data: initialData,
    tab: 'map',
    filters: {
      query: '',
      branchId: 'all',
      phaseId: 'all',
      state: 'all',
      progress: 'all',
      blockedOnly: false,
      tag: 'all',
      priority: 'all'
    },
    openBranches: {},
    decFilter: { query: '', status: 'all' },
    graph: {
      mode: 'depends', // 'depends' | 'flow'
      branchFilter: 'all',
      focusNode: '',
      edgeQuery: '',
      selectedNode: '',
      zoom: 1
    },
    links: {
      kind: 'both', // 'both' | 'code' | 'docs'
      query: '',
      onlyWithLinks: true
    },
    sync: {
      pasteText: '',
      importReport: null,
      showMdPreview: false,
      showJsonPreview: false
    },
    drag: null
  };

  // Start with first 2 branches open on desktop or keep collapsed cleanly on narrow mobile
  (state.data.branches || []).slice(0, window.innerWidth >= 700 ? 3 : 1).forEach(function (b) {
    state.openBranches[b.id] = true;
  });

  var toastTimer = null;
  function toast(msg, isErr) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = isErr ? 'err show' : 'show';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 3000);
  }

  function persistDraft() {
    try {
      var now = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, M.serializeProject(state.data, 1));
      localStorage.setItem(STORAGE_META_KEY, JSON.stringify({ savedAt: now }));
      lastSavedAt = now;
      return true;
    } catch (e) {
      return false;
    }
  }

  function commit(newData, label, opts) {
    state.data = history.push(newData, label || 'Edit');
    persistDraft();
    updateChrome();
    if (!opts || opts.render !== false) renderActiveView();
    if (opts && opts.toast) toast(opts.toast);
  }

  function doUndo() {
    var prev = history.undo();
    if (!prev) return;
    state.data = prev;
    persistDraft();
    updateChrome();
    renderActiveView();
    toast('Undid last change');
  }

  function doRedo() {
    var next = history.redo();
    if (!next) return;
    state.data = next;
    persistDraft();
    updateChrome();
    renderActiveView();
    toast('Redid change');
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        toast(successMsg || 'Copied to clipboard');
        return true;
      }).catch(function () {
        return fallbackCopy(text, successMsg);
      });
    }
    return Promise.resolve(fallbackCopy(text, successMsg));
  }

  function fallbackCopy(text, successMsg) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    toast(ok ? (successMsg || 'Copied to clipboard') : 'Copy failed — use download instead', !ok);
    return ok;
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function directSaveJson() {
    var text = M.serializeProject(state.data, 1);
    if (typeof window.showSaveFilePicker === 'function') {
      window.showSaveFilePicker({
        suggestedName: 'project.json',
        types: [{ description: 'JSON file', accept: { 'application/json': ['.json'] } }]
      }).then(function (handle) {
        return handle.createWritable().then(function (w) {
          return w.write(text).then(function () { return w.close(); });
        });
      }).then(function () {
        toast('Saved project.json directly to disk');
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        downloadFile('project.json', text, 'application/json');
        toast('Direct save unavailable — downloaded project.json instead');
      });
    } else {
      downloadFile('project.json', text, 'application/json');
      toast('Browser lacks direct save API — downloaded project.json');
    }
  }

  // ===== Dialog Helpers =====
  var editorDialog = document.getElementById('editorDialog');
  var confirmDialog = document.getElementById('confirmDialog');

  function openConfirm(title, message, confirmLabel, onConfirm, isDanger) {
    confirmDialog.innerHTML =
      '<div class="modal-head">' +
        '<h2>' + esc(title) + '</h2>' +
        '<button type="button" class="icon-btn ghost" data-close-confirm aria-label="Close">' + ICONS.x + '</button>' +
      '</div>' +
      '<div class="modal-body"><p class="sub">' + esc(message) + '</p></div>' +
      '<div class="modal-foot">' +
        '<button type="button" data-close-confirm>Cancel</button>' +
        '<button type="button" class="' + (isDanger ? 'danger' : 'primary') + '" id="btnConfirmOk">' + esc(confirmLabel || 'Confirm') + '</button>' +
      '</div>';
    confirmDialog.querySelectorAll('[data-close-confirm]').forEach(function (b) {
      b.addEventListener('click', function () { confirmDialog.close(); });
    });
    confirmDialog.querySelector('#btnConfirmOk').addEventListener('click', function () {
      confirmDialog.close();
      onConfirm();
    });
    confirmDialog.showModal();
  }

  function closeEditor() {
    if (editorDialog.open) editorDialog.close();
  }

  // ===== Chrome / Header =====
  function updateChrome() {
    var stats = M.getStats(state.data);
    var diff = M.diffProjects(baseline, state.data);
    var hInfo = history.info();

    document.getElementById('btnUndo').disabled = !hInfo.canUndo;
    document.getElementById('btnRedo').disabled = !hInfo.canRedo;
    document.getElementById('badgeFeatures').textContent = stats.totalFeatures;
    document.getElementById('badgeDecisions').textContent = stats.openDecisions + '/' + stats.totalDecisions;

    var issueTotal = stats.errorCount + stats.warningCount;
    var issueBadge = document.getElementById('badgeIssues');
    issueBadge.textContent = issueTotal;
    issueBadge.className = 'tab-badge' + (stats.errorCount ? ' err' : issueTotal ? ' warn' : '');

    document.getElementById('badgeLinks').textContent = stats.codeLinks + stats.docsLinks;
    var diffBadge = document.getElementById('badgeDiff');
    diffBadge.textContent = diff.totalChanges;
    diffBadge.className = 'tab-badge' + (diff.hasChanges ? ' warn' : '');

    var pill = document.getElementById('btnHealthPill');
    var pillText = document.getElementById('draftPillText');
    if (stats.errorCount > 0) {
      pill.className = 'status-pill err';
      pillText.textContent = stats.errorCount + ' err · ' + (diff.hasChanges ? diff.totalChanges + ' mod' : 'saved');
    } else if (diff.hasChanges) {
      pill.className = 'status-pill dirty';
      pillText.textContent = diff.totalChanges + ' change' + (diff.totalChanges === 1 ? '' : 's');
    } else {
      pill.className = 'status-pill';
      pillText.textContent = 'Baseline';
    }
  }

  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      var active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ['map', 'board', 'features', 'decisions', 'graph', 'links', 'sync'].forEach(function (id) {
      var el = document.getElementById('view-' + id);
      if (el) el.hidden = id !== tab;
    });
    renderActiveView();
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.body.classList.toggle('map-mode', tab === 'map');
  }

  // ===== VIEW 0: Bubble Map (default) =====
  var bubbleMap = null;
  function renderMap() {
    if (!window.CinderBubbleMap) return;
    if (!bubbleMap) {
      bubbleMap = window.CinderBubbleMap.mount(document.getElementById('view-map'), {
        M: M,
        esc: esc,
        getData: function () { return state.data; },
        commit: commit,
        toast: toast,
        openConfirm: openConfirm,
        switchTab: switchTab,
        openFeatureModal: function (id) { openFeatureModal(id); },
        openBranchModal: function (id) { openBranchModal(id); },
        openDecisionModal: function (id) { openDecisionModal(id); }
      });
    }
    bubbleMap.render();
  }

  function renderActiveView() {
    if (state.tab === 'map') renderMap();
    else if (state.tab === 'board') renderBoard();
    else if (state.tab === 'features') renderFeatures();
    else if (state.tab === 'decisions') renderDecisions();
    else if (state.tab === 'graph') renderGraph();
    else if (state.tab === 'links') renderLinks();
    else if (state.tab === 'sync') renderSync();
  }

  // ===== VIEW 1: Overview & Phase Board =====
  function renderBoard() {
    var root = document.getElementById('view-board');
    var stats = M.getStats(state.data);
    var fMap = M.getFeatureMap(state.data);
    var allFeats = M.getAllFeatures(state.data);
    var openBlockByFeat = {};
    allFeats.forEach(function (r) { openBlockByFeat[r.feature.id] = r.blockedByOpen; });
    var unassigned = allFeats.filter(function (r) { return r.phases.length === 0; });

    var phases = state.data.phases || [];
    var phaseOptions = function (currentId) {
      return phases.map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === currentId ? ' selected' : '') + '>' + esc(p.id + ' · ' + p.name) + '</option>';
      }).join('');
    };

    var unassignedHtml = '';
    if (unassigned.length && phases.length) {
      unassignedHtml =
        '<div class="banner warn">' +
          '<strong>⚠ ' + unassigned.length + ' unassigned feature' + (unassigned.length === 1 ? '' : 's') + ' (not in any phase)</strong>' +
          '<div class="row-wrap">' +
            unassigned.map(function (r) {
              return '<div class="row" style="gap:4px;">' +
                '<button type="button" class="sm" data-edit-feature="' + esc(r.feature.id) + '">' + esc(r.feature.id + ' ' + r.feature.title) + '</button>' +
                '<button type="button" class="sm mint" data-quick-assign="' + esc(r.feature.id) + '" data-target-phase="' + esc(phases[0].id) + '">+ ' + esc(phases[0].id) + '</button>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>';
    }

    var lanesHtml = phases.map(function (p, pi) {
      var ps = stats.phaseStats[pi];
      var cards = (p.features || []).map(function (fid, fi) {
        var entry = fMap[fid];
        if (!entry) {
          return '<div class="lane-card" style="border-color:rgba(255,107,107,0.5);">' +
            '<div class="lane-card-top">' +
              '<div><span class="badge err">MISSING</span> <strong class="mono">' + esc(fid) + '</strong></div>' +
              '<button type="button" class="icon-btn danger" data-unassign-phase="' + esc(p.id) + '" data-feat="' + esc(fid) + '" title="Remove missing ID">' + ICONS.trash + '</button>' +
            '</div>' +
          '</div>';
        }
        var f = entry.feature;
        var blockers = openBlockByFeat[fid] || [];
        return '<article class="lane-card" draggable="true" data-drag-feat="' + esc(fid) + '" data-drag-phase="' + esc(p.id) + '" data-drag-index="' + fi + '">' +
          '<div class="lane-card-top">' +
            '<div class="stack" style="gap:4px;">' +
              '<div class="row-wrap" style="gap:5px;">' +
                '<span class="badge id-pill">' + esc(fid) + '</span>' +
                '<span class="badge">' + esc(entry.branch.id) + '</span>' +
                (blockers.length ? '<span class="badge blocker" title="Blocked by open decisions: ' + esc(blockers.join(', ')) + '">⚑ ' + blockers.length + '</span>' : '') +
              '</div>' +
              '<div class="lane-card-title">' + esc(f.title) + '</div>' +
              '<div class="row-wrap" style="gap:5px;">' +
                '<span class="badge">' + esc(f.state || '—') + '</span>' +
                (f.priority ? '<span class="badge tag">' + esc(f.priority) + '</span>' : '') +
              '</div>' +
            '</div>' +
            '<button type="button" class="progress-toggle ' + esc(f.progress) + '" data-cycle-progress="' + esc(fid) + '" title="Tap to cycle progress">' + esc(progressLabel(f.progress)) + '</button>' +
          '</div>' +
          '<div class="lane-card-actions">' +
            '<select aria-label="Move ' + esc(fid) + ' to phase" data-move-phase-select="' + esc(fid) + '" data-from-phase="' + esc(p.id) + '">' + phaseOptions(p.id) + '</select>' +
            '<button type="button" class="icon-btn" data-phase-feat-up="' + esc(p.id) + '" data-feat="' + esc(fid) + '" ' + (fi === 0 ? 'disabled' : '') + ' title="Move up" aria-label="Move ' + esc(fid) + ' up">' + ICONS.up + '</button>' +
            '<button type="button" class="icon-btn" data-phase-feat-down="' + esc(p.id) + '" data-feat="' + esc(fid) + '" ' + (fi === p.features.length - 1 ? 'disabled' : '') + ' title="Move down" aria-label="Move ' + esc(fid) + ' down">' + ICONS.down + '</button>' +
            '<button type="button" class="icon-btn" data-edit-feature="' + esc(fid) + '" title="Edit ' + esc(fid) + '" aria-label="Edit ' + esc(fid) + '">' + ICONS.edit + '</button>' +
          '</div>' +
        '</article>';
      }).join('');

      return '<section class="phase-lane" data-drop-phase="' + esc(p.id) + '">' +
        '<div class="lane-header">' +
          '<div class="lane-title-row">' +
            '<div class="row" style="gap:6px;">' +
              '<span class="badge id-pill">' + esc(p.id) + '</span>' +
              '<h3 class="lane-title" title="' + esc(p.name) + '">' + esc(p.name) + '</h3>' +
            '</div>' +
            '<span class="badge">' + ps.done + '/' + ps.total + '</span>' +
          '</div>' +
          '<div class="progress-bar" aria-label="' + esc(p.name) + ' progress">' +
            '<div class="progress-seg-done" style="width:' + ps.pctDone + '%"></div>' +
            '<div class="progress-seg-wip" style="width:' + (ps.total ? Math.round((ps.in_progress / ps.total) * 100) : 0) + '%"></div>' +
          '</div>' +
          '<div class="lane-controls">' +
            '<button type="button" class="icon-btn" data-phase-up="' + esc(p.id) + '" ' + (pi === 0 ? 'disabled' : '') + ' title="Move phase earlier" aria-label="Move phase earlier">' + ICONS.left + '</button>' +
            '<button type="button" class="icon-btn" data-phase-down="' + esc(p.id) + '" ' + (pi === phases.length - 1 ? 'disabled' : '') + ' title="Move phase later" aria-label="Move phase later">' + ICONS.right + '</button>' +
            '<button type="button" class="sm grow" data-edit-phase="' + esc(p.id) + '">' + ICONS.edit + ' Edit</button>' +
          '</div>' +
        '</div>' +
        '<div class="lane-list">' +
          (cards || '<div class="empty-state" style="padding:18px 10px;">No features in this phase yet.</div>') +
        '</div>' +
      '</section>';
    }).join('');

    root.innerHTML =
      '<div class="view-head">' +
        '<div>' +
          '<h1>Overview & Phase Board</h1>' +
          '<p>Move features across phases using dropdowns, Up/Down touch buttons, or drag-and-drop on desktop.</p>' +
        '</div>' +
        '<div class="toolbar">' +
          '<button type="button" id="btnAddPhase">' + ICONS.plus + ' Phase</button>' +
          '<button type="button" class="primary" id="btnQuickNewFeature">' + ICONS.plus + ' Feature</button>' +
        '</div>' +
      '</div>' +

      '<div class="kpi-grid">' +
        '<button type="button" class="kpi-card clickable" data-jump-tab="features"><span class="kpi-label">Features</span><span class="kpi-val">' + stats.totalFeatures + '</span><span class="kpi-sub">' + stats.totalBranches + ' branches</span></button>' +
        '<div class="kpi-card"><span class="kpi-label">✓ Done</span><span class="kpi-val mint">' + stats.done + '</span><span class="kpi-sub">' + stats.pctDone + '% complete</span></div>' +
        '<div class="kpi-card"><span class="kpi-label">◐ In Progress</span><span class="kpi-val ember">' + stats.in_progress + '</span><span class="kpi-sub">' + stats.pctStarted + '% started</span></div>' +
        '<div class="kpi-card"><span class="kpi-label">○ Not Started</span><span class="kpi-val">' + stats.not_started + '</span><span class="kpi-sub">remaining</span></div>' +
        '<button type="button" class="kpi-card clickable" data-jump-tab="decisions"><span class="kpi-label">Open Decisions</span><span class="kpi-val amber">' + stats.openDecisions + '</span><span class="kpi-sub">' + stats.totalDecisions + ' total</span></button>' +
        '<button type="button" class="kpi-card clickable" data-jump-tab="graph"><span class="kpi-label">Validation</span><span class="kpi-val ' + (stats.errorCount || stats.cycleCount ? 'red' : stats.warningCount ? 'amber' : 'mint') + '">' + stats.errorCount + '/' + stats.warningCount + '</span><span class="kpi-sub">' + stats.cycleCount + ' dep cycles</span></button>' +
      '</div>' +

      '<div class="panel">' +
        '<div class="panel-head">' +
          '<h2>Phase Progress</h2>' +
          '<span class="small sub">' + stats.done + ' done · ' + stats.in_progress + ' in progress · ' + stats.not_started + ' not started</span>' +
        '</div>' +
        '<div class="progress-bar" style="height:12px;margin-bottom:12px;">' +
          '<div class="progress-seg-done" style="width:' + stats.pctDone + '%"></div>' +
          '<div class="progress-seg-wip" style="width:' + (stats.totalFeatures ? Math.round((stats.in_progress / stats.totalFeatures) * 100) : 0) + '%"></div>' +
        '</div>' +
        '<div class="phase-bars">' +
          stats.phaseStats.map(function (ps) {
            return '<div class="phase-bar-item">' +
              '<div class="phase-bar-top"><strong title="' + esc(ps.name) + '">' + esc(ps.id + ' · ' + ps.name) + '</strong><span class="mono small">' + ps.pctDone + '%</span></div>' +
              '<div class="progress-bar">' +
                '<div class="progress-seg-done" style="width:' + ps.pctDone + '%"></div>' +
                '<div class="progress-seg-wip" style="width:' + (ps.total ? Math.round((ps.in_progress / ps.total) * 100) : 0) + '%"></div>' +
              '</div>' +
              '<div class="phase-bar-meta"><span>✓ ' + ps.done + ' · ◐ ' + ps.in_progress + '</span><span>' + ps.total + ' items</span></div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +

      unassignedHtml +

      '<div class="board-lanes">' + lanesHtml + '</div>';

    root.querySelector('#btnAddPhase').addEventListener('click', function () { openPhaseModal(null); });
    root.querySelector('#btnQuickNewFeature').addEventListener('click', function () { openFeatureModal(null); });
    root.querySelectorAll('[data-jump-tab]').forEach(function (el) {
      el.addEventListener('click', function () { switchTab(el.dataset.jumpTab); });
    });
    root.querySelectorAll('[data-edit-phase]').forEach(function (el) {
      el.addEventListener('click', function () { openPhaseModal(el.dataset.editPhase); });
    });
    root.querySelectorAll('[data-phase-up]').forEach(function (el) {
      el.addEventListener('click', function () { commit(M.movePhase(state.data, el.dataset.phaseUp, -1), 'Reorder phase'); });
    });
    root.querySelectorAll('[data-phase-down]').forEach(function (el) {
      el.addEventListener('click', function () { commit(M.movePhase(state.data, el.dataset.phaseDown, 1), 'Reorder phase'); });
    });
    root.querySelectorAll('[data-edit-feature]').forEach(function (el) {
      el.addEventListener('click', function () { openFeatureModal(el.dataset.editFeature); });
    });
    root.querySelectorAll('[data-cycle-progress]').forEach(function (el) {
      el.addEventListener('click', function () {
        var fid = el.dataset.cycleProgress;
        var found = M.findFeature(state.data, fid);
        if (!found) return;
        var np = nextProgress(found.feature.progress);
        commit(M.updateFeature(state.data, fid, { progress: np }), 'Toggle progress ' + fid, { toast: fid + ' → ' + np });
      });
    });
    root.querySelectorAll('[data-move-phase-select]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        var fid = sel.dataset.movePhaseSelect;
        var from = sel.dataset.fromPhase;
        var to = sel.value;
        if (from === to) return;
        commit(M.moveFeatureToPhase(state.data, fid, from, to), 'Move ' + fid + ' to ' + to, { toast: 'Moved ' + fid + ' → ' + to });
      });
    });
    root.querySelectorAll('[data-phase-feat-up]').forEach(function (el) {
      el.addEventListener('click', function () {
        commit(M.reorderFeatureInPhase(state.data, el.dataset.phaseFeatUp, el.dataset.feat, -1), 'Reorder ' + el.dataset.feat);
      });
    });
    root.querySelectorAll('[data-phase-feat-down]').forEach(function (el) {
      el.addEventListener('click', function () {
        commit(M.reorderFeatureInPhase(state.data, el.dataset.phaseFeatDown, el.dataset.feat, 1), 'Reorder ' + el.dataset.feat);
      });
    });
    root.querySelectorAll('[data-unassign-phase]').forEach(function (el) {
      el.addEventListener('click', function () {
        commit(M.removeFeatureFromPhase(state.data, el.dataset.unassignPhase, el.dataset.feat), 'Remove missing ID from phase');
      });
    });
    root.querySelectorAll('[data-quick-assign]').forEach(function (el) {
      el.addEventListener('click', function () {
        var fid = el.dataset.quickAssign;
        var pid = el.dataset.targetPhase;
        commit(M.addFeatureToPhase(state.data, pid, fid), 'Assign ' + fid + ' to ' + pid, { toast: 'Assigned ' + fid + ' → ' + pid });
      });
    });

    // Desktop HTML5 drag & drop across and within phase lanes
    root.querySelectorAll('.lane-card[draggable="true"]').forEach(function (card) {
      card.addEventListener('dragstart', function (ev) {
        state.drag = {
          featId: card.dataset.dragFeat,
          fromPhase: card.dataset.dragPhase
        };
        card.classList.add('dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', card.dataset.dragFeat);
        }
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        root.querySelectorAll('.drag-over,.drop-before').forEach(function (x) {
          x.classList.remove('drag-over', 'drop-before');
        });
        state.drag = null;
      });
      card.addEventListener('dragover', function (ev) {
        if (!state.drag) return;
        ev.preventDefault();
        card.classList.add('drop-before');
      });
      card.addEventListener('dragleave', function () {
        card.classList.remove('drop-before');
      });
      card.addEventListener('drop', function (ev) {
        if (!state.drag) return;
        ev.preventDefault();
        ev.stopPropagation();
        card.classList.remove('drop-before');
        var toPhase = card.dataset.dragPhase;
        var toIndex = parseInt(card.dataset.dragIndex, 10);
        var fid = state.drag.featId;
        var fromPhase = state.drag.fromPhase;
        if (fid === card.dataset.dragFeat && fromPhase === toPhase) return;
        commit(M.moveFeatureToPhase(state.data, fid, fromPhase, toPhase, toIndex), 'Move ' + fid + ' to ' + toPhase, { toast: 'Moved ' + fid + ' → ' + toPhase });
      });
    });

    root.querySelectorAll('.phase-lane[data-drop-phase]').forEach(function (lane) {
      lane.addEventListener('dragover', function (ev) {
        if (!state.drag) return;
        ev.preventDefault();
        lane.classList.add('drag-over');
      });
      lane.addEventListener('dragleave', function (ev) {
        if (!lane.contains(ev.relatedTarget)) lane.classList.remove('drag-over');
      });
      lane.addEventListener('drop', function (ev) {
        if (!state.drag) return;
        ev.preventDefault();
        lane.classList.remove('drag-over');
        var toPhase = lane.dataset.dropPhase;
        commit(M.moveFeatureToPhase(state.data, state.drag.featId, state.drag.fromPhase, toPhase), 'Move ' + state.drag.featId + ' to ' + toPhase, { toast: 'Moved ' + state.drag.featId + ' → ' + toPhase });
      });
    });
  }

  // ===== VIEW 2: Features & Branches =====
  function renderFeatures() {
    var root = document.getElementById('view-features');
    var flt = state.filters;
    var filtered = M.filterFeatures(state.data, flt);
    var hasActiveFilter = flt.query || flt.branchId !== 'all' || flt.phaseId !== 'all' || flt.state !== 'all' || flt.progress !== 'all' || flt.blockedOnly || flt.tag !== 'all' || flt.priority !== 'all';

    var byBranch = {};
    filtered.forEach(function (row) {
      if (!byBranch[row.branch.id]) byBranch[row.branch.id] = [];
      byBranch[row.branch.id].push(row);
    });

    var states = M.getAllStates(state.data);
    var tags = M.getAllTags(state.data);
    var priorities = M.getAllPriorities(state.data);
    var branches = state.data.branches || [];
    var phases = state.data.phases || [];

    var branchHtml = branches.map(function (b, bi) {
      var rows = byBranch[b.id] || [];
      if (hasActiveFilter && rows.length === 0 && flt.branchId !== b.id) return '';
      var isOpen = hasActiveFilter || !!state.openBranches[b.id];
      var done = (b.features || []).filter(function (f) { return f.progress === 'done'; }).length;
      var wip = (b.features || []).filter(function (f) { return f.progress === 'in_progress'; }).length;

      var featsHtml = rows.map(function (r) {
        var f = r.feature;
        var fi = r.featureIndex;
        var bCount = (b.features || []).length;
        var codeCount = (state.data.code && state.data.code[f.id] ? state.data.code[f.id].length : 0);
        var docsCount = (state.data.docs && state.data.docs[f.id] ? state.data.docs[f.id].length : 0);
        var tagChips = Array.isArray(f.tags) ? f.tags.map(function (t) { return '<span class="badge tag">#' + esc(t) + '</span>'; }).join('') : '';

        return '<article class="feature-row">' +
          '<div class="feature-row-head">' +
            '<div class="stack" style="gap:5px;flex:1 1 220px;">' +
              '<div class="row-wrap" style="gap:5px;">' +
                '<span class="badge id-pill">' + esc(f.id) + '</span>' +
                '<span class="badge">' + esc(f.state || '—') + '</span>' +
                r.phases.map(function (pid) { return '<span class="badge">' + esc(pid) + '</span>'; }).join('') +
                (r.blockedByOpen.length ? '<span class="badge blocker">⚑ Blocked: ' + esc(r.blockedByOpen.join(', ')) + '</span>' : '') +
                (f.priority ? '<span class="badge tag">' + esc(f.priority) + '</span>' : '') +
                (f.owner ? '<span class="badge">@' + esc(f.owner) + '</span>' : '') +
                tagChips +
              '</div>' +
              '<div class="feature-title">' + esc(f.title) + '</div>' +
            '</div>' +
            '<button type="button" class="progress-toggle ' + esc(f.progress) + '" data-cycle-progress="' + esc(f.id) + '">' + esc(progressLabel(f.progress)) + '</button>' +
          '</div>' +
          (f.detail ? '<p class="feature-detail">' + esc(f.detail) + '</p>' : '') +
          '<div class="feature-foot">' +
            '<div class="row-wrap small muted" style="gap:8px;">' +
              (codeCount ? '<span>' + codeCount + ' code</span>' : '') +
              (docsCount ? '<span>' + docsCount + ' doc' + (docsCount === 1 ? '' : 's') + '</span>' : '') +
              (f.notes ? '<span>Has notes</span>' : '') +
            '</div>' +
            '<div class="row-wrap" style="gap:6px;">' +
              '<button type="button" class="icon-btn" data-feat-up="' + esc(f.id) + '" data-branch="' + esc(b.id) + '" ' + (fi === 0 ? 'disabled' : '') + ' title="Move up" aria-label="Move up">' + ICONS.up + '</button>' +
              '<button type="button" class="icon-btn" data-feat-down="' + esc(f.id) + '" data-branch="' + esc(b.id) + '" ' + (fi === bCount - 1 ? 'disabled' : '') + ' title="Move down" aria-label="Move down">' + ICONS.down + '</button>' +
              '<button type="button" class="sm" data-edit-feature="' + esc(f.id) + '">' + ICONS.edit + ' Edit</button>' +
              '<button type="button" class="icon-btn danger" data-delete-feature="' + esc(f.id) + '" title="Delete feature" aria-label="Delete feature">' + ICONS.trash + '</button>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('');

      return '<details class="branch-card" data-branch-toggle="' + esc(b.id) + '"' + (isOpen ? ' open' : '') + '>' +
        '<summary class="branch-summary">' +
          '<div class="branch-summary-left">' +
            '<span class="badge id-pill">' + esc(b.id) + '</span>' +
            '<span class="branch-name">' + esc(b.name) + '</span>' +
            '<span class="badge done">✓ ' + done + '</span>' +
            '<span class="badge in_progress">◐ ' + wip + '</span>' +
            '<span class="badge">' + (hasActiveFilter ? rows.length + '/' : '') + (b.features || []).length + '</span>' +
          '</div>' +
          '<div class="row-wrap" style="gap:6px;" data-stop-summary>' +
            '<button type="button" class="icon-btn" data-branch-up="' + esc(b.id) + '" ' + (bi === 0 ? 'disabled' : '') + ' title="Move branch up" aria-label="Move branch up">' + ICONS.up + '</button>' +
            '<button type="button" class="icon-btn" data-branch-down="' + esc(b.id) + '" ' + (bi === branches.length - 1 ? 'disabled' : '') + ' title="Move branch down" aria-label="Move branch down">' + ICONS.down + '</button>' +
            '<button type="button" class="sm" data-add-feat-branch="' + esc(b.id) + '">' + ICONS.plus + ' Feature</button>' +
            '<button type="button" class="icon-btn" data-edit-branch="' + esc(b.id) + '" title="Edit branch" aria-label="Edit branch">' + ICONS.edit + '</button>' +
          '</div>' +
        '</summary>' +
        '<div class="branch-body">' +
          (featsHtml || '<div class="empty-state" style="padding:18px 12px;">No features in this branch' + (hasActiveFilter ? ' matching filters' : '') + '.</div>') +
        '</div>' +
      '</details>';
    }).join('');

    root.innerHTML =
      '<div class="view-head">' +
        '<div>' +
          '<h1>Features & Branches</h1>' +
          '<p>Showing ' + filtered.length + ' of ' + M.getAllFeatures(state.data).length + ' features across ' + branches.length + ' branches. Edit any field, custom tags, or rename IDs with automatic cascade.</p>' +
        '</div>' +
        '<div class="toolbar">' +
          '<button type="button" id="btnExpandAll">Expand all</button>' +
          '<button type="button" id="btnCollapseAll">Collapse all</button>' +
          '<button type="button" id="btnAddBranch">' + ICONS.plus + ' Branch</button>' +
          '<button type="button" class="primary" id="btnAddFeature">' + ICONS.plus + ' Feature</button>' +
        '</div>' +
      '</div>' +

      '<div class="panel stack">' +
        '<div class="filter-grid">' +
          '<div class="field search-field"><label for="fltQuery">Search</label><input id="fltQuery" type="search" placeholder="ID, title, detail, notes, tag, file path…" value="' + esc(flt.query) + '"></div>' +
          '<div class="field"><label for="fltBranch">Branch</label><select id="fltBranch"><option value="all">All branches</option>' +
            branches.map(function (b) { return '<option value="' + esc(b.id) + '"' + (flt.branchId === b.id ? ' selected' : '') + '>' + esc(b.id + ' · ' + b.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="fltPhase">Phase</label><select id="fltPhase"><option value="all">All phases</option><option value="__unassigned__"' + (flt.phaseId === '__unassigned__' ? ' selected' : '') + '>Unassigned</option>' +
            phases.map(function (p) { return '<option value="' + esc(p.id) + '"' + (flt.phaseId === p.id ? ' selected' : '') + '>' + esc(p.id + ' · ' + p.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="fltState">Design state</label><select id="fltState"><option value="all">All states</option>' +
            states.map(function (s) { return '<option value="' + esc(s) + '"' + (flt.state === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="fltProgress">Progress</label><select id="fltProgress">' +
            ['all', 'not_started', 'in_progress', 'done'].map(function (p) { return '<option value="' + esc(p) + '"' + (flt.progress === p ? ' selected' : '') + '>' + esc(p === 'all' ? 'All progress' : p) + '</option>'; }).join('') +
          '</select></div>' +
        '</div>' +
        '<div class="row-wrap">' +
          '<label class="check-pill"><input type="checkbox" id="fltBlocked"' + (flt.blockedOnly ? ' checked' : '') + '> Blocked by open decision</label>' +
          (tags.length ? '<select id="fltTag" style="width:auto;min-width:140px;" aria-label="Filter by tag"><option value="all">All tags</option>' + tags.map(function (t) { return '<option value="' + esc(t) + '"' + (flt.tag === t ? ' selected' : '') + '>#' + esc(t) + '</option>'; }).join('') + '</select>' : '') +
          (priorities.length ? '<select id="fltPriority" style="width:auto;min-width:140px;" aria-label="Filter by priority"><option value="all">All priorities</option>' + priorities.map(function (p) { return '<option value="' + esc(p) + '"' + (flt.priority === p ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' : '') +
          (hasActiveFilter ? '<button type="button" class="sm ghost" id="btnClearFilters">' + ICONS.x + ' Clear filters</button>' : '') +
        '</div>' +
      '</div>' +

      '<div class="stack">' + (branchHtml || '<div class="empty-state">No branches or features match your filters.</div>') + '</div>';

    // Bind filters
    var qInput = root.querySelector('#fltQuery');
    qInput.addEventListener('input', function () {
      state.filters.query = qInput.value;
      var pos = qInput.selectionStart;
      renderFeatures();
      var nextQ = root.querySelector('#fltQuery');
      if (nextQ) { nextQ.focus(); try { nextQ.setSelectionRange(pos, pos); } catch (e) {} }
    });
    root.querySelector('#fltBranch').addEventListener('change', function (e) { state.filters.branchId = e.target.value; renderFeatures(); });
    root.querySelector('#fltPhase').addEventListener('change', function (e) { state.filters.phaseId = e.target.value; renderFeatures(); });
    root.querySelector('#fltState').addEventListener('change', function (e) { state.filters.state = e.target.value; renderFeatures(); });
    root.querySelector('#fltProgress').addEventListener('change', function (e) { state.filters.progress = e.target.value; renderFeatures(); });
    root.querySelector('#fltBlocked').addEventListener('change', function (e) { state.filters.blockedOnly = e.target.checked; renderFeatures(); });
    var tagSel = root.querySelector('#fltTag');
    if (tagSel) tagSel.addEventListener('change', function (e) { state.filters.tag = e.target.value; renderFeatures(); });
    var priSel = root.querySelector('#fltPriority');
    if (priSel) priSel.addEventListener('change', function (e) { state.filters.priority = e.target.value; renderFeatures(); });
    var clrBtn = root.querySelector('#btnClearFilters');
    if (clrBtn) clrBtn.addEventListener('click', function () {
      state.filters = { query: '', branchId: 'all', phaseId: 'all', state: 'all', progress: 'all', blockedOnly: false, tag: 'all', priority: 'all' };
      renderFeatures();
    });

    root.querySelector('#btnAddBranch').addEventListener('click', function () { openBranchModal(null); });
    root.querySelector('#btnAddFeature').addEventListener('click', function () { openFeatureModal(null); });
    root.querySelector('#btnExpandAll').addEventListener('click', function () {
      (state.data.branches || []).forEach(function (b) { state.openBranches[b.id] = true; });
      renderFeatures();
    });
    root.querySelector('#btnCollapseAll').addEventListener('click', function () {
      state.openBranches = {};
      renderFeatures();
    });

    root.querySelectorAll('details[data-branch-toggle]').forEach(function (det) {
      det.addEventListener('toggle', function () {
        if (!hasActiveFilter) state.openBranches[det.dataset.branchToggle] = det.open;
      });
    });
    root.querySelectorAll('[data-stop-summary] button').forEach(function (btn) {
      btn.addEventListener('click', function (ev) { ev.stopPropagation(); ev.preventDefault(); });
    });
    root.querySelectorAll('[data-branch-up]').forEach(function (el) {
      el.addEventListener('click', function () { commit(M.moveBranch(state.data, el.dataset.branchUp, -1), 'Reorder branch'); });
    });
    root.querySelectorAll('[data-branch-down]').forEach(function (el) {
      el.addEventListener('click', function () { commit(M.moveBranch(state.data, el.dataset.branchDown, 1), 'Reorder branch'); });
    });
    root.querySelectorAll('[data-edit-branch]').forEach(function (el) {
      el.addEventListener('click', function () { openBranchModal(el.dataset.editBranch); });
    });
    root.querySelectorAll('[data-add-feat-branch]').forEach(function (el) {
      el.addEventListener('click', function () { openFeatureModal(null, el.dataset.addFeatBranch); });
    });
    root.querySelectorAll('[data-edit-feature]').forEach(function (el) {
      el.addEventListener('click', function () { openFeatureModal(el.dataset.editFeature); });
    });
    root.querySelectorAll('[data-feat-up]').forEach(function (el) {
      el.addEventListener('click', function () { commit(M.reorderFeatureInBranch(state.data, el.dataset.branch, el.dataset.featUp, -1), 'Reorder feature'); });
    });
    root.querySelectorAll('[data-feat-down]').forEach(function (el) {
      el.addEventListener('click', function () { commit(M.reorderFeatureInBranch(state.data, el.dataset.branch, el.dataset.featDown, 1), 'Reorder feature'); });
    });
    root.querySelectorAll('[data-cycle-progress]').forEach(function (el) {
      el.addEventListener('click', function () {
        var fid = el.dataset.cycleProgress;
        var found = M.findFeature(state.data, fid);
        if (!found) return;
        var np = nextProgress(found.feature.progress);
        commit(M.updateFeature(state.data, fid, { progress: np }), 'Toggle progress ' + fid, { toast: fid + ' → ' + np });
      });
    });
    root.querySelectorAll('[data-delete-feature]').forEach(function (el) {
      el.addEventListener('click', function () {
        var fid = el.dataset.deleteFeature;
        var refs = M.countFeatureReferences(state.data, fid);
        openConfirm(
          'Delete feature ' + fid + '?',
          'Removes "' + fid + '" and cleans ' + refs.total + ' reference(s) across phases, decisions, depends, flow, code & docs.',
          'Delete feature',
          function () {
            commit(M.deleteFeature(state.data, fid, { cleanRefs: true }), 'Delete feature ' + fid, { toast: 'Deleted ' + fid });
          },
          true
        );
      });
    });
  }

  // ===== VIEW 3: Decisions =====
  function renderDecisions() {
    var root = document.getElementById('view-decisions');
    var fMap = M.getFeatureMap(state.data);
    var statuses = M.getAllDecisionStatuses(state.data);
    var q = state.decFilter.query.trim().toLowerCase();
    var stFlt = state.decFilter.status;

    var list = (state.data.decisions || []).filter(function (d) {
      if (stFlt !== 'all' && d.status !== stFlt) return false;
      if (q) {
        var hay = [d.id, d.name, d.status, (d.blocks || []).join(' ')].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var cardsHtml = list.map(function (d) {
      var blocksHtml = (d.blocks || []).map(function (fid) {
        var entry = fMap[fid];
        if (!entry) {
          return '<span class="badge err">' + esc(fid) + ' (missing)</span>';
        }
        return '<button type="button" class="chip-btn" data-jump-feature="' + esc(fid) + '" title="Jump to ' + esc(fid) + '">' +
          '<span class="mono" style="color:#ffd3c2;">' + esc(fid) + '</span> ' + esc(entry.feature.title) +
          ' <span class="badge ' + esc(entry.feature.progress) + '">' + esc(progressLabel(entry.feature.progress)) + '</span>' +
        '</button>';
      }).join('');

      return '<article class="decision-card">' +
        '<div class="row-wrap" style="justify-content:space-between;">' +
          '<div class="row-wrap" style="gap:6px;">' +
            '<span class="badge id-pill">' + esc(d.id) + '</span>' +
            '<span class="badge ' + esc(statusClass(d.status)) + '">' + esc(d.status) + '</span>' +
          '</div>' +
          '<div class="row-wrap" style="gap:6px;">' +
            '<select style="width:auto;min-width:128px;" aria-label="Status for ' + esc(d.id) + '" data-dec-status="' + esc(d.id) + '">' +
              statuses.map(function (s) { return '<option value="' + esc(s) + '"' + (d.status === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
            '</select>' +
            '<button type="button" class="sm" data-edit-dec="' + esc(d.id) + '">' + ICONS.edit + ' Edit</button>' +
            '<button type="button" class="icon-btn danger" data-del-dec="' + esc(d.id) + '" aria-label="Delete ' + esc(d.id) + '">' + ICONS.trash + '</button>' +
          '</div>' +
        '</div>' +
        '<h3 style="font-size:18px;">' + esc(d.name) + '</h3>' +
        '<div class="stack" style="gap:6px;">' +
          '<span class="small sub">Blocks (' + (d.blocks || []).length + ' feature' + ((d.blocks || []).length === 1 ? '' : 's') + '):</span>' +
          '<div class="row-wrap">' + (blocksHtml || '<span class="small muted">No blocked features linked yet.</span>') + '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    root.innerHTML =
      '<div class="view-head">' +
        '<div>' +
          '<h1>Decisions</h1>' +
          '<p>Track open, decided, deferred, or custom decisions and inspect reverse links to every blocked feature.</p>' +
        '</div>' +
        '<div class="toolbar">' +
          '<button type="button" class="primary" id="btnAddDecision">' + ICONS.plus + ' Decision</button>' +
        '</div>' +
      '</div>' +
      '<div class="panel row-wrap">' +
        '<div class="field grow" style="min-width:190px;"><label for="decQuery">Search</label><input id="decQuery" type="search" placeholder="Decision ID, title, or feature ID…" value="' + esc(state.decFilter.query) + '"></div>' +
        '<div class="field" style="min-width:150px;"><label for="decStatusFlt">Status</label><select id="decStatusFlt"><option value="all">All statuses</option>' +
          statuses.map(function (s) { return '<option value="' + esc(s) + '"' + (stFlt === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
        '</select></div>' +
      '</div>' +
      '<div class="stack">' + (cardsHtml || '<div class="empty-state">No decisions match your filter.</div>') + '</div>';

    var dq = root.querySelector('#decQuery');
    dq.addEventListener('input', function () {
      state.decFilter.query = dq.value;
      var pos = dq.selectionStart;
      renderDecisions();
      var next = root.querySelector('#decQuery');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (e) {} }
    });
    root.querySelector('#decStatusFlt').addEventListener('change', function (e) { state.decFilter.status = e.target.value; renderDecisions(); });
    root.querySelector('#btnAddDecision').addEventListener('click', function () { openDecisionModal(null); });
    root.querySelectorAll('[data-edit-dec]').forEach(function (el) {
      el.addEventListener('click', function () { openDecisionModal(el.dataset.editDec); });
    });
    root.querySelectorAll('[data-dec-status]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        commit(M.updateDecision(state.data, sel.dataset.decStatus, { status: sel.value }), 'Update decision status', { toast: sel.dataset.decStatus + ' → ' + sel.value });
      });
    });
    root.querySelectorAll('[data-del-dec]').forEach(function (el) {
      el.addEventListener('click', function () {
        var did = el.dataset.delDec;
        openConfirm('Delete decision ' + did + '?', 'Removes this decision from roadmap/project.json.', 'Delete', function () {
          commit(M.deleteDecision(state.data, did), 'Delete decision ' + did, { toast: 'Deleted ' + did });
        }, true);
      });
    });
    root.querySelectorAll('[data-jump-feature]').forEach(function (el) {
      el.addEventListener('click', function () { openFeatureModal(el.dataset.jumpFeature); });
    });
  }

  // ===== Inline SVG Graph Builder =====
  function buildFlowSvg(data, val, selectedId) {
    var bMap = M.getBranchMap(data);
    var fMap = M.getFeatureMap(data);
    var edges = data.flow || [];
    var cycleSet = M.getCycleEdgeSet(val.flowCycles);

    var nodeIds = (data.branches || []).map(function (b) { return b.id; });
    edges.forEach(function (e) {
      if (nodeIds.indexOf(e[0]) === -1) nodeIds.push(e[0]);
      if (nodeIds.indexOf(e[1]) === -1) nodeIds.push(e[1]);
    });

    if (!nodeIds.length) {
      return '<div class="empty-state">No branches or flow edges to preview.</div>';
    }

    var n = nodeIds.length;
    var rx = Math.max(190, n * 24);
    var ry = Math.max(140, n * 18);
    var cx = rx + 110;
    var cy = ry + 70;
    var W = cx * 2;
    var H = cy * 2;
    var nodeW = 128;
    var nodeH = 44;

    var pos = {};
    nodeIds.forEach(function (id, idx) {
      var ang = (-Math.PI / 2) + (idx * 2 * Math.PI) / n;
      pos[id] = { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) };
    });

    var edgeSvg = edges.map(function (e) {
      var p1 = pos[e[0]];
      var p2 = pos[e[1]];
      if (!p1 || !p2) return '';
      var isSel = selectedId && (e[0] === selectedId || e[1] === selectedId);
      var isAdv = (!bMap[e[0]] && fMap[e[0]]) || (!bMap[e[1]] && fMap[e[1]]);
      var isMissing = (!bMap[e[0]] && !fMap[e[0]]) || (!bMap[e[1]] && !fMap[e[1]]);
      var isCyc = !!cycleSet[e[0] + '\u2192' + e[1]];
      var stroke = isMissing ? '#ff6b6b' : isAdv ? '#ffbe5c' : isSel ? '#70e6c3' : isCyc ? '#ff8053' : '#4a647a';
      var sw = isSel || isMissing || isAdv ? 2.4 : 1.5;
      var op = selectedId && !isSel ? 0.25 : 0.88;
      var marker = isMissing ? 'url(#arr-err)' : isAdv ? 'url(#arr-warn)' : isSel ? 'url(#arr-mint)' : isCyc ? 'url(#arr-ember)' : 'url(#arr-std)';
      var mx = (p1.x + p2.x) / 2;
      var my = (p1.y + p2.y) / 2;
      var qx = mx + (cx - mx) * 0.25;
      var qy = my + (cy - my) * 0.25;
      return '<path d="M' + p1.x.toFixed(1) + ',' + p1.y.toFixed(1) + ' Q' + qx.toFixed(1) + ',' + qy.toFixed(1) + ' ' + p2.x.toFixed(1) + ',' + p2.y.toFixed(1) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '" opacity="' + op + '" marker-end="' + marker + '"/>';
    }).join('');

    var nodeSvg = nodeIds.map(function (id) {
      var p = pos[id];
      var b = bMap[id];
      var isFeat = !b && !!fMap[id];
      var isMiss = !b && !isFeat;
      var isSel = selectedId === id;
      var label = b ? b.name : (isFeat ? 'FEAT: ' + fMap[id].feature.title : 'UNKNOWN');
      if (label.length > 16) label = label.slice(0, 15) + '…';
      var fill = isSel ? '#243b4d' : isMiss ? '#2b1619' : isFeat ? '#2b2415' : '#16222c';
      var stroke = isSel ? '#70e6c3' : isMiss ? '#ff6b6b' : isFeat ? '#ffbe5c' : '#354a5c';
      return '<g class="graph-node" data-svg-node="' + esc(id) + '" transform="translate(' + (p.x - nodeW / 2).toFixed(1) + ',' + (p.y - nodeH / 2).toFixed(1) + ')">' +
        '<rect width="' + nodeW + '" height="' + nodeH + '" rx="8" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (isSel ? 2.4 : 1.5) + '"/>' +
        '<text x="10" y="17" fill="' + (isMiss ? '#ff9c9c' : isFeat ? '#ffbe5c' : '#ff8053') + '" font-family="ui-monospace,monospace" font-size="11" font-weight="700">' + esc(id) + (isFeat ? ' ⚠' : isMiss ? ' ✕' : '') + '</text>' +
        '<text x="10" y="33" fill="#eef3f7" font-family="Inter,sans-serif" font-size="11.5" font-weight="600">' + esc(label) + '</text>' +
      '</g>';
    }).join('');

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + Math.round(W * state.graph.zoom) + '" height="' + Math.round(H * state.graph.zoom) + '" role="img" aria-label="Branch flow graph">' +
      '<defs>' +
        '<marker id="arr-std" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#4a647a"/></marker>' +
        '<marker id="arr-mint" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#70e6c3"/></marker>' +
        '<marker id="arr-ember" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#ff8053"/></marker>' +
        '<marker id="arr-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#ffbe5c"/></marker>' +
        '<marker id="arr-err" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#ff6b6b"/></marker>' +
      '</defs>' +
      edgeSvg + nodeSvg +
    '</svg>';
  }

  function buildDependsSvg(data, val, opts) {
    var fMap = M.getFeatureMap(data);
    var allEdges = data.depends || [];
    var cycleSet = M.getCycleEdgeSet(val.cycles);

    var filteredEdges = allEdges.filter(function (e) {
      if (opts.focusNode) {
        return e[0] === opts.focusNode || e[1] === opts.focusNode;
      }
      if (opts.branchFilter && opts.branchFilter !== 'all') {
        var b0 = fMap[e[0]] ? fMap[e[0]].branch.id : '';
        var b1 = fMap[e[1]] ? fMap[e[1]].branch.id : '';
        return b0 === opts.branchFilter || b1 === opts.branchFilter;
      }
      return true;
    });

    if (!filteredEdges.length) {
      return '<div class="empty-state">No dependency edges match the current view filter.</div>';
    }

    var nodeSet = {};
    var nodes = [];
    var indeg = {};
    var adj = {};

    filteredEdges.forEach(function (e) {
      [e[0], e[1]].forEach(function (id) {
        if (!nodeSet[id]) {
          nodeSet[id] = true;
          nodes.push(id);
          indeg[id] = 0;
          adj[id] = [];
        }
      });
      if (adj[e[0]].indexOf(e[1]) === -1) {
        adj[e[0]].push(e[1]);
        indeg[e[1]]++;
      }
    });

    // Kahn topological layering for acyclic nodes; cyclic leftovers go in rightmost column
    var layer = {};
    var queue = nodes.filter(function (id) { return indeg[id] === 0; }).sort();
    queue.forEach(function (id) { layer[id] = 0; });
    var head = 0;
    while (head < queue.length) {
      var u = queue[head++];
      (adj[u] || []).forEach(function (v) {
        layer[v] = Math.max(layer[v] || 0, (layer[u] || 0) + 1);
        indeg[v]--;
        if (indeg[v] === 0) queue.push(v);
      });
    }
    var maxLayer = 0;
    nodes.forEach(function (id) { if (layer[id] !== undefined && layer[id] > maxLayer) maxLayer = layer[id]; });
    nodes.forEach(function (id) { if (layer[id] === undefined) layer[id] = maxLayer + 1; });

    var cols = {};
    nodes.forEach(function (id) {
      var c = layer[id];
      if (!cols[c]) cols[c] = [];
      cols[c].push(id);
    });
    var colKeys = Object.keys(cols).map(Number).sort(function (a, b) { return a - b; });
    colKeys.forEach(function (c) { cols[c].sort(); });

    var nodeW = 148;
    var nodeH = 42;
    var gapX = 58;
    var gapY = 14;
    var padX = 26;
    var padY = 26;

    var maxRows = 1;
    colKeys.forEach(function (c) { if (cols[c].length > maxRows) maxRows = cols[c].length; });

    var W = Math.max(360, padX * 2 + colKeys.length * nodeW + Math.max(0, colKeys.length - 1) * gapX);
    var H = Math.max(240, padY * 2 + maxRows * nodeH + Math.max(0, maxRows - 1) * gapY);

    var pos = {};
    colKeys.forEach(function (c, ci) {
      var list = cols[c];
      var colH = list.length * nodeH + (list.length - 1) * gapY;
      var startY = (H - colH) / 2;
      var x = padX + ci * (nodeW + gapX);
      list.forEach(function (id, ri) {
        pos[id] = { x: x, y: startY + ri * (nodeH + gapY) };
      });
    });

    var sel = opts.selectedNode;
    var edgeSvg = filteredEdges.map(function (e) {
      var p1 = pos[e[0]];
      var p2 = pos[e[1]];
      if (!p1 || !p2) return '';
      var isCyc = !!cycleSet[e[0] + '\u2192' + e[1]];
      var isMiss = !fMap[e[0]] || !fMap[e[1]];
      var isSel = sel && (e[0] === sel || e[1] === sel);
      var stroke = isCyc || isMiss ? '#ff6b6b' : isSel ? '#70e6c3' : '#4a647a';
      var marker = isCyc || isMiss ? 'url(#dep-err)' : isSel ? 'url(#dep-mint)' : 'url(#dep-std)';
      var op = sel && !isSel ? 0.22 : 0.9;
      var x1 = p1.x + nodeW;
      var y1 = p1.y + nodeH / 2;
      var x2 = p2.x;
      var y2 = p2.y + nodeH / 2;
      if (e[0] === e[1]) {
        return '<path d="M' + (p1.x + nodeW) + ',' + (p1.y + 12) + ' C' + (p1.x + nodeW + 34) + ',' + (p1.y - 16) + ' ' + (p1.x + nodeW + 34) + ',' + (p1.y + nodeH + 16) + ' ' + (p1.x + nodeW) + ',' + (p1.y + nodeH - 12) + '" fill="none" stroke="#ff6b6b" stroke-width="2.2" marker-end="url(#dep-err)"/>';
      }
      if (p2.x <= p1.x) {
        // Back-edge curve (cycle or reverse layout)
        var midX = (p1.x + p2.x) / 2;
        var arcY = Math.min(p1.y, p2.y) - 34;
        return '<path d="M' + (p1.x + nodeW / 2) + ',' + p1.y + ' Q' + midX + ',' + arcY + ' ' + (p2.x + nodeW / 2) + ',' + p2.y + '" fill="none" stroke="' + stroke + '" stroke-width="' + (isCyc ? 2.4 : 1.7) + '" stroke-dasharray="5 3" opacity="' + op + '" marker-end="' + marker + '"/>';
      }
      var cx1 = x1 + Math.max(24, (x2 - x1) * 0.45);
      var cx2 = x2 - Math.max(24, (x2 - x1) * 0.45);
      return '<path d="M' + x1 + ',' + y1 + ' C' + cx1 + ',' + y1 + ' ' + cx2 + ',' + y2 + ' ' + x2 + ',' + y2 + '" fill="none" stroke="' + stroke + '" stroke-width="' + (isCyc || isSel ? 2.3 : 1.4) + '" opacity="' + op + '" marker-end="' + marker + '"/>';
    }).join('');

    var nodeSvg = nodes.map(function (id) {
      var p = pos[id];
      var entry = fMap[id];
      var isMiss = !entry;
      var isSel = sel === id;
      var title = entry ? entry.feature.title : 'MISSING FEATURE';
      if (title.length > 18) title = title.slice(0, 17) + '…';
      var prog = entry ? entry.feature.progress : '';
      var fill = isSel ? '#243b4d' : isMiss ? '#2b1619' : prog === 'done' ? '#122624' : '#16222c';
      var stroke = isSel ? '#70e6c3' : isMiss ? '#ff6b6b' : prog === 'in_progress' ? '#ff8053' : prog === 'done' ? '#70e6c3' : '#354a5c';
      return '<g class="graph-node" data-svg-node="' + esc(id) + '" transform="translate(' + p.x + ',' + p.y + ')">' +
        '<rect width="' + nodeW + '" height="' + nodeH + '" rx="7" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (isSel ? 2.4 : 1.4) + '"/>' +
        '<text x="9" y="16" fill="' + (isMiss ? '#ff9c9c' : '#ff8053') + '" font-family="ui-monospace,monospace" font-size="10.8" font-weight="700">' + esc(id) + (isMiss ? ' ✕' : '') + '</text>' +
        '<text x="9" y="32" fill="#eef3f7" font-family="Inter,sans-serif" font-size="11" font-weight="600">' + esc(title) + '</text>' +
      '</g>';
    }).join('');

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + Math.round(W * state.graph.zoom) + '" height="' + Math.round(H * state.graph.zoom) + '" role="img" aria-label="Feature dependency graph">' +
      '<defs>' +
        '<marker id="dep-std" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#4a647a"/></marker>' +
        '<marker id="dep-mint" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#70e6c3"/></marker>' +
        '<marker id="dep-err" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#ff6b6b"/></marker>' +
      '</defs>' +
      edgeSvg + nodeSvg +
    '</svg>';
  }

  // ===== VIEW 4: Dependencies & Flow =====
  function renderGraph() {
    var root = document.getElementById('view-graph');
    var val = M.validate(state.data);
    var isFlow = state.graph.mode === 'flow';
    var fMap = M.getFeatureMap(state.data);
    var bMap = M.getBranchMap(state.data);
    var allFeats = M.getAllFeatures(state.data);
    var branches = state.data.branches || [];
    var edges = isFlow ? (state.data.flow || []) : (state.data.depends || []);
    var cycleSet = M.getCycleEdgeSet(isFlow ? val.flowCycles : val.cycles);
    var eq = state.graph.edgeQuery.trim().toLowerCase();

    var validationHtml = '';
    if (val.errors.length === 0 && val.warnings.length === 0) {
      validationHtml = '<div class="banner ok"><strong>✓ Graph & references are valid</strong><span class="small sub">No orphan IDs, no dependency cycles, and no flow advisories.</span></div>';
    } else {
      var issueItems = val.errors.concat(val.warnings).map(function (it) {
        return '<div class="issue-item ' + esc(it.severity) + '">' +
          '<span class="badge ' + (it.severity === 'error' ? 'err' : 'open') + '">' + (it.severity === 'error' ? 'ERR' : 'WARN') + '</span>' +
          '<div class="grow"><strong>' + esc(it.code) + '</strong>: ' + esc(it.message) + '</div>' +
        '</div>';
      }).join('');
      validationHtml =
        '<div class="banner ' + (val.errors.length ? 'err' : 'warn') + '">' +
          '<strong>' + (val.errors.length ? '✕ ' + val.errors.length + ' error(s) · ' : '✓ 0 errors · ') + val.warnings.length + ' advisory warning(s) · ' + val.cycles.length + ' depends cycle(s)</strong>' +
          '<div class="issue-list">' + issueItems + '</div>' +
        '</div>';
    }

    var idDatalistOpts = isFlow
      ? branches.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + ' (branch)</option>'; }).join('') +
        allFeats.map(function (r) { return '<option value="' + esc(r.feature.id) + '">' + esc(r.feature.title) + ' (feature — advisory)</option>'; }).join('')
      : allFeats.map(function (r) { return '<option value="' + esc(r.feature.id) + '">' + esc(r.feature.title) + '</option>'; }).join('');

    var filteredEdgeEntries = edges.map(function (e, idx) {
      return { edge: e, index: idx };
    }).filter(function (item) {
      if (!eq) return true;
      var a = item.edge[0];
      var b = item.edge[1];
      var aName = isFlow ? (bMap[a] ? bMap[a].name : fMap[a] ? fMap[a].feature.title : '') : (fMap[a] ? fMap[a].feature.title : '');
      var bName = isFlow ? (bMap[b] ? bMap[b].name : fMap[b] ? fMap[b].feature.title : '') : (fMap[b] ? fMap[b].feature.title : '');
      return (a + ' ' + b + ' ' + aName + ' ' + bName).toLowerCase().indexOf(eq) !== -1;
    });

    var edgeRowsHtml = filteredEdgeEntries.map(function (item) {
      var e = item.edge;
      var a = e[0];
      var b = e[1];
      var isCyc = !!cycleSet[a + '\u2192' + b];
      var isAdv = isFlow && ((!bMap[a] && fMap[a]) || (!bMap[b] && fMap[b]));
      var isMiss = isFlow ? ((!bMap[a] && !fMap[a]) || (!bMap[b] && !fMap[b])) : (!fMap[a] || !fMap[b]);
      var labelOf = function (id) {
        if (isFlow) return bMap[id] ? bMap[id].name : (fMap[id] ? fMap[id].feature.title + ' [feature!]' : 'MISSING');
        return fMap[id] ? fMap[id].feature.title : 'MISSING';
      };
      return '<div class="edge-row ' + (isMiss || (!isFlow && isCyc) ? 'cycle' : (isAdv || (isFlow && isCyc)) ? 'advisory' : '') + '">' +
        '<div class="row-wrap" style="gap:6px;">' +
          '<span class="badge id-pill">' + esc(a) + '</span>' +
          '<span class="small sub">' + esc(labelOf(a)) + '</span>' +
          '<span class="mono" style="color:var(--ember);">→</span>' +
          '<span class="badge id-pill">' + esc(b) + '</span>' +
          '<span class="small sub">' + esc(labelOf(b)) + '</span>' +
          (isCyc ? '<span class="badge ' + (isFlow ? 'open' : 'err') + '">' + (isFlow ? 'LOOP' : 'CYCLE') + '</span>' : '') +
          (isAdv ? '<span class="badge open">FEATURE ID IN FLOW</span>' : '') +
          (isMiss ? '<span class="badge err">ORPHAN ID</span>' : '') +
        '</div>' +
        '<button type="button" class="icon-btn danger" data-remove-edge="' + item.index + '" aria-label="Remove edge ' + esc(a) + ' to ' + esc(b) + '">' + ICONS.trash + '</button>' +
      '</div>';
    }).join('');

    var selNote = '';
    if (state.graph.selectedNode) {
      var sn = state.graph.selectedNode;
      var inc = edges.filter(function (e) { return e[1] === sn; }).map(function (e) { return e[0]; });
      var out = edges.filter(function (e) { return e[0] === sn; }).map(function (e) { return e[1]; });
      selNote = '<div class="banner info">' +
        '<div class="row-wrap" style="justify-content:space-between;">' +
          '<div><strong>Selected:</strong> <code class="mono">' + esc(sn) + '</code> — In: ' + (inc.length ? esc(inc.join(', ')) : 'none') + ' · Out: ' + (out.length ? esc(out.join(', ')) : 'none') + '</div>' +
          '<div class="row-wrap">' +
            (!isFlow && fMap[sn] ? '<button type="button" class="sm" data-open-sel-feat="' + esc(sn) + '">' + ICONS.edit + ' Edit feature</button>' : '') +
            '<button type="button" class="sm ghost" id="btnClearSelNode">Clear selection</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    var svgHtml = isFlow
      ? buildFlowSvg(state.data, val, state.graph.selectedNode)
      : buildDependsSvg(state.data, val, { branchFilter: state.graph.branchFilter, focusNode: state.graph.focusNode, selectedNode: state.graph.selectedNode });

    root.innerHTML =
      '<div class="view-head">' +
        '<div>' +
          '<h1>Dependencies & Flow</h1>' +
          '<p>Inspect feature <code>depends</code> and branch <code>flow</code> graphs, catch cycles and orphan IDs live. Note: <code>tools/roadmap_graph.py</code> expects branch IDs in <code>flow</code>.</p>' +
        '</div>' +
        '<div class="segmented" role="tablist">' +
          '<button type="button" class="' + (!isFlow ? 'active' : '') + '" data-gmode="depends">Depends (' + (state.data.depends || []).length + ')</button>' +
          '<button type="button" class="' + (isFlow ? 'active' : '') + '" data-gmode="flow">Flow (' + (state.data.flow || []).length + ')</button>' +
        '</div>' +
      '</div>' +

      validationHtml +

      '<div class="panel stack">' +
        '<div class="panel-head" style="margin-bottom:4px;">' +
          '<h2>' + (isFlow ? 'Branch Flow Preview (SVG)' : 'Feature Dependencies Preview (SVG)') + '</h2>' +
          '<div class="row-wrap">' +
            (!isFlow ? '<select id="gBranchFlt" style="width:auto;min-width:150px;" aria-label="Filter graph by branch"><option value="all">All branches</option>' +
              branches.map(function (b) { return '<option value="' + esc(b.id) + '"' + (state.graph.branchFilter === b.id ? ' selected' : '') + '>' + esc(b.id + ' · ' + b.name) + '</option>'; }).join('') +
            '</select>' : '') +
            (!isFlow ? '<select id="gFocusNode" style="width:auto;min-width:150px;" aria-label="Focus feature"><option value="">No focus filter</option>' +
              allFeats.map(function (r) { return '<option value="' + esc(r.feature.id) + '"' + (state.graph.focusNode === r.feature.id ? ' selected' : '') + '>Focus: ' + esc(r.feature.id) + '</option>'; }).join('') +
            '</select>' : '') +
            '<button type="button" class="sm" id="btnZoomOut">−</button>' +
            '<button type="button" class="sm" id="btnZoomReset">' + Math.round(state.graph.zoom * 100) + '%</button>' +
            '<button type="button" class="sm" id="btnZoomIn">+</button>' +
          '</div>' +
        '</div>' +
        selNote +
        '<div class="svg-viewport">' + svgHtml + '</div>' +
        '<div class="row-wrap small muted">' +
          '<span>Tap any node to inspect incoming/outgoing edges.</span>' +
          '<span>Solid mint = selected · Red/dashed = cycle or orphan · Amber = feature ID in flow.</span>' +
        '</div>' +
      '</div>' +

      '<div class="panel stack">' +
        '<h2>Add ' + (isFlow ? 'flow' : 'depends') + ' edge</h2>' +
        '<form id="formAddEdge" class="edge-add-grid">' +
          '<div class="field"><label for="edgeFrom">From ID</label><input id="edgeFrom" list="edgeIdList" type="text" placeholder="' + (isFlow ? 'e.g. 05' : 'e.g. 08-01') + '" required></div>' +
          '<span class="mono edge-arrow-lbl" style="padding-bottom:12px;color:var(--ember);font-weight:700;">→</span>' +
          '<div class="field"><label for="edgeTo">To ID</label><input id="edgeTo" list="edgeIdList" type="text" placeholder="' + (isFlow ? 'e.g. 08' : 'e.g. 05-01') + '" required></div>' +
          '<button type="submit" class="primary">' + ICONS.plus + ' Add edge</button>' +
          '<datalist id="edgeIdList">' + idDatalistOpts + '</datalist>' +
        '</form>' +
        '<div class="field"><label for="edgeFilter">Filter edges</label><input id="edgeFilter" type="search" placeholder="Search source or target ID/title…" value="' + esc(state.graph.edgeQuery) + '"></div>' +
        '<div class="edge-list">' + (edgeRowsHtml || '<div class="empty-state">No edges match filter.</div>') + '</div>' +
      '</div>';

    root.querySelectorAll('[data-gmode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.graph.mode = btn.dataset.gmode;
        state.graph.selectedNode = '';
        state.graph.edgeQuery = '';
        renderGraph();
      });
    });
    var bf = root.querySelector('#gBranchFlt');
    if (bf) bf.addEventListener('change', function (e) { state.graph.branchFilter = e.target.value; state.graph.focusNode = ''; renderGraph(); });
    var fn = root.querySelector('#gFocusNode');
    if (fn) fn.addEventListener('change', function (e) { state.graph.focusNode = e.target.value; renderGraph(); });
    root.querySelector('#btnZoomOut').addEventListener('click', function () { state.graph.zoom = Math.max(0.5, +(state.graph.zoom - 0.15).toFixed(2)); renderGraph(); });
    root.querySelector('#btnZoomIn').addEventListener('click', function () { state.graph.zoom = Math.min(2.2, +(state.graph.zoom + 0.15).toFixed(2)); renderGraph(); });
    root.querySelector('#btnZoomReset').addEventListener('click', function () { state.graph.zoom = 1; renderGraph(); });
    root.querySelectorAll('[data-svg-node]').forEach(function (node) {
      node.addEventListener('click', function () {
        state.graph.selectedNode = node.dataset.svgNode;
        renderGraph();
      });
    });
    var clearSel = root.querySelector('#btnClearSelNode');
    if (clearSel) clearSel.addEventListener('click', function () { state.graph.selectedNode = ''; renderGraph(); });
    var openSel = root.querySelector('[data-open-sel-feat]');
    if (openSel) openSel.addEventListener('click', function () { openFeatureModal(openSel.dataset.openSelFeat); });

    root.querySelector('#formAddEdge').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var fromId = root.querySelector('#edgeFrom').value.trim();
      var toId = root.querySelector('#edgeTo').value.trim();
      try {
        var next = isFlow ? M.addFlow(state.data, fromId, toId) : M.addDepend(state.data, fromId, toId);
        var nextVal = M.validate(next);
        var msg = 'Added ' + fromId + ' → ' + toId;
        if (!isFlow && nextVal.cycles.length > val.cycles.length) {
          msg += ' (⚠ created dependency cycle!)';
        } else if (isFlow && ((!bMap[fromId] && fMap[fromId]) || (!bMap[toId] && fMap[toId]))) {
          msg += ' (advisory: feature ID in flow)';
        }
        commit(next, 'Add ' + (isFlow ? 'flow' : 'depends') + ' edge', { toast: msg });
      } catch (err) {
        toast(err.message, true);
      }
    });

    var ef = root.querySelector('#edgeFilter');
    ef.addEventListener('input', function () {
      state.graph.edgeQuery = ef.value;
      var pos = ef.selectionStart;
      renderGraph();
      var next = root.querySelector('#edgeFilter');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (e) {} }
    });

    root.querySelectorAll('[data-remove-edge]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.dataset.removeEdge, 10);
        var next = isFlow ? M.removeFlow(state.data, null, null, idx) : M.removeDepend(state.data, null, null, idx);
        commit(next, 'Remove ' + (isFlow ? 'flow' : 'depends') + ' edge', { toast: 'Removed edge' });
      });
    });
  }

  // ===== VIEW 5: Code & Docs Links =====
  function renderLinks() {
    var root = document.getElementById('view-links');
    var fMap = M.getFeatureMap(state.data);
    var allFeats = M.getAllFeatures(state.data);
    var codeMap = state.data.code || {};
    var docsMap = state.data.docs || {};
    var kind = state.links.kind;
    var q = state.links.query.trim().toLowerCase();

    var idSet = {};
    var ids = [];
    allFeats.forEach(function (r) { idSet[r.feature.id] = true; ids.push(r.feature.id); });
    Object.keys(codeMap).forEach(function (fid) { if (!idSet[fid]) { idSet[fid] = true; ids.push(fid); } });
    Object.keys(docsMap).forEach(function (fid) { if (!idSet[fid]) { idSet[fid] = true; ids.push(fid); } });

    var filteredIds = ids.filter(function (fid) {
      var cArr = (kind === 'both' || kind === 'code') ? (codeMap[fid] || []) : [];
      var dArr = (kind === 'both' || kind === 'docs') ? (docsMap[fid] || []) : [];
      if (state.links.onlyWithLinks && cArr.length === 0 && dArr.length === 0) return false;
      if (q) {
        var title = fMap[fid] ? fMap[fid].feature.title : '';
        var hay = [fid, title, cArr.join(' '), dArr.join(' ')].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var cardsHtml = filteredIds.map(function (fid) {
      var entry = fMap[fid];
      var cArr = (kind === 'both' || kind === 'code') ? (codeMap[fid] || []) : [];
      var dArr = (kind === 'both' || kind === 'docs') ? (docsMap[fid] || []) : [];

      var renderSection = function (k, arr) {
        return arr.map(function (path, idx) {
          return '<div class="link-item-row">' +
            '<span class="badge ' + (k === 'code' ? 'done' : 'deferred') + ' link-kind-badge">' + k.toUpperCase() + '</span>' +
            '<input type="text" value="' + esc(path) + '" data-edit-link-kind="' + k + '" data-edit-link-fid="' + esc(fid) + '" data-edit-link-idx="' + idx + '" aria-label="' + k + ' path for ' + esc(fid) + '">' +
            '<div class="row" style="gap:4px;">' +
              '<button type="button" class="icon-btn" data-move-link-kind="' + k + '" data-move-link-fid="' + esc(fid) + '" data-move-link-idx="' + idx + '" data-move-delta="-1" ' + (idx === 0 ? 'disabled' : '') + ' aria-label="Move path up">' + ICONS.up + '</button>' +
              '<button type="button" class="icon-btn danger" data-del-link-kind="' + k + '" data-del-link-fid="' + esc(fid) + '" data-del-link-idx="' + idx + '" aria-label="Remove path">' + ICONS.trash + '</button>' +
            '</div>' +
          '</div>';
        }).join('');
      };

      return '<article class="link-card">' +
        '<div class="row-wrap" style="justify-content:space-between;">' +
          '<div class="row-wrap" style="gap:6px;">' +
            '<span class="badge ' + (entry ? 'id-pill' : 'err') + '">' + esc(fid) + '</span>' +
            '<strong>' + esc(entry ? entry.feature.title : 'ORPHAN FEATURE ID (not found in branches)') + '</strong>' +
          '</div>' +
          '<div class="row-wrap">' +
            (entry ? '<button type="button" class="sm" data-jump-feature="' + esc(fid) + '">' + ICONS.edit + ' Feature</button>' : '<button type="button" class="sm danger" data-purge-orphan-links="' + esc(fid) + '">Purge orphan</button>') +
          '</div>' +
        '</div>' +
        '<div class="stack" style="gap:8px;">' +
          renderSection('code', cArr) +
          renderSection('docs', dArr) +
        '</div>' +
      '</article>';
    }).join('');

    root.innerHTML =
      '<div class="view-head">' +
        '<div>' +
          '<h1>Code & Docs Links</h1>' +
          '<p>Manage exact array-of-paths mappings in <code>code</code> and <code>docs</code> per feature.</p>' +
        '</div>' +
        '<div class="segmented">' +
          ['both', 'code', 'docs'].map(function (k) {
            return '<button type="button" class="' + (kind === k ? 'active' : '') + '" data-lkind="' + k + '">' + k.toUpperCase() + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +

      '<form id="formAddLink" class="panel form-grid-3" style="align-items:end;">' +
        '<div class="field"><label for="newLinkKind">Section</label><select id="newLinkKind"><option value="code">code</option><option value="docs">docs</option></select></div>' +
        '<div class="field"><label for="newLinkFeat">Feature ID</label><input id="newLinkFeat" list="linkFeatList" type="text" placeholder="e.g. 05-01" required><datalist id="linkFeatList">' +
          allFeats.map(function (r) { return '<option value="' + esc(r.feature.id) + '">' + esc(r.feature.title) + '</option>'; }).join('') +
        '</datalist></div>' +
        '<div class="field"><label for="newLinkPath">Repository path</label><div class="row"><input id="newLinkPath" type="text" placeholder="engine/cinder-engine.js" required class="grow"><button type="submit" class="primary">' + ICONS.plus + ' Add</button></div></div>' +
      '</form>' +

      '<div class="panel row-wrap">' +
        '<div class="field grow" style="min-width:190px;"><label for="linkQuery">Search feature or path</label><input id="linkQuery" type="search" placeholder="05-01, engine/, docs/…" value="' + esc(state.links.query) + '"></div>' +
        '<label class="check-pill" style="margin-top:18px;"><input type="checkbox" id="linkOnlyWith"' + (state.links.onlyWithLinks ? ' checked' : '') + '> Only features with links</label>' +
      '</div>' +

      '<div class="stack">' + (cardsHtml || '<div class="empty-state">No linked paths match your filter.</div>') + '</div>';

    root.querySelectorAll('[data-lkind]').forEach(function (btn) {
      btn.addEventListener('click', function () { state.links.kind = btn.dataset.lkind; renderLinks(); });
    });
    var lq = root.querySelector('#linkQuery');
    lq.addEventListener('input', function () {
      state.links.query = lq.value;
      var pos = lq.selectionStart;
      renderLinks();
      var next = root.querySelector('#linkQuery');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (e) {} }
    });
    root.querySelector('#linkOnlyWith').addEventListener('change', function (e) { state.links.onlyWithLinks = e.target.checked; renderLinks(); });

    root.querySelector('#formAddLink').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var k = root.querySelector('#newLinkKind').value;
      var fid = root.querySelector('#newLinkFeat').value.trim();
      var path = root.querySelector('#newLinkPath').value.trim();
      try {
        commit(M.addLink(state.data, k, fid, path), 'Add ' + k + ' link', { toast: 'Added ' + k + ' path for ' + fid });
      } catch (err) {
        toast(err.message, true);
      }
    });

    root.querySelectorAll('[data-edit-link-fid]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var k = inp.dataset.editLinkKind;
        var fid = inp.dataset.editLinkFid;
        var idx = parseInt(inp.dataset.editLinkIdx, 10);
        try {
          commit(M.updateLink(state.data, k, fid, idx, inp.value), 'Edit ' + k + ' path', { toast: 'Updated path' });
        } catch (err) {
          toast(err.message, true);
          renderLinks();
        }
      });
    });
    root.querySelectorAll('[data-move-link-fid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.dataset.moveLinkKind;
        var fid = btn.dataset.moveLinkFid;
        var idx = parseInt(btn.dataset.moveLinkIdx, 10);
        var d = parseInt(btn.dataset.moveDelta, 10);
        commit(M.moveLink(state.data, k, fid, idx, d), 'Reorder ' + k + ' path');
      });
    });
    root.querySelectorAll('[data-del-link-fid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.dataset.delLinkKind;
        var fid = btn.dataset.delLinkFid;
        var idx = parseInt(btn.dataset.delLinkIdx, 10);
        commit(M.removeLink(state.data, k, fid, idx), 'Remove ' + k + ' path', { toast: 'Removed path' });
      });
    });
    root.querySelectorAll('[data-purge-orphan-links]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var fid = btn.dataset.purgeOrphanLinks;
        var next = M.removeFeatureLinks(M.removeFeatureLinks(state.data, 'code', fid), 'docs', fid);
        commit(next, 'Purge orphan links ' + fid, { toast: 'Purged orphan links for ' + fid });
      });
    });
    root.querySelectorAll('[data-jump-feature]').forEach(function (btn) {
      btn.addEventListener('click', function () { openFeatureModal(btn.dataset.jumpFeature); });
    });
  }

  // ===== VIEW 6: Import / Export / Diff =====
  function renderDiffItems(diff) {
    if (!diff.hasChanges) {
      return '<div class="banner ok"><strong>✓ Draft matches baseline identically</strong><span class="small sub">Zero differences across all sections and custom fields.</span></div>';
    }
    var rows = [];
    if (diff.readmeChanged) {
      rows.push('<div class="diff-row chg"><strong>~ _readme</strong><span class="small sub">' + esc(shortText(diff.readmeBefore, 90)) + ' → ' + esc(shortText(diff.readmeAfter, 90)) + '</span></div>');
    }
    if (diff.branches.reordered) rows.push('<div class="diff-row chg"><strong>~ Branches reordered</strong></div>');
    diff.branches.added.forEach(function (b) { rows.push('<div class="diff-row add"><strong>+ Branch ' + esc(b.id) + '</strong><span>' + esc(b.name) + '</span></div>'); });
    diff.branches.removed.forEach(function (b) { rows.push('<div class="diff-row rem"><strong>− Branch ' + esc(b.id) + '</strong><span>' + esc(b.name) + '</span></div>'); });
    diff.branches.changed.forEach(function (b) {
      rows.push('<div class="diff-row chg"><strong>~ Branch ' + esc(b.id) + '</strong><span class="small sub">' + b.fields.map(function (f) { return esc(f.field + ': ' + shortText(f.before) + ' → ' + shortText(f.after)); }).join(' · ') + '</span></div>');
    });

    diff.features.added.forEach(function (f) { rows.push('<div class="diff-row add"><strong>+ Feature ' + esc(f.id) + '</strong><span>' + esc(f.title) + ' (branch ' + esc(f.branchId) + ')</span></div>'); });
    diff.features.removed.forEach(function (f) { rows.push('<div class="diff-row rem"><strong>− Feature ' + esc(f.id) + '</strong><span>' + esc(f.title) + ' (branch ' + esc(f.branchId) + ')</span></div>'); });
    diff.features.changed.forEach(function (f) {
      rows.push('<div class="diff-row chg"><strong>~ Feature ' + esc(f.id) + ' (' + esc(f.title) + ')</strong><span class="small sub">' + f.changes.map(function (c) { return esc(c.field + ': ' + shortText(c.before, 60) + ' → ' + shortText(c.after, 60)); }).join('<br>') + '</span></div>');
    });

    if (diff.phases.reordered) rows.push('<div class="diff-row chg"><strong>~ Phases reordered</strong></div>');
    diff.phases.added.forEach(function (p) { rows.push('<div class="diff-row add"><strong>+ Phase ' + esc(p.id) + '</strong><span>' + esc(p.name) + ' (' + p.features.length + ' features)</span></div>'); });
    diff.phases.removed.forEach(function (p) { rows.push('<div class="diff-row rem"><strong>− Phase ' + esc(p.id) + '</strong><span>' + esc(p.name) + '</span></div>'); });
    diff.phases.changed.forEach(function (p) {
      rows.push('<div class="diff-row chg"><strong>~ Phase ' + esc(p.id) + '</strong><span class="small sub">' + p.changes.map(function (c) { return esc(c.field + ': ' + shortText(c.before, 90) + ' → ' + shortText(c.after, 90)); }).join('<br>') + '</span></div>');
    });

    diff.decisions.added.forEach(function (d) { rows.push('<div class="diff-row add"><strong>+ Decision ' + esc(d.id) + '</strong><span>[' + esc(d.status) + '] ' + esc(d.name) + '</span></div>'); });
    diff.decisions.removed.forEach(function (d) { rows.push('<div class="diff-row rem"><strong>− Decision ' + esc(d.id) + '</strong><span>' + esc(d.name) + '</span></div>'); });
    diff.decisions.changed.forEach(function (d) {
      rows.push('<div class="diff-row chg"><strong>~ Decision ' + esc(d.id) + '</strong><span class="small sub">' + d.changes.map(function (c) { return esc(c.field + ': ' + shortText(c.before, 60) + ' → ' + shortText(c.after, 60)); }).join('<br>') + '</span></div>');
    });

    diff.depends.added.forEach(function (e) { rows.push('<div class="diff-row add"><strong>+ depends</strong> <code>' + esc(e[0] + ' → ' + e[1]) + '</code></div>'); });
    diff.depends.removed.forEach(function (e) { rows.push('<div class="diff-row rem"><strong>− depends</strong> <code>' + esc(e[0] + ' → ' + e[1]) + '</code></div>'); });
    diff.flow.added.forEach(function (e) { rows.push('<div class="diff-row add"><strong>+ flow</strong> <code>' + esc(e[0] + ' → ' + e[1]) + '</code></div>'); });
    diff.flow.removed.forEach(function (e) { rows.push('<div class="diff-row rem"><strong>− flow</strong> <code>' + esc(e[0] + ' → ' + e[1]) + '</code></div>'); });
    diff.code.added.forEach(function (x) { rows.push('<div class="diff-row add"><strong>+ code[' + esc(x.featureId) + ']</strong> <code>' + esc(x.path) + '</code></div>'); });
    diff.code.removed.forEach(function (x) { rows.push('<div class="diff-row rem"><strong>− code[' + esc(x.featureId) + ']</strong> <code>' + esc(x.path) + '</code></div>'); });
    diff.docs.added.forEach(function (x) { rows.push('<div class="diff-row add"><strong>+ docs[' + esc(x.featureId) + ']</strong> <code>' + esc(x.path) + '</code></div>'); });
    diff.docs.removed.forEach(function (x) { rows.push('<div class="diff-row rem"><strong>− docs[' + esc(x.featureId) + ']</strong> <code>' + esc(x.path) + '</code></div>'); });
    diff.otherKeys.added.forEach(function (k) { rows.push('<div class="diff-row add"><strong>+ custom key</strong> <code>' + esc(k) + '</code></div>'); });
    diff.otherKeys.removed.forEach(function (k) { rows.push('<div class="diff-row rem"><strong>− custom key</strong> <code>' + esc(k) + '</code></div>'); });
    diff.otherKeys.changed.forEach(function (k) { rows.push('<div class="diff-row chg"><strong>~ custom key</strong> <code>' + esc(k) + '</code></div>'); });

    return '<div class="stack" style="gap:6px;max-height:420px;overflow-y:auto;">' + rows.join('') + '</div>';
  }

  function renderSync() {
    var root = document.getElementById('view-sync');
    var diff = M.diffProjects(baseline, state.data);
    var mdText = M.exportMarkdown(state.data, { includeFull: true });
    var jsonText = M.serializeProject(state.data, 1);
    var hasDirectSave = typeof window.showSaveFilePicker === 'function';
    var hInfo = history.info();

    var reportHtml = '';
    if (state.sync.importReport) {
      var r = state.sync.importReport;
      reportHtml = '<div class="banner ' + (r.ok ? 'ok' : 'err') + '">' +
        '<strong>' + (r.ok ? '✓ Valid project.json schema' : '✕ Invalid project.json') + '</strong>' +
        (r.errors.length ? '<ul>' + r.errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '') +
        (r.warnings.length ? '<ul>' + r.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>';
    }

    root.innerHTML =
      '<div class="view-head">' +
        '<div>' +
          '<h1>Import / Export / Diff</h1>' +
          '<p>Autosaves locally in your browser. Export <code>project.json</code> when ready and rebuild the repo graphs.</p>' +
        '</div>' +
      '</div>' +

      '<div class="cli-box">' +
        '<div class="stack" style="gap:4px;">' +
          '<span class="kpi-label">After replacing roadmap/project.json, run:</span>' +
          '<pre>python3 tools/roadmap_graph.py && python3 tools/build_map.py</pre>' +
        '</div>' +
        '<button type="button" id="btnCopyCli">' + ICONS.copy + ' Copy CLI</button>' +
      '</div>' +

      '<div class="sync-grid">' +
        '<div class="panel stack">' +
          '<div class="panel-head" style="margin-bottom:0;"><h2>Export & Draft Controls</h2><span class="badge">' + hInfo.length + ' snapshots</span></div>' +
          '<p class="small sub">Autosave: <strong>' + esc(formatTime(lastSavedAt)) + '</strong> · Undo stack: ' + hInfo.cursor + ' behind / ' + (hInfo.length - 1 - hInfo.cursor) + ' ahead</p>' +
          '<div class="row-wrap">' +
            '<button type="button" class="primary" id="btnDownloadJson">' + ICONS.download + ' Download project.json</button>' +
            '<button type="button" class="mint" id="btnDirectSave">' + ICONS.save + (hasDirectSave ? ' Direct Save' : ' Save JSON') + '</button>' +
            '<button type="button" id="btnCopyJson">' + ICONS.copy + ' Copy JSON</button>' +
          '</div>' +
          '<div class="row-wrap">' +
            '<button type="button" id="btnDownloadMd">' + ICONS.download + ' Export Markdown</button>' +
            '<button type="button" id="btnCopyMd">' + ICONS.copy + ' Copy Markdown</button>' +
            '<button type="button" id="btnSaveDraftNow">' + ICONS.save + ' Autosave now</button>' +
          '</div>' +
          '<div class="row-wrap">' +
            '<button type="button" id="btnToggleMdPreview">' + (state.sync.showMdPreview ? 'Hide' : 'Preview') + ' Markdown</button>' +
            '<button type="button" id="btnToggleJsonPreview">' + (state.sync.showJsonPreview ? 'Hide' : 'Preview') + ' JSON</button>' +
            '<button type="button" class="danger" id="btnResetBaseline">' + ICONS.reset + ' Reset to repo baseline</button>' +
          '</div>' +
          '<div class="field">' +
            '<label for="readmeEdit">_readme metadata field</label>' +
            '<textarea id="readmeEdit" rows="2">' + esc(state.data._readme || '') + '</textarea>' +
          '</div>' +
          (state.sync.showMdPreview ? '<pre class="code-preview">' + esc(mdText) + '</pre>' : '') +
          (state.sync.showJsonPreview ? '<pre class="code-preview">' + esc(jsonText) + '</pre>' : '') +
        '</div>' +

        '<div class="panel stack">' +
          '<div class="panel-head" style="margin-bottom:0;"><h2>Import project.json</h2></div>' +
          '<div class="row-wrap">' +
            '<label class="file-btn">' + ICONS.download + ' Choose .json file<input type="file" id="importFileInput" accept=".json,application/json"></label>' +
            '<button type="button" id="btnValidatePaste">Validate pasted JSON</button>' +
          '</div>' +
          '<div class="field">' +
            '<label for="importTextarea">Or paste JSON directly</label>' +
            '<textarea id="importTextarea" class="mono" style="min-height:130px;font-size:12.5px;" placeholder="Paste full roadmap/project.json contents here…">' + esc(state.sync.pasteText) + '</textarea>' +
          '</div>' +
          reportHtml +
          '<div class="row-wrap">' +
            '<button type="button" class="primary" id="btnImportAsDraft">Import as draft</button>' +
            '<button type="button" id="btnImportAsBaseline">Import & set as baseline</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="panel stack">' +
        '<div class="panel-head" style="margin-bottom:0;"><h2>Diff vs Loaded Baseline</h2><span class="badge ' + (diff.hasChanges ? 'open' : 'done') + '">' + diff.totalChanges + ' change' + (diff.totalChanges === 1 ? '' : 's') + '</span></div>' +
        '<div class="diff-summary-chips">' +
          '<span class="badge">Branches: +' + diff.branches.added.length + ' −' + diff.branches.removed.length + ' ~' + diff.branches.changed.length + '</span>' +
          '<span class="badge">Features: +' + diff.features.added.length + ' −' + diff.features.removed.length + ' ~' + diff.features.changed.length + '</span>' +
          '<span class="badge">Phases: +' + diff.phases.added.length + ' −' + diff.phases.removed.length + ' ~' + diff.phases.changed.length + '</span>' +
          '<span class="badge">Decisions: +' + diff.decisions.added.length + ' −' + diff.decisions.removed.length + ' ~' + diff.decisions.changed.length + '</span>' +
          '<span class="badge">Depends: +' + diff.depends.added.length + ' −' + diff.depends.removed.length + '</span>' +
          '<span class="badge">Flow: +' + diff.flow.added.length + ' −' + diff.flow.removed.length + '</span>' +
          '<span class="badge">Code: +' + diff.code.added.length + ' −' + diff.code.removed.length + '</span>' +
          '<span class="badge">Docs: +' + diff.docs.added.length + ' −' + diff.docs.removed.length + '</span>' +
        '</div>' +
        renderDiffItems(diff) +
      '</div>';

    root.querySelector('#btnCopyCli').addEventListener('click', function () {
      copyText('python3 tools/roadmap_graph.py && python3 tools/build_map.py', 'Copied CLI command');
    });
    root.querySelector('#btnDownloadJson').addEventListener('click', function () {
      downloadFile('project.json', jsonText, 'application/json');
      toast('Downloaded project.json');
    });
    root.querySelector('#btnDirectSave').addEventListener('click', directSaveJson);
    root.querySelector('#btnCopyJson').addEventListener('click', function () { copyText(jsonText, 'Copied project.json'); });
    root.querySelector('#btnDownloadMd').addEventListener('click', function () {
      downloadFile('CINDER-roadmap-' + slugFileDate() + '.md', mdText, 'text/markdown');
      toast('Downloaded Markdown summary');
    });
    root.querySelector('#btnCopyMd').addEventListener('click', function () { copyText(mdText, 'Copied Markdown summary'); });
    root.querySelector('#btnSaveDraftNow').addEventListener('click', function () {
      var ok = persistDraft();
      renderSync();
      toast(ok ? 'Draft autosaved locally' : 'Could not write to localStorage', !ok);
    });
    root.querySelector('#btnToggleMdPreview').addEventListener('click', function () { state.sync.showMdPreview = !state.sync.showMdPreview; renderSync(); });
    root.querySelector('#btnToggleJsonPreview').addEventListener('click', function () { state.sync.showJsonPreview = !state.sync.showJsonPreview; renderSync(); });
    root.querySelector('#readmeEdit').addEventListener('change', function (e) {
      commit(M.updateReadme(state.data, e.target.value), 'Edit _readme', { toast: 'Updated _readme' });
    });
    root.querySelector('#btnResetBaseline').addEventListener('click', function () {
      openConfirm(
        'Reset to repo baseline?',
        'This discards your local draft changes and restores the original embedded roadmap/project.json snapshot.',
        'Reset to baseline',
        function () {
          baseline = M.deepClone(seedBaseline);
          state.data = history.reset(M.deepClone(seedBaseline), 'Repo baseline');
          try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(STORAGE_META_KEY);
            lastSavedAt = null;
          } catch (e) {}
          updateChrome();
          renderActiveView();
          toast('Reset to repo baseline');
        },
        true
      );
    });

    var pasteTa = root.querySelector('#importTextarea');
    pasteTa.addEventListener('input', function () { state.sync.pasteText = pasteTa.value; });

    root.querySelector('#importFileInput').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        state.sync.pasteText = String(reader.result || '');
        state.sync.importReport = M.parseProjectJson(state.sync.pasteText);
        renderSync();
        toast(state.sync.importReport.ok ? 'Loaded ' + file.name + ' — click Import to apply' : 'Schema validation failed', !state.sync.importReport.ok);
      };
      reader.readAsText(file);
    });

    var applyImport = function (asBaseline) {
      var res = M.parseProjectJson(state.sync.pasteText);
      state.sync.importReport = res;
      if (!res.ok) {
        renderSync();
        toast('Fix JSON validation errors before importing', true);
        return;
      }
      if (asBaseline) {
        baseline = M.deepClone(res.data);
        state.data = history.reset(res.data, 'Imported baseline');
        persistDraft();
        updateChrome();
        renderSync();
        toast('Imported and set as new baseline');
      } else {
        commit(res.data, 'Import project.json', { toast: 'Imported project.json as draft' });
      }
    };

    root.querySelector('#btnValidatePaste').addEventListener('click', function () {
      state.sync.importReport = M.parseProjectJson(state.sync.pasteText);
      renderSync();
    });
    root.querySelector('#btnImportAsDraft').addEventListener('click', function () { applyImport(false); });
    root.querySelector('#btnImportAsBaseline').addEventListener('click', function () { applyImport(true); });
  }

  // ===== MODALS: Feature, Branch, Phase, Decision =====
  function openFeatureModal(featureId, defaultBranchId) {
    var isNew = !featureId;
    var found = isNew ? null : M.findFeature(state.data, featureId);
    var feat = isNew
      ? { id: '', title: '', state: 'Proposed', progress: 'not_started', detail: '', options: '', test: '' }
      : M.deepClone(found.feature);
    var curBranchId = isNew ? (defaultBranchId || (state.data.branches[0] ? state.data.branches[0].id : '')) : found.branch.id;
    var curPhases = isNew ? [] : (state.data.phases || []).filter(function (p) { return (p.features || []).indexOf(featureId) !== -1; }).map(function (p) { return p.id; });
    var refs = isNew ? { total: 0 } : M.countFeatureReferences(state.data, featureId);

    var reservedKnown = { id: true, title: true, state: true, progress: true, detail: true, options: true, test: true, owner: true, priority: true, tags: true, notes: true };
    var extraEntries = Object.keys(feat).filter(function (k) { return !reservedKnown[k]; }).map(function (k) {
      return { key: k, value: typeof feat[k] === 'string' ? feat[k] : JSON.stringify(feat[k]), isJson: typeof feat[k] !== 'string' };
    });

    var states = M.getAllStates(state.data);
    var branches = state.data.branches || [];
    var phases = state.data.phases || [];
    var relatedDecs = isNew ? [] : (state.data.decisions || []).filter(function (d) { return (d.blocks || []).indexOf(featureId) !== -1; });
    var reqOut = isNew ? [] : (state.data.depends || []).filter(function (e) { return e[0] === featureId; }).map(function (e) { return e[1]; });
    var reqIn = isNew ? [] : (state.data.depends || []).filter(function (e) { return e[1] === featureId; }).map(function (e) { return e[0]; });
    var codeLinks = isNew ? [] : ((state.data.code && state.data.code[featureId]) || []);
    var docsLinks = isNew ? [] : ((state.data.docs && state.data.docs[featureId]) || []);

    var renderKvRows = function () {
      return extraEntries.map(function (en, i) {
        return '<div class="custom-kv-row" data-kv-idx="' + i + '">' +
          '<input type="text" value="' + esc(en.key) + '" placeholder="field_name" data-kv-key="' + i + '">' +
          '<input type="text" class="kv-val-input mono" value="' + esc(en.value) + '" placeholder="value or JSON" data-kv-val="' + i + '">' +
          '<button type="button" class="icon-btn danger" data-kv-del="' + i + '" aria-label="Remove custom field">' + ICONS.trash + '</button>' +
        '</div>';
      }).join('');
    };

    editorDialog.innerHTML =
      '<div class="modal-head">' +
        '<h2>' + (isNew ? 'New Feature' : 'Edit ' + esc(featureId)) + '</h2>' +
        '<button type="button" class="icon-btn ghost" data-close-modal aria-label="Close">' + ICONS.x + '</button>' +
      '</div>' +
      '<form id="modalFeatureForm" class="modal-body">' +
        '<div class="form-grid-3">' +
          '<div class="field"><label for="mfId">Feature ID</label><input id="mfId" type="text" class="mono" value="' + esc(feat.id) + '" placeholder="e.g. 12-01" required></div>' +
          '<div class="field"><label for="mfBranch">Branch</label><select id="mfBranch">' +
            branches.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === curBranchId ? ' selected' : '') + '>' + esc(b.id + ' · ' + b.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="mfProgress">Progress</label><input id="mfProgress" list="mfProgressList" type="text" value="' + esc(feat.progress || 'not_started') + '"><datalist id="mfProgressList"><option value="not_started"><option value="in_progress"><option value="done"></datalist></div>' +
        '</div>' +
        (!isNew ? '<div id="mfCascadeWrap" class="banner info" hidden><label class="row" style="cursor:pointer;"><input type="checkbox" id="mfCascade" checked style="width:18px;height:18px;accent-color:var(--ember);"><span>Cascade ID rename across <strong>' + refs.total + '</strong> reference(s) (phases: ' + refs.phases + ', decisions: ' + refs.decisions + ', depends: ' + refs.depends + ', flow: ' + refs.flow + ', code: ' + refs.code + ', docs: ' + refs.docs + ')</span></label></div>' : '') +
        '<div class="form-grid-2">' +
          '<div class="field"><label for="mfTitle">Title</label><input id="mfTitle" type="text" value="' + esc(feat.title) + '" placeholder="Short feature title" required></div>' +
          '<div class="field"><label for="mfState">Design state</label><input id="mfState" list="mfStateList" type="text" value="' + esc(feat.state || 'Proposed') + '"><datalist id="mfStateList">' + states.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></div>' +
        '</div>' +
        '<div class="field"><label>Assigned phase(s)</label><div class="row-wrap">' +
          phases.map(function (p) {
            var checked = curPhases.indexOf(p.id) !== -1;
            return '<label class="check-pill"><input type="checkbox" name="mfPhase" value="' + esc(p.id) + '"' + (checked ? ' checked' : '') + '> ' + esc(p.id + ' · ' + p.name) + '</label>';
          }).join('') +
        '</div></div>' +
        '<div class="field"><label for="mfDetail">Detail</label><textarea id="mfDetail" rows="3">' + esc(feat.detail || '') + '</textarea></div>' +
        '<div class="field"><label for="mfOptions">Options</label><textarea id="mfOptions" rows="2">' + esc(feat.options || '') + '</textarea></div>' +
        '<div class="field"><label for="mfTest">Acceptance test</label><textarea id="mfTest" rows="2">' + esc(feat.test || '') + '</textarea></div>' +

        '<details class="sub-panel"' + ((feat.owner || feat.priority || (Array.isArray(feat.tags) && feat.tags.length) || feat.notes || extraEntries.length) ? ' open' : '') + '>' +
          '<summary>Optional & custom fields</summary>' +
          '<div class="sub-panel-body">' +
            '<div class="form-grid-3">' +
              '<div class="field"><label for="mfOwner">Owner</label><input id="mfOwner" type="text" value="' + esc(feat.owner || '') + '" placeholder="optional"></div>' +
              '<div class="field"><label for="mfPriority">Priority</label><input id="mfPriority" list="mfPriorityList" type="text" value="' + esc(feat.priority || '') + '" placeholder="optional"><datalist id="mfPriorityList"><option value="P0"><option value="P1"><option value="P2"><option value="P3"><option value="high"><option value="medium"><option value="low"></datalist></div>' +
              '<div class="field"><label for="mfTags">Tags (comma-sep)</label><input id="mfTags" type="text" value="' + esc(Array.isArray(feat.tags) ? feat.tags.join(', ') : '') + '" placeholder="sim, mobile, ui"></div>' +
            '</div>' +
            '<div class="field"><label for="mfNotes">Notes</label><textarea id="mfNotes" rows="2" placeholder="Optional engineering/design notes">' + esc(feat.notes || '') + '</textarea></div>' +
            '<div class="stack" style="gap:6px;">' +
              '<div class="row-wrap" style="justify-content:space-between;"><span class="kpi-label">Other custom JSON fields</span><button type="button" class="sm" id="btnAddKv">' + ICONS.plus + ' Add field</button></div>' +
              '<div id="mfKvList" class="stack" style="gap:6px;">' + renderKvRows() + '</div>' +
            '</div>' +
          '</div>' +
        '</details>' +

        (!isNew ? '<details class="sub-panel"><summary>Related links (' + (relatedDecs.length + reqOut.length + reqIn.length + codeLinks.length + docsLinks.length) + ')</summary><div class="sub-panel-body small sub">' +
          '<div><strong>Decisions blocking:</strong> ' + (relatedDecs.length ? esc(relatedDecs.map(function (d) { return d.id + ' [' + d.status + ']'; }).join(', ')) : 'none') + '</div>' +
          '<div><strong>Depends on:</strong> ' + (reqOut.length ? esc(reqOut.join(', ')) : 'none') + '</div>' +
          '<div><strong>Required by:</strong> ' + (reqIn.length ? esc(reqIn.join(', ')) : 'none') + '</div>' +
          '<div><strong>Code:</strong> ' + (codeLinks.length ? esc(codeLinks.join(', ')) : 'none') + '</div>' +
          '<div><strong>Docs:</strong> ' + (docsLinks.length ? esc(docsLinks.join(', ')) : 'none') + '</div>' +
        '</div></details>' : '') +
      '</form>' +
      '<div class="modal-foot">' +
        '<div>' + (!isNew ? '<button type="button" class="danger" id="btnModalDeleteFeat">' + ICONS.trash + ' Delete</button>' : '') + '</div>' +
        '<div class="row-wrap">' +
          '<button type="button" data-close-modal>Cancel</button>' +
          '<button type="submit" form="modalFeatureForm" class="primary">' + (isNew ? 'Create feature' : 'Save changes') + '</button>' +
        '</div>' +
      '</div>';

    editorDialog.querySelectorAll('[data-close-modal]').forEach(function (b) { b.addEventListener('click', closeEditor); });

    var idInput = editorDialog.querySelector('#mfId');
    var cascadeWrap = editorDialog.querySelector('#mfCascadeWrap');
    if (cascadeWrap) {
      idInput.addEventListener('input', function () {
        cascadeWrap.hidden = idInput.value.trim() === featureId;
      });
    }

    var bindKv = function () {
      var listEl = editorDialog.querySelector('#mfKvList');
      listEl.querySelectorAll('[data-kv-key]').forEach(function (el) {
        el.addEventListener('input', function () { extraEntries[+el.dataset.kvKey].key = el.value; });
      });
      listEl.querySelectorAll('[data-kv-val]').forEach(function (el) {
        el.addEventListener('input', function () { extraEntries[+el.dataset.kvVal].value = el.value; });
      });
      listEl.querySelectorAll('[data-kv-del]').forEach(function (el) {
        el.addEventListener('click', function () {
          extraEntries.splice(+el.dataset.kvDel, 1);
          listEl.innerHTML = renderKvRows();
          bindKv();
        });
      });
    };
    bindKv();
    editorDialog.querySelector('#btnAddKv').addEventListener('click', function () {
      extraEntries.push({ key: '', value: '', isJson: false });
      editorDialog.querySelector('#mfKvList').innerHTML = renderKvRows();
      bindKv();
    });

    var delBtn = editorDialog.querySelector('#btnModalDeleteFeat');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        closeEditor();
        openConfirm('Delete feature ' + featureId + '?', 'Removes feature and cleans ' + refs.total + ' reference(s).', 'Delete', function () {
          commit(M.deleteFeature(state.data, featureId, { cleanRefs: true }), 'Delete ' + featureId, { toast: 'Deleted ' + featureId });
        }, true);
      });
    }

    editorDialog.querySelector('#modalFeatureForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var newId = editorDialog.querySelector('#mfId').value.trim();
      var targetBranch = editorDialog.querySelector('#mfBranch').value;
      var selectedPhases = Array.prototype.slice.call(editorDialog.querySelectorAll('input[name="mfPhase"]:checked')).map(function (c) { return c.value; });
      var patch = {
        id: newId,
        title: editorDialog.querySelector('#mfTitle').value.trim(),
        state: editorDialog.querySelector('#mfState').value.trim(),
        progress: editorDialog.querySelector('#mfProgress').value.trim() || 'not_started',
        detail: editorDialog.querySelector('#mfDetail').value,
        options: editorDialog.querySelector('#mfOptions').value,
        test: editorDialog.querySelector('#mfTest').value
      };

      var owner = editorDialog.querySelector('#mfOwner').value.trim();
      var priority = editorDialog.querySelector('#mfPriority').value.trim();
      var tagsRaw = editorDialog.querySelector('#mfTags').value.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
      var notes = editorDialog.querySelector('#mfNotes').value.trim();

      var removeKeys = [];
      if (owner) patch.owner = owner; else removeKeys.push('owner');
      if (priority) patch.priority = priority; else removeKeys.push('priority');
      if (tagsRaw.length) patch.tags = tagsRaw; else removeKeys.push('tags');
      if (notes) patch.notes = notes; else removeKeys.push('notes');

      // Remove deleted extra keys
      Object.keys(feat).forEach(function (k) {
        if (!reservedKnown[k]) {
          var stillPresent = extraEntries.some(function (en) { return en.key.trim() === k; });
          if (!stillPresent) removeKeys.push(k);
        }
      });

      extraEntries.forEach(function (en) {
        var k = en.key.trim();
        if (!k || reservedKnown[k]) return;
        var rawV = en.value;
        var parsed = rawV;
        if (en.isJson || (rawV && (rawV[0] === '{' || rawV[0] === '[' || rawV === 'true' || rawV === 'false' || rawV === 'null'))) {
          try { parsed = JSON.parse(rawV); } catch (e) { parsed = rawV; }
        }
        patch[k] = parsed;
      });

      try {
        var next;
        if (isNew) {
          next = M.addFeature(state.data, targetBranch, patch);
          selectedPhases.forEach(function (pid) { next = M.addFeatureToPhase(next, pid, newId); });
          commit(next, 'Add feature ' + newId, { toast: 'Added feature ' + newId });
        } else {
          var cascadeEl = editorDialog.querySelector('#mfCascade');
          var doCascade = cascadeEl ? cascadeEl.checked : true;
          next = M.updateFeature(state.data, featureId, patch, { targetBranchId: targetBranch, cascade: doCascade, removeKeys: removeKeys });
          var effectiveId = doCascade ? newId : featureId;
          // Sync phase memberships
          (next.phases || []).forEach(function (p) {
            var want = selectedPhases.indexOf(p.id) !== -1;
            var have = (p.features || []).indexOf(effectiveId) !== -1;
            if (want && !have) next = M.addFeatureToPhase(next, p.id, effectiveId);
            else if (!want && have && (doCascade || newId === featureId)) next = M.removeFeatureFromPhase(next, p.id, effectiveId);
          });
          commit(next, 'Edit feature ' + newId, { toast: newId !== featureId && doCascade ? 'Renamed ' + featureId + ' → ' + newId + ' (cascaded)' : 'Saved ' + newId });
        }
        closeEditor();
      } catch (err) {
        toast(err.message, true);
      }
    });

    editorDialog.showModal();
  }

  function openBranchModal(branchId) {
    var isNew = !branchId;
    var b = isNew ? { id: '', name: '', features: [] } : M.getBranch(state.data, branchId);
    var otherBranches = (state.data.branches || []).filter(function (x) { return x.id !== branchId; });

    editorDialog.innerHTML =
      '<div class="modal-head">' +
        '<h2>' + (isNew ? 'New Branch' : 'Edit Branch ' + esc(branchId)) + '</h2>' +
        '<button type="button" class="icon-btn ghost" data-close-modal aria-label="Close">' + ICONS.x + '</button>' +
      '</div>' +
      '<form id="modalBranchForm" class="modal-body">' +
        '<div class="form-grid-2">' +
          '<div class="field"><label for="mbId">Branch ID</label><input id="mbId" type="text" class="mono" value="' + esc(b.id) + '" placeholder="e.g. 13" required></div>' +
          '<div class="field"><label for="mbName">Name</label><input id="mbName" type="text" value="' + esc(b.name) + '" placeholder="Branch name" required></div>' +
        '</div>' +
        (!isNew ? '<label class="check-pill"><input type="checkbox" id="mbCascade" checked> Cascade branch ID rename into <code>flow</code></label>' : '') +
      '</form>' +
      '<div class="modal-foot">' +
        '<div>' + (!isNew ? '<button type="button" class="danger" id="btnDelBranch">' + ICONS.trash + ' Delete</button>' : '') + '</div>' +
        '<div class="row-wrap">' +
          '<button type="button" data-close-modal>Cancel</button>' +
          '<button type="submit" form="modalBranchForm" class="primary">' + (isNew ? 'Create branch' : 'Save branch') + '</button>' +
        '</div>' +
      '</div>';

    editorDialog.querySelectorAll('[data-close-modal]').forEach(function (el) { el.addEventListener('click', closeEditor); });
    var delBtn = editorDialog.querySelector('#btnDelBranch');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        if (b.features.length > 0) {
          if (otherBranches.length === 0) {
            toast('Cannot delete the only branch with features.', true);
            return;
          }
          closeEditor();
          openConfirm(
            'Delete non-empty branch ' + branchId + '?',
            'This branch has ' + b.features.length + ' feature(s). Choose OK to delete the branch AND its features (cleaning all refs). To keep features, move them first.',
            'Delete branch & features',
            function () {
              commit(M.deleteBranch(state.data, branchId, { deleteFeatures: true, cleanRefs: true }), 'Delete branch ' + branchId, { toast: 'Deleted branch ' + branchId });
            },
            true
          );
        } else {
          closeEditor();
          openConfirm('Delete empty branch ' + branchId + '?', 'Removes this branch and cleans any flow edges referencing it.', 'Delete', function () {
            commit(M.deleteBranch(state.data, branchId, { cleanRefs: true }), 'Delete branch ' + branchId, { toast: 'Deleted branch ' + branchId });
          }, true);
        }
      });
    }

    editorDialog.querySelector('#modalBranchForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var id = editorDialog.querySelector('#mbId').value.trim();
      var name = editorDialog.querySelector('#mbName').value.trim();
      try {
        if (isNew) {
          commit(M.addBranch(state.data, { id: id, name: name }), 'Add branch ' + id, { toast: 'Added branch ' + id });
          state.openBranches[id] = true;
        } else {
          var cas = editorDialog.querySelector('#mbCascade').checked;
          commit(M.updateBranch(state.data, branchId, { id: id, name: name }, { cascade: cas }), 'Update branch ' + id, { toast: 'Saved branch ' + id });
        }
        closeEditor();
      } catch (err) {
        toast(err.message, true);
      }
    });
    editorDialog.showModal();
  }

  function openPhaseModal(phaseId) {
    var isNew = !phaseId;
    var p = isNew ? { id: '', name: '', features: [] } : (state.data.phases || []).find(function (x) { return x.id === phaseId; });
    editorDialog.innerHTML =
      '<div class="modal-head">' +
        '<h2>' + (isNew ? 'New Phase' : 'Edit Phase ' + esc(phaseId)) + '</h2>' +
        '<button type="button" class="icon-btn ghost" data-close-modal aria-label="Close">' + ICONS.x + '</button>' +
      '</div>' +
      '<form id="modalPhaseForm" class="modal-body">' +
        '<div class="form-grid-2">' +
          '<div class="field"><label for="mpId">Phase ID</label><input id="mpId" type="text" class="mono" value="' + esc(p.id) + '" placeholder="e.g. P6" required></div>' +
          '<div class="field"><label for="mpName">Name</label><input id="mpName" type="text" value="' + esc(p.name) + '" placeholder="Phase 6: Post-launch" required></div>' +
        '</div>' +
      '</form>' +
      '<div class="modal-foot">' +
        '<div>' + (!isNew ? '<button type="button" class="danger" id="btnDelPhase">' + ICONS.trash + ' Delete</button>' : '') + '</div>' +
        '<div class="row-wrap">' +
          '<button type="button" data-close-modal>Cancel</button>' +
          '<button type="submit" form="modalPhaseForm" class="primary">' + (isNew ? 'Create phase' : 'Save phase') + '</button>' +
        '</div>' +
      '</div>';

    editorDialog.querySelectorAll('[data-close-modal]').forEach(function (el) { el.addEventListener('click', closeEditor); });
    var delBtn = editorDialog.querySelector('#btnDelPhase');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        closeEditor();
        openConfirm('Delete phase ' + phaseId + '?', 'Features assigned to this phase will become unassigned (not deleted).', 'Delete phase', function () {
          commit(M.deletePhase(state.data, phaseId), 'Delete phase ' + phaseId, { toast: 'Deleted phase ' + phaseId });
        }, true);
      });
    }
    editorDialog.querySelector('#modalPhaseForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var id = editorDialog.querySelector('#mpId').value.trim();
      var name = editorDialog.querySelector('#mpName').value.trim();
      try {
        if (isNew) commit(M.addPhase(state.data, { id: id, name: name, features: [] }), 'Add phase ' + id, { toast: 'Added phase ' + id });
        else commit(M.updatePhase(state.data, phaseId, { id: id, name: name }), 'Update phase ' + id, { toast: 'Saved phase ' + id });
        closeEditor();
      } catch (err) {
        toast(err.message, true);
      }
    });
    editorDialog.showModal();
  }

  function openDecisionModal(decisionId) {
    var isNew = !decisionId;
    var d = isNew
      ? { id: '', name: '', status: 'open', blocks: [] }
      : M.deepClone((state.data.decisions || []).find(function (x) { return x.id === decisionId; }));
    var selected = {};
    (d.blocks || []).forEach(function (fid) { selected[fid] = true; });
    var statuses = M.getAllDecisionStatuses(state.data);
    var allFeats = M.getAllFeatures(state.data);

    editorDialog.innerHTML =
      '<div class="modal-head">' +
        '<h2>' + (isNew ? 'New Decision' : 'Edit ' + esc(decisionId)) + '</h2>' +
        '<button type="button" class="icon-btn ghost" data-close-modal aria-label="Close">' + ICONS.x + '</button>' +
      '</div>' +
      '<form id="modalDecForm" class="modal-body">' +
        '<div class="form-grid-3">' +
          '<div class="field"><label for="mdId">Decision ID</label><input id="mdId" type="text" class="mono" value="' + esc(d.id) + '" placeholder="e.g. D-P11" required></div>' +
          '<div class="field"><label for="mdStatus">Status</label><input id="mdStatus" list="mdStatusList" type="text" value="' + esc(d.status || 'open') + '"><datalist id="mdStatusList">' + statuses.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></div>' +
          '<div class="field"><label for="mdFilter">Filter features</label><input id="mdFilter" type="search" placeholder="Filter checklist…"></div>' +
        '</div>' +
        '<div class="field"><label for="mdName">Decision name</label><input id="mdName" type="text" value="' + esc(d.name) + '" placeholder="Short description of decision" required></div>' +
        '<div class="field"><label>Blocks features (<span id="mdSelCount">' + Object.keys(selected).length + '</span> selected)</label>' +
          '<div class="feature-picker" id="mdPicker">' +
            allFeats.map(function (r) {
              var fid = r.feature.id;
              return '<button type="button" class="chip-btn' + (selected[fid] ? ' selected' : '') + '" data-pick-feat="' + esc(fid) + '" data-search="' + esc((fid + ' ' + r.feature.title + ' ' + r.branch.name).toLowerCase()) + '">' +
                '<span class="mono">' + esc(fid) + '</span> ' + esc(r.feature.title) +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</form>' +
      '<div class="modal-foot">' +
        '<div>' + (!isNew ? '<button type="button" class="danger" id="btnModalDelDec">' + ICONS.trash + ' Delete</button>' : '') + '</div>' +
        '<div class="row-wrap">' +
          '<button type="button" data-close-modal>Cancel</button>' +
          '<button type="submit" form="modalDecForm" class="primary">' + (isNew ? 'Create decision' : 'Save decision') + '</button>' +
        '</div>' +
      '</div>';

    editorDialog.querySelectorAll('[data-close-modal]').forEach(function (el) { el.addEventListener('click', closeEditor); });
    var countEl = editorDialog.querySelector('#mdSelCount');
    editorDialog.querySelectorAll('[data-pick-feat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var fid = btn.dataset.pickFeat;
        if (selected[fid]) { delete selected[fid]; btn.classList.remove('selected'); }
        else { selected[fid] = true; btn.classList.add('selected'); }
        countEl.textContent = Object.keys(selected).length;
      });
    });
    editorDialog.querySelector('#mdFilter').addEventListener('input', function (e) {
      var q = e.target.value.trim().toLowerCase();
      editorDialog.querySelectorAll('[data-pick-feat]').forEach(function (btn) {
        btn.hidden = q && btn.dataset.search.indexOf(q) === -1;
      });
    });

    var delBtn = editorDialog.querySelector('#btnModalDelDec');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        closeEditor();
        openConfirm('Delete decision ' + decisionId + '?', 'Removes this decision from the roadmap.', 'Delete', function () {
          commit(M.deleteDecision(state.data, decisionId), 'Delete decision ' + decisionId, { toast: 'Deleted ' + decisionId });
        }, true);
      });
    }

    editorDialog.querySelector('#modalDecForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var id = editorDialog.querySelector('#mdId').value.trim();
      var name = editorDialog.querySelector('#mdName').value.trim();
      var status = editorDialog.querySelector('#mdStatus').value.trim() || 'open';
      var blocks = Object.keys(selected);
      try {
        if (isNew) commit(M.addDecision(state.data, { id: id, name: name, status: status, blocks: blocks }), 'Add decision ' + id, { toast: 'Added ' + id });
        else commit(M.updateDecision(state.data, decisionId, { id: id, name: name, status: status, blocks: blocks }), 'Update decision ' + id, { toast: 'Saved ' + id });
        closeEditor();
      } catch (err) {
        toast(err.message, true);
      }
    });
    editorDialog.showModal();
  }

  // ===== Global Event Bindings =====
  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });
  document.getElementById('btnUndo').addEventListener('click', doUndo);
  document.getElementById('btnRedo').addEventListener('click', doRedo);
  document.getElementById('btnHealthPill').addEventListener('click', function () {
    var stats = M.getStats(state.data);
    switchTab(stats.errorCount > 0 ? 'graph' : 'sync');
  });

  document.addEventListener('keydown', function (ev) {
    var tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !typing) {
      ev.preventDefault();
      if (ev.shiftKey) doRedo();
      else doUndo();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y' && !typing) {
      ev.preventDefault();
      doRedo();
    }
  });

  // Boot
  updateChrome();
  document.body.classList.toggle('map-mode', state.tab === 'map');
  renderActiveView();
  if (restoredDraft) {
    toast('Restored autosaved draft from ' + formatTime(lastSavedAt));
  }
})();
