------------------------------- MODULE Decode -------------------------------
EXTENDS Naturals, FiniteSets
CONSTANTS Fault, Processes, Limit, EncodedLimit, RequestLimit
VARIABLE v
vars == <<v>>
\* Counts quotient interchangeable handlers. One extra handler exposes overflow.
Init == v = [active |-> [p \in Processes |-> 0], held |-> [p \in Processes |-> 0],
             refusedBuffer |-> FALSE, earlyAllocation |-> FALSE, earlyLock |-> FALSE,
             failed |-> FALSE]
Receive(p, encoded, body) ==
  /\ v.active[p] <= Limit
  /\ LET valid == encoded <= EncodedLimit /\ body <= RequestLimit
         room == v.active[p] < Limit
     IN IF (valid \/ Fault = "allocate-before-limits") /\ (room \/ Fault = "decode-overflow")
        THEN v' = [v EXCEPT !.active[p] = @ + 1, !.held[p] = @ + 1,
                    !.earlyAllocation = @ \/ ~valid,
                    !.earlyLock = @ \/ Fault = "body-under-admission"]
        ELSE v' = [v EXCEPT !.refusedBuffer = @ \/ Fault = "queue-decoded-buffer"]
Finish(p, failed) == /\ v.active[p] > 0
                    /\ v' = [v EXCEPT !.active[p] = @ - 1,
                              !.held[p] = IF failed /\ Fault = "decode-failure-leak" THEN @ ELSE @ - 1,
                              !.failed = @ \/ failed]
Next == \E p \in Processes :
          (\E e \in {EncodedLimit, EncodedLimit + 1}, b \in {RequestLimit, RequestLimit + 1} : Receive(p,e,b))
          \/ (\E failed \in BOOLEAN : Finish(p,failed))
Spec == Init /\ [][Next]_vars /\ \A p \in Processes : WF_vars(Finish(p,FALSE))
DecodeBound == \A p \in Processes : v.active[p] <= Limit
ValidateBeforeAllocation == ~v.earlyAllocation
NoQueuedBuffer == ~v.refusedBuffer
NoAdmissionDuringBody == ~v.earlyLock
DecodeRelease == v.held = v.active
=============================================================================
