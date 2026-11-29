# Shell parity failure list, part 4: page actions, share and access, dialogs, banner, offline, gaps

Continues `shell-parity-failures-1.md` (rules and sizing are there). Ids continue from SP-183. `docs/foldkit/stage3b-failures.md` S3B-69 to S3B-78 already cover duplicate or stale actions, no-page and local-page gating, and the table export view source. They are not repeated except where React behaviour adds detail.

## Page actions in the header

`web/src/app/header/HeaderActions.tsx`, `web/src/app/header/StarButton.tsx`, `web/src/app/header/CreateFormButton.tsx`, `web/src/app/header/PageAccessButton.tsx`, `web/src/app/files/ReplaceFileButton.tsx`

- SP-183: On a server page, the desktop order is history (when the page path is known), share (editor or admin), the file actions or **Export**, **Create form** (editor or admin, table page only), page access, and the page star.
- SP-184: A viewer sees history, export or the file open and download links, page access and the star. A viewer sees no share, no replace and no create form.
- SP-185: On a phone one **More actions** button opens a menu panel that holds the same buttons in one row. Each of those buttons still opens its own menu or dialog from there.
- SP-186: A file page (pdf or office) shows, in place of **Export**, an editor-only **Replace file** button, an **Open in new tab** link and a **Download** link. The links use the file address of the page. Replace behaves as in SP-55 and SP-56.
- SP-187: The page star has a label that names the action and the page noun, a tooltip and a pressed state. Starring and unstarring refresh the starred section.
- SP-188: **Create form** is off while it runs. On success the tree refreshes and the new form opens. On failure a toast shows the error text.
- SP-189: Each action is rebuilt for a new page id, so no dialog or typed value of the old page stays.
- SP-190: Action buttons are at least 40 px wide and tall on a phone.

## History

`web/src/app/header/HistoryButton.tsx`, `web/src/app/header/HistoryPanel.tsx`, `web/src/app/history.ts`

- SP-191: **History** opens a large dialog with the version preview on the left and the version list on the right. On a phone the list sits below the preview and has a limited height.
- SP-192: The list shows loading text, then a failure line with **Retry** that reads again, or an empty line for a page with no history, or one row per version in server order, newest first. Each row is one button with the revision and a relative date ("just now", minutes, hours, days up to 29, then a date in the interface language). The newest version is selected at first.
- SP-193: Choosing a row, by click or by keyboard, moves the current mark. Each row is one tab stop. Markers and connectors are not read aloud; a row says only its revision and date.
- SP-194: The preview header says "Version from" and the date and time in the interface locale. Under English the date reads day, month, year with a 24-hour clock (14/10/2026, 15:07:09).
- SP-195: A document version renders as read-only Markdown for this space and page. A whiteboard version shows its image with alt text, never as active markup. An empty version says so. A failed load says so.
- SP-196: For a document with an earlier version, **Show differences** toggles a line diff against the previous version, with added and removed lines marked by sign and colour. A very large pair shows all lines as removed and added. **Hide differences** returns to the preview.
- SP-197: A file version shows its file name, its size (bytes, KB, or MB with one decimal), a link that downloads exactly that version and, for a pdf, an inline preview of that version.
- SP-198: **Restore this version** shows only for an editor or admin and is off until the version kind is known. It asks for confirmation with the version's relative date, with different text for a file page. Cancel changes nothing.
- SP-199: A restore refreshes the page, the tree (a restored file can change its extension) and the history, shows a toast and closes the dialog. A failure shows an error toast and keeps the dialog.

## Share links

`web/src/app/share/ShareButton.tsx`

- SP-200: **Share** shows for an editor or admin. Opening its panel reads the links each time. The panel shows loading text, then the links, or a failure line.
- SP-201: A line says that links allow viewing the page and its readable descendants and never editing.
- SP-202: Each link shows its address as an outside link in a new tab, a **Copy link** button and a **Revoke link** button. With at least one link, a checkbox **As Markdown** (with a hint) switches both the shown address and the copied address to the Markdown address.
- SP-203: Copy shows an "copied" toast, or a "copy failed" toast when the clipboard is not available. The Markdown wording applies when the checkbox is on.
- SP-204: An optional expiry date and time (to the minute) can be set before **Create link**. The link carries that moment in UTC.
- SP-205: **Create link** is off while it runs and shows a creating label. It reads the links again, finds the new link, copies its address and shows "copied", or "created, copy it by hand" when copy fails. A failure shows an error toast.
- SP-206: **Revoke link** asks for confirmation, with a destructive style and text for view-only links. Cancel changes nothing. Confirm is off while it runs, then the list reads again. A failure shows a toast and keeps the link.

## Page access and members

`web/src/app/header/PageAccessButton.tsx`, `web/src/app/NodeAccessDialog.tsx`, `web/src/app/invites/InviteDialog.tsx`

