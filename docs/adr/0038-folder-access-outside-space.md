# 0038: Folder access outside a space

Date: 2026-11-10
Topic: [[effect-folio-sharing]]
Status: Accepted

## Context

The authorization kernel grants access to a folder and its descendants without
space membership. The space list and read routes required a space role, so a
person with such a grant could not navigate to the folder.

## Options

- List a space when the person can read a page or folder in it.
- Add a space viewer grant when sharing a folder. This exposes other content.
- Change the kernel. The existing kernel already expresses the required rights.

## Decision

A signed-in person with readable nodes sees a `guest` entry in the space list.
This entry grants no role on the space. It has a slug and name, but no page
count, settings, import report or agent-rule counts. Disabled users and token
actors do not gain visibility through this projection.

Tree, resolve, scoped search, tags, graph, orphans and unresolved links admit
this person. Their existing node filters still decide which content is readable.
`GET /files/:space/*` admits this person for a readable page and for a file
that a readable page references, with the rule that public sites and share
links already use. Any other path is the 404 of an unknown file.
The tree builder removes unreadable ancestors and promotes readable children.
Space writes, members and templates keep their space-role checks. The UI hides
space actions and counts from guests. Page actions use the page's own role.

For a manager who is not an instance admin, a folder or page Access dialog
takes an exact email address. It calls `POST /api/nodes/share`, which resolves
verified accounts under ADR 0036. Unknown and unverified addresses both return
`no such user`. Non-admins receive no people directory. An instance admin
keeps the people search and the invitation panel on every node. The existing
space invitation flow stays separate.

The frozen `authz/` kernel does not change. A grant, restriction or revocation
keeps its existing kernel meaning. Members retain their previous space roles
and response data.

## Consequences

The session and spaces contracts accept `guest` as a visibility marker.
`SpaceInfo.pageCount` is absent for guests. It remains present for members.
The projection reads current authorization state on each request. Revocation
removes guest visibility on the next request.

Folder paths remain the existing navigation identifiers. Ancestor nodes and
titles are omitted from the guest tree and UI. Ancestor folder slugs remain
visible in URLs. The owner accepted this limit on 2026-11-10.

Parked: use id-based folder routes to remove ancestor slugs from URLs. No
route contract changes in this implementation.

## Guest view

Added on 2026-11-11 (guest UX, failure list B1-B12; contract in
`shared/spaceAccess.ts`).

`GET /api/spaces/:space/my-access` tells the client what the caller can do in
a space. A member gets their space role and no entries. A guest gets
`spaceRole: null`, `guest: true` and their top-level entries: the children of
the space root node of the guest tree that `GET /api/spaces/:space/tree`
builds for them, in tree order, with the tree's ids, paths and titles. A
folder stays `folder`; every other kind is `page`. Each entry carries the
kernel recheck role (`viewer`, `commenter`, `editor`, `manager`) and, for a
folder, the kernel `Create` check as `canCreate`. The route reads current
authorization state on every request, so a revoked grant or a left group
drops the entry on the next request. A caller who cannot read the space, and
a guest who calls with a token, get the 404 of an unknown space. A member's
token answers as `GET /api/spaces` does for that token: its space role is
capped by the token's ceiling.

The interface uses it only for a guest:

- Space home shows a guest notice: the space shared some folders and pages
  with you, and each top-level entry with what the guest can do there (View,
  Comment, Edit, Manage).
- Each top-level sidebar entry of a guest shows the same word as its role.
  A folder entry with `canCreate` gets a New page button. The folder screen
  shows New page from `GET /api/nodes/:id` `can.create` on subfolders, as it
  already did. A guest's New page dialog keeps the folder it opened in: it
  offers no location and no task board, because the server refuses the space
  root and the tasks folder.
- The client keeps the answer under the query key
  `['tree', space, 'my-access']`, so every tree refresh refreshes it.

Members see no change: no notice, no labels, no new requests.

`GET /api/nodes/:id/grants` also returns `people`: the id and name of every
person a user grant of the node names, and their email for an instance admin
only. The Access dialog of a manager who is not an instance admin uses it to
show names instead of raw user ids (B11). The caller already sees these ids
through the grants. The folder Access dialog names the folder, not the space,
on both builds (B12: the React build passed no title before).

## Known limits

- A personal access token of a guest lists no guest space: the projection is
  for a browser session of a person. MCP memberships drop guest entries.
- A guest gets New page on a top-level folder from `my-access` and on a
  subfolder from the folder screen; the sidebar shows no New page on a guest's
  subfolder rows.
- A guest's page entries keep the space-role row actions: a guest with an
  editor grant on a page edits it, but the sidebar offers no rename, move or
  child page on it.
- Space-wide reads that keep their space-role check answer 404 to a guest:
  templates, members, mentionable people, the files listing, property types,
  the space timer and base previews.

## Verification

The independent F1-F15 contract owns the acceptance tests. This change adds a
unit test for the pure projection and updates the Access dialog test for the
manager email field. The hand-off records the commands that ran and the ones
that could not run.
