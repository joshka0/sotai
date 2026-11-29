-------------------------- MODULE SessionTeardown ---------------------------
EXTENDS Naturals, FiniteSets

\* Bounded stage 3A2 safety contract. See source-review.md for the binding.
\* A generation names a private lifetime, not a user ID or a route.
CONSTANTS Principals, FirstPrincipal, MaxGeneration, PendingEdits, Fault

Generations == 1..MaxGeneration
Channels == {"island", "subscription", "query", "toast", "events"}
CallbackKinds == Channels \ {"island"}
MailKinds == CallbackKinds \cup {"unauthorized", "session", "wake", "release"}
Faults == {"none", "island-wait", "subscription-wait", "events-wait",
          "cache-clear", "query-callback", "toast-callback",
          "subscription-callback", "events-message", "failed-signout",
          "offline-wait", "offline-ack", "offline-restart", "durable-purge",
          "stale-unauthorized", "stale-session", "stale-release"}
ASSUME /\ FirstPrincipal \in Principals
       /\ Principals \cap {"none", "pending", "guest", "error"} = {}
       /\ MaxGeneration >= 2
       /\ PendingEdits # {}
       /\ Fault \in Faults

EmptyMail == [owner |-> 0, kind |-> "none", answer |-> "none"]
EmptyVisible == [k \in Channels |-> {}]

VARIABLES session, retired, resources, visible, offline, mail, durable,
          committed, committedAfterStop, staleControl, droppedAcrossTwo
vars == <<session, retired, resources, visible, offline, mail, durable,
          committed, committedAfterStop, staleControl, droppedAcrossTwo>>

Active(g) == session.phase = "active" /\ session.generation = g
LiveGeneration == IF session.phase = "active" THEN {session.generation} ELSE {}

TypeOK ==
    /\ session \in [generation : Generations, principal : Principals \cup {"none"},
          phase : {"active", "retiring", "checking", "guest", "error"},
          signout : {"none", "pending", "ok", "failed"},
          lastSignout : {"none", "ok", "failed"},
          auth : Principals \cup {"none", "pending", "guest", "error"},
          guestBasis : {"none", "auth-read", "signout-failure"}]
    /\ retired \subseteq Generations
    /\ resources \in [{"islands", "subscriptions", "events", "clients"}
                      -> SUBSET Generations]
    /\ visible \in [Channels -> SUBSET Generations]
    /\ offline \in [{"live", "runs", "queued", "joined"} -> SUBSET Generations]
    /\ mail \in [owner : 0..MaxGeneration, kind : MailKinds \cup {"none"},
                 answer : Principals \cup {"none"}]
    /\ durable \subseteq PendingEdits
    /\ committed \subseteq Generations
    /\ committedAfterStop \subseteq committed
    /\ staleControl \in BOOLEAN
    /\ droppedAcrossTwo \in BOOLEAN

Init ==
    /\ session = [generation |-> 1, principal |-> FirstPrincipal,
          phase |-> "active", signout |-> "none", lastSignout |-> "none",
          auth |-> "none", guestBasis |-> "none"]
    /\ retired = {}
    /\ resources = [k \in {"islands", "subscriptions", "events", "clients"}
                     |-> {1}]
    /\ visible = [EmptyVisible EXCEPT !["island"] = {1}]
    /\ offline = [live |-> {1}, runs |-> {}, queued |-> {}, joined |-> {}]
    /\ mail = EmptyMail
    /\ durable = PendingEdits
    /\ committed = {}
    /\ committedAfterStop = {}
    /\ staleControl = FALSE
    /\ droppedAcrossTwo = FALSE

