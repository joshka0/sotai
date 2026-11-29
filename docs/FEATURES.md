# Sotai features

What Sotai does today. Everything listed here works in the code; the limits
and exceptions are collected in [LIMITATIONS.md](LIMITATIONS.md).

## 1. Content and storage

Sotai is a collaborative wiki. Postgres holds page text, properties, versions,
access rules and collaborative snapshots. Binary file pages and uploaded
attachments use a content-addressed asset store, either local `data/assets`
or a private S3-compatible bucket. Redis holds transient state.

| Page kind | Stored representation | Editing |
|---|---|---|
| Document | Markdown in Postgres | Collaborative |
| Whiteboard | SVG with scene data in Postgres | Collaborative |
| Data table | Markdown table and schema in Postgres | Collaborative |
| Form | Markdown and form definition in Postgres | Form editor |
| Base | YAML in Postgres | Views, filters and page properties |
| PDF | Asset blob, metadata in Postgres | Replace or view |
| Office | Asset blob, metadata in Postgres | Replace or view |

Paths organize the page tree; they are not paths to files on the server.
The title of a document is its first `#` heading. PDF and Office titles come
from the uploaded file name.

## 2. Editor

Three modes, switched at the top right:

- **Reading** — the default when any link is opened;
- **Live edit** — editing with the markup rendered as you type;
- **Source** — plain Markdown.

A reader without edit rights sees Reading only.

**What can be inserted** (with `/` or the toolbar): headings, lists (bulleted,
numbered, checklist), a table, a code block, a **Mermaid diagram** (with a
visual editor), an image, a link, a quote, **callouts** (`> [!NOTE]`, `tip`,
`important`, `warning`), a collapsible details block, emoji, a divider, and
`::pagetree` — a live tree of child pages right in the text.

**Extended Markdown.** Sotai renders wikilinks, embeds, callouts, comments,
tags and formulas in stored page text. The editor's page picker inserts
ordinary Markdown links.

- `[[Note]]`, `[[Note|alias]]`, `[[Note#Heading]]`, `[[Note#^block]]` and
  `[[#Heading]]` are links to pages, resolved through the page index (the
  "shortest path" rules of Obsidian, case-insensitive) with one request per
  page, not per link. A click opens the page and scrolls to the heading or the
  block. A link to a page that does not exist is dashed; an editor gets
  "Create page “Note”" (a file `Note.md` in the current folder). The same on a
  public site, without the create offer.
- `![[photo.png|300]]` is an image with a width (`300x200` adds a height);
  `![[report.pdf]]` is a link to the file; `![[Note]]`, `![[Note#Heading]]` and
  `![[Note#^block]]` embed that note, section or block, read-only, under a link
  to its source. The server checks the reader's rights for the embedded page
  (`GET /api/pages/:id/embed`, with a public twin for public sites); embeds nest
  up to 3 levels, and a cycle (a page embedding the page it is already shown
  in) is cut with a note.
- Callouts: `> [!type]`, `> [!type]+` / `-` (foldable, `+` starts open),
  `> [!type] Title`, nested, any type in any case — an unknown type is drawn as a
  note, and GitHub's five alerts are the same component (Obsidian's `info`,
  `faq`, `danger` ... map onto the five looks).
- `%%comments%%` (inline and block) are hidden in Reading and in PDF/DOCX
  export, dimmed in Live, visible in Source, and left out of search. An unclosed
  `%%` stays text. A comment is not a way to keep something secret: the text
  stays in Postgres and in MCP responses.
- A `^block-id` at the end of a paragraph is a hidden anchor; `#tag` and `#a/b`
  are chips (a click opens Cmd+K with the query `tag:<tag>`; on a public site a tag is plain text); `$inline$` and `$$display$$` formulas are drawn with
  KaTeX, loaded only on pages that have one (invalid TeX stays as text).
- In PDF and DOCX a wikilink prints as its text, an embedded note as
  "[embedded: Note]", an embedded image as the image, a callout as a quote with
  its title, tags as `#tag`, and a formula as its TeX in code.

**Text formatting** — toolbar buttons and hotkeys: `**bold**`, `*italic*`,
`~~strike~~`, `==highlight==` (with a colour: `==text=={.green}`), `++underline++`.
Underline is markdown rather than an HTML tag pair, so it nests with bold and
italic in any order; old `<ins>`/`<u>` on existing pages still render underlined.

**Status tags** — a small coloured badge inside a sentence, like a Confluence
status lozenge: `:status[Done]{color=green}`. Six colours (grey, blue, green,
yellow, red, purple; grey is the default). Insert one from the toolbar, the
selection bar or the `/` menu, and click it to change the text or the colour.
The text is stored as typed and shown in capitals. Tags work in table cells,
are found by search under their text, are drawn as badges in PDF and DOCX
export, and arrive from a Confluence import as the same tag.

**Copy and paste** — copying or cutting in Live edit keeps the formatting: the
clipboard holds the selection as Markdown (plain text) and as rendered HTML, so
a pasted result keeps bold, links, highlights and status tags in Slack, Google
Docs or mail. Pasting such HTML into Sotai turns it back into Markdown.

Also in the editor: pasting from Excel and Google Docs keeps tables and
formatting; `[[` picks a page (an ordinary relative link is stored in the body,
not a private dialect); `@` mentions a person; an outline panel on the right;
a page cover and icon; image attachments.

**Attach files** — drop or paste files in Live edit or Source. Each file shows
a pending item below the editor with **Cancel**, or **Retry** and **Remove**
after a failure. The page text changes only when the upload is done: an image
becomes `![name](url)` and another file a link. Text that others type moves the
insertion point, and deleting that point cancels the upload. A file dropped or
pasted in Reading mode does not leave the page: **Edit to attach files** opens
the editor and attaches it. A file is at most 50 MiB, and the upload needs
edit access to the page.

