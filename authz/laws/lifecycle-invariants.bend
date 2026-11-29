import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ./support.bend as S
import ./view-contracts.bend as Sets
import ./intent-predicates.bend as P

# R91: a removable Entra identity can actually be deleted, even while disabled.
law sync_user_deletion_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for known: {F.flag(R.snapshot(s), T.KnownUser{}, u) == True{} : Bool}
  for synced: {F.flag(R.snapshot(s), T.SyncedUser{}, u) == True{} : Bool}
  for removable: {P.last_admin(R.snapshot(s), u) == False{} : Bool}
  {K.apply(s, T.Sync{}, T.DeleteUser{u}, at) == T.Accepted{T.Event{s, T.Sync{}, T.DeleteUser{u}, at}} : T.Outcome}

# R29/91: neither local identities nor the sole active admin are sync targets.
law sync_user_deletion_rejects_protected_targets:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  {S.implies(Bool.not(F.flag(R.snapshot(s), T.SyncedUser{}, u)) || P.last_admin(R.snapshot(s), u), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{u}, at)))) == True{} : Bool}

# R73/91: compare authority projections, retaining the distinct logged actors.
law sync_user_deletion_matches_admin:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +admin: Nat
  for administrator: {Subjects.admin(R.snapshot(s), admin) == True{} : Bool}
  for accepted: {S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{u}, at)) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{admin}, T.DeleteUser{u}, at)) && S.same_facts(R.snapshot(T.Event{s, T.Sync{}, T.DeleteUser{u}, at}), R.snapshot(T.Event{s, T.Person{admin}, T.DeleteUser{u}, at})) && F.flag(R.snapshot(T.Event{s, T.Sync{}, T.DeleteUser{u}, at}), T.UserDeleted{}, u) && Bool.not(F.flag(R.snapshot(T.Event{s, T.Sync{}, T.DeleteUser{u}, at}), T.KnownUser{}, u)) == True{} : Bool}

# R91: a deleted id cannot be enabled or admitted again; accepted events keep it deleted.
law deleted_user_is_final:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +person: Nat
  for +synced: Bool
  for +invite: Maybe<&2, T.Invitation>
  for +actor: T.Actor
  for +cmd: T.Command
  for deleted: {F.flag(R.snapshot(s), T.UserDeleted{}, u) == True{} : Bool}
  {Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u)) && Bool.not(Subjects.active(R.snapshot(s), u)) && Bool.not(S.succeeds(K.apply(s, T.Person{person}, T.EnableUser{u}, at))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.EnableUser{u}, at))) && Bool.not(S.succeeds(K.apply(s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at))) && S.implies(S.succeeds(K.apply(s, actor, cmd, at)), F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.UserDeleted{}, u)) == True{} : Bool}

# R70: independently track the sync and local causes of a disable.
law user_enable_respects_disable_source:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +admin: Nat
  for +u: Nat
  for authority: {Subjects.admin(R.snapshot(s), admin) == True{} : Bool}
  for synced: {F.flag(R.snapshot(s), T.SyncedUser{}, u) == True{} : Bool}
  {S.implies(F.flag(R.snapshot(s), T.SyncDisabled{}, u), Bool.not(S.succeeds(K.apply(s, T.Person{admin}, T.EnableUser{u}, at)))) && S.succeeds(K.apply(s, T.Sync{}, T.EnableUser{u}, at)) && S.implies(F.flag(R.snapshot(s), T.LocalDisabled{}, u), Bool.not(Subjects.active(R.snapshot(T.Event{s, T.Sync{}, T.EnableUser{u}, at}), u))) && S.implies(Bool.not(F.flag(R.snapshot(s), T.LocalDisabled{}, u)), Subjects.active(R.snapshot(T.Event{s, T.Sync{}, T.EnableUser{u}, at}), u)) == True{} : Bool}

def owned(+xs: List<&2, T.Fact>, +a: Nat, +u: Nat) -> Bool:
  S.maybe_same(F.field(xs, T.AgentOwner{}, a), Some{u})

