------------------------------ MODULE Transfer ------------------------------
EXTENDS Naturals, Sequences, FiniteSets
CONSTANTS Fault, FileSize, InitialPrefix, Idle, Absolute, ReceiptTTL, MaxTime,
          Finalizers, AllowRevoke, AllowRemove, AllowCancel, AllowCrash, ExistingBlob
VARIABLE v
vars == <<v>>
Terminal == {"complete", "cancelled", "expired", "failed"}
Active == {"receiving", "ready"}
Authority == {"credential", "scope", "ceiling", "target", "space", "mode"}
Valid == v.grants = Authority /\ ~v.removed
Expired == v.now >= v.idleEnd \/ v.now >= Absolute
Due == IF Fault = "deadline-exclusive" THEN
          v.now > v.idleEnd \/ v.now > Absolute ELSE Expired
Init == v = [state |-> IF InitialPrefix = FileSize THEN "ready" ELSE "receiving",
  chunks |-> [i \in 1..InitialPrefix |-> "A"], offset |-> InitialPrefix,
  reserved |-> TRUE, receipt |-> 0, path |-> 0, winner |-> "none",
  now |-> 0, idleEnd |-> Idle, receiptEnd |-> MaxTime + ReceiptTTL,
  grants |-> Authority, removed |-> FALSE, lock |-> 0,
  pc |-> [f \in Finalizers |-> "idle"], snapshot |-> [f \in Finalizers |-> 0],
  checked |-> [f \in Finalizers |-> FALSE], hashOK |-> [f \in Finalizers |-> TRUE],
  crashes |-> 0, blob |-> ExistingBlob, sharedReference |-> ExistingBlob,
  stored |-> [f \in Finalizers |-> FALSE], badMetadataCommit |-> FALSE,
  badCall |-> FALSE, badPublish |-> FALSE, badExpiry |-> FALSE,
  badTerminalPublication |-> FALSE, badRetry |-> FALSE, badRemoval |-> FALSE,
  badResponse |-> FALSE, responses |-> {}, duplicateSeen |-> FALSE,
  conflictSeen |-> FALSE, terminalChanges |-> 0, storeAge |-> 0]

\* ExistingBlob covers another session referencing the same hash; NewBlob
\* starts without any object or other reference.
\* Units are chunks and clock ticks, not production bytes or milliseconds.
Tick == /\ v.now < MaxTime
        /\ v' = [v EXCEPT !.now = @ + 1]
Revoke == /\ AllowRevoke /\ v.grants = Authority
          /\ \E g \in v.grants :
               /\ (v.lock = 0 \/ (Fault = "mode-change-outside-queue" /\ g = "mode"))
               /\ v' = [v EXCEPT !.grants = @ \ {g}]
Status == /\ ~Valid /\ Fault = "old-operation-grant"
          /\ v' = [v EXCEPT !.badCall = TRUE]
Chunk == /\ v.lock = 0 /\ v.state = "receiving" /\ Valid /\ ~Due
         /\ v' = [v EXCEPT !.chunks = Append(@, "A"), !.offset = @ + 1,
                    !.state = IF v.offset + 1 = FileSize THEN "ready" ELSE "receiving",
                    !.idleEnd = v.now + Idle,
                    !.badExpiry = @ \/ Expired]
Duplicate == /\ v.lock = 0 /\ v.state \in Active /\ v.offset > 0
             /\ Valid /\ ~Due /\ ~v.duplicateSeen
             /\ v' = [v EXCEPT !.duplicateSeen = TRUE,
                        !.badRetry = @ \/ (Fault = "duplicate-renews" /\ v.now + Idle # v.idleEnd),
                        !.idleEnd = IF Fault = "duplicate-renews" THEN v.now + Idle ELSE @]
Conflict == /\ v.lock = 0 /\ v.state \in Active /\ v.offset > 0
            /\ Valid /\ ~Due /\ ~v.conflictSeen
            /\ v' = [v EXCEPT !.conflictSeen = TRUE,
                       !.chunks = IF Fault = "overwrite-chunk" THEN
                                    [@ EXCEPT ![1] = "B"] ELSE @]

\* Atomic terminal transaction: receipt, chunks and reservation change together.
End(s) == [v EXCEPT !.state = s,
  !.winner = IF @ = "none" THEN s ELSE @,
  !.terminalChanges = @ + 1,
  !.receiptEnd = v.now + ReceiptTTL,
  !.chunks = IF Fault = "split-terminal-cleanup" THEN @ ELSE <<>>,
  !.reserved = IF Fault = "split-terminal-cleanup" THEN @ ELSE FALSE]
