import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/views.bend as V

# An independent path witness, with no kernel admin-log helper imports.
def assigned_path(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +u: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.MemberUser{}, h, v, rank} <> rest:
      (Nat.is_eq(u, v) && Subjects.contains_group(xs, g, h)) || assigned_path(rest, xs, g, u)
    case other <> rest: assigned_path(rest, xs, g, u)

def belongs(+xs: List<&2, T.Fact>, +g: Nat, +u: Nat) -> Bool:
  Subjects.group_exists(xs, g) && F.flag(xs, T.KnownUser{}, u) && (assigned_path(xs, xs, g, u) || (Subjects.active(xs, u) && Subjects.contains_group(xs, g, 0n)))

def group_names(+scan: List<&2, T.Fact>) -> List<&2, Nat>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{r, g, u, v} <> rest: List.filter.put(Nat, g, group_names(rest), F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}))

def admin_names(+scan: List<&2, T.Fact>) -> List<&2, Nat>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{T.Admin{}, u, z, v} <> rest: u <> admin_names(rest)
    case other <> rest: admin_names(rest)

def snapshots(+ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat) -> List<&2, T.AdminGroupState>:
  match ids:
    case Nil{}: Nil{}
    case g <> rest:
      +tail = snapshots(rest, xs, u)
      Bool.pick(List<&2, T.AdminGroupState>, belongs(xs, g, u) || F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n}), T.AdminGroupState{g, belongs(xs, g, u), F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n})} <> tail, tail)

def changed(+a: Bool, +b: Bool) -> Bool: (a && Bool.not(b)) || (b && Bool.not(a))

def pairs(+ids: List<&2, Nat>, +old: List<&2, T.Fact>, +next: List<&2, T.Fact>, +u: Nat, +actor: T.Actor) -> List<&2, T.AdminMembershipEntry>:
  match ids:
    case Nil{}: Nil{}
    case g <> rest:
      +was_manager = F.has(old, T.Fact{T.GroupManager{}, g, u, 0n})
      +manager = F.has(next, T.Fact{T.GroupManager{}, g, u, 0n})
      +tail = pairs(rest, old, next, u, actor)
      Bool.pick(List<&2, T.AdminMembershipEntry>, changed(belongs(old, g, u), belongs(next, g, u)) || changed(was_manager, manager), T.AdminGroupChanged{u, g, belongs(old, g, u), belongs(next, g, u), was_manager, manager, actor} <> tail, tail)

def users(+ids: List<&2, Nat>, +groups: List<&2, Nat>, +old: List<&2, T.Fact>, +next: List<&2, T.Fact>, +actor: T.Actor) -> List<&2, T.AdminMembershipEntry>:
  match ids:
    case Nil{}: Nil{}
    case u <> rest:
      +tail = List.append(&2, T.AdminMembershipEntry, pairs(groups, old, next, u, actor), users(rest, groups, old, next, actor))
      Bool.pick(List<&2, T.AdminMembershipEntry>, F.flag(next, T.Admin{}, u) && Bool.not(F.flag(old, T.Admin{}, u)), T.AdminPromoted{u, snapshots(groups, next, u), actor} <> tail, tail)

def history(+s: T.State) -> List<&2, T.AdminMembershipEntry>:
  match s:
    case T.Genesis{admin, users, seed}: Nil{}
    case T.Event{before, actor, cmd, at}:
      +old = R.snapshot(before)
      +next = R.snapshot(T.Event{before, actor, cmd, at})
      List.append(&2, T.AdminMembershipEntry, users(Subjects.fresh_ids(List.append(&2, Nat, admin_names(old), admin_names(next)), []), Subjects.fresh_ids(0n <> List.append(&2, Nat, group_names(old), group_names(next)), []), old, next, actor), history(before))

def space_manager(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.Space{}, r, z, v} <> rest: V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) || space_manager(rest, xs, u)
    case other <> rest: space_manager(rest, xs, u)

def reader(+xs: List<&2, T.Fact>, +q: T.Request) -> Bool:
  match q:
    case T.Request{T.User{u}, now, link}: Subjects.active(xs, u) && (F.flag(xs, T.Admin{}, u) || space_manager(xs, xs, u))
    case other: False{}
