-------------------------- MODULE AssistantRuntime --------------------------
EXTENDS Naturals, Sequences

CONSTANTS MaxChanges, MaxSteps, MaxColdReads,
          AskMs, AgentMs, IdleMs, ShutdownMs, TerminalWriteMs,
          CursorChecksBeforeSend, ToolChecksBeforeCall, FreezeProvider,
          SingleTerminalEvent, EmitTerminalEvent, AnswerShutdown,
          CacheChecksRevision, ColdReadsNotify, AbortUnsettled,
          ShutdownTracksUnsettled, EndStepsBeforeTerminal, RegistrationChecksRevision,
          TimeoutSettles, TimeoutEvicts, TimeoutKeepsAbort, ShutdownChecksStorage,
          RejectionMarksStorageFailure, RequireTerminalRowMatch

Policies == {"off", "cursor", "bedrock-a", "bedrock-b"}
Provider(p) == IF p \in {"bedrock-a", "bedrock-b"} THEN "bedrock" ELSE p
WriteIds == 1..MaxChanges
ReadIds == 1..MaxColdReads
VARIABLES db, cache, run, writes, reads, observed
vars == <<db, cache, run, writes, reads, observed>>

EmptyWrite == [phase |-> "idle", policy |-> "off", target |-> "off",
               pending |-> FALSE, affected |-> FALSE]
EmptyRead == [phase |-> "idle", policy |-> "off", revision |-> 0]
Registered == run.phase \notin {"idle", "admitting"}
Executing == run.phase \in {"setup", "model", "checkpoint", "tool-ready", "tool"}
SignalAborted == run.aborted \/ run.deadline
Adopts(revision) == cache.policy = "empty" \/ ~CacheChecksRevision
                     \/ revision > cache.revision
AbortFor(p) == run.aborted \/
    (Registered /\ (IF AbortUnsettled THEN ~run.done ELSE run.status = "running")
     /\ Provider(run.selected) # Provider(p))

Init ==
    /\ db \in [policy : Policies, revision : {0}]
    /\ cache \in {[policy |-> db.policy, revision |-> 0],
                  [policy |-> "empty", revision |-> 0]}
    /\ run = [phase |-> "idle", selected |-> "off", selectedRevision |-> 0, aborted |-> FALSE,
              deadline |-> FALSE, steps |-> 0, callback |-> "none",
              status |-> "running", outcome |-> "none", terminal |-> <<>>,
              done |-> FALSE, quiesced |-> FALSE, storageFailed |-> FALSE,
              inRegistry |-> FALSE, timeoutSteps |-> 0, persisted |-> FALSE]
    /\ writes = [i \in WriteIds |-> EmptyWrite]
    /\ reads = [i \in ReadIds |-> EmptyRead]
    /\ observed = [policy |-> db.policy, revision |-> 0,
                    lateStep |-> FALSE, switched |-> FALSE,
                    earlyShutdown |-> FALSE, failedShutdown |-> FALSE]

\* queryOne SELECT can take a snapshot before a PUT and return after it.
ColdReadStart(i) ==
    /\ cache.policy = "empty" /\ reads[i].phase = "idle"
    /\ reads' = [reads EXCEPT ![i] = [phase |-> "pending",
                         policy |-> db.policy, revision |-> db.revision]]
    /\ UNCHANGED <<db, cache, run, writes, observed>>

\* Both SELECT and UPDATE replies pass through revision-ordered adopt.
\* Completed request locals are discarded; no later action reads them.
ColdReadReturn(i) ==
    /\ reads[i].phase = "pending"
    /\ cache' = IF Adopts(reads[i].revision)
          THEN [policy |-> reads[i].policy, revision |-> reads[i].revision]
          ELSE cache
    /\ run' = IF Adopts(reads[i].revision) /\ ColdReadsNotify
          THEN [run EXCEPT !.aborted = AbortFor(reads[i].policy)] ELSE run
    /\ reads' = [reads EXCEPT ![i] = [EmptyRead EXCEPT !.phase = "done"]]
    /\ observed' = [observed EXCEPT
          !.policy = IF reads[i].revision >= observed.revision THEN reads[i].policy ELSE @,
          !.revision = IF reads[i].revision > @ THEN reads[i].revision ELSE @]
    /\ UNCHANGED <<db, writes>>

