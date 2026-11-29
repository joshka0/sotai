------------------------------ MODULE RunGrant ------------------------------
EXTENDS Naturals
CONSTANTS ToolCallLimit, ToolChecksAbort, CommitChecksAbort,
          EnforceToolLimit, TerminalWaitsForWrites,
          CallChecksRevocation, HookRevokesUser
VARIABLES life, requests, calls, accepted, monitor
vars == <<life, requests, calls, accepted, monitor>>
Slots == 1..2
Phases == {"idle", "lookup", "user", "resolved", "started", "writing", "done", "refused"}
Revoked == life.stopped \/ life.adapterEnded \/ life.terminal \/ life.disableObserved
Init == /\ life = [grantOpen |-> TRUE, aborted |-> FALSE, stopped |-> FALSE,
                    adapterEnded |-> FALSE, terminal |-> FALSE, disabled |-> FALSE,
                    disableObserved |-> FALSE, revoked |-> FALSE]
        /\ requests = [i \in Slots |-> "idle"]
        /\ calls = 0 /\ accepted = 0
        /\ monitor = [lateStart |-> FALSE, stoppedStart |-> FALSE,
                       disabledStart |-> FALSE, closedStart |-> FALSE,
                       stoppedWriteStart |-> FALSE, terminalCommit |-> FALSE,
                       overflow |-> FALSE, limitRefused |-> FALSE]
\* A verified JWT captures an OpenRun before the asynchronous row/user reads.
Lookup(i) == /\ requests[i] = "idle" /\ life.grantOpen /\ ~life.revoked /\ ~life.aborted
             /\ calls <= ToolCallLimit
             /\ requests' = [requests EXCEPT ![i] = "lookup"]
             /\ UNCHANGED <<life, calls, accepted, monitor>>
ReadStatus(i) == /\ requests[i] = "lookup" /\ ~life.terminal
                 /\ requests' = [requests EXCEPT ![i] = "user"]
                 /\ UNCHANGED <<life, calls, accepted, monitor>>
\* resolveGrantedRun's final revocation/abort check follows the user read. The returned
\* handle survives subsequent changes to the database and the registry.
ReadUser(i) == /\ requests[i] = "user"
               /\ requests' = [requests EXCEPT ![i] =
                     IF life.disabled \/ life.revoked \/ life.aborted THEN "refused" ELSE "resolved"]
               /\ life' = [life EXCEPT !.aborted = (@ \/ life.disabled)]
               /\ UNCHANGED <<calls, accepted, monitor>>
\* Increment, limit check, and raceAbort's synchronous start have no await.
ToolCall(i) == /\ requests[i] = "resolved" /\ calls <= ToolCallLimit
               /\ LET guarded == CallChecksRevocation /\ (life.revoked \/ life.aborted)
                      over == ~guarded /\ calls + 1 > ToolCallLimit
                      refused == over /\ EnforceToolLimit
                      starts == ~guarded /\ ~refused /\ (~ToolChecksAbort \/ ~life.aborted)
                  IN /\ calls' = IF guarded THEN calls ELSE calls + 1
                     /\ accepted' = accepted + (IF starts THEN 1 ELSE 0)
                     /\ requests' = [requests EXCEPT ![i] = IF starts THEN "started" ELSE "refused"]
                     /\ life' = [life EXCEPT !.aborted = (@ \/ refused)]
                     /\ monitor' = [monitor EXCEPT
                           !.lateStart = (@ \/ (starts /\ Revoked)),
                           !.stoppedStart = (@ \/ (starts /\ life.stopped)),
                           !.disabledStart = (@ \/ (starts /\ life.disableObserved)),
                           !.closedStart = (@ \/ (starts /\ life.adapterEnded)),
                           !.overflow = (@ \/ (starts /\ over)),
                           !.limitRefused = (@ \/ (over /\ refused))]
WriteStart(i) == /\ requests[i] = "started"
                 /\ (~CommitChecksAbort \/ ~life.aborted)
                 /\ requests' = [requests EXCEPT ![i] = "writing"]
                 /\ monitor' = [monitor EXCEPT
                       !.stoppedWriteStart = (@ \/ life.stopped)]
                 /\ UNCHANGED <<life, calls, accepted>>
