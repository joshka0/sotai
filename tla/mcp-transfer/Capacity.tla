------------------------------ MODULE Capacity ------------------------------
EXTENDS Naturals, FiniteSets
CONSTANTS Fault, UserSessions, GlobalSessions, UserBytes, GlobalBytes,
          UserRecords, GlobalRecords
VARIABLE v
vars == <<v>>
Sessions == 1..5
Users == {1,2}
Owner(s) == IF s <= 3 THEN 1 ELSE 2
Size(s) == CASE s = 1 -> 0 [] s = 4 -> 1 [] OTHER -> 2
RECURSIVE Sum(_)
Sum(f) == IF DOMAIN f = {} THEN 0 ELSE
           LET x == CHOOSE x \in DOMAIN f : TRUE IN f[x] + Sum([k \in DOMAIN f \ {x} |-> f[k]])
Active == {s \in Sessions : v.state[s] = "active"}
Records == {s \in Sessions : v.state[s] \in {"active", "terminal"}}
Mine(u,ss) == {s \in ss : Owner(s) = u}
Bytes(ss) == Sum([s \in ss |-> v.bytes[s]])
Room(s) == /\ (Fault = "skip-user-slots" \/ Cardinality(Mine(Owner(s),Active)) < UserSessions)
           /\ (Fault = "skip-global-slots" \/ Cardinality(Active) < GlobalSessions)
           /\ (Fault = "skip-user-bytes" \/ Bytes(Mine(Owner(s),Active)) + Size(s) <= UserBytes)
           /\ (Fault = "skip-global-bytes" \/ Bytes(Active) + Size(s) <= GlobalBytes)
           /\ (Fault = "skip-user-records" \/ Cardinality(Mine(Owner(s),Records)) < UserRecords)
           /\ (Fault = "skip-global-records" \/ Cardinality(Records) < GlobalRecords)
Init == v = [state |-> [s \in Sessions |-> "absent"], bytes |-> [s \in Sessions |-> 0],
             checked |-> {}, begins |-> [s \in Sessions |-> 0]]
Check(s) == /\ v.state[s] = "absent" /\ Room(s) /\ Fault = "stale-capacity-check"
            /\ v' = [v EXCEPT !.checked = @ \cup {s}]
Begin(s) == /\ v.state[s] = "absent"
            /\ (IF Fault = "stale-capacity-check" THEN s \in v.checked ELSE Room(s))
            /\ v' = [v EXCEPT !.state[s] = "active", !.bytes[s] = Size(s), !.begins[s] = @ + 1]
Retry(s) == /\ v.state[s] \in {"active", "terminal"}
            /\ Fault = "duplicate-begin-reserves"
            /\ v' = [v EXCEPT !.begins[s] = @ + 1]
End(s) == /\ v.state[s] = "active"
          /\ v' = [v EXCEPT !.state[s] = "terminal",
                    !.bytes[s] = IF Fault = "release-not-atomic" THEN @ ELSE 0]
Forget(s) == /\ v.state[s] = "terminal"
             /\ v' = [v EXCEPT !.state[s] = "gone"]
Next == \E s \in Sessions : Check(s) \/ Begin(s) \/ Retry(s) \/ End(s) \/ Forget(s)
Spec == Init /\ [][Next]_vars
PerUserSessions == \A u \in Users : Cardinality(Mine(u,Active)) <= UserSessions
InstanceSessions == Cardinality(Active) <= GlobalSessions
PerUserBytes == \A u \in Users : Bytes(Mine(u,Active)) <= UserBytes
InstanceBytes == Bytes(Active) <= GlobalBytes
PerUserRecords == \A u \in Users : Cardinality(Mine(u,Records)) <= UserRecords
InstanceRecords == Cardinality(Records) <= GlobalRecords
ReservationAccounting == \A s \in Sessions : v.bytes[s] = IF s \in Active THEN Size(s) ELSE 0
UniqueBegin == \A s \in Sessions : v.begins[s] <= 1
=============================================================================
