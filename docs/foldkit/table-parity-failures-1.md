# Table parity failure list, part 1: views, panels and columns

Contract for the stage that replaces the React table UI on the ordinary table route. It covers what React does and the native page in `web/src/app/table/page` does not yet. GR-01 to GR-74 in `docs/foldkit/grid-failures.md` already cover the grid itself and are not repeated here. An independent author turns this list into tests. The implementer does not write them.

Parts: this file (views, draft, panels, columns), `table-parity-failures-2.md` (row panel, selection, export, paste, menus, cell editors), `table-parity-failures-3.md` (route, share links, phone, i18n, removal, known React gaps).

Rules for all parts:

- "Viewer" means a person who cannot edit. An editor and an admin behave the same.
- A change that is saved to the table goes through the same patch path as GR-64. A change to the draft view never reaches the table.
- A confirmation can be a native dialog or a browser dialog. The behaviour is the same: Cancel changes nothing.

## Views and tabs

`web/src/tables/views/ViewTabs.tsx`, `web/src/tables/ui/Tabs.tsx`, `web/src/tables/TablePage.tsx`

- TP-01: A tab strip named **Views** lists every saved view with its icon and name. On open, the first view is active.
- TP-02: A click on a tab makes that view active. The grid shows that view's filter, sort, hidden columns, order, widths, row height and frozen columns.
- TP-03: Left and Right arrow keys move between tabs and wrap at the ends. Home and End go to the first and last tab. The focused tab becomes active.
- TP-04: Only the active tab is in the Tab order. The tab strip exposes tab roles and the selected state.
- TP-05: If the active view is deleted by someone else, the first view becomes active. The shell header gets that view id.
- TP-06: An editor sees an **Add view** button with two choices: **Empty view** and **Copy of the current one**. Both ask for a name, suggest **New view**, and do nothing on an empty name.
- TP-07: **Copy of the current one** copies the filter, sort, columns, row height and frozen count as the screen shows them now, draft changes included. The copy shares nothing with the source view.
- TP-08: A new view becomes the active view.
- TP-09: The active tab of an editor has a **View menu** with **Rename**, **Duplicate** and **Delete view**.
- TP-10: **Rename** asks for a name, filled with the current name. An empty name does nothing. A rename changes only the name.
- TP-11: **Duplicate** creates a view named with the old name and " 2", copied from the saved view, without a question. The copy becomes active.
- TP-12: **Delete view** asks for confirmation with the view name. On Cancel nothing changes. On confirm the view and its stored draft go, and the first remaining view becomes active.
- TP-13: **Delete view** is disabled when only one view remains.
- TP-14: A viewer sees the tabs and can switch views. A viewer sees no **Add view** button and no **View menu**.

## Draft view

`web/src/tables/views/viewDraft.ts`, `web/src/tables/TablePage.tsx`

- TP-15: A change to filter, sort, hidden columns, column order, column width, row height or frozen count makes a draft. The saved view and other people do not change.
- TP-16: A draft does not change the view name or icon.
- TP-17: While a draft differs from the saved view, a **Draft** label, **Reset**, **Save changes** and **Save as a new view** show. Without a draft none of them show.
- TP-18: A draft survives a page reload. It is stored per page and per view, so two views of one page keep separate drafts.
- TP-19: If a stored draft equals the saved view, it is dropped and no buttons show. A stored draft that cannot be read is ignored and the table still opens.
- TP-20: If browser storage is not available or full, the draft still works until the page closes. No error shows.
- TP-21: **Save changes** writes the draft's filter, sort, columns, row height and frozen count to the saved view in one change, then removes the draft.
- TP-22: **Save as a new view** asks for a name. An empty name keeps the draft. On a name, a new view with the draft values is created, the old view's draft goes, and the new view becomes active.
- TP-23: **Reset** removes the draft and shows the saved view again, including the saved column widths.
- TP-24: A viewer keeps the draft, the **Draft** label and **Reset**. A viewer sees no **Save changes** and no **Save as a new view**.
- TP-25: A remote change to rows, columns or other views keeps a local draft and its buttons.
- TP-26: A drag of a column edge changes the draft width. The saved view changes only after **Save changes**.

## Toolbar panels