A link to a Sotai page is shown in Reading mode as the **page title**, not as
a URL.

## 3. Working together

Real-time collaborative editing (Yjs) works for **documents, tables and
whiteboards**: changes appear in every open tab at once, and you see who else
is present.

Version history records explicit page changes in Postgres.

**Workbooks.** A folder with two or more data tables shows them as sheet tabs,
and **Add a sheet** creates another table there. The space root is not a
workbook. A **Formula** column computes each cell when the table is read, and the
file stores only the expression. Its language is the Bases expression language,
and a name is a column id. **Insert a sheet** in the column editor adds a
reference to another table, such as `sheets.prices`, which is that table's list
of rows. You see a referenced table's data only if you can read that table;
otherwise the cell shows `#NO_ACCESS`. Other errors are `#ERROR`, `#REF`,
`#CYCLE`, `#UNSUPPORTED`, `#BUDGET` and `#TOO_DEEP`, each explained on hover.
Details: [ADR 0032](adr/0032-table-workbook.md).

**Shared page timer.** Every page has a timer icon in its header (document, table,
whiteboard, form, PDF/Office, a space's home page; a folder listing has one for
the space): presets of 1, 3, 5 and 10 minutes, or a custom time (minutes and
seconds, up to 3 hours). While it runs, the header shows a live `mm:ss`
countdown, red for the last 10 seconds; click it to Pause, Resume, add a minute
or Reset. The timer belongs to the page: everyone who has the page open sees the
same countdown and reaches zero together (each browser counts to a server-time
end moment, corrected for its own clock), and at zero everyone gets a soft chime
(generated in the browser, no sound file) and a "Time is up" toast. If the
browser has not allowed sound yet, the countdown shows a muted-speaker icon and
the first click anywhere enables it; there is a per-device sound switch in the
popover. Someone who opens the page later sees the current state, and a reload
long after the end stays silent. People with the editor role on the page (the
space role and the page's own access, checked on the server) can start, pause
and reset; everyone else who can read the page only watches. The state is held
in server memory, is sent over the existing `/events` socket to the people who can read the
page, and clears itself five minutes after the end (two hours when paused).
There is also a REST API, `GET`/`POST /api/pages/:id/timer` (and
`/api/spaces/:space/timer`). Share-link guests and visitors of a public site do
not see the timer.

**Tasks.** A task is a document page with properties, such as `state`,
`assignee` and `due`. (`status` stays Sotai's own key for draft, published and
archived.) No task table exists. Tasks use pages, Bases, comments,
history, search and export as they are.

- **Board view.** A base view with `type: board` shows one column per value of
  the property in `groupBy`. A page without a value is in the **No value**
  column. `columns` lists the values left to right. A listed value shows even
  when no page has it, and other values follow in `groupBy` order:
  ```yaml
  views:
    - type: board
      name: Board
      groupBy: stage
      columns: [Todo, Doing, Done]
  ```
  `groupBy` is a property name, or a `property` and a `direction` as in other
  views. The visual editor of the base sets both. A property with a list of
  values shows a page in the column of each value. Only a board whose `groupBy`
  is a page property (not a file field or a formula) moves cards.
- **Moving a card.** Drag a card to another column, or use the **Move to** list
  on the card. Sotai writes the new value to that page through
  `PUT /api/pages/:id/properties` and changes no other property. For a list, only
  the value of the column you dragged from changes. If someone else changed the
  page, or moved the card, since the board loaded, the board shows an error and
  reloads. You need the edit right on the page. Without it, the card is read-only.
  A board that groups by `status` cannot move a card whose value is not one of
  Sotai's three, because that key is reserved. Group a task board by `state`.
- **Person property.** In the properties panel, give a key the type `person`
  and keep the type for the space. The value is `@username` or a list of them.
  In YAML, write the value in quotes: `assignee: "@alice"`. The panel shows the
  members of the space you can see as chips and offers them in a list. A value
  that names nobody you can see stays plain text. Obsidian reads the value as
  text.
- **Assignments.** When a save adds a username to a `person` property of a
  document page, that user gets a notification in the bell. The user must exist,
  be enabled and be able to read the page. Nobody is notified about their own
  save. A save that keeps an assignee notifies nobody. Each `person` property
  counts on its own: a user added to `assignee` is notified even when `reviewer`
  already names them. The properties panel,
  base cells, MCP tools and restoring a version all count, because Sotai
  compares the front matter before and after every save of a page body. A page
  that is created with an assignee already in it notifies that user too. An
  import notifies nobody.
  The notification disappears when the page goes to the trash or you lose the
  right to read it. It comes back when the page is restored.
- **`/task`** in the editor menu (or **Task page** with text selected) opens a
  dialog for the title, with the selected text filled in. It creates a page in
  the space folder `Tasks/` with `state: Todo` and inserts a wikilink such as
  `[[../Tasks/fix-login|Fix login]]`, written relative to the page that holds it.
  The page and its `state` are created in one request. A title that exists already
  gets a new file name. You
  need the right to create pages in the space.
- **My tasks over MCP.** `sotai_list_my_tasks` lists the open tasks assigned to
  the caller, by the rule of due reminders: a `due` date, the caller in a
  `person` property, and a `state` that is not done. Only pages the caller
  can read count. A read-only token can call it (docs/MCP.md).
- **Not yet.** Task keys, workflows that
  limit state values, sub-tasks, `person` properties on tables, forms, boards
  and files, and Jira or Linear import.

**Page comments.** A document page has a comment panel. Open it with the
**Comments** button in the page header. In Live or Source mode, select text and
choose **Comment** in the selection bar to start a thread on that text. The
thread shows the quoted text, and the text gets a highlight. Click the highlight
to open the thread. Reading mode shows the same highlight where your browser
supports the CSS Custom Highlight API. Click or tap the text to open the thread.
With a mouse, point at it to see the author, the start of the first comment and
the number of replies. Reading mode finds the text again by its words: if the
same words also occur in hidden text, such as a `%%comment%%`, the thread has no
highlight in Reading mode and stays in the panel.
Comments are Markdown. Raw HTML, images and scripts do not render. You can
edit or delete your own comments. A page administrator can delete any comment.
If you delete the first comment of a thread, the thread goes with it. Anyone
with the edit right on the page starts threads, replies, resolves and reopens
them. Anyone who can read the page reads the comments. A resolved thread takes
no replies until you reopen it. A comment has at most 10,000 characters and
cannot be empty. Threads do not change the page Markdown. Exports, Git sync and
public sites do not contain them. Each thread keeps two Yjs relative positions
for its text range, so the highlight follows the text when other people edit
before it. If the text is deleted, or Source mode or a Git sync replaces the
page text, the thread is detached. A detached thread stays in the panel under
**Detached from the text** with its quoted text. A reply notifies the earlier
participants of the thread. An `@username` mention notifies that person only if
they can read the page. Nobody is notified about their own comment. The
notification appears in the bell and opens the page. Comment notifications
disappear when the comment is deleted, when the page goes to the trash, or when
you lose the right to read the page. Moving a page to the trash hides its
comments. Restoring the page shows them again. Deleting the page permanently
deletes them. When a user is removed, the comments stay and show the author as
**Former member**. Your browser reads the comments again when you open the page,
when the window gets focus, after your own action and when a comment
notification arrives. Other people's comments do not appear live. Share-link
guests and visitors of a public site do not see comments. REST API, cookie or
token (writes need a write-scope token):
`GET`/`POST /api/pages/:id/comment-threads`,
`PATCH /api/pages/:id/comment-threads/:threadId` (resolve or reopen),
`POST /api/pages/:id/comment-threads/:threadId/comments` (reply), and
`PATCH`/`DELETE /api/pages/:id/comment-threads/:threadId/comments/:commentId`.
Comments on boards, tables and files, live push, and assistant or MCP comment
tools do not exist yet.

**Typed text is protected.** The editor and the shared document are compared
after every change and any difference is repaired, so text cannot stay on
screen only. The browser keeps a local copy of the page and deletes it only
once the server's own state shows that it holds your edits. When it does not,
the header shows **Not saved** and closing the tab asks for confirmation. A
page you may only view opens read-only. On the server, a failed write of the
content is retried until it commits. Postgres keeps the collaborative snapshot
with the text. Before an API or MCP replacement reaches a live room, the old
text is saved in a backup table.

**Bases (`.base`).** A base is a page of its own
in the tree (kind `base`). It is not storage but a **query**: the file holds
filters, formulas and views, and the rows are the pages of the same space that
you may open. Access is applied inside the query, as in search and the graph:
space membership, page access, `.agent/**` for administrators only, `_templates/**`
never, no folders. Any page can be a row: documents, data tables and forms (their
front matter), whiteboards, PDFs, Office files and other bases (their stored
properties); attachments are not rows. The base's id lives only in the page
index and its title is the file name without `.base`; Sotai never rewrites the
file while showing or indexing it. Broken YAML opens a readable error page with
the line number.

- **Views.** Table, cards (the cover comes from an `image:` property: a link to
  an image, a URL or a `#hex` colour), list (with markers) and board (see
  **Tasks** below). `kanban`, `map`
  and plugin views show "not supported yet" and fall back to a table. Group by
  one property (with `groupOrder`, including rows with no value), sort by
  several keys, limit, column summaries (Average, Min, Max, Sum, Range, Median,
  Stddev, Earliest, Latest, Checked, Unchecked, Empty, Filled, Unique, plus your
  own formulas under `summaries:`), property display names, and the base's
  filters and the view's filters combined, with `and` / `or` / `not` groups
  (`not` means none of).
- **Expressions.** A safe evaluator of our own (no `eval`): arithmetic,
  comparisons, `&& || !`, date arithmetic with durations (`"1d"`, `"2w"`,
  `"1M"`), lists, objects, regular expression literals, and `this` (the base
  itself, or the document that embeds the block). Supported: the globals `if`,
  `now`, `today`, `date`, `duration`, `number`, `list`, `max`, `min`, `link`,
  `file`, `escapeHTML`, `random` and the older `taggedWith`, `inFolder`,
  `linksTo`; methods of strings, numbers, dates (`format` with Moment tokens,
  `relative`, the fields `year` to `millisecond`), lists (`filter`, `map`,
  `reduce`, `sort`, `unique`, `sum`, `mean`, `median`, and more), links, files
  (`file.name`, `path`, `folder`, `ext`, `size`, `ctime`, `mtime`, `tags`,
  `links`, `backlinks`, `hasTag`, `inFolder`, and more), objects and regular
  expressions. Not supported: `html()`, `image()`, `icon()` and plugin functions.
  A formula column using one shows "formula not supported", and a filter
  statement using one is ignored with a visible warning. Dates are computed in
  UTC (a date and time is shown in the reader's local time). Regular expressions
  with nested quantifiers or back-references are refused, and each query has an
  evaluation budget.
- **Limits.** At most 5,000 candidate pages per query (after an SQL prefilter on
  tags, folders, extension, name, `hasProperty` and the presence of a property;
  beyond that the view is marked truncated with a warning), 200 rows per page of
  results ("Show more"), an API `limit` of up to 1,000, and a file of up to
  256 KB.
- **Editing cells.** An Edit toggle on the base page. Changing a cell is a
  `PUT /api/pages/:id/properties` of **that** page (the whole map with its etag;
  on a 409 the view refreshes and says so). Only rows you can edit are
  editable (editor or above on that page; a restricted page needs its owner or
  an edit grant; a read-only token cannot), and only note properties, never
  `file.*` or `formula.*`. Sotai's own keys with a foreign value are read-only
  (for example `status: deprecated` on a document), and labels follow the rules of the
  properties API.
- **Visual editor** ("Configure", editors on the base page). Views (add, rename,
  delete, layout, column order, sort, group, summaries, limit, card image),
  filters for all views or for this view (property, operator, value rules, nested
  groups; raw expressions are kept as text), formulas and display names, and a
  raw YAML tab. Saving is `PUT /api/pages/:id/base` with an etag. The writer
  keeps unchanged top-level blocks and unchanged views byte for byte, comments
  and unknown keys included. Saving creates a content version.
- **Creating.** "+ → New base" in the sidebar and the tree, and "New base" in
  the quick switcher (the starter is one table view filtered to the folder it is
  created in). "Save as base…" in the quick switcher's search (editors, inside a
  space) turns `tag:`, `kind:`, `status:`, `in:` and `prop:` into Obsidian
  filter statements; words and phrases are dropped, and the dialog says so.
- **`base` code blocks in documents** show the same view (in Reading mode and as
  a live widget in the editor; read-only, a click reveals the source), with `this`
  meaning the document. Share links and public sites show a note instead,
  because a base exposes properties.
- **Export and search.** A base exports to Markdown as its YAML inside a `base`
  code fence; `kind:base` works in search.
- **API and MCP.** `GET /api/pages/:id/base?view=&offset=&limit=`,
  `GET /api/pages/:id/base/source`, `PUT /api/pages/:id/base` and
  `POST /api/spaces/:space/base/preview`. MCP has a read-only `sotai_query_base` tool
  (`limit` 1 to 500, default 100) and a `sotai_save_base` tool that creates a `.base`
  or replaces its YAML (invalid YAML is refused with the line number, and the
  answer carries a preview of the first view); `sotai_read_page` on a base returns
  its YAML and `sotai_fetch` renders the rows as a Markdown table. Public sites refuse
  `sotai_query_base`.
- **Not yet.** `kanban` and `map` views, editing cells inside an embedded `base`
  block, attachments as rows, `![[x.base]]` embeds, autocomplete in the formula
  editor, `html()` / `image()` / `icon()`, relative dates by the viewer's time
  zone, and a base across several spaces. Database migration 047.

**Whiteboard reactions.** Selecting a single shape in Edit mode shows a reaction
button at its selection frame; the palette has eleven emoji (yes, no and in
progress marks first), each with a name on hover. Reactions appear as chips with a count just under the
shape, click a chip to add or remove yours, and the tooltip names who reacted.
They sync in real time, two people reacting at once both keep theirs, people
with the viewer role, or anyone in View mode, see them but cannot add any, and they are not part of the
board's exported SVG.

## 4. Offline mode

Sotai keeps working when the connection does not.

- **Documents and whiteboards you have opened on the device stay editable**
  without a connection.
- **A page or a whiteboard can be created offline.** It appears in the tree at
  once, marked as not yet synchronized, and opens and edits like any other.
- **Everything is kept on the device** — in the browser's storage — and
  **reaches the server by itself** when the connection returns: at the same
  address, with the same content, without duplicates.
- **Edits made offline are not lost** if you go to another page or close the
  tab: they are sent even if that page is never opened again.
- **An indicator in the header**: "Offline", "Weak connection", "Not synced:
  N", "Syncing…". While everything is fine it is not shown. A click opens the
  list of what is waiting and a "Sync now" button.
- If the server refuses to create the page (no rights, the space was deleted),
  the page stays on the device with the reason and a "Retry" button.
- The editor for whiteboards is fetched ahead of time, a few seconds after
  Sotai opens, so a board can be created offline even if none was opened
  before.

Need a connection: data tables, forms, file uploads, templates, and a page
that was never opened on this device. Sotai itself is loaded from the server,
so a browser closed without a connection cannot open it again until the
connection is back.

## 5. History and restore

Postgres holds an append-only version table. A REST body write, MCP update,
rename, move or restore creates a version in its transaction. Collaborative
editing creates a version after 90 seconds without a committed flush.

History lists revisions and lets you view or restore a version. Binary history
reads the asset blob for that revision without text decoding. Structural undo
covers create, copy, move, rename and delete. Trash retains content in Postgres;
restore assigns fresh node ids and preserves restrictions and grants.

## 6. Access

- **Sign-in**: email and password, or "Sign in with Microsoft" (Entra ID)
  when the operator configures it. A new Microsoft user is not an
  administrator, and a Microsoft sign-in is never linked to an existing
  password account with the same email. A signed-in user can link their own
  Microsoft account in **Settings** (**Link Microsoft account**): the
  Microsoft account must have the same email and come from an allowed
  tenant, and a user has at most one. Sign-in failures are rate-limited.
  Sessions last 30 days by default. A disabled user is refused everywhere
  (browser, tokens, MCP, live editing): disabling ends their sessions and
  closes their open connections. The last active instance administrator
  cannot be disabled or demoted.
- **Roles in a space**: `admin`, `editor`, `viewer`.
- **Space visibility**: `private` (explicit members only), `instance` (any
  active user may view) or `public` (any active user may view, and anyone on
  the internet may read it as a website, see section 7).
- **Rights on a single page** can be narrower than the role in the space.
- **Instance administrators** can read live resources without a grant.
  Admin-only content reads are recorded in the space audit. Admin status does
  not grant content editing rights, and agents do not receive admin read.
  Administrators can apply space grants and revokes from the access matrix.
- **Invitations** — the only way to get an account (one bootstrap address of
  the operator excepted). An instance administrator creates them. Each is
  tied to one email address, works once, expires (7 days by default, 90 at
  most) and can be revoked. A signed-in person can accept one with the
  current account, or sign out to use another account.
- **Access requests**: a user who runs into a 403 sends a request; the space
  administrators are notified and decide.

## 7. Sharing outside

A read-only link to a page for people without an account, optionally
"with child pages". There is also a `.md` form of the link that returns plain
Markdown — convenient for external agents.

"With child pages" never includes a page that has its own access
restrictions, nor anything below it: such a page is shared only by a link
made for that page itself. This is checked on every visit, so restricting a
page later also removes it from links that already exist. Of the space's
files, a guest gets only those of the pages the link covers and the images
and attachments those pages embed or link to. A link is a credential. Creation and listing require a browser session.
Revocation also accepts the owner's scoped MCP OAuth token when its authority
allows sharing. Link readers cannot edit pages.

### Publish a space as a website

Setting a space to **public** ("Publish as website" in the space menu, for space
and instance administrators) serves it to anyone, without signing in, as a
read-only site. It is the same space, not a copy. People who are signed in read
it exactly as they read a space with `instance` visibility.

- **Three addresses.** `<PUBLIC_URL>/public/<space>` works as soon as the space
  is public. `<label>.<PUBLIC_SITES_DOMAIN>` works when the operator has set
  `PUBLIC_SITES_DOMAIN` and the administrator picked a label (lowercase
  letters, digits and hyphens). A custom domain such as `docs.example.com`
  works when the host has a CNAME to the instance and the reverse proxy routes
  it to Sotai. A subdomain and a domain belong to one space each. The
  operator's part is in [INSTALL](INSTALL.md#public-sites).
- **What a visitor sees.** The page tree, breadcrumbs, search inside the space,
  documents, data tables (live, read-only), whiteboards as pictures, forms
  (view only: submitting needs a Sotai account), PDF and Office files, the
  images and files that public pages use. On a phone the tree folds behind a
  menu button. The footer has "Powered by Sotai" and "Sign in" links.
- **Downloads** (opt-in per space): a page as Markdown, PDF or DOCX. PDF and
  DOCX are rate limited per address (`PUBLIC_EXPORT_PER_MINUTE`, default 6); a
  visitor's search query is cut at 200 characters.
- **Ask Sotai AI** (opt-in per space, see section 11).
- **Never published**: pages with their own access restrictions, the `.agent`
  folder and templates. A restriction is not inherited by child pages, so each
  page that must stay closed needs its own lock. A raw file is served only if a
  public page uses it. Visitors are not sent the names or cursors of the people
  editing, and there are no comments, history, backlinks or notifications on
  the site.
- **Control.** Only administrators change visibility and publishing settings,
  from the browser (an API token is refused; the public demo allows it for the
  Sotai Handbook, without a subdomain or a custom domain). The
  decisions about publication (who sees the site, its addresses, downloads,
  Sotai AI, indexing, the primary address) live in Postgres;
  changes are written to the audit log. Moving a space back to `instance` or
  `private` takes the site down within seconds, and the settings are kept for
  the next publication.
- **Site & PDF settings.** Space administrators edit the title, language,
  metadata, styles, header and footer in the space settings. Postgres holds
  these values. Images and fonts are asset blobs with paths recorded in
  Postgres. A stale etag returns 409 so one editor cannot overwrite another's
  settings without seeing the change. The footer is not configurable.
- **Site stylesheet.** `.folio/site.css` applies to the public site only, never
  inside the app. Before it is served, comments and `@import` are removed,
  `url()` keeps only `data:` images and fonts and files from `.folio/assets/`
  (anything else becomes `none`) and a file over 256 KB is not applied; the
  editor shows the same warnings. Stable selectors are `.sotai-site` and
  `[data-sotai-site-part="header|sidebar|main|footer|page"]`. No JavaScript and
  no third-party snippets.
- **SEO.** The server renders a `<head>` for every public page: title (page
  title, then site title), description (the page's front matter `description`,
  else the site's, else an excerpt), Open Graph (`og:site_name`, `og:url`,
  `og:image` from the front matter `image` or `cover`, else the site's social
  image), a canonical link, `lang`, the favicon, and `noindex` for a page with
  `unlisted: true`. A page that is not on the site answers with a real 404.
  `robots.txt` and `sitemap.xml` are served per host: a site's host gets its
  own sitemap and keeps crawlers out of `/s/`, `/share/` and `/api/` (except
  `/api/public/`); the main host keeps them out of the app, lists the sitemaps
  of sites served at `/public/<space>` and serves each at
  `/public/<space>/sitemap.xml`. A sitemap lists the public pages that are not
  `unlisted`, with `lastmod`. The publishing dialog has an "Allow search engines
  to index this site" switch (on by default; off means `noindex`, `Disallow: /`
  and no sitemap) and a "Primary address" (automatic: custom domain, else
  subdomain, else the address on this Sotai; or one of them) that the canonical
  links and the sitemap use. The site answers on every address; only the
  canonical one is declared. In the public demo every site is `noindex`.
