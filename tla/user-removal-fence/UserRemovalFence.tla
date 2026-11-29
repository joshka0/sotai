--------------------------- MODULE UserRemovalFence ---------------------------
\* The user removal write fence (protocol: removal locks the users row FOR
\* UPDATE; every personal-data write takes FOR SHARE on the owner's row with
\* "disabled = false" first). One target user, one other user, writes of
\* both, one live assistant run of the target, and one removal of the target.
\* Authorization transactions share a database advisory queue across replicas.
\* Each process enters its local queue first, without holding a user lock.
\* The model hides that wait. Removal enters the shared queue before its row lock.
\* Binding: .claude/skills/verify-user-removal-fence/SKILL.md.
EXTENDS Naturals, FiniteSets

CONSTANTS
    TargetWrites,           \* personal-data writes of the target
    OtherWrites,            \* personal-data writes of the other user
    QueuedWriters,          \* writers that run in the authorization queue
    MaxRemovalAborts,       \* times the removal transaction may roll back and retry
    \* Protocol rules. TRUE in every instance; a mutant sets one to FALSE.
    WriteTakesShareLock,    \* a write takes FOR SHARE on the owner's row
    CheckUnderLock,         \* "disabled = false" is read by the locking SELECT
    WriteInFenceTx,         \* the write is in the fence transaction, after the lock
    RemovalLocksFirst,      \* removal locks the row before it deletes data
    RemovalLocksOnlyTarget, \* removal locks the target's row and no other
    RunStoresThroughFence,  \* an assistant run stores its message through the fence
    QueuedLockInsideQueue,  \* a queued write takes FOR SHARE after it enters the queue
    TerminalUpdateAllowed, TerminalWritesOnlyStatus, TerminalCompareAndSet,
    RecoveryWritesOnlyStatus, TerminalCallers,
    UnqueuedStaysOutOfQueue \* an unqueued write never enters the queue with FOR SHARE held

Run == "run"
Removal == "removal"
NoOne == "none"
Users == {"target", "other"}
Writers == TargetWrites \cup OtherWrites \cup {Run}
Actors == Writers \cup {Removal}

ASSUME QueuedWriters \subseteq Writers

Owner(a) == IF a \in OtherWrites THEN "other" ELSE "target"
Row(a) == [user |-> Owner(a), by |-> a]
RowsOf(u, rs) == {r \in rs : r.user = u}
LockSet == IF RemovalLocksOnlyTarget THEN {"target"} ELSE Users

\* Writer states. A run starts in "running"; other writers in "idle".
\* "queue": waiting to enter the authorization queue.
InFlight == {"queue", "check", "relock", "fence", "locked", "nolock", "wrote"}
WriterFinal == {"done", "refused", "aborted", "cancelled"}
RemovalStates == {"idle", "queue", "begin", "lock", "locked", "cancel", "done", "refused"}

VARIABLES
    pc,          \* actor -> state
    queue,       \* the actor that holds the authorization queue, or NoOne
    disabled,    \* user -> users.disabled (committed)
    share,       \* user -> writers that hold FOR SHARE on the row
    xlocked,     \* users whose row the removal holds FOR UPDATE
    rows,        \* committed personal rows
    purge,       \* rows the removal's DELETE has selected, removed at commit
    early,       \* writers whose row committed before the fence (mutant)
    aborts,      \* removal rollbacks so far
    runCancelled,\* the removal has cancelled the target's live runs
    lateStore    \* the run committed a message after the removal committed

coreVars == <<pc, queue, disabled, share, xlocked, rows, purge, early, aborts,
          runCancelled, lateStore>>

\* ADR 0014 amendment 1: the durable run row is separate from content.
\* Two independent callers may observe running; only one guarded UPDATE wins.
VARIABLES terminalCount, terminalPayload, terminalCaller
terminalVars == <<terminalCount, terminalPayload, terminalCaller>>
vars == <<coreVars, terminalVars>>
Callers == TerminalCallers
ASSUME Callers \subseteq {"finish", "recovery"} /\ Callers # {}
StatusFields == {"status", "finished_at", "updated_at", "failure_category"}

AllRows == [user : Users, by : Writers]

