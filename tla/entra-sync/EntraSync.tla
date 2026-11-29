--------------------------- MODULE EntraSync ---------------------------
\* The concurrency of the Entra Graph sync (server/entraSync) against
\* sign-ins and admin edits. The pure plan, hold and digest are in EntraPlan.tla.
\* Binding: .claude/skills/verify-entra-sync/SKILL.md.
\*
\* Atomic steps: a Graph read, a plan (one authorization transaction), the
\* start of a generation (one), one item in its own authorization transaction
\* (the generation check, a read, then a write, with the lock between), one
\* sign-in (Better Auth runs inside authTransaction, so inside the same lock).
\* After a plain first sign-in that created a synced user commits, the membership step of
\* ADR 0043 reads the generation, reads Graph, then adds in one transaction per group.
EXTENDS EntraPlan, Sequences

CONSTANTS
    Runs,           \* run slots; each slot runs once (a timer tick or an admin click)
    Signins,        \* first Microsoft sign-ins, one oid each
    Vals,           \* profile values a directory user may have; 0 is the first (EntraPlan.tla prof)
    GraphSteps,     \* times the directory may change (state or profile value)
    AdminSteps,     \* admin edits: create local user, delete, disable or enable
    \* Rules. TRUE in every instance (ConfirmMode "admin"); a mutant changes one.
    UseAuthLock,    \* every authorization transaction takes pg_advisory_xact_lock(590161, 0)
    UseRunLock,     \* a run takes pg_try_advisory_lock(590165, ...) or ends skipped
    UniqueIndex,    \* accounts (provider_id, account_id) is unique
    EnsureRereads,  \* ensureUser reads the bound account again under the lock
    ConfirmAny,     \* run.ts: a run with applyHeld applies only a fresh plan with that digest, held or not; FALSE: only a held plan is compared (before C1)
    AwaitCleanup,   \* run.ts awaits a removal's post-commit cleanup; FALSE: nobody awaits it (before N1)
    ConfirmMode,    \* "admin": applyHeld = the digest the admin saw; "newest": newest held row; "any": none
    HoldPlans,      \* a held plan applies nothing
    FenceGen,       \* every item checks its generation inside its transaction (T2)
    FreshRead,      \* the plan reads committed state under the lock (R2); FALSE: a replica cache
    ConnLoss,       \* the lock connection may die while the run goes on (fault)
    Links,          \* a signed-in local user may link a Microsoft account (/link-social, ADR 0043 Q1)
    SigninFence,    \* the sign-in membership step's check in each add (ADR 0043): "pre" compares with the
                    \* generation read before Graph. Mutants: "read", the generation at the Graph read;
                    \* "first", only before the first add; "none", no check
    UnfencedKinds   \* item kinds that skip the run generation check; {} in every instance, a mutant names one

VARIABLES
    dir, val,   \* Graph: object id -> Dirs; object id -> profile value in Vals
    gm,         \* Graph: synced group -> member object ids
    st,         \* the kernel state (EntraPlan.tla)
    cache,      \* a replica's older copy of st (read only when FreshRead is FALSE)
    authLock, runLock,
    gen,        \* entra_sync_generation (migration 068)
    rs,         \* per run slot
    ss,         \* per sign-in
    heldLog,    \* digests of the held rows of entra_sync_runs, oldest first
    last,       \* the newest saved run: outcome, digest and plan (what the admin sees)
    adm,        \* what the admin saw on a held run: <<>> or <<[d, full]>>
    budget      \* remaining graph and admin steps

vars == <<dir, val, gm, st, cache, authLock, runLock, gen, rs, ss, heldLog, last, adm, budget>>

