----------------------------- MODULE PageIndex -----------------------------
(* The page index model: deadlock detection, failures, the next-state  *)
(* relation, fairness and the properties. IndexState describes the      *)
(* state and the abstractions.                                           *)
EXTENDS IndexMain, IndexDesign, IndexRename, IndexDelete, IndexRead

----------------------------------------------------------------------------
(* Failures and Postgres deadlock detection                               *)
----------------------------------------------------------------------------

\* The lock q waits for: <<table, page, mode>>, or <<"-", "-", "-">>.
NeedLock(q) ==
    LET s == pc[q]
        j == IF q \in Writers \cup Sweepers THEN Job(q) ELSE MovedPage
        fkWait == {t \in Targets(j) : ~CanI(q, t, "KS")}
    IN
    CASE q = "mover" /\ s = "mLockCa" -> <<"C", MovedPage, "X">>
      [] q = "mover" /\ s = "mLockIa" -> <<"I", MovedPage, "U">>
      [] q = "mover" /\ s = "mLockCs" -> <<"C", RewriteSource, "X">>
      [] q = "mover" /\ s = "mLockIs" -> <<"I", RewriteSource, "NKU">>
      [] q = "mover" /\ s = "mLockLs" -> <<"L", RewriteSource, "X">>
      [] q = "mover" /\ s = "mResAll" /\ NextIn(SpaceSources(Space[MovedPage]), q) # "-"
            -> <<"L", NextIn(SpaceSources(Space[MovedPage]), q), "X">>
      [] q = "deleter" /\ s = "dLockC" -> <<"C", DeletedPage, "X">>
      [] q = "deleter" /\ s = "dLockI" -> <<"I", DeletedPage, "U">>
      [] q = "deleter" /\ s = "dSetNull" /\ NextIn(DelSources, q) # "-"
            -> <<"L", NextIn(DelSources, q), "X">>
      [] q \in Writers /\ s = "lockC" -> <<"C", WPage[q], "X">>
      [] q \in Writers /\ s \in {"stamp", "p1lockI"} -> <<"I", WPage[q], "NKU">>
      [] q \in Writers /\ s = "p1lockL" -> <<"L", WPage[q], "X">>
      [] q \in Writers /\ s = "resLock" /\ NextIn(StmtSources(WPage[q]), q) # "-"
            -> <<"L", NextIn(StmtSources(WPage[q]), q), "X">>
      [] s = "stampDirect" -> <<"I", j, "NKU">>
      [] s \in {"iLockC", "iLockC1"} -> <<"C", j, "X">>
      [] s \in {"iLockI", "iLockI0"} -> <<"I", j, "NKU">>
      [] s = "iWrite" -> <<"L", j, "X">>
      [] s = "iFk" /\ fkWait # {} -> <<"I", CHOOSE t \in fkWait : TRUE, "KS">>
      [] OTHER -> <<"-", "-", "-">>

