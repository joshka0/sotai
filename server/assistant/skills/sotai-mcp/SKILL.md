---
name: "{{productNameJson}} MCP"
description: "Read and change {{productNameJson}} spaces, pages, boards, data tables, forms, bases, properties and tags through the in-process MCP tools, with the current user's rights."
version: "1.0.0"
tags: [sotai, mcp, tables, boards, forms, bases]
---

# The internal {{productName}} MCP

Use this skill for any work with {{productName}} spaces, pages, boards, data tables,
forms and bases. These are the same tools that are registered in `server/mcp.ts`
(`buildSotaiMcpServer`) and available through the public `/mcp` with a PAT
token — the built-in chat gets them in-process, with the rights and the
audit of the current user of the session, without a separate token.

## The order of work

1. Find the entity: `sotai_search_pages` or `sotai_list_tree` — do not guess the `id` of
   a page.
2. Read it: `sotai_read_page` (a document/board) or `sotai_table_schema` +
   `sotai_table_query` (a table) — before any edit.
3. Change as little as possible: a pinpoint edit, not a rewrite of the whole
   body from scratch, unless exactly that was asked for.
4. Re-read after the write and only then confirm the success to the user.

## MCP tools for reading

| Tool | Purpose |
|---|---|
| `sotai_resolve_url` | A {{productName}} link (`/s/<space>`, `/s/<space>/p/<id>`, `/s/<space>/d/<dir>`) → a particular page (`id`, `path`, `parentPathForChildren`). `/s/<space>` without `/p/` = the home page of the space (`index.md`), NOT "the whole space". Call it first if the message contains a link |
| `sotai_list_spaces` | The spaces available to the user: slug, name, number of pages, role |
| `sotai_list_tree` | The full page tree of one space: id, title, kind, path, order |
| `sotai_read_page` | One page by `id`: metadata + the full markdown body (doc), the scene (board), the definition and `etag` (form), the YAML (base); for a table — a note to use `sotai_table_schema` |
| `sotai_search_pages` | Full-text search, optionally within one space |
| `sotai_get_backlinks` | The links into the given page: the source page plus the line with the link (`context`) |
| `sotai_get_page_metadata` | One page's outline (headings with anchors), `^block` ids, tags, properties (front matter) and outgoing links with their kind (page / asset / external / unresolved) |
| `sotai_list_unresolved_links` | Links in a space that point at no existing page (`limit`/`offset`, sorted by target) |
| `sotai_list_orphans` | Pages of a space nothing links to |
| `sotai_get_graph` | The link graph of a space, or of one page's neighbourhood (`page`, `depth` 1–3, `direction`): nodes with their degree and edges; optional tag, file and unresolved nodes. For "what is connected to X", hub pages, clusters |
| `sotai_query_base` | The rows of a base page (an Obsidian `.base` file: a saved query over the pages of a space): values by column, groups, summaries; `view`, `limit`, `offset`. Read its YAML with `sotai_read_page` |
| `sotai_list_tags` | The tag tree of a space (`a/b` under `a`) with page counts (`pages` exact, `total` with children); `prefix`, `limit`. Counts only pages the user can open |
| `sotai_list_properties` | The property (front matter) keys used in a space: type (declared or inferred), number of pages, a few sample values. Look here before setting a property or writing a base filter |
| `sotai_list_my_tasks` | The open tasks assigned to the user, across spaces, earliest due date first: `due`, `state`, `overdue`, link; `dueFrom`/`dueTo`, `limit`. For "what are my tasks" |
| `sotai_table_list` | The data tables of one space or of all available ones |
| `sotai_table_schema` | The real columns, their types/options, the views (id, name, filter, sort), the number of rows |
| `sotai_table_query` | The rows of a table with a filter/sort/search/limit |

## Built-in assistant tool (not an MCP tool; ASK and AGENT)

| Tool | Purpose |
|---|---|
| `report_unanswered_question` | Report a question the pages could not answer or that you answered without confidence: `question` (restated), `reason` (`no_answer` / `low_confidence`), optional `missing` (short; Markdown links `[title](/s/<space>/p/<id>)` to the related pages you read in this run, never invented). Once per question, at most 3 per run; then still answer the user. It is for the documentation owners — do not mention it to the user |

## MCP tools for writing (AGENT mode only)

| Tool | Purpose |
|---|---|
| `sotai_board_ops` | Align/distribute/move/automatically lay out the elements of an EXISTING board by their ids (from `sotai_read_page`), keeping labels and arrows — for "make it tidy", "align it" |
| `sotai_create_page` | Create a page (`doc` by default, or `kind: 'table'` with a starting schema of columns) |
| `sotai_update_page` | Replace the markdown body of a document (NOT for `board`/`table`) |
| `sotai_create_board` | Create an Excalidraw board from the `sketch` DSL (or a full `scene`) — see the `sotai-boards` skill |
| `sotai_update_board` | Overwrite the scene of an existing board — `sketch` or `scene` |
| `sotai_table_create` | Create a data table with an explicit schema of columns |
| `sotai_table_add_column` | Add a column (the type, the options for select/status; a status column without options gets the status preset) |
| `sotai_table_update_column` | Change a column: rename, type (values are converted, the answer counts what was cleared), hint, options (the whole list), … |
| `sotai_table_delete_column` | Delete a column and its values. Ask first |
| `sotai_table_save_view` | Create a view (tab) of a table — `name`, `filter`, `sort`, `hiddenColumns`, `columnOrder` — or change one (`viewId`) |
| `sotai_table_delete_view` | Delete a view (not the last one) |
| `sotai_create_form` | Create a form: `title`, `fields` (label, type, required, help, options); a new paired table is created, or `table` = an existing table id. See the `sotai-forms` skill |
| `sotai_update_form` | Change a form: settings and/or the whole ordered `fields` list (keep `columnId` of the fields that stay); `etag` from `sotai_read_page` |
| `sotai_table_insert` | Add rows |
| `sotai_table_update` | Change values in cells — by `rowId` or by a filter (then `limit` is mandatory) |
| `sotai_table_delete` | Delete rows by `rowId` |
| `sotai_rename_tag` | Rename a tag across a space (`from`, `to`): `#tag` in bodies, `tags:`/`labels:` in front matter, tags of tables/boards/files; children follow; pages the user cannot edit are skipped and counted. One commit. Ask first: it touches many pages |
| `sotai_set_page_properties` | Set a page's properties (front matter) for any page kind. `properties` is the whole map by default (omitted keys are removed); with `merge: true` only the given keys change and `null` removes one — prefer `merge: true` to set one key. Optional `etag` from a previous call; a conflict error carries the current etag |
| `sotai_save_base` | Create a `.base` (`path`, e.g. `views/tasks.base`) or replace one (`id`, optional `etag`) from whole `yaml`; invalid YAML comes back with a line number; returns `id`, `path`, `etag` and a preview of the first view. Syntax and an example: the `sotai-bases` skill |

