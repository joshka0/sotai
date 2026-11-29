------------------------ MODULE SocketOrigin ------------------------
EXTENDS Naturals
CONSTANT OriginChecksFirst
VARIABLES trusted, matching, stage, lookedUp, upgraded, typedRefusal
vars == <<trusted,matching,stage,lookedUp,upgraded,typedRefusal>>
Init == /\ trusted \in BOOLEAN /\ matching \in BOOLEAN /\ stage = "arrival"
 /\ lookedUp = FALSE /\ upgraded = FALSE /\ typedRefusal = FALSE
CheckOrigin ==
 /\ stage = "arrival" /\ OriginChecksFirst
 /\ stage' = IF trusted THEN "trusted" ELSE "403"
 /\ UNCHANGED <<trusted,matching,lookedUp,upgraded,typedRefusal>>
Lookup ==
 /\ stage = IF OriginChecksFirst THEN "trusted" ELSE "arrival"
 /\ lookedUp' = TRUE /\ stage' = "resolved"
 /\ UNCHANGED <<trusted,matching,upgraded,typedRefusal>>
Admit ==
 /\ stage = "resolved" /\ stage' = IF matching THEN "accepted" ELSE "4409"
 /\ upgraded' = TRUE /\ typedRefusal' = ~matching
 /\ UNCHANGED <<trusted,matching,lookedUp>>
Next == CheckOrigin \/ Lookup \/ Admit
Spec == Init /\ [][Next]_vars
NoCrossOriginLookup == ~trusted => ~lookedUp
NoCrossOriginUpgrade == ~trusted => ~upgraded
SameOriginMismatchTyped == (stage = "4409" /\ trusted) => typedRefusal
=============================================================================
