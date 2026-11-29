# Instance theme: failure list

This list is the contract for ADR 0013. A separate gate author turns it into `gate:theme`. The implementer never edits the gate.

The gate builds and starts the real app with two theme files it generates itself (a neutral theme and a test brand with clearly different colours, name, logo and font), and drives it in a real browser (Playwright, Chromium) in light and dark mode. Each item is a failure. The gate passes when none happens.

## Theme applies everywhere

| Id | Failure |
|---|---|
| T1 | A screen shows a colour that does not come from the active theme's tokens. Check by sampling computed colours of UI chrome (backgrounds, text, borders, buttons, focus rings, links, menus, dialogs, toasts, sidebar, editor toolbar, table grid chrome, board toolbar) on a fixed list of screens, in light and dark, under both themes: every sampled colour must equal a token value of the active theme or a derived colour from the closed list in `CONTRACT.md` ("Derived chrome colours"): kit custom properties built only from `--theme-*` variables, recomputed in the page for each theme and mode, with exact alpha. A hard-coded colour, an unmapped HeroUI default or a derivation that reads any other variable fails. |
| T2 | The product name of the test brand is missing, or the default name appears, on any of: browser title, sign-in page, first-run page, header, Open Graph tags, public site and share pages, PDF and DOCX exports, MCP server instructions. |
| T3 | The logo or favicon of the test brand does not appear where the default one would, in light and dark (dark logo when given). |
| T4 | The theme font is not the computed font of body text when the theme sets one. A theme without a font keeps the default stack. |
| T5 | Dark mode, system mode and an explicit light or dark choice stop working, or a dark screen uses colours of the light theme (tokens or derived colours). |

## Theme validation

| Id | Failure |
|---|---|
| V1 | The server starts with an invalid theme (missing required token, bad colour value, missing logo file, unknown key) instead of refusing with an error that names the problem. |
| V2 | The server starts with a theme whose token pairs fail WCAG AA contrast (4.5:1 for text, 3:1 for large text and UI borders) instead of refusing with the failing pair and its ratio. |
| V3 | A theme file can inject script or markup into the page (through the name, a token value or the logo). |

## Unchanged content

| Id | Failure |
|---|---|
| C1 | User-chosen content colours (table cell and status colours, board element colours, callout types) change when the theme changes. |
| C2 | A page body, table, board, attachment or export content differs between the two themes other than theme chrome. |

## No regression

| Id | Failure |
|---|---|
| R1 | An existing gate fails: `gate:ocr` content, `gate:content-layer23` content, `gate:authz-http`, `gate:offline-ids`, the sign-in gate. |
| R2 | `npm test` has a failure. |
| R3 | A test is deleted, skipped, loosened, or given a longer timeout. |
| R4 | The Docker image does not build, or `deploy/smoke.mjs` fails with the default theme and with a mounted custom theme. |
| R5 | The source still contains a raw Tailwind palette class or a hex colour in UI chrome outside the theme files and the user content palette (report a list; the gate fails on any entry). |

## Budget

One gate invocation within 20 minutes, plus `-- --regressions` within 60 minutes.

## Amendment 2026-10-26 (coordinator)

- T2: the app sends no email (no mail transport exists in `server/`), so T2 has no email check.
- T5: `web/src/tables/grid.css` styles dark mode with `.dark`, while the settings set `html[data-theme]`. The gate includes a case that opens a table in explicit dark mode and fails while the grid stays light.
- Token roles for `CONTRACT.md` (implementer's proposal, accepted): background, surface, surface-muted, foreground, muted, border, accent, accent-foreground, accent-muted, danger, warning, success (each with a foreground and a muted background), selection, focus, overlay.
- The fixed user content palette excluded from T1 and R5: table chips, status badges, cell backgrounds, callouts, board notes and collaborator (presence) colours. `CONTRACT.md` lists the exact files and selectors.