- SP-207: **Page access** opens the access dialog for the page. For a person who may see it, the button also says **Restricted** or **Space members**. For others it shows only the lock and the plain label. A failed read gives the plain label and no retry.
- SP-208: The dialog for a space is titled "Access to" the space name. For a page it is titled with the page title in quotes. While it loads it says so. If the node is not available, an alert says so.
- SP-209: A person who can manage (a manager, or an instance admin) sees an add form: a people search, a role choice (viewer, commenter, editor, manager) and an **Add** (space) or **Invite** (page) button. Only an instance admin can search people. Others see a placeholder that says so.
- SP-210: The search lists at most eight matches by name or email and leaves out people who already have a role. A pick fills the field. Without a pick, the button gives a message. For a space it is off with a reason until a person is chosen.
- SP-211: An email address that matches nobody opens the invitation dialog for this space. This works for an instance admin only.
- SP-212: A manager or an admin sees the list of people with access. Others see a line that says a manager or an admin sees it. The list shows five rows and **Show N more** for the rest.
- SP-213: A row shows an icon or avatar, the name (with "(you)" for yourself), "Everyone", a group or an agent name, and an email or "Added here". For a space, the row says what the role does.
- SP-214: A manager can change a role from a select on every row except their own. The last select option is **Remove access**. A space row also has **Revoke access**. A person without the right sees the role as text.
- SP-215: A page that follows its space shows a fixed row "Everyone in" the space with people and editor counts.
- SP-216: A manager of a page sees a choice **Who can open this page** with two cards: same as the space (with counts) and only the people added here (with the count). An instance admin who is not a manager of the page sees the choice off, with a note.
- SP-217: Every change saves at once and refreshes all data. Controls are off while a change runs. An error shows in an alert and keeps the dialog. For a space the footer counts people, managers and editors. For a page it says "You manage this page" to a manager.
- SP-218: The invitation dialog lists the invitations for this space with email, grants, "accepted" mark and expiry date in the interface locale, each with **Revoke** that asks for confirmation.
- SP-219: **Create link** in the invitation dialog asks for a role (for the fixed space), an expiry in days (1 to the maximum, 7 at first) and an email (required). It is off until valid and while it runs. On success it shows the invitation link once as an outside link, with a copy control, and copies it with a toast. A failure shows inline text. If invitations are not live, the dialog says so.

## Export

`web/src/app/export/ExportMenu.tsx`

- SP-220: **Export** shows for every server page except a file page. It offers Markdown, PDF, DOCX and YAML, each with an icon.
- SP-221: A click downloads the file with the name the server gives, or one made from the page path or title. While it runs, that item says **Exporting** and every item is off.
- SP-222: A clean export closes the menu. A truncated export still downloads, keeps the menu open and shows a warning with the reason (pages, bytes, rows or a generic one) and, as a tooltip, the detail.
- SP-223: A failure shows an alert in the panel and writes the cause to the console. A PDF failure because the server lacks a browser says so in its own words.
- SP-224: **Include children** (with a hint) exports the page and its subtree as one document.
- SP-225: On a table page each export carries the view. A view select shows only with more than one view, starts at the active view every time the panel opens, and shows the view names.
- SP-226: Opening the panel clears an old warning or error.

## Help

`web/src/app/help/HelpModal.tsx`

- SP-227: **Help** lists eleven shortcut rows, each with a key or trigger and its meaning: slash menu, page link, emoji picker, emoji by name, quick switcher, page search, sidebar toggle, drag and drop, diagram, toolbar and task board. The text is in both languages.
- SP-228: The dialog has a title, a close button and Escape. It opens from the user menu and from the shell's help action.

## New page and task board

`web/src/app/NewPageFlow.tsx`, `web/src/app/NewPageDialog.tsx`, `web/src/app/taskboard/createTaskBoard.ts`

- SP-229: The shell's task board action opens **New page** with the task board kind chosen, the name "Task board" filled in and the location fixed to the tasks folder.
- SP-230: The name field has focus. **Create** is off until a name is typed, with the reason given. Enter submits.
- SP-231: A disclosure **Type and location** holds the kind (page, whiteboard, table, form, task board) and a location select (top level and each folder). Choosing task board fills the default name when the field is empty. Leaving task board clears that default name only.
- SP-232: A page with the same title (ignoring case) in the chosen folder shows an alert with an **Open it** link, and turns **Create** and Enter off. The line under the name says to pick another name.
- SP-233: While it runs the dialog is busy. A failure shows inline text and keeps the dialog.
- SP-234: A task board create also makes the `assignee` property a person property for an admin when it has no type, then creates the base page in the tasks folder with the starter task board source.
- SP-235: On success all data reads again, the dialog closes, and a task board opens in the page tree and as the current page.