CoreTypeOK ==
    /\ pc \in [Actors -> {"idle", "running"} \cup InFlight \cup WriterFinal
                         \cup RemovalStates]
    /\ queue \in Actors \cup {NoOne}
    /\ disabled \in [Users -> BOOLEAN]
    /\ share \in [Users -> SUBSET Writers]
    /\ xlocked \subseteq Users
    /\ rows \subseteq AllRows
    /\ purge \subseteq AllRows
    /\ early \subseteq Writers
    /\ aborts \in 0..MaxRemovalAborts
    /\ runCancelled \in BOOLEAN
    /\ lateStore \in BOOLEAN

CoreInit ==
    /\ pc = [a \in Actors |-> IF a = Run THEN "running" ELSE "idle"]
    /\ queue = NoOne
    /\ disabled = [u \in Users |-> FALSE]
    /\ share = [u \in Users |-> {}]
    /\ xlocked = {}
    /\ rows = {}
    /\ purge = {}
    /\ early = {}
    /\ aborts = 0
    /\ runCancelled = FALSE
    /\ lateStore = FALSE

\* A writer that ends its transaction leaves the queue if it holds it.
Release(a) == queue' = IF queue = a THEN NoOne ELSE queue

-----------------------------------------------------------------------------
\* Personal-data writes (stars, saved searches, notifications, PATs, OAuth
\* consents, share links, invites, credentials, assistant settings,
\* conversations and messages). Each starts at most once.

\* The first step of the path that the rules select.
FirstStep(a) ==
    CASE ~WriteInFenceTx -> "fence"
      [] ~WriteTakesShareLock \/ ~CheckUnderLock -> "check"
      [] OTHER -> "fence"

\* A queued write enters the queue before its first SQL statement.
\* Mutant QueuedLockInsideQueue = FALSE: it locks first, then enters.
StartStep(a) ==
    IF a \in QueuedWriters /\ QueuedLockInsideQueue THEN "queue" ELSE FirstStep(a)

\* After FOR SHARE: a write that must still enter the queue waits for it.
\* Mutant UnqueuedStaysOutOfQueue = FALSE: an unqueued write calls into
\* the queue (an authorization transaction) while it holds FOR SHARE.
NeedsQueue(a) == a \in QueuedWriters \/ ~UnqueuedStaysOutOfQueue
AfterLock(a) == IF NeedsQueue(a) /\ queue # a THEN "queue" ELSE "locked"

WriteStart(a) ==
    /\ a \in TargetWrites \cup OtherWrites
    /\ pc[a] = "idle"
    /\ pc' = [pc EXCEPT ![a] = StartStep(a)]
    \* Mutant WriteInFenceTx = FALSE: the row commits on its own first.
    /\ rows' = IF WriteInFenceTx THEN rows ELSE rows \cup {Row(a)}
    /\ early' = IF WriteInFenceTx THEN early ELSE early \cup {a}
    /\ UNCHANGED <<queue, disabled, share, xlocked, purge, aborts, runCancelled,
                   lateStore>>

\* The run decides to store its reply. It does not look at runCancelled:
\* cancellation is asynchronous, so a run can reach its store after it.
RunStore ==
    /\ pc[Run] = "running"
    /\ pc' = [pc EXCEPT ![Run] = IF RunStoresThroughFence THEN StartStep(Run)
                                  ELSE "nolock"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* The run ends on its own. Not fair: a run may stream forever.
RunFinish ==
    /\ pc[Run] = "running"
    /\ pc' = [pc EXCEPT ![Run] = "done"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* The run sees the cancellation (AbortController) and stops.
RunStop ==
    /\ pc[Run] = "running"
    /\ runCancelled
    /\ pc' = [pc EXCEPT ![Run] = "cancelled"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* The write's turn in the authorization queue comes: the queue is free.
\* It then runs its first statement, or writes if it holds FOR SHARE.
Enter(a) ==
    /\ pc[a] = "queue"
    /\ queue = NoOne
    /\ queue' = a
    /\ pc' = [pc EXCEPT ![a] =
                IF a \in share[Owner(a)] THEN "locked" ELSE FirstStep(a)]
    /\ UNCHANGED <<disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* Mutants only: a plain read of users.disabled, with no lock.