AnyKind == "kind"
NoRun == [pc |-> "idle", manual |-> FALSE, seen |-> <<>>, snap |-> [o \in Oids |-> "out"],
          sval |-> [o \in Oids |-> 0], gsnap |-> [g \in Groups |-> {}], hash |-> {}, full |-> {}, synced |-> 0, hold |-> FALSE,
          conf |-> FALSE, todo |-> {}, rem |-> 0, item |-> <<AnyKind, NoU, 0>>, stage |-> "none",
          who |-> NoU, out |-> "none", raced |-> FALSE, g |-> 0, stale |-> FALSE,
          miss |-> FALSE, quiet |-> TRUE, cpend |-> 0, cfail |-> FALSE, sdone |-> {}]
\* mg: the generation the membership step read before its Graph read; groups: the synced
\* groups of that read not yet written; stale (ghost, NoStaleSignInAdd): an add applied after
\* a generation newer than mg started, observed from gen and mg alone, whatever the fence
\* compares. rgen (the generation at the Graph read) and tried (an add was attempted) exist
\* only for the "read" and "first" mutants and stay 0 and FALSE otherwise.
NoSignin == [pc |-> "idle", oid |-> "none", stage |-> "none", who |-> NoU, out |-> "none",
             mg |-> 0, rgen |-> 0, tried |-> FALSE, groups |-> {}, stale |-> FALSE, added |-> FALSE]

LockFree == (~UseAuthLock) \/ authLock = "none"
Take(a) == authLock' = IF UseAuthLock THEN a ELSE authLock
Drop(a) == authLock' = IF authLock = a THEN "none" ELSE authLock
\* The unique index (db/migrations/050_better_auth.sql:69) refuses a second row.
Clash(o, S) == UniqueIndex /\ ~Unbound(o, S)
\* apply.ts applyItem: the generation check at the start of the item's transaction.
Overtaken(r) == FenceGen /\ rs[r].g # gen
OvertakenFor(r, i) == Overtaken(r) /\ i[1] \notin UnfencedKinds

Init ==
    /\ dir \in [Oids -> Dirs] /\ val \in [Oids -> {0}] /\ gm \in [Groups -> SUBSET Oids]
    \* Each oid starts with no user, a synced user, or a local user holding its email.
    /\ \E s0 \in [Oids -> {"none", "synced", "local"}] : st = InitSt(s0) /\ cache = InitSt(s0)
    /\ authLock = "none" /\ runLock = "none" /\ gen = 0
    /\ rs = [r \in Runs |-> NoRun]
    /\ ss = [s \in Signins |-> NoSignin]
    /\ heldLog = <<>> /\ last = [out |-> "none", d |-> {}, full |-> {}] /\ adm = <<>>
    /\ budget = [graph |-> GraphSteps, admin |-> AdminSteps]

\* ---- the environment ----
GraphChange ==
    /\ budget.graph > 0
    /\ \/ \E o \in Oids, v \in Dirs : v # dir[o] /\ dir' = [dir EXCEPT ![o] = v] /\ UNCHANGED val
       \/ \E o \in Oids, v \in Vals : v # val[o] /\ val' = [val EXCEPT ![o] = v] /\ UNCHANGED dir
    /\ UNCHANGED gm
    /\ budget' = [budget EXCEPT !.graph = @ - 1]
    /\ UNCHANGED <<st, cache, authLock, runLock, gen, rs, ss, heldLog, last, adm>>

\* A member joins or leaves a synced group in Entra.
GraphMemberChange ==
    /\ budget.graph > 0
    /\ \E g \in Groups, o \in Oids : gm' = [gm EXCEPT ![g] = IF o \in @ THEN @ \ {o} ELSE @ \cup {o}]
    /\ budget' = [budget EXCEPT !.graph = @ - 1]
    /\ UNCHANGED <<dir, val, st, cache, authLock, runLock, gen, rs, ss, heldLog, last, adm>>

\* A replica refreshes its cache when it handles a request (R2).
CacheRefresh ==
    /\ ~FreshRead /\ cache' = st
    /\ UNCHANGED <<dir, val, gm, st, authLock, runLock, gen, rs, ss, heldLog, last, adm, budget>>

