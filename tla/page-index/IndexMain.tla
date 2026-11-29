----------------------------- MODULE IndexMain -----------------------------
(* The content transaction of both protocols, and the index after the   *)
(* commit as the code at the sync commit runs it (Protocol = "main").    *)
EXTENDS IndexState

----------------------------------------------------------------------------
(* Content transaction (both protocols): writePageContent.                *)
----------------------------------------------------------------------------

WStart(q) ==
    /\ pc[q] = "start" /\ CanConnect
    /\ conns' = [conns EXCEPT ![q] = 1]
    /\ Go(q, "lockC")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, lockC, lockI, lockL, loc, fails, aborts, ext>>

WLockC(q) ==
    /\ pc[q] = "lockC" /\ lockC[WPage[q]] = None
    /\ lockC' = [lockC EXCEPT ![WPage[q]] = q]
    /\ Go(q, IF WKind[q] = "prop" /\ PooledApply THEN "poolRead" ELSE "commit")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockI, lockL, loc, fails, aborts, ext>>

\* properties.ts: the apply callback of rewriteDocFrontmatter and
\* updateSidecarText calls readDeclaredTypes / requireEntry through query(),
\* which takes a second pool connection while the row lock is held.
WPoolRead(q) ==
    /\ pc[q] = "poolRead" /\ CanConnect
    /\ Go(q, "commit")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, loc, fails, aborts, ext>>

WCommit(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "commit"
    /\ rev' = [rev EXCEPT ![p] = @ + 1]
    /\ loc' = [loc EXCEPT ![q].r = rev[p] + 1, ![q].fm = rev[p] + 1, ![q].job = p]
    /\ ReleaseAll(q)
    /\ Go(q, IF Protocol = "main"
             THEN (IF WKind[q] = "flush" THEN "read" ELSE "readFm")
             ELSE (IF StampsInCas THEN "iRead" ELSE "stampDirect"))
    /\ UNCHANGED <<pathVer, gen, ixVars, fails, aborts, ext>>

----------------------------------------------------------------------------
(* Main: the index after the commit.                                       *)
(* flush: reindexTextPageFromRow reads the committed body (any later rev). *)
(* rest/prop: patchEntryContent indexes the body it wrote, with the front *)
(* matter of a later read of the committed row.                           *)
----------------------------------------------------------------------------

MRead(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "read" /\ CanConnect
    /\ loc' = [loc EXCEPT ![q].r = rev[p], ![q].fm = rev[p]]
    /\ Go(q, "stamp")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, fails, aborts, ext>>

MReadFm(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "readFm" /\ CanConnect
    /\ loc' = [loc EXCEPT ![q].fm = rev[p]]
    /\ Go(q, "stamp")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, fails, aborts, ext>>

\* Autocommit UPDATE pages_index SET title, plain_text, tsv, updated_at, ...
MStamp(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "stamp" /\ CanConnect /\ CanI(q, p, "NKU")
    /\ ixText' = [ixText EXCEPT ![p] = loc[q].r]
    /\ Go(q, "p1begin")
    /\ UNCHANGED <<rev, pathVer, gen, ixRev, ixMeta, ixFm, lnk, lnkGen, frg, conns, lockC, lockI, lockL, loc, fails, aborts, ext>>

\* indexPageMeta: one transaction, FOR NO KEY UPDATE on pages_index, then
\* DELETE/INSERT of the page's own rows. Link rows come back provisional.
MP1Begin(q) ==
    /\ pc[q] = "p1begin" /\ CanConnect
    /\ conns' = [conns EXCEPT ![q] = 1]
    /\ Go(q, "p1lockI")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, lockC, lockI, lockL, loc, fails, aborts, ext>>

MP1LockI(q) ==
    /\ pc[q] = "p1lockI" /\ CanI(q, WPage[q], "NKU")
    /\ TakeI(q, WPage[q], "NKU")
    /\ Go(q, "p1lockL")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockL, loc, fails, aborts, ext>>

MP1LockL(q) ==
    /\ pc[q] = "p1lockL" /\ lockL[WPage[q]] = None
    /\ lockL' = [lockL EXCEPT ![WPage[q]] = q]
    /\ Go(q, "p1commit")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, loc, fails, aborts, ext>>

MP1Commit(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "p1commit"
    /\ ixMeta' = [ixMeta EXCEPT ![p] = loc[q].r]
    /\ ixFm' = [ixFm EXCEPT ![p] = loc[q].fm]
    /\ lnk' = [l \in Links |-> IF l[1] = p THEN -1 ELSE lnk[l]]
    /\ frg' = [l \in Links |-> IF l[1] = p THEN -1 ELSE frg[l]]
    /\ ReleaseAll(q)
    /\ Go(q, "resRead")
    /\ UNCHANGED <<rev, pathVer, gen, ixRev, ixText, lnkGen, loc, fails, aborts, ext>>

\* resolveLinks(space, {sourceIds: [p], targetIds: [p]}): its statements read
\* the targets and the headings with a snapshot taken before they lock and
\* write the link rows: own rows and the rows of links into p, any space.
MResRead(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "resRead" /\ CanConnect
    /\ conns' = [conns EXCEPT ![q] = 1]
    /\ loc' = [loc EXCEPT ![q].seenT = [l \in Links |-> pathVer[l[2]]],
                          ![q].seenF = [l \in Links |-> ixMeta[l[2]]]]
    /\ Go(q, "resLock")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, lockC, lockI, lockL, fails, aborts, ext>>

MResLock(q) ==
    LET n == NextIn(StmtSources(WPage[q]), q) IN
    /\ pc[q] = "resLock" /\ n # "-" /\ lockL[n] = None
    /\ lockL' = [lockL EXCEPT ![n] = q]
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, pc, loc, fails, aborts, ext>>

MResWrite(q) ==
    LET p == WPage[q] IN
    /\ pc[q] = "resLock" /\ NextIn(StmtSources(p), q) = "-"
    /\ lnk' = [l \in Links |-> IF l[1] = p THEN loc[q].seenT[l] ELSE lnk[l]]
    /\ frg' = [l \in Links |-> IF l[1] = p \/ l[2] = p THEN loc[q].seenF[l] ELSE frg[l]]
    /\ ReleaseAll(q)
    /\ Go(q, "done")
    /\ ResetLoc(q)
    /\ UNCHANGED <<rev, pathVer, gen, ixRev, ixText, ixMeta, ixFm, lnkGen, fails, aborts, ext>>

MainPost == {"read", "readFm", "stamp", "p1begin", "p1lockI", "p1lockL",
             "p1commit", "resRead", "resLock"}

=============================================================================
