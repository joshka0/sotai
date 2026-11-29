# Foldkit data grid: failure list

Contract for the native grid in `web/src/app/table/grid` and its preview page in `web/src/app/table/page`. An independent author turns this list into tests. The implementer does not write them.

The grid replaces `react-datasheet-grid` and `web/src/tables/cells/CellComponents.tsx` for a calibration. The ordinary table route stays on React. Filter, sort and hide panels, the column editor, the row panel, export, paste preview and the context menu are not in this slice.

## Windowing

- GR-01: A table with 10,000 rows renders at most the visible rows plus overscan. The DOM never holds every row.
- GR-02: The scroller's height equals row count times row height, so the scrollbar is true at every position.
- GR-03: A scroll to the end shows the last row. A scroll back shows the first row. No blank band stays after the scroll settles.
- GR-04: Columns outside the viewport plus overscan do not render cells, except frozen columns.
- GR-05: A viewport resize recomputes the visible rows and columns.
- GR-06: A row keeps its DOM element across a scroll that keeps it in view. An unrelated cell's edit does not replace it.

## Layout

- GR-07: The header stays visible during a vertical scroll, and moves with the columns during a horizontal scroll.
- GR-08: The first `view.frozen` columns stay in place during a horizontal scroll, on wide screens only. Below 768 px they scroll.
- GR-09: Column width comes from `view.columns.width`, then `column.width`, then the type default in `gridColumns.tsx`.
- GR-10: Row height follows `view.rowHeight` through `ROW_HEIGHT_PX`.
- GR-11: Column order and hidden columns follow `visibleColumns`.
- GR-12: Long cell text clips inside its cell. It does not change the row height or overlap the next cell.

## Active cell and keyboard

- GR-13: A click on a cell makes it the active cell. It shows a visible active state.
- GR-14: Arrow keys move the active cell, and stop at the edges without wrapping.
- GR-15: Tab moves right and Shift+Tab moves left. At the row end, Tab moves to the next row's first cell.
- GR-16: Home and End move within the row. Ctrl or Cmd with Home or End moves to the first or last cell of the table.
- GR-17: Page Up and Page Down move by the visible row count.
- GR-18: A key move to a cell out of view scrolls it fully into view, clear of the sticky header and frozen columns.
- GR-19: A scroll that removes the active row from the DOM does not lose the active cell. A later key moves from the same cell, and focus stays in the grid.
- GR-20: The grid exposes `role="grid"`, `aria-rowcount` and `aria-colcount` with true totals. Rows and cells carry `aria-rowindex` and `aria-colindex`.
- GR-21: The active cell is exposed by `aria-activedescendant` or by focus, so a screen reader can follow it.
- GR-22: A key press outside the grid does nothing in the grid. Focus in an input elsewhere keeps its own keys.

## Range selection

- GR-23: Shift with an arrow key extends a range from the anchor. A move without Shift clears the range.
- GR-24: A pointer drag selects a range. It ends on pointer up, even when the pointer leaves the grid.
- GR-25: Cmd or Ctrl+A selects all rows and columns in the current view, including rows out of view.
- GR-26: A range stays correct when it extends past the rendered window.

## Editing