\* Withdraw all private views and outputs when retirement starts. Physical
\* React disposal, subscription release, cache disposal and offline join
\* remain separate steps. They can finish in any order.
Retire(reason, consume) ==
    /\ session.phase = "active"
    /\ session.generation < MaxGeneration
    /\ session' = [session EXCEPT !.phase = "retiring", !.auth = "none",
          !.guestBasis = "none",
          !.signout = IF reason = "logout" THEN "pending" ELSE "none"]
    /\ retired' = retired \cup {session.generation}
    /\ visible' = EmptyVisible
    /\ durable' = IF Fault = "durable-purge" THEN {} ELSE durable
    /\ mail' = IF consume THEN EmptyMail ELSE mail
    /\ staleControl' = (staleControl \/ (consume /\ mail.owner # session.generation))
    /\ UNCHANGED <<resources, offline, committed, committedAfterStop, droppedAcrossTwo>>

Release(g, kind) ==
    /\ g \in retired
    /\ g \in resources[kind]
    /\ resources' = [resources EXCEPT ![kind] = @ \ {g}]
    \* A duplicate Mount completion can remain queued after physical disposal.
    /\ mail' = IF kind = "islands" /\ mail.kind = "none"
               THEN [owner |-> g, kind |-> "release", answer |-> "none"]
               ELSE mail
    /\ UNCHANGED <<session, retired, visible, offline, durable, committed,
                   committedAfterStop, staleControl, droppedAcrossTwo>>

\* runs includes the run's mutable callbacks, persistence waits, room
\* handoff, and headless flush handles. Removing listeners is not RunSettles.
StartRun ==
    /\ session.phase = "active"
    /\ session.generation \in offline.live \ offline.runs
    /\ offline' = [offline EXCEPT !.runs = @ \cup {session.generation}]
    /\ UNCHANGED <<session, retired, resources, visible, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

QueueWake ==
    /\ session.phase = "active"
    /\ session.generation \in offline.live \ offline.queued
    /\ offline' = [offline EXCEPT !.queued = @ \cup {session.generation}]
    /\ UNCHANGED <<session, retired, resources, visible, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

Wake(g) ==
    /\ g \in offline.queued
    /\ Active(g)
    /\ offline' = [offline EXCEPT !.queued = @ \ {g}, !.runs = @ \cup {g}]
    /\ UNCHANGED <<session, retired, resources, visible, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

StopSources(g) ==
    /\ g \in retired \cap offline.queued
    /\ offline' = [offline EXCEPT !.queued = @ \ {g}]
    /\ UNCHANGED <<session, retired, resources, visible, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

\* A remote commit can win a race with cancellation. No client/server ACK
\* protocol is assumed here. These records still have no confirmed ACK.
ServerCommit(g) ==
    /\ g \in offline.runs \ committed
    /\ committed' = committed \cup {g}
    /\ committedAfterStop' = IF g \in retired THEN committedAfterStop \cup {g}
                            ELSE committedAfterStop
    /\ UNCHANGED <<session, retired, resources, visible, offline, mail,
                   durable, staleControl, droppedAcrossTwo>>

RunSettles(g) ==
    /\ g \in offline.runs
    /\ offline' = [offline EXCEPT !.runs = @ \ {g}]
    /\ UNCHANGED <<session, retired, resources, visible, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

JoinOffline(g) ==
    /\ g \in retired \cap offline.live
    /\ Fault = "offline-ack" \/ g \notin (offline.runs \cup offline.queued)
    /\ offline' = [offline EXCEPT !.live = @ \ {g}, !.joined = @ \cup {g}]
    /\ UNCHANGED <<session, retired, resources, visible, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

Barrier ==
    /\ Fault = "island-wait" \/ resources.islands = {}
    /\ Fault = "subscription-wait" \/ resources.subscriptions = {}
    /\ Fault = "events-wait" \/ resources.events = {}
    /\ Fault = "cache-clear" \/ resources.clients = {}
    /\ Fault = "offline-wait" \/ retired \subseteq offline.joined

