import Base
import ./types.bend as T
import ./facts.bend as F
import ./tree.bend as Tree
import ./views.bend as V
import ./replay.bend as R
import ./subjects.bend as S

# Only direct manager assignments enter this metadata; no content or child ids.
def active_assignment(+xs: List<&2, T.Fact>, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{T.GrantUser{}, r, u, rank}: S.active(xs, u)
    case T.Fact{T.GrantGroup{}, r, g, rank}: S.group_exists(xs, g)
    case other: False{}

def managers(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case h <> rest:
      T.Fact{rel, r, who, rank} = h
      List.filter.put(T.Fact, h, managers(rest, xs, space), Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && active_assignment(xs, h) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})))

def scan(+ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request) -> List<&2, T.SpaceInfo>:
  match ids:
    case Nil{}: Nil{}
    case r <> rest:
      List.filter.put(T.SpaceInfo, T.SpaceInfo{r, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), managers(xs, xs, r), Nil{})}, scan(rest, xs, req), Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n) && V.visible(xs, req, r))

def space_directory(+state: T.State, +req: T.Request) -> List<&2, T.SpaceInfo>:
  scan(V.candidates(R.snapshot(state)), R.snapshot(state), req)

def ids(+entries: List<&2, T.SpaceInfo>) -> List<&2, Nat>:
  match entries:
    case Nil{}: Nil{}
    case T.SpaceInfo{r, managers} <> rest: r <> ids(rest)

def manager_present(+entries: List<&2, T.SpaceInfo>, +space: Nat, +assignment: T.Fact) -> Bool:
  match entries:
    case Nil{}: False{}
    case T.SpaceInfo{r, managers} <> rest:
      (Nat.is_eq(r, space) && F.has(managers, assignment)) || manager_present(rest, space, assignment)