\* An admin edit runs in an authorization transaction: it waits for the lock.
AdminLocal ==    \* creates a local user with the work email of an oid (INTENT rule 96)
    /\ budget.admin > 0 /\ LockFree
    /\ \E o \in Oids, f \in FreeUid(st) :
        /\ st.mail[o] = NoU
        /\ st' = [st EXCEPT !.users[f] = "live", !.mail[o] = f]
    /\ budget' = [budget EXCEPT !.admin = @ - 1]
    /\ UNCHANGED <<dir, val, gm, cache, authLock, runLock, gen, rs, ss, heldLog, last, adm>>

AdminDelete ==
    /\ budget.admin > 0 /\ LockFree
    /\ \E u \in Uids : Live(st, u) /\ st' = Remove(st, u)
    /\ budget' = [budget EXCEPT !.admin = @ - 1]
    /\ UNCHANGED <<dir, val, gm, cache, authLock, runLock, gen, rs, ss, heldLog, last, adm>>

\* An admin disables or enables a user: the local cause only.
AdminToggle ==
    /\ budget.admin > 0 /\ LockFree
    /\ \E u \in Uids : Live(st, u) /\ st' = [st EXCEPT !.ldis[u] = ~@]
    /\ budget' = [budget EXCEPT !.admin = @ - 1]
    /\ UNCHANGED <<dir, val, gm, cache, authLock, runLock, gen, rs, ss, heldLog, last, adm>>

\* The admin opens the page: it shows the newest run. Only a held run offers
\* "Apply held changes", which sends the plan digest of that run (T1).
AdminView ==
    /\ adm' = IF last.out = "held" THEN <<[d |-> last.d, full |-> last.full]>> ELSE <<>>
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, rs, ss, heldLog, last, budget>>

\* ---- a run (run.ts runSync) ----
StartRun(r) ==
    /\ rs[r].pc = "idle"
    /\ \E manual \in BOOLEAN :
        /\ manual => adm # <<>>
        /\ rs' = [rs EXCEPT ![r] = [NoRun EXCEPT !.pc = "lock", !.manual = manual,
                                     !.seen = IF manual THEN adm ELSE <<>>]]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

\* runStore.ts pg_try_advisory_lock on the run's own connection.
TryLock(r) ==
    /\ rs[r].pc = "lock"
    /\ IF runLock = "none" \/ ~UseRunLock
       THEN /\ runLock' = IF UseRunLock THEN r ELSE runLock
            /\ rs' = [rs EXCEPT ![r].pc = "gen"]
       ELSE /\ runLock' = runLock
            /\ rs' = [rs EXCEPT ![r].pc = "done", ![r].out = "skipped"]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, gen, ss, heldLog, last, adm, budget>>

\* Fault: the lock connection dies (network, failover) while the run goes on.
\* PostgreSQL frees the lock; the run does not know (runStore.ts withSyncLock).
LoseLock(r) ==
    /\ ConnLoss /\ runLock = r
    /\ runLock' = "none"
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, gen, rs, ss, heldLog, last, adm, budget>>

\* runStore.ts startGeneration: one authorization transaction adds one to the
\* generation. The ghost counter always runs; FenceGen decides whether items check it.
StartGen(r) ==
    /\ rs[r].pc = "gen" /\ LockFree
    /\ gen' = gen + 1
    /\ rs' = [rs EXCEPT ![r].pc = "read", ![r].g = gen + 1]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, ss, heldLog, last, adm, budget>>

\* directory.ts readDirectory: outside any lock. A failure ends the run with no change.
ReadGraph(r) ==
    /\ rs[r].pc = "read"
    /\ \/ rs' = [rs EXCEPT ![r].pc = "save", ![r].out = "failed"]
       \/ rs' = [rs EXCEPT ![r].pc = "plan", ![r].snap = dir, ![r].sval = val, ![r].gsnap = gm]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

