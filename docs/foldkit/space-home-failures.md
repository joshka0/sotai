# Space home failure list

This list is an input to the stage 3 acceptance cases for `/s/:space`. An independent
author derives the checks. The route is native Foldkit: `web/src/app/spaceHome/page`
and the root files `web/src/app/fk/root/spaceHome*.ts`. It replaced the React route
`SpaceHome.tsx` and its panel, whose behavior SH-14 to SH-25 record. The page renderer
(`PageContent`, drawn by the island above the panel), shell and server remain
authoritative for their own behavior.

## Resolution and access

- SH-01: Resolving `index.md` succeeds but the route shows the wrong page,
  changes the space-root URL, or starts a tree fallback unnecessarily.
- SH-02: Resolving `index.md` returns 404, the tree has a root `home`,
  `index.md` or `README.md` page, but the route fails to open that page.
  A nested README must not become the space home.
- SH-03: Resolving `index.md` returns 404 and the tree has no root page, but
  the route says the space is missing instead of showing its root listing.
  Unwrap the server's synthetic root and exclude only root `_templates`.
- SH-04: Both resolution and tree lookup fail for a missing space, but the
  route shows content or offers a request for access to a nonexistent space.
- SH-05: Resolution returns 403, but the route says 404, leaks page or tree
  data, prints the server's raw text, or omits the existing request-access
  behavior for a non-member. Preserve the already-has-access and send states.
- SH-06: A 401 fails to notify the existing authentication owner, leaves the
  prior user's page visible, or lets a late response restore private content.
- SH-07: Another server or network error is not localized, keeps loading
  forever, or is mistaken for a missing or forbidden space.
- SH-08: A route, user or locale changes during lookup, or the page unmounts,
  but an old response, timer, listener or mounted page changes the new view.
- SH-09: An empty, malformed or wrong-shaped resolve, space-list or tree
  response reaches the view as valid data. Valid extra fields remain accepted.

## Page, listing and navigation

- SH-10: A selected home page loses the existing page renderer, editor,
  permissions, header, history, offline or comment behavior, or receives a
  wrong page id. Its lifetime must end when the route changes or unmounts.
- SH-11: A root listing has the wrong title, entries, order, icons, duplicate
  title handling or folder actions. The cases in `folder-view-failures.md`
  also apply to this listing.
- SH-12: An imported space has an `importJobId`, but its report link is
  missing, points at another job or space, or fails to navigate. A space
  without one must not gain a report link.
- SH-13: Failure to load the optional space metadata hides the resolved home
  or root listing. Loading, error and fallback states must keep the current
  text, classes, translations and accessible controls at desktop and phone
  widths in both themes.

## Panel, first steps and shell

The panel under the root page or the root listing, and the first steps in it, are in the
React code and not in SH-01 to SH-13. The panel files are `panelView.ts`, `steps.ts`,
`sections.ts` and `observed.ts` in `web/src/app/spaceHome/page`.

- SH-14: The panel shows before the tree has answered, shows a part of a failed or
  partial tree as valid, or shows for a 403, a failed lookup or a missing space and
  names a page of the space there. It must ask nothing of the server in those cases.
  A tree that is fetched again (a page made elsewhere, a write here) must update the
  counts, sections and recent list without a reload, and the tree is asked once.
- SH-15: The facts line counts the wrong pages. It counts every page of the space,
  the root home included, and no folder, no root `_templates` and no root `.agent`
  entry. "1 page" and "N pages" follow the language's plural forms (Ukrainian has
  one, few, many and other). "Last updated" names the newest valid update time, in
  words ("just now", "5 minutes ago", "2 days ago"), then as a date after 30 days,
  in the interface language. A change in the future reads "just now". No invalid
  date shows as "Invalid Date" or `NaN`, and the date part is left out when no page
  has a valid one. A very large or deeply nested space must not freeze the page.
- SH-16: The recent list is not the 8 newest pages, newest first, with ties by title.
  It must leave out folders, the root `index.md` or `README.md`, and pages without a
  valid date, and list no page twice. Each row has the title as text (never markup),
  the title of the nearest parent folder (none at the top level), a `time` element and
  a link to `/s/:space/p/:id`. With no row, the empty text "No other pages yet." shows.
