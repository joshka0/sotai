# EF01: Collaborative acknowledgement and local-copy deletion

Status: acknowledgement fix implemented. A flush actor now owns the offline copy during a headless flush and when a collab session closes (`collabOffline.ts`), and an edit during the clear is stored again. The formal review of the first acknowledgement model passed; the actor model has no review yet. An independent author still has to write the actor tests from the actor failure list below.

## Failure contract

- A probe reply clears a pure deletion dropped by a viewer connection.
- BroadcastChannel evidence confirms changes the server has not received.
- BroadcastChannel updates merge into the document without becoming pending.
- An unsolicited server step 1 consumes another request and confirms too early.
- Reconnect accepts an old socket acknowledgement.
- A mixed insertion and deletion confirms its insertion clocks while losing tombstones.
- IndexedDB clear fails but the dirty record disappears.
- A new local edit arrives after acknowledgement and before clear, or while the clear runs.
- A writable control never becomes clean after the server has every change.

## State owner

- Acknowledgement decisions: `web/src/app/collabAck.pure.ts`. It tracks pending insert clocks and deletion intervals, and confirms deletions from server deletion coverage, never from step-1 order.
- Offline copy decisions: `web/src/app/offline/flushActor.pure.ts`, `stepFlush(state, message) -> [state, effects]`. It calls `transitionAck`.
- Session close: `web/src/app/collabOffline.ts` decides whether the copy may go (`dispose`). When it may, `closeCopyThroughActor` hands the copy to `startClosingCopy` (`web/src/app/offline/closingCopy.ts`), which starts the actor in `closingFlushState` and turns each local update of the document into a `local` message until the actor is done (`isClosingDone`). The initial state, `closingFlushState`, and `isClosingDone` are in `flushActor.pure.ts`.
- Shell: `web/src/app/offline/flushActor.ts`. One Effect fiber takes a message from a bounded `Queue`, calls `stepFlush`, runs the storage effects it names, and steps each result before it takes the next message.
- Event readers: `watchServerEvidence` in `web/src/app/collabAck.ts` reads the document and the provider and only reports. `flushDirtyDoc` in `web/src/app/offline/flushDirtyDoc.ts` wires them to the actor; `syncEngine.ts` calls it.
- `trackServerAck` (editor and `collabOffline.ts` sessions) keeps its own synchronous state. It never clears a copy through the flush path.

## Why the edit during clear cannot be lost

- A local edit is a message. While a storage effect runs, the fiber takes no message, so the edit waits in the mailbox.
- When the fiber applies the edit, `owed` is set. `schedule` starts the copy write before any other effect, so the copy is rewritten and the page is listed as unsynced again.
- The record leaves the unsynced list only on the `idle` message. The fiber sends `idle` to the step when the mailbox is empty and no effect runs. A queued edit is therefore applied, and its write finishes, before `mark-clean` can start. The disk order is clear, write, then clean (when nothing else arrives).
- A storage effect and the step of its result are one uninterruptible unit. `stop` during a clear lets the clear end, steps `clear-done` (copy absent, record kept), and ends the fiber before `idle`, so no `mark-clean` runs. Effects that this step asks for may be dropped by the stop; `state()` can then name an effect that never ran.
- `flushDirtyDoc` ends its round when a copy that a clear removed is written again. The page stays listed, and the next run confirms it with the server. The actor itself would clear again after a new confirmation.
- After a storage failure nothing more is written. `close` finishes the actor even when an edit arrived later and is still owed; `finished` rejects with the first error.
- No conditional clear exists. The clear always runs to its end; the owed write repairs the copy afterwards.
- Residual: between the end of the clear and the end of the rewrite, the edit lives only in memory. A process crash in that window loses it, as it loses any unflushed write. The model resets the document to the disk copy on a crash and states this in `editKept`.

## States