Check(a) ==
    /\ pc[a] = "check"
    /\ pc' = [pc EXCEPT ![a] =
                IF disabled[Owner(a)] THEN "refused"
                ELSE IF WriteTakesShareLock THEN "relock" ELSE "nolock"]
    /\ IF disabled[Owner(a)] THEN Release(a) ELSE UNCHANGED queue
    /\ UNCHANGED <<disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* Mutant CheckUnderLock = FALSE: FOR SHARE after the check, no new check.
Relock(a) ==
    /\ pc[a] = "relock"
    /\ Owner(a) \notin xlocked
    /\ share' = [share EXCEPT ![Owner(a)] = @ \cup {a}]
    /\ pc' = [pc EXCEPT ![a] = AfterLock(a)]
    /\ UNCHANGED <<queue, disabled, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE.
\* It waits while the removal holds FOR UPDATE, then reads the committed
\* row. No row: the write is refused (401) and its transaction ends.
Fence(a) ==
    /\ pc[a] = "fence"
    /\ Owner(a) \notin xlocked
    /\ IF disabled[Owner(a)]
         THEN /\ pc' = [pc EXCEPT ![a] = "refused"]
              /\ share' = share
              /\ Release(a)
         ELSE IF a \in early
              THEN /\ pc' = [pc EXCEPT ![a] = "done"]
                   /\ share' = share
                   /\ Release(a)
              ELSE /\ pc' = [pc EXCEPT ![a] = AfterLock(a)]
                   /\ share' = [share EXCEPT ![Owner(a)] = @ \cup {a}]
                   /\ UNCHANGED queue
    /\ UNCHANGED <<disabled, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* INSERT or UPDATE of the personal row, not yet committed.
Write(a) ==
    /\ pc[a] \in {"locked", "nolock"}
    /\ pc' = [pc EXCEPT ![a] = "wrote"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

Commit(a) ==
    /\ pc[a] = "wrote"
    /\ rows' = rows \cup {Row(a)}
    /\ share' = [share EXCEPT ![Owner(a)] = @ \ {a}]
    /\ pc' = [pc EXCEPT ![a] = "done"]
    /\ Release(a)
    /\ lateStore' = (lateStore \/ (a = Run /\ disabled["target"]))
    /\ UNCHANGED <<disabled, xlocked, purge, early, aborts, runCancelled>>

\* The write's transaction fails and rolls back. A write that waits for a
\* lock or for the queue cannot fail: it waits.
Abort(a) ==
    /\ pc[a] \in {"locked", "nolock", "wrote"}
    /\ share' = [share EXCEPT ![Owner(a)] = @ \ {a}]
    /\ pc' = [pc EXCEPT ![a] = "aborted"]
    /\ Release(a)
    /\ UNCHANGED <<disabled, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

-----------------------------------------------------------------------------
\* The removal of the target: one queued transaction, then run cancellation.

RemovalStart ==
    /\ pc[Removal] = "idle"
    /\ pc' = [pc EXCEPT ![Removal] = "queue"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* The removal's turn in the authorization queue comes.
RemovalEnter ==
    /\ pc[Removal] = "queue"
    /\ queue = NoOne
    /\ queue' = Removal
    /\ pc' = [pc EXCEPT ![Removal] = "begin"]
    /\ UNCHANGED <<disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

\* Post-queue admission follows SQL BEGIN and the advisory lock (store.ts:130-138).
\* RemovalBegin admits; its mutant selects DELETE rows before FOR UPDATE.
\* store.ts:138 can reject the initiating credential before removeUserWrites.
RemovalRefuse ==
    /\ pc[Removal] = "begin"
    /\ queue' = NoOne
    /\ pc' = [pc EXCEPT ![Removal] = "refused"]
    /\ UNCHANGED <<disabled, share, xlocked, rows, purge, early, aborts,
                   runCancelled, lateStore>>

RemovalBegin ==
    /\ pc[Removal] = "begin"
    /\ purge' = IF RemovalLocksFirst THEN {} ELSE RowsOf("target", rows)
    /\ pc' = [pc EXCEPT ![Removal] = "lock"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, early, aborts,
                   runCancelled, lateStore>>

\* SELECT ... FROM users WHERE id = $1 FOR UPDATE. It waits for every
\* FOR SHARE holder, while it holds the queue. The protocol's DELETEs
\* follow the lock, so they select every target row committed by then.
RemovalLock ==
    /\ pc[Removal] = "lock"
    /\ \A u \in LockSet : share[u] = {}
    /\ xlocked' = LockSet
    /\ purge' = IF RemovalLocksFirst THEN RowsOf("target", rows) ELSE purge
    /\ pc' = [pc EXCEPT ![Removal] = "locked"]
    /\ UNCHANGED <<queue, disabled, share, rows, early, aborts, runCancelled,
                   lateStore>>

