---------------------------- MODULE IndexDesign ----------------------------
(* The compare-and-set index writer and the sweepers of ADR 0025        *)
(* (Protocol = "design"). A writer runs it after its own commit; a       *)
(* sweeper runs it for a dirty page. Derive from a committed read; then  *)
(* in one transaction: lock page_content, lock the own pages_index row   *)
(* FOR NO KEY UPDATE, check the revision, read the space generations,    *)
(* read the targets, lock the targets FOR KEY SHARE NOWAIT, replace the  *)
(* own link rows, write every derived row and indexed_rev = rev.         *)
EXTENDS IndexState

\* A run ends: a sweeper clears its own claim lease (the claim token guard).
Unleased(e, q) == IF q \in Sweepers /\ e.lease[Job(q)] = q
                  THEN [e EXCEPT !.lease[Job(q)] = None] ELSE e

\* End this index run: release everything, clear the locals and the lease.
StopWith(q, e) == ReleaseAll(q) /\ Go(q, Idle(q)) /\ ResetLoc(q) /\ ext' = Unleased(e, q)
Stop(q) == StopWith(q, ext)

\* One attempt failed (the revision moved, or a target was locked). A run
\* makes at most MaxAttempts attempts; the durable dirty condition remains.
Retry(q) ==
    LET a == loc[q].att + 1 IN
    IF a >= MaxAttempts THEN Stop(q)
    ELSE ReleaseAll(q) /\ Go(q, "iRead") /\ loc' = [loc EXCEPT ![q].att = a] /\ UNCHANGED ext