Cancel == /\ AllowCancel /\ v.lock = 0 /\ v.state \in Active /\ Valid
          /\ v' = End(IF Due THEN "expired" ELSE "cancelled")
Expire == /\ v.lock = 0 /\ v.state \in Active /\ Expired
          /\ Fault # "no-expiry-progress"
          /\ v' = End("expired")
Remove == /\ AllowRemove /\ v.lock = 0 /\ ~v.removed
          /\ v' = [IF v.state \in Active THEN End("cancelled") ELSE v EXCEPT
                     !.removed = TRUE,
                     !.chunks = IF Fault = "removal-keeps-staging" THEN v.chunks ELSE <<>>,
                     !.reserved = IF Fault = "removal-keeps-staging" THEN v.reserved ELSE FALSE]
Forget == /\ v.lock = 0 /\ v.state \in Terminal /\ v.now >= v.receiptEnd
          /\ Fault # "no-receipt-cleanup"
          /\ v' = [v EXCEPT !.state = "gone", !.receipt = 0]

Start(f) == /\ v.pc[f] = "idle" /\ v.state = "ready" /\ Valid /\ ~Due
            /\ v' = [v EXCEPT !.pc[f] = "hash", !.snapshot[f] = v.offset,
                     !.lock = IF Fault = "hash-under-admission" THEN f ELSE @]
Hash(f) == /\ v.pc[f] = "hash"
           /\ \E ok \in BOOLEAN : v' = [v EXCEPT !.pc[f] = "admission", !.hashOK[f] = ok]
Admit(f) == /\ v.pc[f] = "admission" /\ v.lock = 0
            /\ LET live == IF Fault = "snapshot-authorizes" THEN TRUE
                           ELSE v.state = "ready"
                   auth == IF Fault = "old-final-grant" THEN TRUE ELSE Valid
                   timeOK == ~Due
               IN IF live /\ auth /\ timeOK
                  THEN v' = [v EXCEPT !.lock = f, !.pc[f] = "store",
                              !.checked[f] = Valid,
                              !.badExpiry = @ \/ Expired, !.storeAge = 0]
                  ELSE v' = [v EXCEPT !.pc[f] = "done"]
Integrity(f) == /\ v.pc[f] = "store" /\ ~v.hashOK[f]
                /\ v' = [End("failed") EXCEPT !.lock = 0, !.pc[f] = "done"]
Blob(f) == /\ v.pc[f] = "store" /\ v.hashOK[f]
           /\ v' = [v EXCEPT !.blob = TRUE, !.pc[f] = "blob", !.stored[f] = TRUE,
                     !.badPublish = @ \/ ~Valid \/ ~v.checked[f],
                     !.badTerminalPublication = @ \/ v.state # "ready",
                     !.badRemoval = @ \/ v.removed,
                     !.receipt = IF Fault = "receipt-before-commit" THEN 1 ELSE @,
                     !.badResponse = @ \/ Fault = "respond-before-commit"]
Commit(f) == /\ (v.pc[f] = "blob" \/
                           (Fault \in {"commit-before-blob", "metadata-before-store"}
                            /\ v.pc[f] = "store" /\ v.hashOK[f]))
             /\ v' = [End("complete") EXCEPT !.receipt = v.receipt + 1,
                       !.path = v.path + 1, !.pc[f] = "committed", !.lock = 0,
                       !.badMetadataCommit = @ \/ ~v.stored[f]]
Respond(f) == /\ v.pc[f] = "committed"
              /\ v' = [v EXCEPT !.pc[f] = "done", !.responses = @ \cup {v.path},
                        !.badResponse = @ \/ v.path # 1]
RetryReceipt == /\ v.state = "complete" /\ Valid
                /\ v' = [v EXCEPT !.responses = @ \cup {v.path},
                           !.path = IF Fault = "retry-new-path" THEN @ + 1 ELSE @]
Crash(f) == /\ AllowCrash /\ v.pc[f] \in {"store", "blob", "committed"}
            /\ v.crashes = 0
            /\ LET before == v.pc[f] # "committed" IN
               v' = [v EXCEPT !.crashes = 1, !.lock = IF @ = f THEN 0 ELSE @,
                     !.pc[f] = "done",
                     !.state = IF Fault = "durable-finalizing" THEN "finalizing" ELSE @,
                     !.blob = IF Fault = "rollback-deletes-shared-blob" THEN FALSE ELSE @,
                     !.receipt = IF Fault = "lost-commit-receipt" THEN 0 ELSE @,
                     !.chunks = IF before /\ Fault = "crash-drops-prefix" THEN <<>> ELSE @]
