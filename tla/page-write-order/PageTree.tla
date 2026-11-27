------------------------------ MODULE PageTree ------------------------------
(* Mirror-free subtree model. A parent move or delete locks both rows   *)
(* inside the authz tail and commits every path and revision together.   *)
(* A child PUT races with these operations. No disk state exists.        *)
EXTENDS Integers, FiniteSets, Sequences

CONSTANTS
    TActive,          \* requests in this run: subset of {"cput", "move", "del"}
    ChildRevBump,     \* rule 16: a parent's write increments every descendant's rev
    TreeUsesAuthz    \* rule 12: structural writes run in the authz tail

TPages == {"P", "C"}
TReqs == {"cput", "move", "del"}
VARIABLES
    ploc,     \* P's path: "a" or "b"
    tdel,     \* the subtree is in the trash
    trev,     \* [TPages -> rev]
    seenLoc,  \* ghost: [TPages -> the page's location when its rev last changed]
    cbody,    \* C's body: "c0" or "c1"
    lock,     \* [TPages -> holder of the row lock, or "none"]
    tauthz,   \* holder of the authz tail, or "none"
    tpc,      \* [TReqs -> state]
    torder    \* [TReqs -> the order in which the request locks rows]

tvars == <<ploc, tdel, trev, seenLoc, cbody, lock, tauthz, tpc, torder>>

LocAt(p, pl, del) ==
    IF del THEN (IF p = "P" THEN "tP" ELSE "tC")
    ELSE IF p = "P" THEN pl ELSE pl \o "/c"
TLoc(p) == LocAt(p, ploc, tdel)
TBody(p) == IF p = "P" THEN "p0" ELSE cbody
TInit ==
    /\ ploc = "a" /\ tdel = FALSE
    /\ trev = [p \in TPages |-> 0]
    /\ seenLoc = [p \in TPages |-> LocAt(p, "a", FALSE)]
    /\ cbody = "c0"
    /\ lock = [p \in TPages |-> "none"]
    /\ tauthz = "none"
    /\ tpc = [r \in TReqs |-> "idle"]
    /\ torder = [r \in TReqs |-> <<"P", "C">>]

----------------------------------------------------------------------------
(* REST PUT on the child                                                   *)
----------------------------------------------------------------------------

PutLock ==
    /\ "cput" \in TActive /\ tpc["cput"] = "idle" /\ lock["C"] = "none"
    /\ lock' = [lock EXCEPT !["C"] = "cput"]
    /\ tpc' = [tpc EXCEPT !["cput"] = "commit"]
    /\ UNCHANGED <<ploc, tdel, trev, seenLoc, cbody, tauthz, torder>>

PutCommit ==
    /\ tpc["cput"] = "commit"
    /\ lock' = [lock EXCEPT !["C"] = "none"]
    /\ tpc' = [tpc EXCEPT !["cput"] = "done"]
    /\ IF tdel
       THEN UNCHANGED <<cbody, trev, seenLoc>>
       ELSE /\ cbody' = "c1"
            /\ trev' = [trev EXCEPT !["C"] = @ + 1]
            /\ seenLoc' = [seenLoc EXCEPT !["C"] = TLoc("C")]
    /\ UNCHANGED <<ploc, tdel, tauthz, torder>>

----------------------------------------------------------------------------
(* Move and delete of P with its subtree: authz tail, then both rows       *)
----------------------------------------------------------------------------

\* The request joins the authz tail and picks its row order. A move locks
\* P first; a delete may lock either row first.
Start(r) ==
    /\ r \in TActive /\ tpc[r] = "idle"
    /\ IF TreeUsesAuthz
       THEN tauthz = "none" /\ tauthz' = r
       ELSE UNCHANGED tauthz
    /\ \E o \in (IF r = "move" THEN {<<"P", "C">>} ELSE {<<"P", "C">>, <<"C", "P">>}) :
         torder' = [torder EXCEPT ![r] = o]
    /\ tpc' = [tpc EXCEPT ![r] = "1"]
    /\ UNCHANGED <<ploc, tdel, trev, seenLoc, cbody, lock>>

LockRow(r, i, next) ==
    LET p == torder[r][IF i = "1" THEN 1 ELSE 2] IN
    /\ tpc[r] = i /\ lock[p] = "none"
    /\ lock' = [lock EXCEPT ![p] = r]
    /\ tpc' = [tpc EXCEPT ![r] = next]
    /\ UNCHANGED <<ploc, tdel, trev, seenLoc, cbody, tauthz, torder>>

Bumped(p) == p = "P" \/ ChildRevBump

\* One transaction: node rows, revs (and the authz event).
SubtreeCommit(r, newLoc, newDel) ==
    /\ tpc[r] = "commit"
    /\ lock' = [p \in TPages |-> "none"]
    /\ tauthz' = IF TreeUsesAuthz THEN "none" ELSE tauthz
    /\ tpc' = [tpc EXCEPT ![r] = "done"]
    /\ IF tdel
       THEN UNCHANGED <<ploc, tdel, trev, seenLoc>>
       ELSE /\ ploc' = newLoc
            /\ tdel' = newDel
            /\ trev' = [p \in TPages |-> IF Bumped(p) THEN trev[p] + 1 ELSE trev[p]]
            /\ seenLoc' = [p \in TPages |->
                             IF Bumped(p) THEN LocAt(p, newLoc, newDel) ELSE seenLoc[p]]
    /\ UNCHANGED <<cbody, torder>>

MoveStart   == Start("move")
MoveLock1   == LockRow("move", "1", "2")
MoveLock2   == LockRow("move", "2", "commit")
MoveCommitT == SubtreeCommit("move", "b", FALSE)
DelStart    == Start("del")
DelLock1    == LockRow("del", "1", "2")
DelLock2    == LockRow("del", "2", "commit")
DelCommitT  == SubtreeCommit("del", ploc, TRUE)

TQuiet == \A r \in TReqs : tpc[r] \in {"idle", "done"}

TNext ==
    \/ PutLock \/ PutCommit
    \/ MoveStart \/ MoveLock1 \/ MoveLock2 \/ MoveCommitT
    \/ DelStart \/ DelLock1 \/ DelLock2 \/ DelCommitT
    \/ (TQuiet /\ UNCHANGED tvars)

TSpec ==
    /\ TInit /\ [][TNext]_tvars
    /\ WF_tvars(PutCommit)
    /\ WF_tvars(MoveLock1) /\ WF_tvars(MoveLock2) /\ WF_tvars(MoveCommitT)
    /\ WF_tvars(DelLock1) /\ WF_tvars(DelLock2) /\ WF_tvars(DelCommitT)

----------------------------------------------------------------------------
(* Properties                                                              *)
----------------------------------------------------------------------------

\* Rule 16, rev half: a page's location changes only with a new rev of that
\* page. A parent move that leaves a child's rev alone fails here.
TreeRevFollowsPath == \A p \in TPages : seenLoc[p] = TLoc(p)

\* A begun move or delete completes.
TreeBegunCompletes ==
    /\ tpc["move"] \in {"1", "2", "commit"} ~> tpc["move"] = "done"
    /\ tpc["del"] \in {"1", "2", "commit"} ~> tpc["del"] = "done"
=============================================================================
