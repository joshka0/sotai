----------------------------- MODULE ToolWrites -----------------------------
EXTENDS Naturals

CONSTANTS Scenario, WriteKind, CommitChecksAbort, AutocommitChecksAbort,
          AutocommitTracked, RoomSaveScoped, RoomPublishAfterCommit, ExecutionWaitsForWrites,
          RemovalWaitsBeforeTerminal, OffWaitsForSettlement,
          AskMs, AgentMs, IdleMs, ShutdownMs, TerminalWriteMs, RemovalMs

\* One open Agent run and one tool transaction. Existing runtime projections
\* retain their original bounds; this projection isolates COMMIT lifecycle.
Scenarios == {"all", "stop", "off", "removal"}
ToolPhases == {"idle", "working", "committing", "committed", "rolled-back"}
ReplyPhases == {"idle", "pending", "success", "503"}
VARIABLES run, tool, off, removal, observed
vars == <<run, tool, off, removal, observed>>

Init ==
    /\ run = [aborted |-> FALSE, terminal |-> FALSE, settled |-> FALSE,
              registered |-> TRUE, executionDone |-> FALSE, ending |-> FALSE, roomPublished |-> FALSE]
    /\ tool = "idle"
    /\ off = [policy |-> "bedrock", reply |-> "idle", snapshot |-> "none"]
    /\ removal = [phase |-> "idle", reply |-> "idle"]
    /\ observed = [lateStart |-> FALSE, lateCommit |-> FALSE,
                    earlySuccess |-> FALSE]

PendingCommit == tool = "committing"
ToolResolved == tool \in {"idle", "committed", "rolled-back"}

\* tools.ts and runtimeErrors.ts check and start without yielding.
ToolStart ==
    /\ tool = "idle" /\ ~run.aborted /\ ~run.terminal
    /\ tool' = "working"
    /\ run' = [run EXCEPT !.roomPublished =
          (@ \/ (WriteKind = "shared-room" /\ ~RoomPublishAfterCommit))]
    /\ UNCHANGED <<off, removal, observed>>

\* runWrites.ts checks the signal and starts/tracks a statement synchronously.
\* pool.ts sends direct autocommit queries through the same guard.
\* The historical missing autocommit guard remains a mandatory mutant.
\* At 5773fa5 a tool uses a private staged room transaction in this scope;
\* flushExplicit refuses tool requests. The old shared-owner escape remains
\* a RoomSaveScoped=FALSE mutant. Independent room autosaves are not tool writes.
\* The SQL reply, and possibly the durable commit, can arrive after abort.
CommitStart ==
    /\ tool = "working"
    /\ (~(IF WriteKind = "explicit" THEN CommitChecksAbort
              ELSE IF WriteKind = "autocommit" THEN AutocommitChecksAbort
              ELSE RoomSaveScoped) \/ ~run.aborted)
    /\ tool' = "committing"
    /\ observed' = [observed EXCEPT !.lateStart =
          (@ \/ run.aborted \/ run.terminal \/ off.policy = "off")]
    /\ UNCHANGED <<run, off, removal>>

CommitComplete ==
    /\ tool = "committing"
    /\ tool' = "committed"
    /\ observed' = [observed EXCEPT !.lateCommit = (@ \/ run.terminal)]
    /\ UNCHANGED <<run, off, removal>>

\* The committed snapshot reaches the room only after writePageContent's
\* transaction has returned, or its authorization afterCommit continuation.
RoomPublish ==
    /\ WriteKind = "shared-room" /\ tool = "committed" /\ ~run.roomPublished
    /\ run' = [run EXCEPT !.roomPublished = TRUE]
    /\ UNCHANGED <<tool, off, removal, observed>>

\* A prematurely published uncommitted edit can survive a refused flush
\* and reach a shared room retry outside the run's guard. The correct staged
\* path leaves no such edit. Autosaves of already committed data are outside
\* the logical tool write and do not enable this action.
RoomRetryStart ==
    /\ WriteKind = "shared-room" /\ run.roomPublished /\ run.aborted
    /\ tool \in {"working", "rolled-back"}
    /\ tool' = "committing"
    /\ observed' = [observed EXCEPT !.lateStart = TRUE]
    /\ UNCHANGED <<run, off, removal>>

