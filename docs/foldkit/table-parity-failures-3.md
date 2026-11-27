# Table parity failure list, part 3: route, share links, phone, i18n, removal and known React gaps

Part 3 of 3. Read the intro and rules in `table-parity-failures-1.md`.

## Table route

`web/src/app/routes/TablePageView.tsx`, `web/src/app/routes/PageContent.tsx`, `web/src/app/routes/TablePageView.test.tsx`

- TP-164: A page of kind table on the ordinary page route shows the native table page. No React table component loads on that route.
- TP-165: The route shows the page properties button above the table, except for a local page. It shows no outline panel, no cover and no icon row.
- TP-166: The table area is masked in session recordings.
- TP-167: The table role comes from the space role: admin is admin, editor is editor, and any other role, including no membership, is viewer.
- TP-168: A table file that cannot be read shows "This table file could not be read: reason" in the danger style. It shows no skeleton and no empty table.
- TP-169: If the page lookup fails with a 400 and the table lookup for the same id answers, the table opens. If both fail, the error of the page lookup shows.
- TP-170: The `user` column list comes from the space's mentionable users. A failed or slow request leaves the list empty and the table works. The result stays valid for five minutes.
- TP-171: The onboarding hint for tables points at the table area.
- TP-172: People in the table room show in the page header presence count, a share-link guest included. A person who leaves the route leaves the count.
- TP-173: The shell header export menu gets the active view id and the list of view ids and names. It gets updates when the active view or a view name changes, not on a cell edit. It gets `null` while the table loads, when no view exists, and when the route closes.

## Row deep link

`web/src/app/routes/TablePageView.tsx`, `web/src/tables/TablePage.tsx`

- TP-174: A page address with `?row=<id>` opens the row panel for that row when the table opens.
- TP-175: An in-app jump to another `?row=` of the same table opens that row without a reload.
- TP-176: When the linked row exists in the table but the active view hides it, the row panel opens, the filters stop applying, and a notice says the table shows without filters. The notice has a button that applies the filters again.
- TP-177: When no row has that id, no panel opens and the notice "The row this link points at is no longer in the table." shows.
- TP-178: The row link copied from the row panel keeps the current page path and replaces the query with `?row=`.

## Share links and public pages

`web/src/app/share/SharedPageView.tsx`, `web/src/app/public/PublicPageBody.tsx`

- TP-179: A share link to a table opens the native table page with the viewer role, whatever the link mode is.
- TP-180: The share guest joins the table room with the share token, and sends no request for mentionable users.
- TP-181: A share guest sees **View only**, no add buttons, no column menus, no resize handles and no cell edit. A guest can still use filter, sort, columns, search, row height, export and copy, with changes in a local draft.
- TP-182: A table on a public site page opens read-only in the same way.

## Focus return and keyboard use

`web/src/tables/ui/AnchoredPanel.tsx`, `web/src/tables/cells/OptionPicker.tsx`, `web/src/tables/header/ColumnEditor.tsx`

- TP-183: When the column editor or the paste preview closes, focus returns to the element that had it before, if that element is still on the page.
- TP-184: When the option picker closes, focus returns to the grid, on the same cell.
- TP-185: A key press inside an open panel, menu, picker or dialog never moves the active cell and never starts or ends a cell edit.
- TP-186: Every button that shows only an icon has an accessible name: close, remove rule, move up, move down, remove, clear selection, previous row, next row, open link and expand.
- TP-187: Escape closes the top layer only. With a picker over a panel, one press closes the picker.
- TP-188: Every control in the toolbar, panels, tab strip, header, row panel and selection bar is reachable and usable with the keyboard alone. Cmd or Ctrl+Enter on the active cell opens the row panel.

## Phone layout

`web/src/tables/useMobile.ts`, `web/src/tables/panels/ToolbarPanel.tsx`, `web/src/tables/RowDetailPanel.tsx`

- TP-189: Below 768 px width the page uses the phone layout. It changes at once when the window resizes or the phone turns. Without `matchMedia` it uses the desktop layout.
- TP-190: On a phone, **Filter**, **Sort** and **Columns** open as a sheet at the bottom of the screen. The sheet is full width, at most 80 percent of the screen height, scrolls inside, and keeps clear of the bottom safe area.
- TP-191: A press on the dimmed area behind the sheet closes it. A press on the sheet does not.
- TP-192: On a phone, the row panel fills the screen. On a wide screen it is a 20 rem column beside the grid.
- TP-193: On a phone, the toolbar buttons and **Column** are at least 40 px tall.
- TP-194: On a phone, the **Column** button under the grid adds a column without scrolling to the last header.

