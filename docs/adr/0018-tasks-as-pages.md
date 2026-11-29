# ADR 0018: Tasks are pages with properties

Status: Accepted for tasks layer 1, 2026-10-29.
Topic: [[effect-folio-tasks]]

## Context

Folio has no task tracking. Pages already carry typed front-matter
properties, and Bases query them in table, cards and list layouts. Pages
have comments, history, search, export and Git sync.

## Options

- A task is a page with properties, shown through Bases.
- A dedicated task entity in Postgres, as in Linear.
- Rows in a data table.

## Choice

A task is a document page. Its state is front-matter properties, for
example `status`, `assignee`, `priority` and `due`. No task table exists.

A Base view gets the layout `board`. The view names one property in
`groupBy`; each distinct value is a column, and pages without a value go to
a **No value** column. The view may list `columns` to fix the column order
and to show empty columns. Moving a card writes the new value to that one
page through the existing properties API. A user without the edit right on
that page sees the card but cannot move it.

A property type `person` is added. Its value is `@username`, or a list of
them. Obsidian reads the value as text.

When a save adds a username to a `person` property of a page, that user
gets a `task_assigned` notification, if the user can read the page and is
not the person who saved. The server finds new usernames by comparing the
stored properties before and after the save. All write paths count: the
properties API, the editor, Source mode, import and Git sync.

The editor command `/task` creates a task page and inserts a wikilink to it.
The page goes into the space folder `Tasks/` with `status: Todo`. The
selected text, or a typed title, becomes the page title.

## Consequences

`propertyTypeSchema` gets `person`. The notification kind check gets
`task_assigned`, with a nullable page reference. Base parsing accepts
`board`, `groupBy` and `columns`.

Layer 1 has no task keys (OPS-12), no workflows that limit status values,
no sub-tasks and no Jira or Linear import. These are future work.

## Amendment 1, 2026-10-29: rules the first text did not state

Added during the build of layer 1. The choices above are unchanged, except for
the key in the first point.

- A task uses the front matter key `state`, not `status`. Folio reserves `status`
  on document pages for draft, published and archived, and the properties API
  refuses any other value there. A board could not move a card with `status:
  Todo`, and `/task` could not write it. `status` stays reserved and unchanged.
  Read every `status` in the text above as `state`: `/task` writes `state: Todo`.
- A save notifies only for keys that the space declares as `person` in
  `.folio/properties.json`. There is no inference from the key name or the value.
- Only `doc` pages notify. Tables, forms, boards and files keep their properties
  elsewhere.
- The server compares the front matter in `writePageContent`, in the transaction
  of the save. A page creation and an import do not notify: a new page is indexed
  before its authorization node exists, so nobody can be checked for the right to
  read it. No creation or import path writes a person value today.
- Source mode edits the page body only and cannot change front matter. No Git
  sync write path exists in the server. Both are therefore not hooks.
- The user who saved is the actor. An HTTP request and an MCP call set it; a
  collab room flush has none.
- A card move is a GET of the page properties, then a PUT with the etag from that
  GET. The move checks that the page still has the value of the column the card
  came from. If not, the board shows an error and reloads. A 409 does the same.
  A list-valued property replaces only that value.
- `/task` asks for the title in the editor dialog, with the selected text filled
  in.

## Amendment 2, 2026-10-29: rules from the review of layer 1

- Each declared `person` property is compared on its own. Adding a user to
  `assignee` is a new assignment even when `reviewer` already names the user.
  A user who is added in two properties by one save gets one notice.
- `POST /api/pages` takes `properties` for a new document. They are validated like
  `PUT /api/pages/:id/properties` and written with the page in the create
  transaction. `/task` sends `state: Todo` this way: a failed create leaves no
  page and no link.
- `/task` writes the wikilink relative to the page that holds it, for example
  `[[../Tasks/fix-login|Fix login]]`. A `Tasks/` folder beside that page cannot take
  the link from the new page.
- A card move and a cell edit send the etag of the read unchanged, also `null`.
  A move matches values the way the board groups them: typed, with null, an empty
  text and an empty list as **No value**.
- An editor save indexes the page again after the flush commits (title, search
  text, headings, tags and links). The content store dropped this step by mistake.

## Amendment 3, 2026-10-29: second review of layer 1

This replaces the part of Amendment 1 that says a page creation does not notify.

