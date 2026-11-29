-------------------- MODULE FoldkitGenerations --------------------
EXTENDS Naturals, FiniteSets
CONSTANTS Users, MaxGenerations, CheckGeneration, RefuseCapturedGeneration,
  WaitForRelease, AdvanceGeneration, CheckAdmission, CaptureReconnect, KeepSocketActor
Anonymous == "anonymous"
Principals == Users \cup {Anonymous}
Operations == {"http", "collab"}
VARIABLES generation, phase, owner, cookie, changes, reason, stage, captured,
  declaration, stamp, resolved, actor, reconnects, accepted, sends, refusals,
  installations, released, retired, control
vars == <<generation,phase,owner,cookie,changes,reason,stage,captured,declaration,
  stamp,resolved,actor,reconnects,accepted,sends,refusals,installations,released,retired,control>>
Init ==
 /\ generation = 1 /\ phase = "active" /\ owner \in Users /\ cookie = owner
 /\ changes = 0 /\ reason = "none"
 /\ stage = [o \in Operations |-> "idle"]
 /\ captured = [o \in Operations |-> owner]
 /\ declaration = [o \in Operations |-> owner]
 /\ stamp = [o \in Operations |-> 0]
 /\ resolved = [o \in Operations |-> owner]
 /\ actor = [o \in Operations |-> owner]
 /\ reconnects = [o \in Operations |-> 0]
 /\ accepted = {} /\ sends = {} /\ refusals = {} /\ installations = {}
 /\ retired = {} /\ released = {} /\ control = "idle"
ChangeCookie ==
 /\ changes < 2 /\ \E p \in Principals: p # cookie /\ cookie' = p
 /\ changes' = changes + 1
 /\ UNCHANGED <<generation,phase,owner,reason,stage,captured,declaration,stamp,resolved,
      actor,reconnects,accepted,sends,refusals,installations,released,retired,control>>
Capture(o) ==
 /\ phase = "active" /\ stage[o] = "idle"
 /\ captured' = [captured EXCEPT ![o] = owner]
 /\ declaration' = [declaration EXCEPT ![o] = owner]
 /\ stamp' = [stamp EXCEPT ![o] = generation]
 /\ stage' = [stage EXCEPT ![o] = "captured"]
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,resolved,actor,reconnects,
      accepted,sends,refusals,installations,released,retired,control>>
Send(o) ==
 /\ stage[o] = "captured"
 /\ ((phase = "active" /\ stamp[o] = generation) \/ ~CheckGeneration)
 /\ stage' = [stage EXCEPT ![o] = "sent"]
 /\ resolved' = [resolved EXCEPT ![o] = cookie]
 /\ sends' = sends \cup {[kind |-> "domain", stamp |-> stamp[o], current |-> generation, phase |-> phase]}
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,captured,declaration,
      stamp,actor,reconnects,accepted,refusals,installations,released,retired,control>>
Admit(o) ==
 /\ stage[o] = "sent" /\ (declaration[o] = resolved[o] \/ ~CheckAdmission)
 /\ stage' = [stage EXCEPT ![o] = "accepted"]
 /\ actor' = [actor EXCEPT ![o] = resolved[o]]
 /\ accepted' = accepted \cup {[intent |-> captured[o], actor |-> resolved[o]]}
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,captured,declaration,
      stamp,resolved,reconnects,sends,refusals,installations,released,retired,control>>
Refuse(o) ==
 /\ stage[o] = "sent" /\ declaration[o] # resolved[o] /\ CheckAdmission
 /\ stage' = [stage EXCEPT ![o] = "refused"]
 /\ IF phase = "active" /\ (stamp[o] = generation \/ ~RefuseCapturedGeneration)
    THEN /\ phase' = "retiring" /\ reason' = "Unauthorized"
         /\ retired' = retired \cup {generation}
         /\ refusals' = refusals \cup {[reporter |-> stamp[o], affected |-> generation]}
    ELSE UNCHANGED <<phase,reason,retired,refusals>>
 /\ UNCHANGED <<generation,owner,cookie,changes,captured,declaration,stamp,resolved,
      actor,reconnects,accepted,sends,installations,released,control>>
\* update.ts:35-60 and root/program.tsx:150-163 retire the current generation.
Retire(why) ==
 /\ phase = "active"
 /\ phase' = "retiring" /\ reason' = why /\ retired' = retired \cup {generation}
 /\ UNCHANGED <<generation,owner,cookie,changes,stage,captured,declaration,stamp,resolved,
      actor,reconnects,accepted,sends,refusals,installations,released,control>>