\* known.ts loadKnown reads inside an authorization transaction (R2), then planSync.
\* run.ts: confirmed = options.applyHeld === hash (a hold is not needed, C1); a run with
\* applyHeld and another plan ends held with the new plan.
PlanRun(r) ==
    /\ rs[r].pc = "plan" /\ (~FreshRead \/ LockFree)
    /\ LET S == IF FreshRead THEN st ELSE [cache EXCEPT !.mail = st.mail]
           items == PlanItems(rs[r].snap, rs[r].sval, S) \cup GroupItems(rs[r].snap, rs[r].gsnap, S)
           hash == Digest(items)
           synced == Synced(S)
           hold == HoldOf(items, synced, rs[r].snap)
           conf == (hold \/ ConfirmAny) /\ rs[r].manual /\
                   CASE ConfirmMode = "admin" -> rs[r].seen # <<>> /\ rs[r].seen[1].d = hash
                     [] ConfirmMode = "newest" -> heldLog # <<>> /\ heldLog[Len(heldLog)] = hash
                     [] OTHER -> TRUE
           stop == (hold /\ ~conf /\ HoldPlans) \/ (ConfirmAny /\ rs[r].manual /\ ~conf)
       IN rs' = [rs EXCEPT ![r].hash = hash, ![r].full = items, ![r].synced = synced, ![r].hold = hold,
                           ![r].conf = conf, ![r].todo = items,
                           ![r].miss = MissedLeavers(rs[r].snap, st, items) # {},
                           ![r].quiet = Quiet(rs[r].snap, rs[r].sval, S, items),
                           \* ghost for MembersMatchGraph, kept empty without groups so that it adds no states there
                           ![r].sdone = IF Groups = {} THEN {} ELSE {s \in Signins : ss[s].pc = "done"},
                           ![r].pc = IF stop THEN "save" ELSE "apply",
                           ![r].out = IF stop THEN "held" ELSE "ok"]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

\* apply.ts applyItem: a run overtaken by a newer generation fails at its next item (T2).
Superseded(r) ==
    /\ rs[r].pc = "apply" /\ rs[r].todo # {} /\ LockFree /\ Overtaken(r)
    /\ rs' = [rs EXCEPT ![r].pc = "save", ![r].out = "failed", ![r].todo = {}]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

\* apply.ts applyItem, join kinds: ensureUser (syncUsers.ts), step A checks the
\* generation and reads under the lock (store.ts), step B writes and commits.
JoinA(r) ==
    /\ rs[r].pc = "apply" /\ LockFree /\ ~Overtaken(r)
    /\ \E i \in rs[r].todo : i[1] \in {"provision", "convert"} /\
        LET o == i[2]
            stage == IF EnsureRereads
                     THEN (IF Unbound(o, st) THEN (IF st.mail[o] = NoU THEN "provision" ELSE "convert") ELSE "bound")
                     ELSE i[1]
        IN rs' = [rs EXCEPT ![r].pc = "tx", ![r].item = i, ![r].todo = @ \ {i},
                            ![r].stage = stage, ![r].who = IF stage = "convert" THEN st.mail[o] ELSE NoU]
    /\ Take(r)
    /\ UNCHANGED <<dir, val, gm, st, cache, runLock, gen, ss, heldLog, last, adm, budget>>

