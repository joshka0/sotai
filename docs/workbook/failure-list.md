# Workbook failure list

This list is the contract for formula columns and workbooks (ADR 0032). An author
who did not write the code turns it into tests. Each item is a way the feature can
fail. A test must fail if the item happens.

## F: formula computation

- F01 `price * qty` gives the wrong number, or a null operand throws instead of a defined result.
- F02 A formula that reads another formula column evaluates before that column.
- F03 Two formula columns that read each other hang, or show a value instead of `#CYCLE`.
- F04 A column that reads a `#CYCLE` column shows a value built from the error text.
- F05 A name that is not a column shows null instead of `#REF`. A deleted column has the same effect.
- F06 A syntax error throws out of the read instead of showing `#ERROR`.
- F07 `file.*`, `this`, `formula.*`, `file("x")`, `random()` or `.asFile()` reach page data or give a value instead of `#UNSUPPORTED`.
- F08 A division result of Infinity or NaN reaches a cell as a number.
- F09 A hostile formula runs past the budget instead of showing `#BUDGET`.
- F10 A date column does not compare as a date in a formula.
- F11 A column with an id such as `note` or `file` cannot be read through `note.<id>`.
- F12 A table with no formula column pays a copy of its rows on read.
- F13 An empty or absent expression shows anything other than an empty cell.

## S: storage and live state

- S01 A computed value reaches the `.table.md` file, or the file fails to parse with a formula column.
- S02 `formula` or `sheets` is lost in a save and load through the file.
- S03 `formula` or `sheets` is lost through the Yjs document, on the client binding or the server binding.
- S04 A closed-room column edit and a live-room column edit give different stored columns.
- S05 A value written to a formula column by REST or MCP is accepted. It must be refused.
- S06 Changing a column to `formula` keeps old values in the file, or the conversion report omits them.
- S07 Restoring an old version with a formula column loses the column.
- S08 A form can bind a field to a formula column, so that an answer disappears.

## Q: reads

- Q01 A sort on a numeric formula column sorts as text (`10` before `9`).
- Q02 A filter (`gt`, `lt`, `between`, `is`) on a numeric formula column gives wrong rows.
- Q03 Search does not find a computed value.
- Q04 `GET /rows`, `GET /api/tables/:id`, CSV, TSV, Markdown, JSON export, `sotai_table_query` or `sotai_fetch` show an empty formula cell.

## A: access to other sheets

- A01 A reader without read access to the referenced table sees its data in any read path above.
- A02 A reader sees a different error for a forbidden table and a deleted one. This lets them probe for pages.
- A03 A reader reaches table C through table B, when they can read B and not C.
- A04 A share-link guest or an anonymous reader gets data from another sheet.
- A05 An agent token with no access to the referenced table gets its data.
- A06 A reference to a page that is not a table gives anything other than `#NO_ACCESS`.
- A07 A caller that passes no reader gets sheet data. It must get `#NO_ACCESS`.
- A08 The content read audit omits a referenced page that a read used, or records a page that the read did not use.
- A09 Access revoked after a read still gives data on the next read.

## R: references

- R01 A sheet reference does not work after the referenced page is renamed or moved.
- R02 A lookup or sum across sheets gives the wrong value.
- R03 Tables that reference each other hang. They must end with `#CYCLE`, and no cell may hold a number built from the error.
- R04 A wide reference graph loads more than 16 tables in one read.
- R05 A formula that reads another sheet ignores that sheet's own formula values.
- R06 An alias missing from `sheets` shows anything other than `#REF`.

## U: workbook UI

- U01 A formula cell opens an editor, or accepts paste, delete or bulk set.
- U02 The column editor loses the expression or sheets on save.
- U03 Adding a formula column does not ask for its expression.
- U04 A table at the space root shows sheet tabs.
- U05 A folder with one table shows sheet tabs, or two tables show none.
- U06 A tab links to a page this user cannot read.
- U07 **Add a sheet** creates the page outside the folder, or a viewer sees the button.
- U08 Two people in one sheet do not both see a new formula column and its values.
- U09 A sheet does not show another sheet's change within 30 seconds.
- U10 A cell error has no explanation on hover.
