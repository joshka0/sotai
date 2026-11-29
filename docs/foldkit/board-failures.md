# Native board failure contract

Topic: `effect-folio-foldkit-frontend`

Status: planned board port and independent acceptance contract. This list is
not evidence that the native board passes. The source inventory was checked at
`7e7b9dd6`. An independent author derives the checks from this list. The
product author does not write or weaken those checks.

[ADR 0023](../adr/0023-foldkit-checkpoint-and-lock-in.md) makes this the
checkpoint feature. [ADR 0024](../adr/0024-native-board-canvas.md) keeps the
Excalidraw scene in Yjs and in exported SVG, with no board data migration.
Foldkit owns tools, selection, and undo. A Foldkit Mount owns the canvas and
uses exact, age-qualified React-free Excalidraw element packages. All current
board features remain. The
[stage 3A2 failure contract](stage3a2-failures.md) and
[stage 3B failure contract](stage3b-failures.md) still apply.

The cases below name failures, not an implementation design or a test result.
Where an operator decision is open, the checks must use the chosen acceptance
bar. A change to visible behavior needs a new failure item before its code.
The research summary `2026-10-29-2245-effect-folio-board-canvas-options`
describes the package evidence and its limits. Use representative boards
made by Sotai, the prior Excalidraw editor,
Confluence import, and the assistant. Include arrows, text, images, freehand,
frames, library items, reactions, and concurrent edits. Do not use a scene
made solely by the new implementation as the compatibility oracle.

## Ownership, routes, and loading

| ID | Failure to detect |
|---|---|
| BRD-001 | A board still mounts the React Excalidraw editor, or a second editor owns its scene, tools, selection, or history. |
| BRD-002 | Canvas state and the Foldkit model disagree about the active tool, selected elements, or undo state. |
| BRD-003 | A private board, root share board, or offline-created board opens the wrong page or room. |
| BRD-004 | A viewer can edit a private board, or a shared child board edits the share link's root board. |
| BRD-005 | A static board view renders untrusted SVG as executable document markup. |
| BRD-006 | A view-only share link, revoked link, or account with viewer access gains write access through a stored Edit preference. |
| BRD-007 | An authenticated user's effective page role and a share link's mode are resolved in the wrong order. |
| BRD-008 | A link that expires or is revoked while open keeps accepting edits or hides the access failure. |
| BRD-009 | A delayed role, page, share, or scene response for a previous route changes the current board. |
| BRD-010 | Loading, invalid link, expired session, failed load, and offline unavailable states are confused or lack a usable recovery. |
| BRD-011 | A failed or corrupt load is treated as a new empty board and writes over an existing scene. |
| BRD-012 | A new board cannot open as empty, or its initial empty snapshot overwrites a scene before the first sync. |
| BRD-013 | An available board remains on its loading state after offline persistence is ready and the room can connect. |
| BRD-014 | A late metadata response blocks scene loading, names an export for the wrong page, or recreates the active room. |
| BRD-015 | A board chunk or asset fails to load and the user cannot retry, or a stale chunk leaves the page stuck. |
| BRD-016 | Opening an unrelated route downloads the full board editor, or opening a board starts duplicate room providers. |
| BRD-017 | A board remount or a query-only change loses pending edits, duplicates listeners, or uses the previous page's state. |
| BRD-356 | The page route does not use the native board after takeover, still imports the React BoardCanvas island, or leaves the stopgap route available. |
| BRD-258 | A server-backed board accepts edits before its page role is known, or after the role request fails. |
| BRD-259 | A stale page-role response enables editing for a different board, route, or identity. |
| BRD-260 | A local board takes its editing permission from a different space or session. |
| BRD-261 | A local board remains writable after its server handoff refuses editing rights. |
| BRD-266 | A local board keeps stale edit controls or an active gesture after the current session's space permission changes. |

## Existing data and scene round trip

| ID | Failure to detect |
|---|---|
| BRD-018 | An existing Excalidraw scene cannot open, edit, save, reload, and reopen in the prior editor without a migration. |
| BRD-019 | A board with an embedded scene in SVG loses its editable payload or becomes a static picture after a round trip. |
| BRD-020 | Scene element IDs change during a normal edit, breaking bindings, reactions, or assistant references. |
| BRD-021 | The Yjs roots `elements`, `board`, `files`, or `reactions` change name, meaning, or wire shape. |
| BRD-022 | Flat element JSON, scene fields, file records, or unknown preserved element properties disappear during a save. |
| BRD-023 | A background color, element style, stroke, fill, opacity, roughness, rotation, or drawing seed changes without an edit. |
| BRD-024 | Fractional indices or their ID tie-break change stacking order on reload or between clients. |
| BRD-025 | An older element version or version nonce overwrites a newer edit, or an equal-version conflict resolves differently across clients. |
| BRD-026 | A deletion tombstone is dropped or an old snapshot resurrects a deleted element. |
| BRD-027 | Restoring an older supported scene loses its labels, groups, frame membership, links, image IDs, or arrow bindings. |
| BRD-028 | A valid empty board is confused with a corrupt embedded scene or a failed request. |
| BRD-029 | A malformed or unsupported embedded payload is silently replaced with an empty writable scene. |
| BRD-030 | Duplicate or missing element IDs produce a crash, overwrite another element, or break a reference on import. |
| BRD-031 | A server-rendered preview, stored SVG, live Y.Doc, and reloaded board disagree about committed content. |
| BRD-032 | A board imported from Confluence loses its layout, images, labels, connectors, frames, or links on the first edit. |
| BRD-033 | Opening and closing an unchanged board creates content updates or changes the durable scene. |
| BRD-034 | Importing or opening an existing `.excalidraw` scene loses supported data, replaces the wrong board, or leaves the user unable to cancel. |
| BRD-354 | The licensed portable restoration differs from the pinned editor, drops attribution, accepts a corrupt scene as empty, or changes the board before the user confirms replacement. |
| BRD-357 | Undo or redo of a scene replacement overwrites a background changed later by another writer, or separates an unchanged background from the replacement gesture. |
| BRD-340 | A scene file appears to replace the board but the replacement does not reach peers until a later edit, or the previous scene remains visible to peers. |
| BRD-035 | A board exported as an Excalidraw scene file cannot be opened by the prior editor. |
| BRD-036 | Local viewport, pointer, selection, or temporary tool state is written as shared board content. |
| BRD-037 | A browser or server export escapes or changes the embedded scene encoding so existing decoders cannot read it. |
| BRD-270 | An SVG scene payload changes Unicode text, embedded binary files, or references when the server or prior editor reads it. |

## Collaboration and presence

