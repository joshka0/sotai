# Offline database open while another tab blocks the upgrade: failure list

Incident 2026-11-09, a production release (8137bd04): a browser tab that runs the
previous app version keeps the IndexedDB database `folio-offline` open at
version 1 and does not close it on `versionchange`. A tab with the new app then
opens `folio-offline` at version 2. Observed: the new tab shows
"Loading the page…" forever and never requests `/api/pages/<id>`; a manual
`indexedDB.open('folio-offline', 2)` in that tab fires no event at all.
`indexedDB.databases()` still lists `folio-offline@1`. Closing every old tab
lets the new tab load.

Contract: the browser offline storage (`web/src/app/offline/db.ts`, and every
other module that opens an IndexedDB database at a version) never makes the
app wait for an upgrade that another tab blocks. While blocked, the app works
from memory, as it does when IndexedDB is unavailable.

The "old tab" in each case is a second page of the same origin that opens
`folio-offline` at version 1, creates the legacy stores `pages` and `dirty`,
and ignores `versionchange`.

1. With an old tab holding version 1 open, the new app loads a server page:
   the page body renders and `GET /api/pages/<id>` (or the table endpoint) is
   sent. No "Loading the page…" after 10 seconds.
2. With an old tab holding version 1 open, every offline store call
   (`getAll`, `put`, `delete` on `pages` and `dirty`) settles within
   2 seconds. None waits for the old tab.
3. With an old tab holding version 1 open, repeated calls (the second store,
   a retry, a later page navigation) also settle within 2 seconds. A blocked
   upgrade request is never followed by a second open request that waits
   behind it.
4. While blocked, the app reports offline storage as unavailable (the
   retained-work notice), and writes made in that state stay readable in the
   same tab.
5. When the old tab closes, the pending upgrade completes. After that, the
   database is at version 2 with the stores `owned-pages` and `owned-dirty`,
   and the legacy stores `pages` and `dirty` with their records are intact.
6. A blocked request that later succeeds leaves no connection open: a third
   tab can then open or upgrade `folio-offline` without being blocked by it.
7. Without any old tab, the normal path is unchanged: version 2 opens, the
   owned stores are created, legacy records stay, and data written through a
   store is read back after a reload.
8. A newer tab that requests a higher version: the current tab closes its
   connection on `versionchange`, and its next store call opens again instead
   of using the closed connection.
9. An open that fails with `error`: the call rejects (the store falls back to
   memory), and a later call can open the database again.
10. The same never-wait rule holds for every other versioned IndexedDB open in
    the app (for example a snapshot or recovery database), when a connection
    in another tab blocks it.
