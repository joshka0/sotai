--------------------------- MODULE EntraPlan ---------------------------
\* The pure part of the Entra sync model: the kernel state, the plan, the hold
\* decision, the digest, and the effect of one command. EntraSync.tla holds
\* the steps and the properties. Binding: .claude/skills/verify-entra-sync/SKILL.md.
\*
\* Code values this model binds to (check.sh reads them from the code):
\* CODE cap_min=10 cap_div=10 run_lock=590165 auth_lock=590161
\* The cap is max(10, synced / 10) (plan.ts removalCap). Instances scale
\* CapMin down, so that 2 users can exceed it; CapDiv is the code value.
\*
\* The kernel state st: users ("none" | "live" | "gone"), the two independent
\* disable causes (ldis: LocalDisabled, set by an admin; sdis: SyncDisabled,
\* set by the sync; authz/users.ts), a profile value per user (prof), the
\* accounts of provider microsoft and the user holding the work email of an oid.
\* A command is <<kind, target, value>>: value is the profile value the command
\* carries (provision, convert, update) and 0 otherwise. A group command
\* <<"setMembers", g, oids>> carries the set of member object ids instead.
\* The members of a synced group (mem) are user ids; a synced group always
\* exists (no createGroup, renameGroup or deleteGroup items are modeled).
EXTENDS Naturals, FiniteSets

CONSTANTS
    Oids, Uids, CapMin, CapDiv,
    Groups,           \* synced groups (kernel group binding); {} leaves the group part out
    \* Rules. TRUE in every instance; a mutant sets one to FALSE.
    SeparateCauses,   \* plan.ts reads the Sync cause alone (R5); FALSE: "inactive" = either cause
    SyncKeepsLocal,   \* a Sync enable clears the Sync cause only (authz/users.ts enable)
    DigestFull,       \* planDigest hashes the values of the commands (T1); FALSE: kind and target
    ExcludeLinked     \* apply.ts resolve omits linked local accounts (ADR 0028); FALSE: all bound accounts

NoU == "nou"
ASSUME Oids \subseteq {"a", "b"} /\ {"ua", "ub"} \subseteq Uids
Dirs == {"on", "off", "out", "deleted"}   \* out: not in scope; deleted: gone from Graph

Live(S, u) == S.users[u] = "live"
Active(S, u) == Live(S, u) /\ ~S.ldis[u] /\ ~S.sdis[u]
Max(a, b) == IF a > b THEN a ELSE b
Removals(items) == {i \in items : i[1] \in {"disable", "delete"}}
FreeUid(S) == {u \in Uids : S.users[u] = "none"}
Unbound(o, S) == ~\E u \in Uids : <<o, u>> \in S.accts

KUser(o, S) ==
    LET b == {u \in Uids : <<o, u>> \in S.accts /\ Live(S, u)}
    IN IF b = {} THEN NoU ELSE CHOOSE u \in b : TRUE

\* known.ts reads SyncedUser separately from the Microsoft account binding.
SyncUser(o, S) == IF KUser(o, S) \in S.synced THEN KUser(o, S) ELSE NoU
Linked(o, S) == KUser(o, S) # NoU /\ KUser(o, S) \notin S.synced
Synced(S) == Cardinality({u \in S.synced : Live(S, u)})