# Predicate over surviving facts, not the deletion implementation's keep filter.
def stale_user_fact(+before: List<&2, T.Fact>, +u: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, who, rank}:
      (Nat.is_eq(o, u) && (F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.Admin{}) || F.same_relation(rel, T.CreatorUser{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}) || F.same_relation(rel, T.LocalDisabled{}))) ||
      (Nat.is_eq(who, u) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.GroupManager{}) || F.same_relation(rel, T.RestrictGrant{}) || F.same_relation(rel, T.FolderCreator{}))) ||
      (owned(before, o, u) && (F.same_relation(rel, T.AgentOwner{}) || F.same_relation(rel, T.AgentMaximum{}) || F.same_relation(rel, T.AgentScope{}) || F.same_relation(rel, T.AgentBounded{}))) || (F.same_relation(rel, T.GrantAgent{}) && owned(before, who, u))

# Only canonical deletion markers may be new; ownership is read before deletion.
def deletion_added_fact(+before: List<&2, T.Fact>, +u: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, who, rank}:
      Nat.is_eq(who, 0n) && Nat.is_eq(rank, 0n) && ((F.same_relation(rel, T.UserDeleted{}) && Nat.is_eq(o, u)) || (F.same_relation(rel, T.AgentRevoked{}) && owned(before, o, u)))

law deleted_user_has_no_authority_records:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +u: Nat
  for +fact: T.Fact
  for accepted: {S.succeeds(K.apply(s, actor, T.DeleteUser{u}, at)) == True{} : Bool}
  {S.implies(F.has(R.snapshot(T.Event{s, actor, T.DeleteUser{u}, at}), fact), Bool.not(stale_user_fact(R.snapshot(s), u, fact)) && (F.has(R.snapshot(s), fact) || deletion_added_fact(R.snapshot(s), u, fact))) && S.implies(Bool.not(stale_user_fact(R.snapshot(s), u, fact)) && F.has(R.snapshot(s), fact), F.has(R.snapshot(T.Event{s, actor, T.DeleteUser{u}, at}), fact)) == True{} : Bool}

# R74: identity listing is separate from member lists and sync status.
def may_inspect(+xs: List<&2, T.Fact>, +u: Nat, +g: Nat) -> Bool:
  Subjects.active(xs, u) && (Subjects.admin(xs, u) || F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n}))

def group_name_allowed(+xs: List<&2, T.Fact>, +u: Nat, +g: Nat) -> Bool:
  Subjects.group_exists(xs, g) && Subjects.active(xs, u) && (Subjects.member(xs, g, u) || may_inspect(xs, u, g))

def direct_member(+xs: List<&2, T.Fact>, +g: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, who, value}:
      Nat.is_eq(o, g) && Bool.pick(Bool, Nat.is_eq(g, 0n), F.same_relation(rel, T.MemberUser{}) && Nat.is_eq(value, 0n) && Subjects.active(xs, who), (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})) && F.has(xs, fact))

def real_members(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat) -> Bool:
  match scan:
    case Nil{}: True{}
    case h <> rest: direct_member(xs, g, h) && real_members(rest, xs, g)

def group_result_policy(+out: T.GroupAnswer, +xs: List<&2, T.Fact>, +u: Nat, +g: Nat, +fact: T.Fact) -> Bool:
  match out:
    case T.GroupNotFound{}: Bool.not(Subjects.group_exists(xs, g) && may_inspect(xs, u, g))
    case T.GroupDetails{members, synced}: Subjects.group_exists(xs, g) && may_inspect(xs, u, g) && S.bool_same(synced, F.flag(xs, T.SyncedGroup{}, g)) && Sets.unique_facts(members) && real_members(members, xs, g) && S.bool_same(F.has(members, fact), direct_member(xs, g, fact))

law group_metadata_respects_reader_authority:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +g: Nat
  for +fact: T.Fact
  {S.unique_ids(K.group_names(s, u)) && S.bool_same(V.listed(K.group_names(s, u), g), group_name_allowed(R.snapshot(s), u, g)) && group_result_policy(K.group_info(s, u, g), R.snapshot(s), u, g, fact) == True{} : Bool}
