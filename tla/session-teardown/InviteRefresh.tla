---------------------------- MODULE InviteRefresh ---------------------------
EXTENDS Naturals
CONSTANT Fault
VARIABLE i
vars == <<i>>
\* The origin is a guest at generation 0 and route lifetime 0. The accepted
\* response identifies 'invited'; focus can admit it before that response.
Init == i = [generation |-> 0, user |-> "guest", route |-> 0, focus |-> "idle",
    invite |-> "pending", lost |-> FALSE, unsafe |-> FALSE]
Eligible == i.route = 0 /\ (i.generation = 0 \/ (i.generation = 1 /\ i.user = "invited"))
Guard == i.route = 0 /\ (i.generation = 0 \/
    (Fault # "invite-drop-focus" /\ i.user = "invited" /\
        (i.generation = 1 \/ Fault = "invite-later-generation")) \/
    (Fault = "invite-other-user" /\ i.generation = 1))
StartFocus ==
    /\ i.focus = "idle" /\ i.generation = 0
    /\ i' = [i EXCEPT !.focus = "pending"]
FocusResult(user) ==
    /\ i.focus = "pending" /\ i.generation = 0
    /\ i' = [i EXCEPT !.focus = "done", !.generation = 1, !.user = user]
LaterSession(user) ==
    /\ i.generation = 1
    /\ i' = [i EXCEPT !.generation = 2, !.user = user]
LeaveRoute ==
    /\ i.route = 0
    /\ i' = [i EXCEPT !.route = 1]
DeliverInvite ==
    /\ i.invite = "pending"
    /\ i' = [i EXCEPT !.invite = IF Guard THEN "queued" ELSE "dropped",
        !.lost = @ \/ (Eligible /\ ~Guard)]
NavigateInvite ==
    /\ i.invite = "queued"
    /\ LET allowed == Guard \/ Fault = "invite-effect-guard" IN
        i' = [i EXCEPT !.invite = IF allowed THEN "navigated" ELSE "dropped",
            !.lost = @ \/ (Eligible /\ ~allowed), !.unsafe = @ \/ (allowed /\ ~Eligible)]
Next == StartFocus \/ LeaveRoute \/ DeliverInvite \/ NavigateInvite
    \/ (\E user \in {"invited", "other"} : FocusResult(user) \/ LaterSession(user))
Spec == Init /\ [][Next]_vars
EligibleInviteNotDropped == ~i.lost
InviteNavigationIsCurrent == ~i.unsafe
NeverNavigateAfterFocus == ~(i.generation = 1 /\ i.user = "invited" /\ i.invite = "navigated")
=============================================================================
