---------------------- MODULE RetirementNativeActions -----------------------
EXTENDS Naturals, FiniteSets

\* Shared state vocabulary and native IO steps for RetirementProgress.
\* This module has no Init, Next or Spec and is not a separate model root.
CONSTANTS Fault, BoardPages, NativeImport, StoredPages, Workers, WorkKinds
VARIABLE r
vars == <<r>>
NativeEnabled == BoardPages # {} \/ NativeImport \/ StoredPages # {}


WorkJoined == r.work # "running"
    \/ (r.workKind = "create" /\ Fault = "skip-create")
    \/ (r.workKind = "discard" /\ Fault = "skip-discard")
    \/ (r.workKind = "retry" /\ Fault = "skip-retry")
    \/ (r.workKind = "import" /\ Fault = "import-early-join")
WidgetJoined == r.widget \in {"gone", "failed"} \/ Fault = "skip-widget"
CleanupJoined == r.parent = "gone" /\ WidgetJoined /\ r.workers = {} /\ WorkJoined
CloseJoined == r.close \in {"ok", "failed"}
DocJoined == r.doc = "destroyed" \/ (r.owner = "editor" /\ r.close = "failed")
    \/ (Fault = "skip-finally" /\ r.owner = "headless" /\ r.close = "failed")
BoardJoined == \A p \in r.boardInitial :
    r.boardState[p] \in {"failed", "close-failed", "storage-failed", "closed"}
BoardFailed == r.boardRegistry # {} \/
    (\E p \in r.boardInitial : r.boardState[p] = "storage-failed")
BoardClosed == r.boardRegistry = {} /\
    (\A p \in r.boardInitial : r.boardState[p] = "closed")
NativeStorageFailed == NativeEnabled /\
    (r.storageResult = "failed" \/ r.persistenceResult = "failed" \/ r.nativeRetain = "failed")
StorageWaitResult == IF (BoardFailed /\ Fault # "board-admit-pending") \/ r.dirty = "failed"
    THEN "failed" ELSE "ok"
PersistenceWaitResult == IF r.close = "failed" THEN "failed" ELSE "ok"
ReleaseStorageFailed == IF NativeEnabled
    THEN NativeStorageFailed \/ (r.boardRegistry # {} /\ Fault # "board-admit-pending")
    ELSE r.close = "failed"
VolatileKeys == r.boardRegistry \cup r.storedPending
ClassifiedReleaseError ==
    IF ReleaseStorageFailed THEN
        IF VolatileKeys # {} THEN IF r.uncertain THEN "uncertain" ELSE "volatile" ELSE "retry"
    ELSE IF r.widget = "failed" THEN "reload" ELSE "none"
RetryBoards(state) == [p \in BoardPages |->
    CASE state[p] = "failed" -> "start"
      [] state[p] = "close-failed" -> "done"
      [] state[p] = "storage-failed" -> "closing"
      [] OTHER -> state[p]]

\* Each page holds one accepted edit. Text can wait for fonts; a gesture can
\* conflict. Report and pending deletion have no await between them in source.
\* boardWritten does not assert durable storage.
BoardRegister(p) ==
    /\ r.phase # "active" /\ r.boardState[p] = "unregistered"
    /\ r' = IF Fault = "board-drop-pending"
        THEN [r EXCEPT !.boardPending = @ \ {p}, !.boardMemory = @ \ {p},
              !.boardState[p] = "done"]
        ELSE [r EXCEPT !.boardRegistry = @ \cup {p}, !.boardState[p] = "start"]
BoardStart(p) ==
    /\ r.boardState[p] = "start"
    /\ r' = [r EXCEPT !.boardState[p] = IF p \in r.boardPending THEN "font" ELSE "done"]
BoardFontSettles(p, result) ==
    /\ r.boardState[p] = "font"
    /\ r' = [r EXCEPT !.boardState[p] = IF result = "ok" THEN "commit" ELSE "failed"]
BoardCommit(p, result) ==
    /\ r.boardState[p] = "commit"
    /\ r' = IF result = "ok"
        THEN [r EXCEPT !.boardPending = @ \ {p}, !.boardWritten = @ \cup {p},
              !.boardState[p] = "done", !.dirty = "pending"]
        ELSE IF result = "conflicted"
        THEN [r EXCEPT !.boardPending = @ \ {p}, !.boardConflicted = @ \cup {p},
              !.boardConflictReported = IF Fault = "board-conflict-unreported" THEN @ ELSE @ \cup {p},
              !.boardState[p] = "done"]
        ELSE [r EXCEPT !.boardState[p] = "failed"]
BoardClose(p, result) ==
    /\ r.boardState[p] = "done"
    /\ r' = IF result = "ok"
        THEN [r EXCEPT !.boardState[p] = "closing", !.boardRoomClosed = @ \cup {p},
              !.boardMemory = @ \ {p}, !.boardRegistry = @ \ {p},
              !.boardUnregistered = @ \cup {p}]
        ELSE [r EXCEPT !.boardState[p] = "close-failed"]
BoardUnregister(p) ==
    /\ p \in r.boardRegistry
    /\ Fault = "board-unregister-early"
    /\ r' = [r EXCEPT !.boardRegistry = @ \ {p}, !.boardUnregistered = @ \cup {p}]
BoardStorageSettles(p, result) ==
    /\ r.boardState[p] = "closing"
    /\ r' = [r EXCEPT !.boardState[p] = IF result = "ok" THEN "closed" ELSE "storage-failed",
        !.storedPending = IF result = "failed" /\ p \in r.boardWritten \ r.boardSnapshotAcknowledged
            THEN @ \cup {p} ELSE @]

\* Initial closures settle before stored-page sync. That sync is followed by
\* another closure retry inside the same physical release, not a user retry.
DirtySettles(result) ==
    /\ r.dirty = "pending"
    /\ r' = [r EXCEPT !.dirty = result]
ReleaseInitialObserved ==
    /\ NativeEnabled /\ r.release = "running" /\ r.nativeStage = "initial"
    /\ CleanupJoined /\ BoardJoined
    /\ r.dirty \in {"done", "failed"}
    /\ r' = [r EXCEPT !.nativeStage = "initial-persistence", !.storageResult = StorageWaitResult]
ReleaseInitialPersistenceObserved ==
    /\ r.nativeStage = "initial-persistence" /\ CloseJoined /\ DocJoined
    /\ r' = [r EXCEPT !.nativeStage = IF r.storedPending = {} THEN "retain" ELSE "sync-start",
        !.persistenceResult = PersistenceWaitResult]