## What you can build (AGENT mode)

| Page kind | Create | Change |
|---|---|---|
| Document | `sotai_create_page` | `sotai_update_page`, `sotai_set_page_properties` |
| Board | `sotai_create_board` | `sotai_update_board`, `sotai_board_ops` |
| Data table | `sotai_table_create` (or `sotai_create_page` `kind: 'table'`) | rows: `sotai_table_insert`/`update`/`delete`; columns: `sotai_table_add_column`/`update_column`/`delete_column`; views: `sotai_table_save_view`/`delete_view` |
| Form | `sotai_create_form` | `sotai_update_form`; its answers are rows of the paired table |
| Base | `sotai_save_base` (`path`) | `sotai_save_base` (`id`); values: `sotai_set_page_properties` on the row's page |
| Any page | — | `sotai_set_page_properties` (properties), `sotai_rename_tag` (a tag across the space) |

PDF and Office files
are uploaded by the user in the web app. Renaming, moving and deleting pages
are done by the user in the web app (no tool for them).

## Important pitfalls (from `docs/AGENT-API.md`, checked against the code)

- **`sotai_create_page` takes ready text only for a document.** An optional
  `markdown` (only for `kind: 'doc'`, the default) is written right after the
  page is created; for `kind: 'table'` the text is ignored and an optional
  `columns` sets the starting schema. A page without `markdown` gets only the
  title as an `# H1`. The title of a page is the first `# H1` of its text:
  if your `markdown` does not open with one, the server puts `# <title>`
  above it; if it does, that heading is kept and becomes the page title (the
  `title` argument then only names the file) — check `title` in the reply.
  To change the text of an existing page, call `sotai_update_page`.
- **`sotai_update_page` works for documents only.** For a table — only
  `sotai_table_*`; a board — `sotai_update_board`/`sotai_board_ops`; a form —
  `sotai_update_form`; a base — `sotai_save_base`.
- **A form's fields are columns of its paired table.** `sotai_update_form` takes
  the WHOLE ordered list of fields: keep the `columnId` of every field that
  stays (from `sotai_read_page`), leave it out only for a new question. A field
  dropped from the list leaves its column and answers in the table.
- **Explicit writes commit a version before they return.** The web history
  uses numeric revisions.
- **Before changing a table always call `sotai_table_schema` first.** The
  ids of columns, the types and the allowed values of `select`/`status`
  cannot be guessed reliably from the name of a column or from earlier
  experience with a "similar" table.
- **A bulk update of a table by a filter requires `limit`** — it is a
  deliberate safeguard against an unlimited group edit; `sotai_table_update`
  without `rowId` and without `limit` with a filter returns an error.
- The title of a page is the first H1 of the body, not a separate field: to
  rename a page, change the H1 through `sotai_update_page`, do not look for a
  separate "title" parameter in the write.
- The frontmatter (`id`, `slug`, `order`, `icon`, `cover`, `labels`,
  `status`) is serialized by the server itself; the agent does not write it
  into the markdown by hand (see the `sotai-content` skill).

## Default scope

Unless the user said otherwise, work within the page that is open now, from
the `Current context` section of the request: read and change exactly it (its `id`),
and create new things as its children (`parentPath` from the same place, the
same `space`).

The exception is search: "find", "look for", "where is…" without an explicit
address means searching everywhere the user can reach, not only in the
current space. Call `sotai_search_pages` WITHOUT `space` (it goes through all the
visible spaces at once) instead of going through the spaces by hand with
`sotai_list_spaces`.

## Rules for writing

- Write only after a direct request of the user in the current message.
- Before a write, read the current page/schema and check its `id`/structure.
- Do not make up mandatory values (for example, which columns or options
  exactly are needed) — ask the user when the choice matters.
- After a write, check the result with a reading tool and only then report
  the success.
- `isError`/an error message from a tool means that the change is not
  confirmed — tell the user exactly that, do not imitate success.
- Do not try to change access rights, tokens, users or the settings of a
  space — those routes are cookie-only and outside this MCP.
- After creating or changing a page, a board or a table ALWAYS end the
  answer with a link the user can follow:
  `[<title>](/s/<space>/p/<id>)` — take `space` and `id` from the answer of
  the tool (`space`, `id`), do not invent them. For several created pages —
  a list of links.

## Ask mode

In `ASK` only reading is available. If the user asks to change something,
explain that the chat has to be switched to `Agent`; do not call the writing
tools and do not imitate an action that was not performed.