`web/src/tables/panels/ToolbarPanel.tsx`, `web/src/tables/ui/AnchoredPanel.tsx`

- TP-27: **Filter**, **Sort** and **Columns** are buttons. Each shows a count badge when its count is above zero, and its accessible name includes the count, for example "Filter (2)".
- TP-28: Each button reports a popup and its open state. A click opens its panel under the button, and a second click closes it.
- TP-29: A panel has a title and a **Close** button. A panel opened near a screen edge moves to stay fully on screen, and re-places when the page scrolls or resizes.
- TP-30: A press outside a panel closes it, also when the press lands on a button. A press on the panel, or on its own button, does not close it.
- TP-31: Escape closes the panel. If a picker is open inside the panel, Escape closes the picker first and the panel next.
- TP-32: When a panel closes, focus returns to the control that opened it.
- TP-33: A viewer can open all three panels and change them. The changes go to the draft.

## Filter panel

`web/src/tables/panels/FilterPanel.tsx`, `web/src/tables/operators.ts`

- TP-34: The **Filter** count counts only complete rules. A rule that still needs a value does not count.
- TP-35: With no rule the panel says **No filters**.
- TP-36: **Add filter** adds a rule on the first column with that column's first operator and a blank value.
- TP-37: Each rule has a column list, an operator list and a value control. The operator list holds only operators that fit the column type.
- TP-38: The value control fits the operator: none, text, number, date, a from-to pair of number or date inputs, or an option picker for select, status and person values.
- TP-39: A change of column resets the operator to the column's first operator and clears the value. A change of operator clears the value.
- TP-40: The first rule reads **Where**. The second rule has an **and** or **or** list that sets the joiner for all rules. Later rules show the chosen word.
- TP-41: **Remove rule** removes one rule. **Clear** removes all rules and shows only when a rule exists.
- TP-42: A multi-value picker inside a rule picks several values in a row without closing the panel. It never offers to create a value.
- TP-43: A rule whose column no longer exists shows the first column in its list instead of failing.

## Sort panel

`web/src/tables/panels/SortPanel.tsx`

- TP-44: The **Sort** count is the number of sort levels. With none the panel says **No sorting**.
- TP-45: **Add sort** adds the first column that has no level, ascending. It does not show when every column has a level.
- TP-46: Each level shows its number, a column list, **Ascending** or **Descending**, **Move up**, **Move down** and **Remove**.
- TP-47: The column list of a level disables columns that another level uses.
- TP-48: **Move up** is disabled on the first level and **Move down** on the last. A press on a disabled button changes nothing.
- TP-49: The level order is the sort priority.
- TP-50: With a sort, the table menu offers no row insert, duplicate or delete (part 2).

## Columns panel

`web/src/tables/panels/HidePanel.tsx`

- TP-51: The button is named **Columns**. Its count is the number of hidden columns.
- TP-52: The panel lists every column of the table with its type icon. A ticked box means visible.
- TP-53: A click on a box hides or shows the column in the grid. The row panel and **Whole dataset** export still include hidden columns.
- TP-54: The box of the last visible column is disabled.
- TP-55: **Show all** shows every column. **Hide all** hides every column except the first.

## Row height and search

`web/src/tables/TablePage.tsx`

- TP-56: A **Row height** control with **Short**, **Medium** and **Tall** sets the view row height (GR-10) and writes to the draft. Its name shows in a tooltip on hover and on keyboard focus.
- TP-57: A **x** button in the search box shows while the box has text. It clears the text and shows all rows again.
- TP-58: Search ignores case and diacritics, so a search for `передати` finds `Передати`. Search text is not part of the draft.

## Column header

`web/src/tables/header/ColumnHeader.tsx`, `web/src/tables/header/ColumnMenu.tsx`, `web/src/tables/ui/Tooltip.tsx`

