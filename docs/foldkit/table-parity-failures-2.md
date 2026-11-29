# Table parity failure list, part 2: row panel, selection, export, paste, menus and cell editors

Part 2 of 3. Read the intro and rules in `table-parity-failures-1.md`.

## Row panel

`web/src/tables/RowDetailPanel.tsx`

- TP-97: The row panel is a dialog named **Row panel**. It shows **Row N of M**, where N is the row's place in the current view and M is the row count of the view.
- TP-98: The panel lists every column of the table, hidden columns included, and shows the row id at the bottom.
- TP-99: **Previous row** and **Next row** move through the rows of the current view. **Previous row** is disabled on the first row and **Next row** on the last.
- TP-100: **Copy a link to this row** writes the absolute page address with `?row=` and the row id to the clipboard.
- TP-101: The close button and Escape close the panel.
- TP-102: A click on the row expand button of a grid row opens the panel for that row. The button shows on every row, for every column set, and does not change the active cell.
- TP-103: A text field writes a change to its cell. An emptied text, long text or number field writes `null`.
- TP-104: A number field shows a stored number, and also a stored string such as `12` as the number 12. It writes a number, never a string.
- TP-105: A date field writes `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` when the column stores time. Clearing the date writes `null`.
- TP-106: A checkbox field writes `true` or `false`.
- TP-107: A long text field is a multi-line box of five rows.
- TP-108: A link field has two inputs, **URL** and **Label**. Both write one value: `[label](url)`, or the plain URL without a label, or `null` when both are empty.
- TP-109: A select, status or person field shows its chips and opens the option picker. A single-value field writes one value or `null`. A multi-value field writes a list or `null`. The picker can create a new option when the column allows it.
- TP-110: If the open row leaves the current view, the panel closes.
- TP-111: A viewer sees all values in the panel, and every control is disabled.

## Selection bar

`web/src/tables/SelectionBar.tsx`

- TP-112: The bar shows only while a row is selected. It announces **Selected: N**.
- TP-113: **Clear selection** clears the selection.
- TP-114: **Export** downloads the selected rows, in view order, as CSV with the visible columns. The file name is the table title and `-selection`, with the `.csv` extension.
- TP-115: **Delete** asks "Delete the selected rows?". On Cancel nothing changes. On confirm one delete patch removes the rows and the selection clears.
- TP-116: **Set value** opens a panel under the button with a **Column** list and a value control that fits the column type: a picker for select, status and person, a **Checked** or **Unchecked** list for checkbox, a text field for the rest.
- TP-117: A change of column in that panel clears the value.
- TP-118: **Apply** writes the value to the chosen column of every selected row in one patch, and closes the panel. **Cancel** closes it without a write.
- TP-119: A second press on **Set value** while the panel is open keeps the panel and the typed text.
- TP-120: A viewer sees **Export** and **Clear selection** only. A viewer sees no **Set value** and no **Delete**.

## Export

`web/src/tables/TableExportMenu.tsx`, `web/src/tables/export.ts`

- TP-121: An **Export** button opens a menu named **Export formats**. It lists **CSV**, **TSV**, **Markdown**, **YAML** and **JSON**.
- TP-122: The menu offers **Current view (N)** and **Whole dataset (N)** with true counts. It starts on the current view.
- TP-123: **Current view** exports the filtered, searched and sorted rows with the visible columns. **Whole dataset** exports every row and every column.
- TP-124: **Include the id column** adds the row id to each row. It is off at the start.
- TP-125: A choice of scope or id column stays when a format is clicked.
- TP-126: A click on a format downloads a file named from the table title, with unsafe characters replaced and at most 60 characters, or `table` when there is no title, plus the format extension.
- TP-127: While an export runs, all formats are disabled. A finished format shows a check mark for about 2.5 seconds.
- TP-128: A failed export shows **Export failed** for about 2.5 seconds and leaves the table unchanged.
- TP-129: The menu closes on Escape and on a press outside it. A press on its own options does not close it.
- TP-130: A viewer can export.

## Paste preview

`web/src/tables/PastePreview.tsx`, `web/src/tables/clipboard.ts`

