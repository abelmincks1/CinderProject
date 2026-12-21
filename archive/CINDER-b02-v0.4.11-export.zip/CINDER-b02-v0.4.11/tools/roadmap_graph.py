#!/usr/bin/env python3
"""Build a Graphify graph of the CINDER project roadmap from roadmap/project.json.

Usage (from the project root):
    python3 tools/roadmap_graph.py            # roadmap graph only
    python3 tools/roadmap_graph.py --merge    # also merge with the code graph

Outputs:
    roadmap/graphify-out/graph.json, graph.html, GRAPH_REPORT.md   (roadmap)
    roadmap/merged/graphify-out/...                                 (roadmap + code, with --merge)
    roadmap/PROGRESS.md                                             (progress table)

Node labels carry the design state (from the Design Studio, not approval) and the build progress.
"""
import json, os, re, subprocess, sys, shutil
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'roadmap', 'project.json')
MARK = {'done': '[done]', 'in_progress': '[wip]', 'not_started': '[todo]'}


def code_id(path):
    """Same id the Graphify code graph uses for a file node."""
    return re.sub(r'[^a-z0-9]+', '_', os.path.splitext(path)[0].lower()).strip('_')


def build(data):
    nodes, links, seen = [], [], set()

    def node(nid, label, kind, src='roadmap/project.json', **meta):
        if nid in seen:
            return
        seen.add(nid)
        nodes.append({'id': nid, 'label': label, 'file_type': kind, 'source_file': src,
                      'norm_label': label.lower(), '_origin': 'roadmap', 'metadata': meta})

    def link(a, b, rel):
        links.append({'source': a, 'target': b, 'relation': rel, 'confidence': 'EXTRACTED',
                      'confidence_score': 1, 'weight': 1, '_origin': 'roadmap', 'source_file': 'roadmap/project.json'})

    node('rm_project', 'CINDER project', 'concept')
    feats = {}
    for b in data['branches']:
        fs = b['features']
        started = sum(f['progress'] != 'not_started' for f in fs)
        bid = 'rm_branch_' + b['id']
        node(bid, f"{b['id']} {b['name']} ({started}/{len(fs)} started)" if fs else f"{b['id']} {b['name']}", 'concept',
             branch=b['id'])
        link('rm_project', bid, 'contains')
        for f in fs:
            fid = 'rm_f_' + f['id'].replace('-', '_')
            feats[f['id']] = fid
            node(fid, f"{f['id']} {f['title']} · {f['state']} {MARK[f['progress']]}", 'concept',
                 feature_id=f['id'], state=f['state'], progress=f['progress'], detail=f.get('detail', ''),
                 options=f.get('options', ''), test=f.get('test', ''))
            link(bid, fid, 'contains')
    for a, b in data.get('flow', []):
        link('rm_branch_' + a, 'rm_branch_' + b, 'feeds')
    for p in data['phases']:
        pid = 'rm_phase_' + p['id']
        done = sum(1 for f in p['features'] for b in data['branches'] for x in b['features'] if x['id'] == f and x['progress'] != 'not_started')
        node(pid, f"{p['name']} ({done}/{len(p['features'])} started)", 'concept')
        link('rm_project', pid, 'contains')
        for f in p['features']:
            link(pid, feats[f], 'schedules')
    for i, p in enumerate(data['phases'][1:], 1):
        link('rm_phase_' + data['phases'][i - 1]['id'], 'rm_phase_' + p['id'], 'precedes')
    for d in data['decisions']:
        did = 'rm_dec_' + re.sub(r'[^a-z0-9]+', '_', d['id'].lower())
        node(did, f"Decision {d['id']}: {d['name']} [{d['status']}]", 'rationale', status=d['status'])
        for f in d['blocks']:
            link(did, feats[f], 'blocks' if d['status'] == 'open' else 'decided_for')
    for a, b in data.get('depends', []):
        link(feats[a], feats[b], 'depends_on')
    for f, paths in data.get('code', {}).items():
        for path in paths:
            node(code_id(path), os.path.basename(path), 'code', src=path)
            link(feats[f], code_id(path), 'implemented_in')
    for f, paths in data.get('docs', {}).items():
        for path in paths:
            node(code_id(path), os.path.basename(path), 'document', src=path)
            link(feats[f], code_id(path), 'documented_in')
    return {'directed': True, 'multigraph': False, 'graph': {'schema_version': 1, 'graphify_version': '0.9.132'},
            'nodes': nodes, 'links': links, 'hyperedges': []}


