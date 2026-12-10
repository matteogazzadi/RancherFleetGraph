'use strict';
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const PALETTE = ['#99ccff', '#cc99cc', '#ffcc66', '#9999ff', '#66d9c2', '#ff9f80', '#e6a0d2', '#8fb4ff', '#c8d96f'];
const ROOT_COLOR = '#ff9900';
const MISSING_COLOR = '#ff5555';
const MISSING_CLUSTER = '__unresolved__';

const slug = (s) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

function labelsMatch(selector, labels) {
  labels = labels || {};
  for (const [k, v] of Object.entries(selector.matchLabels || {})) {
    if (String(labels[k]) !== String(v)) return false;
  }
  for (const ex of selector.matchExpressions || []) {
    const has = Object.prototype.hasOwnProperty.call(labels, ex.key);
    const vals = (ex.values || []).map(String);
    switch (ex.operator) {
      case 'In': if (!has || !vals.includes(String(labels[ex.key]))) return false; break;
      case 'NotIn': if (has && vals.includes(String(labels[ex.key]))) return false; break;
      case 'Exists': if (!has) return false; break;
      case 'DoesNotExist': if (has) return false; break;
      default: return false;
    }
  }
  return true;
}

function describeSelector(sel) {
  const parts = Object.entries(sel.matchLabels || {}).map(([k, v]) => `${k}=${v}`);
  for (const e of sel.matchExpressions || []) parts.push(`${e.key} ${e.operator}${e.values ? ' (' + e.values.join(',') + ')' : ''}`);
  return parts.join(', ') || '(empty selector)';
}

function chartInfo(doc) {
  if (doc.helm && (doc.helm.chart || doc.helm.repo)) {
    const h = doc.helm;
    const chart = h.chart || '';
    return { kind: 'helm', detail: [chart, h.version ? '@' + h.version : ''].join(''), repo: h.repo || '' };
  }
  if (doc.helm) return { kind: 'helm', detail: '(local chart)', repo: '' };
  if (doc.kustomize) return { kind: 'kustomize', detail: doc.kustomize.dir || '', repo: '' };
  return { kind: 'yaml', detail: '', repo: '' };
}

function tarjan(ids, adj) {
  let idx = 0;
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], sccs = [];
  function strong(v) {
    index.set(v, idx); low.set(v, idx); idx++; stack.push(v); onStack.add(v);
    for (const w of adj.get(v) || []) {
      if (!index.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) === index.get(v)) {
      const comp = [];
      let w;
      do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
      sccs.push(comp);
    }
  }
  for (const v of ids) if (!index.has(v)) strong(v);
  return sccs;
}

/**
 * Build the graph from the scan result.
 * Edge direction in the output: `from` DEPENDS ON `to`.
 */
