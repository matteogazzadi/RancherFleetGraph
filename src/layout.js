/* Isomorphic layout engine (Node + browser). Clusters are laid out independently
   (layered, dependencies on the left) and then shelf-packed on the canvas. */
(function (g, f) {
  var m = f();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { g.FG = g.FG || {}; for (var k in m) g.FG[k] = m[k]; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NODE_H = 54, PAD = 26, HEAD = 56, COL_GAP = 104, ROW_GAP = 18, CL_GAP = 72, MAX_COL = 9, FREE_GAP = 40;

  function nodeWidth(n) {
    var t = Math.max((n.label || '').length, ((n.chart || '').length + 12) * 0.8, 6);
    return Math.max(180, Math.min(340, Math.round(t * 8.2 + 56)));
  }
  function tabWidth(c) { return Math.round(Math.max(120, (c.label || '').length * 11.6 + 60)); }

  function layoutCluster(cluster, nodes, edges) {
    var ids = {}, i;
    nodes.forEach(function (n) { ids[n.id] = n; });
    var intra = edges.filter(function (e) { return ids[e.from] && ids[e.to]; });
    var deps = {}, rev = {}, connected = {};
    nodes.forEach(function (n) { deps[n.id] = []; rev[n.id] = []; });
    intra.forEach(function (e) { deps[e.from].push(e.to); rev[e.to].push(e.from); connected[e.from] = connected[e.to] = true; });

    // break cycles with DFS, then longest-path layering
    var state = {}, back = {};
    function dfs(v) {
      state[v] = 1;
      deps[v].forEach(function (w) {
        if (state[w] === 1) back[v + '>' + w] = true;
        else if (!state[w]) dfs(w);
      });
      state[v] = 2;
    }
    nodes.forEach(function (n) { if (!state[n.id]) dfs(n.id); });
    var layer = {};
    function lay(v) {
      if (layer[v] !== undefined) return layer[v];
      layer[v] = 0;
      var d = 0;
      deps[v].forEach(function (w) { if (!back[v + '>' + w]) d = Math.max(d, lay(w) + 1); });
      return (layer[v] = d);
    }
    var conn = nodes.filter(function (n) { return connected[n.id]; });
    var free = nodes.filter(function (n) { return !connected[n.id]; });
    conn.forEach(function (n) { lay(n.id); });
    var layers = [];
    conn.forEach(function (n) { (layers[layer[n.id]] = layers[layer[n.id]] || []).push(n); });
    layers = layers.filter(Boolean);
    layers.forEach(function (L) { L.sort(function (a, b) { return a.label < b.label ? -1 : 1; }); });

    function posMap() {
      var p = {};
      layers.forEach(function (L) { L.forEach(function (n, k) { p[n.id] = (k + 0.5) / L.length; }); });
      return p;
    }
    function sweep(order, nbrs) {
      order.forEach(function (li) {
        var p = posMap(), L = layers[li];
        var key = {};
        L.forEach(function (n) {
          var ns = nbrs(n).filter(function (x) { return layer[x] !== layer[n.id]; });
          key[n.id] = ns.length ? ns.reduce(function (s, x) { return s + p[x]; }, 0) / ns.length : p[n.id];
        });
        L.sort(function (a, b) { return key[a.id] - key[b.id] || (a.label < b.label ? -1 : 1); });
      });
    }
    var fwd = [], bwd = [];
    for (i = 0; i < layers.length; i++) fwd.push(i);
    bwd = fwd.slice().reverse();
    for (i = 0; i < 4; i++) {
      sweep(fwd, function (n) { return deps[n.id]; });
      sweep(bwd, function (n) { return rev[n.id]; });
    }

    // columns (chunk very tall layers)
    var cols = [];
    layers.forEach(function (L) {
      var chunks = Math.ceil(L.length / MAX_COL), per = Math.ceil(L.length / chunks);
      for (var c = 0; c < chunks; c++) cols.push(L.slice(c * per, (c + 1) * per));
    });
    var pos = {}, x = 0, H1 = 0, W1 = 0;
    cols.forEach(function (col) { H1 = Math.max(H1, col.length * NODE_H + (col.length - 1) * ROW_GAP); });
    cols.forEach(function (col, ci) {
      var w = 0;
      col.forEach(function (n) { n._w = nodeWidth(n); w = Math.max(w, n._w); });
      var h = col.length * NODE_H + (col.length - 1) * ROW_GAP, y = (H1 - h) / 2;
      col.forEach(function (n) { pos[n.id] = { x: x + (w - n._w) / 2, y: y, w: n._w, h: NODE_H }; y += NODE_H + ROW_GAP; });
      x += w + (ci < cols.length - 1 ? COL_GAP : 0);
    });
    W1 = cols.length ? x : 0;

    // free (isolated) nodes: grid
    var W2 = 0, H2 = 0;
    if (free.length) {
      free.sort(function (a, b) { return a.label < b.label ? -1 : 1; });
      var cw = 0;
      free.forEach(function (n) { n._w = nodeWidth(n); cw = Math.max(cw, n._w); });
      var target = Math.max(W1, 3 * (cw + 24) - 24, tabWidth(cluster) + 200);
      var nc = Math.max(1, Math.min(free.length, Math.floor((target + 24) / (cw + 24))));
      if (free.length > 6 && nc < 2) nc = 2;
      var rows = Math.ceil(free.length / nc);
      free.forEach(function (n, k) {
        var r = Math.floor(k / nc), c = k % nc;
        pos[n.id] = { x: c * (cw + 24), y: (H1 ? H1 + FREE_GAP : 0) + r * (NODE_H + ROW_GAP), w: cw, h: NODE_H };
      });
      W2 = nc * cw + (nc - 1) * 24;
      H2 = rows * NODE_H + (rows - 1) * ROW_GAP;
    }
    var innerW = Math.max(W1, W2), innerH = H1 + (H1 && H2 ? FREE_GAP : 0) + H2;
    var minW = tabWidth(cluster) + 200;
    var w = Math.max(innerW + PAD * 2, minW, nodes.length ? 0 : 320);
    // centre the inner block horizontally when the header forces extra width
    var shift = (w - PAD * 2 - innerW) / 2;
    Object.keys(pos).forEach(function (id) { pos[id].x += PAD + shift; pos[id].y += HEAD; });
    var h = HEAD + (nodes.length ? innerH + PAD : 64) + (nodes.length ? 0 : 0);
    return { w: w, h: h, pos: pos };
  }

  function computeLayout(graph) {
    var by = {};
    graph.clusters.forEach(function (c) { by[c.id] = []; });
    graph.nodes.forEach(function (n) { (by[n.cluster] || (by[n.cluster] = [])).push(n); });
    var items = graph.clusters.map(function (c, idx) {
      var l = layoutCluster(c, by[c.id], graph.edges);
      return { c: c, l: l, idx: idx, area: l.w * l.h };
    });
    var rest = items.filter(function (i) { return i.c.kind !== 'root' && i.c.kind !== 'unresolved'; });
    rest.sort(function (a, b) { return b.area - a.area; });
    var order = items.filter(function (i) { return i.c.kind === 'root'; }).concat(rest, items.filter(function (i) { return i.c.kind === 'unresolved'; }));

    var total = 0, maxW = 0;
    order.forEach(function (i) { total += (i.l.w + CL_GAP) * (i.l.h + CL_GAP); maxW = Math.max(maxW, i.l.w); });
    var rowW = Math.max(maxW, Math.sqrt(total) * 1.55);
    var x = 0, y = 0, rowH = 0, W = 0;
    var out = { nodes: {}, clusters: {}, edges: [], width: 0, height: 0 };
    order.forEach(function (it) {
      if (x > 0 && x + it.l.w > rowW) { x = 0; y += rowH + CL_GAP; rowH = 0; }
      out.clusters[it.c.id] = { x: x, y: y, w: it.l.w, h: it.l.h, tab: tabWidth(it.c) };
      Object.keys(it.l.pos).forEach(function (id) {
        var p = it.l.pos[id];
        out.nodes[id] = { x: x + p.x, y: y + p.y, w: p.w, h: p.h };
      });
      x += it.l.w + CL_GAP; rowH = Math.max(rowH, it.l.h); W = Math.max(W, x - CL_GAP);
    });
    out.width = W; out.height = y + rowH;

    // edges run from the dependency (right side) to the dependent (left side)
    graph.edges.forEach(function (e) {
      var a = out.nodes[e.to], b = out.nodes[e.from];
      if (!a || !b) return;
      var sx = a.x + a.w, sy = a.y + a.h / 2, ex = b.x, ey = b.y + b.h / 2, dx = ex - sx;
      var k = dx > 120 ? Math.min(dx * 0.5, 240) : 90;
      var d = 'M' + sx + ',' + sy + ' C' + (sx + k) + ',' + sy + ' ' + (ex - k) + ',' + ey + ' ' + ex + ',' + ey;
      out.edges.push({ id: e.id, d: d, mx: (sx + ex) / 2, my: (sy + ey) / 2 });
    });
    return out;
  }

  return { computeLayout: computeLayout, NODE_H: NODE_H };
});