ReleaseSyncStart ==
    /\ r.nativeStage = "sync-start"
    /\ r' = [r EXCEPT !.nativeStage = "sync", !.syncPreviousUncertain = r.uncertain,
        !.uncertain = TRUE]
ReleaseSyncSettles(result) ==
    /\ r.nativeStage = "sync"
    /\ r' = [r EXCEPT !.nativeStage = "retry-offline",
        !.storedPending = IF result = "confirmed" THEN {} ELSE @,
        !.boardSnapshotAcknowledged = IF result = "confirmed"
            THEN @ \cup (r.storedPending \cap BoardPages) ELSE @,
        !.uncertain = CASE result = "confirmed" -> FALSE
            [] result = "definite" -> r.syncPreviousUncertain [] OTHER -> TRUE]
ReleaseRetryOffline ==
    /\ r.nativeStage = "retry-offline"
    /\ r' = [r EXCEPT !.nativeStage = "offline-wait", !.boardState = RetryBoards(@),
        !.dirty = IF @ = "failed" THEN "pending" ELSE @,
        !.internalBoardRetried = @ \/
            (\E p \in r.boardInitial : r.boardState[p] \in {"failed", "close-failed", "storage-failed"})]
ReleaseOfflineObserved ==
    /\ r.nativeStage = "offline-wait" /\ BoardJoined
    /\ r.dirty \in {"done", "failed"}
    /\ r' = [r EXCEPT !.nativeStage = "retry-persistence", !.storageResult = StorageWaitResult]
ReleaseRetryPersistence ==
    /\ r.nativeStage = "retry-persistence"
    /\ r' = [r EXCEPT !.nativeStage = "persistence-wait",
        !.close = IF @ = "failed" THEN "pending" ELSE @]
ReleasePersistenceObserved ==
    /\ r.nativeStage = "persistence-wait" /\ CloseJoined /\ DocJoined
    /\ r' = [r EXCEPT !.nativeStage = "retain", !.persistenceResult = PersistenceWaitResult]
ReleaseRetain(result) ==
    /\ r.nativeStage = "retain"
    /\ r' = [r EXCEPT !.nativeStage = "complete", !.nativeRetain = result]

