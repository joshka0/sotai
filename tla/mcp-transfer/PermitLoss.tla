---------------------------- MODULE PermitLoss ------------------------------
EXTENDS Naturals, FiniteSets, TLC
CONSTANTS Fault, Workers, Uploads, Slots, MaxLosses, DetectionTicks
VARIABLE v
vars == <<v>>
Symmetry == Permutations(Workers) \cup Permutations(Uploads)
Live == {w \in Workers : v.live[w]}
Snapshots == {w \in Workers : v.snapshot[w]}
Undetected == {w \in Workers : v.pending[w] /\ v.age[w] < DetectionTicks}
ForUpload(u, ws) == {w \in ws : v.upload[w] = u}
Init == \E uploads \in [Workers -> Uploads] :
  v = [upload |-> uploads, pc |-> [w \in Workers |-> "new"],
       live |-> [w \in Workers |-> FALSE], slot |-> [w \in Workers |-> 0],
       snapshot |-> [w \in Workers |-> FALSE], pending |-> [w \in Workers |-> FALSE],
       age |-> [w \in Workers |-> 0], detected |-> [w \in Workers |-> FALSE],
       residual |-> [w \in Workers |-> FALSE],
       fenced |-> [w \in Workers |-> FALSE],
       publications |-> [u \in Uploads |-> 0], queue |-> 0, losses |-> 0,
       badFence |-> FALSE, badResidualPublication |-> FALSE]
End(w) == [v EXCEPT !.pc[w] = "done", !.live[w] = FALSE,
                   !.snapshot[w] = FALSE, !.pending[w] = FALSE,
                   !.slot[w] = 0, !.age[w] = 0,
                   !.detected[w] = FALSE, !.fenced[w] = FALSE,
                   !.queue = IF @ = w THEN 0 ELSE @]
\* The live-permit model separately expands both nonblocking acquisitions.
Start(w) == /\ v.pc[w] = "new"
            /\ ForUpload(v.upload[w], Live) = {}
            /\ \E n \in 1..Slots : (~\E x \in Live : v.slot[x] = n)
                 /\ v' = [v EXCEPT !.pc[w] = "hash", !.live[w] = TRUE,
                                   !.slot[w] = n, !.snapshot[w] = TRUE]
Hash(w) == /\ v.pc[w] = "hash" /\ ~v.detected[w]
           /\ v' = [v EXCEPT !.pc[w] = "admission"]
Enter(w) == /\ v.pc[w] = "admission" /\ v.queue = 0 /\ ~v.detected[w]
            /\ IF v.publications[v.upload[w]] = 0 \/ Fault = "retry-new-path"
               THEN v' = [v EXCEPT !.queue = w, !.pc[w] = "store"]
               ELSE v' = End(w)
Blob(w) == /\ v.pc[w] = "store" /\ v.queue = w /\ ~v.detected[w]
           /\ v' = [v EXCEPT !.pc[w] = "check",
                     !.snapshot[w] = IF Fault = "metadata-keeps-snapshot" THEN @ ELSE FALSE]
Fence(w) == /\ v.pc[w] = "check" /\ v.queue = w /\ ~v.detected[w]
            /\ IF v.live[w] \/ Fault = "no-fence"
               THEN v' = [v EXCEPT !.pc[w] = "commit", !.fenced[w] = v.live[w]]
               ELSE v' = End(w)
Commit(w) == /\ v.pc[w] = "commit" /\ v.queue = w
             /\ v' = [End(w) EXCEPT
                  !.publications[v.upload[w]] = @ + 1,
                  !.badFence = @ \/ ~v.fenced[w]]
\* Loss after a passing fence may precede commit. The queue still excludes
\* a second publisher, which must read the first publisher's terminal state.
Lose(w) == /\ w \in Live /\ v.losses < MaxLosses
           /\ v' = [v EXCEPT !.live[w] = FALSE,
                             !.pending[w] = Fault # "untracked-loss",
                             !.age[w] = 0, !.losses = @ + 1]
\* A tick is one source-bound probe interval. At the detection deadline the
\* request must relinquish its active snapshot, including in-flight store
\* work. Lock release may follow later; a previously fenced commit may finish.
Tick(w) == /\ v.pending[w] /\ v.age[w] <= DetectionTicks
           /\ IF v.age[w] + 1 >= DetectionTicks /\ Fault # "no-detection"
              THEN v' = [v EXCEPT !.snapshot[w] = FALSE,
                                 !.pending[w] = FALSE, !.detected[w] = TRUE,
                                 !.residual[w] = v.pc[w] = "store",
                                 !.pc[w] = IF @ = "store" THEN "residual" ELSE @]
              ELSE v' = [v EXCEPT !.age[w] = @ + 1]
Abort(w) == /\ v.pc[w] \notin {"new", "done"}
            /\ v' = End(w)
Settle(w) == /\ v.residual[w]
             /\ v' = [v EXCEPT !.residual[w] = FALSE]
\* An aborted backend write may retain bytes until it settles. No timing
\* bound is asserted for backend settlement, and it grants no new IO or commit.
ResidualIO(w) == /\ Fault = "residual-starts-io" /\ v.residual[w]
                 /\ v' = [v EXCEPT !.pc[w] = "store"]
ResidualPublish(w) == /\ Fault = "residual-publishes" /\ v.residual[w]
                      /\ v' = [v EXCEPT !.publications[v.upload[w]] = @ + 1,
                                        !.badFence = TRUE, !.badResidualPublication = TRUE]
Work(w) == Hash(w) \/ Enter(w) \/ Blob(w) \/ Fence(w) \/ Commit(w) \/ Abort(w)
           \/ ResidualIO(w) \/ ResidualPublish(w)
Next == \E w \in Workers : Start(w) \/ Work(w) \/ Lose(w) \/ Tick(w) \/ Settle(w)
Spec == Init /\ [][Next]_vars
        /\ \A w \in Workers : WF_vars(Work(w)) /\ WF_vars(Tick(w)) /\ WF_vars(Settle(w))
LiveAssemblyBound == Cardinality(Snapshots \cap Live) <= Slots
LiveUploadBound == \A u \in Uploads : Cardinality(ForUpload(u, Snapshots \cap Live)) <= 1
GlobalAssemblyBound == Cardinality(Snapshots) <= Slots + Cardinality(Undetected)
OneAssemblyPerUpload == \A u \in Uploads :
  Cardinality(ForUpload(u, Snapshots)) <= 1 + Cardinality(ForUpload(u, Undetected))
LossWindowBound == \A w \in Snapshots \ Live : w \in Undetected
OnePublication == \A u \in Uploads : v.publications[u] <= 1
FencedPublication == ~v.badFence
ResidualCannotStartIO == \A w \in Workers : v.residual[w] => v.pc[w] \in {"residual", "done"}
ResidualCannotPublish == ~v.badResidualPublication
\* The completed store drops held.snapshot before metadata SQL can wait.
MetadataReleasesSnapshot == \A w \in Workers :
  v.pc[w] \in {"check", "commit"} => ~v.snapshot[w]
RequestsFinish == \A w \in Workers : v.pc[w] \notin {"new", "done"} ~> v.pc[w] = "done"
=============================================================================
