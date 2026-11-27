// Styles of the answer frame (ADR 0048). The frame cannot load the app's CSS,
// so it carries its own: small, neutral, light and dark by data-theme. `color-scheme` must match the app's, or
// Chromium paints an opaque canvas behind a frame whose scheme differs from its embedder (white behind dark text).
export const FRAME_CSS = `
:root{color-scheme:light;--fg:#1f2328;--muted:#59636e;--line:#d1d9e0;--head:#f6f8fa;--accent:#3b5bdb;--accent-fg:#fff;--bg:transparent}
:root[data-theme=dark]{color-scheme:dark;--fg:#e6edf3;--muted:#9198a1;--line:#3d444d;--head:#151b23;--accent:#748ffc;--accent-fg:#0d1117}
html,body{margin:0;padding:0;background:var(--bg);color:var(--fg);font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
#answer{padding:2px}
.heading{font-size:14px;font-weight:600;margin:6px 0 4px}
.text{margin:4px 0}
.note{margin:2px 0;color:var(--muted);font-size:12px}
.table-wrap{overflow-x:auto;margin:6px 0}
table{border-collapse:collapse;width:100%;font-size:12px}
th,td{border:1px solid var(--line);padding:3px 6px;text-align:left;vertical-align:top}
th{background:var(--head);font-weight:600}
.chart{margin:6px 0}
.chart figcaption{font-weight:600;margin-bottom:4px}
.bar-row{display:flex;align-items:center;gap:6px;margin:2px 0}
.bar-label{flex:none;width:30%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar-track{flex:1;min-width:0}
.bar{display:block;height:12px;background:var(--accent);border-radius:3px;min-width:1px}
.bar-value{flex:none;color:var(--muted);font-variant-numeric:tabular-nums}
.choice{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:6px 0}
.choice-label{color:var(--muted);margin-right:4px}
.choice button{font:inherit;color:var(--fg);background:transparent;border:1px solid var(--line);border-radius:999px;padding:2px 10px;cursor:pointer}
.choice button.on{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.link{font:inherit;color:var(--accent);background:none;border:0;padding:0;text-decoration:underline;cursor:pointer;text-align:left}
button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
`;
