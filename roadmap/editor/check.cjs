'use strict';
/* node roadmap/editor/check.cjs             data, layout and graph geometry tests
   node roadmap/editor/check.cjs --browser   the same, plus the built page in headless Edge or Chrome at four sizes, side by side
   node roadmap/editor/check.cjs --size N [--part tabs|save|disk]   one browser size only (0 to 3), one part only
   Everything that writes to disk runs in a temporary copy of the project, never in this one.
   BROWSER_PATH picks the browser. SHOTS=<folder> saves screenshots. */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');

const M = require('./model.js');

const ROOT = path.resolve(__dirname, '..', '..');
const PROJECT_JSON_PATH = path.join(ROOT, 'roadmap', 'project.json');
const BUILT_HTML_PATH = path.join(__dirname, 'CINDER-Roadmap-Editor.html');

const sizeAt = process.argv.indexOf('--size');
let passed = 0;
function test(name, fn) {
  if (sizeAt > 0) return;
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

let python = null;
function findPython() {
  const names = [process.env.PYTHON, 'python3', 'python', process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Python', 'Python312', 'python.exe')].filter(Boolean);
  python = python || names.find((py) => spawnSync(py, ['-c', 'import sys; sys.exit(sys.version_info < (3, 8))']).status === 0);
  assert.ok(python, 'No working Python 3 found. Set PYTHON to its path');
  return python;
}

const rawJson = fs.readFileSync(PROJECT_JSON_PATH, 'utf8');
const baseline = JSON.parse(rawJson);

// 1. Round-trip fidelity on real roadmap/project.json
test('Real roadmap/project.json parses & validates cleanly with zero errors', () => {
  const res = M.parseProjectJson(rawJson);
  assert.equal(res.ok, true, `Expected ok=true, got errors: ${res.errors.join('; ')}`);
  assert.equal(res.errors.length, 0);
  assert.deepStrictEqual(res.data, baseline);

  // Verify exact top-level key set and order
  assert.deepStrictEqual(Object.keys(res.data), Object.keys(baseline));

  // Verify exact serialization round-trip preserves all keys & structure
  const reserialized = M.serializeProject(res.data, 1);
  assert.deepStrictEqual(JSON.parse(reserialized), baseline);

  // Verify code & docs remain arrays of strings verbatim
  for (const kind of ['code', 'docs']) {
    for (const [fid, arr] of Object.entries(res.data[kind])) {
      assert.equal(Array.isArray(arr), true, `${kind}[${fid}] must be array`);
      for (const p of arr) assert.equal(typeof p, 'string');
    }
  }

  // Real baseline should have zero validation errors and zero depends cycles
  const val = M.validate(res.data);
  assert.equal(val.ok, true, `Baseline validation errors: ${JSON.stringify(val.errors)}`);
  assert.equal(val.cycles.length, 0, `Expected 0 depends cycles, got ${JSON.stringify(val.cycles)}`);
});

test('Unknown custom top-level & nested fields survive round-trip verbatim', () => {
  const extended = M.deepClone(baseline);
  extended.custom_meta = { owner: 'studio', rev: 3 };
  extended.branches[0].accent = '#ff8053';
  extended.branches[0].features[0].owner = 'alex';
  extended.branches[0].features[0].priority = 'P0';
  extended.branches[0].features[0].tags = ['core', 'ux'];
  extended.branches[0].features[0].notes = 'Keep tutorial tight';
  extended.branches[0].features[0].extraObj = { flag: true, n: 42 };
  extended.phases[0].customNote = 'MVP gate';
  extended.decisions[0].customField = 'reviewed';

  const parsed = M.parseProjectJson(M.serializeProject(extended, 2));
  assert.equal(parsed.ok, true);
  assert.deepStrictEqual(parsed.data, extended);

  // Updating another field must not lose unknown custom fields
  const updated = M.updateFeature(parsed.data, '01-01', { progress: 'in_progress' });
  const feat = M.findFeature(updated, '01-01').feature;
  assert.equal(feat.owner, 'alex');
  assert.equal(feat.priority, 'P0');
  assert.deepStrictEqual(feat.tags, ['core', 'ux']);
  assert.deepStrictEqual(feat.extraObj, { flag: true, n: 42 });
  assert.deepStrictEqual(updated.custom_meta, { owner: 'studio', rev: 3 });
});

// 2. Branch CRUD
test('Branch CRUD: add, update, rename with flow cascade, reorder, delete', () => {
  let d = M.addBranch(baseline, { id: '13', name: 'Audio & Foley' });
  assert.equal(d.branches.length, baseline.branches.length + 1);
  assert.equal(M.getBranch(d, '13').name, 'Audio & Foley');

  assert.throws(() => M.addBranch(d, { id: '13', name: 'Dup' }), /already exists/);

  d = M.addFlow(d, '13', '08');
  d = M.updateBranch(d, '13', { id: '13A', name: 'Sound & Foley' }, { cascade: true });
  assert.equal(M.getBranch(d, '13'), null);
  assert.equal(M.getBranch(d, '13A').name, 'Sound & Foley');
  assert.equal(d.flow.some((e) => e[0] === '13A' && e[1] === '08'), true);

  d = M.moveBranch(d, '13A', -1);
  assert.equal(d.branches[d.branches.length - 2].id, '13A');

  d = M.deleteBranch(d, '13A', { cleanRefs: true });
  assert.equal(M.getBranch(d, '13A'), null);
  assert.equal(d.flow.some((e) => e[0] === '13A' || e[1] === '13A'), false);
});

// 3. Feature CRUD
test('Feature CRUD: add, update, custom fields, move branch, reorder, delete', () => {
  let d = M.addFeature(baseline, '12', {
    id: '12-01',
    title: 'Car sprite atlas',
    state: 'Proposed',
    progress: 'not_started',
    detail: 'Pack approved sprites.',
    owner: 'art',
    priority: 'P1',
    tags: ['art', 'mobile']
  }, { phaseId: 'P2' });

  const found = M.findFeature(d, '12-01');
  assert.ok(found);
  assert.equal(found.branch.id, '12');
  assert.equal(found.feature.owner, 'art');
  assert.equal(d.phases.find((p) => p.id === 'P2').features.includes('12-01'), true);

  d = M.addFeature(d, '12', { id: '12-02', title: 'Part icon atlas', progress: 'in_progress' });
  d = M.reorderFeatureInBranch(d, '12', '12-02', -1);
  assert.equal(M.getBranch(d, '12').features[0].id, '12-02');

  d = M.updateFeature(d, '12-01', { title: 'Updated atlas', progress: 'done' }, { removeKeys: ['owner'] });
  assert.equal(M.findFeature(d, '12-01').feature.title, 'Updated atlas');
  assert.equal('owner' in M.findFeature(d, '12-01').feature, false);
  assert.equal(M.findFeature(d, '12-01').feature.priority, 'P1');

  d = M.moveFeatureToBranch(d, '12-01', '11');
  assert.equal(M.findFeature(d, '12-01').branch.id, '11');

  d = M.deleteFeature(d, '12-01', { cleanRefs: true });
  assert.equal(M.findFeature(d, '12-01'), null);
  assert.equal(d.phases.find((p) => p.id === 'P2').features.includes('12-01'), false);
});

// 4. Phase CRUD & moving features
test('Phase CRUD: add, update, reorder, move feature across & within phases, delete', () => {
  let d = M.addPhase(baseline, { id: 'P6', name: 'Phase 6: Post-launch', features: [] });
  assert.equal(d.phases.length, baseline.phases.length + 1);

  d = M.updatePhase(d, 'P6', { name: 'Phase 6: Live Ops' });
  assert.equal(d.phases.find((p) => p.id === 'P6').name, 'Phase 6: Live Ops');

  d = M.movePhase(d, 'P6', -1);
  assert.equal(d.phases[d.phases.length - 2].id, 'P6');

  d = M.moveFeatureToPhase(d, '05-01', 'P0', 'P6', 0);
  assert.equal(d.phases.find((p) => p.id === 'P0').features.includes('05-01'), false);
  assert.equal(d.phases.find((p) => p.id === 'P6').features[0], '05-01');

  d = M.moveFeatureToPhase(d, '05-04', 'P0', 'P6', 1);
  d = M.reorderFeatureInPhase(d, 'P6', '05-04', -1);
  assert.deepStrictEqual(d.phases.find((p) => p.id === 'P6').features, ['05-04', '05-01']);

  d = M.deletePhase(d, 'P6');
  assert.equal(d.phases.find((p) => p.id === 'P6'), undefined);
});

// 5. Decisions CRUD
test('Decision CRUD: add, custom status, toggle blocks, update, delete', () => {
  let d = M.addDecision(baseline, { id: 'D-TEST', name: 'Use PNG or WebP', status: 'needs_owner', blocks: ['04-04'] });
  const dec = d.decisions.find((x) => x.id === 'D-TEST');
  assert.equal(dec.status, 'needs_owner');

  d = M.toggleDecisionBlock(d, 'D-TEST', '11-01');
  assert.deepStrictEqual(d.decisions.find((x) => x.id === 'D-TEST').blocks, ['04-04', '11-01']);
  d = M.toggleDecisionBlock(d, 'D-TEST', '04-04');
  assert.deepStrictEqual(d.decisions.find((x) => x.id === 'D-TEST').blocks, ['11-01']);

  d = M.updateDecision(d, 'D-TEST', { status: 'deferred', name: 'Image format' });
  assert.equal(d.decisions.find((x) => x.id === 'D-TEST').status, 'deferred');

  d = M.deleteDecision(d, 'D-TEST');
  assert.equal(d.decisions.find((x) => x.id === 'D-TEST'), undefined);
});

// 6. Feature ID rename cascading across ALL sections (phases, decisions, depends, flow, code, docs)
test('Feature ID rename cascades across phases, decisions, depends, flow, code & docs', () => {
  let d = M.deepClone(baseline);
  // Put '05-06' in flow too so we verify flow feature-ID cascade works end-to-end
  d = M.addFlow(d, '05-06', '08');
  assert.equal(d.code['05-06'].length > 0, true);
  assert.equal(d.docs['05-06'].length > 0, true);

  const oldCodeOrder = Object.keys(d.code).map((k) => (k === '05-06' ? '05-99' : k));
  const res = M.renameFeatureId(d, '05-06', '05-99', { cascade: true });
  d = res.data;

  assert.equal(M.findFeature(d, '05-06'), null);
  assert.ok(M.findFeature(d, '05-99'));
  assert.ok(res.cascaded.phases > 0);
  assert.ok(res.cascaded.decisions > 0);
  assert.ok(res.cascaded.depends > 0);
  assert.equal(res.cascaded.flow, 1);
  assert.equal(res.cascaded.code, 1);
  assert.equal(res.cascaded.docs, 1);

  assert.equal(d.phases.some((p) => p.features.includes('05-06')), false);
  assert.equal(d.phases.some((p) => p.features.includes('05-99')), true);
  assert.equal(d.decisions.some((x) => x.blocks.includes('05-06')), false);
  assert.equal(d.decisions.some((x) => x.blocks.includes('05-99')), true);
  assert.equal(d.depends.some((e) => e[0] === '05-06' || e[1] === '05-06'), false);
  assert.equal(d.depends.some((e) => e[0] === '05-99' || e[1] === '05-99'), true);
  assert.equal(d.flow.some((e) => e[0] === '05-99' && e[1] === '08'), true);
  assert.equal('05-06' in d.code, false);
  assert.equal('05-99' in d.code, true);
  assert.equal('05-06' in d.docs, false);
  assert.equal('05-99' in d.docs, true);
  assert.deepStrictEqual(Object.keys(d.code), oldCodeOrder);
});

// 7. Code & Docs links CRUD
test('Code & docs CRUD preserves array-of-paths shape and detects orphans', () => {
  let d = M.addLink(baseline, 'code', '01-01', 'engine/new-loop.js');
  assert.deepStrictEqual(d.code['01-01'], ['engine/new-loop.js']);

  d = M.addLink(d, 'code', '01-01', 'engine/core-ui.js');
  d = M.moveLink(d, 'code', '01-01', 1, -1);
  assert.deepStrictEqual(d.code['01-01'], ['engine/core-ui.js', 'engine/new-loop.js']);

  d = M.updateLink(d, 'code', '01-01', 0, 'engine/core-ui-v2.js');
  assert.equal(d.code['01-01'][0], 'engine/core-ui-v2.js');

  d = M.removeLink(d, 'code', '01-01', 0);
  d = M.removeLink(d, 'code', '01-01', 0);
  assert.equal('01-01' in d.code, false);

  d = M.addLink(d, 'docs', '99-99', 'docs/missing.md');
  const val = M.validate(d);
  assert.equal(val.errors.some((e) => e.code === 'DOCS_MISSING_FEATURE' && e.id === '99-99'), true);
});

// 8. Cycle detection (positive & negative), orphan IDs, and flow feature-ID advisory
test('Cycle detection catches 2-node and 3-node cycles and ignores DAGs', () => {
  const dagCycles = M.findCycles([['A', 'B'], ['B', 'C'], ['A', 'C']]);
  assert.equal(dagCycles.length, 0);

  const twoCycle = M.findCycles([['A', 'B'], ['B', 'A']]);
  assert.equal(twoCycle.length, 1);
  assert.equal(twoCycle[0][0], twoCycle[0][twoCycle[0].length - 1]);

  const threeCycle = M.findCycles([['A', 'B'], ['B', 'C'], ['C', 'A'], ['X', 'A']]);
  assert.equal(threeCycle.length, 1);
  assert.equal(threeCycle[0].length, 4);

  // Positive test on real roadmap data: add 05-01 -> 08-01 (already has 08-01 -> 05-01)
  const cyclic = M.addDepend(baseline, '05-01', '08-01');
  const valCyclic = M.validate(cyclic);
  assert.equal(valCyclic.ok, false);
  assert.equal(valCyclic.cycles.length, 1);
  assert.equal(valCyclic.errors.some((e) => e.code === 'DEPENDS_CYCLE'), true);

  // Negative check: removing the edge clears the cycle
  const fixed = M.removeDepend(cyclic, '05-01', '08-01');
  assert.equal(M.validate(fixed).cycles.length, 0);
});

test('Orphan detection and flow feature-ID advisory warning', () => {
  let d = M.deepClone(baseline);
  d.phases[0].features.push('99-01');
  d.decisions[0].blocks.push('99-02');
  d = M.addDepend(d, '99-03', '05-01');
  d = M.addFlow(d, '05-01', '08'); // feature ID inside flow!
  d = M.addFlow(d, 'XX', '08');    // completely unknown ID inside flow!
  d = M.addLink(d, 'code', '99-04', 'engine/ghost.js');

  const val = M.validate(d);
  const errCodes = val.errors.map((e) => e.code);
  const warnCodes = val.warnings.map((w) => w.code);

  assert.equal(errCodes.includes('PHASE_MISSING_FEATURE'), true);
  assert.equal(errCodes.includes('DECISION_MISSING_FEATURE'), true);
  assert.equal(errCodes.includes('DEPENDS_MISSING_FROM'), true);
  assert.equal(errCodes.includes('FLOW_MISSING_ID'), true);
  assert.equal(errCodes.includes('CODE_MISSING_FEATURE'), true);
  assert.equal(warnCodes.includes('FLOW_FEATURE_ID'), true);
});

// 9. Diff generation
test('Diff engine reports zero on identical data and detects every section change', () => {
  const emptyDiff = M.diffProjects(baseline, M.deepClone(baseline));
  assert.equal(emptyDiff.hasChanges, false);
  assert.equal(emptyDiff.totalChanges, 0);

  let d = M.updateReadme(baseline, 'Updated readme');
  d = M.addBranch(d, { id: '13', name: 'Telemetry' });
  d = M.addFeature(d, '13', { id: '13-01', title: 'CSV export', progress: 'not_started' });
  d = M.updateFeature(d, '01-01', { progress: 'in_progress' });
  d = M.addPhase(d, { id: 'P6', name: 'Phase 6', features: ['13-01'] });
  d = M.updateDecision(d, 'D-P6', { status: 'decided' });
  d = M.addDepend(d, '13-01', '07-05');
  d = M.addFlow(d, '13', '07');
  d = M.addLink(d, 'code', '13-01', 'tools/export.js');
  d = M.addLink(d, 'docs', '13-01', 'docs/export.md');
  d.extraTopKey = true;

  const diff = M.diffProjects(baseline, d);
  assert.equal(diff.hasChanges, true);
  assert.equal(diff.readmeChanged, true);
  assert.equal(diff.branches.added.length, 1);
  assert.equal(diff.features.added.length, 1);
  assert.equal(diff.features.changed.length, 1);
  assert.equal(diff.phases.added.length, 1);
  assert.equal(diff.decisions.changed.length, 1);
  assert.equal(diff.depends.added.length, 1);
  assert.equal(diff.flow.added.length, 1);
  assert.equal(diff.code.added.length, 1);
  assert.equal(diff.docs.added.length, 1);
  assert.deepStrictEqual(diff.otherKeys.added, ['extraTopKey']);
});

// 10. Markdown export
test('Markdown export includes branch table, open decisions, phases, and custom tags', () => {
  const d = M.updateFeature(baseline, '05-01', { owner: 'physics', tags: ['dyno', 'r2'] });
  const md = M.exportMarkdown(d, { includeFull: true });
  assert.match(md, /\| Branch \| Done \| In progress \| Not started \|/);
  assert.match(md, /## Open decisions/);
  assert.match(md, /\*\*D-P6\*\*/);
  assert.match(md, /## Phases/);
  assert.match(md, /owner: physics/);
  assert.match(md, /tags: dyno, r2/);
});

// 11. Undo / Redo history snapshots
test('History supports undo, redo, branch truncation, immutability, and reset', () => {
  const h = M.createHistory(baseline, 10);
  assert.equal(h.canUndo(), false);
  assert.equal(h.canRedo(), false);

  const s1 = M.updateFeature(h.current(), '01-01', { progress: 'in_progress' });
  h.push(s1, 'Step 1');
  const s2 = M.updateFeature(h.current(), '01-01', { progress: 'done' });
  h.push(s2, 'Step 2');

  assert.equal(h.canUndo(), true);
  assert.equal(h.canRedo(), false);

  const afterUndo = h.undo();
  assert.equal(M.findFeature(afterUndo, '01-01').feature.progress, 'in_progress');
  assert.equal(h.canRedo(), true);

  const afterRedo = h.redo();
  assert.equal(M.findFeature(afterRedo, '01-01').feature.progress, 'done');

  // Undo and push new state discards redo tail
  h.undo();
  h.push(M.updateFeature(h.current(), '01-03', { progress: 'in_progress' }), 'Branch edit');
  assert.equal(h.canRedo(), false);

  // Reset restores single snapshot
  h.reset(baseline, 'Reset');
  assert.equal(h.canUndo(), false);
  assert.equal(h.info().length, 1);
});

// 12. Filters
test('filterFeatures supports text, branch, phase, state, progress, blockedOnly & tag', () => {
  const d = M.updateFeature(baseline, '05-01', { tags: ['sim-core'] });
  assert.equal(M.filterFeatures(d, { branchId: '05' }).length, 6);
  const expectedDone = d.branches.flatMap((b) => b.features).filter((f) => f.progress === 'done').length;
  assert.equal(M.filterFeatures(d, { progress: 'done' }).length, expectedDone);
  assert.equal(M.filterFeatures(d, { blockedOnly: true }).length > 0, true);
  assert.equal(M.filterFeatures(d, { tag: 'sim-core' }).length, 1);
  assert.equal(M.filterFeatures(d, { query: '5252' }).length, 1);
});

// 13. Built standalone HTML validation
test('Built CINDER-Roadmap-Editor.html is self-contained with valid JS syntax & exact seed', () => {
  assert.equal(fs.existsSync(BUILT_HTML_PATH), true, 'Missing built HTML — run python3 roadmap/editor/build.py');
  const html = fs.readFileSync(BUILT_HTML_PATH, 'utf8');

  // Ensure no external network scripts or stylesheets
  assert.equal(/<script[^>]+src=["']https?:\/\//i.test(html), false, 'Found external script URL');
  assert.equal(/<link[^>]+href=["']https?:\/\//i.test(html), false, 'Found external stylesheet URL');

  // Not a single external URL anywhere, licence comments and SVG namespaces included
  assert.deepStrictEqual(html.match(/https?:\/\/[^\s"')]*/g) || [], [], 'Found absolute URLs');

  // Ensure CLI reminder exists inside the built app
  assert.equal(html.includes('python3 tools/roadmap_graph.py && python3 tools/build_map.py'), true);

  // Extract and syntax-check every inline <script> tag
  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  let seedFound = null;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    const code = match[1];
    // Syntax check via vm.Script
    new vm.Script(code, { filename: `inline-script-${count}.js` });

    const seedMatch = code.match(/window\.__CINDER_ROADMAP_SEED__\s*=\s*(\{[\s\S]*\});/);
    if (seedMatch) {
      seedFound = JSON.parse(seedMatch[1]);
    }
  }
  assert.equal(count, 4, `Expected 4 inline scripts (seed, model, bubble map, app), found ${count}`);
  assert.equal(html.includes('data-tab="map"'), true, 'Bubble map tab missing');
  assert.equal(html.includes('id="view-map"'), true, 'Bubble map view missing');
  assert.ok(seedFound, 'Could not extract embedded seed JSON');
  assert.deepStrictEqual(seedFound, baseline);
});

const B = require('./bubble.js');

test('Brainstorm ideas: add, edit, move, promote to feature, and branch cascades', () => {
  assert.equal(M.nextFeatureId(baseline, '12'), '12-01');
  let d = M.addIdea(baseline, { title: 'Launch-hook camera cut', branch: '12' });
  d = M.addIdea(d, { title: 'Loose idea' });
  assert.deepStrictEqual(d.ideas.map((i) => i.id), ['I-1', 'I-2']);
  assert.equal(baseline.ideas, undefined, 'baseline must not be mutated');
  assert.throws(() => M.addIdea(d, { title: '  ' }), /required/);
  assert.throws(() => M.addIdea(d, { title: 'x', branch: 'nope' }), /not found/);
  d = M.updateIdea(d, 'I-2', { note: 'why', branch: '08' });
  assert.equal(d.ideas[1].branch, '08');
  d = M.updateIdea(d, 'I-2', { branch: '' });
  assert.equal('branch' in d.ideas[1], false);
  const pr = M.promoteIdea(d, 'I-1');
  assert.equal(pr.featureId, '12-01');
  assert.equal(M.findFeature(pr.data, '12-01').feature.state, 'Proposed');
  assert.deepStrictEqual(pr.data.ideas.map((i) => i.id), ['I-2']);
  assert.throws(() => M.promoteIdea(pr.data, 'I-2'), /Pick a branch/);
  assert.equal(M.validate(pr.data).errors.length, 0);
  // Branch rename and delete keep idea links consistent.
  let e = M.addIdea(baseline, { title: 'a', branch: '08' });
  e = M.updateBranch(e, '08', { id: '08b' });
  assert.equal(e.ideas[0].branch, '08b');
  e = M.deleteBranch(e, '08b', { deleteFeatures: true });
  assert.equal('branch' in e.ideas[0], false);
  // Ideas survive serialization round-trip and the last delete removes the key.
  assert.deepStrictEqual(M.parseProjectJson(M.serializeProject(d, 1)).data.ideas, d.ideas);
  assert.equal('ideas' in M.deleteIdea(M.addIdea(baseline, { title: 'z' }), 'I-1'), false);
});

test('Bubble map packs every roadmap item without overlap and inside its parent', () => {
  const withIdeas = M.addIdea(M.addIdea(baseline, { title: 'idea A', branch: '08' }), { title: 'idea B' });
  const t = B.buildTree(M, withIdeas);
  const featureCount = M.getAllFeatures(withIdeas).length;
  let feats = 0, ideas = 0, decs = 0, branches = 0;
  B.walk(t.root, (n) => {
    if (n.kind === 'feature') feats++;
    if (n.kind === 'idea') ideas++;
    if (n.kind === 'decision') decs++;
    if (n.kind === 'branch') branches++;
    const kids = n.children || [];
    for (let i = 0; i < kids.length; i++) {
      const a = kids[i];
      const da = Math.hypot(a.ax - n.ax, a.ay - n.ay);
      assert.ok(da + a.r <= n.r + 1e-6, `${a.id} pokes out of ${n.id}`);
      for (let j = i + 1; j < kids.length; j++) {
        const b = kids[j];
        assert.ok(Math.hypot(a.ax - b.ax, a.ay - b.ay) >= a.r + b.r - 1e-3, `${a.id} overlaps ${b.id}`);
      }
    }
  });
  assert.equal(feats, featureCount);
  assert.equal(branches, withIdeas.branches.length);
  assert.equal(decs, withIdeas.decisions.length);
  assert.equal(ideas, 2);
  // Hit-testing finds the deepest bubble under a point.
  const f = t.nodes['f:08-03'];
  assert.equal(B.hitTest(t.root, f.ax, f.ay).id, 'f:08-03');
  assert.equal(B.hitTest(t.root, f.ax, f.ay, 'f:08-03').id, 'b:08');
  // Packing is deterministic.
  const t2 = B.buildTree(M, withIdeas);
  assert.equal(t2.nodes['f:08-03'].ax, f.ax);
});

test('Bubble label wrapping respects width and line limits', () => {
  assert.deepStrictEqual(B.wrapText('Tires and suspension', 30, 2), ['Tires and suspension']);
  const w = B.wrapText('Calibrate the quarter mile with real slips and weather', 12, 2);
  assert.equal(w.length, 2);
  assert.ok(w[1].endsWith('…'));
});

test('Bubble map keeps every title crown clear at every stage shape', () => {
  const withIdeas = M.addIdea(M.addIdea(baseline, { title: 'idea A', branch: '12' }), { title: 'idea B' });
  for (const aspect of [undefined, 0.75, 1, 1.3, 1.7]) {
    const t = B.buildTree(M, withIdeas, aspect);
    B.walk(t.root, (n) => {
      const kids = n.children || [];
      kids.forEach((a, i) => {
        if (n.kind !== 'root') assert.ok(a.ay - a.r >= n.ay - n.r * (1 - B.CROWN) - 1e-6, `${a.id} covers the title of ${n.id}`);
        assert.ok(Math.hypot(a.ax - n.ax, a.ay - n.ay) + a.r <= n.r + 1e-6, `${a.id} pokes out of ${n.id}`);
        for (const b of kids.slice(i + 1)) assert.ok(Math.hypot(a.ax - b.ax, a.ay - b.ay) >= a.r + b.r - 1e-3, `${a.id} overlaps ${b.id}`);
      });
    });
  }
});

test('Future (post-1.0 release) is a built-in design state with its own colour, filter and export', () => {
  const future = 'Future (post-1.0 release)';
  assert.ok(M.getAllStates(baseline).includes(future));
  const d = M.updateFeature(baseline, '05-02', { state: future });
  assert.equal(M.validate(d).errors.length, 0);
  assert.deepStrictEqual(M.filterFeatures(d, { state: future }).map((r) => r.feature.id), ['05-02']);
  assert.ok(M.exportMarkdown(d, { includeFull: true }).includes(future));
  const rims = B.STATES.map((s) => B.paintFor('feature', 'state', s).stroke);
  assert.equal(rims.filter((c) => c === B.paintFor('feature', 'state', future).stroke).length, 1, 'colour is not its own');
});

test('Bubble text passes WCAG AA on every fill in all three colour modes', () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const paints = [B.paintFor('idea'), ...['open', 'decided', 'deferred', 'custom'].map((s) => B.paintFor('decision', '', s))];
  for (const p of ['done', 'in_progress', 'not_started', 'custom']) paints.push(B.paintFor('feature', 'progress', p));
  for (const s of [...B.STATES, 'Custom state']) paints.push(B.paintFor('feature', 'state', s));
  for (let i = -1; i < B.PHASE_COUNT; i++) paints.push(B.paintFor('feature', 'phase', i));
  for (const p of paints) {
    for (const bg of [p.fill, p.glow]) assert.ok(contrast('#f4f8fb', bg) >= 7, `white on ${bg} is only ${contrast('#f4f8fb', bg).toFixed(2)}`);
    assert.ok(contrast(p.stroke, p.fill) >= 2.6, `rim ${p.stroke} on ${p.fill}`);
  }
  assert.deepStrictEqual([B.paintFor('feature', 'progress', 'done').fill, B.paintFor('feature', 'progress', 'in_progress').fill, B.paintFor('decision', '', 'open').fill], ['#11372e', '#392710', '#3a161b']);
});

test('Zoom path starts and ends exactly on its views and never jumps', () => {
  const views = [{ x: 0, y: 0, r: 17 }, { x: 9, y: -4, r: 3.3 }, { x: -8, y: 6, r: 1 }, { x: 0, y: 0, r: 4 }];
  for (const a of views) for (const b of views) {
    const p = B.zoomPath(a, b), at0 = p.at(0);
    for (const k of ['x', 'y', 'r']) assert.ok(Math.abs(at0[k] - a[k]) < 1e-9);
    assert.deepStrictEqual(p.at(1), b);
    let last = at0;
    for (let i = 1; i <= 200; i++) {
      const v = p.at(i / 200);
      assert.ok(v.r > 0 && Math.abs(Math.log(v.r / last.r)) < 0.1 && Math.hypot(v.x - last.x, v.y - last.y) < 1.2, 'jump in the zoom path');
      last = v;
    }
  }
});

test('Ideas have no length limit and survive save, load and promotion in full', () => {
  const long = 'Prompt line with detail.\n'.repeat(12000).trim();
  assert.ok(long.length > 290000);
  let d = M.addIdea(baseline, { title: long, branch: '12' });
  d = M.parseProjectJson(M.serializeProject(d, 1)).data;
  assert.equal(d.ideas[0].title, long);
  assert.ok(B.ideaLabel(long).length <= 140);
  const short = B.splitIdea(long, 'why');
  const pr = M.promoteIdea(M.updateIdea(d, 'I-1', short), 'I-1');
  const f = M.findFeature(pr.data, pr.featureId).feature;
  assert.equal(f.title, 'Prompt line with detail.');
  assert.equal(f.detail, long + '\n\nwhy');
  assert.deepStrictEqual(B.splitIdea('Short idea', ''), { title: 'Short idea', note: '' });
  const src = fs.readFileSync(path.join(__dirname, 'bubble.js'), 'utf8') + fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  for (const tag of src.match(/<textarea[^>]*>/g)) assert.equal(/maxlength/i.test(tag), false, tag);
  assert.equal(/idea[^<>]*maxlength|maxlength[^<>]*idea/i.test(src), false, 'An idea field still has a limit');
});

// ---------- SVG geometry ----------
const G = require('./app.js');

// Reads boxes and edges back from the drawn SVG and samples every curve.
function readSvg(svg) {
  const [, W, H] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
  const boxes = {};
  for (const m of svg.matchAll(/data-svg-node="([^"]+)"[^>]*transform="translate\(([-\d.]+),([-\d.]+)\)">.*?class="graph-box" width="(\d+)" height="(\d+)"/g)) {
    boxes[m[1]] = { x: +m[2], y: +m[3], w: +m[4], h: +m[5] };
  }
  const edges = [...svg.matchAll(/data-edge="([^"|]+)\|([^"]+)" d="([^"]+)"/g)].map((m) => {
    const all = [], line = [];
    let at = null;
    for (const [, cmd, rest] of m[3].matchAll(/([MLQC])([^MLQC]*)/g)) {
      const n = rest.trim().split(/[\s,]+/).map(Number), pts = [];
      for (let i = 0; i < n.length; i += 2) pts.push({ x: n[i], y: n[i + 1] });
      all.push(...pts);
      if (cmd === 'M') { at = pts[0]; line.push(at); continue; }
      const c = [at, ...pts];
      for (let s = 1; s <= 40; s++) {
        let q = c;
        while (q.length > 1) q = q.slice(1).map((p, i) => ({ x: q[i].x + (p.x - q[i].x) * (s / 40), y: q[i].y + (p.y - q[i].y) * (s / 40) }));
        line.push(q[0]);
      }
      at = pts[pts.length - 1];
    }
    return { from: m[1], to: m[2], all, line, end: at };
  });
  return { W, H, boxes, edges };
}
const inside = (p, b, grow = 0) => p.x > b.x - grow && p.x < b.x + b.w + grow && p.y > b.y - grow && p.y < b.y + b.h + grow;
const distance = (p, b) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));

function checkGraph(svg, expectedEdges, what) {
  const g = readSvg(svg);
  assert.equal(g.edges.length, expectedEdges, `${what}: drawn edges`);
  for (const b of Object.values(g.boxes)) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= g.W && b.y + b.h <= g.H, `${what}: a box leaves the viewBox`);
  for (const e of g.edges) {
    const name = `${what} ${e.from}→${e.to}`;
    for (const p of [...e.all, ...e.line]) assert.ok(p.x >= 0 && p.x <= g.W && p.y >= 0 && p.y <= g.H, `${name} leaves the viewBox at ${p.x},${p.y}`);
    const target = g.boxes[e.to], gap = distance(e.end, target);
    assert.equal(inside(e.end, target), false, `${name} arrowhead is buried`);
    // The marker tip reaches 4px past the line end, so the arrow touches the border without crossing it.
    assert.ok(gap >= 4 && gap <= 8, `${name} arrowhead is ${gap.toFixed(1)}px from its box`);
    const before = e.line[e.line.length - 2];
    assert.ok(distance(before, target) >= gap - 0.2, `${name} arrives from inside its box`);
    for (const [id, b] of Object.entries(g.boxes)) assert.equal(e.line.some((p) => inside(p, b, -1)), false, `${name} crosses box ${id}`);
  }
  return g;
}

test('Flow SVG: every arrow stops outside its target box and clears all others', () => {
  checkGraph(G.buildFlowSvg(baseline, M.validate(baseline), ''), baseline.flow.length, 'flow');
  checkGraph(G.buildFlowSvg(baseline, M.validate(baseline), '08'), baseline.flow.length, 'flow selected');
  // Two-way pairs, neighbours, an unknown ID and a feature ID.
  let d = M.deepClone(baseline);
  d.flow.push(['02', '01'], ['05', '07'], ['XX', '08'], ['05-01', '08'], ['06', '12']);
  const svg = G.buildFlowSvg(d, M.validate(d), '');
  checkGraph(svg, d.flow.length, 'flow extended');
  const pair = readSvg(svg).edges.filter((e) => ['01|02', '02|01'].includes(`${e.from}|${e.to}`)).map((e) => e.line[Math.floor(e.line.length / 2)]);
  assert.ok(Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y) > 12, 'two-way edges overlap');
  // Any branch count from 1 to 24.
  for (let n = 1; n <= 24; n++) {
    const ids = Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, '0'));
    d = Object.assign(M.deepClone(baseline), { branches: ids.map((id) => ({ id, name: 'Branch ' + id, features: [] })), flow: ids.slice(1).map((id, i) => [ids[i], id]) });
    checkGraph(G.buildFlowSvg(d, M.validate(d), ''), n - 1, `flow with ${n} branches`);
  }
});