ReadAdmission ==
    /\ run.phase = "idle" /\ cache.policy \in Policies \ {"off"}
    /\ run' = [run EXCEPT !.phase = "admitting", !.selected = cache.policy,
                         !.selectedRevision = cache.revision]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* prepareRun's registry insertion and cachedPolicy check do not yield.
Register ==
    /\ run.phase = "admitting"
    /\ run' = [run EXCEPT !.phase = "setup", !.inRegistry = TRUE,
                    !.aborted = (IF RegistrationChecksRevision
                         THEN run.selectedRevision # cache.revision
                         ELSE Provider(run.selected) # Provider(cache.policy))]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* Postgres serializes UPDATEs on one row, but separate connections may deliver
\* RETURNING results in another order. The revision identifies each saved row.
StorePolicy(p) ==
    /\ db.revision < MaxChanges
    /\ LET i == db.revision + 1 IN
       /\ db' = [policy |-> p, revision |-> i]
       /\ writes' = [writes EXCEPT ![i] = [phase |-> "stored", policy |-> p,
                         target |-> "off", pending |-> FALSE, affected |-> FALSE]]
    /\ UNCHANGED <<cache, run, reads, observed>>

PublishPolicy(i) ==
    /\ writes[i].phase = "stored"
    /\ cache' = IF Adopts(i)
          THEN [policy |-> writes[i].policy, revision |-> i] ELSE cache
    /\ writes' = [writes EXCEPT ![i].phase = "published",
          ![i].target = IF Adopts(i) THEN writes[i].policy ELSE cache.policy]
    /\ run' = IF Adopts(i) THEN [run EXCEPT !.aborted = AbortFor(writes[i].policy)]
                            ELSE run
    /\ observed' = [observed EXCEPT
          !.policy = IF i >= observed.revision THEN writes[i].policy ELSE @,
          !.revision = IF i > @ THEN i ELSE @]
    /\ UNCHANGED <<db, reads>>

Stop ==
    /\ Registered /\ run.status = "running" /\ ~run.aborted
    /\ run' = [run EXCEPT !.aborted = TRUE]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* Total or idle expiry while executeAssistantRuntime is alive. After its
\* return, finally clears both timers, before terminal persistence starts.
Deadline ==
    /\ Executing /\ ~run.deadline
    /\ run' = [run EXCEPT !.deadline = TRUE]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