\* DeleteUser through the kernel, tombstone, DELETEs, COMMIT. The removal
\* leaves the queue; the run cancellation is a synchronous afterCommit action.
RemovalCommit ==
    /\ pc[Removal] = "locked"
    /\ disabled' = [disabled EXCEPT !["target"] = TRUE]
    /\ rows' = rows \ purge
    /\ purge' = {}
    /\ xlocked' = {}
    /\ queue' = NoOne
    /\ pc' = [pc EXCEPT ![Removal] = "cancel"]
    /\ UNCHANGED <<share, early, aborts, runCancelled, lateStore>>

\* The removal transaction fails, rolls back, leaves the queue, and the
\* caller retries: a new authorization transaction.
RemovalAbort ==
    /\ pc[Removal] = "locked"
    /\ aborts < MaxRemovalAborts
    /\ purge' = {}
    /\ xlocked' = {}
    /\ queue' = NoOne
    /\ aborts' = aborts + 1
    /\ pc' = [pc EXCEPT ![Removal] = "queue"]
    /\ UNCHANGED <<disabled, share, rows, early, runCancelled, lateStore>>

\* After the commit: cancel the target's live assistant runs.
RemovalCancelRuns ==
    /\ pc[Removal] = "cancel"
    /\ runCancelled' = TRUE
    /\ pc' = [pc EXCEPT ![Removal] = "done"]
    /\ UNCHANGED <<queue, disabled, share, xlocked, rows, purge, early, aborts,
                   lateStore>>

\* Every actor has finished: stutter, so TLC does not report a deadlock.
Finished ==
    /\ \A a \in Writers : pc[a] \in WriterFinal
    /\ pc[Removal] \in {"done", "refused"}
    /\ UNCHANGED coreVars

WriterStep(a) ==
    Enter(a) \/ Check(a) \/ Relock(a) \/ Fence(a) \/ Write(a) \/ Commit(a)
    \/ Abort(a)

CoreNext ==
    \/ \E a \in Writers : WriteStart(a) \/ WriterStep(a)
    \/ RunStore \/ RunFinish \/ RunStop
    \/ RemovalStart \/ RemovalEnter \/ RemovalRefuse \/ RemovalBegin \/ RemovalLock
    \/ RemovalCommit \/ RemovalAbort \/ RemovalCancelRuns
    \/ Finished

\* Begun steps progress; starts, run completion and aborts are not forced.
\* Weak fairness on a lock or queue step stands for PostgreSQL's lock queue
\* and the FIFO promise chain. Each actor enters the queue a bounded number
\* of times, so weak fairness cannot starve a waiter.
Fairness ==
    /\ \A a \in Writers :
         /\ WF_vars(Enter(a) /\ UNCHANGED terminalVars)
         /\ WF_vars(Check(a) /\ UNCHANGED terminalVars)
         /\ WF_vars(Relock(a) /\ UNCHANGED terminalVars)
         /\ WF_vars(Fence(a) /\ UNCHANGED terminalVars)
         /\ WF_vars(Write(a) /\ UNCHANGED terminalVars)
         /\ WF_vars(Commit(a) /\ UNCHANGED terminalVars)
    /\ WF_vars(RunStop /\ UNCHANGED terminalVars)
    /\ WF_vars(RemovalEnter /\ UNCHANGED terminalVars)
    /\ WF_vars(RemovalBegin /\ UNCHANGED terminalVars)
    /\ WF_vars(RemovalLock /\ UNCHANGED terminalVars)
    /\ WF_vars(RemovalCommit /\ UNCHANGED terminalVars)
    /\ WF_vars(RemovalCancelRuns /\ UNCHANGED terminalVars)

TypeOK == CoreTypeOK
    /\ terminalCount \in 0..2
    /\ terminalPayload \subseteq StatusFields \cup {"text"}
    /\ terminalCaller \in [Callers -> {"idle", "ready", "done"}]
Init == CoreInit
    /\ terminalCount = 0
    /\ terminalPayload = {}
    /\ terminalCaller = [c \in Callers |-> "idle"]

