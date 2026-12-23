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
  // the running centroid. Children keep their given order. An aspect above 1 packs
  // wider than tall, so a wide stage gets a wide map.
  function packSiblings(circles, aspect) {
    var wide = aspect || 1;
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
            var dd = ((p.x - cx) * (p.x - cx)) / wide + (p.y - cy) * (p.y - cy) * wide;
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

  // Share of a container's radius kept clear at the top for its title.
  var CROWN = 0.46;

  // Turns and lowers packed children (already centered on 0,0) so the top crown
  // of their container stays free, and returns the smallest radius that works.
  function seatBelowCrown(kids, pad) {
    var best = null;
    for (var t = 0; t < 36; t++) {
      var ca = Math.cos((t * Math.PI) / 18), sa = Math.sin((t * Math.PI) / 18);
      var pts = kids.map(function (k) { return { x: k.x * ca - k.y * sa, y: k.x * sa + k.y * ca, r: k.r }; });
      var top = Infinity, reach = 0;
      pts.forEach(function (p) { top = Math.min(top, p.y - p.r); reach = Math.max(reach, Math.hypot(p.x, p.y) + p.r); });
      var radiusAt = function (s) {
        var r = -(top + s) / (1 - CROWN);
        pts.forEach(function (p) { r = Math.max(r, Math.hypot(p.x, p.y + s) + p.r + pad); });
        return r;
      };
      // radiusAt is convex in the shift, so a ternary search finds its minimum.
      var lo = 0, hi = reach;
      for (var i = 0; i < 40; i++) {
        var a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
        if (radiusAt(a) <= radiusAt(b)) hi = b; else lo = a;
      }
      var shift = (lo + hi) / 2, r = radiusAt(shift);
      if (!best || r < best.r - 1e-9) best = { r: r, shift: shift, pts: pts };
    }
    kids.forEach(function (k, i) { k.x = best.pts[i].x; k.y = best.pts[i].y + best.shift; });
    return best.r;
  }

  // node: { leafR?, children?, crown?, gap?, minR? }. Sets node.r and child x/y relative to node.
  function packNode(node) {
    var kids = node.children || [];
    if (!kids.length) { node.r = Math.max(node.leafR || 1, node.minR || 0); return node.r; }
    kids.forEach(packNode);
    var gap = node.gap || 0;
    kids.forEach(function (k) { k.r += gap / 2; });
    packSiblings(kids, node.aspect);
    kids.forEach(function (k) { k.r -= gap / 2; });
    var enc = encloseCircles(kids);
    kids.forEach(function (k) { k.x -= enc.x; k.y -= enc.y; });
    var pad = Math.max(0.18, enc.r * 0.05);
    node.r = Math.max(node.crown ? seatBelowCrown(kids, pad) : enc.r + pad, node.minR || 0);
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

  function buildTree(M, data, aspect) {
    var rows = M.getAllFeatures(data);
    var rowById = {};
    rows.forEach(function (r) { rowById[r.feature.id] = r; });
    var ideas = Array.isArray(data.ideas) ? data.ideas : [];
    var nodes = {};

    function mk(o) { nodes[o.id] = o; return o; }

    var root = mk({ id: 'root', kind: 'root', label: 'CINDER roadmap', gap: 0.35, aspect: aspect, children: [] });

    (data.branches || []).forEach(function (b) {
      var kids = (b.features || []).map(function (f) {
        var r = rowById[f.id];
        return mk({ id: 'f:' + f.id, kind: 'feature', ref: f, row: r, leafR: 1, label: f.title, code: f.id });
      });
      ideas.filter(function (it) { return it && it.branch === b.id; }).forEach(function (it) {
        kids.push(mk({ id: 'i:' + it.id, kind: 'idea', ref: it, leafR: 0.62, label: ideaLabel(it.title), code: it.id }));
      });
      var done = 0, score = 0, n = 0;
      (b.features || []).forEach(function (f) {
        n++;
        if (f.progress === 'done') done++;
        score += SCORE[f.progress] || 0;
      });
      root.children.push(mk({
        id: 'b:' + b.id, kind: 'branch', ref: b, label: b.name, code: b.id,
        children: kids, minR: 3.1, crown: true,
        stats: { total: n, done: done, pct: n ? score / n : 0 }
      }));
    });

    var decKids = (data.decisions || []).map(function (d) {
      return mk({ id: 'd:' + d.id, kind: 'decision', ref: d, leafR: 0.85, label: d.name, code: d.id });
    });
    root.children.push(mk({ id: 'g:decisions', kind: 'group', group: 'decisions', label: 'Decisions', code: 'D', children: decKids, minR: 3.1, crown: true }));

    var loose = ideas.filter(function (it) { return it && !it.branch; }).map(function (it) {
      return mk({ id: 'i:' + it.id, kind: 'idea', ref: it, leafR: 0.62, label: ideaLabel(it.title), code: it.id });
    });
    root.children.push(mk({ id: 'g:ideas', kind: 'group', group: 'ideas', label: 'Idea board', code: '✦', children: loose, minR: 3.1, crown: true }));

    layoutTree(root);
    return { root: root, nodes: nodes, rowById: rowById };
  }

  // Ideas can be any length. Bubbles, lists and breadcrumbs show a short label.
  function ideaLabel(title) {
    var t = String(title || '').slice(0, 400).replace(/\s+/g, ' ').trim();
    return t.length > 140 ? t.slice(0, 139) + '…' : t;
  }

  // A long idea becomes a short feature title. The full text moves to its design notes.
  function splitIdea(title, note) {
    var full = String(title || '').trim();
    if (full.length <= 120 && full.indexOf('\n') === -1) return { title: full, note: note || '' };
    var first = full.split('\n')[0].trim();
    if (first.length > 90) first = first.slice(0, 89).replace(/\s+\S*$/, '') + '…';
    return { title: first, note: full + (note ? '\n\n' + note : '') };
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

  // ===================== Palette (pure) =====================
  // Every leaf bubble is a dark core with a bright rim, so white text always reads.
  var CORE = '#0f1820';
  var STATE_COLORS = {
    'Proposed': '#8ea4b7', 'Owner direction': '#ffbe5c', 'Documented': '#60cdfa', 'Established': '#70e6c3',
    'Prototype': '#b48cff', 'In review': '#ff9973', 'Open decision': '#ff6b6b', 'Approved': '#3fd28b',
    'Revise': '#ffd166', 'Deferred': '#7f93a5', 'Rejected': '#d46a6a',
    'Future (post-1.0 release)': '#ff6bb5'
  };
  var PHASE_COLORS = ['#ff8053', '#ffbe5c', '#70e6c3', '#60cdfa', '#b48cff', '#ff6bb5', '#9cb0c1', '#3fd28b'];
  var SLATE = { fill: '#16232e', stroke: '#4c667c' };
  var PROGRESS_PAINT = {
    done: { fill: '#11372e', stroke: '#70e6c3' },
    in_progress: { fill: '#392710', stroke: '#ffbe5c' },
    not_started: SLATE
  };
  var DECISION_PAINT = {
    open: { fill: '#3a161b', stroke: '#ff6b6b' },
    decided: { fill: '#11372e', stroke: '#70e6c3' }
  };
  var PROGRESS_LABEL = { not_started: 'To do', in_progress: 'In progress', done: 'Done' };

  function mix(a, b, t) {
    var out = '#';
    for (var i = 1; i < 7; i += 2) {
      var v = Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t);
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
    return out;
  }
  function tinted(color) { return { fill: mix(CORE, color, 0.2), stroke: color }; }

  // { fill, stroke, glow } for a leaf bubble. `glow` is the lighter upper-left stop.
  function paintFor(kind, mode, value) {
    var p;
    if (kind === 'idea') p = tinted('#60cdfa');
    else if (kind === 'decision') p = DECISION_PAINT[String(value || '').toLowerCase()] || tinted('#8ea4b7');
    else if (mode === 'state') p = tinted(STATE_COLORS[value] || '#8ea4b7');
    else if (mode === 'phase') p = value >= 0 ? tinted(PHASE_COLORS[value % PHASE_COLORS.length]) : SLATE;
    else p = PROGRESS_PAINT[value] || SLATE;
    return { fill: p.fill, stroke: p.stroke, glow: mix(p.fill, p.stroke, 0.13) };
  }

  // Largest font size between min and max that fits `text` in `width`, cutting the text only at min.
  function fitLine(text, width, max, min) {
    var em = 0.42, px = Math.min(max, width / (Math.max(1, text.length) * em));
    if (px >= min) return { px: px, text: text };
    var n = Math.max(1, Math.floor(width / (min * em)) - 1);
    return { px: min, text: text.length > n ? text.slice(0, n).trim() + '…' : text };
  }

  // Smooth zoom-and-pan path between two views (van Wijk and Nuij, 2003): it eases out,
  // travels and eases in as one motion. Returns { length, at(t) } for t from 0 to 1.
  function zoomPath(a, b) {
    var rho2 = 2, rho = Math.SQRT2;
    var dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, d1 = Math.sqrt(d2);
    var w0 = a.r * 2, w1 = b.r * 2;
    if (d2 < 1e-8) {
      var len = Math.log(w1 / w0) / rho;
      return { length: Math.abs(len), at: function (t) { return t >= 1 ? b : { x: a.x + dx * t, y: a.y + dy * t, r: (w0 * Math.exp(rho * t * len)) / 2 }; } };
    }
    var b0 = (w1 * w1 - w0 * w0 + rho2 * rho2 * d2) / (2 * w0 * rho2 * d1);
    var b1 = (w1 * w1 - w0 * w0 - rho2 * rho2 * d2) / (2 * w1 * rho2 * d1);
    var r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
    var S = (r1 - r0) / rho;
    return { length: S, at: function (t) {
      if (t >= 1) return b;
      var s = t * S, c = Math.cosh(r0);
      var u = (w0 / (rho2 * d1)) * (c * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { x: a.x + u * dx, y: a.y + u * dy, r: (w0 * c) / Math.cosh(rho * s + r0) / 2 };
    } };
  }

  // ===================== UI =====================
  var FIT = 1.12;        // room left around a framed circle
  var MIN_VIEW = 0.9;    // closest zoom, in layout units
  var EMPTY_Y = 0.2;     // the empty cue sits below the title crown
  var RING_INSET = 2.8;  // progress ring distance inside the rim, in pixels

  function mount(el, ctx) {
    var M = ctx.M, esc = ctx.esc;
    var ui = {
      focus: 'root', sel: 'root', color: 'progress', links: 'selected', query: '',
      view: { x: 0, y: 0, r: 1 }, moved: false, anim: null, tree: null, w: 0, h: 0, drag: null, pinch: null, dropTarget: null, aspect: 1
    };

    el.innerHTML =
      '<div class="bm-wrap">' +
        '<div class="bm-toolbar">' +
          '<nav class="bm-crumbs" aria-label="Map location"></nav>' +
          '<div class="bm-tools">' +
            '<input type="search" class="bm-search" placeholder="Search" title="Search the map (press /)" aria-label="Search the roadmap">' +
            '<div class="segmented bm-seg" data-seg="color" role="group" aria-label="Colour by">' +
              '<button type="button" data-v="progress">Progress</button><button type="button" data-v="state">Design</button><button type="button" data-v="phase">Phase</button>' +
            '</div>' +
            '<div class="segmented bm-seg" data-seg="links" role="group" aria-label="Links">' +
              '<button type="button" data-v="off" title="Hide link arrows">Links off</button><button type="button" data-v="selected" title="Arrows for the selected bubble">Selected</button><button type="button" data-v="all" title="Every dependency arrow">All</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="bm-body">' +
          '<div class="bm-main">' +
            '<div class="bm-stage" tabindex="0" aria-label="Roadmap bubble map. Click a bubble to open it. Drag the background to pan, scroll or pinch to zoom, press plus, minus or 0, and Escape to go back.">' +
              '<svg class="bm-svg" role="presentation"></svg>' +
              '<div class="bm-labels" aria-hidden="true"></div>' +
              '<div class="bm-ghost" hidden></div>' +
              '<div class="bm-zoom" role="group" aria-label="Zoom">' +
                '<button type="button" class="icon-btn" data-zoom="in" title="Zoom in (+)" aria-label="Zoom in">+</button>' +
                '<button type="button" class="icon-btn" data-zoom="out" title="Zoom out (−)" aria-label="Zoom out">−</button>' +
                '<button type="button" class="icon-btn" data-zoom="home" title="Fit the whole project (0)" aria-label="Fit the whole project">⌂</button>' +
              '</div>' +
            '</div>' +
            '<div class="bm-dock">' +
              '<form class="bm-quick" autocomplete="off">' +
                '<textarea class="bm-quick-in bm-grow" rows="1" placeholder="Brainstorm an idea, any length" aria-label="New idea"></textarea>' +
                '<button type="button" class="icon-btn" data-idea-full title="Open the full idea editor" aria-label="Open the full idea editor">⤢</button>' +
                '<button type="submit" class="sm mint">+ Idea</button>' +
              '</form>' +
              '<div class="bm-key"><div class="bm-legend"></div><p class="bm-hint"></p></div>' +
            '</div>' +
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

    var SVGNS = svg.namespaceURI;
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

    var defs = svg.querySelector('defs');
    var circleEls = {};
    var ringEls = [];
    var stale = false;       // live typing has changed the data since the map was last drawn
    var redrawing = false;   // fields being replaced fire blur, which must not write their old text back
    var panelDown = false;   // a press in the inspector has not been released yet

    // ---------- helpers ----------
    function data() { return ctx.getData(); }
    function node(id) { return ui.tree && ui.tree.nodes[id]; }
    function apply(fn, label, msg) {
      ctx.flushTyping();
      try {
        var next = fn(data());
        ctx.commit(next, label, { toast: msg });
        return true;
      } catch (e) {
        ctx.toast(e.message || String(e), true);
        return false;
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

    function paintOf(n) {
      if (n.kind === 'decision') return paintFor('decision', ui.color, n.ref.status);
      if (n.kind === 'idea') return paintFor('idea');
      var f = n.ref;
      if (ui.color === 'state') return paintFor('feature', 'state', f.state);
      if (ui.color === 'phase') {
        var ps = phasesOf(f.id);
        return paintFor('feature', 'phase', ps.length ? phaseIndex(ps[0].id) : -1);
      }
      return paintFor('feature', 'progress', f.progress);
    }

    // One shared radial gradient per colour gives the bubbles their depth.
    function fillFor(n) {
      if (n.kind === 'branch' || n.kind === 'group') return 'rgba(20,31,40,0.82)';
      var p = paintOf(n), id = 'bmFill' + p.fill.slice(1) + p.glow.slice(1);
      if (!defs.querySelector('#' + id)) {
        defs.insertAdjacentHTML('beforeend', '<radialGradient id="' + id + '" cx="0.36" cy="0.28" r="0.8"><stop offset="0" stop-color="' + p.glow + '"/><stop offset="1" stop-color="' + p.fill + '"/></radialGradient>');
      }
      return 'url(#' + id + ')';
    }

    function strokeFor(n) {
      if (n.kind === 'branch' || n.kind === 'group') return '#3b5164';
      if (n.kind === 'feature' && n.row && n.row.blockedByOpen.length) return '#ff6b6b';
      return paintOf(n).stroke;
    }

    function matches(n) {
      var q = ui.query.trim().toLowerCase();
      if (!q) return true;
      var hay = [n.code, n.label];
      if (n.kind === 'feature') hay.push(n.ref.detail, n.ref.options, n.ref.test, n.ref.notes, n.ref.state, (n.ref.tags || []).join(' '));
      if (n.kind === 'idea') hay.push(n.ref.title, n.ref.note);
      if (n.kind === 'decision') hay.push(n.ref.status);
      return hay.join(' ').toLowerCase().indexOf(q) !== -1;
    }

    // ---------- build / draw ----------
    function rebuild() {
      ctx.flushTyping();
      stale = false;
      ui.tree = buildTree(M, data(), ui.aspect);
      if (!node(ui.focus)) ui.focus = 'root';
      if (!node(ui.sel)) ui.sel = ui.focus;
      gWorld.textContent = '';
      circleEls = {};
      ringEls = [];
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
          // Progress ring: done counts 1, in progress counts 0.5. setView sizes it in screen pixels.
          var track = document.createElementNS(SVGNS, 'circle');
          track.setAttribute('cx', n.ax);
          track.setAttribute('cy', n.ay);
          track.setAttribute('class', 'bm-track');
          gWorld.appendChild(track);
          var ring = null;
          if (n.stats.pct > 0) {
            ring = document.createElementNS(SVGNS, 'path');
            ring.setAttribute('class', 'bm-ring');
            gWorld.appendChild(ring);
          }
          ringEls.push({ n: n, track: track, ring: ring });
        } else if ((n.kind === 'branch' || n.kind === 'group') && !n.children.length) {
          var cue = document.createElementNS(SVGNS, 'circle');
          cue.setAttribute('cx', n.ax);
          cue.setAttribute('cy', n.ay + n.r * EMPTY_Y);
          cue.setAttribute('r', n.r * 0.46);
          cue.setAttribute('class', 'bm-empty');
          gWorld.appendChild(cue);
        }
      });
      restyle();
      if (!ui.anim) setView(ui.moved ? ui.view : targetView(node(ui.focus)));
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

    // Everything outside the opened branch steps back, so the eye stays on it.
    function isAway(n) {
      if (ui.focus === 'root') return false;
      for (var p = n; p; p = p.parent) if (p.id === ui.focus) return false;
      return true;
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
        c.classList.toggle('away', isAway(n));
      });
    }

    // Frames a container. The whole project is framed by its real outline, so the map fills the stage.
    function targetView(n) {
      if (!n) n = ui.tree.root;
      if (n.kind !== 'root') return { x: n.ax, y: n.ay, r: n.r };
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      n.children.forEach(function (c) {
        x0 = Math.min(x0, c.ax - c.r); x1 = Math.max(x1, c.ax + c.r);
        y0 = Math.min(y0, c.ay - c.r); y1 = Math.max(y1, c.ay + c.r);
      });
      var side = Math.min(ui.w, ui.h);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.max(((x1 - x0) * side) / ui.w, ((y1 - y0) * side) / ui.h) / 2 };
    }

    // Keeps a free view inside the project and between the closest and widest zoom.
    function clampView(v) {
      var root = ui.tree.root, r = Math.max(MIN_VIEW, Math.min(root.r * 1.6, v.r));
      var d = Math.hypot(v.x - root.ax, v.y - root.ay), t = d > root.r ? root.r / d : 1;
      return { x: root.ax + (v.x - root.ax) * t, y: root.ay + (v.y - root.ay) * t, r: r };
    }

    function size() {
      var body = el.querySelector('.bm-body');
      if (window.innerWidth > 860 || (window.innerHeight <= 460 && window.innerWidth >= 560)) {
        var top = 0;
        for (var o = body; o; o = o.offsetParent) top += o.offsetTop;
        body.style.height = Math.max(window.innerHeight <= 460 ? 220 : 420, window.innerHeight - top - 10) + 'px';
      } else body.style.height = '';
      ui.w = Math.max(200, stage.clientWidth);
      ui.h = Math.max(120, stage.clientHeight);
      svg.setAttribute('viewBox', '0 0 ' + ui.w + ' ' + ui.h);
    }

    function scaleAt(r) { return Math.min(ui.w, ui.h) / (2 * r * FIT); }
    function scale() { return scaleAt(ui.view.r); }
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
      ringEls.forEach(function (o) {
        var r = Math.max(o.n.r * 0.5, o.n.r - RING_INSET / k);
        o.track.setAttribute('r', r);
        if (o.ring) o.ring.setAttribute('d', arcPath(o.n.ax, o.n.ay, r, o.n.stats.pct));
      });
    }

    function stopAnim() {
      if (ui.anim) cancelAnimationFrame(ui.anim.raf);
      ui.anim = null;
    }
    function calm() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

    // Zoom by `factor` while the point under (sx, sy) stays put.
    function zoomedAt(v, factor, sx, sy) {
      var k0 = scaleAt(v.r), r = Math.max(MIN_VIEW, Math.min(ui.tree.root.r * 1.6, v.r / factor)), k1 = scaleAt(r);
      var dx = sx - ui.w / 2, dy = sy - ui.h / 2;
      return clampView({ x: v.x + dx / k0 - dx / k1, y: v.y + dy / k0 - dy / k1, r: r });
    }

    // Wheel and button zoom ease towards their target instead of jumping.
    function zoomBy(factor, sx, sy) {
      if (sx == null) { sx = ui.w / 2; sy = ui.h / 2; }
      var left = (ui.anim && ui.anim.zoom ? ui.anim.zoom : 0) + Math.log(factor);
      stopAnim();
      ui.moved = true;
      if (calm()) { setView(zoomedAt(ui.view, Math.exp(left), sx, sy)); return; }
      function frame() {
        var step = Math.abs(left) < 0.004 ? left : left * 0.28;
        left -= step;
        ui.anim = left ? { raf: requestAnimationFrame(frame), zoom: left } : null;
        setView(zoomedAt(ui.view, Math.exp(step), sx, sy));
      }
      ui.anim = { raf: requestAnimationFrame(frame), zoom: left };
    }

    function panBy(dx, dy) {
      stopAnim();
      ui.moved = true;
      var k = scale();
      setView(clampView({ x: ui.view.x - dx / k, y: ui.view.y - dy / k, r: ui.view.r }));
    }

    function animateTo(n, instant) {
      var to = targetView(n);
      stopAnim();
      ui.moved = false;
      if (instant || calm()) { setView(to); return; }
      var path = zoomPath({ x: ui.view.x, y: ui.view.y, r: ui.view.r }, to);
      var t0 = performance.now(), dur = Math.max(420, Math.min(900, 360 + path.length * 260));
      function frame(t) {
        var p = Math.max(0, Math.min(1, (t - t0) / dur));
        var e = p * p * p * (p * (p * 6 - 15) + 10);
        ui.anim = p < 1 ? { raf: requestAnimationFrame(frame) } : null;
        setView(path.at(p < 1 ? e : 1));
      }
      ui.anim = { raf: requestAnimationFrame(frame) };
    }

    // Title of a branch or group, set inside the crown that the layout keeps clear of bubbles.
    function crownLabel(n, p, sr, cls) {
      var y = Math.min(16, 3 + sr * 0.04), lead = 1.1;
      var empty = !n.children.length;
      // Both lines are sized from the crown, so a title can never reach the bubbles below it.
      var room = sr * (empty ? 0.6 : CROWN) - y - 1;
      var named = room >= 20;
      var codePx = Math.min(18, named ? (room / lead) * 0.46 : room / 0.95, Math.max(11, sr * 0.17));
      if (codePx < 8.5) return '';
      var widthAt = function (d) { return 2 * Math.sqrt(Math.max(0, 2 * sr * d - d * d)); };
      var pct = n.kind === 'branch' && !empty && n.stats.total ? Math.round(n.stats.pct * 100) + '%' : '';
      var h = '<span class="chip" style="font-size:' + codePx.toFixed(1) + 'px"><b>' + esc(n.code) + '</b>' + (pct && sr >= 58 ? '<i>' + pct + '</i>' : '') + '</span>';
      var used = codePx * lead;
      if (named) {
        var line = fitLine(n.label, widthAt(y + codePx * lead + 6) - 6, Math.min(28, (room / lead) * 0.54), 9);
        h += '<span class="name" style="font-size:' + line.px.toFixed(1) + 'px">' + esc(line.text) + '</span>';
        used += line.px * lead;
      }
      if (sr >= 120 && room - used >= 18) {
        var c = n.children.length;
        h += '<span class="meta">' + (n.kind === 'branch'
          ? (n.stats.total ? n.stats.done + '/' + n.stats.total + ' done' : 'No features yet')
          : c + (n.group === 'ideas' ? ' loose idea' : ' decision') + (c === 1 ? '' : 's')) + '</span>';
      }
      var out = '<div class="' + cls + '" data-label="' + esc(n.id) + '" style="left:' + p.x.toFixed(1) + 'px;top:' + (p.y - sr + y).toFixed(1) + 'px">' + h + '</div>';
      if (empty && sr >= 30) {
        var note = sr < 110 ? '+' : n.group === 'ideas' ? 'Loose ideas land here' : n.kind === 'branch' ? 'Add the first feature' : 'No decisions yet';
        out += '<div class="bm-l bm-l-empty" style="left:' + p.x.toFixed(1) + 'px;top:' + (p.y + sr * EMPTY_Y).toFixed(1) + 'px">' + note + '</div>';
      }
      return out;
    }

    function drawLabels() {
      if (!ui.tree) return;
      var k = scale();
      var f = node(ui.focus) || ui.tree.root;
      // At project level the branch titles carry the map. Leaf labels start once a branch is opened or zoomed into.
      var close = ui.view.r < targetView(ui.tree.root).r * 0.7;
      var html = [];
      walk(ui.tree.root, function (n) {
        if (n.kind === 'root') return;
        var sr = n.r * k;
        var p = toScreen(n.ax, n.ay);
        if (p.x + sr < -40 || p.x - sr > ui.w + 40 || p.y + sr < -40 || p.y - sr > ui.h + 40) return;
        var dim = ui.query.trim() && !matches(n) ? ' dim' : '';
        var cls = 'bm-l bm-l-' + n.kind + (n.id === ui.sel ? ' sel' : '') + (isAway(n) ? ' away' : '');
        if (n.kind === 'branch' || n.kind === 'group') { html.push(crownLabel(n, p, sr, cls)); return; }
        if (!(n.parent === f && f.kind !== 'root') && !close) return;
        if (sr < 16) return;
        cls += dim;
        var inner = '';
        var sc = Math.max(0.8, Math.min(1.55, sr / 78));
        var charW = 6.6 * sc;
        var maxChars = Math.max(5, Math.floor((sr * 1.45) / charW));
        var maxLines = sr > 70 ? 4 : sr > 46 ? 3 : sr > 30 ? 2 : 1;
        if (n.kind === 'feature') {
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
      // Bow by the visible gap, so links between neighbours stay short and straight.
      var bow = Math.min(60, (d - ra - rb) * 0.22);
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
      function swatch(p, text) { return '<span><i style="background:' + p.fill + ';border-color:' + p.stroke + '"></i>' + esc(text) + '</span>'; }
      var items;
      if (ui.color === 'progress') {
        items = ['done', 'in_progress', 'not_started'].map(function (v) { return swatch(paintFor('feature', 'progress', v), PROGRESS_LABEL[v]); });
      } else if (ui.color === 'state') {
        var used = {};
        M.getAllFeatures(data()).forEach(function (r) { used[r.feature.state] = true; });
        items = Object.keys(used).map(function (s) { return swatch(paintFor('feature', 'state', s), s); });
      } else {
        items = (data().phases || []).map(function (p, i) { return swatch(paintFor('feature', 'phase', i), p.id); });
        items.push(swatch(paintFor('feature', 'phase', -1), 'No phase'));
      }
      items.push('<span><i class="ring-red"></i>Blocked</span>');
      items.push(swatch(paintFor('decision', '', 'open'), 'Open decision'));
      items.push('<span><i class="ring-ice"></i>Idea</span>');
      el.querySelector('.bm-legend').innerHTML = items.join('');
      el.querySelectorAll('.bm-seg').forEach(function (seg) {
        var key = seg.dataset.seg;
        seg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b.dataset.v === ui[key]); });
      });
      hintEl.textContent = 'Drag the background to pan, scroll or pinch to zoom. Drop a feature on a branch, feature or decision to move, link or block it.';
    }

    function renderCrumbs() {
      var f = node(ui.focus) || ui.tree.root;
      var chain = [];
      for (var n = f; n; n = n.parent) chain.unshift(n);
      var s = node(ui.sel);
      if (s && s !== f && s.parent === f && !(s.children && s.children.length)) chain.push(s);
      var crumbs = el.querySelector('.bm-crumbs');
      crumbs.innerHTML = chain.map(function (n, i) {
        var txt = n.kind === 'root' ? 'Project' : (n.code ? n.code + ' · ' : '') + n.label;
        return (i ? '<span class="sep">›</span>' : '') + '<button type="button" class="crumb' + (i === chain.length - 1 ? ' cur' : '') + '" data-crumb="' + esc(n.id) + '">' + esc(txt) + '</button>';
      }).join('');
      crumbs.scrollLeft = crumbs.scrollWidth;
    }

    // ---------- navigation ----------
    function go(id, opts) {
      ctx.flushTyping();
      if (stale) rebuild();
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

    // Steps back: first to the framed bubble if the view was moved, then up one level.
    function zoomOut() {
      var f = node(ui.focus);
      go(f && f.parent && !ui.moved ? f.parent.id : ui.focus, { reframe: true });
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

    function ideaBox(ph) { return '<textarea name="title" class="bm-grow" rows="1" required placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '"></textarea>'; }
    function countText(v) { var n = String(v || '').length; return n.toLocaleString('en-US') + ' character' + (n === 1 ? '' : 's') + ' · no limit'; }

    // Text boxes grow with their content, then scroll inside.
    function grow(ta) {
      var dock = ta.closest('.bm-dock');
      if (dock) dock.classList.toggle('tall', ta.value.length > 60 || ta.value.indexOf('\n') !== -1);
      var max = Math.max(120, Math.round(window.innerHeight * (dock ? 0.22 : 0.5)));
      ta.style.height = 'auto';
      var h = ta.scrollHeight + 2;
      ta.style.height = Math.min(max, h) + 'px';
      ta.style.overflowY = h > max ? 'auto' : 'hidden';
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
      var focusAdd = keep && act && panelEl.contains(act) && act.form && act.form.dataset.add && act.name;
      var focusAt = focusKey ? '[data-k="' + focusKey + '"]' : focusAdd ? 'form[data-add="' + act.form.dataset.add + '"] [name="' + focusAdd + '"]' : '';
      var range = focusAt && typeof act.selectionStart === 'number' ? [act.selectionStart, act.selectionEnd, act.scrollTop] : null;
      redrawing = true;
      panelEl.innerHTML = h;
      redrawing = false;
      if (!keep) { panelEl.classList.remove('enter'); void panelEl.offsetWidth; panelEl.classList.add('enter'); }
      panelEl.dataset.sel = n.id;
      bindPanel(n);
      restoreAdds(n);
      panelEl.querySelectorAll('.bm-grow').forEach(grow);
      panelEl.scrollTop = scroll;
      var el2 = focusAt && panelEl.querySelector(focusAt);
      if (el2) {
        el2.focus({ preventScroll: true });
        if (range && el2.setSelectionRange) try { el2.setSelectionRange(range[0], range[1]); el2.scrollTop = range[2]; } catch (e) { /* ignore */ }
      }
    }

    // Redraws after typing. It waits for a press to end and for an open menu to close, so neither is lost.
    var settleTimer = null;
    function settleSoon() {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(function () {
        var a = document.activeElement;
        if (!stale || panelDown || el.closest('[hidden]') || (a && a.tagName === 'SELECT' && panelEl.contains(a))) return;
        rebuild();
      }, 0);
    }
    panelEl.addEventListener('focusout', settleSoon);
    panelEl.addEventListener('pointerdown', function () { panelDown = true; });
    ['pointerup', 'pointercancel'].forEach(function (t) {
      window.addEventListener(t, function () { if (panelDown) { panelDown = false; settleSoon(); } }, true);
    });

    // Unsent text in the "add" boxes lives in the composer scratchpad, one entry per bubble and box.
    function addKey(n, form) { return 'add:' + n.id + ':' + form.dataset.add; }
    function addBox(form) { return form.querySelector('textarea, input[type="text"]'); }
    function restoreAdds(n) {
      panelEl.querySelectorAll('form.bm-add').forEach(function (form) {
        var box = addBox(form), d = box && ctx.scratch.get(addKey(n, form));
        if (box) box.value = (d && d.text) || '';
      });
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
        '<p class="sub">Every bubble is part of the plan. Tap a branch to zoom in, then edit anything in this panel. Every keystroke autosaves. The Sync tab links project.json and keeps snapshots.</p></div>' +
        '<div class="bm-stats">' + statRow('features', rows.length) + statRow('done', done) + statRow('in progress', wip) + statRow('blocked', blocked) +
          statRow('open decisions', st.openDecisions) + statRow('ideas', (d.ideas || []).length) + '</div>' +
        (val.errors.length || val.warnings.length ? '<button type="button" class="sm bm-issues" data-tab-go="graph">' + val.errors.length + ' error(s) · ' + val.warnings.length + ' warning(s) · review</button>' : '') +
        '<h3 class="bm-h3">Phases</h3>' + phaseBars +
        '<h3 class="bm-h3">Add to the roadmap</h3>' +
        '<form class="bm-add" data-add="branch"><input type="text" name="name" placeholder="New branch name" required maxlength="80"><button type="submit" class="sm primary">+ Branch</button></form>' +
        '<form class="bm-add" data-add="decision"><input type="text" name="name" placeholder="New decision to make" required maxlength="160"><button type="submit" class="sm">+ Decision</button></form>' +
        '<form class="bm-add" data-add="idea">' + ideaBox('Loose idea for the board') + '<button type="submit" class="sm mint">+ Idea</button></form>';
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
        '<form class="bm-add" data-add="idea">' + ideaBox('Idea for this branch') + '<button type="submit" class="sm mint">+ Idea</button></form>' +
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
          '<textarea class="bm-idea-text bm-grow" data-k="title" rows="3" aria-label="Idea">' + esc(it.title) + '</textarea>' +
          '<span class="bm-count">' + countText(it.title) + '</span></div>' +
        field('Note', '<textarea class="bm-grow" data-k="note" rows="3" placeholder="Why, how, what it could become">' + esc(it.note || '') + '</textarea>') +
        field('Belongs to', '<select data-k="branch">' + branchOptions(it.branch || '', true, 'Idea board (no branch)') + '</select>') +
        '<h3 class="bm-h3">Turn into a feature</h3>' +
        '<form class="bm-add" data-add="promote"><select name="branch" aria-label="Target branch" required>' + branchOptions(it.branch || '', true, 'Pick a branch…') + '</select><button type="submit" class="sm primary">Promote</button></form>' +
        '<p class="sub">Promoting creates a Proposed feature with the next free ID and removes the idea.</p>' +
        '<div class="bm-actions"><button type="button" class="sm" data-full="idea">Full editor</button><button type="button" class="sm danger" data-del="idea">Delete idea</button></div>';
    }

    function panelIdeaGroup(n) {
      var list = n.children.map(function (k) {
        return '<li><button type="button" class="bm-row" data-go="' + esc(k.id) + '"><i class="dot idea"></i><span>' + esc(k.label) + '</span></button></li>';
      }).join('');
      var all = (data().ideas || []).length;
      return '<div class="bm-head"><span class="bm-kind">Idea board</span><h2>Brainstorm</h2>' +
        '<p class="sub">Loose ideas with no branch yet (' + n.children.length + ' here, ' + all + ' in total). Drag one onto a branch, or open it and promote it to a feature. Ideas are saved under <code>ideas</code> in project.json and are ignored by the graph tools.</p></div>' +
        (list ? '<ul class="bm-list">' + list + '</ul>' : '') +
        '<form class="bm-add" data-add="idea">' + ideaBox('New idea, any length') + '<button type="submit" class="sm mint">+ Idea</button></form>';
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

      // Text fields save while you type and count as one undo step. The map redraws once you leave the field.
      panelEl.querySelectorAll('[data-k]').forEach(function (inp) {
        var k = inp.dataset.k;
        if (inp.tagName === 'SELECT') {
          inp.addEventListener('change', function () {
            var s = fieldStep(k, inp.value);
            apply(s.fn, s.label);
          });
          return;
        }
        inp.addEventListener('input', function () { ctx.typed(inp, write); });
        inp.addEventListener('change', function () { if (!redrawing) { ctx.typed(inp, write); leave(); } }); // autofill may skip `input`
        inp.addEventListener('blur', leave);
        if (inp.tagName === 'INPUT') inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });

        function write() {
          var s = fieldStep(k, inp.value);
          if (s.blank) return; // wait: most likely the text is being replaced
          try {
            if (ctx.commitLive(s.fn(data()), s.label, n.id + ' ' + k)) stale = true;
          } catch (e) { ctx.toast(e.message, true); }
        }
        function leave() {
          if (redrawing) return;
          ctx.flushTyping();
          if (fieldStep(k, inp.value).blank) {
            ctx.toast(fieldStep(k, inp.value).blank + ' cannot be empty', true);
            inp.value = inp.defaultValue;
            write();
          }
          ctx.sealTyping();
          settleSoon();
        }
      });
      function fieldStep(k, v) {
        var id = n.ref.id, blank = !v.trim();
        if (n.kind === 'feature') {
          var patch = {};
          if (k === 'tags') {
            var tags = v.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
            patch.tags = tags.length ? tags : undefined;
          } else if (k === 'priority' || k === 'owner' || k === 'notes') patch[k] = blank ? undefined : v;
          else patch[k] = v;
          return { blank: k === 'title' && blank && 'Title', label: 'Edit ' + id + ' ' + k, fn: function (d) { return M.updateFeature(d, id, patch); } };
        }
        if (n.kind === 'branch') return { blank: blank && 'Name', label: 'Rename branch ' + id, fn: function (d) { return M.updateBranch(d, id, { name: v.trim() }); } };
        if (n.kind === 'decision') return { blank: blank && 'Decision text', label: 'Edit decision ' + id, fn: function (d) { return M.updateDecision(d, id, { name: v.trim() }); } };
        var ip = {};
        ip[k] = k === 'title' ? v.trim() : v;
        return { blank: k === 'title' && blank && 'Idea text', label: 'Edit idea ' + id, fn: function (d) { return M.updateIdea(d, id, ip); } };
      }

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
        ctx.flushTyping();
        if (kind === 'feature') ctx.openFeatureModal(n.ref.id);
        else if (kind === 'branch') ctx.openBranchModal(n.ref.id);
        else if (kind === 'decision') ctx.openDecisionModal(n.ref.id);
        else if (kind === 'idea') ctx.openIdeaModal(n.ref.id);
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
        var box = addBox(form), key = addKey(n, form);
        if (box) box.addEventListener('input', function () { ctx.scratch.set(key, { text: box.value }); });
        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var kind = form.dataset.add, ok = true;
          // Adding redraws the panel, so the box is cleared first and refilled if the add fails.
          var unsent = box && ctx.scratch.get(key);
          if (unsent) ctx.scratch.set(key, null);
          var fd = function (name) { var x = form.elements[name]; return x ? String(x.value || '').trim() : ''; };
          if (kind === 'branch') {
            var bid = nextBranchId();
            ui.sel = 'b:' + bid;
            ok = apply(function (d) { return M.addBranch(d, { id: bid, name: fd('name') }); }, 'Add branch ' + bid, 'Added branch ' + bid);
          } else if (kind === 'decision') {
            var did = nextDecisionId();
            ui.sel = 'd:' + did;
            ok = apply(function (d) { return M.addDecision(d, { id: did, name: fd('name'), status: 'open', blocks: [] }); }, 'Add decision ' + did, 'Added ' + did);
          } else if (kind === 'feature') {
            var fid = M.nextFeatureId(data(), n.ref.id);
            ui.sel = 'f:' + fid;
            ok = apply(function (d) { return M.addFeature(d, n.ref.id, { id: fid, title: fd('title'), state: 'Proposed', progress: 'not_started' }); }, 'Add feature ' + fid, 'Added ' + fid);
          } else if (kind === 'idea') {
            var branch = n.kind === 'branch' ? n.ref.id : undefined;
            var iid = M.nextIdeaId(data());
            ok = apply(function (d) { return M.addIdea(d, { id: iid, title: fd('title'), branch: branch }); }, 'Add idea', 'Idea added');
          } else if (kind === 'link') {
            var lk = fd('kind'), path = fd('path');
            ok = apply(function (d) { return M.addLink(d, lk, n.ref.id, path); }, 'Add ' + lk + ' link', 'Linked ' + path);
          } else if (kind === 'promote') {
            var tb = fd('branch');
            if (!tb) { ctx.toast('Pick a branch first', true); return; }
            try {
              ctx.flushTyping();
              var it = data().ideas.find(function (x) { return x.id === n.ref.id; });
              var short = splitIdea(it.title, it.note);
              var res = M.promoteIdea(M.updateIdea(data(), n.ref.id, short), n.ref.id, tb);
              ui.sel = 'f:' + res.featureId;
              ctx.commit(res.data, 'Promote idea ' + n.ref.id, { toast: 'Promoted to feature ' + res.featureId });
            } catch (e) { ctx.toast(e.message, true); }
          }
          if (!ok && unsent) ctx.scratch.set(key, unsent);
        });
      });
    }

    // ---------- pointer: click, drag & drop ----------
    function nodeAtEvent(ev, skipId) {
      var p = stagePoint(ev.clientX, ev.clientY), w = toWorld(p.x, p.y);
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

    var touches = {};
    function touchList() { return Object.keys(touches).map(function (id) { return touches[id]; }); }
    function stagePoint(x, y) {
      var rect = stage.getBoundingClientRect();
      return { x: x - rect.left - stage.clientLeft, y: y - rect.top - stage.clientTop };
    }
    function dropGhost() {
      ghost.hidden = true;
      stage.classList.remove('dragging', 'panning');
      ui.dropTarget = null;
    }

    stage.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest('.bm-zoom') || (ev.button !== 0 && ev.button !== 1)) return;
      touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      try { stage.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic pointer */ }
      var pts = touchList();
      if (pts.length === 2) {
        // A second finger turns whatever the first one started into a pinch.
        if (ui.drag && ui.drag.mode === 'drop') { dropGhost(); restyle(); }
        ui.drag = null;
        stopAnim();
        ui.pinch = { d: Math.max(8, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        return;
      }
      if (pts.length > 2) return;
      if (ev.button === 1) ev.preventDefault();
      ui.drag = { x: ev.clientX, y: ev.clientY, node: nodeAtEvent(ev), mode: '', pan: ev.button === 1, id: ev.pointerId };
    });

    stage.addEventListener('pointermove', function (ev) {
      var at = touches[ev.pointerId];
      if (!at) return;
      var last = { x: at.x, y: at.y };
      at.x = ev.clientX; at.y = ev.clientY;
      if (ui.pinch) {
        var pts = touchList();
        if (pts.length < 2) return;
        var d = Math.max(8, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        var mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2, mid = stagePoint(mx, my);
        ui.moved = true;
        var k = scale();
        var v = { x: ui.view.x - (mx - ui.pinch.x) / k, y: ui.view.y - (my - ui.pinch.y) / k, r: ui.view.r };
        setView(zoomedAt(v, d / ui.pinch.d, mid.x, mid.y));
        ui.pinch = { d: d, x: mx, y: my };
        return;
      }
      var dg = ui.drag;
      if (!dg || dg.id !== ev.pointerId) return;
      if (!dg.mode && Math.abs(ev.clientX - dg.x) + Math.abs(ev.clientY - dg.y) > 9) {
        var movable = !dg.pan && dg.node && (dg.node.kind === 'feature' || dg.node.kind === 'idea' || dg.node.kind === 'decision');
        dg.mode = movable ? 'drop' : 'pan';
        stage.classList.add(movable ? 'dragging' : 'panning');
        if (movable) {
          ghost.hidden = false;
          ghost.textContent = (dg.node.kind === 'idea' ? '✦ ' : dg.node.code + ' ') + dg.node.label;
        } else last = { x: dg.x, y: dg.y };
      }
      if (!dg.mode) return;
      ev.preventDefault();
      if (dg.mode === 'pan') { panBy(ev.clientX - last.x, ev.clientY - last.y); return; }
      var p = stagePoint(ev.clientX, ev.clientY);
      ghost.style.left = p.x + 'px';
      ghost.style.top = p.y + 'px';
      var tgt = nodeAtEvent(ev, dg.node.id);
      var act = dropAction(dg.node, tgt);
      var tid = act && !act.blocked ? tgt.id : null;
      if (tid !== ui.dropTarget) { ui.dropTarget = tid; restyle(); }
      ghost.dataset.action = act ? act.label : 'Drop on a branch, feature or decision';
    });

    function endDrag(ev, cancelled) {
      delete touches[ev.pointerId];
      if (ui.pinch) {
        var left = Object.keys(touches);
        if (left.length < 2) ui.pinch = null;
        // The finger that stays down keeps panning and never counts as a tap.
        if (left.length === 1) ui.drag = { x: touches[left[0]].x, y: touches[left[0]].y, node: null, mode: 'pan', id: Number(left[0]) };
        return;
      }
      var dg = ui.drag;
      if (!dg || dg.id !== ev.pointerId) return;
      ui.drag = null;
      if (dg.mode === 'pan') { stage.classList.remove('panning'); return; }
      if (dg.mode === 'drop') {
        dropGhost();
        var tgt = cancelled ? null : nodeAtEvent(ev, dg.node.id);
        var act = dropAction(dg.node, tgt);
        if (act && act.blocked) { ctx.toast(act.label, true); restyle(); }
        else if (act) apply(act.run, act.label, act.label + ' · undo with Ctrl+Z');
        else restyle();
        return;
      }
      if (cancelled || dg.pan) return;
      // A plain click.
      var n = dg.node;
      if (!n || n.kind === 'root') { zoomOut(); return; }
      var f = node(ui.focus);
      // Clicking the focused container's own background zooms out one level.
      if (n === f) { if (ui.sel !== f.id) go(f.id); else zoomOut(); return; }
      // When zoomed far out, a click on a grandchild opens its parent first.
      if (n.parent && n.parent !== f && n.parent.parent === f && n.parent.kind !== 'root' && !(ui.moved && n.r * scale() >= 26)) { go(n.parent.id); return; }
      go(n.id);
    }
    stage.addEventListener('pointerup', function (ev) { endDrag(ev, false); });
    stage.addEventListener('pointercancel', function (ev) { endDrag(ev, true); });

    stage.addEventListener('dblclick', function (ev) {
      var n = nodeAtEvent(ev);
      if (n && n.kind === 'feature') ctx.openFeatureModal(n.ref.id);
    });

    stage.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var step = 70, keys = {
        Escape: zoomOut, Backspace: zoomOut, '0': fitAll, Home: fitAll,
        '+': function () { zoomBy(1.4); }, '=': function () { zoomBy(1.4); }, '-': function () { zoomBy(1 / 1.4); },
        ArrowLeft: function () { panBy(step, 0); }, ArrowRight: function () { panBy(-step, 0); },
        ArrowUp: function () { panBy(0, step); }, ArrowDown: function () { panBy(0, -step); }
      };
      if (!keys[ev.key] || ev.target.closest('.bm-zoom')) return;
      ev.preventDefault();
      keys[ev.key]();
    });

    stage.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var unit = ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? ui.h : 1;
      var dy = Math.max(-240, Math.min(240, ev.deltaY * unit));
      var p = stagePoint(ev.clientX, ev.clientY);
      // Trackpad pinches arrive as small ctrl+wheel steps.
      zoomBy(Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.0022)), p.x, p.y);
    }, { passive: false });

    function fitAll() { go('root', { reframe: true }); }
    el.querySelector('[data-zoom="in"]').addEventListener('click', function () { zoomBy(1.6); });
    el.querySelector('[data-zoom="out"]').addEventListener('click', function () { zoomBy(1 / 1.6); });
    el.querySelector('[data-zoom="home"]').addEventListener('click', fitAll);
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

    var quick = el.querySelector('.bm-quick'), quickIn = el.querySelector('.bm-quick-in');
    function focusBranch() {
      var f = node(ui.focus);
      return f && f.kind === 'branch' ? f.ref.id : undefined;
    }
    quick.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var t = quickIn.value.trim();
      if (!t) return;
      // A note or branch picked in the full editor belongs to this text.
      var kept = ctx.scratch.get('quick') || {};
      var branch = kept.branch != null ? kept.branch : focusBranch();
      if (!apply(function (d) { return M.addIdea(d, { title: t, note: kept.note, branch: branch }); }, 'Add idea', branch ? 'Idea added to branch ' + branch : 'Idea added to the idea board')) return;
      ctx.scratch.set('quick', null);
      syncComposer();
      quickIn.focus();
    });
    quickIn.addEventListener('input', function () {
      var kept = ctx.scratch.get('quick') || {};
      ctx.scratch.set('quick', { text: quickIn.value, note: kept.note, branch: kept.branch });
    });
    // Shows what the scratchpad holds after the full editor, a recovery or a reload changed it.
    function syncComposer() {
      var d = ctx.scratch.get('quick');
      quickIn.value = (d && d.text) || '';
      grow(quickIn);
      var n = node(ui.sel);
      if (n) { restoreAdds(n); panelEl.querySelectorAll('.bm-grow').forEach(grow); }
    }
    quick.querySelector('[data-idea-full]').addEventListener('click', function () {
      ctx.openIdeaModal(null, { key: 'quick', branch: focusBranch() });
    });
    el.addEventListener('input', function (ev) {
      var ta = ev.target;
      if (!ta.classList.contains('bm-grow')) return;
      grow(ta);
      var count = ta.classList.contains('bm-idea-text') && panelEl.querySelector('.bm-count');
      if (count) count.textContent = countText(ta.value);
    });
    // Enter adds the idea and Shift+Enter starts a new line. On touch keyboards Enter is always a new line.
    el.addEventListener('keydown', function (ev) {
      var ta = ev.target;
      if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || !ta.form || !ta.classList.contains('bm-grow')) return;
      if (!ev.ctrlKey && !ev.metaKey && window.matchMedia('(pointer: coarse)').matches) return;
      ev.preventDefault();
      ta.form.requestSubmit();
    });

    document.addEventListener('keydown', function (ev) {
      if (el.closest('[hidden]')) return;
      var tag = (ev.target && ev.target.tagName || '').toLowerCase();
      if (ev.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') { ev.preventDefault(); search.focus(); }
    });

    // The map repacks when the window changes shape, not while the composer grows.
    function readAspect() {
      var a = ui.w / ui.h;
      ui.aspect = a > 1.45 ? 1.7 : a > 1.1 ? 1.3 : a > 0.85 ? 1 : 0.75;
    }
    var lastWidth = 0;
    function refit() {
      size();
      if (ui.tree) setView(ui.anim || ui.moved ? ui.view : targetView(node(ui.focus)));
    }
    window.addEventListener('resize', function () {
      if (el.closest('[hidden]') || !ui.tree) return;
      size();
      var was = ui.aspect;
      if (window.innerWidth !== lastWidth) readAspect();
      lastWidth = window.innerWidth;
      if (ui.aspect !== was) { stopAnim(); ui.moved = false; rebuild(); } else refit();
    });

    var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () {
      if (el.closest('[hidden]')) return;
      refit();
    }) : null;
    if (ro) ro.observe(stage);

    return {
      render: function () {
        size();
        var first = !ui.tree;
        if (first || window.innerWidth !== lastWidth) readAspect();
        lastWidth = window.innerWidth;
        rebuild();
        if (first) syncComposer();
        if (first && !calm()) {
          // Open with one glide from far out to the framed project.
          var home = targetView(ui.tree.root);
          setView({ x: home.x, y: home.y, r: home.r * 1.7 });
          animateTo(ui.tree.root);
        }
      },
      focus: function (id) { go(id); },
      syncComposer: syncComposer,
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
    fitLine: fitLine,
    ideaLabel: ideaLabel,
    splitIdea: splitIdea,
    paintFor: paintFor,
    zoomPath: zoomPath,
    CROWN: CROWN,
    STATES: Object.keys(STATE_COLORS),
    PHASE_COUNT: PHASE_COLORS.length,
    walk: walk
  };
});