test('Depends SVG: nothing leaves the viewBox and no line crosses a box, loops included', () => {
  const val = M.validate(baseline);
  checkGraph(G.buildDependsSvg(baseline, val, {}), baseline.depends.length, 'depends');
  for (const b of baseline.branches) {
    const svg = G.buildDependsSvg(baseline, val, { branchFilter: b.id });
    if (svg.startsWith('<svg')) checkGraph(svg, baseline.depends.filter((e) => e.some((id) => id.startsWith(b.id + '-'))).length, `depends ${b.id}`);
  }
  let d = M.deepClone(baseline);
  d.depends.push(['05-01', '08-01'], ['05-04', '01-01'], ['11-03', '11-06'], ['06-01', '06-02'], ['04-03', '09-04'], ['99-01', '05-01']);
  const cyclic = G.buildDependsSvg(d, M.validate(d), {});
  checkGraph(cyclic, d.depends.length, 'depends with loops');
  assert.ok(/stroke-dasharray="5 4"/.test(cyclic), 'loops need a visible back edge');
  // A small two-node loop used to arc above the drawing.
  const two = Object.assign(M.deepClone(baseline), { depends: [['05-01', '05-02'], ['05-02', '05-01'], ['05-03', '05-03']] });
  checkGraph(G.buildDependsSvg(two, M.validate(two), {}), 3, 'tiny loop');
});

