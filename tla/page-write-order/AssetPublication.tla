------------------------- MODULE AssetPublication -------------------------
EXTENDS Naturals
CONSTANT AtomicPublish
VARIABLES phase, blob, reference
vars == <<phase, blob, reference>>
Writers == {1, 2}
Init == /\ phase = [w \in Writers |-> 0]
        /\ blob = 0
        /\ reference = FALSE
\* Blob states: 0 absent, 1 partially written, 2 complete.
\* An atomic writer uses a private temporary path until publication.
Begin(w) == /\ phase[w] = 0
            /\ blob = 0
            /\ phase' = [phase EXCEPT ![w] = 1]
            /\ blob' = IF AtomicPublish THEN blob ELSE 1
            /\ UNCHANGED reference
Reuse(w) == /\ phase[w] = 0
            /\ blob # 0
            /\ phase' = [phase EXCEPT ![w] = 3]
            /\ reference' = TRUE
            /\ UNCHANGED blob
FinishBytes(w) == /\ phase[w] = 1
                  /\ phase' = [phase EXCEPT ![w] = 2]
                  /\ blob' = IF AtomicPublish THEN blob ELSE 2
                  /\ UNCHANGED reference
Publish(w) == /\ phase[w] = 2
              /\ phase' = [phase EXCEPT ![w] = 3]
              /\ blob' = 2
              /\ reference' = TRUE
Done == /\ \A w \in Writers : phase[w] = 3
        /\ UNCHANGED vars
Next == (\E w \in Writers : Begin(w) \/ Reuse(w) \/ FinishBytes(w) \/ Publish(w)) \/ Done
Spec == Init /\ [][Next]_vars
TypeOK == /\ phase \in [Writers -> 0..3] /\ blob \in 0..2 /\ reference \in BOOLEAN
ReferenceHasCompleteBlob == reference => blob = 2
=============================================================================
