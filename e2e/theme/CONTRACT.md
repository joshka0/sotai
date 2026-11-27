# Instance theme gate contract

This is the deployment and browser contract for ADR 0013 and the amended
failure list. The gate imports no product module. The implementer does not
edit the gate. The app sends no email; T2 has no email check.

## Theme file

`THEME_FILE` selects an absolute JSON file at server startup. With no variable,
the app uses its neutral theme. Selection works at runtime in the built image.
Asset paths are relative to the JSON file. The gate mounts the whole directory.
The format has exactly these keys; unknown keys at any level are errors:

```json
{
  "name": "Test Atlas",
  "logo": "logo.svg",
  "darkLogo": "logo-dark.svg",
  "favicon": "favicon.svg",
  "font": { "family": "GateBrand", "file": "font.woff2" },
  "light": { "background": "#ffffff", "…": "all required tokens" },
  "dark": { "background": "#111111", "…": "all required tokens" },
  "og": { "background": "#ffffff", "foreground": "#111111" }
}
```

The ellipsis is explanatory, not a key. `font` and `darkLogo` are optional.
Without `font`, the default body stack stays in use. Without `darkLogo`, `logo`
is used in both modes. The gate supplies distinct SVG assets and a real WOFF2
font. The name is plain text. Replacement patterns `$&`, `` $` ``, `$'` and `$1`
remain literal in app and share titles, Open Graph values and page heads.
Public browser titles stay `page title · site name`, and public `og:site_name`
keeps the owner's site name, including on the site's own domain. On public
pages, T2 checks for case-sensitive whole words `Sotai` and `Sotai` only in
the browser title, `og:site_name`, `og:title` and `og:image:alt`. Descriptions
and other user-content fields are outside this leak check. The T2 public
cases require the same owner identity under both theme files: title
`Theme content sentinel · Theme specimens`, `og:site_name` equal to
`Theme specimens`, and fallback `og:image:alt` equal to `Theme specimens`.
The fallback image alt uses the owner's site name, not the instance brand.
T2 checks the instance brand in the footer when present. V3 checks literal
theme names on app and share pages; public pages are outside that case.
A changed name adds no markup. SVG scripts, event handlers, foreign markup
and external references cannot execute. Unsafe input can be rejected at startup.

Each light and dark palette has these 21 keys. Colours are `#RRGGBB`, except
`overlay`, which may also be `#RRGGBBAA`:

- `background`, `surface`, `surface-muted`, `foreground`, `muted`, `border`
- `accent`, `accent-foreground`, `accent-muted`
- `danger`, `danger-foreground`, `danger-muted`
- `warning`, `warning-foreground`, `warning-muted`
- `success`, `success-foreground`, `success-muted`
- `selection`, `focus`, `overlay`

The server refuses invalid JSON, absent required keys, unknown keys, invalid
colours and missing assets before it listens. The error names the field or file.
Contrast errors name both tokens and the numeric ratio. Text pairs need 4.5:1:
`foreground`, `muted`, `accent`, `danger`, `warning` and `success` on each
surface (`background`, `surface`, `surface-muted`), `accent-foreground` on
`accent`, each state foreground on
its state colour, each state colour on its muted background, `accent` on
`accent-muted`, and `foreground` on `selection`. `border` and `focus` need
3:1 against each surface. These limits also cover large text.

## Browser observations

The active palette is exposed on `:root` as `--theme-<key>`. The values must
match the selected file and current mode. UI chrome uses this palette and the derived colours below.
`html[data-theme="light"]` and `html[data-theme="dark"]` override the system
preference. With no explicit choice, system preference selects the palette.
The existing personal settings and `sotai:theme` storage keep this behavior.
The table grid must follow these attributes without adding a `.dark` class.

The gate normalizes colours in Chromium. A sampled colour passes when it equals
a token value of the active palette or a derived colour (next section). It samples visible text, backgrounds,
painted borders, SVG fill/stroke, outlines and focus-ring shadow colours.
SVG fill and stroke are sampled on `path`, `circle`, `rect`, `polygon`,
`polyline`, `line`, `ellipse`, `text` and `use`, not on `svg` or `g` containers.
The sampler waits for running transitions and animations before it reads
colours, with a five-second limit inside the existing invocation budget.
Fully transparent paint is ignored. User content below is excluded.

## Derived chrome colours

The theme file keeps 21 keys. The UI kit may compute in-between shades from
them. A sampled chrome colour passes if it equals one of the 21 `--theme-*`
values or a colour from the closed list below, resolved for the active theme
and mode. Alpha must match exactly. T1 and T5 use this rule.

The only source of derived colours is the list of custom properties that
`web/src/theme/kit.css` declares on `:root`:

- Surfaces: `--kit-page`, `--kit-panel`, `--kit-dialog`, `--kit-band`, `--kit-well`
- Edges: `--kit-edge`, `--kit-edge-control`
- Buttons: `--kit-secondary`, `--kit-secondary-hover`, `--kit-primary-hover`,
  `--kit-disabled-bg`, `--kit-disabled-fg`
