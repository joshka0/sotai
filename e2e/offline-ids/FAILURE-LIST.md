# Offline page-id swap failure list

This list defines what the web client and server must do when a page is
created offline. The browser gate in this directory is written from this
list only. The implementer of the swap does not write the gate.

Sources:

- `authz/INTENT.md` rule 57: the server allocates every new page id. Create
  commands carry no id.
- `e2e/authz-http/CONTRACT.md`, section "Rule 57": the device sends its local
  ULID as `retryKey`. The server keeps the first answer of each
  (actor, retryKey) pair. A repeated request from the same actor with the
  same key answers 200 with the same page id and creates nothing. The key of
  another actor is independent.
- Operator decision, 2026-10-20: after sync, the client replaces the device
  id with the server id in its local page store, the dirty list, the
  y-indexeddb rooms, the query cache, the open URL, and canvas nodes that
  reference page ids.

Terms:

- **Device id**: the ULID that the browser gives a page created offline.
- **Server id**: the id in the server's create answer.
- **Swap**: the client work that replaces the device id with the server id.
- **Settled**: the client is online, its sync queue is empty, and no request
  is in flight.

Each item names the observable outcome. A case fails when any part of its
outcome does not hold within 30 seconds of the client going online.

## Single page

1. A page created offline and synced exists on the server under a server id
   that is not the device id. The server page has the offline title and the
   offline body text.
2. After the swap, the server answers 404 for the device id, also to the
   page's creator (`GET /api/pages/<device id>`). The device id never names
   a page on the server.
3. Text typed while the create request is in flight (the request is held
   open, then answered) reaches the server page. No text typed before,
   during, or after the create answer is lost or doubled.
4. Text typed after the swap, in the same open editor, reaches the server
   page without a reload.

## Parent and child

5. A parent page and a child page both created offline sync as two server
   pages. The child's server parent is the parent's server id, not the
   parent's device id. Both have their offline text.

## Lost answer and retry

6. If the server commits the create but the answer never reaches the client,
   the client retries. After it settles, the space holds exactly one page
   with that page's offline text, and the client's page tree shows it under
   the server id of that one page.
7. Over HTTP, the same actor sending the same `retryKey` twice gets 201 and
   then 200 with the same page id. The second request creates nothing.
8. Over HTTP, a second actor that sends the first actor's `retryKey` gets a
   new page with a different id. The answer never returns the first actor's
   page id.

## Reload during the swap

9. If the tab reloads right after the server answers the create (before the
   swap can finish), the client settles after the reload with exactly one
   server page that holds the offline text. The client shows no page under
   the device id.

## Persistence failure

10. If the browser's IndexedDB writes fail while the swap runs, no offline
    text is lost and no duplicate page appears. After IndexedDB works again
    and the tab reloads, the client settles with exactly one server page
    that holds the offline text.

## Client stores after the swap

11. Dirty queue: after the client settles, no dirty or queued entry names the
    device id.
12. Local page store: after the client settles, no local page record names
    the device id.
13. y-indexeddb rooms: after the client settles, no IndexedDB database or
    room is named for the device id. If a room for the page remains, it is
    named for the server id and holds the offline text. (The client may
    delete its copy once the server confirms it; the server copy is checked
    by item 1.)
14. Query cache: after the client settles, the page tree shows the page
    once, under its server id. The rendered app never shows the device id.
    (The cache is not visible from outside the app; the rendered tree and
    page are what it feeds.)
15. Open URL: if the page is open in the tab when the swap happens, the
    address bar changes to the server id without a full reload, and the
    editor stays open. A reload of the new address opens the same page.

## Canvas references

16. An Obsidian canvas with a file card for the path of a page created
    offline shows that card, after the swap, as a link to the server id. The
    server's canvas payload names the server id for that card. No canvas
    card names the device id. (Setup needs a canvas page in the space.
    Canvas pages come only from `.canvas` files in an imported Git
    repository.)

## Other users

17. A second user with read access sees the page only under its server id:
    the server answers 404 to that user for the device id, the device id
    appears in none of that user's lists or the page tree, and the
    collaboration room of the server id shows that user the offline text.

## Permissive-client checks

Each item must reject a client that skips that part of the swap:

- A client that keeps the device id in the URL fails item 15.
- A client that never remaps the dirty queue fails item 11 or item 4.
- A client that sends a new `retryKey` on retry fails item 6.
- A client that keeps the device-id room fails item 13.
- A client that does not remap the child's parent fails item 5.
