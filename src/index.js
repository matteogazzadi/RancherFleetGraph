'use strict';
const fs = require('fs');
const path = require('path');
const { scan } = require('./scan');
const { buildGraph } = require('./graph');
const { computeLayout } = require('./layout');
const { renderSvg } = require('./render');
const { renderHtml } = require('./html');

/** Scan `root` and return the graph object. */
function analyze(root, opts = {}) {
  return buildGraph(scan(root, opts), opts);
}

function writeOutputs(graph, outDir, formats = ['json', 'svg', 'html']) {
  fs.mkdirSync(outDir, { recursive: true });
  const written = [];
  const put = (name, text) => { const f = path.join(outDir, name); fs.writeFileSync(f, text); written.push(f); };
  if (formats.includes('json')) put('fleet-graph.json', JSON.stringify(graph, null, 2) + '\n');
  if (formats.includes('svg')) put('fleet-graph.svg', renderSvg(graph, computeLayout(graph), { standalone: true }));
  if (formats.includes('html')) put('fleet-graph.html', renderHtml(graph));
  return written;
}

module.exports = { analyze, writeOutputs, scan, buildGraph, computeLayout, renderSvg, renderHtml };