- Danger fill: `--kit-danger-fill`, `--kit-danger-fill-hover`,
  `--kit-danger-fill-foreground`, `--kit-danger-fill-edge`
- Shadows (the colours inside the shadow): `--kit-shadow-panel`,
  `--kit-shadow-dialog`, `--kit-shadow-well`, `--kit-primary-glow`

`web/src/theme/heroui.css` adds no derivation. Each variable there is a plain
alias of a `--theme-*` or listed `--kit-*` variable, so its colour is already
accepted. The list lives in `e2e/theme/derivations.ts`. A new derivation needs
a change to this contract, that file and ADR 0023.

The gate checks the list in the page, for each theme and mode:

1. It reads every declaration of each listed property from the live CSSOM
   (any selector, `@supports`, `@layer` or `@media` block, and inline style on
   `html` and `body`).
2. A declaration may use only `var(--theme-<key>)` for the 21 keys, other listed
   `--kit-*` names, `color-mix()`, `light-dark()`, `oklch(from ...)`, colour
   space keywords, `transparent`, numbers and lengths. The build adds the
   `--lightningcss-light` and `--lightningcss-dark` switch variables; the gate
   accepts those two. Anything else fails: another variable, a hex or `rgb()`
   literal, a named colour, `currentcolor`, `oklch()` or `oklab()` without
   `from`. A failing declaration is reported as `derivation --kit-x (...)` and
   its colour is not accepted.
3. It resolves each clean property on a probe element under the current mode
   and normalizes the colours, as it does for tokens.

A colour that equals a derived value passes, as for tokens: the gate compares
values, not intent. These still fail T1 and T5:

- A hard-coded colour, in a stylesheet, an inline style or an SVG attribute.
- A HeroUI default that no mapping turns into a token or a listed derivation,
  for example `--field-border-focus` and `--danger-soft-foreground`.
- A `color-mix()` or `oklch(from ...)` written outside the listed properties:
  in another stylesheet, in a Tailwind arbitrary value, or one that reads
  `currentcolor` or any other variable.
- A listed derivation whose declaration breaks step 2.
- A colour whose alpha differs from the derived value by one 8-bit step.

T1 opens this fixed screen list in both modes under both generated files:

| Screen | Required observations |
|---|---|
| Sign-in `/` without a session | Form, controls, focused input, links |
| First account form | Form after **Create the first account** |
| First-run start screen `/` | Instance admin, no space exists; `[data-testid="start-screen"]` content and controls |
| Text page `/s/:space/p/:id` | Header, sidebar, reading content, links |
| Text editor on that page | Editor toolbar and focused editor |
| User menu | Open **User menu** |
| Personal settings | Open **Settings** dialog |
| Failed settings mutation | Real error toast after an empty name submission |
| Table page `/s/:space/p/:id` | Toolbar, grid header, cell and border |
| Board page `/s/:space/p/:id` | Board toolbar; shapes are content |
| Access administration `/admin/access` | Lists and controls |
| Published page `/public/:space/p/:id` | Anonymous public chrome |
| Shared page `/share/:token` | Anonymous share chrome |

Sign-in and the first-account form are sampled before sign-up. The first-run
start screen is sampled after the bootstrap admin signs up, before any space
is created. The gate checks that the instance has no spaces before and after
this sample. T1 and T2 use these saved observations in both modes under both
files. A missing start screen is PREREQUISITE-RED for those cases.

T2 checks each named brand location, including the first-run start screen,
rendered PDF text, DOCX text
and metadata, real MCP initialize instructions, and HTML Open Graph tags.
T3 fetches visible logo bytes from the text-page header and favicon bytes,
and compares them to the generated assets. T3 also compares the visible logo
bytes saved with each first-run start-screen sample. V3 uses the text-page
header for its logo injection check. T4 checks the computed body font and a
loaded FontFace, not just a
font-family declaration. C2 compares semantic export content; timestamps and
brand metadata are not content.

## Fixed content palette allow list

R5 scans production TS, TSX, JS, JSX, CSS and HTML in `web/`, plus
`shared/status.ts` and these server-rendered chrome modules: `server/index.ts`,
`server/pageMeta.ts`, `server/shareMeta.ts`, `server/publicSiteMeta.ts`,
`server/publicSiteRoutes.ts`, `server/publicRoutes.ts`,
`server/export/print.ts`, `server/export/docx.ts`, `server/export/pdf.ts`
and `server/export/pele.ts`. `web/index.html` is also scanned. Tests, snapshots, fixtures and build output are outside UI source.
It reports each raw Tailwind colour utility and hex colour with file and line.
Named `white` and `black` utilities, opacity and state variants are included.
Theme definitions may contain colours only in `themes/**/*.json` and
`web/src/theme/tokens.css`. The gate's generated files are outside UI source.
No entire UI component is exempt. These are the only content exceptions:

