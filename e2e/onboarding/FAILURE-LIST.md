# Onboarding: failure list

This list is the contract for onboarding layer 1. A separate gate author turns
it into `gate:onboarding`. The implementer never edits the gate.

Source: the onboarding audit and the operator's answers of 2026-10-26
(summary `2026-10-26-1402-effect-folio-onboarding-plan`).

The gate starts the real app on an empty database and drives it in a real
browser (Playwright, Chromium) at 1440x900 and 390x844, in light and dark
mode. It creates users only through the paths the app has: the first-admin
sign-up, invite acceptance, and OIDC first sign-in. SCIM creates no users; it
manages groups and deactivates users with `PATCH /scim/v2/Users/:id`. Each
item is a failure. The gate passes when none happens.

## Terms

- **Instance-wide space:** a space with visibility `instance`. Every active
  user reads it as a viewer through the `everyone` group (group 0). This is
  the "open to all members" choice; it already exists.
- **Space creator:** a user for whom the authorization kernel accepts
  `CreateSpace`.
- **First run:** the instance has no space at all. It is not "this user sees
  no space". `RootRedirect.tsx` and `Onboarding.tsx` use the second meaning
  today, which causes audit problems 1 and 2.

## Invited users

| Id | Failure |
|---|---|
| I1 | A user who can read at least one space (explicit member or instance-wide) opens `/` and does not land on a space home. |
| I2 | A user who is not a space creator sees a control that creates a space: the start screen, a create-space button, or a **Skip** that creates. |
| I3 | A user who can read no space, on an instance that has spaces, does not land on the "ask your admin" page. That page fails if it lacks a working sign-out, offers any action that returns 4xx, or names a space the user cannot read. |
| I4 | A user waits on the "ask your admin" page. An admin then makes a space instance-wide, or adds the user to a space. The user reloads `/` and does not land on that space home, or must sign out first. |
| I5 | A user created by any path (invite, OIDC first sign-in) does not read every existing instance-wide space as a viewer on first load. |
| I6 | A user disabled by an admin, or deactivated through SCIM `PATCH /scim/v2/Users/:id` with `active: false`, reads an instance-wide space. |
| I7 | The invite acceptance form asks for a theme, or blocks sign-up until one is chosen. The new account does not start on the System theme. |

## First admin

| Id | Failure |
|---|---|
| A1 | On first run, the instance admin does not see one start screen with exactly three choices: import, start blank, use a template. The screen has a step counter, a feature step or an AI step. |
| A2 | The start screen appears to anyone when the instance already has a space. |
| A3 | **Start blank** does not create exactly one space and land on its home, ready to add a page. |
| A4 | **Use a template** creates content other than the template declares, or does not show what it will create before it creates it. |
| A5 | **Import** does not start the existing Confluence import job. When the job ends, the admin does not see an import report with counts of imported, skipped and failed pages, each failure with its reason, and a link to every imported page. |
| A6 | A failed or partial import leaves the admin with no report, or with a space that has no link to its report. |
| A7 | Leaving the start screen by back, reload or sign-out creates a space or a page. A double click or a reload during a request creates two spaces. |

## Help in context

| Id | Failure |
|---|---|
| H1 | A tour, a feature screen or an AI screen opens without the user asking, at sign-up, first sign-in or first visit. |
| H2 | The first time a user opens Ask AI, the graph or a table, no one-time hint appears. |
| H3 | A dismissed hint appears again for the same user after reload, sign-out, or sign-in from another browser. |
| H4 | A hint takes focus, hides the control it explains, or blocks input to the page. |
| H5 | The tour cannot start from the user menu and from Cmd-K, or starts from anywhere else. |
| H6 | A tour step points at an element that is not on screen, has more than six steps, cannot end with Escape, or leaves focus outside the page when it ends. |
| H7 | The tour or a hint names an instance decision (an API key provider, for example) or a feature this instance turned off. With AI off, no AI hint or tour step appears. |
| H8 | The tour library is not Driver.js 1.10.2 (MIT), or adds a dependency under AGPL or GPL. |

## Empty states

| Id | Failure |
|---|---|
| E1 | An empty space home shows the slug as its heading, developer words (path, slug, repo, markdown file), or no main **New page** action for an editor. |
| E2 | A viewer sees a create action on an empty space or folder. |
| E3 | An empty space, folder, search result or trash does not say what belongs there in one sentence. |

## Accessibility and layout

| Id | Failure |
|---|---|
| X1 | A choice group on the start screen has more than one tab stop, does not move with the arrow keys, or shows no visible focus. |
| X2 | After an onboarding screen changes, focus is not on its heading. |
| X3 | An axe scan of the start screen, the "ask your admin" page, an empty space home, an open hint or an open tour step reports a WCAG 2.1 AA violation, in light or dark. |
| X4 | At 390x844 a control on those screens is clipped, or the page scrolls sideways. |

## Removed text

| Id | Failure |
|---|---|
| S1 | A locale file keeps a key of the removed wizard steps or an "Everything lives in Git" string, or a used key is missing from a locale. |

## No regression

| Id | Failure |
|---|---|
| R1 | An existing gate fails: `gate:theme`, `gate:authz-http`, `gate:offline-ids`, `gate:content-layer23`, `gate:ocr`, the sign-in gate. |
| R2 | `npm test` has a failure. |
| R3 | A test is deleted, skipped, loosened or given a longer timeout, except a test of removed wizard steps. Each such removal is listed with its reason in the onboarding report. |
| R4 | The Docker image does not build, or `deploy/smoke.mjs` fails. |

## Budget

One gate invocation within 20 minutes, plus `-- --regressions` within 60
minutes.

## Operator decisions 2026-10-26

- **Import:** the start screen offers Confluence import only. The Wiki.js
  importer stays a command-line tool (`tools/wikijs-import`) that an operator
  runs. A5 and A6 cover the Confluence path.
- **Template:** the product ships one starter space template: a home page, a
  "How we work" page, a "Runbooks" folder, and a meeting-notes page template
  in `_templates/`. A4 checks that template.
- **Instance-wide role:** instance-wide spaces stay read-only. An admin adds
  editors per space. I5 checks the viewer role.

## Amendment 2026-10-26 (coordinator)

- Superseded by D1 and ADR 0016 on 2026-10-27: H7 "AI off" means runtime
  `off`, selected through `PUT /api/admin/assistant/runtime` by the instance
  admin. In that state the app shows no **Ask AI** control, no `ask-ai` hint
  and no AI tour step. The hint fixtures select runtime `cursor` first.

## Amendment 2026-10-26 (coordinator): import report persistence

| Id | Failure |
|---|---|
| A8 | An import report or its space-home link is gone, or answers other than before, after the server restarts. Import jobs and their reports are stored in Postgres, not only in server memory. |
