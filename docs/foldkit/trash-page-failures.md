# Trash page failure list

This list defines the stage 2 acceptance cases for `/trash`. An independent
author derives the checks. The server contract is in `shared/contracts.ts`;
the current route and requests are in `web/src/app/trash/`.

## Access, loading and identity

- TR-01: An unsigned caller sees trash data or a 401 fails to notify the auth
  owner. Logout, user change or unmount must clear rows and cancel work.
- TR-02: Client code grants access beyond the server's scoped result, hides
  the route from a signed-in user, or exposes a restricted item's title or path.
- TR-03: Loading, empty, server error or network error shows the wrong state,
  stays pending forever, or renders stale data as the result of a new filter.
- TR-04: An old list, settings or mutation response changes a later filter,
  page, user or mounted route. Requests and listeners stop on unmount.
- TR-05: A malformed list, item, settings or mutation response reaches the
  view as valid. Extra fields in a valid response remain accepted.
- TR-06: Returning focus does not refresh the list, or a focus refresh creates
  overlapping requests or changes filter and pagination state.

## Filters, rows and navigation

- TR-07: `?space=` does not initialize the filter, update the URL or survive
  navigation. Changing any filter resets the offset and uses the existing
  server-side space, kind, date, limit and offset parameters.
- TR-08: A delayed result for older filters or offset overwrites newer rows.
  Space options come from the response's full `spaces` list, not the page.
- TR-09: Previous, next, range or disabled states are wrong at page boundaries,
  including an empty final page after another user changes the trash.
- TR-10: A row loses or mislabels its title, kind, space/path, deleter, date,
  child count or restricted placeholder. Unknown deleters remain `unknown`.
- TR-11: Locale, translated text, classes, focus, keyboard access or table
  overflow differ at phone or desktop widths in light or dark theme.
- TR-12: The back link or a restore toast link navigates to the wrong URL.
  A restricted item must never offer an open link.

## Restore, permanent delete and retention

- TR-13: Restore sends the wrong id or permits duplicate submissions while
  busy. Failure must show the localized error and keep the item recoverable.
- TR-14: A successful restore fails to refresh trash, the affected space tree
  or the space list. A normal toast shows the actual `restoredPath` and page.
- TR-15: A conflict toast shows the old path rather than the returned renamed
  path. A restored space uses its space message and destination.
- TR-16: A restricted restore leaks its title, path or open link; it must show
  the existing restricted-success message.
- TR-17: Permanent delete or empty sends a request before confirmation, uses
  the wrong item or space, or allows another submit while busy. Cancel,
  Escape and backdrop dismissal must not perform the write.
- TR-18: Confirmation loses its destructive label, item-specific warning,
  busy state, focus behavior or usable cancel control.
- TR-19: Delete or empty success does not refresh the list. Empty reports the
  server's removed count. Failure closes the confirmation and shows an error.
- TR-20: A non-admin sees or writes the instance retention setting. An admin
  must see the fetched value, edit without losing a draft, and send a positive
  integer or null through the existing endpoint. Pending and failure states
  must preserve the current behavior.
- TR-21: Concurrent changes, route replacement, retry or response loss causes
  an unintended extra write. Do not add a new receipt or write protocol.

## Existing test ownership

The React-only `web/src/app/trash/TrashPage.test.tsx` was deleted with the
route. These failure items own its checks:

| Existing test | Failure item |
| --- | --- |
| Lists item fields and unknown deleter | TR-10 |
| Restores with a path and page link | TR-12–14 |
| Shows the actual path after a conflict | TR-15 |
| Requires confirmation for permanent delete | TR-17–18 |
| Restricts the title, path and restore link | TR-02, TR-16 |
| Narrows the list by kind | TR-07–08 |
| Shows an empty trash | TR-03 |