StoreWait(f) == /\ v.pc[f] \in {"store", "blob"} /\ v.storeAge < 2
                /\ v' = [v EXCEPT !.storeAge = @ + 1]
StoreTimeout(f) == /\ v.pc[f] \in {"store", "blob"} /\ v.storeAge = 2
                   /\ Fault # "store-never-times-out"
                   /\ v' = [v EXCEPT !.pc[f] = "done", !.lock = 0]
\* This alternative spec isolates a stalled store, so timeout cannot be
\* masked by fairness of a successful store write.
Work(f) == Hash(f) \/ Admit(f) \/ Integrity(f) \/ Blob(f) \/ Commit(f) \/ Respond(f)
Next == Tick \/ Revoke \/ Status \/ Chunk \/ Duplicate \/ Conflict \/ Cancel
        \/ Expire \/ Remove \/ Forget \/ RetryReceipt
        \/ (\E f \in Finalizers : Start(f) \/ Work(f) \/ Crash(f)
                                \/ StoreWait(f) \/ StoreTimeout(f))
Fair == /\ WF_vars(Tick) /\ WF_vars(Expire) /\ WF_vars(Forget)
        /\ \A f \in Finalizers : WF_vars(Work(f)) /\ WF_vars(StoreTimeout(f))
Spec == Init /\ [][Next]_vars /\ Fair
StalledNext == Tick \/ (\E f \in Finalizers : Start(f) \/ Hash(f) \/ Admit(f)
                                          \/ StoreWait(f) \/ StoreTimeout(f))
StalledSpec == Init /\ [][StalledNext]_vars
              /\ \A f \in Finalizers : WF_vars(Hash(f)) /\ WF_vars(Admit(f))
                   /\ WF_vars(StoreWait(f)) /\ WF_vars(StoreTimeout(f))
TypeOK == /\ v.state \in Active \cup Terminal \cup {"gone"}
          /\ v.now \in 0..MaxTime /\ v.lock \in Finalizers \cup {0}
          /\ v.offset \in 0..FileSize /\ v.grants \subseteq Authority
          /\ v.stored \in [Finalizers -> BOOLEAN] /\ v.badMetadataCommit \in BOOLEAN
CurrentAuthority == ~v.badCall /\ ~v.badPublish
RemovalFence == ~v.badRemoval /\ (v.removed => v.chunks = <<>> /\ ~v.reserved)
ExactDeadline == ~v.badExpiry
ImmutableChunks == \A i \in 1..Len(v.chunks) : v.chunks[i] = "A"
RetryDoesNotRenew == ~v.badRetry
NoEarlyReceipt == v.receipt > 0 => v.state \in {"complete", "gone"}
ReceiptHasBlob == v.receipt > 0 => v.blob
\* An existing shared object cannot substitute for this finalizer's fulfilled
\* store call. Metadata, path and receipt become durable in Commit.
MetadataAfterStore == ~v.badMetadataCommit
CommittedReceipt == v.state = "complete" => v.receipt = 1 /\ v.path = 1
TerminalPreventsPublication == ~v.badTerminalPublication
OneTerminalOutcome == v.terminalChanges <= 1 /\ (v.state \in Terminal => v.state = v.winner)
TerminalCleanup == v.state \in Terminal \cup {"gone"} => v.chunks = <<>> /\ ~v.reserved
ReadyRetryable == v.state = "ready" => Len(v.chunks) = FileSize /\ v.reserved
SharedBlobSurvives == v.sharedReference => v.blob
SuccessAfterCommit == ~v.badResponse /\ v.responses \subseteq {1}
NoWorkUnderAdmission == \A f \in Finalizers : v.pc[f] \in {"hash", "admission"} => v.lock # f
NoStrandedState == v.state # "finalizing"
ExpiryProgress == (v.state \in Active /\ Expired) ~> v.state \notin Active
ReceiptCleanup == (v.state \in Terminal /\ v.now >= v.receiptEnd) ~> v.state = "gone"
FinalizersFinish == \A f \in Finalizers : v.pc[f] \notin {"idle", "done"} ~> v.pc[f] = "done"
StoreBounded == \A f \in Finalizers : v.pc[f] \in {"store", "blob"} ~> v.pc[f] = "done"
=============================================================================
