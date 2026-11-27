------------------------------ MODULE PageRoom ------------------------------
(* The collab room (createDebouncedWriter and persistDoc in server/collab.ts) *)
(* and the 90 s version timer that its commits start.                       *)
EXTENDS PageState

RoomEdit(e) ==
    /\ roomOpen
    /\ <<e, Gen.room>> \notin roomDoc.ins
    /\ roomDoc' = [roomDoc EXCEPT !.ins = @ \cup {<<e, Gen.room>>}]
    /\ dirty' = TRUE
    \* Rule 7 mutant only: a keystroke starts the timer.
    /\ IF TimerArmsOnCommit
       THEN UNCHANGED <<vt, vtLeft>>
       ELSE vt' = "armed" /\ vtLeft' = QuietTicks
    /\ UNCHANGED <<dbVars, rowLock, authz, roomOpen, roomCycles, roomPend, fpc, fRead, fNew, fails,
                   quietFor, firedEarly, reqVars>>

\* The 800 ms debounce fires (also the flush when the room closes), or the
\* retry timer fires while the room is open.
FlushStart ==
    /\ \/ fpc = "idle" /\ dirty
       \/ fpc = "retry" /\ roomOpen
    /\ dirty' = FALSE
    /\ fpc' = "lock"
    /\ fRead' = IF ReadUnderLock THEN fRead ELSE pgDoc
    /\ UNCHANGED <<dbVars, rowLock, authz, roomOpen, roomCycles, roomPend, roomDoc, fNew, fails,
                   timeVars, reqVars>>

\* A retry of a room that closed after a delete is dropped (isOpenRoom).
RetryDropped ==
    /\ fpc = "retry" /\ ~roomOpen
    /\ fpc' = "idle"
    /\ fails' = 0
    /\ UNCHANGED <<dbVars, rowLock, authz, roomOpen, roomCycles, roomPend, roomDoc, dirty, fRead, fNew,
                   timeVars, reqVars>>

FlushLock ==
    /\ fpc = "lock" /\ rowLock = "none"
    /\ rowLock' = "room"
    /\ fpc' = "commit"
    /\ fRead' = IF ReadUnderLock THEN pgDoc ELSE fRead
    /\ UNCHANGED <<dbVars, authz, roomOpen, roomCycles, roomPend, roomDoc, dirty, fNew, fails,
                   timeVars, reqVars>>

\* Rule 7: each flush commit starts the timer again (TimerRestarts), or,
\* in the mutant, starts it only when it is off.
TimerAfterCommit ==
    /\ quietFor' = 0
    /\ IF TimerArmsOnCommit /\ (TimerRestarts \/ vt = "off")
       THEN vt' = "armed" /\ vtLeft' = QuietTicks
       ELSE UNCHANGED <<vt, vtLeft>>
    /\ UNCHANGED firedEarly

FlushCommit ==
    /\ fpc = "commit" /\ rowLock = "room"
    /\ rowLock' = "none"
    /\ fails' = 0
    /\ fRead' = Doc0
    /\ IF RefusedDeleted
       THEN /\ fpc' = "idle"
            /\ UNCHANGED <<dbVars, roomDoc, fNew, timeVars>>
       ELSE LET new == IF MergeUnderLock THEN Merge(fRead, roomDoc) ELSE roomDoc
                obs == roomDoc.ins \cup (IF MergeUnderLock THEN Alive(fRead) ELSE {})
            IN /\ Commit("room", new, IF SnapshotInSameTx THEN new ELSE pgDoc,
                         pgLoc, pgDel, obs, FALSE, FALSE, SnapshotInSameTx)
               \* After the commit the room applies the merged state.
               /\ roomDoc' = new
               /\ TimerAfterCommit
               /\ IF SnapshotInSameTx
                  THEN fpc' = "idle" /\ UNCHANGED fNew
                  ELSE fpc' = "snap" /\ fNew' = new
    /\ UNCHANGED <<authz, roomOpen, roomCycles, roomPend, dirty, reqVars>>

\* Rule 3 mutant only: the snapshot is stored after the body, by itself.
FlushSnap ==
    /\ fpc = "snap" /\ rowLock = "none"
    /\ pgDoc' = fNew
    /\ fNew' = Doc0
    /\ fpc' = "idle"
    /\ UNCHANGED <<pgBody, bodyDoc, pgRev, pgLoc, pgDel, versions, verJobs,
                   authzEvents, authzLate, hist, everAlive, replaced, explicitRevs, ahead,
                   aheadWrites, rowLock, authz, roomOpen, roomCycles, roomPend, roomDoc, dirty,
                   fRead, fails, timeVars, reqVars>>

\* The flush transaction fails and rolls back. Rule 14: the room retries
\* with capped backoff until a commit succeeds and stays loaded until then.
\* The mutant keeps today's limit: after one retry the room gives up.
FlushFail ==
    /\ fpc = "commit" /\ rowLock = "room"
    /\ rowLock' = "none"
    /\ IF RetryUntilCommit \/ fails < 1
       THEN fpc' = "retry" /\ fails' = IF RetryUntilCommit THEN 0 ELSE fails + 1
       ELSE fpc' = "idle" /\ fails' = 0
    /\ fRead' = Doc0
    /\ UNCHANGED <<dbVars, authz, roomOpen, roomCycles, roomPend, roomDoc, dirty, fNew, timeVars,
                   reqVars>>

\* The last tab leaves an idle room: the room closes (writeState).
RoomIdleClose ==
    /\ roomOpen /\ ~pgDel /\ ~dirty /\ fpc = "idle" /\ roomPend = EmptyDoc
    /\ roomCycles < RoomReopens
    /\ roomOpen' = FALSE
    /\ UNCHANGED <<dbVars, rowLock, authz, roomDoc, roomCycles, roomPend, dirty,
                   fpc, fRead, fNew, fails, timeVars, reqVars>>

