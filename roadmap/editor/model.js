(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CinderRoadmapModel = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STANDARD_FEATURE_KEYS = {
    id: true,
    title: true,
    state: true,
    progress: true,
    detail: true,
    options: true,
    test: true
  };

  var KNOWN_TOP_KEYS = {
    _readme: true,
    branches: true,
    phases: true,
    decisions: true,
    depends: true,
    flow: true,
    code: true,
    docs: true
  };

  var DEFAULT_STATES = [
    'Proposed',
    'Documented',
    'Established',
    'Prototype',
    'In review',
    'Owner direction',
    'Open decision',
    'Future (post-1.0 release)'
  ];

  var DEFAULT_PROGRESS = ['not_started', 'in_progress', 'done'];
  var DEFAULT_DECISION_STATUSES = ['open', 'decided', 'deferred'];

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function isPair(v) {
    return Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string';
  }

  function stableStringify(v) {
    return JSON.stringify(v);
  }

  function normalizeId(raw) {
    return String(raw == null ? '' : raw).trim();
  }

  function serializeProject(data, indent) {
    var spaces = typeof indent === 'number' ? indent : 1;
    return JSON.stringify(data, null, spaces);
  }

  function parseProjectJson(textOrObj) {
    var errors = [];
    var warnings = [];
    var data;

    if (typeof textOrObj === 'string') {
      try {
        data = JSON.parse(textOrObj);
      } catch (err) {
        return {
          ok: false,
          data: null,
          errors: ['Invalid JSON syntax: ' + err.message],
          warnings: []
        };
      }
    } else if (isPlainObject(textOrObj)) {
      data = deepClone(textOrObj);
    } else {
      return {
        ok: false,
        data: null,
        errors: ['Project data must be a JSON object.'],
        warnings: []
      };
    }

    if (!isPlainObject(data)) {
      return {
        ok: false,
        data: null,
        errors: ['Root value must be a JSON object.'],
        warnings: []
      };
    }

    if (data._readme !== undefined && typeof data._readme !== 'string') {
      errors.push('"_readme" must be a string when present.');
    }
    if (!Array.isArray(data.branches)) {
      errors.push('"branches" must be an array.');
    } else {
      data.branches.forEach(function (b, bi) {
        if (!isPlainObject(b)) {
          errors.push('branches[' + bi + '] must be an object.');
          return;
        }
        if (typeof b.id !== 'string' || !b.id.trim()) {
          errors.push('branches[' + bi + '].id must be a non-empty string.');
        }
        if (typeof b.name !== 'string') {
          errors.push('branches[' + bi + '].name must be a string.');
        }
        if (!Array.isArray(b.features)) {
          errors.push('branches[' + bi + '].features must be an array.');
        } else {
          b.features.forEach(function (f, fi) {
            if (!isPlainObject(f)) {
              errors.push('branches[' + bi + '].features[' + fi + '] must be an object.');
              return;
            }
            if (typeof f.id !== 'string' || !f.id.trim()) {
              errors.push('branches[' + bi + '].features[' + fi + '].id must be a non-empty string.');
            }
            if (typeof f.title !== 'string') {
              errors.push('branches[' + bi + '].features[' + fi + '].title must be a string.');
            }
          });
        }
      });
    }

    if (!Array.isArray(data.phases)) {
      errors.push('"phases" must be an array.');
    } else {
      data.phases.forEach(function (p, pi) {
        if (!isPlainObject(p)) {
          errors.push('phases[' + pi + '] must be an object.');
          return;
        }
        if (typeof p.id !== 'string' || !p.id.trim()) {
          errors.push('phases[' + pi + '].id must be a non-empty string.');
        }
        if (typeof p.name !== 'string') {
          errors.push('phases[' + pi + '].name must be a string.');
        }
        if (!Array.isArray(p.features) || p.features.some(function (x) { return typeof x !== 'string'; })) {
          errors.push('phases[' + pi + '].features must be an array of feature ID strings.');
        }
      });
    }

    if (!Array.isArray(data.decisions)) {
      errors.push('"decisions" must be an array.');
    } else {
      data.decisions.forEach(function (d, di) {
        if (!isPlainObject(d)) {
          errors.push('decisions[' + di + '] must be an object.');
          return;
        }
        if (typeof d.id !== 'string' || !d.id.trim()) {
          errors.push('decisions[' + di + '].id must be a non-empty string.');
        }
        if (typeof d.name !== 'string') {
          errors.push('decisions[' + di + '].name must be a string.');
        }
        if (typeof d.status !== 'string') {
          errors.push('decisions[' + di + '].status must be a string.');
        }
        if (!Array.isArray(d.blocks) || d.blocks.some(function (x) { return typeof x !== 'string'; })) {
          errors.push('decisions[' + di + '].blocks must be an array of feature ID strings.');
        }
      });
    }

    if (data.depends !== undefined) {
      if (!Array.isArray(data.depends)) {
        errors.push('"depends" must be an array of [from, to] pairs.');
      } else {
        data.depends.forEach(function (e, i) {
          if (!isPair(e)) errors.push('depends[' + i + '] must be a [string, string] pair.');
        });
      }
    } else {
      warnings.push('"depends" is missing; it will be treated as empty.');
    }

    if (data.flow !== undefined) {
      if (!Array.isArray(data.flow)) {
        errors.push('"flow" must be an array of [from, to] pairs.');
      } else {
        data.flow.forEach(function (e, i) {
          if (!isPair(e)) errors.push('flow[' + i + '] must be a [string, string] pair.');
        });
      }
    } else {
      warnings.push('"flow" is missing; it will be treated as empty.');
    }

    ['code', 'docs'].forEach(function (kind) {
      if (data[kind] === undefined) {
        warnings.push('"' + kind + '" is missing; it will be treated as empty.');
        return;
      }
      if (!isPlainObject(data[kind])) {
        errors.push('"' + kind + '" must be an object mapping feature IDs to string arrays.');
        return;
      }
      Object.keys(data[kind]).forEach(function (fid) {
        var val = data[kind][fid];
        if (!Array.isArray(val) || val.some(function (x) { return typeof x !== 'string'; })) {
          errors.push(kind + '["' + fid + '"] must be an array of file path strings.');
        }
      });
    });

    if (errors.length) {
      return { ok: false, data: null, errors: errors, warnings: warnings };
    }

    return { ok: true, data: data, errors: [], warnings: warnings };
  }

  function findBranchIndex(data, branchId) {
    var list = data.branches || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === branchId) return i;
    }
    return -1;
  }

  function getBranch(data, branchId) {
    var idx = findBranchIndex(data, branchId);
    return idx >= 0 ? data.branches[idx] : null;
  }

  function findFeature(data, featureId) {
    var branches = data.branches || [];
    for (var bi = 0; bi < branches.length; bi++) {
      var feats = branches[bi].features || [];
      for (var fi = 0; fi < feats.length; fi++) {
        if (feats[fi].id === featureId) {
          return {
            feature: feats[fi],
            branch: branches[bi],
            branchIndex: bi,
            featureIndex: fi
          };
        }
      }
    }
    return null;
  }

  function findPhaseIndex(data, phaseId) {
    var list = data.phases || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === phaseId) return i;
    }
    return -1;
  }

  function findDecisionIndex(data, decisionId) {
    var list = data.decisions || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === decisionId) return i;
    }
    return -1;
  }

  function getFeatureMap(data) {
    var map = Object.create(null);
    (data.branches || []).forEach(function (b) {
      (b.features || []).forEach(function (f) {
        map[f.id] = { feature: f, branch: b };
      });
    });
    return map;
  }

  function getBranchMap(data) {
    var map = Object.create(null);
    (data.branches || []).forEach(function (b) {
      map[b.id] = b;
    });
    return map;
  }

  function getAllFeatures(data) {
    var phaseByFeat = Object.create(null);
    (data.phases || []).forEach(function (p) {
      (p.features || []).forEach(function (fid) {
        if (!phaseByFeat[fid]) phaseByFeat[fid] = [];
        phaseByFeat[fid].push(p.id);
      });
    });

    var openBlockers = Object.create(null);
    var allBlockers = Object.create(null);
    (data.decisions || []).forEach(function (d) {
      (d.blocks || []).forEach(function (fid) {
        if (!allBlockers[fid]) allBlockers[fid] = [];
        allBlockers[fid].push(d.id);
        if (String(d.status || '').toLowerCase() === 'open') {
          if (!openBlockers[fid]) openBlockers[fid] = [];
          openBlockers[fid].push(d.id);
        }
      });
    });

    var out = [];
    (data.branches || []).forEach(function (b, bi) {
      (b.features || []).forEach(function (f, fi) {
        out.push({
          feature: f,
          branch: b,
          branchIndex: bi,
          featureIndex: fi,
          phases: phaseByFeat[f.id] ? phaseByFeat[f.id].slice() : [],
          blockedByOpen: openBlockers[f.id] ? openBlockers[f.id].slice() : [],
          blockedByAll: allBlockers[f.id] ? allBlockers[f.id].slice() : []
        });
      });
    });
    return out;
  }

  function getAllTags(data) {
    var seen = Object.create(null);
    var tags = [];
    (data.branches || []).forEach(function (b) {
      (b.features || []).forEach(function (f) {
        if (Array.isArray(f.tags)) {
          f.tags.forEach(function (t) {
            var k = String(t).trim();
            if (k && !seen[k]) {
              seen[k] = true;
              tags.push(k);
            }
          });
        }
      });
    });
    return tags.sort();
  }

  function getAllStates(data) {
    var seen = Object.create(null);
    var out = [];
    DEFAULT_STATES.forEach(function (s) {
      seen[s] = true;
      out.push(s);
    });
    (data.branches || []).forEach(function (b) {
      (b.features || []).forEach(function (f) {
        if (f.state && !seen[f.state]) {
          seen[f.state] = true;
          out.push(f.state);
        }
      });
    });
    return out;
  }

  function getAllDecisionStatuses(data) {
    var seen = Object.create(null);
    var out = [];
    DEFAULT_DECISION_STATUSES.forEach(function (s) {
      seen[s] = true;
      out.push(s);
    });
    (data.decisions || []).forEach(function (d) {
      if (d.status && !seen[d.status]) {
        seen[d.status] = true;
        out.push(d.status);
      }
    });
    return out;
  }

  function getAllPriorities(data) {
    var seen = Object.create(null);
    var out = [];
    (data.branches || []).forEach(function (b) {
      (b.features || []).forEach(function (f) {
        if (f.priority && !seen[f.priority]) {
          seen[f.priority] = true;
          out.push(f.priority);
        }
      });
    });
    return out.sort();
  }

  /**
   * Find unique elementary-like directed cycles using DFS.
   * Returns array of cycle paths like [['A','B','A'], ...].
   */
  function findCycles(edges) {
    var adj = Object.create(null);
    var nodesSet = Object.create(null);
    var nodes = [];

    (edges || []).forEach(function (e) {
      if (!isPair(e)) return;
      var a = e[0];
      var b = e[1];
      if (!nodesSet[a]) { nodesSet[a] = true; nodes.push(a); }
      if (!nodesSet[b]) { nodesSet[b] = true; nodes.push(b); }
      if (!adj[a]) adj[a] = [];
      if (adj[a].indexOf(b) === -1) adj[a].push(b);
    });

    nodes.sort();
    Object.keys(adj).forEach(function (k) { adj[k].sort(); });

    var state = Object.create(null); // 0 unvisited, 1 visiting, 2 done
    var stack = [];
    var indexInStack = Object.create(null);
    var seenCycles = Object.create(null);
    var cycles = [];

    function canonicalKey(cycleNodes) {
      // cycleNodes excludes closing repeat node
      var best = null;
      for (var i = 0; i < cycleNodes.length; i++) {
        var rot = cycleNodes.slice(i).concat(cycleNodes.slice(0, i)).join('\u0000');
        if (best === null || rot < best) best = rot;
      }
      return best;
    }

    function dfs(u) {
      state[u] = 1;
      indexInStack[u] = stack.length;
      stack.push(u);

      var nexts = adj[u] || [];
      for (var i = 0; i < nexts.length; i++) {
        var v = nexts[i];
        if (state[v] === 1) {
          var startIdx = indexInStack[v];
          var loop = stack.slice(startIdx);
          var key = canonicalKey(loop);
          if (!seenCycles[key]) {
            seenCycles[key] = true;
            cycles.push(loop.concat([v]));
          }
        } else if (!state[v]) {
          dfs(v);
        }
      }

      stack.pop();
      delete indexInStack[u];
      state[u] = 2;
    }

    for (var i = 0; i < nodes.length; i++) {
      if (!state[nodes[i]]) dfs(nodes[i]);
    }

    return cycles;
  }

  function getCycleEdgeSet(cycles) {
    var set = Object.create(null);
    (cycles || []).forEach(function (path) {
      for (var i = 0; i < path.length - 1; i++) {
        set[path[i] + '\u2192' + path[i + 1]] = true;
      }
    });
    return set;
  }

  function validate(data) {
    var errors = [];
    var warnings = [];

    var branchMap = Object.create(null);
    var featureMap = Object.create(null);
    var phaseMap = Object.create(null);
    var decisionMap = Object.create(null);

    function err(code, section, message, id, refs) {
      errors.push({ code: code, severity: 'error', section: section, message: message, id: id || null, refs: refs || [] });
    }
    function warn(code, section, message, id, refs) {
      warnings.push({ code: code, severity: 'warning', section: section, message: message, id: id || null, refs: refs || [] });
    }

    (data.branches || []).forEach(function (b) {
      if (branchMap[b.id]) {
        err('DUPLICATE_BRANCH_ID', 'branches', 'Duplicate branch ID "' + b.id + '".', b.id);
      } else {
        branchMap[b.id] = b;
      }
      (b.features || []).forEach(function (f) {
        if (featureMap[f.id]) {
          err('DUPLICATE_FEATURE_ID', 'features', 'Duplicate feature ID "' + f.id + '" (also in branch ' + featureMap[f.id].branch.id + ').', f.id, [featureMap[f.id].branch.id, b.id]);
        } else {
          featureMap[f.id] = { feature: f, branch: b };
        }
      });
    });

    var featurePhaseCount = Object.create(null);
    (data.phases || []).forEach(function (p) {
      if (phaseMap[p.id]) {
        err('DUPLICATE_PHASE_ID', 'phases', 'Duplicate phase ID "' + p.id + '".', p.id);
      } else {
        phaseMap[p.id] = p;
      }
      var seenInPhase = Object.create(null);
      (p.features || []).forEach(function (fid) {
        if (!featureMap[fid]) {
          err('PHASE_MISSING_FEATURE', 'phases', 'Phase "' + p.id + '" references missing feature ID "' + fid + '".', p.id, [fid]);
        }
        if (seenInPhase[fid]) {
          warn('PHASE_DUPLICATE_FEATURE', 'phases', 'Phase "' + p.id + '" lists feature "' + fid + '" more than once.', p.id, [fid]);
        } else {
          seenInPhase[fid] = true;
        }
        featurePhaseCount[fid] = (featurePhaseCount[fid] || 0) + 1;
      });
    });

    Object.keys(featureMap).forEach(function (fid) {
      if (!featurePhaseCount[fid]) {
        warn('UNASSIGNED_FEATURE', 'phases', 'Feature "' + fid + '" is not assigned to any phase.', fid);
      } else if (featurePhaseCount[fid] > 1) {
        warn('MULTI_PHASE_FEATURE', 'phases', 'Feature "' + fid + '" appears in ' + featurePhaseCount[fid] + ' phases.', fid);
      }
    });

    (data.decisions || []).forEach(function (d) {
      if (decisionMap[d.id]) {
        err('DUPLICATE_DECISION_ID', 'decisions', 'Duplicate decision ID "' + d.id + '".', d.id);
      } else {
        decisionMap[d.id] = d;
      }
      var seenBlock = Object.create(null);
      (d.blocks || []).forEach(function (fid) {
        if (!featureMap[fid]) {
          err('DECISION_MISSING_FEATURE', 'decisions', 'Decision "' + d.id + '" blocks missing feature ID "' + fid + '".', d.id, [fid]);
        }
        if (seenBlock[fid]) {
          warn('DECISION_DUPLICATE_BLOCK', 'decisions', 'Decision "' + d.id + '" lists "' + fid + '" more than once in blocks.', d.id, [fid]);
        } else {
          seenBlock[fid] = true;
        }
      });
    });

    var depEdges = data.depends || [];
    var seenDep = Object.create(null);
    depEdges.forEach(function (e, idx) {
      if (!isPair(e)) {
        err('DEPENDS_INVALID_PAIR', 'depends', 'Dependency entry #' + idx + ' is not a [from, to] pair.', String(idx));
        return;
      }
      var a = e[0];
      var b = e[1];
      if (!featureMap[a]) {
        err('DEPENDS_MISSING_FROM', 'depends', 'Dependency "' + a + ' -> ' + b + '" references missing feature "' + a + '".', a, [a, b]);
      }
      if (!featureMap[b]) {
        err('DEPENDS_MISSING_TO', 'depends', 'Dependency "' + a + ' -> ' + b + '" references missing feature "' + b + '".', b, [a, b]);
      }
      if (a === b) {
        err('DEPENDS_SELF_LOOP', 'depends', 'Dependency "' + a + ' -> ' + b + '" is a self-loop.', a, [a, b]);
      }
      var key = a + '\u2192' + b;
      if (seenDep[key]) {
        warn('DEPENDS_DUPLICATE', 'depends', 'Duplicate dependency edge "' + a + ' -> ' + b + '".', a, [a, b]);
      } else {
        seenDep[key] = true;
      }
    });

    var depCycles = findCycles(depEdges);
    depCycles.forEach(function (path) {
      err('DEPENDS_CYCLE', 'depends', 'Dependency cycle detected: ' + path.join(' \u2192 '), path[0], path);
    });

    var flowEdges = data.flow || [];
    var seenFlow = Object.create(null);
    flowEdges.forEach(function (e, idx) {
      if (!isPair(e)) {
        err('FLOW_INVALID_PAIR', 'flow', 'Flow entry #' + idx + ' is not a [from, to] pair.', String(idx));
        return;
      }
      var a = e[0];
      var b = e[1];
      [a, b].forEach(function (id, side) {
        var label = side === 0 ? 'source' : 'target';
        if (!branchMap[id]) {
          if (featureMap[id]) {
            warn(
              'FLOW_FEATURE_ID',
              'flow',
              'Flow edge "' + a + ' -> ' + b + '" uses feature ID "' + id + '" as ' + label + '. tools/roadmap_graph.py expects branch IDs in "flow".',
              id,
              [a, b]
            );
          } else {
            err('FLOW_MISSING_ID', 'flow', 'Flow edge "' + a + ' -> ' + b + '" references unknown ' + label + ' ID "' + id + '".', id, [a, b]);
          }
        }
      });
      if (a === b) {
        warn('FLOW_SELF_LOOP', 'flow', 'Flow edge "' + a + ' -> ' + b + '" is a self-loop.', a, [a, b]);
      }
      var fkey = a + '\u2192' + b;
      if (seenFlow[fkey]) {
        warn('FLOW_DUPLICATE', 'flow', 'Duplicate flow edge "' + a + ' -> ' + b + '".', a, [a, b]);
      } else {
        seenFlow[fkey] = true;
      }
    });

    var flowCycles = findCycles(flowEdges);
    flowCycles.forEach(function (path) {
      warn('FLOW_CYCLE', 'flow', 'Branch flow loop (advisory): ' + path.join(' \u2192 '), path[0], path);
    });

    ['code', 'docs'].forEach(function (kind) {
      var map = data[kind] || {};
      Object.keys(map).forEach(function (fid) {
        if (!featureMap[fid]) {
          err(kind.toUpperCase() + '_MISSING_FEATURE', kind, '"' + kind + '" entry references missing feature ID "' + fid + '".', fid);
        }
        var arr = map[fid];
        if (!Array.isArray(arr)) {
          err(kind.toUpperCase() + '_INVALID_ARRAY', kind, '"' + kind + '[\'' + fid + '\']" must be an array of paths.', fid);
          return;
        }
        var seenPath = Object.create(null);
        arr.forEach(function (p) {
          if (typeof p !== 'string' || !p.trim()) {
            warn(kind.toUpperCase() + '_EMPTY_PATH', kind, '"' + kind + '[\'' + fid + '\']" contains an empty path.', fid);
            return;
          }
          if (seenPath[p]) {
            warn(kind.toUpperCase() + '_DUPLICATE_PATH', kind, '"' + kind + '[\'' + fid + '\']" repeats path "' + p + '".', fid, [p]);
          } else {
            seenPath[p] = true;
          }
        });
      });
    });

    return {
      ok: errors.length === 0,
      errors: errors,
      warnings: warnings,
      cycles: depCycles,
      flowCycles: flowCycles,
      summary: {
        errorCount: errors.length,
        warningCount: warnings.length,
        cycleCount: depCycles.length,
        flowCycleCount: flowCycles.length
      }
    };
  }

  function getStats(data) {
    var fMap = getFeatureMap(data);
    var done = 0;
    var inProgress = 0;
    var notStarted = 0;
    var otherProgress = 0;
    var totalFeatures = 0;

    (data.branches || []).forEach(function (b) {
      (b.features || []).forEach(function (f) {
        totalFeatures++;
        if (f.progress === 'done') done++;
        else if (f.progress === 'in_progress') inProgress++;
        else if (f.progress === 'not_started') notStarted++;
        else otherProgress++;
      });
    });

    var openDecisions = 0;
    var decidedDecisions = 0;
    var deferredDecisions = 0;
    (data.decisions || []).forEach(function (d) {
      var st = String(d.status || '').toLowerCase();
      if (st === 'open') openDecisions++;
      else if (st === 'decided') decidedDecisions++;
      else if (st === 'deferred') deferredDecisions++;
    });

    var phaseStats = (data.phases || []).map(function (p) {
      var pdone = 0;
      var pwip = 0;
      var ptot = (p.features || []).length;
      (p.features || []).forEach(function (fid) {
        var entry = fMap[fid];
        if (!entry) return;
        if (entry.feature.progress === 'done') pdone++;
        else if (entry.feature.progress === 'in_progress') pwip++;
      });
      return {
        id: p.id,
        name: p.name,
        total: ptot,
        done: pdone,
        in_progress: pwip,
        not_started: Math.max(0, ptot - pdone - pwip),
        started: pdone + pwip,
        pctDone: ptot ? Math.round((pdone / ptot) * 100) : 0,
        pctStarted: ptot ? Math.round(((pdone + pwip) / ptot) * 100) : 0
      };
    });

    var codeLinks = 0;
    Object.keys(data.code || {}).forEach(function (k) {
      if (Array.isArray(data.code[k])) codeLinks += data.code[k].length;
    });
    var docsLinks = 0;
    Object.keys(data.docs || {}).forEach(function (k) {
      if (Array.isArray(data.docs[k])) docsLinks += data.docs[k].length;
    });

    var v = validate(data);

    return {
      totalBranches: (data.branches || []).length,
      totalFeatures: totalFeatures,
      done: done,
      in_progress: inProgress,
      not_started: notStarted,
      otherProgress: otherProgress,
      openDecisions: openDecisions,
      decidedDecisions: decidedDecisions,
      deferredDecisions: deferredDecisions,
      totalDecisions: (data.decisions || []).length,
      totalDepends: (data.depends || []).length,
      totalFlow: (data.flow || []).length,
      codeLinks: codeLinks,
      docsLinks: docsLinks,
      errorCount: v.summary.errorCount,
      warningCount: v.summary.warningCount,
      cycleCount: v.summary.cycleCount,
      flowCycleCount: v.summary.flowCycleCount,
      phaseStats: phaseStats,
      pctDone: totalFeatures ? Math.round((done / totalFeatures) * 100) : 0,
      pctStarted: totalFeatures ? Math.round(((done + inProgress) / totalFeatures) * 100) : 0
    };
  }

  function filterFeatures(data, filters) {
    var flt = filters || {};
    var q = String(flt.query || '').trim().toLowerCase();
    var all = getAllFeatures(data);
    var codeMap = data.code || {};
    var docsMap = data.docs || {};

    return all.filter(function (row) {
      var f = row.feature;
      if (flt.branchId && flt.branchId !== 'all' && row.branch.id !== flt.branchId) return false;
      if (flt.phaseId && flt.phaseId !== 'all') {
        if (flt.phaseId === '__unassigned__') {
          if (row.phases.length > 0) return false;
        } else if (row.phases.indexOf(flt.phaseId) === -1) {
          return false;
        }
      }
      if (flt.state && flt.state !== 'all' && f.state !== flt.state) return false;
      if (flt.progress && flt.progress !== 'all' && f.progress !== flt.progress) return false;
      if (flt.blockedOnly && row.blockedByOpen.length === 0) return false;
      if (flt.priority && flt.priority !== 'all' && f.priority !== flt.priority) return false;
      if (flt.tag && flt.tag !== 'all') {
        if (!Array.isArray(f.tags) || f.tags.indexOf(flt.tag) === -1) return false;
      }
      if (q) {
        var hay = [
          f.id,
          f.title,
          f.state,
          f.progress,
          f.detail,
          f.options,
          f.test,
          f.owner,
          f.priority,
          f.notes,
          row.branch.id,
          row.branch.name,
          Array.isArray(f.tags) ? f.tags.join(' ') : '',
          (codeMap[f.id] || []).join(' '),
          (docsMap[f.id] || []).join(' ')
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function arrayMove(arr, fromIdx, toIdx) {
    if (fromIdx < 0 || fromIdx >= arr.length) return;
    var clamped = Math.max(0, Math.min(arr.length - 1, toIdx));
    if (clamped === fromIdx) return;
    var item = arr.splice(fromIdx, 1)[0];
    arr.splice(clamped, 0, item);
  }

  function renameObjectKeyPreserveOrder(obj, oldKey, newKey) {
    if (!isPlainObject(obj) || !(oldKey in obj) || oldKey === newKey) return false;
    var keys = Object.keys(obj);
    var next = {};
    var replaced = false;
    keys.forEach(function (k) {
      if (k === oldKey) {
        if (newKey in obj && Array.isArray(obj[newKey]) && Array.isArray(obj[oldKey])) {
          // Merge arrays without dropping entries
          var merged = obj[newKey].slice();
          obj[oldKey].forEach(function (p) {
            if (merged.indexOf(p) === -1) merged.push(p);
          });
          next[newKey] = merged;
        } else {
          next[newKey] = obj[k];
        }
        replaced = true;
      } else if (k === newKey && (oldKey in obj) && Array.isArray(obj[newKey]) && Array.isArray(obj[oldKey])) {
        // Handled when oldKey arrives
        return;
      } else {
        next[k] = obj[k];
      }
    });
    // Replace keys in place
    Object.keys(obj).forEach(function (k) { delete obj[k]; });
    Object.keys(next).forEach(function (k) { obj[k] = next[k]; });
    return replaced;
  }

  function countFeatureReferences(data, featureId) {
    var counts = { phases: 0, decisions: 0, depends: 0, flow: 0, code: 0, docs: 0, total: 0 };
    (data.phases || []).forEach(function (p) {
      (p.features || []).forEach(function (id) { if (id === featureId) counts.phases++; });
    });
    (data.decisions || []).forEach(function (d) {
      (d.blocks || []).forEach(function (id) { if (id === featureId) counts.decisions++; });
    });
    (data.depends || []).forEach(function (e) {
      if (e[0] === featureId) counts.depends++;
      if (e[1] === featureId) counts.depends++;
    });
    (data.flow || []).forEach(function (e) {
      if (e[0] === featureId) counts.flow++;
      if (e[1] === featureId) counts.flow++;
    });
    if (data.code && Array.isArray(data.code[featureId])) counts.code = data.code[featureId].length;
    if (data.docs && Array.isArray(data.docs[featureId])) counts.docs = data.docs[featureId].length;
    counts.total = counts.phases + counts.decisions + counts.depends + counts.flow + counts.code + counts.docs;
    return counts;
  }

  // ===== CRUD: README =====
  function updateReadme(data, text) {
    var next = deepClone(data);
    next._readme = String(text == null ? '' : text);
    return next;
  }

  // ===== CRUD: BRANCHES =====
  function addBranch(data, branchObj) {
    var id = normalizeId(branchObj.id);
    if (!id) throw new Error('Branch ID is required.');
    var next = deepClone(data);
    if (findBranchIndex(next, id) !== -1) throw new Error('Branch ID "' + id + '" already exists.');
    var rec = { id: id, name: String(branchObj.name || 'New branch').trim(), features: [] };
    Object.keys(branchObj).forEach(function (k) {
      if (k !== 'id' && k !== 'name' && k !== 'features') rec[k] = deepClone(branchObj[k]);
    });
    next.branches.push(rec);
    return next;
  }

  function updateBranch(data, oldId, patch, opts) {
    var next = deepClone(data);
    var idx = findBranchIndex(next, oldId);
    if (idx === -1) throw new Error('Branch "' + oldId + '" not found.');
    var b = next.branches[idx];
    var newId = patch.id !== undefined ? normalizeId(patch.id) : oldId;
    if (!newId) throw new Error('Branch ID cannot be empty.');
    if (newId !== oldId && findBranchIndex(next, newId) !== -1) {
      throw new Error('Branch ID "' + newId + '" already exists.');
    }
    if (patch.name !== undefined) b.name = String(patch.name);
    Object.keys(patch).forEach(function (k) {
      if (k === 'id' || k === 'name' || k === 'features') return;
      if (patch[k] === undefined) delete b[k];
      else b[k] = deepClone(patch[k]);
    });
    b.id = newId;
    if (newId !== oldId && (!opts || opts.cascade !== false)) {
      (next.flow || []).forEach(function (e) {
        if (e[0] === oldId) e[0] = newId;
        if (e[1] === oldId) e[1] = newId;
      });
      (next.ideas || []).forEach(function (it) {
        if (it && it.branch === oldId) it.branch = newId;
      });
    }
    return next;
  }

  function moveBranch(data, branchId, targetIdxOrDelta, isAbsolute) {
    var next = deepClone(data);
    var idx = findBranchIndex(next, branchId);
    if (idx === -1) return next;
    var toIdx = isAbsolute ? targetIdxOrDelta : idx + targetIdxOrDelta;
    arrayMove(next.branches, idx, toIdx);
    return next;
  }

  function deleteBranch(data, branchId, opts) {
    var next = deepClone(data);
    var idx = findBranchIndex(next, branchId);
    if (idx === -1) throw new Error('Branch "' + branchId + '" not found.');
    var branch = next.branches[idx];
    var options = opts || {};
    if (branch.features.length > 0 && !options.deleteFeatures && !options.moveFeaturesTo) {
      throw new Error('Branch "' + branchId + '" still contains ' + branch.features.length + ' feature(s).');
    }
    if (options.moveFeaturesTo) {
      var target = getBranch(next, options.moveFeaturesTo);
      if (!target || target.id === branchId) throw new Error('Invalid target branch.');
      branch.features.forEach(function (f) { target.features.push(f); });
    } else if (options.deleteFeatures) {
      var removedIds = Object.create(null);
      branch.features.forEach(function (f) { removedIds[f.id] = true; });
      if (options.cleanRefs !== false) {
        (next.phases || []).forEach(function (p) {
          p.features = (p.features || []).filter(function (fid) { return !removedIds[fid]; });
        });
        (next.decisions || []).forEach(function (d) {
          d.blocks = (d.blocks || []).filter(function (fid) { return !removedIds[fid]; });
        });
        next.depends = (next.depends || []).filter(function (e) { return !removedIds[e[0]] && !removedIds[e[1]]; });
        next.flow = (next.flow || []).filter(function (e) { return !removedIds[e[0]] && !removedIds[e[1]]; });
        Object.keys(removedIds).forEach(function (fid) {
          if (next.code) delete next.code[fid];
          if (next.docs) delete next.docs[fid];
        });
      }
    }
    next.branches.splice(idx, 1);
    if (options.cleanRefs !== false) {
      (next.ideas || []).forEach(function (it) {
        if (it && it.branch === branchId) delete it.branch;
      });
      next.flow = (next.flow || []).filter(function (e) { return e[0] !== branchId && e[1] !== branchId; });
    }
    return next;
  }

  // ===== CRUD: FEATURES =====
  function addFeature(data, branchId, featureObj, opts) {
    var next = deepClone(data);
    var branch = getBranch(next, branchId);
    if (!branch) throw new Error('Branch "' + branchId + '" not found.');
    var id = normalizeId(featureObj.id);
    if (!id) throw new Error('Feature ID is required.');
    if (findFeature(next, id)) throw new Error('Feature ID "' + id + '" already exists.');

    var feat = {
      id: id,
      title: String(featureObj.title || 'New feature').trim(),
      state: String(featureObj.state || 'Proposed'),
      detail: String(featureObj.detail || ''),
      options: String(featureObj.options || ''),
      test: String(featureObj.test || ''),
      progress: String(featureObj.progress || 'not_started')
    };
    Object.keys(featureObj).forEach(function (k) {
      if (STANDARD_FEATURE_KEYS[k]) return;
      if (featureObj[k] !== undefined) feat[k] = deepClone(featureObj[k]);
    });

    branch.features.push(feat);

    if (opts && opts.phaseId) {
      var pi = findPhaseIndex(next, opts.phaseId);
      if (pi !== -1 && next.phases[pi].features.indexOf(id) === -1) {
        next.phases[pi].features.push(id);
      }
    }
    return next;
  }

  function applyFeatureRenameCascade(next, oldId, newId) {
    var touched = { phases: 0, decisions: 0, depends: 0, flow: 0, code: 0, docs: 0 };
    (next.phases || []).forEach(function (p) {
      p.features = (p.features || []).map(function (fid) {
        if (fid === oldId) { touched.phases++; return newId; }
        return fid;
      });
    });
    (next.decisions || []).forEach(function (d) {
      d.blocks = (d.blocks || []).map(function (fid) {
        if (fid === oldId) { touched.decisions++; return newId; }
        return fid;
      });
    });
    (next.depends || []).forEach(function (e) {
      if (e[0] === oldId) { e[0] = newId; touched.depends++; }
      if (e[1] === oldId) { e[1] = newId; touched.depends++; }
    });
    (next.flow || []).forEach(function (e) {
      if (e[0] === oldId) { e[0] = newId; touched.flow++; }
      if (e[1] === oldId) { e[1] = newId; touched.flow++; }
    });
    if (isPlainObject(next.code) && renameObjectKeyPreserveOrder(next.code, oldId, newId)) {
      touched.code = 1;
    }
    if (isPlainObject(next.docs) && renameObjectKeyPreserveOrder(next.docs, oldId, newId)) {
      touched.docs = 1;
    }
    return touched;
  }

  function renameFeatureId(data, oldId, newIdRaw, opts) {
    var newId = normalizeId(newIdRaw);
    if (!newId) throw new Error('New feature ID cannot be empty.');
    var next = deepClone(data);
    var found = findFeature(next, oldId);
    if (!found) throw new Error('Feature "' + oldId + '" not found.');
    if (newId === oldId) return { data: next, cascaded: { phases: 0, decisions: 0, depends: 0, flow: 0, code: 0, docs: 0 } };
    if (findFeature(next, newId)) throw new Error('Feature ID "' + newId + '" already exists.');
    found.feature.id = newId;
    var doCascade = !opts || opts.cascade !== false;
    var cascaded = doCascade ? applyFeatureRenameCascade(next, oldId, newId) : { phases: 0, decisions: 0, depends: 0, flow: 0, code: 0, docs: 0 };
    return { data: next, cascaded: cascaded };
  }

  function updateFeature(data, featureId, patch, opts) {
    var next = deepClone(data);
    var found = findFeature(next, featureId);
    if (!found) throw new Error('Feature "' + featureId + '" not found.');
    var f = found.feature;
    var options = opts || {};

    var newId = patch.id !== undefined ? normalizeId(patch.id) : featureId;
    if (!newId) throw new Error('Feature ID cannot be empty.');
    if (newId !== featureId && findFeature(next, newId)) {
      throw new Error('Feature ID "' + newId + '" already exists.');
    }

    Object.keys(patch).forEach(function (k) {
      if (k === 'id') return;
      if (patch[k] === undefined) delete f[k];
      else f[k] = deepClone(patch[k]);
    });

    if (options.removeKeys && Array.isArray(options.removeKeys)) {
      options.removeKeys.forEach(function (k) {
        if (!STANDARD_FEATURE_KEYS[k]) delete f[k];
      });
    }

    if (newId !== featureId) {
      f.id = newId;
      if (options.cascade !== false) {
        applyFeatureRenameCascade(next, featureId, newId);
      }
    }

    if (options.targetBranchId && options.targetBranchId !== found.branch.id) {
      var targetBranch = getBranch(next, options.targetBranchId);
      if (!targetBranch) throw new Error('Target branch "' + options.targetBranchId + '" not found.');
      found.branch.features.splice(found.featureIndex, 1);
      targetBranch.features.push(f);
    }

    return next;
  }

  function moveFeatureToBranch(data, featureId, targetBranchId, targetIndex) {
    var next = deepClone(data);
    var found = findFeature(next, featureId);
    if (!found) throw new Error('Feature "' + featureId + '" not found.');
    var target = getBranch(next, targetBranchId);
    if (!target) throw new Error('Branch "' + targetBranchId + '" not found.');
    found.branch.features.splice(found.featureIndex, 1);
    if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= target.features.length) {
      target.features.splice(targetIndex, 0, found.feature);
    } else {
      target.features.push(found.feature);
    }
    return next;
  }

  function reorderFeatureInBranch(data, branchId, featureId, targetIdxOrDelta, isAbsolute) {
    var next = deepClone(data);
    var branch = getBranch(next, branchId);
    if (!branch) return next;
    var idx = -1;
    for (var i = 0; i < branch.features.length; i++) {
      if (branch.features[i].id === featureId) { idx = i; break; }
    }
    if (idx === -1) return next;
    var toIdx = isAbsolute ? targetIdxOrDelta : idx + targetIdxOrDelta;
    arrayMove(branch.features, idx, toIdx);
    return next;
  }

  function deleteFeature(data, featureId, opts) {
    var next = deepClone(data);
    var found = findFeature(next, featureId);
    if (!found) throw new Error('Feature "' + featureId + '" not found.');
    found.branch.features.splice(found.featureIndex, 1);
    if (!opts || opts.cleanRefs !== false) {
      (next.phases || []).forEach(function (p) {
        p.features = (p.features || []).filter(function (fid) { return fid !== featureId; });
      });
      (next.decisions || []).forEach(function (d) {
        d.blocks = (d.blocks || []).filter(function (fid) { return fid !== featureId; });
      });
      next.depends = (next.depends || []).filter(function (e) { return e[0] !== featureId && e[1] !== featureId; });
      next.flow = (next.flow || []).filter(function (e) { return e[0] !== featureId && e[1] !== featureId; });
      if (next.code) delete next.code[featureId];
      if (next.docs) delete next.docs[featureId];
    }
    return next;
  }

  // ===== CRUD: PHASES =====
  function addPhase(data, phaseObj) {
    var id = normalizeId(phaseObj.id);
    if (!id) throw new Error('Phase ID is required.');
    var next = deepClone(data);
    if (findPhaseIndex(next, id) !== -1) throw new Error('Phase ID "' + id + '" already exists.');
    var rec = {
      id: id,
      name: String(phaseObj.name || 'New phase').trim(),
      features: Array.isArray(phaseObj.features) ? phaseObj.features.slice() : []
    };
    Object.keys(phaseObj).forEach(function (k) {
      if (k !== 'id' && k !== 'name' && k !== 'features') rec[k] = deepClone(phaseObj[k]);
    });
    next.phases.push(rec);
    return next;
  }

  function updatePhase(data, oldId, patch) {
    var next = deepClone(data);
    var idx = findPhaseIndex(next, oldId);
    if (idx === -1) throw new Error('Phase "' + oldId + '" not found.');
    var p = next.phases[idx];
    var newId = patch.id !== undefined ? normalizeId(patch.id) : oldId;
    if (!newId) throw new Error('Phase ID cannot be empty.');
    if (newId !== oldId && findPhaseIndex(next, newId) !== -1) {
      throw new Error('Phase ID "' + newId + '" already exists.');
    }
    p.id = newId;
    if (patch.name !== undefined) p.name = String(patch.name);
    if (Array.isArray(patch.features)) p.features = patch.features.slice();
    Object.keys(patch).forEach(function (k) {
      if (k === 'id' || k === 'name' || k === 'features') return;
      if (patch[k] === undefined) delete p[k];
      else p[k] = deepClone(patch[k]);
    });
    return next;
  }

  function movePhase(data, phaseId, targetIdxOrDelta, isAbsolute) {
    var next = deepClone(data);
    var idx = findPhaseIndex(next, phaseId);
    if (idx === -1) return next;
    var toIdx = isAbsolute ? targetIdxOrDelta : idx + targetIdxOrDelta;
    arrayMove(next.phases, idx, toIdx);
    return next;
  }

  function deletePhase(data, phaseId) {
    var next = deepClone(data);
    var idx = findPhaseIndex(next, phaseId);
    if (idx === -1) throw new Error('Phase "' + phaseId + '" not found.');
    next.phases.splice(idx, 1);
    return next;
  }

  function addFeatureToPhase(data, phaseId, featureId, targetIndex) {
    var next = deepClone(data);
    var idx = findPhaseIndex(next, phaseId);
    if (idx === -1) throw new Error('Phase "' + phaseId + '" not found.');
    var list = next.phases[idx].features;
    if (list.indexOf(featureId) !== -1) return next;
    if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= list.length) {
      list.splice(targetIndex, 0, featureId);
    } else {
      list.push(featureId);
    }
    return next;
  }

  function removeFeatureFromPhase(data, phaseId, featureId) {
    var next = deepClone(data);
    var idx = findPhaseIndex(next, phaseId);
    if (idx === -1) throw new Error('Phase "' + phaseId + '" not found.');
    next.phases[idx].features = next.phases[idx].features.filter(function (fid) { return fid !== featureId; });
    return next;
  }

  function moveFeatureToPhase(data, featureId, fromPhaseId, toPhaseId, targetIndex) {
    var next = deepClone(data);
    var toIdx = findPhaseIndex(next, toPhaseId);
    if (toIdx === -1) throw new Error('Target phase "' + toPhaseId + '" not found.');

    if (fromPhaseId) {
      var fromIdx = findPhaseIndex(next, fromPhaseId);
      if (fromIdx !== -1) {
        var fromList = next.phases[fromIdx].features;
        var pos = fromList.indexOf(featureId);
        if (pos !== -1) fromList.splice(pos, 1);
      }
    }

    var toList = next.phases[toIdx].features;
    var existing = toList.indexOf(featureId);
    if (existing !== -1) toList.splice(existing, 1);

    if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= toList.length) {
      toList.splice(targetIndex, 0, featureId);
    } else {
      toList.push(featureId);
    }
    return next;
  }

  function reorderFeatureInPhase(data, phaseId, featureId, targetIdxOrDelta, isAbsolute) {
    var next = deepClone(data);
    var pi = findPhaseIndex(next, phaseId);
    if (pi === -1) return next;
    var list = next.phases[pi].features;
    var idx = list.indexOf(featureId);
    if (idx === -1) return next;
    var toIdx = isAbsolute ? targetIdxOrDelta : idx + targetIdxOrDelta;
    arrayMove(list, idx, toIdx);
    return next;
  }

  // ===== CRUD: DECISIONS =====
  function addDecision(data, decObj) {
    var id = normalizeId(decObj.id);
    if (!id) throw new Error('Decision ID is required.');
    var next = deepClone(data);
    if (findDecisionIndex(next, id) !== -1) throw new Error('Decision ID "' + id + '" already exists.');
    var rec = {
      id: id,
      name: String(decObj.name || 'New decision').trim(),
      status: String(decObj.status || 'open').trim() || 'open',
      blocks: Array.isArray(decObj.blocks) ? decObj.blocks.slice() : []
    };
    Object.keys(decObj).forEach(function (k) {
      if (k !== 'id' && k !== 'name' && k !== 'status' && k !== 'blocks') rec[k] = deepClone(decObj[k]);
    });
    next.decisions.push(rec);
    return next;
  }

  function updateDecision(data, oldId, patch) {
    var next = deepClone(data);
    var idx = findDecisionIndex(next, oldId);
    if (idx === -1) throw new Error('Decision "' + oldId + '" not found.');
    var d = next.decisions[idx];
    var newId = patch.id !== undefined ? normalizeId(patch.id) : oldId;
    if (!newId) throw new Error('Decision ID cannot be empty.');
    if (newId !== oldId && findDecisionIndex(next, newId) !== -1) {
      throw new Error('Decision ID "' + newId + '" already exists.');
    }
    d.id = newId;
    if (patch.name !== undefined) d.name = String(patch.name);
    if (patch.status !== undefined) d.status = String(patch.status);
    if (Array.isArray(patch.blocks)) d.blocks = patch.blocks.slice();
    Object.keys(patch).forEach(function (k) {
      if (k === 'id' || k === 'name' || k === 'status' || k === 'blocks') return;
      if (patch[k] === undefined) delete d[k];
      else d[k] = deepClone(patch[k]);
    });
    return next;
  }

  function toggleDecisionBlock(data, decisionId, featureId) {
    var next = deepClone(data);
    var idx = findDecisionIndex(next, decisionId);
    if (idx === -1) throw new Error('Decision "' + decisionId + '" not found.');
    var blocks = next.decisions[idx].blocks;
    var pos = blocks.indexOf(featureId);
    if (pos === -1) blocks.push(featureId);
    else blocks.splice(pos, 1);
    return next;
  }

  function deleteDecision(data, decisionId) {
    var next = deepClone(data);
    var idx = findDecisionIndex(next, decisionId);
    if (idx === -1) throw new Error('Decision "' + decisionId + '" not found.');
    next.decisions.splice(idx, 1);
    return next;
  }

  function moveDecision(data, decisionId, targetIdxOrDelta, isAbsolute) {
    var next = deepClone(data);
    var idx = findDecisionIndex(next, decisionId);
    if (idx === -1) return next;
    var toIdx = isAbsolute ? targetIdxOrDelta : idx + targetIdxOrDelta;
    arrayMove(next.decisions, idx, toIdx);
    return next;
  }

  // ===== CRUD: EDGES (depends / flow) =====
  function addEdge(data, kind, fromIdRaw, toIdRaw) {
    var fromId = normalizeId(fromIdRaw);
    var toId = normalizeId(toIdRaw);
    if (!fromId || !toId) throw new Error('Both source and target IDs are required.');
    var next = deepClone(data);
    if (!Array.isArray(next[kind])) next[kind] = [];
    var exists = next[kind].some(function (e) { return e[0] === fromId && e[1] === toId; });
    if (exists) throw new Error('Edge "' + fromId + ' \u2192 ' + toId + '" already exists in ' + kind + '.');
    next[kind].push([fromId, toId]);
    return next;
  }

  function removeEdge(data, kind, fromId, toId, index) {
    var next = deepClone(data);
    if (!Array.isArray(next[kind])) return next;
    if (typeof index === 'number' && index >= 0 && index < next[kind].length) {
      next[kind].splice(index, 1);
      return next;
    }
    var pos = -1;
    for (var i = 0; i < next[kind].length; i++) {
      if (next[kind][i][0] === fromId && next[kind][i][1] === toId) { pos = i; break; }
    }
    if (pos !== -1) next[kind].splice(pos, 1);
    return next;
  }

  function updateEdge(data, kind, index, fromIdRaw, toIdRaw) {
    var fromId = normalizeId(fromIdRaw);
    var toId = normalizeId(toIdRaw);
    if (!fromId || !toId) throw new Error('Both source and target IDs are required.');
    var next = deepClone(data);
    if (!Array.isArray(next[kind]) || index < 0 || index >= next[kind].length) {
      throw new Error('Edge not found.');
    }
    next[kind][index] = [fromId, toId];
    return next;
  }

  function addDepend(data, fromId, toId) { return addEdge(data, 'depends', fromId, toId); }
  function removeDepend(data, fromId, toId, index) { return removeEdge(data, 'depends', fromId, toId, index); }
  function updateDepend(data, index, fromId, toId) { return updateEdge(data, 'depends', index, fromId, toId); }
  function addFlow(data, fromId, toId) { return addEdge(data, 'flow', fromId, toId); }
  function removeFlow(data, fromId, toId, index) { return removeEdge(data, 'flow', fromId, toId, index); }
  function updateFlow(data, index, fromId, toId) { return updateEdge(data, 'flow', index, fromId, toId); }

  // ===== CRUD: CODE & DOCS LINKS =====
  function addLink(data, kind, featureIdRaw, pathRaw) {
    if (kind !== 'code' && kind !== 'docs') throw new Error('Link kind must be "code" or "docs".');
    var fid = normalizeId(featureIdRaw);
    var p = String(pathRaw == null ? '' : pathRaw).trim();
    if (!fid) throw new Error('Feature ID is required.');
    if (!p) throw new Error('File path is required.');
    var next = deepClone(data);
    if (!isPlainObject(next[kind])) next[kind] = {};
    if (!Array.isArray(next[kind][fid])) next[kind][fid] = [];
    if (next[kind][fid].indexOf(p) === -1) next[kind][fid].push(p);
    return next;
  }

  function updateLink(data, kind, featureId, index, pathRaw) {
    if (kind !== 'code' && kind !== 'docs') throw new Error('Link kind must be "code" or "docs".');
    var p = String(pathRaw == null ? '' : pathRaw).trim();
    if (!p) throw new Error('File path cannot be empty.');
    var next = deepClone(data);
    if (!next[kind] || !Array.isArray(next[kind][featureId]) || index < 0 || index >= next[kind][featureId].length) {
      throw new Error('Link entry not found.');
    }
    next[kind][featureId][index] = p;
    return next;
  }

  function removeLink(data, kind, featureId, index) {
    if (kind !== 'code' && kind !== 'docs') throw new Error('Link kind must be "code" or "docs".');
    var next = deepClone(data);
    if (!next[kind] || !Array.isArray(next[kind][featureId])) return next;
    next[kind][featureId].splice(index, 1);
    if (next[kind][featureId].length === 0) delete next[kind][featureId];
    return next;
  }

  function moveLink(data, kind, featureId, index, delta) {
    if (kind !== 'code' && kind !== 'docs') throw new Error('Link kind must be "code" or "docs".');
    var next = deepClone(data);
    if (!next[kind] || !Array.isArray(next[kind][featureId])) return next;
    arrayMove(next[kind][featureId], index, index + delta);
    return next;
  }

  function removeFeatureLinks(data, kind, featureId) {
    if (kind !== 'code' && kind !== 'docs') throw new Error('Link kind must be "code" or "docs".');
    var next = deepClone(data);
    if (next[kind]) delete next[kind][featureId];
    return next;
  }

  // ===== UNDO / REDO HISTORY =====
  function createHistory(initialData, maxSteps) {
    var limit = typeof maxSteps === 'number' && maxSteps > 1 ? maxSteps : 80;
    var stack = [{ state: deepClone(initialData), label: 'Initial state', ts: Date.now() }];
    var cursor = 0;

    return {
      current: function () { return deepClone(stack[cursor].state); },
      label: function () { return stack[cursor].label; },
      canUndo: function () { return cursor > 0; },
      canRedo: function () { return cursor < stack.length - 1; },
      push: function (newState, label) {
        if (cursor < stack.length - 1) stack = stack.slice(0, cursor + 1);
        stack.push({ state: deepClone(newState), label: label || 'Edit', ts: Date.now() });
        if (stack.length > limit) {
          stack.shift();
        } else {
          cursor++;
        }
        return this.current();
      },
      undo: function () {
        if (cursor <= 0) return null;
        cursor--;
        return this.current();
      },
      redo: function () {
        if (cursor >= stack.length - 1) return null;
        cursor++;
        return this.current();
      },
      reset: function (state, label) {
        stack = [{ state: deepClone(state), label: label || 'Reset', ts: Date.now() }];
        cursor = 0;
        return this.current();
      },
      info: function () {
        return {
          cursor: cursor,
          length: stack.length,
          canUndo: cursor > 0,
          canRedo: cursor < stack.length - 1,
          undoLabel: cursor > 0 ? stack[cursor].label : null,
          redoLabel: cursor < stack.length - 1 ? stack[cursor + 1].label : null
        };
      }
    };
  }

  // ===== DIFF ENGINE =====
  function diffProjects(base, draft) {
    var result = {
      readmeChanged: base._readme !== draft._readme,
      readmeBefore: base._readme,
      readmeAfter: draft._readme,
      branches: { added: [], removed: [], changed: [], reordered: false },
      features: { added: [], removed: [], changed: [] },
      phases: { added: [], removed: [], changed: [], reordered: false },
      decisions: { added: [], removed: [], changed: [] },
      depends: { added: [], removed: [] },
      flow: { added: [], removed: [] },
      code: { added: [], removed: [] },
      docs: { added: [], removed: [] },
      otherKeys: { added: [], removed: [], changed: [] },
      totalChanges: 0,
      hasChanges: false
    };

    // Branches & Features
    var baseBranches = base.branches || [];
    var draftBranches = draft.branches || [];
    var baseBMap = Object.create(null);
    var draftBMap = Object.create(null);
    var baseFMap = Object.create(null);
    var draftFMap = Object.create(null);

    baseBranches.forEach(function (b) {
      baseBMap[b.id] = b;
      (b.features || []).forEach(function (f, fi) {
        baseFMap[f.id] = { feature: f, branchId: b.id, index: fi };
      });
    });
    draftBranches.forEach(function (b) {
      draftBMap[b.id] = b;
      (b.features || []).forEach(function (f, fi) {
        draftFMap[f.id] = { feature: f, branchId: b.id, index: fi };
      });
    });

    var baseBOrder = baseBranches.map(function (b) { return b.id; }).filter(function (id) { return !!draftBMap[id]; });
    var draftBOrder = draftBranches.map(function (b) { return b.id; }).filter(function (id) { return !!baseBMap[id]; });
    if (stableStringify(baseBOrder) !== stableStringify(draftBOrder)) {
      result.branches.reordered = true;
    }

    draftBranches.forEach(function (b) {
      if (!baseBMap[b.id]) {
        result.branches.added.push({ id: b.id, name: b.name });
      } else {
        var oldB = baseBMap[b.id];
        var fields = [];
        var bKeys = Object.create(null);
        Object.keys(oldB).concat(Object.keys(b)).forEach(function (k) { if (k !== 'features') bKeys[k] = true; });
        Object.keys(bKeys).forEach(function (k) {
          if (stableStringify(oldB[k]) !== stableStringify(b[k])) {
            fields.push({ field: k, before: oldB[k], after: b[k] });
          }
        });
        if (fields.length) result.branches.changed.push({ id: b.id, name: b.name, fields: fields });
      }
    });
    baseBranches.forEach(function (b) {
      if (!draftBMap[b.id]) result.branches.removed.push({ id: b.id, name: b.name });
    });

    Object.keys(draftFMap).forEach(function (fid) {
      if (!baseFMap[fid]) {
        result.features.added.push({ id: fid, branchId: draftFMap[fid].branchId, title: draftFMap[fid].feature.title });
      } else {
        var oldEntry = baseFMap[fid];
        var newEntry = draftFMap[fid];
        var changes = [];
        if (oldEntry.branchId !== newEntry.branchId) {
          changes.push({ field: 'branch', before: oldEntry.branchId, after: newEntry.branchId });
        }
        var fKeys = Object.create(null);
        Object.keys(oldEntry.feature).concat(Object.keys(newEntry.feature)).forEach(function (k) { fKeys[k] = true; });
        Object.keys(fKeys).forEach(function (k) {
          if (stableStringify(oldEntry.feature[k]) !== stableStringify(newEntry.feature[k])) {
            changes.push({ field: k, before: oldEntry.feature[k], after: newEntry.feature[k] });
          }
        });
        if (changes.length) {
          result.features.changed.push({
            id: fid,
            title: newEntry.feature.title,
            branchId: newEntry.branchId,
            changes: changes
          });
        }
      }
    });
    Object.keys(baseFMap).forEach(function (fid) {
      if (!draftFMap[fid]) {
        result.features.removed.push({ id: fid, branchId: baseFMap[fid].branchId, title: baseFMap[fid].feature.title });
      }
    });

    // Phases
    var baseP = base.phases || [];
    var draftP = draft.phases || [];
    var basePMap = Object.create(null);
    var draftPMap = Object.create(null);
    baseP.forEach(function (p) { basePMap[p.id] = p; });
    draftP.forEach(function (p) { draftPMap[p.id] = p; });

    var basePOrder = baseP.map(function (p) { return p.id; }).filter(function (id) { return !!draftPMap[id]; });
    var draftPOrder = draftP.map(function (p) { return p.id; }).filter(function (id) { return !!basePMap[id]; });
    if (stableStringify(basePOrder) !== stableStringify(draftPOrder)) result.phases.reordered = true;

    draftP.forEach(function (p) {
      if (!basePMap[p.id]) {
        result.phases.added.push({ id: p.id, name: p.name, features: p.features.slice() });
      } else {
        var oldP = basePMap[p.id];
        var pChanges = [];
        if (oldP.name !== p.name) pChanges.push({ field: 'name', before: oldP.name, after: p.name });
        if (stableStringify(oldP.features) !== stableStringify(p.features)) {
          pChanges.push({ field: 'features', before: oldP.features.slice(), after: p.features.slice() });
        }
        var extraP = Object.create(null);
        Object.keys(oldP).concat(Object.keys(p)).forEach(function (k) {
          if (k !== 'id' && k !== 'name' && k !== 'features') extraP[k] = true;
        });
        Object.keys(extraP).forEach(function (k) {
          if (stableStringify(oldP[k]) !== stableStringify(p[k])) {
            pChanges.push({ field: k, before: oldP[k], after: p[k] });
          }
        });
        if (pChanges.length) result.phases.changed.push({ id: p.id, name: p.name, changes: pChanges });
      }
    });
    baseP.forEach(function (p) {
      if (!draftPMap[p.id]) result.phases.removed.push({ id: p.id, name: p.name });
    });

    // Decisions
    var baseD = base.decisions || [];
    var draftD = draft.decisions || [];
    var baseDMap = Object.create(null);
    var draftDMap = Object.create(null);
    baseD.forEach(function (d) { baseDMap[d.id] = d; });
    draftD.forEach(function (d) { draftDMap[d.id] = d; });

    draftD.forEach(function (d) {
      if (!baseDMap[d.id]) {
        result.decisions.added.push({ id: d.id, name: d.name, status: d.status });
      } else {
        var oldD = baseDMap[d.id];
        var dChanges = [];
        var dKeys = Object.create(null);
        Object.keys(oldD).concat(Object.keys(d)).forEach(function (k) { dKeys[k] = true; });
        Object.keys(dKeys).forEach(function (k) {
          if (stableStringify(oldD[k]) !== stableStringify(d[k])) {
            dChanges.push({ field: k, before: oldD[k], after: d[k] });
          }
        });
        if (dChanges.length) result.decisions.changed.push({ id: d.id, name: d.name, changes: dChanges });
      }
    });
    baseD.forEach(function (d) {
      if (!draftDMap[d.id]) result.decisions.removed.push({ id: d.id, name: d.name });
    });

    // Edge lists
    ['depends', 'flow'].forEach(function (kind) {
      var bEdges = base[kind] || [];
      var dEdges = draft[kind] || [];
      var bSet = Object.create(null);
      var dSet = Object.create(null);
      bEdges.forEach(function (e) { bSet[e[0] + '\u2192' + e[1]] = e; });
      dEdges.forEach(function (e) { dSet[e[0] + '\u2192' + e[1]] = e; });
      Object.keys(dSet).forEach(function (k) {
        if (!bSet[k]) result[kind].added.push(dSet[k].slice());
      });
      Object.keys(bSet).forEach(function (k) {
        if (!dSet[k]) result[kind].removed.push(bSet[k].slice());
      });
    });

    // Code & Docs maps
    ['code', 'docs'].forEach(function (kind) {
      var bMap = base[kind] || {};
      var dMap = draft[kind] || {};
      var keys = Object.create(null);
      Object.keys(bMap).concat(Object.keys(dMap)).forEach(function (k) { keys[k] = true; });
      Object.keys(keys).sort().forEach(function (fid) {
        var bArr = Array.isArray(bMap[fid]) ? bMap[fid] : [];
        var dArr = Array.isArray(dMap[fid]) ? dMap[fid] : [];
        dArr.forEach(function (p) {
          if (bArr.indexOf(p) === -1) result[kind].added.push({ featureId: fid, path: p });
        });
        bArr.forEach(function (p) {
          if (dArr.indexOf(p) === -1) result[kind].removed.push({ featureId: fid, path: p });
        });
      });
    });

    // Unknown top-level keys
    var topKeys = Object.create(null);
    Object.keys(base).concat(Object.keys(draft)).forEach(function (k) {
      if (!KNOWN_TOP_KEYS[k]) topKeys[k] = true;
    });
    Object.keys(topKeys).forEach(function (k) {
      if (!(k in base)) result.otherKeys.added.push(k);
      else if (!(k in draft)) result.otherKeys.removed.push(k);
      else if (stableStringify(base[k]) !== stableStringify(draft[k])) result.otherKeys.changed.push(k);
    });

    var total = 0;
    if (result.readmeChanged) total++;
    total += result.branches.added.length + result.branches.removed.length + result.branches.changed.length + (result.branches.reordered ? 1 : 0);
    total += result.features.added.length + result.features.removed.length + result.features.changed.length;
    total += result.phases.added.length + result.phases.removed.length + result.phases.changed.length + (result.phases.reordered ? 1 : 0);
    total += result.decisions.added.length + result.decisions.removed.length + result.decisions.changed.length;
    total += result.depends.added.length + result.depends.removed.length;
    total += result.flow.added.length + result.flow.removed.length;
    total += result.code.added.length + result.code.removed.length;
    total += result.docs.added.length + result.docs.removed.length;
    total += result.otherKeys.added.length + result.otherKeys.removed.length + result.otherKeys.changed.length;

    result.totalChanges = total;
    result.hasChanges = total > 0;
    return result;
  }

  // ===== MARKDOWN EXPORT =====
  function exportMarkdown(data, opts) {
    var includeFull = !opts || opts.includeFull !== false;
    var lines = [];
    var fMap = getFeatureMap(data);

    lines.push('# CINDER progress');
    lines.push('');
    lines.push('Exported from CINDER Roadmap Editor. State is the Design Studio state, not approval.');
    lines.push('');
    lines.push('| Branch | Done | In progress | Not started |');
    lines.push('|---|---|---|---|');
    (data.branches || []).forEach(function (b) {
      var done = 0;
      var wip = 0;
      var todo = 0;
      (b.features || []).forEach(function (f) {
        if (f.progress === 'done') done++;
        else if (f.progress === 'in_progress') wip++;
        else if (f.progress === 'not_started') todo++;
      });
      lines.push('| ' + b.id + ' ' + b.name + ' | ' + done + ' | ' + wip + ' | ' + todo + ' |');
    });

    lines.push('');
    lines.push('## Open decisions');
    lines.push('');
    var open = (data.decisions || []).filter(function (d) { return String(d.status || '').toLowerCase() === 'open'; });
    if (open.length === 0) {
      lines.push('_None._');
    } else {
      open.forEach(function (d) {
        lines.push('- **' + d.id + '** ' + d.name + ' \u2192 blocks ' + (d.blocks || []).join(', '));
      });
    }

    if (includeFull) {
      var otherDecs = (data.decisions || []).filter(function (d) { return String(d.status || '').toLowerCase() !== 'open'; });
      if (otherDecs.length) {
        lines.push('');
        lines.push('## Other decisions');
        lines.push('');
        otherDecs.forEach(function (d) {
          lines.push('- **' + d.id + '** [' + d.status + '] ' + d.name + ((d.blocks && d.blocks.length) ? ' \u2192 ' + d.blocks.join(', ') : ''));
        });
      }

      lines.push('');
      lines.push('## Phases');
      lines.push('');
      (data.phases || []).forEach(function (p) {
        var total = (p.features || []).length;
        var done = 0;
        var wip = 0;
        (p.features || []).forEach(function (fid) {
          var row = fMap[fid];
          if (!row) return;
          if (row.feature.progress === 'done') done++;
          else if (row.feature.progress === 'in_progress') wip++;
        });
        lines.push('### ' + p.id + ' · ' + p.name + ' (' + done + ' done / ' + wip + ' wip / ' + total + ' total)');
        lines.push('');
        (p.features || []).forEach(function (fid) {
          var row = fMap[fid];
          var mark = row ? (row.feature.progress === 'done' ? '[x]' : row.feature.progress === 'in_progress' ? '[-]' : '[ ]') : '[?]';
          var title = row ? row.feature.title : '(missing feature)';
          var state = row ? row.feature.state : 'unknown';
          lines.push('- ' + mark + ' `' + fid + '` **' + title + '** · _' + state + '_');
        });
        lines.push('');
      });

      lines.push('## Features by branch');
      lines.push('');
      (data.branches || []).forEach(function (b) {
        lines.push('### ' + b.id + ' · ' + b.name);
        lines.push('');
        if (!(b.features || []).length) {
          lines.push('_No features yet._');
          lines.push('');
          return;
        }
        b.features.forEach(function (f) {
          var extras = [];
          if (f.owner) extras.push('owner: ' + f.owner);
          if (f.priority) extras.push('priority: ' + f.priority);
          if (Array.isArray(f.tags) && f.tags.length) extras.push('tags: ' + f.tags.join(', '));
          lines.push('- **`' + f.id + '` ' + f.title + '** — `' + f.progress + '` · ' + f.state + (extras.length ? ' (' + extras.join(' | ') + ')' : ''));
          if (f.detail) lines.push('  - ' + f.detail);
          if (f.notes) lines.push('  - _Notes:_ ' + f.notes);
        });
        lines.push('');
      });

      var val = validate(data);
      if (val.errors.length || val.warnings.length) {
        lines.push('## Validation notes');
        lines.push('');
        val.errors.forEach(function (e) { lines.push('- **ERROR** `' + e.code + '`: ' + e.message); });
        val.warnings.forEach(function (w) { lines.push('- **WARN** `' + w.code + '`: ' + w.message); });
        lines.push('');
      }
    }

    return lines.join('\n').trimEnd() + '\n';
  }

  // ===== BRAINSTORM: IDEAS (optional top-level "ideas" array) =====
  // Ideas are loose brainstorm notes: { id, title, note?, branch? }. They are
  // ignored by tools/roadmap_graph.py and can be promoted into real features.
  function nextFeatureId(data, branchId) {
    var branch = getBranch(data, branchId);
    var prefix = String(branchId) + '-';
    var max = 0;
    (branch ? branch.features : []).forEach(function (f) {
      if (f.id.indexOf(prefix) !== 0) return;
      var rest = f.id.slice(prefix.length);
      if (/^\d+$/.test(rest)) max = Math.max(max, parseInt(rest, 10));
    });
    var id;
    do {
      max++;
      id = prefix + (max < 10 ? '0' + max : String(max));
    } while (findFeature(data, id));
    return id;
  }

  function nextIdeaId(data) {
    var max = 0;
    (data.ideas || []).forEach(function (it) {
      var m = /^I-(\d+)$/.exec(it && it.id);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'I-' + (max + 1);
  }

  function findIdeaIndex(data, ideaId) {
    var list = data.ideas || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === ideaId) return i;
    return -1;
  }

  function addIdea(data, ideaObj) {
    var next = deepClone(data);
    if (!Array.isArray(next.ideas)) next.ideas = [];
    var title = String((ideaObj && ideaObj.title) || '').trim();
    if (!title) throw new Error('Idea text is required.');
    var idea = { id: (ideaObj && ideaObj.id) || nextIdeaId(next), title: title };
    if (ideaObj && ideaObj.note) idea.note = String(ideaObj.note);
    if (ideaObj && ideaObj.branch) {
      if (!getBranch(next, ideaObj.branch)) throw new Error('Branch "' + ideaObj.branch + '" not found.');
      idea.branch = String(ideaObj.branch);
    }
    if (findIdeaIndex(next, idea.id) !== -1) throw new Error('Idea ID "' + idea.id + '" already exists.');
    next.ideas.push(idea);
    return next;
  }

  function updateIdea(data, ideaId, patch) {
    var next = deepClone(data);
    var i = findIdeaIndex(next, ideaId);
    if (i === -1) throw new Error('Idea "' + ideaId + '" not found.');
    var idea = next.ideas[i];
    Object.keys(patch || {}).forEach(function (k) {
      var v = patch[k];
      if (k === 'id') return;
      if (k === 'branch' && v && !getBranch(next, v)) throw new Error('Branch "' + v + '" not found.');
      if (v === '' || v == null) delete idea[k];
      else idea[k] = String(v);
    });
    if (!idea.title) throw new Error('Idea text is required.');
    return next;
  }

  function deleteIdea(data, ideaId) {
    var next = deepClone(data);
    var i = findIdeaIndex(next, ideaId);
    if (i !== -1) next.ideas.splice(i, 1);
    if (Array.isArray(next.ideas) && next.ideas.length === 0) delete next.ideas;
    return next;
  }

  // Turns an idea into a real Proposed feature and removes the idea.
  function promoteIdea(data, ideaId, branchId, opts) {
    var i = findIdeaIndex(data, ideaId);
    if (i === -1) throw new Error('Idea "' + ideaId + '" not found.');
    var idea = data.ideas[i];
    var target = branchId || idea.branch;
    if (!target) throw new Error('Pick a branch to promote this idea into.');
    var fid = (opts && opts.id) || nextFeatureId(data, target);
    var next = addFeature(data, target, { id: fid, title: idea.title, detail: idea.note || '', state: 'Proposed', progress: 'not_started' }, opts);
    next = deleteIdea(next, ideaId);
    return { data: next, featureId: fid };
  }

  return {
    STANDARD_FEATURE_KEYS: STANDARD_FEATURE_KEYS,
    DEFAULT_STATES: DEFAULT_STATES,
    DEFAULT_PROGRESS: DEFAULT_PROGRESS,
    DEFAULT_DECISION_STATUSES: DEFAULT_DECISION_STATUSES,
    deepClone: deepClone,
    serializeProject: serializeProject,
    parseProjectJson: parseProjectJson,
    getBranch: getBranch,
    findFeature: findFeature,
    getFeatureMap: getFeatureMap,
    getBranchMap: getBranchMap,
    getAllFeatures: getAllFeatures,
    getAllTags: getAllTags,
    getAllStates: getAllStates,
    getAllDecisionStatuses: getAllDecisionStatuses,
    getAllPriorities: getAllPriorities,
    findCycles: findCycles,
    getCycleEdgeSet: getCycleEdgeSet,
    validate: validate,
    getStats: getStats,
    filterFeatures: filterFeatures,
    countFeatureReferences: countFeatureReferences,
    updateReadme: updateReadme,
    addBranch: addBranch,
    updateBranch: updateBranch,
    moveBranch: moveBranch,
    deleteBranch: deleteBranch,
    addFeature: addFeature,
    renameFeatureId: renameFeatureId,
    updateFeature: updateFeature,
    moveFeatureToBranch: moveFeatureToBranch,
    reorderFeatureInBranch: reorderFeatureInBranch,
    deleteFeature: deleteFeature,
    addPhase: addPhase,
    updatePhase: updatePhase,
    movePhase: movePhase,
    deletePhase: deletePhase,
    addFeatureToPhase: addFeatureToPhase,
    removeFeatureFromPhase: removeFeatureFromPhase,
    moveFeatureToPhase: moveFeatureToPhase,
    reorderFeatureInPhase: reorderFeatureInPhase,
    addDecision: addDecision,
    updateDecision: updateDecision,
    toggleDecisionBlock: toggleDecisionBlock,
    deleteDecision: deleteDecision,
    moveDecision: moveDecision,
    addDepend: addDepend,
    removeDepend: removeDepend,
    updateDepend: updateDepend,
    addFlow: addFlow,
    removeFlow: removeFlow,
    updateFlow: updateFlow,
    addLink: addLink,
    updateLink: updateLink,
    removeLink: removeLink,
    moveLink: moveLink,
    removeFeatureLinks: removeFeatureLinks,
    createHistory: createHistory,
    diffProjects: diffProjects,
    exportMarkdown: exportMarkdown,
    nextFeatureId: nextFeatureId,
    nextIdeaId: nextIdeaId,
    addIdea: addIdea,
    updateIdea: updateIdea,
    deleteIdea: deleteIdea,
    promoteIdea: promoteIdea
  };
});
