# Copilot instructions for fleet-graph

`fleet-graph` scans a git repository (and its submodules) for Rancher Fleet `fleet.yaml` files, resolves `dependsOn`
relations and emits `fleet-graph.json`, a static `fleet-graph.svg` and a self-contained interactive `fleet-graph.html`
(Star Trek LCARS look). It runs on Windows/Linux/macOS, locally or in GitHub Actions / Azure DevOps.

## Architecture (src/)
| File | Role |
|---|---|
| `scan.js` | Walks the repo, finds `fleet.yaml|yml`, parses `.gitmodules` recursively (nested submodules), reads submodule SHAs via git. |
| `graph.js` | Builds `{meta, clusters, nodes, edges, problems}`. Resolves `dependsOn` by name (several candidate spellings) and by label `selector`; creates ghost nodes for unresolved targets; Tarjan SCC for cycles. |
| `layout.js` | **Isomorphic** (Node + browser). Layered layout inside each cluster, shelf-packing of clusters. |
| `render.js` | **Isomorphic**. Produces the SVG string used both for the static `.svg` and inside the HTML viewer. |
| `viewer.html` | Template of the interactive page (vanilla JS, no external requests). `html.js` inlines data, `layout.js` and `render.js`. |
| `bin/fleet-graph.js` | CLI. Resolves the enclosing git repo root from cwd or a given path; clones git URLs. |

## Rules
- Node >= 18, CommonJS, **no new runtime dependencies** without a strong reason (`yaml` is the only one).
- `layout.js` and `render.js` must stay browser-compatible: ES5-style code, no `require`, no Node APIs, UMD wrapper kept.
- The HTML output must stay a single offline file: no CDN, no external fonts or scripts.
- Edge direction in JSON/graph: `from` **depends on** `to`. Rendering draws arrows dependency -> dependent (deploy order).
- Always use forward slashes for repo-relative paths (Windows support). Never assume a POSIX shell.
- Keep the LCARS look: black background, palette orange `#ff9900`, peach `#ffcc99`, purple `#cc99cc`, blue `#9999ff`, ice `#99ccff`,
  red `#ff5555` for errors, condensed uppercase letter-spaced type, pill/rounded shapes.
- The graph JSON shape is a public contract: add fields freely, do not rename or remove existing ones without noting it in the README.
- Respect `prefers-reduced-motion` in the viewer.

## Verify changes
```bash
npm test                 # test/run.js (assert based, builds a temp repo)
npm run demo             # regenerates out/demo from examples/demo-repo
```
Open `out/demo/fleet-graph.html` and check: no console errors, search (`/`), click-to-trace, perimeter click, SVG/PNG/JSON export.
Add a case to `test/run.js` for every new resolution rule or scan behaviour.

## Ideas for evolution
Nested perimeters for nested submodules; `--base-dir` scoping; Fleet `targetCustomizations`/`dependsOn` per target; diff between two refs
(highlight added/removed bundles and edges); Mermaid/DOT export; GitRepo `paths` awareness; better cross-cluster edge routing; HTML filters by namespace/label.
