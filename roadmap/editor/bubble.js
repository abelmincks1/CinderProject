/* CINDER Roadmap Editor — Bubble Map
 * Zoomable circle-pack of the whole project roadmap: branches hold feature
 * bubbles, decisions and brainstorm ideas get their own bubbles. Every bubble
 * is editable from the inspector, and features can be dragged onto other
 * bubbles to move, link or block them. Pure DOM + inline SVG, no libraries.
 *
 * Layout math (packing, enclosing, hit-testing) is exported for Node checks.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CinderBubbleMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ===================== Layout (pure) =====================
  var EPS = 1e-6;

  function tangentPoints(a, b, r) {
    // Centers where a circle of radius r touches both a and b from outside.
    var da = a.r + r, db = b.r + r;
    var dx = b.x - a.x, dy = b.y - a.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < EPS || d > da + db || d < Math.abs(da - db)) return [];
    var l = (da * da - db * db + d * d) / (2 * d);
    var h2 = da * da - l * l;
    if (h2 < 0) return [];
    var h = Math.sqrt(h2);
    var mx = a.x + (dx * l) / d, my = a.y + (dy * l) / d;
    return [
      { x: mx + (h * -dy) / d, y: my + (h * dx) / d },
      { x: mx - (h * -dy) / d, y: my - (h * dx) / d }
    ];
  }

  function overlapsAny(p, r, placed) {
    for (var i = 0; i < placed.length; i++) {
      var q = placed[i];
      var dx = p.x - q.x, dy = p.y - q.y;
      var min = q.r + r - 1e-4;
      if (dx * dx + dy * dy < min * min) return true;
    }
    return false;
  }

  // Greedy front packing: each circle goes to the free tangent spot nearest
  // the running centroid. Children keep their given order.
  function packSiblings(circles) {
    var placed = [];
    circles.forEach(function (c, i) {
      if (i === 0) { c.x = 0; c.y = 0; placed.push(c); return; }
      if (i === 1) {
        var a = placed[0];
        c.x = a.x + a.r + c.r; c.y = a.y; placed.push(c); return;
      }
      var cx = 0, cy = 0, wsum = 0;
      placed.forEach(function (q) { var w = q.r * q.r; cx += q.x * w; cy += q.y * w; wsum += w; });
      cx /= wsum; cy /= wsum;
      var best = null, bestD = Infinity;
      for (var m = 0; m < placed.length; m++) {
        for (var n = m + 1; n < placed.length; n++) {
          var pts = tangentPoints(placed[m], placed[n], c.r);
          for (var k = 0; k < pts.length; k++) {
            var p = pts[k];
            if (overlapsAny(p, c.r, placed)) continue;
            var dd = (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy);
            if (dd < bestD) { bestD = dd; best = p; }
          }
        }
      }
      if (!best) {
        // Fallback: outside everything on the +x side.
        var maxX = -Infinity;
        placed.forEach(function (q) { maxX = Math.max(maxX, q.x + q.r); });
        best = { x: maxX + c.r, y: 0 };
      }
      c.x = best.x; c.y = best.y; placed.push(c);
    });
    return placed;
  }

  // Approximate smallest enclosing circle of circles (Badoiu–Clarkson style).
  function encloseCircles(circles) {
    if (!circles.length) return { x: 0, y: 0, r: 0 };
    if (circles.length === 1) return { x: circles[0].x, y: circles[0].y, r: circles[0].r };
    var cx = 0, cy = 0;
    circles.forEach(function (c) { cx += c.x; cy += c.y; });
    cx /= circles.length; cy /= circles.length;
    for (var it = 1; it <= 160; it++) {
      var far = null, farD = -1;
      for (var i = 0; i < circles.length; i++) {
        var c = circles[i];
        var d = Math.sqrt((c.x - cx) * (c.x - cx) + (c.y - cy) * (c.y - cy)) + c.r;
        if (d > farD) { farD = d; far = c; }
      }
      var dist = Math.sqrt((far.x - cx) * (far.x - cx) + (far.y - cy) * (far.y - cy));
      if (dist < EPS) break;
      // Point on the far circle's outer edge, relative to the current center.
      var ex = far.x + ((far.x - cx) / dist) * far.r;
      var ey = far.y + ((far.y - cy) / dist) * far.r;
      var step = 1 / (it + 1);
      cx += (ex - cx) * step;
      cy += (ey - cy) * step;
    }
    var r = 0;
    circles.forEach(function (c) {
      r = Math.max(r, Math.sqrt((c.x - cx) * (c.x - cx) + (c.y - cy) * (c.y - cy)) + c.r);
    });
    return { x: cx, y: cy, r: r };
  }

  // node: { leafR?, children? }. Sets node.r and child x/y relative to node.
  function packNode(node) {
    var kids = node.children || [];
    if (!kids.length) { node.r = node.leafR || 1; return node.r; }
    kids.forEach(packNode);
    packSiblings(kids);
    var enc = encloseCircles(kids);
    kids.forEach(function (k) { k.x -= enc.x; k.y -= enc.y; });
    var pad = Math.max(0.18, enc.r * 0.05) + (node.labelPad || 0);
    node.r = Math.max(enc.r + pad, node.minR || 0);
    return node.r;
  }

  function absolutize(node, ox, oy, depth, parent) {
    node.ax = ox + (node.x || 0);
    node.ay = oy + (node.y || 0);
    node.depth = depth;
    node.parent = parent || null;
    (node.children || []).forEach(function (k) { absolutize(k, node.ax, node.ay, depth + 1, node); });
  }

  function layoutTree(rootNode) {
    rootNode.x = 0; rootNode.y = 0;
    packNode(rootNode);
    absolutize(rootNode, 0, 0, 0, null);
    return rootNode;
  }

  function walk(node, fn) {
    fn(node);
    (node.children || []).forEach(function (k) { walk(k, fn); });
  }

  // Deepest node containing (x, y) in layout units, skipping `skipId`.
  function hitTest(rootNode, x, y, skipId) {
    var hit = null;
    (function visit(n) {
      if (n.id === skipId) return;
      var dx = x - n.ax, dy = y - n.ay;
      if (dx * dx + dy * dy > n.r * n.r) return;
      hit = n;
      (n.children || []).forEach(visit);
    })(rootNode);
    return hit;
  }

  // ===================== Tree from project data =====================
  var SCORE = { done: 1, in_progress: 0.5, not_started: 0 };

  function buildTree(M, data) {
    var rows = M.getAllFeatures(data);
    var rowById = {};
    rows.forEach(function (r) { rowById[r.feature.id] = r; });
    var ideas = Array.isArray(data.ideas) ? data.ideas : [];
    var nodes = {};

    function mk(o) { nodes[o.id] = o; return o; }

    var root = mk({ id: 'root', kind: 'root', label: 'CINDER roadmap', children: [] });

    (data.branches || []).forEach(function (b) {
      var kids = (b.features || []).map(function (f) {
        var r = rowById[f.id];
        return mk({ id: 'f:' + f.id, kind: 'feature', ref: f, row: r, leafR: 1, label: f.title, code: f.id });
      });
      ideas.filter(function (it) { return it && it.branch === b.id; }).forEach(function (it) {
        kids.push(mk({ id: 'i:' + it.id, kind: 'idea', ref: it, leafR: 0.62, label: it.title, code: it.id }));
      });
      var done = 0, score = 0, n = 0;
      (b.features || []).forEach(function (f) {
        n++;
        if (f.progress === 'done') done++;
        score += SCORE[f.progress] || 0;
      });
      root.children.push(mk({
        id: 'b:' + b.id, kind: 'branch', ref: b, label: b.name, code: b.id,
        children: kids, minR: 1.7, labelPad: 0.35,
        stats: { total: n, done: done, pct: n ? score / n : 0 }
      }));
    });

    var decKids = (data.decisions || []).map(function (d) {
      return mk({ id: 'd:' + d.id, kind: 'decision', ref: d, leafR: 0.85, label: d.name, code: d.id });
    });
    root.children.push(mk({ id: 'g:decisions', kind: 'group', group: 'decisions', label: 'Decisions', code: 'D', children: decKids, minR: 1.7, labelPad: 0.35 }));

    var loose = ideas.filter(function (it) { return it && !it.branch; }).map(function (it) {
      return mk({ id: 'i:' + it.id, kind: 'idea', ref: it, leafR: 0.62, label: it.title, code: it.id });
    });
    root.children.push(mk({ id: 'g:ideas', kind: 'group', group: 'ideas', label: 'Idea board', code: '✦', children: loose, minR: 1.7, labelPad: 0.35 }));

    layoutTree(root);
    return { root: root, nodes: nodes, rowById: rowById };
  }

  function wrapText(text, maxChars, maxLines) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!cur) cur = w;
      else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
      if (lines.length === maxLines) break;
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    var used = lines.join(' ').split(/\s+/).filter(Boolean).length;
    if (used < words.length && lines.length) {
      var last = lines[lines.length - 1];
      lines[lines.length - 1] = (last.length > maxChars - 1 ? last.slice(0, maxChars - 1) : last) + '…';
    }
    return lines.map(function (l) { return l.length > maxChars + 1 ? l.slice(0, maxChars) + '…' : l; });
  }

  // ===================== UI =====================
  var SVGNS = 'http://www.w3.org/2000/svg';

  var STATE_COLORS = {
    'Proposed': '#6e8395', 'Owner direction': '#ffbe5c', 'Documented': '#60cdfa', 'Established': '#70e6c3',
    'Prototype': '#b48cff', 'In review': '#ff9973', 'Open decision': '#ff6b6b', 'Approved': '#3fd28b',
    'Revise': '#ffd166', 'Deferred': '#4c5c6a', 'Rejected': '#8a3b3b'
  };
  var PHASE_COLORS = ['#ff8053', '#ffbe5c', '#70e6c3', '#60cdfa', '#b48cff', '#ff6bb5', '#9cb0c1', '#3fd28b'];
  var PROGRESS_COLORS = { done: '#70e6c3', in_progress: '#ffbe5c', not_started: '#3a4d5d' };
  var PROGRESS_LABEL = { not_started: 'To do', in_progress: 'In progress', done: 'Done' };

  function mount(el, ctx) {
    var M = ctx.M, esc = ctx.esc;
    var ui = {
      focus: 'root', sel: 'root', color: 'progress', links: 'selected', query: '',
      view: { x: 0, y: 0, r: 1 }, anim: null, tree: null, w: 0, h: 0, drag: null, dropTarget: null
    };

    el.innerHTML =
      '<div class="bm-wrap">' +
        '<div class="bm-toolbar">' +
          '<nav class="bm-crumbs" aria-label="Map location"></nav>' +
          '<div class="bm-tools">' +
            '<input type="search" class="bm-search" placeholder="Search bubbles  ( / )" aria-label="Search the roadmap">' +
            '<div class="segmented bm-seg" data-seg="color" role="group" aria-label="Colour by">' +
              '<button type="button" data-v="progress">Progress</button><button type="button" data-v="state">Design</button><button type="button" data-v="phase">Phase</button>' +
            '</div>' +
            '<div class="segmented bm-seg" data-seg="links" role="group" aria-label="Links">' +
              '<button type="button" data-v="off" title="Hide link arrows">Links off</button><button type="button" data-v="selected" title="Arrows for the selected bubble">Selected</button><button type="button" data-v="all" title="Every dependency arrow">All</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<form class="bm-quick" autocomplete="off">' +
          '<span class="bm-quick-label">Brainstorm</span>' +
          '<input type="text" class="bm-quick-in" maxlength="200" placeholder="Type an idea and press Enter" aria-label="New idea">' +
          '<button type="submit" class="sm mint">+ Idea</button>' +
        '</form>' +
        '<div class="bm-body">' +
          '<div class="bm-stage" tabindex="0" aria-label="Roadmap bubble map. Click a bubble to zoom in; Escape zooms out.">' +
            '<svg class="bm-svg" role="presentation"></svg>' +
            '<div class="bm-labels" aria-hidden="true"></div>' +
            '<div class="bm-ghost" hidden></div>' +
            '<div class="bm-hint"></div>' +
            '<div class="bm-zoom">' +
              '<button type="button" class="icon-btn" data-zoom="out" title="Zoom out (Esc)" aria-label="Zoom out">−</button>' +
              '<button type="button" class="icon-btn" data-zoom="home" title="Whole project" aria-label="Show whole project">⌂</button>' +
            '</div>' +
            '<div class="bm-legend"></div>' +
          '</div>' +
          '<aside class="bm-panel" aria-label="Selected bubble"></aside>' +
        '</div>' +
      '</div>';

    var stage = el.querySelector('.bm-stage');
    var svg = el.querySelector('.bm-svg');
    var labelsEl = el.querySelector('.bm-labels');
    var panelEl = el.querySelector('.bm-panel');
    var ghost = el.querySelector('.bm-ghost');
    var hintEl = el.querySelector('.bm-hint');

    var gWorld = document.createElementNS(SVGNS, 'g');
    var gLinks = document.createElementNS(SVGNS, 'g');
    gLinks.setAttribute('class', 'bm-links');
    svg.appendChild(gWorld);
    svg.appendChild(gLinks);
    svg.insertAdjacentHTML('afterbegin',
      '<defs>' +
        '<marker id="bmArrowOut" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#ff8053"/></marker>' +
        '<marker id="bmArrowIn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#60cdfa"/></marker>' +
        '<marker id="bmArrowDec" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#ff6b6b"/></marker>' +
        '<marker id="bmArrowFlow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#70e6c3"/></marker>' +
      '</defs>');

    var circleEls = {};
    var pendingFocus = null;

    // ---------- helpers ----------
    function data() { return ctx.getData(); }
    function node(id) { return ui.tree && ui.tree.nodes[id]; }
    function apply(fn, label, msg) {
      try {
        var next = fn(data());
        ctx.commit(next, label, { toast: msg });
      } catch (e) {
        ctx.toast(e.message || String(e), true);
      }
    }
    function phasesOf(fid) {
      return (data().phases || []).filter(function (p) { return (p.features || []).indexOf(fid) !== -1; });
    }
    function phaseIndex(pid) {
      var ps = data().phases || [];
      for (var i = 0; i < ps.length; i++) if (ps[i].id === pid) return i;
      return -1;
    }
    function nextBranchId() {
      var max = 0;
      (data().branches || []).forEach(function (b) { if (/^\d+$/.test(b.id)) max = Math.max(max, parseInt(b.id, 10)); });
      var id = max + 1;
      return id < 10 ? '0' + id : String(id);
    }
    function nextDecisionId() {
      var n = 1, ids = {};
      (data().decisions || []).forEach(function (d) { ids[d.id] = true; });
      while (ids['D-N' + n]) n++;
      return 'D-N' + n;
    }

    function fillFor(n) {
      if (n.kind === 'feature') {
        var f = n.ref;
        if (ui.color === 'state') return STATE_COLORS[f.state] || '#6e8395';
        if (ui.color === 'phase') {
          var ps = phasesOf(f.id);
          return ps.length ? PHASE_COLORS[phaseIndex(ps[0].id) % PHASE_COLORS.length] : '#2a3946';
        }
        return PROGRESS_COLORS[f.progress] || PROGRESS_COLORS.not_started;
      }
      if (n.kind === 'decision') {
        var s = String(n.ref.status || '').toLowerCase();
        return s === 'decided' ? '#2f8f74' : s === 'open' ? '#b9474a' : '#4c5c6a';
      }
      if (n.kind === 'idea') return 'rgba(96,205,250,0.22)';
      if (n.kind === 'root') return 'transparent';
      return 'rgba(25,38,48,0.78)';
    }

    function strokeFor(n) {
      if (n.kind === 'feature' && n.row && n.row.blockedByOpen.length) return '#ff6b6b';
      if (n.kind === 'idea') return '#60cdfa';
      if (n.kind === 'branch' || n.kind === 'group') return '#354a5c';
      return 'rgba(0,0,0,0.35)';
    }

    function matches(n) {
      var q = ui.query.trim().toLowerCase();
      if (!q) return true;
      var hay = [n.code, n.label];
      if (n.kind === 'feature') hay.push(n.ref.detail, n.ref.options, n.ref.test, n.ref.notes, n.ref.state, (n.ref.tags || []).join(' '));
      if (n.kind === 'idea') hay.push(n.ref.note);
      if (n.kind === 'decision') hay.push(n.ref.status);
      return hay.join(' ').toLowerCase().indexOf(q) !== -1;
    }

    // ---------- build / draw ----------
    function rebuild() {
      ui.tree = buildTree(M, data());
      if (!node(ui.focus)) ui.focus = 'root';
      if (!node(ui.sel)) ui.sel = ui.focus;
      gWorld.textContent = '';
      circleEls = {};
      walk(ui.tree.root, function (n) {
        if (n.kind === 'root') return;
        var c = document.createElementNS(SVGNS, 'circle');
        c.setAttribute('cx', n.ax);
        c.setAttribute('cy', n.ay);
        c.setAttribute('r', n.r);
        c.setAttribute('class', 'bm-c bm-' + n.kind + (n.kind === 'feature' && n.row && n.row.blockedByOpen.length ? ' blocked' : ''));
        c.dataset.id = n.id;
        gWorld.appendChild(c);
        circleEls[n.id] = c;
        if (n.kind === 'branch' && n.stats.total) {
          // Progress ring: done counts 1, in progress counts 0.5.
          var ring = document.createElementNS(SVGNS, 'path');
          ring.setAttribute('d', arcPath(n.ax, n.ay, n.r - 0.05, n.stats.pct));
          ring.setAttribute('class', 'bm-ring');
          if (n.stats.pct > 0) gWorld.appendChild(ring);
        }
      });
      restyle();
      if (!ui.anim) setView(targetView(node(ui.focus)));
      renderCrumbs();
      renderPanel();
      renderLegend();
    }

    function arcPath(cx, cy, r, frac) {
      var f = Math.max(0, Math.min(1, frac));
      if (f >= 0.9999) {
        return 'M' + cx + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy + r) + 'A' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy - r);
      }
      var a = -Math.PI / 2 + f * 2 * Math.PI;
      var ex = cx + r * Math.cos(a), ey = cy + r * Math.sin(a);
      return 'M' + cx + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 ' + (f > 0.5 ? 1 : 0) + ' 1 ' + ex + ' ' + ey;
    }

    function restyle() {
      Object.keys(circleEls).forEach(function (id) {
        var n = node(id), c = circleEls[id];
        c.setAttribute('fill', fillFor(n));
        c.setAttribute('stroke', id === ui.sel ? '#ffffff' : ui.dropTarget === id ? '#ff8053' : strokeFor(n));
        c.classList.toggle('sel', id === ui.sel);
        c.classList.toggle('drop', ui.dropTarget === id);
        c.classList.toggle('dim', !!ui.query.trim() && !matches(n) && n.kind !== 'branch' && n.kind !== 'group');
        c.classList.toggle('hit', !!ui.query.trim() && matches(n));
      });
    }

    function targetView(n) {
      if (!n) n = ui.tree.root;
      return { x: n.ax, y: n.ay, r: n.r };
    }

    function size() {
      var body = el.querySelector('.bm-body');
      if (window.innerWidth > 860 || (window.innerHeight <= 460 && window.innerWidth >= 560)) {
        var top = body.getBoundingClientRect().top + window.scrollY;
        body.style.height = Math.max(window.innerHeight <= 460 ? 240 : 420, window.innerHeight - top - 12) + 'px';
      } else body.style.height = '';
      var rect = stage.getBoundingClientRect();
      ui.w = Math.max(200, rect.width);
      ui.h = Math.max(200, rect.height);
      svg.setAttribute('viewBox', '0 0 ' + ui.w + ' ' + ui.h);
    }

    function scale() { return Math.min(ui.w, ui.h) / (2 * ui.view.r * 1.04); }
    function toScreen(x, y) {
      var k = scale();
      return { x: (x - ui.view.x) * k + ui.w / 2, y: (y - ui.view.y) * k + ui.h / 2 };
    }
    function toWorld(sx, sy) {
      var k = scale();
      return { x: (sx - ui.w / 2) / k + ui.view.x, y: (sy - ui.h / 2) / k + ui.view.y };
    }

    function setView(v) {
      ui.view = v;
      var k = scale();
      gWorld.setAttribute('transform', 'translate(' + (ui.w / 2) + ' ' + (ui.h / 2) + ') scale(' + k + ') translate(' + (-v.x) + ' ' + (-v.y) + ')');
      drawLabels();
      drawLinks();
      hintEl.hidden = ui.focus !== 'root';
    }

    function animateTo(n, instant) {
      var to = targetView(n);
      if (ui.anim) cancelAnimationFrame(ui.anim.raf);
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (instant || reduce) { ui.anim = null; setView(to); return; }
      var from = { x: ui.view.x, y: ui.view.y, r: ui.view.r };
      var t0 = performance.now(), dur = 520;
      function frame(t) {
        var p = Math.min(1, (t - t0) / dur);
        var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        // Zoom in log space so the scale change feels even.
        var lr = Math.log(from.r) + (Math.log(to.r) - Math.log(from.r)) * e;
        setView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, r: Math.exp(lr) });
        if (p < 1) ui.anim = { raf: requestAnimationFrame(frame) };
        else ui.anim = null;
      }
      ui.anim = { raf: requestAnimationFrame(frame) };
    }

    function drawLabels() {
      if (!ui.tree) return;
      var k = scale();
      var f = node(ui.focus) || ui.tree.root;
      var html = [];
      walk(ui.tree.root, function (n) {
        if (n.kind === 'root') return;
        var sr = n.r * k;
        var isChild = n.parent === f;
        var isGrand = n.parent && n.parent.parent === f;
        var isFocus = n === f;
        if (!isChild && !isGrand && !isFocus) return;
        var p = toScreen(n.ax, n.ay);
        if (p.x + sr < -40 || p.x - sr > ui.w + 40 || p.y + sr < -40 || p.y - sr > ui.h + 40) return;
        var dim = ui.query.trim() && !matches(n) ? ' dim' : '';
        var cls = 'bm-l bm-l-' + n.kind + dim + (n.id === ui.sel ? ' sel' : '');
        if (isFocus) {
          if (n.kind === 'branch' || n.kind === 'group') {
            var top = p.y - sr + Math.min(26, sr * 0.08);
            html.push('<div class="bm-l bm-l-title" style="left:' + p.x + 'px;top:' + Math.max(18, top) + 'px">' + esc(n.code + ' · ' + n.label) + '</div>');
          }
          return;
        }
        if (isGrand) {
          if (sr < 26 || n.kind === 'idea') return;
          html.push('<div class="' + cls + ' tiny" style="left:' + p.x + 'px;top:' + p.y + 'px">' + esc(n.code) + '</div>');
          return;
        }
        if (sr < 16) return;
        var inner = '';
        var container = n.kind === 'branch' || n.kind === 'group';
        var sc = container ? Math.max(0.62, Math.min(1.3, sr / 105)) : Math.max(0.8, Math.min(1.55, sr / 78));
        var charW = (container ? 8.2 : 6.6) * sc;
        var maxChars = Math.max(5, Math.floor((sr * 1.45) / charW));
        var maxLines = sr > 70 ? 4 : sr > 46 ? 3 : sr > 30 ? 2 : 1;
        if (container) {
          inner = '<b class="code">' + esc(n.code) + '</b>';
          if (sr >= 34) inner += '<span class="name">' + wrapText(n.label, maxChars, sr > 80 ? 2 : 1).map(esc).join('<br>') + '</span>';
          if (sr >= 52) {
            if (n.kind === 'branch') {
              inner += '<span class="meta">' + (n.stats.total ? n.stats.done + '/' + n.stats.total + ' done · ' + Math.round(n.stats.pct * 100) + '%' : 'empty') + '</span>';
            } else {
              inner += '<span class="meta">' + n.children.length + (n.group === 'ideas' ? ' idea' : ' decision') + (n.children.length === 1 ? '' : 's') + '</span>';
            }
          }
        } else if (n.kind === 'feature') {
          inner = '<b class="code">' + esc(n.code) + '</b>' +
            (sr > 30 ? '<span class="name">' + wrapText(n.label, maxChars, maxLines).map(esc).join('<br>') + '</span>' : '') +
            (sr > 58 ? '<span class="meta">' + esc(PROGRESS_LABEL[n.ref.progress] || n.ref.progress) + (n.row.blockedByOpen.length ? ' · blocked' : '') + '</span>' : '');
        } else if (n.kind === 'decision') {
          inner = '<b class="code">' + esc(n.code) + '</b>' +
            (sr > 30 ? '<span class="name">' + wrapText(n.label, maxChars, maxLines).map(esc).join('<br>') + '</span>' : '') +
            (sr > 52 ? '<span class="meta">' + esc(n.ref.status) + '</span>' : '');
        } else if (n.kind === 'idea') {
          inner = (sr > 24 ? '<span class="name">' + wrapText(n.label, maxChars, maxLines).map(esc).join('<br>') + '</span>' : '<b class="code">✦</b>');
        }
        html.push('<div class="' + cls + '" style="left:' + p.x + 'px;top:' + p.y + 'px;--s:' + sc.toFixed(2) + ';max-width:' + Math.round(sr * 1.8) + 'px">' + inner + '</div>');
      });
      labelsEl.innerHTML = html.join('');
    }

    function curve(a, b, k) {
      // Bowed path between two bubble edges, in screen space.
      var pa = toScreen(a.ax, a.ay), pb = toScreen(b.ax, b.ay);
      var dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var ra = a.r * k, rb = b.r * k + 3;
      if (d <= ra + rb) return null;
      var sx = pa.x + (dx / d) * ra, sy = pa.y + (dy / d) * ra;
      var ex = pb.x - (dx / d) * rb, ey = pb.y - (dy / d) * rb;
      var bow = Math.min(60, d * 0.18);
      var mx = (sx + ex) / 2 - (dy / d) * bow, my = (sy + ey) / 2 + (dx / d) * bow;
      return 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + 'Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
    }

    function drawLinks() {
      gLinks.textContent = '';
      if (!ui.tree || ui.links === 'off') return;
      var k = scale();
      var d = data();
      var parts = [];
      function add(aId, bId, cls, marker) {
        var a = node(aId), b = node(bId);
        if (!a || !b) return;
        var path = curve(a, b, k);
        if (path) parts.push('<path class="bm-link ' + cls + '" d="' + path + '" marker-end="url(#' + marker + ')"/>');
      }
      var sel = node(ui.sel);
      if (ui.links === 'all') {
        (d.depends || []).forEach(function (e) { add('f:' + e[0], 'f:' + e[1], 'dep faint', 'bmArrowOut'); });
        if (ui.focus === 'root') (d.flow || []).forEach(function (e) { add('b:' + e[0], 'b:' + e[1], 'flow faint', 'bmArrowFlow'); });
      }
      if (sel && sel.kind === 'feature') {
        var fid = sel.ref.id;
        (d.depends || []).forEach(function (e) {
          if (e[0] === fid) add('f:' + e[0], 'f:' + e[1], 'dep', 'bmArrowOut');
          if (e[1] === fid) add('f:' + e[0], 'f:' + e[1], 'depin', 'bmArrowIn');
        });
        (d.decisions || []).forEach(function (dec) {
          if ((dec.blocks || []).indexOf(fid) !== -1) add('d:' + dec.id, 'f:' + fid, 'dec', 'bmArrowDec');
        });
      } else if (sel && sel.kind === 'decision') {
        (sel.ref.blocks || []).forEach(function (fid) { add(sel.id, 'f:' + fid, 'dec', 'bmArrowDec'); });
      } else if (sel && sel.kind === 'branch') {
        (d.flow || []).forEach(function (e) {
          if (e[0] === sel.ref.id || e[1] === sel.ref.id) add('b:' + e[0], 'b:' + e[1], 'flow', 'bmArrowFlow');
        });
      }
      gLinks.innerHTML = parts.join('');
    }

    function renderLegend() {
      var items;
      if (ui.color === 'progress') {
        items = [['done', 'Done'], ['in_progress', 'In progress'], ['not_started', 'To do']].map(function (p) {
          return '<span><i style="background:' + PROGRESS_COLORS[p[0]] + '"></i>' + p[1] + '</span>';
        });
      } else if (ui.color === 'state') {
        var used = {};
        M.getAllFeatures(data()).forEach(function (r) { used[r.feature.state] = true; });
        items = Object.keys(used).map(function (s) { return '<span><i style="background:' + (STATE_COLORS[s] || '#6e8395') + '"></i>' + esc(s) + '</span>'; });
      } else {
        items = (data().phases || []).map(function (p, i) {
          return '<span><i style="background:' + PHASE_COLORS[i % PHASE_COLORS.length] + '"></i>' + esc(p.id) + '</span>';
        });
        items.push('<span><i style="background:#2a3946"></i>No phase</span>');
      }
      items.push('<span><i class="ring-red"></i>Blocked by open decision</span>');
      items.push('<span><i class="ring-ice"></i>Idea</span>');
      el.querySelector('.bm-legend').innerHTML = items.join('');
      el.querySelectorAll('.bm-seg').forEach(function (seg) {
        var key = seg.dataset.seg;
        seg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b.dataset.v === ui[key]); });
      });
      hintEl.textContent = 'Tap a bubble to zoom in and edit · drag a feature onto a branch to move it, onto a feature to add a dependency, onto a decision to block it';
    }

    function renderCrumbs() {
      var f = node(ui.focus) || ui.tree.root;
      var chain = [];
      for (var n = f; n; n = n.parent) chain.unshift(n);
      var s = node(ui.sel);
      if (s && s !== f && s.parent === f && !(s.children && s.children.length)) chain.push(s);
      el.querySelector('.bm-crumbs').innerHTML = chain.map(function (n, i) {
        var txt = n.kind === 'root' ? 'Project' : (n.code ? n.code + ' · ' : '') + n.label;
        return (i ? '<span class="sep">›</span>' : '') + '<button type="button" class="crumb' + (i === chain.length - 1 ? ' cur' : '') + '" data-crumb="' + esc(n.id) + '">' + esc(txt) + '</button>';
      }).join('');
    }

    // ---------- navigation ----------
    function go(id, opts) {
      var n = node(id);
      if (!n) return;
      var isContainer = n.kind === 'root' || n.kind === 'branch' || n.kind === 'group';
      var newFocus = isContainer ? n : (n.parent || ui.tree.root);
      ui.sel = n.id;
      var changed = newFocus.id !== ui.focus;
      ui.focus = newFocus.id;
      restyle();
      if (changed || (opts && opts.reframe)) animateTo(newFocus, opts && opts.instant);
      else { drawLabels(); drawLinks(); }
      renderCrumbs();
      renderPanel();
    }

    function zoomOut() {
      var f = node(ui.focus);
      if (f && f.parent) go(f.parent.id);
      else go('root');
    }

    // ---------- inspector ----------
    function opt(v, label, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    function field(label, inner, cls) { return '<label class="bm-field' + (cls ? ' ' + cls : '') + '"><span>' + esc(label) + '</span>' + inner + '</label>'; }
    function area(key, val, ph, rows) { return '<textarea data-k="' + key + '" rows="' + (rows || 3) + '" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>'; }
    function chip(label, attrs, cls) { return '<span class="bm-chip ' + (cls || '') + '"><button type="button" class="bm-chip-go" ' + attrs + '>' + esc(label) + '</button></span>'; }
    function chipX(label, goAttrs, xAttrs, cls) {
      return '<span class="bm-chip ' + (cls || '') + '"><button type="button" class="bm-chip-go" ' + goAttrs + '>' + esc(label) + '</button><button type="button" class="bm-chip-x" ' + xAttrs + ' aria-label="Remove ' + esc(label) + '">×</button></span>';
    }
    function featureOptions(excludeIds) {
      var ex = {};
      (excludeIds || []).forEach(function (x) { ex[x] = true; });
      return M.getAllFeatures(data()).filter(function (r) { return !ex[r.feature.id]; }).map(function (r) {
        return opt(r.feature.id, r.feature.id + ' · ' + r.feature.title, '');
      }).join('');
    }
    function branchOptions(cur, allowNone, noneLabel) {
      return (allowNone ? opt('', noneLabel || '— none —', cur || '') : '') + (data().branches || []).map(function (b) { return opt(b.id, b.id + ' · ' + b.name, cur); }).join('');
    }
    function progressSeg(cur) {
      return '<div class="segmented bm-prog" role="group" aria-label="Progress">' + ['not_started', 'in_progress', 'done'].map(function (p) {
        return '<button type="button" data-progress="' + p + '" class="' + (p === cur ? 'active ' + p : '') + '">' + PROGRESS_LABEL[p] + '</button>';
      }).join('') + '</div>';
    }

    function statRow(label, value) { return '<div class="bm-stat"><b>' + esc(value) + '</b><span>' + esc(label) + '</span></div>'; }

    function renderPanel() {
      var n = node(ui.sel) || ui.tree.root;
      var h = '';
      if (n.kind === 'root') h = panelRoot();
      else if (n.kind === 'branch') h = panelBranch(n);
      else if (n.kind === 'feature') h = panelFeature(n);
      else if (n.kind === 'decision') h = panelDecision(n);
      else if (n.kind === 'idea') h = panelIdea(n);
      else if (n.kind === 'group') h = n.group === 'ideas' ? panelIdeaGroup(n) : panelDecisionGroup(n);
      var keep = panelEl.dataset.sel === n.id;
      var scroll = keep ? panelEl.scrollTop : 0;
      var act = document.activeElement;
      var focusKey = keep && act && panelEl.contains(act) && act.dataset ? act.dataset.k : null;
      var selStart = focusKey && typeof act.selectionStart === 'number' ? act.selectionStart : null;
      panelEl.innerHTML = h;
      panelEl.dataset.sel = n.id;
      bindPanel(n);
      panelEl.scrollTop = scroll;
      if (pendingFocus && keep) {
        var pf = panelEl.querySelector('[data-k="' + pendingFocus + '"]');
        if (pf) pf.focus();
      } else if (focusKey) {
        var el2 = panelEl.querySelector('[data-k="' + focusKey + '"]');
        if (el2) { el2.focus(); if (selStart != null && el2.setSelectionRange) try { el2.setSelectionRange(selStart, selStart); } catch (e) { /* ignore */ } }
      }
      pendingFocus = null;
    }

    function panelRoot() {
      var st = M.getStats(data());
      var val = M.validate(data());
      var d = data();
      var rows = M.getAllFeatures(d);
      var phaseBars = (d.phases || []).map(function (p, i) {
        var fs = (p.features || []).map(function (fid) { var r = ui.tree.rowById[fid]; return r && r.feature; }).filter(Boolean);
        var sc = fs.reduce(function (a, f) { return a + (SCORE[f.progress] || 0); }, 0);
        var pct = fs.length ? Math.round((sc / fs.length) * 100) : 0;
        return '<div class="bm-bar"><div class="bm-bar-top"><span>' + esc(p.name) + '</span><b>' + pct + '%</b></div><div class="bm-bar-track"><i style="width:' + pct + '%;background:' + PHASE_COLORS[i % PHASE_COLORS.length] + '"></i></div></div>';
      }).join('');
      var done = rows.filter(function (r) { return r.feature.progress === 'done'; }).length;
      var wip = rows.filter(function (r) { return r.feature.progress === 'in_progress'; }).length;
      var blocked = rows.filter(function (r) { return r.blockedByOpen.length; }).length;
      return '<div class="bm-head"><span class="bm-kind">Project</span><h2>CINDER roadmap</h2>' +
        '<p class="sub">Every bubble is part of the plan. Tap a branch to zoom in, then edit anything in this panel. Changes autosave as a draft; export from the Sync tab.</p></div>' +
        '<div class="bm-stats">' + statRow('features', rows.length) + statRow('done', done) + statRow('in progress', wip) + statRow('blocked', blocked) +
          statRow('open decisions', st.openDecisions) + statRow('ideas', (d.ideas || []).length) + '</div>' +
        (val.errors.length || val.warnings.length ? '<button type="button" class="sm bm-issues" data-tab-go="graph">' + val.errors.length + ' error(s) · ' + val.warnings.length + ' warning(s) · review</button>' : '') +
        '<h3 class="bm-h3">Phases</h3>' + phaseBars +
        '<h3 class="bm-h3">Add to the roadmap</h3>' +
        '<form class="bm-add" data-add="branch"><input type="text" name="name" placeholder="New branch name" required maxlength="80"><button type="submit" class="sm primary">+ Branch</button></form>' +
        '<form class="bm-add" data-add="decision"><input type="text" name="name" placeholder="New decision to make" required maxlength="160"><button type="submit" class="sm">+ Decision</button></form>' +
        '<form class="bm-add" data-add="idea"><input type="text" name="title" placeholder="Loose idea for the board" required maxlength="200"><button type="submit" class="sm mint">+ Idea</button></form>';
    }

    function panelBranch(n) {
      var b = n.ref, d = data();
      var feats = (b.features || []).map(function (f) {
        var r = ui.tree.rowById[f.id];
        return '<li><button type="button" class="bm-row" data-go="f:' + esc(f.id) + '"><i class="dot ' + esc(f.progress) + '"></i><code>' + esc(f.id) + '</code><span>' + esc(f.title) + '</span>' + (r && r.blockedByOpen.length ? '<em class="blk">blocked</em>' : '') + '</button></li>';
      }).join('');
      var flowsTo = (d.flow || []).filter(function (e) { return e[0] === b.id; }).map(function (e) { return e[1]; });
      var flowsFrom = (d.flow || []).filter(function (e) { return e[1] === b.id; }).map(function (e) { return e[0]; });
      var bmap = M.getBranchMap(d);
      var flowChips = flowsTo.map(function (id) { return chipX('→ ' + id + ' ' + (bmap[id] ? bmap[id].name : '?'), 'data-go="b:' + esc(id) + '"', 'data-flow-x="' + esc(id) + '"', 'flow'); }).join('');
      var flowIn = flowsFrom.map(function (id) { return chip('← ' + id + ' ' + (bmap[id] ? bmap[id].name : '?'), 'data-go="b:' + esc(id) + '"', 'flow'); }).join('');
      var flowOpts = (d.branches || []).filter(function (x) { return x.id !== b.id && flowsTo.indexOf(x.id) === -1; }).map(function (x) { return opt(x.id, x.id + ' · ' + x.name, ''); }).join('');
      return '<div class="bm-head"><span class="bm-kind">Branch ' + esc(b.id) + '</span>' +
          '<input type="text" class="bm-title" data-k="name" value="' + esc(b.name) + '" aria-label="Branch name"></div>' +
        '<div class="bm-stats">' + statRow('features', n.stats.total) + statRow('done', n.stats.done) + statRow('complete', Math.round(n.stats.pct * 100) + '%') + '</div>' +
        '<h3 class="bm-h3">Features</h3>' + (feats ? '<ul class="bm-list">' + feats + '</ul>' : '<p class="sub">No features yet. Add the first one below.</p>') +
        '<form class="bm-add" data-add="feature"><input type="text" name="title" placeholder="New feature title" required maxlength="120"><button type="submit" class="sm primary">+ Feature</button></form>' +
        '<form class="bm-add" data-add="idea"><input type="text" name="title" placeholder="Idea for this branch" required maxlength="200"><button type="submit" class="sm mint">+ Idea</button></form>' +
        '<h3 class="bm-h3">Feeds into</h3><div class="bm-chips">' + (flowChips || '<span class="sub">No outgoing flow.</span>') + '</div>' +
        (flowIn ? '<div class="bm-chips">' + flowIn + '</div>' : '') +
        (flowOpts ? '<div class="bm-inline"><select data-flow-add aria-label="Add flow target"><option value="">+ Feeds into…</option>' + flowOpts + '</select></div>' : '') +
        '<div class="bm-actions">' +
          '<button type="button" class="sm" data-move-branch="-1">Move earlier</button>' +
          '<button type="button" class="sm" data-move-branch="1">Move later</button>' +
          '<button type="button" class="sm" data-full="branch">Full editor</button>' +
          '<button type="button" class="sm danger" data-del="branch">Delete</button>' +
        '</div>';
    }

    function panelFeature(n) {
      var f = n.ref, d = data(), r = n.row;
      var fmap = M.getFeatureMap(d);
      var states = M.getAllStates(d);
      if (states.indexOf(f.state) === -1) states = states.concat([f.state]);
      var needs = (d.depends || []).filter(function (e) { return e[0] === f.id; }).map(function (e) { return e[1]; });
      var neededBy = (d.depends || []).filter(function (e) { return e[1] === f.id; }).map(function (e) { return e[0]; });
      var title = function (id) { return fmap[id] ? fmap[id].feature.title : '(missing)'; };
      var phaseChips = (d.phases || []).map(function (p, i) {
        var on = (p.features || []).indexOf(f.id) !== -1;
        return '<button type="button" class="bm-pchip' + (on ? ' on' : '') + '" data-phase="' + esc(p.id) + '" aria-pressed="' + on + '" style="--pc:' + PHASE_COLORS[i % PHASE_COLORS.length] + '" title="' + esc(p.name) + '">' + esc(p.id) + '</button>';
      }).join('');
      var decs = (d.decisions || []).filter(function (x) { return (x.blocks || []).indexOf(f.id) !== -1; });
      var decChips = decs.map(function (x) {
        return chipX(x.id + ' · ' + x.status, 'data-go="d:' + esc(x.id) + '"', 'data-dec-x="' + esc(x.id) + '"', String(x.status).toLowerCase() === 'open' ? 'dec-open' : 'dec');
      }).join('');
      var decOpts = (d.decisions || []).filter(function (x) { return decs.indexOf(x) === -1; }).map(function (x) { return opt(x.id, x.id + ' · ' + x.name, ''); }).join('');
      var linkList = function (kind) {
        var arr = (d[kind] && d[kind][f.id]) || [];
        return arr.map(function (pth, i) {
          return '<li><code>' + esc(pth) + '</code><button type="button" class="bm-chip-x" data-link-x="' + kind + ':' + i + '" aria-label="Remove link">×</button></li>';
        }).join('');
      };
      return '<div class="bm-head"><span class="bm-kind">Feature <code>' + esc(f.id) + '</code> · ' + esc(n.parent.code + ' ' + n.parent.label) + '</span>' +
          '<input type="text" class="bm-title" data-k="title" value="' + esc(f.title) + '" aria-label="Feature title"></div>' +
        (r.blockedByOpen.length ? '<div class="banner warn bm-banner">Blocked by open decision ' + esc(r.blockedByOpen.join(', ')) + '</div>' : '') +
        field('Progress', progressSeg(f.progress)) +
        '<div class="bm-grid2">' +
          field('Design state', '<select data-k="state">' + states.map(function (s) { return opt(s, s, f.state); }).join('') + '</select>') +
          field('Branch', '<select data-move-to>' + branchOptions(n.parent.ref.id) + '</select>') +
        '</div>' +
        field('Phases', '<div class="bm-pchips">' + phaseChips + '</div>') +
        field('Design', area('detail', f.detail, 'What it is and how it works', 4)) +
        field('Options to decide', area('options', f.options, 'Open choices', 3)) +
        field('Test / done when', area('test', f.test, 'How we know it works', 2)) +
        field('Notes', area('notes', f.notes, 'Brainstorm, links, reminders', 3)) +
        '<div class="bm-grid2">' +
          field('Priority', '<input type="text" data-k="priority" value="' + esc(f.priority || '') + '" placeholder="P0, P1…" maxlength="20">') +
          field('Owner', '<input type="text" data-k="owner" value="' + esc(f.owner || '') + '" placeholder="Who" maxlength="60">') +
        '</div>' +
        field('Tags', '<input type="text" data-k="tags" value="' + esc((f.tags || []).join(', ')) + '" placeholder="comma, separated" maxlength="200">') +
        '<h3 class="bm-h3">Needs <small>(this feature depends on)</small></h3>' +
        '<div class="bm-chips">' + (needs.map(function (id) { return chipX(id + ' ' + title(id), 'data-go="f:' + esc(id) + '"', 'data-dep-x="' + esc(id) + '"', 'dep'); }).join('') || '<span class="sub">Nothing yet.</span>') + '</div>' +
        '<div class="bm-inline"><select data-dep-add aria-label="Add a dependency"><option value="">+ Needs…</option>' + featureOptions([f.id].concat(needs)) + '</select></div>' +
        '<h3 class="bm-h3">Needed by</h3>' +
        '<div class="bm-chips">' + (neededBy.map(function (id) { return chipX(id + ' ' + title(id), 'data-go="f:' + esc(id) + '"', 'data-depin-x="' + esc(id) + '"', 'depin'); }).join('') || '<span class="sub">Nothing depends on this yet.</span>') + '</div>' +
        '<h3 class="bm-h3">Decisions blocking it</h3>' +
        '<div class="bm-chips">' + (decChips || '<span class="sub">None.</span>') + '</div>' +
        (decOpts ? '<div class="bm-inline"><select data-dec-add aria-label="Block by decision"><option value="">+ Blocked by decision…</option>' + decOpts + '</select></div>' : '') +
        '<h3 class="bm-h3">Code and docs</h3>' +
        '<ul class="bm-links-list">' + linkList('code') + linkList('docs') + '</ul>' +
        '<form class="bm-add" data-add="link"><select name="kind" aria-label="Link type"><option value="code">code</option><option value="docs">docs</option></select><input type="text" name="path" placeholder="repo/relative/path" required maxlength="240"><button type="submit" class="sm">+ Link</button></form>' +
        '<div class="bm-actions">' +
          '<button type="button" class="sm" data-full="feature">Full editor (rename ID, custom fields)</button>' +
          '<button type="button" class="sm danger" data-del="feature">Delete</button>' +
        '</div>';
    }

    function panelDecision(n) {
      var x = n.ref, d = data();
      var fmap = M.getFeatureMap(d);
      var statuses = M.getAllDecisionStatuses(d);
      if (statuses.indexOf(x.status) === -1) statuses = statuses.concat([x.status]);
      var chips = (x.blocks || []).map(function (fid) {
        return chipX(fid + ' ' + (fmap[fid] ? fmap[fid].feature.title : '(missing)'), 'data-go="f:' + esc(fid) + '"', 'data-block-x="' + esc(fid) + '"', 'dec');
      }).join('');
      return '<div class="bm-head"><span class="bm-kind">Decision <code>' + esc(x.id) + '</code></span>' +
          '<textarea class="bm-title" data-k="name" rows="2" aria-label="Decision">' + esc(x.name) + '</textarea></div>' +
        field('Status', '<div class="segmented bm-status" role="group">' + statuses.map(function (s) {
          return '<button type="button" data-status="' + esc(s) + '" class="' + (s === x.status ? 'active ' + esc(String(s).toLowerCase()) : '') + '">' + esc(s) + '</button>';
        }).join('') + '</div>') +
        '<h3 class="bm-h3">Blocks these features</h3>' +
        '<div class="bm-chips">' + (chips || '<span class="sub">Blocks nothing yet.</span>') + '</div>' +
        '<div class="bm-inline"><select data-block-add aria-label="Add blocked feature"><option value="">+ Blocks…</option>' + featureOptions(x.blocks) + '</select></div>' +
        '<div class="bm-actions">' +
          '<button type="button" class="sm" data-full="decision">Full editor (rename ID)</button>' +
          '<button type="button" class="sm danger" data-del="decision">Delete</button>' +
        '</div>';
    }

    function panelIdea(n) {
      var it = n.ref;
      return '<div class="bm-head"><span class="bm-kind">Idea <code>' + esc(it.id) + '</code></span>' +
          '<textarea class="bm-title" data-k="title" rows="2" aria-label="Idea">' + esc(it.title) + '</textarea></div>' +
        field('Note', area('note', it.note, 'Why, how, what it could become', 4)) +
        field('Belongs to', '<select data-k="branch">' + branchOptions(it.branch || '', true, 'Idea board (no branch)') + '</select>') +
        '<h3 class="bm-h3">Turn into a feature</h3>' +
        '<form class="bm-add" data-add="promote"><select name="branch" aria-label="Target branch" required>' + branchOptions(it.branch || '', true, 'Pick a branch…') + '</select><button type="submit" class="sm primary">Promote</button></form>' +
        '<p class="sub">Promoting creates a Proposed feature with the next free ID and removes the idea.</p>' +
        '<div class="bm-actions"><button type="button" class="sm danger" data-del="idea">Delete idea</button></div>';
    }

    function panelIdeaGroup(n) {
      var list = n.children.map(function (k) {
        return '<li><button type="button" class="bm-row" data-go="' + esc(k.id) + '"><i class="dot idea"></i><span>' + esc(k.label) + '</span></button></li>';
      }).join('');
      var all = (data().ideas || []).length;
      return '<div class="bm-head"><span class="bm-kind">Idea board</span><h2>Brainstorm</h2>' +
        '<p class="sub">Loose ideas with no branch yet (' + n.children.length + ' here, ' + all + ' in total). Drag one onto a branch, or open it and promote it to a feature. Ideas are saved under <code>ideas</code> in project.json and are ignored by the graph tools.</p></div>' +
        (list ? '<ul class="bm-list">' + list + '</ul>' : '') +
        '<form class="bm-add" data-add="idea"><input type="text" name="title" placeholder="New idea" required maxlength="200"><button type="submit" class="sm mint">+ Idea</button></form>';
    }

    function panelDecisionGroup(n) {
      var list = n.children.map(function (k) {
        return '<li><button type="button" class="bm-row" data-go="' + esc(k.id) + '"><i class="dot dec-' + esc(String(k.ref.status).toLowerCase()) + '"></i><code>' + esc(k.ref.id) + '</code><span>' + esc(k.ref.name) + '</span></button></li>';
      }).join('');
      return '<div class="bm-head"><span class="bm-kind">Decisions</span><h2>Calls to make</h2><p class="sub">Open decisions show red and outline the features they block.</p></div>' +
        (list ? '<ul class="bm-list">' + list + '</ul>' : '') +
        '<form class="bm-add" data-add="decision"><input type="text" name="name" placeholder="New decision" required maxlength="160"><button type="submit" class="sm">+ Decision</button></form>';
    }

    function bindPanel(n) {
      panelEl.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.go); }); });
      panelEl.querySelectorAll('[data-tab-go]').forEach(function (b) { b.addEventListener('click', function () { ctx.switchTab(b.dataset.tabGo); }); });

      // Text fields commit on change (blur or Enter), one undo step each.
      panelEl.querySelectorAll('[data-k]').forEach(function (inp) {
        var evt = 'change';
        inp.addEventListener(evt, function () {
          var k = inp.dataset.k, v = inp.value;
          if (inp.tagName !== 'SELECT') {
            // Let the next field take focus first, then commit and restore it.
            setTimeout(function () {
              var a = document.activeElement;
              pendingFocus = a && panelEl.contains(a) && a.dataset ? a.dataset.k || null : null;
              commitField(k, v, inp);
            }, 0);
            return;
          }
          commitField(k, v, inp);
        });
        function commitField(k, v, inp) {
          if (n.kind === 'feature') {
            var patch = {}, o = {};
            if (k === 'tags') {
              var tags = v.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
              patch.tags = tags.length ? tags : undefined;
            } else if (k === 'priority' || k === 'owner' || k === 'notes') {
              patch[k] = v.trim() ? v : undefined;
            } else if (k === 'title' && !v.trim()) {
              ctx.toast('Title cannot be empty', true); inp.value = n.ref.title; return;
            } else patch[k] = v;
            apply(function (d) { return M.updateFeature(d, n.ref.id, patch, o); }, 'Edit ' + n.ref.id + ' ' + k);
          } else if (n.kind === 'branch') {
            if (!v.trim()) { ctx.toast('Name cannot be empty', true); inp.value = n.ref.name; return; }
            apply(function (d) { return M.updateBranch(d, n.ref.id, { name: v.trim() }); }, 'Rename branch ' + n.ref.id);
          } else if (n.kind === 'decision') {
            if (!v.trim()) { ctx.toast('Decision text cannot be empty', true); inp.value = n.ref.name; return; }
            apply(function (d) { return M.updateDecision(d, n.ref.id, { name: v.trim() }); }, 'Edit decision ' + n.ref.id);
          } else if (n.kind === 'idea') {
            var ip = {}; ip[k] = k === 'title' ? v.trim() : v;
            apply(function (d) { return M.updateIdea(d, n.ref.id, ip); }, 'Edit idea ' + n.ref.id);
          }
        }
        if (inp.tagName === 'INPUT') inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });
      });

      panelEl.querySelectorAll('[data-progress]').forEach(function (b) {
        b.addEventListener('click', function () {
          apply(function (d) { return M.updateFeature(d, n.ref.id, { progress: b.dataset.progress }); }, 'Progress ' + n.ref.id, n.ref.id + ': ' + PROGRESS_LABEL[b.dataset.progress]);
        });
      });
      panelEl.querySelectorAll('[data-status]').forEach(function (b) {
        b.addEventListener('click', function () {
          apply(function (d) { return M.updateDecision(d, n.ref.id, { status: b.dataset.status }); }, 'Status ' + n.ref.id, n.ref.id + ': ' + b.dataset.status);
        });
      });
      panelEl.querySelectorAll('[data-phase]').forEach(function (b) {
        b.addEventListener('click', function () {
          var on = b.classList.contains('on');
          apply(function (d) {
            return on ? M.removeFeatureFromPhase(d, b.dataset.phase, n.ref.id) : M.addFeatureToPhase(d, b.dataset.phase, n.ref.id);
          }, (on ? 'Remove ' : 'Add ') + n.ref.id + ' phase ' + b.dataset.phase);
        });
      });

      var mv = panelEl.querySelector('[data-move-to]');
      if (mv) mv.addEventListener('change', function () {
        apply(function (d) { return M.moveFeatureToBranch(d, n.ref.id, mv.value); }, 'Move ' + n.ref.id, 'Moved ' + n.ref.id + ' to branch ' + mv.value + ' (ID kept)');
      });

      function sel(attr, fn) {
        var s = panelEl.querySelector('[' + attr + ']');
        if (s) s.addEventListener('change', function () { if (s.value) fn(s.value); });
      }
      function each(attr, fn) {
        panelEl.querySelectorAll('[' + attr + ']').forEach(function (b) { b.addEventListener('click', function () { fn(b.getAttribute(attr)); }); });
      }
      sel('data-dep-add', function (v) {
        if (M.findCycles((data().depends || []).concat([[n.ref.id, v]])).length) { ctx.toast('That would create a dependency loop', true); renderPanel(); return; }
        apply(function (d) { return M.addDepend(d, n.ref.id, v); }, 'Add depends', n.ref.id + ' now needs ' + v);
      });
      each('data-dep-x', function (v) { apply(function (d) { return M.removeDepend(d, n.ref.id, v); }, 'Remove depends'); });
      each('data-depin-x', function (v) { apply(function (d) { return M.removeDepend(d, v, n.ref.id); }, 'Remove depends'); });
      sel('data-dec-add', function (v) { apply(function (d) { return M.toggleDecisionBlock(d, v, n.ref.id); }, 'Block ' + n.ref.id); });
      each('data-dec-x', function (v) { apply(function (d) { return M.toggleDecisionBlock(d, v, n.ref.id); }, 'Unblock ' + n.ref.id); });
      sel('data-block-add', function (v) { apply(function (d) { return M.toggleDecisionBlock(d, n.ref.id, v); }, n.ref.id + ' blocks ' + v); });
      each('data-block-x', function (v) { apply(function (d) { return M.toggleDecisionBlock(d, n.ref.id, v); }, n.ref.id + ' unblocks ' + v); });
      sel('data-flow-add', function (v) { apply(function (d) { return M.addFlow(d, n.ref.id, v); }, 'Add flow', n.ref.id + ' → ' + v); });
      each('data-flow-x', function (v) { apply(function (d) { return M.removeFlow(d, n.ref.id, v); }, 'Remove flow'); });
      each('data-link-x', function (v) {
        var parts = v.split(':');
        apply(function (d) { return M.removeLink(d, parts[0], n.ref.id, parseInt(parts[1], 10)); }, 'Remove link');
      });
      each('data-move-branch', function (v) { apply(function (d) { return M.moveBranch(d, n.ref.id, parseInt(v, 10)); }, 'Reorder branch ' + n.ref.id); });

      each('data-full', function (kind) {
        if (kind === 'feature') ctx.openFeatureModal(n.ref.id);
        else if (kind === 'branch') ctx.openBranchModal(n.ref.id);
        else if (kind === 'decision') ctx.openDecisionModal(n.ref.id);
      });

      each('data-del', function (kind) {
        if (kind === 'feature') {
          var refs = M.countFeatureReferences(data(), n.ref.id);
          ctx.openConfirm('Delete feature ' + n.ref.id + '?', 'Removes "' + n.ref.title + '" and cleans ' + refs.total + ' reference(s). You can undo.', 'Delete', function () {
            ui.sel = n.parent.id;
            apply(function (d) { return M.deleteFeature(d, n.ref.id); }, 'Delete ' + n.ref.id, 'Deleted ' + n.ref.id);
          }, true);
        } else if (kind === 'branch') {
          var cnt = (n.ref.features || []).length;
          ctx.openConfirm('Delete branch ' + n.ref.id + '?', cnt ? 'This also deletes its ' + cnt + ' feature(s) and their links. You can undo.' : 'The branch is empty. You can undo.', 'Delete', function () {
            ui.sel = 'root'; ui.focus = 'root';
            apply(function (d) { return M.deleteBranch(d, n.ref.id, { deleteFeatures: true }); }, 'Delete branch ' + n.ref.id, 'Deleted branch ' + n.ref.id);
          }, true);
        } else if (kind === 'decision') {
          ctx.openConfirm('Delete decision ' + n.ref.id + '?', 'Removes it and unblocks its features. You can undo.', 'Delete', function () {
            ui.sel = 'g:decisions';
            apply(function (d) { return M.deleteDecision(d, n.ref.id); }, 'Delete ' + n.ref.id, 'Deleted ' + n.ref.id);
          }, true);
        } else if (kind === 'idea') {
          ui.sel = n.parent.id;
          apply(function (d) { return M.deleteIdea(d, n.ref.id); }, 'Delete idea', 'Deleted idea (undo with Ctrl+Z)');
        }
      });

      panelEl.querySelectorAll('form.bm-add').forEach(function (form) {
        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var kind = form.dataset.add;
          var fd = function (name) { var x = form.elements[name]; return x ? String(x.value || '').trim() : ''; };
          if (kind === 'branch') {
            var bid = nextBranchId();
            ui.sel = 'b:' + bid;
            apply(function (d) { return M.addBranch(d, { id: bid, name: fd('name') }); }, 'Add branch ' + bid, 'Added branch ' + bid);
          } else if (kind === 'decision') {
            var did = nextDecisionId();
            ui.sel = 'd:' + did;
            apply(function (d) { return M.addDecision(d, { id: did, name: fd('name'), status: 'open', blocks: [] }); }, 'Add decision ' + did, 'Added ' + did);
          } else if (kind === 'feature') {
            var fid = M.nextFeatureId(data(), n.ref.id);
            ui.sel = 'f:' + fid;
            apply(function (d) { return M.addFeature(d, n.ref.id, { id: fid, title: fd('title'), state: 'Proposed', progress: 'not_started' }); }, 'Add feature ' + fid, 'Added ' + fid);
          } else if (kind === 'idea') {
            var branch = n.kind === 'branch' ? n.ref.id : undefined;
            var iid = M.nextIdeaId(data());
            apply(function (d) { return M.addIdea(d, { id: iid, title: fd('title'), branch: branch }); }, 'Add idea', 'Idea added');
          } else if (kind === 'link') {
            var lk = fd('kind'), path = fd('path');
            apply(function (d) { return M.addLink(d, lk, n.ref.id, path); }, 'Add ' + lk + ' link', 'Linked ' + path);
          } else if (kind === 'promote') {
            var tb = fd('branch');
            if (!tb) { ctx.toast('Pick a branch first', true); return; }
            try {
              var res = M.promoteIdea(data(), n.ref.id, tb);
              ui.sel = 'f:' + res.featureId;
              ctx.commit(res.data, 'Promote idea ' + n.ref.id, { toast: 'Promoted to feature ' + res.featureId });
            } catch (e) { ctx.toast(e.message, true); }
          }
        });
      });
    }

    // ---------- pointer: click, drag & drop ----------
    function nodeAtEvent(ev, skipId) {
      var rect = stage.getBoundingClientRect();
      var w = toWorld(ev.clientX - rect.left, ev.clientY - rect.top);
      var hit = hitTest(ui.tree.root, w.x, w.y, skipId);
      return hit;
    }

    function dropAction(src, tgt) {
      if (!src || !tgt || src === tgt) return null;
      if (src.kind === 'feature') {
        if (tgt.kind === 'branch' && tgt.ref.id !== src.parent.ref.id) return { label: 'Move to ' + tgt.code + ' ' + tgt.label, run: function (d) { return M.moveFeatureToBranch(d, src.ref.id, tgt.ref.id); } };
        if (tgt.kind === 'feature') {
          var exists = (data().depends || []).some(function (e) { return e[0] === src.ref.id && e[1] === tgt.ref.id; });
          if (exists) return { label: src.ref.id + ' already needs ' + tgt.ref.id, blocked: true };
          if (M.findCycles((data().depends || []).concat([[src.ref.id, tgt.ref.id]])).length) return { label: 'Would create a dependency loop', blocked: true };
          return { label: src.ref.id + ' needs ' + tgt.ref.id, run: function (d) { return M.addDepend(d, src.ref.id, tgt.ref.id); } };
        }
        if (tgt.kind === 'decision') {
          var blocked = (tgt.ref.blocks || []).indexOf(src.ref.id) !== -1;
          return { label: (blocked ? 'Unblock from ' : 'Blocked by ') + tgt.ref.id, run: function (d) { return M.toggleDecisionBlock(d, tgt.ref.id, src.ref.id); } };
        }
      }
      if (src.kind === 'idea') {
        if (tgt.kind === 'branch' && src.ref.branch !== tgt.ref.id) return { label: 'Move idea to ' + tgt.code + ' ' + tgt.label, run: function (d) { return M.updateIdea(d, src.ref.id, { branch: tgt.ref.id }); } };
        if (tgt.kind === 'group' && tgt.group === 'ideas' && src.ref.branch) return { label: 'Back to the idea board', run: function (d) { return M.updateIdea(d, src.ref.id, { branch: '' }); } };
      }
      if (src.kind === 'decision' && tgt.kind === 'feature') {
        var b2 = (src.ref.blocks || []).indexOf(tgt.ref.id) !== -1;
        return { label: (b2 ? src.ref.id + ' unblocks ' : src.ref.id + ' blocks ') + tgt.ref.id, run: function (d) { return M.toggleDecisionBlock(d, src.ref.id, tgt.ref.id); } };
      }
      return null;
    }

    stage.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 || ev.target.closest('.bm-zoom')) return;
      var n = nodeAtEvent(ev);
      ui.drag = { x: ev.clientX, y: ev.clientY, node: n, active: false, id: ev.pointerId };
    });

    stage.addEventListener('pointermove', function (ev) {
      var dg = ui.drag;
      if (!dg || dg.id !== ev.pointerId) return;
      var moved = Math.abs(ev.clientX - dg.x) + Math.abs(ev.clientY - dg.y);
      var draggable = dg.node && (dg.node.kind === 'feature' || dg.node.kind === 'idea' || dg.node.kind === 'decision');
      if (!dg.active && draggable && moved > 9) {
        dg.active = true;
        try { stage.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
        ghost.hidden = false;
        ghost.textContent = (dg.node.kind === 'idea' ? '✦ ' : dg.node.code + ' ') + dg.node.label;
        stage.classList.add('dragging');
      }
      if (!dg.active) return;
      ev.preventDefault();
      var rect = stage.getBoundingClientRect();
      ghost.style.left = (ev.clientX - rect.left) + 'px';
      ghost.style.top = (ev.clientY - rect.top) + 'px';
      var tgt = nodeAtEvent(ev, dg.node.id);
      var act = dropAction(dg.node, tgt);
      var tid = act && !act.blocked ? tgt.id : null;
      if (tid !== ui.dropTarget) { ui.dropTarget = tid; restyle(); }
      ghost.dataset.action = act ? act.label : 'Drop on a branch, feature or decision';
    });

    function endDrag(ev, cancelled) {
      var dg = ui.drag;
      ui.drag = null;
      if (!dg) return;
      if (dg.active) {
        ghost.hidden = true;
        stage.classList.remove('dragging');
        var tgt = cancelled ? null : nodeAtEvent(ev, dg.node.id);
        var act = dropAction(dg.node, tgt);
        ui.dropTarget = null;
        if (act && act.blocked) { ctx.toast(act.label, true); restyle(); }
        else if (act) apply(act.run, act.label, act.label + ' · undo with Ctrl+Z');
        else restyle();
        return;
      }
      if (cancelled) return;
      // A plain click.
      var n = dg.node;
      if (!n || n.kind === 'root') { zoomOut(); return; }
      var f = node(ui.focus);
      // Clicking the focused container's own background zooms out one level.
      if (n === f) { if (ui.sel !== f.id) go(f.id); else zoomOut(); return; }
      // When zoomed far out, a click on a grandchild opens its parent first.
      if (n.parent && n.parent !== f && n.parent.parent === f && n.parent.kind !== 'root') { go(n.parent.id); return; }
      go(n.id);
    }
    stage.addEventListener('pointerup', function (ev) { endDrag(ev, false); });
    stage.addEventListener('pointercancel', function (ev) { endDrag(ev, true); });

    stage.addEventListener('dblclick', function (ev) {
      var n = nodeAtEvent(ev);
      if (n && n.kind === 'feature') ctx.openFeatureModal(n.ref.id);
    });

    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.key === 'Backspace') { ev.preventDefault(); zoomOut(); }
    });

    el.querySelector('[data-zoom="out"]').addEventListener('click', zoomOut);
    el.querySelector('[data-zoom="home"]').addEventListener('click', function () { go('root'); });
    el.querySelector('.bm-crumbs').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-crumb]');
      if (b) go(b.dataset.crumb);
    });

    el.querySelectorAll('.bm-seg').forEach(function (seg) {
      seg.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-v]');
        if (!b) return;
        ui[seg.dataset.seg] = b.dataset.v;
        restyle(); renderLegend(); drawLinks();
      });
    });

    var search = el.querySelector('.bm-search');
    search.addEventListener('input', function () { ui.query = search.value; restyle(); drawLabels(); });
    search.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      var first = null;
      walk(ui.tree.root, function (n) {
        if (!first && (n.kind === 'feature' || n.kind === 'idea' || n.kind === 'decision') && matches(n)) first = n;
      });
      if (first) go(first.id);
      else ctx.toast('No bubble matches "' + ui.query + '"', true);
    });

    el.querySelector('.bm-quick').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var inp = el.querySelector('.bm-quick-in');
      var t = inp.value.trim();
      if (!t) return;
      var f = node(ui.focus);
      var branch = f && f.kind === 'branch' ? f.ref.id : undefined;
      apply(function (d) { return M.addIdea(d, { title: t, branch: branch }); }, 'Add idea', branch ? 'Idea added to branch ' + branch : 'Idea added to the idea board');
      inp.value = '';
      inp.focus();
    });

    document.addEventListener('keydown', function (ev) {
      if (el.closest('[hidden]')) return;
      var tag = (ev.target && ev.target.tagName || '').toLowerCase();
      if (ev.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') { ev.preventDefault(); search.focus(); }
    });

    window.addEventListener('resize', function () {
      if (el.closest('[hidden]')) return;
      size();
      setView(targetView(node(ui.focus)));
    });

    var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () {
      if (el.closest('[hidden]')) return;
      size();
      setView(ui.anim ? ui.view : targetView(node(ui.focus)));
    }) : null;
    if (ro) ro.observe(stage);

    return {
      render: function () {
        size();
        rebuild();
      },
      focus: function (id) { go(id); },
      state: ui
    };
  }

  return {
    mount: mount,
    buildTree: buildTree,
    layoutTree: layoutTree,
    packSiblings: packSiblings,
    encloseCircles: encloseCircles,
    hitTest: hitTest,
    wrapText: wrapText,
    walk: walk
  };
});