ObserveChanged == cookie # owner /\ Retire("IdentityChanged")
Unauthorized == Retire("Unauthorized")
Logout == Retire("Logout")
LeavePrivate == Retire("BranchChanged")
ReadFailed == Retire("ReadFailed")
Release ==
 /\ phase = "retiring" /\ phase' = "released"
 /\ released' = released \cup {generation}
 /\ UNCHANGED <<generation,owner,cookie,changes,reason,stage,captured,declaration,stamp,
      resolved,actor,reconnects,accepted,sends,refusals,installations,retired,control>>
\* Recovery and sign-out send with an explicit declaration after retirement.
RecoverySend ==
 /\ phase = "retiring" /\ cookie = owner /\ control = "idle"
 /\ control' = "recovery"
 /\ sends' = sends \cup {[kind |-> "recovery", stamp |-> generation, current |-> generation, phase |-> phase]}
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,stage,captured,declaration,stamp,
      resolved,actor,reconnects,accepted,refusals,installations,released,retired>>
SignOutSend ==
 /\ phase = "released" /\ reason = "Logout" /\ control \in {"idle", "recovery"}
 /\ control' = "signout"
 /\ sends' = sends \cup {[kind |-> "signout", stamp |-> generation, current |-> generation, phase |-> phase]}
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,stage,captured,declaration,stamp,
      resolved,actor,reconnects,accepted,refusals,installations,released,retired>>
CanRead == (phase = "released" /\ (reason # "Logout" \/ control = "signout"))
           \/ (~WaitForRelease /\ phase = "retiring") \/ phase \in {"guest", "failed"}
Reenter ==
 /\ generation < MaxGenerations /\ CanRead /\ cookie \in Users
 /\ generation' = IF AdvanceGeneration THEN generation + 1 ELSE generation
 /\ owner' = cookie /\ phase' = "active" /\ reason' = "none"
 /\ installations' = installations \cup {[previous |-> generation, released |-> generation \in released \/ phase = "guest"]}
 /\ UNCHANGED <<cookie,changes,stage,captured,declaration,stamp,resolved,actor,reconnects,
      accepted,sends,refusals,released,retired,control>>
Guest ==
 /\ CanRead /\ cookie = Anonymous
 /\ generation < MaxGenerations /\ generation' = generation + 1 /\ phase' = "guest"
 /\ UNCHANGED <<owner,cookie,changes,reason,stage,captured,declaration,stamp,resolved,actor,
      reconnects,accepted,sends,refusals,installations,released,retired,control>>
ReadFailureSettled ==
 /\ phase = "released" /\ reason = "ReadFailed" /\ phase' = "failed"
 /\ UNCHANGED <<generation,owner,cookie,changes,reason,stage,captured,declaration,stamp,resolved,
      actor,reconnects,accepted,sends,refusals,installations,released,retired,control>>
Reconnect ==
 /\ stage["collab"] = "accepted" /\ reconnects["collab"] = 0
 /\ ((phase = "active" /\ stamp["collab"] = generation) \/ ~CheckGeneration)
 /\ stage' = [stage EXCEPT !["collab"] = "captured"]
 /\ declaration' = [declaration EXCEPT !["collab"] = IF CaptureReconnect THEN @ ELSE cookie]
 /\ reconnects' = [reconnects EXCEPT !["collab"] = 1]
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,captured,stamp,resolved,actor,
      accepted,sends,refusals,installations,released,retired,control>>
RetargetSocket ==
 /\ stage["collab"] = "accepted" /\ ~KeepSocketActor
 /\ actor' = [actor EXCEPT !["collab"] = cookie]
 /\ UNCHANGED <<generation,phase,owner,cookie,changes,reason,stage,captured,declaration,stamp,
      resolved,reconnects,accepted,sends,refusals,installations,released,retired,control>>
Next == ChangeCookie \/ ObserveChanged \/ Unauthorized \/ Logout \/ LeavePrivate \/ ReadFailed
 \/ Release \/ RecoverySend \/ SignOutSend \/ Reenter \/ Guest \/ ReadFailureSettled
 \/ Reconnect \/ RetargetSocket
 \/ (\E o \in Operations: Capture(o) \/ Send(o) \/ Admit(o) \/ Refuse(o))
Spec == Init /\ [][Next]_vars
\* ADR 0021:161-164 protects captured intent, not cancellation of sent writes.
IntentMatchesActor == \A a \in accepted: a.intent = a.actor
NoStaleSend == \A s \in sends: s.kind = "domain" => s.phase = "active" /\ s.stamp = s.current
NoStaleRefusal == \A r \in refusals: r.reporter = r.affected
ReleaseBeforeReentry == \A i \in installations: i.released
NoReopenRetiredGeneration == phase = "active" => generation \notin retired
SocketIdentityStable == stage["collab"] = "accepted" => actor["collab"] = captured["collab"]
=============================================================================
