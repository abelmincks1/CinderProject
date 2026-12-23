'use strict';
/* node roadmap/editor/check.cjs             data, layout and graph geometry tests
   node roadmap/editor/check.cjs --browser   the same, plus the built page in headless Edge or Chrome at four sizes, side by side
   node roadmap/editor/check.cjs --size N    one browser size only (0 to 3)
   BROWSER_PATH picks the browser. SHOTS=<folder> saves screenshots. */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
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
    const tries = [process.env.PYTHON, 'python3', 'python', process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Python', 'Python312', 'python.exe')].filter(Boolean);
    const ran = tries.some((py) => spawnSync(py, [path.join(__dirname, 'build.py'), out], { env: { ...process.env, PYTHONUTF8: '0' } }).status === 0 && fs.existsSync(out));
    assert.ok(ran, 'No working Python 3 found. Set PYTHON to its path');
    const built = fs.readFileSync(out);
    assert.equal(built.includes(13), false, 'The build must use \\n newlines');
    // Git may check the page out with CRLF on Windows.
    assert.ok(built.equals(Buffer.from(fs.readFileSync(BUILT_HTML_PATH, 'utf8').replace(/\r\n/g, '\n'))), 'The built page is stale. Run build.py');
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

// ---------- real browser ----------
const SIZES = [[1280, 900], [390, 844], [320, 720], [844, 390]];

async function browser([width, height]) {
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
    const waiting = new Map(), errors = [], requests = [];
    socket.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) waiting.get(m.id)(m);
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if ((m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') || (m.method === 'Log.entryAdded' && m.params.entry.level === 'error')) errors.push(JSON.stringify(m.params));
      else if (m.method === 'Network.requestWillBeSent' && !/^(file|data|blob|about):/.test(m.params.request.url)) requests.push(m.params.request.url);
    };
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
      waiting.set(++id, (m) => (m.error ? no(Error(method + ': ' + m.error.message)) : ok(m.result)));
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
    await page(width, height, send, errors, requests);
    await send('Browser.close').catch(() => {});
  } finally {
    if (child.exitCode === null) {
      await new Promise((r) => { child.once('exit', r); setTimeout(r, 3000).unref(); });
      if (child.exitCode === null) child.kill();
    }
    try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* the browser may still hold its profile */ }
  }
}

async function page(width, height, send, errors, requests) {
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

  await P('Page.navigate', { url: pathToFileURL(BUILT_HTML_PATH).href });
  for (let i = 0; !(await run(`return !!q('.bm-branch')`)); i++) { assert.ok(i < 100, size + ' did not load'); await sleep(50); }
  await rest();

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

(async () => {
  if (sizeAt > 0) { await browser(SIZES[Number(process.argv[sizeAt + 1])]); return; }
  const real = process.argv.includes('--browser');
  if (real) {
    // Each size gets its own process, browser and profile, at most one per two cores.
    const queue = SIZES.map((_, i) => i), lanes = Math.max(1, Math.min(SIZES.length, Math.floor(os.cpus().length / 2)));
    let failed = 0;
    await Promise.all(Array.from({ length: lanes }, async () => {
      while (queue.length) {
        const child = spawn(process.execPath, [__filename, '--size', String(queue.shift())], { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { out += d; });
        const code = await new Promise((ok) => child.on('close', ok));
        process.stdout.write(out);
        if (code !== 0) failed++;
      }
    }));
    if (failed) { console.log(`\nFAILED ${failed} of ${SIZES.length} browser sizes`); process.exitCode = 1; return; }
  } else console.log('Browser check skipped. Add --browser to run it.');
  console.log(`\nALL ${passed} TESTS PASSED${real ? ` and ${SIZES.length} browser sizes` : ''}`);
})().catch((e) => { console.error('FAIL  browser\n' + String(e.stack).slice(0, 3000)); process.exitCode = 1; });
