# ADR 0002: Keep page files and folder nodes separate

- Date: 2026-10-20
- Status: accepted
- Topic: effect-folio-auth

## Context

The old storage code treated `index.md` as its containing directory. A move or
delete of that page also affected sibling pages. The kernel gives a page and
its containing folder separate ids. Its command authorizes one node and its
actual descendants.

## Options

1. Keep the old directory operation and authorize the containing folder.
2. Treat `index.md` as a page file. Use a folder id for a folder operation.

## Choice

The operator chose option 2. An index page follows the same file rules as any
other page. A page can still have a same-named child directory, such as
`plan.md` and `plan/`. That directory contains the page's actual descendants.

## Consequences

Moving, copying, renaming, or deleting `index.md` no longer affects its siblings.
The tree shows the containing folder and its index page as separate nodes.
Deleting a space uses the space id. Deleting a folder uses the folder id.

The frozen kernel permits pages below pages but rejects folders below pages.
The operator chose transparent intermediate directories in that case. For
`plan.md` and `plan/sub/child.md`, Child has Plan as its authorization parent.
Its file path stays `plan/sub/child.md`. Read paths hoist the transparent
folder's children. The directory has no independently editable folder policy.

An incoming bare-directory link to an index page follows that page when its
filename changes. The link then names the new file; the folder stays in place.