InitSt(s0) ==
    LET own(o) == IF o = "a" THEN "ua" ELSE "ub"
    IN [users |-> [u \in Uids |-> IF \E o \in Oids : s0[o] # "none" /\ own(o) = u THEN "live" ELSE "none"],
        ldis |-> [u \in Uids |-> FALSE], sdis |-> [u \in Uids |-> FALSE], prof |-> [u \in Uids |-> 0],
        mail |-> [o \in Oids |-> IF s0[o] = "none" THEN NoU ELSE own(o)],
        accts |-> {<<o, own(o)>> : o \in {x \in Oids : s0[x] = "synced"}},
        synced |-> {own(o) : o \in {x \in Oids : s0[x] = "synced"}},
        mem |-> [g \in Groups |-> {}]]


\* plan.ts planSync. D: directory states, V: directory profile values.
PlanItems(D, V, S) ==
    LET k(o) == SyncUser(o, S)
        inactive(u) == IF SeparateCauses THEN S.sdis[u] ELSE S.ldis[u] \/ S.sdis[u]
        needsOff(u) == IF SeparateCauses THEN ~S.sdis[u] ELSE Active(S, u)
        joins == {<<IF S.mail[o] = NoU THEN "provision" ELSE "convert", o, V[o]>> :
                    o \in {x \in Oids : D[x] = "on" /\ k(x) = NoU /\ ~Linked(x, S)}}
        enables == {<<"enable", k(o), 0>> :
                    o \in {x \in Oids : D[x] = "on" /\ k(x) # NoU /\ inactive(k(x))}}
        updates == {<<"update", k(o), V[o]>> :
                    o \in {x \in Oids : D[x] = "on" /\ k(x) # NoU /\ S.prof[k(x)] # V[x]}}
        disables == {<<"disable", k(o), 0>> :
                    o \in {x \in Oids : k(x) # NoU /\ D[x] \in {"off", "out"} /\ needsOff(k(x))}}
        deletes == {<<"delete", k(o), 0>> : o \in {x \in Oids : k(x) # NoU /\ D[x] = "deleted"}}
    IN joins \cup enables \cup updates \cup disables \cup deletes

\* plan.ts holdReason: emptyScope, or more removals than removalCap.
HoldOf(items, synced, D) ==
    \/ (\A o \in Oids : D[o] \in {"out", "deleted"}) /\ synced > 0
    \/ Cardinality(Removals(items)) * CapDiv > Max(CapMin * CapDiv, synced)

\* plan.ts planDigest: the commands with their values, or only kind and target.
Digest(items) == IF DigestFull THEN items ELSE {<<i[1], i[2]>> : i \in items}

\* removeUser.ts:63 deletes the accounts of the user with it.
Remove(S, u) ==
    [S EXCEPT !.users = [@ EXCEPT ![u] = "gone"],
              !.ldis = [@ EXCEPT ![u] = FALSE], !.sdis = [@ EXCEPT ![u] = FALSE],
              !.accts = {a \in @ : a[2] # u}, !.synced = @ \ {u},
              !.mem = [g \in Groups |-> @[g] \ {u}],
              !.mail = [o \in Oids |-> IF S.mail[o] = u THEN NoU ELSE S.mail[o]]]

\* ---- synced groups (plan.ts groupItems, apply.ts setMembers) ----
\* The Graph members of a synced group are users in scope (directory.ts:55 reads the
\* group's transitive user members into directory.users): G holds object ids, D their state.
GraphMembers(g, D, G) == {o \in G[g] : D[o] \in {"on", "off"}}

\* The kernel members of g as object ids (known.ts: the oids of the known members).
KMembers(g, S) == {o \in Oids : SyncUser(o, S) # NoU /\ SyncUser(o, S) \in S.mem[g]}

\* plan.ts:106-122: a member counts when it is bound now or this run provisions it
\* (willExist); setMembers when the kernel members differ from that set.
GroupItems(D, G, S) ==
    LET willExist == {o \in Oids : SyncUser(o, S) # NoU \/ (D[o] = "on" /\ ~Linked(o, S))}
        want(g) == GraphMembers(g, D, G) \cap willExist
    IN {<<"setMembers", g, want(g)>> : g \in {x \in Groups : KMembers(x, S) # want(x)}}

\* apply.ts resolve: the member oids resolve to the accounts bound at apply time, under
\* the lock of the item's transaction; missing and linked local accounts are left out.
\* This reread also excludes a link made after planning (ADR 0028).
Resolve(oids, S) ==
    {KUser(o, S) : o \in {x \in oids : ~ExcludeLinked \/ ~Linked(x, S)}} \ {NoU}

\* The effect of a user command on a live user (apply.ts, syncUsers.ts). Joins are applied by the steps.
UserKinds == {"enable", "disable", "update", "delete"}
ApplyOne(S, i) ==
    IF i[1] = "setMembers" THEN [S EXCEPT !.mem[i[2]] = Resolve(i[3], S)]
    ELSE IF i[1] \notin UserKinds THEN S
    ELSE IF ~Live(S, i[2]) THEN S
    ELSE CASE i[1] = "enable" ->
                IF SyncKeepsLocal THEN [S EXCEPT !.sdis[i[2]] = FALSE]
                ELSE [S EXCEPT !.sdis[i[2]] = FALSE, !.ldis[i[2]] = FALSE]
           [] i[1] = "disable" -> [S EXCEPT !.sdis[i[2]] = TRUE]
           [] i[1] = "update" -> [S EXCEPT !.prof[i[2]] = i[3]]
           [] i[1] = "delete" -> Remove(S, i[2])

RECURSIVE ApplyAll(_, _)
ApplyAll(S, items) ==
    IF items = {} THEN S
    ELSE LET i == CHOOSE x \in items : TRUE IN ApplyAll(ApplyOne(S, i), items \ {i})

\* Ground truth for the properties (not the code): a bound user whose oid left
\* the scope and has no Sync cause yet must have a disable in the plan (G3).
MissedLeavers(D, S, items) ==
    {o \in Oids : SyncUser(o, S) # NoU /\ D[o] \in {"off", "out"} /\ ~S.sdis[SyncUser(o, S)]
                  /\ <<"disable", SyncUser(o, S), 0>> \notin items}

\* A second run with no change plans no user command: apply the plan, plan again.
Quiet(D, V, S, items) == {i \in PlanItems(D, V, ApplyAll(S, items)) : i[1] \in UserKinds} = {}
=============================================================================