- `ack`: pending or confirmed (pure `AckState`).
- Socket: `connected`, `generation`, `settled`.
- Copy: `copy` present or absent, `dirty`, `owed`.
- Running storage effect: `busy` none, clear, write, clean.
- Ending: `aborted`, `gaveUp`, `failed`, `closed`.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/collab.ts`.
- `server/content/collabFrames.ts`.
- `web/src/app/collabAck.test.ts`.
- `web/src/app/collabAck.ts`.
- `web/src/app/offline/syncEngine.ts`.
- `web/src/app/offline/flushDirtyDoc.ts`.

## Model limits

- `quint/state-machines/EF01.qnt` (instances in `EF01_instances.qnt`) is an unreviewed finite model. Its actions are mailbox deliveries and storage results for one actor.
- Safety invariants: `ackSound`, `copySafe`, `editKept`. Two instances split the faults: `EF01_safe` covers socket faults, `EF01_storage` covers crash, failure, abort and timeout.
- Generated traces replay through the production pure step and the production actor shell. Each planted bug must fail state comparison.
- The replay offers one staged message at a time to the real queue. It does not exercise the queue with several waiting messages.
- The model abstracts data and time. `EF01_overflow` models mailbox overflow and `close` (mailbox of two; the replay gives the real actor the same size). A full mailbox records a drop; the fiber applies the `overflow` step after the message it took and a dropped `close` only when the mailbox is empty. `close` comes once from the environment, and nothing else is delivered after it (`flushDirtyDoc` stops its listeners first). It does not model a defect in `onState` or `probe`, a stopped fiber (`stop`), or a message sent after the fiber ended beyond ignoring it.
- `EF01_close` (and its plants and `EF01_witness_close`) model the closing session: the actor starts after the `settled` step, the provider is gone, so no frame is sent, and `LocalMixed` is excluded once `closingDone` holds (it mirrors `isClosingDone`; the shell sends `close` there). The closing replay runs `startClosingCopy` with a real `Y.Doc`; storage is simulated. `collabOffline.ts` itself (which branch of `dispose` runs, the `clearing` map, the storage functions) is outside the model and the replay: the repro test and the failure list above cover it.

## Actor failure list

An independent author turns this list into tests. Each item states what must hold.

Ordering
- Frames, status changes and local edits apply in send order. A frame sent before a status change applies before it.
- A frame whose generation differs from the current one never counts as evidence. A frame read while `connected` is false never counts.
- A storage result applies before the next mailbox message. Two storage effects never run at once.
- A local edit that arrives while `clear-copy` runs leads to one `write-copy` after the clear and before `mark-clean`. The copy and the unsynced record exist afterwards.
- A local edit that arrives while `mark-clean` runs leads to `write-copy` after the clean. The page is listed as unsynced again and a later confirmation clears it again.
- An edit that arrives after `settled` and before confirmation delays the clear until the server covers it.
- `abort` before the clear starts means no clear. `abort` while the clear runs lets the clear end and never starts a second one.
- `give-up` (timeout) while confirmation is missing means no clear. `give-up` while the clear runs changes nothing already done.
- `settled` never clears when the connection is down at that moment. A later status message with `connected` true and a covering frame clears.

Mailbox overflow
- The mailbox holds 256 messages. A full mailbox makes `send` return without throwing and records a drop.
- A dropped message other than `close` leads to the `overflow` step after the next message: no further clear starts, and one `write-copy` stores the document.
- A dropped `close` is applied only when the mailbox is empty. It never overtakes a queued edit: with a full mailbox that holds an edit and a dropped `close`, the edit is applied and written before the fiber ends. (Main applied it after the next message and lost the edit: the fiber ended with the mailbox still full.) The actor still ends once the mailbox is empty.
- A `close` that is dropped while the overflow step runs changes nothing already done.
- After the fiber ends, `send` does not throw and nothing runs.
- Edits sent while a long storage effect runs queue up to the limit and are all applied in order afterwards.

Fiber death
- `stop` while the fiber waits for a message ends the fiber. `finished` rejects with the interrupt. No storage effect starts afterwards.
- A defect thrown by `onState` or `probe` ends the fiber. (A storage function that throws is mapped to a failure message, not a defect.) `finished` rejects. The copy stays as it was. The caller's `finally` still destroys the provider, the persistence handle and the document.
- Messages left in the mailbox when the fiber dies are lost. An edit among them is not stored. A test must show that `flushDirtyDoc` leaves the on-disk copy in place in that case.
- The process dies during the clear: the model resets the document to the disk copy and the next flush starts from a copy that exists. A test must show that a copy deleted by the interrupted clear comes back empty and the page still counts as unsynced.

Interruption during clear
- `stop` or `abort` while `clear-copy` runs: the clear completes (it is uninterruptible), the result is stepped, and then the fiber ends. The copy is absent or present, never half deleted.
- After such a stop, the unsynced record still exists unless `mark-clean` ran. The next flush finds an empty copy and cleans the record.
- An abort signal that is already set before the actor starts sends `abort` first, so no clear starts.

Effect failure
- `clear-copy` rejects: `gaveUp` and `failed` are set, the copy is not marked clean, `finished` rejects with the first error, and no later clear or clean starts.
- `write-copy` rejects: the same, and an edit that arrives afterwards is not stored (the actor makes no second attempt). The caller sees the rejection.
- `mark-clean` rejects: the copy is absent and the record remains. The caller sees the rejection. The next flush cleans the record.
- Two effects fail: `finished` rejects with the first error only.
- `probe` has no result.
- A storage result that does not match `busy` is ignored by the pure step. A test must show that this cannot happen through the shell.
- After a clear failure, the persistence handle is closed. A test must show what `writeCopy` does in that state, and `flushDirtyDoc` must not report success.

Other
- Two `close` messages: the second changes nothing.
- A message after `close` is not applied once the fiber has ended.
- `status` with `connected` false resets acknowledgement to the document snapshot it carries. Evidence collected earlier does not survive it.


## Session close

### Reachability on main

The race is reachable. Before the fix, `dispose` in `collabOffline.ts` called `persistence.clear()` when the server had confirmed everything (or the session changed nothing). `clear()` stops the copy's write listener at once. The document stays alive until every close task ended, and nothing watched it after `dispose`.

A local update reaches that document while the clear runs through this order in `BoardCanvas.tsx`:

1. `useBoardCollabSession` (line 431) owns the room. Its effect cleanup runs `openBoardRoom`'s close, which calls `dispose`. The clear starts.
2. The effect at line 896 creates `createThrottledElementsWriter` for the session. Its cleanup runs `writer.flush()` next. The writer coalesces writes for 250 ms; a write still pending is committed to the document at that moment (origin `BOARD_LOCAL_ORIGIN`).
3. Cleanups of one component run in declaration order, so step 2 follows step 1 in the same task. The flushed edit lands after `stopWrites()` and after `onUpdate` was removed. The server never sees it (the provider is destroyed next), and it is neither on disk nor listed as unsynced.

A user reaches this by drawing and leaving the board within 250 ms, with the previous edits confirmed. The repro is `web/src/app/collabOffline.clearRace.test.ts`: it failed on main (`expected undefined to be 2`) and passes with the actor.

Other writers that can reach the document after `dispose` and stay inside the same window (not reproduced): the editor's last repair on view teardown (`SotaiSyncPluginValue.destroy` in `editor/collab-sync.ts`, only when the editor and the Y.Text differ), and the title repair effect in `CodeMirrorHost.tsx` when it runs in the commit that closes the session. BroadcastChannel is not a source: ADR 0021 sets `disableBc` on every principal-bound provider.

The branch that keeps the copy (`destroy`) has no hole of this kind. It is reached only when the session edited (`edited` lists the page) or the page was already listed, and `destroy` takes its snapshot after the document is settled.

### Why the edit cannot be lost now

- `dispose` hands the copy to the actor. The document's update listener sends every local update as a message from that moment on. The actor clears, then applies the edit (`owed`), then writes the copy again and lists the page, then (only when nothing is owed) removes the name.
- The unsynced name leaves the list only after the clear, and only on `idle`. The order on disk is clear, write, clean.
- After an edit, the acknowledgement is pending for good: the provider is gone. The actor does not clear again. The copy and the unsynced record stay for the sync engine.
- `clearing` holds the whole closure. A session for the same page opens its database after the rewrite, not between the clear and the rewrite.
- A failed rewrite is not retried: a retry would clean the page without the edit. `closeCopyThroughActor` rejects again with the first error.
- Residual: an edit that arrives after the actor is done (copy cleaned, or the acknowledgement already pending and nothing owed) reaches a document that `doc.destroy()` ends right after. The model excludes it (`closingDone`).

### Failure list for the closing session

An independent author turns this list into tests. Each item states what must hold.

- Confirmed session, edit lands while `clear` runs: one `write` follows the clear, then no `clean` starts before the write ends. The copy holds the edit and the page is listed.
- Same, and the edit is a board write flushed by `createThrottledElementsWriter` after `dispose` (the repro).
- Same with an edit typed through the editor binding (`origin` is the binding's config, not the provider): it is a local edit.
- An update with the provider, the memory persistence or an `IndexeddbPersistence` instance as origin is not a local edit and starts no write.
- Confirmed session, no edit: the copy is cleared, then the name is removed. The name is removed only after `dirtyDocsReady`.
- A page that was only looked at (`nothingToLose`): the copy is cleared, `markClean` never runs (the page was not listed).
- Edit lands after the clear ended and the name was removed but before the actor is done: the copy is written again and the page is listed.
- Edit lands while `markClean` runs: `write` follows, the page is listed again.
- Two edits during one clear: one write, both are in the copy.
- `clear` rejects: `finished` rejects, `markClean` does not run, the listener is removed, the storage is released, and `doc.destroy()` does not run. The next attempt starts a new actor and clears again.
- `write` rejects: the closure rejects, and every later attempt rejects with the same error without a clear or a clean.
- `markClean` rejects: the copy is absent and the page stays listed. The next attempt cleans.
- A reopened copy (after a write) is closed by `release`, also after a failure, and stays on disk.
- A session for the same page that opens while the closure runs waits until the closure ended, including the rewrite, and loads the edit.
- A second `dispose` changes nothing.
- No other path in `collabOffline.ts` deletes the copy: `persistence.clear()` has one caller, `closeCopyThroughActor`.
- Without IndexedDB (in-memory persistence), the same sequences hold: the rewrite stores the document in memory and `volatileDocumentSnapshots` returns it.

## Reproductions and limits

- Dropped close overtakes a queued edit (found by the overflow model, fixed in `flushActor.ts` `loop`). Main: a held clear, one edit and 255 frames (mailbox of 256), then `close`. After the clear the fiber applies `close` first and ends. Result on main: `writes: 0`, copy absent, edit lost. With the fix: `writes: 1`, copy present. The model counterexample is `EF01_overflow` with the old rule.

- `e2e/state-machines/ef01.mjs` uses Chromium, IndexedDB, the production sync engine, and real WebSocket frames.
- Its socket fixture uses the production read-only frame predicate. It does not exercise authenticated role changes.
- The initial read-only run clears the local deletion while the server keeps the text. The writable control passes.
- The fixed run retains the local deletion. Unit regressions also reject peer frames and stale deferred callbacks.
- The existing pending-age test catches a suffix-update clock bug during the refactor. The fixed shell reads update struct clocks.
- The model checks acknowledgement separately from conditional deletion of IndexedDB data.
- The edit during clear race is closed in `flushDirtyDoc` by the actor. No browser reproduction of the race exists. The model and the replay cover it.
- Do not infer durable PostgreSQL COMMIT from an in-memory server Yjs acknowledgement.

## Retired browser scenarios

The operator retired the three browser scenarios of `e2e/state-machines/ef01-actor.mjs` on 2026-11-09
(ordering during the clear, mailbox overflow, BroadcastChannel evidence). Each injected a peer tab's edit
through BroadcastChannel. ADR 0021 makes every principal-bound provider set `disableBc`
(`web/src/app/PrincipalWebsocketProvider.ts`), so that path no longer reaches the flush doc. On main no
other source writes to the flush doc during a flush: `watchServerEvidence` reports a local edit only for an
update whose origin is not the provider. The actor keeps its local-edit handling for any future source.
The order, overflow and evidence rules stay covered by `web/src/app/offline/flushActor.test.ts`, the Quint
model and the replay.