\* A refused COMMIT throws into pool.ts:99 or authorization/store.ts:91.
Rollback ==
    /\ tool = "working" /\ run.aborted
    /\ tool' = "rolled-back"
    /\ UNCHANGED <<run, off, removal, observed>>

Stop ==
    /\ Scenario \in {"all", "stop"} /\ ~run.aborted /\ ~run.terminal
    /\ run' = [run EXCEPT !.aborted = TRUE]
    /\ UNCHANGED <<tool, off, removal, observed>>

\* Adapter return closes the run's signal before the new await in runs.ts.
\* A detached tool or audit INSERT may still be pending at this point.
ExecutionAbort ==
    /\ ~run.ending /\ ~run.executionDone
    /\ run' = [run EXCEPT !.ending = TRUE, !.aborted = TRUE]
    /\ UNCHANGED <<tool, off, removal, observed>>

\* RunWrites.settled waits for every started statement, including statements
\* of tools that already answered. A detached pre-COMMIT transaction may
\* remain working: its aborted scope prevents any future COMMIT.
ExecutionReturn ==
    /\ run.ending /\ ~run.executionDone
    /\ (~PendingCommit \/
          ~(IF WriteKind = "explicit" THEN ExecutionWaitsForWrites
            ELSE IF WriteKind = "autocommit" THEN AutocommitTracked
            ELSE RoomSaveScoped))
    /\ run' = [run EXCEPT !.executionDone = TRUE]
    /\ UNCHANGED <<tool, off, removal, observed>>

\* Normal finish follows adapter return and terminal storage.
Terminal ==
    /\ run.executionDone /\ ~run.terminal /\ removal.phase # "draining"
    /\ run' = [run EXCEPT !.terminal = TRUE, !.settled = TRUE]
    /\ UNCHANGED <<tool, off, removal, observed>>

\* Policy adoption aborts affected runs in the same synchronous step.
OffBegin ==
    /\ Scenario \in {"all", "off"} /\ off.reply = "idle"
    /\ off' = [off EXCEPT !.policy = "off", !.reply = "pending"]
    /\ run' = [run EXCEPT !.aborted = TRUE]
    /\ UNCHANGED <<tool, removal, observed>>

\* runDrain.ts:47-49 captures only registered, unsettled runs.
OffSnapshot ==
    /\ off.reply = "pending" /\ off.snapshot = "none"
    /\ off' = [off EXCEPT !.snapshot =
          IF run.registered /\ ~run.settled THEN "run" ELSE "empty"]
    /\ UNCHANGED <<run, tool, removal, observed>>

OffSuccess ==
    /\ off.reply = "pending" /\ off.snapshot # "none"
    /\ (~OffWaitsForSettlement \/ off.snapshot = "empty" \/ run.settled)
    /\ off' = [off EXCEPT !.reply = "success"]
    /\ observed' = [observed EXCEPT !.earlySuccess = (@ \/ PendingCommit)]
    /\ UNCHANGED <<run, tool, removal>>

\* The existing six-second expiry returns failure, never success.
OffDeadline ==
    /\ off.reply = "pending"
    /\ off' = [off EXCEPT !.reply = "503"]
    /\ UNCHANGED <<run, tool, removal, observed>>

\* removeUser.ts commits its own queued transaction before cancelling runs.
\* An update_page content transaction holds neither that queue nor the user
\* row lock; pageContent.ts:129 uses the unqueued pool transaction.
RemovalCommit ==
    /\ Scenario \in {"all", "removal"} /\ removal.phase = "idle"
    /\ removal' = [phase |-> "committed", reply |-> "pending"]
    /\ UNCHANGED <<run, tool, off, observed>>