\* Recovery represents an orphan after the old execution stops. It never
\* resumes inference. Both callers can have read the same running row.
PrepareTerminal(c) ==
    /\ pc[Run] \in WriterFinal
    /\ terminalCaller[c] = "idle"
    /\ terminalCount = 0
    /\ TerminalUpdateAllowed
    /\ terminalCaller' = [terminalCaller EXCEPT ![c] = "ready"]
    /\ UNCHANGED <<coreVars, terminalCount, terminalPayload>>

CommitTerminal(c) ==
    /\ terminalCaller[c] = "ready"
    /\ terminalCaller' = [terminalCaller EXCEPT ![c] = "done"]
    /\ IF terminalCount = 0 \/ ~TerminalCompareAndSet
         THEN /\ terminalCount' = terminalCount + 1
              /\ terminalPayload' = StatusFields \cup
                    (IF TerminalWritesOnlyStatus THEN {} ELSE {"text"})
              /\ rows' = IF c = "recovery" /\ ~RecoveryWritesOnlyStatus
                          THEN rows \cup {Row(Run)} ELSE rows
              /\ lateStore' = (lateStore \/
                    (c = "recovery" /\ ~RecoveryWritesOnlyStatus /\ disabled["target"]))
         ELSE /\ UNCHANGED <<terminalCount, terminalPayload, rows, lateStore>>
    /\ UNCHANGED <<pc, queue, disabled, share, xlocked, purge, early, aborts, runCancelled>>

Next == (CoreNext /\ UNCHANGED terminalVars)
        \/ (\E c \in Callers : PrepareTerminal(c) \/ CommitTerminal(c))
TerminalStatusOnly == terminalPayload \subseteq StatusFields
AtMostOneTerminalUpdate == terminalCount <= 1
RemovedRunEventuallyTerminal == disabled["target"] ~> terminalCount = 1

Spec == Init /\ [][Next]_vars /\ Fairness
    /\ (\A c \in Callers : WF_vars(PrepareTerminal(c)) /\ WF_vars(CommitTerminal(c)))

-----------------------------------------------------------------------------
\* Properties.

WriteFinished(a) == pc[a] \notin InFlight

\* a waits for b: for the queue that b holds, for the FOR UPDATE that the
\* removal holds, or (the removal) for the FOR SHARE that b holds.
WaitsFor(a, b) ==
    \/ /\ pc[a] = "queue"
       /\ queue = b
    \/ /\ a \in Writers
       /\ b = Removal
       /\ pc[a] \in {"fence", "relock"}
       /\ Owner(a) \in xlocked
    \/ /\ a = Removal
       /\ pc[a] = "lock"
       /\ \E u \in LockSet : b \in share[u]

\* No cycle of waits: no nonempty set of actors where each waits for one
\* in the set.
NoDeadlock ==
    ~\E s \in SUBSET Actors :
        s # {} /\ \A a \in s : \E b \in s : WaitsFor(a, b)

\* Once the removal has committed and no write of the target is in flight,
\* no personal row of the target exists.
NoPersonalRowAfterRemoval ==
    (disabled["target"] /\ \A a \in Writers : Owner(a) = "target" => WriteFinished(a))
        => RowsOf("target", rows) = {}

\* A refused write leaves no row.
RefusedWritesWriteNothing ==
    \A a \in Writers : pc[a] = "refused" => \A r \in rows : r.by # a

\* The run commits no message after the removal has committed.
NoRunStoresAfterRemoval == ~lateStore

\* An unqueued write of the other user never waits on the removal. A
\* queued one may wait for the queue, as for any authorization transaction.
UnqueuedOtherNotBlocked ==
    \A a \in OtherWrites \ QueuedWriters : ~WaitsFor(a, Removal)

\* A started removal commits and cancels, or refuses before domain work.
RemovalCompletes == pc[Removal] # "idle" ~> pc[Removal] \in {"done", "refused"}

\* Every begun write finishes: committed, refused or rolled back. This
\* includes a write that waits for the queue.
WritesFinish == \A a \in Writers : (pc[a] \in InFlight) ~> (pc[a] \in WriterFinal)

\* After the removal, the target's live run stops.
RunStopsAfterRemoval == runCancelled ~> pc[Run] \in WriterFinal
=============================================================================