\* Selected callbacks run synchronously. They clear pending entries, not a
\* text item already captured across its font await. Such an item can still
\* commit; the following closure barrier must join it before recovery retries.
DiscardStart(keys) ==
    /\ r.phase = "failed" /\ r.release = "failed" /\ r.recovery = "retry"
    /\ r.discardPhase \in {"idle", "rejected", "dropped", "done"} /\ r.discardAttempts < 2
    /\ keys # {} /\ keys \subseteq VolatileKeys
    /\ r.recoveryKind = "volatile" \/ (Fault = "discard-uncertain" /\ r.recoveryKind = "uncertain")
    /\ LET c == IF Fault = "discard-persistence-early" /\ r.close = "failed" THEN "pending" ELSE r.close
       IN r' = [r EXCEPT !.discardPhase =
            IF (keys \cap r.boardRegistry = {} /\ Fault # "discard-page-only-joins") \/
                (Fault = "discard-second-skip-barrier" /\ r.discardAttempts = 1)
            THEN "finish" ELSE "offline",
        !.discardAttempts = @ + 1,
        !.discardNeedsJoin = keys \cap r.boardRegistry # {}, !.discardOwner = r.generation,
        !.selected = keys, !.selectedHistory = @ \cup keys,
        !.discardJoins = {}, !.offlineAtJoin = {}, !.dirtyAtJoin = "unseen",
        !.persistenceAtJoin = "unseen", !.docAtJoin = FALSE, !.recoveryRetrySent = FALSE,
        !.boardPending = @ \ (IF Fault = "discard-unselected" THEN r.boardRegistry ELSE keys),
        !.boardDiscarded = @ \cup (IF Fault = "discard-unselected" THEN r.boardRegistry ELSE keys \cap r.boardRegistry),
        !.boardState = IF keys \cap r.boardRegistry # {} THEN RetryBoards(@) ELSE @,
        !.close = c,
        !.persistenceRetryStarted = r.close = "failed" /\ c = "pending",
        !.badPersistenceOrder = r.close = "failed" /\ c = "pending"]
DiscardOffline ==
    /\ r.discardPhase = "offline"
    /\ BoardClosed \/ Fault \in {"discard-skip-offline", "discard-offline-unguarded"}
    /\ r' = [r EXCEPT !.discardPhase = "dirty-start",
        !.offlineAtJoin = {p \in r.boardInitial : r.boardState[p] # "closed"} \cup r.boardRegistry,
        !.discardJoins = IF Fault = "discard-skip-offline" THEN @ ELSE @ \cup {"offline"}]
DiscardDirtyStart ==
    /\ r.discardPhase = "dirty-start"
    /\ r' = [r EXCEPT !.discardPhase = "dirty",
        !.dirty = IF @ = "failed" THEN "pending" ELSE @]
DiscardDirty ==
    /\ r.discardPhase = "dirty"
    /\ r.dirty = "done" \/ Fault \in {"discard-skip-dirty", "discard-dirty-unguarded"}
    /\ r' = [r EXCEPT !.discardPhase = "persistence-start", !.dirtyAtJoin = r.dirty,
        !.discardJoins = IF Fault = "discard-skip-dirty" THEN @ ELSE @ \cup {"dirty"}]
DiscardPersistenceStart ==
    /\ r.discardPhase = "persistence-start"
    /\ r' = [r EXCEPT !.discardPhase = "persistence", !.persistenceRetryStarted = TRUE,
        !.badPersistenceOrder = @ \/ r.offlineAtJoin # {} \/ r.dirtyAtJoin # "done",
        !.close = IF @ = "failed" THEN "pending" ELSE @]
DiscardPersistence ==
    /\ r.discardPhase = "persistence"
    /\ (r.close = "ok" /\ DocJoined) \/ Fault \in {"discard-skip-persistence", "discard-persistence-unguarded"}
    /\ r' = [r EXCEPT !.discardPhase = "finish", !.persistenceAtJoin = r.close, !.docAtJoin = DocJoined,
        !.discardJoins = IF Fault = "discard-skip-persistence" THEN @ ELSE @ \cup {"persistence"}]
DiscardWaitFails ==
    /\ r.discardPhase \in {"offline", "dirty", "persistence"}
    /\ r' = [r EXCEPT !.discardPhase = "rejected"]