- **Not yet.** There is no PDF preview before saving, no editor for the SEO
  fields of a single page (they are front matter keys), no redirect from the
  other addresses to the primary one, and no place for analytics snippets.
  Rate limits are counted per server process.

## 8. Search and navigation

- **Full-text search** across documents and tables.
- **Cmd+K** — quick switch between pages.
- The space switcher has search and scrolls long lists inside its menu.
- Recent pages, favorites (a star on a space and on a page), **backlinks**.
  The API returns one entry per link, with its syntax, anchor, line and the
  line of text around it as context.
- **A page index.** Every page is parsed once, with a real Markdown parser,
  when it is saved: headings (level, text and the same
  anchor the outline uses), block ids (`^id`), tags (`#tag` and `#a/b` in the
  text, outside code and links, plus `tags:` in the front matter (`labels:` is read as a synonym; Sotai never removes or moves it)),
  the whole front matter as properties, and links of every kind —
  `[text](path)`, images, `[[…]]`, `![[…]]`, HTML `<a href>` / `<img src>` and
  reference-style `[x]: path` — with their `#heading` / `#^block` anchor and
  whether that anchor exists now (checked when the link is read). A page
  created later picks up the links that were waiting for it, a rename or a
  move updates the links to it, and deleting a page turns the links to it into
  unresolved ones instead of dropping them (restoring it from the trash
  resolves them again); these follow within 90 seconds, with no save of the
  linking page. The index of a page always holds one saved revision, never an
  older one after a newer one, and one metadata response shows one revision.
  A REST or MCP save waits up to 2 seconds for the page's index. When the index
  is not done by then, the save still answers 200 with the saved page and
  `indexPending: true`; the index follows within 90 seconds. An edit in the
  editor does not wait.
  REST: `GET /api/pages/:id/meta`, `GET /api/spaces/:space/tags`,
  `GET /api/spaces/:space/unresolved-links`, and `GET /api/spaces/:space/orphans`
  (pages nothing links to); MCP: `sotai_get_page_metadata`, `sotai_list_unresolved_links`,
  `sotai_list_orphans`. Access is applied inside the query, as in search: tag and
  backlink counts never include pages you cannot open, and a link to such a
  page looks like a link to nothing. The interface for all this comes in the
  next waves.