- TP-131: A paste of tab-separated text with two or more rows, or two or more columns, outside a text field and inside the table opens **Paste from clipboard**. A single cell pastes as usual. A viewer gets no preview.
- TP-132: The clipboard text parses as tab-separated values. A quoted cell keeps its newline and its tab, `""` becomes `"`, CRLF ends a row, and empty lines are dropped.
- TP-133: The dialog shows **Rows: N, columns: M**, the first five data rows, and "...and N more rows" when there are more.
- TP-134: **First row is the header** is on at the start. When it is off, the first row is data and columns are named Column 1, Column 2.
- TP-135: A table with no columns creates its columns from the pasted rows, with a guessed type for each. The person can change each type before **Paste**. Nothing is guessed in silence.
- TP-136: A table with columns shows **Values will go into the existing columns (N) in order.** and sends no new schema.
- TP-137: A table with columns offers **Append** and **Replace rows**. A new table has no such choice.
- TP-138: **Paste** writes each value through the column's text parser. **Paste** is disabled when there are no data rows.
- TP-139: **Cancel**, Escape and the close button close the dialog and write nothing.

## Table menu

`web/src/tables/GridContextMenu.tsx`

- TP-140: A right click on a body cell opens a menu named **Table actions**. It lists **Copy**, **Cut**, **Paste**, **Insert row below**, **Duplicate row** and **Delete row**.
- TP-141: With several rows selected, the labels read **Duplicate rows A-B** and **Delete rows A-B** with the row numbers. Only **Delete row** and **Delete rows** have a danger style.
- TP-142: **Cut** copies the range as in GR-45, then clears it as in GR-44. **Insert row below** adds an empty row with column defaults under the clicked row. **Duplicate row** adds a copy of the values right below the row.
- TP-143: A body cell also offers **Hide column "name"** after a separator that follows the row items. A header cell offers **Configure** and **Hide column "name"**, after one separator.
- TP-144: The menu has no sort entries. A click on the row gutter or on the add-column cell shows row items and no column entries.
- TP-145: A viewer, and a table with a sort, get no row insert, duplicate or delete. A viewer gets no table menu.
- TP-146: The menu opens with focus on the menu and no item marked. Down arrow goes to the first item and Up arrow to the last. Home and End jump to the ends. A letter key jumps to an item by its first letter.
- TP-147: Enter and Space pick the marked item, run its action once and close the menu. A click does the same.
- TP-148: Escape and a press outside close the menu. A press on a button outside only closes the menu and does not run the button.

## Cell editors

`web/src/tables/cells/OptionPicker.tsx`, `web/src/tables/cells/CellComponents.tsx`

- TP-149: The option picker opens with focus in a **Search** field. It lists the options with colour and description, and filters by text ignoring case and diacritics.
- TP-150: A single-value picker picks on click and closes. A click on the chosen value clears it. A multi-value picker toggles values and stays open.
- TP-151: Enter picks the first match, or creates the typed value when creating is allowed and no option has that name.
- TP-152: With **Allow creating values from a cell** on, a typed value without a match shows **Create "value"**. Without a match and without creating, the picker says **Nothing found**.
- TP-153: A stored value that is not in the option list shows first, marked **not in the list**, in a warning style, in the grid, the row panel and the picker. The picker offers **Add to the list** for it.
- TP-154: A multi-value cell shows one chip per value, clipped inside the cell.
- TP-155: An active link cell opens a panel with **URL** and **Label** inputs, with focus in **URL**. Each key press writes `[label](url)`, the plain URL, or `null`. Escape and a press outside close the panel.
- TP-156: A link cell with a URL shows an **Open link** button that opens the URL in a new tab with no referrer. The button does not move the active cell.
- TP-157: A long text cell edits in place in a multi-line box. Enter adds a new line. Cmd or Ctrl+Enter, and a click elsewhere, finish the edit. Escape follows GR-29.
- TP-158: A long text cell shows real line breaks, wraps, and shows at most 1, 2 or 3 lines for the short, medium and tall row height. It never shows a line-break symbol.
- TP-159: An empty long text cell shows the hint **Edit...** only while it is the active cell.
- TP-160: A number cell edit accepts a comma as the decimal sign. An emptied cell or a lone minus sign writes `null`. Text that is not a number writes nothing.
- TP-161: Number cells right-align by default, and other cells follow the column's own alignment. Search matches highlight in every text-like cell.
- TP-162: A checkbox cell shows its state in a tooltip, **Checked** or **Unchecked**.

## Analytics

`web/src/tables/TablePage.tsx`

- TP-163: A patch that creates a row records the event `table_row_add`. A patch on rows or columns records a table edit for the page. Neither event carries cell values. A view patch records nothing.