- SH-17: The section tree shows when a root page exists. Without one the listing already
  carries those rows, so the tree must not repeat them. It lists the top-level entries
  without the root home, `_templates` and `.agent`, as a tree with an accessible name.
  A row label is the title, the file name when two siblings share a title, and the file
  name when the title is empty. A page icon (emoji) replaces the kind icon, folders
  included, and icons are hidden from a screen reader. A click or Enter opens a page at
  `/s/:space/p/:id` and a folder at `/s/:space/d/:path`. A chevron opens or closes a
  branch without opening the row. The tree is one Tab stop: Down and Up move, Right
  opens a branch and then enters it, Left closes it and then leaves it, Home and End
  jump, Space and Enter open the row. The next Tab leaves the tree. A tree that is
  fetched again keeps its open branches and the focus on its row. With no entry, the
  empty text shows.
- SH-18: The folder actions are in the wrong place or twice. With a root page they sit
  at the top of the panel. With a listing they belong to the listing and the panel has
  none. They show only once the node answer for the space is in. New page, New folder
  and Access show to a viewer who may create (Access to every viewer), and Move and
  Delete never show for a space root. The parent of New folder is the space slug, the
  path of New page is the root (`''`), and the Access dialog is the space's.
- SH-19: The first steps have the wrong rule. The block shows only while a step is open,
  and no step shows until all the data it needs is in, all at once. "Edit the home
  page" shows only for a root `index.md` (never a README) that has a history, and is
  done when its last change is more than 2 seconds after its first version. "Add a
  page" is done when a page other than the home exists (no folder, template or
  `.agent` page counts). "Plan work on a board" is done when one of the first 20 bases
  has a board view, and is left out when none has and one could not be read. "Invite
  someone" shows only when the node answer carries a people count, and is done with more
  than one person. "Ask AI" shows only where the assistant is enabled for the space
  (Bedrock, or Cursor with a key or personal keys), and is done once the viewer has a
  conversation. The current step is the first open one, and a done step after it keeps
  its tick. Each step has a name for a screen reader that says done or to do. Nothing
  is stored in the browser.
- SH-20: A viewer sees steps, or an editor does not. The role is the session's role for
  the space, or the space list's role when the session has none, and a change of
  either follows. A viewer gets no steps, and the page asks for no history, bases,
  node or conversations for a viewer. The facts, sections and recent list still show.
- SH-21: "Plan work on a board" does not open the New page dialog with Task board chosen,
  stacks a second modal on an open dialog, or navigates by itself. A viewer cannot use it.
- SH-22: One failed or slow read hides more than its own step. A refused history, node,
  settings, base or conversation list leaves only its own step out, with no error text.
  A history that never answers must not delay the facts, sections or recent list.
- SH-23: The tab title is wrong. A 403 is titled "No access" and a missing space is
  titled "Not found", each with the product name. The listing and the loading and
  failed states keep the product name. The root page names itself.
- SH-24: The report link and the panel are out of place. With a root page they sit under
  the page and take no more height than they need, so no blank screen follows. A
  listing is full height and centered states (403, 404) are centered.
- SH-25: A language change leaves the panel, steps, dates, plurals or the 403 and 404 texts
  in the old language.

## Existing test ownership

When the Foldkit page replaces the React route, these cases replace the
React-only `web/src/app/routes/SpaceHome.test.tsx` checks:

| Existing test | Failure item |
| --- | --- |
| Renders `index.md` | SH-01 |
| Falls back to root README | SH-02 |
| Shows a synthetic root listing | SH-03, SH-11 |
| Reports a missing space when tree lookup also fails | SH-04 |
| Shows no access with a request button on 403 | SH-05 |
| Localizes other server errors | SH-07 |

SH-14 to SH-25 replace the deleted React tests `SpaceHomePanel.facts.test.tsx`,
`SpaceHomePanel.getStarted.test.tsx`, `SpaceHomePanel.route.test.tsx` and
`SpaceHomePanel.sections.test.tsx`. The React `SpaceHome.test.tsx` is deleted too.
