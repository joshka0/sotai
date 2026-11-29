-------------------------- MODULE EmailProofFence --------------------------
\* ADR 0014 and ADR 0036. One account, one owner, one email writer, one local
\* disable, one removal. Refresh has two transactions separated by Graph I/O.
\* Tenant binding and pinned insertion each have one short transaction.
\* The original UserRemovalFence bounds and properties remain separate.
EXTENDS Naturals
CONSTANTS Kind, FenceEnabled, InitiallyDisabled
ASSUME Kind \in {"refresh", "tenant", "pinned"}

VARIABLES writer, removal, disabling, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh
vars == <<writer, removal, disabling, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>
Final == {"done", "refused"}
StageState(stage, step) ==
    [begin |-> [Queue |-> "beginQueue", Fence |-> "beginFence", Account |-> "beginAccount", Write |-> "beginWrite", Commit |-> "beginCommit"],
     publish |-> [Queue |-> "publishQueue", Fence |-> "publishFence", Account |-> "publishAccount", Write |-> "publishWrite", Commit |-> "publishCommit"]][stage][step]
WriterStates == {"idle", "beginQueue", "beginFence", "beginAccount", "beginWrite",
                 "beginCommit", "graph", "publishQueue", "publishFence",
                 "publishAccount", "publishWrite", "publishCommit"} \cup Final
TypeOK ==
    /\ writer \in WriterStates
    /\ removal \in {"idle", "queue", "user", "account", "commit", "done"}
    /\ disabling \in {"idle", "queue", "user", "commit", "done"}
    /\ queue \in {"none", "writer", "removal", "disable"}
    /\ userShare \in BOOLEAN
    /\ userUpdate \in {"none", "removal", "disable"}
    /\ accountLock \in {"none", "writer", "removal"}
    /\ disabled \in BOOLEAN /\ removed \in BOOLEAN /\ account \in BOOLEAN
    /\ proof \in BOOLEAN /\ generation \in 0..1 /\ captured \in 0..1
    /\ disabledWrite \in BOOLEAN /\ proofCommitted \in BOOLEAN
    /\ graphRead \in BOOLEAN /\ removalDuringRefresh \in BOOLEAN

Init ==
    /\ writer = "idle" /\ removal = "idle" /\ disabling = "idle"
    /\ queue = "none" /\ userShare = FALSE /\ userUpdate = "none"
    /\ accountLock = "none" /\ disabled = InitiallyDisabled /\ removed = FALSE
    /\ account = TRUE /\ proof = FALSE /\ generation = 0 /\ captured = 0
    /\ disabledWrite = FALSE /\ proofCommitted = FALSE
    /\ graphRead = FALSE /\ removalDuringRefresh = FALSE

Start ==
    /\ writer = "idle" /\ writer' = "beginQueue"
    /\ UNCHANGED <<removal, disabling, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

Enter(stage) ==
    /\ writer = StageState(stage, "Queue") /\ queue = "none"
    /\ queue' = "writer" /\ writer' = StageState(stage, "Fence")
    /\ UNCHANGED <<removal, disabling, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

\* withAccountWrite resolves the owner before this step. A missing account
\* refuses early. The helper's 401 maps to the same per-account refusal.
Fence(stage) ==
    /\ writer = StageState(stage, "Fence") /\ userUpdate = "none"
    /\ IF ~account \/ (FenceEnabled /\ disabled)
        THEN /\ writer' = "refused" /\ queue' = "none" /\ userShare' = FALSE
        ELSE /\ writer' = StageState(stage, "Account") /\ queue' = queue
             /\ userShare' = FenceEnabled
    /\ UNCHANGED <<removal, disabling, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

\* SELECT ... FOR UPDATE OF a follows the user fence. The actual callback
\* also rechecks the account owner against the owner that was fenced.
LockAccount(stage) ==
    /\ writer = StageState(stage, "Account") /\ accountLock = "none"
    /\ accountLock' = "writer" /\ writer' = StageState(stage, "Write")
    /\ UNCHANGED <<removal, disabling, queue, userShare, userUpdate,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

\* admitted checks KnownUser and absence of UserDeleted. Removal deletes
\* the account in its transaction; disable keeps KnownUser and the account.
\* Valid tenant, matching revision/generation and positive evidence are the
\* eligible case; other refusals only remove writes from this projection.
Write(stage) ==
    /\ writer = StageState(stage, "Write")
    /\ writer' = StageState(stage, "Commit")
    /\ UNCHANGED <<removal, disabling, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

