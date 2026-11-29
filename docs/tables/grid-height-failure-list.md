# Table height handle: failure list

A handle under a data table sets the grid's height. The height is kept per table in this browser. Code: `web/src/tables/gridHeight.ts`, `GridPane.tsx` (React), `web/src/app/table/page` (Foldkit).

Each item is a way this can fail.

## Stored height

- H01: A height saved for one table changes another table.
- H02: A stored value that is not a number (`abc`, empty, `NaN`, `Infinity`) throws or gives a broken height. Expected: fill the page.
- H03: A stored value outside the range is used as it is. Expected: clamped to `MIN_GRID_HEIGHT` and `MAX_GRID_HEIGHT`.
- H04: A browser that blocks storage throws on read or write. Expected: the handle still works until the page closes.
- H05: A reset leaves a stored value behind.

## Dragging

- H06: Dragging down does not make the grid taller, or the height does not follow the pointer.
- H07: Dragging up makes the grid and its add-row line shorter than `MIN_GRID_HEIGHT`.
- H08: The first drag on a table that fills the page jumps, because it does not start from the height on screen.
- H09: A click with no movement saves a height.
- H10: A cancelled drag keeps the height from the drag, or saves it.
- H11: A short table dragged down does not get empty space under its rows.
- H12: A height taller than the window hides the add-row bar or the last rows. Expected: the page scrolls to them.
- H13: Moving the pointer after release still changes the height.

## Reset and memory

- H14: A double-click does not return to fill the page.
- H15: A reload loses the dragged height.
- H16: Switching sheet tabs shows the height of the previous table.

## Keyboard and access

- H17: The handle cannot take keyboard focus, or has no accessible name.
- H18: Arrow keys do not change the height by `GRID_HEIGHT_STEP`, or pass the limits.
- H19: Enter or Escape does not return to fill the page.
- H20: A key the handle does not use is swallowed, for example Tab.

## Who can use it

- H21: A viewer has no handle. Expected: a viewer can use it, because it changes no data.
- H22: Dragging writes to the table file or to the view.

## Add row line

- A01: The line is not directly under the last row of a short table.
- A02: A long table hides the line. Expected: the line stays on screen while the rows scroll.
- A03: A dragged height hides the line, or the grid and line together are taller than the dragged height.
- A04: A viewer sees the line.
- A05: **Add row** does not add a row, or adds more than one.
- A06: With a sort active, the line adds a row, or does not say why it is disabled.
- A07: The header control has no visible **Add column** label, or the header slot is too narrow to show it.
- A08: A wide table leaves no **Add column** control without scrolling sideways.
