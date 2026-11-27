# Folder view failure list

This list is an input to the stage 3 acceptance cases for `/s/:space/d/*` and the
shared synthetic listing used by the space home. An independent author derives
the checks. The existing routes and actions are in `FolderView.tsx` and
`FolderActions.tsx` under `web/src/app/`.

## Loading, identity and navigation

- FV-01: A tree request loads forever, makes overlapping requests, or shows a
  prior space or folder while a different route loads.
- FV-02: A late response for an old space or path changes the new listing,
  header, document title or actions. Unmount and logout must stop its work.
- FV-03: A 401 does not notify authentication or leaves private rows visible.
  A 403 must show the existing no-access view and request-access behavior.
- FV-04: A missing space, missing folder or non-folder path does not show the
  correct 404. A network or other server error must offer the existing retry.
- FV-05: An empty, malformed or wrong-shaped tree is treated as valid. Valid
  extra fields and both documented tree shapes remain accepted.
- FV-06: A nested folder is not found by its full path, or its document title
  and shell breadcrumbs use another folder's title or path.
- FV-07: A row navigates to the wrong space, page id or folder path. Keyboard
  activation and browser history must continue to work.

## Listing

- FV-08: The folder title, child order, empty state or displayed text differs
  from the current listing. Duplicate sibling titles use the established
  filename disambiguation and title attribute.
- FV-09: A page, folder, board, table, form, PDF, base or Office document gets
  the wrong icon or route. Office formats retain their distinct icons.
- FV-10: The root listing shows `_templates`, or hides a same-named nested
  entry that is not the root templates folder.
- FV-11: Classes, translated text, accessible names, focus or overflow differ
  at phone or desktop widths in light or dark theme.

## Folder actions and access

- FV-12: Actions appear before node authorization loads, or a missing, failed
  or stale node response enables actions for the wrong folder or user.
- FV-13: Access is unavailable when the current page offers it, or its dialog
  loses roles, grants, manager controls, invite, restriction or error states.
  Unauthorized users must not gain a write through the replacement view.
- FV-14: Create page or folder uses the wrong parent, space, path, title or
  existing server endpoint. An empty name must not submit. Success closes
  the dialog and refreshes the tree; failure keeps the input and shows error.
- FV-15: Move includes the folder itself or a descendant as a destination,
  sends the wrong destination, fails to refresh the tree or navigates to the
  wrong space root. A failed move must leave the dialog usable.
- FV-16: Delete submits before the destructive confirmation, targets a wrong
  folder, allows duplicate writes while busy, or loses the current warning.
  Cancel and Escape must not delete. Success refreshes and navigates home.
- FV-17: Create, move, delete, grant, revoke, restrict or invite loses its
  pending, error, cancel or success behavior. Do not add a write protocol.
- FV-18: A successful write leaves the unported shell's tree or access state
  stale. A response after route replacement must not change the new folder.

## Existing test ownership

There is no React-only `FolderView` test file in this checkout. Existing
`treeUtils.test.ts` and `NoAccess.test.tsx` cover shared helpers and screens;
they stay until their own implementations are replaced. FV-03 and FV-13–18
also apply when the root listing appears on the space-home route.
