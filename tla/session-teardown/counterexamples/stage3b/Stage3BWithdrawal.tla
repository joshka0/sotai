---------------------- MODULE Stage3BWithdrawal ----------------------
EXTENDS SessionTeardown

\* Frozen source counterexample for 2e9f89a7, not a replacement contract.
\* root/view.tsx owns the native header outside the React portal targets.
\* bridge.withdrawIdentity clears those targets without hiding that header.
\* This action differs from the contract Retire only at visible["island"].
RetireWithNativeShell(reason, consume) ==
    /\ session.phase = "active"
    /\ session.generation < MaxGeneration
    /\ session' = [session EXCEPT !.phase = "retiring", !.auth = "none",
          !.guestBasis = "none",
          !.signout = IF reason = "logout" THEN "pending" ELSE "none"]
    /\ retired' = retired \cup {session.generation}
    /\ visible' = [EmptyVisible EXCEPT !["island"] = visible["island"]]
    /\ durable' = IF Fault = "durable-purge" THEN {} ELSE durable
    /\ mail' = IF consume THEN EmptyMail ELSE mail
    /\ staleControl' = (staleControl \/ (consume /\ mail.owner # session.generation))
    /\ UNCHANGED <<resources, offline, committed, committedAfterStop, droppedAcrossTwo>>

RequiredSpec == Init /\ [][Retire("recheck", FALSE)]_vars
ObservedSpec == Init /\ [][RetireWithNativeShell("recheck", FALSE)]_vars
======================================================================