ModelStep ==
    /\ run.phase = "setup" /\ run.steps < MaxSteps
    /\ (~SignalAborted \/
          (Provider(run.selected) = "cursor" /\ ~CursorChecksBeforeSend))
    /\ run' = [run EXCEPT !.phase = "model", !.steps = @ + 1]
    /\ observed' = [observed EXCEPT
         !.lateStep = (@ \/ observed.policy = "off" \/ SignalAborted),
         !.switched = (@ \/ (~FreezeProvider /\ cache.policy # run.selected))]
    /\ UNCHANGED <<db, cache, writes, reads>>

ModelReply ==
    /\ run.phase = "model" /\ ~SignalAborted
    /\ \E nextPhase \in (IF Provider(run.selected) = "cursor"
                           THEN {"reply-ready"} ELSE {"checkpoint", "reply-ready"}) :
          run' = [run EXCEPT !.phase = nextPhase]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

Checkpoint ==
    /\ run.phase = "checkpoint" /\ ~SignalAborted
    /\ run' = [run EXCEPT !.phase = "tool-ready"]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

ToolStep ==
    /\ run.phase = "tool-ready" /\ run.steps < MaxSteps
    /\ (~SignalAborted \/ ~ToolChecksBeforeCall)
    /\ run' = [run EXCEPT !.phase = "tool", !.steps = @ + 1]
    /\ observed' = [observed EXCEPT
         !.lateStep = (@ \/ observed.policy = "off" \/ SignalAborted)]
    /\ UNCHANGED <<db, cache, writes, reads>>

ToolReply ==
    /\ run.phase = "tool" /\ ~SignalAborted
    /\ \E nextPhase \in {"setup", "checkpoint"} :
          run' = [run EXCEPT !.phase = nextPhase]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* The SDK can queue a custom-tool callback before cancellation and deliver it
\* later. It reaches the SAME guarded handle, including after run settlement.
CursorCallbackQueued ==
    /\ run.phase = "model" /\ Provider(run.selected) = "cursor"
    /\ run.callback = "none"
    /\ run' = [run EXCEPT !.callback = "queued"]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

CursorCallbackStart ==
    /\ run.callback = "queued" /\ run.steps < MaxSteps
    /\ (~SignalAborted \/ ~ToolChecksBeforeCall)
    /\ run' = [run EXCEPT !.callback = "called", !.steps = @ + 1]
    /\ observed' = [observed EXCEPT
         !.lateStep = (@ \/ observed.policy = "off" \/ SignalAborted)]
    /\ UNCHANGED <<db, cache, writes, reads>>

\* executeRun checks the outer abort, then endSteps aborts and resolves
\* quiesced in the same tick, before any terminal IO.
BeginComplete ==
    /\ run.phase = "reply-ready"
    /\ run' = [run EXCEPT !.phase = "saving-message",
                    !.outcome = IF run.aborted THEN "stopped" ELSE "complete",
                    !.quiesced = TRUE, !.aborted = (@ \/ EndStepsBeforeTerminal)]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

BeginCancel ==
    /\ Executing /\ SignalAborted
    /\ run' = [run EXCEPT !.phase = "saving-message",
                    !.outcome = IF run.aborted THEN "stopped" ELSE "error",
                    !.quiesced = TRUE, !.aborted = (@ \/ EndStepsBeforeTerminal)]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

BeginError ==
    /\ Executing
    /\ run' = [run EXCEPT !.phase = "saving-terminal", !.status = "error",
                          !.outcome = "error",
                          !.quiesced = TRUE, !.aborted = (@ \/ EndStepsBeforeTerminal)]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* The message save can reject into finishError. A successful save sets
\* status BEFORE the second await, dbFinishRun. Stop/Off may run at either await.
MessageSaved ==
    /\ run.phase = "saving-message"
    /\ run' = [run EXCEPT !.phase = "saving-terminal", !.status = run.outcome]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

SaveFailed ==
    /\ run.phase \in {"saving-message", "saving-terminal"}
    /\ run.outcome # "error"
    /\ run' = [run EXCEPT !.phase = "saving-terminal",
                          !.status = "error", !.outcome = "error",
                          !.aborted = (@ \/ EndStepsBeforeTerminal)]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* A successful terminal save reaches emit and settle. Subscriber callbacks
\* are assumed not to throw. Non-timeout rejection is a distinct action below.
TerminalSaved ==
    /\ run.phase = "saving-terminal"
    /\ run' = [run EXCEPT !.phase = "terminal", !.done = TRUE, !.persisted = TRUE,
         !.terminal = IF EmitTerminalEvent THEN Append(@, run.outcome) ELSE @]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* finishError abandons every rejected terminal save, including non-57014.
\* The former missing failure flag remains a single-binding mutant.
TerminalSaveRejected ==
    /\ run.phase = "saving-terminal" /\ run.outcome = "error"
    /\ run' = [run EXCEPT !.phase = "terminal", !.done = TRUE,
          !.storageFailed = RejectionMarksStorageFailure,
          !.inRegistry = ~RejectionMarksStorageFailure, !.timeoutSteps = run.steps,
          !.terminal = IF EmitTerminalEvent THEN Append(@, "error") ELSE @]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* A resolved UPDATE that matches no row is not a confirmed terminal save.