- **Graph view.** A "Graph" row in the sidebar, under Tags, opens a map of the
  space: pages are nodes, links between them are edges, and tags, attachments
  and unresolved links can be switched on as nodes too. A "Local graph" section
  at the top of a document's right-hand panel (next to Outline and Notes) shows
  the page and its neighbours 1 to 3 links away, following links out of it, into
  it or both, with a button to open it full size. Hover highlights a node and
  its neighbours, click opens the page (a tag node opens the search `tag:x`),
  nodes can be dragged, the wheel or a pinch zooms, and on a touch screen the
  first tap selects a node (a card with Open and Neighbours). A compact settings
  panel, remembered per space, has filters in the search grammar (words,
  `tag:`, `kind:`, `status:`, `in:`) with toggles for Tags, Attachments,
  Unresolved links and Orphans; colour groups (by top folder, page kind, tag or
  your own query); display (arrows, text fade threshold, node size by number of
  links, link thickness); and the four layout forces (center, repel, link force,
  link distance). The server builds the graph from the page index in a handful
  of queries (5,000 pages in about 150 ms), and access is applied inside the
  query, as in search: a page you cannot open is never a node, a ghost or an
  edge. Past 10,000 readable pages the most recently changed 10,000 are kept and
  the view suggests the local graph. REST: `GET /api/spaces/:space/graph` and
  `GET /api/pages/:id/graph?depth=&direction=`; MCP: `sotai_get_graph`. The graph is
  drawn on a canvas by a small layout engine that loads only when a graph is
  opened.
  Links written the Sotai way count like any other: the page URL "Copy link"
  gives, a pasted page address, `/s/<space>/p/<id>` (what the assistant and MCP
  write), the space home `/s/<space>` and a folder route, root-relative or on
  the instance's own host (`PUBLIC_URL`). They feed the graph, backlinks,
  orphans, unresolved links, bases and `sotai_get_backlinks`, across spaces too: a
  page of another space that you may open appears in the graph labelled
  "space / title" in its own colour. The "Tree structure" toggle (on by
  default) adds the page tree's parent → child lines, dashed, so nested pages
  show their place even without links; in the local graph the parent, the
  children and, two steps away, the siblings are neighbours. The local graph
  panel has a visible Depth label with a hint on each button (direct links /
  through one page / through two pages) and collapses from its header.
