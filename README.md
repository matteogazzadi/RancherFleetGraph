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

## Run it

Requires Node.js >= 18 and git (for the remote/SHA lookups; optional).

```bash
npm install
node bin/fleet-graph.js path\to\checkout -o out        # Windows / Linux / macOS
node bin/fleet-graph.js https://github.com/org/repo.git -o out   # clones with submodules
npm run demo                                           # sample repo in examples/demo-repo
```

Run it with no argument from anywhere inside a git repo (or pass any path inside one): the repository root is found automatically.

Then open `out/fleet-graph.html`. Make sure submodules are checked out first
(`git submodule update --init --recursive`) — otherwise they show up as empty, dashed "NOT CHECKED OUT" perimeters.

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

See `ci/github-actions.example.yml` and `ci/azure-pipelines.example.yml` (both check out with submodules and publish the
output as an artifact; they fail the build on unresolved dependencies / cycles).