\* discardRun first marks removed, aborts and starts its ten-second bound.
\* It retains the run and donePromise while RunWrites.settled is pending.
\* The historical early emission/eviction is retained as a binding fault.
RemovalDiscard ==
    /\ removal.phase = "committed"
    /\ run' = [run EXCEPT !.aborted = TRUE,
          !.terminal = (@ \/ ~RemovalWaitsBeforeTerminal),
          !.settled = (@ \/ ~RemovalWaitsBeforeTerminal),
          !.registered = (@ /\ RemovalWaitsBeforeTerminal)]
    /\ removal' = [removal EXCEPT !.phase = "draining"]
    /\ UNCHANGED <<tool, off, observed>>

\* Only the fulfilled drain continuation emits, settles and evicts.
\* A timeout response can precede this continuation; it remains a failure.
RemovalTerminal ==
    /\ removal.phase = "draining" /\ run.registered
    /\ (~RemovalWaitsBeforeTerminal \/ ~PendingCommit)
    /\ run' = [run EXCEPT !.terminal = TRUE, !.settled = TRUE,
                           !.registered = FALSE]
    /\ UNCHANGED <<tool, off, removal, observed>>

\* removeUser awaits cancellation; discardRun awaits execution or ten seconds.
RemovalSuccess ==
    /\ removal.phase = "draining" /\ removal.reply = "pending"
    /\ run.executionDone /\ run.terminal /\ ~run.registered
    /\ removal' = [removal EXCEPT !.reply = "success"]
    /\ observed' = [observed EXCEPT !.earlySuccess = (@ \/ PendingCommit)]
    /\ UNCHANGED <<run, tool, off>>

RemovalDeadline ==
    /\ removal.phase = "draining" /\ removal.reply = "pending"
    /\ removal' = [removal EXCEPT !.reply = "503"]
    /\ UNCHANGED <<run, tool, off, observed>>

Next == ToolStart \/ CommitStart \/ CommitComplete \/ Rollback \/ Stop
    \/ RoomPublish \/ RoomRetryStart \/ ExecutionAbort \/ ExecutionReturn \/ Terminal \/ OffBegin \/ OffSnapshot \/ OffSuccess
    \/ OffDeadline \/ RemovalCommit \/ RemovalDiscard \/ RemovalTerminal \/ RemovalSuccess
    \/ RemovalDeadline

TypeOK ==
    /\ Scenario \in Scenarios /\ WriteKind \in {"explicit", "autocommit", "shared-room"}
    /\ tool \in ToolPhases
    /\ run \in [aborted : BOOLEAN, terminal : BOOLEAN, settled : BOOLEAN,
                 registered : BOOLEAN, executionDone : BOOLEAN, ending : BOOLEAN, roomPublished : BOOLEAN]
    /\ off \in [policy : {"bedrock", "off"}, reply : ReplyPhases,
                 snapshot : {"none", "run", "empty"}]
    /\ removal \in [phase : {"idle", "committed", "draining"}, reply : ReplyPhases]
    /\ observed \in [lateStart : BOOLEAN, lateCommit : BOOLEAN, earlySuccess : BOOLEAN]
    /\ AskMs > 0 /\ AgentMs > 0 /\ IdleMs > 0 /\ ShutdownMs > 0
    /\ TerminalWriteMs > 0 /\ RemovalMs > 0

NoWriteStartsAfterAbort == ~observed.lateStart
NoWriteCommitsAfterTerminal == ~observed.lateCommit
ShutdownSuccessWaitsForWrites == ~observed.earlySuccess
ShutdownAnswers ==
    /\ (off.reply = "pending" ~> off.reply \in {"success", "503"})
    /\ (removal.phase = "draining" /\ removal.reply = "pending"
         ~> removal.reply \in {"success", "503"})

\* Expiry events abstract the existing response bounds, as the older models
\* do. No fairness forces COMMIT completion; the database can remain held.
Spec == Init /\ [][Next]_vars /\ WF_vars(OffDeadline) /\ WF_vars(RemovalDeadline)
=============================================================================
