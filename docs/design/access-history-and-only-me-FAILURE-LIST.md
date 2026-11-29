# Access history and the "Only me" folder: failure list

Topic: [[effect-folio-team-areas]]. Authority: ADR 0047 and INTENT rules 137 to 140; owner decisions of
2026-11-12: an "Access history" list for space managers in the space's Access dialog, and an "Only me" switch in
the New folder dialog, on both builds, React first. On `main` the list may be React inside the existing dialog
island (owner exception for this list).

An independent author writes these cases as tests before the interface is accepted. The implementer writes no
test that gates this interface. Cases marked (browser) need the real app: jsdom does not show them.

## What is built

**Access history.** In the Access dialog of a **space**, a person who can read the space audit (`can.audit` of
`GET /api/nodes/:id`, which is a manager of the space) gets an "Access history" section. It is closed at first.
Opening it reads `GET /api/nodes/<space id>/audit` and lists the entries, newest first.

**Server addition for it.** The audit answer gets `people`: the id and name of every person an entry names as
actor or grantee, and their email for an instance administrator only, as `GET /api/nodes/:id/grants` already
does. A removed person is named "Former member".

**"Only me".** The New folder dialog gets a switch "Only me", off at first. With it on, the folder is created
with `POST /api/folders` `{ parent, name, restricted: true }`.

**Times (owner decision, 2026-11-12).** A kernel audit entry holds an actor and a command, no time. The audit
route adds a `time` to each entry: the time of the entry's event in the authorization log. This is a server
addition only; the kernel and its audit are unchanged. The list shows the date and time of every entry.

Known limits, not failures: publish and unpublish, and a grant on the space itself by
a person who is not an administrator, are not in the audit (rule 140, owner decision).

## Access history

| Id | The feature fails when |
|---|---|
| H01 | A manager of the space does not get the "Access history" section in the space's Access dialog |
| H02 | A person without the audit right gets the section: an editor or viewer of the space, a guest, or an instance administrator who does not manage the space |
| H03 | The section shows in the Access dialog of a folder or a page |
| H04 | The audit is requested before the section is opened |
| H05 | The entries are not newest first, or the section does not say that it is newest first |
| H06 | A restrict by an editor on a folder they created does not show the person, the action and the folder's name |
| H07 | A grant does not show who gave it, to whom, the role word (Viewer, Commenter, Editor, Manager) and the folder or page; or a revoke, or an unrestrict, is not told apart from it |
| H08 | A person is shown as a raw id to a space manager who is not an instance administrator: the actor, the grantee, or a grantee from outside the space |
| H09 | A removed person is shown as an id or breaks the list, instead of "Former member" |
| H10 | An email address is shown to a person who is not an instance administrator |
| H11 | A grant made through a token does not show its owner and the token's name |
| H12 | A recorded administrator read does not show who read, what, and when |
| H13 | An entry about a folder or page that is deleted, or that the tree does not hold, shows an id, raw JSON or nothing, or breaks the list |
| H14 | An entry of a kind the list has no sentence for (space created, deletion, moved administrator grants, invitation, batch change) is dropped, blank or raw JSON |
| H15 | More than 20 entries are all rendered at once, or the rest cannot be shown |
| H16 | A failed audit request breaks the rest of the dialog, or shows no message |
| H17 | After a change made in the same dialog, an open history does not show the new entry |
| H18 | The section's toggle has no accessible name or expanded state, the list is not a list, or it cannot be reached and opened with the keyboard |
| H19 | (browser) Text or controls are unreadable in the light or the dark theme, or the dialog overflows on a phone-width screen |
| H20 | The two builds behave differently |
| H21 | An entry of the audit answer has no `time`, or the list shows no date and time for an entry |
| H22 | An entry's `time` is not the time of its event in the authorization log: a restrict, a grant, a revoke, an unrestrict; each entry of one administrator batch (they share the batch's time); the entries of a first sign-in with an invitation; a moved-grants entry |
| H23 | With `time` taken away, the entries differ from the kernel's audit for the same reader and space: in content, in count or in order |
| H24 | The times are not in order with the entries (a newer entry has an earlier time than the one after it), or a recorded administrator read loses its own recorded time |
| H25 | A caller who may not read the audit gets anything but an empty list: a time, a count or a person |

## "Only me"

| Id | The feature fails when |
|---|---|
| O01 | The New folder dialog has no "Only me" switch, or it is on at first |
| O02 | The text beside the switch does not say who can open the folder: you, the managers of this space, and instance administrators, whose reads are recorded |
| O03 | With the switch on, the request lacks `restricted: true`, or the created folder is not restricted with its creator as manager |
| O04 | With the switch on, another member of the space still finds the folder in the tree, search or quick switcher; or a manager of the space does not |
| O05 | With the switch off, the request carries `restricted`, or anything about folder creation differs from before |
| O06 | A refused request (for example a demo account) leaves a folder behind, or the dialog shows no message, or closes |
| O07 | The switch keeps its state when the dialog is opened again |
| O08 | The switch has no accessible name, cannot be toggled with the keyboard, or Enter in the name field no longer creates |
| O09 | After a create with the switch on, the creator does not see the folder in the tree without a reload |
| O10 | A guest who can create in a shared folder cannot use the switch there |
| O11 | (browser) The switch and its text are unreadable in the light or the dark theme |
| O12 | The two builds behave differently |
