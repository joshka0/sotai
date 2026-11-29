----------------------------- MODULE StopDrain ------------------------------
EXTENDS Naturals
CONSTANTS StopRepliesAtDeadline, UndrainedCompletesRun,
          AskMs, AgentMs, IdleMs, ShutdownMs, TerminalWriteMs,
          ToolWriteMs
VARIABLES run, write, stop
vars == <<run, write, stop>>
Init == /\ run = [closed |-> FALSE, cancelled |-> FALSE, terminal |-> "none",
                  drain |-> "idle", badComplete |-> FALSE]
        /\ write = [started |-> FALSE, pending |-> FALSE]
        /\ stop = [requested |-> FALSE, reply |-> "idle", age |-> 0]

WriteStart == /\ ~write.started /\ ~run.closed /\ ~run.cancelled
              /\ write' = [started |-> TRUE, pending |-> TRUE]
              /\ UNCHANGED <<run, stop>>
WriteSettles == /\ write.pending
                /\ write' = [write EXCEPT !.pending = FALSE]
                /\ UNCHANGED <<run, stop>>
EndExecution == /\ ~run.closed
                /\ run' = [run EXCEPT !.closed = TRUE, !.drain = "pending"]
                /\ UNCHANGED <<write, stop>>
DrainConfirmed == /\ run.drain = "pending" /\ ~write.pending
                  /\ run' = [run EXCEPT !.drain = "confirmed"]
                  /\ UNCHANGED <<write, stop>>
\* Terminal emission requires a confirmed outcome for every tracked write.
Terminal == /\ run.closed /\ run.terminal = "none"
            /\ (run.drain = "confirmed" \/ (UndrainedCompletesRun /\ write.pending))
            /\ LET outcome == IF run.cancelled THEN "stopped" ELSE "complete"
               IN run' = [run EXCEPT !.terminal = outcome,
                   !.badComplete = (@ \/ (outcome = "complete" /\ write.pending))]
            /\ UNCHANGED <<write, stop>>
StopRequest == /\ ~stop.requested
               /\ stop' = [requested |-> TRUE, reply |-> "pending", age |-> 0]
               /\ run' = [run EXCEPT !.cancelled = (@ \/ ~run.closed)]
               /\ UNCHANGED write
StopSuccess == /\ stop.reply = "pending" /\ run.terminal # "none"
               /\ stop' = [stop EXCEPT !.reply = "success"]
               /\ UNCHANGED <<run, write>>
\* One clock edge is the source-bound six-second deadline, not one
\* millisecond. Its response is atomic with expiry. Runtime scheduling
\* and PostgreSQL timeout delivery remain assumptions, not native proof.
StopDeadline == /\ stop.reply = "pending" /\ stop.age = 0
                /\ stop' = [stop EXCEPT !.age = ShutdownMs,
                     !.reply = IF StopRepliesAtDeadline THEN "503" ELSE @]
                /\ UNCHANGED <<run, write>>
Next == WriteStart \/ WriteSettles \/ EndExecution \/ DrainConfirmed
        \/ Terminal \/ StopRequest \/ StopSuccess \/ StopDeadline
TypeOK == /\ run \in [closed : BOOLEAN, cancelled : BOOLEAN,
                       terminal : {"none", "complete", "error", "stopped"},
                       drain : {"idle", "pending", "confirmed"},
                       badComplete : BOOLEAN]
          /\ write \in [started : BOOLEAN, pending : BOOLEAN]
          /\ stop \in [requested : BOOLEAN, reply : {"idle", "pending", "success", "503"},
                        age : {0, ShutdownMs}]
          /\ AskMs > 0 /\ AgentMs > 0 /\ IdleMs > 0 /\ ShutdownMs > 0
          /\ TerminalWriteMs > 0 /\ ToolWriteMs > 0
StopWithinBound == stop.age = ShutdownMs => stop.reply # "pending"
SuccessfulTerminalConfirmed == ~run.badComplete
StopAnswers == /\ []StopWithinBound
               /\ []SuccessfulTerminalConfirmed
               /\ (stop.reply = "pending" ~> stop.reply \in {"success", "503"})
\* Storage assumption: every tracked write eventually has a confirmed
\* success, rollback or error. No cap substitutes for that confirmation.
Spec == Init /\ [][Next]_vars /\ WF_vars(StopDeadline) /\ WF_vars(WriteSettles)
=============================================================================
