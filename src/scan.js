'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SKIP_DIRS = new Set(['.git', 'node_modules', '.hg', '.svn']);
const FLEET_FILES = new Set(['fleet.yaml', 'fleet.yml']);

const toPosix = (p) => p.split(path.sep).join('/');

function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
  } catch (_) {
    return '';
  }
}

/** Minimal .gitmodules (INI) parser. */
function parseGitmodules(text) {
  const out = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#' || line[0] === ';') continue;
    const sec = /^\[submodule\s+"(.*)"\]$/.exec(line);
    if (sec) { cur = { name: sec[1] }; out.push(cur); continue; }
    const kv = /^([A-Za-z0-9.-]+)\s*=\s*(.*)$/.exec(line);
    if (kv && cur) cur[kv[1].toLowerCase()] = kv[2].trim();
  }
  return out.filter((s) => s.path);
}

function globToRegex(glob) {
  const g = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^(?:.*/)?' + re + '(?:/.*)?$');
}

function repoNameFromUrl(url) {
  if (!url) return '';
  const m = /([^/:\\]+?)(?:\.git)?\/?$/.exec(url.trim());
  return m ? m[1] : '';
}

/**
 * Walk `root`, collecting every fleet.yaml and every git submodule (nested ones too).
 */
function scan(root, opts = {}) {
  root = path.resolve(root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new Error(`Not a directory: ${root}`);
  const excludes = (opts.exclude || []).map(globToRegex);
  const warnings = [];
  const submodules = [];
  const files = [];

  const originUrl = git(root, ['remote', 'get-url', 'origin']);
  const repoName = opts.name || repoNameFromUrl(originUrl) || path.basename(root);

  (function walk(dirAbs, relDir) {
    let entries;
    try { entries = fs.readdirSync(dirAbs, { withFileTypes: true }); }
    catch (e) { warnings.push(`Cannot read ${relDir || '.'}: ${e.message}`); return; }

    if (entries.some((e) => e.name === '.gitmodules' && e.isFile())) {
      const text = fs.readFileSync(path.join(dirAbs, '.gitmodules'), 'utf8');
      for (const s of parseGitmodules(text)) {
        const rel = toPosix(path.posix.join(relDir, s.path.replace(/\\/g, '/')));
        const abs = path.join(root, rel);
        let populated = false;
        try { populated = fs.readdirSync(abs).some((n) => n !== '.git'); } catch (_) { /* missing */ }
        if (!populated) warnings.push(`Submodule "${rel}" is not checked out (git submodule update --init --recursive)`);
        submodules.push({ name: s.name, path: rel, url: s.url || '', checkedOut: populated, branch: s.branch || '' });
      }
    }

    for (const e of entries) {
      const rel = relDir ? `${relDir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        if (excludes.some((r) => r.test(rel))) continue;
        walk(path.join(dirAbs, e.name), rel);
      } else if (e.isFile() && FLEET_FILES.has(e.name)) {
        if (excludes.some((r) => r.test(rel))) continue;
        files.push(rel);
      }
    }
  })(root, '');

  // Commit SHAs for submodules (best effort).
  const status = git(root, ['submodule', 'status', '--recursive']);
  for (const line of status.split('\n')) {
    const m = /^[\s+\-U]?([0-9a-f]{7,40})\s+(\S+)/.exec(line);
    if (!m) continue;
    const s = submodules.find((x) => x.path === m[2]);
    if (s) s.sha = m[1].slice(0, 10);
  }
  // Fall back to gitlink entries in the index (works even when not checked out).
  const lsfiles = git(root, ['ls-files', '-s']);
  for (const line of lsfiles.split('\n')) {
    const m = /^160000 ([0-9a-f]{40}) \d\t(.+)$/.exec(line);
    if (!m) continue;
    const s = submodules.find((x) => x.path === m[2]);
    if (s && !s.sha) s.sha = m[1].slice(0, 10);
  }

  submodules.sort((a, b) => a.path.localeCompare(b.path));
  files.sort();
  return { root, repoName, originUrl, submodules, files, warnings };
}

module.exports = { scan, parseGitmodules, repoNameFromUrl, toPosix, git };
