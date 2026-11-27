--------------------------- MODULE EntraProps ---------------------------
\* The properties of the Entra sync model. EntraSync.tla holds the steps; TLC checks
\* this module (the configs name Spec and these properties). Binding: .claude/skills/verify-entra-sync/SKILL.md.
EXTENDS EntraSync

\* ---- properties ----
Applying(r) == rs[r].pc \in {"apply", "tx"}
Ran(r) == Applying(r) \/ rs[r].pc = "clean" \/ (rs[r].pc = "save" /\ rs[r].out = "ok")

\* 1. server/authorization/syncUsers.ts, db/migrations/050_better_auth.sql
OneAccountPerOid == \A o \in Oids : Cardinality({u \in Uids : <<o, u>> \in st.accts}) <= 1

\* 2. runStore.ts withSyncLock. Holds while the lock connection lives. Under ConnLoss an
\* overtaken run waits in "apply" until its next item, so use NoStaleApply there.
OneRunApplies == Cardinality({r \in Runs : Applying(r)}) <= 1

\* 3. run.ts: a held plan never applies unless the admin applyHeld run found its digest in a held row.
HeldAppliesOnlyConfirmed ==
    \A r \in Runs : Ran(r) /\ rs[r].hold =>
        rs[r].conf /\ rs[r].manual /\ (\E i \in 1..Len(heldLog) : heldLog[i] = rs[r].hash)

\* 3, strict (T1, C1): a held plan, and any plan of a run that carries a confirmation digest,
\* applies only with the commands, values included, that the admin saw (the digest is equal).
AdminSawPlan == \A r \in Runs : Ran(r) /\ (rs[r].hold \/ rs[r].manual) =>
    rs[r].seen # <<>> /\ rs[r].seen[1].full = rs[r].full

\* 4. plan.ts removalCap, run.ts
CapRespected == \A r \in Runs : (Applying(r) \/ rs[r].pc \in {"clean", "save", "done"}) /\ ~rs[r].conf =>
    rs[r].rem * CapDiv <= Max(CapMin * CapDiv, rs[r].synced)

\* 5. A sign-in racing a provisioning run signs in, and the run does not fail.
NoRaceError == /\ \A s \in Signins : ss[s].out # "conflictError"
               /\ \A r \in Runs : ~rs[r].raced

\* 6 (T2). No item of a run is applied after a newer generation started.
NoStaleApply == \A r \in Runs : ~rs[r].stale

\* 7 (R2). The plan of a run misses no leaver that the committed state at planning time holds.
NoMissedLeaver == \A r \in Runs : ~rs[r].miss

\* 8 (R5). A second run with no change plans no user command.
SecondRunNoop == \A r \in Runs : rs[r].quiet

\* 9 (R5). Only an admin clears the local cause; a Sync enable never does.
SyncKeepsLocalCause ==
    [][(\E u \in Uids : st.ldis[u] /\ ~st'.ldis[u] /\ st'.users[u] = "live") => AdminToggle]_vars

\* 10 (N1). A run that ends ok has no deletion whose cleanup is pending or failed.
CleanupAwaited == \A r \in Runs : rs[r].pc \in {"save", "done"} /\ rs[r].out = "ok" =>
    rs[r].cpend = 0 /\ ~rs[r].cfail

\* 11 (C6, ADR 0043). No sign-in add is applied after a run generation started later than
\* the generation the step read before its Graph read (a run may start between that read and
\* the Graph read; it is still newer than the step's view):
\* the newer run's view stands. The ghost compares gen with mg, whatever the fence does.
NoStaleSignInAdd == \A s \in Signins : ~ss[s].stale

\* 12 (ADR 0043). When every step has ended and the newest run applied a plan made from the
\* current Graph after every sign-in step had ended, each synced group holds exactly the
\* accounts of its Graph members. A sign-in add that a run of an older view removed is
\* restored by such a run (a delay, never a stale grant).
MembersMatchGraph ==
    (\A r \in Runs : rs[r].pc \in {"idle", "done"}) /\ (\A s \in Signins : ss[s].pc \in {"idle", "done"}) =>
        \A r \in Runs :
            (rs[r].out = "ok" /\ rs[r].g = gen /\ rs[r].snap = dir /\ rs[r].gsnap = gm
             /\ \A s \in Signins : ss[s].pc = "idle" \/ s \in rs[r].sdone) =>
                \A g \in Groups : st.mem[g] = Resolve(GraphMembers(g, dir, gm), st)

\* 13 (C3 no removal, ADR 0043). A sign-in membership write only adds, and only the account bound to the
\* step's own oid at that moment.
SignInAddsOnlyOwn ==
    [][\A s \in Signins : SigninAdd(s) =>
        \A g \in Groups : st.mem[g] \subseteq st'.mem[g] /\ st'.mem[g] \ st.mem[g] \subseteq {KUser(ss[s].oid, st)}]_vars

\* 14 (ADR 0028). Independent of Resolve: a synced group contains synced users only.
\* A linked local account cannot enter through either a run or the sign-in step.
LinkedAccountsExcluded == \A g \in Groups : st.mem[g] \subseteq st.synced

\* Reachability witness, not a safety requirement: one successful run syncs a normal
\* account while the linked account in the same Graph group stays local and excluded.
\* The witness cfg asks TLC to violate the negation and save the concrete schedule.
LinkedSkippedWitness ==
    \E s \in Signins, r \in Runs, g \in Groups :
        /\ ss[s].out = "linked" /\ ss[s].pc = "done"
        /\ Linked(ss[s].oid, st) /\ dir[ss[s].oid] = "on"
        /\ ss[s].oid \in gm[g] /\ ss[s].who \notin st.mem[g]
        /\ rs[r].pc = "done" /\ rs[r].out = "ok" /\ rs[r].snap = dir /\ rs[r].gsnap = gm
        /\ \E o \in Oids \ {ss[s].oid} :
            /\ dir[o] = "on" /\ o \in gm[g] /\ SyncUser(o, st) \in st.mem[g]
            /\ \E i \in rs[r].full : i[1] \in {"provision", "convert"} /\ i[2] = o
NoLinkedSkippedWitness == ~LinkedSkippedWitness
=============================================================================