RecoveryOwnerCurrent == r.phase = "failed" /\ r.generation = r.discardOwner
RecoveryCurrent == RecoveryOwnerCurrent /\ r.recoveryKind = "volatile"
DiscardFinish ==
    /\ r.discardPhase = "finish" \/
        (Fault = "discard-early-retry" /\ r.discardPhase \in {"offline", "dirty", "persistence"})
    /\ r' = IF RecoveryCurrent \/ Fault = "discard-stale-finish" \/
        (Fault \in {"discard-uncertain", "discard-kind-finish"} /\ RecoveryOwnerCurrent)
        THEN [r EXCEPT !.discardPhase = "retry-queued", !.discardedMetadata = @ \cup r.selected,
              !.storedPending = @ \ r.selected,
              !.boardSnapshotAcknowledged = @ \cup (r.selected \cap BoardPages),
              !.badRecoveryEffect = @ \/ ~RecoveryCurrent]
        ELSE [r EXCEPT !.discardPhase = "dropped", !.droppedOldRecovery = TRUE,
              !.droppedChangedKind = @ \/ (RecoveryOwnerCurrent /\ r.recoveryKind = "reload")]
RecoveryRetry ==
    /\ r.discardPhase = "retry-queued"
    /\ r' = IF RecoveryCurrent \/ Fault = "discard-retarget-retry" \/
        (Fault = "discard-kind-retry" /\ RecoveryOwnerCurrent)
        THEN [r EXCEPT !.discardPhase = "done", !.recoveryRetrySent = TRUE,
              !.badRecoveryRetry = @ \/ ~RecoveryCurrent,
              !.phase = "retiring", !.recovery = "none", !.recoveryKind = "none", !.observing = TRUE, !.retried = TRUE,
              !.inFlight = IF r.release = "failed" THEN @ + 1 ELSE @,
              !.release = IF @ = "failed" THEN "running" ELSE @,
              !.close = IF r.release = "failed" /\ @ = "failed" THEN "pending" ELSE @,
              !.boardState = IF r.release = "failed" THEN RetryBoards(@) ELSE @,
              !.dirty = IF r.release = "failed" /\ @ = "failed" THEN "pending" ELSE @,
              !.nativeStage = IF NativeEnabled /\ r.release = "failed" THEN "initial" ELSE @,
              !.nativeRetain = IF r.release = "failed" THEN "idle" ELSE @,
              !.storageResult = IF r.release = "failed" THEN "unseen" ELSE @,
              !.persistenceResult = IF r.release = "failed" THEN "unseen" ELSE @,
              !.releaseError = IF r.release = "failed" THEN "none" ELSE @]
        ELSE [r EXCEPT !.discardPhase = "dropped", !.droppedOldRecovery = TRUE,
              !.droppedChangedKind = @ \/ (RecoveryOwnerCurrent /\ r.recoveryKind = "reload")]

ImportCurrent == r.phase = "active" /\ r.generation = r.importOwner
ImportSend ==
    /\ r.importPhase = "before-send"
    /\ r' = IF ImportCurrent \/ Fault = "import-send-retired"
        THEN [r EXCEPT !.importPhase = "fetch", !.lateImportSend = @ \/ ~ImportCurrent]
        ELSE [r EXCEPT !.importPhase = "done", !.work = "done"]
ImportFetchSettles ==
    /\ r.importPhase = "fetch"
    /\ r' = [r EXCEPT !.importPhase = "after-fetch"]
ImportBeginBody ==
    /\ r.importPhase = "after-fetch"
    /\ r' = IF ImportCurrent \/ Fault = "import-body-after-retire"
        THEN [r EXCEPT !.importPhase = "body", !.lateImportBody = @ \/ ~ImportCurrent]
        ELSE [r EXCEPT !.importPhase = "done", !.work = "done"]
ImportBodySettles ==
    /\ r.importPhase = "body"
    /\ r' = [r EXCEPT !.importPhase = "after-body"]
ImportComplete ==
    /\ r.importPhase = "after-body"
    /\ r' = [r EXCEPT !.importPhase = IF ImportCurrent THEN "queued" ELSE "done", !.work = "done"]
ImportDeliver ==
    /\ r.importPhase = "queued"
    /\ r' = [r EXCEPT !.importPhase = "done",
        !.importVisible = IF ImportCurrent \/ Fault = "import-stale-result" THEN r.importOwner ELSE @,
        !.droppedOldImport = @ \/ (~ImportCurrent /\ r.generation = 2)]

=============================================================================