JoinB(r) ==
    /\ rs[r].pc = "tx"
    /\ LET o == rs[r].item[2]
           v == rs[r].item[3]
           free == FreeUid(st)
           cv == rs[r].who
           n == CHOOSE x \in free : TRUE
           syncedCv == cv \in st.synced   \* syncUsers.ts: already a synced user: SyncConflict
           convertOk == cv # NoU /\ Live(st, cv) /\ ~Clash(o, st) /\ ~syncedCv
           raceC == cv # NoU /\ Live(st, cv) /\ Clash(o, st) /\ ~syncedCv
           stale == rs[r].stale \/ rs[r].g # gen
       IN \/ \* bound: reuse the winner's user
             /\ rs[r].stage = "bound"
             /\ st' = st /\ rs' = [rs EXCEPT ![r].pc = "apply", ![r].stale = stale]
          \/ \* convert: the account keeps its id; the profile is applied too (R7)
             /\ rs[r].stage = "convert"
             /\ st' = IF convertOk THEN [st EXCEPT !.accts = @ \cup {<<o, cv>>}, !.synced = @ \cup {cv}, !.prof[cv] = v] ELSE st
             /\ rs' = [rs EXCEPT ![r].pc = "apply", ![r].raced = @ \/ raceC, ![r].stale = stale]
          \/ \* provision: a new user, bound to the oid. A clash rolls all back.
             /\ rs[r].stage = "provision"
             /\ IF free = {} THEN st' = st /\ rs' = [rs EXCEPT ![r].pc = "apply", ![r].stale = stale]
                ELSE IF Clash(o, st)
                THEN st' = st /\ rs' = [rs EXCEPT ![r].pc = "apply", ![r].raced = TRUE, ![r].stale = stale]
                ELSE /\ st' = [st EXCEPT !.users[n] = "live", !.mail[o] = n, !.accts = @ \cup {<<o, n>>}, !.synced = @ \cup {n}, !.prof[n] = v]
                     /\ rs' = [rs EXCEPT ![r].pc = "apply", ![r].stale = stale]
    /\ Drop(r)
    /\ UNCHANGED <<dir, val, gm, cache, runLock, gen, ss, heldLog, last, adm, budget>>

\* Other kinds: one authorization transaction each (setActive, updateProfile, deleteUser,
\* setMembers: apply.ts:97 resolves the oids to accounts inside it, EntraPlan.tla Resolve).
OtherItem(r) ==
    /\ rs[r].pc = "apply" /\ LockFree
    /\ \E i \in rs[r].todo : i[1] \notin {"provision", "convert"} /\ ~OvertakenFor(r, i) /\
        \* plan.ts:128 orders users before groups (run.ts:77 applies in order): setMembers waits for every user item.
        (i[1] = "setMembers" => \A j \in rs[r].todo : j[1] = "setMembers") /\
        LET rem == IF i[1] \in {"disable", "delete"} THEN 1 ELSE 0
            del == i[1] = "delete"
        IN /\ rs' = [rs EXCEPT ![r].todo = @ \ {i}, ![r].rem = @ + rem,
                               ![r].stale = @ \/ rs[r].g # gen,
                               ![r].cpend = IF del THEN @ + 1 ELSE @,
                               ![r].pc = IF del /\ AwaitCleanup THEN "clean" ELSE @]
           /\ st' = ApplyOne(st, i)
    /\ UNCHANGED <<dir, val, gm, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

\* removeUser.ts removeUserWrites: the cleanup starts when the item's transaction commits and
\* settles when the user's assistant work has stopped, or fails with the bounded shutdown error.
\* With AwaitCleanup the run waits for it (apply.ts returns it, run.ts awaits it) and a failure
\* ends the run failed; without, it settles on its own and nobody reads a failure.
CleanupOk(r) ==
    /\ rs[r].cpend > 0
    /\ rs' = [rs EXCEPT ![r].cpend = @ - 1, ![r].pc = IF @ = "clean" THEN "apply" ELSE @]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

CleanupFail(r) ==
    /\ rs[r].cpend > 0
    /\ rs' = [rs EXCEPT ![r].cpend = @ - 1, ![r].cfail = TRUE,
                        ![r].pc = IF @ = "clean" THEN "save" ELSE @,
                        ![r].out = IF rs[r].pc = "clean" THEN "failed" ELSE @,
                        ![r].todo = IF rs[r].pc = "clean" THEN {} ELSE @]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

EndApply(r) ==
    /\ rs[r].pc = "apply" /\ rs[r].todo = {}
    /\ rs' = [rs EXCEPT ![r].pc = "save"]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, ss, heldLog, last, adm, budget>>

