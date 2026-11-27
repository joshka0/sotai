# Access matrix failure list

## Read audit

- R01: An admin opens a live resource using admin read and no space audit entry records the actor, time and resource.
- R02: Starting a live session using admin read does not record the read in the resource's space audit.
- R03: A read already allowed by a grant, publication or share link records an admin-read entry.
- R04: A list, search, backlink, count or live-session refresh records an admin-read entry.
- R05: A non-admin, disabled admin or agent receives admin-only read access or creates an admin-read entry.
- R06: A restricted resource or a resource in an unmanaged space cannot be opened by an active admin.
- R07: The audit entry is missing, duplicated, attributed to the wrong actor or resource, or unavailable to space managers.

- R08: An admin-only page body, raw Markdown, table, base, form, board or other content open lacks a read audit entry.
- R09: An admin-only historical version, historical file or diff returns content without a read audit entry.
- R10: An admin-only Markdown, PDF, DOCX, YAML, print, table or space ZIP export returns content without the relevant resource read audit entries.
- R11: An admin-only file or attachment download returns content without the relevant resource read audit entry.
- R12: An admin-only embed or public site preview returns content without a read audit entry.
- R13: A public site, publication, share-link or print-ticket read writes an admin-read entry although that access independently permits it.
- R14: An export containing multiple resources fails to identify every resource opened only by admin read, or logs a resource not included in the export.
- R15: An admin-only file or image read fails to write exactly one space audit entry with actor, time, space resource and file path, including for unreferenced files.
- R16: A file read permitted by a grant, publication or share link writes an admin-read entry, or repeated admin-only image reads are deduplicated.
- R17: An admin-only page-properties content read returns properties without a read audit entry.
- R18: A print ticket writes an audit entry on issuance, permits redemption after access to any included resource is revoked, or permits a second redemption.
- R19: An admin-only page metadata read returns headings or block metadata without a read audit entry.
- R20: An admin-only comment thread read returns comments or quoted page text without a read audit entry.
- R21: A mention or reply notifies an admin-only reader, or a notification feed exposes a notice after the page becomes admin-only, or the feed writes an admin-read entry.
- R22: An admin with no granted read on a space sees extra entries in their own page-change history, or that history writes an admin-read entry.

## Batch API

- B01: A token, anonymous caller, inactive user or non-admin submits an admin batch successfully.
- B02: An active admin with a cookie session cannot submit valid space grants and revokes.
- B03: An empty batch is accepted or writes an audit entry.
- B04: A batch with any refused change applies one or more changes or records their audit entries.
- B05: The response omits a refusal, reports the wrong reason or zero-based index, or changes refusal order.
- B06: A batch accepts an invalid role, recipient, resource type or missing resource, or leaks an unreadable target.
- B07: Batch validation uses the result of an earlier change instead of the state before the batch.
- B08: Accepted changes apply out of order, so the last change to the same grant does not win.
- B09: An accepted change lacks its own correctly routed space audit entry.
- B10: A batch permits an agent recipient, or a folder or page change through the admin space exception.

## Matrix page

- M01: The admin cannot reach the matrix from Access, or a non-admin can use it.
- M02: The grid omits a space, everyone, a group, a user, or a current space-level role.
- M03: A cell offers an invalid role or cannot select none, viewer, commenter, editor and manager.
- M04: Choosing a role in a cell does not send exactly one batch with exactly that one change, sends it with a stale or wrong target, or sends anything when the chosen role equals the current role.
- M05: A saved change is not shown as the cell's role after the save, or the grid does not reload it from the server, or another cell changes.
- M06: A refused or failed save changes grants, leaves the chosen role in the cell instead of the current role, or does not show the reason in that cell.
- M07: While a save is in flight, the cell can be changed again, or nothing shows that it is saving.
- M08: Filtering columns hides the wrong subjects (by name or email), or a cell in a filtered grid saves to the wrong subject.
- M09: With about 15 spaces and 100 users, headers do not remain visible or horizontal scrolling escapes the grid.
- M10: The obsolete grant-me-manager control or its unused route remains available.
- M11: Editing space roles changes folder or page grants, or their Access dialogs no longer manage them.

## Agent folder

A page under the space-root `.agent` folder is readable only by someone who administers the space (an instance admin, or Manage on the space) acting as themselves. An administrator's API token is not an administrator. `.agent` deeper in a path (`notes/.agent/x.md`) is an ordinary folder.

- A01: A page read route (page, meta, history, revision, embed, subtree, my-role, backlinks, graph, comment threads, properties, resolve by path) of a `.agent` page opens for a non-administrator: an editor, a viewer, a holder of only a page grant on the page, the token of a space admin, the token of an editor. It answers anything but 404, says anything of the page, or lets them start a comment thread. The space admin or the instance admin without a grant cannot open it.
- A02: The tree, the space graph, orphans, unresolved links, tags, property types or the rules indicator of a space show a `.agent` page or its folder to a non-administrator, or hide them from an administrator. `notes/.agent/` is hidden from anyone.
- A03: A search, with or without a space, by prefix, by a misspelled title word, by a tag or by `in:.agent/`, finds a `.agent` page for a non-administrator, or misses it for an administrator.
- A04: The live room of a `.agent` page opens for an editor, a viewer, or a holder of only a page grant (it must answer 404), or is refused to an administrator who is signed in. `notes/.agent/x.md` is not an ordinary room.
- A05: Moving a page into `.agent` does not hide it from an editor at once, moving it out does not show it again, an editor can move a page into `.agent`, or an editor cannot move a page into `notes/.agent`.
