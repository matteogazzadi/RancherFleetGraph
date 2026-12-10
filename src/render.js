/* Isomorphic SVG renderer (Node + browser). Same markup is used for the static
   SVG file and for the interactive viewer. */
(function (g, f) {
  var m = f();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { g.FG = g.FG || {}; for (var k in m) g.FG[k] = m[k]; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FONT = "'Antonio','Oswald','Bebas Neue','Arial Narrow','Helvetica Neue',Arial,sans-serif";
  var PEACH = '#ffcc99', ICE = '#99ccff';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function trunc(s, px, per) { s = String(s || ''); var max = Math.max(4, Math.floor(px / per)); return s.length > max ? s.slice(0, max - 1) + '…' : s; }

  function stardate(iso) {
    var d = iso ? new Date(iso) : new Date();
    var y = d.getUTCFullYear(), start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
    return ((y - 1924) * 1000 + ((d - start) / (end - start)) * 1000).toFixed(1);
  }

  var STYLE =
    '.fg text{font-family:' + FONT + ';letter-spacing:.04em}' +
    '.fg .nm{font-size:14px;fill:#fff2e0;font-weight:600}.fg .sub{font-size:10px;letter-spacing:.12em;text-transform:uppercase}' +
    '.fg .node .body{fill:#07070f;transition:fill .15s}.fg .node{cursor:pointer}' +
    '.fg .edge{fill:none;stroke-width:1.5;transition:opacity .2s,stroke-width .2s}' +
    '.fg .edge.x{stroke-dasharray:none}.fg .edge.bad{stroke:#ff5555!important;stroke-dasharray:6 5}' +
    '.fg .node.miss .body{stroke-dasharray:5 4}' +
    '.fg .ctab{cursor:pointer}.fg .ctitle{font-size:15px;font-weight:700;fill:#000;letter-spacing:.1em;text-transform:uppercase}' +
    '.fg .cmeta{font-size:11px;letter-spacing:.14em;text-transform:uppercase}' +
    '.fg .dim{opacity:.13}.fg .edge.dim{opacity:.05}' +
    '.fg .node.hot .body,.fg .node.sel .body{fill:#161224}.fg .node.sel .body{stroke-width:3}' +
    '.fg .node.sel,.fg .node.hot{filter:url(#fg-glow)}' +
    '.fg .edge.up{stroke:#ffcc66!important;stroke-width:2.6;opacity:1}.fg .edge.down{stroke:#66e0ff!important;stroke-width:2.6;opacity:1}' +
    '.fg .node.up .body{stroke:#ffcc66}.fg .node.down .body{stroke:#66e0ff}' +
    '.fg.far .sub{display:none}.fg.far .nm{font-size:17px}' +
    '.fg .hidden{display:none}';

  function renderSvg(graph, layout, opts) {
    opts = opts || {};
    var standalone = !!opts.standalone;
    var clusterById = {};
    graph.clusters.forEach(function (c) { clusterById[c.id] = c; });
    var M = 56, BANNER = standalone ? 118 : 0, FOOT = standalone ? 74 : 0;
    var W = Math.ceil(layout.width + M * 2), H = Math.ceil(layout.height + M * 2 + BANNER + FOOT);
    if (standalone) W = Math.max(W, 980);
    var ox = standalone ? Math.round((W - layout.width) / 2) : 0, oy = standalone ? M + BANNER : 0;
    var o = [];
    if (standalone) o.push('<?xml version="1.0" encoding="UTF-8"?>\n');
    o.push('<svg xmlns="http://www.w3.org/2000/svg" class="fg" ' + (standalone ? 'viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"' : 'width="100%" height="100%"') + '>');
    o.push('<defs><style>' + STYLE + '</style>' +
      '<filter id="fg-glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<marker id="fg-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="' + PEACH + '"/></marker>' +
      '<marker id="fg-arr-x" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="' + ICE + '"/></marker>' +
      '<marker id="fg-arr-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#ff5555"/></marker>' +
      '<marker id="fg-arr-up" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#ffcc66"/></marker>' +
      '<marker id="fg-arr-down" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#66e0ff"/></marker>' +
      '</defs>');
    if (standalone) {
      o.push('<rect width="' + W + '" height="' + H + '" fill="#000"/>');
      o.push(stars(W, H));
      o.push(banner(graph, W));
    }
    o.push('<g id="fg-scene" transform="translate(' + ox + ',' + oy + ')">');

    // clusters
    o.push('<g class="clusters">');
    graph.clusters.forEach(function (c) {
      var b = layout.clusters[c.id]; if (!b) return;
      var n = graph.nodes.filter(function (x) { return x.cluster === c.id; }).length;
      var col = c.color, tab = b.tab, r = 22;
      o.push('<g class="cluster" data-cluster="' + esc(c.id) + '">');
      o.push('<rect class="cbox" x="' + b.x + '" y="' + (b.y + 13) + '" width="' + b.w + '" height="' + (b.h - 13) + '" rx="' + r + '" fill="' + col + '" fill-opacity=".045" stroke="' + col + '" stroke-opacity=".55" stroke-width="2"' + (c.checkedOut === false ? ' stroke-dasharray="8 6"' : '') + '/>');
      // LCARS tab: rounded on the left, square on the right
      o.push('<g class="ctab"><path d="M' + (b.x + 22) + ',' + b.y + ' h' + (tab - 22) + ' v26 h-' + (tab - 22) + ' a13,13 0 0 1 0,-26 z" fill="' + col + '" transform="translate(0,0)"/>');
      o.push('<path d="M' + (b.x + 14) + ',' + b.y + ' a13,13 0 0 0 0,26 h8 v-26 z" fill="' + col + '"/>');
      o.push('<text class="ctitle" x="' + (b.x + 30) + '" y="' + (b.y + 18.5) + '">' + esc(trunc(c.label, tab - 40, 11.6)) + '</text></g>');
      var meta = c.kind === 'root' ? 'MAIN REPOSITORY' : c.kind === 'unresolved' ? 'MISSING DEPENDENCIES' : 'SUBMODULE' + (c.sha ? ' · ' + c.sha : '') + (c.checkedOut === false ? ' · NOT CHECKED OUT' : '');
      o.push('<text class="cmeta" x="' + (b.x + tab + 12) + '" y="' + (b.y + 18) + '" fill="' + col + '" fill-opacity=".85">' + esc(trunc(meta, b.w - tab - 150, 7.4)) + '</text>');
      o.push('<text class="cmeta" x="' + (b.x + b.w - 20) + '" y="' + (b.y + 18) + '" text-anchor="end" fill="' + col + '">' + (n < 10 ? '0' + n : n) + ' ' + (n === 1 ? 'BUNDLE' : 'BUNDLES') + '</text>');
      o.push('<title>' + esc(c.label + (c.url ? '\n' + c.url : '')) + '</title></g>');
    });
    o.push('</g>');

    // edges
    var nodeById = {};
    graph.nodes.forEach(function (n) { nodeById[n.id] = n; });
    var edgeById = {};
    graph.edges.forEach(function (e) { edgeById[e.id] = e; });
    o.push('<g class="edges">');
    layout.edges.forEach(function (le) {
      var e = edgeById[le.id], a = nodeById[e.from], b = nodeById[e.to];
      var bad = e.unresolved || e.cycle, cross = a.cluster !== b.cluster;
      var stroke = bad ? '#ff5555' : cross ? ICE : PEACH;
      o.push('<path class="edge' + (bad ? ' bad' : '') + (cross ? ' x' : '') + '" data-edge="' + e.id + '" data-from="' + esc(e.from) + '" data-to="' + esc(e.to) +
        '" d="' + le.d + '" stroke="' + stroke + '" stroke-opacity="' + (cross ? '.6' : '.62') + '" marker-end="url(#fg-arr' + (bad ? '-bad' : cross ? '-x' : '') + ')"/>');
    });
    o.push('</g>');

    // nodes
    o.push('<g class="nodes">');
    graph.nodes.forEach(function (n) {
      var p = layout.nodes[n.id]; if (!p) return;
      var col = clusterById[n.cluster].color, h = p.h, w = p.w;
      var sub = n.missing ? (n.kind === 'selector' ? 'selector – no match' : 'not found in repository') :
        [n.namespace || 'no namespace', n.kind + (n.chart ? ':' + n.chart : '')].join(' · ');
      var tip = [n.label, n.missing ? '(unresolved dependency)' : n.path, n.namespace && 'namespace: ' + n.namespace, n.dependsOn.length + ' depends-on / ' + n.requiredBy.length + ' required-by'].filter(Boolean).join('\n');
      o.push('<g class="node' + (n.missing ? ' miss' : '') + '" data-id="' + esc(n.id) + '" transform="translate(' + p.x + ',' + p.y + ')">');
      o.push('<rect class="body" width="' + w + '" height="' + h + '" rx="15" stroke="' + col + '" stroke-width="1.6"' + (n.paused ? ' stroke-dasharray="3 3"' : '') + '/>');
      o.push('<path d="M0,15 a15,15 0 0 1 15,-15 h5 v' + h + ' h-5 a15,15 0 0 1 -15,-15 z" fill="' + col + '" fill-opacity="' + (n.missing ? '.5' : '.95') + '"/>');
      o.push('<text class="nm" x="34" y="' + (h / 2 - 3) + '">' + esc(trunc(n.label, w - 50, 7.9)) + '</text>');
      o.push('<text class="sub" x="34" y="' + (h / 2 + 15) + '" fill="' + col + '">' + esc(trunc(sub, w - 50, 6.6)) + '</text>');
      o.push('<circle cx="0" cy="' + h / 2 + '" r="3.5" fill="#000" stroke="' + col + '"/><circle cx="' + w + '" cy="' + h / 2 + '" r="3.5" fill="#000" stroke="' + col + '"/>');
      o.push('<title>' + esc(tip) + '</title></g>');
    });
    o.push('</g></g>');

    if (standalone) o.push(footer(graph, W, H));
    o.push('</svg>');
    return o.join('');
  }

  function stars(W, H) {
    var s = 1337, out = ['<g fill="#fff">'];
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < Math.round(W * H / 14000); i++) out.push('<circle cx="' + (rnd() * W).toFixed(0) + '" cy="' + (rnd() * H).toFixed(0) + '" r="' + (0.4 + rnd() * 0.9).toFixed(1) + '" opacity="' + (0.15 + rnd() * 0.55).toFixed(2) + '"/>');
    out.push('</g>');
    return out.join('');
  }

  function banner(graph, W) {
    var m = graph.meta, c = m.counts, o = [];
    o.push('<path d="M24,28 H210 V50 H90 a46,46 0 0 0 -46,46 v8 a20,20 0 0 1 -40,0 V52 a24,24 0 0 1 24,-24 z" fill="#ff9900" transform="translate(16,8)"/>');
    o.push('<rect x="236" y="36" width="120" height="22" rx="11" fill="#cc99cc"/><rect x="364" y="36" width="60" height="22" rx="11" fill="#9999ff"/><rect x="432" y="36" width="' + Math.max(60, W - 432 - 300) + '" height="22" rx="11" fill="#ff9900" fill-opacity=".85"/>');
    o.push('<text x="' + (W - 40) + '" y="54" text-anchor="end" font-size="15" letter-spacing="3" fill="#ffcc99" style="font-family:' + FONT + '">STARDATE ' + stardate(m.generatedAt) + '</text>');
    o.push('<text x="236" y="98" font-size="34" font-weight="700" letter-spacing="6" fill="#ffcc99" style="font-family:' + FONT + '">FLEET BUNDLE TOPOLOGY</text>');
    o.push('<text x="' + (W - 40) + '" y="98" text-anchor="end" font-size="15" letter-spacing="3" fill="#99ccff" style="font-family:' + FONT + '">' + esc(String(m.repo).toUpperCase()) + ' · ' + c.bundles + ' BUNDLES · ' + c.edges + ' LINKS · ' + c.submodules + ' SUBMODULES' + (c.unresolved ? ' · ' + c.unresolved + ' UNRESOLVED' : '') + (c.cycles ? ' · ' + c.cycles + ' CYCLES' : '') + '</text>');
    return o.join('');
  }

  function footer(graph, W, H) {
    var o = ['<g transform="translate(40,' + (H - 52) + ')" style="font-family:' + FONT + '" font-size="12" letter-spacing="2">'];
    var x = 0;
    graph.clusters.forEach(function (c) {
      var label = String(c.label).toUpperCase().slice(0, 28);
      o.push('<rect x="' + x + '" y="0" width="26" height="14" rx="7" fill="' + c.color + '"/><text x="' + (x + 34) + '" y="12" fill="' + c.color + '">' + esc(label) + '</text>');
      x += 34 + label.length * 8.4 + 30;
    });
    o.push('<text x="0" y="36" fill="#ffcc99" fill-opacity=".7">ARROW = DEPLOY ORDER (DEPENDENCY ▸ DEPENDENT)   ·   BLUE = CROSS-PERIMETER LINK   ·   RED DASHED = UNRESOLVED / CYCLE</text></g>');
    return o.join('');
  }

  return { renderSvg: renderSvg, stardate: stardate, escapeXml: esc, SVG_STYLE: STYLE };
});
