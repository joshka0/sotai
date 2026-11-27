------------------------------- MODULE Permits ------------------------------
EXTENDS Naturals, FiniteSets
CONSTANTS Fault, Workers, Processes, Uploads, Slots
VARIABLE v
vars == <<v>>
Init == \E proc \in [Workers -> Processes], uploads \in [Workers -> Uploads] :
          v = [pc |-> [w \in Workers |-> "new"], process |-> proc, upload |-> uploads,
               ownUpload |-> {}, ownSlot |-> [w \in Workers |-> 0],
               returned |-> {}, assembled |-> {}, admission |-> {}, busy |-> {},
               failedSecond |-> {}, ended |-> {}, namespace |-> "transfer"]
UploadFree(w) == ~\E x \in v.ownUpload : v.upload[x] = v.upload[w]
SlotFree(w, n) == ~\E x \in Workers : v.ownSlot[x] = n
                  /\ (Fault # "replica-local-slots" \/ v.process[x] = v.process[w])
Release(w) == [v EXCEPT !.ownUpload = @ \ {w}, !.ownSlot[w] = 0,
                        !.assembled = @ \ {w}, !.admission = @ \ {w}]
First(w) == /\ v.pc[w] = "new"
            /\ IF UploadFree(w) \/ Fault = "no-upload-exclusion"
               THEN v' = [v EXCEPT !.ownUpload = @ \cup {w}, !.pc[w] = "second",
                           !.admission = IF Fault = "permit-under-admission" THEN @ \cup {w} ELSE @]
               ELSE v' = [v EXCEPT !.pc[w] = "done", !.busy = @ \cup {w}]
Second(w) == /\ v.pc[w] = "second"
             /\ \E n \in 1..Slots : SlotFree(w, n)
                 /\ v' = [v EXCEPT !.ownSlot[w] = n, !.pc[w] = "assemble"]
SecondFails(w) == /\ v.pc[w] = "second"
                  /\ v' = [IF Fault = "second-permit-leak" THEN v ELSE Release(w) EXCEPT
                            !.pc[w] = "done", !.failedSecond = @ \cup {w}, !.busy = @ \cup {w},
                            !.assembled = IF Fault = "busy-assembles" THEN @ \cup {w} ELSE @]
Assemble(w) == /\ v.pc[w] = "assemble" \/
                   (Fault = "assemble-before-permits" /\ v.pc[w] = "new")
               /\ v' = [v EXCEPT !.assembled = @ \cup {w}, !.pc[w] = "hash"]
Hash(w) == /\ v.pc[w] = "hash"
           /\ v' = [v EXCEPT !.pc[w] = "store", !.admission = @ \cup {w}]
Exit(w, cause) == /\ Fault # "stranded-permits"
                  /\ v.pc[w] \in {"second", "assemble", "hash", "store"}
                  /\ LET leak == (Fault = "exception-leak" /\ cause = "exception")
                              \/ (Fault = "connection-loss-leak" /\ cause = "disconnect")
                              \/ (Fault = "crash-leak" /\ cause = "crash")
                              \/ (Fault = "locked-pool-return" /\ cause = "return")
                     IN v' = [IF leak THEN v ELSE Release(w) EXCEPT
                               !.pc[w] = "done", !.ended = @ \cup {w},
                               !.returned = IF cause = "return" THEN @ \cup {w} ELSE @]
Collide == /\ Fault = "advisory-collision"
           /\ v' = [v EXCEPT !.namespace = "existing-lock"]
Step(w) == First(w) \/ Second(w) \/ SecondFails(w) \/ Assemble(w) \/ Hash(w)
           \/ (\E c \in {"success", "exception", "disconnect", "crash", "return"} : Exit(w,c))
Next == (\E w \in Workers : Step(w)) \/ Collide
Spec == Init /\ [][Next]_vars /\ \A w \in Workers : WF_vars(Step(w))
GlobalAssemblyBound == Cardinality(v.assembled) <= Slots
OneAssemblyPerUpload == \A u \in Uploads : Cardinality({w \in v.assembled : v.upload[w] = u}) <= 1
PermitsBeforeAssembly == \A w \in v.assembled : w \in v.ownUpload /\ v.ownSlot[w] # 0
NoPermitWaitUnderAdmission == \A w \in v.admission : v.pc[w] \notin {"new", "second", "assemble", "hash"}
BusyDoesNotAssemble == v.busy \cap v.assembled = {}
SecondFailureReleases == \A w \in v.failedSecond : w \notin v.ownUpload /\ v.ownSlot[w] = 0
ExitReleases == \A w \in v.ended : w \notin v.ownUpload /\ v.ownSlot[w] = 0
PoolSafe == \A w \in v.returned : w \notin v.ownUpload /\ v.ownSlot[w] = 0
NamespaceDisjoint == v.namespace # "existing-lock"
RequestsFinish == \A w \in Workers : v.pc[w] # "new" ~> v.pc[w] = "done"
=============================================================================
