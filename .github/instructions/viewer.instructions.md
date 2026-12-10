---
applyTo: "src/viewer.html,src/layout.js,src/render.js"
---
- Code here runs in the browser: ES5-compatible JS, no modules, no network access, no build step.
- `layout.js`/`render.js` are shared with Node (UMD wrapper); do not use DOM or Node APIs in them.
- Preserve the LCARS style and keyboard shortcuts (`/`, F, T, I, M, Esc, ?). Update the in-page help and README when shortcuts change.
- Escape every value from the graph data before putting it into HTML/SVG strings (`FG.escapeXml`).