def graphify(*args):
    exe = shutil.which('graphify') or os.path.expanduser('~/.local/bin/graphify')
    return subprocess.run([exe, *args], cwd=ROOT, capture_output=True, text=True)


def render(folder, data):
    """Cluster, name communities after their main branch or phase, and draw graph.html."""
    out = os.path.join(ROOT, folder, 'graphify-out')
    graphify('cluster-only', folder, '--no-label')
    g = json.load(open(os.path.join(out, 'graph.json')))
    names = {b['id']: b['name'] for b in data['branches']}
    by = {}
    for n in g['nodes']:
        by.setdefault(n.get('community'), []).append(n)
    code_names = {}
    cg = os.path.join(ROOT, 'graphify-out', 'graph.json')
    if os.path.exists(cg):
        code_names = {n['id']: n.get('community_name') for n in json.load(open(cg))['nodes'] if n.get('community_name')}
    labels = {}
    for cid, ns in by.items():
        br = Counter((n.get('metadata') or {}).get('feature_id', '')[:2] or (n.get('metadata') or {}).get('branch', '') for n in ns)
        br.pop('', None)
        if br:
            top = [names[k] for k, _ in br.most_common(2)]
            labels[str(cid)] = ' + '.join(top)
        else:
            names_code = Counter(code_names.get(n['id']) for n in ns if code_names.get(n['id']))
            labels[str(cid)] = names_code.most_common(1)[0][0] if names_code else 'Code: ' + Counter(n.get('source_file', '').split('/')[0] for n in ns).most_common(1)[0][0]
    seen_names = Counter()
    for cid in sorted(labels, key=int):                                # keep names unique
        seen_names[labels[cid]] += 1
        if seen_names[labels[cid]] > 1:
            labels[cid] += f" ({seen_names[labels[cid]]})"
    json.dump(labels, open(os.path.join(out, '.graphify_labels.json'), 'w'), indent=1)
    graphify('cluster-only', folder, '--no-label')
    return labels


def progress_md(data):
    rows = ['# CINDER progress', '', 'Generated by `tools/roadmap_graph.py` from `roadmap/project.json`. State is the Design Studio state, not approval.', '',
            '| Branch | Done | In progress | Not started |', '|---|---|---|---|']
    for b in data['branches']:
        c = Counter(f['progress'] for f in b['features'])
        rows.append(f"| {b['id']} {b['name']} | {c['done']} | {c['in_progress']} | {c['not_started']} |")
    rows += ['', '## Open decisions', ''] + [f"- **{d['id']}** {d['name']} → blocks {', '.join(d['blocks'])}" for d in data['decisions'] if d['status'] == 'open']
    open(os.path.join(ROOT, 'roadmap', 'PROGRESS.md'), 'w').write('\n'.join(rows) + '\n')


def main():
    data = json.load(open(SRC))
    g = build(data)
    out = os.path.join(ROOT, 'roadmap', 'graphify-out')
    os.makedirs(out, exist_ok=True)
    json.dump(g, open(os.path.join(out, 'graph.json'), 'w'))
    labels = render('roadmap', data)
    print(f"roadmap graph: {len(g['nodes'])} nodes, {len(g['links'])} edges, {len(labels)} communities")
    if '--merge' in sys.argv:
        mout = os.path.join(ROOT, 'roadmap', 'merged', 'graphify-out')
        os.makedirs(mout, exist_ok=True)
        code_path = os.path.join(ROOT, 'graphify-out', 'graph.json')
        if not os.path.exists(code_path):
            sys.exit('No code graph. Run: graphify update .')
        code = json.load(open(code_path))
        have = {n['id'] for n in code['nodes']}
        # Roadmap file nodes share the code graph's ids, so features attach to the real file nodes.
        merged = dict(code, directed=True, nodes=code['nodes'] + [n for n in g['nodes'] if n['id'] not in have],
                      links=code.get('links', []) + g['links'])
        for n in merged['nodes']:
            n.pop('community', None); n.pop('community_name', None)
        json.dump(merged, open(os.path.join(mout, 'graph.json'), 'w'))
        labels = render('roadmap/merged', data)
        m = json.load(open(os.path.join(mout, 'graph.json')))
        print(f"merged graph: {len(m['nodes'])} nodes, {len(m['links'])} edges, {len(labels)} communities")
    progress_md(data)


if __name__ == '__main__':
    main()
