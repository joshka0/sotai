# Tasks: failure list

This list is the test contract for ADR 0018. Each item names one way the
feature can fail. An independent author turns each item into a test.

## Board layout

- T01 A page shows in the wrong column, or in two columns, for its
  `groupBy` value.
- T02 A page without the `groupBy` property is missing instead of in the
  **No value** column.
- T03 The `columns` list does not fix the order, or does not show an empty
  listed column.
- T04 A page that the user cannot read appears on the board, or a column
  count includes it.
- T05 Moving a card changes another property, another page, or the base
  file itself.
- T06 A user without the edit right on a page moves its card.
- T07 Moving a card overwrites a concurrent change of the same page
  (stale etag) without an error and a reload.
- T08 A list-valued `groupBy` property (tags) loses or duplicates pages,
  or a move drops the other values.
- T09 A base with `board` breaks its table, cards or list views, or the
  base file loses unknown keys after a save.

## Person property

- T10 A `person` value that names no user, or a malformed value, breaks the
  page, the base or the save.
- T11 A `person` value reveals the name of a user to someone who may not
  see that user.
- T12 A `person` property in a list keeps only the first username.

## Assignment notifications

- T13 Adding a username to a `person` property through the properties API,
  the editor, Source mode or import sends no `task_assigned` notice.
- T14 A save that keeps an existing assignee sends a notice again.
- T15 The user who saved the change gets a notice about their own action.
- T16 A user who cannot read the page gets a notice, or a notice keeps
  showing after the user loses access or the page goes to trash.
- T17 Two quick saves with the same new assignee send two notices.
- T18 A notice for a removed user is stored, or user removal fails on it.

## `/task`

- T19 `/task` creates the page outside `Tasks/`, without `state: Todo`,
  or with a title other than the selected or typed text.
- T20 `/task` with a title that already exists in `Tasks/` overwrites the
  other page.
- T21 `/task` by a user without the right to create pages in the space
  creates a page.
- T22 The inserted wikilink does not resolve to the new page.

## Fixes after the manual UI test (2026-10-29)

- T23 A `false` checkbox column has the label, `data-board-column` value or
  Move-to option of the **No value** column, or a move into it writes
  something other than `false`.
- T24 Adding a property of type Person with the panel does not declare the
  key as `person` for the space before the first value is saved, so the
  first assignee gets no notice. A user who cannot declare types can pick
  Person for an undeclared key.
- T25 The Add property type select is locked for a space admin when the
  key has an inferred or a declared type, with no way to change it.
- T26 The YAML tab of the base editor shows the saved file and not the draft,
  so a Save from it drops the visual edits.
- T27 YAML typed in the YAML tab of the base editor is lost when the user
  leaves the tab and saves from a visual tab: the visual tabs do not show it
  and Save writes the old draft. An unknown key typed there must survive.
- T28 YAML that does not parse, or is not a mapping, lets the base editor
  leave the YAML tab, or leaves no parse error on the YAML tab.

## Task board flow (spec of 2026-11-01, ADR 0018 Amendment 6; F1-F18 of the spec are TB01-TB18)

- TB01 **Task board** is missing from **New page**, or creating it writes no
  `.base`, writes it outside `Tasks/`, or does not open it on the Board view.
- TB02 The template's base differs from the spec: wrong filter, groupBy,
  columns, views or order.
- TB03 Creating a task board where `Tasks/` already holds pages loses, moves
  or edits any of them.
- TB04 A second task board with the same title writes anything or crashes,
  instead of showing the clash error.
- TB05 A space admin's template leaves `assignee` undeclared; a non-admin's
  template changes the declared types; an already declared `assignee` type is
  changed.
- TB06 **New task board** is missing in Cmd+K, or does something different
  from the dialog.
- TB07 The Get started step is missing, does not open the dialog with Task
  board selected, or shows as done in a space with no board view.
- TB08 A label still calls the whiteboard kind "Board" where a user picks a
  page kind, or the kind id or stored path changes.
- TB09 **Add task** shows when its rules fail (two folders, no folder filter,
  groupBy a formula or a file field, viewer).
- TB10 **Add task** creates the page in the wrong folder, without the column's
  value, with the value as the wrong type (number or boolean column), or with
  the key in **No value**.
- TB11 The new card does not appear in its column without a reload.
- TB12 A new Base's starter view lists its own file or another `.base` file.
- TB13 `/` in Reading does nothing for an editor; it switches mode for a
  viewer; or it fires while typing in an input.
- TB14 After `/` from Reading, the slash menu is not open, or the caret is not
  on a new empty last line, or picking **Task page** fails.
- TB15 Pasting front matter in Live edit still inserts the `---` block as body
  text, shows no toast, or the toast lists the wrong keys.
- TB16 **Add to page** writes keys other than the pasted ones, drops existing
  keys, or writes nothing.
- TB17 Invalid YAML front matter gets the new handling, or pasting in Source is
  changed.
- TB18 ADR 0018 still says `status` for task state, or the help has no Task
  boards entry.