- A **tree** with drag and drop, a templates folder for creating "from a
  template", and the `.agent` folder (see section 11). The tree updates by
  itself.
- **Moving or renaming a page keeps links working**: relative links and images
  inside the page (and its subtree) are recalculated for the new location, and
  links to it from other pages are rewritten. The change creates a content version,
  `docs: move <old> -> <new>` (`docs: rename …` for a slug).
- A first-run start screen for an instance administrator offers Confluence
  import, a blank space or a starter template. Import reports survive a server
  restart. Users with no space access can sign out and ask their admin.
- One-time hints explain Ask AI, the graph and tables. Hint dismissal follows
  your account.
- **Tours** (user menu or quick switcher) lists one guided tour per feature
  area: welcome, find your way, make it yours, stay in touch, work offline and
  bring content in. A ring travels to the control of each step and dims the
  page around it; you make every click, and the tour moves only when you do. A
  tour your space cannot carry says why. Your first visit to a space offers the
  welcome tour once. With reduced motion, the ring jumps instead of travelling.
- **Duplicate** and **Copy to…** in the page menu. Duplicate puts a copy
  next to the original, child pages included; Copy to… puts it under any
  page of any space you can edit, with or without the child pages. Every
  copied page gets an identity of its own. A copy takes only what you can
  open: a page with access restrictions that hide it from you is left out
  together with everything below it and the files only such pages use, and the
  `.agent` folder is never copied for someone who is not an administrator.
  The copy of a page that has its own access rules is private to the person
  who made it.

