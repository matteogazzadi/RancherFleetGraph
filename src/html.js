'use strict';
const fs = require('fs');
const path = require('path');

function renderHtml(graph) {
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const json = JSON.stringify(graph).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  // function replacers: `$` sequences in the inserted code must not be interpreted
  return read('viewer.html')
    .replace('__TITLE__', () => `Fleet Cartography — ${esc(graph.meta.repo)}`)
    .replace('__DATA__', () => json)
    .replace('/*__LAYOUT__*/', () => read('layout.js').replace(/<\/script/gi, '<\\/script'))
    .replace('/*__RENDER__*/', () => read('render.js').replace(/<\/script/gi, '<\\/script'));
}
module.exports = { renderHtml };
