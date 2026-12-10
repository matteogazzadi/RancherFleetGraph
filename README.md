# fleet-graph

Scans a Git repository for [Rancher Fleet](https://fleet.rancher.io) `fleet.yaml` files, resolves their `dependsOn`
relations and produces:

| File | What |
|---|---|
| `fleet-graph.json` | the graph (clusters / nodes / edges / problems) for other tooling |
| `fleet-graph.svg` | static, LCARS-styled diagram (embed in docs, PRs, wikis) |
| `fleet-graph.html` | **single self-contained, offline** interactive page (pan/zoom, search, dependency tracing, minimap, export) |

Bundles that live in a **git submodule** are grouped inside a coloured perimeter named after the submodule
(nested submodules get their own perimeter). Unresolvable dependencies appear as red ghost nodes in an `UNRESOLVED`
perimeter; circular dependencies are flagged red.

## Install

The tool is **not published on npm**; it is installed straight from this GitHub repository. You need
[Node.js >= 18](https://nodejs.org) and git. Pick one:

**A. Install globally from GitHub (recommended)** — gives you a `fleet-graph` command anywhere:

```bash
npm install -g github:matteogazzadi/RancherFleetGraph
fleet-graph --help
```

**B. Run without installing** (downloads and runs it on the fly, handy in pipelines):

```bash
npx github:matteogazzadi/RancherFleetGraph . -o fleet-graph-out
```

**C. Clone and run from source** (if you want to modify it):

```bash
git clone https://github.com/matteogazzadi/RancherFleetGraph.git
cd RancherFleetGraph && npm install
node bin/fleet-graph.js <repo-path> -o out
```

## Use

```bash
cd C:\path\to\your-gitops-repo
git submodule update --init --recursive      # so submodule bundles are scanned
fleet-graph -o fleet-graph-out               # scans the repo you are in
fleet-graph D:\repos\other-repo -o out       # or any path inside a git repo
fleet-graph https://github.com/org/repo.git  # or a remote URL (cloned with submodules)
```

(With option C replace `fleet-graph` by `node <clone-dir>/bin/fleet-graph.js`; try it first with `npm run demo`.)
The repository root is found automatically from the current folder or the given path.

Then open `fleet-graph.html` from the output folder in any browser. Submodules that are not checked out show up as empty, dashed "NOT CHECKED OUT" perimeters.

Options: `-o/--out`, `-f/--formats json,svg,html`, `-n/--name`, `--gitrepo-name`, `-x/--exclude <glob>`,
`--fail-on-unresolved` (exit 2), `--fail-on-cycles` (exit 3), `-q`.  See `--help`.

## How dependencies are resolved

`dependsOn` entries are matched against every bundle's: `name` in fleet.yaml, `<gitrepo>-<name>`,
`<gitrepo>-<path-with-dashes>`, the path, and the folder name (case-insensitive fallback). Use `--gitrepo-name`
if the Fleet `GitRepo` resource has a different name than the repo. `selector` (`matchLabels` /
`matchExpressions`) entries match the `labels:` of other bundles. JSON edges read **`from` depends on `to`**.

## Viewer shortcuts

`/` search · `F` fit · `T` trace mode · `I` hide unlinked bundles · `M` minimap · `Esc` clear · click bundle to trace
upstream (gold) / downstream (cyan) · click a perimeter tab to zoom to the submodule · export SVG/PNG/JSON from the sidebar.

## CI

Ready-to-copy pipelines: `ci/github-actions.example.yml` and `ci/azure-pipelines.example.yml`. Both check out with
submodules, run `npx github:matteogazzadi/RancherFleetGraph` (option B above), publish the output as a build artifact and
fail on unresolved dependencies / cycles. Private submodules need a token on the checkout step.

## License

[MIT](LICENSE)
