import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ../kernel/allocation.bend as A
import ../kernel/delegation.bend as D
import ../kernel/space-directory.bend as Directory
import ./support.bend as S
import ./intent-predicates.bend as P

# R105/27/65: an active admin person gains exactly viewer on every live resource,
# and finds every space; every other user's rank is unchanged.
law admin_adds_only_read:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +r: Nat
  {Nat.is_eq(K.recheck(s, T.Request{T.User{u}, now, link}, r), Nat.max(S.user_rank(s, u, now, link, r), Bool.pick(Nat, Subjects.admin(R.snapshot(s), u) && Tree.alive(R.snapshot(s), r), T.viewer(), 0n))) && S.implies(Subjects.admin(R.snapshot(s), u) && Tree.alive(R.snapshot(s), r) && Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n), V.listed(Directory.ids(K.space_directory(s, S.request(u))), r)) == True{} : Bool}

# R29/53: this includes actual non-last demotion, disable and deletion paths.
law active_admin_always_exists:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  {S.has_admin(R.snapshot(s), R.snapshot(s)) == True{} : Bool}

# R30/57: the command has no candidate id, and the creator becomes manager.
law everyone_space_creator:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for enabled: {Subjects.active(R.snapshot(s), u) == True{} : Bool}
  for creator: {P.creates_space(R.snapshot(s), u) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.CreateSpace{}, at)) && K.check(T.Event{s, T.Person{u}, T.CreateSpace{}, at}, S.request(u), T.Manage{}, A.next_id(R.snapshot(s))) == True{} : Bool}

# R53: authority with a known target is sufficient; only last-admin removal fails.
law admin_user_lifecycle_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +v: Nat
  for administrator: {Subjects.admin(R.snapshot(s), u) == True{} : Bool}
  for known: {F.flag(R.snapshot(s), T.KnownUser{}, v) == True{} : Bool}
  for not_last: {P.last_admin(R.snapshot(s), v) == False{} : Bool}
  {S.implies(Bool.not(F.flag(R.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at))) && S.implies(F.flag(R.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at))) && S.succeeds(K.apply(s, T.Person{u}, T.DisableUser{v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.DeleteUser{v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.AddAdmin{v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveAdmin{v}, at)) == True{} : Bool}