## Languages

`web/src/tables/i18n/en.json`, `web/src/tables/i18n/uk.json`, `web/src/app/i18n`

- TP-195: Every visible text and accessible name of the table page comes from the `tables` text bundle, and from the `app` bundle for route texts. No English text stays in Ukrainian mode.
- TP-196: `en.json` and `uk.json` hold the same keys, and the native page reads both.
- TP-197: A change of interface language changes the table texts without a reload.
- TP-198: Names, counts and row numbers fill their places in both languages: **Row N of M**, **Selected: N**, **N of M**, **Rows: N, columns: M**, and the column and view names in confirmations and menus.
- TP-199: Search, filter and the option picker fold Cyrillic case and diacritics, so `ЙОГО` matches `його` and `їжак` matches `іжак`.
- TP-200: A paste of localized yes words into a checkbox column, and a paste preview type guess for them, give a checkbox.
- TP-201: A new column named in Cyrillic gets a transliterated id, for example `Тиждень` becomes a Latin id.

## Route lifetime

`web/src/app/routes/TablePageView.tsx`, `web/src/tables/collab/useTableCollab.ts`

- TP-202: When the route closes, the header presence entry and the header view state go away.
- TP-203: A move from table A to table B shows no search text, open row panel, active view, draft or header view state of A. Each table keeps its own stored drafts.
- TP-204: A late answer for table A, such as the mentionable users, never changes table B.

## Removal of react-datasheet-grid

`package.json`, `web/src/tables`

- TP-205: `react-datasheet-grid` is not in `package.json` or in the lockfile.
- TP-206: No source file imports the library, its styles or its types. The grid stylesheet rules for the library are gone.
- TP-207: A production build holds no library code and no `dsg-` class in its output, and no chunk loads for it on any route.
- TP-208: The ordinary table route, the share route and the public page route all use the native page. No route still mounts the React table page.
- TP-209: The forms editor still builds and works. It uses the column types list, the status preset and the `tables` text bundle that today live next to the React table UI.
- TP-210: A search of the repository for `TablePage`, `TableGrid`, `gridColumns` and `GridContextMenu` finds no live code.

## Known React gaps

Not required. The implementer may keep, fix or drop each one. A fix needs the operator's go-ahead when it changes behaviour.

- Duplicate row keeps the id of the source row. Two rows then share an id.
- Insert row below and Duplicate row use the position in the shown rows as the position in the table. With a filter on, the new row can land in another place.
- A link cell and a link field in the row panel render the URL as a link without a scheme check, so a `javascript:` URL is clickable. GR-42 is stricter.
- **Set value** on a number or date column stores the typed text as it is, not a number or a date.
- **Hide** in the column menu and in the table menu can hide the last visible column. The **Columns** panel blocks that.
- The paste preview **Replace rows** deletes every row, and a new schema deletes every column, with no confirmation. Undo is the only way back.
- The draft key has a page id and a view id and no user id. Two people on one browser share drafts.
- Cell cursors of other people exist as code, and nothing shows them. A connection status hook exists, and nothing shows it, so a lost connection has no sign.
- Text, number and long text edits write on every key press. Escape cannot restore the old value. GR-29 is stricter.
- The row panel closes on any Escape, also while a grid cell is in edit. It does not take focus on open or give it back on close. A text field writes one patch per key press.
- A row panel for a row that leaves the view hides, and it shows again when the row returns, because it keeps the id.
- The column editor saves alignment and precision but has no control for them. It accepts empty and duplicate option values. A renamed option does not change cells that hold the old value, which then show **not in the list**.
- A multi-cell paste outside a text field opens the paste preview, and the grid's own paste may also run. It is not known which one wins, and it conflicts with GR-47. The operator decides which gesture opens the preview.
- The phone sheet has no Escape key, no focus restore and no focus trap. The spec says the toolbar scrolls in one row and that cell edits go through the row panel on a phone. The code does neither.
- A deep link to a row that the search box hides does not clear the search. The notice button that applies the filters again is named **Close**.
- The text bundles hold unused keys (`grid.sortedLock`, `cell.expandHint`, `common.confirm`). A `rows:move` patch exists and no control uses it.
