------------------------- MODULE RetirementProgress -------------------------
EXTENDS RetirementNativeActions

\* One old generation, its successor, one editor or headless document,
\* and one arbitrary offline UI operation. Retry cycles are not bounded away.
Init ==
    \E bs \in SUBSET BoardPages :
    \E ss \in SUBSET StoredPages :
    /\ r \in [owner : {"editor", "headless"}, phase : {"active"},
        ready : {"pending"}, store : {"open"}, close : {"idle"},
        doc : {"live"}, snapshot : {FALSE}, retained : {FALSE},
        parent : {"mounted"}, widget : {"mounted"}, workers : {Workers},
        work : {"idle"}, workKind : {"none"}, inFlight : {0},
        release : {"idle"}, observing : {FALSE}, recovery : {"none"},
        everFailed : {FALSE}, retried : {FALSE},
        generation : {1}, boardInitial : {bs}, boardPending : {bs}, boardMemory : {bs},
        boardRegistry : {{}}, boardWritten : {{}}, boardDiscarded : {{}},
        boardConflicted : {{}}, boardConflictReported : {{}},
        boardRoomClosed : {{}}, boardUnregistered : {{}},
        boardState : {[p \in BoardPages |-> IF p \in bs THEN "unregistered" ELSE "absent"]},
        discardPhase : {"idle"}, discardAttempts : {0}, discardOwner : {0}, selected : {{}},
        selectedHistory : {{}}, discardJoins : {{}}, discardedMetadata : {{}},
        recoveryRetrySent : {FALSE}, badRecoveryEffect : {FALSE}, badRecoveryRetry : {FALSE},
        importPhase : {"idle"}, importOwner : {0}, importVisible : {0},
        lateImportSend : {FALSE}, lateImportBody : {FALSE}, droppedOldImport : {FALSE},
        droppedOldRecovery : {FALSE}, uncertain : {FALSE},
        storedPending : {ss}, boardSnapshotAcknowledged : {{}}, recoveryKind : {"none"},
        nativeStage : {IF NativeEnabled THEN "initial" ELSE "legacy"},
        nativeRetain : {"idle"}, syncPreviousUncertain : {FALSE},
        storageResult : {"unseen"}, persistenceResult : {"unseen"}, releaseError : {"none"},
        internalBoardRetried : {FALSE},
        dirty : {IF NativeEnabled THEN "pending" ELSE "done"},
        discardNeedsJoin : {FALSE}, offlineAtJoin : {{}},
        dirtyAtJoin : {"unseen"}, persistenceAtJoin : {"unseen"},
        docAtJoin : {FALSE}, persistenceRetryStarted : {FALSE},
        badPersistenceOrder : {FALSE}, droppedChangedKind : {FALSE}]

StartWork(kind) ==
    /\ r.phase = "active" /\ r.work = "idle"
    /\ r' = [r EXCEPT !.work = "running", !.workKind = kind]
StartImport ==
    /\ NativeImport /\ r.phase = "active" /\ r.work = "idle"
    /\ r' = [r EXCEPT !.work = "running", !.workKind = "import",
        !.importPhase = "before-send", !.importOwner = r.generation]
Retire ==
    /\ r.phase = "active"
    /\ r' = [r EXCEPT !.phase = "retiring", !.inFlight = 1,
        !.release = "running", !.observing = TRUE,
        !.store = IF Fault = "early-destroy" THEN "destroyed" ELSE @, !.importVisible = 0]

\* y-indexeddb suppresses 'synced' after destroy. Fair scheduling cannot
\* enable this action again if an early destroy disabled it.
LoadSettles ==
    /\ r.ready = "pending" /\ r.store = "open"
    /\ r' = [r EXCEPT !.ready = "settled"]
UnmountParent ==
    /\ r.phase # "active" /\ r.parent = "mounted"
    /\ \A p \in r.boardInitial : r.boardState[p] # "unregistered"
    /\ r' = [r EXCEPT !.parent = "gone", !.widget = "timer"]
WidgetTimer(result) ==
    /\ r.widget = "timer"
    /\ r' = [r EXCEPT !.widget = result]
WorkerSettles(worker) ==
    /\ r.phase # "active" /\ worker \in r.workers
    /\ r' = [r EXCEPT !.workers = @ \ {worker}]
WorkSettles ==
    /\ r.work = "running" /\ r.workKind # "import"
    /\ r' = [r EXCEPT !.work = "done"]