test('Depends SVG highlights the whole chain in both directions', () => {
  const svg = G.buildDependsSvg(baseline, M.validate(baseline), { selectedNode: '05-01' });
  const style = (from, to) => svg.match(new RegExp(`data-edge="${from}\\|${to}"[^>]*stroke="(#\\w+)"[^>]*opacity="([\\d.]+)"`)).slice(1);
  assert.deepStrictEqual(style('05-01', '06-02'), ['#ff8053', '0.9']);
  assert.deepStrictEqual(style('06-02', '06-01'), ['#ff8053', '0.9'], 'indirect need');
  assert.deepStrictEqual(style('08-01', '05-01'), ['#60cdfa', '0.9']);
  assert.deepStrictEqual(style('01-01', '08-01'), ['#60cdfa', '0.9'], 'indirect user');
  assert.deepStrictEqual(style('09-03', '09-02'), ['#5d7a92', '0.12'], 'unrelated');
});

test('build.py writes the same bytes as the committed page with PYTHONUTF8=0', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinder-editor-'));
  try {
    const out = path.join(temp, 'built.html');
    assert.equal(spawnSync(findPython(), [path.join(__dirname, 'build.py'), out], { env: { ...process.env, PYTHONUTF8: '0' } }).status, 0, 'build.py failed');
    const built = fs.readFileSync(out);
    assert.equal(built.includes(13), false, 'The build must use \\n newlines');
    // Git may check the page out with CRLF on Windows.
    assert.ok(built.equals(Buffer.from(fs.readFileSync(BUILT_HTML_PATH, 'utf8').replace(/\r\n/g, '\n'))), 'The built page is stale. Run build.py');
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

// ---------- local save server ----------
// A throwaway project: the real roadmap and tools, and the built page.
function makeWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinder-server-'));
  for (const f of ['roadmap/project.json', 'roadmap/editor/CINDER-Roadmap-Editor.html', 'tools/roadmap_graph.py', 'tools/build_map.py', 'tools/map_template.html']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  const file = path.join(dir, 'roadmap', 'project.json');
  return {
    dir, file, bak: path.join(dir, 'roadmap', '.project.autosave.bak.json'),
    json: () => JSON.parse(fs.readFileSync(file, 'utf8')),
    remove: () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  };
}
async function startServer(dir, port = 0) {
  const child = spawn(findPython(), ['-B', path.join(ROOT, 'tools', 'roadmap_server.py'), '--dir', dir, '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONUTF8: '0' } });
  let log = '';
  child.stderr.on('data', (d) => { log += d; });
  const url = await new Promise((ok, no) => {
    let out = '';
    child.stdout.on('data', (d) => { out += d; const m = /Roadmap Editor {2}(\S+)/.exec(out); if (m) ok(m[1]); });
    child.on('exit', () => no(Error('server stopped: ' + log)));
    setTimeout(() => no(Error('server did not start: ' + log)), 15000).unref();
  });
  return {
    url, port: Number(new URL(url).port), log: () => log,
    stop: () => new Promise((ok) => { if (child.exitCode !== null || child.signalCode !== null) return ok(); child.once('exit', ok); child.kill(); })
  };
}
function call(port, method, url, body, headers = {}) {
  return new Promise((ok, no) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { ...(body === undefined ? {} : { 'Content-Length': Buffer.byteLength(body) }), ...headers } }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => {
        const text = Buffer.concat(parts).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* a page */ }
        ok({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', no);
    req.end(body);
  });
}

async function serverChecks() {
  const ws = makeWorkspace(), srv = await startServer(ws.dir);
  const pass = (name) => { passed++; console.log(`PASS  ${name}`); };
  const save = (body, query = '', headers = { 'Content-Type': 'application/json' }) => call(srv.port, 'POST', '/api/roadmap/save' + query, typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body), headers);
  try {
    const before = fs.readFileSync(ws.file);
    let r = await call(srv.port, 'GET', '/api/roadmap/status');
    assert.equal(r.status, 200);
    assert.deepStrictEqual([r.json.ok, r.json.mode, r.json.path, r.json.bytes, r.json.hasBackup], [true, 'local-disk', 'roadmap/project.json', before.length, false]);
    assert.ok(Math.abs(r.json.mtime - fs.statSync(ws.file).mtimeMs) < 2);
    r = await call(srv.port, 'GET', '/api/roadmap/project.json');
    assert.ok(r.text === before.toString('utf8') && r.headers['cache-control'] === 'no-store');

    const next = M.addIdea(baseline, { title: 'Größe → 🔥 "quoted"\nsecond line \u2028 end', branch: '05' });
    r = await save(next);
    assert.equal(r.status, 200, r.text);
    assert.deepStrictEqual([r.json.ok, r.json.bytes, Math.abs(Date.parse(r.json.savedAt) - Date.now()) < 5000], [true, fs.statSync(ws.file).size, true]);
    assert.deepStrictEqual(ws.json(), next);
    assert.ok(fs.readFileSync(ws.bak).equals(before), 'the backup is the previous file, byte for byte');
    assert.deepStrictEqual((await call(srv.port, 'GET', '/api/roadmap/project.json')).json, next);
    assert.equal((await call(srv.port, 'GET', '/api/roadmap/status')).json.hasBackup, true);
    // The untouched part keeps its bytes, so Git diffs show the edit only.
    assert.ok(fs.readFileSync(ws.file, 'utf8').startsWith(before.toString('utf8').trimEnd().slice(0, -1).trimEnd()), 'the file layout changed');
    r = await save(JSON.stringify(baseline), '', { 'Content-Type': 'text/plain;charset=UTF-8' });
    assert.equal(r.status, 200);
    assert.ok(fs.readFileSync(ws.file).equals(before), 'saving the original restores the original bytes');
    pass('Server: status, load, atomic save with backup, and sendBeacon text/plain');

    const files = () => fs.readdirSync(path.join(ws.dir, 'roadmap')).sort().join();
    const list = files(), kept = fs.readFileSync(ws.bak);
    for (const bad of ['', '{', 'null', '[]', '"x"', '{"branches":[]}', '{"branches":[],"phases":[],"decisions":{}}', '{"branches":[],"phases":[],"decisions":[],"x":NaN}', '['.repeat(200000), Buffer.from([0x7b, 0xff, 0x7d])]) {
      r = await save(bad);
      assert.equal(r.status, 400, String(bad).slice(0, 40) + ' answered ' + r.status);
      assert.equal(r.json.ok, false);
    }
    assert.equal((await save(' '.repeat(20 * 1024 * 1024 + 1))).status, 413);
    assert.equal((await save(baseline, '', { 'Content-Type': 'image/png' })).status, 415);
    assert.ok(fs.readFileSync(ws.file).equals(before) && fs.readFileSync(ws.bak).equals(kept) && files() === list, 'a refused save left a trace');
    pass('Server: refuses invalid JSON, missing arrays and oversized bodies without touching the disk');

    assert.equal((await save(next, '', { 'Content-Type': 'text/plain', Origin: 'https://example.com' })).status, 403);
    assert.equal((await save(next, '', { 'Content-Type': 'text/plain', Origin: 'null' })).status, 403);
    assert.equal((await save(next, '', { 'Content-Type': 'text/plain', 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await save(next, '', { Host: 'evil.example:' + srv.port })).status, 403);
    assert.equal((await call(srv.port, 'GET', '/api/roadmap/project.json', undefined, { Host: 'evil.example' })).status, 403);
    fs.writeFileSync(path.join(ws.dir, '.env'), 'SECRET');
    for (const p of ['/.env', '/%2eenv', '/roadmap/.project.autosave.bak.json', '/../' + path.basename(ws.dir) + '/.env', '/..%2f..%2fx', '/roadmap/..%5c.env']) assert.equal((await call(srv.port, 'GET', p)).status, 404, p);
    for (const p of ['/api/roadmap/save/../x', '/api/roadmap/save2', '/roadmap/project.json']) assert.equal((await call(srv.port, 'POST', p, JSON.stringify(next))).status, 404, p);
    assert.ok(fs.readFileSync(ws.file).equals(before));
    r = await call(srv.port, 'GET', '/roadmap/editor/CINDER-Roadmap-Editor.html');
    assert.ok(r.status === 200 && r.headers['content-type'] === 'text/html; charset=utf-8' && r.text === fs.readFileSync(BUILT_HTML_PATH, 'utf8'));
    await assert.rejects(startServer(ws.dir, srv.port), /Cannot use port/);
    await assert.rejects(startServer(path.join(ws.dir, 'tools')), /No roadmap folder/);
    pass('Server: other sites, hidden files, other paths and a second server on the port are refused');

    // Two writers, and saves that arrive late or in the wrong order.
    const base = (await call(srv.port, 'GET', '/api/roadmap/status')).json.version;
    const v = (n) => Object.assign(M.deepClone(baseline), { _readme: 'v' + n });
    assert.equal((await save(v(2), `?session=a&seq=2&base=${base}`)).status, 200);
    r = await save(v(1), `?session=a&seq=1&base=${base}`);
    assert.deepStrictEqual([r.status, r.json.stale, ws.json()._readme], [200, true, 'v2'], 'a late save won');
    assert.equal((await save(v(3), `?session=a&seq=3&base=${base}`)).status, 200, 'a page may follow its own save');
    assert.equal((await save(v(9), `?session=b&seq=1&base=${base}`)).status, 409);
    assert.equal(ws.json()._readme, 'v3');
    // Positions count UTF-16 units, so text after an emoji must still line up.
    const from = JSON.stringify(next), at = from.indexOf('second');
    assert.equal((await save(from, '?session=c&seq=5')).status, 200);
    const splice = (o, q) => save(JSON.stringify(o), '?session=c&splice=1' + q);
    assert.equal((await splice({ start: at, remove: 6, insert: 'SECOND 🔧' }, '&seq=6&of=4')).status, 409);
    assert.equal((await splice({ start: at, remove: 1e9, insert: '' }, '&seq=6&of=5')).status, 400);
    assert.equal((await splice({ start: at, remove: 6, insert: 'SECOND 🔧' }, '&seq=6&of=5')).status, 200);
    assert.equal(ws.json().ideas[0].title, next.ideas[0].title.replace('second', 'SECOND 🔧'));
    fs.writeFileSync(ws.file, JSON.stringify(v(7)));
    assert.equal((await splice({ start: 0, remove: 0, insert: ' ' }, '&seq=7&of=6')).status, 409, 'patched a file someone else changed');
    await Promise.all(Array.from({ length: 40 }, (_, i) => save(v(100 + i)).then((x) => assert.equal(x.status, 200))));
    assert.match(ws.json()._readme, /^v1\d\d$/);
    pass('Server: late, conflicting, patched and simultaneous saves never lose newer work');

    // Without the linked files the map is skipped and the save still succeeds. With them both are rebuilt.
    r = await save(v(20));
    assert.match(r.json.refreshed.map, /^skipped: Missing linked files/);
    assert.equal(r.json.refreshed.progress, 'updated');
    for (const f of r.json.refreshed.map.split(': ')[2].split(', ')) {
      fs.mkdirSync(path.dirname(path.join(ws.dir, f)), { recursive: true });
      fs.writeFileSync(path.join(ws.dir, f), '');
    }
    r = await save(M.updateFeature(baseline, '05-01', { title: 'Größe → 🔥' }));
    assert.deepStrictEqual(r.json.refreshed, { progress: 'updated', map: 'updated' });
    assert.match(fs.readFileSync(path.join(ws.dir, 'roadmap', 'PROGRESS.md'), 'utf8'), /→ blocks/);
    assert.ok(fs.readFileSync(path.join(ws.dir, 'index.html'), 'utf8').includes('Gr\\u00f6\\u00dfe'));
    fs.writeFileSync(path.join(ws.dir, 'tools', 'roadmap_graph.py'), 'raise RuntimeError("broken")');
    fs.rmSync(path.join(ws.dir, 'tools', 'build_map.py'));
    r = await save(v(21));
    assert.deepStrictEqual([r.status, r.json.refreshed.progress, ws.json()._readme], [200, 'skipped: broken', 'v21']);
    assert.match(r.json.refreshed.map, /^skipped/);
    assert.equal(srv.log(), '', 'the server printed errors');
    assert.ok(!fs.readdirSync(path.join(ws.dir, 'roadmap')).some((f) => f.endsWith('.tmp')));
    pass('Server: refreshes PROGRESS.md and index.html, and saves even when those tools fail');
  } finally { await srv.stop(); ws.remove(); }
}

// ---------- real browser ----------
const SIZES = [[1280, 900], [390, 844], [320, 720], [844, 390]];

async function browser([width, height], part) {
  const exe = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
  assert.ok(exe, 'No Edge or Chrome. Set BROWSER_PATH');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinder-editor-'));
  const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-extensions', '--user-data-dir=' + path.join(temp, 'profile'), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const ws = await new Promise((ok, no) => {
      let s = '';
      child.stderr.on('data', (d) => { s += d; const m = /listening on (ws:\S+)/.exec(s); if (m) ok(m[1]); });
      setTimeout(() => no(Error('browser did not start')), 20000).unref();
    });
    const socket = new WebSocket(ws);
    await new Promise((ok) => { socket.onopen = ok; });
    let id = 0;
    const waiting = new Map(), errors = [], requests = [], dialogs = [];
    socket.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) waiting.get(m.id)(m);
      else if (m.method === 'Page.javascriptDialogOpening') { dialogs.push(m.params.type); send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId).catch(() => {}); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if ((m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') || (m.method === 'Log.entryAdded' && m.params.entry.level === 'error')) errors.push(JSON.stringify(m.params));
      else if (m.method === 'Network.requestWillBeSent' && !/^(file|data|blob|about):/.test(m.params.request.url)) requests.push(m.params.request.url);
    };
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
      waiting.set(++id, (m) => (m.error ? no(Error(method + ': ' + m.error.message)) : ok(m.result)));
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
    if (part !== 'save' && part !== 'disk') await page(width, height, send, errors, requests);
    if (part !== 'tabs') await page(width, height, send, errors, requests, dialogs, part);
    await send('Browser.close').catch(() => {});
  } finally {
    if (child.exitCode === null) {
      await new Promise((r) => { child.once('exit', r); setTimeout(r, 3000).unref(); });
      if (child.exitCode === null) child.kill();
    }
    try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* the browser may still hold its profile */ }
  }
}

// Walks every tab, or with `dialogs` runs the autosave and recovery checks.
async function page(width, height, send, errors, requests, dialogs, part) {
  const size = `${width}x${height}`, touch = width < 1000, t0 = Date.now();
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const P = (m, p) => send(m, p, sessionId);
  for (const d of ['Runtime', 'Log', 'Network', 'Page']) await P(d + '.enable');
  await P('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
  await P('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = async (body, ...args) => {
    const r = await P('Runtime.evaluate', {
      expression: `(async(...args)=>{const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],shown=n=>n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden';${body}})(${args.map((a) => JSON.stringify(a)).join(',')})`,
      awaitPromise: true, returnByValue: true
    });
    if (r.exceptionDetails) throw Error(`${size} ${body.slice(0, 140)}\n${r.exceptionDetails.exception.description}`);
    return r.result.value;
  };
  const world = () => run(`return q('.bm-svg > g').getAttribute('transform')`);
  const scaleOf = async () => Number(/scale\(([\d.]+)\)/.exec(await world())[1]);
  // The map glides on requestAnimationFrame. It is at rest once its transform stops changing.
  const rest = async () => assert.ok(await run(`let was='',same=0;for(let i=0;i<400;i++){await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const now=q('.bm-svg > g').getAttribute('transform');same=now===was?same+1:0;was=now;if(same>=5)return true}return false`), size + ' the map never came to rest');
  const press = async (x, y) => {
    if (touch) {
      await P('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await P('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else for (const type of ['mousePressed', 'mouseReleased']) await P('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await sleep(50);
  };
  // A real tap or click in the middle of the element, so covered controls fail.
  const tap = async (selector) => {
    const at = await run(`const n=q(args[0]);if(!n)throw Error('no '+args[0]);n.scrollIntoView({block:'center',inline:'center',behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);if(!n.contains(hit))throw Error(args[0]+' is covered by '+(hit&&(hit.id||hit.getAttribute('class'))));return {x,y}`, selector);
    await press(at.x, at.y);
  };
  const drag = async (from, to) => {
    const steps = [1, 2, 3, 4, 5].map((i) => ({ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 }));
    if (touch) {
      await P('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      for (const p of steps) await P('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      await P('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await P('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', clickCount: 1 });
      for (const p of steps) await P('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p, button: 'left', buttons: 1 });
      await P('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', clickCount: 1 });
    }
    await sleep(40);
  };
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    const r = await P('Page.captureScreenshot', {});
    fs.writeFileSync(path.join(process.env.SHOTS, `${width}-${name}.png`), Buffer.from(r.data, 'base64'));
  };

  let targets = 0;
  const check = async (what) => {
    await run(`await Promise.all(document.getAnimations().filter(a=>a.effect.getComputedTiming().endTime!==Infinity).map(a=>a.finished.catch(()=>{})))`);
    // Layout sizes, so the short press animation on a tapped button does not count as shrinking it.
    const r = await run(`
      const name=n=>(n.id||n.getAttribute('class')||n.tagName)+':'+(n.textContent||n.placeholder||'').trim().slice(0,24);
      const live=[...new Set(all('button,select,input,textarea,a,summary,label.file-btn,.graph-node').filter(shown).map(n=>n.matches('input[type=checkbox],input[type=file]')?n.closest('label')||n:n))];
      const seen=new Map([[document.body,false],[null,false]]),clipped=n=>{const p=n.parentElement;if(!seen.has(p))seen.set(p,getComputedStyle(p).overflowX!=='visible'||clipped(p));return seen.get(p)};
      return {scroll:document.documentElement.scrollWidth,inner:innerWidth,targets:live.length,
        small:live.map(n=>{const b=n.getBoundingClientRect();return [n,n.offsetWidth||b.width,n.offsetHeight||b.height]}).filter(([,w,h])=>w<43.9||h<43.9).map(([n,w,h])=>name(n)+' '+w.toFixed(0)+'x'+h.toFixed(0)),
        wide:all('body *').filter(n=>shown(n)&&!clipped(n)&&(n.getBoundingClientRect().right>innerWidth+1||n.getBoundingClientRect().left<-1)).map(name),
        cut:all('button,.badge,.tab-badge,.chip-btn').filter(n=>shown(n)&&n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).textOverflow!=='ellipsis').map(name),
        spill:all('.phase-bar-item,.kpi-card,.panel,.phase-lane,.lane-card,.feature-row,.decision-card,.link-card,.edge-row,.issue-item,.bm-stat,.bm-row,.bm-panel').filter(n=>shown(n)&&n.scrollWidth>n.clientWidth+1).map(name),
        broken:/undefined|NaN|\\[object/.test(document.body.innerText)}`);
    assert.ok(r.scroll <= r.inner, `${size} ${what} scrolls sideways: ${r.scroll} > ${r.inner}`);
    for (const k of ['small', 'wide', 'cut', 'spill']) assert.deepStrictEqual(r[k], [], `${size} ${what} ${k}`);
    assert.equal(r.broken, false, `${size} ${what} shows a broken value`);
    assert.deepStrictEqual(errors, [], `${size} ${what} console errors`);
    targets += r.targets;
  };
  // No title may touch a bubble, and no outer circle or title may be cut by the stage.
  const mapClean = async (what, framed) => {
    const bad = await run(`
      const stage=q('.bm-stage').getBoundingClientRect(),out=[];
      const leaves=all('.bm-feature,.bm-decision,.bm-idea').map(c=>{const b=c.getBoundingClientRect();return {id:c.dataset.id,x:b.x+b.width/2,y:b.y+b.height/2,r:b.width/2}});
      for(const l of all('[data-label]'))for(const s of l.children){const b=s.getBoundingClientRect();
        for(const c of leaves){const dx=Math.max(b.left-c.x,0,c.x-b.right),dy=Math.max(b.top-c.y,0,c.y-b.bottom);if(Math.hypot(dx,dy)<c.r-1.5)out.push(l.dataset.label+' title over '+c.id)}}
      if(args[0])for(const c of all('.bm-branch,.bm-group')){const b=c.getBoundingClientRect();if(b.left<stage.left+3||b.right>stage.right-3||b.top<stage.top+3||b.bottom>stage.bottom-3)out.push(c.dataset.id+' is clipped')}
      for(const n of all('.bm-legend,.bm-hint'))if(n.closest('.bm-stage'))out.push('dock inside the stage');
      return out`, framed);
    assert.deepStrictEqual(bad, [], `${size} ${what}`);
  };

  const load = async (method, params) => {
    await run('window.__old=true').catch(() => {});
    await P(method, params);
    for (let i = 0; !(await run(`return !window.__old&&!!q('.bm-branch')`).catch(() => false)); i++) { assert.ok(i < 200, size + ' did not load'); await sleep(50); }
    await rest();
  };
  if (dialogs) {
    await autosave({ part, P, run, rest, tap, check, shot, sleep, load, size, touch, errors, requests, dialogs });
    await send('Target.closeTarget', { targetId });
    const what = { save: 'unsent text, typing without blur, dialogs, 15 snapshots and a linked file' + (width === 844 ? ', full storage' : width === 1280 ? ', slow storage' : ''), disk: 'live saves, page-close beacons, outside edits, newer drafts and a stopped server' + (width === 1280 ? ', resumed link' : '') };
    for (const k of part in what ? [part] : ['save', 'disk']) console.log(`PASS  browser ${size} ${k}: ${what[k]} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    return;
  }
  await load('Page.navigate', { url: pathToFileURL(BUILT_HTML_PATH).href });

  // Map: overview, zoom bar, wheel, pan, pinch, open a branch.
  await check('map'); await mapClean('map overview', true); await shot('map');
  assert.ok(await run(`const t=all('[data-label]').length;return t===all('.bm-branch,.bm-group').length`), size + ' a branch has no title at overview');
  assert.equal(await run(`return all('.bm-l-feature').length`), 0, size + ' feature codes at overview');
  const stage = await run(`const b=q('.bm-stage').getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}`);
  assert.ok(stage.h >= (height < 460 ? height * 0.6 : height * 0.55), `${size} the stage is only ${stage.h}px tall`);
  const home = await scaleOf(), homeView = await world();
  await tap('[data-zoom="in"]'); await rest();
  assert.ok(Math.abs((await scaleOf()) / home - 1.6) < 0.02, size + ' zoom in button');
  await tap('[data-zoom="out"]'); await rest();
  assert.ok(Math.abs((await scaleOf()) / home - 1) < 0.02, size + ' zoom out button');
  const centre = await run(`const b=q('.bm-stage').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,left:b.left,bottom:b.bottom}`);
  if (!touch) {
    // The bubble under the cursor stays under it while the wheel zooms.
    const spot = await run(`const b=q('[data-id="b:06"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}`);
    await P('Input.dispatchMouseEvent', { type: 'mouseWheel', ...spot, deltaX: 0, deltaY: -400 }); await rest();
    assert.ok((await scaleOf()) > home * 1.4, size + ' wheel zoom');
    const now = await run(`const b=q('[data-id="b:06"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}`);
    assert.ok(Math.hypot(now.x - spot.x, now.y - spot.y) < 2, size + ' wheel zoom drifts');
  } else {
    const two = (d) => [{ x: centre.x - d, y: centre.y, id: 0 }, { x: centre.x + d, y: centre.y, id: 1 }];
    await P('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [two(30)[0]] });
    await P('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(30) });
    for (const d of [40, 50, 60, 70, 80, 90]) await P('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) });
    await P('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await rest();
    assert.ok(Math.abs((await scaleOf()) / home - 3) < 0.25, `${size} pinch zoomed ${((await scaleOf()) / home).toFixed(2)}x, not 3x`);
    assert.equal(await run(`return q('.bm-ghost').hidden`), true, size + ' pinch dragged a bubble');
  }
  await mapClean('map zoomed', false); await shot('map-zoomed');
  await tap('[data-zoom="home"]'); await rest();
  assert.equal(await world(), homeView, size + ' Fit returns to the overview');
  const corner = { x: centre.left + 14, y: centre.bottom - 14 };
  await drag(corner, { x: corner.x + 90, y: corner.y - 60 }); await rest();
  const moved = await world();
  assert.notEqual(moved, homeView, size + ' background drag pans');
  assert.equal(await scaleOf(), home, size + ' panning keeps the zoom');
  await tap('[data-zoom="home"]'); await rest();
  const title = await run(`const b=q('[data-id="b:05"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height*0.14}`);
  await press(title.x, title.y); await rest();
  assert.ok((await scaleOf()) > home * 2, size + ' opening a branch zooms in');
  assert.ok((await run(`return all('.bm-l-feature').length`)) >= 6, size + ' feature labels in an open branch');
  await check('open branch'); await mapClean('open branch', false); await shot('map-branch');
  await tap('.bm-panel [data-go="f:05-01"]'); await rest(); await check('feature inspector'); await shot('map-feature');
  await tap('.bm-crumbs [data-crumb="root"]'); await rest();
  for (const mode of ['state', 'phase']) { await tap(`[data-seg="color"] [data-v="${mode}"]`); await check('map ' + mode); await shot('map-' + mode); }
  await tap('[data-seg="color"] [data-v="progress"]');

  // Ideas: type far past the old 200 characters, reopen, extend in the full editor.
  const long = 'A long brainstorm prompt that keeps going. '.repeat(60).trim();
  if (await run(`return shown(q('.bm-quick'))`)) {
    await tap('.bm-quick-in'); await P('Input.insertText', { text: long });
    assert.equal(await run(`return q('.bm-quick-in').value.length`), long.length, size + ' composer cuts text');
    await check('long composer'); await shot('composer');
    await tap('[data-idea-full]'); await check('idea editor'); await shot('idea-editor');
    assert.equal(await run(`return q('#miText').value`), long, size + ' the editor lost composer text');
  } else await run(`q('[data-idea-full]').click()`);
  await run(`q('#miText').focus()`); await P('Input.insertText', { text: (await run(`return q('#miText').value`)) ? '\nSecond line' : long + '\nSecond line' });
  await tap('#editorDialog button[type=submit]'); await rest();
  assert.equal(await run(`return JSON.parse(localStorage.getItem('cinder_roadmap_editor_draft_v1')).ideas[0].title`), long + '\nSecond line', size + ' saved idea');
  assert.equal(await run(`return q('.bm-quick-in').value`), '');
  await mapClean('map with an idea', true); await check('map with an idea');

  // Drag a feature onto another branch, undo it, then step back out with Escape.
  const middle = (id, down) => run(`const b=q('[data-id="'+args[0]+'"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height*args[1]}`, id, down);
  const branchOf = () => run(`return JSON.parse(localStorage.getItem('cinder_roadmap_editor_draft_v1')).branches.find(b=>b.features.some(f=>f.id==='05-02')).id`);
  await run(`q('.bm-stage').scrollIntoView({block:'center',behavior:'instant'})`);
  await drag(await middle('f:05-02', 0.5), await middle('b:12', 0.7)); await rest();
  assert.equal(await branchOf(), '12', size + ' drag and drop moves a feature');
  await mapClean('map after a drop', true);
  await run(`q('#btnUndo').click()`); await rest();
  assert.equal(await branchOf(), '05', size + ' undo');
  await tap('[data-zoom="home"]'); await rest();
  await run(`q('.bm-stage').focus({preventScroll:true});q('.bm-stage').scrollIntoView({block:'center',behavior:'instant'})`);
  const door = await middle('b:06', 0.14);
  await press(door.x, door.y); await rest();
  assert.equal(await run(`return q('.bm-crumbs .cur').dataset.crumb`), 'b:06');
  await run(`q('.bm-stage').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await rest();
  assert.equal(await run(`return q('.bm-crumbs .cur').dataset.crumb`), 'root', size + ' Escape steps out');

  // Layout at rest is the same without motion, and the map above already ran with it.
  await P('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // Every other tab, then both graphs with a selection.
  for (const tab of ['board', 'features', 'decisions', 'links', 'sync', 'graph']) {
    await tap(`[data-tab="${tab}"]`);
    assert.equal(await run(`return shown(q('#view-'+args[0]))&&q('[data-tab="'+args[0]+'"]').getAttribute('aria-selected')`, tab), 'true');
    await check(tab); await shot(tab);
  }
  for (const [mode, node] of [['depends', '05-01'], ['flow', '08']]) {
    await tap(`[data-gmode="${mode}"]`); await check(mode); await shot('graph-' + mode);
    await tap(`[data-svg-node="${node}"]`);
    assert.ok(await run(`return all('.graph-node[opacity="1"]').length < all('.graph-node').length`), size + ' selection dims unrelated nodes');
    await check(mode + ' selected'); await shot('graph-' + mode + '-selected');
    await tap('#btnZoomFit');
    const fit = await run(`const p=q('.svg-viewport'),s=p.querySelector('svg').getBoundingClientRect();return [s.width<=p.clientWidth+1,s.height<=p.clientHeight+1]`);
    assert.deepStrictEqual(fit, [true, true], `${size} ${mode} Fit`);
    await shot('graph-' + mode + '-fit');
    await tap('#btnZoomReset');
    assert.equal(await run(`return q('#btnZoomReset').textContent`), '100%');
    if (!touch) {
      const port = await run(`const b=q('.svg-viewport').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}`);
      await P('Input.dispatchMouseEvent', { type: 'mouseWheel', ...port, deltaX: 0, deltaY: -120, modifiers: 2 }); await sleep(80);
      assert.equal(await run(`return q('#btnZoomReset').textContent`), '130%', size + ' Ctrl+scroll zooms the graph');
      await tap('#btnZoomReset');
    }
  }
  assert.deepStrictEqual(requests, [], size + ' made network requests');
  assert.deepStrictEqual(errors, [], size + ' console errors');
  await run('localStorage.clear()');
  await send('Target.closeTarget', { targetId });
  console.log(`PASS  browser ${size}: 7 tabs, ${touch ? 'touch' : 'mouse'} input, 0 console errors, 0 overflow, 0 network requests, ${targets} controls all at least 44px (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

async function autosave({ part, P, run, rest, tap, check, shot, sleep, load, size, touch, errors, requests, dialogs }) {
  // The tabs run covers motion. Without it the map is at rest straight away.
  await P('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const DRAFT = 'cinder_roadmap_editor_draft_v1', COMPOSER = 'cinder_roadmap_composer_v1';
  const until = async (what, fn) => { for (let i = 0; i < 160; i++) { const v = await fn(); if (v) return v; await sleep(50); } throw Error(`${size} timed out: ${what}. Pill: ${await run(`return q('#btnHealthPill').title`)}`); };
  const type = (text) => P('Input.insertText', { text });
  const key = async (k, code) => { for (const t of ['keyDown', 'keyUp']) await P('Input.dispatchKeyEvent', { type: t, key: k, code: k, windowsVirtualKeyCode: code }); await sleep(50); };
  const reload = () => load('Page.reload', {});
  const draft = () => run(`return JSON.parse(localStorage.getItem(args[0]))`, DRAFT);
  const feature = (d, id) => d.branches.flatMap((b) => b.features).find((f) => f.id === id);
  const click = (s) => run(`const n=q(args[0]);if(!n)throw Error('no '+args[0]);n.click()`, s);
  const quick = () => run(`return q('.bm-quick-in').value`);
  const bar = () => run(`const b=q('#recoveryBar');return b.hidden?'':b.innerText`);
  const jump = async (what) => { await run(`const s=q('.bm-search');s.value=args[0];s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));s.value='';s.dispatchEvent(new Event('input',{bubbles:true}))`, what); await rest(); };
  // Landscape phones hide the brainstorm box, so there the text goes in through its input event.
  const compose = async (text) => {
    if (await run(`return shown(q('.bm-quick'))`)) { await tap('.bm-quick-in'); await type(text); } else await run(`const n=q('.bm-quick-in');n.value+=args[0];n.dispatchEvent(new Event('input',{bubbles:true}))`, text);
  };
  const prompt = ('Build a "crash-proof" editor → keep every word 🔥 <b>&amp;</b>\n' + 'Then make it feel instant, even for very long prompts. '.repeat(90)).trim();
  const words = prompt.match(/\S+/g).length.toLocaleString('en-US');

  if (part !== 'disk') {
    await load('Page.navigate', { url: pathToFileURL(BUILT_HTML_PATH).href });

    // 1. Brainstorm text that was never sent.
    await compose(prompt);
    await reload();
    assert.equal(await quick(), prompt, size + ' unsent prompt after a reload');
    assert.ok((await bar()).includes(`Recovered unsent prompt (${words} words)`), await bar());
    await check('recovery bar'); await shot('recovery');
    await sleep(450);
    await run('localStorage.clear()'); await reload();
    await until('scratchpad from IndexedDB', async () => (await quick()) === prompt);
    if (size === '1280x900') { // storage timing does not depend on the screen, so one size covers it
      // A database that opens slowly: older text and text typed meanwhile both survive.
      const slow = await P('Page.addScriptToEvaluateOnNewDocument', { source: `const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){const real=open.apply(this,a),late={get result(){return real.result}};real.onupgradeneeded=e=>late.onupgradeneeded&&late.onupgradeneeded(e);real.onsuccess=e=>setTimeout(()=>late.onsuccess(e),2000);return late}` });
      await run('localStorage.clear()'); await reload();
      await run(`const n=q('.bm-quick-in');n.value='Typed early';n.dispatchEvent(new Event('input',{bubbles:true}))`);
      await until('older text', async () => (await bar()).includes(`(${words} words)`));
      await sleep(500); await P('Page.removeScriptToEvaluateOnNewDocument', { identifier: slow.identifier });
      await run('localStorage.clear()'); await reload();
      await until('both texts', async () => (await quick()) === 'Typed early' && (await bar()).includes(`(${words} words)`));
      await tap('[data-recover="discard"]'); await tap('#btnConfirmOk');
      await run(`const n=q('.bm-quick-in');n.value=args[0];n.dispatchEvent(new Event('input',{bubbles:true}))`, prompt);
    }

    // 2. New idea editor: Escape and close keep the text, note and branch.
    await click('[data-idea-full]');
    assert.equal(await run(`return q('#miText').value`), prompt);
    await type(' More.');
    await tap('#miNote'); await type('Because it matters');
    await run(`const s=q('#miBranch');s.value='06';s.dispatchEvent(new Event('change',{bubbles:true}))`);
    await key('Escape', 27);
    assert.equal(await run(`return q('#editorDialog').open`), false);
    await until('kept toast', () => run(`return /^Draft kept/.test(q('#toast').textContent)`));
    assert.equal(await quick(), prompt + ' More.', size + ' Escape lost the prompt');
    await reload();
    assert.equal(await quick(), prompt + ' More.');
    await tap('[data-recover="open"]');
    assert.deepStrictEqual(await run(`return [q('#miText').value,q('#miNote').value,q('#miBranch').value]`), [prompt + ' More.', 'Because it matters', '06']);
    await tap('#editorDialog [data-close-modal]'); await sleep(60);
    if (!(await bar())) await reload();
    await tap('[data-recover="save"]'); await rest();
    assert.deepStrictEqual((await draft()).ideas, [{ id: 'I-1', title: prompt + ' More.', note: 'Because it matters', branch: '06' }]);
    assert.deepStrictEqual([await quick(), await bar()], ['', '']);
    await reload();
    assert.deepStrictEqual([await quick(), await bar()], ['', ''], size + ' sent text came back');

    // 3. Inspector fields: no blur, no lost focus or caret, one undo step.
    await jump('05-01');
    await tap('[data-k="notes"]'); await type(prompt); await reload();
    assert.equal(feature(await draft(), '05-01').notes, prompt, size + ' Notes typed without leaving the field');
    await jump('05-01');
    await tap('[data-k="detail"]');
    const old = await run(`const n=q('[data-k="detail"]');window.__field=n;n.setSelectionRange(0,0);return n.value`);
    for (const part of ['One ', 'two ', 'three ']) { await type(part); await sleep(450); }
    assert.equal(feature(await draft(), '05-01').detail, 'One two three ' + old);
    assert.deepStrictEqual(await run(`return [document.activeElement===window.__field,window.__field.isConnected,window.__field.selectionStart]`), [true, true, 14], size + ' autosave moved the caret');
    await click('#btnUndo'); await rest();
    assert.equal(feature(await draft(), '05-01').detail, old, size + ' one undo step reverts the whole edit');
    assert.equal(feature(await draft(), '05-01').notes, prompt);
    // Leaving a field and pressing a button is one action, and an emptied title goes back to what it was.
    await tap('[data-k="title"]'); await run(`q('[data-k="title"]').select()`); await key('Backspace', 8); await sleep(400);
    await tap('[data-progress="done"]'); await rest();
    assert.deepStrictEqual([feature(await draft(), '05-01').title, feature(await draft(), '05-01').progress], [feature(baseline, '05-01').title, 'done']);
    await jump('05-01'); await tap('[data-k="title"]'); await type(' plus'); await key('Enter', 13); await rest();
    assert.ok(await run(`return all('.bm-row,.bm-l-feature,.bm-title').some(n=>(n.value||n.textContent).includes('plus'))`));

    // Undo from outside the field while it still has focus must not bring the text back.
    await jump('05-02'); await tap('[data-k="owner"]'); await type('Someone'); await click('#btnUndo'); await rest(); await sleep(400);
    assert.equal(feature(await draft(), '05-02').owner, undefined, size + ' a redraw wrote undone text back');
    await run(`const n=q('[data-k="owner"]');n.value='Autofilled';n.dispatchEvent(new Event('change',{bubbles:true}))`);
    assert.equal(feature(await draft(), '05-02').owner, 'Autofilled');

    // A feature parked until after 1.0.
    const future = 'Future (post-1.0 release)';
    await run(`const s=q('[data-k="state"]');s.value=args[0];s.dispatchEvent(new Event('change',{bubbles:true}))`, future); await rest();
    assert.equal(feature(await draft(), '05-02').state, future);
    await click('[data-seg="color"] [data-v="state"]'); await rest();
    assert.ok((await run(`return q('.bm-legend').textContent`)).includes(future));
    await check('future state'); await shot('future');
    await click('[data-tab="features"]'); await run(`const s=q('#fltState');s.value=args[0];s.dispatchEvent(new Event('change',{bubbles:true}))`, future);
    assert.deepStrictEqual(await run(`return all('#view-features [data-edit-feature]').map(n=>n.dataset.editFeature)`), ['05-02']);
    await check('future filter'); await shot('future-filter');
    await run(`const s=q('#fltState');s.value='all';s.dispatchEvent(new Event('change',{bubbles:true}))`);
    await click('[data-tab="map"]'); await click('[data-seg="color"] [data-v="progress"]'); await rest();

    // 4. The small "+ Idea" boxes.
    await run(`q('.bm-crumbs [data-crumb="b:05"]').click()`); await rest();
    await tap('form[data-add="idea"] textarea'); await type('A loose thought for this branch only');
    await reload();
    assert.match(await bar(), /A loose thought/);
    await jump('05-01'); await run(`q('.bm-crumbs [data-crumb="b:05"]').click()`); await rest();
    assert.equal(await run(`return q('form[data-add="idea"] textarea').value`), 'A loose thought for this branch only');
    await tap('form[data-add="idea"] button[type=submit]'); await rest();
    assert.deepStrictEqual((({ title, branch }) => [title, branch])((await draft()).ideas[1]), ['A loose thought for this branch only', '05']);
    assert.equal(await run(`return q('form[data-add="idea"] textarea').value`), '');

    // 5. Feature and decision editors keep changed fields only.
    await jump('05-01'); await click('[data-full="feature"]');
    await tap('#mfTest'); await type('MODAL DRAFT with several extra words. '); await click('#btnAddKv');
    await run(`const k=q('[data-kv-key]'),v=q('[data-kv-val]');k.value='cost';v.value='42';for(const n of [k,v])n.dispatchEvent(new Event('input',{bubbles:true}))`);
    await reload();
    await tap('[data-recover="open"]');
    assert.deepStrictEqual(await run(`return [q('#mfTest').value.includes('MODAL DRAFT'),q('[data-kv-key]').value,q('#mfNotes').value,!!q('.draft-strip')]`), [true, 'cost', prompt, true]);
    await check('restored feature editor'); await shot('restored-editor');
    await tap('.draft-strip button');
    assert.deepStrictEqual(await run(`return [q('#mfTest').value.includes('MODAL DRAFT'),!!q('[data-kv-key]'),JSON.parse(localStorage.getItem(args[0])).drafts]`, COMPOSER), [false, false, {}]);
    await key('Escape', 27);
    await tap('[data-tab="decisions"]'); await tap('#btnAddDecision');
    await tap('#mdName'); await type('Which turbo comes first in the shop?'); await click('[data-pick-feat="06-01"]'); await key('Escape', 27);
    await tap('#btnAddDecision');
    assert.deepStrictEqual(await run(`return [q('#mdName').value,q('#mdSelCount').textContent]`), ['Which turbo comes first in the shop?', '1']);
    await tap('#mdId'); await type('D-T1'); await tap('#editorDialog button[type=submit]'); await sleep(60);
    assert.deepStrictEqual((await draft()).decisions.at(-1), { id: 'D-T1', name: 'Which turbo comes first in the shop?', status: 'open', blocks: ['06-01'] });

    // 6. Snapshots: recorded while editing, capped at 15, restored in one undoable step.
    await tap('[data-tab="sync"]');
    await until('snapshots', () => run(`return all('.snap-row').length>=1`));
    await tap('#readmeEdit'); await run(`q('#readmeEdit').select()`); await type('KEEP ME'); await tap('#btnSnapshotNow');
    await until('manual snapshot', () => run(`return q('.snap-row').innerText.includes('Manual snapshot')`));
    await run(`for(let i=0;i<18;i++){const t=q('#readmeEdit');t.value='v'+i;t.dispatchEvent(new Event('input'));q('#btnSnapshotNow').click();if(i===8)window.__mid=q('[data-snap-restore]').dataset.snapRestore;await new Promise(r=>setTimeout(r,40))}`);
    await until('15 snapshots', () => run(`return all('.snap-row').length===15&&q('#snapshotCount').textContent==='15 of 15'`));
    await tap('[data-snap-view]'); await until('preview', () => run(`return (q('#snapPreview')||{}).innerText`)); await tap('.snap-row:nth-child(4) [data-snap-view]');
    await until('preview diff', () => run(`return /_readme/.test((q('#snapPreview')||{}).innerText)`));
    await check('snapshots'); await shot('snapshots');
    const want = await run(`return Number(q('.snap-row:nth-child(4) [data-snap-restore]').dataset.snapRestore)`);
    const text = await run(`return await new Promise(ok=>{indexedDB.open('cinder_roadmap_autosave_v1').onsuccess=e=>{e.target.result.transaction('snapshots').objectStore('snapshots').get(args[0]).onsuccess=r=>ok(r.target.result.text)}})`, want);
    await tap(`[data-snap-restore="${want}"]`);
    await until('restore', async () => (await draft())._readme === JSON.parse(text)._readme);
    assert.deepStrictEqual(await draft(), JSON.parse(text));
    await click('#btnUndo');
    assert.equal((await draft())._readme, 'v17', size + ' undo a restore');

    // 7. localStorage is full, so IndexedDB alone carries a big idea.
    if (size === '844x390') {
      await tap('[data-tab="map"]'); await rest();
      await run(`for(let n=1<<21;n>50;n>>=1)for(let i=0;;i++)try{localStorage.setItem('junk'+n+'_'+i,'x'.repeat(n))}catch(e){break}`);
      const big = 'Multi-megabyte prompt. '.repeat(20000);
      await run(`const n=q('.bm-quick-in');n.value=args[0];n.dispatchEvent(new Event('input',{bubbles:true}))`, big); await sleep(700);
      await reload(); await until('big unsent prompt', async () => (await quick()) === big);
      await tap('[data-recover="save"]'); await sleep(500); await reload();
      await until('big idea', () => run(`return q('#badgeDiff').textContent!=='0'&&q('#btnHealthPill').title`));
      assert.equal(await run(`const d=await new Promise(ok=>{indexedDB.open('cinder_roadmap_autosave_v1').onsuccess=e=>{e.target.result.transaction('kv').objectStore('kv').get('draft').onsuccess=r=>ok(r.target.result)}});return JSON.parse(d.text).ideas.at(-1).title`), big.trim());
      await run(`q('[data-tab="sync"]').click();q('#btnToggleJsonPreview').click()`);
      assert.ok(await run(`return q('.code-preview').textContent.includes('Multi-megabyte prompt. Multi')`), size + ' the page did not load the newer IndexedDB draft');
    }
    await tap('[data-tab="sync"]');

    // 8. Reset leaves nothing behind, then a linked file follows every edit.
    await click('#btnResetBaseline'); await click('#btnConfirmOk'); await sleep(150); await run('localStorage.clear()'); await reload();
    assert.equal(await run(`return q('#badgeDiff').textContent`), '0', size + ' reset came back');
    await run(`window.__disk={text:'',at:1,writes:0};window.showSaveFilePicker=async()=>({name:'project.json',getFile:async()=>new File([__disk.text],'project.json',{lastModified:__disk.at}),createWritable:async()=>{let t='';return {write:async x=>{t+=x},close:async()=>{__disk.text=t;__disk.at++;__disk.writes++}}}})`);
    await tap('[data-tab="sync"]'); await tap('#btnDirectSave');
    await until('linked file', () => run(`return q('#draftPillText').textContent==='Saved to project.json'&&__disk.writes===1`));
    await check('linked file'); await shot('linked');
    await tap('#readmeEdit'); await type('LINKED é ');
    await until('linked write', () => run(`return /LINKED \\\\u00e9 /.test(__disk.text)&&q('#draftPillText').textContent==='Saved to project.json'`));
    await run(`__disk.text=__disk.text.replace('LINKED','OUTSIDE');__disk.at+=9`);
    await tap('#readmeEdit'); await type('mine ');
    await until('linked conflict', () => run(`return !q('#diskBar').hidden`));
    assert.ok(await run(`return __disk.text.includes('OUTSIDE')`), size + ' overwrote an outside change');
    await tap('[data-disk="mine"]');
    await until('linked resolve', () => run(`return __disk.text.includes('mine ')&&q('#diskBar').hidden`));
    assert.deepStrictEqual(requests, [], size + ' made network requests from file://');
    assert.deepStrictEqual([errors, dialogs], [[], []]);
  }
  if (part === 'save') return;

  // 9. Live disk through the local server, in a temporary project.
  const ws = makeWorkspace();
  let srv = await startServer(ws.dir);
  try {
    const { url, port } = srv, saved = () => until('disk save', () => run(`return q('#draftPillText').textContent==='Saved to project.json'`));
    const disk = (what, fn) => until(what + ' on disk', () => { try { return fn(ws.json()); } catch { return false; } });
    await load('Page.navigate', { url });
    await saved(); await check('live disk'); await shot('live-disk');
    assert.match(await run(`return q('#btnHealthPill').getAttribute('aria-label')`), /Saved to project\.json/);
    await compose(prompt); await run(`q('.bm-quick').requestSubmit()`);
    await disk('idea', (d) => d.ideas[0].title === prompt); await saved();
    assert.ok(fs.existsSync(ws.bak) && !JSON.parse(fs.readFileSync(ws.bak, 'utf8')).ideas);
    await jump('05-01'); await tap('[data-k="notes"]'); await type('typed ');
    await disk('typing', (d) => feature(d, '05-01').notes === 'typed ');
    assert.equal(await run(`return document.activeElement.dataset.k`), 'notes');
    // Reload inside the debounce. Then again with a project too big for one beacon.
    await type('then reloaded'); await reload(); await saved();
    assert.equal(feature(ws.json(), '05-01').notes, 'typed then reloaded');
    assert.equal(await run(`return q('#diskBar').hidden`), true);
    fs.writeFileSync(ws.file, JSON.stringify(M.addIdea(ws.json(), { title: '🔥 filler '.repeat(9000) })));
    await reload(); await until('newer file', () => run(`return q('#draftPillText').textContent==='Saved to project.json'&&JSON.parse(localStorage.getItem(args[0])).ideas.length===2`, DRAFT));
    await sleep(500); await jump('05-01'); await tap('[data-k="notes"]'); await type('BIG '); await reload(); await saved();
    assert.ok(feature(ws.json(), '05-01').notes.includes('BIG '), size + ' large project was not sent on page close');
    assert.deepStrictEqual(dialogs, [], size + ' asked before leaving although everything was saved');

    // Someone else edits the file: ask, never overwrite.
    const outside = (readme) => fs.writeFileSync(ws.file, JSON.stringify(Object.assign(ws.json(), { _readme: readme })));
    outside('from another tool');
    await jump('05-01'); await tap('[data-k="notes"]'); await type('mine '); await until('conflict', () => run(`return !q('#diskBar').hidden`));
    assert.equal(ws.json()._readme, 'from another tool');
    errors.splice(0, errors.length, ...errors.filter((e) => !/409/.test(e))); // the refused save is logged by the browser
    await check('disk choice'); await shot('disk-choice');
    await tap('[data-disk="theirs"]'); await saved(); await rest();
    assert.equal((await draft())._readme, 'from another tool');
    await click('#btnUndo'); await disk('undo', (d) => feature(d, '05-01').notes.includes('mine ')); await saved();

    // A newer browser draft at start-up.
    await run(`const d=JSON.parse(localStorage.getItem(args[0]));d._readme='newer draft';window.addEventListener('pagehide',()=>{localStorage.setItem(args[0],JSON.stringify(d));localStorage.setItem('cinder_roadmap_editor_meta_v1',JSON.stringify({savedAt:new Date(Date.now()+5).toISOString()}))})`, DRAFT);
    await reload(); await until('newer draft banner', () => run(`return /browser draft is newer/.test(q('#diskBar').innerText)`));
    assert.notEqual(ws.json()._readme, 'newer draft');
    await tap('[data-disk="mine"]'); await disk('synced draft', (d) => d._readme === 'newer draft'); await saved();

    // The server stops and comes back.
    assert.deepStrictEqual(errors, [], size + ' console errors with live disk');
    await srv.stop();
    await jump('05-01'); await tap('[data-k="notes"]'); await type('offline ');
    await until('offline', () => run(`return /Disk offline/.test(q('#draftPillText').textContent)&&shown(q('#draftPillAct'))`));
    assert.ok(feature(await draft(), '05-01').notes.includes('offline '));
    errors.length = 0; // failed requests are logged by the browser
    await check('disk offline'); await shot('disk-offline');
    srv = await startServer(ws.dir, port);
    await tap('#btnHealthPill'); await disk('retry', (d) => feature(d, '05-01').notes.includes('offline ')); await saved();
    await srv.stop();
    await jump('05-01'); await tap('[data-k="notes"]'); await type('unsynced '); await until('offline again', () => run(`return /Disk offline/.test(q('#draftPillText').textContent)`));
    await P('Page.navigate', { url: 'about:blank' }); await until('leave prompt', () => dialogs.length);
    assert.deepStrictEqual([...new Set(dialogs)], ['beforeunload']);
    const origin = new URL(url).origin;
    assert.deepStrictEqual(requests.filter((u) => !u.startsWith(origin + '/')), [], size + ' contacted another host');
  } finally { await srv.stop(); ws.remove(); }

  // 10. An ordinary web server without the save API: a linked file is picked up again after a reload.
  if (size === '1280x900') {
    const web = http.createServer((q, r) => { if (q.url === '/') r.setHeader('Content-Type', 'text/html; charset=utf-8').end(fs.readFileSync(BUILT_HTML_PATH)); else r.writeHead(q.url === '/favicon.ico' ? 204 : 404).end(); });
    await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
    try {
      const pill = (t) => until(t, () => run(`return q('#draftPillText').textContent===args[0]`, t));
      const linked = () => run(`return (await (await (await navigator.storage.getDirectory()).getFileHandle('project.json')).getFile()).text()`);
      await load('Page.navigate', { url: `http://127.0.0.1:${web.address().port}/` });
      await pill('Baseline');
      await run(`window.showSaveFilePicker=async()=>(await navigator.storage.getDirectory()).getFileHandle('project.json',{create:true})`);
      await click('[data-tab="sync"]'); await click('#btnDirectSave'); await pill('Saved to project.json');
      assert.deepStrictEqual(JSON.parse(await linked()), baseline);
      await reload(); await pill('Saved to project.json');
      await jump('05-01'); await tap('[data-k="notes"]'); await type('resumed');
      await until('resumed link', async () => /"notes": "resumed"/.test(await linked().catch(() => ''))); // the file is briefly gone while the browser swaps it
      await pill('Saved to project.json');
      await click('[data-tab="sync"]'); await click('#btnUnlink'); await reload(); await pill('1 change');
    } finally { web.closeAllConnections(); web.close(); }
  }
  assert.equal(fs.readFileSync(PROJECT_JSON_PATH, 'utf8'), rawJson, 'the real project.json changed');
}

(async () => {
  if (sizeAt > 0) { await browser(SIZES[Number(process.argv[sizeAt + 1])], process.argv[process.argv.indexOf('--part') + 1]); return; }
  await serverChecks();
  const real = process.argv.includes('--browser');
  if (real) {
    // Each part of each size gets its own process, browser and profile, at most one per two cores.
    const queue = ['save', 'tabs', 'disk'].flatMap((part) => SIZES.map((_, i) => [i, part])), total = queue.length;
    const lanes = Math.max(1, Math.min(total, Math.floor(os.cpus().length / 2)));
    let failed = 0;
    await Promise.all(Array.from({ length: lanes }, async () => {
      while (queue.length) {
        const [i, part] = queue.shift();
        const child = spawn(process.execPath, [__filename, '--size', String(i), '--part', part], { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { out += d; });
        const code = await new Promise((ok) => child.on('close', ok));
        process.stdout.write(out);
        if (code !== 0) failed++;
      }
    }));
    if (failed) { console.log(`\nFAILED ${failed} of ${total} browser runs`); process.exitCode = 1; return; }
  } else console.log('Browser check skipped. Add --browser to run it.');
  console.log(`\nALL ${passed} TESTS PASSED${real ? ` and ${SIZES.length} browser sizes` : ''}`);
})().catch((e) => { console.error('FAIL  browser\n' + String(e.stack).slice(0, 3000)); process.exitCode = 1; });