Commit(stage) ==
    /\ writer = StageState(stage, "Commit")
    /\ writer' = IF stage = "begin" /\ Kind = "refresh" THEN "graph" ELSE "done"
    /\ generation' = IF stage = "begin" /\ Kind = "refresh" THEN 1 ELSE generation
    /\ captured' = IF stage = "begin" /\ Kind = "refresh" THEN 1 ELSE captured
    /\ proof' = IF Kind = "pinned" \/ stage = "publish" THEN TRUE ELSE proof
    /\ proofCommitted' = (proofCommitted \/ Kind = "pinned" \/ stage = "publish")
    /\ disabledWrite' = (disabledWrite \/ disabled)
    /\ queue' = "none" /\ userShare' = FALSE /\ accountLock' = "none"
    /\ UNCHANGED <<removal, disabling, userUpdate, disabled, removed, account,
          graphRead, removalDuringRefresh>>

Graph ==
    /\ writer = "graph" /\ writer' = "publishQueue" /\ graphRead' = TRUE
    /\ UNCHANGED <<removal, disabling, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, removalDuringRefresh>>

RemovalStart ==
    /\ removal = "idle" /\ removal' = "queue"
    /\ removalDuringRefresh' = (Kind = "refresh" /\ writer = "graph")
    /\ UNCHANGED <<writer, disabling, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead>>

RemovalEnter ==
    /\ removal = "queue" /\ queue = "none"
    /\ queue' = "removal" /\ removal' = "user"
    /\ UNCHANGED <<writer, disabling, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

RemovalUser ==
    /\ removal = "user" /\ ~userShare /\ userUpdate = "none"
    /\ userUpdate' = "removal" /\ removal' = "account"
    /\ UNCHANGED <<writer, disabling, queue, userShare, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

RemovalAccount ==
    /\ removal = "account" /\ accountLock = "none"
    /\ accountLock' = "removal" /\ removal' = "commit"
    /\ UNCHANGED <<writer, disabling, queue, userShare, userUpdate,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

\* DELETE accounts cascades account_email_proofs in the same transaction.
RemovalCommit ==
    /\ removal = "commit" /\ removal' = "done"
    /\ account' = FALSE /\ proof' = FALSE /\ removed' = TRUE /\ disabled' = TRUE
    /\ queue' = "none" /\ accountLock' = "none" /\ userUpdate' = "none"
    /\ UNCHANGED <<writer, disabling, userShare, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

DisableStart ==
    /\ disabling = "idle" /\ disabling' = "queue"
    /\ UNCHANGED <<writer, removal, queue, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>
DisableEnter ==
    /\ disabling = "queue" /\ queue = "none"
    /\ queue' = "disable" /\ disabling' = "user"
    /\ UNCHANGED <<writer, removal, userShare, userUpdate, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>
DisableUser ==
    /\ disabling = "user" /\ ~userShare /\ userUpdate = "none"
    /\ userUpdate' = "disable" /\ disabling' = "commit"
    /\ UNCHANGED <<writer, removal, queue, userShare, accountLock,
          disabled, removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>
DisableCommit ==
    /\ disabling = "commit" /\ disabling' = "done"
    /\ disabled' = TRUE /\ queue' = "none" /\ userUpdate' = "none"
    /\ UNCHANGED <<writer, removal, userShare, accountLock,
          removed, account, proof, generation, captured,
          disabledWrite, proofCommitted, graphRead, removalDuringRefresh>>

WriterStep == Start \/ Graph \/ (\E stage \in {"begin", "publish"} :
    Enter(stage) \/ Fence(stage) \/ LockAccount(stage) \/ Write(stage) \/ Commit(stage))
RemovalStep == RemovalEnter \/ RemovalUser \/ RemovalAccount \/ RemovalCommit
DisableStep == DisableEnter \/ DisableUser \/ DisableCommit
Finished == writer \in Final /\ removal = "done" /\ disabling = "done" /\ UNCHANGED vars
Next == WriterStep \/ RemovalStart \/ RemovalStep \/ DisableStart \/ DisableStep \/ Finished
Spec == Init /\ [][Next]_vars /\ WF_vars(WriterStep) /\ WF_vars(RemovalStep) /\ WF_vars(DisableStep)
NoDisabledWrite == ~disabledWrite
NoProofAfterRemoval == removed => ~proof
WriterFinishes == writer # "idle" ~> writer \in Final
RemovalFinishes == removal # "idle" ~> removal = "done"
DisableFinishes == disabling # "idle" ~> disabling = "done"
\* Negated reachability goals; witness configs expect these invariants RED.
NoRemovalDuringRefresh == ~(removalDuringRefresh /\ removed /\ graphRead /\ writer = "refused")
NoProofThenRemoval == ~(proofCommitted /\ removed)
=============================================================================