StartClose ==
    /\ r.release = "running" /\ r.close = "idle" /\ r.ready = "settled"
    /\ r' = [r EXCEPT !.close = "pending"]

\* On rejection, a headless caller can destroy its Y.Doc because the close
\* owner holds a recovery snapshot. An editor keeps its Y.Doc until success.
CloseSettles(result) ==
    /\ r.close = "pending"
    /\ r' = [r EXCEPT !.close = result, !.store = "destroyed",
        !.retained = result = "ok",
        !.snapshot = ~(Fault = "lose-recovery" /\ result = "failed"),
        !.doc = IF Fault = "lose-recovery" /\ result = "failed" THEN "destroyed" ELSE @]
DestroyDoc ==
    /\ r.doc = "live"
    /\ r.close = "ok" \/ (r.owner = "headless" /\ r.close = "failed" /\ Fault # "skip-finally")
    /\ r' = [r EXCEPT !.doc = "destroyed"]

HasFailure == ReleaseStorageFailed \/ r.widget = "failed"

\* Completion of physical work is separate from the observed promise.
\* A timed-out observer has not completed, canceled, or restarted that work.
CompleteRelease ==
    /\ r.release = "running" /\ r.inFlight > 0
    /\ ~NativeEnabled \/ r.nativeStage = "complete"
    /\ (NativeEnabled \/ (CleanupJoined /\ CloseJoined /\ DocJoined))
        \/ (Fault = "fail-fast" /\ r.close = "failed")
    /\ r' = [r EXCEPT !.inFlight = 0,
        !.release = IF HasFailure THEN "failed" ELSE "done",
        !.releaseError = IF NativeEnabled THEN ClassifiedReleaseError ELSE @,
        !.uncertain = IF ReleaseStorageFailed \/ Fault = "reload-keeps-uncertainty" THEN @ ELSE FALSE]
ObserveResult ==
    /\ r.phase = "retiring" /\ r.observing /\ r.release \in {"done", "failed"}
    /\ r' = [r EXCEPT !.observing = FALSE,
        !.phase = IF r.release = "failed" THEN IF Fault = "swallow-failure" THEN "retiring" ELSE "failed" ELSE "released",
        !.recovery = IF r.release # "failed" \/ Fault = "no-retry" THEN "none"
                    ELSE IF NativeEnabled THEN IF r.releaseError = "reload" THEN "reload" ELSE "retry"
                    ELSE IF r.widget = "failed" /\ (r.close = "ok" \/ Fault = "reload-before-retention") THEN "reload" ELSE "retry",
        !.recoveryKind = IF r.release # "failed" THEN "none"
            ELSE IF NativeEnabled THEN r.releaseError
            ELSE IF r.widget = "failed" /\ r.close = "ok" THEN "reload" ELSE "retry",
        !.everFailed = @ \/ r.release = "failed",
        !.discardAttempts = IF r.release = "failed" THEN 0 ELSE @]
ObserveTimeout ==
    /\ r.phase = "retiring" /\ r.observing /\ r.release = "running"
    /\ Fault # "no-timeout"
    /\ r' = [r EXCEPT !.phase = "failed", !.observing = FALSE,
        !.recovery = "retry", !.recoveryKind = "retry", !.everFailed = TRUE,
        !.discardAttempts = 0]
Retry ==
    /\ (r.phase = "failed" /\ r.recovery = "retry") \/
        (Fault = "overlap-retry" /\ r.phase = "retiring" /\ r.inFlight = 1)
    /\ r' = [r EXCEPT !.phase = "retiring", !.recovery = "none", !.recoveryKind = "none",
        !.observing = TRUE, !.retried = TRUE,
        !.inFlight = IF r.release = "failed" \/ Fault = "overlap-retry" THEN @ + 1 ELSE @,
        !.release = IF @ = "failed" THEN "running" ELSE @,
        !.close = IF r.release = "failed" /\ @ = "failed" THEN "pending" ELSE @,
        !.boardState = IF r.release = "failed" THEN RetryBoards(r.boardState) ELSE @,
        !.dirty = IF r.release = "failed" /\ @ = "failed" THEN "pending" ELSE @,
        !.nativeStage = IF NativeEnabled /\ r.release = "failed" THEN "initial" ELSE @,
        !.nativeRetain = IF r.release = "failed" THEN "idle" ELSE @,
        !.storageResult = IF r.release = "failed" THEN "unseen" ELSE @,
        !.persistenceResult = IF r.release = "failed" THEN "unseen" ELSE @,
        !.releaseError = IF r.release = "failed" THEN "none" ELSE @]