\* run.ts saveRun, then unlock. A run that lost its lock unlocks nothing.
SaveRun(r) ==
    /\ rs[r].pc = "save"
    /\ heldLog' = IF rs[r].out = "held" THEN Append(heldLog, rs[r].hash) ELSE heldLog
    /\ last' = [out |-> rs[r].out, d |-> rs[r].hash, full |-> rs[r].full]
    /\ runLock' = IF runLock = r THEN "none" ELSE runLock
    /\ rs' = [rs EXCEPT ![r].pc = "done"]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, gen, ss, adm, budget>>

\* ---- the first Microsoft sign-in (betterAuth.ts, http.ts) ----
\* Better Auth finds the account by (provider, oid); with none, it finds the
\* user by email: a local user refuses (account linking is off); else it
\* creates the user and the account. With Links, the local user who holds the
\* oid's work email may instead link the Microsoft account while signed in
\* (/link-social, ADR 0043 Q1): it binds the oid to that user.
SigninStart(s) ==
    /\ ss[s].pc = "idle" /\ LockFree
    /\ \E o \in Oids :
        LET stages == IF ~Unbound(o, st) THEN {"bound"}
                      ELSE IF st.mail[o] # NoU THEN (IF Links THEN {"refuse", "link"} ELSE {"refuse"})
                      ELSE {"create"}
        IN \E stage \in stages :
            ss' = [ss EXCEPT ![s] = [NoSignin EXCEPT !.pc = "tx", !.oid = o, !.stage = stage,
                                     !.who = IF stage = "link" THEN st.mail[o] ELSE KUser(o, st)]]
    /\ Take(s)
    /\ UNCHANGED <<dir, val, gm, st, cache, runLock, gen, rs, heldLog, last, adm, budget>>

\* Only a plain first sign-in that created a synced user starts the membership step
\* (signinGroups.ts firstSignIn, ADR 0043). A link and a later sign-in skip it.
Member == IF Groups = {} THEN "done" ELSE "mgen"