CompleteSignOut(result) ==
    /\ session.phase = "retiring"
    /\ session.signout = "pending"
    /\ session' = [session EXCEPT !.signout = result, !.lastSignout = result,
          !.phase = IF Fault = "failed-signout" /\ result = "failed"
                    THEN "guest" ELSE @,
          !.guestBasis = IF Fault = "failed-signout" /\ result = "failed"
                         THEN "signout-failure" ELSE @]
    /\ UNCHANGED <<retired, resources, visible, offline, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

ReadAuth ==
    /\ session.phase \in {"retiring", "guest", "error"}
    /\ session.signout # "pending"
    /\ Barrier
    /\ session' = [session EXCEPT !.phase = "checking", !.auth = "pending",
                                  !.guestBasis = "none"]
    /\ UNCHANGED <<retired, resources, visible, offline, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

AuthResult(answer) ==
    /\ session.phase = "checking"
    /\ session.auth = "pending"
    /\ session' = [session EXCEPT !.auth = answer,
                                  !.phase = IF answer = "error" THEN "error" ELSE @]
    /\ UNCHANGED <<retired, resources, visible, offline, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

Admit ==
    /\ session.phase = "checking"
    /\ session.auth \in Principals
    /\ session.generation < MaxGeneration
    /\ Barrier
    /\ LET next == session.generation + 1 IN
       /\ session' = [session EXCEPT !.generation = next, !.principal = session.auth,
             !.phase = "active", !.auth = "none", !.signout = "none"]
       /\ resources' = [k \in DOMAIN resources |-> resources[k] \cup {next}]
       /\ visible' = [visible EXCEPT !["island"] = {next}]
       /\ offline' = [offline EXCEPT !.live = @ \cup {next}]
    /\ UNCHANGED <<retired, mail, durable, committed, committedAfterStop,
                   staleControl, droppedAcrossTwo>>

AdmitGuest ==
    /\ session.phase = "checking"
    /\ session.auth = "guest"
    /\ Barrier
    /\ session' = [session EXCEPT !.phase = "guest", !.principal = "none",
                                  !.guestBasis = "auth-read"]
    /\ UNCHANGED <<retired, resources, visible, offline, mail, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

\* One arbitrary callback is held across any number of retirements in the
\* bound. owner is captured when work starts, not when delivery occurs.
Enqueue(kind, answer) ==
    /\ session.phase = "active"
    /\ mail.kind = "none"
    /\ mail' = [owner |-> session.generation, kind |-> kind, answer |-> answer]
    /\ UNCHANGED <<session, retired, resources, visible, offline, durable,
                   committed, committedAfterStop, staleControl, droppedAcrossTwo>>

DropMail ==
    /\ mail.kind # "none"
    /\ mail' = EmptyMail
    /\ droppedAcrossTwo' = (droppedAcrossTwo \/ (mail.owner + 2 <= session.generation))
    /\ UNCHANGED <<session, retired, resources, visible, offline, durable,
                   committed, committedAfterStop, staleControl>>

CallbackGuard == Active(mail.owner)
    \/ (mail.kind = "query" /\ Fault = "query-callback")
    \/ (mail.kind = "toast" /\ Fault = "toast-callback")
    \/ (mail.kind = "subscription" /\ Fault = "subscription-callback")
    \/ (mail.kind = "events" /\ Fault = "events-message")

DeliverCallback ==
    /\ mail.kind \in CallbackKinds
    /\ IF CallbackGuard THEN
         /\ visible' = [visible EXCEPT ![mail.kind] = {mail.owner}]
         /\ mail' = EmptyMail
         /\ UNCHANGED <<session, retired, resources, offline, durable, committed,
                        committedAfterStop, staleControl, droppedAcrossTwo>>
       ELSE DropMail

DeliverWake ==
    /\ mail.kind = "wake"
    /\ IF (Active(mail.owner) /\ mail.owner \in offline.live)
           \/ Fault = "offline-restart" THEN
         /\ offline' = [offline EXCEPT !.runs = @ \cup {mail.owner}]
         /\ mail' = EmptyMail
         /\ UNCHANGED <<session, retired, resources, visible, durable, committed,
                        committedAfterStop, staleControl, droppedAcrossTwo>>
       ELSE DropMail