| ID | Failure to detect |
|---|---|
| BRD-038 | Two clients editing distinct elements fail to converge after both receive updates. |
| BRD-039 | Concurrent edits to the same element violate the existing version and nonce reconciliation or leave clients permanently divergent. |
| BRD-040 | A remote update interrupts an active local drag or text edit with stale scene state. |
| BRD-041 | A remote scene update becomes a local edit, echoes indefinitely, or enters local undo history. |
| BRD-042 | Rapid create, resize, move, or delete events omit the final scene state for an already connected peer. |
| BRD-043 | A remote image record arrives after its element and the image never appears, or its arrival overwrites another file. |
| BRD-044 | A remote background, frame, binding, ordering, or deletion update does not appear without reopening the board. |
| BRD-045 | A disconnected client reconnects without sending pending edits or receiving the server's missed edits. |
| BRD-046 | A dropped socket frame leaves clients divergent after the existing resync and full-scene repair paths. |
| BRD-047 | A full-scene repair publishes stale data over a newer remote element or restores a deleted element. |
| BRD-048 | A read-only peer publishes scene or reaction mutations, including through keyboard, clipboard, or a stale gesture. |
| BRD-049 | A peer's name, color, cursor position, pointer button, or laser mode is absent or attributed to another peer. |
| BRD-335 | A peer's laser path is replaced by a cursor, crosses separate strokes, fails to fade, survives peer withdrawal or retirement, or enters the stored scene. |
| BRD-336 | A fading laser trail forces the full board to repaint on every animation frame, or leaves an animation running after withdrawal. |
| BRD-337 | The local laser cannot be toggled in View or Edit with its control or shortcut, publishes wrong coordinates or buttons, writes scene data, crosses gestures, or survives a mode, route, or session change. |
| BRD-050 | Cursor coordinates are wrong after either client pans, zooms, resizes, or uses a different pixel ratio. |
| BRD-051 | Leaving the canvas, disconnecting, or closing a room leaves a stale cursor, laser trail, or presence entry. |
| BRD-052 | A trailing pointer update fires after its room is closed, or pointer traffic starves scene updates. |
| BRD-053 | An older or malformed awareness record crashes presence rendering or prevents valid peers from appearing. |
| BRD-054 | A remote selection or cursor becomes durable board content or appears as the local user's own cursor. |
| BRD-055 | Two tabs with the same account collapse into one cursor or clear each other's presence when one closes. |

## Offline work and retirement

| ID | Failure to detect |
|---|---|
| BRD-056 | A signed-in board opens its socket or builds its initial scene before its local persisted Y.Doc is ready. |
| BRD-057 | A local-only board attempts to join a server room before the server creates the page. |
| BRD-058 | Offline edits, images, reactions, or pending dirty records disappear on reload or reconnect. |
| BRD-059 | The local-to-server page ID handoff drops edits, opens the wrong room, or deletes the only retained copy before acknowledgement. |
| BRD-265 | A board mounted after its ID handoff starts misses the event, opens the obsolete room, or writes before the server role is checked. |
| BRD-267 | The native board route does not start the session's offline sync engine, so local pages and dirty boards never sync. |
| BRD-268 | A preview opened during a stalled local-to-server handoff loads indefinitely and offers no retry. |
| BRD-060 | A board made offline cannot be edited from its available local data, or its save status claims server acknowledgement before it exists. |
| BRD-314 | A socket disconnect after the first successful sync resets board readiness, hides the loaded scene, or prevents offline edits. |
| BRD-061 | A board and its required fonts, code, or assets were warmed online but cannot be used offline. |
| BRD-347 | Startup warm-up reports success without the native canvas or the approved offline text assets, or loads export-only Noto before export. |
| BRD-355 | The warmed board cannot use Latin, Cyrillic, or Arabic offline, fetches export-only fonts before export, or silently substitutes other scripts or emoji when their online fonts are unavailable. |
| BRD-062 | A board first opened offline without its required editor files fails without a clear unavailable state and retry. |
| BRD-063 | Guest share access leaves a private durable offline copy in the visitor's browser. |
| BRD-064 | A late edit, image decode, file read, export, diagram render, network result, or timer from an old route mutates a new board. |
| BRD-065 | Logout, a current 401, or a detected identity change leaves private board pixels, labels, cursors, or actions visible or interactive. |
| BRD-066 | A new identity is admitted before board producers, observers, sockets, persistence, and other retired resources have settled. |
| BRD-067 | A pending local scene write is canceled instead of being joined and retained for the retired session. |
| BRD-068 | An old completion writes into a replacement identity's room, removes its Mount, or triggers its sign-out. |
| BRD-069 | An IndexedDB close failure drops the old Y.Doc or unconfirmed edits, or the failed-retirement Retry cannot recover them. |
| BRD-070 | Memory-only board work counts as retained before IndexedDB stores it or the server acknowledges it. |
| BRD-071 | Memory-only work is neither offered eligible server recovery nor reported as unsynced changes held only in this tab. |
| BRD-072 | After a changed or missing identity is detected, recovery sends the old principal's board work with the new cookie. |
| BRD-073 | Discard and sign out appears while durable or eligible server retention can still succeed. |
| BRD-074 | Discard lacks confirmation with the number of affected pages, or discards an IndexedDB-durable record. |
| BRD-075 | Canceling discard loses work, or confirming it discards more than the eligible memory-only records. |
| BRD-076 | A failed widget-root unmount offers Reload before persistence and retention settle, or Reload skips the requested sign-out. |
| BRD-077 | Storage, recovery, or socket work completes after discard or after replacement admission and mutates a later session. |
| BRD-078 | Repeated retirement, retry, or remount loses the recovery state, starts overlapping closes, or silently hangs. |
| BRD-079 | Two open views of a board discard, replace, or prematurely close each other's unconfirmed memory-only changes. |