- TP-59: A header shows the column type icon and the column name. A long name clips.
- TP-60: A column that drives the sort shows an up arrow for ascending or a down arrow for descending.
- TP-61: A column with a hint text, an option list or multiple values shows an info button named **Hint for column "name"**. A column with none of these shows no info button.
- TP-62: The info button opens a tooltip on hover and on keyboard focus. It shows the name, the type, **multiple values** when set, the hint text, and each option with its colour and description.
- TP-63: The tooltip closes on mouse leave, on blur, on Escape, and on scroll or resize.
- TP-64: An editor sees a **Column menu for "name"** button with **Configure**, **Sort ascending**, **Sort descending**, **Insert column to the right**, **Duplicate**, **Hide** and **Delete column**. **Delete column** has a danger style.
- TP-65: **Sort ascending** and **Sort descending** replace the whole sort with that one level, in the draft.
- TP-66: **Hide** adds the column to the hidden list of the draft.
- TP-67: **Insert column to the right** adds a text column named **New column** with a unique id right after this column.
- TP-68: **Duplicate** adds a copy right after this column, named with the old name and " 2", with a unique id and the same type, options and settings.
- TP-69: **Delete column** asks to confirm: "Delete column "name" along with its values?" On Cancel nothing changes.
- TP-70: A double click on a header, away from its buttons, opens the column editor.
- TP-71: A right click on a header opens the table menu (see part 2), not the browser menu.
- TP-72: A viewer sees the type icon, name, sort arrow and info button. A viewer sees no column menu, no resize handle and no double-click editor.
- TP-73: Each header has a resize handle on its right edge, named **Resize column "name"**. A drag changes the width by the pointer distance from the current width.
- TP-74: A resized width is a whole number from 60 to 1200 px. A drag outside that range stops at the bound and sends nothing more.
- TP-75: A drag ends on pointer up or pointer cancel, and later moves do nothing.
- TP-76: The focused handle changes the width by 16 px with Left and Right arrow keys.
- TP-77: A drag starts from the width the column shows now, also when neither the view nor the column stores a width.

## Add column

`web/src/tables/header/AddColumnButton.tsx`, `web/src/tables/TablePage.tsx`

- TP-78: An editor sees an **Add column** button after the last column header, and a **Column** button under the grid. Both open the same panel. A viewer sees neither.
- TP-79: The in-grid button is outside the frozen columns and cannot be edited, copied into, pasted into or cleared.
- TP-80: The panel opens with focus in the **Name** field and lists the nine types: Text, Long text, Number, Date, Checkbox, Select, Status, Person, Link.
- TP-81: A click on a type creates a column of that type with the trimmed name, or **New column** when the name is blank. The panel closes and the name field is empty next time.
- TP-82: Enter in the name field creates a text column.
- TP-83: Tab moves from the name to the type list. Down arrow and Enter pick a type. Escape closes the panel, also from inside the list.
- TP-84: A **Status** column starts with the preset options. A **Select** column starts with no options.
- TP-85: A new column id never equals an existing id. A name in Cyrillic gets an id of 1 to 32 characters from `a-z`, `0-9` and `_`.

## Column editor

`web/src/tables/header/ColumnEditor.tsx`, `web/src/tables/cells/ColorPicker.tsx`

- TP-86: A dialog titled **Column "name"** opens with focus in the **Name** field. **Cancel**, Escape and the close button close it without a change.
- TP-87: The dialog has **Name**, **Type** and **Hint** fields. **Save** is disabled while the name is blank.
- TP-88: **Allow multiple values** shows for Select and Person. **Allow creating values from a cell** shows for Select only. **Store time** shows for Date only.
- TP-89: For Select and Status the dialog shows an option list. Each option has a value, a description, a colour and **Remove value**. **Add value** adds a gray option.
- TP-90: A change to Status keeps existing options or fills the preset when there are none. A change to a type without options drops them.
- TP-91: Typing in an option field keeps focus and caret position through every key press. Removing an option keeps the other values with their own colours.
- TP-92: The colour control is a swatch grid. A swatch has no visible name, and its name is its accessible name. Arrow keys move over the grid, a pick closes it and focus returns to the colour button.
- TP-93: When **Allow multiple values** goes off and some rows hold more than one value, an alert says how many rows keep only their first value.
- TP-94: When a type change would leave values that cannot convert to Number, Date or Checkbox, an alert says how many rows hold such values.
- TP-95: **Save** sends one update for the column with the trimmed name, the type, the hint (empty means none) and the settings that fit the type.
- TP-96: A viewer cannot open the dialog.