### Properties, tags, search operators and space files

- **Properties panel** (collapsed by default): the page's front matter keys with
  types `text`, `number`, `checkbox`, `date`, `datetime`, `list`, `tags`,
  `aliases`, `person`. Property type settings live in Postgres. A save changes the
  front matter and preserves the body. `id` cannot be changed. A reserved key
  with a foreign value is shown without overwriting it.
  **Reading mode is read-only:** properties are shown there, and added,
  edited or removed in Live and Source.
- **Properties update live.** When someone else changes a page's properties — in
  the panel, in a base cell, through MCP or by renaming a tag —
  everyone who has the page open and may read it sees the change without a reload,
  and the bases of that space refresh. A field you are typing into is never
  overwritten: it shows "Someone else changed this to …", Enter keeps your value,
  Esc takes theirs, and changes to other keys are merged.
- **Properties on data tables, forms, boards and files** (PDF, Office): the same
  panel, as a thin row above the page with "Properties (N)" at its top left.
  A table or a form keeps them in its own front matter, next to Sotai's reserved
  keys (the table schema, the form fields): those are never shown, never edited,
  and a table or form save never drops the properties. A board or a file keeps
  them in Postgres, linked to the page. Properties follow renames,
  moves, the trash and a restore. Their tags and properties work in search
  (`tag:`, `prop:`) and in MCP `sotai_get_page_metadata`; whoever can edit the page can
  edit them.
