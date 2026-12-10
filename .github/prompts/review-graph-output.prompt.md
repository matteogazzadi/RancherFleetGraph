---
mode: agent
description: Regenerate the demo output and check the viewer for regressions
---
Run `npm run demo`, then inspect `out/demo/fleet-graph.html` and `fleet-graph.svg` (use a headless browser if available).
Check: no console errors, no overlapping/clipped text in cluster tabs or node labels, edges attach to node sides,
search, click-to-trace and perimeter zoom work, exports work. List any regression and propose a fix.
