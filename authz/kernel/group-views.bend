import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./replay.bend as R

# These views take an authenticated user id; names remain native data.
def manages_group(+xs: List<&2, T.Fact>, +u: Nat, +g: Nat) -> Bool:
  S.active(xs, u) && (S.admin(xs, u) || F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n}))

def candidates(+scan: List<&2, T.Fact>) -> List<&2, Nat>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{rel, g, u, v} <> rest:
      List.filter.put(Nat, g, candidates(rest), F.same_relation(rel, T.LocalGroup{}) || F.same_relation(rel, T.SyncedGroup{}))

def visible_names(+ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat) -> List<&2, Nat>:
  match ids:
    case Nil{}: Nil{}
    case g <> rest:
      List.filter.put(Nat, g, visible_names(rest, xs, u), S.active(xs, u) && (S.member(xs, g, u) || manages_group(xs, u, g)))

def group_names(+state: T.State, +user: Nat) -> List<&2, Nat>:
  visible_names(S.fresh_ids(0n <> candidates(R.snapshot(state)), []), R.snapshot(state), user)

# Direct edges are shown; Everyone's members are current active users.
def members(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case T.Fact{rel, o, who, v} <> rest:
      +tail = members(rest, xs, g)
      Bool.pick(List<&2, T.Fact>, Nat.is_eq(g, 0n),
        Bool.pick(List<&2, T.Fact>, F.same_relation(rel, T.KnownUser{}) && S.active(xs, o), F.put(tail, T.Fact{T.MemberUser{}, 0n, o, 0n}), tail),
        Bool.pick(List<&2, T.Fact>, Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), F.put(tail, T.Fact{rel, o, who, v}), tail))

def group_info(+state: T.State, +user: Nat, +group: Nat) -> T.GroupAnswer:
  +xs = R.snapshot(state)
  Bool.pick(T.GroupAnswer, S.group_exists(xs, group) && manages_group(xs, user, group), T.GroupDetails{members(xs, xs, group), F.flag(xs, T.SyncedGroup{}, group)}, T.GroupNotFound{})