- **Tags:** a tag tree in the sidebar (`a/b` nests), a list of a tag's pages and a
  **bulk rename** (`#tag` in the text and `tags:` in the front matter, plus the
  tags of tables, forms, boards and files, only on pages you can edit). `labels:` is a synonym of `tags:`: new tags are written as `tags:`, an existing `labels:` is only ever edited in place, never moved or removed.
- **Search:** words, `"exact phrase"`, `-word`, `tag:`, `in:folder/`, `kind:`,
  `status:`, `prop:key=value`, plus **saved searches** (up to 50 per person) in Cmd+K.
- **Space files** are indexed as files: attachments and `assets/` are not in the
  tree or in search, but links to them are resolved, counted in backlinks and
  reported when missing.

## 9. Data tables

A table is a small database inside the wiki.

Markdown tables inside documents have narrow, medium and full-viewport width
modes. Narrow and full-width tables can be resized from their highlighted
right edge; a table wider than the viewport scrolls horizontally inside its
own container.

- **Column types**: text, long text, number, date, checkbox, select, status,
  user, link.
- **Views** — tabs with their own set and order of columns, widths, sorting by
  several columns, a filter tree (`and`/`or`) and pinned columns.
- **Filters** including "me", "today", "this week", "last N days".
- **Limits**: 20,000 rows, 80 columns, 50,000 characters in a cell, 500 options
  in a list, 50 views. A table above the row limit **opens read-only** instead
  of breaking.

## 10. Forms

A small counterpart of Google Forms that writes answers into a data table. A
form and a table are linked one to one: a form field is a table column.

A form can be made public, so that people answer without an account. That
needs **both** the "public" flag **and** a valid share link to the form.
Anonymous answers are rate-limited.

**A reload does not cost you the work.** While you edit a form's definition, every
change is also kept as a draft in this browser (about half a second after you stop
typing, per form and per user): title, description, submit text, every field with
its help text and "required" flag, their order, and fields you have not saved yet.
Open the form again after a reload or a crashed tab and the editor opens with a
banner, "There is an unsaved draft from 14:05", with **Restore** and **Discard**.
Closing the editor with unsaved changes (the cross, Cancel, Escape or a click outside)
asks first: keep editing, close and keep the draft, or discard it. Reloading or
closing the tab with unsaved changes shows the browser's own warning. The draft is
removed when you save. It is not sent to the server on purpose: saving a form creates
real table columns for new fields, so it stays a deliberate step.

The same goes for **filling a form in**, signed in or through a share link: answers
are kept in this browser as you type, come back after a reload with a note, "Your
answers from 14:05 were restored. Clear", and are dropped once the response is sent.
Leaving the page with unsent answers shows the browser's warning. File contents and
sensitive field types are never stored.

## 11. Sotai AI

An assistant in the side panel with two modes: **Ask** (read only) and
**Agent** (read and write). Each person adds a Cursor API key in their account
settings, or an administrator provides a shared one (see "Who pays" below).

The assistant uses **the same set of tools** as external clients do through
MCP (section 12). In Ask mode the write tools are unavailable, and that is
checked on the server, not only in the interface.

**Your own agent in every space — `.agent`.** A folder of ordinary pages in
the space, visible to and editable by space administrators only. Everything in
it — the agent's role, tone, glossary, rules, templates — is added to every
assistant run in that space, in Ask and Agent modes alike. Each space can
therefore have an agent of its own, and its instructions are versioned in Postgres
like any other page. About 60,000 characters of instructions are used; if
there is more, whole pages at the end are left out and the assistant is told
so.

