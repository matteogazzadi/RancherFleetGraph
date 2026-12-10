'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { analyze, computeLayout, renderSvg, renderHtml } = require('../src');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-test-'));
const w = (rel, text) => { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
w('.gitmodules', '[submodule "lib"]\n\tpath = vendor/lib\n\turl = https://x/y/lib.git\n[submodule "inner"]\n\tpath = vendor/lib/inner\n\turl = https://x/y/inner.git\n');
w('a/fleet.yaml', 'name: a\ndependsOn:\n  - name: repo-vendor-lib-b\n  - name: ghost\n');
w('vendor/lib/b/fleet.yaml', 'labels:\n  role: db\ndependsOn:\n  - name: c\n');
w('vendor/lib/inner/c/fleet.yaml', 'dependsOn:\n  - name: b\n');           // cycle b <-> c
w('d/fleet.yaml', 'dependsOn:\n  - selector:\n      matchLabels:\n        role: db\n');
w('bad/fleet.yaml', 'x: [unterminated\n');
w('node_modules/skip/fleet.yaml', 'name: nope\n');

const g = analyze(tmp, { name: 'repo' });
const ids = g.nodes.map((n) => n.id).sort();
assert.deepStrictEqual(ids.filter((i) => !i.startsWith('missing:')), ['a', 'bad', 'd', 'vendor/lib/b', 'vendor/lib/inner/c']);
assert.strictEqual(g.nodes.find((n) => n.id === 'vendor/lib/b').cluster, 'sub:vendor/lib');
assert.strictEqual(g.nodes.find((n) => n.id === 'vendor/lib/inner/c').cluster, 'sub:vendor/lib/inner'); // deepest submodule wins
assert.ok(g.edges.some((e) => e.from === 'a' && e.to === 'vendor/lib/b'), 'name edge via gitrepo prefix');
assert.ok(g.edges.some((e) => e.from === 'd' && e.to === 'vendor/lib/b' && e.type === 'selector'), 'selector edge');
assert.strictEqual(g.problems.unresolved.length, 1);
assert.strictEqual(g.problems.cycles.length, 1);
assert.strictEqual(g.problems.parseErrors.length, 1);
const lay = computeLayout(g);
g.nodes.forEach((n) => assert.ok(lay.nodes[n.id], 'layout for ' + n.id));
const svg = renderSvg(g, lay, { standalone: true });
assert.ok(svg.startsWith('<?xml') && svg.endsWith('</svg>'));
const html = renderHtml(g);
assert.ok(html.includes('graph-data') && !html.includes('__DATA__'));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('all tests passed');
