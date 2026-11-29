----------------------------- MODULE IndexState -----------------------------
(* The derived page index: title and search stamps, front matter, headings, *)
(* blocks, tags and link rows, written after a content commit.              *)
(*                                                                          *)
(* Protocol = "main" models the code at the sync commit (see the verify     *)
(* skill). Protocol = "design" models ADR 0025.                            *)
(*                                                                          *)
(* Text is abstract: the text of revision r is r. A link's resolution is   *)
(* the path version of its target that the resolver saw. A fragment check *)
(* is the heading revision of its target that the resolver saw.            *)
(*                                                                          *)
(* Resources: a bounded connection pool and Postgres row locks: page_content *)
(* (C, exclusive), pages_index (I, with the modes KS = FOR KEY SHARE,       *)
(* NKU = FOR NO KEY UPDATE, U = FOR UPDATE) and the link rows of a source  *)
(* page (L, exclusive). Postgres detects a cycle of row-lock waits and     *)
(* aborts one member (PgAbort). Nobody detects a wait for a pool           *)
(* connection: when every process waits, TLC reports a deadlock.            *)
EXTENDS Integers, FiniteSets, Sequences, TLC

CONSTANTS
    Pages, Space, Links,   \* page ids; [Pages -> space]; <<source, target>> links
    Writers, WPage, WKind, \* writers; [Writers -> Pages]; flush, rest or prop
    Mover, MovedPage,      \* one rename of MovedPage (path key change)
    MoveRewrites, RewriteSource, \* the rename rewrites RewriteSource's body
    Deleter, DeletedPage,  \* design: one deletion of DeletedPage
    Reader, ReadPage,      \* one metadata read of ReadPage
    SweeperCount,          \* design: sweepers (one per replica); 0 = none
    PoolSize,              \* pg Pool max (production: 10, the pg default)
    MaxFail,               \* index steps that may fail (database error, crash)
    MaxAttempts,           \* design: index attempts per run (foreground bound)
    BadPage, ParseCap,     \* BadPage's body is invalid from rev 2 on
    GenStart,              \* [space -> first generation]; 0 = the space is absent
    Protocol,              \* "main" or "design"
    PhysOrder,             \* sequence of Pages: one statement's link-row order
    \* Design rules. Every passing design instance sets all TRUE.
    CasChecksRev,          \* R1: index only the revision current under the lock
    StampsInCas,           \* R1: no stamp outside the compare-and-set
    ContentBeforeIndexRow, \* R5: content row, then index row
    TargetNoWait,          \* R5: target FOR KEY SHARE NOWAIT before own link rows
    GenBeforeTargets,      \* R3: read the generation before the targets
    StructBumpsGen,        \* R3: a structural change bumps its space generation
    AbsentStamped,         \* R3: an absent space is recorded as generation 0
    ReadTimeFragments,     \* R2: fragments are not stored
    ParseCapped,           \* R4: a page that fails to parse stops being retried
    ReadOneSnapshot,       \* R7: a metadata read is one snapshot
    LeaseExpires,          \* R4: a sweeper's claim lease expires
    TxClientOnly           \* R6: a transaction never takes a second pool connection

None == "none"
Never == 99   \* AbsentStamped = FALSE: a recorded generation that never goes stale
Movers == IF Mover THEN {"mover"} ELSE {}
Deleters == IF Deleter /\ Protocol = "design" THEN {"deleter"} ELSE {}
Readers == IF Reader THEN {"reader"} ELSE {}
Sweepers == CASE Protocol # "design" \/ SweeperCount = 0 -> {}
               [] SweeperCount = 1 -> {"s1"}
               [] OTHER -> {"s1", "s2"}
Procs == Writers \cup Movers \cup Deleters \cup Readers \cup Sweepers
Spaces == {Space[p] : p \in Pages}
OwnLinks(p) == {l \in Links : l[1] = p}
InLinks(p) == {l \in Links : l[2] = p}
FragStored == Protocol = "main" \/ ~ReadTimeFragments
PooledApply == Protocol = "main" \/ ~TxClientOnly
Min(a, b) == IF a < b THEN a ELSE b

VARIABLES
    rev,      \* committed page_content.rev
    pathVer,  \* version of the page's path or existence (rename, delete)
    gen,      \* design: space_index_gen.gen; 0 = no row (absent space)
    ixRev,    \* design: indexed_rev
    ixText,   \* revision whose text the title/search/order/icon stamps hold
    ixMeta,   \* revision whose text the headings, blocks, tags, link rows hold
    ixFm,     \* revision whose front matter pages_index.frontmatter holds
    lnk,      \* [Links -> path version of the target seen; -1 provisional]
    lnkGen,   \* design: [Links -> generation of the target space seen]
    frg,      \* [Links -> heading revision of the target seen; -1 provisional]
    conns,    \* [Procs -> connections held]
    lockC, lockL, \* [Pages -> holder or None]
    lockI,    \* [Pages -> set of <<holder, mode>>]
    pc,
    loc,      \* per-process locals
    fails,
    aborts,   \* transactions Postgres aborted for a deadlock
    ext       \* deleted pages, parse failures, sweeper leases, the reader's result

vars == <<rev, pathVer, gen, ixRev, ixText, ixMeta, ixFm, lnk, lnkGen, frg,
          conns, lockC, lockI, lockL, pc, loc, fails, aborts, ext>>
ixVars == <<ixRev, ixText, ixMeta, ixFm, lnk, lnkGen, frg>>

InUse == Cardinality({q \in Procs : conns[q] = 1})
CanConnect == InUse < PoolSize

\* pages_index lock modes: KEY SHARE conflicts only with UPDATE.
IConf(m1, m2) == m1 = "U" \/ m2 = "U" \/ (m1 = "NKU" /\ m2 = "NKU")
CanI(q, p, m) == \A h \in lockI[p] : h[1] = q \/ ~IConf(m, h[2])
TakeI(q, p, m) == lockI' = [lockI EXCEPT ![p] = @ \cup {<<q, m>>}]

Rel(lk, q) == [x \in Pages |-> IF lk[x] = q THEN None ELSE lk[x]]
ReleaseAll(q) ==
    /\ lockC' = Rel(lockC, q) /\ lockL' = Rel(lockL, q)
    /\ lockI' = [x \in Pages |-> {h \in lockI[x] : h[1] # q}]
    /\ conns' = [conns EXCEPT ![q] = 0]

\* The first page of PhysOrder in S whose link rows q does not hold yet.
NextIn(S, q) ==
    LET is == {i \in 1..Len(PhysOrder) : PhysOrder[i] \in S /\ lockL[PhysOrder[i]] # q}
    IN IF is = {} THEN "-" ELSE PhysOrder[CHOOSE i \in is : \A k \in is : i <= k]

\* Main: the link rows one scoped resolution statement updates.
StmtSources(p) == {l[1] : l \in OwnLinks(p) \cup InLinks(p)}
\* Main: the link rows resolveSpaceLinks(space) updates.
SpaceSources(s) == {l[1] : l \in {m \in Links : Space[m[1]] = s}}

Job(q) == IF q \in Writers THEN WPage[q] ELSE loc[q].job

InitLoc == [r |-> 0, fm |-> 0, att |-> 0, job |-> CHOOSE p \in Pages : TRUE,
            seenT |-> [l \in Links |-> 0], seenF |-> [l \in Links |-> 0],
            g |-> [l \in Links |-> 0]]
\* Locals are cleared when a process ends its index work (fewer states).
ResetLoc(q) == loc' = [loc EXCEPT ![q] = InitLoc]

\* The generation a writer records for a space it read.
Stamp(g) == IF g = 0 /\ ~AbsentStamped THEN Never ELSE g

Init ==
    /\ rev = [p \in Pages |-> 1]
    /\ pathVer = [p \in Pages |-> 1]
    /\ gen = GenStart
    /\ ixRev = [p \in Pages |-> 1]
    /\ ixText = [p \in Pages |-> 1]
    /\ ixMeta = [p \in Pages |-> 1]
    /\ ixFm = [p \in Pages |-> 1]
    /\ lnk = [l \in Links |-> 1]
    /\ lnkGen = [l \in Links |-> Stamp(GenStart[Space[l[2]]])]
    /\ frg = [l \in Links |-> 1]
    /\ conns = [q \in Procs |-> 0]
    /\ lockC = [p \in Pages |-> None]
    /\ lockI = [p \in Pages |-> {}]
    /\ lockL = [p \in Pages |-> None]
    /\ pc = [q \in Procs |-> CASE q \in Writers -> "start"
                               [] q = "mover" -> "mStart"
                               [] q = "deleter" -> "dStart"
                               [] q = "reader" -> "rStart"
                               [] OTHER -> "sIdle"]
    /\ loc = [q \in Procs |-> InitLoc]
    /\ fails = 0
    /\ aborts = 0
    /\ ext = [deleted |-> [p \in Pages |-> FALSE],
              failedRev |-> [p \in Pages |-> 0],
              parseFails |-> [p \in Pages |-> 0],
              lease |-> [p \in Pages |-> None],
              rd |-> [t |-> 0, m |-> 0, f |-> 0, done |-> FALSE]]

Go(q, s) == pc' = [pc EXCEPT ![q] = s]

\* BadPage's body cannot be parsed from revision 2 on.
Broken(p, r) == p = BadPage /\ r >= 2
LinksStale(j) == \E l \in OwnLinks(j) : lnkGen[l] < gen[Space[l[2]]]
Dirty(j) ==
    /\ ~ext.deleted[j]
    /\ ext.failedRev[j] # rev[j]
    /\ ixRev[j] < rev[j] \/ LinksStale(j)

Idle(q) == IF q \in Writers THEN "done" ELSE "sIdle"

=============================================================================
