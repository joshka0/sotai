import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./views.bend as V
import ./replay.bend as R
import ./group-views.bend as Groups

# Assigned membership survives account disable. Everyone still means active.
def walk(+fuel: Nat, +xs: List<&2, T.Fact>, +frontier: List<&2, Nat>, +seen: List<&2, Nat>, +u: Nat) -> Bool:
  match fuel frontier:
    case 0n _: False{}
    case 1n+p Nil{}: False{}
    case 1n+p g <> rest:
      (Nat.is_eq(g, 0n) && S.active(xs, u)) || F.has(xs, T.Fact{T.MemberUser{}, g, u, 0n}) || walk(p, xs, S.fresh_ids(List.append(&2, Nat, rest, S.group_children(S.member_edges(xs, g))), g <> seen), g <> seen, u)

def belongs(+xs: List<&2, T.Fact>, +g: Nat, +u: Nat) -> Bool:
  F.flag(xs, T.KnownUser{}, u) && S.group_exists(xs, g) && walk(1n+List.length(&2, T.Fact, xs), xs, [g], [], u)

def flag_ids(+scan: List<&2, T.Fact>, +rel: T.Relation) -> List<&2, Nat>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{r, u, z, v} <> rest: List.filter.put(Nat, u, flag_ids(rest, rel), F.same_relation(r, rel))

def group_ids(+old: List<&2, T.Fact>, +next: List<&2, T.Fact>) -> List<&2, Nat>:
  S.fresh_ids(0n <> List.append(&2, Nat, Groups.candidates(old), Groups.candidates(next)), [])

def manager(+xs: List<&2, T.Fact>, +g: Nat, +u: Nat) -> Bool:
  F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n})

def snapshot_groups(+ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat) -> List<&2, T.AdminGroupState>:
  match ids:
    case Nil{}: Nil{}
    case g <> rest:
      +member = belongs(xs, g, u)
      +managed = manager(xs, g, u)
      List.filter.put(T.AdminGroupState, T.AdminGroupState{g, member, managed}, snapshot_groups(rest, xs, u), member || managed)

def same(+a: Bool, +b: Bool) -> Bool: (a && b) || (Bool.not(a) && Bool.not(b))

def group_changes(+ids: List<&2, Nat>, +old: List<&2, T.Fact>, +next: List<&2, T.Fact>, +u: Nat, +actor: T.Actor) -> List<&2, T.AdminMembershipEntry>:
  match ids:
    case Nil{}: Nil{}
    case g <> rest:
      List.filter.put(T.AdminMembershipEntry, T.AdminGroupChanged{u, g, belongs(old, g, u), belongs(next, g, u), manager(old, g, u), manager(next, g, u), actor}, group_changes(rest, old, next, u, actor), Bool.not(same(belongs(old, g, u), belongs(next, g, u)) && same(manager(old, g, u), manager(next, g, u))))

def admin_entries(+admins: List<&2, Nat>, +ids: List<&2, Nat>, +old: List<&2, T.Fact>, +next: List<&2, T.Fact>, +actor: T.Actor) -> List<&2, T.AdminMembershipEntry>:
  match admins:
    case Nil{}: Nil{}
    case u <> rest:
      +changes = List.append(&2, T.AdminMembershipEntry, group_changes(ids, old, next, u, actor), admin_entries(rest, ids, old, next, actor))
      List.filter.put(T.AdminMembershipEntry, T.AdminPromoted{u, snapshot_groups(ids, next, u), actor}, changes, Bool.not(F.flag(old, T.Admin{}, u)) && F.flag(next, T.Admin{}, u))

def events(+state: T.State) -> List<&2, T.AdminMembershipEntry>:
  match state:
    case T.Genesis{admin, users, seed}: Nil{}
    case T.Event{before, actor, cmd, at}:
      +old = R.snapshot(before)
      +next = R.evolve(old, actor, cmd)
      List.append(&2, T.AdminMembershipEntry, admin_entries(S.fresh_ids(List.append(&2, Nat, flag_ids(old, T.Admin{}), flag_ids(next, T.Admin{})), []), group_ids(old, next), old, next, actor), events(before))

def managed_space(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +q: T.Request) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.Space{}, r, z, v} <> rest: (Tree.alive(xs, r) && V.can(xs, q, T.Manage{}, r)) || managed_space(rest, xs, q)
    case other <> rest: managed_space(rest, xs, q)

def reader(+xs: List<&2, T.Fact>, +q: T.Request) -> Bool:
  match q:
    case T.Request{T.User{u}, now, link}: S.active(xs, u) && (S.admin(xs, u) || managed_space(xs, xs, q))
    case other: False{}

def audit(+state: T.State, +q: T.Request) -> List<&2, T.AdminMembershipEntry>:
  Bool.pick(List<&2, T.AdminMembershipEntry>, reader(R.snapshot(state), q), events(state), Nil{})