TerminalUpdateMissed ==
    /\ run.phase = "saving-terminal"
    /\ run' = [run EXCEPT !.phase = "terminal", !.done = TRUE,
          !.status = IF RequireTerminalRowMatch THEN "error" ELSE @,
          !.outcome = IF RequireTerminalRowMatch THEN "error" ELSE @,
          !.storageFailed = RequireTerminalRowMatch,
          !.inRegistry = ~RequireTerminalRowMatch, !.timeoutSteps = run.steps,
          !.terminal = IF EmitTerminalEvent THEN
              Append(@, IF RequireTerminalRowMatch THEN "error" ELSE run.outcome) ELSE @]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* PostgreSQL 57014 reaches abandonTerminalSave after rollback. Emission,
\* settlement, and registry removal occur without an await between them.
TerminalWriteTimeout ==
    /\ run.phase \in {"saving-message", "saving-terminal"}
    /\ run' = [run EXCEPT !.phase = "terminal", !.status = "error",
          !.outcome = "error", !.storageFailed = TRUE, !.done = TimeoutSettles,
          !.inRegistry = ~TimeoutEvicts, !.timeoutSteps = run.steps,
          !.aborted = IF TimeoutKeepsAbort THEN @ ELSE FALSE,
          !.terminal = IF EmitTerminalEvent THEN Append(@, "error") ELSE @]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

DuplicateTerminal ==
    /\ ~SingleTerminalEvent /\ run.phase = "terminal" /\ Len(run.terminal) = 1
    /\ run' = [run EXCEPT !.terminal = Append(@, "error")]
    /\ UNCHANGED <<db, cache, writes, reads, observed>>

\* The policy returned by adopt can be newer than this PUT's stored row.
\* Shutdown now captures every unresolved done promise of another runtime.
ShutdownSnapshot(i) ==
    /\ writes[i].phase = "published"
    /\ LET other == Registered /\ run.inRegistry /\ Provider(run.selected) # Provider(writes[i].target)
       IN writes' = [writes EXCEPT ![i].phase = "waiting",
           ![i].pending = (other /\ (IF ShutdownTracksUnsettled
                                      THEN ~run.done ELSE run.status = "running")),
           ![i].affected = (other /\ ~run.done)]
    /\ UNCHANGED <<db, cache, run, reads, observed>>

ShutdownSuccess(i) ==
    /\ AnswerShutdown /\ writes[i].phase = "waiting"
    /\ (~writes[i].pending \/ (run.done /\ (~ShutdownChecksStorage \/ ~run.storageFailed)))
    /\ writes' = [writes EXCEPT ![i] = [EmptyWrite EXCEPT !.phase = "settled"]]
    /\ observed' = [observed EXCEPT
          !.earlyShutdown = (@ \/ (writes[i].affected /\ ~run.done)),
          !.failedShutdown = (@ \/ (writes[i].pending /\ ~run.persisted))]
    /\ UNCHANGED <<db, cache, run, reads>>

ShutdownTimeout(i) ==
    /\ AnswerShutdown /\ writes[i].phase = "waiting"
    /\ writes' = [writes EXCEPT ![i] = [EmptyWrite EXCEPT !.phase = "503"]]
    /\ UNCHANGED <<db, cache, run, reads, observed>>