\* The processes q waits for.
WaitSet(q) ==
    LET n == NeedLock(q)
        one(h) == IF h \in {None, q} THEN {} ELSE {h}
    IN CASE n[1] = "C" -> one(lockC[n[2]])
         [] n[1] = "L" -> one(lockL[n[2]])
         [] n[1] = "I" -> {h[1] : h \in {x \in lockI[n[2]] : x[1] # q /\ IConf(n[3], x[2])}}
         [] OTHER -> {}

RECURSIVE Reach(_, _)
Reach(S, k) == IF k = 0 THEN S ELSE Reach(S \cup UNION {WaitSet(x) : x \in S}, k - 1)
InCycle(q) == q \in Reach(WaitSet(q), Cardinality(Procs))

\* Postgres aborts one transaction of a lock-wait cycle (deadlock_timeout).
PgAbort(q) ==
    /\ InCycle(q)
    /\ ReleaseAll(q)
    /\ aborts' = aborts + 1
    /\ Go(q, CASE q = "mover" -> "mFailed" [] q = "deleter" -> "dFailed" [] OTHER -> Idle(q))
    /\ ResetLoc(q)
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, fails, ext>>

\* A database error or a process crash during index work. Main logs it and
\* stops; design leaves the durable dirty condition for the sweeper. A
\* sweeper that fails keeps its committed lease: the worst case, a crash.
Fail(q) ==
    /\ fails < MaxFail
    /\ pc[q] \in (IF Protocol = "main" THEN MainPost ELSE DesignPost)
    /\ ReleaseAll(q)
    /\ fails' = fails + 1
    /\ Go(q, Idle(q))
    /\ ResetLoc(q)
    /\ UNCHANGED <<rev, pathVer, gen, ixVars, aborts, ext>>

----------------------------------------------------------------------------

WriterStep(q) ==
    \/ WStart(q) \/ WLockC(q) \/ WPoolRead(q) \/ WCommit(q)
    \/ MRead(q) \/ MReadFm(q) \/ MStamp(q) \/ MP1Begin(q) \/ MP1LockI(q)
    \/ MP1LockL(q) \/ MP1Commit(q) \/ MResRead(q) \/ MResLock(q) \/ MResWrite(q)
    \/ IndexStep(q)

MoverStep ==
    \/ MvStart \/ MvLockCa \/ MvLockIa \/ MvLockCs \/ MvLockIs \/ MvLockLs
    \/ MvResLock \/ MvCommit

SweeperStep(q) == (\E j \in Pages : SPick(q, j)) \/ IndexStep(q)

Terminal ==
    /\ \A q \in Writers : pc[q] = "done"
    /\ \A q \in Movers : pc[q] \in {"mDone", "mFailed"}
    /\ \A q \in Deleters : pc[q] \in {"dDone", "dFailed"}
    /\ \A q \in Readers : pc[q] = "rDone"
    /\ \A q \in Sweepers : pc[q] = "sIdle"
    /\ Sweepers # {} => \A j \in Pages : ~Dirty(j)
Finished == Terminal /\ UNCHANGED vars

Next ==
    \/ \E q \in Writers : WriterStep(q)
    \/ MvStart \/ MvLockCa \/ MvLockIa \/ MvLockCs \/ MvLockIs \/ MvLockLs
    \/ MvResLock \/ MvCommit
    \/ DlStart \/ DlLockC \/ DlLockI \/ DlSetNull \/ DlCommit
    \/ ROne \/ RTitle \/ RMeta \/ RFm
    \/ \E q \in Sweepers, j \in Pages : SPick(q, j)
    \/ \E q \in Sweepers : IndexStep(q)
    \/ \E j \in Pages : Expire(j)
    \/ \E q \in Procs : PgAbort(q) \/ Fail(q)
    \/ Finished

\* Every step of a started operation is fair. A failure is never forced.
\* Lock waits are strongly fair: Postgres grants a row lock to a waiter in
\* the end. The sweepers keep running.
Fairness ==
    /\ \A q \in Writers : SF_vars(WriterStep(q))
    /\ Mover => SF_vars(MoverStep)
    /\ Deleters # {} => SF_vars(DeleterStep)
    /\ Reader => WF_vars(ReaderStep)
    /\ \A q \in Sweepers : WF_vars(SweeperStep(q))
    /\ WF_vars(\E q \in Procs : PgAbort(q))
    /\ WF_vars(\E j \in Pages : Expire(j))

Spec == Init /\ [][Next]_vars /\ Fairness

----------------------------------------------------------------------------
(* Properties                                                              *)
----------------------------------------------------------------------------

TypeOK ==
    /\ \A q \in Procs : conns[q] \in 0..1
    /\ InUse <= PoolSize

\* Safety 1: one index row never pairs text, metadata and front matter of
\* different revisions, and indexed_rev names the text it holds.
Coherent(p) ==
    /\ ixText[p] = ixMeta[p] /\ ixMeta[p] = ixFm[p]
    /\ Protocol = "design" => ixRev[p] = ixText[p]
IndexCoherent == \A p \in Pages : Coherent(p)

\* Safety 1, weak form: coherent whenever no index work for the page runs.
InFlight(p) ==
    \E q \in Writers \cup Sweepers : Job(q) = p /\ pc[q] \in MainPost \cup DesignPost
IndexCoherentAtRest == \A p \in Pages : ~InFlight(p) => Coherent(p)

\* Safety 1 as a reader sees it: one metadata response holds one revision.
ReadCoherent == ext.rd.done => ext.rd.t = ext.rd.m /\ ext.rd.m = ext.rd.f

\* Safety 2: the index of a page never goes back to an older revision.
IndexMonotonic ==
    [][\A p \in Pages : /\ ixText'[p] >= ixText[p]
                        /\ ixMeta'[p] >= ixMeta[p]
                        /\ ixFm'[p] >= ixFm[p]
                        /\ ixRev'[p] >= ixRev[p]]_vars

\* No deadlock: Postgres never has to abort a transaction (the pool case is
\* TLC's own deadlock check).
NoDeadlockAbort == aborts = 0

\* Liveness: once the writes stop, every live page whose body parses has an
\* index that matches its latest committed content, link resolution and
\* stored fragments included.
Consistent ==
    /\ \A p \in Pages : ~ext.deleted[p] /\ ~Broken(p, rev[p]) =>
           ixText[p] = rev[p] /\ ixMeta[p] = rev[p] /\ ixFm[p] = rev[p]
    /\ \A l \in Links : ~ext.deleted[l[1]] => lnk[l] = pathVer[l[2]]
    /\ FragStored => \A l \in Links : ~ext.deleted[l[1]] /\ ~ext.deleted[l[2]] =>
                         frg[l] = rev[l[2]]
EventuallyConsistent == <>[]Consistent

=============================================================================
