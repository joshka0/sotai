# Native quick switcher: failure list

Contract for `web/src/app/switcher/page`, the Foldkit port of `QuickSwitcher.tsx` on the kit palette. An independent author turns each item into a test. It carries over the behaviour of the three React test files, which this port retires, and the changes listed at the end.

## Opening and keys

- SW-01: Cmd+K, the header button and a tag chip open the switcher with the given query, focus in the box, and the caret after the query.
- SW-02: On open nothing is highlighted, so Enter picks nothing.
- SW-03: Arrow keys move the highlight while focus stays in the box. Enter runs the highlighted row.
- SW-04: The first hit is highlighted when results arrive, so Enter right after typing opens the top hit.
- SW-05: Escape clears the text first. Escape with an empty box closes the switcher.
- SW-06: Clear empties the box, and it shows only while the box has text.

## Search

- SW-07: One request for a typed word after the 200 ms debounce, also when typing fast. A stale answer never replaces a newer one.
- SW-08: Emptying the box removes the hits at once, with no wait for the debounce.
- SW-09: Search runs in every space by default. Each hit names its space by name, and falls back to the slug, never blank or `undefined`.
- SW-10: A hit opens its page in its own space and closes the switcher. So does a recent page of another space.
- SW-11: Every page kind shows its icon, and none is dropped: board, PDF, Office, form, base, folder, table.
- SW-12: A hit shows its snippet and up to three tags, then `+N`.
- SW-13: A query that finds nothing shows exactly one empty state, with `data-testid=empty-state`. It cannot be highlighted: Enter after it opens Save this search.
- SW-14: A failed search shows no stale hits and no crash.

## Scope

- SW-15: With a current space the chip offers Only <space> by name, unpressed, and the search stays on every space. It is a real button, right after the box in the Tab order.
- SW-16: Pressing Only scopes the next search to that space. The chip then names it, and pressing the chip returns to every space.
- SW-17: With no current space there is no chip. A slug is the fallback name. The chip follows the language.

## Saved searches and recents

- SW-18: Saved searches lead the list while the box is empty, and disappear when text is typed.
- SW-19: Picking a saved search fills the box and runs it in its pinned space, or in every space.
- SW-20: Delete on a saved row asks first and does not run the search. Cancel or Escape leaves the switcher open. Confirm deletes and refreshes the list. A failure shows a toast.
- SW-21: The delete button is reachable with the keyboard, and its name includes the saved search's name.
- SW-22: Save this search and Save as base show only after a finished search whose query parses to something. Not while it runs.
- SW-23: Save stores the name and the scope it ran in. The name starts as the query, cut to 80 characters. An empty name cannot save.
- SW-24: Recents show only after validation. Pages that fail validation leave the list and localStorage. A failed validation shows no recents and removes nothing.
- SW-25: Text filters recents and actions with the fuzzy filter.

## Actions and permissions

- SW-26: Editors get the create actions and Save as base. Others do not. Theme, help and tour show for everyone. Role comes from memberships, else the space list.
- SW-27: A create action creates the page at the space root, also offline, and opens it. An unsupported kind offline, or a failure, shows a toast.
- SW-28: The theme action names the current mode, moves to the next one, applies it, and closes.

## Session and analytics

- SW-29: Navigation or a session end closes the switcher. No stale answer changes a later switcher, and nothing of a former user shows.
- SW-30: Closing sends one `sotai_search` event with only `has_results`, never the words typed, and none if no search finished.
- SW-31: Operators show while the box is empty or holds `:`. A click inserts the operator, keeps focus in the box and sets the caret. Operator chips are not in the Tab order.

## Changes from the React switcher

- SW-32: Help, New base, New task board and Save as base close the switcher, then open their React dialog. In React they opened over a switcher that stayed open. The native dialog in the top layer would hide a React overlay.
- SW-33: Those dialogs still work: they open once, and close without reopening the switcher.
- SW-34: The list uses `listbox` and `option`, not `menu` and `menuitem`.
