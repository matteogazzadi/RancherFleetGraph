---
mode: agent
description: Implement a new fleet-graph feature following the repo conventions
---
Implement the following feature in this repository: ${input:feature:Describe the feature}

Follow `.github/copilot-instructions.md`. Steps:
1. Identify which of `scan.js`, `graph.js`, `layout.js`, `render.js`, `viewer.html`, `bin/fleet-graph.js` are affected.
2. Make the smallest coherent change; keep the JSON contract backwards compatible.
3. Add or extend a test in `test/run.js`, and extend `examples/demo-repo` if the feature needs sample data.
4. Run `npm test` and `npm run demo`; summarise what you verified.
5. Update `README.md` (options, shortcuts, behaviour) when user-visible.