function buildGraph(scanResult, opts = {}) {
  const { root, repoName, files, submodules } = scanResult;
  const gitrepoName = opts.gitrepoName || repoName;
  const problems = { unresolved: [], cycles: [], parseErrors: [], ambiguous: [], selfReferences: [], warnings: [...scanResult.warnings] };

  // ---- clusters -------------------------------------------------------
  const clusters = [{
    id: 'root', kind: 'root', label: repoName, path: '.', url: scanResult.originUrl || '', sha: '', checkedOut: true, color: ROOT_COLOR, parent: null,
  }];
  const subs = [...submodules].sort((a, b) => b.path.length - a.path.length); // deepest first for matching
  submodules.forEach((s, i) => {
    clusters.push({
      id: 'sub:' + s.path, kind: 'submodule', label: s.path, name: s.name, path: s.path, url: s.url, sha: s.sha || '',
      checkedOut: s.checkedOut, color: PALETTE[i % PALETTE.length], parent: null, branch: s.branch,
    });
  });
  for (const c of clusters) {
    if (c.kind !== 'submodule') continue;
    const parent = subs.find((p) => p.path !== c.path && c.path.startsWith(p.path + '/'));
    c.parent = parent ? 'sub:' + parent.path : 'root';
  }
  const clusterFor = (rel) => {
    const m = subs.find((s) => rel === s.path || rel.startsWith(s.path + '/'));
    return m ? 'sub:' + m.path : 'root';
  };
  const clusterById = new Map(clusters.map((c) => [c.id, c]));

  // ---- nodes ----------------------------------------------------------
  const nodes = [];
  const rawDeps = new Map();
  for (const file of files) {
    const dir = path.posix.dirname(file);
    const nodeId = dir === '.' ? '.' : dir;
    let doc = {};
    let invalid = '';
    try {
      const parsed = YAML.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      if (parsed && typeof parsed === 'object') doc = parsed;
    } catch (e) {
      invalid = String(e.message || e).split('\n')[0];
      problems.parseErrors.push({ file, message: invalid });
    }
    const cid = clusterFor(dir === '.' ? '' : dir);
    const cluster = clusterById.get(cid);
    const rel = cluster.kind === 'submodule' ? (dir === cluster.path ? '.' : dir.slice(cluster.path.length + 1)) : dir;
    const dashed = dir === '.' ? '' : slug(dir);
    const declared = typeof doc.name === 'string' ? doc.name : '';
    const bundleName = declared ? `${gitrepoName}-${declared}` : (dashed ? `${gitrepoName}-${dashed}` : gitrepoName);
    const candidates = new Set([declared, bundleName, dashed, path.posix.basename(dir === '.' ? repoName : dir), dir]);
    candidates.delete('');
    if (cluster.kind === 'submodule') candidates.add(slug(`${gitrepoName}-${rel === '.' ? '' : rel}`));
    const info = chartInfo(doc);
    const ns = doc.namespace || doc.defaultNamespace || '';
    const label = declared || (rel === '.' ? (cluster.kind === 'root' ? repoName : path.posix.basename(cluster.path)) : rel);
    nodes.push({
      id: nodeId, label, name: declared || null, bundleName, path: dir, file, cluster: cid,
      namespace: ns, kind: info.kind, chart: info.detail, helmRepo: info.repo,
      labels: doc.labels && typeof doc.labels === 'object' ? doc.labels : {},
      paused: !!doc.paused, targetCustomizations: Array.isArray(doc.targetCustomizations) ? doc.targetCustomizations.length : 0,
      invalid: invalid || undefined, dependsOn: [], requiredBy: [], missing: false,
      _candidates: [...candidates],
    });
    rawDeps.set(nodeId, Array.isArray(doc.dependsOn) ? doc.dependsOn : (doc.dependsOn ? [doc.dependsOn] : []));
  }
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // name → nodes lookup (exact first, then case-insensitive)
  const exact = new Map(), folded = new Map();
  for (const n of nodes) for (const c of n._candidates) {
    (exact.get(c) || exact.set(c, []).get(c)).push(n);
    (folded.get(c.toLowerCase()) || folded.set(c.toLowerCase(), []).get(c.toLowerCase())).push(n);
  }

  // ---- edges ----------------------------------------------------------
  const edges = [];
  const edgeKey = new Set();
  const ghosts = new Map();
  const ghost = (key, label, kind) => {
    if (!ghosts.has(key)) {
      const g = {
        id: 'missing:' + key, label, name: null, bundleName: label, path: '', file: '', cluster: MISSING_CLUSTER, namespace: '',
        kind, chart: '', helmRepo: '', labels: {}, paused: false, targetCustomizations: 0, dependsOn: [], requiredBy: [], missing: true,
      };
      ghosts.set(key, g);
    }
    return ghosts.get(key);
  };
  const addEdge = (from, to, type, via, unresolved) => {
    const k = from + '\u0000' + to;
    if (edgeKey.has(k)) return;
    edgeKey.add(k);
    edges.push({ id: 'e' + edges.length, from, to, type, via, unresolved: !!unresolved, cycle: false });
  };

  for (const n of nodes) {
    for (const dep of rawDeps.get(n.id)) {
      const d = typeof dep === 'string' ? { name: dep } : (dep || {});
      if (d.name) {
        let hits = exact.get(d.name) || folded.get(String(d.name).toLowerCase()) || [];
        hits = [...new Set(hits)];
        if (hits.length > 1) {
          problems.ambiguous.push({ bundle: n.id, dependsOn: d.name, candidates: hits.map((h) => h.id) });
        }
        if (!hits.length) {
          const g = ghost('name:' + d.name, d.name, 'unresolved');
          addEdge(n.id, g.id, 'name', d.name, true);
          problems.unresolved.push({ bundle: n.id, dependsOn: d.name, type: 'name' });
        } else if (hits[0].id === n.id) {
          problems.selfReferences.push({ bundle: n.id, dependsOn: d.name });
        } else {
          addEdge(n.id, hits[0].id, 'name', d.name, false);
        }
      }
      if (d.selector) {
        const desc = describeSelector(d.selector);
        const hits = nodes.filter((o) => o.id !== n.id && labelsMatch(d.selector, o.labels));
        if (!hits.length) {
          const g = ghost('sel:' + desc, 'selector: ' + desc, 'selector');
          addEdge(n.id, g.id, 'selector', desc, true);
          problems.unresolved.push({ bundle: n.id, dependsOn: desc, type: 'selector' });
        } else hits.forEach((h) => addEdge(n.id, h.id, 'selector', desc, false));
      }
      if (!d.name && !d.selector) problems.warnings.push(`${n.id}: dependsOn entry without name or selector`);
    }
  }

  if (ghosts.size) {
    clusters.push({ id: MISSING_CLUSTER, kind: 'unresolved', label: 'UNRESOLVED', path: '', url: '', sha: '', checkedOut: true, color: MISSING_COLOR, parent: null });
    nodes.push(...ghosts.values());
  }
  const all = new Map(nodes.map((n) => [n.id, n]));
  for (const e of edges) { all.get(e.from).dependsOn.push(e.to); all.get(e.to).requiredBy.push(e.from); }

  // ---- cycles ---------------------------------------------------------
  const adj = new Map(nodes.map((n) => [n.id, n.dependsOn.filter((t) => !all.get(t).missing)]));
  for (const comp of tarjan(nodes.map((n) => n.id), adj)) {
    if (comp.length > 1) {
      problems.cycles.push(comp.sort());
      const set = new Set(comp);
      for (const e of edges) if (set.has(e.from) && set.has(e.to)) e.cycle = true;
    }
  }

  // ---- depth (longest chain of dependencies) --------------------------
  const memo = new Map();
  const cyc = new Set(edges.filter((e) => e.cycle).map((e) => e.from + '\u0000' + e.to));
  const depth = (id, seen = new Set()) => {
    if (memo.has(id)) return memo.get(id);
    if (seen.has(id)) return 0;
    seen.add(id);
    let d = 0;
    for (const t of all.get(id).dependsOn) if (!cyc.has(id + '\u0000' + t)) d = Math.max(d, 1 + depth(t, seen));
    seen.delete(id);
    memo.set(id, d);
    return d;
  };
  nodes.forEach((n) => { n.depth = depth(n.id); delete n._candidates; });

  const meta = {
    tool: 'fleet-graph', version: require('../package.json').version, generatedAt: new Date().toISOString(),
    repo: repoName, gitrepoName, origin: scanResult.originUrl || '',
    counts: {
      bundles: nodes.filter((n) => !n.missing).length, clusters: clusters.filter((c) => c.kind !== 'unresolved').length,
      submodules: submodules.length, edges: edges.length, unresolved: problems.unresolved.length, cycles: problems.cycles.length,
    },
  };
  return { meta, clusters, nodes, edges, problems };
}

module.exports = { buildGraph, labelsMatch };