DeliverControl ==
    /\ mail.kind \in {"unauthorized", "session"}
    /\ IF (Active(mail.owner) /\ (mail.kind = "unauthorized" \/ mail.answer # session.principal))
           \/ (session.phase = "active" /\ mail.owner # session.generation /\
               ((Fault = "stale-unauthorized" /\ mail.kind = "unauthorized") \/
                (Fault = "stale-session" /\ mail.kind = "session")))
       THEN Retire("recheck", TRUE)
       ELSE DropMail

DeliverRelease ==
    /\ mail.kind = "release"
    /\ resources' = [resources EXCEPT !.islands = @ \
          {IF Fault = "stale-release" THEN session.generation ELSE mail.owner}]
    /\ mail' = EmptyMail
    /\ UNCHANGED <<session, retired, visible, offline, durable, committed,
                   committedAfterStop, staleControl, droppedAcrossTwo>>

Next ==
    \/ Retire("logout", FALSE)
    \/ Retire("recheck", FALSE)
    \/ \E g \in Generations, k \in DOMAIN resources : Release(g, k)
    \/ StartRun \/ QueueWake
    \/ \E g \in Generations : Wake(g) \/ StopSources(g) \/ ServerCommit(g)
                              \/ RunSettles(g) \/ JoinOffline(g)
    \/ \E result \in {"ok", "failed"} : CompleteSignOut(result)
    \/ ReadAuth
    \/ \E answer \in Principals \cup {"guest", "error"} : AuthResult(answer)
    \/ Admit \/ AdmitGuest
    \/ \E kind \in MailKinds \ {"release", "session"} : Enqueue(kind, "none")
    \/ \E answer \in Principals : Enqueue("session", answer)
    \/ DeliverCallback \/ DeliverWake \/ DeliverControl \/ DeliverRelease

Spec == Init /\ [][Next]_vars

PrivateIslandsAreCurrent ==
    /\ visible["island"] \subseteq LiveGeneration
    /\ session.phase = "active" => resources.islands = LiveGeneration
SubscriptionsAreCurrent ==
    /\ visible["subscription"] \subseteq LiveGeneration
    /\ session.phase = "active" => resources.subscriptions = LiveGeneration
QueryCallbacksAreCurrent == visible["query"] \subseteq LiveGeneration
ToastsAreCurrent == visible["toast"] \subseteq LiveGeneration
EventMessagesAreCurrent == visible["events"] \subseteq LiveGeneration
QueryClientIsFresh == session.phase = "active" => resources.clients = LiveGeneration
OneEventsOwner ==
    /\ Cardinality(resources.events) <= 1
    /\ session.phase = "active" => resources.events = LiveGeneration
FailedSignOutNeverInventsGuest == session.phase = "guest" => session.guestBasis = "auth-read"
OfflineStopIsJoined == offline.joined \cap (offline.live \cup offline.runs \cup offline.queued) = {}
OfflineJoinedBeforeAdmission == session.phase = "active" =>
    /\ retired \subseteq offline.joined
    /\ retired \cap (offline.live \cup offline.runs \cup offline.queued) = {}
PendingEditsSurviveTeardown == PendingEdits \subseteq durable
SessionSignalsAreCurrent == ~staleControl

\* Negated reachability targets. A witness must violate its named target.
NeverReadmitAfterFailedSignOut == ~(session.phase = "active" /\ session.generation = 2
    /\ session.principal = FirstPrincipal /\ session.lastSignout = "failed")
NeverAdmitAfterCanceledCommit == ~(session.phase = "active" /\ session.generation = 2
    /\ 1 \in committedAfterStop /\ 1 \in offline.joined)
NeverDropAcrossTwoAdmissions == ~droppedAcrossTwo
=============================================================================
