#!/usr/bin/env node
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { analyze, writeOutputs } = require('../src/index');
const { git } = require('../src/scan');

const HELP = `
fleet-graph — Rancher Fleet bundle dependency graph (JSON + SVG + interactive HTML)

Usage:
  fleet-graph [path-or-git-url] [options]

Arguments:
  path-or-git-url        Path inside a git repository (default: the current directory);
                         the repository root is found automatically.
                         A git URL is cloned (shallow, with submodules) into a temp dir.

Options:
  -o, --out <dir>        Output directory                        (default: ./fleet-graph-out)
  -f, --formats <list>   Comma list of json,svg,html             (default: json,svg,html)
  -n, --name <name>      Repository display name                 (default: origin remote / folder name)
      --gitrepo-name <n> Fleet GitRepo name, used to resolve dependsOn names
                         such as "<gitrepo>-<path>"              (default: same as --name)
  -x, --exclude <glob>   Ignore paths matching glob (repeatable, e.g. "**/examples/**")
  -b, --branch <ref>     Branch/tag to clone (git URL input only)
      --fail-on-unresolved   Exit 2 when a dependsOn target cannot be found
      --fail-on-cycles       Exit 3 when a dependency cycle exists
  -q, --quiet            Only print errors
  -h, --help             Show this help
`;

function parse(argv) {
  const o = { input: '.', out: 'fleet-graph-out', formats: ['json', 'svg', 'html'], exclude: [], quiet: false };
  const need = (i, f) => { if (i + 1 >= argv.length) throw new Error(`Missing value for ${f}`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '-h': case '--help': o.help = true; break;
      case '-o': case '--out': o.out = need(i, a); i++; break;
      case '-f': case '--formats': o.formats = need(i, a).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean); i++; break;
      case '-n': case '--name': o.name = need(i, a); i++; break;
      case '--gitrepo-name': o.gitrepoName = need(i, a); i++; break;
      case '-x': case '--exclude': o.exclude.push(need(i, a)); i++; break;
      case '-b': case '--branch': o.branch = need(i, a); i++; break;
      case '--fail-on-unresolved': o.failUnresolved = true; break;
      case '--fail-on-cycles': o.failCycles = true; break;
      case '-q': case '--quiet': o.quiet = true; break;
      default:
        if (a.startsWith('-')) throw new Error(`Unknown option ${a}`);
        o.input = a;
    }
  }
  const bad = o.formats.filter((f) => !['json', 'svg', 'html'].includes(f));
  if (bad.length) throw new Error(`Unknown format(s): ${bad.join(', ')}`);
  return o;
}

function main() {
  let o;
  try { o = parse(process.argv.slice(2)); } catch (e) { console.error(`error: ${e.message}\n${HELP}`); return 64; }
  if (o.help) { console.log(HELP); return 0; }
  const log = (...a) => { if (!o.quiet) console.log(...a); };

  let root = o.input, tmp = null;
  if (/^(https?:\/\/|git@|ssh:\/\/|git:\/\/)/.test(root)) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fleet-graph-'));
    log(`Cloning ${root} ...`);
    const args = ['clone', '--depth', '1', '--recurse-submodules', '--shallow-submodules'];
    if (o.branch) args.push('--branch', o.branch);
    args.push(root, tmp);
    execFileSync('git', args, { stdio: o.quiet ? 'ignore' : 'inherit' });
    root = tmp;
  }

  // Work on the git repository that contains the given path (default: the current directory).
  const abs = path.resolve(root);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) { console.error(`error: not a directory: ${abs}`); return 64; }
  const top = git(abs, ['rev-parse', '--show-toplevel']);
  if (top) {
    const topPath = path.resolve(top);
    if (topPath !== abs) log(`Using repository root ${topPath} (resolved from ${abs})`);
    root = topPath;
  } else {
    console.error(`warning: ${abs} is not inside a git repository - scanning it as a plain folder (submodules are read from .gitmodules if present)`);
  }

  try {
    const graph = analyze(root, { name: o.name, gitrepoName: o.gitrepoName, exclude: o.exclude });
    const files = writeOutputs(graph, path.resolve(o.out), o.formats);
    const c = graph.meta.counts;
    log(`\n  ${graph.meta.repo}: ${c.bundles} bundles, ${c.edges} dependencies, ${c.submodules} submodules`);
    for (const u of graph.problems.unresolved) log(`  ! ${u.bundle} depends on "${u.dependsOn}" (not found)`);
    for (const cy of graph.problems.cycles) log(`  ! cycle: ${cy.join(' <-> ')}`);
    for (const e of graph.problems.parseErrors) log(`  ! YAML error in ${e.file}: ${e.message}`);
    for (const w of graph.problems.warnings) log(`  ! ${w}`);
    if (!c.bundles) log('  (no fleet.yaml found - is the path right, and are submodules checked out?)');
    log('');
    files.forEach((f) => log(`  wrote ${path.relative(process.cwd(), f) || f}`));
    if (o.failUnresolved && c.unresolved) return 2;
    if (o.failCycles && c.cycles) return 3;
    return 0;
  } finally {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
}

try { process.exitCode = main(); } catch (e) { console.error(`error: ${e.message}`); process.exitCode = 1; }
