(function () {
  'use strict';

  var inBrowser = typeof document !== 'undefined';
  var M = inBrowser ? window.CinderRoadmapModel : require('./model.js');
  var ARROW_GAP = 5; // px between a line's end and its target box. The arrow tip covers 4 of them.
  var GRAPH_INK = { std: '#5d7a92', mint: '#70e6c3', ember: '#ff8053', ice: '#60cdfa', warn: '#ffbe5c', err: '#ff6b6b' };
  // In Node only the pure graph builders are used, by check.cjs.
  if (!inBrowser) {
    module.exports = { buildFlowSvg: buildFlowSvg, buildDependsSvg: buildDependsSvg };
    return;
  }

  var STORAGE_KEY = 'cinder_roadmap_editor_draft_v1';
  var STORAGE_META_KEY = 'cinder_roadmap_editor_meta_v1';
  var COMPOSER_KEY = 'cinder_roadmap_composer_v1';
  var DB_NAME = 'cinder_roadmap_autosave_v1';
  var MAX_SNAPSHOTS = 15;
  var OPEN_WAIT = 1500;      // ms the start-up waits for IndexedDB before it looks for the disk
  var SNAPSHOT_GAP = 30000;  // ms between automatic snapshots
  var TYPE_WAIT = 350;       // ms of quiet before typed text is saved
  var TYPE_MAX = 1500;       // ms of non-stop typing before it is saved anyway
  var TYPE_STEP = 4000;      // a longer pause starts a new undo step
  var DISK_WAIT = 600;
  var DISK_MAX = 3000;
  var BEACON_MAX = 60000;    // browsers cap page-close beacons at 64 KB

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
    if (s == null) return '(none)';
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
  var hadDraft = false;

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
          hadDraft = true;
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
      zoom: null // null picks a readable size when the graph is first drawn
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

  // ===== Autosave 1: this browser (localStorage, mirrored to IndexedDB) =====
  // Every storage call may fail in private windows or on a full disk. The two stores back each other up.
  var idb = null;
  var idbReady = new Promise(function (ok) {
    try {
      var rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = function () {
        rq.result.createObjectStore('kv');
        rq.result.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true });
      };
      rq.onsuccess = function () {
        idb = rq.result;
        idb.onversionchange = idb.onclose = function () { if (idb) idb.close(); idb = null; };
        ok();
      };
      rq.onerror = function () { ok(); };
    } catch (e) { ok(); }
  });

  // Runs fn(store) in one transaction and resolves with its request's result once the data is stored.
  // Opening can take seconds on a busy disk. Work queues until then instead of being dropped.
  function idbRun(store, mode, fn) {
    return idbReady.then(function () {
      if (!idb) throw new Error('IndexedDB is unavailable');
      return new Promise(function (ok, no) {
        var tx = idb.transaction(store, mode);
        var rq = fn(tx.objectStore(store));
        tx.oncomplete = function () { ok(rq && rq.result); };
        tx.onerror = tx.onabort = function () { no(tx.error || new Error('IndexedDB write failed')); };
      });
    });
  }
  function idbGet(key) { return idbRun('kv', 'readonly', function (st) { return st.get(key); }).catch(function () { return undefined; }); }
  function idbPut(key, value) { return idbRun('kv', 'readwrite', function (st) { return st.put(value, key); }); }
  function idbDelete(key) { return idbRun('kv', 'readwrite', function (st) { return st.delete(key); }).catch(function () {}); }
  // Queued before anything can write, so a newer copy from last time is never overwritten unread.
  var idbBoot = Promise.all([idbGet('draft'), idbGet('composer'), idbGet('fileHandle')]);

  function currentText() { return M.serializeProject(state.data, 1); }

  function persistDraft(label) {
    var now = new Date().toISOString(), text = currentText(), local = false;
    try {
      localStorage.setItem(STORAGE_KEY, text);
      localStorage.setItem(STORAGE_META_KEY, JSON.stringify({ savedAt: now }));
      local = true;
    } catch (e) { /* full or blocked: IndexedDB below holds the newer copy, and boot picks the newest */ }
    idbPut('draft', { text: text, savedAt: now }).catch(function () {
      if (!local) toast('This browser could not autosave the draft. Export it from the Sync tab to keep it.', true);
    });
    if (local || idb) lastSavedAt = now;
    snapshot(label);
    scheduleDisk();
    return local || !!idb;
  }

  function commit(newData, label, opts) {
    live = null;
    state.data = history.push(newData, label || 'Edit');
    persistDraft(label);
    updateChrome();
    if (!opts || opts.render !== false) renderActiveView();
    if (opts && opts.toast) toast(opts.toast);
  }

  // ---------- typing ----------
  // One text box is being typed in at a time. `write` turns its text into a commitLive.
  var typing = null;
  var live = null; // the undo step that non-stop typing in one field keeps extending

  function typed(el, write) {
    if (typing && typing.el !== el) flushTyping();
    var now = Date.now();
    if (!typing) typing = { el: el, since: now };
    typing.write = write;
    clearTimeout(typing.timer);
    typing.timer = setTimeout(flushTyping, Math.max(0, Math.min(TYPE_WAIT, typing.since + TYPE_MAX - now)));
  }
  function flushTyping() {
    if (!typing) return;
    var t = typing;
    typing = null;
    clearTimeout(t.timer);
    t.write();
  }
  function sealTyping() { live = null; }

  // Saves without redrawing, so focus and the caret stay put. Returns false when nothing changed.
  function commitLive(newData, label, key) {
    if (M.serializeProject(newData, 0) === M.serializeProject(state.data, 0)) return false;
    var at = history.info(), now = Date.now();
    if (live && live.key === key && live.cursor === at.cursor && at.cursor === at.length - 1 && now - live.at < TYPE_STEP) history.undo();
    state.data = history.push(newData, label);
    live = { key: key, cursor: history.info().cursor, at: now };
    persistDraft(label);
    updateChrome();
    return true;
  }

  function stepHistory(move, msg) {
    flushTyping();
    live = null;
    var data = history[move]();
    if (!data) return;
    state.data = data;
    persistDraft(msg);
    updateChrome();
    renderActiveView();
    toast(msg);
  }
  function doUndo() { stepHistory('undo', 'Undid last change'); }
  function doRedo() { stepHistory('redo', 'Redid change'); }

  // ---------- composer scratchpad ----------
  // Text that is not part of the roadmap yet, by box: 'quick', 'add:<bubble>:<kind>' or 'modal:<kind>:<id>'.
  var scratch = readScratch() || { v: 1, savedAt: 0, drafts: {} };
  var scratchTimer = null;

  function readScratch() {
    try {
      var s = JSON.parse(localStorage.getItem(COMPOSER_KEY));
      return s && s.drafts && typeof s.drafts === 'object' ? s : null;
    } catch (e) { return null; }
  }
  function getScratch(key) { return scratch.drafts[key] || null; }
  function setScratch(key, draft) {
    // Another tab may have saved its own boxes since.
    var stored = readScratch();
    if (stored && stored.savedAt > scratch.savedAt) scratch = stored;
    if (draft && (draft.text || draft.note || draft.fields)) scratch.drafts[key] = Object.assign({}, draft, { at: Date.now() });
    else delete scratch.drafts[key];
    scratch.savedAt = Math.max(Date.now(), scratch.savedAt + 1);
    recoverKeys = recoverKeys.filter(function (k) { return k !== key; });
    renderRecovery();
    // Ordinary prompts are stored on the keystroke itself. Only huge ones wait for a pause.
    if (scratchSize() < 200000) writeScratchLocal();
    clearTimeout(scratchTimer);
    scratchTimer = setTimeout(flushScratch, TYPE_WAIT);
  }
  function scratchSize() {
    return Object.keys(scratch.drafts).reduce(function (n, k) { return n + draftText(scratch.drafts[k]).length; }, 0);
  }
  function writeScratchLocal() {
    try { localStorage.setItem(COMPOSER_KEY, JSON.stringify(scratch)); return true; } catch (e) { return false; }
  }
  function flushScratch() {
    if (!scratchTimer) return;
    clearTimeout(scratchTimer);
    scratchTimer = null;
    var local = writeScratchLocal();
    idbPut('composer', scratch).catch(function () {
      if (!local) toast('This browser cannot store unsent text. Copy it somewhere safe.', true);
    });
  }

  var LONG_FIELDS = ['miText', 'miNote', 'mfTitle', 'mfDetail', 'mfOptions', 'mfTest', 'mfNotes', 'mdName'];
  function draftText(d) {
    if (d.fields) return LONG_FIELDS.map(function (k) { return d.fields[k] || ''; }).filter(Boolean).join('\n\n');
    return d.text || d.note || '';
  }
  function wordCount(text) { return (text.match(/\S+/g) || []).length; }

  // ---------- recovery bar ----------
  var recoverKeys = [];
  function findUnsent() {
    recoverKeys = Object.keys(scratch.drafts).filter(function (k) {
      var t = draftText(scratch.drafts[k]).trim();
      return t.length >= 20 || wordCount(t) >= 4;
    }).sort(function (a, b) { return scratch.drafts[b].at - scratch.drafts[a].at; });
    renderRecovery();
  }
  function renderRecovery() {
    var bar = document.getElementById('recoveryBar'), key = recoverKeys[0];
    bar.hidden = !key;
    if (!key) { bar.innerHTML = ''; return; }
    var text = draftText(scratch.drafts[key]).trim(), words = wordCount(text);
    bar.innerHTML =
      '<p><strong>Recovered unsent prompt (' + words.toLocaleString('en-US') + ' word' + (words === 1 ? '' : 's') + ')</strong>' +
        '<span class="notice-text">' + esc(shortText(text.replace(/\s+/g, ' '), 90)) + (recoverKeys.length > 1 ? ' · ' + (recoverKeys.length - 1) + ' more after this' : '') + '</span></p>' +
      '<div class="notice-actions">' +
        '<button type="button" class="sm" data-recover="open">Open editor</button>' +
        '<button type="button" class="sm mint" data-recover="save">Save as idea</button>' +
        '<button type="button" class="sm danger" data-recover="discard">Discard</button>' +
      '</div>';
    bar.querySelector('[data-recover="open"]').addEventListener('click', function () { openDraft(key); });
    bar.querySelector('[data-recover="save"]').addEventListener('click', function () {
      var d = getScratch(key), branch = draftBranch(key, d);
      try {
        commit(M.addIdea(state.data, { title: draftText(d), note: d.text ? d.note : '', branch: branch }), 'Save recovered idea', { toast: 'Saved as an idea' + (branch ? ' in branch ' + branch : ' on the idea board') });
      } catch (e) { toast(e.message, true); return; }
      dropDraft(key);
    });
    bar.querySelector('[data-recover="discard"]').addEventListener('click', function () {
      openConfirm('Discard this unsent text?', words.toLocaleString('en-US') + ' words will be deleted: "' + shortText(text, 160) + '"', 'Discard', function () { dropDraft(key); toast('Discarded unsent text'); }, true);
    });
  }
  function dropDraft(key) {
    setScratch(key, null);
    if (bubbleMap) bubbleMap.syncComposer();
  }
  function draftBranch(key, d) {
    var m = /^add:b:(.+):idea$/.exec(key), id = d && d.branch != null ? d.branch : m ? m[1] : '';
    return (state.data.branches || []).some(function (b) { return b.id === id; }) ? id : '';
  }
  function openDraft(key) {
    var m = /^modal:(idea|feature|decision):(.*)$/.exec(key);
    if (m && m[2] === 'new') return m[1] === 'feature' ? openFeatureModal(null) : openDecisionModal(null);
    if (m && m[1] === 'feature' && M.findFeature(state.data, m[2])) return openFeatureModal(m[2]);
    if (m && m[1] === 'decision' && (state.data.decisions || []).some(function (d) { return d.id === m[2]; })) return openDecisionModal(m[2]);
    if (m && m[1] === 'idea' && (state.data.ideas || []).some(function (d) { return d.id === m[2]; })) return openIdeaModal(m[2]);
    openIdeaModal(null, { key: key, branch: draftBranch(key, getScratch(key)) });
  }

  // Keeps what is typed in a dialog until it is submitted. Only changed fields are kept, so reopening it later
  // cannot bring back old values of the others. `extra` covers state that is not in a form control.
  function bindFormDraft(key, form, extra) {
    var controls = Array.prototype.filter.call(form.querySelectorAll('input, textarea, select'), function (c) { return c.type !== 'search' && (c.id || c.name); });
    var name = function (c) { return c.type === 'checkbox' && c.name ? c.name + ':' + c.value : c.id; };
    var read = function (c) { return c.type === 'checkbox' ? c.checked : c.value; };
    var write = function (c, v) { if (c.type === 'checkbox') c.checked = v; else c.value = v; };
    var first = controls.map(read), firstExtra = extra ? extra.get() : null, done = false;
    var strip = null;
    function capture() {
      var fields = {};
      controls.forEach(function (c, i) { if (read(c) !== first[i]) fields[name(c)] = read(c); });
      if (extra && extra.get() !== firstExtra) fields.extra = extra.get();
      setScratch(key, Object.keys(fields).length ? { fields: fields } : null);
    }
    var kept = getScratch(key);
    if (kept && kept.fields) {
      controls.forEach(function (c) { if (name(c) in kept.fields) write(c, kept.fields[name(c)]); });
      if (extra && 'extra' in kept.fields) extra.set(kept.fields.extra);
      strip = document.createElement('div');
      strip.className = 'banner info draft-strip';
      strip.innerHTML = '<span>Restored your unsaved edits.</span><button type="button" class="sm">Discard them</button>';
      strip.querySelector('button').addEventListener('click', function () {
        controls.forEach(function (c, i) { write(c, first[i]); });
        if (extra) extra.set(firstExtra);
        setScratch(key, null);
        strip.remove();
      });
      form.prepend(strip);
    }
    form.addEventListener('input', capture);
    form.addEventListener('change', capture);
    editorDialog.onclose = function () {
      editorDialog.onclose = editorDialog.oncancel = null;
      if (!done && getScratch(key)) toast('Draft kept — reopen this editor to continue');
    };
    return { capture: capture, done: function () { done = true; setScratch(key, null); } };
  }

  // ---------- snapshots ----------
  var snaps = { list: [], lastText: null, lastAt: 0, timer: null, preview: null };

  function snapshot(label, force) {
    clearTimeout(snaps.timer);
    var text = currentText(), wait = snaps.lastAt + SNAPSHOT_GAP - Date.now();
    if (text === snaps.lastText) return Promise.resolve();
    if (!force && wait > 0) {
      snaps.timer = setTimeout(function () { snapshot(label); }, wait);
      return Promise.resolve();
    }
    return addSnapshot(text, label);
  }
  function addSnapshot(text, label) {
    var data = JSON.parse(text);
    snaps.lastText = text;
    snaps.lastAt = Date.now();
    return idbRun('snapshots', 'readwrite', function (st) {
      st.add({
        ts: new Date().toISOString(), label: label || 'Edit', text: text, words: wordCount(text),
        features: M.getAllFeatures(data).length, ideas: (data.ideas || []).length
      });
      var keys = st.getAllKeys();
      keys.onsuccess = function () { keys.result.slice(0, -MAX_SNAPSHOTS).forEach(function (id) { st.delete(id); }); };
    }).then(listSnapshots).catch(function () {});
  }
  function listSnapshots() {
    var list = [];
    return idbRun('snapshots', 'readonly', function (st) {
      // A cursor holds one snapshot's text at a time.
      st.openCursor(null, 'prev').onsuccess = function (ev) {
        var c = ev.target.result;
        if (!c) return;
        var r = c.value;
        if (!list.length && snaps.lastText === null) snaps.lastText = r.text;
        list.push({ id: r.id, ts: r.ts, label: r.label, features: r.features, ideas: r.ideas, words: r.words });
        c.continue();
      };
    }).catch(function () {}).then(function () {
      snaps.list = list;
      renderSnapshots();
    });
  }
  function readSnapshot(id) {
    return idbRun('snapshots', 'readonly', function (st) { return st.get(id); }).then(function (r) {
      var res = M.parseProjectJson(r ? r.text : '');
      if (!res.ok) throw new Error('That snapshot is no longer available');
      return { ts: r.ts, data: res.data };
    });
  }
  function renderSnapshots() {
    var box = document.getElementById('snapshotList');
    if (!box) return;
    document.getElementById('snapshotCount').textContent = snaps.list.length + ' of ' + MAX_SNAPSHOTS;
    box.innerHTML = snaps.list.length ? snaps.list.map(function (r) {
      return '<div class="snap-row">' +
        '<div class="snap-info"><strong>' + esc(new Date(r.ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })) + '</strong>' +
          '<span class="small sub">' + esc(shortText(r.label, 80)) + ' · ' + r.features + ' features · ' + r.ideas + ' idea' + (r.ideas === 1 ? '' : 's') + ' · ' + r.words.toLocaleString('en-US') + ' words</span></div>' +
        '<div class="row-wrap"><button type="button" class="sm" data-snap-view="' + r.id + '" aria-expanded="' + (snaps.preview === r.id) + '">' + (snaps.preview === r.id ? 'Hide' : 'Preview') + '</button>' +
          '<button type="button" class="sm mint" data-snap-restore="' + r.id + '">Restore</button></div>' +
        (snaps.preview === r.id ? '<div class="snap-preview" id="snapPreview"></div>' : '') +
      '</div>';
    }).join('') : '<p class="small sub">' + (idb ? 'No snapshots yet. The first edit makes one.' : 'This browser blocks IndexedDB, so snapshots are off.') + '</p>';
    box.querySelectorAll('[data-snap-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = Number(b.dataset.snapView);
        snaps.preview = snaps.preview === id ? null : id;
        renderSnapshots();
      });
    });
    box.querySelectorAll('[data-snap-restore]').forEach(function (b) {
      b.addEventListener('click', function () {
        flushTyping();
        readSnapshot(Number(b.dataset.snapRestore)).then(function (snap) {
          return snapshot('Before restoring a snapshot', true).then(function () {
            commit(snap.data, 'Restore snapshot', { toast: 'Restored the snapshot from ' + formatTime(snap.ts) + '. Undo brings your edits back.' });
          });
        }).catch(function (e) { toast(e.message, true); });
      });
    });
    var view = document.getElementById('snapPreview');
    if (view) readSnapshot(snaps.preview).then(function (snap) {
      var diff = M.diffProjects(state.data, snap.data);
      view.innerHTML = diff.hasChanges
        ? '<p class="small sub">Restoring makes ' + diff.totalChanges + ' change' + (diff.totalChanges === 1 ? '' : 's') + ':</p>' + renderDiffItems(diff)
        : '<p class="small sub">Same as the current roadmap.</p>';
    }).catch(function (e) { view.textContent = e.message; });
  }

  // ===== Autosave 2: roadmap/project.json on disk =====
  // 'server' posts to tools/roadmap_server.py. 'file' writes to a file the user linked. 'browser' has no disk.
  var disk = {
    mode: 'browser',
    state: 'saved',   // saved, saving, offline, choose (two versions differ) or locked (the file needs permission)
    version: null,    // what the file on disk was when last read or written
    synced: null,     // the text it held then
    base: null,       // the project first loaded from it, for Reset and the diff
    choice: null,     // the disk version waiting for a decision. Disk saves pause meanwhile
    handle: null,
    savedAt: null, note: '', timer: null, since: 0, retry: null, tries: 0, busy: null, sent: null, beacon: null,
    seq: 0, session: Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  };

  function diskActive() { return disk.mode !== 'browser' && disk.state !== 'locked' && !disk.choice; }
  function diskDirty() { return currentText() !== disk.synced; }
  function setDisk(st, note) {
    disk.state = st;
    disk.note = note || '';
    updatePill();
  }

  function scheduleDisk() {
    if (!diskActive()) return;
    if (!diskDirty()) {
      clearTimeout(disk.timer);
      disk.since = 0;
      if (!disk.busy) setDisk('saved');
      return;
    }
    if (disk.state === 'offline') { retryLater(); return; }
    setDisk('saving');
    var now = Date.now();
    if (!disk.since) disk.since = now;
    clearTimeout(disk.timer);
    disk.timer = setTimeout(pushDisk, Math.max(0, Math.min(DISK_WAIT, disk.since + DISK_MAX - now)));
  }

  function retryLater() {
    if (disk.retry) return;
    disk.retry = setTimeout(pushDisk, Math.min(30000, 3000 * Math.pow(2, disk.tries++)));
  }

  // Resolves true once the file on disk matches the editor.
  function pushDisk() {
    clearTimeout(disk.timer);
    clearTimeout(disk.retry);
    disk.retry = null;
    disk.since = 0;
    if (!diskActive()) return Promise.resolve(false);
    if (disk.busy) return disk.busy;
    if (!diskDirty()) { setDisk('saved'); return Promise.resolve(true); }
    var text = currentText();
    disk.beacon = null;
    setDisk('saving');
    disk.busy = (disk.mode === 'server' ? postServer(text) : writeLinked(text)).then(function (res) {
      disk.synced = text;
      disk.version = res.version;
      disk.savedAt = new Date().toISOString();
      disk.tries = 0;
      return true;
    }, function (err) {
      if (err.conflict) return settleConflict();
      if (err.locked) { setDisk('locked'); return false; }
      setDisk('offline', err.message);
      if (!err.refused) retryLater();
      return false;
    }).then(function (ok) {
      disk.busy = null;
      if (!ok) return false;
      return diskDirty() ? pushDisk() : (setDisk('saved'), true);
    });
    return disk.busy;
  }

  // The file changed under the editor. Only ask when the content really differs from what was last saved.
  function settleConflict() {
    return readDisk().then(function (rec) {
      if (rec.text === currentText() || rec.text === disk.synced) {
        disk.synced = rec.text;
        disk.version = rec.version;
        return true;
      }
      askVersion(rec, 'project.json changed outside this editor');
      return false;
    }, function (e) { setDisk('offline', e.message); retryLater(); return false; });
  }

  function apiUrl(extra) {
    return '/api/roadmap/save?session=' + disk.session + '&seq=' + (++disk.seq) + (disk.version ? '&base=' + encodeURIComponent(disk.version) : '') + (extra || '');
  }
  function request(url, opts, ms) {
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, ms);
    return fetch(url, Object.assign({ cache: 'no-store', signal: ctl.signal }, opts)).then(function (res) {
      return res.text().then(function (body) { return { status: res.status, headers: res.headers, body: body }; });
    }).finally(function () { clearTimeout(timer); });
  }
  function postServer(text) {
    var url = apiUrl();
    disk.sent = { text: text, seq: disk.seq };
    return request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text }, 20000).then(function (res) {
      var out = {};
      try { out = JSON.parse(res.body); } catch (e) { /* not our server */ }
      if (res.status === 200 && out.ok) return out;
      var err = new Error(out.error || 'The server answered ' + res.status);
      err.conflict = res.status === 409;
      err.refused = res.status === 400 || res.status === 413;
      throw err;
    });
  }

  // Resolves with {data, text, version, mtime}. data is null when the file is missing, empty or not a project.
  function readDisk() {
    if (disk.mode === 'file') {
      return disk.handle.getFile().then(function (f) {
        return f.text().then(function (body) { return diskRecord(body, f.lastModified + '-' + f.size, f.lastModified); });
      });
    }
    return request('/api/roadmap/project.json', {}, 10000).then(function (res) {
      if (res.status !== 200 && res.status !== 404) throw new Error('The server answered ' + res.status);
      return diskRecord(res.status === 200 ? res.body : '', res.headers.get('X-Roadmap-Version'), Number(res.headers.get('X-Roadmap-Mtime')) || 0);
    });
  }
  function diskRecord(body, version, mtime) {
    var res = body.trim() ? M.parseProjectJson(body) : { ok: false, empty: true };
    return { data: res.ok ? res.data : null, empty: !!res.empty, text: res.ok ? M.serializeProject(res.data, 1) : null, version: version, mtime: mtime };
  }

  // First contact with a file: take it, or ask when the draft here is newer.
  function meetDisk(rec, again) {
    flushTyping();
    var mine = currentText();
    var draftAt = hadDraft || history.info().length > 1 ? Date.parse(lastSavedAt || '') || 0 : 0;
    if (rec.empty) {
      disk.version = rec.version;
      disk.base = M.deepClone(state.data);
      return pushDisk();
    }
    if (rec.text === mine) return useDisk(rec);
    if (!rec.data || draftAt > rec.mtime) {
      // A save sent while the page was reloading may still be on its way.
      if (!again && disk.mode === 'server') {
        return new Promise(function (ok) { setTimeout(ok, 400); }).then(readDisk).then(function (r) { return meetDisk(r, true); });
      }
      askVersion(rec, rec.data ? 'Your browser draft is newer than project.json' : 'project.json on disk is not a valid roadmap');
      return false;
    }
    var kept = draftAt ? snapshot('Browser draft before loading project.json', true) : Promise.resolve();
    return kept.then(function () {
      useDisk(rec);
      toast(draftAt ? 'Loaded the newer project.json. Your older browser draft is in Auto-Snapshots.' : 'Loaded project.json from disk');
    });
  }

  function useDisk(rec, asEdit) {
    var changed = rec.text !== currentText();
    disk.version = rec.version;
    disk.synced = rec.text;
    disk.savedAt = new Date(rec.mtime).toISOString();
    disk.choice = null;
    disk.base = M.deepClone(rec.data);
    baseline = M.deepClone(rec.data);
    renderChoice();
    setDisk('saved');
    if (asEdit) commit(rec.data, 'Load project.json from disk');
    else {
      if (changed) {
        live = null;
        state.data = history.reset(rec.data, 'project.json from disk');
        persistDraft('Loaded project.json');
      }
      updateChrome();
      if (changed || state.tab === 'sync') renderActiveView();
    }
    // A page-close beacon can only patch text the server already has from this page.
    if (disk.mode === 'server' && rec.text.length > BEACON_MAX / 2) postServer(rec.text).catch(function () {});
    return true;
  }

  function askVersion(rec, title) {
    disk.choice = { rec: rec, title: title, mine: currentText() };
    setDisk('choose');
    renderChoice();
    toast(title + '. Choose a version at the top of the page.', true); // the bar may be scrolled out of view
  }
  function renderChoice() {
    var bar = document.getElementById('diskBar'), c = disk.choice;
    bar.hidden = !c;
    if (!c) { bar.innerHTML = ''; return; }
    var n = c.rec.data ? M.diffProjects(c.rec.data, state.data).totalChanges : 0;
    bar.innerHTML =
      '<p><strong>' + esc(c.title) + '</strong><span class="notice-text">' +
        (c.rec.data ? 'Draft ' + esc(formatTime(lastSavedAt)) + ' · file ' + esc(formatTime(new Date(c.rec.mtime).toISOString())) + (n ? ' · ' + n + ' difference' + (n === 1 ? '' : 's') : '') + '. ' : '') +
        'Disk saves wait for your choice. The other version stays in Auto-Snapshots.</span></p>' +
      '<div class="notice-actions">' +
        '<button type="button" class="sm mint" data-disk="mine">Sync browser draft to disk</button>' +
        (c.rec.data ? '<button type="button" class="sm" data-disk="theirs">Load disk file</button>' : '') +
      '</div>';
    bar.querySelector('[data-disk="mine"]').addEventListener('click', function () {
      flushTyping();
      (c.rec.text ? addSnapshot(c.rec.text, 'project.json before syncing the draft') : Promise.resolve()).then(function () {
        disk.choice = null;
        disk.version = c.rec.version;
        disk.synced = c.rec.text;
        if (c.rec.data) {
          disk.base = M.deepClone(c.rec.data);
          baseline = M.deepClone(c.rec.data);
        }
        renderChoice();
        updateChrome();
        return pushDisk();
      }).then(function (ok) { if (ok) toast('Synced your draft to project.json'); });
    });
    var load = bar.querySelector('[data-disk="theirs"]');
    if (load) load.addEventListener('click', function () {
      flushTyping();
      snapshot('Browser draft before loading project.json', true).then(function () {
        useDisk(c.rec, true);
        toast('Loaded project.json. Undo brings your draft back.');
      });
    });
  }

  // Picks up edits made by other tools while this page was in the background.
  function checkDisk() {
    if (!diskActive() || disk.busy || disk.state !== 'saved' || typing || editorDialog.open || confirmDialog.open) return;
    readDisk().then(function (rec) {
      if (!diskActive() || disk.busy || diskDirty() || rec.version === disk.version || !rec.data) return;
      if (rec.text === disk.synced) { disk.version = rec.version; return; }
      useDisk(rec, true);
      toast('Loaded newer changes from project.json. Undo brings the old version back.');
    }).catch(function () { /* the next save reports a lost connection */ });
  }

  function connectServer() {
    // Pages opened from file:// never touch the network.
    if (!/^https?:$/.test(location.protocol)) return Promise.resolve(false);
    return request('/api/roadmap/status', {}, 1500).then(function (res) {
      var s = res.status === 200 ? JSON.parse(res.body) : {};
      if (!s.ok || s.mode !== 'local-disk') return false;
      disk.mode = 'server';
      return readDisk().then(meetDisk).catch(function (e) { setDisk('offline', e.message); }).then(function () { return true; });
    }).catch(function () { return false; });
  }

  // ---------- linked file (no server) ----------
  // Matches the repository file, which escapes everything outside ASCII.
  function fileText(text) {
    return text.replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'); });
  }
  function writeLinked(text) {
    var version = function (f) { return f.lastModified + '-' + f.size; };
    return disk.handle.getFile().then(function (f) {
      if (disk.version && version(f) !== disk.version) { var e = new Error('changed'); e.conflict = true; throw e; }
      return disk.handle.createWritable();
    }).then(function (w) {
      return w.write(fileText(text)).then(function () { return w.close(); });
    }).then(function () { return disk.handle.getFile(); }).then(function (f) { return { version: version(f) }; }, function (e) {
      if (e.name === 'NotAllowedError') e.locked = true;
      throw e;
    });
  }
  function linkFile() {
    flushTyping();
    if (typeof window.showSaveFilePicker !== 'function') {
      downloadFile('project.json', currentText(), 'application/json');
      toast('This browser cannot link files. Downloaded project.json instead');
      return;
    }
    window.showSaveFilePicker({
      suggestedName: 'project.json',
      types: [{ description: 'JSON file', accept: { 'application/json': ['.json'] } }]
    }).then(function (handle) {
      // The save picker empties the file it returns, so the current roadmap is written straight away.
      Object.assign(disk, { mode: 'file', state: 'saving', handle: handle, version: null, synced: null, choice: null, base: M.deepClone(state.data) });
      idbPut('fileHandle', handle).catch(function () { /* linked for this visit only */ });
      renderChoice();
      return pushDisk().then(function (ok) {
        if (state.tab === 'sync') renderSync();
        toast(ok ? 'Linked. Every edit now saves to ' + handle.name : 'Could not write to that file yet', !ok);
      });
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      downloadFile('project.json', currentText(), 'application/json');
      toast('Linking is unavailable here. Downloaded project.json instead');
    });
  }
  function unlinkFile() {
    idbDelete('fileHandle');
    clearTimeout(disk.timer);
    clearTimeout(disk.retry);
    Object.assign(disk, { mode: 'browser', state: 'saved', handle: null, choice: null, base: null, retry: null });
    renderChoice();
    updatePill();
    renderSync();
    toast('Unlinked. Edits stay saved in this browser.');
  }
  // The file linked last time. Browsers may ask again before a page can write to it.
  function resumeFile(handle, ask) {
    if (!handle || !handle.queryPermission) return Promise.resolve(false);
    disk.handle = handle;
    disk.mode = 'file';
    return handle[ask ? 'requestPermission' : 'queryPermission']({ mode: 'readwrite' }).then(function (p) {
      if (p !== 'granted') { setDisk('locked'); return false; }
      disk.state = 'saving';
      return readDisk().then(meetDisk);
    }).catch(function (e) { setDisk('offline', e.message); return false; });
  }
  function reconnectDisk() {
    if (disk.state === 'locked') return resumeFile(disk.handle, true);
    // Never reached the file: compare versions before writing anything.
    if (!disk.version) return readDisk().then(meetDisk).catch(function (e) { setDisk('offline', e.message); });
    return pushDisk().then(function (ok) { if (ok) toast('Saved to project.json'); });
  }

  // ---------- leaving the page ----------
  // The debounce timers will not run again, so send what is left now. True if it is on its way.
  function sendBeacon() {
    var text = currentText();
    if (disk.beacon === text) return true;
    var blob = new Blob([text], { type: 'text/plain;charset=UTF-8' }), extra = '';
    if (blob.size > BEACON_MAX) {
      if (!disk.sent) return false;
      var a = disk.sent.text, start = 0, end = 0, max = Math.min(a.length, text.length);
      while (start < max && a[start] === text[start]) start++;
      while (end < max - start && a[a.length - 1 - end] === text[text.length - 1 - end]) end++;
      extra = '&splice=1&of=' + disk.sent.seq;
      blob = new Blob([JSON.stringify({ start: start, remove: a.length - start - end, insert: text.slice(start, text.length - end) })], { type: 'text/plain;charset=UTF-8' });
      if (blob.size > BEACON_MAX) return false;
    }
    var ok = false;
    try { ok = navigator.sendBeacon(apiUrl(extra), blob); } catch (e) { /* blocked */ }
    if (ok) {
      disk.beacon = text;
      disk.sent = { text: text, seq: disk.seq };
      disk.synced = null; // a beacon has no answer, so a page that stays open saves once more
    }
    return ok;
  }
  function flushAll() {
    flushTyping();
    flushScratch();
    if (!diskActive() || !diskDirty()) return true;
    if (disk.mode === 'server') return sendBeacon() && disk.state !== 'offline';
    pushDisk();
    return false;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushAll();
    else { scheduleDisk(); checkDisk(); }
  });
  window.addEventListener('focus', checkDisk);
  window.addEventListener('blur', flushTyping);
  window.addEventListener('pagehide', function () {
    // Fields outside the map save on change, which leaving the page would skip.
    var a = document.activeElement;
    if (a && a.matches('#view-links input')) a.blur();
    flushAll();
  });
  window.addEventListener('beforeunload', function (ev) {
    var safe = flushAll();
    if (disk.choice) safe = currentText() === disk.choice.mine;
    if (safe) return;
    // The text is safe in this browser. Only the file on disk is behind.
    ev.preventDefault();
    ev.returnValue = '';
  });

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

    pillInfo = { errors: stats.errorCount, changes: diff.totalChanges };
    updatePill();
  }

  var pillInfo = { errors: 0, changes: 0 };
  function diskLabel() {
    return { saved: 'Saved to project.json', saving: 'Saving…', offline: 'Disk offline · saved in browser', choose: 'Choose a version', locked: 'project.json needs permission' }[disk.state];
  }
  function updatePill() {
    var pill = document.getElementById('btnHealthPill'), act = document.getElementById('draftPillAct');
    var text, cls = '', n = pillInfo.changes, action = '';
    if (disk.mode === 'browser') {
      text = n ? n + ' change' + (n === 1 ? '' : 's') : 'Baseline';
      if (n) cls = ' dirty';
    } else {
      text = diskLabel();
      cls = ' disk-' + disk.state + (disk.state === 'saved' || disk.state === 'saving' ? '' : ' warn');
      action = { offline: 'Retry', locked: 'Allow' }[disk.state] || '';
    }
    if (pillInfo.errors) {
      cls += ' err';
      text = pillInfo.errors + ' err · ' + text;
    }
    pill.className = 'status-pill' + cls;
    document.getElementById('draftPillText').textContent = text;
    act.textContent = action;
    act.hidden = !action;
    // Phones show only the dot, so the words are also the button's name.
    var full = text + (disk.mode === 'browser' ? ' · saved in this browser' : '') + (action ? '. ' + action : '');
    pill.title = full + (disk.note ? ' (' + disk.note + ')' : '');
    pill.setAttribute('aria-label', full);
    var line = document.getElementById('diskStatus');
    if (line) line.innerHTML = diskStatusHtml();
  }
  function diskStatusHtml() {
    if (disk.mode === 'browser') return '<strong>Saved in this browser</strong> · ' + esc(formatTime(lastSavedAt));
    return '<strong>' + esc(diskLabel()) + '</strong>' + (disk.savedAt ? ' · last ' + esc(formatTime(disk.savedAt)) : '') + (disk.note ? ' · ' + esc(disk.note) : '');
  }

  function switchTab(tab) {
    flushTyping();
    state.tab = tab;
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      var active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) btn.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
    document.body.classList.toggle('map-mode', tab === 'map');
    ['map', 'board', 'features', 'decisions', 'graph', 'links', 'sync'].forEach(function (id) {
      var el = document.getElementById('view-' + id);
      if (!el) return;
      // The entrance zoom plays once per visit, not on every redraw.
      el.classList.toggle('enter', id === tab);
      el.hidden = id !== tab;
    });
    renderActiveView();
    window.scrollTo({ top: 0, behavior: 'auto' });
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
        commitLive: commitLive,
        typed: typed,
        flushTyping: flushTyping,
        sealTyping: sealTyping,
        scratch: { get: getScratch, set: setScratch },
        toast: toast,
        openConfirm: openConfirm,
        switchTab: switchTab,
        openFeatureModal: function (id) { openFeatureModal(id); },
        openBranchModal: function (id) { openBranchModal(id); },
        openDecisionModal: function (id) { openDecisionModal(id); },
        openIdeaModal: function (id, draft) { openIdeaModal(id, draft); }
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
  // Both builders are pure: data in, markup out. check.cjs tests their geometry in Node.

  function graphFrame(prefix, W, H, zoom, label, body) {
    var markers = Object.keys(GRAPH_INK).map(function (k) {
      return '<marker id="' + prefix + '-' + k + '" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,1 L10,5 L0,9 z" fill="' + GRAPH_INK[k] + '"/></marker>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" data-w="' + W + '" data-h="' + H + '" width="' + Math.round(W * zoom) + '" height="' + Math.round(H * zoom) + '" role="img" aria-label="' + label + '">' +
      '<defs>' + markers +
        '<pattern id="' + prefix + '-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#9cb0c1" stroke-opacity="0.07"/></pattern>' +
      '</defs>' +
      '<rect class="graph-grid" width="' + W + '" height="' + H + '" fill="url(#' + prefix + '-grid)"/>' + body +
    '</svg>';
  }

  function graphEdge(prefix, e, d, ink, width, opacity, dash) {
    return '<path class="graph-edge" data-edge="' + esc(e[0]) + '|' + esc(e[1]) + '" d="' + d + '" fill="none" stroke="' + GRAPH_INK[ink] + '" stroke-width="' + width + '" opacity="' + opacity + '"' + (dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linecap="butt" marker-end="url(#' + prefix + '-' + ink + ')"/>';
  }

  function clip(text, n) { return text.length > n ? text.slice(0, n - 1).trim() + '…' : text; }
  function px(n) { return String(Math.round(n * 10) / 10); }

  // Where the ray from a box center towards (tx, ty) leaves that box grown by `gap`.
  function boxExit(c, halfW, halfH, tx, ty, gap) {
    var dx = tx - c.x, dy = ty - c.y;
    if (!dx && !dy) dy = -1;
    var t = Math.min(dx ? (halfW + gap) / Math.abs(dx) : Infinity, dy ? (halfH + gap) / Math.abs(dy) : Infinity);
    return { x: c.x + dx * t, y: c.y + dy * t };
  }

  function buildFlowSvg(data, val, selectedId, zoom) {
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
    var nodeW = 184;
    var nodeH = 52;
    var rx = Math.max(260, n * 35);
    var ry = Math.max(170, n * 23);
    var W = Math.round(2 * (rx + nodeW / 2 + 40));
    var H = Math.round(2 * (ry + nodeH / 2 + 40));
    var cx = W / 2;
    var cy = H / 2;

    var pos = {};
    nodeIds.forEach(function (id, idx) {
      var ang = (-Math.PI / 2) + (idx * 2 * Math.PI) / n;
      pos[id] = { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) };
    });

    var linked = {};
    edges.forEach(function (e) {
      if (e[0] === selectedId) linked[e[1]] = true;
      if (e[1] === selectedId) linked[e[0]] = true;
    });
    var has = {};
    edges.forEach(function (e) { has[e[0] + '\u2192' + e[1]] = true; });

    function route(e, pull) {
      var a = pos[e[0]], b = pos[e[1]];
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var q = { x: mx + (cx - mx) * pull, y: my + (cy - my) * pull };
      if (has[e[1] + '\u2192' + e[0]]) {
        // Two-way pairs bow to opposite sides instead of drawing over each other.
        var d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        q.x -= ((b.y - a.y) / d) * 36;
        q.y += ((b.x - a.x) / d) * 36;
      }
      return { a: boxExit(a, nodeW / 2, nodeH / 2, q.x, q.y, 1), q: q, b: boxExit(b, nodeW / 2, nodeH / 2, q.x, q.y, ARROW_GAP) };
    }
    function hitsOther(r, e) {
      for (var i = 1; i < 40; i++) {
        var t = i / 40, u = 1 - t;
        var x = u * u * r.a.x + 2 * u * t * r.q.x + t * t * r.b.x;
        var y = u * u * r.a.y + 2 * u * t * r.q.y + t * t * r.b.y;
        for (var k = 0; k < n; k++) {
          var id = nodeIds[k];
          if (id !== e[0] && id !== e[1] && Math.abs(x - pos[id].x) < nodeW / 2 + 6 && Math.abs(y - pos[id].y) < nodeH / 2 + 6) return true;
        }
      }
      return false;
    }

    var edgeSvg = edges.map(function (e) {
      var isSel = selectedId && (e[0] === selectedId || e[1] === selectedId);
      var isAdv = (!bMap[e[0]] && fMap[e[0]]) || (!bMap[e[1]] && fMap[e[1]]);
      var isMissing = (!bMap[e[0]] && !fMap[e[0]]) || (!bMap[e[1]] && !fMap[e[1]]);
      var isCyc = !!cycleSet[e[0] + '\u2192' + e[1]];
      var ink = isMissing ? 'err' : isAdv ? 'warn' : isSel ? 'mint' : isCyc ? 'ember' : 'std';
      var d;
      if (e[0] === e[1]) {
        var c = pos[e[0]], right = c.x + nodeW / 2;
        d = 'M' + px(right) + ',' + px(c.y - 14) + ' C' + px(right + 32) + ',' + px(c.y - 14) + ' ' + px(right + 32) + ',' + px(c.y + 14) + ' ' + px(right + ARROW_GAP) + ',' + px(c.y + 14);
      } else {
        // Bow towards the middle, just enough to clear every other box.
        var pulls = [0.25, 0.4, 0.1, 0.55, 0.7, 0.85], r = null;
        for (var i = 0; i < pulls.length; i++) {
          r = route(e, pulls[i]);
          if (!hitsOther(r, e)) break;
        }
        d = 'M' + px(r.a.x) + ',' + px(r.a.y) + ' Q' + px(r.q.x) + ',' + px(r.q.y) + ' ' + px(r.b.x) + ',' + px(r.b.y);
      }
      return { top: isSel, svg: graphEdge('arr', e, d, ink, isSel || isMissing || isAdv ? 2.4 : 1.6, selectedId && !isSel ? 0.16 : 0.92) };
    }).sort(function (a, b) { return (a.top ? 1 : 0) - (b.top ? 1 : 0); }).map(function (x) { return x.svg; }).join('');

    var nodeSvg = nodeIds.map(function (id) {
      var p = pos[id];
      var b = bMap[id];
      var isFeat = !b && !!fMap[id];
      var isMiss = !b && !isFeat;
      var isSel = selectedId === id;
      var name = b ? b.name : (isFeat ? fMap[id].feature.title : 'Unknown ID');
      var fill = isSel ? '#1d3a3a' : isMiss ? '#2b1619' : isFeat ? '#2b2415' : '#131e27';
      var stroke = isSel || linked[id] ? '#70e6c3' : isMiss ? '#ff6b6b' : isFeat ? '#ffbe5c' : '#3b5164';
      var feats = b ? b.features || [] : [];
      var score = feats.reduce(function (s, f) { return s + (f.progress === 'done' ? 1 : f.progress === 'in_progress' ? 0.5 : 0); }, 0);
      var pct = feats.length ? score / feats.length : 0;
      var note = isMiss ? 'unknown' : isFeat ? 'feature ID' : feats.length ? Math.round(pct * 100) + '%' : 'empty';
      return '<g class="graph-node" data-svg-node="' + esc(id) + '" opacity="' + (selectedId && !isSel && !linked[id] ? 0.38 : 1) + '" transform="translate(' + px(p.x - nodeW / 2) + ',' + px(p.y - nodeH / 2) + ')">' +
        '<title>' + esc(id + ' · ' + name) + '</title>' +
        '<rect class="graph-box" width="' + nodeW + '" height="' + nodeH + '" rx="12" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (isSel ? 2.4 : 1.3) + '"/>' +
        '<text x="13" y="19" fill="' + (isMiss ? '#ff9c9c' : isFeat ? '#ffbe5c' : '#ff9973') + '" font-family="ui-monospace,Consolas,monospace" font-size="12" font-weight="700">' + esc(clip(id, 14)) + '</text>' +
        '<text x="' + (nodeW - 13) + '" y="19" text-anchor="end" fill="#a9bccb" font-family="ui-monospace,Consolas,monospace" font-size="11">' + note + '</text>' +
        '<text x="13" y="36" fill="#f4f8fb" font-family="Inter,sans-serif" font-size="12.5" font-weight="600">' + esc(clip(name, 23)) + '</text>' +
        (b ? '<rect x="13" y="43.5" width="' + (nodeW - 26) + '" height="2.5" rx="1.2" fill="#2a3b49"/>' + (pct ? '<rect x="13" y="43.5" width="' + px((nodeW - 26) * pct) + '" height="2.5" rx="1.2" fill="#70e6c3"/>' : '') : '') +
      '</g>';
    }).join('');

    return graphFrame('arr', W, H, zoom || 1, 'Branch flow graph', edgeSvg + nodeSvg);
  }

  // Straight runs joined by rounded corners.
  function roundedPath(pts, radius) {
    var d = 'M' + px(pts[0].x) + ',' + px(pts[0].y);
    for (var i = 1; i < pts.length - 1; i++) {
      var a = pts[i - 1], b = pts[i], c = pts[i + 1];
      var l1 = Math.hypot(b.x - a.x, b.y - a.y) || 1, l2 = Math.hypot(c.x - b.x, c.y - b.y) || 1;
      var r = Math.min(radius, l1 / 2, l2 / 2);
      d += ' L' + px(b.x + ((a.x - b.x) / l1) * r) + ',' + px(b.y + ((a.y - b.y) / l1) * r) +
        ' Q' + px(b.x) + ',' + px(b.y) + ' ' + px(b.x + ((c.x - b.x) / l2) * r) + ',' + px(b.y + ((c.y - b.y) / l2) * r);
    }
    var end = pts[pts.length - 1];
    return d + ' L' + px(end.x) + ',' + px(end.y);
  }

  // Everything reachable from `start` along `edges`, forwards (dir 0) or backwards (dir 1).
  function reach(edges, start, dir) {
    var seen = {}, queue = [start];
    seen[start] = true;
    while (queue.length) {
      var u = queue.shift();
      edges.forEach(function (e) {
        if (e[dir] === u && !seen[e[1 - dir]]) { seen[e[1 - dir]] = true; queue.push(e[1 - dir]); }
      });
    }
    return seen;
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
    var starts = queue.slice();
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
    // Nothing leads into a start node, so it can sit right before the first thing it needs.
    starts.forEach(function (id) {
      var next = Math.min.apply(null, adj[id].map(function (v) { return layer[v]; }));
      layer[id] = Math.max(0, next - 1);
    });

    var used = {};
    nodes.forEach(function (id) { used[layer[id]] = true; });
    var colKeys = Object.keys(used).map(Number).sort(function (a, b) { return a - b; });
    var colOf = {};
    nodes.forEach(function (id) { colOf[id] = colKeys.indexOf(layer[id]); });

    var nodeW = 184;
    var nodeH = 46;
    var laneH = 6;
    var gapX = 78;
    var gapY = 14;
    var padY = 26;

    // A line that skips columns gets its own lane between the boxes of each one it passes.
    // Lines to the same target share lanes, so they run as one bundle.
    var cols = colKeys.map(function () { return []; });
    var items = {};
    function addItem(key, col, h) {
      if (!items[key]) { items[key] = { key: key, h: h, col: col, prev: [], next: [], y: 0, order: 0 }; cols[col].push(items[key]); }
      return items[key];
    }
    nodes.slice().sort().forEach(function (id) { addItem('n:' + id, colOf[id], nodeH); });
    var backs = 0;
    var routes = filteredEdges.map(function (e) {
      var c0 = colOf[e[0]], c1 = colOf[e[1]];
      if (e[0] === e[1]) return { e: e, kind: 'self' };
      if (c1 <= c0) return { e: e, kind: 'back', lane: backs++ };
      var chain = [items['n:' + e[0]]];
      for (var c = c0 + 1; c < c1; c++) chain.push(addItem('l:' + e[1] + ':' + c, c, laneH));
      chain.push(items['n:' + e[1]]);
      for (var i = 1; i < chain.length; i++) {
        if (chain[i - 1].next.indexOf(chain[i]) === -1) { chain[i - 1].next.push(chain[i]); chain[i].prev.push(chain[i - 1]); }
      }
      return { e: e, kind: 'forward', chain: chain };
    });

    // Order each column by the average position of its neighbours to untangle crossings.
    function reorder(list) { list.forEach(function (it, i) { it.order = (i + 0.5) / list.length; }); }
    cols.forEach(reorder);
    function mean(list, field, fallback) {
      return list.length ? list.reduce(function (s, x) { return s + x[field]; }, 0) / list.length : fallback;
    }
    for (var sweep = 0; sweep < 12; sweep++) {
      var side = sweep % 2 ? 'next' : 'prev';
      (sweep % 2 ? cols.slice().reverse() : cols).forEach(function (list) {
        list.forEach(function (it) { it.want = mean(it[side], 'order', it.order); });
        list.sort(function (a, b) { return a.want - b.want || (a.key < b.key ? -1 : 1); });
        reorder(list);
      });
    }

    // Heights: start stacked, then drift towards the neighbours without overlapping.
    var colHeight = function (list) { return list.reduce(function (s, it) { return s + it.h; }, 0) + (list.length - 1) * gapY; };
    var bodyH = Math.max.apply(null, cols.map(colHeight).concat([188]));
    var headroom = backs ? 14 + backs * 9 : 0;
    var top = padY + headroom;
    var H = top + bodyH + padY;
    cols.forEach(function (list) {
      var y = top + (bodyH - colHeight(list)) / 2;
      list.forEach(function (it) { it.y = y + it.h / 2; y += it.h + gapY; });
    });
    for (var pass = 0; pass < 10; pass++) {
      (pass % 2 ? cols.slice().reverse() : cols).forEach(function (list) {
        var want = list.map(function (it) { return mean(it.prev.concat(it.next), 'y', it.y); });
        var sep = function (i) { return (list[i - 1].h + list[i].h) / 2 + gapY; };
        var i, down = [], up = [];
        // Two feasible stacks, one pushed down and one pushed up. Their average is feasible too.
        for (i = 0; i < list.length; i++) down[i] = Math.max(want[i], i ? down[i - 1] + sep(i) : top + list[0].h / 2);
        for (i = list.length - 1; i >= 0; i--) down[i] = Math.min(down[i], i < list.length - 1 ? down[i + 1] - sep(i + 1) : top + bodyH - list[i].h / 2);
        for (i = list.length - 1; i >= 0; i--) up[i] = Math.min(want[i], i < list.length - 1 ? up[i + 1] - sep(i + 1) : top + bodyH - list[i].h / 2);
        for (i = 0; i < list.length; i++) up[i] = Math.max(up[i], i ? up[i - 1] + sep(i) : top + list[0].h / 2);
        list.forEach(function (it, j) { it.y = (down[j] + up[j]) / 2; });
      });
    }

    var padX = backs ? 52 : 28;
    var W = Math.max(360, padX * 2 + cols.length * nodeW + (cols.length - 1) * gapX);
    var colX = function (c) { return padX + c * (nodeW + gapX); };

    // Lines meet a box at spread-out ports instead of one shared point.
    function port(it, other, side) {
      var list = it[side].slice().sort(function (a, b) { return a.y - b.y; });
      var step = Math.min(8, (nodeH - 18) / Math.max(1, list.length - 1));
      return it.y + (list.indexOf(other) - (list.length - 1) / 2) * step;
    }

    var sel = opts.selectedNode && nodeSet[opts.selectedNode] ? opts.selectedNode : '';
    var down = sel ? reach(filteredEdges, sel, 0) : {};
    var up = sel ? reach(filteredEdges, sel, 1) : {};

    var edgeSvg = routes.map(function (r) {
      var e = r.e, a = items['n:' + e[0]], b = items['n:' + e[1]], d;
      if (r.kind === 'self') {
        var sx = colX(a.col) + nodeW;
        d = 'M' + px(sx) + ',' + px(a.y - 12) + ' C' + px(sx + 26) + ',' + px(a.y - 12) + ' ' + px(sx + 26) + ',' + px(a.y + 12) + ' ' + px(sx + ARROW_GAP) + ',' + px(a.y + 12);
      } else if (r.kind === 'back') {
        // Up through the gap, over the top of every box, and down before the target.
        var j = r.lane % 5, laneY = padY + r.lane * 9;
        var x0 = colX(a.col) + nodeW, x1 = colX(b.col);
        var ay = a.y - 16 + j * 3, by = b.y - 16 + j * 3;
        d = roundedPath([{ x: x0, y: ay }, { x: x0 + 14 + j * 6, y: ay }, { x: x0 + 14 + j * 6, y: laneY }, { x: x1 - 20 - j * 6, y: laneY }, { x: x1 - 20 - j * 6, y: by }, { x: x1 - ARROW_GAP, y: by }], 9);
      } else {
        var x = colX(a.col) + nodeW, y = port(a, r.chain[1], 'next');
        d = 'M' + px(x) + ',' + px(y);
        for (var i = 1; i < r.chain.length; i++) {
          var it = r.chain[i], last = i === r.chain.length - 1;
          var nx = colX(it.col) - (last ? ARROW_GAP : 0), ny = last ? port(it, r.chain[i - 1], 'prev') : it.y;
          var mid = (x + nx) / 2;
          d += ' C' + px(mid) + ',' + px(y) + ' ' + px(mid) + ',' + px(ny) + ' ' + px(nx) + ',' + px(ny);
          if (!last) { nx += nodeW; d += ' L' + px(nx) + ',' + px(ny); }
          x = nx; y = ny;
        }
      }
      var isCyc = !!cycleSet[e[0] + '\u2192' + e[1]];
      var isMiss = !fMap[e[0]] || !fMap[e[1]];
      var isDown = down[e[0]] && down[e[1]], isUp = up[e[0]] && up[e[1]];
      var on = sel && (isDown || isUp), direct = sel && (e[0] === sel || e[1] === sel);
      var ink = isCyc || isMiss ? 'err' : isDown ? 'ember' : isUp ? 'ice' : 'std';
      return { rank: direct ? 2 : on ? 1 : 0, svg: graphEdge('dep', e, d, ink, direct || isCyc ? 2.4 : on ? 1.9 : 1.4, sel && !on ? 0.12 : 0.9, r.kind !== 'forward') };
    }).sort(function (p, q) { return p.rank - q.rank; }).map(function (x) { return x.svg; }).join('');

    var blocked = {};
    (data.decisions || []).forEach(function (dec) {
      if (String(dec.status).toLowerCase() === 'open') (dec.blocks || []).forEach(function (fid) { blocked[fid] = true; });
    });

    var nodeSvg = nodes.map(function (id) {
      var it = items['n:' + id];
      var entry = fMap[id];
      var isMiss = !entry;
      var isSel = sel === id;
      var title = entry ? entry.feature.title : 'Missing feature';
      var prog = entry ? entry.feature.progress : '';
      var fill = isSel ? '#24384a' : isMiss ? '#2b1619' : prog === 'done' ? '#11372e' : prog === 'in_progress' ? '#2a2114' : '#131e27';
      var stroke = isSel ? '#ffffff' : isMiss ? '#ff6b6b' : prog === 'done' ? '#70e6c3' : prog === 'in_progress' ? '#ffbe5c' : '#4c667c';
      var sx = nodeW - 16;
      var status = isMiss ? '<path d="M' + (sx - 4) + ',11 l8,8 m0,-8 l-8,8" stroke="#ff6b6b" stroke-width="1.8"/>'
        : prog === 'done' ? '<circle cx="' + sx + '" cy="15" r="6" fill="#70e6c3"/><path d="M' + (sx - 2.8) + ',15.2 l2,2.1 l3.7,-4.2" fill="none" stroke="#0b1117" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
        : prog === 'in_progress' ? '<circle cx="' + sx + '" cy="15" r="5.2" fill="none" stroke="#ffbe5c" stroke-width="1.6"/><path d="M' + sx + ',12 a3,3 0 0 1 0,6 z" fill="#ffbe5c"/>'
        : '<circle cx="' + sx + '" cy="15" r="5.2" fill="none" stroke="#7f98ac" stroke-width="1.6"/>';
      var label = isMiss ? 'missing' : prog === 'done' ? 'done' : prog === 'in_progress' ? 'in progress' : 'to do';
      return '<g class="graph-node" data-svg-node="' + esc(id) + '" opacity="' + (sel && !down[id] && !up[id] ? 0.32 : 1) + '" transform="translate(' + px(colX(it.col)) + ',' + px(it.y - nodeH / 2) + ')">' +
        '<title>' + esc(id + ' · ' + title + ' · ' + label + (blocked[id] ? ' · blocked by an open decision' : '')) + '</title>' +
        '<rect class="graph-box" width="' + nodeW + '" height="' + nodeH + '" rx="11" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (isSel ? 2.4 : 1.3) + '"/>' +
        '<text x="12" y="19" fill="' + (isMiss ? '#ff9c9c' : '#ff9973') + '" font-family="ui-monospace,Consolas,monospace" font-size="11.5" font-weight="700">' + esc(clip(id, 14)) + '</text>' +
        (blocked[id] ? '<text x="' + (sx - 13) + '" y="19" text-anchor="end" fill="#ff9c9c" font-family="ui-monospace,Consolas,monospace" font-size="10">blocked</text>' : '') + status +
        '<text x="12" y="36" fill="#f4f8fb" font-family="Inter,sans-serif" font-size="12" font-weight="600">' + esc(clip(title, 24)) + '</text>' +
      '</g>';
    }).join('');

    return graphFrame('dep', W, Math.ceil(H), opts.zoom || 1, 'Feature dependency graph', edgeSvg + nodeSvg);
  }

  var graphAnim = 0;
  function calm() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  // Zoom scales the drawn SVG in place, eased, keeping the point under the cursor (or the middle) still.
  function bindGraphZoom(port, keepScroll) {
    cancelAnimationFrame(graphAnim);
    var svg = port.querySelector('svg');
    var label = document.getElementById('btnZoomReset');
    var buttons = ['btnZoomOut', 'btnZoomReset', 'btnZoomIn', 'btnZoomFit'].map(function (id) { return document.getElementById(id); });
    if (!svg) { buttons.forEach(function (b) { b.disabled = true; }); label.textContent = '100%'; return; }
    var W = Number(svg.dataset.w), H = Number(svg.dataset.h);
    var fit = function () { return Math.max(0.08, Math.min(1.4, (port.clientWidth - 2) / W, (port.clientHeight - 2) / H)); };
    // Start fitted when that stays readable, otherwise at full size.
    if (state.graph.zoom == null) state.graph.zoom = fit() >= 0.86 ? fit() : 1;
    var shown = state.graph.zoom;

    function draw(z) {
      shown = z;
      svg.setAttribute('width', Math.round(W * z));
      svg.setAttribute('height', Math.round(H * z));
    }
    function name() { label.textContent = Math.round(state.graph.zoom * 100) + '%'; }
    function zoomTo(z, at) {
      state.graph.zoom = Math.max(0.08, Math.min(2.5, z));
      name();
      cancelAnimationFrame(graphAnim);
      var sx = at ? at.x : port.clientWidth / 2, sy = at ? at.y : port.clientHeight / 2;
      var step = function () {
        var left = Math.log(state.graph.zoom / shown), old = shown;
        // The graph is centred while it is smaller than the viewport, so measure from its own corner.
        var ox = Math.max(0, (port.clientWidth - W * old) / 2), oy = Math.max(0, (port.clientHeight - H * old) / 2);
        var wx = (port.scrollLeft + sx - ox) / old, wy = (port.scrollTop + sy - oy) / old;
        var done = calm() || Math.abs(left) < 0.004;
        draw(done ? state.graph.zoom : old * Math.exp(left * 0.26));
        port.scrollLeft = wx * shown - sx + Math.max(0, (port.clientWidth - W * shown) / 2);
        port.scrollTop = wy * shown - sy + Math.max(0, (port.clientHeight - H * shown) / 2);
        if (!done) graphAnim = requestAnimationFrame(step);
      };
      step();
    }
    draw(shown);
    name();
    if (keepScroll) { port.scrollLeft = keepScroll.x; port.scrollTop = keepScroll.y; }
    else port.scrollTop = (H * shown - port.clientHeight) / 2;

    buttons[0].addEventListener('click', function () { zoomTo(state.graph.zoom / 1.25); });
    buttons[1].addEventListener('click', function () { zoomTo(1); });
    buttons[2].addEventListener('click', function () { zoomTo(state.graph.zoom * 1.25); });
    buttons[3].addEventListener('click', function () { zoomTo(fit()); });
    // Ctrl+scroll or a trackpad pinch zooms. Plain scrolling still scrolls.
    port.addEventListener('wheel', function (ev) {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      var rect = port.getBoundingClientRect();
      var dy = Math.max(-240, Math.min(240, ev.deltaY));
      zoomTo(state.graph.zoom * Math.exp(-dy * (Math.abs(dy) < 50 ? 0.01 : 0.0022)), { x: ev.clientX - rect.left, y: ev.clientY - rect.top });
    }, { passive: false });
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
      ? buildFlowSvg(state.data, val, state.graph.selectedNode, state.graph.zoom)
      : buildDependsSvg(state.data, val, { branchFilter: state.graph.branchFilter, focusNode: state.graph.focusNode, selectedNode: state.graph.selectedNode, zoom: state.graph.zoom });
    var oldPort = root.querySelector('.svg-viewport');
    var keepScroll = oldPort && oldPort.dataset.mode === state.graph.mode ? { x: oldPort.scrollLeft, y: oldPort.scrollTop } : null;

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
            '<div class="row graph-zoom">' +
              '<button type="button" class="icon-btn" id="btnZoomOut" aria-label="Zoom out">−</button>' +
              '<button type="button" class="sm" id="btnZoomReset" title="Back to 100%"></button>' +
              '<button type="button" class="icon-btn" id="btnZoomIn" aria-label="Zoom in">+</button>' +
              '<button type="button" class="sm" id="btnZoomFit" title="Fit the whole graph">Fit</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        selNote +
        '<div class="svg-viewport" data-mode="' + state.graph.mode + '">' + svgHtml + '</div>' +
        '<div class="row-wrap small muted">' +
          (isFlow
            ? '<span>Tap a branch to follow its links.</span><span class="ink mint">Selected</span><span class="ink ember">Loop</span><span class="ink amber">Feature ID in flow</span><span class="ink red">Unknown ID</span>'
            : '<span>Tap a feature to trace its whole chain.</span><span class="ink ember">It needs</span><span class="ink ice">Needs it</span><span class="ink red">Loop or missing ID</span>') +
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
        state.graph.zoom = null;
        renderGraph();
      });
    });
    var bf = root.querySelector('#gBranchFlt');
    if (bf) bf.addEventListener('change', function (e) { state.graph.branchFilter = e.target.value; state.graph.focusNode = ''; state.graph.zoom = null; renderGraph(); });
    var fn = root.querySelector('#gFocusNode');
    if (fn) fn.addEventListener('change', function (e) { state.graph.focusNode = e.target.value; state.graph.zoom = null; renderGraph(); });
    bindGraphZoom(root.querySelector('.svg-viewport'), keepScroll);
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
    var canLink = typeof window.showSaveFilePicker === 'function';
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
          '<p>Every keystroke is saved. Link <code>project.json</code> or run the local server to save straight to disk.</p>' +
        '</div>' +
      '</div>' +

      '<div class="cli-box">' +
        '<div class="stack" style="gap:4px;">' +
          '<span class="kpi-label">After replacing roadmap/project.json, run:</span>' +
          '<pre>python3 tools/roadmap_graph.py && python3 tools/build_map.py</pre>' +
        '</div>' +
        '<button type="button" id="btnCopyCli">' + ICONS.copy + ' Copy CLI</button>' +
      '</div>' +

      '<div class="panel stack">' +
        '<div class="panel-head" style="margin-bottom:0;"><h2>Auto-Save to project.json</h2><span class="badge ' + (disk.mode === 'browser' ? '' : 'done') + '">' + { browser: 'browser only', server: 'live disk', file: 'linked file' }[disk.mode] + '</span></div>' +
        '<p class="small" id="diskStatus">' + diskStatusHtml() + '</p>' +
        (disk.mode === 'server'
          ? '<p class="small sub">Edits go to <code>roadmap/project.json</code> within a second. The previous version stays in <code>roadmap/.project.autosave.bak.json</code>, and PROGRESS.md and index.html are refreshed.</p>'
          : '<p class="small sub">' + (disk.mode === 'file'
              ? 'Edits go to <code>' + esc(disk.handle.name) + '</code>. Browsers may ask once per visit before writing to it.'
              : (canLink ? 'Pick <code>roadmap/project.json</code> once. The roadmap shown here replaces what is in the file, then every edit follows. ' : 'This browser cannot link files. ') +
                'Or run <code>python tools/roadmap_server.py</code> and open <code>127.0.0.1:4173</code>.') + '</p>') +
        (disk.mode === 'server' ? '' : '<div class="row-wrap">' +
          '<button type="button" class="mint" id="btnDirectSave">' + ICONS.save + (canLink ? (disk.mode === 'file' ? ' Link another file' : ' Link project.json for Auto-Save') : ' Save JSON') + '</button>' +
          (disk.mode === 'file' ? '<button type="button" id="btnUnlink">Unlink</button>' : '') +
        '</div>') +
      '</div>' +

      '<div class="sync-grid">' +
        '<div class="panel stack">' +
          '<div class="panel-head" style="margin-bottom:0;"><h2>Export & Draft Controls</h2><span class="badge">' + hInfo.cursor + ' undo step' + (hInfo.cursor === 1 ? '' : 's') + '</span></div>' +
          '<p class="small sub">Autosave: <strong>' + esc(formatTime(lastSavedAt)) + '</strong> · Undo stack: ' + hInfo.cursor + ' behind / ' + (hInfo.length - 1 - hInfo.cursor) + ' ahead</p>' +
          '<div class="row-wrap">' +
            '<button type="button" class="primary" id="btnDownloadJson">' + ICONS.download + ' Download project.json</button>' +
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
            '<button type="button" class="danger" id="btnResetBaseline">' + ICONS.reset + ' ' + (disk.base ? 'Reset to loaded file' : 'Reset to repo baseline') + '</button>' +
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
        '<div class="panel-head" style="margin-bottom:0;"><h2>Auto-Snapshots</h2><span class="badge" id="snapshotCount"></span></div>' +
        '<p class="small sub">The last ' + MAX_SNAPSHOTS + ' versions, kept in this browser. One is taken at most every ' + SNAPSHOT_GAP / 1000 + ' seconds while you edit. Restoring can be undone.</p>' +
        '<div class="row-wrap"><button type="button" id="btnSnapshotNow">' + ICONS.save + ' Snapshot now</button></div>' +
        '<div id="snapshotList" class="stack"></div>' +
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
    renderSnapshots();
    var linkBtn = root.querySelector('#btnDirectSave'), unlinkBtn = root.querySelector('#btnUnlink');
    if (linkBtn) linkBtn.addEventListener('click', linkFile);
    if (unlinkBtn) unlinkBtn.addEventListener('click', unlinkFile);
    root.querySelector('#btnSnapshotNow').addEventListener('click', function () {
      flushTyping();
      if (!idb) { toast('This browser blocks IndexedDB, so snapshots are off', true); return; }
      var same = currentText() === snaps.lastText;
      snapshot('Manual snapshot', true).then(function () { toast(same ? 'The newest snapshot already matches' : 'Snapshot saved'); });
    });
    root.querySelector('#btnCopyJson').addEventListener('click', function () { copyText(jsonText, 'Copied project.json'); });
    root.querySelector('#btnDownloadMd').addEventListener('click', function () {
      downloadFile('CINDER-roadmap-' + slugFileDate() + '.md', mdText, 'text/markdown');
      toast('Downloaded Markdown summary');
    });
    root.querySelector('#btnCopyMd').addEventListener('click', function () { copyText(mdText, 'Copied Markdown summary'); });
    root.querySelector('#btnSaveDraftNow').addEventListener('click', function () {
      var ok = persistDraft('Autosave now');
      if (disk.mode !== 'browser') reconnectDisk();
      renderSync();
      toast(ok ? 'Draft autosaved' : 'This browser could not store the draft', !ok);
    });
    root.querySelector('#btnToggleMdPreview').addEventListener('click', function () { state.sync.showMdPreview = !state.sync.showMdPreview; renderSync(); });
    root.querySelector('#btnToggleJsonPreview').addEventListener('click', function () { state.sync.showJsonPreview = !state.sync.showJsonPreview; renderSync(); });
    var readme = root.querySelector('#readmeEdit');
    readme.addEventListener('input', function () {
      typed(readme, function () { commitLive(M.updateReadme(state.data, readme.value), 'Edit _readme', '_readme'); });
    });
    readme.addEventListener('blur', function () { flushTyping(); sealTyping(); });
    root.querySelector('#btnResetBaseline').addEventListener('click', function () {
      openConfirm(
        disk.base ? 'Reset to the loaded file?' : 'Reset to repo baseline?',
        (disk.base ? 'This puts back project.json as it was when this page opened it, on disk too.' : 'This discards your local draft changes and restores the original embedded roadmap/project.json snapshot.') + ' Your current version is kept in Auto-Snapshots.',
        'Reset to baseline',
        function () {
          var target = disk.base || seedBaseline;
          snapshot('Before reset', true);
          live = null;
          baseline = M.deepClone(target);
          state.data = history.reset(M.deepClone(target), 'Baseline');
          if (disk.base) persistDraft('Reset');
          else {
            clearTimeout(snaps.timer);
            lastSavedAt = null;
            hadDraft = false;
            idbDelete('draft');
            try {
              localStorage.removeItem(STORAGE_KEY);
              localStorage.removeItem(STORAGE_META_KEY);
            } catch (e) { /* blocked */ }
          }
          updateChrome();
          renderActiveView();
          toast(disk.base ? 'Reset to the loaded file' : 'Reset to repo baseline');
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
        snapshot('Before import', true);
        live = null;
        baseline = M.deepClone(res.data);
        state.data = history.reset(res.data, 'Imported baseline');
        persistDraft('Import baseline');
        updateChrome();
        renderSync();
        toast('Imported and set as new baseline');
      } else {
        snapshot('Before import', true);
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
          draft.capture();
        });
      });
    };
    bindKv();
    var draft = bindFormDraft('modal:feature:' + (featureId || 'new'), editorDialog.querySelector('#modalFeatureForm'), {
      get: function () { return JSON.stringify(extraEntries); },
      set: function (json) {
        extraEntries = JSON.parse(json);
        editorDialog.querySelector('#mfKvList').innerHTML = renderKvRows();
        bindKv();
      }
    });
    if (cascadeWrap) cascadeWrap.hidden = idInput.value.trim() === featureId;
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
          draft.done();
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
        draft.done();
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
    var showPicks = function () {
      editorDialog.querySelectorAll('[data-pick-feat]').forEach(function (btn) { btn.classList.toggle('selected', !!selected[btn.dataset.pickFeat]); });
      countEl.textContent = Object.keys(selected).length;
    };
    var draft = bindFormDraft('modal:decision:' + (decisionId || 'new'), editorDialog.querySelector('#modalDecForm'), {
      get: function () { return Object.keys(selected).sort().join(' '); },
      set: function (ids) {
        selected = {};
        ids.split(' ').filter(Boolean).forEach(function (fid) { selected[fid] = true; });
        showPicks();
      }
    });
    editorDialog.querySelectorAll('[data-pick-feat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var fid = btn.dataset.pickFeat;
        if (selected[fid]) delete selected[fid];
        else selected[fid] = true;
        showPicks();
        draft.capture();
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
          draft.done();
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
        draft.done();
        closeEditor();
      } catch (err) {
        toast(err.message, true);
      }
    });
    editorDialog.showModal();
  }

  // Full-size idea editor. Text can be any length: nothing here counts towards a limit.
  // A new idea is typed straight into the scratchpad entry `from.key`, so closing the editor loses nothing.
  function openIdeaModal(ideaId, from) {
    var isNew = !ideaId, key = (from && from.key) || 'quick', kept = getScratch(key) || {}, submitted = false;
    var it = isNew ? { title: kept.text || (kept.fields ? draftText(kept) : ''), note: kept.note, branch: kept.branch != null ? kept.branch : from && from.branch } : (state.data.ideas || []).find(function (x) { return x.id === ideaId; });
    if (!it) return;
    editorDialog.innerHTML =
      '<div class="modal-head">' +
        '<h2>' + (isNew ? 'New idea' : 'Edit idea ' + esc(ideaId)) + '</h2>' +
        '<button type="button" class="icon-btn ghost" data-close-modal aria-label="Close">' + ICONS.x + '</button>' +
      '</div>' +
      '<form id="modalIdeaForm" class="modal-body idea-editor">' +
        '<div class="field"><label for="miText">Idea or prompt</label><textarea id="miText" required placeholder="Write or paste as much as you like">' + esc(it.title) + '</textarea><span class="small sub" id="miCount"></span></div>' +
        '<div class="field"><label for="miNote">Note</label><textarea id="miNote" class="short" placeholder="Why, how, what it could become">' + esc(it.note || '') + '</textarea></div>' +
        '<div class="field"><label for="miBranch">Belongs to</label><select id="miBranch"><option value="">Idea board (no branch)</option>' +
          (state.data.branches || []).map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === it.branch ? ' selected' : '') + '>' + esc(b.id + ' · ' + b.name) + '</option>'; }).join('') +
        '</select></div>' +
      '</form>' +
      '<div class="modal-foot">' +
        '<span class="small sub">Ctrl+Enter saves</span>' +
        '<div class="row-wrap">' +
          '<button type="button" data-close-modal>' + (isNew ? 'Keep draft' : 'Cancel') + '</button>' +
          '<button type="submit" form="modalIdeaForm" class="primary">' + (isNew ? 'Add idea' : 'Save idea') + '</button>' +
        '</div>' +
      '</div>';

    var text = editorDialog.querySelector('#miText'), note = editorDialog.querySelector('#miNote'), branch = editorDialog.querySelector('#miBranch');
    function count() {
      var words = (text.value.match(/\S+/g) || []).length;
      editorDialog.querySelector('#miCount').textContent = text.value.length.toLocaleString('en-US') + ' characters · ' + words.toLocaleString('en-US') + ' words · no limit';
    }
    function save() {
      if (!text.value.trim()) return false;
      var idea = { title: text.value.trim(), note: note.value, branch: branch.value };
      try {
        if (isNew) commit(M.addIdea(state.data, idea), 'Add idea', { toast: 'Idea added' });
        else commit(M.updateIdea(state.data, ideaId, idea), 'Edit idea ' + ideaId, { toast: 'Saved idea ' + ideaId });
      } catch (err) {
        toast(err.message, true);
        return false;
      }
      submitted = true;
      if (isNew) dropDraft(key);
      else draft.done();
      return true;
    }
    var draft = isNew ? null : bindFormDraft('modal:idea:' + ideaId, editorDialog.querySelector('#modalIdeaForm'));
    var branchPicked = isNew && kept.branch != null;
    function keep(ev) {
      if (ev.target === branch) branchPicked = true;
      setScratch(key, { text: text.value, note: note.value, branch: branchPicked ? branch.value : null });
      if (bubbleMap) bubbleMap.syncComposer();
    }
    text.addEventListener('input', count);
    if (isNew) ['input', 'change'].forEach(function (t) { editorDialog.querySelector('#modalIdeaForm').addEventListener(t, keep); });
    editorDialog.querySelectorAll('[data-close-modal]').forEach(function (b) { b.addEventListener('click', closeEditor); });
    editorDialog.querySelector('#modalIdeaForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (save()) closeEditor();
    });
    editorDialog.querySelector('#modalIdeaForm').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); if (save()) closeEditor(); }
    });
    // Escape keeps edits to a saved idea, so a stray key press cannot throw away long text. Undo reverts them.
    if (!isNew) editorDialog.oncancel = function () {
      if (text.value.trim() !== it.title || note.value !== (it.note || '') || branch.value !== (it.branch || '')) save();
    };
    if (isNew) editorDialog.onclose = function () {
      editorDialog.onclose = null;
      if (submitted || !getScratch(key)) return;
      var box = document.querySelector('.bm-quick-in');
      if (key === 'quick' && box && box.getClientRects().length) { toast('Draft kept — click + Idea to add'); return; }
      // Landscape phones hide the brainstorm box, so the bar offers the text instead.
      recoverKeys = [key].concat(recoverKeys);
      renderRecovery();
      toast('Draft kept');
    };
    count();
    editorDialog.showModal();
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  }

  // ===== Global Event Bindings =====
  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });
  document.getElementById('btnUndo').addEventListener('click', doUndo);
  document.getElementById('btnRedo').addEventListener('click', doRedo);
  document.getElementById('btnHealthPill').addEventListener('click', function () {
    if (disk.state === 'offline' || disk.state === 'locked') { reconnectDisk(); return; }
    if (disk.choice) { document.getElementById('diskBar').scrollIntoView({ block: 'center' }); return; }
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
  findUnsent();
  if (restoredDraft) {
    toast('Restored autosaved draft from ' + formatTime(lastSavedAt));
  }

  // IndexedDB holds the newer copy when localStorage was full, blocked or cleared. Then look for the disk.
  var bootSavedAt = hadDraft ? lastSavedAt : null;
  var bootScratchAt = scratch.savedAt;
  var recovered = idbBoot.then(function (kept) {
    var draft = kept[0], composer = kept[1];
    if (composer && composer.drafts && composer.savedAt > bootScratchAt) {
      if (scratch.savedAt === bootScratchAt) scratch = composer;
      else {
        // Something was typed before this older text could be read. Keep both.
        Object.keys(composer.drafts).forEach(function (k) {
          scratch.drafts[scratch.drafts[k] ? 'kept:' + k : k] = composer.drafts[k];
        });
        idbPut('composer', scratch).catch(function () {});
      }
      writeScratchLocal();
      if (bubbleMap) bubbleMap.syncComposer();
      findUnsent();
    } else if (bootScratchAt > ((composer && composer.savedAt) || 0)) idbPut('composer', scratch).catch(function () {}); // the page closed before the mirror was written
    if (bootSavedAt && (!draft || draft.savedAt < bootSavedAt)) idbPut('draft', { text: currentText(), savedAt: lastSavedAt || bootSavedAt }).catch(function () {});
    var res = draft && (!bootSavedAt || draft.savedAt > bootSavedAt) ? M.parseProjectJson(draft.text) : null;
    if (res && res.ok) {
      flushTyping();
      hadDraft = true;
      // Too late to swap it in once something was edited or loaded from disk.
      if (lastSavedAt !== bootSavedAt || disk.mode !== 'browser') addSnapshot(draft.text, 'Newer draft from last time');
      else {
        lastSavedAt = draft.savedAt;
        state.data = history.reset(res.data, 'Recovered draft');
        updateChrome();
        renderActiveView();
        toast('Restored autosaved draft from ' + formatTime(lastSavedAt));
      }
    }
    return listSnapshots().then(function () {
      // The first recovery point is what this visit started with.
      if (hadDraft) return snapshot('Opened the editor', true);
    });
  });
  Promise.race([recovered, new Promise(function (ok) { setTimeout(ok, OPEN_WAIT); })]).then(connectServer).then(function (server) {
    return server || idbBoot.then(function (kept) { return disk.mode === 'browser' && resumeFile(kept[2]); });
  }).then(function () { if (state.tab === 'sync') renderSync(); });
})();