\* Mutant only: a stamp written from the writer's own body after its commit.
DStampDirect(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "stampDirect" /\ CanConnect /\ CanI(q, j, "NKU")
    /\ ixText' = [ixText EXCEPT ![j] = loc[q].r]
    /\ Go(q, "iRead")
    /\ UNCHANGED <<rev, pathVer, gen, ixRev, ixMeta, ixFm, lnk, lnkGen, frg, conns, lockC, lockI, lockL, loc, fails, aborts, ext>>

\* Read the committed body and derive with no transaction open. A body that
\* does not parse ends the run. Only a sweeper records the failure
\* (sweeper.ts:recordFailure); a foreground run stops and leaves the page
\* dirty (indexPage.ts:indexForeground). After ParseCap recorded failures the
\* page records the failed revision and leaves the dirty set until its next
\* write.
DRead(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "iRead" /\ CanConnect
    /\ IF ext.deleted[j] THEN Stop(q)
       ELSE IF Broken(j, rev[j]) /\ q \notin Sweepers THEN Stop(q)
       ELSE IF Broken(j, rev[j])
       THEN LET n == Min(ext.parseFails[j] + 1, ParseCap) IN
            StopWith(q, [ext EXCEPT !.parseFails[j] = n,
                                    !.failedRev[j] = IF ParseCapped /\ n >= ParseCap
                                                     THEN rev[j] ELSE @])
       ELSE /\ loc' = [loc EXCEPT ![q].r = rev[j]]
            /\ Go(q, "iBegin")
            /\ UNCHANGED <<conns, lockC, lockI, lockL, ext>>
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, fails, aborts>>

DBegin(q) ==
    /\ pc[q] = "iBegin" /\ CanConnect
    /\ conns' = [conns EXCEPT ![q] = 1]
    /\ Go(q, IF ContentBeforeIndexRow THEN "iLockC" ELSE "iLockI0")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, lockC, lockI, lockL, loc, fails, aborts, ext>>

DLockC(q) ==
    LET j == Job(q) IN
    /\ pc[q] \in {"iLockC", "iLockC1"} /\ lockC[j] = None
    /\ lockC' = [lockC EXCEPT ![j] = q]
    /\ Go(q, IF pc[q] = "iLockC" THEN "iLockI" ELSE "iCheck")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockI, lockL, loc, fails, aborts, ext>>

DLockI(q) ==
    LET j == Job(q) IN
    /\ pc[q] \in {"iLockI", "iLockI0"} /\ CanI(q, j, "NKU")
    /\ TakeI(q, j, "NKU")
    /\ Go(q, IF pc[q] = "iLockI" THEN "iCheck" ELSE "iLockC1")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockL, loc, fails, aborts, ext>>

DCheck(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "iCheck"
    /\ IF ext.deleted[j] \/ ~Dirty(j) THEN Stop(q)          \* gone, or done by another
       ELSE IF CasChecksRev /\ rev[j] # loc[q].r THEN Retry(q) \* moved on: read again
       ELSE UNCHANGED <<conns, lockC, lockI, lockL, loc, ext>>
            /\ Go(q, IF GenBeforeTargets THEN "iGen" ELSE "iTargets")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, fails, aborts>>

AfterReads == IF TargetNoWait THEN "iKeyShare" ELSE "iWrite"

DGen(q) ==
    /\ pc[q] = "iGen"
    /\ loc' = [loc EXCEPT ![q].g = [l \in Links |-> Stamp(gen[Space[l[2]]])]]
    /\ Go(q, IF GenBeforeTargets THEN "iTargets" ELSE AfterReads)
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, fails, aborts, ext>>

DTargets(q) ==
    /\ pc[q] = "iTargets"
    /\ loc' = [loc EXCEPT ![q].seenT = [l \in Links |-> pathVer[l[2]]],
                          ![q].seenF = [l \in Links |-> IF FragStored THEN ixMeta[l[2]] ELSE 0]]
    /\ Go(q, IF GenBeforeTargets THEN AfterReads ELSE "iGen")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, fails, aborts, ext>>

\* The live targets of the own links: the rows the foreign key checks.
Targets(j) == {l[2] : l \in {m \in OwnLinks(j) : ~ext.deleted[m[2]]}}
FreeTargets(q, j) == \A t \in Targets(j) : CanI(q, t, "KS")
TakeTargets(q, j) == lockI' = [x \in Pages |-> IF x \in Targets(j)
                                               THEN lockI[x] \cup {<<q, "KS">>}
                                               ELSE lockI[x]]

\* SELECT 1 FROM pages_index WHERE id = ANY(targets) FOR KEY SHARE NOWAIT.
\* A locked target fails the statement: roll back the whole transaction.
DKeyShare(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "iKeyShare"
    /\ IF FreeTargets(q, j)
       THEN TakeTargets(q, j) /\ Go(q, "iWrite") /\ UNCHANGED <<conns, lockC, lockL, loc, ext>>
       ELSE Retry(q)
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, fails, aborts>>

\* DELETE the own link rows.
DLockL(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "iWrite" /\ lockL[j] \in {None, q}
    /\ lockL' = [lockL EXCEPT ![j] = q]
    /\ Go(q, IF TargetNoWait THEN "iCommit" ELSE "iFk")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, loc, fails, aborts, ext>>

\* Mutant only: INSERT the link rows; the foreign key waits for KEY SHARE.
DFk(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "iFk" /\ FreeTargets(q, j)
    /\ TakeTargets(q, j)
    /\ Go(q, "iCommit")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockL, loc, fails, aborts, ext>>

DCommit(q) ==
    LET j == Job(q) IN
    /\ pc[q] = "iCommit"
    /\ ixRev' = [ixRev EXCEPT ![j] = rev[j]]
    /\ ixText' = [ixText EXCEPT ![j] = loc[q].r]
    /\ ixMeta' = [ixMeta EXCEPT ![j] = loc[q].r]
    /\ ixFm' = [ixFm EXCEPT ![j] = loc[q].r]
    /\ lnk' = [l \in Links |-> IF l[1] = j THEN loc[q].seenT[l] ELSE lnk[l]]
    /\ lnkGen' = [l \in Links |-> IF l[1] = j THEN loc[q].g[l] ELSE lnkGen[l]]
    /\ frg' = IF ReadTimeFragments THEN frg
              ELSE [l \in Links |-> IF l[1] = j THEN loc[q].seenF[l] ELSE frg[l]]
    /\ Stop(q)
    /\ UNCHANGED <<rev, pathVer, gen, fails, aborts>>

DesignPost == {"stampDirect", "iRead", "iBegin", "iLockC", "iLockI", "iLockI0",
               "iLockC1", "iCheck", "iGen", "iTargets", "iKeyShare", "iWrite",
               "iFk", "iCommit"}

\* A sweeper claims a due page: dirty and with no live lease. The claim
\* commits the lease. A foreground writer may still index the same page; the
\* compare-and-set keeps that safe.
SPick(q, j) ==
    /\ q \in Sweepers /\ pc[q] = "sIdle" /\ Dirty(j) /\ ext.lease[j] = None
    /\ loc' = [loc EXCEPT ![q].job = j]
    /\ ext' = [ext EXCEPT !.lease[j] = q]
    /\ Go(q, "iRead")
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, fails, aborts>>

\* A lease expires once its holder no longer works on the page (the replica
\* crashed or restarted). Postgres already ended the holder's transaction.
Expire(j) ==
    LET h == ext.lease[j] IN
    /\ LeaseExpires /\ h # None
    /\ ~(pc[h] # "sIdle" /\ loc[h].job = j)
    /\ ext' = [ext EXCEPT !.lease[j] = None]
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, conns, lockC, lockI, lockL, pc, loc, fails, aborts>>

IndexStep(q) ==
    \/ DStampDirect(q) \/ DRead(q) \/ DBegin(q) \/ DLockC(q) \/ DLockI(q)
    \/ DCheck(q) \/ DGen(q) \/ DTargets(q) \/ DKeyShare(q) \/ DLockL(q)
    \/ DFk(q) \/ DCommit(q)

=============================================================================