| Content | Exact file | Allowed selector or declaration |
|---|---|---|
| Table chips and swatches | `web/src/tables/colors.ts` | `CHIP_CLASS`, `SWATCH_CLASS` records only |
| Status badges and swatches | `web/src/markdown/status.css` | `.sotai-status`, `.sotai-status--*` rules, including dark variants |
| Cell backgrounds and highlights | `web/src/markdown/markdown.css` | `.sotai-bg-*`, `mark`, `mark.sotai-hl-*` rules under `.sotai-markdown`, including dark variants |
| Callouts in reading mode | `web/src/markdown/markdown.css` | `.md-alert` rules: `--alert-*` declarations only |
| Callouts in editor | `web/src/editor/editor.css` | `.cm-md-callout-*` rules: `--sotai-ed-callout`, `--sotai-ed-callout-bg` only |
| Board note colours | `web/src/diagrams/boardStickyNotes.ts` | `STICKY_NOTE_COLORS` record only |
| Collaborator colours | `web/src/editor/collab.ts` | `PALETTE` declaration only |
| Editor cell backgrounds | `web/src/editor/editor.css` | `--sotai-bg-*` declarations only, including dark variants |
| Shared status colours | `shared/status.ts` | `STATUS_PALETTE` record only |
| Clipboard cell colours | `web/src/editor/copy-html.ts` | `CELL_BG` or the existing `HIGHLIGHT_FILL` record only |
| Board collaborator colours | `web/src/diagrams/boardCollab.ts` | `PALETTE` and `FALLBACK_USER` declarations only |
| Default selection presence | `web/src/editor/remote-selections.ts` | `DEFAULT_COLOR` declaration only |
| Table presence fallback | `web/src/tables/collab/awareness.ts` | `FALLBACK_USER` declaration only |
| Graph data and group colours | `web/src/app/graph/graphModel.ts` | `PALETTE`, `KIND_COLOR` (currently `KIND_COLORS`), `NEUTRAL`, `OTHER_SPACE_COLOR` declarations only |
| Frozen board export background | `web/src/diagrams/BoardCanvas.tsx` | The `viewBackgroundColor: '#ffffff'` property in `buildExportOptions` (currently `exportAppState`) only |
| SVG bitmap conversion canvas | `server/export/pdf.ts` | Only `background:#fff` in the `html,body` rule of the `html` wrapper in `rasterizeSvg` |

| Print content colours | `server/export/print.ts` | `.sotai-status*`, `.sotai-bg-*`, `mark.sotai-hl-*`, `mark` and `.md-alert*` rules for fixed status, cell, highlight and callout colours only |
| DOCX content colours | `server/export/docx.ts` | `CELL_BG`, `HIGHLIGHT`, `CALLOUT_COLORS` records, and status shading from `STATUS_PALETTE` only |

The Microsoft sign-in mark retains its official colours in a static SVG asset.
That asset is outside UI source and is not themed. Inline colours in the sign-in
component still fail R5. All listed content colours stay fixed under C1 and C2.


Graph edges, graph text, graph controls and board selection outlines remain
themed. `GraphControls` persists the selected `PALETTE` entry as content data;
that does not exempt the rest of the controls.

These import and conversion modules produce content, not UI chrome. Their
colour maps are outside R5: `server/confluenceImport.ts`,
`server/confluenceImportHelpers.ts`, `server/confluenceImportTarget.ts`,
`server/confluenceWhiteboard.ts`, `server/confluenceWhiteboardMetrics.ts`,
`server/confluenceMap.ts`, `server/boardSketch.ts`, `server/boardOps.ts`.
Test fixture and case directories are also excluded. Other server modules
outside the named chrome list do not render UI chrome and are not scanned.

T1 excludes `.sotai-status`, `.sotai-bg-*`, `mark`, `.md-alert`,
`.cm-md-callout*`, table choice chips, board drawing canvases and presence
markers. C1 compares the same content colours across themes within each mode.
The surrounding toolbar, popover, grid and presence-label text remain chrome.

## Run and evidence

`npm run gate:theme` selects T1–T5, V1–V3 and C1–C2. Its budget is 20 minutes.
`npm run gate:theme -- --regressions` selects R1–R5. Its budget is 60 minutes.
`--only=T5` (or a comma-separated list) selects items in the chosen mode.
Ports 5198 (app), 5798 (Postgres), 6698 (Redis) and 5998 (MinIO) are private
to this gate. A busy port or an existing `.env` or `data/` stops setup.
The gate never stops a port owner. Each run removes its processes, containers,
volumes, network, generated themes and data. It keeps sanitized receipts,
screenshots, browser action receipts and the source snapshot in ignored `artifacts/`.

`PASS` means every assertion in the case passed. `RED` is a product assertion
failure. `PREREQUISITE-RED` means a product prerequisite blocks an observation.
`HARNESS_ERROR` is a gate or infrastructure failure. `BUDGET` is unfinished.
None of the latter four counts as a pass. `report.md` lists all selected cases.
R3 uses baseline `8f2ae7490e49935f7ba22907febf6c4f6e5bd1e1` and retains the
full changed-test patch. Changed existing checks require independent review;
a source grep cannot approve weaker assertions. R1 runs the five gates named
in the failure list, once each. R4 runs a built image with the default theme
and a mounted custom theme on separate fresh databases.
