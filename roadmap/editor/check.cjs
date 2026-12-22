'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const M = require('./model.js');

const ROOT = path.resolve(__dirname, '..', '..');
const PROJECT_JSON_PATH = path.join(ROOT, 'roadmap', 'project.json');
const BUILT_HTML_PATH = path.join(__dirname, 'CINDER-Roadmap-Editor.html');

let passed = 0;
function test(name, fn) {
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
  d = M.updateDecision(d, 'D-P2', { status: 'decided' });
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
  assert.match(md, /\*\*D-P2\*\*/);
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
  assert.equal(count, 3, `Expected 3 inline scripts (seed, model, app), found ${count}`);
  assert.ok(seedFound, 'Could not extract embedded seed JSON');
  assert.deepStrictEqual(seedFound, baseline);
});

console.log(`\nALL ${passed} TESTS PASSED`);
