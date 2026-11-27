---------------------------- MODULE PageRequests ----------------------------
(* REST PUT (two of them), MCP update, restore of a version, move, delete,  *)
(* restore from trash, and the late writes of the rule 6 and 15 mutants.    *)
EXTENDS PageState


\* The request starts its transaction: SELECT ... FOR UPDATE.
BodyLock(a) ==
    /\ a \in Active /\ pc[a] = "idle" /\ rowLock = "none"
    /\ rowLock' = a
    /\ pc' = [pc EXCEPT ![a] = "commit"]
    /\ UNCHANGED <<dbVars, authz, roomVars, timeVars, replaceKilled, lastRestore>>

\* Rule 13: a replace applies to the locked snapshot merged with the live
\* room, and the room then applies the result (applyMarkdownUpdate).
ViaRoom == ReplaceThroughRoom /\ roomOpen
Base == IF ViaRoom THEN Merge(pgDoc, roomDoc) ELSE pgDoc
\* Everything live at the moment of the request, in Postgres or in the room.
LiveNow == Alive(pgDoc) \cup (IF roomOpen THEN Alive(roomDoc) ELSE {})

\* The text the request writes. A REST PUT and the MCP update_page send a
\* whole body (collab.editDocBody). A link rewrite after a move
\* (rewriteLinksAfterMove) changes "l" in the text it reads: a
\* read-modify-write. A restore writes a version.
Target(a, v) ==
    CASE a = "put"  -> {"p"}
      [] a = "put2" -> {"a", "q"}
      [] a = "mcp"  -> {"m"}
      [] a = "relink" -> Text(Base) \cup {"l"}
      [] a = "restore" -> v
\* What the request must remove by its meaning: for the link rewrite
\* nothing, for the others every live item whose text is not in the target.
SpecKilled(a, v) ==
    IF a = "relink" THEN {} ELSE {i \in LiveNow : i[1] \notin Target(a, v)}

BodyNew(a, v) ==
    IF a = "restore" /\ ~ReplaceKeepsTombstones
    THEN Fresh(v, Gen.restore)
    ELSE Replace(Base, Target(a, v), Gen[a])
\* The items the request read before it removed any.
BodyObserved(a) == Alive(Base)

BodyCommit(a) ==
    /\ pc[a] = "commit" /\ rowLock = a
    /\ rowLock' = "none"
    /\ pc' = [pc EXCEPT ![a] = "done"]
    /\ IF RefusedDeleted
       THEN UNCHANGED <<dbVars, roomPend, replaceKilled, lastRestore>>
       ELSE \E v \in (IF a = "restore" THEN {x.body : x \in versions} ELSE {{}}) :
              LET new == BodyNew(a, v) IN
              /\ Commit(a, new, new, pgLoc, pgDel, BodyObserved(a), TRUE, FALSE, TRUE)
              \* afterCommit: the room applies the result in a later step.
              /\ roomPend' = IF ViaRoom THEN Merge(roomPend, new) ELSE roomPend
              /\ replaceKilled' = IF a \in {"restore", "relink"} THEN replaceKilled
                                   ELSE replaceKilled \cup SpecKilled(a, v)
              /\ lastRestore' = IF a = "restore"
                                THEN [rev |-> pgRev + 1, body |-> v,
                                      killed |-> SpecKilled(a, v)]
                                ELSE lastRestore
    /\ UNCHANGED <<authz, roomOpen, roomCycles, roomDoc, dirty, fpc, fRead, fNew, fails, timeVars>>

----------------------------------------------------------------------------
(* Move (also rename), delete to trash, restore from trash                 *)
----------------------------------------------------------------------------

\* Which lock a structural write takes first. Rule 12 mutant: delete and
\* restore from trash lock the row first.
FirstIsAuthz(s) == AuthzBeforeRow \/ s = "move"

\* The first lock also starts the request.
TakeFirst(s, from, to) ==
    /\ s \in Active /\ pc[s] = from
    /\ IF FirstIsAuthz(s)
       THEN authz = "none" /\ authz' = s /\ UNCHANGED rowLock
       ELSE rowLock = "none" /\ rowLock' = s /\ UNCHANGED authz
    /\ pc' = [pc EXCEPT ![s] = to]
    /\ UNCHANGED <<dbVars, roomVars, timeVars, replaceKilled, lastRestore>>

\* store.ts:133-139: admission can refuse while the authorization lock is held.
CredentialRefuse(s) ==
    /\ s \in {"move", "trash"} /\ authz = s
    /\ pc[s] \in {"l2", "d2", "r2"}
    /\ authz' = "none" /\ rowLock' = IF rowLock = s THEN "none" ELSE rowLock
    /\ pc' = [pc EXCEPT ![s] = "refused"]
    /\ UNCHANGED <<dbVars, roomVars, timeVars, replaceKilled, lastRestore>>