SigninEnd(s) ==
    /\ ss[s].pc = "tx"
    /\ LET o == ss[s].oid
           free == FreeUid(st)
           n == CHOOSE x \in free : TRUE
           w == ss[s].who
       IN
       \/ /\ ss[s].stage = "refuse"
          /\ ss' = [ss EXCEPT ![s].pc = "done", ![s].out = "refused"] /\ st' = st
       \/ /\ ss[s].stage = "bound"
          /\ ss' = [ss EXCEPT ![s].pc = "done",
                    ![s].out = IF ss[s].who # NoU /\ Active(st, ss[s].who) THEN "signedIn" ELSE "disabled"]
          /\ st' = st
       \/ /\ ss[s].stage = "create"
          /\ IF free = {} THEN ss' = [ss EXCEPT ![s].pc = "done", ![s].out = "full"] /\ st' = st
             ELSE IF Clash(o, st)
             THEN ss' = [ss EXCEPT ![s].pc = "done", ![s].out = "conflictError"] /\ st' = st
             ELSE /\ st' = [st EXCEPT !.users[n] = "live", !.mail[o] = n, !.accts = @ \cup {<<o, n>>}, !.synced = @ \cup {n}, !.prof[n] = val[o]]
                  /\ ss' = [ss EXCEPT ![s].pc = Member, ![s].out = "signedIn", ![s].who = n]
       \/ /\ ss[s].stage = "link"
          \* admitMicrosoftLink (authorization/microsoftLink.pure.ts) refuses a disabled user, a different email
          \* (the user holds the oid's work email here) and a second Microsoft identity; the index refuses a bound oid.
          /\ IF Active(st, w) /\ Unbound(o, st) /\ ~\E a \in st.accts : a[2] = w
             THEN /\ st' = [st EXCEPT !.accts = @ \cup {<<o, w>>}]
                  /\ ss' = [ss EXCEPT ![s].pc = "done", ![s].out = "linked"]
             ELSE ss' = [ss EXCEPT ![s].pc = "done", ![s].out = "linkRefused"] /\ st' = st
    /\ Drop(s)
    /\ UNCHANGED <<dir, val, gm, cache, runLock, gen, rs, heldLog, last, adm, budget>>

\* ---- group memberships at first sign-in (ADR 0043) ----
\* server/auth/http.ts forward calls server/entraSync/signinGroups.ts after the sign-in commits.
\* No step holds a lock or
\* a transaction while it waits for Graph (C5).

\* (a) Read the run generation (runStore.ts 'SELECT generation FROM entra_sync_generation'),
\* outside any transaction (signinGroups.ts, ADR 0043).
SigninGen(s) ==
    /\ ss[s].pc = "mgen"
    /\ ss' = [ss EXCEPT ![s].mg = gen, ![s].pc = "mread"]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, rs, heldLog, last, adm, budget>>

\* (b) GET /users/{oid}/transitiveMemberOf: a snapshot of the oid's groups now, kept to the
\* synced groups. A Graph error, timeout or malformed answer ends the step with no write (C4).
\* signinGroups.ts (ADR 0043).
SigninRead(s) ==
    /\ ss[s].pc = "mread"
    /\ LET gs == {g \in Groups : ss[s].oid \in GraphMembers(g, dir, gm)}
       IN \/ ss' = [ss EXCEPT ![s].pc = "done"]
          \/ ss' = [ss EXCEPT ![s].groups = gs, ![s].rgen = IF SigninFence = "read" THEN gen ELSE 0, ![s].pc = IF gs = {} THEN "done" ELSE "madd"]
    /\ UNCHANGED <<dir, val, gm, st, cache, authLock, runLock, gen, rs, heldLog, last, adm, budget>>

\* (c) One authorization transaction per group: if the generation changed, stop and write
\* nothing more; else AddMember (actor Sync) unless the person already is a member. Only adds.
\* signinGroups.ts, with the generation check of runStore.ts assertGeneration (ADR 0043).
SigninAdd(s) ==
    /\ ss[s].pc = "madd" /\ LockFree
    /\ \E g \in ss[s].groups :
        LET u == ss[s].who
            add == Live(st, u) /\ u \notin st.mem[g]
            rest == ss[s].groups \ {g}
            check == CASE SigninFence = "pre" -> TRUE
                       [] SigninFence = "read" -> TRUE
                       [] SigninFence = "first" -> ~ss[s].tried
                       [] OTHER -> FALSE
            seen == IF SigninFence = "read" THEN ss[s].rgen ELSE ss[s].mg
        IN IF check /\ gen # seen
           THEN /\ ss' = [ss EXCEPT ![s].pc = "done", ![s].groups = {}]
                /\ st' = st
           ELSE /\ st' = IF add THEN [st EXCEPT !.mem[g] = @ \cup {u}] ELSE st
                /\ ss' = [ss EXCEPT ![s].groups = rest, ![s].pc = IF rest = {} THEN "done" ELSE "madd",
                                    ![s].tried = SigninFence = "first",
                                    ![s].added = @ \/ add,
                                    ![s].stale = @ \/ (add /\ gen > ss[s].mg)]
    /\ UNCHANGED <<dir, val, gm, cache, authLock, runLock, gen, rs, heldLog, last, adm, budget>>

Next ==
    \/ GraphChange \/ GraphMemberChange \/ CacheRefresh \/ AdminLocal \/ AdminDelete \/ AdminToggle \/ AdminView
    \/ \E r \in Runs : StartRun(r) \/ TryLock(r) \/ LoseLock(r) \/ StartGen(r) \/ ReadGraph(r) \/ PlanRun(r)
                       \/ Superseded(r) \/ JoinA(r) \/ JoinB(r) \/ OtherItem(r) \/ CleanupOk(r) \/ CleanupFail(r) \/ EndApply(r) \/ SaveRun(r)
    \/ \E s \in Signins : SigninStart(s) \/ SigninEnd(s) \/ SigninGen(s) \/ SigninRead(s) \/ SigninAdd(s)

Spec == Init /\ [][Next]_vars
=============================================================================