- A page created with `properties` that name a user in a declared `person` key
  notifies that user. `createPage` in `server/authorization/resources.ts` checks the
  assignments once the page's authorization node is saved, in the create
  transaction, with the same rules as a later save: the user must be able to read the
  page, must not be the creator, and is fenced per recipient. The notice rows commit
  with the page, and the refresh signal goes out after the commit. Import paths still
  do not notify; none of them writes a person value.
- A text change that the server derives from the old text (a link rewrite after a
  move or rename, a heading rename, a tag rename) is applied to the room's `Y.Text`
  as the difference between the old and the new text (common start and common end),
  not as a delete and an insert of the whole text. Unchanged text keeps its Yjs
  identity, so comment threads and cursors stay where they are. `replaceYText` does
  this. A replacement that the caller supplies as a whole (a REST `PUT` of the page
  text, a version restore) still replaces the whole text: ADR 0017 detaches the
  threads then.
- `pages_index.indexed_rev` (migration 062) holds the newest `page_content.rev` that the
  page index was built from. An index write for an older revision is dropped under the
  page row lock, so a late editor flush cannot replace what a newer REST save indexed.
  A page whose `indexed_rev` is behind its content revision is indexed again by
  `server/content/indexSweeper.ts`, at boot and then every 30 seconds. A failed index
  write after a committed save is therefore retried, and the first pass indexes every
  existing document once.
- The editor flush starts the slug rename and the reindex without one waiting for the
  other. The rename does not read the index rows of the page it renames.
- The board columns field quotes every text that would read back as another type or
  with other spaces.

## Amendment 5, 2026-10-29: the index work is withdrawn from tasks

Amendment 3 added a revision guard (`pages_index.indexed_rev`, migration 062) and an
index sweeper. A later attempt replaced both with one function that indexes a page by
id in one transaction. Review of that attempt found a pool exhaustion stall, two
deadlock cycles and gaps for PDF and Office pages. The operator decided to move the
index work out of tasks into its own project, which is modeled in TLA+ first.

- The revision guard, migration 062, the sweeper and the single index writer are
  withdrawn from layer 1. The `indexed_rev` bullet in Amendment 3 is history only: no
  code or column implements it.
- Layer 1 keeps the reindex after the editor flush (`reindexTextPageFromRow`, called
  after the commit in `persistDoc`). It has two known gaps:
  - Concurrent saves of one page can leave the index with older text than the
    committed text. Nothing detects or repairs it.
  - A failed index after a committed save is logged and not retried.
- Layer 1 keeps the minimal Y.Text difference (`replaceYText`) for text that the
  server derives, the whole replacement for a REST `PUT` and a version restore, and the
  slug rename that does not wait for the reindex.
- The index project starts from these inputs: the two gaps above, the findings of the
  review of the single writer, and the list in the report of this change.

## Amendment 6, 2026-11-01: the task board template and Add task

A user needed many steps to get a board: create a Base from a folder menu, add a
view, choose the layout and the property. These rules make the board easy to reach
and keep its key clear.

- Tasks use the front matter key `state`. `status` is the wiki's publish key
  (draft, published, archived); the properties API refuses any other value there. The
  first text of this ADR says `status`. Read it as `state` everywhere, as Amendment 1
  already says.
- **New page → Task board** (also **New task board** in Cmd+K and the **Plan work on
  a board** step of Get started) writes `Tasks/<title>.base`. `Tasks/` is the folder
  `/task` writes to, and the dialog does not offer another place. The base has the
  filter `file.inFolder("Tasks")` and `file.ext == "md"`, a board view **Board** that
  groups by `note.state` with the columns Todo, In progress and Done, and a table view
  **All tasks**. It opens on the board. A name clash is refused in the dialog before
  anything is written; no page of `Tasks/` is touched.
- When the creator administers the space and `assignee` has no declared type, the
  template declares `assignee` as `person` in `.folio/properties.json`. Without that
  declaration an assignment notifies nobody. Another creator leaves the types alone.
- The starter view of every new Base lists only `.md` pages (`file.ext == "md"`), so a
  Base never shows its own file or another `.base` file as a card.
- **Add task** is a button in a board column header. It shows only when the base's
  top-level filter limits it to one folder (`file.inFolder`, alone or with
  `file.ext == "md"`), the view groups by one `note.<key>`, and the reader may create
  pages in that folder. The query answer carries the folder as `board.folder` next to
  `board.key`. The button opens the `/task` title dialog and creates a document page in
  the folder with `<key>: <column value>`, typed as the column is. The **No value**
  column gives the page no key. Otherwise the button is not drawn.
