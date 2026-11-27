-------------------------------- MODULE Locks -------------------------------
EXTENDS Naturals, Sequences, FiniteSets
CONSTANTS Fault
VARIABLE v
vars == <<v>>
Actors == {1,2}
Ops == {"begin", "chunk", "cancel", "complete", "expiry", "cleanup", "removal"}
System(op) == op \in {"expiry", "cleanup"}
\* Batch session locks are normalized to row order. Every blocking batch
\* holds the common authorization lock; competing system batches SKIP LOCKED.
Suffix(a) == CASE v.op[a] = "begin" -> <<"g", "u", "s1", "s2">>
               [] v.op[a] = "removal" -> <<"u", "s1", "s2">>
               [] OTHER -> <<v.session[a]>>
Order(a) ==
  IF System(v.op[a]) THEN
    IF Fault = "cleanup-reverses-order" THEN <<"s1", "g", "u", "s2">>
    ELSE <<"s1", "s2">>
  ELSE IF Fault = "share-before-queue" /\ v.op[a] # "removal"
       THEN <<"enabled", v.queue[a], "auth">> \o Suffix(a)
       ELSE <<v.queue[a], "auth", "enabled">> \o Suffix(a)
Init == /\ v \in [op : [Actors -> Ops], queue : [Actors -> {"q1", "q2"}],
                   session : [Actors -> {"s1", "s2"}],
                   n : [Actors -> {0}], done : SUBSET Actors]
        /\ v.done = {}
Held(a) == {Order(a)[i] : i \in 1..v.n[a]}
Want(a) == IF v.n[a] < Len(Order(a)) THEN Order(a)[v.n[a]+1] ELSE "none"
Conflicts(a,b,r) == r # "enabled" \/ v.op[a] = "removal" \/ v.op[b] = "removal"
Waits(a,b) == /\ a # b /\ a \notin v.done /\ b \notin v.done
              /\ Want(a) \in Held(b) /\ Conflicts(a,b,Want(a))
Take(a) == /\ a \notin v.done /\ v.n[a] < Len(Order(a))
           /\ ~\E b \in Actors : Waits(a,b)
           /\ v' = [v EXCEPT !.n[a] = @ + 1]
Finish(a) == /\ a \notin v.done /\ v.n[a] = Len(Order(a))
             /\ v' = [v EXCEPT !.n[a] = 0, !.done = @ \cup {a}]
Next == \E a \in Actors : Take(a) \/ Finish(a)
Spec == Init /\ [][Next]_vars /\ \A a \in Actors : WF_vars(Take(a)) /\ WF_vars(Finish(a))
NoLockCycle == ~\E s \in SUBSET Actors : s # {} /\ \A a \in s : \E b \in s : Waits(a,b)
Rank(r) == CASE r \in {"q1", "q2"} -> 1 [] r = "auth" -> 2 [] r = "enabled" -> 3
           [] r = "g" -> 4 [] r = "u" -> 5 [] r = "s1" -> 6 [] OTHER -> 7
CommonOrder == \A a \in Actors : \A i,j \in 1..v.n[a] : i < j => Rank(Order(a)[i]) < Rank(Order(a)[j])
OperationsFinish == <> (v.done = Actors)
=============================================================================
