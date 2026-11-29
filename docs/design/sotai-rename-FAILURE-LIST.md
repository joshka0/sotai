# Folio to Sotai rename: failure list

This list is the contract for the tests of phases 2 and 3 of the rename. An
independent author writes the tests from it. Each item is a way the rename can
fail. The test must fail if that failure happens.

## Contract

| Unit | Export |
|---|---|
| `shared/legacyMarkers.pure.ts` | `rewriteLegacyMarkers(text: string): string` |
| `server/sotaiDataMigration.ts` | `migrateStoredMarkers(): Promise<{ rows: number; changed: number }>` |
| `db/migrations/077_sotai_notify_names.sql` | Renames the two notify functions and channels |
| `web/src/app/legacyStorage.ts` | `moveLegacyStorage(storage: Storage): void` |

`migrateStoredMarkers` no longer runs at server start (see "Old markers stay in
stored text"). When it ran, after `runMigrations`, it recorded the row
`data:sotai-markers` in `schema_migrations`.

## Stored markers

Old form to new form:

- Frontmatter `folio: table` and `folio: form` to `sotai: table` and `sotai: form`.
- `<!-- folio:table:begin -->` and `<!-- folio:table:end -->` to `sotai`.
- `<!-- folio-id: X -->`, `folio-order`, `folio-title`, `folio-icon` to `sotai`.
- `[//]: # (folio-table: bg=x; w=y)` to `sotai-table`.
- In a raw HTML tag: class `folio-bg-*`, `folio-status*`, `folio-hl*`, and the
  attribute `data-folio-raw-table`, to `sotai`.

## Rewriter

| Id | Failure |
|---|---|
| W1 | An old marker in the list above stays in its old form. |
| W2 | Text in a fenced code block changes (backtick fence, tilde fence, unclosed fence). |
| W3 | Text in inline code changes. |
| W4 | Prose changes: "folio-table", "my folio: table", or "a Folio page". |
| W5 | `.folio/`, `folio_pat_abc`, `FOLIO_SECRET`, `portfolio` or `effect-folio` changes. |
| W6 | `folio: other` in frontmatter changes. Only `table` and `form` are markers. |
| W7 | `folio: table` outside the leading frontmatter block changes. |
| W8 | A marker comment that is not alone on its line changes. |
| W9 | A second run changes the output of the first run. |
| W10 | CRLF line endings change, or an empty string throws. |
| W11 | Text between raw HTML tags changes: `<span>folio-status</span>`. |

## Readers

| Id | Failure |
|---|---|
| R1 | A data table file with old markers does not parse, or parses unlike its new form. |
| R2 | A form file with old markers does not parse, or parses unlike its new form. |
| R3 | A board file with old `folio-*` header lines does not load. |
| R4 | An old table attribute line loses the table background or width. |
| R5 | A writer emits an old marker. |

## Old markers stay in stored text

Decided by the owner on 2026-11-18: the server does not rewrite stored data.
Pages keep their old markers. Readers already accept them, and writers of tables,
forms and boards emit the new ones. The D items below describe a migration that
no longer runs at start.

An old HTML class in stored text has no style, because the style sheets name only
`sotai-*`. Rendering therefore adds the `sotai-` form of each `folio-` class and
keeps the old one. A custom style sheet stays as stored, and its old selectors are
rewritten when it is served, so they also reach generated content.

| Unit | Export |
|---|---|
| `shared/legacyMarkerClasses.ts` | `rehypeLegacyMarkerClasses`, a rehype plugin |
| `web/src/markdown/pipeline.ts` | Uses it in `renderMarkdownToHtml` |
| `server/export/print.ts` | Uses it in `markdownToHtml` |

Tests go through `renderMarkdownToHtml` and `markdownToHtml`, not the plugin.

| Id | Failure |
|---|---|
| LR1 | A server start changes a stored page, version, snapshot, `rev`, `indexed_rev` or appearance setting, or records `data:sotai-markers` or any other marker step. |
| LR2 | A rendered element with an old class lacks its `sotai-` class: `folio-status`, `folio-status--green`, `folio-bg-blue` and `folio-hl-yellow`, on `span`, `td` and `mark`. |
| LR3 | The old class is missing from the rendered element. |
| LR4 | An element that has both forms gets a class twice. |
| LR5 | Another class changes: `portfolio-x`, `myfolio-x`, `folio`, or a class in another case. |
| LR6 | Text changes: `folio-status` in prose, or a tag shown in inline or fenced code. |
| LR7 | The print output fails LR2 to LR6, also after the print sanitizer. |
| LR8 | A raw HTML table cell with an old class loses its background in the reading view. |
| LR9 | A raw HTML block with an old class is unstyled in the live editor. Check it in a real browser. |
| LR10 | Editing and saving a document changes an old class that the person did not edit. |
| LR11 | After a save, an old table or form cannot be read, or its file holds both `folio:` and `sotai:`, or it loses a property of its own. Cover a table edit, a table room save, a form save and a page copy. |
| LR12 | An old table or form shows `folio` as a page property, in the panel or the index, or a property save breaks the page. A person's own `folio: 5` property stays a property. A property whose name only starts with `sotai:`, such as `sotai:review`, leaves an old table or form readable. |
| LR14 | Saving a property named `folio` on an old table or form overwrites its `folio: table` or `folio: form` marker. The save must be refused, and the page stays readable. |
| LR15 | A current table or form with a property `folio: table` or `folio: form`, or a file that holds both `sotai:` and `folio:`, cannot be read, hides that property, or loses its own properties in a room save. |
| LR13 | An old selector in `site.css` or `export.css`, such as `.folio-status` or `[data-folio-site-part="header"]`, does not reach generated content when served. The stored setting changes. |

Not covered: an old selector written with a CSS escape, a `[class~="folio-x"]` or `[class*=folio-x]` selector, a rule
after an unquoted `url()` that holds an apostrophe, and a `[data-folio-*]` selector for an attribute in stored raw HTML.
Such a rule may stop matching.

## Data migration

| Id | Failure |
|---|---|
| D1 | A `page_content.body` or `properties` value keeps an old marker. |
| D2 | A `page_versions.body` or `properties` value keeps an old marker. |
| D3 | A Yjs snapshot text differs from its rewritten body, so old text can return. |
| D4 | A null `ydoc` becomes non-null. |
| D5 | Text quoted in a user's code block or prose changes in any store. |
| D6 | A second run changes a row, or runs after `data:sotai-markers` exists. |
| D7 | A page with no old marker gets a new version, a new `updated_at`, or a new snapshot. |
| D8 | The migration adds a page version or a change history row for any page. |
| D9 | A failure in the middle leaves the marker row written, or a body changed without its snapshot. |
| D10 | Two servers that start together both rewrite, or one fails. |
| D11 | An old client update, applied to the migrated snapshot, duplicates the page text. |
| D12 | A table page's Yjs `head` or `tail` text keeps an old marker. |
| D13 | A page in the trash keeps an old marker and cannot be restored. |
| D14 | The search index or page links differ after the migration. |

## Notify channels

| Id | Failure |
|---|---|
| N1 | A page tree change does not reach the listener on `sotai_tree_changed`. |
| N2 | A property change does not reach the listener on `sotai_page_properties`. |
| N3 | An old function `folio_notify_*` still exists after migration 077. |

## Browser storage

| Id | Failure |
|---|---|
| B1 | A `folio:` or `folio.` key is not moved to its `sotai` form. |
| B2 | An existing `sotai` value is overwritten by an old value. |
| B3 | A key with another prefix changes. |
| B4 | A storage that throws crashes the app start. |
| B5 | A saved form or table draft is lost. |

## Names that change and names that stay

| Id | Failure |
|---|---|
| K1 | The MCP tool list has a `folio_*` tool, or an integration or skill calls one. |
| K2 | A token that starts with `folio_pat_` stops working. |
| K3 | `.folio/` settings stop loading. |
| K4 | A `FOLIO_*` setting stops working. |
| K5 | A token with scope `Folio.Read` or `Folio.Write` is refused. |
| K6 | A request with the old session cookie gets a server error, not a sign-in. |
| K7 | Offline data under IndexedDB `folio-offline` or `folio-y-*` is not found. |
| K8 | `scripts/rename-sotai.py` changes a file on a second run. |

## Current main extension (2026-11-12)

These items extend the contract to main at `33051717`. The independent author
must derive checks from the public outcomes below. Do not weaken old checks.
The owner-stamped offline API supersedes K7's unowned-page fixture; the name
must remain readable with its existing owner checks. No service gate runs in
the dev-box sandbox. Return service tests for the Linux dev workspace and list their commands.

| Id | Failure |
|---|---|
| M1 | Any registered external MCP tool lacks the `sotai_` prefix, or the old name remains callable. This includes `share_node`, `list_my_tasks`, attachment transfer, search/fetch, boards, forms, properties, graph and page tools. Existing `sotai_table_*` names get no second prefix. `resolve_folio_url` becomes `sotai_resolve_url`. |
| M2 | The write-rate-limit set or assistant MCP-only/public-site exclusions no longer match the renamed tools. Sharing and transfer stay unavailable to assistant runs. Ask still has no writes. |
| M3 | Current integrations, skills, MCP instructions, schemas or tool calls in gates use the old tool names. Specifically exercise share-node A39-A44/P1-P6, integration-health H23 and audiences AU07 with the new names. Keep npm gate names, case IDs and REST paths unchanged. |
| M4 | An affected dated ADR is rewritten rather than retaining its text and gaining a one-line dated note with the new MCP names. |
| B6 | A current pre-rename local/session storage key (including principal/session retirement, recents, sidebar, stale-chunk, Foldkit preferences and draft keys) becomes unreadable, is overwritten by a legacy value, or is deleted before the new write succeeds. Unrelated keys stay untouched. |
| B7 | Existing owner-stamped `folio-y2:` Yjs updates become unreadable after the rename, a different owner loads them, or unowned `folio-y-*` updates are automatically loaded or sent. Preserve offline database names until a separate approved migration can move unsynced data safely. |
| F1 | Foldkit navigation, unauthorized events, route state, shell selectors or report attributes mix old/new brand names across their producer and consumer. Current UI labels and all interface bundles use Sotai, except allowed configuration and upstream names. |
| D15 | Stored `space_settings` CSS/templates keep old CSS classes or data attributes after the data step. Transform only supported product markup, not prose or code. |
| D16 | Retained trash-file text with product markers cannot be read after restore, or binary content is treated as text. |
| D17 | The new notify migration loses trigger behavior added since the source branch, or changes an already shipped SQL migration. |
| D18 | Stored assistant tool names in message steps/history are confused with current executable tool names. Historical user content stays data; history does not become an instruction or live tool call. |
| C1 | A codemod second `--apply` run changes content, paths or the Git diff; its dry run differs from its apply run. |
| C2 | The remaining-hit audit accepts an unexplained hit, or allowances hide arbitrary current product code. Every allowed entry names a domain reason; historical receipts, dated ADRs, old migration inputs, legacy fixtures, pinned proofs, upstream identifiers and retained offline databases are distinct reasons. |
| C3 | The live chart changes its immutable Deployment component selector from `folio`, or points at a renamed upstream-owned image/repository/domain. |