## New base and save as base

`web/src/bases/NewBaseDialog.tsx`, `web/src/bases/lazyNewBase.tsx`, `web/src/bases/SaveAsBaseDialog.tsx`

- SP-236: **New base** shows a shell with a spinner at once and the dialog when its code arrives. The code loads once, also when a menu item only hovers or focuses.
- SP-237: It opens with a default name and the location chosen. A name field is selected on focus, allows 120 characters and gives a hint. An invalid or empty name shows an error and turns **Create** off.
- SP-238: **Change** opens a searchable list of locations: the root, folders and pages in tree order, indented 14 px per level (no indent while a filter is typed). The current one is marked. A click picks it and closes the list, except the current one. Enter picks without sending the form. Escape closes the whole dialog. A filter without matches says so.
- SP-239: With a folder chosen, a choice **Limit to this folder** or **All pages in the space** shows. At the root only a note shows.
- SP-240: A double click sends one request. The button shows a spinner and is off meanwhile, and the form is off.
- SP-241: On success the tree reads again, the new row is revealed, a toast names the location and the base opens in configure mode. A failure shows inline text and lets the person try again. A result that arrives after the session changed is dropped.
- SP-242: **Save as base** (from a search) starts with a name made from the search words and tags (80 characters at most) or a default, and a folder taken from a single path filter. It shows the query.
- SP-243: It warns when the search cannot become a filter and when parts of it were dropped (it names them). **Create** is off for an empty name and while it runs. On success the tree reads again, the dialog closes and the base opens.

## Banner and brand

`web/src/app/DemoBanner.tsx`, `web/src/theme/Brand.tsx`

- SP-244: The demo banner shows only when the session says the instance is a demo. It has a status role. It says the reset interval in hours, or a text without interval.
- SP-245: The brand shows the instance logo (the dark logo in dark mode when it exists, else the light one) and the instance name. The logo has no alt text. The brand is hidden below 640 px.

## Offline runtime

`web/src/app/offline/OfflineRuntime.tsx`

- SP-246: After four seconds of good connection the app loads the whiteboard editor files once, so they work offline. A failed load tries again later.
- SP-247: A change to offline shows a toast. A return from offline shows a toast. A change from good to poor connection shows a toast. Other changes show nothing.
- SP-248: When a sync finishes, a toast says how many items synced. It does not show at start for an old sync.

## Header context

`web/src/app/fk/shell/HeaderProjection.tsx`

- SP-249: For the current route the header context has the space, the page id and path, the space name (the slug while spaces load), whether the person can edit (from their role in that space), whether the page exists only on this device, and the breadcrumb ancestors from the tree.
- SP-250: The tree is read only when a page header exists. The context updates when the role, the space list, the tree or the local state changes. It is not published for a route that is not current.

## Phone layout, languages, lifetime

- SP-251: On a phone the icon buttons and menu triggers of these components are at least 40 px wide and tall. The history list, the timer and notification panels and the menus stay inside the viewport.
- SP-252: Every string above that React takes from the language bundles comes from the English and Ukrainian bundles. Counts use plural forms in both (pages, notifications, unsynced edits, minutes ago).
- SP-253: Dates and times in these components use the interface language.
- SP-254: Where React drops a late result after a route or session change, a native version drops it too: the page icon save, the new space dialog, the Markdown import, the new base dialog and the page timer's frames for another page.
- SP-255: A create, save, revoke, restore or import button is off while its request runs, and a repeated click sends one request.

## Popups

- SP-256: Every sidebar and header menu or panel opens beside its button, and opening it does not move the page. The operator found this broken in the first local preview: a panel without position pushed the whole app down.

## Known React gaps

Not required. A native version may keep or fix these.

- Several texts are English only and have no Ukrainian: the whole access dialog, the page access label (**Restricted**, **Space members**), the share panel note and **Expires at (optional)**, **Publish**, **Unpublish** and some publish hints, the whole **New page** dialog, the "pages" count under the space name, the pill label "page" or "pages", and the **Confluence** menu item.
- The connectivity panel closes on an outside click but not on Escape.
- Row actions in the page tree show only on hover or focus. There is no phone override, unlike the tag rows. A long press can open the row menu.
- The **Undo latest change** control undoes at once with no confirmation, and its list opens only on hover or focus.
- The space switcher's star is hidden until hover for unstarred spaces.
- The help dialog opened by the shell has no **Report a problem** link, while the one opened from the user menu has it.
- The revoke text of a share link always says "view".
- The page icon picker is drawn by the island without a role check. I could not confirm that a viewer cannot open it.
- A tour step that is off screen is skipped, so a person on a small screen can get a shorter tour or none.
- I could not determine from the client code which export formats the server accepts for each page kind. The menu offers all four everywhere except for file pages.