\* commitRunWrite tracks a statement already sent. Abort cannot retract it.
WriteCommit(i) == /\ requests[i] = "writing"
                  /\ requests' = [requests EXCEPT ![i] = "done"]
                  /\ monitor' = [monitor EXCEPT
                        !.terminalCommit = (@ \/ life.terminal)]
                  /\ UNCHANGED <<life, calls, accepted>>
FinishWithoutWrite(i) == /\ requests[i] = "started"
                         /\ requests' = [requests EXCEPT ![i] = "done"]
                         /\ UNCHANGED <<life, calls, accepted, monitor>>
Reuse(i) == /\ requests[i] = "done" /\ calls < ToolCallLimit + 1
            /\ requests' = [requests EXCEPT ![i] = "idle"]
            /\ UNCHANGED <<life, calls, accepted, monitor>>
Stop == /\ ~life.stopped /\ ~life.terminal
        /\ life' = [life EXCEPT !.stopped = TRUE, !.aborted = TRUE]
        /\ UNCHANGED <<requests, calls, accepted, monitor>>
DisableCommit == /\ ~life.disabled
                 /\ life' = [life EXCEPT !.disabled = TRUE]
                 /\ UNCHANGED <<requests, calls, accepted, monitor>>
\* The independent observer records the after-COMMIT session-cleanup boundary
\* even when the mutant drops its call to revokeUserRuns.
Revoke == /\ life.disabled /\ ~life.disableObserved
          /\ LET affected == HookRevokesUser /\ life.grantOpen /\ ~life.revoked
             IN life' = [life EXCEPT !.disableObserved = TRUE,
                   !.revoked = (@ \/ affected), !.aborted = (@ \/ affected)]
          /\ UNCHANGED <<requests, calls, accepted, monitor>>
AdapterReturns == /\ ~life.adapterEnded
                  /\ life' = [life EXCEPT !.adapterEnded = TRUE, !.grantOpen = FALSE, !.revoked = TRUE]
                  /\ UNCHANGED <<requests, calls, accepted, monitor>>
ManagerAbort == /\ life.adapterEnded /\ ~life.aborted
                /\ life' = [life EXCEPT !.aborted = TRUE]
                /\ UNCHANGED <<requests, calls, accepted, monitor>>
Terminal == /\ life.adapterEnded /\ life.aborted /\ ~life.terminal
            /\ (~TerminalWaitsForWrites \/ \A i \in Slots : requests[i] # "writing")
            /\ life' = [life EXCEPT !.terminal = TRUE]
            /\ UNCHANGED <<requests, calls, accepted, monitor>>
Next == (\E i \in Slots : Lookup(i) \/ ReadStatus(i) \/ ReadUser(i) \/ ToolCall(i)
          \/ WriteStart(i) \/ WriteCommit(i) \/ FinishWithoutWrite(i) \/ Reuse(i))
        \/ Stop \/ DisableCommit \/ Revoke \/ AdapterReturns \/ ManagerAbort \/ Terminal
TypeOK == /\ life \in [grantOpen : BOOLEAN, aborted : BOOLEAN, stopped : BOOLEAN,
                       adapterEnded : BOOLEAN, terminal : BOOLEAN, disabled : BOOLEAN,
                       disableObserved : BOOLEAN, revoked : BOOLEAN]
          /\ requests \in [Slots -> Phases]
          /\ calls \in 0..(ToolCallLimit + 1) /\ accepted \in 0..(ToolCallLimit + 1)
          /\ monitor \in [lateStart : BOOLEAN, stoppedStart : BOOLEAN,
                          disabledStart : BOOLEAN, closedStart : BOOLEAN,
                          stoppedWriteStart : BOOLEAN, terminalCommit : BOOLEAN,
                          overflow : BOOLEAN, limitRefused : BOOLEAN]
          /\ ToolCallLimit > 0
NoGrantCallStartsAfterRevocation == ~monitor.lateStart
NoToolStartsAfterStop == ~monitor.stoppedStart
NoToolStartsAfterDisableRevocation == ~monitor.disabledStart
NoToolStartsAfterGrantClose == ~monitor.closedStart
NoWriteStartsAfterStop == ~monitor.stoppedWriteStart
NoWriteCommitsAfterTerminal == ~monitor.terminalCommit
GrantToolBudget == /\ accepted <= ToolCallLimit /\ ~monitor.overflow
                  /\ (calls = ToolCallLimit + 1 => monitor.limitRefused)
Spec == Init /\ [][Next]_vars
=============================================================================