**Answer quality and analytics.** Every saved assistant answer can be rated
👍 or 👎 (one rating per answer, changeable). After every third answer in a
conversation the panel asks "Did the assistant solve your question?" (Yes,
Partly, No, Not now, with an optional comment). The assistant also records
questions it could not answer or was unsure about, with the reason ("No
answer" or "Not sure") and what was missing, with links to the pages it read;
it does this through a built-in
tool that never changes any data, in Ask and Agent modes alike. Instance
administrators see the results at `/admin/assistant` ("Assistant analytics" in
the account menu): a **Conversations** tab with ratings and survey counts per
conversation, and a **Questions without an answer** tab (the person's own
question first, the assistant's wording second), both filtered by space, user
and date, with space names rather than slugs. A space administrator sees the
same page limited to the spaces they administer, and only the messages of runs
in those spaces. An administrator can open a conversation; opening one is
recorded in the audit log, and the conversation page shows who opened it and
when. Everyone else does not see the page, and a personal access token is
refused there.

**Bring your own subscription.** The assistant runs on a subscription you
already have. Cursor is supported today; other providers are coming soon.

**Who pays: personal, space and instance keys.** A run uses the first key that
exists, in this order: the person's own key, the key of the space the question
is asked in, the key of the instance, `CURSOR_API_KEY` from the server
environment. A space administrator sets the key of a space (space menu, "Sotai
AI key"); an instance administrator sets the instance key (the "Shared key"
tab of Assistant analytics) and can turn personal keys off so that everyone
uses the shared one: a stored personal key is then ignored and the form for
adding one is hidden. The assistant settings show
whose key is in use. Shared keys are encrypted with `FOLIO_SECRET`, never
returned by the API (only the key's name, the Cursor account and who set it
and when) and every change is written to the audit log. The public demo
cannot change them.

**Ask Sotai AI on a public site.** A space administrator can let visitors of a
published space ask questions (opt-in per space; "Ask AI about this space" on
the site). Visitors are anonymous. The run is **Ask mode only**, confined to
that one space and to its public pages: it cannot write, cannot read page
history, and a page that is restricted, in `.agent` or a template is "not
found" to it, like any other page that does not exist. It uses the key of the
space, else of the instance, else `CURSOR_API_KEY`; the owner of that key pays,
and without any key the site says Sotai AI is not set up. A conversation is
tied to the browser that started it by a random token (only its hash is
stored). Questions are rate limited per address and per site
(`PUBLIC_ASSISTANT_RUNS_PER_HOUR`, default 20; `PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR`,
default 200) and appear in the analytics as "Public visitor". The space's
`.agent` rules are part of every run, public ones included: do not put
anything secret in them.

Runs live **on the server**, not in the browser tab: close the browser and the
work continues; come back and read on from where it stopped.

## 12. Integration for external tools (MCP)

The `/mcp` endpoint with a personal access token (`folio_pat_…`) or an OAuth
connection, scopes `read` and `write`. 45 tools: listing spaces and trees, reading a page,
search (plus `sotai_search` and `sotai_fetch` for ChatGPT deep research), creating and updating pages, resolving a Sotai link, backlinks
with context, a page's metadata (outline, tags, properties, links), a space's
unresolved links and orphan pages, the link graph of a space or a page's neighbourhood, the rows of an Obsidian base (and creating or replacing one), a space's tags and property keys, renaming a tag across a space, setting a page's properties, history and reading a page at a given
revision, working with whiteboards, a full set of operations on data tables (rows, columns, views), building forms with the table their answers go to, and uploading an attachment in chunks.
See [MCP.md](MCP.md).

## 13. Import, export and the rest

**Privacy of the installation.** Sotai sends no telemetry. An optional hook for
a PostHog project of your own (`FOLIO_POSTHOG_KEY`) exists for people running
a public demo; with no key set, no analytics library is loaded and no
connection is opened. Likewise opt-in: error reporting to a Sentry project of
your own (`SENTRY_DSN`) with a "Report a problem" item in the user menu, the board help dialog's
"Found an issue?" link and the error screens; reports can carry a recording of
recent actions with all text masked (`SENTRY_REPLAY=0` turns recording off); it
never sends page content, and with no DSN set nothing is loaded or contacted
(see [INSTALL.md](INSTALL.md#optional-error-reporting-off-by-default)). **Link previews:** the front page carries Open Graph and
Twitter card tags (title, description, 1200x630 picture), neutral by default
and set with `FOLIO_OG_TITLE`, `FOLIO_OG_DESCRIPTION` and `FOLIO_OG_IMAGE`.
See [INSTALL](INSTALL.md).

- **Import from Confluence**: a page or a tree, converting panels into
  callouts, code, checkboxes, status macros (as status tags), underline and
  images; the imported root never replaces the space's home page; Confluence **whiteboards** become
  Excalidraw boards.
- **File upload**: images, and also pdf/docx/xlsx/pptx — they become pages in
  the tree.
- **Import Markdown**: a folder or one zip, from **Import Markdown** in the
  sidebar menu. The import creates a new folder in the space you choose and
  keeps the source tree. Relative links, wikilinks and embeds between imported
  pages keep working. Referenced images and files become attachments; files
  that no page references are skipped. Limits: 5,000 entries, 2,000 pages,
  1 MiB per page, 50 MiB per file, a 50 MiB zip and 250 MiB in total. A page
  that fails does not stop the others. The report lists every failed and
  skipped file with its reason.
- **PDF text** becomes available in search and MCP `sotai_read_page` after local
  English OCR. Each page has a text marker. The original PDF stays unchanged.
  Replace and restore select the text for the current file version.
- **Images and attachments** use the asset store. Default attachment URLs are
  `/a/<sha>/<filename>` capability URLs. Anyone who knows one can read it.
  Space files have paths in Postgres and are served through space access checks.
- **Replace a file page with a new version**: the tree menu item "Replace with
  new version…", a button in the page header (editors), or a file dropped
  on the open page. The page keeps its id, link, place in the tree, access and
  stars; a different file type renames the file and rewrites links to it.
  Every replace creates a version, an "Undo" toast restores the previous
  version, and the history panel restores any older one.
- **Export**: `md`, `pdf`, `docx`, `yaml`, print, and a zip of the whole
  space. Export with child pages and custom page headers and footers for a
  space are supported (set on the **PDF** tab of the space's Site & PDF
  settings, see section 7). If an export had to be cut by size, the response
  headers say so.
- **Trash** with restore. Deleting a page that has children takes them along,
  and restoring brings them back.
- **Notifications** about access requests, comments and task assignments, delivered instantly.
- **Interface languages**: English (the default), Spanish, French, German,
  Portuguese, Italian, Chinese (Simplified), Japanese, Russian, Swedish and
  Estonian. Ukrainian was removed on 2026-11-15: a person or an instance that had
  chosen it sees English. A new language is a set of bundle files plus its code in
  `uiLanguageSchema`, `LANGUAGE_NAMES` and the two language `CHECK`s. Only the
  language in use downloads. An administrator can set a default under **General**. Content is not translated — it is data.
- **Theme**: light, dark, system.
- **Mobile**: responsive layout, a separate mobile mode for tables. There is
  no separate app.