Next == ReadAdmission \/ Register \/ Stop \/ Deadline \/ ModelStep \/ ModelReply
    \/ Checkpoint \/ ToolStep \/ ToolReply \/ CursorCallbackQueued \/ CursorCallbackStart
    \/ BeginComplete \/ BeginCancel \/ BeginError \/ MessageSaved \/ SaveFailed
    \/ TerminalSaved \/ TerminalSaveRejected \/ TerminalUpdateMissed
    \/ TerminalWriteTimeout \/ DuplicateTerminal
    \/ (\E p \in Policies : StorePolicy(p))
    \/ (\E i \in ReadIds : ColdReadStart(i) \/ ColdReadReturn(i))
    \/ (\E i \in WriteIds : PublishPolicy(i) \/ ShutdownSnapshot(i)
                             \/ ShutdownSuccess(i) \/ ShutdownTimeout(i))

TypeOK ==
    /\ db \in [policy : Policies, revision : 0..MaxChanges]
    /\ cache \in [policy : Policies \cup {"empty"}, revision : 0..MaxChanges]
    /\ run.phase \in {"idle", "admitting", "setup", "model", "checkpoint",
                       "tool-ready", "tool", "reply-ready", "saving-message",
                       "saving-terminal", "terminal"}
    /\ run.selectedRevision \in 0..MaxChanges
    /\ run.selected \in Policies /\ run.aborted \in BOOLEAN /\ run.deadline \in BOOLEAN
    /\ run.steps \in 0..MaxSteps /\ run.callback \in {"none", "queued", "called"}
    /\ run.status \in {"running", "complete", "stopped", "error"}
    /\ run.outcome \in {"none", "complete", "stopped", "error"}
    /\ run.terminal \in Seq({"complete", "stopped", "error"}) /\ Len(run.terminal) <= 2
    /\ run.done \in BOOLEAN /\ run.quiesced \in BOOLEAN
    /\ run.storageFailed \in BOOLEAN /\ run.inRegistry \in BOOLEAN
    /\ run.timeoutSteps \in 0..MaxSteps /\ run.persisted \in BOOLEAN
    /\ writes \in [WriteIds -> [phase : {"idle", "stored", "published", "waiting", "settled", "503"},
                     policy : Policies, target : Policies,
                     pending : BOOLEAN, affected : BOOLEAN]]
    /\ reads \in [ReadIds -> [phase : {"idle", "pending", "done"},
                     policy : Policies, revision : 0..MaxChanges]]
    /\ observed \in [policy : Policies, revision : 0..MaxChanges,
                  lateStep : BOOLEAN, switched : BOOLEAN, earlyShutdown : BOOLEAN, failedShutdown : BOOLEAN]
    /\ AskMs > 0 /\ AgentMs > 0 /\ IdleMs > 0 /\ ShutdownMs > 0 /\ TerminalWriteMs > 0

NoStepAfterOffOrAbort == ~observed.lateStep
NoProviderOrModelSwitch == ~observed.switched
AtMostOneTerminalEvent == Len(run.terminal) <= 1
EveryAdmittedRunTerminates == Registered ~> Len(run.terminal) = 1
ShutdownAnswers == \A i \in WriteIds : writes[i].phase = "waiting" ~>
                                          writes[i].phase \in {"settled", "503"}
ShutdownWaitsForTerminal == ~observed.earlyShutdown
TimeoutSettlesOnce == run.storageFailed =>
    (run.done /\ run.quiesced /\ run.status = "error" /\ Len(run.terminal) = 1)
TimeoutEvictsRun == run.storageFailed => ~run.inRegistry
NoStepAfterTerminalTimeout == run.storageFailed => run.steps = run.timeoutSteps
ShutdownRejectsFailedStorage == ~observed.failedShutdown
PolicyCacheDoesNotRegress == cache.revision >= observed.revision

Spec == Init /\ [][Next]_vars
    /\ WF_vars(Register) /\ WF_vars(Deadline) /\ WF_vars(BeginCancel)
    /\ WF_vars(BeginComplete)
    /\ WF_vars(MessageSaved \/ TerminalWriteTimeout)
    /\ WF_vars(TerminalSaved \/ TerminalWriteTimeout)
    /\ \A i \in WriteIds : WF_vars(ShutdownSuccess(i) \/ ShutdownTimeout(i))
=============================================================================