Excluded: a cookie changes before the tab detects the identity change and an
old recovery write uses the replacement cookie. This needs a server
precondition, parked for the operator. Retiring server recovery remains
enabled. See [the separate offline ownership item](stage3-design.md#separate-item-pending-offline-work-across-accounts).

## Tools, selection, and editing

| ID | Failure to detect |
|---|---|
| BRD-080 | A current drawing tool cannot create, select, and edit its existing element type. |
| BRD-081 | Rectangle, diamond, ellipse, line, arrow, freehand, text, image, or frame creation produces invalid scene data. |
| BRD-082 | Switching tools leaves a previous gesture active or unexpectedly changes the selected elements. |
| BRD-083 | Hit testing selects an invisible, deleted, locked, clipped, or wrong overlapping element. |
| BRD-084 | Click, marquee, multi-select, group, and ungroup fail to select the intended elements in stacking order. |
| BRD-085 | Move, resize, rotate, flip, duplicate, or delete loses element properties or changes an unselected element. |
| BRD-086 | A transform separates bound text, arrows, grouped elements, images, or frame members from their owner. |
| BRD-344 | A resize or rotation handle acts on the wrong element or group, jumps when grabbed away from its center, loses image flips or bound labels, leaves connected arrows behind, or breaks frame membership. |
| BRD-345 | A canceled transform commits, a completed transform is lost during View or retirement, a stale transform overwrites a peer, or undo restores only part of the transformed scene. |
| BRD-087 | Style controls fail to apply current stroke, fill, color, opacity, line, font, or arrow properties. |
| BRD-088 | Changing a tool or style mutates existing elements without a user edit. |
| BRD-089 | A canceled or interrupted gesture commits a partial element, retains pointer capture, or prevents the next gesture. |
| BRD-090 | Copy, cut, paste, and duplicate reuse IDs or leave copied bindings pointing to the original elements. |
| BRD-318 | Duplicating a group, frame, bound label, arrow, or shared image leaves references to its source, loses an internal reference, or mutates the original scene. |
| BRD-319 | Duplicating an element inside an existing frame places the copy above the frame or unrelated later elements, or changes another element's stacking order. |
| BRD-091 | Clipboard denial or an unsupported payload silently destroys the current selection or scene. |
| BRD-092 | Links, locks, layering, alignment, or other current editor commands disappear or affect the wrong selection. |
| BRD-093 | The hand, eraser, laser, grid, or current zoom controls disappear or apply to the wrong board. |
| BRD-321 | Hand, Space-drag, or middle-button pan changes the scene, steals text or browser shortcuts, interrupts pen input, keeps capture after retirement, or applies to a later board. |
| BRD-322 | An eraser stroke skips elements between sampled points, mishandles Alt restoration, groups, frames, or bound labels, changes a locked element, or publishes an incomplete deletion across View or retirement. |
| BRD-094 | An existing element link cannot be opened, or an unsafe link executes as script in the app. |
| BRD-320 | An element link is missing in View mode, opens an unsafe URL, exposes an obsolete link after the element or session is withdrawn, or disagrees with SVG export. |
| BRD-325 | A same-origin element link opens another tab, bypasses root navigation and retirement, or navigates after its source board is withdrawn. |
| BRD-329 | A visible element's canvas link control is missing, targets a stale or unsafe link, remains active after retirement, or cannot be reached from the keyboard in View and Edit. |
| BRD-333 | A canvas link control is missing when its element is partly visible through viewport or frame clipping, or appears when its bounds miss the visible clip entirely. |
| BRD-330 | A same-board element or group link fails to focus its target on open or history navigation, focuses a stale target after retirement, or changes board data. |
| BRD-331 | A missing-target notice appears for an older board URL or remains after a valid element link is focused. |
| BRD-332 | A linked element loses focus when the canvas changes size before user camera input, including when the missing-target notice is cleared. |
| BRD-095 | Clipboard paste of supported scene elements, text, or images loses data or bypasses edit permissions. |
| BRD-096 | A scene interaction is allowed while the board is in View mode or the user has no write permission. |
| BRD-097 | Changing to View mode loses a pending edit or leaves page properties editable. |
| BRD-281 | A completed canvas gesture reaches the model after a later mode or retirement event and is lost, or changes a later session. |
| BRD-282 | A View or Edit request overtakes an earlier completed canvas gesture, accepts new gestures during preparation, or commits an unfinished gesture. |
| BRD-283 | Retirement fails to join an accepted board write to the old session's retention gate, loses the write, or admits another session before retention succeeds. |
| BRD-284 | After the client detects a principal change, a delayed old-principal board write reaches a later session or is sent with the replacement cookie. |
| BRD-285 | A canceled or unfinished gesture is retained as an accepted edit, or a failed accepted write has no safe recovery. |
| BRD-328 | A peer makes an accepted board action inapplicable before retirement, and Retry cannot finish or the action disappears without a conflict notice. |
| BRD-349 | An inapplicable retired action hides its conflict, exposes old-session content to a new identity, discards the old document, or treats a failed draft or persistence write as a conflict. |
| BRD-293 | A retry after a partially applied accepted board write duplicates an element, loses another part of the write, or changes a newer peer edit. |
| BRD-294 | A prepared image accepted before retirement is lost, while an image still being prepared is committed as if it were complete. |
| BRD-295 | A later tool change alters or loses a completed gesture whose input has not yet reached the model. |
| BRD-296 | A failed accepted board write leaves a memory-only document open and prevents the failed-retirement state from offering the confirmed discard action. |
| BRD-297 | Confirmed discard of a failed memory-only board write leaves its retained task or dirty record behind, or removes an IndexedDB-durable record. |
| BRD-298 | A failed accepted input that exists only in memory cannot be discarded after confirmation because the board also has an older IndexedDB copy, or its discard removes that durable copy. |
| BRD-098 | Desktop mode preference is not restored, or a phone opens in Edit mode because of the desktop preference. |
| BRD-099 | An unavailable or invalid stored mode crashes the board instead of using the current safe default. |
| BRD-315 | A restored Edit preference enables writes before permission is known, or a rejected or retired mode change overwrites the desktop preference. |
| BRD-100 | A hidden board toolbar, menu, or dialog remains keyboard-accessible or intercepts the canvas. |
| BRD-277 | Clicking a frame, grouped element, framed element, or bound arrow only to select it reports an unsupported move or changes the scene. |

## Text, composition, and headings

| ID | Failure to detect |
|---|---|
| BRD-101 | Creating or editing free text loses characters, line breaks, selection, or caret position. |
| BRD-102 | IME composition is committed twice, canceled early, or interpreted as a board shortcut. |
| BRD-103 | The text editor moves away from its element after pan, zoom, resize, rotation, scrolling, or an on-screen keyboard change. |
| BRD-104 | Text rewraps, changes font metrics, clips, or shifts after reload or SVG export without an edit. |
| BRD-105 | Editing a bound label disconnects it from its shape, changes its ID, or places it outside the container. |
| BRD-106 | Text selection, copy, paste, deletion, undo, or Escape acts on the canvas while the text editor owns focus. |
| BRD-107 | Finishing, canceling, or interrupting text editing loses the accepted text or leaves an invisible input focused. |
| BRD-108 | Making a heading loses the first line or remaining text, changes unrelated formatting, or places the new text incorrectly. |
| BRD-109 | Heading conversion is offered for an invalid selection or remains active in View mode. |
| BRD-326 | A native heading split changes the body ID or unrelated bindings, loses source text or style, overwrites a peer change, or loses an accepted split during View or retirement. |
| BRD-327 | A heading split changes unrelated stacking order or cannot preserve its position on a legacy scene without fractional indices. |
| BRD-110 | Unicode, emoji, right-to-left text, or multiline labels are corrupted in the scene, export, or collaboration. |
| BRD-111 | A remote update during active composition silently replaces text already accepted from the local input. |
| BRD-350 | A concurrent text edit loses the local draft or peer version, overwrites either without the user's choice, or exposes the old principal's draft to another identity. |
| BRD-305 | Accepted text input is lost or committed twice when blur, IME composition, mode preparation, font loading, and retirement overlap. |
| BRD-306 | A failed text font load, measurement, or write hides the retained draft, prevents retry, or admits a new session before the draft is retained or explicitly discarded. |

## Arrows, bindings, and frames

| ID | Failure to detect |
|---|---|
| BRD-112 | An arrow endpoint does not bind to an eligible shape, or its stored reference and the shape's bound-element list disagree. |
| BRD-113 | Moving, resizing, or rotating a bound shape leaves an arrow endpoint or label behind. |
| BRD-114 | Editing an arrow endpoint or deleting a bound shape leaves a dangling, incorrect, or resurrected binding. |
| BRD-262 | Rebinding an arrow endpoint leaves the previous target listing that arrow. |
| BRD-263 | Unbinding one endpoint removes the target back-reference while the other endpoint still binds it. |
| BRD-115 | An elbow arrow loses its right-angle routing, fixed point, direction, or arrowhead after a transform. |
| BRD-116 | Bound arrow and shape changes arrive as an inconsistent lasting scene on a peer or in a saved SVG. |
| BRD-117 | A bound text element or arrow label changes size or placement when its container is resized. |
| BRD-118 | Frame creation, naming, selection, or resizing breaks an existing frame's geometry. |
| BRD-119 | Moving a frame omits its members, moves unrelated elements, or changes member IDs. |
| BRD-120 | Adding, removing, duplicating, or deleting a frame leaves incorrect membership or clipping. |
| BRD-307 | Deleting an element loses its bound text or arrow links, removes a shared image file, deletes children with a frame, or publishes only part of the change. |
| BRD-308 | A new frame captures part of a group, separates bound text from its owner, reorders unrelated elements, or publishes membership without the frame. |
| BRD-309 | Moving a frame or group moves a member twice, leaves its label or attached arrow behind, or publishes a partial move that undo cannot restore. |
| BRD-311 | Moving an element inside, out of, or between frames loses its bound label, selects the wrong frame under the pointer, or changes unrelated stacking order. |
| BRD-121 | Imported or assistant-created frame members and connectors render differently or stop being editable. |
| BRD-334 | A stored frame with a nonzero angle makes the native canvas outline and clip disagree, or changes existing canvas or SVG output without a defined behavior for that angle. |
| BRD-352 | A rotated frame, its clip, title, members, hit tests, or exported image use different angles. |

## Images and libraries

| ID | Failure to detect |
|---|---|
| BRD-122 | Image insertion, paste, or drop loses the binary data, file ID, media type, or aspect ratio. |
| BRD-123 | An image changes after move, resize, flip, crop, reload, or export without a corresponding user edit. |
| BRD-124 | A pending, missing, corrupt, or unsupported image crashes the board or is silently saved as an empty image. |
| BRD-125 | Image decode completes after the page or identity changes and inserts the image into the replacement board. |
| BRD-126 | Two elements sharing an image file lose it when one element is deleted, or a later update overwrites immutable bytes. |
| BRD-127 | An imported SVG with an image loses the image during native save, server persistence, or re-export. |
| BRD-128 | A failed image import leaves a partially inserted element that is treated as a successfully saved image. |
| BRD-275 | A supported large image that the previous editor could resize is rejected solely because the original file exceeds 4 MiB. |
| BRD-276 | Pasting or dropping multiple images silently loses one, or fails without a clear explanation. |
| BRD-304 | A multi-image import commits only part of the batch, changes an existing file's bytes, duplicates a shared file, or loses the accepted batch during mode change or retirement. |
| BRD-129 | The bundled preset libraries or the user's saved library items disappear after the port. |
| BRD-130 | Reloading libraries duplicates preset IDs, changes their order, or loses user changes. |
| BRD-131 | A version 1 or version 2 `.excalidrawlib` import loses items, element properties, or valid item names. |
| BRD-132 | Importing, adding, removing, or inserting a library item corrupts another item or fails to persist a valid change. |
| BRD-133 | Inserting a library item reuses scene IDs or leaves its internal arrows, groups, frames, or text bound to the source item. |
| BRD-134 | A valid `#addLibrary=` return is ignored, applied twice, or applied to a board that has already closed. |
| BRD-135 | A bad library URL, invalid file, blocked storage, or quota failure breaks board editing. |
| BRD-136 | View-only use initializes editing actions or changes a saved library. |

## Sticky notes, reactions, and board controls

| ID | Failure to detect |
|---|---|
| BRD-137 | The existing sticky-note colors, placement at viewport center, or desktop drag-and-drop are lost. |
| BRD-323 | A native sticky-note insertion uses the wrong color or scene point, duplicates a drop, changes a read-only board, or loses an accepted note during View or retirement. |
| BRD-138 | A sticky note is inserted at the wrong scene point after pan, zoom, or page layout changes. |
| BRD-139 | Starting or reopening sticky-note text fails to bind it to the note or changes another selection. |
| BRD-140 | A reaction targets the wrong element, a deleted element, a connector, or a bound label instead of its container. |
| BRD-141 | Adding or removing one user's reaction removes another user's reaction or fails to sync to peers. |
| BRD-142 | Reaction chips lose counts, user names, stable ordering, or their correct position after zoom, rotation, and resize. |
| BRD-143 | A reaction picker remains open after its selection changes, Escape, route exit, or retirement. |
| BRD-144 | A viewer can mutate reactions, or existing reaction chips disappear in View mode. |
| BRD-312 | A reaction overtakes an accepted board edit, writes after session withdrawal, or disappears when its old document retires. |
| BRD-145 | The new-board hint, board menu, save status, fit control, export, or mode control is missing or overlaps another control. |
| BRD-343 | The new-board hint appears before the initial scene or permission is known, on a board with stored elements or tombstones, after the first local or remote scene edit, or for a viewer; reaction and presence changes dismiss it, or a stale session shows it. |
| BRD-146 | Save status claims Live or Saved when the room is offline or the corresponding operation failed. |
| BRD-313 | The native connection indicator misses its initial state, keeps Live after disconnection, or accepts a retired room's later status. |
| BRD-147 | Phone controls are unreachable, clipped, or hidden by the keyboard or editor chrome. |
| BRD-148 | Switching English, Ukrainian, light theme, or dark theme leaves controls unreadable or in the previous locale. |
| BRD-341 | An explicit or system theme change leaves the board canvas in the previous theme, alters raster image colors, changes the stored scene, leaks theme observers after retirement, or makes image exports dark. |
| BRD-149 | The board help action stops routing Sotai's issue report to Sotai. |
| BRD-348 | Native board help omits supported shortcuts or documentation, exposes an unavailable issue report, sends a report outside Sotai, traps focus, or stays actionable after the board attempt, route, or session retires. |
| BRD-150 | A sticky-note drag also triggers the swatch click and inserts a second note. |
| BRD-151 | A popup, toolbar, or save indicator stops repositioning when the available board area or surrounding controls change. |
| BRD-342 | A reaction button, chip, or picker is clipped or unreachable when its element is partly visible, a frame clips it, or the board is resized; a fully clipped element still offers a reaction. |

## Viewport and rendering

| ID | Failure to detect |
|---|---|
| BRD-152 | A saved per-browser viewport is applied to another page or shared with collaborators. |
| BRD-153 | An invalid stored viewport, an empty scene, or zero-size geometry causes an unusable zoom or a crash. |
| BRD-154 | A saved viewport that no longer shows content prevents the board from fitting to the visible area. |
| BRD-155 | Initial fit runs before the canvas has dimensions, or later layout settling overrides a user's pan or zoom. |
| BRD-280 | Before the user controls the camera, a canvas resize fails to refit the scene; after a pan or zoom, a resize changes the chosen camera. |
| BRD-156 | Fit to screen excludes real visible geometry, includes deleted elements, or fails on an empty scene. |
| BRD-157 | Pan, zoom, resize, browser zoom, or device pixel ratio change causes blurry drawing, wrong hit tests, or misplaced overlays. |
| BRD-158 | Elements render in the wrong order or with wrong clipping, fills, stroke patterns, or transparency. |
| BRD-159 | Rendering a frame, bound arrow, image, freehand stroke, or text differs from the chosen fidelity bar. |
| BRD-160 | Canvas resizing clears content without redrawing the current scene or loses the user's viewport. |
| BRD-161 | Navigation, resize, or retirement leaks animation frames, observers, event handlers, decoded assets, or canvas resources. |
| BRD-162 | Viewport persistence saves a transient pre-fit state, fails to flush the final pan or zoom, or exposes another board's view. |

## Undo and redo

| ID | Failure to detect |
|---|---|
| BRD-163 | A local create, move, resize, text edit, style change, delete, or insertion cannot be undone and redone. |
| BRD-164 | One gesture creates unrelated undo steps, or undo restores only part of a bound-arrow or frame change. |
| BRD-358 | Undo or redo skips a valid legacy element whose stored version is absent or null, or overwrites a later peer edit to that element. |
| BRD-165 | Undo of a local change to one element removes a peer's independent edit to another element. |
| BRD-166 | A remote update appears as a local undo step or is republished as a local operation. |
| BRD-167 | Undo or redo after concurrent edits to the same text, element, or bound arrow violates the operator-approved conflict policy. |
| BRD-168 | Undo resurrects a stale deletion, breaks version bookkeeping, or leaves bindings invalid across clients. |
| BRD-169 | A new edit after undo leaves an invalid redo path or applies history from another page or session. |
| BRD-170 | Undo in View mode, a text input, or an unrelated dialog changes the board unexpectedly. |
| BRD-232 | A peer changes any field after the local user moves the same element, and undo overwrites that element or fails to report the skip. |
| BRD-233 | Undo merges characters inside a text field, or overwrites an element changed later by another writer. |
| BRD-239 | Undo overwrites an element that another writer changed after the local change. |
| BRD-240 | A peer changes one element, and undo skips an unrelated unchanged element from the same local gesture. |
| BRD-241 | A gesture changes several elements, and undo fails to restore unrelated unchanged elements while preserving elements changed later by a peer. |
| BRD-242 | Redo overwrites an element that another writer changed after the undo. |
| BRD-243 | Local undo or redo includes a remote transaction, another board, or another session's history. |
| BRD-244 | Undo or redo merges characters within an element instead of restoring or skipping the whole element. |
| BRD-245 | Undo of a local creation hides the element after a peer has edited it, making the peer's edit inaccessible. |
| BRD-246 | Coalesced peer edits change an element and restore its prior values, and undo overwrites it or skips an unrelated element. |
| BRD-247 | A conflicting undo or redo skips an element without telling the user in the current language. |
| BRD-248 | A later peer write with the same final element values is mistaken for no intervening write. |
| BRD-249 | Undo or redo treats another user's edit to a different element as a conflict on the local element. |
| BRD-250 | A partial undo or redo damages a binding or frame relationship when one of its elements conflicts. |
| BRD-251 | A fully conflicted gesture also undoes or redoes an older gesture without a second user action. |
| BRD-252 | A peer edits an element during a local gesture, and undo restores a state from before the peer's change. |
| BRD-253 | Undoing one local gesture prevents undoing an earlier local gesture on the same unchanged element. |
| BRD-254 | A new local edit after undo leaves an obsolete redo path. |
| BRD-255 | A portable bound-arrow edit needs browser DOM instead of an explicit text-metrics provider. |
| BRD-256 | A text-metrics provider or glyph cache from one board survives retirement or affects another board. |
| BRD-257 | A text measurement failure partially commits a scene edit or damages an arrow binding. |
| BRD-264 | The native board fails to load because the pinned element and common packages initialize their circular imports in the wrong order. |

Undo and redo operate on whole elements. Restore a local user's previous
version only if no other writer changed that element after the local edit.
Otherwise skip the element, retain the other writer's version, and tell the
user. Keep the stored Excalidraw format.

## Export, download, and clipboard

| ID | Failure to detect |
|---|---|
| BRD-171 | SVG export omits editable scene data, binary files, bindings, frame membership, or element IDs. |
| BRD-172 | The exported SVG cannot be reopened in Sotai and the prior Excalidraw editor with its elements editable. |
| BRD-173 | PNG, SVG, or clipboard export omits visible elements, images, labels, frame clipping, or the requested background. |
| BRD-174 | Dark UI mode produces an unintended dark export; current export uses a white background and light rendering. |
| BRD-359 | An SVG export paints white but its editable scene payload loses the board's stored background color. |
| BRD-175 | PNG export loses the current 2x scale, crops content, or produces an unreadable image. |
| BRD-176 | A download has the wrong media type, extension, sanitized filename, or page title. |
| BRD-338 | An Excalidraw scene-file download changes the board background, elements, bindings, frame membership, images, or unknown fields; includes deleted elements or unrelated files; loads export fonts; or downloads after route or session retirement. |
| BRD-339 | A board export snapshots the scene before an accepted edit, image batch, or text draft settles, or starts during an active gesture or mode transition. |
| BRD-177 | Clipboard export fails without feedback or copies a different scene from the one displayed. |
| BRD-178 | Export failure, browser denial, or oversized output leaves controls pending forever or silently claims success. |
| BRD-179 | Exporting changes the live Y.Doc, local history, saved viewport, or current selection. |
| BRD-180 | A stale export downloads private content after route or session retirement, or starts a clipboard write after retirement. |
| BRD-351 | A clipboard write starts after retirement, or a write already issued is canceled instead of completing. |
| BRD-353 | A full-document link navigates before accepted work is saved, loses work on failure, or lacks Retry and Cancel. |
| BRD-181 | SVG or PNG appearance differs from the operator-approved fidelity bar on the agreed corpus. |
| BRD-182 | An SVG export includes cursors, selection handles, private controls, or content outside the intended scene. |
| BRD-271 | A required font subset is missing, fetched from another host, or replaced by a system font in the canvas or exported image. |
| BRD-272 | A font loads after scene measurement and leaves bound text or arrow geometry based on the wrong metrics. |
| BRD-278 | A generated frame or embed label, or legacy Helvetica text, depends on an unembedded system font in export, or font substitution changes the editable scene payload. |
| BRD-279 | An export embeds a declared font that lacks a drawn Unicode glyph, so the glyph depends on a system fallback or is missing. |
| BRD-273 | A stalled font chunk, asset read, or font decode retains a retired board or blocks its export after cancellation. |
| BRD-274 | Removing the Excalidraw React package leaves the native renderer’s state or configuration untyped because the element package declarations import types from the removed package. |
| BRD-286 | The type-only Excalidraw React package stopgap is removed before standalone renderer declarations are typed, or the native board runtime imports its React editor. |
| BRD-287 | The upstream renderer-type issue draft omits the reproducible missing declarations or proposes an unchecked alias as the fix. |
| BRD-288 | Opening or editing a board loads export-only Noto fonts, or export fetches those fonts from a third-party host. |
| BRD-289 | SVG or PNG export selects a Noto face without checking glyph coverage, uses a color emoji face, or embeds unrelated glyphs beyond the subset and shaping dependencies. |
| BRD-290 | Unicode text, including combining marks, right-to-left text, and emoji, is changed, omitted, or rendered with an unsupported fallback in export. |
| BRD-291 | An unsupported glyph stops export, is hidden without a notice naming the missing characters, or causes a stale notice after retirement. |
| BRD-292 | Export font packages are not vetted, OFL licensed, pinned to age-qualified releases, or installed through Socket Firewall. |

## Assistant and server interoperability

| ID | Failure to detect |
|---|---|
| BRD-183 | Assistant `sotai_create_board` or `sotai_update_board` produces a scene that the native board cannot render and edit. |
| BRD-184 | A board edited natively cannot be read and updated through the existing assistant scene interface. |
| BRD-185 | `sotai_board_ops` align, distribute, move, resize, snap, or auto-layout loses unrelated elements or changes their IDs. |
| BRD-186 | An assistant operation moves a shape without its bound label or fails to reroute its attached arrows. |
| BRD-187 | Assistant sketches lose node labels, frame membership, links, arrowheads, elbow routing, or background. |
| BRD-188 | An assistant edit to an open room fails to appear to clients or overwrites a concurrent browser edit under the existing room rules. |
| BRD-189 | An assistant edit to a closed room cannot be reopened, or its stored SVG no longer passes the server scene self-check. |
| BRD-190 | Invalid or unauthorized assistant operations mutate the board or return success. |
| BRD-191 | The browser scene and server writers disagree about IDs, tombstones, ordering, files, or the SVG payload format. |

## Mermaid diagrams on boards

| ID | Failure to detect |
|---|---|
| BRD-192 | The board's diagram action stops accepting the currently supported Mermaid syntax. |
| BRD-193 | Board diagram conversion uses the `mermaid` renderer instead of pele. |
| BRD-194 | A valid diagram inserts a static picture when the existing action would insert editable board elements and bindings. |
| BRD-195 | Diagram insertion loses node labels, edges, direction, styles, or layout under the chosen fidelity bar. |
| BRD-196 | Repeated insertion reuses IDs, changes an existing element, or binds an edge to a previous diagram. |
| BRD-197 | Inserting a diagram cannot be undone and redone as one user action. |
| BRD-198 | Invalid or unsupported syntax clears the board, silently inserts a partial diagram, or loses the user's source. |
| BRD-199 | A stale diagram render inserts into another board after the dialog, route, or session closes. |
| BRD-200 | Diagram source executes unsafe links, script, or external content in the board. |
| BRD-201 | The board requires a direct or transitive `mermaid` renderer after its pele conversion is installed. |
| BRD-202 | A pele font or diagram-type asset is missing when a warmed board is used offline. |

Editable pele diagram conversion is deferred to a later stage. The stage-end
route switch does not claim that BRD-194, BRD-195, BRD-196, or BRD-197 pass.

## Touch, pen, keyboard, and screen reader

| ID | Failure to detect |
|---|---|
| BRD-203 | Touch cannot select, draw, pan, or use a board control on an agreed target device. |
| BRD-204 | A pinch zoom or two-finger pan draws an accidental element or leaves the canvas in a stuck gesture. |
| BRD-205 | Pen strokes lose expected pressure samples or become disconnected after pointer capture, cancellation, or an edge crossing. |
| BRD-206 | A palm or another pointer interrupts an active pen stroke on an agreed target device. |
| BRD-207 | Switching among mouse, touch, and pen changes the wrong tool or duplicates a gesture. |
| BRD-208 | The on-screen keyboard covers the text editor or a required control and prevents editing. |
| BRD-209 | Keyboard users cannot reach, identify, activate, and leave every board control. |
| BRD-210 | Board shortcuts fire in text fields, dialogs, browser controls, or the surrounding app instead of their intended scope. |
| BRD-317 | A native board tool shortcut selects the wrong tool, changes a View-only board, or intercepts a text or browser shortcut. |
| BRD-324 | Pressing the hand or eraser shortcut again fails to restore the prior tool, retains a stale selection, or changes a read-only board. |
| BRD-211 | Escape fails to cancel the active interaction or restore focus to its originating control. |
| BRD-212 | Focus remains in a removed canvas editor, closed popup, or retired board. |
| BRD-213 | A screen reader cannot identify the board, controls, selected elements, or relevant edit state under the agreed accessibility bar. |
| BRD-214 | Accessible names, roles, states, and announcements fail to update after selection, editing, or permission changes. |
| BRD-215 | The keyboard, IME, focus, and screen-reader checks omit an operator-selected browser, device, or assistive technology. |
| BRD-216 | Keyboard navigation cannot distinguish the canvas, its selected elements, and the surrounding page. |
| BRD-299 | The accessible element list omits a current element or its text, includes a deleted element, or fails to identify and select the current element. |
| BRD-300 | A peer update or retired board leaves a stale element name or selection in the accessible list, or View mode changes the scene when a user selects a list item. |
| BRD-301 | A keyboard move changes a read-only board, intercepts a text or browser shortcut, loses a repeated move, or is lost when View or retirement follows it. |
| BRD-302 | Undo or redo overtakes or ignores an accepted canvas edit, or an earlier edit completion publishes stale undo and redo availability after the history action. |
| BRD-303 | A second touch leaves the first touch's drawing gesture active during a pinch, commits it on release, or cancels an active pen stroke. |
| BRD-310 | Keyboard creation bypasses permission, loses an accepted element during View or retirement, starts text without focus, or intercepts Enter in a text field. |
| BRD-316 | A keyboard-created connection binds the wrong endpoints, loses reciprocal references, omits its undo step, or crosses View or session retirement. |

## Performance and dependency boundary

| ID | Failure to detect |
|---|---|
| BRD-217 | A representative large existing board cannot open, pan, zoom, select, edit, synchronize, or export within the agreed device budget. |
| BRD-218 | Large scenes make pointer input, typing, or collaboration unresponsive because the whole scene is repeatedly rebuilt or transmitted. |
| BRD-219 | Image decode, cursor traffic, library loading, or repeated mount and unmount causes unbounded memory or work growth. |
| BRD-220 | Repeated rendering changes the scene, triggers an update loop, or sends writes for an unchanged board. |
| BRD-221 | The board's runtime graph includes React or ReactDOM through an Excalidraw helper. |
| BRD-346 | The production native-canvas chunk imports the app entry or another React or ReactDOM chunk through a shared session, palette, or shortcut module. |
| BRD-269 | The native board's offline sync engine imports React only to expose status hooks. |
| BRD-222 | Excalidraw helper packages or their required closure are unpinned, incompatible, or fail the release-age policy. |
| BRD-223 | A package helper changes geometry or SVG output without a round-trip and fidelity check. |
| BRD-224 | The large Excalidraw utilities entry is added without the export-fidelity decision and measured transfer budget. |
| BRD-225 | Board-only logic depends on Foldkit views or a React component when it can be a portable TypeScript or Effect module. |
| BRD-226 | A Foldkit update performs side effects, or an engine owns a second authoritative selection, tool, or undo model. |
| BRD-227 | A helper imports an unapproved browser font or external asset, or makes export depend on an unavailable network resource. |

## Legacy arrow binding and helper compatibility

The current server and Excalidraw 0.18 editor store a straight-arrow binding
with `elementId`, `focus`, and `gap`. The initially selected helper snapshot
`0.18.0-17d8904` expects `elementId`, `fixedPoint`, and `mode`. Its binding
helper defaults a missing fixed point near the center. The replacement
snapshot `0.18.0-7f66e1f` declares the legacy binding fields. That matching
declaration does not prove visual or editing parity. Elbow arrows can also
carry a fixed point in the older form.

| ID | Failure to detect |
|---|---|
| BRD-228 | Moving or resizing a target changes an existing straight-arrow endpoint because a legacy `focus` and `gap` binding is treated as a center fixed point. |
| BRD-229 | Reading an unchanged legacy arrow through the native helper changes its stored binding, element ID, version, arrowhead, or endpoint. |
| BRD-230 | Editing an old straight or elbow arrow writes a binding that the existing React editor or server board operations cannot interpret. |
| BRD-231 | Converting a legacy binding for drawing or editing loses its endpoint position, gap, direction, or relationship to the target across a save and reload. |

## Temporary native board route

| ID | Failure |
|---|---|
| BRD-234 | The temporary board route bypasses the private session gate or opens a page other than the requested board. |
| BRD-235 | The temporary route mounts the React page editor or opens a second board room for the same view. |
| BRD-236 | Route exit, logout, or identity change leaves canvas pixels visible or lets a room callback act after withdrawal. |
| BRD-237 | The temporary route or its stopgap label remains after the native board replaces the React board island. |
| BRD-238 | An incomplete native preview offers editing or saves scene changes before the editing rules exist. |

## Planned file inventory

This is an impact inventory, not a promise that every file must change. New
files are descriptions of responsibilities, not prescribed names. Remove the
board's React editor and its React-only tests when their replacements exist.
A separate author owns acceptance tests and any test retargeting.

| Current or proposed files | Responsibility in the port |
|---|---|
| `web/src/diagrams/BoardEditor.tsx`, `BoardCanvas.tsx` | Replace the React board host and Excalidraw component with a native board view and canvas Mount. Preserve loading, error, permission, metadata, and editing-state behavior. |
| Proposed board model, messages, update, commands, subscriptions, and Mount under `web/src/diagrams/` | Own Foldkit board state and lifecycle; keep scene decisions and engine adapters in portable modules. |
| `web/src/diagrams/index.tsx` | Update board entry points. `MermaidBlock` has other consumers and is not itself the board editor. |
| `web/src/diagrams/boardYdoc.ts`, `boardCollab.ts` | Preserve scene roots, reconciliation, awareness, room identity, offline attachment, and teardown; replace React hook ownership where needed. |
| `web/src/diagrams/boardMode.ts`, `boardFit.ts`, `boardViewport.ts`, `boardChromeLayout.ts`, `colorScheme.ts`, `langCode.ts` | Preserve mode, fit, viewport, layout, theme, and language behavior; adjust dependencies on the old editor. |
| `web/src/diagrams/boardStickyNotes.ts`, `boardStickyEdit.ts`, `boardHeading.ts`, `reactionsModel.ts` | Keep sticky-note, heading, and reaction rules portable and preserve existing scene references. |
| `web/src/diagrams/StickyNotePalette.tsx`, `BoardHeadingAction.tsx`, `BoardReactions.tsx`, `BoardModeToggle.tsx`, `BoardExportMenu.tsx`, `SaveStateChip.tsx` | Replace board-specific React controls with native controls while preserving behavior and translations. |
| `web/src/diagrams/download.ts`, `exportFilename.ts`, `boardEndpoints.ts`, `autosaveScheduler.ts`, `helpDialogLinks.ts` | Review export, filenames, link and recovery paths against the actual native flows; remove obsolete code only when no consumer needs it. |
| `web/src/diagrams/libraries/libraryPersistence.ts`, `presetLibraries.ts`, `*.excalidrawlib.json` | Preserve stored libraries, presets, imports, and insertion; adapt the React-specific library API. |
| `web/src/diagrams/i18n/register.ts`, `en.json`, `uk.json` | Keep names and failure messages available in both product languages. |
| `web/src/app/routes/PageContent.tsx`, `PageView.tsx`, `StaticBoardView.tsx`, `web/src/app/share/SharedPageView.tsx` | Integrate native board content for private and share routes while preserving static viewer and shared-child access rules. |
| `web/src/app/fk/root/islandRoute.tsx`, `view.tsx`, `bridge.ts`, `program.tsx`, `web/src/app/fk/shell/ReactIslands.tsx` | Review routing, native Mount ownership, withdrawal, and the remaining React islands. Do not create another application root or session owner. |
| `web/src/app/collabOffline.ts`, `web/src/app/offline/`, `web/src/app/fk/session/` | Retain offline readiness, dirty tracking, ID handoff, session retirement, and failed-retirement recovery. |
| `web/src/app/offline/warmUp.ts`, `OfflineRuntime.tsx`, `web/vite.config.ts` | Point warm-up and the build manifest at the native board's complete lazy asset graph. |
| `server/collab.ts`, `server/content/boardFile.ts`, `server/content/boardPersist.ts`, `server/confluenceWhiteboard.ts` | Compatibility boundaries for Yjs, stored scene, SVG, and Confluence import. Server rewrites are not implied by the native port. |
| `server/boardOps.ts`, `server/boardSketch.ts`, `server/mcp/boardScene.ts`, `server/mcp/boardWrites.ts` | Compatibility boundaries for assistant-created boards and operations, including labels and arrow geometry. |
| `web/src/diagrams/MermaidBlock.tsx`, `mermaidId.ts`, `web/src/editor/mermaid-visual.tsx`, `server/export/pele.ts` | Existing diagram consumers. `MermaidBlock` and server export already use pele; the separate visual editor still imports `mermaid`. |
| `package.json`, `package-lock.json` | Pin the React-free board helper closure and verify age, licence, and resolved runtime graph. Remove board reliance on `mermaid`. |
| Existing `web/src/diagrams/*.test.ts`, `*.test.tsx`, `libraries/*.test.ts`, `i18n/register.test.ts`, `server/boardOps.test.ts`, `server/boardSketch.test.ts`, `server/collabBoards.test.ts` | Independent author preserves useful behavior coverage and retargets or replaces tests tied to deleted React components. |
| Independent browser, device, concurrency, accessibility, and export acceptance artifacts | Exercise the actual native board and server using disposable data. Record commands and evidence separately from source review. |

ADR 0024 calls for removal of the `mermaid` dependency. The installed
Excalidraw diagram converter depends on `mermaid`, so retaining that converter
does not meet the board requirement. The existing visual editor also imports
`mermaid` directly. That editor is outside the board port and has its
own stage. The board must not depend on `mermaid`; removing the package from
Sotai's whole dependency graph also requires the visual editor's migration and
any remaining consumers to be resolved. Do not mark whole-package removal
complete while those consumers remain.

## Checkpoint measurement plan

Record the baseline before the port and the result after its green independent
gates. Report the exact commits, date, commands, tool versions, device,
browser, workload, and evidence paths. Use the same scene corpus and settings
for both measurements. Record missing historical baseline evidence as missing.
Do not infer browser or device behavior from a package-only bundle.

| Measure | Evidence and comparison |
|---|---|
| Defects | Count distinct product defects found by independent tests and gates per stage, and defects that reached the operator. Record severity, discovery source, fix commit, and duplicates. Compare stages 1 and 2 with the board port. Keep harness failures separate. |
| Agent time and commits | Record elapsed and active agent time and commits from stage start to green gates. Include independent test and repair work. Compare with stages 1 and 2 using the same definition; label unavailable time records. |
| Test cost | Record the exact Vitest import and run commands, exit codes, file and case counts, wall time, and timeout. Compare equivalent pre-port and post-port coverage; do not make a suite smaller to improve the number. |
| Bundle and transfer cost | Record production main chunk bytes before and after, then board-specific initial and lazy chunks, CSS, fonts, WASM, and other downloaded assets. Record uncompressed and compressed bytes and cold and warm board loads. Include all actual board dependencies, even when loaded later. Compare against the operator's transfer budget. |
| Portable logic | Inventory board domain modules, Foldkit views, canvas Mount and engine adapters. Count files and source lines by category, with generated code and tests shown separately. Report the numerator, denominator, and classification rule; inspect imports to verify that portable logic does not depend on Foldkit views or React. |
| Behavior and device cost | Record the corpus size, element and image counts, hardware, browser, network, and repetitions. Measure board open, input response, frame time, memory, collaboration, and export. Report distributions and failures against the chosen device and fidelity bars. |

The research found that one published Excalidraw utilities entry includes a
large font and WASM payload. Its package-only figure is not a Sotai build or a
transfer measurement. Measure the actual resolved build and the first board
export before choosing that entry.

## Open operator questions

1. What should local undo and redo do when another user concurrently edits
   the same text, moves the same element, or changes a bound arrow? Define the
   conflict policy and which remote changes must survive.
2. Which phone, tablet, pen, browser, and operating-system combinations are
   release targets? Which devices set the large-board performance budget?
3. What keyboard, IME, focus, and screen-reader behavior and accessibility
   standard are required, and which assistive technologies must be checked?
4. What SVG and PNG fidelity is acceptable for the agreed corpus, and what
   are the initial and eventual compressed transfer budgets for the board?
   Does the benefit of the large utilities entry justify its measured cost?
5. Is pele's actual licence acceptable for direct frontend distribution?
   Inspect its licence file and notices before making that dependency choice;
   registry metadata alone does not answer the question.

## Operator answers (2026-10-29)

1. Undo and redo policy: superseded by the 2026-10-30 answer below.
2. Release targets: Chrome, Safari and Firefox on macOS and Windows; iPad Safari with Apple Pencil and touch. Phones get viewing and light editing only. The large-board performance budget is set on a mid-range laptop.
3. Accessibility: WCAG 2.2 AA where it applies. Full keyboard use (create, select, move, connect), visible focus, IME text entry, and an element list for screen readers, checked with VoiceOver and NVDA. The canvas is described, not read pixel by pixel.
4. Export: the light export first (our renderer, Excalidraw fonts loaded on demand), with a first-load budget; the large utilities entry only if a corpus check shows real fidelity loss.
5. pele: the repository LICENSE file is MIT (Copyright 2026 kepano). Direct frontend use is acceptable.

Checkpoint clock (ADR 0023): the board stage starts at the commit after this one, on 2026-10-29.

## Operator answer on undo (2026-10-30), replaces answer 1

Boards keep the Excalidraw element format (ADR 0024). Because Yjs stores each element as one combined value, per-field history is not available. Undo therefore restores the local user's previous version of an element only when nobody changed that element after the local edit. If another writer changed it since, undo skips that element, keeps the other writer's version, and tells the user it was skipped. Redo follows the same rule.

## Operator answers (2026-10-30, board stage end)

1. A peer change that invalidates an accepted action during retirement shows a conflict notice and keeps the old document. Failed text drafts and persistence writes stay recoverable.
2. Concurrent text: keep both the local draft and the peer version; the user picks.
3. Clipboard: a copy already issued finishes; no new clipboard write starts after retirement.
4. Rotated frames rotate the same way in canvas and export.
5. A link that loads a full new document finishes saving first, with Retry or Cancel on failure.
6. Scene and library restore: a licensed (MIT) extraction of the restore functions from the pinned Excalidraw editor into a portable module, with attribution, reviewed and compared with the editor on real boards.
7. Offline fonts: cache the Latin, Cyrillic and Arabic subsets for offline use; other scripts and emoji load online and show the missing-glyph notice offline.
8. Stage end: finish import, transforms, styles, clipboard and the route switch, then run the ADR 0023 measurements. Editable pele diagrams move to a later stage (pele exposes no layout coordinates).