Reload ==
    /\ r.phase = "failed" /\ r.recovery = "reload"
    /\ r' = [r EXCEPT !.phase = "reloaded"]
Admit ==
    /\ r.phase = "released" \/ (Fault = "admit-on-failure" /\ r.phase = "failed")
    /\ r' = [r EXCEPT !.phase = "admitted", !.generation = 2, !.importVisible = 0]


Next == StartImport \/ Retire \/ LoadSettles \/ UnmountParent \/ WorkSettles \/ StartClose
    \/ DestroyDoc \/ CompleteRelease \/ ObserveResult \/ ObserveTimeout \/ Retry \/ Reload \/ Admit
    \/ (\E kind \in WorkKinds : StartWork(kind))
    \/ (\E worker \in Workers : WorkerSettles(worker))
    \/ (\E result \in {"gone", "failed"} : WidgetTimer(result))
    \/ (\E result \in {"ok", "failed"} : CloseSettles(result))
    \/ (\E p \in BoardPages : BoardRegister(p) \/ BoardStart(p) \/ BoardUnregister(p)
        \/ (\E result \in {"ok", "failed"} : BoardFontSettles(p, result)
            \/ BoardClose(p, result) \/ BoardStorageSettles(p, result))
        \/ (\E result \in {"ok", "failed", "conflicted"} : BoardCommit(p, result)))
    \/ (\E keys \in SUBSET (BoardPages \cup StoredPages) : DiscardStart(keys))
    \/ (\E result \in {"done", "failed"} : DirtySettles(result))
    \/ ReleaseInitialObserved \/ ReleaseInitialPersistenceObserved
    \/ ReleaseSyncStart \/ ReleaseRetryOffline \/ ReleaseOfflineObserved
    \/ ReleaseRetryPersistence \/ ReleasePersistenceObserved
    \/ (\E result \in {"confirmed", "definite", "uncertain"} : ReleaseSyncSettles(result))
    \/ (\E result \in {"ok", "failed"} : ReleaseRetain(result))
    \/ DiscardOffline \/ DiscardDirtyStart \/ DiscardDirty \/ DiscardPersistenceStart
    \/ DiscardPersistence \/ DiscardWaitFails \/ DiscardFinish \/ RecoveryRetry
    \/ ImportSend \/ ImportFetchSettles \/ ImportBeginBody \/ ImportBodySettles \/ ImportComplete \/ ImportDeliver

\* Fairness is scheduling, not successful IO. The observer timer exposes a
\* retry even if a storage operation, socket, or offline UI task never settles.
Fairness ==
    /\ WF_vars(UnmountParent)
    /\ WF_vars(\E result \in {"gone", "failed"} : WidgetTimer(result))
    /\ WF_vars(StartClose) /\ WF_vars(DestroyDoc) /\ WF_vars(CompleteRelease)
    /\ WF_vars(ObserveResult) /\ WF_vars(ObserveTimeout)
    /\ \A p \in BoardPages : WF_vars(BoardRegister(p))
        /\ WF_vars(\E result \in {"ok", "failed"} : BoardClose(p, result))
Spec == Init /\ [][Next]_vars /\ Fairness

