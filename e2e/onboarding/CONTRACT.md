# Onboarding: gate contract

This file names what `gate:onboarding` selects and observes where the product
has no surface yet. Build the onboarding to it. Everything else the gate
reaches through surfaces that exist today. Read it with the
[failure list](FAILURE-LIST.md): the failure list says what must not happen,
this file says where the gate looks.

The gate selects by role and accessible name first, then by the listed
`data-testid` or `data-hint` values. English text below is the English
bundle; other locales translate it.

## Routes and landing

| Route | Who | What the gate expects |
|---|---|---|
| `/` | instance admin, first run (no space exists) | The start screen. |
| `/` | user who reads at least one space | A redirect to `/s/<slug>` of a readable space. |
| `/` | user who reads no space, instance has spaces | The "ask your admin" page, at `/`. |

The gate decides "landed on a space home" by the URL `/s/<slug>` (no
further path) and a `main` landmark with an `h1`.

## Start screen

- Container: `data-testid="start-screen"`.
- One `h1`. It has focus when the screen opens (`tabindex="-1"` is fine).
- One `role="radiogroup"` with an accessible name, holding exactly three
  `role="radio"` elements named **Import from Confluence**, **Start blank**
  and **Use a template**, in that order. Roving tab index: one tab stop for
  the group, arrow keys move focus and selection.
- One button **Continue**. It opens the panel of the selected choice.
- No step counter, no `role="progressbar"`, no feature list, no AI text.

Each panel replaces the choice group in the same container. When a panel
opens, focus is on its `h1`. A button **Back** returns to the choice group.

| Choice | Panel content the gate uses | Result |
|---|---|---|
| Start blank | textbox **Space name** (prefilled), button **Create space** | One space; the browser lands on its home. |
| Use a template | list `data-testid="template-preview"` with one `li` per item it creates, button **Create space** | One space with exactly the starter template content. |
| Import from Confluence | textbox **Confluence page URL**, textbox **Personal access token**, button **Start import** | `POST /api/import/confluence` with `auth.kind: "pat"`, then the import report. |

### Starter template

The preview lists these four items. Each `li` text contains the item name.
The created space contains exactly these, and nothing else (the gate reads
`GET /api/spaces/:space/tree` and `GET /api/spaces/:space/templates`):

| Item | Kind |
|---|---|
| Home | the space root page (`index.md`) |
| How we work | page at the top level |
| Runbooks | folder at the top level |
| Meeting notes | page template in `_templates/` |

## Import report

- `GET /api/import/jobs/:id` returns the existing `ImportJob` and, when
  `status` is `done` or `error`, a `report`:

  ```ts
  report: {
    imported: { id: string; title: string; url: string }[]; // url = /s/<space>/p/<id>
    skipped: { title: string; reason: string }[];
    failed: { title: string; reason: string }[];
  }
  ```

  A failed page does not end the job: the job ends `done` with the page in
  `failed`. A job that cannot read its root page ends `error`; its report
  has the root in `failed` with the reason.
- Route `/import/:jobId` shows the report. Counts:
  `data-testid="import-imported-count"`, `data-testid="import-skipped-count"`,
  `data-testid="import-failed-count"` (text is the number). Each failure is an
  `li` in `data-testid="import-failures"` with the page title and the reason.
  Each imported page is a link in `data-testid="import-pages"` to its
  `/s/<space>/p/<id>`.
- When the job ends, the start screen navigates to `/import/:jobId`.
- The home of the space an import created has a link named **Import report**
  to `/import/:jobId`. This holds for a partial import too.
- Import jobs and their reports are stored in Postgres. After a server
  restart, `GET /api/import/jobs/:id`, `/import/:jobId` and the space-home
  link answer as before (A8). The gate starts the A8 import through
  `POST /api/import/confluence`.

## "Ask your admin" page

- Container: `data-testid="no-space"`, one `h1` with focus on open.
- A button **Sign out** that ends the session.
- It names no space. Every other button and link on it answers below 400.

## Empty states

- An empty space home: `h1` text equals the space name. For an editor,
  `main` has a button **New page**. A viewer sees no button or link named
  **New page**, **New folder**, **Upload file**, **Create …** or **Add …** in
  `main`.
- Empty space, empty folder, a search with no result (quick switcher), and an
  empty trash: one `data-testid="empty-state"` element, whose text is one
  sentence.

## Hints

- One-time hints with ids `ask-ai`, `graph` and `table`. Each is an element
  `[data-hint="<id>"]` that appears the first time the user opens the
  **Ask AI** panel (sidebar button **Ask AI**), the space graph
  (`/s/<space>/graph`) or a data table page.
- Each hint has `data-hint-target`, a CSS selector of the control it
  explains. That control is visible and the hint does not cover its centre.
- A button **Dismiss tip** inside the hint dismisses it.
- A hint takes no focus and does not block pointer or keyboard input to the
  page (no `aria-modal`, no `inert` on the page, no overlay).
- Storage, read by the gate: `GET /api/auth/state` returns
  `user.dismissedHints: string[]`. Dismissing writes it with
  `PATCH /api/me/preferences` `{ "dismissHint": "<id>" }`. It is per user and
  server side, so it holds across reload, sign-out and another browser.

## Tour

- Driver.js `1.10.2`, an exact dependency in `package.json`. The gate reads
  its default DOM: `.driver-popover`, `.driver-popover-title`,
  `.driver-popover-description`, `.driver-popover-next-btn`, and
  `.driver-active-element`.
- Two entry points only: the **User menu** menu item **Take the tour**, and
  the quick switcher (Cmd-K / Ctrl-K) action **Take the tour**. No other
  control on any screen has "tour" in its accessible name.
- At most six steps. Escape ends it. When it ends, focus is on the control
  that opened its entry point (the **User menu** button).

## Instance with AI off

- AI is off when the instance runtime is `off` (D1 and ADR 0016).
  The instance admin selects it through `PUT /api/admin/assistant/runtime`
  with `{ "runtime": "off" }`. The server has no `CURSOR_API_KEY`.
- With AI off, the app shows no **Ask AI** control, no `ask-ai` hint, and no
  tour step whose title or text names AI or the assistant.
- With runtime `cursor` and personal keys allowed, the **Ask AI** control
  and the `ask-ai` hint appear. The populated fixture selects Cursor first.
- Hint and tour text never names an API key, a model or an AI provider.

## Locale files

- Onboarding UI lives in `web/src/app/onboarding/` and uses `app` bundle keys
  under `onboarding.`.
- No locale keeps `onboarding.features`, `onboarding.ai`,
  `onboarding.progress`, `onboarding.start.git` or `onboarding.start.gitAction`,
  and no locale value says "Everything lives in Git".
- Every `onboarding.*` key in the English bundle exists in every other app
  locale, and every `t('onboarding.…')` literal in `web/src/app/**` exists in
  the English bundle.

## Removed tests

A test of a removed wizard step may go. List each removed or changed test
file in `e2e/onboarding/REMOVED-TESTS.md`, one line each:
`` - `path/to/file.test.tsx`: <reason> ``. R3 accepts only listed files.
