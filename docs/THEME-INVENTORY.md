# Instance theme inventory

Baseline: `06b0b9c`, before the theme conversion.

Run `python3 scripts/theme-inventory.py` for each raw colour occurrence,
with its file and line. Run it with `--summary` for counts by file.
[The baseline counts](THEME-INVENTORY.tsv) include 4,419 chrome candidates,
298 content colours and 22 graph palette candidates across 190 files.
These are lexical matches, including comments. They require review, not a
blanket replacement. The independent theme gate owns acceptance.

## Fixed content colours

| Source | Values to preserve |
|---|---|
| `web/src/tables/colors.ts` | Table option chips and swatches |
| `web/src/markdown/status.css`, `shared/status.ts` | Status badge fills and text |
| `web/src/editor/editor.css` | `--sotai-bg-*` cell fills and `--sotai-ed-callout*` |
| `web/src/markdown/markdown.css` | `.sotai-bg-*`, `.md-alert-*`, content highlights |
| `web/src/editor/copy-html.ts`, `shared/highlight.ts` | Clipboard and export content colours |
| `web/src/diagrams/boardStickyNotes.ts` | Board sticky-note palette |
| `web/src/diagrams/boardCollab.ts`, `web/src/editor/collab.ts` | Collaborator identities |
| `web/src/editor/remote-selections.ts`, `web/src/tables/collab/awareness.ts` | Collaborator selection colours |

A selector in a mixed file is the boundary. Its menus, borders and buttons
remain chrome. Content values can differ between light and dark modes;
they must stay the same between instance themes in the same mode.

The graph's user-defined group colours are content. Its default node palette,
edge colours, text and controls need review against the final gate contract.
The Microsoft sign-in mark is a third-party brand asset embedded in
`LoginScreen.tsx`. Its four raw fills are separate from instance branding.

## Chrome integration points

Tailwind 4 runs through `@tailwindcss/vite` in `web/vite.config.ts`.
`web/src/styles.css` declares the dark variant. The settings provider writes
`html[data-theme]` for explicit modes and removes it for system mode.
`diagrams/colorScheme.ts` uses the same rule for canvas consumers.

The editor and Markdown view have local CSS variables. The table grid maps
library variables in `web/src/tables/grid.css`. That file uses `.dark`,
which does not match the settings provider. The coordinator added this case
to T5 before implementation.

Other raw colours occur in the graph canvas, syntax highlighting, SVG icons,
PDF print styles and DOCX styles. DOCX also uses six-digit colour strings
without `#`; the inventory command does not classify those as CSS colours.

## Brand integration points

- `web/index.html`: title, favicon, description and theme colour.
- `web/src/i18n/index.ts` and the UI bundles: translated product references.
- `web/src/app/hooks.ts`: page titles.
- Login, first account, onboarding, header, public and shared page components.
- `server/pageMeta.ts`, `server/publicSiteMeta.ts`, `server/shareMeta.ts`:
  public titles, descriptions and Open Graph metadata.
- `server/auth/betterAuth.ts`: authentication application name.
- `server/mcp/metadata.ts` and `server/mcp.ts`: server name and instructions.
- `server/export/print.ts`, `server/export/pdf.ts`, `server/export/docx.ts`:
  generated document branding, font and chrome.
- `web/public/og/`: existing static Open Graph images.

The coordinator removed the email case in `06b0b9c`: the server has no mail
transport. Internal protocol names, storage keys and content identifiers
are not product display names.
