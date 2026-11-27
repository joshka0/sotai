----------------------------- MODULE RootRemount ----------------------------
EXTENDS Naturals
CONSTANT Fault
VARIABLE b
vars == <<b>>
Init == b = [root |-> "old", logout |-> "none", cleanup |-> "idle",
    barrier |-> "absent", read |-> FALSE, visible |-> FALSE]

RequestLogout ==
    /\ b.root = "old" /\ b.logout = "none"
    /\ b' = [b EXCEPT !.logout = "requested"]
\* The imperative request latch precedes the queued Foldkit Logout message.
DisposeRoot ==
    /\ b.root = "old" /\ b.logout = "requested"
    /\ b' = [b EXCEPT !.root = "disposed", !.cleanup = "pending", !.barrier = "pending",
        !.logout = IF Fault = "drop-logout" THEN "none" ELSE @]
MountReplacement ==
    /\ b.root = "disposed"
    /\ b' = [b EXCEPT !.root = "new"]
CleanupSettles(result) ==
    /\ b.cleanup = "pending"
    /\ b' = [b EXCEPT !.cleanup = result]
StartSignOut ==
    /\ b.cleanup = "ok" /\ b.logout = "requested"
    /\ b' = [b EXCEPT !.logout = "pending"]
SignOutSettles ==
    /\ b.logout = "pending"
    /\ b' = [b EXCEPT !.logout = "settled"]
PublishBarrier ==
    /\ b.barrier = "pending"
    /\ (b.cleanup = "ok" /\ b.logout \in {"settled", "none"}) \/ b.cleanup = "failed"
    /\ b' = [b EXCEPT !.barrier = IF b.cleanup = "failed" /\ Fault # "remount-failure-open" THEN "failed" ELSE "done"]
ShowFailure ==
    /\ b.root = "new" /\ b.barrier = "failed" /\ ~b.visible
    /\ Fault # "remount-hide-failure"
    /\ b' = [b EXCEPT !.visible = TRUE]
Retry ==
    /\ b.visible /\ b.barrier = "failed"
    /\ b' = [b EXCEPT !.barrier = "pending", !.cleanup = "pending", !.visible = FALSE]
ReadAuth ==
    /\ b.root = "new" /\ ~b.read
    /\ b.barrier = "done" \/ Fault = "remount-read-early"
    /\ b' = [b EXCEPT !.read = TRUE]
Next == RequestLogout \/ DisposeRoot \/ MountReplacement \/ StartSignOut
    \/ SignOutSettles \/ PublishBarrier \/ ShowFailure \/ Retry \/ ReadAuth
    \/ (\E result \in {"ok", "failed"} : CleanupSettles(result))
Fairness ==
    /\ WF_vars(\E result \in {"ok", "failed"} : CleanupSettles(result))
    /\ WF_vars(StartSignOut) /\ WF_vars(SignOutSettles)
    /\ WF_vars(PublishBarrier) /\ WF_vars(ShowFailure)
Spec == Init /\ [][Next]_vars /\ Fairness
ReplacementReadAfterSignOut == b.read => b.logout = "settled"
ReplacementReadAfterCleanup == b.read => b.cleanup = "ok" /\ b.barrier = "done"
ReplacementReleaseSettles == (b.root = "new" /\ b.barrier = "pending") ~>
    (b.barrier = "done" \/ (b.barrier = "failed" /\ b.visible /\ ENABLED Retry))
NeverReadAfterRemount == ~b.read
=============================================================================