RetirementSettles == (r.phase = "retiring") ~>
    (r.phase \in {"released", "admitted", "reloaded"} \/ (r.phase = "failed" /\ r.recovery # "none"))
\* Only readiness needs eventual initial-load success or error delivery.
ReadinessSettles == WF_vars(LoadSettles) =>
    ((r.phase # "active" /\ r.ready = "pending") ~> (r.ready = "settled"))
RejectedHeadlessCloses == (r.owner = "headless" /\ r.close = "failed") ~> (r.doc = "destroyed")
AdmissionAfterRetention == r.phase = "admitted" => r.retained /\ r.close = "ok" /\ r.doc = "destroyed"
CloseKeepsRecovery == r.doc = "live" \/ r.snapshot \/ r.retained
FailureOffersRecovery == r.phase = "failed" =>
    (r.recovery = "retry" /\ ENABLED Retry) \/ (r.recovery = "reload" /\ ENABLED Reload)
ReleaseIsSingleFlight == r.inFlight <= 1
WidgetsJoinedBeforeAdmission == r.phase = "admitted" => r.widget = "gone"
OfflineUIJoinedBeforeAdmission == r.phase = "admitted" => r.work # "running"
CompletedReleaseJoinsCleanup == r.release \in {"failed", "done"} =>
    r.parent = "gone" /\ r.widget \in {"gone", "failed"} /\ r.workers = {} /\ r.work # "running"
ReloadAfterRetention == r.recovery = "reload" =>
    r.retained /\ r.close = "ok" /\ r.workers = {} /\ r.work # "running"

NeverRecoverAfterFailure == ~(r.everFailed /\ r.retried /\ r.phase = "admitted")
NeverFailWithEditorRetained == ~(r.phase = "failed" /\ r.owner = "editor" /\ r.doc = "live" /\ r.snapshot)
NeverOfferRetryWhileRunning == ~(r.phase = "failed" /\ r.release = "running" /\ r.recovery = "retry")
NeverOfferReloadAfterWidgetFailure == ~(r.phase = "failed" /\ r.recovery = "reload" /\ r.retained)

\* Added safety obligations. Original invariants and temporal properties above
\* keep their definitions and bounds; the legacy instance disables new owners.
NativeTypeOK ==
    /\ r.generation \in 1..2
    /\ r.boardInitial \subseteq BoardPages
    /\ r.boardPending \subseteq r.boardInitial
    /\ r.boardMemory \subseteq r.boardInitial
    /\ r.boardRegistry \subseteq r.boardInitial
    /\ r.boardWritten \subseteq r.boardInitial
    /\ r.boardDiscarded \subseteq r.boardInitial
    /\ r.boardConflicted \subseteq r.boardInitial
    /\ r.boardConflictReported \subseteq r.boardConflicted
    /\ r.discardAttempts \in 0..2
    /\ r.boardRoomClosed \subseteq r.boardInitial
    /\ r.boardUnregistered \subseteq r.boardInitial
    /\ r.boardState \in [BoardPages -> {"absent", "unregistered", "start", "font", "commit",
          "failed", "done", "close-failed", "closing", "storage-failed", "closed"}]
    /\ r.discardPhase \in {"idle", "offline", "dirty-start", "dirty", "persistence-start", "persistence", "finish",
          "retry-queued", "done", "dropped", "rejected"}
    /\ r.discardOwner \in 0..2 /\ r.selected \subseteq (BoardPages \cup StoredPages)
    /\ r.selectedHistory \subseteq (BoardPages \cup StoredPages)
    /\ r.discardedMetadata \subseteq (BoardPages \cup StoredPages)
    /\ r.discardJoins \subseteq {"offline", "dirty", "persistence"}
    /\ r.importPhase \in {"idle", "before-send", "fetch", "after-fetch", "body", "after-body", "queued", "done"}
    /\ r.importOwner \in 0..2 /\ r.importVisible \in 0..2
    /\ r.uncertain \in BOOLEAN
    /\ r.storedPending \subseteq (StoredPages \cup BoardPages)
    /\ r.boardSnapshotAcknowledged \subseteq r.boardInitial
    /\ r.recoveryKind \in {"none", "retry", "volatile", "uncertain", "reload"}
    /\ r.nativeStage \in {"legacy", "initial", "initial-persistence", "sync-start", "sync", "retry-offline",
        "offline-wait", "retry-persistence", "persistence-wait", "retain", "complete"}
    /\ r.nativeRetain \in {"idle", "ok", "failed"}
    /\ r.storageResult \in {"unseen", "ok", "failed"}
    /\ r.persistenceResult \in {"unseen", "ok", "failed"}
    /\ r.releaseError \in {"none", "retry", "volatile", "uncertain", "reload"}
    /\ r.dirty \in {"pending", "done", "failed"}
    /\ r.offlineAtJoin \subseteq BoardPages
    /\ r.dirtyAtJoin \in {"unseen", "pending", "done", "failed"}
    /\ r.persistenceAtJoin \in {"unseen", "idle", "pending", "ok", "failed"}
BoardWorkAccounted ==
    /\ r.boardInitial \subseteq (r.boardPending \cup r.boardMemory \cup r.boardWritten \cup
        r.boardDiscarded \cup (r.boardConflicted \cap r.boardConflictReported))
    /\ r.boardConflicted \subseteq r.boardConflictReported
BoardUnregisterAfterRoomClose == r.boardUnregistered \subseteq r.boardRoomClosed
BoardJoinedBeforeAdmission == r.phase = "admitted" =>
    r.boardRegistry = {} /\ (\A p \in r.boardInitial : r.boardState[p] = "closed")
DiscardIsSelected == r.boardDiscarded \subseteq r.selectedHistory /\
    r.discardedMetadata \subseteq r.selectedHistory
RecoveryRetryJoinsClosures == r.recoveryRetrySent /\ r.discardNeedsJoin =>
    r.discardJoins = {"offline", "dirty", "persistence"} /\ r.offlineAtJoin = {} /\
    r.dirtyAtJoin = "done" /\ r.persistenceAtJoin = "ok" /\ r.docAtJoin
DiscardPersistenceOrdered == ~r.badPersistenceOrder
PageOnlyDiscardHasNoJoins == r.selected # {} /\ ~r.discardNeedsJoin =>
    r.discardJoins = {} /\ ~r.persistenceRetryStarted
RecoveryCallbacksAreCurrent == ~r.badRecoveryEffect /\ ~r.badRecoveryRetry
ImportSendsAreCurrent == ~r.lateImportSend
ImportBodyReadsAreCurrent == ~r.lateImportBody
ImportCallbacksAreCurrent == r.importVisible = 0 \/
    (r.phase \in {"active", "admitted"} /\ r.importVisible = r.generation)
ImportJoinedBeforeAdmission == r.phase = "admitted" /\ r.workKind = "import" =>
    r.importPhase \in {"queued", "done"}

BoardJoinedBeforeReload == r.recovery = "reload" =>
    r.boardRegistry = {} /\ (\A p \in r.boardInitial : r.boardState[p] = "closed")
NoUncertainAdmission == r.phase = "admitted" => ~r.uncertain
ReloadHasNoUncertainRetention == r.recovery = "reload" => ~r.uncertain

NeverRetainBoardAfterStored == ~(r.phase = "failed" /\ r.retained /\ r.boardRegistry # {})
NeverSelectOneBoard == ~(Cardinality(r.selected) = 1 /\
    (r.boardInitial \ r.selected) \cap r.boardPending # {} /\ r.boardDiscarded = r.selected)
NeverJoinDiscardClosures == ~(r.recoveryRetrySent /\ r.discardJoins = {"offline", "dirty", "persistence"})
NeverReportBoardConflict == ~(r.boardConflicted # {} /\
    r.boardConflicted \subseteq r.boardConflictReported /\ r.boardPending = {} /\ r.boardMemory = {})
NeverJoinSecondDiscard == ~(r.discardAttempts = 2 /\ r.recoveryRetrySent /\ r.discardNeedsJoin /\
    r.discardJoins = {"offline", "dirty", "persistence"} /\ r.offlineAtJoin = {} /\
    r.dirtyAtJoin = "done" /\ r.persistenceAtJoin = "ok" /\ r.docAtJoin)
NeverDropOldRecovery == ~(r.generation = 2 /\ r.droppedOldRecovery)
NeverDropOldImport == ~r.droppedOldImport
NeverExposeUncertainRecovery == ~(r.phase = "failed" /\ r.uncertain /\ r.discardPhase = "idle")
NeverRecoverBoardWithinAttempt == ~(r.release = "done" /\ r.internalBoardRetried /\ ~r.retried)
NeverFailCloseWithUncertainty == ~(r.phase = "failed" /\ r.recoveryKind = "uncertain" /\ r.close = "failed")
NeverDiscardStoredWithoutJoins == ~(r.recoveryRetrySent /\ ~r.discardNeedsJoin /\
    r.selected \cap StoredPages # {} /\ r.discardJoins = {})
NeverDiscardMixedWithJoins == ~(r.recoveryRetrySent /\ r.discardNeedsJoin /\
    r.selected \cap StoredPages # {} /\ r.selected \cap BoardPages # {} /\
    r.discardJoins = {"offline", "dirty", "persistence"})
NeverDropChangedRecoveryKind == ~r.droppedChangedKind
NeverOrderPersistenceRetry == ~(r.persistenceRetryStarted /\ r.close = "pending" /\
    r.offlineAtJoin = {} /\ r.dirtyAtJoin = "done" /\ ~r.badPersistenceOrder)
=============================================================================