\* A tab opens the page again: a new room loads the committed ydoc_state,
\* tombstones included (rule 17). The mutant seeds it from committed body
\* text as a new Yjs document, losing item identities and tombstones.
\* Rule 3a: a row flagged ydoc_ahead makes the new room unsaved, so its
\* save commits the stored edits (collab.ts:bindState).
RoomOpenLoad ==
    /\ ~roomOpen /\ ~pgDel /\ fpc = "idle" /\ roomPend = EmptyDoc
    /\ roomCycles < RoomReopens
    /\ roomOpen' = TRUE
    /\ roomCycles' = roomCycles + 1
    /\ roomDoc' = IF RoomLoadsSnapshot THEN pgDoc ELSE Fresh(pgBody, Gen.seed)
    /\ dirty' = (FlaggedOpenDirty /\ ahead)
    /\ UNCHANGED <<dbVars, rowLock, authz, roomPend, fpc, fRead, fNew, fails,
                   timeVars, reqVars>>

\* Rule 3a: the room's state stored as the snapshot alone, under the row
\* lock (roomSnapshot.ts:storeUnsavedRoom). The body and rev do not change;
\* the flag marks the snapshot as ahead of the body.
AheadStore ==
    /\ pgDoc' = Merge(pgDoc, roomDoc)
    /\ ahead' = (SnapshotOnlySetsFlag \/ ahead)
    /\ aheadWrites' = aheadWrites + 1
    /\ UNCHANGED <<pgBody, bodyDoc, pgRev, pgLoc, pgDel, versions, verJobs, authzEvents,
                   authzLate, hist, everAlive, replaced, explicitRevs>>

\* persistDoc cannot look its page up (collab.ts): it stores the room's state
\* as the snapshot and fails the save; the room retries (rule 14).
LookupFail ==
    /\ aheadWrites < AheadWrites
    /\ fpc = "lock" /\ rowLock = "none" /\ roomOpen /\ ~pgDel
    /\ AheadStore
    /\ fpc' = "retry" /\ fRead' = Doc0
    /\ UNCHANGED <<rowLock, authz, roomOpen, roomCycles, roomPend, roomDoc, dirty, fNew, fails,
                   timeVars, reqVars>>

\* Shutdown's budget runs out while the room's save has not committed
\* (shutdown.ts step 3): the closing room stores its state as the snapshot,
\* rooms save nothing more and the process ends. A later open of the page is
\* RoomOpenLoad. The version timer is kept: the model does not prove
\* process-crash recovery of in-memory version jobs.
ShutdownStore ==
    /\ aheadWrites < AheadWrites
    /\ roomOpen /\ ~pgDel /\ rowLock = "none"
    /\ fpc \in {"idle", "lock", "retry"} /\ (dirty \/ fpc # "idle")
    /\ AheadStore
    /\ roomOpen' = FALSE /\ dirty' = FALSE /\ fpc' = "idle" /\ fRead' = Doc0 /\ fails' = 0
    /\ roomPend' = EmptyDoc
    /\ UNCHANGED <<rowLock, authz, roomCycles, roomDoc, fNew, timeVars, reqVars>>

\* afterCommit of a REST PUT, MCP update or restore: the live room applies
\* the committed document (rule 13). A room closed by a delete drops it.
RoomApply ==
    /\ roomPend # EmptyDoc
    /\ roomPend' = EmptyDoc
    /\ roomDoc' = IF roomOpen THEN Merge(roomDoc, roomPend) ELSE roomDoc
    /\ UNCHANGED <<dbVars, rowLock, authz, roomOpen, roomCycles, dirty, fpc, fRead, fNew, fails,
                   timeVars, reqVars>>

----------------------------------------------------------------------------
(* The 90 s version timer                                                  *)
----------------------------------------------------------------------------

\* Time passes. A debounced flush and its transaction take far less than
\* 90 s, so time passes only while no flush is pending or running, or while
\* a failed flush waits for its retry (up to 242 s for 8 attempts).
Tick ==
    /\ \/ fpc = "idle" /\ ~dirty
       \/ fpc = "retry"
    /\ \/ vt = "armed" /\ vtLeft > 0
       \/ quietFor < QuietTicks
    /\ vtLeft' = IF vt = "armed" /\ vtLeft > 0 THEN vtLeft - 1 ELSE vtLeft
    /\ quietFor' = IF quietFor < QuietTicks THEN quietFor + 1 ELSE quietFor
    /\ UNCHANGED <<dbVars, rowLock, authz, roomVars, vt, firedEarly, reqVars>>

\* TimerFires is the successful locked insert in versions.writeTimerVersion.
\* A failed transaction retries and stutters here. The job identity and rev
\* checks discard a callback superseded by TimerAfterCommit; that also stutters.
\* Weak fairness assumes eventual database recovery, as the retry loop does.
TimerFires ==
    /\ rowLock = "none"
    /\ vt = "armed" /\ vtLeft = 0
    /\ vt' = "off"
    /\ firedEarly' = (firedEarly \/ quietFor < QuietTicks)
    /\ IF ~pgDel /\ ~(\E v \in versions : v.rev = pgRev)
       THEN versions' = versions \cup {[rev |-> pgRev, body |-> pgBody]}
       ELSE UNCHANGED versions
    /\ UNCHANGED <<pgDoc, pgBody, bodyDoc, pgRev, pgLoc, pgDel, verJobs, authzEvents, authzLate,
                   hist, everAlive, replaced, explicitRevs, ahead, aheadWrites, rowLock, authz,
                   roomVars, vtLeft, quietFor, reqVars>>
=============================================================================