\* Admission completes before the page-row lock can start waiting.
AdmittedState(s) == IF s = "move" THEN "lrow" ELSE IF pc[s] = "d2" THEN "drow" ELSE "rrow"
CredentialAdmit(s) ==
    /\ FirstIsAuthz(s) /\ authz = s /\ pc[s] \in {"l2", "d2", "r2"}
    /\ pc' = [pc EXCEPT ![s] = AdmittedState(s)]
    /\ UNCHANGED <<dbVars, rowLock, authz, roomVars, timeVars, replaceKilled, lastRestore>>

TakeSecond(s, from, to) ==
    /\ pc[s] = from
    /\ IF FirstIsAuthz(s)
       THEN rowLock = "none" /\ rowLock' = s /\ UNCHANGED authz
       ELSE authz = "none" /\ authz' = s /\ UNCHANGED rowLock
    /\ pc' = [pc EXCEPT ![s] = to]
    /\ UNCHANGED <<dbVars, roomVars, timeVars, replaceKilled, lastRestore>>

StructCommitDoc(s, from, to, loc, del, explicit, doc, snap, observed, stores) ==
    /\ pc[s] = from /\ rowLock = s /\ authz = s
    /\ rowLock' = "none" /\ authz' = "none"
    /\ pc' = [pc EXCEPT ![s] = to]
    /\ Commit(s, doc, snap, loc, del, observed, explicit, TRUE, stores)
    \* afterCommit of a delete closes the room. It runs before the authz tail
    \* lets the next structural write in (authorizationTransaction).
    /\ roomOpen' = IF del THEN FALSE ELSE roomOpen
    /\ UNCHANGED <<roomDoc, roomCycles, roomPend, dirty, fpc, fRead, fNew, fails, timeVars, replaceKilled, lastRestore>>

StructCommit(s, from, to, loc, del, explicit) ==
    StructCommitDoc(s, from, to, loc, del, explicit, bodyDoc, pgDoc, {}, FALSE)

OtherPath == CHOOSE p \in Paths : p # pgLoc

\* Rule 18 mutant: use an old cached body instead of the locked row.
\* The historical mutant filename is untrash-reads-file; no file exists.
UntrashDoc == Replace(pgDoc, Text(Doc0), Gen.untrash)

MoveFirst   == TakeFirst("move", "idle", "l2")
MoveSecond  == TakeSecond("move", "lrow", "c")
MoveAbort   == /\ pc["move"] = "c" /\ rowLock = "move" /\ authz = "move" /\ pgDel
               /\ rowLock' = "none" /\ authz' = "none"
               /\ pc' = [pc EXCEPT !["move"] = "done"]
               /\ UNCHANGED <<dbVars, roomVars, timeVars, replaceKilled,
                              lastRestore>>
MoveCommit  == ~pgDel /\ StructCommit("move", "c", "done", OtherPath, FALSE, TRUE)
DelFirst    == TakeFirst("trash", "idle", "d2")
DelSecond   == TakeSecond("trash", IF FirstIsAuthz("trash") THEN "drow" ELSE "d2", "dc")
DelCommit   == StructCommit("trash", "dc", "deleted", pgLoc, TRUE, FALSE)
UndelFirst  == TakeFirst("trash", "deleted", "r2")
UndelSecond == TakeSecond("trash", IF FirstIsAuthz("trash") THEN "rrow" ELSE "r2", "rc")
UndelCommit ==
    IF UndelReadsRow
    THEN StructCommit("trash", "rc", "done", pgLoc, FALSE, TRUE)
    ELSE StructCommitDoc("trash", "rc", "done", pgLoc, FALSE, TRUE,
                         UntrashDoc, UntrashDoc,
                         {i \in Alive(pgDoc) : i[1] \in Text(Doc0)}, TRUE)

\* Rule 6 mutant only: an explicit version is inserted after the commit.
LateVersion ==
    /\ \E r \in verJobs :
         /\ versions' = versions \cup {[rev |-> r, body |-> pgBody]}
         /\ verJobs' = verJobs \ {r}
    /\ UNCHANGED <<pgDoc, pgBody, bodyDoc, pgRev, pgLoc, pgDel, authzEvents, authzLate, hist,
                   everAlive, replaced, explicitRevs, ahead, aheadWrites, rowLock, authz, roomVars,
                   timeVars, reqVars>>

\* Rule 15 mutant only: the authorization event commits in a second
\* transaction after the content.
LateAuthzEvent ==
    /\ \E r \in authzLate : /\ authzLate' = authzLate \ {r}
                           /\ authzEvents' = authzEvents \cup {r}
    /\ UNCHANGED <<pgDoc, pgBody, bodyDoc, pgRev, pgLoc, pgDel, versions, verJobs,
                   hist, everAlive, replaced, explicitRevs, ahead, aheadWrites, rowLock, authz,
                   roomVars, timeVars, reqVars>>
=============================================================================
