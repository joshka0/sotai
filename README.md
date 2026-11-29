# Sotai

**A self-hosted, open-source team wiki: documents, data tables, whiteboards and
forms in one tree, edited together in real time, with AI agents as
first-class users.**

Text lives in Postgres; binary files live in local storage or an S3 bucket.
People write in the browser, together, and keep writing offline. Agents read
and write the same pages over MCP. One command runs it yourself.

![Sotai: a page with Sotai AI at work, a whiteboard and a data table](docs/images/overview.png)

```bash
git clone https://github.com/joshka0/sotai.git
cd sotai
docker compose up -d
```

Set `FOLIO_BOOTSTRAP_ADMIN_EMAIL` in `.env` (see [docs/INSTALL.md](docs/INSTALL.md)), open <http://localhost:4870>, choose **Create the first account**, start writing.

Sotai began as a fork of [Folio](https://github.com/evergreen-it-dev/folio) by Evergreen (Sergii Kravtsov and contributors), MIT. Thank you.

---

## Engineering at a glance

- **Postgres and S3 are the source of truth.** Page bodies, versions,
  properties, collaborative snapshots and access rules live in Postgres.
  Binary page versions and attachments live in the asset store (local disk or
  any S3-compatible bucket) by content hash. Redis holds transient state only.
  See [ADR 0007](docs/adr/0007-content-in-postgres-and-s3.md).
- **Offline-first collaboration.** Documents, tables and boards are Yjs
  documents. The browser keeps a local copy in IndexedDB until the server
  confirms it, and offline edits merge without duplicates when the connection
  returns.
- **MCP-native.** A full MCP server at `/mcp` with personal access tokens and
  OAuth 2.1. The built-in assistant uses the same tools as an outside agent, so
  there is one implementation and one access check.
- **TypeScript and Effect v4 throughout.** The server and the web app are
  TypeScript. Domain logic, codecs and the editor, table, board and offline
  engines are framework-free TypeScript and Effect modules; the views over
  them are thin. The UI kits are internal and not a public API.
- **Token-driven themes.** Every colour in the interface comes from theme
  tokens, so a deployment can bring its own brand as one file
  ([docs/THEMES.md](docs/THEMES.md)). A static scan in CI refuses new raw hex
  colours and palette classes.
- **Formally checked where it matters.** The access-control kernel, session
  teardown, user removal, page write order and several other protocols have
  TLA+, Quint or Bend models with mutants and source-binding guards
  ([tla/](tla/), [quint/](quint/), [authz/](authz/)).

## Why Sotai

- **You control the storage.** Text and version history live in Postgres.
  Binary files and attachments live in local storage or an S3 bucket.
  Back up both stores; export pages when you need a portable copy.
- **It works the way a wiki should.** Real-time editing, a page tree, search,
  access rights, history, sharing — and it keeps working offline.
- **Agents are first-class users.** Not a chatbot bolted on the side: a
  built-in assistant, your own agent in every space, a full MCP server, and
  Markdown links made for agents.
- **Documents, tables, whiteboards, diagrams and files in one tree.** A
  roadmap table next to the spec, next to the architecture board, next to the
  signed PDF. Bases query the properties of pages in a space.
- **See how your pages connect.** A graph of the space and a local graph beside
  every page, built from the links your team already writes, and showing only
  what the reader may open.
- **Publish what should be public.** Turn a space into a read-only website,
  with search and an optional "Ask AI" for visitors, at a path of your
  instance, on a subdomain or on your own domain.
- **Run it yourself.** Docker Compose starts the app, Postgres and Redis.
  Set the first administrator email before you sign up.

---

## Content and storage

Postgres holds text pages, versions, collaborative snapshots, access rules and
settings. The asset store holds binary page versions and attachments by their
content hash. Choose `ASSET_BACKEND=local` for `data/assets` on a persistent
volume, or `ASSET_BACKEND=s3` for a private S3-compatible bucket.

Explicit saves, moves, renames and restores create versions. Collaborative
editing creates a version after 90 seconds without a committed flush. History
and restore read these versions from Postgres.

Run one application instance. Live editing rooms and timers stay in that
process. Back up Postgres, the asset store and `FOLIO_SECRET` together.
See [the storage decision](docs/adr/0007-content-in-postgres-and-s3.md) and
[installation instructions](docs/INSTALL.md).

## Write together

Documents, data tables and whiteboards are edited by several people at once.
You see who is on the page and where their cursor is; changes appear as they
are typed. The server saves the shared state in Postgres and creates a version
after a quiet period.

![Three people editing one page](docs/images/collab.png)

What you type is not lost between Live edit and Reading: the browser keeps a
local copy until the server confirms it has your edits. If it cannot confirm
them, the header says **Not saved** and closing the tab asks first.

---

## Works offline

On a train, on a plane, on bad hotel Wi-Fi — keep writing.

- Pages and whiteboards you have opened stay editable without a connection.
- New pages and whiteboards can be created offline and appear in the tree
  straight away.
- Everything is kept on the device and reaches the server by itself when the
  connection returns — at the same address, with no duplicates.
- Nothing is lost if you switch pages or close the tab.
- An indicator in the header shows what is waiting to be sent.

![Writing a new page without a connection](docs/images/offline.png)

Data tables, forms and file uploads need a connection.

---

## Documents

A Markdown editor that does not make you think about Markdown. Three modes —
**Reading**, **Live edit** and **Source** — so that writers and engineers are
both at home.

![The editor with a diagram, a checklist and a callout](docs/images/editor.png)

- Callouts, checklists, tables with merged cells and colors, code blocks,
  collapsible sections, highlights, `++underline++`, and coloured status
  tags like `:status[Done]{color=green}`.
- Paste from Excel and Google Docs keeps tables and formatting; copying out of
  Live edit keeps it too.
- `[[` links a page, `@` mentions a person, `/` inserts anything.
- `::pagetree` puts a live tree of child pages right into the text.
- Outline and notes panel, backlinks, page icons and covers, templates,
  glossary terms with hover cards.
- Light and dark themes, following the system or chosen by hand.

![The same page in the dark theme](docs/images/document-dark.png)

---

## Diagrams you draw, not type

Mermaid diagrams come with a visual editor. You build the diagram on a canvas,
and Sotai writes the Mermaid code for you — or you type the code and watch the
canvas follow. Both sides stay in sync.

![The visual Mermaid editor](docs/images/mermaid.png)

- **Click to build.** A plus on a node adds a connected one, a plus on a link
  inserts a node into it, a handle drags a new link from node to node.
- **Nine diagram types from templates**: flowchart, sequence, classes, states,
  ER, Gantt, timeline, pie, mind map.
- **Code and canvas side by side**, full screen when you need room, and a
  readable message instead of a broken picture when the syntax is wrong.
- **Still plain Markdown.** The diagram is stored as an ordinary `mermaid`
  code block, so GitHub and GitLab render it too.

---

## Data tables

Spreadsheets that belong to the wiki: typed columns, saved views, filters and
sorting — a small database you can link from any page and query from any
agent.

![A roadmap as a data table](docs/images/table.png)

- Column types: text, long text, number, date, checkbox, select, status, user,
  link.
- Views as tabs, each with its own columns, order, widths, multi-column sort
  and `and`/`or` filters — including "me", "today", "this week".
- Edited together in real time, stored as Markdown in Postgres.
- Import and export; up to 20,000 rows per table.
- Formula columns such as `price * qty`. A formula can also read another table:
  `sheets.prices.filter(value.sku == sku).map(value.cost).sum()`.
- A folder with two or more tables is a workbook: its tables show as sheet tabs.

**Forms** turn a table into a questionnaire: every answer becomes a row. A
form can be public, so people answer without an account.

![A form that writes into a table](docs/images/form.png)

---

## Whiteboards

Excalidraw boards inside the wiki — architecture, flows, workshops. Drawn
together in real time and saved as SVG files that render anywhere.

![A whiteboard](docs/images/board.png)

The board above was not drawn by hand. An agent created it through MCP from a
short description of boxes and arrows; people then keep editing it like any
other board.

**Reactions.** Select a shape in Edit mode and a small button appears at the
corner of its selection frame: pick an emoji (✅ ❌ 🔧 for yes, no and in progress, or 👍 ❤️ 😂 🎉 🤔 👀 🔥 👏)
and a counter chip shows under the shape.
Click a chip to add or remove your own; point at it to see who reacted.
Reactions are live for everyone on the board, and people who can only view it
(or are in View mode) see them too but cannot click them. They are kept with the board's live state, not in its SVG file.

---

## Graph

Every link between pages is already in the index, so Sotai can draw it. Open
**Graph** under the tag tree and the space appears as a map: pages are nodes,
links are edges, and the biggest hubs carry their names.

![The graph of a space: pages as nodes, links as edges, folders as colours](docs/images/graph.png)

- **Labels follow the zoom.** At the overview only the top hubs are named;
  zoom in and more titles fade in, never one on top of another. A hovered or
  selected page and its neighbours always keep their labels.
- **Tree structure included.** A "Tree structure" toggle adds the page tree as
  dashed lines, so a nested space is not a cloud of unconnected dots. A page of
  another space you may open shows up with its space in its name, in its own
  colour.
- **A local graph beside every document.** The page and its neighbours one to
  three links away, in, out or both, in the right-hand panel; click a node to
  open the page, or expand it to full size.

![A page with its local graph in the side panel](docs/images/graph-local.png)

- **Filters in the search grammar** (`tag:`, `in:`, `kind:`, `prop:`), colour
  groups by top folder, page kind, tag or your own query, and the layout forces
  are settings of the graph, remembered per space.
- **Access is applied in the query.** A page you cannot open is never a node, a
  ghost or an edge. The graph is built on the server from the page index (5,000
  pages in about 150 ms) and the drawing code loads only when a graph is opened.
- **Agents can read it too.** The MCP tool `sotai_get_graph` returns the same graph, and
  the built-in assistant uses it.

The limits (10,000 pages, no graph on public sites) are in
[docs/LIMITATIONS.md](docs/LIMITATIONS.md).

---

## Bases

A base queries pages in one space. It can show a table, cards or a list with
filters, formulas, sorting and grouping. Each reader sees only pages they may
open. Editors can change page properties in cells and configure the base.
The base definition is YAML stored in Postgres.

## Properties and a shared timer

**Properties on every kind of page.** The thin "Properties" row above a page now
appears on data tables, forms, boards and files, not only documents. A board keeps
its properties in Postgres, and they work in
search (`tag:`, `prop:`), the tag tree and MCP like any other.

![The properties of a whiteboard, edited in the page header](docs/images/properties-board.png)

**A timer that belongs to the page.** The clock icon in the header starts a
countdown (1, 3, 5 or 10 minutes, or your own) that everyone who has the page open
sees and hears end together, for a workshop or a retro. Editors control it, readers
watch.

![A running timer in the page header, with its pause, +1 minute and reset controls](docs/images/timer.png)

---

## Document preview

PDF, Word, Excel and PowerPoint files are pages too. Drop one into the tree
and it opens right inside Sotai — no download, no other application, no
conversion on the server.

![A PDF previewed inside Sotai](docs/images/pdf.png)

![A Word document previewed inside Sotai](docs/images/docx.png)

- **PDF** in the browser's own viewer: thumbnails, zoom, search, print.
- **Word, Excel and PowerPoint** rendered in the browser.
- The file appears in the page tree under the same access rules. Its bytes
  live in the asset store.
- Open in a new tab or download with one click.
- Sotai never rewrites your file: what you uploaded is byte for byte what is
  stored.
- **A new version of the file, same page.** "Replace with new version…" in
  the tree menu, the button in the page header, or drag a file onto the open
  page. The page keeps its link, place in the tree and access; the new file
  may even be another type (a deck that became a PDF), and links to it from
  other pages are rewritten. A toast offers Undo.
- **Every version stays.** Each replace creates a version. The page history
  lists the versions with their file name and size, lets you download any of
  them (or preview a PDF) and restore one, which creates a new version.

These files are for viewing: they are not edited in Sotai, and search finds
them by title.

---

## Sotai AI

An assistant in the side panel that works with your wiki, not next to it.

![The assistant adds a row to the roadmap and answers from the data](docs/images/ai.png)

In the screenshot the assistant was asked to add an initiative to the roadmap
and say which ones are urgent. It read the table's schema, inserted the row —
it appears in the table on the left — and answered from the data.

- **Ask** — read-only. Find, summarize, compare, explain across the pages you
  have access to.
- **Agent** — reads and writes. Drafts a page, updates a table, draws a board,
  builds a form, restructures a section — inside your rights, never beyond them.
- **Runs live on the server.** Close the browser and the work continues; come
  back and pick up where it was.
- **The same tools as everyone else.** The assistant works through the very
  tools an outside agent gets over MCP — there is no second, weaker
  implementation, and in Ask mode the write tools are switched off on the
  server, not just hidden.

**It builds forms and tables, not only text.** Ask for "a lunch poll with a
required name, a cuisine and a yes/no for Friday" and the agent creates the form
and the table its answers land in, with the same steps as the form editor.

![Sotai AI in Agent mode has built a form, and the form is on the page next to the chat](docs/images/assistant-form.png)

### Is the assistant actually helping?

Sotai collects three signals about answer quality, without asking anyone to
fill in a form:

- **👍 / 👎 on an answer.** Every saved assistant answer can be rated
  "Helpful answer" or "Not helpful". One rating per answer, and you can change
  or remove it.
- **A short survey.** After every third answer in a conversation the panel
  asks "Did the assistant solve your question?" — Yes, Partly, No or Not now —
  with an optional comment.
- **Questions without an answer.** When the pages do not contain the answer,
  or the assistant is not sure of it, it records the question and what was
  missing — briefly, with links to the pages it did read — then still answers
  the person plainly.

Instance administrators see all of it on one page, **Assistant analytics**
(`/admin/assistant`, from the account menu): the conversations with their
ratings and survey results, and a second tab, "Questions without an answer",
which is a ready list of what your documentation is missing — the person's own
words first, the assistant's restatement below, and links to the pages
the assistant read. Both tabs filter by space,
user and date. A space administrator sees the same page limited to the spaces
they administer: only conversations that ran there, and only the messages of
those runs. An administrator can open a conversation to read it; the
conversation page lists who opened it and when, and every opening is written
to the audit log. Other people do not see this page.

![Assistant analytics: the list of questions the pages could not answer, with the person's words, the space and what is missing](docs/images/assistant-unanswered.png)

### Your own agent in every space: `.agent`

Every space has a `.agent` folder. Whatever you put there becomes the
assistant's instructions **for that space** — and it is written as ordinary
Sotai pages, not as configuration.

- **Build an agent by writing pages.** Its role, its tone, the glossary, the
  rules it must follow, the templates it should use, the process it should
  walk people through.
- **A different agent for every team.** The support space gets an agent that
  answers like support. The engineering space gets one that knows the release
  process. Legal gets one that never improvises. Same Sotai, different
  agents.
- **Versioned like everything else.** The instructions live in Postgres: you can
  see who changed the agent's behavior, review the change, and roll it back.
- **Owned by administrators.** Only space administrators see and edit
  `.agent`; everyone else just gets a better assistant.

The instructions apply to every run in the space, in Ask and Agent modes
alike.

### Bring your own key

Sotai does not resell AI and does not mark it up. The assistant runs on a
Cursor key: your own, or one that an administrator provides for a space or for
the whole instance. Whoever owns the key pays.

| Provider | Status |
|---|---|
| Cursor | **available** — each person connects their own key, or an administrator provides one for a space or for the whole instance |
| Others | not supported yet |

**Who pays.** A run uses the first key that exists: the person's own key, then
the key of the space, then the key of the instance, then `CURSOR_API_KEY` from
the server environment. A space administrator sets a space's key (space menu,
"Sotai AI key"); an instance administrator sets the instance key and can turn
personal keys off, so everyone uses the shared one. Shared keys are stored
encrypted and are never shown again after saving; every change is in the audit
log. Visitors of a [public site](#publish-a-space-as-a-website) have no key of
their own, so their questions run on the key of the space, of the instance or
of the server environment, in that order.

Without a key everything else in Sotai works as usual.

---

## Built for agents

**MCP server.** 40 tools over `/mcp`: list and search spaces, read and write
pages, build forms, edit data table columns and views, read a page's outline, tags, properties and links, list a space's tags and
property keys, rename a tag, set page properties, find unresolved links
and orphan pages, read the link graph, query, create and edit Obsidian bases, create and edit whiteboards, query and update data tables,
read history.
Connect with a personal access token, or through OAuth 2.1 from clients that
run in a vendor's cloud (claude.ai, Claude Desktop, ChatGPT). `sotai_search` and
`sotai_fetch` are there for ChatGPT deep research.

```bash
claude mcp add sotai --transport http https://wiki.example.com/mcp \
  --header "Authorization: Bearer folio_pat_…"
```

**Ready-made setups.** Files for Claude Code (a plugin and a skill), Cursor,
VS Code, Codex, n8n (two importable workflows), Open WebUI, ChatGPT and Claude
live in [integrations/](integrations/): configs with placeholders, rules for
the agent and step-by-step instructions.

**Markdown for an agent.** Any page — with its child pages, if you want — is
one link that returns clean Markdown. No scraping, no HTML, no login flow:

```bash
curl https://wiki.example.com/share/<token>.md
```

![Sharing a page as Markdown for an agent](docs/images/share.png)

**Export in the formats agents and people need**: Markdown, YAML, PDF, DOCX,
or a zip of a whole space.

For claude.ai or ChatGPT, add `https://wiki.example.com/mcp` as a custom
connector, sign in to Sotai and allow the requested scopes on the consent
page. The connector acts with your rights and its writes create versions in Postgres. Steps: [docs/MCP.md](docs/MCP.md#oauth-connect-from-claudeai--chatgpt).

**Safe by design.** A token or an OAuth grant never has more rights than its
owner, a `read` token cannot write, and administrative actions are not
available to either at all. Details: [docs/MCP.md](docs/MCP.md).

---

## Moving from Confluence

Point Sotai at a Confluence page or a whole tree and it brings the pages over
as Markdown — with images, code, checklists, and panels converted into
callouts. Pages come from Confluence Cloud and from on-premises
installations; whiteboards from Confluence Cloud become Excalidraw boards.

Run a test import first: not every macro has an equivalent.
[What is not there yet](docs/LIMITATIONS.md) is written down honestly.

---

## Access management

Who sees what is decided in one place, and it is visible at a glance.

![The access matrix: people and spaces](docs/images/access.png)

- **Roles per space**: administrator, editor, viewer.
- **Private, open or public spaces.** A private space is visible to its members
  only. A space open to the instance gives every signed-in person read access,
  and edit rights still have to be granted. A public space is also readable by
  anyone on the internet as a website, see
  [Publish a space as a website](#publish-a-space-as-a-website).
- **The access matrix.** People down the side, spaces across the top, a role
  in every cell. Change one cell or many at once.
- **An administrator is not a reader.** The instance administrator manages
  people and access but does not see the content of a private space they are
  not a member of. They can grant access to themselves — and that is written
  to the audit log and marked for everyone to see.
- **Audit log.** Every grant, revoke and visibility change is recorded with
  who did it and when.

**Page-level access.** Any page can be narrower than its space: open to all
members, to you only, or to selected people with view or edit rights.

![Access to a single page](docs/images/page-access.png)

**Getting people in**

- **Invitations by link**, the only way to get an account. An instance
  administrator creates one for one email address. It works once, expires
  (7 days by default) and can be revoked.
- **Access requests.** Someone who opens a space they cannot see can ask for
  access; administrators are notified at once and choose the role.
- **Sign in with Microsoft** (Entra ID), limited to the tenants you list. A new
  person gets an account and no access until someone grants it.
- **Deactivate** an account without deleting what the person wrote.

**Sharing outside**

- Read-only share links for people without an account: one page or a
  whole subtree (pages with their own access restrictions are left out),
  revocable at any time.
- Forms that accept answers without an account.

**For agents and scripts**

- Personal access tokens with `read` or `write` scope, or an OAuth connection
  from claude.ai, Claude Desktop or ChatGPT (removable under "Connected apps").
  A token never has more rights than its owner, and administrative actions are
  not available to tokens at all.
- The `.agent` folder is visible to space administrators only.

---

## Publish a space as a website

One setting turns a space into a read-only website for people without an
account. Open the space menu, choose **Publish as website** and make the space
public. It is the same space, not a copy: edit a page and the site shows the
change. Signed-in people read a public space the way they read any space that is
open to the instance. You can publish a documentation portal, handbook or
changelog.

Open the space menu and choose **Site & PDF settings…** to edit the title,
description, language, favicon, logo, stylesheet and PDF headers and footers.
Postgres stores the settings; the asset store holds images and fonts. Search
engines get page metadata, `robots.txt` and `sitemap.xml`. The publishing dialog
sets indexing and the primary address.

| Address | When it works |
|---|---|
| `https://wiki.example.com/public/<space>` | Always, as soon as the space is public. Nothing to set up. |
| `https://<label>.sites.example.com` | When the operator sets `PUBLIC_SITES_DOMAIN=sites.example.com` and the space administrator picks a label. Needs wildcard DNS, a wildcard certificate and a reverse proxy that routes those hosts to Sotai. |
| `https://docs.example.com` | A custom domain for one space: a CNAME to the host of your Sotai, and the reverse proxy routing that host to Sotai, with a certificate for it. |

- **What visitors get.** The page tree, search inside the space, documents,
  data tables (live, read-only), whiteboards as pictures, forms (view only) and
  PDF and Office files, with breadcrumbs and a layout for phones.
- **Downloads** as Markdown, PDF or DOCX, switched on per space.
- **Ask Sotai AI**, switched on per space: visitors ask questions and the
  assistant answers in Ask mode only, from the public pages of that one space,
  on the key of the space or the instance. It cannot change anything, and
  questions are rate limited per address and per site.
- **What is never published.** Pages with their own access restrictions, the
  `.agent` folder and templates. A restriction is not inherited by child pages,
  so check the tree before you publish and lock every page that must stay closed.
- **Who can publish.** Space and instance administrators, from the browser. The
  decisions (who sees the site, where, downloads, Sotai AI, indexing) live in
  Postgres; site appearance also lives in Postgres and is changed by space
  administrators.
- **Search engines.** Each page carries its own title, description, Open Graph
  tags and canonical link, and a page with `unlisted: true` in its front matter
  stays out of the sitemap.
- **Not yet.** There is no PDF preview before saving, `site.css` cannot load
  external fonts or images (put them in `.folio/assets/`), and the rate limits
  are counted per server process.

What the operator sets up for subdomains and custom domains:
[docs/INSTALL.md](docs/INSTALL.md#public-sites). Limits:
[docs/LIMITATIONS.md](docs/LIMITATIONS.md).

---

## Run it

You need [Docker](https://docs.docker.com/get-docker/) and
[Git](https://git-scm.com/downloads). Nothing else.

```bash
git clone https://github.com/joshka0/sotai.git
cd sotai
docker compose up -d
```

The first start builds the application and takes a few minutes. Then open
<http://localhost:4870> and create the first account — it becomes the
administrator. Before that, set `FOLIO_BOOTSTRAP_ADMIN_EMAIL` in `.env` and use
that address.

Choose Confluence import, a blank space or the starter template. Imported
content has a report with page links and any failures. You can start a short
tour from the user menu or quick switcher.

| Where | How |
|---|---|
| Your computer | `docker compose up -d` |
| A server or VPS | one command from the published image: [`deploy/vps`](deploy/vps/), or the compose file above plus `--profile https` for automatic HTTPS |
| Coolify, Railway, Render, DigitalOcean, Dokploy, CapRover, Easypanel, Portainer, Fly.io | ready-made kits in [`deploy/`](deploy/), see [One-click and PaaS](docs/INSTALL.md#one-click-and-paas) |
| Any other container platform | from the `Dockerfile`, with PostgreSQL, Redis and a persistent volume — see [requirements](docs/INSTALL.md#other-platforms) |
| Vercel, Netlify and other serverless hosting | not supported — Sotai is a long-running server that holds live connections |

The kits in `deploy/` run the published image `ghcr.io/joshka0/sotai` (amd64
and arm64). Domains, HTTPS, updates and backups: [docs/INSTALL.md](docs/INSTALL.md).

**No telemetry.** A Sotai you run sends nothing about its use to anyone: no
analytics library is loaded and no connection is opened to the Sotai authors or
to a third party. There is one opt-in exception for people who run a public
instance: set `FOLIO_POSTHOG_KEY` to a PostHog project of your own and Sotai sends
anonymous events (page kinds, space slugs, never content). Without that key
nothing happens. The same holds for the optional error reporting to a Sentry
project of your own (`SENTRY_DSN`, with a "Report a problem" menu item and an
optional recording of recent actions with all text masked, off with
`SENTRY_REPLAY=0`): no DSN, no library, no connection. Details:
[docs/INSTALL.md](docs/INSTALL.md#optional-analytics-hook-off-by-default) and
[docs/INSTALL.md](docs/INSTALL.md#optional-error-reporting-off-by-default).

---

## Built by agents, and not hiding it

Sotai is written by AI coding agents. A human product owner decides what to
build, tries every change in the browser and decides what ships; agents plan
the work, write the code and the tests, and document what they did.

We publish how it is made, not only what was made:

| File | What it is |
|---|---|
| [AGENTS.md](AGENTS.md) | How the work is organized and the rules agents follow in this repository |
| [docs/HANDOFF.md](docs/HANDOFF.md) | The current state: how Sotai is put together, what must never break, what is open, and the lessons that cost us something to learn |
| [DEV-PLAN.md](DEV-PLAN.md) | What has been built, in the order it was built, and what comes next |

If you are building with agents yourself, this repository is a worked example
of a non-trivial product made that way. If you only want a wiki, none of it
gets in your way.

---

## Documentation

- [Installation, HTTPS, updates, backups](docs/INSTALL.md)
- [Features](docs/FEATURES.md)
- [What is not there yet](docs/LIMITATIONS.md)
- [MCP and REST for agents](docs/MCP.md)
- [Changelog](CHANGELOG.md)

## Development

```bash
cp .env.dev.example .env
docker compose -f docker-compose.dev.yml up -d   # PostgreSQL, Redis, MinIO
npm install
npm run dev                                      # http://localhost:4871
```

Node.js 24 or newer. See
[CONTRIBUTING.md](CONTRIBUTING.md) — and [AGENTS.md](AGENTS.md) if your
contributor is an agent.

## Names inherited from Folio

Sotai keeps some names from upstream Folio because live deployments, issued
tokens and registered apps depend on them. They are not product branding and
will not be renamed:

- environment variables in the `FOLIO_*` namespace (for example
  `FOLIO_SECRET`, `FOLIO_BOOTSTRAP_ADMIN_EMAIL`);
- the `folio_pat_` prefix of personal access tokens (and `folio_oat_` /
  `folio_ort_` for OAuth tokens);
- the `.folio/` folder for space assets and site settings;
- the Entra delegated API scopes `Folio.Read` and `Folio.Write`;
- browser storage names such as the `folio-offline` IndexedDB database.

`server/sotaiKeptNames.test.ts` checks that each of them keeps working.

## Help and security

Questions and bug reports: [SUPPORT.md](SUPPORT.md). Please report
vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). The upstream Folio copyright notice is kept in
[LICENSE](LICENSE); [NOTICE](NOTICE) lists third-party notices.

Sotai AI's Cursor runtime uses [`@cursor/sdk`](https://www.npmjs.com/package/@cursor/sdk),
which `npm ci` installs from npm as a runtime dependency and the Docker image
includes. It is proprietary software, © Anysphere Inc., and is not covered by
Sotai's MIT License. The assistant calls it only when a Cursor key is
configured; without a key, everything else in Sotai works as usual.

Contributors follow the [Code of Conduct](CODE_OF_CONDUCT.md).