- GR-27: Enter or a double click starts an edit on the active cell. Typing a printable key starts an edit that replaces the value with that key.
- GR-28: Enter commits and moves down. Tab commits and moves right. A click elsewhere commits.
- GR-29: Escape cancels the edit, keeps the old value, sends no patch and returns focus to the grid.
- GR-30: A commit with no change sends no patch.
- GR-31: A commit sends one `rows:update` patch with only the changed cell.
- GR-32: An edit keeps its draft and caret when another person's change re-renders the grid.
- GR-33: An edit commits to the row by id. If a filter or remote change moves the row, the value goes to that row, not to the old index.
- GR-34: If another person deletes the row during an edit, the commit sends no patch and the draft closes without a crash.
- GR-35: IME composition does not start, commit or cancel an edit. Enter during composition stays with the IME.
- GR-36: Number cells reject non-numeric text through `parseCellText` and keep the old value. They store a number, not a string.
- GR-37: Date cells store the same format as React's `DateCell`. An invalid date keeps the old value.
- GR-38: A checkbox cell toggles on a click and on Space. It never opens a text editor.
- GR-39: A select or status cell picks from the column's options with mouse and keyboard, and Escape closes without a change.
- GR-40: A new select option goes through a `columns:update` patch, then the cell takes it. A duplicate option does not add a second entry.
- GR-41: A `user` cell uses the mentionable list. A multi-value select keeps all its values.
- GR-42: A link cell shows its label and opens only `http` or `https`. A `javascript:` URL does not render as a link.
- GR-43: A longtext cell clips to the row height. It edits in place as TP-157 states. The first version of this item said it opened no editor: React does edit in place, so the item changed.

## Delete, copy and paste

- GR-44: Delete or Backspace clears the range. A checkbox clears to `false`, others to `null`.
- GR-45: Copy writes the range as tab-separated text through `formatCellText`. A value with a tab, newline or quote survives a round trip.
- GR-46: A copy of a range past the rendered window includes the rows out of view.
- GR-47: Paste of a block writes through `parseCellText` from the active cell, in one patch.
- GR-48: Paste past the last row creates rows, in the same order. With an active sort it does not create rows.
- GR-49: Paste past the last column drops the extra values.
- GR-50: Paste into a read-only grid sends no patch.
- GR-51: Paste into a cell whose text cannot parse keeps the existing value or stores what `parseCellText` returns: never a string in a number column.
- GR-52: Delete, paste and edit send no patch for a cell whose value did not change.

## Rows

- GR-53: **Add row** appends one row through `makeEmptyRow`, with column defaults. It is disabled with an active sort.
- GR-54: A row checkbox toggles the row. It sends no patch and does not move the active cell.
- GR-55: The header checkbox selects every row in the current view, then clears them.
- GR-56: A selected row that leaves the view drops out of the selection.
- GR-57: Row identity is the row id, not the index, so a remote insert above keeps the selection and the active cell on their row.

## Read-only and roles

- GR-58: A viewer sees all data. No keyboard, pointer, delete or paste path starts an edit or sends a patch.
- GR-59: A viewer can still move the active cell, select a range and copy.
- GR-60: **Add row** does not show for a viewer.

## View data and collaboration

- GR-61: Rows follow the saved view through filter, search and sort, in that order, using `applyFilters`, `applySearch` and `applySort`.
- GR-62: The search box filters rows and highlights matches. The row count shows shown and total.
- GR-63: A remote change appears without a reload, and does not reset scroll, active cell or range.
- GR-64: A local edit reaches the Y.Doc with `TABLE_LOCAL_ORIGIN`, so it joins this person's undo stack.
- GR-65: Cmd or Ctrl+Z undoes this person's last change, not another person's. Cmd+Shift+Z redoes it. Neither acts during an edit.
- GR-66: The grid shows a loading state until the doc is seeded, never an empty table.
- GR-67: An empty table and an empty search result show different text.

## Lifetime

- GR-68: Leaving the route closes the socket, destroys the Y.Doc and removes all listeners. A late update cannot reach the next page.
- GR-69: A session end withdraws all rows from the DOM.
- GR-70: Moving between two tables shows no row of the first table on the second, and resets scroll, active cell and selection.
- GR-71: A preview route for a page that is not a table, or that the person cannot read, shows an error and opens no socket.

## Performance

- GR-72: On 10,000 rows and 20 columns, a key move renders in under 16 ms of script time, and a scroll frame in under 16 ms, on the gate machine at low load.
- GR-73: An edit commit on 10,000 rows does not re-render rows that did not change.
- GR-74: The preview page loads no React chunk that it did not load before, and `react-datasheet-grid` is not in its graph.
